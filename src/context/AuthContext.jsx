import React, { createContext, useContext, useEffect, useState, useMemo } from 'react'
import { supabase } from '../services/supabaseClient'
import { normalizePath } from '../config/menuTree'
import { useLocation } from 'react-router-dom'
import { chaveMenuEmpresa } from '../config/menusEmpresa'
import { DIMENSOES_COMISSAO, escopoComissaoTudoLiberado, escopoComissaoTudoBloqueado } from '../utils/permissoesComissao'

const AuthContext = createContext(null)

// Monta o shape { [dimensao]: { modo, valores:Set } } a partir das linhas cruas das duas
// tabelas de escopo de Comissões — dimensão sem linha em `modos` vira TODOS (sem restrição).
function montarComissaoEscopo(modos, valores) {
  const escopo = {}
  for (const dim of DIMENSOES_COMISSAO) {
    const modoRow = (modos || []).find(m => m.dimensao === dim)
    escopo[dim] = {
      modo: modoRow?.modo === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'TODOS',
      valores: new Set((valores || []).filter(v => v.dimensao === dim).map(v => v.valor)),
    }
  }
  return escopo
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [permissionsLoading, setPermissionsLoading] = useState(false)
  const [permissions, setPermissions] = useState(new Set())
  const [permissoesAcoes, setPermissoesAcoes] = useState(new Set()) // Set de "menu_path|acao"
  const [isAdmin, setIsAdmin] = useState(false)
  const [empresasPermitidas, setEmpresasPermitidas] = useState(new Set())
  const [departamentosPermitidos, setDepartamentosPermitidos] = useState(new Set())
  // Restrição por Departamento EXCLUSIVA de Auditoria Externa — separada da de Gestão de
  // Projetos acima (antes as duas telas compartilhavam departamentosPermitidos).
  const [departamentosPermitidosAuditoria, setDepartamentosPermitidosAuditoria] = useState(new Set())
  // Restrição por Empresa EXCLUSIVA de Auditoria Externa — não pode reaproveitar
  // empresasPermitidas (guarda dim_empresas.id) porque o Ciclo de Auditoria referencia
  // proj_empresas.id, uma tabela diferente (ids não se cruzam entre as duas).
  const [empresasPermitidasAuditoria, setEmpresasPermitidasAuditoria] = useState(new Set())
  // Escopo de acesso exclusivo do módulo Cálculo de Comissões (5 dimensões, cada uma
  // TODOS ou INDIVIDUAL) — separado da restrição de Empresa usada em Garantias DAF.
  const [comissaoEscopo, setComissaoEscopo] = useState(escopoComissaoTudoLiberado())
  // Trava mestre: enquanto false, o grupo não enxerga nenhum funcionário em Cálculo de
  // Comissões — precisa ser habilitada manualmente em Grupos de Acesso (não vem ligada
  // por padrão, mesmo com as 5 dimensões todas em "Todos").
  const [comissaoEscopoHabilitado, setComissaoEscopoHabilitado] = useState(false)
  // Nível de acesso extra por Departamento (Map<departamento_id, 'editar'|'visualizar'>) —
  // ausência de entrada = 'editar' (sem restrição), somado às Ações já existentes.
  const [comissaoNivelSetor, setComissaoNivelSetor] = useState(new Map())
  const [userNome, setUserNome] = useState('')
  const [userNomeCompleto, setUserNomeCompleto] = useState('')
  const [usuarioId, setUsuarioId] = useState(null) // usuarios.id (≠ auth.users.id)
  const [userCargoId, setUserCargoId] = useState(null)
  // Funcionário ligado ao usuário (usuarios.funcionario_id) — ex: o prestador PJ vê a própria Nota Fiscal.
  const [userFuncionarioId, setUserFuncionarioId] = useState(null)
  // Agrupamento do Cargo escolhido em Usuários — não é guardado direto na tabela usuarios (que
  // guarda o cargo específico, cargo_id), é resolvido via dim_cargos.agrupamento_id. É contra
  // isso que o BPM compara (bpm_tasks.responsavel_agrupamento_cargo_id), não contra o cargo exato.
  const [userAgrupamentoCargoId, setUserAgrupamentoCargoId] = useState(null)
  const [trocarSenha, setTrocarSenha] = useState(false)

  // Simulação de visualização como outro usuário
  const [impersonando, setImpersonando] = useState(null) // { id, nome, email }
  const [impersonandoPermissions, setImpersonandoPermissions] = useState(new Set())
  const [impersonandoAcoes, setImpersonandoAcoes] = useState(new Set())
  const [projetosDeptoModo, setProjetosDeptoModo] = useState(null) // null | 'TODOS' | 'INDIVIDUAL'
  // Visão que abre primeiro em Garantias DAF (grupos_acesso.garantias_daf_default_view: 'dashboard' | 'tabela' = Controle)
  const [garantiasVisaoPadrao, setGarantiasVisaoPadrao] = useState(null)
  const [impersonandoGarantiasVisaoPadrao, setImpersonandoGarantiasVisaoPadrao] = useState(null)
  // Visão que abre primeiro na Auditoria O.S. Aberta (grupos_acesso.auditoria_os_default_view: 'dashboard' | 'controle')
  const [auditoriaVisaoPadrao, setAuditoriaVisaoPadrao] = useState(null)
  const [impersonandoAuditoriaVisaoPadrao, setImpersonandoAuditoriaVisaoPadrao] = useState(null)
  const [impersonandoIsAdmin, setImpersonandoIsAdmin] = useState(false)
  const [impersonandoEmpresas, setImpersonandoEmpresas] = useState(new Set())
  const [impersonandoDeptos, setImpersonandoDeptos] = useState(new Set())
  const [impersonandoProjetosDeptoModo, setImpersonandoProjetosDeptoModo] = useState(null)
  const [impersonandoDeptosAuditoria, setImpersonandoDeptosAuditoria] = useState(new Set())
  const [impersonandoEmpresasAuditoria, setImpersonandoEmpresasAuditoria] = useState(new Set())
  const [impersonandoComissaoEscopo, setImpersonandoComissaoEscopo] = useState(escopoComissaoTudoLiberado())
  const [impersonandoComissaoEscopoHabilitado, setImpersonandoComissaoEscopoHabilitado] = useState(false)
  const [impersonandoComissaoNivelSetor, setImpersonandoComissaoNivelSetor] = useState(new Map())
  const [impersonandoCargoId, setImpersonandoCargoId] = useState(null)
  const [impersonandoAgrupamentoCargoId, setImpersonandoAgrupamentoCargoId] = useState(null)
  // Acesso por Centro de Resultado (Contabilidade: DRE e Orçamento) — cadastro do Usuário, 16/12/2026.
  // null = todos os centros; Set = só os centros (ctb_cr_visuais.id) marcados.
  const [centrosPermitidos, setCentrosPermitidos] = useState(null)
  const [impersonandoCentros, setImpersonandoCentros] = useState(null)
  // Matriz Empresa (cadastro do Usuário, 16/12/2026): menu personalizado → Set das empresas daquele menu.
  // Menu sem linha = Padrão (empresas da aba Liberar Acessos).
  const [empresasPorMenu, setEmpresasPorMenu] = useState(new Map())
  const [impersonandoEmpresasPorMenu, setImpersonandoEmpresasPorMenu] = useState(new Map())
  const lerEmpresasPorMenu = async (usuarioIdLido) => {
    try {
      const { data, error } = await supabase.from('permissoes_empresa_usuario_menu').select('menu, empresas').eq('usuario_id', usuarioIdLido)
      if (error) return new Map()
      return new Map((data || []).map(l => [l.menu, new Set(l.empresas || [])]))
    } catch { return new Map() }
  }
  // Busca isolada: se a migration ainda não rodou, fica sem restrição em vez de derrubar o login.
  const lerCentrosUsuario = async (usuarioIdLido) => {
    try {
      const [{ data: u, error: e1 }, { data: crs, error: e2 }] = await Promise.all([
        supabase.from('usuarios').select('cr_modo').eq('id', usuarioIdLido).maybeSingle(),
        supabase.from('permissoes_cr_usuario').select('cr_visual_id').eq('usuario_id', usuarioIdLido),
      ])
      if (e1 || e2) return null
      if (u?.cr_modo === 'DESABILITADO') return new Set() // nenhum centro
      return u?.cr_modo === 'INDIVIDUAL' ? new Set((crs || []).map(r => r.cr_visual_id)) : null
    } catch { return null }
  }

  const loadPermissions = async (authUser) => {
    if (!authUser) {
      setPermissions(new Set())
      setIsAdmin(false)
      setEmpresasPermitidas(new Set())
      setDepartamentosPermitidos(new Set())
      setDepartamentosPermitidosAuditoria(new Set())
      setEmpresasPermitidasAuditoria(new Set())
      setComissaoEscopo(escopoComissaoTudoLiberado())
      setComissaoEscopoHabilitado(false)
      setComissaoNivelSetor(new Map())
      setUserNome('')
      setUsuarioId(null)
      setUserCargoId(null)
      setUserAgrupamentoCargoId(null)
      setPermissionsLoading(false)
      return
    }

    setPermissionsLoading(true)
    try {
      // Busca por email (mais robusto — evita mismatch entre auth.users.id e usuarios.id)
      const { data: perfil, error: e1 } = await supabase
        .from('usuarios')
        .select('id, grupo_id, nome, nome_completo, cargo_id, funcionario_id, depto_modo, comissao_escopo_habilitado')
        .eq('email', authUser.email)
        .maybeSingle()

      if (e1) {
        console.error('[Auth] Erro ao buscar perfil do usuário:', e1)
        setPermissions(new Set())
        setIsAdmin(false)
        setUserNome('')
        return
      }

      setUserNome(perfil?.nome || '')
      setUserNomeCompleto(perfil?.nome_completo || '')
      setUsuarioId(perfil?.id || null)
      setUserCargoId(perfil?.cargo_id || null)
      setUserFuncionarioId(perfil?.funcionario_id || null)
      if (perfil?.cargo_id) {
        const { data: cargo } = await supabase.from('dim_cargos').select('agrupamento_id').eq('id', perfil.cargo_id).maybeSingle()
        setUserAgrupamentoCargoId(cargo?.agrupamento_id || null)
      } else {
        setUserAgrupamentoCargoId(null)
      }

      if (!perfil?.grupo_id) {
        console.warn('[Auth] Usuário sem grupo_id — sem permissões atribuídas:', authUser.email)
        setPermissions(new Set())
        setIsAdmin(false)
        setComissaoEscopo(escopoComissaoTudoLiberado())
        setComissaoEscopoHabilitado(false)
        return
      }

      const [{ data: grupo, error: e2 },{ data: perms, error: e3 }, { data: empPerms }, { data: acoes }, { data: deptoPerms }, { data: deptoAuditPerms }, { data: empAuditPerms }] = await Promise.all([
        supabase.from('grupos_acesso').select('is_admin, auditoria_depto_modo, projetos_depto_modo, auditoria_empresa_modo, garantias_daf_default_view, auditoria_os_default_view').eq('id', perfil.grupo_id).single(),
        supabase.from('permissoes_grupo').select('menu_path').eq('grupo_id', perfil.grupo_id),
        // Empresas e Departamentos liberados ficam no cadastro do Usuário (desde 28/11/2026)
        supabase.from('permissoes_empresa_usuario').select('empresa_id').eq('usuario_id', perfil.id),
        supabase.from('permissoes_grupo_acoes').select('menu_path, acao').eq('grupo_id', perfil.grupo_id),
        supabase.from('permissoes_depto_usuario').select('departamento_nome').eq('usuario_id', perfil.id),
        supabase.from('permissoes_depto_grupo_auditoria').select('departamento_nome').eq('grupo_id', perfil.grupo_id),
        supabase.from('permissoes_empresa_grupo_auditoria').select('empresa_id').eq('grupo_id', perfil.grupo_id),
      ])

      if (e2) {
        console.error('[Auth] Erro ao buscar grupo de acesso:', e2)
        setPermissions(new Set())
        setIsAdmin(false)
        setEmpresasPermitidas(new Set())
        setDepartamentosPermitidos(new Set())
        setDepartamentosPermitidosAuditoria(new Set())
        setEmpresasPermitidasAuditoria(new Set())
        setComissaoEscopo(escopoComissaoTudoLiberado())
        setComissaoEscopoHabilitado(false)
        return
      }

      if (e3) {
        console.error('[Auth] Erro ao buscar permissões:', e3)
        setPermissions(new Set())
        setIsAdmin(false)
        setEmpresasPermitidas(new Set())
        setDepartamentosPermitidos(new Set())
        setDepartamentosPermitidosAuditoria(new Set())
        setEmpresasPermitidasAuditoria(new Set())
        setComissaoEscopo(escopoComissaoTudoLiberado())
        setComissaoEscopoHabilitado(false)
        return
      }

      console.log('[Auth] Permissões carregadas — isAdmin:', !!grupo?.is_admin, '| paths:', perms?.length ?? 0, '| empresas:', empPerms?.length ?? 0, '| deptos:', deptoPerms?.length ?? 0)
      setIsAdmin(!!grupo?.is_admin)
      setPermissions(new Set((perms || []).map(p => p.menu_path)))
      setEmpresasPermitidas(new Set((empPerms || []).map(p => p.empresa_id)))
      setProjetosDeptoModo(perfil?.depto_modo || null)
      setGarantiasVisaoPadrao(grupo?.garantias_daf_default_view || null)
      setAuditoriaVisaoPadrao(grupo?.auditoria_os_default_view || null)
      setDepartamentosPermitidos(perfil?.depto_modo === 'INDIVIDUAL' ? new Set((deptoPerms || []).map(p => p.departamento_nome))
        : perfil?.depto_modo === 'DESABILITADO' ? new Set(['__nenhum_departamento__']) // Desabilitado: nenhum projeto
        : new Set())
      setDepartamentosPermitidosAuditoria(grupo?.auditoria_depto_modo === 'INDIVIDUAL' ? new Set((deptoAuditPerms || []).map(p => p.departamento_nome)) : new Set())
      setEmpresasPermitidasAuditoria(grupo?.auditoria_empresa_modo === 'INDIVIDUAL' ? new Set((empAuditPerms || []).map(p => p.empresa_id)) : new Set())
      setPermissoesAcoes(new Set((acoes || []).map(a => `${a.menu_path}|${a.acao}`)))
      setCentrosPermitidos(await lerCentrosUsuario(perfil.id))
      setEmpresasPorMenu(await lerEmpresasPorMenu(perfil.id))

      // Busca isolada e best-effort: um problema aqui (coluna/tabela ainda não migrada, etc.)
      // nunca deve derrubar as permissões básicas já carregadas acima.
      try {
        // Acesso à Cálculo de Comissões fica no cadastro do Usuário (desde 28/11/2026)
        const [{ data: modos }, { data: valores }, { data: nivelSetor }] = await Promise.all([
          supabase.from('permissoes_comissao_usuario_modo').select('dimensao, modo').eq('usuario_id', perfil.id),
          supabase.from('permissoes_comissao_usuario_valor').select('dimensao, valor').eq('usuario_id', perfil.id),
          supabase.from('permissoes_comissao_usuario_setor_nivel').select('setor_id, nivel_acesso').eq('usuario_id', perfil.id),
        ])
        const grupoComissao = { comissao_escopo_habilitado: perfil.comissao_escopo_habilitado }
        setComissaoEscopo(montarComissaoEscopo(modos, valores))
        setComissaoEscopoHabilitado(!!grupoComissao?.comissao_escopo_habilitado)
        setComissaoNivelSetor(new Map((nivelSetor || []).map(r => [r.setor_id, r.nivel_acesso])))
      } catch {
        setComissaoEscopo(escopoComissaoTudoLiberado())
        setComissaoEscopoHabilitado(false)
        setComissaoNivelSetor(new Map())
      }

      try {
        const { data: flagSenha } = await supabase
          .from('usuarios').select('trocar_senha').eq('email', authUser.email).maybeSingle()
        setTrocarSenha(!!flagSenha?.trocar_senha)
      } catch { setTrocarSenha(false) }
    } catch (err) {
      console.error('[Auth] Exceção ao carregar permissões:', err)
      setPermissions(new Set())
      setIsAdmin(false)
      setEmpresasPermitidas(new Set())
      setDepartamentosPermitidos(new Set())
      setComissaoEscopo(escopoComissaoTudoLiberado())
      setComissaoEscopoHabilitado(false)
      setPermissoesAcoes(new Set())
    } finally {
      setPermissionsLoading(false)
    }
  }

  useEffect(() => {
    // Guarda o último userId para evitar recarregar permissões quando apenas o
    // token foi renovado (TOKEN_REFRESHED, SIGNED_IN no refoco de aba, etc.).
    // Só recarrega quando o usuário de fato muda (login/logout/troca de conta).
    let _lastUserId = null

    supabase.auth.getSession().then(({ data: { session } }) => {
      const authUser = session?.user ?? null
      _lastUserId = authUser?.id ?? null
      setUser(authUser)
      loadPermissions(authUser).finally(() => setLoading(false))
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const authUser = session?.user ?? null
      const newId = authUser?.id ?? null
      setUser(authUser)
      if (newId !== _lastUserId) {
        _lastUserId = newId
        loadPermissions(authUser)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const iniciarVisualizacao = async (usuario) => {
    try {
      const { data: perfil } = await supabase
        .from('usuarios')
        .select('grupo_id, cargo_id, depto_modo, comissao_escopo_habilitado, nome, nome_completo, email, funcionario_id')
        .eq('id', usuario.id)
        .maybeSingle()

      setImpersonandoCargoId(perfil?.cargo_id || null)
      if (perfil?.cargo_id) {
        const { data: cargo } = await supabase.from('dim_cargos').select('agrupamento_id').eq('id', perfil.cargo_id).maybeSingle()
        setImpersonandoAgrupamentoCargoId(cargo?.agrupamento_id || null)
      } else {
        setImpersonandoAgrupamentoCargoId(null)
      }

      if (!perfil?.grupo_id) {
        window.__visualizarComoEmail = usuario.email || perfil?.email || null
        setImpersonando({ ...usuario, ...(perfil || {}), id: usuario.id, semGrupo: true })
        setImpersonandoPermissions(new Set())
        setImpersonandoIsAdmin(false)
        setImpersonandoEmpresas(new Set())
        setImpersonandoDeptos(new Set())
        setImpersonandoDeptosAuditoria(new Set())
        setImpersonandoEmpresasAuditoria(new Set())
        setImpersonandoAcoes(new Set())
        setImpersonandoComissaoEscopo(escopoComissaoTudoLiberado())
        setImpersonandoComissaoEscopoHabilitado(false)
        setImpersonandoComissaoNivelSetor(new Map())
        return
      }

      const [{ data: grupo }, { data: perms }, { data: empPerms }, { data: acoes }, { data: deptoPerms }, { data: deptoAuditPerms }, { data: empAuditPerms }] = await Promise.all([
        supabase.from('grupos_acesso').select('is_admin, auditoria_depto_modo, projetos_depto_modo, auditoria_empresa_modo, garantias_daf_default_view, auditoria_os_default_view').eq('id', perfil.grupo_id).single(),
        supabase.from('permissoes_grupo').select('menu_path').eq('grupo_id', perfil.grupo_id),
        supabase.from('permissoes_empresa_usuario').select('empresa_id').eq('usuario_id', usuario.id),
        supabase.from('permissoes_grupo_acoes').select('menu_path, acao').eq('grupo_id', perfil.grupo_id),
        supabase.from('permissoes_depto_usuario').select('departamento_nome').eq('usuario_id', usuario.id),
        supabase.from('permissoes_depto_grupo_auditoria').select('departamento_nome').eq('grupo_id', perfil.grupo_id),
        supabase.from('permissoes_empresa_grupo_auditoria').select('empresa_id').eq('grupo_id', perfil.grupo_id),
      ])

      setImpersonandoIsAdmin(!!grupo?.is_admin)
      setImpersonandoPermissions(new Set((perms || []).map(p => p.menu_path)))
      setImpersonandoEmpresas(new Set((empPerms || []).map(p => p.empresa_id)))
      setImpersonandoProjetosDeptoModo(perfil?.depto_modo || null)
      setImpersonandoGarantiasVisaoPadrao(grupo?.garantias_daf_default_view || null)
      setImpersonandoAuditoriaVisaoPadrao(grupo?.auditoria_os_default_view || null)
      setImpersonandoDeptos(perfil?.depto_modo === 'INDIVIDUAL' ? new Set((deptoPerms || []).map(p => p.departamento_nome))
        : perfil?.depto_modo === 'DESABILITADO' ? new Set(['__nenhum_departamento__']) // Desabilitado: nenhum projeto
        : new Set())
      setImpersonandoDeptosAuditoria(grupo?.auditoria_depto_modo === 'INDIVIDUAL' ? new Set((deptoAuditPerms || []).map(p => p.departamento_nome)) : new Set())
      setImpersonandoEmpresasAuditoria(grupo?.auditoria_empresa_modo === 'INDIVIDUAL' ? new Set((empAuditPerms || []).map(p => p.empresa_id)) : new Set())
      setImpersonandoAcoes(new Set((acoes || []).map(a => `${a.menu_path}|${a.acao}`)))
      setImpersonandoCentros(await lerCentrosUsuario(usuario.id))
      setImpersonandoEmpresasPorMenu(await lerEmpresasPorMenu(usuario.id))
      window.__visualizarComoEmail = usuario.email || perfil?.email || null
      setImpersonando({ ...usuario, ...(perfil || {}), id: usuario.id })

      // Best-effort — nunca deve impedir a visualização como o usuário mesmo se falhar.
      try {
        const [{ data: modos }, { data: valores }, { data: nivelSetor }] = await Promise.all([
          supabase.from('permissoes_comissao_usuario_modo').select('dimensao, modo').eq('usuario_id', usuario.id),
          supabase.from('permissoes_comissao_usuario_valor').select('dimensao, valor').eq('usuario_id', usuario.id),
          supabase.from('permissoes_comissao_usuario_setor_nivel').select('setor_id, nivel_acesso').eq('usuario_id', usuario.id),
        ])
        const grupoComissao = { comissao_escopo_habilitado: perfil.comissao_escopo_habilitado }
        setImpersonandoComissaoEscopo(montarComissaoEscopo(modos, valores))
        setImpersonandoComissaoEscopoHabilitado(!!grupoComissao?.comissao_escopo_habilitado)
        setImpersonandoComissaoNivelSetor(new Map((nivelSetor || []).map(r => [r.setor_id, r.nivel_acesso])))
      } catch {
        setImpersonandoComissaoEscopo(escopoComissaoTudoLiberado())
        setImpersonandoComissaoEscopoHabilitado(false)
        setImpersonandoComissaoNivelSetor(new Map())
      }
    } catch (err) {
      console.error('[Auth] Erro ao iniciar visualização:', err)
    }
  }

  const encerrarVisualizacao = () => {
    window.__visualizarComoEmail = null
    setImpersonando(null)
    setImpersonandoPermissions(new Set())
    setImpersonandoIsAdmin(false)
    setImpersonandoEmpresas(new Set())
    setImpersonandoDeptos(new Set())
    setImpersonandoDeptosAuditoria(new Set())
    setImpersonandoEmpresasAuditoria(new Set())
    setImpersonandoAcoes(new Set())
    setImpersonandoComissaoEscopo(escopoComissaoTudoLiberado())
    setImpersonandoComissaoEscopoHabilitado(false)
    setImpersonandoComissaoNivelSetor(new Map())
    setImpersonandoCargoId(null)
    setImpersonandoAgrupamentoCargoId(null)
    setImpersonandoCentros(null)
    setImpersonandoEmpresasPorMenu(new Map())
  }

  const login = async (email, senha) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha })
    if (error) throw error
    setUser(data.user)
    return data
  }

  const marcarSenhaTrocada = async () => {
    try {
      await supabase.from('usuarios')
        .update({ trocar_senha: false })
        .eq('email', user.email)
    } catch (err) {
      console.error('[Auth] Erro ao marcar senha trocada:', err)
    }
    setTrocarSenha(false)
  }

  const logout = async () => {
    await supabase.auth.signOut()
    setUser(null)
    setPermissions(new Set())
    setIsAdmin(false)
    setEmpresasPermitidas(new Set())
    setEmpresasPorMenu(new Map())
    setDepartamentosPermitidos(new Set())
    setComissaoEscopo(escopoComissaoTudoLiberado())
    setComissaoEscopoHabilitado(false)
    setTrocarSenha(false)
    setPermissoesAcoes(new Set())
    setUserNome('')
  }

  const hasPermission = (path) => {
    if (impersonando) {
      if (impersonandoIsAdmin) return true
      return impersonandoPermissions.has(normalizePath(path))
    }
    if (isAdmin) return true
    return permissions.has(normalizePath(path))
  }

  const hasAction = (path, acao) => {
    if (impersonando) {
      if (impersonandoIsAdmin) return true
      return impersonandoAcoes.has(`${normalizePath(path)}|${acao}`)
    }
    if (isAdmin) return true
    return permissoesAcoes.has(`${normalizePath(path)}|${acao}`)
  }

  // Verifica ação específica — sem flag configurada = negado (deny by default).
  const hasActionOrDefault = (path, acao) => {
    if (impersonando) {
      if (impersonandoIsAdmin) return true
      return impersonandoAcoes.has(`${normalizePath(path)}|${acao}`)
    }
    if (isAdmin) return true
    return permissoesAcoes.has(`${normalizePath(path)}|${acao}`)
  }

  // Matriz Empresa: no menu personalizado valem as empresas da linha; nos demais, as da aba Liberar Acessos.
  const location = useLocation()
  const chaveMenuAtual = chaveMenuEmpresa(location.pathname)
  const empresasDoMenuReal = useMemo(
    () => (chaveMenuAtual && empresasPorMenu.get(chaveMenuAtual)) || empresasPermitidas,
    [chaveMenuAtual, empresasPorMenu, empresasPermitidas]
  )
  const empresasDoMenuImpersonando = useMemo(
    () => (chaveMenuAtual && impersonandoEmpresasPorMenu.get(chaveMenuAtual)) || impersonandoEmpresas,
    [chaveMenuAtual, impersonandoEmpresasPorMenu, impersonandoEmpresas]
  )

  const hasEmpresaPermission = (empresaId) => {
    if (impersonando) {
      if (impersonandoIsAdmin) return true
      return empresasDoMenuImpersonando.has(empresaId)
    }
    if (isAdmin) return true
    return empresasDoMenuReal.has(empresaId)
  }

  // Reflete o grupo de acesso "em vigor" — quando um admin está em modo de
  // visualização como outro usuário, o grupo admin do usuário real não deve
  // liberar telas/alertas exclusivos de admin.
  const isAdminEfetivo = impersonando ? impersonandoIsAdmin : isAdmin

  // Set de departamentos permitidos considerando impersonação. Empty = sem restrição.
  const departamentosPermitidosEfetivos = useMemo(
    () => isAdminEfetivo ? new Set() : (impersonando ? impersonandoDeptos : departamentosPermitidos),
    [isAdminEfetivo, impersonando, impersonandoDeptos, departamentosPermitidos]
  )
  // Modo de acesso por departamento para Gestão de Projetos (null | 'TODOS' | 'INDIVIDUAL')
  const projetosDeptoModoEfetivo = isAdminEfetivo ? null : (impersonando ? impersonandoProjetosDeptoModo : projetosDeptoModo)
  const garantiasVisaoPadraoEfetiva = (impersonando ? impersonandoGarantiasVisaoPadrao : garantiasVisaoPadrao) === 'tabela' ? 'controle' : 'dashboard'
  const auditoriaVisaoPadraoEfetiva = (impersonando ? impersonandoAuditoriaVisaoPadrao : auditoriaVisaoPadrao) === 'controle' ? 'controle' : 'dashboard'
  // Mesma lógica, mas pro escopo exclusivo de Auditoria Externa (tabela separada).
  const departamentosPermitidosAuditoriaEfetivos = useMemo(
    () => isAdminEfetivo ? new Set() : (impersonando ? impersonandoDeptosAuditoria : departamentosPermitidosAuditoria),
    [isAdminEfetivo, impersonando, impersonandoDeptosAuditoria, departamentosPermitidosAuditoria]
  )
  // Empresa "em vigor" (considera admin e visualização como outro usuário) — mesmo padrão
  // acima. `empresasPermitidas` (bruto) continua exportado pra não quebrar quem já lida com
  // isAdmin no próprio call site (Projetos, Garantias DAF, Comissões).
  const empresasPermitidasEfetivas = useMemo(
    () => isAdminEfetivo ? new Set() : (impersonando ? empresasDoMenuImpersonando : empresasDoMenuReal),
    [isAdminEfetivo, impersonando, empresasDoMenuImpersonando, empresasDoMenuReal]
  )
  // Mesma lógica, mas pro escopo de Empresa exclusivo de Auditoria Externa (proj_empresas.id,
  // não dim_empresas.id — ver comentário acima da declaração de empresasPermitidasAuditoria).
  const empresasPermitidasAuditoriaEfetivas = useMemo(
    () => isAdminEfetivo ? new Set() : (impersonando ? impersonandoEmpresasAuditoria : empresasPermitidasAuditoria),
    [isAdminEfetivo, impersonando, impersonandoEmpresasAuditoria, empresasPermitidasAuditoria]
  )

  // Escopo de Cálculo de Comissões "em vigor" — admin (real ou impersonando) sempre vê tudo.
  // A dimensão "empresa" é controlada por "Acesso por Empresa" (empresasPermitidas), unificando
  // a restrição de empresa entre todos os módulos (Garantias DAF, Projetos, Comissões, etc.).
  const comissaoEscopoEfetivo = useMemo(() => {
    if (isAdminEfetivo) return escopoComissaoTudoLiberado()
    const habilitado = impersonando ? impersonandoComissaoEscopoHabilitado : comissaoEscopoHabilitado
    if (!habilitado) return escopoComissaoTudoBloqueado()
    const escopo = impersonando ? impersonandoComissaoEscopo : comissaoEscopo
    const emps = impersonando ? impersonandoEmpresas : empresasPermitidas
    return { ...escopo, empresa: { modo: 'INDIVIDUAL', valores: emps } }
  }, [isAdminEfetivo, impersonando, impersonandoComissaoEscopoHabilitado, comissaoEscopoHabilitado, impersonandoComissaoEscopo, comissaoEscopo, empresasPermitidas, impersonandoEmpresas])

  // Nível de acesso extra por Setor — admin (real ou impersonando) nunca é restringido.
  const comissaoNivelSetorEfetivo = useMemo(() => {
    if (isAdminEfetivo) return new Map()
    return impersonando ? impersonandoComissaoNivelSetor : comissaoNivelSetor
  }, [isAdminEfetivo, impersonando, impersonandoComissaoNivelSetor, comissaoNivelSetor])

  // Cargo "em vigor" (considera visualização como outro usuário) e o Agrupamento resolvido a
  // partir dele — usado pra saber se a pessoa pode assumir uma tarefa do BPM restrita a um
  // agrupamento de cargos (bpm_tasks.responsavel_agrupamento_cargo_id compara contra este).
  // Centros de Resultado "em vigor" (Contabilidade): null = todos (admin sempre vê todos).
  const centrosPermitidosEfetivos = isAdminEfetivo ? null : (impersonando ? impersonandoCentros : centrosPermitidos)

  const cargoIdEfetivo = impersonando ? impersonandoCargoId : userCargoId
  const agrupamentoCargoIdEfetivo = impersonando ? impersonandoAgrupamentoCargoId : userAgrupamentoCargoId

  return (
    // "Visualizar como": tudo o que as telas leem do usuário (identidade, administrador, empresas,
    // departamentos, cargo, funcionário) passa a ser o do usuário visualizado — a tela fica igual à dele.
    // `user` continua sendo o login real (gravações registram quem fez). `isAdminReal` = administrador de verdade.
    <AuthContext.Provider value={{
      user, loading, permissionsLoading,
      userNome: impersonando ? (impersonando.nome || '') : userNome,
      userNomeCompleto: impersonando ? (impersonando.nome_completo || '') : userNomeCompleto,
      usuarioId: impersonando ? impersonando.id : usuarioId,
      userCargoId: impersonando ? impersonandoCargoId : userCargoId,
      userFuncionarioId: impersonando ? (impersonando.funcionario_id || null) : userFuncionarioId,
      emailEfetivo: impersonando ? impersonando.email : user?.email,
      cargoIdEfetivo, agrupamentoCargoIdEfetivo,
      login, logout,
      hasPermission, hasAction, hasActionOrDefault, hasEmpresaPermission,
      isAdmin: isAdminEfetivo, isAdminReal: isAdmin, isAdminEfetivo,
      empresasPermitidas: impersonando ? empresasDoMenuImpersonando : empresasDoMenuReal, empresasPermitidasEfetivas,
      departamentosPermitidos: impersonando ? impersonandoDeptos : departamentosPermitidos, departamentosPermitidosEfetivos, projetosDeptoModoEfetivo, garantiasVisaoPadraoEfetiva, auditoriaVisaoPadraoEfetiva,
      departamentosPermitidosAuditoriaEfetivos, empresasPermitidasAuditoriaEfetivas,
      comissaoEscopoEfetivo, comissaoNivelSetorEfetivo, centrosPermitidosEfetivos,
      trocarSenha, marcarSenhaTrocada,
      impersonando, iniciarVisualizacao, encerrarVisualizacao,
    }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
