import axios from 'axios'
import * as XLSX from 'xlsx'
import cron from 'node-cron'
import { graphGet, isConfigured } from './graphClient.js'
import { getSupabaseAdmin } from './supabaseAdmin.js'
import { batimento, resultado } from './monitorRotinas.js'

// Gestão › DRE Gerencial — realizado lido do Livro Razão no SharePoint (SÓ LEITURA: nunca grava nada na pasta).
// Pasta: Banco de Dados - Contabilidade/4 - DRE - Livro Razão/Livro Razão - Gerencial/<Empresa>/MM.AAAA - razão EMPRESA.ext
//  • Trucks (Dealer.net) .xlsx, aba Dados: Conta_ID (10 dígitos), CR, Natureza (D/C), Valor → saldo D = −Valor, C = +Valor.
//  • Demais (MicroWork) .csv ";" Windows-1252: linha "Conta 3.1.1.01.001 ..." abre a conta; linhas com data são os
//    lançamentos (Data; C.Partida; C.Custo; Lote; Nº Lancto.; Complemento; Débito; Crédito; Valor) → saldo = Crédito − Débito.
// Só contas de resultado (grupos 3 em diante). Sincronização: arquivo novo ou com data diferente da gravada é relido
// e o seu saldo somado (empresa × mês × conta × centro) substitui o anterior em ctb_realizado.
const PASTA = '/Banco de Dados - Contabilidade/4 - DRE - Livro Razão/Livro Razão - Gerencial'
const FUSO = process.env.AUD_AGENDAMENTO_TZ || 'America/Campo_Grande'
const HORA_AUTO = process.env.RAZAO_AUTO_HORA || '06:00'

const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
// Nome do arquivo → empresa (mesma regra do Power BI). Pastas sem empresa (ex.: Investimentos) ficam de fora.
const EMPRESA_POR_NOME = [
  ['TRUCKS CAMPO GRANDE', 'CAIOBÁ TRUCKS - CAMPO GRANDE'],
  ['TRUCKS DOURADOS', 'CAIOBÁ TRUCKS - DOURADOS'],
  ['CHAPADAO', 'CAIOBÁ TRUCKS - CHAPADÃO DO SUL'],
  ['TRES LAGOAS', 'CAIOBÁ TRUCKS - TRÊS LAGOAS'],
  ['IMPLEMENTOS', 'CAIOBÁ IMPLEMENTOS'],
  ['LOCACOES', 'CAIOBÁ LOCAÇÕES'],
  ['MOTOS BARRETOS', 'CAIOBÁ MOTOS - BARRETOS'],
  ['MOTOS CAMPO GRANDE', 'CAIOBÁ MOTOS - CAMPO GRANDE'],
  ['PARTICIPACOES', 'CAIOBÁ PARTICIPAÇÕES'],
  ['SERVICOS', 'CAIOBÁ SERVIÇOS'],
  ['TRANSPORTES', 'CAIOBÁ TRANSPORTES'],
]
export function empresaDoArquivo(nome) {
  const n = semAcento(nome)
  return EMPRESA_POR_NOME.find(([k]) => n.includes(k))?.[1] || null
}
export function competenciaDoArquivo(nome) {
  const m = String(nome).match(/^(\d{2})\.(\d{4})/)
  return m && Number(m[1]) >= 1 && Number(m[1]) <= 12 ? `${m[2]}-${m[1]}-01` : null
}
const ehResultado = (conta) => /^[3-9]/.test(String(conta).replace(/\D/g, ''))

// ── Leitura dos arquivos ──────────────────────────────────────────────────────
function numBR(s) {
  s = String(s ?? '').trim()
  if (!s) return 0
  const n = Number(s.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}
function dataBR(s) {
  const m = String(s || '').trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}
function isoDe(v) {
  if (v instanceof Date && !isNaN(v)) return v.toISOString().slice(0, 10)
  return null
}

// Devolve os lançamentos de resultado do arquivo: { conta, centro, saldo, data, lote, lancamento, documento, historico, contrapartida }
export function lerArquivoRazao(nome, buffer) {
  const out = []
  if (/\.xlsx?$/i.test(nome)) {
    const wb = XLSX.read(buffer, { type: 'buffer', cellDates: true })
    const ws = wb.Sheets['Dados'] || wb.Sheets[wb.SheetNames[0]]
    for (const l of XLSX.utils.sheet_to_json(ws, { defval: '', raw: true })) {
      const linha = {}
      for (const [k, v] of Object.entries(l)) linha[String(k).trim()] = v
      const conta = String(linha.Conta_ID ?? '').trim()
      if (conta.length !== 10 || !ehResultado(conta)) continue
      const v = Number(linha.Valor) || 0
      out.push({
        conta, centro: String(linha.CR ?? '').trim(),
        saldo: String(linha.Natureza).trim().toUpperCase() === 'D' ? -v : v,
        data: isoDe(linha.Data), lote: String(linha.LoteContabil ?? '').trim(), lancamento: String(linha.Lancamento ?? '').trim(),
        documento: String(linha.Documento ?? '').trim(), historico: String(linha.dchistcomp || linha.Descricao || '').trim(),
        contrapartida: String(linha.ContraPartida ?? '').trim(),
      })
    }
    return out
  }
  const texto = new TextDecoder('windows-1252').decode(buffer)
  const linhasTxt = texto.split(/\r?\n/)
  // Arquivos de 2025 trazem o código reduzido (6 dígitos) e a descrição grudados no último nível:
  // 3.1.1.01.001000301RECEITA → 3.1.1.01.001. Se a descrição começa com número ("13 SALARIO"), os dígitos dela também
  // grudam (5.1.1.1.0600011613SALARIO). Por isso o tamanho do último nível vem do próprio arquivo: é o mais comum
  // entre as contas (todas as contas de uma empresa têm o último nível do mesmo tamanho).
  const ultimoNivel = (cod) => cod.match(/\.(\d+)$/)?.[1] || ''
  const contagem = {}
  for (const bruta of linhasTxt) {
    const m = (bruta.split(';')[3] || '').trim().match(/^Conta\s+([\d.]+)/i)
    const u = m ? ultimoNivel(m[1]) : ''
    if (u.length >= 7) contagem[u.length - 6] = (contagem[u.length - 6] || 0) + 1
  }
  const tamNivel = Number(Object.entries(contagem).sort((a, b) => b[1] - a[1])[0]?.[0]) || 0
  const limparConta = (cod) => {
    const u = ultimoNivel(cod)
    if (u.length < 7 || !tamNivel || u.length < tamNivel + 6) return cod
    return cod.slice(0, cod.length - u.length) + u.slice(0, tamNivel)
  }
  let conta = null
  for (const bruta of linhasTxt) {
    const c = bruta.split(';')
    const m = (c[3] || '').trim().match(/^Conta\s+([\d.]+)/i)
    if (m) { conta = limparConta(m[1]); continue }
    const data = dataBR(c[0])
    if (!data || !conta || !ehResultado(conta)) continue
    const debito = numBR(c[6]), credito = Math.abs(numBR(c[7]))
    out.push({
      conta, centro: (c[2] || '').trim(), saldo: credito - debito,
      data, lote: (c[3] || '').trim(), lancamento: (c[4] || '').trim(), documento: '',
      historico: (c[5] || '').trim(), contrapartida: (c[1] || '').trim(),
    })
  }
  return out
}

// ── SharePoint ────────────────────────────────────────────────────────────────
async function listarPasta(caminho) {
  const driveId = process.env.SHAREPOINT_DRIVE_ID
  let url = `/drives/${driveId}/root:${caminho}:/children?$top=999`
  const itens = []
  while (url) {
    const r = await graphGet(url)
    itens.push(...(r.value || []))
    url = r['@odata.nextLink'] ? r['@odata.nextLink'].replace('https://graph.microsoft.com/v1.0', '') : null
  }
  return itens
}
// Todos os arquivos de razão (recursivo nas pastas das empresas), com empresa e competência pelo nome.
export async function listarArquivosRazao() {
  if (!process.env.SHAREPOINT_DRIVE_ID) throw new Error('SHAREPOINT_DRIVE_ID não configurado no ambiente')
  const saida = []
  const visitar = async (caminho, rel) => {
    for (const it of await listarPasta(caminho)) {
      if (it.folder) { if (!it.name.startsWith('_')) await visitar(`${caminho}/${it.name}`, `${rel}${it.name}/`); continue }
      if (!it.file || !/\.(xlsx|xls|csv)$/i.test(it.name)) continue
      saida.push({ caminho: rel + it.name, nome: it.name, modificadoEm: it.lastModifiedDateTime, tamanho: it.size, url: it['@microsoft.graph.downloadUrl'],
        empresa: empresaDoArquivo(it.name), competencia: competenciaDoArquivo(it.name) })
    }
  }
  await visitar(PASTA, '')
  return saida
}
async function baixar(url) {
  const r = await axios.get(url, { responseType: 'arraybuffer', timeout: 120_000 })
  return Buffer.from(r.data)
}

// ── Sincronização (em segundo plano) ─────────────────────────────────────────
const estado = { rodando: false, inicio: null, fim: null, total: 0, feitos: 0, atual: null, erros: [], resumo: null }
export const estadoSincronizacao = () => ({ ...estado, erros: estado.erros.slice(-20) })

export async function sincronizarRazao({ forcar = false } = {}) {
  if (estado.rodando) return estadoSincronizacao()
  const sb = getSupabaseAdmin()
  if (!sb) throw new Error('SUPABASE_SERVICE_KEY não configurada no backend.')
  if (!isConfigured()) throw new Error('SharePoint não configurado no backend.')
  // Trava entre processos (ex.: backend local + Railway, ou automático + botão): uma leitura por vez.
  const TRAVA = '__trava_leitura__'
  const { data: trava } = await sb.from('ctb_realizado_arquivos').select('processado_em').eq('caminho', TRAVA).maybeSingle()
  if (trava?.processado_em && Date.now() - new Date(trava.processado_em).getTime() < 2 * 3600 * 1000) {
    return { ...estadoSincronizacao(), rodando: false, erros: ['Já existe uma leitura do Livro Razão em andamento (iniciada em ' + new Date(trava.processado_em).toLocaleString('pt-BR') + '). Aguarde ela terminar.'] }
  }
  await sb.from('ctb_realizado_arquivos').upsert({ caminho: TRAVA, nome: TRAVA, processado_em: new Date().toISOString() }, { onConflict: 'caminho' })
  Object.assign(estado, { rodando: true, inicio: new Date().toISOString(), fim: null, total: 0, feitos: 0, atual: 'listando arquivos...', erros: [], resumo: null })
  ;(async () => {
    try {
      const { data: emps, error: eEmp } = await sb.from('dim_empresas').select('id, empresa_fantasia')
      if (eEmp) throw eEmp
      const empPorNome = new Map(emps.map(e => [semAcento(e.empresa_fantasia), e.id]))
      const arquivos = (await listarArquivosRazao()).filter(a => a.empresa && a.competencia)
      const { data: gravados, error: eArq } = await sb.from('ctb_realizado_arquivos').select('id, caminho, modificado_em, erro')
      if (eArq) throw eArq
      const porCaminho = new Map(gravados.filter(g => g.caminho !== TRAVA).map(g => [g.caminho, g]))
      const fila = arquivos.filter(a => {
        const g = porCaminho.get(a.caminho)
        return forcar || !g || g.erro || new Date(g.modificado_em).getTime() !== new Date(a.modificadoEm).getTime()
      })
      estado.total = fila.length
      // Meses que têm arquivo próprio (empresa|AAAA-MM-01). Há arquivos que trazem vários meses (ex.: 05.2026 das
      // Trucks com maio, junho e julho, além dos arquivos de 06 e 07): cada lançamento vai para o mês da SUA data e,
      // se esse mês tem arquivo próprio, vale só o arquivo próprio (a parte repetida é ignorada — sem contar em dobro).
      const mesesProprios = new Set(arquivos.map(a => semAcento(a.empresa) + '|' + a.competencia))
      let linhasGravadas = 0
      for (const a of fila) {
        estado.atual = a.caminho
        try {
          const empresaId = empPorNome.get(semAcento(a.empresa))
          if (!empresaId) throw new Error(`Empresa "${a.empresa}" não encontrada no cadastro.`)
          const lancs = lerArquivoRazao(a.nome, await baixar(a.url))
          const soma = new Map()
          let dataMin = null, dataMax = null
          const outros = new Map() // mês diferente do nome do arquivo → ignorado? (tem arquivo próprio)
          for (const l of lancs) {
            const mes = l.data ? l.data.slice(0, 7) + '-01' : a.competencia
            if (l.data) { if (!dataMin || l.data < dataMin) dataMin = l.data; if (!dataMax || l.data > dataMax) dataMax = l.data }
            if (mes !== a.competencia) {
              const ignorado = mesesProprios.has(semAcento(a.empresa) + '|' + mes)
              outros.set(mes, ignorado)
              if (ignorado) continue
            }
            const k = mes + '|' + l.conta + '|' + l.centro
            const s = soma.get(k) || { mes, conta: l.conta, centro: l.centro, valor: 0, n: 0 }
            s.valor += l.saldo; s.n++
            soma.set(k, s)
          }
          const { data: arq, error: e1 } = await sb.from('ctb_realizado_arquivos').upsert({
            caminho: a.caminho, nome: a.nome, empresa_id: empresaId, competencia: a.competencia,
            modificado_em: a.modificadoEm, processado_em: new Date().toISOString(), lancamentos: lancs.length, erro: null,
            data_min: dataMin, data_max: dataMax,
            meses_outros: outros.size ? [...outros].sort().map(([mes, ignorado]) => ({ mes, ignorado })) : null,
          }, { onConflict: 'caminho' }).select('id').single()
          if (e1) throw e1
          const { error: e2 } = await sb.from('ctb_realizado').delete().eq('arquivo_id', arq.id)
          if (e2) throw e2
          // O mês do arquivo é dele: tira o que outro arquivo (de vários meses) tenha deixado nesse mês.
          const { error: e3 } = await sb.from('ctb_realizado').delete().eq('empresa_id', empresaId).eq('competencia', a.competencia).neq('arquivo_id', arq.id)
          if (e3) throw e3
          const linhas = [...soma.values()].filter(s => Math.round(s.valor * 100) !== 0).map(s => ({
            arquivo_id: arq.id, empresa_id: empresaId, competencia: s.mes,
            conta_codigo: s.conta, conta_digitos: s.conta.replace(/\D/g, ''), centro_texto: s.centro,
            valor: Math.round(s.valor * 100) / 100, lancamentos: s.n,
          }))
          for (let i = 0; i < linhas.length; i += 1000) {
            const { error } = await sb.from('ctb_realizado').insert(linhas.slice(i, i + 1000))
            if (error) throw error
          }
          linhasGravadas += linhas.length
        } catch (err) {
          estado.erros.push(`${a.caminho}: ${err.message || err}`)
          await sb.from('ctb_realizado_arquivos').upsert({ caminho: a.caminho, nome: a.nome, competencia: a.competencia, modificado_em: a.modificadoEm, processado_em: new Date().toISOString(), erro: String(err.message || err) }, { onConflict: 'caminho' })
        }
        estado.feitos++
      }
      estado.resumo = { arquivos: arquivos.length, lidos: fila.length, linhas: linhasGravadas, erros: estado.erros.length }
      // "Atualizado em" = última verificação, mesmo quando nenhum arquivo mudou (linha de controle, sem empresa).
      await sb.from('ctb_realizado_arquivos').upsert({ caminho: '__ultima_verificacao__', nome: '__ultima_verificacao__', processado_em: new Date().toISOString() }, { onConflict: 'caminho' })
    } catch (err) {
      estado.erros.push(err.message || String(err))
    } finally {
      estado.rodando = false
      estado.atual = null
      estado.fim = new Date().toISOString()
      await sb.from('ctb_realizado_arquivos').delete().eq('caminho', TRAVA)
    }
  })()
  return estadoSincronizacao()
}

// ── Detalhe da conta: lançamentos lidos na hora dos arquivos do período ──────
const cache = new Map() // caminho|modificado → lançamentos (guarda os 30 últimos)
let listaCache = null // { em, itens } — listagem das pastas do Razão
export async function lancamentosDaConta({ empresaIds, de, ate, contaDigitos, centro }) {
  const sb = getSupabaseAdmin()
  if (!sb) throw new Error('SUPABASE_SERVICE_KEY não configurada no backend.')
  const { data: todosArqs, error } = await sb.from('ctb_realizado_arquivos')
    .select('caminho, nome, empresa_id, competencia, modificado_em, data_min, data_max')
    .in('empresa_id', empresaIds).is('erro', null)
  if (error) throw error
  // Lançamentos vão para o mês da data; o mês com arquivo próprio só vale do arquivo próprio (mesma regra da leitura).
  const mesDe = (d) => String(d).slice(0, 7)
  const deMes = mesDe(de), ateMes = mesDe(ate)
  const proprios = new Set(todosArqs.map(a => a.empresa_id + '|' + mesDe(a.competencia)))
  const arqs = todosArqs.filter(a => {
    const ini = mesDe(a.data_min || a.competencia), fim = mesDe(a.data_max || a.competencia)
    return ini <= ateMes && fim >= deMes
  })
  if (!arqs.length) return []
  // links de download atuais — a listagem das pastas fica guardada 5 min (listar todas as pastas é o mais lento)
  if (!listaCache || Date.now() - listaCache.em > 5 * 60 * 1000) listaCache = { em: Date.now(), itens: await listarArquivosRazao() }
  const todos = listaCache.itens
  const urlPorCaminho = new Map(todos.map(t => [t.caminho, t]))
  const saida = []
  for (const a of arqs) {
    const t = urlPorCaminho.get(a.caminho)
    if (!t) continue
    const k = a.caminho + '|' + t.modificadoEm
    let lancs = cache.get(k)
    if (!lancs) {
      lancs = lerArquivoRazao(t.nome, await baixar(t.url))
      cache.set(k, lancs)
      if (cache.size > 30) cache.delete(cache.keys().next().value)
    }
    const mesArq = mesDe(a.competencia)
    for (const l of lancs) {
      if (l.conta.replace(/\D/g, '') !== contaDigitos) continue
      if (centro !== undefined && centro !== null && l.centro !== centro) continue
      const mes = l.data ? mesDe(l.data) : mesArq
      if (mes < deMes || mes > ateMes) continue
      if (mes !== mesArq && proprios.has(a.empresa_id + '|' + mes)) continue
      saida.push({ ...l, empresa_id: a.empresa_id, competencia: mes + '-01' })
    }
  }
  return saida.sort((x, y) => String(x.data).localeCompare(String(y.data)))
}

// ── Automático: 1x ao dia (padrão 06:00) relê o que mudou ────────────────────
let ultimoDia = null
export function iniciarSchedulerRazao() {
  if (process.env.RAZAO_AUTO_DESATIVADO === 'true') return console.log('[Livro Razão] Atualização automática desativada.')
  if (!getSupabaseAdmin() || !isConfigured()) return console.warn('[Livro Razão] Supabase/SharePoint não configurados — atualização automática desativada.')
  cron.schedule('*/10 * * * *', async () => {
    batimento('livro-razao')
    const agora = new Date(new Date().toLocaleString('en-US', { timeZone: FUSO }))
    const hoje = agora.toISOString().slice(0, 10)
    const hhmm = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`
    if (ultimoDia === hoje || hhmm < HORA_AUTO || estado.rodando) return
    ultimoDia = hoje
    try {
      const inicio = new Date().toISOString()
      await sincronizarRazao()
      resultado('livro-razao', { ok: true, mensagem: 'Leitura do Livro Razão iniciada', inicio })
    } catch (err) {
      console.error('[Livro Razão] Erro na atualização automática:', err.message)
      resultado('livro-razao', { ok: false, mensagem: err.message })
    }
  })
  console.log(`[Livro Razão] Scheduler iniciado (1x ao dia a partir das ${HORA_AUTO}, fuso ${FUSO}).`)
}
