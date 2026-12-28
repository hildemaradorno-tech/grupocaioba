/**
 * Metas digitadas manualmente na Matriz de KPIs (ex.: Eficácia da Oficina, Produtividade da
 * Oficina — indicadores sem fonte automática de meta), gravadas no Supabase mês a mês pra
 * não se perderem — ver migration kpi_metas_manuais.sql. Mesmo padrão de kpiPesos.js.
 */
import { getSupabaseAdmin } from './supabaseAdmin.js'
import { periodosComSel } from './kpiMesesSel.js' // 'Total selecionado' (27/12/2026)
import { semanasDoAno } from './kpiSemanas.js'

const QUARTERS = { q1: ['m01', 'm02', 'm03'], q2: ['m04', 'm05', 'm06'], q3: ['m07', 'm08', 'm09'], q4: ['m10', 'm11', 'm12'] }

// { 'tituloGerente|kpiId': { m01: valor, ..., m12: valor } }
export async function getMetasManuais(bloco, ano) {
  const supabaseAdmin = getSupabaseAdmin()
  if (!supabaseAdmin) return {}
  const { data } = await supabaseAdmin
    .from('kpi_metas_manuais')
    .select('titulo_gerente, kpi_id, mes, valor')
    .eq('bloco', bloco).eq('ano', ano)
  const map = {}
  for (const row of data || []) {
    const key = `${row.titulo_gerente}|${row.kpi_id}`
    if (!map[key]) map[key] = {}
    map[key][`m${String(row.mes).padStart(2, '0')}`] = Number(row.valor)
  }
  return map
}

export async function setMetaManual(bloco, tituloGerente, kpiId, ano, mes, valor) {
  const supabaseAdmin = getSupabaseAdmin()
  if (!supabaseAdmin) throw new Error('SUPABASE_URL/SUPABASE_SERVICE_KEY não configurados no backend.')
  const { error } = await supabaseAdmin
    .from('kpi_metas_manuais')
    .upsert(
      { bloco, titulo_gerente: tituloGerente, kpi_id: kpiId, ano, mes, valor, atualizado_em: new Date().toISOString() },
      { onConflict: 'bloco,titulo_gerente,kpi_id,ano,mes' }
    )
  if (error) throw error
}

// Injeta a meta digitada no mês certo. Trimestre/Ano = média simples dos meses preenchidos
// (não dá pra ratear um alvo de % como se fosse um valor em R$). Semanas não recebem meta
// manual — ficam como estavam (sem meta), já que a entrada é só mês a mês.
// ano (opcional): a meta do mês também vale para cada SEMANA daquele mês (indicadores em %, ex.:
// Eficácia e Produtividade da Oficina) — senão a visão semanal e a Campanha ficavam sem meta.
export function aplicarMetasManuais(quadros, metas, ano = null) {
  const semanasPorMes = {}
  if (ano) for (const [sk, s] of Object.entries(semanasDoAno(Number(ano)))) (semanasPorMes['m' + String(s.mes).padStart(2, '0')] ??= []).push(sk)
  return quadros.map(quadro => ({
    ...quadro,
    kpis: quadro.kpis.map(kpi => {
      const key = `${quadro.tituloGerente}|${kpi.id}`
      const meses = metas[key]
      if (!meses) return kpi
      const out = { ...kpi }
      // Média (não soma): vale pros % e também pras quantidades do SETOR GARANTIA, que são a foto do
      // dia — o trimestre/ano mostra o mesmo número do mês atual, não a soma dos meses.
      const agregar = (vals) => vals.reduce((s, v) => s + v, 0) / vals.length
      for (const mk of Object.keys(meses)) {
        out[mk] = { ...(out[mk] ?? { meta: null, realizado: null }), meta: meses[mk] }
        for (const sk of semanasPorMes[mk] || []) out[sk] = { ...(out[sk] ?? { meta: null, realizado: null }), meta: meses[mk] }
      }
      for (const [qk, ms] of Object.entries(periodosComSel(QUARTERS))) {
        const vals = ms.map(m => meses[m]).filter(v => v != null)
        if (vals.length) out[qk] = { ...(out[qk] ?? { meta: null, realizado: null }), meta: agregar(vals) }
      }
      const anoVals = Object.values(meses)
      if (anoVals.length) out.fy = { ...(out.fy ?? { meta: null, realizado: null }), meta: agregar(anoVals) }
      return out
    }),
  }))
}
