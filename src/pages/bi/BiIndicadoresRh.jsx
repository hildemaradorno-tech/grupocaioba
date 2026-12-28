import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { createPortal } from 'react-dom'
import { CartesianGrid, LabelList, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, Briefcase, Building2, Calendar, ChevronDown, Download, Gauge, Info, Layers, RefreshCw, Search, Settings, Target, Users, X } from 'lucide-react'
import * as XLSX from 'xlsx'
import logoCaioba from '../../assets/logo-grupo.png'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../services/supabaseClient'
import ConteudoInfo from '../../components/ConteudoInfo'
import { useEmpresasPermitidas } from '../../hooks/useEmpresasPermitidas'
import { ativoEm, hojeIso, limitesDoMes, movimentoDoMes, turnoverDoPeriodo } from '../../utils/rhTurnover'

// BI › Geral › Indicadores de RH (23/12/2026). Funcionários do relatório "Relacao de Empregados III" do RH
// (SharePoint, lido pelo backend em /api/rh-indicadores — sem salário e CPF). Agrupamento de Cargos, Departamento e
// Setor vêm dos CADASTROS do sistema (Funcionários / Cargos), não de uma tabela própria (pedido do usuário). Um
// Turnover só: o dos técnicos sai pelos filtros. Metas na engrenagem (rh_turnover_metas), usadas nas Matrizes de KPIs.

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
// Último resultado da tela, guardado enquanto o portal está aberto (por usuário, ou pelo usuário do "Visualizar
// como"): ao voltar no menu a tela abre pronta, sem carregar (pedido do usuário, 26/12/2026).
let _ultimoResultado = null // { quem, dados, metas: { [ano]: linhas } }
const guardado = (quem) => (_ultimoResultado?.quem === quem ? _ultimoResultado : (_ultimoResultado = { quem, dados: null, metas: {} }))

export const INDICADORES_RH_ABAS = [
  { nome: 'Resumo', perm: 'bi/indicadores-rh/resumo', icone: Gauge },
  { nome: 'Turnover', perm: 'bi/indicadores-rh/indicadores', icone: Target },
  { nome: 'Funcionários', perm: 'bi/indicadores-rh/funcionarios', icone: Users },
]
// Pessoas de cada linha da Matriz de KPIs — mantenha igual a backend/services/rhTurnover.js.
export const MATRIZ_RH = {
  geral: { departamentos: ['OFICINA', 'RELACIONAMENTOS', 'PÓS-VENDAS'] },
  tecnicos: { agrupamentos: ['Mecânicos'] },
}
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const SEM_DEPT = '(Sem departamento)'
const SEM_SETOR = '(Sem setor)'
const SEM_AGRUP = '(Sem agrupamento)'
const NOME_GRUPO = { TRUCKS: 'Caiobá Trucks (DAF)', MOTOS: 'Caiobá Motos (Honda)' }

const BOTAO_CABECALHO = 'flex items-center justify-center h-9 w-9 rounded-md border border-slate-300 bg-white text-slate-600 shadow-sm hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed transition-colors'
const inputCls = 'text-[11px] px-1.5 py-1 rounded-md bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/40'
const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
const fmtPct = (v) => (v === null || v === undefined || Number.isNaN(v) ? '—' : `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`)
const fmtNum = (v, casas = 0) => (v === null || v === undefined ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas }))
const fmtData = (iso) => (iso ? iso.split('-').reverse().join('/') : '')
const fmtDataHora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')
const chaveEmpresa = (e) => e.empresa_id || `cnpj:${e.cnpj}`
// Departamentos e Setores podem ser mais de um por funcionário (cadastro); vazio = "(Sem …)".
const deptsDe = (e) => (e.departamentos?.length ? e.departamentos : [SEM_DEPT])
const setoresDe = (e) => (e.setores?.length ? e.setores : [SEM_SETOR])
const agrupDe = (e) => e.agrupamentoCargo || SEM_AGRUP

// ── Seletores ────────────────────────────────────────────────────────────────────────────────────────────
// Lista em portal (acima de tudo), clicar fora fecha. grupos = [[rótulo, [{ valor, rotulo }]]]; vazio = Todos.
// Sem campo de busca e sem linha "Todos" (pedido do usuário, 23/12/2026): marca um ou mais e "Limpar" desmarca tudo.
function SeletorMulti({ grupos, selecionados, onChange, rotuloTodos = 'Todos', largura = 260, unidade = 'itens', larguraTotal = false }) {
  const [pos, setPos] = useState(null)
  const ref = useRef(null)
  const todos = grupos.flatMap(([, l]) => l)
  const alternar = (vals, marcar) => {
    const set = new Set(selecionados)
    vals.forEach(v => (marcar ? set.add(v) : set.delete(v)))
    onChange([...set])
  }
  const resumo = selecionados.length === 0 ? rotuloTodos
    : selecionados.length === 1 ? (todos.find(o => o.valor === selecionados[0])?.rotulo || selecionados[0])
    : `${selecionados.length} ${unidade}`
  const abrir = () => {
    const r = ref.current.getBoundingClientRect()
    setPos(p => (p ? null : { top: r.bottom + 4, left: Math.min(r.left, window.innerWidth - largura - 8), width: Math.max(r.width, largura) }))
  }
  const gruposVis = grupos.filter(([, l]) => l.length)
  return (
    <>
      <button ref={ref} type="button" onClick={abrir}
        style={larguraTotal ? { width: largura, fontSize: 12 } : undefined} // fechado do mesmo tamanho da lista aberta
        className={`${inputCls} ${larguraTotal ? 'max-w-full' : 'min-w-[140px] max-w-[200px]'} flex items-center justify-between gap-2`}>
        <span className="truncate">{resumo}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
      </button>
      {pos && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setPos(null)} />
          <div style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width }}
            className="z-50 bg-white border border-slate-200 rounded-md shadow-lg py-1 text-xs text-slate-800 max-h-[380px] flex flex-col">
            <div className="flex items-center justify-between px-3 pb-1 border-b border-slate-100">
              <span className="text-[10px] text-slate-500">{selecionados.length ? `${selecionados.length} selecionado(s)` : 'Nenhum selecionado'}</span>
              <button type="button" onClick={() => onChange([])} disabled={!selecionados.length}
                className="flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:text-red-700 disabled:text-slate-300 disabled:cursor-default">
                <X className="h-3 w-3" /> Limpar
              </button>
            </div>
            <div className="overflow-y-auto">
              {gruposVis.map(([nome, lista], gi) => {
                const vals = lista.map(o => o.valor)
                const qtd = vals.filter(v => selecionados.includes(v)).length
                return (
                  <div key={nome || '_'} className={gi ? 'border-t border-slate-100 mt-1 pt-1' : 'pt-1'}>
                    {nome && (
                      <label className="flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 cursor-pointer font-bold uppercase text-[11px] text-slate-600">
                        <input type="checkbox" className="h-3.5 w-3.5 accent-emerald-600" checked={qtd === vals.length}
                          ref={el => { if (el) el.indeterminate = qtd > 0 && qtd < vals.length }}
                          onChange={ev => alternar(vals, ev.target.checked)} />
                        {nome}
                      </label>
                    )}
                    {lista.map(o => (
                      <label key={o.valor} className={`flex items-center gap-2 ${nome ? 'pl-8' : 'pl-3'} pr-3 py-1.5 hover:bg-slate-50 cursor-pointer`}>
                        <input type="checkbox" className="h-3.5 w-3.5 accent-emerald-600" checked={selecionados.includes(o.valor)}
                          onChange={ev => alternar([o.valor], ev.target.checked)} />
                        <span className="truncate">{o.rotulo}</span>
                        {o.extra != null && <span className="ml-auto text-[10px] text-slate-400">{o.extra}</span>}
                      </label>
                    ))}
                  </div>
                )
              })}
            </div>
          </div>
        </>,
        document.body
      )}
    </>
  )
}

function Rotulo({ icone: Icone, children }) {
  return <label className="text-[10px] font-bold text-white uppercase flex items-center gap-1"><Icone className="h-3 w-3" /> {children}</label>
}

// ⓘ em portal (24/12/2026, pedido do usuário): a fórmula em destaque e, abaixo, fonte, base de cálculo, colunas usadas
// e filtros/exclusões. info = { formula, detalhe, fonte, colunas (= base de cálculo), filtros }.
// Gráfico e tabela mostram só de qual card vêm os valores: info = { cards: [[card, o que traz]] }.
function BotaoInfo({ titulo, info }) {
  const [pos, setPos] = useState(null)
  const ref = useRef(null)
  return (
    <>
      <button ref={ref} type="button" aria-label={`Como é calculado: ${titulo}`} title="Como é calculado"
        onClick={() => { const r = ref.current.getBoundingClientRect(); setPos(p => (p ? null : { top: r.bottom + 4, left: Math.max(8, Math.min(r.left - 340, window.innerWidth - 440)) })) }}
        className="absolute top-2 right-2 text-slate-400 hover:text-slate-600">
        <Info className="h-3.5 w-3.5" />
      </button>
      {pos && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setPos(null)} />
          <div style={{ position: 'fixed', top: pos.top, left: pos.left }}
            className="z-50 w-[420px] max-h-[70vh] overflow-y-auto bg-white border border-slate-200 rounded-md shadow-lg p-3 text-xs text-slate-700">
            <p className="text-[10px] font-bold uppercase text-emerald-700 mb-1.5">{titulo}</p>
            <ConteudoInfo info={info} />
          </div>
        </>,
        document.body
      )}
    </>
  )
}

const FONTE_RH = 'Relatório "Relacao de Empregados III.xls" do RH (SharePoint › Banco de Dados - RH).'
const COLUNAS_RH = '• cgce_emp — CNPJ da empresa onde o funcionário trabalha\n'
  + '• i_empregados — código (matrícula) do funcionário\n'
  + '• nome_cargo / i_cargos — nome e código do cargo do funcionário\n'
  + '• admissao — data em que o funcionário foi admitido\n'
  + '• situacao — situação do funcionário\n'
  + '• datasituacao — data em que o funcionário foi desligado'
// Filtros e exclusões: "fora" = não entra no cálculo; "dentro" = entra (quando pode gerar dúvida).
const FORA_RH = ['Cargo Autônomo', 'Empresa Caiobá Motocicletas e Peças, CNPJ 70.391.016/0001-58']
const FILTROS_RH = { fora: FORA_RH }
const FILTROS_ATIVOS = { fora: FORA_RH, dentro: ['Funcionários de férias, de licença ou afastados (contam como ativos)'] }
const INFO = {
  // Relógio da aba Resumo: só a fórmula e o card de onde vem o valor (padrão dos indicadores).
  relogio: {
    formula: 'Turnover = ((Admissões + Desligamentos) ÷ 2) ÷ Média de pessoas × 100',
    cards: [['Turnover', 'da aba Turnover']],
  },
  grafico: { cards: [['Turnover', 'valor de cada mês']] },
  tabela: {
    cards: [
      ['Turnover', 'colunas Média de pessoas e Turnover'],
      ['Admissões', 'coluna Admissões'],
      ['Desligamentos', 'coluna Desligamentos'],
      ['Ativos no fim do período', 'colunas Ativos no início e Ativos no fim'],
    ],
  },
  turnover: {
    formula: 'Turnover = ((Admissões + Desligamentos) ÷ 2) ÷ Média de pessoas × 100',
    fonte: FONTE_RH,
    colunas: COLUNAS_RH,
    filtros: FILTROS_ATIVOS,
  },
  admissoes: {
    formula: 'Admissões = funcionários com data de admissão dentro do período',
    fonte: FONTE_RH,
    colunas: '• admissao — data em que o funcionário foi admitido\n• cgce_emp — CNPJ da empresa onde o funcionário trabalha\n• i_empregados — código (matrícula) do funcionário',
    filtros: FILTROS_RH,
  },
  desligamentos: {
    formula: 'Desligamentos = funcionários com situação 8 (Demitido) e data da situação dentro do período',
    fonte: FONTE_RH,
    colunas: '• situacao — situação do funcionário\n• datasituacao — data em que o funcionário foi desligado\n• cgce_emp — CNPJ da empresa onde o funcionário trabalha\n• i_empregados — código (matrícula) do funcionário',
    filtros: FILTROS_RH,
  },
  ativos: {
    formula: 'Ativos no fim = admitidos até o último dia do período e não desligados até esse dia',
    fonte: FONTE_RH,
    colunas: '• admissao — data em que o funcionário foi admitido\n• situacao — situação do funcionário\n• datasituacao — data em que o funcionário foi desligado\n• cgce_emp — CNPJ da empresa onde o funcionário trabalha\n• i_empregados — código (matrícula) do funcionário',
    filtros: FILTROS_ATIVOS,
  },
}

function Card({ titulo, valor, info, cor = '#1a4d8f', rodape }) {
  return (
    <div className="relative bg-white border border-slate-200 rounded-lg p-3 flex gap-2.5">
      {info && <BotaoInfo titulo={titulo} info={info} />}
      <div className="w-1 rounded shrink-0" style={{ backgroundColor: cor }} />
      <div className="flex-1 pr-4">
        <p className="text-[11px] font-semibold text-indigo-950 leading-tight">{titulo}</p>
        <p className="text-base font-bold text-slate-900 mt-1">{valor}</p>
        {rodape && <p className="text-[10px] text-slate-500 mt-0.5">{rodape}</p>}
      </div>
    </div>
  )
}

// ── Janela padrão ────────────────────────────────────────────────────────────────────────────────────────
function Janela({ titulo, onClose, children, largura = 'max-w-5xl', rodape }) {
  return createPortal(
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className={`bg-white rounded-lg shadow-xl w-full ${largura} max-h-[90vh] flex flex-col text-xs text-slate-800`}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-bold text-slate-800">{titulo}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-4 overflow-y-auto flex-1">{children}</div>
        {rodape && <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-end gap-2">{rodape}</div>}
      </div>
    </div>,
    document.body
  )
}

// ── Engrenagem › Meta do Turnover ────────────────────────────────────────────────────────────────────────
// Uma meta só (pedido do usuário, 23/12/2026): vale para o BI e para as Matrizes DAF e Honda (geral e técnicos).
// No banco continua uma linha por marca × indicador (o backend das Matrizes lê assim): salvar grava o mesmo valor em todas.
const GRAVAR_EM = [['TRUCKS', 'total'], ['MOTOS', 'total'], ['TRUCKS', 'geral'], ['TRUCKS', 'tecnicos'], ['MOTOS', 'geral'], ['MOTOS', 'tecnicos']]

function JanelaMetas({ onClose, anoInicial, podeEditar, onSalvo, email }) {
  const [ano, setAno] = useState(anoInicial)
  const [valores, setValores] = useState(null) // mes (0 = Ano) → texto
  const [linhas, setLinhas] = useState([]) // o que está no banco no ano
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  useEffect(() => {
    setValores(null)
    supabase.from('rh_turnover_metas').select('*').eq('ano', ano).then(({ data, error }) => {
      if (error) { setErro(error.message); setValores({}); setLinhas([]); return }
      const v = {}
      // Valor do mês: o da meta única (TRUCKS|total) ou, se ainda não houver, o primeiro que existir.
      for (let mes = 0; mes <= 12; mes++) {
        const doMes = (data || []).filter(l => Number(l.mes) === mes)
        const l = doMes.find(x => x.grupo === 'TRUCKS' && x.indicador === 'total') || doMes[0]
        if (l) v[mes] = String(l.meta).replace('.', ',')
      }
      setValores(v); setLinhas(data || [])
    })
  }, [ano])
  const anoAtual = new Date().getFullYear()
  const salvar = async () => {
    setErro('')
    const gravar = [], apagarMeses = []
    for (let mes = 0; mes <= 12; mes++) {
      const txt = String(valores[mes] ?? '').trim()
      if (!txt) { if (linhas.some(l => Number(l.mes) === mes)) apagarMeses.push(mes); continue }
      const n = Number(txt.replace(/\./g, '').replace(',', '.'))
      if (Number.isNaN(n) || n < 0 || n > 100) { setErro(`Meta inválida em ${mes ? MESES[mes - 1] : 'Ano'}: use um número de 0 a 100.`); return }
      for (const [grupo, indicador] of GRAVAR_EM) {
        gravar.push({ ano, mes, grupo, indicador, meta: n, atualizado_em: new Date().toISOString(), atualizado_por: email || null })
      }
    }
    setSalvando(true)
    let error = null
    if (gravar.length) ({ error } = await supabase.from('rh_turnover_metas').upsert(gravar, { onConflict: 'ano,mes,grupo,indicador' }))
    if (!error && apagarMeses.length) ({ error } = await supabase.from('rh_turnover_metas').delete().eq('ano', ano).in('mes', apagarMeses))
    setSalvando(false)
    if (error) { setErro(error.message); return }
    const { data } = await supabase.from('rh_turnover_metas').select('*').eq('ano', ano)
    setLinhas(data || [])
    onSalvo()
  }
  return (
    <Janela titulo="Meta do Turnover" onClose={onClose} largura="max-w-6xl" rodape={(
      <>
        {erro && <span className="mr-auto text-red-600">{erro}</span>}
        <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-md border border-slate-300 hover:bg-slate-50">Fechar</button>
        {podeEditar && (
          <button type="button" onClick={salvar} disabled={salvando || valores === null}
            className="px-3 py-1.5 rounded-md bg-emerald-600 text-white font-semibold hover:bg-emerald-700 disabled:opacity-50">
            {salvando ? 'Salvando...' : 'Salvar'}
          </button>
        )}
      </>
    )}>
      <p className="text-slate-600 mb-3 leading-snug">
        A meta é o <strong>Turnover máximo aceito no mês, em %</strong> (quanto menor, melhor): ficou igual ou abaixo, fica verde; acima, vermelho.
        Exemplo: 3% = até 3 movimentações (metade de admissões + desligamentos) para cada 100 pessoas no mês.
        <span className="block mt-1">Vale para todos: o BI de RH, com qualquer filtro, e as Matrizes de KPIs DAF e Honda (Turnover geral e Turnover técnicos).</span>
        <span className="block mt-1">Preencha a coluna <strong>Ano</strong>, que vale para todos os meses. Preencha um mês só se a meta daquele mês for diferente. No trimestre e no ano, a meta é a média das metas dos meses.</span>
        {!podeEditar && <span className="block mt-1 text-amber-700">Somente leitura: a edição é liberada no Grupo de Acessos (ação &quot;Editar Metas do Turnover&quot;).</span>}
      </p>
      <div className="flex items-center gap-2 mb-3">
        <span className="font-semibold">Ano</span>
        <select className={inputCls} value={ano} onChange={e => setAno(Number(e.target.value))}>
          {[anoAtual - 2, anoAtual - 1, anoAtual, anoAtual + 1].map(a => <option key={a}>{a}</option>)}
        </select>
      </div>
      {valores === null ? <p className="text-slate-500 py-6 text-center">Carregando...</p> : (
        <div className="overflow-x-auto">
          <table className="text-[11px] whitespace-nowrap">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 bg-slate-50">
                <th className="text-left px-2 py-1.5 font-medium">Indicador</th>
                <th className="px-1 py-1.5 font-semibold text-slate-700">Ano</th>
                {MESES.map(m => <th key={m} className="px-1 py-1.5 font-medium">{m}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-100">
                <td className="px-2 py-1 font-medium">Turnover</td>
                {Array.from({ length: 13 }, (_, mes) => (
                  <td key={mes} className="px-1 py-1">
                    <span className="relative inline-block">
                      <input disabled={!podeEditar} inputMode="decimal" value={valores[mes] ?? ''} placeholder={mes ? (valores[0] || '') : ''}
                        onChange={e => setValores(v => ({ ...v, [mes]: e.target.value.replace('%', '') }))}
                        className={`${inputCls} w-16 text-center pr-4 ${mes === 0 ? 'font-semibold' : ''} disabled:bg-slate-50`} />
                      <span className={`pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-[11px] ${valores[mes] ? 'text-slate-700' : 'text-slate-400'}`}>%</span>
                    </span>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </Janela>
  )
}

function MenuEngrenagem({ itens }) {
  const [pos, setPos] = useState(null)
  const ref = useRef(null)
  return (
    <>
      <button ref={ref} type="button" title="Configurações" aria-label="Configurações" className={BOTAO_CABECALHO}
        onClick={() => { const r = ref.current.getBoundingClientRect(); setPos(p => (p ? null : { top: r.bottom + 4, right: window.innerWidth - r.right })) }}>
        <Settings className="h-4 w-4" />
      </button>
      {pos && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setPos(null)} />
          <div style={{ position: 'fixed', top: pos.top, right: pos.right }} className="z-50 w-64 bg-white border border-slate-200 rounded-md shadow-lg py-1 text-xs text-slate-800">
            {itens.map(it => (
              <button key={it.rotulo} type="button" onClick={() => { setPos(null); it.onClick() }}
                className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center gap-2">
                <it.icone className="h-3.5 w-3.5 text-slate-500" />{it.rotulo}
              </button>
            ))}
          </div>
        </>,
        document.body
      )}
    </>
  )
}

// Opções de um seletor a partir dos funcionários: [{ valor, rotulo, extra: ativos }], "(Sem …)" por último.
function opcoesDe(lista, valoresDe, sem) {
  const m = new Map()
  for (const e of lista) for (const v of valoresDe(e)) {
    const o = m.get(v) || { valor: v, rotulo: v, extra: 0 }
    if (!e.desligamento) o.extra++
    m.set(v, o)
  }
  return [['', [...m.values()].sort((a, b) => (a.valor === sem) - (b.valor === sem) || a.rotulo.localeCompare(b.rotulo, 'pt-BR'))]]
}
const listaUrl = (v) => (v ? v.split(',').map(x => x.trim()).filter(Boolean) : [])

// ── Tela ─────────────────────────────────────────────────────────────────────────────────────────────────
export default function BiIndicadoresRh() {
  const { hasPermission, hasAction, user } = useAuth()
  const { permiteNome } = useEmpresasPermitidas()
  const [params] = useSearchParams()
  const abas = INDICADORES_RH_ABAS.filter(a => hasPermission(a.perm))
  const CHAVE_ABA = 'bi-indicadores-rh-aba'
  const [aba, setAbaEstado] = useState(() => {
    // ?aba= (26/12/2026): o link da Matriz de KPIs abre direto na aba Turnover.
    const daUrl = params.get('aba')
    if (daUrl && abas.some(a => a.nome === daUrl)) return daUrl
    try { const v = sessionStorage.getItem(CHAVE_ABA); if (abas.some(a => a.nome === v)) return v } catch { /* sem sessionStorage */ }
    return abas[0]?.nome || null
  })
  const setAba = (v) => { setAbaEstado(v); try { sessionStorage.setItem(CHAVE_ABA, v) } catch { /* sem sessionStorage */ } }

  const quem = window.__visualizarComoEmail || user?.email || ''
  const [dados, setDados] = useState(() => guardado(quem).dados) // { arquivo, modificadoEm, lidoEm, empregados }
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const carregar = async (refresh = false) => {
    // Com resultado na tela, só o botão Atualizar mostra que está carregando; a entrada confere em silêncio.
    const silencioso = !refresh && !!guardado(quem).dados
    if (!silencioso) setCarregando(true)
    setErro('')
    try {
      const r = await fetch(`${BACKEND_URL}/api/rh-indicadores/empregados${refresh ? '?refresh=1' : ''}`)
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`)
      const novo = await r.json()
      guardado(quem).dados = novo
      setDados(novo)
    } catch (e) { if (!silencioso) setErro(`Não foi possível ler o relatório do RH: ${e.message}`) } finally { if (!silencioso) setCarregando(false) }
  }
  useEffect(() => { carregar() }, [])

  const hoje = new Date()
  const anoAtual = hoje.getFullYear()
  const [ano, setAno] = useState(anoAtual)
  const [mesIni, setMesIni] = useState(1)
  const [mesFim, setMesFim] = useState(hoje.getMonth() + 1)
  const maxMes = ano === anoAtual ? hoje.getMonth() + 1 : 12
  useEffect(() => { if (mesFim > maxMes) setMesFim(maxMes); if (mesIni > maxMes) setMesIni(1) }, [maxMes]) // eslint-disable-line react-hooks/exhaustive-deps
  const [metas, setMetas] = useState(() => guardado(quem).metas[ano] || [])
  const lerMetas = () => supabase.from('rh_turnover_metas').select('*').eq('ano', ano).then(({ data }) => { if (data) guardado(quem).metas[ano] = data; setMetas(data || []) })
  useEffect(() => { lerMetas() }, [ano]) // eslint-disable-line react-hooks/exhaustive-deps

  // Filtros (vazio = todos). ?departamentos= / ?agrupamentos= vêm do botão da Matriz de KPIs.
  const [empresasSel, setEmpresasSel] = useState([])
  const [deptsSel, setDeptsSel] = useState(() => listaUrl(params.get('departamentos')))
  const [setoresSel, setSetoresSel] = useState([])
  const [agrupsSel, setAgrupsSel] = useState(() => listaUrl(params.get('agrupamentos')))

  const empregados = useMemo(() => (dados?.empregados || []).filter(e => permiteNome(e.empresa_nome) || !e.empresa_id), [dados, permiteNome])
  const empresas = useMemo(() => {
    const m = new Map()
    for (const e of empregados) if (!m.has(chaveEmpresa(e))) m.set(chaveEmpresa(e), { valor: chaveEmpresa(e), rotulo: e.empresa_nome, grupo: e.grupo })
    const grupos = {}
    for (const o of m.values()) (grupos[NOME_GRUPO[o.grupo] || 'Outras empresas'] ||= []).push(o)
    return Object.entries(grupos).sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([n, l]) => [n, l.sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'))])
  }, [empregados])

  // ?empresa= vindo da Matriz de KPIs: TRUCKS / HONDA (todas da marca) ou o nome/cidade da loja.
  const empresaUrlAplicada = useRef(false)
  useEffect(() => {
    const emp = params.get('empresa')
    if (!emp || empresaUrlAplicada.current || !empresas.length) return
    empresaUrlAplicada.current = true
    const grupo = /HONDA|MOTOS/i.test(emp) ? 'MOTOS' : 'TRUCKS'
    const cidade = semAcento(emp.replace(/^.*-\s*/, '')).replace(/ do sul$/, '')
    const todas = empresas.flatMap(([, l]) => l).filter(o => o.grupo === grupo)
    const daCidade = /^(trucks|honda|caioba motos|motos)$/.test(cidade) ? todas : todas.filter(o => semAcento(o.rotulo).includes(cidade))
    setEmpresasSel((daCidade.length ? daCidade : todas).map(o => o.valor))
  }, [params, empresas])

  const passa = (e, ignorar = null) =>
    (!empresasSel.length || empresasSel.includes(chaveEmpresa(e)))
    && (ignorar === 'dept' || !deptsSel.length || deptsDe(e).some(d => deptsSel.includes(d)))
    && (ignorar === 'setor' || !setoresSel.length || setoresDe(e).some(s => setoresSel.includes(s)))
    && (ignorar === 'agrup' || !agrupsSel.length || agrupsSel.includes(agrupDe(e)))
  const filtrados = useMemo(() => empregados.filter(e => passa(e)), [empregados, empresasSel, deptsSel, setoresSel, agrupsSel]) // eslint-disable-line react-hooks/exhaustive-deps
  const noCalculo = filtrados // Autônomo já vem fora da base (backend)
  // Cada seletor mostra as opções que existem com os outros filtros.
  const opcoesDept = useMemo(() => opcoesDe(empregados.filter(e => passa(e, 'dept')), deptsDe, SEM_DEPT), [empregados, empresasSel, setoresSel, agrupsSel]) // eslint-disable-line react-hooks/exhaustive-deps
  const opcoesSetor = useMemo(() => opcoesDe(empregados.filter(e => passa(e, 'setor')), setoresDe, SEM_SETOR), [empregados, empresasSel, deptsSel, agrupsSel]) // eslint-disable-line react-hooks/exhaustive-deps
  const opcoesAgrup = useMemo(() => opcoesDe(empregados.filter(e => passa(e, 'agrup')), e => [agrupDe(e)], SEM_AGRUP), [empregados, empresasSel, deptsSel, setoresSel]) // eslint-disable-line react-hooks/exhaustive-deps

  const meses = useMemo(() => { const out = []; for (let m = mesIni; m <= mesFim; m++) out.push(m); return out }, [mesIni, mesFim])
  const serie = useMemo(() => meses.map(m => ({ mes: m, mov: movimentoDoMes(noCalculo, ano, m) })), [noCalculo, ano, meses])

  // Meta única do Turnover (pedido do usuário, 23/12/2026): a mesma com qualquer filtro e empresa.
  // Lida da linha TRUCKS|total (a janela grava o mesmo valor em todas as linhas); sem ela, a primeira do mês.
  const meta = useMemo(() => ({ grupo: null, ind: 'total' }), [])
  const metaDe = (mes) => {
    const doMes = (m) => metas.filter(x => Number(x.mes) === m)
    const pega = (lista) => lista.find(x => x.grupo === 'TRUCKS' && x.indicador === 'total') || lista[0]
    const l = pega(doMes(mes)) || pega(doMes(0))
    return l ? Number(l.meta) : null
  }

  const limitesPeriodo = useMemo(() => {
    const l = meses.map(m => limitesDoMes(ano, m)).filter(Boolean)
    return l.length ? { ini: l[0].ini, fim: l[l.length - 1].fim } : null
  }, [meses, ano])

  // Sinal para o cadastro (não é erro): ativos nos filtros sem Departamento no cadastro de Funcionários.
  const semCadastro = useMemo(() => {
    const ativos = filtrados.filter(e => !e.desligamento)
    return { semDept: ativos.filter(e => !e.departamentos?.length).length, foraCadastro: ativos.filter(e => !e.noCadastro).length }
  }, [filtrados])

  const podeMetas = hasAction('bi/indicadores-rh', 'editar_metas')
  const [janela, setJanela] = useState(null)

  if (!abas.length) return <div className="p-6 text-slate-500 text-sm">Sem acesso às abas deste BI. Peça a liberação no Grupo de Acessos.</div>

  return (
    <div className="min-h-full bg-[#020617] p-6 space-y-5">
      {/* Cabeçalho + filtros no modelo dos BIs do Pós-Vendas (degradê, logo, título em serifa). */}
      <div className="relative z-10 rounded-lg shadow-sm"
        style={{ background: 'linear-gradient(90deg, #fdf8ec 0%, #f8d78c 28%, #f0a30a 50%, #a08a35 68%, #4f6a6a 84%, #1a4d8f 100%)' }}>
        <div className="relative flex flex-wrap items-stretch justify-between gap-4 px-5 py-3">
          <div className="flex items-center gap-4 self-start">
            <img src={logoCaioba} alt="Caiobá" className="h-11 w-auto shrink-0" />
            <div className="w-0.5 self-stretch bg-[#1a4d8f]" />
            <div style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}>
              <h1 className="text-[22px] font-bold text-slate-900 uppercase leading-tight">Indicadores de RH</h1>
              <p className="text-[15px] italic text-slate-900 uppercase leading-tight mt-0.5">Gestão Estratégica</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-2">
              <p className="text-[10px] text-white leading-tight text-right" title={dados?.arquivo ? `Arquivo do RH: ${dados.arquivo}` : undefined}>
                Atualizado em:<br /><strong>{carregando ? '...' : fmtDataHora(dados?.modificadoEm)}</strong>
              </p>
              <button type="button" onClick={() => carregar(true)} disabled={carregando} title="Atualizar (reler o relatório do RH)" aria-label="Atualizar dados" className={BOTAO_CABECALHO}>
                <RefreshCw className={`h-4 w-4 ${carregando ? 'animate-spin' : ''}`} />
              </button>
              <MenuEngrenagem itens={[{ rotulo: 'Meta do Turnover', icone: Target, onClick: () => setJanela('metas') }]} />
            </div>
            {erro && <p className="text-[10px] text-red-600 bg-white/90 rounded px-2 py-1 max-w-[420px] text-right leading-tight">{erro}</p>}
            <div className="flex flex-wrap items-end justify-end gap-3">
              <div className="flex flex-col gap-1">
                <Rotulo icone={Building2}>Empresa</Rotulo>
                <SeletorMulti grupos={empresas} selecionados={empresasSel} onChange={setEmpresasSel} rotuloTodos="Todas" unidade="empresas" largura={300} larguraTotal />
              </div>
              <div className="flex flex-col gap-1">
                <Rotulo icone={Calendar}>Período</Rotulo>
                <div className="flex items-center gap-1.5">
                  <select className={inputCls} value={ano} onChange={e => setAno(Number(e.target.value))} aria-label="Ano">
                    {Array.from({ length: anoAtual - 2019 }, (_, i) => anoAtual - i).map(a => <option key={a}>{a}</option>)}
                  </select>
                  <select className={inputCls} value={mesIni} onChange={e => { const v = Number(e.target.value); setMesIni(v); if (v > mesFim) setMesFim(v) }} aria-label="Mês inicial">
                    {MESES.slice(0, maxMes).map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                  <span className="text-white text-xs">até</span>
                  <select className={inputCls} value={mesFim} onChange={e => { const v = Number(e.target.value); setMesFim(v); if (v < mesIni) setMesIni(v) }} aria-label="Mês final">
                    {MESES.slice(0, maxMes).map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Abas tipo "pasta" */}
      <div className="flex items-end gap-1 border-b-2 border-slate-200">
        {abas.map(a => (
          <button key={a.nome} type="button" onClick={() => setAba(a.nome)}
            className={`inline-flex items-center gap-1.5 px-4 rounded-t-md border border-b-0 text-[11px] font-semibold uppercase transition-colors ${
              aba === a.nome ? 'py-2 bg-[#1a4d8f] border-[#1a4d8f] text-white shadow-sm'
                : 'py-1.5 bg-gradient-to-b from-white to-slate-100 border-slate-300 text-slate-500 hover:text-slate-800 hover:to-slate-50'}`}>
            <a.icone className="h-3.5 w-3.5" />{a.nome}
          </button>
        ))}
      </div>

      {/* Filtros abaixo das abas (pedido do usuário, 23/12/2026) — valem para todas as abas. */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <Rotulo icone={Briefcase}>Departamento</Rotulo>
          <SeletorMulti grupos={opcoesDept} selecionados={deptsSel} onChange={setDeptsSel} unidade="departamentos" />
        </div>
        <div className="flex flex-col gap-1">
          <Rotulo icone={Layers}>Setor</Rotulo>
          <SeletorMulti grupos={opcoesSetor} selecionados={setoresSel} onChange={setSetoresSel} unidade="setores" />
        </div>
        <div className="flex flex-col gap-1">
          <Rotulo icone={Users}>Agrupamento de Cargos</Rotulo>
          <SeletorMulti grupos={opcoesAgrup} selecionados={agrupsSel} onChange={setAgrupsSel} unidade="agrupamentos" />
        </div>
      </div>

      {(semCadastro.semDept > 0 || semCadastro.foraCadastro > 0) && (
        <div className="flex items-center gap-2 rounded-md bg-amber-50 border border-amber-300 px-3 py-2 text-[11px] text-amber-900">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Nos filtros, {semCadastro.semDept} funcionário(s) ativo(s) sem Departamento no cadastro
            {semCadastro.foraCadastro > 0 && <> e {semCadastro.foraCadastro} que não estão no cadastro de Funcionários</>} — aparecem como &quot;{SEM_DEPT}&quot;
            e ficam fora da Matriz de KPIs. Ajuste em Cadastro de Tabelas › Funcionários / Cargos.
          </span>
        </div>
      )}

      {!dados && carregando && <p className="text-slate-300 text-sm">Lendo o relatório do RH...</p>}

      {dados && aba === 'Resumo' && <AbaResumo serie={serie} metaDe={metaDe} />}
      {dados && aba === 'Turnover' && (
        <AbaIndicadores serie={serie} ano={ano} metaDe={metaDe} meta={meses.some(m => metaDe(m) !== null) ? meta : null} />
      )}
      {dados && aba === 'Funcionários' && (
        <AbaFuncionarios lista={filtrados} limites={limitesPeriodo} />
      )}

      {janela === 'metas' && (
        <JanelaMetas onClose={() => setJanela(null)} anoInicial={ano} podeEditar={podeMetas} email={user?.email} onSalvo={lerMetas} />
      )}
    </div>
  )
}

// ── Aba Resumo (24/12/2026, pedido do usuário): só o relógio do Turnover ────────────────────────────────────
// Turnover do período e meta média dos meses — a mesma conta do card da aba Turnover.
function resumoDoPeriodo(serie, metaDe) {
  const validos = serie.filter(s => s.mov)
  const metas = validos.map(s => metaDe(s.mes)).filter(x => x !== null)
  return {
    turnover: turnoverDoPeriodo(validos.map(s => s.mov)),
    meta: metas.length ? metas.reduce((a, b) => a + b, 0) / metas.length : null,
  }
}

function AbaResumo({ serie, metaDe }) {
  const { turnover, meta } = resumoDoPeriodo(serie, metaDe)
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      <RelogioTurnover valor={turnover} meta={meta} />
    </div>
  )
}

// Relógio no modelo do Power BI (26/12/2026, pedido do usuário): arco inteiro verde dentro da meta ou vermelho
// acima dela (azul se não houver meta), resto cinza, traço da meta com
// o número do lado de fora, valor no centro e início/fim da escala embaixo. A escala cresce com o valor e a meta.
function RelogioTurnover({ valor, meta }) {
  const temMeta = meta !== null && meta > 0
  const alvo = Math.max(temMeta ? meta * 1.4 : 0, (valor || 0) * 1.4, 1)
  const max = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100].find(m => m >= alvo) || Math.ceil(alvo / 50) * 50
  const CX = 160, CY = 160, R = 128, L = 44 // centro, raio do meio do arco e largura do arco
  const ang = (v) => Math.PI * (1 - Math.min(Math.max(v, 0), max) / max)
  const pt = (v, r) => [CX + r * Math.cos(ang(v)), CY - r * Math.sin(ang(v))]
  const arco = (de, ate, cor) => {
    const [x1, y1] = pt(de, R), [x2, y2] = pt(ate, R)
    return <path d={`M ${x1} ${y1} A ${R} ${R} 0 0 1 ${x2} ${y2}`} stroke={cor} strokeWidth={L} fill="none" />
  }
  const [mx1, my1] = pt(meta || 0, R - L / 2), [mx2, my2] = pt(meta || 0, R + L / 2 + 4), [tx, ty] = pt(meta || 0, R + L / 2 + 10)
  const cor = valor === null || !temMeta ? '#605e5c' : valor <= meta ? '#059669' : '#dc2626'
  const cosMeta = Math.cos(ang(meta || 0))
  return (
    <div className="relative bg-white border border-slate-200 rounded-lg p-3">
      <BotaoInfo titulo="Turnover" info={INFO.relogio} />
      <p className="text-[11px] font-semibold text-indigo-950 pr-5">Turnover</p>
      <svg viewBox="-40 -14 400 196" className="w-full max-w-[380px] mx-auto mt-2" role="img"
        aria-label={`Turnover: ${fmtPct(valor)}${temMeta ? `, meta ${fmtPct(meta)}` : ''}`}>
        {arco(0, max, '#f3f2f1')}
        {valor > 0 && arco(0, valor, !temMeta ? '#118dff' : valor <= meta ? '#10b981' : '#ef4444')}
        {temMeta && (
          <>
            <line x1={mx1} y1={my1} x2={mx2} y2={my2} stroke="#12239e" strokeWidth="2" />
            <text x={tx} y={ty} fontSize="12" fill="#605e5c" textAnchor={cosMeta > 0.15 ? 'start' : cosMeta < -0.15 ? 'end' : 'middle'}>{fmtPct(meta)}</text>
          </>
        )}
        <text x={CX} y={CY - 18} fontSize="34" fill={cor} textAnchor="middle">{fmtPct(valor)}</text>
        <text x={CX - R} y={CY + 15} fontSize="12" fill="#252423" textAnchor="middle">{fmtPct(0)}</text>
        <text x={CX + R} y={CY + 15} fontSize="12" fill="#252423" textAnchor="middle">{fmtPct(max)}</text>
      </svg>
    </div>
  )
}

// ── Aba Turnover ──────────────────────────────────────────────────────────────────────────────────────
function AbaIndicadores({ serie, ano, metaDe, meta }) {
  const validos = serie.filter(s => s.mov)
  const periodo = useMemo(() => {
    const movs = validos.map(s => s.mov)
    return {
      turnover: turnoverDoPeriodo(movs),
      adm: movs.reduce((s, m) => s + m.admissoes, 0), desl: movs.reduce((s, m) => s + m.desligamentos, 0),
      ativosFim: movs.length ? movs[movs.length - 1].fim : null,
    }
  }, [serie]) // eslint-disable-line react-hooks/exhaustive-deps
  const metaPeriodo = useMemo(() => {
    const v = validos.map(s => metaDe(s.mes)).filter(x => x !== null)
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
  }, [serie, metaDe]) // eslint-disable-line react-hooks/exhaustive-deps
  const corVs = (v, m) => (v === null || m === null ? '#1a4d8f' : v <= m ? '#059669' : '#dc2626')
  const dadosGrafico = validos.map(s => ({
    mes: MESES[s.mes - 1], turnover: s.mov.turnover != null ? Number(s.mov.turnover.toFixed(2)) : null, meta: metaDe(s.mes),
  }))

  const th = 'px-2 py-2 font-medium text-slate-500 text-center'
  const td = 'px-2 py-1.5 text-center text-slate-700'
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card titulo="Turnover" valor={fmtPct(periodo.turnover)} cor={corVs(periodo.turnover, metaPeriodo)} info={INFO.turnover}
          rodape={metaPeriodo !== null ? `Meta ${fmtPct(metaPeriodo)}` : 'média mensal do período'} />
        <Card titulo="Admissões" valor={fmtNum(periodo.adm)} cor="#10b981" info={INFO.admissoes} />
        <Card titulo="Desligamentos" valor={fmtNum(periodo.desl)} cor="#f97316" info={INFO.desligamentos} />
        <Card titulo="Ativos no fim do período" valor={fmtNum(periodo.ativosFim)} cor="#6366f1" info={INFO.ativos} />
      </div>

      <div className="relative bg-white border border-slate-200 rounded-lg p-3">
        <BotaoInfo titulo="Turnover mês a mês" info={INFO.grafico} />
        <p className="text-[11px] font-semibold text-indigo-950 leading-tight mb-2 pr-5">Turnover mês a mês</p>
        <div className="h-64">
          {dadosGrafico.length === 0 ? <div className="h-full flex items-center justify-center text-[11px] text-slate-400">Sem meses no período.</div> : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dadosGrafico} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `${v}%`} width={44} />
                <Tooltip formatter={(v, n) => [fmtPct(v), n]} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="turnover" name="Turnover" stroke="#1a4d8f" strokeWidth={2} dot={{ r: 3 }} connectNulls>
                  {/* Valor de cada mês sobre o ponto (24/12/2026, pedido do usuário). */}
                  <LabelList dataKey="turnover" position="top" offset={8} style={{ fontSize: 10, fontWeight: 600, fill: '#1a4d8f' }} formatter={v => (v == null ? '' : fmtPct(v))} />
                </Line>
                {meta && <Line type="stepAfter" dataKey="meta" name="Meta" stroke="#dc2626" strokeDasharray="5 4" dot={false} />}
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="relative bg-white border border-slate-200 rounded-lg">
        <BotaoInfo titulo="Movimento mês a mês" info={INFO.tabela} />
        <p className="text-[11px] font-semibold text-indigo-950 px-3 pt-3 pr-8">Movimento mês a mês</p>
        <div className="overflow-x-auto">
        <table className="w-full text-[11px] whitespace-nowrap mt-2">
          <thead>
            <tr className="bg-slate-50 border-y border-slate-200">
              {['Mês', 'Ativos no início', 'Admissões', 'Desligamentos', 'Ativos no fim', 'Média de pessoas', 'Turnover', ...(meta ? ['Meta'] : [])]
                .map((h, i) => <th key={h} className={`${th} ${i === 0 ? 'text-left' : ''}`}>{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {serie.map(({ mes, mov: g }) => (
              <tr key={mes} className="border-b border-slate-100 hover:bg-slate-50">
                <td className="px-2 py-1.5 font-medium text-slate-700">{MESES[mes - 1]}/{ano}</td>
                {g ? (
                  <>
                    <td className={td}>{g.inicio}</td><td className={td}>{g.admissoes}</td><td className={td}>{g.desligamentos}</td>
                    <td className={td}>{g.fim}</td><td className={td}>{fmtNum(g.media, 1)}</td>
                    <td className={`${td} font-semibold`} style={{ color: corVs(g.turnover, metaDe(mes)) }}>{fmtPct(g.turnover)}</td>
                    {meta && <td className={td}>{fmtPct(metaDe(mes))}</td>}
                  </>
                ) : <td colSpan={meta ? 7 : 6} className="px-2 py-1.5 text-slate-400">mês ainda não começou</td>}
              </tr>
            ))}
            <tr className="bg-blue-50 font-bold text-blue-900 border-t-2 border-blue-200">
              <td className="px-2 py-1.5">Período</td>
              <td className={td} />
              <td className={td}>{periodo.adm}</td><td className={td}>{periodo.desl}</td><td className={td}>{fmtNum(periodo.ativosFim)}</td><td className={td} />
              <td className={td}>{fmtPct(periodo.turnover)}</td>
              {meta && <td className={td}>{fmtPct(metaPeriodo)}</td>}
            </tr>
          </tbody>
        </table>
        </div>
      </div>
    </div>
  )
}

// ── Aba Funcionários ─────────────────────────────────────────────────────────────────────────────────────
const STATUS = ['Ativos hoje', 'Admitidos no período', 'Desligados no período', 'Ativos no período', 'Todos']

function AbaFuncionarios({ lista, limites }) {
  const [status, setStatus] = useState('Ativos hoje')
  const [busca, setBusca] = useState('')
  const [ordem, setOrdem] = useState({ campo: 'nome', asc: true })
  const hoje = hojeIso()
  const filtro = semAcento(busca)
  const valorCol = (e, c) => (c === 'departamentos' ? deptsDe(e).join(', ') : c === 'setores' ? setoresDe(e).join(', ') : c === 'agrupamentoCargo' ? agrupDe(e) : e[c])
  const linhas = useMemo(() => {
    const dentro = (d) => !!d && !!limites && d >= limites.ini && d <= limites.fim
    return lista.filter(e => {
      if (status === 'Ativos hoje' && !ativoEm(e, hoje)) return false
      if (status === 'Admitidos no período' && !dentro(e.admissao)) return false
      if (status === 'Desligados no período' && !dentro(e.desligamento)) return false
      if (status === 'Ativos no período' && !(limites && e.admissao && e.admissao <= limites.fim && !(e.desligamento && e.desligamento < limites.ini))) return false
      return !filtro || semAcento(`${e.nome} ${e.cargo} ${e.codigo} ${e.empresa_nome}`).includes(filtro)
    }).sort((a, b) => {
      const va = valorCol(a, ordem.campo) ?? '', vb = valorCol(b, ordem.campo) ?? ''
      const c = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'pt-BR')
      return ordem.asc ? c : -c
    })
  }, [lista, status, filtro, ordem, limites, hoje]) // eslint-disable-line react-hooks/exhaustive-deps

  const COLS = [
    ['codigo', 'Código'], ['nome', 'Nome'], ['empresa_nome', 'Empresa'], ['cargo', 'Cargo'], ['agrupamentoCargo', 'Agrupamento de Cargos'],
    ['departamentos', 'Departamento'], ['setores', 'Setor'], ['admissao', 'Admissão'], ['situacaoNome', 'Situação'], ['dataSituacao', 'Data da situação'],
  ]
  const exportar = () => {
    const dadosXls = linhas.map(e => ({
      Código: e.codigo, Nome: e.nome, Empresa: e.empresa_nome, Cargo: e.cargo, 'Agrupamento de Cargos': agrupDe(e),
      Departamento: deptsDe(e).join(', '), Setor: setoresDe(e).join(', '), Admissão: fmtData(e.admissao),
      Situação: e.situacaoNome, 'Data da situação': fmtData(e.dataSituacao), Desligamento: fmtData(e.desligamento),
    }))
    const ws = XLSX.utils.json_to_sheet(dadosXls)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Funcionários')
    XLSX.writeFile(wb, `Indicadores RH - Funcionarios (${status}).xlsx`)
  }
  return (
    <div className="bg-white border border-slate-200 rounded-lg">
      <div className="flex flex-wrap items-center gap-3 px-3 py-2.5 border-b border-slate-200">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-semibold text-slate-600">Mostrar</span>
          <select className={inputCls} value={status} onChange={e => setStatus(e.target.value)}>
            {STATUS.map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-1 border border-slate-300 rounded px-1.5 w-72">
          <Search className="h-3 w-3 text-slate-400" />
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar nome, cargo, código ou empresa..." className="w-full text-[11px] py-1 focus:outline-none" />
        </div>
        <span className="text-[11px] text-slate-500">{linhas.length} funcionário(s)</span>
        <button type="button" onClick={exportar} disabled={!linhas.length}
          className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-300 text-[11px] text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          <Download className="h-3.5 w-3.5" /> Exportar Excel
        </button>
      </div>
      <div className="overflow-auto max-h-[65vh]">
        <table className="w-full text-[11px] whitespace-nowrap">
          <thead className="sticky top-0 bg-slate-50 z-10">
            <tr className="border-b border-slate-200">
              {COLS.map(([c, rot]) => (
                <th key={c} className="px-2 py-2 font-medium text-slate-500 text-left cursor-pointer select-none hover:text-slate-800"
                  onClick={() => setOrdem(o => ({ campo: c, asc: o.campo === c ? !o.asc : true }))}>
                  {rot}{ordem.campo === c ? (ordem.asc ? ' ▲' : ' ▼') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map(e => (
              <tr key={`${e.codigoEmpresa}|${e.codigo}|${e.nome}`} className={`border-b border-slate-100 hover:bg-slate-50`}>
                <td className="px-2 py-1.5">{e.codigo}</td>
                <td className="px-2 py-1.5 font-medium">{e.nome}</td>
                <td className="px-2 py-1.5">{e.empresa_nome}</td>
                <td className="px-2 py-1.5">{e.cargo}</td>
                <td className={`px-2 py-1.5 ${e.agrupamentoCargo ? '' : 'text-amber-700'}`}>{agrupDe(e)}</td>
                <td className={`px-2 py-1.5 ${e.departamentos?.length ? '' : 'text-amber-700'}`}>{deptsDe(e).join(', ')}</td>
                <td className={`px-2 py-1.5 ${e.setores?.length ? '' : 'text-amber-700'}`}>{setoresDe(e).join(', ')}</td>
                <td className="px-2 py-1.5">{fmtData(e.admissao)}</td>
                <td className={`px-2 py-1.5 ${e.desligamento ? 'text-red-600' : ''}`}>{e.situacaoNome}</td>
                <td className="px-2 py-1.5">{fmtData(e.dataSituacao)}</td>
              </tr>
            ))}
            {!linhas.length && <tr><td colSpan={COLS.length} className="px-2 py-6 text-center text-slate-400">Nenhum funcionário.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
