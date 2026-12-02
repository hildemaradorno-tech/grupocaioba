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

  return (
    <div className="bg-slate-300/60 rounded-xl border border-slate-300 shadow-sm overflow-hidden">
      <div className="bg-slate-600 text-white text-center text-lg font-extrabold tracking-tight py-1.5 uppercase">{titulo}</div>
      <div className="overflow-auto max-h-[calc(100vh-330px)] bg-white">
        <table className="border-collapse text-[11px] w-max min-w-full">
          <thead className="sticky top-0 z-20">
            <tr className="bg-black text-white">
              <th className="sticky left-0 z-30 bg-black px-3 py-1 text-center font-semibold border-r border-slate-700 min-w-[300px]">Ano</th>
              {anos.map(a => <th key={a.ano} colSpan={a.n * porMedida} className="px-2 py-1 text-left font-semibold">{a.ano}</th>)}
              <th colSpan={porMedida} className="px-2 py-1 text-left font-semibold border-l border-slate-700">Total</th>
            </tr>
            <tr className="bg-black text-white">
              <th className="sticky left-0 z-30 bg-black px-3 py-1 text-center font-semibold border-r border-slate-700">MesAbre</th>
              {colunasMes.map(k => (
                <th key={k} colSpan={porMedida} className={`px-2 py-1 text-left font-semibold ${k === 'TOTAL' ? 'border-l border-slate-700' : ''}`}>
                  {k === 'TOTAL' ? '' : MESES[Number(k.slice(5, 7)) - 1]}
                </th>
              ))}
            </tr>
            <tr className="bg-black text-white border-b-2 border-blue-500">
              <th className="sticky left-0 z-30 bg-black px-3 py-1 text-center font-semibold border-r border-slate-700">Conta Gerencial</th>
              {colunasMes.map(k => medidas.map(t => (
                <React.Fragment key={k + t}>
                  <th className={`px-2 py-1 text-left font-semibold whitespace-nowrap min-w-[110px] ${k === 'TOTAL' && t === medidas[0] ? 'border-l border-slate-700' : ''}`}>{NOME_MEDIDA[t]}</th>
                  <th className="px-2 py-1 text-left font-semibold whitespace-nowrap">{analise === 'AH' ? 'AH (%)' : 'AV (%)'}</th>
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
              return (
                <tr key={no.key} className={`border-b border-slate-200 ${nivelDre ? '' : 'bg-white'} hover:bg-blue-50/60`}>
                  <td className={`sticky left-0 z-10 px-2 py-1 whitespace-nowrap border-r border-slate-700 ${nivelDre ? 'bg-black text-white' : 'bg-slate-900 text-slate-100'}`}
                    style={{ paddingLeft: 8 + no.nivel * 16 }}>
                    <span className="inline-flex items-center gap-1.5">
                      {temFilhos ? (
                        <button type="button" onClick={() => alternar(no.key)} className="w-3.5 h-3.5 inline-flex items-center justify-center border border-slate-400 text-slate-300 hover:text-white">
                          {aberto ? <Minus className="h-2.5 w-2.5" /> : <Plus className="h-2.5 w-2.5" />}
                        </button>
                      ) : <span className="w-3.5" />}
                      <span className={nivelDre && no.dre.tipo !== 'A' ? 'font-bold' : nivelDre ? 'font-medium' : 'font-normal'}>{no.rotulo}</span>
                      {no.tipo === 'anal' && onDetalhe && medidas.includes('R') && (
                        <button type="button" onClick={() => onDetalhe(no)} title="Detalhe da conta (lançamentos do Razão)"
                          className="ml-1 text-sky-300 hover:text-white"><FileSearch className="h-3 w-3" /></button>
                      )}
                    </span>
                  </td>
                  {colunasMes.map(k => medidas.map(t => {
                    const v = no.v[t]?.[k]
                    const pct = ehPct(no)
                    return (
                      <React.Fragment key={k + t}>
                        <td className={`px-2 py-1 text-right whitespace-nowrap ${k === 'TOTAL' && t === medidas[0] ? 'border-l border-slate-300 font-semibold' : ''} ${!pct && v < 0 ? 'text-slate-800' : 'text-slate-800'}`}>
                          {pct ? fmtP(v) : (v ? fmtR(v) : '')}
                        </td>
                        <td className="px-2 py-1 text-right whitespace-nowrap text-slate-700">{pct ? '' : celulaPct(no, pai, t, k)}</td>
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
