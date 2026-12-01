import { Router } from 'express'
import { getVisao, calcularControles, definirFrequencia, espacoPasta, maioresArquivos } from '../services/sharepointMonitor.js'

// Governança › Monitor SharePoint (19/11/2026) — montado em /api/sharepoint-monitor com requireMenu('governanca/monitor-sharepoint')
const router = Router()
const wrap = fn => (req, res) => fn(req, res).catch(e => {
  console.error('[sharepoint-monitor]', e.message)
  res.status(e.status && e.status >= 400 ? e.status : 500).json({ error: e.message })
})

// GET /api/sharepoint-monitor/visao[?refresh=1] — planilhas, biblioteca, senha do app + pontos de controle
router.get('/visao', wrap(async (req, res) => {
  const v = await getVisao({ refresh: req.query.refresh === '1' })
  res.json({ ...v, controles: calcularControles(v) })
}))

// PUT /api/sharepoint-monitor/frequencia  { fonte_id, frequencia: diaria|semanal|mensal|manual }
router.put('/frequencia', wrap(async (req, res) => {
  const { fonte_id, frequencia } = req.body || {}
  await definirFrequencia(String(fonte_id || ''), String(frequencia || ''), req.user?.email || req.user?.id || null)
  res.json({ ok: true })
}))

// GET /api/sharepoint-monitor/espaco?caminho=/Pasta — conteúdo da pasta do maior para o menor (30/11/2026)
router.get('/espaco', wrap(async (req, res) => res.json(await espacoPasta(req.query.caminho))))
// GET /api/sharepoint-monitor/maiores?caminho=/Pasta&limite=50 — maiores arquivos dentro da pasta e subpastas
router.get('/maiores', wrap(async (req, res) => res.json(await maioresArquivos(req.query.caminho, { limite: req.query.limite }))))

export default router
