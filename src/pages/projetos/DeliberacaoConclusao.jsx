import React from 'react'
import { apiService } from '../../services/api'

// Deliberação digitada na janela "Concluir Tarefa" (08/12/2026): fica nas Deliberações da tarefa e vai
// no e-mail "Tarefa concluída" de quem acompanha. Opcional.
export default function CampoDeliberacaoConclusao({ value, onChange }) {
  return (
    <div>
      <label className="text-[10px] font-bold text-slate-400 uppercase">Deliberação (opcional)</label>
      <textarea
        rows={4}
        value={value || ''}
        onChange={e => onChange(e.target.value)}
        placeholder="Fica registrada nas Deliberações da tarefa e vai no e-mail de quem acompanha"
        className="w-full mt-1 text-xs p-2 border border-slate-200 rounded-md resize-y focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
      />
    </div>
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
    alert(`A tarefa foi concluída, mas não foi possível salvar a deliberação: ${err.message || String(err)}\n\nTexto digitado:\n${limpo}`)
    return null
  }
}
