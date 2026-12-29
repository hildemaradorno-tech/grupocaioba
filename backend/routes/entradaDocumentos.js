// Lançamento de Entrada de Documentos (29/12/2026). Montada em /api/entrada-documentos com requireMenu.
// As tabelas ent_* são fechadas para o navegador: tudo passa aqui, com a ação e a empresa conferidas.
import { Router } from 'express'
import { getSupabaseAdmin } from '../services/supabaseAdmin.js'
import { requireAcao, idsEmpresasPermitidas } from '../middleware/authMiddleware.js'
import { importar, lerTudo, montarContexto, conferirEGravar, reconferirPendentes, lerConfig, ok } from '../services/entradaDocumentos/importador.js'
import { baixarXml } from '../services/entradaDocumentos/sharepoint.js'
import { lerNotasDealer } from '../services/entradaDocumentos/jaLancadas.js'
import { CAMPOS, OPERADORES, PADRAO, NOMES, condicaoValida, destinoDe, erroRateio } from '../services/entradaDocumentos/conferencias.js'
import { lerPlanilha, importarPlanilha } from '../services/entradaDocumentos/planilhaCentros.js'
import { MODOS, robertyConfigurada } from '../services/entradaDocumentos/roberty.js'
import { soDoc } from '../services/entradaDocumentos/leitorXml.js'

const MENU = 'entrada-documentos'
const POR_PAGINA = 30
const STATUS = ['recebido', 'divergencia', 'fila', 'lancando', 'lancado', 'erro', 'ignorado']
const TIPOS = ['NFE', 'CTE', 'NFSE', 'DESCONHECIDO']
const SISTEMAS = ['Dealer.net', 'MicroWork Cloud']
const CARTAO = 'id, chave, tipo, numero, serie, emissao, emitente_cnpj, emitente_nome, destinatario_cnpj, empresa_id, sistema, valor_total, tem_chassi, status, status_em, motivo, liberado_em, envio_solicitado, lancamento_numero, lancado_em, lancado_por'
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

const router = Router()
class Aviso extends Error { constructor(msg, status = 400) { super(msg); this.status = status } }
const rota = (fn) => async (req, res) => {
  const sb = getSupabaseAdmin()
  if (!sb) return res.status(500).json({ error: 'Supabase não configurado no backend' })
  try { const r = await fn(req, sb, res); if (!res.headersSent) res.json(r ?? { ok: true }) } catch (e) {
    if (!e.status) console.error('[EntradaDocumentos]', e.message)
    res.status(e.status || 500).json({ error: e.message })
  }
}
const quem = (req) => req.user?.emailReal || req.user?.email || '—'
const texto = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

// null = administrador (vê todas, inclusive documento sem empresa identificada)
async function escopo(req) {
  return req.perfil?.is_admin ? null : [...await idsEmpresasPermitidas(req.perfil.id, MENU)]
}
async function podeConfigurar(req, sb) {
  if (req.perfil?.is_admin) return true
  const { data } = await sb.from('permissoes_grupo_acoes').select('acao').eq('grupo_id', req.perfil.grupo_id).eq('menu_path', MENU).eq('acao', 'configurar').limit(1)
  return !!data?.length
}
// Devolve a função que aplica o filtro: devolver a consulta direto de uma função async a executaria (ela é "thenable")
async function filtroEscopo(req, sb) {
  const ids = await escopo(req)
  if (ids === null) return q => q
  const lista = ids.length ? `empresa_id.in.(${ids.join(',')})` : null
  if (await podeConfigurar(req, sb)) return q => q.or([lista, 'empresa_id.is.null'].filter(Boolean).join(','))
  return q => q.in('empresa_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
}
async function documento(req, sb) {
  if (!UUID.test(req.params.id)) throw new Aviso('Documento inválido.')
  const d = ok(await (await filtroEscopo(req, sb))(sb.from('ent_documentos').select('*').eq('id', req.params.id)).maybeSingle())
  if (!d) throw new Aviso('Documento não encontrado ou não liberado para você.', 404)
  return d
}
const historico = async (sb, id, por, evento, detalhe = null) => ok(await sb.from('ent_historico').insert({ documento_id: id, por, evento, detalhe }))
// Muda o status só se ainda estiver em um dos esperados (outra pessoa ou o robô pode ter mexido antes)
async function mover(sb, d, de, campos) {
  const r = ok(await sb.from('ent_documentos').update({ ...campos, status_em: new Date().toISOString() }).eq('id', d.id).in('status', de).select('id'))
  if (!r.length) throw new Aviso('O documento mudou de situação enquanto você olhava. Atualize a tela e tente de novo.', 409)
}

// ── Quadro ──
router.get('/documentos', rota(async (req, sb) => {
  const { status, tipo, sistema, empresas, de, ate, busca, lancados_dias: dias } = req.query
  if (!STATUS.includes(status)) throw new Aviso('Coluna inválida.')
  const pagina = Math.max(0, parseInt(req.query.pagina, 10) || 0)
  let q = (await filtroEscopo(req, sb))(sb.from('ent_documentos').select(CARTAO, { count: 'exact' }).eq('status', status))
  if (TIPOS.includes(tipo)) q = q.eq('tipo', tipo)
  if (SISTEMAS.includes(sistema)) q = q.eq('sistema', sistema)
  const emps = String(empresas || '').split(',').filter(x => UUID.test(x))
  if (emps.length) q = q.in('empresa_id', emps)
  if (/^\d{4}-\d{2}-\d{2}$/.test(de)) q = q.gte('emissao', de)
  if (/^\d{4}-\d{2}-\d{2}$/.test(ate)) q = q.lte('emissao', ate)
  if (status === 'lancado' && Number(dias) > 0) q = q.gte('status_em', new Date(Date.now() - Number(dias) * 86400000).toISOString())
  const b = texto(busca, 80).replace(/[,()"\\%*]/g, ' ').trim()
  if (b) {
    const semMascara = soDoc(b)
    q = q.or([`numero.ilike.%${b}%`, `emitente_nome.ilike.%${b}%`, `lancamento_numero.ilike.%${b}%`, ...(semMascara.length >= 4 ? [`chave.ilike.%${semMascara}%`, `emitente_cnpj.ilike.%${semMascara}%`] : [])].join(','))
  }
  // Parados há mais tempo primeiro; lançados e ignorados, os mais recentes
  const recentes = ['lancado', 'ignorado'].includes(status)
  const { data, error, count } = await q.order('status_em', { ascending: !recentes }).order('id').range(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA - 1)
  if (error) throw new Error(error.message)
  return { itens: data, total: count, por_pagina: POR_PAGINA }
}))

router.get('/documentos/:id', rota(async (req, sb) => {
  const d = await documento(req, sb)
  const [hist, envios, regra] = await Promise.all([
    sb.from('ent_historico').select('em, por, evento, detalhe').eq('documento_id', d.id).order('id', { ascending: false }).then(ok),
    sb.from('ent_envios').select('id, situacao, iniciado_em, finalizado_em, por, webhook_call_id').eq('documento_id', d.id).order('iniciado_em', { ascending: false }).then(ok),
    d.regra_id ? sb.from('ent_regras').select('id, nome').eq('id', d.regra_id).maybeSingle().then(ok) : null,
  ])
  return { ...d, historico: hist, envios, regra }
}))

router.get('/documentos/:id/xml', rota(async (req, sb, res) => {
  const d = await documento(req, sb)
  const buf = await baixarXml(d.sp_item_id, d.sp_caminho)
  res.setHeader('Content-Type', 'application/xml')
  res.setHeader('Content-Disposition', `attachment; filename="${d.chave.replace(/[^A-Z0-9]/gi, '')}.xml"`)
  res.send(Buffer.from(buf))
}))

// ── Ações do documento ──
router.post('/documentos/:id/conferir', requireAcao(MENU, 'conferir'), rota(async (req, sb) => {
  const d = await documento(req, sb)
  if (!['recebido', 'divergencia', 'fila'].includes(d.status)) throw new Aviso('Só dá para conferir documento que ainda não foi ao robô.')
  return { status: await conferirEGravar(sb, d, await montarContexto(sb), quem(req)) }
}))

router.post('/documentos/:id/liberar', requireAcao(MENU, 'liberar_divergencia'), rota(async (req, sb) => {
  const d = await documento(req, sb)
  const motivo = texto(req.body?.motivo, 1000)
  if (motivo.length < 5) throw new Aviso('Escreva o motivo da liberação.')
  if (d.status !== 'divergencia') throw new Aviso('Só documento em Divergência pode ser liberado.')
  if (d.tipo === 'DESCONHECIDO' || !d.empresa_id || !d.sistema) throw new Aviso('Este documento não pode ir ao robô: falta identificar o tipo, a empresa ou o sistema.')
  const destino = destinoDe(req.body?.destino)
  if (!destino.natureza_operacao) throw new Aviso('Informe a natureza de operação que o robô deve usar.')
  if (erroRateio(destino.rateio)) throw new Aviso(erroRateio(destino.rateio))
  const por = quem(req)
  const agora = new Date().toISOString()
  // Primeiro confere com a liberação: se já estiver lançada no sistema, vai para Lançado e não para a fila
  const r = ok(await sb.from('ent_documentos').update({ liberado_em: agora, liberado_por: por, liberado_motivo: motivo, destino }).eq('id', d.id).eq('status', 'divergencia').select('*'))
  if (!r.length) throw new Aviso('O documento mudou de situação enquanto você olhava. Atualize a tela.', 409)
  await historico(sb, d.id, por, 'Liberado com divergência', `${motivo} · Pendências: ${d.motivo || '—'}`.slice(0, 1500))
  return { status: await conferirEGravar(sb, r[0], await montarContexto(sb), por) }
}))

router.post('/documentos/:id/reenviar', requireAcao(MENU, 'reenviar'), rota(async (req, sb) => {
  const d = await documento(req, sb)
  if (!['fila', 'erro'].includes(d.status)) throw new Aviso('Só documento na Fila do robô ou com Erro pode ser enviado.')
  const { robos } = await lerConfig(sb)
  if (!robertyConfigurada() || !robos?.[d.sistema]?.robot_key || robos[d.sistema].modo === 'desligado') throw new Aviso(`O robô do ${d.sistema} ainda não está ligado (engrenagem › Robôs).`)
  await mover(sb, d, ['fila', 'erro'], { status: 'fila', motivo: null, envio_solicitado: true })
  await historico(sb, d.id, quem(req), d.status === 'erro' ? 'Reenvio pedido' : 'Envio pedido', d.status === 'erro' ? `Erro anterior: ${d.motivo || '—'}` : null)
}))

router.post('/documentos/:id/marcar-lancado', requireAcao(MENU, 'marcar_lancado'), rota(async (req, sb) => {
  const d = await documento(req, sb)
  const numero = texto(req.body?.numero, 60)
  if (!numero) throw new Aviso('Informe o número do lançamento no sistema.')
  const por = quem(req)
  await mover(sb, d, ['recebido', 'divergencia', 'fila', 'erro'], { status: 'lancado', motivo: 'Lançado manualmente', lancamento_numero: numero, lancado_em: new Date().toISOString(), lancado_por: por, envio_solicitado: false })
  await historico(sb, d.id, por, 'Marcado como lançado manualmente', `Lançamento ${numero}`)
}))

router.post('/documentos/:id/ignorar', requireAcao(MENU, 'ignorar'), rota(async (req, sb) => {
  const d = await documento(req, sb)
  const motivo = texto(req.body?.motivo, 1000)
  if (motivo.length < 5) throw new Aviso('Escreva o motivo para ignorar.')
  await mover(sb, d, ['recebido', 'divergencia', 'fila', 'erro'], { status: 'ignorado', motivo, envio_solicitado: false })
  await historico(sb, d.id, quem(req), 'Ignorado', motivo)
}))

// Volta um ignorado para o começo (mesma ação de ignorar)
router.post('/documentos/:id/restaurar', requireAcao(MENU, 'ignorar'), rota(async (req, sb) => {
  const d = await documento(req, sb)
  await mover(sb, d, ['ignorado'], { status: 'recebido', motivo: null, liberado_em: null, liberado_por: null, liberado_motivo: null })
  await historico(sb, d.id, quem(req), 'Restaurado')
  const novo = ok(await sb.from('ent_documentos').select('*').eq('id', d.id).single())
  return { status: await conferirEGravar(sb, novo, await montarContexto(sb)) }
}))

// Leitura agora. Pode levar alguns minutos na primeira vez: responde na hora e a tela acompanha pela situação
let lendo = null
router.post('/atualizar', requireAcao(MENU, 'atualizar'), rota(async (req, sb) => {
  if (!lendo) lendo = importar(sb, quem(req)).catch(e => console.error('[EntradaDocumentos] Leitura:', e.message)).finally(() => { lendo = null })
  return { iniciado: true }
}))

// ── Situação e listas de apoio ──
router.get('/situacao', rota(async (req, sb) => {
  const c = await lerConfig(sb)
  return {
    lendo: !!lendo || (!!c.import_trava_em && Date.now() - Date.parse(c.import_trava_em) < 20 * 60000), data_inicio: c.data_inicio, import_em: c.import_em, import_resultado: c.import_resultado,
    robos: Object.fromEntries(SISTEMAS.map(s => [s, { modo: c.robos?.[s]?.modo || 'desligado', pronto: robertyConfigurada() && !!c.robos?.[s]?.robot_key, falha: c.robos_estado?.[s] || null }])),
  }
}))

router.get('/apoio', rota(async (req, sb) => {
  const [deps, centrosDealer, centrosPlanilha, classif, dealer] = await Promise.all([
    sb.from('dim_departamentos').select('nome_departamento').eq('ativo', true).order('nome_departamento').then(ok),
    sb.from('ctb_centros_resultado').select('codigo, descricao').eq('ativo', true).order('codigo').then(ok),
    lerTudo(() => sb.from('ent_centros').select('codigo, nome').order('nome').order('sistema')),
    sb.from('dim_classificacao_compras').select('codigo, descricao').eq('ativo', true).order('descricao').then(ok),
    lerNotasDealer().catch(() => null),
  ])
  // Centros da planilha (MicroWork) primeiro; depois os da Controladoria que ela não tiver
  const centros = new Map(centrosPlanilha.map(c => [c.nome, c.codigo || '']))
  for (const c of centrosDealer) if (!centros.has(c.descricao)) centros.set(c.descricao, c.codigo || '')
  return {
    departamentos: [...new Set(deps.map(d => d.nome_departamento))], centros: [...centros].map(([centro, codigo]) => ({ codigo, centro })),
    classificacoes: classif.map(c => `${c.codigo} - ${c.descricao}`), naturezas: [...new Set((dealer?.notas || []).map(n => n.natureza))].filter(Boolean).sort((a, b) => parseInt(a, 10) - parseInt(b, 10)),
  }
}))

// ── Regras ──
const LISTAS = { tipos: v => TIPOS.includes(v), cfops: v => /^\d{4}$/.test(v), ncms: v => /^\d{2,8}$/.test(v), fornecedores: v => /^[A-Z0-9]{8}$|^\d{11}$|^[A-Z0-9]{14}$/.test(v), cst_esperados: v => /^\d{2,3}$/.test(v), empresa_ids: v => UUID.test(v) }
const NOME_LISTA = { tipos: 'tipo', cfops: 'CFOP', ncms: 'NCM', fornecedores: 'CNPJ/CPF do fornecedor', cst_esperados: 'CST', empresa_ids: 'empresa' }
function lerRegra(body) {
  const r = { nome: texto(body?.nome, 120), fornecedor_nome: texto(body?.fornecedor_nome, 120) || null, ativo: body?.ativo !== false, tem_chassi: typeof body?.tem_chassi === 'boolean' ? body.tem_chassi : null, observacao: texto(body?.observacao, 1000) || null, revisar: texto(body?.revisar, 1000) || null, ...destinoDe(body) }
  if (!r.nome) throw new Aviso('Dê um nome para a regra.')
  if (erroRateio(r.rateio)) throw new Aviso(erroRateio(r.rateio))
  if (!r.natureza_operacao && !r.rateio.length && !r.departamento && !r.conta && !r.classificacao) throw new Aviso('Preencha pelo menos um campo do que o robô lança.')
  for (const [k, valido] of Object.entries(LISTAS)) {
    r[k] = [...new Set((Array.isArray(body?.[k]) ? body[k] : []).map(v => (k === 'empresa_ids' ? String(v) : soDoc(v))).filter(Boolean))]
    const ruim = r[k].find(v => !valido(v))
    if (ruim) throw new Aviso(`${NOME_LISTA[k]} inválido: ${ruim}.`)
  }
  if (!r.tipos.length && !r.cfops.length && !r.ncms.length && !r.fornecedores.length && r.tem_chassi === null) throw new Aviso('Escolha pelo menos uma condição além da empresa (tipo, fornecedor, CFOP, NCM ou chassi).')
  return r
}
// Quem não é administrador só mexe em regra das próprias empresas
async function conferirEscopoRegra(req, regra) {
  const ids = await escopo(req)
  if (ids && (!regra.empresa_ids?.length || regra.empresa_ids.some(e => !ids.includes(e)))) throw new Aviso('Você só pode mexer em regras das empresas liberadas para você.', 403)
}
async function regraPorId(req, sb) {
  if (!UUID.test(req.params.id)) throw new Aviso('Regra inválida.')
  const r = ok(await sb.from('ent_regras').select('*').eq('id', req.params.id).maybeSingle())
  if (!r) throw new Aviso('Regra não encontrada.', 404)
  await conferirEscopoRegra(req, r)
  return r
}
// Depois de mexer nas regras, os pendentes são conferidos de novo por trás (sem segurar a tela)
const reconferirDepois = (sb) => { montarContexto(sb).then(ctx => reconferirPendentes(sb, ctx)).catch(e => console.error('[EntradaDocumentos] Reconferência:', e.message)) }

router.get('/regras', rota(async (req, sb) => {
  const ids = await escopo(req)
  const regras = await lerTudo(() => sb.from('ent_regras').select('*').order('nome').order('id'))
  return ids ? regras.filter(r => !r.empresa_ids.length || r.empresa_ids.some(e => ids.includes(e))) : regras
}))
router.post('/regras', requireAcao(MENU, 'criar_regra'), rota(async (req, sb) => {
  const lista = Array.isArray(req.body?.regras) ? req.body.regras.slice(0, 300) : [req.body]
  const novas = lista.map(b => ({ ...lerRegra(b), criado_por: quem(req) }))
  for (const r of novas) await conferirEscopoRegra(req, r)
  const g = ok(await sb.from('ent_regras').insert(novas).select('id'))
  reconferirDepois(sb)
  return { criadas: g.length }
}))
router.put('/regras/:id', requireAcao(MENU, 'editar_regra'), rota(async (req, sb) => {
  const atual = await regraPorId(req, sb)
  const r = lerRegra(req.body)
  await conferirEscopoRegra(req, r)
  ok(await sb.from('ent_regras').update({ ...r, atualizado_em: new Date().toISOString(), atualizado_por: quem(req) }).eq('id', atual.id))
  reconferirDepois(sb)
}))
router.delete('/regras/:id', requireAcao(MENU, 'excluir_regra'), rota(async (req, sb) => {
  const r = await regraPorId(req, sb)
  ok(await sb.from('ent_regras').delete().eq('id', r.id))
  reconferirDepois(sb)
}))

// Planilha "Fornecedores x Centro de Resultado": sem gravar devolve a prévia. Só acrescenta: CNPJ que já tem regra
// própria naquela empresa fica como está, para não desfazer o que alguém já revisou.
router.post('/regras/planilha', requireAcao(MENU, 'importar_regras'), rota(async (req, sb) => {
  const buf = Buffer.from(String(req.body?.arquivo || ''), 'base64')
  if (!buf.length) throw new Aviso('Escolha a planilha.')
  let lida
  try { lida = lerPlanilha(buf) } catch (e) { throw new Aviso(e.message) }
  const r = await importarPlanilha(sb, lida, { ids: await escopo(req), por: quem(req), gravar: req.body?.gravar === true })
  if (r.criadas) reconferirDepois(sb)
  return r
}))

// Sugestões: fornecedor que, no Dealer.net, entrou quase sempre com a mesma natureza. Só propõe; quem cria é a pessoa.
router.get('/sugestoes', requireAcao(MENU, 'criar_regra'), rota(async (req, sb) => {
  const ids = await escopo(req)
  const [{ notas }, empresas, regras] = await Promise.all([lerNotasDealer(), sb.from('dim_empresas').select('id, cnpj, empresa_visual').then(ok), lerTudo(() => sb.from('ent_regras').select('fornecedores, empresa_ids, natureza_operacao').not('natureza_operacao', 'is', null).order('id'))])
  const porCnpj = new Map(empresas.filter(e => !e.empresa_visual && (!ids || ids.includes(e.id))).map(e => [soDoc(e.cnpj), e.id]))
  const comRegra = new Set(regras.flatMap(r => r.fornecedores))
  const grupos = new Map()
  for (const n of notas) {
    if (!porCnpj.has(n.empresa) || !n.emitente || comRegra.has(n.emitente) || comRegra.has(n.emitente.slice(0, 8))) continue
    if (!grupos.has(n.emitente)) grupos.set(n.emitente, { cnpj: n.emitente, nome: n.emitente_nome, total: 0, naturezas: new Map(), empresas: new Set(), cfops: new Set() })
    const g = grupos.get(n.emitente)
    g.total++
    g.naturezas.set(n.natureza, (g.naturezas.get(n.natureza) || 0) + 1)
    g.empresas.add(porCnpj.get(n.empresa))
    n.cfops.forEach(c => g.cfops.add(c))
  }
  const out = []
  let varias = 0
  for (const g of grupos.values()) {
    if (g.total < 3) continue
    const [natureza, qtd] = [...g.naturezas].sort((a, b) => b[1] - a[1])[0]
    if (qtd / g.total < 0.95) { varias++; continue }
    out.push({ fornecedor: g.cnpj, nome: g.nome, natureza, notas: g.total, percentual: Math.round((qtd / g.total) * 100), empresa_ids: [...g.empresas], cfops_entrada: [...g.cfops].sort() })
  }
  return { sugestoes: out.sort((a, b) => b.notas - a.notas), com_varias_naturezas: varias }
}))

// ── Configuração (engrenagem) ──
router.get('/config', requireAcao(MENU, 'configurar'), rota(async (req, sb) => {
  const c = await lerConfig(sb)
  return {
    data_inicio: c.data_inicio, conferencias: Object.fromEntries(Object.keys(PADRAO).map(k => [k, { nome: NOMES[k], ...PADRAO[k], ...(c.conferencias?.[k] || {}) }])), condicoes: c.condicoes || [], robos: c.robos || {},
    chave_api: robertyConfigurada(), atualizado_em: c.atualizado_em, atualizado_por: c.atualizado_por,
    campos: Object.entries(CAMPOS).map(([id, v]) => ({ id, label: v.label, numero: !!v.numero })),
    operadores: Object.entries(OPERADORES).map(([id, v]) => ({ id, label: v.label, numero: !!v.num, texto: !!v.teste, sem_valor: !!v.semValor })),
  }
}))
router.put('/config', requireAcao(MENU, 'configurar'), rota(async (req, sb) => {
  const b = req.body || {}
  const atual = await lerConfig(sb)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.data_inicio || '') || Number.isNaN(Date.parse(b.data_inicio))) throw new Aviso('Data inicial inválida.')
  const conferencias = Object.fromEntries(Object.keys(PADRAO).map(k => [k, { ativa: b.conferencias?.[k]?.ativa !== false, obrigatoria: b.conferencias?.[k]?.obrigatoria !== false }]))
  const condicoes = (Array.isArray(b.condicoes) ? b.condicoes : []).slice(0, 50).map((c, i) => {
    const n = { id: UUID.test(c?.id) ? c.id : crypto.randomUUID(), nome: texto(c?.nome, 80), ativa: c?.ativa !== false, obrigatoria: c?.obrigatoria !== false, tipos: (c?.tipos || []).filter(t => TIPOS.includes(t)), campo: c?.campo, operador: c?.operador, valor: texto(String(c?.valor ?? ''), 300) }
    if (!condicaoValida(n)) throw new Aviso(`Condição ${i + 1}: preencha nome, campo, comparação e valor.`)
    return n
  })
  const robos = Object.fromEntries(SISTEMAS.map(s => {
    const r = b.robos?.[s] || {}
    const n = { modo: MODOS.includes(r.modo) ? r.modo : 'desligado', robot_key: texto(r.robot_key, 200), limite_min: Math.min(240, Math.max(5, parseInt(r.limite_min, 10) || 30)) }
    if (n.modo !== 'desligado' && !n.robot_key) throw new Aviso(`Informe a chave do robô do ${s} antes de ligar.`)
    if (n.modo === 'automatico' && !(conferencias.ja_lancada.ativa && conferencias.ja_lancada.obrigatoria)) throw new Aviso('No modo Automático a conferência "Já lançada no sistema" precisa estar ligada e obrigatória, para não lançar em dobro.')
    return [s, n]
  }))
  ok(await sb.from('ent_config').update({ data_inicio: b.data_inicio, conferencias, condicoes, robos, robos_estado: {}, atualizado_em: new Date().toISOString(), atualizado_por: quem(req) }).eq('id', 1))
  // Data inicial mais antiga: libera a leitura dos que tinham ficado de fora
  if (b.data_inicio < atual.data_inicio) ok(await sb.from('ent_chaves_anteriores').delete().gte('emissao', b.data_inicio))
  reconferirDepois(sb)
}))

export default router
