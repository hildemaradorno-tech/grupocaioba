import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, X, Loader2, Save } from 'lucide-react'
import { apiService } from '../../services/api'

// Justificativa de atraso (Com Garantista, 17/12/2026) — mesmo modelo da Auditoria de O.S. em Aberto:
// Situação (lista da engrenagem → Situações de Atraso) + Descrição (o que está acontecendo e as providências) +
// Data de Previsão, os três obrigatórios. Cada gravação fica no histórico (gar_justificativas), com usuário e data.
// garantia: a linha da tabela; motivos: textos dos atrasos da garantia; podeJustificar: ação justificar_atraso.
const fmtData = (s) => (s ? new Date(String(s).slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR') : '—')
const fmtDataHora = (s) => (s ? new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')

export default function JustificativaAtrasoModal({ garantia, motivos = [], usuario, podeJustificar, onClose, onSalvo }) {
  const [situacoes, setSituacoes] = useState([])
  const [historico, setHistorico] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [form, setForm] = useState({ situacao_id: '', descricao: '', data_previsao: '' })
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState(null)

  useEffect(() => {
    Promise.all([apiService.getSituacoesAtraso(), apiService.getJustificativasGarantia(garantia.id)])
      .then(([s, h]) => { setSituacoes(s.filter(x => x.ativo)); setHistorico(h) })
      .catch(e => setErro(e.message || String(e)))
      .finally(() => setCarregando(false))
  }, [garantia.id])

  const valido = form.situacao_id && form.descricao.trim() && form.data_previsao
  const salvar = async () => {
    if (!valido) { setErro('Preencha a Situação, a Descrição e a Data de Previsão.'); return }
    const sit = situacoes.find(s => s.id === form.situacao_id)
    setSalvando(true); setErro(null)
    try {
      const nova = await apiService.createJustificativa({
        garantia_id: garantia.id,
        situacao_id: form.situacao_id,
        situacao_nome: sit?.nome || '',
        descricao: form.descricao.trim(),
        data_previsao: form.data_previsao,
        motivo: motivos.join(' · ') || null,
      }, usuario)
      onSalvo?.(nova)
      onClose()
    } catch (e) { setErro(e.message || String(e)) }
    finally { setSalvando(false) }
  }

  const campoCls = 'w-full text-xs p-2 border border-slate-200 rounded-md bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 outline-none'
  const lblCls = 'text-[10px] font-bold text-slate-400 uppercase'

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-2xl mx-4 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <AlertTriangle className="h-4 w-4 text-orange-600" /> Justificativa de atraso — O.S. {garantia.numero_os}
          </h3>
          <button onClick={onClose} aria-label="Fechar" className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-[11px] text-slate-500 mb-2">{garantia.empresa_nome} · {garantia.tipo_garantia_descricao || garantia.tipo_os_sigla}</p>
        {motivos.length > 0 && (
          <div className="mb-3 text-[11px] text-orange-800 bg-orange-50 border border-orange-200 rounded p-2">
            <strong>Fora do prazo:</strong> {motivos.join(' · ')}
          </div>
        )}
        {erro && <div className="mb-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">{erro}</div>}

        <div className="overflow-y-auto space-y-4">
          {podeJustificar && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1">
                <label className={lblCls}>Situação *</label>
                <select value={form.situacao_id} onChange={e => setForm(p => ({ ...p, situacao_id: e.target.value }))} className={campoCls} disabled={carregando}>
                  <option value="">Selecione...</option>
                  {situacoes.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className={lblCls}>Data de Previsão *</label>
                <input type="date" value={form.data_previsao} onChange={e => setForm(p => ({ ...p, data_previsao: e.target.value }))} className={campoCls} />
              </div>
              <div className="md:col-span-3 flex flex-col gap-1">
                <label className={lblCls}>Descrição da Situação * — o que está acontecendo e quais providências estão sendo tomadas</label>
                <textarea rows={3} value={form.descricao} onChange={e => setForm(p => ({ ...p, descricao: e.target.value }))} className={campoCls}
                  placeholder="Ex.: peça em falta na DAF, pedido nº ...; previsão de chegada informada pelo fornecedor." />
              </div>
            </div>
          )}

          <div>
            <p className={`${lblCls} mb-1.5`}>Histórico de justificativas</p>
            {carregando ? (
              <p className="flex items-center gap-2 text-xs text-slate-400 py-4"><Loader2 className="h-4 w-4 animate-spin" /> Carregando...</p>
            ) : historico.length === 0 ? (
              <p className="text-xs text-slate-400 py-2">Nenhuma justificativa registrada.</p>
            ) : (
              <ul className="space-y-2">
                {historico.map(h => (
                  <li key={h.id} className="border border-slate-200 rounded-md p-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-1">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px]">{h.situacao_nome}</span>
                      <span className="text-slate-500">Previsão: <strong className="text-slate-700">{fmtData(h.data_previsao)}</strong></span>
                      <span className="ml-auto text-[10px] text-slate-400">{fmtDataHora(h.criado_em)} · {h.criado_por || '—'}</span>
                    </div>
                    <p className="text-slate-700 whitespace-pre-wrap">{h.descricao}</p>
                    {h.motivo && <p className="text-[10px] text-slate-400 mt-1">Atraso na época: {h.motivo}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 mt-4">
          <button type="button" onClick={onClose} className="px-3 py-2 rounded-md text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors">
            {podeJustificar ? 'Cancelar' : 'Fechar'}
          </button>
          {podeJustificar && (
            <button type="button" onClick={salvar} disabled={salvando || !valido}
              className="flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-colors disabled:opacity-60">
              {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Salvar justificativa
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
