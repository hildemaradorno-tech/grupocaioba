import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Plus, Edit2, Trash2, CheckCircle2, RotateCcw, Clock, User, Eye, ChevronRight, ChevronDown, Users, Settings, Building2, Layers, CircleDot, Tag, ShieldAlert, CalendarClock } from 'lucide-react'
import { useSessionState } from '../../hooks/useSessionState'
import { useAuth } from '../../context/AuthContext'
import { apiService } from '../../services/api'
import AuditoriaExternaNav, { AuditoriaExternaEngrenagem } from './AuditoriaExternaNav'
import PlanoAcaoFormModal from './PlanoAcaoFormModal'
import AchadoFormModal from './AchadoFormModal'
import AchadoDetalheDrawer from './AchadoDetalheDrawer'
import PlanoDetalheDrawer from './PlanoDetalheDrawer'
import { STATUS_PLANO_MAP, Badge, fmtData, fmtMoeda, PercentualBar, compararPorCodigo, calcularPercentualAtingidoAchado, calcularPercentualPlano, statusAgregadoAchado, empresaNoEscopo, departamentoNoEscopo, nomeEmpresa } from './auditExtConstants'
import { confirmar } from '../../components/AvisoGlobal'

const PROXIMO_STATUS = { pendente: 'em_andamento', em_andamento: 'concluido', concluido: 'validado_auditoria' }
const ANTERIOR_STATUS = { em_andamento: 'pendente', concluido: 'em_andamento', validado_auditoria: 'concluido' }
const FILTROS_VAZIOS = { cicloId: '', tipoAcaoId: '', tipoDivergenciaId: '', empresaId: '', departamentoId: '', responsavelId: '', status: '' }

// Menu de ações da linha (Ação do Plano) — botão de engrenagem que abre um
// painel com todas as ações disponíveis, em vez de vários ícones lado a lado.
// Renderizado via portal (fora da tabela com scroll horizontal) pra não ficar
// cortado pelo overflow do container.
function AcoesPlanoDropdown({ itens }) {
  const [aberto, setAberto] = useState(false)
  const [pos, setPos] = useState(null)
  const botaoRef = useRef(null)
  const painelRef = useRef(null)

  const fechar = useCallback(() => setAberto(false), [])

  useEffect(() => {
    if (!aberto) return
    const onClickFora = (e) => {
      if (botaoRef.current?.contains(e.target) || painelRef.current?.contains(e.target)) return
      fechar()
    }
    document.addEventListener('mousedown', onClickFora)
    window.addEventListener('scroll', fechar, true)
    window.addEventListener('resize', fechar)
    return () => {
      document.removeEventListener('mousedown', onClickFora)
      window.removeEventListener('scroll', fechar, true)
      window.removeEventListener('resize', fechar)
    }
  }, [aberto, fechar])

  const disponiveis = itens.filter(Boolean)
  if (disponiveis.length === 0) return null

  const abrir = () => {
    const rect = botaoRef.current.getBoundingClientRect()
    setPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right })
    setAberto(true)
  }

  return (
    <>
      <button
        ref={botaoRef}
        onClick={() => (aberto ? fechar() : abrir())}
        className="p-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 rounded transition-colors"
        title="Mais ações"
      >
        <Settings className="h-3.5 w-3.5" />
      </button>
      {aberto && pos && createPortal(
        <div
          ref={painelRef}
          style={{ position: 'fixed', top: pos.top, right: pos.right }}
          className="w-52 bg-white border border-slate-200 rounded-lg shadow-lg z-50 py-1"
        >
          {disponiveis.map((item, i) => (
            <button
              key={i}
              onClick={() => { fechar(); item.onClick() }}
              className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-left transition-colors ${item.cor || 'text-slate-700 hover:bg-slate-50'}`}
            >
              <item.icon className="h-3.5 w-3.5 shrink-0" /> {item.label}
            </button>
          ))}
        </div>,
        document.body
      )}
    </>
  )
}

export default function PlanoAcaoPainel() {
  const { user, hasPermission, hasActionOrDefault, isAdminEfetivo, empresasPermitidasAuditoriaEfetivas, departamentosPermitidosAuditoriaEfetivos } = useAuth()
  const canEditar = hasActionOrDefault('auditoria-externa/plano-acao', 'editar_plano')
  const canExcluirPlano = hasActionOrDefault('auditoria-externa/plano-acao', 'excluir_plano')
  const canAvancarStatus = hasActionOrDefault('auditoria-externa/plano-acao', 'avancar_status_acao')
  const canVoltarStatus = hasActionOrDefault('auditoria-externa/plano-acao', 'voltar_status_acao')
  const canValidar = hasActionOrDefault('auditoria-externa/plano-acao', 'validar_plano_acao')
  const canEditarAchado = hasActionOrDefault('auditoria-externa/divergencias', 'editar_achado')
  const canVerTodos = hasActionOrDefault('auditoria-externa/dashboard', 'ver_todos') &&
    (empresasPermitidasAuditoriaEfetivas.size > 0 || departamentosPermitidosAuditoriaEfetivos.size > 0)

  const [planos, setPlanos] = useState([])
  const [achados, setAchados] = useState([])
  const [ciclos, setCiclos] = useState([])
  const [loading, setLoading] = useState(true)
  const [ciclosExpandidos, setCiclosExpandidos] = useState(new Set())
  const [expandidos, setExpandidos] = useState(new Set())
  const [verTodos, setVerTodos] = useSessionState('audext_ver_todos', false)
  const empresasEfetivas = verTodos ? new Set() : empresasPermitidasAuditoriaEfetivas
  const departamentosEfetivos = verTodos ? new Set() : departamentosPermitidosAuditoriaEfetivos
  const [filtros, setFiltros] = useSessionState('audext_plano_acao_filtros', FILTROS_VAZIOS)
  const [modalPlano, setModalPlano] = useState(null) // null | { tipo: 'novo', achadoId } | { tipo: 'editar', plano }
  const [achadoDetalhe, setAchadoDetalhe] = useState(null)
  const [achadoEditar, setAchadoEditar] = useState(null)
  const [planoDetalhe, setPlanoDetalhe] = useState(null)

  const loadDados = useCallback(async () => {
    setLoading(true)
    try {
      const [p, a, c] = await Promise.all([
        apiService.getAuditExtPlanosAcao(),
        apiService.getAuditExtAchados(),
        apiService.getAuditExtCiclos(),
      ])
      setPlanos(p)
      setAchados(a)
      setCiclos(c)
    } catch {}
    finally { setLoading(false) }
  }, [])

  useEffect(() => { loadDados() }, [loadDados])

  const hasFiltroAtivo = Object.values(filtros).some(Boolean)
  const handleLimparFiltros = () => setFiltros(FILTROS_VAZIOS)

  // Escopo por Empresa/Departamento (Grupo de Acesso) — vazio = sem restrição.
  // Empresa restringe pela empresa do Ciclo da divergência; Departamento restringe
  // cada Ação individualmente (uma divergência pode ter ações de departamentos diferentes).
  const achadoIdsNoEscopoDeEmpresa = useMemo(() => {
    const set = new Set()
    for (const a of achados) {
      if (empresaNoEscopo(a.audext_ciclos?.empresa_id, empresasEfetivas, isAdminEfetivo)) set.add(a.id)
    }
    return set
  }, [achados, empresasEfetivas, isAdminEfetivo])

  const planosVisiveis = useMemo(() =>
    planos.filter(p =>
      achadoIdsNoEscopoDeEmpresa.has(p.achado_id) &&
      departamentoNoEscopo(p.proj_departamentos?.nome, departamentosEfetivos, isAdminEfetivo)
    ),
    [planos, achadoIdsNoEscopoDeEmpresa, departamentosEfetivos, isAdminEfetivo])

  // Com restrição de Departamento ativa, uma divergência só aparece se tiver pelo menos
  // uma ação no departamento liberado — sem restrição (modo TODOS/admin/Ver Todos),
  // divergências sem nenhuma ação cadastrada continuam visíveis normalmente.
  const isDeptoRestrito = !isAdminEfetivo && departamentosEfetivos.size > 0

  const achadoIdsComAcaoVisivel = useMemo(() => {
    const set = new Set()
    for (const p of planosVisiveis) set.add(p.achado_id)
    return set
  }, [planosVisiveis])

  const achadosVisiveis = useMemo(() =>
    achados.filter(a =>
      achadoIdsNoEscopoDeEmpresa.has(a.id) &&
      (!isDeptoRestrito || achadoIdsComAcaoVisivel.has(a.id))
    ),
    [achados, achadoIdsNoEscopoDeEmpresa, isDeptoRestrito, achadoIdsComAcaoVisivel])

  const ciclosVisiveis = useMemo(() =>
    ciclos.filter(c => empresaNoEscopo(c.empresa_id, empresasEfetivas, isAdminEfetivo)),
    [ciclos, empresasEfetivas, isAdminEfetivo])

  // Opções do filtro derivadas só do que já está de fato utilizado nas ações
  // cadastradas (não o cadastro inteiro) — evita listar tipo/empresa/departamento/
  // responsável que nunca foram usados em nenhuma ação.
  const opcoesUnicas = (campo, chaveNome) => {
    const m = new Map()
    for (const p of planosVisiveis) {
      const obj = p[campo]
      if (obj?.id) m.set(obj.id, obj[chaveNome])
    }
    return Array.from(m, ([id, nome]) => ({ id, nome })).sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'))
  }
  const tiposAcaoDisponiveis = useMemo(() => opcoesUnicas('audext_tipos_acao', 'nome'), [planosVisiveis])
  // Tipo de Divergência é campo do achado (não da ação) — deriva de achadosVisiveis.
  const tiposDivergenciaDisponiveis = useMemo(() => {
    const m = new Map()
    for (const a of achadosVisiveis) {
      if (a.audext_tipos_divergencia?.id) m.set(a.audext_tipos_divergencia.id, a.audext_tipos_divergencia.nome)
    }
    return Array.from(m, ([id, nome]) => ({ id, nome })).sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'))
  }, [achadosVisiveis])
  const empresasDisponiveis = useMemo(() => {
    const m = new Map()
    for (const p of planosVisiveis) {
      if (p.dim_empresas?.id) m.set(p.dim_empresas.id, p.dim_empresas.empresa_fantasia || p.dim_empresas.nome_empresa)
    }
    return Array.from(m, ([id, nome]) => ({ id, nome })).sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'))
  }, [planosVisiveis])
  const departamentosDisponiveis = useMemo(() => opcoesUnicas('proj_departamentos', 'nome'), [planosVisiveis])
  const responsaveisDisponiveis = useMemo(() => opcoesUnicas('proj_responsaveis', 'nome'), [planosVisiveis])
  const statusDisponiveis = useMemo(() => {
    const usados = new Set(planosVisiveis.map(p => p.status).filter(Boolean))
    return Object.entries(STATUS_PLANO_MAP).filter(([value]) => usados.has(value))
  }, [planosVisiveis])

  // Os filtros ficam salvos no navegador (localStorage) e sobrevivem por semanas. Um valor
  // salvo que não existe mais nas opções (ex.: departamento/empresa do cadastro antigo, ação
  // excluída) deixava a caixa mostrando "Todos" mas o filtro continuava valendo e escondia
  // tudo ("Nenhuma divergência cadastrada ainda"). Depois de carregar, descarta esses valores
  // e também chaves antigas que não existem mais no filtro (28/12/2026).
  useEffect(() => {
    if (loading) return
    const opcoes = {
      cicloId: ciclosVisiveis.map(c => c.id),
      tipoAcaoId: tiposAcaoDisponiveis.map(o => o.id),
      tipoDivergenciaId: tiposDivergenciaDisponiveis.map(o => o.id),
      empresaId: empresasDisponiveis.map(o => o.id),
      departamentoId: departamentosDisponiveis.map(o => o.id),
      responsavelId: responsaveisDisponiveis.map(o => o.id),
      status: statusDisponiveis.map(([value]) => value),
    }
    const limpo = { ...FILTROS_VAZIOS }
    for (const k of Object.keys(FILTROS_VAZIOS)) {
      const v = filtros?.[k]
      if (v && opcoes[k].includes(v)) limpo[k] = v
    }
    const mudou = Object.keys({ ...limpo, ...(filtros || {}) }).some(k => (filtros?.[k] || '') !== (limpo[k] || ''))
    if (mudou) setFiltros(limpo)
  }, [loading, filtros, setFiltros, ciclosVisiveis, tiposAcaoDisponiveis, tiposDivergenciaDisponiveis, empresasDisponiveis, departamentosDisponiveis, responsaveisDisponiveis, statusDisponiveis])

  const planoPassaFiltro = useCallback((p) => {
    if (filtros.tipoAcaoId && p.tipo_acao_id !== filtros.tipoAcaoId) return false
    if (filtros.empresaId && p.empresa_id !== filtros.empresaId) return false
    if (filtros.departamentoId && p.departamento_id !== filtros.departamentoId) return false
    if (filtros.responsavelId && p.responsavel_id !== filtros.responsavelId) return false
    if (filtros.status && p.status !== filtros.status) return false
    return true
  }, [filtros])

  // Uma linha por Divergência cadastrada — com todas as Ações (planos de ação) dela, se já existirem.
  // Com filtro avançado ativo, só ficam as ações que batem no filtro, e divergências sem
  // nenhuma ação correspondente somem da lista.
  // Ciclo e Tipo de Divergência filtram a divergência (não a ação): com só eles ativos, as
  // divergências ainda sem ação continuam aparecendo, para poder cadastrar a ação (28/12/2026).
  const hasFiltroAcao = !!(filtros.tipoAcaoId || filtros.empresaId || filtros.departamentoId || filtros.responsavelId || filtros.status)
  const linhas = useMemo(() => {
    const planosBase = hasFiltroAcao ? planosVisiveis.filter(planoPassaFiltro) : planosVisiveis
    const planosPorAchado = new Map()
    for (const p of planosBase) {
      if (!planosPorAchado.has(p.achado_id)) planosPorAchado.set(p.achado_id, [])
      planosPorAchado.get(p.achado_id).push(p)
    }
    let achadosBase = achadosVisiveis
    if (filtros.cicloId) achadosBase = achadosBase.filter(a => a.ciclo_id === filtros.cicloId)
    if (filtros.tipoDivergenciaId) achadosBase = achadosBase.filter(a => a.tipo_divergencia_id === filtros.tipoDivergenciaId)
    let base = [...achadosBase]
      .sort(compararPorCodigo)
      .map(a => ({ achado: a, planosDoAchado: planosPorAchado.get(a.id) || [] }))
    if (hasFiltroAcao) base = base.filter(l => l.planosDoAchado.length > 0)
    return base
  }, [achadosVisiveis, planosVisiveis, hasFiltroAcao, planoPassaFiltro, filtros.cicloId, filtros.tipoDivergenciaId])

  // Divergências agrupadas por Ciclo de Auditoria.
  const gruposPorCiclo = useMemo(() => {
    const m = new Map()
    for (const linha of linhas) {
      const cicloId = linha.achado.ciclo_id
      if (!m.has(cicloId)) m.set(cicloId, { ciclo: linha.achado.audext_ciclos, linhas: [] })
      m.get(cicloId).linhas.push(linha)
    }
    return Array.from(m.values()).sort((a, b) => {
      const na = `${nomeEmpresa(a.ciclo?.proj_empresas)} ${a.ciclo?.periodo_competencia || ''}`
      const nb = `${nomeEmpresa(b.ciclo?.proj_empresas)} ${b.ciclo?.periodo_competencia || ''}`
      return na.localeCompare(nb, 'pt-BR')
    })
  }, [linhas])

  const toggleCiclo = (cicloId) => {
    setCiclosExpandidos(prev => {
      const next = new Set(prev)
      if (next.has(cicloId)) next.delete(cicloId)
      else next.add(cicloId)
      return next
    })
  }

  const toggleExpandir = (achadoId) => {
    setExpandidos(prev => {
      const next = new Set(prev)
      if (next.has(achadoId)) next.delete(achadoId)
      else next.add(achadoId)
      return next
    })
  }

  const handleAvancar = async (plano) => {
    const proximo = PROXIMO_STATUS[plano.status]
    if (!proximo) return
    if (!(proximo !== 'validado_auditoria' ? canAvancarStatus : canValidar)) return
    try {
      await apiService.updateAuditExtPlanoAcao(plano.id, { status: proximo }, user?.email)
      await loadDados()
    } catch (err) {
      alert('Erro ao atualizar status: ' + (err.message || String(err)))
    }
  }

  const handleVoltar = async (plano) => {
    const anterior = ANTERIOR_STATUS[plano.status]
    if (!anterior) return
    if (!(plano.status === 'validado_auditoria' ? canValidar : canVoltarStatus)) return
    try {
      await apiService.updateAuditExtPlanoAcao(plano.id, { status: anterior }, user?.email)
      await loadDados()
    } catch (err) {
      alert('Erro ao atualizar status: ' + (err.message || String(err)))
    }
  }

  const handleExcluir = async (plano) => {
    if (!canExcluirPlano) return
    if (!await confirmar('Excluir esta ação do plano de ação?')) return
    try {
      await apiService.deleteAuditExtPlanoAcao(plano.id)
      await loadDados()
    } catch (err) {
      alert('Erro ao excluir: ' + (err.message || String(err)))
    }
  }

  return (
    <div className="p-6 space-y-4 max-w-screen-2xl">
      <div className="space-y-3 border-b border-slate-200 pb-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Plano de Ação</h1>
            <p className="text-xs text-slate-500">Devolutiva da controladoria: causa raiz, ação corretiva, responsável e validação.</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {canVerTodos && (
              <button
                onClick={() => { setVerTodos(v => !v); if (!verTodos) handleLimparFiltros() }}
                className={`flex items-center gap-2 px-3 py-2 rounded-md text-xs font-semibold text-white shadow-sm transition-colors whitespace-nowrap ${verTodos ? 'bg-amber-500 hover:bg-amber-600' : 'bg-blue-600 hover:bg-blue-700'}`}
                title={verTodos ? 'Voltar para minha visão' : 'Ver todas as Empresas e Departamentos'}
              >
                <Users className="h-4 w-4" /> {verTodos ? '← Minha Visão' : 'Ver Todos'}
              </button>
            )}
            <AuditoriaExternaEngrenagem />
          </div>
        </div>
        {verTodos && (
          <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 text-xs text-amber-700 font-semibold">
            <span className="inline-block w-2 h-2 rounded-full bg-amber-400 shrink-0" />
            Modo "Ver Todos" — mostrando todas as Empresas e Departamentos, ignorando a restrição do seu grupo de acesso
          </div>
        )}
        <AuditoriaExternaNav />
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><CalendarClock className="h-3 w-3" /> Ciclo de Auditoria</label>
              <select value={filtros.cicloId} onChange={e => setFiltros(p => ({ ...p, cicloId: e.target.value }))} className="w-full text-xs p-2 border border-slate-200 rounded-md">
                <option value="">Todos</option>
                {ciclosVisiveis.map(c => <option key={c.id} value={c.id}>{nomeEmpresa(c.proj_empresas)} · {c.periodo_competencia}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><Building2 className="h-3 w-3" /> Empresa</label>
              <select value={filtros.empresaId} onChange={e => setFiltros(p => ({ ...p, empresaId: e.target.value }))} className="w-full text-xs p-2 border border-slate-200 rounded-md">
                <option value="">Todas</option>
                {empresasDisponiveis.map(e => <option key={e.id} value={e.id}>{e.nome}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><Layers className="h-3 w-3" /> Departamento</label>
              <select value={filtros.departamentoId} onChange={e => setFiltros(p => ({ ...p, departamentoId: e.target.value }))} className="w-full text-xs p-2 border border-slate-200 rounded-md">
                <option value="">Todos</option>
                {departamentosDisponiveis.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><User className="h-3 w-3" /> Responsável</label>
              <select value={filtros.responsavelId} onChange={e => setFiltros(p => ({ ...p, responsavelId: e.target.value }))} className="w-full text-xs p-2 border border-slate-200 rounded-md">
                <option value="">Todos</option>
                {responsaveisDisponiveis.map(r => <option key={r.id} value={r.id}>{r.nome}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><CircleDot className="h-3 w-3" /> Status</label>
              <select value={filtros.status} onChange={e => setFiltros(p => ({ ...p, status: e.target.value }))} className="w-full text-xs p-2 border border-slate-200 rounded-md">
                <option value="">Todos</option>
                {statusDisponiveis.map(([value, s]) => <option key={value} value={value}>{s.label}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><Tag className="h-3 w-3" /> Tipo de Ação</label>
              <select value={filtros.tipoAcaoId} onChange={e => setFiltros(p => ({ ...p, tipoAcaoId: e.target.value }))} className="w-full text-xs p-2 border border-slate-200 rounded-md">
                <option value="">Todos</option>
                {tiposAcaoDisponiveis.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><ShieldAlert className="h-3 w-3" /> Tipo de Divergência</label>
              <select value={filtros.tipoDivergenciaId} onChange={e => setFiltros(p => ({ ...p, tipoDivergenciaId: e.target.value }))} className="w-full text-xs p-2 border border-slate-200 rounded-md">
                <option value="">Todos</option>
                {tiposDivergenciaDisponiveis.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
            </div>
          </div>
          {hasFiltroAtivo && (
            <button onClick={handleLimparFiltros} className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-700 px-2 py-1.5 mt-2">
              <RotateCcw className="h-3 w-3" /> Limpar filtros
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="p-6 text-center text-sm text-slate-400 bg-white rounded-lg border border-slate-200">Carregando...</div>
      ) : linhas.length === 0 ? (
        <div className="p-6 text-center text-sm text-slate-400 bg-white rounded-lg border border-slate-200">Nenhuma divergência cadastrada ainda.</div>
      ) : (
        <div className="space-y-3">
          {gruposPorCiclo.map(({ ciclo, linhas: linhasDoCiclo }) => {
            const cicloId = ciclo?.id
            const cicloExpandido = hasFiltroAtivo || ciclosExpandidos.has(cicloId)
            const totalApontadoCiclo = linhasDoCiclo.reduce((s, l) => s + Number(l.achado.total_apontado || 0), 0)
            const totalCorrigidoCiclo = linhasDoCiclo.reduce((s, l) => s + Number(l.achado.valor_corrigido || 0), 0)
            const pctCorrigidoCiclo = totalApontadoCiclo > 0 ? Math.round((totalCorrigidoCiclo / totalApontadoCiclo) * 100) : 0
            const diferencaCiclo = totalApontadoCiclo - totalCorrigidoCiclo
            return (
              <div key={cicloId || 'sem-ciclo'}>
                {/* Cabeçalho do Ciclo — mesmo padrão do cabeçalho de departamento em Planejamento */}
                <div
                  className="px-5 py-3 flex items-center justify-between bg-slate-700 text-white gap-4 cursor-pointer select-none rounded-t-lg flex-wrap"
                  onClick={() => toggleCiclo(cicloId)}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="opacity-60 shrink-0">
                      {cicloExpandido ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </span>
                    <span className="text-sm font-bold uppercase tracking-widest truncate">
                      {nomeEmpresa(ciclo?.proj_empresas)} · {ciclo?.periodo_competencia || '—'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[10px] opacity-80 font-medium whitespace-nowrap">
                      Apontado: <strong className="font-bold">{fmtMoeda(totalApontadoCiclo)}</strong>
                    </span>
                    <span className="text-[10px] opacity-80 font-medium whitespace-nowrap">
                      Corrigido: <strong className="font-bold text-emerald-300">{fmtMoeda(totalCorrigidoCiclo)} ({pctCorrigidoCiclo}%)</strong>
                    </span>
                    <span className="text-[10px] opacity-80 font-medium whitespace-nowrap">
                      Diferença: <strong className="font-bold">{fmtMoeda(diferencaCiclo)}</strong>
                    </span>
                    <span className="text-[10px] opacity-80 font-medium shrink-0">
                      {linhasDoCiclo.length} divergência{linhasDoCiclo.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                </div>

                {cicloExpandido && (
                  <div className="space-y-3 border border-t-0 border-slate-200 rounded-b-lg p-3 bg-slate-50/60">
                    {linhasDoCiclo.map(({ achado, planosDoAchado }) => {
                      const expandido = hasFiltroAtivo || expandidos.has(achado.id)
                      const statusAchado = statusAgregadoAchado(planosDoAchado)
                      return (
              <div key={achado.id} className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-hidden">
                {/* Cabeçalho da Divergência — mesmo padrão do cabeçalho de projeto em Planejamento */}
                <div
                  className="bg-slate-100 px-4 py-2.5 flex items-center gap-3 flex-wrap cursor-pointer select-none"
                  onClick={() => toggleExpandir(achado.id)}
                >
                  <span className="text-slate-400 shrink-0">
                    {expandido ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  </span>
                  <div className="flex-1 min-w-[200px]">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-500 text-[11px] shrink-0">{achado.numero_codigo}</span>
                      <span className="font-bold text-slate-900 text-[13px]">{achado.titulo}</span>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {achado.audext_tipos_divergencia?.nome && (
                        <>
                          Tipo de Divergência: <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-semibold">{achado.audext_tipos_divergencia.nome}</span>
                          {' · '}
                        </>
                      )}
                      Total Apontado: <strong className="text-slate-700">{fmtMoeda(achado.total_apontado)}</strong>
                      {' · '}
                      <span className="text-emerald-700 font-bold">Corrigido: {fmtMoeda(achado.valor_corrigido)}</span>
                      {(() => {
                        const totalAcoes = planosDoAchado.reduce((s, p) => s + Number(p.total_apontado || 0), 0)
                        const totalDivergencia = Number(achado.total_apontado || 0)
                        if (totalDivergencia > totalAcoes) {
                          return <span className="text-rose-600 font-bold ml-2">🔴 Total Apontado da DIVERGÊNCIA é maior que o total apontado das AÇÕES.</span>
                        }
                        if (totalDivergencia < totalAcoes) {
                          return <span className="text-rose-600 font-bold ml-2">🔴 Valor total apontado da DIVERGÊNCIA é menor que o valor total apontado das AÇÕES.</span>
                        }
                        return null
                      })()}
                    </p>
                  </div>
                  {statusAchado ? <Badge map={STATUS_PLANO_MAP} value={statusAchado} /> : <span className="text-[10px] text-slate-400 shrink-0">Sem ação</span>}
                  <div className="w-28 shrink-0" onClick={e => e.stopPropagation()}>
                    <PercentualBar value={calcularPercentualAtingidoAchado(achado)} editable={false} onSave={() => {}} />
                  </div>
                  <div className="shrink-0" onClick={e => e.stopPropagation()}>
                    <AcoesPlanoDropdown itens={[
                      { icon: Eye, label: 'Visualizar', onClick: () => setAchadoDetalhe(achado) },
                      canEditarAchado && { icon: Edit2, label: 'Editar', onClick: () => setAchadoEditar(achado) },
                      canEditar && { icon: Plus, label: 'Adicionar Ação', onClick: () => setModalPlano({ tipo: 'novo', achadoId: achado.id }) },
                    ]} />
                  </div>
                </div>

                {/* Tabela de Ações da Divergência — só existe/aparece quando expandida */}
                {expandido && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-white border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          <th className="px-3 py-2 text-center w-8">#</th>
                          <th className="px-3 py-2 text-left min-w-[140px]">Tipo de Ação</th>
                          <th className="px-3 py-2 text-left w-28">Empresa</th>
                          <th className="px-3 py-2 text-left w-32">Departamento</th>
                          <th className="px-3 py-2 text-left w-32">Responsável</th>
                          <th className="px-3 py-2 text-left w-24">Prazo</th>
                          <th className="px-3 py-2 text-right w-28">Total Apontado</th>
                          <th className="px-3 py-2 text-right w-28">Valor Corrigido</th>
                          <th className="px-3 py-2 text-left w-36">Status / % Atingido</th>
                          <th className="px-2 py-2 w-24 text-center">Ações</th>
                        </tr>
                      </thead>
                      <tbody>
                        {planosDoAchado.length === 0 ? (
                          <tr><td colSpan="10" className="p-4 text-center text-slate-400">Nenhuma ação cadastrada ainda.</td></tr>
                        ) : planosDoAchado.map((plano, i) => {
                          const proximo = PROXIMO_STATUS[plano.status]
                          const anterior = ANTERIOR_STATUS[plano.status]
                          const podeAvancar = proximo && (proximo !== 'validado_auditoria' ? canAvancarStatus : canValidar)
                          const podeVoltar = anterior && (plano.status === 'validado_auditoria' ? canValidar : canVoltarStatus)
                          return (
                            <tr key={plano.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                              <td className="px-3 py-2.5 text-center text-slate-400 font-bold">{i + 1}</td>
                              <td className="px-3 py-2.5">
                                {plano.audext_tipos_acao?.nome
                                  ? <span className="text-slate-700 font-medium">{plano.audext_tipos_acao.nome}</span>
                                  : <span className="text-slate-300">—</span>}
                              </td>
                              <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{(plano.dim_empresas?.empresa_fantasia || plano.dim_empresas?.nome_empresa) || <span className="text-slate-300">—</span>}</td>
                              <td className="px-3 py-2.5 text-slate-600">{plano.proj_departamentos?.nome || <span className="text-slate-300">—</span>}</td>
                              <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">
                                {plano.proj_responsaveis?.nome ? (
                                  <span className="flex items-center gap-1"><User className="h-3 w-3" /> {plano.proj_responsaveis.nome}</span>
                                ) : <span className="text-slate-300">—</span>}
                              </td>
                              <td className="px-3 py-2.5 text-slate-600">
                                {plano.prazo_limite ? (
                                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {fmtData(plano.prazo_limite)}</span>
                                ) : <span className="text-slate-300">—</span>}
                              </td>
                              <td className="px-3 py-2.5 text-right font-bold text-slate-800">{fmtMoeda(plano.total_apontado)}</td>
                              <td className="px-3 py-2.5 text-right font-bold text-emerald-700">{fmtMoeda(plano.valor_corrigido)}</td>
                              <td className="px-3 py-2.5">
                                <div className="flex items-center gap-2">
                                  <Badge map={STATUS_PLANO_MAP} value={plano.status} />
                                  <span className="text-[11px] font-bold text-slate-500">{calcularPercentualPlano(plano)}%</span>
                                </div>
                              </td>
                              <td className="px-2 py-2.5">
                                <div className="flex items-center justify-center gap-1.5">
                                  <AcoesPlanoDropdown itens={[
                                    { icon: Eye, label: 'Visualizar', onClick: () => setPlanoDetalhe(plano) },
                                    canEditar && { icon: Edit2, label: 'Editar', onClick: () => setModalPlano({ tipo: 'editar', plano }) },
                                    canExcluirPlano && { icon: Trash2, label: 'Excluir', onClick: () => handleExcluir(plano), cor: 'text-red-600 hover:bg-red-50' },
                                  ]} />
                                  {podeVoltar && (
                                    <button onClick={() => handleVoltar(plano)} className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded transition-colors" title={`Voltar para ${STATUS_PLANO_MAP[anterior].label}`}>
                                      <RotateCcw className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                  {podeAvancar && (
                                    <button onClick={() => handleAvancar(plano)} className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded transition-colors" title={`Avançar para ${STATUS_PLANO_MAP[proximo].label}`}>
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {modalPlano && (
        <PlanoAcaoFormModal
          achadosDisponiveis={achadosVisiveis}
          plano={modalPlano.tipo === 'editar' ? modalPlano.plano : null}
          achadoIdPadrao={modalPlano.tipo === 'novo' ? modalPlano.achadoId : undefined}
          onClose={() => setModalPlano(null)}
          onSaved={async () => { setModalPlano(null); await loadDados() }}
        />
      )}

      {achadoDetalhe && (
        <AchadoDetalheDrawer achado={achadoDetalhe} onClose={() => setAchadoDetalhe(null)} />
      )}

      {achadoEditar && (
        <AchadoFormModal
          ciclos={ciclosVisiveis}
          achado={achadoEditar}
          userEmail={user?.email}
          onClose={() => setAchadoEditar(null)}
          onSaved={async () => { setAchadoEditar(null); await loadDados() }}
        />
      )}

      {planoDetalhe && (
        <PlanoDetalheDrawer
          plano={planoDetalhe}
          achado={achadosVisiveis.find(a => a.id === planoDetalhe.achado_id)}
          onClose={() => setPlanoDetalhe(null)}
        />
      )}
    </div>
  )
}
