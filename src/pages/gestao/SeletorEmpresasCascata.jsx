import React, { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Building2 } from 'lucide-react'

// Seletor de empresas em cascata: Grupo Caiobá (todas) › agrupamento (dim_empresas.agrupamento_nome:
// Caiobá Trucks, Caiobá Motos, Outras Caiobá) › empresa. Clique = seleciona SÓ aquele item (empresa, agrupamento ou
// o grupo todo) e fecha; Ctrl + clique (⌘ no Mac) = soma/tira da seleção e mantém aberto.
// Empresas só visuais (empresa_visual = GRUPO CAIOBÁ, CAIOBÁ TRUCKS...) não entram.
const nome = (e) => e.empresa_fantasia || e.nome_empresa || ''

export default function SeletorEmpresasCascata({ empresas, value, onChange }) {
  const [aberto, setAberto] = useState(false)
  const [fechados, setFechados] = useState(() => new Set()) // agrupamentos recolhidos

  const reais = useMemo(() => empresas.filter(e => e.ativo !== false && !e.empresa_visual), [empresas])
  const grupos = useMemo(() => {
    const m = new Map()
    for (const e of reais) {
      const g = e.agrupamento_nome || 'Sem agrupamento'
      if (!m.has(g)) m.set(g, [])
      m.get(g).push(e)
    }
    for (const l of m.values()) l.sort((a, b) => nome(a).localeCompare(nome(b), 'pt-BR'))
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
  }, [reais])

  const marcados = new Set(value)
  const estado = (ids) => { const n = ids.filter(id => marcados.has(id)).length; return n === 0 ? 'nada' : n === ids.length ? 'tudo' : 'parte' }
  const alternarIds = (ids) => {
    const tudo = ids.every(id => marcados.has(id))
    const n = new Set(value)
    ids.forEach(id => tudo ? n.delete(id) : n.add(id))
    onChange([...n])
  }
  const clicar = (e, ids) => {
    e.preventDefault()
    if (e.ctrlKey || e.metaKey) { alternarIds(ids); return }
    onChange(ids)
    setAberto(false)
  }
  const todosIds = reais.map(e => e.id)
  // Usuário com empresas de um agrupamento só (ex.: só Caiobá Trucks): sem a linha "GRUPO CAIOBÁ"
  const umAgrupamento = grupos.length <= 1

  // Rótulo do botão: empresa única, agrupamento inteiro, grupo todo ou "N empresas".
  const rotulo = (() => {
    if (!value.length) return 'Selecione a empresa'
    if (value.length === todosIds.length && !umAgrupamento) return `Grupo Caiobá (${value.length} empresas)`
    if (value.length === 1) return nome(reais.find(e => e.id === value[0]) || {})
    const g = grupos.find(([, l]) => l.length === value.length && l.every(e => marcados.has(e.id)))
    return g ? `${g[0]} (${value.length} empresas)` : `${value.length} empresas`
  })()

  // Caixa só mostra o estado; o clique é tratado na linha inteira (clique / Ctrl + clique).
  const Caixa = ({ st }) => (
    <input type="checkbox" readOnly tabIndex={-1} className="w-3.5 h-3.5 pointer-events-none" checked={st === 'tudo'}
      ref={el => { if (el) el.indeterminate = st === 'parte' }} />
  )

  return (
    <div className="relative">
      <button type="button" onClick={() => setAberto(a => !a)}
        title="Clique numa empresa ou grupo para selecionar só ele. Segure Ctrl e clique para selecionar mais de um."
        className="flex items-center gap-2 min-w-[260px] text-xs p-2 border border-slate-200 rounded-md font-medium text-slate-800 bg-white hover:border-slate-300">
        <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
        <span className={`flex-1 text-left truncate ${value.length ? '' : 'text-slate-400'}`}>{rotulo}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
      </button>
      {aberto && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setAberto(false)} />
          <div className="absolute left-0 top-full mt-1 z-40 w-80 bg-white border border-slate-200 rounded-lg shadow-xl py-1 max-h-[70vh] overflow-y-auto">
            <p className="px-3 pt-1 pb-1.5 text-[10px] text-slate-400 border-b border-slate-100 mb-1">Clique seleciona só um · <strong>Ctrl + clique</strong> seleciona mais de um</p>
            {!umAgrupamento && (
              <div onClick={e => clicar(e, todosIds)} className="flex items-center gap-2 px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer select-none">
                <Caixa st={estado(todosIds)} />
                GRUPO CAIOBÁ
              </div>
            )}
            {grupos.map(([g, lista]) => {
              const ids = lista.map(e => e.id)
              const fechado = fechados.has(g)
              return (
                <div key={g}>
                  <div className={`flex items-center gap-1 ${umAgrupamento ? 'pl-2' : 'pl-5'} pr-3 py-1.5 hover:bg-slate-50`}>
                    <button type="button" onClick={() => setFechados(s => { const n = new Set(s); n.has(g) ? n.delete(g) : n.add(g); return n })}
                      className="p-0.5 rounded text-slate-400 hover:text-slate-700">
                      <ChevronRight className={`h-3 w-3 transition-transform ${fechado ? '' : 'rotate-90'}`} />
                    </button>
                    <div onClick={e => clicar(e, ids)} className="flex items-center gap-2 flex-1 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                      <Caixa st={estado(ids)} />
                      {g}
                    </div>
                  </div>
                  {!fechado && lista.map(e => (
                    <div key={e.id} onClick={ev => clicar(ev, [e.id])}
                      className={`flex items-center gap-2 ${umAgrupamento ? 'pl-9' : 'pl-12'} pr-3 py-1 cursor-pointer select-none ${marcados.has(e.id) ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}>
                      <Caixa st={marcados.has(e.id) ? 'tudo' : 'nada'} />
                      <span className="flex-1 text-xs text-slate-700 truncate">{nome(e)}</span>
                    </div>
                  ))}
                </div>
              )
            })}
            {value.length > 0 && (
              <div className="border-t border-slate-100 mt-1 pt-1 px-3 pb-1 flex justify-end">
                <button type="button" onClick={() => onChange([])} className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 hover:underline">Limpar seleção</button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
