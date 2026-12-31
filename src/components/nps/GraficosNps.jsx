import React, { useEffect, useRef, useState } from 'react'

// Gráficos do BI Pesquisa NPS DAF (30/12/2026), desenhados em SVG com as medidas e cores do painel da DAF (Route
// Automotive), a pedido do usuário ("exatamente conforme as imagens"). valor null = sem resposta no mês.
export const COR = { verde: '#0c8a16', amarelo: '#ecc638', vermelho: '#ff0000', azul: '#004a93', trilho: '#def6ff', insatisfacao: '#c74134', satisfacao: '#38766f' }
// Fonte dos gráficos do painel da DAF (padrão do Highcharts): mais fina que a Segoe em negrito.
const FONTE_GRAFICO = "'Lucida Grande', 'Lucida Sans Unicode', Verdana, Arial, sans-serif"
const ponto = (v) => v.toFixed(1)
const semZero = (v) => String(Number(v.toFixed(1))) // 70, 85.7
export const virgula = (v) => v.toFixed(1).replace('.', ',')

// ── Velocímetro de −100 a 100: vermelho até 0, amarelo até 40, verde até 100 ───────────────────────────────
const G = { verm: '#c1232b', amar: '#fcce10', verde: '#0c8a16' }
const corZona = (v) => (v < 0 ? G.verm : v < 40 ? G.amar : G.verde)
export function Velocimetro({ valor, titulo }) {
  const CX = 218, CY = 170, R = 140.5
  const pt = (v, r) => { const a = Math.PI * (1 - (v + 100) / 200); return [CX + r * Math.cos(a), CY - r * Math.sin(a)] }
  const arco = (de, ate, cor) => {
    const [x1, y1] = pt(de, R), [x2, y2] = pt(ate, R)
    return <path d={`M${x1} ${y1} A${R} ${R} 0 0 1 ${x2} ${y2}`} stroke={cor} strokeWidth="18.5" strokeLinecap="round" fill="none" />
  }
  const riscos = []
  for (let v = -100; v <= 100; v += 4) {
    const maior = v % 20 === 0
    const [x1, y1] = pt(v, 119), [x2, y2] = pt(v, maior ? 94 : 106.5)
    riscos.push(<line key={v} x1={x1} y1={y1} x2={x2} y2={y2} stroke={corZona(v)} strokeWidth={maior ? 5 : 1.1} />)
  }
  const rotulos = []
  for (let v = -100; v <= 100; v += 20) {
    const [x, y] = pt(v, 163)
    rotulos.push(<text key={v} x={x} y={y} fontSize="20" fill="#464646" textAnchor="middle" dominantBaseline="central" transform={`rotate(${v * 0.9} ${x} ${y})`}>{v}</text>)
  }
  return (
    <svg viewBox="40 -10 356 200" className="w-full max-w-[356px] mx-auto block" role="img" aria-label={`${titulo}: ${valor === null ? 'sem respostas' : ponto(valor)}`}>
      {arco(0, 100, G.verde)}{arco(0, 40, G.amar)}{arco(-100, 0, G.verm)}
      {riscos}{rotulos}
      {valor !== null && (
        <g transform={`translate(${CX} ${CY}) rotate(${valor * 0.9})`} fill={corZona(valor)}>
          <path d="M0 -119 L1.5 -119 L2.2 -100 L12 -80 L0 -85 L-12 -80 L-2.2 -100 L-1.5 -119 Z" />
        </g>
      )}
      <text x={CX} y={CY - 13} fontSize={valor === null ? 16 : 32} fontWeight="700" fill={valor === null ? '#94a3b8' : corZona(valor)} textAnchor="middle">
        {valor === null ? 'Sem respostas' : ponto(valor)}
      </text>
    </svg>
  )
}

// ── Evolução: linha do NPS em cima das colunas empilhadas 0–100% ───────────────────────────────────────────
// serie = [{ mes, rotulo, base, promotores, neutros, detratores, nps }]
const LEGENDA = [[COR.verde, '9 e 10', 52], [COR.amarelo, '7 e 8', 137.5], [COR.vermelho, '0 a 6', 214.5]]
export function EvolucaoNps({ serie }) {
  // O desenho acompanha a largura do card (letras sempre do mesmo tamanho), para ficar ao lado do velocímetro.
  const ref = useRef(null)
  const [W, setW] = useState(1379)
  const [naLinha, setNaLinha] = useState(false) // mouse na linha do NPS: colunas claras, como no painel da DAF
  const [mesFoco, setMesFoco] = useState(null) // coluna do mês sob o mouse: quadrinho com os valores e halo no ponto
  useEffect(() => {
    const medir = () => { const w = ref.current?.clientWidth; if (w) setW(Math.max(520, Math.floor(w))) }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  const X0 = W < 1000 ? 21 : 34, LARG = W - X0 * 2, TOPO = 189, ALT = 65, passo = LARG / Math.max(serie.length, 1)
  const larg = Math.min(52, Math.max(passo * 0.48, Math.min(32, passo * 0.7)))
  const cx = (i) => X0 + passo * (i + 0.5)
  const y = (n) => TOPO - n * (ALT / 100)
  // Mês sem resposta quebra a linha em vez de ligar os vizinhos.
  let d = '', aberto = false
  serie.forEach((s, i) => { if (s.nps === null) { aberto = false; return } d += `${aberto ? 'L' : 'M'}${cx(i)} ${y(s.nps)} `; aberto = true })
  const aoMover = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W, py = ((e.clientY - r.top) / r.height) * 300
    const i = Math.floor((px - X0) / passo)
    setMesFoco(py > 70 && py < TOPO + ALT + 30 && i >= 0 && i < serie.length ? i : null)
  }
  const m = mesFoco === null ? null : serie[mesFoco]
  return (
    <div ref={ref} className="w-full relative">
      <svg viewBox={`0 0 ${W} 300`} className="w-full h-auto block" fontFamily={FONTE_GRAFICO} onMouseMove={aoMover} onMouseLeave={() => setMesFoco(null)} role="img" aria-label="Evolução do índice mês a mês">
        <g transform={`translate(${X0 - 34} 0)`}>
        <rect x="34" y="16.5" width="304" height="28" fill="#fff" stroke="#ccc" />
        {LEGENDA.map(([cor, nome, x]) => (
          <g key={nome}><circle cx={x} cy="30.5" r="6.7" fill={cor} /><text x={x + 15} y="35.5" fontSize="12" fontWeight="700" fill="#333">{nome}</text></g>
        ))}
        <line x1="283" x2="301" y1="31" y2="31" stroke={COR.azul} strokeWidth="2" /><circle cx="292" cy="31" r="4.6" fill={COR.azul} />
        <text x="306" y="35.5" fontSize="12" fontWeight="700" fill="#333">NPS</text>
        </g>
        <line x1={X0} x2={X0 + LARG} y1={TOPO + ALT + 0.5} y2={TOPO + ALT + 0.5} stroke="#ccd6eb" />
        {serie.map((s, i) => {
          const x = cx(i) - larg / 2
          if (s.nps === null) {
            return (
              <g key={s.mes}>
                <text x={cx(i)} y={TOPO + ALT - 8} fontSize="11.8" fill="#94a3b8" textAnchor="middle">sem respostas</text>
                <text x={cx(i)} y={TOPO + ALT + 21} fontSize="11.8" fill="#666" textAnchor="middle">{s.rotulo}</text>
              </g>
            )
          }
          const hV = s.promotores * ALT / 100, hA = s.neutros * ALT / 100, hR = s.detratores * ALT / 100
          // Como no painel da DAF: entre amarelo e vermelho só cabe um rótulo, o do maior. Todos no title.
          const empate = Math.abs(s.detratores - s.neutros) < 0.01
          const vermelhoMaior = s.detratores > 0 && (empate ? s.detratores >= 16 : s.detratores > s.neutros)
          // Faixa fina: o rótulo sobe para não passar do eixo.
          const yMenor = Math.min(vermelhoMaior ? TOPO + ALT - hR / 2 : TOPO + hV + hA / 2, TOPO + ALT - 10)
          return (
            <g key={s.mes} opacity={naLinha ? 0.2 : 1} style={{ transition: 'opacity .15s' }}>
              {hV > 0 && <rect x={x} y={TOPO} width={larg} height={hV} fill={COR.verde} stroke="#fff" />}
              {hA > 0 && <rect x={x} y={TOPO + hV} width={larg} height={hA} fill={COR.amarelo} stroke="#fff" />}
              {hR > 0 && <rect x={x} y={TOPO + hV + hA} width={larg} height={hR} fill={COR.vermelho} stroke="#fff" />}
              {hV > 0 && <text x={cx(i)} y={TOPO + hV / 2 + 4.5} fontSize="11.8" fontWeight="700" fill="#fff" textAnchor="middle">{semZero(s.promotores)}</text>}
              <text x={cx(i)} y={yMenor + 4.5} fontSize="11.8" fontWeight="700" fill={vermelhoMaior ? '#fff' : '#000'} textAnchor="middle">{semZero(vermelhoMaior ? s.detratores : s.neutros)}</text>
              <text x={cx(i)} y={TOPO + ALT + 21} fontSize="11.8" fill="#666" textAnchor="middle">{s.rotulo}</text>
            </g>
          )
        })}
        <path d={d} fill="none" stroke={COR.azul} strokeWidth="2" strokeLinejoin="round" pointerEvents="none" />
        <path d={d} fill="none" stroke="transparent" strokeWidth="16" onMouseEnter={() => setNaLinha(true)} onMouseLeave={() => setNaLinha(false)} />
        {serie.map((s, i) => s.nps !== null && (
          <g key={s.mes} onMouseEnter={() => setNaLinha(true)} onMouseLeave={() => setNaLinha(false)}>
            <circle cx={cx(i)} cy={y(s.nps)} r="10" fill={COR.azul} opacity={mesFoco === i ? 0.25 : 0} />
            <circle cx={cx(i)} cy={y(s.nps)} r="4.6" fill={COR.azul} />
            <text x={cx(i) - 1} y={y(s.nps) - 11} fontSize="11.8" fontWeight="700" fill="#000" stroke="#fff" strokeWidth="2" paintOrder="stroke" textAnchor="middle">{ponto(s.nps)}</text>
          </g>
        ))}
      </svg>
      {m && (
        <div className="absolute z-10 pointer-events-none -translate-x-1/2 -translate-y-full rounded border border-[#004a93]/40 bg-white shadow-md px-2.5 py-1.5 whitespace-nowrap text-[11px] leading-[15px] text-slate-700"
          style={{ left: `clamp(48px, ${(cx(mesFoco) / W) * 100}%, calc(100% - 66px))`, top: `${((m.nps === null ? TOPO : y(m.nps) - 25) / 300) * 100}%` }}>
          <p className="text-[10px] text-slate-500 text-center">{m.rotulo} — {m.base} resposta{m.base === 1 ? '' : 's'}</p>
          {m.nps === null ? <p className="text-center text-slate-500">Sem respostas</p> : (
            <>
              <p className="text-[14px] leading-[18px] font-bold text-center text-[#004a93]">NPS {ponto(m.nps)}</p>
              {[[COR.verde, '9 e 10', m.promotores], [COR.amarelo, '7 e 8', m.neutros], [COR.vermelho, '0 a 6', m.detratores]].map(([cor, nome, v]) => (
                <p key={nome} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: cor }} />{nome}<strong className="ml-auto pl-4">{virgula(v)}%</strong>
                </p>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  )
}

// ── Rosca ──────────────────────────────────────────────────────────────────────────────────────────────────
// pct null = sem respostas; semIntegracao = o dado não existe nos arquivos.
export function Rosca({ pct = null, texto, sub, cor = COR.azul, tamanho = 158, semIntegracao = false, titulo }) {
  const C = 82, R = 71.5, L = 20
  const v = Math.min(Math.max(pct ?? 0, 0), 100)
  const a = (Math.PI * 2 * v) / 100 - Math.PI / 2
  const mostra = !semIntegracao && pct !== null
  return (
    <svg viewBox="0 0 164 164" width={tamanho} className="max-w-full mx-auto block" role="img"
      aria-label={`${titulo || ''}: ${semIntegracao ? 'sem integração' : mostra ? texto : 'sem respostas'}`}>
      <circle cx={C} cy={C} r={R} fill="none" stroke="#dcdcdc" strokeWidth={L + 1.6} />
      <circle cx={C} cy={C} r={R} fill="none" stroke={COR.trilho} strokeWidth={L} />
      {mostra && (v >= 99.99
        ? <circle cx={C} cy={C} r={R} fill="none" stroke={cor} strokeWidth={L} />
        : v <= 0 ? <circle cx={C} cy={C - R} r={L / 2} fill={cor} />
          : <path d={`M${C} ${C - R} A${R} ${R} 0 ${v > 50 ? 1 : 0} 1 ${C + R * Math.cos(a)} ${C + R * Math.sin(a)}`} fill="none" stroke={cor} strokeWidth={L} strokeLinecap="round" />)}
      {mostra
        ? <text x={C} y={sub ? C - 3 : C + 6} fontSize={sub ? 24 : 22} fontWeight="700" textAnchor="middle" fill="#000">{texto}</text>
        : semIntegracao
          ? <text textAnchor="middle" fontSize="14" fill="#94a3b8"><tspan x={C} y={C - 3}>Sem</tspan><tspan x={C} y={C + 14}>integração</tspan></text>
          : <text x={C} y={C + 5} textAnchor="middle" fontSize="13" fill="#94a3b8">Sem respostas</text>}
      {mostra && sub && <text x={C} y={C + 22} fontSize="15" textAnchor="middle" fill="#8a8a8a">{sub}</text>}
    </svg>
  )
}

// ── Casos Considerados: % de Red Flag dos 3 últimos meses (escala do menor ao maior, como na DAF) ───────────
export function CasosConsiderados({ serie }) {
  const [foco, setFoco] = useState(null)
  const vals = serie.filter(s => s.pct !== null).map(s => s.pct)
  const min = Math.min(...vals), max = Math.max(...vals)
  const x = (i) => (serie.length === 1 ? 148 : 60 + (i * 176) / (serie.length - 1))
  const y = (v) => (max === min ? 43 : 60 - ((v - min) / (max - min)) * 35)
  const pts = serie.map((s, i) => ({ ...s, x: x(i), y: s.pct === null ? null : y(s.pct) }))
  const p = foco === null ? null : pts[foco]
  return (
    <div className="relative w-full max-w-[296px] mx-auto">
      <svg viewBox="0 0 296 100" className="w-full block" role="group" aria-label="Casos considerados nos últimos meses">
        <polyline points={pts.filter(q => q.y !== null).map(q => `${q.x},${q.y}`).join(' ')} fill="none" stroke="#e4e4fd" strokeWidth="4" />
        {pts.map((q, i) => (
          <g key={q.mes} tabIndex={0} role="img" style={{ outline: 'none' }}
            aria-label={`${q.rotulo}: ${q.pct === null ? 'sem respostas' : `${virgula(q.pct)}%, ${q.casos} Red Flag em ${q.total} entrevistas`}`}
            onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(null)} onFocus={() => setFoco(i)} onBlur={() => setFoco(null)}>
            {/* Área do mouse: a coluna inteira do mês, não só o ponto. */}
            <rect x={q.x - 44} y="0" width="88" height="100" fill="transparent" />
            {q.y !== null && foco === i && <circle cx={q.x} cy={q.y} r="9" fill="#0000ff" opacity="0.2" />}
            {q.y !== null && <circle cx={q.x} cy={q.y} r={foco === i ? 5 : 4} fill="#0000ff" />}
            <text x={q.x} y="86" fontSize="15" fill="#666" textAnchor="middle" fontFamily="Arial, sans-serif">{q.rotulo}</text>
          </g>
        ))}
      </svg>
      {p && (
        <div className="absolute z-10 pointer-events-none -translate-x-1/2 -translate-y-full rounded border border-[#0000ff]/40 bg-white shadow-md px-2.5 py-1.5 text-center whitespace-nowrap"
          style={{ left: `${(p.x / 296) * 100}%`, top: `calc(${p.y ?? 43}% - 10px)` }}>
          <p className="text-[10px] leading-[13px] text-slate-500">{p.rotulo}</p>
          {p.pct === null ? <p className="text-[12px] text-slate-500">Sem respostas</p> : (
            <>
              <p className="text-[14px] leading-[18px] font-bold text-slate-900">{virgula(p.pct)}%</p>
              <p className="text-[10px] leading-[13px] text-slate-600">{p.casos} Red Flag{p.casos === 1 ? '' : 's'} em {p.total} entrevista{p.total === 1 ? '' : 's'}</p>
            </>
          )}
        </div>
      )}
    </div>
  )
}

// ── Status de Realização ───────────────────────────────────────────────────────────────────────────────────
// itens = [{ nome, valor (0–100 ou null = sem integração), cor }]
export function StatusRealizacao({ itens }) {
  return (
    <div>
      <div className="grid grid-cols-12">
        {itens.map(it => {
          const sem = it.valor === null
          return (
            <div key={it.nome} className="flex flex-col items-center min-w-0" title={sem ? `${it.nome}: sem integração` : `${it.nome}: ${virgula(it.valor)}%`}>
              <span className="h-7 w-7 rounded-full border border-[#aaa] flex items-center justify-center text-[12px] text-[#555] whitespace-nowrap">
                {sem ? '' : `${Math.round(it.valor)}%`}
              </span>
              <span className="relative mt-[13px] h-[175px] w-[19px] bg-[#cbcbcb] block">
                {!sem && <span className="absolute inset-x-0 bottom-0 block" style={{ height: `${it.valor}%`, backgroundColor: it.cor }} />}
              </span>
              <span className="mt-3 min-h-[75px] flex flex-col items-center justify-center text-center text-[9px] lg:text-[10px] leading-[16px] xl:text-[12px] xl:leading-[19px] 2xl:text-[15px] 2xl:leading-[25px] text-[#555]">{it.nome}</span>
              <span className="h-4 text-[7px] leading-[8px] xl:text-[9px] xl:leading-[9px] 2xl:text-[10px] text-slate-400 text-center">{sem ? 'Sem integração' : ''}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
