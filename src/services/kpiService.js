/**
 * Serviço de dados da Matriz de KPIs.
 * Tenta buscar do backend (SharePoint via Graph API).
 * Se o backend não estiver configurado ou indisponível, usa dados mock automaticamente.
 */

import {
  MOCK_BLOCO1,
  MOCK_BLOCO2,
  MOCK_BLOCO3_POS_VENDA,
  MOCK_BLOCO3_PECAS,
  MOCK_BLOCO3_SERVICOS,
} from '../data/kpiMockData'

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
const BASE = `${BACKEND_URL}/api/kpi`

// Timeout único para todas as chamadas — SharePoint pode demorar até 3 min na primeira leitura (sem cache).
const TIMEOUT_MS = 180_000

// Cache em memória — persiste enquanto a aba estiver aberta; limpo no F5/refresh (morte do módulo).
const _cache = new Map()
const _emAndamento = new Map() // chave → Promise do pedido ainda sem resposta

function cacheKey(endpoint, params) {
  return `${endpoint}:${JSON.stringify(params)}`
}

function cacheGet(key)         { return _cache.get(key) ?? null }
function cacheSet(key, result) { _cache.set(key, result) }

async function fetchWithTimeout(url, timeoutMs = TIMEOUT_MS) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) {
      // 503 = backend configurado mas sem credenciais → usa mock silenciosamente
      const body = await res.json().catch(() => ({}))
      throw Object.assign(new Error(body.message || `HTTP ${res.status}`), { status: res.status })
    }
    return res.json()
  } finally {
    clearTimeout(timer)
  }
}

function buildUrl(endpoint, params = {}) {
  const qs = new URLSearchParams()
  if (params.empresa && params.empresa !== 'todas') qs.set('empresa', params.empresa)
  if (params.empresaOficina) qs.set('empresaOficina', params.empresaOficina)
  if (params.empresaChefeOficina) qs.set('empresaChefeOficina', params.empresaChefeOficina)
  if (params.empresaFunilaria) qs.set('empresaFunilaria', params.empresaFunilaria)
  if (params.empresaGarantia) qs.set('empresaGarantia', params.empresaGarantia)
  if (params.empresaQualidade) qs.set('empresaQualidade', params.empresaQualidade) // GERENTE DE PROCESSOS E QUALIDADE (Bloco 3 › Gerentes)
  if (params.empresas) qs.set('empresas', params.empresas) // seletor de empresas DAF da Matriz ('DOURADOS,TRÊS LAGOAS')
  if (params.apenas) qs.set('apenas', params.apenas)
  if (params.apenas) qs.set('apenas', params.apenas) // Bloco 3 - Serviços: só um quadro por empresa (Campanha)
  if (params.mecanico && params.mecanico !== 'todos') qs.set('mecanico', params.mecanico)
  if (params.vendedor) qs.set('vendedor', params.vendedor)
  if (params.consultor) qs.set('consultor', params.consultor)
  if (params.year) qs.set('year', params.year)
  if (params.refresh) qs.set('refresh', '1')
  if (params.indicador) qs.set('indicador', params.indicador)
  if (params.dataInicio) qs.set('dataInicio', params.dataInicio)
  if (params.dataFim) qs.set('dataFim', params.dataFim)
  if (params.incluirHoje) qs.set('incluirHoje', '1') // Matriz: período em andamento até agora (padrão: até ontem)
  if (params.meses) qs.set('meses', params.meses) // "Total selecionado" (coluna 'sel'): meses marcados, ex.: '11,12'
  const q = qs.toString()
  return `${BASE}/${endpoint}${q ? `?${q}` : ''}`
}

async function tryFetch(endpoint, mockData, params = {}) {
  const { _forceReload, ...cleanParams } = params
  const key = cacheKey(endpoint, cleanParams)

  // Retorna cache do dia se disponível e não for recarga forçada
  if (!_forceReload) {
    const hit = cacheGet(key)
    if (hit) return hit
  }

  // Mesmo pedido já em andamento (ex.: a tela redesenhou antes da resposta): espera esse, sem repetir.
  if (_emAndamento.has(key)) return _emAndamento.get(key)
  const pedido = (async () => {
    try {
      const result = { data: await fetchWithTimeout(buildUrl(endpoint, cleanParams), TIMEOUT_MS), source: 'sharepoint' }
      cacheSet(key, result)
      return result
    } catch (err) {
      const silent = err.status === 503 || err.name === 'AbortError'
      if (!silent) console.warn(`[KPI] Usando mock para "${endpoint}":`, err.message)
      // Não armazena mock em cache — tenta de novo na próxima abertura
      return { data: mockData, source: 'mock' }
    } finally {
      _emAndamento.delete(key)
    }
  })()
  _emAndamento.set(key, pedido)
  return pedido
}

// ── API pública ──────────────────────────────────────────────────────────────

export async function fetchAuditoria(p)     { return tryFetch('auditoria',         null,                   p) }
export async function fetchBloco1(p)        { return tryFetch('bloco1',           MOCK_BLOCO1,            p) }
export async function fetchBloco2(p)        { return tryFetch('bloco2',           MOCK_BLOCO2,            p) }
// Bloco 2 - Departamental › Pós-Vendas: { indicadores: { nome: { período: { meta, realizado } } } }
export async function fetchBloco2PosVenda(p){ return tryFetch('bloco2-pos-venda', null, p) }
// Bloco 1 - Corporativo (23/12/2026): indicadores do DRE Gerencial — { indicadores: { nome: { período: { meta, realizado } } } }
export async function fetchBloco1Dre(p)     { return tryFetch('bloco1-dre', null, p) }
export async function fetchBloco3PosVenda(p){ return tryFetch('bloco3-pos-venda', MOCK_BLOCO3_POS_VENDA,  p) }
export async function fetchBloco3Pecas(p)   { return tryFetch('bloco3-pecas',     MOCK_BLOCO3_PECAS,      p) }
export async function fetchBloco3Servicos(p){ return tryFetch('bloco3-servicos',  MOCK_BLOCO3_SERVICOS,   p) }

// ── Campanha Pós-Venda: quadros da Matriz em lote ─────────────────────────────
// Os pedidos feitos no mesmo instante (todas as pessoas de uma função) viram um POST só por quadro
// (/campanha-lote). Resolve com o quadro, ou null se não veio (backend fora do ar / falha).
// meses: '11,12' = coluna 'sel' com a conta exata desses meses juntos ("Total selecionado").
// tipo: 'servicos' | 'posvenda' | 'pecas'; params: os mesmos do GET (consultor, mecanico, empresaOficina…).
const _lote = { fila: [], timer: null }

export function pedirQuadroCampanha({ year, tipo, quadro, params = {}, meses = null, forcar = false }) {
  const chave = cacheKey(`lote:${tipo}:${quadro}`, { year, ...params, ...(meses ? { meses } : {}) })
  if (!forcar) {
    const hit = cacheGet(chave)
    if (hit) return Promise.resolve(hit)
  }
  if (_emAndamento.has(chave)) return _emAndamento.get(chave)
  const p = new Promise((resolve) => {
    _lote.fila.push({ chave, year, tipo, quadro, params, meses, resolve })
    if (!_lote.timer) _lote.timer = setTimeout(enviarLotes, 40)
  })
  _emAndamento.set(chave, p)
  return p
}

async function enviarLotes() {
  const fila = _lote.fila
  _lote.fila = []
  _lote.timer = null
  // Um POST por ano + quadro: uma função lenta (ex.: pessoa sem base guardada) não segura as outras.
  const grupos = new Map()
  for (const item of fila) {
    const g = `${item.year}|${item.tipo}|${item.quadro}|${item.meses || ''}`
    if (!grupos.has(g)) grupos.set(g, [])
    grupos.get(g).push(item)
  }
  await Promise.all([...grupos.values()].map(async (itens) => {
    let resultados = null
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
    try {
      const res = await fetch(`${BASE}/campanha-lote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          year: itens[0].year,
          ...(itens[0].meses ? { meses: itens[0].meses } : {}),
          pedidos: itens.map((it, i) => ({ k: String(i), tipo: it.tipo, quadro: it.quadro, params: it.params })),
        }),
        signal: controller.signal,
      })
      if (res.ok) resultados = (await res.json())?.resultados || null
    } catch { /* backend fora do ar: fica null ("—") */ }
    finally { clearTimeout(timer) }
    itens.forEach((it, i) => {
      const q = resultados?.[String(i)] || null
      if (q) cacheSet(it.chave, q)
      _emAndamento.delete(it.chave)
      it.resolve(q)
    })
  }))
}

// Metas aprovadas por período dos indicadores da aba Operacional (null se indisponível)
export async function fetchMetasOperacional(year) {
  try {
    const res = await fetchWithTimeout(`${BASE}/bloco2-metas?year=${year}`, 30_000)
    return res || null
  } catch {
    return null
  }
}

// Lista de vendedores do Balcão (pro seletor do quadro VENDEDOR DE PEÇAS)
export async function fetchVendedoresBalcao(year) {
  try {
    const res = await fetchWithTimeout(`${BASE}/extractor/balcao/vendedores?year=${year}`, 30_000)
    return res.vendedores || []
  } catch {
    return []
  }
}

// Lista de consultores (pro seletor do quadro CONSULTOR DE SERVIÇOS)
// Empresas DAF de cada consultor/mecânico/vendedor no ano (filtro dos seletores de pessoa da Matriz, 23/11/2026).
// → { consultores: { NOME: ['DOURADOS', …] }, mecanicos: {…}, vendedores: {…} } ou null (backend fora do ar).
export async function fetchPessoasPorEmpresa(year) {
  try {
    return await fetchWithTimeout(`${BASE}/pessoas-por-empresa?year=${year}`, 30_000)
  } catch {
    return null
  }
}

// ── Matriz de KPIs - Honda (22/12/2026) ───────────────────────────────────────
// empresas: 'CAMPO GRANDE,BARRETOS' (vazio = as duas). Sem cache local: a tela recarrega ao trocar o filtro.
export async function fetchHondaBloco3Servicos({ year, empresas, consultor, mecanico, incluirHoje, grupo, meses } = {}) {
  const qs = new URLSearchParams({ year: String(year) })
  if (meses) qs.set('meses', meses) // "Total selecionado"
  if (grupo) qs.set('grupo', grupo)
  if (empresas) qs.set('empresas', empresas)
  if (consultor) qs.set('consultor', consultor)
  if (mecanico) qs.set('mecanico', mecanico)
  if (incluirHoje) qs.set('incluirHoje', '1')
  return fetchWithTimeout(`${BASE}/honda/bloco3-servicos?${qs}`)
}
// Atualizar da Honda (só Caiobá Motos): dispara por trás e a tela acompanha pelo status.
export async function getStatusSincronizacaoHonda() {
  try { return await fetchWithTimeout(`${BASE}/honda/sync/status`, 15_000) } catch { return null }
}
export async function iniciarSincronizacaoHonda(usuarioEmail) {
  const res = await fetch(`${BASE}/honda/sync/executar`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario_email: usuarioEmail || null }),
  })
  if (!res.ok && res.status !== 409) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.message || `HTTP ${res.status}`)
  }
}
export async function fetchHondaPessoas(year, empresas) {
  try {
    const qs = new URLSearchParams({ year: String(year) })
    if (empresas) qs.set('empresas', empresas)
    return await fetchWithTimeout(`${BASE}/honda/pessoas?${qs}`, 60_000)
  } catch {
    return { consultores: [], mecanicos: [] }
  }
}

export async function fetchConsultoresServicos(year, empresa) {
  try {
    const emp = empresa && empresa !== 'todas' ? `&empresa=${encodeURIComponent(empresa)}` : ''
    const res = await fetchWithTimeout(`${BASE}/extractor/consultores?year=${year}${emp}`, 30_000)
    return res.consultores || []
  } catch {
    return []
  }
}

// Lista de mecânicos (pro seletor do quadro MECÂNICO)
export async function fetchMecanicos(year, empresa) {
  try {
    const emp = empresa && empresa !== 'todas' ? `&empresa=${encodeURIComponent(empresa)}` : ''
    const res = await fetchWithTimeout(`${BASE}/extractor/mecanicos?year=${year}${emp}`, 30_000)
    return res.mecanicos || []
  } catch {
    return []
  }
}

// ── Sincronização agendada ────────────────────────────────────────────────────

export async function getStatusSincronizacao() {
  try {
    return await fetchWithTimeout(`${BASE}/sync/status`, 15_000)
  } catch {
    return { configurado: false, ativo: false, ultimaExecucao: null, executandoAgora: false }
  }
}

export async function executarSincronizacaoAgora(usuarioEmail) {
  const res = await fetch(`${BASE}/sync/executar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario_email: usuarioEmail || null }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.message || `HTTP ${res.status}`)
  return body
}

// Só o passo da Campanha Pós-Venda (lê SharePoint e grava fato_campanha_diario).
export async function sincronizarCampanha(year) {
  const res = await fetch(`${BASE}/sync/campanha?year=${year}`, { method: 'POST' })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.message || `HTTP ${res.status}`)
  return body
}

// ── Metas digitadas manualmente (indicadores sem fonte automática, ex.: Eficácia/
//    Produtividade da Oficina) — mesmo padrão do salvarPeso, mas mês a mês.
export async function salvarMetaManual({ bloco, tituloGerente, kpiId, ano, mes, valor }) {
  const res = await fetch(`${BASE}/metas-manuais`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bloco, tituloGerente, kpiId, ano, mes, valor }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.message || `HTTP ${res.status}`)
  _cache.clear() // quadros guardados na tela ficaram com a meta antiga: a próxima abertura busca de novo
  return body
}

// ── Pesos dos indicadores (coluna "Peso") ─────────────────────────────────────

// Pesos mês a mês por ano (26/12/2026): { 'tituloGerente|kpiId': { m01: peso, …, m12: peso } } (fração 0-1).
export async function fetchPesos(bloco, ano = new Date().getFullYear()) {
  try {
    const res = await fetchWithTimeout(`${BASE}/pesos?bloco=${encodeURIComponent(bloco)}&ano=${ano}`, 30_000)
    return res || {}
  } catch {
    return {}
  }
}

// Grava a grade da engrenagem: linhas = [{ tituloGerente, kpiId, mes, peso }] (peso null apaga o mês).
export async function salvarPesos({ bloco, ano, linhas, usuario = null }) {
  const res = await fetch(`${BASE}/pesos`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ bloco, ano, linhas, usuario }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.message || `HTTP ${res.status}`)
  // Quadros guardados na tela (Matriz e Campanha) ficaram com o peso antigo: a próxima abertura busca de novo.
  _cache.clear()
  return body
}
