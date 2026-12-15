/**
 * Controle de Armazenamento de Veículos Novos › entrada automática pelo estoque do Dealer.net (15/12/2026).
 * Lê o SharePoint /Banco de Dados - DAF - Veículos/Rel_MalaDireta Estoque de Veiculos.xls (relatório "Mala Direta" da
 * consulta de estoque de veículos; conferido com a consulta do Dealer.net em 15/12/2026: 86 veículos, CM 17 / IM 3 / SN 66).
 * Entra todo estoque que não seja de usados (SN): CM caminhões novos, IM imobilizados etc. — pedido do usuário em 15/12/2026
 * ("ver todos os novos independente do estoque"). O estoque fica escrito na observação do veículo.
 * Regra do usuário: SÓ ACRESCENTA. Nunca exclui nem encerra; quem dá saída ou exclui é o usuário. Chassi já importado
 * (arm_import_chassis) ou já cadastrado não entra de novo, mesmo que tenha sido excluído do controle.
 * Casa = coluna Localização casada com o cadastro de Empresas (nome no sistema, fantasia, razão social ou sigla).
 */
import * as XLSX from 'xlsx'
import axios from 'axios'
import { graphGet } from './graphClient.js'

export const PASTA = '/Banco de Dados - DAF - Veículos'
export const ARQUIVO = 'Rel_MalaDireta Estoque de Veiculos.xls'
const ESTOQUE_USADOS = 'SN' // "SN - CAMINHÕES USADOS" — único que fica de fora

const txt = (v) => (v === null || v === undefined ? '' : String(v).trim())
const norm = (s) => txt(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ')
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data || [] }
// "17/06/2026" (texto) ou número de série do Excel → 'AAAA-MM-DD'
function data(v) {
  if (v === '' || v === null || v === undefined) return null
  if (typeof v === 'number') return new Date(Math.round((Math.floor(v) - 25569) * 86400000)).toISOString().slice(0, 10)
  const m = txt(v).match(/^(\d{2})\/(\d{2})\/(\d{4})/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}

async function baixarArquivo() {
  const driveId = process.env.SHAREPOINT_DRIVE_ID
  if (!driveId) throw new Error('SHAREPOINT_DRIVE_ID não configurado no ambiente')
  const itens = []
  let url = `/drives/${driveId}/root:${PASTA}:/children?$top=200`
  while (url) {
    const r = await graphGet(url)
    itens.push(...(r.value || []))
    url = r['@odata.nextLink'] ? r['@odata.nextLink'].replace('https://graph.microsoft.com/v1.0', '') : null
  }
  const item = itens.find(i => i.file && norm(i.name) === norm(ARQUIVO))
  if (!item) throw new Error(`Arquivo "${ARQUIVO}" não encontrado em ${PASTA} no SharePoint`)
  const resp = await axios.get(item['@microsoft.graph.downloadUrl'], { responseType: 'arraybuffer', timeout: 60_000 })
  return { buffer: Buffer.from(resp.data), alteradoEm: item.lastModifiedDateTime }
}

export function lerEstoque(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer' })
  const linhas = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' })
  if (linhas.length && !('Chassi' in linhas[0] && 'Estoque' in linhas[0])) throw new Error('O arquivo não tem as colunas Chassi e Estoque (layout do Rel_MalaDireta mudou?)')
  return linhas.filter(r => txt(r.Chassi)).map(r => ({
    chassi: txt(r.Chassi).toUpperCase().replace(/[^A-Z0-9]/g, ''),
    estoque: txt(r.Estoque),
    modelo: txt(r.Modelo),
    ano: txt(r.Ano),
    casa: txt(r['Localização']) || txt(r.Empresa),
    nf: txt(r['NF Número']),
    chegada: data(r['Data Chegada']),
  }))
}

// Executa a leitura e grava os veículos novos. origem: 'automatica' | e-mail de quem clicou em Atualizar.
export async function importarEstoque(sb, origem) {
  const agora = new Date().toISOString()
  let resultado
  try {
    const { buffer, alteradoEm } = await baixarArquivo()
    const todos = lerEstoque(buffer)
    const novos = todos.filter(r => !norm(r.estoque).startsWith(ESTOQUE_USADOS))
    const [empresas, conhecidos, cadastrados] = await Promise.all([
      sb.from('dim_empresas').select('id, nome_empresa, empresa_fantasia, nome_empresa_sistema, sigla_empresa').then(ok),
      sb.from('arm_import_chassis').select('chassi').then(ok),
      sb.from('arm_veiculos').select('chassi').then(ok),
    ])
    const jaTem = new Set([...conhecidos, ...cadastrados].map(c => c.chassi))
    const casaPorNome = new Map()
    for (const e of empresas) for (const n of [e.nome_empresa_sistema, e.empresa_fantasia, e.sigla_empresa]) if (n) casaPorNome.set(norm(n), e.id)

    const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Campo_Grande' }).format(new Date())
    const incluir = []
    const semCasa = []
    const invalidos = []
    for (const r of novos) {
      if (jaTem.has(r.chassi)) continue
      if (!/^[A-Z0-9]{17}$/.test(r.chassi) || !r.chegada) { invalidos.push(r.chassi || '(sem chassi)'); continue }
      const empresaId = casaPorNome.get(norm(r.casa))
      if (!empresaId) { semCasa.push(`${r.chassi} (${r.casa || 'sem casa'})`); continue }
      incluir.push({
        chassi: r.chassi, modelo: r.modelo || 'DAF', ano_modelo: r.ano || null, empresa_id: empresaId, nota_fiscal: r.nf || null,
        data_entrada: r.chegada > hoje ? hoje : r.chegada, origem: 'dealernet', importado_em: agora, criado_por: 'Dealer.net (estoque)',
        observacao: r.estoque ? `Estoque Dealer.net: ${r.estoque}` : null,
      })
    }
    let gravados = []
    if (incluir.length) {
      gravados = ok(await sb.from('arm_veiculos').insert(incluir).select('id, chassi, modelo, empresa_id'))
      ok(await sb.from('arm_import_chassis').upsert(gravados.map(g => ({ chassi: g.chassi, veiculo_id: g.id })), { ignoreDuplicates: true }).select('chassi'))
    }
    resultado = {
      ok: true, origem, arquivo_em: alteradoEm, no_arquivo: todos.length, novos_no_arquivo: novos.length,
      incluidos: gravados.map(g => g.chassi), ja_existentes: novos.length - incluir.length - semCasa.length - invalidos.length,
      sem_casa: semCasa, invalidos,
    }
  } catch (e) {
    resultado = { ok: false, origem, erro: e.message }
  }
  await sb.from('arm_config').update({ import_em: agora, import_resultado: resultado }).eq('id', 1)
  if (!resultado.ok) throw new Error(resultado.erro)
  console.log(`[Armazenamento] Estoque Dealer.net (${origem}): ${resultado.incluidos.length} incluído(s), ${resultado.ja_existentes} já no controle`)
  return resultado
}
