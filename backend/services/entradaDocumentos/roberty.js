/**
 * Lançamento de Entrada de Documentos › envio ao robô pela API da Roberty (29/12/2026). https://docs.api.roberty.app
 * Regra de ouro: na dúvida se o robô lançou, o documento vai para "Erro no lançamento" para alguém conferir no
 * sistema. Só volta sozinho para a fila quando a Roberty RECUSOU o pedido (nada foi executado).
 */
import axios from 'axios'
import { lerConfig, montarContexto, conferirEGravar, ok } from './importador.js'

const URL_API = () => (process.env.ROBERTY_API_URL || 'https://api.roberty.app/v4/public').replace(/\/$/, '')
export const robertyConfigurada = () => !!process.env.ROBERTY_API_KEY
export const MODOS = ['desligado', 'teste', 'automatico']
const PAUSA_FALHA_MIN = 5
const CONFERIR = 'Confira no sistema antes de reenviar.'

const cliente = (metodo, caminho, dados) => axios({ method: metodo, url: URL_API() + caminho, data: dados, timeout: 30_000,
  headers: { 'x-roberty-api-key': process.env.ROBERTY_API_KEY }, validateStatus: () => true })

// Valor de cada centro: os centavos do arredondamento ficam no maior, para a soma fechar no total do documento
export function ratear(rateio, total) {
  const cent = Math.round((Number(total) || 0) * 100)
  const linhas = (rateio || []).map(l => ({ codigo: l.codigo || '', centro: l.centro, percentual: l.percentual, valor: Math.round((cent * l.percentual) / 100) }))
  if (!linhas.length) return []
  const maior = linhas.reduce((a, l) => (l.percentual > a.percentual ? l : a))
  maior.valor += cent - linhas.reduce((a, l) => a + l.valor, 0)
  return linhas.map(l => ({ ...l, valor: l.valor / 100 }))
}

export function montarArgs(doc, empresaCnpj) {
  return {
    documento_id: doc.id, sistema: doc.sistema, empresa_cnpj: empresaCnpj, tipo: doc.tipo, chave: doc.chave, numero: doc.numero, serie: doc.serie,
    emitente_cnpj: doc.emitente_cnpj, emitente_nome: doc.emitente_nome, valor_total: Number(doc.valor_total), data_emissao: doc.emissao, caminho_xml: doc.sp_caminho,
    natureza_operacao: doc.destino?.natureza_operacao || '', departamento: doc.destino?.departamento || '', centros_resultado: ratear(doc.destino?.rateio, doc.valor_total),
    conta: doc.destino?.conta || '', classificacao: doc.destino?.classificacao || '',
  }
}

const finalizar = async (sb, envio, situacao, status, motivo, lancamento = null, resposta = null) => ok(await sb.rpc('ent_finalizar_envio', {
  p_envio: envio, p_situacao: situacao, p_status: status, p_motivo: motivo, p_lancamento: lancamento, p_resposta: resposta }))

async function marcarFalha(sb, sistema, mensagem) {
  const { robos_estado: atual } = ok(await sb.from('ent_config').select('robos_estado').eq('id', 1).single())
  ok(await sb.from('ent_config').update({ robos_estado: { ...atual, [sistema]: mensagem ? { mensagem, em: new Date().toISOString() } : null } }).eq('id', 1))
}

// O robô responde { resultado, numero_lancamento, mensagem }; aceita também texto JSON ou dentro de outro campo
export function lerResposta(r) {
  let o = r
  for (let i = 0; i < 3 && o; i++) {
    if (typeof o === 'string') { try { o = JSON.parse(o) } catch { return null } }
    if (o?.resultado) return { resultado: String(o.resultado).trim().toUpperCase(), numero: o.numero_lancamento ? String(o.numero_lancamento).trim() : null, mensagem: o.mensagem ? String(o.mensagem).slice(0, 1000) : null }
    o = o?.response ?? o?.data ?? o?.body ?? null
  }
  return null
}

async function acompanhar(sb, envio, config) {
  const minutos = (Date.now() - Date.parse(envio.iniciado_em)) / 60000
  if (!envio.webhook_call_id) { // o backend parou entre reservar e receber o número da execução
    if (minutos > 3) await finalizar(sb, envio.id, 'sem_confirmacao', 'erro', `O envio ficou sem confirmação da Roberty. ${CONFERIR}`)
    return
  }
  const limite = Number(config.robos?.[envio.sistema]?.limite_min) || 30
  let r
  try { r = await cliente('get', `/webhook/robot/response/${encodeURIComponent(envio.webhook_call_id)}`) } catch (e) { r = { status: 0, data: { message: e.message } } }
  const st = r.status === 200 ? r.data?.status : null
  if (['SUCCESS', 'DONE'].includes(st)) {
    const x = lerResposta(r.data.response)
    if (x?.resultado === 'LANCADO') return finalizar(sb, envio.id, 'sucesso', 'lancado', x.mensagem, x.numero, r.data)
    if (x?.resultado === 'JA_LANCADA') return finalizar(sb, envio.id, 'ja_lancada', 'lancado', x.mensagem || 'O robô encontrou o documento já lançado', x.numero, r.data)
    if (x?.resultado === 'ERRO') return finalizar(sb, envio.id, 'erro', 'erro', x.mensagem || 'O robô informou erro sem mensagem.', null, r.data)
    return finalizar(sb, envio.id, 'resposta_invalida', 'erro', `O robô terminou, mas não respondeu no formato combinado. ${CONFERIR}`, null, r.data)
  }
  if (st === 'ERROR' || st === 'INTERRUPTED') return finalizar(sb, envio.id, st.toLowerCase(), 'erro', `${st === 'ERROR' ? 'O robô parou com erro' : 'A execução do robô foi interrompida'}. ${CONFERIR}`, null, r.data)
  if (minutos > limite) return finalizar(sb, envio.id, 'tempo_esgotado', 'erro', `O robô não respondeu em ${limite} minutos. ${CONFERIR}`, null, r.data)
}

async function enviarProximo(sb, sistema, robo, config) {
  const falha = config.robos_estado?.[sistema]
  if (falha && Date.now() - Date.parse(falha.em) < PAUSA_FALHA_MIN * 60000) return
  let q = sb.from('ent_documentos').select('*').eq('status', 'fila').eq('sistema', sistema)
  if (robo.modo === 'teste') q = q.eq('envio_solicitado', true)
  const [candidato] = ok(await q.order('envio_solicitado', { ascending: false }).order('status_em').limit(1))
  if (!candidato) return
  // Última conferência com os relatórios de agora: pode ter sido lançado à mão desde a última leitura
  const ctx = await montarContexto(sb)
  if (await conferirEGravar(sb, candidato, ctx) !== 'fila') return
  const doc = ok(await sb.from('ent_documentos').select('*').eq('id', candidato.id).single())
  const cnpj = [...ctx.empresasPorCnpj].find(([, e]) => e.id === doc.empresa_id)?.[0]
  if (doc.status !== 'fila' || !cnpj) return
  const args = montarArgs(doc, cnpj)
  const envio = ok(await sb.rpc('ent_reservar_envio', { p_documento: doc.id, p_args: args, p_por: doc.envio_solicitado ? 'Envio manual' : 'Automático' }))
  if (!envio) return // outro backend pegou
  let r
  try { r = await cliente('post', `/webhook/robot/request/${encodeURIComponent(robo.robot_key)}`, { args }) } catch (e) {
    // Sem conexão nenhuma o pedido não chegou; qualquer outra queda deixa dúvida
    const naoChegou = ['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN'].includes(e.code)
    await finalizar(sb, envio, 'falha_envio', naoChegou ? 'fila' : 'erro', naoChegou ? null : `Falha de comunicação ao enviar (${e.code || e.message}). ${CONFERIR}`)
    return marcarFalha(sb, sistema, `Sem comunicação com a Roberty (${e.code || e.message}).`)
  }
  if (r.status === 200 && r.data?.webhookCallId) {
    ok(await sb.from('ent_envios').update({ webhook_call_id: r.data.webhookCallId, situacao: 'enviado' }).eq('id', envio))
    if (falha) await marcarFalha(sb, sistema, null)
    return
  }
  const codigo = r.data?.error?.code || r.data?.code || r.data?.message || (typeof r.data?.error === 'string' ? r.data.error : '') || `HTTP ${r.status}`
  const recusado = (r.status >= 400 && r.status < 500) || r.status === 503 // 503 da Roberty = nenhum runner disponível
  await finalizar(sb, envio, 'recusado', recusado ? 'fila' : 'erro', recusado ? null : `A Roberty respondeu com erro (${codigo}). ${CONFERIR}`, null, r.data ?? null)
  // Envio manual recusado continua marcado, para sair quando o robô voltar
  if (recusado && doc.envio_solicitado) ok(await sb.from('ent_documentos').update({ envio_solicitado: true }).eq('id', doc.id).eq('status', 'fila'))
  await marcarFalha(sb, sistema, `A Roberty recusou o envio: ${codigo}.`)
}

// Uma volta: acompanha o que está em execução e envia o próximo de cada sistema livre
export async function rodarRobo(sb) {
  if (!robertyConfigurada()) return
  const config = await lerConfig(sb)
  const abertos = ok(await sb.from('ent_envios').select('*').is('finalizado_em', null))
  for (const e of abertos) await acompanhar(sb, e, config)
  const ocupados = new Set(ok(await sb.from('ent_envios').select('sistema').is('finalizado_em', null)).map(e => e.sistema))
  for (const [sistema, robo] of Object.entries(config.robos || {})) {
    if (robo.modo !== 'desligado' && MODOS.includes(robo.modo) && robo.robot_key && !ocupados.has(sistema)) await enviarProximo(sb, sistema, robo, config)
  }
}
