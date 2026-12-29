/**
 * Indicadores da Auditoria O.S. Aberta para a Matriz de KPIs (Bloco 3 › Gerentes), com as mesmas regras do
 * Dashboard da Auditoria (src/pages/garantias-daf/AuditoriaOsAbertoDashboard.jsx):
 *
 *   O.S. aberta sem veículo na oficina — valor das O.S. com Na Oficina = Não ÷ valor total em aberto × 100
 *                                        (card "Total O.S. pendentes")
 *   O.S. >= 30 dias (% do Valor)       — valor das O.S. com 30+ dias (com ou sem veículo na oficina) entre a criação da O.S.
 *                                        e a data da auditoria ÷ valor total em aberto × 100 (card "Total O.S. > 30 dias")
 *
 * Fonte: auditorias gravadas no sistema (aud_auditorias / aud_auditoria_os), só empresas Caiobá Trucks.
 * Só auditorias FINALIZADAS (29/12/2026, pedido do usuário: Respondido Total, Respondido Parcial ou Sem Resposta —
 * as em andamento não entram). Cada período (mês, semana, trimestre, ano) usa a ÚLTIMA auditoria finalizada da
 * empresa até o fim dele — se a da semana ainda não fechou, vale a da semana anterior. Período que ainda não
 * começou = sem valor. Grupo (todas as empresas) = soma da última auditoria de cada empresa no período.
 * dataAud: { período: [{ casa, data: 'AAAA-MM-DD' }] } — auditoria usada de cada loja (a tela mostra ao lado do indicador).
 * Meta (%, menor é melhor) = "Metas dos indicadores" da Auditoria: a do mês (aud_metas_indicadores) ou, sem
 * ela, a meta geral (aud_configuracoes) — a do mês da auditoria usada.
 *
 * Por consultor (quadro CONSULTOR DE SERVIÇOS): só as O.S. do consultor (consultor_nome) nas mesmas auditorias
 * do grupo; % sobre o valor total em aberto DELE. Chave = nome normalizado (sem acento, maiúsculo).
 */
import { cacheSwr } from './cacheSwr.js'
import { getSupabaseAdmin } from './supabaseAdmin.js'
import { semanasDoAno } from './kpiSemanas.js'
import { intervaloSel } from './kpiMesesSel.js'

const QUARTERS = { q1: [1, 2, 3], q2: [4, 5, 6], q3: [7, 8, 9], q4: [10, 11, 12] }
const CASAS = ['CAMPO GRANDE', 'DOURADOS', 'TRÊS LAGOAS', 'CHAPADÃO DO SUL']

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase()
// "CAIOBA TRUCKS - CAMPO GRANDE" → "CAMPO GRANDE" (só Trucks; Motos/Temm ficam fora)
function casaDaEmpresa(nome) {
  const n = norm(nome)
  if (!n.includes('TRUCKS')) return null
  if (n.includes('CAMPO GRANDE')) return 'CAMPO GRANDE'
  if (n.includes('DOURADOS')) return 'DOURADOS'
  if (n.includes('TRES LAGOAS')) return 'TRÊS LAGOAS'
  if (n.includes('CHAPADAO')) return 'CHAPADÃO DO SUL'
  return null
}

// Matriz de KPIs - Honda (22/12/2026): as mesmas contas com as auditorias da Caiobá Motos
// ('CAIOBÁ - CAMPO GRANDE' → 'CAMPO GRANDE', 'TEMM MOTOS - BARRETOS' → 'BARRETOS').
const CASAS_MOTOS = ['CAMPO GRANDE', 'BARRETOS']
function casaDaEmpresaMotos(nome) {
  const n = norm(nome)
  if (n.includes('TRUCKS')) return null
  if (n.includes('BARRETOS')) return 'BARRETOS'
  if (n.includes('CAMPO GRANDE')) return 'CAMPO GRANDE'
  return null
}
const _memoMotos = new Map()
export function getIndicadoresAuditoriaOsMotos(ano, { incluirHoje = false } = {}) {
  return cacheSwr(_memoMotos, `${ano}|${incluirHoje ? 1 : 0}`, () => calcular(ano, incluirHoje, casaDaEmpresaMotos, CASAS_MOTOS), { rotulo: 'auditoria O.S. (Honda)' })
}

async function fetchTudo(montarQuery) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await montarQuery().range(from, from + 999)
    if (error) throw error
    out.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return out
}

const diasEntre = (ini, fim) => (ini && fim ? Math.floor((new Date(fim + 'T12:00:00') - new Date(ini + 'T12:00:00')) / 86400000) : null)

// Início e fim ('AAAA-MM-DD') de cada período da Matriz no ano (meses, semanas, trimestres, ano e 'sel').
const STATUS_FINALIZADA = new Set(['respondido_total', 'respondido_parcial', 'sem_resposta'])
const iso = (a, m, d) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
function periodosDoAno(ano) {
  const ult = (m) => new Date(ano, m, 0).getDate()
  const out = {}
  for (let m = 1; m <= 12; m++) out[`m${String(m).padStart(2, '0')}`] = [iso(ano, m, 1), iso(ano, m, ult(m))]
  for (const [k, w] of Object.entries(semanasDoAno(ano))) out[k] = [iso(ano, w.mes, w.inicio), iso(ano, w.mes, w.fim)]
  for (const [q, ms] of Object.entries(QUARTERS)) out[q] = [iso(ano, ms[0], 1), iso(ano, ms[2], ult(ms[2]))]
  out.fy = [iso(ano, 1, 1), iso(ano, 12, 31)]
  const sel = intervaloSel() // "Total selecionado" (27/12/2026)
  if (sel) out.sel = [iso(ano, sel[0], 1), iso(ano, sel[1], ult(sel[1]))]
  return out
}

export const normConsultor = (s) => norm(s).replace(/\s+/g, ' ')

// Resultado guardado por 60 s: a Campanha pede o quadro de cada consultor quase ao mesmo tempo.
const _memo = new Map() // ano → { ts, promessa }
// incluirHoje: considera também as auditorias de HOJE; padrão só até ontem (Matriz › Considerar o dia atual).
export function getIndicadoresAuditoriaOs(ano, { incluirHoje = false } = {}) {
  const chave = `${ano}|${incluirHoje ? 1 : 0}`
  // Guardado na hora e recalculado por trás (cacheSwr) — antes recalculava depois de 1 min sem uso.
  return cacheSwr(_memo, chave, () => calcular(ano, incluirHoje), { rotulo: 'auditoria O.S.' })
}

// casaFn / casas: Trucks (padrão, DAF) ou Motos (Honda).
async function calcular(ano, incluirHoje = false, casaFn = casaDaEmpresa, casas = CASAS) {
  const admin = getSupabaseAdmin()
  if (!admin) return null

  const [auds, metasMes, cfg] = await Promise.all([
    fetchTudo(() => admin.from('aud_auditorias').select('id, empresa_nome, data_auditoria, criado_em, status')
      .gte('data_auditoria', `${ano}-01-01`).lte('data_auditoria', `${ano}-12-31`).order('id')),
    admin.from('aud_metas_indicadores').select('mes, meta_pendentes_pct, meta_mais30_pct').eq('ano', ano).then(r => r.data || []),
    admin.from('aud_configuracoes').select('meta_pendentes_pct, meta_mais30_pct').limit(1).maybeSingle().then(r => r.data || {}),
  ])
  const hojeMS = new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10)
  const audsTrucks = auds.map(a => ({ ...a, casa: casaFn(a.empresa_nome) }))
    .filter(a => a.casa && (incluirHoje || String(a.data_auditoria) < hojeMS)) // sem o dia atual: auditorias até ontem
    .filter(a => STATUS_FINALIZADA.has(a.status)) // só auditorias finalizadas (29/12/2026)
  if (!audsTrucks.length) return null

  // Totais de cada auditoria: valor total em aberto, sem veículo e 30+ dias na oficina.
  const linhas = await fetchTudo(() => admin.from('aud_auditoria_os')
    .select('auditoria_id, total, na_oficina, data_criacao, data_auditoria, consultor_nome')
    .in('auditoria_id', audsTrucks.map(a => a.id)).order('id'))
  const somaPorAud = new Map()
  const somaPorAudCons = new Map() // auditoria → Map(consultor normalizado → somas)
  const somar = (s, r) => {
    const v = Number(r.total) || 0
    s.total += v
    if (r.na_oficina === false) s.semVeiculo += v
    const d = diasEntre(r.data_criacao, r.data_auditoria)
    if (d !== null && d >= 30) s.mais30 += v // 30+ dias, com ou sem veículo na oficina
  }
  const novo = () => ({ total: 0, semVeiculo: 0, mais30: 0 })
  for (const r of linhas) {
    if (!somaPorAud.has(r.auditoria_id)) somaPorAud.set(r.auditoria_id, novo())
    somar(somaPorAud.get(r.auditoria_id), r)
    const c = normConsultor(r.consultor_nome)
    if (!c) continue
    if (!somaPorAudCons.has(r.auditoria_id)) somaPorAudCons.set(r.auditoria_id, new Map())
    const porCons = somaPorAudCons.get(r.auditoria_id)
    if (!porCons.has(c)) porCons.set(c, novo())
    somar(porCons.get(c), r)
  }

  // Última auditoria finalizada de cada empresa até o fim de cada período (período ainda não começado = nada).
  const ordem = (a) => `${a.data_auditoria}|${a.criado_em || ''}`
  const ordenadas = [...audsTrucks].sort((x, y) => (ordem(x) < ordem(y) ? -1 : 1))
  const ultima = {} // casa → período → auditoria
  for (const [p, [ini, fim]] of Object.entries(periodosDoAno(ano))) {
    if (ini > hojeMS) continue
    for (const a of ordenadas) {
      if (String(a.data_auditoria) > fim) break
      ultima[a.casa] ||= {}
      ultima[a.casa][p] = a // a última (mais recente) até o fim do período fica
    }
  }

  const metaDoMes = (iso, campo) => {
    const mes = Number(String(iso).slice(5, 7))
    const linha = metasMes.find(m => Number(m.mes) === mes)
    const v = linha?.[campo] ?? cfg?.[campo]
    return v == null ? null : Number(v)
  }
  // Monta { realizado: {p: %}, meta: {p: %} } a partir das auditorias escolhidas de cada período.
  // somaDe(a) = somas da auditoria (padrão: a auditoria toda; por consultor: só as O.S. dele).
  const montar = (audsPorPeriodo, campoValor, campoMeta, somaDe = (a) => somaPorAud.get(a.id)) => {
    const realizado = {}, meta = {}, dataAud = {}
    for (const [p, lista] of Object.entries(audsPorPeriodo)) {
      const somas = lista.map(somaDe).filter(Boolean)
      const total = somas.reduce((s, x) => s + x.total, 0)
      if (!total) continue
      realizado[p] = (somas.reduce((s, x) => s + x[campoValor], 0) / total) * 100
      const maisRecente = lista.reduce((m, a) => (a.data_auditoria > m.data_auditoria ? a : m))
      meta[p] = metaDoMes(maisRecente.data_auditoria, campoMeta)
      // Uma data por loja (29/12/2026): com várias lojas, a tela mostra a auditoria finalizada usada de cada uma.
      dataAud[p] = lista.map(a => ({ casa: a.casa, data: String(a.data_auditoria).slice(0, 10) }))
    }
    return { realizado, meta, dataAud }
  }

  const porCasa = {}
  for (const casa of casas) {
    const porPeriodo = Object.fromEntries(Object.entries(ultima[casa] || {}).map(([p, a]) => [p, [a]]))
    porCasa[casa] = {
      semVeiculo: montar(porPeriodo, 'semVeiculo', 'meta_pendentes_pct'),
      mais30: montar(porPeriodo, 'mais30', 'meta_mais30_pct'),
    }
  }
  // Grupo: última auditoria de cada empresa no período, somadas.
  const grupoPorPeriodo = {}
  for (const casa of casas) {
    for (const [p, a] of Object.entries(ultima[casa] || {})) (grupoPorPeriodo[p] ||= []).push(a)
  }
  const grupo = {
    semVeiculo: montar(grupoPorPeriodo, 'semVeiculo', 'meta_pendentes_pct'),
    mais30: montar(grupoPorPeriodo, 'mais30', 'meta_mais30_pct'),
  }
  // Por consultor: as O.S. dele nas mesmas auditorias do grupo (última de cada empresa no período).
  const consultores = new Set()
  for (const m of somaPorAudCons.values()) for (const c of m.keys()) consultores.add(c)
  const porConsultor = {}
  for (const c of consultores) {
    const somaDe = (a) => somaPorAudCons.get(a.id)?.get(c)
    porConsultor[c] = {
      semVeiculo: montar(grupoPorPeriodo, 'semVeiculo', 'meta_pendentes_pct', somaDe),
      mais30: montar(grupoPorPeriodo, 'mais30', 'meta_mais30_pct', somaDe),
    }
  }
  // Várias empresas (seletor de empresas DAF da Matriz, 23/11/2026): última auditoria de cada casa escolhida no
  // período, somadas (como o grupo, só com essas casas). Função guardada junto (cache em memória).
  const casasSel = (casas) => {
    const porPeriodo = {}
    for (const casa of casas) for (const [p, a] of Object.entries(ultima[casa] || {})) (porPeriodo[p] ||= []).push(a)
    return { semVeiculo: montar(porPeriodo, 'semVeiculo', 'meta_pendentes_pct'), mais30: montar(porPeriodo, 'mais30', 'meta_mais30_pct') }
  }
  return { porCasa, grupo, porConsultor, casasSel }
}
