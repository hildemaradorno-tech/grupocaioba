import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useSessionState } from '../../hooks/useSessionState'
import { useNavigate } from 'react-router-dom'
import { Search, Edit2, Trash2, ShieldAlert, FileText, Activity, Clock, AlertTriangle, RotateCcw, Download, RefreshCw, CheckCircle, XCircle, BarChart2, CheckSquare, Square, Loader2, Info, Eye, Settings, X, BookOpen, MessageSquare } from 'lucide-react'
import { apiService } from '../../services/api'
import MenuEngrenagem from '../../components/MenuEngrenagem'
import { useAuth } from '../../context/AuthContext'
import { useEmpresasGarantias } from '../../hooks/useEmpresasGarantias'
import EngrenagemRegras from './EngrenagemRegras'
import { situacaoPrazoRecusa } from './prazoRecusa'
import { useDatasAprovacao, situacaoFaturamento } from './aprovacaoFaturamento'
import { useEncerramentoMecanico, comMecanico, situacaoMecanico, resumoMecanico, fmtEncerramento } from './encerramentoMecanico'
import { carregarRegrasMes, regraDoMes, prazoSolucaoDoMes, textoFaixaDias } from './regrasGarantiasMes'
import { confirmar } from '../../components/AvisoGlobal'
import { useRegrasFabrica, foraPrazoFabrica, acimaPreAutorizacao, valorTotal, fmtMoedaBR } from './regrasFabrica'
import JustificativaAtrasoModal from './JustificativaAtrasoModal'

const STATUS_MAP = {
  A:  { label: 'Em Análise',                      cor: 'bg-blue-100 text-blue-700' },
  B:  { label: 'B — Em processo de consideração', cor: 'bg-slate-100 text-slate-600' },
  C:  { label: 'C — Fora de Garantia (aceita)',   cor: 'bg-orange-100 text-orange-700' },
  E:  { label: 'E — Nota Fiscal Emitida',         cor: 'bg-blue-100 text-blue-600' },
  F:  { label: 'F — Enviado para Fábrica',        cor: 'bg-blue-200 text-blue-800' },
  G:  { label: 'G — Reivindicação apresentada',   cor: 'bg-sky-100 text-sky-700' },
  M:  { label: 'M — Aprovação por matriz',        cor: 'bg-violet-100 text-violet-700' },
  N:  { label: 'N — Análise Subsidiária DAF',     cor: 'bg-purple-100 text-purple-700' },
  P:  { label: 'P — Enviada para ASI',            cor: 'bg-indigo-100 text-indigo-700' },
  Q:  { label: 'Q — Ag. material (peças)',        cor: 'bg-amber-100 text-amber-700' },
  R:  { label: 'R — Avaliação Subsidiária DAF',   cor: 'bg-pink-100 text-pink-700' },
  S:  { label: 'S — Processo selecionado',        cor: 'bg-teal-100 text-teal-700' },
  T:  { label: 'T — Análise escritório DAF',      cor: 'bg-cyan-100 text-cyan-700' },
  U:  { label: 'U — Fase de crédito',             cor: 'bg-lime-100 text-lime-700' },
  V:  { label: 'V — Reembolso calculado',         cor: 'bg-green-100 text-green-700' },
  W:  { label: 'W — Ag. material/informação',     cor: 'bg-yellow-100 text-yellow-700' },
  X:  { label: 'X — Pronta análise DAF',          cor: 'bg-emerald-100 text-emerald-700' },
  Y:  { label: 'Y — Fase de crédito (conc.)',     cor: 'bg-green-100 text-green-800' },
  FA: { label: 'F — Financeiro APROVADO',         cor: 'bg-green-200 text-green-800' },
  FR: { label: 'F — Financeiro RECUSADO',         cor: 'bg-red-100 text-red-700' },
  Z:  { label: 'Z — Processo recusado',           cor: 'bg-red-200 text-red-800' },
}

// Status A segue a regra Dias para Digitação: D = data de fechamento da OS; até D+N em digitação,
// a partir de D+N+1 atrasada (mesmo critério dos cards A Digitar / Digitação Atrasada).
function getStatusDisplay(item, diasDigitacao) {
  if (item.status_codigo !== 'A') {
    return STATUS_MAP[item.status_codigo] || { label: item.status_codigo, cor: 'bg-slate-100 text-slate-500' }
  }
  const emDigitacao = { label: `A — Em fase de digitação (D+${diasDigitacao})`, cor: 'bg-blue-100 text-blue-700' }
  if (!item.data_fechamento_os) return emDigitacao
  const d = Math.floor((new Date() - new Date(item.data_fechamento_os + 'T12:00:00')) / 86400000)
  return d > diasDigitacao
    ? { label: `A — Digitação Atrasada (>D+${diasDigitacao})`, cor: 'bg-red-100 text-red-700' }
    : emDigitacao
}

const fmt = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

const FILTROS_VAZIOS = { numero_os: '', chassi: '', data_inicio: '', data_fim: '', data_fechamento_inicio: '', data_fechamento_fim: '' }

// Mesmo modelo dos cards do Dashboard: valor em destaque, depois "Qtde O.S. N".
// rodapeRows: linhas abaixo (ex.: Dentro/Fora do prazo), cada uma com quantidade e valor,
// clicáveis para filtrar a tabela.
function CardGrupo({ icon: Icon, label, regra, count, valor, ativo, onClick, st, rodapeRows }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') onClick() }}
      className={`rounded-lg border p-3 text-left transition-all hover:shadow-md w-full cursor-pointer ${st.bg} ${st.border} ${ativo ? 'ring-2 ring-offset-1 ' + st.ring + ' shadow-md' : 'shadow-sm'}`}
    >
      <div className="flex items-center gap-1.5 mb-2">
        <div className={`p-1 rounded ${st.icoBg}`}>
          <Icon className={`h-3 w-3 ${st.icoTxt}`} />
        </div>
        <p className={`text-[9px] font-bold uppercase tracking-wide leading-tight ${st.labelTxt}`}>{label}</p>
      </div>
      {regra && <p className={`text-[9px] leading-tight -mt-1 mb-2 opacity-80 ${st.labelTxt}`}>{regra}</p>}
      <p className={`text-base font-bold ${st.numTxt} leading-none whitespace-nowrap`}>{fmt(valor)}</p>
      <div className={`border-t ${st.divider} mt-2 pt-1.5`}>
        <p className={`text-[11px] font-bold ${st.numTxt}`}>Qtde O.S. {count}</p>
      </div>
      {rodapeRows && (
        <div className={`border-t ${st.divider} mt-1.5 pt-1.5 space-y-0.5 text-[10px]`}>
          {rodapeRows.map(r => (
            <button
              key={r.label}
              type="button"
              onClick={e => { e.stopPropagation(); r.onClick?.() }}
              className={`w-full text-left px-1 -mx-1 py-0.5 rounded transition-colors ${r.ativo ? 'bg-white/60 ring-1 ' + st.ring : 'hover:bg-white/40'}`}
            >
              <span className={`block leading-tight ${st.labelTxt}`}>{r.label}</span>
              <span className="flex items-center justify-between">
                <span className={`font-semibold ${st.numTxt}`}>{r.qtd} OS</span>
                <span className={`font-semibold ${st.numTxt}`}>{fmt(r.valor)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// onLastModified: informa a data do arquivo do SharePoint para o topo de BI — Garantias DAF.
export default function GarantiasDafDashboard({ variante = 'aberto', onLastModified, slotAcoes }) {
  // slotAcoes: espaço na linha das abas de Garantias DAF onde ficam os botões desta tela.
  const naLinhaDasAbas = (el) => (slotAcoes ? createPortal(el, slotAcoes) : el)
  const isAndamento = variante === 'andamento'
  const pfx = isAndamento ? 'daf_and' : 'daf_ab'

  const navigate = useNavigate()
  const { user, hasActionOrDefault } = useAuth()
  // Empresas do usuário (inclusive em "Visualizar como"): filtra Supabase e as linhas do SharePoint.
  const { permiteNome, filtrosEmpresa, carregado: empresasCarregadas } = useEmpresasGarantias()
  const canEditarOS = hasActionOrDefault('garantias-daf', 'editar')
  const canExcluirOS = hasActionOrDefault('garantias-daf', 'excluir')
  const canBuscarNF = hasActionOrDefault('garantias-daf', 'buscar_nf')
  const canJustificar = hasActionOrDefault('garantias-daf', 'justificar_atraso')
  const canRegras = hasActionOrDefault(isAndamento ? 'garantias-daf-andamento' : 'garantias-daf', 'regras')

  const [dados, setDados] = useState([])          // resultado dos filtros avançados (tabela)
  const [dadosTodos, setDadosTodos] = useState([]) // TODOS os registros — nunca filtrado
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filtros, setFiltros] = useSessionState(`${pfx}_filtros`, FILTROS_VAZIOS)
  const [statusFiltro, setStatusFiltro] = useSessionState(`${pfx}_status`, '')
  const [filtroCard, setFiltroCard] = useSessionState(`${pfx}_card`, null)
  const [sortCol, setSortCol] = useSessionState(`${pfx}_sort_col`, 'numero_os')
  const [sortDir, setSortDir] = useSessionState(`${pfx}_sort_dir`, 'asc')
  const [sortColAnd, setSortColAnd] = useSessionState(`${pfx}_and_sort_col`, 'os_numero')
  const [sortDirAnd, setSortDirAnd] = useSessionState(`${pfx}_and_sort_dir`, 'asc')
  const [modalExcluir, setModalExcluir] = useState(false)
  const [importandoPend, setImportandoPend] = useState(false)
  const [progressoImportPend, setProgressoImportPend] = useState(null) // { atual, total }
  const [erroImportLote, setErroImportLote] = useState(null) // { total, exemplo } — resumo dos erros do último lote
  const [spRows, setSpRows]             = useState([])
  // Com Garantista: O.S. de garantia do ROF001_OSAberta_Excel que NÃO estão Encerradas / Pendentes de
  // Autorização de Encerramento (Faturada, Cancelada...) — só O.S., tipo e situação, para os avisos
  const [spOutras, setSpOutras]         = useState([])
  const [spLoading, setSpLoading]       = useState(false)
  const [spLastModified, setSpLastModified] = useState(null)
  const [filtroEmpresaDash, setFiltroEmpresaDash] = useSessionState(`${pfx}_empresa`, '')
  const [filtroTipoOS, setFiltroTipoOS] = useSessionState(`${pfx}_tipo_os`, '')
  const [filtroNaBase, setFiltroNaBase] = useSessionState(`${pfx}_na_base`, '')
  const [idExcluir, setIdExcluir] = useState(null)
  const [nomeExcluir, setNomeExcluir] = useState('')
  const [filtroMais14, setFiltroMais14] = useState(false)
  // Na Oficina: O.S. encerradas pelo mecânico e ainda abertas (ROF036)
  const [filtroMecanico, setFiltroMecanico] = useState(false)
  const mecanico = useEncerramentoMecanico(isAndamento)
  const [filtroTipoOSCard, setFiltroTipoOSCard] = useState('') // sigla clicada no card "Tipos de OS" (Na Oficina)
  const [selecionados, setSelecionados] = useState(new Set())
  const [modalExcluirLote, setModalExcluirLote] = useState(false)
  const [excluindoLote, setExcluindoLote] = useState(false)
  const [empresasDim, setEmpresasDim] = useState([])
  const [siglasGarantia, setSiglasGarantia] = useState(new Set())
  const [buscandoFaturamentoLote, setBuscandoFaturamentoLote] = useState(false)
  const [progressoBuscaLote, setProgressoBuscaLote] = useState(null) // { atual, total }

  // Regras do sistema: dias_digitacao controla A Digitar/Digitação Atrasada; dias_oficina controla o
  // card Mais de N Dias na Oficina; dias_solucao (+ override por tipo de OS em dias_solucao_por_tipo)
  // controla o corte em dia/atrasado dentro de Aguardando Aprovação DAF (fase pós-digitação).
  const [diasDigitacao, setDiasDigitacao] = useState(14)
  const [diasOficina, setDiasOficina] = useState(14)
  const [diasMecanico, setDiasMecanico] = useState(2)
  const [diasSolucao, setDiasSolucao] = useState(14)
  const [diasSolucaoPorTipo, setDiasSolucaoPorTipo] = useState({})
  const [diasRecusa, setDiasRecusa] = useState(15)
  const [diasFaturar, setDiasFaturar] = useState(2)
  // Regras por mês (gar_regras_mes): cada OS usa a do mês em que a contagem começa; mês vazio = geral
  const [regrasMes, setRegrasMes] = useState({})
  // Dia em que cada garantia Aprovada (FA) foi aprovada — card Aprovada (Com Garantista)
  const datasAprovacao = useDatasAprovacao(dados, !isAndamento)
  // Regras da Fábrica (engrenagem): prazos da DAF e valor de pré-autorização — avisos em Com Garantista e Na Oficina
  const regrasFab = useRegrasFabrica()
  const [filtroPreAut, setFiltroPreAut] = useState(false) // Na Oficina: só as O.S. acima do valor de pré-autorização
  // Cores da coluna Dias (tabela Com Garantista) — engrenagem → Regras — Com Garantista
  const [diasCorAmarelo, setDiasCorAmarelo] = useState(20)
  const [diasCorVermelho, setDiasCorVermelho] = useState(30)

  const aplicarRegras = (cfg, meses) => {
    setDiasRecusa(cfg?.dias_recusa ?? 15)
    setDiasFaturar(cfg?.dias_faturar ?? 2)
    setDiasDigitacao(cfg?.dias_digitacao ?? 14)
    setDiasOficina(cfg?.dias_oficina ?? 14)
    setDiasMecanico(cfg?.dias_encerrar_mecanico ?? 2)
    setDiasSolucao(cfg?.dias_solucao ?? 14)
    setDiasSolucaoPorTipo(cfg?.dias_solucao_por_tipo ?? {})
    if (meses) setRegrasMes(meses)
    setDiasCorAmarelo(cfg?.dias_cor_amarelo ?? 20)
    setDiasCorVermelho(cfg?.dias_cor_vermelho ?? 30)
  }
  useEffect(() => {
    apiService.getConfiguracoesGarantias().then(cfg => aplicarRegras(cfg)).catch(() => {})
    carregarRegrasMes().then(setRegrasMes)
  }, [])
  // Prazo de cada OS pela regra do mês de início da contagem
  const digitacaoDe = (g) => regraDoMes(regrasMes, 'dias_digitacao', g.data_fechamento_os, diasDigitacao)
  const oficinaDe = (r) => regraDoMes(regrasMes, 'dias_oficina', r.data_criacao, diasOficina)
  const mecanicoDe = (r) => regraDoMes(regrasMes, 'dias_encerrar_mecanico', r.mecanico_fim, diasMecanico)
  const recusaDe = (g) => regraDoMes(regrasMes, 'dias_recusa', g.data_final_avaliacao || g.data_sg, diasRecusa)

  const loadData = useCallback(async (f = filtros) => {
    setLoading(true); setError(null)
    try {
      // Sempre carrega todos (paginado) para importadosSet e modais
      const todos = await apiService.getAllGarantiasParaImport({ ...filtrosEmpresa })
      setDadosTodos(todos)
      // Carrega resultado filtrado (exclui E e F — ambos ficam em Histórico de O.S.)
      const extraFiltros = isAndamento ? { sem_fechamento: true } : {}
      const garantias = await apiService.getGarantias({ ...f, ...filtrosEmpresa, status_not_in: ['E', 'F'], ...extraFiltros })
      setDados(garantias)
    } catch (err) { setError(err.message || String(err)) }
    finally { setLoading(false) }
  }, [filtros, filtrosEmpresa, isAndamento])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    setFiltros(FILTROS_VAZIOS)
    loadData(FILTROS_VAZIOS)
    apiService.getEmpresas().then(d => setEmpresasDim(d.filter(e => e.ativo !== false))).catch(() => {})
    apiService.getTiposOS().then(tipos => {
      const tiposGarantia = tipos.filter(t => t.classificacao === 'Garantia' && t.sigla)
      setSiglasGarantia(new Set(tiposGarantia.map(t => String(t.sigla).trim().toUpperCase())))
    }).catch(() => {})
  }, [filtrosEmpresa])

  const fetchSharePoint = useCallback(async (force = false) => {
    const BACKEND = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    setSpLoading(true)
    try {
      // aberta não tem cache — GET já lê ao vivo; encerrada tem cache, usa POST para forçar
      const url = isAndamento
        ? `${BACKEND}/api/garantias/sharepoint/aberta`
        : force
          ? `${BACKEND}/api/garantias/sharepoint/encerrada/refresh`
          : `${BACKEND}/api/garantias/sharepoint/encerrada`
      const r = await fetch(url, (!isAndamento && force) ? { method: 'POST' } : undefined)
      const data = r.ok ? await r.json() : []
      const rows = Array.isArray(data) ? data : (data.rows ?? [])
      setSpRows(rows)
      setSpOutras(Array.isArray(data.outras) ? data.outras : [])
      if (data.lastModified) setSpLastModified(data.lastModified)
    } catch {}
    finally { setSpLoading(false) }
  }, [isAndamento])

  useEffect(() => { fetchSharePoint() }, [fetchSharePoint])
  useEffect(() => { onLastModified?.(spLastModified) }, [spLastModified, onLastModified])

  const empresaFantasiaMap = useMemo(() => {
    const m = new Map()
    for (const e of empresasDim) m.set(e.id, e.empresa_fantasia || e.nome_empresa || e.nome_empresa_sistema || '')
    return m
  }, [empresasDim])

  // Mapa nome_empresa_sistema → empresa_fantasia (correspondência direta sem normalização)
  const sistemaNomeMap = useMemo(() => {
    const m = new Map()
    for (const e of empresasDim) {
      const sistema = String(e.nome_empresa_sistema || '').trim()
      if (sistema) m.set(sistema, e.empresa_fantasia || sistema)
    }
    return m
  }, [empresasDim])

  const empresaNome = useCallback((item) => {
    if (item.empresa_id) {
      const byId = empresaFantasiaMap.get(item.empresa_id)
      if (byId) return byId
    }
    if (item.empresa_nome) {
      const bySistema = sistemaNomeMap.get(String(item.empresa_nome).trim())
      if (bySistema) return bySistema
    }
    return item.empresa_nome || '—'
  }, [empresaFantasiaMap, sistemaNomeMap])

  // Extrai só o código do tipo: "G01 - GARANTIA NORMAL..." → "G01"
  const tipoCode = (s) => String(s || '').trim().split(' ')[0].toUpperCase()

  // Chave composta numero_os||código_tipo — construída sempre sobre TODOS os registros
  const importadosSet = useMemo(
    () => new Set(dadosTodos.map(d =>
      `${String(d.numero_os).trim()}||${tipoCode(d.tipo_os_sigla) || tipoCode(d.tipo_garantia_descricao)}`
    )),
    [dadosTodos]
  )
  // Fallback A: Supabase tem numero_os mas sem tipo registrado
  const importadosSemTipo = useMemo(
    () => new Set(
      dadosTodos
        .filter(d => !tipoCode(d.tipo_os_sigla) && !tipoCode(d.tipo_garantia_descricao))
        .map(d => String(d.numero_os).trim())
    ),
    [dadosTodos]
  )
  // Fallback B: todos os numero_os — usado quando SharePoint não retorna tipo
  const importadosTodosPorOS = useMemo(
    () => new Set(dadosTodos.map(d => String(d.numero_os).trim())),
    [dadosTodos]
  )

  // Set de chaves OS||tipo vindas do SharePoint — para cruzamento na tabela Aberto
  const spSet = useMemo(
    () => new Set(spRows.map(r =>
      `${String(r.os_numero ?? '').trim()}||${tipoCode(r.tipo_os_sigla) || tipoCode(r.tipo_os_descricao)}`
    )),
    [spRows]
  )
  const chaveGarantia = (item) => `${String(item.numero_os ?? '').trim()}||${tipoCode(item.tipo_os_sigla) || tipoCode(item.tipo_garantia_descricao)}`
  // Na base = O.S. Encerrada no ROF001_OSAberta_Excel
  const isNaBase = (item) => spSet.has(chaveGarantia(item))
  // Situação da O.S. no Dealer.net (ROF001_OSAberta_Excel); null = O.S. não está no arquivo
  const situacaoSp = useMemo(() => {
    const m = new Map()
    for (const r of [...spOutras, ...spRows]) {
      if (!r.situacao) continue
      m.set(`${String(r.os_numero ?? '').trim()}||${tipoCode(r.tipo_os_sigla) || tipoCode(r.tipo_os_descricao)}`, r.situacao)
    }
    return m
  }, [spRows, spOutras])
  const situacaoDe = (item) => situacaoSp.get(chaveGarantia(item)) || null



  // Pré-computa _empresa direto do SharePoint, sem cruzamento com Supabase
  const spRowsEnriquecidos = useMemo(() => spRows.filter(r => permiteNome(r.empresa_nome)).map(r => ({
    ...comMecanico(r, mecanico.mapa),
    _empresa: String(r.empresa_nome || '').trim() || '—'
  })), [spRows, permiteNome, mecanico.mapa])

  const spEmpresaNome = useCallback((r) => r._empresa || String(r.empresa_nome || '').trim() || '—', [])

  const empresasDisponiveis = useMemo(() => {
    const list = isAndamento
      ? spRowsEnriquecidos.map(r => r._empresa)
      : dadosTodos.map(d => empresaNome(d))
    return Array.from(new Set(list.filter(Boolean))).sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [dadosTodos, spRowsEnriquecidos, isAndamento, empresaNome])

  // Limpa filtroEmpresaDash se o valor salvo não bate com nenhuma opção disponível (evita stale do localStorage)
  useEffect(() => {
    if (filtroEmpresaDash && empresasDisponiveis.length > 0 && !empresasDisponiveis.includes(filtroEmpresaDash)) {
      setFiltroEmpresaDash('')
    }
  }, [empresasDisponiveis]) // eslint-disable-line react-hooks/exhaustive-deps

  // Registros do SharePoint em andamento com filtros aplicados
  const spAndamentoFiltrado = useMemo(() => {
    if (!isAndamento) return []
    let rows = [...spRowsEnriquecidos]
    if (siglasGarantia.size > 0) rows = rows.filter(r => siglasGarantia.has(tipoCode(r.tipo_os_sigla)))
    if (filtros.numero_os?.trim()) rows = rows.filter(r => r.os_numero.includes(filtros.numero_os.trim()))
    if (filtros.chassi?.trim()) {
      const q = filtros.chassi.toLowerCase().trim()
      rows = rows.filter(r =>
        r.veiculo_chassi.toLowerCase().includes(q) ||
        (r.veiculo_placa || '').toLowerCase().includes(q)
      )
    }
    if (filtroEmpresaDash) rows = rows.filter(r => r._empresa === filtroEmpresaDash)
    if (filtros.data_inicio) rows = rows.filter(r => r.data_criacao >= filtros.data_inicio)
    if (filtros.data_fim) rows = rows.filter(r => r.data_criacao <= filtros.data_fim)
    return rows
  }, [spRowsEnriquecidos, isAndamento, filtros, filtroEmpresaDash, siglasGarantia])

  const handleSortAnd = (col) => {
    if (sortColAnd === col) setSortDirAnd(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortColAnd(col); setSortDirAnd('asc') }
  }

  const spAndamentoOrdenado = useMemo(() => {
    const diasAberto = (r) => r.data_criacao
      ? Math.floor((new Date() - new Date(r.data_criacao + 'T12:00:00')) / 86400000)
      : -1
    let base = filtroMais14
      ? spAndamentoFiltrado.filter(r => diasAberto(r) > oficinaDe(r))
      : spAndamentoFiltrado
    if (filtroMecanico) base = base.filter(r => r.dias_mecanico != null)
    if (filtroPreAut) base = base.filter(r => acimaPreAutorizacao(r.total, regrasFab))
    if (filtroTipoOSCard) base = base.filter(r => (r.tipo_os_sigla?.trim() || '—') === filtroTipoOSCard)
    const arr = [...base]
    arr.sort((a, b) => {
      if (sortColAnd === 'total') {
        return sortDirAnd === 'asc' ? a.total - b.total : b.total - a.total
      }
      if (sortColAnd === 'dias_mecanico') {
        const da = a.dias_mecanico ?? -1, db = b.dias_mecanico ?? -1
        return sortDirAnd === 'asc' ? da - db : db - da
      }
      if (sortColAnd === 'dias_aberto') {
        return sortDirAnd === 'asc' ? diasAberto(a) - diasAberto(b) : diasAberto(b) - diasAberto(a)
      }
      const va = String(a[sortColAnd] ?? '').toLowerCase()
      const vb = String(b[sortColAnd] ?? '').toLowerCase()
      const cmp = va.localeCompare(vb, 'pt-BR', { numeric: true })
      return sortDirAnd === 'asc' ? cmp : -cmp
    })
    return arr
  }, [spAndamentoFiltrado, filtroMais14, filtroTipoOSCard, sortColAnd, sortDirAnd, diasOficina, filtroMecanico, regrasMes, filtroPreAut, regrasFab]) // eslint-disable-line react-hooks/exhaustive-deps

  const tiposOsDisponiveis = useMemo(
    () => Array.from(new Set(dadosTodos.map(d => d.tipo_garantia_descricao).filter(Boolean))).sort(),
    [dadosTodos]
  )

  // Mapa sigla → descrição completa (ex: "G07" → "G07 - GARANTIA COMPLEMENTAR (MEC)")
  // Usado para enriquecer dados do SharePoint que chegam sem descrição
  const tipoOsDescMap = useMemo(() => {
    const map = new Map()
    for (const d of dadosTodos) {
      if (d.tipo_os_sigla?.trim() && d.tipo_garantia_descricao)
        map.set(d.tipo_os_sigla.trim(), d.tipo_garantia_descricao)
    }
    return map
  }, [dadosTodos])


  const dadosBase = useMemo(() => {
    let base = dados
    if (filtroEmpresaDash) base = base.filter(d => empresaNome(d) === filtroEmpresaDash)
    if (filtroTipoOS) base = base.filter(d => d.tipo_garantia_descricao === filtroTipoOS)
    return base
  }, [dados, filtroEmpresaDash, filtroTipoOS, empresaFantasiaMap])

  // OS que não foram encontradas no arquivo SharePoint — só faz sentido na tela Aberto
  // (situação no ROF001_OSAberta_Excel diferente de Encerrada:
  // Faturada, Cancelada... ou fora do arquivo). As Faturadas seguem pelo "Buscar NF" para o Histórico de O.S.
  const grpForaDaAba = !isAndamento ? dadosBase.filter(g => !isNaBase(g)) : []
  // Situações em que a O.S. voltou a ficar aberta (inclui Pendente de Autorização de Encerramento: cadastrada
  // como Encerrada e não faturada, mas no arquivo não está mais Encerrada → aviso Reabertas)
  const ehSitAberta = (s) => /em andamento|pendente autoriza[cç][aã]o abertura|pendente de autoriza[cç][aã]o de encerramento/i.test(s || '')
  // Sem faturamento e não aberta (Cancelada, Pendente Autorização Cancelamento, Não Autorizada Abertura…):
  // aviso próprio com botão Excluir (tela de confirmação)
  const grpExcluirSemFat = grpForaDaAba.filter(g => { const s = situacaoDe(g); return !!s && s !== 'Faturada' && !ehSitAberta(s) })
  const idsExcluirSemFat = new Set(grpExcluirSemFat.map(g => g.id))
  // Dois avisos com Excluir: Canceladas (inclui Pendente Autorização Cancelamento) e as demais
  const ehPendCancel = (s) => /pendente autoriza[cç][aã]o cancelamento/i.test(s || '')
  const grpCanceladas = grpExcluirSemFat.filter(g => /cancel/i.test(situacaoDe(g)) && !ehPendCancel(situacaoDe(g)))
  const grpPendCancel = grpExcluirSemFat.filter(g => ehPendCancel(situacaoDe(g)))
  const grpOutrasSemFat = grpExcluirSemFat.filter(g => !/cancel/i.test(situacaoDe(g)))
  // Reabertas (Em Andamento, Pendente Autorização Abertura, Pendente de Autorização de Encerramento): aviso com Excluir
  const grpReabertas = grpForaDaAba.filter(g => ehSitAberta(situacaoDe(g)))
  const idsReabertas = new Set(grpReabertas.map(g => g.id))
  // Demais (Faturada ou fora do arquivo): aviso com Buscar NF
  const grpNaoEncontrado = grpForaDaAba.filter(g => !idsExcluirSemFat.has(g.id) && !idsReabertas.has(g.id))
  const contagemNaoEncontrado = { faturada: 0, outras: 0, fora: 0 }
  for (const g of grpNaoEncontrado) {
    const s = situacaoDe(g)
    if (!s) contagemNaoEncontrado.fora++
    else if (s === 'Faturada') contagemNaoEncontrado.faturada++
    else contagemNaoEncontrado.outras++
  }
  const grpDoAviso = (k) => (k === 'canceladas' ? grpCanceladas : k === 'pend_cancel' ? grpPendCancel : k === 'reabertas' ? grpReabertas : grpOutrasSemFat)

  // Busca faturamento (ROF017) somente para as OS do alerta "não encontrada no SharePoint"
  // (grpNaoEncontrado) — são as candidatas a já terem sido faturadas ou canceladas.
  // Se encontrar NF emitida, grava os dados de faturamento e muda status para 'E',
  // fazendo a OS sair desta lista e passar a aparecer em Histórico de O.S.
  const handleBuscarFaturamentoLote = useCallback(async () => {
    if (grpNaoEncontrado.length === 0) return
    const ok = await confirmar(
      `Buscar faturamento para ${grpNaoEncontrado.length} O.S. que não estão mais como Encerradas no Dealer.net?\n\nAs OS com Nota Fiscal emitida terão o status alterado automaticamente para "E — Nota Fiscal Emitida" e passarão a aparecer em Histórico de O.S.`
    )
    if (!ok) return

    setBuscandoFaturamentoLote(true)
    setProgressoBuscaLote({ atual: 0, total: grpNaoEncontrado.length })
    const BACKEND = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    let encontrados = 0
    let naoEncontrados = 0
    let erros = 0

    try {
      for (let i = 0; i < grpNaoEncontrado.length; i++) {
        const item = grpNaoEncontrado[i]
        setProgressoBuscaLote({ atual: i + 1, total: grpNaoEncontrado.length })

        // Prioriza a sigla embutida na própria descrição — evita usar tipo_os_sigla desatualizado
        // quando a OS tem múltiplas linhas/tipos no ROF001 (mesma causa do bug de sigla trocada).
        const candidatoDesc = (item.tipo_garantia_descricao?.trim() || '').split(' ')[0].toUpperCase()
        const siglaDaDescricao = /^[A-Z]\d{2,3}$/.test(candidatoDesc) ? candidatoDesc : ''
        const sigla = (siglaDaDescricao || item.tipo_os_sigla?.trim() || '').toUpperCase()
        if (!item.numero_os?.trim() || !sigla) { naoEncontrados++; continue }

        try {
          const params = new URLSearchParams()
          params.set('tipoSigla', sigla)
          if (item.tipo_garantia_descricao?.trim()) params.set('tipoOS', item.tipo_garantia_descricao.trim())
          if (item.chassi?.trim()) params.set('chassi', item.chassi.trim())
          if (item.data_abertura_os) params.set('dataAbertura', String(item.data_abertura_os).slice(0, 10))
          const res = await fetch(`${BACKEND}/api/garantias/faturamento/${encodeURIComponent(item.numero_os.trim())}?${params}`)

          if (res.status === 404) { naoEncontrados++; continue }
          if (!res.ok) { erros++; continue }

          const data = await res.json()
          const nfEmitida = data.nf_numeros?.trim() && data.nf_data_emissao?.trim()
          if (!nfEmitida) { naoEncontrados++; continue }

          const nfListaJson = data.notas_fiscais?.length ? JSON.stringify(data.notas_fiscais) : null

          await apiService.updateGarantia(
            item.id,
            {
              numero_nf:          data.nf_numeros,
              data_emissao_nf:    data.nf_data_emissao,
              nf_valor_produto:   data.nf_valor_produto  ?? null,
              nf_valor_servico:   data.nf_valor_servico  ?? null,
              nf_margem_contabil: data.nf_margem_contabil ?? null,
              nf_lista_json:      nfListaJson,
              status_codigo:      'E',
            },
            user?.email,
            item.status_codigo
          )
          encontrados++
        } catch {
          erros++
        }
      }

      await loadData()
      alert(
        `Busca de faturamento concluída:\n` +
        `✅ ${encontrados} OS com NF emitida — status alterado para E e movida(s) para Histórico de O.S.\n` +
        `⏳ ${naoEncontrados} sem NF emitida ainda\n` +
        (erros > 0 ? `❌ ${erros} erro(s) na busca` : '')
      )
    } finally {
      setBuscandoFaturamentoLote(false)
      setProgressoBuscaLote(null)
    }
  }, [grpNaoEncontrado, user, loadData])

  // Só OS de tipos classificados como Garantia (Cadastro de Tipos de OS). Sem a lista carregada,
  // não há o que importar — evita trazer todos os tipos do arquivo de OS encerradas.
  const pendFechadas = useMemo(
    () => (loading || siglasGarantia.size === 0 || !empresasCarregadas) ? [] : spRows.filter(r => {
      if (!permiteNome(r.empresa_nome)) return false
      const osNum    = String(r.os_numero ?? '').trim()
      const tipoSP   = tipoCode(r.tipo_os_sigla) || tipoCode(r.tipo_os_descricao)
      if (!siglasGarantia.has(tipoSP)) return false
      const key      = `${osNum}||${tipoSP}`
      const jaImportado = importadosSet.has(key)
        || importadosSemTipo.has(osNum)
        || importadosTodosPorOS.has(osNum)
      return !jaImportado &&
        (!filtroEmpresaDash || r.empresa_nome === filtroEmpresaDash || empresaNome(r) === filtroEmpresaDash)
    }),
    [spRows, importadosSet, importadosSemTipo, importadosTodosPorOS, loading, filtroEmpresaDash, siglasGarantia, empresasCarregadas, permiteNome]
  )

  // nome (fantasia/sistema/oficial, lowercase) → empresa_id — usado para resolver empresa_id
  // ao importar OS direto do SharePoint (mesma lógica de GarantiasDafImportModal).
  const empresaLookup = useMemo(() => {
    const map = new Map()
    for (const e of empresasDim) {
      if (e.empresa_fantasia) map.set(e.empresa_fantasia.toLowerCase().trim(), e.id)
      if (e.nome_empresa) map.set(e.nome_empresa.toLowerCase().trim(), e.id)
      if (e.nome_empresa_sistema) map.set(e.nome_empresa_sistema.toLowerCase().trim(), e.id)
    }
    return map
  }, [empresasDim])
  const findEmpresaId = useCallback(
    (nome) => nome ? (empresaLookup.get(nome.toLowerCase().trim()) || null) : null,
    [empresaLookup]
  )

  // Importa direto do SharePoint (ROF001_OSAberta_Excel <ano>: só as Encerradas) todas as OS pendentes. Disparado
  // automaticamente pelo efeito logo abaixo (ao acessar a tela ou clicar em "Atualizar") — sem
  // modal de seleção nem confirmação, os dados já vêm completos do arquivo.
  const handleImportarLote = useCallback(async () => {
    if (pendFechadas.length === 0) return

    setImportandoPend(true)
    setErroImportLote(null)
    setProgressoImportPend({ atual: 0, total: pendFechadas.length })
    let erros = 0
    let exemploErro = ''

    for (let i = 0; i < pendFechadas.length; i++) {
      const row = pendFechadas[i]
      setProgressoImportPend({ atual: i + 1, total: pendFechadas.length })
      try {
        await apiService.createGarantia(
          {
            numero_os:               row.os_numero,
            empresa_id:              findEmpresaId(row.empresa_nome),
            empresa_nome:            row.empresa_nome,
            cliente:                 row.proprietario_veiculo,
            consultor_nome:          row.consultor_nome,
            tipo_garantia_descricao: row.tipo_os_descricao || '',
            tipo_os_sigla:           row.tipo_os_sigla || '',
            chassi:                  row.veiculo_chassi,
            placa:                   row.veiculo_placa || null,
            valor_pecas:             row.produto,
            valor_servicos:          row.servico,
            data_abertura_os:        row.data_criacao,
            fechado:                 !!row.fechado_data,
            data_fechamento_os:      row.fechado_data || null,
            status_codigo:           'A',
          },
          user?.email
        )
      } catch (err) {
        erros++
        if (!exemploErro) exemploErro = err?.message || String(err)
        console.error('[Importar OS SharePoint]', row.os_numero, err)
      }
    }

    await loadData()
    setImportandoPend(false)
    setProgressoImportPend(null)
    setErroImportLote(erros > 0 ? { total: erros, exemplo: exemploErro } : null)
  }, [pendFechadas, findEmpresaId, user, loadData])

  // Importação automática: cada leitura do SharePoint concluída (ao acessar a tela ou clicar em
  // "Atualizar") deixa uma importação pendente, que roda uma única vez quando as garantias e a lista
  // de tipos de garantia já estiverem carregadas. Mudar filtro não reimporta (a pendência já foi consumida).
  const spLoadingPrevRef = useRef(false)
  const autoImportPendenteRef = useRef(false)
  useEffect(() => {
    if (isAndamento) return
    if (spLoadingPrevRef.current && !spLoading) autoImportPendenteRef.current = true
    spLoadingPrevRef.current = spLoading
    if (!autoImportPendenteRef.current || spLoading || loading || importandoPend || siglasGarantia.size === 0 || !empresasCarregadas) return
    autoImportPendenteRef.current = false
    if (pendFechadas.length > 0) handleImportarLote()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spLoading, loading, siglasGarantia, importandoPend, empresasCarregadas])

  const handleFiltroChange = (e) => {
    const { name, value } = e.target
    setFiltros(prev => ({ ...prev, [name]: value }))
  }

  const handleBuscar = (e) => { e.preventDefault(); loadData(filtros) }
  const handleLimpar = () => { setFiltros(FILTROS_VAZIOS); setStatusFiltro(''); setFiltroCard(null); loadData(FILTROS_VAZIOS) }

  const confirmarExcluir = (item) => {
    setIdExcluir(item.id)
    setNomeExcluir(`OS ${item.numero_os}`)
    setModalExcluir(true)
  }

  const handleExcluir = async () => {
    try { await apiService.deleteGarantia(idExcluir); await loadData(filtros) }
    catch (err) { alert('Erro ao excluir: ' + (err.message || String(err))) }
    finally { setModalExcluir(false) }
  }

  // Aviso "sem faturamento e não abertas" → Excluir (tela de confirmação com a lista)
  // Clique num aviso: filtra a tabela só com as O.S. dele (limpa card e status selecionados, que
  // somariam ao filtro) e rola a tela até a tabela. Clicar de novo no mesmo aviso limpa.
  const tabelaAbertoRef = useRef(null)
  const clicarAviso = (key) => {
    const ativar = filtroNaBase !== key
    setFiltroNaBase(ativar ? key : '')
    if (ativar) {
      setFiltroCard(null)
      setStatusFiltro('')
      setTimeout(() => tabelaAbertoRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    }
  }

  // modalExcluirSemFat: null | 'canceladas' | 'pend_cancel' | 'reabertas' | 'excluir' (qual aviso abriu a confirmação)
  const [modalExcluirSemFat, setModalExcluirSemFat] = useState(null)
  // Justificativa de atraso (Com Garantista): última justificativa de cada garantia atrasada
  const [justifMap, setJustifMap] = useState(() => new Map())
  const [modalJustif, setModalJustif] = useState(null)
  const [excluindoSemFat, setExcluindoSemFat] = useState(false)
  const handleExcluirSemFat = async () => {
    setExcluindoSemFat(true)
    let erros = 0
    for (const g of grpDoAviso(modalExcluirSemFat)) {
      try { await apiService.deleteGarantia(g.id) }
      catch { erros++ }
    }
    if (filtroNaBase === modalExcluirSemFat) setFiltroNaBase('')
    setModalExcluirSemFat(null)
    setExcluindoSemFat(false)
    await loadData(filtros)
    if (erros > 0) alert(`${erros} registro(s) não puderam ser excluídos.`)
  }

  const handleExcluirLote = async () => {
    setExcluindoLote(true)
    const ids = [...selecionados]
    let erros = 0
    for (const id of ids) {
      try { await apiService.deleteGarantia(id) }
      catch { erros++ }
    }
    setSelecionados(new Set())
    setModalExcluirLote(false)
    setExcluindoLote(false)
    await loadData(filtros)
    if (erros > 0) alert(`${erros} registro(s) não puderam ser excluídos.`)
  }

  const toggleSelecionado = (id) =>
    setSelecionados(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n })

  const toggleTodos = () =>
    setSelecionados(prev =>
      sortedDados.every(d => prev.has(d.id))
        ? new Set()
        : new Set(sortedDados.map(d => d.id))
    )

  const handleCardClick = (key) => {
    setFiltroCard(prev => prev === key ? null : key)
    setStatusFiltro('')
  }

  const STATUS_ANDAMENTO_GRUPO = ['B','C','E','G','M','N','P','Q','R','S','T','U','V','W','X','Y']
  const hoje = new Date()

  const diasParado = (g) => {
    if (!g.atualizado_em) return 0
    return Math.floor((hoje - new Date(g.atualizado_em)) / 86400000)
  }

  // Dias desde a inclusão da digitação da garantia (criado_em) — usado pra separar Aguardando
  // Aprovação DAF em dentro do prazo x atrasado, pela regra "Dias para Solucionar".
  const diasDesdeDigitacao = (g) => {
    if (!g.criado_em) return 0
    return Math.floor((hoje - new Date(g.criado_em)) / 86400000)
  }

  // Prazo de solução aplicável à garantia: override por tipo de OS (sigla), ou o valor global.
  // Regra do mês da digitação (criado_em): tipo no mês → geral do mês → tipo geral → geral.
  const prazoSolucao = (g) => prazoSolucaoDoMes(regrasMes, g.tipo_os_sigla, g.criado_em, diasSolucaoPorTipo, diasSolucao)

  const isDigAtrasada = (g) => {
    if (g.status_codigo !== 'A' || !g.data_fechamento_os) return false
    return Math.floor((hoje - new Date(g.data_fechamento_os + 'T12:00:00')) / 86400000) > digitacaoDe(g)
  }

  const grpADigitar  = dadosBase.filter(g => g.status_codigo === 'A' && !isDigAtrasada(g))
  const grpAtrasado  = dadosBase.filter(g => isDigAtrasada(g))
  const grpAndamento = dadosBase.filter(g => STATUS_ANDAMENTO_GRUPO.includes(g.status_codigo))
  const grpAnd15     = grpAndamento.filter(g => diasDesdeDigitacao(g) >= prazoSolucao(g))
  const grpAndEmDia  = grpAndamento.filter(g => diasDesdeDigitacao(g) < prazoSolucao(g))
  // Texto do card: um prazo só quando todas as OS do card têm o mesmo; senão a faixa (menor a maior).
  const prazosAnd = [...new Set(grpAndamento.map(prazoSolucao))].sort((a, b) => a - b)
  const prazoAndTexto = prazosAnd.length === 0
    ? `${diasSolucao} dias`
    : prazosAnd.length === 1
      ? `${prazosAnd[0]} dia${prazosAnd[0] === 1 ? '' : 's'}`
      : `${prazosAnd[0]} a ${prazosAnd[prazosAnd.length - 1]} dias`
  const grpAprovada  = dadosBase.filter(g => g.status_codigo === 'FA')
  // Aprovada: prazo para faturar, contado do dia em que virou FA (regra do mês desse dia)
  const faturarDe = (g) => regraDoMes(regrasMes, 'dias_faturar', datasAprovacao.get(g.id), diasFaturar)
  const grpAprovPrazo = grpAprovada.filter(g => situacaoFaturamento(datasAprovacao.get(g.id), faturarDe(g)) === 'prazo')
  const grpAprovFora  = grpAprovada.filter(g => situacaoFaturamento(datasAprovacao.get(g.id), faturarDe(g)) === 'fora')
  const faturarTexto = textoFaixaDias(grpAprovada.map(faturarDe), regraDoMes(regrasMes, 'dias_faturar', new Date(), diasFaturar))
  const grpRecusas   = dadosBase.filter(g => ['FR','Z'].includes(g.status_codigo))
  // Prazo para tratar recusa (Regras do Sistema), contado da Data Final Avaliação
  const grpRecPrazo  = grpRecusas.filter(g => situacaoPrazoRecusa(g, recusaDe(g)) === 'prazo')
  const grpRecFora   = grpRecusas.filter(g => situacaoPrazoRecusa(g, recusaDe(g)) === 'fora')
  // Textos dos cards: um prazo só, ou a faixa quando as OS caem em meses com regras diferentes
  const digitacaoTexto = textoFaixaDias(dadosBase.filter(g => g.status_codigo === 'A').map(digitacaoDe), regraDoMes(regrasMes, 'dias_digitacao', new Date(), diasDigitacao))
  // Regras da Fábrica: O.S. que passaram do limite da DAF (SHC, documentos fiscais, reapresentação) e acima do
  // valor de pré-autorização — avisos clicáveis no topo (filtroNaBase 'fab_prazo' / 'fab_preaut')
  const foraFabMap = new Map()
  for (const g of dadosBase) { const f = foraPrazoFabrica(g, regrasFab, datasAprovacao.get(g.id)); if (f.length) foraFabMap.set(g.id, f) }
  const grpForaFabrica = !isAndamento ? dadosBase.filter(g => foraFabMap.has(g.id)) : []
  const grpPreAut = !isAndamento ? dadosBase.filter(g => acimaPreAutorizacao(valorTotal(g), regrasFab)) : []
  const contaForaFab = { shc: 0, fiscal: 0, reapresentacao: 0 }
  for (const l of foraFabMap.values()) for (const f of l) contaForaFab[f.chave]++
  const recusaTexto = textoFaixaDias(grpRecusas.map(recusaDe), regraDoMes(regrasMes, 'dias_recusa', new Date(), diasRecusa))

  // Justificativa de atraso: garantia atrasada = qualquer card "fora do prazo" ou fora do prazo da DAF.
  // motivosAtraso devolve os textos (vão gravados junto da justificativa e aparecem na janela).
  const motivosAtraso = (g) => {
    const m = []
    if (isDigAtrasada(g)) m.push('Digitação atrasada')
    if (STATUS_ANDAMENTO_GRUPO.includes(g.status_codigo) && diasDesdeDigitacao(g) >= prazoSolucao(g)) m.push('Aguardando aprovação fora do prazo')
    if (g.status_codigo === 'FA' && situacaoFaturamento(datasAprovacao.get(g.id), faturarDe(g)) === 'fora') m.push('Aprovada fora do prazo de faturar')
    if (['FR', 'Z'].includes(g.status_codigo) && situacaoPrazoRecusa(g, recusaDe(g)) === 'fora') m.push('Recusa fora do prazo')
    for (const f of foraFabMap.get(g.id) || []) m.push(f.texto)
    return m
  }
  const atrasoMap = new Map()
  if (!isAndamento) for (const g of dadosBase) { const m = motivosAtraso(g); if (m.length) atrasoMap.set(g.id, m) }
  const idsAtrasoKey = [...atrasoMap.keys()].sort().join(',')
  useEffect(() => {
    if (!idsAtrasoKey) return
    let vivo = true
    apiService.getUltimasJustificativas(idsAtrasoKey.split(','))
      .then(m => { if (vivo) setJustifMap(m) })
      .catch(e => console.warn('[Garantias] justificativas:', e?.message || e))
    return () => { vivo = false }
  }, [idsAtrasoKey])
  const hojeISO = new Date().toLocaleDateString('sv')
  const grpSemJustif = dadosBase.filter(g => atrasoMap.has(g.id) && !justifMap.has(g.id))
  const grpPrevVencida = dadosBase.filter(g => atrasoMap.has(g.id) && justifMap.get(g.id)?.data_previsao < hojeISO)

  const sumValor = (arr) => arr.reduce((s, g) => s + Number(g.valor_pecas||0) + Number(g.valor_servicos||0), 0)

  const totalValorPecas   = useMemo(() => dadosBase.reduce((s, g) => s + Number(g.valor_pecas    || 0), 0), [dadosBase])
  const totalValorServicos= useMemo(() => dadosBase.reduce((s, g) => s + Number(g.valor_servicos || 0), 0), [dadosBase])
  const totalValorGeral   = totalValorPecas + totalValorServicos

  const statusesPresentes = Object.keys(STATUS_MAP).filter(k => dadosBase.some(g => g.status_codigo === k))

  const dadosFiltrados = (() => {
    let base
    if (filtroCard) {
      switch (filtroCard) {
        case 'a_digitar':   base = grpADigitar; break
        case 'atrasado':    base = grpAtrasado; break
        case 'andamento':   base = grpAndamento; break
        case 'andamento15': base = grpAnd15; break
        case 'andamento_em_dia': base = grpAndEmDia; break
        case 'aprovada':    base = grpAprovada; break
        case 'aprovada_prazo': base = grpAprovPrazo; break
        case 'aprovada_fora':  base = grpAprovFora; break
        case 'recusas':     base = grpRecusas; break
        case 'recusas_prazo': base = grpRecPrazo; break
        case 'recusas_fora':  base = grpRecFora; break
        default: base = dadosBase
      }
    } else {
      base = statusFiltro ? dadosBase.filter(g => g.status_codigo === statusFiltro) : dadosBase
    }
    if (filtroNaBase === 'fab_prazo') return base.filter(g => foraFabMap.has(g.id))
    if (filtroNaBase === 'fab_preaut') return base.filter(g => acimaPreAutorizacao(valorTotal(g), regrasFab))
    if (filtroNaBase === 'sem_justif') return base.filter(g => atrasoMap.has(g.id) && !justifMap.has(g.id))
    if (filtroNaBase === 'prev_vencida') return base.filter(g => atrasoMap.has(g.id) && justifMap.get(g.id)?.data_previsao < hojeISO)
    if (filtroNaBase === 'sim') return base.filter(g => isNaBase(g))
    if (filtroNaBase === 'nao') return base.filter(g => !isNaBase(g) && !idsExcluirSemFat.has(g.id) && !idsReabertas.has(g.id))
    if (filtroNaBase === 'reabertas') return base.filter(g => idsReabertas.has(g.id))
    if (filtroNaBase === 'excluir') return base.filter(g => idsExcluirSemFat.has(g.id) && !/cancel/i.test(situacaoDe(g)))
    if (filtroNaBase === 'canceladas') return base.filter(g => idsExcluirSemFat.has(g.id) && /cancel/i.test(situacaoDe(g)) && !ehPendCancel(situacaoDe(g)))
    if (filtroNaBase === 'pend_cancel') return base.filter(g => idsExcluirSemFat.has(g.id) && ehPendCancel(situacaoDe(g)))
    return base
  })()

  // Dias da O.S.: da data de criação até hoje (coluna Dias da tabela Com Garantista)
  const diasDaOS = (g) => g.data_abertura_os
    ? Math.max(0, Math.floor((new Date() - new Date(g.data_abertura_os + 'T12:00:00')) / 86400000))
    : null

  const handleSort = (col) => {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortCol(col); setSortDir('asc') }
  }

  const sortedDados = useMemo(() => {
    const arr = [...dadosFiltrados]
    arr.sort((a, b) => {
      let va, vb
      if (sortCol === 'dias_os') {
        va = diasDaOS(a) ?? -1
        vb = diasDaOS(b) ?? -1
        return sortDir === 'asc' ? va - vb : vb - va
      }
      if (sortCol === 'total') {
        va = Number(a.valor_pecas || 0) + Number(a.valor_servicos || 0)
        vb = Number(b.valor_pecas || 0) + Number(b.valor_servicos || 0)
        return sortDir === 'asc' ? va - vb : vb - va
      }
      va = String(a[sortCol] ?? '').toLowerCase()
      vb = String(b[sortCol] ?? '').toLowerCase()
      const cmp = va.localeCompare(vb, 'pt-BR', { numeric: true })
      return sortDir === 'asc' ? cmp : -cmp
    })
    return arr
  }, [dadosFiltrados, sortCol, sortDir])

  const CARDS_GRUPOS = [
    {
      key: 'a_digitar', label: 'A Digitar', icon: FileText, items: grpADigitar,
      regra: `OS fechada <= ${digitacaoTexto} sem digitar`,
      st: { bg: 'bg-blue-50', border: 'border-blue-200', ring: 'ring-blue-300', icoBg: 'bg-blue-100', icoTxt: 'text-blue-600', numTxt: 'text-blue-700', labelTxt: 'text-blue-500', divider: 'border-blue-200' },
    },
    {
      key: 'atrasado', label: 'Digitação Atrasada', icon: AlertTriangle, items: grpAtrasado,
      regra: `OS fechada > de ${digitacaoTexto} sem digitar`,
      st: { bg: 'bg-slate-100', border: 'border-slate-300', ring: 'ring-slate-400', icoBg: 'bg-slate-200', icoTxt: 'text-slate-600', numTxt: 'text-slate-800', labelTxt: 'text-slate-500', divider: 'border-slate-200' },
    },
    {
      key: 'andamento', label: 'Aguardando Aprovação DAF', icon: Activity, items: grpAndamento,
      regra: `Prazo máximo de solução ${prazoAndTexto}`,
      st: { bg: 'bg-indigo-50', border: 'border-indigo-200', ring: 'ring-indigo-300', icoBg: 'bg-indigo-100', icoTxt: 'text-indigo-600', numTxt: 'text-indigo-700', labelTxt: 'text-indigo-500', divider: 'border-indigo-200' },
    },
    {
      key: 'aprovada', label: 'Aprovada', icon: CheckCircle, items: grpAprovada,
      regra: `Realizar Faturamento · prazo ${faturarTexto} após a aprovação`,
      st: { bg: 'bg-green-50', border: 'border-green-200', ring: 'ring-green-300', icoBg: 'bg-green-100', icoTxt: 'text-green-600', numTxt: 'text-green-700', labelTxt: 'text-green-500', divider: 'border-green-200' },
    },
    {
      key: 'recusas', label: 'Recusas', icon: XCircle, items: grpRecusas,
      regra: `Recusada pela DAF · prazo para tratar ${recusaTexto}`,
      st: { bg: 'bg-red-50', border: 'border-red-200', ring: 'ring-red-300', icoBg: 'bg-red-100', icoTxt: 'text-red-500', numTxt: 'text-red-600', labelTxt: 'text-red-400', divider: 'border-red-100' },
    },
  ]
  // ─────────────────────────────────────────────────────

  if (error) return (
    <div className="p-6">
      <div className="bg-yellow-50 border border-yellow-200 rounded p-4 text-sm">{error}
        <button onClick={() => loadData(filtros)} className="ml-4 bg-blue-600 text-white px-3 py-1 rounded text-xs">Tentar novamente</button>
      </div>
    </div>
  )

  return (
    <div className="space-y-5 max-w-screen-2xl">

      {/* CABEÇALHO */}
      {naLinhaDasAbas(
        <div className="flex items-center gap-2">
        <div className="flex items-center justify-end">
        <div className="flex items-center gap-2">
          {isAndamento && (
            <div className="flex items-center gap-3">
              <button
                onClick={() => { fetchSharePoint(true); mecanico.recarregar() }}
                disabled={spLoading}
                title="Atualizar arquivo"
                className="flex items-center justify-center p-1.5 rounded-md bg-orange-500 hover:bg-orange-600 text-white shadow-sm transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${spLoading ? 'animate-spin' : ''}`} />
              </button>
              <EngrenagemRegras podeRegras={canRegras} usuario={user?.email} abaInicial={isAndamento ? 'oficina' : 'garantista'} onSalvo={aplicarRegras} tiposExtras={tipoOsDescMap} />
              <button
                onClick={() => window.open('/garantias-daf-manual', '_blank')}
                title="Manual de operação"
                className="flex items-center justify-center p-1.5 rounded-md bg-orange-500 hover:bg-orange-600 text-white shadow-sm transition-colors"
              >
                <BookOpen className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {!isAndamento && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => { fetchSharePoint(true); mecanico.recarregar() }}
                disabled={spLoading}
                title="Atualizar arquivo"
                className="flex items-center justify-center p-1.5 rounded-md bg-orange-500 hover:bg-orange-600 text-white shadow-sm transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${spLoading ? 'animate-spin' : ''}`} />
              </button>
              <EngrenagemRegras podeRegras={canRegras} usuario={user?.email} abaInicial={isAndamento ? 'oficina' : 'garantista'} onSalvo={aplicarRegras} tiposExtras={tipoOsDescMap} />
              <button
                onClick={() => window.open('/garantias-daf-manual', '_blank')}
                title="Manual de operação"
                className="flex items-center justify-center p-1.5 rounded-md bg-orange-500 hover:bg-orange-600 text-white shadow-sm transition-colors"
              >
                <BookOpen className="h-3.5 w-3.5" />
              </button>
              {canExcluirOS && selecionados.size > 0 && (
                <button
                  onClick={() => setModalExcluirLote(true)}
                  className="flex items-center gap-2 bg-white hover:bg-red-50 text-red-600 text-xs font-semibold px-3 py-2 rounded-md shadow-sm border border-red-200 transition-colors"
                >
                  <Trash2 className="h-4 w-4" /> Excluir {selecionados.size} selecionado(s)
                </button>
              )}
            </div>
          )}
        </div>
        </div>
      </div>
      )}

      {/* ── ALERTAS ── */}
      {!isAndamento && (grpSemJustif.length > 0 || grpPrevVencida.length > 0 || grpForaFabrica.length > 0 || grpPreAut.length > 0 || grpNaoEncontrado.length > 0 || grpExcluirSemFat.length > 0 || grpReabertas.length > 0 || importandoPend || !!erroImportLote) && (
        <div className="flex flex-wrap gap-3">
          {/* Regras da Fábrica — limites da DAF (engrenagem → Regras da Fábrica) */}
          {[
            { key: 'fab_prazo', grp: grpForaFabrica, icon: AlertTriangle, cx: 'bg-orange-50 border-orange-300', ring: 'ring-orange-500', ico: 'bg-orange-100 text-orange-600', tx: 'text-orange-800', sx: 'text-orange-700',
              titulo: (n) => `${n} O.S. fora do prazo da DAF`,
              sub: [contaForaFab.shc > 0 && `${contaForaFab.shc} sem lançar no SHC`, contaForaFab.fiscal > 0 && `${contaForaFab.fiscal} sem documentos fiscais`, contaForaFab.reapresentacao > 0 && `${contaForaFab.reapresentacao} sem reapresentar`].filter(Boolean).join(' · ') + ' — risco de perder o valor.' },
            { key: 'fab_preaut', grp: grpPreAut, icon: ShieldAlert, cx: 'bg-amber-50 border-amber-300', ring: 'ring-amber-500', ico: 'bg-amber-100 text-amber-600', tx: 'text-amber-800', sx: 'text-amber-700',
              titulo: (n) => `${n} O.S. acima de ${fmtMoedaBR(regrasFab.fab_valor_pre_autorizacao)}`,
              sub: 'Exigem pré-autorização da DAF antes de seguir.' },
            { key: 'sem_justif', grp: grpSemJustif, icon: MessageSquare, cx: 'bg-rose-50 border-rose-300', ring: 'ring-rose-500', ico: 'bg-rose-100 text-rose-600', tx: 'text-rose-800', sx: 'text-rose-700',
              titulo: (n) => `${n} garantia(s) atrasada(s) sem justificativa`,
              sub: 'Informe a situação, o que está acontecendo e a previsão (ações da linha → Justificar atraso).' },
            { key: 'prev_vencida', grp: grpPrevVencida, icon: Clock, cx: 'bg-purple-50 border-purple-300', ring: 'ring-purple-500', ico: 'bg-purple-100 text-purple-600', tx: 'text-purple-800', sx: 'text-purple-700',
              titulo: (n) => `${n} justificativa(s) com previsão vencida`,
              sub: 'A data de previsão passou e a garantia continua atrasada — atualize a justificativa.' },
          ].filter(a => a.grp.length > 0).map(a => (
            <div key={a.key} onClick={() => clicarAviso(a.key)}
              title={filtroNaBase === a.key ? 'Clique para limpar o filtro e mostrar todas as O.S.' : 'Clique para filtrar a tabela abaixo só com estas O.S.'}
              className={`flex flex-1 items-center gap-3 border rounded-lg px-4 py-3 cursor-pointer transition-all hover:shadow-sm ${a.cx} ${filtroNaBase === a.key ? 'ring-2 ' + a.ring : ''}`}>
              <div className={`p-1.5 rounded-md shrink-0 ${a.ico}`}><a.icon className="h-4 w-4" /></div>
              <div className="flex-1 min-w-0">
                <p className={`text-xs font-bold ${a.tx}`}>{a.titulo(a.grp.length)}</p>
                <p className={`text-[10px] mt-0.5 ${a.sx}`}>{a.sub}</p>
              </div>
            </div>
          ))}
          {[
            { key: 'canceladas', grp: grpCanceladas, titulo: (n) => `${n} O.S. Cancelada(s)`, sub: 'Verificar as O.S. no sistema antes de excluir.' },
            { key: 'pend_cancel', grp: grpPendCancel, titulo: (n) => `${n} O.S. Pendente(s) de Autorização de Cancelamento`, sub: 'Verificar as O.S. no sistema antes de excluir.' },
            { key: 'reabertas', grp: grpReabertas, titulo: (n) => `${n} O.S. reaberta(s)`, sub: 'Verificar as O.S. no sistema antes de excluir.' },
            { key: 'excluir', grp: grpOutrasSemFat, titulo: (n) => `${n} O.S. sem faturamento e não abertas` },
          ].filter(a => a.grp.length > 0).map(a => (
            <div key={a.key} onClick={() => clicarAviso(a.key)}
              title={filtroNaBase === a.key ? 'Clique para limpar o filtro e mostrar todas as O.S.' : 'Clique para filtrar a tabela abaixo só com estas O.S.'}
              className={`flex flex-1 items-center gap-3 bg-slate-100 border border-slate-300 rounded-lg px-4 py-3 cursor-pointer transition-all hover:shadow-sm ${filtroNaBase === a.key ? 'ring-2 ring-slate-500' : ''}`}>
              <div className="p-1.5 bg-slate-200 rounded-md shrink-0">
                <XCircle className="h-4 w-4 text-slate-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-slate-800">{a.titulo(a.grp.length)}</p>
                {a.sub && <p className="text-[10px] text-slate-600 mt-0.5">{a.sub}</p>}
              </div>
              {canExcluirOS && (
                <button
                  onClick={(e) => { e.stopPropagation(); setModalExcluirSemFat(a.key) }}
                  title="Excluir estas garantias do sistema (abre a confirmação)"
                  aria-label="Excluir"
                  className="shrink-0 flex items-center justify-center p-2 rounded-md bg-red-600 hover:bg-red-700 text-white transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
          {grpNaoEncontrado.length > 0 && (
            <div onClick={() => clicarAviso('nao')}
              title={filtroNaBase === 'nao' ? 'Clique para limpar o filtro e mostrar todas as O.S.' : 'Clique para filtrar a tabela abaixo só com estas O.S.'}
              className={`flex flex-1 items-center gap-3 bg-red-50 border border-red-300 rounded-lg px-4 py-3 cursor-pointer transition-all hover:shadow-sm ${filtroNaBase === 'nao' ? 'ring-2 ring-red-500' : ''}`}>
              <div className="p-1.5 bg-red-100 rounded-md shrink-0">
                <AlertTriangle className="h-4 w-4 text-red-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-red-800">
                  {grpNaoEncontrado.length} O.S. Faturadas
                </p>
                <p className="text-[10px] text-red-600 mt-0.5">
                  {[
                    contagemNaoEncontrado.faturada > 0 && 'Clique no botão para buscar as NFs.',
                    contagemNaoEncontrado.outras > 0 && `${contagemNaoEncontrado.outras} em outra situação`,
                    contagemNaoEncontrado.fora > 0 && `${contagemNaoEncontrado.fora} fora do arquivo`,
                  ].filter(Boolean).join(' · ')}
                </p>
              </div>
              {canBuscarNF && (
              <button
                onClick={(e) => { e.stopPropagation(); handleBuscarFaturamentoLote() }}
                disabled={buscandoFaturamentoLote}
                title="Buscar NF — busca o faturamento (ROF017) destas O.S.; se encontrar NF emitida, muda o status para E e move para Histórico de O.S."
                aria-label="Buscar NF"
                className="shrink-0 flex items-center gap-1.5 p-2 text-xs font-semibold rounded-md bg-red-600 hover:bg-red-700 text-white transition-colors disabled:opacity-50"
              >
                {buscandoFaturamentoLote
                  ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> {progressoBuscaLote?.atual ?? 0}/{progressoBuscaLote?.total ?? 0}</>
                  : <Search className="h-3.5 w-3.5" />}
              </button>
              )}
            </div>
          )}
          {importandoPend && (
            <div className="flex flex-1 items-center gap-3 bg-blue-50 border border-blue-300 rounded-lg px-4 py-3">
              <div className="p-1.5 bg-blue-100 rounded-md shrink-0">
                <Loader2 className="h-4 w-4 text-blue-600 animate-spin" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-blue-800">
                  Importando {progressoImportPend?.atual ?? 0}/{progressoImportPend?.total ?? 0} OS do SharePoint...
                </p>
                <p className="text-[10px] text-blue-600 mt-0.5">
                  Ordens de serviço fechadas ainda não importadas para o sistema.
                </p>
              </div>
            </div>
          )}
          {!importandoPend && !!erroImportLote && (
            <div className="flex flex-1 items-center gap-3 bg-red-50 border border-red-300 rounded-lg px-4 py-3">
              <div className="p-1.5 bg-red-100 rounded-md shrink-0">
                <AlertTriangle className="h-4 w-4 text-red-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-red-800">
                  {erroImportLote.total} OS não puderam ser importadas automaticamente
                </p>
                <p className="text-[10px] text-red-600 mt-0.5 truncate" title={erroImportLote.exemplo}>
                  Erro: {erroImportLote.exemplo}
                </p>
              </div>
              <button
                onClick={handleImportarLote}
                disabled={importandoPend}
                className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-red-600 hover:bg-red-700 text-white transition-colors disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Tentar novamente
              </button>
            </div>
          )}
        </div>
      )}

      {/* ── CARDS GRUPOS ── */}
      {!isAndamento && (
        <div className="grid grid-cols-6 gap-3">
          {CARDS_GRUPOS.map(c => (
            <CardGrupo
              key={c.key}
              icon={c.icon}
              label={c.label}
              regra={c.regra}
              count={c.items.length}
              valor={sumValor(c.items)}
              ativo={filtroCard === c.key}
              onClick={() => handleCardClick(c.key)}
              st={c.st}
              rodapeRows={c.key === 'andamento' ? [
                { label: `Dentro do prazo (${prazoAndTexto})`, qtd: grpAndEmDia.length, valor: sumValor(grpAndEmDia), onClick: () => handleCardClick('andamento_em_dia'), ativo: filtroCard === 'andamento_em_dia' },
                { label: 'Fora do prazo', qtd: grpAnd15.length, valor: sumValor(grpAnd15), onClick: () => handleCardClick('andamento15'), ativo: filtroCard === 'andamento15' },
              ] : c.key === 'aprovada' ? [
                { label: `No prazo (até ${faturarTexto})`, qtd: grpAprovPrazo.length, valor: sumValor(grpAprovPrazo), onClick: () => handleCardClick('aprovada_prazo'), ativo: filtroCard === 'aprovada_prazo' },
                { label: `Fora do prazo (+ de ${faturarTexto})`, qtd: grpAprovFora.length, valor: sumValor(grpAprovFora), onClick: () => handleCardClick('aprovada_fora'), ativo: filtroCard === 'aprovada_fora' },
              ] : c.key === 'recusas' ? [
                { label: `No prazo (até ${recusaTexto})`, qtd: grpRecPrazo.length, valor: sumValor(grpRecPrazo), onClick: () => handleCardClick('recusas_prazo'), ativo: filtroCard === 'recusas_prazo' },
                { label: `Fora do prazo (+ de ${recusaTexto})`, qtd: grpRecFora.length, valor: sumValor(grpRecFora), onClick: () => handleCardClick('recusas_fora'), ativo: filtroCard === 'recusas_fora' },
              ] : null}
            />
          ))}
          {/* Card resumo total em aberto — mesmo modelo dos outros: valor total em destaque, depois quantidade */}
          <div className="bg-violet-50 border border-violet-200 rounded-lg p-3 shadow-sm">
            <div className="flex items-center gap-1.5 mb-2">
              <div className="p-1 bg-violet-100 rounded">
                <BarChart2 className="h-3 w-3 text-violet-600" />
              </div>
              <p className="text-[9px] font-bold uppercase tracking-wide leading-tight text-violet-500">Total Aberto</p>
            </div>
            <p className="text-base font-bold text-violet-700 leading-none whitespace-nowrap">{fmt(totalValorGeral)}</p>
            <div className="border-t border-violet-200 mt-2 pt-1.5">
              <p className="text-[11px] font-bold text-violet-700">Qtde O.S. {dadosBase.length}</p>
            </div>
            <div className="border-t border-violet-200 mt-1.5 pt-1.5 space-y-1 text-[10px]">
              <div className="flex items-center justify-between">
                <span className="text-violet-400">Peças</span>
                <span className="font-semibold text-violet-700">{fmt(totalValorPecas)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-violet-400">Serviços</span>
                <span className="font-semibold text-violet-700">{fmt(totalValorServicos)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── CARDS RESUMO ANDAMENTO ── */}
      {isAndamento && !spLoading && spAndamentoFiltrado.length > 0 && (() => {
        const totalOS       = spAndamentoFiltrado.length
        // Deduplica por (OS, tipo) — evita duplicar quando mesma OS aparece várias vezes no mesmo tipo
        const dedupMap = new Map()
        for (const r of spAndamentoFiltrado) {
          const key = `${r.os_numero}||${r.tipo_os_sigla?.trim() || '—'}`
          if (!dedupMap.has(key)) dedupMap.set(key, r)
        }
        const rowsDedup     = Array.from(dedupMap.values())
        const totalPecas    = rowsDedup.reduce((s, r) => s + (r.produto  || 0), 0)
        const totalServicos = rowsDedup.reduce((s, r) => s + (r.servico  || 0), 0)
        const mais14        = spAndamentoFiltrado.filter(r =>
          r.data_criacao && Math.floor((hoje - new Date(r.data_criacao + 'T12:00:00')) / 86400000) > oficinaDe(r)
        ).length
        const oficinaTexto  = textoFaixaDias(spAndamentoFiltrado.filter(r => r.data_criacao).map(oficinaDe), regraDoMes(regrasMes, 'dias_oficina', new Date(), diasOficina))
        return (
          <div className="grid grid-cols-4 gap-3 items-stretch">
            {/* Card Tipos de OS */}
            {(() => {
              const tipoMap = new Map()
              for (const r of spAndamentoFiltrado) {
                const sigla = r.tipo_os_sigla?.trim() || '—'
                const desc  = r.tipo_os_descricao?.trim() || sigla
                if (!tipoMap.has(sigla)) tipoMap.set(sigla, { sigla, desc, count: 0, osNums: new Set(), produto: 0, servico: 0 })
                const entry = tipoMap.get(sigla)
                entry.count++
                if (!entry.osNums.has(r.os_numero)) {
                  entry.osNums.add(r.os_numero)
                  entry.produto += r.produto || 0
                  entry.servico += r.servico || 0
                }
              }
              const tipos = Array.from(tipoMap.values())
                .sort((a, b) => a.sigla.localeCompare(b.sigla, 'pt-BR'))
              return (
                <div className="col-span-2 bg-white border border-slate-200 rounded-lg p-4 flex flex-col">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="p-1.5 bg-indigo-100 rounded">
                      <FileText className="h-4 w-4 text-indigo-600" />
                    </div>
                    <span className="text-xs font-bold text-indigo-600 uppercase tracking-wide">Tipos de OS</span>
                    <span className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-100 text-[9px] text-indigo-500">
                      <Info className="h-2.5 w-2.5" /> Clique em um tipo para filtrar a tabela abaixo
                    </span>
                    {filtroTipoOSCard
                      ? <span className="ml-auto flex items-center gap-1 px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded text-[9px] font-bold">{filtroTipoOSCard}</span>
                      : <span className="ml-auto text-[10px] text-slate-400">{tipos.length} tipos</span>
                    }
                  </div>
                  <div className="divide-y divide-slate-50">
                    {/* Header */}
                    <div className="grid grid-cols-[1fr_40px_90px_90px_90px] gap-2 pb-1.5 text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                      <div>Tipo</div>
                      <div className="text-center">Qtd</div>
                      <div className="text-right">Peças</div>
                      <div className="text-right">Serviços</div>
                      <div className="text-right">Total</div>
                    </div>
                    {tipos.map(t => (
                      <button
                        type="button"
                        key={t.sigla}
                        onClick={() => setFiltroTipoOSCard(prev => prev === t.sigla ? '' : t.sigla)}
                        title={`Filtrar a tabela abaixo por ${t.sigla}`}
                        className={`grid grid-cols-[1fr_40px_90px_90px_90px] gap-2 py-1.5 text-[10px] w-full text-left transition-colors ${filtroTipoOSCard === t.sigla ? 'bg-indigo-50' : 'hover:bg-slate-50/70'}`}
                      >
                        <div className="font-semibold text-slate-700 truncate min-w-0">{t.desc}</div>
                        <div className="text-center font-bold text-indigo-600">{t.count}</div>
                        <div className="text-right font-mono text-slate-600">{fmt(t.produto)}</div>
                        <div className="text-right font-mono text-slate-600">{fmt(t.servico)}</div>
                        <div className="text-right font-mono font-semibold text-slate-700">{fmt(t.produto + t.servico)}</div>
                      </button>
                    ))}
                  </div>
                  {tipos.length > 1 && (
                    <div className="grid grid-cols-[1fr_40px_90px_90px_90px] gap-2 pt-2 mt-1 border-t border-slate-200 text-[10px] font-bold">
                      <div className="text-slate-500">Total</div>
                      <div className="text-center text-indigo-700">{totalOS}</div>
                      <div className="text-right font-mono text-slate-700">{fmt(totalPecas)}</div>
                      <div className="text-right font-mono text-slate-700">{fmt(totalServicos)}</div>
                      <div className="text-right font-mono text-indigo-700">{fmt(totalPecas + totalServicos)}</div>
                    </div>
                  )}
                </div>
              )
            })()}
            {/* Card +14 dias */}
            {(() => {
              const rows14 = spAndamentoFiltrado.filter(r =>
                r.data_criacao && Math.floor((hoje - new Date(r.data_criacao + 'T12:00:00')) / 86400000) > oficinaDe(r)
              )
              const dedup14Map = new Map()
              for (const r of rows14) {
                const key = `${r.os_numero}||${r.tipo_os_sigla?.trim() || '—'}`
                if (!dedup14Map.has(key)) dedup14Map.set(key, r)
              }
              const unicos14 = Array.from(dedup14Map.values())
              const pec14  = unicos14.reduce((s, r) => s + (r.produto  || 0), 0)
              const ser14  = unicos14.reduce((s, r) => s + (r.servico  || 0), 0)
              const tot14  = pec14 + ser14
              const ativo  = filtroMais14
              return (
                <div className={`border rounded-lg p-4 ${mais14 > 0 ? 'bg-orange-50 border-orange-200' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className={`p-1.5 rounded shrink-0 ${mais14 > 0 ? 'bg-orange-100' : 'bg-slate-100'}`}>
                        <Clock className={`h-4 w-4 ${mais14 > 0 ? 'text-orange-600' : 'text-slate-400'}`} />
                      </div>
                      <span className={`text-xs font-bold uppercase tracking-wide leading-tight ${mais14 > 0 ? 'text-orange-600' : 'text-slate-500'}`}>
                        Mais de {oficinaTexto.replace(/ dias?$/, '')} Dias na Oficina
                      </span>
                    </div>
                    {mais14 > 0 && (
                      <button
                        onClick={() => { setFiltroMais14(p => !p); setFiltroMecanico(false) }}
                        className={`ml-auto shrink-0 whitespace-nowrap text-[10px] font-bold px-2.5 py-1 rounded-md border transition-colors ${
                          ativo
                            ? 'bg-orange-500 text-white border-orange-500'
                            : 'bg-white text-orange-600 border-orange-300 hover:bg-orange-50'
                        }`}
                      >
                        {ativo ? 'Limpar filtro' : 'Ver na tabela'}
                      </button>
                    )}
                  </div>
                  <div className={`text-4xl font-bold mb-3 ${mais14 > 0 ? 'text-orange-600' : 'text-slate-400'}`}>{mais14}</div>
                  <div className="grid grid-cols-1 gap-y-2 text-xs border-t border-orange-200 pt-3">
                    <div className="flex justify-between">
                      <span className="text-orange-400">Peças</span>
                      <span className="font-mono font-semibold text-orange-700">{fmt(pec14)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-orange-400">Serviços</span>
                      <span className="font-mono font-semibold text-orange-700">{fmt(ser14)}</span>
                    </div>
                    <div className="flex justify-between border-t border-orange-200 pt-1">
                      <span className="font-bold text-orange-600">Total</span>
                      <span className="font-bold font-mono text-orange-800">{fmt(tot14)}</span>
                    </div>
                  </div>
                </div>
              )
            })()}
            {/* Card Encerradas pelo mecânico (ROF036) e ainda abertas */}
            {(() => {
              const res = resumoMecanico(spAndamentoFiltrado)
              const alerta = res.qtd > 0
              return (
                <div className={`border rounded-lg p-4 ${alerta ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-200'}`}>
                  <div className="flex items-center gap-2 mb-3">
                    <div className={`p-1.5 rounded shrink-0 ${alerta ? 'bg-red-100' : 'bg-slate-100'}`}>
                      <CheckCircle className={`h-4 w-4 ${alerta ? 'text-red-600' : 'text-slate-400'}`} />
                    </div>
                    <span className={`text-xs font-bold uppercase tracking-wide leading-tight ${alerta ? 'text-red-600' : 'text-slate-500'}`}>
                      Encerradas pelo mecânico
                    </span>
                    {(alerta || filtroMecanico) && (
                      <button type="button"
                        onClick={() => { setFiltroMecanico(p => !p); setFiltroMais14(false) }}
                        className={`ml-auto shrink-0 whitespace-nowrap text-[10px] font-bold px-2.5 py-1 rounded-md border transition-colors ${
                          filtroMecanico ? 'bg-red-600 text-white border-red-600' : 'bg-white text-red-600 border-red-300 hover:bg-red-50'}`}>
                        {filtroMecanico ? 'Limpar filtro' : 'Ver na tabela'}
                      </button>
                    )}
                  </div>
                  {mecanico.estado === 'carregando' ? (
                    <p className="flex items-center gap-2 text-xs text-slate-400 py-3"><Loader2 className="h-4 w-4 animate-spin" /> Lendo o Cartão Tarefa...</p>
                  ) : mecanico.estado === 'erro' ? (
                    <p className="text-xs text-red-600 py-3">Não foi possível ler o Cartão Tarefa (ROF036). Clique em Atualizar arquivo.</p>
                  ) : (
                    <>
                      <div className={`text-4xl font-bold mb-3 ${alerta ? 'text-red-600' : 'text-slate-400'}`}>{res.qtd}</div>
                      <div className={`grid grid-cols-1 gap-y-2 text-xs border-t pt-3 ${alerta ? 'border-red-200' : 'border-slate-200'}`}>
                        <div className="flex justify-between">
                          <span className="text-red-400">Peças</span>
                          <span className="font-mono font-semibold text-red-700">{fmt(res.pecas)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-red-400">Serviços</span>
                          <span className="font-mono font-semibold text-red-700">{fmt(res.servicos)}</span>
                        </div>
                        <div className={`flex justify-between border-t pt-1 ${alerta ? 'border-red-200' : 'border-slate-200'}`}>
                          <span className="font-bold text-red-600">Total</span>
                          <span className="font-bold font-mono text-red-800">{fmt(res.pecas + res.servicos)}</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )
            })()}
          </div>
        )
      })()}

      {/* ── FILTROS AVANÇADOS ── */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm">
        <div className="w-full flex items-center justify-between px-4 py-3 gap-3">
          <div className="flex-1 flex items-center gap-2 text-xs font-semibold text-slate-700 min-w-0">
            <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            Filtros
            {filtroNaBase === 'sim' && <span className="px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-[10px] font-bold">● Encontrado</span>}
            {filtroNaBase === 'fab_prazo' && <span className="px-1.5 py-0.5 bg-orange-100 text-orange-700 rounded text-[10px] font-bold">● Fora do prazo da DAF</span>}
            {filtroNaBase === 'fab_preaut' && <span className="px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded text-[10px] font-bold">● Pré-autorização</span>}
            {filtroNaBase === 'sem_justif' && <span className="px-1.5 py-0.5 bg-rose-100 text-rose-700 rounded text-[10px] font-bold">● Atrasadas sem justificativa</span>}
            {filtroNaBase === 'prev_vencida' && <span className="px-1.5 py-0.5 bg-purple-100 text-purple-700 rounded text-[10px] font-bold">● Previsão vencida</span>}
            {filtroNaBase === 'nao' && <span className="px-1.5 py-0.5 bg-red-100 text-red-700 rounded text-[10px] font-bold">● Faturadas</span>}
            {filtroNaBase === 'pend_cancel' && <span className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-bold">● Pendente de Autorização de Cancelamento</span>}
            {filtroNaBase === 'reabertas' && <span className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-bold">● Reabertas</span>}
            {filtroNaBase === 'canceladas' && <span className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-bold">● Canceladas</span>}
            {filtroNaBase === 'excluir' && <span className="px-1.5 py-0.5 bg-slate-200 text-slate-700 rounded text-[10px] font-bold">● Sem faturamento e não abertas</span>}
          </div>
          {!!(filtroEmpresaDash || filtroTipoOS || filtroNaBase || filtros.numero_os || filtros.chassi || filtros.data_inicio || filtros.data_fim || filtros.data_fechamento_inicio || filtros.data_fechamento_fim) && (
            <button
              type="button"
              onClick={() => { handleLimpar(); setFiltroEmpresaDash(''); setFiltroTipoOS(''); setFiltroNaBase('') }}
              className="whitespace-nowrap flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold rounded-full border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 transition-colors shrink-0"
            >
              <XCircle className="h-3 w-3" /> Limpar filtros
            </button>
          )}
        </div>
          <form onSubmit={handleBuscar} className="px-4 pb-4 border-t border-slate-100">
            {/* Linha 1: Empresa | Tipo de OS (com Garantista) */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Empresa</label>
                <select
                  value={filtroEmpresaDash}
                  onChange={e => { setFiltroEmpresaDash(e.target.value); setFiltroCard(null); setStatusFiltro('') }}
                  className="text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20 bg-white"
                >
                  <option value="">Todas as empresas</option>
                  {empresasDisponiveis.map(e => <option key={e} value={e}>{e}</option>)}
                </select>
              </div>
              {!isAndamento && (
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Tipo de OS</label>
                  <select
                    value={filtroTipoOS}
                    onChange={e => { setFiltroTipoOS(e.target.value); setFiltroCard(null); setStatusFiltro('') }}
                    className="text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20 bg-white"
                  >
                    <option value="">Todos os tipos</option>
                    {tiposOsDisponiveis.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              )}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Período (Abertura)</label>
                <div className="flex gap-1">
                  <input type="date" name="data_inicio" value={filtros.data_inicio} onChange={handleFiltroChange}
                    className="flex-1 text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20" />
                  <input type="date" name="data_fim" value={filtros.data_fim} onChange={handleFiltroChange}
                    className="flex-1 text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20" />
                </div>
              </div>
              {!isAndamento && (
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Período (Fechamento)</label>
                  <div className="flex gap-1">
                    <input type="date" name="data_fechamento_inicio" value={filtros.data_fechamento_inicio} onChange={handleFiltroChange}
                      className="flex-1 text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20" />
                    <input type="date" name="data_fechamento_fim" value={filtros.data_fechamento_fim} onChange={handleFiltroChange}
                      className="flex-1 text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20" />
                  </div>
                </div>
              )}
              {/* Nº OS | Chassi — na mesma grade: Na Oficina fica tudo numa linha só */}
              {[
                { name: 'numero_os', placeholder: 'Nº OS' },
                { name: 'chassi', placeholder: isAndamento ? 'Chassi / Placa' : 'Chassi' },
              ].map(({ name, placeholder }) => (
                <div key={name} className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">{placeholder}</label>
                  <input type="text" name={name} value={filtros[name]} onChange={handleFiltroChange}
                    placeholder={placeholder}
                    className="text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20" />
                </div>
              ))}
            </div>
            <div className="flex items-center gap-2 mt-3">
              <button type="submit" className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors">
                <Search className="h-3.5 w-3.5" /> Buscar
              </button>
              <button type="button" onClick={() => { handleLimpar(); setFiltroEmpresaDash(''); setFiltroTipoOS(''); setFiltroNaBase('') }} className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors">
                <RotateCcw className="h-3.5 w-3.5" /> Limpar
              </button>
            </div>
          </form>
      </div>

      {/* ── FILTRO DE STATUS (somente Aberto) ── */}
      {!isAndamento && <div className="bg-white rounded-lg border border-slate-200 shadow-sm px-4 py-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">Status:</span>
          <button
            onClick={() => { setStatusFiltro(''); setFiltroCard(null) }}
            className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition-colors ${
              !statusFiltro && !filtroCard ? 'bg-slate-700 text-white border-slate-700' : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
            }`}
          >
            Todos ({dadosBase.length})
          </button>
          {statusesPresentes.map(k => {
            const count = dadosBase.filter(g => g.status_codigo === k).length
            const { label, cor } = STATUS_MAP[k]
            const ativo = statusFiltro === k
            return (
              <button key={k}
                onClick={() => { setStatusFiltro(ativo ? '' : k); setFiltroCard(null) }}
                className={`text-[11px] font-bold px-2.5 py-1 rounded-full border transition-colors ${
                  ativo ? `${cor} border-current ring-2 ring-offset-1 ring-current/30` : `${cor} border-transparent opacity-70 hover:opacity-100`
                }`}
              >
                {label} ({count})
              </button>
            )
          })}
        </div>
      </div>}

      {/* Regras da Fábrica: O.S. na oficina acima do valor de pré-autorização da DAF (clique filtra a tabela) */}
      {isAndamento && !spLoading && (() => {
        const n = spAndamentoFiltrado.filter(r => acimaPreAutorizacao(r.total, regrasFab)).length
        if (!n && !filtroPreAut) return null
        return (
          <div onClick={() => setFiltroPreAut(v => !v)}
            title={filtroPreAut ? 'Clique para mostrar todas as O.S.' : 'Clique para filtrar a tabela só com estas O.S.'}
            className={`flex items-center gap-3 bg-amber-50 border border-amber-300 rounded-lg px-4 py-3 cursor-pointer transition-all hover:shadow-sm ${filtroPreAut ? 'ring-2 ring-amber-500' : ''}`}>
            <div className="p-1.5 rounded-md shrink-0 bg-amber-100 text-amber-600"><ShieldAlert className="h-4 w-4" /></div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-amber-800">{n} O.S. na oficina acima de {fmtMoedaBR(regrasFab.fab_valor_pre_autorizacao)}</p>
              <p className="text-[10px] mt-0.5 text-amber-700">Peça a pré-autorização da DAF antes de executar (troca de conjunto principal e casos complexos também exigem).</p>
            </div>
            <span className="shrink-0 text-[10px] font-bold text-amber-700">{filtroPreAut ? 'Limpar filtro' : 'Ver na tabela'}</span>
          </div>
        )
      })()}

      {/* ── TABELA ANDAMENTO (SharePoint) ── */}
      {isAndamento && (
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto custom-scrollbar-light">
          {spLoading ? (
            <div className="p-10 text-center text-xs text-slate-400">Carregando dados do SharePoint...</div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  {[
                    { col: 'os_numero',            label: 'Nº OS',                cls: '' },
                    { col: 'empresa_nome',          label: 'Empresa',              cls: '' },
                    { col: 'data_criacao',          label: 'Data Criação',         cls: '' },
                    { col: 'dias_aberto',           label: 'Dias',                 cls: 'text-right' },
                    { col: 'mecanico_fim',          label: 'Mecânico encerrou',    cls: '' },
                    { col: 'dias_mecanico',         label: 'Dias após',            cls: 'text-right' },
                    { col: 'tipo_os_sigla',         label: 'Tipo OS',              cls: '' },
                    { col: 'consultor_nome',        label: 'Consultor',            cls: '' },
                    { col: 'proprietario_veiculo',  label: 'Proprietário Veículo', cls: '' },
                    { col: 'veiculo_chassi',        label: 'Nº Chassi',            cls: '' },
                    { col: 'veiculo_placa',         label: 'Placa',                cls: '' },
                    { col: 'total',                 label: 'Total',                cls: 'text-right' },
                  ].map(({ col, label, cls }) => (
                    <th key={col} onClick={() => handleSortAnd(col)}
                      className={`p-3 whitespace-nowrap ${cls} cursor-pointer select-none hover:bg-slate-100 hover:text-slate-600 transition-colors`}>
                      <span className={`flex items-center gap-1 ${cls.includes('text-right') ? 'justify-end' : ''}`}>
                        {label}
                        <span className={sortColAnd === col ? 'text-blue-500' : 'text-slate-300'}>
                          {sortColAnd === col ? (sortDirAnd === 'asc' ? '▲' : '▼') : '⇅'}
                        </span>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                {spAndamentoOrdenado.length === 0 ? (
                  <tr><td colSpan="12" className="p-10 text-center text-slate-400">
                    {spRows.length === 0 ? 'SharePoint não configurado ou sem dados disponíveis.' : 'Nenhuma OS na oficina encontrada.'}
                  </td></tr>
                ) : spAndamentoOrdenado.map((r, idx) => {
                  const diasAberto = r.data_criacao ? Math.floor((hoje - new Date(r.data_criacao + 'T12:00:00')) / 86400000) : null
                  const diasCor = diasAberto === null ? 'text-slate-400'
                    : diasAberto >= 30 ? 'text-red-600 font-bold'
                    : diasAberto >= 15 ? 'text-yellow-600 font-semibold'
                    : 'text-green-700'
                  return (
                  <tr key={`${r.os_numero}_${r.tipo_os_sigla}_${idx}`} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3 font-mono font-bold text-slate-900 whitespace-nowrap">{r.os_numero || '—'}</td>
                    <td className="p-3 text-slate-700 whitespace-nowrap" title={spEmpresaNome(r)}>{spEmpresaNome(r)}</td>
                    <td className="p-3 text-slate-500 whitespace-nowrap">{r.data_criacao ? new Date(r.data_criacao + 'T12:00:00').toLocaleDateString('pt-BR') : '—'}</td>
                    <td className={`p-3 text-right whitespace-nowrap ${diasCor}`}>{diasAberto !== null ? `${diasAberto}d` : '—'}</td>
                    <td className="p-3 text-slate-500 whitespace-nowrap" title={r.mecanico_nome ? `Mecânico: ${r.mecanico_nome}` : 'Sem marcação do mecânico no Cartão Tarefa'}>
                      {r.mecanico_encerrado ? fmtEncerramento(r.mecanico_fim) : r.mecanico_fim ? 'Não encerrou' : '—'}
                    </td>
                    <td className={`p-3 text-right whitespace-nowrap ${r.dias_mecanico == null ? 'text-slate-400' : situacaoMecanico(r, mecanicoDe(r)) === 'fora' ? 'text-red-600 font-bold' : 'text-green-700'}`}
                      title="Dias desde que o mecânico encerrou, com a O.S. ainda aberta">
                      {r.dias_mecanico == null ? '—' : `${r.dias_mecanico}d`}
                    </td>
                    <td className="p-3 text-slate-600 whitespace-nowrap" title={r.tipo_os_descricao || tipoOsDescMap.get(r.tipo_os_sigla?.trim()) || r.tipo_os_sigla || ''}>{r.tipo_os_descricao || tipoOsDescMap.get(r.tipo_os_sigla?.trim()) || r.tipo_os_sigla || '—'}</td>
                    <td className="p-3 text-slate-600 whitespace-nowrap" title={r.consultor_nome || ''}>{r.consultor_nome || '—'}</td>
                    <td className="p-3 text-slate-700 whitespace-nowrap" title={r.proprietario_veiculo || ''}>{r.proprietario_veiculo || '—'}</td>
                    <td className="p-3 font-mono text-slate-500 whitespace-nowrap">{r.veiculo_chassi ? r.veiculo_chassi.slice(-8) : '—'}</td>
                    <td className="p-3 font-mono text-slate-500 whitespace-nowrap">{r.veiculo_placa || '—'}</td>
                    <td className="p-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                      {acimaPreAutorizacao(r.total, regrasFab) && <span title="Acima do valor de pré-autorização da DAF" className="mr-1.5 px-1 py-0.5 rounded bg-amber-100 text-amber-700 text-[9px] font-bold">Pré-aut.</span>}
                      {r.total > 0 ? fmt(r.total) : '—'}
                    </td>
                  </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
      {isAndamento && (
        <p className="text-[10px] text-slate-400">
          {spAndamentoFiltrado.length} OS na oficina no SharePoint
          {(filtros.numero_os || filtros.chassi || filtroEmpresaDash || filtros.data_inicio || filtros.data_fim) && ' (com filtros aplicados)'}
        </p>
      )}

      {/* ── TABELA ABERTO (Supabase) ── */}
      {!isAndamento && (
        <div ref={tabelaAbertoRef} className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto custom-scrollbar-light" style={{ maxHeight: '440px' }}>
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-400">Carregando...</div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[2700px]">
              <thead className="sticky top-0 z-10">
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  <th className="p-3 w-10 text-center">
                    <button onClick={toggleTodos} className="text-slate-400 hover:text-blue-500 transition-colors">
                      {sortedDados.length > 0 && sortedDados.every(d => selecionados.has(d.id))
                        ? <CheckSquare className="h-4 w-4 text-blue-500" />
                        : <Square className="h-4 w-4" />}
                    </button>
                  </th>
                  {[
                    { col: 'numero_os',              label: 'Nº OS',               cls: 'w-32' },
                    { col: 'empresa_nome',            label: 'Empresa',             cls: 'w-80' },
                    { col: 'data_abertura_os',        label: 'Data Criação',        cls: 'w-32' },
                    { col: 'dias_os',                 label: 'Dias',                cls: 'w-20 text-center' },
                    { col: 'tipo_garantia_descricao', label: 'Tipo OS',             cls: 'w-56' },
                    { col: 'consultor_nome',          label: 'Consultor',           cls: 'w-72' },
                    { col: 'cliente',                 label: 'Proprietário Veículo',cls: 'w-72' },
                    { col: 'chassi',                  label: 'Nº Chassi',           cls: 'w-36' },
                    { col: 'total',                   label: 'Total',               cls: 'w-36 text-right' },
                    { col: 'data_fechamento_os',      label: 'Fechado em',          cls: 'w-36' },
                    { col: 'numero_sg',               label: 'Nº SG',              cls: 'w-40' },
                    { col: 'data_sg',                 label: 'Data SG',             cls: 'w-28' },
                    { col: 'status_codigo',           label: 'Status',              cls: 'w-56' },
                  ].map(({ col, label, cls }) => (
                    <th key={col} onClick={() => handleSort(col)}
                      className={`p-3 ${cls} cursor-pointer select-none hover:bg-slate-100 hover:text-slate-600 transition-colors`}>
                      <span className="flex items-center gap-1">
                        {label}
                        <span className={sortCol === col ? 'text-blue-500' : 'text-slate-300'}>
                          {sortCol === col ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                        </span>
                      </span>
                    </th>
                  ))}
                  <th className="p-3 w-56">Justificativa</th>
                  <th className="p-3 w-24 text-center sticky right-0 bg-slate-50 border-l border-slate-200">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                {sortedDados.length === 0 ? (
                  <tr><td colSpan="16" className="p-10 text-center text-slate-400">Nenhuma garantia encontrada.</td></tr>
                ) : sortedDados.map(item => {
                  const vt = Number(item.valor_pecas || 0) + Number(item.valor_servicos || 0)
                  const st = getStatusDisplay(item, digitacaoDe(item))
                  const dp = diasParado(item)
                  return (
                    <tr key={item.id} className={`hover:bg-slate-50/70 transition-colors ${selecionados.has(item.id) ? 'bg-blue-50/50' : dp >= 30 ? 'bg-red-50/40' : dp >= 15 ? 'bg-orange-50/30' : dp >= 7 ? 'bg-yellow-50/30' : ''}`}>
                      <td className="p-3 text-center">
                        <button onClick={() => toggleSelecionado(item.id)} className="text-slate-400 hover:text-blue-500 transition-colors">
                          {selecionados.has(item.id)
                            ? <CheckSquare className="h-4 w-4 text-blue-500" />
                            : <Square className="h-4 w-4" />}
                        </button>
                      </td>
                      <td className="p-3 font-mono font-bold text-slate-900">
                        <span className="flex items-center gap-1.5">
                          <span className={`shrink-0 w-2 h-2 rounded-full ${isNaBase(item) ? 'bg-green-500' : 'bg-red-500'}`} title={`Situação no Dealer.net: ${situacaoDe(item) || 'fora do arquivo'}`} />
                          {item.numero_os || '—'}
                        </span>
                      </td>
                      <td className="p-3 text-slate-700 whitespace-normal leading-snug">{empresaNome(item)}</td>
                      <td className="p-3 text-slate-500">{item.data_abertura_os ? new Date(item.data_abertura_os + 'T12:00:00').toLocaleDateString('pt-BR') : '—'}</td>
                      <td className="p-3 text-center" title={`Dias desde a criação da O.S. até hoje · verde até ${diasCorAmarelo - 1}, amarelo de ${diasCorAmarelo} a ${diasCorVermelho}, vermelho acima de ${diasCorVermelho}`}>
                        {diasDaOS(item) == null ? '—' : (
                          <span className={`inline-flex min-w-[2.25rem] justify-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            diasDaOS(item) > diasCorVermelho ? 'bg-red-100 text-red-700'
                              : diasDaOS(item) >= diasCorAmarelo ? 'bg-amber-100 text-amber-700'
                              : 'bg-green-100 text-green-700'}`}>{diasDaOS(item)}</span>
                        )}
                      </td>
                      <td className="p-3 text-slate-600 truncate max-w-[160px]" title={item.tipo_garantia_descricao || item.tipo_os_sigla}>{item.tipo_garantia_descricao || item.tipo_os_sigla || '—'}</td>
                      <td className="p-3 text-slate-600">{item.consultor_nome || '—'}</td>
                      <td className="p-3 truncate max-w-[200px]" title={item.cliente}>{item.cliente || '—'}</td>
                      <td className="p-3 font-mono text-slate-500" title={item.chassi}>{item.chassi ? item.chassi.slice(-8) : '—'}</td>
                      <td className="p-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                        {foraFabMap.has(item.id) && <span title={foraFabMap.get(item.id).map(f => f.texto).join('\n')} className="mr-1 px-1 py-0.5 rounded bg-orange-100 text-orange-700 text-[9px] font-bold">Prazo DAF</span>}
                        {acimaPreAutorizacao(vt, regrasFab) && <span title="Acima do valor de pré-autorização da DAF" className="mr-1.5 px-1 py-0.5 rounded bg-amber-100 text-amber-700 text-[9px] font-bold">Pré-aut.</span>}
                        {vt > 0 ? fmt(vt) : '—'}
                      </td>
                      <td className="p-3">
                        {item.data_fechamento_os
                          ? <span className="text-[11px] font-semibold text-green-700">{new Date(item.data_fechamento_os + 'T12:00:00').toLocaleDateString('pt-BR')}</span>
                          : <span className="text-[11px] font-semibold text-amber-600">Aberto</span>
                        }
                      </td>
                      <td className="p-3 font-mono text-slate-700">{item.numero_sg || '—'}</td>
                      <td className="p-3 text-slate-500">{item.data_sg ? new Date(item.data_sg + 'T12:00:00').toLocaleDateString('pt-BR') : '—'}</td>
                      <td className="p-3">
                        <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${st.cor}`}>{st.label}</span>
                      </td>
                      <td className="p-3">
                        {(() => {
                          const j = justifMap.get(item.id)
                          if (!atrasoMap.has(item.id)) return j
                            ? <span className="text-[10px] text-slate-400" title={j.descricao}>{j.situacao_nome}</span>
                            : <span className="text-slate-300">—</span>
                          if (!j) return (
                            <button type="button" onClick={() => setModalJustif(item)} title={atrasoMap.get(item.id).join('\n')}
                              className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-bold hover:bg-rose-200">Sem justificativa</button>
                          )
                          const vencida = j.data_previsao < hojeISO
                          return (
                            <button type="button" onClick={() => setModalJustif(item)} title={`${j.descricao}\n\nAtraso: ${atrasoMap.get(item.id).join(' · ')}`}
                              className="text-left leading-tight hover:underline">
                              <span className="block text-[11px] font-semibold text-slate-700">{j.situacao_nome}</span>
                              <span className={`block text-[10px] ${vencida ? 'text-purple-700 font-bold' : 'text-slate-500'}`}>
                                Previsão {new Date(j.data_previsao + 'T12:00:00').toLocaleDateString('pt-BR')}{vencida ? ' · vencida' : ''}
                              </span>
                            </button>
                          )
                        })()}
                      </td>
                      <td className="p-3 text-center sticky right-0 bg-white border-l border-slate-100 shadow-[-4px_0_12px_rgba(0,0,0,0.03)]">
                        <MenuEngrenagem compacto itens={[
                          { icon: Eye, cor: 'text-indigo-600', titulo: 'Visualizar', descricao: 'Abrir a garantia somente para leitura', onClick: () => navigate(`/garantias-daf/${item.id}`, { state: { modo: 'visualizar' } }) },
                          canEditarOS && { icon: Edit2, cor: 'text-blue-600', titulo: 'Editar', descricao: 'Abrir Editar Garantia', onClick: () => navigate(`/garantias-daf/${item.id}`) },
                          atrasoMap.has(item.id) && { icon: MessageSquare, cor: 'text-rose-600', titulo: canJustificar ? 'Justificar atraso' : 'Ver justificativas', descricao: canJustificar ? 'Situação, o que está acontecendo e previsão' : 'Histórico das justificativas de atraso', onClick: () => setModalJustif(item) },
                          canExcluirOS && { icon: Trash2, cor: 'text-red-600', titulo: 'Excluir', descricao: 'Remover esta garantia', onClick: () => confirmarExcluir(item) },
                        ]} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
      {!isAndamento && (
        <p className="text-[10px] text-slate-400">
          {dadosFiltrados.length} registro(s) exibido(s)
          {filtroCard && <> · filtrado por <strong>{CARDS_GRUPOS.find(c => c.key === filtroCard)?.label}</strong></>}
          {statusFiltro && <> · filtrado por <strong>{STATUS_MAP[statusFiltro]?.label}</strong></>}
          {dadosFiltrados.length !== dados.length && <> de {dados.length} total</>}
        </p>
      )}


      {/* MODAL EXCLUIR */}
      {modalJustif && (
        <JustificativaAtrasoModal
          garantia={modalJustif}
          motivos={atrasoMap.get(modalJustif.id) || []}
          usuario={user?.email}
          podeJustificar={canJustificar}
          onClose={() => setModalJustif(null)}
          onSalvo={(nova) => setJustifMap(prev => { const m = new Map(prev); m.set(nova.garantia_id, nova); return m })}
        />
      )}
      {modalExcluir && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[420px] shadow-xl overflow-hidden">
            <div className="p-4 flex items-start gap-3">
              <div className="p-2 bg-red-50 text-red-600 rounded-full shrink-0"><ShieldAlert className="h-5 w-5" /></div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Remover Garantia</h3>
                <p className="text-xs text-slate-500">Confirma a exclusão permanente de <strong className="text-slate-800">"{nomeExcluir}"</strong>? O histórico de alterações também será apagado.</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 p-3 bg-slate-50 border-t border-slate-100">
              <button onClick={() => setModalExcluir(false)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors">Voltar</button>
              <button onClick={handleExcluir} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-red-600 hover:bg-red-700 shadow-sm transition-colors">Sim, Excluir</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal — Excluir O.S. sem faturamento e não abertas (aviso) */}
      {modalExcluirSemFat && (() => { const grpModal = grpDoAviso(modalExcluirSemFat); return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-lg mx-4 max-h-[85vh] flex flex-col">
            <h3 className="text-sm font-bold text-slate-800 mb-2">Excluir {grpModal.length} garantia(s)?</h3>
            <p className="text-xs text-slate-500 mb-3">
              {{
                canceladas: 'Estas O.S. estão canceladas no Dealer.net.',
                pend_cancel: 'Estas O.S. estão com o cancelamento pendente de autorização no Dealer.net.',
                reabertas: 'Estas O.S. foram reabertas no Dealer.net.',
              }[modalExcluirSemFat] || 'Estas O.S. não foram faturadas e não estão abertas no Dealer.net.'}{' '}
              A exclusão remove as garantias do sistema permanentemente — não é possível desfazer.
            </p>
            <div className="overflow-y-auto border border-slate-200 rounded-md mb-4">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 font-bold sticky top-0">
                  <tr><th className="text-left p-2">Nº O.S.</th><th className="text-left p-2">Empresa</th><th className="text-left p-2">Tipo</th><th className="text-left p-2">Situação</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {grpModal.map(g => (
                    <tr key={g.id}>
                      <td className="p-2 font-mono font-bold text-slate-800">{g.numero_os}</td>
                      <td className="p-2 text-slate-600">{empresaNome(g)}</td>
                      <td className="p-2 text-slate-600">{tipoCode(g.tipo_os_sigla) || tipoCode(g.tipo_garantia_descricao)}</td>
                      <td className="p-2 text-slate-600">{situacaoDe(g)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setModalExcluirSemFat(null)}
                disabled={excluindoSemFat}
                className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleExcluirSemFat}
                disabled={excluindoSemFat}
                className="flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-red-600 hover:bg-red-700 shadow-sm transition-colors disabled:opacity-60"
              >
                {excluindoSemFat && <Loader2 className="h-3 w-3 animate-spin" />}
                {excluindoSemFat ? 'Excluindo...' : `Sim, excluir ${grpModal.length}`}
              </button>
            </div>
          </div>
        </div>
      )})()}

      {/* Modal — Excluir em lote */}
      {modalExcluirLote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-sm mx-4">
            <h3 className="text-sm font-bold text-slate-800 mb-2">Excluir {selecionados.size} registro(s)?</h3>
            <p className="text-xs text-slate-500 mb-5">
              Esta ação removerá permanentemente os {selecionados.size} registro(s) selecionados de Garantias DAF Aberto. Não é possível desfazer.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setModalExcluirLote(false)}
                disabled={excluindoLote}
                className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleExcluirLote}
                disabled={excluindoLote}
                className="flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-red-600 hover:bg-red-700 shadow-sm transition-colors disabled:opacity-60"
              >
                {excluindoLote && <Loader2 className="h-3 w-3 animate-spin" />}
                {excluindoLote ? 'Excluindo...' : 'Sim, Excluir Todos'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
