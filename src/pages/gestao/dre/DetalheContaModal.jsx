import React, { useEffect, useMemo, useState } from 'react'
import { X, Loader2, FileSearch, Search } from 'lucide-react'
import { apiService } from '../../../services/api'

// Detalhe da conta (página "Detalhe da conta" do Power BI): lançamentos do Livro Razão da conta analítica no período,
// lidos na hora dos arquivos do SharePoint (só leitura). Com centro escolhido, mostra só os lançamentos dele.
const fmtR = (v) => (v < 0 ? '-' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtData = (d) => d ? d.split('-').reverse().join('/') : ''
const fmtP = (v) => v == null || !Number.isFinite(v) ? '' : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'

export default function DetalheContaModal({ conta, empresaIds, de, ate, centroVisualId, centroDoLancamento, nomeEmpresa, rotuloCentro, centrosPermitidos = null, onClose }) {
  const [lancs, setLancs] = useState(null)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState('')
  // centroVisualId: um id, '__sem' ou uma lista deles (seletor de vários centros da DRE 2.0).
  const centrosSel = Array.isArray(centroVisualId) ? centroVisualId : (centroVisualId ? [centroVisualId] : [])

  // Botões mês a mês do período; abre no mês anterior ao atual (ou no último mês do período, se ele não estiver dentro).
  const meses = useMemo(() => {
    const out = []
    let [a, m] = de.split('-').map(Number)
    const [aF, mF] = ate.split('-').map(Number)
    while (a < aF || (a === aF && m <= mF)) { out.push(`${a}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; a++ } }
    return out
  }, [de, ate])
  const [mesSel, setMesSel] = useState(() => {
    const h = new Date(); h.setDate(1); h.setMonth(h.getMonth() - 1)
    const ant = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}`
    return ant >= de && ant <= ate ? ant : ate
  })

  useEffect(() => {
    let vivo = true
    setLancs(null); setErro(null)
    apiService.getCtbLancamentosConta({ empresaIds, de: mesSel + '-01', ate: mesSel + '-01', conta: String(conta.codigo).replace(/\D/g, '') })
      .then(r => { if (vivo) setLancs(r) }).catch(err => { if (vivo) setErro(err.message || String(err)) })
    return () => { vivo = false }
  }, [mesSel]) // eslint-disable-line react-hooks/exhaustive-deps

  const visiveis = useMemo(() => {
    if (!lancs) return []
    const t = busca.trim().toLowerCase()
    return lancs.filter(l =>
      (!centrosPermitidos || centrosPermitidos.has(centroDoLancamento(l))) &&
      (!centrosSel.length || centrosSel.some(c => centroDoLancamento(l) === (c === '__sem' ? null : c))) &&
      (!t || `${l.historico} ${l.documento} ${l.lancamento}`.toLowerCase().includes(t)))
  }, [lancs, busca, centrosSel.join(','), centroDoLancamento, centrosPermitidos]) // eslint-disable-line react-hooks/exhaustive-deps
  const total = visiveis.reduce((s, l) => s + l.saldo, 0)

  return (
    <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-white rounded-xl border border-slate-200 w-[1200px] max-w-[96vw] max-h-[90vh] shadow-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-sky-100 rounded-lg"><FileSearch className="h-5 w-5 text-sky-600" /></div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Detalhe da conta — {conta.codigo} - {conta.descricao}</h2>
              <p className="text-[11px] text-slate-500">Lançamentos do Livro Razão de {mesSel.split('-').reverse().join('/')}{centrosSel.length ? ` · ${centrosSel.map(rotuloCentro).join(', ')}` : ''}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>
        <div className="px-4 pt-3 flex flex-wrap gap-1">
          {meses.map(m => {
            const [a, mm] = m.split('-')
            const rot = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'][Number(mm) - 1] + (meses[0].slice(0, 4) !== meses[meses.length - 1].slice(0, 4) ? `/${a.slice(2)}` : '')
            return (
              <button key={m} onClick={() => setMesSel(m)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border ${m === mesSel ? 'bg-blue-700 text-white border-blue-700' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}>
                {rot}
              </button>
            )
          })}
        </div>
        <div className="p-4 flex items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar no histórico, documento ou lançamento"
              className="w-full text-xs p-2 pl-8 border border-slate-200 rounded-md" />
          </div>
          {lancs && <span className="ml-auto text-xs text-slate-600"><strong>{visiveis.length}</strong> lançamento(s) · total <strong className={total < 0 ? 'text-red-600' : ''}>{fmtR(total)}</strong></span>}
        </div>
        <div className="flex-1 overflow-auto px-4 pb-4">
          {erro ? <p className="text-xs text-red-600">{erro}</p>
            : !lancs ? <p className="text-xs text-slate-500 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Lendo os arquivos do Livro Razão...</p>
            : (
              <table className="w-full text-[11px] border-collapse">
                <thead className="sticky top-0">
                  <tr className="bg-black text-white">
                    {['Data', 'Empresa', 'Centro', 'Lote', 'Lançamento', 'Histórico', 'Valor', 'AV (%)'].map(h => <th key={h} className={`px-2 py-1.5 font-semibold ${['Valor', 'AV (%)'].includes(h) ? 'text-right' : 'text-left'}`}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {visiveis.map((l, i) => (
                    <tr key={i} className="border-b border-slate-100 hover:bg-blue-50/50">
                      <td className="px-2 py-1 whitespace-nowrap">{fmtData(l.data)}</td>
                      <td className="px-2 py-1 whitespace-nowrap">{nomeEmpresa(l.empresa_id)}</td>
                      <td className="px-2 py-1 whitespace-nowrap">{centroDoLancamento(l) ? rotuloCentro(centroDoLancamento(l)) : <span className="text-slate-400">{l.centro || '—'}</span>}</td>
                      <td className="px-2 py-1 whitespace-nowrap font-mono">{l.lote}</td>
                      <td className="px-2 py-1 whitespace-nowrap font-mono">{l.lancamento}</td>
                      <td className="px-2 py-1 min-w-[320px]">{l.historico}</td>
                      <td className={`px-2 py-1 text-right whitespace-nowrap ${l.saldo < 0 ? 'text-red-600' : ''}`}>{fmtR(l.saldo)}</td>
                      <td className="px-2 py-1 text-right whitespace-nowrap text-slate-600">{fmtP(total ? l.saldo / total : null)}</td>
                    </tr>
                  ))}
                  {!visiveis.length && <tr><td colSpan={8} className="p-4 text-center text-slate-400">Nenhum lançamento.</td></tr>}
                </tbody>
              </table>
            )}
        </div>
      </div>
    </div>
  )
}
