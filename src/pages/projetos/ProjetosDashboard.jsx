import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Edit2, Trash2, FolderKanban, Activity, CheckCircle, AlertTriangle, Layers, ShieldAlert, ChevronRight, ChevronDown, Loader2, X, CheckCircle2, Copy, BarChart2, Download, Eye, Settings, FileSpreadsheet, MessageSquare, Users, CircleDot, FileText, Mail, BellRing } from 'lucide-react'
import { apiService } from '../../services/api'
import TarefaFormModal from './TarefaFormModal'
import CampoDeliberacaoConclusao, { gravarDeliberacaoConclusao } from './DeliberacaoConclusao'
import { perguntarAvisoDeliberacao, perguntarAvisoTarefaConcluida } from './avisoAcompanhantes'
import DependenciaBadge from './DependenciaBadge'
import { useAuth } from '../../context/AuthContext'
import { useProjetosFiltros, aplicarFiltrosGlobais, _projetosSession } from '../../context/ProjetosFiltrosContext'
import ProjetosNav from './ProjetosNav'
import ProjetosFiltrosPanel, { FiltrosCompactBar } from './ProjetosFiltrosPanel'
import { comentarioContem, projetoContem, tarefaContem } from './buscaProjetos'
import ModalImportarProjeto, { baixarModeloExcel } from './ModalImportarProjeto'

import EditorTextoRico, { renderNome, TextoFormatado } from './textoFormatado'
import AprovacaoComentario from './AprovacaoComentario'
import ProjResponsaveis from './cadastros/ProjResponsaveis'
import ProjFases from './cadastros/ProjFases'
import ProjStatus from './cadastros/ProjStatus'
import ProjTemplates from './cadastros/ProjTemplates'
import ProjEmailConfig from './cadastros/ProjEmailConfig'
import EnviarAvisosModal from './EnviarAvisosModal'

const STATUS_MAP = {
  mapeado:      { label: 'Mapeado',      cor: 'bg-slate-100 text-slate-600', corAtivo: 'bg-slate-500 text-white' },
  programado:   { label: 'Programado',   cor: 'bg-blue-100 text-blue-700' },
  em_andamento: { label: 'Em Andamento', cor: 'bg-amber-100 text-amber-700' },
  pausado:      { label: 'Pausado',      cor: 'bg-purple-100 text-purple-700' },
  concluido:    { label: 'Concluído',    cor: 'bg-teal-700 text-white' },
}

const STATUS_ORDER = ['em_andamento', 'programado', 'mapeado', 'pausado', 'concluido', 'cancelado']
const STATUS_COR_HEADER = {
  em_andamento: '#f59e0b',
  programado:   '#3b82f6',
  mapeado:      '#94a3b8',
  pausado:      '#a855f7',
  concluido:    '#0d9488',
  cancelado:    '#ef4444',
}

const KANBAN_MAP = {
  mapeado:      { label: 'Mapeado',       cor: 'bg-slate-100 text-slate-500' },
  programado:   { label: 'Programado',    cor: 'bg-blue-100 text-blue-600' },
  em_andamento: { label: 'Em Andamento',  cor: 'bg-amber-100 text-amber-600' },
  pausado:      { label: 'Pausado',       cor: 'bg-purple-100 text-purple-600' },
  concluido:    { label: 'Concluído',     cor: 'bg-teal-100 text-teal-700' },
}

const FILTROS_VAZIOS = { nome: '', empresa_id: '', responsavel_id: '', sistema_id: '', fase_id: '', departamento_nome: '', area_nome: '' }

const STATUS_CARD_CONFIG = {
  mapeado:      { label: 'Mapeado',      icon: Layers,        st: { bg:'bg-slate-50',  border:'border-slate-200', ring:'ring-slate-300',  icoBg:'bg-slate-100',  icoTxt:'text-slate-500',  numTxt:'text-slate-700', labelTxt:'text-slate-500'  } },
  programado:   { label: 'Programado',   icon: CheckCircle,   st: { bg:'bg-blue-50',   border:'border-blue-200',  ring:'ring-blue-300',   icoBg:'bg-blue-100',   icoTxt:'text-blue-500',   numTxt:'text-blue-700',  labelTxt:'text-blue-500'   } },
  em_andamento: { label: 'Em Andamento', icon: Activity,      st: { bg:'bg-amber-50',  border:'border-amber-200', ring:'ring-amber-300',  icoBg:'bg-amber-100',  icoTxt:'text-amber-500',  numTxt:'text-amber-700', labelTxt:'text-amber-500'  } },
  pausado:      { label: 'Pausado',      icon: AlertTriangle, st: { bg:'bg-purple-50', border:'border-purple-200',ring:'ring-purple-300', icoBg:'bg-purple-100', icoTxt:'text-purple-500', numTxt:'text-purple-700',labelTxt:'text-purple-500' } },
  concluido:    { label: 'Concluído',    icon: CheckCircle2,  st: { bg:'bg-green-50',  border:'border-green-200', ring:'ring-green-300',  icoBg:'bg-green-100',  icoTxt:'text-green-500',  numTxt:'text-green-700', labelTxt:'text-green-500'  } },
}

function tarefaPassaFiltroData(t, ini, fim, tipo) {
  if (tipo === 'inicio') {
    if (!t.data_inicio) return false
    if (ini && t.data_inicio < ini) return false
    if (fim && t.data_inicio > fim) return false
    return true
  }
  if (tipo === 'ambos') {
    const tI = t.data_inicio, tF = t.data_fim
    if (!tI && !tF) return false
    if (fim && tI && tI > fim) return false
    if (ini && tF && tF < ini) return false
    return true
  }
  // 'fim' (padrão)
  if (!t.data_fim) return false
  if (ini && t.data_fim < ini) return false
  if (fim && t.data_fim > fim) return false
  return true
}

// Cache de módulo: sobrevive a navegações de rota, perdido apenas em F5
const _dash = {
  dados:                  null,
  empresas:               [],
  responsaveis:           [],
  sistemas:               [],
  fases:                  [],
  areas:                  [],
  departamentos:          [],
  filtros:                null,
  filtrosAbertos:         false,
  filtroRespProjeto:      '',
  filtroRespTarefa:       '',
  filtroDataTermIni:      '',
  filtroDataTermFim:      '',
  sortConfig:             [{ campo: 'titulo', dir: 'asc' }, { campo: 'sistemas', dir: 'asc' }],
  expandidos:             new Set(),
  tarefasPorProjeto:      {},
  deliberacoesExpandidas: new Set(),
  deliberacoesPorTarefa:  {},
  statusesRecolhidos:     new Set(STATUS_ORDER),
  deptosExpandidos:       new Set(),
}

// Chamado pelo SidebarLayout no logout — garante que ao logar novamente
// a tela começa recolhida (sem vazamento de estado entre sessões).
export function resetDashProjetos() {
  _dash.expandidos             = new Set()
  _dash.statusesRecolhidos     = new Set(STATUS_ORDER)
  _dash.deptosExpandidos       = new Set()
  _dash.deliberacoesExpandidas = new Set()
  _dash.deliberacoesPorTarefa  = {}
  _dash.tarefasPorProjeto      = {}
}

const fmtData = (d) => d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR') : '—'

function getTextColor(hex) {
  const h = hex || '#1e293b'
  const r = parseInt(h.slice(1, 3), 16)
  const g = parseInt(h.slice(3, 5), 16)
  const b = parseInt(h.slice(5, 7), 16)
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.5 ? '#1e293b' : '#ffffff'
}

function CardKpi({ icon: Icon, label, count, ativo, onClick, st }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-lg border px-3 py-2 text-left transition-all hover:shadow-md ${st.bg} ${st.border} ${ativo ? 'ring-2 ring-offset-1 ' + st.ring + ' shadow-md' : 'shadow-sm'}`}
    >
      <div className="flex items-center gap-1 mb-1">
        <div className={`p-0.5 rounded ${st.icoBg}`}>
          <Icon className={`h-2.5 w-2.5 ${st.icoTxt}`} />
        </div>
        <p className={`text-[8px] font-bold uppercase tracking-wide leading-tight ${st.labelTxt}`}>{label}</p>
      </div>
      <p className={`text-xl font-bold ${st.numTxt} leading-none`}>{count}</p>
    </button>
  )
}

export default function ProjetosDashboard() {
  const navigate = useNavigate()
  const { isAdminEfetivo, departamentosPermitidosEfetivos, projetosDeptoModoEfetivo, hasActionOrDefault, hasPermission, user, usuarioId, impersonando } = useAuth()
  const idEfetivo   = impersonando?.id    || usuarioId
  const ctx = useProjetosFiltros()
  const { modoVerTodos, setModoVerTodos } = ctx
  // Botão "Ver Todos" aparece SOMENTE quando o flag ver_todos_projetos está marcado no grupo
  const canVerTodos   = !isAdminEfetivo && hasActionOrDefault('projetos', 'ver_todos_projetos')
  const canCriar      = !modoVerTodos && hasActionOrDefault('projetos', 'criar')
  // Cadastros da Gestão de Projetos (saíram do menu lateral em 16/11/2026) — cada um pela sua permissão
  // abrem em pop-up por cima da tela (a própria tela de cadastro renderizada dentro da janela)
  const cadastrosGear = [
    { path: 'projetos/responsaveis', label: 'Responsáveis',        icon: Users,     Tela: ProjResponsaveis },
    { path: 'projetos/fases',        label: 'Fases',               icon: Layers,    Tela: ProjFases },
    { path: 'projetos/status',       label: 'Status',              icon: CircleDot, Tela: ProjStatus },
    { path: 'projetos/templates',    label: 'Templates de Tarefa', icon: FileText,  Tela: ProjTemplates },
    { path: 'projetos/config-emails', label: 'Configurar E-mails', icon: Mail,      Tela: ProjEmailConfig },
  ].filter(c => hasPermission(c.path))
  const [cadastroAberto, setCadastroAberto] = useState(null)
  const canEnviarAvisos = hasPermission('projetos/enviar-avisos')
  const [modalAvisos, setModalAvisos] = useState(false)
  const CadastroTela = cadastrosGear.find(c => c.path === cadastroAberto)?.Tela
  const canEditar     = !modoVerTodos && hasActionOrDefault('projetos', 'editar')
  const canExcluir    = !modoVerTodos && hasActionOrDefault('projetos', 'excluir')
  const canDuplicar   = !modoVerTodos && hasActionOrDefault('projetos', 'duplicar')
  const canEditarTar   = !modoVerTodos && hasActionOrDefault('projetos', 'editar_tarefa')
  const canAlterarStatusTar = !modoVerTodos && (canEditarTar || hasActionOrDefault('projetos', 'alterar_status_tarefa'))
  const canExcluirTar  = !modoVerTodos && hasActionOrDefault('projetos', 'excluir_tarefa')
  const canConcluirTar = !modoVerTodos && hasActionOrDefault('projetos', 'concluir_tarefa')
  const canDeliberacaoDash = !modoVerTodos && hasActionOrDefault('projetos', 'deliberacao')
  const hoje2 = new Date().toISOString().split('T')[0]

  const [dados, setDados] = useState(() => _dash.dados ?? [])
  const [, setEmpresas] = useState(() => _dash.empresas)
  const [responsaveis, setResponsaveis] = useState(null)
  const [sistemas, setSistemas] = useState(() => _dash.sistemas)
  const [fases, setFases] = useState(() => _dash.fases)
  const [areas, setAreas] = useState(() => _dash.areas)
  const [, setDepartamentos] = useState(() => _dash.departamentos)
  const [loading, setLoading] = useState(() => _dash.dados === null)
  const [error, setError] = useState(null)
  const [filtros] = useState(() => _dash.filtros ?? FILTROS_VAZIOS)
  const [filtrosAbertos] = useState(() => _dash.filtrosAbertos)
  const [filtroCards, setFiltroCards] = useState(() => new Set())
  const [filtroCardProjetos, setFiltroCardProjetos] = useState(() => new Set(['mapeado', 'programado', 'em_andamento', 'pausado']))
  const [sortConfig, setSortConfig] = useState(() => {
    const s = _dash.sortConfig
    if (!s) return [{ campo: 'titulo', dir: 'asc' }, { campo: 'sistemas', dir: 'asc' }]
    return Array.isArray(s) ? s : [s]
  })
  const [modalExcluir, setModalExcluir] = useState(false)
  const [idExcluir, setIdExcluir] = useState(null)
  const [nomeExcluir, setNomeExcluir] = useState('')
  const [menuGear, setMenuGear] = useState(false)
  const [menuGearPos, setMenuGearPos] = useState({ top: 0, right: 0 })
  const [menuTarefa, setMenuTarefa] = useState(null)
  const [menuTarefaPos, setMenuTarefaPos] = useState({})
  const [menuProjeto, setMenuProjeto] = useState(null)
  const [menuProjetoPos, setMenuProjetoPos] = useState({})
  const [modalImportar, setModalImportar] = useState(false)
  const [expandidos, setExpandidos] = useState(() => new Set(_dash.expandidos))
  const [tarefasPorProjeto, setTarefasPorProjeto] = useState(() => ({ ..._dash.tarefasPorProjeto }))
  const [depsPorTarefa, setDepsPorTarefa] = useState({})
  const depsCarregadosRef = useRef({})
  useEffect(() => {
    Object.entries(tarefasPorProjeto).forEach(([pid, tfs]) => {
      if (!tfs || depsCarregadosRef.current[pid] === tfs) return
      depsCarregadosRef.current[pid] = tfs
      const ids = tfs.map(t => t.id)
      if (ids.length === 0) return
      apiService.getDependenciasDetalhadas(ids).then(rows => {
        setDepsPorTarefa(prev => {
          const n = { ...prev }
          ids.forEach(id => { delete n[id] })
          rows.forEach(r => { (n[r.tarefa_id] ||= []).push(r) })
          return n
        })
      }).catch(() => {})
    })
  }, [tarefasPorProjeto])
  const [carregandoTarefas, setCarregandoTarefas] = useState(new Set())
  const [modalTarefaForm, setModalTarefaForm] = useState(null) // { projetoId, tarefa, tarefas, deps, empresas }
  const [modalExcluirTarefa, setModalExcluirTarefa] = useState(null)
  const [filtroAtrasadas, setFiltroAtrasadas] = useState(false)
  const [filtroHoje, setFiltroHoje] = useState(false)
  const [filtroRespProjeto] = useState(() => _dash.filtroRespProjeto ?? '')
  const filtroRespTarefa = ctx.filtroRespTarefa
  const filtroBusca     = ctx.filtroBusca.trim()
  const filtroFase      = ctx.filtroFase
  const filtroSistema   = ctx.filtroSistema
  const filtroDataTermIni     = ctx.filtroDataIni
  const filtroDataTermFim     = ctx.filtroDataFim
  const filtroDataProjTermIni = ctx.filtroDataProjIni
  const filtroDataProjTermFim = ctx.filtroDataProjFim
  const [deliberacoesExpandidas, setDeliberacoesExpandidas] = useState(() => new Set(_dash.deliberacoesExpandidas))
  const [deliberacoesPorTarefa, setDeliberacoesPorTarefa] = useState(() => ({ ..._dash.deliberacoesPorTarefa }))
  const [novaDelib, setNovaDelib] = useState({})
  const [editandoDelib, setEditandoDelib] = useState(null)
  const [modalConcluir, setModalConcluir] = useState(null) // { tarefa, dataFim }
  const [deptosExpandidos, setDeptosExpandidos] = useState(() => new Set(_dash.deptosExpandidos))
  const [statusesRecolhidos, setStatusesRecolhidos] = useState(() => new Set(_dash.statusesRecolhidos))
  const [gerandoPDF, setGerandoPDF] = useState(false)
  const tableRef = useRef(null)

  // Projetos após filtros globais (contexto compartilhado entre abas)
  // TODOS mode   → sem restrição de depto, vê todos os projetos
  // INDIVIDUAL   → filtra pelo(s) departamento(s) configurados; botão "Ver Todos" remove esse filtro
  // null (sem grupo) → filtra por responsável (vê só seus projetos)
  // DESABILITADO → não vê nenhum projeto
  // modoVerTodos ignora restrição de departamento e bloqueia edições
  const dadosGlobal = useMemo(() => {
    // Departamentos de Projetos "Desabilitado" no usuário: não vê nenhum projeto (nem em "Ver Todos")
    if (!isAdminEfetivo && projetosDeptoModoEfetivo === 'DESABILITADO') return []
    const hasDeptFilter = !modoVerTodos && departamentosPermitidosEfetivos?.size > 0
    let lista = aplicarFiltrosGlobais(dados, ctx, hasDeptFilter ? departamentosPermitidosEfetivos : null)
    // Aplica filtro por responsável só quando: não admin, não modoVerTodos, sem restrição de depto
    // E o modo NÃO é TODOS (TODOS = ver tudo sem restrição)
    if (!isAdminEfetivo && !modoVerTodos && !hasDeptFilter && projetosDeptoModoEfetivo !== 'TODOS' && responsaveis !== null) {
      const meuNomeResp = responsaveis.find(r => r.usuario_id === idEfetivo)?.nome
      lista = lista.filter(p =>
        meuNomeResp != null && p.responsavel_nome === meuNomeResp
      )
    }
    if (filtroBusca) lista = lista.filter(p => projetoContem(p, filtroBusca) || (p.proj_tarefas || []).some(t => tarefaContem(t, filtroBusca)))
    return lista
  }, [
    dados, ctx.filtroEmpresa, ctx.filtroDepartamento, ctx.filtroArea,
    ctx.filtroFase, ctx.filtroSistema, ctx.filtroRespProjeto, ctx.filtroRespTarefa, filtroBusca,
    modoVerTodos, isAdminEfetivo, idEfetivo, responsaveis, departamentosPermitidosEfetivos, projetosDeptoModoEfetivo,
  ])

  const loadData = useCallback(async (f = filtros, silent = false) => {
    if (!silent) setLoading(true)
    setError(null)
    try {
      // Sem filtro por empresa: o projeto guarda a empresa-mãe (ex.: "CAIOBÁ MOTOS") e o grupo libera
      // filiais, os ids nunca coincidem e o projeto sumia. O acesso aqui é pelo Departamento do grupo.
      const projetos = await apiService.getProjetos({ ...f })
      setDados(projetos)
    } catch (err) { setError(err.message || String(err)) }
    finally { setLoading(false) }
  }, [filtros])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadData(FILTROS_VAZIOS, _dash.dados !== null) }, [])
  useEffect(() => {
    if (_projetosSession.primeiroAcesso) {
      ctx.setFiltrosAbertos(false)
      _projetosSession.primeiroAcesso = false
    }
  }, []) // fecha apenas no primeiro acesso da sessão (reseta em F5)

  useEffect(() => { _dash.dados = dados }, [dados])
  useEffect(() => { _dash.filtros = filtros }, [filtros])
  useEffect(() => { _dash.filtrosAbertos = filtrosAbertos }, [filtrosAbertos])
  useEffect(() => { _dash.sortConfig = sortConfig }, [sortConfig])
  useEffect(() => { _dash.expandidos = new Set(expandidos) }, [expandidos])
  useEffect(() => { _dash.tarefasPorProjeto = { ...tarefasPorProjeto } }, [tarefasPorProjeto])
  useEffect(() => { _dash.deliberacoesExpandidas = new Set(deliberacoesExpandidas) }, [deliberacoesExpandidas])
  useEffect(() => { _dash.deliberacoesPorTarefa = { ...deliberacoesPorTarefa } }, [deliberacoesPorTarefa])
  useEffect(() => { _dash.statusesRecolhidos = new Set(statusesRecolhidos) }, [statusesRecolhidos])
  useEffect(() => { _dash.deptosExpandidos = new Set(deptosExpandidos) }, [deptosExpandidos])

  // Mapa taskId → contagem de deliberações (derivado do getProjetos, sempre fresco)
  const tarefaDelibsMap = useMemo(() => {
    const m = {}
    dados.forEach(p => (p.proj_tarefas || []).forEach(t => {
      if (t.id && t.proj_deliberacoes?.length) m[t.id] = t.proj_deliberacoes.length
    }))
    return m
  }, [dados])
  useEffect(() => { _dash.filtroRespProjeto = filtroRespProjeto }, [filtroRespProjeto])

  useEffect(() => {
    Promise.all([
      apiService.getEmpresas(),
      apiService.getProjResponsaveis(),
      apiService.getProjSistemas(),
      apiService.getProjFases(),
      apiService.getProjAreas(),
      apiService.getProjDepartamentos(),
    ])
      .then(([emp, resp, sist, fas, ars, deps]) => {
        const e  = emp
        const r  = resp.filter(x => x.ativo !== false)
        const s  = sist.filter(x => x.ativo !== false)
        const f  = fas.filter(x => x.ativo !== false)
        const ar = ars.filter(x => x.ativo !== false)
        const d  = deps.filter(x => x.ativo !== false)
        setEmpresas(e); setResponsaveis(r); setSistemas(s)
        setFases(f); setAreas(ar); setDepartamentos(d)
        _dash.empresas = e; _dash.responsaveis = r; _dash.sistemas = s
        _dash.fases = f; _dash.areas = ar; _dash.departamentos = d
      })
      .catch(() => {})
  }, [])

  const hoje = new Date()
  const hojeISO = hoje.toISOString().slice(0, 10)
  const getDataFimMax = (p) => {
    const datas = (p.proj_tarefas || []).map(t => t.data_fim).filter(Boolean).sort()
    return datas.length ? datas[datas.length - 1] : null
  }
  const isAtrasado = (p) => {
    const dataFim = getDataFimMax(p)
    return p.status !== 'concluido' && dataFim && dataFim < hojeISO
  }


  const getSortVal = (p, campo) => {
    switch (campo) {
      case 'titulo':      return (p.nome || '').toLowerCase()
      case 'depto':       return (p.departamento_nome || '').toLowerCase()
      case 'area':        return (p.area_nome || '').toLowerCase()
      case 'status':      return p.status || ''
      case 'conclusao': {
        const ts = p.proj_tarefas || []
        if (!ts.length) return -1
        return ts.reduce((s, t) => s + (Number(t.progresso_pct) || 0), 0) / ts.length
      }
      case 'data_inicio': {
        const datas = (p.proj_tarefas || []).map(t => t.data_inicio).filter(Boolean).sort()
        return datas[0] || ''
      }
      case 'data_fim': {
        const datas = (p.proj_tarefas || []).map(t => t.data_fim).filter(Boolean).sort().reverse()
        return datas[0] || ''
      }
      case 'fase':        return (p.fase_nome || '').toLowerCase()
      case 'sistema':     return (p.sistema_nome || '').toLowerCase()
      case 'sistemas':    return (p.sistemas_nomes || []).join(',').toLowerCase()
      case 'unidade':     return (p.empresa_nome || '').toLowerCase()
      case 'responsavel':
      case 'resp_projeto': return (p.responsavel_nome || '').toLowerCase()
      default:            return ''
    }
  }

  const dadosFiltrados = (() => {
    let base = filtroCardProjetos.size > 0
      ? dadosGlobal.filter(p => filtroCardProjetos.has(p.status))
      : dadosGlobal
    if (filtroCards.size > 0)
      base = base.filter(p => (p.proj_tarefas || []).some(t => filtroCards.has(t.status_kanban)))
    if (filtroAtrasadas)
      base = base.filter(p => isAtrasado(p) || (p.proj_tarefas || []).some(t => t.status_kanban !== 'concluido' && t.data_fim && t.data_fim < hojeISO))
    if (filtroHoje)
      base = base.filter(p => (p.proj_tarefas || []).some(t => t.status_kanban !== 'concluido' && t.data_fim === hojeISO))
    if (filtroDataProjTermIni || filtroDataProjTermFim)
      base = base.filter(p => {
        const dataFimProj = getDataFimMax(p)
        if (!dataFimProj) return !filtroDataProjTermFim
        if (filtroDataProjTermIni && dataFimProj < filtroDataProjTermIni) return false
        if (filtroDataProjTermFim && dataFimProj > filtroDataProjTermFim) return false
        return true
      })
    if (filtroDataTermIni || filtroDataTermFim)
      base = base.filter(p => {
        const tarefas = p.proj_tarefas || []
        if (!filtroDataTermFim && p.status === 'mapeado' && !tarefas.some(t => t.data_fim || t.data_inicio))
          return true
        return tarefas.some(t => tarefaPassaFiltroData(t, filtroDataTermIni, filtroDataTermFim, 'fim'))
      })
    if (!sortConfig.length) return base
    const normStr = v => typeof v === 'string' ? v.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') : v
    return [...base].sort((a, b) => {
      for (const { campo, dir } of sortConfig) {
        const va = normStr(getSortVal(a, campo))
        const vb = normStr(getSortVal(b, campo))
        let cmp
        if (typeof va === 'string' && typeof vb === 'string') {
          cmp = va.localeCompare(vb, 'pt-BR')
        } else {
          cmp = va < vb ? -1 : va > vb ? 1 : 0
        }
        if (cmp !== 0) return dir === 'asc' ? cmp : -cmp
      }
      return 0
    })
  })()

  const dadosPorDepto = (() => {
    const deptos = [...new Set(dadosFiltrados.map(p => p.departamento_nome || 'Sem Departamento'))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
    return deptos.map(depto => {
      const projetos = dadosFiltrados
        .filter(p => (p.departamento_nome || 'Sem Departamento') === depto)
        .sort((a, b) => {
          const oa = STATUS_ORDER.indexOf(a.status); const ob = STATUS_ORDER.indexOf(b.status)
          return (oa === -1 ? 999 : oa) - (ob === -1 ? 999 : ob)
        })
      return {
        depto,
        projetos,
        totalTarefas: projetos.reduce((s, p) => s + (p.proj_tarefas || []).length, 0),
        resps: [...new Set(projetos.flatMap(p => [p.responsavel_nome, p.responsavel2_nome]).filter(Boolean))],
      }
    })
  })()
  const dadosPorDeptoFlat = dadosPorDepto.flatMap(({ projetos }) => projetos)
  const deptInfoMap = Object.fromEntries(dadosPorDepto.map(({ depto, projetos, totalTarefas, resps }) => [depto, { count: projetos.length, totalTarefas, resps }]))
  const statusInfoMap = (() => {
    const m = {}
    dadosPorDepto.forEach(({ depto, projetos }) => {
      STATUS_ORDER.forEach(st => {
        const count = projetos.filter(p => p.status === st).length
        if (count > 0) m[`${depto}__${st}`] = count
      })
    })
    return m
  })()

  const anyExpanded = expandidos.size > 0
  const sistemaCorMap     = Object.fromEntries(sistemas.map(s => [s.nome, s.cor || '#1e293b']))
  const sistemaCorTextoMap = Object.fromEntries(sistemas.map(s => [s.nome, s.cor_texto || null]))

  const handleRecolherTodos = () => { setExpandidos(new Set()); setDeptosExpandidos(new Set()); setStatusesRecolhidos(new Set(STATUS_ORDER)) }

  const handleSalvarPDF = async () => {
    if (gerandoPDF) return
    setGerandoPDF(true)
    try {
      // Carrega tarefas que faltam no cache (sem alterar estado visual)
      const tarefasCache = { ...tarefasPorProjeto }
      const idsParaCarregar = dadosFiltrados.map(p => p.id).filter(id => !tarefasCache[id] || !tarefasCache[id].some(t => t.proj_deliberacoes !== undefined))
      await Promise.all(idsParaCarregar.map(async id => {
        try {
          const tarefas = await apiService.getTarefas(id)
          tarefasCache[id] = tarefas
          setTarefasPorProjeto(prev => ({ ...prev, [id]: tarefas }))
        } catch { }
      }))

      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf'),
      ])


      // WRAP_W=960 · pdfW=297 A4 landscape → 1px=0,207mm → 10px≈5,9pt
      // Estrutura: wrap sem padding lateral → dept/status são full-width naturalmente
      //            projetos/tarefas têm margin lateral de 24px cada lado
      const WRAP_W    = 960
      const M_SIDE    = 24   // margem lateral em px para conteúdo de projeto/tarefa
      // Cols: Nº | Tarefa | Sistema | Depto/Área | Resp. | Status | % | Início | Término
      // largura disponível ≈ 896px (912px - padding 10px+6px do taskRow)
      const TASK_COLS = '26px 1fr 78px 86px 88px 96px 44px 52px 52px'

      const wrap = document.createElement('div')
      wrap.style.cssText = `position:fixed;left:-9999px;top:0;width:${WRAP_W}px;background:#fff;font-family:"Segoe UI",system-ui,Arial,sans-serif;color:#1e293b;`

      // Rastreia elementos para quebra de página inteligente
      const statusGroupEls = []
      const projHeaderEls  = []

      const filtroDepto = ctx.filtroDepartamento || filtros.departamento_nome || ''
      const filtroLabel = filtroDepto ? ` — ${filtroDepto}` : ''
      const totalTarefasGlobal = dadosPorDepto.reduce((s, d) => s + d.totalTarefas, 0)

      // ── Cabeçalho do documento (com padding lateral = margem da página) ──
      const docHeader = document.createElement('div')
      docHeader.style.cssText = `padding:16px ${M_SIDE}px 12px;border-bottom:2px solid #1e293b;display:flex;justify-content:space-between;align-items:center;`
      docHeader.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px">
          <div style="width:36px;height:36px;background:#3b82f6;border-radius:7px;display:flex;align-items:center;justify-content:center;flex-shrink:0">
            <span style="color:white;font-weight:800;font-size:13px">GP</span>
          </div>
          <div>
            <div style="font-size:9px;font-weight:700;color:#94a3b8;text-transform:uppercase;letter-spacing:1.5px">Gestão de Projetos</div>
            <div style="font-size:15px;font-weight:800;color:#0f172a;line-height:1.2;margin-top:1px">Relatório de Projetos${filtroLabel}</div>
            <div style="font-size:9px;color:#64748b;margin-top:2px">${dadosFiltrados.length} projeto${dadosFiltrados.length !== 1 ? 's' : ''} · ${totalTarefasGlobal} tarefa${totalTarefasGlobal !== 1 ? 's' : ''}</div>
          </div>
        </div>
        <div style="text-align:right">
          <div style="font-size:9px;color:#94a3b8;text-transform:uppercase;letter-spacing:1px">Data</div>
          <div style="font-size:11px;color:#334155;font-weight:700;margin-top:2px">${new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}</div>
        </div>
      `
      wrap.appendChild(docHeader)

      for (const { depto, projetos, totalTarefas } of dadosPorDepto) {
        // ── Dept header: full-width (sem margem lateral, padding interno) ──
        const deptHeader = document.createElement('div')
        deptHeader.style.cssText = `background:#334155;color:white;padding:8px ${M_SIDE}px;display:flex;justify-content:space-between;align-items:center;margin-top:10px;`
        deptHeader.innerHTML = `
          <span style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:2px">${depto}</span>
          <span style="font-size:9px;opacity:0.65;font-weight:400">${projetos.length} projeto${projetos.length !== 1 ? 's' : ''} · ${totalTarefas} tarefa${totalTarefas !== 1 ? 's' : ''}</span>
        `
        wrap.appendChild(deptHeader)

        for (const status of STATUS_ORDER) {
          const projetosStatus = projetos.filter(p => p.status === status)
          if (projetosStatus.length === 0) continue

          // ── Status header: full-width ──────────────────────────
          const stHdr = document.createElement('div')
          stHdr.style.cssText = `background:${STATUS_COR_HEADER[status] || '#94a3b8'};color:white;padding:6px ${M_SIDE}px;display:flex;align-items:center;gap:8px;margin-top:2px;`
          stHdr.innerHTML = `
            <span style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px">${STATUS_MAP[status]?.label || status}</span>
            <span style="font-size:9px;opacity:0.8">· ${projetosStatus.length} projeto${projetosStatus.length !== 1 ? 's' : ''}</span>
          `
          wrap.appendChild(stHdr)
          statusGroupEls.push(stHdr)

          for (const p of projetosStatus) {
            const tarefas       = tarefasCache[p.id] || []
            const tsDatas       = p.proj_tarefas || []
            const dataFimMax    = tsDatas.map(t => t.data_fim).filter(Boolean).sort().reverse()[0] || null
            const dataInicioMin = [...tsDatas.map(t => t.data_inicio).filter(Boolean)].sort()[0] || null
            const total  = tsDatas.length
            const pct    = total > 0 ? Math.round(tsDatas.reduce((s, t) => s + (t.status_kanban === 'concluido' ? 100 : (Number(t.progresso_pct) || 0)), 0) / total) : 0
            const atrasado  = p.status !== 'concluido' && dataFimMax && dataFimMax < hojeISO
            const borderClr = atrasado ? '#ef4444' : (STATUS_COR_HEADER[p.status] || '#94a3b8')
            const pctClr    = atrasado ? '#ef4444' : '#3b82f6'

            const sistemasProj = p.sistemas_nomes && p.sistemas_nomes.length > 0
              ? p.sistemas_nomes.map(nome => {
                  const cor = sistemaCorMap[nome] || '#1e293b'
                  const txt = sistemaCorTextoMap[nome] || getTextColor(cor)
                  return `<span style="display:inline-block;background:${cor};color:${txt};padding:2px 7px;border-radius:3px;font-size:9px;font-weight:700;white-space:nowrap;vertical-align:middle">${nome}</span>`
                }).join('')
              : ''

            // ── Projeto: margem lateral, sem badge de status (já agrupado) ──
            const projHeader = document.createElement('div')
            projHeader.style.cssText = `margin:5px ${M_SIDE}px 0;padding:8px 8px 7px 10px;border-left:4px solid ${borderClr};background:${atrasado ? '#fff5f5' : '#f8fafc'};border-bottom:1px solid #e2e8f0;`
            projHeader.innerHTML = `
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
                <div style="min-width:0;flex:1">
                  <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-bottom:2px">
                    <span style="font-size:11px;font-weight:700;color:#0f172a;text-transform:uppercase;line-height:1.35">${p.nome}</span>
                    ${sistemasProj}
                  </div>
                  ${p.responsavel_nome ? `<div style="font-size:9px;color:#64748b">Resp. Projeto: <strong style="color:#475569">${p.responsavel_nome}</strong></div>` : ''}
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex-shrink:0;min-width:155px">
                  <div style="font-size:9px;color:#64748b;white-space:nowrap">
                    ${dataInicioMin ? fmtData(dataInicioMin) : '—'} → ${dataFimMax ? `<span style="color:${atrasado ? '#ef4444' : '#64748b'};font-weight:${atrasado ? '700' : '400'}">${fmtData(dataFimMax)}</span>` : '—'}
                  </div>
                  <div style="display:flex;align-items:center;gap:5px">
                    <div style="width:60px;height:4px;background:#e2e8f0;border-radius:2px;overflow:hidden">
                      <div style="height:100%;width:${pct}%;background:${pctClr};border-radius:2px"></div>
                    </div>
                    <span style="font-size:9px;font-weight:700;color:${atrasado ? '#ef4444' : '#334155'}">${pct}% concluído</span>
                  </div>
                </div>
              </div>
            `
            wrap.appendChild(projHeader)
            projHeaderEls.push(projHeader)

            if (tarefas.length > 0) {
              // ── Tabela de tarefas: margem lateral ─────────────────
              const taskBlock = document.createElement('div')
              taskBlock.style.cssText = `margin:0 ${M_SIDE}px;border-bottom:2px solid #e2e8f0;margin-bottom:1px;`

              const taskHdr = document.createElement('div')
              taskHdr.style.cssText = `display:grid;grid-template-columns:${TASK_COLS};background:#e9ecef;padding:5px 6px 5px 10px;font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:#64748b;border-bottom:1px solid #dee2e6;`
              taskHdr.innerHTML = `
                <span style="text-align:center">Nº</span>
                <span>Tarefa</span>
                <span>Sistema</span>
                <span>Depto / Área</span>
                <span>Resp. Tarefa</span>
                <span style="text-align:center">Status</span>
                <span style="text-align:center">%</span>
                <span style="text-align:center">Início</span>
                <span style="text-align:center">Término</span>
              `
              taskBlock.appendChild(taskHdr)

              const tarefasOrdenadas = [...tarefas].sort((a, b) => {
                if (a.etapa == null && b.etapa == null) return 0
                if (a.etapa == null) return 1
                if (b.etapa == null) return -1
                return Number(a.etapa) - Number(b.etapa)
              })
              for (let i = 0; i < tarefasOrdenadas.length; i++) {
                const t         = tarefasOrdenadas[i]
                const kt        = KANBAN_MAP[t.status_kanban] || { label: t.status_kanban }
                const pctT      = t.status_kanban === 'concluido' ? 100 : Math.min(100, Number(t.progresso_pct) || 0)
                const atrasadaT = t.status_kanban !== 'concluido' && t.data_fim && t.data_fim < hojeISO
                const stBadgeClr = STATUS_COR_HEADER[t.status_kanban] || '#94a3b8'
                const sistCor   = t.sistema_nome ? (sistemaCorMap[t.sistema_nome] || '#1e293b') : null
                const sistTxt   = t.sistema_nome ? (sistemaCorTextoMap[t.sistema_nome] || getTextColor(sistCor)) : null
                const deptoArea = [p.departamento_nome, t.area_nome].filter(Boolean).join(' / ') || ''

                // Célula Sistema separada (badge colorido)
                const sistemaCell = t.sistema_nome
                  ? `<div><span style="display:inline-block;background:${sistCor};color:${sistTxt};padding:2px 5px;border-radius:3px;font-size:8px;font-weight:700;white-space:nowrap;vertical-align:middle">${t.sistema_nome}</span></div>`
                  : `<div style="color:#cbd5e1;font-size:9px">—</div>`

                // Célula Depto/Área separada
                const deptoCell = deptoArea
                  ? `<div style="font-size:8px;color:#64748b;line-height:1.35;word-break:break-word">${deptoArea}</div>`
                  : `<div style="color:#cbd5e1;font-size:9px">—</div>`

                // % sem barra, sem quebra de linha
                const pctText = `<span style="font-size:8px;font-weight:700;color:${pctT >= 100 ? '#0f766e' : '#64748b'};white-space:nowrap">${pctT}%</span>`

                const taskRow = document.createElement('div')
                taskRow.style.cssText = `display:grid;grid-template-columns:${TASK_COLS};padding:6px 6px 6px 10px;border-bottom:1px solid #f0f4f8;background:${atrasadaT ? '#fff5f5' : (i % 2 === 0 ? '#ffffff' : '#f8fafc')};align-items:start;font-size:10px;`
                taskRow.innerHTML = `
                  <div style="text-align:center;padding-top:1px">
                    ${t.etapa != null
                      ? `<span style="display:inline-block;width:18px;height:18px;border-radius:50%;font-size:9px;font-weight:700;background:${t.status_kanban === 'em_andamento' ? '#f97316' : '#e0e7ff'};color:${t.status_kanban === 'em_andamento' ? '#fff' : '#3730a3'};text-align:center;line-height:18px">${t.etapa}</span>`
                      : '<span style="color:#cbd5e1">—</span>'}
                  </div>
                  <div style="color:#1e293b;font-weight:500;padding-right:6px;min-width:0;word-break:break-word;overflow-wrap:break-word;line-height:1.45">${t.nome}</div>
                  ${sistemaCell}
                  ${deptoCell}
                  <div style="color:#475569;line-height:1.4;font-size:10px;word-break:break-word">${t.responsavel_nome || '<span style="color:#cbd5e1">—</span>'}</div>
                  <div style="text-align:center;padding-top:1px">
                    <span style="display:inline-block;background:${stBadgeClr};color:white;padding:2px 6px;border-radius:3px;font-size:8px;font-weight:700;white-space:nowrap;vertical-align:middle">${kt.label || t.status_kanban}</span>
                  </div>
                  <div style="text-align:center;padding-top:3px">${pctText}</div>
                  <div style="text-align:center;color:#64748b;font-size:9px;padding-top:2px">${t.data_inicio ? fmtData(t.data_inicio) : '<span style="color:#cbd5e1">—</span>'}</div>
                  <div style="text-align:center;font-size:9px;padding-top:2px;color:${atrasadaT ? '#ef4444' : '#64748b'};font-weight:${atrasadaT ? '700' : '400'}">${t.data_fim ? fmtData(t.data_fim) : '<span style="color:#cbd5e1">—</span>'}</div>
                `
                taskBlock.appendChild(taskRow)
              }
              wrap.appendChild(taskBlock)
            }
          }
        }
      }
      // Após montar o DOM, mede posições Y de cada elemento antes de renderizar
      document.body.appendChild(wrap)
      const wrapTop  = wrap.getBoundingClientRect().top
      const SCALE    = 1.5
      const statusYs = statusGroupEls.map(el =>
        Math.round((el.getBoundingClientRect().top - wrapTop) * SCALE)
      )
      const projYs = projHeaderEls.map(el =>
        Math.round((el.getBoundingClientRect().top - wrapTop) * SCALE)
      )

      let canvas
      try {
        canvas = await html2canvas(wrap, { scale: SCALE, useCORS: true, backgroundColor: '#ffffff', logging: false, width: WRAP_W })
      } finally {
        document.body.removeChild(wrap)
      }

      // Dimensões PDF A4 landscape com margens de 10 mm em todos os lados
      const PAGE_W_MM = 297
      const PAGE_H_MM = 210
      const MARGIN_MM = 10
      const CONTENT_W = PAGE_W_MM - 2 * MARGIN_MM     // 277 mm de largura útil
      const mmPerPx   = CONTENT_W / canvas.width       // mm por pixel do canvas
      const pageHpx   = Math.floor((PAGE_H_MM - 2 * MARGIN_MM) / mmPerPx)

      // ── Corte inteligente de páginas ────────────────────────────────
      // • Grupos de status sempre começam numa nova página (corte mandatório)
      // • Projetos não são cortados ao meio (corte preferencial nos últimos 35%)
      const slices = []
      let cur = 0
      while (cur < canvas.height) {
        const ideal = cur + pageHpx
        if (ideal >= canvas.height) { slices.push({ start: cur, end: canvas.height }); break }

        // Status group dentro desta página → corta antes dele (ignora primeiros 25%)
        const minSt  = cur + Math.floor(pageHpx * 0.25)
        const nextSt = statusYs.find(y => y >= minSt && y <= ideal)
        if (nextSt != null) { slices.push({ start: cur, end: nextSt }); cur = nextSt; continue }

        // Projeto que começa nos últimos 35% → corta antes dele
        const lookback  = cur + Math.floor(pageHpx * 0.65)
        const lastProj  = projYs.filter(y => y >= lookback && y <= ideal).pop()
        if (lastProj != null) { slices.push({ start: cur, end: lastProj }); cur = lastProj; continue }

        slices.push({ start: cur, end: ideal }); cur = ideal
      }

      const pdf    = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
      const datStr = new Date().toLocaleString('pt-BR')
      for (let pg = 0; pg < slices.length; pg++) {
        if (pg > 0) pdf.addPage('a4', 'landscape')
        const { start, end } = slices[pg]
        const sliceH  = end - start
        const pgCanvas = document.createElement('canvas')
        pgCanvas.width  = canvas.width
        pgCanvas.height = sliceH
        pgCanvas.getContext('2d').drawImage(canvas, 0, start, canvas.width, sliceH, 0, 0, canvas.width, sliceH)
        const imgHmm = Math.round(sliceH * mmPerPx)
        pdf.addImage(pgCanvas.toDataURL('image/jpeg', 0.92), 'JPEG', MARGIN_MM, MARGIN_MM, CONTENT_W, imgHmm)
        // Rodapé em todas as páginas (texto direto no PDF, fora da imagem)
        pdf.setFontSize(7)
        pdf.setTextColor(148, 163, 184)
        pdf.text(`Portal de Gestão — ${datStr}`, MARGIN_MM, PAGE_H_MM - 4)
        pdf.text(`${pg + 1} / ${slices.length}`, PAGE_W_MM / 2, PAGE_H_MM - 4, { align: 'center' })
        pdf.text('Confidencial', PAGE_W_MM - MARGIN_MM, PAGE_H_MM - 4, { align: 'right' })
      }

      const sufixo = filtroDepto ? ` - ${filtroDepto}` : ''
      pdf.save(`Gestão de Projetos${sufixo}.pdf`)
    } catch (err) {
      console.error('Erro ao gerar PDF:', err)
    } finally {
      setGerandoPDF(false)
    }
  }

  const handleExpandirTodos = async () => {
    const todosDeptos = [...new Set(dadosFiltrados.map(p => p.departamento_nome || 'Sem Departamento'))]
    setDeptosExpandidos(new Set(todosDeptos))
    setStatusesRecolhidos(new Set())
    const ids = dadosFiltrados.map(p => p.id)
    setExpandidos(new Set(ids))
    await carregarTarefasDe(ids)
  }

  // busca as tarefas dos projetos que ainda não estão no cache da tela
  const carregarTarefasDe = async (ids) => {
    const idsParaCarregar = ids.filter(id => {
      const c = tarefasPorProjeto[id]
      if (!c) return true
      const valido = c.some(t => t.proj_deliberacoes !== undefined)
      if (valido) prePopularDelibs(c)
      return !valido
    })
    await Promise.all(idsParaCarregar.map(async id => {
      setCarregandoTarefas(prev => new Set(prev).add(id))
      try {
        const tarefas = await apiService.getTarefas(id)
        setTarefasPorProjeto(prev => ({ ...prev, [id]: tarefas }))
        prePopularDelibs(tarefas)
      } catch { }
      finally {
        setCarregandoTarefas(prev => { const s = new Set(prev); s.delete(id); return s })
      }
    }))
  }

  // Busca: abre sozinha os departamentos/status com resultado, os projetos achados por uma tarefa e os comentários
  // achados. Ao limpar a busca, a lista volta a ficar aberta/recolhida como estava antes.
  const antesDaBuscaRef = useRef(null)
  useEffect(() => {
    if (filtroBusca.length < 2) {
      const antes = antesDaBuscaRef.current
      if (!filtroBusca && antes) {
        setDeptosExpandidos(antes.deptos); setStatusesRecolhidos(antes.statuses)
        setExpandidos(antes.expandidos); setDeliberacoesExpandidas(antes.delibs)
        antesDaBuscaRef.current = null
      }
      return
    }
    const timer = setTimeout(() => {
      if (!antesDaBuscaRef.current) antesDaBuscaRef.current = { deptos: deptosExpandidos, statuses: statusesRecolhidos, expandidos, delibs: deliberacoesExpandidas }
      const porTarefa = dadosFiltrados.filter(p => !projetoContem(p, filtroBusca))
      setDeptosExpandidos(new Set(dadosFiltrados.map(p => p.departamento_nome || 'Sem Departamento')))
      setStatusesRecolhidos(new Set())
      setExpandidos(new Set(porTarefa.map(p => p.id)))
      setDeliberacoesExpandidas(new Set(porTarefa.flatMap(p => p.proj_tarefas || [])
        .filter(t => (t.proj_deliberacoes || []).some(c => comentarioContem(c, filtroBusca))).map(t => t.id)))
      carregarTarefasDe(porTarefa.map(p => p.id))
    }, 300)
    return () => clearTimeout(timer)
  }, [filtroBusca]) // eslint-disable-line react-hooks/exhaustive-deps

  const prePopularDelibs = (tarefas) => {
    setDeliberacoesPorTarefa(prev => {
      const next = { ...prev }
      tarefas.forEach(t => { if (t.id && !next[t.id] && t.proj_deliberacoes?.length) next[t.id] = t.proj_deliberacoes })
      return next
    })
  }

  const toggleDepto = (depto) => setDeptosExpandidos(prev => {
    const next = new Set(prev)
    next.has(depto) ? next.delete(depto) : next.add(depto)
    return next
  })

  const toggleStatus = (st) => setStatusesRecolhidos(prev => {
    const next = new Set(prev)
    next.has(st) ? next.delete(st) : next.add(st)
    return next
  })

  const toggleExpandir = async (projetoId) => {
    const novoSet = new Set(expandidos)
    if (novoSet.has(projetoId)) {
      novoSet.delete(projetoId)
      setExpandidos(novoSet)
      return
    }
    novoSet.add(projetoId)
    setExpandidos(novoSet)
    const cached = tarefasPorProjeto[projetoId]
    // Cache sem proj_deliberacoes = stale (carregado antes do fix) → recarregar
    const cacheValido = cached && cached.some(t => t.proj_deliberacoes !== undefined)
    if (cacheValido) { prePopularDelibs(cached); return }
    setCarregandoTarefas(prev => new Set(prev).add(projetoId))
    try {
      const tarefas = await apiService.getTarefas(projetoId)
      setTarefasPorProjeto(prev => ({ ...prev, [projetoId]: tarefas }))
      prePopularDelibs(tarefas)
    } catch { /* silencioso */ }
    finally {
      setCarregandoTarefas(prev => { const s = new Set(prev); s.delete(projetoId); return s })
    }
  }

  const confirmarExcluir = (item) => { setIdExcluir(item.id); setNomeExcluir(item.nome); setModalExcluir(true) }
  const handleExcluir = async () => {
    try { await apiService.deleteProjeto(idExcluir); await loadData(filtros) }
    catch (err) { alert('Erro ao excluir: ' + (err.message || String(err))) }
    finally { setModalExcluir(false) }
  }

  const [duplicando, setDuplicando] = useState(null) // id do projeto sendo duplicado

  const duplicarProjeto = async (p) => {
    if (duplicando) return
    setDuplicando(p.id)
    try {
      // Busca dados completos do projeto e tarefas
      const [projetoOriginal, tarefasOriginais] = await Promise.all([
        apiService.getProjetoById(p.id),
        apiService.getTarefas(p.id),
      ])
      // Cria cópia do projeto (remove campos gerados pelo banco). Pedido do usuário (16/11/2026): a cópia
      // nasce com as datas de início e término limpas e tudo em Mapeado (projeto e tarefas).
      const { id: _id, criado_em: _ce, atualizado_em: _ae, criado_por: _cp, ...dadosProjeto } = projetoOriginal
      const novoProjeto = await apiService.createProjeto({
        ...dadosProjeto,
        nome: `Cópia de ${projetoOriginal.nome}`,
        status: 'mapeado',
        data_inicio: null,
        data_fim_prevista: null,
        data_fim_real: null,
      }, user?.email)
      // Cria cada tarefa na cópia (preserva os demais campos; datas limpas, status Mapeado, progresso zerado)
      await Promise.all(
        tarefasOriginais.map(({ id: _tid, criado_em: _tce, atualizado_em: _tae, proj_deliberacoes: _del, ...dadosTarefa }) =>
          apiService.createTarefa({
            ...dadosTarefa,
            projeto_id: novoProjeto.id,
            data_inicio: null,
            data_fim: null,
            status_kanban: 'mapeado',
            progresso_pct: 0,
          })
        )
      )
      await loadData(filtros)
    } catch (err) {
      alert('Erro ao duplicar: ' + (err.message || String(err)))
    } finally {
      setDuplicando(null)
    }
  }




  const abrirEditTarefa = async (t) => {
    try {
      const [tfs, deps, emps] = await Promise.all([
        apiService.getTarefas(t.projeto_id),
        apiService.getDependencias(t.projeto_id),
        apiService.getProjEmpresas(),
      ])
      const tarefa = tfs.find(x => x.id === t.id) || t
      setModalTarefaForm({ projetoId: t.projeto_id, tarefa, tarefas: tfs, deps, empresas: emps.filter(e => e.ativo !== false) })
    } catch (err) { alert('Erro ao abrir tarefa: ' + (err.message || String(err))) }
  }

  const aposSalvarTarefa = async (projetoId) => {
    setModalTarefaForm(null)
    try {
      const tarefas = await apiService.getTarefas(projetoId)
      setTarefasPorProjeto(prev => ({ ...prev, [projetoId]: tarefas }))
    } catch { /* silencioso */ }
  }
  const handleExcluirTarefa = async () => {
    try {
      await apiService.deleteTarefa(modalExcluirTarefa.id)
      const tarefas = await apiService.getTarefas(modalExcluirTarefa.projeto_id)
      setTarefasPorProjeto(prev => ({ ...prev, [modalExcluirTarefa.projeto_id]: tarefas }))
      setModalExcluirTarefa(null)
    } catch (err) { alert('Erro ao excluir: ' + (err.message || String(err))) }
  }

  const toggleDeliberacoes = async (tarefaId) => {
    const novo = new Set(deliberacoesExpandidas)
    if (novo.has(tarefaId)) { novo.delete(tarefaId); setDeliberacoesExpandidas(novo); return }
    novo.add(tarefaId)
    setDeliberacoesExpandidas(novo)
    if (deliberacoesPorTarefa[tarefaId]) return
    try {
      const rows = await apiService.getDeliberacoes(tarefaId)
      setDeliberacoesPorTarefa(prev => ({ ...prev, [tarefaId]: rows }))
    } catch { /* silencioso */ }
  }

  const handleAddDelib = async (tarefaId) => {
    const form = novaDelib[tarefaId] || { data: hoje2, texto: '' }
    if (!form.texto.trim()) return
    try {
      await apiService.createDeliberacao(tarefaId, form.data || hoje2, form.texto.trim(), user?.email)
      const rows = await apiService.getDeliberacoes(tarefaId)
      setDeliberacoesPorTarefa(prev => ({ ...prev, [tarefaId]: rows }))
      setNovaDelib(prev => ({ ...prev, [tarefaId]: { data: hoje2, texto: '' } }))
      await perguntarAvisoDeliberacao(tarefaId, { data: form.data || hoje2, texto: form.texto.trim() })
    } catch (err) { alert('Erro: ' + (err.message || String(err))) }
  }

  const handleDeleteDelib = async (deliberId, tarefaId) => {
    try {
      await apiService.deleteDeliberacao(deliberId)
      setDeliberacoesPorTarefa(prev => ({
        ...prev,
        [tarefaId]: prev[tarefaId].filter(d => d.id !== deliberId),
      }))
    } catch (err) { alert('Erro: ' + (err.message || String(err))) }
  }

  const handleConcluirTarefa = async () => {
    if (!modalConcluir || modalConcluir.salvando) return
    const { tarefa, dataFim, deliberacao } = modalConcluir
    setModalConcluir(prev => ({ ...prev, salvando: true }))
    try {
      await apiService.updateTarefa(tarefa.id, {
        nome:             tarefa.nome,
        area_nome:        tarefa.area_nome        || null,
        fase_nome:        tarefa.fase_nome        || null,
        status_kanban:    'concluido',
        progresso_pct:    100,
        data_inicio:      tarefa.data_inicio      || null,
        data_fim:         dataFim                 || null,
        sistema_nome:     tarefa.sistema_nome     || null,
        responsavel_nome: tarefa.responsavel_nome || null,
      })
      const delib = await gravarDeliberacaoConclusao(tarefa.id, deliberacao, user?.email)
      setModalConcluir(null)
      const tarefasAtualizadas = await apiService.getTarefas(tarefa.projeto_id)
      setTarefasPorProjeto(prev => ({ ...prev, [tarefa.projeto_id]: tarefasAtualizadas }))
      if (delib) {
        const rows = await apiService.getDeliberacoes(tarefa.id)
        setDeliberacoesPorTarefa(prev => ({ ...prev, [tarefa.id]: rows }))
      }
      loadData(filtros, true)
      await perguntarAvisoTarefaConcluida(tarefa.id, delib)
    } catch (err) { setModalConcluir(prev => prev && { ...prev, salvando: false }); alert('Erro: ' + (err.message || String(err))) }
  }

  const handleUpdateDelib = async () => {
    if (!editandoDelib || !editandoDelib.texto.trim()) return
    try {
      await apiService.updateDeliberacao(editandoDelib.id, editandoDelib.data, editandoDelib.texto.trim())
      const rows = await apiService.getDeliberacoes(editandoDelib.tarefaId)
      setDeliberacoesPorTarefa(prev => ({ ...prev, [editandoDelib.tarefaId]: rows }))
      setEditandoDelib(null)
    } catch (err) { alert('Erro: ' + (err.message || String(err))) }
  }

  if (error) return (
    <div className="p-6">
      <div className="bg-yellow-50 border border-yellow-200 rounded p-4 text-sm">{error}
        <button onClick={() => loadData(filtros)} className="ml-4 bg-blue-600 text-white px-3 py-1 rounded text-xs">Tentar novamente</button>
      </div>
    </div>
  )

  return (
    <div className="p-6 space-y-5 max-w-screen-2xl">

      {/* CABEÇALHO */}
      <div className="space-y-3">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-indigo-600 rounded-lg shrink-0">
              <FolderKanban className="h-4 w-4 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">Gestão de Projetos</h1>
              <p className="text-xs text-slate-500">Controle de tarefas, cronograma e quadro Kanban dos projetos.</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canVerTodos && (
              <button
                onClick={() => setModoVerTodos(!modoVerTodos)}
                className={`flex items-center gap-2 text-xs font-semibold px-3 py-2 rounded-md shadow-sm border transition-colors ${
                  modoVerTodos
                    ? 'bg-amber-50 border-amber-300 text-amber-700 hover:bg-amber-100'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Eye className="h-4 w-4" />
                {modoVerTodos ? 'Meus Projetos' : 'Ver Todos os Projetos'}
              </button>
            )}
            {canCriar && (
              <button
                onClick={() => navigate('/projetos/novo')}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-2 rounded-md shadow-sm transition-colors"
              >
                <Plus className="h-4 w-4" /> Novo Projeto
              </button>
            )}
            {/* sempre visível: Salvar PDF é livre para todos */}
              <div className="relative">
                <button
                  onClick={e => {
                    if (menuGear) { setMenuGear(false); return }
                    const rect = e.currentTarget.getBoundingClientRect()
                    setMenuGearPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right })
                    setMenuGear(true)
                  }}
                  className="flex items-center gap-1 px-2.5 py-2 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold rounded-md shadow-sm border border-slate-200 transition-colors"
                  title={gerandoPDF ? 'Gerando PDF...' : 'Ações'}
                >
                  {gerandoPDF ? <Loader2 className="h-4 w-4 animate-spin" /> : <Settings className="h-4 w-4" />}
                </button>
                {menuGear && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setMenuGear(false)} />
                    <div
                      className="fixed z-50 bg-white border border-slate-200 rounded-lg shadow-xl py-1 w-52"
                      style={{ top: menuGearPos.top, right: menuGearPos.right }}
                    >
                      <button
                        onClick={() => { setMenuGear(false); handleSalvarPDF() }}
                        disabled={gerandoPDF || dadosFiltrados.length === 0}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <FileText className="h-3.5 w-3.5 text-red-600 shrink-0" />
                        {gerandoPDF ? 'Gerando PDF...' : 'Salvar PDF'}
                      </button>
                      {canCriar && (
                        <>
                          <div className="my-1 border-t border-slate-100" />
                          <button
                            onClick={() => { baixarModeloExcel(); setMenuGear(false) }}
                            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                          >
                            <FileSpreadsheet className="h-3.5 w-3.5 text-green-600 shrink-0" />
                            Baixar Modelo Projeto
                          </button>
                          <button
                            onClick={() => { setModalImportar(true); setMenuGear(false) }}
                            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                          >
                            <Download className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                            Importar Projeto
                          </button>
                        </>
                      )}
                      {canEnviarAvisos && (
                        <>
                          <div className="my-1 border-t border-slate-100" />
                          <button
                            onClick={() => { setMenuGear(false); setModalAvisos(true) }}
                            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                          >
                            <BellRing className="h-3.5 w-3.5 text-red-500 shrink-0" />
                            Enviar avisos agora
                          </button>
                        </>
                      )}
                      {cadastrosGear.length > 0 && (
                        <>
                          <div className="my-1 border-t border-slate-100" />
                          <div className="px-3 pt-1 pb-0.5 text-[10px] font-semibold text-slate-400 uppercase">Cadastros</div>
                          {cadastrosGear.map(c => {
                            const Icone = c.icon
                            return (
                              <button
                                key={c.path}
                                onClick={() => { setMenuGear(false); setCadastroAberto(c.path) }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50"
                              >
                                <Icone className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                                {c.label}
                              </button>
                            )
                          })}
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
          </div>
        </div>
        <div className="flex items-start justify-between gap-3">
          <ProjetosNav />
          <FiltrosCompactBar />
        </div>
        {modalAvisos && <EnviarAvisosModal onClose={() => setModalAvisos(false)} />}
        {CadastroTela && (
          <>
            {/* fundo separado: backdrop-filter num ancestral prenderia os modais internos (position: fixed) da tela de cadastro */}
            <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40" onClick={() => setCadastroAberto(null)} />
            {/* centralizado por flex (sem transform, que também prenderia os modais internos) */}
            <div className="fixed inset-0 z-40 flex items-center justify-center pointer-events-none">
            <div className="relative pointer-events-auto w-[820px] max-w-[95vw] max-h-[88vh] overflow-y-auto bg-slate-50 rounded-lg border border-slate-200 shadow-2xl">
              <button
                onClick={() => setCadastroAberto(null)}
                className="absolute top-3 right-3 z-10 p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                title="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="pr-8">
                <CadastroTela />
              </div>
            </div>
            </div>
          </>
        )}
        <ProjetosFiltrosPanel projetos={dados} showTrigger={false} comBusca />
      </div>

      {modoVerTodos && (
        <div className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-xs font-semibold">
          <Eye className="h-3.5 w-3.5 text-amber-500 shrink-0" />
          Visualização geral — exibindo todos os projetos do seu departamento. Edições bloqueadas.
          <button onClick={() => setModoVerTodos(false)} className="ml-auto text-amber-600 hover:text-amber-800 font-bold underline underline-offset-2">
            Voltar para Meus Projetos
          </button>
        </div>
      )}

      {/* CARDS KPI — Projetos por status */}
      {(() => {
        const projCards = Object.entries(STATUS_CARD_CONFIG)
          .map(([status, cfg]) => ({ status, cfg, count: dadosGlobal.filter(p => p.status === status).length }))
        projCards.push({
          status: '__total__',
          cfg: { label: 'Total Projetos', icon: Layers, st: { bg:'bg-slate-50', border:'border-slate-200', ring:'ring-slate-300', icoBg:'bg-slate-100', icoTxt:'text-slate-500', numTxt:'text-slate-800', labelTxt:'text-slate-400' } },
          count: dadosGlobal.length,
        })
        return (
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${projCards.length}, 1fr)`, gap: '10px' }}>
            {projCards.map(c => (
              <CardKpi key={c.status} icon={c.cfg.icon} label={c.cfg.label} count={c.count}
                ativo={filtroCardProjetos.has(c.status)}
                onClick={() => {
                  if (c.status === '__total__') { setFiltroCardProjetos(new Set()); setFiltroCards(new Set()); setFiltroAtrasadas(false); setFiltroHoje(false) }
                  else setFiltroCardProjetos(prev => { const s = new Set(prev); s.has(c.status) ? s.delete(c.status) : s.add(c.status); return s })
                }}
                st={c.cfg.st} />
            ))}
          </div>
        )
      })()}

      {/* CARDS KPI — status de tarefas */}
      {(() => {
        const countTarefas = (status) => dadosGlobal.reduce((s, p) => s + (p.proj_tarefas || []).filter(t => t.status_kanban === status).length, 0)
        const cards = ['mapeado', 'programado', 'em_andamento', 'pausado', 'concluido'].map(status => ({
          key: status, cfg: STATUS_CARD_CONFIG[status], count: countTarefas(status),
        }))
        const totalTarefas = dadosGlobal.reduce((s, p) => s + (p.proj_tarefas || []).length, 0)
        return (
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cards.length + 1}, 1fr)`, gap: '10px' }}>
            {cards.map(c => (
              <CardKpi key={c.key} icon={c.cfg.icon} label={c.cfg.label} count={c.count}
                ativo={filtroCards.has(c.key)}
                onClick={() => setFiltroCards(prev => { const s = new Set(prev); s.has(c.key) ? s.delete(c.key) : s.add(c.key); return s })}
                st={c.cfg.st} />
            ))}
            <CardKpi key="total" icon={Layers} label="Total Tarefas" count={totalTarefas} ativo={false}
              onClick={() => setFiltroCards(new Set())}
              st={{ bg:'bg-slate-50', border:'border-slate-200', ring:'ring-slate-300', icoBg:'bg-slate-100', icoTxt:'text-slate-500', numTxt:'text-slate-800', labelTxt:'text-slate-400' }} />
          </div>
        )
      })()}

      {/* TABELA */}
      <div ref={tableRef} className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto custom-scrollbar-light">
        {!loading && dadosFiltrados.length > 0 && (() => {
          const todosDeptos = [...new Set(dadosFiltrados.map(p => p.departamento_nome || 'Sem Departamento'))]
          const anyDeptoExp  = deptosExpandidos.size > 0
          const anyStatusExp = statusesRecolhidos.size === 0   // true = status abertos
          const anyTarefaExp = anyExpanded

          // próxima ação de expandir em cascata
          const proximoExpandir = !anyDeptoExp
            ? { label: 'Expandir departamentos', fn: () => setDeptosExpandidos(new Set(todosDeptos)) }
            : !anyStatusExp
              ? { label: 'Expandir status',        fn: () => setStatusesRecolhidos(new Set()) }
              : !anyTarefaExp
                ? { label: 'Expandir projetos',     fn: handleExpandirTodos }
                : null

          // próxima ação de recolher em cascata (inverso)
          const proximoRecolher = anyTarefaExp
            ? { label: 'Recolher projetos',      fn: () => setExpandidos(new Set()) }
            : anyStatusExp && anyDeptoExp
              ? { label: 'Recolher status',        fn: () => setStatusesRecolhidos(new Set(STATUS_ORDER)) }
              : anyDeptoExp
                ? { label: 'Recolher departamentos', fn: () => setDeptosExpandidos(new Set()) }
                : null

          const btnBase = 'flex items-center gap-1 text-[11px] font-semibold transition-colors'
          const btnOn  = btnBase + ' text-blue-600 hover:text-blue-700'
          const btnOff = btnBase + ' text-slate-300 cursor-default'
          return (
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100 bg-slate-50/50">
              <span className="text-[11px] text-slate-400 font-medium">
                {dadosFiltrados.length} projeto{dadosFiltrados.length !== 1 ? 's' : ''}
                {expandidos.size > 0 && ` · ${expandidos.size} expandido${expandidos.size !== 1 ? 's' : ''}`}
              </span>
              <div className="flex items-center gap-4">
                {/* Botão 1 — Expandir/Recolher tudo */}
                <button
                  onClick={anyDeptoExp ? handleRecolherTodos : handleExpandirTodos}
                  className={btnOn}
                >
                  {anyDeptoExp
                    ? <><ChevronDown className="h-3.5 w-3.5" /> Recolher tudo</>
                    : <><ChevronRight className="h-3.5 w-3.5" /> Expandir tudo</>
                  }
                </button>
                <span className="text-slate-200">|</span>
                {/* Botão 2 — Expandir por nível (label muda conforme estado) */}
                <button
                  onClick={proximoExpandir?.fn}
                  disabled={!proximoExpandir}
                  className={proximoExpandir ? btnOn : btnOff}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                  {proximoExpandir?.label ?? 'Expandir nível'}
                </button>
                <span className="text-slate-200">|</span>
                {/* Botão 3 — Recolher por nível (label muda conforme estado) */}
                <button
                  onClick={proximoRecolher?.fn}
                  disabled={!proximoRecolher}
                  className={proximoRecolher ? btnOn : btnOff}
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                  {proximoRecolher?.label ?? 'Recolher nível'}
                </button>
              </div>
            </div>
          )
        })()}
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-400">Carregando...</div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead></thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
              {dadosFiltrados.length === 0 ? (
                <tr><td colSpan={9} className="p-10 text-center text-slate-400">Nenhum projeto encontrado.</td></tr>
              ) : dadosPorDeptoFlat.map((p, pi) => {
                const depto = p.departamento_nome || 'Sem Departamento'
                const prevDepto = pi > 0 ? (dadosPorDeptoFlat[pi - 1].departamento_nome || 'Sem Departamento') : null
                const isNewDepto = depto !== prevDepto
                const deptoExpandido = deptosExpandidos.has(depto)
                const { count: deptoCount, totalTarefas, resps } = deptInfoMap[depto]
                if (!deptoExpandido && !isNewDepto) return null
                if (!deptoExpandido) return (
                  <tr key={`depto-${depto}`} className="cursor-pointer select-none" onClick={() => toggleDepto(depto)}>
                    <td colSpan={9}>
                      <div className="bg-slate-700 text-white px-5 py-3 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="opacity-60"><ChevronRight className="h-4 w-4" /></span>
                          <span className="text-sm font-bold uppercase tracking-widest shrink-0">{depto}</span>
                          {resps.length > 0 && <span className="text-xs opacity-75 font-medium hidden sm:inline">Responsável Geral: <span className="font-semibold opacity-100">{resps.join(' · ')}</span></span>}
                        </div>
                        <span className="text-xs opacity-80 font-medium shrink-0">{deptoCount} projeto{deptoCount !== 1 ? 's' : ''} · {totalTarefas} tarefa{totalTarefas !== 1 ? 's' : ''}</span>
                      </div>
                    </td>
                  </tr>
                )
                const pStatus = p.status
                const isNewStatus = isNewDepto || (pi > 0 && dadosPorDeptoFlat[pi - 1].status !== pStatus)
                const statusRecolhido = statusesRecolhidos.has(pStatus)
                const statusCount = statusInfoMap[`${depto}__${pStatus}`] || 0
                const statusLabel = STATUS_MAP[pStatus]?.label || pStatus
                const statusCor = STATUS_COR_HEADER[pStatus] || '#94a3b8'
                if (statusRecolhido && !isNewStatus) return null
                if (statusRecolhido && isNewStatus && !isNewDepto) return (
                  <tr key={`status-${depto}-${pStatus}`} className="cursor-pointer select-none" onClick={() => toggleStatus(pStatus)}>
                    <td colSpan={9}>
                      <div style={{ backgroundColor: statusCor }} className="px-5 py-2 flex items-center gap-2">
                        <span className="text-white/70"><ChevronRight className="h-3.5 w-3.5" /></span>
                        <span className="text-xs font-bold uppercase tracking-widest text-white">{statusLabel}</span>
                        <span className="text-xs text-white/75 font-medium">· {statusCount} projeto{statusCount !== 1 ? 's' : ''}</span>
                      </div>
                    </td>
                  </tr>
                )
                if (statusRecolhido && isNewStatus && isNewDepto) return (
                  <React.Fragment key={`deptstatus-${depto}-${pStatus}`}>
                    <tr className="cursor-pointer select-none" onClick={() => toggleDepto(depto)}>
                      <td colSpan={9} className={pi > 0 ? 'pt-1' : ''}>
                        <div className="bg-slate-700 text-white px-5 py-3 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="opacity-60"><ChevronDown className="h-4 w-4" /></span>
                            <span className="text-sm font-bold uppercase tracking-widest shrink-0">{depto}</span>
                            {resps.length > 0 && <span className="text-xs opacity-75 font-medium hidden sm:inline">Responsável Geral: <span className="font-semibold opacity-100">{resps.join(' · ')}</span></span>}
                          </div>
                          <span className="text-xs opacity-80 font-medium shrink-0">{deptoCount} projeto{deptoCount !== 1 ? 's' : ''} · {totalTarefas} tarefa{totalTarefas !== 1 ? 's' : ''}</span>
                        </div>
                      </td>
                    </tr>
                    <tr className="cursor-pointer select-none" onClick={() => toggleStatus(pStatus)}>
                      <td colSpan={9}>
                        <div style={{ backgroundColor: statusCor }} className="px-5 py-2 flex items-center gap-2">
                          <span className="text-white/70"><ChevronRight className="h-3.5 w-3.5" /></span>
                          <span className="text-xs font-bold uppercase tracking-widest text-white">{statusLabel}</span>
                          <span className="text-xs text-white/75 font-medium">· {statusCount} projeto{statusCount !== 1 ? 's' : ''}</span>
                        </div>
                      </td>
                    </tr>
                  </React.Fragment>
                )
                const atrasado = isAtrasado(p)
                const expandido = expandidos.has(p.id)
                const tsDatas = p.proj_tarefas || []
                const dataInicioMin = [...tsDatas.map(t => t.data_inicio).filter(Boolean)].sort()[0] || null
                const dataFimMax = getDataFimMax(p)
                const carregando = carregandoTarefas.has(p.id)
                const isAtrasadaTarefa = (t) => t.status_kanban !== 'concluido' && t.data_fim && t.data_fim < hojeISO
                const isHojeTarefa    = (t) => t.status_kanban !== 'concluido' && t.data_fim === hojeISO
                // projeto achado pelo próprio nome/responsável mostra todas as tarefas; senão, só as que contêm a busca
                const soAchadas = !!filtroBusca && !projetoContem(p, filtroBusca)
                const tarefas = [...(tarefasPorProjeto[p.id] || [])]
                  .filter(t => !soAchadas || tarefaContem(t, filtroBusca))
                  .filter(t => (filtroCards.size === 0 || filtroCards.has(t.status_kanban)) && (!filtroAtrasadas || isAtrasadaTarefa(t)) && (!filtroRespTarefa || (t.responsavel_nome || '') === filtroRespTarefa) && (!filtroFase || (t.fase_nome || '') === filtroFase) && (!filtroSistema || (t.sistema_nome || '') === filtroSistema))
                  .sort((a, b) => {
                    const ea = a.etapa ?? 9999; const eb = b.etapa ?? 9999
                    if (ea !== eb) return ea - eb
                    const da = a.data_inicio || '9999-99-99'; const db = b.data_inicio || '9999-99-99'
                    return da < db ? -1 : da > db ? 1 : 0
                  })
                return (
                  <React.Fragment key={p.id}>
                    {isNewDepto && (
                      <tr className="cursor-pointer select-none" onClick={() => toggleDepto(depto)}>
                        <td colSpan={9} className={pi > 0 ? 'pt-1' : ''}>
                          <div className="bg-slate-700 text-white px-5 py-3 flex items-center justify-between gap-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="opacity-60">{deptoExpandido ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</span>
                              <span className="text-sm font-bold uppercase tracking-widest shrink-0">{depto}</span>
                              {resps.length > 0 && <span className="text-xs opacity-75 font-medium hidden sm:inline">Responsável Geral: <span className="font-semibold opacity-100">{resps.join(' · ')}</span></span>}
                            </div>
                            <span className="text-xs opacity-80 font-medium shrink-0">{deptoCount} projeto{deptoCount !== 1 ? 's' : ''} · {totalTarefas} tarefa{totalTarefas !== 1 ? 's' : ''}</span>
                          </div>
                        </td>
                      </tr>
                    )}
                    {isNewStatus && (
                      <tr className="cursor-pointer select-none" onClick={() => toggleStatus(pStatus)}>
                        <td colSpan={9}>
                          <div style={{ backgroundColor: statusCor }} className="px-5 py-2 flex items-center gap-2">
                            <span className="text-white/70"><ChevronDown className="h-3.5 w-3.5" /></span>
                            <span className="text-xs font-bold uppercase tracking-widest text-white">{statusLabel}</span>
                            <span className="text-xs text-white/75 font-medium">· {statusCount} projeto{statusCount !== 1 ? 's' : ''}</span>
                          </div>
                        </td>
                      </tr>
                    )}
                    {isNewStatus && (
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                        {[
                          { campo: 'titulo',       label: 'Título / Tarefa / Comentários', style: { minWidth: '360px' } },
                          { campo: 'unidade',      label: 'Empresa / Unidade' },
                          { campo: 'depto',        label: 'Departamento / Área' },
                          { campo: 'sistemas',     label: 'Sistemas', style: { minWidth: '160px' } },
                          { campo: 'resp_projeto', label: 'Resp. Projeto' },
                          { campo: 'conclusao',    label: '% Conclusão' },
                          { campo: 'data_inicio',  label: 'Data Início' },
                          { campo: 'data_fim',     label: 'Data Término' },
                        ].map(({ campo, label, style }) => {
                          const idx = sortConfig.findIndex(k => k.campo === campo)
                          const ativo = idx !== -1
                          const dir = ativo ? sortConfig[idx].dir : null
                          return (
                            <th key={campo} className="p-3 whitespace-nowrap" style={style}>
                              <button
                                title="Clique: ordenar | Shift+Clique: adicionar ordenação secundária"
                                onClick={e => {
                                  if (e.shiftKey) {
                                    setSortConfig(prev => { const i = prev.findIndex(k => k.campo === campo); if (i !== -1) { const next = [...prev]; next[i] = { campo, dir: prev[i].dir === 'asc' ? 'desc' : 'asc' }; return next }; return [...prev, { campo, dir: 'asc' }] })
                                  } else {
                                    setSortConfig(prev => { const cur = prev.find(k => k.campo === campo); return [{ campo, dir: cur?.dir === 'asc' ? 'desc' : 'asc' }] })
                                  }
                                }}
                                className="flex items-center gap-1 uppercase font-bold tracking-wider hover:text-blue-600 transition-colors"
                              >
                                {label}
                                <span className="normal-case font-normal flex items-center gap-0.5">
                                  {ativo ? (dir === 'asc' ? '↑' : '↓') : '↕'}
                                  {ativo && sortConfig.length > 1 && <span className="text-[8px] text-blue-400 font-bold">{idx + 1}</span>}
                                </span>
                              </button>
                            </th>
                          )
                        })}
                        <th className="p-3 w-20 text-center border-l border-slate-200">Ações</th>
                      </tr>
                    )}
                    {/* ── Linha do projeto ── */}
                    <tr
                      className={`transition-colors cursor-pointer border-b-2 ${
                        expandido
                          ? 'bg-blue-50 border-b-blue-200 hover:bg-blue-100/60'
                          : atrasado
                            ? 'bg-red-50 border-b-red-100 hover:bg-red-50/80'
                            : 'bg-slate-100/80 border-b-slate-200 hover:bg-blue-50/60'
                      }`}
                      onClick={() => navigate(`/projetos/detalhe/${p.id}`)}
                    >
                      <td className={`p-3 border-l-[3px] ${expandido ? 'border-l-blue-500' : atrasado ? 'border-l-red-400' : 'border-l-slate-400'}`}>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={e => { e.stopPropagation(); toggleExpandir(p.id) }}
                            className="shrink-0 w-5 h-5 flex items-center justify-center rounded hover:bg-blue-100 text-blue-500 transition-colors"
                            title={expandido ? 'Recolher tarefas' : 'Expandir tarefas'}
                          >
                            {carregando
                              ? <Loader2 className="h-3 w-3 animate-spin" />
                              : expandido
                                ? <ChevronDown className="h-3.5 w-3.5" />
                                : <ChevronRight className="h-3.5 w-3.5" />
                            }
                          </button>
                          <FolderKanban className="h-4 w-4 text-blue-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-[8px] font-extrabold text-blue-500/80 uppercase tracking-widest leading-none mb-0.5">Projeto</div>
                            <span className="font-bold text-slate-900 text-[13px] leading-tight">{p.nome}</span>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-slate-600 whitespace-nowrap">
                        {p.empresa_nome || <span className="text-slate-300">—</span>}
                      </td>
                      <td className="p-3 text-slate-600 leading-tight">
                        <span className="block">{p.departamento_nome || '—'}</span>
                        {p.area_nome && <span className="block italic text-slate-400 text-[10px]">{p.area_nome}</span>}
                      </td>
                      <td className="p-3">
                        {p.sistemas_nomes && p.sistemas_nomes.length > 0
                          ? <div className="flex flex-wrap gap-1">
                              {p.sistemas_nomes.map(nome => {
                                const cor = sistemaCorMap[nome] || '#1e293b'
                                return (
                                  <span key={nome} style={{ backgroundColor: cor, color: sistemaCorTextoMap[nome] || getTextColor(cor) }}
                                    className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap">
                                    {nome}
                                  </span>
                                )
                              })}
                            </div>
                          : <span className="text-slate-400">—</span>
                        }
                      </td>
                      <td className="p-3 text-slate-600 leading-tight">
                        {p.responsavel_nome
                          ? <><span className="block">{p.responsavel_nome}</span>{p.responsavel2_nome && <span className="block text-slate-400">{p.responsavel2_nome}</span>}</>
                          : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="p-3 whitespace-nowrap">{(() => {
                        const ts = p.proj_tarefas
                        if (!ts || ts.length === 0) return <span className="text-slate-400">—</span>
                        const pct = Math.round(ts.reduce((s, t) => s + (t.status_kanban === 'concluido' ? 100 : (Number(t.progresso_pct) || 0)), 0) / ts.length)
                        return (
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-16 bg-slate-100 rounded-full overflow-hidden shrink-0">
                              <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-[11px] text-slate-500">{pct}%</span>
                          </div>
                        )
                      })()}</td>
                      <td className="p-3 text-slate-500 whitespace-nowrap">{fmtData(dataInicioMin)}</td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={
                          atrasado                                           ? 'text-red-600 font-bold' :
                          p.status !== 'concluido' && dataFimMax === hojeISO ? 'text-blue-600 font-bold' :
                                                                               'text-slate-500'
                        }>{fmtData(dataFimMax)}</span>
                      </td>
                      <td className="p-3 text-center border-l border-slate-100" onClick={e => e.stopPropagation()}>
                        <div className="relative flex items-center justify-center">
                          {(canEditar || canDuplicar || canExcluir) && (
                            <button
                              onClick={e => {
                                e.stopPropagation()
                                if (menuProjeto === p.id) { setMenuProjeto(null); return }
                                const rect = e.currentTarget.getBoundingClientRect()
                                const right = window.innerWidth - rect.right
                                const spaceBelow = window.innerHeight - rect.bottom
                                setMenuProjetoPos(spaceBelow < 160 ? { bottom: window.innerHeight - rect.top + 4, right, top: undefined } : { top: rect.bottom + 4, right, bottom: undefined })
                                setMenuProjeto(p.id)
                              }}
                              className={`p-1.5 rounded transition-colors ${menuProjeto === p.id ? 'bg-slate-100 text-slate-700' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'}`}
                              title="Ações"
                            >
                              <Settings className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {menuProjeto === p.id && (
                            <>
                              <div className="fixed inset-0 z-10" onClick={() => setMenuProjeto(null)} />
                              <div className="fixed z-20 bg-white border border-slate-200 rounded-lg shadow-lg py-1 min-w-[160px]" style={{ top: menuProjetoPos.top, bottom: menuProjetoPos.bottom, right: menuProjetoPos.right }}>
                                {canEditar && (
                                  <button onClick={() => { navigate(`/projetos/detalhe/${p.id}`); setMenuProjeto(null) }} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700">
                                    <Edit2 className="h-3.5 w-3.5 shrink-0" /> Editar Projeto
                                  </button>
                                )}
                                {canDuplicar && (
                                  <button onClick={() => { duplicarProjeto(p); setMenuProjeto(null) }} disabled={duplicando === p.id} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-700 hover:bg-teal-50 hover:text-teal-700 disabled:opacity-40">
                                    {duplicando === p.id ? <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" /> : <Copy className="h-3.5 w-3.5 shrink-0" />} Duplicar
                                  </button>
                                )}
                                {canExcluir && (
                                  <>
                                    <div className="my-1 border-t border-slate-100" />
                                    <button onClick={() => { confirmarExcluir(p); setMenuProjeto(null) }} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50">
                                      <Trash2 className="h-3.5 w-3.5 shrink-0" /> Excluir
                                    </button>
                                  </>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>

                    {/* ── Tarefas (sub-tabela estilo Planejamento) ── */}
                    {expandido && tarefas.length > 0 && (
                      <tr>
                        <td colSpan={9} className="p-0 bg-slate-50">
                          <div className="ml-10 border-l-[3px] border-l-blue-300">
                          <table className="w-full text-xs border-collapse">
                            <thead>
                              <tr className="bg-slate-200/70 border-y border-slate-300/50 text-[9px] font-extrabold uppercase tracking-widest text-slate-500">
                                <th className="px-2 py-1.5 text-center w-10">#</th>
                                <th className="px-3 py-1.5 text-left">Tarefa</th>
                                <th className="px-2 py-1.5 text-center w-24 whitespace-nowrap">Empresa</th>
                                <th className="px-2 py-1.5 text-left w-32 whitespace-nowrap leading-tight">Departamento<br />Área</th>
                                <th className="px-2 py-1.5 text-center w-24 whitespace-nowrap">Sistema</th>
                                <th className="px-2 py-1.5 text-center w-24 whitespace-nowrap">Responsável</th>
                                <th className="px-2 py-1.5 text-center w-24 whitespace-nowrap">Fase</th>
                                <th className="px-2 py-1.5 text-center w-32 whitespace-nowrap leading-tight">Status<br />% Concl.</th>
                                <th className="px-2 py-1.5 text-center w-20 whitespace-nowrap">Início</th>
                                <th className="px-2 py-1.5 text-center w-20 whitespace-nowrap">Término</th>
                                <th className="px-1 py-1.5 w-16" />
                              </tr>
                            </thead>
                            <tbody>
                    {tarefas.map((t, i) => {
                      const kt = KANBAN_MAP[t.status_kanban] || { label: t.status_kanban, cor: 'bg-slate-100 text-slate-500' }
                      const atrasadaTarefa = isAtrasadaTarefa(t)
                      const delibersAberto = deliberacoesExpandidas.has(t.id)
                      const delibers = deliberacoesPorTarefa[t.id] || []
                      const formDelib = novaDelib[t.id] || { data: hoje2, texto: '' }
                      const pct = t.status_kanban === 'concluido' ? 100 : Math.min(100, t.progresso_pct || 0)
                      const sistCor = t.sistema_nome ? (sistemaCorMap[t.sistema_nome] || '#1e293b') : null
                      const sistTxt = t.sistema_nome ? (sistemaCorTextoMap[t.sistema_nome] || getTextColor(sistCor)) : null
                      return (
                        <React.Fragment key={t.id}>
                          <tr className={`border-b border-slate-100 hover:bg-blue-50/20 transition-colors ${atrasadaTarefa ? 'bg-red-50/20' : 'bg-white'}`}>
                            {/* Etapa */}
                            <td className="px-2 py-1.5 text-center">
                              {t.etapa != null
                                ? <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-[10px] font-bold ${t.status_kanban === 'em_andamento' ? 'bg-orange-500 text-white shadow-sm' : 'bg-indigo-100 text-indigo-700'}`}>{t.etapa}</span>
                                : <span className="text-slate-300">—</span>}
                            </td>
                            {/* Nome + deliberações */}
                            <td className="px-3 py-1.5">
                              <div className="flex items-start justify-between gap-2 min-w-0">
                                <div className="flex flex-col items-start gap-1 min-w-0 flex-1">
                                  <span className="text-slate-700 font-medium leading-snug">{renderNome(t.nome)}</span>
                                  {(() => {
                                    const nDelib = delibers.length || tarefaDelibsMap[t.id] || 0
                                    return (
                                      <div className="flex flex-wrap items-center gap-1">
                                        <DependenciaBadge deps={depsPorTarefa[t.id]} projetoAtualId={p.id} />
                                        {nDelib > 0 && (
                                          <button type="button" onClick={() => toggleDeliberacoes(t.id)}
                                            className="shrink-0 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border bg-slate-600 border-slate-700 text-white hover:bg-slate-700 transition-colors">
                                            <MessageSquare className="h-3 w-3" />
                                            {nDelib} comentário{nDelib === 1 ? '' : 's'}
                                            <ChevronRight className={`h-3 w-3 transition-transform duration-150 ${delibersAberto ? 'rotate-90' : ''}`} />
                                          </button>
                                        )}
                                        <button type="button" onClick={() => toggleDeliberacoes(t.id)}
                                          className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold border border-slate-200 text-slate-400 hover:text-amber-600 hover:border-amber-300 hover:bg-amber-50 transition-colors"
                                          title="Adicionar / gerenciar comentários">
                                          <Plus className="h-3 w-3" /> Comentário
                                        </button>
                                      </div>
                                    )
                                  })()}
                                </div>
                              </div>
                            </td>
                            {/* Empresa */}
                            <td className="px-2 py-1.5 text-center text-[10px] text-slate-500 whitespace-nowrap">
                              {t.empresa_nome || <span className="text-slate-300">—</span>}
                            </td>
                            {/* Departamento / Área */}
                            <td className="px-2 py-1.5 whitespace-nowrap">
                              <div className="flex flex-col leading-tight">
                                {p.departamento_nome && <span className="text-xs font-semibold text-slate-700 uppercase">{p.departamento_nome}</span>}
                                {t.area_nome && <span className="text-[10px] text-slate-400 italic">{t.area_nome}</span>}
                                {!p.departamento_nome && !t.area_nome && <span className="text-slate-300">—</span>}
                              </div>
                            </td>
                            {/* Sistema */}
                            <td className="px-2 py-1.5 text-center whitespace-nowrap">
                              {t.sistema_nome
                                ? <span className="px-1.5 py-0.5 rounded text-[9px] font-bold" style={{ backgroundColor: sistCor, color: sistTxt }}>{t.sistema_nome}</span>
                                : <span className="text-slate-300">—</span>}
                            </td>
                            {/* Responsável */}
                            <td className="px-2 py-1.5 text-center text-slate-600 text-[11px]">{t.responsavel_nome || <span className="text-slate-300">—</span>}</td>
                            {/* Fase */}
                            <td className="px-2 py-1.5 text-center text-[10px] text-slate-500 whitespace-nowrap">
                              {t.fase_nome || <span className="text-slate-300">—</span>}
                            </td>
                            {/* Status + % Conclusão */}
                            <td className="px-2 py-1.5">
                              <div className="flex flex-col gap-1">
                                <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${kt.cor}`}>{kt.label}</span>
                                <div className="flex items-center gap-1.5">
                                  <div className="h-1.5 w-14 bg-slate-100 rounded-full overflow-hidden">
                                    <div className={`h-full rounded-full ${pct >= 100 ? 'bg-teal-500' : 'bg-blue-500'} transition-all`} style={{ width: `${pct}%` }} />
                                  </div>
                                  <span className={`text-[10px] font-bold whitespace-nowrap ${pct >= 100 ? 'text-teal-600' : pct > 0 ? 'text-slate-600' : 'text-slate-400'}`}>{pct}%</span>
                                </div>
                              </div>
                            </td>
                            {/* Início */}
                            <td className="px-2 py-1.5 text-center whitespace-nowrap text-[11px]">
                              {t.data_inicio ? <span className="text-slate-600">{fmtData(t.data_inicio)}</span> : <span className="text-slate-300">—</span>}
                            </td>
                            {/* Término */}
                            <td className="px-2 py-1.5 text-center whitespace-nowrap text-[11px]">
                              {t.data_fim
                                ? <span className={atrasadaTarefa ? 'text-red-500 font-semibold' : (isHojeTarefa(t) ? 'text-blue-600 font-semibold' : 'text-slate-600')}>{fmtData(t.data_fim)}</span>
                                : <span className="text-slate-300">—</span>}
                            </td>
                            {/* Ações */}
                            <td className="px-1 py-1.5">
                              <div className="relative flex items-center justify-center gap-0.5">
                                {t.status_kanban !== 'concluido' && canConcluirTar && (
                                  <button onClick={() => setModalConcluir({ tarefa: t, dataFim: hoje2 })} className="p-1 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded transition-colors" title="Concluir tarefa">
                                    <CheckCircle2 className="h-3 w-3" />
                                  </button>
                                )}
                                {(canEditarTar || canExcluirTar) && (
                                  <button
                                    onClick={e => {
                                      e.stopPropagation()
                                      if (menuTarefa === t.id) { setMenuTarefa(null); return }
                                      const rect = e.currentTarget.getBoundingClientRect()
                                      const right = window.innerWidth - rect.right
                                      const spaceBelow = window.innerHeight - rect.bottom
                                      setMenuTarefaPos(spaceBelow < 160 ? { bottom: window.innerHeight - rect.top + 4, right, top: undefined } : { top: rect.bottom + 4, right, bottom: undefined })
                                      setMenuTarefa(t.id)
                                    }}
                                    className={`p-1 rounded transition-colors ${menuTarefa === t.id ? 'bg-slate-100 text-slate-700' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'}`}
                                    title="Ações"
                                  >
                                    <Settings className="h-3 w-3" />
                                  </button>
                                )}
                                {menuTarefa === t.id && (
                                  <>
                                    <div className="fixed inset-0 z-10" onClick={() => setMenuTarefa(null)} />
                                    <div className="fixed z-20 bg-white border border-slate-200 rounded-lg shadow-lg py-1 min-w-[140px]" style={{ top: menuTarefaPos.top, bottom: menuTarefaPos.bottom, right: menuTarefaPos.right }}>
                                      {canEditarTar && (
                                        <button onClick={() => { abrirEditTarefa(t); setMenuTarefa(null) }} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700">
                                          <Edit2 className="h-3.5 w-3.5 shrink-0" /> Editar
                                        </button>
                                      )}
                                      {canExcluirTar && (
                                        <>
                                          <div className="my-1 border-t border-slate-100" />
                                          <button onClick={() => { setModalExcluirTarefa(t); setMenuTarefa(null) }} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50">
                                            <Trash2 className="h-3.5 w-3.5 shrink-0" /> Excluir
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>

                          {/* painel de deliberações */}
                          {delibersAberto && (
                            <tr className="border-b border-blue-100">
                              <td colSpan={11} className="pl-14 pr-6 py-4 bg-blue-50/30">
                                <div className="space-y-3">
                                  {/* lista */}
                                  {delibers.length > 0 ? (
                                    <div className="space-y-1.5">
                                      {delibers.map(d => {
                                        const editando = editandoDelib?.id === d.id
                                        return (
                                          <div key={d.id} className="flex items-start gap-2 text-[11px] group">
                                            {editando ? (
                                              <>
                                                <input type="date" value={editandoDelib.data}
                                                  onChange={e => setEditandoDelib(prev => ({ ...prev, data: e.target.value }))}
                                                  className="border border-blue-300 rounded px-1.5 py-0.5 text-[11px] shrink-0 w-28 bg-white focus:outline-none focus:ring-1 focus:ring-blue-400" />
                                                <EditorTextoRico
                                                  autoFocus
                                                  minHeight={60}
                                                  value={editandoDelib.texto}
                                                  onChange={texto => setEditandoDelib(prev => ({ ...prev, texto }))}
                                                  onKeyDown={e => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); handleUpdateDelib() } if (e.key === 'Escape') setEditandoDelib(null) }}
                                                  placeholder="Ctrl+Enter para salvar"
                                                />
                                                <button onClick={handleUpdateDelib}
                                                  className="shrink-0 self-end px-2 py-0.5 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-semibold rounded transition-colors">
                                                  Salvar
                                                </button>
                                                <button onClick={() => setEditandoDelib(null)}
                                                  className="shrink-0 self-end pb-1 text-slate-400 hover:text-slate-600 transition-colors" title="Cancelar">
                                                  <X className="h-3 w-3" />
                                                </button>
                                              </>
                                            ) : (
                                              <>
                                                <span className="text-slate-500 whitespace-nowrap font-semibold w-24 shrink-0">
                                                  {new Date(d.data + 'T12:00:00').toLocaleDateString('pt-BR')}
                                                </span>
                                                <div className="flex-1 min-w-0">
                                                  <TextoFormatado texto={d.texto} className="text-slate-700" />
                                                  <AprovacaoComentario comentario={d} podePedir={canDeliberacaoDash} onAtualizado={async () => {
                                                    const rows = await apiService.getDeliberacoes(t.id)
                                                    setDeliberacoesPorTarefa(prev => ({ ...prev, [t.id]: rows }))
                                                  }} />
                                                </div>
                                                {d.aprovacao_status !== 'aprovado' && <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                                                  <button
                                                    onClick={() => setEditandoDelib({ id: d.id, data: d.data, texto: d.texto, tarefaId: t.id })}
                                                    className="p-0.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors" title="Editar">
                                                    <Edit2 className="h-3 w-3" />
                                                  </button>
                                                  {hasActionOrDefault('projetos', 'excluir_comentario') && <button onClick={() => handleDeleteDelib(d.id, t.id)}
                                                    className="p-0.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded transition-colors" title="Excluir">
                                                    <Trash2 className="h-3 w-3" />
                                                  </button>}
                                                </div>}
                                              </>
                                            )}
                                          </div>
                                        )
                                      })}
                                    </div>
                                  ) : (
                                    <p className="text-[11px] text-slate-400 italic">Nenhum comentário registrado.</p>
                                  )}

                                  {/* formulário */}
                                  <div className="flex items-start gap-2 pt-1">
                                    <input
                                      type="date"
                                      value={formDelib.data}
                                      onChange={e => setNovaDelib(prev => ({ ...prev, [t.id]: { ...formDelib, data: e.target.value } }))}
                                      className="border border-slate-200 rounded px-2 py-1 text-[11px] shrink-0 bg-white focus:outline-none focus:ring-1 focus:ring-blue-400"
                                    />
                                    <EditorTextoRico
                                      minHeight={60}
                                      value={formDelib.texto}
                                      placeholder="Digite o comentário... (Ctrl+Enter para salvar)"
                                      onChange={texto => setNovaDelib(prev => ({ ...prev, [t.id]: { ...(prev[t.id] || formDelib), texto } }))}
                                      onKeyDown={e => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); handleAddDelib(t.id) } }}
                                    />
                                    <button
                                      onClick={() => handleAddDelib(t.id)}
                                      className="self-end px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold rounded transition-colors shrink-0"
                                    >
                                      Adicionar
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      )
                    })}
                            </tbody>
                          </table>
                          </div>
                        </td>
                      </tr>
                    )}
                    {expandido && tarefas.length === 0 && !carregando && (
                      <tr className="bg-slate-50/50 border-b border-slate-100/60">
                        <td colSpan={9} className="py-3 pl-10 text-[11px] text-slate-400 italic">Nenhuma tarefa cadastrada.</td>
                      </tr>
                    )}
                  </React.Fragment>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      <p className="text-[10px] text-slate-400">
        {dadosFiltrados.length} projeto(s) exibido(s)
        {(() => {
          const excTar = Object.keys(STATUS_CARD_CONFIG).filter(k => filtroCards.size > 0 && !filtroCards.has(k))
          return excTar.length > 0 && <> · ocultando tarefas <strong>{excTar.map(k => STATUS_CARD_CONFIG[k]?.label).filter(Boolean).join(', ')}</strong></>
        })()}
        {(() => {
          const excluidos = Object.keys(STATUS_CARD_CONFIG).filter(k => filtroCardProjetos.size > 0 && !filtroCardProjetos.has(k))
          return excluidos.length > 0 && <> · ocultando <strong>{excluidos.map(k => STATUS_CARD_CONFIG[k]?.label).filter(Boolean).join(', ')}</strong></>
        })()}
      </p>

      {/* MODAL CONCLUIR TAREFA */}
      {modalConcluir && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[460px] shadow-xl overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-teal-50 flex items-center gap-3">
              <div className="p-2 bg-teal-100 text-teal-600 rounded-full shrink-0">
                <CheckCircle2 className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-slate-900">Concluir Tarefa</h3>
                <p className="text-xs text-slate-500 whitespace-normal break-words">{renderNome(modalConcluir.tarefa.nome)}</p>
              </div>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase">Data de Término</label>
                <input
                  type="date"
                  autoFocus
                  value={modalConcluir.dataFim}
                  onChange={e => setModalConcluir(prev => ({ ...prev, dataFim: e.target.value }))}
                  onKeyDown={e => e.key === 'Enter' && handleConcluirTarefa()}
                  className="w-full mt-1 text-sm p-2 border border-slate-200 rounded-md focus:ring-2 focus:ring-teal-500/20 focus:border-teal-400"
                />
              </div>
              {hasActionOrDefault('projetos', 'deliberacao') && (
                <CampoDeliberacaoConclusao value={modalConcluir.deliberacao} onChange={v => setModalConcluir(prev => ({ ...prev, deliberacao: v }))} />
              )}
              <p className="text-xs text-slate-400">Status será alterado para <strong className="text-teal-700">Concluído</strong> e conclusão definida em <strong>100%</strong>.</p>
            </div>
            <div className="flex items-center justify-end gap-2 p-3 bg-slate-50 border-t border-slate-100">
              <button onClick={() => setModalConcluir(null)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors">Cancelar</button>
              <button onClick={handleConcluirTarefa} disabled={modalConcluir.salvando} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 shadow-sm transition-colors">Confirmar</button>
            </div>
          </div>
        </div>
      )}


      {/* MODAL EDITAR TAREFA */}
      {modalTarefaForm && (
        <TarefaFormModal
          projetoId={modalTarefaForm.projetoId}
          tarefa={modalTarefaForm.tarefa}
          tarefas={modalTarefaForm.tarefas}
          dependenciasAtuais={modalTarefaForm.deps}
          responsaveis={responsaveis || []}
          sistemas={sistemas}
          fases={fases}
          empresas={modalTarefaForm.empresas}
          areas={areas}
          canAlterarStatus={canAlterarStatusTar}
          onClose={() => setModalTarefaForm(null)}
          onSaved={() => aposSalvarTarefa(modalTarefaForm.projetoId)}
          onNavigate={(t) => setModalTarefaForm(prev => ({ ...prev, tarefa: t }))}
        />
      )}

      {/* MODAL EXCLUIR TAREFA */}
      {modalExcluirTarefa && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[420px] shadow-xl overflow-hidden">
            <div className="p-4 flex items-start gap-3">
              <div className="p-2 bg-red-50 text-red-600 rounded-full shrink-0"><ShieldAlert className="h-5 w-5" /></div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Remover Tarefa</h3>
                <p className="text-xs text-slate-500">Confirma a exclusão permanente de <strong className="text-slate-800">"{renderNome(modalExcluirTarefa.nome)}"</strong>?</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 p-3 bg-slate-50 border-t border-slate-100">
              <button onClick={() => setModalExcluirTarefa(null)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors">Voltar</button>
              <button onClick={handleExcluirTarefa} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-red-600 hover:bg-red-700 shadow-sm transition-colors">Sim, Excluir</button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL IMPORTAR PROJETO */}
      {modalImportar && (
        <ModalImportarProjeto
          onClose={() => setModalImportar(false)}
          onProjetoCriado={(id) => { setModalImportar(false); navigate(`/projetos/detalhe/${id}`) }}
          userEmail={user?.email}
        />
      )}

      {/* MODAL EXCLUIR */}
      {modalExcluir && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[420px] shadow-xl overflow-hidden">
            <div className="p-4 flex items-start gap-3">
              <div className="p-2 bg-red-50 text-red-600 rounded-full shrink-0"><ShieldAlert className="h-5 w-5" /></div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Remover Projeto</h3>
                <p className="text-xs text-slate-500">Confirma a exclusão permanente de <strong className="text-slate-800">"{nomeExcluir}"</strong>? Todas as tarefas e dependências também serão apagadas.</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 p-3 bg-slate-50 border-t border-slate-100">
              <button onClick={() => setModalExcluir(false)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors">Voltar</button>
              <button onClick={handleExcluir} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-red-600 hover:bg-red-700 shadow-sm transition-colors">Sim, Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
