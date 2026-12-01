import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Maximize2, Minus, Plus, X } from 'lucide-react'

// Visualizador ampliado de um diagrama desenhado em código (ex.: fluxograma).
// Abre por cima de tudo; zoom pelos botões, roda do mouse (no ponto do cursor)
// ou teclas + / − / 0; arrastar move o desenho; Esc ou clique no fundo fecha.
//
// <ZoomDiagrama largura={620} altura={615} onFechar={...}>{desenho}</ZoomDiagrama>
// `largura`/`altura` = tamanho natural do desenho (em px, escala 1).

const ZOOM_MIN = 0.5
const ZOOM_MAX = 6
const PASSO = 1.25

export default function ZoomDiagrama({ largura, altura, titulo, onFechar, children }) {
  const areaRef = useRef(null)
  const arrasto = useRef(null)
  const [vista, setVista] = useState(null) // { z, x, y } — escala e deslocamento do desenho

  // Ajusta o desenho para caber na tela
  const ajustar = useCallback(() => {
    const el = areaRef.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    const z = Math.min((width * 0.92) / largura, (height * 0.9) / altura)
    setVista({ z, x: (width - largura * z) / 2, y: (height - altura * z) / 2 })
  }, [largura, altura])
  useEffect(() => { ajustar() }, [ajustar])

  // Zoom mantendo fixo o ponto (px, py) da área
  const zoomEm = useCallback((fator, px, py) => {
    setVista(v => {
      if (!v) return v
      const el = areaRef.current.getBoundingClientRect()
      const cx = px ?? el.width / 2
      const cy = py ?? el.height / 2
      const z = Math.min(Math.max(v.z * fator, ZOOM_MIN), ZOOM_MAX)
      const k = z / v.z
      return { z, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }
    })
  }, [])

  // Teclado: tratado aqui e não repassado ao player (setas não trocam de slide)
  useEffect(() => {
    const onKey = (e) => {
      e.stopPropagation()
      if (e.key === 'Escape') { e.preventDefault(); onFechar() }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomEm(PASSO) }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomEm(1 / PASSO) }
      else if (e.key === '0') { e.preventDefault(); ajustar() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onFechar, zoomEm, ajustar])

  // Roda do mouse = zoom no ponto do cursor (listener não-passivo para poder bloquear a rolagem)
  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const onWheel = (e) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoomEm(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomEm])

  const onPointerDown = (e) => {
    if (e.button !== 0) return
    arrasto.current = { px: e.clientX, py: e.clientY, x: vista.x, y: vista.y, moveu: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e) => {
    const a = arrasto.current
    if (!a) return
    const dx = e.clientX - a.px, dy = e.clientY - a.py
    if (Math.abs(dx) + Math.abs(dy) > 3) a.moveu = true
    setVista(v => ({ ...v, x: a.x + dx, y: a.y + dy }))
  }
  const onPointerUp = () => { arrasto.current = null }

  const parar = e => e.stopPropagation() // eventos não chegam ao player (clique trocaria de slide)
  const btn = 'p-2 rounded-md text-white/85 hover:text-white hover:bg-white/15 transition-colors'

  return createPortal(
    <div className="select-none" style={{ position: 'fixed', inset: 0, zIndex: 3000, display: 'flex', flexDirection: 'column', background: 'rgba(2,6,23,.96)' }} onClick={parar} onMouseMove={parar} onMouseDown={parar}>
      <div className="flex items-center gap-2 px-4 py-2 border-b border-white/10">
        <div className="flex-1 text-sm font-semibold text-white/90 truncate">{titulo}</div>
        <button type="button" className={btn} onClick={() => zoomEm(1 / PASSO)} title="Diminuir (−)"><Minus className="h-4 w-4" /></button>
        <span className="w-14 text-center text-xs font-semibold tabular-nums text-white/80">{vista ? Math.round(vista.z * 100) : 100}%</span>
        <button type="button" className={btn} onClick={() => zoomEm(PASSO)} title="Aumentar (+)"><Plus className="h-4 w-4" /></button>
        <button type="button" className={btn} onClick={ajustar} title="Ajustar à tela (0)"><Maximize2 className="h-4 w-4" /></button>
        <div className="w-px h-5 bg-white/20 mx-1" />
        <button type="button" className={btn} onClick={onFechar} title="Fechar (Esc)"><X className="h-5 w-5" /></button>
      </div>
      <div
        ref={areaRef}
        className="cursor-grab active:cursor-grabbing"
        style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden', touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(e) => { const r = areaRef.current.getBoundingClientRect(); zoomEm(PASSO * PASSO, e.clientX - r.left, e.clientY - r.top) }}
      >
        {vista && (
          <div style={{ position: 'absolute', left: 0, top: 0, width: largura, height: altura, transformOrigin: '0 0', transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.z})` }}>
            {children}
          </div>
        )}
      </div>
      <div className="px-4 py-1.5 text-center text-[11px] text-white/45 border-t border-white/10">
        Roda do mouse ou + / − para zoom · arraste para mover · duplo clique aproxima · 0 ajusta · Esc fecha
      </div>
    </div>,
    document.body,
  )
}
