import { Router } from 'express'
import { lerUltimaConsulta, atualizarContasReceber } from '../services/hondaContasReceber.js'
import { nomesEmpresasPermitidas, normalizar } from '../middleware/authMiddleware.js'

const router = Router()

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)

// Não-admin (ou "Visualizar como") só recebe os títulos das empresas liberadas no cadastro do Usuário.
// A empresa vem na coluna NomeFantasia da API. req.perfil é preenchido pelo requireMenuLike do server.js.
async function somenteEmpresasPermitidas(req, resposta) {
  if (req.perfil?.is_admin) return resposta
  const nomes = await nomesEmpresasPermitidas(req.perfil?.id, 'honda/contas-a-receber')
  const permitida = row => {
    const k = Object.keys(row || {}).find(c => /^(nome.?fantasia|empresa)$/i.test(c))
    return !!k && nomes.has(normalizar(row[k]))
  }
  const cortar = v => {
    if (Array.isArray(v)) return v.filter(permitida)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Array.isArray(x) ? x.filter(permitida) : x]))
    return null
  }
  return { ...resposta, dados: resposta.dados == null ? null : cortar(resposta.dados) }
}

// GET /api/honda/contas-a-receber — última consulta gravada (a mesma para todos, cortada por empresa).
// A consulta à API do MicroWork roda sozinha 1x ao dia (5h) ou no botão "Atualizar" (POST abaixo).
router.get('/contas-a-receber', wrap(async (req, res) => {
  res.json(await somenteEmpresasPermitidas(req, await lerUltimaConsulta()))
}))

// POST /api/honda/contas-a-receber/atualizar — consulta o MicroWork agora e grava para todos.
// Liberado para todos que acessam a tela (requireMenuLike('honda') no server.js), igual ao botão da tela (v1.0.94).
router.post('/contas-a-receber/atualizar', wrap(async (req, res) => {
  try {
    const resposta = await atualizarContasReceber({ origem: 'manual', usuario: req.user?.email || null })
    res.json(await somenteEmpresasPermitidas(req, resposta))
  } catch (e) {
    const naoConfigurado = /MICROWORK_API_TOKEN/.test(e.message)
    res.status(naoConfigurado ? 503 : 502).json({ error: 'falha_consulta', message: e.message })
  }
}))

export default router
