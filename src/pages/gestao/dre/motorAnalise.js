// Motor da aba "Análise de Resultado" (modelo "Margem de Contribuição · Orçado x Realizado" da Diretoria — Caiobá Trucks CG).
// Usa os mesmos fatos da DRE (montarFatos): { t: 'R'|'O', mes, dre, centro (cr_visual_id), conta, valor }.
//  • Departamento = Centro de Resultado (visual). Grupos: Veículos · Pós-venda (Balcão, Oficina, Funilaria, Operação Ribas…)
//    · Administrativo (Administrativo, Diretoria, Financeiro e sem centro) — este fica fora das tabelas de receita/margem.
//  • Peças balcão / Peças oficina / MO oficina / Funilaria abrem pelo tipo da conta de receita (peças originais, TRP, outras;
//    MO mecânica, garantia, seguradora, cortesia DAF, plano de manutenção DAF, TruckPag). Deduções e custos vão para o tipo da
//    conta (ex.: CMV peças originais → originais); o que não tem tipo é rateado pela receita bruta do mês.
//    Centros de comissões (Consórcio, Comissões de vendas) abrem por conta de receita.
//  • Margem de contribuição = receita líquida − custo das mercadorias e serviços. Entram no custo, além da linha Custos da DRE:
//      – nos departamentos de serviço (MO oficina e Funilaria), as despesas do departamento, menos as administrativas (3.4.2);
//      – contas lançadas em despesas que pertencem à mesma conta sintética das contas de custo (ex.: Recomposição de custo VN).
//  • Medidas (sinal do Razão): RB = Cód. 1 · DED = 2+3 · CU = 6 (+ despesas que viram custo) · DESP = 10+11 (o resto)
//    · FIN = 14 · NOP = 15 · IR = 18+19. RL = RB+DED · MC = RL+CU · CONTRIB = MC+DESP · RES = CONTRIB+FIN+NOP+IR.

const POS = ['PC', 'OF', 'MO', 'FP', 'OR', 'PV']
const ADM = ['ADM', 'DIR', 'FI']
const ORDEM = ['VN', 'VU', 'CN', 'CU', 'IN', 'IU', 'VD', 'VI', 'CS', 'CV', 'PS', 'PC', 'OF', 'MO', 'FP', 'OR', 'PV', ...ADM]
const POR_CONTA = ['CS', 'CV'] // abre por conta de receita
const POR_TIPO = ['PC', 'OF', 'MO', 'FP'] // abre por tipo da conta
const SERVICO = ['MO', 'FP'] // despesas do departamento (exceto administrativas) = custo da mão de obra
export const SUBGRUPOS = { PC: { id: 'BAL', rotulo: 'Balcão' }, OF: { id: 'OFI', rotulo: 'Oficina' }, MO: { id: 'OFI', rotulo: 'Oficina' }, FP: { id: 'FUN', rotulo: 'Funilaria' } }
const MEDIDAS = { RB: [1], DED: [2, 3], CU: [6], DESP: [10, 11], FIN: [14], NOP: [15], IR: [18, 19] }
const medidaDe = (g) => Object.keys(MEDIDAS).find(k => MEDIDAS[k].includes(g))

const SIGLAS = new Set(['mo', 'pj', 'pf', 'iss', 'pis', 'icms', 'ipva', 'ir', 'irpj', 'csll', 'inss', 'fgts', 'ti', 'trp', 'daf', 'iof', 'vn', 'os'])
const NOMES = { ribas: 'Ribas', truckpag: 'TruckPag', paccar: 'PACCAR' }
export const titulo = (s) => {
  const t = String(s || '').trim().toLowerCase().replace(/[a-zà-ú]+/g, w => NOMES[w] || (SIGLAS.has(w) ? w.toUpperCase() : w))
  return t.charAt(0).toUpperCase() + t.slice(1)
}
export const GRUPOS = [
  { id: 'VEI', rotulo: 'Veículos' },
  { id: 'POS', rotulo: 'Pós-venda' },
  { id: 'ADM', rotulo: 'Administrativo' },
]

// ── tipo da conta (para abrir os departamentos de peças e serviços)
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
const dominioDe = (d) => /MAO DE OBRA|SERVICO/.test(d) ? 'MO' : /PECA|CMV|TRP|INTERNA|COMBUST|ACESS|PNEU|ORIGINA|GENUIN/.test(d) ? 'PEC' : null
const ORD_PEC = ['originais', 'TRP', 'outras', 'seguradora', 'garantia']
const ORD_MO = ['geral', 'garantia', 'seguradora', 'cortesia', 'plano', 'truckpag']
const tipoDe = (d, cod) => {
  const dom = cod === 'MO' ? 'MO' : dominioDe(d) // MO oficina só tem serviços
  if (dom === 'PEC') return { dom, cat: /ORIGINA|GENUIN/.test(d) ? 'originais' : /TRP/.test(d) ? 'TRP' : /SEGURADORA/.test(d) ? 'seguradora' : /GARANTIA/.test(d) ? 'garantia' : 'outras' }
  if (dom === 'MO') {
    const cat = /GARANTIA/.test(d) ? 'garantia' : /SEGURADORA/.test(d) ? 'seguradora' : cod === 'FP' ? 'geral'
      : /TRUCKPAG/.test(d) ? 'truckpag' : /CORTESIA/.test(d) ? 'cortesia' : /PLANO DE MANUTEN/.test(d) ? 'plano' : 'geral'
    return { dom, cat }
  }
  return { dom: null, cat: null }
}
const ROT_MO = { geral: 'mecânica e outros', garantia: 'garantia', seguradora: 'seguradora', cortesia: 'cortesia DAF', plano: 'plano de manutenção DAF', truckpag: 'TruckPag' }
const rotuloTipo = (base, cod, dom, cat) => {
  if (cod === 'FP') return dom === 'PEC' ? `Funilaria – peças ${cat}` : cat === 'geral' ? 'Funilaria – mão de obra' : `Funilaria – MO ${cat}`
  return dom === 'PEC' ? `${base} – ${cat}` : `${base} – ${ROT_MO[cat]}`
}
const ordemTipo = (dom, cat) => dom === 'PEC' ? ORD_PEC.indexOf(cat) : 10 + ORD_MO.indexOf(cat)

// ── tipo das despesas financeiras (Resumo das despesas financeiras)
const TIPOS_FIN = [
  [/IOF.*FLOOR.*NOVO/, 'IOF floor plan – novos'], [/IOF.*FLOOR.*USADO/, 'IOF floor plan – usados'],
  [/FLOOR.*NOVO/, 'Juros floor plan – novos'], [/FLOOR.*USADO/, 'Juros floor plan – usados'], [/FLOOR/, 'Juros floor plan'],
  [/SUBSIDIO/, 'Subsídio de financiamento a clientes'], [/COLIGADA/, 'Juros de empréstimos de coligadas'],
  [/EMPREST|FINANCIAMENTO|CONTRATO/, 'Juros de empréstimos e financiamentos bancários'], [/\bIOF\b/, 'IOF – outros'],
  [/DESCONTO(?!S? OBTIDO)/, 'Descontos concedidos (terceiros, cortesia, garantia DAF)'], [/CARTO/, 'Taxas e comissões de cartões'],
  [/BANCARI|TARIFA/, 'Despesas e tarifas bancárias'], [/MULTA|JUROS.*(IMPOSTO|FORNECEDOR)/,'Multas e juros pagos (impostos e fornecedores)'],
]
export const ORDEM_TIPOS_FIN = TIPOS_FIN.map(t => t[1])
const tipoFin = (conta) => {
  const d = semAcento(conta?.descricao)
  const t = TIPOS_FIN.find(([re]) => re.test(d))
  return t ? t[1] : titulo(String(conta?.descricao || '(sem conta)').replace(/^\s*\(\s*[-+]\s*\)\s*/, ''))
}

const derivar = (b, campo) => {
  const rl = b.RB + b.DED, mc = rl + b.CU, contrib = mc + b.DESP
  switch (campo) {
    case 'RL': return rl
    case 'MC': return mc
    case 'CONTRIB': return contrib
    case 'RES': return contrib + b.FIN + b.NOP + b.IR
    default: return b[campo] || 0
  }
}
const vazio = () => ({ RB: 0, DED: 0, CU: 0, DESP: 0, FIN: 0, NOP: 0, IR: 0 })

export function montarAnalise({ fatos, visualPorId, meses }) {
  const noPeriodo = new Set(meses)
  const infoCentro = (id) => {
    const v = id ? visualPorId[id] : null
    const cod = v?.codigo || ''
    const i = ORDEM.indexOf(cod)
    const grupo = POS.includes(cod) ? 'POS' : (!v || ADM.includes(cod)) ? 'ADM' : 'VEI'
    return { cod, rotulo: cod === 'FP' ? 'Funilaria' : v ? titulo(v.descricao) : '(Sem centro de resultado)', grupo, sub: SUBGRUPOS[cod]?.id || '', ordem: i < 0 ? 40 : i }
  }

  // 1) fatos do período com medida; despesas que viram custo
  const pertence = []
  const paisCusto = new Set()
  for (const f of fatos) {
    if (!noPeriodo.has(f.mes) || f.dre?.tipo !== 'A') continue
    const med = medidaDe(f.dre.codigo_grupo)
    if (!med) continue
    pertence.push([f, med])
    if (med === 'CU' && f.conta?.conta_pai_id) paisCusto.add(f.conta.conta_pai_id)
  }
  const itens = pertence.map(([f, med]) => {
    const info = infoCentro(f.centro)
    let m = med
    if (med === 'DESP') {
      const cc = String(f.conta?.codigo || '')
      if ((SERVICO.includes(info.cod) && !cc.startsWith('3.4.2')) || (f.conta?.conta_pai_id && paisCusto.has(f.conta.conta_pai_id))) m = 'CU'
    }
    return { f, med: m, info, ck: f.centro || '__sem' }
  })

  // 2) subdivisões (tipo ou conta de receita) dos centros que abrem
  const subsDe = new Map() // ck → Map(sk → { key, rotulo, dom, cat, ordemSub })
  for (const it of itens) {
    if (it.med !== 'RB' || !it.f.conta) continue
    const cod = it.info.cod
    if (!POR_TIPO.includes(cod) && !POR_CONTA.includes(cod)) continue
    let sk, rot, dom = null, cat = null, os = 0
    if (POR_TIPO.includes(cod)) {
      ({ dom, cat } = tipoDe(semAcento(it.f.conta.descricao), cod))
      if (!dom) { dom = 'PEC'; cat = 'outras' }
      sk = it.ck + '|' + dom + ':' + cat; rot = rotuloTipo(it.info.rotulo, cod, dom, cat); os = ordemTipo(dom, cat)
    } else {
      rot = titulo(it.f.conta.descricao); sk = it.ck + '|' + rot; os = 0
    }
    if (!subsDe.has(it.ck)) subsDe.set(it.ck, new Map())
    const m = subsDe.get(it.ck)
    if (!m.has(sk)) m.set(sk, { key: sk, rotulo: rot, dom, cat, ordemSub: os, conta: it.f.conta.codigo })
  }
  for (const [ck, m] of [...subsDe]) if (m.size <= 1) subsDe.delete(ck) // um tipo só: fica a linha do centro

  const deps = new Map()
  const val = new Map() // key|t|mes → medidas base
  const registrar = (key, info, rotulo, ordemSub = -1, conta = '') => { if (!deps.has(key)) deps.set(key, { key, rotulo, grupo: info.grupo, sub: info.sub, cod: info.cod, ordem: info.ordem, ordemSub, conta }) }
  const somar = (key, t, mes, med, v) => {
    const k = key + '|' + t + '|' + mes
    if (!val.has(k)) val.set(k, vazio())
    val.get(k)[med] += v
  }
  const despConta = new Map() // rotulo → { rotulo, O, R } (despesas que ficam em despesas)
  const fin = new Map() // tipo|dep|t|mes → valor
  const finInfo = new Map() // tipo → { tipo, receita (definido depois), soma }
  const finDeps = new Map() // dep → { rotulo, ordem }

  // 3) lança: centros sem subdivisão direto; os demais ficam pendentes para o rateio
  const rbSub = new Map() // ck|t|mes → Map(sk → RB)
  const rbSubPer = new Map() // ck|t → Map(sk → RB) (reserva quando o mês não tem receita)
  const pend = []
  for (const it of itens) {
    const { f, med, info, ck } = it
    if (med === 'DESP' && f.conta) {
      const rot = titulo(String(f.conta.descricao || '').replace(/^\s*\(\s*-\s*\)\s*/, ''))
      const d = despConta.get(rot) || { rotulo: rot, O: 0, R: 0 }
      d[f.t] -= f.valor
      despConta.set(rot, d)
    }
    if (med === 'FIN') {
      const tipo = tipoFin(f.conta)
      const dep = info.grupo === 'ADM' ? 'Administrativo' : info.rotulo
      if (!finDeps.has(dep)) finDeps.set(dep, { rotulo: dep, ordem: info.grupo === 'ADM' ? 99 : info.ordem })
      const fi = finInfo.get(tipo) || { tipo, soma: 0 }
      fi.soma += f.valor
      finInfo.set(tipo, fi)
      const k = tipo + '|' + dep + '|' + f.t + '|' + f.mes
      fin.set(k, (fin.get(k) || 0) + f.valor)
    }
    const subs = subsDe.get(ck)
    if (!subs) { registrar(ck, info, info.rotulo); somar(ck, f.t, f.mes, med, f.valor); continue }
    if (med === 'RB' && f.conta) {
      const t = POR_TIPO.includes(info.cod) ? tipoDe(semAcento(f.conta.descricao), info.cod) : null
      const sk = t ? ck + '|' + (t.dom || 'PEC') + ':' + (t.dom ? t.cat : 'outras') : ck + '|' + titulo(f.conta.descricao)
      const s = subs.get(sk)
      registrar(sk, info, s.rotulo, s.ordemSub, s.conta)
      somar(sk, f.t, f.mes, 'RB', f.valor)
      for (const [mapa, k] of [[rbSub, ck + '|' + f.t + '|' + f.mes], [rbSubPer, ck + '|' + f.t]]) {
        if (!mapa.has(k)) mapa.set(k, new Map())
        mapa.get(k).set(sk, (mapa.get(k).get(sk) || 0) + f.valor)
      }
      continue
    }
    pend.push(it)
  }
  // 4) rateio: tipo da conta quando existe; senão, pela receita bruta do mês (do domínio da conta, se houver)
  for (const { f, med, info, ck } of pend) {
    const subs = subsDe.get(ck)
    let alvo = null
    if (POR_TIPO.includes(info.cod) && ['DED', 'CU'].includes(med) && f.conta) {
      const d = semAcento(f.conta.descricao)
      // só vai direto ao tipo quando a conta é de peças/serviço (ex.: "NTI - cortesia" é rateada)
      const t = dominioDe(d) ? tipoDe(d, info.cod) : { dom: null, cat: null }
      const dom = t.dom || (SERVICO.includes(info.cod) && med === 'CU' ? 'MO' : null)
      // "mecânica e outros" / "mão de obra" (sem tipo) não recebe direto: rateia entre os serviços
      if (t.dom && !(t.dom === 'MO' && t.cat === 'geral') && subs.has(ck + '|' + t.dom + ':' + t.cat)) alvo = [ck + '|' + t.dom + ':' + t.cat]
      else if (dom) { const doDom = [...subs.values()].filter(s => s.dom === dom).map(s => s.key); if (doDom.length) alvo = doDom }
    }
    const pesos = (mapa, k) => { const m = mapa.get(k); if (!m) return null; const lista = [...m].filter(([sk]) => !alvo || alvo.includes(sk)); const tot = lista.reduce((s, [, v]) => s + v, 0); return tot ? lista.map(([sk, v]) => [sk, v / tot]) : null }
    let partes = alvo && alvo.length === 1 ? [[alvo[0], 1]] : (pesos(rbSub, ck + '|' + f.t + '|' + f.mes) || pesos(rbSubPer, ck + '|' + f.t) || pesos(rbSubPer, ck + '|' + (f.t === 'R' ? 'O' : 'R')))
    if (!partes) { registrar(ck, info, info.rotulo); somar(ck, f.t, f.mes, med, f.valor); continue }
    for (const [sk, p] of partes) { const s = subs.get(sk); registrar(sk, info, s.rotulo, s.ordemSub, s.conta); somar(sk, f.t, f.mes, med, f.valor * p) }
  }

  const lista = [...deps.values()].sort((a, b) => a.ordem - b.ordem || a.ordemSub - b.ordemSub || a.conta.localeCompare(b.conta, 'pt-BR', { numeric: true }) || a.rotulo.localeCompare(b.rotulo, 'pt-BR'))
  // soma de um campo para um conjunto de departamentos, medida (O|R) e meses (com memória: as tabelas repetem pedidos)
  const memo = new Map()
  const soma = (keys, t, ms, campo) => {
    const ck = keys.join(',') + '#' + t + '#' + ms.join(',') + '#' + campo
    const ja = memo.get(ck)
    if (ja !== undefined) return ja
    let s = 0
    for (const key of keys) for (const m of ms) { const b = val.get(key + '|' + t + '|' + m); if (b) s += derivar(b, campo) }
    memo.set(ck, s)
    return s
  }
  const doGrupo = (g) => lista.filter(d => d.grupo === g).map(d => d.key)

  // financeiro: tipos de despesa (saldo devedor no período) e de receita (saldo credor)
  const tiposFin = [...finInfo.values()].map(x => ({ tipo: x.tipo, receita: x.soma > 0 }))
  const ordFin = (a) => { const i = ORDEM_TIPOS_FIN.indexOf(a.tipo); return i < 0 ? 100 : i }
  tiposFin.sort((a, b) => ordFin(a) - ordFin(b) || a.tipo.localeCompare(b.tipo, 'pt-BR'))
  const depsFin = [...finDeps.values()].sort((a, b) => a.ordem - b.ordem).map(d => d.rotulo)
  const finSoma = (tipos, depsSel, t, ms) => { let s = 0; for (const tp of tipos) for (const d of depsSel) for (const m of ms) s += fin.get(tp + '|' + d + '|' + t + '|' + m) || 0; return s }

  return { deps: lista, soma, doGrupo, todos: lista.map(d => d.key), despConta: [...despConta.values()], tiposFin, depsFin, finSoma }
}
