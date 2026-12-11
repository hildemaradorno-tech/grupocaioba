import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Factory, X, Loader2, Save } from 'lucide-react'
import { apiService } from '../../services/api'
import { ITENS_REGRAS_FABRICA, REGRAS_FABRICA_PADRAO, regrasFabricaDe, EVENTO_REGRAS_FABRICA } from './regrasFabrica'

// Engrenagem da Garantias DAF → Regras da Fábrica (11/12/2026). Limites da DAF do Guia de Bolso do Concessionário
// 2026, um valor só para cada regra (sem mês/ano). Grava nas colunas fab_* de gar_configuracoes e avisa as telas
// abertas (EVENTO_REGRAS_FABRICA). Mesma permissão das Regras e Metas.
export default function RegrasFabricaModal({ usuario, onClose }) {
  const [valores, setValores] = useState(REGRAS_FABRICA_PADRAO)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState(null)
  const [alterado, setAlterado] = useState(false)

  useEffect(() => {
    apiService.getConfiguracoesGarantias()
      .then(cfg => setValores(regrasFabricaDe(cfg)))
      .catch(e => setErro(e.message || String(e)))
      .finally(() => setCarregando(false))
  }, [])

  const mudar = (campo, v) => { setValores(p => ({ ...p, [campo]: v })); setAlterado(true) }

  const salvar = async () => {
    const campos = {}
    for (const it of ITENS_REGRAS_FABRICA) {
      const n = Number(valores[it.campo])
      if (!Number.isFinite(n) || n <= 0) { setErro(`Informe um valor maior que zero em "${it.titulo}".`); return }
      campos[it.campo] = it.tipo === 'dias' ? Math.round(n) : n
    }
    setSalvando(true); setErro(null)
    try {
      await apiService.updateConfiguracoesGarantias(campos, usuario)
      window.dispatchEvent(new Event(EVENTO_REGRAS_FABRICA))
      onClose()
    } catch (e) { setErro(e.message || String(e)) }
    finally { setSalvando(false) }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-2xl mx-4 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <Factory className="h-4 w-4 text-red-600" /> Regras da Fábrica — DAF
          </h3>
          <button onClick={onClose} aria-label="Fechar" className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-[11px] text-slate-500 mb-3 leading-relaxed">
          Limites da DAF (Guia de Bolso do Concessionário 2026). Valem para todos os meses. As metas internas, mais curtas,
          continuam em Regras e Metas. Passar da meta interna é atraso; passar do limite da fábrica é risco de perder o valor.
        </p>
        {erro && <div className="mb-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">{erro}</div>}

        <div className="overflow-y-auto border border-slate-200 rounded-md">
          {carregando ? (
            <p className="flex items-center justify-center gap-2 p-8 text-xs text-slate-400"><Loader2 className="h-4 w-4 animate-spin" /> Carregando...</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 font-bold sticky top-0">
                <tr><th className="text-left p-2">Regra</th><th className="p-2 w-36">Limite</th><th className="text-left p-2">Onde o portal confere</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ITENS_REGRAS_FABRICA.map(it => (
                  <tr key={it.campo} className="align-top">
                    <td className="p-2">
                      <p className="font-semibold text-slate-700">{it.titulo}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">{it.regra}</p>
                    </td>
                    <td className="p-2">
                      <div className="flex items-center gap-1.5">
                        {it.tipo === 'valor' && <span className="text-[10px] font-bold text-slate-400">R$</span>}
                        <input type="number" min="1" step={it.tipo === 'valor' ? '100' : '1'} value={valores[it.campo]}
                          onChange={e => mudar(it.campo, e.target.value)}
                          className="w-24 text-xs p-1.5 border border-slate-200 rounded-md text-right font-semibold focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 outline-none" />
                        {it.tipo === 'dias' && <span className="text-[10px] text-slate-500">dias</span>}
                      </div>
                    </td>
                    <td className="p-2">
                      <span className={`inline-flex px-1.5 py-0.5 rounded text-[9px] font-bold mb-1 ${it.controle === 'auto' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                        {it.controle === 'auto' ? 'Conferido' : 'Referência'}
                      </span>
                      <p className="text-[10px] text-slate-500 leading-snug">{it.onde}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 mt-4">
          {alterado && <span className="mr-auto text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">Alterado — clique em Salvar</span>}
          <button type="button" onClick={onClose} className="px-3 py-2 rounded-md text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors">Cancelar</button>
          <button type="button" onClick={salvar} disabled={salvando || carregando}
            className="flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-colors disabled:opacity-60">
            {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Salvar
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
