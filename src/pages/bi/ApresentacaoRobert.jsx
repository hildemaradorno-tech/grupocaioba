// Aba "Apresentação" do Monitor Robert Automation (17/12/2026): slides em React (nunca PDF/PPT/imagem) que
// apresentam o Robert e os números dele no período do filtro De/até (e setor/processo) da tela.
// Recebe as execuções e os horários agendados já filtrados pelo BiRpaExecucoes.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import {
  Bot, ChevronLeft, ChevronRight, Maximize2, Minimize2, CheckCircle2, XCircle, Timer, Users, Building2,
  CalendarCheck, Clock,
  Sparkles, Zap, MousePointerClick, ShieldCheck, Code2, FileScan, Workflow, BrainCircuit,
} from 'lucide-react'
import logoCaioba from '../../assets/logo-caioba-grupo-pdf.png'
import simboloCaioba from '../../assets/logo-grupo.png'

const pctNum = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null)
const fmtPct = (v) => (v == null ? '—' : `${String(v).replace('.', ',')}%`)
const fmtInt = (n) => (n || 0).toLocaleString('pt-BR')
const fmtDiaMes = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
const fmtData = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const fmtHoras = (seg) => {
  if (!seg) return '0 min'
  const h = Math.floor(seg / 3600), m = Math.round((seg % 3600) / 60)
  return h ? `${fmtInt(h)} h ${m ? `${m} min` : ''}`.trim() : `${m} min`
}
// Cor da barra de cada causa provável (classes fixas para o Tailwind gerar)
const COR_BARRA = { equipamento: 'bg-violet-500', internet: 'bg-amber-500', robo: 'bg-red-500', sistema: 'bg-sky-500', outra: 'bg-slate-400' }
const semAcento =(s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '')

// Identidade visual (17/12/2026): cores da marca Caiobá (azul #04438C, amarelo #F2AE00) e logos do grupo
const AZUL = '#04438C'
// Fatias da pizza de setores: tons da marca (azul, amarelo) e complementares
const CORES_PIZZA = ['#04438C', '#F2AE00', '#2E7BD6', '#0F9D8A', '#E4572E', '#7C5CC4', '#6B7A90', '#9BC53D']
const FUNDO_ESCURO = 'radial-gradient(circle at 88% 12%, rgba(242,174,0,0.20), transparent 38%),'
  + ' radial-gradient(circle at 8% 95%, rgba(59,130,246,0.28), transparent 45%),'
  + ' linear-gradient(135deg, #011631 0%, #022a5c 50%, #04438C 100%)'
const FUNDO_CLARO = 'radial-gradient(circle at 100% 0%, rgba(4,67,140,0.06), transparent 35%),'
  + ' radial-gradient(circle at 0% 100%, rgba(242,174,0,0.07), transparent 35%),'
  + ' linear-gradient(180deg, #ffffff 0%, #f5f7fb 100%)'

// pagina/total/rodape chegam pelo cloneElement do player
function Slide({ children, escuro, pagina, total, rodape }) {
  return (
    <div className={`absolute inset-0 overflow-hidden ${escuro ? 'text-white' : 'text-slate-800'}`} style={{ background: escuro ? FUNDO_ESCURO : FUNDO_CLARO }}>
      {/* Símbolo do grupo como marca d'água */}
      <img src={simboloCaioba} alt="" aria-hidden className={`pointer-events-none select-none absolute -right-[6%] -bottom-[14%] w-[42%] ${escuro ? 'opacity-[0.08]' : 'opacity-[0.045]'}`} />
      {/* Faixa da marca no topo */}
      <div className="absolute top-0 left-0 right-0 h-[0.9%] min-h-[4px]" style={{ background: `linear-gradient(90deg, ${AZUL} 0%, ${AZUL} 70%, #F2AE00 70%, #F2AE00 100%)` }} />
      <div className="relative h-full flex flex-col px-[6%] pt-[4.5%] pb-[8.5%]">{children}</div>
      {/* Rodapé: logo do grupo, título e número do slide — a capa (slide 1) fica sem rodapé */}
      {pagina !== 1 && <div className={`absolute left-0 right-0 bottom-0 h-[7%] flex items-center justify-between px-[6%] border-t ${escuro ? 'border-white/10' : 'border-slate-200/80'}`}>
        {/* Na capa e no encerramento as logos já estão grandes no centro */}
        <span className="inline-flex items-center">
          {!escuro && <img src={logoCaioba} alt="Grupo Caiobá" className="h-[clamp(12px,1.7vw,24px)] w-auto object-contain" />}
        </span>
        <span className={`text-[clamp(8px,0.8vw,11px)] font-semibold uppercase tracking-[0.18em] ${escuro ? 'text-white/60' : 'text-slate-400'}`}>{rodape}</span>
        <span className={`text-[clamp(8px,0.85vw,12px)] font-bold tabular-nums ${escuro ? 'text-white/70' : 'text-slate-400'}`}>{pagina} / {total}</span>
      </div>}
    </div>
  )
}

function Titulo({ sup, children }) {
  return (
    <div className="mb-[3%]">
      {sup && (
        <p className="flex items-center gap-2 text-[clamp(10px,1.1vw,14px)] font-bold uppercase tracking-[0.2em]" style={{ color: AZUL }}>
          <span className="inline-block h-[3px] w-[clamp(16px,2vw,28px)] rounded-full bg-[#F2AE00]" /> {sup}
        </p>
      )}
      <h2 className="mt-1 text-[clamp(18px,2.6vw,36px)] font-extrabold tracking-tight text-slate-900">{children}</h2>
    </div>
  )
}

function Numero({ icone: Icone, valor, rotulo, sub, cor = 'text-[#04438C]' }) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/85 shadow-sm p-[6%] flex flex-col justify-between">
      <Icone className={`h-[clamp(16px,2vw,28px)] w-[clamp(16px,2vw,28px)] ${cor}`} />
      <div className="mt-2">
        <p className={`text-[clamp(20px,3.2vw,46px)] font-extrabold leading-none tabular-nums ${cor}`}>{valor}</p>
        <p className="mt-1 text-[clamp(10px,1.1vw,15px)] font-semibold text-slate-700">{rotulo}</p>
        {sub && <p className="text-[clamp(9px,0.9vw,12px)] text-slate-400">{sub}</p>}
      </div>
    </div>
  )
}

export default function ApresentacaoRobert({ execs, slots, ini, fim, filtroTexto, logo, causaErro, causas }) {
  const caixa = useRef(null)
  const [atual, setAtual] = useState(0)
  const [cheia, setCheia] = useState(false)

  const n = useMemo(() => {
    const suc = execs.filter(e => e.status === 'Sucesso')
    const err = execs.filter(e => e.status === 'Erro')
    const nomeProc = (e) => e.processo?.nome || e.robo
    const setorDe = (e) => e.processo?.setor || e.pasta || '—'
    const robos = new Map()
    const setores = new Map()
    execs.forEach(e => {
      const kr = semAcento(nomeProc(e))
      if (!robos.has(kr)) robos.set(kr, { nome: nomeProc(e), setor: setorDe(e), execs: 0, suc: 0, err: 0, seg: 0 })
      const r = robos.get(kr); r.execs++; r.seg += e.duracao_seg || 0; if (e.status === 'Sucesso') r.suc++; else r.err++
      const ks = semAcento(setorDe(e))
      if (!setores.has(ks)) setores.set(ks, { nome: setorDe(e), robos: new Set(), execs: 0, suc: 0, seg: 0 })
      const s = setores.get(ks); s.robos.add(kr); s.execs++; s.seg += e.duracao_seg || 0; if (e.status === 'Sucesso') s.suc++
    })
    const tempoRobo = execs.reduce((t, e) => t + (e.duracao_seg || 0), 0)
    const tempoHumano = suc.reduce((t, e) => t + ((e.processo?.tempo_humano_min || 0) * 60), 0)
    const agendados = slots.filter(s => s.status !== 'Aguardando')
    const cumpridos = agendados.filter(s => s.status === 'Sucesso').length
    const naoExec = agendados.filter(s => s.status === 'Não executado').length
    const porCausa = {}
    err.forEach(e => { const c = causaErro(e.erro); porCausa[c.chave] = (porCausa[c.chave] || 0) + 1 })
    const dias = new Map()
    for (let d = new Date(`${ini}T12:00:00`); d.toISOString().slice(0, 10) <= fim; d = new Date(d.getTime() + 86400000)) {
      const iso = d.toISOString().slice(0, 10)
      dias.set(iso, { dia: fmtDiaMes(iso), Sucesso: 0, Erro: 0 })
    }
    execs.forEach(e => { const r = dias.get(e.inicio.slice(0, 10)); if (r) r[e.status === 'Sucesso' ? 'Sucesso' : 'Erro']++ })
    return {
      total: execs.length, suc: suc.length, err: err.length,
      taxaSuc: pctNum(suc.length, execs.length), taxaErr: pctNum(err.length, execs.length),
      robos: [...robos.values()].sort((a, b) => b.execs - a.execs || a.nome.localeCompare(b.nome)),
      setores: [...setores.values()].map(s => ({ ...s, robos: s.robos.size })).sort((a, b) => b.execs - a.execs),
      tempoRobo, tempoHumano, agendados: agendados.length, cumpridos, naoExec,
      taxaAgenda: pctNum(cumpridos, agendados.length), porCausa,
      dias: [...dias.values()],
    }
  }, [execs, slots, ini, fim, causaErro])

  const periodo = ini === fim ? fmtData(ini) : `${fmtData(ini)} a ${fmtData(fim)}`

  const slides = [
    // 1. Capa
    <Slide escuro key="capa">
      <div className="flex-1 flex flex-col items-center justify-center text-center gap-[3%]">
        <img src={logo} alt="Robert Automation" className="w-[clamp(52px,6.5vw,94px)] h-[clamp(52px,6.5vw,94px)] rounded-2xl object-cover shadow-2xl ring-2 ring-white/20" />
        <p className="mt-[1%] text-[clamp(10px,1.2vw,16px)] font-bold uppercase tracking-[0.3em] text-[#F2AE00]">Apresentação de resultados</p>
        <h1 className="text-[clamp(28px,5vw,72px)] font-extrabold tracking-tight leading-none">Robert Automation</h1>
        <p className="text-[clamp(12px,1.5vw,20px)] text-sky-100/90">Automação de processos (RPA) do Grupo Caiobá</p>
        <p className="mt-[2%] inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-4 py-1.5 text-[clamp(11px,1.2vw,16px)] font-semibold">
          <CalendarCheck className="h-4 w-4" /> {periodo}{filtroTexto ? ` · ${filtroTexto}` : ''}
        </p>
        {/* Logo do Grupo Caiobá sem fundo, centralizada abaixo da data (17/12/2026) */}
        <img src={logoCaioba} alt="Grupo Caiobá" className="mt-[3%] h-[clamp(26px,3.6vw,52px)] w-auto object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.35)]" />
      </div>
    </Slide>,

    // 2. Quem é o Robert Automation (17/12/2026: conteúdo de https://www.roberty.app/sobre/)
    <Slide key="sobre">
      <Titulo sup="Quem é o Robert Automation">Um robô que trabalha enquanto a equipe analisa e toma decisões</Titulo>
      <div className="flex-1 min-h-0 grid grid-cols-5 gap-[3%]">
        {/* Esquerda: o que é + como trabalha */}
        <div className="col-span-3 flex flex-col gap-[3%] min-h-0">
          <div className="space-y-[2%] text-[clamp(10px,1.2vw,17px)] leading-snug text-slate-600">
            <p>O <strong className="text-slate-900">Robert Automation</strong> roda na <strong className="text-slate-900">Roberty</strong>, plataforma brasileira de <strong className="text-slate-900">hiperautomação</strong> do grupo Lecom, que sustenta processos críticos de governos, organizações internacionais e grandes empresas da América Latina.</p>
            <p>Aqui no Grupo Caiobá o Robert <strong className="text-slate-900">agiliza os processos operacionais repetitivos</strong>: acessa sistemas e ferramentas como uma pessoa faria e, nos horários agendados, faz a <strong className="text-slate-900">extração de relatórios e arquivos</strong>, executa <strong className="text-slate-900">procedimentos operacionais nos sistemas</strong> (importações, cruzamentos, envios). Cada execução fica registrada com <strong className="text-slate-900">log, duração, resultado e evidências</strong>.</p>
          </div>
          <div className="grid grid-cols-3 gap-[3%]">
            {/* Só os títulos (17/12/2026): os textos de cada quadro foram retirados a pedido do usuário */}
            {[[Sparkles, 'Simples'], [Zap, 'Ágil'], [MousePointerClick, 'Intuitivo']].map(([I, t]) => (
              <div key={t} className="rounded-xl border border-[#04438C]/15 bg-white/70 shadow-sm p-[7%] flex items-center justify-center">
                <p className="flex items-center gap-1.5 text-[clamp(10px,1.15vw,16px)] font-bold text-[#04438C]"><I className="h-[1.1em] w-[1.1em]" /> {t}</p>
              </div>
            ))}
          </div>
        </div>
        {/* Direita: o que a plataforma oferece */}
        <div className="col-span-2 flex flex-col gap-[3%] min-h-0">
          <p className="text-[clamp(8px,0.85vw,12px)] font-bold uppercase tracking-[0.2em] text-[#04438C]">O que a plataforma Roberty oferece</p>
          <div className="flex-1 min-h-0 grid grid-cols-1 gap-[4%] content-start">
            {[[Workflow, 'RPA no-code', 'robôs em fluxo visual para web, desktop e sistemas sem API'],
              [Code2, 'RPA full-code', 'robôs em Node.js ou Python, versionados no GitHub'],
              [BrainCircuit, 'Agentes de IA', 'com base de conhecimento, regras de segurança e escalada para pessoas'],
              [FileScan, 'Documentos (IDP)', 'imagens e PDFs viram dados estruturados'],
              [ShieldCheck, 'Segurança e governança', 'acesso, credenciais, dados e IA protegidos por padrão']].map(([I, t, s]) => (
              <div key={t} className="flex items-start gap-2">
                <I className="h-[clamp(12px,1.3vw,18px)] w-[clamp(12px,1.3vw,18px)] text-[#04438C] shrink-0 mt-0.5" />
                <p className="text-[clamp(8px,0.9vw,13px)] leading-snug text-slate-500"><strong className="text-slate-800">{t}</strong> — {s}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Slide>,

    // 3. Números do período
    <Slide key="numeros">
      <Titulo sup={`Números · ${periodo}`}>O Robert em números</Titulo>
      <div className="flex-1 grid grid-cols-4 grid-rows-2 gap-[2%]">
        <Numero icone={Bot} valor={fmtInt(n.robos.length)} rotulo="Robôs executados" />
        <Numero icone={Building2} valor={fmtInt(n.setores.length)} rotulo="Setores atendidos" />
        <Numero icone={Clock} valor={fmtInt(n.total)} rotulo="Execuções" />
        <Numero icone={CalendarCheck} valor={fmtPct(n.taxaAgenda)} rotulo="Agenda cumprida" />
        <Numero icone={CheckCircle2} valor={fmtPct(n.taxaSuc)} rotulo="Taxa de sucesso" cor="text-emerald-600" />
        <Numero icone={XCircle} valor={fmtPct(n.taxaErr)} rotulo="Taxa de erro" cor="text-red-600" />
        <Numero icone={Timer} valor={fmtHoras(n.tempoRobo)} rotulo="Tempo total de robô" cor="text-slate-700" />
        <Numero icone={Users} valor={fmtHoras(n.tempoHumano)} rotulo="Tempo humano poupado" cor="text-amber-600" />
      </div>
    </Slide>,

    // 4. Por setor
    <Slide key="setores">
      <Titulo sup="Onde o Robert trabalha">Setores atendidos</Titulo>
      {/* Pizza (17/12/2026): dos 100% dos robôs executados no período, quanto está em cada setor */}
      {n.setores.length ? (() => {
        const totalRobos = n.setores.reduce((t, s) => t + s.robos, 0)
        const fatias = [...n.setores].sort((a, b) => b.robos - a.robos)
          .map((s, i) => ({ setor: String(s.nome).toUpperCase(), robos: s.robos, pct: pctNum(s.robos, totalRobos), cor: CORES_PIZZA[i % CORES_PIZZA.length] }))
        return (
          <div className="flex-1 min-h-0 grid grid-cols-5 gap-[3%] items-center">
            <div className="col-span-3 h-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={fatias} dataKey="robos" nameKey="setor" innerRadius="52%" outerRadius="88%" paddingAngle={2} stroke="#fff" strokeWidth={2}
                    label={({ pct }) => fmtPct(pct)} labelLine={false} isAnimationActive={false}>
                    {fatias.map(f => <Cell key={f.setor} fill={f.cor} />)}
                  </Pie>
                  <Tooltip contentStyle={{ fontSize: 12 }} formatter={(v, nome) => [`${v} ${v === 1 ? 'robô' : 'robôs'}`, nome]} />
                </PieChart>
              </ResponsiveContainer>
              {/* Total no meio da rosca */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <p className="text-[clamp(20px,3vw,44px)] font-extrabold leading-none" style={{ color: AZUL }}>{fmtInt(totalRobos)}</p>
                <p className="text-[clamp(9px,0.95vw,13px)] font-semibold text-slate-500">robôs</p>
              </div>
            </div>
            <div className="col-span-2 space-y-[4%]">
              {fatias.map(f => (
                <div key={f.setor} className="flex items-center gap-3">
                  <span className="h-[clamp(10px,1.1vw,16px)] w-[clamp(10px,1.1vw,16px)] rounded-sm shrink-0" style={{ background: f.cor }} />
                  <p className="flex-1 min-w-0 truncate text-[clamp(10px,1.2vw,17px)] font-bold text-slate-800">{f.setor}</p>
                  <p className="text-[clamp(10px,1.2vw,17px)] font-extrabold tabular-nums" style={{ color: AZUL }}>{fmtPct(f.pct)}</p>
                  <p className="w-[22%] text-right text-[clamp(9px,0.95vw,13px)] text-slate-400 tabular-nums">{f.robos} {f.robos === 1 ? 'robô' : 'robôs'}</p>
                </div>
              ))}
            </div>
          </div>
        )
      })() : <p className="pt-10 text-center text-slate-400">Nenhuma execução no período.</p>}
    </Slide>,

    // 5. Erros por causa provável (slides Robôs e Dia a dia retirados em 17/12/2026)
    <Slide key="erros">
      <Titulo sup="Onde melhorar">Erros por causa provável</Titulo>
      <div className="flex-1 flex flex-col justify-center gap-[3%]">
        {n.err ? causas.filter(c => n.porCausa[c.chave]).sort((a, b) => n.porCausa[b.chave] - n.porCausa[a.chave]).map(c => {
          const q = n.porCausa[c.chave]
          return (
            <div key={c.chave}>
              <div className="flex items-baseline justify-between gap-3 mb-1">
                <p className="text-[clamp(11px,1.3vw,18px)] font-bold text-slate-800">{c.rotulo}</p>
                <p className="text-[clamp(11px,1.3vw,18px)] font-extrabold tabular-nums text-slate-700">{fmtInt(q)} <span className="text-[0.75em] font-semibold text-slate-400">({fmtPct(pctNum(q, n.err))})</span></p>
              </div>
              <div className="h-[clamp(8px,1vw,14px)] rounded-full bg-slate-100 overflow-hidden">
                <div className={`h-full rounded-full ${COR_BARRA[c.chave] || 'bg-slate-400'}`} style={{ width: `${(q / n.err) * 100}%` }} />
              </div>
              <p className="mt-1 text-[clamp(8px,0.9vw,12px)] text-slate-400">{c.explica}</p>
            </div>
          )
        }) : (
          <p className="text-center text-[clamp(14px,2vw,26px)] font-bold text-emerald-600">Nenhum erro no período. 🎉</p>
        )}
      </div>
    </Slide>,

    // 6. Encerramento
    <Slide escuro key="fim">
      <div className="flex-1 flex flex-col items-center justify-center text-center gap-[3%]">
        <div className="flex items-center gap-[clamp(10px,1.6vw,22px)]">
          <span className="rounded-xl bg-white px-[clamp(10px,1.3vw,18px)] py-[clamp(6px,0.9vw,12px)] shadow-xl">
            <img src={logoCaioba} alt="Grupo Caiobá" className="h-[clamp(22px,3vw,44px)] w-auto object-contain" />
          </span>
          <span className="h-[clamp(28px,4vw,56px)] w-px bg-white/25" />
          <img src={logo} alt="Robert Automation" className="w-[clamp(44px,5.5vw,80px)] h-[clamp(44px,5.5vw,80px)] rounded-2xl object-cover shadow-xl" />
        </div>
        <p className="text-[clamp(10px,1.1vw,15px)] font-bold uppercase tracking-[0.3em] text-[#F2AE00]">Resultado do período</p>
        <h2 className="text-[clamp(22px,3.6vw,52px)] font-extrabold tracking-tight">
          {fmtInt(n.total)} execuções · {fmtPct(n.taxaSuc)} de sucesso
        </h2>
        <p className="text-[clamp(12px,1.5vw,20px)] text-sky-100/90">
          {fmtHoras(n.tempoRobo)} de trabalho do robô{n.tempoHumano ? ` e ${fmtHoras(n.tempoHumano)} de trabalho manual poupado` : ''}.
        </p>
        <p className="text-[clamp(10px,1.1vw,14px)] text-white/60">{periodo} · Monitor Robert Automation — Portal de Gestão</p>
      </div>
    </Slide>,
  ]

  const total = slides.length
  const ir = (d) => setAtual(a => Math.min(total - 1, Math.max(0, a + d)))

  useEffect(() => {
    const tecla = (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); ir(1) }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); ir(-1) }
    }
    const fs = () => setCheia(!!document.fullscreenElement)
    window.addEventListener('keydown', tecla)
    document.addEventListener('fullscreenchange', fs)
    return () => { window.removeEventListener('keydown', tecla); document.removeEventListener('fullscreenchange', fs) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [total])

  const alternarCheia = () => {
    if (document.fullscreenElement) document.exitFullscreen?.()
    else caixa.current?.requestFullscreen?.()
  }

  return (
    <div ref={caixa} className={`flex flex-col gap-2 ${cheia ? 'bg-slate-900 p-4 justify-center h-screen' : ''}`}>
      <div className={`relative w-full overflow-hidden rounded-xl border border-slate-200 shadow-sm ${cheia ? 'max-h-[calc(100vh-70px)] aspect-video mx-auto' : 'aspect-video'}`}>
        {React.cloneElement(slides[atual], { pagina: atual + 1, total, rodape: `Robert Automation · ${periodo}` })}
      </div>
      <div className={`flex items-center justify-between gap-2 ${cheia ? 'text-slate-200' : 'text-slate-600'}`}>
        <div className="flex items-center gap-1">
          {slides.map((_, i) => (
            <button key={i} type="button" onClick={() => setAtual(i)} title={`Slide ${i + 1}`}
              className={`h-2 rounded-full transition-all ${i === atual ? 'w-6 bg-[#04438C]' : 'w-2 bg-slate-300 hover:bg-slate-400'}`} />
          ))}
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold">
          <button type="button" onClick={() => ir(-1)} disabled={atual === 0} className="p-1.5 rounded-md hover:bg-slate-100/20 disabled:opacity-30" title="Anterior (←)"><ChevronLeft className="h-4 w-4" /></button>
          <span className="tabular-nums">{atual + 1} / {total}</span>
          <button type="button" onClick={() => ir(1)} disabled={atual === total - 1} className="p-1.5 rounded-md hover:bg-slate-100/20 disabled:opacity-30" title="Próximo (→)"><ChevronRight className="h-4 w-4" /></button>
          <button type="button" onClick={alternarCheia} className="ml-2 inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-300/50 hover:bg-slate-100/20" title="Tela cheia">
            {cheia ? <><Minimize2 className="h-3.5 w-3.5" /> Sair</> : <><Maximize2 className="h-3.5 w-3.5" /> Tela cheia</>}
          </button>
        </div>
      </div>
    </div>
  )
}
