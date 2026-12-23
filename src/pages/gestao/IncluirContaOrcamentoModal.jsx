import React, { useEffect, useMemo, useState } from 'react'
import { Plus, Search, Loader2 } from 'lucide-react'
import { apiService } from '../../services/api'
import { INPUT, LABEL, ModalForm } from '../controladoria/ControladoriaNav'
import { casaConta } from './buscaConta'

// Gestão › Orçamentos › Incluir Conta: escolhe empresa, conta analítica do Plano de Contas, Centro de Resultado (PARA)
// e os valores dos meses do ano. Só grava com pelo menos um mês preenchido (linha sem valor não fica no banco).
// Se a conta já está orçada nesse centro, os meses informados são gravados nela.
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const nomeEmpresa = (e) => e ? (e.empresa_fantasia || e.nome_empresa) : ''
const lerNumero = (txt) => {
  const s = String(txt ?? '').trim().replace(/R\$|\s/g, '')
  if (!s) return 0
  const n = s.includes(',') ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s)
  return Number.isFinite(n) ? n : NaN
}

export default function IncluirContaOrcamentoModal({ empresas, empresaInicial, ano, crVisuais, usuario, onClose, onSaved }) {
  const [empresaId, setEmpresaId] = useState(empresaInicial || '')
  const [contas, setContas] = useState([])
  const [carregandoContas, setCarregandoContas] = useState(false)
  const [busca, setBusca] = useState('')
  const [contaId, setContaId] = useState('')
  const [crVisualId, setCrVisualId] = useState('')
  const [valores, setValores] = useState(Array(12).fill(''))
  const [repetir, setRepetir] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState(null)

  useEffect(() => {
    setContas([]); setContaId(''); setCrVisualId('')
    if (!empresaId) return
    setCarregandoContas(true)
    apiService.getCtbPlanoContas(empresaId)
      .then(c => setContas(c.filter(x => x.tipo === 'ANALITICA' && x.ativo !== false)))
      .catch(err => setErro(err.message || String(err)))
      .finally(() => setCarregandoContas(false))
  }, [empresaId])

  const conta = contas.find(c => c.id === contaId) || null
  // Centro padrão da conta já vem escolhido.
  useEffect(() => { if (conta) setCrVisualId(conta.cr_visual_id || '') }, [contaId]) // eslint-disable-line react-hooks/exhaustive-deps

  const contasFiltradas = useMemo(() => {
    const t = busca.trim().toLowerCase()
    const lista = t ? contas.filter(c => casaConta(t, c.codigo, c.descricao)) : contas // código com ou sem pontos, ou texto
    // Contas de DRE primeiro (é o que se orça), depois em ordem de código.
    return [...lista].sort((a, b) => ((b.demonstrativo === 'DRE') - (a.demonstrativo === 'DRE')) || a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true })).slice(0, 200)
  }, [contas, busca])

  const visuaisOrdenados = useMemo(() => crVisuais.filter(v => v.ativo !== false).sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR')), [crVisuais])

  const salvar = async () => {
    setErro(null)
    if (!empresaId) return setErro('Escolha a empresa.')
    if (!conta) return setErro('Escolha a conta.')
    if (!crVisualId) return setErro('Escolha o Centro de Resultado.')
    const nums = valores.map(lerNumero)
    if (nums.some(Number.isNaN)) return setErro('Há mês com valor inválido.')
    const porMes = {}
    nums.forEach((v, i) => { if (v) porMes[`${ano}-${String(i + 1).padStart(2, '0')}-01`] = v })
    if (!Object.keys(porMes).length) return setErro('Informe o valor de pelo menos um mês.')
    setSalvando(true)
    try {
      await apiService.incluirCtbOrcamentoLinha({ empresaId, conta, crVisual: crVisuais.find(v => v.id === crVisualId), valores: porMes }, usuario)
      onSaved?.()
      onClose()
    } catch (err) {
      setErro(err.message || String(err))
      setSalvando(false)
    }
  }

  return (
    <ModalForm titulo={`Incluir Conta no Orçamento — ${ano}`} icon={Plus} erro={erro} salvando={salvando} onFechar={onClose} onSalvar={salvar} largura="w-[720px]">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <label className={LABEL}>Empresa *</label>
          <select value={empresaId} onChange={e => setEmpresaId(e.target.value)} className={INPUT}>
            <option value="">Selecione</option>
            {empresas.map(e => <option key={e.id} value={e.id}>{nomeEmpresa(e)}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label className={LABEL}>Centro de Resultado *</label>
          <select value={crVisualId} onChange={e => setCrVisualId(e.target.value)} className={INPUT} disabled={!conta}>
            <option value="">Selecione</option>
            {visuaisOrdenados.map(v => <option key={v.id} value={v.id}>{v.descricao}</option>)}
          </select>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className={LABEL}>Conta (Plano de Contas da empresa) *</label>
        {conta ? (
          <div className="flex items-center justify-between gap-2 text-xs border border-blue-200 bg-blue-50 rounded-md px-3 py-2">
            <span><span className="font-mono text-slate-500 mr-1">{conta.codigo} -</span><strong>{conta.descricao}</strong></span>
            <button type="button" onClick={() => setContaId('')} className="text-[11px] font-semibold text-blue-600 hover:underline">trocar</button>
          </div>
        ) : (
          <>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input value={busca} onChange={e => setBusca(e.target.value)} disabled={!empresaId} placeholder={empresaId ? 'Buscar por código ou descrição' : 'Escolha a empresa primeiro'} className={`${INPUT} pl-8`} />
            </div>
            <div className="border border-slate-200 rounded-md max-h-48 overflow-y-auto">
              {carregandoContas ? (
                <p className="p-3 text-xs text-slate-400 flex items-center gap-1.5"><Loader2 className="h-3 w-3 animate-spin" /> Carregando contas...</p>
              ) : !empresaId ? null : contasFiltradas.length === 0 ? (
                <p className="p-3 text-xs text-slate-400">Nenhuma conta analítica encontrada.</p>
              ) : contasFiltradas.map(c => (
                <button key={c.id} type="button" onClick={() => setContaId(c.id)}
                  className="w-full text-left px-3 py-1.5 text-xs hover:bg-blue-50 flex items-center gap-2 whitespace-nowrap">
                  <span className="font-mono text-slate-500">{c.codigo}</span>
                  <span className="text-slate-800 truncate">{c.descricao}</span>
                  {c.demonstrativo === 'BALANCO' && <span className="ml-auto text-[10px] text-slate-400">Balanço</span>}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <label className={LABEL}>Valores de {ano} (só os meses preenchidos são gravados)</label>
          <div className="ml-auto flex items-center gap-1.5">
            <input value={repetir} onChange={e => setRepetir(e.target.value)} placeholder="valor" className="w-24 text-xs text-right p-1 border border-slate-200 rounded" />
            <button type="button" onClick={() => setValores(Array(12).fill(repetir))} className="text-[11px] font-semibold text-blue-600 hover:underline whitespace-nowrap">repetir em todos os meses</button>
          </div>
        </div>
        <div className="grid grid-cols-6 gap-2">
          {MESES.map((m, i) => (
            <div key={m} className="flex flex-col gap-0.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase">{m}/{String(ano).slice(2)}</span>
              <input value={valores[i]} onChange={e => setValores(v => v.map((x, j) => j === i ? e.target.value : x))} placeholder="0,00"
                className="text-xs text-right p-1.5 border border-slate-200 rounded focus:border-blue-500 outline-none" />
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-400">Use o sinal de menos para custos e despesas (ex.: -1.500,00), como no restante do orçamento.</p>
      </div>
    </ModalForm>
  )
}
