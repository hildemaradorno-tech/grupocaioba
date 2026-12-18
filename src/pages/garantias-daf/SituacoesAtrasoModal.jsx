import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Plus, Edit2, Trash2, ListChecks, X, Loader2 } from 'lucide-react'
import { apiService } from '../../services/api'
import { confirmar } from '../../components/AvisoGlobal'

// Engrenagem da Garantias DAF → Situações de Atraso (17/12/2026): lista usada na Justificativa de atraso
// (Com Garantista). Só as ativas aparecem para escolher; as justificativas gravadas guardam o nome da situação.
const VAZIO = { nome: '', ordem: '', ativo: true }

export default function SituacoesAtrasoModal({ onClose }) {
  const [lista, setLista] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [form, setForm] = useState(VAZIO)
  const [editId, setEditId] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState(null)

  const carregar = async () => {
    try { setLista(await apiService.getSituacoesAtraso()) }
    catch (e) { setErro(e.message || String(e)) }
    finally { setCarregando(false) }
  }
  useEffect(() => { carregar() }, [])

  const limpar = () => { setForm(VAZIO); setEditId(null) }
  const gravar = async (acao) => {
    setSalvando(true); setErro(null)
    try { await acao(); limpar(); await carregar() }
    catch (e) { setErro(e.message || String(e)) }
    finally { setSalvando(false) }
  }
  const salvar = (e) => {
    e.preventDefault()
    if (!form.nome.trim()) return
    gravar(() => apiService.saveSituacaoAtraso({ ...form, id: editId }))
  }
  const excluir = async (item) => {
    if (!await confirmar(`Excluir a situação "${item.nome}"? As justificativas já gravadas mantêm o nome. Para só esconder da lista, deixe-a inativa.`)) return
    gravar(() => apiService.deleteSituacaoAtraso(item.id))
  }

  const campoCls = 'text-xs p-2 border border-slate-200 rounded-md bg-white focus:ring-2 focus:ring-blue-500/20'
  const lblCls = 'text-[10px] font-bold text-slate-400 uppercase'

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-xl mx-4 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <ListChecks className="h-4 w-4 text-orange-600" /> Situações de Atraso — Garantias DAF
          </h3>
          <button onClick={onClose} aria-label="Fechar" className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-[11px] text-slate-500 mb-3 leading-relaxed">
          Opções do campo Situação na Justificativa de atraso (aba Com Garantista). Só as ativas aparecem para escolher, na ordem informada.
        </p>
        {erro && <div className="mb-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">{erro}</div>}

        <form onSubmit={salvar} className="flex items-end gap-2 mb-3">
          <div className="flex-1 flex flex-col gap-1">
            <label className={lblCls}>{editId ? 'Editar situação' : 'Nova situação'}</label>
            <input type="text" required value={form.nome} placeholder="Ex.: Aguardando peças"
              onChange={e => setForm(p => ({ ...p, nome: e.target.value }))} className={campoCls} />
          </div>
          <div className="flex flex-col gap-1 w-16">
            <label className={lblCls}>Ordem</label>
            <input type="number" value={form.ordem} onChange={e => setForm(p => ({ ...p, ordem: e.target.value }))} className={campoCls} />
          </div>
          <div className="flex flex-col gap-1">
            <label className={lblCls}>Ativa</label>
            <select value={form.ativo ? 'true' : 'false'} onChange={e => setForm(p => ({ ...p, ativo: e.target.value === 'true' }))} className={campoCls}>
              <option value="true">Sim</option>
              <option value="false">Não</option>
            </select>
          </div>
          <button type="submit" disabled={salvando}
            className="flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-colors disabled:opacity-60">
            {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : !editId && <Plus className="h-3.5 w-3.5" />}
            {editId ? 'Salvar' : 'Adicionar'}
          </button>
          {editId && <button type="button" onClick={limpar} className="px-3 py-2 rounded-md text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors">Cancelar</button>}
        </form>

        <div className="overflow-y-auto border border-slate-200 rounded-md">
          {carregando ? (
            <p className="flex items-center justify-center gap-2 p-8 text-xs text-slate-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando...</p>
          ) : lista.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-400">Nenhuma situação cadastrada.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 font-bold sticky top-0">
                <tr><th className="text-left p-2">Situação</th><th className="p-2 w-16">Ordem</th><th className="p-2 w-16">Ativa</th><th className="p-2 w-20">Ações</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lista.map(item => (
                  <tr key={item.id} className={editId === item.id ? 'bg-blue-50/60' : 'hover:bg-slate-50/70'}>
                    <td className="p-2 font-semibold text-slate-700">{item.nome}</td>
                    <td className="p-2 text-center text-slate-500">{item.ordem}</td>
                    <td className="p-2 text-center">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${item.ativo ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>{item.ativo ? 'Sim' : 'Não'}</span>
                    </td>
                    <td className="p-2 text-center whitespace-nowrap">
                      <button type="button" disabled={salvando} onClick={() => { setEditId(item.id); setForm({ nome: item.nome, ordem: String(item.ordem ?? ''), ativo: item.ativo }) }} title="Editar"
                        className="p-1 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"><Edit2 className="h-3.5 w-3.5" /></button>
                      <button type="button" disabled={salvando} onClick={() => excluir(item)} title="Excluir"
                        className="p-1 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"><Trash2 className="h-3.5 w-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
