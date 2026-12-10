import React, { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { Cartao, Selo, thCls, theadCls } from './FrotaUI'
import { EngrenagemVeiculo } from './VeiculoModais'
import { AnexarModal, CARTOES, CelulaCrlv, DocumentoModal, naSituacao, textoDias } from './Licenciamento'
import { STATUS_LIC, dataBr } from './frotaService'

// Aba Licenciamento (de volta como aba própria em 10/12/2026): um veículo em uso por linha, no exercício que o
// representa (o vencido mais antigo; sem vencido, o do ano atual). Exercícios vencidos a mais aparecem como aviso.
export default function LicenciamentoAba({ veiculos, abrir, recarregar, filtroInicial = '' }) {
  const { user, hasAction, isAdminEfetivo } = useAuth()
  const podeAnexar = hasAction('frota/licenciamento', 'anexar')
  const podeConferir = hasAction('frota/licenciamento', 'conferir')
  const [filtro, setFiltro] = useState(filtroInicial)
  const [crlv, setCrlv] = useState(null) // { tipo: 'anexar' | 'documento', linha }

  const emUso = veiculos.filter(v => v.situacao === 'em_uso' && v.lic)
  const lista = emUso.filter(v => !filtro || naSituacao(v, filtro))
  const cartoes = CARTOES.filter(([s]) => s !== 'sem_prazo' || emUso.some(v => naSituacao(v, s)))

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        {cartoes.map(([s, label, cor]) => (
          <Cartao key={s} label={label} valor={emUso.filter(v => naSituacao(v, s)).length} cor={cor} ativo={filtro === s} onClick={() => setFiltro(filtro === s ? '' : s)} />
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
            <th className={thCls}>UF</th><th className={thCls}>Exercício</th><th className={thCls}>Prazo</th><th className={thCls}>Situação</th><th className={thCls}>CRLV-e</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
            {!lista.length && <tr><td colSpan={10} className="p-6 text-center text-slate-400">Nenhum veículo encontrado.</td></tr>}
            {lista.map(v => {
              const l = v.lic
              const outros = v.licenciamentos.filter(x => x.status === 'vencido' && x !== l).length
              return (
                <tr key={v.id} className="hover:bg-slate-50/70">
                  <td className="pl-3"><EngrenagemVeiculo veiculo={v} abrir={abrir} /></td>
                  <td className="p-3 font-bold text-slate-900 whitespace-nowrap">{v.placa}</td>
                  <td className="p-3">{v.modelo}</td>
                  <td className="p-3">{v.empresa}</td>
                  <td className="p-3">{v.condutor?.funcionario_nome || <span className="text-slate-400">Sem condutor</span>}</td>
                  <td className="p-3">{l.uf_placa}</td>
                  <td className="p-3">{l.exercicio}</td>
                  <td className="p-3 whitespace-nowrap">
                    <div>{dataBr(l.prazo)}</div>
                    {textoDias(l) && <div className={`text-[11px] ${l.status === 'vencido' ? 'text-red-600' : 'text-slate-500'}`}>{textoDias(l)}</div>}
                  </td>
                  <td className="p-3">
                    <Selo info={STATUS_LIC[l.status]} />
                    {outros > 0 && <div className="text-[11px] text-red-600 mt-0.5">+{outros} exercício(s) vencido(s)</div>}
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <CelulaCrlv linha={l} podeAnexar={podeAnexar} podeConferir={podeConferir}
                      onAbrir={() => setCrlv({ tipo: 'documento', linha: l })} onAnexar={() => setCrlv({ tipo: 'anexar', linha: l })} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {crlv?.tipo === 'anexar' && <AnexarModal linha={crlv.linha} onFechar={() => setCrlv(null)} recarregar={recarregar} />}
      {crlv?.tipo === 'documento' && <DocumentoModal linha={crlv.linha} podeConferir={podeConferir} emailLogado={user?.email} isAdmin={isAdminEfetivo} onFechar={() => setCrlv(null)} recarregar={recarregar} />}
    </div>
  )
}
