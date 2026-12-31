import * as XLSX from 'xlsx'
import axios from 'axios'
import { graphGet } from './graphClient.js'

// BI › Pós-Vendas › Pesquisa NPS DAF (30/12/2026). Exportação "Acompanhamento das Entrevistas AAAA.MM.xls" do site da
// pesquisa da DAF, um arquivo por mês. Só as respostas saem daqui: nome do cliente, placa, chassi, consultor e
// comentários ficam no arquivo (a tela não usa).
const PASTA = '/Banco de Dados - DAF - Pós-Vendas/NPS DAF - Pesquisa de Satisfação'
const PREFIXO = 'acompanhamento das entrevistas'
const PREFIXO_PREVIA = 'previa de indice' // subpasta "Relatórios online • Prévia de Índice": Cota do Grupo
const PREFIXO_CAMPO = 'acompanhamento de campo' // subpasta "Relatórios de cadastros • Acompanhamento de Campo": quadro Controles
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

const CACHE_TTL_MS = 5 * 60 * 1000
let _cache = null
let _cacheTs = 0
let _emAndamento = null
const _porArquivo = new Map() // id → { lastModified, lido }: só baixa de novo o arquivo que mudou

export function clearNpsDafCache() { _cache = null; _cacheTs = 0 }

const txt = (v) => (v === null || v === undefined ? '' : String(v).trim())
const simples = (v) => txt(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ')
const nota = (v) => {
  const t = txt(v).replace(',', '.')
  const n = Number(t)
  return t !== '' && Number.isFinite(n) && n >= 0 && n <= 10 ? n : null
}
const simNao = (v) => { const s = simples(v); return !s ? null : s === 'sim' ? 'sim' : s === 'nao' ? 'nao' : 'nao_sabe' }

// Nome igual ao do cadastro de Empresas ("Caiobá Trucks - Dourados"), para o filtro de empresas liberadas.
const nomeEmpresa = (loja) => loja.replace(/^DAF\s+/i, '').replace(/^(Caiob[áa] Trucks)\s+(?!-)/i, '$1 - ')

// Coluna → trecho do cabeçalho (duas linhas: a de cima e, nas colunas agrupadas, a de baixo).
const COLUNAS = {
  id: /^entrevista$/, redFlag: /^red flag/, loja: /^razao social/, q2: /^q\.?2\b/, q1: /^q\.?1\b/, q14: /^q\.?14\b/,
  q102: /^q\.?10\.2\b/, q103: /^q\.?10\.3\b/, q104: /^q\.?10\.4\b/,
}

// Mês do título ("Grupo - 82-Caiobá - DEZEMBRO/2026 - Pós-Vendas") ou, sem ele, o AAAA.MM do nome do arquivo.
function mesDoArquivo(titulo, nome) {
  const mt = simples(titulo).match(/([a-z]+)\/(20\d{2})/)
  const mn = nome.match(/(20\d{2})[.\-_ ](\d{2})/)
  const iMes = mt ? MESES.indexOf(mt[1]) : -1
  return iMes >= 0 ? `${mt[2]}-${String(iMes + 1).padStart(2, '0')}` : mn ? `${mn[1]}-${mn[2]}` : null
}

// "Prévia de Índice - AAAA.MM.xls": Cota e Realizadas do grupo em dois blocos — o mês do arquivo e o mês anterior.
export function lerPrevia(buffer, nome) {
  const wb = XLSX.read(buffer, { type: 'buffer' })
  const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' })
  const cab = linhas.find(l => l.some(c => simples(c) === 'cota'))
  if (!cab) throw new Error('coluna "Cota" não encontrada.')
  const titulo = linhas.flat().map(txt).find(t => /^grupo\b.*\/20\d{2}/i.test(t)) || ''
  const mes = mesDoArquivo(titulo, nome)
  if (!mes) throw new Error('mês não identificado.')
  const numeroGrupo = (titulo.match(/Grupo\s*-\s*(\d+)\s*-/i) || [])[1]
  const doGrupo = linhas.find(l => l.some(c => numeroGrupo && new RegExp(`^${numeroGrupo}\\s*-`).test(txt(c))))
  if (!doGrupo) throw new Error('linha do grupo não encontrada.')
  const [a, m] = mes.split('-').map(Number)
  const anterior = m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
  const num = (v) => (txt(v) === '' || !Number.isFinite(Number(v)) ? null : Number(v))
  const cotas = cab.map((c, i) => (simples(c) === 'cota' ? i : -1)).filter(i => i >= 0)
  return cotas.slice(0, 2).map((i, k) => ({
    mes: k === 0 ? mes : anterior, doProprioMes: k === 0, cota: num(doGrupo[i]),
    realizadas: simples(cab[i + 1]) === 'realizadas' ? num(doGrupo[i + 1]) : null,
  })).filter(x => x.cota !== null)
}

// "Acompanhamento de Campo - AAAA.MM.xls": uma linha por concessionária ("60515 - DAF Caiobá Trucks Campo Grande").
// A linha "Nacional" fica fora: mistura totais do Grupo com convites do país inteiro.
const COLUNAS_CAMPO = {
  loja: /^nome da concessionaria/, recebidos: /^volume total recebido/, validos: /^registros disponiveis/,
  cota: /^cota$/, entregues: /^total de convites enviados/,
}
export function lerCampo(buffer, nome) {
  const wb = XLSX.read(buffer, { type: 'buffer' })
  const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' })
  const iCab = linhas.findIndex(l => l.some(c => COLUNAS_CAMPO.loja.test(simples(c))))
  if (iCab < 0) throw new Error('cabeçalho "Nome da Concessionária" não encontrado.')
  const col = {}
  for (const [k, re] of Object.entries(COLUNAS_CAMPO)) {
    col[k] = linhas[iCab].findIndex(c => re.test(simples(c)))
    if (col[k] < 0) throw new Error(`coluna ${k} não encontrada (o layout do relatório da DAF mudou?).`)
  }
  const mes = mesDoArquivo(linhas.slice(0, iCab).flat().map(txt).find(t => /\/20\d{2}/.test(t)) || '', nome)
  if (!mes) throw new Error('mês não identificado.')
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)
  return linhas.slice(iCab + 1).filter(l => /^\d+\s*-\s*\S/.test(txt(l[col.loja]))).map(l => {
    const loja = txt(l[col.loja]).replace(/^\d+\s*-\s*/, '')
    return { mes, loja, empresa_nome: nomeEmpresa(loja), recebidos: num(l[col.recebidos]), validos: num(l[col.validos]), entregues: num(l[col.entregues]), cota: num(l[col.cota]) }
  })
}

export function lerArquivoNps(buffer, nome) {
  const wb = XLSX.read(buffer, { type: 'buffer' })
  const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' })
  const iCab = linhas.findIndex(l => simples(l[0]) === 'entrevista')
  if (iCab < 0) throw new Error(`${nome}: cabeçalho "Entrevista" não encontrado.`)
  const cima = linhas[iCab], baixo = linhas[iCab + 1] || []
  const col = {}
  for (const [k, re] of Object.entries(COLUNAS)) {
    // "Entrevista" também é uma data na linha de baixo: a de cima tem prioridade.
    let i = cima.findIndex(c => re.test(simples(c)))
    if (i < 0) i = baixo.findIndex(c => re.test(simples(c)))
    if (i < 0) throw new Error(`${nome}: coluna ${k} não encontrada (o layout do relatório da DAF mudou?).`)
    col[k] = i
  }
  const titulo = linhas.slice(0, iCab).map(l => txt(l[0])).find(t => /\/20\d{2}/.test(t)) || ''
  const mes = mesDoArquivo(titulo, nome)
  if (!mes) throw new Error(`${nome}: mês da pesquisa não identificado.`)
  const grupo = (titulo.match(/Grupo\s*-\s*(\d+\s*-\s*[^-]+?)\s*-/i) || [])[1] || ''

  const entrevistas = linhas.slice(iCab + 2).filter(l => txt(l[col.id])).map(l => {
    const loja = txt(l[col.loja])
    return {
      id: txt(l[col.id]), mes, loja,
      empresa_nome: nomeEmpresa(loja),
      q1: nota(l[col.q1]), q2: nota(l[col.q2]), q14: nota(l[col.q14]),
      q102: simNao(l[col.q102]), q103: simNao(l[col.q103]), q104: simNao(l[col.q104]),
      redFlag: txt(l[col.redFlag]) || null,
    }
  })
  return { mes, grupo, entrevistas }
}

export function getNpsDaf() {
  if (_cache !== null && (Date.now() - _cacheTs) < CACHE_TTL_MS) return Promise.resolve(_cache)
  if (!_emAndamento) _emAndamento = carregar().finally(() => { _emAndamento = null })
  return _emAndamento
}

async function listar(url) {
  const itens = []
  while (url) {
    const r = await graphGet(url)
    itens.push(...(r.value || []))
    url = r['@odata.nextLink'] ? r['@odata.nextLink'].replace('https://graph.microsoft.com/v1.0', '') : null
  }
  return itens
}

async function carregar() {
  const driveId = process.env.SHAREPOINT_DRIVE_ID
  if (!driveId) throw new Error('SHAREPOINT_DRIVE_ID não configurado no ambiente')
  const itens = await listar(`/drives/${driveId}/root:${encodeURI(PASTA)}:/children?$top=200`)
  const subpastas = await Promise.all(itens.filter(i => i.folder).map(i => listar(`/drives/${driveId}/items/${i.id}/children?$top=200`)))
  // Pelo nome do arquivo, na pasta principal ou em qualquer subpasta: mudar de subpasta não quebra a tela.
  const comPrefixo = (prefixo) => [...itens, ...subpastas.flat()].filter(i => i.file && /\.xlsx?$/i.test(i.name) && simples(i.name).startsWith(prefixo))
    .sort((a, b) => a.lastModifiedDateTime.localeCompare(b.lastModifiedDateTime))
  const previas = comPrefixo(PREFIXO_PREVIA), campos = comPrefixo(PREFIXO_CAMPO), arquivos = comPrefixo(PREFIXO)
  const avisos = []
  const tarefas = [...arquivos.map(i => [i, lerArquivoNps]), ...previas.map(i => [i, lerPrevia]), ...campos.map(i => [i, lerCampo])]
  await Promise.all(tarefas.map(async ([item, ler]) => {
    if (_porArquivo.get(item.id)?.lastModified === item.lastModifiedDateTime) return
    try {
      const resp = await axios.get(item['@microsoft.graph.downloadUrl'], { responseType: 'arraybuffer', timeout: 60_000 })
      _porArquivo.set(item.id, { lastModified: item.lastModifiedDateTime, lido: ler(Buffer.from(resp.data), item.name) })
    } catch (e) {
      _porArquivo.delete(item.id)
      avisos.push(`Arquivo não lido — ${item.name}: ${e.message}`)
    }
  }))

  // Dois arquivos do mesmo mês: vale só o mais recente (não soma).
  const porMes = new Map()
  let lastModified = null
  for (const item of arquivos) {
    const lido = _porArquivo.get(item.id)?.lido
    if (!lido) continue
    if (porMes.has(lido.mes)) avisos.push(`Dois arquivos de ${lido.mes.split('-').reverse().join('/')}: usado o mais recente (${item.name}).`)
    porMes.set(lido.mes, { ...lido, arquivo: item.name })
    lastModified = item.lastModifiedDateTime
  }
  const meses = [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes))
  // Cota por mês: vale a do arquivo do próprio mês (o mais recente); a do bloco "mês anterior" só completa quem não
  // tem arquivo, e só se as Realizadas forem as mesmas do Acompanhamento (o bloco não traz o nome do mês).
  const cotas = {}
  const blocos = previas.flatMap(i => _porArquivo.get(i.id)?.lido || [])
  for (const b of blocos.filter(x => !x.doProprioMes)) if (porMes.get(b.mes)?.entrevistas.length === b.realizadas) cotas[b.mes] = b.cota
  for (const b of blocos.filter(x => x.doProprioMes)) cotas[b.mes] = b.cota
  const campoPorMes = new Map() // dois arquivos do mesmo mês: vale o mais recente
  for (const i of campos) { const l = _porArquivo.get(i.id)?.lido; if (l?.length) campoPorMes.set(l[0].mes, l) }
  for (const i of [...previas, ...campos]) if (!lastModified || i.lastModifiedDateTime > lastModified) lastModified = i.lastModifiedDateTime
  const resultado = {
    campo: [...campoPorMes.values()].flat(),
    grupo: meses.at(-1)?.grupo || '',
    meses: meses.map(m => ({ mes: m.mes, arquivo: m.arquivo, cota: cotas[m.mes] ?? null })),
    entrevistas: meses.flatMap(m => m.entrevistas),
    avisos, lastModified, lidoEm: new Date().toISOString(),
  }
  // Com arquivo que falhou, não guarda: a próxima abertura tenta de novo.
  if (!avisos.some(a => a.startsWith('Arquivo não lido'))) { _cache = resultado; _cacheTs = Date.now() }
  return resultado
}
