import React, { useEffect, useState } from 'react'
import { X } from 'lucide-react'

export const inputCls = 'w-full text-xs p-2 border border-slate-200 rounded-md bg-white font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500'
export const comboCls = 'w-full flex items-center justify-between gap-2 p-2 border border-slate-200 rounded-md bg-white text-xs font-medium'
export const thCls = 'p-3 whitespace-nowrap'
export const theadCls = 'bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-semibold uppercase tracking-wide'

export const Campo = ({ label, children, className = '' }) => (
  <label className={`flex flex-col gap-1 ${className}`}>
    <span className="text-[11px] font-bold text-slate-500">{label}</span>
    {children}
  </label>
)

export const Selo = ({ info }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${info?.cor || ''}`}>{info?.label}</span>
)

// cor = classes de fundo, borda, texto e contorno (ring) do cartão; o contorno só aparece quando ele está filtrando
export const Cartao = ({ label, valor, cor, ativo, onClick }) => (
  <button type="button" onClick={onClick}
    aria-pressed={ativo} className={`text-left border rounded-lg px-4 py-3 shadow-sm hover:shadow-md transition-shadow ${cor} ${ativo ? 'ring-2' : ''}`}>
    <div className="text-[11px] font-semibold">{label}</div>
    <div className="text-base font-bold">{valor}</div>
  </button>
)

// onSalvar ausente = janela só de consulta. acoes = botões extras no rodapé.
export function Janela({ titulo, largura = 'w-[560px]', onFechar, onSalvar, salvando, textoSalvar = 'Salvar', acoes, children }) {
  return (
    <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <form onSubmit={e => { e.preventDefault(); if (!salvando) onSalvar?.() }}
        className={`bg-white rounded-lg border border-slate-200 ${largura} max-w-full max-h-[92vh] shadow-xl overflow-hidden flex flex-col`}>
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
          <h3 className="text-sm font-bold text-slate-900">{titulo}</h3>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
        <div className="flex justify-end gap-2 p-3 bg-slate-50 border-t border-slate-100">
          <button type="button" onClick={onFechar} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60">{onSalvar ? 'Cancelar' : 'Fechar'}</button>
          {acoes}
          {onSalvar && (
            <button type="submit" disabled={salvando} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm disabled:opacity-50">
              {salvando ? 'Salvando...' : textoSalvar}
            </button>
          )}
        </div>
      </form>
    </div>
  )
}

// Documento aberto na própria janela para conferir: PDF no visualizador do navegador, JPG/PNG como imagem
export function VerDocumento({ link, titulo }) {
  if (!link?.url) return null
  return (
    <>
      <a href={link.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline">Abrir em outra aba</a>
      {link.tipo?.startsWith('image/')
        ? <div className="h-[60vh] overflow-auto border border-slate-200 rounded-md bg-slate-50 flex items-start justify-center"><img src={link.url} alt={titulo} className="block max-w-full" /></div>
        : <iframe title={titulo} src={link.url} className="w-full h-[60vh] border border-slate-200 rounded-md" />}
    </>
  )
}

// Prévia do arquivo escolhido, antes de enviar (PDF no visualizador do navegador, JPG/PNG como imagem)
export function PreviaArquivo({ arquivo, className = '' }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!arquivo) return setUrl('')
    const u = URL.createObjectURL(arquivo)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [arquivo])
  if (!url) return null
  const imagem = arquivo.type.startsWith('image/') || /\.(jpe?g|png)$/i.test(arquivo.name)
  return (
    <div className={className}>
      {imagem
        ? <div className="h-[50vh] overflow-auto border border-slate-200 rounded-md bg-slate-50 flex items-start justify-center"><img src={url} alt={arquivo.name} className="block max-w-full" /></div>
        : <iframe title={arquivo.name} src={url} className="w-full h-[50vh] border border-slate-200 rounded-md" />}
    </div>
  )
}
