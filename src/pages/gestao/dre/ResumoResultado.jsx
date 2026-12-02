import React from 'react'
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, Legend, LabelList, BarChart, LineChart, CartesianGrid, Cell, ReferenceLine } from 'recharts'
import { TrendingUp } from 'lucide-react'

// Aba Resumo Resultado (página INDICADORES do Power BI):
//  • Indicador por mês: barras Realizado + linha tracejada Orçado (Resultado Líquido ou Despesas — "Tipo Indicador").
//  • Indicador no ano: Orçado × Realizado.
//  • Margem líquida por mês (Realizado × Orçado) e velocímetro da margem líquida no ano (0% a 20%, marca do orçado).
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const AZUL = '#1e90ff', AZUL_ESC = '#1e2a9c', VERMELHO = '#dc2626' // barra com valor negativo fica vermelha
const fmtR = (v) => v == null ? '' : (v < 0 ? '-' : '') + 'R$ ' + Math.abs(Math.round(v)).toLocaleString('pt-BR')
const fmtP = (v) => v == null || !Number.isFinite(v) ? '' : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
const rotuloMes = (m) => MESES[Number(m.slice(5, 7)) - 1]

function Titulo({ children, legenda }) {
  return (
    <div className="mb-1">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-700 uppercase"><TrendingUp className="h-4 w-4 text-sky-500" />{children}</h3>
      {legenda}
    </div>
  )
}
const Leg = ({ itens }) => (
  <div className="flex items-center gap-3 text-[11px] text-slate-600 mt-0.5">
    {itens.map(([cor, rot, tracejado]) => (
      <span key={rot} className="inline-flex items-center gap-1">
        <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: cor, outline: tracejado ? `1px dashed ${cor}` : 'none' }} />{rot}
      </span>
    ))}
  </div>
)

// Velocímetro semicircular: valor (realizado) de 0 a máx, com marca no orçado.
function Velocimetro({ valor, alvo, max = 0.2 }) {
  const r = 110, cx = 140, cy = 130, w = 38
  const ang = (v) => Math.PI * (1 - Math.min(Math.max((v || 0) / max, 0), 1))
  const ponto = (a, raio) => [cx + raio * Math.cos(a), cy - raio * Math.sin(a)]
  const arco = (a0, a1) => {
    const [x0, y0] = ponto(a0, r), [x1, y1] = ponto(a1, r)
    return `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`
  }
  const aAlvo = ang(alvo)
  const [ax0, ay0] = ponto(aAlvo, r - w / 2 - 4), [ax1, ay1] = ponto(aAlvo, r + w / 2 + 4)
  const [tx, ty] = ponto(aAlvo, r + w / 2 + 16)
  return (
    <svg viewBox="0 0 280 165" className="w-full max-w-[340px]">
      <path d={arco(Math.PI, 0)} stroke="#e2e8f0" strokeWidth={w} fill="none" />
      <path d={arco(Math.PI, ang(valor))} stroke={AZUL} strokeWidth={w} fill="none" />
      {alvo != null && <>
        <line x1={ax0} y1={ay0} x2={ax1} y2={ay1} stroke={AZUL_ESC} strokeWidth="3" />
        <text x={tx} y={ty} fontSize="12" fill="#475569" textAnchor="middle">{fmtP(alvo)}</text>
      </>}
      <text x={cx} y={cy - 8} fontSize="34" fill="#334155" textAnchor="middle" fontWeight="300">{fmtP(valor)}</text>
      <text x={cx - r} y={cy + 24} fontSize="12" fill="#64748b" textAnchor="middle">0,00%</text>
      <text x={cx + r} y={cy + 24} fontSize="12" fill="#64748b" textAnchor="middle">{fmtP(max)}</text>
    </svg>
  )
}

export default function ResumoResultado({ series, indicador }) {
  const nome = indicador === 'DESPESAS' ? 'DESPESAS' : 'RESULTADO LÍQUIDO'
  const dados = series.porMes.map(x => ({ ...x, rot: rotuloMes(x.mes) }))
  const anoDados = [{ nome: 'Orçado', valor: series.ano.orcado, cor: AZUL }, { nome: 'Realizado', valor: series.ano.realizado, cor: AZUL_ESC }]
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-4">
      <div className="bg-white rounded-lg border border-slate-200 p-3">
        <Titulo legenda={<Leg itens={[[AZUL, 'Realizado'], [AZUL_ESC, 'Orçado', true]]} />}>{nome} POR MÊS</Titulo>
        <ResponsiveContainer width="100%" height={260}>
          <ComposedChart data={dados} margin={{ top: 20, right: 10, left: 10, bottom: 0 }}>
            <XAxis dataKey="rot" tick={{ fontSize: 11 }} />
            <YAxis hide />
            <Tooltip formatter={(v, n) => [fmtR(v), n === 'realizado' ? 'Realizado' : 'Orçado']} />
            <ReferenceLine y={0} stroke="#cbd5e1" />
            <Bar dataKey="realizado" fill={AZUL} radius={[2, 2, 0, 0]}>
              {dados.map((d, i) => <Cell key={i} fill={d.realizado < 0 ? VERMELHO : AZUL} />)}
              <LabelList dataKey="realizado" position="top" formatter={fmtR} style={{ fontSize: 9, fill: '#334155' }} />
            </Bar>
            <Line dataKey="orcado" stroke={AZUL_ESC} strokeDasharray="4 4" strokeWidth={2} dot={{ r: 3 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="bg-white rounded-lg border border-slate-200 p-3">
        <Titulo legenda={<Leg itens={[[AZUL, 'Orçado'], [AZUL_ESC, 'Realizado']]} />}>{nome} NO ANO</Titulo>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={anoDados} margin={{ top: 24, right: 10, left: 10, bottom: 0 }}>
            <XAxis dataKey="nome" tick={{ fontSize: 11 }} />
            <YAxis hide />
            <Tooltip formatter={(v) => fmtR(v)} />
            <ReferenceLine y={0} stroke="#cbd5e1" />
            <Bar dataKey="valor" radius={[2, 2, 0, 0]}>
              {anoDados.map((d, i) => <Cell key={i} fill={d.valor < 0 ? VERMELHO : d.cor} />)}
              <LabelList dataKey="valor" position="top" formatter={fmtR} style={{ fontSize: 10, fill: '#334155' }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="bg-white rounded-lg border border-slate-200 p-3">
        <Titulo legenda={<Leg itens={[[AZUL, 'Realizado'], [AZUL_ESC, 'Orçado', true]]} />}>MARGEM LÍQUIDA POR MÊS</Titulo>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={dados} margin={{ top: 20, right: 20, left: 10, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="rot" tick={{ fontSize: 11 }} />
            <YAxis hide />
            <Tooltip formatter={(v, n) => [fmtP(v), n === 'margemR' ? 'Realizado' : 'Orçado']} />
            <Legend wrapperStyle={{ display: 'none' }} />
            <Line dataKey="margemR" stroke={AZUL} strokeWidth={2} dot={{ r: 3 }} connectNulls>
              <LabelList dataKey="margemR" position="top" formatter={fmtP} style={{ fontSize: 9, fill: '#334155' }} />
            </Line>
            <Line dataKey="margemO" stroke={AZUL_ESC} strokeDasharray="4 4" strokeWidth={2} dot={{ r: 3 }} connectNulls>
              <LabelList dataKey="margemO" position="top" formatter={fmtP} style={{ fontSize: 9, fill: '#475569', fontWeight: 600 }} />
            </Line>
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="bg-white rounded-lg border border-slate-200 p-3 flex flex-col">
        <h3 className="text-sm font-semibold text-slate-700 uppercase mb-2">MARGEM LÍQUIDA NO ANO</h3>
        <div className="flex-1 flex items-center justify-center">
          <Velocimetro valor={series.ano.margemR} alvo={series.ano.margemO} />
        </div>
        <p className="text-[10px] text-slate-400 text-center">Marca = margem líquida orçada</p>
      </div>
    </div>
  )
}
