/**
 * Acompanhantes de tarefa (Gestão de Projetos, 03/12/2026).
 * proj_tarefas.acompanhantes_ids = usuarios.id (login no portal) ou proj_responsaveis.id (sem login,
 * e-mail no cadastro de Responsáveis) de quem quer saber das atualizações da tarefa.
 * Ao salvar a tarefa no formulário, o portal pergunta (janela) se envia o e-mail; se sim, chama
 * avisarAcompanhantes com a lista do que mudou.
 * Deliberação nova na tarefa usa o mesmo envio, com o texto digitado no corpo (07/12/2026).
 * Conclusão da tarefa e do projeto também avisam (08/12/2026); no projeto, recebe quem acompanha qualquer tarefa dele.
 * Recebem exatamente os marcados (inclusive responsáveis do projeto e quem fez a alteração).
 */
import { getSupabaseAdmin } from './supabaseAdmin.js'
import { enviarEmail, PORTAL_URL } from './emailService.js'

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const textoPlano = (s) => String(s ?? '').replace(/\*\*?|__|~~/g, '')
const STATUS_LABEL = { mapeado: 'Mapeado', programado: 'Programado', em_andamento: 'Em Andamento', pausado: 'Pausado', concluido: 'Concluído', cancelado: 'Cancelado' }
const dataBr = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—')
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
// Deliberação com a formatação do editor do portal (**negrito**, *itálico*, __sublinhado__, ~~tachado~~, quebra de linha)
export const formatadoHtml = (s) => esc(s)
  .replace(/\*\*(.+?)\*\*(?!\*)/g, '<strong>$1</strong>')
  .replace(/\*(.+?)\*/g, '<em>$1</em>')
  .replace(/__(.+?)__/g, '<u>$1</u>')
  .replace(/~~(.+?)~~/g, '<s>$1</s>')
  .replace(/\r?\n/g, '<br>')

// Barra de progresso em tabela com larguras fixas: o Outlook ignora largura/altura de <div>.
function barraProgresso(valor) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(valor) || 0)))
  const total = 200
  const cheio = Math.round((total * pct) / 100)
  const cor = pct === 100 ? '#0f766e' : '#2563eb'
  const parte = (largura, fundo) => (largura > 0
    ? `<td width="${largura}" height="10" bgcolor="${fundo}" style="width:${largura}px;height:10px;background:${fundo};font-size:1px;line-height:10px;padding:0">&nbsp;</td>` : '')
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 8px">
          <tr>
            <td style="padding:0 8px 0 0"><strong>Progresso:</strong></td>
            <td style="padding:0"><table role="presentation" width="${total}" cellpadding="0" cellspacing="0" border="0" style="width:${total}px;border-collapse:collapse"><tr>${parte(cheio, cor)}${parte(total - cheio, '#e2e8f0')}</tr></table></td>
            <td style="padding:0 0 0 8px"><strong>${pct}%</strong></td>
          </tr>
        </table>`
}

// Opções do seletor: usuários ativos com e-mail + responsáveis do cadastro de Projetos que não têm
// login no portal (proj_responsaveis sem usuario_id; e-mail do próprio cadastro, pode faltar).
export async function opcoesAcompanhar() {
  const s = getSupabaseAdmin()
  const [{ data: usuarios }, { data: resps }] = await Promise.all([
    s.from('usuarios').select('id, nome, nome_completo, email, ativo').order('nome'),
    s.from('proj_responsaveis').select('id, nome, email, ativo, usuario_id').order('nome'),
  ])
  const ativos = (usuarios || []).filter(u => u.ativo !== false && u.email)
  const nomesUsuarios = new Set(ativos.flatMap(u => [norm(u.nome), norm(u.nome_completo)]).filter(Boolean))
  const semLogin = (resps || []).filter(r => r.ativo !== false && !r.usuario_id && !nomesUsuarios.has(norm(r.nome)))
  return {
    usuarios: [
      ...ativos.map(u => ({ id: u.id, nome: u.nome_completo || u.nome || u.email, email: u.email })),
      ...semLogin.map(r => ({ id: r.id, nome: r.nome, email: r.email || null, sem_login: true })),
    ].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')),
  }
}

// Ids marcados em "Acompanhar" → pessoas com e-mail (sem repetir endereço), quem está sem e-mail e o nome de quem dispara.
const nomeDe = (u) => u.nome_completo || u.nome || u.email
export async function resolverDestinatarios(s, ids, usuarioEmail) {
  const { data: usuariosLogin } = await s.from('usuarios').select('id, nome, nome_completo, email, ativo').in('id', ids)
  // acompanhantes que vêm do cadastro de Responsáveis (sem login): e-mail do usuário vinculado ou do cadastro
  const idsUsuarios = new Set((usuariosLogin || []).map(u => u.id))
  const idsResp = ids.filter(id => !idsUsuarios.has(id))
  let doCadastro = []
  if (idsResp.length) {
    const { data: rs } = await s.from('proj_responsaveis').select('id, nome, email, ativo, usuario_id').in('id', idsResp)
    const vinc = (rs || []).map(r => r.usuario_id).filter(Boolean)
    const { data: uv } = vinc.length ? await s.from('usuarios').select('id, email').in('id', vinc) : { data: [] }
    const emailVinc = new Map((uv || []).map(u => [u.id, u.email]))
    doCadastro = (rs || []).map(r => ({ id: r.id, nome: r.nome, ativo: r.ativo, email: (r.usuario_id && emailVinc.get(r.usuario_id)) || r.email || null }))
  }
  const usuarios = [...(usuariosLogin || []), ...doCadastro]
  const { data: quem } = usuarioEmail
    ? await s.from('usuarios').select('nome, nome_completo, email').ilike('email', usuarioEmail).limit(1)
    : { data: [] }
  const autorNome = quem?.[0]?.nome_completo || quem?.[0]?.nome || usuarioEmail || 'Alguém'

  const vistos = new Set()
  const destinatarios = usuarios.filter(u => {
    if (u.ativo === false || !u.email) return false
    const em = u.email.toLowerCase()
    if (vistos.has(em)) return false
    vistos.add(em)
    return true
  })
  return { destinatarios, semEmail: usuarios.filter(u => u.ativo !== false && !u.email).map(nomeDe), autorNome }
}

async function enviarATodos(destinatarios, { subject, html, usuarioEmail }) {
  let enviados = 0
  const erros = []
  for (const u of destinatarios) {
    try {
      await enviarEmail({ to: u.email, subject, html })
      enviados++
    } catch (err) {
      erros.push({ email: u.email, erro: err.message })
      console.error(`[Projetos] Acompanhantes: erro para "${u.email}":`, err.message)
    }
  }
  console.log(`${subject} — enviado a ${enviados} acompanhante(s) por ${usuarioEmail || '?'}.`)
  return { enviados, erros, destinatarios: destinatarios.map(nomeDe) }
}

/**
 * Projeto concluído: um e-mail por pessoa que acompanha alguma tarefa do projeto.
 */
export async function avisarProjetoConcluido({ projetoId, simular = false, usuarioEmail }) {
  const s = getSupabaseAdmin()
  const { data: p, error } = await s.from('proj_projetos')
    .select('id, nome, status, departamento_nome, area_nome, responsavel_nome, responsavel2_nome')
    .eq('id', projetoId).maybeSingle()
  if (error) throw error
  if (!p) throw new Error('Projeto não encontrado.')
  if (p.status !== 'concluido') throw new Error('O projeto não está concluído.')
  const { data: tarefas, error: errT } = await s.from('proj_tarefas').select('status_kanban, acompanhantes_ids').eq('projeto_id', projetoId)
  if (errT) throw errT
  const ids = [...new Set((tarefas || []).flatMap(t => t.acompanhantes_ids || []))]
  if (!ids.length) return { enviados: 0, destinatarios: [] }
  const { destinatarios, semEmail, autorNome } = await resolverDestinatarios(s, ids, usuarioEmail)
  if (simular) return { enviados: 0, destinatarios: destinatarios.map(nomeDe), sem_email: semEmail }
  if (!destinatarios.length) return { enviados: 0, destinatarios: [] }

  const concluidas = tarefas.filter(t => t.status_kanban === 'concluido').length
  const linha = (rotulo, valor) => `<p style="margin:0 0 8px"><strong>${rotulo}:</strong> ${esc(valor || '—')}</p>`
  const html = `
    <div style="font-family:sans-serif;max-width:640px;margin:0 auto;color:#1e293b">
      <div style="background:#0f766e;color:#fff;padding:16px 24px;border-radius:8px 8px 0 0">
        <h2 style="margin:0;font-size:18px">✅ Projeto concluído</h2>
      </div>
      <div style="background:#fff;border:1px solid #e2e8f0;border-top:none;padding:20px 24px;border-radius:0 0 8px 8px">
        ${linha('Projeto', p.nome)}
        ${linha('Departamento', [p.departamento_nome, p.area_nome].filter(Boolean).join(' | '))}
        ${linha('Responsável do projeto', [p.responsavel_nome, p.responsavel2_nome].filter(Boolean).join(' e '))}
        ${linha('Tarefas concluídas', `${concluidas} de ${tarefas.length}`)}
        ${linha('Concluído por', autorNome)}
        <p style="margin:16px 0 0"><a href="${PORTAL_URL}/projetos/detalhe/${p.id}" style="display:inline-block;background:#1e293b;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600">Acessar o Projeto</a></p>
        <p style="margin:16px 0 0;font-size:11px;color:#94a3b8">Você recebe este e-mail porque acompanha uma ou mais tarefas deste projeto.</p>
      </div>
    </div>`
  return enviarATodos(destinatarios, { subject: `[Projetos] Projeto concluído: ${p.nome}`, html, usuarioEmail })
}

/**
 * Envia o e-mail da atualização aos acompanhantes elegíveis.
 * alteracoes: [{ campo, de, para }] (montado na tela comparando antes × depois); nova: tarefa recém-criada.
 * deliberacao: { data, texto } recém-incluída; acompanhantesIds: seleção do formulário ainda não salva.
 * conclusao: tarefa concluída fora do formulário (botão Concluir, status na lista, custo vinculado); pode vir com deliberacao.
 * simular: não envia, só devolve quem receberia (destinatarios) e quem está sem e-mail (sem_email).
 */
export async function avisarAcompanhantes({ tarefaId, alteracoes = [], nova = false, deliberacao = null, conclusao = false, acompanhantesIds = null, simular = false, usuarioEmail }) {
  const s = getSupabaseAdmin()
  const { data: t, error } = await s.from('proj_tarefas')
    .select('id, nome, projeto_id, responsavel_nome, status_kanban, data_inicio, data_fim, progresso_pct, acompanhantes_ids, proj_projetos(id, nome, responsavel_id, responsavel_nome, responsavel2_id, responsavel2_nome)')
    .eq('id', tarefaId).maybeSingle()
  if (error) throw error
  if (!t) throw new Error('Tarefa não encontrada.')
  const ids = acompanhantesIds || t.acompanhantes_ids || []
  if (!ids.length) return { enviados: 0, destinatarios: [] }

  const { destinatarios, semEmail, autorNome } = await resolverDestinatarios(s, ids, usuarioEmail)
  if (simular) return { enviados: 0, destinatarios: destinatarios.map(nomeDe), sem_email: semEmail }
  if (!destinatarios.length) return { enviados: 0, destinatarios: [] }

  const concluida = conclusao || (!nova && t.status_kanban === 'concluido' && alteracoes.some(a => a?.campo === 'Status'))
  const titulo = concluida ? 'Tarefa concluída' : deliberacao ? 'Novo comentário' : nova ? 'Nova tarefa' : 'Tarefa atualizada'
  const icone = concluida ? '✅' : deliberacao ? '💬' : nova ? '🆕' : '✏️'
  const rotuloAutor = concluida ? 'Concluída' : deliberacao ? 'Incluída' : nova ? 'Criada' : 'Alterada'
  const projeto = t.proj_projetos
  const nomeTarefa = textoPlano(t.nome)
  const link = `${PORTAL_URL}/projetos/detalhe/${t.projeto_id}?tarefa=${t.id}` // abre só esta tarefa
  const linhas = (alteracoes || []).slice(0, 30).map(a => `
    <tr>
      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#64748b;white-space:nowrap">${esc(a.campo)}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#94a3b8;text-decoration:line-through">${esc(a.de || '—')}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:600">${esc(a.para || '—')}</td>
    </tr>`).join('')

  const html = `
    <div style="font-family:sans-serif;max-width:640px;margin:0 auto;color:#1e293b">
      <div style="background:${concluida ? '#0f766e' : '#2563eb'};color:#fff;padding:16px 24px;border-radius:8px 8px 0 0">
        <h2 style="margin:0;font-size:18px">${icone} ${titulo}</h2>
      </div>
      <div style="background:#fff;border:1px solid #e2e8f0;border-top:none;padding:20px 24px;border-radius:0 0 8px 8px">
        <p style="margin:0 0 8px"><strong>Projeto:</strong> ${esc(projeto?.nome || '—')}</p>
        <p style="margin:0 0 8px"><strong>Tarefa:</strong> ${esc(nomeTarefa)}</p>
        <p style="margin:0 0 8px"><strong>Responsável da tarefa:</strong> ${esc(t.responsavel_nome || '—')}</p>
        <p style="margin:0 0 8px"><strong>Data início:</strong> ${esc(dataBr(t.data_inicio))}</p>
        <p style="margin:0 0 8px"><strong>Data término:</strong> ${esc(dataBr(t.data_fim))}</p>
        <p style="margin:0 0 8px"><strong>Status:</strong> ${esc(STATUS_LABEL[t.status_kanban] || t.status_kanban || '—')}</p>
        ${barraProgresso(t.status_kanban === 'concluido' ? 100 : t.progresso_pct)}
        <p style="margin:0 0 16px"><strong>${rotuloAutor} por:</strong> ${esc(autorNome)}</p>
        ${deliberacao ? `
          <div style="background:#f1f5f9;border-left:4px solid #2563eb;padding:12px 16px;margin:0 0 16px">
            <p style="margin:0 0 6px;font-size:12px;color:#64748b"><strong>Comentário de ${esc(dataBr(deliberacao.data))}</strong></p>
            <p style="margin:0;font-size:14px;line-height:1.5">${formatadoHtml(deliberacao.texto)}</p>
          </div>` : ''}
        ${linhas ? `
          <table style="width:100%;border-collapse:collapse;font-size:13px;margin:0 0 16px">
            <tr style="background:#f1f5f9;text-align:left"><th style="padding:6px 8px">Campo</th><th style="padding:6px 8px">Antes</th><th style="padding:6px 8px">Agora</th></tr>
            ${linhas}
          </table>` : ''}
        <a href="${link}" style="display:inline-block;background:#1e293b;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600">Acessar o Projeto</a>
        <p style="margin:16px 0 0;font-size:11px;color:#94a3b8">Você recebe este e-mail porque foi incluído(a) para acompanhar esta tarefa.</p>
      </div>
    </div>`

  return enviarATodos(destinatarios, { subject: `[Projetos] ${titulo}: ${nomeTarefa}`, html, usuarioEmail })
}
