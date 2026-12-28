import React, { useState, useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { sinalOrientacao } from '../../utils/kpiNomes'
import { Package, X, ChevronDown } from 'lucide-react'
import { MOCK_BLOCO3_PECAS } from '../../data/kpiMockData'
import PeriodSelector, { usePeriodSelector, PeriodLegend, MODES_COM_SEMANAL } from '../../components/kpi/PeriodSelector'
import { getPeriodData, getPeriodLabel, paramMesesSel } from '../../utils/kpiPeriods'
import SeloSemIntegracao, { semIntegracao, semIntegracaoPorUltimo } from '../../components/kpi/SemIntegracao'
import { useKpiData } from '../../hooks/useKpiData'
import { fetchBloco3Pecas, salvarPesos, fetchVendedoresBalcao } from '../../services/kpiService'
import { useKpiYear } from '../../context/KpiYearContext'
import { useAuth } from '../../context/AuthContext'
import { useExpandirQuadro } from '../../components/kpi/useExpandirQuadro'
import { TotalPeso } from '../../components/kpi/PesoInput'
import { pesoDoPeriodo, totalPesoPeriodo, fmtPesoPct, TituloPeso, PesosMesModal } from '../../components/kpi/PesosMes'
import { useEmpresasDaf, usePessoasDaEmpresa, quadroNaEmpresa } from '../../components/kpi/EmpresasDafSelector'

const BLOCO_PESOS = 'bloco3-pecas'
const QUADRO_VENDEDOR = 'VENDEDOR DE PEÇAS'

const COR_HEADER = {
  blue:   'bg-blue-700   text-white',
  indigo: 'bg-indigo-700 text-white',
  violet: 'bg-violet-700 text-white',
  purple: 'bg-purple-700 text-white',
  fuchsia:'bg-fuchsia-700 text-white',
  teal:   'bg-teal-700   text-white',
}

const COR_SUBHEADER = {
  blue:   'bg-blue-50   border-blue-200',
  indigo: 'bg-indigo-50 border-indigo-200',
  violet: 'bg-violet-50 border-violet-200',
  purple: 'bg-purple-50 border-purple-200',
  fuchsia:'bg-fuchsia-50 border-fuchsia-200',
  teal:   'bg-teal-50   border-teal-200',
}

function calcAtingimento(orientacao, meta, realizado) {
  if (realizado === null || realizado === undefined || meta === null || meta === undefined || meta === 0) return null
  // "Quanto menor, melhor" com realizado zero: 100% (não ∞%), como no Bloco 3 - Serviços (27/12/2026).
  if (orientacao === '<') return realizado <= 0 ? 1 : meta / realizado
  return realizado / meta
}

function pct(val) {
  if (val === null || val === undefined) return '–'
  return `${(val * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
}

function pctAting(val) {
  if (val === null || val === undefined) return '–'
  return `${(val * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
}

function fmtNum(v, metrica) {
  if (v === null || v === undefined) return '–'
  if (typeof v !== 'number') return v
  if (metrica === 'R$') return 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
  if (metrica === '%') return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'
  return v.toLocaleString('pt-BR', { maximumFractionDigits: 0 })
}

function badgeClass(val) {
  if (val === null) return 'bg-slate-100 text-slate-400'
  if (val >= 1.0)   return 'bg-emerald-100 text-emerald-700'
  if (val >= 0.8)   return 'bg-amber-100 text-amber-700'
  return 'bg-red-100 text-red-700'
}


// Dropdown de busca próprio (não usa <input list>/<datalist> nativo — o navegador desenha a
// lista de sugestões sem nenhum controle de estilo/posição, o que ficava estranho dentro da
// tabela). O painel é montado via portal com position:fixed (mesmo padrão de DropdownAcao em
// HistoricoComissoes.jsx) pra escapar do overflow-hidden/overflow-x-auto do card da tabela —
// um simples position:absolute ficaria cortado ali dentro.
function VendedorSelector({ vendedores, selecionado, onSelecionar, onLimpar }) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')
  const [pos, setPos] = useState(null)
  const btnRef = useRef(null)
  const painelRef = useRef(null)

  const abrirNaPosicao = () => {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect()
      setPos({ top: r.bottom + 4, left: r.left, width: Math.max(r.width, 224) })
    }
    setAberto(true)
  }

  useEffect(() => {
    if (!aberto) return
    const fechar = (e) => {
      if (painelRef.current && painelRef.current.contains(e.target)) return
      if (btnRef.current && btnRef.current.contains(e.target)) return
      setAberto(false)
    }
    document.addEventListener('mousedown', fechar)
    window.addEventListener('scroll', fechar, true)
    window.addEventListener('resize', fechar)
    return () => {
      document.removeEventListener('mousedown', fechar)
      window.removeEventListener('scroll', fechar, true)
      window.removeEventListener('resize', fechar)
    }
  }, [aberto])

  useEffect(() => { if (!aberto) setBusca('') }, [aberto])

  const filtrados = useMemo(() => {
    const alvo = busca.trim().toUpperCase()
    if (!alvo) return vendedores
    return vendedores.filter(v => v.toUpperCase().includes(alvo))
  }, [busca, vendedores])

  return (
    <div className="flex items-center gap-1">
      <button
        ref={btnRef}
        type="button"
        onClick={() => (aberto ? setAberto(false) : abrirNaPosicao())}
        className="w-full min-w-0 flex items-center justify-between gap-1 text-[11px] font-normal normal-case border border-slate-200 rounded px-2 py-1 bg-white text-slate-700 hover:bg-slate-50 focus:outline-none focus:border-blue-400 transition-colors"
      >
        <span className={`truncate ${selecionado ? 'text-slate-700' : 'text-slate-400'}`}>{selecionado || 'Todos os vendedores'}</span>
        <ChevronDown size={12} className="text-slate-400 shrink-0" />
      </button>
      {selecionado && (
        <button onClick={onLimpar} className="text-slate-400 hover:text-red-500 shrink-0" title="Limpar seleção">
          <X size={13} />
        </button>
      )}
      {aberto && pos && createPortal(
        <div
          ref={painelRef}
          data-dropdown-vendedor-panel
          style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width }}
          className="z-50 max-h-56 flex flex-col bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden normal-case"
        >
          <input
            type="text"
            autoFocus
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder="Buscar vendedor..."
            className="w-full text-[11px] font-normal px-2 py-1.5 border-b border-slate-100 focus:outline-none"
          />
          <div className="overflow-y-auto py-1">
            {filtrados.length === 0 ? (
              <p className="px-2 py-1.5 text-[11px] text-slate-400">Nenhum vendedor encontrado.</p>
            ) : filtrados.map(v => (
              <button
                key={v}
                type="button"
                onClick={() => { onSelecionar(v); setAberto(false) }}
                className={`w-full text-left px-2 py-1.5 text-[11px] font-normal hover:bg-slate-50 transition-colors ${v === selecionado ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700'}`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

function QuadroTable({ quadro, activePeriods, mesTotalKey, year, onSalvarPesos, vendedorSelector, somenteLeitura = false }) {
  const headerCls  = COR_HEADER[quadro.cor]    ?? COR_HEADER.blue
  const subheadCls = COR_SUBHEADER[quadro.cor] ?? COR_SUBHEADER.blue

  // Peso mês a mês (26/12/2026): só leitura dentro de cada período; cadastro na engrenagem ao lado de "Peso".
  const [pesosAberto, setPesosAberto] = useState(false)
  const abrirPesos = !somenteLeitura && onSalvarPesos ? () => setPesosAberto(true) : null
  const linhasPesos = useMemo(() => semIntegracaoPorUltimo(quadro.kpis).map(k => ({
    chave: String(k.id), tituloGerente: quadro.tituloGerente, kpiId: k.id, nome: k.indicador, pesos: k.pesos,
  })), [quadro])

  const ex = useExpandirQuadro(quadro.tituloGerente)

  return (
    <>
    {ex.fundo}
    <div style={ex.estiloCaixa} className={`bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden ${ex.classeCaixa}`}>
      <div className={`px-5 py-3 flex items-center gap-2 ${headerCls}`}>
        <Package className="h-4 w-4 opacity-80" />
        <span className="text-sm font-bold tracking-wide">{quadro.tituloGerente}</span>
        {ex.botao}
      </div>

      <div className={ex.classeRolagem}>
        <table className="w-full text-xs whitespace-nowrap">
          <thead className={ex.classeCabecalho}>
            <tr className={`border-b ${subheadCls}`}>
              <th className="text-center px-3 py-2.5 font-medium text-slate-500 w-8">#</th>
              <th className="text-left px-4 py-2.5 font-medium text-slate-600 sticky left-0 bg-inherit min-w-[240px]">Indicador (KPI)</th>
              {activePeriods.map(p => (
                <th key={p} colSpan={5} className="text-center px-2 py-2.5 font-semibold text-blue-700 border-l border-slate-200">
                  {p === mesTotalKey ? 'Total' : getPeriodLabel(p, year)}
                </th>
              ))}
            </tr>
            <tr className="bg-slate-50/60 border-b border-slate-200 text-[10px]">
              <th />
              <th className="px-4 py-1 sticky left-0 bg-inherit">
                {vendedorSelector}
              </th>
              {activePeriods.map(p => (
                <React.Fragment key={p}>
                  <th className="px-2 py-1.5 text-slate-400 font-medium border-l border-slate-200">Meta</th>
                  <th className="px-2 py-1.5 text-slate-400 font-medium">Real.</th>
                  <th className="px-2 py-1.5 text-slate-400 font-medium">% Ating.</th>
                  <th className="px-2 py-1.5 text-slate-400 font-medium"><TituloPeso onAbrir={abrirPesos} /></th>
                  <th className="px-2 py-1.5 text-slate-400 font-medium">Contrib.</th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {semIntegracaoPorUltimo(quadro.kpis).map(row => (
              <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                <td className="px-3 py-2.5 text-center text-slate-400 font-mono">{row.id}</td>
                <td className="px-4 py-2.5 font-medium text-slate-700 sticky left-0 bg-white">{row.indicador}{semIntegracao(row) && <SeloSemIntegracao />}</td>
                {activePeriods.map(p => {
                  const d       = getPeriodData(row, p)
                  const ating   = calcAtingimento(row.orientacao, d.meta, d.realizado)
                  const peso    = pesoDoPeriodo(row, p, year)
                  const contrib = (ating !== null && peso != null) ? ating * peso : null
                  return (
                    <React.Fragment key={p}>
                      <td className="px-2 py-2.5 text-center text-slate-600 border-l border-slate-100">{d.meta != null && <span className="mr-1 font-bold text-slate-500">{sinalOrientacao(row.orientacao)}</span>}{fmtNum(d.meta, row.metrica)}</td>
                      <td className="px-2 py-2.5 text-center text-slate-600">{fmtNum(d.realizado, row.metrica)}</td>
                      <td className="px-2 py-2.5 text-center">
                        <span className={`inline-block px-1.5 py-0.5 rounded-full text-[10px] ${badgeClass(ating)}`}>
                          {pctAting(ating)}
                        </span>
                      </td>
                      <td className="px-2 py-2.5 text-center text-slate-500">{fmtPesoPct(peso)}</td>
                      <td className="px-2 py-2.5 text-center text-slate-500">{pct(contrib)}</td>
                    </React.Fragment>
                  )
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-slate-700">
              <td className="text-center px-3 py-2" />
              <td className="px-4 py-2 sticky left-0 bg-slate-50">Total</td>
              {activePeriods.map(p => {
                const contribs = quadro.kpis.map(row => {
                  const d = getPeriodData(row, p)
                  const a = calcAtingimento(row.orientacao, d.meta, d.realizado)
                  const peso = pesoDoPeriodo(row, p, year)
                  return (a !== null && peso != null) ? a * peso : null
                }).filter(v => v !== null)
                const total = contribs.length ? contribs.reduce((s, v) => s + v, 0) : null
                return (
                  <React.Fragment key={p}>
                    <td colSpan={3} className="border-l border-slate-200" />
                    <td className="px-2 py-2 text-center"><TotalPeso total={totalPesoPeriodo(quadro.kpis, p, year)} /></td>
                    <td className="px-2 py-2 text-center">{pct(total)}</td>
                  </React.Fragment>
                )
              })}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
    <PesosMesModal aberto={pesosAberto} onFechar={() => setPesosAberto(false)} titulo={quadro.tituloGerente} bloco={BLOCO_PESOS}
      linhas={linhasPesos} year={year} onSalvar={(ano, linhas) => onSalvarPesos(quadro.tituloGerente, ano, linhas)} />
    </>
  )
}

export default function KpiBloco3Pecas({ periodState: periodoMatriz = null }) {
  // Na Matriz de KPIs o seletor de Visão/Meses fica no topo (acima das abas) e chega por prop.
  const periodoProprio = usePeriodSelector('kpi-matriz')
  const periodState = periodoMatriz || periodoProprio
  const { activePeriods } = periodState
  const { year } = useKpiYear()
  const { hasActionOrDefault } = useAuth()
  const canEdit = hasActionOrDefault('kpi/bloco3-pecas', 'editar')

  // Lista de vendedores do Balcão pro seletor do quadro VENDEDOR DE PEÇAS.
  const [vendedores, setVendedores] = useState([])
  useEffect(() => {
    let ativo = true
    fetchVendedoresBalcao(year).then(lista => { if (ativo) setVendedores(lista) })
    return () => { ativo = false }
  }, [year])

  // Seleção via dropdown (não texto livre) — sempre um nome exato da lista ou nenhum.
  const [vendedorSelecionado, setVendedorSelecionado] = useState(null)

  // Seletor de empresas DAF da Matriz (23/11/2026): Balcão e metas só das casas marcadas (Gerente/Coordenador
  // Atacado e Vendedor sem vendedor escolhido). Todas = sem o parâmetro (total de sempre).
  const daf = useEmpresasDaf()
  const empresas = periodoMatriz && !daf.todas ? daf.efetivas.join(',') : undefined
  // Seletor do VENDEDOR DE PEÇAS: só os vendedores das empresas marcadas; o escolhido que não for delas sai.
  const vendedoresDaEmpresa = usePessoasDaEmpresa(year, 'vendedores', !!periodoMatriz)
  const listaVendedores = vendedoresDaEmpresa.filtrar(vendedores)
  useEffect(() => {
    if (vendedorSelecionado && vendedoresDaEmpresa.filtrando && !listaVendedores.includes(vendedorSelecionado)) setVendedorSelecionado(null)
  }) // eslint-disable-line react-hooks/exhaustive-deps
  const { data: quadros } = useKpiData(fetchBloco3Pecas, MOCK_BLOCO3_PECAS, { year, vendedor: vendedorSelecionado || undefined, empresas, meses: paramMesesSel() })

  // Overlay otimista: aplicado por cima do que veio do backend assim que o usuário
  // salva um peso, sem precisar esperar o próximo fetch pra refletir na tela.
  const [pesosOverride, setPesosOverride] = useState({})

  // Engrenagem dos pesos (26/12/2026): grava o ano escolhido; se for o da tela, aplica na hora.
  const handleSalvarPesos = async (tituloGerente, ano, linhas) => {
    await salvarPesos({ bloco: BLOCO_PESOS, ano, linhas })
    if (ano !== year) return
    setPesosOverride(prev => {
      const next = { ...prev }
      for (const l of linhas) {
        const key = `${tituloGerente}|${l.kpiId}`
        const base = { ...(next[key] ?? quadros.find(q => q.tituloGerente === tituloGerente)?.kpis.find(k => k.id === l.kpiId)?.pesos ?? {}) }
        const m = `m${String(l.mes).padStart(2, '0')}`
        if (l.peso === null) delete base[m]; else base[m] = l.peso
        next[key] = base
      }
      return next
    })
  }

  const quadrosComPeso = quadros.map(quadro => ({
    ...quadro,
    kpis: quadro.kpis.map(kpi => {
      const key = `${quadro.tituloGerente}|${kpi.id}`
      return key in pesosOverride ? { ...kpi, pesos: pesosOverride[key] } : kpi
    }),
  }))

  return (
    <div className="px-6 pb-6 pt-3 space-y-5">
      {/* Sem sub-abas: legenda à direita, alinhada à linha de baixo do cabeçalho (padrão das abas, 25/11/2026) */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-800">Indicadores de Peças</h1>
          <p className="text-sm text-slate-500 mt-0.5">Indicadores de performance de peças</p>
        </div>
        <PeriodLegend />
      </div>

      {!periodoMatriz && <PeriodSelector state={periodState} inlineTrimestral hideLegend modes={MODES_COM_SEMANAL} />}

      <div className="space-y-6">
        {/* Matriz: só os quadros que existem nas empresas marcadas no cabeçalho (EMPRESAS_DO_QUADRO, 23/11/2026). */}
        {quadrosComPeso.filter(q => !periodoMatriz || quadroNaEmpresa(q.tituloGerente, daf.efetivas)).map((quadro, idx) => (
          <QuadroTable
            key={idx}
            quadro={quadro}
            activePeriods={activePeriods}
            mesTotalKey={periodState.mesTotalKey}
            year={year}
            onSalvarPesos={handleSalvarPesos}
            somenteLeitura={!canEdit}
            vendedorSelector={quadro.tituloGerente === QUADRO_VENDEDOR && (
              <VendedorSelector
                vendedores={listaVendedores}
                selecionado={vendedorSelecionado}
                onSelecionar={setVendedorSelecionado}
                onLimpar={() => setVendedorSelecionado(null)}
              />
            )}
          />
        ))}
      </div>
    </div>
  )
}

