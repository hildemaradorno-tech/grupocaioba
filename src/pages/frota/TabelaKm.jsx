import React from 'react'
import { Trash2 } from 'lucide-react'
import { theadCls } from './FrotaUI'
import { dataBr, numero } from './frotaService'

// leituras vêm da mais nova para a mais antiga; KM rodado = diferença para a leitura anterior
export function TabelaKm({ leituras, onExcluir }) {
  return (
    <table className="w-full text-left text-xs">
      <thead><tr className={theadCls}><th className="p-2">Data</th><th className="p-2 text-right">Leitura (KM)</th><th className="p-2 text-right">KM rodado</th>{onExcluir && <th className="w-8" />}</tr></thead>
      <tbody className="divide-y divide-slate-100">
        {!leituras.length && <tr><td colSpan={4} className="p-3 text-slate-400">Nenhuma leitura registrada.</td></tr>}
        {leituras.map((l, i) => {
          const rodado = leituras[i + 1] ? l.km - leituras[i + 1].km : null
          return (
            <tr key={l.id}>
              <td className="p-2">{dataBr(l.data)}</td>
              <td className="p-2 text-right font-semibold">{numero(l.km)}</td>
              <td className={`p-2 text-right ${rodado < 0 ? 'text-red-600 font-semibold' : ''}`}>{numero(rodado)}</td>
              {onExcluir && <td><button type="button" title="Excluir leitura" onClick={() => onExcluir(l)} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button></td>}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
