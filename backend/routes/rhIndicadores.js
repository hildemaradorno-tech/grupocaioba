import { Router } from 'express'
import { empregadosClassificados } from '../services/rhTurnover.js'

// BI › Geral › Indicadores de RH (23/12/2026). Montado em server.js com requireMenu('bi/indicadores-rh') e
// filtrarPorEmpresa: quem não é admin só recebe os funcionários das empresas liberadas (campo empresa_nome).
const router = Router()
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)

// GET /api/rh-indicadores/empregados?refresh=1 → { arquivo, modificadoEm, lidoEm, empregados: [...] }
// Relatório "Relacao de Empregados III" do SharePoint com empresa e agrupamento do cargo (sem salário e CPF).
// refresh = 1 relê o arquivo (senão vale a última leitura, seja de quando for).
router.get('/empregados', wrap(async (req, res) => {
  try {
    res.json(await empregadosClassificados({ refresh: req.query.refresh === '1', ultima: true }))
  } catch (e) {
    if (e.status) return res.status(e.status).json({ error: e.message })
    throw e
  }
}))

export default router
