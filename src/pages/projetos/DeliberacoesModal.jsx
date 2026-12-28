import React, { useEffect, useState } from 'react'
import { X, Trash2, Plus, Loader2, Pencil, Check, ShieldCheck } from 'lucide-react'
import { apiService } from '../../services/api'
import { perguntarAvisoDeliberacao } from './avisoAcompanhantes'
import EditorTextoRico, { TextoFormatado } from './textoFormatado'
import AprovacaoComentario from './AprovacaoComentario'
import { useAuth } from '../../context/AuthContext'

const hoje = new Date().toISOString().slice(0, 10)

export default function DeliberacoesModal({ tarefa, onClose }) {
  const { hasActionOrDefault } = useAuth()
  const podeExcluir = hasActionOrDefault('projetos', 'excluir_comentario') // Excluir separado de Criar/Editar
  const [deliberacoes, setDeliberacoes] = useState([])
  const [nova, setNova] = useState({ data: hoje, texto: '' })
  const [loading, setLoading] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [salvandoParaAprovar, setSalvandoParaAprovar] = useState(false)
  const [novoParaAprovar, setNovoParaAprovar] = useState(null) // comentário recém-criado, aguardando escolher o aprovador
  const [editando, setEditando] = useState(null) // { id, data, texto }
  const [salvandoEdit, setSalvandoEdit] = useState(false)

  useEffect(() => {
    apiService.getDeliberacoes(tarefa.id)
      .then(setDeliberacoes)
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [tarefa.id])

  const recarregar = async () => {
    try { setDeliberacoes(await apiService.getDeliberacoes(tarefa.id)) } catch { /* mantém a lista */ }
  }

  const salvar = async () => {
    if (!nova.texto.trim() || salvando) return
    const salva = { data: nova.data || hoje, texto: nova.texto.trim() }
    setSalvando(true)
    try {
      await apiService.createDeliberacao(tarefa.id, salva.data, salva.texto, null)
      const rows = await apiService.getDeliberacoes(tarefa.id)
      setDeliberacoes(rows)
      setNova({ data: hoje, texto: '' })
    } finally { setSalvando(false) }
    await perguntarAvisoDeliberacao(tarefa.id, salva)
  }

  // Salva o comentário novo e já encadeia o pedido de aprovação dele (precisa existir salvo
  // no banco antes, já que a aprovação referencia o id do comentário).
  const salvarEPedirAprovacao = async () => {
    if (!nova.texto.trim() || salvandoParaAprovar) return
    const salva = { data: nova.data || hoje, texto: nova.texto.trim() }
    setSalvandoParaAprovar(true)
    try {
      const criado = await apiService.createDeliberacao(tarefa.id, salva.data, salva.texto, null)
      const rows = await apiService.getDeliberacoes(tarefa.id)
      setDeliberacoes(rows)
      setNova({ data: hoje, texto: '' })
      setNovoParaAprovar(rows.find(r => r.id === criado.id) || criado)
    } finally { setSalvandoParaAprovar(false) }
    await perguntarAvisoDeliberacao(tarefa.id, salva)
  }

  const excluir = async (id) => {
    await apiService.deleteDeliberacao(id)
    setDeliberacoes(prev => prev.filter(x => x.id !== id))
  }

  const salvarEdicao = async () => {
    if (!editando?.texto.trim()) return
    setSalvandoEdit(true)
    try {
      await apiService.updateDeliberacao(editando.id, editando.data, editando.texto.trim())
      setDeliberacoes(prev => prev.map(x => x.id === editando.id ? { ...x, data: editando.data, texto: editando.texto.trim() } : x))
      setEditando(null)
    } finally { setSalvandoEdit(false) }
  }

  return (
    <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-white rounded-lg border border-slate-200 w-[520px] max-h-[80vh] shadow-xl flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-slate-100">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">Comentários</h3>
            {/* nome inteiro da tarefa, com a formatação (27/12/2026) */}
            <TextoFormatado texto={tarefa.nome} className="block text-[11px] text-slate-500" />
          </div>
          <button onClick={onClose} className="shrink-0 p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Lista */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="flex items-center justify-center py-8 text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin mr-2" /> Carregando...
            </div>
          ) : deliberacoes.length === 0 ? (
            <p className="text-[11px] text-slate-400 italic text-center py-6">Nenhum comentário registrado.</p>
          ) : deliberacoes.map(d => (
            <div key={d.id} className="flex items-start gap-2 text-xs text-slate-700 bg-slate-50 rounded px-3 py-2">
              {editando?.id === d.id ? (
                <div className="flex-1 flex flex-col gap-1.5">
                  <EditorTextoRico
                    label={<input
                      type="date"
                      value={editando.data}
                      onChange={e => setEditando(p => ({ ...p, data: e.target.value }))}
                      className="text-xs p-1 border border-blue-300 rounded w-32 focus:ring-2 focus:ring-blue-500/20"
                    />}
                    autoFocus
                    minHeight={90}
                    value={editando.texto}
                    onChange={texto => setEditando(p => ({ ...p, texto }))}
                    onKeyDown={e => { if (e.key === 'Escape') setEditando(null); if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); salvarEdicao() } }}
                  />
                  <div className="flex gap-1.5 justify-end">
                    <button onClick={() => setEditando(null)} className="text-[11px] px-2 py-0.5 rounded border border-slate-200 text-slate-500 hover:bg-slate-100 transition-colors">
                      Cancelar
                    </button>
                    <button
                      disabled={!editando.texto.trim() || salvandoEdit}
                      onClick={salvarEdicao}
                      className="text-[11px] px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white transition-colors flex items-center gap-1"
                    >
                      {salvandoEdit ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                      Salvar
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <span className="text-slate-400 shrink-0 font-medium whitespace-nowrap">
                    {d.data ? new Date(d.data + 'T12:00:00').toLocaleDateString('pt-BR') : '—'}
                  </span>
                  <div className="flex-1 min-w-0">
                    <TextoFormatado texto={d.texto} className="leading-relaxed" />
                    <AprovacaoComentario comentario={d} onAtualizado={recarregar} />
                  </div>
                  {/* comentário aprovado fica registrado: não edita nem exclui */}
                  {d.aprovacao_status !== 'aprovado' && (
                    <>
                      <button
                        onClick={() => setEditando({ id: d.id, data: d.data || hoje, texto: d.texto })}
                        className="shrink-0 text-slate-300 hover:text-blue-500 transition-colors mt-0.5"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      {podeExcluir && <button
                        onClick={() => excluir(d.id)}
                        className="shrink-0 text-slate-300 hover:text-red-500 transition-colors mt-0.5"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>}
                    </>
                  )}
                </>
              )}
            </div>
          ))}
        </div>

        {/* Nova deliberação */}
        <div className="border-t border-slate-100 p-3 space-y-2">
          <EditorTextoRico
            label={<input
              type="date"
              value={nova.data}
              onChange={e => setNova(prev => ({ ...prev, data: e.target.value }))}
              className="text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20 w-32"
            />}
            minHeight={100}
            value={nova.texto}
            onChange={texto => setNova(prev => ({ ...prev, texto }))}
            onKeyDown={e => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); salvar() } }}
            placeholder="Novo comentário... (Ctrl+Enter para salvar)"
          />
          {novoParaAprovar && (
            <div className="border border-violet-200 bg-violet-50/40 rounded-md px-2 py-1.5">
              <AprovacaoComentario
                comentario={novoParaAprovar}
                autoAbrir
                onAtualizado={async () => { await recarregar(); setNovoParaAprovar(null) }}
              />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button
              disabled={!nova.texto.trim() || salvando || salvandoParaAprovar}
              onClick={salvar}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-md transition-colors flex items-center gap-1"
            >
              {salvando ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
              Salvar
            </button>
            <button
              disabled={!nova.texto.trim() || salvando || salvandoParaAprovar}
              onClick={salvarEPedirAprovacao}
              className="px-3 py-1.5 border border-violet-200 text-violet-700 hover:bg-violet-50 disabled:opacity-50 text-xs font-semibold rounded-md transition-colors flex items-center gap-1"
            >
              {salvandoParaAprovar ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldCheck className="h-3 w-3" />}
              Pedir aprovação
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-semibold rounded-md transition-colors flex items-center gap-1"
            >
              <X className="h-3 w-3" />
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
