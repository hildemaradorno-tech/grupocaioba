import React, { useMemo } from 'react'
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, Cell, ReferenceArea, LabelList, CartesianGrid } from 'recharts'
import { montarAnalise, despesasPorConta, GRUPOS } from './motorAnalise'

// Aba "Análise de Resultado" — modelo do relatório "Análise de Resultado · Orçado x Realizado" (PDF da Diretoria):
//  1. Resumo executivo (Receita Bruta, Receita Líquida, Margem Bruta por departamento) · 1.1 Despesas
//  2. Margem bruta por departamento (gráficos) · consolidada mensal · último trimestre · mês a mês (R$ e %)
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
const mil = (v, casas = 0) => (v / 1000).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
const milSinal = (v, casas = 0) => { const r = Number((v / 1000).toFixed(casas)); return (r > 0 ? '+' : '') + mil(v, casas) }
const pct = (v, casas = 1) => v == null || !Number.isFinite(v) ? '—' : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }) + '%'
const div = (a, b) => b ? a / b : null
const VERDE = 'bg-emerald-50 text-emerald-700', AMARELO = 'bg-amber-50 text-amber-700', VERMELHO = 'bg-red-50 text-red-700', CINZA = 'bg-slate-100 text-slate-500'
// % do orçado (receita/margem): ≥ 100% verde · 90–100% amarelo · < 90% vermelho
const corAting = (p) => p == null ? CINZA : p >= 1 ? VERDE : p >= 0.9 ? AMARELO : VERMELHO
// Despesa (cores invertidas): até 3% acima verde · 3–10% amarelo · mais de 10% vermelho
const corDesp = (p) => p == null ? CINZA : p <= 1.03 ? VERDE : p <= 1.10 ? AMARELO : VERMELHO
// MB % realizada × orçada: igual/acima verde · até 2 p.p. abaixo amarelo · pior vermelho
const corPP = (real, orc) => real == null || orc == null ? '' : real - orc >= -0.0005 ? VERDE : real - orc >= -0.02 ? AMARELO : VERMELHO
const corDesvio = (v) => Math.round(v / 1000) > 0 ? 'text-emerald-700' : Math.round(v / 1000) < 0 ? 'text-red-700' : 'text-slate-600'
const sOrc = (p) => p == null ? 's/ orç.' : pct(p, 0)
const LARANJA = '#e07b24', AZUL_CL = '#9fb3d9', MARINHO = '#1f3864'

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
const estiloLinha = (tipo) => tipo === 'total' ? 'bg-blue-50 font-bold border-t border-slate-300' : tipo === 'grupo' ? 'bg-slate-100 font-bold' : 'border-t border-slate-100'

// memo: só redesenha quando mudam os dados ou o período (não a cada estado da página).
export default React.memo(AnaliseResultado)
function AnaliseResultado({ fatos, visualPorId, meses }) {
  const ultimos = meses.slice(-3)
  const antes = meses.slice(0, -3)
  const P = faixa(meses), T = faixa(ultimos), A = faixa(antes)
  const an = useMemo(() => montarAnalise({ fatos, visualPorId, meses }), [fatos, visualPorId, meses])
  const desp = useMemo(() => despesasPorConta({ fatos, meses }), [fatos, meses])
  const s = (keys, t, ms, campo) => an.soma(keys, t, ms, campo)

  // Linhas por departamento: Veículos e Pós-venda (com subtotal) + total; Administrativo só quando pedido.
  const linhasDeps = (campo, { comAdm = false, comGrupos = true } = {}) => {
    const temValor = (keys) => ['O', 'R'].some(t => Math.abs(s(keys, t, meses, campo)) >= 0.5)
    const out = []
    const grupos = GRUPOS.filter(g => comAdm || g.id !== 'ADM')
    for (const g of grupos) {
      const keys = an.doGrupo(g.id)
      for (const d of an.deps.filter(x => x.grupo === g.id)) if (temValor([d.key])) out.push({ tipo: 'dep', rotulo: d.rotulo, keys: [d.key] })
      if (comGrupos && keys.length && temValor(keys)) out.push({ tipo: 'grupo', rotulo: g.rotulo, keys })
    }
    out.push({ tipo: 'total', rotulo: 'Total', keys: grupos.flatMap(g => an.doGrupo(g.id)) })
    return out
  }

  // Tabela padrão do resumo: Orç P | AV | Real P | AV | % P | Orç T | AV | Real T | AV | % T
  const tabelaResumo = ({ campo, sinal = 1, cor = corAting, opcoes }) => {
    const linhas = linhasDeps(campo, opcoes)
    const total = linhas[linhas.length - 1].keys
    const v = (keys, t, ms) => sinal * s(keys, t, ms, campo)
    const tot = { OP: v(total, 'O', meses), RP: v(total, 'R', meses), OT: v(total, 'O', ultimos), RT: v(total, 'R', ultimos) }
    return (
      <Tabela cab={<>
        <th className="px-2 py-1 font-semibold text-left min-w-[220px]">{opcoes?.comAdm ? 'Departamento' : 'Negócio / departamento'} (R$ mil)</th>
        <th className={TH}>Orç. {P}</th><th className={TH}>AV %</th><th className={TH}>Real {P}</th><th className={TH}>AV %</th><th className={TH}>% {P}</th>
        <th className={TH}>Orç. {T}</th><th className={TH}>AV %</th><th className={TH}>Real {T}</th><th className={TH}>AV %</th><th className={TH}>% {T}</th>
      </>}>
        {linhas.map((l, i) => {
          const OP = v(l.keys, 'O', meses), RP = v(l.keys, 'R', meses), OT = v(l.keys, 'O', ultimos), RT = v(l.keys, 'R', ultimos)
          const pP = Math.round(OP / 1000) ? RP / OP : null, pT = Math.round(OT / 1000) ? RT / OT : null
          return (
            <tr key={i} className={estiloLinha(l.tipo)}>
              <td className={`px-2 py-0.5 ${l.tipo === 'dep' ? 'pl-4' : ''}`}>{l.rotulo}</td>
              <td className={TD}>{mil(OP)}</td><td className={`${TD} text-blue-700`}>{pct(div(OP, tot.OP))}</td>
              <td className={TD}>{mil(RP)}</td><td className={`${TD} text-blue-700`}>{pct(div(RP, tot.RP))}</td>
              <td className={`${TD} font-bold ${cor(pP)}`}>{sOrc(pP)}</td>
              <td className={TD}>{mil(OT)}</td><td className={`${TD} text-blue-700`}>{pct(div(OT, tot.OT))}</td>
              <td className={TD}>{mil(RT)}</td><td className={`${TD} text-blue-700`}>{pct(div(RT, tot.RT))}</td>
              <td className={`${TD} font-bold ${cor(pT)}`}>{sOrc(pT)}</td>
            </tr>
          )
        })}
      </Tabela>
    )
  }

  // ── dados de margem bruta por departamento (gráficos e tabelas mês a mês)
  const depsMB = linhasDeps('MB')
  const totalMB = depsMB[depsMB.length - 1].keys
  const admKeys = an.doGrupo('ADM')
  const mbPct = (keys, t, ms) => div(s(keys, t, ms, 'MB'), s(keys, t, ms, 'RL'))

  // ── maiores aumentos de despesa por conta
  const despTotal = { O: -s(an.todos, 'O', meses, 'DESP'), R: -s(an.todos, 'R', meses, 'DESP') }
  const aumentos = desp.map(d => ({ ...d, aum: d.R - d.O })).filter(d => d.aum >= 500).sort((a, b) => b.aum - a.aum).slice(0, 6)

  if (!meses.length) return null
  return (
    <div className="space-y-8 text-slate-800">
      {/* 1. RESUMO EXECUTIVO */}
      <Secao numero="1." titulo="Resumo executivo" destaque="">
        <Subtitulo destaque="RECEITA BRUTA" texto="(faturamento bruto)" />
        {tabelaResumo({ campo: 'RB' })}
        <Subtitulo destaque="RECEITA LÍQUIDA" texto="(receita bruta − devoluções e descontos − impostos sobre vendas)" />
        {tabelaResumo({ campo: 'RL' })}
        <Subtitulo destaque="MARGEM BRUTA" texto="(receita líquida − custo das mercadorias e serviços vendidos)" />
        {tabelaResumo({ campo: 'MB' })}
      </Secao>

      {/* 1.1 DESPESAS */}
      <Secao numero="1.1" titulo="Resumo executivo das" destaque="DESPESAS">
        <Subtitulo destaque="DESPESAS" texto="por departamento (R$ mil)" />
        {tabelaResumo({ campo: 'DESP', sinal: -1, cor: corDesp, opcoes: { comAdm: true, comGrupos: false } })}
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

      {/* 2. MARGEM BRUTA — gráficos por departamento */}
      <Secao numero="2." destaque="MARGEM BRUTA">
        <div className="flex flex-wrap items-center gap-4 text-[10px] text-slate-600">
          <span className="flex items-center gap-1"><span className="w-5 border-t-2 border-dashed" style={{ borderColor: MARINHO }} /> Orçado (linha tracejada)</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3" style={{ background: AZUL_CL }} /> Realizado {A || '—'} (barra azul)</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3" style={{ background: LARANJA }} /> Realizado {T} (barra laranja)</span>
          <span className="flex items-center gap-1"><span className="w-3 h-3 bg-orange-100" /> Faixa = últimos 3 meses ({T})</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {depsMB.filter(l => l.tipo === 'dep').map(l => <MiniMB key={l.rotulo} rotulo={l.rotulo} keys={l.keys} s={s} meses={meses} ultimos={ultimos} P={P} T={T} />)}
          {admKeys.length > 0 && <MiniMB rotulo="Centro adm. e financeiro (despesa líquida)" keys={admKeys} s={s} meses={meses} ultimos={ultimos} P={P} T={T} despesa />}
          <MiniMB rotulo="Total (margem bruta)" keys={totalMB} s={s} meses={meses} ultimos={ultimos} P={P} T={T} destaque />
        </div>
      </Secao>

      {/* MARGEM BRUTA consolidada mensal */}
      <Secao destaque="MARGEM BRUTA" sub="consolidada mensal">
        <div className="h-[260px] border border-slate-200 rounded p-2">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={meses.map(m => ({ mes: rotMes(m), m, orc: s(totalMB, 'O', [m], 'MB') / 1000, real: s(totalMB, 'R', [m], 'MB') / 1000, p: div(s(totalMB, 'R', [m], 'MB'), s(totalMB, 'O', [m], 'MB')) }))} barGap={2}>
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              {ultimos.length > 0 && <ReferenceArea x1={rotMes(ultimos[0])} x2={rotMes(ultimos[ultimos.length - 1])} fill="#fde7d4" fillOpacity={0.7} />}
              <XAxis dataKey="mes" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} width={45} />
              <Tooltip formatter={(v) => Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) + ' mil'} />
              <Bar isAnimationActive={false} dataKey="orc" name="Orçado" fill="#c9d3e3" />
              <Bar isAnimationActive={false} dataKey="real" name="Realizado" >
                {meses.map(m => <Cell key={m} fill={ultimos.includes(m) ? LARANJA : AZUL_CL} />)}
                <LabelList isAnimationActive={false} dataKey="p" position="top" formatter={(v) => v == null ? '' : pct(v, 0)} style={{ fontSize: 10, fontWeight: 700, fill: '#b91c1c' }} />
              </Bar>
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <Tabela cab={<>
          <th className="px-2 py-1 font-semibold text-left">Margem bruta (R$ mil)</th>
          {meses.map(m => <th key={m} className={TH}>{rotMes(m)}</th>)}
          {antes.length > 0 && <th className={TH}>{A}</th>}<th className={TH}>{T}</th><th className={TH}>{P}</th>
        </>}>
          {(() => {
            const cols = [...meses.map(m => [m]), ...(antes.length ? [antes] : []), ultimos, meses]
            return <>
              <tr className="border-t border-slate-100"><td className="px-2 py-0.5">Orçado</td>{cols.map((c, i) => <td key={i} className={TD}>{mil(s(totalMB, 'O', c, 'MB'))}</td>)}</tr>
              <tr className="border-t border-slate-100 font-bold"><td className="px-2 py-0.5">Realizado</td>{cols.map((c, i) => <td key={i} className={TD}>{mil(s(totalMB, 'R', c, 'MB'))}</td>)}</tr>
              <tr className="border-t border-slate-100"><td className="px-2 py-0.5">% do orçado</td>{cols.map((c, i) => { const p = div(s(totalMB, 'R', c, 'MB'), s(totalMB, 'O', c, 'MB')); return <td key={i} className={`${TD} font-bold ${corAting(p)}`}>{sOrc(p)}</td> })}</tr>
              <tr className="border-t border-slate-100"><td className="px-2 py-0.5">MB % orçada</td>{cols.map((c, i) => <td key={i} className={TD}>{pct(mbPct(totalMB, 'O', c))}</td>)}</tr>
              <tr className="border-t border-slate-100"><td className="px-2 py-0.5">MB % realizada</td>{cols.map((c, i) => <td key={i} className={`${TD} font-bold ${corPP(mbPct(totalMB, 'R', c), mbPct(totalMB, 'O', c))}`}>{pct(mbPct(totalMB, 'R', c))}</td>)}</tr>
            </>
          })()}
        </Tabela>
      </Secao>

      {/* MARGEM BRUTA do último trimestre por departamento */}
      <Secao destaque="MARGEM BRUTA" sub={`dos últimos 3 meses (${T}) por departamento`}>
        <Tabela minW="min-w-[1100px]" cab={<>
          <th className="px-2 py-1 font-semibold text-left min-w-[200px]">Departamento</th>
          {ultimos.map(m => <th key={m} className={TH}>{rotMes(m)} %</th>)}<th className={TH}>{T} %</th>
          <th className={TH}>Orç. {T} (R$ mil)</th><th className={TH}>AV %</th><th className={TH}>Real {T} (R$ mil)</th><th className={TH}>AV %</th>
          <th className={TH}>Desvio (R$ mil)</th><th className={TH}>MB % orç.</th><th className={TH}>MB % real</th><th className={`${TH} text-left`}>MB % real x orçada ({T})</th>
        </>}>
          {(() => {
            const totO = s(totalMB, 'O', ultimos, 'MB'), totR = s(totalMB, 'R', ultimos, 'MB')
            const linhas = depsMB.slice(0, -1)
            const render = (l, i) => {
              const O = s(l.keys, 'O', ultimos, 'MB'), R = s(l.keys, 'R', ultimos, 'MB')
              const pO = mbPct(l.keys, 'O', ultimos), pR = mbPct(l.keys, 'R', ultimos)
              const dif = pO == null || pR == null ? null : pR - pO
              const txt = pO == null || !Math.round(O / 1000) ? 'Sem orçamento' : Math.abs(dif) < 0.0005 ? 'Igual ao orçado (0,0 p.p.)' : `${dif > 0 ? 'Acima' : 'Abaixo'} do orçado (${dif > 0 ? '+' : ''}${(dif * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} p.p.)`
              return (
                <tr key={i} className={estiloLinha(l.tipo)}>
                  <td className={`px-2 py-0.5 ${l.tipo === 'dep' ? 'pl-4' : ''}`}>{l.rotulo}</td>
                  {ultimos.map(m => { const p = Math.round(s(l.keys, 'O', [m], 'MB') / 1000) ? div(s(l.keys, 'R', [m], 'MB'), s(l.keys, 'O', [m], 'MB')) : null; return <td key={m} className={`${TD} font-bold ${corAting(p)}`}>{sOrc(p)}</td> })}
                  {(() => { const p = Math.round(O / 1000) ? R / O : null; return <td className={`${TD} font-bold ${corAting(p)}`}>{sOrc(p)}</td> })()}
                  <td className={TD}>{mil(O)}</td><td className={`${TD} text-blue-700`}>{pct(div(O, totO))}</td>
                  <td className={TD}>{mil(R)}</td><td className={`${TD} text-blue-700`}>{pct(div(R, totR))}</td>
                  <td className={TD}>{milSinal(R - O)}</td>
                  <td className={TD}>{pO == null || !Math.round(O / 1000) ? '—' : pct(pO)}</td>
                  <td className={`${TD} font-bold ${corPP(pR, Math.round(O / 1000) ? pO : null)}`}>{pct(pR)}</td>
                  <td className={`px-2 py-0.5 font-semibold whitespace-nowrap ${txt.startsWith('Abaixo') ? 'text-red-700' : txt.startsWith('Sem') ? 'text-slate-700' : 'text-emerald-700'}`}>{txt}</td>
                </tr>
              )
            }
            return <>{linhas.map(render)}{admKeys.length > 0 && (
              <tr className="border-t border-slate-100 bg-slate-50 text-slate-400"><td className="px-2 py-0.5">Administrativo (sem margem bruta)</td>{Array.from({ length: ultimos.length + 10 }).map((_, i) => <td key={i} className={TD}>—</td>)}</tr>
            )}{render(depsMB[depsMB.length - 1], 'tot')}</>
          })()}
        </Tabela>
      </Secao>

      {/* MARGEM BRUTA mês a mês (R$) e (%) */}
      <Secao destaque="MARGEM BRUTA" sub={`do período — orçado x realizado, mês a mês (R$ mil)`}>
        <TabelaMensal linhas={depsMB} meses={meses} antes={antes} ultimos={ultimos} A={A} T={T} P={P}
          valor={(keys, t, ms) => s(keys, t, ms, 'MB')} fmt={(v) => mil(v)} cor={(r, o) => corAting(Math.round(o / 1000) ? r / o : null)}
          extra={[[`% orç. ${T}`, ultimos], [`% orç. ${P}`, meses]]} extraValor={(keys, ms) => { const o = s(keys, 'O', ms, 'MB'); return Math.round(o / 1000) ? s(keys, 'R', ms, 'MB') / o : null }} extraFmt={sOrc} extraCor={corAting} />
      </Secao>
      <Secao destaque="MARGEM BRUTA EM %" sub={`por departamento, mês a mês — orçada x realizada`}>
        <TabelaMensal linhas={depsMB} meses={meses} antes={antes} ultimos={ultimos} A={A} T={T} P={P}
          valor={(keys, t, ms) => mbPct(keys, t, ms)} fmt={(v) => pct(v)} cor={(r, o) => corPP(r, o)}
          extra={[[`Δ p.p. ${T}`, ultimos], [`Δ p.p. ${P}`, meses]]} extraValor={(keys, ms) => { const r = mbPct(keys, 'R', ms), o = mbPct(keys, 'O', ms); return r == null || o == null ? null : (r - o) * 100 }}
          extraFmt={(v) => v == null ? '—' : (v > 0 ? '+' : '') + v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} extraCor={(v) => v == null ? '' : v >= 0 ? 'text-emerald-700' : 'text-red-700'} />
      </Secao>

      {/* 3. RESUMO DA DRE */}
      <Secao numero="3." destaque="RESUMO DA DRE" sub="— orçado x realizado, mês a mês (R$ mil)">
        <ResumoDre s={s} keys={an.todos} meses={meses} P={P} />
      </Secao>

      {/* 4. FECHAMENTO */}
      <Secao numero="4." destaque="FECHAMENTO DO PERÍODO" sub="— totalização">
        <p className="text-[11px] text-slate-600"><strong>Ótica de trabalho:</strong> cada departamento é avaliado pela sua contribuição operacional (margem bruta menos as despesas do próprio departamento). As despesas administrativas e o resultado financeiro formam um centro de resultado separado, avaliado à parte. Valores em R$ mil; desvio = realizado − orçado (verde melhora o resultado, vermelho piora).</p>
        <Fechamento an={an} s={s} meses={meses} ultimos={ultimos} P={P} T={T} />
      </Secao>
    </div>
  )
}

// Gráfico pequeno de margem bruta de um departamento (barras realizado, linha tracejada orçado, faixa dos últimos 3 meses).
function MiniMB({ rotulo, keys, s, meses, ultimos, P, T, despesa, destaque }) {
  const campo = despesa ? 'CONTRIB' : 'MB'
  const val = (t, ms) => (despesa ? -1 : 1) * s(keys, t, ms, campo)
  const dados = meses.map(m => ({ mes: rotMes(m).charAt(0), m, real: val('R', [m]) / 1000, orc: val('O', [m]) / 1000 }))
  const oP = val('O', meses), rP = val('R', meses), oT = val('O', ultimos), rT = val('R', ultimos)
  const pT = Math.round(oT / 1000) ? rT / oT : null, pP = Math.round(oP / 1000) ? rP / oP : null
  const cor = despesa ? corDesp : corAting
  const mbR = div(s(keys, 'R', ultimos, 'MB'), s(keys, 'R', ultimos, 'RL')), mbO = div(s(keys, 'O', ultimos, 'MB'), s(keys, 'O', ultimos, 'RL'))
  return (
    <div className={`p-2 rounded ${destaque ? 'border-2 border-[#1f3864]' : 'border border-slate-200'}`}>
      <p className="text-[11px] font-bold text-[#1f3864] truncate" title={rotulo}>{rotulo}</p>
      <span className={`inline-block mt-1 px-1.5 rounded text-[10px] font-bold ${cor(pT)}`}>{T} {pT == null ? 's/ orç.' : pct(pT, 0)}</span>
      <p className="text-[9.5px] text-slate-600 mt-0.5">
        {P} {pP == null ? '' : pct(pP, 0) + ' · '}{Math.round(oP / 1000) ? `orç. ${mil(oP)} mil x real ${mil(rP)} mil` : `real ${mil(rP)} mil · sem orçamento`}
      </p>
      <p className={`text-[9.5px] font-bold ${despesa ? (pT != null && pT > 1 ? 'text-red-700' : 'text-emerald-700') : corPP(mbR, mbO).split(' ')[1] || 'text-slate-700'}`}>
        {despesa ? (pT == null ? '' : `Despesa líquida ${T} ${pT > 1 ? 'acima' : 'abaixo'} do orçado em ${pct(Math.abs(pT - 1), 0)}`) : `MB % ${T}: real ${pct(mbR)} · orç. ${mbO == null ? '—' : pct(mbO)}`}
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
            <Line isAnimationActive={false} dataKey="orc" name="Orçado" stroke={MARINHO} strokeDasharray="5 4" strokeWidth={1.5} dot={{ r: 2 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

// Tabela mês a mês: Orç./Real por mês + blocos (antes dos 3 últimos, últimos 3, período) + colunas extras.
function TabelaMensal({ linhas, meses, antes, ultimos, A, T, P, valor, fmt, cor, extra, extraValor, extraFmt, extraCor }) {
  const blocos = [...meses.map(m => [rotMes(m), [m], ultimos.includes(m)]), ...(antes.length ? [[A, antes, false]] : []), [T, ultimos, false], [P, meses, false]]
  return (
    <div className="overflow-x-auto border border-slate-200 rounded">
      <table className="text-[10.5px] border-collapse min-w-full">
        <thead>
          <tr className="text-white" style={{ background: MARINHO }}>
            <th rowSpan={2} className="px-2 py-1 text-left font-semibold min-w-[150px]">Departamento</th>
            {blocos.map(([r, , u], i) => <th key={i} colSpan={2} className="px-2 py-1 font-semibold border-l border-white/20" style={u ? { background: '#c55a11' } : undefined}>{r}</th>)}
            {extra.map(([r]) => <th key={r} rowSpan={2} className="px-2 py-1 font-semibold text-right border-l border-white/20 whitespace-nowrap">{r}</th>)}
          </tr>
          <tr className="bg-slate-200 text-slate-700">
            {blocos.map((_, i) => <React.Fragment key={i}><th className="px-1.5 py-0.5 font-semibold text-right">Orç.</th><th className="px-1.5 py-0.5 font-semibold text-right">Real</th></React.Fragment>)}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, i) => (
            <tr key={i} className={estiloLinha(l.tipo)}>
              <td className={`px-2 py-0.5 ${l.tipo === 'dep' ? 'pl-4' : ''}`}>{l.rotulo}</td>
              {blocos.map(([, ms], j) => {
                const o = valor(l.keys, 'O', ms), r = valor(l.keys, 'R', ms)
                return <React.Fragment key={j}><td className="px-1.5 py-0.5 text-right tabular-nums">{fmt(o)}</td><td className={`px-1.5 py-0.5 text-right tabular-nums font-bold ${cor(r, o)}`}>{fmt(r)}</td></React.Fragment>
              })}
              {extra.map(([r, ms]) => { const v = extraValor(l.keys, ms); return <td key={r} className={`px-1.5 py-0.5 text-right tabular-nums font-bold ${extraCor(v)}`}>{extraFmt(v)}</td> })}
            </tr>
          ))}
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
    { rot: '( = ) MARGEM BRUTA (resultado bruto)', f: (t, ms) => v(t, ms, 'MB'), forte: true },
    { rot: '% MARGEM BRUTA', f: (t, ms) => div(v(t, ms, 'MB'), v(t, ms, 'RL')), p: true },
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

// Fechamento: contribuição dos departamentos, centro administrativo e financeiro, não operacional e IRPJ/CSLL.
function Fechamento({ an, s, meses, ultimos, P, T }) {
  const cols = [['O', meses], ['R', meses], null, ['O', ultimos], ['R', ultimos], null]
  const linha = (rot, keys, campo, tipo = 'dep') => ({ rot, tipo, f: (t, ms) => typeof campo === 'function' ? campo(t, ms) : s(keys, t, ms, campo) })
  const temValor = (keys) => ['O', 'R'].some(t => Math.abs(s(keys, t, meses, 'CONTRIB')) >= 0.5)
  const corpo = []
  corpo.push({ cab: '1. Contribuição operacional dos departamentos (margem bruta − despesas do departamento)' })
  const depKeys = []
  for (const g of GRUPOS.filter(x => x.id !== 'ADM')) {
    const keys = an.doGrupo(g.id)
    for (const d of an.deps.filter(x => x.grupo === g.id)) if (temValor([d.key])) corpo.push(linha(d.rotulo, [d.key], 'CONTRIB'))
    if (keys.length && temValor(keys)) corpo.push(linha(g.rotulo, keys, 'CONTRIB', 'grupo'))
    depKeys.push(...keys)
  }
  corpo.push(linha('Total dos departamentos', depKeys, 'CONTRIB', 'grupo'))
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
          <tr key={i} className={l.tipo === 'final' ? 'bg-amber-100 font-bold border-t border-slate-300' : l.tipo === 'grupo' ? 'bg-slate-50 font-bold border-t border-slate-200' : 'border-t border-slate-100'}>
            <td className={`px-2 py-0.5 ${l.tipo === 'dep' ? 'pl-4' : ''}`}>{l.rot}</td>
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
