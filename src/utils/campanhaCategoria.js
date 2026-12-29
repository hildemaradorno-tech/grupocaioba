// Campanhas de Pós-Vendas — Modelo por Categoria (28/12/2026). Cálculo puro, sem estado.
// Atingimento (realizado ÷ meta) de um indicador da Matriz de KPIs define a categoria, que paga um valor em R$.
import { calcAtingimentoMatriz, semanasMatrizDoMes } from './campanhaPosVenda'
import { semanasDoMes } from './kpiPeriods'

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

// Os mesmos 8 períodos do Modelo por Peso. meses = tamanho; semanal e quinzenal dividem cada mês em semanas.
export const PERIODOS_APURACAO = [
  { k: 'semanal', label: 'Semanal', texto: 'As semanas são as mesmas da Matriz de KPIs.', meses: 1 },
  { k: 'quinzenal', label: 'Quinzenal', texto: 'A 1ª quinzena são as semanas 1 e 2 do mês; a 2ª, as demais. Vale a média da % da meta das semanas.', meses: 1 },
  { k: 'mensal', label: 'Mensal', meses: 1 },
  { k: 'bimestral', label: 'Bimestral', texto: 'Bimestres do calendário: jan/fev, mar/abr…', meses: 2 },
  { k: 'trimestral', label: 'Trimestral', texto: 'Trimestres do calendário: jan a mar, abr a jun…', meses: 3 },
  { k: 'quadrimestral', label: 'Quadrimestral', texto: 'Quadrimestres do calendário: jan a abr, mai a ago, set a dez.', meses: 4 },
  { k: 'semestral', label: 'Semestral', texto: 'Semestres do calendário: jan a jun, jul a dez.', meses: 6 },
  { k: 'anual', label: 'Anual', texto: 'Uma vez por ano, com todos os meses da campanha naquele ano juntos.', meses: 12 },
]

const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const p2 = (n) => String(n).padStart(2, '0')

/**
 * Períodos de apuração da campanha, só com os meses dentro da vigência (bimestre e trimestre seguem o calendário).
 * chave = coluna da Matriz: 'm10' (um mês), 'q4' (trimestre cheio), 'fy' (ano cheio) ou 'sel' (meses pedidos à parte).
 * Semanal e quinzenal: chave = null e semanas = [{ chave: 's48', rotulo: 'Sem 1' }] (colunas de semana da Matriz).
 * Sem mês de fim: vai até dezembro do ano atual (ou do ano de início, se for depois).
 */
export function periodosDaCampanha(cadastro, hoje = new Date()) {
  const inicio = cadastro.vigencia_inicio.slice(0, 7)
  const fim = cadastro.vigencia_fim?.slice(0, 7) || `${Math.max(Number(inicio.slice(0, 4)), hoje.getFullYear())}-12`
  const tamanho = PERIODOS_APURACAO.find((p) => p.k === cadastro.periodo_apuracao)?.meses || 1
  const hojeTxt = `${hoje.getFullYear()}-${p2(hoje.getMonth() + 1)}`
  const out = []
  if (['semanal', 'quinzenal'].includes(cadastro.periodo_apuracao)) return periodosPorSemana(inicio, fim, cadastro.periodo_apuracao === 'quinzenal', `${hojeTxt}-${p2(hoje.getDate())}`)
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

// Um período por semana (ou por quinzena: semanas 1 e 2 | demais) de cada mês da vigência.
function periodosPorSemana(inicio, fim, quinzenal, hojeDia) {
  const out = []
  let [ano, mes] = inicio.split('-').map(Number)
  for (; `${ano}-${p2(mes)}` <= fim; mes === 12 ? (ano += 1, mes = 1) : mes += 1) {
    const chaves = semanasMatrizDoMes(ano, mes)
    const semanas = semanasDoMes(ano, mes).map((s, i) => ({ ...s, chave: chaves[i], rotulo: `Sem ${i + 1}` }))
    const partes = quinzenal ? [semanas.slice(0, 2), semanas.slice(2)] : semanas.map((s) => [s])
    partes.filter((p) => p.length).forEach((p, i) => {
      const de = p[0].inicio, ate = p[p.length - 1].fim
      const am = `${ano}-${p2(mes)}`
      out.push({
        id: `${am}-${quinzenal ? 'qz' : 's'}${i + 1}`, ano, meses: [mes], chave: null, semanas: p.map(({ chave, rotulo }) => ({ chave, rotulo })),
        label: `${MESES_CURTOS[mes - 1]}/${ano} · ${quinzenal ? `${i + 1}ª quinzena` : `Sem ${i + 1}`} (${p2(de)} a ${p2(ate)})`,
        situacao: `${am}-${p2(de)}` > hojeDia ? 'futuro' : `${am}-${p2(ate)}` < hojeDia ? 'encerrado' : 'andamento',
      })
    })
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

/**
 * { meta, realizado, atingimento, metrica } de um indicador do quadro no período; null = indicador não existe no quadro.
 * Quinzena: atingimento = média da % da meta das semanas que têm valor; semanas = [{ rotulo, meta, realizado }].
 */
export function valorDoIndicador(quadro, indicador, periodo) {
  const kpi = quadro?.kpis?.find((x) => x.indicador === indicador)
  if (!kpi) return null
  const ler = (chave) => {
    const meta = kpi[chave]?.meta ?? null, realizado = kpi[chave]?.realizado ?? null
    return { meta, realizado, atingimento: kpi[chave]?.atingimento !== undefined ? kpi[chave].atingimento : calcAtingimentoMatriz(kpi.orientacao, meta, realizado) } // Blocos 1 e 2 já trazem o da Matriz
  }
  const comum = { metrica: kpi.metrica, orientacao: kpi.orientacao }
  if (!(periodo.semanas?.length > 1)) return { ...comum, ...ler(periodo.semanas?.[0]?.chave || periodo.chave) }
  const semanas = periodo.semanas.map((s) => ({ rotulo: s.rotulo, ...ler(s.chave) }))
  const ats = semanas.map((s) => s.atingimento).filter((x) => x != null)
  // meta e realizado aqui só dizem se existe algum valor (avisos "Sem meta" e "Sem resultado").
  return { ...comum, semanas, meta: semanas.find((s) => s.meta != null)?.meta ?? null, realizado: semanas.find((s) => s.realizado != null)?.realizado ?? null,
    atingimento: ats.length ? ats.reduce((a, b) => a + b, 0) / ats.length : null }
}

/**
 * Regra-chave: quem não alcança a 1ª categoria de um indicador marcado (ou ele está sem valor) não recebe nenhum bônus
 * da campanha no período. Devolve as linhas com bloqueio = [indicadores-chave não atingidos] (bônus zerado) e
 * aguardaChave = algum indicador-chave da pessoa ainda carregando.
 */
export function aplicarRegraChave(linhas) {
  const porPessoa = new Map()
  for (const l of linhas) {
    if (!l.regra.regra_chave) continue
    const p = porPessoa.get(l.pessoa.id) || { aguarda: false, falhou: [] }
    if (l.carregando) p.aguarda = true
    else if (!l.categoria) p.falhou.push(l.aviso ? `${l.regra.indicador} (${l.aviso.toLowerCase()})` : l.regra.indicador)
    porPessoa.set(l.pessoa.id, p)
  }
  return linhas.map((l) => {
    const p = porPessoa.get(l.pessoa.id)
    const bloqueio = p?.falhou || []
    return { ...l, bloqueio, aguardaChave: !!p?.aguarda && !bloqueio.length, bonus: bloqueio.length ? 0 : l.bonus }
  })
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
