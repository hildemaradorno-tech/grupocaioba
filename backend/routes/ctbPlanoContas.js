import { Router } from 'express'
import axios from 'axios'
import { isConfigured, graphGet } from '../services/graphClient.js'

// Estrutura Contábil › Atualizar do SharePoint.
// Lê a pasta "Banco de Dados - Contabilidade/1 - Plano de Contas" e usa só os arquivos com
// "planoconta" no nome (ex.: CAIOBA TRUCKS_PlanoConta.xlsx, "CAIOBA IMPLEMENTOS - planoconta2026.txt");
// "Plano de Contas - Padrão.xlsx" e outros ficam de fora. O backend só entrega os arquivos —
// a leitura, a comparação com o Supabase e a gravação são feitas no frontend, iguais à importação manual.
const router = Router()
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)

const PASTA = '/Banco de Dados - Contabilidade/1 - Plano de Contas'
const ehPlanoConta = (nome) => /planoconta/i.test(String(nome || '').replace(/[\s_-]/g, '')) && /\.(xlsx|xls|txt)$/i.test(nome)

async function listar() {
  const driveId = process.env.SHAREPOINT_DRIVE_ID
  if (!driveId) throw new Error('SHAREPOINT_DRIVE_ID não configurado no ambiente')
  let pasta
  try {
    pasta = await graphGet(`/drives/${driveId}/root:${PASTA}:/children`)
  } catch (err) {
    throw new Error(`Não foi possível acessar a pasta SharePoint "${PASTA}": ${err.response?.data?.error?.message || err.message}`)
  }
  return (pasta.value || []).filter(f => f.file && ehPlanoConta(f.name))
}

// GET /api/ctb-plano-contas/arquivos            → só nome, data e tamanho (leve: usado para avisar de atualização)
// GET /api/ctb-plano-contas/arquivos?conteudo=1 → também o conteúdo de cada arquivo em base64
router.get('/arquivos', wrap(async (req, res) => {
  if (!isConfigured()) return res.status(503).json({ error: 'SharePoint não configurado no backend.' })
  const arquivos = await listar()
  const comConteudo = req.query.conteudo === '1'
  const saida = []
  for (const f of arquivos) {
    const item = { nome: f.name, modificadoEm: f.lastModifiedDateTime || null, tamanho: f.size || 0 }
    if (comConteudo) {
      const url = f['@microsoft.graph.downloadUrl']
      if (!url) { item.erro = 'Arquivo sem link de download.'; saida.push(item); continue }
      const r = await axios.get(url, { responseType: 'arraybuffer', timeout: 60_000 })
      item.conteudoBase64 = Buffer.from(r.data).toString('base64')
    }
    saida.push(item)
  }
  saida.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  res.json({ pasta: PASTA, arquivos: saida })
}))

export default router
