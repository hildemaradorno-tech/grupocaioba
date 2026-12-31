// Contas do BI Pesquisa NPS DAF (30/12/2026), conferidas com o site da DAF: NPS de jan a dez/2026 (Q.1, Q.2, Q.14).
const parte = (n, total) => (total ? (100 * n) / total : null)

// NPS = % de notas 9 e 10 − % de notas 0 a 6. Resposta sem nota não entra.
export function npsDe(lista, campo) {
  const notas = lista.map(e => e[campo]).filter(n => n !== null && n !== undefined)
  const pro = notas.filter(n => n >= 9).length, det = notas.filter(n => n <= 6).length, base = notas.length
  return { base, promotores: parte(pro, base), neutros: parte(base - pro - det, base), detratores: parte(det, base), nps: parte(pro - det, base) }
}

// % de "Sim" sobre todas as respostas ("Não sabe / Não lembra" conta na base).
export function pctSim(lista, campo) {
  const resp = lista.filter(e => e[campo])
  return parte(resp.filter(e => e[campo] === 'sim').length, resp.length)
}

export function redFlagsDe(lista) {
  const casos = lista.filter(e => e.redFlag).length
  return { casos, total: lista.length, pct: parte(casos, lista.length) }
}

// Coluna "Red Flag" do arquivo → status do gráfico.
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
export function classificarStatus(texto) {
  const s = semAcento(texto), atraso = s.includes('atraso')
  if (s.includes('esperando')) return 'esperando'
  if (s.includes('reprovado')) return atraso ? 'reprovadoAtraso' : 'reprovado'
  if (s.includes('aprovado')) return atraso ? 'aprovadoAtraso' : 'finalizados'
  if (s.includes('nao tratado')) return 'naoTratado'
  if (s.includes('tratado')) return 'tratadoAtraso'
  if (s.includes('andamento')) return atraso ? 'andamentoAtraso' : 'andamento'
  if (s.includes('finalizado')) return 'finalizados'
  if (s.includes('pendente')) return 'pendente'
  return 'outros'
}

// % de cada status sobre os Red Flags do mês. Sem Red Flag no mês = 0%.
export function statusRedFlags(lista) {
  const c = {}
  const casos = lista.filter(e => e.redFlag)
  for (const e of casos) { const k = classificarStatus(e.redFlag); c[k] = (c[k] || 0) + 1 }
  const pct = (n) => (casos.length ? (100 * n) / casos.length : 0)
  const r = {}
  for (const k of ['pendente', 'andamento', 'finalizados', 'naoTratado', 'andamentoAtraso', 'aprovadoAtraso', 'reprovadoAtraso']) r[k] = pct(c[k] || 0)
  r.aprovados = pct((c.finalizados || 0) + (c.aprovadoAtraso || 0))
  return r
}
