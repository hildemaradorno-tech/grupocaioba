/**
 * Sincronização manual dos dados de KPI/Matriz de KPIs: lê o SharePoint uma vez
 * (reaproveitando as mesmas funções dos endpoints ao vivo) e grava o resultado
 * no Supabase para as telas consumirem o cache.
 */
import { limparCachesSwr } from './cacheSwr.js'
import { getSupabaseAdmin } from './supabaseAdmin.js'
import { getResultados, getBloco1, getBloco2, getBacklog } from './sharepointKpi.js'
import {
  getConsolidatedKpiData,
  extractServicosOficina,
  extractROF042,
  extractROF096,
  extractBalcao,
} from './sharepointExtractor.js'
import { EMPRESAS_SYNC } from './kpiEmpresas.js'
import { sincronizarCampanhaDiario } from './campanhaDiarioSync.js'
import { sincronizarBiMedidasDiario } from './biMedidasDiarioSync.js'
import { limparCachePossibilidades } from './kpiPossibilidades.js'
import { sincronizarProdutividadeMes } from './produtividadeSync.js'

const FONTES_PLANILHA = [
  { chave: 'resultados', fn: getResultados },
  { chave: 'bloco1', fn: getBloco1 },
  { chave: 'bloco2', fn: getBloco2 },
  { chave: 'backlog', fn: getBacklog },
]

// Ordem importa: cada fonte é lida sequencialmente, nunca em paralelo — mesma
// disciplina de memória já validada no motor de Comissões (nunca paralelizar
// leituras pesadas de Excel do SharePoint).
const FONTES_EXTRATOR = [
  { fonte: 'CONSOLIDADO', fn: getConsolidatedKpiData },
  { fonte: 'SERVICOS_OFICINA', fn: extractServicosOficina },
  { fonte: 'ROF042', fn: extractROF042 },
  { fonte: 'ROF096', fn: extractROF096 },
  { fonte: 'BALCAO', fn: extractBalcao },
]

// Trava simples em memória — evita duas sincronizações rodando ao mesmo tempo
// no mesmo processo (ex.: clique duplo em "Atualizar Agora" ou o tick do
// scheduler disparando junto com uma execução manual em andamento). Rodar
// dois passes completos do Extractor em paralelo dobraria o uso de memória
// à toa no Railway.
let emExecucao = false
export function sincronizacaoEmAndamento() { return emExecucao }

// Tarefas do fim da sincronização (ex.: pré-cálculo da Campanha Pós-Venda, ~40 s, registrado em
// routes/kpi.js). Rodam por trás, DEPOIS de liberar o botão Atualizar (desde 17/11/2026).
// Falha numa delas não marca a sincronização como erro.
const _aoTerminar = []
export function aoTerminarSincronizacao(fn) { _aoTerminar.push(fn) }

export async function executarSincronizacao(origem, usuarioEmail = null) {
  if (!getSupabaseAdmin()) throw new Error('SUPABASE_URL/SUPABASE_SERVICE_KEY não configurados no backend.')
  if (emExecucao) throw new Error('Já existe uma sincronização em andamento.')
  emExecucao = true

  let resultado
  try {
    resultado = await _executar(origem, usuarioEmail)
    // Dados novos gravados: os cálculos guardados para todos (cacheSwr) são refeitos na próxima consulta/pré-cálculo.
    limparCachesSwr()
  } finally {
    // Libera o botão Atualizar / "Sincronizando…" assim que a atualização termina (17/11/2026) — antes só depois
    // do pré-cálculo, que levava vários minutos e deixava a Matriz presa em "Sincronizando…".
    emExecucao = false
  }
  // Tarefas do fim (pré-cálculo da Campanha etc.): por trás, sem travar a tela; têm trava própria.
  ;(async () => {
    for (const fn of _aoTerminar) {
      try { await fn(new Date().getFullYear()) } catch (err) { console.error('[KPI Sync] tarefa pós-sincronização falhou:', err.message) }
    }
  })()
  return resultado
}

async function _executar(origem, usuarioEmail) {
  const supabaseAdmin = getSupabaseAdmin()
  const ano = new Date().getFullYear()
  const { data: execucao, error: insertErr } = await supabaseAdmin
    .from('kpi_sync_execucoes')
    .insert([{ status: 'EXECUTANDO', disparado_por: origem, usuario_email: usuarioEmail }])
    .select()
    .single()
  if (insertErr) throw insertErr

  const detalhes = { planilhas: [], extrator: [] }
  let sucessos = 0
  let falhas = 0

  // Planilha antiga da Matriz (SHAREPOINT_SITE_ID + SHAREPOINT_FILE_ID): sem as duas variáveis, a etapa é pulada
  // em vez de contar 4 falhas — antes toda Atualização saía "PARCIAL" por isso (achado pela Saúde do Sistema,
  // 19/11/2026; o usuário não usa mais essa planilha).
  const planilhaConfigurada = !!(process.env.SHAREPOINT_SITE_ID && process.env.SHAREPOINT_FILE_ID)
  if (!planilhaConfigurada) detalhes.planilhas.push({ chave: 'todas', ok: true, pulada: true, motivo: 'SHAREPOINT_SITE_ID/SHAREPOINT_FILE_ID não configurados' })
  for (const { chave, fn } of planilhaConfigurada ? FONTES_PLANILHA : []) {
    try {
      const dados = await fn()
      const { error } = await supabaseAdmin
        .from('kpi_cache_planilhas')
        .upsert({ chave, dados, atualizado_em: new Date().toISOString() })
      if (error) throw error
      detalhes.planilhas.push({ chave, ok: true })
      sucessos++
    } catch (err) {
      detalhes.planilhas.push({ chave, ok: false, erro: err.message })
      falhas++
    }
  }

  for (const empresa of EMPRESAS_SYNC) {
    for (const { fonte, fn } of FONTES_EXTRATOR) {
      try {
        const dados = await fn(ano, empresa === 'todas' ? null : empresa)
        const { error } = await supabaseAdmin
          .from('kpi_cache_extrator')
          .upsert(
            { fonte, ano, empresa, dados: dados ?? null, atualizado_em: new Date().toISOString() },
            { onConflict: 'fonte,ano,empresa' }
          )
        if (error) throw error
        detalhes.extrator.push({ fonte, empresa, ok: true })
        sucessos++
      } catch (err) {
        detalhes.extrator.push({ fonte, empresa, ok: false, erro: err.message })
        falhas++
      }
    }
  }

  // Campanha Pós-Venda: roda por último — os arquivos já estão no cache em memória do extrator.
  try {
    const { linhas } = await sincronizarCampanhaDiario(supabaseAdmin, ano)
    detalhes.campanha = { ok: true, linhas }
    sucessos++
  } catch (err) {
    detalhes.campanha = { ok: false, erro: err.message }
    falhas++
  }

  // BI Possibilidades (Faturamento — Total): Medidas com Slot por dia, mês anterior + atual.
  try {
    // Só Caiobá Trucks (22/12/2026): a Honda tem o botão próprio (executarSincronizacaoHonda).
    const bi = await sincronizarBiMedidasDiario(supabaseAdmin, undefined, { motos: false })
    detalhes.biFaturamento = bi
    if (bi.ok) sucessos++; else falhas++
  } catch (err) {
    detalhes.biFaturamento = { ok: false, erro: err.message }
    falhas++
  }

  // Pós-Vendas › Indicadores de Produtividade e Eficiência: mês atual (e, até o dia 5, o anterior).
  try {
    const hoje = new Date()
    const meses = [[hoje.getFullYear(), hoje.getMonth() + 1]]
    if (hoje.getDate() <= 5) meses.unshift(hoje.getMonth() === 0 ? [hoje.getFullYear() - 1, 12] : [hoje.getFullYear(), hoje.getMonth()])
    detalhes.produtividade = []
    for (const [a, m] of meses) {
      const r = await sincronizarProdutividadeMes(supabaseAdmin, a, m, { marcas: ['TRUCKS'] })
      const ok = !!r.TRUCKS?.ok
      detalhes.produtividade.push({ ano: a, mes: m, ok, trucks: r.TRUCKS?.linhas ?? r.TRUCKS?.erro })
      if (ok) sucessos++; else falhas++
    }
  } catch (err) {
    detalhes.produtividade = { ok: false, erro: err.message }
    falhas++
  }

  const status = falhas === 0 ? 'SUCESSO' : (sucessos === 0 ? 'ERRO' : 'PARCIAL')
  await supabaseAdmin
    .from('kpi_sync_execucoes')
    .update({ status, finalizado_em: new Date().toISOString(), detalhes })
    .eq('id', execucao.id)

  return { execucaoId: execucao.id, status, detalhes }
}

// ── Matriz de KPIs - Honda (22/12/2026): Atualizar só da Caiobá Motos ──────────────────────────────────────────
// Relê a MicroWork (Sintonia do Dia das Motos: mês anterior + atual) e a Produtividade das Motos (mês atual e, até o
// dia 5, o anterior); depois os cálculos guardados são refeitos na próxima consulta. Não mexe na Trucks.
// Situação guardada em memória (some ao reiniciar o servidor: aí o 1º acesso do dia atualiza de novo).
// Tarefas do fim do Atualizar da Honda (registradas em routes/kpi.js): limpar os quadros guardados e recalcular.
const _aoTerminarHonda = []
export function aoTerminarSincronizacaoHonda(fn) { _aoTerminarHonda.push(fn) }
let _honda = { executando: false, porQuem: null, ultima: null } // ultima: { iniciado_em, finalizado_em, status, detalhes }
// Última atualização gravada no banco (22/12/2026): kpi_cache_planilhas, chave 'honda-sync' (a DAF não lê essa chave).
// Antes só na memória — todo reinício do servidor fazia o 1º acesso atualizar de novo (lendo a MicroWork).
const CHAVE_HONDA = 'honda-sync'
let _hondaCarregada = false
async function carregarUltimaHonda() {
  if (_hondaCarregada || _honda.ultima) return
  _hondaCarregada = true
  try {
    const { data } = await getSupabaseAdmin().from('kpi_cache_planilhas').select('dados').eq('chave', CHAVE_HONDA).maybeSingle()
    if (data?.dados && !_honda.ultima) _honda.ultima = data.dados
  } catch { /* sem registro: o 1º acesso do dia atualiza */ }
}
async function gravarUltimaHonda() {
  try {
    await getSupabaseAdmin().from('kpi_cache_planilhas').upsert({ chave: CHAVE_HONDA, dados: _honda.ultima, atualizado_em: new Date().toISOString() })
  } catch (err) { console.error('[Honda Sync] gravar situação:', err.message) }
}
export async function statusSincronizacaoHonda() {
  await carregarUltimaHonda()
  return { executandoAgora: _honda.executando, porQuem: _honda.porQuem, ultimaExecucao: _honda.ultima }
}
export async function executarSincronizacaoHonda(usuarioEmail = null) {
  const admin = getSupabaseAdmin()
  if (!admin) throw new Error('SUPABASE_URL/SUPABASE_SERVICE_KEY não configurados no backend.')
  if (_honda.executando) throw new Error('Já existe uma atualização da Honda em andamento.')
  _honda = { ..._honda, executando: true, porQuem: usuarioEmail }
  const iniciado_em = new Date().toISOString()
  const detalhes = {}
  try {
    try {
      detalhes.biFaturamento = await sincronizarBiMedidasDiario(admin, undefined, { trucks: false })
    } catch (err) { detalhes.biFaturamento = { ok: false, erro: err.message } }
    try {
      const hoje = new Date()
      const meses = [[hoje.getFullYear(), hoje.getMonth() + 1]]
      if (hoje.getDate() <= 5) meses.unshift(hoje.getMonth() === 0 ? [hoje.getFullYear() - 1, 12] : [hoje.getFullYear(), hoje.getMonth()])
      detalhes.produtividade = []
      for (const [a, m] of meses) {
        const r = await sincronizarProdutividadeMes(admin, a, m, { marcas: ['MOTOS'] })
        detalhes.produtividade.push({ ano: a, mes: m, ok: !!r.MOTOS?.ok, motos: r.MOTOS?.linhas ?? r.MOTOS?.erro })
      }
    } catch (err) { detalhes.produtividade = [{ ok: false, erro: err.message }] }
    limparCachePossibilidades()
    limparCachesSwr()
    const oks = [detalhes.biFaturamento?.ok, ...(detalhes.produtividade || []).map(p => p.ok)]
    const status = oks.every(Boolean) ? 'SUCESSO' : oks.some(Boolean) ? 'PARCIAL' : 'ERRO'
    _honda.ultima = { iniciado_em, finalizado_em: new Date().toISOString(), status, detalhes }
    await gravarUltimaHonda()
    for (const fn of _aoTerminarHonda) { try { await fn() } catch (err) { console.error('[Honda Sync] tarefa do fim:', err.message) } }
    return _honda.ultima
  } catch (err) {
    _honda.ultima = { iniciado_em, finalizado_em: new Date().toISOString(), status: 'ERRO', detalhes: { erro: err.message } }
    await gravarUltimaHonda()
    throw err
  } finally {
    _honda.executando = false
  }
}

// Só o passo da Campanha (botão "Atualizar números" do BI Campanha). Usa a mesma trava da
// sincronização completa — nunca roda junto com ela.
export async function executarSincronizacaoCampanha(ano = new Date().getFullYear()) {
  if (!getSupabaseAdmin()) throw new Error('SUPABASE_URL/SUPABASE_SERVICE_KEY não configurados no backend.')
  if (emExecucao) throw new Error('Já existe uma sincronização em andamento.')
  emExecucao = true
  try {
    return await sincronizarCampanhaDiario(getSupabaseAdmin(), ano)
  } finally {
    emExecucao = false
  }
}

export async function getCachePlanilha(chave) {
  const supabaseAdmin = getSupabaseAdmin()
  if (!supabaseAdmin) return null
  const { data } = await supabaseAdmin.from('kpi_cache_planilhas').select('dados').eq('chave', chave).maybeSingle()
  return data?.dados ?? null
}

export async function getCacheExtrator(fonte, ano, empresa) {
  const supabaseAdmin = getSupabaseAdmin()
  if (!supabaseAdmin) return null
  const { data } = await supabaseAdmin
    .from('kpi_cache_extrator')
    .select('dados')
    .eq('fonte', fonte)
    .eq('ano', ano)
    .eq('empresa', empresa)
    .maybeSingle()
  return data?.dados ?? null
}

export async function getStatusSincronizacao() {
  const supabaseAdmin = getSupabaseAdmin()
  if (!supabaseAdmin) return { configurado: false }
  const { data: ultimaExecucao } = await supabaseAdmin
    .from('kpi_sync_execucoes')
    .select('*')
    .order('iniciado_em', { ascending: false })
    .limit(1)
    .maybeSingle()
  return { configurado: true, ultimaExecucao: ultimaExecucao || null }
}
