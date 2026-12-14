import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, FileDown, LayoutGrid, ListTree, Maximize, Minimize, X } from 'lucide-react'
import { getApresentacao, PALCO_W } from './catalogo'
import Palco, { useFonteApresentacao } from './Palco'
import PdfApresentacao from './PdfApresentacao'

const VOLTAR = '/treinamentos/apresentacoes'
const OCULTAR_CONTROLES_MS = 2500

// Player de apresentação: cobre a área de conteúdo (ao lado do menu lateral) e
// escala o palco 1280 × 720 para caber. O slide atual fica na URL (?slide=N),
// então dá pra recarregar ou mandar o link de um slide específico.
//
// Teclado: → ↓ PageDown Espaço Enter = próximo · ← ↑ PageUp Backspace = anterior
//          Home/End = primeiro/último · F = tela cheia · G = grade · I = índice · Esc = sair
//
// Índice (botão no canto superior esquerdo): seções (slide.secao) como títulos
// e os slides de cada seção como subtítulos; clicar vai direto para o slide.

// Agrupa slides seguidos da mesma seção: [{ secao, capa, itens: [{ i, titulo }] }]
// Slide com `capa: true` é a capa da seção: não vira subtítulo — o próprio
// título da seção no índice leva até ele.
function montarIndice(slides) {
  const grupos = []
  slides.forEach((s, i) => {
    const secao = s.secao || 'Slides'
    let g = grupos[grupos.length - 1]
    if (!g || g.secao !== secao) { g = { secao, capa: null, primeiro: i, itens: [] }; grupos.push(g) }
    if (s.capa && g.capa == null && !g.itens.length) g.capa = i
    else g.itens.push({ i, titulo: s.titulo })
  })
  return grupos
}
export default function ApresentacaoPlayer() {
  useFonteApresentacao()
  const { slug } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const apresentacao = getApresentacao(slug)
  const total = apresentacao?.slides.length || 0

  const limitar = useCallback((i) => Math.min(Math.max(i, 0), Math.max(total - 1, 0)), [total])
  const atual = limitar((parseInt(searchParams.get('slide'), 10) || 1) - 1)
  const ir = useCallback((i) => setSearchParams({ slide: String(limitar(i) + 1) }, { replace: true }), [limitar, setSearchParams])

  const raizRef = useRef(null)
  const areaRef = useRef(null)
  const [area, setArea] = useState({ w: window.innerWidth, h: window.innerHeight })
  const [telaCheia, setTelaCheia] = useState(false)
  const [grade, setGrade] = useState(false)
  const [indice, setIndice] = useState(false)
  const [controles, setControles] = useState(true)
  const gruposIndice = React.useMemo(() => montarIndice(apresentacao?.slides || []), [apresentacao])
  const timerRef = useRef(null)

  // PDF: menu (apresentação inteira ou por seção do índice) e geração em andamento
  const [menuPdf, setMenuPdf] = useState(false)
  const [pdf, setPdf] = useState(null) // { slides, nome }
  const baixarPdf = useCallback((grupo) => {
    if (!apresentacao) return
    const empresa = apresentacao.empresa ? ` - ${apresentacao.empresa}` : ''
    if (!grupo) {
      setPdf({ slides: apresentacao.slides, nome: `${apresentacao.titulo}${empresa}` })
    } else {
      const fim = grupo.primeiro + (grupo.capa != null ? 1 : 0) + grupo.itens.length
      setPdf({ slides: apresentacao.slides.slice(grupo.primeiro, fim), nome: `${apresentacao.titulo}${empresa} - ${grupo.secao}` })
    }
    setMenuPdf(false)
  }, [apresentacao])

  // O player ocupa só a área de conteúdo (o <main> do layout), sem passar por
  // baixo do menu lateral. Na tela cheia do navegador o próprio navegador
  // estica o elemento para o monitor inteiro.
  const [caixa, setCaixa] = useState(null)
  useLayoutEffect(() => {
    const main = raizRef.current?.closest('main')
    if (!main) return
    // Começa onde o <main> começa (à direita do menu lateral) e vai até a borda da
    // janela: o <main> pode ter largura máxima, e aí sobrava uma faixa preta à direita.
    const medir = () => {
      const r = main.getBoundingClientRect()
      const left = Math.max(0, r.left)
      const top = Math.max(0, r.top)
      setCaixa({ left, top, width: window.innerWidth - left, height: window.innerHeight - top })
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(main)
    window.addEventListener('resize', medir)
    return () => { ro.disconnect(); window.removeEventListener('resize', medir) }
  }, [])

  // Tamanho disponível → escala do palco
  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setArea({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Barra de controles some com o mouse parado
  const mostrarControles = useCallback(() => {
    setControles(true)
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setControles(false), OCULTAR_CONTROLES_MS)
  }, [])
  useEffect(() => { mostrarControles(); return () => clearTimeout(timerRef.current) }, [mostrarControles])

  // Tela cheia do navegador
  useEffect(() => {
    const onChange = () => setTelaCheia(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])
  const alternarTelaCheia = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen?.()
    else raizRef.current?.requestFullscreen?.().catch(() => {})
  }, [])
  // Ao sair do player, sai também da tela cheia
  useEffect(() => () => { if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}) }, [])

  const sair = useCallback(() => navigate(VOLTAR), [navigate])

  // Teclado
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (pdf) return
      const k = e.key
      if (menuPdf) {
        if (k === 'Escape') { e.preventDefault(); setMenuPdf(false) }
        return
      }
      if (grade) {
        if (k === 'Escape' || k === 'g' || k === 'G') { e.preventDefault(); setGrade(false) }
        return
      }
      if (k === 'i' || k === 'I') { e.preventDefault(); setIndice(v => !v); return }
      if (indice && k === 'Escape') { e.preventDefault(); setIndice(false); return }
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k)) { e.preventDefault(); ir(atual + 1) }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k)) { e.preventDefault(); ir(atual - 1) }
      else if (k === 'Home') { e.preventDefault(); ir(0) }
      else if (k === 'End') { e.preventDefault(); ir(total - 1) }
      else if (k === 'f' || k === 'F') { e.preventDefault(); alternarTelaCheia() }
      else if (k === 'g' || k === 'G') { e.preventDefault(); setGrade(true) }
      else if (k === 'Escape' && !document.fullscreenElement) { e.preventDefault(); sair() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [atual, total, grade, indice, menuPdf, pdf, ir, alternarTelaCheia, sair])

  if (!apresentacao) {
    return (
      <div className="p-6">
        <p className="text-sm text-slate-600">Apresentação não encontrada.</p>
        <Link to={VOLTAR} className="text-sm text-violet-600 hover:underline">Voltar para Apresentações</Link>
      </div>
    )
  }

  const Slide = apresentacao.slides[atual].Componente
  const Proximo = atual + 1 < total ? apresentacao.slides[atual + 1].Componente : null

  // Clique no slide: terço esquerdo volta, o resto avança
  const onClickPalco = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    if (e.clientX - r.left < r.width / 3) ir(atual - 1)
    else ir(atual + 1)
  }

  const btn = 'p-2 rounded-md text-white/85 hover:text-white hover:bg-white/15 disabled:opacity-30 disabled:hover:bg-transparent transition-colors'

  return (
    <div
      ref={raizRef}
      className="fixed z-[1000] bg-black select-none"
      style={{ cursor: controles ? 'default' : 'none', ...(caixa || { inset: 0, visibility: 'hidden' }) }}
      onMouseMove={mostrarControles}
    >
      <style>{'@keyframes aprSlideEntrada{from{opacity:0}to{opacity:1}}'}</style>

      {/* Palco */}
      <div ref={areaRef} className="absolute inset-0">
        <div key={atual} onClick={onClickPalco} style={{ animation: 'aprSlideEntrada .35s ease-out' }}>
          <Palco Componente={Slide} largura={area.w} altura={area.h} />
        </div>
      </div>

      {/* Próximo slide renderizado fora da tela, só pra já carregar as fotos */}
      {Proximo && (
        <div aria-hidden style={{ position: 'absolute', left: -10000, top: 0, visibility: 'hidden' }}>
          <Palco Componente={Proximo} escala={0.1} />
        </div>
      )}

      {/* Barra de progresso */}
      <div className="absolute left-0 bottom-0 h-1 bg-white/10 w-full">
        <div className="h-full bg-violet-400 transition-all duration-300" style={{ width: `${((atual + 1) / total) * 100}%` }} />
      </div>

      {/* Controles */}
      <div
        className={`absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-slate-900/80 backdrop-blur rounded-full px-2 py-1 shadow-lg transition-opacity duration-300 ${controles || grade || menuPdf ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onMouseMove={e => e.stopPropagation()}
        onMouseEnter={() => { clearTimeout(timerRef.current); setControles(true) }}
        onMouseLeave={mostrarControles}
      >
        <button type="button" className={btn} onClick={sair} title="Sair (Esc)"><X className="h-4 w-4" /></button>
        <div className="w-px h-5 bg-white/20 mx-1" />
        <button type="button" className={btn} onClick={() => ir(atual - 1)} disabled={atual === 0} title="Anterior (←)"><ChevronLeft className="h-5 w-5" /></button>
        <span className="text-white/90 text-xs font-semibold tabular-nums px-2 min-w-[64px] text-center">{atual + 1} / {total}</span>
        <button type="button" className={btn} onClick={() => ir(atual + 1)} disabled={atual === total - 1} title="Próximo (→)"><ChevronRight className="h-5 w-5" /></button>
        <div className="w-px h-5 bg-white/20 mx-1" />
        <button type="button" className={btn} onClick={() => setGrade(g => !g)} title="Todos os slides (G)"><LayoutGrid className="h-4 w-4" /></button>
        <button type="button" className={btn} onClick={alternarTelaCheia} title={telaCheia ? 'Sair da tela cheia (F)' : 'Tela cheia (F)'}>
          {telaCheia ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
        </button>
        <button type="button" className={`${btn} ${menuPdf ? 'bg-white/15 text-white' : ''}`} onClick={() => setMenuPdf(v => !v)} title="Baixar PDF">
          <FileDown className="h-4 w-4" />
        </button>

        {/* Menu do PDF: apresentação inteira ou uma seção do índice */}
        {menuPdf && (
          <div className="absolute bottom-full right-0 mb-2 w-80 max-h-[60vh] flex flex-col rounded-xl bg-slate-950/95 backdrop-blur border border-white/10 shadow-2xl overflow-hidden">
            <div className="px-4 pt-3 pb-2 text-[11px] font-bold uppercase tracking-wider text-white/50">Baixar PDF</div>
            <button type="button" onClick={() => baixarPdf(null)}
              className="mx-2 mb-2 flex items-center gap-2.5 rounded-lg bg-violet-500/20 px-3 py-2 text-left text-sm font-semibold text-white hover:bg-violet-500/30">
              <FileDown className="h-4 w-4 text-violet-300 shrink-0" />
              <span className="flex-1">Apresentação completa</span>
              <span className="text-xs font-normal text-white/50 tabular-nums">{total} slides</span>
            </button>
            <div className="px-4 pb-1 text-[11px] font-bold uppercase tracking-wider text-white/40">Por tema</div>
            <div className="overflow-y-auto pb-2">
              {gruposIndice.map((g, gi) => {
                const qtd = (g.capa != null ? 1 : 0) + g.itens.length
                return (
                  <button key={gi} type="button" onClick={() => baixarPdf(g)}
                    className="w-full flex items-center gap-2.5 px-4 py-1.5 text-left text-xs text-white/80 hover:bg-white/5 hover:text-white">
                    <FileDown className="h-3.5 w-3.5 text-white/40 shrink-0" />
                    <span className="flex-1 leading-snug">{g.secao}</span>
                    <span className="text-white/40 tabular-nums">{qtd}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Índice: fundo escuro que fecha ao clicar fora + painel à esquerda */}
      {indice && <div className="absolute inset-0 bg-black/30" onClick={() => setIndice(false)} />}
      <div
        className={`absolute top-0 left-0 bottom-0 w-80 bg-slate-950/95 backdrop-blur border-r border-white/10 shadow-2xl flex flex-col transition-transform duration-300 ${indice ? 'translate-x-0' : '-translate-x-full'}`}
        onMouseMove={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 pt-14 pb-3 border-b border-white/10">
          <ListTree className="h-4 w-4 text-violet-300 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-white text-sm font-bold truncate">{apresentacao.titulo}</div>
            <div className="text-white/50 text-[11px]">{gruposIndice.length} seções · {total} slides</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto py-2">
          {gruposIndice.map((g, gi) => {
            const naCapa = g.capa != null && g.capa === atual
            const ativa = naCapa || g.itens.some(it => it.i === atual)
            return (
              <div key={gi} className="mb-1 group/secao relative">
                <button
                  type="button"
                  onClick={() => { ir(g.primeiro); setIndice(false) }}
                  className={`w-full flex items-baseline gap-2 text-left pl-4 pr-10 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wider transition-colors border-l-2 ${naCapa ? 'bg-violet-500/20 border-violet-400 pb-1.5' : 'border-transparent'} ${ativa ? 'text-violet-300' : 'text-white/60 hover:text-white'}`}
                >
                  <span className="flex-1">{g.secao}</span>
                  {g.capa != null && <span className="text-white/40 font-normal tabular-nums normal-case tracking-normal">{g.capa + 1}</span>}
                </button>
                {/* baixar o PDF só deste tema */}
                <button
                  type="button"
                  onClick={() => baixarPdf(g)}
                  title={`Baixar PDF: ${g.secao}`}
                  className="absolute right-2 top-2 p-1 rounded text-white/30 hover:text-white hover:bg-white/10 opacity-0 group-hover/secao:opacity-100 focus:opacity-100 transition-opacity"
                >
                  <FileDown className="h-3.5 w-3.5" />
                </button>
                {g.itens.map(it => (
                  <button
                    key={it.i}
                    type="button"
                    onClick={() => { ir(it.i); setIndice(false) }}
                    className={`w-full flex items-start gap-2.5 text-left pl-6 pr-4 py-1.5 text-xs transition-colors ${it.i === atual ? 'bg-violet-500/20 text-white font-semibold border-l-2 border-violet-400' : 'text-white/75 hover:bg-white/5 hover:text-white border-l-2 border-transparent'}`}
                  >
                    <span className="text-white/40 tabular-nums w-5 shrink-0 text-right">{it.i + 1}</span>
                    <span className="leading-snug">{it.titulo}</span>
                  </button>
                ))}
              </div>
            )
          })}
        </nav>
      </div>

      {/* Canto superior esquerdo: botão do índice (aparece junto com os controles) */}
      <div
        className={`absolute top-2.5 left-3 flex items-center gap-2.5 transition-opacity duration-300 ${(controles || indice) && !grade ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onMouseMove={e => e.stopPropagation()}
        onMouseEnter={() => { clearTimeout(timerRef.current); setControles(true) }}
        onMouseLeave={mostrarControles}
      >
        <button
          type="button"
          onClick={() => setIndice(v => !v)}
          title={indice ? 'Fechar índice (I)' : 'Índice da apresentação (I)'}
          className={`p-1.5 rounded-md bg-slate-900/70 backdrop-blur text-white/85 hover:text-white hover:bg-slate-800 transition-colors ${indice ? 'ring-1 ring-violet-400 text-white' : ''}`}
        >
          {indice ? <X className="h-4 w-4" /> : <ListTree className="h-4 w-4" />}
        </button>
      </div>

      {/* Geração do PDF (janela de impressão → Salvar como PDF) */}
      {pdf && <PdfApresentacao slides={pdf.slides} nomeArquivo={pdf.nome} onFim={() => setPdf(null)} />}

      {/* Grade com todos os slides */}
      {grade && (
        <div className="absolute inset-0 bg-slate-950/95 overflow-auto p-8 pb-20" onMouseMove={e => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-5">
            <div className="text-white text-sm font-bold">{apresentacao.titulo} <span className="text-white/50 font-normal">· {total} slides</span></div>
            <button type="button" className={btn} onClick={() => setGrade(false)} title="Fechar (Esc)"><X className="h-5 w-5" /></button>
          </div>
          <div className="grid gap-5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(256px, 256px))' }}>
            {apresentacao.slides.map((s, i) => (
              <button
                key={i}
                type="button"
                onClick={() => { ir(i); setGrade(false) }}
                className={`text-left rounded-md overflow-hidden ring-2 transition-all ${i === atual ? 'ring-violet-400' : 'ring-transparent hover:ring-white/40'}`}
              >
                <div className="pointer-events-none"><Palco Componente={s.Componente} escala={256 / PALCO_W} /></div>
                <div className="bg-slate-800 px-2 py-1.5 text-[11px] text-white/85 truncate"><span className="text-white/50 mr-1.5">{i + 1}</span>{s.titulo}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
