import React, { useState } from 'react'
import { MessageSquare, ChevronDown } from 'lucide-react'
import { TextoFormatado } from './textoFormatado'
import { comentarioContem } from './buscaProjetos'
import { SeloAprovacao, BotaoResponder } from './AprovacaoComentario'

// Mais recente primeiro: pela data do comentário e, no mesmo dia, pela hora em que foi criado.
const maisRecentePrimeiro = (a, b) =>
  String(b.data || '').localeCompare(String(a.data || '')) || String(b.criado_em || '').localeCompare(String(a.criado_em || ''))

/**
 * Comentários da tarefa (só leitura): mostra o último; o botão abre/recolhe todos (10/12/2026).
 * busca: com texto, os comentários antigos que contêm a busca também aparecem, destacados.
 */
export default function ComentariosTarefa({ comentarios, className = 'mt-1', busca = '' }) {
  const [verTodos, setVerTodos] = useState(false)
  if (!comentarios?.length) return null
  const ordenados = [...comentarios].sort(maisRecentePrimeiro)
  const achado = (d) => !!busca.trim() && comentarioContem(d, busca)
  const visiveis = verTodos ? ordenados : ordenados.filter((d, i) => i === 0 || achado(d))

  return (
    <div className={`${className} space-y-1`}>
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
      {(verTodos ? ordenados.length > 1 : visiveis.length < ordenados.length) && (
        <button type="button" data-html2canvas-ignore
          onClick={e => { e.stopPropagation(); setVerTodos(v => !v) }}
          className="no-print inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 transition-colors">
          <MessageSquare className="h-3 w-3" />
          {verTodos ? 'Ver só o último' : `Ver todos os comentários (${ordenados.length})`}
          <ChevronDown className={`h-3 w-3 transition-transform duration-150 ${verTodos ? 'rotate-180' : ''}`} />
        </button>
      )}
    </div>
  )
}
