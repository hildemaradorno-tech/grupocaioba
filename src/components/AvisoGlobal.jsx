import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react'

// Troca o alert() do navegador ("localhost:3000 says") por uma janela no visual do portal (30/11/2026).
// Vale para todas as telas: qualquer alert(...) do sistema passa a abrir aqui. As mensagens chegam numa
// fila e aparecem uma de cada vez. O tipo (erro / sucesso / aviso) é deduzido do texto.
function tipoDaMensagem(texto) {
  const t = texto.toLowerCase()
  if (/\berro\b|falh|não foi possível|nao foi possivel|inválid|invalid/.test(t)) return 'erro'
  if (/atenção|atencao|aviso|não |nao |sem permiss|obrigat/.test(t)) return 'aviso'
  if (/sucesso|salv|enviad|atualizad|criad|conclu|gravad|importad|em dia|confirmad/.test(t)) return 'sucesso'
  return 'info'
}

const ESTILO = {
  erro: { icone: AlertTriangle, cor: 'text-red-600', fundo: 'bg-red-50', titulo: 'Não foi possível concluir' },
  aviso: { icone: AlertTriangle, cor: 'text-amber-600', fundo: 'bg-amber-50', titulo: 'Atenção' },
  sucesso: { icone: CheckCircle2, cor: 'text-emerald-600', fundo: 'bg-emerald-50', titulo: 'Tudo certo' },
  info: { icone: Info, cor: 'text-blue-600', fundo: 'bg-blue-50', titulo: 'Aviso' },
}

export default function AvisoGlobal() {
  const [fila, setFila] = useState([])

  useEffect(() => {
    const original = window.alert
    window.alert = (mensagem) => setFila(f => [...f, String(mensagem ?? '')])
    return () => { window.alert = original }
  }, [])

  const atual = fila[0]
  const fechar = () => setFila(f => f.slice(1))

  useEffect(() => {
    if (atual === undefined) return
    const tecla = (e) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); fechar() } }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [atual])

  if (atual === undefined) return null
  const tipo = tipoDaMensagem(atual)
  const { icone: Icone, cor, fundo, titulo } = ESTILO[tipo]

  return createPortal(
    <div className="fixed inset-0 z-[1000] bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={fechar}>
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[440px] max-w-full overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-3 p-5">
          <div className={`shrink-0 p-2 rounded-full ${fundo}`}>
            <Icone className={`h-5 w-5 ${cor}`} />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-bold text-slate-900">{titulo}</h3>
            <p className="mt-1 text-sm text-slate-600 whitespace-pre-line break-words">{atual}</p>
          </div>
          <button onClick={fechar} className="text-slate-400 hover:text-slate-600" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex justify-end px-5 py-3 bg-slate-50 border-t border-slate-100">
          <button autoFocus onClick={fechar} className="px-5 py-1.5 rounded-md text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700">OK</button>
        </div>
      </div>
    </div>,
    document.body
  )
}
