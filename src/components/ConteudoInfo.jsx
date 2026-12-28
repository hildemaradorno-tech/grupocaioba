import React from 'react'

/**
 * Conteúdo do botão ⓘ dos BIs (24/12/2026, pedido do usuário) — o mesmo formato em todos.
 * info = {
 *   formula, detalhe,           // fórmula em destaque e, se preciso, uma linha de apoio
 *   cards: [[card, oQue]],      // indicador, gráfico ou tabela: só de quais cards vêm os valores
 *   fonte,                      // relatórios (um por linha)
 *   colunas,                    // base de cálculo: "• coluna — o que é"; linha terminada em ":" = nome do relatório
 *   filtros: { fora: [], dentro: [] },
 * }
 */
const SECOES = [['fonte', 'Fonte'], ['filtros', 'Filtros e exclusões'], ['colunas', 'Base de cálculo']]
const LISTAS = [['fora', 'Não entram no cálculo', 'text-red-700', '✕'], ['dentro', 'Entram no cálculo', 'text-emerald-700', '✓']]
const Rotulo = ({ children }) => <p className="text-[10px] font-bold uppercase text-slate-500">{children}</p>

function Colunas({ texto }) {
  return (
    <div className="mt-0.5 space-y-0.5">
      {texto.split('\n').map((l, i) => {
        if (!l.startsWith('•')) return <p key={i} className={`font-semibold text-slate-600 ${i ? 'pt-1' : ''}`}>{l}</p>
        const [col, ...resto] = l.replace(/^•\s*/, '').split(' — ')
        return (
          <p key={i} className="leading-snug">
            {col.split(' / ').map((c, j) => <React.Fragment key={c}>{j > 0 && ' / '}<code className="font-mono text-[11px] font-semibold text-slate-900 bg-slate-100 rounded px-1">{c}</code></React.Fragment>)}
            {resto.length > 0 && <span> — {resto.join(' — ')}</span>}
          </p>
        )
      })}
    </div>
  )
}

export default function ConteudoInfo({ info }) {
  return (
    <div className="space-y-2">
      {info.formula && (
        <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1.5 leading-snug">
          <p className="font-semibold text-slate-900">{info.formula}</p>
          {info.detalhe && <p className="mt-1 text-slate-600 whitespace-pre-line">{info.detalhe}</p>}
        </div>
      )}
      {info.cards && (
        <div>
          <Rotulo>Valores dos cards</Rotulo>
          <ul className="mt-0.5 space-y-0.5">
            {info.cards.map(([card, oQue]) => <li key={card} className="leading-snug">• <b className="text-slate-900">{card}</b>{oQue && ` — ${oQue}`}</li>)}
          </ul>
        </div>
      )}
      {SECOES.filter(([k]) => info[k]).map(([k, rotulo]) => (
        <div key={k}>
          <Rotulo>{rotulo}</Rotulo>
          {k === 'colunas' ? <Colunas texto={info.colunas} />
            : k === 'fonte' ? <p className="leading-snug whitespace-pre-line break-words">{info.fonte}</p>
            : LISTAS.filter(([t]) => info.filtros[t]?.length).map(([t, nome, cor, sinal]) => (
              <div key={t} className="mt-0.5">
                <p className={`font-semibold ${cor}`}>{nome}:</p>
                <ul className="space-y-0.5">
                  {info.filtros[t].map(x => <li key={x} className="flex gap-1.5 leading-snug"><span className={`font-bold ${cor}`}>{sinal}</span><span>{x}</span></li>)}
                </ul>
              </div>
            ))}
        </div>
      ))}
    </div>
  )
}
