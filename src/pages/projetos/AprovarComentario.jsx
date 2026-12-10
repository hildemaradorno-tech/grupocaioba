import React, { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { ShieldCheck, ShieldOff, Loader2, Clock, ArrowLeft } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { confirmar } from '../../components/AvisoGlobal'
import { TextoFormatado } from './textoFormatado'
import { chamarAprovacao, dataHoraBr } from './AprovacaoComentario'

// Página do link do e-mail "Comentário aguardando a sua aprovação" (09/12/2026).
// Livre para qualquer usuário logado (o aprovador pode não ter o módulo Projetos); só o aprovador escolhido ou um administrador responde.
const dataBr = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—')

export default function AprovarComentario() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const [c, setC] = useState(null)
  const [erro, setErro] = useState(null)
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)

  const carregar = async () => {
    try { setC(await chamarAprovacao(`/api/projetos-aprovacao/comentarios/${id}`, { metodo: 'GET' })) }
    catch (e) { setErro(e.message) }
  }
  useEffect(() => { carregar() }, [id]) // eslint-disable-line react-hooks/exhaustive-deps

  const responder = async (aprovado) => {
    if (enviando) return
    if (!aprovado && !motivo.trim()) { alert('Escreva no campo Comentário o motivo para não aprovar.'); return }
    const ok = await confirmar(aprovado ? 'Confirmar a APROVAÇÃO deste comentário?' : 'Confirmar que este comentário NÃO foi aprovado?', { textoCancelar: 'Voltar' })
    if (!ok) return
    setEnviando(true)
    try {
      const r = await chamarAprovacao(`/api/projetos-aprovacao/comentarios/${id}/responder`, { corpo: { aprovado, motivo: motivo.trim() || undefined } })
      await carregar()
      alert(`Resposta registrada.${r.enviados ? ` O resultado foi enviado por e-mail a ${r.enviados} pessoa(s).` : ''}`)
    } catch (e) {
      alert('Não foi possível registrar a resposta: ' + e.message)
    } finally { setEnviando(false) }
  }

  if (erro) return (
    <div className="p-6"><div className="bg-yellow-50 border border-yellow-200 rounded p-4 text-sm text-slate-700">{erro}</div></div>
  )
  if (!c) return <div className="p-6 text-xs text-slate-400 flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Carregando...</div>

  const pendente = c.aprovacao_status === 'pendente'
  const podeResponder = c.sou_aprovador || c.sou_admin
  const aprovado = c.aprovacao_status === 'aprovado'

  return (
    <div className="p-6 max-w-2xl space-y-4">
      <div className="flex items-center gap-3 border-b border-slate-200 pb-4">
        <div className="p-2 bg-violet-600 rounded-lg shrink-0"><ShieldCheck className="h-4 w-4 text-white" /></div>
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Aprovação de comentário</h1>
          <p className="text-xs text-slate-500">Gestão de Projetos</p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 bg-slate-100 border-b border-slate-200 space-y-1 text-xs text-slate-700">
          <div><span className="font-bold">Projeto:</span> {c.projeto || '—'}</div>
          <div><span className="font-bold">Tarefa:</span> {c.tarefa || '—'}</div>
          <div><span className="font-bold">Responsável pela tarefa:</span> {c.tarefa_responsavel || '—'}</div>
          {c.aprovacao_solicitada_por && (
            <div><span className="font-bold">Pedido por:</span> {c.aprovacao_solicitada_por} em {dataHoraBr(c.aprovacao_solicitada_em)}</div>
          )}
        </div>
        <div className="p-4">
          <div className="text-[11px] font-bold text-slate-400 uppercase mb-1">Comentário de {dataBr(c.data)}</div>
          <TextoFormatado texto={c.texto} className="text-sm text-slate-800 leading-relaxed" />
        </div>
      </div>

      {!c.aprovacao_status && (
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs text-slate-600">O pedido de aprovação deste comentário foi cancelado.</div>
      )}

      {pendente && !podeResponder && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-800 flex items-center gap-2">
          <Clock className="h-4 w-4 shrink-0" /> Aguardando a aprovação de <strong>{c.aprovador_nome}</strong>. Só essa pessoa ou um administrador pode responder.
        </div>
      )}

      {pendente && podeResponder && (
        <div className="bg-white border border-violet-200 rounded-lg p-4 space-y-3">
          <div className="text-sm font-bold text-slate-800">Você aprova este comentário?</div>
          {!c.sou_aprovador && (
            <div className="bg-amber-50 border border-amber-200 rounded-md p-2 text-xs text-amber-800">
              O pedido foi feito para <strong>{c.aprovador_nome}</strong>. Você vai responder <strong>como administrador</strong>, e isso fica registrado.
            </div>
          )}
          <div className="space-y-1">
            <label className="text-[10px] font-bold text-slate-500 uppercase">Comentário (opcional para aprovar, obrigatório para não aprovar)</label>
            <textarea rows={3} value={motivo} onChange={e => setMotivo(e.target.value)}
              placeholder="Escreva uma observação ou o motivo para não aprovar"
              className="w-full text-xs p-2 border border-slate-200 rounded-md focus:ring-2 focus:ring-violet-500/20 focus:border-violet-400" />
          </div>
          <div className="flex gap-2">
            <button onClick={() => responder(true)} disabled={enviando}
              className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white text-xs font-bold">
              {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Sim, aprovo
            </button>
            <button onClick={() => responder(false)} disabled={enviando}
              className="flex items-center gap-1.5 px-4 py-2 rounded-md border border-red-300 text-red-700 hover:bg-red-50 disabled:opacity-50 text-xs font-bold">
              <ShieldOff className="h-4 w-4" /> Não aprovo
            </button>
          </div>
        </div>
      )}

      {(aprovado || c.aprovacao_status === 'reprovado') && (
        <div className={`rounded-lg p-4 border text-xs space-y-1 ${aprovado ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
          <div className="flex items-center gap-2 text-sm font-bold">
            {aprovado ? <ShieldCheck className="h-4 w-4" /> : <ShieldOff className="h-4 w-4" />}
            {aprovado ? 'Comentário aprovado' : 'Comentário não aprovado'}
          </div>
          <div>Por <strong>{c.aprovacao_respondida_por}</strong> em {dataHoraBr(c.aprovacao_respondida_em)}</div>
          {c.aprovacao_motivo && <div><strong>{aprovado ? 'Observação' : 'Motivo'}:</strong> {c.aprovacao_motivo}</div>}
        </div>
      )}

      {c.projeto_id && hasPermission('projetos') && (
        <button onClick={() => navigate(`/projetos/detalhe/${c.projeto_id}`)}
          className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-3.5 w-3.5" /> Ir para o projeto
        </button>
      )}
    </div>
  )
}
