import React, { useState } from 'react'
import { Keyboard, Table2 } from 'lucide-react'
import KmLancar from './KmLancar'
import KmTabela from './KmTabela'

// Aba KM (15/12/2026): dois modos — Lançar Leitura KM (uma data para vários veículos, formato anterior) e
// Histórico KM (modelo da planilha "Frota Própria": ano × meses, leitura e KM rodado, também editável). Lembra o último modo usado.
const MODOS = [
  { id: 'lancar', label: 'Lançar Leitura KM', icon: Keyboard },
  { id: 'tabela', label: 'Histórico KM', icon: Table2 },
]
const GUARDA = 'frota.km.modo'

export default function KmAba(props) {
  const [modo, setModoEstado] = useState(() => (localStorage.getItem(GUARDA) === 'tabela' ? 'tabela' : 'lancar'))
  const setModo = (m) => { setModoEstado(m); localStorage.setItem(GUARDA, m) }
  // o seletor de modo vai na mesma linha dos controles de cada modo (data/ano e Gravar)
  const seletor = (
      <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 shadow-sm">
        {MODOS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" onClick={() => setModo(id)} aria-pressed={modo === id}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-[11px] font-semibold ${modo === id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>
  )
  return modo === 'tabela' ? <KmTabela {...props} seletor={seletor} /> : <KmLancar {...props} seletor={seletor} />
}
