// Motor da DRE Gerencial — reproduz as medidas do Power BI "DRE - Demonstrativo do Resultado do Exercício - Gerencial".
//  • Linha A (analítica): soma dos valores das contas ligadas ao Cód. Grupo DRE (conta, ou a conta acima mais próxima,
//    com linha_dre_id — mesma regra do Plano de Contas).
//  • ST (subtotal): soma de TODAS as linhas A com Cód. Grupo DRE ≤ o da linha ([DRE Subtotal]).
//  • PCT: 4 = Receita Líquida (ST 5) ÷ Receita Bruta (1); 9 = Resultado Bruto (ST 8) ÷ RL; 22 = acumulado até 22 ÷ RL × sinal(RL).
//    RL = soma das linhas 1, 2 e 3.
//  • AV (%) ([AV (%) v2]): no nível da DRE, Cód. ≤ 4 → ÷ Receita Bruta; Receita Líquida (5) = 100%; demais → ÷ RL × sinal(RL).
//    Nos níveis abaixo (centro › conta sintética › conta analítica): ÷ valor da linha pai.
//  • AH (%): (mês − mês anterior) ÷ |mês anterior|.
// Valores com sinal como no Razão (receita +, deduções/custos/despesas −).

export const somenteDigitos = (s) => String(s || '').replace(/\D/g, '')

// Prepara os índices de cadastro uma vez: contas por empresa, centros (Sigla/Fisco → PARA) e linhas da DRE.
export function prepararCadastros({ contas, centros, linhasDre }) {
  const contaPorId = new Map(contas.map(c => [c.id, c]))
  const porEmpresaDigitos = new Map() // empresa|dígitos → conta (prefere analítica)
  for (const c of contas) {
    const k = c.empresa_id + '|' + somenteDigitos(c.codigo)
    const atual = porEmpresaDigitos.get(k)
    if (!atual || (c.tipo === 'ANALITICA' && atual.tipo !== 'ANALITICA')) porEmpresaDigitos.set(k, c)
  }
  const drePorId = new Map(linhasDre.map(l => [l.id, l]))
  const vinculadaCache = new Map()
  // conta → { vinc (conta com o Cód. Grupo DRE), dre }
  const vinculo = (conta) => {
    if (!conta) return null
    if (vinculadaCache.has(conta.id)) return vinculadaCache.get(conta.id)
    let atual = conta, r = null
    for (let i = 0; atual && i < 30; i++) {
      if (atual.linha_dre_id && drePorId.has(atual.linha_dre_id)) { r = { vinc: atual, dre: drePorId.get(atual.linha_dre_id) }; break }
      atual = atual.conta_pai_id ? contaPorId.get(atual.conta_pai_id) : null
    }
    vinculadaCache.set(conta.id, r)
    return r
  }
  const centroPorSigla = new Map() // empresa|sigla → cr_visual_id
  for (const c of centros) for (const e of c.empresa_ids || []) if (c.sigla && c.cr_visual_id) {
    const k = e + '|' + String(c.sigla).trim()
    if (!centroPorSigla.has(k)) centroPorSigla.set(k, c.cr_visual_id)
  }
  const linhas = [...linhasDre].filter(l => l.ativo !== false).sort((a, b) => a.ordem - b.ordem)
  return { contaPorId, porEmpresaDigitos, vinculo, centroPorSigla, linhas }
}

const mesDe = (competencia) => String(competencia).slice(0, 7) // AAAA-MM

// Fatos: { t: 'R'|'O', mes, dre (linha), centro (cr_visual_id|null), vinc (conta), conta (analítica), empresa_id, valor }
export function montarFatos({ realizado, orcado, cad }) {
  const fatos = []
  let semVinculo = 0
  const semVinculoPor = new Map() // empresa|conta → { empresa_id, conta (código do Razão), noPlano, valor, somas }
  for (const r of realizado) {
    const conta = cad.porEmpresaDigitos.get(r.empresa_id + '|' + r.conta_digitos)
    // Conta de Balanço (ex.: transitórias/apuração das Trucks) não entra na DRE nem no alerta.
    if (conta && conta.demonstrativo === 'BALANCO') continue
    const v = cad.vinculo(conta)
    if (!v) {
      semVinculo++
      const k = r.empresa_id + '|' + r.conta_digitos
      const it = semVinculoPor.get(k) || { empresa_id: r.empresa_id, digitos: r.conta_digitos, conta: conta?.codigo || r.conta_codigo || r.conta_digitos, noPlano: !!conta, valor: 0, somas: 0, meses: new Set() }
      it.valor += Number(r.valor) || 0; it.somas++; it.meses.add(mesDe(r.competencia))
      semVinculoPor.set(k, it)
      continue
    }
    fatos.push({
      t: 'R', mes: mesDe(r.competencia), dre: v.dre, vinc: v.vinc, conta, empresa_id: r.empresa_id,
      centro: r.centro_texto ? (cad.centroPorSigla.get(r.empresa_id + '|' + r.centro_texto) || null) : null,
      valor: Number(r.valor) || 0,
    })
  }
  for (const o of orcado) {
    const l = o.ctb_orcamento_linhas
    const conta = l?.conta_id ? cad.contaPorId.get(l.conta_id) : null
    const v = cad.vinculo(conta)
    if (!v) continue
    fatos.push({
      t: 'O', mes: mesDe(o.competencia), dre: v.dre, vinc: v.vinc, conta, empresa_id: l.empresa_id,
      centro: l.cr_visual_id || conta.cr_visual_id || null, valor: Number(o.valor) || 0,
    })
  }
  return { fatos, semVinculo, semVinculoLista: [...semVinculoPor.values()] }
}

// Lista de meses AAAA-MM entre de e até (inclusive).
export function listarMeses(de, ate) {
  const out = []
  let [a, m] = de.split('-').map(Number)
  const [a2, m2] = ate.split('-').map(Number)
  while (a < a2 || (a === a2 && m <= m2)) { out.push(`${a}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; a++ } }
  return out
}
export const mesAnterior = (mes) => { let [a, m] = mes.split('-').map(Number); m--; if (m < 1) { m = 12; a-- } return `${a}-${String(m).padStart(2, '0')}` }

// Monta a matriz da DRE.
//  medidas: ['R'] (DRE) ou ['O', 'R'] (Orçamento). porCentro: nível Centro de Resultado abaixo da linha da DRE.
//  Retorna { linhas: [nó], meses } — nó: { key, nivel, tipo ('dre'|'centro'|'sint'|'anal'), rotulo, dre, filhos[], v: {R:{mes:v,TOTAL:v}, O:{...}}, contaRef }
// Centros de Pós-Venda (códigos de ctb_cr_visuais): Peças Balcão, Peças Oficina, MO Oficina, Funilaria e Pintura, Operação Ribas, Pós Vendas.
export const CENTROS_POS_VENDA = ['PC', 'OF', 'MO', 'FP', 'OR', 'PV']
// centrosPV: Set de cr_visual_id dos centros de Pós-Venda — linha extra "% ABSORÇÃO DO PÓS-VENDAS" abaixo de % Margem Líquida
// (22/12/2026, regra do usuário: quanto o pós-venda cobre das despesas gerais = Resultado Bruto dos centros de Pós-Venda
//  ÷ ( - ) Despesas (grupo 10) da loja inteira, todos os centros).
export function montarMatriz({ fatos, cad, meses, medidas, porCentro, rotuloCentro, mesesExtra = [], centrosPV = null }) {
  const todosMeses = [...new Set([...mesesExtra, ...meses])]
  const novoV = () => Object.fromEntries(medidas.map(t => [t, {}]))
  const somar = (no, f) => {
    const alvo = no.v[f.t]
    if (!alvo) return
    alvo[f.mes] = (alvo[f.mes] || 0) + f.valor
    if (meses.includes(f.mes)) alvo.TOTAL = (alvo.TOTAL || 0) + f.valor
  }
  // árvore das linhas A
  const raiz = new Map() // dreId → nó
  const filho = (pai, key, criar) => {
    if (!pai.mapa) pai.mapa = new Map()
    if (!pai.mapa.has(key)) { const n = criar(); pai.mapa.set(key, n); pai.filhos.push(n) }
    return pai.mapa.get(key)
  }
  for (const d of cad.linhas) raiz.set(d.id, { key: 'dre:' + d.id, nivel: 0, tipo: 'dre', rotulo: d.descricao, dre: d, filhos: [], v: novoV() })
  // Absorção: resultado bruto (grupos 1 a 8) só dos centros de Pós-Venda e despesas (grupo 10) da loja inteira,
  // guardados também por centro para a calculadora (memória de cálculo).
  const brutoPV = novoV(), brutoCentro = {}
  const despLoja = novoV(), despCentro = {}
  const porC = (mapa, c, f) => somar({ v: (mapa[c] = mapa[c] || novoV()) }, f)
  // EBITDA (26/12/2026): EBIT + depreciações e amortizações que estão dentro do EBIT (grupos até 11).
  // Contas identificadas pela descrição (DEPRECIA… / AMORTIZA…); cada uma vira filho da linha, somada de volta (sinal trocado).
  const depAmort = { mapa: new Map(), filhos: [] }
  const ehDepAmort = (f) => f.dre.codigo_grupo <= 11 && /DEPRECIA|AMORTIZA/.test(String((f.conta || f.vinc)?.descricao || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase())
  for (const f of fatos) {
    if (!medidas.includes(f.t) || !todosMeses.includes(f.mes)) continue
    const nd = raiz.get(f.dre.id)
    if (!nd || f.dre.tipo !== 'A') continue
    somar(nd, f)
    if (centrosPV && f.dre.codigo_grupo <= 8 && f.centro && centrosPV.has(f.centro)) { somar({ v: brutoPV }, f); porC(brutoCentro, f.centro, f) }
    if (centrosPV && f.dre.codigo_grupo === 10) { somar({ v: despLoja }, f); porC(despCentro, f.centro || '__sem', f) }
    if (ehDepAmort(f)) {
      const c = f.conta || f.vinc
      const n = filho(depAmort, c.codigo, () => ({ key: 'dre:ebitda|d:' + c.codigo, nivel: 1, tipo: 'sint', rotulo: `(+) ${c.codigo} - ${c.descricao}`, filhos: [], v: novoV() }))
      somar(n, { ...f, valor: -f.valor })
    }
    let pai = nd, nivel = 1
    if (porCentro) {
      const ck = f.centro || '__sem'
      pai = filho(nd, ck, () => ({ key: nd.key + '|c:' + ck, nivel: 1, tipo: 'centro', rotulo: f.centro ? rotuloCentro(f.centro) : '(Sem centro de resultado)', filhos: [], v: novoV() }))
      somar(pai, f)
      nivel = 2
    }
    const sint = filho(pai, f.vinc.codigo, () => ({ key: pai.key + '|s:' + f.vinc.codigo, nivel, tipo: 'sint', rotulo: `${f.vinc.codigo} - ${f.vinc.descricao}`, filhos: [], v: novoV() }))
    somar(sint, f)
    if (f.conta && f.conta.codigo !== f.vinc.codigo) {
      const anal = filho(sint, f.conta.codigo, () => ({ key: sint.key + '|a:' + f.conta.codigo, nivel: nivel + 1, tipo: 'anal', rotulo: `${f.conta.codigo} - ${f.conta.descricao}`, contaRef: f.conta, centroRef: porCentro ? (f.centro || '__sem') : null, filhos: [], v: novoV() }))
      somar(anal, f)
    }
  }
  const ordenar = (lista) => {
    lista.sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR', { numeric: true }))
    lista.forEach(n => ordenar(n.filhos))
  }
  raiz.forEach(n => ordenar(n.filhos))

  // ST, PCT, RB, RL por medida e mês
  const chaves = [...todosMeses, 'TOTAL']
  const valorA = (t, k, filtro) => cad.linhas.filter(d => d.tipo === 'A' && filtro(d)).reduce((s, d) => s + (raiz.get(d.id).v[t][k] || 0), 0)
  for (const t of medidas) for (const k of chaves) {
    const rb = valorA(t, k, d => d.codigo_grupo === 1)
    const rl = valorA(t, k, d => [1, 2, 3].includes(d.codigo_grupo))
    const acum = (cod) => valorA(t, k, d => d.codigo_grupo <= cod)
    for (const d of cad.linhas) {
      const n = raiz.get(d.id)
      if (d.tipo === 'ST') n.v[t][k] = acum(d.codigo_grupo)
      if (d.tipo === 'PCT') {
        const num = d.codigo_grupo === 4 ? acum(5) : d.codigo_grupo === 9 ? acum(8) : acum(d.codigo_grupo)
        const den = d.codigo_grupo === 4 ? rb : rl
        n.v[t][k] = den ? (num / den) * (d.codigo_grupo === 22 || d.codigo_grupo > 9 ? Math.sign(rl) : 1) : null
      }
    }
    // bases do AV no nível da DRE
    raiz.forEach(n => { n.base = n.base || {}; n.base[t] = n.base[t] || {}; n.base[t][k] = { rb, rl } })
  }
  const linhas = cad.linhas.map(d => raiz.get(d.id))
  // Calculadora do LAIR (ST grupo 17): EBIT + linhas analíticas entre o EBIT e o LAIR (financeiras, não operacionais).
  {
    const lair = linhas.find(n => n.dre.tipo === 'ST' && n.dre.codigo_grupo === 17)
    const ebit = linhas.find(n => n.dre.tipo === 'ST' && n.dre.codigo_grupo === 13)
    if (lair && ebit) lair.memoria = { tipo: 'lair', ebit, itens: linhas.filter(n => n.dre.tipo === 'A' && n.dre.codigo_grupo > 13 && n.dre.codigo_grupo < 17) }
  }
  // Linha ( = ) RESULTADO OPERACIONAL (EBITDA) logo abaixo da do EBIT (ST grupo 13).
  {
    const iEbit = linhas.findIndex(n => n.dre.tipo === 'ST' && n.dre.codigo_grupo === 13)
    if (iEbit >= 0) {
      const ebit = linhas[iEbit]
      const d = { id: 'ebitda', tipo: 'ST', codigo_grupo: 13.5, descricao: '( = ) RESULTADO OPERACIONAL (EBITDA)', descricao_detalhe: 'EBIT somado às depreciações e amortizações (contas abaixo da linha).' }
      depAmort.filhos.sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR', { numeric: true }))
      // memoria: calculadora da linha (EBIT + cada conta de depreciação/amortização = EBITDA)
      const no = { key: 'dre:ebitda', nivel: 0, tipo: 'dre', rotulo: d.descricao, dre: d, filhos: depAmort.filhos, v: novoV(), base: ebit.base,
        memoria: { tipo: 'ebitda', ebit: ebit.v, rotuloEbit: ebit.rotulo, contas: depAmort.filhos } }
      for (const t of medidas) for (const k of chaves) {
        const dep = depAmort.filhos.reduce((s, n) => s + (n.v[t][k] || 0), 0)
        no.v[t][k] = (ebit.v[t][k] || 0) + dep
      }
      linhas.splice(iEbit + 1, 0, no)
    }
  }
  if (centrosPV) {
    const d = { id: 'absorcao-pv', tipo: 'PCT', codigo_grupo: 23, descricao: '% ABSORÇÃO DO PÓS-VENDAS', descricao_detalhe: 'Quanto o pós-venda cobre das despesas gerais: Resultado Bruto dos centros de Pós-Venda (Peças Balcão, Peças Oficina, MO Oficina, Funilaria e Pintura, Operação Ribas, Pós Vendas) dividido pelas ( - ) Despesas da loja (todos os centros).' }
    // memoria: de onde vêm os números (calculadora na linha) — por medida e mês/TOTAL.
    const memoria = { tipo: 'absorcao', brutoCentro, brutoPV, despCentro, despLoja }
    const no = { key: 'dre:absorcao-pv', nivel: 0, tipo: 'dre', rotulo: d.descricao, dre: d, filhos: [], v: novoV(), memoria }
    for (const t of medidas) for (const k of chaves) {
      const desp = despLoja[t][k] || 0
      no.v[t][k] = desp ? (brutoPV[t][k] || 0) / Math.abs(desp) : null
    }
    // logo abaixo de % MARGEM LÍQUIDA (grupo 22); sem ela, no fim
    const i = linhas.findIndex(n => n.dre.tipo === 'PCT' && n.dre.codigo_grupo === 22)
    linhas.splice(i >= 0 ? i + 1 : linhas.length, 0, no)
  }
  return { linhas, meses }
}

// AV (%) de um nó (pai = nó acima na árvore; null no nível da DRE).
export function av(no, pai, t, k) {
  const v = no.v[t]?.[k]
  if (v == null || v === 0) return null
  if (no.tipo === 'dre') {
    const d = no.dre
    if (d.tipo === 'PCT' || d.tipo === 'NA') return null
    if (d.tipo === 'ST' && d.codigo_grupo === 5) return 1
    const { rb, rl } = no.base[t][k]
    if (d.codigo_grupo <= 4) return rb ? v / rb : null
    return rl ? (v / rl) * Math.sign(rl) : null
  }
  const p = pai?.v[t]?.[k]
  return p ? v / p : null
}
// AH (%): contra o mês anterior.
export function ah(no, t, k) {
  if (k === 'TOTAL' || (no.tipo === 'dre' && (no.dre.tipo === 'PCT' || no.dre.tipo === 'NA'))) return null
  const v = no.v[t]?.[k], ant = no.v[t]?.[mesAnterior(k)]
  if (v == null || ant == null || ant === 0) return null
  return (v - ant) / Math.abs(ant)
}

// Séries do Resumo Resultado (por mês): realizado e orçado do indicador + margem líquida.
export function seriesResumo({ fatos, meses, indicador, centro }) {
  const base = fatos.filter(f => meses.includes(f.mes) && (!centro || f.centro === centro))
  const somaPor = (t, mes, filtro) => base.filter(f => f.t === t && f.mes === mes && filtro(f)).reduce((s, f) => s + f.valor, 0)
  const ehDespesa = (f) => f.dre.codigo_grupo === 10 && f.dre.tipo === 'A'
  const ehRL = (f) => [1, 2, 3].includes(f.dre.codigo_grupo)
  const filtroInd = indicador === 'DESPESAS' ? ehDespesa : () => true
  const valor = (t, mes) => { const v = somaPor(t, mes, filtroInd); return indicador === 'DESPESAS' ? Math.abs(v) : v }
  const margem = (t, mesesSel) => {
    const res = mesesSel.reduce((s, m) => s + somaPor(t, m, () => true), 0)
    const rl = mesesSel.reduce((s, m) => s + somaPor(t, m, ehRL), 0)
    return rl ? (res / rl) * Math.sign(rl) : null
  }
  const porMes = meses.map(m => ({ mes: m, realizado: valor('R', m), orcado: valor('O', m), margemR: margem('R', [m]), margemO: margem('O', [m]) }))
  const ano = { realizado: porMes.reduce((s, x) => s + x.realizado, 0), orcado: porMes.reduce((s, x) => s + x.orcado, 0), margemR: margem('R', meses), margemO: margem('O', meses) }
  return { porMes, ano }
}
