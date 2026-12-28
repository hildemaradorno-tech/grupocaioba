import React, { useMemo, useState } from 'react'
import { Plus, Minus, FileSearch, Calculator, X } from 'lucide-react'
import { av, ah } from './motorDre'

// Matriz da DRE no formato do Power BI: Ano › Mês › (medidas) por coluna; Conta Gerencial › (Centro) › Conta Sintética ›
// Conta Analítica por linha, com +/− para abrir. Clique numa conta analítica abre o Detalhe da conta (lançamentos).
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const fmtR = (v) => v == null ? '' : (v < 0 ? '-' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtP = (v) => v == null || !Number.isFinite(v) ? '' : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
const NOME_MEDIDA = { R: 'Realizado', O: 'Orçado' }

// Calculadora da linha % ABSORÇÃO DO PÓS-VENDAS: mostra de onde vêm os números (por centro de Pós-Venda e despesas).
function MemoriaAbsorcao({ no, medidas, meses, rotuloCentro, onClose }) {
  const [k, setK] = useState('TOTAL')
  const m = no.memoria
  const rot = (c) => c === '__sem' ? '(Sem centro de resultado)' : (rotuloCentro ? rotuloCentro(c) : c)
  const ordenar = (mapa) => Object.keys(mapa).sort((a, b) => rot(a).localeCompare(rot(b), 'pt-BR'))
  const centrosBruto = ordenar(m.brutoCentro), centrosDesp = ordenar(m.despCentro)
  const rotK = (x) => x === 'TOTAL' ? 'Total do período' : `${MESES[Number(x.slice(5, 7)) - 1]}/${x.slice(0, 4)}`
  const TD = 'px-3 py-1.5 text-right whitespace-nowrap'
  return (
    <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-xl border border-slate-200 w-[640px] max-w-[96vw] max-h-[90vh] shadow-2xl overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 rounded-lg"><Calculator className="h-5 w-5 text-amber-600" /></div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Memória de cálculo — % Absorção do Pós-Vendas</h2>
              <p className="text-[11px] text-slate-500">Quanto o pós-venda cobre das despesas gerais: Resultado Bruto do Pós-Venda ÷ ( - ) Despesas da loja</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-4 space-y-3 overflow-auto">
          <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
            Período
            <select value={k} onChange={e => setK(e.target.value)} className="text-xs px-2 py-1 rounded-md border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
              <option value="TOTAL">Total do período</option>
              {meses.map(x => <option key={x} value={x}>{rotK(x)}</option>)}
            </select>
          </label>
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="bg-slate-700 text-white">
                <th className="px-3 py-1.5 text-left font-semibold">Item</th>
                {medidas.map(t => <th key={t} className="px-3 py-1.5 text-right font-semibold">{NOME_MEDIDA[t]}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr className="bg-slate-50"><td colSpan={1 + medidas.length} className="px-3 py-1 font-bold text-slate-700">Resultado Bruto dos centros de Pós-Venda</td></tr>
              {centrosBruto.length === 0 && <tr><td colSpan={1 + medidas.length} className="px-3 py-1.5 text-slate-400">Nenhum valor de centro de Pós-Venda no período.</td></tr>}
              {centrosBruto.map(c => (
                <tr key={c} className="border-b border-slate-100">
                  <td className="px-3 py-1.5 pl-6 text-slate-700">{rot(c)}</td>
                  {medidas.map(t => <td key={t} className={TD}>{fmtR(m.brutoCentro[c][t]?.[k] || 0)}</td>)}
                </tr>
              ))}
              <tr className="border-b border-slate-200 font-semibold">
                <td className="px-3 py-1.5">(A) = Resultado Bruto do Pós-Venda</td>
                {medidas.map(t => <td key={t} className={TD}>{fmtR(m.brutoPV[t]?.[k] || 0)}</td>)}
              </tr>
              <tr className="bg-slate-50"><td colSpan={1 + medidas.length} className="px-3 py-1 font-bold text-slate-700">( - ) Despesas gerais da loja, por centro de resultado</td></tr>
              {centrosDesp.length === 0 && <tr><td colSpan={1 + medidas.length} className="px-3 py-1.5 text-slate-400">Nenhuma despesa no período.</td></tr>}
              {centrosDesp.map(c => (
                <tr key={c} className="border-b border-slate-100">
                  <td className="px-3 py-1.5 pl-6 text-slate-700">{rot(c)}</td>
                  {medidas.map(t => <td key={t} className={TD}>{fmtR(m.despCentro[c][t]?.[k] || 0)}</td>)}
                </tr>
              ))}
              <tr className="border-b border-slate-200 font-semibold">
                <td className="px-3 py-1.5">(B) = ( - ) Despesas gerais da loja</td>
                {medidas.map(t => <td key={t} className={TD}>{fmtR(m.despLoja[t]?.[k] || 0)}</td>)}
              </tr>
              <tr className="bg-amber-50 font-bold text-slate-900">
                <td className="px-3 py-1.5">% Absorção = A ÷ |B|</td>
                {medidas.map(t => <td key={t} className={TD}>{fmtP(no.v[t]?.[k])}</td>)}
              </tr>
            </tbody>
          </table>
          <p className="text-[10px] text-slate-500 leading-snug">
            Resultado Bruto = Receita Bruta − Deduções − Impostos − Custos (até a linha "( = ) RESULTADO BRUTO") dos centros Peças Balcão,
            Peças Oficina, MO Oficina, Funilaria e Pintura, Operação Ribas e Pós Vendas. Despesas = linha "( - ) Despesas" (grupo 10)
            de todos os centros da loja. Segue as empresas e os filtros escolhidos na tela.
          </p>
        </div>
      </div>
    </div>
  )
}

// Calculadora da linha ( = ) RESULTADO OPERACIONAL (EBITDA): EBIT + cada conta de depreciação/amortização.
function MemoriaEbitda({ no, medidas, meses, onClose }) {
  const [k, setK] = useState('TOTAL')
  const m = no.memoria
  const rotK = (x) => x === 'TOTAL' ? 'Total do período' : `${MESES[Number(x.slice(5, 7)) - 1]}/${x.slice(0, 4)}`
  const TD = 'px-3 py-1.5 text-right whitespace-nowrap'
  const somaDep = (t) => m.contas.reduce((s, c) => s + (c.v[t]?.[k] || 0), 0)
  return (
    <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-xl border border-slate-200 w-[680px] max-w-[96vw] max-h-[90vh] shadow-2xl overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 rounded-lg"><Calculator className="h-5 w-5 text-amber-600" /></div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Memória de cálculo — EBITDA</h2>
              <p className="text-[11px] text-slate-500">EBIT + depreciações e amortizações que estão dentro do EBIT</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-4 space-y-3 overflow-auto">
          <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
            Período
            <select value={k} onChange={e => setK(e.target.value)} className="text-xs px-2 py-1 rounded-md border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
              <option value="TOTAL">Total do período</option>
              {meses.map(x => <option key={x} value={x}>{rotK(x)}</option>)}
            </select>
          </label>
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="bg-slate-700 text-white">
                <th className="px-3 py-1.5 text-left font-semibold">Item</th>
                {medidas.map(t => <th key={t} className="px-3 py-1.5 text-right font-semibold">{NOME_MEDIDA[t]}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-200 font-semibold">
                <td className="px-3 py-1.5">(A) {m.rotuloEbit}</td>
                {medidas.map(t => <td key={t} className={TD}>{fmtR(m.ebit[t]?.[k] || 0)}</td>)}
              </tr>
              <tr className="bg-slate-50"><td colSpan={1 + medidas.length} className="px-3 py-1 font-bold text-slate-700">(+) Depreciações e amortizações somadas de volta</td></tr>
              {m.contas.length === 0 && <tr><td colSpan={1 + medidas.length} className="px-3 py-1.5 text-slate-400">Nenhuma conta de depreciação ou amortização no período.</td></tr>}
              {m.contas.map(c => (
                <tr key={c.key} className="border-b border-slate-100">
                  <td className="px-3 py-1.5 pl-6 text-slate-700">{c.rotulo.replace(/^\(\+\)\s*/, '')}</td>
                  {medidas.map(t => <td key={t} className={TD}>{fmtR(c.v[t]?.[k] || 0)}</td>)}
                </tr>
              ))}
              <tr className="border-b border-slate-200 font-semibold">
                <td className="px-3 py-1.5">(B) = Total de depreciações e amortizações</td>
                {medidas.map(t => <td key={t} className={TD}>{fmtR(somaDep(t))}</td>)}
              </tr>
              <tr className="bg-amber-50 font-bold text-slate-900">
                <td className="px-3 py-1.5">EBITDA = A + B</td>
                {medidas.map(t => <td key={t} className={TD}>{fmtR(no.v[t]?.[k] || 0)}</td>)}
              </tr>
            </tbody>
          </table>
          <p className="text-[10px] text-slate-500 leading-snug">
            Entram as contas com "Depreciação" ou "Amortização" na descrição que estão nos custos e despesas operacionais (dentro do EBIT).
            A amortização de ágio de investimentos fica fora, por estar abaixo do EBIT. Segue as empresas e os filtros escolhidos na tela.
          </p>
        </div>
      </div>
    </div>
  )
}

// Calculadora da linha ( = ) RESULTADO ANTES DO IR E CSLL (LAIR): EBIT + receitas/despesas financeiras e não operacionais.
function MemoriaLair({ no, medidas, meses, onClose }) {
  const [k, setK] = useState('TOTAL')
  const m = no.memoria
  const rotK = (x) => x === 'TOTAL' ? 'Total do período' : `${MESES[Number(x.slice(5, 7)) - 1]}/${x.slice(0, 4)}`
  const TD = 'px-3 py-1.5 text-right whitespace-nowrap'
  const letras = 'BCDEFGH'
  return (
    <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-xl border border-slate-200 w-[720px] max-w-[96vw] max-h-[90vh] shadow-2xl overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-amber-100 rounded-lg"><Calculator className="h-5 w-5 text-amber-600" /></div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Memória de cálculo — LAIR</h2>
              <p className="text-[11px] text-slate-500">Resultado antes do IR e CSLL = EBIT + resultado financeiro + resultado não operacional</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-4 space-y-3 overflow-auto">
          <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
            Período
            <select value={k} onChange={e => setK(e.target.value)} className="text-xs px-2 py-1 rounded-md border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/30">
              <option value="TOTAL">Total do período</option>
              {meses.map(x => <option key={x} value={x}>{rotK(x)}</option>)}
            </select>
          </label>
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="bg-slate-700 text-white">
                <th className="px-3 py-1.5 text-left font-semibold">Item</th>
                {medidas.map(t => <th key={t} className="px-3 py-1.5 text-right font-semibold">{NOME_MEDIDA[t]}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-200 font-semibold">
                <td className="px-3 py-1.5">(A) {m.ebit.rotulo}</td>
                {medidas.map(t => <td key={t} className={TD}>{fmtR(m.ebit.v[t]?.[k] || 0)}</td>)}
              </tr>
              {m.itens.map((it, i) => (
                <React.Fragment key={it.key}>
                  <tr className="border-b border-slate-200 font-semibold">
                    <td className="px-3 py-1.5">({letras[i]}) {it.rotulo}</td>
                    {medidas.map(t => <td key={t} className={TD}>{fmtR(it.v[t]?.[k] || 0)}</td>)}
                  </tr>
                  {it.filhos.filter(f => medidas.some(t => Math.round((f.v[t]?.[k] || 0) * 100))).map(f => (
                    <tr key={f.key} className="border-b border-slate-100 text-slate-600">
                      <td className="px-3 py-1 pl-8">{f.rotulo}</td>
                      {medidas.map(t => <td key={t} className={`${TD} py-1`}>{fmtR(f.v[t]?.[k] || 0)}</td>)}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
              <tr className="bg-amber-50 font-bold text-slate-900">
                <td className="px-3 py-1.5">LAIR = A{m.itens.map((_, i) => ` + ${letras[i]}`).join('')}</td>
                {medidas.map(t => <td key={t} className={TD}>{fmtR(no.v[t]?.[k] || 0)}</td>)}
              </tr>
            </tbody>
          </table>
          <p className="text-[10px] text-slate-500 leading-snug">
            Valores negativos são despesas; positivos, receitas. Abaixo de cada linha aparecem as contas (ou centros) que a compõem no período.
            Segue as empresas e os filtros escolhidos na tela.
          </p>
        </div>
      </div>
    </div>
  )
}

export default function MatrizDre({ titulo, matriz, medidas, analise, onDetalhe, rotuloCentro }) {
  const [memoria, setMemoria] = useState(null) // nó com memória de cálculo aberto na calculadora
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
                      {no.memoria && (
                        <button type="button" onClick={() => setMemoria(no)} title="Calculadora: de onde vêm os valores"
                          className="ml-1 text-amber-600 hover:text-amber-800"><Calculator className="h-3 w-3" /></button>
                      )}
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
      {memoria && (memoria.memoria.tipo === 'ebitda'
        ? <MemoriaEbitda no={memoria} medidas={medidas} meses={matriz.meses} onClose={() => setMemoria(null)} />
        : memoria.memoria.tipo === 'lair'
        ? <MemoriaLair no={memoria} medidas={medidas} meses={matriz.meses} onClose={() => setMemoria(null)} />
        : <MemoriaAbsorcao no={memoria} medidas={medidas} meses={matriz.meses} rotuloCentro={rotuloCentro} onClose={() => setMemoria(null)} />)}
    </div>
  )
}
