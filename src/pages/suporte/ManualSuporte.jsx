import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  Search, Plus, Pencil, Trash2, Save, X, ArrowUp, ArrowDown, Image as ImageIcon, Video, Link2,
  ExternalLink, BookOpen, Loader2, ClipboardPaste, ChevronRight, Maximize2, Printer,
} from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { confirmar } from '../../components/AvisoGlobal'
import {
  listarTopicos, carregarPassos, urlsDosPassos, salvarTopico, excluirTopico, comprimirImagem, urlEmbutida,
} from './manualService'
import { AvisoManual, TextoManual, imprimirManual } from './textoManual'

const SEM_CATEGORIA = 'Geral'

// Suporte › Manuais: tela genérica de manual (tópicos à esquerda, passo a passo à direita).
// Ação "editar" do menu cria/edita tópicos e "excluir" exclui (separadas em 16/12/2026); os demais só leem.
// conteudo: manual estático, com os tópicos vindos do código em vez do banco — sem criar/editar/excluir nem para o administrador.
// pdfParcial: { rotulo, dica, titulo, descricao, topicos } — botão extra que imprime só uma parte do manual estático.
export default function ManualSuporte({ manual, menuPath, titulo, descricao, conteudo, pdfParcial, avisoVazio }) {
  const { hasActionOrDefault } = useAuth()
  const podeEditar = !conteudo && hasActionOrDefault(menuPath, 'editar')
  const podeExcluir = !conteudo && hasActionOrDefault(menuPath, 'excluir')
  const [params, setParams] = useSearchParams()
  const topicoSel = params.get('topico')

  const [topicos, setTopicos] = useState(conteudo || [])
  const [carregando, setCarregando] = useState(!conteudo)
  const [busca, setBusca] = useState('')
  const [editando, setEditando] = useState(null) // { topico, passos } | null
  const [imprimindo, setImprimindo] = useState(false)
  const imprimir = async (doc) => {
    setImprimindo(true)
    try { await imprimirManual(doc) }
    catch (e) { alert(`Erro ao preparar a impressão: ${e.message}`) }
    finally { setImprimindo(false) }
  }

  const recarregar = async () => {
    setCarregando(true)
    try { setTopicos(await listarTopicos(manual)) }
    catch (e) { alert(`Erro ao carregar o manual: ${e.message}`) }
    finally { setCarregando(false) }
  }
  useEffect(() => { if (conteudo) setTopicos(conteudo); else recarregar() }, [manual, conteudo]) // eslint-disable-line react-hooks/exhaustive-deps

  const selecionar = (id) => setParams(id ? { topico: id } : {}, { replace: false })

  const grupos = useMemo(() => {
    const q = busca.trim().toLowerCase()
    const lista = q ? topicos.filter(t => [t.titulo, t.descricao, t.categoria].some(x => (x || '').toLowerCase().includes(q))) : topicos
    const mapa = new Map()
    for (const t of lista) {
      const c = t.categoria || SEM_CATEGORIA
      if (!mapa.has(c)) mapa.set(c, [])
      mapa.get(c).push(t)
    }
    return [...mapa.entries()]
  }, [topicos, busca])

  const categorias = useMemo(() => [...new Set(topicos.map(t => t.categoria).filter(Boolean))].sort(), [topicos])
  const atual = topicos.find(t => t.id === topicoSel) || null

  const novo = () => setEditando({ topico: { titulo: '', categoria: atual?.categoria || '', descricao: '', ordem: 0 }, passos: [passoVazio()] })
  const editar = async (t) => {
    try {
      const passos = await carregarPassos(t.id)
      setEditando({ topico: { ...t }, passos: passos.length ? passos.map(p => ({ ...p, _k: p.id })) : [passoVazio()] })
    } catch (e) { alert(`Erro ao abrir o tópico: ${e.message}`) }
  }
  const excluir = async (t) => {
    if (!(await confirmar(`Excluir o tópico "${t.titulo}" com todos os passos, imagens e vídeos?`))) return
    try { await excluirTopico(t.id); selecionar(null); await recarregar() }
    catch (e) { alert(`Erro ao excluir: ${e.message}`) }
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-slate-200 pb-4">
        <div className="min-w-0 flex-1 basis-96">
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">{titulo}</h1>
          {descricao && <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">{descricao}</p>}
        </div>
        {pdfParcial && (
          <button onClick={() => imprimir(pdfParcial)} disabled={imprimindo} title={pdfParcial.dica} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
            {imprimindo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />} {pdfParcial.rotulo}
          </button>
        )}
        {!editando && topicos.length > 0 && (
          <button onClick={() => imprimir({ titulo, descricao, topicos })} disabled={imprimindo} title="Manual completo: na janela de impressão, escolha Salvar como PDF" className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            {imprimindo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Printer className="h-3.5 w-3.5" />} Imprimir / PDF
          </button>
        )}
        {podeEditar && !editando && (
          <button onClick={novo} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-700">
            <Plus className="h-3.5 w-3.5" /> Novo tópico
          </button>
        )}
      </div>

      {editando ? (
        <EditorTopico
          manual={manual}
          inicial={editando}
          categorias={categorias}
          onCancelar={() => setEditando(null)}
          onSalvo={async (id) => { setEditando(null); await recarregar(); selecionar(id) }}
        />
      ) : (
        <div className="flex gap-5 items-start">
          {/* Índice */}
          <aside className="w-72 shrink-0 bg-white border border-slate-200 rounded-lg overflow-hidden sticky top-4">
            <div className="p-2 border-b border-slate-100">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar no manual..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-300" />
              </div>
            </div>
            <div className="max-h-[calc(100vh-220px)] overflow-y-auto py-1">
              {carregando ? (
                <div className="flex items-center justify-center gap-2 text-xs text-slate-400 py-8"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando...</div>
              ) : grupos.length === 0 ? (
                <div className="text-xs text-slate-400 text-center px-4 py-8">
                  {topicos.length === 0 ? (podeEditar ? 'Nenhum tópico ainda. Clique em "Novo tópico" para começar.' : (avisoVazio || 'Nenhum tópico publicado ainda.')) : 'Nada encontrado.'}
                </div>
              ) : grupos.map(([cat, lista]) => (
                <div key={cat} className="mb-1">
                  <div className="px-3 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wide text-slate-400">{cat}</div>
                  {lista.map(t => (
                    <button key={t.id} onClick={() => selecionar(t.id)}
                      className={`w-full text-left flex items-center gap-1.5 px-3 py-1.5 text-xs transition-colors ${t.id === topicoSel ? 'bg-blue-50 text-blue-700 font-semibold border-l-2 border-blue-500' : 'text-slate-700 hover:bg-slate-50 border-l-2 border-transparent'}`}>
                      <ChevronRight className="h-3 w-3 shrink-0 opacity-50" />
                      <span className="truncate">{t.titulo}</span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </aside>

          {/* Conteúdo */}
          <section className="flex-1 min-w-0">
            {atual ? (
              <VisualizarTopico topico={atual} podeEditar={podeEditar} podeExcluir={podeExcluir} onEditar={() => editar(atual)} onExcluir={() => excluir(atual)} />
            ) : (
              <div className="bg-white border border-dashed border-slate-300 rounded-lg py-20 text-center">
                <BookOpen className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                <div className="text-sm text-slate-500">Escolha um tópico no índice ao lado.</div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

// ── Leitura ────────────────────────────────────────────────────────────────────
function VisualizarTopico({ topico, podeEditar, podeExcluir, onEditar, onExcluir }) {
  const [passos, setPassos] = useState(null)
  const [urls, setUrls] = useState({})
  const [ampliada, setAmpliada] = useState(null)

  useEffect(() => {
    if (topico.passos) { setPassos(topico.passos); setUrls({}); return undefined } // manual estático
    let vivo = true
    setPassos(null)
    ;(async () => {
      try {
        const lista = await carregarPassos(topico.id)
        const u = await urlsDosPassos(lista)
        if (vivo) { setPassos(lista); setUrls(u) }
      } catch (e) { if (vivo) { setPassos([]); alert(`Erro ao carregar os passos: ${e.message}`) } }
    })()
    return () => { vivo = false }
  }, [topico.id, topico.atualizado_em, topico.passos])

  return (
    <div className="bg-white border border-slate-200 rounded-lg">
      <div className="flex items-start gap-3 p-5 bg-slate-100 border-b border-slate-200 rounded-t-lg">
        <div className="flex-1 min-w-0">
          {topico.categoria && <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">{topico.categoria}</span>}
          <h2 className="text-lg font-bold text-slate-900 mt-1.5">{topico.titulo}</h2>
          {topico.descricao && <p className="text-sm text-slate-600 mt-1 whitespace-pre-line">{topico.descricao}</p>}
          {topico.aviso && <AvisoManual aviso={topico.aviso} />}
          {topico.atualizado_em && (
            <p className="text-[11px] text-slate-500 mt-2">
              Atualizado em {new Date(topico.atualizado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
              {topico.atualizado_por ? ` por ${topico.atualizado_por}` : ''}
            </p>
          )}
        </div>
        {(podeEditar || podeExcluir) && (
          <div className="flex gap-1.5 shrink-0">
            {podeEditar && <button onClick={onEditar} className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"><Pencil className="h-3.5 w-3.5" /> Editar</button>}
            {podeExcluir && <button onClick={onExcluir} className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-white border border-red-200 text-red-600 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /> Excluir</button>}
          </div>
        )}
      </div>

      <div className="p-5 space-y-6">
        {passos === null ? (
          <div className="flex items-center gap-2 text-xs text-slate-400"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando...</div>
        ) : passos.length === 0 ? (
          <div className="text-xs text-slate-400">Este tópico ainda não tem passos.</div>
        ) : passos.map((p, i) => (
          <div key={p.id || i} className="flex gap-4">
            {/* Um passo só (pergunta e resposta) não precisa de número */}
            {passos.length > 1 && <div className="h-7 w-7 shrink-0 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">{i + 1}</div>}
            <div className="flex-1 min-w-0 space-y-2">
              {p.titulo && <div className="text-sm font-bold text-slate-800 pt-1">{p.titulo}</div>}
              {p.texto && <TextoManual texto={p.texto} />}
              <Midia passo={p} url={urls[p.path]} onAmpliar={setAmpliada} />
              {/* manual estático: telas do passo, importadas de src/assets/manuais */}
              {(p.imagens || []).map(src => <Midia key={src} passo={{ midia_tipo: 'imagem', titulo: p.titulo }} url={src} onAmpliar={setAmpliada} />)}
            </div>
          </div>
        ))}
      </div>

      {ampliada && (
        <div className="fixed inset-0 z-[150] bg-slate-900/85 flex items-center justify-center p-6" onClick={() => setAmpliada(null)}>
          <button className="absolute top-4 right-4 text-white/80 hover:text-white" onClick={() => setAmpliada(null)}><X className="h-6 w-6" /></button>
          <img src={ampliada} alt="" className="max-w-full max-h-full object-contain rounded shadow-2xl" />
        </div>
      )}
    </div>
  )
}

function Midia({ passo, url, onAmpliar }) {
  if (passo.midia_tipo === 'imagem' && url) {
    return (
      <button type="button" onClick={() => onAmpliar(url)} className="group relative block max-w-full border border-slate-200 rounded-md overflow-hidden">
        <img src={url} alt={passo.titulo || ''} loading="lazy" decoding="async" className="max-w-full max-h-[520px] object-contain" />
        <span className="absolute top-2 right-2 bg-white/90 rounded p-1 opacity-0 group-hover:opacity-100 transition-opacity"><Maximize2 className="h-3.5 w-3.5 text-slate-600" /></span>
      </button>
    )
  }
  if (passo.midia_tipo === 'video' && url) { // legado: envio de vídeo foi retirado em 04/12/2026
    return <video src={url} controls preload="metadata" className="max-w-full max-h-[520px] rounded-md border border-slate-200 bg-black" />
  }
  if (passo.midia_tipo === 'link' && passo.url) {
    const embed = urlEmbutida(passo.url)
    if (embed) {
      return (
        <div className="w-full max-w-3xl aspect-video rounded-md overflow-hidden border border-slate-200 bg-black">
          <iframe src={embed} title={passo.titulo || 'vídeo'} className="w-full h-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen />
        </div>
      )
    }
    return (
      <a href={passo.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-blue-200 text-blue-700 hover:bg-blue-50">
        <ExternalLink className="h-3.5 w-3.5" /> Abrir vídeo / material
      </a>
    )
  }
  return null
}

// ── Edição ─────────────────────────────────────────────────────────────────────
let seq = 0
const passoVazio = () => ({ _k: `n${++seq}`, titulo: '', texto: '', midia_tipo: null, path: null, url: '' })

function EditorTopico({ manual, inicial, categorias, onCancelar, onSalvo }) {
  const [topico, setTopico] = useState(inicial.topico)
  const [passos, setPassos] = useState(inicial.passos)
  const [urls, setUrls] = useState({})
  const [salvando, setSalvando] = useState(false)
  const pathsOriginais = useMemo(() => inicial.passos.map(p => p.path).filter(Boolean), [inicial])

  useEffect(() => { urlsDosPassos(inicial.passos).then(setUrls).catch(() => {}) }, [inicial])

  const alterar = (k, campos) => setPassos(ps => ps.map(p => p._k === k ? { ...p, ...campos } : p))
  const mover = (i, d) => setPassos(ps => {
    const j = i + d
    if (j < 0 || j >= ps.length) return ps
    const n = [...ps];[n[i], n[j]] = [n[j], n[i]]
    return n
  })
  const remover = async (p) => {
    if ((p.titulo || p.texto || p.midia_tipo || p.arquivoNovo) && !(await confirmar('Remover este passo?'))) return
    setPassos(ps => ps.filter(x => x._k !== p._k))
  }

  const salvar = async () => {
    if (!topico.titulo?.trim()) { alert('Atenção: informe o título do tópico.'); return }
    setSalvando(true)
    try {
      const id = await salvarTopico({ manual, topico, passos, pathsOriginais })
      onSalvo(id)
    } catch (e) {
      alert(`Erro ao salvar: ${e.message}`)
      setSalvando(false)
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-lg">
      <div className="p-5 border-b border-slate-100 grid grid-cols-1 md:grid-cols-6 gap-3">
        <label className="md:col-span-3 text-xs">
          <span className="font-semibold text-slate-600">Título do tópico *</span>
          <input value={topico.titulo} onChange={e => setTopico({ ...topico, titulo: e.target.value })} placeholder="Ex.: Como cadastrar um novo Tipo de O.S."
            className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-200" />
        </label>
        <label className="md:col-span-2 text-xs">
          <span className="font-semibold text-slate-600">Categoria</span>
          <input list="sup-categorias" value={topico.categoria || ''} onChange={e => setTopico({ ...topico, categoria: e.target.value })} placeholder="Ex.: Oficina, Peças, Cadastros"
            className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-200" />
          <datalist id="sup-categorias">{categorias.map(c => <option key={c} value={c} />)}</datalist>
        </label>
        <label className="text-xs">
          <span className="font-semibold text-slate-600">Ordem</span>
          <input type="number" value={topico.ordem ?? 0} onChange={e => setTopico({ ...topico, ordem: e.target.value })}
            className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-200" />
        </label>
        <label className="md:col-span-6 text-xs">
          <span className="font-semibold text-slate-600">Descrição / objetivo</span>
          <textarea rows={2} value={topico.descricao || ''} onChange={e => setTopico({ ...topico, descricao: e.target.value })} placeholder="Para que serve e quando usar este procedimento."
            className="mt-1 w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-200" />
        </label>
      </div>

      <div className="p-5 space-y-4">
        <div className="text-xs font-bold uppercase tracking-wide text-slate-400">Passo a passo</div>
        {passos.map((p, i) => (
          <EditorPasso key={p._k} passo={p} numero={i + 1} total={passos.length} url={urls[p.path]}
            onAlterar={(c) => alterar(p._k, c)} onMover={(d) => mover(i, d)} onRemover={() => remover(p)} />
        ))}
        <button onClick={() => setPassos(ps => [...ps, passoVazio()])}
          className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md border border-dashed border-slate-300 text-slate-600 hover:bg-slate-50">
          <Plus className="h-3.5 w-3.5" /> Adicionar passo
        </button>
      </div>

      <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50 rounded-b-lg">
        <button onClick={onCancelar} disabled={salvando} className="px-3 py-1.5 text-xs font-semibold rounded-md border border-slate-200 text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-50">Cancelar</button>
        <button onClick={salvar} disabled={salvando} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
          {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} {salvando ? 'Salvando...' : 'Salvar tópico'}
        </button>
      </div>
    </div>
  )
}

function EditorPasso({ passo, numero, total, url, onAlterar, onMover, onRemover }) {
  const inputArquivo = useRef(null)
  const [previa, setPrevia] = useState(null)
  const [comprimindo, setComprimindo] = useState(false)

  useEffect(() => {
    if (!passo.arquivoNovo) { setPrevia(null); return }
    const u = URL.createObjectURL(passo.arquivoNovo)
    setPrevia(u)
    return () => URL.revokeObjectURL(u)
  }, [passo.arquivoNovo])

  // Comprime já na escolha: a prévia mostra exatamente o que vai ser gravado (e o tamanho final).
  const usarArquivo = async (file) => {
    if (!file) return
    setComprimindo(true)
    try {
      const leve = await comprimirImagem(file)
      onAlterar({ arquivoNovo: leve, midia_tipo: 'imagem', url: '' })
    } catch (e) { alert(`Atenção: ${e.message}`) }
    finally { setComprimindo(false) }
  }

  // Print colado direto (Win+Shift+S e Ctrl+V dentro do passo)
  const colar = (e) => {
    const item = [...(e.clipboardData?.items || [])].find(it => it.kind === 'file' && it.type.startsWith('image/'))
    if (!item) return
    e.preventDefault()
    const f = item.getAsFile()
    if (f) usarArquivo(new File([f], `print-${Date.now()}.png`, { type: f.type || 'image/png' }))
  }

  const tirarMidia = () => onAlterar({ arquivoNovo: null, midia_tipo: null, path: null, url: '' })
  const srcAtual = previa || url
  const tipoAtual = passo.arquivoNovo ? 'imagem' : passo.midia_tipo
  const kb = (n) => n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
  const tamanho = passo.arquivoNovo?.size ?? passo.tamanho

  return (
    <div onPaste={colar} tabIndex={-1} className="outline-none border border-slate-200 rounded-lg p-4 focus:border-blue-300 focus:ring-2 focus:ring-blue-100 focus-within:border-blue-300 focus-within:ring-2 focus-within:ring-blue-100">
      <div className="flex items-center gap-2 mb-3">
        <div className="h-6 w-6 shrink-0 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center">{numero}</div>
        <input value={passo.titulo || ''} onChange={e => onAlterar({ titulo: e.target.value })} placeholder="Título do passo (opcional)"
          className="flex-1 px-2.5 py-1.5 text-sm font-semibold border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-200" />
        <button title="Subir" disabled={numero === 1} onClick={() => onMover(-1)} className="p-1.5 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
        <button title="Descer" disabled={numero === total} onClick={() => onMover(1)} className="p-1.5 rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
        <button title="Remover passo" onClick={onRemover} className="p-1.5 rounded text-red-500 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
      </div>

      <textarea rows={3} value={passo.texto || ''} onChange={e => onAlterar({ texto: e.target.value })}
        placeholder="Explique o que fazer neste passo (onde clicar, o que preencher...)"
        className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-200" />

      <div className="mt-3">
        {comprimindo ? (
          <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Comprimindo imagem...</div>
        ) : tipoAtual === 'imagem' && srcAtual ? (
          <div>
            <div className="relative inline-block">
              <img src={srcAtual} alt="" className="max-h-64 max-w-full rounded-md border border-slate-200" />
              <button onClick={tirarMidia} title="Tirar imagem" className="absolute top-1.5 right-1.5 bg-white/95 rounded p-1 shadow text-red-600 hover:bg-white"><X className="h-3.5 w-3.5" /></button>
            </div>
            {tamanho ? <div className="text-[11px] text-slate-400 mt-1">{kb(tamanho)}</div> : null}
          </div>
        ) : tipoAtual === 'video' && srcAtual ? (
          <div className="relative inline-block">
            <video src={srcAtual} controls preload="metadata" className="max-h-64 max-w-full rounded-md border border-slate-200 bg-black" />
            <button onClick={tirarMidia} title="Tirar vídeo" className="absolute top-1.5 right-1.5 bg-white/95 rounded p-1 shadow text-red-600 hover:bg-white"><X className="h-3.5 w-3.5" /></button>
          </div>
        ) : tipoAtual === 'link' ? (
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-slate-400 shrink-0" />
            <input value={passo.url || ''} onChange={e => onAlterar({ url: e.target.value })} placeholder="Cole o link do vídeo (YouTube, Vimeo, SharePoint, OneDrive...)"
              className="flex-1 px-2.5 py-1.5 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-200" />
            <button onClick={tirarMidia} title="Tirar link" className="p-1.5 rounded text-red-500 hover:bg-red-50"><X className="h-3.5 w-3.5" /></button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => inputArquivo.current?.click()} className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50">
              <ImageIcon className="h-3.5 w-3.5" /> Imagem
            </button>
            <button onClick={() => onAlterar({ midia_tipo: 'link', url: '' })} className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-slate-200 text-slate-700 hover:bg-slate-50">
              <Video className="h-3.5 w-3.5" /> Link de vídeo
            </button>
            <span className="flex items-center gap-1 text-[11px] text-slate-400"><ClipboardPaste className="h-3 w-3" /> ou clique no passo e cole um print com Ctrl+V</span>
          </div>
        )}
        <input ref={inputArquivo} type="file" accept="image/png,image/jpeg,image/webp" className="hidden"
          onChange={e => { usarArquivo(e.target.files?.[0]); e.target.value = '' }} />
      </div>
    </div>
  )
}
