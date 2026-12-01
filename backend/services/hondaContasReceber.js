/**
 * hondaContasReceber.js
 *
 * Contas a Receber HONDA (/honda/contas-a-receber): guarda no Supabase a última consulta à API do
 * MicroWork (honda_contas_receber_snapshot, linha única) para todos os usuários verem os mesmos dados.
 * Atualiza de duas formas:
 *   - automática, 1x por dia a partir das 5h (fuso America/Campo_Grande). Tick a cada 5 min; se o backend
 *     estava fora do ar às 5h, roda assim que voltar no mesmo dia. A execução do dia é "reservada" com update
 *     condicional (não duplica com mais de um backend no ar, ex.: localhost + Railway);
 *   - manual, pelo botão "Atualizar" da tela (POST /api/honda/contas-a-receber/atualizar).
 * Depois de gravar, apaga as anotações (honda_contas_receber_anotacoes) dos títulos que não constam mais na API
 * (pagos/baixados). Só limpa se a API trouxe títulos — resposta vazia/estranha nunca apaga nada.
 * Desligar (ex.: só no localhost): HONDA_AUTO_DESATIVADO=true
 */
import cron from 'node-cron'
import { getSupabaseAdmin } from './supabaseAdmin.js'
import { isMicroworkConfigured, buscarGarantiasReceberHonda } from './microworkIntegracao.js'
import { batimento, resultado } from './monitorRotinas.js'

const FUSO = process.env.AUD_AGENDAMENTO_TZ || 'America/Campo_Grande'
const HORA_AUTO = process.env.HONDA_AUTO_HORA || '05:00'
const POR_SISTEMA = 'Sistema (agendamento)'

// ── Chave do título nas anotações ───────────────────────────────────────────
// ATENÇÃO: espelho de HondaGarantiasReceber.jsx (acharColuna, categoriaDoRegistro, valorColuna, dadosChave,
// osDoRegistro, chaveDoRegistro). Qualquer mudança lá precisa ser repetida aqui, senão a limpeza erra a chave.
function extrairLista(data) {
  if (Array.isArray(data)) return data
  if (data && typeof data === 'object') {
    for (const v of Object.values(data)) if (Array.isArray(v)) return v
  }
  return null
}

function acharColuna(row, nomeAlvo) {
  const chave = Object.keys(row).find(k => k.toLowerCase() === nomeAlvo.toLowerCase())
  return chave ? row[chave] : undefined
}

function categoriaDoRegistro(row) {
  const portador = String(acharColuna(row, 'Portador') ?? '').toUpperCase()
  if (portador.includes('REVIS')) return 'revisoes'
  if (portador.includes('SEGUR')) return 'seguradoras'
  if (portador.includes('GARANT')) return 'garantias'
  return null
}

function valorColuna(row, exato, solto, excluir) {
  const chaves = Object.keys(row)
  const k = chaves.find(c => exato.test(c)) || chaves.find(c => solto.test(c) && !(excluir && excluir.test(c)))
  return k ? String(row[k] ?? '').trim() : ''
}

function dadosChave(row) {
  return {
    empresa: valorColuna(row, /^empresa$/i, /fantasia|empresa/i, /cod|c[oó]digo|id/i),
    documento: valorColuna(row, /^documento$/i, /documento/i, /origem|fiscal|tipo/i),
    parcela: valorColuna(row, /^parcela$/i, /parcela/i, /valor|total|qtd|quant/i),
    nota_fiscal: valorColuna(row, /^nota.?fiscal$/i, /nota.?fiscal/i),
  }
}

function osDoRegistro(row) {
  const origem = valorColuna(row, /^origem.?documento$/i, /origem.?documento/i)
  const m = origem.match(/O\.?\s?S\.?\s*:?\s*(\d+)/i)
  return m ? m[1] : null
}

function chaveDoRegistro(row) {
  const d = dadosChave(row)
  const os = osDoRegistro(row)
  if (os) return ['OS', d.empresa, os].join('|')
  return [d.empresa, d.documento, d.parcela, d.nota_fiscal].join('|')
}

// ── Limpeza das anotações de títulos baixados ───────────────────────────────
async function limparAnotacoesBaixadas(sb, dados) {
  const emAberto = (extrairLista(dados) || []).filter(row => categoriaDoRegistro(row) !== null)
  if (emAberto.length === 0) return 0
  const chaves = new Set(emAberto.map(chaveDoRegistro))
  const { data, error } = await sb.from('honda_contas_receber_anotacoes').select('chave')
  if (error) throw error
  const obsoletas = (data || []).map(r => r.chave).filter(c => !chaves.has(c))
  for (let i = 0; i < obsoletas.length; i += 100) {
    const { error: errDel } = await sb.from('honda_contas_receber_anotacoes').delete().in('chave', obsoletas.slice(i, i + 100))
    if (errDel) throw errDel
  }
  return obsoletas.length
}

// ── Leitura / atualização ───────────────────────────────────────────────────
export async function lerUltimaConsulta() {
  const sb = getSupabaseAdmin()
  if (!sb) throw new Error('SUPABASE_SERVICE_KEY não configurada no backend.')
  const { data, error } = await sb
    .from('honda_contas_receber_snapshot')
    .select('dados, consultado_em, origem, consultado_por')
    .eq('id', 1)
    .maybeSingle()
  if (error) throw error
  return {
    dados: data?.dados ?? null,
    consultadoEm: data?.consultado_em ?? null,
    origem: data?.origem ?? null,
    consultadoPor: data?.consultado_por ?? null,
  }
}

let emAndamento = null // evita duas consultas simultâneas neste processo (clique duplo, manual + automática)

export function atualizarContasReceber({ origem, usuario }) {
  if (emAndamento) return emAndamento
  emAndamento = (async () => {
    const sb = getSupabaseAdmin()
    if (!sb) throw new Error('SUPABASE_SERVICE_KEY não configurada no backend.')
    if (!isMicroworkConfigured()) throw new Error('MICROWORK_API_TOKEN não configurado no ambiente.')

    const dados = await buscarGarantiasReceberHonda()
    const consultadoEm = new Date().toISOString()
    const lista = extrairLista(dados)
    const { error } = await sb.from('honda_contas_receber_snapshot').upsert({
      id: 1, dados, consultado_em: consultadoEm, origem, consultado_por: usuario, total_registros: lista ? lista.length : null,
    }, { onConflict: 'id' })
    if (error) throw error

    let anotacoesRemovidas = 0
    try { anotacoesRemovidas = await limparAnotacoesBaixadas(sb, dados) } catch (e) {
      console.error('[Honda Contas a Receber] Consulta gravada, mas a limpeza das anotações falhou:', e.message)
    }
    return { dados, consultadoEm, origem, consultadoPor: usuario, anotacoesRemovidas }
  })().finally(() => { emAndamento = null })
  return emAndamento
}

// ── Agendamento diário ──────────────────────────────────────────────────────
function agoraLocal() {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date()).map(x => [x.type, x.value])
  )
  return { data: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` }
}

async function tickAutomatico() {
  const sb = getSupabaseAdmin()
  const { data: hoje, hora } = agoraLocal()
  if (hora < HORA_AUTO) return

  // Reserva a execução de hoje (só um backend consegue)
  const { data: reservado } = await sb.from('honda_contas_receber_snapshot')
    .update({ ultima_auto_data: hoje })
    .eq('id', 1)
    .or(`ultima_auto_data.is.null,ultima_auto_data.neq.${hoje}`)
    .select('id')
  if (!reservado?.length) return

  const inicio = Date.now()
  try {
    const r = await atualizarContasReceber({ origem: 'automatica', usuario: POR_SISTEMA })
    resultado('honda-contas-receber', { ok: true, inicio, mensagem: `${r.anotacoesRemovidas} anotação(ões) de títulos baixados removida(s)` })
    console.log(`[Honda Contas a Receber] Atualização automática concluída (${r.anotacoesRemovidas} anotações removidas).`)
  } catch (e) {
    // Libera o dia para uma nova tentativa no próximo tick
    await sb.from('honda_contas_receber_snapshot').update({ ultima_auto_data: null }).eq('id', 1).eq('ultima_auto_data', hoje)
    resultado('honda-contas-receber', { ok: false, inicio, mensagem: e.message })
    console.error('[Honda Contas a Receber] Erro na atualização automática:', e.message)
  }
}

export function iniciarSchedulerHondaContasReceber() {
  if (process.env.HONDA_AUTO_DESATIVADO === 'true') {
    console.log('[Honda Contas a Receber] Atualização automática desativada por HONDA_AUTO_DESATIVADO=true.')
    return
  }
  if (!getSupabaseAdmin()) {
    console.warn('[Honda Contas a Receber] SUPABASE_URL/SUPABASE_SERVICE_KEY não configurados — atualização automática desativada.')
    return
  }
  cron.schedule('*/5 * * * *', () => {
    batimento('honda-contas-receber')
    tickAutomatico().catch(err => console.error('[Honda Contas a Receber] Erro no tick:', err.message))
  })
  console.log(`[Honda Contas a Receber] Scheduler iniciado (1x ao dia a partir das ${HORA_AUTO}, fuso ${FUSO}).`)
}
