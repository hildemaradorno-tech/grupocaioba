// Lançamento de Entrada de Documentos › acesso à pasta de XMLs da Pégasus no SharePoint (29/12/2026).
// O SharePoint limita rajadas (429) e o limite é do portal inteiro: poucos downloads juntos e espera do Retry-After.
import { graphGet, graphRequest } from '../graphClient.js'

export const PASTA_XML = '/Banco de Dados - Dattos/XML - Arquivos Pégasus'
const PARALELO = 4
const espera = (ms) => new Promise(r => setTimeout(r, ms))
const drive = () => {
  if (!process.env.SHAREPOINT_DRIVE_ID) throw new Error('SHAREPOINT_DRIVE_ID não configurado no ambiente')
  return `/drives/${process.env.SHAREPOINT_DRIVE_ID}`
}

// Repete em 429/503; o erro que sai daqui leva só a mensagem (o do axios carrega o token do Azure)
async function comEspera(fn) {
  for (let i = 0; ; i++) {
    try { return await fn() } catch (e) {
      const s = e.response?.status
      if ((s === 429 || s === 503) && i < 4) { await espera(Math.min(Number(e.response.headers?.['retry-after']) || 5 * (i + 1), 60) * 1000); continue }
      const erro = new Error(s ? `SharePoint respondeu ${s}` : e.message)
      erro.status = s
      throw erro
    }
  }
}

async function filhos(caminho, campos = 'id,name,file,folder') {
  const itens = []
  let url = `${drive()}/root:${encodeURI(caminho)}:/children?$top=999&$select=${campos}`
  while (url) {
    const alvo = url
    const r = await comEspera(() => graphGet(alvo))
    itens.push(...(r.value || []))
    url = r['@odata.nextLink'] ? r['@odata.nextLink'].replace('https://graph.microsoft.com/v1.0', '') : null
  }
  return itens
}

// Todos os XMLs das pastas <empresa>/<ano>, só dos anos pedidos → [{ id, nome, chave, caminho }]
export async function listarXmls(anos) {
  const out = []
  for (const emp of (await filhos(PASTA_XML)).filter(i => i.folder?.childCount)) {
    for (const ano of (await filhos(`${PASTA_XML}/${emp.name}`)).filter(i => i.folder && anos.includes(i.name))) {
      const pasta = `${PASTA_XML}/${emp.name}/${ano.name}`
      for (const f of await filhos(pasta)) {
        if (f.file && /\.xml$/i.test(f.name)) out.push({ id: f.id, nome: f.name, chave: f.name.replace(/\.xml$/i, '').replace(/-proc.*$/i, '').toUpperCase(), caminho: `${pasta}/${f.name}` })
      }
    }
  }
  return out
}

export const baixarPorId = (id) => comEspera(() => graphRequest('get', `${drive()}/items/${id}/content`, { responseType: 'arraybuffer' }))
// A pasta já foi refeita uma vez (os ids mudaram): sem achar pelo id, procura pelo caminho
export async function baixarXml(id, caminho) {
  try { if (id) return await baixarPorId(id) } catch (e) { if (e.status !== 404 || !caminho) throw e }
  return comEspera(() => graphRequest('get', `${drive()}/root:${encodeURI(caminho)}:/content`, { responseType: 'arraybuffer' }))
}

// Executa fn em cada item com poucos ao mesmo tempo; erro de um não para os outros
export async function emLotes(itens, fn, paralelo = PARALELO) {
  const erros = []
  let i = 0
  await Promise.all(Array.from({ length: Math.min(paralelo, itens.length) }, async () => {
    while (i < itens.length) { const x = itens[i++]; try { await fn(x) } catch (e) { erros.push({ item: x, erro: e.message }) } }
  }))
  return erros
}
