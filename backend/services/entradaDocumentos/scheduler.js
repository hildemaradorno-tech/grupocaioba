// Lançamento de Entrada de Documentos › rotinas automáticas (29/12/2026): leitura de hora em hora e robô a cada minuto.
import cron from 'node-cron'
import { getSupabaseAdmin } from '../supabaseAdmin.js'
import { batimento, registrar, resultado } from '../monitorRotinas.js'
import { importar } from './importador.js'
import { rodarRobo, robertyConfigurada } from './roberty.js'

export const ROTINA_LEITURA = 'entrada-documentos-leitura'
export const ROTINA_ROBO = 'entrada-documentos-robo'

export function iniciarSchedulerEntradaDocumentos() {
  const sb = getSupabaseAdmin()
  if (!sb) return console.warn('[EntradaDocumentos] Supabase não configurado — leitura automática desativada.')
  batimento(ROTINA_LEITURA)
  cron.schedule('12 * * * *', async () => {
    batimento(ROTINA_LEITURA)
    await registrar(ROTINA_LEITURA, () => importar(sb, 'automática')).catch(e => console.error('[EntradaDocumentos] Leitura:', e.message))
  })
  let rodando = false
  cron.schedule('* * * * *', async () => {
    batimento(ROTINA_ROBO)
    if (rodando || !robertyConfigurada()) return
    rodando = true
    try { await rodarRobo(sb); resultado(ROTINA_ROBO, { ok: true }) } catch (e) {
      resultado(ROTINA_ROBO, { ok: false, mensagem: e.message })
      console.error('[EntradaDocumentos] Robô:', e.message)
    } finally { rodando = false }
  })
  console.log('[EntradaDocumentos] Leitura de hora em hora iniciada' + (robertyConfigurada() ? ' e robô a cada minuto.' : ' (robô parado: falta ROBERTY_API_KEY).'))
}
