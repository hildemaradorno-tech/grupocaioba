/**
 * Lançamento de Entrada de Documentos › conferências do documento (29/12/2026). Funções puras: não gravam nada.
 * Cada conferência devolve { id, nome, situacao, detalhe, obrigatoria } com situacao:
 *   ok | reprovada | sem_fonte | encontrada (já lançada)
 * Obrigatória que não deu "ok" segura o documento em Divergência; informativa só aparece no detalhe.
 */
import { chaveValida, soDoc } from './leitorXml.js'
import { procurarLancada } from './jaLancadas.js'

export const PADRAO = {
  regra: { ativa: true, obrigatoria: true }, fiscal: { ativa: true, obrigatoria: true },
  ja_lancada: { ativa: true, obrigatoria: true }, pedido: { ativa: true, obrigatoria: false },
}
export const NOMES = { regra: 'Regra cadastrada', fiscal: 'Validação fiscal', ja_lancada: 'Já lançada no sistema', pedido: 'Pedido de compra' }
const CAMPOS_DESTINO = ['natureza_operacao', 'departamento', 'conta', 'classificacao']
const br = (n) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// ── Regra cadastrada ──
const casaFornecedor = (lista, cnpj) => lista.some(f => (f.length === 8 ? cnpj.startsWith(f) && cnpj.length === 14 : f === cnpj))
function pontos(regra, doc, item) {
  let p = 0
  if (regra.empresa_ids?.length) { if (!regra.empresa_ids.includes(doc.empresa_id)) return -1; p += 1 }
  if (regra.tipos?.length) { if (!regra.tipos.includes(doc.tipo)) return -1; p += 2 }
  if (regra.tem_chassi !== null && regra.tem_chassi !== undefined) { if (regra.tem_chassi !== doc.tem_chassi) return -1; p += 4 }
  if (regra.cfops?.length) { if (!regra.cfops.includes(item.cfop)) return -1; p += 8 }
  if (regra.ncms?.length) {
    const casou = regra.ncms.filter(n => item.ncm?.startsWith(n)).sort((a, b) => b.length - a.length)[0]
    if (!casou) return -1
    p += 16 + casou.length // NCM completo vence o começo do NCM
  }
  if (regra.fornecedores?.length) { if (!casaFornecedor(regra.fornecedores, doc.emitente_cnpj || '')) return -1; p += 64 + (regra.fornecedores.includes(doc.emitente_cnpj) ? 1 : 0) }
  return p
}
// Rateio entre centros de resultado: [{ codigo, centro, percentual }]. Vazio é aceito; preenchido precisa somar 100%
export const MAX_CENTROS = 30
export const lerRateio = (v) => (Array.isArray(v) ? v : []).map(l => ({ codigo: String(l?.codigo ?? '').trim().slice(0, 20), centro: String(l?.centro ?? '').trim().slice(0, 120), percentual: Math.round((Number(l?.percentual) || 0) * 100) / 100 })).filter(l => l.centro || l.codigo || l.percentual)
export function erroRateio(rateio) {
  if (!rateio.length) return null
  if (rateio.length > MAX_CENTROS) return `O rateio aceita até ${MAX_CENTROS} centros.`
  if (rateio.some(l => !l.centro)) return 'Informe o centro de resultado em todas as linhas do rateio.'
  if (rateio.some(l => !(l.percentual > 0))) return 'Todo centro do rateio precisa de um percentual maior que zero.'
  if (new Set(rateio.map(l => norm(l.centro))).size !== rateio.length) return 'O mesmo centro de resultado aparece mais de uma vez no rateio.'
  const soma = Math.round(rateio.reduce((a, l) => a + l.percentual, 0) * 100) / 100
  return soma === 100 ? null : `O rateio soma ${br(soma)}%. Precisa fechar em 100%.`
}
export const destinoDe = (r) => ({ ...Object.fromEntries(CAMPOS_DESTINO.map(k => [k, r?.[k]?.trim?.() || null])), rateio: lerRateio(r?.rateio) })
const vazio = (v) => !v || (Array.isArray(v) && !v.length)
const igual = (a, b) => { const f = v => JSON.stringify(Array.isArray(v) ? [...v].sort((x, y) => (x.centro < y.centro ? -1 : 1)).map(l => [l.centro, l.percentual]) : v); return f(a) === f(b) }
const NOME_CAMPO = { natureza_operacao: 'natureza de operação', departamento: 'departamento', conta: 'conta', classificacao: 'classificação', rateio: 'centro de resultado' }

// Vale a regra mais específica; o campo que ela deixar em branco vem da próxima regra que também sirva.
// Ex.: a regra do CNPJ diz os centros de resultado e uma regra por tipo de documento diz a natureza.
export function escolherRegra(regras, doc) {
  const ativas = regras.filter(r => r.ativo)
  const itens = doc.dados?.itens?.length ? doc.dados.itens : [{}]
  const reprovar = (detalhe, regra) => ({ situacao: 'reprovada', detalhe, regra })
  const usadas = []
  let final = null, principal = null
  for (const item of itens) {
    const cand = ativas.map(r => ({ r, p: pontos(r, doc, item), d: destinoDe(r) })).filter(x => x.p >= 0).sort((a, b) => b.p - a.p)
    const nome = item.descricao ? `"${item.descricao.slice(0, 60)}" (CFOP ${item.cfop || '—'}, NCM ${item.ncm || '—'})` : 'o documento'
    if (!cand.length) return reprovar(`Nenhuma regra cadastrada para ${nome}.`)
    const destino = {}
    const doItem = [cand[0].r]
    for (const campo of Object.keys(cand[0].d)) {
      const dono = cand.find(x => !vazio(x.d[campo]))
      destino[campo] = dono ? dono.d[campo] : cand[0].d[campo]
      if (!dono) continue
      const empate = cand.find(x => x.p === dono.p && !vazio(x.d[campo]) && !igual(x.d[campo], dono.d[campo]))
      if (empate) return reprovar(`As regras "${dono.r.nome}" e "${empate.r.nome}" servem igualmente para ${nome} e têm ${NOME_CAMPO[campo]} diferente. Deixe uma mais específica.`)
      if (!doItem.includes(dono.r)) doItem.push(dono.r)
    }
    const cst = doItem.find(r => r.cst_esperados?.length && !r.cst_esperados.includes(item.cst))
    if (cst) return reprovar(`CST ${item.cst || 'não informado'} em ${nome}; a regra "${cst.nome}" espera ${cst.cst_esperados.join(', ')}.`, cand[0].r)
    doItem.forEach(r => { if (!usadas.includes(r)) usadas.push(r) })
    if (!final) { final = destino; principal = cand[0].r; continue }
    const difere = Object.keys(final).find(k => !igual(final[k], destino[k]))
    if (difere) return reprovar(`Os itens caem em regras diferentes ("${principal.nome}" e "${cand[0].r.nome}"): ${NOME_CAMPO[difere]} não é a mesma informação para todos.`)
  }
  const faltas = [
    ...usadas.filter(r => r.revisar).map(r => `A regra "${r.nome}" está a revisar: ${r.revisar}`),
    ...usadas.filter(r => erroRateio(lerRateio(r.rateio))).map(r => `Regra "${r.nome}": ${erroRateio(lerRateio(r.rateio))}`),
    ...(final.natureza_operacao ? [] : [`Falta a natureza de operação: preencha na regra "${principal.nome}" ou crie uma regra mais geral com ela.`]),
  ]
  if (faltas.length) return { ...reprovar(faltas.join(' '), principal), destino: final }
  return { situacao: 'ok', regra: principal, destino: final, detalhe: `${usadas.map(r => r.nome).join(' + ')} → ${final.natureza_operacao}${final.rateio.length ? ` · ${final.rateio.map(l => `${l.centro} ${br(l.percentual)}%`).join(', ')}` : ''}` }
}

// ── Validação fiscal ──
const AUTORIZADO = { NFE: ['100', '150'], CTE: ['100', '150'], NFSE: ['100', '101', '102', '103', '107'] } // NFS-e: 101 = substituição, 107 = MEI
export function validarFiscal(doc) {
  const d = doc.dados || {}
  const falhas = []
  if (!AUTORIZADO[doc.tipo]?.includes(d.autorizacao?.cstat)) falhas.push(`Documento sem autorização válida (situação ${d.autorizacao?.cstat || 'não informada'}${d.autorizacao?.mensagem ? `: ${d.autorizacao.mensagem}` : ''}).`)
  if (d.ambiente && d.ambiente !== '1') falhas.push('Documento emitido em ambiente de homologação (teste).')
  if (doc.tipo !== 'NFSE' && !chaveValida(doc.chave)) falhas.push('Chave de acesso com dígito verificador inválido.')
  if (d.tp_nf === '0') falhas.push('É uma nota de ENTRADA do próprio emitente (devolução ou retorno registrado por ele): não gera entrada normal aqui.')
  if (!(Number(doc.valor_total) > 0)) falhas.push('Valor total zerado.')
  if (doc.tipo === 'NFE' && d.totais) {
    const t = d.totais
    const soma = (d.itens || []).filter(i => i.soma_total).reduce((a, i) => a + i.valor, 0)
    if (Math.abs(soma - t.vProd) > 0.05) falhas.push(`Soma dos itens (${br(soma)}) diferente do total de produtos (${br(t.vProd)}).`)
    const nf = t.vProd - t.vDesc - t.vICMSDeson + t.vST + t.vFCPST + t.vICMSMonoReten + t.vFrete + t.vSeg + t.vOutro + t.vII + t.vIPI + t.vIPIDevol + t.vServ
    // ICMS desonerado pode ou não ser abatido do total (indDeduzDeson)
    if (Math.abs(nf - t.vNF) > 0.05 && Math.abs(nf + t.vICMSDeson - t.vNF) > 0.05) falhas.push(`Total calculado (${br(nf)}) diferente do total da nota (${br(t.vNF)}).`)
  }
  return falhas.length ? { situacao: 'reprovada', detalhe: falhas.join(' ') } : { situacao: 'ok', detalhe: 'Documento autorizado, chave válida e valores fechando.' }
}

// ── Condições extras (engrenagem) ──
export const CAMPOS = {
  valor_total: { label: 'Valor total', numero: true, ler: d => [Number(d.valor_total) || 0] },
  dias_emissao: { label: 'Dias desde a emissão', numero: true, ler: (d, agora) => [d.emissao ? Math.floor((agora - Date.parse(d.emissao)) / 86400000) : 0] },
  qtd_itens: { label: 'Quantidade de itens', numero: true, ler: d => [d.dados?.itens?.length || 0] },
  emitente_cnpj: { label: 'CNPJ do fornecedor', ler: d => [d.emitente_cnpj] },
  emitente_nome: { label: 'Nome do fornecedor', ler: d => [d.emitente_nome] },
  emitente_uf: { label: 'UF do fornecedor', ler: d => [d.dados?.emitente?.uf] },
  natureza: { label: 'Natureza no XML', ler: d => [d.dados?.natureza] },
  serie: { label: 'Série', ler: d => [d.serie] },
  cfop: { label: 'CFOP (todos os itens)', ler: d => (d.dados?.itens || []).map(i => i.cfop) },
  ncm: { label: 'NCM (todos os itens)', ler: d => (d.dados?.itens || []).map(i => i.ncm) },
  cst: { label: 'CST (todos os itens)', ler: d => (d.dados?.itens || []).map(i => i.cst) },
  pedido: { label: 'Pedido no XML', ler: d => [(d.dados?.pedidos || []).join(', ')] },
}
const norm = (v) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim()
export const OPERADORES = {
  igual: { label: 'é igual a', teste: (a, b) => norm(a) === norm(b), num: (a, b) => a === b },
  diferente: { label: 'é diferente de', teste: (a, b) => norm(a) !== norm(b), num: (a, b) => a !== b },
  um_de: { label: 'é um destes (separe por vírgula)', teste: (a, b) => String(b).split(',').some(x => norm(x) === norm(a)) },
  contem: { label: 'contém', teste: (a, b) => norm(a).includes(norm(b)) },
  nao_contem: { label: 'não contém', teste: (a, b) => !norm(a).includes(norm(b)) },
  comeca: { label: 'começa com', teste: (a, b) => norm(a).startsWith(norm(b)) },
  preenchido: { label: 'está preenchido', teste: (a) => !!norm(a), semValor: true },
  menor_igual: { label: 'é no máximo', num: (a, b) => a <= b },
  maior_igual: { label: 'é no mínimo', num: (a, b) => a >= b },
}
export function condicaoValida(c) {
  const campo = CAMPOS[c?.campo], op = OPERADORES[c?.operador]
  if (!c?.nome?.trim() || !campo || !op) return false
  if (campo.numero) return !!op.num && String(c.valor ?? '').trim() !== '' && Number.isFinite(Number(String(c.valor).replace(',', '.')))
  return !!op.teste && (op.semValor || String(c.valor ?? '').trim() !== '')
}
function avaliarCondicao(c, doc, agora) {
  if (!condicaoValida(c)) return { situacao: 'reprovada', detalhe: 'Condição incompleta: revise na engrenagem.' }
  const campo = CAMPOS[c.campo], op = OPERADORES[c.operador]
  const valores = campo.ler(doc, agora)
  const alvo = campo.numero ? Number(String(c.valor).replace(',', '.')) : c.valor
  const ruim = valores.length ? valores.find(v => !(campo.numero ? op.num(v, alvo) : op.teste(v, alvo))) : ''
  const passou = valores.length > 0 && ruim === undefined && valores.every(v => (campo.numero ? op.num(v, alvo) : op.teste(v, alvo)))
  return passou ? { situacao: 'ok', detalhe: `${campo.label} ${op.label} ${op.semValor ? '' : c.valor}`.trim() }
    : { situacao: 'reprovada', detalhe: `Esperado: ${campo.label} ${op.label} ${op.semValor ? '' : c.valor}. Encontrado: ${ruim || 'vazio'}.` }
}

// ── Conferência completa ──
// ctx = { empresasPorCnpj: Map, regras, config, fontes, agora }
// → campos a gravar em ent_documentos (status recebe 'fila', 'divergencia' ou 'lancado')
export function conferir(doc, ctx) {
  const agora = ctx.agora || Date.now()
  const base = { conferido_em: new Date(agora).toISOString(), conferencias: [], regra_id: null, destino: doc.liberado_em ? doc.destino : null }
  if (doc.tipo === 'DESCONHECIDO') return { ...base, status: 'divergencia', motivo: doc.dados?.erro || 'XML não reconhecido.' }

  const emp = ctx.empresasPorCnpj.get(doc.destinatario_cnpj)
  const quem = doc.tipo === 'NFE' ? 'Destinatário' : 'Tomador'
  if (!emp) return { ...base, empresa_id: null, sistema: null, status: 'divergencia', motivo: `${quem} ${doc.destinatario_cnpj || 'não informado'} não está no cadastro de Empresas.` }
  if (!emp.sistema_dms) return { ...base, empresa_id: emp.id, sistema: null, status: 'divergencia', motivo: `A empresa ${emp.empresa_fantasia || emp.nome_empresa} está sem o Sistema (DMS) no cadastro de Empresas.` }
  const d = { ...doc, empresa_id: emp.id, sistema: emp.sistema_dms }
  base.empresa_id = emp.id
  base.sistema = emp.sistema_dms

  const cfg = (id) => ({ ...PADRAO[id], ...(ctx.config.conferencias?.[id] || {}) })
  const res = []
  const incluir = (id, nome, obrigatoria, r) => { res.push({ id, nome, obrigatoria, situacao: r.situacao, detalhe: r.detalhe }); return r }

  let regra = null
  if (cfg('regra').ativa) regra = incluir('regra', NOMES.regra, cfg('regra').obrigatoria, escolherRegra(ctx.regras, d))
  if (cfg('fiscal').ativa) incluir('fiscal', NOMES.fiscal, cfg('fiscal').obrigatoria, validarFiscal(d))
  let lancada = null
  if (cfg('ja_lancada').ativa) {
    lancada = procurarLancada(ctx.fontes, d, soDoc(emp.cnpj), agora)
    const situacao = { encontrada: 'encontrada', nao_encontrada: 'ok', duvida: 'reprovada', sem_fonte: 'sem_fonte' }[lancada.situacao]
    incluir('ja_lancada', NOMES.ja_lancada, cfg('ja_lancada').obrigatoria, { situacao, detalhe: lancada.detalhe })
  }
  if (cfg('pedido').ativa) {
    const p = d.dados?.pedidos || []
    incluir('pedido', NOMES.pedido, cfg('pedido').obrigatoria, { situacao: 'sem_fonte', detalhe: `Ainda não há relatório de pedidos para comparar. ${p.length ? `Pedido no XML: ${p.slice(0, 5).join(', ')}.` : 'O XML não traz número de pedido.'}` })
  }
  for (const c of ctx.config.condicoes || []) {
    if (!c.ativa || (c.tipos?.length && !c.tipos.includes(d.tipo))) continue
    incluir(`cond:${c.id}`, c.nome, c.obrigatoria !== false, avaliarCondicao(c, d, agora))
  }
  base.conferencias = res
  // Reprovada também guarda o que a regra diz: a pessoa vê o que falta e já começa a liberação preenchida
  if (regra?.destino) { base.regra_id = regra.regra.id; if (!doc.liberado_em) base.destino = regra.destino }

  // Já está no sistema: vale mesmo para documento liberado — nunca vai ao robô
  if (lancada?.situacao === 'encontrada') return { ...base, status: 'lancado', motivo: 'Já estava no sistema', lancamento_numero: lancada.nota.lancamento, lancado_por: 'Já estava no sistema', lancado_em: lancada.nota.movimento ? `${lancada.nota.movimento}T12:00:00-04:00` : base.conferido_em }
  if (doc.liberado_em) return { ...base, status: 'fila', motivo: null }
  const segura = res.filter(r => r.obrigatoria && r.situacao !== 'ok')
  if (segura.length) return { ...base, status: 'divergencia', motivo: segura.map(r => `${r.nome}: ${r.detalhe}`).join(' | ') }
  // Regra desligada ou informativa: sem natureza o robô não tem o que lançar
  if (regra && regra.situacao !== 'ok') return { ...base, status: 'divergencia', motivo: `${NOMES.regra}: ${regra.detalhe}` }
  if (!base.destino?.natureza_operacao) return { ...base, status: 'divergencia', motivo: 'Sem natureza de operação definida: cadastre uma regra ou libere informando a natureza.' }
  return { ...base, status: 'fila', motivo: null }
}
