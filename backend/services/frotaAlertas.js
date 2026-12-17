/**
 * Controle de Frota › alerta de licenciamento e IPVA por e-mail (08/12/2026; IPVA desde 10/12/2026; seguros desde 15/12/2026: 'seg:<id>', fim da vigência).
 * Uma vez por dia (frota_config.horario_envio, fuso Campo Grande) lê vw_frota_licenciamento e vw_frota_ipva — a mesma fonte da tela —
 * e manda a cada destinatário UM e-mail com os veículos que entraram em novo marco: 30 dias, 7 dias ou vencido.
 * Cada marco sai uma vez por veículo/exercício/item/destinatário (frota_alertas_enviados; item 'lic', 'ipva' ou 'ipva:<parcela>'). Os marcos são faixas, não dias
 * exatos: se o backend ficar parado no dia certo, o aviso sai na próxima execução.
 * Destinatário que não é administrador recebe só os veículos das empresas liberadas no cadastro dele.
 */
import cron from 'node-cron'
import { getSupabaseAdmin } from './supabaseAdmin.js'
import { enviarEmail, meioEnvio, PORTAL_URL } from './emailService.js'
import { agoraLocal } from './projetosEmailConfig.js'
import { batimento, registrar } from './monitorRotinas.js'

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const dataBr = (d) => String(d).slice(0, 10).split('-').reverse().join('/')
export const marcoDe = (dias) => (dias < 0 ? 'vencido' : dias <= 7 ? '7' : dias <= 30 ? '30' : null)
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data || [] }

function situacao(dias) {
  if (dias < 0) return `Vencido há ${-dias} dia(s)`
  return dias === 0 ? 'Vence hoje' : `Vence em ${dias} dia(s)`
}

const td = 'padding:6px 10px;border:1px solid #e2e8f0'
const resumoDe = (itens) => {
  const vencidos = itens.filter(i => i.dias < 0).length
  const aVencer = itens.length - vencidos
  return [vencidos && `${vencidos} vencido(s)`, aVencer && `${aVencer} a vencer`].filter(Boolean).join(' e ')
}
function tabela(titulo, itens, rotuloExercicio, aguardando, colExercicio = 'Exercício') {
  if (!itens.length) return ''
  const linhas = [...itens].sort((a, b) => a.dias - b.dias).map(i => `<tr>
    <td style="${td}"><strong>${esc(i.placa)}</strong></td><td style="${td}">${esc(i.modelo)}</td><td style="${td}">${esc(i.empresa)}</td>
    <td style="${td}">${esc(i.condutor || 'Sem condutor')}</td><td style="${td}">${esc(rotuloExercicio(i))}</td><td style="${td}">${dataBr(i.prazo)}</td>
    <td style="${td};color:${i.dias < 0 ? '#b91c1c' : '#b45309'}"><strong>${situacao(i.dias)}</strong>${i.doc === 'aguardando' ? `<br/>${aguardando}` : ''}</td></tr>`).join('')
  return `<p style="margin-top:16px"><strong>${titulo}: ${resumoDe(itens)}</strong></p>
    <table style="border-collapse:collapse;font-size:12px"><tr style="background:#f1f5f9;text-align:left">
      ${['Placa', 'Modelo', 'Loja', 'Condutor', colExercicio, 'Prazo', 'Situação'].map(h => `<th style="${td}">${h}</th>`).join('')}</tr>${linhas}</table>`
}

export function montarEmail(nome, itens) {
  const lic = itens.filter(i => i.tipo === 'lic')
  const ipva = itens.filter(i => i.tipo === 'ipva')
  const ident = itens.filter(i => i.tipo === 'multa_id')
  const pag = itens.filter(i => i.tipo === 'multa_pg')
  const seg = itens.filter(i => i.tipo === 'seg')
  const assunto = [lic.length && `licenciamento ${resumoDe(lic)}`, ipva.length && `IPVA ${resumoDe(ipva)}`,
    ident.length && `identificação de condutor ${resumoDe(ident)}`, pag.length && `multa a pagar ${resumoDe(pag)}`,
    seg.length && `seguro ${resumoDe(seg)}`].filter(Boolean).join('; ')
  return {
    subject: `Frota: ${assunto}`,
    html: `<div style="font-family:sans-serif;font-size:13px;color:#1e293b">
      <p>Olá, ${esc(nome)}.</p>
      <p>Veículos da frota com pendência no portal.</p>
      ${tabela('Licenciamento', lic, i => String(i.exercicio), 'CRLV-e aguardando conferência')}
      ${tabela('IPVA', ipva, i => (i.total_parcelas ? `${i.exercicio} — parcela ${i.numero}/${i.total_parcelas}` : `${i.exercicio} — cota única`), 'Comprovante aguardando conferência')}
      ${tabela('Multas — prazo para identificar o condutor', ident, i => i.auto_infracao, 'Identificação aguardando conferência', 'Auto de infração')}
      ${tabela('Multas — boleto a pagar', pag, i => i.auto_infracao, 'Comprovante aguardando conferência', 'Auto de infração')}
      ${tabela('Seguros — fim da vigência', seg, i => i.seguradora, '', 'Seguradora')}
      <p style="margin-top:16px">Só sai da lista com o documento anexado e conferido no portal (CRLV-e, comprovante do IPVA, identificação do condutor ou comprovante da multa); o seguro, quando a apólice nova é incluída (Renovar):<br/><a href="${PORTAL_URL}/frota">${PORTAL_URL}/frota</a></p></div>`,
  }
}

async function enviarAlertas(sb, config) {
  if (!meioEnvio().meio) throw new Error('E-mail não configurado no backend')
  const [usuarios, grupos, acessos, pendLic, pendIpva, multas, empresas, condutores, seguros] = (await Promise.all([
    sb.from('usuarios').select('id, nome, nome_completo, email, ativo, grupo_id').in('id', config.destinatarios_ids),
    sb.from('grupos_acesso').select('id, is_admin'),
    sb.from('permissoes_empresa_usuario').select('usuario_id, empresa_id').in('usuario_id', config.destinatarios_ids),
    sb.from('vw_frota_licenciamento').select('veiculo_id, placa, modelo, empresa_id, exercicio, prazo, dias, documento_status').in('status', ['vencido', 'a_vencer']),
    sb.from('vw_frota_ipva').select('veiculo_id, placa, modelo, empresa_id, exercicio, parcela_id, numero, total_parcelas, prazo, dias, comprovante_status').in('status', ['vencido', 'a_vencer']),
    sb.from('vw_frota_multas').select('id, veiculo_id, placa, modelo, empresa_id, auto_infracao, data_infracao, criado_em, funcionario_nome, prazo_identificacao, vencimento_boleto, dias_identificacao, dias_pagamento, status_identificacao, status_pagamento, st_identificacao, st_pagamento')
      .or('status_identificacao.in.(vencido,a_vencer),status_pagamento.in.(vencido,a_vencer)'),
    sb.from('dim_empresas').select('id, empresa_fantasia, nome_empresa'),
    sb.from('frota_condutores').select('veiculo_id, funcionario_nome').is('data_fim', null),
    sb.from('vw_frota_seguros').select('id, veiculo_id, placa, modelo, empresa_id, seguradora, vigencia_fim, dias').in('status', ['vencido', 'a_vencer']).eq('veiculo_situacao', 'em_uso'),
  ])).map(ok)
  const porMenu = new Map()
  {
    const { data: linhasMenu } = await sb.from('permissoes_empresa_usuario_menu').select('usuario_id, empresas')
      .eq('menu', 'frota').in('usuario_id', config.destinatarios_ids)
    for (const l of linhasMenu || []) porMenu.set(l.usuario_id, new Set(l.empresas || []))
  }
  const pendentes = [
    ...pendLic.map(p => ({ ...p, tipo: 'lic', item: 'lic', doc: p.documento_status })),
    ...pendIpva.map(p => ({ ...p, tipo: 'ipva', item: p.parcela_id ? `ipva:${p.parcela_id}` : 'ipva', doc: p.comprovante_status })),
    // multas: o condutor da linha é o da multa; exercicio = ano da infração (chave do registro de envio)
    ...multas.filter(m => ['vencido', 'a_vencer'].includes(m.status_identificacao)).map(m => ({
      ...m, tipo: 'multa_id', item: `mid:${m.id}`, exercicio: Number(String(m.data_infracao || m.criado_em || '').slice(0, 4)) || 0, prazo: m.prazo_identificacao, dias: m.dias_identificacao,
      doc: m.st_identificacao, condutorMulta: m.funcionario_nome || 'Não identificado' })),
    ...multas.filter(m => ['vencido', 'a_vencer'].includes(m.status_pagamento)).map(m => ({
      ...m, tipo: 'multa_pg', item: `mpg:${m.id}`, exercicio: Number(String(m.data_infracao || m.criado_em || '').slice(0, 4)) || 0, prazo: m.vencimento_boleto, dias: m.dias_pagamento,
      doc: m.st_pagamento, condutorMulta: m.funcionario_nome || 'Não identificado' })),
    // seguros: exercicio = ano do fim da vigência (chave do registro de envio)
    ...seguros.map(s => ({ ...s, tipo: 'seg', item: `seg:${s.id}`, exercicio: Number(String(s.vigencia_fim).slice(0, 4)), prazo: s.vigencia_fim })),
  ]
  if (!pendentes.length) return
  const enviados = ok(await sb.from('frota_alertas_enviados').select('veiculo_id, exercicio, item, marco, usuario_id')
    .in('usuario_id', config.destinatarios_ids).in('veiculo_id', [...new Set(pendentes.map(p => p.veiculo_id))])
    .gte('exercicio', Math.min(...pendentes.map(p => p.exercicio))))

  const chave = (v, e, i, m, u) => `${v}|${e}|${i}|${m}|${u}`
  const jaFoi = new Set(enviados.map(e => chave(e.veiculo_id, e.exercicio, e.item, e.marco, e.usuario_id)))
  const admins = new Set(grupos.filter(g => g.is_admin).map(g => g.id))
  const nomeEmpresa = new Map(empresas.map(e => [e.id, e.empresa_fantasia || e.nome_empresa]))
  const condutor = new Map(condutores.map(c => [c.veiculo_id, c.funcionario_nome]))

  const erros = []
  for (const u of usuarios) {
    if (u.ativo === false || !u.email) continue
    // Matriz Empresa: empresas personalizadas do menu, senão as da aba Liberar Acessos
    const liberadas = porMenu.get(u.id) || new Set(acessos.filter(a => a.usuario_id === u.id).map(a => a.empresa_id))
    const itens = pendentes
      .filter(p => admins.has(u.grupo_id) || liberadas.has(p.empresa_id))
      .map(p => ({ ...p, marco: marcoDe(p.dias), empresa: nomeEmpresa.get(p.empresa_id), condutor: p.condutorMulta || condutor.get(p.veiculo_id) }))
      .filter(p => p.marco && !jaFoi.has(chave(p.veiculo_id, p.exercicio, p.item, p.marco, u.id)))
    if (!itens.length) continue
    try {
      await enviarEmail({ to: u.email, ...montarEmail(u.nome_completo || u.nome || '', itens) })
      ok(await sb.from('frota_alertas_enviados').upsert(
        itens.map(i => ({ veiculo_id: i.veiculo_id, exercicio: i.exercicio, item: i.item, marco: i.marco, usuario_id: u.id })), { ignoreDuplicates: true }))
    } catch (e) { erros.push(e.message) } // um destinatário com erro não impede os outros; tenta de novo no dia seguinte
  }
  if (erros.length) throw new Error(`${erros.length} e-mail(s) com erro: ${[...new Set(erros)].join('; ')}`)
}

export function iniciarSchedulerFrota() {
  const sb = getSupabaseAdmin()
  if (!sb) return console.warn('[Frota] Supabase não configurado — alerta de licenciamento desativado.')
  cron.schedule('*/5 * * * *', async () => {
    batimento('frota-licenciamento')
    try {
      const { data: config, error } = await sb.from('frota_config').select('*').eq('id', 1).maybeSingle()
      if (error) throw new Error(error.message)
      if (!config?.email_ativo || !config.destinatarios_ids?.length) return
      const { data: hoje, hora } = agoraLocal()
      if (hora < config.horario_envio || config.ultima_exec === hoje) return
      // update condicional: com mais de um backend ligado (localhost + Railway) só um reserva o dia
      const reservado = ok(await sb.from('frota_config').update({ ultima_exec: hoje }).eq('id', 1)
        .or(`ultima_exec.is.null,ultima_exec.lt.${hoje}`).select('id'))
      if (reservado.length) await registrar('frota-licenciamento', () => enviarAlertas(sb, config))
    } catch (e) { console.error('[Frota] Erro no alerta de licenciamento:', e.message) }
  })
  console.log('[Frota] Alerta de licenciamento iniciado (Controle de Frota › engrenagem).')
}
