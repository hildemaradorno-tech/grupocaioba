import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Landmark } from 'lucide-react'
import PeriodSelector, { usePeriodSelector, PeriodLegend } from '../../components/kpi/PeriodSelector'
import { sinalOrientacao } from '../../utils/kpiNomes'
import { getPeriodData, getPeriodLabel, M_PERIODS, WEEK_TO_MONTH } from '../../utils/kpiPeriods'
import { useKpiData } from '../../hooks/useKpiData'
import { fetchBloco1Dre, fetchPesos, salvarPesos } from '../../services/kpiService'
import { useKpiYear } from '../../context/KpiYearContext'
import { useAuth } from '../../context/AuthContext'
import { TotalPeso } from '../../components/kpi/PesoInput'
import { useEmpresasDaf } from '../../components/kpi/EmpresasDafSelector'
import { pesoDoPeriodo, totalPesoPeriodo, fmtPesoPct, TituloPeso, PesosMesModal } from '../../components/kpi/PesosMes'
import SeloSemIntegracao, { semIntegracao, semIntegracaoPorUltimo } from '../../components/kpi/SemIntegracao'

// Bloco 1 - Corporativo (23/12/2026, pedido do usuário): os números vêm do DRE Gerencial do sistema, de todas as
// empresas Trucks (o Bloco 1 é do grupo todo). Realizado = Livro Razão; Meta = Orçamento. Medidas iguais às da aba
// Análise de Resultado (backend/services/kpiAbsorcaoDre.js › getBloco1Dre). Antes vinham de uma planilha do SharePoint.
export const BLOCO_PESOS = 'bloco1-corporativo'

// [indicador, métrica, orientação, peso padrão (o gravado na tela vale mais), como é calculado]
// Pesos do Bloco 1 somam 100% (como os outros blocos; a trava em 20% foi desfeita em 27/12/2026, pedido do usuário).
// Padrão = a distribuição gravada em 2026.
const ESTRUTURA = [
  ['Receita líquida total', 'R$', '>', 0.10, 'Receita bruta − deduções − impostos (( = ) RECEITA LÍQUIDA do DRE).'],
  ['Margem bruta total', 'R$', '>', 0.05, 'Receita líquida − custos das mercadorias/serviços (( = ) RESULTADO BRUTO do DRE).'],
  ['Margem bruta %', '%', '>', 0.10, 'Margem bruta ÷ receita líquida.'],
  ['Margem líquida total (CONTRIBUIÇÃO)', 'R$', '>', 0.05, 'Margem de contribuição da aba Análise de Resultado: receita líquida − custos, incluindo as despesas dos departamentos de serviço (MO oficina e Funilaria, fora as administrativas).'],
  ['Margem líquida % (CONTRIBUIÇÃO)', '%', '>', 0.10, 'Margem de contribuição ÷ receita líquida.'],
  // Despesas operacionais, Despesas operacionais % receita e Resultado financeiro retirados do Bloco 1 (27/12/2026,
  // pedido do usuário); o backend continua calculando, só não aparecem nem entram no TOTAL.
  ['EBITDA', 'R$', '>', 0.10, 'Margem de contribuição + despesas operacionais (= ( = ) RESULTADO OPERACIONAL (EBIT) da DRE).'],
  ['Margem EBITDA', '%', '>', 0.10, 'EBIT ÷ receita líquida.'],
  // Novos (27/12/2026): peso padrão 0 para não passar de 100% nos meses já distribuídos; o peso entra pela engrenagem.
  ['EBITDA (DRE)', 'R$', '>', 0.05, 'EBIT + depreciações e amortizações (contas DEPRECIA…/AMORTIZA… dentro do EBIT) = ( = ) RESULTADO OPERACIONAL (EBITDA) da DRE.'],
  ['Margem EBITDA (DRE)', '%', '>', 0.05, 'EBITDA ÷ receita líquida.'],
  ['Lucro líquido final (Resultado líquido)', 'R$', '>', 0.10, 'EBIT + resultado financeiro + não operacionais + IR/CSLL e participações (( = ) RESULTADO LÍQUIDO).'],
  ['Margem líquida final (Resultado líquido)', '%', '>', 0.10, 'Resultado líquido ÷ receita líquida.'],
  ['Absorção do pós-venda', '%', '>', 0.10, '% ABSORÇÃO DO PÓS-VENDAS do DRE: resultado bruto dos centros de pós-venda ÷ despesas da loja.'],
]

// Meta negativa (prejuízo previsto, 27/12/2026, pedido do usuário): a orientação se inverte — o bom é ter MENOS
// prejuízo que a meta. Ex.: meta −100 e realizado −50 → ≤ −100 e % Ating. = −100 ÷ −50 = 200%.
function orientacaoEfetiva(orientacao, meta) {
  if (typeof meta !== 'number' || meta >= 0) return orientacao
  return orientacao === '>' ? '<' : orientacao === '<' ? '>' : orientacao
}
function calcAtingimento(orientacao, meta, realizado) {
  if (realizado === null || realizado === undefined || meta === null || meta === undefined || meta === 0 || realizado === 0) return null
  // Meta de prejuízo e realizado com lucro (sinais trocados): a razão não tem sentido (daria negativo);
  // vale 100% + o quanto ficou acima da meta, em proporção ao tamanho da meta.
  if (meta < 0 && realizado > 0 && orientacao === '>') return 1 + (realizado - meta) / Math.abs(meta)
  return orientacaoEfetiva(orientacao, meta) === '<' ? meta / realizado : realizado / meta
}

function pct(val) {
  if (val === null || val === undefined) return '–'
  return `${(val * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

function badgeClass(val) {
  if (val === null) return 'bg-slate-100 text-slate-400'
  if (val >= 1.0) return 'bg-emerald-100 text-emerald-700'
  if (val >= 0.8) return 'bg-amber-100 text-amber-700'
  return 'bg-red-100 text-red-700'
}

function fmtNum(v, metrica) {
  if (v === null || v === undefined) return '–'
  if (typeof v !== 'number') return v
  if (metrica === 'R$') return 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
  if (metrica === '%') return v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })
}

// Só o nome exibido (27/12/2026): o nome original segue como chave dos pesos e dos dados do backend.
// Mesma nomenclatura das linhas do DRE Gerencial (ctb_dre_linhas / motorDre.js / aba Análise de Resultado),
// sem os prefixos "( = )" / "( - )". "EBITDA" do Bloco 1 = RL − custos − despesas = linha EBIT da DRE.
// Despesas operacionais (Despesas + Outras) e os % sem linha na DRE mantêm o nome do Bloco 1.
const ROTULOS = {
  'Receita líquida total': 'RECEITA LÍQUIDA',
  'Margem bruta total': 'RESULTADO BRUTO',
  'Margem bruta %': '% MARGEM BRUTA',
  'Margem líquida total (CONTRIBUIÇÃO)': 'MARGEM DE CONTRIBUIÇÃO',
  'Margem líquida % (CONTRIBUIÇÃO)': '% MARGEM DE CONTRIBUIÇÃO',
  'EBITDA': 'RESULTADO OPERACIONAL (EBIT)',
  'Margem EBITDA': 'Margem EBIT',
  'EBITDA (DRE)': 'RESULTADO OPERACIONAL (EBITDA)',
  'Margem EBITDA (DRE)': 'Margem EBITDA',
  'Resultado financeiro': 'Receitas e Despesas Financeiras',
  'Lucro líquido final (Resultado líquido)': 'RESULTADO LÍQUIDO',
  'Margem líquida final (Resultado líquido)': '% MARGEM LÍQUIDA',
  'Absorção do pós-venda': '% ABSORÇÃO DO PÓS-VENDAS',
}
const rotuloIndicador = (n) => ROTULOS[n] || n

// Linhas do Bloco 1 (dados do /bloco1-dre + pesos gravados do ano) — também usadas na aba Resultados (27/12/2026).
export function montarLinhasBloco1(data, pesosGravados) {
  const ind = data?.indicadores || {}
  const lista = ESTRUTURA.map(([indicador, metrica, orientacao, pesoPadrao, comoCalcula]) => {
    const k = `${indicador}|0`
    const v = ind[indicador] || {}
    return {
      ...v, indicador, metrica, orientacao, comoCalcula,
      // Sem peso gravado no ano: o padrão (o da planilha antiga) em todos os meses.
      pesos: k in (pesosGravados || {}) ? pesosGravados[k] : Object.fromEntries(M_PERIODS.map(m => [m, pesoPadrao])),
    }
  })
  return data ? semIntegracaoPorUltimo(lista) : lista
}
// TOTAL do período (soma das Contrib.), igual à linha TOTAL da tabela; null sem nenhuma contribuição.
export function totalBloco1(rows, p, year) {
  const contribs = detalheBloco1(rows, p, year).map(l => l.contrib).filter(v => v !== null)
  return contribs.length ? contribs.reduce((s, v) => s + v, 0) : null
}
// Linha a linha do TOTAL (janela "de onde vem o valor" da aba Resultados, 27/12/2026).
export function detalheBloco1(rows, p, year) {
  return rows.map(row => {
    const d = getPeriodData(row, p) || {}
    const a = calcAtingimento(row.orientacao, d.meta, d.realizado)
    const peso = pesoDoPeriodo(row, p, year)
    return {
      nome: rotuloIndicador(row.indicador), metrica: row.metrica, orientacao: orientacaoEfetiva(row.orientacao, d.meta ?? null),
      meta: d.meta ?? null, realizado: d.realizado ?? null, ating: a, peso: peso ?? null,
      contrib: a !== null && peso != null ? a * peso : null,
    }
  })
}

export default function KpiIndicadoresCorporativos({ periodState: periodoMatriz = null }) {
  // Na Matriz de KPIs o seletor de Visão/Meses fica no topo (acima das abas) e chega por prop.
  const periodoProprio = usePeriodSelector('kpi-matriz')
  const periodState = periodoMatriz || periodoProprio
  const { activePeriods } = periodState
  const { year } = useKpiYear()
  // Empresas marcadas no seletor DAF da Matriz (27/12/2026): o DRE soma só essas; nenhuma/todas = as 4 Trucks.
  const dafB1 = useEmpresasDaf()
  const empresasParam = periodoMatriz && !dafB1.todas ? dafB1.efetivas.join(',') : undefined
  // meses: "Total selecionado" (coluna 'sel', conta exata no backend).
  const { data, loading } = useKpiData(fetchBloco1Dre, null, { year, meses: periodState.paramMeses, empresas: empresasParam })
  const { hasActionOrDefault } = useAuth()
  const podeEditarPeso = hasActionOrDefault('kpi/bloco1-corporativo', 'editar')
  // Pesos mês a mês do ano (26/12/2026): { 'indicador|0': { m01: peso, … } }; cadastro na engrenagem ao lado de "Peso".
  const [pesosGravados, setPesosGravados] = useState({})
  const [pesosAberto, setPesosAberto] = useState(false)
  useEffect(() => {
    let ativo = true
    fetchPesos(BLOCO_PESOS, year).then(p => { if (ativo) setPesosGravados(p || {}) })
    return () => { ativo = false }
  }, [year])
  const handleSalvarPesos = async (ano, linhas) => {
    await salvarPesos({ bloco: BLOCO_PESOS, ano, linhas })
    if (ano !== year) return
    setPesosGravados(prev => {
      const next = { ...prev }
      for (const l of linhas) {
        const key = `${l.tituloGerente}|0`
        const base = { ...(next[key] ?? rows.find(r => r.indicador === l.tituloGerente)?.pesos ?? {}) }
        const m = `m${String(l.mes).padStart(2, '0')}`
        if (l.peso === null) delete base[m]; else base[m] = l.peso
        next[key] = base
      }
      return next
    })
  }

  const rows = useMemo(() => montarLinhasBloco1(data, pesosGravados), [data, pesosGravados])

  // Botão ao lado de "Indicador" (27/12/2026): abre a DRE Orçamentária com as Trucks e os meses do seletor de período.
  const { hasPermission } = useAuth()
  const linkDre = useMemo(() => {
    const meses = activePeriods.flatMap(p => (/^m\d\d$/.test(p) ? [p] : /^s\d\d$/.test(p) ? [WEEK_TO_MONTH[p]]
      : p === 'fy' ? M_PERIODS : { q1: [1, 2, 3], q2: [4, 5, 6], q3: [7, 8, 9], q4: [10, 11, 12] }[p]?.map(m => `m${String(m).padStart(2, '0')}`) || []))
      .filter(Boolean).map(m => Number(m.slice(1))).sort((a, b) => a - b)
    const mm = (m) => `${year}-${String(m).padStart(2, '0')}`
    const de = meses.length ? mm(meses[0]) : mm(1)
    const ate = meses.length ? mm(meses[meses.length - 1]) : mm(12)
    // Empresas marcadas no seletor da Matriz (28/12/2026): a DRE abre só com elas (?cidades=); Todas = todas as Trucks.
    const cidades = empresasParam ? `&cidades=${encodeURIComponent(empresasParam)}` : ''
    return `/gestao/dre-gerencial?aba=orcado&grupo=TRUCKS${cidades}&de=${de}&ate=${ate}`
  }, [activePeriods, year, empresasParam])
  const linhasPesos = useMemo(() => rows.map(r => ({ chave: r.indicador, tituloGerente: r.indicador, kpiId: 0, nome: rotuloIndicador(r.indicador), pesos: r.pesos })), [rows])
  const carregandoPrimeira = !data && loading

  return (
    <div className="px-6 pb-6 pt-3 space-y-5">
      {/* Sem sub-abas: legenda à direita, alinhada à linha de baixo do cabeçalho (padrão das abas, 25/11/2026) */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Indicadores Corporativos</h1>
        </div>
        <PeriodLegend />
      </div>

      {!periodoMatriz && <PeriodSelector state={periodState} inlineTrimestral hideLegend />}

      {carregandoPrimeira ? (
        <p className="text-xs text-slate-400">Carregando os indicadores do DRE Gerencial...</p>
      ) : (
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs whitespace-nowrap">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="text-left px-4 py-2.5 font-medium text-slate-500 sticky left-0 bg-slate-50 min-w-[260px]">
                  <span className="inline-flex items-center gap-1.5">
                    Indicador
                    {hasPermission('gestao/dre-gerencial/orcada') && (
                      <Link to={linkDre} target="_blank" rel="noopener noreferrer" title="Ver os resultados na DRE Orçamentária (empresas e meses escolhidos)"
                        className="inline-flex items-center rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-blue-700">
                        <Landmark className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </span>
                </th>
                {activePeriods.map(p => (
                  <th key={p} colSpan={5} className="text-center px-2 py-2.5 font-semibold text-blue-700 border-l border-slate-200">
                    {getPeriodLabel(p, year)}
                  </th>
                ))}
              </tr>
              <tr className="bg-slate-50/60 border-b border-slate-200 text-[10px]">
                <th />
                {activePeriods.map(p => (
                  <React.Fragment key={p}>
                    <th className="px-2 py-1.5 text-slate-400 font-medium border-l border-slate-200">Meta</th>
                    <th className="px-2 py-1.5 text-slate-400 font-medium">Realiz.</th>
                    <th className="px-2 py-1.5 text-slate-400 font-medium">% Ating.</th>
                    <th className="px-2 py-1.5 text-slate-400 font-medium"><TituloPeso onAbrir={podeEditarPeso ? () => setPesosAberto(true) : null} /></th>
                    <th className="px-2 py-1.5 text-slate-400 font-medium">Contrib.</th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.indicador} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-2.5 font-medium text-slate-700 sticky left-0 bg-white">
                    {rotuloIndicador(row.indicador)}
                    {data && semIntegracao(row) && <SeloSemIntegracao />}
                  </td>
                  {activePeriods.map(p => {
                    const d = getPeriodData(row, p) || {}
                    const ating = calcAtingimento(row.orientacao, d.meta, d.realizado)
                    const peso = pesoDoPeriodo(row, p, year)
                    const contrib = ating !== null && peso != null ? ating * peso : null
                    return (
                      <React.Fragment key={p}>
                        <td className="px-2 py-2.5 text-center text-slate-600 border-l border-slate-100">{d.meta != null && <span className="mr-1 font-bold text-slate-500">{sinalOrientacao(orientacaoEfetiva(row.orientacao, d.meta))}</span>}{fmtNum(d.meta, row.metrica)}</td>
                        <td className="px-2 py-2.5 text-center text-blue-700">{fmtNum(d.realizado, row.metrica)}</td>
                        <td className="px-2 py-2.5 text-center">
                          <span className={`inline-block px-1.5 py-0.5 rounded-full text-[10px] ${badgeClass(ating)}`}>{pct(ating)}</span>
                        </td>
                        <td className="px-2 py-2.5 text-center text-slate-500">{fmtPesoPct(peso)}</td>
                        <td className="px-2 py-2.5 text-center text-slate-500">{pct(contrib)}</td>
                      </React.Fragment>
                    )
                  })}
                </tr>
              ))}
              {/* Total: soma dos pesos e das contribuições de cada período (como o TOTAL da planilha). */}
              <tr className="bg-slate-50 border-t-2 border-slate-200 font-semibold text-slate-700">
                <td className="px-4 py-2.5 sticky left-0 bg-slate-50 text-right">TOTAL</td>
                {activePeriods.map(p => {
                  const total = totalBloco1(rows, p, year)
                  return (
                    <React.Fragment key={p}>
                      <td colSpan={3} className="border-l border-slate-100" />
                      <td className="px-2 py-2.5 text-center"><TotalPeso total={totalPesoPeriodo(rows, p, year)} /></td>
                      <td className="px-2 py-2.5 text-center">
                        <span className={`inline-block px-1.5 py-0.5 rounded-full text-[10px] ${badgeClass(total)}`}>{pct(total)}</span>
                      </td>
                    </React.Fragment>
                  )
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      )}
      <PesosMesModal aberto={pesosAberto} onFechar={() => setPesosAberto(false)} titulo="Bloco 1 - Corporativo" bloco={BLOCO_PESOS}
        linhas={linhasPesos} year={year} onSalvar={handleSalvarPesos} />
    </div>
  )
}
