import { confirmar } from '../../components/AvisoGlobal'

// E-mails para quem está em "Acompanhar" na tarefa: deliberação nova (07/12/2026) e conclusão da tarefa
// ou do projeto (08/12/2026). Chamar depois de gravar; perguntam antes de enviar e nunca lançam erro.
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'

async function chamar(caminho, corpo) {
  const r = await fetch(`${BACKEND_URL}/api/projetos/${caminho}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `Erro ${r.status}`)
  return j
}

async function perguntarEEnviar({ caminho, corpo, pergunta, salvo }) {
  try {
    const previa = await chamar(caminho, { ...corpo, simular: true })
    if (!previa.destinatarios?.length) return
    const ok = await confirmar(
      `${pergunta}\n\n` +
      previa.destinatarios.map(n => `• ${n}`).join('\n') +
      (previa.sem_email?.length ? `\n\nNão recebem (sem e-mail no cadastro de Responsáveis): ${previa.sem_email.join(', ')}` : ''),
      { textoCancelar: 'Não enviar' }
    )
    if (!ok) return
    const j = await chamar(caminho, corpo)
    if (j.erros?.length) alert(`E-mail enviado a ${j.enviados} pessoa(s); não foi possível enviar para: ${j.erros.map(e => e.email).join(', ')}`)
    else alert(`E-mail enviado a ${j.enviados} pessoa(s).`)
  } catch (err) {
    alert(`${salvo}, mas não foi possível enviar o e-mail a quem acompanha: ` + (err.message || String(err)))
  }
}

// acompanhantesIds (opcional): seleção atual do formulário, ainda não salva na tarefa.
export const perguntarAvisoDeliberacao = (tarefaId, { data, texto }, acompanhantesIds) => perguntarEEnviar({
  caminho: `tarefas/${tarefaId}/avisar-acompanhantes`,
  corpo: { deliberacao: { data, texto }, acompanhantes_ids: acompanhantesIds },
  pergunta: 'Enviar e-mail com este comentário para quem acompanha a tarefa?',
  salvo: 'O comentário foi salvo',
})

// deliberacao (opcional): { data, texto } digitada na janela Concluir Tarefa, vai no corpo do e-mail.
export const perguntarAvisoTarefaConcluida = (tarefaId, deliberacao = null) => perguntarEEnviar({
  caminho: `tarefas/${tarefaId}/avisar-acompanhantes`,
  corpo: { conclusao: true, deliberacao: deliberacao || undefined },
  pergunta: 'Enviar e-mail da conclusão desta tarefa para quem acompanha?',
  salvo: 'A tarefa foi concluída',
})

// Mudança rápida de status (botão Iniciar, status na lista) — 16/12/2026. Mesmo e-mail "Tarefa atualizada" do formulário.
const ROTULO_STATUS = { mapeado: 'Mapeado', programado: 'Programado', em_andamento: 'Em Andamento', pausado: 'Pausado', concluido: 'Concluído', cancelado: 'Cancelado' }
// nome (opcional): aparece inteiro na pergunta, sem as marcas de formatação (27/12/2026)
const semMarcas = (s) => String(s || '').replace(/\*\*?|__|~~/g, '').trim()
export const perguntarAvisoStatus = (tarefaId, de, para, nome = '') => perguntarEEnviar({
  caminho: `tarefas/${tarefaId}/avisar-acompanhantes`,
  corpo: { alteracoes: [{ campo: 'Status', de: ROTULO_STATUS[de] || de || '', para: ROTULO_STATUS[para] || para || '' }] },
  pergunta: (semMarcas(nome) ? `Tarefa: ${semMarcas(nome)}\n\n` : '') +
    (para === 'em_andamento' ? 'Enviar e-mail de que a tarefa foi iniciada para quem acompanha?' : 'Enviar e-mail da mudança de status para quem acompanha a tarefa?'),
  salvo: 'O status foi salvo',
})

// Recebe quem acompanha qualquer tarefa do projeto (um e-mail por pessoa).
export const perguntarAvisoProjetoConcluido = (projetoId) => perguntarEEnviar({
  caminho: `${projetoId}/avisar-conclusao`,
  corpo: {},
  pergunta: 'Enviar e-mail da conclusão do projeto para quem acompanha as tarefas dele?',
  salvo: 'O projeto foi concluído',
})
