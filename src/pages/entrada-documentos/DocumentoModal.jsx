import React, { useCallback, useEffect, useState } from 'react'
import { Ban, Bot, Check, Download, RotateCcw, SearchCheck, UserCheck } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { confirmar, solicitarTexto } from '../../components/AvisoGlobal'
import { Badge, CampoDaf, JanelaDaf, btnClaro, btnDaf, btnVerde, inputDaf } from '../armazenamento/ArmazenamentoUI'
import { CamposDestino, limparDestino, textoRateio } from './RegrasAba'
import { MENU, SITUACAO_CONF, STATUS, TIPOS, agir, baixarXml, cnpjBr, dataBr, dataHora, dinheiro, lerApoio, lerDocumento } from './entradaService'

const TOTAIS = { vProd: 'Produtos', vDesc: 'Desconto', vFrete: 'Frete', vSeg: 'Seguro', vOutro: 'Outras despesas', vIPI: 'IPI', vST: 'ICMS ST', vICMS: 'ICMS', vPIS: 'PIS', vCOFINS: 'COFINS', vISSQN: 'ISS', vRetIRRF: 'IRRF retido', vRetCP: 'INSS retido', vRetCSLL: 'PIS/COFINS/CSLL retidos', vLiq: 'Valor líquido', vRec: 'A receber' }

export default function DocumentoModal({ id, nomeEmpresa, robos, onFechar, aoMudar }) {
  const { hasAction } = useAuth()
  const [d, setD] = useState(null)
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [liberar, setLiberar] = useState(null) // { motivo, destino }
  const [apoio, setApoio] = useState(null)
  const carregar = useCallback(() => lerDocumento(id).then(x => { setD(x); setErro('') }).catch(e => setErro(e.message)), [id])
  useEffect(() => { carregar() }, [carregar])

  const fazer = async (acao, corpo) => {
    setOcupado(true)
    try { await agir(id, acao, corpo); setLiberar(null); aoMudar(); await carregar() } catch (e) { alert(`Erro: ${e.message}`) } finally { setOcupado(false) }
  }
  const comMotivo = async (pergunta, acao, campo = 'motivo') => { const t = await solicitarTexto(pergunta); if (t?.trim()) fazer(acao, { [campo]: t.trim() }) }
  const abrirLiberar = () => {
    setLiberar({ motivo: '', destino: { ...(d.destino || {}) } })
    if (!apoio) lerApoio().then(setApoio).catch(() => setApoio({}))
  }
  const enviar = async () => {
    if (d.status === 'erro' && !(await confirmar('Você já conferiu no sistema que este documento NÃO foi lançado? Reenviar um documento já lançado pode gerar entrada em dobro.'))) return
    fazer('reenviar')
  }

  if (erro || !d) return <JanelaDaf titulo="Documento" onFechar={onFechar}><p className="text-xs text-slate-500">{erro ? `Erro: ${erro}` : 'Carregando…'}</p></JanelaDaf>
  const x = d.dados || {}
  const pendente = ['recebido', 'divergencia', 'fila'].includes(d.status)
  const pode = (a) => hasAction(MENU, a)
  const liberavel = d.status === 'divergencia' && d.tipo !== 'DESCONHECIDO' && d.empresa_id && d.sistema
  const robo = robos?.[d.sistema]

  if (liberar) return (
    <JanelaDaf titulo="Liberar com divergência" subtitulo={`${TIPOS[d.tipo].label} ${d.numero} · ${d.emitente_nome}`} largura="max-w-2xl" onFechar={() => setLiberar(null)} salvando={ocupado} textoSalvar="Liberar para o robô"
      onSalvar={() => fazer('liberar', { ...liberar, destino: limparDestino(liberar.destino) })}>
      <div className="space-y-4">
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">{d.motivo}</p>
        <CampoDaf label="Motivo da liberação *"><textarea required minLength={5} rows={2} value={liberar.motivo} onChange={e => setLiberar(l => ({ ...l, motivo: e.target.value }))} className={inputDaf} /></CampoDaf>
        <CamposDestino naturezaObrigatoria valor={liberar.destino} apoio={apoio} onChange={destino => setLiberar(l => ({ ...l, destino }))} />
      </div>
    </JanelaDaf>
  )

  return (
    <JanelaDaf titulo={`${TIPOS[d.tipo].label} ${d.numero || ''}${d.serie ? ` / série ${d.serie}` : ''}`} subtitulo={d.emitente_nome || d.chave} largura="max-w-5xl" fecharNoFim onFechar={onFechar}
      acoes={<>
        <button type="button" onClick={() => baixarXml(d).catch(e => alert(`Erro ao baixar: ${e.message}`))} className={btnClaro}><Download className="h-3.5 w-3.5" /> Baixar XML</button>
        {pendente && pode('conferir') && <button type="button" disabled={ocupado} onClick={() => fazer('conferir')} className={btnClaro}><SearchCheck className="h-3.5 w-3.5" /> Conferir de novo</button>}
        {(pendente || d.status === 'erro') && pode('ignorar') && <button type="button" disabled={ocupado} onClick={() => comMotivo('Por que este documento não será lançado?', 'ignorar')} className={btnClaro}><Ban className="h-3.5 w-3.5" /> Ignorar</button>}
        {d.status === 'ignorado' && pode('ignorar') && <button type="button" disabled={ocupado} onClick={() => fazer('restaurar')} className={btnClaro}><RotateCcw className="h-3.5 w-3.5" /> Restaurar</button>}
        {(pendente || d.status === 'erro') && pode('marcar_lancado') && <button type="button" disabled={ocupado} onClick={() => comMotivo('Número do lançamento no sistema:', 'marcar-lancado', 'numero')} className={btnClaro}><Check className="h-3.5 w-3.5" /> Marcar como lançado</button>}
        {liberavel && pode('liberar_divergencia') && <button type="button" disabled={ocupado} onClick={abrirLiberar} className={btnDaf}><UserCheck className="h-3.5 w-3.5" /> Liberar com divergência</button>}
        {['fila', 'erro'].includes(d.status) && pode('reenviar') && (
          <button type="button" disabled={ocupado || d.envio_solicitado || !robo?.pronto || robo?.modo === 'desligado'} title={!robo?.pronto || robo?.modo === 'desligado' ? 'O robô deste sistema ainda não está ligado' : ''} onClick={enviar} className={btnVerde}>
            <Bot className="h-3.5 w-3.5" /> {d.envio_solicitado ? 'Envio pedido' : d.status === 'erro' ? 'Reenviar ao robô' : 'Enviar ao robô'}</button>
        )}
      </>}>
      <div className="space-y-5 text-xs">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Dado t="Situação" v={STATUS[d.status]} /><Dado t="Empresa" v={nomeEmpresa(d.empresa_id)} /><Dado t="Sistema" v={d.sistema || '—'} /><Dado t="Valor total" v={dinheiro(d.valor_total)} />
          <Dado t="Emissão" v={dataBr(d.emissao)} /><Dado t="CNPJ/CPF do fornecedor" v={cnpjBr(d.emitente_cnpj)} /><Dado t="Natureza no XML" v={x.natureza || '—'} /><Dado t="Pedido no XML" v={x.pedidos?.join(', ') || '—'} />
          <div className="col-span-2 md:col-span-4"><Dado t="Chave" v={d.chave} /></div>
          {d.lancamento_numero && <Dado t="Lançamento" v={d.lancamento_numero} />}{d.lancado_em && <Dado t="Lançado em" v={`${dataHora(d.lancado_em)} · ${d.lancado_por || ''}`} />}
        </div>
        {d.motivo && <p className={`rounded-lg p-3 border ${d.status === 'erro' ? 'bg-red-50 border-red-200 text-red-800' : d.status === 'divergencia' ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-slate-50 border-slate-200 text-slate-600'}`}>{d.motivo}</p>}
        {d.liberado_em && <p className="text-slate-600">Liberado com divergência por {d.liberado_por} em {dataHora(d.liberado_em)}: {d.liberado_motivo}</p>}

        {d.conferencias?.length > 0 && (
          <Bloco titulo={`Conferências${d.conferido_em ? ` (${dataHora(d.conferido_em)})` : ''}`}>
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {d.conferencias.map(c => (
                <li key={c.id} className="flex items-start gap-3 p-2.5">
                  <Badge info={SITUACAO_CONF[c.situacao]} className="w-24 justify-center shrink-0" />
                  <div><p className="font-semibold text-slate-800">{c.nome}{!c.obrigatoria && <span className="font-normal text-slate-500"> · informativa</span>}</p><p className="text-slate-600">{c.detalhe}</p></div>
                </li>
              ))}
            </ul>
          </Bloco>
        )}
        {(d.destino?.natureza_operacao || d.destino?.rateio?.length > 0) && (
          <Bloco titulo={`${d.status === 'divergencia' ? 'O que a regra diz até aqui' : 'O que vai ao robô'}${d.regra ? ` (regra: ${d.regra.nome})` : ''}`}>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Dado t="Natureza de operação" v={d.destino.natureza_operacao || '—'} /><Dado t="Departamento" v={d.destino.departamento || '—'} /><Dado t="Conta" v={d.destino.conta || '—'} /><Dado t="Classificação" v={d.destino.classificacao || '—'} />
              <div className="col-span-2 md:col-span-4"><Dado t="Centros de resultado (rateio)" v={textoRateio(d.destino.rateio) || '—'} /></div>
            </div>
          </Bloco>
        )}
        {x.itens?.length > 0 && (
          <Bloco titulo={`Itens (${x.itens.length})`}>
            <div className="overflow-auto max-h-72 border border-slate-200 rounded-lg">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 text-slate-600 sticky top-0"><tr>{['Código', 'Descrição', 'NCM', 'CFOP', 'CST', 'Qtd.', 'Unitário', 'Total'].map((t, i) => <th key={t} className={`px-2 py-1.5 font-semibold ${i > 4 ? 'text-right' : 'text-left'}`}>{t}</th>)}</tr></thead>
                <tbody className="divide-y divide-slate-100">{x.itens.map((i, n) => (
                  <tr key={n}><td className="px-2 py-1.5">{i.codigo}</td><td className="px-2 py-1.5">{i.descricao}{i.chassi && <span className="block text-slate-500">Chassi {i.chassi}</span>}</td><td className="px-2 py-1.5">{i.ncm}</td><td className="px-2 py-1.5">{i.cfop}</td><td className="px-2 py-1.5">{i.cst}</td>
                    <td className="px-2 py-1.5 text-right">{i.quantidade.toLocaleString('pt-BR')}</td><td className="px-2 py-1.5 text-right whitespace-nowrap">{dinheiro(i.valor_unitario)}</td><td className="px-2 py-1.5 text-right whitespace-nowrap">{dinheiro(i.valor)}</td></tr>
                ))}</tbody>
              </table>
            </div>
            <p className="mt-2 text-slate-600">{Object.entries(TOTAIS).filter(([k]) => Number(x.totais?.[k]) > 0).map(([k, l]) => `${l}: ${dinheiro(x.totais[k])}`).join(' · ')}{x.totais?.iss_retido ? ' · ISS retido' : ''}</p>
          </Bloco>
        )}
        {x.parcelas?.length > 0 && <Bloco titulo="Parcelas"><p className="text-slate-600">{x.parcelas.map(p => `${dataBr(p.vencimento)}: ${dinheiro(p.valor)}`).join(' · ')}</p></Bloco>}
        {x.observacao && <Bloco titulo="Observações do XML"><p className="text-slate-600 whitespace-pre-wrap break-words">{x.observacao}</p></Bloco>}
        <Bloco titulo="Histórico">
          <ul className="space-y-1">{d.historico.map((h, i) => <li key={i} className="text-slate-600"><span className="text-slate-500">{dataHora(h.em)}</span> · <b className="text-slate-800">{h.evento}</b>{h.por ? ` · ${h.por}` : ''}{h.detalhe ? `: ${h.detalhe}` : ''}</li>)}</ul>
        </Bloco>
      </div>
    </JanelaDaf>
  )
}
const Dado = ({ t, v }) => <div className="min-w-0"><p className="text-[11px] text-slate-500">{t}</p><p className="font-semibold text-slate-800 break-words">{v}</p></div>
const Bloco = ({ titulo, children }) => <div><h4 className="text-xs font-bold text-slate-700 mb-2">{titulo}</h4>{children}</div>
