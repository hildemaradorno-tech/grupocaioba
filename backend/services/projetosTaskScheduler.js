/**
 * Notificações de vencimento de tarefas de projetos.
 * Regras configuráveis em Projetos › engrenagem › Configurar E-mails (proj_email_config):
 *   - N dias antes do vencimento (data_fim)      — padrão 1, pode desligar
 *   - No dia do vencimento                        — pode desligar
 *   - N dias após o vencimento (atraso)           — padrão 1, pode desligar
 *   - No dia do início (data_inicio)               — "Tarefa começa hoje", pode desligar (09/12/2026)
 *   - toda segunda-feira: lista das tarefas em atraso, um e-mail por responsável (10/12/2026)
 *   - cópia para responsável(is) do projeto e/ou e-mails fixos
 * Roda uma vez por dia no horário configurado (fuso Campo Grande) — ver projetosEmailConfig.js.
 *
 * Dedup via proj_tarefa_notificacoes (UNIQUE tarefa_id+tipo+data_ref):
 * se a linha já existe, o INSERT conflita e o e-mail não é reenviado.
 * tipo: '1_dia_antes' | 'N_dias_antes' | 'no_dia' | '1_dia_apos' | 'N_dias_apos' | 'inicio' (data_ref = data_inicio)
 */
import cron from 'node-cron'
import { getSupabaseAdmin } from './supabaseAdmin.js'
import { enviarEmail, PORTAL_URL } from './emailService.js'
import { reservarExecucaoDoDia, listaEmails, lerConfigEmails, agoraLocal } from './projetosEmailConfig.js'
import { batimento, registrar } from './monitorRotinas.js'
import { formatadoHtml, resolverDestinatarios } from './projetosAcompanhantes.js'

const FRONTEND_URL = PORTAL_URL // links dos e-mails sempre para o portal publicado (nunca localhost)

// nome da tarefa sem as marcas de formatação do editor (**negrito**, *itálico*, __sublinhado__, ~~riscado~~)
const textoPlano = (s) => String(s ?? '').replace(/\*\*?|__|~~/g, '')

function diasAte(hojeStr, dataFimStr) {
  const h = new Date(hojeStr + 'T00:00:00')
  const f = new Date(dataFimStr + 'T00:00:00')
  return Math.round((f - h) / 86400000)
}

function fmtData(iso) {
  if (!iso) return '—'
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

// tipo (chave de dedup), título do e-mail, assunto e cor
export function descreverAviso(tipo, dias, tarefa) {
  if (tipo === 'inicio') return {
    chave: 'inicio',
    titulo: `▶️ Tarefa começa hoje (${fmtData(tarefa.data_inicio)})`,
    assunto: `[Projetos] Tarefa começa hoje: ${textoPlano(tarefa.nome)}`,
    cor: '#0d9488',
  }
  if (tipo === 'antes') return {
    chave: dias === 1 ? '1_dia_antes' : `${dias}_dias_antes`,
    titulo: dias === 1 ? `⚠️ Tarefa vence amanhã (${fmtData(tarefa.data_fim)})` : `⚠️ Tarefa vence em ${dias} dias (${fmtData(tarefa.data_fim)})`,
    assunto: dias === 1 ? `[Projetos] Tarefa vence amanhã: ${textoPlano(tarefa.nome)}` : `[Projetos] Tarefa vence em ${dias} dias: ${textoPlano(tarefa.nome)}`,
    cor: '#f59e0b',
  }
  if (tipo === 'no_dia') return {
    chave: 'no_dia',
    titulo: `🔔 Tarefa vence hoje (${fmtData(tarefa.data_fim)})`,
    assunto: `[Projetos] Tarefa vence hoje: ${textoPlano(tarefa.nome)}`,
    cor: '#3b82f6',
  }
  return {
    chave: dias === 1 ? '1_dia_apos' : `${dias}_dias_apos`,
    titulo: `🔴 Tarefa em atraso — venceu em ${fmtData(tarefa.data_fim)}`,
    assunto: `[Projetos] Tarefa em atraso: ${textoPlano(tarefa.nome)}`,
    cor: '#ef4444',
  }
}

// Deliberações da tarefa (aviso "Tarefa começa hoje"), da mais antiga para a mais recente, com a formatação do editor
function htmlDeliberacoes(delibs) {
  if (!delibs?.length) return ''
  return `
        <div style="margin:0 0 16px">
          <p style="margin:0 0 8px"><strong>Comentários (${delibs.length}):</strong></p>
          ${delibs.map(d => `
          <div style="background:#f1f5f9;border-left:4px solid #0d9488;padding:10px 14px;margin:0 0 8px">
            <p style="margin:0 0 4px;font-size:12px;color:#64748b"><strong>${fmtData(d.data ? String(d.data).slice(0, 10) : null)}</strong></p>
            <p style="margin:0;font-size:14px;line-height:1.5">${formatadoHtml(d.texto)}</p>
          </div>`).join('')}
        </div>`
}

export function htmlNotificacao({ aviso, tarefa, projeto, deliberacoes = [] }) {
  const link = `${FRONTEND_URL}/projetos/detalhe/${tarefa.projeto_id}?tarefa=${tarefa.id}` // abre só esta tarefa
  return `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
      <div style="background:${aviso.cor};color:#fff;padding:16px 24px;border-radius:8px 8px 0 0">
        <h2 style="margin:0;font-size:18px">${aviso.titulo}</h2>
      </div>
      <div style="background:#fff;border:1px solid #e2e8f0;border-top:none;padding:24px;border-radius:0 0 8px 8px">
        <p style="margin:0 0 8px"><strong>Projeto:</strong> ${projeto?.nome || '—'}</p>
        <p style="margin:0 0 8px"><strong>Tarefa:</strong> ${textoPlano(tarefa.nome)}</p>
        <p style="margin:0 0 8px"><strong>Responsável:</strong> ${tarefa.responsavel_nome || '—'}</p>
        <p style="margin:0 0 8px"><strong>Data início:</strong> ${tarefa.data_inicio ? fmtData(tarefa.data_inicio) : '—'}</p>
        <p style="margin:0 0 8px"><strong>Data término:</strong> ${tarefa.data_fim ? fmtData(tarefa.data_fim) : '—'}</p>
        <p style="margin:0 0 8px"><strong>Status atual:</strong> ${tarefa.status_kanban || '—'}</p>
        ${tarefa.etapa ? `<p style="margin:0 0 16px"><strong>Etapa:</strong> ${tarefa.etapa}ª</p>` : ''}
        ${htmlDeliberacoes(deliberacoes)}
        <a href="${link}" style="display:inline-block;background:#1e293b;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600">
          Acessar o Projeto
        </a>
      </div>
    </div>`
}

// e-mail de usuário pelo nome (correspondência exata), com cache por execução
async function emailPorNome(supabase, nome, cache) {
  if (!nome) return null
  if (cache.has(nome)) return cache.get(nome)
  const { data } = await supabase.from('usuarios').select('email').eq('nome', nome).limit(1)
  const email = data?.[0]?.email || null
  cache.set(nome, email)
  return email
}

export async function verificarTarefas(config, hoje) {
  const supabase = getSupabaseAdmin()
  if (!supabase) return

  const inicioAtivo = config.tarefa_inicio_ativo !== false
  if (!config.tarefa_antes_ativo && !config.tarefa_no_dia_ativo && !config.tarefa_atraso_ativo && !inicioAtivo) return

  // Tarefas não concluídas com data_fim definida, ou que começam hoje
  const { data: tarefas, error } = await supabase
    .from('proj_tarefas')
    .select('id, nome, data_inicio, data_fim, status_kanban, etapa, projeto_id, responsavel_nome, acompanhantes_ids, proj_projetos(id, nome, responsavel_nome, responsavel2_nome)')
    .not('status_kanban', 'in', '("concluido","cancelado")')
    .or(`data_fim.not.is.null,data_inicio.eq.${hoje}`)

  if (error || !tarefas?.length) return

  const copiaFixa = listaEmails(config.tarefa_copia_emails)
  const cacheEmails = new Map()

  // uma tarefa pode ter dois avisos no mesmo dia (ex.: começa e termina hoje) — vai um e-mail para cada
  const envios = []
  for (const t of tarefas) {
    if (inicioAtivo && t.data_inicio === hoje) envios.push({ t, aviso: descreverAviso('inicio', 0, t), dataRef: t.data_inicio })
    if (!t.data_fim) continue
    const dias = diasAte(hoje, t.data_fim)
    let aviso = null
    if (config.tarefa_antes_ativo  && dias === Number(config.tarefa_antes_dias))   aviso = descreverAviso('antes', dias, t)
    if (config.tarefa_no_dia_ativo && dias === 0)                                    aviso = descreverAviso('no_dia', 0, t)
    if (config.tarefa_atraso_ativo && dias === -Number(config.tarefa_atraso_dias)) aviso = descreverAviso('apos', -dias, t)
    if (aviso) envios.push({ t, aviso, dataRef: t.data_fim })
  }

  for (const { t, aviso, dataRef } of envios) {
    // Dedup: grava só se ainda não existe (ON CONFLICT DO NOTHING). Nenhuma linha devolvida = já enviado.
    // 03/12/2026: antes era um INSERT que dava erro de chave duplicada — funcionava, mas cada aviso já enviado
    // virava "erro do portal" nos logs do Supabase (Monitor Supabase / Saúde do Sistema).
    const { data: novo, error: dedupError } = await supabase
      .from('proj_tarefa_notificacoes')
      .upsert([{ tarefa_id: t.id, tipo: aviso.chave, data_ref: dataRef }], { onConflict: 'tarefa_id,tipo,data_ref', ignoreDuplicates: true })
      .select('tarefa_id')
    if (dedupError || !novo?.length) continue // já enviado; outro erro = pula silenciosamente

    const projeto = t.proj_projetos
    // "Tarefa começa hoje": leva as deliberações já registradas na tarefa (09/12/2026)
    let deliberacoes = []
    if (aviso.chave === 'inicio') {
      const { data: dl } = await supabase.from('proj_deliberacoes').select('data, texto, criado_em')
        .eq('tarefa_id', t.id).order('data', { ascending: true }).order('criado_em', { ascending: true })
      deliberacoes = (dl || []).filter(d => String(d.texto || '').trim())
    }
    const emailResp = await emailPorNome(supabase, t.responsavel_nome, cacheEmails)
    if (!emailResp && t.responsavel_nome) {
      console.warn(`[Projetos] Responsável "${t.responsavel_nome}" não encontrado ou sem e-mail — tarefa "${t.nome}"`)
    }

    const copias = [...copiaFixa]
    if (config.tarefa_copiar_resp_projeto && projeto) {
      for (const nome of [projeto.responsavel_nome, projeto.responsavel2_nome]) {
        const e = await emailPorNome(supabase, nome, cacheEmails)
        if (e) copias.push(e)
      }
    }
    // "Tarefa começa hoje": quem está em Acompanhar na tarefa também recebe, em cópia (09/12/2026)
    if (aviso.chave === 'inicio' && t.acompanhantes_ids?.length) {
      try {
        const { destinatarios } = await resolverDestinatarios(supabase, t.acompanhantes_ids, null)
        for (const d of destinatarios) copias.push(d.email)
      } catch (err) { console.warn(`[Projetos] Acompanhantes da tarefa "${t.nome}" não lidos:`, err.message) }
    }
    // sem repetir e sem copiar quem já é o destinatário
    const cc = [...new Set(copias.map(e => e.toLowerCase()))].filter(e => e !== (emailResp || '').toLowerCase())

    const to = emailResp || cc.shift()
    if (!to) continue

    await enviarEmail({
      to, cc,
      subject: aviso.assunto,
      html: htmlNotificacao({ aviso, tarefa: t, projeto, deliberacoes }),
    }).catch(err =>
      console.error(`[Projetos] Erro ao enviar e-mail para "${to}" (tarefa "${t.nome}"):`, err.message)
    )

    console.log(`[Projetos] Notificação "${aviso.chave}" enviada → ${to}${cc.length ? ` (cc ${cc.length})` : ''} (tarefa: ${t.nome})`)
  }
}

/**
 * Envio manual (engrenagem › Enviar avisos agora): a qualquer momento, um e-mail por responsável
 * com as tarefas EM ATRASO e as que VENCEM HOJE (não concluídas/canceladas). Não usa a trava de
 * "já enviado" dos avisos automáticos — cada clique envia de novo. Cópias seguem Configurar E-mails.
 * simular=true só devolve o resumo (quem vai receber), sem enviar.
 * semanal=true (rotina de segunda-feira): só as EM ATRASO, sem quem já recebeu hoje o aviso individual de todas elas.
 */
export async function enviarAvisosAgora({ simular = false, usuarioEmail = null, semanal = false } = {}) {
  const supabase = getSupabaseAdmin()
  if (!supabase) throw new Error('Supabase não configurado no backend.')
  const config = await lerConfigEmails(supabase)
  const { data: hoje } = agoraLocal()

  const { data: tarefas, error } = await supabase
    .from('proj_tarefas')
    .select('id, nome, data_fim, status_kanban, projeto_id, responsavel_nome, proj_projetos(id, nome, responsavel_nome, responsavel2_nome, ativo)')
    .not('status_kanban', 'in', '("concluido","cancelado")')
    .not('data_fim', 'is', null)
    [semanal ? 'lt' : 'lte']('data_fim', hoje)
  if (error) throw error

  const lista = (tarefas || []).filter(t => t.proj_projetos && t.proj_projetos.ativo !== false)
  const cache = new Map()
  const copiaFixa = listaEmails(config.tarefa_copia_emails)

  // agrupa por responsável
  const porResp = new Map()
  const semEmail = new Map() // nome → qtd de tarefas
  for (const t of lista) {
    const nome = t.responsavel_nome || '(sem responsável)'
    const email = await emailPorNome(supabase, t.responsavel_nome, cache)
    if (!email) { semEmail.set(nome, (semEmail.get(nome) || 0) + 1); continue }
    if (!porResp.has(email)) porResp.set(email, { email, nome, atrasadas: [], hoje: [], copias: new Set(copiaFixa.map(e => e.toLowerCase())) })
    const g = porResp.get(email)
    ;(t.data_fim < hoje ? g.atrasadas : g.hoje).push(t)
    if (config.tarefa_copiar_resp_projeto) {
      for (const n of [t.proj_projetos.responsavel_nome, t.proj_projetos.responsavel2_nome]) {
        const e = await emailPorNome(supabase, n, cache)
        if (e) g.copias.add(e.toLowerCase())
      }
    }
  }

  const avisadaHoje = (t) => config.tarefa_atraso_ativo && diasAte(t.data_fim, hoje) === Number(config.tarefa_atraso_dias)
  const grupos = [...porResp.values()]
    .filter(g => !semanal || !g.atrasadas.every(avisadaHoje))
    .sort((a, b) => a.nome.localeCompare(b.nome))
  const resumo = {
    data: hoje,
    total_atrasadas: grupos.reduce((s, g) => s + g.atrasadas.length, 0),
    total_hoje: grupos.reduce((s, g) => s + g.hoje.length, 0),
    destinatarios: grupos.map(g => ({ nome: g.nome, email: g.email, atrasadas: g.atrasadas.length, hoje: g.hoje.length })),
    sem_email: [...semEmail.entries()].map(([nome, qtd]) => ({ nome, tarefas: qtd })),
  }
  if (simular) return resumo

  const linhaTarefa = (t, cor) => {
    const atraso = diasAte(t.data_fim, hoje)
    return `<tr>
      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0">${t.proj_projetos?.nome || '—'}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0"><a href="${FRONTEND_URL}/projetos/detalhe/${t.projeto_id}?tarefa=${t.id}" style="color:#1e293b">${textoPlano(t.nome)}</a></td>
      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;white-space:nowrap">${fmtData(t.data_fim)}</td>
      <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;white-space:nowrap;color:${cor};font-weight:600">${atraso > 0 ? `${atraso} dia(s) de atraso` : 'vence hoje'}</td>
    </tr>`
  }
  const tabela = (titulo, cor, itens) => !itens.length ? '' : `
    <h3 style="margin:20px 0 8px;font-size:15px;color:${cor}">${titulo} (${itens.length})</h3>
    <table style="width:100%;border-collapse:collapse;font-size:13px">
      <tr style="background:#f1f5f9;text-align:left"><th style="padding:6px 8px">Projeto</th><th style="padding:6px 8px">Tarefa</th><th style="padding:6px 8px">Término</th><th style="padding:6px 8px">Situação</th></tr>
      ${itens.sort((a, b) => a.data_fim.localeCompare(b.data_fim)).map(t => linhaTarefa(t, cor)).join('')}
    </table>`

  let enviados = 0
  const erros = []
  for (const g of grupos) {
    const cc = [...g.copias].filter(e => e !== g.email.toLowerCase())
    const partes = []
    if (g.atrasadas.length) partes.push(`${g.atrasadas.length} em atraso`)
    if (g.hoje.length) partes.push(`${g.hoje.length} vence(m) hoje`)
    try {
      await enviarEmail({
        to: g.email, cc,
        subject: `[Projetos] Suas tarefas: ${partes.join(' e ')}`,
        html: `
          <div style="font-family:sans-serif;max-width:700px;margin:0 auto;color:#1e293b">
            <div style="background:#1e293b;color:#fff;padding:16px 24px;border-radius:8px 8px 0 0">
              <h2 style="margin:0;font-size:18px">${semanal ? 'Suas tarefas em atraso' : 'Tarefas em atraso e vencendo hoje'} (${fmtData(hoje)})</h2>
            </div>
            <div style="background:#fff;border:1px solid #e2e8f0;border-top:none;padding:20px 24px;border-radius:0 0 8px 8px">
              <p style="margin:0">Olá, <strong>${g.nome}</strong>. Estas são as suas tarefas que precisam de atenção:</p>
              ${tabela('🔴 Em atraso', '#dc2626', g.atrasadas)}
              ${tabela('🔔 Vencem hoje', '#2563eb', g.hoje)}
              <p style="margin:20px 0 0"><a href="${FRONTEND_URL}/projetos/lista-tarefas" style="display:inline-block;background:#1e293b;color:#fff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600">Abrir a Lista de Tarefas</a></p>
            </div>
          </div>`,
      })
      enviados++
    } catch (err) {
      erros.push({ email: g.email, erro: err.message })
      console.error(`[Projetos] ${semanal ? 'Lista semanal de atrasadas' : 'Envio manual'}: erro para "${g.email}":`, err.message)
    }
  }
  console.log(`[Projetos] ${semanal ? 'Lista semanal de atrasadas' : `Envio manual de avisos por ${usuarioEmail || '?'}`}: ${enviados} e-mail(s), ${erros.length} erro(s).`)
  return { ...resumo, enviados, erros }
}

export function iniciarSchedulerProjetosTarefas() {
  const supabase = getSupabaseAdmin()
  if (!supabase) {
    console.warn('[Projetos] SUPABASE não configurado — scheduler de tarefas desativado.')
    return
  }
  // a cada 5 min verifica se chegou o horário configurado (uma execução por dia)
  cron.schedule('*/5 * * * *', async () => {
    batimento('projetos-tarefas') // Saúde do Sistema: prova de que o scheduler está vivo
    try {
      const r = await reservarExecucaoDoDia(supabase, 'ultima_exec_tarefas')
      if (r) await registrar('projetos-tarefas', async () => {
        await verificarTarefas(r.config, r.hoje)
        const segunda = new Date(r.hoje + 'T12:00:00Z').getUTCDay() === 1
        if (segunda && r.config.tarefa_atraso_semanal_ativo) await enviarAvisosAgora({ semanal: true })
      })
    } catch (err) {
      console.error('[Projetos] Erro no scheduler de tarefas:', err.message)
    }
  })
  console.log('[Projetos] Scheduler de notificações de tarefas iniciado (horário em Configurar E-mails, fuso Campo Grande).')
}
