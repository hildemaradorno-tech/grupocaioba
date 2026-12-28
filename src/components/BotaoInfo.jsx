import React, { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Info } from 'lucide-react'
import ConteudoInfo from './ConteudoInfo'

/**
 * Botão ⓘ padrão dos BIs (24/12/2026): clique abre o quadro com o texto (ConteudoInfo), clicar fora fecha.
 * Em portal, para não ser cortado pelo card; o clique não chega ao card/linha de baixo (que pode filtrar).
 * Não usar dentro de <button>: ponha ao lado, num <div className="relative">, com className="absolute top-2 right-2".
 */
export default function BotaoInfo({ titulo, info, className = '' }) {
  const [pos, setPos] = useState(null)
  const ref = useRef(null)
  if (!info) return null
  const abrir = (e) => {
    e.stopPropagation()
    const r = ref.current.getBoundingClientRect()
    const left = Math.max(8, Math.min(r.left, window.innerWidth - 440))
    const abaixo = window.innerHeight - r.bottom - 12, acima = r.top - 12
    setPos(abaixo >= 320 || abaixo >= acima
      ? { left, top: r.bottom + 4, maxHeight: abaixo }
      : { left, bottom: window.innerHeight - r.top + 4, maxHeight: acima })
  }
  return (
    <>
      <button ref={ref} type="button" onClick={abrir} aria-label={`Como é calculado: ${titulo}`} title="Como é calculado"
        className={`inline-flex shrink-0 text-slate-400 hover:text-sky-600 ${className}`}>
        <Info className="h-3.5 w-3.5" />
      </button>
      {pos && createPortal(
        <div onClick={(e) => e.stopPropagation()}>
          <div className="fixed inset-0 z-[90]" onClick={() => setPos(null)} />
          <div style={{ position: 'fixed', ...pos }}
            className="z-[91] w-[420px] max-w-[calc(100vw-16px)] overflow-y-auto bg-white border border-slate-200 rounded-md shadow-lg p-3 text-xs text-left font-normal normal-case tracking-normal text-slate-700">
            <p className="text-[10px] font-bold uppercase text-sky-700 mb-1.5">{titulo}</p>
            <ConteudoInfo info={info} />
          </div>
        </div>,
        document.body
      )}
    </>
  )
}
