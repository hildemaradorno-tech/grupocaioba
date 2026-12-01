import { Router } from 'express'
import { lerUltimaConsulta, atualizarContasReceber } from '../services/hondaContasReceber.js'

const router = Router()

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)

// GET /api/honda/contas-a-receber — última consulta gravada (igual para todos os usuários).
// A consulta à API do MicroWork roda sozinha 1x ao dia (5h) ou no botão "Atualizar" (POST abaixo).
router.get('/contas-a-receber', wrap(async (req, res) => {
  res.json(await lerUltimaConsulta())
}))

// POST /api/honda/contas-a-receber/atualizar — consulta o MicroWork agora e grava para todos.
// Liberado para todos que acessam a tela (requireMenuLike('honda') no server.js), igual ao botão da tela (v1.0.94).
router.post('/contas-a-receber/atualizar', wrap(async (req, res) => {
  try {
    res.json(await atualizarContasReceber({ origem: 'manual', usuario: req.user?.email || null }))
  } catch (e) {
    const naoConfigurado = /MICROWORK_API_TOKEN/.test(e.message)
    res.status(naoConfigurado ? 503 : 502).json({ error: 'falha_consulta', message: e.message })
  }
}))

export default router
