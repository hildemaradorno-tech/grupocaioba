import React, { useMemo, useState } from 'react'
import { Plus, Minus, FileSearch } from 'lucide-react'
import { av, ah } from './motorDre'

// Matriz da DRE no formato do Power BI: Ano › Mês › (medidas) por coluna; Conta Gerencial › (Centro) › Conta Sintética ›
// Conta Analítica por linha, com +/− para abrir. Clique numa conta analítica abre o Detalhe da conta (lançamentos).
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const fmtR = (v) => v == null ? '' : (v < 0 ? '-' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtP = (v) => v == null || !Number.isFinite(v) ? '' : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
const NOME_MEDIDA = { R: 'Realizado', O: 'Orçado' }

export default function MatrizDre({ titulo, matriz, medidas, analise, onDetalhe }) {
  const [abertos, setAbertos] = useState(() => new Set())
  const alternar = (k) => setAbertos(s => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n })
  const colunasMes = [...matriz.meses, 'TOTAL']
  const anos = useMemo(() => {
    const g = []
    for (const m of matriz.meses) { const a = m.slice(0, 4); const u = g[g.length - 1]; if (u && u.ano === a) u.n++; else g.push({ ano: a, n: 1 }) }
    return g
  }, [matriz.meses])
  const porMedida = medidas.length * 2

  // linhas visíveis (pré-ordem, respeitando o que está aberto)
  const visiveis = []
  const visitar = (no, pai) => {
    visiveis.push({ no, pai })
    if (abertos.has(no.key)) no.filhos.forEach(f => visitar(f, no))
  }
  matriz.linhas.forEach(n => visitar(n, null))

  const celulaPct = (no, pai, t, k) => {
    const p = analise === 'AH' ? ah(no, t, k) : av(no, pai, t, k)
    return fmtP(p)
  }
  const ehPct = (no) => no.tipo === 'dre' && no.dre.tipo === 'PCT'

  // Visual leve e compacto (02/12/2026): fonte 10px, linhas baixas, cabeçalho cinza-escuro, coluna das contas clara.
  return (
    <div className="rounded-lg border border-slate-200 shadow-sm overflow-hidden">
      <div className="bg-slate-600 text-white text-center text-[12px] font-bold tracking-wide py-1 uppercase">{titulo}</div>
      <div className="overflow-auto max-h-[calc(100vh-300px)] bg-white">
        <table className="border-collapse text-[10px] w-max min-w-full">
          <thead className="sticky top-0 z-20">
            <tr className="bg-slate-700 text-white">
              <th className="sticky left-0 z-30 bg-slate-700 px-2 py-0.5 text-center font-semibold border-r border-slate-500 min-w-[250px]">Ano</th>
              {anos.map(a => <th key={a.ano} colSpan={a.n * porMedida} className="px-1.5 py-0.5 text-left font-semibold">{a.ano}</th>)}
              <th colSpan={porMedida} className="px-1.5 py-0.5 text-left font-semibold border-l border-slate-500">Total</th>
            </tr>
            <tr className="bg-slate-700 text-white">
              <th className="sticky left-0 z-30 bg-slate-700 px-2 py-0.5 text-center font-semibold border-r border-slate-500">Mês</th>
              {colunasMes.map(k => (
                <th key={k} colSpan={porMedida} className={`px-1.5 py-0.5 text-left font-semibold ${k === 'TOTAL' ? 'border-l border-slate-500' : ''}`}>
                  {k === 'TOTAL' ? '' : MESES[Number(k.slice(5, 7)) - 1]}
                </th>
              ))}
            </tr>
            <tr className="bg-slate-700 text-slate-100 border-b border-blue-400">
              <th className="sticky left-0 z-30 bg-slate-700 px-2 py-0.5 text-center font-semibold border-r border-slate-500">Conta Gerencial</th>
              {colunasMes.map(k => medidas.map(t => (
                <React.Fragment key={k + t}>
                  <th className={`px-1.5 py-0.5 text-left font-medium whitespace-nowrap min-w-[88px] ${k === 'TOTAL' && t === medidas[0] ? 'border-l border-slate-500' : ''}`}>{NOME_MEDIDA[t]}</th>
                  <th className="px-1.5 py-0.5 text-left font-medium whitespace-nowrap">{analise === 'AH' ? 'AH (%)' : 'AV (%)'}</th>
                </React.Fragment>
              )))}
            </tr>
          </thead>
          <tbody>
            {visiveis.map(({ no, pai }) => {
              const separador = no.tipo === 'dre' && no.dre.tipo === 'NA'
              if (separador) return null
              const temFilhos = no.filhos.length > 0
              const aberto = abertos.has(no.key)
              const nivelDre = no.tipo === 'dre'
              const destaque = nivelDre && no.dre.tipo !== 'A' // ST / PCT
              return (
                <tr key={no.key} className={`border-b border-slate-100 ${destaque ? 'bg-slate-50' : 'bg-white'} hover:bg-blue-50/60`}>
                  <td className={`sticky left-0 z-10 px-2 py-0.5 whitespace-nowrap border-r border-slate-200 ${destaque ? 'bg-slate-100 text-slate-900' : nivelDre ? 'bg-white text-slate-800' : 'bg-white text-slate-600'}`}
                    style={{ paddingLeft: 8 + no.nivel * 14 }}>
                    <span className="inline-flex items-center gap-1.5">
                      {temFilhos ? (
                        <button type="button" onClick={() => alternar(no.key)} className="w-3 h-3 inline-flex items-center justify-center border border-slate-300 rounded-sm text-slate-500 hover:text-slate-900 hover:border-slate-500">
                          {aberto ? <Minus className="h-2 w-2" /> : <Plus className="h-2 w-2" />}
                        </button>
                      ) : <span className="w-3" />}
                      <span className={destaque ? 'font-bold' : nivelDre ? 'font-semibold' : 'font-normal'}>{no.rotulo}</span>
                      {no.tipo === 'anal' && onDetalhe && medidas.includes('R') && (
                        <button type="button" onClick={() => onDetalhe(no)} title="Detalhe da conta (lançamentos do Razão)"
                          className="ml-1 text-sky-500 hover:text-sky-700"><FileSearch className="h-3 w-3" /></button>
                      )}
                    </span>
                  </td>
                  {colunasMes.map(k => medidas.map(t => {
                    const v = no.v[t]?.[k]
                    const pct = ehPct(no)
                    return (
                      <React.Fragment key={k + t}>
                        <td className={`px-1.5 py-0.5 text-right whitespace-nowrap text-slate-800 ${k === 'TOTAL' && t === medidas[0] ? 'border-l border-slate-200 font-semibold' : ''} ${destaque ? 'font-semibold' : ''}`}>
                          {pct ? fmtP(v) : (v ? fmtR(v) : '')}
                        </td>
                        <td className="px-1.5 py-0.5 text-right whitespace-nowrap text-slate-500">{pct ? '' : celulaPct(no, pai, t, k)}</td>
                      </React.Fragment>
                    )
                  }))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
