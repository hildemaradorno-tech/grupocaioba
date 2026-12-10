/**
 * Controle de Frota › códigos de infração (10/12/2026).
 * Baixa a planilha oficial "Tabela com código de infrações" (RENAINF, Ministério dos Transportes) e atualiza frota_infracoes.
 * Roda sozinho quando a última carga tem mais de 30 dias (verifica uma vez por dia, de madrugada) e pela engrenagem
 * › Atualizar códigos (POST /api/frota/infracoes/atualizar). Código cadastrado à mão (origem 'manual') só é trocado
 * se a planilha oficial passar a trazer o mesmo código. O valor da multa não vem na planilha (calculado na tela).
 */
import cron from 'node-cron'
import XLSX from 'xlsx'
import { getSupabaseAdmin } from './supabaseAdmin.js'

export const URL_RENAINF = 'https://www.gov.br/transportes/pt-br/centrais-de-conteudo/tabela-codigo-infracoes-renainf-xlsx/@@download/file'
const DIAS = 30

// "7 - Gravíss 3X", "Gravíss 30 X", "3 - Leve 50%", "4 – Média", "---"
export function lerGravidade(texto) {
  const t = String(texto || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const gravidade = /graviss/.test(t) ? 'gravissima' : /grave/.test(t) ? 'grave' : /media/.test(t) ? 'media' : /leve/.test(t) ? 'leve' : null
  const pontosTexto = t.match(/^\s*(\d+)\s*[-–]/)
  const pontos = pontosTexto ? Number(pontosTexto[1]) : ({ leve: 3, media: 4, grave: 5, gravissima: 7 }[gravidade] ?? null)
  const vezes = t.match(/(\d+)\s*x/)
  const multiplicador = vezes ? Number(vezes[1]) : /50\s*%/.test(t) ? 0.5 : 1
  return { gravidade, pontos: gravidade ? pontos : null, multiplicador }
}

export function lerPlanilha(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer' })
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' })
  const cab = rows.findIndex(r => /c[oó]digo/i.test(String(r[0])) && /desdob/i.test(String(r[1])))
  if (cab < 0) throw new Error('A planilha oficial mudou de formato (não achei as colunas Código e Desdob.).')
  const linhas = new Map()
  for (const r of rows.slice(cab + 1)) {
    const codigo = String(r[0]).replace(/\D/g, '')
    if (!/^\d{4}$/.test(codigo) || !String(r[2]).trim()) continue
    const desdobramento = Number(String(r[1]).replace(/\D/g, '') || 0)
    linhas.set(`${codigo}|${desdobramento}`, {
      codigo, desdobramento, descricao: String(r[2]).trim().replace(/\s+/g, ' '), amparo_legal: String(r[3]).trim() || null,
      infrator: String(r[4]).trim() || null, gravidade_texto: String(r[5]).trim() || null, ...lerGravidade(r[5]),
      orgao_competente: String(r[6]).trim() || null, origem: 'oficial', atualizado_por: 'planilha oficial RENAINF',
    })
  }
  if (linhas.size < 100) throw new Error(`A planilha oficial veio com só ${linhas.size} códigos; nada foi alterado.`)
  return [...linhas.values()]
}

export async function atualizarInfracoes() {
  const sb = getSupabaseAdmin()
  try {
    const r = await fetch(URL_RENAINF, { signal: AbortSignal.timeout(60000) })
    if (!r.ok) throw new Error(`O site do governo respondeu ${r.status}.`)
    const linhas = lerPlanilha(Buffer.from(await r.arrayBuffer()))
    const agora = new Date().toISOString()
    for (let i = 0; i < linhas.length; i += 500) {
      const { error } = await sb.from('frota_infracoes').upsert(linhas.slice(i, i + 500).map(l => ({ ...l, atualizado_em: agora })), { onConflict: 'codigo,desdobramento' })
      if (error) throw new Error(error.message)
    }
    await sb.from('frota_config').update({ infracoes_atualizadas_em: agora, infracoes_qtd: linhas.length, infracoes_erro: null }).eq('id', 1)
    return { quantidade: linhas.length, atualizado_em: agora }
  } catch (e) {
    await sb.from('frota_config').update({ infracoes_erro: `${new Date().toISOString().slice(0, 10)}: ${e.message}` }).eq('id', 1)
    throw e
  }
}

export function iniciarAtualizacaoInfracoes() {
  const sb = getSupabaseAdmin()
  if (!sb) return
  cron.schedule('20 3 * * *', async () => {
    try {
      const { data } = await sb.from('frota_config').select('infracoes_atualizadas_em').eq('id', 1).maybeSingle()
      const ultima = data?.infracoes_atualizadas_em ? new Date(data.infracoes_atualizadas_em) : null
      if (ultima && Date.now() - ultima.getTime() < DIAS * 86400000) return
      const { quantidade } = await atualizarInfracoes()
      console.log(`[Frota] Códigos de infração atualizados: ${quantidade}.`)
    } catch (e) { console.error('[Frota] Erro ao atualizar os códigos de infração:', e.message) }
  }, { timezone: 'America/Campo_Grande' })
}
