import React, { useState } from 'react'
import { X, Plus, Trash2, CalendarRange, Loader2 } from 'lucide-react'
import { apiService } from '../../services/api'
import { TIPOS_DOCUMENTO, FORMAS_PAGAMENTO } from './leitorDocumentosCusto'

// Custos de Projetos › ajustar pagamento/parcelas de uma fatura ou NF já importada (18/12/2026).
// Muitas vezes o documento traz um vencimento só, mas o pagamento foi parcelado: aqui se corrige.
const parseValor = (s) => {
  const t = String(s ?? '').trim().replace(/[R$\s]/g, '')
  if (!t) return null
  const n = t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null
}
const valorInput = (v) => (v == null ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const fmtValor = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
// mesma data N meses depois (31/01 + 1 mês → 28/02)
const somaMeses = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number)
  const alvo = new Date(Date.UTC(y, m - 1 + n, 1))
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate()
  alvo.setUTCDate(Math.min(d, ultimo))
  return alvo.toISOString().slice(0, 10)
}

export default function ParcelasDocumentoModal({ doc, onClose, onSalvo }) {
  const [forma, setForma] = useState(doc.forma_pagamento || '')
  const [parcelas, setParcelas] = useState(() => (doc.parcelas || []).map(p => ({ vencimento: p.vencimento || '', valorTxt: valorInput(p.valor) })))
  const [qtd, setQtd] = useState(String(Math.max(2, (doc.parcelas || []).length || 2)))
  const [primeiro, setPrimeiro] = useState(doc.parcelas?.[0]?.vencimento || doc.emissao || '')
  const [salvando, setSalvando] = useState(false)

  const total = Number(doc.valor || 0)
  const soma = parcelas.reduce((s, p) => s + (parseValor(p.valorTxt) || 0), 0)
  const diferenca = Math.round((total - soma) * 100) / 100

  // divide o valor do documento em N parcelas mensais; a última fica com os centavos
  const dividir = () => {
    const n = Math.max(1, Math.min(48, Number(qtd) || 1))
    if (!primeiro) { alert('Informe o vencimento da 1ª parcela.'); return }
    const base = Math.floor((total / n) * 100) / 100
    setParcelas(Array.from({ length: n }, (_, i) => ({
      vencimento: somaMeses(primeiro, i),
      valorTxt: valorInput(i === n - 1 ? Math.round((total - base * (n - 1)) * 100) / 100 : base),
    })))
  }

  const alterar = (i, campos) => setParcelas(ps => ps.map((p, k) => (k === i ? { ...p, ...campos } : p)))

  const salvar = async () => {
    if (parcelas.some(p => !p.vencimento || parseValor(p.valorTxt) == null)) { alert('Preencha vencimento e valor de todas as parcelas.'); return }
    if (Math.abs(diferenca) > 0.05) { alert(`A soma das parcelas (${fmtValor(soma)}) está diferente do valor do documento (${fmtValor(total)}).`); return }
    setSalvando(true)
    try {
      await apiService.updateProjCustoDocumento(doc.id, {
        forma_pagamento: forma || null,
        parcelas: parcelas.map((p, i) => ({ numero: i + 1, vencimento: p.vencimento, valor: parseValor(p.valorTxt) })),
      })
      await onSalvo?.()
      onClose()
    } catch (err) {
      alert('Erro ao salvar as parcelas: ' + (err.message || String(err)))
    } finally {
      setSalvando(false)
    }
  }

  const inputCls = 'text-xs p-1.5 border border-slate-200 rounded-md font-medium text-slate-800 bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500'
  const labelCls = 'text-[10px] font-bold text-slate-400 uppercase tracking-wide'

  return (
    <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-white rounded-lg border border-slate-200 w-[520px] max-w-[95vw] max-h-[92vh] flex flex-col shadow-xl">
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50 rounded-t-lg">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Pagamento e parcelas — {TIPOS_DOCUMENTO[doc.tipo] || 'Documento'} {doc.numero}</h3>
            <p className="text-[11px] text-slate-500">{doc.fornecedor_nome || ''}{doc.fornecedor_nome ? ' · ' : ''}Valor {fmtValor(total)}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          <div className="flex flex-col gap-1 w-56">
            <span className={labelCls}>Forma de pagamento</span>
            <select value={forma} onChange={e => setForma(e.target.value)} className={inputCls}>
              <option value="">—</option>
              {FORMAS_PAGAMENTO.map(f => <option key={f} value={f}>{f}</option>)}
              {forma && !FORMAS_PAGAMENTO.includes(forma) && <option value={forma}>{forma}</option>}
            </select>
          </div>

          {/* atalho: dividir em parcelas mensais iguais */}
          <div className="flex items-end gap-2 p-2.5 rounded-md bg-blue-50/60 border border-blue-100">
            <div className="flex flex-col gap-1">
              <span className={labelCls}>Parcelas</span>
              <input type="number" min="1" max="48" value={qtd} onChange={e => setQtd(e.target.value)} className={`${inputCls} w-16 text-right`} />
            </div>
            <div className="flex flex-col gap-1">
              <span className={labelCls}>1º vencimento</span>
              <input type="date" value={primeiro} onChange={e => setPrimeiro(e.target.value)} className={inputCls} />
            </div>
            <button type="button" onClick={dividir} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50">
              <CalendarRange className="h-3.5 w-3.5" /> Dividir mês a mês
            </button>
          </div>

          <div className="space-y-1.5">
            {parcelas.map((p, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className="text-[11px] font-bold text-slate-400 w-7">{i + 1}ª</span>
                <input type="date" value={p.vencimento} onChange={e => alterar(i, { vencimento: e.target.value })} className={inputCls} />
                <input value={p.valorTxt} onChange={e => alterar(i, { valorTxt: e.target.value })}
                  onBlur={() => { const v = parseValor(p.valorTxt); if (v != null) alterar(i, { valorTxt: valorInput(v) }) }}
                  placeholder="0,00" className={`${inputCls} w-28 text-right`} />
                <button type="button" title="Remover parcela" onClick={() => setParcelas(ps => ps.filter((_, k) => k !== i))} className="text-slate-300 hover:text-red-500"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            <button type="button" onClick={() => setParcelas(ps => [...ps, { vencimento: ps.length && ps.at(-1).vencimento ? somaMeses(ps.at(-1).vencimento, 1) : '', valorTxt: '' }])}
              className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 px-1 py-1"><Plus className="h-3 w-3" /> parcela</button>
          </div>

          <div className="flex justify-end gap-4 text-[11px] border-t border-slate-100 pt-2">
            <span className="text-slate-500">Soma das parcelas: <strong className="text-slate-800">{fmtValor(soma)}</strong></span>
            {Math.abs(diferenca) <= 0.05
              ? <span className="font-bold text-green-700">Confere com o valor</span>
              : <span className="font-bold text-red-600">Diferença: {fmtValor(diferenca)}</span>}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 p-3 bg-slate-50 border-t border-slate-100 rounded-b-lg">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60">Cancelar</button>
          <button type="button" onClick={salvar} disabled={salvando} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 flex items-center gap-1.5">
            {salvando && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Salvar
          </button>
        </div>
      </div>
    </div>
  )
}
