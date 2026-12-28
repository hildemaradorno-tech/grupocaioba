import React, { useState } from 'react'
import { MessageSquare, ChevronDown, Plus } from 'lucide-react'
import { TextoFormatado } from './textoFormatado'
import { comentarioContem } from './buscaProjetos'
import { SeloAprovacao, BotaoResponder } from './AprovacaoComentario'

// Mais recente primeiro: pela data do comentário e, no mesmo dia, pela hora em que foi criado.
const maisRecentePrimeiro = (a, b) =>
  String(b.data || '').localeCompare(String(a.data || '')) || String(b.criado_em || '').localeCompare(String(a.criado_em || ''))

/**
 * Comentários da tarefa (só leitura): começam fechados; o botão abre/recolhe todos (10/12/2026, fechado desde 27/12/2026).
 * busca: com texto, os comentários que contêm a busca aparecem mesmo fechados, destacados.
 * onAdicionar: mostra o botão "+ Comentário" (sempre cinza) na mesma linha do "Ver comentários" (amarelo, só quando há comentário).
 * antes: outros elementos na mesma linha, antes dos botões (ex.: dependências).
 */
export default function ComentariosTarefa({ comentarios, className = 'mt-1', busca = '', onAdicionar = null, antes = null }) {
  const [verTodos, setVerTodos] = useState(false)
  const ordenados = [...(comentarios || [])].sort(maisRecentePrimeiro)
  const n = ordenados.length
  if (!n && !onAdicionar && !antes) return null
  const achado = (d) => !!busca.trim() && comentarioContem(d, busca)
  const visiveis = verTodos ? ordenados : ordenados.filter(achado)

  return (
    <div className={`${className} space-y-1`}>
      <div className="flex flex-wrap items-center gap-1" onClick={e => e.stopPropagation()}>
        {antes}
        {onAdicionar && (
          <button type="button" onClick={onAdicionar} data-html2canvas-ignore
            className="no-print shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold border border-slate-200 text-slate-400 hover:text-amber-600 hover:border-amber-300 hover:bg-amber-50 transition-colors"
            title="Adicionar / gerenciar comentários">
            <Plus className="h-3 w-3" /> Comentário
          </button>
        )}
        {n > 0 && (verTodos || visiveis.length < n) && (
          <button type="button" data-html2canvas-ignore
            onClick={() => setVerTodos(v => !v)}
            className="no-print inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100 transition-colors">
            <MessageSquare className="h-3 w-3" />
            {verTodos ? 'Fechar comentários' : `Ver comentários (${n})`}
            <ChevronDown className={`h-3 w-3 transition-transform duration-150 ${verTodos ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>
      {visiveis.map(d => (
        <div key={d.id} className={`flex gap-1.5 text-[10px] border rounded px-2 py-1 ${achado(d) ? 'bg-yellow-100 border-yellow-400' : 'bg-amber-50 border-amber-200'}`}>
          <span className="text-amber-600 font-semibold shrink-0 whitespace-nowrap">
            {d.data ? new Date(d.data + 'T12:00:00').toLocaleDateString('pt-BR') : '—'}
          </span>
          <div className="min-w-0">
            <TextoFormatado texto={d.texto} className="text-slate-600 leading-snug" />
            {d.aprovacao_status && <div className="mt-0.5 flex items-center gap-2 flex-wrap"><SeloAprovacao c={d} /><BotaoResponder c={d} /></div>}
          </div>
        </div>
      ))}
    </div>
  )
}
