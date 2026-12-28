/**
 * Indicadores de RH (BI › Geral, 23/12/2026) — Turnover.
 *
 * Fonte: relatório "Relacao de Empregados III.xls" do RH (SharePoint, pasta Banco de Dados - RH), lido na hora e
 * guardado 30 min em memória (o botão Atualizar da tela relê). Nada do relatório é gravado no banco.
 *   - Desligado = situacao 8 (Demitido); a data do desligamento é a datasituacao. Qualquer outra situação
 *     (trabalhando, férias, afastado…) conta como vínculo ativo.
 *   - Cargo, Agrupamento de Cargos, Departamento e Setor vêm dos CADASTROS do sistema (pedido do usuário, 23/12/2026):
 *     funcionário casado por empresa (CNPJ) + código (dim_funcionarios.codigo_funcionario = i_empregados), como a
 *     importação de Funcionários. Departamento/Setor = os do funcionário; sem eles, os do cargo. Sem funcionário no
 *     cadastro, o cargo é casado por empresa + código do cargo (i_cargos).
 *   - Cargo AUTONOMO é tirado já na leitura (pedido do usuário, 23/12/2026): não aparece na tela nem entra em conta.
 *     O mesmo vale para as empresas de CNPJS_FORA (fora do cadastro de Empresas).
 *   - Salário e CPF do relatório NÃO saem do backend.
 *
 * Turnover do mês = ((admissões + desligamentos) ÷ 2) ÷ média de pessoas no mês × 100
 *   média de pessoas = (ativos no início do mês + ativos no fim do mês) ÷ 2
 *   mês atual = até hoje.
 * Vários meses (trimestre, ano, período da tela) = média mensal: Σ((adm + desl) ÷ 2) ÷ Σ(média de pessoas).
 *
 * Matrizes de KPIs (DAF = TRUCKS, Honda = MOTOS), lojas marcadas (decisão do usuário, 23/12/2026):
 *   Turnover geral    = Departamentos OFICINA + RELACIONAMENTOS + PÓS-VENDAS;
 *   Turnover técnicos = Agrupamento de Cargos "Mecânicos".
 *   Meta = rh_turnover_metas (engrenagem da tela).
 *
 * A conta é a mesma de src/utils/rhTurnover.js (tela): mudou aqui, mude lá.
 */
import { isConfigured } from './graphClient.js'
import { periodosComSel } from './kpiMesesSel.js' // 'Total selecionado' (27/12/2026)
import { listarArquivos, lerArquivoComoAoA, toIsoDate } from './sharepointFonteCalculo.js'
import { getSupabaseAdmin } from './supabaseAdmin.js'

const PASTA_RH = '/Banco de Dados - RH'
const PREFIXO = 'Relacao de Empregados III'
export const SITUACAO_DESLIGADO = 8
const CACHE_MS = 30 * 60_000
// Empresas do relatório tiradas da base (pedido do usuário, 23/12/2026): CAIOBA MOTOCICLETAS E PECAS LTDA
// 70.391.016/0001-58, que não está no cadastro de Empresas.
const CNPJS_FORA = new Set(['70391016000158'])

export const chaveCargo = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
const norm = chaveCargo
const digitos = (s) => String(s ?? '').replace(/\D/g, '')

// Nomes das situações (Folha do Domínio) — só para mostrar na aba Funcionários.
const NOME_SITUACAO = {
  1: 'Trabalhando', 2: 'Afastado (doença até 15 dias)', 3: 'Afastado (acidente de trabalho)', 4: 'Serviço militar',
  5: 'Licença maternidade', 6: 'Afastado (doença + 15 dias)', 7: 'Licença sem vencimentos', 8: 'Demitido', 9: 'Férias',
  12: 'Afastado', 16: 'Afastado', 18: 'Afastado', 90: 'Outros',
}

// ── Leitura do relatório ──────────────────────────────────────────────────────────────────────────────────
let _cache = null // { em, promessa }
let _ultima = null // última leitura que deu certo, sem prazo (a tela abre com ela)

// ultima = true: devolve a última leitura, mesmo com mais de 30 min (tela Indicadores de RH, pedido do usuário em
// 26/12/2026: abre com o resultado pronto e só relê no botão Atualizar). As Matrizes seguem com o prazo de 30 min.
export function lerEmpregados({ refresh = false, ultima = false } = {}) {
  if (ultima && !refresh && _ultima) return Promise.resolve(_ultima)
  if (!refresh && _cache && Date.now() - _cache.em < CACHE_MS) return _cache.promessa
  const promessa = lerDoSharepoint()
  const entrada = { em: Date.now(), promessa }
  _cache = entrada
  promessa.then((r) => { if (_cache === entrada) _ultima = r }, () => { if (_cache === entrada) _cache = null })
  return promessa
}

async function lerDoSharepoint() {
  if (!isConfigured()) { const e = new Error('SharePoint não configurado no backend.'); e.status = 503; throw e }
  const arquivos = await listarArquivos({ pastaSharepoint: PASTA_RH, prefixoArquivo: PREFIXO, usaSubpastaAno: false })
  // O próprio arquivo (.xls ou .xlsx); se houver cópias, o mais novo.
  const proprio = arquivos.filter(f => /^relacao de empregados iii\.xlsx?$/i.test(f.name))
  const file = (proprio.length ? proprio : arquivos)
    .sort((a, b) => String(b.lastModifiedDateTime || '').localeCompare(String(a.lastModifiedDateTime || '')))[0]
  const url = file?.['@microsoft.graph.downloadUrl']
  if (!url) throw new Error(`Sem endereço de download para "${file?.name}".`)
  const aoa = await lerArquivoComoAoA(url, 0)
  const cab = (aoa[0] || []).map(c => String(c).trim())
  const col = (n) => cab.indexOf(n)
  const obrig = ['i_empregados', 'nome', 'cgce_emp', 'nome_cargo', 'admissao', 'datasituacao', 'situacao']
  const faltam = obrig.filter(n => col(n) < 0)
  if (faltam.length) throw new Error(`Colunas não encontradas em "${file.name}": ${faltam.join(', ')}`)
  const I = Object.fromEntries([...obrig, 'i_cargos', 'i_ccustos', 'cp_nome_emp', 'codi_emp'].map(n => [n, col(n)]))
  const val = (r, n) => (I[n] >= 0 ? r[I[n]] : '')

  const empregados = []
  for (let i = 1; i < aoa.length; i++) {
    const r = aoa[i]
    const nome = String(val(r, 'nome') ?? '').trim()
    if (!nome) continue
    const situacao = parseInt(val(r, 'situacao'), 10)
    const dataSituacao = toIsoDate(val(r, 'datasituacao'))
    const cargo = String(val(r, 'nome_cargo') ?? '').trim().replace(/\s+/g, ' ')
    if (chaveCargo(cargo) === 'AUTONOMO') continue // fora da base e dos cálculos
    if (CNPJS_FORA.has(digitos(val(r, 'cgce_emp')))) continue // empresa fora do cadastro de Empresas
    empregados.push({
      codigo: parseInt(val(r, 'i_empregados'), 10) || null,
      codigoEmpresa: parseInt(val(r, 'codi_emp'), 10) || null,
      nome,
      cnpj: digitos(val(r, 'cgce_emp')),
      empresaArquivo: String(val(r, 'cp_nome_emp') ?? '').trim(),
      cargo,
      cargoChave: chaveCargo(cargo),
      cargoCodigo: String(val(r, 'i_cargos') ?? '').trim() || null,
      centroCusto: String(val(r, 'i_ccustos') ?? '').trim() || null,
      admissao: toIsoDate(val(r, 'admissao')),
      situacao: Number.isNaN(situacao) ? null : situacao,
      situacaoNome: NOME_SITUACAO[situacao] || (Number.isNaN(situacao) ? '' : `Situação ${situacao}`),
      dataSituacao,
      desligamento: situacao === SITUACAO_DESLIGADO ? dataSituacao : null,
    })
  }
  return { arquivo: file.name, modificadoEm: file.lastModifiedDateTime || null, lidoEm: new Date().toISOString(), empregados }
}

// ── Cadastros (empresas, funcionários, cargos, departamentos, setores, metas) ────────────────────────────
async function tudo(tabela, colunas) {
  const out = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await getSupabaseAdmin().from(tabela).select(colunas).range(de, de + 999)
    if (error) throw error
    out.push(...(data || []))
    if (!data || data.length < 1000) return out
  }
}

async function empresasPorCnpj() {
  const data = await tudo('dim_empresas', 'id, cnpj, empresa_fantasia, nome_empresa, sigla_empresa, agrupamento_nome, marca')
  const m = new Map()
  for (const e of data) { const d = digitos(e.cnpj); if (d.length === 14 && !m.has(d)) m.set(d, e) }
  return m
}

// Cadastros lidos juntos (pequenos) a cada montagem — mudança no cadastro vale na próxima leitura da tela.
async function lerCadastros() {
  const [funcs, cargos, agrups, deps, sets, relDep, relSet] = await Promise.all([
    tudo('dim_funcionarios', 'empresa_id, codigo_funcionario, cargo_id, departamento_ids, setor_ids'),
    tudo('dim_cargos', 'id, empresa_id, nome_cargo, codigo_cargo, codigo_cargo_clt, agrupamento_id'),
    tudo('dim_agrupamento_cargos', 'id, nome_agrupamento_cargo'),
    tudo('dim_departamentos', 'id, nome_departamento'),
    tudo('dim_setores', 'id, nome_setor'),
    tudo('rel_cargos_departamentos', 'cargo_id, departamento_id'),
    tudo('rel_cargos_setores', 'cargo_id, setor_id'),
  ])
  const porLista = (rel, campo) => { const m = new Map(); for (const r of rel) { if (!m.has(r.cargo_id)) m.set(r.cargo_id, []); m.get(r.cargo_id).push(r[campo]) } return m }
  const cargoPorCodigo = new Map()
  for (const c of cargos) for (const cod of [c.codigo_cargo, c.codigo_cargo_clt]) if (cod != null && cod !== '') cargoPorCodigo.set(`${c.empresa_id}|${String(cod).trim()}`, c)
  return {
    func: new Map(funcs.map(f => [`${f.empresa_id}|${String(f.codigo_funcionario ?? '').trim()}`, f])),
    cargo: new Map(cargos.map(c => [c.id, c])),
    cargoPorCodigo,
    agrup: new Map(agrups.map(a => [a.id, a.nome_agrupamento_cargo])),
    dep: new Map(deps.map(d => [d.id, d.nome_departamento])),
    set: new Map(sets.map(s => [s.id, s.nome_setor])),
    depDoCargo: porLista(relDep, 'departamento_id'),
    setDoCargo: porLista(relSet, 'setor_id'),
  }
}

async function lerMetas(ano) {
  const { data, error } = await getSupabaseAdmin().from('rh_turnover_metas').select('ano, mes, grupo, indicador, meta').eq('ano', ano)
  if (error) throw error
  return data || []
}

// Grupo (TRUCKS / MOTOS) da empresa pelo cadastro: agrupamento, marca (DAF/HONDA) ou nome.
export function grupoDaEmpresa(e) {
  const t = norm(`${e?.agrupamento_nome || ''} ${e?.marca || ''} ${e?.empresa_fantasia || ''}`)
  if (/TRUCK|DAF/.test(t)) return 'TRUCKS'
  if (/MOTO|HONDA/.test(t)) return 'MOTOS'
  return null
}

/** Empregados com empresa e classificação dos cadastros — o que a tela recebe (sem salário/CPF). */
export async function empregadosClassificados({ refresh = false, ultima = false } = {}) {
  const [base, empresas, cad] = await Promise.all([lerEmpregados({ refresh, ultima }), empresasPorCnpj(), lerCadastros()])
  const nomes = (ids, mapa) => [...new Set((ids || []).map(id => mapa.get(id)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const lista = base.empregados.map(e => {
    const emp = empresas.get(e.cnpj)
    const f = emp ? cad.func.get(`${emp.id}|${e.codigo}`) : null
    const c = (f?.cargo_id && cad.cargo.get(f.cargo_id)) || (emp && e.cargoCodigo ? cad.cargoPorCodigo.get(`${emp.id}|${e.cargoCodigo}`) : null) || null
    const depIds = f?.departamento_ids?.length ? f.departamento_ids : (c ? cad.depDoCargo.get(c.id) : null)
    const setIds = f?.setor_ids?.length ? f.setor_ids : (c ? cad.setDoCargo.get(c.id) : null)
    return {
      ...e,
      empresa_id: emp?.id || null,
      // empresa_nome: usado também pelo filtro por empresa do backend (filtrarPorEmpresa) para quem não é admin.
      empresa_nome: emp?.empresa_fantasia || e.empresaArquivo || e.cnpj,
      grupo: emp ? grupoDaEmpresa(emp) : null,
      noCadastro: !!f,
      agrupamentoCargo: (c?.agrupamento_id && cad.agrup.get(c.agrupamento_id)) || null,
      departamentos: nomes(depIds, cad.dep),
      setores: nomes(setIds, cad.set),
    }
  })
  return { arquivo: base.arquivo, modificadoEm: base.modificadoEm, lidoEm: base.lidoEm, empregados: lista }
}

// ── Conta (igual a src/utils/rhTurnover.js) ─────────────────────────────────────────────────────────────
const fimDoMes = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10)
const hojeIso = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10) // horário de MS

/** Movimento de um mês: { inicio, fim, admissoes, desligamentos, media, turnover } — null se o mês ainda não começou. */
export function movimentoDoMes(lista, ano, mes) {
  const ini = `${ano}-${String(mes).padStart(2, '0')}-01`
  const hoje = hojeIso()
  if (ini > hoje) return null
  const fim = fimDoMes(ano, mes) < hoje ? fimDoMes(ano, mes) : hoje
  let inicio = 0, ativosFim = 0, admissoes = 0, desligamentos = 0
  for (const e of lista) {
    const a = e.admissao
    if (!a) continue
    const d = e.desligamento && e.desligamento >= a ? e.desligamento : (e.desligamento ? a : null)
    if (a < ini && (!d || d >= ini)) inicio++
    if (a <= fim && (!d || d > fim)) ativosFim++
    if (a >= ini && a <= fim) admissoes++
    if (d && d >= ini && d <= fim) desligamentos++
  }
  const media = (inicio + ativosFim) / 2
  return { inicio, fim: ativosFim, admissoes, desligamentos, media, turnover: media > 0 ? ((admissoes + desligamentos) / 2) / media * 100 : null }
}

/** Vários meses: média mensal = Σ((adm + desl) ÷ 2) ÷ Σ(média). */
export function turnoverDoPeriodo(movs) {
  const v = (movs || []).filter(Boolean)
  const somaMedia = v.reduce((s, m) => s + m.media, 0)
  if (!v.length || somaMedia <= 0) return null
  return v.reduce((s, m) => s + (m.admissoes + m.desligamentos) / 2, 0) / somaMedia * 100
}

// Pessoas de cada linha da Matriz (cadastros; mantenha igual a MATRIZ_RH em src/pages/bi/BiIndicadoresRh.jsx).
export const DEPARTAMENTOS_MATRIZ = ['OFICINA', 'RELACIONAMENTOS', 'POS-VENDAS']
export const AGRUPAMENTO_TECNICOS = 'MECANICOS'
const QUARTERS = { q1: [1, 2, 3], q2: [4, 5, 6], q3: [7, 8, 9], q4: [10, 11, 12] }
const mk = (m) => `m${String(m).padStart(2, '0')}`

function porPeriodo(lista, ano) {
  const movs = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, movimentoDoMes(lista, ano, i + 1)]))
  const out = {}
  for (let m = 1; m <= 12; m++) out[mk(m)] = movs[m]?.turnover ?? null
  for (const [q, ms] of Object.entries(periodosComSel(QUARTERS))) out[q] = turnoverDoPeriodo(ms.map(m => movs[m]))
  out.fy = turnoverDoPeriodo(Object.values(movs))
  return out
}

// Meta do mês = a do mês (mes 1..12) ou, sem ela, a do ano (mes 0); trimestre/ano = média das metas dos meses.
function metasPorPeriodo(linhas, grupo, indicador) {
  const doInd = linhas.filter(l => l.grupo === grupo && l.indicador === indicador)
  const anoTodo = doInd.find(l => Number(l.mes) === 0)
  const doMes = (m) => { const l = doInd.find(x => Number(x.mes) === m) || anoTodo; return l ? Number(l.meta) : null }
  const out = {}
  for (let m = 1; m <= 12; m++) out[mk(m)] = doMes(m)
  const media = (ms) => { const v = ms.map(doMes).filter(x => x !== null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null }
  for (const [q, ms] of Object.entries(periodosComSel(QUARTERS))) out[q] = media(ms)
  out.fy = media([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  return out
}

/**
 * Turnover para as Matrizes de KPIs.
 * @param grupo 'TRUCKS' (DAF) | 'MOTOS' (Honda)
 * @param cidades trechos do nome da loja (ex.: ['CAMPO GRANDE', 'DOURADOS']); vazio/null = todas as lojas do grupo
 * @returns { geral: { realizado, meta }, tecnicos: { realizado, meta } } — por período (m01…m12, q1…q4, fy); semana não tem.
 */
export async function getTurnoverMatriz(ano, { grupo = 'TRUCKS', cidades = null } = {}) {
  const [{ empregados }, metas] = await Promise.all([empregadosClassificados(), lerMetas(ano)])
  const alvos = cidades?.length ? cidades.map(c => norm(c).replace(/ DO SUL$/, '')) : null
  const daLoja = empregados.filter(e => e.grupo === grupo
    && (!alvos || alvos.some(a => norm(e.empresa_nome).includes(a))))
  const servicos = daLoja.filter(e => e.departamentos.some(d => DEPARTAMENTOS_MATRIZ.includes(norm(d))))
  const tecnicos = daLoja.filter(e => norm(e.agrupamentoCargo) === AGRUPAMENTO_TECNICOS)
  return {
    geral: { realizado: porPeriodo(servicos, ano), meta: metasPorPeriodo(metas, grupo, 'geral') },
    tecnicos: { realizado: porPeriodo(tecnicos, ano), meta: metasPorPeriodo(metas, grupo, 'tecnicos') },
  }
}
