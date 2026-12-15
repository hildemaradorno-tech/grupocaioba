// Controle de Armazenamento de Veículos Novos (15/12/2026): botão "Atualizar do Dealer.net".
// Lê agora o estoque do SharePoint (services/armazenamentoEstoque.js) e só acrescenta veículos novos.
import { Router } from 'express'
import { getSupabaseAdmin } from '../services/supabaseAdmin.js'
import { requireAcao } from '../middleware/authMiddleware.js'
import { atualizarEstoqueAgora } from '../services/armazenamentoAlertas.js'

const router = Router()
let emAndamento = null // dois cliques ao mesmo tempo esperam a mesma leitura

router.post('/atualizar-estoque', requireAcao('armazenamento-veiculos', 'criar'), async (req, res) => {
  const sb = getSupabaseAdmin()
  if (!sb) return res.status(500).json({ error: 'Supabase não configurado no backend' })
  try {
    if (!emAndamento) emAndamento = atualizarEstoqueAgora(sb, req.user?.emailReal || req.user?.email || 'manual').finally(() => { emAndamento = null })
    res.json(await emAndamento)
  } catch (e) {
    res.status(502).json({ error: e.message })
  }
})

export default router
