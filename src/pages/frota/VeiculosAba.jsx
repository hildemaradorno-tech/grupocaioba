import React, { useState } from 'react'
import { Plus } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { Selo, thCls, theadCls } from './FrotaUI'
import { EngrenagemVeiculo, simNaoTexto } from './VeiculoModais'
import { SITUACAO, dataBr, numero } from './frotaService'

export default function VeiculosAba({ veiculos, abrir }) {
  const { hasAction } = useAuth()
  const [situacao, setSituacao] = useState('em_uso')
  const lista = veiculos.filter(v => !situacao || v.situacao === situacao)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <select value={situacao} onChange={e => setSituacao(e.target.value)} aria-label="Filtrar por situação" className="text-xs p-2 border border-slate-200 rounded-md bg-white text-slate-700">
            <option value="">Todas as situações</option>
            {Object.entries(SITUACAO).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
          <span>{lista.length} veículo(s) · {lista.filter(v => v.situacao === 'em_uso' && !v.condutor).length} em uso sem condutor</span>
        </div>
        {hasAction('frota/veiculos', 'criar') && (
          <button type="button" onClick={() => abrir('form')} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-2 rounded-md shadow-sm"><Plus className="h-4 w-4" /> Incluir veículo</button>
        )}
      </div>
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left">
          <thead><tr className={theadCls}>
            <th className="w-10" /><th className={thCls}>Placa</th><th className={thCls}>Modelo</th><th className={thCls}>Ano</th><th className={thCls}>Loja</th><th className={thCls}>Condutor</th>
            <th className={`${thCls} text-right`}>Último KM</th><th className={thCls}>Rastreador</th><th className={thCls}>Situação</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
            {!lista.length && <tr><td colSpan={9} className="p-6 text-center text-slate-400">Nenhum veículo encontrado.</td></tr>}
            {lista.map(v => (
              <tr key={v.id} className="hover:bg-slate-50/70">
                <td className="pl-3"><EngrenagemVeiculo veiculo={v} abrir={abrir} /></td>
                <td className="p-3 font-bold text-slate-900 whitespace-nowrap">{v.placa}{v.tipo === 'cedido' && <span className="ml-2 text-[10px] font-semibold text-indigo-600">Cedido</span>}</td>
                <td className="p-3">{v.modelo}</td>
                <td className="p-3 whitespace-nowrap">{[v.ano_fabricacao, v.ano_modelo].filter(Boolean).join('/') || '—'}</td>
                <td className="p-3">{v.empresa}</td>
                <td className="p-3" title={v.observacao || undefined}>{v.condutor ? v.condutor.funcionario_nome : <span className={v.situacao === 'em_uso' ? 'text-amber-700' : 'text-slate-400'}>Sem condutor</span>}</td>
                <td className="p-3 text-right whitespace-nowrap" title={v.leituras[0] ? `Leitura de ${dataBr(v.leituras[0].data)}` : undefined}>{numero(v.leituras[0]?.km)}</td>
                <td className="p-3">{simNaoTexto(v.rastreador)}</td>
                <td className="p-3"><Selo info={SITUACAO[v.situacao]} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
