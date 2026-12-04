// Motor da aba "Análise de Resultado" (modelo do relatório "Análise de Resultado — Orçado x Realizado" da Diretoria).
// Usa os mesmos fatos da DRE (montarFatos): { t: 'R'|'O', mes, dre, centro (cr_visual_id), conta, valor }.
//  • Departamento = Centro de Resultado (visual). Grupos: Veículos, Pós-venda (Peças balcão/oficina, MO, Funilaria, Pós-vendas)
//    e Administrativo (Administrativo, Diretoria, Financeiro e sem centro) — este fica fora das tabelas de receita/margem.
//  • Centros de comissões (Consórcio, Comissões de vendas) abrem por conta de receita (Comissões de consórcio, de
//    financiamento, seguros…); deduções, impostos, custos e despesas desses centros são rateados pela receita bruta do mês.
//  • Medidas (sinal do Razão): RB = Cód. 1 · DED = 2+3 · CU = 6 · DESP = 10+11 · FIN = 14 · NOP = 15 · IR = 18+19.
//    RL = RB+DED · MB = RL+CU · CONTRIB = MB+DESP (contribuição do departamento) · RES = CONTRIB+FIN+NOP+IR.

const POS = ['PC', 'OF', 'MO', 'FP', 'PV']
const ADM = ['ADM', 'DIR', 'FI']
const ORDEM = ['VN', 'VU', 'CN', 'CU', 'IN', 'IU', 'VD', 'VI', 'CS', 'CV', 'OR', 'PS', ...POS, ...ADM]
const DIVIDIR = ['CS', 'CV']
const MEDIDAS = { RB: [1], DED: [2, 3], CU: [6], DESP: [10, 11], FIN: [14], NOP: [15], IR: [18, 19] }
const medidaDe = (g) => Object.keys(MEDIDAS).find(k => MEDIDAS[k].includes(g))

const SIGLAS = new Set(['mo', 'pj', 'pf', 'iss', 'pis', 'icms', 'ipva', 'ir', 'irpj', 'csll', 'inss', 'fgts', 'ti'])
export const titulo = (s) => {
  const t = String(s || '').trim().toLowerCase().replace(/[a-zà-ú]+/g, w => SIGLAS.has(w) ? w.toUpperCase() : w)
  return t.charAt(0).toUpperCase() + t.slice(1)
}
export const GRUPOS = [
  { id: 'VEI', rotulo: 'Veículos' },
  { id: 'POS', rotulo: 'Pós-venda' },
  { id: 'ADM', rotulo: 'Administrativo' },
]

const derivar = (b, campo) => {
  const rl = b.RB + b.DED, mb = rl + b.CU, contrib = mb + b.DESP
  switch (campo) {
    case 'RL': return rl
    case 'MB': return mb
    case 'CONTRIB': return contrib
    case 'RES': return contrib + b.FIN + b.NOP + b.IR
    default: return b[campo] || 0
  }
}
const vazio = () => ({ RB: 0, DED: 0, CU: 0, DESP: 0, FIN: 0, NOP: 0, IR: 0 })

export function montarAnalise({ fatos, visualPorId, meses }) {
  const noPeriodo = new Set(meses)
  const deps = new Map() // key → { key, rotulo, grupo, ordem, sub }
  const val = new Map() // key|t|mes → medidas base
  const pend = new Map() // centro|t|mes → { centro, t, mes, subs: Map(key → RB), outros }

  const infoCentro = (id) => {
    const v = id ? visualPorId[id] : null
    const cod = v?.codigo || ''
    const i = ORDEM.indexOf(cod)
    return { cod, rotulo: v ? titulo(v.descricao) : '(Sem centro de resultado)', grupo: POS.includes(cod) ? 'POS' : (!v || ADM.includes(cod)) ? 'ADM' : 'VEI', ordem: i < 0 ? 40 : i }
  }
  const registrar = (key, info, rotulo, sub) => { if (!deps.has(key)) deps.set(key, { key, rotulo, grupo: info.grupo, ordem: info.ordem, sub: sub || '' }) }
  const somar = (key, t, mes, med, v) => {
    const k = key + '|' + t + '|' + mes
    if (!val.has(k)) val.set(k, vazio())
    val.get(k)[med] += v
  }

  for (const f of fatos) {
    if (!noPeriodo.has(f.mes) || f.dre?.tipo !== 'A') continue
    const med = medidaDe(f.dre.codigo_grupo)
    if (!med) continue
    const info = infoCentro(f.centro)
    const ck = f.centro || '__sem'
    if (DIVIDIR.includes(info.cod)) {
      const pk = ck + '|' + f.t + '|' + f.mes
      if (!pend.has(pk)) pend.set(pk, { ck, info, t: f.t, mes: f.mes, subs: new Map(), outros: vazio() })
      const p = pend.get(pk)
      if (med === 'RB' && f.conta) {
        const rot = titulo(f.conta.descricao)
        const sk = ck + '|' + rot
        registrar(sk, info, rot, f.conta.codigo)
        somar(sk, f.t, f.mes, 'RB', f.valor)
        p.subs.set(sk, (p.subs.get(sk) || 0) + f.valor)
      } else p.outros[med] += f.valor
      continue
    }
    registrar(ck, info, info.rotulo)
    somar(ck, f.t, f.mes, med, f.valor)
  }
  // Rateio das demais medidas dos centros de comissões pela receita bruta de cada conta no mês.
  for (const p of pend.values()) {
    const total = [...p.subs.values()].reduce((s, v) => s + v, 0)
    for (const med of Object.keys(p.outros)) {
      const v = p.outros[med]
      if (!v) continue
      if (total) for (const [sk, rb] of p.subs) somar(sk, p.t, p.mes, med, v * (rb / total))
      else { registrar(p.ck, p.info, p.info.rotulo); somar(p.ck, p.t, p.mes, med, v) }
    }
  }

  const lista = [...deps.values()].sort((a, b) => a.ordem - b.ordem || a.sub.localeCompare(b.sub, 'pt-BR', { numeric: true }) || a.rotulo.localeCompare(b.rotulo, 'pt-BR'))
  // soma de um campo para um conjunto de departamentos, medida (O|R) e meses
  // (memória: as tabelas pedem a mesma soma várias vezes)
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
  return { deps: lista, soma, doGrupo, todos: lista.map(d => d.key) }
}

// Despesas por conta analítica (para "maiores aumentos"): { rotulo, O, R } em valor positivo.
export function despesasPorConta({ fatos, meses }) {
  const noPeriodo = new Set(meses)
  const m = new Map()
  for (const f of fatos) {
    if (!noPeriodo.has(f.mes) || f.dre?.tipo !== 'A' || medidaDe(f.dre.codigo_grupo) !== 'DESP' || !f.conta) continue
    const rot = titulo(String(f.conta.descricao || '').replace(/^\s*\(\s*-\s*\)\s*/, ''))
    const it = m.get(rot) || { rotulo: rot, O: 0, R: 0 }
    it[f.t] -= f.valor
    m.set(rot, it)
  }
  return [...m.values()]
}
