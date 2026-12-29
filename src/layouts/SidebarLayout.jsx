import React, { useState, useEffect, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Settings, TableProperties, Users, ShieldCheck, Building2, Layers, FolderTree, Box as BoxIcon, Briefcase, Tag, Wrench, Package, TrendingUp, FileCheck2, ScrollText, CalendarX, Calendar, Target, ShoppingBag, Car, Cog, ClipboardCheck, UserCheck, LogOut, BarChart2, Wallet, ClipboardList, Home, FolderKanban, CircleDot, FileText, Truck, Calculator, BookOpen, GraduationCap, Presentation, KeyRound, Eye, EyeOff, X, AlertTriangle, Bike, Network, PieChart, Share2, Gauge, Ruler, ShieldAlert, Landmark, Hash, ListChecks, ExternalLink, Workflow, Trophy, Percent, Palmtree, PhoneCall, PlugZap, Bell, Warehouse, Archive, Megaphone, ArrowRightLeft, Bot, SlidersHorizontal, ChevronRight, Receipt, TrainFront, DatabaseZap, FolderSync, FolderUp, CloudCog, HeartPulse, BarChart3, LifeBuoy, BookMarked, FileArchive, FileInput } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import TrocarSenhaObrigatoria from '../pages/TrocarSenhaObrigatoria'
import { supabase } from '../services/supabaseClient'
import { MENU_TREE, getLeafKeys } from '../config/menuTree'
import { APP_VERSION } from '../version'
import { resetDashProjetos } from '../pages/projetos/ProjetosDashboard'

// ── Precompute leaf key sets (recursive) ─────────────────────────────────────
const sectionLeaves = {}
function buildSectionLeaves(node) {
  sectionLeaves[node.key] = new Set(getLeafKeys(node))
  if (node.children) node.children.forEach(buildSectionLeaves)
}
MENU_TREE.forEach(buildSectionLeaves)

// ── Map route to section key ──────────────────────────────────────────────────
function getActiveSectionKey(pathname) {
  if (pathname === '/usuarios' || pathname === '/grupos' || pathname === '/permissoes-matriz' || pathname === '/bi/medidas') return '_config'
  if (pathname === '/tipos-processo' || pathname === '/rubricas' || pathname === '/fontes-dados' || pathname === '/bases-calculo' ||
    pathname === '/politica-comissao' || pathname === '/regras-faixas' || pathname === '/regras-pj' || pathname === '/descontos-pj' || pathname === '/documentos-pj' || pathname === '/cargos-remuneracoes' ||
    pathname === '/ferias' || pathname === '/sobreaviso-plantao' ||
    pathname === '/calculo-comissoes' || pathname === '/calculo-comissoes-motos' || pathname === '/calculo-comissoes-grupo' || pathname === '/processamento-comissoes') return '_comissoes-calculo'
  const cadastros = ['/segmentos','/agrup-empresas','/empresas','/areas','/agrup-departamentos',
    '/departamentos','/setores','/box','/agrup-cargos','/cargos','/organograma',
    '/movimento-venda','/natureza-operacoes','/tipos-produtos','/tipos-os',
    '/classificacao-compra','/funcionarios','/feriados','/calendario']
  if (cadastros.includes(pathname)) return '_config'
  if (pathname.startsWith('/metas')) return '_metas'
  if (pathname.startsWith('/garantias-daf')) return '_bi'
  if (pathname.startsWith('/honda')) return '_bi' // Contas a Receber HONDA: BI › Pós-Vendas (desde 30/11/2026)
  if (pathname.startsWith('/governanca/processos')) return '_documentacoes' // Monitores de Processos (antes da regra /governanca)
  if (pathname.startsWith('/bi/rpa-execucoes')) return '_documentacoes' // Controle de Execuções RPA fica em Governança
  if (pathname.startsWith('/governanca/saude-sistema')) return '_documentacoes'
  if (pathname.startsWith('/governanca/monitor-railway')) return '_documentacoes' // antes da regra /governanca (Configurações)
  if (pathname.startsWith('/governanca/monitor-supabase')) return '_documentacoes'
  if (pathname.startsWith('/governanca/monitor-sharepoint')) return '_documentacoes'
  if (pathname.startsWith('/governanca/arquivos-sharepoint')) return '_documentacoes'
  if (pathname.startsWith('/governanca/monitor-cloudflare')) return '_documentacoes'
  if (pathname.startsWith('/auditoria-externa')) return '_contabilidade' // Contabilidade › Gestão (antes da regra /auditoria)
  if (pathname.startsWith('/auditoria') || pathname.startsWith('/garantia') || pathname.startsWith('/honda') || pathname.startsWith('/truckpag') || pathname.startsWith('/bpm')) return '_controle-processos'
  if (pathname.startsWith('/projetos') || pathname.startsWith('/bi/projetos')) return '_gestao-projetos'
  if (pathname.startsWith('/frota') || pathname.startsWith('/armazenamento-veiculos') || pathname.startsWith('/entrada-documentos')) return '_controle-processos'
  if (pathname.startsWith('/calculadoras')) return '_controle-processos'
  if (pathname.startsWith('/bi') || pathname.startsWith('/kpi')) return '_bi'
  if (pathname.startsWith('/documentacoes') || pathname.startsWith('/rpa') || pathname.startsWith('/ecossistema')) return '_documentacoes'
  if (pathname.startsWith('/treinamentos')) return '_treinamentos'
  if (pathname.startsWith('/suporte')) return '_suporte'
  if (pathname.startsWith('/pos-vendas')) return '_bi' // Indicadores de Produtividade e Possibilidades: BI › Pós-Vendas
  if (pathname === '/pecas/configuracao' || pathname === '/pecas-motos/configuracao') return '_config'
  // Gestor de Peças 2.0 fica dentro de Controle de Processos
  if (pathname.startsWith('/pecas')) return '_controle-processos'
  if (pathname.startsWith('/gestao')) return '_contabilidade' // Contabilidade › Gestão › Orçamentos (01/12/2026)
  if (pathname.startsWith('/controladoria')) return '_contabilidade' // Estrutura Contábil (menu Contabilidade, 01/12/2026)
  if (pathname.startsWith('/governanca') || pathname.startsWith('/integracoes')) return '_config'
  return null
}

// ── Tooltip via portal (bypasses overflow:hidden) ─────────────────────────────
// Position computed synchronously from the anchor's current bounding rect.
function SidebarTooltip({ label, anchorRef }) {
  if (!anchorRef?.current) return null
  const rect = anchorRef.current.getBoundingClientRect()
  return createPortal(
    <div
      className="fixed pointer-events-none z-[200] bg-slate-900 text-white text-xs font-medium px-2.5 py-1.5 rounded-md shadow-lg border border-slate-700 whitespace-nowrap"
      style={{ left: rect.right + 10, top: rect.top + rect.height / 2, transform: 'translateY(-50%)' }}
    >
      {label}
    </div>,
    document.body
  )
}

// ── Icon button with hover tooltip ───────────────────────────────────────────
function SidebarIconBtn({ icon: Icon, label, onClick, isActive, className }) {
  const [hovered, setHovered] = useState(false)
  const ref = useRef(null)

  return (
    <div
      ref={ref}
      className="w-full flex justify-center"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        onClick={onClick}
        className={`w-10 h-10 flex items-center justify-center rounded-lg transition-colors ${
          isActive
            ? 'bg-blue-600 text-white shadow-md'
            : 'text-blue-400 hover:text-white hover:bg-blue-800/60'
        } ${className || ''}`}
      >
        <Icon className="h-5 w-5" />
      </button>
      {hovered && <SidebarTooltip label={label} anchorRef={ref} />}
    </div>
  )
}

// ── Direct-nav icon (no flyout) with tooltip ─────────────────────────────────
function SidebarNavIconBtn({ to, icon: Icon, label }) {
  const [hovered, setHovered] = useState(false)
  const ref = useRef(null)

  return (
    <div
      ref={ref}
      className="w-full flex justify-center"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <NavLink
        to={to}
        end
        className={({ isActive }) =>
          `w-10 h-10 flex items-center justify-center rounded-lg transition-colors ${
            isActive ? 'bg-blue-600 text-white shadow-md' : 'text-blue-400 hover:text-white hover:bg-blue-800/60'
          }`
        }
      >
        <Icon className="h-5 w-5" />
      </NavLink>
      {hovered && <SidebarTooltip label={label} anchorRef={ref} />}
    </div>
  )
}

// ── User avatar with dropdown ─────────────────────────────────────────────────
function UserAvatarBtn({ email, nome, senhaVencida, onAlterarSenha }) {
  const inicial = (nome?.trim().charAt(0) || email.charAt(0))
  const [open, setOpen] = useState(false)
  const [hovered, setHovered] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  return (
    <div ref={ref} className="w-full flex justify-center relative">
      <button
        onClick={() => setOpen(o => !o)}
        onMouseEnter={() => !open && setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        className="relative w-10 h-10 flex items-center justify-center rounded-full bg-blue-800/40 hover:bg-blue-700/60 transition-colors cursor-pointer"
      >
        <span className="text-[11px] font-bold text-blue-300 uppercase">{inicial}</span>
        {senhaVencida && (
          <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-red-500 border-2 border-blue-950" />
        )}
      </button>
      {!open && hovered && <SidebarTooltip label={email} anchorRef={ref} />}
      {open && createPortal(
        <div
          onMouseDown={e => e.stopPropagation()}
          className="fixed z-[300] bg-white border border-slate-200 rounded-lg shadow-xl py-1 w-52"
          style={(() => {
            const r = ref.current?.getBoundingClientRect()
            return r ? { left: r.right + 8, bottom: window.innerHeight - r.bottom - 4 } : {}
          })()}
        >
          <div className="px-3 py-2 border-b border-slate-100">
            <p className="text-xs font-semibold text-slate-800 truncate">{email}</p>
            {senhaVencida && (
              <p className="text-[10px] text-red-600 font-medium mt-0.5 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3" /> Senha expirada
              </p>
            )}
          </div>
          <button
            onClick={() => { setOpen(false); onAlterarSenha() }}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <KeyRound className="h-3.5 w-3.5 text-slate-400" />
            Alterar minha senha
          </button>
        </div>,
        document.body
      )}
    </div>
  )
}

// ── Flyout: group label ───────────────────────────────────────────────────────
function FlyGroup({ label }) {
  return (
    <p className="text-[10px] font-bold text-blue-400 uppercase tracking-wide px-3 pt-3 pb-1 select-none">
      {label}
    </p>
  )
}

// ── Flyout: nav item ──────────────────────────────────────────────────────────
function FlyItem({ to, icon: Icon, children, badge, onClose }) {
  return (
    <NavLink
      to={to}
      end
      onClick={onClose}
      className={({ isActive }) =>
        `flex items-center gap-2 px-3 py-1.5 rounded-md text-xs transition-colors ${
          isActive ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white hover:bg-blue-700/60'
        }`
      }
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-blue-400" />}
      <span className="flex-1 truncate">{children}</span>
      {badge > 0 && (
        <span className="bg-amber-400 text-blue-950 text-[10px] font-bold px-1 rounded-full min-w-[18px] text-center leading-5">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </NavLink>
  )
}

// ── Flyout: link externo (abre em nova aba, sem passar pelo react-router) ────
// ── Flyout: item que abre um submenu (ex.: Gestor de Peças dentro de Controle de Processos) ──
function FlyDrill({ icon: Icon, children, onClick }) {
  return (
    <button type="button" onClick={onClick}
      className="w-full flex items-center gap-2 px-3 py-1.5 rounded-md text-xs text-slate-300 hover:text-white hover:bg-blue-700/60 transition-colors">
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-blue-400" />}
      <span className="flex-1 truncate text-left">{children}</span>
      <ChevronRight className="h-3.5 w-3.5 text-blue-400" />
    </button>
  )
}

function FlyItemExternal({ href, icon: Icon, children, onClose }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClose}
      className="flex items-center gap-2 px-3 py-1.5 rounded-md text-xs transition-colors text-slate-300 hover:text-white hover:bg-blue-700/60"
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-blue-400" />}
      <span className="flex-1 truncate">{children}</span>
      <ExternalLink className="h-3 w-3 shrink-0 text-slate-500" />
    </a>
  )
}

// ── Main layout ───────────────────────────────────────────────────────────────
export default function SidebarLayout() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, userNome, logout, hasPermission, permissionsLoading, impersonando, encerrarVisualizacao, trocarSenha, marcarSenhaTrocada } = useAuth()

  const [activeSection, setActiveSection] = useState(null)
  const [pendingMetas, setPendingMetas] = useState(0)
  const sidebarRef = useRef(null)

  // ─ Alterar senha própria ──────────────────────────────────────────────────
  const [modalSenha, setModalSenha] = useState(false)
  const [formSenha, setFormSenha] = useState({ nova: '', confirmar: '' })
  const [showNova, setShowNova] = useState(false)
  const [showConfirmar, setShowConfirmar] = useState(false)
  const [savingSenha, setSavingSenha] = useState(false)
  const [erroSenha, setErroSenha] = useState(null)
  const [senhaVencida, setSenhaVencida] = useState(false)

  useEffect(() => {
    if (!user?.id) return
    supabase.from('usuarios').select('senha_atualizada_em, criado_em').eq('id', user.id).single()
      .then(({ data }) => {
        if (!data) return
        const ref = data.senha_atualizada_em || data.criado_em
        if (!ref) return
        const dias = Math.floor((Date.now() - new Date(ref).getTime()) / (1000 * 60 * 60 * 24))
        setSenhaVencida(dias > 30)
      })
  }, [user?.id])

  const abrirModalSenha = () => {
    setFormSenha({ nova: '', confirmar: '' })
    setErroSenha(null)
    setShowNova(false)
    setShowConfirmar(false)
    setModalSenha(true)
  }

  const handleSalvarSenha = async (e) => {
    e.preventDefault()
    if (formSenha.nova.length < 6) return setErroSenha('A senha deve ter no mínimo 6 caracteres.')
    if (formSenha.nova !== formSenha.confirmar) return setErroSenha('As senhas não coincidem.')
    setSavingSenha(true)
    setErroSenha(null)
    try {
      const { error } = await supabase.auth.updateUser({ password: formSenha.nova })
      if (error) throw error
      await supabase.from('usuarios').update({ senha_atualizada_em: new Date().toISOString() }).eq('id', user.id)
      setSenhaVencida(false)
      setModalSenha(false)
    } catch (err) {
      const msg = err.message || ''
      if (msg.toLowerCase().includes('different from the old password'))
        setErroSenha('A nova senha deve ser diferente da senha atual.')
      else if (msg.toLowerCase().includes('password should be at least'))
        setErroSenha('A senha deve ter no mínimo 6 caracteres.')
      else
        setErroSenha('Erro ao alterar senha. Tente novamente.')
    } finally {
      setSavingSenha(false)
    }
  }

  const currentSection = useMemo(() => getActiveSectionKey(location.pathname), [location.pathname])

  const canView = (path) => hasPermission(path)
  const canViewSection = (key) => {
    const leaves = sectionLeaves[key]
    if (!leaves) return false
    return [...leaves].some(k => hasPermission(k))
  }

  useEffect(() => { setActiveSection(null) }, [location.pathname])

  useEffect(() => {
    const handler = (e) => {
      if (sidebarRef.current && !sidebarRef.current.contains(e.target)) {
        setActiveSection(null)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') setActiveSection(null) }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [])

  useEffect(() => {
    const fetchPending = async () => {
      try {
        const [{ data: pecas }, { data: mecanico }, { data: funilaria }, { data: terceiros }] = await Promise.all([
          supabase.rpc('get_pending_metas_pecas'),
          supabase.from('fato_rascunho_metas_servicos_mecanico').select('id,meta_faturamento,meta_aprovada').gt('meta_faturamento', 0),
          supabase.from('fato_rascunho_metas_funilaria_pintura').select('id,meta_faturamento,meta_aprovada').gt('meta_faturamento', 0),
          supabase.from('fato_rascunho_metas_terceiros').select('id,meta_faturamento,meta_aprovada').gt('meta_faturamento', 0),
        ])
        const pending = (rows) => (rows || []).filter(r => {
          const cur = Number(r.meta_faturamento) || 0
          if (cur === 0) return false
          if (r.meta_aprovada === null || r.meta_aprovada === undefined) return true
          return Math.abs(cur - Number(r.meta_aprovada)) > 0.001
        }).length
        setPendingMetas((pecas?.length || 0) + pending(mecanico) + pending(funilaria) + pending(terceiros))
      } catch { /* non-fatal */ }
    }
    fetchPending()
  }, [location.pathname])

  const handleLogout = async () => {
    resetDashProjetos()
    await logout()
    navigate('/login')
  }

  const toggleSection = (key) => setActiveSection(prev => prev === key ? null : key)
  const closeFlyout = () => setActiveSection(null)

  // ── Flyout content ────────────────────────────────────────────────────────
  // Flyout do Gestor de Peças 2.0 — mesmo conteúdo para Trucks (m = 'pecas') e Motos (m = 'pecas-motos')
  const flyoutGestorPecas = (m, titulo) => (
          <>
            <button type="button" onClick={() => setActiveSection('_controle-processos')}
              className="mx-3 mt-2 text-[11px] text-blue-300 hover:text-white">← Controle de Processos</button>
            <FlyGroup label={titulo} />
            {canView(`${m}/central-alertas`) && <FlyItem to={`/${m}/central-alertas`} icon={Bell} onClose={closeFlyout}>Central de Alertas</FlyItem>}
            {canView(`${m}/assistente-ia`) && <FlyItem to={`/${m}/assistente-ia`} icon={Bot} onClose={closeFlyout}>Assistente IA</FlyItem>}
            {(canView(`${m}/estoque`) || canView(`${m}/classificacao`) || canView(`${m}/demanda`)) && <><div className="mx-3 my-2 border-t border-blue-800/50" /><FlyGroup label="Análise" /></>}
            {canView(`${m}/estoque`) && <FlyItem to={`/${m}/estoque`} icon={Warehouse} onClose={closeFlyout}>Posição de Estoque</FlyItem>}
            {canView(`${m}/classificacao`) && <FlyItem to={`/${m}/classificacao`} icon={Layers} onClose={closeFlyout}>Classificação e Curvas</FlyItem>}
            {canView(`${m}/demanda`) && <FlyItem to={`/${m}/demanda`} icon={TrendingUp} onClose={closeFlyout}>Demanda e Tendências</FlyItem>}
            {canView(`${m}/cobertura-ruptura`) && <FlyItem to={`/${m}/cobertura-ruptura`} icon={Gauge} onClose={closeFlyout}>Cobertura e Ruptura</FlyItem>}
            {canView(`${m}/produto`) && <FlyItem to={`/${m}/produto`} icon={Package} onClose={closeFlyout}>Evolução do Produto</FlyItem>}
            {(canView(`${m}/reposicao`) || canView(`${m}/pedidos-pendentes`) || canView(`${m}/transferencias`) || canView(`${m}/fornecedores`)) && <><div className="mx-3 my-2 border-t border-blue-800/50" /><FlyGroup label="Compras e Reposição" /></>}
            {canView(`${m}/reposicao`) && <FlyItem to={`/${m}/reposicao`} icon={ShoppingBag} onClose={closeFlyout}>Reposição e Sugestão de Compra</FlyItem>}
            {canView(`${m}/pedidos-pendentes`) && <FlyItem to={`/${m}/pedidos-pendentes`} icon={ClipboardList} onClose={closeFlyout}>Itens em Pedido Pendente</FlyItem>}
            {canView(`${m}/transferencias`) && <FlyItem to={`/${m}/transferencias`} icon={ArrowRightLeft} onClose={closeFlyout}>Realocação entre Lojas</FlyItem>}
            {canView(`${m}/fornecedores`) && <FlyItem to={`/${m}/fornecedores`} icon={Truck} onClose={closeFlyout}>Desempenho de Fornecedores</FlyItem>}
            {(canView(`${m}/excesso-obsoletos`) || canView(`${m}/promocoes`) || canView(`${m}/anomalias`)) && <><div className="mx-3 my-2 border-t border-blue-800/50" /><FlyGroup label="Saúde do Estoque" /></>}
            {canView(`${m}/excesso-obsoletos`) && <FlyItem to={`/${m}/excesso-obsoletos`} icon={Archive} onClose={closeFlyout}>Excesso e Obsoletos</FlyItem>}
            {canView(`${m}/promocoes`) && <FlyItem to={`/${m}/promocoes`} icon={Megaphone} onClose={closeFlyout}>Oportunidades de Promoção</FlyItem>}
            {canView(`${m}/anomalias`) && <FlyItem to={`/${m}/anomalias`} icon={ShieldAlert} onClose={closeFlyout}>Anomalias de Compra, Preço e Custo</FlyItem>}
            {canView(`${m}/parametros`) && <><div className="mx-3 my-2 border-t border-blue-800/50" /><FlyItem to={`/${m}/parametros`} icon={SlidersHorizontal} onClose={closeFlyout}>Parâmetros</FlyItem></>}
          </>
  )

  const renderFlyoutContent = () => {
    switch (activeSection) {

      case '_config':
        return (
          <>
            {(canView('usuarios') || canView('grupos') || canView('permissoes-matriz')) && <FlyGroup label="Cadastros" />}
            {canView('usuarios') && <FlyItem to="/usuarios" icon={Users} onClose={closeFlyout}>Usuários</FlyItem>}
            {canView('grupos') && <FlyItem to="/grupos" icon={ShieldCheck} onClose={closeFlyout}>Grupos de Acessos</FlyItem>}
            {canView('permissoes-matriz') && <FlyItem to="/permissoes-matriz" icon={KeyRound} onClose={closeFlyout}>Matriz de Permissões</FlyItem>}
            {canViewSection('_gestao-tempo') && (
              <>
                <div className="mx-3 my-2 border-t border-blue-800/50" />
                <FlyGroup label="Gestão de Tempo" />
                {canView('feriados') && <FlyItem to="/feriados" icon={CalendarX} onClose={closeFlyout}>Feriados</FlyItem>}
                {canView('calendario') && <FlyItem to="/calendario" icon={Calendar} onClose={closeFlyout}>Calendário</FlyItem>}
              </>
            )}
            {canViewSection('_cadastros.gerais') && (
              <>
                <div className="mx-3 my-2 border-t border-blue-800/50" />
                <FlyGroup label="Tabelas da Organização" />
                {canView('segmentos') && <FlyItem to="/segmentos" icon={Building2} onClose={closeFlyout}>Segmentos</FlyItem>}
                {canView('agrup-empresas') && <FlyItem to="/agrup-empresas" icon={Building2} onClose={closeFlyout}>Agrupamento Empresas</FlyItem>}
                {canView('empresas') && <FlyItem to="/empresas" icon={Building2} onClose={closeFlyout}>Empresas</FlyItem>}
                {canView('areas') && <FlyItem to="/areas" icon={Tag} onClose={closeFlyout}>Áreas</FlyItem>}
                {canView('agrup-departamentos') && <FlyItem to="/agrup-departamentos" icon={Layers} onClose={closeFlyout}>Agrupamento Depto.</FlyItem>}
                {canView('departamentos') && <FlyItem to="/departamentos" icon={Layers} onClose={closeFlyout}>Departamentos</FlyItem>}
                {canView('setores') && <FlyItem to="/setores" icon={FolderTree} onClose={closeFlyout}>Setor de Serviços</FlyItem>}
                {canView('box') && <FlyItem to="/box" icon={BoxIcon} onClose={closeFlyout}>Box</FlyItem>}
                {canView('agrup-cargos') && <FlyItem to="/agrup-cargos" icon={Briefcase} onClose={closeFlyout}>Agrupamento de Cargos</FlyItem>}
                {canView('cargos') && <FlyItem to="/cargos" icon={Briefcase} onClose={closeFlyout}>Cargos</FlyItem>}
                {canView('organograma') && <FlyItem to="/organograma" icon={Network} onClose={closeFlyout}>Organograma</FlyItem>}
                {canView('funcionarios') && <FlyItem to="/funcionarios" icon={Users} onClose={closeFlyout}>Funcionários</FlyItem>}
              </>
            )}
            {canViewSection('_cadastros.sistemas') && (
              <>
                <div className="mx-3 my-2 border-t border-blue-800/50" />
                <FlyGroup label="Tabelas Gerais" />
                {canView('projetos/sistemas') && <FlyItem to="/projetos/sistemas" icon={BoxIcon} onClose={closeFlyout}>Sistemas</FlyItem>}
              </>
            )}
            {canViewSection('_cadastros.vendas') && (
              <>
                <div className="mx-3 my-2 border-t border-blue-800/50" />
                <FlyGroup label="Tabelas de Vendas" />
                {canView('movimento-venda') && <FlyItem to="/movimento-venda" icon={TrendingUp} onClose={closeFlyout}>Movimento de Venda</FlyItem>}
                {canView('natureza-operacoes') && <FlyItem to="/natureza-operacoes" icon={FileCheck2} onClose={closeFlyout}>Natureza de Operações</FlyItem>}
                {canView('tipos-produtos') && <FlyItem to="/tipos-produtos" icon={Package} onClose={closeFlyout}>Tipos de Produtos</FlyItem>}
                {canView('tipos-os') && <FlyItem to="/tipos-os" icon={Wrench} onClose={closeFlyout}>Tipos de O.S.</FlyItem>}
                {canView('classificacao-compra') && <FlyItem to="/classificacao-compra" icon={ShoppingBag} onClose={closeFlyout}>Classificação de Compra</FlyItem>}
              </>
            )}
            {canViewSection('_cadastros.compras') && (
              <>
                <div className="mx-3 my-2 border-t border-blue-800/50" />
                <FlyGroup label="Tabelas de Compras" />
                {canView('fornecedores') && <FlyItem to="/fornecedores" icon={Truck} onClose={closeFlyout}>Fornecedores</FlyItem>}
              </>
            )}
            {canViewSection('_cadastros.garantias') && (
              <>
                <div className="mx-3 my-2 border-t border-blue-800/50" />
                <FlyGroup label="Tabelas de Garantia" />
                {canView('garantia/modelos-nota-debito') && <FlyItem to="/garantia/modelos-nota-debito" icon={FileText} onClose={closeFlyout}>Modelos de Nota de Débito</FlyItem>}
              </>
            )}
            {canViewSection('_governanca') && (
              <>
                <div className="mx-3 my-2 border-t border-blue-800/50" />
                <FlyGroup label="Governança" />
                {canView('governanca/grupo-acessos') && <FlyItem to="/governanca/grupo-acessos" icon={Landmark} onClose={closeFlyout}>Grupo de Acessos</FlyItem>}
                {canView('governanca/perfis-acesso') && <FlyItem to="/governanca/perfis-acesso" icon={ShieldCheck} onClose={closeFlyout}>Perfis de Acesso</FlyItem>}
              </>
            )}
            {canViewSection('_config.departamentos') && (
              <>
                <div className="mx-3 my-2 border-t border-blue-800/50" />
                <FlyGroup label="Departamentos" />
                {/* Estrutura Contábil (ex-Controladoria) foi para o menu Contabilidade (01/12/2026). */}
                {canView('pecas/configuracao') && <FlyItem to="/pecas/configuracao" icon={Truck} onClose={closeFlyout}>Peças Trucks — Classificação</FlyItem>}
                {canView('pecas-motos/configuracao') && <FlyItem to="/pecas-motos/configuracao" icon={Bike} onClose={closeFlyout}>Peças Motos — Classificação</FlyItem>}
              </>
            )}
            {canViewSection('_config.integracoes') && (
              <>
                <div className="mx-3 my-2 border-t border-blue-800/50" />
                <FlyGroup label="Integrações" />
                {canView('integracoes/controladoria') && <FlyItem to="/integracoes/controladoria" icon={PlugZap} onClose={closeFlyout}>Controladoria</FlyItem>}
              </>
            )}
            {canViewSection('_config.fontes-dados') && (
              <>
                <div className="mx-3 my-2 border-t border-blue-800/50" />
                <FlyGroup label="Fontes de Dados" />
                {canView('bi/medidas') && <FlyItem to="/bi/medidas" icon={Ruler} onClose={closeFlyout}>Medidas BI</FlyItem>}
              </>
            )}
          </>
        )

      case '_contabilidade':
        return (
          <>
            {canViewSection('_contabilidade.configuracoes') && (
              <>
                <FlyGroup label="Configurações" />
                {/* Abre na 1ª aba liberada (DRE / Plano de Contas / Centro de Resultado). Aba Orçamento retirada em 01/12/2026. */}
                {canViewSection('_contabilidade.configuracoes.plano-contas') && (
                  <FlyItem
                    to={'/' + (['controladoria/dre', 'controladoria/plano-contas', 'controladoria/centro-resultado'].find(canView))}
                    icon={ListChecks}
                    onClose={closeFlyout}
                  >
                    Estrutura Contábil
                  </FlyItem>
                )}
              </>
            )}
            {canViewSection('_contabilidade.gestao') && (
              <>
                <FlyGroup label="Gestão" />
                {/* Auditoria Externa veio de Gestão de Projetos em 10/12/2026 */}
                {(canView('auditoria-externa/ciclos') || canView('auditoria-externa/dashboard') || canView('auditoria-externa/divergencias') || canView('auditoria-externa/plano-acao') || canView('auditoria-externa/tipos-acao')) && (
                  <FlyItem to="/auditoria-externa/dashboard" icon={ShieldAlert} onClose={closeFlyout}>Auditoria Externa</FlyItem>
                )}
                {/* DRE com abas (Resumo, DRE Gerencial, Orçamento, Análise de Resultado, Planejamento) — Planejamento é aba desde 03/12/2026 */}
                {/* 16/12/2026: uma permissão por aba; a página abre na primeira aba liberada */}
                {['resumo', 'dre', 'orcada', 'analise'].some(a => canView('gestao/dre-gerencial/' + a)) || canView('gestao/orcamentos') ? (
                  <FlyItem to="/gestao/dre-gerencial" icon={BarChart3} onClose={closeFlyout}>DRE 2.0</FlyItem>
                ) : null}
              </>
            )}
          </>
        )

      case '_comissoes-calculo':
        return (
          <>
            {canViewSection('_comissoes') && (
              <>
                <FlyGroup label="Regras de Comissões" />
                {canView('tipos-processo') && <FlyItem to="/tipos-processo" icon={ListChecks} onClose={closeFlyout}>Tipo de Processo</FlyItem>}
                {canView('rubricas') && <FlyItem to="/rubricas" icon={Hash} onClose={closeFlyout}>Rubrica</FlyItem>}
                {(canView('fontes-calculo') || canView('fontes-microwork')) && <FlyItem to="/fontes-dados" icon={TableProperties} onClose={closeFlyout}>Fonte de Dados</FlyItem>}
                {canView('bases-calculo') && <FlyItem to="/bases-calculo" icon={Calculator} onClose={closeFlyout}>Base de Cálculo</FlyItem>}
                {canView('politica-comissao') && <FlyItem to="/politica-comissao" icon={ScrollText} onClose={closeFlyout}>Política de Comissões</FlyItem>}
                {canView('regras-faixas') && <FlyItem to="/regras-faixas" icon={Percent} onClose={closeFlyout}>Regras</FlyItem>}
                {canView('regras-pj') && <FlyItem to="/regras-pj" icon={Percent} onClose={closeFlyout}>Regras PJ</FlyItem>}
                {canView('descontos-pj') && <FlyItem to="/descontos-pj" icon={Percent} onClose={closeFlyout}>Descontos PJ</FlyItem>}
                {canView('documentos-pj') && <FlyItem to="/documentos-pj" icon={FileCheck2} onClose={closeFlyout}>Documentos PJ</FlyItem>}
                {canView('cargos-remuneracoes') && <FlyItem to="/cargos-remuneracoes" icon={Briefcase} onClose={closeFlyout}>Cargos e Remunerações</FlyItem>}
              </>
            )}
            {(canView('ferias') || canView('calculo-comissoes') || canView('calculo-comissoes-motos') || canView('calculo-comissoes-grupo') || canView('processamento-comissoes') || canView('sobreaviso-plantao')) && (
              <>
                <div className="mx-3 my-2 border-t border-blue-800/50" />
                <FlyGroup label="Comissões Pós-Vendas" />
                {canView('ferias') && <FlyItem to="/ferias" icon={Palmtree} onClose={closeFlyout}>Férias</FlyItem>}
                {canView('sobreaviso-plantao') && <FlyItem to="/sobreaviso-plantao" icon={PhoneCall} onClose={closeFlyout}>Sobreaviso/Plantão</FlyItem>}
                {canView('calculo-comissoes') && <FlyItem to="/calculo-comissoes" icon={Wallet} onClose={closeFlyout}>Comissões - DAF</FlyItem>}
                {canView('calculo-comissoes-motos') && <FlyItem to="/calculo-comissoes-motos" icon={Wallet} onClose={closeFlyout}>Comissões - HONDA</FlyItem>}
                {canView('calculo-comissoes-grupo') && <FlyItem to="/calculo-comissoes-grupo" icon={Wallet} onClose={closeFlyout}>Prestadores de Serviços</FlyItem>}
                {canView('processamento-comissoes') && <FlyItem to="/processamento-comissoes" icon={ClipboardCheck} onClose={closeFlyout}>Processamento de Comissões</FlyItem>}
              </>
            )}
          </>
        )

      case '_metas':
        return (
          <>
            {canViewSection('_metas.operacionais') && (
              <>
                <FlyGroup label="Operacionais" />
                {canViewSection('_metas.vendas') && <FlyItem to="/metas/vendas" icon={Car} onClose={closeFlyout}>Vendas</FlyItem>}
                {canViewSection('_metas.posvendas') && <FlyItem to="/metas/pos-vendas/servicos_pecas" icon={Cog} onClose={closeFlyout}>Pós-Vendas</FlyItem>}
                {canView('metas/gestao-aprovacao') && (
                  <FlyItem to="/metas/gestao-aprovacao" icon={ClipboardCheck} badge={pendingMetas} onClose={closeFlyout}>
                    Total Grupo
                  </FlyItem>
                )}
              </>
            )}
          </>
        )

      case '_controle-processos':
        return (
          <>
            {(canView('bpm/nfe-cancelamento-devolucao') || canView('truckpag/titulos') || canView('truckpag/conciliacao') || canView('armazenamento-veiculos') || canView('entrada-documentos') || canView('garantia/extrato-pagamento-daf') || canViewSection('_pecas') || canViewSection('_pecas-motos') || canView('calculadoras/venda-servico')) && (
              <FlyGroup label="Controle de Processos" />
            )}
            {canView('bpm/nfe-cancelamento-devolucao') && <FlyItem to="/bpm/nfe-cancelamento-devolucao" icon={Workflow} onClose={closeFlyout}>Cancelamento/Devolução NF-e</FlyItem>}
      {(canView('truckpag/titulos') || canView('truckpag/conciliacao')) && (
        <FlyItem to={canView('truckpag/conciliacao') ? "/truckpag/conciliacao" : "/truckpag/titulos"} icon={Truck} onClose={closeFlyout}>TruckPag a Receber</FlyItem>
      )}
            {canView('armazenamento-veiculos') && <FlyItem to="/armazenamento-veiculos" icon={Warehouse} onClose={closeFlyout}>Controle de Armazenamento de Veículos Novos</FlyItem>}
            {canView('entrada-documentos') && <FlyItem to="/entrada-documentos" icon={FileInput} onClose={closeFlyout}>Lançamento de Entrada de Documentos</FlyItem>}
            {canView('garantia/extrato-pagamento-daf') && <FlyItem to="/garantia/extrato-pagamento-daf" icon={Receipt} onClose={closeFlyout}>Extrato de Pagamento DAF</FlyItem>}
            {/* Agrupamento Administrativo (21/12/2026) */}
            {canView('frota') && <FlyGroup label="Administrativo" />}
            {canView('frota') && <FlyItem to="/frota" icon={Car} onClose={closeFlyout}>Controle de Frota</FlyItem>}
            {(canViewSection('_pecas') || canViewSection('_pecas-motos')) && <FlyGroup label="Gestor de Peças 2.0" />}
            {canViewSection('_pecas') && <FlyDrill icon={Package} onClick={() => setActiveSection('_pecas')}>Peças — Trucks</FlyDrill>}
            {canViewSection('_pecas-motos') && <FlyDrill icon={Bike} onClick={() => setActiveSection('_pecas-motos')}>Peças — Motos</FlyDrill>}
            {canView('calculadoras/venda-servico') && <FlyGroup label="Calculadoras" />}
            {canView('calculadoras/venda-servico') && <FlyItem to="/calculadoras/venda-servico" icon={Calculator} onClose={closeFlyout}>Venda de Serviço Terceiro</FlyItem>}
          </>
        )

      case '_gestao-projetos':
        return (
          <>
            <FlyGroup label="Gestão de Projetos" />
            {canView('projetos') && <FlyItem to="/projetos" icon={FolderKanban} onClose={closeFlyout}>Projetos</FlyItem>}
            {/* Custos de Projetos é aba de Projetos; o BI (/bi/projetos) abre pelo botão Dashboard | Controle das abas.
                Quem só tem o BI (sem Projetos) entra por aqui direto no Dashboard. */}
            {!canView('projetos') && canView('bi/projetos') && <FlyItem to="/bi/projetos" icon={PieChart} onClose={closeFlyout}>Projetos</FlyItem>}

            {/* Cadastros (Responsáveis, Fases, Status, Templates) ficam no botão engrenagem da tela Projetos (16/11/2026) */}
          </>
        )

      case '_bi':
        return (
          <>
            {canViewSection('_bi.gestao') && (
              <>
                <FlyGroup label="Gestão Estratégica" />
                {canViewSection('_bi.kpis') && <FlyItem to="/kpi/matriz" icon={BarChart2} onClose={closeFlyout}>Matriz de KPIs - DAF</FlyItem>}
                {canView('kpi/matriz-honda') && <FlyItem to="/kpi/matriz-honda" icon={BarChart2} onClose={closeFlyout}>Matriz de KPIs - Honda</FlyItem>}
                {/* Campanha Pós-Venda logo abaixo da Matriz de KPIs (usa os blocos da Matriz). */}
                {['bi/campanha/regras', 'bi/campanha/apuracao', 'bi/campanha/resultado', 'bi/campanha/pagamento'].some(canView) && <FlyItem to="/bi/campanha" icon={Trophy} onClose={closeFlyout}>Campanhas de Pós-Vendas</FlyItem>}
                {/* Indicadores de RH (Turnover) — veio do agrupamento Geral (retirado em 23/12/2026). */}
                {canView('bi/indicadores-rh') && <FlyItem to="/bi/indicadores-rh" icon={Users} onClose={closeFlyout}>Indicadores de RH</FlyItem>}
                {/* Sintonia Geral de Pós-Vendas (27/12/2026) — réplica do Power BI, compara as casas do grupo. */}
                {canView('bi/sintonia-geral') && <FlyItem to="/bi/sintonia-geral" icon={Trophy} onClose={closeFlyout}>Sintonia Geral de Pós-Vendas</FlyItem>}
                <div className="mx-3 my-2 border-t border-blue-800/50" />
              </>
            )}
            <FlyGroup label="Pós-Vendas" />
            {/* Em ordem alfabética (13/11/2026). Indicadores de Produtividade e Possibilidades vieram do antigo
                menu Pós-Vendas — endereços /pos-vendas/... mantidos. */}
            {canView('bi/agendamento-servicos') && <FlyItem to="/bi/agendamento-servicos" icon={Calendar} onClose={closeFlyout}>Agendamento de Serviços</FlyItem>}
            {/* Auditoria O.S. Aberta (Dashboard | Controle) fica só aqui, desde nov/2026 */}
            {(canView('auditoria-os-aberto/dashboard') || canView('auditoria-os-aberto')) && <FlyItem to="/bi/auditoria-os-aberto" icon={ClipboardList} onClose={closeFlyout}>Auditoria O.S. Aberta</FlyItem>}
            {/* Contas a Receber HONDA veio de Controle de Processos (30/11/2026) — mesma key e endereço */}
            {canView('honda/contas-a-receber') && <FlyItem to="/honda/contas-a-receber" icon={Bike} onClose={closeFlyout}>Contas a Receber HONDA</FlyItem>}
            {/* Garantias DAF (Dashboard | Controle) fica só aqui, desde nov/2026 */}
            {(canView('bi/garantias-daf') || canView('garantias-daf-andamento') || canView('garantias-daf') || canView('garantias-daf-historicodeos') || canView('garantias-daf-titulos')) && <FlyItem to="/bi/garantias-daf" icon={ShieldCheck} onClose={closeFlyout}>Garantias DAF</FlyItem>}
            {canView('pos-vendas/produtividade') && <FlyItem to="/pos-vendas/produtividade" icon={Gauge} onClose={closeFlyout}>Indicadores de Produtividade</FlyItem>}
            {canView('bi/planos-manutencao') && <FlyItem to="/bi/planos-manutencao" icon={Wrench} onClose={closeFlyout}>Planos de Manutenção</FlyItem>}
            {canView('bi/possibilidades') && <FlyItem to="/pos-vendas/possibilidades" icon={Gauge} onClose={closeFlyout}>Possibilidades - Sintonia do Dia</FlyItem>}
          </>
        )

      case '_documentacoes':
        return (
          <>
            <FlyGroup label="Governança" />
            {/* Saúde do Sistema primeiro (pedido do usuário 21/11/2026) */}
            {canView('governanca/saude-sistema') && <FlyItem to="/governanca/saude-sistema" icon={HeartPulse} onClose={closeFlyout}>Saúde do Sistema</FlyItem>}
            {/* Monitores de Processos (Robert Automation com Dashboard | Controle; Power BI e Fabric só Controle) */}
            {(canView('bi/rpa-execucoes') || canView('rpa/agendamentos')) && <FlyItem to="/governanca/processos/rpa" icon={Bot} onClose={closeFlyout}>Monitor Robert Automation</FlyItem>}
            {canView('rpa/agendamentos') && <FlyItem to="/governanca/processos/power-bi" icon={BarChart3} onClose={closeFlyout}>Monitor Power BI</FlyItem>}
            {canView('rpa/agendamentos') && <FlyItem to="/governanca/processos/fabric" icon={Layers} onClose={closeFlyout}>Monitor Microsoft Fabric</FlyItem>}
            {canView('governanca/monitor-railway') && <FlyItem to="/governanca/monitor-railway" icon={TrainFront} onClose={closeFlyout}>Monitor Railway</FlyItem>}
            {canView('governanca/monitor-supabase') && <FlyItem to="/governanca/monitor-supabase" icon={DatabaseZap} onClose={closeFlyout}>Monitor Supabase</FlyItem>}
            {canView('governanca/monitor-sharepoint') && <FlyItem to="/governanca/monitor-sharepoint" icon={FolderSync} onClose={closeFlyout}>Monitor SharePoint</FlyItem>}
            {canView('governanca/monitor-cloudflare') && <FlyItem to="/governanca/monitor-cloudflare" icon={CloudCog} onClose={closeFlyout}>Monitor Cloudflare</FlyItem>}
            {canView('documentacoes') && <FlyItem to="/documentacoes" icon={BookOpen} onClose={closeFlyout}>Documentações</FlyItem>}
            {canView('ecossistema') && <FlyItem to="/ecossistema" icon={Share2} onClose={closeFlyout}>Ecossistema</FlyItem>}
            {canView('governanca/arquivos-sharepoint') && <FlyItem to="/governanca/arquivos-sharepoint" icon={FolderUp} onClose={closeFlyout}>Pasta SharePoint</FlyItem>}
          </>
        )

      case '_pecas':
        return flyoutGestorPecas('pecas', 'Gestor de Peças 2.0 — Trucks')

      case '_pecas-motos':
        return flyoutGestorPecas('pecas-motos', 'Gestor de Peças 2.0 — Motos')

      case '_treinamentos':
        return (
          <>
            <FlyGroup label="Treinamentos" />
            {canView('treinamentos/grade') && <FlyItem to="/treinamentos/grade" icon={GraduationCap} onClose={closeFlyout}>Grade de Treinamentos</FlyItem>}
            {canView('treinamentos/apresentacoes') && <FlyItem to="/treinamentos/apresentacoes" icon={Presentation} onClose={closeFlyout}>Apresentações</FlyItem>}
            {canView('treinamentos/central') && <FlyItemExternal href="https://centraldetreinamentos.netlify.app/" icon={BookOpen} onClose={closeFlyout}>Central de Treinamentos</FlyItemExternal>}
          </>
        )

      case '_suporte':
        return (
          <>
            {canViewSection('_suporte.manuais') && <FlyGroup label="Manuais" />}
            {canView('suporte/manual-dealernet') && <FlyItem to="/suporte/manual-dealernet" icon={BookMarked} onClose={closeFlyout}>Manual Sistema Dealer.net</FlyItem>}
            {canView('suporte/manual-dattos') && <FlyItem to="/suporte/manual-dattos" icon={BookMarked} onClose={closeFlyout}>Orientações Sistema Dattos</FlyItem>}
            {canView('suporte/manual-sharepoint-azure') && <FlyItem to="/suporte/manual-sharepoint-azure" icon={BookMarked} onClose={closeFlyout}>Integração SharePoint</FlyItem>}
            {canView('suporte/manual-railway') && <FlyItem to="/suporte/manual-railway" icon={BookMarked} onClose={closeFlyout}>Integração Deploy Railway</FlyItem>}
            {canViewSection('_suporte.ferramentas') && <FlyGroup label="Ferramentas" />}
            {canView('suporte/compactador-pdf') && <FlyItem to="/suporte/compactador-pdf" icon={FileArchive} onClose={closeFlyout}>Compactador de PDF</FlyItem>}
          </>
        )

      default:
        return null
    }
  }

  if (permissionsLoading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-50">
        <span className="text-xs text-slate-400">Carregando...</span>
      </div>
    )
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 font-sans text-slate-900">

      {/* ── SIDEBAR ── */}
      <aside
        ref={sidebarRef}
        className="relative w-16 bg-blue-950 flex flex-col h-full border-r border-blue-900 shrink-0 z-40"
      >
        {/* Logo */}
        <div className="h-16 flex items-center justify-center border-b border-blue-900 shrink-0">
          <div className="h-9 w-9 bg-blue-600 rounded-md flex items-center justify-center font-bold text-lg shadow-md text-white select-none">
            GC
          </div>
        </div>

        {/* Nav icons */}
        <nav className="flex-1 overflow-y-auto py-2 flex flex-col items-center gap-1">

          <SidebarNavIconBtn to="/" icon={Home} label="Home" />

          <div className="w-8 border-t border-blue-900/60 my-1" />

          {canViewSection('_config') && (
            <SidebarIconBtn
              icon={Settings}
              label="Configurações"
              isActive={currentSection === '_config' || activeSection === '_config'}
              onClick={() => toggleSection('_config')}
            />
          )}
          {canViewSection('_contabilidade') && (
            <SidebarIconBtn
              icon={Landmark}
              label="Contabilidade"
              isActive={currentSection === '_contabilidade' || activeSection === '_contabilidade'}
              onClick={() => toggleSection('_contabilidade')}
            />
          )}
          {canViewSection('_comissoes-calculo') && (
            <SidebarIconBtn
              icon={Calculator}
              label="Comissões"
              isActive={currentSection === '_comissoes-calculo' || activeSection === '_comissoes-calculo'}
              onClick={() => toggleSection('_comissoes-calculo')}
            />
          )}

          {canViewSection('_metas') && (
            <SidebarIconBtn
              icon={Target}
              label="Planejamento de Metas"
              isActive={currentSection === '_metas' || activeSection === '_metas'}
              onClick={() => toggleSection('_metas')}
            />
          )}
          {canViewSection('_controle-processos') && (
            <SidebarIconBtn
              icon={ClipboardList}
              label="Controle de Processos"
              isActive={currentSection === '_controle-processos' || activeSection === '_controle-processos'}
              onClick={() => toggleSection('_controle-processos')}
            />
          )}
          {canViewSection('_gestao-projetos') && (
            <SidebarIconBtn
              icon={FolderKanban}
              label="Gestão de Projetos"
              isActive={currentSection === '_gestao-projetos' || activeSection === '_gestao-projetos'}
              onClick={() => toggleSection('_gestao-projetos')}
            />
          )}
          {canViewSection('_bi') && (
            <SidebarIconBtn
              icon={PieChart}
              label="BI - Dashboard"
              isActive={currentSection === '_bi' || activeSection === '_bi'}
              onClick={() => toggleSection('_bi')}
            />
          )}
          {canViewSection('_documentacoes') && (
            <SidebarIconBtn
              icon={ShieldCheck}
              label="Governança"
              isActive={currentSection === '_documentacoes' || activeSection === '_documentacoes'}
              onClick={() => toggleSection('_documentacoes')}
            />
          )}
          {canViewSection('_treinamentos') && (
            <SidebarIconBtn
              icon={GraduationCap}
              label="Treinamentos"
              isActive={currentSection === '_treinamentos' || activeSection === '_treinamentos'}
              onClick={() => toggleSection('_treinamentos')}
            />
          )}
          {canViewSection('_suporte') && (
            <SidebarIconBtn
              icon={LifeBuoy}
              label="Suporte"
              isActive={currentSection === '_suporte' || activeSection === '_suporte'}
              onClick={() => toggleSection('_suporte')}
            />
          )}
        </nav>

        {/* Footer */}
        <div className="border-t border-slate-700/50 py-2 flex flex-col items-center gap-1 shrink-0">
          {user?.email && (
            <UserAvatarBtn email={user.email} nome={userNome} senhaVencida={senhaVencida} onAlterarSenha={abrirModalSenha} />
          )}
          <SidebarIconBtn
            icon={LogOut}
            label="Sair"
            isActive={false}
            onClick={handleLogout}
            className="text-slate-500 hover:text-red-400 hover:bg-red-500/10"
          />
          <span className="text-[10px] font-medium text-slate-400 select-none">v{APP_VERSION}</span>
        </div>

        {/* ── Flyout panel ── */}
        {activeSection && (
          <div className="absolute left-full top-0 bottom-0 w-56 bg-blue-950 border-r border-blue-800/50 shadow-2xl z-50 flex flex-col overflow-hidden">
            <div className="h-16 flex items-center px-4 border-b border-blue-900 bg-blue-900/40 shrink-0">
              <span className="text-sm font-bold text-white truncate">
                {activeSection === '_config' && 'Configurações'}
                {activeSection === '_contabilidade' && 'Contabilidade'}
                {activeSection === '_comissoes-calculo' && 'Comissões'}
                {activeSection === '_cadastros' && 'Cadastro de Tabelas'}
                {activeSection === '_comissoes' && 'Regras de Comissões'}
                {activeSection === '_gestao-tempo' && 'Gestão de Tempo'}
                {activeSection === '_metas' && 'Planejamento de Metas'}
                {activeSection === '_controle-processos' && 'Controle de Processos'}
                {activeSection === '_gestao-projetos' && 'Gestão de Projetos'}
                {activeSection === '_bi' && 'BI - Dashboard'}
                {activeSection === '_pecas' && 'Gestor de Peças 2.0 — Trucks'}
                {activeSection === '_pecas-motos' && 'Gestor de Peças 2.0 — Motos'}
                {activeSection === '_documentacoes' && 'Governança'}
                {activeSection === '_treinamentos' && 'Treinamentos'}
                {activeSection === '_suporte' && 'Suporte'}
                {activeSection === 'organograma' && 'Organograma'}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto py-1 px-2">
              {renderFlyoutContent()}
            </div>
          </div>
        )}

      </aside>

      {/* Overlay to close flyout on main content click */}
      {activeSection && (
        <div
          className="fixed inset-0 z-30"
          style={{ left: '288px' }}
          onClick={closeFlyout}
        />
      )}

      {/* ── CONTEÚDO ── */}
      <main className="flex-1 h-full overflow-y-auto bg-slate-50 relative z-0">
        {impersonando && (
          <div className="sticky top-0 z-30 flex items-center gap-3 bg-violet-600 text-white px-4 py-2 text-sm shadow-md">
            <UserCheck size={16} className="shrink-0" />
            <span className="flex-1">
              Visualizando como <span className="font-bold">{impersonando.nome}</span>
              <span className="ml-2 text-violet-200 text-xs">({impersonando.email})</span>
              {impersonando.semGrupo && <span className="ml-2 text-violet-200 text-xs">— sem grupo de acesso</span>}
            </span>
            <button
              onClick={encerrarVisualizacao}
              className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-white/20 hover:bg-white/30 font-semibold text-xs transition-colors"
            >
              Sair da visualização
            </button>
          </div>
        )}
        {senhaVencida && (
          <div className="sticky top-0 z-29 flex items-center gap-3 bg-red-600 text-white px-4 py-2 text-sm shadow-md">
            <AlertTriangle size={16} className="shrink-0" />
            <span className="flex-1">Sua senha tem mais de 30 dias. Redefina agora para manter o acesso seguro.</span>
            <button
              onClick={abrirModalSenha}
              className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-white/20 hover:bg-white/30 font-semibold text-xs transition-colors whitespace-nowrap"
            >
              <KeyRound size={13} /> Alterar senha
            </button>
          </div>
        )}
        <Outlet />
      </main>

      {trocarSenha && !impersonando && (
        <TrocarSenhaObrigatoria onSuccess={marcarSenhaTrocada} />
      )}

      {/* ── MODAL ALTERAR SENHA ── */}
      {modalSenha && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center z-[400]">
          <div className="bg-white rounded-xl border border-slate-200 w-[380px] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-slate-500" /> Alterar Minha Senha
              </h3>
              <button onClick={() => setModalSenha(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSalvarSenha} className="p-5 space-y-4">
              <div className="relative">
                <input
                  type={showNova ? 'text' : 'password'}
                  placeholder="Nova senha (mínimo 6 caracteres)"
                  value={formSenha.nova}
                  onChange={e => setFormSenha(f => ({ ...f, nova: e.target.value }))}
                  required
                  minLength={6}
                  className="w-full px-3 py-2 pr-10 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button type="button" tabIndex={-1} onClick={() => setShowNova(v => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                  {showNova ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="relative">
                <input
                  type={showConfirmar ? 'text' : 'password'}
                  placeholder="Confirmar nova senha"
                  value={formSenha.confirmar}
                  onChange={e => setFormSenha(f => ({ ...f, confirmar: e.target.value }))}
                  required
                  className="w-full px-3 py-2 pr-10 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button type="button" tabIndex={-1} onClick={() => setShowConfirmar(v => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                  {showConfirmar ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {formSenha.nova && formSenha.confirmar && formSenha.nova !== formSenha.confirmar && (
                <p className="text-xs text-red-600">As senhas não coincidem.</p>
              )}
              {erroSenha && <p className="text-xs text-red-600">{erroSenha}</p>}
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingSenha}
                  className="flex-1 bg-blue-600 text-white text-sm font-semibold py-2 rounded-md hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingSenha ? 'Salvando...' : 'Salvar nova senha'}
                </button>
                <button type="button" onClick={() => setModalSenha(false)}
                  className="px-4 py-2 text-sm bg-slate-100 text-slate-700 rounded-md hover:bg-slate-200">
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  )
}

