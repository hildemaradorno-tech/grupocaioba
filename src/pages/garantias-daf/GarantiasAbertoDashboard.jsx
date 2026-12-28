import React, { useEffect, useState, useMemo, useCallback, Fragment } from 'react'
import { Loader2, ChevronRight, ChevronDown, FileText, Clock, CheckCircle2, XCircle, AlertTriangle, BarChart2, Eye, X } from 'lucide-react'
import { apiService } from '../../services/api'
import BotaoInfo from '../../components/BotaoInfo'
import { INFO_ABERTO as INFO } from './garantiasInfo'
import { useEmpresasGarantias } from '../../hooks/useEmpresasGarantias'
import { useEmpresaDoLink } from '../../hooks/useEmpresaDoLink'
import { situacaoPrazoRecusa } from './prazoRecusa'
import { useDatasAprovacao, situacaoFaturamento } from './aprovacaoFaturamento'
import { carregarRegrasMes, regraDoMes, prazoSolucaoDoMes, textoFaixaDias } from './regrasGarantiasMes'

const fmtMoeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const fmtData  = (s) => { if (!s) return ''; try { return new Date(String(s).slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR') } catch { return s } }
const diffDias = (a, b) => {
  if (!a || !b) return null
  return Math.max(0, Math.round((new Date(b) - new Date(a)) / 86400000))
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

// Paleta categórica (passos escuros, validados contra a superfície #0f172a — skill de dataviz), ordem fixa, nunca ciclada.
const PALETA_CATEGORICA = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9', '#e66767']
const COR_OUTROS = '#898781'

// Agrupa em até 6 fatias + "Outros", atribuindo cor categórica fixa por posição.
function paraDonut(itens) {
  const top = itens.slice(0, 6).map((d, i) => ({ ...d, chave: d.label, cor: PALETA_CATEGORICA[i] }))
  const outros = itens.slice(6)
  if (outros.length > 0) {
    top.push({ label: `Outros (${outros.length})`, valor: outros.reduce((s, o) => s + o.valor, 0), cor: COR_OUTROS })
  }
  return top
}

// Texto branco ou escuro conforme a luminância da cor da fatia (legibilidade do rótulo %).
function inkParaFundo(hex) {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  const lum = 0.299 * r + 0.587 * g + 0.114 * b
  return lum > 175 ? '#0b0b0b' : '#ffffff'
}

// Donut chart em SVG puro — sem biblioteca de gráficos. Fatias clicáveis filtram (exceto "Outros").
function DonutChart({ data, onSlice, filtroAtivo, encurtar, formatarValor = fmtMoeda }) {
  const total = data.reduce((s, d) => s + d.valor, 0)
  const radius = 60
  const circumference = 2 * Math.PI * radius
  let cumulative = 0
  let cumulativeFrac = 0
  const labels = []
  return (
    <div className="flex items-center gap-6">
      <svg viewBox="0 0 160 160" className="w-40 h-40 shrink-0">
        <g transform="translate(80,80) rotate(-90)">
          <circle r={radius} fill="none" stroke="#e2e8f0" strokeWidth="24" />
          {total > 0 && data.map((d, i) => {
            const frac = d.valor / total
            const gap = data.length > 1 ? 2 : 0
            const dash = Math.max(frac * circumference - gap, 0)
            const dashOffset = -cumulative
            cumulative += frac * circumference
            const midAngle = (cumulativeFrac + frac / 2) * 2 * Math.PI - Math.PI / 2
            cumulativeFrac += frac
            if (frac >= 0.06) {
              labels.push({ x: 80 + radius * Math.cos(midAngle), y: 80 + radius * Math.sin(midAngle), pct: Math.round(frac * 100), ink: inkParaFundo(d.cor) })
            }
            const clicavel = !!(onSlice && d.chave)
            const ativa = filtroAtivo && d.chave === filtroAtivo
            const esmaecida = filtroAtivo && d.chave !== filtroAtivo
            return (
              <circle
                key={i}
                r={radius}
                fill="none"
                stroke={d.cor}
                strokeWidth={ativa ? 28 : 24}
                strokeOpacity={esmaecida ? 0.35 : 1}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={dashOffset}
                onClick={clicavel ? () => onSlice(d.chave) : undefined}
                className={clicavel ? 'cursor-pointer transition-all' : 'transition-all'}
              >
                <title>{d.label} · {formatarValor(d.valor)}{d.qtd != null ? ` · ${d.qtd} OS` : d.valorMonetario != null ? ` · ${fmtMoeda(d.valorMonetario)}` : ''}</title>
              </circle>
            )
          })}
        </g>
        {labels.map((l, i) => (
          <text key={i} x={l.x} y={l.y + 3} textAnchor="middle" fill={l.ink} className="pointer-events-none" style={{ fontSize: '9px', fontWeight: 700 }}>
            {l.pct}%
          </text>
        ))}
        <text x="80" y="76" textAnchor="middle" className="fill-slate-900" style={{ fontSize: '12px', fontWeight: 700 }}>{formatarValor(total)}</text>
        <text x="80" y="92" textAnchor="middle" className="fill-slate-500" style={{ fontSize: '9px' }}>Total</text>
      </svg>

      {/* Legenda à direita do gráfico — descrição completa; valor no tooltip. */}
      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
        {data.map((d, i) => {
          const clicavel = !!(onSlice && d.chave)
          const ativa = filtroAtivo && d.chave === filtroAtivo
          const esmaecida = filtroAtivo && d.chave !== filtroAtivo
          const rotulo = encurtar ? encurtar(d.label) : d.label
          const pct = total ? Math.round((d.valor / total) * 100) : 0
          return (
            <button
              type="button"
              key={i}
              onClick={clicavel ? () => onSlice(d.chave) : undefined}
              title={`${d.label} · ${pct}% · ${formatarValor(d.valor)}${d.qtd != null ? ` · ${d.qtd} OS` : d.valorMonetario != null ? ` · ${fmtMoeda(d.valorMonetario)}` : ''}`}
              className={`w-full flex items-center gap-1.5 text-[10px] text-left transition-opacity ${clicavel ? 'cursor-pointer hover:opacity-80' : 'cursor-default'} ${esmaecida ? 'opacity-40' : ''}`}
            >
              <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: d.cor }} />
              <span className={`truncate flex-1 min-w-0 ${ativa ? 'font-bold text-slate-900' : 'font-medium text-slate-600'}`}>{rotulo}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// Faixas do cluster map — eixo X (dias) e eixo Y (valor da OS). Mesmas faixas/cores da aba Em Andamento.
const BUCKETS_DIAS_CLUSTER = [
  { label: '0–7d', min: 0, max: 7 },
  { label: '7–14d', min: 7, max: 14 },
  { label: '14–21d', min: 14, max: 21 },
  { label: '21–30d', min: 21, max: 30 },
  { label: '30d+', min: 30, max: Infinity },
]
const BUCKETS_VALOR_CLUSTER = [
  { label: 'até 10k', min: 0, max: 10000 },
  { label: '10k–30k', min: 10000, max: 30000 },
  { label: '30k–50k', min: 30000, max: 50000 },
  { label: '50k–100k', min: 50000, max: 100000 },
  { label: '100k+', min: 100000, max: Infinity },
]

// Buckets são contíguos de 0 a Infinity — só não bate com nenhum quando v é negativo.
// Nesse caso cai na PRIMEIRA faixa, não na última (mesmo critério da aba Em Andamento).
function indiceFaixa(v, buckets) {
  const i = buckets.findIndex(b => v >= b.min && v < b.max)
  if (i !== -1) return i
  return v < buckets[0].min ? 0 : buckets.length - 1
}

// Cor de status por cruzamento (dias × valor) — paleta de status fixa, nunca usada como categórica.
function corPorCruzamento(ixDias, iyValor) {
  if (ixDias <= 1 && iyValor <= 1) return '#0ca30c'
  if (ixDias <= 3 && iyValor <= 2) return '#fab219'
  return '#d03b3b'
}

// Cluster map: cada bolha é o cruzamento de uma faixa de dias com uma faixa de valor — o tamanho
// mostra quantas OS caem naquele cruzamento. Clicável: filtra o restante do dashboard.
function ClusterAberto({ dados, filtroAtivo, onSlice }) {
  const pontos = useMemo(() => dados.filter(d => d.dias !== null && d.valor != null), [dados])

  const matriz = useMemo(() => {
    const m = BUCKETS_VALOR_CLUSTER.map(() => BUCKETS_DIAS_CLUSTER.map(() => ({ qtd: 0, valor: 0 })))
    for (const p of pontos) {
      const ix = indiceFaixa(p.dias, BUCKETS_DIAS_CLUSTER)
      const iy = indiceFaixa(p.valor, BUCKETS_VALOR_CLUSTER)
      m[iy][ix].qtd += 1
      m[iy][ix].valor += p.valor
    }
    return m
  }, [pontos])

  if (pontos.length === 0) {
    return <p className="text-xs text-slate-500 text-center py-14">Sem dados suficientes para o gráfico.</p>
  }

  const maxQtd = Math.max(...matriz.flat().map(c => c.qtd), 1)
  const raio = (qtd) => qtd === 0 ? 0 : 7 + Math.sqrt(qtd / maxQtd) * 24

  const W = 620, H = 300, padL = 74, padR = 16, padT = 12, padB = 32
  const plotW = W - padL - padR
  const plotH = H - padT - padB
  const nCols = BUCKETS_DIAS_CLUSTER.length
  const nRows = BUCKETS_VALOR_CLUSTER.length
  const colW = plotW / nCols
  const rowH = plotH / nRows

  const xCentro = (i) => padL + colW * (i + 0.5)
  const yCentro = (i) => padT + plotH - rowH * (i + 0.5) // faixa de menor valor fica embaixo

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ minWidth: 420 }}>
      {Array.from({ length: nCols + 1 }, (_, i) => (
        <line key={`vx-${i}`} x1={padL + colW * i} x2={padL + colW * i} y1={padT} y2={H - padB} stroke="#e2e8f0" strokeWidth="1" />
      ))}
      {Array.from({ length: nRows + 1 }, (_, i) => (
        <line key={`hy-${i}`} x1={padL} x2={padL + plotW} y1={padT + rowH * i} y2={padT + rowH * i} stroke="#e2e8f0" strokeWidth="1" />
      ))}

      {BUCKETS_DIAS_CLUSTER.map((b, i) => (
        <text key={`xl-${i}`} x={xCentro(i)} y={H - padB + 16} textAnchor="middle" className="fill-slate-500" style={{ fontSize: '10px' }}>{b.label}</text>
      ))}
      {BUCKETS_VALOR_CLUSTER.map((b, i) => (
        <text key={`yl-${i}`} x={padL - 8} y={yCentro(i) + 3} textAnchor="end" className="fill-slate-500" style={{ fontSize: '10px' }}>{b.label}</text>
      ))}

      {matriz.map((linha, iy) => linha.map((cel, ix) => {
        if (cel.qtd === 0) return null
        const ativa = filtroAtivo && filtroAtivo.ix === ix && filtroAtivo.iy === iy
        const esmaecida = filtroAtivo && !ativa
        const cor = corPorCruzamento(ix, iy)
        return (
          <g
            key={`${ix}-${iy}`}
            onClick={onSlice ? () => onSlice(ix, iy) : undefined}
            className={onSlice ? 'cursor-pointer' : undefined}
            style={{ opacity: esmaecida ? 0.35 : 1, transition: 'opacity .15s' }}
          >
            <circle
              cx={xCentro(ix)} cy={yCentro(iy)} r={raio(cel.qtd)}
              fill={cor} fillOpacity="0.55"
              stroke={ativa ? '#0f172a' : cor}
              strokeWidth={ativa ? 2.5 : 1.5}
            >
              <title>{`${BUCKETS_DIAS_CLUSTER[ix].label} · R$ ${BUCKETS_VALOR_CLUSTER[iy].label} · Quant OS: ${cel.qtd} · Valor total das OS: ${fmtMoeda(cel.valor)}`}</title>
            </circle>
            <text x={xCentro(ix)} y={yCentro(iy) + 3} textAnchor="middle" className="fill-white font-bold pointer-events-none" style={{ fontSize: '10px' }}>{cel.qtd}</text>
          </g>
        )
      }))}
    </svg>
  )
}

const STATUS_LABEL = {
  A:  'A — Em Análise',
  B:  'B — Em processo de consideração',
  C:  'C — Fora de Garantia (aceita)',
  G:  'G — Reivindicação apresentada',
  M:  'M — Aprovação por matriz',
  N:  'N — Análise Subsidiária DAF',
  P:  'P — Enviada para ASI',
  Q:  'Q — Ag. material (peças)',
  R:  'R — Avaliação Subsidiária DAF',
  S:  'S — Processo selecionado',
  T:  'T — Análise escritório DAF',
  U:  'U — Fase de crédito',
  V:  'V — Reembolso calculado',
  W:  'W — Ag. material/informação',
  X:  'X — Pronta análise DAF',
  Y:  'Y — Fase de crédito (conc.)',
  FA: 'F — Financeiro APROVADO',
  FR: 'F — Financeiro RECUSADO',
  Z:  'Z — Processo recusado',
}
const statusLabel = (codigo) => STATUS_LABEL[codigo] || codigo || 'Não informado'

// Mesma regra de Garantias DAF com Garantista: status 'A' fica atrasado quando a OS está fechada
// há mais que "Dias para Digitação" (Regras do Sistema) dias.
function diasDesdeFechamento(g) {
  if (!g.data_fechamento_os) return null
  return Math.floor((new Date() - new Date(g.data_fechamento_os + 'T12:00:00')) / 86400000)
}

// diasDigitacao: número ou função (g) → número (regra do mês do fechamento da OS)
const prazoDigitacao = (g, diasDigitacao) => (typeof diasDigitacao === 'function' ? diasDigitacao(g) : diasDigitacao)

function isDigAtrasada(g, diasDigitacao) {
  if (g.status_codigo !== 'A') return false
  const d = diasDesdeFechamento(g)
  return d !== null && d > prazoDigitacao(g, diasDigitacao)
}

// Classifica cada garantia num dos 5 grupos gerais de status (visão simplificada do dashboard)
function classificarStatus(g, diasDigitacao) {
  if (g.status_codigo === 'A') return isDigAtrasada(g, diasDigitacao) ? 'atrasada' : 'digitar'
  if (g.status_codigo === 'FA') return 'aprovada'
  if (['FR', 'Z'].includes(g.status_codigo)) return 'recusada'
  return 'digitada'
}

// Status detalhado por registro — status 'A' se desdobra pela regra Dias para Digitação.
function statusDetalhado(g, diasDigitacao) {
  if (g.status_codigo !== 'A') return statusLabel(g.status_codigo)
  const n = prazoDigitacao(g, diasDigitacao)
  return isDigAtrasada(g, diasDigitacao)
    ? `A — Digitação Atrasada (>D+${n})`
    : `A — Em fase de digitação (D+${n})`
}

// Cartão KPI em degradê — nível "empresa/total" (o primeiro contato do gestor com a tela).
// rodapeRows: linhas abaixo da quantidade (ex.: Recusas no prazo / fora do prazo), clicáveis.
function StatTileGradient({ icon: Icon, label, value, sub, gradiente, rodapeRows, info }) {
  return (
    <div className={`h-full text-left relative overflow-hidden rounded-2xl p-4 shadow-lg transition-transform bg-gradient-to-br ${gradiente} flex flex-col justify-between`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[9px] font-bold uppercase tracking-wide leading-tight text-white/80 flex items-center gap-1">{label}<BotaoInfo titulo={label} info={info} className="relative z-10 !text-white/70 hover:!text-white" /></p>
        <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center shrink-0">
          <Icon className="h-3.5 w-3.5 text-white" />
        </div>
      </div>
      <div>
        <p className="text-base font-bold text-white leading-none whitespace-nowrap">{value}</p>
        <p className="text-[11px] font-bold text-white/80 mt-2 pt-1.5 border-t border-white/20">{sub}</p>
        {rodapeRows && (
          <div className="mt-2 pt-2 border-t border-white/20 space-y-1">
            {rodapeRows.map(r => (
              <button key={r.label} type="button" onClick={e => { e.stopPropagation(); r.onClick?.() }}
                className={`relative z-10 w-full text-left px-1.5 -mx-1.5 py-0.5 rounded transition-colors ${r.ativo ? 'bg-white/30 ring-1 ring-white' : 'hover:bg-white/15'}`}>
                <span className="block text-[10px] leading-tight text-white/80">{r.label}</span>
                <span className="flex items-center justify-between text-[10px] font-semibold text-white">
                  <span>{r.qtd} OS</span>
                  <span>{fmtMoeda(r.valor)}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

const GRUPOS_STATUS = [
  { key: 'digitar',  label: '1 — Garantia a Digitar',   card: 'A Digitar',                icone: FileText,      gradiente: 'from-amber-400 to-orange-600' },
  { key: 'atrasada', label: '2 — Digitação Atrasada',   card: 'Digitação Atrasada',       icone: AlertTriangle, gradiente: 'from-slate-500 to-slate-700' },
  { key: 'digitada', label: '3 — Garantia Digitada',    card: 'Aguardando Aprovação DAF', icone: Clock,         gradiente: 'from-blue-600 to-indigo-800' },
  { key: 'aprovada', label: '4 — Garantias Aprovadas',  card: 'Aprovada',                 icone: CheckCircle2,  gradiente: 'from-teal-500 to-emerald-700' },
  { key: 'recusada', label: '5 — Garantias Recusadas',  card: 'Recusas',                  icone: XCircle,       gradiente: 'from-red-600 to-rose-800' },
]

// Card de resumo — não é filtrável (mesmo padrão do Controle), só mostra o total consolidado.
function CardTotalAberto({ total, pecas, servicos, geral }) {
  return (
    <div className="h-full rounded-2xl p-4 shadow-lg bg-gradient-to-br from-violet-600 to-purple-800 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[9px] font-bold uppercase tracking-wide leading-tight text-white/80 flex items-center gap-1">Total Aberto<BotaoInfo titulo="Total Aberto" info={INFO.total} className="!text-white/70 hover:!text-white" /></p>
        <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center shrink-0">
          <BarChart2 className="h-3.5 w-3.5 text-white" />
        </div>
      </div>
      {/* Mesmo modelo dos outros cards: valor total em destaque, depois a quantidade */}
      <div>
        <p className="text-base font-bold text-white leading-none whitespace-nowrap">{fmtMoeda(geral)}</p>
        <p className="text-[11px] font-bold text-white/80 mt-2 pt-1.5 border-t border-white/20">Qtde O.S. {total}</p>
        <div className="mt-2 pt-1.5 border-t border-white/20 space-y-1 text-[10px] text-white/80">
          <div className="flex items-center justify-between"><span>Peças</span><span className="font-semibold text-white">{fmtMoeda(pecas)}</span></div>
          <div className="flex items-center justify-between"><span>Serviços</span><span className="font-semibold text-white">{fmtMoeda(servicos)}</span></div>
        </div>
      </div>
    </div>
  )
}

// Indicador "Recusas de garantia" (25/11/2026): % das garantias em aberto (quantidade) que estão em Recusas — mesmo
// medidor meia-lua do Tempo de garantia em aberto, escala 0–100%. Sem meta cadastrada por enquanto (menos é melhor).
function CardRecusasPct({ recusas, total, meta = null }) {
  const pctV = total ? (recusas / total) * 100 : 0
  const temMeta = meta != null && meta > 0
  const f = Math.min(1, pctV / 100)
  const acima = temMeta && pctV > meta
  const cor = !temMeta ? '#be123c' : acima ? '#dc2626' : '#059669'
  const r = 40, cx = 50, cy = 50
  const [ex, ey] = [cx - r * Math.cos(Math.PI * f), cy - r * Math.sin(Math.PI * f)]
  const fmtPct = (v) => `${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
  return (
    <div className="h-full rounded-2xl p-4 shadow-lg bg-white border border-slate-200 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[9px] font-bold uppercase tracking-wide leading-tight text-slate-500 flex items-center gap-1">Recusas de garantia<BotaoInfo titulo="Recusas de garantia" info={INFO.recusasPct} /></p>
        <div className="w-7 h-7 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
          <XCircle className="h-3.5 w-3.5 text-rose-600" />
        </div>
      </div>
      <div className="flex flex-col items-center">
        <svg viewBox="0 0 100 58" className="w-36 h-[84px]">
          <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`} fill="none" stroke="#e2e8f0" strokeWidth="9" strokeLinecap="round" />
          {f > 0 && <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${ex} ${ey}`} fill="none" stroke={cor} strokeWidth="9" strokeLinecap="round" />}
          {temMeta && (() => {
            const a = Math.PI * (1 - Math.min(1, meta / 100))
            return <line x1={cx + (r - 6) * Math.cos(a)} y1={cy - (r - 6) * Math.sin(a)} x2={cx + (r + 6) * Math.cos(a)} y2={cy - (r + 6) * Math.sin(a)}
              stroke="#475569" strokeOpacity="0.7" strokeWidth="0.8" />
          })()}
          <text x="50" y="47" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0f172a">{fmtPct(pctV)}</text>
        </svg>
        <p className="text-[10px] font-semibold text-slate-500 -mt-1">{recusas} de {total} O.S.</p>
      </div>
      <p className={`text-[11px] font-bold mt-2 pt-1.5 border-t border-slate-100 text-center ${!temMeta ? 'text-slate-400' : acima ? 'text-red-600' : 'text-emerald-600'}`}>
        {temMeta ? `Meta ${fmtPct(meta)}` : 'Sem meta cadastrada'}
      </p>
    </div>
  )
}

// Indicador "Tempo de garantia em aberto": média de dias (criação da O.S. até hoje) num medidor meia-lua.
// Meta do mês atual (ou anual) de gar_metas_tempo_aberto — verde até a meta, vermelho acima; risco = meta.
function CardTempoAberto({ media, qtd, meta }) {
  const temMeta = meta != null && meta > 0
  const escala = Math.max(temMeta ? meta * 2 : 0, media * 1.1, 1)
  const pct = Math.min(1, media / escala)
  const acima = temMeta && media > meta
  const cor = !temMeta ? '#7c3aed' : acima ? '#dc2626' : '#059669'
  const r = 40, cx = 50, cy = 50
  const ponto = (f) => [cx - r * Math.cos(Math.PI * f), cy - r * Math.sin(Math.PI * f)]
  const [ex, ey] = ponto(pct)
  const fmtDias = (v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })
  const metaF = temMeta ? meta / escala : null
  return (
    <div className="h-full rounded-2xl p-4 shadow-lg bg-white border border-slate-200 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[9px] font-bold uppercase tracking-wide leading-tight text-slate-500 flex items-center gap-1">Tempo de garantia em aberto<BotaoInfo titulo="Tempo de garantia em aberto" info={INFO.tempo} /></p>
        <div className="w-7 h-7 rounded-full bg-violet-100 flex items-center justify-center shrink-0">
          <Clock className="h-3.5 w-3.5 text-violet-600" />
        </div>
      </div>
      <div className="flex flex-col items-center">
        <svg viewBox="0 0 100 58" className="w-36 h-[84px]">
          <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`} fill="none" stroke="#e2e8f0" strokeWidth="9" strokeLinecap="round" />
          {pct > 0 && <path d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${ex} ${ey}`} fill="none" stroke={cor} strokeWidth="9" strokeLinecap="round" />}
          {temMeta && (() => {
            const a = Math.PI * (1 - metaF)
            return <line x1={cx + (r - 6) * Math.cos(a)} y1={cy - (r - 6) * Math.sin(a)} x2={cx + (r + 6) * Math.cos(a)} y2={cy - (r + 6) * Math.sin(a)}
              stroke="#475569" strokeOpacity="0.7" strokeWidth="0.8" />
          })()}
          <text x="50" y="47" textAnchor="middle" fontSize="13" fontWeight="700" fill="#0f172a">{fmtDias(media)}</text>
        </svg>
        <p className="text-[10px] font-semibold text-slate-500 -mt-1">dias em média</p>
      </div>
      <p className={`text-[11px] font-bold mt-2 pt-1.5 border-t border-slate-100 text-center ${!temMeta ? 'text-slate-400' : acima ? 'text-red-600' : 'text-emerald-600'}`}>
        {temMeta ? `Meta ${fmtDias(meta)} dias` : 'Sem meta cadastrada'}
      </p>
    </div>
  )
}

// Dashboard "Garantias em Aberto (Encerradas)" — cards por grupo de status, tabela pivot
// Status × Mês/Ano com drill-down (Tipo de OS → Status Atual) e tabela de detalhamento por OS.
export default function GarantiasAbertoDashboard({ onLastModified }) {
  // Empresas do usuário (inclusive em "Visualizar como")
  const { filtrosEmpresa } = useEmpresasGarantias({ porCasa: true })
  const [dados, setDados] = useState([])
  // Dia em que cada garantia Aprovada (FA) foi aprovada — linhas No prazo / Fora do prazo de faturar
  const datasAprovacao = useDatasAprovacao(dados)
  const [diasDigitacaoGeral, setDiasDigitacao] = useState(14)
  const [diasRecusa, setDiasRecusa] = useState(15)
  const [diasFaturar, setDiasFaturar] = useState(2)
  const [diasSolucao, setDiasSolucao] = useState(14)
  const [diasSolucaoPorTipo, setDiasSolucaoPorTipo] = useState({})
  // Regras por mês (gar_regras_mes): cada OS usa a do mês em que a contagem começa; mês vazio = geral
  const [regrasMes, setRegrasMes] = useState({})
  useEffect(() => {
    apiService.getConfiguracoesGarantias().then(cfg => {
      setDiasDigitacao(cfg?.dias_digitacao ?? 14)
      setDiasRecusa(cfg?.dias_recusa ?? 15)
      setDiasFaturar(cfg?.dias_faturar ?? 2)
      setDiasSolucao(cfg?.dias_solucao ?? 14)
      setDiasSolucaoPorTipo(cfg?.dias_solucao_por_tipo ?? {})
    }).catch(() => {})
    carregarRegrasMes().then(setRegrasMes)
  }, [])
  // Prazo de digitação de cada OS (mês do fechamento) — passado no lugar do número às funções de status
  const diasDigitacao = useCallback(
    (g) => regraDoMes(regrasMes, 'dias_digitacao', g.data_fechamento_os, diasDigitacaoGeral),
    [regrasMes, diasDigitacaoGeral]
  )
  const recusaDe = (g) => regraDoMes(regrasMes, 'dias_recusa', g.data_final_avaliacao || g.data_sg, diasRecusa)

  // Aguardando Aprovação DAF — mesma regra do Controle: dias desde a digitação (criado_em)
  // contra o prazo de solução do mês da digitação (tipo no mês → geral do mês → tipo geral → geral).
  const prazoSolucao = (g) => prazoSolucaoDoMes(regrasMes, g.tipo_os_sigla, g.criado_em, diasSolucaoPorTipo, diasSolucao)
  const situacaoPrazoSolucao = (g) => {
    const dias = g.criado_em ? Math.floor((new Date() - new Date(g.criado_em)) / 86400000) : 0
    return dias < prazoSolucao(g) ? 'prazo' : 'fora'
  }
  // Situação de prazo de um card que tem linhas No prazo / Fora do prazo
  // Aprovada: prazo para faturar, contado do dia em que virou FA (regra do mês desse dia)
  const faturarDe = (g) => regraDoMes(regrasMes, 'dias_faturar', datasAprovacao.get(g.id), diasFaturar)
  const situacaoPrazoDoGrupo = (grupo, g) =>
    grupo === 'recusada' ? situacaoPrazoRecusa(g, recusaDe(g))
      : grupo === 'aprovada' ? situacaoFaturamento(datasAprovacao.get(g.id), faturarDe(g))
      : situacaoPrazoSolucao(g)
  const [loading, setLoading] = useState(true)
  const [encerradaLastModified, setEncerradaLastModified] = useState(null)

  const [filtroGrupo, setFiltroGrupo] = useState(null) // null | 'digitar' | 'atrasada' | 'digitada' | 'aprovada' | 'recusada' — card selecionado
  const toggleFiltroGrupo = (key) => setFiltroGrupo(prev => prev === key ? null : key)
  // '<grupo>_prazo' / '<grupo>_fora' = linhas No prazo / Fora do prazo dos cards
  // Aguardando Aprovação DAF (digitada) e Recusas (recusada)
  const [grupoDoFiltro, prazoDoFiltro] = (filtroGrupo || '').split('_')
  // Card único "A Digitar" (chave 'digitacao') = grupos digitar + atrasada; as linhas dele filtram cada um
  // Cards que juntam grupos: A Digitar (digitar + atrasada) e Em andamento (digitada + aprovada, 25/11/2026)
  const gruposDaChave = (k) => (k === 'digitacao' ? ['digitar', 'atrasada'] : k === 'andamento' ? ['digitada', 'aprovada'] : [k])
  const casaGrupo = (g) => {
    if (!gruposDaChave(grupoDoFiltro).includes(classificarStatus(g, diasDigitacao))) return false
    return prazoDoFiltro ? situacaoPrazoDoGrupo(grupoDoFiltro, g) === prazoDoFiltro : true
  }
  const [filtroStatusShc, setFiltroStatusShc] = useState(null) // texto do Status SHC clicado na tabela de detalhamento
  const toggleFiltroStatusShc = (texto) => setFiltroStatusShc(prev => prev === texto ? null : texto)
  const [filtroEmpresa, setFiltroEmpresa] = useState(null) // fatia clicada no donut "por Empresa"
  const toggleFiltroEmpresa = (label) => setFiltroEmpresa(prev => prev === label ? null : label)
  const [filtroTipo, setFiltroTipo] = useState(null) // fatia clicada no donut "por Tipo de Garantia"
  const toggleFiltroTipo = (label) => setFiltroTipo(prev => prev === label ? null : label)
  const [filtroCluster, setFiltroCluster] = useState(null) // { ix, iy } — cruzamento dias × valor selecionado no cluster map
  const toggleFiltroCluster = (ix, iy) => setFiltroCluster(prev => (prev && prev.ix === ix && prev.iy === iy) ? null : { ix, iy })
  // Tabela "Status das Garantias": status (código) e período (mês/ano de criação da OS) clicados
  const [filtroStatusCod, setFiltroStatusCod] = useState(null)
  const [filtroPeriodo, setFiltroPeriodo] = useState(null) // { ano, mes } — mes null = ano inteiro
  const mesmoPeriodo = (a, b) => (!a && !b) || (!!a && !!b && a.ano === b.ano && a.mes === b.mes)
  // Clique numa célula da tabela de Status: aplica grupo/status/tipo + período juntos; clicar de novo
  // na mesma célula limpa a seleção.
  // A célula fica realçada quando os filtros ativos são exatamente os dela.
  const celulaAtiva = (sel) =>
    (sel.grupo || null) === filtroGrupo
    && (sel.statusCod || null) === filtroStatusCod
    && mesmoPeriodo(sel.periodo || null, filtroPeriodo)
    && (!sel.tipo || sel.tipo === filtroTipo)
  const clicarCelulaStatus = (sel) => {
    if (celulaAtiva(sel)) {
      setFiltroGrupo(null); setFiltroStatusCod(null); setFiltroPeriodo(null)
      if (sel.tipo) setFiltroTipo(null)
      return
    }
    setFiltroGrupo(sel.grupo || null)
    setFiltroStatusCod(sel.statusCod || null)
    setFiltroPeriodo(sel.periodo || null)
    if (sel.tipo) setFiltroTipo(sel.tipo)
  }
  const periodoDe = (g) => {
    if (!g.data_abertura_os) return null
    const d = new Date(g.data_abertura_os + 'T12:00:00')
    return { ano: d.getFullYear(), mes: d.getMonth() }
  }

  // Dias = desde a Data de Abertura da OS até hoje.
  const clusterOf = (g) => {
    if (!g.data_abertura_os) return null
    const hojeISO = new Date().toISOString().slice(0, 10)
    const dias = diffDias(g.data_abertura_os, hojeISO)
    const valor = Number(g.valor_pecas || 0) + Number(g.valor_servicos || 0)
    return { ix: indiceFaixa(dias, BUCKETS_DIAS_CLUSTER), iy: indiceFaixa(valor, BUCKETS_VALOR_CLUSTER) }
  }

  // Cross-filtro: aplica grupo + empresa + tipo + cluster, com opção de pular um deles (usado
  // pelos próprios gráficos/tabelas, pra fatia/bolha/card clicado não desaparecer do que o originou).
  const aplicarFiltrosAberto = (rows, { pularGrupo, pularEmpresa, pularTipo, pularCluster } = {}) => {
    if (filtroStatusCod) rows = rows.filter(g => (g.status_codigo || '—') === filtroStatusCod)
    if (filtroPeriodo) rows = rows.filter(g => {
      const p = periodoDe(g)
      return !!p && p.ano === filtroPeriodo.ano && (filtroPeriodo.mes === null || p.mes === filtroPeriodo.mes)
    })
    let out = (!pularGrupo && filtroGrupo) ? rows.filter(casaGrupo) : rows
    if (!pularEmpresa && filtroEmpresa) out = out.filter(g => (g.empresa_nome || 'Não informado') === filtroEmpresa)
    if (!pularTipo && filtroTipo) out = out.filter(g => (g.tipo_garantia_descricao?.trim() || 'Não informado') === filtroTipo)
    if (!pularCluster && filtroCluster) out = out.filter(g => {
      const c = clusterOf(g)
      return c && c.ix === filtroCluster.ix && c.iy === filtroCluster.iy
    })
    return out
  }

  useEffect(() => {
    setLoading(true)
    apiService.getGarantias({ ...filtrosEmpresa, status_not_in: ['E', 'F'] })
      .then(setDados)
      .catch(() => setDados([]))
      .finally(() => setLoading(false))
  }, [filtrosEmpresa])

  // Data de modificação do arquivo-fonte (ROF001_OSAberta_Excel <ano>) — só para referência,
  // os dados exibidos aqui vêm do Supabase (importados previamente), não ao vivo do arquivo.
  useEffect(() => {
    const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    fetch(`${BACKEND_URL}/api/garantias/sharepoint/encerrada`)
      .then(r => r.ok ? r.json() : {})
      .then(data => setEncerradaLastModified(data.lastModified ?? null))
      .catch(() => {})
  }, [])

  useEffect(() => { onLastModified?.(encerradaLastModified) }, [encerradaLastModified, onLastModified])

  // Clique num "Status SHC" da tabela de detalhamento filtra cards, tabela pivot e a própria tabela.
  const dadosBaseShc = useMemo(
    () => filtroStatusShc ? dados.filter(g => statusDetalhado(g, diasDigitacao) === filtroStatusShc) : dados,
    [dados, filtroStatusShc, diasDigitacao]
  )

  // Link da Matriz de KPIs (?loja=CAMPO GRANDE): abre com a fatia da empresa marcada (14/11/2026).
  const empresasNosDados = useMemo(() => [...new Set(dados.map(g => g.empresa_nome || 'Não informado'))], [dados])
  useEmpresaDoLink(empresasNosDados, setFiltroEmpresa)

  // Base da tabela "Status das Garantias" — reflete empresa/tipo/cluster, mas NÃO o próprio
  // grupo (os cards e a tabela pivot mostram o total de TODOS os grupos; o grupo só controla
  // quais linhas ficam visíveis, via gruposExibidos).
  const dadosSemGrupo = useMemo(
    () => aplicarFiltrosAberto(dadosBaseShc, { pularGrupo: true }),
    [dadosBaseShc, filtroEmpresa, filtroTipo, filtroCluster, filtroStatusCod, filtroPeriodo]
  )

  // Meses (ano+mês) presentes nos dados, com base na Data de Criação da OS
  const meses = useMemo(() => {
    const map = new Map()
    for (const g of dadosSemGrupo) {
      if (!g.data_abertura_os) continue
      const d = new Date(g.data_abertura_os + 'T12:00:00')
      const ano = d.getFullYear(), mes = d.getMonth()
      map.set(`${ano}-${mes}`, { ano, mes })
    }
    return [...map.values()].sort((a, b) => a.ano - b.ano || a.mes - b.mes)
  }, [dadosSemGrupo])

  const anos = useMemo(() => [...new Set(meses.map(m => m.ano))].sort((a, b) => a - b), [meses])
  const mesesPorAno = useMemo(() => {
    const map = {}
    for (const ano of anos) map[ano] = meses.filter(m => m.ano === ano)
    return map
  }, [anos, meses])

  // pivot[grupoKey][`ano-mes`] = { qtd, valor } · pivot[grupoKey].total = { qtd, valor }
  const pivot = useMemo(() => {
    const p = {}
    for (const grp of GRUPOS_STATUS) p[grp.key] = { total: { qtd: 0, valor: 0 } }
    for (const g of dadosSemGrupo) {
      if (!g.data_abertura_os) continue
      const grpKey = classificarStatus(g, diasDigitacao)
      const d = new Date(g.data_abertura_os + 'T12:00:00')
      const chave = `${d.getFullYear()}-${d.getMonth()}`
      const valor = Number(g.valor_pecas || 0) + Number(g.valor_servicos || 0)
      if (!p[grpKey][chave]) p[grpKey][chave] = { qtd: 0, valor: 0 }
      p[grpKey][chave].qtd += 1
      p[grpKey][chave].valor += valor
      p[grpKey].total.qtd += 1
      p[grpKey].total.valor += valor
    }
    return p
  }, [dadosSemGrupo, diasDigitacao])

  const totalAno = (grpKey, ano) =>
    (mesesPorAno[ano] || []).reduce((acc, m) => {
      const cel = pivot[grpKey][`${m.ano}-${m.mes}`]
      if (cel) { acc.qtd += cel.qtd; acc.valor += cel.valor }
      return acc
    }, { qtd: 0, valor: 0 })

  // Resumo consolidado (não filtrável) — total de OS em aberto, distintas e por peças/serviços.
  // Tempo de garantia em aberto: média de dias (criação da O.S. até hoje) das O.S. do card Total Aberto
  const tempoAbertoStats = useMemo(() => {
    const hoje = new Date()
    const dias = dadosBaseShc.filter(g => g.data_abertura_os)
      .map(g => Math.max(0, Math.floor((hoje - new Date(g.data_abertura_os + 'T12:00:00')) / 86400000)))
    return { qtd: dias.length, media: dias.length ? dias.reduce((a, b) => a + b, 0) / dias.length : 0 }
  }, [dadosBaseShc])
  // Meta do mês atual (mes 1..12) ou anual (mes 0) — engrenagem → Meta — Tempo de garantia em aberto
  const [metaTempo, setMetaTempo] = useState(null)
  useEffect(() => {
    const hoje = new Date()
    apiService.getGarMetasTempoAno(hoje.getFullYear())
      .then(lista => {
        const doMes = lista.find(r => r.mes === hoje.getMonth() + 1)?.meta_dias
        const anual = lista.find(r => r.mes === 0)?.meta_dias
        const v = doMes ?? anual
        setMetaTempo(v != null ? Number(v) : null)
      })
      .catch(() => setMetaTempo(null))
  }, [])
  // Meta do mês atual (ou anual) das Recusas de garantia — mesma janela da engrenagem (gar_metas_recusas_pct)
  const [metaRecusas, setMetaRecusas] = useState(null)
  useEffect(() => {
    const hoje = new Date()
    apiService.getGarMetasRecusasAno(hoje.getFullYear())
      .then(lista => {
        const v = lista.find(r => r.mes === hoje.getMonth() + 1)?.meta_pct ?? lista.find(r => r.mes === 0)?.meta_pct
        setMetaRecusas(v != null ? Number(v) : null)
      })
      .catch(() => setMetaRecusas(null))
  }, [])

  const totalAbertoStats = useMemo(() => {
    const pecas = dadosBaseShc.reduce((s, g) => s + Number(g.valor_pecas || 0), 0)
    const servicos = dadosBaseShc.reduce((s, g) => s + Number(g.valor_servicos || 0), 0)
    return { total: dadosBaseShc.length, pecas, servicos, geral: pecas + servicos }
  }, [dadosBaseShc])


  // Card selecionado filtra as linhas exibidas na tabela (e gráficos) abaixo dos cards.
  const gruposExibidos = grupoDoFiltro ? GRUPOS_STATUS.filter(g => gruposDaChave(grupoDoFiltro).includes(g.key)) : GRUPOS_STATUS
  // Texto do prazo de digitação (um só, ou a faixa quando as O.S. caem em meses com regras diferentes)
  const digitacaoTexto = textoFaixaDias(dadosSemGrupo.filter(g => g.status_codigo === 'A').map(g => diasDigitacao(g)), regraDoMes(regrasMes, 'dias_digitacao', new Date(), diasDigitacaoGeral))
  // Cards do topo: A Digitar e Digitação Atrasada viram um card só, com as duas linhas embaixo
  const CARDS_TOPO = [
    { key: 'digitacao', card: 'A Digitar', icone: FileText, gradiente: 'from-amber-400 to-orange-600', grupos: ['digitar', 'atrasada'] },
    // Aguardando Aprovação DAF + Aprovada = um card só "Em andamento", só com valor total e quantidade (25/11/2026)
    { key: 'andamento', card: 'Em andamento', icone: Clock, gradiente: 'from-blue-600 to-indigo-800', grupos: ['digitada', 'aprovada'] },
    ...GRUPOS_STATUS.filter(g => !['digitar', 'atrasada', 'digitada', 'aprovada'].includes(g.key)).map(g => ({ ...g, grupos: [g.key] })),
  ]
  const totalCard = (c) => c.grupos.reduce((acc, k) => ({ qtd: acc.qtd + pivot[k].total.qtd, valor: acc.valor + pivot[k].total.valor }), { qtd: 0, valor: 0 })
  const rodapeCard = (c) => c.key === 'andamento' ? null : c.key !== 'digitacao' ? rodapePrazo(c.key) : [
    { label: `Em digitação (até ${digitacaoTexto})`, qtd: pivot.digitar.total.qtd, valor: pivot.digitar.total.valor, onClick: () => toggleFiltroGrupo('digitar'), ativo: filtroGrupo === 'digitar' },
    { label: `Digitação atrasada (+ de ${digitacaoTexto})`, qtd: pivot.atrasada.total.qtd, valor: pivot.atrasada.total.valor, onClick: () => toggleFiltroGrupo('atrasada'), ativo: filtroGrupo === 'atrasada' },
  ]

  const dadosExibidos = useMemo(
    () => aplicarFiltrosAberto(dadosBaseShc),
    [dadosBaseShc, filtroGrupo, filtroEmpresa, filtroTipo, filtroCluster, diasDigitacao, diasRecusa, diasSolucao, diasSolucaoPorTipo, regrasMes, filtroStatusCod, filtroPeriodo]
  )

  // Cards Aguardando Aprovação DAF e Recusas: no prazo / fora do prazo (mesma base dos cards)
  const prazosPorGrupo = useMemo(() => {
    const novo = () => ({ prazo: { qtd: 0, valor: 0 }, fora: { qtd: 0, valor: 0 } })
    const out = { digitada: novo(), aprovada: novo(), recusada: novo() }
    for (const g of dadosSemGrupo) {
      const grupo = classificarStatus(g, diasDigitacao)
      if (!out[grupo]) continue
      const s = out[grupo][situacaoPrazoDoGrupo(grupo, g)]
      s.qtd += 1
      s.valor += Number(g.valor_pecas || 0) + Number(g.valor_servicos || 0)
    }
    return out
  }, [dadosSemGrupo, diasDigitacao, diasRecusa, diasSolucao, diasSolucaoPorTipo, regrasMes, datasAprovacao, diasFaturar]) // eslint-disable-line react-hooks/exhaustive-deps
  const faturarTexto = textoFaixaDias(dadosSemGrupo.filter(g => g.status_codigo === 'FA').map(faturarDe), regraDoMes(regrasMes, 'dias_faturar', new Date(), diasFaturar))

  // Texto do prazo de solução: um só quando todas as OS do card têm o mesmo; senão a faixa.
  const prazoSolucaoTexto = useMemo(
    () => textoFaixaDias(dadosSemGrupo.filter(g => classificarStatus(g, diasDigitacao) === 'digitada').map(prazoSolucao), regraDoMes(regrasMes, 'dias_solucao', new Date(), diasSolucao)),
    [dadosSemGrupo, diasDigitacao, diasSolucao, diasSolucaoPorTipo, regrasMes] // eslint-disable-line react-hooks/exhaustive-deps
  )
  // Idem para o prazo de recusa (mês da Data Final Avaliação)
  const recusaTexto = useMemo(
    () => textoFaixaDias(dadosSemGrupo.filter(g => classificarStatus(g, diasDigitacao) === 'recusada').map(recusaDe), regraDoMes(regrasMes, 'dias_recusa', new Date(), diasRecusa)),
    [dadosSemGrupo, diasDigitacao, diasRecusa, regrasMes] // eslint-disable-line react-hooks/exhaustive-deps
  )

  const rodapePrazo = (grupo) => {
    const p = prazosPorGrupo[grupo]
    if (!p) return null
    const [lblPrazo, lblFora] = grupo === 'recusada'
      ? [`No prazo (até ${recusaTexto})`, `Fora do prazo (+ de ${recusaTexto})`]
      : [`Dentro do prazo (${prazoSolucaoTexto})`, 'Fora do prazo']
    return [
      { label: lblPrazo, ...p.prazo, onClick: () => toggleFiltroGrupo(`${grupo}_prazo`), ativo: filtroGrupo === `${grupo}_prazo` },
      { label: lblFora, ...p.fora, onClick: () => toggleFiltroGrupo(`${grupo}_fora`), ativo: filtroGrupo === `${grupo}_fora` },
    ]
  }

  // Base do cluster map: reflete os OUTROS filtros ativos, mas não o próprio cruzamento
  // selecionado — assim todas as bolhas continuam visíveis (uma delas realçada).
  const dadosClusterAberto = useMemo(() => {
    const base = aplicarFiltrosAberto(dadosBaseShc, { pularCluster: true })
    const hojeISO = new Date().toISOString().slice(0, 10)
    return base.map(g => ({
      dias: g.data_abertura_os ? diffDias(g.data_abertura_os, hojeISO) : null,
      valor: Number(g.valor_pecas || 0) + Number(g.valor_servicos || 0),
    }))
  }, [dadosBaseShc, filtroGrupo, filtroEmpresa, filtroTipo, filtroStatusCod, filtroPeriodo])

  const somaGrupos = (fn) => gruposExibidos.reduce((acc, g) => {
    const r = fn(g.key)
    acc.qtd += r.qtd; acc.valor += r.valor
    return acc
  }, { qtd: 0, valor: 0 })

  // Donut "OS por Empresa — por Valor" — base exclui o próprio filtro de empresa (cross-filtro).
  const porEmpresaValorDonut = useMemo(() => {
    const base = aplicarFiltrosAberto(dadosBaseShc, { pularEmpresa: true })
    const map = new Map()
    for (const g of base) {
      const emp = g.empresa_nome || 'Não informado'
      if (!map.has(emp)) map.set(emp, { label: emp, qtd: 0, valor: 0 })
      const e = map.get(emp)
      e.qtd += 1
      e.valor += Number(g.valor_pecas || 0) + Number(g.valor_servicos || 0)
    }
    return paraDonut([...map.values()].sort((a, b) => b.valor - a.valor))
  }, [dadosBaseShc, filtroGrupo, filtroTipo, filtroCluster, filtroStatusCod, filtroPeriodo])

  // Donut "OS por Tipo de Garantia — por Quantidade" — base exclui o próprio filtro de tipo.
  const porTipoQtdDonut = useMemo(() => {
    const base = aplicarFiltrosAberto(dadosBaseShc, { pularTipo: true })
    const map = new Map()
    for (const g of base) {
      const tipo = g.tipo_garantia_descricao?.trim() || 'Não informado'
      if (!map.has(tipo)) map.set(tipo, { label: tipo, qtd: 0, valor: 0 })
      const e = map.get(tipo)
      e.qtd += 1
      e.valor += Number(g.valor_pecas || 0) + Number(g.valor_servicos || 0)
    }
    return paraDonut([...map.values()].sort((a, b) => b.qtd - a.qtd).map(t => ({ label: t.label, valor: t.qtd, valorMonetario: t.valor })))
  }, [dadosBaseShc, filtroGrupo, filtroEmpresa, filtroCluster, filtroStatusCod, filtroPeriodo])

  // ── Tabela de detalhamento (uma linha por OS) ──────────────────────────
  const [sortCol, setSortCol] = useState('data_abertura_os')
  const [sortDir, setSortDir] = useState('asc')
  const handleSortDetalhe = (col) => {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortCol(col); setSortDir('asc') }
  }

  // Modal "Visualizar" — Data SG, Nº SG, Status Geral, Status SHC e Resposta SHC saíram da
  // tabela (deixavam ela larga demais) e agora só aparecem aqui, sob demanda.
  const [modalVisualizarAberto, setModalVisualizarAberto] = useState(false)
  const [itemVisualizado, setItemVisualizado] = useState(null)
  const abrirVisualizar = (row) => { setItemVisualizado(row); setModalVisualizarAberto(true) }

  const linhasDetalhe = useMemo(() => {
    const hojeISO = new Date().toISOString().slice(0, 10)
    return dadosExibidos.map(g => ({
      id: g.id,
      empresa_nome: g.empresa_nome || '',
      numero_os: g.numero_os || '',
      cliente: g.cliente || '',
      tipo_garantia_descricao: g.tipo_garantia_descricao || '',
      data_abertura_os: g.data_abertura_os || '',
      data_fechamento_os: g.data_fechamento_os || '',
      vlr_total: Number(g.valor_pecas || 0) + Number(g.valor_servicos || 0),
      data_sg: g.data_sg || '',
      dias: g.data_abertura_os ? diffDias(g.data_abertura_os, hojeISO) : null,
      numero_sg: g.numero_sg || '',
      status_geral: GRUPOS_STATUS.find(gr => gr.key === classificarStatus(g, diasDigitacao))?.label || '',
      status_shc: statusDetalhado(g, diasDigitacao),
      resposta_shc: g.resposta_shc || '',
    }))
  }, [dadosExibidos, diasDigitacao])

  const linhasOrdenadas = useMemo(() => {
    const arr = [...linhasDetalhe]
    arr.sort((a, b) => {
      const va = a[sortCol], vb = b[sortCol]
      if (typeof va === 'number' || typeof vb === 'number') {
        const na = va ?? -Infinity, nb = vb ?? -Infinity
        return sortDir === 'asc' ? na - nb : nb - na
      }
      const cmp = String(va || '').localeCompare(String(vb || ''), 'pt-BR', { numeric: true })
      return sortDir === 'asc' ? cmp : -cmp
    })
    return arr
  }, [linhasDetalhe, sortCol, sortDir])

  const COLUNAS_DETALHE = [
    { key: 'empresa_nome',           label: 'Empresas Fantasia' },
    { key: 'numero_os',              label: 'OS' },
    { key: 'cliente',                label: 'Proprietário Veículo' },
    { key: 'tipo_garantia_descricao', label: 'Tipo de OS' },
    { key: 'data_abertura_os',       label: 'Data Criação', tipo: 'data' },
    { key: 'data_fechamento_os',     label: 'Fechado', tipo: 'data' },
    { key: 'vlr_total',              label: 'Vlr Total', tipo: 'moeda' },
    { key: 'dias',                   label: 'Dias', tipo: 'numero' },
  ]

  // pivotShc[grupoKey][statusCodigo][`ano-mes`] = { qtd, valor } · pivotShc[grupoKey][statusCodigo].total
  const pivotShc = useMemo(() => {
    const p = {}
    for (const grp of GRUPOS_STATUS) p[grp.key] = {}
    for (const g of dadosSemGrupo) {
      if (!g.data_abertura_os) continue
      const grpKey = classificarStatus(g, diasDigitacao)
      const statusCod = g.status_codigo || '—'
      const d = new Date(g.data_abertura_os + 'T12:00:00')
      const chave = `${d.getFullYear()}-${d.getMonth()}`
      const valor = Number(g.valor_pecas || 0) + Number(g.valor_servicos || 0)
      if (!p[grpKey][statusCod]) p[grpKey][statusCod] = { total: { qtd: 0, valor: 0 } }
      if (!p[grpKey][statusCod][chave]) p[grpKey][statusCod][chave] = { qtd: 0, valor: 0 }
      p[grpKey][statusCod][chave].qtd += 1
      p[grpKey][statusCod][chave].valor += valor
      p[grpKey][statusCod].total.qtd += 1
      p[grpKey][statusCod].total.valor += valor
    }
    return p
  }, [dadosSemGrupo, diasDigitacao])

  const totalAnoShc = (grpKey, statusCod, ano) =>
    (mesesPorAno[ano] || []).reduce((acc, m) => {
      const cel = pivotShc[grpKey][statusCod]?.[`${m.ano}-${m.mes}`]
      if (cel) { acc.qtd += cel.qtd; acc.valor += cel.valor }
      return acc
    }, { qtd: 0, valor: 0 })

  // pivotTipoDentro[grupoKey][statusCodigo][tipoOS][`ano-mes`] = { qtd, valor } · .total
  const pivotTipoDentro = useMemo(() => {
    const p = {}
    for (const grp of GRUPOS_STATUS) p[grp.key] = {}
    for (const g of dadosSemGrupo) {
      if (!g.data_abertura_os) continue
      const grpKey = classificarStatus(g, diasDigitacao)
      const statusCod = g.status_codigo || '—'
      const tipo = g.tipo_garantia_descricao?.trim() || 'Não informado'
      const d = new Date(g.data_abertura_os + 'T12:00:00')
      const chave = `${d.getFullYear()}-${d.getMonth()}`
      const valor = Number(g.valor_pecas || 0) + Number(g.valor_servicos || 0)
      if (!p[grpKey][statusCod]) p[grpKey][statusCod] = {}
      if (!p[grpKey][statusCod][tipo]) p[grpKey][statusCod][tipo] = { total: { qtd: 0, valor: 0 } }
      if (!p[grpKey][statusCod][tipo][chave]) p[grpKey][statusCod][tipo][chave] = { qtd: 0, valor: 0 }
      p[grpKey][statusCod][tipo][chave].qtd += 1
      p[grpKey][statusCod][tipo][chave].valor += valor
      p[grpKey][statusCod][tipo].total.qtd += 1
      p[grpKey][statusCod][tipo].total.valor += valor
    }
    return p
  }, [dadosSemGrupo, diasDigitacao])

  const totalAnoTipoDentro = (grpKey, statusCod, tipo, ano) =>
    (mesesPorAno[ano] || []).reduce((acc, m) => {
      const cel = pivotTipoDentro[grpKey][statusCod]?.[tipo]?.[`${m.ano}-${m.mes}`]
      if (cel) { acc.qtd += cel.qtd; acc.valor += cel.valor }
      return acc
    }, { qtd: 0, valor: 0 })

  const [gruposExpandidos, setGruposExpandidos] = useState(new Set())
  const toggleGrupo = (key) => setGruposExpandidos(prev => {
    const next = new Set(prev)
    next.has(key) ? next.delete(key) : next.add(key)
    return next
  })

  const [tiposExpandidos, setTiposExpandidos] = useState(new Set())
  const toggleTipo = (key) => setTiposExpandidos(prev => {
    const next = new Set(prev)
    next.has(key) ? next.delete(key) : next.add(key)
    return next
  })

  // Colunas de mês por Ano — retraídas mostram só o total do ano. Fechados por padrão
  // (Set vazio = nenhum ano expandido) sempre que a aba é aberta.
  const [anosExpandidos, setAnosExpandidos] = useState(new Set())
  const toggleAno = (ano) => setAnosExpandidos(prev => {
    const next = new Set(prev)
    next.has(ano) ? next.delete(ano) : next.add(ano)
    return next
  })
  const mesesVisiveis = (ano) => anosExpandidos.has(ano) ? mesesPorAno[ano] : []

  // Par de células (OS | Total) da tabela de Status: clicável quando tem valor, realçada quando selecionada.
  const celulasStatus = (sel, cel, clsBase, { borda = 'border-l border-slate-200' } = {}) => {
    const ativa = celulaAtiva(sel)
    const clicavel = !!cel?.qtd
    const cls = `${clsBase} ${clicavel ? 'cursor-pointer hover:bg-violet-50' : ''} ${ativa ? '!bg-violet-100 !text-violet-800 font-bold' : ''}`
    const onClick = clicavel ? () => clicarCelulaStatus(sel) : undefined
    return (
      <>
        <td onClick={onClick} className={`p-2 text-right ${borda} ${cls}`}>{cel?.qtd || ''}</td>
        <td onClick={onClick} className={`p-2 text-right whitespace-nowrap ${cls}`}>{cel?.qtd ? fmtMoeda(cel.valor) : ''}</td>
      </>
    )
  }

  if (loading) {
    return (
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-16 flex flex-col items-center gap-3 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin" />
        <p className="text-xs">Carregando dados...</p>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* CARDS — nível empresa/total, clicáveis, filtram a tabela abaixo */}
      <div className="grid grid-cols-6 gap-4">{/* A Digitar, Em andamento, Recusas, Total Aberto, Tempo e % Recusas */}
        {CARDS_TOPO.map(grp => (
          <div key={grp.key} className={`h-full relative transition-all hover:shadow-xl ${grupoDoFiltro && grupoDoFiltro !== grp.key && !grp.grupos.includes(grupoDoFiltro) ? 'opacity-50' : ''} ${filtroGrupo === grp.key ? 'ring-2 ring-violet-500 rounded-2xl' : ''}`}>
            <StatTileGradient
              icon={grp.icone}
              label={grp.card}
              info={INFO[grp.key]}
              value={fmtMoeda(totalCard(grp).valor)}
              sub={`Qtde O.S. ${totalCard(grp).qtd}`}
              gradiente={grp.gradiente}
              /* Cards só com valor total e quantidade (25/11/2026) — as linhas de prazo ficam nos 3 gráficos abaixo */
            />
            <button type="button" onClick={() => toggleFiltroGrupo(grp.key)} className="absolute inset-0 rounded-2xl cursor-pointer" aria-label={`Filtrar por ${grp.card}`} />
          </div>
        ))}
        <CardTotalAberto {...totalAbertoStats} />
        <CardTempoAberto media={tempoAbertoStats.media} qtd={tempoAbertoStats.qtd} meta={metaTempo} />
        {/* Mesma base do Total Aberto: recusas (quantidade) ÷ total de O.S. em aberto */}
        <CardRecusasPct recusas={dadosBaseShc.filter(g => classificarStatus(g, diasDigitacao) === 'recusada').length} total={totalAbertoStats.total} meta={metaRecusas} />
      </div>

      {/* SITUAÇÃO DAS GARANTIAS — 3 gráficos, um por card (A Digitar, Em andamento, Recusas), com as linhas de cada
          um e os mesmos números dos cards (25/11/2026). Clique numa barra = clique na linha do card. */}
      {(() => {
        const p = (grupo, k) => prazosPorGrupo[grupo]?.[k] || { qtd: 0, valor: 0 }
        const GRAFICOS = [
          { card: 'A Digitar', filtro: 'digitacao', cor: 'border-t-orange-500', barras: [
            { filtro: 'digitar', label: `Em digitação (até ${digitacaoTexto})`, cor: '#fbbf24', ...pivot.digitar.total },
            { filtro: 'atrasada', label: `Digitação atrasada (+ de ${digitacaoTexto})`, cor: '#ea580c', ...pivot.atrasada.total },
          ] },
          { card: 'Em andamento', filtro: 'andamento', cor: 'border-t-indigo-600', barras: [
            { filtro: 'digitada_prazo', label: `Aguardando DAF — dentro do prazo (${prazoSolucaoTexto})`, cor: '#60a5fa', ...p('digitada', 'prazo') },
            { filtro: 'digitada_fora', label: 'Aguardando DAF — fora do prazo', cor: '#3730a3', ...p('digitada', 'fora') },
            { filtro: 'aprovada_prazo', label: `Aprovada — no prazo de faturar (até ${faturarTexto})`, cor: '#2dd4bf', ...p('aprovada', 'prazo') },
            { filtro: 'aprovada_fora', label: `Aprovada — fora do prazo de faturar (+ de ${faturarTexto})`, cor: '#0f766e', ...p('aprovada', 'fora') },
          ] },
          { card: 'Recusas', filtro: 'recusada', cor: 'border-t-rose-700', barras: [
            { filtro: 'recusada_prazo', label: `No prazo (até ${recusaTexto})`, cor: '#fb7185', ...p('recusada', 'prazo') },
            { filtro: 'recusada_fora', label: `Fora do prazo (+ de ${recusaTexto})`, cor: '#9f1239', ...p('recusada', 'fora') },
          ] },
        ]
        return (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {GRAFICOS.map(gr => {
              const total = gr.barras.reduce((a, b) => ({ qtd: a.qtd + b.qtd, valor: a.valor + b.valor }), { qtd: 0, valor: 0 })
              const maior = Math.max(1, ...gr.barras.map(b => b.valor)) // escala própria de cada gráfico
              const pctTxt = (v) => (total.valor ? `${((v / total.valor) * 100).toFixed(1).replace('.', ',')}%` : '0,0%')
              return (
                <div key={gr.card} className={`bg-white rounded-lg border border-slate-200 border-t-4 ${gr.cor} shadow-sm p-5 relative`}>
                  <BotaoInfo titulo={gr.card} info={{ digitacao: INFO.grafDigitacao, andamento: INFO.grafAndamento, recusada: INFO.grafRecusada }[gr.filtro]} className="absolute top-4 right-4" />
                  <button type="button" onClick={() => toggleFiltroGrupo(gr.filtro)} className="w-full text-left" title="Clique para filtrar o painel por este card">
                    <p className="text-xs font-bold uppercase text-slate-900">{gr.card}</p>
                    <p className="mt-1 text-base font-bold text-slate-900">{fmtMoeda(total.valor)}</p>
                    <p className="text-[11px] text-slate-500">{total.qtd} O.S.</p>
                  </button>
                  <div className="mt-4 space-y-3">
                    {gr.barras.map(b => {
                      const ativo = filtroGrupo === b.filtro
                      return (
                        <button key={b.filtro} type="button" onClick={() => toggleFiltroGrupo(b.filtro)}
                          className={`block w-full rounded-md px-2 py-1.5 text-left transition ${ativo ? 'bg-violet-50 ring-2 ring-violet-300' : 'hover:bg-slate-50'} ${filtroGrupo && !ativo && filtroGrupo !== gr.filtro ? 'opacity-50' : ''}`}>
                          <span className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: b.cor }} />{b.label}
                          </span>
                          <span className="mt-1 flex h-4 w-full overflow-hidden rounded bg-slate-100">
                            <span className="h-full" style={{ width: `${(b.valor / maior) * 100}%`, background: b.cor }} />
                          </span>
                          <span className="mt-1 flex justify-between text-[11px] text-slate-600">
                            <span><span className="text-xs font-bold text-slate-900">{fmtMoeda(b.valor)}</span> · {b.qtd} OS</span>
                            <span>{pctTxt(b.valor)}</span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )
      })()}

      {/* GRÁFICOS DE PIZZA — POR VALOR / POR QUANTIDADE (nível categoria, participação no total) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-5">
          <p className="text-xs font-bold text-slate-900 mb-1 flex items-center gap-1">OS por Empresa — por Valor<BotaoInfo titulo="OS por Empresa — por Valor" info={INFO.empresa} /></p>
          <p className="text-[11px] text-slate-500 mb-4">Participação de cada empresa no valor total das garantias em aberto.</p>
          <DonutChart data={porEmpresaValorDonut} onSlice={toggleFiltroEmpresa} filtroAtivo={filtroEmpresa} />
        </div>

        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-5">
          <p className="text-xs font-bold text-slate-900 mb-1 flex items-center gap-1">OS por Tipo de Garantia — por Quantidade<BotaoInfo titulo="OS por Tipo de Garantia — por Quantidade" info={INFO.tipo} /></p>
          <p className="text-[11px] text-slate-500 mb-4">Participação de cada tipo na quantidade total de OS.</p>
          <DonutChart
            data={porTipoQtdDonut}
            onSlice={toggleFiltroTipo}
            filtroAtivo={filtroTipo}
            formatarValor={(v) => `${v} OS`}
          />
        </div>
      </div>

      {/* CLUSTER MAP: OS EM ABERTO — dias × valor, antes das tabelas */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-5">
        <p className="text-xs font-bold text-slate-900 mb-1 flex items-center gap-1">Ordens de Serviço em Aberto — Concentração por Dias e Valor<BotaoInfo titulo="Ordens de Serviço em Aberto — Concentração por Dias e Valor" info={INFO.bolhas} /></p>
        <p className="text-[11px] text-slate-500 mb-2">Cada bolha cruza uma faixa de dias desde a abertura da OS (eixo horizontal) com uma faixa de valor em R$ (eixo vertical) — o tamanho mostra quantas OS caem ali, revelando onde a concentração está.</p>
        <div className="flex items-center gap-4 mb-4">
          <span className="flex items-center gap-1.5 text-[10px] text-slate-500"><span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: '#0ca30c' }} /> No prazo <em className="italic">(até 14d e até R$ 30k)</em></span>
          <span className="flex items-center gap-1.5 text-[10px] text-slate-500"><span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: '#fab219' }} /> Atenção <em className="italic">(até 30d e até R$ 50k)</em></span>
          <span className="flex items-center gap-1.5 text-[10px] text-slate-500"><span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: '#d03b3b' }} /> Crítico <em className="italic">(acima disso)</em></span>
        </div>
        <ClusterAberto dados={dadosClusterAberto} filtroAtivo={filtroCluster} onSlice={toggleFiltroCluster} />
      </div>

      {(filtroGrupo || filtroStatusShc || filtroEmpresa || filtroTipo || filtroCluster || filtroStatusCod || filtroPeriodo) && (
        <p className="text-[11px] text-slate-500">
          Filtrado por{' '}
          {[
            filtroGrupo && <strong key="grupo" className="text-slate-900">{grupoDoFiltro === 'digitacao' ? 'A Digitar' : grupoDoFiltro === 'andamento' ? 'Em andamento' : GRUPOS_STATUS.find(g => g.key === grupoDoFiltro)?.card}{prazoDoFiltro === 'prazo' ? (grupoDoFiltro === 'recusada' ? ' — No prazo' : ' — Dentro do prazo') : prazoDoFiltro === 'fora' ? ' — Fora do prazo' : ''}</strong>,
            filtroEmpresa && <strong key="empresa" className="text-[#3987e5]">Empresa: {filtroEmpresa}</strong>,
            filtroTipo && <strong key="tipo" className="text-[#199e70]">Tipo: {filtroTipo}</strong>,
            filtroCluster && <strong key="cluster" className="text-[#d03b3b]">{BUCKETS_DIAS_CLUSTER[filtroCluster.ix].label} · {BUCKETS_VALOR_CLUSTER[filtroCluster.iy].label}</strong>,
            filtroStatusShc && <strong key="shc" className="text-[#9085e9]">Status SHC: {filtroStatusShc}</strong>,
            filtroStatusCod && <strong key="cod" className="text-[#9085e9]">Status: {statusLabel(filtroStatusCod)}</strong>,
            filtroPeriodo && <strong key="periodo" className="text-slate-900">Criação: {filtroPeriodo.mes === null ? filtroPeriodo.ano : `${MESES[filtroPeriodo.mes]}/${filtroPeriodo.ano}`}</strong>,
          ].filter(Boolean).reduce((acc, el, i) => i === 0 ? [el] : [...acc, ' + ', el], [])}
          {' '}·{' '}
          <button type="button" onClick={() => { setFiltroGrupo(null); setFiltroStatusShc(null); setFiltroEmpresa(null); setFiltroTipo(null); setFiltroCluster(null); setFiltroStatusCod(null); setFiltroPeriodo(null) }} className="underline hover:text-slate-900">limpar filtros</button>
        </p>
      )}

      {/* TABELA PIVOT — Status x Mês/Ano (nível categoria) */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto custom-scrollbar-light">
        <div className="p-5 pb-0">
          <p className="text-xs font-bold text-slate-900 mb-1 flex items-center gap-1">Status das Garantias<BotaoInfo titulo="Status das Garantias" info={INFO.status} /></p>
          <p className="text-[11px] text-slate-500 mb-1">Quantidade e valor de garantias por status geral, mês a mês.</p>
        </div>
        {meses.length === 0 ? (
          <div className="p-10 text-center text-slate-500 text-sm">Nenhum registro com Data de Criação da OS para montar a tabela.</div>
        ) : (
          <table className="min-w-full text-xs border-collapse mt-3">
            <thead>
              <tr className="bg-slate-50 text-slate-600 font-bold">
                <th className="p-2 text-left sticky left-0 bg-slate-50 z-10 w-44 border-b border-slate-200">Ano</th>
                {anos.map(ano => {
                  const colapsado = !anosExpandidos.has(ano)
                  return (
                    <th key={ano} colSpan={(colapsado ? 0 : mesesPorAno[ano].length) * 2 + 2} className="p-2 text-center border-b border-l border-slate-200">
                      <button
                        type="button"
                        onClick={() => toggleAno(ano)}
                        title={colapsado ? 'Expandir meses' : 'Retrair meses'}
                        className="flex items-center justify-center gap-1 mx-auto hover:text-[#9085e9] transition-colors"
                      >
                        {colapsado ? <ChevronRight className="h-3.5 w-3.5 shrink-0" /> : <ChevronDown className="h-3.5 w-3.5 shrink-0" />}
                        {ano}
                      </button>
                    </th>
                  )
                })}
                <th colSpan={2} rowSpan={2} className="p-2 text-center align-middle border-b border-l-2 border-slate-300 bg-[#9085e9]/10">Total</th>
              </tr>
              <tr className="bg-slate-50 text-slate-600 font-bold">
                <th className="p-2 text-left sticky left-0 bg-slate-50 z-10 border-b border-slate-200">Mês</th>
                {anos.map(ano => (
                  <Fragment key={ano}>
                    {mesesVisiveis(ano).map(m => (
                      <th key={`${m.ano}-${m.mes}`} colSpan={2} className="p-2 text-center border-b border-l border-slate-200 capitalize">{MESES[m.mes]}</th>
                    ))}
                    <th colSpan={2} className="p-2 text-center border-b border-l border-slate-200 bg-slate-100">Total</th>
                  </Fragment>
                ))}
              </tr>
              <tr className="bg-slate-50 text-slate-500 text-[10px] font-bold uppercase border-b-2 border-slate-300">
                <th className="p-2 text-left sticky left-0 bg-slate-50 z-10">Status Geral</th>
                {anos.map(ano => (
                  <Fragment key={ano}>
                    {mesesVisiveis(ano).map(m => (
                      <Fragment key={`${m.ano}-${m.mes}`}>
                        <th className="p-2 text-right border-l border-slate-200">OS</th>
                        <th className="p-2 text-right">Total</th>
                      </Fragment>
                    ))}
                    <th className="p-2 text-right border-l border-slate-200 bg-slate-100">OS</th>
                    <th className="p-2 text-right bg-slate-100">Total</th>
                  </Fragment>
                ))}
                <th className="p-2 text-right border-l-2 border-slate-300 bg-[#9085e9]/10">OS</th>
                <th className="p-2 text-right bg-[#9085e9]/10">Total</th>
              </tr>
            </thead>
            <tbody>
              {gruposExibidos.map(grp => {
                const expandido = gruposExpandidos.has(grp.key)
                const statusCods = Object.keys(pivotShc[grp.key]).sort((a, b) => statusLabel(a).localeCompare(statusLabel(b), 'pt-BR'))
                return (
                  <Fragment key={grp.key}>
                    <tr className="border-b border-slate-200 hover:bg-slate-50">
                      <td className="p-2 font-semibold text-slate-900 sticky left-0 bg-white whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => toggleGrupo(grp.key)}
                          disabled={statusCods.length === 0}
                          className="flex items-center gap-1 hover:text-[#9085e9] transition-colors disabled:cursor-default disabled:hover:text-slate-900"
                        >
                          {statusCods.length > 0 ? (
                            expandido ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                          ) : <span className="w-3.5 shrink-0" />}
                          {grp.label}
                        </button>
                      </td>
                      {anos.map(ano => (
                        <Fragment key={ano}>
                          {mesesVisiveis(ano).map(m => {
                            const cel = pivot[grp.key][`${m.ano}-${m.mes}`]
                            return (
                              <Fragment key={`${m.ano}-${m.mes}`}>
                                {celulasStatus({ grupo: grp.key, periodo: { ano: m.ano, mes: m.mes } }, cel, 'text-slate-600 font-medium')}
                              </Fragment>
                            )
                          })}
                          {(() => {
                            const t = totalAno(grp.key, ano)
                            return (
                              <Fragment>
                                {celulasStatus({ grupo: grp.key, periodo: { ano, mes: null } }, t, 'font-bold text-slate-900 bg-slate-50')}
                              </Fragment>
                            )
                          })()}
                        </Fragment>
                      ))}
                      {celulasStatus({ grupo: grp.key }, pivot[grp.key].total, 'font-bold text-[#9085e9] bg-slate-50', { borda: 'border-l-2 border-slate-300' })}
                    </tr>

                    {expandido && statusCods.map(statusCod => {
                      const shcKey = `${grp.key}::${statusCod}`
                      const shcExpandido = tiposExpandidos.has(shcKey)
                      const tipos = Object.keys(pivotTipoDentro[grp.key][statusCod] || {}).sort((a, b) => a.localeCompare(b, 'pt-BR'))
                      return (
                        <Fragment key={shcKey}>
                          <tr className="border-b border-slate-100 bg-slate-50/40 hover:bg-slate-50">
                            <td className="p-2 pl-6 text-slate-600 sticky left-0 bg-slate-50 whitespace-nowrap truncate max-w-[220px]" title={statusLabel(statusCod)}>
                              <button
                                type="button"
                                onClick={() => toggleTipo(shcKey)}
                                disabled={tipos.length === 0}
                                className="flex items-center gap-1 hover:text-[#9085e9] transition-colors disabled:cursor-default disabled:hover:text-slate-600"
                              >
                                {tipos.length > 0 ? (
                                  shcExpandido ? <ChevronDown className="h-3 w-3 shrink-0" /> : <ChevronRight className="h-3 w-3 shrink-0" />
                                ) : <span className="w-3 shrink-0" />}
                                {statusLabel(statusCod)}
                              </button>
                            </td>
                            {anos.map(ano => (
                              <Fragment key={ano}>
                                {mesesVisiveis(ano).map(m => {
                                  const cel = pivotShc[grp.key][statusCod][`${m.ano}-${m.mes}`]
                                  return (
                                    <Fragment key={`${m.ano}-${m.mes}`}>
                                      {celulasStatus({ grupo: grp.key, statusCod, periodo: { ano: m.ano, mes: m.mes } }, cel, 'text-slate-500')}
                                    </Fragment>
                                  )
                                })}
                                {(() => {
                                  const t = totalAnoShc(grp.key, statusCod, ano)
                                  return (
                                    <Fragment>
                                      {celulasStatus({ grupo: grp.key, statusCod, periodo: { ano, mes: null } }, t, 'font-semibold text-slate-600 bg-slate-50')}
                                    </Fragment>
                                  )
                                })()}
                              </Fragment>
                            ))}
                            {celulasStatus({ grupo: grp.key, statusCod }, pivotShc[grp.key][statusCod].total, 'font-semibold text-[#9085e9] bg-slate-50', { borda: 'border-l-2 border-slate-300' })}
                          </tr>

                          {shcExpandido && tipos.map(tipo => (
                            <tr key={`${shcKey}::${tipo}`} className="border-b border-slate-100 bg-white hover:bg-slate-50">
                              <td className="p-2 pl-12 text-slate-500 sticky left-0 bg-white whitespace-nowrap truncate max-w-[220px]" title={tipo}>{tipo}</td>
                              {anos.map(ano => (
                                <Fragment key={ano}>
                                  {mesesVisiveis(ano).map(m => {
                                    const cel = pivotTipoDentro[grp.key][statusCod][tipo][`${m.ano}-${m.mes}`]
                                    return (
                                      <Fragment key={`${m.ano}-${m.mes}`}>
                                        {celulasStatus({ grupo: grp.key, statusCod, tipo, periodo: { ano: m.ano, mes: m.mes } }, cel, 'text-slate-500')}
                                      </Fragment>
                                    )
                                  })}
                                  {(() => {
                                    const t = totalAnoTipoDentro(grp.key, statusCod, tipo, ano)
                                    return (
                                      <Fragment>
                                        {celulasStatus({ grupo: grp.key, statusCod, tipo, periodo: { ano, mes: null } }, t, 'font-medium text-slate-600 bg-slate-50')}
                                      </Fragment>
                                    )
                                  })()}
                                </Fragment>
                              ))}
                              {celulasStatus({ grupo: grp.key, statusCod, tipo }, pivotTipoDentro[grp.key][statusCod][tipo].total, 'font-medium text-[#9085e9]/80 bg-slate-50', { borda: 'border-l-2 border-slate-300' })}
                            </tr>
                          ))}
                        </Fragment>
                      )
                    })}
                  </Fragment>
                )
              })}
              <tr className="bg-slate-50 font-bold text-slate-900 border-t-2 border-slate-300">
                <td className="p-2 sticky left-0 bg-slate-50">Total</td>
                {anos.map(ano => (
                  <Fragment key={ano}>
                    {mesesVisiveis(ano).map(m => {
                      const t = somaGrupos(k => pivot[k][`${m.ano}-${m.mes}`] || { qtd: 0, valor: 0 })
                      return (
                        <Fragment key={`${m.ano}-${m.mes}`}>
                          {celulasStatus({ periodo: { ano: m.ano, mes: m.mes } }, t, '')}
                        </Fragment>
                      )
                    })}
                    {(() => {
                      const t = somaGrupos(k => totalAno(k, ano))
                      return (
                        <Fragment>
                          {celulasStatus({ periodo: { ano, mes: null } }, t, 'bg-slate-100')}
                        </Fragment>
                      )
                    })()}
                  </Fragment>
                ))}
                {(() => {
                  const t = somaGrupos(k => pivot[k].total)
                  return (
                    <Fragment>
                      <td className="p-2 text-right border-l-2 border-slate-300 bg-slate-100">{t.qtd || ''}</td>
                      <td className="p-2 text-right bg-slate-100 whitespace-nowrap">{fmtMoeda(t.valor)}</td>
                    </Fragment>
                  )
                })()}
              </tr>
            </tbody>
          </table>
        )}
      </div>

      {/* TABELA DE DETALHAMENTO — última ponta da narrativa, uma linha por OS */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto custom-scrollbar-light">
        <div className="p-5 pb-0">
          <p className="text-xs font-bold text-slate-900 mb-1 flex items-center gap-1">Ordens de Serviço<BotaoInfo titulo="Ordens de Serviço" info={INFO.tabela} /></p>
          <p className="text-[11px] text-slate-500 mb-1">Detalhamento das garantias em aberto, conforme os filtros ativos acima.</p>
        </div>
        {linhasOrdenadas.length === 0 ? (
          <div className="p-10 text-center text-slate-500 text-sm">Nenhum registro para exibir.</div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10">
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[10px] font-bold uppercase tracking-wider">
                <th className="p-2 px-3 text-center whitespace-nowrap">Ações</th>
                {COLUNAS_DETALHE.map(c => (
                  <th
                    key={c.key}
                    onClick={() => handleSortDetalhe(c.key)}
                    className={`p-2 px-3 whitespace-nowrap cursor-pointer select-none hover:bg-slate-100 hover:text-slate-900 transition-colors ${c.tipo === 'moeda' || c.tipo === 'numero' ? 'text-right' : ''}`}
                  >
                    <span className={`flex items-center gap-1 ${c.tipo === 'moeda' || c.tipo === 'numero' ? 'justify-end' : ''}`}>
                      {c.label}
                      <span className={sortCol === c.key ? 'text-[#3987e5]' : 'text-slate-300'}>
                        {sortCol === c.key ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                      </span>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs text-slate-600">
              {linhasOrdenadas.map(row => (
                <tr key={row.id} className="hover:bg-slate-50 transition-colors">
                  <td className="p-2 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => abrirVisualizar(row)}
                      title="Visualizar Data SG, Nº SG, Status Geral, Status SHC e Resposta SHC"
                      className="p-1.5 text-slate-500 hover:text-[#9085e9] hover:bg-[#9085e9]/10 rounded transition-colors"
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                  </td>
                  {COLUNAS_DETALHE.map(c => {
                    const valor = row[c.key]
                    const texto = c.tipo === 'data' ? fmtData(valor) : c.tipo === 'moeda' ? (valor ? fmtMoeda(valor) : '') : (valor ?? '')
                    if (c.tipo === 'texto_longo') {
                      return (
                        <td key={c.key} className="p-2 px-3 text-slate-600 whitespace-normal break-words align-top max-w-[260px] min-w-[200px]">
                          {texto || <span className="text-slate-300">—</span>}
                        </td>
                      )
                    }
                    // Empresa e Tipo de OS: clicar filtra a tela inteira (mesmo filtro das fatias dos gráficos)
                    const filtroDaColuna = c.key === 'empresa_nome' ? { atual: filtroEmpresa, toggle: toggleFiltroEmpresa, valor: valor || 'Não informado' }
                      : c.key === 'tipo_garantia_descricao' ? { atual: filtroTipo, toggle: toggleFiltroTipo, valor: String(valor || '').trim() || 'Não informado' }
                      : null
                    return (
                      <td key={c.key}
                        onClick={filtroDaColuna ? () => filtroDaColuna.toggle(filtroDaColuna.valor) : undefined}
                        title={filtroDaColuna ? 'Clique para filtrar' : undefined}
                        className={`p-2 px-3 whitespace-nowrap ${c.tipo === 'moeda' || c.tipo === 'numero' ? 'text-right font-semibold text-slate-900' : 'text-slate-600'} ${c.key === 'empresa_nome' || c.key === 'cliente' || c.key === 'tipo_garantia_descricao' ? 'truncate max-w-[220px]' : ''} ${filtroDaColuna ? 'cursor-pointer hover:underline' : ''} ${filtroDaColuna && filtroDaColuna.atual === filtroDaColuna.valor ? '!text-violet-700 font-bold' : ''}`}>
                        {texto || <span className="text-slate-300">—</span>}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* MODAL: VISUALIZAR — Data SG, Nº SG, Status Geral, Status SHC, Resposta SHC */}
      {modalVisualizarAberto && itemVisualizado && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-[560px] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Eye className="h-4 w-4 text-[#9085e9]" />
                OS {itemVisualizado.numero_os}
              </h3>
              <button onClick={() => setModalVisualizarAberto(false)} className="text-slate-500 hover:text-slate-900"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-x-6 gap-y-4">
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Data SG</span>
                <span className="text-xs font-semibold text-slate-900">{fmtData(itemVisualizado.data_sg) || '—'}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Nº SG</span>
                <span className="text-xs font-semibold text-slate-900">{itemVisualizado.numero_sg || '—'}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Status Geral</span>
                <span className="text-xs font-semibold text-slate-900">{itemVisualizado.status_geral || '—'}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Status SHC</span>
                <button
                  type="button"
                  onClick={() => { toggleFiltroStatusShc(itemVisualizado.status_shc); setModalVisualizarAberto(false) }}
                  title="Filtrar por este Status SHC"
                  className="text-xs font-semibold text-left text-[#9085e9] hover:underline"
                >
                  {itemVisualizado.status_shc || '—'}
                </button>
              </div>
              <div className="col-span-2 flex flex-col gap-0.5">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Resposta SHC</span>
                <span className="text-xs font-semibold text-slate-900 whitespace-normal break-words">{itemVisualizado.resposta_shc || '—'}</span>
              </div>
            </div>
            <div className="flex justify-end p-3 bg-slate-50 border-t border-slate-200">
              <button onClick={() => setModalVisualizarAberto(false)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors">
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
