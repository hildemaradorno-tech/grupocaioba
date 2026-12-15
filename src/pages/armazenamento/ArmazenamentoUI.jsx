import React from 'react'
import { X } from 'lucide-react'

// Visual do mockup "Controle de Pátio Digital DAF" (Gemini), pedido do usuário em 15/12/2026: cores DAF/Caiobá,
// cartões arredondados, cabeçalho azul-marinho com faixa vermelha, tabela com cabeçalho escuro.
export const DAF = { blue: '#004080', dark: '#081c2f', navy: '#0B2545', red: '#D01026', caioba: '#F0AB00' }
export const btnDaf = 'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-[#004080] hover:bg-[#081c2f] shadow-md transition disabled:opacity-50'
export const btnClaro = 'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition disabled:opacity-50'
export const btnVerde = 'inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 shadow-md transition disabled:opacity-50'
export const inputDaf = 'w-full p-2.5 text-xs bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#004080]'
export const comboDaf = 'w-full flex items-center justify-between gap-2 p-2.5 border border-slate-300 rounded-xl bg-white text-xs font-medium'

// Selo arredondado (rounded-full) no estilo do mockup
export const Badge = ({ info, icone: Icone, className = '' }) => (
  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold whitespace-nowrap ${info?.cor || ''} ${className}`}>
    {Icone && <Icone className="h-3 w-3" />}{info?.label}
  </span>
)

// Janela no visual do mockup (rounded-3xl, fundo escuro desfocado). Mesmo uso da Janela da Frota:
// onSalvar ausente = só consulta; acoes = botões extras no rodapé.
export function JanelaDaf({ titulo, subtitulo, largura = 'max-w-xl', onFechar, onSalvar, salvando, textoSalvar = 'Salvar', acoes, fecharNoFim = false, children }) {
  return (
    <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <form onSubmit={e => { e.preventDefault(); if (!salvando) onSalvar?.() }}
        className={`bg-white rounded-3xl w-full ${largura} max-h-[92vh] shadow-2xl overflow-hidden flex flex-col`}>
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-black text-slate-900">{titulo}</h3>
            {subtitulo && <p className="text-xs text-slate-500">{subtitulo}</p>}
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="p-2 -m-1 text-slate-400 hover:text-slate-600 rounded-xl hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="px-6 py-5 overflow-y-auto">{children}</div>
        <div className="flex flex-wrap justify-end gap-2 px-6 py-4 border-t border-slate-100">
          {!fecharNoFim && <button type="button" onClick={onFechar} className={btnClaro}>{onSalvar ? 'Cancelar' : 'Fechar'}</button>}
          {acoes}
          {/* fecharNoFim (ficha): Fechar por último e em destaque */}
          {fecharNoFim && <button type="button" onClick={onFechar} className="flex items-center gap-1.5 px-4 py-2 bg-[#081c2f] hover:bg-slate-700 text-white text-xs font-bold rounded-xl shadow-sm transition"><X className="h-3.5 w-3.5" /> {onSalvar ? 'Cancelar' : 'Fechar'}</button>}
          {onSalvar && <button type="submit" disabled={salvando} className={btnVerde}>{salvando ? 'Salvando...' : textoSalvar}</button>}
        </div>
      </form>
    </div>
  )
}

export const CampoDaf = ({ label, children, className = '' }) => (
  <label className={`flex flex-col gap-1 ${className}`}>
    <span className="text-xs font-semibold text-slate-600">{label}</span>
    {children}
  </label>
)
