import { enviarEmail, PORTAL_URL } from './services/emailService.js'
import dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import path from 'path'
const __dirname = path.dirname(fileURLToPath(import.meta.url))
// Carrega backend/.env primeiro, depois o .env.local da raiz (sem sobrescrever)
dotenv.config({ path: path.join(__dirname, '.env') })
dotenv.config({ path: path.join(__dirname, '..', '.env.local'), override: false })
import express from 'express'
import cors from 'cors'
import { createClient } from '@supabase/supabase-js'
import { initDb } from './db.js'
import { v4 as uuid } from 'uuid'
import bcryptjs from 'bcryptjs'
import jwt from 'jsonwebtoken'
import kpiRoutes       from './routes/kpi.js'
import garantiasRoutes from './routes/garantias.js'
import calculoComissaoRoutes from './routes/calculoComissao.js'
import { authMiddleware, requireMenu, requireMenuLike, filtrarPorEmpresa } from './middleware/authMiddleware.js'
import biMedidasRoutes from './routes/biMedidas.js'
import rhFeriasRoutes from './routes/rhFerias.js'
import hondaRoutes from './routes/honda.js'
import microworkRoutes from './routes/microwork.js'
import truckpagRoutes from './routes/truckpag.js'
import projetosManifestacoesRoutes from './routes/projetosManifestacoes.js'
import { pedirRouter as projetosPedirAprovacaoRoutes, aprovadorRouter as projetosAprovadorRoutes } from './routes/projetosAprovacao.js'
import auditAiRoutes from './routes/auditAi.js'
import powerbiRoutes from './routes/powerbi.js'
import agendamentoCrmRoutes from './routes/agendamentoCrm.js'
import planosManutencaoRoutes from './routes/planosManutencao.js'
import gestorPecasRoutes from './routes/gestorPecas.js'
import produtividadeRoutes from './routes/produtividade.js'
import rpaLogRoutes from './routes/rpaLog.js'
import extratoDafRoutes from './routes/extratoDaf.js'
import rhIndicadoresRoutes from './routes/rhIndicadores.js'
import npsDafRoutes from './routes/npsDaf.js'
import { lerEmpregados } from './services/rhTurnover.js'
import railwayRoutes from './routes/railway.js'
import supabaseMonitorRoutes from './routes/supabaseMonitor.js'
import sharepointMonitorRoutes from './routes/sharepointMonitor.js'
import sharepointArquivosRoutes from './routes/sharepointArquivos.js'
import cloudflareMonitorRoutes from './routes/cloudflareMonitor.js'
import saudeSistemaRoutes from './routes/saudeSistema.js'
import ctbPlanoContasRoutes from './routes/ctbPlanoContas.js'
import ctbRealizadoRoutes from './routes/ctbRealizado.js'
import { iniciarSchedulerRazao } from './services/livroRazao.js'
import { iniciarSchedulerManifestacao } from './services/manifestacaoScheduler.js'
import { iniciarSchedulerAuditoria } from './services/auditoriaAgendamento.js'
import { iniciarSchedulerProjetosTarefas } from './services/projetosTaskScheduler.js'
import { iniciarSchedulerHondaContasReceber } from './services/hondaContasReceber.js'
import frotaRoutes from './routes/frota.js'
import { iniciarSchedulerFrota } from './services/frotaAlertas.js'
import { iniciarSchedulerArmazenamento } from './services/armazenamentoAlertas.js'
import armazenamentoRoutes from './routes/armazenamento.js'
import { iniciarSchedulerEntradaDocumentos } from './services/entradaDocumentos/scheduler.js'
import entradaDocumentosRoutes from './routes/entradaDocumentos.js'
import { iniciarAtualizacaoInfracoes } from './services/frotaInfracoes.js'

const app = express()
app.use(cors({ origin: '*', methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'], allowedHeaders: ['Content-Type','Authorization','X-Visualizar-Como','X-Menu-Empresa'] }))
app.options('*', cors())
// Limite padrão do express.json() é 100kb — pouco pra "Calcular Comissões" em lote (um item por
// política×funcionário, cada um já carregando as Regras de Cálculo da Base) quando o
// departamento tem muita gente (ex: Oficina com 40+ funcionários já estourava "request entity
// too large").
app.use(express.json({ limit: '20mb' }))

// ── Rotas da Matriz de KPIs (SharePoint / Microsoft Graph) ──────────────────────
app.use('/api/kpi', authMiddleware, requireMenuLike('kpi', 'bi', 'metas', 'integracoes'), kpiRoutes)

// ── Rotas Garantias DAF (SharePoint ROF001_OSABERTA) ─────────────────────────
app.use('/api/garantias', authMiddleware, requireMenuLike('garantia', 'bi/garantias', 'auditoria'), filtrarPorEmpresa('garantias-daf', 'auditoria-os-aberto', 'kpi/matriz'), garantiasRoutes)

// ── Rotas Fonte/Base de Cálculo (SharePoint genérico p/ comissões) ───────────
app.use('/api/calculo-comissao', authMiddleware, requireMenu('calculo-comissoes', 'calculo-comissoes-motos', 'calculo-comissoes-grupo', 'processamento-comissoes', 'cargos-remuneracoes', 'regras-faixas', 'rubricas', 'bases-calculo', 'fontes-calculo', 'fontes-microwork', 'funcionarios'), calculoComissaoRoutes)

// ── Rotas Fonte BI / Medida BI (SharePoint genérico p/ dashboards de BI) ─────
app.use('/api/bi-medidas', authMiddleware, requireMenuLike('bi'), biMedidasRoutes)

// ── Rotas RH Férias (SharePoint Relacao de Ferias Calculadas) ─────────────────
app.use('/api/rh-ferias', authMiddleware, requireMenu('ferias', 'calculo-comissoes', 'calculo-comissoes-motos', 'calculo-comissoes-grupo', 'processamento-comissoes', 'funcionarios'), rhFeriasRoutes)

// ── Rotas Honda (integração MicroWork Cloud) ──────────────────────────────────
app.use('/api/honda', authMiddleware, requireMenuLike('honda'), hondaRoutes)

// ── Rotas MicroWork Cloud genéricas (relatórios cadastrados em dim_fontes_microwork) ─────────
app.use('/api/microwork', authMiddleware, requireMenuLike('fontes-microwork', 'auditoria', 'calculo-comissoes', 'processamento-comissoes', 'honda', 'bi'), microworkRoutes)

// ── Rotas TruckPag (SharePoint — Financeiro DAF) ─────────────────────────────
app.use('/api/truckpag', authMiddleware, requireMenuLike('truckpag', 'bi/truckpag'), filtrarPorEmpresa('truckpag'), truckpagRoutes)

// ── Rotas BI Agendamento de Serviços (SharePoint — Campanhas CRM RCR038) ─────
app.use('/api/agendamento-crm', authMiddleware, requireMenuLike('bi/agendamento-servicos'), filtrarPorEmpresa('bi/agendamento-servicos'), agendamentoCrmRoutes)
app.use('/api/planos-manutencao', authMiddleware, planosManutencaoRoutes)

// ── Rotas Pós-Vendas › Indicadores de Produtividade e Eficiência (SharePoint Dealer.net + MicroWork) ─
app.use('/api/produtividade', authMiddleware, produtividadeRoutes)

// ── Rotas Gestor de Peças 2.0 (fase 1: dados simulados — ver services/gestorPecas/dataProvider.js) ─
app.use('/api/gestor-pecas', authMiddleware, requireMenuLike('pecas/', 'pecas-motos/'), filtrarPorEmpresa('pecas', 'pecas-motos'), gestorPecasRoutes)

// ── Rotas BI Controle de Execuções RPA (SharePoint — Banco de Dados - Log RPA) ─
app.use('/api/rpa-log', authMiddleware, requireMenu('bi/rpa-execucoes'), rpaLogRoutes)

// ── Rotas Controle de Frota (CRLV-e: anexar, abrir e conferir) ─
app.use('/api/frota', authMiddleware, requireMenu('frota'), frotaRoutes)
// ── Controle de Armazenamento de Veículos Novos (botão Atualizar do Dealer.net) ─
app.use('/api/armazenamento', authMiddleware, requireMenu('armazenamento-veiculos'), armazenamentoRoutes)
// ── Lançamento de Entrada de Documentos (XML da Pégasus → conferência → robô da Roberty) ─
app.use('/api/entrada-documentos', authMiddleware, requireMenu('entrada-documentos'), entradaDocumentosRoutes)

// ── Rotas Extrato de Pagamento DAF (SharePoint — Banco de Dados - DAF - Extrato de Pagamentos) ─
app.use('/api/extrato-daf', authMiddleware, requireMenu('garantia/extrato-pagamento-daf'), extratoDafRoutes)

// ── Rotas BI › Geral › Indicadores de RH (SharePoint — Banco de Dados - RH › Relacao de Empregados III) ─
app.use('/api/rh-indicadores', authMiddleware, requireMenu('bi/indicadores-rh'), filtrarPorEmpresa('bi/indicadores-rh'), rhIndicadoresRoutes)
// ── BI › Pesquisa NPS DAF (SharePoint — NPS DAF - Pesquisa de Satisfação) ─
app.use('/api/nps-daf', authMiddleware, requireMenu('bi/nps-daf'), filtrarPorEmpresa('bi/nps-daf'), npsDafRoutes)

// ── Rotas Governança › Monitor Railway (API pública GraphQL do Railway; token só no backend) ─
app.use('/api/railway', authMiddleware, requireMenu('governanca/monitor-railway'), railwayRoutes)
app.use('/api/supabase-monitor', authMiddleware, requireMenu('governanca/monitor-supabase'), supabaseMonitorRoutes)
app.use('/api/sharepoint-monitor', authMiddleware, requireMenu('governanca/monitor-sharepoint'), sharepointMonitorRoutes)
// Governança › Arquivos SharePoint (10/12/2026): enviar/substituir/renomear/excluir arquivos em pastas liberadas (ações no Grupo de Acessos)
app.use('/api/sharepoint-arquivos', authMiddleware, requireMenu('governanca/arquivos-sharepoint'), sharepointArquivosRoutes)
app.use('/api/cloudflare-monitor', authMiddleware, requireMenu('governanca/monitor-cloudflare'), cloudflareMonitorRoutes)
app.use('/api/saude-sistema', authMiddleware, requireMenu('governanca/saude-sistema'), saudeSistemaRoutes)

// ── Rotas Gestão de Projetos — Período de Manifestação (Etapa 2) ────────────
app.use('/api/projetos', authMiddleware, requireMenuLike('projetos', 'bi/projetos'), projetosManifestacoesRoutes)
// Aprovação de comentário (09/12/2026): pedir exige Projetos; a página do aprovador (link do e-mail) só exige login
app.use('/api/projetos', authMiddleware, requireMenuLike('projetos', 'bi/projetos'), projetosPedirAprovacaoRoutes)
app.use('/api/projetos-aprovacao', authMiddleware, projetosAprovadorRoutes)

// ── Rotas Gestão de Projetos — Auditoria Externa (Copiloto de IA) ───────────
app.use('/api/audit-ai', authMiddleware, requireMenuLike('auditoria-externa'), auditAiRoutes)

// ── Cadastro do Plano de Contas › Atualizar do SharePoint (Banco de Dados - Contabilidade/1 - Plano de Contas) ─
app.use('/api/ctb-plano-contas', authMiddleware, requireMenu('controladoria/plano-contas'), ctbPlanoContasRoutes)

// ── Gestão › DRE Gerencial: realizado do Livro Razão (SharePoint, só leitura) ─
app.use('/api/ctb-realizado', authMiddleware, requireMenuLike('gestao/'), ctbRealizadoRoutes)

// ── Leitura das views da Controladoria para o Power BI (token fixo POWERBI_TOKEN) ───
app.use('/api/powerbi', powerbiRoutes)

// Handler de erro global — sem isso, um erro lançado dentro de uma rota (ex: pasta/arquivo do
// SharePoint não encontrado) cai no handler padrão do Express, que responde com uma página HTML
// em vez de JSON — o frontend tenta interpretar aquilo como JSON e quebra com
// "Unexpected token '<', <!DOCTYPE...". Cobre as rotas acima que usam o padrão wrap()/next(err)
// (kpi, garantias, calculo-comissao, rh-ferias, honda). As rotas definidas dentro de start() já
// respondem com res.status().json() sozinhas, então não dependem deste handler.
app.use((err, req, res, next) => {
  console.error(err)
  res.status(err.status || 500).json({ error: err.message || 'Erro interno do servidor' })
})

const JWT_SECRET = process.env.JWT_SECRET || 'secret-key-dev'

// Cliente Supabase com service role — permite criar/deletar usuários sem confirmação de email
const supabaseAdmin = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false }
    })
  : null

let db

// ==================== INICIALIZAÇÃO ====================
async function start() {
  db = await initDb()
  console.log('✓ Banco de dados inicializado')

  // ==================== GRUPOS DE ACESSO ====================
  
  app.get('/api/grupos', authMiddleware, requireMenu('grupos', 'permissoes-matriz'), async (req, res) => {
    try {
      const grupos = await db.all('SELECT * FROM grupos_acesso ORDER BY nome_grupo')
      res.json(grupos)
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  app.post('/api/grupos', authMiddleware, requireMenu('grupos', 'permissoes-matriz'), async (req, res) => {
    try {
      const { nome_grupo } = req.body
      const id = uuid()
      await db.run(
        'INSERT INTO grupos_acesso (id, nome_grupo) VALUES (?, ?)',
        [id, nome_grupo]
      )
      res.json({ id, nome_grupo })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  app.put('/api/grupos/:id', authMiddleware, requireMenu('grupos', 'permissoes-matriz'), async (req, res) => {
    try {
      const { id } = req.params
      const { nome_grupo } = req.body
      await db.run(
        'UPDATE grupos_acesso SET nome_grupo = ?, atualizado_em = CURRENT_TIMESTAMP WHERE id = ?',
        [nome_grupo, id]
      )
      res.json({ id, nome_grupo })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  app.delete('/api/grupos/:id', authMiddleware, requireMenu('grupos', 'permissoes-matriz'), async (req, res) => {
    try {
      const { id } = req.params
      await db.run('DELETE FROM grupos_acesso WHERE id = ?', [id])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  // ==================== USUÁRIOS ====================
  
  app.get('/api/usuarios', authMiddleware, requireMenu('usuarios'), async (req, res) => {
    try {
      const usuarios = await db.all(`
        SELECT u.id, u.nome, u.email, u.grupo_id, g.nome_grupo, u.ativo
        FROM usuarios u
        JOIN grupos_acesso g ON u.grupo_id = g.id
        ORDER BY u.nome
      `)
      res.json(usuarios)
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  app.post('/api/usuarios', authMiddleware, requireMenu('usuarios'), async (req, res) => {
    try {
      const { nome, email, senha, grupo_id } = req.body
      const id = uuid()
      const senhaHash = await bcryptjs.hash(senha, 10)
      
      await db.run(
        'INSERT INTO usuarios (id, nome, email, senha, grupo_id) VALUES (?, ?, ?, ?, ?)',
        [id, nome, email, senhaHash, grupo_id]
      )
      
      res.json({ id, nome, email, grupo_id })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  app.put('/api/usuarios/:id', authMiddleware, requireMenu('usuarios'), async (req, res) => {
    try {
      const { id } = req.params
      const { nome, email, grupo_id } = req.body
      
      await db.run(
        'UPDATE usuarios SET nome = ?, email = ?, grupo_id = ?, atualizado_em = CURRENT_TIMESTAMP WHERE id = ?',
        [nome, email, grupo_id, id]
      )
      
      res.json({ id, nome, email, grupo_id })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  app.delete('/api/usuarios/:id', authMiddleware, requireMenu('usuarios'), async (req, res) => {
    try {
      const { id } = req.params
      await db.run('DELETE FROM usuarios WHERE id = ?', [id])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  // ==================== PERMISSÕES DE TELAS ====================
  
  app.get('/api/permissoes/:grupo_id', authMiddleware, requireMenu('grupos', 'permissoes-matriz'), async (req, res) => {
    try {
      const { grupo_id } = req.params
      const permissoes = await db.all(
        'SELECT * FROM permissoes_telas WHERE grupo_id = ?',
        [grupo_id]
      )
      res.json(permissoes)
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  app.post('/api/permissoes', authMiddleware, requireMenu('grupos', 'permissoes-matriz'), async (req, res) => {
    try {
      const { grupo_id, menu_path, visualizar, editar, excluir } = req.body
      const id = uuid()
      
      // Tenta inserir; se já existe, atualiza
      await db.run(`
        INSERT OR REPLACE INTO permissoes_telas (id, grupo_id, menu_path, visualizar, editar, excluir)
        VALUES (COALESCE((SELECT id FROM permissoes_telas WHERE grupo_id = ? AND menu_path = ?), ?), ?, ?, ?, ?, ?)
      `, [grupo_id, menu_path, id, grupo_id, menu_path, visualizar, editar, excluir])
      
      res.json({ grupo_id, menu_path, visualizar, editar, excluir })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  app.delete('/api/permissoes/:id', authMiddleware, requireMenu('grupos', 'permissoes-matriz'), async (req, res) => {
    try {
      const { id } = req.params
      await db.run('DELETE FROM permissoes_telas WHERE id = ?', [id])
      res.json({ success: true })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  // ==================== CRIAÇÃO DE USUÁRIO VIA SUPABASE ADMIN ====================

  // POST /api/auth/create-user — cria usuário no Supabase Auth e envia e-mail de convite/boas-vindas
  // (o próprio usuário define a senha ao clicar no link do e-mail, admin não define senha nenhuma).
  app.post('/api/auth/create-user', authMiddleware, requireMenu('usuarios'), async (req, res) => {
    if (!supabaseAdmin) {
      return res.status(503).json({ error: 'SUPABASE_SERVICE_KEY não configurada no backend. Configure o arquivo backend/.env.' })
    }
    const { nome, email, grupo_id, cargo_id, funcionario_id, redirectTo } = req.body
    if (!nome || !email) {
      return res.status(400).json({ error: 'Campos obrigatórios: nome, email' })
    }

    // 1. Cria no Supabase Auth e envia o e-mail de convite (template "Invite user" do Supabase)
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
      data: { nome },
      ...(redirectTo ? { redirectTo } : {}),
    })
    if (authError) return res.status(400).json({ error: authError.message })

    // 2. Insere perfil na tabela usuarios — sem senha_atualizada_em, pois ainda não definiu senha
    const perfilInsert = { id: authData.user.id, nome, email, ativo: true }
    if (grupo_id) perfilInsert.grupo_id = grupo_id
    if (cargo_id) perfilInsert.cargo_id = cargo_id
    if (funcionario_id) perfilInsert.funcionario_id = funcionario_id
    const { data, error } = await supabaseAdmin
      .from('usuarios')
      .insert([perfilInsert])
      .select()
    if (error) {
      // Rollback: remove do auth para não deixar usuário órfão
      await supabaseAdmin.auth.admin.deleteUser(authData.user.id).catch(() => {})
      return res.status(400).json({ error: error.message })
    }

    res.json(data?.[0])
  })

  app.get('/api/auth/status', authMiddleware, async (req, res) => {
    res.json({ serviceRoleConfigured: !!supabaseAdmin })
  })

  // PUT /api/auth/update-password/:id — atualiza senha de usuário existente
  app.put('/api/auth/update-password/:id', authMiddleware, requireMenu('usuarios'), async (req, res) => {
    if (!supabaseAdmin) {
      return res.status(503).json({ error: 'SUPABASE_SERVICE_KEY não configurada no backend.' })
    }
    const { id } = req.params
    const { senha } = req.body
    if (!senha) return res.status(400).json({ error: 'Senha obrigatória.' })
    if (senha.length < 6) return res.status(400).json({ error: 'A senha deve ter no mínimo 6 caracteres.' })

    console.log('[update-password] id recebido:', id)

    const { error } = await supabaseAdmin.auth.admin.updateUserById(id, { password: senha })
    console.log('[update-password] resultado updateUserById:', error ? error.message : 'OK')

    if (error) {
      if (error.message === 'User not found') {
        // Fallback: busca email na tabela usuarios e localiza no auth por email
        const { data: perfil, error: perfilErr } = await supabaseAdmin.from('usuarios').select('email').eq('id', id).single()
        console.log('[update-password] perfil encontrado:', perfil, perfilErr?.message)

        if (perfil?.email) {
          const { data: lista, error: listErr } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 })
          console.log('[update-password] listUsers count:', lista?.users?.length, listErr?.message)

          const authUser = (lista?.users || []).find(u => u.email === perfil.email)
          console.log('[update-password] authUser por email:', authUser?.id)

          if (authUser) {
            const { error: err2 } = await supabaseAdmin.auth.admin.updateUserById(authUser.id, { password: senha })
            if (err2) return res.status(400).json({ error: err2.message })
            await supabaseAdmin.from('usuarios').update({ senha_atualizada_em: new Date().toISOString() }).eq('id', id)
            return res.json({ success: true })
          } else {
            return res.status(400).json({ error: `Usuário com e-mail "${perfil.email}" não encontrado no Supabase Auth.` })
          }
        }
      }
      return res.status(400).json({ error: error.message })
    }

    await supabaseAdmin.from('usuarios').update({ senha_atualizada_em: new Date().toISOString() }).eq('id', id)

    res.json({ success: true })
  })

  // id de usuarios nem sempre é o id do Auth — cai para a busca pelo e-mail atual do cadastro
  const resolverAuthId = async (usuarioId) => {
    const { data: porId } = await supabaseAdmin.auth.admin.getUserById(usuarioId)
    if (porId?.user) return porId.user.id
    const { data: perfil } = await supabaseAdmin.from('usuarios').select('email').eq('id', usuarioId).single()
    if (!perfil?.email) return null
    const { data: lista } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 })
    return (lista?.users || []).find(u => (u.email || '').toLowerCase() === perfil.email.toLowerCase())?.id || null
  }

  // PUT /api/auth/update-email/:id — troca o e-mail de login (Supabase Auth). Chamado ANTES de gravar
  // o novo e-mail em usuarios: o perfil é achado pelo e-mail no login e a redefinição de senha só
  // chega se o Auth tiver o mesmo e-mail do cadastro.
  app.put('/api/auth/update-email/:id', authMiddleware, requireMenu('usuarios'), async (req, res) => {
    if (!supabaseAdmin) {
      return res.status(503).json({ error: 'SUPABASE_SERVICE_KEY não configurada no backend.' })
    }
    const email = String(req.body?.email || '').trim().toLowerCase()
    if (!email) return res.status(400).json({ error: 'E-mail obrigatório.' })
    const authId = await resolverAuthId(req.params.id)
    if (!authId) return res.status(400).json({ error: 'Usuário não encontrado no Supabase Auth.' })
    const { error } = await supabaseAdmin.auth.admin.updateUserById(authId, { email, email_confirm: true })
    if (error) return res.status(400).json({ error: error.message })
    res.json({ success: true })
  })

  // POST /api/auth/aviso-bloqueio/:id — e-mail avisando o usuário que o acesso será bloqueado por falta
  // de uso (nome, grupo, último login e dias sem acessar). Grava a data do aviso em usuarios.aviso_bloqueio_em.
  app.post('/api/auth/aviso-bloqueio/:id', authMiddleware, requireMenu('usuarios'), async (req, res) => {
    if (!supabaseAdmin) {
      return res.status(503).json({ error: 'SUPABASE_SERVICE_KEY não configurada no backend.' })
    }
    const { data: u, error } = await supabaseAdmin.from('usuarios')
      .select('id, nome, nome_completo, email, grupo:grupos_acesso(nome_grupo)').eq('id', req.params.id).maybeSingle()
    if (error) return res.status(400).json({ error: error.message })
    if (!u?.email) return res.status(404).json({ error: 'Usuário não encontrado.' })

    // Último acesso = último login (Supabase Auth)
    let ultimo = null
    const authId = await resolverAuthId(u.id)
    if (authId) {
      const { data: au } = await supabaseAdmin.auth.admin.getUserById(authId)
      if (au?.user?.last_sign_in_at) ultimo = new Date(au.user.last_sign_in_at)
    }
    const fmt = (d) => d.toLocaleString('pt-BR', { timeZone: 'America/Campo_Grande', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(', ', ' às ')
    const dias = ultimo ? Math.floor((Date.now() - ultimo.getTime()) / 86400000) : null
    const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    const nome = u.nome_completo || u.nome || u.email
    const linha = (rot, val) => `<tr><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;width:45%">${rot}</td><td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:600">${val}</td></tr>`
    const portal = PORTAL_URL // link do e-mail sempre para o portal publicado (nunca localhost)
    const html = `
      <div style="font-family:Arial,Helvetica,sans-serif;background:#f1f5f9;padding:24px">
        <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e2e8f0">
          <div style="background:#1e293b;color:#ffffff;padding:16px 24px;font-size:16px;font-weight:bold">Portal de Gestão — Grupo Caiobá</div>
          <div style="padding:24px;color:#334155;font-size:14px;line-height:1.6">
            <p style="margin:0 0 12px">Olá, <strong>${esc(nome)}</strong>,</p>
            <p style="margin:0 0 16px">Identificamos que você não está utilizando o seu acesso ao Portal de Gestão.</p>
            <table style="width:100%;border-collapse:collapse;font-size:14px;margin:0 0 16px">
              ${linha('Usuário', esc(nome))}
              ${linha('Grupo de acesso', esc(u.grupo?.nome_grupo || '—'))}
              ${linha('Último acesso', ultimo ? esc(fmt(ultimo)) : 'Nenhum acesso registrado')}
              ${linha('Dias sem acessar', dias != null ? `${dias} dia${dias === 1 ? '' : 's'}` : '—')}
            </table>
            <p style="margin:0 0 16px">Por não estar utilizando o acesso, ele <strong>será bloqueado</strong>. Para manter o acesso, entre no portal o quanto antes:</p>
            <p style="margin:0 0 20px"><a href="${portal}" style="display:inline-block;background:#2563eb;color:#ffffff;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:600">Acessar o Portal de Gestão</a></p>
            <p style="margin:0">Se você não precisa mais do acesso, desconsidere esta mensagem.</p>
          </div>
          <div style="padding:12px 24px;background:#f8fafc;color:#94a3b8;font-size:12px">Mensagem automática do Portal de Gestão — Grupo Caiobá. Não responda este e-mail.</div>
        </div>
      </div>`
    // Cópia: só para usuários cadastrados (recebe os ids, o e-mail vem do cadastro)
    const ccIds = Array.isArray(req.body?.cc_ids) ? req.body.cc_ids.filter(id => id && id !== u.id) : []
    let cc = []
    if (ccIds.length) {
      const { data: copias } = await supabaseAdmin.from('usuarios').select('email').in('id', ccIds)
      cc = [...new Set((copias || []).map(c => c.email).filter(Boolean))]
    }
    try {
      await enviarEmail({ to: u.email, cc, subject: 'Aviso: seu acesso ao Portal de Gestão será bloqueado por falta de uso', html })
    } catch (e) {
      return res.status(502).json({ error: 'Não foi possível enviar o e-mail: ' + (e.message || e) })
    }
    const agora = new Date().toISOString()
    await supabaseAdmin.from('usuarios').update({ aviso_bloqueio_em: agora }).eq('id', u.id)
    res.json({ success: true, enviado_em: agora, email: u.email, cc })
  })

  // GET /api/auth/email-status — confirmação do e-mail e data do último login de cada usuário
  app.get('/api/auth/email-status', authMiddleware, requireMenu('usuarios'), async (req, res) => {
    if (!supabaseAdmin) {
      return res.status(503).json({ error: 'SUPABASE_SERVICE_KEY não configurada no backend.' })
    }
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 })
    if (error) return res.status(400).json({ error: error.message })
    res.json((data?.users || []).map(u => ({ email: (u.email || '').toLowerCase(), confirmado: !!u.email_confirmed_at, ultimo_login: u.last_sign_in_at || null })))
  })

  // PUT /api/auth/confirm-email/:id — confirma o e-mail manualmente (usuário que não conseguiu
  // confirmar pelo link), liberando o acesso
  app.put('/api/auth/confirm-email/:id', authMiddleware, requireMenu('usuarios'), async (req, res) => {
    if (!supabaseAdmin) {
      return res.status(503).json({ error: 'SUPABASE_SERVICE_KEY não configurada no backend.' })
    }
    const authId = await resolverAuthId(req.params.id)
    if (!authId) return res.status(400).json({ error: 'Usuário não encontrado no Supabase Auth.' })
    const { error } = await supabaseAdmin.auth.admin.updateUserById(authId, { email_confirm: true })
    if (error) return res.status(400).json({ error: error.message })
    res.json({ success: true })
  })

  // DELETE /api/auth/delete-user/:id — remove usuário do Supabase Auth + tabela usuarios
  app.delete('/api/auth/delete-user/:id', authMiddleware, requireMenu('usuarios'), async (req, res) => {
    if (!supabaseAdmin) {
      return res.status(503).json({ error: 'SUPABASE_SERVICE_KEY não configurada no backend.' })
    }
    const { id } = req.params

    const { error: authErr } = await supabaseAdmin.auth.admin.deleteUser(id)
    if (authErr) return res.status(400).json({ error: authErr.message })

    const { error: dbErr } = await supabaseAdmin.from('usuarios').delete().eq('id', id)
    if (dbErr) return res.status(400).json({ error: dbErr.message })

    res.json({ success: true })
  })

  // ==================== AUTENTICAÇÃO ====================
  
  app.post('/api/login', async (req, res) => {
    try {
      const { email, senha } = req.body
      const usuario = await db.get('SELECT * FROM usuarios WHERE email = ?', [email])
      
      if (!usuario) {
        return res.status(401).json({ error: 'Usuário não encontrado' })
      }
      
      const senhaOk = await bcryptjs.compare(senha, usuario.senha)
      if (!senhaOk) {
        return res.status(401).json({ error: 'Senha incorreta' })
      }
      
      const token = jwt.sign(
        { id: usuario.id, email: usuario.email, grupo_id: usuario.grupo_id },
        JWT_SECRET,
        { expiresIn: '7d' }
      )
      
      res.json({ token, usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, grupo_id: usuario.grupo_id } })
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  // ==================== PORTA ====================
  const PORT = process.env.PORT || 3001
  app.listen(PORT, () => {
    console.log(`✓ Servidor rodando em http://localhost:${PORT}`)
  })

  iniciarSchedulerManifestacao()
  iniciarSchedulerAuditoria()
  iniciarSchedulerProjetosTarefas()
  iniciarSchedulerHondaContasReceber()
  iniciarSchedulerRazao()
  iniciarSchedulerFrota()
  iniciarSchedulerArmazenamento()
  iniciarSchedulerEntradaDocumentos()
  iniciarAtualizacaoInfracoes()
  // Relatório do RH já lido quando a primeira pessoa abrir Indicadores de RH (sem SharePoint configurado, só avisa).
  lerEmpregados().catch(err => console.error('[rh-indicadores] leitura inicial:', err.message))
}

start().catch(console.error)
