// Campanhas de Pós-Vendas — Modelo por Categoria (28/12/2026). Cálculo puro, sem estado.
// Atingimento (realizado ÷ meta) de um indicador da Matriz de KPIs define a categoria, que paga um valor em R$.
import { calcAtingimentoMatriz } from './campanhaPosVenda'

// Da menor para a maior.
export const CATEGORIAS = [
  { k: 'bronze', nome: 'Bronze', cls: 'bg-orange-100 text-orange-900 border-orange-300' },
  { k: 'prata', nome: 'Prata', cls: 'bg-slate-200 text-slate-800 border-slate-400' },
  { k: 'ouro', nome: 'Ouro', cls: 'bg-yellow-100 text-yellow-900 border-yellow-400' },
  { k: 'diamante', nome: 'Diamante', cls: 'bg-cyan-100 text-cyan-900 border-cyan-400' },
]
export const CATEGORIAS_INICIAIS = {
  bronze: { min: 0.8, valor: null }, prata: { min: 0.9, valor: null }, ouro: { min: 1, valor: null }, diamante: { min: 1.1, valor: null },
}

export const PERIODOS_APURACAO = [
  { k: 'mensal', label: 'Por mês', meses: 1 },
  { k: 'bimestral', label: 'Por bimestre (jan/fev, mar/abr…)', meses: 2 },
  { k: 'trimestral', label: 'Por trimestre (jan a mar, abr a jun…)', meses: 3 },
  { k: 'vigencia', label: 'Uma vez só, pela campanha inteira', meses: 12 },
]

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const p2 = (n) => String(n).padStart(2, '0')

/**
 * Períodos de apuração da campanha, só com os meses dentro da vigência (bimestre e trimestre seguem o calendário).
 * chave = coluna da Matriz: 'm10' (um mês), 'q4' (trimestre cheio), 'fy' (ano cheio) ou 'sel' (meses pedidos à parte).
 * Sem mês de fim: vai até dezembro do ano atual (ou do ano de início, se for depois).
 */
export function periodosDaCampanha(cadastro, hoje = new Date()) {
  const inicio = cadastro.vigencia_inicio.slice(0, 7)
  const fim = cadastro.vigencia_fim?.slice(0, 7) || `${Math.max(Number(inicio.slice(0, 4)), hoje.getFullYear())}-12`
  const tamanho = PERIODOS_APURACAO.find((p) => p.k === cadastro.periodo_apuracao)?.meses || 1
  const hojeTxt = `${hoje.getFullYear()}-${p2(hoje.getMonth() + 1)}`
  const out = []
  for (let ano = Number(inicio.slice(0, 4)); ano <= Number(fim.slice(0, 4)); ano++) {
    for (let m0 = 1; m0 <= 12; m0 += tamanho) {
      const meses = Array.from({ length: tamanho }, (_, i) => m0 + i).filter((m) => `${ano}-${p2(m)}` >= inicio && `${ano}-${p2(m)}` <= fim)
      if (!meses.length) continue
      const de = meses[0], ate = meses[meses.length - 1]
      const chave = meses.length === 1 ? `m${p2(de)}` : meses.length === 12 ? 'fy'
        : meses.length === 3 && de % 3 === 1 ? `q${Math.ceil(de / 3)}` : 'sel'
      const deTxt = `${ano}-${p2(de)}`, ateTxt = `${ano}-${p2(ate)}`
      out.push({
        id: `${ano}-${p2(de)}-${p2(ate)}`, ano, meses, chave,
        label: de === ate ? `${MESES_CURTOS[de - 1]}/${ano}` : `${MESES_CURTOS[de - 1]} a ${MESES_CURTOS[ate - 1]}/${ano}`,
        situacao: deTxt > hojeTxt ? 'futuro' : ateTxt < hojeTxt ? 'encerrado' : 'andamento',
      })
    }
  }
  return out
}

/** Maior categoria cuja % mínima foi alcançada; null = nenhuma. % com 2 casas, igual à que aparece na tela. */
export function categoriaDe(atingimento, categorias) {
  if (atingimento == null || Number.isNaN(atingimento)) return null
  const at = Math.round(atingimento * 10000) / 10000
  let melhor = null
  for (const c of CATEGORIAS) {
    const min = categorias?.[c.k]?.min
    if (min && at >= min) melhor = { ...c, min, valor: Number(categorias[c.k].valor) || 0 }
  }
  return melhor
}

/** { meta, realizado, atingimento, metrica } de um indicador do quadro no período; null = indicador não existe no quadro. */
export function valorDoIndicador(quadro, indicador, chave) {
  const kpi = quadro?.kpis?.find((x) => x.indicador === indicador)
  if (!kpi) return null
  const meta = kpi[chave]?.meta ?? null, realizado = kpi[chave]?.realizado ?? null
  return { meta, realizado, metrica: kpi.metrica, orientacao: kpi.orientacao, atingimento: calcAtingimentoMatriz(kpi.orientacao, meta, realizado) }
}

/** Erro das categorias da regra, ou null. Exige % crescente e valor em R$ em toda categoria usada. */
export function erroDasCategorias(categorias) {
  const usadas = CATEGORIAS.filter((c) => categorias?.[c.k]?.min)
  if (!usadas.length) return 'Informe a % de pelo menos uma categoria.'
  for (let i = 1; i < usadas.length; i++) {
    if (categorias[usadas[i].k].min <= categorias[usadas[i - 1].k].min) return `A % de ${usadas[i].nome} precisa ser maior que a de ${usadas[i - 1].nome}.`
  }
  const semValor = usadas.find((c) => !(categorias[c.k].valor > 0))
  return semValor ? `Informe o valor em R$ de ${semValor.nome}, ou apague a % para não usar essa categoria.` : null
}
