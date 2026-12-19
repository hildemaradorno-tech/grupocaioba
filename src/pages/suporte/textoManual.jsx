import React, { useState } from 'react'
import { Check, Copy, ExternalLink } from 'lucide-react'
import { carregarPassos, urlsDosPassos } from './manualService'

// Texto dos passos: trechos entre ``` viram bloco de código (fonte fixa, recuo preservado).
// Entre ```exemplo e ``` é só referência: aparece sem o botão Copiar.
export const partesDoTexto = (texto) => String(texto || '').split('```')
  .map((t, i) => i % 2 === 1
    ? { codigo: true, exemplo: /^exemplo\r?\n/.test(t), texto: t.replace(/^exemplo(?=\r?\n)/, '').replace(/^\r?\n|\r?\n$/g, '') }
    : { codigo: false, texto: t.trim() })
  .filter(p => p.texto)

// A palavra backend sempre sai em destaque (negrito com fundo cinza), na tela e no PDF
const DESTAQUE = /\b(backend)\b/i
const comDestaque = (texto) => String(texto || '').split(DESTAQUE).map((t, i) => i % 2
  ? <mark key={i} className="bg-slate-300 text-slate-900 font-bold px-1 rounded">{t}</mark> : t)

// Link no texto: [Nome do link](https://endereco) ou [Nome](/rota-do-portal) abre em outra aba (só fora dos blocos de código)
const LINK = /\[([^\]\n]+)\]\(((?:https:\/|\/suporte)\/[^\s)]+)\)/
const comLinks = (texto) => String(texto || '').split(LINK).map((t, i, l) => {
  if (i % 3 === 2) return null
  if (i % 3 === 0) return <React.Fragment key={i}>{comDestaque(t)}</React.Fragment>
  return (
    <a key={i} href={l[i + 1]} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-700 underline hover:text-blue-900">
      {t}<ExternalLink className="h-3.5 w-3.5" />
    </a>
  )
})

// Bloco para copiar (mensagem, prompt, endereço): o botão copia o texto puro, sem o destaque
function BlocoCodigo({ texto }) {
  const [copiado, setCopiado] = useState(false)
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2000)
    } catch { alert('Não foi possível copiar. Selecione o texto e use Ctrl + C.') }
  }
  return (
    <div className="my-2 rounded-md bg-slate-900 overflow-hidden">
      <div className="flex justify-end px-2 pt-2">
        <button type="button" onClick={copiar} className="flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-slate-700 text-white hover:bg-slate-600">
          {copiado ? <><Check className="h-3 w-3" /> Copiado</> : <><Copy className="h-3 w-3" /> Copiar</>}
        </button>
      </div>
      <pre className="text-xs font-mono text-slate-100 px-3 pb-3 pt-1 overflow-x-auto whitespace-pre">{comDestaque(texto)}</pre>
    </div>
  )
}

// Quadro de exemplo: só para consulta, sem botão Copiar
function BlocoExemplo({ texto }) {
  return (
    <div className="my-2 rounded-md bg-slate-900 overflow-hidden">
      <p className="px-3 pt-2 text-[11px] font-bold uppercase tracking-wide text-slate-400">Exemplo</p>
      <pre className="text-xs font-mono text-slate-100 px-3 pb-3 pt-1 overflow-x-auto whitespace-pre">{comDestaque(texto)}</pre>
    </div>
  )
}

export function TextoManual({ texto }) {
  return partesDoTexto(texto).map((p, i) => p.codigo
    ? (p.exemplo ? <BlocoExemplo key={i} texto={p.texto} /> : <BlocoCodigo key={i} texto={p.texto} />)
    : <div key={i} className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">{comLinks(p.texto)}</div>)
}

// Aviso em destaque no topo do tópico: { titulo, texto }
export function AvisoManual({ aviso }) {
  return (
    <div role="note" className="mt-3 rounded-md border-2 border-amber-400 bg-amber-50 px-4 py-3">
      <p className="text-sm font-bold text-amber-900">⚠ {comDestaque(aviso.titulo)}</p>
      <p className="text-sm text-amber-900 mt-1 whitespace-pre-line leading-relaxed">{comDestaque(aviso.texto)}</p>
    </div>
  )
}

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

const escDestaque = (t) => esc(t).split(DESTAQUE).map((x, i) => i % 2 ? `<mark>${x}</mark>` : x).join('')

const escLinks = (t) => String(t ?? '').split(LINK).map((x, i, l) => i % 3 === 2 ? '' : i % 3 === 0 ? escDestaque(x)
  : `<a href="${esc(new URL(l[i + 1], window.location.origin).href)}">${esc(x)}</a>`).join('')

// Abre a impressão do navegador com o manual inteiro (Salvar como PDF), para enviar a quem não acessa o portal.
export async function imprimirManual({ titulo, descricao, topicos }) {
  const passos = await Promise.all(topicos.map(t => t.passos || carregarPassos(t.id)))
  const urls = await urlsDosPassos(passos.flat())
  const corpo = topicos.map((t, i) => `
    <section><p class="cat">${esc(t.categoria || '')}</p><h2>${esc(t.titulo)}</h2>${t.descricao ? `<p class="desc">${esc(t.descricao)}</p>` : ''}${t.aviso ? `<div class="aviso"><b>⚠ ${escDestaque(t.aviso.titulo)}</b><p class="txt">${escDestaque(t.aviso.texto)}</p></div>` : ''}
    ${passos[i].map((p, n) => `<div class="passo">${p.titulo || passos[i].length > 1 ? `<h3>${passos[i].length > 1 ? `${n + 1}. ` : ''}${esc(p.titulo || '')}</h3>` : ''}
      ${partesDoTexto(p.texto).map(x => x.codigo ? `<pre>${x.exemplo ? '<b>EXEMPLO</b>\n' : ''}${escDestaque(x.texto)}</pre>` : `<p class="txt">${escLinks(x.texto)}</p>`).join('')}
      ${p.midia_tipo === 'imagem' && urls[p.path] ? `<img src="${esc(urls[p.path])}">` : ''}${(p.imagens || []).map(src => `<img src="${esc(new URL(src, window.location.href).href)}">`).join('')}${p.midia_tipo === 'link' && p.url ? `<p class="txt">${esc(p.url)}</p>` : ''}</div>`).join('')}</section>`).join('')
  const quadro = document.createElement('iframe')
  quadro.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden'
  document.body.appendChild(quadro)
  const doc = quadro.contentDocument
  doc.open()
  doc.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
    @page{margin:16mm} body{font:12px/1.5 Arial,sans-serif;color:#1e293b} h1{font-size:20px;margin:0} h2{font-size:15px;margin:2px 0 4px;color:#1e3a8a}
    h3{font-size:12.5px;margin:10px 0 3px} section{margin-top:20px;border-top:1px solid #cbd5e1;padding-top:10px} h2,h3,.cat{break-after:avoid}
    .cat{font-size:10px;font-weight:bold;text-transform:uppercase;color:#64748b;margin:0} .desc{color:#475569;margin:0 0 6px} .txt{white-space:pre-line;margin:3px 0}
    pre{font:10.5px/1.45 Consolas,monospace;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:4px;padding:8px;white-space:pre-wrap;overflow-wrap:anywhere}
    .aviso{background:#fffbeb;border:2px solid #f59e0b;border-radius:4px;padding:8px 10px;margin:6px 0;color:#78350f;break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}
    mark{background:#cbd5e1;color:#0f172a;font-weight:bold;padding:0 3px;print-color-adjust:exact;-webkit-print-color-adjust:exact}
    img{max-width:100%;max-height:150mm;border:1px solid #cbd5e1;margin:4px 0}</style></head>
    <body><h1>${esc(titulo)}</h1>${descricao ? `<p class="desc">${esc(descricao)}</p>` : ''}${corpo}</body></html>`)
  doc.close()
  await Promise.all([...doc.images].map(im => im.complete ? null : new Promise(r => { im.onload = im.onerror = r })))
  const tituloPagina = document.title
  const fim = () => { document.title = tituloPagina; quadro.remove() }
  quadro.contentWindow.addEventListener('afterprint', () => setTimeout(fim, 500), { once: true })
  document.title = titulo // nome sugerido para o PDF
  quadro.contentWindow.focus()
  quadro.contentWindow.print()
}
