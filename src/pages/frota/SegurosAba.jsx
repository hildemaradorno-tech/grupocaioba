import React, { useState } from 'react'
import { Eye, FileText, Pencil, Plus, RefreshCw, Trash2, Upload } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { confirmar } from '../../components/AvisoGlobal'
import MenuEngrenagem from '../../components/MenuEngrenagem'
import { Cartao, Selo, thCls, theadCls } from './FrotaUI'
import { ApoliceAnexarModal, ApoliceVerModal, SeguroForm, situacaoSeguro, textoDiasSeguro, textoPagamento } from './Seguros'
import { PAGAMENTO_SEGURO, STATUS_SEGURO, dataBr, excluirApolice, excluirSeguro } from './frotaService'

// Aba Seguros (15/12/2026), no lugar da planilha "SEGUROS ATIVOS GRUPO CAIOBA": uma apólice por linha.
// Cards dos veículos em uso pela apólice mais recente; "Sem seguro" lista os veículos para incluir.
export const CARTOES_SEGURO = [
  ['vencido', 'Seguro vencido', 'bg-red-100 border-red-300 text-red-800 ring-red-500'],
  ['a_vencer', 'Vence em 30 dias', 'bg-amber-100 border-amber-300 text-amber-800 ring-amber-500'],
  ['vigente', 'Vigentes', 'bg-green-100 border-green-300 text-green-800 ring-green-500'],
  ['sem_seguro', 'Em uso sem seguro', 'bg-slate-100 border-slate-300 text-slate-700 ring-slate-500'],
]

export default function SegurosAba({ veiculos, recarregar, filtroInicial = '' }) {
  const { hasAction } = useAuth()
  const [filtro, setFiltro] = useState(filtroInicial)
  const [historico, setHistorico] = useState(false) // mostrar renovados, cancelados, não renovados e veículos fora da frota
  const [form, setForm] = useState(null) // { seguro } | { renovar } | { veiculo_id } | {}
  const [apolice, setApolice] = useState(null) // { modo: 'ver' | 'anexar', id }

  const emUso = veiculos.filter(v => v.situacao === 'em_uso')
  const todos = veiculos.flatMap(v => v.seguros.map(s => ({ ...s, veiculo: v })))
  const achar = (id) => todos.find(s => s.id === id)
  const semSeguro = filtro === 'sem_seguro'
  const lista = filtro
    ? todos.filter(s => s.veiculo.situacao === 'em_uso' && s.id === s.veiculo.seg?.id && situacaoSeguro(s.veiculo) === filtro)
    : todos.filter(s => historico || (s.veiculo.situacao === 'em_uso' && ['vigente', 'a_vencer', 'vencido'].includes(s.status)))
  lista.sort((a, b) => a.veiculo.empresa.localeCompare(b.veiculo.empresa) || a.veiculo.placa.localeCompare(b.veiculo.placa) || b.vigencia_inicio.localeCompare(a.vigencia_inicio))
  const veiculosSemSeguro = emUso.filter(v => situacaoSeguro(v) === 'sem_seguro').sort((a, b) => a.placa.localeCompare(b.placa))

  const podeCriar = hasAction('frota/seguros', 'criar')
  const podeEditar = hasAction('frota/seguros', 'editar')
  const podeExcluir = hasAction('frota/seguros', 'excluir')
  const podeAnexar = hasAction('frota/seguros', 'anexar')
  const podeExcluirApolice = hasAction('frota/seguros', 'excluir_apolice')
  const excluir = async (s) => {
    if (!(await confirmar(`Excluir o seguro ${s.seguradora} de ${s.placa} (vigência ${dataBr(s.vigencia_inicio)} a ${dataBr(s.vigencia_fim)})${s.apolice_path ? ' e a apólice anexada' : ''}?`))) return
    try { await excluirSeguro(s.id); await recarregar() } catch (e) { alert(`Erro ao excluir o seguro: ${e.message}`) }
  }
  const tirarApolice = async (s) => {
    if (!(await confirmar(`Excluir a apólice anexada ao seguro de ${s.placa}? O seguro continua cadastrado.`))) return
    try { await excluirApolice(s.id); await recarregar() } catch (e) { alert(`Erro ao excluir a apólice: ${e.message}`) }
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {CARTOES_SEGURO.map(([id, label, cor]) => (
          <Cartao key={id} label={label} valor={emUso.filter(v => situacaoSeguro(v) === id).length} cor={cor} ativo={filtro === id} onClick={() => setFiltro(filtro === id ? '' : id)} />
        ))}
      </div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          {!filtro && <label className="flex items-center gap-1.5"><input type="checkbox" checked={historico} onChange={e => setHistorico(e.target.checked)} className="w-3.5 h-3.5" /> Mostrar renovados, cancelados e veículos fora da frota</label>}
          {filtro && <button type="button" onClick={() => setFiltro('')} className="font-semibold text-blue-600 hover:underline">Limpar filtro do card</button>}
        </div>
        {podeCriar && (
          <button type="button" onClick={() => setForm({})} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-2 rounded-md shadow-sm"><Plus className="h-4 w-4" /> Incluir seguro</button>
        )}
      </div>

      {semSeguro ? (
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-left">
            <thead><tr className={theadCls}><th className={thCls}>Placa</th><th className={thCls}>Modelo</th><th className={thCls}>Loja</th><th className={thCls}>Condutor</th><th className={thCls}>Último seguro</th><th className="w-32" /></tr></thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {!veiculosSemSeguro.length && <tr><td colSpan={6} className="p-6 text-center text-slate-400">Todos os veículos em uso têm seguro.</td></tr>}
              {veiculosSemSeguro.map(v => (
                <tr key={v.id} className="hover:bg-slate-50/70">
                  <td className="p-3 font-bold text-slate-900 whitespace-nowrap">{v.placa}</td>
                  <td className="p-3">{v.modelo}</td>
                  <td className="p-3">{v.empresa}</td>
                  <td className="p-3">{v.condutor?.funcionario_nome || <span className="text-slate-400">Sem condutor</span>}</td>
                  <td className="p-3">{v.seg ? <><Selo info={STATUS_SEGURO[v.seg.status]} /> <span className="text-slate-500">{v.seg.seguradora} · {dataBr(v.seg.situacao_data || v.seg.vigencia_fim)}</span></> : <span className="text-slate-400">Nenhum</span>}</td>
                  <td className="p-3 text-right">{podeCriar && <button type="button" onClick={() => setForm({ veiculo_id: v.id })} className="font-semibold text-blue-600 hover:underline">Incluir seguro</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-left">
            <thead><tr className={theadCls}>
              <th className="w-12" /><th className={thCls}>Placa</th><th className={thCls}>Loja do veículo</th><th className={thCls}>Segurado</th><th className={thCls}>Seguradora</th><th className={thCls}>Vigência</th>
              <th className={thCls}>Pagamento</th><th className={thCls}>Status do pagamento</th><th className={thCls}>Situação</th><th className={`${thCls} border-l border-slate-200`}>Apólice</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700 align-top">
              {!lista.length && <tr><td colSpan={10} className="p-6 text-center text-slate-400">Nenhum seguro encontrado.</td></tr>}
              {lista.map(s => {
                const dias = textoDiasSeguro(s)
                const renovavel = podeCriar && s.veiculo.situacao === 'em_uso' && ['a_vencer', 'vencido'].includes(s.status)
                return (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="pl-3 pt-2.5">
                      {/* ações da linha na engrenagem (15/12/2026) */}
                      {(podeEditar || podeExcluir || renovavel) && (
                        <MenuEngrenagem compacto itens={[
                          renovavel && { icon: RefreshCw, cor: 'text-green-600', titulo: 'Renovar', descricao: 'Inclui a apólice nova a partir do fim desta', onClick: () => setForm({ renovar: s }) },
                          podeEditar && { icon: Pencil, cor: 'text-blue-600', titulo: 'Editar', descricao: 'Dados, cancelar ou não renovado', onClick: () => setForm({ seguro: s }) },
                          podeExcluir && { icon: Trash2, cor: 'text-red-600', titulo: 'Excluir', descricao: 'Remove o seguro e a apólice anexada', onClick: () => excluir(s) },
                        ].filter(Boolean)} />
                      )}
                    </td>
                    <td className="p-3 font-bold text-slate-900 whitespace-nowrap">{s.placa}<div className="text-[11px] font-normal text-slate-500">{s.modelo}</div></td>
                    <td className="p-3">{s.veiculo.empresa}</td>
                    <td className="p-3 max-w-[260px]">{s.segurado || <span className="text-slate-400">—</span>}</td>
                    <td className="p-3 whitespace-nowrap"><span className="font-semibold">{s.seguradora}</span>{s.numero_apolice && <div className="text-[11px] text-slate-500">Apólice {s.numero_apolice}</div>}</td>
                    <td className="p-3 whitespace-nowrap">
                      {dataBr(s.vigencia_inicio)} a {dataBr(s.vigencia_fim)}
                      {dias && <div className={`text-[11px] ${s.status === 'vencido' ? 'text-red-600' : 'text-slate-500'}`}>{dias}</div>}
                    </td>
                    <td className="p-3 max-w-[220px]">
                      <div className="whitespace-nowrap">{textoPagamento(s)}</div>
                      {s.observacao && <div className="text-[11px] text-slate-500 break-words">{s.observacao}</div>}
                    </td>
                    <td className="p-3"><Selo info={PAGAMENTO_SEGURO[s.pagamento_status]} /></td>
                    <td className="p-3 space-y-1">
                      <Selo info={STATUS_SEGURO[s.status]} />
                      {s.situacao_data && <div className="text-[11px] text-slate-500">em {dataBr(s.situacao_data)}</div>}
                      {s.veiculo.situacao !== 'em_uso' && <div className="text-[11px] text-slate-500">Veículo fora da frota</div>}
                    </td>
                    <td className="p-3 border-l border-slate-100">
                      {s.apolice_path ? (
                        <div className="flex items-center gap-1">
                          <Selo info={{ label: 'Anexada', cor: 'bg-green-50 text-green-700 border-green-200' }} />
                          <MenuEngrenagem compacto itens={[
                            { icon: Eye, cor: 'text-slate-600', titulo: 'Ver apólice', descricao: 'Abre o arquivo na tela', onClick: () => setApolice({ modo: 'ver', id: s.id }) },
                            podeAnexar && { icon: Upload, cor: 'text-blue-600', titulo: 'Substituir apólice', descricao: 'Troca o arquivo anexado', onClick: () => setApolice({ modo: 'anexar', id: s.id }) },
                            podeExcluirApolice && { icon: Trash2, cor: 'text-red-600', titulo: 'Excluir apólice', descricao: 'Tira o arquivo; o seguro fica', onClick: () => tirarApolice(s) },
                          ].filter(Boolean)} />
                        </div>
                      ) : podeAnexar ? (
                        <button type="button" onClick={() => setApolice({ modo: 'anexar', id: s.id })} title="Anexar a apólice"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap hover:shadow bg-amber-50 text-amber-700 border-amber-200"><FileText className="h-3 w-3" /> Anexar</button>
                      ) : <span className="text-slate-400">Sem apólice</span>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {form && (
        <SeguroForm seguro={form.seguro} renovar={form.renovar} veiculos={veiculos} todosSeguros={todos} veiculoInicial={form.veiculo_id} onFechar={() => setForm(null)} recarregar={recarregar} />
      )}
      {apolice?.modo === 'ver' && achar(apolice.id) && <ApoliceVerModal seguro={achar(apolice.id)} onFechar={() => setApolice(null)} />}
      {apolice?.modo === 'anexar' && achar(apolice.id) && <ApoliceAnexarModal seguro={achar(apolice.id)} onFechar={() => setApolice(null)} recarregar={recarregar} />}
    </div>
  )
}
