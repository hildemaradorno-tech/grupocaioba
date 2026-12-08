import { confirmar } from '../../components/AvisoGlobal'

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'

async function chamar(tarefaId, corpo) {
  const r = await fetch(`${BACKEND_URL}/api/projetos/tarefas/${tarefaId}/avisar-acompanhantes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `Erro ${r.status}`)
  return j
}

/**
 * Deliberação nova em tarefa com acompanhantes (07/12/2026): pergunta se envia o e-mail e, se sim,
 * manda o texto digitado no corpo. Chamar depois de gravar a deliberação; nunca lança erro.
 * acompanhantesIds (opcional): seleção atual do formulário, ainda não salva na tarefa.
 */
export async function perguntarAvisoDeliberacao(tarefaId, { data, texto }, acompanhantesIds) {
  const corpo = { deliberacao: { data, texto }, acompanhantes_ids: acompanhantesIds }
  try {
    const previa = await chamar(tarefaId, { ...corpo, simular: true })
    if (!previa.destinatarios?.length) return
    const ok = await confirmar(
      'Enviar e-mail com esta deliberação para quem acompanha a tarefa?\n\n' +
      previa.destinatarios.map(n => `• ${n}`).join('\n') +
      (previa.sem_email?.length ? `\n\nNão recebem (sem e-mail no cadastro de Responsáveis): ${previa.sem_email.join(', ')}` : ''),
      { textoCancelar: 'Não enviar' }
    )
    if (!ok) return
    const j = await chamar(tarefaId, corpo)
    if (j.erros?.length) alert(`E-mail enviado a ${j.enviados} pessoa(s); não foi possível enviar para: ${j.erros.map(e => e.email).join(', ')}`)
    else alert(`E-mail enviado a ${j.enviados} pessoa(s) que acompanham a tarefa.`)
  } catch (err) {
    alert('A deliberação foi salva, mas não foi possível enviar o e-mail aos acompanhantes: ' + (err.message || String(err)))
  }
}
