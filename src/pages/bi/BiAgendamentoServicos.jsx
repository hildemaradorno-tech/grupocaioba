import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, BookOpen, Building2, Calendar, CalendarCheck, ChevronDown, ChevronLeft, ChevronRight, Gauge, Info, ListChecks, Megaphone, RefreshCw, Settings, Table2, Wrench, X } from 'lucide-react'
import logoCaioba from '../../assets/logo-grupo.png'
import { useAuth } from '../../context/AuthContext'
import { apiService } from '../../services/supabaseClient'
import { empresaSelecionavel } from '../../utils/comissoesElegibilidade'
import { useEmpresasPermitidas } from '../../hooks/useEmpresasPermitidas'
import { INFO_BI as INFO } from './agendamentoServicosTextos'
import ConteudoInfo from '../../components/ConteudoInfo'

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'

// Sem mockup: "valor: null" = ainda sem fonte de dados (mostra —); "chave" = vem das Campanhas CRM (RCR038).
const TIPOS = ['AGENDAMENTO ATIVO', 'AGENDAMENTO RECEPTIVO']

const KPIS = [
  { label: 'Campanhas geradas', chave: 'campanhas' }, // ID_Campanha_Execucao distintos
  { label: 'Contatos gerados', chave: 'contatos' }, // atendimentos (campanha + atendimento) do RCR038 — veículo repetido conta de novo
  { label: 'Contatos agendados', chave: 'agendados' }, // chassi + cliente com agendamento Ativo no ROF037 até 30 dias após a campanha
  { label: 'Contatos encerrados', chave: 'encerrados' }, // não agendados com motivo de encerramento no RCR017
  { label: 'Contatos a realizar', chave: 'faltaContatar' }, // não agendados sem motivo no RCR017 (sem contato ou sem resultado)
]

// Velocímetros (os três lado a lado no topo da aba). valor/meta em %; valor null = ainda sem fonte de dados.
const GAUGES = [
  { label: 'Taxa de Agendamento', chave: 'taxaAgendamento', valor: null, meta: 80, info: INFO.taxaAgendamento },
  // Pedido do usuário (17/12/2026): logo depois da Taxa de Agendamento.
  { label: 'Taxa de Contatos Encerrados', chave: 'taxaEncerrados', valor: null, meta: 80, info: INFO.taxaEncerrados },
  { label: 'Taxa de Conversão', chave: 'taxaConversao', valor: null, meta: 80, info: INFO.taxaConversao },
  { label: 'Taxa de No-show', chave: 'taxaNoShow', valor: null, meta: 15, info: INFO.taxaNoShow, menorMelhor: true },
]

// Metas dos indicadores: editadas na engrenagem (tabela bi_agendamento_metas); estes valores valem até carregar
// ou se o indicador não estiver na tabela.
const METAS_PADRAO = {
  taxaAgendamento: 80, taxaEncerrados: 80, taxaConversao: 80, taxaNoShow: 15,
  agTaxaConversao: 80, agTaxaConversaoAtivo: 80, agTaxaConversaoPassivo: 80, agTaxaNoShow: 15,
  gaugeAgendamentoOs: 80, gaugeAtivo: 80, gaugePassivo: 80, gaugeAgNaoLigado: 10,
}
// Indicadores na janela de metas: uma meta por indicador, a mesma em todas as abas onde ele aparece
// (pedido do usuário em 26/11/2026). [chave, nome, quanto menor melhor, abas onde aparece]
const METAS_INDICADORES = [
  ['taxaAgendamento', 'Taxa de Agendamento', false, 'Por Campanhas · Por Data Agendamento · Por Data da O.S.'],
  ['agTaxaConversaoAtivo', 'Taxa de Agendamento Ativo', false, 'Por Data Agendamento · Por Data da O.S.'],
  ['agTaxaConversaoPassivo', 'Taxa de Agendamento Passivo', false, 'Por Data Agendamento · Por Data da O.S.'],
  ['taxaEncerrados', 'Taxa de Contatos Encerrados', false, 'Por Campanhas'],
  ['taxaConversao', 'Taxa de Conversão', false, 'Por Campanhas'],
  ['taxaNoShow', 'Taxa de No-show', true, 'Por Campanhas · Por Data Agendamento'],
  ['gaugeAgNaoLigado', 'Taxa de O.S. fora do Agendamento', true, 'Por Data da O.S.'],
]
// Velocímetros das outras abas que usam a meta do mesmo indicador (chave do velocímetro → chave da meta).
const META_IGUAL = {
  agTaxaConversao: 'taxaAgendamento', gaugeAgendamentoOs: 'taxaAgendamento',
  gaugeAtivo: 'agTaxaConversaoAtivo', gaugePassivo: 'agTaxaConversaoPassivo', agTaxaNoShow: 'taxaNoShow',
}
// Meta de cada indicador repetida nas chaves dos velocímetros iguais (a Matriz de KPIs lê agTaxaConversao, agTaxaNoShow…).
const expandirMetas = (m) => ({ ...m, ...Object.fromEntries(Object.entries(META_IGUAL).map(([k, base]) => [k, m[base]])) })

// Engrenagem do cabeçalho (ao lado de Atualizar): menu de configurações, mesmo padrão do BI Planos de Manutenção.
// Lista em portal (acima de tudo); clicar fora fecha. onGeracao só vem para quem tem a liberação da Geração de Campanhas.
function MenuEngrenagem({ onMetas, onGeracao }) {
  const [pos, setPos] = useState(null)
  const ref = useRef(null)
  const abrir = () => {
    const r = ref.current.getBoundingClientRect()
    setPos({ top: r.bottom + 4, right: window.innerWidth - r.right })
  }
  return (
    <>
      <button ref={ref} type="button" onClick={abrir} title="Configurações" aria-label="Configurações" className={BOTAO_CABECALHO}>
        <Settings className="h-4 w-4" />
      </button>
      {pos && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setPos(null)} />
          <div style={{ position: 'fixed', top: pos.top, right: pos.right }}
            className="z-50 w-72 bg-white border border-slate-200 rounded-md shadow-lg py-1 text-xs text-slate-800">
            <button type="button" onClick={() => { setPos(null); onMetas() }}
              className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-start gap-2">
              <Gauge className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
              <span>
                <span className="font-semibold block">Metas dos indicadores</span>
                <span className="text-[11px] text-slate-500">Meta (%) de cada velocímetro das abas</span>
              </span>
            </button>
            {onGeracao && (
              <button type="button" onClick={() => { setPos(null); onGeracao() }}
                className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-start gap-2">
                <Calendar className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
                <span>
                  <span className="font-semibold block">Geração de Campanhas</span>
                  <span className="text-[11px] text-slate-500">Gera o arquivo com as regras; o robô (RPA) cria as campanhas no Dealer.net</span>
                </span>
              </button>
            )}
          </div>
        </>,
        document.body
      )}
    </>
  )
}

// Janela da engrenagem › Metas dos indicadores: no ano escolhido (‹ ano ›), a meta (%) de cada indicador mês a mês.
// Mês sem meta própria usa a meta de bi_agendamento_metas (aparece em cinza no campo do mês).
const MESES_META = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
function JanelaMetas({ padrao, mensais, anoInicial, info, onSalvar, onClose }) {
  const [ano, setAno] = useState(anoInicial)
  // Meta usada no mês em branco (não editável aqui; aparece em cinza no campo do mês).
  const valPadrao = useMemo(() => Object.fromEntries(METAS_INDICADORES.map(([k]) => [k, String(padrao[k] ?? '')])), [padrao])
  const chave = (ind, a, m) => `${ind}|${a}|${m}`
  const original = useMemo(() => Object.fromEntries(mensais.map(l => [chave(l.indicador, l.ano, l.mes), String(Number(l.meta))])), [mensais])
  const [valores, setValores] = useState(original)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const ruim = (v) => isNaN(Number(v)) || Number(v) < 0 || Number(v) > 100
  const invalido = Object.values(valores).some(v => v !== '' && ruim(v))
  const salvar = async () => {
    setSalvando(true); setErro('')
    try {
      const gravar = [], apagar = []
      Object.keys({ ...valores, ...original }).forEach(k => {
        const v = valores[k] ?? ''
        const [indicador, a, m] = k.split('|')
        const linha = { indicador, ano: Number(a), mes: Number(m) }
        if (v !== '' && v !== original[k]) gravar.push({ ...linha, meta: Number(v) })
        if (v === '' && original[k] != null) apagar.push(linha)
      })
      await onSalvar({ padrao: null, gravar, apagar })
      onClose()
    } catch (e) {
      setErro(`Não foi possível salvar: ${e.message || e}`)
    } finally {
      setSalvando(false)
    }
  }
  const campo = 'w-full min-w-[44px] text-right text-[11px] px-1 py-1 rounded border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 placeholder:text-slate-300'
  const sel = 'text-[11px] px-1.5 py-1 rounded border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40'
  // Aplicar em vários meses: a mesma meta em um indicador (ou todos) de um mês até outro; meta vazia = limpa (volta à meta em cinza).
  const [lote, setLote] = useState({ ind: '', valor: '', de: 1, ate: 12 })
  const [aviso, setAviso] = useState('')
  const loteInvalido = (lote.valor !== '' && ruim(lote.valor)) || Number(lote.de) > Number(lote.ate)
  const aplicarLote = () => {
    const inds = lote.ind ? [lote.ind] : METAS_INDICADORES.map(([ind]) => ind)
    setValores(v => {
      const novo = { ...v }
      inds.forEach(ind => { for (let m = Number(lote.de); m <= Number(lote.ate); m++) novo[chave(ind, ano, m)] = lote.valor })
      return novo
    })
    setAviso(`${lote.valor === '' ? 'Meses limpos' : `Meta ${lote.valor}% aplicada`} de ${MESES_META[lote.de - 1]} a ${MESES_META[lote.ate - 1]} de ${ano}. Clique em Salvar para gravar.`)
  }
  // Seta no fim da linha: cada mês preenchido se repete nos meses seguintes em branco (ex: digita Jan → Fev a Dez iguais).
  const repetirLinha = (ind) => {
    setValores(v => {
      const novo = { ...v }
      let ultimo = ''
      for (let m = 1; m <= 12; m++) {
        const k = chave(ind, ano, m)
        if ((novo[k] ?? '') !== '') ultimo = novo[k]
        else if (ultimo !== '') novo[k] = ultimo
      }
      return novo
    })
  }
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="bg-white rounded-lg shadow-xl w-full max-w-6xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200">
          <p className="text-sm font-bold text-slate-900 flex items-center gap-2"><Settings className="h-4 w-4 text-emerald-600" /> Metas dos indicadores</p>
          <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
            <button type="button" onClick={() => setAno(a => a - 1)} aria-label="Ano anterior" className="p-1 rounded border border-slate-300 hover:bg-slate-50"><ChevronLeft className="h-3.5 w-3.5" /></button>
            <span className="w-12 text-center">{ano}</span>
            <button type="button" onClick={() => setAno(a => a + 1)} aria-label="Próximo ano" className="p-1 rounded border border-slate-300 hover:bg-slate-50"><ChevronRight className="h-3.5 w-3.5" /></button>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="overflow-auto p-4 space-y-2">
          <div className="flex flex-wrap items-end gap-2 p-2.5 rounded-md bg-emerald-50/60 border border-emerald-100 text-[11px] text-slate-700">
            <span className="font-bold text-emerald-700 uppercase self-center mr-1">Aplicar em vários meses</span>
            <label className="flex flex-col gap-0.5">Indicador
              <select value={lote.ind} onChange={e => setLote(l => ({ ...l, ind: e.target.value }))} className={sel}>
                <option value="">Todos os indicadores</option>
                {METAS_INDICADORES.map(([ind, label]) => <option key={ind} value={ind}>{label}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-0.5">Meta (%)
              <input type="number" min="0" max="100" step="0.1" value={lote.valor} placeholder="vazio = limpar"
                onChange={e => setLote(l => ({ ...l, valor: e.target.value }))} className={`${sel} w-28 text-right placeholder:text-slate-300`} />
            </label>
            <label className="flex flex-col gap-0.5">De
              <select value={lote.de} onChange={e => setLote(l => ({ ...l, de: Number(e.target.value) }))} className={sel}>
                {MESES_META.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-0.5">Até
              <select value={lote.ate} onChange={e => setLote(l => ({ ...l, ate: Number(e.target.value) }))} className={sel}>
                {MESES_META.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </label>
            <button type="button" onClick={aplicarLote} disabled={loteInvalido}
              className="px-3 py-1 rounded-md bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50">Aplicar</button>
            {aviso && <span className="self-center text-emerald-700">{aviso}</span>}
          </div>
          <table className="w-full text-[11px] text-slate-700">
            <thead>
              <tr className="text-slate-500">
                <th className="text-left font-bold px-1 py-1">Indicador (%)</th>
                {MESES_META.map(m => <th key={m} className="font-bold px-1 py-1">{m}</th>)}
                <th className="w-7" />
              </tr>
            </thead>
            <tbody>
              {METAS_INDICADORES.map(([ind, label, menorMelhor, abas]) => (
                    <tr key={ind} className="border-t border-slate-100">
                      <td className="px-1 py-1 whitespace-nowrap">
                        <span className="block">{label}{menorMelhor && <span className="text-slate-400"> (menor, melhor)</span>}</span>
                        <span className="block text-[10px] text-slate-400">{abas}</span>
                      </td>
                      {MESES_META.map((_, i) => {
                        const k = chave(ind, ano, i + 1)
                        return (
                          <td key={k} className="px-0.5 py-1">
                            <input type="number" min="0" max="100" step="0.1" value={valores[k] ?? ''} placeholder={valPadrao[ind] ?? ''}
                              onChange={e => setValores(v => ({ ...v, [k]: e.target.value }))} className={campo} />
                          </td>
                        )
                      })}
                      <td className="px-0.5 py-1">
                        <button type="button" onClick={() => repetirLinha(ind)} title="Repetir cada mês preenchido nos meses seguintes em branco"
                          aria-label="Repetir nos meses seguintes" className="p-1 rounded border border-slate-300 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700">
                          <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
              ))}
            </tbody>
          </table>
          {erro && <p className="text-[11px] text-red-600">{erro}</p>}
        </div>
        <div className="flex justify-end gap-2 px-4 py-3 border-t border-slate-200">
          <button type="button" onClick={onClose} className="text-[11px] px-3 py-1.5 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50">Cancelar</button>
          <button type="button" onClick={salvar} disabled={salvando || invalido}
            className="text-[11px] px-3 py-1.5 rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">
            {salvando ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}

// Meia-lua: arco cinza de fundo, arco preenchido até o valor e um corte branco na meta.
const fmtBRL = (v) => (v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))

// O que aconteceu com os agendados das campanhas, pelo status do agendamento no ROF037:
// Agendamentos comparecidos = tem número de O.S (ou status FIM); Agendamentos não comparecidos (No-show) = NSW; Agendamentos a comparecer = ainda vai acontecer (AGE/CON/RAG).
const SITUACAO = [
  { label: 'Agendamentos comparecidos', chave: 'osAberta', cor: '#059669' },
  { label: 'Agendamentos a comparecer', chave: 'programados', cor: '#3b82f6' },
  { label: 'Agendamentos não comparecidos (No-show)', chave: 'noShow', cor: '#dc2626' },
]
const situacaoDe = (ag) => (!ag ? null : ag.os !== null || ag.status === 'FIM' ? 'osAberta' : ag.status === 'NSW' ? 'noShow' : 'programados')

// Evolução mensal para a aba Visão Período (sem fonte ainda: taxa/faturamento null).
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const HOJE = new Date()
const MES_ATUAL = HOJE.getMonth()
const ANO_CURTO = String(HOJE.getFullYear()).slice(2)
// Só os meses já ocorridos (jan até o mês atual) têm dado.
const EVOLUCAO = MESES.slice(0, MES_ATUAL + 1).map((m, i) => ({ idx: i, mes: `${m}/${ANO_CURTO}`, taxa: null, faturamento: null }))
const fmtMil = (v) => (v === null || v === undefined ? '' : `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`)
const eixo = { fontSize: 11, fill: '#64748b' }

// Botão ⓘ dos cards/indicadores/gráficos (mesmo padrão do BI Planos de Manutenção, em verde): abre um quadro
// no formato de ConteudoInfo (fórmula, fonte, base de cálculo, filtros), centralizado na tela (portal, acima de tudo); fecha clicando fora ou no X.
// O texto completo fica no Manual operacional (/bi/agendamento-servicos/manual).
function BotaoInfo({ titulo, info }) {
  const [aberto, setAberto] = useState(false)
  if (!info) return null
  return (
    <>
      <button type="button" onClick={() => setAberto(true)} aria-label={`Informações: ${titulo}`} title="Informações"
        className="absolute top-2 right-2 p-0.5 rounded-full text-slate-400 hover:text-emerald-600 hover:bg-emerald-50">
        <Info className="h-3.5 w-3.5" />
      </button>
      {aberto && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setAberto(false) }}>
          <div className="bg-white border border-slate-200 rounded-lg shadow-xl text-[11px] text-slate-700 w-full max-w-md max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200">
              <p className="text-sm font-bold text-slate-900">{titulo}</p>
              <button type="button" onClick={() => setAberto(false)} aria-label="Fechar" className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto"><ConteudoInfo info={info} /></div>
          </div>
        </div>,
        document.body
      )}
    </>
  )
}

// Card simples (barra lateral + rótulo + número) com o botão ⓘ.
function CardKpi({ label, valor, info, cor, children, extra }) {
  return (
    <div className="relative bg-white border border-slate-200 rounded-lg p-3 flex gap-2.5">
      <BotaoInfo titulo={label} info={info} />
      <div className={`w-1 rounded shrink-0 ${cor ? '' : 'bg-red-400'}`} style={cor ? { backgroundColor: cor } : undefined} />
      <div className="flex-1 pr-4">
        <p className="text-[11px] font-semibold text-indigo-950 leading-tight">{label}</p>
        <p className="text-base font-bold text-slate-900 mt-1">{valor}</p>
        {children}
      </div>
      {extra}
    </div>
  )
}

function CardGrafico({ titulo, vazio, info, children }) {
  return (
    <div className="relative bg-white border border-slate-200 rounded-lg p-3">
      <BotaoInfo titulo={titulo} info={info} />
      <p className="text-[11px] font-semibold text-indigo-950 leading-tight mb-2 pr-5">{titulo}</p>
      <div className="h-56">
        {vazio ? <div className="h-full flex items-center justify-center text-[11px] text-slate-400">Sem fonte de dados ainda.</div> : children}
      </div>
    </div>
  )
}

// Card no modelo "Conversão — Resultado": Peças, Serviços e Total (barras proporcionais ao Total) de uma lista de O.S.
function CardConversao({ titulo, oses, carregando, info }) {
  const soma = (campo) => (oses ? oses.reduce((t, o) => t + (o[campo] || 0), 0) : null)
  const itens = [
    { label: 'Faturamento Peças', valor: soma('produto'), cor: '#34d399' },
    { label: 'Faturamento Serviços', valor: soma('servico'), cor: '#10b981' },
    { label: 'Faturamento Total', valor: soma('total'), cor: '#047857' }, // = peças + serviços − descontos
  ]
  const max = Math.max(...itens.map(c => c.valor || 0), 0)
  return (
    <div className="relative bg-white border border-slate-200 rounded-lg p-3">
      <BotaoInfo titulo={titulo} info={info} />
      <p className="text-[11px] font-semibold text-indigo-950 leading-tight pr-5">{titulo}</p>
      <div className="space-y-3 mt-3">
        {itens.map(c => (
          <div key={c.label}>
            <div className="flex items-baseline justify-between gap-2 text-[11px]">
              <span className="text-slate-600">{c.label}</span>
              <span className="font-bold text-slate-900 tabular-nums">{carregando && c.valor === null ? '...' : fmtBRL(c.valor)}</span>
            </div>
            <div className="h-4 bg-slate-100 rounded mt-1 overflow-hidden">
              <div className="h-full rounded" style={{ width: `${max ? ((c.valor || 0) / max) * 100 : 0}%`, backgroundColor: c.cor }} />
            </div>
          </div>
        ))}
        {/* Ticket médio = Faturamento Total ÷ nº de O.S. do card (as mesmas dos cards de quantidade). */}
        <div className="flex items-baseline justify-between gap-2 text-[11px] border-t border-slate-100 pt-2">
          <span className="text-slate-600">Ticket médio</span>
          <span className="font-bold text-slate-900 tabular-nums">{oses?.length ? fmtBRL(soma('total') / oses.length) : '—'}</span>
        </div>
      </div>
    </div>
  )
}

// Cor pelo atingimento da meta: < 80% vermelho, 80–99% amarelo, >= 100% verde.
// Em indicadores "quanto menor, melhor" o atingimento é meta ÷ valor.
const corAtingimento = (valor, meta, menorMelhor) => {
  const ating = menorMelhor ? (valor > 0 ? meta / valor : 1) : (meta > 0 ? valor / meta : 1)
  return ating >= 1 ? '#059669' : ating >= 0.8 ? '#eab308' : '#dc2626'
}

function GaugeMeta({ label, valor, meta, info, menorMelhor }) {
  const cx = 100, cy = 100, r = 70, esp = 36
  const ponto = (pct, raio = r) => {
    const a = Math.PI * (1 - Math.min(Math.max(pct, 0), 100) / 100)
    return [cx + raio * Math.cos(a), cy - raio * Math.sin(a)]
  }
  const arco = (pct) => { const [x, y] = ponto(pct); return `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${x} ${y}` }
  const [mx1, my1] = ponto(meta, r - esp / 2 - 1)
  const [mx2, my2] = ponto(meta, r + esp / 2 + 1)
  return (
    <div className="relative bg-white border border-slate-200 rounded-lg p-3">
      <BotaoInfo titulo={label} info={info} />
      <p className="text-[11px] font-semibold text-indigo-950 leading-tight pr-5">{label}</p>
      <svg viewBox="0 0 200 118" className="w-full max-h-40 mt-1">
        <path d={arco(100)} fill="none" stroke="#e2e8f0" strokeWidth={esp} />
        {valor !== null && valor > 0 && <path d={arco(valor)} fill="none" stroke={corAtingimento(valor, meta, menorMelhor)} strokeWidth={esp} />}
        <line x1={mx1} y1={my1} x2={mx2} y2={my2} stroke="#fff" strokeWidth="3" />
        <text x={cx} y={cy - 8} textAnchor="middle" className="fill-slate-900" style={{ fontSize: 20, fontWeight: 700 }}>{valor === null ? '—' : `${valor}%`}</text>
        <text x={cx} y={cy + 8} textAnchor="middle" className="fill-slate-400" style={{ fontSize: 9 }}>Meta: {meta}%</text>
        <text x={cx - r} y={cy + 16} textAnchor="middle" className="fill-slate-500" style={{ fontSize: 9 }}>0%</text>
        <text x={cx + r} y={cy + 16} textAnchor="middle" className="fill-slate-500" style={{ fontSize: 9 }}>100%</text>
      </svg>
    </div>
  )
}

// Abas internas do BI.
// Visão Período fica fora por enquanto (gráficos ainda sem fonte); o código dela continua abaixo.
// Contatos Gerados (25/11/2026): a antiga Conferência linha a linha da aba Por Campanhas, agora como aba.
const ABA_CONTATOS = 'Contatos Gerados'
// Campanhas Geradas (25/11/2026): a antiga tabela "Campanhas por data de geração" da aba Por Campanhas, agora como aba.
const ABA_CAMP_GERADAS = 'Campanhas Geradas'
// Calculadora das 3 datas do filtro do Dealer.net para trazer os clientes a agendar (passagem anterior)
const ABAS = ['Por Data Agendamento', 'Por Data da O.S.', 'Por Campanhas', ABA_CAMP_GERADAS, ABA_CONTATOS] // Por Campanhas depois de Por Data da O.S. (28/12/2026)
// Passagens: O.S. abertas e agendamentos; Por Data Agendamento: agenda pela data do agendamento e o que aconteceu; Campanhas: painel de cards/velocímetros; Visão Período: gráficos mensais.
const ABA_PASSAGENS = 'Por Data da O.S.'
const ABA_AGENDAMENTOS = 'Por Data Agendamento'
const ABA_CAMPANHAS = 'Por Campanhas'
const VISAO_PERIODO = 'Visão Período'
// Unidade da campanha: sigla do nome do arquivo RCR038 (já padronizada no backend) → empresa (EmpresaNome).
const EMPRESA_DA_SIGLA = {
  CGR: 'CAIOBA TRUCKS - CAMPO GRANDE',
  DOU: 'CAIOBA TRUCKS - DOURADOS',
  TLG: 'CAIOBA TRUCKS - TRES LAGOAS',
  CPD: 'CAIOBA TRUCKS - CHAPADAO',
}
const ICONE_ABA = { [ABA_CAMPANHAS]: Megaphone, [ABA_AGENDAMENTOS]: CalendarCheck, [ABA_PASSAGENS]: Wrench, [ABA_CONTATOS]: ListChecks, [ABA_CAMP_GERADAS]: Table2 }
// Botões do cabeçalho (Atualizar, Metas, Manual): brancos, como no BI Possibilidades.
const BOTAO_CABECALHO = 'flex items-center justify-center h-9 w-9 rounded-md border border-slate-300 bg-white text-slate-600 shadow-sm hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed transition-colors'

// Seleção de empresas (28/12/2026): clique escolhe só aquela empresa ou agrupamento (e fecha a lista); Ctrl + clique
// marca/desmarca mais de uma, mantendo as outras. O agrupamento vale por todas as empresas dele.
function SeletorEmpresas({ grupos, selecionadas, onChange }) {
  const [aberto, setAberto] = useState(false)
  const [pos, setPos] = useState(null)
  const ref = useRef(null)

  const todas = grupos.flatMap(([, l]) => l)
  const nomeDe = (e) => e.empresa_fantasia || e.nome_empresa
  const alternar = (ids, marcar) => {
    const set = new Set(selecionadas)
    ids.forEach(id => (marcar ? set.add(id) : set.delete(id)))
    onChange([...set])
  }
  const clicar = (ev, ids) => {
    ev.preventDefault()
    if (ev.ctrlKey || ev.metaKey) {
      alternar(ids, !ids.every(id => selecionadas.includes(id)))
    } else {
      onChange(ids)
      setAberto(false)
    }
  }
  // Agrupamento marcado inteiro aparece pelo nome (ex: CAIOBÁ MOTOS); empresas avulsas, pelo nome (1) ou pela
  // quantidade (28/12/2026). Ex: "CAIOBÁ MOTOS + CAIOBA TRUCKS - DOURADOS".
  const resumo = (() => {
    if (selecionadas.length === 0) return 'Todos'
    const partes = [], cobertas = new Set()
    grupos.forEach(([nome, lista]) => {
      if (lista.length && lista.every(e => selecionadas.includes(e.id))) { partes.push(nome); lista.forEach(e => cobertas.add(e.id)) }
    })
    const avulsas = selecionadas.filter(id => !cobertas.has(id))
    if (avulsas.length === 1) partes.push(nomeDe(todas.find(e => e.id === avulsas[0]) || {}) || '1 empresa')
    else if (avulsas.length > 1) partes.push(`${avulsas.length} empresas`)
    return partes.join(' + ')
  })()

  const abrir = () => {
    if (ref.current) {
      const r = ref.current.getBoundingClientRect()
      setPos({ top: r.bottom + 4, left: r.left, width: Math.max(r.width, 280) })
    }
    setAberto(a => !a)
  }

  // Mesmo visual do seletor do BI Possibilidades (lista em portal, acima de tudo), em verde.
  return (
    <>
      <button ref={ref} type="button" onClick={abrir}
        className="text-[11px] px-2 py-1 rounded-md bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 min-w-[180px] flex items-center justify-between gap-2">
        <span className="truncate" title={resumo}>{resumo}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
      </button>
      {aberto && pos && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setAberto(false)} />
          <div style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width }}
            className="z-50 bg-white border border-slate-200 rounded-md shadow-lg py-1 text-xs text-slate-800 max-h-[360px] overflow-y-auto whitespace-nowrap">
            {/* Limpar (28/12/2026): dentro da lista, volta para Todos. */}
            <button type="button" disabled={selecionadas.length === 0} onClick={() => { onChange([]); setAberto(false) }}
              className="w-full flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50 disabled:text-slate-300 disabled:hover:bg-transparent disabled:cursor-default">
              <X className="h-3.5 w-3.5" /> Limpar seleção
            </button>
            {grupos.map(([nome, lista]) => {
              const ids = lista.map(e => e.id)
              const qtd = ids.filter(id => selecionadas.includes(id)).length
              return (
                <div key={nome} className="border-t border-slate-100 mt-1 pt-1">
                  <label onClick={ev => clicar(ev, ids)} className="flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 cursor-pointer font-bold uppercase text-[11px] text-slate-600">
                    <input type="checkbox" readOnly tabIndex={-1} className="h-3.5 w-3.5 accent-emerald-600 pointer-events-none"
                      checked={qtd === ids.length}
                      ref={el => { if (el) el.indeterminate = qtd > 0 && qtd < ids.length }} />
                    {nome}
                  </label>
                  {lista.map(e => (
                    <label key={e.id} onClick={ev => clicar(ev, [e.id])} className="flex items-center gap-2 pl-8 pr-3 py-1.5 hover:bg-slate-50 cursor-pointer">
                      <input type="checkbox" readOnly tabIndex={-1} className="h-3.5 w-3.5 accent-emerald-600 pointer-events-none" checked={selecionadas.includes(e.id)} />
                      {nomeDe(e)}
                    </label>
                  ))}
                </div>
              )
            })}
          </div>
        </>,
        document.body
      )}
    </>
  )
}

// Ícones da aba, na linha das abas, à direita: conferência/consulta linha a linha e tabela por data.
// Conferência/Consulta e Tabela com o visual de aba inativa (pasta), logo depois de Por Data da O.S.
const BOTAO_ABA = 'inline-flex items-center gap-1.5 px-4 py-1.5 rounded-t-md border border-b-0 text-[11px] font-semibold uppercase transition-colors bg-gradient-to-b from-white to-slate-100 border-slate-300 text-slate-500 hover:text-slate-800 hover:to-slate-50'

function IconesAba({ onTabela, tituloTabela, onConferencia, rotuloConferencia, tituloConferencia }) {
  return (
    <>
        {onConferencia && (
          <button type="button" onClick={onConferencia} title={tituloConferencia} aria-label={tituloConferencia} className={BOTAO_ABA}>
            <ListChecks className="h-3.5 w-3.5" />{rotuloConferencia}
          </button>
        )}
        {onTabela && (
          <button type="button" onClick={onTabela} title={`${tituloTabela} (tabela)`} aria-label={tituloTabela} className={BOTAO_ABA}>
            <Table2 className="h-3.5 w-3.5" />Tabela
          </button>
        )}
    </>
  )
}

// Situação de cada contato gerado (mesma regra dos cards da aba Por Campanhas).
const situacaoCampanha = (r) => (r.agendamento ? 'Contato agendado' : r.contato_realizado ? 'Contato encerrado' : 'Contato a realizar')
const agDaLinha = (r) => r.agendamento // só o atendimento onde o agendamento contou
const contatoCampanha = (r) => (r.contato_realizado ? 'Encerrado / registrado' : r.contato_registrado ? 'Já contatado, sem resultado' : 'Sem contato')
const RESULTADO_AG = { osAberta: 'Compareceu', programados: 'A comparecer', noShow: 'Não compareceu (No-show)' }
const diasEntre = (de, ate) => (de && ate ? Math.round((new Date(`${ate}T12:00:00Z`) - new Date(`${de}T12:00:00Z`)) / 864e5) : null)
// Colunas da conferência: [título, valor da linha]. As mesmas vão para o Excel.
const COLUNAS_CONFERENCIA = [
  ['Data da campanha', r => fmtData(r.data)],
  ['Campanha', r => r.id_campanha_execucao],
  ['Atendimento', r => r.id_atendimento ?? ''],
  ['Cód. cliente', r => r.id_cliente ?? ''],
  ['Cliente', r => r.cliente],
  ['Chassi', r => r.chassi],
  ['Situação', r => situacaoCampanha(r)],
  ['Contato (RCR017)', r => contatoCampanha(r)],
  ['Motivo de encerramento', r => r.motivo_final || ''],
  ['Venda perdida (cód.)', r => r.venda_perdida || ''],
  ['1º contato', r => (r.contato_primeiro ? fmtData(r.contato_primeiro) : '')],
  ['Último contato', r => (r.contato_ultimo ? fmtData(r.contato_ultimo) : '')],
  ['Nº contatos', r => r.contato_qtde || ''],
  ['Operador', r => r.operador || ''],
  ['Empresa do agendamento', r => agDaLinha(r)?.empresa || ''],
  ['Agendamento criado em', r => (agDaLinha(r) ? fmtData(agDaLinha(r).criado) : '')],
  ['Dias após a campanha', r => (agDaLinha(r) ? diasEntre(r.data, agDaLinha(r).criado) : '')],
  ['Agendado para', r => (agDaLinha(r)?.data_agendamento ? fmtData(agDaLinha(r).data_agendamento) : '')],
  ['Tipo', r => agDaLinha(r)?.tipo || ''],
  ['Status', r => agDaLinha(r)?.status || ''],
  ['O.S.', r => agDaLinha(r)?.os ?? ''],
  ['Resultado', r => (agDaLinha(r) ? RESULTADO_AG[situacaoDe(agDaLinha(r))] : '')],
  ['Veículo agendado na', r => (r.repetido_de ? `campanha ${r.repetido_de.id_campanha_execucao} (atendimento ${r.repetido_de.id_atendimento ?? '—'})` : '')],
]
const FILTROS_CONFERENCIA = ['Todos', 'Contato agendado', 'Contato encerrado', 'Contato a realizar']

// Aba "Contatos Gerados" (antiga Conferência linha a linha): um contato gerado por linha com tudo o que liga
// os relatórios (atendimento → RCR017; chassi + cliente → ROF037), filtro pela situação e exportação para Excel.
// inline = dentro da página (aba); sem inline, pop-up.
function ConferenciaCampanhas({ rows, onClose, inline = false }) {
  const [filtro, setFiltro] = useState('Todos')
  const [busca, setBusca] = useState('')
  const lista = useMemo(() => {
    const t = busca.trim().toUpperCase()
    return rows
      .filter(r => filtro === 'Todos' || situacaoCampanha(r) === filtro)
      .filter(r => !t || [r.cliente, r.chassi, r.id_atendimento, r.id_campanha_execucao, r.operador].some(v => String(v ?? '').toUpperCase().includes(t)))
      .sort((a, b) => a.data.localeCompare(b.data) || a.id_campanha_execucao - b.id_campanha_execucao || (a.id_atendimento ?? 0) - (b.id_atendimento ?? 0))
  }, [rows, filtro, busca])
  const qtde = (f) => rows.filter(r => f === 'Todos' || situacaoCampanha(r) === f).length
  const painel = (
      <div className={inline ? 'bg-white rounded-lg shadow-sm border border-slate-200 w-full max-h-[75vh] flex flex-col' : 'bg-white rounded-lg shadow-xl w-full max-w-[95vw] max-h-[90vh] flex flex-col'} onClick={e => e.stopPropagation()}>
        {!inline && (
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <p className="text-sm font-bold text-slate-900 flex items-center gap-2"><ListChecks className="h-4 w-4 text-emerald-600" /> Contatos Gerados</p>
          <button type="button" onClick={onClose} aria-label="Fechar" className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>
        )}
        <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-slate-100">
          {FILTROS_CONFERENCIA.map(f => (
            <button key={f} type="button" onClick={() => setFiltro(f)}
              className={`text-[11px] px-2 py-1 rounded-md border ${filtro === f ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'}`}>
              {f} ({qtde(f).toLocaleString('pt-BR')})
            </button>
          ))}
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar cliente, chassi, atendimento, campanha, operador"
            className="text-[11px] px-2 py-1 rounded-md border border-slate-300 w-72 focus:outline-none focus:ring-2 focus:ring-emerald-500/40" />
        </div>
        <div className="overflow-auto px-4 pb-4">
          <table className="w-full text-[11px]">
            <thead className="sticky top-0 z-10 bg-white text-slate-500 uppercase text-[10px] shadow-[0_1px_0_0_#e2e8f0]">
              <tr>{COLUNAS_CONFERENCIA.map(([h]) => <th key={h} className="font-bold text-left py-1.5 px-2 border-b border-slate-200 whitespace-nowrap">{h}</th>)}</tr>
            </thead>
            <tbody className="text-slate-700">
              {!lista.length && <tr><td colSpan={COLUNAS_CONFERENCIA.length} className="py-6 text-center text-slate-400">Nenhum cliente nesse filtro.</td></tr>}
              {lista.map((r, i) => (
                <tr key={`${r.id_campanha_execucao}#${r.id_atendimento ?? r.id_cliente}#${i}`} className="border-b border-slate-100">
                  {COLUNAS_CONFERENCIA.map(([h, f]) => <td key={h} className="py-1 px-2 whitespace-nowrap">{f(r)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
  )
  if (inline) return painel
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>{painel}</div>,
    document.body
  )
}

// Pop-up com a tabela por data da aba: uma linha por data (mais recente primeiro) e o Total no fim.
// colunas = [[título, (linha) => valor]]; a 1ª coluna é a data (à esquerda), as demais números (à direita).
// inline = dentro da página (aba Campanhas Geradas); sem inline, pop-up.
function TabelaPorData({ titulo, colunas, linhas, total, vazio, onClose, inline = false }) {
  const painel = (
      <div className={inline ? 'bg-white rounded-lg shadow-sm border border-slate-200 w-full max-h-[75vh] flex flex-col' : 'bg-white rounded-lg shadow-xl w-full max-w-7xl max-h-[85vh] flex flex-col'} onClick={e => e.stopPropagation()}>
        {!inline && (
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <p className="text-sm font-bold text-slate-900 flex items-center gap-2"><Table2 className="h-4 w-4 text-emerald-600" /> {titulo}</p>
          <button type="button" onClick={onClose} aria-label="Fechar" className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>
        )}
        <div className={`overflow-auto px-4 pb-4 ${inline ? 'pt-2' : ''}`}>
          <table className="w-full text-[11px]">
            <thead className="sticky top-0 z-10 bg-white text-slate-500 uppercase text-[10px] shadow-[0_1px_0_0_#e2e8f0]">
              <tr>{colunas.map(([h], i) => <th key={h} className={`font-bold py-1.5 px-2 border-b border-slate-200 ${i < 1 ? 'text-left' : 'text-right'}`}>{h}</th>)}</tr>
            </thead>
            <tbody className="text-slate-700">
              {linhas.length === 0 && <tr><td colSpan={colunas.length} className="py-6 text-center text-slate-400">{vazio}</td></tr>}
              {[...linhas, ...(linhas.length ? [{ ...total, id: 'Total', data: '' }] : [])].map(l => (
                <tr key={l.id} className={l.id === 'Total' ? 'font-bold bg-slate-50 border-t-2 border-slate-200' : 'border-b border-slate-100'}>
                  {colunas.map(([h, f], i) => <td key={h} className={`py-1 px-2 whitespace-nowrap tabular-nums ${i < 1 ? 'text-left' : 'text-right'}`}>{f(l)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
  )
  if (inline) return painel
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>{painel}</div>,
    document.body
  )
}
const fmtData = (d) => (d ? d.split('-').reverse().join('/') : 'Total')
const taxa = (a, b) => (b > 0 ? `${Math.round((a / b) * 100)}%` : '—')

// Aba Por Data Agendamento › visualizações Por Data Agendamento e Por Cliente (pedido do usuário, 22/12/2026): as
// mesmas contas dos cards e velocímetros (resumoAgendamentos), agrupadas por data ou por cliente.
const COLUNAS_AG_NUMEROS = [
  ['Agendamentos', l => l.total],
  ['Ativos', l => l.ativos],
  ['Passivos', l => l.passivos],
  ['Agendamentos comparecidos', l => l.virouOs],
  ['Agendamentos a comparecer', l => l.aExecutar],
  ['Agendamentos Não comparecidos (No-Show)', l => l.noShow],
  ['Agendamentos cancelados', l => l.cancelados],
  ['Taxa de Agendamento Ativo', l => taxa(l.ativos, l.total)],
  ['Taxa de Agendamento Passivo', l => taxa(l.passivos, l.total)],
  ['Taxa de Agendamento Comparecidos', l => taxa(l.virouOs, l.total)],
  ['Taxa de No-show', l => taxa(l.noShow, l.total)],
  ['Faturamento Total', l => fmtBRL(l.faturamento)],
  ['Ticket médio', l => (l.osGeradas ? fmtBRL(l.faturamento / l.osGeradas) : '—')],
]
const COLUNAS_AG_DATA = [['Data do agendamento', l => fmtData(l.data)], ...COLUNAS_AG_NUMEROS]
const VISOES_AG = ['Dashboard', 'Por Cliente', 'Por Data Agendamento']
const COLUNAS_OS_NUMEROS = [
  ['Quant. O.S.', l => l.passagens],
  ['O.S. com agendamento', l => l.agendadas],
  ['Agendamentos ativos', l => l.ativos],
  ['Agendamentos passivos', l => l.passivos],
  ['O.S. canceladas', l => l.canceladas],
  ['Taxa de Agendamento', l => taxa(l.agendadas, l.passagens)],
  ['Taxa de Agendamento Ativo', l => taxa(l.ativos, l.agendadas)],
  ['Taxa de Agendamento Passivo', l => taxa(l.passivos, l.agendadas)],
  ['Faturamento Total (com agendamento)', l => fmtBRL(l.faturamento)],
  ['Ticket médio (com agendamento)', l => (l.agendadas ? fmtBRL(l.faturamento / l.agendadas) : '—')],
]
const COLUNAS_OS_DATA = [['Data de abertura', l => fmtData(l.data)], ...COLUNAS_OS_NUMEROS]
const VISOES_OS = ['Dashboard', 'Por Cliente', 'Por Data da O.S.']

// Por Cliente: uma linha por cliente (código + nome; nas Motos, que não têm código, pelo nome), com busca.
// Visão "Por Cliente" (22/12/2026) — mesma tabela nas abas Por Data Agendamento e Por Data da O.S.
// Agrupa a lista do período pelo cliente (código + nome nos agendamentos; nome nas O.S.) e soma com o mesmo
// resumo da aba, então os totais batem com o Dashboard e com a visão por data.
function TabelaPorCliente({ lista, carregando, resumo, chave, colunasNumeros, comCodigo, rotuloUltimo, textoCarregando, textoVazio }) {
  const [busca, setBusca] = useState('')
  const linhas = useMemo(() => {
    const m = new Map()
    ;(lista || []).forEach(a => {
      const k = chave(a)
      const g = m.get(k) || m.set(k, { cliente: a.cliente || '(sem nome)', cod: a.cod_cliente, empresas: new Set(), ultimo: '', itens: [] }).get(k)
      g.itens.push(a); if (a.empresa) g.empresas.add(a.empresa)
      if (a.data > g.ultimo) g.ultimo = a.data
    })
    return [...m.entries()].map(([id, g]) => ({ id, cliente: g.cliente, cod: g.cod, empresas: [...g.empresas].join(' / '), ultimo: g.ultimo, qtd: g.itens.length, itens: g.itens, ...resumo(g.itens) }))
      .sort((a, b) => b.qtd - a.qtd || a.cliente.localeCompare(b.cliente, 'pt-BR'))
  }, [lista, resumo, chave])
  const t = busca.trim().toUpperCase()
  const filtradas = t ? linhas.filter(l => [l.cliente, l.cod, l.empresas].some(v => String(v ?? '').toUpperCase().includes(t))) : linhas
  const total = resumo(t ? filtradas.flatMap(l => l.itens) : (lista || []))
  if (!lista) return <p className="text-[11px] text-slate-300">{carregando ? textoCarregando : 'Sem dados.'}</p>
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <input value={busca} onChange={e => setBusca(e.target.value)} placeholder={comCodigo ? 'Buscar cliente, código ou empresa' : 'Buscar cliente ou empresa'}
          className="text-[11px] px-2 py-1 rounded-md border border-slate-300 bg-white w-72 focus:outline-none focus:ring-2 focus:ring-emerald-500/40" />
        <span className="text-[11px] text-slate-300">{filtradas.length.toLocaleString('pt-BR')} cliente(s)</span>
      </div>
      <TabelaPorData inline linhas={filtradas} total={total} vazio={textoVazio}
        colunas={[
          ['Cliente', l => (l.id === 'Total' ? 'Total' : l.cliente)],
          ...(comCodigo ? [['Cód. cliente', l => (l.id === 'Total' ? '' : l.cod ?? '')]] : []),
          ['Empresa', l => (l.id === 'Total' ? '' : l.empresas)],
          [rotuloUltimo, l => (l.id === 'Total' ? '' : fmtData(l.ultimo))],
          ...colunasNumeros,
        ]} />
    </div>
  )
}
const chaveClienteAg = a => `${a.cod_cliente ?? ''}|${String(a.cliente || '').trim().toUpperCase()}`
const chaveClienteOs = o => String(o.cliente || '').trim().toUpperCase()
// Engrenagem › Geração de Campanhas (era uma aba até 16/12/2026): a mesma tela, numa janela sobre o BI.
function JanelaGeracaoCampanhas({ onClose, ...props }) {
  return createPortal(
    <div className="fixed inset-0 z-40 flex items-start justify-center bg-black/40 p-4 overflow-y-auto" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="bg-slate-50 rounded-lg shadow-xl w-full max-w-6xl my-4">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-white rounded-t-lg">
          <p className="text-sm font-bold text-slate-900 flex items-center gap-2"><Calendar className="h-4 w-4 text-emerald-600" /> Geração de Campanhas</p>
          <button type="button" onClick={onClose} aria-label="Fechar" className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4"><CalculadoraDatasAgendamento {...props} onFechar={onClose} /></div>
      </div>
    </div>,
    document.body
  )
}

// ── Geração de Campanhas (engrenagem) ─────────────────────────────────────────────────────────────────────────────
// Calcula as 3 datas do filtro de O.S. no Dealer.net (tabela OS, coluna Data de Criação) que trazem os clientes
// que devem ser agendados — mesma conta da planilha:
//   Data inicial = data da campanha  − Passagem anterior (dias)   → Condição "MAIOR OU IGUAL A"
//   Data final   = Data inicial + Range (dias)                      → Condição "MENOR OU IGUAL A"
//   Restrição    = dia seguinte à Data final                        → Restrição "MAIOR OU IGUAL A" (tira quem já voltou)
// Passagem anterior e Range ficam guardados neste navegador.
const CHAVE_DATAS_AG = 'bi_agendamento_datas_agendar'
const isoHoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const somaDiasIso = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const brDe = (iso) => (iso ? iso.split('-').reverse().join('/') : '—')

// Janela do botão Histórico (aba Geração de Campanhas): as gerações gravadas em bi_agendamento_geracoes,
// mais recente primeiro (até 200).
function JanelaHistoricoGeracoes({ onClose }) {
  const [linhas, setLinhas] = useState(null)
  const [erro, setErro] = useState('')
  // Gerado por: o banco guarda o e-mail; a tela mostra o nome do usuário do sistema (cadastro de Usuários).
  const [nomePorEmail, setNomePorEmail] = useState(new Map())
  useEffect(() => {
    apiService.getBiAgendamentoGeracoes().then(setLinhas).catch(e => { setErro(e.message || String(e)); setLinhas([]) })
    apiService.getUsuarios()
      .then(us => setNomePorEmail(new Map((us || []).filter(u => u.email).map(u => [u.email.toLowerCase(), u.nome || u.nome_completo || u.email]))))
      .catch(() => {})
  }, [])
  const br = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '—')
  const colunas = [
    ['Gerado em', l => new Date(l.gerado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })],
    ['Gerado por', l => (l.gerado_por ? nomePorEmail.get(l.gerado_por.toLowerCase()) || l.gerado_por : '—')],
    ['Data da campanha', l => br(l.data_campanha)],
    ['Clientes que passaram a mais de (Dias)', l => l.passagem_anterior_dias],
    ['Range (dias)', l => l.range_dias],
    ['Data inicial', l => br(l.data_inicial)],
    ['Data final', l => br(l.data_final)],
    ['Restrição', l => br(l.data_restricao)],
    ['Data Inicial Distribuição', l => `${br(l.data_inicial_distribuicao)} ${String(l.hora_distribuicao || '').slice(0, 5)}`.trim()],
    ['Intervalo (Minutos)', l => l.intervalo_minutos],
    ['Agendador', l => l.agendador_funcionario],
  ]
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="bg-white rounded-lg shadow-xl w-full max-w-7xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <p className="text-sm font-bold text-slate-900 flex items-center gap-2"><ListChecks className="h-4 w-4 text-emerald-600" /> Histórico de gerações de campanhas</p>
          <button type="button" onClick={onClose} aria-label="Fechar" className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="overflow-auto p-4">
          {linhas === null ? <p className="text-[11px] text-slate-400">Carregando...</p>
            : erro ? <p className="text-[11px] text-red-600">Não foi possível ler o histórico: {erro}</p>
            : !linhas.length ? <p className="text-[11px] text-slate-400">Nenhuma geração gravada ainda.</p>
            : (
              <table className="w-full text-[11px] text-slate-700">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 sticky top-0">
                  <tr>{colunas.map(([t]) => <th key={t} className="text-left font-bold px-2 py-1.5 whitespace-nowrap">{t}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {linhas.map(l => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      {colunas.map(([t, f]) => <td key={t} className="px-2 py-1.5 whitespace-nowrap">{f(l)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
        </div>
      </div>
    </div>,
    document.body
  )
}

// Campo do Agendador com busca: digitar filtra os funcionários (nome ou empresa, sem acento e sem maiúsculas);
// clicar ou Enter escolhe; Esc fecha. Campo vazio = nenhum escolhido.
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
function BuscaAgendador({ agendadores, valor, onEscolher, className }) {
  const escolhido = agendadores.find(a => a.id === valor)
  const rotulo = (a) => `${a.nome}${a.empresa ? ` — ${a.empresa}` : ''}`
  const [texto, setTexto] = useState('')
  const [aberto, setAberto] = useState(false)
  const [marcado, setMarcado] = useState(0)
  useEffect(() => { setTexto(escolhido ? rotulo(escolhido) : '') }, [valor, escolhido?.id])
  const termo = semAcento(texto)
  const lista = (aberto && escolhido && texto === rotulo(escolhido) ? agendadores : agendadores.filter(a => semAcento(rotulo(a)).includes(termo))).slice(0, 50)
  const escolher = (a) => { onEscolher(a.id); setTexto(rotulo(a)); setAberto(false) }
  return (
    <div className="relative">
      <input type="text" value={texto} placeholder="Buscar funcionário..."
        onFocus={e => { setAberto(true); setMarcado(0); e.target.select() }}
        onBlur={() => setTimeout(() => { setAberto(false); setTexto(escolhido ? rotulo(escolhido) : '') }, 150)}
        onChange={e => { setTexto(e.target.value); setAberto(true); setMarcado(0); if (!e.target.value) onEscolher('') }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setMarcado(m => Math.min(m + 1, lista.length - 1)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setMarcado(m => Math.max(m - 1, 0)) }
          else if (e.key === 'Enter' && lista[marcado]) { e.preventDefault(); escolher(lista[marcado]) }
          else if (e.key === 'Escape') setAberto(false)
        }}
        className={className} />
      {aberto && (
        <div className="absolute z-30 mt-1 w-full max-h-60 overflow-auto rounded-md border border-slate-200 bg-white shadow-lg text-xs">
          {lista.length ? lista.map((a, i) => (
            <button key={a.id} type="button" onMouseDown={e => { e.preventDefault(); escolher(a) }} onMouseEnter={() => setMarcado(i)}
              className={`block w-full text-left px-2.5 py-1.5 ${i === marcado ? 'bg-emerald-50 text-emerald-800' : 'text-slate-700'} ${a.id === valor ? 'font-semibold' : ''}`}>
              {a.nome}{a.empresa && <span className="text-slate-400"> — {a.empresa}</span>}
            </button>
          )) : <p className="px-2.5 py-2 text-slate-400">Nenhum funcionário encontrado.</p>}
        </div>
      )}
    </div>
  )
}

function CalculadoraDatasAgendamento({ campanhas, empresasSel = [], permiteEmpresa = () => true, onFechar }) {
  const salvo = (() => { try { return JSON.parse(localStorage.getItem(CHAVE_DATAS_AG) || '{}') } catch { return {} } })()
  const [referencia, setReferencia] = useState(isoHoje())
  // Data Inicial Distribuição: digitada pelo usuário; vai no Excel do botão Gerar campanhas (coluna própria).
  const [distribuicao, setDistribuicao] = useState(isoHoje())
  // Hora da distribuição (padrão 08:00): no Excel vai junto com a data, numa célula de data "dd/mm/aaaa hh:mm".
  const [horaDistribuicao, setHoraDistribuicao] = useState('08:00')
  const horaOk = /^([01]\d|2[0-3]):[0-5]\d$/.test(horaDistribuicao)
  // Intervalo (Minutos): digitado; vai no Excel (coluna própria) e fica guardado neste navegador.
  // Padrão 10 minutos; o usuário pode alterar (o valor alterado fica guardado neste navegador).
  const [intervalo, setIntervalo] = useState(String(salvo.intervalo === undefined || salvo.intervalo === '' ? 10 : salvo.intervalo))
  const nIntervalo = Number(intervalo)
  const intervaloOk = intervalo !== '' && Number.isInteger(nIntervalo) && nIntervalo >= 0
  // Agendador: funcionários ATIVOS do cadastro de Funcionários, só das empresas do seletor Empresas do cabeçalho
  // (vazio = todas as liberadas ao usuário). O nome do funcionário vai no Excel.
  const [funcionarios, setFuncionarios] = useState([])
  const [agendadorId, setAgendadorId] = useState('')
  useEffect(() => {
    apiService.getFuncionarios()
      .then(l => setFuncionarios((l || []).filter(f => f.ativo !== false && !f.data_demissao && f.nome_funcionario)))
      .catch(() => setFuncionarios([]))
  }, [])
  // Só cargos ligados ao agendamento (pedido do usuário, 09/12/2026): o nome do cargo contém "agendamento",
  // "agendador" ou "gerente de qualidade" (sem acento e sem maiúsculas).
  const CARGOS_AGENDADOR = ['agendamento', 'agendador', 'gerente de qualidade']
  const agendadores = useMemo(() => funcionarios
    .filter(f => CARGOS_AGENDADOR.some(c => semAcento(f.cargo_nome).includes(c)))
    .filter(f => permiteEmpresa(f.empresa_id) && (!empresasSel.length || empresasSel.includes(f.empresa_id)))
    .map(f => ({ id: f.id, nome: f.nome_funcionario, empresa: f.empresa_nome || '' })),
  [funcionarios, empresasSel, permiteEmpresa])
  // Trocou as empresas e o escolhido saiu da lista: limpa.
  useEffect(() => { if (agendadorId && !agendadores.some(a => a.id === agendadorId)) setAgendadorId('') }, [agendadores, agendadorId])
  const usuario = agendadores.find(a => a.id === agendadorId)?.nome || '' // nome do funcionário (vai no Excel)
  const [passagem, setPassagem] = useState(String(salvo.passagem ?? 60))
  const [range, setRange] = useState(String(salvo.range ?? 7))
  const [copiado, setCopiado] = useState(null)
  useEffect(() => {
    try { localStorage.setItem(CHAVE_DATAS_AG, JSON.stringify({ passagem: Number(passagem) || 0, range: Number(range) || 0, intervalo })) } catch {}
  }, [passagem, range, intervalo])

  const nPass = Number(passagem), nRange = Number(range)
  // Data da campanha não pode ser antes de hoje (pedido do usuário, 16/12/2026).
  const hoje = isoHoje()
  const dataPassada = !!referencia && referencia < hoje
  const valido = referencia && !dataPassada && Number.isInteger(nPass) && nPass >= 0 && Number.isInteger(nRange) && nRange >= 0
  const inicial = valido ? somaDiasIso(referencia, -nPass) : null
  const final = valido ? somaDiasIso(inicial, nRange) : null
  const restricao = valido ? somaDiasIso(final, 1) : null

  // Botão Gerar: grava no SharePoint (Agendamentos - CRM › GERACAO DE CAMPANHAS › Geracao_Campanhas_Datas.xlsx)
  // o Excel com as 3 linhas da tabela, para o Robert Automation ler. Cada Gerar substitui o arquivo anterior.
  const [gerando, setGerando] = useState(false)
  const [avisoGerar, setAvisoGerar] = useState(null) // { ok, texto }
  const [historicoAberto, setHistoricoAberto] = useState(false)
  // Verificação antes de gerar (pedido do usuário, 09/12/2026), com as campanhas já lidas (RCR038 + RCR017 + ROF037):
  //  • campanha já gerada no dia da Data Inicial Distribuição;
  //  • contatos a realizar (não agendados e sem contato encerrado) nas campanhas dos 30 dias antes dessa data —
  //    a mesma janela em que um contato ainda pode virar agendamento.
  const verificacao = useMemo(() => {
    if (!campanhas || !distribuicao) return null
    const desde = somaDiasIso(distribuicao, -30)
    const doDia = campanhas.filter(r => r.data === distribuicao)
    const recentes = agendamentoUmaVez(campanhas.filter(r => r.data && r.data >= desde && r.data <= distribuicao))
    const porDia = {}
    recentes.filter(r => !r.agendamento && !r.contato_realizado).forEach(r => { porDia[r.data] = (porDia[r.data] || 0) + 1 })
    const dias = Object.entries(porDia).sort((a, b) => a[0].localeCompare(b[0]))
    return {
      campanhasDoDia: new Set(doDia.map(r => r.id_campanha_execucao)).size,
      contatosDoDia: doDia.length,
      aRealizar: dias.reduce((t, [, n]) => t + n, 0),
      dias,
    }
  }, [campanhas, distribuicao])
  const temPendencia = !!verificacao && (verificacao.campanhasDoDia > 0 || verificacao.aRealizar > 0)
  // Campanha pendente de execução (pedido do usuário, 17/12/2026): geração com data da campanha de hoje em diante que o
  // robô ainda não executou — executada = já existe arquivo RCR038 com essa data na pasta CAMPANHA CRM. O arquivo do
  // robô é um só: enquanto houver pendente, não deixa gerar outra data (refazer a MESMA data continua liberado).
  const [geracoes, setGeracoes] = useState(null)
  const lerGeracoes = () => apiService.getBiAgendamentoGeracoes(50).then(setGeracoes).catch(() => setGeracoes([]))
  useEffect(() => { lerGeracoes() }, [])
  const pendentes = useMemo(() => {
    if (!geracoes || !campanhas) return []
    const executadas = new Set(campanhas.map(r => r.data).filter(Boolean))
    return geracoes.filter(g => g.data_campanha >= hoje && !executadas.has(g.data_campanha))
      .sort((a, b) => a.data_campanha.localeCompare(b.data_campanha))
  }, [geracoes, campanhas, hoje])
  const bloqueadoPorPendente = pendentes.some(g => g.data_campanha !== referencia)
  // Alerta em vermelho (janela própria, não a confirmação padrão): resolve true = Confirmar, false = Cancelar.
  const [alerta, setAlerta] = useState(null) // { titulo, itens: [{ titulo, texto }], pergunta, textoConfirmar, textoCancelar, resolver }
  const confirmarAlerta = (dados) => new Promise(resolver => setAlerta({ ...dados, resolver }))
  const fecharAlerta = (ok) => { alerta?.resolver(ok); setAlerta(null) }
  const gerarArquivo = async () => {
    if (temPendencia) {
      const v = verificacao
      const itens = []
      if (v.campanhasDoDia) itens.push({ titulo: `${v.campanhasDoDia} campanha(s) já gerada(s) em ${brDe(distribuicao)}`, texto: `${v.contatosDoDia} contatos nessas campanhas.` })
      if (v.aRealizar) itens.push({ titulo: `${v.aRealizar} contato(s) a realizar nas campanhas dos últimos 30 dias`, texto: v.dias.map(([d, n]) => `${brDe(d)}: ${n}`).join(' · ') })
      const ok = await confirmarAlerta({
        titulo: 'Atenção antes de gerar uma nova campanha', itens,
        pergunta: 'Gerar a campanha mesmo assim?', textoConfirmar: 'Gerar mesmo assim', textoCancelar: 'Cancelar',
      })
      if (!ok) return
    }
    setGerando(true); setAvisoGerar(null)
    try {
      const enviar = async (sobrescrever) => {
        const r = await fetch(`${BACKEND_URL}/api/agendamento-crm/geracao-campanhas/gerar`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
            referencia, passagem: nPass, range: nRange, inicial, final, restricao, distribuicao, horaDistribuicao,
            intervalo: nIntervalo, usuario, agendadorId, sobrescrever,
          }),
        })
        return [r, await r.json().catch(() => ({}))]
      }
      let [r, j] = await enviar(false)
      // Já existe geração para esta data da campanha: pergunta se sobrescreve (o Excel e o registro no histórico).
      if (r.status === 409 && j.error === 'ja_existe') {
        const ex = j.existente || {}
        const quando = ex.gerado_em ? new Date(ex.gerado_em).toLocaleString('pt-BR') : '—'
        // Nome do usuário que gerou (o banco guarda o e-mail).
        const us = await apiService.getUsuarios().catch(() => [])
        const u = (us || []).find(x => x.email && ex.gerado_por && x.email.toLowerCase() === ex.gerado_por.toLowerCase())
        const nomeGeradoPor = u ? (u.nome || u.nome_completo || u.email) : ex.gerado_por
        const ok = await confirmarAlerta({
          titulo: `A campanha de ${brDe(referencia)} já foi gerada`,
          itens: [{ titulo: `Gerada em ${quando}`, texto: `Por ${nomeGeradoPor || '—'} · Agendador: ${ex.agendador_funcionario || '—'}` }],
          pergunta: 'Deseja sobrescrever? A geração anterior (arquivo e histórico) será substituída por esta.',
          textoConfirmar: 'Sobrescrever', textoCancelar: 'Não sobrescrever',
        })
        if (!ok) { setAvisoGerar({ ok: false, texto: `Nada foi gerado: a campanha de ${brDe(referencia)} já tinha sido gerada.` }); return }
        ;[r, j] = await enviar(true)
      }
      if (r.status === 409 && j.error === 'pendente') {
        setAvisoGerar({ ok: false, texto: `Nada foi gerado: a campanha de ${brDe(j.pendente?.data_campanha)} ainda não foi executada pelo robô.` })
        lerGeracoes()
        return
      }
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`)
      lerGeracoes()
      setAvisoGerar(j.gravadoNoBanco
        ? { ok: true, texto: `Campanha gravada e arquivo ${j.arquivo} gerado em ${new Date(j.geradoEm).toLocaleString('pt-BR')} (${j.pasta}).` }
        : { ok: false, texto: `Arquivo ${j.arquivo} gerado (${j.pasta}), mas não foi possível gravar no banco de dados: ${j.erroBanco}` })
    } catch (e) {
      setAvisoGerar({ ok: false, texto: `Não foi possível gerar o arquivo: ${e.message || e}` })
    } finally {
      setGerando(false)
    }
  }
  const copiar = (txt, k) => {
    try { navigator.clipboard?.writeText(txt) } catch {}
    setCopiado(k); setTimeout(() => setCopiado(c => (c === k ? null : c)), 1500)
  }
  const campo = 'w-full text-sm font-semibold p-2 border border-slate-300 rounded-md bg-white text-slate-800 focus:ring-2 focus:ring-blue-500/20'
  const linhasDealer = [
    { k: 'c1', tipo: 'Condição', operador: 'MAIOR OU IGUAL A', valor: inicial, obs: 'Data inicial' },
    { k: 'c2', tipo: 'Condição', operador: 'MENOR OU IGUAL A', valor: final, obs: 'Data final' },
    { k: 'r1', tipo: 'Restrição', operador: 'MAIOR OU IGUAL A', valor: restricao, obs: 'Dia seguinte à data final — tira quem já voltou' },
  ]

  return (
    <div className="space-y-4">
    {/* Orientação de como funciona (pedido do usuário, 16/12/2026). */}
    <div className="flex gap-3 bg-blue-50 border border-blue-200 rounded-lg p-4 text-[12px] text-slate-700 leading-relaxed">
      <Info className="h-5 w-5 text-blue-600 shrink-0 mt-0.5" />
      <div className="space-y-1.5">
        <p className="font-bold text-blue-800">Como funciona a Geração de Campanhas</p>
        <p>Depois de informar os parâmetros e clicar em <strong>Gerar campanhas</strong>, o sistema grava um arquivo que o <strong>Robert Automation</strong> lê todos os dias.</p>
        <p>O robô só cria as campanhas quando a <strong>data da campanha</strong> for igual à data do dia em que ele estiver executando, usando os parâmetros informados.</p>
        <p><strong>Exemplo:</strong> se hoje é 15/12 e você informar a data da campanha 20/12, as campanhas serão criadas somente no dia 20/12, quando o robô executar nessa data.</p>
      </div>
    </div>
    {/* Aviso (antes de clicar em Gerar campanhas), logo abaixo de Como funciona (pedido do usuário, 17/12/2026):
        campanha já gerada na Data Inicial Distribuição e contatos a realizar nas campanhas dos últimos 30 dias. */}
    {temPendencia && (
      <div className="rounded-lg border-2 border-red-300 bg-red-50 overflow-hidden">
        <p className="flex items-center gap-1.5 px-4 py-1.5 bg-red-600 text-white text-[11px] font-bold uppercase tracking-wide">
          <AlertTriangle className="h-3.5 w-3.5" /> Atenção
        </p>
        <div className="px-4 py-3 space-y-1.5 text-xs text-red-700">
          {verificacao.campanhasDoDia > 0 && <p>Já existe(m) <strong>{verificacao.campanhasDoDia}</strong> campanha(s) gerada(s) em {brDe(distribuicao)} ({verificacao.contatosDoDia} contatos).</p>}
          {verificacao.aRealizar > 0 && <p><strong>{verificacao.aRealizar}</strong> contato(s) a realizar nas campanhas dos últimos 30 dias: {verificacao.dias.map(([d, n]) => `${brDe(d)} (${n})`).join(', ')}.</p>}
        </div>
      </div>
    )}
    {pendentes.length > 0 && (
      <div className="flex gap-3 bg-amber-50 border border-amber-300 rounded-lg p-4 text-[12px] text-slate-700 leading-relaxed">
        <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="space-y-1.5">
          <p className="font-bold text-amber-800">Campanha pendente de execução pelo robô</p>
          {pendentes.map(g => (
            <p key={g.id}>
              Data da campanha <strong>{brDe(g.data_campanha)}</strong> · distribuição {brDe(g.data_inicial_distribuicao)} {String(g.hora_distribuicao || '').slice(0, 5)} · Agendador {g.agendador_funcionario || '—'} · gerada em {g.gerado_em ? new Date(g.gerado_em).toLocaleString('pt-BR') : '—'}
            </p>
          ))}
          <p>Só é possível gerar uma nova campanha depois que o robô executar esta (quando o arquivo RCR038 da data chegar na pasta CAMPANHA CRM). Para corrigir a pendente, gere de novo com a mesma data da campanha.</p>
        </div>
      </div>
    )}
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] gap-4">
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-4 space-y-3">
        <p className="text-xs font-bold text-slate-700 uppercase">Parâmetros</p>
        <label className="block">
          <span className="text-[10px] font-bold text-slate-500 uppercase">Data da campanha</span>
          <input type="date" min={hoje} value={referencia} onChange={e => setReferencia(e.target.value)} className={`${campo}${dataPassada ? ' border-red-500' : ''}`} />
        </label>
        <label className="block">
          <span className="text-[10px] font-bold text-slate-500 uppercase">Clientes que passaram a mais de (Dias)</span>
          <input type="number" min="0" value={passagem} onChange={e => setPassagem(e.target.value)} className={`${campo} bg-yellow-50`} />
        </label>
        <label className="block">
          <span className="text-[10px] font-bold text-slate-500 uppercase">Range — intervalo (dias) Veículos que passaram</span>
          <input type="number" min="0" value={range} onChange={e => setRange(e.target.value)} className={`${campo} bg-yellow-50`} />
        </label>
        <div className="rounded-md bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 space-y-1">
          <p className="font-bold text-slate-500 text-[10px] uppercase">Veículos que passaram</p>
          <p>Data inicial: <strong>{brDe(inicial)}</strong></p>
          <p>Data final: <strong>{brDe(final)}</strong></p>
        </div>
        {dataPassada ? <p className="text-[11px] text-red-600">A data da campanha não pode ser anterior a hoje ({brDe(hoje)}).</p>
          : !valido && <p className="text-[11px] text-red-600">Informe a data e dias inteiros (0 ou mais).</p>}
        {!campanhas && <p className="text-[11px] text-slate-400">Carregando as campanhas para verificar contatos em aberto...</p>}
      </div>

      <div className="bg-white border border-slate-200 rounded-lg shadow-sm p-4">
        <p className="text-xs font-bold text-slate-700 uppercase mb-1">Preencher no Dealer.net</p>
        <p className="text-[11px] text-slate-500 mb-3">Filtro da tabela <strong>OS</strong>, coluna <strong>Data de Criação</strong>. Clique na data para copiar.</p>
        <table className="w-full text-xs border border-slate-200 rounded-md overflow-hidden">
          <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 font-bold">
            <tr><th className="text-left p-2">Tipo</th><th className="text-left p-2">Tabela</th><th className="text-left p-2">Coluna</th><th className="text-left p-2">Operador</th><th className="text-left p-2">Operador Valor</th><th className="text-left p-2">Referência</th></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {linhasDealer.map(l => (
              <tr key={l.k}>
                <td className="p-2 font-semibold text-slate-700">{l.tipo}</td>
                <td className="p-2 text-slate-600">OS</td>
                <td className="p-2 text-slate-600">Data de Criação</td>
                <td className="p-2 text-slate-600">{l.operador}</td>
                <td className="p-2">
                  <button type="button" disabled={!l.valor} onClick={() => copiar(brDe(l.valor), l.k)} title="Copiar"
                    className="px-2 py-1 rounded-md bg-yellow-100 hover:bg-yellow-200 text-slate-900 font-bold font-mono transition-colors disabled:opacity-50">
                    {brDe(l.valor)}
                  </button>
                  {copiado === l.k && <span className="ml-2 text-[10px] text-emerald-600 font-semibold">copiado</span>}
                </td>
                <td className="p-2 text-[11px] text-slate-500">{l.obs}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[10px] text-slate-400 mt-3 leading-relaxed">
          Conta: Data inicial = data da campanha − {Number.isFinite(nPass) ? nPass : 'N'} dias · Data final = data inicial + {Number.isFinite(nRange) ? nRange : 'N'} dias ·
          Restrição = dia seguinte à data final.
        </p>
        {/* Data Inicial Distribuição, Hora da distribuição e Intervalo (Minutos) lado a lado; Agendador abaixo. Vão no Excel do Gerar campanhas. */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-[10px] font-bold text-slate-500 uppercase">Data Inicial Distribuição</span>
            <input type="date" value={distribuicao} onChange={e => setDistribuicao(e.target.value)} className={campo} />
          </label>
          <label className="block">
            <span className="text-[10px] font-bold text-slate-500 uppercase">Hora da distribuição</span>
            <input type="time" value={horaDistribuicao} onChange={e => setHoraDistribuicao(e.target.value)} className={campo} />
          </label>
          <label className="block">
            <span className="text-[10px] font-bold text-slate-500 uppercase">Intervalo (Minutos)</span>
            <input type="number" min="0" step="1" value={intervalo} onChange={e => setIntervalo(e.target.value)} className={`${campo} bg-yellow-50`} />
          </label>
          {/* Usuário abaixo da Data Inicial Distribuição e do Intervalo, na largura dos dois. */}
          <div className="block sm:col-span-3">
            <span className="text-[10px] font-bold text-slate-500 uppercase">Agendador</span>
            {/* Busca rápida: digitar parte do nome (ou da empresa) filtra a lista; clicar escolhe. */}
            <BuscaAgendador agendadores={agendadores} valor={agendadorId} onEscolher={setAgendadorId} className={campo} />
          </div>
        </div>
        {/* Gerar campanhas (à direita): grava o Excel destas datas no SharePoint para o Robert Automation. */}
        <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
          {avisoGerar && <p className={`text-[11px] ${avisoGerar.ok ? 'text-emerald-700' : 'text-red-600'}`}>{avisoGerar.texto}</p>}
          <button type="button" onClick={() => setHistoricoAberto(true)} title="Gerações de campanhas já gravadas"
            className="flex items-center gap-1.5 px-4 py-2 rounded-md border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-sm transition-colors">
            <ListChecks className="h-3.5 w-3.5" /> Histórico
          </button>
          <button type="button" onClick={gerarArquivo} disabled={!valido || !distribuicao || !horaOk || !intervaloOk || !usuario || gerando || bloqueadoPorPendente || geracoes === null}
            title={bloqueadoPorPendente ? 'Há campanha pendente de execução pelo robô' : 'Gravar no SharePoint o Excel com estas datas para o Robert Automation ler'}
            className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
            <RefreshCw className={`h-3.5 w-3.5 ${gerando ? 'animate-spin' : 'hidden'}`} />
            {gerando ? 'Gerando...' : 'Gerar campanhas'}
          </button>
          {onFechar && (
            <button type="button" onClick={onFechar}
              className="flex items-center gap-1.5 px-4 py-2 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-sm transition-colors">
              <X className="h-3.5 w-3.5" /> Fechar
            </button>
          )}
        </div>
        {historicoAberto && <JanelaHistoricoGeracoes onClose={() => setHistoricoAberto(false)} />}
        {alerta && createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => fecharAlerta(false)}>
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden border-2 border-red-500" onClick={e => e.stopPropagation()}>
              <div className="flex items-center gap-3 px-5 py-3.5 bg-red-600 text-white">
                <AlertTriangle className="h-6 w-6 shrink-0" />
                <p className="text-sm font-bold uppercase tracking-wide">{alerta.titulo}</p>
              </div>
              <div className="p-5 space-y-2.5">
                {alerta.itens.map((it, i) => (
                  <div key={i} className="flex gap-2.5 rounded-md border border-red-200 bg-red-50 p-3">
                    <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-red-600" />
                    <div>
                      <p className="text-sm font-bold text-red-700">{it.titulo}</p>
                      {it.texto && <p className="text-xs text-red-600 mt-0.5">{it.texto}</p>}
                    </div>
                  </div>
                ))}
                <p className="pt-1 text-sm font-semibold text-slate-800">{alerta.pergunta}</p>
              </div>
              <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-200 bg-slate-50">
                <button type="button" onClick={() => fecharAlerta(false)} autoFocus
                  className="px-4 py-2 rounded-md border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-100">{alerta.textoCancelar}</button>
                <button type="button" onClick={() => fecharAlerta(true)}
                  className="px-4 py-2 rounded-md bg-red-600 text-sm font-semibold text-white hover:bg-red-700">{alerta.textoConfirmar}</button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      </div>
    </div>
    </div>
  )
}

// Passante e Interno só existem nas Motos (MicroWork) e contam como passivo (pedido do usuário, 10/12/2026).
const PASSIVOS_TIPOS = ['Receptivo', 'Presencial', 'Internet', 'Passante', 'Interno']
// Fontes dos agendamentos: Trucks = ROF037 (Dealer.net); Motos = API MicroWork. Somadas em todos os números.
const FONTES_AGENDAMENTO = ['ROF037', 'MICROWORK']
const fonteAgendamento = (a) => FONTES_AGENDAMENTO.includes(a.fonte)
// Compareceu = tem O.S.; nas Motos o MicroWork diz que virou O.S. mesmo quando o número não é achado pelo chassi.
const compareceuAg = (a) => !!a.os || !!a.compareceu
const somaTotal = (oses) => oses.reduce((t, o) => t + (o.total || 0), 0)

// O.S. veio de agendamento = a O.S. (empresa + número) está no ROF037 — o ROF037 é a fonte padrão dos
// agendamentos da Trucks em todas as abas (a coluna Agendador do ROF001 não é mais usada). Motos: ligada no backend pelo chassi.
const veioDeAgendamento = (o) => FONTES_AGENDAMENTO.includes(o.fonte_tipo_agendamento)

// Contagens da aba Por Data da O.S. (cards e tabela por data de abertura).
// Canceladas (28/12/2026): só a contagem própria; o resto continua sem elas.
function resumoPassagens(lista) {
  const oses = lista.filter(o => o.situacao !== 'Cancelada')
  const agend = oses.filter(veioDeAgendamento)
  return {
    canceladas: lista.length - oses.length,
    passagens: oses.length,
    agendadas: agend.length,
    ativos: oses.filter(o => o.tipo_agendamento === 'Ativo').length,
    passivos: oses.filter(o => PASSIVOS_TIPOS.includes(o.tipo_agendamento)).length,
    faturamento: somaTotal(agend),
  }
}

// Contagens da aba Por Data Agendamento (cards e tabela por data do agendamento). `lista` já traz o desfecho.
function resumoAgendamentos(lista) {
  const conta = (f) => lista.filter(f).length
  const ativo = (a) => a.tipo === 'Ativo'
  const passivo = (a) => PASSIVOS_TIPOS.includes(a.tipo)
  const oses = new Map()
  lista.filter(a => a.desfecho === 'virouOs' && a.osRow).forEach(a => oses.set(`${a.empresa}#${a.os}`, a.osRow))
  return {
    total: lista.length,
    ativos: conta(ativo),
    passivos: conta(passivo),
    virouOs: conta(a => a.desfecho === 'virouOs'),
    virouOsAtivo: conta(a => ativo(a) && a.desfecho === 'virouOs'),
    virouOsPassivo: conta(a => passivo(a) && a.desfecho === 'virouOs'),
    noShow: conta(a => a.desfecho === 'noShow'),
    aExecutar: conta(a => a.desfecho === 'aExecutar'),
    cancelados: conta(a => a.desfecho === 'cancelado'),
    osGeradas: oses.size,
    faturamento: somaTotal([...oses.values()]),
  }
}

// Cada atendimento da campanha continua uma linha (o veículo aparece quantas vezes foi distribuído), mas cada
// agendamento do ROF037 conta UMA vez: fica na 1ª campanha do veículo (data mais antiga). As outras linhas do
// mesmo veículo com o mesmo agendamento ficam como NÃO agendadas (com o motivo do RCR017 delas);
// agendamento_repetido + repetido_de guardam o agendamento e a campanha onde ele contou, p/ a conferência.
function agendamentoUmaVez(rows) {
  const vistos = new Map() // veículo + agendamento → linha onde contou
  return [...rows]
    .sort((a, b) => a.data.localeCompare(b.data) || a.id_campanha_execucao - b.id_campanha_execucao)
    .map(r => {
      if (!r.agendamento) return r
      const k = `${r.chassi.toUpperCase()}#${r.id_cliente}#${r.agendamento.criado}#${r.agendamento.data_agendamento}`
      const primeira = vistos.get(k)
      if (!primeira) { vistos.set(k, r); return r }
      return { ...r, agendamento: null, agendamento_repetido: r.agendamento, repetido_de: primeira }
    })
}

// Contagens das campanhas (cards da aba Por Campanhas e tabela por campanha) — regras no manual.
// rows = atendimentos já passados por agendamentoUmaVez.
function resumoContatos(rows) {
  const n = {
    campanhas: new Set(rows.map(r => r.id_campanha_execucao)).size,
    contatos: rows.length,
    agendados: rows.filter(r => r.agendamento).length,
    osAberta: 0, programados: 0, noShow: 0,
    encerrados: 0, faltaContatar: 0, emAndamento: 0, // emAndamento = parte do Contatos a realizar que já teve contato sem resultado
    motivos: {}, // motivo de encerramento → não agendados
  }
  n.naoAgendados = n.contatos - n.agendados
  rows.forEach(r => {
    const k = situacaoDe(r.agendamento); if (k) n[k]++
    if (r.agendamento) return
    if (r.contato_realizado) {
      n.encerrados++
      // Um motivo por cliente: o do contato mais recente. Sem motivo = registrou agendamento ("Serviços:") no CRM,
      // mas não há agendamento Ativo no ROF037 dentro da regra.
      const m = r.motivo_final || 'Agendamento no CRM sem Ativo no ROF037'
      n.motivos[m] = (n.motivos[m] || 0) + 1
    } else {
      n.faltaContatar++
      if (r.contato_registrado) n.emAndamento++
    }
  })
  return n
}

// Consulta de agendamentos (aba Por Data Agendamento): um agendamento do ROF037 por linha, com filtros e Excel.
const COLUNAS_CONSULTA = [
  ['Data agendada', a => fmtData(a.data)],
  ['Criado em', a => (a.criado ? fmtData(a.criado) : '')],
  ['Empresa', a => a.empresa],
  ['Cód. cliente', a => a.cod_cliente ?? ''],
  ['Cliente', a => a.cliente],
  ['Chassi', a => a.chassi],
  ['Placa', a => a.placa],
  ['Modelo', a => a.modelo],
  ['Tipo', a => a.tipo],
  ['Agendador', a => a.agendador],
  ['Status', a => a.status_origem || a.status],
  ['Desfecho', a => a.desfecho],
  ['O.S.', a => a.os ?? ''],
  ['Abertura da O.S.', a => (a.data_abertura ? fmtData(a.data_abertura) : '')],
  ['Serviço / Tipo de O.S.', a => (a.servicos || []).join(' / ')],
  ['Nº de serviços', a => (a.servicos || []).length || ''],
  ['Observação', a => a.obs],
  ['Cancelado em', a => (a.data_cancelamento ? fmtData(a.data_cancelamento) : '')],
  ['Motivo do cancelamento', a => a.motivo_cancelamento],
  ['Veio de campanha?', a => (a.tipo !== 'Ativo' ? '' : a.campanhas.length ? 'Sim' : 'Não')],
  // Um veículo pode estar em mais de uma campanha na janela: lista todas, cada uma com a sua data e os dias.
  ['Campanha(s) (data)', a => a.campanhas.map(c => `${c.id_campanha_execucao} (${fmtData(c.data)})`).join(', ')],
  ['Atendimento(s)', a => a.campanhas.map(c => c.id_atendimento).filter(Boolean).join(', ')],
  ['Dias após a campanha', a => a.campanhas.map(c => diasEntre(c.data, a.criado)).join(', ')],
  ['Nº de campanhas', a => (a.campanhas.length || '')],
]
const FILTROS_CONSULTA = {
  // Desde 28/12/2026 os cancelados contam em Agendamentos realizados, Ativos e Passivos — os filtros seguem os cards.
  'Todos': () => true,
  'Ativos': a => a.tipo === 'Ativo',
  'Ativos de campanha': a => a.tipo === 'Ativo' && a.campanhas.length > 0,
  'Ativos sem campanha': a => a.tipo === 'Ativo' && !a.campanhas.length,
  'Passivos': a => PASSIVOS_TIPOS.includes(a.tipo),
  'Com mais de um serviço': a => a.status !== 'CAN' && (a.servicos || []).length > 1,
  'Cancelados': a => a.status === 'CAN',
}
// Janela de consulta linha a linha (um registro por linha), com filtros, busca e exportação para Excel.
// colunas = [[título, (linha) => valor]]; filtros = { nome: (linha) => bool } (o 1º é o padrão);
// busca = (linha) => [valores onde procurar]; largas = colunas de texto longo (quebram linha).
function JanelaConsulta({ titulo, lista: todos, carregando, onClose, colunas, filtros, busca: camposBusca, placeholder, aba, arquivo, vazio, largas = [] }) {
  const [filtro, setFiltro] = useState(Object.keys(filtros)[0])
  const [busca, setBusca] = useState('')
  const lista = useMemo(() => {
    const t = busca.trim().toUpperCase()
    return todos.filter(filtros[filtro])
      .filter(a => !t || camposBusca(a).some(v => String(v ?? '').toUpperCase().includes(t)))
  }, [todos, filtros, filtro, busca, camposBusca])
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="bg-white rounded-lg shadow-xl w-full max-w-[95vw] max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <p className="text-sm font-bold text-slate-900 flex items-center gap-2"><ListChecks className="h-4 w-4 text-emerald-600" /> {titulo}</p>
          <button type="button" onClick={onClose} aria-label="Fechar" className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-slate-100">
          {Object.entries(filtros).map(([f, fn]) => (
            <button key={f} type="button" onClick={() => setFiltro(f)}
              className={`text-[11px] px-2 py-1 rounded-md border ${filtro === f ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'}`}>
              {f} ({todos.filter(fn).length.toLocaleString('pt-BR')})
            </button>
          ))}
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder={placeholder}
            className="text-[11px] px-2 py-1 rounded-md border border-slate-300 w-64 focus:outline-none focus:ring-2 focus:ring-emerald-500/40" />
        </div>
        <div className="overflow-auto px-4 pb-4">
          <table className="w-full text-[11px]">
            <thead className="sticky top-0 z-10 bg-white text-slate-500 uppercase text-[10px] shadow-[0_1px_0_0_#e2e8f0]">
              <tr>{colunas.map(([h]) => <th key={h} className="font-bold text-left py-1.5 px-2 border-b border-slate-200 whitespace-nowrap">{h}</th>)}</tr>
            </thead>
            <tbody className="text-slate-700">
              {carregando && <tr><td colSpan={colunas.length} className="py-6 text-center text-slate-400">...</td></tr>}
              {!carregando && !lista.length && <tr><td colSpan={colunas.length} className="py-6 text-center text-slate-400">{vazio}</td></tr>}
              {lista.map((a, i) => (
                <tr key={i} className="border-b border-slate-100">
                  {colunas.map(([h, f]) => <td key={h} className={`py-1 px-2 ${largas.includes(h) ? 'min-w-[16rem]' : 'whitespace-nowrap'}`}>{f(a)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>,
    document.body
  )
}

const buscaAgend = (a) => [a.cliente, a.chassi, a.placa, a.agendador, a.os, a.cod_cliente]
function ConsultaAgendamentos({ lista, carregando, onClose }) {
  return (
    <JanelaConsulta titulo="Consulta de agendamentos" lista={lista} carregando={carregando} onClose={onClose}
      colunas={COLUNAS_CONSULTA} filtros={FILTROS_CONSULTA} busca={buscaAgend} placeholder="Buscar cliente, chassi, placa, agendador, O.S."
      aba="Agendamentos" arquivo="Consulta Agendamentos" vazio="Nenhum agendamento nesse filtro." largas={['Serviço / Tipo de O.S.', 'Observação']} />
  )
}

// Consulta de O.S. (aba Por Data da O.S.): uma O.S. do ROF001 por linha (valores somados de todas as linhas dela),
// com o agendamento do ROF037 quando a O.S. está lá (Empresa + OS Numero = EmpresaNome + OSNumero).
const COLUNAS_CONSULTA_OS = [
  ['Data de abertura', o => fmtData(o.data)],
  ['Empresa', o => o.empresa],
  ['O.S.', o => o.numero],
  ['Situação', o => o.situacao],
  ['Tipo O.S.', o => o.tipo_os],
  ['Chassi', o => o.chassi],
  ['Consultor', o => o.consultor],
  ['Agendador', o => o.agendador],
  ['Veio de agendamento?', o => (veioDeAgendamento(o) ? 'Sim' : 'Não')],
  ['Tipo do agendamento', o => (veioDeAgendamento(o) ? o.tipo_agendamento : '')],
  ['Agendamento criado em', o => (o.agendamento37?.criado ? fmtData(o.agendamento37.criado) : '')],
  ['Estava no agendamento sem ser aberta por ele', o => o.ag_nao_ligado?.motivo || ''],
  ['Agendamento do veículo (não ligado)', o => { const a = o.ag_nao_ligado?.ag; return a ? `${fmtData(a.data)} · ${a.tipo} · ${a.status_origem || a.status}${a.os ? ` · O.S. ${a.os}` : ''} · ${a.empresa}` : '' }],
  ['Veio de campanha?', o => (o.tipo_agendamento !== 'Ativo' || !veioDeAgendamento(o) ? '' : o.campanhas.length ? 'Sim' : 'Não')],
  ['Campanha(s) (data)', o => o.campanhas.map(c => `${c.id_campanha_execucao} (${fmtData(c.data)})`).join(', ')],
  ['Atendimento(s)', o => o.campanhas.map(c => c.id_atendimento).filter(Boolean).join(', ')],
  ['Dias após a campanha', o => (o.agendamento37 ? o.campanhas.map(c => diasEntre(c.data, o.agendamento37.criado)).join(', ') : '')],
  ['Peças', o => fmtBRL(o.produto)],
  ['Serviços', o => fmtBRL(o.servico)],
  ['Desconto', o => fmtBRL(o.desconto)],
  ['Total', o => fmtBRL(o.total)],
]
const FILTROS_CONSULTA_OS = {
  'Todas (sem canceladas)': o => o.situacao !== 'Cancelada',
  'Com agendamento': o => o.situacao !== 'Cancelada' && veioDeAgendamento(o),
  'Agendamento ativo': o => o.situacao !== 'Cancelada' && veioDeAgendamento(o) && o.tipo_agendamento === 'Ativo',
  'Agendamento ativo de campanha': o => o.situacao !== 'Cancelada' && veioDeAgendamento(o) && o.tipo_agendamento === 'Ativo' && o.campanhas.length > 0,
  'Agendamento passivo': o => o.situacao !== 'Cancelada' && veioDeAgendamento(o) && PASSIVOS_TIPOS.includes(o.tipo_agendamento),
  'Sem agendamento': o => o.situacao !== 'Cancelada' && !veioDeAgendamento(o),
  'Estava no agendamento, não aberta por ele': o => !!o.ag_nao_ligado,
  'Pendentes de autorização': o => SITUACOES_PENDENTES.includes(o.situacao),
  'Canceladas': o => o.situacao === 'Cancelada',
}
const buscaOs = (o) => [o.numero, o.chassi, o.consultor, o.agendador, o.empresa, ...o.campanhas.map(c => c.id_campanha_execucao)]
function ConsultaOs({ lista, carregando, onClose }) {
  return (
    <JanelaConsulta titulo="Consulta de O.S." lista={lista} carregando={carregando} onClose={onClose}
      colunas={COLUNAS_CONSULTA_OS} filtros={FILTROS_CONSULTA_OS} busca={buscaOs} placeholder="Buscar O.S., chassi, consultor, agendador, empresa, campanha"
      aba="O.S." arquivo="Consulta OS" vazio="Nenhuma O.S. nesse filtro." />
  )
}

// Quadro "Contatos agendados": o que aconteceu com os agendados (comparecidos, a comparecer, não comparecidos),
// no mesmo formato do quadro Motivo de Encerramento. O total é igual ao card Contatos agendados.
function CardContatosAgendados({ numeros, carregando, info }) {
  const total = SITUACAO.reduce((s, d) => s + (numeros[d.chave] || 0), 0)
  return (
    <div className="relative bg-white border border-slate-200 rounded-lg p-3">
      <BotaoInfo titulo="Contatos agendados" info={info} />
      <p className="text-[11px] font-semibold text-indigo-950 leading-tight mb-2 pr-5">Contatos agendados</p>
      {carregando ? <p className="text-[11px] text-slate-400">...</p> : (
        <table className="w-full text-[11px]">
          <thead>
            <tr className="text-slate-500 border-b border-slate-200">
              <th className="text-left font-semibold py-1">Situação</th>
              <th className="text-right font-semibold py-1">Qtde</th>
              <th className="text-right font-semibold py-1 w-14">%</th>
            </tr>
          </thead>
          <tbody>
            {SITUACAO.map(d => (
              <tr key={d.chave} className="border-b border-slate-100 text-slate-700">
                <td className="py-1"><span className="inline-block w-2 h-2 rounded-full mr-1.5 align-middle" style={{ backgroundColor: d.cor }} />{d.label}</td>
                <td className="py-1 text-right">{(numeros[d.chave] || 0).toLocaleString('pt-BR')}</td>
                <td className="py-1 text-right">{total ? `${((numeros[d.chave] / total) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%` : '—'}</td>
              </tr>
            ))}
            <tr className="font-bold text-slate-900">
              <td className="py-1">Total</td>
              <td className="py-1 text-right">{total.toLocaleString('pt-BR')}</td>
              <td className="py-1 text-right">{total ? '100%' : '—'}</td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  )
}

// Resumo por motivo de encerramento (RCR017), maior quantidade primeiro.
function CardMotivos({ motivos, carregando, info }) {
  const lista = Object.entries(motivos || {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const total = lista.reduce((s, [, q]) => s + q, 0)
  return (
    <div className="relative bg-white border border-slate-200 rounded-lg p-3">
      <BotaoInfo titulo="Motivo de Encerramento" info={info} />
      <p className="text-[11px] font-semibold text-indigo-950 leading-tight mb-2 pr-5">Motivo de Encerramento</p>
      {carregando ? <p className="text-[11px] text-slate-400">...</p> : !lista.length ? <p className="text-[11px] text-slate-400">Nenhum não agendado com motivo no período.</p> : (
        <table className="w-full text-[11px]">
          <thead>
            <tr className="text-slate-500 border-b border-slate-200">
              <th className="text-left font-semibold py-1">Motivo</th>
              <th className="text-right font-semibold py-1">Qtde</th>
              <th className="text-right font-semibold py-1 w-14">%</th>
            </tr>
          </thead>
          <tbody>
            {lista.map(([m, q]) => (
              <tr key={m} className="border-b border-slate-100 text-slate-700">
                <td className="py-1">{m}</td>
                <td className="py-1 text-right">{q.toLocaleString('pt-BR')}</td>
                <td className="py-1 text-right">{((q / total) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%</td>
              </tr>
            ))}
            <tr className="font-bold text-slate-900">
              <td className="py-1">Total</td>
              <td className="py-1 text-right">{total.toLocaleString('pt-BR')}</td>
              <td className="py-1 text-right">100%</td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  )
}

// Situações de O.S. que pedem atenção (contam como passagem, mas aguardam autorização).
const SITUACOES_PENDENTES = ['Pendente Autorização Cancelamento', 'Pendente de Autorização de Encerramento']

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
// Período padrão ao abrir: do dia 1 do mês até ontem (se hoje é dia 1, o mês de ontem). O calendário não trava:
// qualquer data (inclusive hoje e futuras) pode ser escolhida.
const ontem = new Date(); ontem.setDate(ontem.getDate() - 1)
const DATA_MAX = iso(ontem)
const DATA_MIN = iso(new Date(ontem.getFullYear(), ontem.getMonth(), 1))
// Período ao abrir a tela: o mês atual, do dia 1 até ontem.
const PADRAO_INI = DATA_MIN
const PADRAO_FIM = DATA_MAX
// Visão Período: do começo do ano até ontem.
const INICIO_ANO = iso(new Date(ontem.getFullYear(), 0, 1))

const inputCls = 'w-full text-[11px] px-1.5 py-1 rounded-md bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/40'
const fmtDataHora = (d) => d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export default function BiAgendamentoServicos() {
  const { user, hasPermission } = useAuth()
  // Metas dos velocímetros (engrenagem). Sem a tabela ou com erro, ficam as padrão.
  // Meta padrão de cada indicador (bi_agendamento_metas) + metas mês a mês (bi_agendamento_metas_mes).
  const [metasPadrao, setMetasPadrao] = useState(METAS_PADRAO)
  const [metasMes, setMetasMes] = useState([]) // [{ indicador, ano, mes, meta }]
  const [metasInfo, setMetasInfo] = useState('')
  const [metasAberto, setMetasAberto] = useState(false)
  const lerMetas = () => Promise.all([
    apiService.getBiAgendamentoMetas().catch(() => []),
    apiService.getBiAgendamentoMetasMes().catch(() => []),
  ]).then(([linhas, mensais]) => {
    setMetasPadrao({ ...METAS_PADRAO, ...Object.fromEntries(linhas.map(l => [l.indicador, Number(l.meta)])) })
    setMetasMes(mensais)
    const ultima = [...linhas, ...mensais].filter(l => l.atualizado_por).sort((a, b) => String(b.atualizado_em).localeCompare(String(a.atualizado_em)))[0]
    setMetasInfo(ultima ? `Última alteração: ${new Date(ultima.atualizado_em).toLocaleString('pt-BR')} por ${ultima.atualizado_por}` : '')
  })
  useEffect(() => { lerMetas() }, [])
  const salvarMetas = async ({ padrao, gravar, apagar }) => {
    if (padrao) await apiService.saveBiAgendamentoMetas(padrao, user?.email)
    if (gravar.length || apagar.length) await apiService.saveBiAgendamentoMetasMes(gravar, apagar, user?.email)
    await lerMetas()
  }
  const [empresas, setEmpresas] = useState([])
  const [empresasSel, setEmpresasSel] = useState([]) // vazio = todas
  const [crm, setCrm] = useState(null) // { rows, lidoEm } das Campanhas CRM
  const [carregando, setCarregando] = useState(false)
  const [erroCrm, setErroCrm] = useState('')
  const [tipo, setTipo] = useState(TIPOS[0])
  // ?aba=<nome da aba> (ex.: atalho da Matriz de KPIs) abre direto nela.
  const [paramsUrl] = useSearchParams()
  // Geração de Campanhas (engrenagem): liberação própria no Grupo de Acessos (bi/agendamento-servicos/geracao-campanhas)
  const podeGeracao = hasPermission('bi/agendamento-servicos/geracao-campanhas')
  const [geracaoAberta, setGeracaoAberta] = useState(false)
  const abasVisiveis = ABAS
  const [aba, setAba] = useState(() => (abasVisiveis.includes(paramsUrl.get('aba')) ? paramsUrl.get('aba') : ABAS[0]))

  // Empresas do cadastro (sem as "visuais"), agrupadas por Agrupamento (Motos, Trucks...); só os agrupamentos Motos e Trucks (ex.: "Outras Caiobá" fica de fora).
  useEffect(() => {
    apiService.getEmpresas().then(r => setEmpresas((r || []).filter(empresaSelecionavel))).catch(() => setEmpresas([]))
  }, [])
  // Grupo de acesso: seletor e números só com as empresas liberadas ao usuário (administrador vê todas).
  const { permiteId, permiteNome } = useEmpresasPermitidas()
  const grupos = useMemo(() => {
    const m = {}
    empresas.forEach(e => { if (/moto|truck/i.test(e.agrupamento_nome || '') && permiteId(e.id)) (m[e.agrupamento_nome] ||= []).push(e) })
    return Object.entries(m).sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
  }, [empresas, permiteId])

  const [passagensOs, setPassagensOs] = useState(null) // { rows, agendamentos, erroMotos }: Trucks (ROF001/ROF037) + Motos (MicroWork)
  // Campanhas CRM e O.S. (passagens) são lidas juntas; uma falhar não impede a outra.
  const carregarCrm = async (refresh = false) => {
    setCarregando(true)
    setErroCrm('')
    const ler = async (rota) => {
      const r = await fetch(`${BACKEND_URL}/api/agendamento-crm/${rota}${refresh ? '/refresh' : ''}`, { method: refresh ? 'POST' : 'GET' })
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`)
      return r.json()
    }
    try {
      const [camp, os] = await Promise.allSettled([ler('campanhas'), ler('passagens')])
      if (camp.status === 'fulfilled') setCrm(camp.value)
      if (os.status === 'fulfilled') setPassagensOs(os.value)
      const erros = [camp.status === 'rejected' && `Campanhas CRM: ${camp.reason.message}`, os.status === 'rejected' && `O.S.: ${os.reason.message}`,
        os.status === 'fulfilled' && os.value.erroMotos && `Caiobá Motos (MicroWork): ${os.value.erroMotos}`].filter(Boolean)
      if (erros.length) setErroCrm(`Não foi possível ler ${erros.join(' · ')}`)
    } finally {
      setCarregando(false)
    }
  }
  useEffect(() => { carregarCrm() }, [])

  const [dataIni, setDataIni] = useState(PADRAO_INI)
  const [dataFim, setDataFim] = useState(PADRAO_FIM)
  // Meta de cada indicador no período do filtro Data: a meta de cada mês do período (sem meta no mês = a padrão);
  // com mais de um mês, a média das metas dos meses.
  const metas = useMemo(() => {
    const meses = []
    if (dataIni && dataFim && dataIni <= dataFim) {
      let [a, m] = [Number(dataIni.slice(0, 4)), Number(dataIni.slice(5, 7))]
      const fimAm = dataFim.slice(0, 7)
      while (`${a}-${String(m).padStart(2, '0')}` <= fimAm && meses.length < 120) { meses.push([a, m]); m++; if (m > 12) { m = 1; a++ } }
    }
    // Uma meta por indicador (METAS_INDICADORES), repetida nos velocímetros iguais das outras abas (META_IGUAL).
    return expandirMetas(Object.fromEntries(METAS_INDICADORES.map(([ind]) => {
      if (!meses.length) return [ind, metasPadrao[ind]]
      const vals = meses.map(([a, m]) => {
        const l = metasMes.find(x => x.indicador === ind && Number(x.ano) === a && Number(x.mes) === m)
        return l ? Number(l.meta) : metasPadrao[ind]
      })
      return [ind, Math.round(vals.reduce((t, v) => t + v, 0) / vals.length * 10) / 10]
    })))
  }, [metasPadrao, metasMes, dataIni, dataFim])
  // Setas ‹ ›: mês inteiro anterior/seguinte (no mês atual, até ontem, como ao abrir).
  const trocarMes = (passo) => {
    const [a, m] = dataIni.split('-').map(Number)
    const ini = iso(new Date(a, m - 1 + passo, 1))
    setDataIni(ini)
    setDataFim(ini === DATA_MIN ? DATA_MAX : iso(new Date(a, m + passo, 0)))
  }
  // Ao trocar de aba o período escolhido continua o mesmo (só a Visão Período, escondida, usa o ano até ontem).
  // Contatos das campanhas dentro do período (data do arquivo) e das empresas selecionadas.
  // Empresas (25/11/2026, pedido do usuário): o RCR038 não traz a empresa nas linhas; vale a UNIDADE DA CAMPANHA,
  // pela sigla no nome do arquivo (CGR, DOU, TLG, CPD). O agendamento pode ter sido feito em outra empresa
  // (ex: campanha de Dourados agendada em Campo Grande) — conta na unidade da campanha.
  const contatosDoPeriodo = useMemo(() => {
    if (!crm) return () => []
    const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim()
    const nomesSel = empresasSel.length
      ? empresas.filter(e => empresasSel.includes(e.id)).map(e => norm(e.empresa_fantasia || e.nome_empresa))
      : null
    const daUnidade = (r) => {
      const nome = EMPRESA_DA_SIGLA[r.sigla]
      if (!nome) return !nomesSel // arquivo sem sigla: só com "Todas"
      if (!permiteNome(nome)) return false
      return !nomesSel || nomesSel.includes(norm(nome))
    }
    return (ini, fim) => agendamentoUmaVez(crm.rows.filter(r => r.data && r.data >= ini && r.data <= fim && daUnidade(r)))
  }, [crm, empresas, empresasSel, permiteNome])
  const contatosFiltrados = useMemo(() => contatosDoPeriodo(dataIni, dataFim), [contatosDoPeriodo, dataIni, dataFim])
  const numeros = resumoContatos(contatosFiltrados)
  // Abas Campanhas Geradas e Contatos Gerados (pedido do usuário, 09/12/2026): sempre o(s) MÊS(ES) inteiro(s) do
  // filtro Data, independente do dia — do dia 1 do mês da data inicial ao último dia do mês da data final.
  const mesIni = `${dataIni.slice(0, 7)}-01`
  const mesFim = (() => { const [a, m] = dataFim.slice(0, 7).split('-').map(Number); return `${dataFim.slice(0, 7)}-${String(new Date(a, m, 0).getDate()).padStart(2, '0')}` })()
  const contatosDoMes = useMemo(() => contatosDoPeriodo(mesIni, mesFim), [contatosDoPeriodo, mesIni, mesFim])
  const numerosMes = resumoContatos(contatosDoMes)
  // Tabela "Campanhas por data de geração" (aba Campanhas Geradas): mesmas regras dos cards, por data de geração.
  const [tabela, setTabela] = useState(null) // 'campanhas' | 'agendamentos' | 'passagens' (pop-up da tabela por data)
  const [visaoOs, setVisaoOs] = useState(VISOES_OS[0]) // aba Por Data da O.S.: Dashboard | Por Cliente | Por Data da O.S.
  const [visaoAg, setVisaoAg] = useState(VISOES_AG[0]) // aba Por Data Agendamento: Dashboard | Por Cliente | Por Data Agendamento
  const linhasCampanhas = useMemo(() => {
    const m = new Map()
    // Uma linha por data de geração (todas as unidades e campanhas do dia juntas).
    contatosDoMes.forEach(r => { const k = r.data; (m.get(k) || m.set(k, []).get(k)).push(r) })
    return [...m.entries()].map(([data, rows]) => ({ id: data, data, ...resumoContatos(rows) }))
      .sort((a, b) => b.data.localeCompare(a.data))
  }, [contatosDoMes])
  // Velocímetros com fonte: o valor sai de "numeros"; os demais seguem null (—).
  const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null)
  const valorGauge = {
    taxaAgendamento: crm ? pct(numeros.agendados, numeros.contatos) : null,
    taxaEncerrados: crm ? pct(numeros.encerrados, numeros.contatos) : null,
    taxaConversao: crm ? pct(numeros.osAberta, numeros.agendados) : null,
    taxaNoShow: crm ? pct(numeros.noShow, numeros.agendados) : null,
  }
  const gauge = (g) => ({ ...g, meta: metas[g.chave] ?? g.meta, valor: g.chave ? valorGauge[g.chave] ?? null : g.valor })

  // Passagens = O.S. abertas no período (Data Criacao), menos as "Cancelada"; empresa do arquivo casada
  // com o cadastro pelo nome fantasia sem acento (ex: "CAIOBA TRUCKS - CHAPADAO" = "CAIOBÁ TRUCKS - CHAPADÃO").
  const osDoPeriodo = useMemo(() => {
    if (!passagensOs) return null
    const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim()
    const nomesSel = empresasSel.length
      ? new Set(empresas.filter(e => empresasSel.includes(e.id)).map(e => norm(e.empresa_fantasia || e.nome_empresa)))
      : null
    return passagensOs.rows.filter(o => o.data >= dataIni && o.data <= dataFim && o.situacao !== 'Cancelada'
      && permiteNome(o.empresa) && (!nomesSel || nomesSel.has(norm(o.empresa))))
      // Tipo (Ativo × Passivo) só de quem veio de agendamento (ROF037 / MicroWork).
      .map(o => (veioDeAgendamento(o) ? o : { ...o, tipo_agendamento: '' }))
  }, [passagensOs, empresas, empresasSel, dataIni, dataFim, permiteNome])
  // Consulta de O.S.: as mesmas O.S. do período e empresas, inclusive as "Cancelada" (filtro próprio na janela).
  const consultaOs = useMemo(() => {
    if (!passagensOs) return []
    const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim()
    const nomesSel = empresasSel.length
      ? new Set(empresas.filter(e => empresasSel.includes(e.id)).map(e => norm(e.empresa_fantasia || e.nome_empresa)))
      : null
    return passagensOs.rows.filter(o => o.data >= dataIni && o.data <= dataFim && permiteNome(o.empresa) && (!nomesSel || nomesSel.has(norm(o.empresa))))
      .sort((a, b) => a.data.localeCompare(b.data) || a.empresa.localeCompare(b.empresa) || String(a.numero).localeCompare(String(b.numero), undefined, { numeric: true }))
  }, [passagensOs, empresas, empresasSel, dataIni, dataFim, permiteNome])
  const passagens = osDoPeriodo ? osDoPeriodo.length : null
  // Card O.S. canceladas e tabelas Por Cliente / Por Data da O.S. (com a coluna de canceladas): período + empresas,
  // inclusive canceladas; os totais da aba continuam sem elas (resumoPassagens).
  const osCanceladas = passagensOs ? consultaOs.filter(o => o.situacao === 'Cancelada').length : null
  const osComCanceladas = useMemo(() => (passagensOs ? consultaOs.map(o => (veioDeAgendamento(o) ? o : { ...o, tipo_agendamento: '' })) : null), [passagensOs, consultaOs])
  const osAgendadas = osDoPeriodo ? osDoPeriodo.filter(veioDeAgendamento) : null
  const passagensAgendadas = osAgendadas ? osAgendadas.length : null
  // Conversão: Total × Ativos × Passivos.
  const osAtivas = osAgendadas ? osAgendadas.filter(o => o.tipo_agendamento === 'Ativo') : null
  const osPassivas = osAgendadas ? osAgendadas.filter(o => PASSIVOS_TIPOS.includes(o.tipo_agendamento)) : null
  // Tipo do agendamento (ROF037 / MicroWork): Ativo × Passivo (Receptivo, Presencial, Internet, Passante, Interno).
  const agAtivos = osDoPeriodo ? osDoPeriodo.filter(o => o.tipo_agendamento === 'Ativo').length : null
  const agReceptivos = osDoPeriodo ? osDoPeriodo.filter(o => PASSIVOS_TIPOS.includes(o.tipo_agendamento)).length : null
  // Velocímetros da aba Passagens: tudo sobre as passagens (ativo + passivo = taxa de agendamento, fora os sem tipo).
  const pctPass = (n) => (passagens ? Math.round((n / passagens) * 100) : null)
  // O.S. que estava no agendamento mas não foi aberta por ele: a O.S. NÃO está no ROF037, mas o veículo (chassi) tinha
  // agendamento no ROF037 (sem CAN) perto da abertura: A) no mesmo dia o agendamento abriu outra O.S. (2ª O.S. da mesma
  // visita); B) agendamento no mesmo dia sem ligação com esta O.S.; C) agendamento sem O.S. (no-show/em aberto) nos 30 dias
  // antes e o veículo veio depois sem agendar. Card, velocímetro e filtro da Consulta de O.S. usam esta mesma regra.
  const agendamentoNaoLigadoDe = useMemo(() => {
    const agPorChassi = new Map()
    ;(passagensOs?.agendamentos || []).forEach(a => { if (fonteAgendamento(a) && a.chassi && a.status !== 'CAN') (agPorChassi.get(a.chassi) || agPorChassi.set(a.chassi, []).get(a.chassi)).push(a) })
    return (o) => {
      if (veioDeAgendamento(o) || o.situacao === 'Cancelada') return null
      const lista = agPorChassi.get(String(o.chassi || '').toUpperCase()) || []
      const mesmoDia = lista.filter(a => a.data === o.data)
      const outraOs = mesmoDia.find(a => a.os && String(a.os) !== String(o.numero))
      if (outraOs) return { motivo: '2ª O.S. da mesma visita (o agendamento abriu outra O.S.)', ag: outraOs }
      if (mesmoDia.length) return { motivo: 'Agendamento no mesmo dia, sem ligação com esta O.S.', ag: mesmoDia[0] }
      const antes = lista.filter(a => !compareceuAg(a) && a.data < o.data && diasEntre(a.data, o.data) <= 30).sort((x, y) => y.data.localeCompare(x.data))
      if (antes.length) return { motivo: 'Agendamento sem O.S. nos 30 dias antes (no-show/em aberto); veio depois sem agendar', ag: antes[0] }
      return null
    }
  }, [passagensOs])
  const osAgNaoLigado = osDoPeriodo ? osDoPeriodo.filter(o => agendamentoNaoLigadoDe(o)).length : null
  const gaugesGeral = [
    { label: 'Taxa de Agendamento', valor: pctPass(passagensAgendadas), meta: metas.gaugeAgendamentoOs, info: INFO.gaugeAgendamentoOs },
    { label: 'Taxa de Agendamento Ativo', valor: agAtivos === null || !passagensAgendadas ? null : Math.round((agAtivos / passagensAgendadas) * 100), meta: metas.gaugeAtivo, info: INFO.gaugeAtivo },
    { label: 'Taxa de Agendamento Passivo', valor: agReceptivos === null || !passagensAgendadas ? null : Math.round((agReceptivos / passagensAgendadas) * 100), meta: metas.gaugePassivo, info: INFO.gaugePassivo },
    { label: 'Taxa de O.S. fora do Agendamento', valor: osAgNaoLigado === null ? null : pctPass(osAgNaoLigado), meta: metas.gaugeAgNaoLigado, menorMelhor: true, info: INFO.gaugeAgNaoLigado },
  ]
  // O.S. pendentes de autorização (cancelamento/encerramento) entre as passagens: alerta no card.
  const osPendentes = (osDoPeriodo || []).filter(o => SITUACOES_PENDENTES.includes(o.situacao))
  // Aba Por Data Agendamento: agendamentos com DATA DO AGENDAMENTO no período — ROF037 na Trucks, MicroWork nas Motos;
  // COM os cancelados desde 28/12/2026 (pedido do usuário: Agendamentos realizados = todos, igual ao relatório; as taxas
  // dividem por esse total), e o desfecho de cada um: cancelado (CAN), comparecido (tem O.S.), no-show (NSW; nas Motos
  // também o REAGENDADO) ou a comparecer.
  const osPorChave = useMemo(() => new Map((passagensOs?.rows || []).map(o => [`${o.empresa.toUpperCase()}#${o.numero}`, o])), [passagensOs])
  const agendDoPeriodo = useMemo(() => {
    if (!passagensOs?.agendamentos) return null
    const norm = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim()
    const nomesSel = empresasSel.length
      ? new Set(empresas.filter(e => empresasSel.includes(e.id)).map(e => norm(e.empresa_fantasia || e.nome_empresa)))
      : null
    return passagensOs.agendamentos
      .filter(a => fonteAgendamento(a) && a.data && a.data >= dataIni && a.data <= dataFim && permiteNome(a.empresa) && (!nomesSel || nomesSel.has(norm(a.empresa))))
      .map(a => {
        const os = a.status !== 'CAN' && a.os ? osPorChave.get(`${a.empresa}#${a.os}`) : null
        const desfecho = a.status === 'CAN' ? 'cancelado' : compareceuAg(a) ? 'virouOs' : a.status === 'NSW' ? 'noShow' : 'aExecutar'
        return { ...a, osRow: os || null, desfecho }
      })
  }, [passagensOs, osPorChave, empresas, empresasSel, dataIni, dataFim, permiteNome])
  // Consulta de agendamentos (ROF037 + MicroWork): todos os agendamentos com data no período e nas empresas escolhidas,
  // inclusive cancelados, e se o Ativo veio de campanha (mesma regra da aba Por Campanhas, ao contrário:
  // chassi + cliente num RCR038 e agendamento criado da data da campanha até 30 dias depois).
  const campanhasPorVeiculo = useMemo(() => {
    const m = new Map()
    ;(crm?.rows || []).forEach(r => { if (!r.data) return; const k = `${r.chassi.toUpperCase()}#${r.id_cliente}`; (m.get(k) || m.set(k, []).get(k)).push(r) })
    return m
  }, [crm])
  // Consulta de O.S. com a campanha: O.S. → agendamento do ROF037 (EmpresaNome + OSNumero) → se Ativo, campanha
  // pelo Chassi + cliente do agendamento num RCR038, criado da data da campanha até 30 dias depois.
  const consultaOsCampanha = useMemo(() => {
    const agPorOs = new Map((passagensOs?.agendamentos || []).filter(a => fonteAgendamento(a) && a.os).map(a => [`${a.empresa}#${a.os}`, a]))
    return consultaOs.map(o => {
      const ag = agPorOs.get(`${o.empresa.toUpperCase()}#${o.numero}`)
      const campanhas = ag && ag.tipo === 'Ativo' && ag.criado
        ? (campanhasPorVeiculo.get(`${ag.chassi}#${ag.cod_cliente}`) || []).filter(c => ag.criado >= c.data && diasEntre(c.data, ag.criado) <= 30).sort((x, y) => x.data.localeCompare(y.data))
        : []
      return { ...o, agendamento37: ag || null, campanhas, ag_nao_ligado: agendamentoNaoLigadoDe(o) }
    })
  }, [consultaOs, passagensOs, campanhasPorVeiculo, agendamentoNaoLigadoDe])
  const consultaAgend = useMemo(() => {
    if (!passagensOs?.agendamentos) return []
    const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim()
    const nomesSel = empresasSel.length
      ? new Set(empresas.filter(e => empresasSel.includes(e.id)).map(e => norm(e.empresa_fantasia || e.nome_empresa)))
      : null
    return passagensOs.agendamentos
      .filter(a => fonteAgendamento(a) && a.data && a.data >= dataIni && a.data <= dataFim && permiteNome(a.empresa) && (!nomesSel || nomesSel.has(norm(a.empresa))))
      .map(a => {
        const camps = a.tipo === 'Ativo' && a.criado
          ? (campanhasPorVeiculo.get(`${a.chassi}#${a.cod_cliente}`) || []).filter(c => a.criado >= c.data && diasEntre(c.data, a.criado) <= 30).sort((x, y) => x.data.localeCompare(y.data))
          : []
        return { ...a, campanhas: camps, desfecho: a.status === 'CAN' ? 'Cancelado' : compareceuAg(a) ? 'Comparecido' : a.status === 'NSW' ? 'No-show' : 'A comparecer' }
      })
      .sort((x, y) => x.data.localeCompare(y.data) || x.cliente.localeCompare(y.cliente, 'pt-BR'))
  }, [passagensOs, campanhasPorVeiculo, empresas, empresasSel, dataIni, dataFim, permiteNome])
  const ehAtivo = (a) => a.tipo === 'Ativo'
  const ehPassivo = (a) => PASSIVOS_TIPOS.includes(a.tipo)
  const contaAg = (f) => (agendDoPeriodo ? agendDoPeriodo.filter(f).length : null)
  const ag = {
    total: contaAg(() => true),
    ativos: contaAg(ehAtivo),
    passivos: contaAg(ehPassivo),
    virouOs: contaAg(a => a.desfecho === 'virouOs'),
    noShow: contaAg(a => a.desfecho === 'noShow'),
    aExecutar: contaAg(a => a.desfecho === 'aExecutar'),
    cancelados: contaAg(a => a.desfecho === 'cancelado'), // dentro dos realizados (28/12/2026)
  }
  const pctAg = (n, base) => (base ? Math.round((n / base) * 100) : null)
  const gaugesAgend = [
    { label: 'Taxa de Agendamento Ativo', valor: pctAg(ag.ativos, ag.total), meta: metas.agTaxaConversaoAtivo, info: INFO.agTaxaConversaoAtivo },
    { label: 'Taxa de Agendamento Passivo', valor: pctAg(ag.passivos, ag.total), meta: metas.agTaxaConversaoPassivo, info: INFO.agTaxaConversaoPassivo },
    { label: 'Taxa de Agendamento Comparecidos', valor: pctAg(ag.virouOs, ag.total), meta: metas.agTaxaConversao, info: INFO.agTaxaConversao },
    { label: 'Taxa de No-show', valor: pctAg(ag.noShow, ag.total), meta: metas.agTaxaNoShow, menorMelhor: true, info: INFO.agTaxaNoShow },
  ]
  // Valores da conversão: as O.S. (sem repetir) dos agendamentos que viraram O.S.
  // Linhas por data. crescente = da data mais antiga para a mais recente (padrão: mais recente primeiro).
  const porData = (lista, resumo, crescente = false) => {
    if (!lista) return []
    const m = new Map()
    lista.forEach(x => { (m.get(x.data) || m.set(x.data, []).get(x.data)).push(x) })
    return [...m.entries()].map(([data, l]) => ({ id: data, data, ...resumo(l) }))
      .sort((a, b) => (crescente ? a.data.localeCompare(b.data) : b.data.localeCompare(a.data)))
  }
  const osDosAgend = (f) => {
    if (!agendDoPeriodo) return null
    const m = new Map()
    agendDoPeriodo.filter(a => a.desfecho === 'virouOs' && a.osRow && f(a)).forEach(a => m.set(`${a.empresa}#${a.os}`, a.osRow))
    return [...m.values()]
  }
  const [alertaPendentes, setAlertaPendentes] = useState(false)
  const [filtroPendente, setFiltroPendente] = useState(null) // situação clicada na janela (null = todas)

  const trocarAba = (a) => {
    setAba(a)
    if (a === VISAO_PERIODO) { setDataIni(INICIO_ANO); setDataFim(DATA_MAX) }
  }

  // Linha de cards de KPI e linha de velocímetros da aba Campanhas.
  const blocoCards = (
    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
      {KPIS.map(k => (
        <CardKpi key={k.label} label={k.label} info={INFO[k.chave]}
          valor={k.chave ? (carregando && !crm ? '...' : numeros[k.chave].toLocaleString('pt-BR')) : (k.valor ?? '—')} />
      ))}
    </div>
  )
  const blocoGauges = (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      {GAUGES.map(g => <GaugeMeta key={g.label} {...gauge(g)} />)}
    </div>
  )

  return (
    <div className="min-h-full bg-[#020617] p-6 space-y-5">
      {/* CABEÇALHO + FILTROS — mesmo modelo do BI Possibilidades - Sintonia do Dia (25/11/2026): degradê e logo do
          painel Power BI da Caiobá, título em serifa caixa alta, botões brancos, rótulos brancos. */}
      {/* Sem overflow-hidden: cortava a lista do seletor de empresas. */}
      <div className="relative z-10 rounded-lg shadow-sm"
        style={{ background: 'linear-gradient(90deg, #fdf8ec 0%, #f8d78c 28%, #f0a30a 50%, #a08a35 68%, #4f6a6a 84%, #1a4d8f 100%)' }}>
        <div className="relative flex flex-wrap items-stretch justify-between gap-4 px-5 py-3">
          <div className="flex items-center gap-4 self-start">
            <img src={logoCaioba} alt="Caiobá" className="h-11 w-auto shrink-0" />
            <div className="w-0.5 self-stretch bg-[#1a4d8f]" />
            <div style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}>
              <h1 className="text-[22px] font-bold text-slate-900 uppercase leading-tight">Agendamento de Serviços</h1>
              <p className="text-[15px] italic text-slate-900 uppercase leading-tight mt-0.5">Pós-Vendas</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <p className="text-[10px] text-white leading-tight text-right">
                Atualizado em:<br /><strong>{carregando ? '...' : crm?.lidoEm ? fmtDataHora(new Date(crm.lidoEm)) : '—'}</strong>
              </p>
              <button
                type="button"
                onClick={() => carregarCrm(true)}
                disabled={carregando}
                title="Atualizar dados"
                aria-label="Atualizar dados"
                className={BOTAO_CABECALHO}
              >
                <RefreshCw className={`h-4 w-4 ${carregando ? 'animate-spin' : ''}`} />
              </button>
              {/* Engrenagem: menu de configurações (Metas dos indicadores; Geração de Campanhas, com liberação). */}
              <MenuEngrenagem onMetas={() => setMetasAberto(true)} onGeracao={podeGeracao ? () => setGeracaoAberta(true) : null} />
              {geracaoAberta && podeGeracao && (
                <JanelaGeracaoCampanhas onClose={() => setGeracaoAberta(false)} campanhas={crm?.rows || null} empresasSel={empresasSel} permiteEmpresa={permiteId} />
              )}
              {/* Manual operacional: página própria, sempre em outra aba (mesmo padrão do BI Planos de Manutenção). */}
              <a href="/bi/agendamento-servicos/manual" target="_blank" rel="noopener noreferrer"
                title="Manual operacional do BI (abre em outra aba)" aria-label="Manual operacional do BI"
                className={BOTAO_CABECALHO}>
                <BookOpen className="h-4 w-4" />
              </a>
            </div>
            {erroCrm && <p className="text-[10px] text-red-600 bg-white/90 rounded px-2 py-1 max-w-[420px] text-right leading-tight">{erroCrm}</p>}
            <div className="flex flex-wrap items-end gap-4">
              {/* Empresas em todas as abas; nas abas de campanha vale a unidade da campanha (sigla do arquivo RCR038). */}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-white uppercase flex items-center gap-1"><Building2 className="h-3 w-3" /> Empresas</label>
                <SeletorEmpresas grupos={grupos} selecionadas={empresasSel} onChange={setEmpresasSel} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-white uppercase flex items-center gap-1"><Calendar className="h-3 w-3" /> Data</label>
                <div className="flex items-center gap-1.5">
                  <input type="date" className={inputCls.replace("w-full ", "")} max={dataFim} value={dataIni} onChange={e => e.target.value && setDataIni(e.target.value)} />
                  <span className="text-white text-xs">até</span>
                  <input type="date" className={inputCls.replace("w-full ", "")} min={dataIni} value={dataFim} onChange={e => e.target.value && setDataFim(e.target.value)} />
                  <button type="button" onClick={() => trocarMes(-1)} title="Mês anterior" aria-label="Mês anterior"
                    className="p-1 rounded-md bg-white border border-slate-300 text-slate-600 hover:bg-slate-50">
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => trocarMes(1)} title="Próximo mês" aria-label="Próximo mês"
                    className="p-1 rounded-md bg-white border border-slate-300 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Abas tipo "pasta" (modelo do BI Possibilidades, 25/11/2026) sobre a linha clara; na mesma linha, à direita,
          os ícones da aba (conferência/consulta e tabela por data), um pouco acima da linha. */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-slate-200 [&>*:not(:first-child)]:mb-1.5">
        <div className="flex items-end gap-1 flex-wrap">
          {abasVisiveis.map(a => {
            const Icone = ICONE_ABA[a]
            return (
              <button
                key={a}
                type="button"
                onClick={() => trocarAba(a)}
                className={`inline-flex items-center gap-1.5 px-4 rounded-t-md border border-b-0 text-[11px] font-semibold uppercase transition-colors ${
                  aba === a
                    ? 'py-2 bg-[#1a4d8f] border-[#1a4d8f] text-white shadow-sm'
                    : 'py-1.5 bg-gradient-to-b from-white to-slate-100 border-slate-300 text-slate-500 hover:text-slate-800 hover:to-slate-50'}`}
              >
                {Icone && <Icone className="h-3.5 w-3.5" />}{a}
              </button>
            )
          })}
          {/* Depois de Por Data da O.S., com o visual de aba: Conferência/Consulta e Tabela da aba escolhida
              (abrem a janela, a aba ativa não muda). */}
          {aba === ABA_AGENDAMENTOS && (
            <IconesAba onConferencia={() => setTabela('consultaAgend')} rotuloConferencia="Consulta" tituloConferencia="Consulta de agendamentos" />
          )}
          {aba === ABA_PASSAGENS && (
            <IconesAba onConferencia={() => setTabela('consultaOs')} rotuloConferencia="Consulta" tituloConferencia="Consulta de O.S." />
          )}
        </div>
      </div>

      {/* Tipo de Agendamentos: só na Visão Período. */}
      {aba === VISAO_PERIODO && (
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1 w-fit">
          <label className="text-[10px] font-bold text-slate-300 uppercase">Tipo de Agendamentos</label>
          <select className={inputCls.replace('w-full ', '')} value={tipo} onChange={e => setTipo(e.target.value)}>
            {TIPOS.map(t => <option key={t}>{t}</option>)}
          </select>
        </div>
      </div>
      )}

      {/* Aba Contatos Gerados: a antiga Conferência linha a linha, dentro da página (sem pop-up). */}
      {aba === ABA_CONTATOS ? (
        crm ? <ConferenciaCampanhas rows={contatosDoMes} inline />
          : <p className="text-[11px] text-slate-300">{carregando ? 'Carregando contatos gerados...' : 'Sem dados das campanhas.'}</p>
      ) : aba === ABA_CAMP_GERADAS ? (
        /* Aba Campanhas Geradas: a antiga tabela "Campanhas por data de geração", dentro da página (sem pop-up). */
        crm ? (
          <TabelaPorData inline linhas={linhasCampanhas} total={numerosMes} vazio="Nenhuma campanha no mês."
            colunas={[
              ['Data de geração', l => fmtData(l.data)],
              ['Campanhas geradas', l => l.campanhas],
              ['Contatos gerados', l => l.contatos],
              ['Contatos agendados', l => l.agendados],
              ['Contatos encerrados', l => l.encerrados],
              ['Contato a realizar', l => l.faltaContatar],
              ['Agendamentos comparecidos', l => l.osAberta],
              ['Agendamentos a comparecer', l => l.programados],
              ['Agendamentos não comparecidos (No-show)', l => l.noShow],
              ['Taxa de Agendamento', l => taxa(l.agendados, l.contatos)],
              ['Taxa de Conversão', l => taxa(l.osAberta, l.agendados)],
              ['Taxa de No-show', l => taxa(l.noShow, l.agendados)],
            ]} />
        ) : <p className="text-[11px] text-slate-300">{carregando ? 'Carregando campanhas...' : 'Sem dados das campanhas.'}</p>
      ) : aba === ABA_AGENDAMENTOS ? (
        <>
        {/* Modelos de visualização da aba (22/12/2026), logo abaixo das abas. */}
        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 w-fit">
          {VISOES_AG.map(v => (
            <button key={v} type="button" onClick={() => setVisaoAg(v)}
              className={`px-3 py-1 rounded text-[11px] font-semibold transition-colors ${visaoAg === v ? 'bg-[#1a4d8f] text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {v}
            </button>
          ))}
        </div>
        {visaoAg === 'Por Cliente' ? (
          <TabelaPorCliente lista={agendDoPeriodo} carregando={carregando} resumo={resumoAgendamentos} chave={chaveClienteAg}
            colunasNumeros={COLUNAS_AG_NUMEROS} comCodigo rotuloUltimo="Último agendamento"
            textoCarregando="Carregando agendamentos..." textoVazio="Nenhum agendamento no período." />
        ) : visaoAg === 'Por Data Agendamento' ? (
          <TabelaPorData inline linhas={porData(agendDoPeriodo, resumoAgendamentos, true)} total={resumoAgendamentos(agendDoPeriodo || [])}
            vazio={carregando ? 'Carregando agendamentos...' : 'Nenhum agendamento no período.'} colunas={COLUNAS_AG_DATA} />
        ) : (
        <>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {gaugesAgend.map(g => <GaugeMeta key={g.label} {...g} />)}
        </div>
        {/* 1ª linha: só realizados, ativos e passivos; 2ª linha: o desfecho (28/12/2026). */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            ['Agendamentos realizados', ag.total, INFO.agTotal],
            ['Agendamentos ativos', ag.ativos, INFO.agAtivosAgenda],
            ['Agendamentos passivos', ag.passivos, INFO.agPassivosAgenda],
          ].map(([label, v, info]) => (
            <CardKpi key={label} label={label} info={info} valor={carregando && v === null ? '...' : v === null ? '—' : v.toLocaleString('pt-BR')} />
          ))}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <CardKpi label="Agendamentos comparecidos" info={INFO.agVirouOs} cor="#059669"
            valor={carregando && ag.virouOs === null ? '...' : ag.virouOs === null ? '—' : ag.virouOs.toLocaleString('pt-BR')} />
          <CardKpi label="Agendamentos a comparecer" info={INFO.agAExecutar} cor="#3b82f6"
            valor={carregando && ag.aExecutar === null ? '...' : ag.aExecutar === null ? '—' : ag.aExecutar.toLocaleString('pt-BR')} />
          <CardKpi label="Agendamentos Não comparecidos (No-Show)" info={INFO.agNoShow} cor="#dc2626"
            valor={carregando && ag.noShow === null ? '...' : ag.noShow === null ? '—' : ag.noShow.toLocaleString('pt-BR')} />
          <CardKpi label="Agendamentos cancelados" info={INFO.agCancelados} cor="#64748b"
            valor={carregando && ag.cancelados === null ? '...' : ag.cancelados === null ? '—' : ag.cancelados.toLocaleString('pt-BR')} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <CardConversao titulo="Conversão — Total" oses={osDosAgend(() => true)} carregando={carregando} info={INFO.agConversaoTotal} />
          <CardConversao titulo="Conversão — Ativos" oses={osDosAgend(ehAtivo)} carregando={carregando} info={INFO.agConversaoAtivos} />
          <CardConversao titulo="Conversão — Passivos" oses={osDosAgend(ehPassivo)} carregando={carregando} info={INFO.agConversaoPassivos} />
        </div>
        </>
        )}
        </>
      ) : aba === ABA_PASSAGENS ? (
        <>
        {/* Modelos de visualização da aba (22/12/2026), logo abaixo das abas. */}
        <div className="inline-flex rounded-md border border-slate-300 bg-white p-0.5 w-fit">
          {VISOES_OS.map(v => (
            <button key={v} type="button" onClick={() => setVisaoOs(v)}
              className={`px-3 py-1 rounded text-[11px] font-semibold transition-colors ${visaoOs === v ? 'bg-[#1a4d8f] text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
              {v}
            </button>
          ))}
        </div>
        {visaoOs === 'Por Cliente' ? (
          <TabelaPorCliente lista={osComCanceladas} carregando={carregando} resumo={resumoPassagens} chave={chaveClienteOs}
            colunasNumeros={COLUNAS_OS_NUMEROS} rotuloUltimo="Última O.S."
            textoCarregando="Carregando O.S...." textoVazio="Nenhuma O.S. no período." />
        ) : visaoOs === 'Por Data da O.S.' ? (
          <TabelaPorData inline linhas={porData(osComCanceladas, resumoPassagens, true)} total={resumoPassagens(osComCanceladas || [])}
            vazio={carregando ? 'Carregando O.S....' : 'Nenhuma O.S. no período.'} colunas={COLUNAS_OS_DATA} />
        ) : (
        <>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {gaugesGeral.map(g => <GaugeMeta key={g.label} {...g} />)}
        </div>
        {/* Duas linhas (28/12/2026): O.S. e agendamentos (4) | fora do agendamento e canceladas (2). */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <CardKpi label="Quant. O.S. por data de abertura" info={INFO.osAbertura}
            valor={carregando && passagens === null ? '...' : passagens === null ? '—' : passagens.toLocaleString('pt-BR')}
            extra={osPendentes.length > 0 && (
              <button type="button" onClick={() => { setFiltroPendente(null); setAlertaPendentes(true) }} title="O.S. pendentes de autorização"
                className="self-start mr-4 flex items-center gap-1 px-1.5 py-1 rounded-md bg-amber-100 text-amber-700 hover:bg-amber-200 text-[11px] font-bold">
                <AlertTriangle className="h-3.5 w-3.5" /> {osPendentes.length}
              </button>
            )} />
          <CardKpi label="O.S. com agendamento" info={INFO.osAgendamento}
            valor={carregando && passagensAgendadas === null ? '...' : passagensAgendadas === null ? '—' : passagensAgendadas.toLocaleString('pt-BR')} />
          <CardKpi label="Agendamentos ativos" info={INFO.agAtivos}
            valor={carregando && agAtivos === null ? '...' : agAtivos === null ? '—' : agAtivos.toLocaleString('pt-BR')} />
          <CardKpi label="Agendamentos passivos" info={INFO.agPassivos}
            valor={carregando && agReceptivos === null ? '...' : agReceptivos === null ? '—' : agReceptivos.toLocaleString('pt-BR')} />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <CardKpi label="O.S. estava no agendamento, não aberta por ele" info={INFO.osAgNaoLigado}
            valor={carregando && osAgNaoLigado === null ? '...' : osAgNaoLigado === null ? '—' : osAgNaoLigado.toLocaleString('pt-BR')} />
          <CardKpi label="O.S. canceladas" info={INFO.osCanceladas} cor="#64748b"
            valor={carregando && osCanceladas === null ? '...' : osCanceladas === null ? '—' : osCanceladas.toLocaleString('pt-BR')} />
        </div>

        {/* Conversão total, depois só das ativas e só das passivas. */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <CardConversao titulo="Conversão — Total" oses={osAgendadas} carregando={carregando} info={INFO.conversaoTotal} />
          <CardConversao titulo="Conversão — Ativos" oses={osAtivas} carregando={carregando} info={INFO.conversaoAtivos} />
          <CardConversao titulo="Conversão — Passivos" oses={osPassivas} carregando={carregando} info={INFO.conversaoPassivos} />
        </div>
        </>
        )}
        </>
      ) : (
      <>
      {/* Subtítulo de seção (Campanhas e Visão Período). */}

      {aba === VISAO_PERIODO ? (
        <div className="space-y-3">
          <CardGrafico titulo="Evolução da Taxa de Agendamento" info={INFO.evolucaoTaxa} vazio={EVOLUCAO.every(e => e.taxa === null)}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={EVOLUCAO} margin={{ top: 20, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="mes" tick={eixo} axisLine={false} tickLine={false} />
                <YAxis tick={eixo} axisLine={false} tickLine={false} unit="%" />
                <Tooltip formatter={v => [`${v}%`, 'Taxa de Agendamento']} contentStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="taxa" stroke="#059669" strokeWidth={2.5} dot={{ r: 3.5, fill: '#059669' }}>
                  <LabelList dataKey="taxa" position="top" offset={10} style={{ fontSize: 11, fill: '#475569' }} formatter={v => `${v}%`} />
                </Line>
              </LineChart>
            </ResponsiveContainer>
          </CardGrafico>
          <CardGrafico titulo="Evolução do Faturamento Convertido" info={INFO.evolucaoFaturamento} vazio={EVOLUCAO.every(e => e.faturamento === null)}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={EVOLUCAO} margin={{ top: 20, right: 10, left: 10, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="mes" tick={eixo} axisLine={false} tickLine={false} />
                <YAxis tick={eixo} axisLine={false} tickLine={false} tickFormatter={v => `${v / 1000} mil`} />
                <Tooltip formatter={v => [fmtBRL(v), 'Faturamento convertido']} contentStyle={{ fontSize: 11 }} cursor={{ fill: '#f1f5f9' }} />
                <Bar dataKey="faturamento" fill="#059669" radius={[3, 3, 0, 0]}>
                  <LabelList dataKey="faturamento" position="top" style={{ fontSize: 10, fill: '#475569' }} formatter={fmtMil} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardGrafico>
        </div>
      ) : (
      <>
      {blocoGauges}
      {blocoCards}

      {/* À esquerda, o que aconteceu com os agendados (comparecidos, a comparecer, não comparecidos);
          à direita, Motivo de Encerramento (motivo dos Contatos encerrados, RCR017). */}
      {/* Contatos agendados e Motivo de Encerramento lado a lado, com a mesma altura (a célula do grid estica). */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <CardContatosAgendados numeros={numeros} carregando={carregando && !crm} info={INFO.quadroAgendados} />
        <CardMotivos motivos={numeros.motivos} carregando={carregando && !crm} info={INFO.motivos} />
      </div>

      </>
      )}
      </>
      )}

      {metasAberto && <JanelaMetas padrao={metasPadrao} mensais={metasMes} anoInicial={Number(dataFim.slice(0, 4)) || new Date().getFullYear()} info={metasInfo} onSalvar={salvarMetas} onClose={() => setMetasAberto(false)} />}
      {tabela === 'consultaOs' && <ConsultaOs lista={consultaOsCampanha} carregando={carregando && !passagensOs} onClose={() => setTabela(null)} />}
      {tabela === 'consultaAgend' && <ConsultaAgendamentos lista={consultaAgend} carregando={carregando && !passagensOs} onClose={() => setTabela(null)} />}

      {alertaPendentes && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setAlertaPendentes(false)}>
          <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <p className="text-sm font-bold text-slate-900 flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-600" /> O.S. pendentes de autorização</p>
              <button type="button" onClick={() => setAlertaPendentes(false)} aria-label="Fechar" className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
            <div className="px-4 py-3 flex flex-wrap gap-2 text-[11px]">
              {/* Clicar filtra a lista por essa situação; clicar de novo volta a mostrar todas. */}
              {SITUACOES_PENDENTES.map(sit => (
                <button key={sit} type="button" onClick={() => setFiltroPendente(f => (f === sit ? null : sit))}
                  className={`px-2 py-1 rounded-md border transition-colors ${filtroPendente === sit ? 'bg-amber-500 border-amber-600 text-white' : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'} ${filtroPendente && filtroPendente !== sit ? 'opacity-50' : ''}`}>
                  {sit}: <strong>{osPendentes.filter(o => o.situacao === sit).length}</strong>
                </button>
              ))}
            </div>
            <div className="overflow-auto px-4 pb-4">
              <table className="w-full text-[11px]">
                <thead className="sticky top-0 z-10 bg-white text-slate-500 uppercase text-[10px] shadow-[0_1px_0_0_#e2e8f0]">
                  <tr>{['Empresa', 'O.S.', 'Abertura', 'Tipo', 'Situação', 'Consultor'].map(h => <th key={h} className="text-left font-bold py-1.5 pr-3 border-b border-slate-200">{h}</th>)}</tr>
                </thead>
                <tbody className="text-slate-700">
                  {osPendentes.filter(o => !filtroPendente || o.situacao === filtroPendente).sort((a, b) => a.situacao.localeCompare(b.situacao) || a.data.localeCompare(b.data)).map(o => (
                    <tr key={`${o.empresa}#${o.numero}`} className="border-b border-slate-100">
                      <td className="py-1 pr-3 whitespace-nowrap">{o.empresa.replace('CAIOBA TRUCKS - ', '')}</td>
                      <td className="py-1 pr-3 tabular-nums">{o.numero}</td>
                      <td className="py-1 pr-3 tabular-nums whitespace-nowrap">{o.data.split('-').reverse().join('/')}</td>
                      <td className="py-1 pr-3">{o.tipo_os}</td>
                      <td className="py-1 pr-3 whitespace-nowrap">{o.situacao}</td>
                      <td className="py-1 pr-3 whitespace-nowrap">{o.consultor}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  )
}
