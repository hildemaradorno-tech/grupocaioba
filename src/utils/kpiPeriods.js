// Configuração e helpers de períodos para os componentes de KPI

// ── Trimestral ───────────────────────────────────────────────────────────────
export const T_PERIODS = ['q1', 'q2', 'q3', 'q4', 'fy']
export const T_LABELS  = { q1:'Q1', q2:'Q2', q3:'Q3', q4:'Q4', fy:'Total do Ano' }

// ── Mensal ───────────────────────────────────────────────────────────────────
export const M_PERIODS = ['m01','m02','m03','m04','m05','m06','m07','m08','m09','m10','m11','m12']
export const M_LABELS  = {
  m01:'Jan', m02:'Fev', m03:'Mar', m04:'Abr', m05:'Mai', m06:'Jun',
  m07:'Jul', m08:'Ago', m09:'Set', m10:'Out', m11:'Nov', m12:'Dez',
}

// ── Semanal ──────────────────────────────────────────────────────────────────
// Regra (a MESMA do backend — backend/services/kpiSemanas.js; mudar nos dois lugares):
// cada mês é cortado em semanas de domingo a sábado (a 1ª começa no dia 1, a última termina no fim
// do mês). Semana PARCIAL do começo ou do fim do mês só conta sozinha se tiver uma quarta-feira;
// sem quarta, é anexada à vizinha (a do começo junta com a seguinte, a do fim com a anterior).
// As chaves s01, s02… seguem numeradas no ano (dados do backend), mas o RÓTULO é por mês: Sem 1, Sem 2…

function temQuarta(year, m, inicio, fim) {
  for (let d = inicio; d <= fim; d++) if (new Date(Date.UTC(year, m - 1, d)).getUTCDay() === 3) return true
  return false
}

// Semanas de um mês: [{ inicio, fim }] (dias do mês).
export function semanasDoMes(year, m) {
  const dim = new Date(Date.UTC(year, m, 0)).getUTCDate()
  const p = []
  let inicio = 1
  while (inicio <= dim) {
    const dow = new Date(Date.UTC(year, m - 1, inicio)).getUTCDay() // 0=Dom..6=Sab
    const fim = Math.min(inicio + (6 - dow), dim)                    // até o sábado (ou fim do mês)
    p.push({ inicio, fim })
    inicio = fim + 1
  }
  if (p.length > 1 && p[0].fim - p[0].inicio < 6 && !temQuarta(year, m, p[0].inicio, p[0].fim)) {
    p[1].inicio = p[0].inicio
    p.shift()
  }
  const ult = p[p.length - 1]
  if (p.length > 1 && ult.fim - ult.inicio < 6 && !temQuarta(year, m, ult.inicio, ult.fim)) {
    p[p.length - 2].fim = ult.fim
    p.pop()
  }
  return p
}

export function computeWeekSchema(year) {
  const allWeeks     = []
  const labels       = {}
  const dateRanges   = {}
  const mwRanges     = {}
  const w2m          = {}
  const wpm          = {}
  let n = 1

  for (let m = 1; m <= 12; m++) {
    const mKey     = `m${String(m).padStart(2, '0')}`
    const mWeeks = []
    semanasDoMes(year, m).forEach(({ inicio: start, fim: end }, i) => {
      const key = `s${String(n).padStart(2, '0')}`
      allWeeks.push(key)
      labels[key] = `Sem ${i + 1}` // número da semana DENTRO do mês (igual à Campanha Pós-Venda)
      dateRanges[key] = { startDay: start, startMonth: m, endDay: end, endMonth: m }
      mWeeks.push(key)
      w2m[key] = mKey
      n++
    })
    mwRanges[mKey] = mWeeks
    wpm[mKey]      = mWeeks.length
  }

  const qwr = {
    q1: ['m01','m02','m03'].flatMap(m => mwRanges[m] || []),
    q2: ['m04','m05','m06'].flatMap(m => mwRanges[m] || []),
    q3: ['m07','m08','m09'].flatMap(m => mwRanges[m] || []),
    q4: ['m10','m11','m12'].flatMap(m => mwRanges[m] || []),
  }

  const curMKey  = `m${String(new Date().getMonth() + 1).padStart(2, '0')}`
  const curSet   = new Set(mwRanges[curMKey] || [])
  const sDefault = Object.fromEntries(allWeeks.map(s => [s, curSet.has(s)]))

  return {
    S_ALL: allWeeks, S_LABELS: labels, WEEK_DATE_RANGES: dateRanges,
    MONTH_WEEK_RANGES: mwRanges, WEEK_TO_MONTH: w2m,
    WEEKS_PER_MONTH: wpm, QUARTER_WEEK_RANGES: qwr, S_DEFAULT: sDefault,
  }
}

// Exporta o esquema do ano corrente (usado pelos imports estáticos em todo o app)
const _currentYear = new Date().getFullYear()
const _ws = computeWeekSchema(_currentYear)
export const S_ALL               = _ws.S_ALL
export const S_LABELS            = _ws.S_LABELS
export const WEEK_DATE_RANGES    = _ws.WEEK_DATE_RANGES
export const MONTH_WEEK_RANGES   = _ws.MONTH_WEEK_RANGES
export const WEEK_TO_MONTH       = _ws.WEEK_TO_MONTH
export const WEEKS_PER_MONTH     = _ws.WEEKS_PER_MONTH
export const QUARTER_WEEK_RANGES = _ws.QUARTER_WEEK_RANGES
export const S_DEFAULT           = _ws.S_DEFAULT

// Cache de schemas por ano — evita recomputar ao alternar anos no seletor
const _schemaCache = new Map([[_currentYear, _ws]])
function getSchema(year) {
  const y = year || _currentYear
  if (!_schemaCache.has(y)) _schemaCache.set(y, computeWeekSchema(y))
  return _schemaCache.get(y)
}

// Mês → trimestre
const MONTH_TO_QUARTER = {
  m01:'q1',m02:'q1',m03:'q1', m04:'q2',m05:'q2',m06:'q2',
  m07:'q3',m08:'q3',m09:'q3', m10:'q4',m11:'q4',m12:'q4',
}

// ── Helpers de derivação de dados ────────────────────────────────────────────

function isRateMetric(row) {
  // Considera taxa/percentual quando a métrica contém '%' ou é sem unidade de volume
  return row.metrica && row.metrica.includes('%')
}

export function getMonthData(row, mKey) {
  // Usa dado mensal explícito se existir
  if (row[mKey]) return row[mKey]
  const qKey = MONTH_TO_QUARTER[mKey]
  const qData = row[qKey]
  if (!qData) return { meta: null, realizado: null }
  const div = isRateMetric(row) ? 1 : 3
  return {
    meta:      qData.meta      !== null ? qData.meta      / div : null,
    realizado: qData.realizado !== null ? qData.realizado / div : null,
  }
}

export function getWeekData(row, sKey) {
  // Usa dado semanal real se disponível (injetado pelo backend)
  if (row[sKey] !== undefined) return row[sKey]
  // Fallback: pro-rata do mês (KPIs sem granularidade semanal)
  const mKey = WEEK_TO_MONTH[sKey]
  const mData = getMonthData(row, mKey)
  const div = isRateMetric(row) ? 1 : (WEEKS_PER_MONTH[mKey] || 4)
  return {
    meta:      mData.meta      !== null ? mData.meta      / div : null,
    realizado: mData.realizado !== null ? mData.realizado / div : null,
  }
}

// "Total selecionado" (27/12/2026, pedido do usuário): coluna 'sel' = soma exata (calculada no backend, parâmetro
// meses=11,12) dos meses marcados na visão Mensal. Os meses ficam guardados aqui para o peso e o backend.
let _mesesSel = []
export const definirMesesSelecionados = (lista) => { _mesesSel = Array.isArray(lista) ? lista : [] }
export const mesesSelecionados = () => _mesesSel
// Parâmetro meses= dos pedidos ao backend ('11,12'); undefined sem a coluna "Total selecionado".
export const paramMesesSel = () => (_mesesSel.length ? _mesesSel.map(m => Number(m.slice(1))).join(',') : undefined)

export function getPeriodData(row, period) {
  if (period === 'sel') return row.sel || { meta: null, realizado: null }
  if (period === 'fy' || period.startsWith('q')) return row[period]
  if (period.startsWith('m')) return getMonthData(row, period)
  return getWeekData(row, period)
}

export function getPeriodLabel(period, year) {
  if (period === 'sel') return 'Total selecionado'
  if (T_LABELS[period]) return T_LABELS[period]
  if (M_LABELS[period]) return M_LABELS[period]
  if (period.startsWith('s')) {
    const schema = getSchema(year)
    const base   = schema.S_LABELS[period] || period
    const r      = schema.WEEK_DATE_RANGES?.[period]
    if (r) {
      const fmt = (d, m) => `${String(d).padStart(2,'0')}/${String(m).padStart(2,'0')}`
      return `${base} (${fmt(r.startDay, r.startMonth)}–${fmt(r.endDay, r.endMonth)})`
    }
    return base
  }
  return period
}
