/**
 * Lançamento de Entrada de Documentos › notas que já estão no sistema (29/12/2026).
 * Dealer.net: RFS026_RELICMSESTADO <CASA> AAAA.MM.xlsx (SharePoint, Impostos - ICMS), que traz as entradas de peças,
 * consumo, veículos, serviços de terceiros e frete. MicroWork: ainda sem relatório de entradas → "sem fonte".
 * Para ligar a fonte do MicroWork: devolver as notas no mesmo formato em FONTES['MicroWork Cloud'].
 */
import * as XLSX from 'xlsx'
import axios from 'axios'
import { graphGet } from '../graphClient.js'
import { soDoc } from './leitorXml.js'

const PASTA = '/Banco de Dados - Dattos/Impostos - ICMS - Dealer.net'
const NOME = /^RFS026_RELICMSESTADO .+ (\d{4})\.(\d{2})\.xlsx$/i
export const DIAS_VALIDADE = 4 // relatório mais velho que isso não prova que a nota não foi lançada
const MESES = 4

export const numeroLimpo = (v) => String(v ?? '').replace(/\D/g, '').replace(/^0+/, '')
const serieLimpa = (v) => String(v ?? '').trim().replace(/^0+(?=.)/, '')
const isoSerial = (n) => (typeof n === 'number' ? new Date(Math.round((Math.floor(n) - 25569) * 86400000)).toISOString().slice(0, 10) : null)

const porArquivo = new Map() // id → { alterado, notas }: só relê o arquivo que mudou

async function lerArquivo(item) {
  const guardado = porArquivo.get(item.id)
  if (guardado?.alterado === item.lastModifiedDateTime) return guardado.notas
  const resp = await axios.get(item['@microsoft.graph.downloadUrl'], { responseType: 'arraybuffer', timeout: 60_000 })
  const wb = XLSX.read(Buffer.from(resp.data), { type: 'buffer' })
  const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' })
  if (linhas.length && !('NotaFiscal_Numero' in linhas[0] && 'EmpresaPessoa_DocIdentificador' in linhas[0] && 'Pessoa_DocIdentificador' in linhas[0])) {
    throw new Error(`${item.name}: faltam colunas (o layout do RFS026 mudou?)`)
  }
  const notas = new Map() // uma linha por item no arquivo → uma por nota
  for (const l of linhas) {
    if (String(l.NotaFiscal_Movimento).trim() !== 'E') continue
    const id = l.NotaFiscal_Codigo
    if (!notas.has(id)) notas.set(id, {
      lancamento: String(id), empresa: soDoc(l.EmpresaPessoa_DocIdentificador), emitente: soDoc(l.Pessoa_DocIdentificador), emitente_nome: String(l.NotaFiscal_PessoaNom).replace(/^\d+-/, '').trim(),
      numero: numeroLimpo(l.NotaFiscal_Numero), serie: serieLimpa(l.NotaFiscal_Serie), valor: Number(l.NotaFiscal_ValorTotal) || 0,
      movimento: isoSerial(l.NotaFiscal_DataMovimento), natureza: String(l.NaturezaOperacao_Descricao).trim(), cfops: new Set(),
    })
    if (l.NotaFiscalItem_CFOCod) notas.get(id).cfops.add(String(l.NotaFiscalItem_CFOCod))
  }
  const r = [...notas.values()].map(n => ({ ...n, cfops: [...n.cfops] }))
  porArquivo.set(item.id, { alterado: item.lastModifiedDateTime, notas: r })
  return r
}

async function lerDealer(meses = MESES) {
  const driveId = process.env.SHAREPOINT_DRIVE_ID
  if (!driveId) throw new Error('SHAREPOINT_DRIVE_ID não configurado no ambiente')
  const r = await graphGet(`/drives/${driveId}/root:${encodeURI(PASTA)}:/children?$top=999`)
  const itens = (r.value || []).filter(i => i.file && NOME.test(i.name))
  const mesDe = (i) => i.name.match(NOME).slice(1, 3).join('')
  const ultimos = new Set([...new Set(itens.map(mesDe))].sort().slice(-meses))
  const usar = itens.filter(i => ultimos.has(mesDe(i)))
  const notas = []
  const frescor = new Map() // CNPJ da empresa → arquivo mais recente
  for (const i of usar) {
    const n = await lerArquivo(i)
    notas.push(...n)
    for (const e of new Set(n.map(x => x.empresa))) if ((frescor.get(e) || '') < i.lastModifiedDateTime) frescor.set(e, i.lastModifiedDateTime)
  }
  for (const id of porArquivo.keys()) if (!usar.some(i => i.id === id)) porArquivo.delete(id)
  const indice = new Map()
  for (const n of notas) {
    const k = `${n.empresa}|${n.emitente}|${n.numero}`
    if (!indice.has(k)) indice.set(k, [])
    indice.get(k).push(n)
  }
  return { notas, indice, frescor }
}

const FONTES = { 'Dealer.net': lerDealer }

// Carrega as fontes de todos os sistemas. Falha de uma vira "sem fonte" com o erro, sem derrubar a conferência.
export async function carregarJaLancadas() {
  const out = {}
  for (const [sistema, ler] of Object.entries(FONTES)) {
    try { out[sistema] = await ler() } catch (e) { out[sistema] = { erro: e.message } }
  }
  return out
}
export const lerNotasDealer = lerDealer

// → { situacao: 'encontrada' | 'nao_encontrada' | 'duvida' | 'sem_fonte', nota?, detalhe }
export function procurarLancada(fontes, doc, empresaCnpj, agora = Date.now()) {
  const f = fontes[doc.sistema]
  if (!f) return { situacao: 'sem_fonte', detalhe: `Ainda não há relatório de entradas do ${doc.sistema || 'sistema'} para comparar.` }
  if (f.erro) return { situacao: 'sem_fonte', detalhe: `Não foi possível ler o relatório de entradas: ${f.erro}` }
  const achadas = f.indice.get(`${empresaCnpj}|${doc.emitente_cnpj}|${numeroLimpo(doc.numero)}`) || []
  // NFS-e: a série da DPS não é a digitada no Dealer.net, então vale emitente + número + valor
  const certa = achadas.find(n => (doc.tipo === 'NFSE' ? Math.abs(n.valor - Number(doc.valor_total)) < 0.05 : n.serie === serieLimpa(doc.serie)))
  if (certa) return { situacao: 'encontrada', nota: certa, detalhe: `Lançamento ${certa.lancamento} em ${certa.movimento?.split('-').reverse().join('/') || '—'} · ${certa.natureza}` }
  if (achadas.length) {
    const n = achadas[0]
    return { situacao: 'duvida', nota: n, detalhe: `Existe o lançamento ${n.lancamento} com o mesmo emitente e número, mas série ${n.serie || '—'} e valor ${n.valor.toFixed(2).replace('.', ',')} diferentes. Confira no sistema.` }
  }
  // NFS-e digitada com outro número (visto em nov/2026: 64 lançada como 65): mesmo emitente e valor com data próxima.
  // 10 dias separam da mensalidade de mesmo valor.
  if (doc.tipo === 'NFSE' && doc.emissao) {
    const perto = f.notas.find(n => n.empresa === empresaCnpj && n.emitente === doc.emitente_cnpj && Math.abs(n.valor - Number(doc.valor_total)) < 0.05
      && n.movimento && Math.abs(Date.parse(n.movimento) - Date.parse(doc.emissao)) <= 10 * 86400000)
    if (perto) return { situacao: 'duvida', nota: perto, detalhe: `Existe o lançamento ${perto.lancamento} do mesmo emitente e valor, com o número ${perto.numero}. Pode ser esta nota com o número digitado diferente.` }
  }
  const em = f.frescor.get(empresaCnpj)
  if (!em) return { situacao: 'sem_fonte', detalhe: 'O relatório de entradas não traz esta empresa.' }
  const dias = Math.floor((agora - Date.parse(em)) / 86400000)
  const quando = em.slice(0, 10).split('-').reverse().join('/')
  if (dias > DIAS_VALIDADE) return { situacao: 'sem_fonte', detalhe: `O relatório de entradas está desatualizado (${quando}).` }
  return { situacao: 'nao_encontrada', detalhe: `Não consta no relatório de entradas de ${quando}.` }
}
