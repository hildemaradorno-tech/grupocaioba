import React, { useEffect, useState, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useSessionState } from '../../hooks/useSessionState'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Search, Eye, ShieldAlert,
  RotateCcw, Download,
  XCircle, RefreshCw, Settings, BookOpen, Package,
} from 'lucide-react'
import { apiService } from '../../services/api'
import MenuEngrenagem from '../../components/MenuEngrenagem'
import { useAuth } from '../../context/AuthContext'
import GarantiasDafImportFaturadosModal from './GarantiasDafImportFaturadosModal'
import { useEmpresasGarantias } from '../../hooks/useEmpresasGarantias'
import EngrenagemRegras from './EngrenagemRegras'
import { useRegrasFabrica, guardaPecas } from './regrasFabrica'

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'

const fmtData  = (s) => { if (!s) return '—'; try { return new Date(s + 'T12:00:00').toLocaleDateString('pt-BR') } catch { return s } }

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

const fmt = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

const FILTROS_VAZIOS = { numero_os: '', chassi: '', cliente: '', numero_nf: '', data_inicio: '', data_fim: '' }

// onLastModified: informa a data do ROF017 (faturamento por O.S.) para o topo de BI — Garantias DAF.
export default function GarantiasDafFaturadas({ slotAcoes, onLastModified } = {}) {
  useEffect(() => {
    const BACKEND = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    fetch(`${BACKEND}/api/garantias/sharepoint/rof017/info`)
      .then(r => (r.ok ? r.json() : {}))
      .then(d => onLastModified?.(d.lastModified ?? null))
      .catch(() => {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  // slotAcoes: espaço na linha das abas de Garantias DAF onde ficam os botões desta tela.
  const naLinhaDasAbas = (el) => (slotAcoes ? createPortal(el, slotAcoes) : el)
  const navigate = useNavigate()
  const { user, hasActionOrDefault } = useAuth()
  const { filtrosEmpresa } = useEmpresasGarantias()
  const canExcluirOS = hasActionOrDefault('garantias-daf-historicodeos', 'excluir')
  const canImportar = hasActionOrDefault('garantias-daf-historicodeos', 'importar')
  // Engrenagem: mesma permissão "Regras do Sistema" das abas Na Oficina / Com Garantista
  const canRegras = hasActionOrDefault('garantias-daf', 'regras') || hasActionOrDefault('garantias-daf-andamento', 'regras')

  const [dados, setDados] = useState([])
  const [dadosTodos, setDadosTodos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [filtros, setFiltros] = useSessionState('daf_fat_filtros', FILTROS_VAZIOS)
  const [modalExcluir, setModalExcluir] = useState(false)
  const [modalImportarFaturados, setModalImportarFaturados] = useState(false)
  // ?importar_os=N (vindo do aviso "Vincule a O.S." de Títulos a Receber): abre o Importar já buscando a O.S.
  const [osImportar, setOsImportar] = useState(null) // { os, de, ate }
  const [params, setParams] = useSearchParams()
  const osPedida = params.get('importar_os')
  useEffect(() => {
    if (!osPedida) return
    if (canImportar) { setOsImportar({ os: osPedida, de: params.get('de') || '', ate: params.get('ate') || '' }); setModalImportarFaturados(true) }
    const p = new URLSearchParams(params); ['importar_os', 'de', 'ate'].forEach(k => p.delete(k)); setParams(p, { replace: true })
  }, [osPedida]) // eslint-disable-line react-hooks/exhaustive-deps
  const [filtroEmpresaDash, setFiltroEmpresaDash] = useSessionState('daf_fat_empresa', '')
  const [filtroTipoOsDash, setFiltroTipoOsDash] = useSessionState('daf_fat_tipo_os', '')
  const [selecionados, setSelecionados] = useState(new Set())
  const [excluindoLote, setExcluindoLote] = useState(false)
  const [sortCol, setSortCol] = useSessionState('daf_fat_sort_col', 'data_abertura_os')
  const [sortDir, setSortDir] = useSessionState('daf_fat_sort_dir', 'desc')
  const [empresasDim, setEmpresasDim] = useState([])
  const [titulosOsSet, setTitulosOsSet] = useState(new Set())

  const loadData = useCallback(async (f = filtros) => {
    setLoading(true); setError(null)
    try {
      const todos = await apiService.getAllGarantiasParaImport({ ...filtrosEmpresa })
      setDadosTodos(todos)
      const garantias = await apiService.getGarantias({ ...f, ...filtrosEmpresa, status_in: ['E', 'F'] })
      setDados(garantias)
    } catch (err) { setError(err.message || String(err)) }
    finally { setLoading(false) }
  }, [filtros, filtrosEmpresa])

  const carregarVinculoTitulos = useCallback(async () => {
    try {
      const r = await fetch(`${BACKEND_URL}/api/garantias/financeiro/titulos`)
      const data = r.ok ? await r.json() : { rows: [] }
      setTitulosOsSet(new Set((data.rows ?? []).map(row => String(row.os_numero ?? '').trim()).filter(Boolean)))
    } catch {}
  }, [])

  useEffect(() => {
    loadData(filtros)
    apiService.getEmpresas().then(d => setEmpresasDim(d.filter(e => e.ativo !== false))).catch(() => {})
    carregarVinculoTitulos()
  }, [filtrosEmpresa])

  // Limpa seleção sempre que os dados recarregam (nova busca/exclusão) — evita manter
  // ids selecionados que não correspondem mais ao conjunto exibido.
  useEffect(() => { setSelecionados(new Set()) }, [dados])

  // empresa_id → empresa_fantasia (fallback nome_empresa)
  const empresaFantasiaMap = useMemo(() => {
    const m = new Map()
    for (const e of empresasDim) m.set(e.id, e.empresa_fantasia || e.nome_empresa || e.nome_empresa_sistema || '')
    return m
  }, [empresasDim])

  // nome_empresa_sistema → empresa_fantasia — resolve registros sem empresa_id (ex: importados direto do
  // SharePoint) que podem ter o nome gravado com/sem acento, evitando duplicar a empresa no seletor.
  const sistemaNomeMap = useMemo(() => {
    const m = new Map()
    for (const e of empresasDim) {
      const sistema = String(e.nome_empresa_sistema || '').trim()
      if (sistema) m.set(sistema, e.empresa_fantasia || sistema)
    }
    return m
  }, [empresasDim])

  const empresaNome = (item) => {
    if (item.empresa_id) {
      const byId = empresaFantasiaMap.get(item.empresa_id)
      if (byId) return byId
    }
    if (item.empresa_nome) {
      const bySistema = sistemaNomeMap.get(String(item.empresa_nome).trim())
      if (bySistema) return bySistema
    }
    return item.empresa_nome || '—'
  }

  const tipoOsLabel = (item) => item.tipo_garantia_descricao || item.tipo_os_sigla || '—'


  const empresasDisponiveis = useMemo(() => {
    const seen = new Set()
    const list = []
    for (const d of dadosTodos) {
      const fantasia = empresaNome(d)
      if (fantasia && fantasia !== '—' && !seen.has(fantasia)) { seen.add(fantasia); list.push({ fantasia, empresa_nome: d.empresa_nome, empresa_id: d.empresa_id }) }
    }
    return list.sort((a, b) => a.fantasia.localeCompare(b.fantasia, 'pt-BR'))
  }, [dadosTodos, empresaFantasiaMap, sistemaNomeMap])

  // Tipos de OS derivados do que está carregado na tabela (dados), não de dadosTodos —
  // o seletor deve refletir só o que está visível, não o universo completo de importações.
  const tiposOsDisponiveis = useMemo(() => {
    const set = new Set()
    for (const d of dados) {
      const label = tipoOsLabel(d)
      if (label && label !== '—') set.add(label)
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  }, [dados])

  const dadosBase = useMemo(() => {
    let list = dados
    if (filtroEmpresaDash) list = list.filter(d => empresaNome(d) === filtroEmpresaDash)
    if (filtroTipoOsDash) list = list.filter(d => tipoOsLabel(d) === filtroTipoOsDash)
    return list
  }, [dados, filtroEmpresaDash, filtroTipoOsDash, empresaFantasiaMap, sistemaNomeMap])

  const handleFiltroChange = (e) => {
    const { name, value } = e.target
    setFiltros(prev => ({ ...prev, [name]: value }))
  }

  const handleBuscar = (e) => { e.preventDefault(); loadData(filtros) }
  const handleLimpar = () => { setFiltros(FILTROS_VAZIOS); loadData(FILTROS_VAZIOS) }
  const handleLimparTudo = () => {
    handleLimpar()
    setFiltroEmpresaDash('')
    setFiltroTipoOsDash('')
  }
  const temFiltroAtivo = Object.values(filtros).some(v => !!v) || !!filtroEmpresaDash || !!filtroTipoOsDash

  const toggleSelecionado = (id) => {
    setSelecionados(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  const toggleSelecionarTodos = (ids) => {
    setSelecionados(prev => {
      const todosMarcados = ids.length > 0 && ids.every(id => prev.has(id))
      if (todosMarcados) {
        const next = new Set(prev)
        for (const id of ids) next.delete(id)
        return next
      }
      return new Set([...prev, ...ids])
    })
  }

  const handleExcluirSelecionados = async () => {
    setExcluindoLote(true)
    try {
      const ids = [...selecionados]
      for (const id of ids) await apiService.deleteGarantia(id)
      setSelecionados(new Set())
      await loadData(filtros)
    } catch (err) { alert('Erro ao excluir: ' + (err.message || String(err))) }
    finally { setExcluindoLote(false); setModalExcluir(false) }
  }

  const hoje = new Date()

  const diasSemEnvio = (g) => {
    if (g.data_envio_fabrica) return null
    if (!g.data_emissao_nf) return null
    return Math.floor((hoje - new Date(g.data_emissao_nf + 'T12:00:00')) / 86400000)
  }

  const handleSort = (col) => {
    if (sortCol === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortCol(col); setSortDir('asc') }
  }

  // Regras da Fábrica → guarda das peças: N dias do fim do reparo (fechamento da O.S.) antes de descartar.
  // Card "Peças em guarda" filtra a tabela (filtroGuarda: '' | 'guarda' | 'liberadas').
  const regrasFab = useRegrasFabrica()
  const [filtroGuarda, setFiltroGuarda] = useState('')
  const guardaDe = (g) => guardaPecas(g, regrasFab)
  const qtdGuarda = dadosBase.filter(g => guardaDe(g)?.emGuarda).length
  const qtdLiberadas = dadosBase.filter(g => { const x = guardaDe(g); return x && !x.emGuarda }).length

  const sortedDados = useMemo(() => {
    const arr = filtroGuarda
      ? dadosBase.filter(g => { const x = guardaPecas(g, regrasFab); return x && (filtroGuarda === 'guarda' ? x.emGuarda : !x.emGuarda) })
      : [...dadosBase]
    arr.sort((a, b) => {
      if (sortCol === 'total') {
        const va = Number(a.valor_pecas || 0) + Number(a.valor_servicos || 0)
        const vb = Number(b.valor_pecas || 0) + Number(b.valor_servicos || 0)
        return sortDir === 'asc' ? va - vb : vb - va
      }
      const va = String(a[sortCol] ?? '').toLowerCase()
      const vb = String(b[sortCol] ?? '').toLowerCase()
      const cmp = va.localeCompare(vb, 'pt-BR', { numeric: true })
      return sortDir === 'asc' ? cmp : -cmp
    })
    return arr
  }, [dadosBase, sortCol, sortDir, filtroGuarda, regrasFab])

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
        <div className="flex items-center gap-3">
            <button
              onClick={() => { loadData(filtros); carregarVinculoTitulos() }}
              disabled={loading}
              title="Atualizar"
              className="flex items-center justify-center p-1.5 rounded-md bg-orange-500 hover:bg-orange-600 text-white shadow-sm transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <EngrenagemRegras podeRegras={canRegras} usuario={user?.email} />
            <button
              onClick={() => window.open('/garantias-daf-manual', '_blank')}
              title="Manual de operação"
              className="flex items-center justify-center p-1.5 rounded-md bg-orange-500 hover:bg-orange-600 text-white shadow-sm transition-colors"
            >
              <BookOpen className="h-3.5 w-3.5" />
            </button>
          {canExcluirOS && selecionados.size > 0 && (
            <button
              onClick={() => setModalExcluir(true)}
              className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold px-3 py-2 rounded-md shadow-sm transition-colors"
            >
              <XCircle className="h-4 w-4" /> Excluir selecionadas ({selecionados.size})
            </button>
          )}
        </div>
        </div>
      </div>
      )}

      {/* ── FILTROS AVANÇADOS ── */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm">
        <div className="w-full flex items-center justify-between px-4 py-3 gap-3">
          <div className="flex-1 flex items-center gap-2 text-xs font-semibold text-slate-700 min-w-0">
            <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            Filtros
          </div>
          {temFiltroAtivo && (
            <button
              type="button"
              onClick={handleLimparTudo}
              className="whitespace-nowrap flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold rounded-full border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 transition-colors shrink-0"
            >
              <XCircle className="h-3 w-3" /> Limpar filtros
            </button>
          )}
        </div>
          <form onSubmit={handleBuscar} className="px-4 pb-4 border-t border-slate-100">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Empresa</label>
                <select
                  value={filtroEmpresaDash}
                  onChange={e => setFiltroEmpresaDash(e.target.value)}
                  className="text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20 bg-white"
                >
                  <option value="">Todas as empresas</option>
                  {empresasDisponiveis.map(e => <option key={e.fantasia} value={e.fantasia}>{e.fantasia}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Tipo OS</label>
                <select
                  value={filtroTipoOsDash}
                  onChange={e => setFiltroTipoOsDash(e.target.value)}
                  className="text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20 bg-white"
                >
                  <option value="">Todos os tipos</option>
                  {tiposOsDisponiveis.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Período (Data Abertura OS)</label>
                <div className="flex gap-1">
                  <input type="date" name="data_inicio" value={filtros.data_inicio} onChange={handleFiltroChange}
                    className="flex-1 text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20" />
                  <input type="date" name="data_fim" value={filtros.data_fim} onChange={handleFiltroChange}
                    className="flex-1 text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20" />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 mt-3">
              {[
                { name: 'numero_os', placeholder: 'Nº OS', cls: '' },
                { name: 'numero_nf', placeholder: 'Nº NF', cls: '' },
                { name: 'chassi', placeholder: 'Chassi', cls: '' },
                { name: 'cliente', placeholder: 'Proprietário', cls: 'md:col-span-3' },
              ].map(({ name, placeholder, cls }) => (
                <div key={name} className={`flex flex-col gap-1 ${cls}`}>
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
              <button type="button" onClick={handleLimparTudo} className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors">
                <RotateCcw className="h-3.5 w-3.5" /> Limpar
              </button>
              {canImportar && (
                <button type="button" onClick={() => setModalImportarFaturados(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-green-600 hover:bg-green-700 transition-colors">
                <Download className="h-3.5 w-3.5" /> Importar
              </button>
              )}
            </div>
          </form>
      </div>

      {/* ── PEÇAS EM GUARDA (Regras da Fábrica) ── */}
      {!loading && (qtdGuarda > 0 || qtdLiberadas > 0) && (
        <div className="flex flex-wrap gap-3">
          {[
            { key: 'guarda', n: qtdGuarda, titulo: `${qtdGuarda} O.S. com peças em guarda`, sub: `Guardar identificadas por ${regrasFab.fab_dias_guarda_pecas} dias do fim do reparo — não descartar ainda.`,
              cx: 'bg-sky-50 border-sky-300', ring: 'ring-sky-500', ico: 'bg-sky-100 text-sky-600', tx: 'text-sky-800', sx: 'text-sky-700' },
            { key: 'liberadas', n: qtdLiberadas, titulo: `${qtdLiberadas} O.S. com prazo de guarda cumprido`, sub: 'Peças já podem ser descartadas.',
              cx: 'bg-slate-50 border-slate-300', ring: 'ring-slate-500', ico: 'bg-slate-200 text-slate-600', tx: 'text-slate-800', sx: 'text-slate-600' },
          ].filter(a => a.n > 0).map(a => (
            <div key={a.key} onClick={() => setFiltroGuarda(v => (v === a.key ? '' : a.key))}
              title={filtroGuarda === a.key ? 'Clique para mostrar todas as O.S.' : 'Clique para filtrar a tabela só com estas O.S.'}
              className={`flex flex-1 items-center gap-3 border rounded-lg px-4 py-3 cursor-pointer transition-all hover:shadow-sm ${a.cx} ${filtroGuarda === a.key ? 'ring-2 ' + a.ring : ''}`}>
              <div className={`p-1.5 rounded-md shrink-0 ${a.ico}`}><Package className="h-4 w-4" /></div>
              <div className="flex-1 min-w-0">
                <p className={`text-xs font-bold ${a.tx}`}>{a.titulo}</p>
                <p className={`text-[10px] mt-0.5 ${a.sx}`}>{a.sub}</p>
              </div>
              <span className={`shrink-0 text-[10px] font-bold ${a.sx}`}>{filtroGuarda === a.key ? 'Limpar filtro' : 'Ver na tabela'}</span>
            </div>
          ))}
        </div>
      )}

      {/* ── TABELA ── */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto custom-scrollbar-light">
        {loading ? (
          <div className="p-10 text-center text-xs text-slate-400">Carregando...</div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                {canExcluirOS && (
                  <th className="p-3 whitespace-nowrap w-8">
                    <input
                      type="checkbox"
                      checked={sortedDados.length > 0 && sortedDados.every(d => selecionados.has(d.id))}
                      onChange={() => toggleSelecionarTodos(sortedDados.map(d => d.id))}
                      className="rounded border-slate-300"
                    />
                  </th>
                )}
                <th className="p-3 whitespace-nowrap text-center">Ações</th>
                {[
                  { col: 'numero_os',               label: 'Nº OS',                cls: 'whitespace-nowrap' },
                  { col: 'numero_nf',                label: 'Nº NF',               cls: 'whitespace-nowrap' },
                  { col: 'empresa_nome',             label: 'Empresa',              cls: 'whitespace-nowrap min-w-[220px]' },
                  { col: 'tipo_garantia_descricao',  label: 'Tipo OS',              cls: 'whitespace-nowrap' },
                  { col: 'cliente',                  label: 'Proprietário Veículo', cls: 'whitespace-nowrap min-w-[200px]' },
                  { col: 'chassi',                   label: 'Nº Chassi',            cls: 'whitespace-nowrap' },
                  { col: 'data_fechamento_os',       label: 'Descartar peças a partir de', cls: 'whitespace-nowrap' },
                  { col: 'total',                    label: 'Total',                cls: 'whitespace-nowrap text-right w-full' },
                ].map(({ col, label, cls }) => (
                  <th key={col} onClick={() => handleSort(col)}
                    className={`p-3 ${cls} cursor-pointer select-none hover:bg-slate-100 hover:text-slate-600 transition-colors`}>
                    <span className={`flex items-center gap-1 ${cls.includes('text-right') ? 'justify-end' : ''}`}>
                      {label}
                      <span className={sortCol === col ? 'text-blue-500' : 'text-slate-300'}>
                        {sortCol === col ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                      </span>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
              {sortedDados.length === 0 ? (
                <tr><td colSpan={canExcluirOS ? 10 : 9} className="p-10 text-center text-slate-400">Nenhuma garantia faturada encontrada.</td></tr>
              ) : sortedDados.map(item => {
                const vt = Number(item.valor_pecas || 0) + Number(item.valor_servicos || 0)
                const dc = diasSemEnvio(item)
                return (
                  <tr key={item.id} className={`hover:bg-slate-50/70 transition-colors ${dc !== null && dc > 5 ? 'bg-red-50/40' : ''} ${selecionados.has(item.id) ? 'bg-blue-50/60' : ''}`}>
                    {canExcluirOS && (
                      <td className="p-3 whitespace-nowrap">
                        <input
                          type="checkbox"
                          checked={selecionados.has(item.id)}
                          onChange={() => toggleSelecionado(item.id)}
                          className="rounded border-slate-300"
                        />
                      </td>
                    )}
                    <td className="p-3 text-center">
                      <div className="flex justify-center">
                        <MenuEngrenagem compacto itens={[
                          { icon: Eye, cor: 'text-indigo-600', titulo: 'Visualizar', descricao: 'Abrir a garantia somente para leitura', onClick: () => navigate(`/garantias-daf/${item.id}`, { state: { from: '/garantias-daf-historicodeos', modo: 'visualizar' } }) },
                        ]} />
                      </div>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <span className="font-mono font-bold text-slate-900">{item.numero_os || '—'}</span>
                    </td>
                    <td className="p-3 font-mono text-slate-700 whitespace-nowrap">{item.numero_nf || '—'}</td>
                    <td className="p-3 text-slate-700">{empresaNome(item)}</td>
                    <td className="p-3 text-slate-600 whitespace-nowrap" title={item.tipo_garantia_descricao || item.tipo_os_sigla}>{item.tipo_garantia_descricao || item.tipo_os_sigla || '—'}</td>
                    <td className="p-3 text-slate-700 whitespace-nowrap">{item.cliente || '—'}</td>
                    <td className="p-3 font-mono text-slate-500 whitespace-nowrap">{item.chassi ? item.chassi.slice(-8) : '—'}</td>
                    <td className="p-3 whitespace-nowrap">
                      {(() => {
                        const x = guardaDe(item)
                        if (!x) return <span className="text-slate-300">—</span>
                        const d = new Date(x.descartarApartir + 'T12:00:00').toLocaleDateString('pt-BR')
                        return x.emGuarda
                          ? <span className="text-sky-700" title={`Peças em guarda — faltam ${x.diasRestantes} dia(s)`}>{d}</span>
                          : <span className="text-slate-400" title="Prazo de guarda cumprido — pode descartar">{d} ✓</span>
                      })()}
                    </td>
                    <td className="p-3 text-right font-semibold text-slate-900 whitespace-nowrap">{vt > 0 ? fmt(vt) : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
      <p className="text-[10px] text-slate-400">
        {dadosBase.length} registro(s) exibido(s)
      </p>

      {/* MODAL IMPORTAR FATURADOS */}
      {modalImportarFaturados && (
        <GarantiasDafImportFaturadosModal
          osJaImportadas={dadosTodos}
          osInicial={osImportar?.os || ''} periodoInicial={osImportar}
          onClose={() => { setModalImportarFaturados(false); setOsImportar(null) }}
          onImported={() => { loadData(filtros) }}
        />
      )}

      {/* MODAL EXCLUIR */}
      {modalExcluir && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[420px] shadow-xl overflow-hidden">
            <div className="p-4 flex items-start gap-3">
              <div className="p-2 bg-red-50 text-red-600 rounded-full shrink-0"><ShieldAlert className="h-5 w-5" /></div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Remover Garantias</h3>
                <p className="text-xs text-slate-500">Confirma a exclusão permanente de <strong className="text-slate-800">{selecionados.size} OS selecionada{selecionados.size !== 1 ? 's' : ''}</strong>? O histórico de alterações também será apagado.</p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 p-3 bg-slate-50 border-t border-slate-100">
              <button onClick={() => setModalExcluir(false)} disabled={excluindoLote} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors disabled:opacity-50">Voltar</button>
              <button onClick={handleExcluirSelecionados} disabled={excluindoLote} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-red-600 hover:bg-red-700 shadow-sm transition-colors disabled:opacity-50">
                {excluindoLote ? 'Excluindo...' : 'Sim, Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
