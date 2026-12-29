import { fetchBloco1Dre, fetchBloco2PosVenda, fetchMetasOperacional, fetchPesos } from '../../services/kpiService'
import { montarLinhasBloco1, totalBloco1, detalheBloco1, BLOCO_PESOS as PESOS_BLOCO1 } from '../kpi/KpiIndicadoresCorporativos'
import { montarLinhasBloco2, totalAreaBloco2, detalheAreaBloco2, fetchBloco2SemMock, BLOCO_PESOS as PESOS_BLOCO2 } from '../kpi/KpiIndicadoresOperacionais'
import { definirMesesSelecionados, mesesSelecionados } from '../../utils/kpiPeriods'

// Blocos 1 e 2 no Pagamento da Campanha (regra definida pelo usuário em 28/12/2026):
//   - tudo ou nada: o bloco com 100% ou mais no período paga a parte inteira dele na Meta; abaixo, nada;
//   - resultado da LOJA da pessoa, com o período de pagamento inteiro (trimestre fechado = uma % só);
//   - mês em que a pessoa não libera o Bloco 3 (atingimento mínimo ou Mês zerado) também não paga 1 e 2.
// Os números são os totais da própria Matriz DAF (mesmas funções da aba Resultados), sem conta nova.
export const MINIMO_BLOCOS = 1
const AREA_SERVICOS = 'Pós Venda'

// Coluna da Matriz que corresponde aos meses do período de pagamento.
export function periodoMatriz(meses) {
  if (meses.length === 1) return `m${String(meses[0]).padStart(2, '0')}`
  if (meses.length === 3 && meses[0] % 3 === 1) return `q${Math.ceil(meses[0] / 3)}`
  return 'sel' // bimestre: "Total selecionado" (conta exata no backend)
}

// Links da Matriz DAF no bloco de onde vem a %, já com o ano, o período de pagamento e a loja (abrem em outra aba).
export function linksMatrizBlocos({ ano, meses, empresaErp }) {
  const p = periodoMatriz(meses)
  const link = (extra) => `/kpi/matriz?${new URLSearchParams({ ...extra, ano: String(ano),
    periodo: p === 'sel' ? meses.map((m) => `m${String(m).padStart(2, '0')}`).join(',') : p, ...(empresaErp ? { empresas: empresaErp } : {}) })}`
  return [
    { rotulo: 'Bloco 1 - Corporativo', perm: 'kpi/bloco1-corporativo', url: link({ aba: 'bloco1' }) },
    { rotulo: 'Bloco 2 - Departamental', perm: 'kpi/bloco2-operacional', url: link({ aba: 'bloco2', area: AREA_SERVICOS }) },
  ]
}

// 2 casas, como aparece na tela: 99,996% é lido (e pago) como 100,00%.
const arredondar = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10000) / 10000 : null)
export const blocoAtingido = (v) => v != null && v >= MINIMO_BLOCOS

const semResultado = (linhas) => linhas.filter((l) => l.peso > 0 && l.contrib === null).map((l) => l.nome)

// Linhas dos Blocos pedidos ([1], [2] ou [1, 2]) da loja no ano. Falha de leitura lança erro: nunca vira 0%, para não
// deixar de pagar por falta de resposta. mesesSel: meses da coluna 'sel' (null = não precisa dela).
async function lerLinhas({ blocos, year, empresaErp, mesesSel, forcar }) {
  const params = {
    year,
    ...(empresaErp ? { empresas: empresaErp } : {}),
    ...(mesesSel ? { meses: mesesSel.join(',') } : {}),
    ...(forcar ? { _forceReload: true } : {}),
  }
  const semPesos = (p) => { if (!Object.keys(p || {}).length) throw new Error(`os pesos dos Blocos 1 e 2 de ${year} não foram encontrados`) }
  const ler1 = async () => {
    const [r1, pesos1] = await Promise.all([fetchBloco1Dre(params), fetchPesos(PESOS_BLOCO1, year)])
    if (!r1?.data || r1.source === 'mock') throw new Error('o Bloco 1 da Matriz de KPIs não respondeu')
    semPesos(pesos1)
    return montarLinhasBloco1(r1.data, pesos1)
  }
  const ler2 = async () => {
    const [r2, planilha, metas, pesos2] = await Promise.all([fetchBloco2PosVenda(params), fetchBloco2SemMock({ year }), fetchMetasOperacional(year), fetchPesos(PESOS_BLOCO2, year)])
    if (!r2?.data || r2.source === 'mock') throw new Error('o Bloco 2 da Matriz de KPIs não respondeu')
    semPesos(pesos2)
    return montarLinhasBloco2({ rawRows: planilha?.data, metasAprovadas: metas, pesosGravados: pesos2, dadosPv: r2.data })
  }
  return Promise.all([blocos.includes(1) ? ler1() : null, blocos.includes(2) ? ler2() : null])
}

// ── Modelo por Categoria (29/12/2026): os Blocos 1 e 2 como quadros da regra ──
export const BLOCOS_QUADRO = { 'BLOCO 1': 1, 'BLOCO 2': 2 }
export const TOTAL_DO_BLOCO = 'RESULTADO TOTAL DO BLOCO'
const detalheDoBloco = (bloco, linhas, p, year) => (bloco === 1 ? detalheBloco1(linhas, p, year) : detalheAreaBloco2(linhas, AREA_SERVICOS, p, year))
// Indicadores para escolher na regra: o total do bloco e cada linha dele, com os nomes da Matriz.
export function indicadoresDoBloco(quadro, year) {
  const bloco = BLOCOS_QUADRO[quadro]
  const linhas = bloco === 1 ? montarLinhasBloco1(null, {}) : montarLinhasBloco2({ rawRows: [], metasAprovadas: null, pesosGravados: {}, dadosPv: null })
  return [TOTAL_DO_BLOCO, ...detalheDoBloco(bloco, linhas, 'fy', year).map((l) => l.nome)]
}
// Bloco no formato dos quadros da Matriz: { kpis: [{ indicador, metrica, orientacao, [coluna]: { meta, realizado, atingimento } }] }.
// O atingimento é o da própria Matriz. O total entra como % com meta de 100%.
export async function lerQuadroDoBloco({ quadro, year, empresaErp, colunas, mesesSel = null, forcar = false }) {
  const bloco = BLOCOS_QUADRO[quadro]
  const [l1, l2] = await lerLinhas({ blocos: [bloco], year, empresaErp, mesesSel, forcar })
  const linhas = bloco === 1 ? l1 : l2
  const antes = mesesSelecionados()
  try {
    if (mesesSel) definirMesesSelecionados(mesesSel.map((m) => `m${String(m).padStart(2, '0')}`))
    const kpis = new Map()
    for (const p of colunas) {
      const total = arredondar(bloco === 1 ? totalBloco1(linhas, p, year) : totalAreaBloco2(linhas, AREA_SERVICOS, p, year))
      const itens = [{ nome: TOTAL_DO_BLOCO, metrica: '%', orientacao: '>', meta: 100, realizado: total == null ? null : total * 100, ating: total }, ...detalheDoBloco(bloco, linhas, p, year)]
      for (const l of itens) {
        const k = kpis.get(l.nome) || kpis.set(l.nome, { indicador: l.nome, metrica: l.metrica, orientacao: l.orientacao }).get(l.nome)
        k[p] = { meta: l.meta, realizado: l.realizado, atingimento: l.ating }
      }
    }
    return { kpis: [...kpis.values()] }
  } finally {
    if (mesesSel) definirMesesSelecionados(antes)
  }
}

// → { b1, b2, faltam1, faltam2 } (fração; null = sem resultado na Matriz).
export async function lerBlocosDaLoja({ ano, meses, empresaErp, forcar = false }) {
  const year = Number(ano)
  const p = periodoMatriz(meses)
  const [linhas1, linhas2] = await lerLinhas({ blocos: [1, 2], year, empresaErp, mesesSel: p === 'sel' ? meses : null, forcar })
  // O peso da coluna 'sel' usa os meses marcados na Matriz: troca só durante a conta e devolve.
  const antes = mesesSelecionados()
  try {
    if (p === 'sel') definirMesesSelecionados(meses.map((m) => `m${String(m).padStart(2, '0')}`))
    return {
      b1: arredondar(totalBloco1(linhas1, p, year)),
      b2: arredondar(totalAreaBloco2(linhas2, AREA_SERVICOS, p, year)),
      faltam1: semResultado(detalheBloco1(linhas1, p, year)),
      faltam2: semResultado(detalheAreaBloco2(linhas2, AREA_SERVICOS, p, year)),
    }
  } finally {
    if (p === 'sel') definirMesesSelecionados(antes)
  }
}
