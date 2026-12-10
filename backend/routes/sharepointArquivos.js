// Governança › Pasta SharePoint (10/12/2026) — montado em /api/sharepoint-arquivos com
// requireMenu('governanca/arquivos-sharepoint'). O usuário envia, substitui, renomeia e exclui arquivos em pastas
// do SharePoint sem entrar no SharePoint. Quem pode cada coisa = ações do menu no Grupo de Acessos:
//   navegar (subpastas) · baixar · inserir · substituir · editar (renomear) · excluir · configurar_pastas
// Sem nenhuma ação: só vê a lista da pasta liberada (sem subpastas). (quais pastas aparecem e para quais grupos)
// Só dentro das pastas cadastradas (sp_pastas_liberadas) e das subpastas delas. Tudo fica em sp_arquivos_log.
// Excluir manda para a lixeira do SharePoint; substituir guarda a versão anterior no histórico do SharePoint.
import { Router } from 'express'
import axios from 'axios'
import { getSupabaseAdmin } from '../services/supabaseAdmin.js'
import { graphRequest, isConfigured } from '../services/graphClient.js'

const router = Router()
const MENU = 'governanca/arquivos-sharepoint'
const LIMITE = 14 * 1024 * 1024 // o corpo da requisição vai em base64 (limite de 20 MB do express.json)
const SIMPLES = 4 * 1024 * 1024 // até 4 MB o Graph aceita envio direto; acima, sessão de upload em partes
const PARTE = 320 * 1024 * 12  // parte da sessão de upload (múltiplo de 320 KiB, exigência do Graph)
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const RAIZ = 'raiz', NOME_RAIZ = 'Todo o SharePoint (Banco de Dados)'
const NOME_INVALIDO = /["*:<>?/\\|]/

class Recusa extends Error { constructor(status, msg) { super(msg); this.status = status } }
const msgGraph = (e) => e.response?.data?.error?.message || e.message
const wrap = (fn) => async (req, res) => {
  try {
    if (!isConfigured() || !process.env.SHAREPOINT_DRIVE_ID) throw new Recusa(503, 'O acesso ao SharePoint não está configurado no backend.')
    const r = await fn(req, res)
    if (r !== undefined) res.json(r)
  } catch (e) {
    const st = e.status || (e.response?.status === 404 ? 404 : 500)
    if (!e.status) console.error('[sharepoint-arquivos]', msgGraph(e))
    res.status(st).json({ error: st === 404 && !e.status ? 'Arquivo ou pasta não encontrado no SharePoint (pode ter sido movido ou excluído).' : (e.status ? e.message : msgGraph(e)) })
  }
}
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data }
// Visualizar como (10/12/2026): funciona igual ao usuário visualizado; o registro guarda o login real e por quem estava visualizando
const autor = (req) => req.user.visualizandoComo
  ? `${String(req.user.emailReal).toLowerCase()} (visualizando como ${String(req.user.email).toLowerCase()})`
  : String(req.user.email).toLowerCase()
const drive = () => `/drives/${process.env.SHAREPOINT_DRIVE_ID}`
const enderecar = (caminho) => `${drive()}/root:${encodeURI(caminho).replace(/#/g, '%23')}`

// Caminho limpo: "/A/B". Recusa "." e ".." e caracteres que o SharePoint não aceita.
function limparCaminho(c) {
  const partes = String(c || '').split('/').map(p => p.trim()).filter(Boolean)
  if (partes.some(p => p === '.' || p === '..' || NOME_INVALIDO.test(p))) throw new Recusa(400, 'Caminho inválido.')
  return partes.length ? '/' + partes.join('/') : ''
}
function limparNome(n) {
  const nome = String(n || '').trim()
  if (!nome || nome.length > 200 || nome === '.' || nome === '..' || NOME_INVALIDO.test(nome) || nome.startsWith('~$') || nome.endsWith('.'))
    throw new Recusa(400, 'Nome de arquivo inválido. Não use " * : < > ? / \\ | e não termine com ponto.')
  return nome
}

async function temAcao(req, acao) {
  if (req.perfil.is_admin) return true
  const d = ok(await getSupabaseAdmin().from('permissoes_grupo_acoes').select('acao')
    .eq('grupo_id', req.perfil.grupo_id).eq('menu_path', MENU).eq('acao', acao).limit(1))
  return d.length > 0
}
async function exigir(req, acao, texto) {
  if (!(await temAcao(req, acao))) throw new Recusa(403, `Seu grupo de acesso não tem permissão para ${texto}.`)
}

// Pasta cadastrada que o usuário pode ver + subpasta pedida (sempre dentro dela)
async function pastaDoUsuario(req, pastaId, sub) {
  if (limparCaminho(sub)) await exigir(req, 'navegar', 'abrir subpastas')
  // Administrador (10/12/2026): além das cadastradas, "Todo o SharePoint" = a biblioteca inteira desde a raiz
  if (pastaId === RAIZ) {
    if (!req.perfil.is_admin) throw new Recusa(403, 'Você não tem acesso a esta pasta.')
    return { pasta: { id: null, nome: NOME_RAIZ, caminho: '' }, caminho: limparCaminho(sub) }
  }
  if (!UUID.test(pastaId || '')) throw new Recusa(400, 'Pasta inválida.')
  const p = ok(await getSupabaseAdmin().from('sp_pastas_liberadas').select('*').eq('id', pastaId).maybeSingle())
  const vê = p && (req.perfil.is_admin || (p.ativo && ( !p.grupos_ids?.length || p.grupos_ids.includes(req.perfil.grupo_id))))
  if (!vê) throw new Recusa(403, 'Você não tem acesso a esta pasta.')
  return { pasta: p, caminho: limparCaminho(p.caminho + '/' + limparCaminho(sub)) }
}
async function registrar(req, { acao, pasta, caminho, arquivo, anterior = null, tamanho = null }) {
  const { error } = await getSupabaseAdmin().from('sp_arquivos_log').insert({ usuario: autor(req), acao, pasta_id: pasta.id, caminho, arquivo, anterior, tamanho })
  if (error) console.error('[sharepoint-arquivos] registro:', error.message)
}
async function itemExiste(caminho) {
  try { return await graphRequest('get', `${enderecar(caminho)}?$select=id,name,file,folder`) } catch (e) { if (e.response?.status === 404) return null; throw e }
}

async function listarFilhos(caminho, soPastas = false) {
  const base = caminho ? `${enderecar(caminho)}:/children` : `${drive()}/root/children`
  let url = `${base}?$top=999&$select=id,name,size,file,folder,lastModifiedDateTime,lastModifiedBy`
  const itens = []
  while (url) {
    const r = await graphRequest('get', url)
    itens.push(...(r.value || []))
    url = r['@odata.nextLink'] ? r['@odata.nextLink'].replace('https://graph.microsoft.com/v1.0', '') : null
  }
  return itens.filter(i => !soPastas || i.folder).map(i => ({
    nome: i.name, pasta: !!i.folder, tamanho: i.folder ? null : i.size, filhos: i.folder?.childCount ?? null,
    alterado_em: i.lastModifiedDateTime, alterado_por: i.lastModifiedBy?.user?.displayName || i.lastModifiedBy?.application?.displayName || null,
  })).sort((a, b) => (b.pasta - a.pasta) || a.nome.localeCompare(b.nome, 'pt-BR'))
}

// Envio: direto até 4 MB; acima, sessão de upload em partes. conflito: 'fail' (novo) | 'replace' (substituir)
async function gravar(caminhoArquivo, buffer, conflito) {
  if (buffer.length <= SIMPLES) {
    return graphRequest('put', `${enderecar(caminhoArquivo)}:/content?@microsoft.graph.conflictBehavior=${conflito}`,
      { data: buffer, headers: { 'Content-Type': 'application/octet-stream' } })
  }
  const sessao = await graphRequest('post', `${enderecar(caminhoArquivo)}:/createUploadSession`,
    { data: { item: { '@microsoft.graph.conflictBehavior': conflito } } })
  let r
  for (let ini = 0; ini < buffer.length; ini += PARTE) {
    const fim = Math.min(ini + PARTE, buffer.length)
    r = await axios.put(sessao.uploadUrl, buffer.subarray(ini, fim), { // a URL da sessão já é autorizada (sem token)
      headers: { 'Content-Length': fim - ini, 'Content-Range': `bytes ${ini}-${fim - 1}/${buffer.length}` }, maxBodyLength: Infinity,
    })
  }
  return r.data
}

// Só usuário ATIVO e logado (10/12/2026): o authMiddleware já exige a sessão válida do login (sair do portal derruba a
// sessão); aqui, a cada pedido, o cadastro é lido de novo, sem a memória de 30 s do perfil — usuário inativado, trocado de
// grupo ou grupo sem o menu é barrado na hora. Nada desta tela roda sozinho: toda ação nasce de um clique na tela aberta.
router.use(async (req, res, next) => {
  try {
    const sb = getSupabaseAdmin()
    const { data: u } = await sb.from("usuarios").select("id, grupo_id, ativo").ilike("email", req.user.email).limit(1).maybeSingle()
    if (!u || u.ativo === false) return res.status(403).json({ error: "Usuário inativo ou sem cadastro no portal." })
    if (u.grupo_id !== req.perfil.grupo_id) return res.status(403).json({ error: "Seu grupo de acesso mudou. Recarregue a página." })
    if (!req.perfil.is_admin) {
      const { data: m } = await sb.from("permissoes_grupo").select("menu_path").eq("grupo_id", u.grupo_id).eq("menu_path", MENU).limit(1)
      if (!m?.length) return res.status(403).json({ error: "Seu grupo de acesso não tem mais o menu Pasta SharePoint." })
    }
    next()
  } catch (e) { next(e) }
})

// ── Uso ─────────────────────────────────────────────────────────────────────
// GET /pastas → pastas cadastradas que o usuário vê + o que ele pode fazer
router.get('/pastas', wrap(async (req) => {
  const lista = ok(await getSupabaseAdmin().from('sp_pastas_liberadas').select('id, nome, caminho, grupos_ids, ativo').order('nome'))
  // Administrador vê todas (inclusive inativas) e a biblioteca inteira; os demais, só as ativas liberadas ao grupo
  const visiveis = req.perfil.is_admin
    ? [{ id: RAIZ, nome: NOME_RAIZ }, ...lista.map(p => ({ ...p, nome: p.ativo ? p.nome : `${p.nome} (inativa)` }))]
    : lista.filter(p => p.ativo && (!p.grupos_ids?.length || p.grupos_ids.includes(req.perfil.grupo_id)))
  const [navegar, baixar, inserir, substituir, editar, excluir, configurar] = await Promise.all(['navegar', 'baixar', 'inserir', 'substituir', 'editar', 'excluir', 'configurar_pastas'].map(a => temAcao(req, a)))
  return { pastas: visiveis.map(({ id, nome }) => ({ id, nome })), pode: { navegar, baixar, inserir, substituir, editar, excluir, configurar } }
}))

// GET /listar?pasta_id=&sub=
router.get('/listar', wrap(async (req) => {
  const { caminho } = await pastaDoUsuario(req, req.query.pasta_id, req.query.sub)
  const itens = await listarFilhos(caminho)
  return { itens: (await temAcao(req, 'navegar')) ? itens : itens.filter(i => !i.pasta) } // sem Abrir Subpastas, elas nem aparecem
}))

// GET /baixar?pasta_id=&sub=&nome=
router.get('/baixar', wrap(async (req, res) => {
  await exigir(req, 'baixar', 'baixar arquivos')
  const { caminho } = await pastaDoUsuario(req, req.query.pasta_id, req.query.sub)
  const nome = limparNome(req.query.nome)
  const conteudo = await graphRequest('get', `${enderecar(caminho + '/' + nome)}:/content`, { responseType: 'arraybuffer' })
  res.setHeader('Content-Type', 'application/octet-stream')
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(nome)}`)
  res.send(Buffer.from(conteudo))
}))

// POST /enviar { pasta_id, sub, nome, conteudo (base64), substituir }
router.post('/enviar', wrap(async (req) => {
  const { pasta_id, sub, conteudo, substituir } = req.body || {}
  const { pasta, caminho } = await pastaDoUsuario(req, pasta_id, sub)
  const nome = limparNome(req.body?.nome)
  if (typeof conteudo !== 'string' || !conteudo) throw new Recusa(400, 'Arquivo vazio.')
  const buffer = Buffer.from(conteudo, 'base64')
  if (!buffer.length) throw new Recusa(400, 'Arquivo vazio.')
  if (buffer.length > LIMITE) throw new Recusa(400, 'O arquivo passa de 14 MB. Para arquivos maiores, use o SharePoint.')
  const existente = await itemExiste(caminho + '/' + nome)
  if (existente?.folder) throw new Recusa(409, `Já existe uma pasta chamada "${nome}".`)
  if (substituir) {
    await exigir(req, 'substituir', 'substituir arquivos')
    if (!existente) throw new Recusa(404, `O arquivo "${nome}" não existe mais na pasta.`)
  } else {
    await exigir(req, 'inserir', 'inserir arquivos')
    if (existente) throw new Recusa(409, `Já existe um arquivo chamado "${nome}" nesta pasta. Use Substituir nele, ou renomeie o arquivo antes de enviar.`)
  }
  await gravar(caminho + '/' + nome, buffer, substituir ? 'replace' : 'fail')
  await registrar(req, { acao: substituir ? 'substituir' : 'inserir', pasta, caminho, arquivo: nome, tamanho: buffer.length })
  return { ok: true }
}))

// POST /renomear { pasta_id, sub, nome, novo }
router.post('/renomear', wrap(async (req) => {
  await exigir(req, 'editar', 'renomear arquivos')
  const { pasta, caminho } = await pastaDoUsuario(req, req.body?.pasta_id, req.body?.sub)
  const nome = limparNome(req.body?.nome), novo = limparNome(req.body?.novo)
  if (nome === novo) return { ok: true }
  const item = await itemExiste(caminho + '/' + nome)
  if (!item || item.folder) throw new Recusa(404, `O arquivo "${nome}" não existe mais na pasta.`)
  if (nome.toLowerCase() !== novo.toLowerCase() && await itemExiste(caminho + '/' + novo)) throw new Recusa(409, `Já existe um arquivo chamado "${novo}" nesta pasta.`)
  await graphRequest('patch', `${drive()}/items/${item.id}`, { data: { name: novo } })
  await registrar(req, { acao: 'renomear', pasta, caminho, arquivo: novo, anterior: nome })
  return { ok: true }
}))

// POST /excluir { pasta_id, sub, nome } → vai para a lixeira do SharePoint
router.post('/excluir', wrap(async (req) => {
  await exigir(req, 'excluir', 'excluir arquivos')
  const { pasta, caminho } = await pastaDoUsuario(req, req.body?.pasta_id, req.body?.sub)
  const nome = limparNome(req.body?.nome)
  const item = await itemExiste(caminho + '/' + nome)
  if (!item) throw new Recusa(404, `O arquivo "${nome}" não existe mais na pasta.`)
  if (item.folder) throw new Recusa(400, 'Pastas não são excluídas por aqui.')
  await graphRequest('delete', `${drive()}/items/${item.id}`)
  await registrar(req, { acao: 'excluir', pasta, caminho, arquivo: nome })
  return { ok: true }
}))

// GET /historico?pasta_id= → últimos 300 registros (das pastas que o usuário vê)
router.get('/historico', wrap(async (req) => {
  let q = getSupabaseAdmin().from('sp_arquivos_log').select('em, usuario, acao, pasta_id, caminho, arquivo, anterior, tamanho').order('em', { ascending: false }).limit(300)
  if (req.query.pasta_id) { await pastaDoUsuario(req, req.query.pasta_id, ''); q = req.query.pasta_id === RAIZ ? q.is('pasta_id', null) : q.eq('pasta_id', req.query.pasta_id) }
  const linhas = ok(await q)
  if (req.perfil.is_admin || req.query.pasta_id) return { linhas }
  const lista = ok(await getSupabaseAdmin().from('sp_pastas_liberadas').select('id, grupos_ids'))
  const vê = new Set(lista.filter(p => !p.grupos_ids?.length || p.grupos_ids.includes(req.perfil.grupo_id)).map(p => p.id))
  return { linhas: linhas.filter(l => vê.has(l.pasta_id)) }
}))

// ── Configuração (ação configurar_pastas) ──────────────────────────────────
router.use('/config', async (req, res, next) => {
  try {
    if (!(await temAcao(req, 'configurar_pastas'))) return res.status(403).json({ error: 'Seu grupo de acesso não tem permissão para configurar as pastas.' })
    next()
  } catch (e) { next(e) }
})

// GET /config → pastas cadastradas (todas) + grupos de acesso
router.get('/config', wrap(async () => {
  const sb = getSupabaseAdmin()
  const [pastas, grupos] = await Promise.all([
    sb.from('sp_pastas_liberadas').select('*').order('nome').then(ok),
    sb.from('grupos_acesso').select('id, nome_grupo, is_admin').order('nome_grupo').then(ok),
  ])
  return { pastas, grupos: grupos.filter(g => !g.is_admin).map(g => ({ id: g.id, nome: g.nome_grupo })) }
}))

// GET /config/navegar?caminho= → subpastas da biblioteca, para escolher a pasta
router.get('/config/navegar', wrap(async (req) => ({ itens: await listarFilhos(limparCaminho(req.query.caminho), true) })))

// POST /config/pastas { id?, nome, caminho, grupos_ids, ativo }
router.post('/config/pastas', wrap(async (req) => {
  const { id, nome, grupos_ids, ativo } = req.body || {}
  const caminho = limparCaminho(req.body?.caminho)
  if (!caminho) throw new Recusa(400, 'Escolha a pasta do SharePoint.')
  if (!String(nome || '').trim()) throw new Recusa(400, 'Informe o nome da pasta.')
  if (!Array.isArray(grupos_ids) || grupos_ids.some(g => !UUID.test(g))) throw new Recusa(400, 'Grupos inválidos.')
  const pasta = await itemExiste(caminho)
  if (!pasta?.folder) throw new Recusa(404, 'Pasta não encontrada no SharePoint.')
  const reg = { nome: String(nome).trim(), caminho, grupos_ids, ativo: ativo !== false }
  const sb = getSupabaseAdmin()
  const r = id
    ? await sb.from('sp_pastas_liberadas').update(reg).eq('id', id).select().single()
    : await sb.from('sp_pastas_liberadas').insert({ ...reg, criado_por: autor(req) }).select().single()
  if (r.error?.code === '23505') throw new Recusa(409, 'Esta pasta já está cadastrada.')
  return ok(r)
}))

// DELETE /config/pastas/:id → tira a pasta da tela (os arquivos continuam no SharePoint)
router.delete('/config/pastas/:id', wrap(async (req) => {
  if (!UUID.test(req.params.id)) throw new Recusa(400, 'Pasta inválida.')
  ok(await getSupabaseAdmin().from('sp_pastas_liberadas').delete().eq('id', req.params.id))
  return { ok: true }
}))

export default router
