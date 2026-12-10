/**
 * Aprovação de comentário de tarefa (09/12/2026).
 *
 * Dois grupos de rota:
 *  - pedirRouter  (montado em /api/projetos, exige o módulo Projetos): opções de aprovador, pedir e cancelar.
 *  - aprovadorRouter (montado em /api/projetos-aprovacao, só login): a página do link do e-mail —
 *    o aprovador pode não ter acesso ao módulo Projetos. Só o aprovador escolhido ou um administrador consegue responder.
 */
import { Router } from 'express'
import {
  opcoesAprovadores, solicitarAprovacao, cancelarAprovacao, detalheAprovacao, responderAprovacao,
} from '../services/projetosComentarioAprovacao.js'

const wrap = fn => async (req, res) => {
  try { await fn(req, res) } catch (err) {
    if (!err.status) console.error('[Projetos] Aprovação de comentário:', err.message)
    res.status(err.status || 500).json({ error: err.message || 'Erro inesperado.' })
  }
}

export const pedirRouter = Router()

// GET /api/projetos/aprovadores/opcoes — usuários ativos do portal
pedirRouter.get('/aprovadores/opcoes', wrap(async (req, res) => {
  res.json(await opcoesAprovadores())
}))

// POST /api/projetos/comentarios/:id/solicitar-aprovacao  body: { aprovador_id }
pedirRouter.post('/comentarios/:id/solicitar-aprovacao', wrap(async (req, res) => {
  if (!req.body?.aprovador_id) return res.status(400).json({ error: 'Escolha quem deve aprovar.' })
  res.json(await solicitarAprovacao({ comentarioId: req.params.id, aprovadorId: req.body.aprovador_id, usuarioEmail: req.user?.email }))
}))

// POST /api/projetos/comentarios/:id/cancelar-aprovacao
pedirRouter.post('/comentarios/:id/cancelar-aprovacao', wrap(async (req, res) => {
  res.json(await cancelarAprovacao({ comentarioId: req.params.id }))
}))

export const aprovadorRouter = Router()

// GET /api/projetos-aprovacao/comentarios/:id
aprovadorRouter.get('/comentarios/:id', wrap(async (req, res) => {
  res.json(await detalheAprovacao({ comentarioId: req.params.id, usuarioEmail: req.user?.email }))
}))

// POST /api/projetos-aprovacao/comentarios/:id/responder  body: { aprovado: true|false, motivo }
aprovadorRouter.post('/comentarios/:id/responder', wrap(async (req, res) => {
  res.json(await responderAprovacao({
    comentarioId: req.params.id,
    aprovado: req.body?.aprovado === true,
    motivo: req.body?.motivo,
    usuarioEmail: req.user?.email,
    visualizandoComo: !!req.user?.visualizandoComo,
  }))
}))
