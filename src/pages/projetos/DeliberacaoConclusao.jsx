import React from 'react'
import { apiService } from '../../services/api'
import EditorTextoRico from './textoFormatado'

// Deliberação digitada na janela "Concluir Tarefa" (08/12/2026): fica nas Deliberações da tarefa e vai
// no e-mail "Tarefa concluída" de quem acompanha. Opcional.
export default function CampoDeliberacaoConclusao({ value, onChange }) {
  return (
    <EditorTextoRico
      minHeight={80}
      label={<label className="text-[10px] font-bold text-slate-400 uppercase">Comentário (opcional)</label>}
      value={value || ''}
      onChange={onChange}
      placeholder="Fica registrado nos Comentários da tarefa e vai no e-mail de quem acompanha"
    />
  )
}

// Grava a deliberação da conclusão. Devolve { data, texto }, ou null se não foi digitada ou se falhou
// (a tarefa já está concluída, então só avisa e devolve o texto na mensagem para não se perder).
export async function gravarDeliberacaoConclusao(tarefaId, texto, usuarioEmail) {
  const limpo = (texto || '').trim()
  if (!limpo) return null
  const d = new Date()
  const data = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  try {
    await apiService.createDeliberacao(tarefaId, data, limpo, usuarioEmail || null)
    return { data, texto: limpo }
  } catch (err) {
    alert(`A tarefa foi concluída, mas não foi possível salvar o comentário: ${err.message || String(err)}\n\nTexto digitado:\n${limpo}`)
    return null
  }
}
