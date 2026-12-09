import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, AlertTriangle, Info, HelpCircle, X } from 'lucide-react'

// Troca o alert() do navegador ("localhost:3000 says") por uma janela no visual do portal (30/11/2026).
// Vale para todas as telas: qualquer alert(...) do sistema passa a abrir aqui. As mensagens chegam numa
// fila e aparecem uma de cada vez. O tipo (erro / sucesso / aviso) é deduzido do texto.
//
// Desde 01/12/2026 também substitui o confirm() do navegador: use `await confirmar('texto')`
// (devolve true/false). O confirm() nativo é síncrono e não dá pra trocar globalmente como o alert.
//
// Desde 09/12/2026 também substitui o prompt() do navegador: use `await solicitarTexto('texto')`
// (devolve a string digitada, ou null se cancelar) — mesmo motivo do confirm, não dá pra sobrescrever
// window.prompt globalmente de forma assíncrona.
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
  prompt: { icone: HelpCircle, cor: 'text-blue-600', fundo: 'bg-blue-50', titulo: 'Informe o valor' },
}

let enfileirar = null

// Pergunta no visual do portal. Sem o AvisoGlobal montado (não deve acontecer), cai no confirm nativo.
// textoCancelar (opcional): troca o rótulo do botão Cancelar (ex.: 'Não enviar').
export function confirmar(mensagem, { textoCancelar } = {}) {
  const texto = String(mensagem ?? '')
  if (!enfileirar) return Promise.resolve(window.confirm(texto))
  return new Promise(resolver => enfileirar({ texto, confirmar: true, textoCancelar, resolver }))
}

// Substitui window.prompt(texto, valorInicial): devolve a string digitada, ou null se cancelar/Escape.
export function solicitarTexto(mensagem, { placeholder, valorInicial } = {}) {
  const texto = String(mensagem ?? '')
  if (!enfileirar) return Promise.resolve(window.prompt(texto, valorInicial))
  return new Promise(resolver => enfileirar({ texto, prompt: true, placeholder, valorInicial, resolver }))
}

export default function AvisoGlobal() {
  const [fila, setFila] = useState([])
  const [valorPrompt, setValorPrompt] = useState('')

  useEffect(() => {
    const original = window.alert
    enfileirar = (item) => setFila(f => [...f, item])
    window.alert = (mensagem) => enfileirar({ texto: String(mensagem ?? '') })
    return () => { window.alert = original; enfileirar = null }
  }, [])

  const atual = fila[0]
  const responder = (valor) => {
    atual?.resolver?.(valor)
    setFila(f => f.slice(1))
  }

  useEffect(() => {
    setValorPrompt(atual?.valorInicial || '')
  }, [atual])

  useEffect(() => {
    if (atual === undefined) return
    const tecla = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); responder(atual.prompt ? null : false) }
      else if (e.key === 'Enter' && !atual.confirmar && !atual.prompt) { e.preventDefault(); responder(true) }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [atual])

  if (atual === undefined) return null
  const destrutiva = atual.confirmar && ehDestrutiva(atual.texto)
  const tipo = atual.prompt ? 'prompt' : atual.confirmar ? (destrutiva ? 'confirmarDestrutiva' : 'confirmar') : tipoDaMensagem(atual.texto)
  const { icone: Icone, cor, fundo, titulo } = ESTILO[tipo]

  return createPortal(
    <div className="fixed inset-0 z-[1000] bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => responder(atual.prompt ? null : false)}>
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[440px] max-w-full overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-3 p-5">
          <div className={`shrink-0 p-2 rounded-full ${fundo}`}>
            <Icone className={`h-5 w-5 ${cor}`} />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-bold text-slate-900">{titulo}</h3>
            <p className="mt-1 text-sm text-slate-600 whitespace-pre-line break-words">{atual.texto}</p>
            {atual.prompt && (
              <input
                type="text"
                autoFocus
                value={valorPrompt}
                placeholder={atual.placeholder || ''}
                onChange={e => setValorPrompt(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); responder(valorPrompt) } }}
                className="mt-2 w-full px-3 py-2 border border-slate-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            )}
          </div>
          <button onClick={() => responder(atual.prompt ? null : false)} className="text-slate-400 hover:text-slate-600" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 bg-slate-50 border-t border-slate-100">
          {atual.prompt ? (
            <>
              <button onClick={() => responder(null)} className="px-4 py-1.5 rounded-md text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100">Cancelar</button>
              <button onClick={() => responder(valorPrompt)} className="px-5 py-1.5 rounded-md text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700">OK</button>
            </>
          ) : atual.confirmar ? (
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
