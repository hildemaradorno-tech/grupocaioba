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

// 2 casas, como aparece na tela: 99,996% é lido (e pago) como 100,00%.
const arredondar = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10000) / 10000 : null)
export const blocoAtingido = (v) => v != null && v >= MINIMO_BLOCOS

const semResultado = (linhas) => linhas.filter((l) => l.peso > 0 && l.contrib === null).map((l) => l.nome)

// → { b1, b2, faltam1, faltam2 } (fração; null = sem resultado na Matriz). Falha de leitura lança erro:
// nunca vira 0%, para não deixar de pagar por falta de resposta.
export async function lerBlocosDaLoja({ ano, meses, empresaErp, forcar = false }) {
  const year = Number(ano)
  const p = periodoMatriz(meses)
  const params = {
    year,
    ...(empresaErp ? { empresas: empresaErp } : {}),
    ...(p === 'sel' ? { meses: meses.join(',') } : {}),
    ...(forcar ? { _forceReload: true } : {}),
  }
  const [r1, r2, planilha, metas, pesos1, pesos2] = await Promise.all([
    fetchBloco1Dre(params), fetchBloco2PosVenda(params), fetchBloco2SemMock({ year }),
    fetchMetasOperacional(year), fetchPesos(PESOS_BLOCO1, year), fetchPesos(PESOS_BLOCO2, year),
  ])
  if (!r1?.data || r1.source === 'mock') throw new Error('o Bloco 1 da Matriz de KPIs não respondeu')
  if (!r2?.data || r2.source === 'mock') throw new Error('o Bloco 2 da Matriz de KPIs não respondeu')
  if (!Object.keys(pesos1 || {}).length || !Object.keys(pesos2 || {}).length) throw new Error(`os pesos dos Blocos 1 e 2 de ${year} não foram encontrados`)

  const linhas1 = montarLinhasBloco1(r1.data, pesos1)
  const linhas2 = montarLinhasBloco2({ rawRows: planilha?.data, metasAprovadas: metas, pesosGravados: pesos2, dadosPv: r2.data })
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
