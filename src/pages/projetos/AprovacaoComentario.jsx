import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ShieldCheck, ShieldOff, Clock, Send, X, Loader2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { confirmar } from '../../components/AvisoGlobal'

// Aprovação opcional de comentário (09/12/2026): "Pedir aprovação" → e-mail ao aprovador → ele responde no portal
// (/projetos/aprovar-comentario/:id). Os campos de aprovação só são gravados pelo backend.
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'

export async function chamarAprovacao(caminho, { metodo = 'POST', corpo } = {}) {
  const r = await fetch(`${BACKEND_URL}${caminho}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `Erro ${r.status}`)
  return j
}

export const dataHoraBr = (iso) => iso
  ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
  : ''

let _cacheAprovadores = null
async function carregarAprovadores() {
  if (!_cacheAprovadores) _cacheAprovadores = chamarAprovacao('/api/projetos/aprovadores/opcoes', { metodo: 'GET' }).catch(e => { _cacheAprovadores = null; throw e })
  return _cacheAprovadores
}

/** Só o selo (telas de leitura: detalhe, calendário, ata). */
export function SeloAprovacao({ c }) {
  if (!c?.aprovacao_status) return null
  if (c.aprovacao_status === 'pendente') return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-semibold whitespace-nowrap">
      <Clock className="h-3 w-3" /> Aguardando aprovação de {c.aprovador_nome || '—'}
    </span>
  )
  const aprovado = c.aprovacao_status === 'aprovado'
  return (
    <span title={c.aprovacao_motivo ? `${aprovado ? 'Observação' : 'Motivo'}: ${c.aprovacao_motivo}` : undefined}
      className={`inline-flex items-start gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${aprovado ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
      {aprovado ? <ShieldCheck className="h-3 w-3 shrink-0 mt-px" /> : <ShieldOff className="h-3 w-3 shrink-0 mt-px" />}
      <span>
        {aprovado ? 'Aprovado' : 'Não aprovado'} por {c.aprovacao_respondida_por || '—'} em {dataHoraBr(c.aprovacao_respondida_em)}
        {c.aprovacao_motivo && <span className="font-normal"> — {c.aprovacao_motivo}</span>}
      </span>
    </span>
  )
}

/** Abre a página de resposta: para o aprovador escolhido e, no lugar dele, para o administrador (10/12/2026). */
export function BotaoResponder({ c }) {
  const { usuarioId, isAdmin } = useAuth()
  const navigate = useNavigate()
  if (c?.aprovacao_status !== 'pendente') return null
  const souAprovador = !!usuarioId && c.aprovador_id === usuarioId
  if (!souAprovador && !isAdmin) return null
  return (
    <button type="button" onClick={e => { e.stopPropagation(); navigate(`/projetos/aprovar-comentario/${c.id}`) }}
      className="no-print text-[10px] font-semibold underline underline-offset-2 text-violet-700 hover:text-violet-900" data-html2canvas-ignore>
      {souAprovador ? 'Responder agora' : 'Responder como administrador'}
    </button>
  )
}

/**
 * Selo + ações: Pedir aprovação (comentário sem pedido ou não aprovado), Cancelar pedido (pendente),
 * Responder (aprovador ou administrador). podePedir = ação "Criar / Editar / Excluir Comentários".
 * autoAbrir: já abre o seletor de aprovador assim que montado — usado logo após salvar um
 * comentário novo (o botão "Pedir aprovação" ao lado do Salvar salva e já encadeia aqui).
 */
export default function AprovacaoComentario({ comentario: c, podePedir: podePedirProp, onAtualizado, autoAbrir = false }) {
  const { hasActionOrDefault } = useAuth()
  const podePedir = podePedirProp ?? hasActionOrDefault('projetos', 'deliberacao')
  const [aberto, setAberto] = useState(false)
  const [opcoes, setOpcoes] = useState(null)
  const [aprovadorId, setAprovadorId] = useState('')
  const [enviando, setEnviando] = useState(false)

  const status = c?.aprovacao_status || null

  const abrir = async () => {
    setAberto(true)
    if (!opcoes) {
      try { setOpcoes(await carregarAprovadores()) } catch (e) { setAberto(false); alert('Não foi possível carregar os usuários: ' + e.message) }
    }
  }

  useEffect(() => {
    if (autoAbrir) abrir()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const enviar = async () => {
    if (!aprovadorId || enviando) return
    setEnviando(true)
    try {
      const r = await chamarAprovacao(`/api/projetos/comentarios/${c.id}/solicitar-aprovacao`, { corpo: { aprovador_id: aprovadorId } })
      setAberto(false); setAprovadorId('')
      await onAtualizado?.()
      alert(`Pedido de aprovação enviado por e-mail para ${r.aprovador_nome}.`)
    } catch (e) {
      alert('Não foi possível pedir a aprovação: ' + e.message)
    } finally { setEnviando(false) }
  }

  const cancelar = async () => {
    if (!await confirmar(`Cancelar o pedido de aprovação para ${c.aprovador_nome}?`, { textoCancelar: 'Não' })) return
    try {
      await chamarAprovacao(`/api/projetos/comentarios/${c.id}/cancelar-aprovacao`)
      await onAtualizado?.()
    } catch (e) { alert('Não foi possível cancelar: ' + e.message) }
  }

  const linkCls = 'text-[10px] font-semibold underline underline-offset-2'

  return (
    <div className="flex flex-col gap-1 mt-1">
      <div className="flex items-center gap-2 flex-wrap">
        <SeloAprovacao c={c} />
        <BotaoResponder c={c} />
        {podePedir && status === 'pendente' && (
          <button type="button" onClick={cancelar} className={`${linkCls} text-slate-500 hover:text-slate-700`}>Cancelar pedido</button>
        )}
        {podePedir && (status === null || status === 'reprovado') && !aberto && (
          <button type="button" onClick={abrir}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-violet-200 text-violet-700 hover:bg-violet-50 text-[10px] font-semibold">
            <ShieldCheck className="h-3 w-3" /> {status === 'reprovado' ? 'Pedir aprovação de novo' : 'Pedir aprovação'}
          </button>
        )}
      </div>
      {aberto && (
        <div className="flex items-center gap-1.5 flex-wrap">
          {!opcoes ? (
            <span className="text-[10px] text-slate-400 flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> Carregando usuários...</span>
          ) : (
            <select autoFocus value={aprovadorId} onChange={e => setAprovadorId(e.target.value)}
              className="text-[11px] p-1 border border-violet-300 rounded bg-white max-w-[260px] focus:outline-none focus:ring-1 focus:ring-violet-400">
              <option value="">Quem deve aprovar?</option>
              {opcoes.map(o => <option key={o.id} value={o.id}>{o.nome}</option>)}
            </select>
          )}
          <button type="button" onClick={enviar} disabled={!aprovadorId || enviando}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-violet-600 hover:bg-violet-700 disabled:opacity-40 text-white text-[10px] font-semibold">
            {enviando ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />} Enviar pedido
          </button>
          <button type="button" onClick={() => { setAberto(false); setAprovadorId('') }} className="p-1 text-slate-400 hover:text-slate-600" title="Fechar">
            <X className="h-3 w-3" />
          </button>
        </div>
      )}
    </div>
  )
}
