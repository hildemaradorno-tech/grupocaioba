import { Router } from 'express'
import { isConfigured } from '../services/graphClient.js'
import { getNpsDaf, clearNpsDafCache } from '../services/sharepointNpsDaf.js'

// BI › Pesquisa NPS DAF (30/12/2026). Montado em server.js com requireMenu('bi/nps-daf') e filtrarPorEmpresa
// (cada usuário recebe só as entrevistas das empresas liberadas).
const router = Router()

// GET /api/nps-daf/entrevistas — respostas de todos os meses; ?refresh=1 relê a pasta do SharePoint.
router.get('/entrevistas', async (req, res, next) => {
  try {
    if (!isConfigured()) return res.status(503).json({ error: 'sharepoint_not_configured' })
    if (req.query.refresh) clearNpsDafCache()
    res.json(await getNpsDaf())
  } catch (e) { next(e) }
})

export default router
