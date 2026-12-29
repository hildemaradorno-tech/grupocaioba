import React, { useEffect, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { confirmar } from '../../components/AvisoGlobal'
import { CampoDaf, JanelaDaf, btnClaro, inputDaf } from '../armazenamento/ArmazenamentoUI'
import { MODOS, TIPOS, lerConfig, salvarConfig } from './entradaService'

// Engrenagem: conferências (ligada / obrigatória), condições extras, robôs por sistema e data inicial
export default function ConfigModal({ onFechar, aoSalvar }) {
  const [c, setC] = useState(null)
  const [inicial, setInicial] = useState(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  useEffect(() => { lerConfig().then(x => { setC(x); setInicial(x) }).catch(e => setErro(e.message)) }, [])
  const conf = (k, campo, v) => setC(x => ({ ...x, conferencias: { ...x.conferencias, [k]: { ...x.conferencias[k], [campo]: v } } }))
  const cond = (i, m) => setC(x => ({ ...x, condicoes: x.condicoes.map((y, n) => (n === i ? { ...y, ...m } : y)) }))
  const robo = (s, m) => setC(x => ({ ...x, robos: { ...x.robos, [s]: { ...x.robos[s], ...m } } }))
  const salvar = async () => {
    const ligando = Object.entries(c.robos).filter(([s, r]) => r.modo === 'automatico' && inicial.robos[s]?.modo !== 'automatico').map(([s]) => s)
    if (ligando.length && !(await confirmar(`Ligar o modo Automático em ${ligando.join(' e ')}? Todo documento conciliado, inclusive os que já estão na fila, será lançado pelo robô sem aprovação.`))) return
    if (c.data_inicio < inicial.data_inicio && !(await confirmar('A data inicial ficou mais antiga. Os documentos desde essa data entram no quadro nas próximas leituras. Continuar?'))) return
    setSalvando(true)
    try { await salvarConfig(c); aoSalvar() } catch (e) { alert(`Erro ao salvar: ${e.message}`) } finally { setSalvando(false) }
  }
  if (!c) return <JanelaDaf titulo="Configurar conferências e robôs" onFechar={onFechar}><p className="text-xs text-slate-500">{erro ? `Erro: ${erro}` : 'Carregando…'}</p></JanelaDaf>
  return (
    <JanelaDaf titulo="Configurar conferências e robôs" largura="max-w-4xl" onFechar={onFechar} onSalvar={salvar} salvando={salvando}>
      <div className="space-y-6 text-xs">
        <section>
          <h4 className="font-bold text-slate-700 mb-2">Conferências</h4>
          <p className="text-slate-600 mb-2">Obrigatória segura o documento em Divergência quando não passa ou não tem fonte. Informativa só mostra o resultado.</p>
          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
            {Object.entries(c.conferencias).map(([k, v]) => (
              <div key={k} className="flex flex-wrap items-center gap-4 px-3 py-2"><span className="flex-1 font-semibold min-w-40">{v.nome}</span>
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={v.ativa} onChange={e => conf(k, 'ativa', e.target.checked)} /> Ligada</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" disabled={!v.ativa} checked={v.obrigatoria} onChange={e => conf(k, 'obrigatoria', e.target.checked)} /> Obrigatória</label></div>
            ))}
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between mb-2"><h4 className="font-bold text-slate-700">Condições extras</h4>
            <button type="button" className={btnClaro} onClick={() => setC(x => ({ ...x, condicoes: [...x.condicoes, { nome: '', ativa: true, obrigatoria: true, tipos: [], campo: 'valor_total', operador: 'menor_igual', valor: '' }] }))}><Plus className="h-3.5 w-3.5" /> Condição</button></div>
          {!c.condicoes.length && <p className="text-slate-500">Nenhuma. Exemplo: "Valor total é no máximo 50000".</p>}
          <div className="space-y-2">{c.condicoes.map((y, i) => {
            const campo = c.campos.find(z => z.id === y.campo)
            const ops = c.operadores.filter(o => (campo?.numero ? o.numero : o.texto))
            const op = ops.find(o => o.id === y.operador)
            return (
              <div key={y.id || i} className="border border-slate-200 rounded-lg p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input value={y.nome} maxLength={80} onChange={e => cond(i, { nome: e.target.value })} placeholder="Nome da condição" aria-label="Nome da condição" className={`${inputDaf} flex-1 min-w-48`} />
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={y.ativa} onChange={e => cond(i, { ativa: e.target.checked })} /> Ligada</label>
                  <label className="flex items-center gap-1.5"><input type="checkbox" checked={y.obrigatoria} onChange={e => cond(i, { obrigatoria: e.target.checked })} /> Obrigatória</label>
                  <button type="button" title="Remover" aria-label="Remover condição" onClick={() => setC(x => ({ ...x, condicoes: x.condicoes.filter((_, n) => n !== i) }))} className="p-1.5 text-slate-500 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
                <div className="grid sm:grid-cols-3 gap-2">
                  <select aria-label="Campo" value={y.campo} className={inputDaf} onChange={e => { const n = c.campos.find(z => z.id === e.target.value); const serve = c.operadores.find(o => o.id === y.operador && (n.numero ? o.numero : o.texto)); cond(i, { campo: n.id, operador: serve ? y.operador : 'igual' }) }}>{c.campos.map(z => <option key={z.id} value={z.id}>{z.label}</option>)}</select>
                  <select aria-label="Comparação" value={y.operador} onChange={e => cond(i, { operador: e.target.value })} className={inputDaf}>{ops.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
                  {!op?.sem_valor && <input aria-label="Valor" value={y.valor} onChange={e => cond(i, { valor: e.target.value })} placeholder={campo?.numero ? 'Número, sem ponto de milhar' : 'Valor'} className={inputDaf} />}
                </div>
                <div className="flex flex-wrap gap-3 text-slate-600">Vale para: {['NFE', 'CTE', 'NFSE'].map(t => <label key={t} className="flex items-center gap-1.5"><input type="checkbox" checked={y.tipos.includes(t)} onChange={() => cond(i, { tipos: y.tipos.includes(t) ? y.tipos.filter(q => q !== t) : [...y.tipos, t] })} /> {TIPOS[t].label}</label>)} <span className="text-slate-500">(nenhum = todos)</span></div>
              </div>
            )
          })}</div>
        </section>

        <section>
          <h4 className="font-bold text-slate-700 mb-2">Robôs (Robert Automation)</h4>
          {!c.chave_api && <p className="mb-2 text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">Falta a chave da API da Roberty no servidor (ROBERTY_API_KEY). Até lá nada é enviado.</p>}
          <div className="space-y-2">{Object.entries(c.robos).map(([s, r]) => (
            <div key={s} className="grid sm:grid-cols-4 gap-3 items-end border border-slate-200 rounded-lg p-3">
              <p className="font-semibold sm:pb-2.5">{s}</p>
              <CampoDaf label="Modo"><select value={r.modo} onChange={e => robo(s, { modo: e.target.value })} className={inputDaf}>{Object.entries(MODOS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></CampoDaf>
              <CampoDaf label="Chave do robô (robotKey)"><input value={r.robot_key || ''} onChange={e => robo(s, { robot_key: e.target.value })} className={inputDaf} /></CampoDaf>
              <CampoDaf label="Espera máxima (minutos)"><input type="number" min={5} max={240} value={r.limite_min || 30} onChange={e => robo(s, { limite_min: e.target.value })} className={inputDaf} /></CampoDaf>
            </div>
          ))}</div>
        </section>

        <section className="max-w-xs"><CampoDaf label="Data inicial (emissão)"><input type="date" required value={c.data_inicio} onChange={e => setC(x => ({ ...x, data_inicio: e.target.value }))} className={inputDaf} /></CampoDaf>
          <p className="mt-1 text-slate-500">Documentos emitidos antes desta data não entram no quadro.</p></section>
      </div>
    </JanelaDaf>
  )
}
