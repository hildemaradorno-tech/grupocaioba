/**
 * Metas aprovadas (fato_metas_publicadas — gravadas na Gestão de Aprovação de
 * Metas / Total Grupo) convertidas para os períodos da Matriz de KPIs
 * (q1..q4, fy, m01..m12, s01..s70), prontas para injetar na coluna "Meta".
 *
 * Na Matriz de KPIs a meta é sempre lida de fato_metas_publicadas — é o único
 * lugar de verdade daqui; nunca ler as tabelas de rascunho/planejamento
 * (fato_rascunho_metas_*) diretamente.
 *
 * As metas são mensais. Trimestre/FY somam os meses; as semanas rateiam a meta
 * do mês pelos dias úteis de cada semana (fato_calendario da própria empresa;
 * sem calendário cadastrado cai em segunda a sexta).
 */
import { semanasDoAno } from './kpiSemanas.js'
import { periodosComSel } from './kpiMesesSel.js' // 'Total selecionado' (27/12/2026)
import { getSupabaseAdmin } from './supabaseAdmin.js'

const ALL_MONTHS = Array.from({ length: 12 }, (_, i) => `m${String(i + 1).padStart(2, '0')}`)
const ALL_WEEKS  = Array.from({ length: 70 }, (_, i) => `s${String(i + 1).padStart(2, '0')}`)
const QUARTERS   = { q1: [1, 2, 3], q2: [4, 5, 6], q3: [7, 8, 9], q4: [10, 11, 12] }

const TTL_MS = 60_000
const _cache = new Map()
// Limpa o cache de metas (ex.: metas novas aprovadas no Planejamento de Metas).
export function limparCacheMetas() { _cache.clear() }

function normNome(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase()
}

async function fetchTudo(montarQuery) {
  const out = []
  const PAGE = 1000
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await montarQuery().range(from, from + PAGE - 1)
    if (error) throw error
    out.push(...(data || []))
    if (!data || data.length < PAGE) break
  }
  return out
}

// Semanas do ano — regra única em kpiSemanas.js (a mesma do frontend, src/utils/kpiPeriods.js):
// domingo a sábado; semana parcial do começo/fim do mês só conta sozinha se tiver quarta-feira.
function computeWeekRanges(year) {
  return semanasDoAno(year)
}

// Todas as metas publicadas do ano, de qualquer tipo, mais o calendário —
// cacheado por ano só, reaproveitado por qualquer indicador que precise
// localizar uma meta (Peças, Total Oficina, futuros).
async function carregarBase(ano) {
  const key = `base-${ano}`
  const hit = _cache.get(key)
  if (hit && Date.now() - hit.ts < TTL_MS) return hit.data

  const supabaseAdmin = getSupabaseAdmin()
  if (!supabaseAdmin) return null

  const [metas, calendario] = await Promise.all([
    fetchTudo(() => supabaseAdmin.from('fato_metas_publicadas')
      .select('empresa_id, empresa_nome, mes, tipo, colaborador_nome, departamento_nome, meta_faturamento, meta_servicos, fat_parceira, ticket_total, passagens')
      .eq('ano', ano).order('id')),
    fetchTudo(() => supabaseAdmin.from('fato_calendario')
      .select('empresa_id, data, dias_uteis')
      .eq('ano', ano).order('data')),
  ])

  const data = { metas, calendario }
  _cache.set(key, { data, ts: Date.now() })
  return data
}

// dias úteis por empresa → mês → dia
function indexarCalendario(calendario) {
  const idx = {}
  for (const r of calendario) {
    const [, mm, dd] = String(r.data).split('-').map(Number)
    if (!idx[r.empresa_id]) idx[r.empresa_id] = {}
    if (!idx[r.empresa_id][mm]) idx[r.empresa_id][mm] = {}
    idx[r.empresa_id][mm][dd] = Number(r.dias_uteis) || 0
  }
  return idx
}

function diasUteisIntervalo(calEmpresaMes, ano, mes, inicio, fim) {
  let total = 0
  for (let d = inicio; d <= fim; d++) {
    if (calEmpresaMes) {
      total += calEmpresaMes[d] ?? 0
    } else {
      const dow = new Date(Date.UTC(ano, mes - 1, d)).getUTCDay()
      total += dow >= 1 && dow <= 5 ? 1 : 0
    }
  }
  return total
}

// Recebe linhas já filtradas de fato_metas_publicadas (mesmo tipo/recorte) e
// devolve nos períodos da Matriz de KPIs: mês direto, trimestre/FY somando os
// meses, semana rateando pelos dias úteis (fato_calendario da empresa da
// linha; sem calendário cadastrado cai em segunda a sexta).
function periodizarMetas(linhas, ano, calendario) {
  if (!linhas.length) return null

  const calIdx = indexarCalendario(calendario)
  const semanas = computeWeekRanges(ano)

  // mês por empresa (soma de todas as linhas daquele recorte)
  const porEmpresaMes = {}
  for (const r of linhas) {
    const v = Number(r.meta_faturamento) || 0
    if (!v) continue
    if (!porEmpresaMes[r.empresa_id]) porEmpresaMes[r.empresa_id] = {}
    porEmpresaMes[r.empresa_id][r.mes] = (porEmpresaMes[r.empresa_id][r.mes] || 0) + v
  }

  const mes = Array(13).fill(null) // índices 1..12
  const sem = {}
  for (const [empresaId, meses] of Object.entries(porEmpresaMes)) {
    for (const [mStr, valor] of Object.entries(meses)) {
      const m = Number(mStr)
      mes[m] = (mes[m] || 0) + valor
    }
    for (const [key, w] of Object.entries(semanas)) {
      const valorMes = meses[w.mes]
      if (!valorMes) continue
      const cal = calIdx[empresaId]?.[w.mes] || null
      const uteisMes    = diasUteisIntervalo(cal, ano, w.mes, 1, new Date(Date.UTC(ano, w.mes, 0)).getUTCDate())
      const uteisSemana = diasUteisIntervalo(cal, ano, w.mes, w.inicio, w.fim)
      if (uteisMes > 0) sem[key] = (sem[key] || 0) + valorMes * (uteisSemana / uteisMes)
    }
  }

  const out = {}
  ALL_MONTHS.forEach((k, i) => { out[k] = mes[i + 1] })
  for (const [q, ms] of Object.entries(periodosComSel(QUARTERS))) {
    const vals = ms.map(m => mes[m]).filter(v => v != null)
    out[q] = vals.length ? vals.reduce((s, v) => s + v, 0) : null
  }
  const anoVals = mes.slice(1).filter(v => v != null)
  out.fy = anoVals.length ? anoVals.reduce((s, v) => s + v, 0) : null
  ALL_WEEKS.forEach(k => { out[k] = sem[k] ?? null })
  return out
}

/**
 * Metas de faturamento de Peças (vendedores de mercadoria) por período.
 * vendedorNome = null → soma de todos os vendedores/empresas publicados.
 * Retorna null quando não há meta aprovada/publicada para o recorte.
 */
export async function getMetaPecasPeriodos(ano, vendedorNome = null) {
  const base = await carregarBase(ano)
  if (!base) return null

  const alvo = vendedorNome ? normNome(vendedorNome) : null
  const linhas = base.metas.filter(r => r.tipo === 'pecas' && (!alvo || normNome(r.colaborador_nome) === alvo))
  return periodizarMetas(linhas, ano, base.calendario)
}

/**
 * Meta de Faturamento Balcão por período: metas de Peças do departamento Balcão (Total
 * Pós-Vendas → Planejamento de Metas), somando os vendedores. empresaNome restringe à casa.
 */
// soTrucks: só Caiobá Trucks (Bloco 3 - Peças › Gerente/Coordenador Atacado, 14/11/2026 — o realizado, da
// Possibilidades, é só Trucks; sem isso a meta somava as lojas da Caiobá Motos).
export async function getMetaPecasBalcaoPeriodos(ano, { empresaNome = null, soTrucks = false } = {}) {
  const base = await carregarBase(ano)
  if (!base) return null
  // empresaNome: um nome ou uma lista (seletor de empresas DAF da Matriz, 23/11/2026).
  const alvosEmp = empresaNome ? new Set([].concat(empresaNome).map(normNome)) : null
  const linhas = base.metas.filter(r => r.tipo === 'pecas' && /balc/i.test(r.departamento_nome || '') && (!alvosEmp || alvosEmp.has(normNome(r.empresa_nome)))
    && (!soTrucks || normNome(r.empresa_nome).includes('TRUCKS')))
  return periodizarMetas(linhas, ano, base.calendario)
}

/**
 * Meta de Faturamento Total Oficina (Peças + Serviços) por período.
 *
 * Sem consultorNome: usa o tipo 'mecanico' — é o único total de Oficina que
 * aparece na tela de Gestão de Aprovação de Metas (TIPOS ali só tem pecas,
 * consultor, mecanico; funilaria/terceiros não têm aba e não entram em
 * nenhum total exibido lá, mesmo sendo aprovados junto em cascata). Não soma
 * 'consultor' (é a MESMA meta redistribuída entre os consultores pra tela de
 * Distribuição de Consultores — 1:1 com mecanico; somar os dois contaria em
 * dobro) nem 'funilaria'/'terceiros' (aprovados em cascata mas fora do total
 * de Oficina que o usuário vê/aprova nessa tela).
 *
 * Com consultorNome: usa direto o tipo 'consultor' filtrado por esse
 * colaborador — é a mesma meta de Oficina, só que já quebrada por consultor.
 *
 * empresaNome: restringe à empresa (casa) informada — usado nos quadros por
 * casa do Pós-Venda; null = todas as empresas (Gerente Geral).
 */
// semNaoAssociado: tira a linha "Produtivo Não Associado" (sem box/setor) — usado no CHEFE DE OFICINA.
// soTrucks: só empresas Caiobá Trucks (Gerente Geral Pós-Vendas — o realizado, da Possibilidades, é só Trucks;
// sem isso a meta somava as lojas da Caiobá Motos).
export async function getMetaOficinaPeriodos(ano, { consultorNome = null, empresaNome = null, semNaoAssociado = false, soTrucks = false } = {}) {
  const base = await carregarBase(ano)
  if (!base) return null

  let linhas
  if (consultorNome) {
    const alvo = normNome(consultorNome)
    linhas = base.metas.filter(r => r.tipo === 'consultor' && normNome(r.colaborador_nome) === alvo)
  } else {
    linhas = base.metas.filter(r => r.tipo === 'mecanico')
  }
  if (empresaNome) {
    // empresaNome: um nome ou uma lista (seletor de empresas DAF da Matriz, 23/11/2026).
    const alvosEmp = new Set([].concat(empresaNome).map(normNome))
    linhas = linhas.filter(r => alvosEmp.has(normNome(r.empresa_nome)))
  }
  if (semNaoAssociado) linhas = linhas.filter(r => normNome(r.colaborador_nome) !== 'PRODUTIVO NAO ASSOCIADO')
  if (soTrucks) linhas = linhas.filter(r => normNome(r.empresa_nome).includes('TRUCKS'))
  return periodizarMetas(linhas, ano, base.calendario)
}

// Meta do setor Funilaria/Pintura (tipo 'funilaria' publicado, Peças + Serviços) — quadro SETOR
// FUNILARIA/PINTURA. empresaNome restringe à casa.
export async function getMetaFunilariaPeriodos(ano, { empresaNome = null } = {}) {
  const base = await carregarBase(ano)
  if (!base) return null
  const alvoEmp = empresaNome ? normNome(empresaNome) : null
  const linhas = base.metas.filter(r => r.tipo === 'funilaria' && (!alvoEmp || normNome(r.empresa_nome) === alvoEmp))
  return periodizarMetas(linhas, ano, base.calendario)
}

/**
 * Meta de Faturamento Total Oficina (Serviços) do bloco MECÂNICO: só a parcela de
 * Serviços (meta_servicos, sem Peças) do tipo 'mecanico'
 * filtrado pelo mecânico selecionado; sem seleção = soma de todos.
 */
export async function getMetaMecanicoPeriodos(ano, mecanicoNome = null, filtroNome = null, empresaNome = null) {
  const base = await carregarBase(ano)
  if (!base) return null
  const alvo = mecanicoNome ? normNome(mecanicoNome) : null
  const alvoEmp = empresaNome ? normNome(empresaNome) : null
  const linhas = base.metas
    .filter(r => r.tipo === 'mecanico' && (!alvo || normNome(r.colaborador_nome) === alvo) && (!filtroNome || filtroNome(r.colaborador_nome)) && (!alvoEmp || normNome(r.empresa_nome) === alvoEmp))
    .map(r => ({ ...r, meta_faturamento: r.meta_servicos }))
  return periodizarMetas(linhas, ano, base.calendario)
}

// ── Margem Bruta (Serviços / Peças Oficina) — Indicadores do departamento Oficina ─────────────────
// Mesma conta da linha "Indicadores" do departamento Oficina na tela Total Pós-Vendas: margem
// ponderada = soma dos Lucros ÷ soma das Metas de cada consultor, onde
//   Meta do consultor = referência do setor de origem × % do consultor
//   Lucro             = Meta × margem % informada no planejamento do consultor.
// Peças usa ref.pecas; Serviços usa ref.servicos + ref.terceiros. A margem % só existe nas tabelas de
// planejamento (não é publicada), então entram apenas linhas de consultor hoje APROVADAS
// (meta_aprovada = meta_faturamento), respeitando a regra de só mostrar meta aprovada.
const PROD_NAO_ASSOCIADA_ID = '00000000-0000-0000-0000-000000000001'

function valoresMetaMecanico(row) {
  if (row.colaborador_id === PROD_NAO_ASSOCIADA_ID) {
    return { meta_servicos: Number(row.meta_servicos) || 0, meta_pecas: Number(row.meta_pecas) || 0 }
  }
  const hm = (Number(row.horas_disponiveis) || 0) * ((Number(row.produtividade) || 0) / 100)
  const vh = Number(row.valor_hora) || 0
  const cp = Number(row.coef_pecas) || 0
  const meta_servicos = Math.round(hm * vh)
  return { meta_servicos, meta_pecas: meta_servicos * cp }
}

async function carregarBaseMargem(ano) {
  const key = `margem-${ano}`
  const hit = _cache.get(key)
  if (hit && Date.now() - hit.ts < TTL_MS) return hit.data
  const admin = getSupabaseAdmin()
  if (!admin) return null

  const rasc = (tabela, cols) => fetchTudo(() => admin.from(tabela).select(cols).eq('ano', ano).order('id'))
  const [consultor, mecanico, terceiros, funilaria, funcionarios, boxes, setores] = await Promise.all([
    rasc('fato_rascunho_metas_servicos_consultor', 'id, empresa_id, empresa_nome, colaborador_nome, setor_id, setor_nome, box_id, mes, percentual, meta_faturamento, meta_aprovada, margem_pecas_pct, margem_servicos_pct'),
    rasc('fato_rascunho_metas_servicos_mecanico', 'id, empresa_id, colaborador_id, box_id, mes, horas_disponiveis, produtividade, valor_hora, coef_pecas, meta_servicos, meta_pecas'),
    rasc('fato_rascunho_metas_terceiros', 'id, empresa_id, mes, meta_servicos'),
    rasc('fato_rascunho_metas_funilaria_pintura', 'id, empresa_id, mes, meta_pecas, meta_servicos'),
    fetchTudo(() => admin.from('dim_funcionarios').select('id, box_id').order('id')),
    fetchTudo(() => admin.from('dim_box').select('*').order('id')),
    fetchTudo(() => admin.from('dim_setores').select('id, nome_setor').order('id')),
  ])
  const data = { consultor, mecanico, terceiros, funilaria, funcionarios, boxes, setores }
  _cache.set(key, { data, ts: Date.now() })
  return data
}

function razaoPeriodos(lucro, meta, ano) {
  const pct = (l, m) => (m > 0 ? (l / m) * 100 : null)
  const out = {}
  ALL_MONTHS.forEach((k, i) => { out[k] = pct(lucro[i], meta[i]) })
  for (const [q, ms] of Object.entries(periodosComSel(QUARTERS))) {
    out[q] = pct(ms.reduce((s, m) => s + lucro[m - 1], 0), ms.reduce((s, m) => s + meta[m - 1], 0))
  }
  out.fy = pct(lucro.reduce((s, v) => s + v, 0), meta.reduce((s, v) => s + v, 0))
  const semanas = computeWeekRanges(ano)
  ALL_WEEKS.forEach(k => { out[k] = semanas[k] ? out[ALL_MONTHS[semanas[k].mes - 1]] : null })
  return out
}

/**
 * Metas de Margem Bruta Serviços e Margem Bruta Peças Oficina (%) por período.
 * empresaNome: só consultores dessa empresa; consultorNome: só esse consultor; ambos null = todos.
 * Retorna { servicos, pecas } ou null quando não há nenhuma margem aprovada no recorte.
 */
export async function getMetaMargemOficinaPeriodos(ano, { empresaNome = null, consultorNome = null, soTrucks = false } = {}) {
  const base = await carregarBaseMargem(ano)
  if (!base) return null

  const alvosEmp = empresaNome ? new Set([].concat(empresaNome).map(normNome)) : null // um nome ou uma lista (23/11/2026)
  const alvoCon = consultorNome ? normNome(consultorNome) : null

  const boxParaSetor = {}
  for (const b of base.boxes) {
    const ids = Array.isArray(b.setor_ids) ? b.setor_ids : (b.setor_id ? [b.setor_id] : [])
    const valido = ids.find(id => base.setores.some(s => s.id === id))
    if (valido) boxParaSetor[b.id] = valido
  }
  const boxDoFuncionario = new Map(base.funcionarios.map(f => [f.id, f.box_id]))
  const nomeSetor = new Map(base.setores.map(s => [s.id, s.nome_setor]))

  const refCache = {}
  const referencias = (empresaId, setorId, setorNome) => {
    const ck = `${empresaId}|${setorId}`
    if (refCache[ck]) return refCache[ck]
    const refs = Array.from({ length: 12 }, () => ({ pecas: 0, servicos: 0, terceiros: 0 }))
    if (/funilaria|pintura/i.test(setorNome || '')) {
      base.funilaria.filter(r => r.empresa_id === empresaId).forEach(r => {
        refs[r.mes - 1].pecas += Number(r.meta_pecas) || 0
        refs[r.mes - 1].servicos += Number(r.meta_servicos) || 0
      })
    } else {
      base.mecanico.filter(r => r.empresa_id === empresaId).forEach(r => {
        const bId = boxDoFuncionario.get(r.colaborador_id) || r.box_id
        if (!bId || boxParaSetor[bId] !== setorId) return
        const v = valoresMetaMecanico(r)
        refs[r.mes - 1].servicos += v.meta_servicos
        refs[r.mes - 1].pecas += v.meta_pecas
      })
      base.terceiros.filter(r => r.empresa_id === empresaId).forEach(r => { refs[r.mes - 1].terceiros += Number(r.meta_servicos) || 0 })
    }
    return (refCache[ck] = refs)
  }

  const lucroP = Array(12).fill(0), metaP = Array(12).fill(0), lucroS = Array(12).fill(0), metaS = Array(12).fill(0)
  for (const r of base.consultor) {
    if (alvosEmp && !alvosEmp.has(normNome(r.empresa_nome))) continue
    if (soTrucks && !normNome(r.empresa_nome).includes('TRUCKS')) continue
    if (alvoCon && normNome(r.colaborador_nome) !== alvoCon) continue
    const aprovado = r.meta_aprovada != null && Math.abs((Number(r.meta_faturamento) || 0) - Number(r.meta_aprovada)) <= 0.001
    if (!aprovado) continue
    const setorId = (r.box_id && boxParaSetor[r.box_id]) || r.setor_id
    const i = (Number(r.mes) || 1) - 1
    const ref = referencias(r.empresa_id, setorId, nomeSetor.get(setorId) || r.setor_nome)[i]
    const pct = (Number(r.percentual) || 0) / 100
    if (r.margem_pecas_pct != null && r.margem_pecas_pct !== '') {
      lucroP[i] += ref.pecas * pct * (Number(r.margem_pecas_pct) / 100)
      metaP[i] += ref.pecas * pct
    }
    if (r.margem_servicos_pct != null && r.margem_servicos_pct !== '') {
      lucroS[i] += (ref.servicos + ref.terceiros) * pct * (Number(r.margem_servicos_pct) / 100)
      metaS[i] += (ref.servicos + ref.terceiros) * pct
    }
  }

  const temP = metaP.some(v => v > 0), temS = metaS.some(v => v > 0)
  if (!temP && !temS) return null
  return {
    pecas: temP ? razaoPeriodos(lucroP, metaP, ano) : null,
    servicos: temS ? razaoPeriodos(lucroS, metaS, ano) : null,
  }
}

/**
 * Meta de Margem Bruta de Peças Balcão (%) por período: linha Indicadores → Margem Peças (%) do
 * departamento Balcão da Total Pós-Vendas. Margem ponderada = soma(meta × margem %) ÷ soma(meta) dos
 * vendedores do Balcão (planejamento de Peças). A margem % só existe no planejamento, então entram
 * só linhas hoje APROVADAS (meta_aprovada = meta_faturamento).
 * empresaNome: só a casa; vendedorNome: só esse vendedor; ambos null = todos.
 */
export async function getMetaMargemBalcaoPeriodos(ano, { empresaNome = null, vendedorNome = null, soTrucks = false } = {}) {
  const key = `margem-balcao-${ano}`
  let linhas
  const hit = _cache.get(key)
  if (hit && Date.now() - hit.ts < TTL_MS) linhas = hit.data
  else {
    const admin = getSupabaseAdmin()
    if (!admin) return null
    linhas = await fetchTudo(() => admin.from('fato_rascunho_metas_pecas')
      .select('id, empresa_nome, departamento_nome, colaborador_nome, mes, meta_faturamento, meta_aprovada, margem_pecas_pct')
      .eq('ano', ano).order('id'))
    _cache.set(key, { data: linhas, ts: Date.now() })
  }

  // empresaNome: um nome ou uma lista (seletor de empresas DAF da Matriz, 23/11/2026).
  const alvosEmp = empresaNome ? new Set([].concat(empresaNome).map(normNome)) : null
  const alvoVen = vendedorNome ? normNome(vendedorNome) : null
  const lucro = Array(12).fill(0), meta = Array(12).fill(0)
  for (const r of linhas) {
    if (!/balc/i.test(r.departamento_nome || '')) continue
    if (alvosEmp && !alvosEmp.has(normNome(r.empresa_nome))) continue
    if (soTrucks && !normNome(r.empresa_nome).includes('TRUCKS')) continue
    if (alvoVen && normNome(r.colaborador_nome) !== alvoVen) continue
    if (r.margem_pecas_pct == null || r.margem_pecas_pct === '') continue
    const fat = Number(r.meta_faturamento) || 0
    if (r.meta_aprovada == null || Math.abs(fat - Number(r.meta_aprovada)) > 0.001) continue
    const i = (Number(r.mes) || 1) - 1
    lucro[i] += fat * (Number(r.margem_pecas_pct) / 100)
    meta[i] += fat
  }
  if (!meta.some(v => v > 0)) return null
  return razaoPeriodos(lucro, meta, ano)
}

/**
 * Meta de Faturamento TRP (marca parceira, em Peças) por período: parcela TRP da Meta R$ dos vendedores
 * publicada em fato_metas_publicadas.fat_parceira. vendedorNome = null → soma de todos.
 */
export async function getMetaTrpPeriodos(ano, { vendedorNome = null } = {}) {
  const base = await carregarBase(ano)
  if (!base) return null
  const alvo = vendedorNome ? normNome(vendedorNome) : null
  const linhas = base.metas
    .filter(r => r.tipo === 'pecas' && r.fat_parceira != null && (!alvo || normNome(r.colaborador_nome) === alvo))
    .map(r => ({ ...r, meta_faturamento: r.fat_parceira }))
  return periodizarMetas(linhas, ano, base.calendario)
}

/**
 * Meta de Ticket Médio da Oficina (R$/OS) do(s) consultor(es): publicada como ticket_total
 * (planejamento) por consultor/empresa/mês, junto com o total de passagens (OS) do mês. O
 * agregado (vários consultores/empresas) é ponderado pelas passagens de cada um — não é
 * média simples dos tickets — para bater com a conta real (Faturamento ÷ Passagens).
 * vendedorNome aqui = consultorNome; empresaNome restringe à casa; ambos null = todos.
 */
// empresaNome: um nome ou uma lista; soTrucks: só Caiobá Trucks (Bloco 2 - Departamental, 24/11/2026).
function linhasTicketPassagens(base, { consultorNome = null, empresaNome = null, soTrucks = false } = {}) {
  const alvoCon = consultorNome ? normNome(consultorNome) : null
  const alvosEmp = empresaNome ? new Set([].concat(empresaNome).map(normNome)) : null
  return base.metas
    .filter(r => r.tipo === 'consultor' && r.ticket_total != null && r.passagens != null
      && (!alvoCon || normNome(r.colaborador_nome) === alvoCon)
      && (!alvosEmp || alvosEmp.has(normNome(r.empresa_nome)))
      && (!soTrucks || normNome(r.empresa_nome).includes('TRUCKS')))
}

/**
 * Meta de Passagens (O.S.) por período: soma das passagens publicadas no planejamento dos consultores
 * (fato_metas_publicadas.passagens) — Bloco 2 - Departamental › Passagem Total (24/11/2026).
 */
export async function getMetaPassagensPeriodos(ano, opts = {}) {
  const base = await carregarBase(ano)
  if (!base) return null
  const linhas = linhasTicketPassagens(base, opts).map(r => ({ ...r, meta_faturamento: Number(r.passagens) }))
  return periodizarMetas(linhas, ano, base.calendario)
}

export async function getMetaTicketMedioPeriodos(ano, { consultorNome = null, empresaNome = null, soTrucks = false } = {}) {
  const base = await carregarBase(ano)
  if (!base) return null
  const linhas = linhasTicketPassagens(base, { consultorNome, empresaNome, soTrucks })
    .map(r => ({ ...r, meta_faturamento: Number(r.ticket_total) * Number(r.passagens) }))
  const fat = periodizarMetas(linhas, ano, base.calendario)
  const pas = periodizarMetas(linhas.map(r => ({ ...r, meta_faturamento: Number(r.passagens) })), ano, base.calendario)
  if (!fat || !pas) return null
  const out = {}
  for (const k of Object.keys(fat)) out[k] = (pas[k] > 0 && fat[k] != null) ? fat[k] / pas[k] : null
  return out
}
