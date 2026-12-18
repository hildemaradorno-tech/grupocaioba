import React, { useEffect, useMemo, useState } from 'react'
import { Plus, X, AlertTriangle, Eye, Search, FileUp, FileText, CalendarDays, Settings, ChevronLeft, ChevronRight, ArrowUp, ArrowDown } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import PermissionActionButtons from '../../components/PermissionActionButtons'
import { apiService } from '../../services/api'
import ProjetosNav from './ProjetosNav'
import { textoPlano } from './textoFormatado'
import { SearchCombobox } from '../../components/SearchCombobox'
import { confirmar } from '../../components/AvisoGlobal'
import { perguntarAvisoTarefaConcluida } from './avisoAcompanhantes'
import ImportarDocumentosCustoModal from './ImportarDocumentosCustoModal'
import ParcelasDocumentoModal from './ParcelasDocumentoModal'
import { TIPOS_DOCUMENTO } from './leitorDocumentosCusto'

// 18/12/2026: 'Desenvolvimento' virou Novo Desenvolvimento / Melhorias / Manutenção Corretiva
export const CATEGORIAS_CUSTO = [
  'Novo Desenvolvimento',
  'Melhorias',
  'Manutenção Corretiva',
  'Contratação',
  'Consultoria',
  'Licença / Software',
  'Infraestrutura',
  'Equipamentos',
  'Treinamento',
  'Viagem',
  'Outros',
]
// Tipo do custo (coluna tipo, separado da Categoria). Tipos por hora mostram Horas de trabalho +
// Valor total e calculam o custo por hora.
export const TIPOS_CUSTO = ['RPA', 'Sistema', 'Outros']
export const TIPOS_POR_HORA = ['RPA']
const parseHoras = (s) => { const t = String(s ?? '').trim().replace(',', '.'); return t === '' ? NaN : Number(t) }
const custoHora = (valor, horas) => (Number(horas) > 0 ? Number(valor || 0) / Number(horas) : null)
const fmtHoras = (h) => `${Number(h).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} h`

const _cache = { dados: null, projetos: null }

// período padrão dos filtros De/Até: mês atual até hoje (18/12/2026)
const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const periodoPadrao = () => { const h = new Date(); return { de: isoLocal(new Date(h.getFullYear(), h.getMonth(), 1)), ate: isoLocal(h) } }
// mês anterior/seguinte a partir do "De": do dia 1 ao último dia (no mês atual, até hoje)
const periodoDoMes = (deAtual, passo) => {
  const h = new Date()
  const base = deAtual ? new Date(deAtual + 'T12:00:00') : h
  const ini = new Date(base.getFullYear(), base.getMonth() + passo, 1)
  const fim = new Date(ini.getFullYear(), ini.getMonth() + 1, 0)
  const ehMesAtual = ini.getFullYear() === h.getFullYear() && ini.getMonth() === h.getMonth()
  return { de: isoLocal(ini), ate: isoLocal(ehMesAtual ? h : fim) }
}
const filtrosPadrao = () => ({ departamento: '', projeto_id: '', categoria: '', status: '', documento: '', tipoData: 'servico', ...periodoPadrao(), busca: '' })

const hoje = () => new Date().toISOString().slice(0, 10)
const fmtData = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR') : '—')
const fmtValor = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
// "1.234,56" / "1234.56" / "1234,5" → 1234.56
const parseValor = (s) => {
  const t = String(s ?? '').trim().replace(/[R$\s]/g, '')
  if (!t) return NaN
  const n = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t
  return Number(n)
}
// documento (fatura/NF) do lançamento: próxima parcela a vencer (ou a última)
const docVencimento = (doc) => {
  const ps = (doc?.parcelas || []).filter(p => p.vencimento).sort((a, b) => a.vencimento.localeCompare(b.vencimento))
  return ps.find(p => p.vencimento >= hoje()) || ps.at(-1) || null
}
const docRotulo = (doc) => `${TIPOS_DOCUMENTO[doc.tipo] || 'Documento'} ${doc.numero}`
const docTitulo = (doc) => [
  `${docRotulo(doc)}${doc.fornecedor_nome ? ' — ' + doc.fornecedor_nome : ''}`,
  `Emissão: ${fmtData(doc.emissao)} · Valor: ${fmtValor(doc.valor)}`,
  doc.forma_pagamento ? `Pagamento: ${doc.forma_pagamento}` : null,
  ...(doc.parcelas || []).map((p, i) => `${i + 1}ª parcela: ${fmtData(p.vencimento)} · ${fmtValor(p.valor)}`),
].filter(Boolean).join('\n')
const valorParaInput = (v) => (v == null ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))

// Status do custo (coluna status em proj_custos_lancamentos, migration proj_custos_status.sql)
export const STATUS_CUSTO = {
  em_andamento: { label: 'Em andamento', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  concluido:    { label: 'Concluído',    cls: 'bg-green-50 text-green-700 border-green-200' },
  // definido ao gravar a fatura/NF importada (migration proj_custos_status_nf_emitida.sql)
  nf_emitida:   { label: 'Nota fiscal emitida', cls: 'bg-emerald-600 text-white border-emerald-700' },
}

const FORM_VAZIO = { data: hoje(), descricao: '', categoria: '', tipo: '', valor: '', horas: '', projeto_id: '', tarefa_id: '', status: 'em_andamento', data_entrega: '' }

// Custo Concluído + Data da Entrega + tarefa vinculada → conclui a tarefa
// (mesmo padrão do "Concluir tarefa": status concluído, 100%, término = data da entrega).
// Devolve true se a tarefa ainda não estava concluída (aí pergunta se avisa quem acompanha).
async function concluirTarefaVinculada(tarefaId, dataEntrega) {
  if (!tarefaId || !dataEntrega) return false
  const antes = await apiService.getTarefaById(tarefaId)
  await apiService.updateTarefa(tarefaId, { status_kanban: 'concluido', progresso_pct: 100, data_fim: dataEntrega })
  return antes?.status_kanban !== 'concluido'
}

export default function CustosProjetos() {
  const [dados, setDados] = useState(() => _cache.dados ?? [])
  const [projetos, setProjetos] = useState(() => _cache.projetos ?? [])
  const [loading, setLoading] = useState(() => _cache.dados === null)
  const [error, setError] = useState(null)
  const [modalAberto, setModalAberto] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(FORM_VAZIO)
  const [salvando, setSalvando] = useState(false)
  const [itemExcluir, setItemExcluir] = useState(null)
  const [itemVisualizado, setItemVisualizado] = useState(null)
  const [filtros, setFiltros] = useState(filtrosPadrao)
  const [importarAberto, setImportarAberto] = useState(false)
  const [menuEngAberto, setMenuEngAberto] = useState(false)
  const [vencAberto, setVencAberto] = useState(null)     // linha com a lista de vencimentos aberta
  const [docParcelas, setDocParcelas] = useState(null)   // fatura/NF com pagamento e parcelas em ajuste
  const { hasActionOrDefault, userNomeCompleto, userNome } = useAuth()
  const canEdit = hasActionOrDefault('projetos/custos', 'editar')
  const canExcluir = hasActionOrDefault('projetos/custos', 'excluir')
  const canImportar = hasActionOrDefault('projetos/custos', 'importar_documento')

  useEffect(() => { loadDados(_cache.dados !== null) }, [])
  useEffect(() => { _cache.dados = dados }, [dados])
  useEffect(() => { _cache.projetos = projetos }, [projetos])

  const loadDados = async (silent = false) => {
    if (!silent) { setLoading(true); setError(null) }
    try {
      const [cs, ps] = await Promise.all([apiService.getProjCustos(), apiService.getProjetosLista()])
      setDados(cs)
      setProjetos(ps)
    } catch (err) {
      if (!silent) setError(err.message || String(err))
    } finally {
      if (!silent) setLoading(false)
    }
  }

  // todos os filtros menos a Categoria: base dos cards (clicar num card filtra a categoria sem sumir com os outros)
  const semCategoria = useMemo(() => {
    const b = filtros.busca.trim().toLowerCase()
    return dados.filter(c =>
      (!filtros.departamento || (c.proj_projetos?.departamento_nome || '') === filtros.departamento) &&
      (!filtros.projeto_id || c.projeto_id === filtros.projeto_id) &&
      (!filtros.status || (c.status || 'em_andamento') === filtros.status) &&
      (!filtros.documento || (filtros.documento === 'com' ? !!c.documento_id : !c.documento_id)) &&
      // De/Até pela data do serviço (lançamento) ou pela emissão da fatura/NF vinculada (18/12/2026)
      (() => {
        const d = filtros.tipoData === 'emissao' ? c.proj_custos_documentos?.emissao : c.data
        if (!filtros.de && !filtros.ate) return true
        if (!d) return false
        return (!filtros.de || d >= filtros.de) && (!filtros.ate || d <= filtros.ate)
      })() &&
      (!b || (c.descricao || '').toLowerCase().includes(b) || (c.proj_projetos?.nome || '').toLowerCase().includes(b) || String(c.proj_custos_documentos?.numero || '').toLowerCase().includes(b))
    )
  }, [dados, filtros.departamento, filtros.projeto_id, filtros.status, filtros.documento, filtros.tipoData, filtros.de, filtros.ate, filtros.busca])
  // ordenação pela coluna Data: padrão da menor para a maior; clicar no título inverte (18/12/2026)
  const [ordemData, setOrdemData] = useState('asc')
  const filtrados = useMemo(() => {
    const lista = semCategoria.filter(c => !filtros.categoria || c.categoria === filtros.categoria)
    const sinal = ordemData === 'asc' ? 1 : -1
    return [...lista].sort((a, b) => sinal * ((a.data || '').localeCompare(b.data || '') || String(a.criado_em || '').localeCompare(String(b.criado_em || ''))))
  }, [semCategoria, filtros.categoria, ordemData])

  const total = useMemo(() => filtrados.reduce((s, c) => s + Number(c.valor || 0), 0), [filtrados])
  const porCategoria = useMemo(() => {
    const m = {}
    semCategoria.forEach(c => { m[c.categoria] = (m[c.categoria] || 0) + Number(c.valor || 0) })
    return Object.entries(m).sort((a, b) => b[1] - a[1])
  }, [semCategoria])
  const totalSemCategoria = useMemo(() => semCategoria.reduce((s, c) => s + Number(c.valor || 0), 0), [semCategoria])
  // filtro Projeto: só os projetos que têm custo lançado (18/12/2026); o formulário continua com todos
  const projetosComCusto = useMemo(() => {
    const ids = new Set(dados.filter(c => !filtros.departamento || (c.proj_projetos?.departamento_nome || '') === filtros.departamento).map(c => c.projeto_id))
    return projetos.filter(p => ids.has(p.id) || p.id === filtros.projeto_id)
  }, [dados, projetos, filtros.projeto_id, filtros.departamento])
  // filtro Departamento: só os departamentos dos projetos que têm custo lançado
  const deptosComCusto = useMemo(() => [...new Set(dados.map(c => c.proj_projetos?.departamento_nome).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [dados])
  const temOutroFiltro = !!(filtros.departamento || filtros.projeto_id || filtros.status || filtros.documento || filtros.de || filtros.ate || filtros.busca)
  const temColunaDocumento = dados.some(c => 'documento_id' in c)

  // "Limpar filtros" volta ao padrão (período = mês atual até hoje)
  const temFiltro = JSON.stringify(filtros) !== JSON.stringify(filtrosPadrao())
  const horasDe = (lista) => lista.reduce((s, c) => s + Number(c.horas || 0), 0)

  const abrirIncluir = () => {
    setEditingId(null)
    setForm({ ...FORM_VAZIO, data: hoje(), projeto_id: filtros.projeto_id || '' })
    setModalAberto(true)
  }

  const abrirEditar = (item) => {
    setEditingId(item.id)
    setForm({
      data: item.data || hoje(),
      descricao: item.descricao || '',
      categoria: item.categoria || '',
      tipo: item.tipo || '',
      valor: valorParaInput(item.valor),
      horas: item.horas != null ? String(item.horas).replace('.', ',') : '',
      projeto_id: item.projeto_id || '',
      tarefa_id: item.tarefa_id || '',
      status: item.status || 'em_andamento',
      data_entrega: item.data_entrega || '',
    })
    setModalAberto(true)
  }

  const handleSalvar = async (e) => {
    e.preventDefault()
    // Projeto é obrigatório (o campo de busca não é um <select required>)
    if (!form.projeto_id) { alert('Selecione o projeto.'); return }
    // Valor é opcional (25/11/2026): em branco grava 0 (coluna NOT NULL default 0)
    const valor = String(form.valor ?? '').trim() === '' ? 0 : parseValor(form.valor)
    if (!Number.isFinite(valor)) { alert('Informe um valor válido (ex: 1.250,00) ou deixe em branco.'); return }
    const porHora = TIPOS_POR_HORA.includes(form.tipo)
    const horas = porHora && String(form.horas ?? '').trim() !== '' ? parseHoras(form.horas) : null
    if (horas !== null && !(Number.isFinite(horas) && horas >= 0)) { alert('Informe as horas como número (ex: 12,5).'); return }
    setSalvando(true)
    try {
      const payload = {
        projeto_id: form.projeto_id,
        data: form.data,
        descricao: form.descricao.trim(),
        categoria: form.categoria,
        tipo: form.tipo || null,
        valor: Math.round(valor * 100) / 100,
        status: form.status || 'em_andamento',
        data_entrega: form.data_entrega || null,
        tarefa_id: form.tarefa_id || null,
        horas: horas !== null ? Math.round(horas * 100) / 100 : null,
      }
      if (editingId) await apiService.updateProjCusto(editingId, payload)
      else await apiService.createProjCusto({ ...payload, criado_por: userNomeCompleto || userNome || null })
      let tarefaConcluida = false
      if (payload.status === 'concluido' && payload.tarefa_id && payload.data_entrega) {
        try { tarefaConcluida = await concluirTarefaVinculada(payload.tarefa_id, payload.data_entrega) }
        catch (err) { alert('Custo salvo, mas não foi possível concluir a tarefa vinculada: ' + (err.message || String(err))) }
      }
      await loadDados(true)
      setModalAberto(false)
      if (tarefaConcluida) await perguntarAvisoTarefaConcluida(payload.tarefa_id)
    } catch (err) {
      alert('Erro ao salvar custo: ' + (err.message || String(err)))
    } finally {
      setSalvando(false)
    }
  }

  // clique no selo de status da tabela: alterna Em andamento ⇄ Concluído
  // Ao concluir sem Data da Entrega, usa a data de hoje; com tarefa vinculada, conclui a tarefa também.
  const alternarStatus = async (item) => {
    const novo = (item.status || 'em_andamento') === 'concluido' ? 'em_andamento' : 'concluido'
    const dataEntrega = novo === 'concluido' ? (item.data_entrega || hoje()) : item.data_entrega
    if (novo === 'concluido' && item.tarefa_id && item.proj_tarefas?.status_kanban !== 'concluido') {
      if (!await confirmar(`Concluir também a tarefa vinculada "${textoPlano(item.proj_tarefas?.nome || '')}" com término em ${fmtData(dataEntrega)}?`)) return
    }
    setDados(ds => ds.map(d => d.id === item.id ? { ...d, status: novo, data_entrega: dataEntrega } : d))
    try {
      await apiService.updateProjCustoStatus(item.id, novo, novo === 'concluido' ? dataEntrega : null)
      if (novo === 'concluido' && item.tarefa_id) {
        const tarefaConcluida = await concluirTarefaVinculada(item.tarefa_id, dataEntrega)
        await loadDados(true)
        if (tarefaConcluida) await perguntarAvisoTarefaConcluida(item.tarefa_id)
      }
    } catch (err) {
      await loadDados(true)
      alert('Erro ao alterar status: ' + (err.message || String(err)))
    }
  }

  const handleConfirmarExclusao = async () => {
    try {
      await apiService.deleteProjCusto(itemExcluir.id)
      await loadDados(true)
    } catch (err) {
      alert('Erro ao excluir custo: ' + (err.message || String(err)))
    } finally {
      setItemExcluir(null)
    }
  }

  if (loading) return <div className="p-6">Carregando...</div>

  if (error) return (
    <div className="p-6">
      <div className="bg-yellow-50 border border-yellow-200 rounded p-6">
        <h2 className="text-lg font-semibold mb-2">Erro ao carregar custos</h2>
        <p className="mb-4 text-sm text-slate-700">{error}</p>
        <button onClick={() => loadDados()} className="bg-blue-600 text-white px-4 py-2 rounded-md">Tentar novamente</button>
      </div>
    </div>
  )

  const inputCls = 'w-full text-xs p-2 border border-slate-200 rounded-md font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500'
  const labelCls = 'text-[11px] font-bold text-slate-500 uppercase tracking-wide'
  const comboCls = 'w-full flex items-center justify-between gap-2 text-xs p-2 border border-slate-200 rounded-md bg-white font-medium text-left focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500'
  const filtroCls = 'text-xs p-1.5 border border-slate-200 rounded-md text-slate-700 bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500'

  return (
    <div className="p-6 space-y-4 w-full">
      <div className="flex items-center justify-between border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Custos de Projetos</h1>
          <p className="text-xs text-slate-500">Lance os custos (desenvolvimento, contratação etc.), vincule cada um ao projeto e confira com a fatura / nota fiscal.</p>
        </div>
        <div className="flex items-center gap-2">
        {canEdit && (
          <button onClick={abrirIncluir} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-2 rounded-md shadow-sm transition-colors">
            <Plus className="h-4 w-4" /> Incluir Custo
          </button>
        )}
        {/* engrenagem ao lado de Incluir Custo com "Importar fatura / NF" (18/12/2026) */}
        {canImportar && (
          <div className="relative">
            <button onClick={() => setMenuEngAberto(a => !a)} title="Mais opções"
              className={`p-2 rounded-md border shadow-sm transition-colors ${menuEngAberto ? 'bg-slate-100 border-slate-300 text-slate-700' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700'}`}>
              <Settings className="h-4 w-4" />
            </button>
            {menuEngAberto && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenuEngAberto(false)} />
                <div className="absolute right-0 top-full mt-1 z-40 bg-white border border-slate-200 rounded-md shadow-lg py-1 min-w-[220px]">
                  <button onClick={() => { setMenuEngAberto(false); setImportarAberto(true) }}
                    title="Ler fatura, nota fiscal (PDF/XML) e boletos e conferir com os custos lançados"
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 text-left">
                    <FileUp className="h-4 w-4 text-blue-600" /> Importar fatura / NF
                  </button>
                </div>
              </>
            )}
          </div>
        )}
        </div>
      </div>

      <ProjetosNav />

      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Departamento</span>
          {/* trocar o departamento limpa o projeto escolhido, se ele for de outro departamento */}
          <select value={filtros.departamento} onChange={e => { const d = e.target.value; setFiltros(f => ({ ...f, departamento: d, projeto_id: d && f.projeto_id && !dados.some(c => c.projeto_id === f.projeto_id && (c.proj_projetos?.departamento_nome || '') === d) ? '' : f.projeto_id })) }} className={`${filtroCls} w-44`}>
            <option value="">Todos</option>
            {deptosComCusto.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Projeto</span>
          <select value={filtros.projeto_id} onChange={e => setFiltros(f => ({ ...f, projeto_id: e.target.value }))} className={`${filtroCls} w-64`}>
            <option value="">Todos os projetos</option>
            {projetosComCusto.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </div>
        {/* Categoria: filtro pelos cards de totais (18/12/2026) */}
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Status</span>
          <select value={filtros.status} onChange={e => setFiltros(f => ({ ...f, status: e.target.value }))} className={`${filtroCls} w-36`}>
            <option value="">Todos</option>
            {Object.entries(STATUS_CUSTO).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
        </div>
        {temColunaDocumento && (
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase">Fatura / NF</span>
            <select value={filtros.documento} onChange={e => setFiltros(f => ({ ...f, documento: e.target.value }))} className={`${filtroCls} w-36`}>
              <option value="">Todos</option>
              <option value="com">Com documento</option>
              <option value="sem">Sem documento</option>
            </select>
          </div>
        )}
        {temFiltro && (
          <button onClick={() => setFiltros(filtrosPadrao())} className="text-xs font-semibold text-slate-500 hover:text-slate-700 px-2 py-1.5">
            Limpar filtros
          </button>
        )}
      </div>
      {/* 2ª linha (abaixo de Departamento): tipo de data, período, setas de mês e busca (18/12/2026) */}
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Filtrar data por</span>
          <select value={filtros.tipoData} onChange={e => setFiltros(f => ({ ...f, tipoData: e.target.value }))} className={`${filtroCls} w-44`}
            title="Data do serviço: data de cada lançamento. Data da fatura/NF: emissão do documento vinculado (custos sem fatura/NF não entram).">
            <option value="servico">Data do serviço</option>
            <option value="emissao">Data da fatura / NF</option>
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase">De</span>
          <input type="date" value={filtros.de} onChange={e => setFiltros(f => ({ ...f, de: e.target.value }))} className={filtroCls} />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Até</span>
          <input type="date" value={filtros.ate} onChange={e => setFiltros(f => ({ ...f, ate: e.target.value }))} className={filtroCls} />
        </div>
        {/* passar o mês para trás / para frente (18/12/2026) */}
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setFiltros(f => ({ ...f, ...periodoDoMes(f.de, -1) }))} title="Mês anterior"
            className="p-1.5 border border-slate-200 rounded-md bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700"><ChevronLeft className="h-4 w-4" /></button>
          <button type="button" onClick={() => setFiltros(f => ({ ...f, ...periodoDoMes(f.de, 1) }))} title="Próximo mês"
            className="p-1.5 border border-slate-200 rounded-md bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700"><ChevronRight className="h-4 w-4" /></button>
        </div>
        <div className="flex flex-col gap-1 flex-1 min-w-[180px]">
          <span className="text-[11px] font-bold text-slate-400 uppercase">Buscar</span>
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input type="text" value={filtros.busca} onChange={e => setFiltros(f => ({ ...f, busca: e.target.value }))} placeholder="Descrição, projeto ou nº da fatura/NF" className={`${filtroCls} w-full pl-7`} />
          </div>
        </div>
      </div>

      {/* Totais — clicar num card filtra a tabela pela categoria; o Total mostra todas de novo (18/12/2026) */}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setFiltros(f => ({ ...f, categoria: '' }))} title="Mostrar todas as categorias"
          className={`text-left bg-white border rounded-lg px-4 py-2 shadow-sm transition-colors hover:border-blue-300 ${!filtros.categoria ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200'}`}>
          <div className="text-[11px] font-bold text-slate-400 uppercase">Total {temOutroFiltro ? 'filtrado' : 'geral'}</div>
          <div className="text-base font-bold text-slate-900">{fmtValor(totalSemCategoria)}</div>
          <div className="text-[11px] text-slate-400">{semCategoria.length} lançamento(s){horasDe(semCategoria) > 0 ? <> · <strong className="text-indigo-600">{fmtHoras(horasDe(semCategoria))}</strong></> : null}</div>
        </button>
        {porCategoria.map(([cat, v]) => {
          const ativo = filtros.categoria === cat
          const daCat = semCategoria.filter(c => c.categoria === cat)
          const qtd = daCat.length
          const horasCat = horasDe(daCat)
          return (
            <button key={cat} type="button" onClick={() => setFiltros(f => ({ ...f, categoria: ativo ? '' : cat }))}
              title={ativo ? 'Clique para mostrar todas as categorias' : `Filtrar a tabela por ${cat}`}
              className={`text-left bg-white border rounded-lg px-3 py-2 shadow-sm transition-colors hover:border-blue-300 ${ativo ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-slate-200'}`}>
              <div className={`text-[11px] font-bold uppercase ${ativo ? 'text-blue-600' : 'text-slate-400'}`}>{cat}</div>
              <div className="text-base font-bold text-slate-700">{fmtValor(v)}</div>
              <div className="text-[11px] text-slate-400">{qtd} lançamento(s){horasCat > 0 ? <> · <strong className="text-indigo-600">{fmtHoras(horasCat)}</strong></> : null}</div>
            </button>
          )
        })}
      </div>

      {/* barra de rolagem horizontal para ver todas as colunas (18/12/2026) */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full min-w-[1600px] table-auto text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[11px] font-semibold uppercase tracking-wider">
              <th className="p-3 w-12 text-center">Ações</th>
              <th className="p-3 w-24">
                <button type="button" onClick={() => setOrdemData(o => (o === 'asc' ? 'desc' : 'asc'))}
                  title={ordemData === 'asc' ? 'Da menor para a maior data — clique para inverter' : 'Da maior para a menor data — clique para inverter'}
                  className="inline-flex items-center gap-1 uppercase hover:text-slate-600">
                  Data {ordemData === 'asc' ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
                </button>
              </th>
              <th className="p-3 min-w-[420px]">Descrição</th>
              <th className="p-3 w-40">Categoria</th>
              <th className="p-3 w-64">Projeto</th>
              <th className="p-3 w-36">Departamento</th>
              <th className="p-3 w-32 text-right">Valor</th>
              <th className="p-3 w-32 text-center">Status</th>
              {/* fatura / NF importada numa coluna só, depois do Status (18/12/2026) */}
              <th className="p-3 w-56">Fatura / NF</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
            {filtrados.length === 0 ? (
              <tr><td colSpan="9" className="p-6 text-center text-slate-400">{dados.length === 0 ? 'Nenhum custo lançado.' : 'Nenhum custo encontrado com esses filtros.'}</td></tr>
            ) : filtrados.map(item => (
              <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                {/* engrenagem antes da Data (18/12/2026) */}
                <td className="p-3">
                  <PermissionActionButtons engrenagem menuPath="projetos/custos" onView={() => setItemVisualizado(item)} onEdit={() => abrirEditar(item)} onDelete={canExcluir ? () => setItemExcluir(item) : undefined} />
                </td>
                {/* Data e Entrega numa coluna só (18/12/2026): a entrega aparece embaixo quando é outro dia */}
                <td className="p-3 whitespace-nowrap">
                  {fmtData(item.data)}
                  {item.data_entrega && item.data_entrega !== item.data && (
                    <div className="text-[10px] text-slate-400">Entrega: {fmtData(item.data_entrega)}</div>
                  )}
                </td>
                <td className="p-3">
                  <span>{item.descricao}</span>
                  {item.proj_tarefas?.nome && (
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      Tarefa: <span className="text-slate-500">{textoPlano(item.proj_tarefas.nome)}</span>
                      {item.proj_tarefas.status_kanban === 'concluido' && <span className="ml-1 text-green-600 font-semibold">✓ concluída</span>}
                    </div>
                  )}
                </td>
                {/* Categoria em cima e Tipo embaixo (18/12/2026) */}
                <td className="p-3">
                  <div className="flex flex-col items-start gap-1">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border bg-slate-100 text-slate-600 border-slate-200 whitespace-nowrap">{item.categoria}</span>
                  {item.tipo && <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border bg-indigo-50 text-indigo-700 border-indigo-200">{item.tipo}</span>}
                  </div>
                </td>
                <td className="p-3 font-semibold text-slate-800">{item.proj_projetos?.nome || '—'}</td>
                <td className="p-3 text-slate-600">{item.proj_projetos?.departamento_nome || <span className="text-slate-300">—</span>}</td>
                <td className="p-3 text-right font-bold text-slate-900 whitespace-nowrap">
                  {fmtValor(item.valor)}
                  {Number(item.horas) > 0 && (
                    <div className="text-[10px] font-medium text-indigo-600">{fmtHoras(item.horas)} · {fmtValor(custoHora(item.valor, item.horas))}/h</div>
                  )}
                </td>
                <td className="p-3 text-center">
                  {(() => {
                    const s = STATUS_CUSTO[item.status] || STATUS_CUSTO.em_andamento
                    // "Nota fiscal emitida" vem da importação: o selo não alterna (muda pelo Editar, se precisar)
                    return canEdit && item.status !== 'nf_emitida' ? (
                      <button onClick={() => alternarStatus(item)} title="Clique para alternar Em andamento / Concluído"
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap hover:opacity-80 ${s.cls}`}>{s.label}</button>
                    ) : (
                      <span title={item.status === 'nf_emitida' ? 'Conciliado com a fatura/NF importada' : undefined} className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${s.cls}`}>{s.label}</span>
                    )
                  })()}
                </td>
                {(() => {
                  const doc = item.proj_custos_documentos
                  if (!doc) return <td className="p-3 text-slate-300">—</td>
                  const v = docVencimento(doc)
                  const n = doc.parcelas?.length || 0
                  const idx = v ? doc.parcelas.findIndex(p => p === v) : -1
                  return (
                    <td className="p-3" title={docTitulo(doc)}>
                      {/* clicar no número da fatura/NF também abre o ajuste de vencimento e parcelas */}
                      {canImportar ? (
                        <button type="button" onClick={() => setDocParcelas(doc)} title="Clique para alterar o vencimento, a forma de pagamento ou as parcelas"
                          className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-900 hover:underline whitespace-nowrap"><FileText className="h-3 w-3" /> {docRotulo(doc)}</button>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 whitespace-nowrap"><FileText className="h-3 w-3" /> {docRotulo(doc)}</span>
                      )}
                      {doc.fornecedor_nome && <div className="text-[10px] text-slate-400 whitespace-nowrap">{doc.fornecedor_nome}</div>}
                      <div className="text-[10px] text-slate-500 whitespace-nowrap">Emissão {fmtData(doc.emissao)} · {fmtValor(doc.valor)}</div>
                      {/* só a quantidade de parcelas; o ícone ao lado mostra os vencimentos (o ajuste é pelo clique no número da fatura/NF) */}
                      <div className="relative flex items-center gap-1 text-[10px] text-slate-500 whitespace-nowrap">
                        {doc.forma_pagamento || 'Pagamento —'} · {n} {n === 1 ? 'parcela' : 'parcelas'}
                        {n > 0 && (
                          <button type="button" onClick={() => setVencAberto(a => (a === item.id ? null : item.id))} title="Ver vencimentos"
                            className={`p-0.5 rounded hover:bg-slate-100 ${vencAberto === item.id ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'}`}>
                            <CalendarDays className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {vencAberto === item.id && (
                          <div className="absolute right-0 top-full mt-1 z-20 bg-white border border-slate-200 rounded-md shadow-lg p-2 min-w-[190px]">
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] font-bold text-slate-400 uppercase">{n} {n === 1 ? 'parcela' : 'parcelas'}</span>
                              <button type="button" onClick={() => setVencAberto(null)} className="text-slate-300 hover:text-slate-500"><X className="h-3 w-3" /></button>
                            </div>
                            {(doc.parcelas || []).map((p, i) => (
                              <div key={i} className={`flex justify-between gap-3 text-[11px] py-0.5 ${i === idx ? 'font-bold text-slate-800' : 'text-slate-600'}`}>
                                <span>{i + 1}ª · {fmtData(p.vencimento)}</span>
                                <span>{fmtValor(p.valor)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </td>
                  )
                })()}
              </tr>
            ))}
          </tbody>
          {filtrados.length > 0 && (
            <tfoot>
              <tr className="bg-slate-50 border-t border-slate-200 text-xs">
                <td colSpan="6" className="p-3 text-right font-bold text-slate-500 uppercase text-[11px]">Total</td>
                <td className="p-3 text-right font-bold text-slate-900 whitespace-nowrap">{fmtValor(total)}</td>
                <td colSpan="2" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {modalAberto && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[860px] max-w-[95vw] max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900">{editingId ? 'Editar Custo' : 'Incluir Custo'}</h3>
              <button onClick={() => setModalAberto(false)} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
            <form onSubmit={handleSalvar}>
              <div className="p-5 space-y-4">
                <div className="flex gap-3">
                  <div className="flex flex-col gap-1.5 w-40">
                    <label className={labelCls}>Data *</label>
                    <input type="date" required value={form.data} onChange={e => setForm(f => ({ ...f, data: e.target.value }))} className={inputCls} />
                  </div>
                  <div className="flex flex-col gap-1.5 flex-1">
                    <label className={labelCls}>Categoria *</label>
                    <select required value={form.categoria} onChange={e => setForm(f => ({ ...f, categoria: e.target.value }))} className={inputCls}>
                      <option value="">Selecione...</option>
                      {CATEGORIAS_CUSTO.map(c => <option key={c} value={c}>{c}</option>)}
                      {form.categoria && !CATEGORIAS_CUSTO.includes(form.categoria) && <option value={form.categoria}>{form.categoria}</option>}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5 w-44">
                    <label className={labelCls}>Tipo</label>
                    <select value={form.tipo} onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))} className={inputCls}>
                      <option value="">Selecione...</option>
                      {TIPOS_CUSTO.map(t => <option key={t} value={t}>{t}</option>)}
                      {form.tipo && !TIPOS_CUSTO.includes(form.tipo) && <option value={form.tipo}>{form.tipo}</option>}
                    </select>
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className={labelCls}>Descrição *</label>
                  <input type="text" required value={form.descricao} onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))}
                    placeholder="Ex: Desenvolvimento do módulo de integração" className={inputCls} />
                </div>
                {TIPOS_POR_HORA.includes(form.tipo) && (() => {
                  const ch = custoHora(parseValor(form.valor) || 0, parseHoras(form.horas))
                  return (
                    <div className="flex gap-3 items-end p-3 rounded-md bg-indigo-50/60 border border-indigo-100">
                      <div className="flex flex-col gap-1.5 w-32">
                        <label className={labelCls}>Horas de trabalho</label>
                        <input type="text" inputMode="decimal" value={form.horas} onChange={e => setForm(f => ({ ...f, horas: e.target.value }))}
                          placeholder="0" className={`${inputCls} text-right`} />
                      </div>
                      <div className="flex flex-col gap-1.5 flex-1">
                        <span className={labelCls}>Custo por hora</span>
                        <div className="text-sm font-bold text-indigo-700 py-1.5">
                          {ch != null && Number.isFinite(ch) ? `${fmtValor(ch)} / h` : <span className="text-xs font-medium text-slate-400">Informe horas e valor total</span>}
                        </div>
                      </div>
                    </div>
                  )
                })()}
                <div className="flex gap-3">
                  <div className="flex flex-col gap-1.5 w-40">
                    <label className={labelCls}>{TIPOS_POR_HORA.includes(form.tipo) ? 'Valor total (R$)' : 'Valor (R$)'}</label>
                    <input type="text" inputMode="decimal" value={form.valor} onChange={e => setForm(f => ({ ...f, valor: e.target.value }))}
                      onBlur={() => { const v = parseValor(form.valor); if (Number.isFinite(v)) setForm(f => ({ ...f, valor: valorParaInput(v) })) }}
                      placeholder="0,00" className={`${inputCls} text-right`} />
                  </div>
                  <div className="flex flex-col gap-1.5 flex-1">
                    <label className={labelCls}>Projeto *</label>
                    <SearchCombobox
                      value={form.projeto_id}
                      onChange={id => setForm(f => ({ ...f, projeto_id: id, tarefa_id: id === f.projeto_id ? f.tarefa_id : '' }))}
                      opcoes={projetos}
                      placeholder="Selecione o projeto..."
                      emptyOptionLabel="Nenhum"
                      searchPlaceholder="Buscar projeto..."
                      notFoundLabel="Nenhum projeto encontrado"
                      getLabel={p => p.nome}
                      getSearchText={p => p.nome || ''}
                      buttonClassName={comboCls}
                    />
                  </div>
                </div>
                {/* Tarefa vinculada retirada do formulário (18/12/2026): o custo é vinculado só ao projeto */}
                <div className="flex gap-3">
                  <div className="flex flex-col gap-1.5 w-40">
                    <label className={labelCls}>Data da Entrega</label>
                    <input type="date" value={form.data_entrega} onChange={e => setForm(f => ({ ...f, data_entrega: e.target.value }))} className={inputCls} />
                  </div>
                  <div className="flex flex-col gap-1.5 flex-1">
                    <label className={labelCls}>Status *</label>
                    <select required value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} className={inputCls}>
                      {Object.entries(STATUS_CUSTO).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
                    </select>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 p-3 bg-slate-50 border-t border-slate-100">
                <button type="button" onClick={() => setModalAberto(false)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors">Cancelar</button>
                <button type="submit" disabled={salvando} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 shadow-sm transition-colors">{salvando ? 'Salvando...' : 'Salvar Dados'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {importarAberto && (
        <ImportarDocumentosCustoModal
          custos={dados}
          projetos={projetos}
          categorias={CATEGORIAS_CUSTO}
          tipos={TIPOS_CUSTO}
          usuario={userNomeCompleto || userNome || null}
          onClose={() => setImportarAberto(false)}
          onSalvo={() => loadDados(true)}
        />
      )}

      {docParcelas && (
        <ParcelasDocumentoModal doc={docParcelas} onClose={() => setDocParcelas(null)} onSalvo={() => loadDados(true)} />
      )}

      {itemVisualizado && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[420px] shadow-xl overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2"><Eye className="h-4 w-4 text-slate-500" /> Visualizar Custo</h3>
              <button onClick={() => setItemVisualizado(null)} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-5 grid grid-cols-2 gap-3">
              {[
                ['Data', fmtData(itemVisualizado.data)],
                ['Categoria', itemVisualizado.categoria],
                ['Tipo', itemVisualizado.tipo || '—'],
                ['Descrição', itemVisualizado.descricao, true],
                ['Projeto', itemVisualizado.proj_projetos?.nome || '—', true],
                ['Valor', fmtValor(itemVisualizado.valor)],
                ...(Number(itemVisualizado.horas) > 0 ? [
                  ['Horas', fmtHoras(itemVisualizado.horas)],
                  ['Custo por hora', `${fmtValor(custoHora(itemVisualizado.valor, itemVisualizado.horas))} / h`],
                ] : []),
                ['Status', (STATUS_CUSTO[itemVisualizado.status] || STATUS_CUSTO.em_andamento).label],
                ['Data da Entrega', itemVisualizado.data_entrega ? fmtData(itemVisualizado.data_entrega) : '—'],
                ['Lançado por', itemVisualizado.criado_por || '—'],
                ...(itemVisualizado.proj_custos_documentos ? (() => {
                  const doc = itemVisualizado.proj_custos_documentos
                  return [
                    ['Fatura / NF', docRotulo(doc)],
                    ['Emissão', fmtData(doc.emissao)],
                    ['Fornecedor', doc.fornecedor_nome || '—', true],
                    ['Valor da Fatura / NF', fmtValor(doc.valor)],
                    ['Forma de pagamento', doc.forma_pagamento || '—'],
                    ...(doc.parcelas || []).map((p, i) => [`${i + 1}ª parcela`, `${fmtData(p.vencimento)} · ${fmtValor(p.valor)}`]),
                  ]
                })() : []),
              ].map(([l, v, full]) => (
                <div key={l} className={`flex flex-col gap-0.5 ${full ? 'col-span-2' : ''}`}>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">{l}</span>
                  <span className="text-xs font-semibold text-slate-800 whitespace-pre-line">{v}</span>
                </div>
              ))}
            </div>
            <div className="flex justify-end p-3 bg-slate-50 border-t border-slate-100">
              <button onClick={() => setItemVisualizado(null)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors">Fechar</button>
            </div>
          </div>
        </div>
      )}

      {itemExcluir && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[400px] shadow-xl overflow-hidden">
            <div className="p-4 flex items-start gap-3">
              <div className="p-2 bg-red-50 text-red-600 rounded-full shrink-0"><AlertTriangle className="h-5 w-5" /></div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Confirmar Exclusão</h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Deseja excluir o custo <strong className="text-slate-800">"{itemExcluir.descricao}"</strong> de <strong className="text-slate-800">{fmtValor(itemExcluir.valor)}</strong>?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 p-3 bg-slate-50 border-t border-slate-100">
              <button onClick={() => setItemExcluir(null)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors">Voltar</button>
              <button onClick={handleConfirmarExclusao} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-red-600 hover:bg-red-700 shadow-sm transition-colors">Sim, Excluir</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
