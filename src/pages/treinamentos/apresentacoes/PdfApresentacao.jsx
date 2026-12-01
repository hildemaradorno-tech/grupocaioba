import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2 } from 'lucide-react'
import { PALCO_W, PALCO_H } from './catalogo'
import Palco from './Palco'

// PDF da apresentação (inteira ou de uma seção do índice) — download direto.
//
// Os slides são desenhados fora da tela no tamanho real (1280 × 720), cada um é
// capturado (html2canvas) e vira uma página 16:9 do PDF (jsPDF). Funciona em
// qualquer navegador, inclusive o navegador embutido do VS Code, sem janela de
// impressão.
//
// O html2canvas não entende `object-fit` nem `filter` do CSS; antes de cada
// captura a cópia do slide é ajustada (ver prepararCopia) para sair igual à tela.
//
// Uso: <PdfApresentacao slides={[...]} nomeArquivo="..." onFim={() => ...} />

const ESCALA = 1.5        // 1920 × 1080 por página: nítido sem pesar demais
const QUALIDADE_JPG = 0.88
const ESPERA_MAX_MS = 10000

function esperarImagens(raiz) {
  const imgs = Array.from(raiz.querySelectorAll('img'))
  return Promise.all(imgs.map(img => (img.complete
    ? Promise.resolve()
    : new Promise(ok => { img.addEventListener('load', ok, { once: true }); img.addEventListener('error', ok, { once: true }) }))))
}

function carregar(src) {
  return new Promise((ok, erro) => {
    const im = new Image()
    im.onload = () => ok(im)
    im.onerror = erro
    im.src = src
  })
}

// Ajusta a cópia do slide para o html2canvas:
//  • <img> com `filter` (ex.: logo Caiobá em branco) → filtro aplicado num canvas
//  • <img> com `object-fit` (fotos de fundo, telas) → vira <div> com background-size
async function prepararCopia(doc, raiz) {
  const win = doc.defaultView
  for (const img of Array.from(raiz.querySelectorAll('img'))) {
    const cs = win.getComputedStyle(img)
    let src = img.currentSrc || img.src
    if (!src) continue

    if (cs.filter && cs.filter !== 'none') {
      try {
        const im = await carregar(src)
        const c = doc.createElement('canvas')
        c.width = im.naturalWidth; c.height = im.naturalHeight
        const ctx = c.getContext('2d')
        ctx.filter = cs.filter
        ctx.drawImage(im, 0, 0)
        src = c.toDataURL('image/png')
        img.src = src
        img.style.filter = 'none'
      } catch { /* mantém a imagem original */ }
    }

    const fit = cs.objectFit
    if (fit === 'cover' || fit === 'contain') {
      const div = doc.createElement('div')
      div.style.cssText = img.style.cssText
      div.style.width = cs.width
      div.style.height = cs.height
      div.style.backgroundImage = `url("${src}")`
      div.style.backgroundSize = fit
      div.style.backgroundPosition = cs.objectPosition || 'center'
      div.style.backgroundRepeat = 'no-repeat'
      div.style.objectFit = ''
      if (cs.display === 'inline') div.style.display = 'inline-block'
      img.replaceWith(div)
    }
  }
}

// Captura um slide (elemento de 1280 × 720) como canvas
export function capturarSlide(html2canvas, el) {
  return html2canvas(el, {
    scale: ESCALA,
    useCORS: true,
    backgroundColor: '#000000',
    logging: false,
    width: PALCO_W,
    height: PALCO_H,
    windowWidth: PALCO_W,
    windowHeight: PALCO_H,
    onclone: (doc, copia) => prepararCopia(doc, copia),
  })
}

export default function PdfApresentacao({ slides, nomeArquivo, onFim }) {
  const raizRef = useRef(null)
  const fimRef = useRef(onFim)
  fimRef.current = onFim
  const [feito, setFeito] = useState(0)
  const [erro, setErro] = useState('')

  useEffect(() => {
    let cancelado = false
    ;(async () => {
      try {
        const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])
        const prontos = Promise.all([document.fonts?.ready, esperarImagens(raizRef.current)])
        await Promise.race([prontos, new Promise(ok => setTimeout(ok, ESPERA_MAX_MS))])
        await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))

        const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: [PALCO_W * 0.75, PALCO_H * 0.75], compress: true })
        const W = pdf.internal.pageSize.getWidth()
        const H = pdf.internal.pageSize.getHeight()
        const paginas = Array.from(raizRef.current.children)

        for (let i = 0; i < paginas.length; i++) {
          if (cancelado) return
          const canvas = await capturarSlide(html2canvas, paginas[i])
          if (i > 0) pdf.addPage([W, H], 'landscape')
          pdf.addImage(canvas.toDataURL('image/jpeg', QUALIDADE_JPG), 'JPEG', 0, 0, W, H, undefined, 'FAST')
          setFeito(i + 1)
        }
        if (cancelado) return
        pdf.save(`${nomeArquivo}.pdf`)
        fimRef.current?.()
      } catch (e) {
        console.error('PDF da apresentação:', e)
        if (!cancelado) setErro('Não foi possível gerar o PDF.')
      }
    })()
    return () => { cancelado = true }
  }, [nomeArquivo])

  return createPortal(
    <>
      {/* slides no tamanho real, fora da tela, para a captura */}
      <div ref={raizRef} aria-hidden style={{ position: 'fixed', left: -20000, top: 0, pointerEvents: 'none' }}>
        {slides.map((s, i) => (
          <div key={i} style={{ width: PALCO_W, height: PALCO_H, overflow: 'hidden' }}>
            <Palco Componente={s.Componente} escala={1} />
          </div>
        ))}
      </div>
      <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/50">
        <div className="flex items-center gap-3 rounded-xl bg-slate-900 px-5 py-4 text-sm text-white shadow-2xl">
          {erro ? (
            <>
              <span>{erro}</span>
              <button type="button" onClick={() => fimRef.current?.()} className="ml-2 rounded-md bg-white/10 px-3 py-1 hover:bg-white/20">Fechar</button>
            </>
          ) : (
            <>
              <Loader2 className="h-5 w-5 animate-spin text-violet-300" />
              Gerando PDF… {feito} de {slides.length} {slides.length === 1 ? 'slide' : 'slides'}
            </>
          )}
        </div>
      </div>
    </>,
    document.body,
  )
}
