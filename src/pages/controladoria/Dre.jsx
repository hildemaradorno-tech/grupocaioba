import React, { useEffect, useMemo, useState } from 'react'
import { Plus, FileBarChart } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import PermissionActionButtons from '../../components/PermissionActionButtons'
import { apiService } from '../../services/api'
import { CabecalhoControladoria, ModalForm, ConfirmarExclusao, BadgeAtivo, INPUT, LABEL } from './ControladoriaNav'

// DRE › estrutura no formato da planilha do usuário: CodGrupoDRE | Conta Gerencial | Tipo | Descrição | Fórmula.
// Tipo: A = analítica (recebe contas do Plano), ST = subtotal, PCT = percentual, NA = separador visual.
// Gravado em ctb_dre_linhas (codigo_grupo, descricao, tipo, descricao_detalhe, formula) e lido pelo
// Power BI em vw_ctb_dre_estrutura. "ordem" é a posição na tela — permite inserir linha entre duas.

const MENU = 'controladoria/dre'
const FORM_VAZIO = { codigo_grupo: '', ordem: '', descricao: '', tipo: 'A', sinal: 1, destaque: false, ativo: true, descricao_detalhe: '', formula: '' }
export const TIPOS_DRE = {
  A: { label: 'A', nome: 'Analítica (soma contas)', chip: 'bg-slate-100 text-slate-600 border-slate-200' },
  ST: { label: 'ST', nome: 'Subtotal', chip: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  PCT: { label: 'PCT', nome: 'Percentual', chip: 'bg-amber-50 text-amber-700 border-amber-200' },
  NA: { label: 'NA', nome: 'Separador (não calcula)', chip: 'bg-slate-50 text-slate-400 border-slate-200' },
}

export default function Dre() {
  const [linhas, setLinhas] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [modalAberto, setModalAberto] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(FORM_VAZIO)
  const [erroModal, setErroModal] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const [excluir, setExcluir] = useState(null)

  const { hasActionOrDefault } = useAuth()
  const canEdit = hasActionOrDefault(MENU, 'editar')

  const loadData = async () => {
    setLoading(true)
    setError(null)
    try {
      setLinhas(await apiService.getCtbDreLinhas())
    } catch (err) {
      setError(err.message || String(err))
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { loadData() }, [])

  const ordenadas = useMemo(
    () => [...linhas].sort((a, b) => (a.ordem - b.ordem) || ((a.codigo_grupo ?? 0) - (b.codigo_grupo ?? 0))),
    [linhas]
  )
  const proximoCodigo = () => linhas.reduce((m, l) => Math.max(m, l.codigo_grupo || 0), 0) + 1

  // Incluir no fim, ou logo abaixo de uma linha (ordem no meio do caminho até a próxima).
  const abrirIncluir = (abaixoDe = null) => {
    let ordem = linhas.reduce((m, l) => Math.max(m, l.ordem || 0), 0) + 10
    if (abaixoDe) {
      const i = ordenadas.findIndex(l => l.id === abaixoDe.id)
      const prox = ordenadas[i + 1]
      ordem = prox ? Math.floor((abaixoDe.ordem + prox.ordem) / 2) : abaixoDe.ordem + 10
      if (prox && ordem === abaixoDe.ordem) ordem = abaixoDe.ordem + 1 // sem espaço: as de baixo são renumeradas ao salvar
    }
    setEditingId(null)
    setForm({ ...FORM_VAZIO, codigo_grupo: proximoCodigo(), ordem })
    setErroModal(null)
    setModalAberto(true)
  }
  const abrirEditar = (l) => {
    setEditingId(l.id)
    setForm({
      codigo_grupo: l.codigo_grupo ?? '', ordem: l.ordem, descricao: l.descricao, tipo: l.tipo, sinal: l.sinal,
      destaque: !!l.destaque, ativo: l.ativo ?? true, descricao_detalhe: l.descricao_detalhe || '', formula: l.formula || '',
    })
    setErroModal(null)
    setModalAberto(true)
  }

  const handleSalvar = async () => {
    setSalvando(true)
    setErroModal(null)
    try {
      // Ordem já ocupada por outra linha: empurra essa e as de baixo 10 posições.
      const ordem = Number(form.ordem) || 0
      const ocupada = linhas.find(l => l.id !== editingId && l.ordem === ordem)
      if (ocupada) {
        for (const l of ordenadas.filter(x => x.id !== editingId && x.ordem >= ordem).reverse()) {
          await apiService.salvarCtbDreLinha(l.id, { ...l, ordem: l.ordem + 10 })
        }
      }
      await apiService.salvarCtbDreLinha(editingId, form)
      await loadData()
      setModalAberto(false)
    } catch (err) {
      const msg = err.message || String(err)
      setErroModal(msg.includes('codigo_grupo') ? 'Já existe uma linha com esse Cód. Grupo DRE.' : 'Erro ao salvar: ' + msg)
    } finally {
      setSalvando(false)
    }
  }

  const handleExcluir = async () => {
    try {
      await apiService.deleteCtbDreLinha(excluir.id)
      await loadData()
    } catch (err) {
      setError('Erro ao excluir: ' + (err.message || String(err)))
    } finally {
      setExcluir(null)
    }
  }

  return (
    <div className="p-6 space-y-4 max-w-screen-2xl">
      <CabecalhoControladoria
        acao={canEdit && (
          <button onClick={() => abrirIncluir()} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-2 rounded-md shadow-sm transition-colors">
            <Plus className="h-4 w-4" /> Incluir Linha
          </button>
        )}
      />

      {loading ? (
        <div className="text-sm text-slate-500">Carregando...</div>
      ) : error ? (
        <div className="bg-yellow-50 border border-yellow-200 rounded p-6">
          <h2 className="text-lg font-semibold mb-2">Erro</h2>
          <p className="mb-4 text-sm text-slate-700">{error}</p>
          <button onClick={loadData} className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm">Tentar novamente</button>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[11px] font-semibold uppercase tracking-wider">
                <th className="p-3 w-20 text-center">Ações</th>
                <th className="p-3 w-24 text-center whitespace-nowrap">Cód. Grupo DRE</th>
                <th className="p-3 whitespace-nowrap">Conta Gerencial</th>
                <th className="p-3 w-16 text-center">Tipo</th>
                <th className="p-3">Descrição</th>
                <th className="p-3">Fórmula</th>
                <th className="p-3 w-24 text-center">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {ordenadas.length === 0 ? (
                <tr><td colSpan="7" className="p-6 text-center text-slate-400">Nenhuma linha cadastrada. Use "Incluir Linha".</td></tr>
              ) : ordenadas.map(l => {
                const forte = l.destaque || l.tipo === 'ST' || l.tipo === 'PCT'
                const separador = l.tipo === 'NA'
                return (
                  <tr key={l.id} className={`transition-colors ${l.tipo === 'ST' ? 'bg-indigo-50/40' : 'hover:bg-slate-50/70'} ${l.ativo === false ? 'opacity-50' : ''}`}>
                    <td className="p-2">
                      <PermissionActionButtons engrenagem menuPath={MENU} onEdit={() => abrirEditar(l)} onDelete={() => setExcluir(l)}
                        extras={[canEdit && { icon: Plus, cor: 'text-indigo-600', titulo: 'Inserir linha abaixo', descricao: 'Nova linha da DRE logo abaixo desta', onClick: () => abrirIncluir(l) }]} />
                    </td>
                    <td className="p-3 text-center font-mono font-bold text-slate-500">{l.codigo_grupo ?? '—'}</td>
                    <td className={`p-3 whitespace-nowrap ${separador ? 'text-slate-400' : forte ? 'font-bold text-slate-900' : 'font-medium'}`}>{l.descricao}</td>
                    <td className="p-3 text-center">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${TIPOS_DRE[l.tipo]?.chip || ''}`} title={TIPOS_DRE[l.tipo]?.nome}>{l.tipo}</span>
                    </td>
                    <td className="p-3 text-slate-600">{l.descricao_detalhe || ''}</td>
                    <td className="p-3 text-slate-600">{l.formula || ''}</td>
                    <td className="p-3 text-center"><BadgeAtivo ativo={l.ativo} /></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {modalAberto && (
        <ModalForm
          titulo={editingId ? 'Editar Linha da DRE' : 'Incluir Linha da DRE'}
          icon={FileBarChart}
          erro={erroModal}
          salvando={salvando}
          onFechar={() => setModalAberto(false)}
          onSalvar={handleSalvar}
          largura="w-[620px]"
        >
          <div className="grid grid-cols-4 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className={LABEL}>Cód. Grupo DRE *</label>
              <input required type="number" value={form.codigo_grupo} onChange={e => setForm(f => ({ ...f, codigo_grupo: e.target.value }))} className={INPUT} />
            </div>
            <div className="flex flex-col gap-1.5 col-span-3">
              <label className={LABEL}>Conta Gerencial *</label>
              <input required value={form.descricao} onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))} placeholder="Ex: ( - ) Deduções da receita" className={INPUT} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className={LABEL}>Tipo *</label>
              <select value={form.tipo} onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))} className={INPUT}>
                {Object.entries(TIPOS_DRE).map(([k, t]) => <option key={k} value={k}>{k} — {t.nome}</option>)}
              </select>
            </div>
            {form.tipo === 'A' && (
              <div className="flex flex-col gap-1.5">
                <label className={LABEL}>Sinal *</label>
                <select value={form.sinal} onChange={e => setForm(f => ({ ...f, sinal: Number(e.target.value) }))} className={INPUT}>
                  <option value={1}>(+) Soma</option>
                  <option value={-1}>(-) Subtrai</option>
                </select>
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <label className={LABEL}>Posição (ordem) *</label>
              <input required type="number" value={form.ordem} onChange={e => setForm(f => ({ ...f, ordem: e.target.value }))} className={INPUT} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>Descrição</label>
            <textarea rows={2} value={form.descricao_detalhe} onChange={e => setForm(f => ({ ...f, descricao_detalhe: e.target.value }))} className={INPUT} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>Fórmula</label>
            <textarea rows={2} value={form.formula} onChange={e => setForm(f => ({ ...f, formula: e.target.value }))} placeholder="Ex: RECEITA BRUTA - Deduções da Receita" className={INPUT} />
          </div>
          <div className="flex items-center gap-5">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input type="checkbox" checked={form.destaque} onChange={e => setForm(f => ({ ...f, destaque: e.target.checked }))} className="w-4 h-4" />
              Destacar (negrito)
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input type="checkbox" checked={form.ativo} onChange={e => setForm(f => ({ ...f, ativo: e.target.checked }))} className="w-4 h-4" />
              Ativo
            </label>
          </div>
        </ModalForm>
      )}

      {excluir && (
        <ConfirmarExclusao
          texto={<>Tem certeza que deseja excluir a linha <strong className="text-slate-800">"{excluir.codigo_grupo} — {excluir.descricao}"</strong>?</>}
          onVoltar={() => setExcluir(null)}
          onConfirmar={handleExcluir}
        />
      )}
    </div>
  )
}
