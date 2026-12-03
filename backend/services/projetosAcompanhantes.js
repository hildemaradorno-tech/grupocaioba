/**
 * Acompanhantes de tarefa (Gestão de Projetos, 03/12/2026).
 * proj_tarefas.acompanhantes_ids = usuarios.id (login no portal) ou proj_responsaveis.id (sem login,
 * e-mail no cadastro de Responsáveis) de quem quer saber das atualizações da tarefa.
 * Ao salvar a tarefa no formulário, o portal pergunta (janela) se envia o e-mail; se sim, chama
 * avisarAcompanhantes com a lista do que mudou.
 * Não recebem: os responsáveis do projeto (responsavel / responsavel2) e quem fez a alteração.
 */
import { getSupabaseAdmin } from './supabaseAdmin.js'
import { enviarEmail, PORTAL_URL } from './emailService.js'

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const textoPlano = (s) => String(s ?? '').replace(/\*\*?|__|~~/g, '')
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

// Opções do seletor: usuários ativos com e-mail + responsáveis do cadastro de Projetos que não têm
// login no portal (proj_responsaveis sem usuario_id; e-mail do próprio cadastro, pode faltar).
// Também devolve quem não pode receber (responsáveis do projeto).
export async function opcoesAcompanhar(projetoId) {
  const s = getSupabaseAdmin()
  const [{ data: usuarios }, { data: resps }, { data: projeto }] = await Promise.all([
    s.from('usuarios').select('id, nome, nome_completo, email, ativo').order('nome'),
    s.from('proj_responsaveis').select('id, nome, email, ativo, usuario_id').order('nome'),
    projetoId
      ? s.from('proj_projetos').select('id, responsavel_id, responsavel_nome, responsavel2_id, responsavel2_nome').eq('id', projetoId).maybeSingle()
      : Promise.resolve({ data: null }),
  ])
  const ativos = (usuarios || []).filter(u => u.ativo !== false && u.email)
  const excluidos = await idsResponsaveisProjeto(s, projeto, ativos)
  const nomesUsuarios = new Set(ativos.flatMap(u => [norm(u.nome), norm(u.nome_completo)]).filter(Boolean))
  const semLogin = (resps || []).filter(r => r.ativo !== false && !r.usuario_id && !nomesUsuarios.has(norm(r.nome)))
  return {
    usuarios: [
      ...ativos.map(u => ({ id: u.id, nome: u.nome_completo || u.nome || u.email, email: u.email })),
      ...semLogin.map(r => ({ id: r.id, nome: r.nome, email: r.email || null, sem_login: true })),
    ].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR')),
    responsaveis_projeto_ids: [...excluidos],
  }
}

// ids que são responsáveis do projeto: o próprio proj_responsaveis.id, o usuário vinculado e o usuário de mesmo nome
async function idsResponsaveisProjeto(s, projeto, usuarios) {
  const ids = new Set()
  if (!projeto) return ids
  const respIds = [projeto.responsavel_id, projeto.responsavel2_id].filter(Boolean)
  if (respIds.length) {
    respIds.forEach(id => ids.add(id))
    const { data } = await s.from('proj_responsaveis').select('id, usuario_id').in('id', respIds)
    for (const r of data || []) if (r.usuario_id) ids.add(r.usuario_id)
  }
  const nomes = new Set([projeto.responsavel_nome, projeto.responsavel2_nome].filter(Boolean).map(norm))
  for (const u of usuarios) if (nomes.has(norm(u.nome)) || nomes.has(norm(u.nome_completo))) ids.add(u.id)
  return ids
}

/**
 * Envia o e-mail da atualização aos acompanhantes elegíveis.
 * alteracoes: [{ campo, de, para }] (montado na tela comparando antes × depois); nova: tarefa recém-criada.
 */
export async function avisarAcompanhantes({ tarefaId, alteracoes = [], nova = false, usuarioEmail }) {
  const s = getSupabaseAdmin()
  const { data: t, error } = await s.from('proj_tarefas')
    .select('id, nome, projeto_id, responsavel_nome, status_kanban, data_inicio, data_fim, progresso_pct, acompanhantes_ids, proj_projetos(id, nome, responsavel_id, responsavel_nome, responsavel2_id, responsavel2_nome)')
    .eq('id', tarefaId).maybeSingle()
  if (error) throw error
  if (!t) throw new Error('Tarefa não encontrada.')
  const ids = t.acompanhantes_ids || []
  if (!ids.length) return { enviados: 0, destinatarios: [] }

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
  const { data: todos } = await s.from('usuarios').select('id, nome, nome_completo').limit(5000)
  const excluidos = await idsResponsaveisProjeto(s, t.proj_projetos, todos || [])
  const { data: quem } = usuarioEmail
    ? await s.from('usuarios').select('nome, nome_completo, email').ilike('email', usuarioEmail).limit(1)
    : { data: [] }
  const autorNome = quem?.[0]?.nome_completo || quem?.[0]?.nome || usuarioEmail || 'Alguém'

  const vistos = new Set()
  const destinatarios = usuarios.filter(u => {
    if (u.ativo === false || !u.email || excluidos.has(u.id)) return false
    const em = u.email.toLowerCase()
    if (usuarioEmail && em === usuarioEmail.toLowerCase()) return false
    if (vistos.has(em)) return false
    vistos.add(em)
    return true
  })
  if (!destinatarios.length) return { enviados: 0, destinatarios: [] }

  const projeto = t.proj_projetos
  const nomeTarefa = textoPlano(t.nome)
  const link = `${PORTAL_URL}/projetos/detalhe/${t.projeto_id}`
  const linhas = (alteracoes || []).slice(0, 30).map(a => `
    <tr>
      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#64748b;white-space:nowrap">${esc(a.campo)}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#94a3b8;text-decoration:line-through">${esc(a.de || '—')}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:600">${esc(a.para || '—')}</td>
    </tr>`).join('')

  const html = `
    <div style="font-family:sans-serif;max-width:640px;margin:0 auto;color:#1e293b">
      <div style="background:#2563eb;color:#fff;padding:16px 24px;border-radius:8px 8px 0 0">
        <h2 style="margin:0;font-size:18px">${nova ? '🆕 Nova tarefa' : '✏️ Tarefa atualizada'}</h2>
      </div>
      <div style="background:#fff;border:1px solid #e2e8f0;border-top:none;padding:20px 24px;border-radius:0 0 8px 8px">
        <p style="margin:0 0 8px"><strong>Projeto:</strong> ${esc(projeto?.nome || '—')}</p>
        <p style="margin:0 0 8px"><strong>Tarefa:</strong> ${esc(nomeTarefa)}</p>
        <p style="margin:0 0 8px"><strong>Responsável da tarefa:</strong> ${esc(t.responsavel_nome || '—')}</p>
        <p style="margin:0 0 16px"><strong>${nova ? 'Criada' : 'Alterada'} por:</strong> ${esc(autorNome)}</p>
        ${linhas ? `
          <table style="width:100%;border-collapse:collapse;font-size:13px;margin:0 0 16px">
            <tr style="background:#f1f5f9;text-align:left"><th style="padding:6px 8px">Campo</th><th style="padding:6px 8px">Antes</th><th style="padding:6px 8px">Agora</th></tr>
            ${linhas}
          </table>` : ''}
        <a href="${link}" style="display:inline-block;background:#1e293b;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600">Acessar o Projeto</a>
        <p style="margin:16px 0 0;font-size:11px;color:#94a3b8">Você recebe este e-mail porque foi incluído(a) para acompanhar esta tarefa.</p>
      </div>
    </div>`

  let enviados = 0
  const erros = []
  for (const u of destinatarios) {
    try {
      await enviarEmail({ to: u.email, subject: `[Projetos] ${nova ? 'Nova tarefa' : 'Tarefa atualizada'}: ${nomeTarefa}`, html })
      enviados++
    } catch (err) {
      erros.push({ email: u.email, erro: err.message })
      console.error(`[Projetos] Acompanhantes: erro para "${u.email}":`, err.message)
    }
  }
  console.log(`[Projetos] Atualização da tarefa "${nomeTarefa}" enviada a ${enviados} acompanhante(s) por ${usuarioEmail || '?'}.`)
  return { enviados, erros, destinatarios: destinatarios.map(u => u.nome_completo || u.nome || u.email) }
}
