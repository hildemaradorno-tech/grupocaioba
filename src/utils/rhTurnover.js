// BI › Indicadores de RH — conta do Turnover. A mesma de backend/services/rhTurnover.js (Matrizes de KPIs):
// mudou aqui, mude lá.
//   Turnover do mês = ((admissões + desligamentos) ÷ 2) ÷ média de pessoas no mês × 100
//   média de pessoas = (ativos no início + ativos no fim do mês) ÷ 2 · mês atual = até hoje
//   Vários meses = média mensal: Σ((adm + desl) ÷ 2) ÷ Σ(média de pessoas)
// Cada funcionário: { admissao: 'AAAA-MM-DD', desligamento: 'AAAA-MM-DD' | null }.

const fimDoMes = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10)
export const hojeIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Desligamento antes da admissão (erro de cadastro) conta como no dia da admissão.
const dataDesligamento = (e) => (e.desligamento ? (e.desligamento >= e.admissao ? e.desligamento : e.admissao) : null)

export function limitesDoMes(ano, mes) {
  const ini = `${ano}-${String(mes).padStart(2, '0')}-01`
  const hoje = hojeIso()
  if (ini > hoje) return null
  const fim = fimDoMes(ano, mes) < hoje ? fimDoMes(ano, mes) : hoje
  return { ini, fim }
}

/** { inicio, fim, admissoes, desligamentos, media, turnover } do mês; null se o mês ainda não começou. */
export function movimentoDoMes(lista, ano, mes) {
  const lim = limitesDoMes(ano, mes)
  if (!lim) return null
  const { ini, fim } = lim
  let inicio = 0, ativosFim = 0, admissoes = 0, desligamentos = 0
  for (const e of lista) {
    const a = e.admissao
    if (!a) continue
    const d = dataDesligamento(e)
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

/** Ativo numa data (admitido até ela e não desligado até ela). */
export const ativoEm = (e, data) => !!e.admissao && e.admissao <= data && !(dataDesligamento(e) && dataDesligamento(e) <= data)
