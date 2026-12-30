import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Zap, Plus, Edit2, Trash2, ShieldCheck, ShieldOff, ChevronDown, ChevronRight, Check, Save, ArrowLeft, Copy, Users, X, UserPlus, UserMinus, Search, Eye, Building2 } from 'lucide-react'
import { apiService } from '../services/api'
import { MENU_TREE, getLeafKeys, ALL_LEAF_KEYS } from '../config/menuTree'
import { ACOES_POR_PATH } from '../config/acoesMenu'
import { DIMENSOES_COMISSAO, escopoComissaoTudoLiberado } from '../utils/permissoesComissao'
import MenuEngrenagem from '../components/MenuEngrenagem'
import SeletorDimensaoComissao from '../components/SeletorDimensaoComissao'
import { confirmar, solicitarTexto } from '../components/AvisoGlobal'

// Usado pra só exibir "Acesso por Departamento — Auditoria Externa" quando o grupo já tem pelo menos
// uma página do módulo liberada em Acesso a Páginas. (O "Acesso por Departamento" geral aparece sempre.)
const AUDITORIA_EXTERNA_KEYS = ALL_LEAF_KEYS.filter(k => k.startsWith('auditoria-externa/'))

// "Marcar todas as ações": ações de Excluir ficam de fora (sempre marcadas uma a uma)
const ehAcaoExcluir = (a) => /^excluir/i.test(a.value) || /^excluir/i.test(a.label || '')
const acoesMarcaveis = (menuKey) => (ACOES_POR_PATH[menuKey] || []).filter(a => !ehAcaoExcluir(a))
const totalAcoes = (keys) => keys.reduce((t, k) => t + (ACOES_POR_PATH[k] || []).length, 0)
const contaAcoes = (keys, sel) => keys.reduce((t, k) => t + (ACOES_POR_PATH[k] || []).filter(a => sel?.has(`${k}|${a.value}`)).length, 0)
const acoesCompletas = (keys, sel) => keys.every(k => acoesMarcaveis(k).every(a => sel?.has(`${k}|${a.value}`)))

// Botão ⚡ x/y: marca todas as ações (menos Excluir) dos menus; se já estiverem todas, desmarca todas
function BotaoTodasAcoes({ keys, selectedAcoes, onLoteAcoes, disabled }) {
  const total = totalAcoes(keys)
  if (!total || disabled || !onLoteAcoes) return null
  const marcadas = contaAcoes(keys, selectedAcoes)
  const completas = acoesCompletas(keys, selectedAcoes)
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onLoteAcoes(keys, !completas) }}
      title={completas ? 'Desmarcar todas as ações (inclusive Excluir)' : 'Marcar todas as ações (menos Excluir) — libera também as telas'}
      className={`shrink-0 flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded border transition-colors ${
        completas ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
          : marcadas > 0 ? 'bg-amber-50 text-amber-700 border-amber-300 hover:bg-amber-100'
          : 'bg-white text-slate-500 border-slate-200 hover:text-blue-600 hover:border-blue-300'}`}
    >
      <Zap className="h-2.5 w-2.5" /> {completas ? 'Desmarcar ações' : 'Marcar ações'} {marcadas}/{total}
    </button>
  )
}

// ── Tree checkbox node ────────────────────────────────────────────────────────

function TreeNode({ node, selected, onToggle, disabled, defaultOpen = false, selectedAcoes, onToggleAcao, onLoteAcoes, renderExtra }) {
  const isLeaf = !node.children
  const checkRef = useRef(null)
  const [open, setOpen] = useState(defaultOpen)
  const [acoesOpen, setAcoesOpen] = useState(false)

  const minhasAcoes = isLeaf ? (ACOES_POR_PATH[node.key] || []) : []

  if (isLeaf) {
    return (
      <div>
        <div className={`flex items-center gap-2 py-1 px-2 rounded hover:bg-slate-50 ${disabled ? 'opacity-50' : ''}`}>
          <label className="flex items-center gap-2 cursor-pointer select-none flex-1 min-w-0">
            <input
              type="checkbox"
              disabled={disabled}
              checked={selected.has(node.key)}
              onChange={(e) => onToggle(node.key, e.target.checked)}
              className="w-3.5 h-3.5 rounded accent-blue-600 shrink-0"
            />
            <span className="text-sm text-slate-700">{node.label}</span>
          </label>
          {minhasAcoes.length > 0 && (
            <button
              type="button"
              onClick={() => setAcoesOpen(o => !o)}
              className={`shrink-0 flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded border transition-colors ${
                acoesOpen
                  ? 'bg-blue-100 text-blue-700 border-blue-300'
                  : 'text-blue-600 border-blue-200 hover:bg-blue-50'
              }`}
            >
              {acoesOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              Ações ({minhasAcoes.length})
            </button>
          )}
          <BotaoTodasAcoes keys={[node.key]} selectedAcoes={selectedAcoes} onLoteAcoes={onLoteAcoes} disabled={disabled} />
        </div>
        {acoesOpen && minhasAcoes.length > 0 && (
          <div className="ml-8 mt-0.5 mb-1.5 px-3 py-2 bg-blue-50 border border-blue-100 rounded-md space-y-1">
            {minhasAcoes.map(a => (
              <label
                key={a.value}
                className={`flex items-center gap-2 py-0.5 cursor-pointer select-none ${disabled ? 'opacity-50' : ''}`}
              >
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={disabled || (selectedAcoes?.has(`${node.key}|${a.value}`) ?? false)}
                  onChange={(e) => onToggleAcao?.(node.key, a.value, e.target.checked)}
                  className="w-3 h-3 rounded accent-blue-600"
                />
                <span className="text-xs text-slate-700">{a.label}</span>
              </label>
            ))}
          </div>
        )}
      </div>
    )
  }

  const leaves = getLeafKeys(node)
  const checkedCount = leaves.filter(k => selected.has(k)).length
  const allChecked = checkedCount === leaves.length
  const someChecked = checkedCount > 0 && !allChecked

  useEffect(() => {
    if (checkRef.current) {
      checkRef.current.indeterminate = someChecked
    }
  }, [someChecked])

  const handleGroupToggle = () => {
    if (allChecked) {
      leaves.forEach(k => onToggle(k, false))
    } else {
      leaves.forEach(k => onToggle(k, true))
    }
  }

  return (
    <div className="mb-0.5">
      <div className={`flex items-center gap-1 py-1 px-2 rounded hover:bg-slate-50 ${disabled ? 'opacity-50' : ''}`}>
        <input
          ref={checkRef}
          type="checkbox"
          disabled={disabled}
          checked={allChecked}
          onChange={handleGroupToggle}
          className="w-3.5 h-3.5 rounded accent-blue-600"
        />
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          className="flex-1 flex items-center gap-1.5 text-left text-sm font-semibold text-slate-800 ml-1"
        >
          {open
            ? <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            : <ChevronRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />}
          {node.label}
          <span className="ml-auto text-[11px] font-normal text-slate-400 mr-1">
            {checkedCount}/{leaves.length}
          </span>
        </button>
        <BotaoTodasAcoes keys={leaves} selectedAcoes={selectedAcoes} onLoteAcoes={onLoteAcoes} disabled={disabled} />
      </div>
      {open && (
        <div className="ml-6 pl-2 border-l border-slate-200 mt-0.5 mb-1">
          {renderExtra?.(node)}
          {node.children.map(child => (
            <TreeNode key={child.key} node={child} selected={selected} onToggle={onToggle} disabled={disabled} defaultOpen={defaultOpen} selectedAcoes={selectedAcoes} onToggleAcao={onToggleAcao} onLoteAcoes={onLoteAcoes} renderExtra={renderExtra} />
          ))}
        </div>
      )}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

// Id provisório do grupo novo ainda não gravado (uuid válido que não existe — as leituras voltam vazias)
const NOVO_ID = '00000000-0000-0000-0000-000000000000'

export default function Grupos() {
  const [grupos, setGrupos] = useState([])
  const [loading, setLoading] = useState(true)

  // ─ list form (nome)

  // ─ permission editor
  const [editingId, setEditingId] = useState(null)
  const [editingGrupo, setEditingGrupo] = useState(null)
  const [selectedPaths, setSelectedPaths] = useState(new Set())
  const [selectedAcoes, setSelectedAcoes] = useState(new Set()) // "menu_path|acao"
  const [selectedEmpresas, setSelectedEmpresas] = useState(new Set())
  // Modo (Todos/Individual) do "Acesso por Empresa" — sem coluna própria no banco (essa
  // restrição só grava a lista de ids selecionados), então é inferido ao carregar: lista
  // completa = Todos, lista parcial (ou vazia) = Individual. Precisa ser um estado explícito
  // (não só derivado do tamanho do Set) senão clicar "Individual" partindo de "Todos" não
  // tinha efeito nenhum — o painel de checkboxes só aparecia quando a seleção já não era mais
  // "tudo", e nada mudava a seleção ao clicar Individual.
  const [empresaModoIndividual, setEmpresaModoIndividual] = useState(false)
  const [empresaExpandido, setEmpresaExpandido] = useState(false)
  const [selectedDeptosProjetos, setSelectedDeptosProjetos] = useState(new Set())
  const [projetosDeptoModo, setProjetosDeptoModo] = useState('TODOS')
  const [garantiasVisao, setGarantiasVisao] = useState('tabela') // 'dashboard' | 'tabela' (= Controle)
  const [auditoriaVisao, setAuditoriaVisao] = useState('dashboard') // Auditoria O.S. Aberta: 'dashboard' | 'controle'
  const [projDepartamentos, setProjDepartamentos] = useState([])
  const [selectedDeptosAuditoria, setSelectedDeptosAuditoria] = useState(new Set())
  const [auditoriaDeptoModo, setAuditoriaDeptoModo] = useState('TODOS')
  const [projEmpresas, setProjEmpresas] = useState([])
  const [selectedEmpresasAuditoria, setSelectedEmpresasAuditoria] = useState(new Set())
  const [auditoriaEmpresaModo, setAuditoriaEmpresaModo] = useState('TODOS')
  const [empresas, setEmpresas] = useState([])
  const [comissaoEscopo, setComissaoEscopo] = useState(escopoComissaoTudoLiberado())
  const [comissaoHabilitado, setComissaoHabilitado] = useState(false)
  // Nível de acesso extra por Setor — { [setor_id]: { nivel_acesso: 'editar'|'visualizar', responsavel: bool } }
  const [comissaoSetorNivel, setComissaoSetorNivel] = useState({})
  // Departamentos só pra identificar o setor na lista (nome de setor pode repetir entre departamentos)
  const [departamentosComissao, setDepartamentosComissao] = useState([])
  const [departamentosGrupo, setDepartamentosGrupo] = useState([])
  const [agrupamentosEmpresa, setAgrupamentosEmpresa] = useState([]) // dim_agrupamento_empresas
  const [filtroAgrupamento, setFiltroAgrupamento] = useState('')
  const [tiposGrupo, setTiposGrupo] = useState([]) // grupos_acesso_tipos
  const [filtroDepartamento, setFiltroDepartamento] = useState('')
  const [filtroTipo, setFiltroTipo] = useState('') // '' | '__admin' | '__sem' | tipo_id
  // Dados do grupo editados na mesma tela das permissões (nome, departamento, grupo de empresa)
  const [dadosGrupo, setDadosGrupo] = useState({ nome_grupo: '', departamento: '', agrupamento_empresa_id: '', tipo_id: '' })
  const [setoresComissao, setSetoresComissao] = useState([])
  const [isAdmin, setIsAdmin] = useState(false)
  const [loadingPerms, setLoadingPerms] = useState(false)
  const [savingPerms, setSavingPerms] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [treeKey, setTreeKey] = useState(0)
  const [treeDefaultOpen, setTreeDefaultOpen] = useState(false)
  const [busca, setBusca] = useState('')

  useEffect(() => { loadGrupos() }, [])

  const loadGrupos = async () => {
    setLoading(true)
    try {
      const [grps, todasPerms, emps, usrs, deptos, agrups] = await Promise.all([
        apiService.getGrupos(),
        apiService.getAllPermissoesEmpresasGrupos(),
        apiService.getEmpresas(),
        apiService.getUsuarios(),
        apiService.getDepartamentos(),
        apiService.getAgrupamentoEmpresas(),
      ])
      setAgrupamentosEmpresa(agrups || [])
      apiService.getTiposGrupoAcesso().then(setTiposGrupo).catch(() => setTiposGrupo([]))
      setDepartamentosGrupo([...new Set(deptos.filter(d => d.ativo !== false).map(d => d.nome_departamento).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')))
      const empsAtivas = emps.filter(e => e.ativo !== false)
      setTodasEmpresas(empsAtivas)
      setSiglasPorGrupo(buildSiglas(todasPerms, empsAtivas))
      setEmpresasPorGrupo(buildEmpresasPorGrupo(todasPerms, empsAtivas))
      setGrupos(grps.sort((a, b) => a.nome_grupo.localeCompare(b.nome_grupo, 'pt-BR')))
      setTodosUsuarios(usrs.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR')))
    } catch (err) {
      alert('Erro ao carregar grupos: ' + err.message)
    } finally {
      setLoading(false)
    }
  }

  // ─ Create / edit group name ───────────────────────────────────────────────

  // Novo grupo e Renomear abrem a mesma tela de edição (dados do grupo + permissões)
  const openNewForm = () => {
    openPermissoes({ id: NOVO_ID, nome_grupo: '', departamento: '', agrupamento_empresa_id: null, tipo_id: null, is_admin: false })
  }

  const openEditForm = (grupo) => openPermissoes(grupo)

  const handleDelete = async (id) => {
    if (!await confirmar('Excluir este grupo? Usuários neste grupo perderão seus acessos.')) return
    try {
      await apiService.deleteGrupo(id)
      setGrupos(prev => prev.filter(g => g.id !== id))
      if (editingId === id) setEditingId(null)
    } catch (err) {
      alert('Erro ao excluir: ' + err.message)
    }
  }

  const [duplicando, setDuplicando] = useState(null)
  const [siglasPorGrupo, setSiglasPorGrupo] = useState({})
  const [empresasPorGrupo, setEmpresasPorGrupo] = useState({}) // grupo_id -> [empresa completa]
  const [todasEmpresas, setTodasEmpresas] = useState([])
  const [todosUsuarios, setTodosUsuarios] = useState([])
  const [modalUsuarios, setModalUsuarios] = useState(null) // grupo sendo visualizado (membros)
  const [modalVisualizar, setModalVisualizar] = useState(null) // grupo sendo visualizado (resumo)
  const [salvandoUsuario, setSalvandoUsuario] = useState(null)

  const buildSiglas = (todasPerms, emps) => {
    const mapa = {}
    todasPerms.forEach(({ grupo_id, empresa_id }) => {
      if (!mapa[grupo_id]) mapa[grupo_id] = []
      const emp = emps.find(e => e.id === empresa_id)
      if (emp?.sigla_empresa) mapa[grupo_id].push(emp.sigla_empresa)
    })
    return mapa
  }

  const buildEmpresasPorGrupo = (todasPerms, emps) => {
    const mapa = {}
    todasPerms.forEach(({ grupo_id, empresa_id }) => {
      if (!mapa[grupo_id]) mapa[grupo_id] = []
      const emp = emps.find(e => e.id === empresa_id)
      if (emp) mapa[grupo_id].push(emp)
    })
    return mapa
  }

  const handleMoverUsuario = async (usuario, novoGrupoId) => {
    setSalvandoUsuario(usuario.id)
    try {
      await apiService.updateUsuario(usuario.id, usuario.nome, usuario.email, novoGrupoId)
      setTodosUsuarios(prev => prev.map(u => u.id === usuario.id ? { ...u, grupo_id: novoGrupoId } : u))
    } catch (err) {
      alert('Erro ao alterar grupo do usuário: ' + err.message)
    } finally {
      setSalvandoUsuario(null)
    }
  }

  const handleDuplicar = async (grupo) => {
    setDuplicando(grupo.id)
    try {
      const novoNome = `Cópia de ${grupo.nome_grupo}`
      const novoGrupo = await apiService.createGrupo(novoNome, undefined, grupo.departamento || null, grupo.agrupamento_empresa_id || null)

      const [paths, acoes, empIds, comissaoEscopoRaw] = await Promise.all([
        apiService.getPermissoesGrupo(grupo.id),
        apiService.getPermissoesGrupoAcoes(grupo.id),
        apiService.getPermissoesEmpresasGrupo(grupo.id),
        apiService.getPermissoesComissaoGrupo(grupo.id),
      ])

      await Promise.all([
        apiService.setPermissoesGrupo(novoGrupo.id, { is_admin: grupo.is_admin, paths }),
        apiService.setPermissoesGrupoAcoes(novoGrupo.id, acoes.map(a => ({ menu_path: a.menu_path, acao: a.acao }))),
        apiService.setPermissoesEmpresasGrupo(novoGrupo.id, empIds),
        apiService.setPermissoesComissaoGrupo(novoGrupo.id, comissaoEscopoRaw, comissaoEscopoRaw.habilitado, comissaoEscopoRaw.setorNivel),
      ])

      setGrupos(prev => [...prev, { ...novoGrupo, is_admin: grupo.is_admin }].sort((a, b) => a.nome_grupo.localeCompare(b.nome_grupo, 'pt-BR')))
      setSiglasPorGrupo(prev => ({
        ...prev,
        [novoGrupo.id]: empIds.map(id => todasEmpresas.find(e => e.id === id)?.sigla_empresa).filter(Boolean),
      }))
    } catch (err) {
      alert('Erro ao duplicar grupo: ' + err.message)
    } finally {
      setDuplicando(null)
    }
  }

  // ─ Permission editor ───────────────────────────────────────────────────────

  const openPermissoes = async (grupo) => {
    setEditingId(grupo.id)
    setEditingGrupo(grupo)
    setDadosGrupo({ nome_grupo: grupo.nome_grupo || '', departamento: grupo.departamento || '', agrupamento_empresa_id: grupo.agrupamento_empresa_id || '', tipo_id: grupo.tipo_id || '' })
    setIsAdmin(!!grupo.is_admin)
    setLoadingPerms(true)
    setSaveSuccess(false)
    setTreeDefaultOpen(false)
    setTreeKey(k => k + 1)
    try {
      const [paths, acoes, empIds, emps, deptosDim, setoresDim, comissaoEscopoRaw, deptosProj, projDeptos, deptosAudit, projEmps, empresasAudit, visaoGarantias, visaoAuditoria] = await Promise.all([
        apiService.getPermissoesGrupo(grupo.id),
        apiService.getPermissoesGrupoAcoes(grupo.id),
        apiService.getPermissoesEmpresasGrupo(grupo.id),
        apiService.getEmpresas(),
        apiService.getDepartamentos(),
        apiService.getSetores(),
        apiService.getPermissoesComissaoGrupo(grupo.id),
        apiService.getPermissoesDeptoPorGrupo(grupo.id),
        apiService.getProjDepartamentos(),
        apiService.getPermissoesDeptoAuditoriaPorGrupo(grupo.id),
        apiService.getProjEmpresas(),
        apiService.getPermissoesEmpresaAuditoriaPorGrupo(grupo.id),
        apiService.getVisaoGarantiasGrupo(grupo.id),
        apiService.getVisaoAuditoriaGrupo(grupo.id),
      ])
      setSelectedPaths(new Set(paths))
      setSelectedAcoes(new Set(acoes.map(a => `${a.menu_path}|${a.acao}`)))
      setSelectedEmpresas(new Set(empIds))
      const empresasAtivas = emps.filter(e => e.ativo !== false)
      setEmpresaModoIndividual(empIds.length !== empresasAtivas.length)
      setEmpresaExpandido(false)
      setProjetosDeptoModo(deptosProj.modo)
      setGarantiasVisao(visaoGarantias)
      setAuditoriaVisao(visaoAuditoria)
      setSelectedDeptosProjetos(new Set(deptosProj.valores))
      setProjDepartamentos((projDeptos || []).filter(d => d.ativo !== false).sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR')))
      setAuditoriaDeptoModo(deptosAudit.modo)
      setSelectedDeptosAuditoria(new Set(deptosAudit.valores))
      setProjEmpresas((projEmps || []).filter(e => e.ativo !== false).sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR')))
      setAuditoriaEmpresaModo(empresasAudit.modo)
      setSelectedEmpresasAuditoria(new Set(empresasAudit.valores))
      setEmpresas(emps.filter(e => e.ativo !== false).sort((a, b) => (a.nome_empresa || '').localeCompare(b.nome_empresa || '', 'pt-BR')))
      setDepartamentosComissao(deptosDim.filter(d => d.ativo !== false))
      setSetoresComissao(setoresDim.filter(s => s.ativo !== false))
      setComissaoEscopo(Object.fromEntries(DIMENSOES_COMISSAO.map(dim => [
        dim,
        { modo: comissaoEscopoRaw[dim]?.modo === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'TODOS', valores: new Set(comissaoEscopoRaw[dim]?.valores || []) },
      ])))
      setComissaoHabilitado(!!comissaoEscopoRaw.habilitado)
      setComissaoSetorNivel(comissaoEscopoRaw.setorNivel || {})
    } catch (err) {
      alert('Erro ao carregar permissões: ' + err.message)
      setSelectedPaths(new Set())
      setSelectedAcoes(new Set())
      setSelectedEmpresas(new Set())
      setEmpresaModoIndividual(false)
      setEmpresaExpandido(false)
      setSelectedDeptosProjetos(new Set())
      setProjetosDeptoModo('TODOS')
      setGarantiasVisao('tabela')
      setAuditoriaVisao('dashboard')
      setSelectedDeptosAuditoria(new Set())
      setAuditoriaDeptoModo('TODOS')
      setSelectedEmpresasAuditoria(new Set())
      setAuditoriaEmpresaModo('TODOS')
      setComissaoEscopo(escopoComissaoTudoLiberado())
      setComissaoHabilitado(false)
      setComissaoSetorNivel({})
    } finally {
      setLoadingPerms(false)
    }
  }

  const handleToggle = useCallback((path, value) => {
    setSelectedPaths(prev => {
      const next = new Set(prev)
      if (value) next.add(path)
      else next.delete(path)
      return next
    })
  }, [])

  const handleSelectAll = () => setSelectedPaths(new Set(ALL_LEAF_KEYS))
  const handleClearAll = () => setSelectedPaths(new Set())

  const handleToggleAcao = (menuPath, acao, value) => {
    setSelectedAcoes(prev => {
      const next = new Set(prev)
      const chave = `${menuPath}|${acao}`
      if (value) next.add(chave)
      else next.delete(chave)
      return next
    })
  }

  // Lote de ações: marcar = todas menos Excluir (e libera as telas); desmarcar = todas, inclusive Excluir.
  // Só muda a tela; grava no "Salvar" como o resto.
  const handleLoteAcoes = useCallback((keys, marcar) => {
    setSelectedAcoes(prev => {
      const next = new Set(prev)
      for (const k of keys) {
        for (const a of (ACOES_POR_PATH[k] || [])) {
          const chave = `${k}|${a.value}`
          if (marcar) { if (!ehAcaoExcluir(a)) next.add(chave) }
          else next.delete(chave)
        }
      }
      return next
    })
    if (marcar) {
      setSelectedPaths(prev => {
        const next = new Set(prev)
        keys.forEach(k => { if ((ACOES_POR_PATH[k] || []).length) next.add(k) })
        return next
      })
    }
  }, [])

  const handleToggleEmpresa = (empresaId, value) => {
    setSelectedEmpresas(prev => {
      const next = new Set(prev)
      if (value) next.add(empresaId)
      else next.delete(empresaId)
      return next
    })
  }
  const handleSelectAllEmpresas = () => setSelectedEmpresas(new Set(empresas.map(e => e.id)))
  // Empresas agrupadas pelo Agrupamento do cadastro (Caiobá Trucks, Caiobá Motos, Outras Caiobá…)
  const empresasPorAgrupamento = useMemo(() => {
    const m = new Map()
    for (const e of empresas) {
      const k = e.agrupamento_nome || 'Sem agrupamento'
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(e)
    }
    for (const l of m.values()) l.sort((a, b) => (a.empresa_fantasia || a.nome_empresa || '').localeCompare(b.empresa_fantasia || b.nome_empresa || '', 'pt-BR'))
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
  }, [empresas])
  const handleClearAllEmpresas = () => setSelectedEmpresas(new Set())

  const handleToggleDeptoProj = (nome) => {
    setSelectedDeptosProjetos(prev => {
      const next = new Set(prev)
      if (next.has(nome)) next.delete(nome)
      else next.add(nome)
      return next
    })
  }
  const handleSelectAllDeptosProj = () => setSelectedDeptosProjetos(new Set(projDepartamentos.map(d => d.nome)))
  const handleClearAllDeptosProj = () => setSelectedDeptosProjetos(new Set())

  const handleToggleDeptoAuditoria = (nome) => {
    setSelectedDeptosAuditoria(prev => {
      const next = new Set(prev)
      if (next.has(nome)) next.delete(nome)
      else next.add(nome)
      return next
    })
  }
  const handleSelectAllDeptosAuditoria = () => setSelectedDeptosAuditoria(new Set(projDepartamentos.map(d => d.nome)))
  const handleClearAllDeptosAuditoria = () => setSelectedDeptosAuditoria(new Set())

  const handleToggleEmpresaAuditoria = (id) => {
    setSelectedEmpresasAuditoria(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }
  const handleSelectAllEmpresasAuditoria = () => setSelectedEmpresasAuditoria(new Set(projEmpresas.map(e => e.id)))
  const handleClearAllEmpresasAuditoria = () => setSelectedEmpresasAuditoria(new Set())

  const handleComissaoModoChange = (dim, modo) => {
    setComissaoEscopo(prev => ({ ...prev, [dim]: { ...prev[dim], modo } }))
  }
  const handleComissaoToggleValor = (dim, valor) => {
    setComissaoEscopo(prev => {
      const atual = new Set(prev[dim]?.valores)
      if (atual.has(valor)) atual.delete(valor)
      else atual.add(valor)
      return { ...prev, [dim]: { ...prev[dim], valores: atual } }
    })
  }
  const handleComissaoSelecionarTodos = (dim, opcoes) => {
    setComissaoEscopo(prev => ({ ...prev, [dim]: { ...prev[dim], valores: new Set(opcoes.map(o => o.valor)) } }))
  }
  const handleComissaoLimpar = (dim) => {
    setComissaoEscopo(prev => ({ ...prev, [dim]: { ...prev[dim], valores: new Set() } }))
  }

  const handleSetorNivelChange = (setorId, nivel) => {
    setComissaoSetorNivel(prev => ({ ...prev, [setorId]: { ...prev[setorId], nivel_acesso: nivel } }))
  }
  const handleSetorToggleResponsavel = (setorId) => {
    setComissaoSetorNivel(prev => ({ ...prev, [setorId]: { ...prev[setorId], responsavel: !prev[setorId]?.responsavel } }))
  }

  // Dentro dos nós "Garantias DAF" e "Auditoria O.S. Aberta" da árvore: qual visão abre primeiro (Dashboard ou Controle)
  const renderExtraArvore = (node) => {
    const cfg = node.key === '_garantias-daf'
      ? { nome: 'Garantias DAF', radio: 'garantias-visao', valor: garantiasVisao, set: setGarantiasVisao, controle: 'tabela' }
      : node.key === '_auditoria-os-aberto'
        ? { nome: 'Auditoria O.S. Aberta', radio: 'auditoria-visao', valor: auditoriaVisao, set: setAuditoriaVisao, controle: 'controle' }
        : null
    if (!cfg) return null
    return (
      <div className="flex items-center gap-3 py-1 px-2 mb-0.5 rounded bg-violet-50 border border-violet-100">
        <span className="text-xs font-semibold text-violet-700" title={`Qual visão aparece primeiro quando o usuário abre ${cfg.nome}. Sem permissão para a escolhida, abre na outra.`}>
          Visão inicial
        </span>
        {[['dashboard', 'Dashboard'], [cfg.controle, 'Controle']].map(([valor, label]) => (
          <label key={valor} className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
            <input type="radio" name={cfg.radio} value={valor} checked={cfg.valor === valor}
              onChange={() => cfg.set(valor)} className="accent-violet-600" />
            {label}
          </label>
        ))}
      </div>
    )
  }

  const handleSavePerms = async () => {
    const nome = dadosGrupo.nome_grupo.trim()
    if (!nome) { alert('Informe o nome do grupo.'); return }
    setSavingPerms(true)
    setSaveSuccess(false)
    try {
      // Grava primeiro os dados do grupo (cria, se for novo) e usa o id dele nas permissões
      const departamento = dadosGrupo.departamento || null
      const agrupamento = dadosGrupo.agrupamento_empresa_id || null
      const tipo = isAdmin ? null : (dadosGrupo.tipo_id || null) // Administrador não tem tipo
      const ehNovo = editingId === NOVO_ID
      const grupoSalvo = ehNovo
        ? await apiService.createGrupo(nome, isAdmin, departamento, agrupamento, tipo)
        : await apiService.updateGrupo(editingId, nome, isAdmin, departamento, agrupamento, tipo)
      const editingId_ = grupoSalvo.id
      await Promise.all([
        apiService.setPermissoesGrupo(editingId_, {
          is_admin: isAdmin,
          paths: isAdmin ? [] : [...selectedPaths],
        }),
        apiService.setPermissoesGrupoAcoes(editingId_, isAdmin ? [] : [...selectedAcoes].map(chave => {
          const [menu_path, acao] = chave.split('|')
          return { menu_path, acao }
        })),
        apiService.setVisaoGarantiasGrupo(editingId_, garantiasVisao),
        apiService.setVisaoAuditoriaGrupo(editingId_, auditoriaVisao),
        apiService.setPermissoesDeptoAuditoriaPorGrupo(editingId_, isAdmin ? 'TODOS' : auditoriaDeptoModo, isAdmin ? [] : [...selectedDeptosAuditoria]),
        apiService.setPermissoesEmpresaAuditoriaPorGrupo(editingId_, isAdmin ? 'TODOS' : auditoriaEmpresaModo, isAdmin ? [] : [...selectedEmpresasAuditoria]),
      ])
      setGrupos(prev => (ehNovo ? [...prev, grupoSalvo] : prev.map(g => g.id === editingId_ ? { ...g, ...grupoSalvo } : g))
        .sort((a, b) => a.nome_grupo.localeCompare(b.nome_grupo, 'pt-BR')))
      setSiglasPorGrupo(prev => ({
        ...prev,
        [editingId_]: isAdmin ? [] : [...selectedEmpresas].map(id => todasEmpresas.find(e => e.id === id)?.sigla_empresa).filter(Boolean),
      }))
      setEditingId(null)
    } catch (err) {
      alert('Erro ao salvar permissões: ' + err.message)
    } finally {
      setSavingPerms(false)
    }
  }

  // ─ Render: permission editor ───────────────────────────────────────────────

  if (editingId) {
    const totalChecked = isAdmin ? ALL_LEAF_KEYS.length : selectedPaths.size
    return (
      <div className="p-6 max-w-3xl">
        <div className="mb-5 flex items-center gap-3">
          <button
            onClick={() => setEditingId(null)}
            className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Grupos
          </button>
          <span className="text-slate-300">/</span>
          <span className="text-sm font-semibold text-slate-800">{editingId === NOVO_ID ? 'Novo Grupo' : (dadosGrupo.nome_grupo || editingGrupo?.nome_grupo)}</span>
          {/* Salvar na linha do título (grava dados do grupo e permissões) */}
          <div className="ml-auto flex items-center gap-2">
            {saveSuccess && (
              <span className="flex items-center gap-1 text-xs text-green-600 font-medium">
                <Check className="h-3.5 w-3.5" /> Salvo
              </span>
            )}
            <button
              onClick={handleSavePerms}
              disabled={savingPerms || loadingPerms}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white text-sm font-semibold rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingPerms ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </div>

        {/* Dados do grupo — gravados junto com as permissões no botão Salvar */}
        <div className="bg-white rounded-lg shadow border border-slate-200 p-5 mb-4">
          <h2 className="text-base font-bold text-slate-900 mb-3">{editingId === NOVO_ID ? 'Novo Grupo' : 'Dados do Grupo'}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex flex-col gap-1 sm:col-span-3">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Nome do grupo *</label>
              <input
                type="text"
                value={dadosGrupo.nome_grupo}
                onChange={(e) => setDadosGrupo(d => ({ ...d, nome_grupo: e.target.value }))}
                placeholder="Nome do grupo (ex: Admin, Vendas, Pós-Vendas)"
                autoFocus={editingId === NOVO_ID}
                className="px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Grupo de Empresa</label>
              <select
                value={dadosGrupo.agrupamento_empresa_id}
                onChange={(e) => setDadosGrupo(d => ({ ...d, agrupamento_empresa_id: e.target.value }))}
                className="px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-sm"
              >
                <option value="">— Grupo de Empresa —</option>
                {agrupamentosEmpresa.map(a => <option key={a.id} value={a.id}>{a.nome_agrupamento}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1 sm:col-span-2">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Departamento</label>
              <select
                value={dadosGrupo.departamento}
                onChange={(e) => setDadosGrupo(d => ({ ...d, departamento: e.target.value }))}
                className="px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-sm"
              >
                <option value="">— Departamento —</option>
                {(dadosGrupo.departamento && !departamentosGrupo.includes(dadosGrupo.departamento)
                  ? [dadosGrupo.departamento, ...departamentosGrupo]
                  : departamentosGrupo
                ).map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            {/* Tipo: Administrador (flag) ou um tipo do cadastro — o tipo é só classificação */}
            <div className="flex flex-col gap-1 sm:col-span-3">
              <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Tipo</label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
                  <input type="checkbox" checked={isAdmin} onChange={e => setIsAdmin(e.target.checked)} className="w-4 h-4 rounded accent-amber-500" />
                  Administrador
                </label>
                {!isAdmin && (
                  <select
                    value={dadosGrupo.tipo_id}
                    onChange={async (e) => {
                      if (e.target.value !== '__novo') { setDadosGrupo(d => ({ ...d, tipo_id: e.target.value })); return }
                      const nome = await solicitarTexto('Nome do novo tipo (ex.: Supervisores):')
                      if (!nome?.trim()) return
                      // Já existe com esse nome (sem diferenciar maiúscula): só seleciona
                      const existente = tiposGrupo.find(t => t.nome.trim().toLowerCase() === nome.trim().toLowerCase())
                      if (existente) { setDadosGrupo(d => ({ ...d, tipo_id: existente.id })); return }
                      try {
                        const novo = await apiService.createTipoGrupoAcesso(nome)
                        setTiposGrupo(t => [...t, novo].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))
                        setDadosGrupo(d => ({ ...d, tipo_id: novo.id }))
                      } catch (err) { alert('Erro ao criar tipo: ' + (err.message || err)) }
                    }}
                    className="min-w-[14rem] px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-sm"
                  >
                    <option value="">— Selecione o tipo —</option>
                    {tiposGrupo.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
                    <option value="__novo">+ Criar novo tipo…</option>
                  </select>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
          {/* header */}
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Permissões de Acesso</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {totalChecked} de {ALL_LEAF_KEYS.length} páginas habilitadas
              </p>
            </div>
          </div>

          {/* is_admin toggle */}
          <div className="px-5 py-3 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-amber-800">Acesso Administrador</p>
              <p className="text-xs text-amber-600">Quando ativo, o grupo tem acesso total a todos os menus automaticamente.</p>
            </div>
            <button
              type="button"
              onClick={() => setIsAdmin(v => !v)}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ${
                isAdmin ? 'bg-amber-500' : 'bg-slate-300'
              }`}
            >
              <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform duration-200 ${
                isAdmin ? 'translate-x-5' : 'translate-x-0'
              }`} />
            </button>
          </div>

          {/* tree area */}
          {loadingPerms ? (
            <div className="p-8 text-center text-sm text-slate-400">Carregando permissões...</div>
          ) : (
            <>
              <div className="px-5 py-2 border-b border-slate-100 flex items-center gap-2 flex-wrap">
                {!isAdmin && (
                  <>
                    <button type="button" onClick={handleSelectAll} className="text-xs text-blue-600 hover:underline">
                      Selecionar todos
                    </button>
                    <span className="text-slate-300">|</span>
                    <button type="button" onClick={handleClearAll} className="text-xs text-slate-500 hover:underline">
                      Desmarcar todos
                    </button>
                    <span className="text-slate-300">|</span>
                    <button type="button" onClick={() => handleLoteAcoes(ALL_LEAF_KEYS, true)} className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                      title="Marca todas as ações de todos os menus (menos Excluir) e libera essas telas">
                      <Zap className="h-3 w-3" /> Marcar todas as ações
                    </button>
                    <span className="text-slate-300">|</span>
                    <button type="button" onClick={() => handleLoteAcoes(ALL_LEAF_KEYS, false)} className="text-xs text-slate-500 hover:underline"
                      title="Desmarca todas as ações de todos os menus, inclusive Excluir">
                      Desmarcar todas as ações
                    </button>
                    <span className="text-slate-300">|</span>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => { setTreeDefaultOpen(true); setTreeKey(k => k + 1) }}
                  className="text-xs text-slate-600 hover:underline flex items-center gap-1"
                >
                  <ChevronDown className="h-3 w-3" /> Expandir todos
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => { setTreeDefaultOpen(false); setTreeKey(k => k + 1) }}
                  className="text-xs text-slate-600 hover:underline flex items-center gap-1"
                >
                  <ChevronRight className="h-3 w-3" /> Recolher todos
                </button>
              </div>
              <div className="p-4 space-y-1">
                {MENU_TREE.map(node => (
                  <TreeNode
                    key={`${node.key}-${treeKey}`}
                    node={node}
                    selected={isAdmin ? new Set(ALL_LEAF_KEYS) : selectedPaths}
                    onToggle={handleToggle}
                    disabled={isAdmin}
                    defaultOpen={treeDefaultOpen}
                    selectedAcoes={selectedAcoes}
                    onToggleAcao={handleToggleAcao}
                    onLoteAcoes={handleLoteAcoes}
                    renderExtra={renderExtraArvore}
                  />
                ))}
              </div>
            </>
          )}
        </div>

      {/* Empresas, Departamentos e Setores liberados ficam no cadastro do Usuário (aba Liberar Acessos) desde 28/11/2026. */}
      <div className="bg-slate-50 rounded-lg border border-slate-200 px-5 py-3 mt-4 text-xs text-slate-500">
        A liberação de <strong>Empresas</strong>, <strong>Departamentos</strong>, <strong>Setores</strong> e do <strong>Cálculo de Comissões</strong> agora é feita em cada usuário:
        Configurações → Usuários → Editar → aba <strong>Liberar Acessos</strong> — junto com o <strong>Acesso à Cálculo de Comissões</strong>.
      </div>

      {/* ── Acesso por Departamento — Auditoria Externa (só quando o grupo tem alguma
           página do módulo liberada) ── */}
      {(isAdmin || AUDITORIA_EXTERNA_KEYS.some(k => selectedPaths.has(k))) && (
        <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden mt-4">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">Acesso por Departamento — Auditoria Externa</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Restringe quais achados/planos de ação este grupo pode visualizar em Auditoria Externa, por departamento.
              "Todos" não restringe (inclusive departamentos criados no futuro); "Individual" libera só os marcados.
              {isAdmin && <span className="block mt-1 text-amber-600 font-medium">Administrador vê tudo automaticamente.</span>}
            </p>
          </div>
          {!loadingPerms && (
            <div className="px-5 py-1">
              <SeletorDimensaoComissao
                label="Departamento"
                escopo={{ modo: auditoriaDeptoModo, valores: selectedDeptosAuditoria }}
                opcoes={projDepartamentos.map(d => ({ valor: d.nome, label: d.nome }))}
                disabled={isAdmin}
                onModoChange={setAuditoriaDeptoModo}
                onToggleValor={handleToggleDeptoAuditoria}
                onSelecionarTodos={handleSelectAllDeptosAuditoria}
                onLimpar={handleClearAllDeptosAuditoria}
              />
            </div>
          )}
        </div>
      )}

      {/* ── Acesso por Empresa — Auditoria Externa (só quando o grupo tem alguma
           página do módulo liberada) ── */}
      {(isAdmin || AUDITORIA_EXTERNA_KEYS.some(k => selectedPaths.has(k))) && (
        <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden mt-4">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">Acesso por Empresa — Auditoria Externa</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Restringe quais ciclos/achados/planos de ação este grupo pode visualizar em Auditoria Externa, pela empresa do ciclo de auditoria.
              "Todos" não restringe (inclusive empresas criadas no futuro); "Individual" libera só as marcadas.
              {isAdmin && <span className="block mt-1 text-amber-600 font-medium">Administrador vê tudo automaticamente.</span>}
            </p>
          </div>
          {!loadingPerms && (
            <div className="px-5 py-1">
              <SeletorDimensaoComissao
                label="Empresa"
                escopo={{ modo: auditoriaEmpresaModo, valores: selectedEmpresasAuditoria }}
                opcoes={projEmpresas.map(e => ({ valor: e.id, label: e.nome }))}
                disabled={isAdmin}
                onModoChange={setAuditoriaEmpresaModo}
                onToggleValor={handleToggleEmpresaAuditoria}
                onSelecionarTodos={handleSelectAllEmpresasAuditoria}
                onLimpar={handleClearAllEmpresasAuditoria}
              />
            </div>
          )}
        </div>
      )}

    </div>
    )
  }

  // ─ Render: group list ──────────────────────────────────────────────────────

  const nomeTipo = (g) => tiposGrupo.find(t => t.id === g.tipo_id)?.nome || ''
  const nomeAgrupamento = (g) => agrupamentosEmpresa.find(a => a.id === g.agrupamento_empresa_id)?.nome_agrupamento || ''
  // Busca também pelo usuário (nome, nome completo ou e-mail): mostra o grupo em que ele está
  const termoBusca = busca.trim().toLowerCase()
  const usuariosDaBusca = (g) => termoBusca
    ? todosUsuarios.filter(u => u.grupo_id === g.id &&
        `${u.nome || ''} ${u.nome_completo || ''} ${u.email || ''}`.toLowerCase().includes(termoBusca))
    : []
  const gruposFiltrados = busca.trim()
    ? grupos.filter(g => {
        const termo = busca.toLowerCase()
        if (usuariosDaBusca(g).length) return true
        const siglas = (siglasPorGrupo[g.id] || []).join(' ').toLowerCase()
        const tipo = g.is_admin ? 'administrador' : 'personalizado'
        const qtdUsuarios = String(todosUsuarios.filter(u => u.grupo_id === g.id).length)
        return (
          g.nome_grupo.toLowerCase().includes(termo) ||
          tipo.includes(termo) ||
          siglas.includes(termo) ||
          qtdUsuarios.includes(termo) ||
          (g.departamento || '').toLowerCase().includes(termo) ||
          nomeAgrupamento(g).toLowerCase().includes(termo)
        )
      })
    : grupos
  // Filtros da lista: Grupo de Empresa ('__sem' = sem grupo de empresa) e Departamento
  const gruposOrdenados = gruposFiltrados
    .filter(g => !filtroAgrupamento || (filtroAgrupamento === '__sem' ? !g.agrupamento_empresa_id : g.agrupamento_empresa_id === filtroAgrupamento))
    .filter(g => !filtroDepartamento || (filtroDepartamento === '__sem' ? !g.departamento : g.departamento === filtroDepartamento))
    .filter(g => !filtroTipo || (filtroTipo === '__admin' ? g.is_admin : filtroTipo === '__sem' ? (!g.is_admin && !g.tipo_id) : (!g.is_admin && g.tipo_id === filtroTipo)))
  // Departamentos do cadastro (Configurações → Departamentos) + algum valor antigo que ainda esteja em um grupo
  const departamentosDosGrupos = [...new Set([...departamentosGrupo, ...grupos.map(g => g.departamento).filter(Boolean)])].sort((a, b) => a.localeCompare(b, 'pt-BR'))

  return (
    <div className="p-6 max-w-screen-xl">
      <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Grupos de Acessos</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={openNewForm}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm font-medium"
          >
            <Plus className="h-4 w-4" />
            Novo Grupo
          </button>
        </div>
      </div>

      {/* Filtros abaixo do título */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
          <select
            value={filtroAgrupamento}
            onChange={e => setFiltroAgrupamento(e.target.value)}
            className="py-2 px-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Todos os grupos de empresa</option>
            {agrupamentosEmpresa.map(a => <option key={a.id} value={a.id}>{a.nome_agrupamento}</option>)}
            <option value="__sem">Sem grupo de empresa</option>
          </select>
          <select
            value={filtroDepartamento}
            onChange={e => setFiltroDepartamento(e.target.value)}
            className="py-2 px-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Todos os departamentos</option>
            {departamentosDosGrupos.map(d => <option key={d} value={d}>{d}</option>)}
            <option value="__sem">Sem departamento</option>
          </select>
          <select
            value={filtroTipo}
            onChange={e => setFiltroTipo(e.target.value)}
            className="py-2 px-2 text-sm border border-slate-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Todos os tipos</option>
            <option value="__admin">Administrador</option>
            {tiposGrupo.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}
            <option value="__sem">Personalizado (sem tipo)</option>
          </select>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar grupo, coluna ou usuário..."
              value={busca}
              onChange={e => setBusca(e.target.value)}
              className="pl-8 pr-8 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 w-64"
            />
            {busca && (
              <button onClick={() => setBusca('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
      </div>

      {/* list */}
      {loading ? (
        <p className="text-sm text-slate-400">Carregando...</p>
      ) : grupos.length === 0 ? (
        <div className="bg-white rounded-lg shadow border border-slate-200 p-10 text-center">
          <ShieldOff className="h-10 w-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm text-slate-500">Nenhum grupo cadastrado.</p>
          <p className="text-xs text-slate-400 mt-1">Crie um grupo e configure as permissões de acesso.</p>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow border border-slate-200 overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide w-16">Ações</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide">Nome do Grupo</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide">Grupo de Empresa</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide">Departamento</th>
                <th className="px-5 py-3 text-left text-xs font-semibold text-slate-600 uppercase tracking-wide">Tipo</th>
                <th className="px-5 py-3 text-center text-xs font-semibold text-slate-600 uppercase tracking-wide">Usuários</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {gruposOrdenados.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-sm text-slate-400">
                    Nenhum grupo encontrado para os filtros.
                  </td>
                </tr>
              )}
              {gruposOrdenados.map(g => (
                <tr key={g.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <div className="flex items-center">
                      <MenuEngrenagem compacto itens={[
                        { icon: Eye, cor: 'text-slate-600', titulo: 'Visualizar', onClick: () => setModalVisualizar(g) },
                        { icon: Edit2, cor: 'text-blue-600', titulo: 'Editar', onClick: () => openPermissoes(g) },
                        { icon: Copy, cor: 'text-indigo-600', titulo: 'Duplicar', descricao: 'Copia todas as permissões', disabled: duplicando === g.id, onClick: () => handleDuplicar(g) },
                        { icon: Trash2, cor: 'text-red-600', titulo: 'Excluir', onClick: () => handleDelete(g.id) },
                      ]} />
                    </div>
                  </td>
                  <td className="px-5 py-3 text-sm font-medium text-slate-900 whitespace-nowrap">
                    {g.nome_grupo}
                    {usuariosDaBusca(g).map(u => (
                      <div key={u.id} className="flex items-center gap-1 mt-0.5 text-[11px] font-normal text-blue-700">
                        <Users className="h-3 w-3" /> {u.nome_completo || u.nome}
                        {u.ativo === false && <span className="text-red-500">(inativo)</span>}
                      </div>
                    ))}
                  </td>
                  <td className="px-5 py-3 text-sm text-slate-600 whitespace-nowrap">
                    {nomeAgrupamento(g) || <span className="text-slate-300">—</span>}
                  </td>
                  <td className="px-5 py-3 text-sm text-slate-600 whitespace-nowrap">
                    {g.departamento || <span className="text-slate-300">—</span>}
                  </td>
                  <td className="px-5 py-3">
                    {g.is_admin ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">
                        <ShieldCheck className="h-3 w-3" /> Administrador
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                        {nomeTipo(g) || 'Personalizado'}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-center">
                    {(() => {
                      const qtd = todosUsuarios.filter(u => u.grupo_id === g.id).length
                      return (
                        <button
                          onClick={() => setModalUsuarios(g)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                            qtd > 0 ? 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100' : 'bg-slate-50 text-slate-400 border border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          <Users className="h-3 w-3" />
                          {qtd}
                        </button>
                      )
                    })()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ── MODAL VISUALIZAR GRUPO ── */}
      {modalVisualizar && (
        <ModalVisualizarGrupo
          g={modalVisualizar}
          qtdUsuarios={todosUsuarios.filter(u => u.grupo_id === modalVisualizar.id).length}
          empresas={empresasPorGrupo[modalVisualizar.id] || []}
          onVerUsuarios={() => { setModalVisualizar(null); setModalUsuarios(modalVisualizar) }}
          onEditarPermissoes={() => { setModalVisualizar(null); openPermissoes(modalVisualizar) }}
          onClose={() => setModalVisualizar(null)}
        />
      )}

      {/* ── MODAL USUÁRIOS DO GRUPO ── */}
      {modalUsuarios && (() => {
        const g = modalUsuarios
        const membros = todosUsuarios.filter(u => u.grupo_id === g.id)
        const outros = todosUsuarios.filter(u => u.grupo_id !== g.id)
        return (
          // eslint-disable-next-line react/display-name
          <ModalUsuarios
            g={g}
            membros={membros}
            outros={outros}
            grupos={grupos}
            salvandoUsuario={salvandoUsuario}
            onMover={handleMoverUsuario}
            onClose={() => setModalUsuarios(null)}
          />
        )
      })()}
    </div>
  )
}

function ModalVisualizarGrupo({ g, qtdUsuarios, empresas, onVerUsuarios, onEditarPermissoes, onClose }) {
  const empresasOrdenadas = [...empresas].sort((a, b) => (a.nome_empresa || '').localeCompare(b.nome_empresa || '', 'pt-BR'))
  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-white rounded-xl border border-slate-200 w-[480px] max-h-[85vh] shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50 shrink-0">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Eye className="h-4 w-4 text-slate-500" /> Visualizar Grupo
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Nome do Grupo</span>
            <span className="text-sm font-semibold text-slate-800">{g.nome_grupo}</span>
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Departamento</span>
            <span className="text-sm font-semibold text-slate-800">{g.departamento || '—'}</span>
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Tipo</span>
            {g.is_admin ? (
              <span className="inline-flex items-center gap-1 w-fit px-2 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-700">
                <ShieldCheck className="h-3 w-3" /> Administrador
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 w-fit px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                Personalizado
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Usuários no Grupo</span>
            <button
              onClick={onVerUsuarios}
              className="inline-flex items-center gap-1.5 w-fit px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 transition-colors"
            >
              <Users className="h-3 w-3" /> {qtdUsuarios} usuário(s) — ver lista
            </button>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Acesso por Empresa</span>
            {g.is_admin ? (
              <span className="text-xs font-semibold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-1 rounded-md w-fit">
                Todas as empresas (Administrador)
              </span>
            ) : empresasOrdenadas.length === 0 ? (
              <span className="text-xs text-slate-400">Nenhuma empresa liberada.</span>
            ) : (
              <div className="flex flex-col gap-1">
                {empresasOrdenadas.map(emp => (
                  <div key={emp.id} className="flex items-center gap-2 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md px-2.5 py-1.5">
                    <Building2 className="h-3 w-3 text-slate-400 shrink-0" />
                    <span className="font-medium">{emp.nome_empresa}</span>
                    {emp.sigla_empresa && <span className="ml-auto text-[10px] font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded">{emp.sigla_empresa}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 px-5 py-3 bg-slate-50 border-t border-slate-100 shrink-0">
          <button
            onClick={onEditarPermissoes}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-600 border border-blue-200 rounded-md hover:bg-blue-50 transition-colors"
          >
            <ShieldCheck className="h-3.5 w-3.5" /> Editar Permissões
          </button>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  )
}

function ModalUsuarios({ g, membros, outros, grupos, salvandoUsuario, onMover, onClose }) {
  const [busca, setBusca] = useState('')
  const q = busca.trim().toLowerCase()
  const membrosVisiveis = q ? membros.filter(u => (u.nome || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q)) : membros
  const outrosVisiveis = q ? outros.filter(u => (u.nome || '').toLowerCase().includes(q) || (u.email || '').toLowerCase().includes(q)) : outros
  return (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="bg-white rounded-xl border border-slate-200 w-[500px] max-h-[85vh] shadow-2xl flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50 shrink-0">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Users className="h-4 w-4 text-slate-500" /> Usuários — {g.nome_grupo}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">{membros.length} usuário(s) neste grupo</p>
            </div>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* busca */}
          <div className="px-5 py-3 border-b border-slate-100 shrink-0">
            <input
              type="text"
              placeholder="Buscar por nome ou e-mail..."
              value={busca}
              onChange={e => setBusca(e.target.value)}
              autoFocus
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex-1 overflow-y-auto">
            <div className="px-5 pt-4 pb-2">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-2">
                No grupo {q && membrosVisiveis.length !== membros.length && <span className="normal-case font-normal">({membrosVisiveis.length} de {membros.length})</span>}
              </p>
              {membrosVisiveis.length === 0 ? (
                <p className="text-xs text-slate-400 py-2">{q ? 'Nenhum membro encontrado.' : 'Nenhum usuário neste grupo.'}</p>
              ) : (
                <div className="space-y-1">
                  {membrosVisiveis.map(u => (
                    <div key={u.id} className="flex items-center gap-3 px-3 py-2 rounded-lg bg-blue-50 border border-blue-100">
                      <div className="w-7 h-7 rounded-full bg-blue-600 flex items-center justify-center shrink-0">
                        <span className="text-[11px] font-bold text-white uppercase">{(u.nome || u.email || '?').charAt(0)}</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">{u.nome || '—'}</p>
                        <p className="text-[11px] text-slate-400 truncate">{u.email}</p>
                      </div>
                      <button
                        onClick={() => onMover(u, null)}
                        disabled={salvandoUsuario === u.id}
                        title="Remover do grupo"
                        className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors disabled:opacity-40"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {outros.length > 0 && (
              <div className="px-5 pt-3 pb-4 border-t border-slate-100 mt-3">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-2">
                  Outros usuários {q && outrosVisiveis.length !== outros.length && <span className="normal-case font-normal">({outrosVisiveis.length} de {outros.length})</span>}
                </p>
                {outrosVisiveis.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">Nenhum usuário encontrado.</p>
                ) : (
                  <div className="space-y-1">
                    {outrosVisiveis.map(u => {
                      const grupoAtual = grupos.find(gr => gr.id === u.grupo_id)
                      return (
                        <div key={u.id} className="flex items-center gap-3 px-3 py-2 rounded-lg bg-slate-50 border border-slate-100">
                          <div className="w-7 h-7 rounded-full bg-slate-300 flex items-center justify-center shrink-0">
                            <span className="text-[11px] font-bold text-white uppercase">{(u.nome || u.email || '?').charAt(0)}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-slate-700 truncate">{u.nome || '—'}</p>
                            <p className="text-[11px] text-slate-400 truncate">
                              {u.email}
                              {grupoAtual && <span className="ml-1 text-slate-300">· {grupoAtual.nome_grupo}</span>}
                            </p>
                          </div>
                          <button
                            onClick={() => onMover(u, g.id)}
                            disabled={salvandoUsuario === u.id}
                            title="Adicionar a este grupo"
                            className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors disabled:opacity-40"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end px-5 py-3 bg-slate-50 border-t border-slate-100 shrink-0">
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
  )
}
