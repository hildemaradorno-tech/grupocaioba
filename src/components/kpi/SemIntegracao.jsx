import React from 'react'
import { Unplug } from 'lucide-react'
import { getPeriodData } from '../../utils/kpiPeriods'

// Indicador sem integração (pedido do usuário, 23/12/2026): nenhum realizado em nenhum período do ano
// (meses, trimestres e ano). Usado nas Matrizes de KPIs (Bloco 2 e Bloco 3) para avisar que a linha ainda não
// traz resultados.
const PERIODOS = ['m01', 'm02', 'm03', 'm04', 'm05', 'm06', 'm07', 'm08', 'm09', 'm10', 'm11', 'm12', 'q1', 'q2', 'q3', 'q4', 'fy']

export function semIntegracao(row) {
  if (!row) return false
  return PERIODOS.every(p => {
    let d = null
    try { d = getPeriodData(row, p) } catch { d = null }
    const v = d?.realizado
    return v === null || v === undefined || v === ''
  })
}

// Indicadores sem integração por último (pedido do usuário, 23/12/2026), mantendo a ordem dos demais.
export function semIntegracaoPorUltimo(rows) {
  const lista = rows || []
  return [...lista.filter(r => !semIntegracao(r)), ...lista.filter(r => semIntegracao(r))]
}

export default function SeloSemIntegracao() {
  return (
    <span title="Este indicador ainda não traz resultados: está sem integração com a fonte de dados."
      className="inline-flex items-center gap-1 ml-2 align-middle px-1.5 py-0.5 rounded border border-red-300 bg-red-50 text-red-700 text-[10px] font-semibold whitespace-nowrap">
      <Unplug className="h-3 w-3" /> Sem integração
    </span>
  )
}
