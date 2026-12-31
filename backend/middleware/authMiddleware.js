/**
 * Valida o access_token do Supabase Auth (o que o frontend realmente tem via
 * AuthContext/supabase.auth) — não é o JWT local emitido por /api/login, que é
 * um fluxo legado não usado pelo frontend atual.
 */
import { getSupabaseAdmin } from '../services/supabaseAdmin.js'

export async function authMiddleware(req, res, next) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return res.status(401).json({ error: 'Token de autenticação ausente.' })

  const supabaseAdmin = getSupabaseAdmin()
  if (!supabaseAdmin) return res.status(503).json({ error: 'SUPABASE_SERVICE_KEY não configurada no backend.' })

  const { data, error } = await supabaseAdmin.auth.getUser(token)
  if (error || !data?.user) {
    // Motivo real do Supabase (ex: session_not_found = sessão encerrada no servidor; exige novo login).
    const motivo = error?.code || error?.message || 'sem usuário'
    console.warn(`[auth] token recusado: ${motivo}`)
    return res.status(401).json({ error: `Sessão inválida ou expirada — saia do Portal e entre novamente. (${motivo})` })
  }

  req.user = { id: data.user.id, email: data.user.email }

  // "Visualizar como" (tela Usuários): o administrador vê exatamente o que o usuário vê — permissões,
  // ações e filtros de empresa passam a ser os do usuário visualizado. Só vale se o login real for admin.
  const visualizarComo = String(req.headers['x-visualizar-como'] || '').trim().toLowerCase()
  if (visualizarComo && visualizarComo !== (data.user.email || '').toLowerCase()) {
    const real = await getPerfilUsuario(data.user.email)
    if (real?.is_admin) req.user = { id: data.user.id, email: visualizarComo, emailReal: data.user.email, visualizandoComo: true }
  }
  next()
}

// Perfil do usuário logado em `usuarios` (casado por e-mail, como as policies RLS sec_*).
// Retorna { id, grupo_id, is_admin, menus:Set } ou null se não houver perfil ativo.
// Cache curto: uma tela dispara várias requisições seguidas e as permissões mudam raramente.
const CACHE_MS = 30_000
const cachePerfil = new Map()

export async function getPerfilUsuario(email) {
  const supabaseAdmin = getSupabaseAdmin()
  if (!supabaseAdmin || !email) return null
  const chave = email.toLowerCase()
  const hit = cachePerfil.get(chave)
  if (hit && Date.now() - hit.em < CACHE_MS) return hit.perfil

  const { data: perfil } = await supabaseAdmin
    .from('usuarios').select('id, grupo_id, ativo').ilike('email', email).limit(1).maybeSingle()
  let resultado = null
  if (perfil && perfil.ativo !== false) {
    const [{ data: grupo }, { data: menus }] = perfil.grupo_id
      ? await Promise.all([
          supabaseAdmin.from('grupos_acesso').select('is_admin').eq('id', perfil.grupo_id).maybeSingle(),
          supabaseAdmin.from('permissoes_grupo').select('menu_path').eq('grupo_id', perfil.grupo_id),
        ])
      : [{ data: null }, { data: [] }]
    resultado = {
      id: perfil.id,
      grupo_id: perfil.grupo_id,
      is_admin: !!grupo?.is_admin,
      menus: new Set((menus || []).map(m => m.menu_path)),
    }
  }
  cachePerfil.set(chave, { perfil: resultado, em: Date.now() })
  return resultado
}

const middlewareMenu = (permite) => async (req, res, next) => {
  try {
    const perfil = await getPerfilUsuario(req.user?.email)
    if (!perfil) return res.status(403).json({ error: 'Usuário sem perfil ativo.' })
    if (!perfil.is_admin && !permite(perfil.menus)) return res.status(403).json({ error: 'Sem permissão para esta operação.' })
    req.perfil = perfil
    next()
  } catch (err) {
    next(err)
  }
}

// Exige que o grupo do usuário seja admin ou tenha algum dos menus (mesma regra do PermissionRoute
// e das policies RLS). Usar sempre depois de authMiddleware.
export const requireMenu = (...menuPaths) =>
  middlewareMenu(menus => menuPaths.some(m => menus.has(m)))

// Exige uma ação do menu (tabela permissoes_grupo_acoes, a mesma do hasAction do frontend). Admin sempre pode.
export const requireAcao = (menuPath, acao) => async (req, res, next) => {
  try {
    const perfil = await getPerfilUsuario(req.user?.email)
    if (!perfil) return res.status(403).json({ error: 'Usuário sem perfil ativo.' })
    if (!perfil.is_admin) {
      const { data } = await getSupabaseAdmin().from('permissoes_grupo_acoes').select('acao')
        .eq('grupo_id', perfil.grupo_id).eq('menu_path', menuPath).eq('acao', acao).limit(1)
      if (!data?.length) return res.status(403).json({ error: 'Sem permissão para esta operação.' })
    }
    req.perfil = perfil
    next()
  } catch (err) {
    next(err)
  }
}

// Igual ao requireMenu, mas por prefixo de menu (ex: 'garantia' cobre 'garantias-daf-titulos').
export const requireMenuLike = (...prefixos) =>
  middlewareMenu(menus => [...menus].some(m => prefixos.some(p => m.startsWith(p))))

// ── Escopo por empresa (empresas liberadas no cadastro do Usuário) ─────────────────────────
// Os arquivos do SharePoint só trazem o nome da empresa. Mesmo critério do frontend
// (useEmpresasGarantias): nome casado com fantasia, nome oficial e nome no sistema, sem acento/caixa.
export const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const CAMPOS_EMPRESA = ['empresa_nome', 'empresa', 'titulo_empresa_nome', 'empresa_desc']
const cacheEmpresas = new Map()

// Matriz Empresa (16/12/2026): chaves de menu iguais às de src/config/menusEmpresa.js.
export const CHAVES_MENU_EMPRESA = new Set(['bi/agendamento-servicos', 'bi/planos-manutencao', 'pos-vendas/possibilidades',
  'pos-vendas/produtividade', 'garantias-daf', 'auditoria-os-aberto', 'honda/contas-a-receber', 'kpi/matriz', 'metas', 'ferias',
  'frota', 'armazenamento-veiculos', 'gestao', 'truckpag', 'pecas', 'pecas-motos', 'bi/indicadores-rh', 'entrada-documentos', 'bi/nps-daf'])

// Menu da requisição: o frontend manda X-Menu-Empresa com o menu da tela aberta. Só vale se for um
// dos menus que a rota atende (`permitidas`); senão fica o primeiro deles (nunca escolhido pelo cliente).
export function menuEmpresaDaReq(req, permitidas = []) {
  const h = String(req.headers['x-menu-empresa'] || '').trim()
  if (permitidas.length) return permitidas.includes(h) ? h : permitidas[0]
  return CHAVES_MENU_EMPRESA.has(h) ? h : null
}

// Ids das empresas do usuário num menu: as personalizadas na Matriz Empresa ou, sem elas,
// as da aba Liberar Acessos (cadastro do Usuário, desde 28/11/2026).
export async function idsEmpresasPermitidas(usuarioId, menu = null) {
  const supabaseAdmin = getSupabaseAdmin()
  if (menu) {
    const { data: linha, error } = await supabaseAdmin.from('permissoes_empresa_usuario_menu').select('empresas')
      .eq('usuario_id', usuarioId).eq('menu', menu).maybeSingle()
    if (!error && linha) return new Set(linha.empresas || [])
  }
  const { data: perms } = await supabaseAdmin.from('permissoes_empresa_usuario').select('empresa_id').eq('usuario_id', usuarioId)
  return new Set((perms || []).map(p => p.empresa_id))
}

export async function nomesEmpresasPermitidas(usuarioId, menu = null) {
  const chaveCache = `${usuarioId}|${menu || ''}`
  const hit = cacheEmpresas.get(chaveCache)
  if (hit && Date.now() - hit.em < CACHE_MS) return hit.nomes
  const supabaseAdmin = getSupabaseAdmin()
  const ids = [...await idsEmpresasPermitidas(usuarioId, menu)]
  const nomes = new Set()
  if (ids.length) {
    const { data: emps } = await supabaseAdmin
      .from('dim_empresas').select('empresa_fantasia, nome_empresa, nome_empresa_sistema').in('id', ids)
    for (const e of emps || []) for (const n of [e.empresa_fantasia, e.nome_empresa, e.nome_empresa_sistema]) if (n) nomes.add(normalizar(n))
  }
  cacheEmpresas.set(chaveCache, { nomes, em: Date.now() })
  return nomes
}

function filtrar(valor, nomes) {
  if (Array.isArray(valor)) {
    return valor
      .filter(item => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return true
        const campo = CAMPOS_EMPRESA.find(c => typeof item[c] === 'string')
        return campo ? nomes.has(normalizar(item[campo])) : true
      })
      .map(item => filtrar(item, nomes))
  }
  if (valor && typeof valor === 'object') {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, filtrar(v, nomes)]))
  }
  return valor
}

// Para rotas que devolvem linhas do SharePoint de várias empresas: não-admin só recebe as linhas das
// empresas liberadas para o menu (Matriz Empresa). `menus` = menus que a rota atende.
// Usar depois de authMiddleware. Admin recebe tudo.
export const filtrarPorEmpresa = (...menus) => async (req, res, next) => {
  try {
    const perfil = await getPerfilUsuario(req.user?.email)
    if (!perfil) return res.status(403).json({ error: 'Usuário sem perfil ativo.' })
    if (perfil.is_admin) return next()
    const nomes = await nomesEmpresasPermitidas(perfil.id, menuEmpresaDaReq(req, menus))
    const jsonOriginal = res.json.bind(res)
    res.json = (corpo) => jsonOriginal(res.statusCode < 400 ? filtrar(corpo, nomes) : corpo)
    next()
  } catch (err) {
    next(err)
  }
}
