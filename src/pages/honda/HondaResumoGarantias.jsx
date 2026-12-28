import React, { useMemo, useState } from 'react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, LabelList } from 'recharts'
import { ChevronRight, ChevronDown, Eye, X } from 'lucide-react'
import BotaoInfo from '../../components/BotaoInfo'
import { INFO_RESUMO_HONDA as INFO } from './hondaReceberInfo'

const MESES = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ']

const fmtMoeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
// dd/mm/aaaa a partir de ISO (aaaa-mm-dd...), dd/mm/aaaa ou qualquer data que o JS entenda.
function fmtData(valor) {
  const s = String(valor ?? '').trim()
  if (!s) return '—'
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`
  if (/^\d{2}\/\d{2}\/\d{4}/.test(s)) return s.slice(0, 10)
  const d = new Date(s)
  return isNaN(d.getTime()) ? s : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

// "1.234,56" (BR), "1234.56" ou number -> número (0 se não der pra ler). Mesma regra do parseValor da tela.
function numero(valor) {
  if (typeof valor === 'number') return valor
  const s = String(valor ?? '').trim()
  const normalizado = /,\d{1,2}$/.test(s) || /^-?\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s
  const n = parseFloat(normalizado)
  return isNaN(n) ? 0 : n
}

// Valor de qualquer coluna da API para exibir: datas em dd/mm/aaaa, valores em R$, vazio como "—".
function formatarCampo(coluna, valor) {
  if (valor === null || valor === undefined || valor === '') return '—'
  if (/emiss|vencim/i.test(coluna)) return fmtData(valor)
  if (/valor|aberto/i.test(coluna)) return fmtMoeda(numero(valor))
  return String(valor)
}

// Coluna da API pelo nome (exato primeiro, depois padrão solto) — os nomes não são fixos.
const achar = (row, exato, solto) => {
  const ks = Object.keys(row)
  return ks.find(k => exato.test(k)) || (solto ? ks.find(k => solto.test(k)) : undefined)
}

const fmtNumero = (v) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// Resumo da aba Garantias: total em aberto, a receber por mês de vencimento e por empresa.
// `rows` já vêm só de Garantias; `getVenc`/`getValor`/`getEmpresa` leem as colunas da API (nomes não são fixos).
export default function HondaResumoGarantias({ rows, getVenc, getValor, getEmpresa, getAnotacao, StatusBadge, categoria, onCategoria, opcoes }) {
  const [anosAbertos, setAnosAbertos] = useState(() => new Set())
  const [visualizando, setVisualizando] = useState(null) // linha do detalhe aberta em "Visualizar"
  const rotulo = categoria === 'todos' ? 'Todos' : (opcoes.find(o => o.key === categoria)?.label || '')

  // Cards = filtro da aba inteira (gráfico, tabela por empresa e títulos): null (Total) | 'anteriores' | 'atual' | 'avencer'.
  const [periodo, setPeriodo] = useState(null)
  const ymAtual = (() => { const h = new Date(); return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}` })()
  const noPeriodo = (ym, per) => (per === 'atual' ? ym === ymAtual : per === 'anteriores' ? !!ym && ym < ymAtual : per === 'avencer' ? ym > ymAtual : true)

  // Totais dos cards: sempre sobre todas as linhas da categoria (não mudam ao clicar num card).
  const { total, atual, anteriores, aVencer, qtdAtual, qtdAnteriores, qtdAVencer } = useMemo(() => {
    let total = 0, atual = 0, anteriores = 0, aVencer = 0, qtdAtual = 0, qtdAnteriores = 0, qtdAVencer = 0
    for (const row of rows) {
      const valor = getValor(row)
      total += valor
      const ym = getVenc(row)
      if (!ym) continue
      // Pelo mês de vencimento: mês atual, meses anteriores (vencidos) e meses seguintes (a vencer).
      if (ym === ymAtual) { atual += valor; qtdAtual += 1 }
      else if (ym < ymAtual) { anteriores += valor; qtdAnteriores += 1 }
      else { aVencer += valor; qtdAVencer += 1 }
    }
    return { total, atual, anteriores, aVencer, qtdAtual, qtdAnteriores, qtdAVencer }
  }, [rows, getVenc, getValor, ymAtual])

  // Se o card escolhido deixou de ter títulos (ex.: nova consulta), volta para o Total.
  const periodoVazio = (periodo === 'anteriores' && qtdAnteriores === 0) || (periodo === 'atual' && qtdAtual === 0) || (periodo === 'avencer' && qtdAVencer === 0)
  const periodoEfetivo = periodoVazio ? null : periodo

  // Linhas da aba inteira (gráfico, tabela por empresa e títulos) = linhas do card escolhido.
  const rowsVis = useMemo(
    () => (periodoEfetivo ? rows.filter(r => noPeriodo(getVenc(r), periodoEfetivo)) : rows),
    [rows, periodoEfetivo, getVenc, ymAtual] // eslint-disable-line react-hooks/exhaustive-deps
  )

  const { meses, empresas, anos } = useMemo(() => {
    const porMes = new Map() // 'AAAA-MM' -> valor
    const porEmpresa = new Map() // empresa -> Map('AAAA-MM' -> valor)
    for (const row of rowsVis) {
      const valor = getValor(row)
      const ym = getVenc(row) // 'AAAA-MM' ou null
      if (!ym) continue
      porMes.set(ym, (porMes.get(ym) || 0) + valor)
      const emp = getEmpresa(row) || '(sem empresa)'
      if (!porEmpresa.has(emp)) porEmpresa.set(emp, new Map())
      const m = porEmpresa.get(emp)
      m.set(ym, (m.get(ym) || 0) + valor)
    }

    // Do primeiro mês com dado (ou janeiro do ano atual) até o último (ou dezembro do ano atual).
    const anoAtual = new Date().getFullYear()
    const chaves = [...porMes.keys()].sort()
    const ini = [chaves[0] || `${anoAtual}-01`, `${anoAtual}-01`].sort()[0]
    const fim = [chaves[chaves.length - 1] || `${anoAtual}-12`, `${anoAtual}-12`].sort().reverse()[0]
    const meses = []
    let [a, m] = ini.split('-').map(Number)
    const [af, mf] = fim.split('-').map(Number)
    while (a < af || (a === af && m <= mf)) {
      const ym = `${a}-${String(m).padStart(2, '0')}`
      meses.push({ ym, ano: a, mes: m, rotulo: `${MESES[m - 1]}/${a}`, valor: Math.round((porMes.get(ym) || 0) * 100) / 100 })
      m += 1
      if (m > 12) { m = 1; a += 1 }
    }
    const empresas = [...porEmpresa.entries()].sort((x, y) => x[0].localeCompare(y[0], 'pt-BR'))
    const anos = [...new Set(meses.map(x => x.ano))]
    return { meses, empresas, anos }
  }, [rowsVis, getVenc, getValor, getEmpresa])

  const alternarAno = (ano) => setAnosAbertos(prev => {
    const n = new Set(prev)
    if (n.has(ano)) n.delete(ano); else n.add(ano)
    return n
  })

  // Colunas da tabela: cada ano (ou, se aberto, seus meses com valor) + total geral.
  const colunas = anos.flatMap(ano => {
    if (!anosAbertos.has(ano)) return [{ tipo: 'ano', ano }]
    return meses.filter(x => x.ano === ano && x.valor !== 0).map(x => ({ tipo: 'mes', ano, ym: x.ym, rotulo: MESES[x.mes - 1] }))
  })
  const valorCelula = (mapa, col) => {
    if (col.tipo === 'mes') return mapa.get(col.ym) || 0
    let s = 0
    for (const [ym, v] of mapa) if (ym.startsWith(`${col.ano}-`)) s += v
    return s
  }
  const somaTotalColuna = (col) => empresas.reduce((s, [, mapa]) => s + valorCelula(mapa, col), 0)
  const somaEmpresa = (mapa) => [...mapa.values()].reduce((s, v) => s + v, 0)

  // Linhas do detalhe: uma por título, ordenadas pelo vencimento (mais antigo primeiro).
  const detalhe = useMemo(() => {
    if (rowsVis.length === 0) return []
    const amostra = rowsVis[0]
    const cDoc = achar(amostra, /^documento.?parcela$/i, /documento.?parcela/i) || achar(amostra, /^documento$/i)
    const cNf = achar(amostra, /^nota.?fiscal$/i, /nota.?fiscal/i)
    const cVenc = achar(amostra, /vencim/i)
    const cParc = achar(amostra, /^valor.?parcela$/i, /valor.?parcela/i)
    const lista = rowsVis.map(r => ({
      empresa: getEmpresa(r),
      documento: cDoc ? String(r[cDoc] ?? '').trim() : '',
      notaFiscal: cNf ? String(r[cNf] ?? '').trim() : '',
      ym: getVenc(r) || '',
      vencimento: cVenc ? fmtData(r[cVenc]) : '—',
      valorParcela: cParc ? numero(r[cParc]) : 0,
      aberto: getValor(r),
      ...getAnotacao(r), // { tipo, status (objeto ou undefined), situacao, dataEnvio, numeroSg, numeroSinistro }
      row: r, // linha completa da API, para o "Visualizar"
    }))
    // dd/mm/aaaa -> aaaa-mm-dd para ordenar
    const chave = (d) => d.vencimento.split('/').reverse().join('-')
    return lista.sort((a, b) => chave(a).localeCompare(chave(b)) || a.empresa.localeCompare(b.empresa, 'pt-BR'))
  }, [rowsVis, getVenc, getValor, getEmpresa, getAnotacao])

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <label className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Exibir</label>
        <select
          value={categoria}
          onChange={(e) => onCategoria(e.target.value)}
          className="text-xs border border-slate-200 rounded-md px-2.5 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-300"
        >
          <option value="todos">Todos</option>
          {opcoes.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
      </div>

      <div className={`grid grid-cols-2 ${anteriores > 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3`}>
        {anteriores > 0 && (
          <div className="relative grid">
          <button type="button" onClick={() => setPeriodo(periodoEfetivo === 'anteriores' ? null : 'anteriores')} className={`text-left rounded-lg border border-red-200 bg-red-50 shadow-sm p-4 flex flex-col transition-all hover:shadow-md ${periodoEfetivo === 'anteriores' ? 'ring-2 ring-offset-1 ring-red-400 shadow-md' : ''}`}>
            <p className="text-[11px] font-bold uppercase tracking-wide text-red-500">Meses anteriores</p>
            <p className="text-2xl font-bold mt-2 text-red-800">{fmtMoeda(anteriores)}</p>
            <p className="text-[11px] text-red-500/80 mt-auto pt-3">{qtdAnteriores} título(s) · vencidos</p>
          </button>
          <BotaoInfo titulo="Meses anteriores" info={INFO.anteriores} className="absolute top-3 right-3" />
          </div>
        )}
        <div className="relative grid">
        <button type="button" onClick={() => setPeriodo(periodoEfetivo === 'atual' ? null : 'atual')} className={`text-left rounded-lg border border-amber-200 bg-amber-50 shadow-sm p-4 flex flex-col transition-all hover:shadow-md ${periodoEfetivo === 'atual' ? 'ring-2 ring-offset-1 ring-amber-400 shadow-md' : ''}`}>
          <p className="text-[11px] font-bold uppercase tracking-wide text-amber-600">Mês atual</p>
          <p className="text-2xl font-bold mt-2 text-amber-800">{fmtMoeda(atual)}</p>
          <p className="text-[11px] text-amber-600/80 mt-auto pt-3">{qtdAtual} título(s) · vencem neste mês</p>
        </button>
        <BotaoInfo titulo="Mês atual" info={INFO.atual} className="absolute top-3 right-3" />
        </div>
        <div className="relative grid">
        <button type="button" onClick={() => setPeriodo(periodoEfetivo === 'avencer' ? null : 'avencer')} className={`text-left rounded-lg border border-emerald-200 bg-emerald-50 shadow-sm p-4 flex flex-col transition-all hover:shadow-md ${periodoEfetivo === 'avencer' ? 'ring-2 ring-offset-1 ring-emerald-400 shadow-md' : ''}`}>
          <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-600">A vencer</p>
          <p className="text-2xl font-bold mt-2 text-emerald-800">{fmtMoeda(aVencer)}</p>
          <p className="text-[11px] text-emerald-600/80 mt-auto pt-3">{qtdAVencer} título(s) · meses seguintes</p>
        </button>
        <BotaoInfo titulo="A vencer" info={INFO.avencer} className="absolute top-3 right-3" />
        </div>
        <div className="relative grid">
        <button type="button" onClick={() => setPeriodo(null)} className={`text-left rounded-lg shadow-sm p-4 text-white flex flex-col transition-all hover:shadow-md ${!periodoEfetivo ? 'ring-2 ring-offset-1 ring-blue-400 shadow-md' : ''}`} style={{ background: '#265cc4' }}>
          <p className="text-[11px] font-bold uppercase tracking-wide text-blue-100">Total EM ABERTO — {rotulo}</p>
          <p className="text-2xl font-bold mt-2">{fmtMoeda(total)}</p>
          <p className="text-[11px] text-blue-100 mt-auto pt-3">{rows.length} título(s) em aberto</p>
        </button>
        <BotaoInfo titulo="Total em aberto" info={INFO.total} className="absolute top-3 right-3 !text-blue-100" />
        </div>
      </div>

      <div>
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4">
          <h3 className="text-sm font-bold text-slate-800 mb-2 flex items-center gap-1.5">A Receber no MÊS — {rotulo}<BotaoInfo titulo="A Receber no MÊS" info={INFO.grafico} /></h3>
          <p className="text-[10px] text-slate-400 -mt-1 mb-1">Por mês de vencimento, pelo valor em aberto.</p>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <LineChart data={meses} margin={{ top: 24, right: 28, left: 8, bottom: 0 }}>
                <CartesianGrid stroke="#eef0f3" />
                <XAxis dataKey="rotulo" tick={{ fontSize: 11 }} interval={0} />
                <YAxis tick={{ fontSize: 11 }} width={48} />
                <Tooltip formatter={(v) => fmtMoeda(v)} labelStyle={{ fontWeight: 700 }} />
                <Line type="linear" dataKey="valor" name="A receber" stroke="#ff6a5c" strokeWidth={2} dot={{ r: 4, fill: '#fff', stroke: '#ff6a5c', strokeWidth: 2 }}>
                  <LabelList dataKey="valor" position="top" formatter={(v) => fmtMoeda(v)} style={{ fontSize: 10, fontWeight: 700, fill: '#111' }} />
                </Line>
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4">
        <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-1.5">A Receber no MÊS por empresa — {rotulo}<BotaoInfo titulo="A Receber no MÊS por empresa" info={INFO.porEmpresa} /></h3>
        <div className="overflow-x-auto custom-scrollbar-light">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500">
                <th className="p-2.5 text-left border border-slate-200 w-56" />
                {anos.map(ano => {
                  const aberto = anosAbertos.has(ano)
                  const span = aberto ? Math.max(1, meses.filter(x => x.ano === ano && x.valor !== 0).length) : 1
                  return (
                    <th key={ano} colSpan={span} className="p-2.5 text-left font-semibold border border-slate-200">
                      <button type="button" onClick={() => alternarAno(ano)} className="flex items-center gap-1 hover:text-slate-800">
                        {aberto ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                        {ano}
                      </button>
                    </th>
                  )
                })}
                <th className="p-2.5 text-center font-semibold border border-slate-200 w-40">Total geral</th>
              </tr>
              {anos.some(a => anosAbertos.has(a)) && (
                <tr className="bg-slate-50 text-slate-400">
                  <th className="border border-slate-200" />
                  {colunas.map((c, i) => <th key={i} className="p-1.5 text-right font-medium border border-slate-200">{c.tipo === 'mes' ? c.rotulo : ''}</th>)}
                  <th className="border border-slate-200" />
                </tr>
              )}
            </thead>
            <tbody>
              {empresas.map(([emp, mapa]) => (
                <tr key={emp} className="text-slate-600">
                  <td className="p-2.5 border border-slate-200 whitespace-nowrap">{emp}</td>
                  {colunas.map((c, i) => <td key={i} className="p-2.5 text-right border border-slate-200 tabular-nums">{fmtNumero(valorCelula(mapa, c))}</td>)}
                  <td className="p-2.5 text-right border border-slate-200 tabular-nums">{fmtNumero(somaEmpresa(mapa))}</td>
                </tr>
              ))}
              <tr className="bg-slate-50 text-slate-500 font-semibold">
                <td className="p-2.5 border border-slate-200">Total geral</td>
                {colunas.map((c, i) => <td key={i} className="p-2.5 text-right border border-slate-200 tabular-nums">{fmtNumero(somaTotalColuna(c))}</td>)}
                <td className="p-2.5 text-right border border-slate-200 tabular-nums">{fmtNumero(empresas.reduce((s, [, m]) => s + somaEmpresa(m), 0))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-[10px] text-slate-400 mt-2">Clique no ano para abrir os meses.</p>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4">
        <h3 className="text-sm font-bold text-slate-800 mb-1 flex items-center gap-1.5">Títulos em aberto — {rotulo}<BotaoInfo titulo="Títulos em aberto" info={INFO.titulos} /></h3>
        <p className="text-[10px] text-slate-400 mb-3">Todos os valores que compõem os totais acima, em ordem de vencimento.</p>
        {detalhe.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-6">Nenhum título.</p>
        ) : (
          <div className="overflow-auto max-h-[28rem] custom-scrollbar-light border border-slate-200 rounded-md">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-50 text-slate-500 text-[10px] font-bold uppercase tracking-wide">
                <tr>
                  <th className="p-2.5 w-10" />
                  <th className="p-2.5 text-left whitespace-nowrap">Empresa</th>
                  <th className="p-2.5 text-left whitespace-nowrap">Tipo</th>
                  <th className="p-2.5 text-left whitespace-nowrap">Documento / Parcela</th>
                  <th className="p-2.5 text-left whitespace-nowrap">Nota Fiscal</th>
                  <th className="p-2.5 text-left whitespace-nowrap">Vencimento</th>
                  <th className="p-2.5 text-right whitespace-nowrap">Valor Parcela</th>
                  <th className="p-2.5 text-right whitespace-nowrap">Aberto</th>
                  <th className="p-2.5 text-left whitespace-nowrap">Status</th>
                  <th className="p-2.5 text-left whitespace-nowrap">Situação</th>
                  <th className="p-2.5 text-left whitespace-nowrap">Data de Envio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {detalhe.map((d, i) => (
                  <tr key={i} className="hover:bg-slate-50/70">
                    <td className="p-1.5">
                      <button type="button" title="Visualizar todas as informações" onClick={() => setVisualizando(d)} className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-white">
                        <Eye className="h-4 w-4" />
                      </button>
                    </td>
                    <td className="p-2.5 whitespace-nowrap">{d.empresa || '—'}</td>
                    <td className="p-2.5 whitespace-nowrap">{d.tipo || '—'}</td>
                    <td className="p-2.5 whitespace-nowrap">{d.documento || '—'}</td>
                    <td className="p-2.5 whitespace-nowrap">{d.notaFiscal || '—'}</td>
                    <td className="p-2.5 whitespace-nowrap">{d.vencimento}</td>
                    <td className="p-2.5 text-right whitespace-nowrap tabular-nums">{fmtNumero(d.valorParcela)}</td>
                    <td className="p-2.5 text-right whitespace-nowrap tabular-nums font-semibold text-slate-900">{fmtNumero(d.aberto)}</td>
                    <td className="p-2.5 whitespace-nowrap"><StatusBadge status={d.status} /></td>
                    <td className="p-2.5 min-w-[14rem] max-w-[22rem] whitespace-pre-wrap break-words">{d.situacao || '—'}</td>
                    <td className="p-2.5 whitespace-nowrap">{d.dataEnvio || '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="sticky bottom-0 bg-slate-50 text-slate-600 font-semibold">
                <tr>
                  <td className="p-2.5" colSpan={6}>Total geral — {detalhe.length} título(s)</td>
                  <td className="p-2.5 text-right tabular-nums">{fmtNumero(detalhe.reduce((a, d) => a + d.valorParcela, 0))}</td>
                  <td className="p-2.5 text-right tabular-nums">{fmtNumero(detalhe.reduce((a, d) => a + d.aberto, 0))}</td>
                  <td className="p-2.5" colSpan={3} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {visualizando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => setVisualizando(null)}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-800">Informações do título{visualizando.tipo ? ` — ${visualizando.tipo}` : ''}</h2>
              <button type="button" onClick={() => setVisualizando(null)} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-2">Acompanhamento</p>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs bg-blue-50/50 border border-blue-100 rounded-md p-3">
                  <div><dt className="inline font-bold text-slate-400 uppercase text-[10px]">Status: </dt><dd className="inline"><StatusBadge status={visualizando.status} /></dd></div>
                  <div><dt className="inline font-bold text-slate-400 uppercase text-[10px]">Data de Envio: </dt><dd className="inline text-slate-700">{visualizando.dataEnvio || '—'}</dd></div>
                  {visualizando.numeroSg && <div><dt className="inline font-bold text-slate-400 uppercase text-[10px]">Nº da SG: </dt><dd className="inline text-slate-700">{visualizando.numeroSg}</dd></div>}
                  {visualizando.numeroSinistro && <div><dt className="inline font-bold text-slate-400 uppercase text-[10px]">Nº do Sinistro: </dt><dd className="inline text-slate-700">{visualizando.numeroSinistro}</dd></div>}
                  <div className="sm:col-span-2"><dt className="font-bold text-slate-400 uppercase text-[10px]">Situação</dt><dd className="text-slate-700 whitespace-pre-wrap break-words">{visualizando.situacao || '—'}</dd></div>
                </dl>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-2">Dados da consulta (MicroWork)</p>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs bg-slate-50 border border-slate-200 rounded-md p-3">
                  {Object.keys(visualizando.row).map(c => (
                    <div key={c} className="min-w-0">
                      <dt className="font-bold text-slate-400 uppercase text-[10px]">{c}</dt>
                      <dd className="text-slate-700 break-words">{formatarCampo(c, visualizando.row[c])}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
