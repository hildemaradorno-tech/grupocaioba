import React from 'react'
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, Cell, ReferenceLine, LabelList } from 'recharts'

// Planejamento › aba Resumo: os resultados principais da DRE. Gráfico só com a Meta do ano, mês a mês; o Real do ano anterior fica no topo do cartão.
// dados = { [codigo_grupo]: { real: [12], meta: [12], totalReal, totalMeta } } (calculado em Orcamentos.jsx).
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const INDICADORES = [
  { codigo: 5, titulo: 'Receita Líquida' },
  { codigo: 8, titulo: 'Resultado Bruto' },
  { codigo: 9, titulo: 'Margem Bruta', pct: true },
  { codigo: 13, titulo: 'EBIT (Resultado Operacional)' },
  { codigo: 21, titulo: 'Resultado Líquido' },
  { codigo: 22, titulo: 'Margem Líquida', pct: true },
]
const COR_REAL = '#94a3b8'
const COR_META = '#1a4d8f'
const COR_NEG = '#dc2626'

const fmtCurto = (v) => {
  if (v == null || !Number.isFinite(v)) return ''
  const a = Math.abs(v)
  if (a >= 1e6) return (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi'
  if (a >= 1e3) return (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' mil'
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })
}
const fmtPct = (v) => v == null || !Number.isFinite(v) ? '—' : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'
const fmtMoeda = (v) => (v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

function Cartao({ ind, d, ano }) {
  const real = d?.real || Array(12).fill(null)
  const meta = d?.meta || Array(12).fill(null)
  const linhas = MESES.map((m, i) => ({ mes: m, real: real[i], meta: meta[i] }))
  const tReal = d?.totalReal, tMeta = d?.totalMeta
  // variação do ano: valores → %; margens → pontos percentuais
  let variacao = null
  if (ind.pct) { if (tMeta != null && tReal != null) variacao = { txt: (tMeta - tReal > 0 ? '+' : '') + (tMeta - tReal).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' p.p.', pos: tMeta >= tReal } }
  else if (tMeta && tReal) { const v = (tMeta - tReal) / Math.abs(tReal); variacao = { txt: (v > 0 ? '+' : '') + (v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%', pos: v >= 0 } }
  const fmtValor = ind.pct ? fmtPct : fmtMoeda
  return (
    <div className="rounded-lg border border-slate-200 bg-gradient-to-b from-white to-slate-50 shadow-sm p-3">
      <h3 className="text-[11px] font-bold uppercase text-slate-700">{ind.titulo}</h3>
      {/* Real do ano anterior → Meta do ano → Projeção (quanto a meta cresce/cai sobre o real) */}
      <div className="flex items-baseline gap-4 mt-1 flex-wrap">
        <div>
          <p className="text-[10px] font-semibold text-slate-400">Real {ano - 1}</p>
          <p className={`text-base font-semibold ${!ind.pct && tReal < 0 ? 'text-red-600' : 'text-slate-500'}`}>{fmtValor(tReal)}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold text-[#1a4d8f]">Meta {ano}</p>
          <p className={`text-base font-bold ${!ind.pct && tMeta < 0 ? 'text-red-600' : 'text-slate-900'}`}>{fmtValor(tMeta)}</p>
        </div>
        <div>
          <p className="text-[10px] font-semibold text-slate-400">Projeção</p>
          <p className={`text-base font-bold ${!variacao ? 'text-slate-300' : variacao.pos ? 'text-emerald-600' : 'text-red-600'}`}>{variacao ? variacao.txt : '—'}</p>
        </div>
      </div>
      <div className="h-48 mt-2">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={linhas} margin={{ top: 14, right: 6, left: 0, bottom: 0 }}>
            <XAxis dataKey="mes" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fontSize: 9, fill: '#94a3b8' }} axisLine={false} tickLine={false} width={44} tickFormatter={ind.pct ? (v) => v + '%' : fmtCurto} />
            <ReferenceLine y={0} stroke="#cbd5e1" />
            <Tooltip formatter={(v, n) => [ind.pct ? fmtPct(v) : fmtMoeda(v), n]} contentStyle={{ fontSize: 11 }} />
            {ind.pct ? <>
              <Line name={`Meta ${ano}`} dataKey="meta" stroke={COR_META} strokeWidth={2} dot={{ r: 2.5 }} connectNulls>
                <LabelList dataKey="meta" position="top" formatter={(v) => v == null ? '' : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} style={{ fontSize: 8, fill: COR_META }} />
              </Line>
            </> : <>
              <Bar name={`Meta ${ano}`} dataKey="meta" fill={COR_META} radius={[2, 2, 0, 0]}>
                {linhas.map((l, i) => <Cell key={i} fill={l.meta < 0 ? COR_NEG : COR_META} />)}
              </Bar>
            </>}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export default function ResumoPlanejamento({ dados, ano }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      {INDICADORES.map(ind => <Cartao key={ind.codigo} ind={ind} d={dados[ind.codigo]} ano={ano} />)}
    </div>
  )
}
