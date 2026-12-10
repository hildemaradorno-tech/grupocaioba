// Governança › Pasta SharePoint (10/12/2026) — montado em /api/sharepoint-arquivos com
// requireMenu('governanca/arquivos-sharepoint'). O usuário envia, substitui, renomeia e exclui arquivos em pastas
// do SharePoint sem entrar no SharePoint. Quem pode cada coisa = ações do menu no Grupo de Acessos:
//   navegar (subpastas) · baixar · inserir · substituir · editar (renomear) · excluir · criar_pasta · excluir_pasta (só vazia)
//   · mover (arquivos e pastas, só dentro da pasta liberada) · configurar_pastas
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
const RAIZ = 'raiz', NOME_RAIZ = 'Todas as pastas'
const NOME_INVALIDO = /["*:<>?/\\|]/

class Recusa extends Error { constructor(status, msg) { super(msg); this.status = status } }
const msgGraph = (e) => e.response?.data?.error?.message || e.message
const wrap = (fn) => async (req, res) => {
  try {
    if (!isConfigured() || !process.env.SHAREPOINT_DRIVE_ID) throw new Recusa(503, 'O acesso ao SharePoint não está configurado no backend.')
    const r = await fn(req, res)
    if (r !== undefined) res.json(r)
  } catch (e) {
    // Só Recusa traz mensagem pronta para o usuário (o erro do axios também tem .status desde a v1.7 — 10/12/2026)
    if (e instanceof Recusa) return res.status(e.status).json({ error: e.message })
    const st = e.response?.status === 404 ? 404 : 500
    console.error('[sharepoint-arquivos]', req.method, req.path, JSON.stringify(req.method === 'GET' ? req.query : { ...req.body, conteudo: undefined }), '→', msgGraph(e))
    res.status(st).json({ error: st === 404 ? 'Arquivo ou pasta não encontrado no SharePoint (pode ter sido movido, renomeado ou excluído). Clique em Atualizar.' : msgGraph(e) })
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
  if (req.spAcoes) return req.spAcoes.has(acao) // já lidas (frescas) no início deste pedido
  const d = ok(await getSupabaseAdmin().from('permissoes_grupo_acoes').select('acao')
    .eq('grupo_id', req.perfil.grupo_id).eq('menu_path', MENU).eq('acao', acao).limit(1))
  return d.length > 0
}
async function exigir(req, acao, texto) {
  if (!(await temAcao(req, acao))) throw new Recusa(403, `Seu grupo de acesso não tem permissão para ${texto}.`)
}

// Pasta cadastrada que o usuário pode ver + subpasta pedida (sempre dentro dela)
// semNavegar: escolha do destino ao Mover (a ação mover já basta para ver as subpastas, só os nomes das pastas)
async function pastaDoUsuario(req, pastaId, sub, { semNavegar = false } = {}) {
  if (limparCaminho(sub) && !semNavegar) await exigir(req, 'navegar', 'abrir subpastas')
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
// Histórico garantido (10/12/2026): grava o registro ANTES de mexer no SharePoint ('iniciado').
// Se não conseguir gravar, nada é feito. Depois fecha como 'concluido' ou 'falhou' (com o erro).
// A tabela não deixa apagar nem alterar o registro (trigger sp_arquivos_log_protege).
async function fecharRegistro(id, status, erro = null) {
  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    const { error } = await getSupabaseAdmin().from('sp_arquivos_log')
      .update({ status, erro, concluido_em: new Date().toISOString() }).eq('id', id).eq('status', 'iniciado')
    if (!error) return
    console.error(`[sharepoint-arquivos] fechar registro ${id} (tentativa ${tentativa}):`, error.message)
    await new Promise(r => setTimeout(r, 500 * tentativa))
  }
}
function textoErro(e) {
  const t = e instanceof Recusa ? e.message : (e?.response?.data?.error?.message || e?.message || String(e))
  return String(t).slice(0, 500)
}
async function comRegistro(req, { acao, pasta, caminho, arquivo, anterior = null, tamanho = null }, fn) {
  const { data, error } = await getSupabaseAdmin().from('sp_arquivos_log')
    .insert({ usuario: autor(req), acao, pasta_id: pasta?.id ?? null, caminho, arquivo, anterior, tamanho, status: 'iniciado' })
    .select('id').single()
  if (error || !data) {
    console.error('[sharepoint-arquivos] registro:', error?.message)
    throw new Recusa(503, 'Não foi possível gravar o histórico, por isso nada foi feito. Tente de novo em instantes.')
  }
  try {
    const r = await fn()
    await fecharRegistro(data.id, 'concluido')
    return r
  } catch (e) {
    await fecharRegistro(data.id, 'falhou', textoErro(e))
    throw e
  }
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
    _email: i.lastModifiedBy?.user?.email || null,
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
    // Desempenho (10/12/2026): cadastro, menu e ações do grupo lidos de uma vez (em paralelo), sempre frescos;
    // as ações ficam em req.spAcoes para o resto do pedido (antes cada ação era uma consulta a mais, uma após a outra)
    const sb = getSupabaseAdmin()
    const grupo = req.perfil.grupo_id
    const [ru, rm, ra] = await Promise.all([
      sb.from('usuarios').select('id, grupo_id, ativo').ilike('email', req.user.email).limit(1).maybeSingle(),
      req.perfil.is_admin ? null : sb.from('permissoes_grupo').select('menu_path').eq('grupo_id', grupo).eq('menu_path', MENU).limit(1),
      req.perfil.is_admin ? null : sb.from('permissoes_grupo_acoes').select('acao').eq('grupo_id', grupo).eq('menu_path', MENU),
    ])
    const u = ok(ru)
    if (!u || u.ativo === false) return res.status(403).json({ error: 'Usuário inativo ou sem cadastro no portal.' })
    if (u.grupo_id !== grupo) return res.status(403).json({ error: 'Seu grupo de acesso mudou. Recarregue a página.' })
    if (!req.perfil.is_admin) {
      if (!ok(rm)?.length) return res.status(403).json({ error: 'Seu grupo de acesso não tem mais o menu Pasta SharePoint.' })
      req.spAcoes = new Set(ok(ra).map(a => a.acao))
    }
    next()
  } catch (e) { next(e) }
})

// ── Uso ─────────────────────────────────────────────────────────────────────
// GET /pastas → pastas cadastradas que o usuário vê + o que ele pode fazer
router.get('/pastas', wrap(async (req) => {
  const lista = ok(await getSupabaseAdmin().from('sp_pastas_liberadas').select('id, nome, caminho, grupos_ids, ativo').order('caminho'))
  // Administrador vê todas (inclusive inativas) e a biblioteca inteira; os demais, só as ativas liberadas ao grupo
  const visiveis = req.perfil.is_admin
    ? [{ id: RAIZ, nome: NOME_RAIZ }, ...lista.map(p => ({ ...p, nome: p.ativo ? p.caminho : `${p.caminho} (inativa)` }))]
    : lista.filter(p => p.ativo && (!p.grupos_ids?.length || p.grupos_ids.includes(req.perfil.grupo_id))).map(p => ({ ...p, nome: p.caminho }))
  const acoes = ['navegar', 'baixar', 'inserir', 'substituir', 'editar', 'excluir', 'criar_pasta', 'excluir_pasta', 'mover', 'configurar_pastas']
  const tem = await Promise.all(acoes.map(a => temAcao(req, a)))
  const pode = Object.fromEntries(acoes.map((a, i) => [a === 'configurar_pastas' ? 'configurar' : a, tem[i]]))
  // Administrador: grupos com pastas liberadas, para o seletor "ver o que o grupo vê" (10/12/2026)
  let grupos = []
  if (req.perfil.is_admin) {
    const gs = ok(await getSupabaseAdmin().from('grupos_acesso').select('id, nome_grupo, is_admin').order('nome_grupo'))
    const ativas = lista.filter(p => p.ativo)
    grupos = gs.filter(g => !g.is_admin).map(g => ({ id: g.id, nome: g.nome_grupo,
      pastas: ativas.filter(p => !p.grupos_ids?.length || p.grupos_ids.includes(g.id)).map(p => p.id) })).filter(g => g.pastas.length)
  }
  return { pastas: visiveis.map(({ id, nome }) => ({ id, nome })), pode, grupos }
}))

// GET /listar?pasta_id=&sub=
router.get('/listar', wrap(async (req) => {
  const { caminho } = await pastaDoUsuario(req, req.query.pasta_id, req.query.sub)
  const itens = await listarFilhos(caminho)
  await autoresDoPortal(caminho, itens)
  return { itens: (await temAcao(req, 'navegar')) ? itens : itens.filter(i => !i.pasta) } // sem Abrir Subpastas, elas nem aparecem
}))

// "Alterado por" (10/12/2026): o que o portal grava no SharePoint aparece lá como "SharePoint App".
// Para esses itens, mostra o usuário do portal tirado do histórico — só se o registro for da mesma hora
// da alteração (até 10 min), para não atribuir a alguém uma mudança feita por outra rotina do backend.
const APP_SHAREPOINT = 'SharePoint App'
async function autoresDoPortal(caminho, itens) {
  // Quem modificou direto no SharePoint e é usuário do sistema: nome cadastrado no sistema
  try {
    const comEmail = itens.filter(i => i._email)
    if (comEmail.length) {
      const nome = await nomesUsuarios()
      for (const i of comEmail) i.alterado_por = nome.get(String(i._email).trim().toLowerCase()) || i.alterado_por
    }
  } catch (e) { console.error('[sharepoint-arquivos] nomes:', e.message) }
  for (const i of itens) delete i._email
  const doApp = itens.filter(i => i.alterado_por === APP_SHAREPOINT)
  if (!doApp.length) return
  try {
    const sb = getSupabaseAdmin()
    const logs = ok(await sb.from('sp_arquivos_log').select('em, usuario, arquivo')
      .in('caminho', [caminho, caminho || '/']).in('arquivo', doApp.map(i => i.nome))
      .in('acao', ['inserir', 'substituir', 'renomear', 'criar_pasta', 'mover']).neq('status', 'falhou')
      .order('em', { ascending: false }).limit(1000))
    const DEZ_MIN = 10 * 60 * 1000
    const achados = new Map()
    for (const i of doApp) {
      const t = new Date(i.alterado_em).getTime()
      let melhor = null
      for (const l of logs) {
        if (l.arquivo !== i.nome) continue
        const d = Math.abs(new Date(l.em).getTime() - t)
        if (d <= DEZ_MIN && (!melhor || d < melhor.d)) melhor = { d, usuario: l.usuario }
      }
      if (melhor) achados.set(i, String(melhor.usuario).split(' (visualizando como ')[0].trim().toLowerCase())
    }
    if (!achados.size) return
    const nome = await nomesUsuarios()
    for (const [i, email] of achados) i.alterado_por = nome.get(email) || email
  } catch (e) {
    console.error('[sharepoint-arquivos] autores do portal:', e.message) // a lista continua aparecendo com "SharePoint App"
  }
}

// Nome do usuário no sistema no lugar do e-mail (10/12/2026) — e-mail (minúsculo) → nome; cache de 1 min
let cacheNomes = { em: 0, mapa: null }
async function nomesUsuarios() {
  if (cacheNomes.mapa && Date.now() - cacheNomes.em < 60_000) return cacheNomes.mapa
  const us = ok(await getSupabaseAdmin().from('usuarios').select('email, nome, nome_completo'))
  const mapa = new Map(us.filter(u => u.email).map(u => [String(u.email).trim().toLowerCase(), (u.nome || u.nome_completo || '').trim() || u.email]))
  cacheNomes = { em: Date.now(), mapa }
  return mapa
}
// "a@x (visualizando como b@x)" → "Nome A (visualizando como Nome B)"
function nomeDoAutor(usuario, mapa) {
  const nome = (e) => mapa.get(String(e).trim().toLowerCase()) || e
  const m = String(usuario || '').match(/^(.*?) \(visualizando como (.*)\)$/)
  return m ? `${nome(m[1])} (visualizando como ${nome(m[2])})` : nome(usuario)
}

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
  await comRegistro(req, { acao: substituir ? 'substituir' : 'inserir', pasta, caminho, arquivo: nome, tamanho: buffer.length },
    () => gravar(caminho + '/' + nome, buffer, substituir ? 'replace' : 'fail'))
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
  await comRegistro(req, { acao: 'renomear', pasta, caminho, arquivo: novo, anterior: nome },
    () => graphRequest('patch', `${drive()}/items/${item.id}`, { data: { name: novo } }))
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
  await comRegistro(req, { acao: 'excluir', pasta, caminho, arquivo: nome },
    () => graphRequest('delete', `${drive()}/items/${item.id}`))
  return { ok: true }
}))

// POST /criar-pasta { pasta_id, sub, nome }
router.post('/criar-pasta', wrap(async (req) => {
  await exigir(req, 'criar_pasta', 'criar pastas')
  const { pasta, caminho } = await pastaDoUsuario(req, req.body?.pasta_id, req.body?.sub)
  const nome = limparNome(req.body?.nome)
  if (await itemExiste(caminho + '/' + nome)) throw new Recusa(409, `Já existe um arquivo ou pasta chamado "${nome}" aqui.`)
  const base = caminho ? `${enderecar(caminho)}:/children` : `${drive()}/root/children`
  await comRegistro(req, { acao: 'criar_pasta', pasta, caminho, arquivo: nome },
    () => graphRequest('post', base, { data: { name: nome, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' } }))
  return { ok: true }
}))

// POST /excluir-pasta { pasta_id, sub, nome } → só pasta vazia; vai para a lixeira do SharePoint
router.post('/excluir-pasta', wrap(async (req) => {
  await exigir(req, 'excluir_pasta', 'excluir pastas')
  const { pasta, caminho } = await pastaDoUsuario(req, req.body?.pasta_id, req.body?.sub)
  const nome = limparNome(req.body?.nome)
  const item = await graphRequest('get', `${enderecar(caminho + '/' + nome)}?$select=id,name,folder`).catch(e => { if (e.response?.status === 404) return null; throw e })
  if (!item?.folder) throw new Recusa(404, `A pasta "${nome}" não existe mais.`)
  if (item.folder.childCount > 0) throw new Recusa(409, `A pasta "${nome}" não está vazia (${item.folder.childCount} item(ns)). Esvazie a pasta antes de excluir.`)
  await comRegistro(req, { acao: 'excluir_pasta', pasta, caminho, arquivo: nome },
    () => graphRequest('delete', `${drive()}/items/${item.id}`))
  return { ok: true }
}))

// GET /destinos?pasta_id=&sub= → só as subpastas (escolha do destino ao Mover)
router.get('/destinos', wrap(async (req) => {
  await exigir(req, 'mover', 'mover arquivos e pastas')
  const { caminho } = await pastaDoUsuario(req, req.query.pasta_id, req.query.sub, { semNavegar: true })
  return { itens: (await listarFilhos(caminho, true)).map(i => ({ nome: i.nome })) }
}))

// POST /mover { pasta_id, sub, nome, destino } — destino = subpasta (relativa à pasta liberada; '' = a própria)
router.post('/mover', wrap(async (req) => {
  await exigir(req, 'mover', 'mover arquivos e pastas')
  const { pasta, caminho } = await pastaDoUsuario(req, req.body?.pasta_id, req.body?.sub, { semNavegar: true })
  const { caminho: destino } = await pastaDoUsuario(req, req.body?.pasta_id, req.body?.destino, { semNavegar: true })
  const nome = limparNome(req.body?.nome)
  const origem = caminho + '/' + nome
  if (destino.toLowerCase() === caminho.toLowerCase()) throw new Recusa(400, 'O item já está nesta pasta.')
  if ((destino + '/').toLowerCase().startsWith((origem + '/').toLowerCase())) throw new Recusa(400, 'Uma pasta não pode ser movida para dentro dela mesma.')
  const item = await itemExiste(origem)
  if (!item) throw new Recusa(404, `"${nome}" não existe mais nesta pasta.`)
  const dest = destino ? await itemExiste(destino) : await graphRequest('get', `${drive()}/root?$select=id,folder`)
  if (!dest?.folder) throw new Recusa(404, 'A pasta de destino não existe mais.')
  if (await itemExiste(destino + '/' + nome)) throw new Recusa(409, `Já existe "${nome}" na pasta de destino.`)
  await comRegistro(req, { acao: 'mover', pasta, caminho: destino || '/', arquivo: nome, anterior: caminho || '/' },
    () => graphRequest('patch', `${drive()}/items/${item.id}`, { data: { parentReference: { id: dest.id } } }))
  return { ok: true }
}))

// GET /historico?pasta_id= → últimos 300 registros (das pastas que o usuário vê)
router.get('/historico', wrap(async (req) => {
  let q = getSupabaseAdmin().from('sp_arquivos_log').select('em, usuario, acao, pasta_id, caminho, arquivo, anterior, tamanho, status, erro').order('em', { ascending: false }).limit(2000)
  // Período (10/12/2026): de/até em AAAA-MM-DD, horário de Brasília
  const DIA = /^\d{4}-\d{2}-\d{2}$/
  if (DIA.test(req.query.de || '')) q = q.gte('em', `${req.query.de}T00:00:00-03:00`)
  if (DIA.test(req.query.ate || '')) q = q.lte('em', `${req.query.ate}T23:59:59.999-03:00`)
  if (req.query.pasta_id) { await pastaDoUsuario(req, req.query.pasta_id, ''); q = req.query.pasta_id === RAIZ ? q.is('pasta_id', null) : q.eq('pasta_id', req.query.pasta_id) }
  let linhas = ok(await q)
  if (!req.perfil.is_admin && !req.query.pasta_id) {
    const lista = ok(await getSupabaseAdmin().from('sp_pastas_liberadas').select('id, grupos_ids'))
    const vê = new Set(lista.filter(p => !p.grupos_ids?.length || p.grupos_ids.includes(req.perfil.grupo_id)).map(p => p.id))
    linhas = linhas.filter(l => vê.has(l.pasta_id))
  }
  const mapa = await nomesUsuarios().catch(() => new Map())
  return { linhas: linhas.map(l => ({ ...l, usuario_nome: nomeDoAutor(l.usuario, mapa) })) }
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
    sb.from('sp_pastas_liberadas').select('*').order('caminho').then(ok),
    sb.from('grupos_acesso').select('id, nome_grupo, is_admin').order('nome_grupo').then(ok),
  ])
  return { pastas, grupos: grupos.filter(g => !g.is_admin).map(g => ({ id: g.id, nome: g.nome_grupo })) }
}))

// GET /config/navegar?caminho= → subpastas da biblioteca, para escolher a pasta
router.get('/config/navegar', wrap(async (req) => ({ itens: (await listarFilhos(limparCaminho(req.query.caminho), true)).map(({ _email, ...i }) => i) })))

// POST /config/pastas { id?, nome, caminho, grupos_ids, ativo }
router.post('/config/pastas', wrap(async (req) => {
  const { id, grupos_ids, ativo } = req.body || {}
  const caminho = limparCaminho(req.body?.caminho)
  if (!caminho) throw new Recusa(400, 'Escolha a pasta do SharePoint.')
  if (!Array.isArray(grupos_ids) || grupos_ids.some(g => !UUID.test(g))) throw new Recusa(400, 'Grupos inválidos.')
  const pasta = await itemExiste(caminho)
  if (!pasta?.folder) throw new Recusa(404, 'Pasta não encontrada no SharePoint.')
  const reg = { nome: caminho, caminho, grupos_ids, ativo: ativo !== false } // a pasta aparece pelo caminho (10/12/2026)
  const sb = getSupabaseAdmin()
  if (id && !UUID.test(id)) throw new Recusa(400, 'Pasta inválida.')
  const antes = id ? ok(await sb.from('sp_pastas_liberadas').select('*').eq('id', id).maybeSingle()) : null
  if (id && !antes) throw new Recusa(404, 'Esta pasta não está mais cadastrada.')
  const descr = { acao: id ? 'alterar_pasta' : 'liberar_pasta', pasta: antes, caminho, arquivo: await descreverLiberacao(reg) }
  if (antes) descr.anterior = (antes.caminho !== caminho ? antes.caminho + ' — ' : '') + await descreverLiberacao(antes)
  return comRegistro(req, descr, async () => {
    const r = id
      ? await sb.from('sp_pastas_liberadas').update(reg).eq('id', id).select().single()
      : await sb.from('sp_pastas_liberadas').insert({ ...reg, criado_por: autor(req) }).select().single()
    if (r.error?.code === '23505') throw new Recusa(409, 'Esta pasta já está cadastrada.')
    return ok(r)
  })
}))

// DELETE /config/pastas/:id → tira a pasta da tela (os arquivos continuam no SharePoint)
router.delete('/config/pastas/:id', wrap(async (req) => {
  if (!UUID.test(req.params.id)) throw new Recusa(400, 'Pasta inválida.')
  const sb = getSupabaseAdmin()
  const antes = ok(await sb.from('sp_pastas_liberadas').select('*').eq('id', req.params.id).maybeSingle())
  if (!antes) return { ok: true }
  await comRegistro(req, { acao: 'remover_pasta', pasta: antes, caminho: antes.caminho, arquivo: await descreverLiberacao(antes) },
    async () => { ok(await sb.from('sp_pastas_liberadas').delete().eq('id', req.params.id)) })
  return { ok: true }
}))

// Texto do histórico para a liberação de uma pasta: "Grupos: A, B" (+ " (inativa)")
async function descreverLiberacao({ grupos_ids, ativo }) {
  let txt = 'Todos os grupos com o menu'
  if (grupos_ids?.length) {
    const gs = ok(await getSupabaseAdmin().from('grupos_acesso').select('id, nome_grupo').in('id', grupos_ids))
    const nome = new Map(gs.map(g => [g.id, g.nome_grupo]))
    txt = 'Grupos: ' + grupos_ids.map(g => nome.get(g) || g).join(', ')
  }
  return ativo === false ? txt + ' (inativa)' : txt
}

export default router
