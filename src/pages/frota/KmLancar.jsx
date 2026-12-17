import React, { useState } from 'react'
import { History, Save } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { confirmar } from '../../components/AvisoGlobal'
import { Janela, thCls, theadCls } from './FrotaUI'
import { TabelaKm } from './TabelaKm'
import { EngrenagemVeiculo } from './VeiculoModais'
import { dataBr, excluirKm, hojeIso, lancarKm, numero } from './frotaService'

// Modo Lançar da aba KM (formato de 08/12/2026): vários veículos de uma vez, todos na mesma data. Só grava as linhas preenchidas.
export default function KmLancar({ veiculos, abrir, recarregar, seletor }) {
  const { hasAction } = useAuth()
  const podeLancar = hasAction('frota/km', 'lancar')
  const podeExcluir = hasAction('frota/km', 'excluir')
  const [data, setData] = useState(hojeIso())
  const [valores, setValores] = useState({}) // veiculo_id → texto digitado
  const [salvando, setSalvando] = useState(false)
  const [historicoId, setHistoricoId] = useState(null)
  const lista = veiculos.filter(v => v.situacao === 'em_uso')
  const historico = veiculos.find(v => v.id === historicoId)

  // leituras: da mais nova para a mais antiga
  const anteriorDe = (v) => v.leituras.find(l => l.data < data)
  const proximaDe = (v) => v.leituras.filter(l => l.data > data).pop()
  const preenchidos = lista.filter(v => valores[v.id])
  const foraDaBusca = Object.values(valores).filter(Boolean).length - preenchidos.length

  const salvar = async () => {
    if (!data || data > hojeIso()) return alert('Atenção: informe uma data de leitura que não seja futura.')
    const estranhos = []
    const trocas = []
    for (const v of preenchidos) {
      const km = Number(valores[v.id])
      const ant = anteriorDe(v)
      const prox = proximaDe(v)
      const mesma = v.leituras.find(l => l.data === data)
      if (ant && km < ant.km) estranhos.push(`${v.placa}: ${numero(km)} é menor que ${numero(ant.km)} de ${dataBr(ant.data)}`)
      if (prox && km > prox.km) estranhos.push(`${v.placa}: ${numero(km)} é maior que ${numero(prox.km)} de ${dataBr(prox.data)}`)
      if (mesma && mesma.km !== km) trocas.push(`${v.placa}: ${numero(mesma.km)} será trocado por ${numero(km)}`)
    }
    if (estranhos.length && !(await confirmar(`Confira as leituras abaixo:\n${estranhos.join('\n')}\n\nGravar mesmo assim?`))) return
    if (trocas.length && !(await confirmar(`Já existe leitura em ${dataBr(data)}:\n${trocas.join('\n')}\n\nSubstituir?`))) return
    setSalvando(true)
    try {
      await lancarKm(preenchidos.map(v => ({ veiculo_id: v.id, data, km: Number(valores[v.id]) })))
      const gravados = new Set(preenchidos.map(v => v.id))
      setValores(p => Object.fromEntries(Object.entries(p).filter(([id]) => !gravados.has(id))))
      await recarregar()
    } catch (e) { alert(`Erro ao gravar o KM: ${e.message}`) } finally { setSalvando(false) }
  }
  const remover = async (l) => {
    if (!(await confirmar(`Excluir a leitura de ${dataBr(l.data)} (${numero(l.km)} km)?`))) return
    try { await excluirKm(l.id); await recarregar() } catch (e) { alert(`Erro ao excluir: ${e.message}`) }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
        {seletor}
        {podeLancar && (<>
          <label className="flex items-center gap-2 font-semibold">Data da leitura
            <input type="date" max={hojeIso()} value={data} onChange={e => setData(e.target.value)} className="p-2 border border-slate-200 rounded-md" />
          </label>
          <button type="button" onClick={salvar} disabled={!preenchidos.length || salvando}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-3 py-2 rounded-md shadow-sm disabled:opacity-50">
            <Save className="h-4 w-4" /> {salvando ? 'Gravando...' : `Gravar ${preenchidos.length} leitura(s)`}
          </button>
          {foraDaBusca > 0 && <span className="text-amber-700">{foraDaBusca} leitura(s) digitada(s) fora do filtro atual não serão gravadas agora.</span>}
        </>)}
      </div>
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left">
          <thead><tr className={theadCls}>
            <th className="w-10" /><th className={thCls}>Placa</th><th className={thCls}>Modelo</th><th className={thCls}>Loja</th><th className={thCls}>Condutor</th><th className={thCls}>Última leitura</th>
            <th className={`${thCls} text-right`}>KM</th><th className={`${thCls} text-right`}>KM rodado</th>{podeLancar && <th className={thCls}>Nova leitura</th>}<th className={`${thCls} text-center`}>Histórico</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
            {!lista.length && <tr><td colSpan={10} className="p-6 text-center text-slate-400">Nenhum veículo em uso encontrado.</td></tr>}
            {lista.map(v => {
              const [ult, pen] = v.leituras
              const ant = anteriorDe(v)
              const menor = valores[v.id] && ant && Number(valores[v.id]) < ant.km
              return (
                <tr key={v.id} className="hover:bg-slate-50/70">
                  <td className="pl-3"><EngrenagemVeiculo veiculo={v} abrir={abrir} /></td>
                  <td className="p-3 font-bold text-slate-900">{v.placa}</td>
                  <td className="p-3">{v.modelo}</td>
                  <td className="p-3">{v.empresa}</td>
                  <td className="p-3">{v.condutor?.funcionario_nome || '—'}</td>
                  <td className="p-3">{dataBr(ult?.data)}</td>
                  <td className="p-3 text-right font-semibold">{numero(ult?.km)}</td>
                  <td className="p-3 text-right" title={pen ? `Desde ${dataBr(pen.data)}` : undefined}>{numero(pen ? ult.km - pen.km : null)}</td>
                  {podeLancar && (
                    <td className="p-2">
                      <input inputMode="numeric" aria-label={`Nova leitura de ${v.placa}`} value={valores[v.id] ? numero(valores[v.id]) : ''}
                        onChange={e => setValores(p => ({ ...p, [v.id]: e.target.value.replace(/\D/g, '').slice(0, 7) }))}
                        className={`w-28 p-1.5 text-right border rounded-md focus:outline-none focus:border-blue-500 ${menor ? 'border-red-400 bg-red-50' : 'border-slate-200'}`} />
                      {menor && <div className="text-[10px] text-red-600 mt-0.5">Menor que a anterior</div>}
                    </td>
                  )}
                  <td className="p-3 text-center"><button type="button" title="Ver histórico" onClick={() => setHistoricoId(v.id)} className="p-1.5 text-slate-500 hover:text-blue-600"><History className="h-3.5 w-3.5" /></button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {historico && (
        <Janela titulo={`Histórico de KM — ${historico.placa}`} largura="w-[480px]" onFechar={() => setHistoricoId(null)}>
          <TabelaKm leituras={historico.leituras} onExcluir={podeExcluir ? remover : undefined} />
        </Janela>
      )}
    </div>
  )
}
