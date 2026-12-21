import React, { useState } from 'react'
import { AlertCircle, CheckCircle2, Clock, MinusCircle, Plus } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { Selo, thCls, theadCls } from './FrotaUI'
import { EngrenagemVeiculo } from './VeiculoModais'
import { rotuloPagamento } from './Ipva'
import { situacaoSeguro } from './Seguros'
import { SITUACAO, rotuloTipoExterno, STATUS_IPVA, STATUS_LIC, STATUS_SEGURO, dataBr, numero } from './frotaService'

// Aba Veículos (10/12/2026): cadastro + um ícone de situação do licenciamento e do IPVA
// (verde em dia, amarelo a vencer em 30 dias, vermelho atrasado). O detalhe fica nas abas Licenciamento e IPVA.
const ICONE = {
  vencido: [AlertCircle, 'text-red-600'],
  a_vencer: [Clock, 'text-amber-500'],
  sem_prazo: [MinusCircle, 'text-slate-400'],
}
const OK = [CheckCircle2, 'text-green-600']

// KM (15/12/2026): a leitura é mensal. Em dia até 35 dias da última leitura, amarelo de 36 a 60, vermelho acima de 60 ou sem leitura.
const ROTULO_KM = { ok: { label: 'KM em dia' }, a_vencer: { label: 'Leitura de KM perto de atrasar' }, vencido: { label: 'Leitura de KM atrasada' } }
function situacaoKm(v) {
  if (v.situacao !== 'em_uso') return null
  const ult = v.leituras[0]
  if (!ult) return { status: 'vencido' }
  const dias = Math.floor((Date.now() - new Date(`${ult.data}T12:00:00`).getTime()) / 86400000)
  return { status: dias > 60 ? 'vencido' : dias > 35 ? 'a_vencer' : 'ok', dias }
}
// Multas (15/12/2026): verde se o veículo não tem multa em aberto; vermelho enquanto alguma multa não estiver quitada (boleto pago)
const ROTULO_MULTA = { ok: { label: 'Sem multa em aberto' }, vencido: { label: 'Multa não quitada' } }
function situacaoMultas(lista) {
  const abertas = lista.filter(m => m.status_pagamento !== 'pago').length
  return { status: abertas ? 'vencido' : 'ok', abertas, total: lista.length }
}
// Seguro: sem seguro (ou cancelado / não renovado) = vermelho; vencido também
const statusSeguro = (v) => (v.situacao === 'em_uso' ? { sem_seguro: 'vencido', vigente: 'ok' }[situacaoSeguro(v)] || situacaoSeguro(v) : null)

// Seletor de pendência (15/12/2026): mostra só os veículos com a coluna escolhida atrasada ou a vencer
const PENDENCIAS = [
  ['km', 'KM', 'verKm'], ['lic', 'Licenciamento', 'verLic'], ['ipva', 'IPVA', 'verIpva'], ['seg', 'Seguro', 'verSeguros'], ['multa', 'Multas', 'verMultas'],
]
const TEXTO_PEND = {
  km: { vencido: 'KM atrasado', a_vencer: 'KM perto de atrasar' },
  lic: { vencido: 'Licenciamento atrasado', a_vencer: 'Licenciamento vence em 30 dias' },
  ipva: { vencido: 'IPVA atrasado', a_vencer: 'IPVA vence em 30 dias' },
  seg: { vencido: 'Seguro vencido ou sem seguro', a_vencer: 'Seguro vence em 30 dias' },
  multa: { vencido: 'Multa não quitada' },
}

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

export default function VeiculosAba({ veiculos, multas = [], abrir, irPara }) {
  const { hasAction, hasPermission } = useAuth()
  const verLic = hasPermission('frota/licenciamento')
  const verIpva = hasPermission('frota/ipva')
  const verSeguros = hasPermission('frota/seguros')
  const verKm = hasPermission('frota/km')
  const verMultas = hasPermission('frota/multas')
  const multasPorVeiculo = React.useMemo(() => {
    const mapa = new Map()
    for (const m of multas) mapa.set(m.veiculo_id, [...(mapa.get(m.veiculo_id) || []), m])
    return mapa
  }, [multas])
  const [situacao, setSituacao] = useState('em_uso')
  const [pendencia, setPendencia] = useState('')
  const pode = { verKm, verLic, verIpva, verSeguros, verMultas }
  const statusDe = (v, col) => ({
    km: () => situacaoKm(v)?.status,
    lic: () => v.lic?.status,
    ipva: () => v.ipvaLinha?.status,
    seg: () => statusSeguro(v),
    multa: () => situacaoMultas(multasPorVeiculo.get(v.id) || []).status,
  }[col]())
  const colsPend = PENDENCIAS.filter(([, , p]) => pode[p]).map(([c]) => c)
  const comPendencia = (v) => {
    if (!pendencia) return true
    const [col, st] = pendencia.split('|')
    if (col === 'qualquer') return colsPend.some(c => statusDe(v, c) === st)
    return statusDe(v, col) === st
  }
  const lista = veiculos.filter(v => (!situacao || v.situacao === situacao) && comPendencia(v))
  const colunas = 8 + (verKm ? 1 : 0) + (verMultas ? 1 : 0) + (verLic ? 1 : 0) + (verIpva ? 1 : 0) + (verSeguros ? 1 : 0)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <select value={situacao} onChange={e => setSituacao(e.target.value)} aria-label="Filtrar por situação" className="text-xs p-2 border border-slate-200 rounded-md bg-white text-slate-700">
            <option value="">Todas as situações</option>
            {Object.entries(SITUACAO).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
          </select>
          {colsPend.length > 0 && (
            <select value={pendencia} onChange={e => setPendencia(e.target.value)} aria-label="Filtrar por pendência"
              className={`text-xs p-2 border rounded-md bg-white ${pendencia ? 'border-blue-400 text-blue-700 font-semibold' : 'border-slate-200 text-slate-700'}`}>
              <option value="">Todas as pendências</option>
              <optgroup label="Qualquer coluna">
                <option value="qualquer|vencido">Com algo atrasado</option>
                <option value="qualquer|a_vencer">Com algo a vencer</option>
              </optgroup>
              {PENDENCIAS.filter(([c]) => colsPend.includes(c)).map(([c, nome]) => (
                <optgroup key={c} label={nome}>
                  {Object.entries(TEXTO_PEND[c]).map(([st, t]) => <option key={st} value={`${c}|${st}`}>{t}</option>)}
                </optgroup>
              ))}
            </select>
          )}
        </div>
        <div className="flex items-center gap-4">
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
            {verKm && <th className={`${thCls} text-center`}>KM</th>}
            {verLic && <th className={`${thCls} text-center`}>Licenciamento</th>}
            {verIpva && <th className={`${thCls} text-center`}>IPVA</th>}
            {verSeguros && <th className={`${thCls} text-center`}>Seguro</th>}
            {verMultas && <th className={`${thCls} text-center`}>Multas</th>}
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
                <td className="p-3" title={v.observacao || undefined}>{v.condutor ? <>{v.condutor.funcionario_nome}{v.condutor.externo && <span className="ml-1 text-[10px] font-semibold text-indigo-600" title={v.condutor.observacao || undefined}>{rotuloTipoExterno(v.condutor.tipo_externo)}</span>}</> : <span className={v.situacao === 'em_uso' ? 'text-amber-700' : 'text-slate-400'}>Sem condutor</span>}</td>
                <td className="p-3 text-right whitespace-nowrap" title={v.leituras[0] ? `Leitura de ${dataBr(v.leituras[0].data)}` : undefined}>{numero(v.leituras[0]?.km)}</td>
                <td className="p-3"><Selo info={SITUACAO[v.situacao]} /></td>
                {verKm && (
                  <td className="p-2 text-center">
                    {(() => {
                      const k = situacaoKm(v)
                      return <IconeSituacao linha={k} rotulos={ROTULO_KM} pode onClick={() => irPara('km', v.placa)}
                        detalhe={k && (v.leituras[0] ? `última leitura em ${dataBr(v.leituras[0].data)} (${k.dias} dia(s)). Clique para abrir na aba KM` : 'nenhuma leitura de KM. Clique para abrir na aba KM')} />
                    })()}
                  </td>
                )}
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
                    <IconeSituacao linha={statusSeguro(v) ? { status: statusSeguro(v) } : null}
                      rotulos={{ ...STATUS_SEGURO, ok: STATUS_SEGURO.vigente, vencido: { label: v.seg && situacaoSeguro(v) === 'vencido' ? 'Seguro vencido' : 'Sem seguro' } }} pode onClick={() => irPara('seguros', v.placa)}
                      detalhe={v.seg ? `${v.seg.seguradora}, vigência até ${dataBr(v.seg.vigencia_fim)}. Clique para abrir na aba Seguros` : 'nenhum seguro cadastrado. Clique para abrir na aba Seguros'} />
                  </td>
                )}
                {verMultas && (
                  <td className="p-2 text-center">
                    {(() => {
                      const s = situacaoMultas(multasPorVeiculo.get(v.id) || [])
                      return <IconeSituacao linha={s} rotulos={ROTULO_MULTA} pode onClick={() => irPara('multas', v.placa)}
                        detalhe={!s.total ? 'nenhuma multa no veículo. Clique para abrir na aba Multas' : `${s.total} multa(s) no veículo${s.abertas ? `, ${s.abertas} ainda não quitada(s)` : ', todas quitadas'}. Clique para abrir na aba Multas`} />
                    })()}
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
