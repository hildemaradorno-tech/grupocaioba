/**
 * Aprovação opcional de comentário de tarefa (proj_deliberacoes) — 09/12/2026.
 *
 * 1. Quem comenta clica "Pedir aprovação" e escolhe um usuário do portal → status 'pendente' + e-mail ao aprovador
 *    com o link /projetos/aprovar-comentario/:id (abre com o login dele).
 * 2. O aprovador responde Sim (aprovado) ou Não (reprovado, motivo obrigatório). Fica gravado quem respondeu, data e hora.
 *    O administrador pode responder no lugar do aprovador (10/12/2026): fica gravado "Fulano (administrador), no lugar de Beltrano".
 * 3. O resultado vai por e-mail para quem pediu + quem está em Acompanhar na tarefa.
 *
 * Os campos aprovacao_* só são gravados aqui (service_role); o banco bloqueia a gravação pela tela
 * (trigger trg_proj_deliberacoes_trava_aprovacao, migration proj_comentarios_aprovacao.sql).
 */
import { getSupabaseAdmin } from './supabaseAdmin.js'
import { enviarEmail, PORTAL_URL } from './emailService.js'
import { formatadoHtml, resolverDestinatarios } from './projetosAcompanhantes.js'
import { getPerfilUsuario } from '../middleware/authMiddleware.js'

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const textoPlano = (s) => String(s ?? '').replace(/\*\*?|__|~~/g, '')
const dataBr = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—')
const dataHoraBr = (iso) => iso ? new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Campo_Grande', dateStyle: 'short', timeStyle: 'short' }) : '—'
const nomeUsuario = (u) => u?.nome_completo || u?.nome || u?.email || '—'

function erro(status, msg) { const e = new Error(msg); e.status = status; return e }

async function usuarioPorEmail(s, email) {
  if (!email) return null
  const { data } = await s.from('usuarios').select('id, nome, nome_completo, email, ativo').ilike('email', email).limit(1)
  return data?.[0] || null
}

async function carregarComentario(s, id) {
  const { data: c, error } = await s.from('proj_deliberacoes')
    .select('*, proj_tarefas(id, nome, projeto_id, responsavel_nome, acompanhantes_ids, proj_projetos(id, nome))')
    .eq('id', id).maybeSingle()
  if (error) throw error
  if (!c) throw erro(404, 'Comentário não encontrado.')
  return c
}

// Bloco padrão dos e-mails (projeto, tarefa, comentário)
function corpoComentario(c) {
  const t = c.proj_tarefas
  return `
    <p style="margin:0 0 8px"><strong>Projeto:</strong> ${esc(t?.proj_projetos?.nome || '—')}</p>
    <p style="margin:0 0 8px"><strong>Tarefa:</strong> ${esc(textoPlano(t?.nome))}</p>
    <p style="margin:0 0 16px"><strong>Responsável pela tarefa:</strong> ${esc(t?.responsavel_nome || '—')}</p>
    <div style="background:#f1f5f9;border-left:4px solid #7c3aed;padding:12px 16px;margin:0 0 16px">
      <p style="margin:0 0 6px;font-size:12px;color:#64748b"><strong>Comentário de ${esc(dataBr(c.data))}</strong></p>
      <p style="margin:0;font-size:14px;line-height:1.5">${formatadoHtml(c.texto)}</p>
    </div>`
}

const moldura = (cor, titulo, conteudo) => `
  <div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#1e293b">
    <div style="background:${cor};color:#fff;padding:16px 24px;border-radius:8px 8px 0 0">
      <h2 style="margin:0;font-size:18px">${titulo}</h2>
    </div>
    <div style="background:#fff;border:1px solid #e2e8f0;border-top:none;padding:24px;border-radius:0 0 8px 8px">
      ${conteudo}
    </div>
  </div>`

const botao = (href, texto, cor = '#1e293b') =>
  `<a href="${href}" style="display:inline-block;background:${cor};color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600">${texto}</a>`

/** Usuários ativos do portal que podem ser escolhidos como aprovador. */
export async function opcoesAprovadores() {
  const s = getSupabaseAdmin()
  const { data, error } = await s.from('usuarios').select('id, nome, nome_completo, email, ativo').order('nome')
  if (error) throw error
  return (data || []).filter(u => u.ativo !== false && u.email)
    .map(u => ({ id: u.id, nome: nomeUsuario(u), email: u.email }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}

/** Pede (ou pede de novo / troca o aprovador) a aprovação. Não vale para comentário já aprovado. */
export async function solicitarAprovacao({ comentarioId, aprovadorId, usuarioEmail }) {
  const s = getSupabaseAdmin()
  const c = await carregarComentario(s, comentarioId)
  if (c.aprovacao_status === 'aprovado') throw erro(400, 'Este comentário já foi aprovado.')
  const { data: ap } = await s.from('usuarios').select('id, nome, nome_completo, email, ativo').eq('id', aprovadorId).maybeSingle()
  if (!ap || ap.ativo === false || !ap.email) throw erro(400, 'Aprovador inválido ou sem e-mail.')
  const quem = await usuarioPorEmail(s, usuarioEmail)

  const agora = new Date().toISOString()
  const { error } = await s.from('proj_deliberacoes').update({
    aprovacao_status: 'pendente',
    aprovador_id: ap.id,
    aprovador_nome: nomeUsuario(ap),
    aprovacao_solicitada_por: nomeUsuario(quem) !== '—' ? nomeUsuario(quem) : usuarioEmail,
    aprovacao_solicitada_email: quem?.email || usuarioEmail || null,
    aprovacao_solicitada_em: agora,
    aprovacao_respondida_por: null,
    aprovacao_respondida_em: null,
    aprovacao_motivo: null,
  }).eq('id', c.id)
  if (error) throw error

  const link = `${PORTAL_URL}/projetos/aprovar-comentario/${c.id}`
  await enviarEmail({
    to: ap.email,
    subject: `[Projetos] Aprovação de comentário: ${textoPlano(c.proj_tarefas?.nome)}`,
    html: moldura('#7c3aed', '📝 Comentário aguardando a sua aprovação', `
      <p style="margin:0 0 16px">Olá, <strong>${esc(nomeUsuario(ap))}</strong>. <strong>${esc(nomeUsuario(quem) !== '—' ? nomeUsuario(quem) : usuarioEmail)}</strong> pediu a sua aprovação para o comentário abaixo.</p>
      ${corpoComentario(c)}
      ${botao(link, 'Abrir no portal para aprovar', '#7c3aed')}
      <p style="margin:16px 0 0;font-size:12px;color:#64748b">A aprovação é feita no portal, com o seu login.</p>`),
  })
  console.log(`[Projetos] Aprovação de comentário pedida por ${usuarioEmail || '?'} → ${ap.email} (comentário ${c.id})`)
  return { ok: true, aprovador_nome: nomeUsuario(ap) }
}

/** Cancela um pedido ainda pendente (o comentário volta a ser comum). */
export async function cancelarAprovacao({ comentarioId }) {
  const s = getSupabaseAdmin()
  const c = await carregarComentario(s, comentarioId)
  if (c.aprovacao_status !== 'pendente') throw erro(400, 'Só dá para cancelar um pedido que ainda aguarda resposta.')
  const { error } = await s.from('proj_deliberacoes').update({
    aprovacao_status: null, aprovador_id: null, aprovador_nome: null,
    aprovacao_solicitada_por: null, aprovacao_solicitada_email: null, aprovacao_solicitada_em: null,
    aprovacao_respondida_por: null, aprovacao_respondida_em: null, aprovacao_motivo: null,
  }).eq('id', c.id)
  if (error) throw error
  return { ok: true }
}

/** Dados da página de aprovação (aberta pelo link do e-mail; o aprovador pode não ter acesso ao módulo Projetos). */
export async function detalheAprovacao({ comentarioId, usuarioEmail }) {
  const s = getSupabaseAdmin()
  const c = await carregarComentario(s, comentarioId)
  const eu = await usuarioPorEmail(s, usuarioEmail)
  const perfil = await getPerfilUsuario(usuarioEmail)
  const t = c.proj_tarefas
  return {
    id: c.id, data: c.data, texto: c.texto,
    tarefa: textoPlano(t?.nome), tarefa_responsavel: t?.responsavel_nome || null,
    projeto: t?.proj_projetos?.nome || null, projeto_id: t?.projeto_id || null,
    aprovacao_status: c.aprovacao_status, aprovador_nome: c.aprovador_nome,
    aprovacao_solicitada_por: c.aprovacao_solicitada_por, aprovacao_solicitada_em: c.aprovacao_solicitada_em,
    aprovacao_respondida_por: c.aprovacao_respondida_por, aprovacao_respondida_em: c.aprovacao_respondida_em,
    aprovacao_motivo: c.aprovacao_motivo,
    sou_aprovador: !!(eu && c.aprovador_id && eu.id === c.aprovador_id),
    sou_admin: !!perfil?.is_admin,
  }
}

/** Resposta do aprovador: aprovado=true (Sim) ou false (Não, com motivo). */
export async function responderAprovacao({ comentarioId, aprovado, motivo, usuarioEmail, visualizandoComo }) {
  if (visualizandoComo) throw erro(403, 'No modo "Visualizar como" não é possível aprovar em nome de outra pessoa.')
  const s = getSupabaseAdmin()
  const c = await carregarComentario(s, comentarioId)
  const eu = await usuarioPorEmail(s, usuarioEmail)
  const souAprovador = !!eu && eu.id === c.aprovador_id
  const noLugar = !!eu && !souAprovador && !!(await getPerfilUsuario(usuarioEmail))?.is_admin // administrador responde pelo aprovador
  if (!souAprovador && !noLugar) throw erro(403, `Só ${c.aprovador_nome || 'o aprovador escolhido'} ou um administrador pode responder esta aprovação.`)
  if (c.aprovacao_status !== 'pendente') throw erro(400, 'Esta aprovação já foi respondida ou foi cancelada.')
  const mot = String(motivo || '').trim()
  if (!aprovado && !mot) throw erro(400, 'Informe o motivo para não aprovar.')

  const agora = new Date().toISOString()
  const status = aprovado ? 'aprovado' : 'reprovado'
  const respondidaPor = noLugar ? `${nomeUsuario(eu)} (administrador), no lugar de ${c.aprovador_nome || '—'}` : nomeUsuario(eu)
  // update condicional: evita duas respostas ao mesmo tempo
  const { data: upd, error } = await s.from('proj_deliberacoes').update({
    aprovacao_status: status,
    aprovacao_respondida_por: respondidaPor,
    aprovacao_respondida_em: agora,
    aprovacao_motivo: aprovado ? (mot || null) : mot,
  }).eq('id', c.id).eq('aprovacao_status', 'pendente').eq('aprovador_id', c.aprovador_id).select('id')
  if (error) throw error
  if (!upd?.length) throw erro(400, 'Esta aprovação já foi respondida ou o pedido mudou. Atualize a página.')

  // Resultado: quem pediu + Acompanhar da tarefa (+ o aprovador, quando o administrador respondeu no lugar dele)
  const lista = []
  if (c.aprovacao_solicitada_email) lista.push(c.aprovacao_solicitada_email)
  if (noLugar) {
    const { data: ap } = await s.from('usuarios').select('email, ativo').eq('id', c.aprovador_id).maybeSingle()
    if (ap?.email && ap.ativo !== false) lista.push(ap.email)
  }
  const ids = c.proj_tarefas?.acompanhantes_ids || []
  if (ids.length) {
    try {
      const { destinatarios } = await resolverDestinatarios(s, ids, null)
      for (const d of destinatarios) lista.push(d.email)
    } catch (err) { console.warn('[Projetos] Acompanhantes não lidos (resultado da aprovação):', err.message) }
  }
  const emails = [...new Set(lista.filter(Boolean).map(e => e.toLowerCase()))]
  const titulo = aprovado ? '✅ Comentário aprovado' : '❌ Comentário não aprovado'
  const cor = aprovado ? '#16a34a' : '#dc2626'
  const link = `${PORTAL_URL}/projetos/detalhe/${c.proj_tarefas?.projeto_id || ''}?tarefa=${c.tarefa_id}` // abre só esta tarefa
  const html = moldura(cor, titulo, `
    <p style="margin:0 0 8px"><strong>${aprovado ? 'Aprovado' : 'Não aprovado'} por:</strong> ${esc(respondidaPor)}</p>
    <p style="margin:0 0 8px"><strong>Data e hora:</strong> ${esc(dataHoraBr(agora))}</p>
    ${mot ? `<p style="margin:0 0 16px"><strong>${aprovado ? 'Observação' : 'Motivo'}:</strong> ${esc(mot).replace(/\r?\n/g, '<br>')}</p>` : '<div style="height:8px"></div>'}
    ${corpoComentario(c)}
    ${botao(link, 'Acessar o Projeto')}`)
  let enviados = 0
  for (const to of emails) {
    try {
      await enviarEmail({ to, subject: `[Projetos] ${aprovado ? 'Comentário aprovado' : 'Comentário não aprovado'}: ${textoPlano(c.proj_tarefas?.nome)}`, html })
      enviados++
    } catch (err) { console.error(`[Projetos] Resultado da aprovação: erro para "${to}":`, err.message) }
  }
  console.log(`[Projetos] Comentário ${c.id} ${status} por ${eu.email}; resultado enviado a ${enviados} pessoa(s).`)
  return { ok: true, status, respondida_por: respondidaPor, respondida_em: agora, enviados }
}
