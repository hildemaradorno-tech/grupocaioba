import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Plus, Pencil, Trash2, Loader2, Save, ChevronDown } from 'lucide-react'
import { apiService } from '../../services/api'
import { confirmar } from '../../components/AvisoGlobal'

// Engrenagem do BI Possibilidades (aba Tempo na Oficina): cadastro das regras do relógio
// "% dos veículos que saíram em até N dias" — por mês ou anual, para todas as empresas ou uma só (24/11/2026).

export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

// empresa_ids: várias empresas de uma vez (03/12/2026) — grava uma regra igual para cada; vazio = todas as empresas.
const novaRegra = () => ({ id: null, ano: new Date().getFullYear(), mes: '', empresa_ids: [], dias_limite: 7, meta_pct: 80, atencao_pct: 60, media_meta_dias: 7, media_atencao_dias: 10 })
const nomeDe = (e) => e.empresa_fantasia || e.nome_empresa_sistema || e.nome_empresa

// Seletor de várias empresas, agrupado por agrupamento (marcar o agrupamento marca todas dele). Nada marcado = Todas.
function SeletorEmpresasRegra({ empresas, valor, onChange, classe }) {
  const [aberto, setAberto] = useState(false)
  const sel = new Set(valor)
  const grupos = useMemo(() => {
    const m = new Map()
    for (const e of empresas) { const g = e.agrupamento_nome || 'Outras'; if (!m.has(g)) m.set(g, []); m.get(g).push(e) }
    for (const l of m.values()) l.sort((a, b) => nomeDe(a).localeCompare(nomeDe(b), 'pt-BR'))
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
  }, [empresas])
  const toggle = (id) => onChange(sel.has(id) ? valor.filter(x => x !== id) : [...valor, id])
  const toggleGrupo = (lista) => {
    const ids = lista.map(e => e.id)
    onChange(ids.every(id => sel.has(id)) ? valor.filter(id => !ids.includes(id)) : [...new Set([...valor, ...ids])])
  }
  const resumo = valor.length === 0 ? 'Todas as empresas'
    : valor.length === 1 ? nomeDe(empresas.find(e => e.id === valor[0]) || {}) || '1 empresa'
      : `${valor.length} empresas`
  return (
    <div className="relative">
      <button type="button" onClick={() => setAberto(a => !a)} className={`${classe} flex items-center justify-between gap-2 bg-white text-left`}>
        <span className="truncate">{resumo}</span><ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
      </button>
      {aberto && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setAberto(false)} />
          <div className="absolute z-20 mt-1 w-full min-w-[260px] max-h-[280px] overflow-y-auto rounded-md border border-slate-200 bg-white py-1 shadow-lg text-xs">
            <button type="button" onClick={() => onChange([])}
              className={`w-full px-3 py-1.5 text-left hover:bg-slate-50 font-semibold ${valor.length === 0 ? 'text-[#1a4d8f]' : 'text-slate-600'}`}>
              Todas as empresas
            </button>
            {grupos.map(([g, lista]) => {
              const marcadas = lista.filter(e => sel.has(e.id)).length
              return (
                <div key={g} className="border-t border-slate-100 mt-1 pt-1">
                  <label className="flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 cursor-pointer font-bold uppercase text-[11px] text-slate-600">
                    <input type="checkbox" className="h-3.5 w-3.5 accent-[#1a4d8f]" checked={marcadas === lista.length}
                      ref={el => { if (el) el.indeterminate = marcadas > 0 && marcadas < lista.length }} onChange={() => toggleGrupo(lista)} />
                    {g}
                  </label>
                  {lista.map(e => (
                    <label key={e.id} className="flex items-center gap-2 pl-8 pr-3 py-1.5 hover:bg-slate-50 cursor-pointer">
                      <input type="checkbox" className="h-3.5 w-3.5 accent-[#1a4d8f]" checked={sel.has(e.id)} onChange={() => toggle(e.id)} />
                      {nomeDe(e)}
                    </label>
                  ))}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

export default function TempoOficinaRegrasModal({ aberto, onFechar, empresas = [], onSalvo }) {
  const [regras, setRegras] = useState([])
  const [carregando, setCarregando] = useState(false)
  const [form, setForm] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState(null)

  const carregar = () => {
    setCarregando(true)
    apiService.getTempoOficinaRegras()
      .then(setRegras)
      .catch(e => setErro(e.message || String(e)))
      .finally(() => setCarregando(false))
  }
  useEffect(() => { if (aberto) { setErro(null); setForm(null); carregar() } }, [aberto])

  if (!aberto) return null

  const nomeEmpresa = (id) => {
    if (!id) return 'Todas as empresas'
    const e = empresas.find(x => x.id === id)
    return e ? (e.empresa_fantasia || e.nome_empresa_sistema || e.nome_empresa) : '(empresa)'
  }

  const salvar = async () => {
    const f = form
    const meta = Number(f.meta_pct), atencao = Number(f.atencao_pct), dias = Number(f.dias_limite)
    if (!f.ano || Number.isNaN(dias) || dias < 0) return setErro('Informe o ano e os dias.')
    if (Number.isNaN(meta) || Number.isNaN(atencao) || meta < 0 || meta > 100 || atencao < 0 || atencao > 100) return setErro('Os percentuais devem ficar entre 0 e 100.')
    if (atencao > meta) return setErro('O % de atenção (amarelo) não pode ser maior que a meta (verde).')
    const mMeta = Number(f.media_meta_dias), mAtencao = Number(f.media_atencao_dias)
    if (Number.isNaN(mMeta) || Number.isNaN(mAtencao) || mMeta < 0 || mAtencao < 0) return setErro('Informe os dias da Média (verde e amarelo).')
    if (mMeta > mAtencao) return setErro('Na Média, os dias do verde não podem ser maiores que os do amarelo.')
    // Uma regra por empresa marcada (nenhuma = todas). Já existindo regra no mesmo ano/período/empresa, ela é atualizada.
    // Na edição, se a empresa original saiu da seleção (ou mudou ano/período), a regra original é removida.
    const chave = (ano, mes, emp) => `${Number(ano)}|${mes ? Number(mes) : ''}|${emp || ''}`
    const alvos = (f.empresa_ids || []).length ? f.empresa_ids : [null]
    const chavesAlvo = new Set(alvos.map(emp => chave(f.ano, f.mes, emp)))
    const original = f.id ? regras.find(r => r.id === f.id) : null
    const chaveOriginal = original ? chave(original.ano, original.mes, original.empresa_id) : null
    const existentes = alvos.map(emp => regras.find(r => r.id !== f.id && chave(r.ano, r.mes, r.empresa_id) === chave(f.ano, f.mes, emp)) || null)
    const sobrescritas = existentes.filter(Boolean)
    if (sobrescritas.length && !await confirmar(`Já existe regra para ${sobrescritas.map(r => nomeEmpresa(r.empresa_id)).join(', ')} nesse ano/período. Substituir pelos valores desta?`)) return
    setSalvando(true); setErro(null)
    try {
      for (let i = 0; i < alvos.length; i++) {
        const emp = alvos[i]
        const id = original && chaveOriginal === chave(f.ano, f.mes, emp) ? original.id : (existentes[i]?.id || null)
        await apiService.salvarTempoOficinaRegra({ ...f, id, empresa_id: emp })
      }
      if (original && !chavesAlvo.has(chaveOriginal)) await apiService.excluirTempoOficinaRegra(original.id)
      setForm(null)
      carregar()
      onSalvo?.()
    } catch (e) { setErro(e.message || String(e)) }
    finally { setSalvando(false) }
  }

  const excluir = async (r) => {
    if (!await confirmar(`Excluir a regra de ${r.mes ? `${MESES[r.mes - 1]}/` : 'Anual '}${r.ano} — ${nomeEmpresa(r.empresa_id)}?`)) return
    try { await apiService.excluirTempoOficinaRegra(r.id); carregar(); onSalvo?.() }
    catch (e) { setErro(e.message || String(e)) }
  }

  const campo = 'h-8 w-full rounded-md border border-slate-300 px-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a4d8f]/30'
  const rotulo = 'text-[11px] font-semibold text-slate-600'

  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/50 p-4" onClick={onFechar}>
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-lg bg-white shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 bg-[#1a4d8f] rounded-t-lg">
          <div>
            <p className="text-sm font-bold text-white">Regras do Tempo na Oficina</p>
            <p className="text-[11px] text-white/80">Relógio: % dos veículos que saíram em até N dias (abertura → emissão da nota)</p>
          </div>
          <button type="button" onClick={onFechar} className="text-white/80 hover:text-white"><X className="h-4 w-4" /></button>
        </div>

        <div className="p-4 space-y-3">
          <p className="text-[11px] text-slate-500">
            A regra do mês tem prioridade sobre a anual. Marcando várias empresas, a mesma regra é gravada para cada uma.
            No BI vale a regra das empresas selecionadas (quando todas têm a mesma); senão vale a de todas as empresas.
            O mês usado é o da data final do filtro.
          </p>

          {erro && <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-700">{erro}</div>}

          {form ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-3">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label className={rotulo}>Ano</label>
                  <input type="number" value={form.ano} onChange={e => setForm(f => ({ ...f, ano: e.target.value }))} className={campo} />
                </div>
                <div>
                  <label className={rotulo}>Período</label>
                  <select value={form.mes || ''} onChange={e => setForm(f => ({ ...f, mes: e.target.value }))} className={campo}>
                    <option value="">Anual (todos os meses)</option>
                    {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                </div>
                <div>
                  <label className={rotulo}>Empresas</label>
                  <SeletorEmpresasRegra empresas={empresas} valor={form.empresa_ids || []} classe={campo}
                    onChange={ids => setForm(f => ({ ...f, empresa_ids: ids }))} />
                </div>
                <div>
                  <label className={rotulo}>Saída em até (dias)</label>
                  <input type="number" min="0" value={form.dias_limite} onChange={e => setForm(f => ({ ...f, dias_limite: e.target.value }))} className={campo} />
                </div>
                <div>
                  <label className={rotulo}><span className="inline-block h-2 w-2 rounded-full bg-[#0ca30c] mr-1" />Meta — verde a partir de (%)</label>
                  <input type="number" min="0" max="100" value={form.meta_pct} onChange={e => setForm(f => ({ ...f, meta_pct: e.target.value }))} className={campo} />
                </div>
                <div>
                  <label className={rotulo}><span className="inline-block h-2 w-2 rounded-full bg-[#fab219] mr-1" />Atenção — amarelo a partir de (%)</label>
                  <input type="number" min="0" max="100" value={form.atencao_pct} onChange={e => setForm(f => ({ ...f, atencao_pct: e.target.value }))} className={campo} />
                </div>
              </div>
              <p className="text-[11px] font-bold uppercase text-slate-600 pt-1">Relógio da Média de dias na oficina</p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label className={rotulo}><span className="inline-block h-2 w-2 rounded-full bg-[#0ca30c] mr-1" />Verde até (dias)</label>
                  <input type="number" min="0" step="0.5" value={form.media_meta_dias ?? ''} onChange={e => setForm(f => ({ ...f, media_meta_dias: e.target.value }))} className={campo} />
                </div>
                <div>
                  <label className={rotulo}><span className="inline-block h-2 w-2 rounded-full bg-[#fab219] mr-1" />Amarelo até (dias)</label>
                  <input type="number" min="0" step="0.5" value={form.media_atencao_dias ?? ''} onChange={e => setForm(f => ({ ...f, media_atencao_dias: e.target.value }))} className={campo} />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Média: até {form.media_meta_dias || 0} dias <strong className="text-[#0ca30c]">verde</strong>; até {form.media_atencao_dias || 0} dias <strong className="text-[#c98a00]">amarelo</strong>; acima, <strong className="text-[#d03b3b]">vermelho</strong>.
              </p>
              <p className="text-[11px] font-bold uppercase text-slate-600 pt-1">Relógio de saída no prazo</p>
              <p className="text-[11px] text-slate-500">
                Abaixo de {form.atencao_pct || 0}% fica <strong className="text-[#d03b3b]">vermelho</strong>; de {form.atencao_pct || 0}% até {form.meta_pct || 0}%, <strong className="text-[#c98a00]">amarelo</strong>; a partir de {form.meta_pct || 0}%, <strong className="text-[#0ca30c]">verde</strong>.
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => { setForm(null); setErro(null) }} className="h-8 px-3 rounded-md border border-slate-300 bg-white text-xs text-slate-600 hover:bg-slate-50">Cancelar</button>
                <button type="button" onClick={salvar} disabled={salvando}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[#1a4d8f] text-xs font-semibold text-white hover:brightness-110 disabled:opacity-60">
                  {salvando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Salvar
                </button>
              </div>
            </div>
          ) : (
            <div className="flex justify-end">
              <button type="button" onClick={() => { setErro(null); setForm(novaRegra()) }}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[#1a4d8f] text-xs font-semibold text-white hover:brightness-110">
                <Plus className="h-3.5 w-3.5" /> Nova regra
              </button>
            </div>
          )}

          <div className="rounded-lg border border-slate-200 overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="p-2 text-left font-semibold">Ano</th>
                  <th className="p-2 text-left font-semibold">Período</th>
                  <th className="p-2 text-left font-semibold">Empresa</th>
                  <th className="p-2 text-center font-semibold">Até (dias)</th>
                  <th className="p-2 text-center font-semibold">Verde ≥</th>
                  <th className="p-2 text-center font-semibold">Amarelo ≥</th>
                  <th className="p-2 text-center font-semibold">Média verde até</th>
                  <th className="p-2 text-center font-semibold">Média amarelo até</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {carregando ? (
                  <tr><td colSpan={9} className="p-4 text-center text-slate-400"><Loader2 className="inline h-4 w-4 animate-spin" /></td></tr>
                ) : regras.length === 0 ? (
                  <tr><td colSpan={9} className="p-4 text-center text-slate-400">Nenhuma regra cadastrada.</td></tr>
                ) : regras.map(r => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="p-2">{r.ano}</td>
                    <td className="p-2">{r.mes ? MESES[r.mes - 1] : 'Anual'}</td>
                    <td className="p-2">{nomeEmpresa(r.empresa_id)}</td>
                    <td className="p-2 text-center">{r.dias_limite}</td>
                    <td className="p-2 text-center text-[#0ca30c] font-semibold">{Number(r.meta_pct)}%</td>
                    <td className="p-2 text-center text-[#c98a00] font-semibold">{Number(r.atencao_pct)}%</td>
                    <td className="p-2 text-center text-[#0ca30c] font-semibold">{r.media_meta_dias != null ? `${Number(r.media_meta_dias)}d` : '—'}</td>
                    <td className="p-2 text-center text-[#c98a00] font-semibold">{r.media_atencao_dias != null ? `${Number(r.media_atencao_dias)}d` : '—'}</td>
                    <td className="p-2 text-right whitespace-nowrap">
                      <button type="button" title="Editar" onClick={() => { setErro(null); setForm({ ...r, mes: r.mes || '', empresa_ids: r.empresa_id ? [r.empresa_id] : [] }) }}
                        className="p-1 text-slate-500 hover:text-[#1a4d8f]"><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" title="Excluir" onClick={() => excluir(r)}
                        className="p-1 text-slate-500 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
