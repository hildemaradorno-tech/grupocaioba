import React, { useEffect, useRef, useState } from 'react'
import { FileText, Pencil, Plus, Settings, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { confirmar } from '../../components/AvisoGlobal'
import { Cartao, Janela, PreviaArquivo, Selo, thCls, theadCls } from './FrotaUI'
import {
  GRAVIDADE, docDe, JanelaDocMulta, MultaForm, ProtocoloModal, ST_IDENT, ST_PAG, ST_VALE, ValeModal, concluida, dias, gerarValePdf,
} from './Multas'
import { dataBr, excluirMulta, limparInfoMulta, moeda } from './frotaService'

// Aba Multas (10/12/2026). Cards: prazos de identificação e boleto (vermelho vencido, amarelo até 10 dias),
// vale pendente, documentos aguardando conferência e concluídas.
export const CARTOES_MULTA = [
  ['ident_vencido', 'Identificação vencida', 'bg-red-100 border-red-300 text-red-800 ring-red-500', m => m.status_identificacao === 'vencido'],
  ['ident_a_vencer', 'Identificar em até 10 dias', 'bg-amber-100 border-amber-300 text-amber-800 ring-amber-500', m => m.status_identificacao === 'a_vencer'],
  ['pag_vencido', 'Boleto vencido', 'bg-red-100 border-red-300 text-red-800 ring-red-500', m => m.status_pagamento === 'vencido'],
  ['pag_a_vencer', 'Boleto vence em até 10 dias', 'bg-amber-100 border-amber-300 text-amber-800 ring-amber-500', m => m.status_pagamento === 'a_vencer'],
  ['vale', 'Vale a gerar ou assinar', 'bg-indigo-100 border-indigo-300 text-indigo-800 ring-indigo-500', m => ['pendente', 'aguardando_assinatura'].includes(m.status_vale)],
  ['aguardando', 'Aguardando conferência', 'bg-blue-100 border-blue-300 text-blue-800 ring-blue-500', m => m.tem_aguardando],
  ['concluida', 'Concluídas', 'bg-green-100 border-green-300 text-green-800 ring-green-500', concluida],
]

function BotaoNotificacao({ m, podeIdentificar, podeAnexar, identificar, abrirDoc, excluir }) {
  const doc = docDe(m, 'identificacao')
  if (m.status_identificacao === 'identificada') {
    // igual ao vale (10/12/2026): selo + engrenagem para ver ou substituir o arquivo anexado
    if (!doc) return <Selo info={ST_IDENT.identificada} />
    return (
      <div className="flex items-center gap-1">
        <Selo info={ST_IDENT.identificada} />
        <MenuVale titulo="Opções da notificação" ver={() => abrirDoc('documento', m, 'identificacao')} textoVer="Ver notificação"
          substituir={podeAnexar ? () => abrirDoc('anexar', m, 'identificacao') : undefined} textoSubstituir="Substituir notificação"
          excluir={excluir} textoExcluir="Excluir notificação" />
      </div>
    )
  }
  const info = ST_IDENT[m.status_identificacao]
  if (m.status_identificacao === 'dispensada' || !podeIdentificar) return <Selo info={info} />
  return (
    <button type="button" onClick={identificar} title="Identificar o condutor e anexar a notificação" className="text-left">
      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap hover:shadow ${info?.cor || ''}`}>Identificar</span>
      {doc?.status === 'recusado' && <div className="text-[11px] text-red-600 mt-0.5">Notificação recusada</div>}
    </button>
  )
}

// Engrenagem do vale gerado e ainda sem assinatura anexada: Gerar de novo / Baixar vale (10/12/2026)
function MenuVale({ podeGerar, gerar, visualizar, baixar, ver, substituir, editar, excluir, titulo = 'Opções do vale', textoVer = 'Ver vale assinado', textoSubstituir = 'Substituir vale assinado', textoEditar = 'Editar', textoExcluir = 'Excluir vale' }) {
  const [pos, setPos] = useState(null)
  const btn = useRef(null)
  const menu = useRef(null)
  useEffect(() => {
    if (!pos) return undefined
    const fora = (e) => { if (!menu.current?.contains(e.target) && !btn.current?.contains(e.target)) setPos(null) }
    const fechar = () => setPos(null)
    document.addEventListener('mousedown', fora)
    window.addEventListener('scroll', fechar, true)
    window.addEventListener('resize', fechar)
    return () => { document.removeEventListener('mousedown', fora); window.removeEventListener('scroll', fechar, true); window.removeEventListener('resize', fechar) }
  }, [pos])
  const abrir = () => {
    if (pos) return setPos(null)
    const r = btn.current.getBoundingClientRect()
    setPos({ top: r.bottom + 4, right: window.innerWidth - r.right })
  }
  const item = 'w-full flex items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-100'
  return (
    <>
      <button ref={btn} type="button" onClick={abrir} title={titulo} className="p-0.5 text-slate-400 hover:text-blue-600"><Settings className="h-3.5 w-3.5" /></button>
      {pos && (
        <div ref={menu} style={{ position: 'fixed', top: pos.top, right: pos.right }} className="z-50 min-w-[150px] bg-white border border-slate-200 rounded-md shadow-lg py-1">
          {podeGerar && <button type="button" onClick={() => { setPos(null); gerar() }} className={item}><FileText className="h-3.5 w-3.5" /> Gerar de novo</button>}
          {visualizar && <button type="button" onClick={() => { setPos(null); visualizar() }} className={item}><FileText className="h-3.5 w-3.5" /> Visualizar vale</button>}
          {baixar && <button type="button" onClick={() => { setPos(null); baixar() }} className={item}><FileText className="h-3.5 w-3.5" /> Baixar vale</button>}
          {ver && <button type="button" onClick={() => { setPos(null); ver() }} className={item}><FileText className="h-3.5 w-3.5" /> {textoVer}</button>}
          {substituir && <button type="button" onClick={() => { setPos(null); substituir() }} className={item}><FileText className="h-3.5 w-3.5" /> {textoSubstituir}</button>}
          {editar && <button type="button" onClick={() => { setPos(null); editar() }} className={item}><Pencil className="h-3.5 w-3.5" /> {textoEditar}</button>}
          {excluir && <button type="button" onClick={() => { setPos(null); excluir() }} className={`${item} text-red-600 hover:bg-red-50`}><Trash2 className="h-3.5 w-3.5" /> {textoExcluir}</button>}
        </div>
      )}
    </>
  )
}

// Protocolo da notificação (10/12/2026): depois de identificado, um botão Informar protocolo; informado, mostra número e data
function BotaoProtocolo({ m, podeEditar, abrir, excluir }) {
  const [verMotivo, setVerMotivo] = useState(false)
  if (m.status_identificacao === 'dispensada') return <span className="text-slate-400">—</span>
  if (m.status_identificacao !== 'identificada') return <span className="text-[11px] text-slate-400 whitespace-nowrap">Após identificar</span>
  if (m.protocolo_numero || m.protocolo_recusa) {
    return (
      <div>
        <div className="flex items-center gap-1">
          <Selo info={m.protocolo_recusa ? { label: 'Recusada', cor: 'bg-red-50 text-red-700 border-red-200' } : { label: 'Protocolado', cor: 'bg-green-50 text-green-700 border-green-200' }} />
          {(podeEditar || excluir || m.protocolo_recusa) && <MenuVale titulo="Opções do protocolo" ver={m.protocolo_recusa ? () => setVerMotivo(true) : undefined} textoVer="Ver motivo da recusa" editar={podeEditar ? abrir : undefined} textoEditar="Editar protocolo" excluir={excluir} textoExcluir="Excluir protocolo" />}
        </div>
        {!m.protocolo_recusa && <div className="text-[11px] text-slate-600 mt-0.5 whitespace-nowrap">{m.protocolo_numero} <span className="text-slate-500">· {dataBr(m.protocolo_data)}</span></div>}
        {verMotivo && m.protocolo_recusa && (
          <Janela titulo={`Motivo da recusa — ${m.placa} — auto ${m.auto_infracao}`} largura="w-[480px]" onFechar={() => setVerMotivo(false)}>
            <p className="text-xs text-slate-700 whitespace-pre-wrap break-words">{m.protocolo_recusa}</p>
          </Janela>
        )}
      </div>
    )
  }
  if (!podeEditar) return <Selo info={{ label: 'Sem protocolo', cor: 'bg-amber-50 text-amber-700 border-amber-200' }} />
  return <button type="button" onClick={abrir} title="Informar se a notificação foi aceita (número e data do protocolo) ou recusada" className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap hover:shadow bg-amber-50 text-amber-700 border-amber-200">Informar protocolo</button>
}

const Prazo = ({ data, n, status }) => (data ? (
  <div className="whitespace-nowrap">
    <div>{dataBr(data)}</div>
    {['vencido', 'a_vencer', 'no_prazo'].includes(status) && <div className={`text-[11px] ${status === 'vencido' ? 'text-red-600' : 'text-slate-500'}`}>{dias(n)}</div>}
  </div>
) : <span className="text-slate-400">—</span>)

export default function MultasAba({ multas, veiculos, funcionarios, recarregar, filtroInicial = '' }) {
  const { hasAction } = useAuth()
  const [filtro, setFiltro] = useState(filtroInicial)
  const [form, setForm] = useState(null) // { id, modo } | {} (nova)
  const [doc, setDoc] = useState(null) // { tipo, multaId, doc }
  const [vale, setVale] = useState(null) // id da multa
  const [protocolo, setProtocolo] = useState(null) // id da multa
  const [abertas, setAbertas] = useState(true)
  const naoConcluidas = multas.filter(m => !concluida(m))
  const base = abertas && filtro !== 'concluida' ? naoConcluidas : multas
  const cartao = CARTOES_MULTA.find(c => c[0] === filtro)
  const lista = cartao ? multas.filter(cartao[3]) : base
  const achar = (id) => multas.find(m => m.id === id)

  const excluir = async (m) => {
    if (!(await confirmar(`Excluir a multa ${m.auto_infracao} (${m.placa})? Os documentos não conferidos saem junto.`))) return
    try { await excluirMulta(m.id); await recarregar() } catch (e) { alert(`Erro ao excluir a multa: ${e.message}`) }
  }
  // engrenagem Excluir (10/12/2026): notificação (leva o protocolo junto), protocolo, vale (dados + vale assinado)
  const podeExcluirInfo = hasAction('frota/multas', 'excluir_info')
  const TEXTO_EXCLUIR = {
    notificacao: (m) => `Excluir a notificação com a identificação do condutor da multa ${m.auto_infracao}? A multa volta para Identificar${m.protocolo_numero || m.protocolo_recusa ? ' e o protocolo informado sai junto' : ''}.`,
    protocolo: (m) => `Excluir ${m.protocolo_recusa ? 'a recusa da notificação' : `o protocolo ${m.protocolo_numero}`} da multa ${m.auto_infracao}?`,
    vale: (m) => `Excluir o vale da multa ${m.auto_infracao}? Saem os dados do vale${docDe(m, 'vale') ? ' e o vale assinado anexado' : ''}, e a multa volta para Gerar vale.`,
  }
  const limpar = (m, item) => (podeExcluirInfo ? async () => {
    if (!(await confirmar(TEXTO_EXCLUIR[item](m)))) return
    try { await limparInfoMulta(m.id, item); await recarregar() } catch (e) { alert(`Erro ao excluir: ${e.message}`) }
  } : undefined)
  const [valeAberto, setValeAberto] = useState(null) // { multa, arquivo }
  const visualizarVale = async (m) => { try { setValeAberto({ multa: m, arquivo: await gerarValePdf(m, false) }) } catch (e) { alert(`Erro ao montar o PDF do vale: ${e.message}`) } }
  const baixarVale = async (m) => { try { await gerarValePdf(m) } catch (e) { alert(`Erro ao montar o PDF do vale: ${e.message}`) } }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
        {CARTOES_MULTA.map(([id, label, cor, fn]) => (
          <Cartao key={id} label={label} valor={multas.filter(fn).length} cor={cor} ativo={filtro === id} onClick={() => setFiltro(filtro === id ? '' : id)} />
        ))}
      </div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span>{lista.length} multa(s)</span>
          {!filtro && (
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={abertas} onChange={e => setAbertas(e.target.checked)} className="w-3.5 h-3.5" /> Só as não concluídas</label>
          )}
          {filtro && <button type="button" onClick={() => setFiltro('')} className="font-semibold text-blue-600 hover:underline">Limpar filtro do card</button>}
        </div>
        {hasAction('frota/multas', 'criar') && (
          <button type="button" onClick={() => setForm({})} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-2 rounded-md shadow-sm"><Plus className="h-4 w-4" /> Incluir multa</button>
        )}
      </div>
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left">
          <thead><tr className={theadCls}>
            <th className="w-14" /><th className={thCls}>Placa</th><th className={thCls}>Auto / órgão</th><th className={thCls}>Infração</th><th className={`${thCls} text-right`}>Valor</th>
            <th className={thCls}>Prazo identificar</th><th className={thCls}>Responsável</th><th className={thCls}>Condutor</th>
            <th className={`${thCls} border-l border-slate-200`}>Notificação</th><th className={`${thCls} border-l border-slate-200`}>Protocolo</th><th className={`${thCls} border-l border-slate-200`}>Vale</th><th className={`${thCls} border-l border-slate-200`}>Boleto</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100 text-xs text-slate-700 align-top">
            {!lista.length && <tr><td colSpan={12} className="p-6 text-center text-slate-400">Nenhuma multa encontrada.</td></tr>}
            {lista.map(m => {
              const abrirDoc = (tipo, multa, d) => setDoc({ tipo, multaId: multa.id, doc: d })
              return (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="pl-3 pt-3 whitespace-nowrap">
                    {hasAction('frota/multas', 'editar') && <button type="button" title="Editar multa" onClick={() => setForm({ id: m.id })} className="p-1 text-slate-400 hover:text-blue-600"><Pencil className="h-3.5 w-3.5" /></button>}
                    {hasAction('frota/multas', 'excluir') && <button type="button" title="Excluir multa" onClick={() => excluir(m)} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>}
                  </td>
                  <td className="p-3 font-bold text-slate-900 whitespace-nowrap">{m.placa}<div className="text-[11px] font-normal text-slate-500">{m.modelo}</div></td>
                  <td className="p-3 whitespace-nowrap">{m.auto_infracao}<div className="text-[11px] text-slate-500">{m.orgao || '—'}</div></td>
                  <td className="p-3 min-w-[220px]">
                    {m.codigo_infracao && <div className="font-semibold text-slate-800 whitespace-nowrap">{m.codigo_infracao}</div>}
                    {m.data_infracao && <div className="whitespace-nowrap">{dataBr(m.data_infracao)}{m.hora_infracao && ` ${String(m.hora_infracao).slice(0, 5)}`}</div>}
                    <div className="text-[11px] text-slate-500">{[m.descricao, m.gravidade && GRAVIDADE[m.gravidade], m.pontos != null && `${m.pontos} pts`].filter(Boolean).join(' · ') || '—'}</div>
                  </td>
                  <td className="p-3 text-right whitespace-nowrap">{moeda(m.valor)}</td>
                  <td className="p-3">{m.status_identificacao === 'dispensada' ? <span className="text-slate-400">—</span> : <Prazo data={m.prazo_identificacao} n={m.dias_identificacao} status={m.status_identificacao} />}</td>
                  <td className="p-3 whitespace-nowrap">{m.responsavel === 'empresa' ? 'Empresa' : m.condutor_externo ? (m.condutor_tipo === 'pj' ? 'PJ' : 'Terceiro') : 'Funcionário'}</td>
                  <td className="p-3">{m.responsavel === 'empresa' ? <span className="text-slate-400">—</span> : m.funcionario_nome || <span className="text-amber-700">Não identificado</span>}</td>
                  <td className="p-3 border-l border-slate-100 space-y-1">
                    {/* um botão só (10/12/2026): antes de identificar abre a janela Identificar; depois mostra "Identificado" e abre a notificação */}
                    <BotaoNotificacao m={m} podeIdentificar={hasAction('frota/multas', 'editar') && hasAction('frota/multas', 'anexar')} podeAnexar={hasAction('frota/multas', 'anexar')} identificar={() => setForm({ id: m.id, modo: 'identificar' })} abrirDoc={abrirDoc} excluir={limpar(m, 'notificacao')} />
                  </td>
                  <td className="p-3 border-l border-slate-100">
                    <BotaoProtocolo m={m} podeEditar={hasAction('frota/multas', 'editar')} abrir={() => setProtocolo(m.id)} excluir={limpar(m, 'protocolo')} />
                  </td>
                  <td className="p-3 border-l border-slate-100 space-y-1">
                    {/* um botão só (10/12/2026): sem vale, o selo é o botão Gerar vale; gerado e sem assinatura anexada,
                        o selo Aguardando assinatura abre o anexar e a engrenagem traz Gerar de novo / Baixar vale */}
                    {(() => {
                      const dv = docDe(m, 'vale')
                      const anexado = ['aguardando', 'aprovado'].includes(dv?.status)
                      const pill = 'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap hover:shadow disabled:opacity-50 disabled:hover:shadow-none'
                      if (m.status_vale === 'pendente' && hasAction('frota/multas', 'gerar_vale')) {
                        const semCondutor = !m.funcionario_id && !m.funcionario_nome
                        return <button type="button" disabled={semCondutor} title={semCondutor ? 'Informe o condutor na multa' : 'Gerar o vale do funcionário'} onClick={() => setVale(m.id)} className={`${pill} ${ST_VALE.pendente?.cor || ''}`}>Gerar vale</button>
                      }
                      if (m.status_vale === 'aguardando_assinatura' && !anexado) {
                        return (
                          <>
                            <div className="flex items-center gap-1">
                              {hasAction('frota/multas', 'anexar')
                                ? <button type="button" onClick={() => abrirDoc('anexar', m, 'vale')} title="Anexar o vale assinado" className={`${pill} ${ST_VALE.aguardando_assinatura?.cor || ''}`}>{ST_VALE.aguardando_assinatura?.label}</button>
                                : <Selo info={ST_VALE.aguardando_assinatura} />}
                              <MenuVale podeGerar={hasAction('frota/multas', 'gerar_vale')} gerar={() => setVale(m.id)} visualizar={() => visualizarVale(m)} baixar={() => baixarVale(m)} excluir={limpar(m, 'vale')} />
                            </div>
                            {dv?.status === 'recusado' && <button type="button" onClick={() => abrirDoc('documento', m, 'vale')} className="text-[11px] text-red-600 hover:underline">Vale recusado</button>}
                          </>
                        )
                      }
                      // vale assinado anexado (10/12/2026): sem conferência — só o selo e a engrenagem (ver / substituir o arquivo)
                      if (m.responsavel === 'funcionario' && anexado) {
                        return (
                          <div className="flex items-center gap-1">
                            <Selo info={ST_VALE.assinado} />
                            <MenuVale ver={() => abrirDoc('documento', m, 'vale')}
                              substituir={hasAction('frota/multas', 'anexar') ? () => abrirDoc('anexar', m, 'vale') : undefined} excluir={limpar(m, 'vale')} />
                          </div>
                        )
                      }
                      return <Selo info={ST_VALE[m.status_vale]} />
                    })()}
                  </td>
                  <td className="p-3 border-l border-slate-100 space-y-1">
                    {/* comprovante anexado = pago (10/12/2026), igual à notificação e ao vale: selo + engrenagem */}
                    {(() => {
                      const dp = docDe(m, 'pagamento')
                      if (['aguardando', 'aprovado'].includes(dp?.status)) {
                        return (
                          <div className="flex items-center gap-1">
                            <Selo info={ST_PAG.pago} />
                            <MenuVale titulo="Opções do pagamento" ver={() => abrirDoc('documento', m, 'pagamento')} textoVer="Ver comprovante"
                              substituir={hasAction('frota/multas', 'anexar') ? () => abrirDoc('anexar', m, 'pagamento') : undefined} textoSubstituir="Substituir comprovante" />
                          </div>
                        )
                      }
                      // sem comprovante, igual ao vale (10/12/2026): o próprio selo é o botão de anexar; vencimento só se houver
                      const info = ST_PAG[m.status_pagamento]
                      const pillPag = 'inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap hover:shadow'
                      return (
                        <>
                          {hasAction('frota/multas', 'anexar')
                            ? <button type="button" onClick={() => abrirDoc('anexar', m, 'pagamento')} title="Anexar o comprovante de pagamento" className={`${pillPag} ${info?.cor || ''}`}>{info?.label}</button>
                            : <Selo info={info} />}
                          {m.vencimento_boleto && <Prazo data={m.vencimento_boleto} n={m.dias_pagamento} status={m.status_pagamento} />}
                          {dp?.status === 'recusado' && <button type="button" onClick={() => abrirDoc('documento', m, 'pagamento')} className="block text-[11px] text-red-600 hover:underline">Comprovante recusado</button>}
                        </>
                      )
                    })()}
                    {m.valor_boleto != null && <div className="text-[11px] text-slate-500">{moeda(m.valor_boleto)}</div>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {form && <MultaForm modo={form.modo} multa={form.id ? achar(form.id) : null} veiculos={veiculos} funcionarios={funcionarios} onFechar={() => setForm(null)} recarregar={recarregar} />}
      {doc && achar(doc.multaId) && <JanelaDocMulta janela={{ ...doc, multa: achar(doc.multaId) }} onFechar={() => setDoc(null)} recarregar={recarregar} />}
      {protocolo && achar(protocolo) && <ProtocoloModal multa={achar(protocolo)} onFechar={() => setProtocolo(null)} recarregar={recarregar} />}
      {valeAberto && (
        <Janela titulo={`Vale — ${valeAberto.multa.funcionario_nome} — auto ${valeAberto.multa.auto_infracao}`} largura="w-[860px]" onFechar={() => setValeAberto(null)}
          acoes={<button type="button" onClick={() => baixarVale(valeAberto.multa)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm">Baixar vale</button>}>
          <PreviaArquivo arquivo={valeAberto.arquivo} />
        </Janela>
      )}
      {vale && achar(vale) && <ValeModal multa={achar(vale)} funcionarios={funcionarios} onFechar={() => setVale(null)} recarregar={recarregar} />}
    </div>
  )
}
