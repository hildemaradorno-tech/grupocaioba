import React, { useEffect, useState } from 'react'
import { FileSearch, Plus, Trash2, Upload } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { confirmar } from '../../components/AvisoGlobal'
import { Campo, Janela, Selo, VerDocumento, inputCls, thCls, theadCls, PreviaArquivo } from './FrotaUI'
import { textoDias } from './Licenciamento'
import {
  STATUS_IPVA, ACEITOS, anexarComprovanteIpva, escolherArquivo, conferirComprovanteIpva, dataBr, dataHoraBr, hojeIso, linkComprovanteIpva, moeda, salvarParcelasIpva,
} from './frotaService'

// IPVA na aba Veículos (10/12/2026). Cada veículo/exercício nasce com a cota única (prazo da engrenagem › Prazo de IPVA);
// "Parcelar / mudar prazo" troca por parcelas definidas pelo usuário. Cada parcela tem o próprio comprovante e a própria
// conferência por outra pessoa (administrador pode conferir o que anexou). Regras no backend (frotaIpva.js) e no banco.
export const CARTOES_IPVA = [
  ['vencido', 'Vencidos', 'bg-red-100 border-red-300 text-red-800 ring-red-500'],
  ['a_vencer', 'A vencer em 30 dias', 'bg-amber-100 border-amber-300 text-amber-800 ring-amber-500'],
  ['aguardando', 'Aguardando conferência', 'bg-indigo-100 border-indigo-300 text-indigo-800 ring-indigo-500'],
  ['no_prazo', 'No prazo', 'bg-blue-100 border-blue-300 text-blue-800 ring-blue-500'],
  ['pago', 'Pagos', 'bg-green-100 border-green-300 text-green-800 ring-green-500'],
  ['isento', 'Isentos', 'bg-slate-200 border-slate-300 text-slate-800 ring-slate-500'],
  ['emplacado', 'Emplacados no ano', 'bg-slate-200 border-slate-300 text-slate-800 ring-slate-500'],
  ['sem_prazo', 'Sem prazo cadastrado', 'bg-purple-100 border-purple-300 text-purple-800 ring-purple-500'],
]
const ABERTO = ['vencido', 'a_vencer', 'no_prazo', 'sem_prazo']
const valendo = (l) => ['aguardando', 'aprovado'].includes(l.comprovante_status)
export const rotuloPagamento = (l) => (l.total_parcelas ? `Parcela ${l.numero}/${l.total_parcelas}` : 'Cota única')

// Linha que representa o veículo: o pagamento vencido mais antigo; depois o a vencer; depois o próximo em aberto do
// ano atual; sem nada em aberto, o último pagamento do ano atual (o do ano seguinte só aparece quando chega perto)
export function ipvaPrincipal(linhas) {
  if (!linhas?.length) return null
  const ano = Number(hojeIso().slice(0, 4))
  const abertos = linhas.filter(l => ABERTO.includes(l.status)).sort((a, b) => String(a.prazo || '9').localeCompare(String(b.prazo || '9')))
  const doAno = linhas.filter(l => l.exercicio <= ano)
  return abertos.find(l => l.status === 'vencido') || abertos.find(l => l.status === 'a_vencer')
    || abertos.find(l => l.exercicio <= ano) || doAno[doAno.length - 1] || abertos[0] || linhas[linhas.length - 1]
}
export const naSituacaoIpva = (v, s) => (s === 'aguardando'
  ? (v.ipva || []).some(l => l.comprovante_status === 'aguardando')
  : v.ipvaLinha?.status === s)

function AnexarModal({ linha, onFechar, recarregar }) {
  const [arquivo, setArquivo] = useState(null)
  const [obs, setObs] = useState('')
  const [salvando, setSalvando] = useState(false)
  const salvar = async () => {
    if (!arquivo) return
    setSalvando(true)
    try { await anexarComprovanteIpva(linha, arquivo, obs); await recarregar(); onFechar(); alert('Comprovante enviado. Agora falta a conferência.') }
    catch (e) { alert(`Erro ao anexar o comprovante: ${e.message}`) } finally { setSalvando(false) }
  }
  return (
    <Janela titulo={`IPVA ${linha.exercicio} — ${linha.placa} — ${rotuloPagamento(linha)}`} largura="w-[480px]" onFechar={onFechar} onSalvar={salvar} salvando={salvando} textoSalvar="Enviar para conferência">
      <div className="space-y-4">
        <p className="text-xs text-slate-600">Anexe o comprovante de pagamento ({rotuloPagamento(linha).toLowerCase()}, vencimento {dataBr(linha.prazo)}{linha.valor != null ? `, ${moeda(linha.valor)}` : ''}). Quem confere precisa ver a placa ou o Renavam e o valor pago.</p>
        {linha.comprovante_status === 'aguardando' && <p className="text-xs text-amber-700">Já existe um comprovante aguardando conferência. O novo vai substituí-lo.</p>}
        {linha.comprovante_status === 'recusado' && <p className="text-xs text-red-700">Último comprovante recusado: {linha.motivo_recusa}</p>}
        <Campo label="Arquivo PDF, JPG ou PNG (até 2 MB) *"><input type="file" required accept={ACEITOS} onChange={e => escolherArquivo(e, setArquivo)} className={inputCls} /></Campo>
      {arquivo && <PreviaArquivo arquivo={arquivo} />}
        <Campo label="Observação"><input value={obs} onChange={e => setObs(e.target.value)} className={inputCls} /></Campo>
      </div>
    </Janela>
  )
}

function DocumentoModal({ linha, onFechar, recarregar }) {
  const { user, hasAction, isAdminEfetivo } = useAuth()
  const podeConferir = hasAction('frota/ipva', 'conferir')
  const [doc, setDoc] = useState(null)
  const [erro, setErro] = useState('')
  const [recusando, setRecusando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [salvando, setSalvando] = useState(false)
  useEffect(() => {
    let vivo = true
    linkComprovanteIpva(linha.comprovante_id).then(d => vivo && setDoc(d)).catch(e => vivo && setErro(e.message))
    return () => { vivo = false }
  }, [linha.comprovante_id])

  const aguardando = linha.comprovante_status === 'aguardando'
  const precisaOutro = (linha.anexado_por || '').toLowerCase() === (user?.email || '').toLowerCase() && !isAdminEfetivo
  const decidir = async (aprovar) => {
    if (!aprovar && !motivo.trim()) return alert('Atenção: informe o motivo da recusa.')
    setSalvando(true)
    try { await conferirComprovanteIpva(linha.comprovante_id, aprovar, motivo); await recarregar(); onFechar() }
    catch (e) { alert(`Erro ao gravar a conferência: ${e.message}`) } finally { setSalvando(false) }
  }
  const btn = 'px-3 py-1.5 rounded-md text-xs font-semibold text-white shadow-sm disabled:opacity-50'
  const acoes = podeConferir && linha.comprovante_status !== 'recusado' && (recusando
    ? <button type="button" disabled={salvando} onClick={() => decidir(false)} className={`${btn} bg-red-600 hover:bg-red-700`}>Confirmar recusa</button>
    : (
      <>
        <button type="button" onClick={() => setRecusando(true)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-red-600 hover:bg-red-50">{aguardando ? 'Recusar' : 'Cancelar conferência'}</button>
        {aguardando && (
          <button type="button" disabled={salvando || !doc || precisaOutro} title={precisaOutro ? 'Quem anexou não pode conferir' : undefined}
            onClick={() => decidir(true)} className={`${btn} bg-green-600 hover:bg-green-700 disabled:cursor-not-allowed`}>Conferido</button>
        )}
      </>
    ))

  return (
    <Janela titulo={`IPVA ${linha.exercicio} — ${linha.placa} — ${rotuloPagamento(linha)}`} largura="w-[860px]" onFechar={onFechar} acoes={acoes}>
      <div className="space-y-3 text-xs text-slate-700">
        <p>Vencimento {dataBr(linha.prazo)}{linha.valor != null && <> · valor {moeda(linha.valor)}</>}. Anexado por <strong>{linha.anexado_por}</strong> em {dataHoraBr(linha.anexado_em)}.
          {linha.conferido_por && <> {linha.comprovante_status === 'aprovado' ? 'Conferido' : 'Recusado'} por <strong>{linha.conferido_por}</strong> em {dataHoraBr(linha.conferido_em)}.</>}</p>
        <p className="text-amber-700">Confira se o comprovante é do veículo {linha.placa}, do IPVA {linha.exercicio} e se o valor e a data batem com o pagamento.</p>
        {linha.motivo_recusa && <p className="text-red-700">Motivo da recusa: {linha.motivo_recusa}</p>}
        {aguardando && podeConferir && precisaOutro && <p className="text-amber-700">Você anexou este comprovante, então a conferência precisa ser de outra pessoa.</p>}
        {recusando && <Campo label="Motivo da recusa *"><input autoFocus value={motivo} onChange={e => setMotivo(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} className={inputCls} /></Campo>}
        {erro && <p className="text-red-700">Erro ao abrir o comprovante: {erro}</p>}
        <VerDocumento link={doc} titulo={`Comprovante ${linha.placa}`} />
      </div>
    </Janela>
  )
}

// Botões do comprovante de uma parcela / cota única
export function CelulaComprovante({ linha: l, onAbrir, onAnexar }) {
  const { hasAction } = useAuth()
  const podeAnexar = hasAction('frota/ipva', 'anexar') && (ABERTO.includes(l.status) || l.comprovante_status === 'recusado')
  const podeConferir = hasAction('frota/ipva', 'conferir')
  if (!l.comprovante_id && !podeAnexar) return '—'
  return (
    <div className="flex items-center gap-3">
      {l.comprovante_id && (
        <button type="button" onClick={onAbrir}
          className={`inline-flex items-center gap-1 font-semibold hover:underline ${l.comprovante_status === 'aguardando' ? 'text-indigo-700' : l.comprovante_status === 'recusado' ? 'text-red-600' : 'text-green-700'}`}>
          <FileSearch className="h-3.5 w-3.5" />
          {l.comprovante_status === 'aguardando' ? (podeConferir ? 'Conferir' : 'Aguardando conferência') : l.comprovante_status === 'recusado' ? 'Recusado' : 'Ver comprovante'}
        </button>
      )}
      {podeAnexar && l.comprovante_status !== 'aprovado' && (
        <button type="button" onClick={onAnexar} className="inline-flex items-center gap-1 text-slate-600 hover:text-blue-700"><Upload className="h-3.5 w-3.5" /> {l.comprovante_status === 'aguardando' ? 'Substituir' : 'Anexar'}</button>
      )}
    </div>
  )
}

// Janelas do comprovante, usadas pela tabela e pelo detalhe: { tipo: 'anexar' | 'documento', linha }
export function JanelaComprovante({ janela, onFechar, recarregar }) {
  if (janela?.tipo === 'anexar') return <AnexarModal linha={janela.linha} onFechar={onFechar} recarregar={recarregar} />
  if (janela?.tipo === 'documento') return <DocumentoModal linha={janela.linha} onFechar={onFechar} recarregar={recarregar} />
  return null
}

const somaMeses = (iso, n) => {
  const [a, m, d] = iso.split('-').map(Number)
  const fim = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate() // último dia do mês de destino
  const dt = new Date(Date.UTC(a, m - 1 + n, Math.min(d, fim)))
  return dt.toISOString().slice(0, 10)
}

function ParcelasModal({ veiculo, exercicio, linhas, onFechar, recarregar }) {
  const parcelado = linhas.some(l => l.parcela_id)
  const cotaUnica = linhas[0]?.cota_unica || ''
  const [itens, setItens] = useState(() => (parcelado
    ? linhas.map(l => ({ id: l.parcela_id, vencimento: l.prazo, valor: l.valor ?? '', travada: valendo(l) }))
    : [{ id: null, vencimento: cotaUnica, valor: '', travada: false }]))
  const [qtd, setQtd] = useState(5)
  const [salvando, setSalvando] = useState(false)
  const livres = itens.filter(i => !i.travada)
  const mudar = (k, campo, valor) => setItens(p => p.map((i, j) => (j === k ? { ...i, [campo]: valor } : i)))
  const gerar = () => {
    const travadas = itens.filter(i => i.travada)
    const n = Math.max(1, Math.min(12, Number(qtd) || 1)) - travadas.length
    const inicio = livres[0]?.vencimento || cotaUnica || hojeIso()
    const reaproveitar = livres.map(i => i.id)
    setItens([...travadas, ...Array.from({ length: Math.max(0, n) }, (_, k) => ({ id: reaproveitar[k] || null, vencimento: somaMeses(inicio, k), valor: livres[k]?.valor ?? '', travada: false }))])
  }
  const enviar = async (lista) => {
    setSalvando(true)
    try { await salvarParcelasIpva(veiculo.id, exercicio, lista.map(({ id, vencimento, valor }) => ({ id, vencimento, valor }))); await recarregar(); onFechar() }
    catch (e) { alert(`Erro ao salvar as parcelas: ${e.message}`) } finally { setSalvando(false) }
  }
  const salvar = () => {
    if (!itens.length) return alert('Atenção: inclua ao menos uma parcela, ou use "Voltar para a cota única".')
    if (itens.some(i => !i.vencimento)) return alert('Atenção: toda parcela precisa da data de vencimento.')
    return enviar(itens)
  }
  const voltar = async () => {
    if (!(await confirmar(`Voltar o IPVA ${exercicio} de ${veiculo.placa} para a cota única (vencimento ${dataBr(cotaUnica)})? As parcelas sem comprovante saem.`))) return
    enviar([])
  }
  const total = itens.reduce((s, i) => s + (Number(i.valor) || 0), 0)

  return (
    <Janela titulo={`Parcelar / mudar prazo — IPVA ${exercicio} — ${veiculo.placa}`} largura="w-[560px]" onFechar={onFechar} onSalvar={salvar} salvando={salvando}
      acoes={parcelado && !itens.some(i => i.travada) && <button type="button" disabled={salvando} onClick={voltar} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-100">Voltar para a cota única</button>}>
      <div className="space-y-4 text-xs">
        <p className="text-slate-600">Cota única do estado: <strong>{dataBr(cotaUnica)}</strong>. Para pagar em outra data, deixe uma parcela só com a data nova; para parcelar, gere ou inclua as parcelas. Parcela com comprovante não muda.</p>
        <div className="flex items-end gap-2">
          <Campo label="Quantidade"><input type="number" min="1" max="12" value={qtd} onChange={e => setQtd(e.target.value)} className={`${inputCls} w-20`} /></Campo>
          <button type="button" onClick={gerar} className="px-3 py-2 rounded-md border border-slate-300 font-semibold text-slate-700 hover:bg-slate-50">Gerar parcelas mensais</button>
          <span className="text-[11px] text-slate-500 pb-2">a partir de {dataBr(livres[0]?.vencimento || cotaUnica)}</span>
        </div>
        <table className="w-full text-left">
          <thead><tr className={theadCls}><th className={thCls}>Parcela</th><th className={thCls}>Vencimento *</th><th className={thCls}>Valor</th><th className="w-8" /></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {itens.map((i, k) => (
              <tr key={k}>
                <td className="p-2 font-semibold text-slate-600">{k + 1}/{itens.length}{i.travada && <span className="ml-1 text-[10px] text-green-700">com comprovante</span>}</td>
                <td className="p-2"><input type="date" required disabled={i.travada} value={i.vencimento} onChange={e => mudar(k, 'vencimento', e.target.value)} className={inputCls} /></td>
                <td className="p-2"><input type="number" min="0" step="0.01" disabled={i.travada} value={i.valor} onChange={e => mudar(k, 'valor', e.target.value)} placeholder="0,00" className={inputCls} /></td>
                <td className="p-2">{!i.travada && <button type="button" title="Tirar a parcela" onClick={() => setItens(p => p.filter((_, j) => j !== k))} className="text-slate-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => setItens(p => [...p, { id: null, vencimento: p.length ? somaMeses(p[p.length - 1].vencimento || cotaUnica || hojeIso(), 1) : cotaUnica, valor: '', travada: false }])}
            className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"><Plus className="h-3.5 w-3.5" /> Incluir parcela</button>
          {total > 0 && <span className="text-slate-600">Total informado: <strong>{moeda(total)}</strong></span>}
        </div>
      </div>
    </Janela>
  )
}

// Tudo do IPVA do veículo: exercícios, cota única ou parcelas, comprovantes; e o "Parcelar / mudar prazo"
export function IpvaDetalheModal({ veiculo, onFechar, recarregar }) {
  const { hasAction } = useAuth()
  const podeParcelar = hasAction('frota/ipva', 'parcelar')
  const [janela, setJanela] = useState(null)
  const [parcelar, setParcelar] = useState(null) // exercício
  const linhas = veiculo.ipva || []
  const exercicios = [...new Set(linhas.map(l => l.exercicio))].sort((a, b) => b - a)
  const doExercicio = (ex) => linhas.filter(l => l.exercicio === ex).sort((a, b) => a.numero - b.numero)

  // janelas filhas ficam fora da Janela (ela é um <form>; form dentro de form não funciona)
  return (
    <>
    <Janela titulo={`IPVA — ${veiculo.placa} — ${veiculo.modelo}`} largura="w-[860px]" onFechar={onFechar}>
      <div className="space-y-5 text-xs text-slate-700">
        {!exercicios.length && <p className="text-slate-400">Sem IPVA para controlar (veículo fora de uso ou exercício não cadastrado).</p>}
        {exercicios.map(ex => {
          const ls = doExercicio(ex)
          const dispensado = ls.some(l => ['isento', 'emplacado'].includes(l.status) && !l.parcela_id)
          const cotaComDoc = ls.some(l => !l.parcela_id && valendo(l))
          return (
            <div key={ex} className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-800">IPVA {ex}</h3>
                {podeParcelar && !dispensado && !cotaComDoc && (
                  <button type="button" onClick={() => setParcelar(ex)} className="text-xs font-semibold text-blue-600 hover:underline">Parcelar / mudar prazo</button>
                )}
              </div>
              <div className="border border-slate-200 rounded-md overflow-x-auto">
                <table className="w-full text-left">
                  <thead><tr className={theadCls}><th className={thCls}>Pagamento</th><th className={thCls}>Vencimento</th><th className={`${thCls} text-right`}>Valor</th><th className={thCls}>Situação</th><th className={thCls}>Comprovante</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {ls.map(l => (
                      <tr key={l.parcela_id || 'cota'}>
                        <td className="p-2">{rotuloPagamento(l)}</td>
                        <td className="p-2 whitespace-nowrap">{dataBr(l.prazo)}{textoDias(l) && <span className={`ml-1 text-[11px] ${l.status === 'vencido' ? 'text-red-600' : 'text-slate-500'}`}>({textoDias(l)})</span>}</td>
                        <td className="p-2 text-right">{moeda(l.valor)}</td>
                        <td className="p-2"><Selo info={STATUS_IPVA[l.status]} /></td>
                        <td className="p-2"><CelulaComprovante linha={l} onAbrir={() => setJanela({ tipo: 'documento', linha: l })} onAnexar={() => setJanela({ tipo: 'anexar', linha: l })} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )
        })}
      </div>
    </Janela>
    <JanelaComprovante janela={janela} onFechar={() => setJanela(null)} recarregar={recarregar} />
    {parcelar != null && <ParcelasModal veiculo={veiculo} exercicio={parcelar} linhas={doExercicio(parcelar)} onFechar={() => setParcelar(null)} recarregar={recarregar} />}
    </>
  )
}
