import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Settings, X, Loader2, Copy } from 'lucide-react'
import { computeWeekSchema, M_PERIODS, mesesSelecionados } from '../../utils/kpiPeriods'
import { fetchPesos } from '../../services/kpiService'
import { TotalPeso } from './PesoInput'

// Pesos MÊS A MÊS por ano nas Matrizes de KPIs DAF e Honda (26/12/2026, pedido do usuário).
// Na tabela o Peso é só leitura e fica dentro de cada mês (Meta | Real. | % Ating. | Peso | Contrib.); o cadastro é
// na engrenagem ao lado do título "Peso". Peso do período:
//   mês = o do mês · semana = o do mês da semana · trimestre/ano = média dos meses que têm peso.
// row.pesos = { m01: 0.3, … } (fração 0-1, vem do backend ou da tela); sem row.pesos, vale row.pesoObj (peso único).

const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const TRIMESTRES = { q1: ['m01', 'm02', 'm03'], q2: ['m04', 'm05', 'm06'], q3: ['m07', 'm08', 'm09'], q4: ['m10', 'm11', 'm12'], fy: M_PERIODS }
const _semanas = new Map()
const mesDaSemana = (s, year) => {
  const y = year || new Date().getFullYear()
  if (!_semanas.has(y)) _semanas.set(y, computeWeekSchema(y).WEEK_TO_MONTH)
  return _semanas.get(y)[s] || null
}

export function pesoDoPeriodo(row, p, year) {
  const pesos = row?.pesos
  if (!pesos || typeof pesos !== 'object') return typeof row?.pesoObj === 'number' ? row.pesoObj : null
  if (/^m\d\d$/.test(p)) return pesos[p] ?? null
  if (/^s\d\d$/.test(p)) { const m = mesDaSemana(p, year); return m ? pesos[m] ?? null : null }
  // Total selecionado: média dos meses marcados que têm peso (como trimestre/ano).
  const meses = p === 'sel' ? mesesSelecionados() : TRIMESTRES[p]
  if (!meses) return null
  const v = meses.map(m => pesos[m]).filter(x => typeof x === 'number')
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null
}

// Soma dos pesos do período em % (até 2 casas, para o Total da coluna Peso).
export const totalPesoPeriodo = (rows, p, year) => Math.round(rows.reduce((s, r) => s + (pesoDoPeriodo(r, p, year) ?? 0), 0) * 10000) / 100
// Peso em % com até 2 casas (Bloco 1 usa 2,5% / 1,25% desde 27/12/2026).
export const fmtPesoPct = (v) => (typeof v === 'number' && v > 0 ? `${(Math.round(v * 10000) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%` : '—')
// Campo da engrenagem: texto em % com vírgula ↔ número.
const numDoCampo = (v) => (v === '' || v == null ? null : Number(String(v).replace(',', '.')))
const campoDoPeso = (p) => (Math.round(p * 10000) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2, useGrouping: false })
const soma2 = (xs) => Math.round(xs.reduce((s, x) => s + (x || 0), 0) * 100) / 100

// Título "Peso" com a engrenagem (só para quem pode editar).
export function TituloPeso({ onAbrir, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`}>
      Peso
      {onAbrir && (
        <button type="button" onClick={onAbrir} title="Distribuição de Pesos"
          className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-blue-700">
          <Settings className="h-3 w-3" />
        </button>
      )}
    </span>
  )
}

/**
 * Janela de cadastro: indicadores × 12 meses do ano, em %.
 * linhas: [{ chave, tituloGerente, kpiId, nome, pesos, grupo? }] — pesos do ano em tela (fração) para não buscar de novo.
 *   grupo (opcional, ex.: Responsabilidade do Bloco 2): mesmo modelo da tabela da Matriz — grupo mesclado à esquerda e
 *   subtotal do grupo em cada mês (27/12/2026, pedido do usuário). Meses separados por linhas de divisão.
 * onSalvar(ano, linhasApi) → grava; linhasApi = [{ tituloGerente, kpiId, mes, peso }].
 * alvo: quanto a soma de cada mês deve fechar, em % (100; Bloco 1 - Corporativo = 20, 27/12/2026).
 * exato: a soma de cada mês tem de ser EXATAMENTE o alvo para salvar (nem mais, nem menos) — Bloco 1, travado no
 *   peso do Corporativo da aba Resultados (27/12/2026).
 */
export function PesosMesModal({ aberto, onFechar, titulo, bloco, linhas, year, onSalvar, totalUnico = true, alvo = 100, exato = false }) {
  const [ano, setAno] = useState(year)
  const [grade, setGrade] = useState({}) // chave → { m01: '30', … } (texto do campo, em %)
  const [original, setOriginal] = useState({})
  const [carregando, setCarregando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => { if (aberto) setAno(year) }, [aberto, year])

  // Ano da tela: usa o que já veio nas linhas; outro ano: busca no backend.
  useEffect(() => {
    if (!aberto) return undefined
    let vivo = true
    const montar = (pesosDe) => {
      const g = {}
      for (const l of linhas) {
        const p = pesosDe(l) || {}
        g[l.chave] = Object.fromEntries(M_PERIODS.map(m => [m, typeof p[m] === 'number' ? campoDoPeso(p[m]) : '']))
      }
      return g
    }
    setErro('')
    if (ano === year) { const g = montar(l => l.pesos); setGrade(g); setOriginal(g); return undefined }
    setCarregando(true)
    fetchPesos(bloco, ano).then(mapa => {
      if (!vivo) return
      const g = montar(l => mapa?.[`${l.tituloGerente}|${l.kpiId}`])
      setGrade(g); setOriginal(g)
    }).finally(() => { if (vivo) setCarregando(false) })
    return () => { vivo = false }
  }, [aberto, ano, year, bloco, linhas])

  const totais = useMemo(() => Object.fromEntries(M_PERIODS.map(m => [m,
    soma2(linhas.map(l => numDoCampo(grade[l.chave]?.[m]) || 0))])), [grade, linhas])
  const passou = totalUnico && M_PERIODS.some(m => totais[m] > alvo + 0.005)
  const mesesAcima = M_PERIODS.filter(m => totais[m] > alvo + 0.005)
  const mesesAbaixo = exato ? M_PERIODS.filter(m => totais[m] < alvo - 0.005) : []
  const travado = passou || mesesAbaixo.length > 0
  const nomesMeses = (ms) => ms.map(m => MESES_CURTOS[M_PERIODS.indexOf(m)]).join(', ')
  // Grupos consecutivos (na ordem das linhas); sem grupo = um bloco só, sem coluna de grupo.
  const comGrupo = linhas.some(l => l.grupo)
  const blocos = useMemo(() => {
    const out = []
    for (const l of linhas) {
      const ult = out[out.length - 1]
      if (ult && ult.grupo === (l.grupo || '')) ult.linhas.push(l)
      else out.push({ grupo: l.grupo || '', linhas: [l] })
    }
    return out
  }, [linhas])
  const somaGrupo = (ls, m) => soma2(ls.map(l => numDoCampo(grade[l.chave]?.[m]) || 0)).toLocaleString('pt-BR', { maximumFractionDigits: 2 })

  if (!aberto) return null

  const mudar = (chave, m, v) => {
    if (v !== '' && !/^\d{0,3}([.,]\d{0,2})?$/.test(v)) return // até 2 casas decimais
    setGrade(g => ({ ...g, [chave]: { ...g[chave], [m]: v } }))
  }
  // Repete o peso de cada indicador de um mês nos meses seguintes do ano.
  const repetirDe = (m) => {
    const i = M_PERIODS.indexOf(m)
    setGrade(g => Object.fromEntries(Object.entries(g).map(([k, meses]) => [k,
      { ...meses, ...Object.fromEntries(M_PERIODS.slice(i + 1).map(x => [x, meses[m]])) }])))
  }

  const salvar = async () => {
    const api = []
    for (const l of linhas) {
      for (const m of M_PERIODS) {
        const v = grade[l.chave]?.[m] ?? ''
        if (v === (original[l.chave]?.[m] ?? '')) continue
        const n = numDoCampo(v)
        if (n !== null && (Number.isNaN(n) || n < 0 || n > 100)) { setErro(`Peso inválido em ${l.nome} (${MESES_CURTOS[M_PERIODS.indexOf(m)]}).`); return }
        api.push({ tituloGerente: l.tituloGerente, kpiId: l.kpiId, mes: Number(m.slice(1)), peso: n === null ? null : Math.round(n * 100) / 10000 })
      }
    }
    if (!api.length) { onFechar(); return }
    setSalvando(true); setErro('')
    try {
      await onSalvar(ano, api)
      onFechar()
    } catch (e) {
      setErro(e?.message || 'Não foi possível gravar os pesos.')
    } finally {
      setSalvando(false)
    }
  }

  const anos = [year - 1, year, year + 1]
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={e => { if (e.target === e.currentTarget && !salvando) onFechar() }}>
      <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-3">
          <Settings className="h-4 w-4 text-blue-700" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-slate-800">Distribuição de Pesos</div>
            <div className="truncate text-[11px] text-slate-500">{titulo}</div>
          </div>
          <label className="flex items-center gap-1 text-[11px] text-slate-600">
            Ano
            <select value={ano} onChange={e => setAno(Number(e.target.value))} disabled={salvando}
              className="rounded-md border border-slate-300 px-1.5 py-1 text-xs">
              {anos.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
          <button type="button" onClick={onFechar} disabled={salvando} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-4 w-4" /></button>
        </div>

        <div className="flex-1 overflow-auto">
          {carregando ? (
            <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando pesos de {ano}…</div>
          ) : (
            <table className="w-full whitespace-nowrap text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50">
                <tr className="border-b-2 border-slate-300">
                  {comGrupo && <th className="sticky left-0 z-10 w-[130px] min-w-[130px] bg-slate-50 px-3 py-2 text-center font-medium text-slate-600">Área</th>}
                  <th className={`sticky ${comGrupo ? 'left-[130px]' : 'left-0'} z-10 bg-slate-50 px-3 py-2 text-left font-medium text-slate-600 border-r border-slate-200`}>Indicador</th>
                  {M_PERIODS.map((m, i) => (
                    <th key={m} className="border-l border-slate-200 px-1 py-2 text-center font-semibold text-blue-700">
                      <span className="inline-flex items-center gap-0.5">
                        {MESES_CURTOS[i]}
                        {i < 11 && (
                          <button type="button" onClick={() => repetirDe(m)} title={`Repetir os pesos de ${MESES_CURTOS[i]} nos meses seguintes`}
                            className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-blue-700"><Copy className="h-2.5 w-2.5" /></button>
                        )}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {blocos.map((b, bi) => (
                  <React.Fragment key={bi}>
                    {b.linhas.map((l, li) => (
                  <tr key={l.chave} className="border-b border-slate-100 hover:bg-slate-50">
                    {comGrupo && li === 0 && (
                      <td rowSpan={b.linhas.length + 1} className="sticky left-0 z-10 w-[130px] min-w-[130px] whitespace-normal border-r border-slate-200 bg-slate-100 px-2 py-1.5 text-center align-middle text-[11px] uppercase text-slate-600">{b.grupo}</td>
                    )}
                    <td className={`sticky ${comGrupo ? 'left-[130px]' : 'left-0'} max-w-[280px] truncate border-r border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700`} title={l.nome}>{l.nome}</td>
                    {M_PERIODS.map(m => (
                      <td key={m} className="border-l border-slate-100 px-1 py-1 text-center">
                        <span className="inline-flex items-center gap-0.5">
                          <input value={grade[l.chave]?.[m] ?? ''} onChange={e => mudar(l.chave, m, e.target.value)} inputMode="decimal" disabled={salvando}
                            className="w-12 rounded border border-slate-200 px-1 py-0.5 text-center text-xs focus:border-blue-400 focus:outline-none" />
                          <span className="text-[10px] text-slate-400">%</span>
                        </span>
                      </td>
                    ))}
                  </tr>
                    ))}
                    {comGrupo && (
                      <tr className="border-b-2 border-slate-300 bg-slate-50 font-semibold text-slate-700">
                        <td className="sticky left-[130px] z-10 border-r border-slate-200 bg-slate-50 px-3 py-1.5">Total {b.grupo}</td>
                        {M_PERIODS.map(m => <td key={m} className="border-l border-slate-200 px-1 py-1.5 text-center">{somaGrupo(b.linhas, m)}%</td>)}
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
              {totalUnico && (
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-slate-700">
                    <td colSpan={comGrupo ? 2 : 1} className="sticky left-0 z-10 border-r border-slate-200 bg-slate-50 px-3 py-2">Total</td>
                    {M_PERIODS.map(m => <td key={m} className="border-l border-slate-200 px-1 py-2 text-center"><TotalPeso total={totais[m]} alvo={alvo} /></td>)}
                  </tr>
                </tfoot>
              )}
            </table>
          )}
        </div>

        <div className="flex items-center gap-3 border-t border-slate-200 px-5 py-3">
          <span className="flex-1 text-[11px] text-slate-500">
            {erro ? <span className="font-semibold text-red-600">{erro}</span>
              : travado ? (
                <span className="font-semibold text-red-600">
                  {mesesAcima.length > 0 && <>Passou de {alvo}% em {nomesMeses(mesesAcima)}. </>}
                  {mesesAbaixo.length > 0 && <>Ficou abaixo de {alvo}% em {nomesMeses(mesesAbaixo)}. </>}
                  {exato ? `Cada mês precisa fechar exatamente ${alvo}% para salvar.` : 'Ajuste antes de salvar.'}
                </span>
              )
              : `A soma de cada mês deve fechar ${alvo}%. Aceita até 2 casas decimais (ex.: 2,5). Campo vazio = sem peso no mês.`}
          </span>
          <button type="button" onClick={onFechar} disabled={salvando} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">Cancelar</button>
          <button type="button" onClick={salvar} disabled={salvando || carregando || travado}
            className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
            {salvando && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Salvar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
