import React, { useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileSearch, Upload } from 'lucide-react'
import { Campo, Janela, VerDocumento, inputCls, PreviaArquivo } from './FrotaUI'
import { ACEITOS, anexarCrlv, conferirCrlv, dataHoraBr, escolherArquivo, linkCrlv } from './frotaService'

// Peças do licenciamento usadas pela aba Licenciamento (LicenciamentoAba.jsx) e pelo ícone da aba Veículos.
// Só fica "Licenciado" com o CRLV-e anexado e conferido por OUTRA pessoa; só administrador pode conferir o
// que ele mesmo anexou (regra no backend e no banco). Enquanto aguarda conferência, continua vencido/a vencer.
export const CARTOES = [
  ['vencido', 'Vencidos', 'bg-red-100 border-red-300 text-red-800 ring-red-500'],
  ['a_vencer', 'A vencer em 30 dias', 'bg-amber-100 border-amber-300 text-amber-800 ring-amber-500'],
  ['aguardando', 'Aguardando conferência', 'bg-indigo-100 border-indigo-300 text-indigo-800 ring-indigo-500'],
  ['no_prazo', 'No prazo', 'bg-blue-100 border-blue-300 text-blue-800 ring-blue-500'],
  ['licenciado', 'Licenciados', 'bg-green-100 border-green-300 text-green-800 ring-green-500'],
  ['isento', 'Emplacados no ano', 'bg-slate-200 border-slate-300 text-slate-800 ring-slate-500'],
  ['sem_prazo', 'Sem prazo cadastrado', 'bg-purple-100 border-purple-300 text-purple-800 ring-purple-500'],
]

// Linha de licenciamento que representa o veículo: o exercício vencido mais antigo; sem vencido, o do ano atual.
export function licenciamentoPrincipal(linhas) {
  if (!linhas?.length) return null
  const ordenadas = [...linhas].sort((a, b) => a.exercicio - b.exercicio)
  return ordenadas.find(l => l.status === 'vencido') || ordenadas[ordenadas.length - 1]
}
// Situação do veículo para os cards e o alerta ("aguardando" olha todos os exercícios)
export const naSituacao = (v, s) => (s === 'aguardando'
  ? (v.licenciamentos || []).some(l => l.documento_status === 'aguardando')
  : v.lic?.status === s)

export const textoDias = (l) => {
  if (!['vencido', 'a_vencer', 'no_prazo'].includes(l.status)) return null
  if (l.dias === 0) return 'Vence hoje'
  return l.dias < 0 ? `Há ${-l.dias} dia(s)` : `Em ${l.dias} dia(s)`
}

export function AnexarModal({ linha, onFechar, recarregar }) {
  const [arquivo, setArquivo] = useState(null)
  const [obs, setObs] = useState('')
  const [salvando, setSalvando] = useState(false)
  const salvar = async () => {
    if (!arquivo) return
    setSalvando(true)
    try {
      const { leitura_ok: lido } = await anexarCrlv(linha, arquivo, obs)
      await recarregar()
      onFechar()
      alert(lido
        ? 'Documento enviado: placa e exercício conferem. Agora falta a conferência.'
        : 'Atenção: documento enviado, mas o portal não conseguiu ler a placa e o exercício. Confira a placa e o exercício com cuidado.')
    } catch (e) { alert(`Erro ao anexar o CRLV-e: ${e.message}`) } finally { setSalvando(false) }
  }
  return (
    <Janela titulo={`CRLV-e ${linha.exercicio} — ${linha.placa}`} largura="w-[460px]" onFechar={onFechar} onSalvar={salvar} salvando={salvando} textoSalvar="Enviar para conferência">
      <div className="space-y-4">
        <p className="text-xs text-slate-600">Anexe o CRLV-e do exercício {linha.exercicio}. O comprovante de pagamento não serve: ele não garante que o documento foi emitido.</p>
        {linha.documento_status === 'aguardando' && <p className="text-xs text-amber-700">Já existe um documento aguardando conferência. O novo vai substituí-lo.</p>}
        {linha.documento_status === 'recusado' && <p className="text-xs text-red-700">Último documento recusado: {linha.motivo_recusa}</p>}
        <Campo label="Arquivo PDF, JPG ou PNG (até 2 MB) *"><input type="file" required accept={ACEITOS} onChange={e => escolherArquivo(e, setArquivo)} className={inputCls} /></Campo>
      {arquivo && <PreviaArquivo arquivo={arquivo} />}
        <Campo label="Observação"><input value={obs} onChange={e => setObs(e.target.value)} className={inputCls} /></Campo>
      </div>
    </Janela>
  )
}

export function DocumentoModal({ linha, podeConferir, emailLogado, isAdmin, onFechar, recarregar }) {
  const [link, setLink] = useState(null) // { url, tipo }
  const [erro, setErro] = useState('')
  const [recusando, setRecusando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [salvando, setSalvando] = useState(false)
  useEffect(() => {
    let vivo = true
    linkCrlv(linha.documento_id).then(l => vivo && setLink(l)).catch(e => vivo && setErro(e.message))
    return () => { vivo = false }
  }, [linha.documento_id])

  const aguardando = linha.documento_status === 'aguardando'
  const fuiEu = (linha.anexado_por || '').toLowerCase() === (emailLogado || '').toLowerCase()
  const precisaOutro = fuiEu && !isAdmin
  const decidir = async (aprovar) => {
    if (!aprovar && !motivo.trim()) return alert('Atenção: informe o motivo da recusa.')
    setSalvando(true)
    try { await conferirCrlv(linha.documento_id, aprovar, motivo); await recarregar(); onFechar() }
    catch (e) { alert(`Erro ao gravar a conferência: ${e.message}`) } finally { setSalvando(false) }
  }
  const btn = 'px-3 py-1.5 rounded-md text-xs font-semibold text-white shadow-sm disabled:opacity-50'
  const acoes = podeConferir && linha.documento_status !== 'recusado' && (recusando
    ? <button type="button" disabled={salvando} onClick={() => decidir(false)} className={`${btn} bg-red-600 hover:bg-red-700`}>Confirmar recusa</button>
    : (
      <>
        <button type="button" onClick={() => setRecusando(true)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-red-600 hover:bg-red-50">{aguardando ? 'Recusar' : 'Cancelar conferência'}</button>
        {/* só libera depois que o documento abriu */}
        {aguardando && (
          <button type="button" disabled={salvando || !link || precisaOutro} title={precisaOutro ? 'Quem anexou não pode conferir' : undefined}
            onClick={() => decidir(true)} className={`${btn} bg-green-600 hover:bg-green-700 disabled:cursor-not-allowed`}>Conferido</button>
        )}
      </>
    ))

  return (
    <Janela titulo={`CRLV-e ${linha.exercicio} — ${linha.placa}`} largura="w-[860px]" onFechar={onFechar} acoes={acoes}>
      <div className="space-y-3 text-xs text-slate-700">
        <p>Anexado por <strong>{linha.anexado_por}</strong> em {dataHoraBr(linha.anexado_em)}.
          {linha.conferido_por && <> {linha.documento_status === 'aprovado' ? 'Conferido' : 'Recusado'} por <strong>{linha.conferido_por}</strong> em {dataHoraBr(linha.conferido_em)}.</>}</p>
        {linha.leitura_ok
          ? <p className="flex items-center gap-1.5 text-green-700"><CheckCircle2 className="h-4 w-4" /> Placa e exercício conferidos pelo portal na leitura do PDF.</p>
          : <p className="flex items-center gap-1.5 text-amber-700"><AlertTriangle className="h-4 w-4" /> O portal não conseguiu ler o documento (imagem ou PDF escaneado). Confira se a placa é {linha.placa} e o exercício é {linha.exercicio}.</p>}
        {linha.motivo_recusa && <p className="text-red-700">Motivo da recusa: {linha.motivo_recusa}</p>}
        {aguardando && podeConferir && precisaOutro && <p className="text-amber-700">Você anexou este documento, então a conferência precisa ser de outra pessoa.</p>}
        {recusando && <Campo label="Motivo da recusa *"><input autoFocus value={motivo} onChange={e => setMotivo(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} className={inputCls} /></Campo>}
        {erro && <p className="text-red-700">Erro ao abrir o documento: {erro}</p>}
        <VerDocumento link={link} titulo={`CRLV-e ${linha.placa}`} />
      </div>
    </Janela>
  )
}

// Botões da coluna CRLV-e: abrir/conferir o documento e anexar/substituir
export function CelulaCrlv({ linha: l, podeAnexar, podeConferir, onAbrir, onAnexar }) {
  if (!l.documento_id && !podeAnexar) return '—'
  return (
    <div className="flex items-center gap-3">
      {l.documento_id && (
        <button type="button" onClick={onAbrir}
          className={`inline-flex items-center gap-1 font-semibold hover:underline ${l.documento_status === 'aguardando' ? 'text-indigo-700' : l.documento_status === 'recusado' ? 'text-red-600' : 'text-green-700'}`}>
          <FileSearch className="h-3.5 w-3.5" />
          {l.documento_status === 'aguardando' ? (podeConferir ? 'Conferir' : 'Aguardando conferência') : l.documento_status === 'recusado' ? 'Recusado' : 'Ver documento'}
        </button>
      )}
      {podeAnexar && l.documento_status !== 'aprovado' && (
        <button type="button" onClick={onAnexar} className="inline-flex items-center gap-1 text-slate-600 hover:text-blue-700"><Upload className="h-3.5 w-3.5" /> {l.documento_status === 'aguardando' ? 'Substituir' : 'Anexar'}</button>
      )}
    </div>
  )
}
