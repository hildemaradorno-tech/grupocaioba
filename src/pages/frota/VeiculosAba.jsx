import React, { useState } from 'react'
import { AlertCircle, CheckCircle2, Clock, MinusCircle, Plus } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { Selo, thCls, theadCls } from './FrotaUI'
import { EngrenagemVeiculo } from './VeiculoModais'
import { rotuloPagamento } from './Ipva'
import { situacaoSeguro } from './Seguros'
import { SITUACAO, STATUS_IPVA, STATUS_LIC, STATUS_SEGURO, dataBr, numero } from './frotaService'

// Aba Veículos (10/12/2026): cadastro + um ícone de situação do licenciamento e do IPVA
// (verde em dia, amarelo a vencer em 30 dias, vermelho atrasado). O detalhe fica nas abas Licenciamento e IPVA.
const ICONE = {
  vencido: [AlertCircle, 'text-red-600'],
  a_vencer: [Clock, 'text-amber-500'],
  sem_prazo: [MinusCircle, 'text-slate-400'],
}
const OK = [CheckCircle2, 'text-green-600']

function IconeSituacao({ linha, rotulos, detalhe, onClick, pode }) {
  if (!linha) return <span className="text-slate-300">—</span>
  const [Icone, cor] = ICONE[linha.status] || OK
  const texto = `${rotulos[linha.status]?.label || linha.status} — ${detalhe}`
  return (
    <button type="button" onClick={pode ? onClick : undefined} title={texto} aria-label={texto}
      className={`inline-flex p-0.5 rounded ${pode ? 'hover:bg-slate-100' : 'cursor-default'}`}>
      <Icone className={`h-5 w-5 ${cor}`} />
    </button>
  )
}

export default function VeiculosAba({ veiculos, abrir, irPara }) {
  const { hasAction, hasPermission } = useAuth()
  const verLic = hasPermission('frota/licenciamento')
  const verIpva = hasPermission('frota/ipva')
  const verSeguros = hasPermission('frota/seguros')
  const [situacao, setSituacao] = useState('em_uso')
  const lista = veiculos.filter(v => !situacao || v.situacao === situacao)
  const colunas = 8 + (verLic ? 1 : 0) + (verIpva ? 1 : 0) + (verSeguros ? 1 : 0)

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
        <div className="flex items-center gap-4">
          {(verLic || verIpva || verSeguros) && (
            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <span className="flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5 text-green-600" /> Em dia</span>
              <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-amber-500" /> Vence em 30 dias</span>
              <span className="flex items-center gap-1"><AlertCircle className="h-3.5 w-3.5 text-red-600" /> Atrasado</span>
            </div>
          )}
          {hasAction('frota/veiculos', 'criar') && (
            <button type="button" onClick={() => abrir('form')} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-2 rounded-md shadow-sm"><Plus className="h-4 w-4" /> Incluir veículo</button>
          )}
        </div>
      </div>
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left">
          <thead><tr className={theadCls}>
            <th className="w-10" /><th className={thCls}>Placa</th><th className={thCls}>Modelo</th><th className={thCls}>Ano</th><th className={thCls}>Loja</th><th className={thCls}>Condutor</th>
            <th className={`${thCls} text-right`}>Último KM</th><th className={thCls}>Situação</th>
            {verLic && <th className={`${thCls} text-center`}>Licenciamento</th>}
            {verIpva && <th className={`${thCls} text-center`}>IPVA</th>}
            {verSeguros && <th className={`${thCls} text-center`}>Seguro</th>}
          </tr></thead>
          <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
            {!lista.length && <tr><td colSpan={colunas} className="p-6 text-center text-slate-400">Nenhum veículo encontrado.</td></tr>}
            {lista.map(v => (
              <tr key={v.id} className="hover:bg-slate-50/70">
                <td className="pl-3"><EngrenagemVeiculo veiculo={v} abrir={abrir} /></td>
                <td className="p-3 font-bold text-slate-900 whitespace-nowrap">{v.placa}{v.tipo === 'cedido' && <span className="ml-2 text-[10px] font-semibold text-indigo-600">Cedido</span>}</td>
                <td className="p-3">{v.modelo}</td>
                <td className="p-3 whitespace-nowrap">{[v.ano_fabricacao, v.ano_modelo].filter(Boolean).join('/') || '—'}</td>
                <td className="p-3">{v.empresa}</td>
                <td className="p-3" title={v.observacao || undefined}>{v.condutor ? v.condutor.funcionario_nome : <span className={v.situacao === 'em_uso' ? 'text-amber-700' : 'text-slate-400'}>Sem condutor</span>}</td>
                <td className="p-3 text-right whitespace-nowrap" title={v.leituras[0] ? `Leitura de ${dataBr(v.leituras[0].data)}` : undefined}>{numero(v.leituras[0]?.km)}</td>
                <td className="p-3"><Selo info={SITUACAO[v.situacao]} /></td>
                {verLic && (
                  <td className="p-2 text-center">
                    <IconeSituacao linha={v.lic} rotulos={STATUS_LIC} pode onClick={() => irPara('licenciamento', v.placa)}
                      detalhe={v.lic && `licenciamento ${v.lic.exercicio}, prazo ${dataBr(v.lic.prazo)}. Clique para abrir na aba Licenciamento`} />
                  </td>
                )}
                {verIpva && (
                  <td className="p-2 text-center">
                    <IconeSituacao linha={v.ipvaLinha} rotulos={STATUS_IPVA} pode onClick={() => irPara('ipva', v.placa)}
                      detalhe={v.ipvaLinha && `IPVA ${v.ipvaLinha.exercicio} (${rotuloPagamento(v.ipvaLinha).toLowerCase()}), vencimento ${dataBr(v.ipvaLinha.prazo)}. Clique para abrir na aba IPVA`} />
                  </td>
                )}
                {verSeguros && (
                  <td className="p-2 text-center">
                    {/* sem seguro (ou cancelado / não renovado) = vermelho; vencido também */}
                    <IconeSituacao linha={v.situacao === 'em_uso' ? { status: { sem_seguro: 'vencido', vigente: 'ok' }[situacaoSeguro(v)] || situacaoSeguro(v) } : null}
                      rotulos={{ ...STATUS_SEGURO, ok: STATUS_SEGURO.vigente, vencido: { label: v.seg && situacaoSeguro(v) === 'vencido' ? 'Seguro vencido' : 'Sem seguro' } }} pode onClick={() => irPara('seguros', v.placa)}
                      detalhe={v.seg ? `${v.seg.seguradora}, vigência até ${dataBr(v.seg.vigencia_fim)}. Clique para abrir na aba Seguros` : 'nenhum seguro cadastrado. Clique para abrir na aba Seguros'} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
