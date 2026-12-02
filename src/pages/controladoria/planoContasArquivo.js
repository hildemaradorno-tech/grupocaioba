import * as XLSX from 'xlsx'
import { Plus as PlusIcon, RefreshCw, CheckCircle2, MinusCircle } from 'lucide-react'
import { apiService } from '../../services/api'

// Leitura, comparação e gravação do Plano de Contas a partir dos arquivos exportados — usado pela
// importação manual (ImportarPlanoContasModal) e pela atualização da pasta do SharePoint
// (AtualizarPlanoSharePointModal). Formatos aceitos:
//  • Dealer.net (.xlsx) → planilha REL_CNT_PLANOCONTA / CAIOBA TRUCKS_PlanoConta: PlanoConta_IDNivel (código),
//    PlanoConta_Codigo (reduzida), PlanoConta_Descricao, PlanoConta_Tipo (S/A), PlanoConta_Natureza (D/C).
//  • Exportação contábil (.txt, registros 01/02/99, largura fixa, Windows-1252) → "... - planoconta2026.txt":
//      01 + razão social (50) + CNPJ (14) + "Plano 1.0.000"
//      02 + tipo S/A (1) + nível (2) + código sem máscara (74) + descrição (60) + reduzida (6; 000000 = sem) + referencial ECD/ECF
//      99 + quantidade de registros
//    O código vem sem pontos; a máscara (ex.: 1.1.1.02.001) é deduzida do próprio arquivo, pelo tamanho do código em cada nível.
//  • MicroWork (.txt) → relatório "LISTAGEM DO PLANO DE CONTAS": conta analítica (com máscara), reduzida, referencial, descrição.
// Chave da conta dentro da empresa: Dealer.net = conta reduzida (o código IDNivel pode mudar ou se repetir);
// .txt = código + conta reduzida. Natureza dos .txt (não vem no arquivo) é deduzida do grupo e não sobrescreve a cadastrada.

export const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
export const soDigitos = (v) => String(v ?? '').replace(/\D/g, '')
export const chaveDe = (codigo, reduzida) => `${codigo}|${reduzida || ''}`
const chaveSistema = (sistema, codigo, reduzida) => sistema === 'Dealer.net' ? `R|${reduzida || ''}` : chaveDe(codigo, reduzida)

// 1 Ativo, 4 Custos/Despesas e 7 Compensação Ativa = Devedora; 2 Passivo, 3 Receita, 6 Encerramento e 8 = Credora.
const NATUREZA_GRUPO = { 1: 'DEVEDORA', 2: 'CREDORA', 3: 'CREDORA', 4: 'DEVEDORA', 5: 'DEVEDORA', 6: 'CREDORA', 7: 'DEVEDORA', 8: 'CREDORA', 9: 'DEVEDORA' }
// Tipo de Conta da conta nova pelo grupo: 1 Ativo e 2 Passivo = Balanço; todos os outros (receitas, custos,
// despesas, resultado, encerramento, compensação, transitórias) = DRE — decisão do usuário em 01/12/2026.
export const demonstrativoDoGrupo = (codigo) => {
  const g = String(codigo || '')[0]
  return g === '1' || g === '2' ? 'BALANCO' : /\d/.test(g || '') ? 'DRE' : null
}

export const STATUS = {
  novo: { label: 'Novo', chip: 'bg-blue-50 text-blue-700 border-blue-200', icon: PlusIcon },
  atualizar: { label: 'Atualizar', chip: 'bg-amber-50 text-amber-700 border-amber-200', icon: RefreshCw },
  igual: { label: 'Igual', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: CheckCircle2 },
  fora: { label: 'Fora do arquivo', chip: 'bg-slate-100 text-slate-500 border-slate-200', icon: MinusCircle },
}
export const ROTULO_CAMPO = { codigo: 'Código', descricao: 'Descrição', tipo: 'Tipo', natureza: 'Natureza', conta_referencial: 'Ref. ECD/ECF', conta_pai: 'Conta pai' }
export const fmtValor = (v) => v === 'SINTETICA' ? 'Sintética' : v === 'ANALITICA' ? 'Analítica' : v === 'DEVEDORA' ? 'Devedora' : v === 'CREDORA' ? 'Credora' : (v || '—')

// Dealer.net: pai = código sem o último segmento (1.1.1.01.01.001 → 1.1.1.01.01 → ...).
function ancestraisDealer(codigo) {
  const p = codigo.split('.')
  const lista = []
  while (p.length > 1) { p.pop(); lista.push(p.join('.')) }
  return lista
}
// Código de tamanho fixo (.txt): pai = zera o último segmento não zerado (1.1.1.02.001 → 1.1.1.02.000 → 1.1.1.00.000 ...).
function ancestraisFixo(codigo) {
  const p = codigo.split('.')
  const lista = []
  for (let i = p.length - 1; i > 0; i--) {
    if (/^0+$/.test(p[i])) continue
    p[i] = '0'.repeat(p[i].length)
    lista.push(p.join('.'))
  }
  return lista
}

function lerDealer(buffer) {
  const wb = XLSX.read(buffer, { type: 'array' })
  const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false })
  if (raw.length === 0) throw new Error('A planilha está vazia.')
  if (!('PlanoConta_IDNivel' in raw[0]) || !('PlanoConta_Descricao' in raw[0])) {
    throw new Error('Planilha não reconhecida: esperado o Plano de Contas do Dealer.net (colunas PlanoConta_IDNivel, PlanoConta_Codigo, PlanoConta_Descricao, PlanoConta_Tipo, PlanoConta_Natureza).')
  }
  return raw.map(r => ({
    codigo: norm(r.PlanoConta_IDNivel),
    reduzida: norm(r.PlanoConta_Codigo),
    referencial: null,
    descricao: norm(r.PlanoConta_Descricao),
    tipo: norm(r.PlanoConta_Tipo).toUpperCase() === 'S' ? 'SINTETICA' : 'ANALITICA',
    natureza: norm(r.PlanoConta_Natureza).toUpperCase() === 'C' ? 'CREDORA' : 'DEVEDORA',
    ancestrais: ancestraisDealer(norm(r.PlanoConta_IDNivel)),
  })).filter(r => r.codigo && r.descricao)
}

// Exportação contábil de largura fixa (registros 01/02/99) — ver cabeçalho.
function lerTxtRegistros(texto) {
  const linhas = texto.split(/\r?\n/)
  const cab = linhas.find(l => l.startsWith('01')) || ''
  const razaoSocial = norm(cab.slice(2, 52)) || null
  const cnpj = soDigitos(cab.slice(52, 66)) || null
  const regs = linhas.filter(l => l.startsWith('02') && l.length > 79).map(l => {
    const red = l.slice(139, 145).trim()
    return {
      tipo: l[2] === 'S' ? 'SINTETICA' : 'ANALITICA',
      nivel: parseInt(l.slice(3, 5), 10) || 1,
      bruto: l.slice(5, 79).trim(),
      descricao: norm(l.slice(79, 139)),
      reduzida: red && !/^0+$/.test(red) ? red : null,
      referencial: norm(l.slice(145)) || null,
    }
  }).filter(r => /^\d+$/.test(r.bruto) && r.descricao)
  if (regs.length === 0) throw new Error('Nenhuma conta encontrada no arquivo (registros 02).')

  // Máscara: em cada nível, até onde vai o código (sem os zeros à direita); o último segmento vai até o fim.
  const tamanho = Math.max(...regs.map(r => r.bruto.length))
  const maxNivel = Math.max(...regs.map(r => r.nivel))
  const fim = []
  for (let n = 1; n <= maxNivel; n++) {
    const doNivel = regs.filter(r => r.nivel === n).map(r => r.bruto.padEnd(tamanho, '0').replace(/0+$/, '').length)
    fim[n] = Math.max(doNivel.length ? Math.max(...doNivel) : 0, (fim[n - 1] || 0) + 1)
  }
  fim[maxNivel] = Math.max(fim[maxNivel], tamanho)
  const mascarar = (bruto) => {
    const b = bruto.padEnd(tamanho, '0')
    const seg = []
    let ini = 0
    for (let n = 1; n <= maxNivel && ini < tamanho; n++) {
      const ate = n === maxNivel ? tamanho : Math.min(fim[n], tamanho)
      seg.push(b.slice(ini, ate))
      ini = ate
    }
    return seg.join('.')
  }

  return {
    razaoSocial,
    cnpj,
    linhas: regs.map(r => {
      const codigo = mascarar(r.bruto)
      return {
        codigo,
        reduzida: r.reduzida,
        referencial: r.referencial,
        descricao: r.descricao,
        tipo: r.tipo,
        natureza: NATUREZA_GRUPO[codigo[0]] || 'DEVEDORA',
        ancestrais: ancestraisFixo(codigo),
      }
    }),
  }
}

function lerMicroWorkListagem(texto) {
  if (!/PLANO DE CONTAS/i.test(texto)) throw new Error('Arquivo .txt não reconhecido: esperado a exportação do plano de contas (registros 01/02/99) ou o relatório "Listagem do Plano de Contas" do MicroWork.')
  const cnpj = soDigitos(texto.match(/C\.N\.P\.J\.:\s*([\d./-]+)/)?.[1]) || null
  // Código (1.1.1.02.001) · reduzida (000103, opcional) · referencial ECD/ECF (1.01.01.02.01, opcional) · descrição
  const re = /^\s*(\d(?:\.\d+)+)\s{2,}(?:(\d+)\s+)?(?:(\d+(?:\.\d+)+)\s+)?(\S.*?)\s*$/
  const linhas = []
  for (const l of texto.split(/\r?\n/)) {
    const m = l.match(re)
    if (!m) continue
    const reduzida = m[2] || null
    linhas.push({
      codigo: m[1],
      reduzida,
      referencial: m[3] || null,
      descricao: norm(m[4]),
      tipo: reduzida ? 'ANALITICA' : 'SINTETICA',
      natureza: NATUREZA_GRUPO[m[1][0]] || 'DEVEDORA',
      ancestrais: ancestraisFixo(m[1]),
    })
  }
  if (linhas.length === 0) throw new Error('Nenhuma conta encontrada no relatório.')
  return { linhas, cnpj, razaoSocial: null }
}

// Lê um arquivo (nome + bytes) e devolve { nome, sistema, formato, cnpj, razaoSocial, linhas, repetidos }.
// sistema define a chave de comparação: 'Dealer.net' (pela reduzida) ou 'TXT' (código + reduzida).
export function lerArquivoPlano(nome, buffer) {
  let linhas, sistema, formato, cnpj = null, razaoSocial = null
  if (/\.txt$/i.test(nome)) {
    const texto = new TextDecoder('windows-1252').decode(buffer)
    const r = /^01/.test(texto) && /\r?\n02[SA]\d{2}/.test(texto) ? lerTxtRegistros(texto) : lerMicroWorkListagem(texto)
    formato = /^01/.test(texto) ? 'Exportação contábil (.txt)' : 'MicroWork — Listagem (.txt)'
    ;({ linhas, cnpj, razaoSocial } = r)
    sistema = 'TXT'
  } else {
    linhas = lerDealer(buffer)
    sistema = 'Dealer.net'
    formato = 'Dealer.net (.xlsx)'
  }

  // Mesma chave duas vezes no arquivo: fica a primeira.
  const vistos = new Set()
  linhas = linhas.filter(l => { const k = chaveSistema(sistema, l.codigo, l.reduzida); if (vistos.has(k)) return false; vistos.add(k); return true })
  // Mesmo código com reduzidas diferentes: importa as duas, mas avisa (no .txt; no Dealer.net é normal).
  const porCodigo = new Map()
  for (const l of linhas) porCodigo.set(l.codigo, [...(porCodigo.get(l.codigo) || []), l])
  const repetidos = [...porCodigo.values()].filter(g => g.length > 1)

  linhas.sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }))
  return { nome, sistema, formato, cnpj, razaoSocial, linhas, repetidos }
}

// Classificação do arquivo contra as contas de UMA empresa: novo / atualizar / igual, e as "fora do arquivo".
export function analisar(arquivo, existentes) {
  const chave = (codigo, reduzida) => chaveSistema(arquivo.sistema, codigo, reduzida)
  const exPorChave = new Map(existentes.map(c => [chave(c.codigo, c.conta_reduzida), c]))
  const exPorId = new Map(existentes.map(c => [c.id, c]))
  // Código → conta pai candidata (prefere Sintética quando o código se repete).
  const exPorCodigo = new Map()
  for (const c of existentes) if (!exPorCodigo.has(c.codigo) || c.tipo === 'SINTETICA') exPorCodigo.set(c.codigo, c)
  const codigosArquivo = new Set(arquivo.linhas.map(l => l.codigo))
  const ehTxt = arquivo.sistema !== 'Dealer.net'

  const linhas = arquivo.linhas.map(l => {
    // Pai = ancestral mais próximo que existe no arquivo ou já no cadastro.
    const paiCodigo = l.ancestrais.find(a => codigosArquivo.has(a) || exPorCodigo.has(a)) || null
    const atual = exPorChave.get(chave(l.codigo, l.reduzida))
    if (!atual) return { ...l, paiCodigo, status: 'novo', mudancas: [] }
    const mudancas = []
    if (atual.codigo !== l.codigo) mudancas.push({ campo: 'codigo', de: atual.codigo, para: l.codigo })
    if (atual.descricao !== l.descricao) mudancas.push({ campo: 'descricao', de: atual.descricao, para: l.descricao })
    if (atual.tipo !== l.tipo) mudancas.push({ campo: 'tipo', de: atual.tipo, para: l.tipo })
    // .txt não traz natureza (é deduzida): não sobrescreve a cadastrada.
    if (!ehTxt && atual.natureza !== l.natureza) mudancas.push({ campo: 'natureza', de: atual.natureza, para: l.natureza })
    if (ehTxt && (atual.conta_referencial || null) !== l.referencial) mudancas.push({ campo: 'conta_referencial', de: atual.conta_referencial, para: l.referencial })
    // Pai que só existe no arquivo (vai ser criado agora) conta como mudança.
    const paiNovoId = paiCodigo ? (exPorCodigo.get(paiCodigo)?.id ?? 'a-criar') : null
    if (paiNovoId !== (atual.conta_pai_id || null)) {
      mudancas.push({ campo: 'conta_pai', de: exPorId.get(atual.conta_pai_id)?.codigo || null, para: paiCodigo })
    }
    return { ...l, paiCodigo, atual, status: mudancas.length ? 'atualizar' : 'igual', mudancas }
  })
  const chavesArquivo = new Set(arquivo.linhas.map(l => chave(l.codigo, l.reduzida)))
  const fora = existentes
    .filter(c => !chavesArquivo.has(chave(c.codigo, c.conta_reduzida)))
    .map(c => ({ codigo: c.codigo, reduzida: c.conta_reduzida, descricao: c.descricao, tipo: c.tipo, status: 'fora', mudancas: [] }))
  const contagem = { novo: 0, atualizar: 0, igual: 0, fora: fora.length }
  for (const l of linhas) contagem[l.status]++
  return { linhas, fora, contagem, pendentes: contagem.novo + contagem.atualizar }
}

// Grava a análise de UMA empresa: cria as novas por nível (pais antes dos filhos, já com a conta
// pai) e atualiza só os campos que mudaram nas existentes.
export async function importarEmpresa({ empresaId, existentes, analise, progresso = () => {} }) {
  const erros = []
  let criados = 0
  let atualizados = 0
  try {
    const idPorCodigo = new Map()
    const registrar = (c) => { if (!idPorCodigo.has(c.codigo) || c.tipo === 'SINTETICA') idPorCodigo.set(c.codigo, c.id) }
    existentes.forEach(registrar)

    const novas = analise.linhas.filter(l => l.status === 'novo')
    // Tem que ser das linhas da análise (as do arquivo não trazem paiCodigo) — senão todas caem no nível 0
    // e são gravadas antes dos pais, ficando sem conta pai.
    const porCodigoArquivo = new Map()
    for (const l of analise.linhas) if (!porCodigoArquivo.has(l.codigo) || l.tipo === 'SINTETICA') porCodigoArquivo.set(l.codigo, l)
    const nivelCache = new Map()
    const nivel = (l, guarda = 0) => {
      if (nivelCache.has(l)) return nivelCache.get(l)
      const pai = l.paiCodigo ? porCodigoArquivo.get(l.paiCodigo) : null
      const n = pai && guarda < 30 ? nivel(pai, guarda + 1) + 1 : 0
      nivelCache.set(l, n)
      return n
    }
    const niveis = new Map()
    for (const l of novas) { const n = nivel(l); niveis.set(n, [...(niveis.get(n) || []), l]) }
    for (const n of [...niveis.keys()].sort((a, b) => a - b)) {
      progresso(`criando contas: ${criados} de ${novas.length}...`)
      const criadas = await apiService.inserirCtbPlanoContasLote(niveis.get(n).map(l => ({
        empresa_id: empresaId,
        codigo: l.codigo,
        descricao: l.descricao,
        tipo: l.tipo,
        natureza: l.natureza,
        demonstrativo: demonstrativoDoGrupo(l.codigo),
        conta_reduzida: l.reduzida || null,
        conta_referencial: l.referencial || null,
        conta_pai_id: (l.paiCodigo && idPorCodigo.get(l.paiCodigo)) || null,
        ativo: true,
      })))
      criadas.forEach(registrar)
      criados += criadas.length
    }

    const mudar = analise.linhas.filter(l => l.status === 'atualizar')
    for (let i = 0; i < mudar.length; i += 10) {
      progresso(`atualizando contas: ${i} de ${mudar.length}...`)
      await Promise.all(mudar.slice(i, i + 10).map(async l => {
        const campos = {}
        for (const m of l.mudancas) {
          if (m.campo === 'conta_pai') campos.conta_pai_id = (l.paiCodigo && idPorCodigo.get(l.paiCodigo)) || null
          else campos[m.campo] = m.para
        }
        try {
          await apiService.atualizarCtbPlanoConta(l.atual.id, campos)
          atualizados++
        } catch (err) {
          erros.push(`${l.codigo} — ${l.descricao}: ${err.message || String(err)}`)
        }
      }))
    }
  } catch (err) {
    erros.push(err.message || String(err))
  }
  return { criados, atualizados, erros }
}

// Bytes de um arquivo vindo do backend em base64.
export function base64ParaBytes(b64) {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}
