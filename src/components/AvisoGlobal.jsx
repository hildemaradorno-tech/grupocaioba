import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, AlertTriangle, Info, HelpCircle, X } from 'lucide-react'

// Troca o alert() do navegador ("localhost:3000 says") por uma janela no visual do portal (30/11/2026).
// Vale para todas as telas: qualquer alert(...) do sistema passa a abrir aqui. As mensagens chegam numa
// fila e aparecem uma de cada vez. O tipo (erro / sucesso / aviso) é deduzido do texto.
//
// Desde 01/12/2026 também substitui o confirm() do navegador: use `await confirmar('texto')`
// (devolve true/false). O confirm() nativo é síncrono e não dá pra trocar globalmente como o alert.
function tipoDaMensagem(texto) {
  const t = texto.toLowerCase()
  if (/\berro\b|falh|não foi possível|nao foi possivel|inválid|invalid/.test(t)) return 'erro'
  if (/atenção|atencao|aviso|não |nao |sem permiss|obrigat/.test(t)) return 'aviso'
  if (/sucesso|salv|enviad|atualizad|criad|conclu|gravad|importad|em dia|confirmad/.test(t)) return 'sucesso'
  return 'info'
}

// Confirmação de ação destrutiva (excluir, remover...) ganha botão vermelho.
const ehDestrutiva = (texto) => /^\s*(excluir|remover|apagar|zerar|desfazer|descartar|resetar)|descartar/i.test(texto)

const ESTILO = {
  erro: { icone: AlertTriangle, cor: 'text-red-600', fundo: 'bg-red-50', titulo: 'Não foi possível concluir' },
  aviso: { icone: AlertTriangle, cor: 'text-amber-600', fundo: 'bg-amber-50', titulo: 'Atenção' },
  sucesso: { icone: CheckCircle2, cor: 'text-emerald-600', fundo: 'bg-emerald-50', titulo: 'Tudo certo' },
  info: { icone: Info, cor: 'text-blue-600', fundo: 'bg-blue-50', titulo: 'Aviso' },
  confirmar: { icone: HelpCircle, cor: 'text-blue-600', fundo: 'bg-blue-50', titulo: 'Confirmar' },
  confirmarDestrutiva: { icone: AlertTriangle, cor: 'text-red-600', fundo: 'bg-red-50', titulo: 'Confirmar' },
}

let enfileirar = null

// Pergunta no visual do portal. Sem o AvisoGlobal montado (não deve acontecer), cai no confirm nativo.
// textoCancelar (opcional): troca o rótulo do botão Cancelar (ex.: 'Não enviar').
export function confirmar(mensagem, { textoCancelar } = {}) {
  const texto = String(mensagem ?? '')
  if (!enfileirar) return Promise.resolve(window.confirm(texto))
  return new Promise(resolver => enfileirar({ texto, confirmar: true, textoCancelar, resolver }))
}

export default function AvisoGlobal() {
  const [fila, setFila] = useState([])

  useEffect(() => {
    const original = window.alert
    enfileirar = (item) => setFila(f => [...f, item])
    window.alert = (mensagem) => enfileirar({ texto: String(mensagem ?? '') })
    return () => { window.alert = original; enfileirar = null }
  }, [])

  const atual = fila[0]
  const responder = (ok) => {
    atual?.resolver?.(ok)
    setFila(f => f.slice(1))
  }

  useEffect(() => {
    if (atual === undefined) return
    const tecla = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); responder(false) }
      else if (e.key === 'Enter' && !atual.confirmar) { e.preventDefault(); responder(true) }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [atual])

  if (atual === undefined) return null
  const destrutiva = atual.confirmar && ehDestrutiva(atual.texto)
  const tipo = atual.confirmar ? (destrutiva ? 'confirmarDestrutiva' : 'confirmar') : tipoDaMensagem(atual.texto)
  const { icone: Icone, cor, fundo, titulo } = ESTILO[tipo]

  return createPortal(
    <div className="fixed inset-0 z-[1000] bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => responder(false)}>
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[440px] max-w-full overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-3 p-5">
          <div className={`shrink-0 p-2 rounded-full ${fundo}`}>
            <Icone className={`h-5 w-5 ${cor}`} />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-bold text-slate-900">{titulo}</h3>
            <p className="mt-1 text-sm text-slate-600 whitespace-pre-line break-words">{atual.texto}</p>
          </div>
          <button onClick={() => responder(false)} className="text-slate-400 hover:text-slate-600" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 bg-slate-50 border-t border-slate-100">
          {atual.confirmar ? (
            <>
              <button onClick={() => responder(false)} className="px-4 py-1.5 rounded-md text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100">{atual.textoCancelar || 'Cancelar'}</button>
              <button autoFocus onClick={() => responder(true)}
                className={`px-5 py-1.5 rounded-md text-sm font-semibold text-white ${destrutiva ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
                {destrutiva ? 'Sim, continuar' : 'Confirmar'}
              </button>
            </>
          ) : (
            <button autoFocus onClick={() => responder(true)} className="px-5 py-1.5 rounded-md text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700">OK</button>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
