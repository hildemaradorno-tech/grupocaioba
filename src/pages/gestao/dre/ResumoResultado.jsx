import React from 'react'
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, LabelList, BarChart, LineChart, Cell, ReferenceLine } from 'recharts'
import { TrendingUp } from 'lucide-react'

// Aba Resumo (página INDICADORES do Power BI), no mesmo modelo de tela do relatório:
//   [ Indicador por mês (barras Realizado + linha tracejada Orçado) ] [ Indicador no ano: Orçado × Realizado ]
//   [ Margem líquida por mês (Realizado × Orçado)                    ] [ Velocímetro da margem líquida no ano ]
// "Tipo Indicador" troca entre Resultado Líquido e Despesas. Barra com valor negativo fica vermelha.
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const AZUL = '#1e90ff', AZUL_ESC = '#1e2a9c', VERMELHO = '#dc2626'
const fmtR = (v) => v == null ? '' : (v < 0 ? '-' : '') + 'R$ ' + Math.abs(Math.round(v)).toLocaleString('pt-BR')
const fmtP = (v) => v == null || !Number.isFinite(v) ? '' : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
// Fundo cinza em degradê de cada gráfico (cada um no seu quadro, separados)
const FUNDO = { background: 'linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 55%, #cbd5e1 100%)' }
// Escala da margem sem deixar um mês fora da curva (ex.: mês recém-aberto com -636%) achatar os demais:
// faixa pelos quartis (Q1 − 3×IQR a Q3 + 3×IQR); o que passar disso é cortado na borda do gráfico.
function escalaMargem(valores) {
  const v = valores.filter(x => x != null && Number.isFinite(x)).sort((a, b) => a - b)
  if (v.length < 4) return ['auto', 'auto']
  const q = (p) => v[Math.min(v.length - 1, Math.max(0, Math.round(p * (v.length - 1))))]
  const q1 = q(0.25), q3 = q(0.75), iqr = Math.max(q3 - q1, 0.01)
  const min = Math.max(v[0], q1 - 3 * iqr), max = Math.min(v[v.length - 1], q3 + 3 * iqr)
  const folga = (max - min) * 0.15 || 0.01
  return [min - folga, max + folga]
}
const rotuloMes = (m) => MESES[Number(m.slice(5, 7)) - 1]

// Rótulo em "etiqueta" (caixinha clara com borda), como no Power BI.
function Etiqueta({ x, y, width = 0, value, formatar, dy = 0, cor = '#334155' }) {
  if (value == null || value === 0 || !Number.isFinite(value)) return null
  const txt = formatar(value)
  const w = txt.length * 5.6 + 10
  const cx = x + width / 2
  return (
    <g>
      <rect x={cx - w / 2} y={y + dy - 9} width={w} height={15} rx={3} fill="#f8fafc" stroke="#cbd5e1" strokeWidth={0.8} />
      <text x={cx} y={y + dy + 2} textAnchor="middle" fontSize={9.5} fill={cor}>{txt}</text>
    </g>
  )
}

function Titulo({ children, itens }) {
  return (
    <div className="mb-1">
      <h3 className="flex items-center gap-2 text-[15px] font-semibold text-slate-800 uppercase tracking-tight"><TrendingUp className="h-4 w-4 text-sky-500" />{children}</h3>
      <div className="flex items-center gap-3 text-[11px] text-slate-600 mt-0.5">
        {itens.map(([cor, rot, tracejado]) => (
          <span key={rot} className="inline-flex items-center gap-1">
            {tracejado
              ? <span className="inline-flex items-center"><span className="w-2 border-t-2 border-dashed" style={{ borderColor: cor }} /><span className="w-2 h-2 rounded-full" style={{ background: cor }} /><span className="w-2 border-t-2 border-dashed" style={{ borderColor: cor }} /></span>
              : <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ background: cor }} />}
            {rot}
          </span>
        ))}
      </div>
    </div>
  )
}

// Velocímetro semicircular: valor (realizado) de 0 a máx, com marca no orçado.
function Velocimetro({ valor, alvo, max = 0.2 }) {
  const r = 110, cx = 140, cy = 130, w = 44
  const ang = (v) => Math.PI * (1 - Math.min(Math.max((v || 0) / max, 0), 1))
  const ponto = (a, raio) => [cx + raio * Math.cos(a), cy - raio * Math.sin(a)]
  const arco = (a0, a1) => { const [x0, y0] = ponto(a0, r), [x1, y1] = ponto(a1, r); return `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}` }
  const aAlvo = ang(alvo)
  const [ax0, ay0] = ponto(aAlvo, r - w / 2), [ax1, ay1] = ponto(aAlvo, r + w / 2)
  const [tx, ty] = ponto(aAlvo, r + w / 2 + 12)
  return (
    <svg viewBox="0 0 280 160" className="w-full max-w-[340px]">
      <path d={arco(Math.PI, 0)} stroke="#e7e2dc" strokeWidth={w} fill="none" />
      {valor > 0 && <path d={arco(Math.PI, ang(valor))} stroke={AZUL} strokeWidth={w} fill="none" />}
      {alvo != null && <>
        <line x1={ax0} y1={ay0} x2={ax1} y2={ay1} stroke={AZUL_ESC} strokeWidth="2" />
        <text x={tx} y={ty} fontSize="11" fill="#475569" textAnchor="middle">{fmtP(alvo)}</text>
      </>}
      <text x={cx} y={cy - 4} fontSize="36" fill={valor < 0 ? VERMELHO : '#475569'} textAnchor="middle" fontWeight="300">{fmtP(valor)}</text>
      <text x={cx - r} y={cy + 22} fontSize="11" fill="#64748b" textAnchor="middle">0,00%</text>
      <text x={cx + r} y={cy + 22} fontSize="11" fill="#64748b" textAnchor="middle">{fmtP(max)}</text>
    </svg>
  )
}

// Números sempre visíveis nos gráficos (a marcação "Ver números" foi retirada a pedido do usuário).
export default function ResumoResultado({ series, indicador, verNumeros = true }) {
  const nome = indicador === 'DESPESAS' ? 'DESPESAS' : 'RESULTADO LÍQUIDO'
  const dados = series.porMes.map(x => ({ ...x, rot: rotuloMes(x.mes) }))
  const anoDados = [{ nome: 'Orçado', valor: series.ano.orcado, cor: AZUL }, { nome: 'Realizado', valor: series.ano.realizado, cor: AZUL_ESC }]
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(260px,320px)] gap-4">
      {/* 1 — indicador por mês */}
      <div className="min-w-0 rounded-lg p-3" style={FUNDO}>
        <Titulo itens={[[AZUL, 'Realizado'], [AZUL_ESC, 'Orçado', true]]}>{nome} POR MÊS</Titulo>
        <ResponsiveContainer width="100%" height={230}>
          <ComposedChart data={dados} margin={{ top: 28, right: 12, left: 12, bottom: 0 }}>
            <XAxis dataKey="rot" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
            <YAxis hide />
            <Tooltip formatter={(v, n) => [fmtR(v), n === 'realizado' ? 'Realizado' : 'Orçado']} />
            <ReferenceLine y={0} stroke="#94a3b8" />
            <Bar dataKey="realizado" fill={AZUL} barSize={78}>
              {dados.map((d, i) => <Cell key={i} fill={d.realizado < 0 ? VERMELHO : AZUL} />)}
              {verNumeros && <LabelList dataKey="realizado" content={(p) => <Etiqueta {...p} y={p.y + Math.max(p.height, 0) - 12} formatar={fmtR} />} />}
            </Bar>
            <Line dataKey="orcado" stroke={AZUL_ESC} strokeDasharray="5 4" strokeWidth={2.5} dot={{ r: 3.5, fill: AZUL_ESC }}>
              {verNumeros && <LabelList dataKey="orcado" content={(p) => <Etiqueta {...p} dy={-14} formatar={fmtR} />} />}
            </Line>
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* 2 — indicador no ano */}
      <div className="min-w-0 rounded-lg p-3" style={FUNDO}>
        <Titulo itens={[[AZUL, 'Orçado'], [AZUL_ESC, 'Realizado']]}>{nome} POR MÊS</Titulo>
        <ResponsiveContainer width="100%" height={230}>
          <BarChart data={anoDados} margin={{ top: 28, right: 8, left: 8, bottom: 0 }} barCategoryGap="22%">
            <XAxis dataKey="nome" hide />
            <YAxis hide />
            <Tooltip formatter={(v) => fmtR(v)} />
            <ReferenceLine y={0} stroke="#94a3b8" />
            <Bar dataKey="valor">
              {anoDados.map((d, i) => <Cell key={i} fill={d.valor < 0 ? VERMELHO : d.cor} />)}
              {verNumeros && <LabelList dataKey="valor" content={(p) => <Etiqueta {...p} dy={-12} formatar={fmtR} />} />}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* 3 — margem líquida por mês */}
      <div className="min-w-0 rounded-lg p-3" style={FUNDO}>
        <Titulo itens={[[AZUL, 'Realizado'], [AZUL_ESC, 'Orçado', true]]}>MARGEM LÍQUIDA POR MÊS</Titulo>
        <ResponsiveContainer width="100%" height={230}>
          <LineChart data={dados} margin={{ top: 28, right: 20, left: 20, bottom: 0 }}>
            <XAxis dataKey="rot" tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
            <YAxis hide domain={escalaMargem(dados.flatMap(d => [d.margemR, d.margemO]))} allowDataOverflow />
            <Tooltip formatter={(v, n) => [fmtP(v), n === 'margemR' ? 'Realizado' : 'Orçado']} />
            <Line dataKey="margemO" stroke={AZUL_ESC} strokeDasharray="5 4" strokeWidth={2.5} dot={{ r: 3.5, fill: AZUL_ESC }} connectNulls>
              {verNumeros && <LabelList dataKey="margemO" position="top" formatter={fmtP} style={{ fontSize: 10, fill: '#475569', fontWeight: 700 }} />}
            </Line>
            <Line dataKey="margemR" stroke={AZUL} strokeWidth={2.5} dot={{ r: 3.5, fill: '#fff', stroke: AZUL, strokeWidth: 2 }} connectNulls>
              {verNumeros && <LabelList dataKey="margemR" content={(p) => <Etiqueta {...p} dy={18} formatar={fmtP} cor={p.value < 0 ? VERMELHO : '#334155'} />} />}
            </Line>
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* 4 — margem líquida no ano */}
      <div className="min-w-0 flex flex-col rounded-lg p-3" style={FUNDO}>
        <h3 className="text-[15px] font-semibold text-slate-800 uppercase tracking-tight mb-1">MARGEM LÍQUIDA NO ANO</h3>
        <div className="flex-1 flex items-center justify-center">
          <Velocimetro valor={series.ano.margemR} alvo={series.ano.margemO} />
        </div>
      </div>
    </div>
  )
}
