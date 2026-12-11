// Garantias DAF › Na Oficina (Em Andamento): quando o mecânico encerrou o serviço de cada O.S. que ainda está aberta.
// Fontes (SharePoint, pasta do Pós-Vendas):
//   • ROF001_OSABERTA (getOsAbertasGeral) → quais O.S. estão abertas hoje;
//   • Cartão Tarefa/ROF036_CartaoTarefa_Excel AAAA.MM (um por mês; anos antigos, um por ano) → marcações do mecânico
//     por serviço: Início, Término, Produtivo e situação do serviço (ENC = encerrado).
// Cruzamento por empresa + nº da O.S. + sigla do tipo (o nº se repete entre as unidades) e só marcações a partir da
// criação da O.S. Encerrado pelo mecânico = todos os serviços com marcação estão ENC; a data é a do último Término.
import * as XLSX from 'xlsx'
import axios from 'axios'
import { graphGet } from './graphClient.js'
import { getOsAbertasGeral } from './sharepointGarantias.js'

const PASTA = '/Banco de Dados - DAF - Pós-Vendas/Cartão Tarefa'
const PREFIXO = 'ROF036'
const SIT_ENCERRADO = 'ENC'

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase()
const txt = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
const chave = (empresa, os, sigla) => `${norm(empresa)}|${txt(os)}|${norm(sigla)}`

// Serial do Excel → 'AAAA-MM-DDTHH:mm' (horário da planilha, sem fuso)
function dataHora(v) {
  if (typeof v !== 'number' || !(v > 1)) return null
  return new Date(Math.round((v - 25569) * 1440) * 60000).toISOString().slice(0, 16)
}

const _porArquivo = new Map() // id → { lastModified, marcas } — só baixa de novo o arquivo que mudou

async function lerArquivo(item) {
  const resp = await axios.get(item['@microsoft.graph.downloadUrl'], { responseType: 'arraybuffer', timeout: 180_000 })
  const wb = XLSX.read(Buffer.from(resp.data), { type: 'buffer' })
  const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' })
  const marcas = []
  for (const r of linhas) {
    const fim = dataHora(r['Término'])
    if (!r['OS Número'] || !fim) continue
    marcas.push({
      k: chave(r.Empresa, r['OS Número'], r.Tipo), servico: txt(r['Oficina Serviço Código']), fim,
      produtivo: txt(r.Produtivo), situacao: norm(r['Oficina Serviço Status Andamento']),
    })
  }
  return marcas
}

// Último mês coberto pelo arquivo ('2026.12' → '2026-12'; '2025' → '2025-12')
function ultimoMes(nome) {
  const m = nome.match(/(\d{4})(?:\.(\d{2}))?\.xlsx?$/i)
  return m ? `${m[1]}-${m[2] || '12'}` : null
}

// Duas telas abrindo juntas aguardam a mesma leitura
let _emAndamento = null
export function getEncerramentoMecanico() {
  if (!_emAndamento) _emAndamento = carregar().finally(() => { _emAndamento = null })
  return _emAndamento
}

async function carregar() {
  const driveId = process.env.SHAREPOINT_DRIVE_ID
  if (!driveId) throw new Error('SHAREPOINT_DRIVE_ID não configurado no ambiente')
  const [{ rows: abertas }, pasta] = await Promise.all([
    getOsAbertasGeral(),
    graphGet(`/drives/${driveId}/root:${encodeURI(PASTA)}:/children?$top=999`),
  ])
  const maisAntiga = abertas.map(r => r.data_criacao).filter(Boolean).sort()[0]?.slice(0, 7) || '0000-00'
  const arquivos = (pasta.value || [])
    .filter(i => i.file && i.name.toUpperCase().startsWith(PREFIXO) && (ultimoMes(i.name) || '') >= maisAntiga)
    .sort((a, b) => ultimoMes(a.name).localeCompare(ultimoMes(b.name)))
  if (arquivos.length === 0) throw new Error('Nenhum arquivo ROF036 (Cartão Tarefa) encontrado no SharePoint')
  for (const item of arquivos) {
    if (_porArquivo.get(item.id)?.lastModified === item.lastModifiedDateTime) continue
    _porArquivo.set(item.id, { lastModified: item.lastModifiedDateTime, marcas: await lerArquivo(item) })
    await new Promise(r => setImmediate(r))
  }

  // Do mês mais antigo para o mais novo: a situação do serviço é a da última marcação
  const porOs = new Map(abertas.map(r => [chave(r.empresa_nome, r.os_numero, r.tipo_os_sigla), { r, servicos: new Map(), fim: null, produtivo: '' }]))
  for (const item of arquivos) {
    for (const m of _porArquivo.get(item.id).marcas) {
      const o = porOs.get(m.k)
      if (!o || (o.r.data_criacao && m.fim.slice(0, 10) < o.r.data_criacao)) continue
      const s = o.servicos.get(m.servico)
      if (!s || m.fim >= s.fim) o.servicos.set(m.servico, m)
      if (!o.fim || m.fim >= o.fim) { o.fim = m.fim; o.produtivo = m.produtivo }
    }
  }
  const rows = []
  for (const o of porOs.values()) {
    if (o.servicos.size === 0) continue
    rows.push({
      empresa_nome: o.r.empresa_nome, os_numero: o.r.os_numero, tipo_os_sigla: o.r.tipo_os_sigla,
      mecanico_fim: o.fim, mecanico_nome: o.produtivo,
      mecanico_encerrado: [...o.servicos.values()].every(s => s.situacao === SIT_ENCERRADO),
    })
  }
  return { rows, lastModified: arquivos.map(a => a.lastModifiedDateTime).sort().at(-1) }
}
