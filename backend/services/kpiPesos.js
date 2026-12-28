/**
 * Pesos dos indicadores da Matriz de KPIs (DAF e Honda).
 *
 * Desde 26/12/2026 (pedido do usuário): peso MÊS A MÊS por ano (kpi_pesos_mes), cadastrado na engrenagem ao lado de
 * "Peso"; na tabela o Peso é só leitura e aparece dentro de cada mês (Meta | Real. | % Ating. | Peso | Contrib.).
 * Os pesos antigos (kpi_pesos, sem ano/mês) foram copiados para jan–dez de 2026 — ver migration kpi_pesos_mes.sql.
 */
import { getSupabaseAdmin } from './supabaseAdmin.js'

const mk = (m) => `m${String(m).padStart(2, '0')}`

// { 'tituloGerente|kpiId': { m01: peso, …, m12: peso } } do ano (peso em fração 0-1; mês sem cadastro = ausente).
export async function getPesos(bloco, ano = new Date().getFullYear()) {
  const supabaseAdmin = getSupabaseAdmin()
  if (!supabaseAdmin) return {}
  const map = {}
  for (let de = 0; ; de += 1000) {
    const { data, error } = await supabaseAdmin
      .from('kpi_pesos_mes')
      .select('titulo_gerente, kpi_id, mes, peso')
      .eq('bloco', bloco).eq('ano', Number(ano))
      .range(de, de + 999)
    if (error) throw error
    for (const row of data || []) {
      const k = `${row.titulo_gerente}|${row.kpi_id}`
      ;(map[k] ??= {})[mk(row.mes)] = Number(row.peso)
    }
    if (!data || data.length < 1000) break
  }
  return map
}

// Grava os pesos de um ano (a grade da engrenagem). linhas: [{ tituloGerente, kpiId, mes, peso }] — peso null/'' apaga.
export async function setPesosMes(bloco, ano, linhas, usuario = null) {
  const supabaseAdmin = getSupabaseAdmin()
  if (!supabaseAdmin) throw new Error('SUPABASE_URL/SUPABASE_SERVICE_KEY não configurados no backend.')
  const agora = new Date().toISOString()
  const gravar = [], apagar = []
  for (const l of linhas || []) {
    const mes = Number(l.mes)
    if (!l.tituloGerente || l.kpiId == null || !(mes >= 1 && mes <= 12)) continue
    const base = { bloco, titulo_gerente: l.tituloGerente, kpi_id: Number(l.kpiId), ano: Number(ano), mes }
    if (l.peso === null || l.peso === '' || l.peso === undefined) apagar.push(base)
    else {
      const peso = Number(l.peso)
      if (!(peso >= 0 && peso <= 1)) throw Object.assign(new Error(`Peso inválido (${l.peso}).`), { status: 400 })
      gravar.push({ ...base, peso, atualizado_em: agora, atualizado_por: usuario })
    }
  }
  for (let i = 0; i < gravar.length; i += 500) {
    const { error } = await supabaseAdmin.from('kpi_pesos_mes').upsert(gravar.slice(i, i + 500), { onConflict: 'bloco,titulo_gerente,kpi_id,ano,mes' })
    if (error) throw error
  }
  for (const a of apagar) {
    const { error } = await supabaseAdmin.from('kpi_pesos_mes').delete()
      .eq('bloco', a.bloco).eq('titulo_gerente', a.titulo_gerente).eq('kpi_id', a.kpi_id).eq('ano', a.ano).eq('mes', a.mes)
    if (error) throw error
  }
  return { gravados: gravar.length, apagados: apagar.length }
}

// Peso "de referência" (um número só) para quem ainda usa pesoObj (Campanha Pós-Venda): o do mês atual do ano, ou o
// do último mês cadastrado.
export function pesoReferencia(pesosMes, ano = new Date().getFullYear()) {
  if (!pesosMes) return null
  const hoje = new Date()
  const ate = Number(ano) === hoje.getFullYear() ? hoje.getMonth() + 1 : 12
  for (let m = ate; m >= 1; m--) if (pesosMes[mk(m)] != null) return pesosMes[mk(m)]
  for (let m = ate + 1; m <= 12; m++) if (pesosMes[mk(m)] != null) return pesosMes[mk(m)]
  return null
}

// Põe nos indicadores: pesos = { m01…m12 } (a tela tira o peso de cada período) e pesoObj = peso de referência.
export function aplicarPesos(quadros, pesos, ano) {
  return quadros.map(quadro => ({
    ...quadro,
    kpis: quadro.kpis.map(kpi => {
      const key = `${quadro.tituloGerente}|${kpi.id}`
      if (!(key in pesos)) return { ...kpi, pesos: {} }
      return { ...kpi, pesos: pesos[key], pesoObj: pesoReferencia(pesos[key], ano) }
    }),
  }))
}
