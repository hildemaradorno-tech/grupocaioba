import React, { useEffect, useMemo, useState } from 'react'
import { X, ListChecks, Search, AlertTriangle, Loader2 } from 'lucide-react'
import { fmtBRL } from '../utils/comissoesFormat'

// Conferência de pagamentos retroativos (política com "Conferir pagamentos retroativos: N meses").
// Cada item de `retroativos` é um mês anterior já processado, relido no cálculo do mês atual:
//   { mes: 'YYYY-MM', basePaga, baseHoje, diferenca, comissao, titulosConhecidos, colunas,
//     novos: [linha], descontados: [linha], alterados: [{ linha, valorAnterior }], titulosApurados }
// linha = [identificador, ...colunas de detalhe, valor] (mesma ordem de `colunas` + valor no fim).
// `titulos` = { colunas, linhas } — os títulos que formaram a base do mês atual.

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
export const rotuloMes = (ym) => {
  if (!ym) return ''
  const [y, m] = ym.split('-').map(Number)
  return `${MESES[m - 1]}/${y}`
}
const num = (v) => Number(v) || 0
const valorLinha = (l) => num(l?.[l.length - 1])
const fmtCelula = (v) => {
  if (v == null || v === '') return ''
  const s = String(v)
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10).split('-').reverse().join('/') : s
}

export const temConferencia = (r) => (Array.isArray(r?.retroativos) && r.retroativos.length > 0) || !!r?.titulos?.linhas

// Quadro "Conferência dos meses anteriores" — vai dentro do modal Base de Cálculo.
export function ResumoRetroativos({ retroativos, retroTotal, valorComissao, onVerTitulos, temTitulos }) {
  const lista = Array.isArray(retroativos) ? retroativos : []
  if (lista.length === 0 && !temTitulos) return null
  const comissaoMes = num(valorComissao) - num(retroTotal)
  return (
    <div className="rounded-md border border-violet-200 overflow-hidden">
      <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-violet-50 border-b border-violet-100">
        <span className="text-[10px] font-bold text-violet-700 uppercase tracking-wide">Conferência dos meses anteriores</span>
        {onVerTitulos && (
          <button type="button" onClick={onVerTitulos}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 hover:text-violet-900">
            <ListChecks className="h-3.5 w-3.5" /> Ver títulos
          </button>
        )}
      </div>
      {lista.length === 0 ? (
        <p className="px-3 py-2 text-[11px] text-slate-500">Conferido ao clicar em Calcular — aparece aqui depois do cálculo (só meses anteriores já processados).</p>
      ) : (
        <table className="w-full text-[11px]">
          <thead>
            <tr className="text-slate-400 text-[10px] uppercase tracking-wide">
              <th className="px-3 py-1 text-left font-semibold">Mês</th>
              <th className="px-2 py-1 text-right font-semibold">Base paga</th>
              <th className="px-2 py-1 text-right font-semibold">Apurado hoje</th>
              <th className="px-2 py-1 text-right font-semibold">Diferença</th>
              <th className="px-3 py-1 text-right font-semibold">Comissão</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lista.map(e => (
              <tr key={e.mes}>
                <td className="px-3 py-1 font-semibold text-slate-700">{rotuloMes(e.mes)}</td>
                <td className="px-2 py-1 text-right font-mono text-slate-600">{fmtBRL(num(e.basePaga))}</td>
                <td className="px-2 py-1 text-right font-mono text-slate-600">{fmtBRL(num(e.baseHoje))}</td>
                <td className={`px-2 py-1 text-right font-mono font-semibold ${num(e.diferenca) > 0 ? 'text-emerald-600' : num(e.diferenca) < 0 ? 'text-rose-600' : 'text-slate-400'}`}>{fmtBRL(num(e.diferenca))}</td>
                <td className={`px-3 py-1 text-right font-mono font-semibold ${num(e.comissao) > 0 ? 'text-emerald-600' : num(e.comissao) < 0 ? 'text-rose-600' : 'text-slate-400'}`}>{fmtBRL(num(e.comissao))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-violet-100 bg-violet-50/50">
            <tr className="font-semibold">
              <td colSpan={4} className="px-3 py-1 text-slate-600">Comissão do mês</td>
              <td className="px-3 py-1 text-right font-mono text-slate-700">{fmtBRL(comissaoMes)}</td>
            </tr>
            <tr className="font-semibold">
              <td colSpan={4} className="px-3 py-1 text-slate-600">{num(retroTotal) < 0 ? 'Desconto' : 'Complemento'} dos meses anteriores</td>
              <td className={`px-3 py-1 text-right font-mono ${num(retroTotal) < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>{fmtBRL(num(retroTotal))}</td>
            </tr>
          </tfoot>
        </table>
      )}
    </div>
  )
}

const ABAS = [
  { key: 'mes', label: 'Pagos no mês' },
  { key: 'retro', label: 'Pagos retroativos' },
  { key: 'desc', label: 'Descontados' },
]

// Modal com os títulos: pagos no mês, pagos com data retroativa (meses anteriores) e descontados.
// carregarTitulos (opcional): lê os títulos do mês direto do arquivo quando o cálculo salvo não
// guardou a lista (meses calculados antes da conferência de retroativos existir).
export function TitulosComissaoModal({ titulo, subtitulo, titulos: titulosSalvos, retroativos, onFechar, carregarTitulos }) {
  const [aba, setAba] = useState('mes')
  const [busca, setBusca] = useState('')
  const [titulosVivos, setTitulosVivos] = useState(null)
  const [carregando, setCarregando] = useState(false)
  const [erroCarga, setErroCarga] = useState(null)
  const lista = Array.isArray(retroativos) ? retroativos : []
  const lidosDoArquivo = !titulosSalvos?.linhas && !!carregarTitulos
  useEffect(() => {
    if (!lidosDoArquivo) return
    let ativo = true
    setCarregando(true)
    carregarTitulos()
      .then(t => { if (ativo) setTitulosVivos(t) })
      .catch(err => { if (ativo) setErroCarga(err.message || String(err)) })
      .finally(() => { if (ativo) setCarregando(false) })
    return () => { ativo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const titulos = titulosSalvos?.linhas ? titulosSalvos : titulosVivos

  const colunas = titulos?.colunas || lista.find(e => e.colunas)?.colunas || []
  const grupos = useMemo(() => {
    const mes = (titulos?.linhas || []).map(l => ({ linha: l, valor: valorLinha(l) }))
    const retro = []
    const desc = []
    for (const e of lista) {
      for (const l of e.novos || []) retro.push({ mes: e.mes, linha: l, valor: valorLinha(l) })
      for (const l of e.descontados || []) desc.push({ mes: e.mes, linha: l, valor: -valorLinha(l), obs: 'Saiu do arquivo' })
      for (const a of e.alterados || []) {
        const dif = valorLinha(a.linha) - num(a.valorAnterior)
        const item = { mes: e.mes, linha: a.linha, valor: dif, obs: `Valor alterado: ${fmtBRL(num(a.valorAnterior))} → ${fmtBRL(valorLinha(a.linha))}` }
        if (dif >= 0) retro.push(item); else desc.push(item)
      }
    }
    return { mes, retro, desc }
  }, [titulos, lista])

  const mesesSemTitulos = lista.filter(e => !e.titulosConhecidos && Math.abs(num(e.diferenca)) >= 0.01)
  const comMes = aba !== 'mes'
  const filtrados = useMemo(() => {
    const t = busca.trim().toLowerCase()
    const base = grupos[aba] || []
    if (!t) return base
    return base.filter(it => it.linha.some(v => String(v ?? '').toLowerCase().includes(t)) || (it.obs || '').toLowerCase().includes(t))
  }, [grupos, aba, busca])
  const total = filtrados.reduce((s, it) => s + it.valor, 0)

  return (
    <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[60] p-4" onClick={onFechar}>
      <div className="bg-white rounded-xl border border-slate-200 w-full max-w-[1200px] max-h-[88vh] shadow-2xl flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-4 px-5 py-3 border-b border-slate-100 bg-slate-50 shrink-0">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2"><ListChecks className="h-4 w-4 text-violet-600" /> {titulo || 'Títulos da comissão'}</h3>
            {subtitulo && <p className="text-[11px] text-slate-400 mt-0.5">{subtitulo}</p>}
          </div>
          <button onClick={onFechar} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-3 shrink-0">
          <div className="flex gap-1">
            {ABAS.map(a => (
              <button key={a.key} type="button" onClick={() => setAba(a.key)}
                className={`px-3 py-1.5 rounded-md text-[11px] font-semibold border transition-colors ${aba === a.key ? 'bg-violet-600 border-violet-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                {a.label} <span className={aba === a.key ? 'text-violet-100' : 'text-slate-400'}>({grupos[a.key].length})</span>
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar título, cliente..."
              className="pl-7 pr-2 py-1.5 text-xs border border-slate-200 rounded-md w-64" />
          </div>
        </div>
        {aba === 'mes' && lidosDoArquivo && !carregando && !erroCarga && (
          <p className="mx-5 mt-2 text-[11px] text-sky-700 bg-sky-50 border border-sky-200 rounded-md px-3 py-1.5">
            Títulos lidos do arquivo agora (o cálculo salvo não guardou a lista). Se algum título foi lançado depois do pagamento, ele aparece aqui e vai para "Pagos retroativos" no próximo Calcular.
          </p>
        )}
        {aba !== 'mes' && mesesSemTitulos.length > 0 && (
          <div className="mx-5 mt-2 flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 text-amber-700 text-[11px]">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>
              {mesesSemTitulos.map(e => `${rotuloMes(e.mes)} (${fmtBRL(num(e.diferenca))})`).join(', ')}: o cálculo pago não guardou os títulos,
              então a diferença foi apurada pelo total e não dá para listar título a título neste mês. A partir de agora os títulos ficam guardados.
            </span>
          </div>
        )}
        <div className="p-5 pt-3 overflow-auto">
          {aba === 'mes' && carregando ? (
            <p className="text-xs text-slate-500 flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Lendo os títulos do arquivo...</p>
          ) : aba === 'mes' && erroCarga ? (
            <p className="text-xs text-rose-600">Erro ao ler os títulos: {erroCarga}</p>
          ) : filtrados.length === 0 ? (
            <p className="text-xs text-slate-400">
              {aba === 'mes' ? (titulos?.linhas ? 'Nenhum título.' : 'Os títulos deste cálculo não foram guardados — calcule de novo para ver.')
                : lista.length === 0 ? 'A conferência dos meses anteriores é feita ao clicar em Calcular — os títulos pagos com data retroativa e os descontados aparecem aqui depois disso.'
                : aba === 'retro' ? 'Nenhum título pago com data retroativa.' : 'Nenhum título descontado.'}
            </p>
          ) : (
            <table className="w-full text-[11px]">
              <thead className="sticky top-0 bg-white">
                <tr className="text-slate-400 text-[10px] uppercase tracking-wide border-b border-slate-200">
                  {comMes && <th className="px-2 py-1.5 text-left font-semibold">Mês</th>}
                  {colunas.map(c => <th key={c} className="px-2 py-1.5 text-left font-semibold whitespace-nowrap">{c}</th>)}
                  {comMes && <th className="px-2 py-1.5 text-left font-semibold">Observação</th>}
                  <th className="px-2 py-1.5 text-right font-semibold">Valor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtrados.map((it, i) => (
                  <tr key={i} className="hover:bg-slate-50">
                    {comMes && <td className="px-2 py-1 font-semibold text-slate-700 whitespace-nowrap">{rotuloMes(it.mes)}</td>}
                    {colunas.map((c, ci) => <td key={c} className="px-2 py-1 text-slate-600 whitespace-nowrap">{fmtCelula(it.linha[ci])}</td>)}
                    {comMes && <td className="px-2 py-1 text-slate-500">{it.obs || ''}</td>}
                    <td className={`px-2 py-1 text-right font-mono font-semibold ${it.valor < 0 ? 'text-rose-600' : 'text-slate-700'}`}>{fmtBRL(it.valor)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 font-bold">
                  <td colSpan={colunas.length + (comMes ? 2 : 0)} className="px-2 py-1.5 text-slate-700">Total ({filtrados.length} título{filtrados.length === 1 ? '' : 's'})</td>
                  <td className={`px-2 py-1.5 text-right font-mono ${total < 0 ? 'text-rose-600' : 'text-slate-800'}`}>{fmtBRL(total)}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
