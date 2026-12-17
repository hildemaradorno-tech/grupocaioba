import { gzip } from 'zlib'
import { promisify } from 'util'
import { Router } from 'express'
import { isConfigured } from '../services/graphClient.js'
import { getCampanhasCrm, clearCampanhasCrmCache, getPassagensOs, clearPassagensOsCache, gerarArquivoGeracaoCampanhas } from '../services/sharepointAgendamentoCrm.js'
import { requireMenu } from '../middleware/authMiddleware.js'
import { getSupabaseAdmin } from '../services/supabaseAdmin.js'

const router = Router()

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)

// GET /api/agendamento-crm/campanhas — contatos das campanhas CRM (RCR038), todos os anos
router.get('/campanhas', wrap(async (req, res) => {
  if (!isConfigured()) return res.status(503).json({ error: 'sharepoint_not_configured' })
  res.json(await getCampanhasCrm())
}))

// POST /api/agendamento-crm/campanhas/refresh — invalida cache e relê a pasta
router.post('/campanhas/refresh', wrap(async (req, res) => {
  if (!isConfigured()) return res.status(503).json({ error: 'sharepoint_not_configured' })
  clearCampanhasCrmCache()
  res.json(await getCampanhasCrm())
}))

// As O.S. e agendamentos da Trucks + Motos passam de 20 MB em JSON; compactados (gzip) ficam perto de 1,5 MB.
const compactar = promisify(gzip)
async function enviarCompactado(req, res, dados) {
  if (!/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return res.json(dados)
  const corpo = await compactar(JSON.stringify(dados))
  res.set({ 'Content-Type': 'application/json; charset=utf-8', 'Content-Encoding': 'gzip' }).vary('Accept-Encoding')
  res.send(corpo)
}

// GET /api/agendamento-crm/passagens — O.S. (ROF001 + MicroWork das Motos) e agendamentos (ROF037 + MicroWork)
router.get('/passagens', wrap(async (req, res) => {
  if (!isConfigured()) return res.status(503).json({ error: 'sharepoint_not_configured' })
  await enviarCompactado(req, res, await getPassagensOs())
}))

// POST /api/agendamento-crm/passagens/refresh
router.post('/passagens/refresh', wrap(async (req, res) => {
  if (!isConfigured()) return res.status(503).json({ error: 'sharepoint_not_configured' })
  clearPassagensOsCache()
  await enviarCompactado(req, res, await getPassagensOs())
}))

// POST /api/agendamento-crm/geracao-campanhas/gerar — aba Geração de Campanhas, botão Gerar: grava no SharePoint
// o Excel com as 3 linhas do filtro de O.S. do Dealer.net (TIPO, TABELA, COLUNA, OPERADOR, OPERADOR VALOR) para o
// Robert Automation ler. Corpo: { inicial, final, restricao, distribuicao } em 'AAAA-MM-DD' + intervalo (minutos).
router.post('/geracao-campanhas/gerar', requireMenu('bi/agendamento-servicos/geracao-campanhas'), wrap(async (req, res) => {
  if (!isConfigured()) return res.status(503).json({ error: 'sharepoint_not_configured' })
  const { inicial, final, restricao, distribuicao, intervalo } = req.body || {}
  const usuario = String(req.body?.usuario || '').trim()
  if (!usuario) return res.status(400).json({ error: 'Selecione o Agendador.' })
  const iso = /^\d{4}-\d{2}-\d{2}$/
  if (![inicial, final, restricao, distribuicao].every(d => iso.test(String(d || '')))) {
    return res.status(400).json({ error: 'Datas inválidas: informe a data da campanha, a Data Inicial Distribuição, os dias de "Clientes que passaram a mais de" e o range.' })
  }
  const horaDistribuicao = String(req.body?.horaDistribuicao || '')
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(horaDistribuicao)) {
    return res.status(400).json({ error: 'Hora da distribuição inválida: informe no formato hh:mm.' })
  }
  if (!Number.isInteger(intervalo) || intervalo < 0) {
    return res.status(400).json({ error: 'Intervalo (Minutos) inválido: informe minutos inteiros (0 ou mais).' })
  }
  const { referencia, passagem, range, agendadorId } = req.body || {}
  if (!iso.test(String(referencia || '')) || !Number.isInteger(passagem) || !Number.isInteger(range)) {
    return res.status(400).json({ error: 'Parâmetros inválidos: informe a data da campanha, os dias de "Clientes que passaram a mais de" e o range.' })
  }
  // Data da campanha não pode ser antes de hoje (16/12/2026), pelo fuso de Campo Grande (o servidor roda em UTC).
  const hojeMs = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Campo_Grande' }).format(new Date())
  if (referencia < hojeMs) {
    return res.status(400).json({ error: 'A data da campanha não pode ser anterior a hoje.' })
  }
  // Campanha pendente (17/12/2026): geração de outra data, de hoje em diante, que o robô ainda não executou (sem arquivo
  // RCR038 com essa data) bloqueia a nova — o arquivo do robô é um só e a pendente seria trocada antes de rodar.
  const { data: futuras, error: erroFut } = await getSupabaseAdmin().from('bi_agendamento_geracoes')
    .select('id, data_campanha, gerado_em, gerado_por, agendador_funcionario').gte('data_campanha', hojeMs).neq('data_campanha', referencia)
  if (erroFut) return res.status(500).json({ error: `Não foi possível verificar as campanhas pendentes: ${erroFut.message}` })
  if (futuras?.length) {
    const executadas = new Set((await getCampanhasCrm()).arquivos.map(a => a.data).filter(Boolean))
    const pendente = futuras.filter(g => !executadas.has(g.data_campanha)).sort((a, b) => a.data_campanha.localeCompare(b.data_campanha))[0]
    if (pendente) return res.status(409).json({ error: 'pendente', pendente })
  }
  // Uma geração por data da campanha (pedido do usuário, 09/12/2026): se já existe, só segue com sobrescrever = true
  // (a tela pergunta antes). Conferido ANTES de gravar o arquivo, para não trocar o Excel sem confirmação.
  const db = getSupabaseAdmin()
  const { data: existentes, error: erroLer } = await db.from('bi_agendamento_geracoes')
    .select('id, gerado_em, gerado_por, agendador_funcionario').eq('data_campanha', referencia).order('gerado_em', { ascending: false })
  if (erroLer) return res.status(500).json({ error: `Não foi possível verificar as gerações já gravadas: ${erroLer.message}` })
  if (existentes?.length && req.body?.sobrescrever !== true) {
    return res.status(409).json({ error: 'ja_existe', existente: existentes[0] })
  }
  let gerado
  try {
    gerado = await gerarArquivoGeracaoCampanhas({ referencia, inicial, final, restricao, distribuicao, horaDistribuicao, intervalo, usuario })
  } catch (e) {
    return res.status(e.status || 500).json({ error: e.message || String(e) })
  }
  // Arquivo gravado: registra a geração no banco (bi_agendamento_geracoes) — sobrescrevendo apaga as anteriores da
  // mesma data da campanha. Se o registro falhar, o arquivo já está no SharePoint: avisa sem desfazer.
  const registro = {
    data_campanha: referencia, passagem_anterior_dias: passagem, range_dias: range,
    data_inicial: inicial, data_final: final, data_restricao: restricao,
    data_inicial_distribuicao: distribuicao, hora_distribuicao: horaDistribuicao, intervalo_minutos: intervalo,
    agendador_usuario_id: agendadorId || null, agendador_funcionario: usuario, // agendador_usuario_id = id do funcionário (dim_funcionarios)
    arquivo: `${gerado.pasta} › ${gerado.arquivo}`, gerado_em: gerado.geradoEm, gerado_por: req.user?.emailReal || req.user?.email || null,
  }
  let { error } = await db.from('bi_agendamento_geracoes').insert(registro)
  if (!error && existentes?.length) {
    ({ error } = await db.from('bi_agendamento_geracoes').delete().in('id', existentes.map(e => e.id)))
  }
  if (error) console.error('[GeracaoCampanhas] arquivo gravado, mas o registro no banco falhou:', error.message)
  res.json({ ...gerado, gravadoNoBanco: !error, erroBanco: error?.message || null })
}))

export default router
