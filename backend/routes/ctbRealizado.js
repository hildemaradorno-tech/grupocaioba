import { Router } from 'express'
import { sincronizarRazao, estadoSincronizacao, lancamentosDaConta } from '../services/livroRazao.js'

// Gestão › DRE Gerencial — realizado do Livro Razão (SharePoint, só leitura). Ver services/livroRazao.js.
const router = Router()
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)

// POST /api/ctb-realizado/sincronizar  { forcar?: true } — relê os arquivos novos/alterados (em segundo plano)
router.post('/sincronizar', wrap(async (req, res) => {
  res.json(await sincronizarRazao({ forcar: req.body?.forcar === true }))
}))

// GET /api/ctb-realizado/status — andamento da última leitura
router.get('/status', (req, res) => res.json(estadoSincronizacao()))

// GET /api/ctb-realizado/lancamentos?empresas=id,id&de=AAAA-MM-01&ate=AAAA-MM-01&conta=3110101001[&centro=005000]
router.get('/lancamentos', wrap(async (req, res) => {
  const empresaIds = String(req.query.empresas || '').split(',').filter(Boolean)
  const { de, ate, conta } = req.query
  if (!empresaIds.length || !de || !ate || !conta) return res.status(400).json({ error: 'Informe empresas, de, ate e conta.' })
  const lancamentos = await lancamentosDaConta({
    empresaIds, de, ate, contaDigitos: String(conta).replace(/\D/g, ''),
    centro: req.query.centro !== undefined ? String(req.query.centro) : undefined,
  })
  res.json({ lancamentos })
}))

export default router
