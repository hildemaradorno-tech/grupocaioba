import React, { useMemo } from 'react'
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, Cell, ReferenceArea, LabelList, CartesianGrid } from 'recharts'
import { montarAnalise, GRUPOS, SUBGRUPOS } from './motorAnalise'

// Aba "Análise de Resultado" — modelo "Margem de Contribuição · Orçado x Realizado" (PDF da Diretoria, Caiobá Trucks CG):
//  1. Resumo executivo (Receita Bruta, Receita Líquida, Margem de Contribuição por departamento)
//  1.1 Despesas · 1.2 Despesas financeiras (por tipo, por departamento, tipo x departamento, resultado financeiro)
//  2. Margem de contribuição por departamento (gráficos) · consolidada mensal · último trimestre · mês a mês (R$ e %)
//  3. Resumo da DRE mês a mês · 4. Fechamento do período (contribuição dos departamentos)
// Período = filtro Data da página; "últimos 3 meses" = os 3 últimos meses desse período. Valores em R$ mil.
const MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const rotMes = (m) => MES[Number(m.slice(5, 7)) - 1]
const faixa = (ms) => {
  if (!ms.length) return ''
  const a = ms[0], b = ms[ms.length - 1]
  const ano = a.slice(0, 4) !== b.slice(0, 4)
  const r = (m) => rotMes(m) + (ano ? '/' + m.slice(2, 4) : '')
  return a === b ? r(a) : `${r(a)}–${r(b)}`
}
const mil = (v, casas = 0) => (Math.abs(v / 1000) < 0.5 / 10 ** casas ? 0 : v / 1000).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
const milSinal = (v, casas = 0) => { const r = Number((v / 1000).toFixed(casas)); return (r > 0 ? '+' : '') + mil(v, casas) }
const pct = (v, casas = 1) => v == null || !Number.isFinite(v) ? '—' : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%'
const div = (a, b) => b ? a / b : null
const VERDE = 'bg-emerald-50 text-emerald-700', AMARELO = 'bg-amber-50 text-amber-700', VERMELHO = 'bg-red-50 text-red-700', CINZA = 'bg-slate-100 text-slate-500'
// % do orçado (receita/margem): ≥ 100% verde · 90–100% amarelo · < 90% vermelho
const corAting = (p) => p == null ? CINZA : p >= 1 ? VERDE : p >= 0.9 ? AMARELO : VERMELHO
// Despesa (cores invertidas): até 3% acima verde · 3–10% amarelo · mais de 10% vermelho
const corDesp = (p) => p == null ? CINZA : p <= 1.03 ? VERDE : p <= 1.10 ? AMARELO : VERMELHO
// MC % realizada × orçada: igual/acima verde · até 2 p.p. abaixo amarelo · pior vermelho
const corPP = (real, orc) => real == null || orc == null ? '' : real - orc >= -0.0005 ? VERDE : real - orc >= -0.02 ? AMARELO : VERMELHO
const corDesvio = (v) => Math.round(v / 1000) > 0 ? 'text-emerald-700' : Math.round(v / 1000) < 0 ? 'text-red-700' : 'text-slate-600'
// Realizado ÷ orçado. Orçado negativo (prejuízo orçado): "acima*" / "abaixo*" no lugar do %.
const ating = (r, o, desp = false) => {
  if (!Math.round(o / 1000)) return { txt: 's/ orç.', cor: CINZA, p: null }
  if (o < 0) return r >= o ? { txt: 'acima*', cor: desp ? VERMELHO : VERDE, p: null } : { txt: 'abaixo*', cor: desp ? VERDE : VERMELHO, p: null }
  const p = r / o
  return { txt: pct(p, 0), cor: desp ? corDesp(p) : corAting(p), p }
}
const LARANJA = '#e07b24', AZUL_CL = '#9fb3d9', MARINHO = '#1f3864'
const COR_TXT = { [VERDE]: '#047857', [AMARELO]: '#b45309', [VERMELHO]: '#b91c1c', [CINZA]: '#64748b' }

const TH = 'px-2 py-1 font-semibold text-right whitespace-nowrap border-l border-white/20'
const TD = 'px-2 py-0.5 text-right tabular-nums whitespace-nowrap'

function Secao({ numero, titulo, destaque, sub, children }) {
  return (
    <section className="space-y-2">
      <h2 className="text-[15px] font-bold text-[#1f3864]">
        {numero && <span>{numero} </span>}{titulo && <span>{titulo} </span>}<span className="text-[#c55a11]">{destaque}</span>{sub && <span> {sub}</span>}
      </h2>
      {children}
    </section>
  )
}
function Subtitulo({ destaque, texto }) {
  return <h3 className="text-[12px] font-bold text-[#1f3864]"><span className="text-[#c55a11]">{destaque}</span> {texto}</h3>
}
function Tabela({ cab, children, minW }) {
  return (
    <div className="overflow-x-auto border border-slate-200 rounded">
      <table className={`w-full text-[11px] border-collapse ${minW || ''}`}>
        <thead><tr className="text-white" style={{ background: MARINHO }}>{cab}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}
const estiloLinha = (tipo) => tipo === 'total' ? 'bg-blue-50 font-bold border-t border-slate-300' : (tipo === 'grupo' || tipo === 'sub') ? 'bg-slate-100 font-bold' : 'border-t border-slate-100'
const recuo = (tipo) => tipo === 'dep' ? 'pl-4' : ''

// Tabela padrão: Orç P | AV | Real P | AV | % P | Orç T | AV | Real T | AV | % T. A última linha é a base do AV.
function TabelaPadrao({ cabecalho, linhas, meses, ultimos, P, T, desp }) {
  const tot = linhas[linhas.length - 1]
  const b = { OP: tot.f('O', meses), RP: tot.f('R', meses), OT: tot.f('O', ultimos), RT: tot.f('R', ultimos) }
  return (
    <Tabela cab={<>
      <th className="px-2 py-1 font-semibold text-left min-w-[220px]">{cabecalho}</th>
      <th className={TH}>Orç. {P}</th><th className={TH}>AV %</th><th className={TH}>Real {P}</th><th className={TH}>AV %</th><th className={TH}>% {P}</th>
      <th className={TH}>Orç. {T}</th><th className={TH}>AV %</th><th className={TH}>Real {T}</th><th className={TH}>AV %</th><th className={TH}>% {T}</th>
    </>}>
      {linhas.map((l, i) => {
        const OP = l.f('O', meses), RP = l.f('R', meses), OT = l.f('O', ultimos), RT = l.f('R', ultimos)
        const aP = ating(RP, OP, desp), aT = ating(RT, OT, desp)
        return (
          <tr key={i} className={estiloLinha(l.tipo)}>
            <td className={`px-2 py-0.5 ${recuo(l.tipo)}`}>{l.rotulo}</td>
            <td className={TD}>{mil(OP)}</td><td className={`${TD} text-blue-700`}>{pct(div(OP, b.OP))}</td>
            <td className={TD}>{mil(RP)}</td><td className={`${TD} text-blue-700`}>{pct(div(RP, b.RP))}</td>
            <td className={`${TD} font-bold ${aP.cor}`}>{aP.txt}</td>
            <td className={TD}>{mil(OT)}</td><td className={`${TD} text-blue-700`}>{pct(div(OT, b.OT))}</td>
            <td className={TD}>{mil(RT)}</td><td className={`${TD} text-blue-700`}>{pct(div(RT, b.RT))}</td>
            <td className={`${TD} font-bold ${aT.cor}`}>{aT.txt}</td>
          </tr>
        )
      })}
    </Tabela>
  )
}

// memo: só redesenha quando mudam os dados ou o período (não a cada estado da página).
export default React.memo(AnaliseResultado)
function AnaliseResultado({ fatos, visualPorId, meses }) {
  const ultimos = meses.slice(-3)
  const antes = meses.slice(0, -3)
  const P = faixa(meses), T = faixa(ultimos), A = faixa(antes)
  const an = useMemo(() => montarAnalise({ fatos, visualPorId, meses }), [fatos, visualPorId, meses])
  const s = (keys, t, ms, campo) => an.soma(keys, t, ms, campo)

  // Linhas por departamento: Veículos e Pós-venda (Balcão, Oficina, Funilaria) com subtotais + total;
  // Administrativo só quando pedido.
  const linhasDeps = (campo, { comAdm = false, comGrupos = true } = {}) => {
    const temValor = (keys) => ['O', 'R'].some(t => Math.abs(s(keys, t, meses, campo)) >= 0.5)
    const out = []
    const grupos = GRUPOS.filter(g => comAdm || g.id !== 'ADM')
    for (const g of grupos) {
      const deps = an.deps.filter(x => x.grupo === g.id)
      let atual = null, mostrados = 0
      const fecharSub = () => {
        if (comGrupos && atual && mostrados > 1) {
          const keys = deps.filter(d => d.sub === atual).map(d => d.key)
          out.push({ tipo: 'sub', rotulo: Object.values(SUBGRUPOS).find(x => x.id === atual)?.rotulo || atual, keys })
        }
        mostrados = 0
      }
      for (const d of deps) {
        if (d.sub !== atual) { fecharSub(); atual = d.sub }
        if (temValor([d.key])) { out.push({ tipo: 'dep', rotulo: d.rotulo, keys: [d.key] }); mostrados++ }
      }
      fecharSub()
      const keys = an.doGrupo(g.id)
      if (comGrupos && keys.length && temValor(keys)) out.push({ tipo: 'grupo', rotulo: g.rotulo, keys })
    }
    out.push({ tipo: 'total', rotulo: 'Total', keys: grupos.flatMap(g => an.doGrupo(g.id)) })
    return out
  }
  const comF = (linhas, campo, sinal = 1) => linhas.map(l => ({ ...l, f: (t, ms) => sinal * s(l.keys, t, ms, campo) }))

  // ── margem de contribuição por departamento (gráficos e tabelas mês a mês)
  const depsMC = linhasDeps('MC')
  const totalMC = depsMC[depsMC.length - 1].keys
  const admKeys = an.doGrupo('ADM')
  const mcPct = (keys, t, ms) => div(s(keys, t, ms, 'MC'), s(keys, t, ms, 'RL'))

  // ── maiores aumentos de despesa por conta
  const despTotal = { O: -s(an.todos, 'O', meses, 'DESP'), R: -s(an.todos, 'R', meses, 'DESP') }
  const aumentos = an.despConta.map(d => ({ ...d, aum: d.R - d.O })).filter(d => d.aum >= 500).sort((a, b) => b.aum - a.aum).slice(0, 6)

  // ── financeiro
  const despFin = an.tiposFin.filter(x => !x.receita).map(x => x.tipo)
  const recFin = an.tiposFin.filter(x => x.receita).map(x => x.tipo)
  const fs = (tipos, deps, t, ms) => an.finSoma(tipos, deps, t, ms)
  const temFin = an.tiposFin.length > 0

  if (!meses.length) return null
  return (
    <div className="space-y-8 text-slate-800">
      {/* 1. RESUMO EXECUTIVO */}
      <Secao numero="1." titulo="Resumo executivo" destaque="">
        <Subtitulo destaque="RECEITA BRUTA" texto="(faturamento bruto)" />
        <TabelaPadrao cabecalho="Negócio / departamento (R$ mil)" linhas={comF(linhasDeps('RB'), 'RB')} meses={meses} ultimos={ultimos} P={P} T={T} />
        <Subtitulo destaque="RECEITA LÍQUIDA" texto="(receita bruta − devoluções e descontos − impostos sobre vendas)" />
        <TabelaPadrao cabecalho="Negócio / departamento (R$ mil)" linhas={comF(linhasDeps('RL'), 'RL')} meses={meses} ultimos={ultimos} P={P} T={T} />
        <Subtitulo destaque="MARGEM DE CONTRIBUIÇÃO" texto="(receita líquida − custo das mercadorias e serviços vendidos)" />
        <TabelaPadrao cabecalho="Negócio / departamento (R$ mil)" linhas={comF(depsMC, 'MC')} meses={meses} ultimos={ultimos} P={P} T={T} />
      </Secao>

      {/* 1.1 DESPESAS */}
      <Secao numero="1.1" titulo="Resumo executivo das" destaque="DESPESAS">
        <Subtitulo destaque="DESPESAS" texto="por departamento (R$ mil)" />
        <TabelaPadrao cabecalho="Departamento (R$ mil)" linhas={comF(linhasDeps('DESP', { comAdm: true, comGrupos: false }), 'DESP', -1)} meses={meses} ultimos={ultimos} P={P} T={T} desp />
        {aumentos.length > 0 && <>
          <Subtitulo destaque="DESPESAS" texto="— maiores aumentos no período por conta (R$ mil)" />
          <div className="max-w-[900px]">
            <Tabela cab={<>
              <th className="px-2 py-1 font-semibold text-left min-w-[260px]">Conta</th>
              <th className={TH}>Orç. {P}</th><th className={TH}>AV %</th><th className={TH}>Real {P}</th><th className={TH}>AV %</th><th className={TH}>Aumento</th><th className={TH}>Aumento %</th>
            </>}>
              {aumentos.map(d => (
                <tr key={d.rotulo} className="border-t border-slate-100">
                  <td className="px-2 py-0.5">{d.rotulo}</td>
                  <td className={TD}>{mil(d.O, 1)}</td><td className={`${TD} text-blue-700`}>{pct(div(d.O, despTotal.O))}</td>
                  <td className={TD}>{mil(d.R, 1)}</td><td className={`${TD} text-blue-700`}>{pct(div(d.R, despTotal.R))}</td>
                  <td className={`${TD} font-bold text-red-700`}>{milSinal(d.aum, 1)}</td>
                  <td className={`${TD} font-bold ${VERMELHO}`}>{d.O ? '+' + pct(d.aum / d.O, 0) : 'sem orç.'}</td>
                </tr>
              ))}
            </Tabela>
          </div>
        </>}
      </Secao>

      {/* 1.2 DESPESAS FINANCEIRAS */}
      {temFin && (
        <Secao numero="1.2" titulo="Resumo das" destaque="DESPESAS FINANCEIRAS">
          {despFin.length > 0 && <>
            <Subtitulo destaque="DESPESAS FINANCEIRAS" texto="por tipo (R$ mil)" />
            <TabelaPadrao cabecalho="Tipo de despesa (R$ mil)" desp meses={meses} ultimos={ultimos} P={P} T={T}
              linhas={[...despFin.map(tp => ({ tipo: 'dep0', rotulo: tp, f: (t, ms) => -fs([tp], an.depsFin, t, ms) })),
                { tipo: 'total', rotulo: 'Total', f: (t, ms) => -fs(despFin, an.depsFin, t, ms) }]} />
            <Subtitulo destaque="DESPESAS FINANCEIRAS" texto="por departamento (R$ mil)" />
            <TabelaPadrao cabecalho="Departamento (R$ mil)" desp meses={meses} ultimos={ultimos} P={P} T={T}
              linhas={[...an.depsFin.filter(d => ['O', 'R'].some(t => Math.abs(fs(despFin, [d], t, meses)) >= 0.5)).map(d => ({ tipo: 'dep0', rotulo: d, f: (t, ms) => -fs(despFin, [d], t, ms) })),
                { tipo: 'total', rotulo: 'Total', f: (t, ms) => -fs(despFin, an.depsFin, t, ms) }]} />
            <Subtitulo destaque="DESPESAS FINANCEIRAS" texto="— tipo x departamento" />
            <MatrizFin despFin={despFin} an={an} meses={meses} P={P} />
          </>}
          <Subtitulo destaque="RESULTADO FINANCEIRO" texto="— despesas x receitas financeiras" />
          <div className="max-w-[760px]">
            <Tabela cab={<>
              <th className="px-2 py-1 font-semibold text-left min-w-[240px]">R$ mil</th>
              <th className={TH}>Orç. {P}</th><th className={TH}>Real {P}</th><th className={TH}>Orç. {T}</th><th className={TH}>Real {T}</th>
            </>}>
              {[
                ...(despFin.length ? [{ rot: '(−) Despesas financeiras', tipos: despFin }] : []),
                ...recFin.map(tp => ({ rot: `(+) ${tp}`, tipos: [tp], sinal: true })),
                { rot: 'Resultado financeiro líquido', tipos: [...despFin, ...recFin], forte: true },
              ].map(l => (
                <tr key={l.rot} className={l.forte ? 'bg-blue-50 font-bold border-t border-slate-300' : 'border-t border-slate-100'}>
                  <td className="px-2 py-0.5">{l.rot}</td>
                  {[['O', meses], ['R', meses], ['O', ultimos], ['R', ultimos]].map(([t, ms], i) => { const v = fs(l.tipos, an.depsFin, t, ms); return <td key={i} className={TD}>{l.sinal ? milSinal(v) : mil(v)}</td> })}
                </tr>
              ))}
            </Tabela>
          </div>
        </Secao>
      )}

      {/* 2. MARGEM DE CONTRIBUIÇÃO — gráficos por departamento */}
      <Secao numero="2." destaque="MARGEM DE CONTRIBUIÇÃO">
        <div className="flex flex-wrap items-center gap-4 text-[10px] text-slate-600">
          <span className="flex items-center gap-1"><span className="w-5 border-t-2 border-dashed" style={{ borderColor: MARINHO }} /> Orçado (linha tracejada)</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3" style={{ background: AZUL_CL }} /> Realizado {A || '—'} (barra azul)</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3" style={{ background: LARANJA }} /> Realizado {T} (barra laranja)</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 bg-orange-100" /> Faixa = últimos 3 meses ({T})</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {depsMC.filter(l => l.tipo === 'dep').map(l => <MiniMC key={l.rotulo} rotulo={l.rotulo} keys={l.keys} s={s} meses={meses} ultimos={ultimos} P={P} T={T} />)}
          {admKeys.length > 0 && <MiniMC rotulo="Centro adm. e financeiro (despesa líquida)" s={s} meses={meses} ultimos={ultimos} P={P} T={T}
            despesa={(t, ms) => -(s(admKeys, t, ms, 'CONTRIB') + s(an.todos, t, ms, 'FIN'))} />}
          <MiniMC rotulo="Total (margem de contribuição)" keys={totalMC} s={s} meses={meses} ultimos={ultimos} P={P} T={T} destaque />
        </div>
      </Secao>

      {/* MARGEM DE CONTRIBUIÇÃO consolidada mensal */}
      <Secao destaque="MARGEM DE CONTRIBUIÇÃO" sub="consolidada mensal">
        <div className="h-[260px] border border-slate-200 rounded p-2">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={meses.map(m => { const o = s(totalMC, 'O', [m], 'MC'), r = s(totalMC, 'R', [m], 'MC'); return { mes: rotMes(m), m, orc: o / 1000, real: r / 1000, a: ating(r, o) } })} barGap={2}>
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              {ultimos.length > 0 && <ReferenceArea x1={rotMes(ultimos[0])} x2={rotMes(ultimos[ultimos.length - 1])} fill="#fde7d4" fillOpacity={0.7} />}
              <XAxis dataKey="mes" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} width={45} />
              <Tooltip formatter={(v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' mil'} />
              <Bar isAnimationActive={false} dataKey="orc" name="Orçado" fill="#c9d3e3" />
              <Bar isAnimationActive={false} dataKey="real" name="Realizado" >
                {meses.map(m => <Cell key={m} fill={ultimos.includes(m) ? LARANJA : AZUL_CL} />)}
                <LabelList isAnimationActive={false} dataKey="a" position="top"
                  content={({ x, y, width, value }) => value && value.txt !== 's/ orç.' ? <text x={x + width / 2} y={y - 4} textAnchor="middle" fontSize={10} fontWeight={700} fill={COR_TXT[value.cor] || '#334155'}>{value.txt}</text> : null} />
              </Bar>
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <Tabela cab={<>
          <th className="px-2 py-1 font-semibold text-left">Margem de contribuição (R$ mil)</th>
          {meses.map(m => <th key={m} className={TH}>{rotMes(m)}</th>)}
          <th className={TH}>{P}</th><th className={TH}>{T}</th>
        </>}>
          {(() => {
            const cols = [...meses.map(m => [m]), meses, ultimos]
            return <>
              <tr className="border-t border-slate-100"><td className="px-2 py-0.5">Orçado</td>{cols.map((c, i) => <td key={i} className={TD}>{mil(s(totalMC, 'O', c, 'MC'))}</td>)}</tr>
              <tr className="border-t border-slate-100 font-bold"><td className="px-2 py-0.5">Realizado</td>{cols.map((c, i) => <td key={i} className={TD}>{mil(s(totalMC, 'R', c, 'MC'))}</td>)}</tr>
              <tr className="border-t border-slate-100"><td className="px-2 py-0.5">% do orçado</td>{cols.map((c, i) => { const a = ating(s(totalMC, 'R', c, 'MC'), s(totalMC, 'O', c, 'MC')); return <td key={i} className={`${TD} font-bold ${a.cor}`}>{a.txt}</td> })}</tr>
              <tr className="border-t border-slate-100"><td className="px-2 py-0.5">MC % orçada</td>{cols.map((c, i) => <td key={i} className={TD}>{pct(mcPct(totalMC, 'O', c))}</td>)}</tr>
              <tr className="border-t border-slate-100"><td className="px-2 py-0.5">MC % realizada</td>{cols.map((c, i) => <td key={i} className={`${TD} font-bold ${corPP(mcPct(totalMC, 'R', c), mcPct(totalMC, 'O', c))}`}>{pct(mcPct(totalMC, 'R', c))}</td>)}</tr>
            </>
          })()}
        </Tabela>
      </Secao>

      {/* MARGEM DE CONTRIBUIÇÃO do último trimestre por departamento */}
      <Secao destaque="MARGEM DE CONTRIBUIÇÃO" sub={`dos últimos 3 meses (${T}) por departamento`}>
        <Tabela minW="min-w-[1100px]" cab={<>
          <th className="px-2 py-1 font-semibold text-left min-w-[200px]">Departamento</th>
          {ultimos.map(m => <th key={m} className={TH}>{rotMes(m)} %</th>)}<th className={TH}>{T} %</th>
          <th className={TH}>Orç. {T} (R$ mil)</th><th className={TH}>AV %</th><th className={TH}>Real {T} (R$ mil)</th><th className={TH}>AV %</th>
          <th className={TH}>Desvio (R$ mil)</th><th className={TH}>MC % orç.</th><th className={TH}>MC % real</th><th className={`${TH} text-left`}>MC % real x orçada ({T})</th>
        </>}>
          {(() => {
            const totO = s(totalMC, 'O', ultimos, 'MC'), totR = s(totalMC, 'R', ultimos, 'MC')
            const linhas = depsMC.slice(0, -1)
            const render = (l, i) => {
              const O = s(l.keys, 'O', ultimos, 'MC'), R = s(l.keys, 'R', ultimos, 'MC')
              const pO = mcPct(l.keys, 'O', ultimos), pR = mcPct(l.keys, 'R', ultimos)
              const semRec = !Math.round(s(l.keys, 'O', ultimos, 'RL') / 1000) && !Math.round(s(l.keys, 'R', ultimos, 'RL') / 1000)
              const temOrc = pO != null && Math.round(s(l.keys, 'O', ultimos, 'RL') / 1000)
              const dif = !temOrc || pR == null ? null : pR - pO
              const txt = semRec ? 'Sem receita' : !temOrc ? 'Sem orçamento' : dif == null ? '—' : Math.abs(dif) < 0.0005 ? 'Igual ao orçado (0,0 p.p.)' : `${dif > 0 ? 'Acima' : 'Abaixo'} do orçado (${dif > 0 ? '+' : ''}${(dif * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} p.p.)`
              const aT = ating(R, O)
              return (
                <tr key={i} className={estiloLinha(l.tipo)}>
                  <td className={`px-2 py-0.5 ${recuo(l.tipo)}`}>{l.rotulo}</td>
                  {ultimos.map(m => { const a = ating(s(l.keys, 'R', [m], 'MC'), s(l.keys, 'O', [m], 'MC')); return <td key={m} className={`${TD} font-bold ${a.cor}`}>{a.txt}</td> })}
                  <td className={`${TD} font-bold ${aT.cor}`}>{aT.txt}</td>
                  <td className={TD}>{mil(O)}</td><td className={`${TD} text-blue-700`}>{pct(div(O, totO))}</td>
                  <td className={TD}>{mil(R)}</td><td className={`${TD} text-blue-700`}>{pct(div(R, totR))}</td>
                  <td className={TD}>{milSinal(R - O)}</td>
                  <td className={TD}>{temOrc ? pct(pO) : '—'}</td>
                  <td className={`${TD} font-bold ${corPP(pR, temOrc ? pO : null)}`}>{pct(pR)}</td>
                  <td className={`px-2 py-0.5 font-semibold whitespace-nowrap ${txt.startsWith('Abaixo') ? 'text-red-700' : txt.startsWith('Sem') || txt === '—' ? 'text-slate-700' : 'text-emerald-700'}`}>{txt}</td>
                </tr>
              )
            }
            return <>{linhas.map(render)}{admKeys.length > 0 && (
              <tr className="border-t border-slate-100 bg-slate-50 text-slate-400"><td className="px-2 py-0.5">Administrativo (sem margem de contribuição)</td>{Array.from({ length: ultimos.length + 10 }).map((_, i) => <td key={i} className={TD}>—</td>)}</tr>
            )}{render(depsMC[depsMC.length - 1], 'tot')}</>
          })()}
        </Tabela>
      </Secao>

      {/* MARGEM DE CONTRIBUIÇÃO mês a mês (R$) e (%) */}
      <Secao destaque="MARGEM DE CONTRIBUIÇÃO" sub={`do período — orçado x realizado, mês a mês (R$ mil)`}>
        <TabelaMensal linhas={depsMC} comAdm={admKeys.length > 0} meses={meses} antes={antes} ultimos={ultimos} A={A} T={T} P={P} rotuloCab="Marg. contrib. R$ mil"
          valor={(keys, t, ms) => s(keys, t, ms, 'MC')} fmt={(v) => mil(v)} cor={(r, o) => ating(r, o).cor}
          extraTitulo="% orç." extra={[['Ano', meses], [T, ultimos]]} extraCel={(keys, ms) => ating(s(keys, 'R', ms, 'MC'), s(keys, 'O', ms, 'MC'))} />
      </Secao>
      <Secao destaque="MARGEM DE CONTRIBUIÇÃO EM %" sub={`por departamento, mês a mês — orçada x realizada`}>
        <TabelaMensal linhas={depsMC} comAdm={admKeys.length > 0} meses={meses} antes={antes} ultimos={ultimos} A={A} T={T} P={P} rotuloCab="MC %"
          valor={(keys, t, ms) => mcPct(keys, t, ms)} fmt={(v) => pct(v)} cor={(r, o) => corPP(r, o)}
          extraTitulo="Δ p.p." extra={[['Ano', meses], [T, ultimos]]} extraCel={(keys, ms) => {
            const r = mcPct(keys, 'R', ms), o = mcPct(keys, 'O', ms)
            if (r == null || o == null) return { txt: '—', cor: '' }
            const v = (r - o) * 100
            return { txt: (v > 0 ? '+' : '') + v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), cor: v >= 0 ? 'text-emerald-700' : 'text-red-700' }
          }} />
      </Secao>

      {/* 3. RESUMO DA DRE */}
      <Secao numero="3." destaque="RESUMO DA DRE" sub="— orçado x realizado, mês a mês (R$ mil)">
        <ResumoDre s={s} keys={an.todos} meses={meses} P={P} />
      </Secao>

      {/* 4. FECHAMENTO */}
      <Secao numero="4." destaque="FECHAMENTO DO PERÍODO" sub="— totalização">
        <p className="text-[11px] text-slate-600"><strong>Ótica de trabalho:</strong> cada departamento é avaliado pela sua contribuição operacional (margem de contribuição menos as despesas do próprio departamento). As despesas administrativas e o resultado financeiro formam um centro de resultado separado, avaliado à parte. Valores em R$ mil; desvio = realizado − orçado (verde melhora o resultado, vermelho piora).</p>
        <Fechamento linhas={linhasDeps('CONTRIB')} an={an} s={s} meses={meses} ultimos={ultimos} P={P} T={T} />
      </Secao>
    </div>
  )
}

// Despesas financeiras realizadas: tipo (linhas) x departamento (colunas) + total realizado e orçado.
function MatrizFin({ despFin, an, meses, P }) {
  const fs = (tipos, deps, t) => -an.finSoma(tipos, deps, t, meses)
  const deps = an.depsFin.filter(d => Math.abs(fs(despFin, [d], 'R')) >= 0.5)
  const cel = (v) => Math.abs(v) < 500 ? '—' : mil(v)
  return (
    <Tabela cab={<>
      <th className="px-2 py-1 font-semibold text-left min-w-[280px]">Tipo / departamento — realizado {P} (R$ mil)</th>
      {deps.map(d => <th key={d} className={TH}>{d}</th>)}<th className={TH}>Total real</th><th className={TH}>Total orç.</th>
    </>}>
      {despFin.map(tp => (
        <tr key={tp} className="border-t border-slate-100">
          <td className="px-2 py-0.5">{tp}</td>
          {deps.map(d => <td key={d} className={`${TD} text-slate-700`}>{cel(fs([tp], [d], 'R'))}</td>)}
          <td className={TD}>{mil(fs([tp], an.depsFin, 'R'))}</td><td className={TD}>{mil(fs([tp], an.depsFin, 'O'))}</td>
        </tr>
      ))}
      <tr className="bg-blue-50 font-bold border-t border-slate-300">
        <td className="px-2 py-0.5">Total</td>
        {deps.map(d => <td key={d} className={TD}>{mil(fs(despFin, [d], 'R'))}</td>)}
        <td className={TD}>{mil(fs(despFin, an.depsFin, 'R'))}</td><td className={TD}>{mil(fs(despFin, an.depsFin, 'O'))}</td>
      </tr>
    </Tabela>
  )
}

// Gráfico pequeno de margem de contribuição de um departamento (barras realizado, linha tracejada orçado, faixa dos
// últimos 3 meses). despesa = função do valor (despesa líquida) no lugar da margem.
function MiniMC({ rotulo, keys, s, meses, ultimos, P, T, despesa, destaque }) {
  const val = (t, ms) => despesa ? despesa(t, ms) : s(keys, t, ms, 'MC')
  const dados = meses.map(m => ({ m, real: val('R', [m]) / 1000, orc: val('O', [m]) / 1000 }))
  const oP = val('O', meses), rP = val('R', meses), oT = val('O', ultimos), rT = val('R', ultimos)
  const aT = ating(rT, oT, !!despesa), aP = ating(rP, oP, !!despesa)
  const mcR = despesa ? null : div(s(keys, 'R', ultimos, 'MC'), s(keys, 'R', ultimos, 'RL'))
  const mcO = despesa ? null : div(s(keys, 'O', ultimos, 'MC'), s(keys, 'O', ultimos, 'RL'))
  const pT = aT.p
  return (
    <div className={`p-2 rounded ${destaque ? 'border-2 border-[#1f3864]' : 'border border-slate-200'}`}>
      <p className="text-[11px] font-bold text-[#1f3864] truncate" title={rotulo}>{rotulo}</p>
      <span className={`inline-block mt-1 px-1.5 rounded text-[10px] font-bold ${aT.cor}`}>{T} {aT.txt}{despesa && pT != null ? ' do orçado' : ''}</span>
      <p className="text-[9.5px] text-slate-600 mt-0.5">
        {P} {aP.txt === 's/ orç.' ? '' : aP.txt + ' · '}{Math.round(oP / 1000) ? `orç. ${mil(oP)} mil x real ${mil(rP)} mil` : `real ${mil(rP)} mil · sem orçamento`}
      </p>
      <p className={`text-[9.5px] font-bold ${despesa ? (pT != null && pT > 1 ? 'text-red-700' : 'text-emerald-700') : corPP(mcR, mcO).split(' ')[1] || 'text-slate-700'}`}>
        {despesa ? (pT == null ? '' : `Despesa líquida ${T} ${pT > 1 ? 'acima' : 'abaixo'} do orçado em ${pct(Math.abs(pT - 1), 0)}`) : `MC % ${T}: real ${pct(mcR)} · orç. ${mcO == null ? '—' : pct(mcO)}`}
      </p>
      <div className="h-[130px] mt-1">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={dados} margin={{ top: 4, right: 4, left: -18, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="#eef2f7" />
            {ultimos.length > 0 && <ReferenceArea x1={ultimos[0]} x2={ultimos[ultimos.length - 1]} fill="#fde7d4" fillOpacity={0.7} />}
            <XAxis dataKey="m" tickFormatter={(m) => rotMes(m).charAt(0)} tick={{ fontSize: 9 }} />
            <YAxis tick={{ fontSize: 9 }} />
            <Tooltip labelFormatter={(m) => rotMes(m)} formatter={(v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil'} />
            <Bar isAnimationActive={false} dataKey="real" name="Realizado">{meses.map(m => <Cell key={m} fill={ultimos.includes(m) ? LARANJA : AZUL_CL} />)}</Bar>
            {/* sem orçamento (todos os meses zerados em mil): não desenha a linha pontilhada do orçado */}
            {dados.some(d => Math.round(d.orc)) && <Line isAnimationActive={false} dataKey="orc" name="Orçado" stroke={MARINHO} strokeDasharray="5 4" strokeWidth={1.5} dot={{ r: 2 }} />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

// Tabela mês a mês: Orç./Real por mês + blocos (antes dos 3 últimos, últimos 3, período) + colunas extras.
function TabelaMensal({ linhas, comAdm, meses, antes, ultimos, A, T, P, rotuloCab, valor, fmt, cor, extraTitulo, extra, extraCel }) {
  // sem o bloco "antes dos 3 últimos" (ex.: Jan–Ago) — retirado a pedido em 16/12/2026
  const blocos = [...meses.map(m => [rotMes(m), [m], ultimos.includes(m)]), [P, meses, false], [T, ultimos, false]]
  const corpo = linhas.slice(0, -1)
  const total = linhas[linhas.length - 1]
  const render = (l, i) => (
    <tr key={i} className={estiloLinha(l.tipo)}>
      <td className={`px-2 py-0.5 ${recuo(l.tipo)}`}>{l.rotulo}</td>
      {blocos.map(([, ms], j) => {
        const o = valor(l.keys, 'O', ms), r = valor(l.keys, 'R', ms)
        return <React.Fragment key={j}><td className="px-1.5 py-0.5 text-right tabular-nums">{fmt(o)}</td><td className={`px-1.5 py-0.5 text-right tabular-nums font-bold ${cor(r, o)}`}>{fmt(r)}</td></React.Fragment>
      })}
      {extra.map(([r, ms]) => { const c = extraCel(l.keys, ms); return <td key={r} className={`px-1.5 py-0.5 text-right tabular-nums font-bold ${c.cor}`}>{c.txt}</td> })}
    </tr>
  )
  return (
    <div className="overflow-x-auto border border-slate-200 rounded">
      <table className="text-[10.5px] border-collapse min-w-full">
        <thead>
          <tr className="text-white" style={{ background: MARINHO }}>
            <th className="px-2 py-1 text-left font-semibold min-w-[150px]">Departamento</th>
            {blocos.map(([r, , u], i) => <th key={i} colSpan={2} className="px-2 py-1 font-semibold border-l border-white/20" style={u ? { background: '#c55a11' } : undefined}>{r}</th>)}
            <th colSpan={extra.length} className="px-2 py-1 font-semibold border-l border-white/20 whitespace-nowrap">{extraTitulo}</th>
          </tr>
          <tr className="bg-slate-200 text-slate-700">
            <th className="px-2 py-0.5 text-left font-semibold">{rotuloCab}</th>
            {blocos.map((_, i) => <React.Fragment key={i}><th className="px-1.5 py-0.5 font-semibold text-right">Orç.</th><th className="px-1.5 py-0.5 font-semibold text-right">Real</th></React.Fragment>)}
            {extra.map(([r]) => <th key={r} className="px-1.5 py-0.5 font-semibold text-right whitespace-nowrap">{r}</th>)}
          </tr>
        </thead>
        <tbody>
          {corpo.map(render)}
          {comAdm && <tr className="border-t border-slate-100 bg-slate-50 text-slate-400"><td className="px-2 py-0.5">Administrativo (sem margem de contribuição)</td>{Array.from({ length: blocos.length * 2 + extra.length }).map((_, i) => <td key={i} className="px-1.5 py-0.5 text-right">—</td>)}</tr>}
          {render(total, 'tot')}
        </tbody>
      </table>
    </div>
  )
}

// Resumo da DRE mês a mês (orçado x realizado).
function ResumoDre({ s, keys, meses, P }) {
  const v = (t, ms, campo) => s(keys, t, ms, campo)
  const linhas = [
    { rot: '( = ) RECEITA LÍQUIDA', f: (t, ms) => v(t, ms, 'RL') },
    { rot: '( - ) Custos das Mercadorias/Serviços', f: (t, ms) => v(t, ms, 'CU') },
    { rot: '( = ) MARGEM DE CONTRIBUIÇÃO', f: (t, ms) => v(t, ms, 'MC'), forte: true },
    { rot: '% MARGEM DE CONTRIBUIÇÃO', f: (t, ms) => div(v(t, ms, 'MC'), v(t, ms, 'RL')), p: true },
    { rot: '( - ) Despesas e outras operacionais', f: (t, ms) => v(t, ms, 'DESP') },
    { rot: '( = ) RESULTADO OPERACIONAL', f: (t, ms) => v(t, ms, 'CONTRIB'), forte: true },
    { rot: '( - ) Financeiro e não operacional', f: (t, ms) => v(t, ms, 'FIN') + v(t, ms, 'NOP') },
    { rot: '( = ) RESULTADO ANTES DO IRPJ E CSLL', f: (t, ms) => v(t, ms, 'CONTRIB') + v(t, ms, 'FIN') + v(t, ms, 'NOP'), forte: true },
    { rot: '( - ) IRPJ e CSLL', f: (t, ms) => v(t, ms, 'IR') },
    { rot: '( = ) RESULTADO LÍQUIDO', f: (t, ms) => v(t, ms, 'RES'), forte: true },
    { rot: '% MARGEM LÍQUIDA', f: (t, ms) => { const rl = v(t, ms, 'RL'); return rl ? v(t, ms, 'RES') / rl * Math.sign(rl) : null }, p: true },
  ]
  const blocos = [...meses.map(m => [rotMes(m), [m]]), [`Total ${P}`, meses]]
  return (
    <div className="overflow-x-auto border border-slate-200 rounded">
      <table className="text-[10.5px] border-collapse min-w-full">
        <thead>
          <tr className="text-white" style={{ background: MARINHO }}>
            <th rowSpan={2} className="px-2 py-1 text-left font-semibold min-w-[200px]">Conta gerencial</th>
            {blocos.map(([r], i) => <th key={i} colSpan={2} className="px-2 py-1 font-semibold border-l border-white/20">{r}</th>)}
          </tr>
          <tr className="bg-slate-200 text-slate-700">{blocos.map((_, i) => <React.Fragment key={i}><th className="px-1.5 py-0.5 text-right font-semibold">Orç.</th><th className="px-1.5 py-0.5 text-right font-semibold">Real</th></React.Fragment>)}</tr>
        </thead>
        <tbody>
          {linhas.map(l => (
            <tr key={l.rot} className={`border-t border-slate-100 ${l.forte ? 'bg-slate-50 font-bold' : ''} ${l.p ? 'italic text-blue-800' : ''}`}>
              <td className="px-2 py-0.5 whitespace-nowrap">{l.rot}</td>
              {blocos.map(([, ms], i) => {
                const o = l.f('O', ms), r = l.f('R', ms)
                const c = l.p ? corPP(r, o) : l.forte ? (r >= o ? VERDE : VERMELHO) : ''
                return <React.Fragment key={i}><td className="px-1.5 py-0.5 text-right tabular-nums">{l.p ? pct(o) : mil(o)}</td><td className={`px-1.5 py-0.5 text-right tabular-nums font-bold ${c}`}>{l.p ? pct(r) : mil(r)}</td></React.Fragment>
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Fechamento: contribuição dos departamentos (mesma estrutura das tabelas de margem), centro administrativo e
// financeiro, não operacional e IRPJ/CSLL.
function Fechamento({ linhas, an, s, meses, ultimos, P, T }) {
  const cols = [['O', meses], ['R', meses], null, ['O', ultimos], ['R', ultimos], null]
  const linha = (rot, keys, campo, tipo = 'dep') => ({ rot, tipo, f: (t, ms) => typeof campo === 'function' ? campo(t, ms) : s(keys, t, ms, campo) })
  const corpo = []
  corpo.push({ cab: '1. Contribuição operacional dos departamentos (margem de contribuição − despesas do departamento)' })
  for (const l of linhas.slice(0, -1)) corpo.push(linha(l.rotulo, l.keys, 'CONTRIB', l.tipo))
  corpo.push(linha('Total dos departamentos', linhas[linhas.length - 1].keys, 'CONTRIB', 'grupo'))
  const adm = an.doGrupo('ADM')
  corpo.push({ cab: '2. Centro administrativo e financeiro (avaliado separadamente)' })
  corpo.push(linha('Despesas administrativas (líquidas)', adm, 'CONTRIB'))
  corpo.push(linha('Resultado financeiro (todos os centros)', an.todos, 'FIN'))
  corpo.push(linha('Total do centro administrativo e financeiro', null, (t, ms) => s(adm, t, ms, 'CONTRIB') + s(an.todos, t, ms, 'FIN'), 'grupo'))
  corpo.push({ cab: '3. Não operacional e IRPJ/CSLL' })
  corpo.push(linha('Não operacional', an.todos, 'NOP'))
  corpo.push(linha('IRPJ e CSLL', an.todos, 'IR'))
  corpo.push(linha('RESULTADO LÍQUIDO DO PERÍODO', an.todos, 'RES', 'final'))
  return (
    <div className="max-w-[1100px]">
      <Tabela cab={<>
        <th className="px-2 py-1 font-semibold text-left min-w-[320px]">R$ mil</th>
        <th className={TH}>Orç. {P}</th><th className={TH}>Real {P}</th><th className={TH}>Desvio {P}</th>
        <th className={TH}>Orç. {T}</th><th className={TH}>Real {T}</th><th className={TH}>Desvio {T}</th>
      </>}>
        {corpo.map((l, i) => l.cab ? (
          <tr key={i} className="bg-blue-50 font-bold border-t border-slate-200"><td colSpan={7} className="px-2 py-0.5">{l.cab}</td></tr>
        ) : (
          <tr key={i} className={l.tipo === 'final' ? 'bg-amber-100 font-bold border-t border-slate-300' : (l.tipo === 'grupo' || l.tipo === 'sub') ? 'bg-slate-50 font-bold border-t border-slate-200' : 'border-t border-slate-100'}>
            <td className={`px-2 py-0.5 ${recuo(l.tipo)}`}>{l.rot}</td>
            {cols.map((c, j) => {
              if (c) return <td key={j} className={TD}>{mil(l.f(c[0], c[1]))}</td>
              const ms = j < 3 ? meses : ultimos
              const d = l.f('R', ms) - l.f('O', ms)
              return <td key={j} className={`${TD} font-bold ${corDesvio(d)}`}>{milSinal(d)}</td>
            })}
          </tr>
        ))}
      </Tabela>
    </div>
  )
}
