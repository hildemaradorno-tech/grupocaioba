/**
 * Absorção de Pós-Venda para as Matrizes de KPIs (DAF e Honda), 23/12/2026, pedido do usuário: a mesma conta da linha
 * "% ABSORÇÃO DO PÓS-VENDAS" do DRE Gerencial (src/pages/gestao/dre/motorDre.js — montarMatriz / montarFatos):
 *
 *   % Absorção = Resultado Bruto (linhas da DRE com Cód. Grupo 1 a 8) dos centros de Pós-Venda
 *                (Peças Balcão, Peças Oficina, MO Oficina, Funilaria e Pintura, Operação Ribas, Pós Vendas)
 *                ÷ |( - ) Despesas (Cód. Grupo 10) da loja inteira, todos os centros| × 100
 *
 *   Realizado = Livro Razão já lido no sistema (ctb_dre_dados_compacto, mesmo dado da tela) · Meta = o Orçamento.
 *   Várias empresas: soma o resultado bruto e as despesas de todas e depois divide (não é média das lojas).
 *   Mês a mês; trimestre e ano = somas dos meses. Semana não existe na contabilidade (fica sem valor).
 *
 * Mantenha igual ao motorDre.js: mudança de regra lá precisa ser repetida aqui.
 *
 * Bloco 1 - Corporativo (23/12/2026, pedido do usuário): os indicadores saem das mesmas medidas da aba Análise de
 * Resultado do DRE Gerencial (src/pages/gestao/dre/motorAnalise.js), somadas na loja inteira:
 *   RB = Cód. 1 · DED = 2+3 · CU = 6 · DESP = 10+11 · FIN = 14 · NOP = 15 · IR = 18+19 (sinal do Razão)
 *   Despesas que viram custo: nos centros de serviço (MO oficina e Funilaria) as despesas que não são administrativas
 *   (conta fora de 3.4.2), e as despesas da mesma conta sintética de uma conta de custo.
 *   RL = RB+DED · MC (contribuição) = RL+CU · EBITDA (CONTRIB) = MC+DESP · Resultado líquido = EBITDA+FIN+NOP+IR.
 *   Margem bruta = RL + Custos (linha 6, sem as despesas que viram custo) — a linha RESULTADO BRUTO do DRE.
 *   Mudou a regra no motorAnalise.js: repita aqui.
 */
import { cacheSwr } from './cacheSwr.js'
import { getSupabaseAdmin } from './supabaseAdmin.js'
import { periodosComSel } from './kpiMesesSel.js'

const CENTROS_POS_VENDA = ['PC', 'OF', 'MO', 'FP', 'OR', 'PV']
const CENTROS_SERVICO = ['MO', 'FP'] // despesas do departamento (exceto administrativas 3.4.2) = custo da mão de obra
const MEDIDAS = { RB: [1], DED: [2, 3], CU: [6], DESP: [10, 11], FIN: [14], NOP: [15], IR: [18, 19] }
const medidaDe = (g) => Object.keys(MEDIDAS).find(k => MEDIDAS[k].includes(Number(g)))
// DA = depreciações e amortizações dentro do EBIT (grupos até 11, conta com DEPRECIA…/AMORTIZA… na descrição) — igual ao motorDre.js.
const vazio = () => ({ bruto: 0, desp: 0, RB: 0, DED: 0, CU: 0, CU6: 0, DESP: 0, FIN: 0, NOP: 0, IR: 0, DA: 0 })
const ehDepAmort = (conta) => /DEPRECIA|AMORTIZA/.test(norm(conta?.descricao))
const QUARTERS = { q1: [1, 2, 3], q2: [4, 5, 6], q3: [7, 8, 9], q4: [10, 11, 12] }
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
const digitos = (s) => String(s || '').replace(/\D/g, '')
const mk = (m) => `m${String(m).padStart(2, '0')}`

async function tudo(montar) {
  const out = []
  for (let de = 0; ; de += 1000) {
    const { data, error } = await montar().range(de, de + 999)
    if (error) throw error
    out.push(...(data || []))
    if (!data || data.length < 1000) return out
  }
}

// Empresas do grupo (TRUCKS / MOTOS) com o nome para escolher pela cidade.
async function empresasDoGrupo(admin, grupo) {
  const lista = await tudo(() => admin.from('dim_empresas').select('id, empresa_fantasia, nome_empresa_sistema, nome_empresa').order('id'))
  return lista.map(e => ({ id: e.id, nome: norm([e.empresa_fantasia, e.nome_empresa_sistema, e.nome_empresa].filter(Boolean).join(' | ')) }))
    .filter(e => e.nome.includes(grupo))
}

// Somas por empresa e mês: { [empresaId]: { R: { m01: {bruto, desp} }, O: {...} } } — lidas uma vez por ano e grupo.
const _cache = new Map()
function somasDoAno(ano, grupo) {
  return cacheSwr(_cache, `${ano}|${grupo}`, () => calcularSomas(ano, grupo), { rotulo: 'absorção DRE', porPeriodo: false })
}
async function calcularSomas(ano, grupo) {
  const admin = getSupabaseAdmin()
  if (!admin) return null
  const empresas = await empresasDoGrupo(admin, grupo)
  const ids = empresas.map(e => e.id)
  if (!ids.length) return { empresas, somas: {} }
  const [linhas, centros, visuais, dados] = await Promise.all([
    tudo(() => admin.from('ctb_dre_linhas').select('id, codigo_grupo, tipo, ativo').order('id')),
    tudo(() => admin.from('ctb_centros_resultado').select('id, sigla, cr_visual_id, ctb_centro_resultado_empresas(empresa_id)').order('id')),
    tudo(() => admin.from('ctb_cr_visuais').select('id, codigo').order('id')),
    admin.rpc('ctb_dre_dados_compacto', { p_empresas: ids, p_de: `${ano}-01-01`, p_ate: `${ano}-12-01`, p_so_realizado: false })
      .then(r => { if (r.error) throw r.error; return r.data || {} }),
  ])
  const dre = new Map(linhas.filter(l => l.ativo !== false).map(l => [l.id, l]))
  const pv = new Set(visuais.filter(v => CENTROS_POS_VENDA.includes(String(v.codigo).trim().toUpperCase())).map(v => v.id))
  const servico = new Set(visuais.filter(v => CENTROS_SERVICO.includes(String(v.codigo).trim().toUpperCase())).map(v => v.id))
  const centroPorSigla = new Map()
  for (const c of centros) for (const v of c.ctb_centro_resultado_empresas || []) {
    if (c.sigla && c.cr_visual_id) { const k = `${v.empresa_id}|${String(c.sigla).trim()}`; if (!centroPorSigla.has(k)) centroPorSigla.set(k, c.cr_visual_id) }
  }
  const empresaDe = (pos) => ids[pos - 1]
  // Plano de contas (vem junto na chamada): conta → linha da DRE (conta ou a de cima mais próxima com linha_dre_id).
  const contas = (dados.contas || []).map(([id, e, codigo, descricao, tipo, conta_pai_id, linha_dre_id, cr_visual_id, demonstrativo]) =>
    ({ id, empresa_id: empresaDe(e), codigo, descricao, tipo, conta_pai_id, linha_dre_id, cr_visual_id, demonstrativo }))
  const contaPorId = new Map(contas.map(c => [c.id, c]))
  const porDigitos = new Map()
  for (const c of contas) {
    const k = `${c.empresa_id}|${digitos(c.codigo)}`
    const atual = porDigitos.get(k)
    if (!atual || (c.tipo === 'ANALITICA' && atual.tipo !== 'ANALITICA')) porDigitos.set(k, c)
  }
  const linhaDaConta = (conta) => {
    let atual = conta
    for (let i = 0; atual && i < 30; i++) {
      if (atual.linha_dre_id && dre.has(atual.linha_dre_id)) return dre.get(atual.linha_dre_id)
      atual = atual.conta_pai_id ? contaPorId.get(atual.conta_pai_id) : null
    }
    return null
  }
  const somas = {}
  // Fatos primeiro (as despesas que viram custo dependem das contas de custo do ano), depois as somas.
  const fatos = []
  const somar = (t, empresaId, mes, linha, centro, valor, conta) => {
    if (!linha || linha.tipo !== 'A' || mes < 1 || mes > 12) return
    fatos.push({ t, empresaId, mes, linha, centro, valor, conta })
  }
  const mesDe = (m) => (Math.floor(m / 12) === ano ? (m % 12) + 1 : 0) // m = ano*12 + (mês-1)
  for (const [e, conta_digitos, centro_texto, meses, valores] of dados.realizado || []) {
    const empresaId = empresaDe(e)
    const conta = porDigitos.get(`${empresaId}|${conta_digitos}`)
    if (conta && conta.demonstrativo === 'BALANCO') continue
    const linha = linhaDaConta(conta)
    const centro = centro_texto ? (centroPorSigla.get(`${empresaId}|${centro_texto}`) || null) : null
    meses.forEach((m, i) => somar('R', empresaId, mesDe(m), linha, centro, Number(valores[i]) || 0, conta))
  }
  for (const [e, conta_id, cr_visual_id, meses, valores] of dados.orcado || []) {
    const empresaId = empresaDe(e)
    const conta = conta_id ? contaPorId.get(conta_id) : null
    const linha = linhaDaConta(conta)
    const centro = cr_visual_id || conta?.cr_visual_id || null
    meses.forEach((m, i) => somar('O', empresaId, mesDe(m), linha, centro, Number(valores[i]) || 0, conta))
  }
  const paisCusto = new Set(fatos.filter(f => medidaDe(f.linha.codigo_grupo) === 'CU' && f.conta?.conta_pai_id).map(f => f.conta.conta_pai_id))
  for (const f of fatos) {
    const e = (somas[f.empresaId] ||= { R: {}, O: {} })
    const s = (e[f.t][mk(f.mes)] ||= vazio())
    const g = f.linha.codigo_grupo
    if (g <= 8 && f.centro && pv.has(f.centro)) s.bruto += f.valor
    if (g === 10) s.desp += f.valor
    if (g <= 11 && ehDepAmort(f.conta)) s.DA += f.valor
    let med = medidaDe(g)
    if (!med) continue
    if (med === 'CU') s.CU6 += f.valor
    if (med === 'DESP') {
      const cc = String(f.conta?.codigo || '')
      if ((f.centro && servico.has(f.centro) && !cc.startsWith('3.4.2')) || (f.conta?.conta_pai_id && paisCusto.has(f.conta.conta_pai_id))) med = 'CU'
    }
    s[med] += f.valor
  }
  return { empresas, somas }
}

/**
 * @param grupo 'TRUCKS' | 'MOTOS'
 * @param cidades trechos do nome da cidade (ex.: ['CAMPO GRANDE','DOURADOS']); vazio/null = todas as empresas do grupo
 * @returns { realizado: { m01..m12, q1..q4, fy }, meta: {...} } em % (null sem dado)
 */
// meses (27/12/2026): meses do "Total selecionado" (ex.: [11, 12]) → período 'sel'.
export async function getAbsorcaoPosVenda(ano, { grupo = 'TRUCKS', cidades = null, meses } = {}) {
  const base = await somasDoAno(ano, grupo)
  if (!base) return null
  const alvos = cidades?.length ? cidades.map(c => norm(c).replace(/ DO SUL$/, '')) : null
  const ids = base.empresas.filter(e => !alvos || alvos.some(a => e.nome.includes(a))).map(e => e.id)
  const somaMeses = (t, meses) => {
    let bruto = 0, desp = 0, tem = false
    for (const id of ids) for (const m of meses) {
      const s = base.somas[id]?.[t]?.[mk(m)]
      if (s) { bruto += s.bruto; desp += s.desp; tem = true }
    }
    return tem && desp ? (bruto / Math.abs(desp)) * 100 : null
  }
  const montar = (t) => {
    const out = {}
    for (let m = 1; m <= 12; m++) out[mk(m)] = somaMeses(t, [m])
    for (const [q, ms] of Object.entries(periodosComSel(QUARTERS, meses))) out[q] = somaMeses(t, ms)
    out.fy = somaMeses(t, Array.from({ length: 12 }, (_, i) => i + 1))
    return out
  }
  return { realizado: montar('R'), meta: montar('O') }
}

// ── Bloco 1 - Corporativo ───────────────────────────────────────────────────────────────────────────────
// [indicador, conta(b) → valor] com b = soma das medidas do período; % = sobre a Receita líquida.
const RL = (b) => b.RB + b.DED
const MC = (b) => RL(b) + b.CU
const EBITDA = (b) => MC(b) + b.DESP
const pctRL = (v, b) => (RL(b) ? (v / RL(b)) * 100 : null)
export const INDICADORES_BLOCO1 = [
  ['Receita líquida total', b => RL(b)],
  ['Margem bruta total', b => RL(b) + b.CU6],
  ['Margem bruta %', b => pctRL(RL(b) + b.CU6, b)],
  ['Margem líquida total (CONTRIBUIÇÃO)', b => MC(b)],
  ['Margem líquida % (CONTRIBUIÇÃO)', b => pctRL(MC(b), b)],
  ['Despesas operacionais', b => b.DESP],
  ['Despesas operacionais % receita', b => pctRL(b.DESP, b)],
  // 'EBITDA' / 'Margem EBITDA' (nomes antigos, chave dos pesos) = EBIT da DRE; na tela aparecem como EBIT.
  ['EBITDA', b => EBITDA(b)],
  ['Margem EBITDA', b => pctRL(EBITDA(b), b)],
  // EBITDA da DRE (27/12/2026): EBIT + depreciações e amortizações (DA vem negativo, soma de volta).
  ['EBITDA (DRE)', b => EBITDA(b) - b.DA],
  ['Margem EBITDA (DRE)', b => pctRL(EBITDA(b) - b.DA, b)],
  ['Resultado financeiro', b => b.FIN],
  ['Lucro líquido final (Resultado líquido)', b => EBITDA(b) + b.FIN + b.NOP + b.IR],
  ['Margem líquida final (Resultado líquido)', b => pctRL(EBITDA(b) + b.FIN + b.NOP + b.IR, b)],
]

/**
 * Indicadores do Bloco 1 (grupo inteiro ou as cidades marcadas): { [indicador]: { m01..m12, q1..q4, fy: { meta, realizado } } }.
 * Realizado = Livro Razão · Meta = Orçamento. Período sem lançamento fica sem valor. Absorção do pós-venda = getAbsorcaoPosVenda.
 */
export async function getBloco1Dre(ano, { grupo = 'TRUCKS', cidades = null, meses } = {}) {
  const base = await somasDoAno(ano, grupo)
  if (!base) return null
  const alvos = cidades?.length ? cidades.map(c => norm(c).replace(/ DO SUL$/, '')) : null
  const ids = base.empresas.filter(e => !alvos || alvos.some(a => e.nome.includes(a))).map(e => e.id)
  const somaMeses = (t, meses) => {
    const b = vazio(); let tem = false
    for (const id of ids) for (const m of meses) {
      const s = base.somas[id]?.[t]?.[mk(m)]
      if (s) { tem = true; for (const k of Object.keys(b)) b[k] += s[k] || 0 }
    }
    return tem ? b : null
  }
  const PERIODOS = [...Array.from({ length: 12 }, (_, i) => [mk(i + 1), [i + 1]]), ...Object.entries(periodosComSel(QUARTERS, meses)), ['fy', Array.from({ length: 12 }, (_, i) => i + 1)]]
  const somas = PERIODOS.map(([p, ms]) => [p, somaMeses('R', ms), somaMeses('O', ms)])
  const out = {}
  for (const [nome, f] of INDICADORES_BLOCO1) {
    out[nome] = Object.fromEntries(somas.map(([p, r, o]) => [p, { realizado: r ? f(r) : null, meta: o ? f(o) : null }]))
  }
  const abs = await getAbsorcaoPosVenda(ano, { grupo, cidades, meses })
  if (abs) out['Absorção do pós-venda'] = Object.fromEntries(somas.map(([p]) => [p, { realizado: abs.realizado[p] ?? null, meta: abs.meta[p] ?? null }]))
  return out
}
