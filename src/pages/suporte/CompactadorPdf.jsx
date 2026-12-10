import React, { useRef, useState } from 'react'
import { FileArchive, Upload, Download, Loader2, X, AlertTriangle, CheckCircle2, ShieldCheck, Info } from 'lucide-react'

// Suporte › Ferramentas › Compactador de PDF (10/12/2026).
// Tudo no navegador: o arquivo não sobe para o servidor. Cada página é redesenhada como imagem JPEG
// (pdfjs-dist lê, jspdf monta o novo PDF) — reduz muito PDFs escaneados/com foto, mas o texto deixa de ser
// selecionável. Bibliotecas carregadas só na hora de compactar.
const NIVEIS = [
  { id: 'leve', label: 'Leve', escala: 2.0, qualidade: 0.8, dica: 'Melhor qualidade, reduz menos' },
  { id: 'medio', label: 'Médio', escala: 1.5, qualidade: 0.65, dica: 'Equilíbrio entre qualidade e tamanho' },
  { id: 'forte', label: 'Forte', escala: 1.15, qualidade: 0.5, dica: 'Menor arquivo, qualidade menor' },
]
const LIMITE = 150 * 1024 * 1024

const tamanho = (n) => n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(2).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`

async function carregarPdfJs() {
  const [pdfjs, { default: workerUrl }] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  return pdfjs
}

const canvasParaJpeg = (canvas, qualidade) => new Promise((res, rej) =>
  canvas.toBlob(async b => { if (!b) return rej(new Error('não foi possível gerar a imagem da página')); res(new Uint8Array(await b.arrayBuffer())) }, 'image/jpeg', qualidade))

async function compactar(file, nivel, aoProgredir) {
  const [pdfjs, { jsPDF }] = await Promise.all([carregarPdfJs(), import('jspdf')])
  const dados = new Uint8Array(await file.arrayBuffer())
  // pdfjs v6: quem libera o arquivo/worker é a tarefa de carregamento (o documento não tem destroy)
  const tarefa = pdfjs.getDocument({ data: dados })
  let doc
  try {
    doc = await tarefa.promise
  } catch (e) {
    tarefa.destroy().catch(() => {})
    if (e?.name === 'PasswordException') throw new Error('o PDF tem senha. Abra-o, salve uma cópia sem senha e tente de novo.')
    throw new Error('não foi possível ler o arquivo. Confira se é um PDF válido.')
  }
  const total = doc.numPages
  let saida = null
  try {
    for (let i = 1; i <= total; i++) {
      aoProgredir(i, total)
      const pagina = await doc.getPage(i)
      const base = pagina.getViewport({ scale: 1 }) // tamanho original em pontos
      const vp = pagina.getViewport({ scale: nivel.escala })
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(vp.width)
      canvas.height = Math.ceil(vp.height)
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      await pagina.render({ canvas, canvasContext: ctx, viewport: vp }).promise
      const jpeg = await canvasParaJpeg(canvas, nivel.qualidade)
      canvas.width = 0; canvas.height = 0 // libera memória antes da próxima página
      pagina.cleanup()

      const formato = [base.width, base.height]
      const orientacao = base.width > base.height ? 'landscape' : 'portrait'
      if (!saida) saida = new jsPDF({ unit: 'pt', format: formato, orientation: orientacao, compress: true })
      else saida.addPage(formato, orientacao)
      saida.addImage(jpeg, 'JPEG', 0, 0, base.width, base.height, undefined, 'FAST')
    }
  } finally {
    await tarefa.destroy().catch(() => {})
  }
  return { blob: saida.output('blob'), paginas: total }
}

export default function CompactadorPdf() {
  const inputRef = useRef(null)
  const [arquivo, setArquivo] = useState(null)
  const [nivel, setNivel] = useState('medio')
  const [processando, setProcessando] = useState(null) // { atual, total } | null
  const [resultado, setResultado] = useState(null) // { blob, paginas }
  const [arrastando, setArrastando] = useState(false)

  const escolher = (f) => {
    if (!f) return
    if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) { alert('Atenção: escolha um arquivo PDF.'); return }
    if (f.size > LIMITE) { alert('Atenção: o arquivo passa de 150 MB. Divida o PDF em partes e compacte cada uma.'); return }
    setArquivo(f); setResultado(null)
  }

  const executar = async () => {
    const n = NIVEIS.find(x => x.id === nivel)
    setResultado(null)
    setProcessando({ atual: 0, total: 0 })
    try {
      const r = await compactar(arquivo, n, (atual, total) => setProcessando({ atual, total }))
      setResultado(r)
    } catch (e) {
      alert(`Não foi possível compactar: ${e.message}`)
    } finally {
      setProcessando(null)
    }
  }

  const baixar = (blob, nome) => {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = nome
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  const nomeSaida = arquivo ? arquivo.name.replace(/\.pdf$/i, '') + '-compactado.pdf' : 'compactado.pdf'
  const reducao = resultado && arquivo ? Math.round((1 - resultado.blob.size / arquivo.size) * 100) : 0
  const maior = resultado && arquivo && resultado.blob.size >= arquivo.size

  return (
    <div className="p-6 space-y-4 max-w-3xl">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Compactador de PDF</h1>
        <p className="text-xs text-slate-500 mt-0.5">Reduz o tamanho de PDFs para enviar por e-mail ou anexar em sistemas.</p>
      </div>

      <div className="flex items-start gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
        <ShieldCheck className="h-4 w-4 shrink-0 mt-px" />
        <span>O arquivo é compactado no seu próprio computador e <b>não é enviado para o servidor</b>.</span>
      </div>

      {/* Escolha do arquivo */}
      <div
        onClick={() => !processando && inputRef.current?.click()}
        onDragOver={e => { e.preventDefault(); setArrastando(true) }}
        onDragLeave={() => setArrastando(false)}
        onDrop={e => { e.preventDefault(); setArrastando(false); if (!processando) escolher(e.dataTransfer.files?.[0]) }}
        className={`cursor-pointer rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors ${arrastando ? 'border-blue-400 bg-blue-50' : 'border-slate-300 bg-white hover:bg-slate-50'}`}
      >
        {arquivo ? (
          <div className="flex items-center justify-center gap-3">
            <FileArchive className="h-8 w-8 text-rose-500" />
            <div className="text-left min-w-0">
              <div className="text-sm font-semibold text-slate-800 truncate max-w-md">{arquivo.name}</div>
              <div className="text-xs text-slate-500">{tamanho(arquivo.size)} — clique para trocar</div>
            </div>
            {!processando && (
              <button onClick={e => { e.stopPropagation(); setArquivo(null); setResultado(null) }} title="Tirar arquivo" className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50"><X className="h-4 w-4" /></button>
            )}
          </div>
        ) : (
          <>
            <Upload className="h-8 w-8 text-slate-400 mx-auto mb-2" />
            <div className="text-sm font-semibold text-slate-700">Clique para escolher o PDF ou arraste aqui</div>
            <div className="text-xs text-slate-400 mt-1">Até 150 MB</div>
          </>
        )}
        <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={e => { escolher(e.target.files?.[0]); e.target.value = '' }} />
      </div>

      {/* Nível */}
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400 mb-1.5">Nível de compactação</div>
        <div className="grid grid-cols-3 gap-2">
          {NIVEIS.map(n => (
            <button key={n.id} disabled={!!processando} onClick={() => { setNivel(n.id); setResultado(null) }}
              className={`text-left rounded-md border px-3 py-2 transition-colors disabled:opacity-60 ${nivel === n.id ? 'border-blue-500 bg-blue-50 ring-2 ring-blue-100' : 'border-slate-200 bg-white hover:bg-slate-50'}`}>
              <div className={`text-sm font-semibold ${nivel === n.id ? 'text-blue-700' : 'text-slate-800'}`}>{n.label}</div>
              <div className="text-[11px] text-slate-500 leading-snug">{n.dica}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-start gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
        <Info className="h-4 w-4 shrink-0 mt-px text-slate-400" />
        <span>Funciona melhor em PDFs escaneados ou com fotos. As páginas viram imagem: o texto do arquivo compactado não pode ser selecionado nem pesquisado. Guarde o original se precisar disso.</span>
      </div>

      <div className="flex items-center gap-3">
        <button onClick={executar} disabled={!arquivo || !!processando}
          className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
          {processando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileArchive className="h-4 w-4" />}
          {processando ? 'Compactando...' : 'Compactar PDF'}
        </button>
        {processando?.total > 0 && (
          <div className="flex-1">
            <div className="text-xs text-slate-500 mb-1">Página {processando.atual} de {processando.total}</div>
            <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
              <div className="h-full bg-blue-500 transition-all" style={{ width: `${(processando.atual / processando.total) * 100}%` }} />
            </div>
          </div>
        )}
      </div>

      {/* Resultado */}
      {resultado && (
        maior ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 flex gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <div>
              <div className="font-semibold">O arquivo compactado ficou maior que o original ({tamanho(resultado.blob.size)} × {tamanho(arquivo.size)}).</div>
              <div className="text-xs mt-1">Isso acontece com PDFs que já são leves ou só têm texto. Use o original ou tente o nível Forte.</div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-4">
            <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
            <div className="flex-1 text-sm text-slate-700">
              <div><b>{tamanho(arquivo.size)}</b> → <b className="text-emerald-700">{tamanho(resultado.blob.size)}</b> <span className="text-emerald-700 font-semibold">({reducao}% menor)</span></div>
              <div className="text-xs text-slate-500">{resultado.paginas} página{resultado.paginas > 1 ? 's' : ''}</div>
            </div>
            <button onClick={() => baixar(resultado.blob, nomeSaida)} className="flex items-center gap-1.5 px-3 py-2 text-sm font-semibold rounded-md bg-emerald-600 text-white hover:bg-emerald-700">
              <Download className="h-4 w-4" /> Baixar PDF
            </button>
          </div>
        )
      )}
    </div>
  )
}
