import React, { createContext, useContext, useState } from 'react'

const KpiYearContext = createContext(null)

const currentYear = new Date().getFullYear()
export const KPI_YEARS = Array.from({ length: 5 }, (_, i) => currentYear - 1 + i)

export function KpiYearProvider({ children }) {
  // Sempre começa no ano atual (23/12/2026, pedido do usuário) — antes ficava gravado no navegador e a Matriz abria
  // num ano escolhido antes (ex.: 2027, sem dados). As Matrizes também voltam ao ano atual a cada entrada.
  const [year, setYear] = useState(currentYear)

  // Matriz de KPIs: o período em andamento vale até ONTEM; marcado "Considerar o dia atual", até agora.
  // Sempre começa desmarcado (não fica gravado).
  const [incluirHoje, setIncluirHoje] = useState(false)

  // Matriz de KPIs › seletor de empresas DAF (23/11/2026): nomes das casas marcadas ('CAMPO GRANDE', …);
  // lista vazia = Todas. Não fica gravado (abre sempre em Todas).
  const [empresasDaf, setEmpresasDaf] = useState([])

  return (
    <KpiYearContext.Provider value={{ year, setYear, incluirHoje, setIncluirHoje, empresasDaf, setEmpresasDaf }}>
      {children}
    </KpiYearContext.Provider>
  )
}

export function useKpiYear() {
  const ctx = useContext(KpiYearContext)
  if (!ctx) throw new Error('useKpiYear must be used inside KpiYearProvider')
  return ctx
}
