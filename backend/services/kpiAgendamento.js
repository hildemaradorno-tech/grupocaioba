/**
 * Indicadores do quadro SETOR DE AGENDAMENTO DE SERVIÇOS (Matriz de KPIs › Bloco 3 - Serviços › aba Setores), com as mesmas
 * regras e metas do BI Agendamento de Serviços:
 *
 *   Taxa de Agendamento          — aba Por Campanhas: Contatos agendados ÷ Contatos gerados × 100, pela data da
 *                                  campanha (RCR038); cada agendamento do ROF037 conta uma vez (1ª campanha do veículo).
 *   Taxa de Agendamento Ativo    — aba Por Data Agendamento: agendamentos Ativos com O.S. ÷ agendamentos Ativos × 100,
 *                                  pela data do agendamento (DtAgendamento do ROF037), sem os cancelados (CAN).
 *   Taxa de No-show              — aba Por Data Agendamento: agendamentos sem O.S. com status NSW ÷ agendamentos × 100.
 *
 * Todas as empresas juntas (o relatório da campanha não identifica a empresa). As metas são as da engrenagem do BI
 * (tabela bi_agendamento_metas), iguais em todos os períodos.
 */
import { getCampanhasCrm, getPassagensOs } from './sharepointAgendamentoCrm.js'
import { numeroSemanaDoDia } from './kpiSemanas.js'
import { getSupabaseAdmin } from './supabaseAdmin.js'
import { mesesSelAtual, periodoSelExtra } from './kpiMesesSel.js'

const ALL_MONTHS = Array.from({ length: 12 }, (_, i) => `m${String(i + 1).padStart(2, '0')}`)
const ALL_WEEKS  = Array.from({ length: 70 }, (_, i) => `s${String(i + 1).padStart(2, '0')}`)
// + 'sel' quando o pedido tem "Total selecionado" (27/12/2026).
const todasChaves = () => [...ALL_MONTHS, ...ALL_WEEKS, 'q1', 'q2', 'q3', 'q4', 'fy', ...periodoSelExtra()]
const METAS_PADRAO = { taxaAgendamento: 80, agTaxaConversao: 80, agTaxaConversaoAtivo: 80, agTaxaNoShow: 15 }

// Períodos (mês, semana, trimestre e ano) em que cai uma data 'AAAA-MM-DD' do ano pedido.
function periodosDaData(iso, ano) {
  if (!iso || Number(iso.slice(0, 4)) !== ano) return []
  const mes = Number(iso.slice(5, 7)), dia = Number(iso.slice(8, 10))
  return [`m${String(mes).padStart(2, '0')}`, `s${String(numeroSemanaDoDia(ano, mes, dia)).padStart(2, '0')}`, `q${Math.ceil(mes / 3)}`, 'fy',
    ...(mesesSelAtual()?.includes(mes) ? ['sel'] : [])]
}

function agrupar(lista, dataDe, ano) {
  const m = new Map()
  for (const x of lista) for (const k of periodosDaData(dataDe(x), ano)) (m.get(k) || m.set(k, []).get(k)).push(x)
  return m
}

// Taxa (%) de cada período; sem base no período = null.
function taxaPorPeriodo(grupos, calc) {
  const out = {}
  for (const k of todasChaves()) {
    const lista = grupos.get(k)
    if (!lista || !lista.length) { out[k] = null; continue }
    const [num, den] = calc(lista)
    out[k] = den > 0 ? (num / den) * 100 : null
  }
  return out
}

// Contatos agendados da campanha sem duplicar: o mesmo agendamento (veículo + criação + data agendada) conta uma vez.
function contatosAgendados(rows) {
  const vistos = new Set()
  let n = 0
  for (const r of [...rows].sort((a, b) => a.data.localeCompare(b.data) || a.id_campanha_execucao - b.id_campanha_execucao)) {
    if (!r.agendamento) continue
    const k = `${String(r.chassi).toUpperCase()}#${r.id_cliente}#${r.agendamento.criado}#${r.agendamento.data_agendamento}`
    if (vistos.has(k)) continue
    vistos.add(k)
    n++
  }
  return n
}

async function lerMetas() {
  const metas = { ...METAS_PADRAO }
  try {
    const { data, error } = await getSupabaseAdmin().from('bi_agendamento_metas').select('indicador, meta')
    if (!error) (data || []).forEach(l => { if (l.indicador in metas) metas[l.indicador] = Number(l.meta) })
  } catch { /* sem a tabela: metas padrão */ }
  return metas
}

const metaEmTodos = (v) => Object.fromEntries(todasChaves().map(k => [k, v]))

// Realizados guardados em cache (Matriz / Campanha) + metas lidas na hora da engrenagem do BI: editar a meta
// no BI aparece na Matriz sem esperar o cache expirar.
export async function comMetasAtuaisAgendamento(dados) {
  if (!dados) return dados
  const metas = await lerMetas()
  return {
    taxaAgendamento: { ...dados.taxaAgendamento, meta: metaEmTodos(metas.taxaAgendamento) },
    taxaAtivo: { ...dados.taxaAtivo, meta: metaEmTodos(metas.agTaxaConversaoAtivo) },
    taxaNoShow: { ...dados.taxaNoShow, meta: metaEmTodos(metas.agTaxaNoShow) },
    ...(dados.taxaAgData ? { taxaAgData: { ...dados.taxaAgData, meta: metaEmTodos(metas.agTaxaConversao) } } : {}),
  }
}

// Matriz de KPIs - Honda (22/12/2026): os indicadores da aba Por Data Agendamento com os agendamentos da Caiobá
// Motos (MicroWork, fonte 'MICROWORK' — os mesmos do BI Agendamento de Serviços), das empresas pedidas pelo nome
// fantasia ('CAIOBÁ MOTOS - CAMPO GRANDE' / '… - BARRETOS'). Taxa por Campanhas: getTaxaCampanhasMotos (30/12/2026).
// Função só da Honda: getIndicadoresAgendamento (DAF) continua igual.
export async function getIndicadoresAgendamentoMotos(ano, { incluirHoje = false, empresas = null } = {}) {
  const [passagens, metas] = await Promise.all([getPassagensOs(), lerMetas()])
  const hojeMS = new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10)
  const ateCorte = (d) => incluirHoje || String(d).slice(0, 10) < hojeMS
  const alvos = empresas?.length ? new Set(empresas.map(e => String(e).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim())) : null
  const daEmp = (a) => !alvos || alvos.has(String(a.empresa || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim())
  const ags = passagens.agendamentos.filter(a => a.fonte === 'MICROWORK' && a.data && a.status !== 'CAN' && ateCorte(a.data) && daEmp(a))
  const porData = agrupar(ags, a => a.data, ano)
  const calcAtivo = l => { const at = l.filter(a => a.tipo === 'Ativo'); return [at.filter(a => a.os).length, at.length] }
  const calcNoShow = l => [l.filter(a => !a.os && a.status === 'NSW').length, l.length]
  // contagens (27/12/2026): [numerador, base] de cada mês — o "Total selecionado" é montado com elas a partir do
  // guardado, sem ler a MicroWork de novo (taxaSelDasContagens).
  const contMes = (calc) => Object.fromEntries(ALL_MONTHS.map(k => [k, porData.get(k)?.length ? calc(porData.get(k)) : [0, 0]]))
  return {
    taxaAtivo: { realizado: taxaPorPeriodo(porData, calcAtivo), meta: metaEmTodos(metas.agTaxaConversaoAtivo) },
    taxaNoShow: { realizado: taxaPorPeriodo(porData, calcNoShow), meta: metaEmTodos(metas.agTaxaNoShow) },
    contagens: { taxaAtivo: contMes(calcAtivo), taxaNoShow: contMes(calcNoShow) },
  }
}

// Taxa de Agendamento (Por Campanhas) da Matriz Honda (30/12/2026, pedido do usuário): a mesma conta da DAF e da aba Por
// Campanhas do BI Agendamento de Serviços (contatos agendados ÷ contatos gerados, pela data da campanha), só com as
// campanhas das empresas Honda pedidas. Hoje as campanhas do BI vêm só do CRM do Dealer.net (Trucks), então dá 0%
// em todo período já começado; quando houver campanha das Motos no BI, o valor entra sozinho.
// Empresa da campanha: o campo empresa da linha (se a fonte trouxer) ou a empresa do agendamento ligado a ela.
export async function getTaxaCampanhasMotos(ano, { incluirHoje = false, empresas = [] } = {}) {
  const semAc = (x) => String(x ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim()
  const alvos = new Set((empresas || []).map(semAc))
  const [campanhas, metas] = await Promise.all([getCampanhasCrm().catch(() => ({ rows: [] })), lerMetas()])
  const hojeMS = new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10)
  const ateCorte = (d) => incluirHoje || String(d).slice(0, 10) < hojeMS
  const daEmp = (r) => alvos.has(semAc(r.empresa || r.empresa_nome || r.agendamento?.empresa))
  const porCampanha = agrupar((campanhas.rows || []).filter(r => r.data && ateCorte(r.data) && daEmp(r)), r => r.data, ano)
  const taxa = taxaPorPeriodo(porCampanha, rows => [contatosAgendados(rows), rows.length])
  // Zerado (e não em branco) nos períodos já começados sem campanha; períodos futuros ficam em branco.
  const [a, m, d] = hojeMS.split('-').map(Number)
  const semanaHoje = numeroSemanaDoDia(a, m, d)
  const comecou = (k) => ano < a || (ano === a && (k === 'fy' || k === 'sel'
    || (k[0] === 'm' && Number(k.slice(1)) <= m) || (k[0] === 's' && Number(k.slice(1)) <= semanaHoje)
    || (k[0] === 'q' && Number(k.slice(1)) <= Math.ceil(m / 3))))
  for (const k of Object.keys(taxa)) if (taxa[k] === null && comecou(k)) taxa[k] = 0
  return { realizado: taxa, meta: metaEmTodos(metas.taxaAgendamento) }
}

// "Total selecionado" da Honda a partir das contagens mensais guardadas: { taxaAtivo: { sel }, taxaNoShow: { sel } }.
export function taxaSelDasContagens(dados, meses) {
  if (!dados?.contagens || !meses?.length) return dados
  const out = { ...dados }
  for (const ind of ['taxaAtivo', 'taxaNoShow']) {
    const c = dados.contagens[ind]
    if (!c || !out[ind]) continue
    let n = 0, d = 0
    for (const m of meses) { const v = c[`m${String(m).padStart(2, '0')}`]; if (v) { n += v[0]; d += v[1] } }
    out[ind] = { ...out[ind], realizado: { ...out[ind].realizado, sel: d > 0 ? (n / d) * 100 : null }, meta: { ...out[ind].meta, sel: out[ind].meta?.fy ?? null } }
  }
  return out
}

// incluirHoje: conta também o dia de HOJE; padrão só até ontem (Matriz › Considerar o dia atual).
export async function getIndicadoresAgendamento(ano, { incluirHoje = false } = {}) {
  const [campanhas, passagens, metas] = await Promise.all([getCampanhasCrm(), getPassagensOs(), lerMetas()])
  const hojeMS = new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10)
  const ateCorte = (d) => incluirHoje || String(d).slice(0, 10) < hojeMS

  const porCampanha = agrupar(campanhas.rows.filter(r => r.data && ateCorte(r.data)), r => r.data, ano)
  const taxaAgendamento = taxaPorPeriodo(porCampanha, rows => [contatosAgendados(rows), rows.length])

  const agendamentos = passagens.agendamentos.filter(a => a.fonte === 'ROF037' && a.data && a.status !== 'CAN' && ateCorte(a.data))
  const porData = agrupar(agendamentos, a => a.data, ano)
  const taxaAtivo = taxaPorPeriodo(porData, lista => {
    const ativos = lista.filter(a => a.tipo === 'Ativo')
    return [ativos.filter(a => a.os).length, ativos.length]
  })
  const taxaNoShow = taxaPorPeriodo(porData, lista => [lista.filter(a => !a.os && a.status === 'NSW').length, lista.length])
  // Taxa de Agendamento da aba Por Data Agendamento (24/11/2026, Bloco 2 › Total agendamento): agendamentos com O.S. ÷
  // agendamentos (todos os tipos, sem os cancelados) × 100, pela data do agendamento; meta agTaxaConversao do BI.
  const taxaAgData = taxaPorPeriodo(porData, lista => [lista.filter(a => a.os).length, lista.length])

  return {
    taxaAgendamento: { realizado: taxaAgendamento, meta: metaEmTodos(metas.taxaAgendamento) },
    taxaAtivo: { realizado: taxaAtivo, meta: metaEmTodos(metas.agTaxaConversaoAtivo) },
    taxaNoShow: { realizado: taxaNoShow, meta: metaEmTodos(metas.agTaxaNoShow) },
    taxaAgData: { realizado: taxaAgData, meta: metaEmTodos(metas.agTaxaConversao) },
  }
}
