import React, { useState } from 'react'
import { Cartao, Selo, thCls, theadCls } from './FrotaUI'
import { EngrenagemVeiculo } from './VeiculoModais'
import { textoDias } from './Licenciamento'
import { CARTOES_IPVA, CelulaComprovante, IpvaDetalheModal, JanelaComprovante, naSituacaoIpva, rotuloPagamento } from './Ipva'
import { STATUS_IPVA, dataBr, moeda } from './frotaService'

// Aba IPVA (10/12/2026): um veículo em uso por linha, no pagamento que o representa (cota única ou parcela;
// ver ipvaPrincipal). "Detalhes" mostra todos os exercícios e parcelas e tem o "Parcelar / mudar prazo".
export default function IpvaAba({ veiculos, abrir, recarregar, filtroInicial = '' }) {
  const [filtro, setFiltro] = useState(filtroInicial)
  const [comprovante, setComprovante] = useState(null)
  const [detalhe, setDetalhe] = useState(null) // id do veículo (busca de novo na lista, que muda ao recarregar)

  const emUso = veiculos.filter(v => v.situacao === 'em_uso' && v.ipvaLinha)
  const lista = emUso.filter(v => !filtro || naSituacaoIpva(v, filtro))
  const cartoes = CARTOES_IPVA.filter(([s]) => s !== 'sem_prazo' || emUso.some(v => naSituacaoIpva(v, s)))
  const veiculoDetalhe = detalhe && veiculos.find(v => v.id === detalhe)

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
        {cartoes.map(([s, label, cor]) => (
          <Cartao key={s} label={label} valor={emUso.filter(v => naSituacaoIpva(v, s)).length} cor={cor} ativo={filtro === s} onClick={() => setFiltro(filtro === s ? '' : s)} />
        ))}
      </div>
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <span>{lista.length} veículo(s) em uso</span>
        {filtro && <button type="button" onClick={() => setFiltro('')} className="font-semibold text-blue-600 hover:underline">Limpar filtro do card</button>}
      </div>
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left">
          <thead><tr className={theadCls}>
            <th className="w-10" /><th className={thCls}>Placa</th><th className={thCls}>Modelo</th><th className={thCls}>Loja</th><th className={thCls}>Condutor</th>
            <th className={thCls}>Exercício</th><th className={thCls}>Pagamento</th><th className={thCls}>Vencimento</th><th className={`${thCls} text-right`}>Valor</th>
            <th className={thCls}>Situação</th><th className={thCls}>Comprovante</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
            {!lista.length && <tr><td colSpan={11} className="p-6 text-center text-slate-400">Nenhum veículo encontrado.</td></tr>}
            {lista.map(v => {
              const p = v.ipvaLinha
              const outros = v.ipva.filter(x => x.status === 'vencido' && x !== p).length
              return (
                <tr key={v.id} className="hover:bg-slate-50/70">
                  <td className="pl-3"><EngrenagemVeiculo veiculo={v} abrir={abrir} /></td>
                  <td className="p-3 font-bold text-slate-900 whitespace-nowrap">{v.placa}</td>
                  <td className="p-3">{v.modelo}</td>
                  <td className="p-3">{v.empresa}</td>
                  <td className="p-3">{v.condutor?.funcionario_nome || <span className="text-slate-400">Sem condutor</span>}</td>
                  <td className="p-3">{p.exercicio}</td>
                  <td className="p-3 whitespace-nowrap">{rotuloPagamento(p)}</td>
                  <td className="p-3 whitespace-nowrap">
                    <div>{dataBr(p.prazo)}</div>
                    {textoDias(p) && <div className={`text-[11px] ${p.status === 'vencido' ? 'text-red-600' : 'text-slate-500'}`}>{textoDias(p)}</div>}
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">{moeda(p.valor)}</td>
                  <td className="p-3">
                    <Selo info={STATUS_IPVA[p.status]} />
                    <button type="button" onClick={() => setDetalhe(v.id)} className="block text-[11px] font-semibold text-blue-600 hover:underline mt-0.5">
                      Detalhes / parcelar{outros > 0 && <span className="text-red-600"> · +{outros} vencido(s)</span>}
                    </button>
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <CelulaComprovante linha={p} onAbrir={() => setComprovante({ tipo: 'documento', linha: p })} onAnexar={() => setComprovante({ tipo: 'anexar', linha: p })} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <JanelaComprovante janela={comprovante} onFechar={() => setComprovante(null)} recarregar={recarregar} />
      {veiculoDetalhe && <IpvaDetalheModal veiculo={veiculoDetalhe} onFechar={() => setDetalhe(null)} recarregar={recarregar} />}
    </div>
  )
}
