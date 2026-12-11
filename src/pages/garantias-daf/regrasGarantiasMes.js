// Regras do Sistema de Garantias DAF por mês (gar_regras_mes), cadastradas ano a ano na engrenagem.
// Cada O.S./título usa a regra do MÊS EM QUE A CONTAGEM COMEÇA:
//   dias_oficina   → criação da OS            dias_digitacao → fechamento da OS
//   dias_solucao   → digitação (criado_em)    dias_recusa    → Data Final Avaliação (sem ela, Data SG)
//   dias_faturar   → dia em que virou FA (aprovação)
//   dias_nf_envio  → emissão da NF          dias_encerrar_mecanico → encerramento pelo mecânico (ROF036)
// Mês sem valor (ex.: ano novo ainda não gravado) = o do último mês gravado antes dele; antes do primeiro mês gravado,
// a regra antiga (gar_configuracoes). O backend (kpiGarantias.js) segue a mesma regra.
import { apiService } from '../../services/api'

// Data ('aaaa-mm-dd', timestamp ISO ou Date) → 'aaaa-mm' no horário local
export function anoMesDe(data) {
  if (!data) return null
  if (data instanceof Date) return isNaN(data) ? null : `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`
  const s = String(data)
  if (s.length > 10 && s.includes('T')) return anoMesDe(new Date(s)) // timestamp: mês local (UTC pode cair no mês seguinte)
  return /^\d{4}-\d{2}/.test(s) ? s.slice(0, 7) : null
}

// Lista do banco → { 'aaaa-mm': linha }
export const indexarRegrasMes = (lista) =>
  Object.fromEntries((lista || []).map(r => [`${r.ano}-${String(r.mes).padStart(2, '0')}`, r]))

// Todas as regras mensais (tabela pequena: no máximo 12 linhas por ano). Erro → sem regras mensais.
export async function carregarRegrasMes() {
  try { return indexarRegrasMes(await apiService.getRegrasGarantiasMes()) } catch { return {} }
}

// Linha que vale para o mês 'aaaa-mm': a dele ou a do último mês gravado antes, desde que tenha o que se procura
function linhaVigente(meses, ym, tem) {
  if (!ym || !meses) return null
  let chave = null
  for (const k of Object.keys(meses)) if (k <= ym && (!chave || k > chave) && tem(meses[k])) chave = k
  return chave ? meses[chave] : null
}
const temSolucao = (r) => r.dias_solucao != null || r.dias_solucao_por_tipo != null

// Valor da regra no mês da data (sem data = regra antiga/geral)
export function regraDoMes(meses, campo, data, geral) {
  const v = linhaVigente(meses, anoMesDe(data), r => r[campo] != null)?.[campo]
  return v != null ? Number(v) : geral
}

// Prazo de solução no mês: o do tipo → Solução do mês → tipo na regra antiga → regra antiga
export function prazoSolucaoDoMes(meses, sigla, data, porTipoGeral, solucaoGeral) {
  const s = String(sigla || '').trim()
  const m = linhaVigente(meses, anoMesDe(data), temSolucao)
  const v = m?.dias_solucao_por_tipo?.[s] ?? m?.dias_solucao ?? porTipoGeral?.[s] ?? solucaoGeral
  return Number(v)
}

// Todos os prazos que valem no mês 'aaaa-mm' (tabela da engrenagem e manual). cfg = gar_configuracoes
export function prazosDoMes(meses, ym, cfg) {
  const out = {}
  for (const campo of ['dias_oficina', 'dias_encerrar_mecanico', 'dias_digitacao', 'dias_solucao', 'dias_recusa', 'dias_faturar', 'dias_nf_envio']) {
    out[campo] = linhaVigente(meses, ym, r => r[campo] != null)?.[campo] ?? cfg?.[campo] ?? null
  }
  const s = linhaVigente(meses, ym, temSolucao)
  out.dias_solucao_por_tipo = s?.dias_solucao != null ? (s.dias_solucao_por_tipo || {})
    : { ...(cfg?.dias_solucao_por_tipo || {}), ...(s?.dias_solucao_por_tipo || {}) }
  return out
}

// Texto dos cards: "14 dias" quando todos têm o mesmo prazo; "10 a 14 dias" quando variam
export function textoFaixaDias(valores, padrao) {
  const u = [...new Set((valores || []).filter(v => Number.isFinite(v)))].sort((a, b) => a - b)
  if (u.length === 0) return `${padrao} dia${padrao === 1 ? '' : 's'}`
  if (u.length === 1) return `${u[0]} dia${u[0] === 1 ? '' : 's'}`
  return `${u[0]} a ${u[u.length - 1]} dias`
}
