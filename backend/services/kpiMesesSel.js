/**
 * "Total selecionado" das Matrizes de KPIs (27/12/2026, pedido do usuário): na visão Mensal o usuário marca vários
 * meses (ex.: Nov + Dez) e a coluna 'sel' traz a conta EXATA desses meses juntos — feita no backend, do mesmo jeito
 * que os trimestres (q1..q4), não como soma/média das colunas da tela.
 *
 * A tela manda ?meses=11,12 (só com 2 ou mais meses). O middleware da rota /api/kpi guarda os meses no contexto do
 * pedido (AsyncLocalStorage): cada serviço que monta períodos lê mesesSelAtual() e acrescenta 'sel' aos trimestres,
 * sem mudar a assinatura das funções. cacheSwr e as bases guardadas do Bloco 3 põem chaveSel() na chave, então o
 * resultado com 'sel' nunca se mistura com o sem.
 *
 * Serviços que contam por intervalo de datas (Possibilidades, Produtividade…) só fazem 'sel' com meses SEGUIDOS
 * (intervaloSel); meses salteados (Jan + Mar) ficam sem valor neles.
 */
import { AsyncLocalStorage } from 'node:async_hooks'

const _ctx = new AsyncLocalStorage()

export function mesesSelDe(param) {
  const lista = [...new Set(String(param ?? '').split(',').map(x => parseInt(x, 10)).filter(m => m >= 1 && m <= 12))].sort((a, b) => a - b)
  return lista.length > 1 ? lista : null
}

/** Roda fn com os meses do "Total selecionado" no contexto (null = sem a coluna). */
export const comMesesSel = (meses, fn) => _ctx.run({ meses: meses?.length ? meses : null }, fn)

/** Meses do pedido atual ([11, 12]) ou null. */
export const mesesSelAtual = () => _ctx.getStore()?.meses || null

/** Sem o "Total selecionado" (cálculos de base que não dependem do período escolhido). */
export const semMesesSel = (fn) => _ctx.run({ meses: null }, fn)

/** Trimestres + 'sel' (quando houver): { q1: [1,2,3], …, sel: [11,12] }. meses = os do pedido, se não vier. */
export function periodosComSel(quarters, meses = mesesSelAtual()) {
  if (!meses?.length) return quarters
  const exemplo = Object.values(quarters)[0]?.[0]
  // Trimestres em 'm01' (texto) ou 1 (número): 'sel' no mesmo formato.
  return { ...quarters, sel: typeof exemplo === 'string' ? meses.map(m => `m${String(m).padStart(2, '0')}`) : meses }
}

/** Meses seguidos? → [primeiro, último]; senão null (serviços por intervalo de datas). */
export function intervaloSel(meses = mesesSelAtual()) {
  if (!meses?.length) return null
  for (let i = 1; i < meses.length; i++) if (meses[i] !== meses[i - 1] + 1) return null
  return [meses[0], meses[meses.length - 1]]
}

/** Chave estável para caches: '' sem seleção; '|sel=11,12' com seleção. */
export const chaveSel = (meses = mesesSelAtual()) => (meses?.length ? `|sel=${meses.join(',')}` : '')

/** ['sel'] quando o pedido tem "Total selecionado"; senão [] — para as listas de períodos. */
export const periodoSelExtra = () => (mesesSelAtual() ? ['sel'] : [])
