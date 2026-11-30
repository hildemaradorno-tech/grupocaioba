import React, { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'

// ── Seletor de dimensão de escopo (Cálculo de Comissões) — Todos ou Individual ────────────

// `nivelPorValor`/`onNivelChange`/`onToggleResponsavel` são opcionais e só usados na instância
// de Setor — quando presentes, cada opção MARCADA (ou todas, no modo "Todos") ganha um seletor Editar/Visualizar +
// checkbox Responsável ao lado (nível de acesso extra, some-se às Ações já existentes; ver
// `setorSoVisualizacao` em utils/permissoesComissao.js).
export default function SeletorDimensaoComissao({ label, escopo, opcoes, disabled, onModoChange, onToggleValor, onSelecionarTodos, onLimpar, nivelPorValor, onNivelChange, onToggleResponsavel }) {
  const modo = escopo?.modo || 'TODOS'
  const valores = escopo?.valores || new Set()
  // Com nível (instância de Setor), "Todos" também lista as opções — todas liberadas, sem
  // checkbox, só pra escolher Editar/Visualizar/Responsável em cada uma.
  const modoTodos = modo === 'TODOS' && !!onNivelChange
  // Lista de opções recolhida por padrão quando marcado Individual — evita que a tela de
  // Permissões de Acesso fique enorme quando há muitos departamentos/setores/cargos.
  const [expandido, setExpandido] = useState(false)
  return (
    <div className="py-3">
      <div className="flex items-center justify-between gap-3 mb-2">
        <span className="text-sm font-semibold text-slate-800">{label}</span>
        <div className={`inline-flex rounded-md border border-slate-200 overflow-hidden text-xs font-semibold ${disabled ? 'opacity-50' : ''}`}>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onModoChange('TODOS')}
            className={`px-2.5 py-1 transition-colors ${modo === 'TODOS' ? 'bg-blue-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
          >
            Todos
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onModoChange('INDIVIDUAL')}
            className={`px-2.5 py-1 border-l border-slate-200 transition-colors ${modo === 'INDIVIDUAL' ? 'bg-blue-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
          >
            Individual
          </button>
        </div>
      </div>
      {(modo === 'INDIVIDUAL' || onNivelChange) && !disabled && (
        <>
          {opcoes.length > 0 && (
            <div className="flex items-center gap-2 mb-1.5">
              <button
                type="button"
                onClick={() => setExpandido(v => !v)}
                className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-700"
              >
                {expandido ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                {expandido ? 'Recolher' : 'Expandir'}
              </button>
              {modoTodos ? (
                <span className="text-[11px] text-slate-400">Todos liberados — escolha Editar/Visualizar em cada um</span>
              ) : (
                <>
                  <span className="text-slate-300">|</span>
                  <button type="button" onClick={onSelecionarTodos} className="text-[11px] text-blue-600 hover:underline">Selecionar todos</button>
                  <span className="text-slate-300">|</span>
                  <button type="button" onClick={onLimpar} className="text-[11px] text-slate-500 hover:underline">Desmarcar todos</button>
                  <span className="ml-auto text-[11px] text-slate-400">{valores.size}/{opcoes.length}</span>
                </>
              )}
            </div>
          )}
          {(expandido || opcoes.length === 0) && (
          <div className="flex flex-col gap-0.5">
            {opcoes.length === 0 ? (
              <p className="text-xs text-slate-400 py-1">Nenhuma opção cadastrada.</p>
            ) : opcoes.map(op => {
              const marcado = modoTodos || valores.has(op.valor)
              const nivel = nivelPorValor?.[op.valor]?.nivel_acesso === 'visualizar' ? 'visualizar' : 'editar'
              const responsavel = !!nivelPorValor?.[op.valor]?.responsavel
              return (
                <div key={op.valor} className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-slate-50">
                  {modoTodos ? (
                    <span className="text-xs truncate min-w-0 pl-1">{op.label}</span>
                  ) : (
                    <label className="flex items-center gap-1.5 text-xs cursor-pointer select-none min-w-0">
                      <input
                        type="checkbox"
                        checked={marcado}
                        onChange={() => onToggleValor(op.valor)}
                        className="w-3 h-3 rounded accent-blue-600 shrink-0"
                      />
                      <span className="truncate">{op.label}</span>
                    </label>
                  )}
                  {marcado && onNivelChange && (
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex rounded-md border border-slate-200 overflow-hidden text-[10px] font-semibold">
                        <button
                          type="button"
                          onClick={() => onNivelChange(op.valor, 'editar')}
                          className={`px-1.5 py-0.5 transition-colors ${nivel === 'editar' ? 'bg-blue-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => onNivelChange(op.valor, 'visualizar')}
                          className={`px-1.5 py-0.5 border-l border-slate-200 transition-colors ${nivel === 'visualizar' ? 'bg-amber-500 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}
                        >
                          Visualizar
                        </button>
                      </div>
                      <label className="flex items-center gap-1 text-[10px] text-slate-500 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={responsavel}
                          onChange={() => onToggleResponsavel(op.valor)}
                          className="w-3 h-3 rounded accent-indigo-600 shrink-0"
                        />
                        Responsável
                      </label>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          )}
        </>
      )}
    </div>
  )
}
