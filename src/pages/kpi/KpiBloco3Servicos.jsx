import React, { useState, useEffect, useMemo, useRef } from 'react'
import { nomeIndicador } from '../../utils/kpiNomes'
import { useResponsavelQuadro, exigeEmpresaParaResponsavel } from '../../components/kpi/useResponsavelQuadro'
import { useEmpresasPermitidas } from '../../hooks/useEmpresasPermitidas'
import { createPortal } from 'react-dom'
import { Wrench, X, ChevronDown, Pencil } from 'lucide-react'
import { MOCK_BLOCO3_SERVICOS } from '../../data/kpiMockData'
import PeriodSelector, { usePeriodSelector, PeriodLegend, MODES_COM_SEMANAL } from '../../components/kpi/PeriodSelector'
import { getPeriodData, getPeriodLabel, M_PERIODS, M_LABELS, paramMesesSel } from '../../utils/kpiPeriods'
import { useKpiData } from '../../hooks/useKpiData'
import { fetchBloco3Servicos, salvarPesos, salvarMetaManual, fetchConsultoresServicos, fetchMecanicos } from '../../services/kpiService'
import { useKpiYear } from '../../context/KpiYearContext'
import { useAuth } from '../../context/AuthContext'
import { PosVendaQuadros, CASA_DO_GERENTE } from './KpiBloco3PosVenda'
import { useExpandirQuadro } from '../../components/kpi/useExpandirQuadro'
import OrigemIndicador from '../../components/kpi/OrigemIndicador'
import SeloSemIntegracao, { semIntegracao, semIntegracaoPorUltimo } from '../../components/kpi/SemIntegracao'
import AvisoCarregando from '../../components/kpi/AvisoCarregando'
import { TotalPeso } from '../../components/kpi/PesoInput'
import { pesoDoPeriodo, totalPesoPeriodo, fmtPesoPct, TituloPeso, PesosMesModal } from '../../components/kpi/PesosMes'
import { useEmpresasDaf, usePessoasDaEmpresa, quadroNaEmpresa, rotulo as rotuloEmpresa } from '../../components/kpi/EmpresasDafSelector'

const BLOCO_PESOS = 'bloco3-servicos'
const QUADRO_CONSULTOR = 'CONSULTOR DE SERVIÇOS'
const QUADRO_MECANICO  = 'MECÂNICO'
const QUADRO_OFICINA   = 'SETOR DE MECÂNICA'
const QUADRO_CHEFE_OFICINA = 'CHEFE DE OFICINA'
// Aba Individual (25/11/2026): cargo de Chapadão do Sul, fixo nela (sem seletor) — mesmas contas do Chefe de Oficina.
const QUADRO_MEC_LIDER = 'MECÂNICO SÊNIOR LÍDER'
const EMPRESA_MEC_LIDER = 'CHAPADÃO DO SUL'
const QUADRO_FUNILARIA = 'SETOR FUNILARIA/PINTURA'
const QUADRO_GARANTIA  = 'SETOR GARANTIA'
const QUADRO_PLANOS    = 'CONSULTOR DE PLANO DE MANUTENÇÃO'
const QUADRO_AGENDAMENTO = 'SETOR DE AGENDAMENTO DE SERVIÇOS' // indicadores do BI Agendamento de Serviços; sem seletor (todas as empresas)
// Quadros renomeados: dado com o nome antigo (cache da tela ou backend ainda não atualizado) aparece no nome novo.
const NOME_NOVO_QUADRO = { 'AGENDAMENTO DE SERVIÇOS': QUADRO_AGENDAMENTO, 'OFICINA': QUADRO_OFICINA }
const EMPRESAS_OFICINA = ['CAMPO GRANDE', 'DOURADOS', 'TRÊS LAGOAS', 'CHAPADÃO DO SUL']
const EMPRESA_FUNILARIA = 'CAMPO GRANDE' // única empresa com Funilaria/Pintura (quadro sem seletor)
const EMPRESA_TODAS = 'TODAS' // backend: todas as lojas juntas (quadros da aba Setores)

const COR_HEADER = {
  blue:   'bg-blue-700   text-white',
  indigo: 'bg-indigo-700 text-white',
  teal:   'bg-teal-700   text-white',
  purple: 'bg-purple-700 text-white',
  amber:  'bg-amber-700  text-white',
  rose:   'bg-rose-700   text-white',
  emerald: 'bg-emerald-700 text-white',
}

const COR_SUBHEADER = {
  blue:   'bg-blue-50   border-blue-200',
  indigo: 'bg-indigo-50 border-indigo-200',
  teal:   'bg-teal-50   border-teal-200',
  purple: 'bg-purple-50 border-purple-200',
  amber:  'bg-amber-50  border-amber-200',
  rose:   'bg-rose-50   border-rose-200',
  emerald: 'bg-emerald-50 border-emerald-200',
}

function calcAtingimento(orientacao, meta, realizado) {
  if (realizado === null || meta === null) return null
  if (orientacao === '<') {
    // Menor é melhor: realizado 0 cumpre qualquer meta; meta 0 só é cumprida com realizado 0.
    if (realizado <= 0) return 1
    return meta === 0 ? 0 : meta / realizado
  }
  if (meta === 0) return null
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
// alertaVazio: sem seleção, o texto do placeholder fica em vermelho (ex.: "Selecione a empresa…").
// opcaoTodos: texto de uma 1ª opção da lista que volta ao total (ex.: "Todas as empresas" nos Setores).
export function PessoaSelector({ lista, selecionado, onSelecionar, onLimpar, placeholderTodos, placeholderBusca, vazioMsg, alertaVazio = false, opcaoTodos = null }) {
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
    if (!alvo) return lista
    return lista.filter(v => v.toUpperCase().includes(alvo))
  }, [busca, lista])

  return (
    <div className="flex items-center gap-1">
      <button
        ref={btnRef}
        type="button"
        onClick={() => (aberto ? setAberto(false) : abrirNaPosicao())}
        className="w-full min-w-0 flex items-center justify-between gap-1 text-[11px] font-normal normal-case border border-slate-200 rounded px-2 py-1 bg-white text-slate-700 hover:bg-slate-50 focus:outline-none focus:border-blue-400 transition-colors"
      >
        <span className={`truncate ${selecionado ? 'text-slate-700' : alertaVazio ? 'text-red-600 font-medium' : 'text-slate-400'}`}>{selecionado || placeholderTodos}</span>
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
          data-dropdown-pessoa-panel
          style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width }}
          className="z-50 max-h-56 flex flex-col bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden normal-case"
        >
          <input
            type="text"
            autoFocus
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder={placeholderBusca}
            className="w-full text-[11px] font-normal px-2 py-1.5 border-b border-slate-100 focus:outline-none"
          />
          <div className="overflow-y-auto py-1">
            {opcaoTodos && !busca.trim() && (
              <button
                type="button"
                onClick={() => { onLimpar(); setAberto(false) }}
                className={`w-full text-left px-2 py-1.5 text-[11px] border-b border-slate-100 hover:bg-slate-50 transition-colors ${!selecionado ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 font-medium'}`}
              >
                {opcaoTodos}
              </button>
            )}
            {filtrados.length === 0 ? (
              <p className="px-2 py-1.5 text-[11px] text-slate-400">{vazioMsg}</p>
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

// Indicadores sem meta automática: o usuário digita a meta, só na visão Mensal (Consultor de
// Serviços e Mecânico, que não têm fonte de meta pra Eficácia/Produtividade da Oficina).
// SETOR GARANTIA não entra: a meta vem de Garantias DAF (engrenagem → Regras e Metas › Metas da Matriz de KPIs).
const INDICADORES_META_MANUAL = new Set(['Eficácia da Oficina', 'Produtividade da Oficina'])
// Exceção: CONSULTOR DE SERVIÇOS › Produtividade da Oficina — a meta vem das Regras de Cores da tela
// Pós-Vendas › Indicadores de Produtividade (limite inferior da faixa verde); não se digita aqui.
// SETOR DE MECÂNICA › Eficácia da Oficina (14/11/2026): também das Regras de Cores (Eficácia) da mesma tela.
// MECÂNICO (Eficácia e Produtividade) e CHEFE DE OFICINA (Eficácia), 14/11/2026: idem.
const metaDeOutraTela = (tituloGerente, indicador) => (tituloGerente === 'CONSULTOR DE SERVIÇOS' && indicador === 'Produtividade da Oficina')
  || (tituloGerente === 'SETOR DE MECÂNICA' && indicador === 'Eficácia da Oficina')
  || (tituloGerente === 'CHEFE DE OFICINA' && ['Eficácia da Oficina', 'Eficácia %'].includes(indicador))
  || (tituloGerente === 'MECÂNICO SÊNIOR LÍDER' && indicador === 'Eficácia da Oficina')
  // Matriz Honda › GERENTE PÓS-VENDAS (22/12/2026): Eficácia e Produtividade com meta das Regras de Cores, sem lápis (como a DAF).
  || (['GERENTE PÓS-VENDAS', 'SUPERVISOR PÓS-VENDAS'].includes(tituloGerente) && ['Eficácia da Oficina', 'Produtividade da Oficina', 'Eficiência da Oficina'].includes(indicador))
  || (tituloGerente === 'MECÂNICO' && ['Eficácia da Oficina', 'Eficácia %', 'Produtividade da Oficina', 'Eficiência %'].includes(indicador))


// Botão ao lado do nome do indicador (fundo amarelo, pra deixar evidente que a meta pode ser
// digitada): abre um painel com um valor só, aplicado em vários meses de uma vez (ou todos).
function PreencherMesesButton({ onAplicar, metrica = '%' }) {
  const [aberto, setAberto]     = useState(false)
  const [valor, setValor]       = useState('')
  const [meses, setMeses]       = useState(() => new Set())
  const [salvando, setSalvando] = useState(false)
  const [pos, setPos] = useState(null)
  const btnRef = useRef(null)
  const painelRef = useRef(null)

  useEffect(() => {
    if (!aberto) return
    const fechar = (e) => {
      if (painelRef.current?.contains(e.target) || btnRef.current?.contains(e.target)) return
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

  const abrir = () => {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect()
      const alturaPainel = 260
      const larguraPainel = 256
      const cabeNoRodape = r.bottom + 6 + alturaPainel <= window.innerHeight
      const top = cabeNoRodape ? r.bottom + 6 : Math.max(8, r.top - alturaPainel - 6)
      const left = Math.min(r.left, window.innerWidth - larguraPainel - 8)
      setPos({ top, left: Math.max(8, left) })
    }
    setAberto(true)
  }

  const toggleMes = (m) => setMeses(prev => {
    const next = new Set(prev)
    next.has(m) ? next.delete(m) : next.add(m)
    return next
  })
  const todosMarcados = meses.size === M_PERIODS.length
  const marcarTodos = () => setMeses(todosMarcados ? new Set() : new Set(M_PERIODS))

  const aplicar = async () => {
    const num = Number(valor)
    if (valor === '' || isNaN(num) || meses.size === 0) return
    setSalvando(true)
    try {
      await onAplicar([...meses], num)
      setAberto(false)
      setValor('')
      setMeses(new Set())
    } finally {
      setSalvando(false)
    }
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => (aberto ? setAberto(false) : abrir())}
        title="Meta editável — clique para preencher os meses (único jeito de digitar a meta)"
        className="ml-1.5 inline-flex items-center justify-center h-4 w-4 rounded align-middle bg-amber-100 text-amber-700 border border-amber-300 hover:bg-amber-200 transition-colors"
      >
        <Pencil size={10} />
      </button>
      {aberto && pos && createPortal(
        <div
          ref={painelRef}
          style={{ position: 'fixed', top: pos.top, left: pos.left }}
          className="z-50 w-64 bg-white border border-slate-200 rounded-lg shadow-lg p-3 text-xs normal-case font-normal text-left"
        >
          <p className="font-semibold text-slate-700 mb-2">Preencher meses</p>
          <label className="block text-slate-500 mb-1">{metrica === 'un' ? 'Quantidade (O.S.)' : 'Valor (%)'}</label>
          <input
            type="number" step="0.01" autoFocus
            value={valor}
            onChange={e => setValor(e.target.value)}
            className="w-full border border-slate-200 rounded px-2 py-1 mb-2 focus:outline-none focus:border-blue-400"
          />
          <div className="flex items-center justify-between mb-1">
            <span className="text-slate-500">Meses</span>
            <button type="button" onClick={marcarTodos} className="text-blue-600 hover:underline">
              {todosMarcados ? 'Limpar' : 'Todos'}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1 mb-3">
            {M_PERIODS.map(m => (
              <button
                key={m} type="button" onClick={() => toggleMes(m)}
                className={`px-1.5 py-1 rounded border text-[11px] ${
                  meses.has(m) ? 'bg-blue-950 text-white border-blue-950' : 'bg-white text-slate-600 border-slate-200 hover:border-blue-400'
                }`}
              >
                {M_LABELS[m]}
              </button>
            ))}
          </div>
          <button
            type="button" onClick={aplicar}
            disabled={salvando || valor === '' || meses.size === 0}
            className="w-full py-1.5 rounded bg-blue-600 text-white font-semibold disabled:opacity-50 hover:bg-blue-700 transition-colors"
          >
            {salvando ? 'Salvando…' : 'Aplicar'}
          </button>
        </div>,
        document.body
      )}
    </>
  )
}

// ocultarValores: quadro com seletor de funcionário (Consultor/Mecânico) sem ninguém selecionado —
// os valores só aparecem depois de escolher o nome.
export function QuadroTable({ quadro, activePeriods, mesTotalKey, year, onSalvarPesos, blocoPesos = BLOCO_PESOS, onSalvarMetaManual, onSalvarMetasVarios, somenteLeitura = false, pessoaSelector, empresaLink = null, ocultarValores = false, msgOcultar = 'Selecione um funcionário para ver os valores', icon: Icon, orNaMeta = true, matriz = 'daf', casasResponsavel = null }) {
  // Nome do responsável ao lado do cargo (quadros sem seletor de funcionário). DAF: empresas do cabeçalho; Honda: as dela.
  const dafResp = useEmpresasDaf()
  const responsavel = useResponsavelQuadro(quadro.tituloGerente, matriz, casasResponsavel ?? dafResp.efetivas, casasResponsavel ? casasResponsavel.length === 0 : dafResp.todas)
  // orNaMeta (padrão desde 23/12/2026 em todas as Matrizes): sem a coluna "Or."; o sinal (> ou <) vai dentro da célula da Meta
  // como ≥ / ≤ (ex.: "≥ R$ 734.154" — igual à meta já atinge 100%). A DAF não passa a prop e continua com a coluna.
  const sinalMeta = (row, meta) => (orNaMeta && meta != null ? <span className="mr-1 font-bold text-slate-500">{row.orientacao === '<' ? '≤' : row.orientacao === '>' ? '≥' : row.orientacao}</span> : null)
  const headerCls  = COR_HEADER[quadro.cor]    ?? COR_HEADER.blue
  const subheadCls = COR_SUBHEADER[quadro.cor] ?? COR_SUBHEADER.blue

  // Peso mês a mês (26/12/2026): só leitura dentro de cada período; cadastro na engrenagem ao lado de "Peso".
  const [pesosAberto, setPesosAberto] = useState(false)
  const abrirPesos = !somenteLeitura && onSalvarPesos ? () => setPesosAberto(true) : null
  const linhasPesos = useMemo(() => semIntegracaoPorUltimo(quadro.kpis).map(k => ({
    chave: String(k.id), tituloGerente: quadro.tituloGerente, kpiId: k.id, nome: nomeIndicador(k.indicador, quadro.tituloGerente, matriz), pesos: k.pesos,
  })), [quadro, matriz])

  const ex = useExpandirQuadro(quadro.tituloGerente)

  return (
    <>
    {ex.fundo}
    <div style={ex.estiloCaixa} className={`bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden ${ex.classeCaixa}`}>
      <div className={`px-5 py-3 flex items-center gap-2 ${headerCls}`}>
        <Icon className="h-4 w-4 opacity-80" />
        <span className="text-sm font-bold tracking-wide">{tituloNaTela(quadro.tituloGerente, matriz)}</span>
        {responsavel && <span className="text-xs font-semibold opacity-90">· {responsavel}</span>}
        {ex.botao}
      </div>

      <div className={ex.classeRolagem}>
        <table className="w-full text-xs whitespace-nowrap">
          <thead className={ex.classeCabecalho}>
            <tr className={`border-b ${subheadCls}`}>
              <th className="text-center px-3 py-2.5 font-medium text-slate-500 w-8">#</th>
              <th className="text-left px-4 py-2.5 font-medium text-slate-600 sticky left-0 bg-inherit min-w-[240px]">Indicador (KPI)</th>
              {!orNaMeta && <th className="text-center px-2 py-2.5 font-medium text-slate-500">Or.</th>}
              {activePeriods.map(p => (
                <th key={p} colSpan={5} className="text-center px-2 py-2.5 font-semibold text-blue-700 border-l border-slate-200">
                  {p === mesTotalKey ? 'Total' : getPeriodLabel(p, year)}
                </th>
              ))}
            </tr>
            <tr className="bg-slate-50/60 border-b border-slate-200 text-[10px]">
              <th />
              <th className="px-4 py-1 sticky left-0 bg-inherit">
                {pessoaSelector}
                {ocultarValores && msgOcultar && <span className="block mt-0.5 text-[10px] font-normal text-amber-600">{msgOcultar}</span>}
              </th>
              {!orNaMeta && <th />}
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
            {semIntegracaoPorUltimo(quadro.kpis).map((row, pos) => (
              <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                {/* Posição na lista (o id fica interno: pesos e metas gravados por ele). */}
                <td className="px-3 py-2.5 text-center text-slate-400 font-mono">{pos + 1}</td>
                <td className="px-4 py-2.5 font-medium text-slate-700 sticky left-0 bg-white">
                  {nomeIndicador(row.indicador, quadro.tituloGerente, matriz)}
                  <OrigemIndicador indicador={row.indicador} quadro={quadro.tituloGerente} empresa={empresaLink} />
                  {semIntegracao(row) && <SeloSemIntegracao />}
                  {!somenteLeitura && INDICADORES_META_MANUAL.has(row.indicador) && !metaDeOutraTela(quadro.tituloGerente, row.indicador) && (
                    <PreencherMesesButton metrica={row.metrica} onAplicar={(meses, valor) => onSalvarMetasVarios(quadro.tituloGerente, row.id, meses, valor)} />
                  )}
                  {/* Matriz Honda, Gerente/Supervisor (30/12/2026): a mesma nota dos gerentes da DAF (KpiBloco3PosVenda). */}
                  {matriz === 'honda' && ['GERENTE PÓS-VENDAS', 'SUPERVISOR PÓS-VENDAS'].includes(quadro.tituloGerente)
                    && ['Eficácia da Oficina', 'Produtividade da Oficina'].includes(row.indicador) && (
                    <div className="text-[10px] font-normal italic text-slate-400">*Valores relacionados a faturamento</div>
                  )}
                  {matriz === 'honda' && ['GERENTE PÓS-VENDAS', 'SUPERVISOR PÓS-VENDAS'].includes(quadro.tituloGerente)
                    && row.indicador === 'Eficiência da Oficina' && (
                    <div className="text-[10px] font-normal italic text-slate-400">*Valores relacionados a apontamento</div>
                  )}
                </td>
                {!orNaMeta && <td className="px-2 py-2.5 text-center font-bold text-slate-600">{row.orientacao}</td>}
                {activePeriods.map(p => {
                  const d       = getPeriodData(row, p)
                  const ating   = calcAtingimento(row.orientacao, d.meta, d.realizado)
                  const peso    = pesoDoPeriodo(row, p, year)
                  const contrib = (ating !== null && peso != null) ? ating * peso : null
                  // Meta digitada (Eficácia, garantias…): só leitura na tabela — preenche pelo lápis
                  // "Preencher meses" ao lado do indicador.
                  // Sem funcionário escolhido, a meta digitada continua aparecendo — menos a Produtividade da
                  // Oficina do Consultor (meta das Regras de Cores): essa só com o consultor selecionado.
                  const metaDigitada = INDICADORES_META_MANUAL.has(row.indicador) && !metaDeOutraTela(quadro.tituloGerente, row.indicador)
                  if (ocultarValores) {
                    // Meta digitada é do quadro, não da pessoa: continua aparecendo.
                    return (
                      <React.Fragment key={p}>
                        <td className="px-2 py-2.5 text-center text-slate-300 border-l border-slate-100">
                          {metaDigitada ? <span className="text-slate-600">{sinalMeta(row, d.meta)}{fmtNum(d.meta, row.metrica)}</span> : '—'}
                        </td>
                        <td className="px-2 py-2.5 text-center text-slate-300">—</td>
                        <td className="px-2 py-2.5 text-center text-slate-300">—</td>
                        <td className="px-2 py-2.5 text-center text-slate-500">{fmtPesoPct(peso)}</td>
                        <td className="px-2 py-2.5 text-center text-slate-300">—</td>
                      </React.Fragment>
                    )
                  }
                  return (
                    <React.Fragment key={p}>
                      <td className="px-2 py-2.5 text-center text-slate-600 border-l border-slate-100">
                        {sinalMeta(row, d.meta)}{fmtNum(d.meta, row.metrica)}
                      </td>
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
              {!orNaMeta && <td className="text-center px-2 py-2" />}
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
                    <td className="px-2 py-2 text-center">{ocultarValores ? '—' : pct(total)}</td>
                  </React.Fragment>
                )
              })}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
    <PesosMesModal aberto={pesosAberto} onFechar={() => setPesosAberto(false)} titulo={tituloNaTela(quadro.tituloGerente, matriz)} bloco={blocoPesos}
      linhas={linhasPesos} year={year} onSalvar={(ano, linhas) => onSalvarPesos(quadro.tituloGerente, ano, linhas)} />
    </>
  )
}

// Listas de nomes já buscadas nesta página (por função + ano + empresa): ao trocar de aba ou voltar à
// Matriz, os nomes aparecem na hora; a busca roda de novo por trás e atualiza se mudou.
// Chave = a própria função de busca (o nome dela muda na publicação) + ano + empresa.
const _listasPessoas = new Map() // fetchLista → Map(`ano|empresa` → lista)
const listasDe = (fn) => (_listasPessoas.get(fn) || _listasPessoas.set(fn, new Map()).get(fn))

// Funcionário vindo do link da aba Resultados (27/12/2026): { consultor, mecanico } — usado uma vez, ao montar o
// seletor (só nesta aba do navegador).
let _pessoaDoLink = {}
export function definirPessoaDoLink(p) { _pessoaDoLink = { ...(p || {}) } }
function usePessoaFiltro(fetchLista, year, empresa, tipo = null) {
  const chave = `${year}|${empresa || ''}`
  const guardadas = listasDe(fetchLista)
  const [lista, setLista] = useState(() => guardadas.get(chave) || [])
  const [aplicado, setAplicado] = useState(() => {
    const v = tipo ? _pessoaDoLink[tipo] || null : null
    if (v) delete _pessoaDoLink[tipo]
    return v
  })
  const primeiraEmpresa = useRef(true)
  useEffect(() => {
    let ativo = true
    if (guardadas.has(chave)) setLista(guardadas.get(chave))
    fetchLista(year, empresa).then(l => {
      if (!ativo) return
      if (l?.length || !guardadas.has(chave)) guardadas.set(chave, l) // falha (lista vazia) não apaga a guardada
      setLista(guardadas.get(chave) || l)
    })
    return () => { ativo = false }
  }, [fetchLista, chave]) // eslint-disable-line react-hooks/exhaustive-deps
  // Troca de empresa: a pessoa selecionada pode não existir mais na lista nova.
  useEffect(() => {
    if (primeiraEmpresa.current) { primeiraEmpresa.current = false; return } // ao montar não limpa (pessoa do link)
    setAplicado(null)
  }, [empresa])
  return { lista, aplicado, setAplicado }
}

// Nome normalizado (sem acento, maiúsculo, espaços simples) para comparar listas de pessoas.
const normNomePessoa = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()

// pessoasPermitidas (opcional): só esses nomes aparecem nos seletores de Consultor/Mecânico — usado no
// pop-up da Campanha Pós-Venda, para listar só as pessoas da empresa selecionada lá.
const SEM_LISTA = async () => []

// grupo (opcional): só esses quadros aparecem (sub-abas da tela). Sem Consultor/Mecânico no grupo,
// não busca as listas de pessoas e pede ao backend só os quadros por empresa (pula a parte cara).
// seletorMatriz (23/11/2026): na Matriz de KPIs os quadros por empresa seguem o seletor de empresas DAF do cabeçalho
// (Todas, uma ou várias — várias = valores somados no backend) e não têm seletor próprio. Fora da Matriz
// (pop-up da Campanha) continua o seletor de uma empresa em cada quadro.
// slotPessoa (22/12/2026, Matriz DAF › Bloco 3): lugar (ao lado do seletor "Indicadores de") onde vai o seletor de
// funcionário do Consultor / Mecânico — modelo da Matriz Honda. Sem ele (pop-up da Campanha), fica dentro do quadro.
function ServicosQuadros({ year, activePeriods, mesTotalKey, somenteLeitura = false, apenas = null, grupo = null, pessoasPermitidas = null, empresaOficinaInicial = null, seletorMatriz = false, slotPessoa = null }) {
  const permitidos = pessoasPermitidas ? new Set(pessoasPermitidas.map(normNomePessoa)) : null
  // Empresas do grupo de acesso: os seletores de empresa só listam as liberadas; "Todas as empresas" e os
  // quadros que somam todas as lojas (Funilaria = Campo Grande, Agendamento) só para quem tem as 4 liberadas.
  const { permiteNome } = useEmpresasPermitidas()
  const empresasOficina = EMPRESAS_OFICINA.filter(n => permiteNome(`CAIOBÁ TRUCKS - ${n}`))
  const todasEmpresas = empresasOficina.length === EMPRESAS_OFICINA.length
  const daf = useEmpresasDaf() // { efetivas: casas marcadas (nenhuma = todas as liberadas), todas: as 4 }
  const quadroLiberado = (t) => (t === QUADRO_FUNILARIA ? (seletorMatriz ? daf.efetivas : empresasOficina).includes(EMPRESA_FUNILARIA)
    : t === QUADRO_AGENDAMENTO ? todasEmpresas : true)
  // Matriz: só os quadros que existem nas empresas marcadas no cabeçalho (EMPRESAS_DO_QUADRO, 23/11/2026).
  const visivel = (t) => (!apenas || t === apenas) && (!grupo || grupo.includes(t)) && quadroLiberado(t)
    && (!seletorMatriz || quadroNaEmpresa(t, daf.efetivas))
  const temPessoas = visivel(QUADRO_CONSULTOR) || visivel(QUADRO_MECANICO)

  const consultorFiltro = usePessoaFiltro(temPessoas ? fetchConsultoresServicos : SEM_LISTA, year, undefined, 'consultor')
  const mecanicoFiltro  = usePessoaFiltro(temPessoas ? fetchMecanicos : SEM_LISTA, year, undefined, 'mecanico')
  // Empresa marcada no cabeçalho da Matriz (23/11/2026): os seletores de Consultor/Mecânico listam só as pessoas
  // dessas empresas; quem estava escolhido e não é delas sai da seleção.
  const consultoresDaEmpresa = usePessoasDaEmpresa(year, 'consultores', seletorMatriz && temPessoas)
  const mecanicosDaEmpresa   = usePessoasDaEmpresa(year, 'mecanicos', seletorMatriz && temPessoas)
  const listaConsultores = consultoresDaEmpresa.filtrar(consultorFiltro.lista)
  const listaMecanicos   = mecanicosDaEmpresa.filtrar(mecanicoFiltro.lista)
  useEffect(() => {
    if (consultorFiltro.aplicado && consultoresDaEmpresa.filtrando && !listaConsultores.includes(consultorFiltro.aplicado)) consultorFiltro.setAplicado(null)
    if (mecanicoFiltro.aplicado && mecanicosDaEmpresa.filtrando && !listaMecanicos.includes(mecanicoFiltro.aplicado)) mecanicoFiltro.setAplicado(null)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  // SETOR DE MECÂNICA/CHEFE DE OFICINA/SETOR FUNILARIA-PINTURA não têm pessoa — exigem escolher a
  // empresa (mesma exigência do Consultor/Mecânico exigir pessoa) pra mostrar o valor; sem isso o
  // total somava as 4 casas juntas.
  const [empresaOficina, setEmpresaOficina] = useState(EMPRESAS_OFICINA.includes(empresaOficinaInicial) ? empresaOficinaInicial : null)
  const [empresaChefeOficina, setEmpresaChefeOficina] = useState(EMPRESAS_OFICINA.includes(empresaOficinaInicial) ? empresaOficinaInicial : null)
  const [empresaGarantia, setEmpresaGarantia] = useState(EMPRESAS_OFICINA.includes(empresaOficinaInicial) ? empresaOficinaInicial : null)

  const { incluirHoje } = useKpiYear() // Matriz: período em andamento até ontem, ou até agora
  // Seletor DAF da Matriz → parâmetro de empresa: as 4 = 'TODAS'; senão a(s) casa(s) separadas por vírgula.
  // Chefe de Oficina não tem o caminho 'TODAS' no backend: vai a lista das 4 (soma das casas).
  const paramDaf = daf.todas ? EMPRESA_TODAS : daf.efetivas.join(',')
  const empOficina = seletorMatriz ? (visivel(QUADRO_OFICINA) ? paramDaf : null) : empresaOficina
  // Chefe de Oficina só existe em Campo Grande: os valores são só das casas dele entre as marcadas.
  const casasChefe = daf.efetivas.filter(c => quadroNaEmpresa(QUADRO_CHEFE_OFICINA, [c]))
  const empChefe   = seletorMatriz ? (visivel(QUADRO_CHEFE_OFICINA) ? casasChefe.join(',') : null) : empresaChefeOficina
  const empGarantia = seletorMatriz ? (visivel(QUADRO_GARANTIA) ? paramDaf : null)
    : empresaGarantia || (visivel(QUADRO_GARANTIA) && todasEmpresas ? EMPRESA_TODAS : null)
  // atualizado = false: os quadros na tela ainda são do filtro anterior (resposta nova a caminho).
  const { data: quadros, atualizado } = useKpiData(fetchBloco3Servicos, MOCK_BLOCO3_SERVICOS, {
    year,
    meses: paramMesesSel(), // "Total selecionado" (conta exata no backend)
    incluirHoje: incluirHoje || undefined,
    consultor: consultorFiltro.aplicado || undefined,
    mecanico: mecanicoFiltro.aplicado || undefined,
    // Quadros da aba Setores: sem empresa escolhida = todas as lojas juntas ('TODAS' no backend).
    // Só pede quando o quadro aparece (o quadro por empresa custa uma leitura das fontes).
    // SETOR DE MECÂNICA (14/11/2026): só com empresa escolhida, como o Chefe de Oficina (sem "Todas").
    empresaOficina: empOficina || undefined,
    empresaChefeOficina: empChefe || undefined,
    // SETOR FUNILARIA/PINTURA (14/11/2026): só Campo Grande tem funilaria — sem seletor, sempre Campo Grande.
    empresaFunilaria: visivel(QUADRO_FUNILARIA) ? EMPRESA_FUNILARIA : undefined,
    empresaGarantia: empGarantia || undefined,
    // Atalho do backend (não monta Consultor/Mecânico): só o Consultor de Plano, ou os quadros da aba
    // Setores (por empresa + Agendamento + Consultor de Plano).
    // Mecânico Sênior Líder sozinho (pop-up da Campanha): atalho próprio do backend (25/11/2026).
    apenas: temPessoas ? undefined : (apenas === QUADRO_PLANOS || apenas === QUADRO_MEC_LIDER) ? apenas : QUADRO_OFICINA,
  })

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
        const base = { ...(next[key] ?? quadros.find(q => q.tituloGerente === tituloGerente || NOME_NOVO_QUADRO[q.tituloGerente] === tituloGerente)?.kpis.find(k => k.id === l.kpiId)?.pesos ?? {}) }
        const m = `m${String(l.mes).padStart(2, '0')}`
        if (l.peso === null) delete base[m]; else base[m] = l.peso
        next[key] = base
      }
      return next
    })
  }

  // Overlay otimista das metas digitadas manualmente (Eficácia/Produtividade da Oficina),
  // mesmo padrão do peso acima, mas a chave inclui o período (mês) gravado.
  const [metasOverride, setMetasOverride] = useState({})

  const handleSalvarMetaManual = async (tituloGerente, kpiId, periodKey, valor) => {
    const key = `${tituloGerente}|${kpiId}|${periodKey}`
    await salvarMetaManual({ bloco: BLOCO_PESOS, tituloGerente, kpiId, ano: year, mes: Number(periodKey.slice(1)), valor })
    setMetasOverride(prev => ({ ...prev, [key]: valor }))
  }

  // Preencher vários meses de uma vez com o mesmo valor (botão ao lado do indicador).
  const handleSalvarMetasVarios = async (tituloGerente, kpiId, meses, valor) => {
    await Promise.all(meses.map(periodKey =>
      salvarMetaManual({ bloco: BLOCO_PESOS, tituloGerente, kpiId, ano: year, mes: Number(periodKey.slice(1)), valor })
    ))
    setMetasOverride(prev => {
      const next = { ...prev }
      for (const periodKey of meses) next[`${tituloGerente}|${kpiId}|${periodKey}`] = valor
      return next
    })
  }

  const quadrosComPeso = quadros.map(q => (NOME_NOVO_QUADRO[q.tituloGerente] ? { ...q, tituloGerente: NOME_NOVO_QUADRO[q.tituloGerente] } : q)).map(quadro => ({
    ...quadro,
    kpis: quadro.kpis.map(kpi => {
      const key = `${quadro.tituloGerente}|${kpi.id}`
      let k = key in pesosOverride ? { ...kpi, pesos: pesosOverride[key] } : kpi
      const prefixo = `${quadro.tituloGerente}|${kpi.id}|`
      for (const [ovKey, valor] of Object.entries(metasOverride)) {
        if (!ovKey.startsWith(prefixo)) continue
        const periodKey = ovKey.slice(prefixo.length)
        k = { ...k, [periodKey]: { ...(k[periodKey] ?? { meta: null, realizado: null }), meta: valor } }
      }
      return k
    }),
  }))

  return (
      <div className="space-y-6">
        {/* Carregando (14/11/2026): aviso visível acima dos quadros; os valores ficam "—" até a resposta chegar. */}
        {!atualizado && <AvisoCarregando />}
        {/* Ordem da aba (ABAS_SERVICOS), não a do backend. */}
        {quadrosComPeso.filter(q => visivel(q.tituloGerente))
          .sort((a, b) => (grupo ? grupo.indexOf(a.tituloGerente) - grupo.indexOf(b.tituloGerente) : 0))
          .map((quadro, idx) => {
          const ehConsultor     = quadro.tituloGerente === QUADRO_CONSULTOR
          const ehMecanico      = quadro.tituloGerente === QUADRO_MECANICO
          const ehOficina       = quadro.tituloGerente === QUADRO_OFICINA
          const ehChefeOficina  = quadro.tituloGerente === QUADRO_CHEFE_OFICINA
          const ehFunilaria     = quadro.tituloGerente === QUADRO_FUNILARIA
          const ehGarantia      = quadro.tituloGerente === QUADRO_GARANTIA
          const ehMecLider      = quadro.tituloGerente === QUADRO_MEC_LIDER
          const ehPorEmpresa    = ehOficina || ehChefeOficina || ehFunilaria || ehGarantia
          // Setores: sem escolha mostra o total de todas as empresas; Chefe de Oficina e Setor de Mecânica
          // exigem a empresa (sem "Todas as empresas").
          const ehSetorTotal    = ehGarantia && todasEmpresas
          // Matriz: quadros por empresa sem seletor próprio (seguem o seletor DAF do cabeçalho).
          const doCabecalho = seletorMatriz && ehPorEmpresa
          const filtro      = ehConsultor ? consultorFiltro : ehMecanico ? mecanicoFiltro
            : doCabecalho ? null
            : ehOficina ? { lista: empresasOficina, aplicado: empresaOficina, setAplicado: setEmpresaOficina }
            : ehChefeOficina ? { lista: empresasOficina, aplicado: empresaChefeOficina, setAplicado: setEmpresaChefeOficina }
            : ehGarantia ? { lista: empresasOficina, aplicado: empresaGarantia, setAplicado: setEmpresaGarantia }
            : null
          return (
            <QuadroTable
              key={idx}
              quadro={quadro}
              activePeriods={activePeriods}
              mesTotalKey={mesTotalKey}
              year={year}
              onSalvarPesos={handleSalvarPesos}
              onSalvarMetaManual={handleSalvarMetaManual}
              onSalvarMetasVarios={handleSalvarMetasVarios}
              somenteLeitura={somenteLeitura}
              // Sem pessoa/empresa escolhida, ou ainda carregando a escolha nova (não mostra os números do
              // filtro anterior — ex.: o total do grupo no lugar da consultora escolhida).
              ocultarValores={(!!filtro && !filtro.aplicado && !ehSetorTotal) || !atualizado}
              msgOcultar={!atualizado ? 'Carregando…' : null /* o aviso ("Selecione…para ver os valores") vai dentro do seletor */}
              icon={Wrench}
              orNaMeta // sinal ≥ / ≤ na Meta, sem a coluna "Or." (23/12/2026 — igual à Honda)
              // Empresa escolhida no quadro (Setores): o botão de origem abre a tela já com ela marcada.
              empresaLink={ehFunilaria || ehMecLider ? (ehMecLider ? EMPRESA_MEC_LIDER : EMPRESA_FUNILARIA) : ehChefeOficina && doCabecalho ? (casasChefe.length === 1 ? casasChefe[0] : null) : doCabecalho ? (daf.efetivas.length === 1 ? daf.efetivas[0] : null) : ehPorEmpresa ? filtro?.aplicado : null}
              pessoaSelector={ehMecLider ? (
                <span className="text-[11px] font-medium text-slate-500">{EMPRESA_MEC_LIDER /* só a cidade (23/12/2026) */}</span>
              ) : doCabecalho ? (
                // No lugar do seletor: de quais empresas são os valores (o seletor fica no cabeçalho da Matriz).
                <span className="text-[11px] font-medium text-slate-500">
                  {/* Só o nome da cidade (23/12/2026, pedido do usuário) */ehFunilaria ? EMPRESA_FUNILARIA : ehChefeOficina ? casasChefe.join(' + ') : daf.todas ? 'Todas as empresas' : daf.efetivas.join(' + ')}
                </span>
              ) : filtro && (() => { const seletor = (
                <PessoaSelector
                  lista={ehPorEmpresa ? filtro.lista : (() => {
                    const daEmpresa = ehConsultor ? listaConsultores : ehMecanico ? listaMecanicos : filtro.lista
                    return permitidos ? daEmpresa.filter(n => permitidos.has(normNomePessoa(n))) : daEmpresa
                  })()}
                  selecionado={filtro.aplicado}
                  onSelecionar={filtro.setAplicado}
                  onLimpar={() => filtro.setAplicado(null)}
                  placeholderTodos={ehConsultor || ehMecanico ? 'Selecione um funcionário para ver os valores' : ehSetorTotal ? 'Todas as empresas' : 'Selecione a empresa para ver os valores'}
                  alertaVazio={!ehSetorTotal}
                  opcaoTodos={ehSetorTotal ? 'Todas as empresas' : null}
                  placeholderBusca={ehConsultor ? 'Buscar consultor...' : ehMecanico ? 'Buscar mecânico...' : 'Buscar empresa...'}
                  vazioMsg={ehConsultor ? 'Nenhum consultor encontrado.' : ehMecanico ? 'Nenhum mecânico encontrado.' : 'Nenhuma empresa encontrada.'}
                />
              )
              // Consultor / Mecânico na Matriz: o seletor vai para o lado do "Indicadores de"; no quadro, só quem é.
              if (slotPessoa && (ehConsultor || ehMecanico)) {
                return (
                  <>
                    {createPortal(seletor, slotPessoa)}
                    {/* Sem aviso aqui (22/12/2026): o seletor acima já mostra "Selecione um funcionário…". */}
                    {filtro.aplicado && <span className="text-[11px] font-medium text-slate-500">{filtro.aplicado}</span>}
                  </>
                )
              }
              return seletor
              })()}
            />
          )
        })}
      </div>
  )
}

// Título exibido do quadro (30/12/2026, pedido do usuário): na Honda o GERENTE PÓS-VENDAS aparece como GERENTE DE
// SERVIÇOS, o cargo do cadastro. O título interno não muda (pesos e metas gravados por ele).
const TITULOS_HONDA = { 'GERENTE PÓS-VENDAS': 'GERENTE DE SERVIÇOS' }
const tituloNaTela = (t, matriz) => (matriz === 'honda' && TITULOS_HONDA[t]) || t

// Sub-abas do Bloco 3 - Serviços, nesta ordem (Gerentes · Setores · Equipe, 13/11/2026); ao entrar,
// sempre abre em Gerentes.
const ABAS_SERVICOS = [
  { key: 'gerentes', label: 'Gerentes' },
  { key: 'setores',  label: 'Setores',  quadros: [QUADRO_OFICINA, QUADRO_FUNILARIA, QUADRO_GARANTIA, QUADRO_AGENDAMENTO, QUADRO_PLANOS] },
  // Aba "Individual" (era "Equipe" até 14/11/2026; a key continua 'equipe').
  // CHEFE DE OFICINA e MECÂNICO SÊNIOR LÍDER retirados da Matriz (23/12/2026, pedido do usuário): respondem por setor —
  // os indicadores estão no SETOR DE MECÂNICA. Os quadros continuam no backend (Campanha Pós-Venda usa).
  { key: 'equipe',   label: 'Individual', quadros: [QUADRO_CONSULTOR, QUADRO_MECANICO] },
]

// Seletor "Indicadores de" (22/12/2026, modelo da Matriz Honda): cada quadro do bloco — todos os gerentes, todos os
// setores e os individuais — um por vez. Os de uma empresa só aparecem com ela marcada no cabeçalho.
const QUADROS_GERENTES = ['GERENTE GERAL PÓS-VENDAS', 'GERENTE DE SERVIÇO - CAMPO GRANDE', 'GERENTE FILIAL - DOURADOS',
  'GERENTE FILIAL - TRÊS LAGOAS', 'GERENTE FILIAL - CHAPADÃO DO SUL', 'GERENTE DE PROCESSOS E QUALIDADE']
const GRUPOS_SELETOR = [
  { key: 'gerentes', label: 'Gerentes', quadros: QUADROS_GERENTES },
  ...ABAS_SERVICOS.filter(a => a.quadros),
]
const rotuloBase = (t) => t.toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/ (De|Da|Do|Dos|Das|E) /g, (m) => m.toLowerCase())
// Nomes no seletor com 'de' (22/12/2026, pedido do usuário) — só o texto exibido; o título do quadro (pesos/metas) não muda.
const rotuloQuadro = (t) => rotuloBase(t).replace(/^Gerente Geral Pós-Vendas$/, 'Gerente Geral de Pós-Vendas').replace(/^Gerente Filial /, 'Gerente de Filial ').replace(/^Setor (?!de )/, 'Setor de ').replace(/^Consultor de Plano de Manutenção$/, 'Setor de Venda de Planos de Manutenção')

export default function KpiBloco3Servicos({ periodState: periodoMatriz = null }) {
  // Na Matriz de KPIs o seletor de Visão/Meses fica no topo (acima das abas) e chega por prop.
  const periodoProprio = usePeriodSelector('kpi-matriz')
  const periodState = periodoMatriz || periodoProprio
  const { activePeriods } = periodState
  const { year } = useKpiYear()
  const { hasActionOrDefault } = useAuth()
  const canEdit = hasActionOrDefault('kpi/bloco3-servicos', 'editar')
  // Quadro escolhido lembrado enquanto a aba do navegador estiver aberta (regra das Matrizes, 22/12/2026).
  const daf = useEmpresasDaf()
  const disponivel = (t) => (CASA_DO_GERENTE[t] ? daf.efetivas.includes(CASA_DO_GERENTE[t]) : quadroNaEmpresa(t, daf.efetivas))
  const grupos = GRUPOS_SELETOR.map(g => ({ ...g, quadros: g.quadros.filter(disponivel) })).filter(g => g.quadros.length)
  const todos = grupos.flatMap(g => g.quadros)
  const CHAVE_QUADRO = 'kpi-matriz-bloco3-servicos-quadro'
  const [quadroSel, setQuadroEstado] = useState(() => {
    try { const v = sessionStorage.getItem(CHAVE_QUADRO); if (v) return v } catch { /* sem sessionStorage */ }
    return QUADROS_GERENTES[0]
  })
  const setQuadroSel = (v) => { setQuadroEstado(v); try { sessionStorage.setItem(CHAVE_QUADRO, v) } catch { /* sem sessionStorage */ } }
  // Ao trocar as empresas no cabeçalho (27/12/2026, pedido do usuário), o gerente já vem escolhido: Todas (ou mais de
  // uma) → Gerente Geral de Pós-Vendas; uma empresa só → o gerente daquela loja. Na abertura vale o lembrado/link.
  const chaveEmpresas = daf.efetivas.join('|')
  const primeiraEmpresa = useRef(true)
  useEffect(() => {
    if (primeiraEmpresa.current) { primeiraEmpresa.current = false; return }
    const daLoja = !daf.todas && daf.efetivas.length === 1
      ? Object.keys(CASA_DO_GERENTE).find(t => CASA_DO_GERENTE[t] === daf.efetivas[0]) : null
    setQuadroSel(daLoja || QUADROS_GERENTES[0])
  }, [chaveEmpresas]) // eslint-disable-line react-hooks/exhaustive-deps
  // Quadro que não existe nas empresas marcadas: mostra o primeiro disponível.
  const quadroAtual = todos.includes(quadroSel) ? quadroSel : todos[0]
  const ehGerente = QUADROS_GERENTES.includes(quadroAtual)
  const grupoDoQuadro = GRUPOS_SELETOR.find(g => g.quadros.includes(quadroAtual))
  const [slotPessoa, setSlotPessoa] = useState(null) // ao lado do "Indicadores de" (seletor de funcionário)

  return (
    <div className="px-6 pb-6 pt-3 space-y-5">
      {/* Título, legenda e sub-abas fixos no topo ao rolar a página (como as abas da Matriz). */}
      <div className="sticky top-0 z-20 -mx-6 -mt-3 px-6 pt-3 space-y-5 bg-slate-50">
      <div>
        <h1 className="text-xl font-bold text-slate-800">Indicadores de Serviços</h1>
      </div>

      {!periodoMatriz && <PeriodSelector state={periodState} inlineTrimestral hideLegend modes={MODES_COM_SEMANAL} />}

      {/* Seletor "Indicadores de" no lugar das sub-abas (22/12/2026, mesmo modelo da Matriz Honda): Gerentes, Setores
          ou Individual; legenda de cores à direita. */}
      <div className="flex flex-wrap items-center gap-3 border-b-2 border-blue-600 pb-2">
        <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
          Indicadores de
          <select value={quadroAtual || ''} onChange={e => setQuadroSel(e.target.value)}
            className="h-8 rounded-md border border-blue-300 bg-white px-2 text-xs font-semibold text-blue-800 focus:outline-none focus:border-blue-500">
            {grupos.map(g => (
              <optgroup key={g.key} label={g.label}>
                {g.quadros.map(t => <option key={t} value={t}>{rotuloQuadro(t)}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <span ref={setSlotPessoa} className="flex items-center empty:hidden" />
        {/* Setor Garantia (23/12/2026): o responsável só aparece com uma empresa escolhida — aviso ao lado do seletor. */}
        {quadroAtual && exigeEmpresaParaResponsavel(quadroAtual) && daf.todas && (
          <span className="inline-flex items-center rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-600">
            Selecione a empresa no cabeçalho para ver o responsável
          </span>
        )}
        <span className="ml-auto"><PeriodLegend /></span>
      </div>
      </div>

      {!quadroAtual ? <p className="text-xs text-slate-500">Nenhum quadro para as empresas marcadas.</p>
        : ehGerente
        ? <PosVendaQuadros year={year} activePeriods={activePeriods} mesTotalKey={periodState.mesTotalKey} somenteLeitura={!canEdit} seletorMatriz={!!periodoMatriz} apenas={quadroAtual} />
        : <ServicosQuadros key={grupoDoQuadro?.key} year={year} activePeriods={activePeriods} mesTotalKey={periodState.mesTotalKey} somenteLeitura={!canEdit} grupo={grupoDoQuadro?.quadros} apenas={quadroAtual} seletorMatriz={!!periodoMatriz} slotPessoa={slotPessoa} />}
    </div>
  )
}

// Visualização do Bloco 3 - Serviços só para consulta (pop-up da Campanha Pós-Venda): sem edição de
// peso/meta, na visão Semanal do ano/mês recebidos. Seleção de período própria (não grava nem altera
// a seleção da Matriz de KPIs).
// empresa (opcional): casa já escolhida nos quadros OFICINA / CHEFE DE OFICINA (a da Campanha).
export function Bloco3ServicosVisualizacao({ ano, mes, quadro = null, pessoas = null, empresa = null }) {
  const periodState = usePeriodSelector(null, 'semanal')
  const { activePeriods, setWeekMonth, toggleS } = periodState
  const doServicos = [QUADRO_CONSULTOR, QUADRO_MECANICO, QUADRO_OFICINA, QUADRO_CHEFE_OFICINA, QUADRO_MEC_LIDER, QUADRO_FUNILARIA, QUADRO_GARANTIA, QUADRO_PLANOS].includes(quadro)
  useEffect(() => {
    if (mes >= 1 && mes <= 12) {
      setWeekMonth(`m${String(mes).padStart(2, '0')}`) // marca as semanas do mês (e desmarca o Total)
      toggleS('mtd') // já abre com a coluna Total (do mês) marcada
    }
  }, [mes]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PeriodSelector state={periodState} inlineTrimestral hideLegend modes={MODES_COM_SEMANAL} />
        <PeriodLegend />
      </div>
      {/* quadro: só o quadro do bloco de onde o pop-up foi aberto (ex.: CONSULTOR DE SERVIÇOS). */}
      {(!quadro || !doServicos) && <PosVendaQuadros year={ano} activePeriods={activePeriods} mesTotalKey={periodState.mesTotalKey} somenteLeitura apenas={quadro} />}
      {(!quadro || doServicos) && <ServicosQuadros year={ano} activePeriods={activePeriods} mesTotalKey={periodState.mesTotalKey} somenteLeitura apenas={quadro} pessoasPermitidas={pessoas} empresaOficinaInicial={empresa} />}
    </div>
  )
}
