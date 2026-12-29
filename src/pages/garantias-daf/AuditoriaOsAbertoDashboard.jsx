import React, { useEffect, useMemo, useState, useCallback, useRef, Fragment } from 'react'
import { createPortal } from 'react-dom'
import {
  Loader2, Building2, Calendar, ChevronDown, ChevronRight, Gauge, ClipboardList, CalendarClock,
  User, Banknote, Hash, ArrowUpDown, ArrowUp, ArrowDown, History, X, Info, AlertTriangle,
} from 'lucide-react'
import { ResponsiveContainer, BarChart, PieChart, Pie, Cell, Bar, XAxis, YAxis, Tooltip } from 'recharts'
import { apiService } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import {
  fmt, fmtDate, primeiroUltimoNome, diasOficina, nomeSeletorEmpresa, empresaDaAuditoria,
  isPendente, isRespondida, STATUS_ENCERRADOS,
} from './auditoriaOsRegras'
import BotaoInfo from '../../components/BotaoInfo'
import { INFO_AUD, INFO_PAINEL } from './auditoriaOsInfo'

// Dashboard da Auditoria O.S. Aberta — recria o painel do Power BI ("Indicadores principais") com os dados
// das auditorias do sistema (aud_auditorias / aud_auditoria_os). Mesmas regras da visão Controle.

const semVeiculo = (r) => r.na_oficina === false
// Mesma regra do card "Veículos com mais de 30 dias na oficina" do Controle: 30+ dias E Na Oficina = Sim
const mais30 = (r) => { const d = diasOficina(r.data_criacao, r.data_auditoria); return d !== null && d >= 30 } // 30+ dias, com ou sem veículo na oficina
const tipoOs = (r) => r.tipo_os_descricao || r.tipo_os_sigla || '(Sem tipo)'
// Chave da O.S. para a reincidência: empresa + número (no agrupamento há várias empresas e os números se repetem)
const chaveOs = (r) => `${r._empKey || ''}|${r.os_numero}`

// Status da resposta de cada OS — o mesmo da 1ª coluna do relatório na visão Controle
const statusResposta = (r) => !isPendente(r) ? 'OK' : isRespondida(r) ? 'Respondido' : r._encerrada ? 'Sem resposta' : 'Responder'
const COR_STATUS = {
  Responder: 'bg-red-100 text-red-700 border border-red-200',
  Respondido: 'bg-green-100 text-green-700 border border-green-200',
  'Sem resposta': 'bg-slate-900 text-white',
  OK: 'bg-green-100 text-green-700',
}

const somar = (lista) => ({ qtd: lista.length, valor: lista.reduce((s, r) => s + (Number(r.total) || 0), 0) })
const agrupar = (lista, chave) => {
  const m = new Map()
  lista.forEach(r => { const k = chave(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r) })
  return [...m.entries()].map(([k, itens]) => ({ chave: k, itens, ...somar(itens) })).sort((a, b) => b.valor - a.valor)
}

const ABAS = [
  { key: 'indicadores', label: 'Indicadores', icon: Gauge },
  // O.S. Pendentes = OS em aberto sem veículo na oficina (Na Oficina = Não) — mesmo número do card do Controle
  { key: 'pendentes', label: 'O.S. Pendentes', icon: ClipboardList, filtro: semVeiculo, vazio: 'Nenhuma OS pendente.' },
  { key: 'mais30', label: 'O.S. ≥ 30 Dias', icon: CalendarClock, filtro: mais30, vazio: 'Nenhum veículo com 30 dias ou mais na oficina.' },
]

// Meio-círculo com o % (o "velocímetro" do card de pendentes)
// Medidor (meia-lua) — fica ao lado do card, em fundo branco; corArco acompanha a cor do card
// meta (0–1, opcional): risco escuro atravessando o arco na posição da meta
function Medidor({ pct, corArco = '#dc2626', meta }) {
  const p = Math.max(0, Math.min(1, pct || 0))
  const r = 34, c = Math.PI * r
  // Ponto do arco no ângulo da meta (0 = esquerda, 1 = direita), centro (42,42)
  const marca = meta == null ? null : (() => {
    const a = Math.PI * (1 - Math.max(0, Math.min(1, meta)))
    const ponto = (raio) => [42 + raio * Math.cos(a), 42 - raio * Math.sin(a)]
    return [ponto(r - 6), ponto(r + 6)]
  })()
  return (
    <svg viewBox="0 0 84 48" className="w-44 h-[100px] shrink-0">
      <path d="M8 42 A34 34 0 0 1 76 42" fill="none" stroke="#e2e8f0" strokeWidth="11" />
      <path d="M8 42 A34 34 0 0 1 76 42" fill="none" stroke={corArco} strokeWidth="11" strokeDasharray={`${p * c} ${c}`} />
      {marca && <line x1={marca[0][0]} y1={marca[0][1]} x2={marca[1][0]} y2={marca[1][1]} stroke="#475569" strokeOpacity="0.7" strokeWidth="0.8" strokeLinecap="round" />}
      <text x="42" y="44" textAnchor="middle" fill="#0f172a" style={{ fontSize: '9px', fontWeight: 700 }}>{(p * 100).toFixed(2).replace('.', ',')}%</text>
    </svg>
  )
}

// meta: percentual (0–100) cadastrado na engrenagem (Metas dos indicadores) ou null
function CardIndicador({ titulo, rotulo, valor, qtdTxt, cor, medidor, meta, info }) {
  // Meta vem do banco como texto ("5.00") — mostra 5 / 2,5
  const metaTxt = meta != null && meta !== '' ? Number(meta).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) : null
  return (
    // sem h-full: o card fica do tamanho dele e a tabela vem logo abaixo (com h-full ele esticava até o fim da coluna)
    <div className="flex flex-col gap-2">
      <div className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-center text-[11px] font-bold uppercase text-slate-700 leading-tight min-h-[44px] flex items-center justify-center gap-1.5">
        {titulo}<BotaoInfo titulo={rotulo} info={info} />
      </div>
      {/* Card colorido + medidor ao lado (fora do card), num quadro branco */}
      <div className="flex items-stretch gap-2">
        <div className={`flex-1 rounded-md p-4 text-white flex items-center min-h-[104px] ${cor}`}>
          <div>
            <p className="text-[11px] font-bold uppercase">{rotulo}</p>
            <p className="text-base font-bold mt-1">{valor}</p>
            <p className="text-[11px] mt-1 text-white/90">{qtdTxt}</p>
          </div>
        </div>
        {medidor !== undefined && (
          <div className="rounded-md border border-slate-200 bg-white px-3 py-1 flex flex-col items-center justify-center shrink-0">
            <Medidor pct={medidor} corArco={cor.includes('emerald') ? '#059669' : '#dc2626'} meta={meta != null ? meta / 100 : null} />
            {metaTxt && (
              <p className="text-[11px] font-bold text-slate-700 -mt-1">Meta {metaTxt}%</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// Matriz em vários níveis que abrem (como no Power BI): ex. Situação → Tipo de OS (grupo) → Tipo de OS → O.S.
// niveis: funções que dão a chave de cada nível; o último nível é a folha (sem seta).
// onInfo(os): ícone ⓘ na folha (1 O.S.) para abrir os dados dela; reincidentes + onHistorico: selo "R" que abre o histórico
function TabelaNiveis({ cabecalho, itens, niveis, onInfo, reincidentes, onHistorico, info }) {
  const [abertos, setAbertos] = useState(() => new Set())
  const alternar = (k) => setAbertos(prev => { const n = new Set(prev); n.has(k) ? n.delete(k) : n.add(k); return n })
  if (!itens.length) return <p className="text-[11px] text-slate-400 p-3">Sem dados.</p>
  const total = somar(itens)
  const linhas = []
  const montar = (lista, nivel, caminho) => {
    agrupar(lista, niveis[nivel]).forEach(g => {
      const chave = `${caminho}|${g.chave}`
      const folha = nivel === niveis.length - 1
      const aberto = abertos.has(chave)
      linhas.push(
        <tr key={chave} className={`border-b border-slate-100 ${folha ? '' : 'cursor-pointer hover:bg-slate-50'}`}
          onClick={() => !folha && alternar(chave)}>
          <td className={`p-1.5 ${nivel === 0 ? 'font-bold text-slate-800' : nivel === 1 ? 'font-semibold text-slate-700' : 'text-slate-600'}`}
            style={{ paddingLeft: `${6 + nivel * 14}px` }}>
            <span className="inline-flex items-start gap-1">
              {!folha && (aberto ? <ChevronDown className="h-3 w-3 mt-0.5 shrink-0" /> : <ChevronRight className="h-3 w-3 mt-0.5 shrink-0" />)}
              {g.chave}
              {folha && onInfo && g.itens.length === 1 && (
                <button type="button" onClick={e => { e.stopPropagation(); onInfo(g.itens[0]) }} title="Ver os dados da O.S."
                  className="ml-1 inline-flex items-center justify-center h-4 w-4 rounded-full text-indigo-600 hover:bg-indigo-100 shrink-0">
                  <Info className="h-3.5 w-3.5" />
                </button>
              )}
              {folha && onHistorico && g.itens.length === 1 && reincidentes?.has(chaveOs(g.itens[0])) && (
                <button type="button" onClick={e => { e.stopPropagation(); onHistorico(g.itens[0]) }}
                  title="Reincidência — clique para ver em quais auditorias anteriores a O.S. apareceu"
                  className="inline-flex items-center justify-center h-4 w-4 rounded text-[9px] font-bold bg-orange-100 text-orange-700 border border-orange-300 hover:bg-orange-200 shrink-0">
                  R
                </button>
              )}
            </span>
          </td>
          <td className={`p-1.5 text-right ${folha ? 'text-slate-700' : 'font-semibold'}`}>{g.qtd}</td>
          <td className={`p-1.5 text-right whitespace-nowrap ${folha ? 'text-slate-700' : 'font-semibold'}`}>{fmt(g.valor)}</td>
        </tr>
      )
      if (!folha && aberto) montar(g.itens, nivel + 1, chave)
    })
  }
  montar(itens, 0, '')
  return (
    <table className="w-full text-[11px]">
      <thead>
        <tr className="border-b border-slate-200 text-slate-500">
          <th className="text-left font-semibold p-1.5"><span className="inline-flex items-center gap-1">{cabecalho}<BotaoInfo titulo={`Tabela por ${cabecalho}`} info={info} /></span></th>
          <th className="text-right font-semibold p-1.5 w-16">Qtde OS</th>
          <th className="text-right font-semibold p-1.5 w-24">Vlr Total</th>
        </tr>
      </thead>
      <tbody>
        {linhas}
        <tr className="font-bold text-slate-900 bg-slate-50">
          <td className="p-1.5">Total</td>
          <td className="p-1.5 text-right">{total.qtd}</td>
          <td className="p-1.5 text-right whitespace-nowrap">{fmt(total.valor)}</td>
        </tr>
      </tbody>
    </table>
  )
}

// Agrupamento do Tipo de OS (gráfico "por Tipo de OS"): o Tipo Interno do cadastro Tipos de OS (dim_tipos_os) —
// Trucks liga pela sigla (V01, G03...). Tipo que não está no cadastro (ex.: Motos/MicroWork) cai na regra pelo nome.
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim()
const classificacaoPorNome = (nome) => {
  const n = semAcento(nome)
  if (n.includes('GARANTIA')) return 'Garantia'
  if (n.includes('SEGURADORA')) return 'Seguradora'
  if (n.includes('INTERNA')) return 'Interna'
  if (n.includes('REVISAO DE ENTREGA')) return 'Revisão de Entrega'
  if (n.includes('GRATUIT')) return 'Revisão Gratuita'
  if (n) return 'Cliente'
  return '(Sem tipo)'
}
const montarClassificador = (tipos) => {
  const porSigla = new Map(), porNome = new Map()
  ;(tipos || []).forEach(t => {
    const grupo = t.tipo_interno
    if (!grupo) return
    if (t.sigla) porSigla.set(semAcento(t.sigla), grupo)
    if (t.tipo_os) porNome.set(semAcento(t.tipo_os), grupo)
    if (t.sigla && t.tipo_os) porNome.set(semAcento(`${t.sigla} - ${t.tipo_os}`), grupo)
  })
  return (r) => porSigla.get(semAcento(r.tipo_os_sigla)) || porNome.get(semAcento(r.tipo_os_descricao))
    || classificacaoPorNome(r.tipo_os_descricao || r.tipo_os_sigla)
}

const AZUL_PBI = '#118dff'
const PALETA = ['#118dff', '#12239e', '#e66c37', '#6b007b', '#e044a7', '#744ec2', '#d9b300', '#d64550']
const fmtK = (v) => `R$ ${Math.round(Number(v) || 0).toLocaleString('pt-BR')}`
const nomeConsultor = (r) => r.consultor_nome || '(Sem consultor)'

function CaixaPbi({ titulo, info, children, className = '' }) {
  return (
    <div className={`rounded-md border border-slate-200 bg-white p-3 ${className}`}>
      {titulo && <p className="text-[11px] font-bold text-slate-700 uppercase mb-2 flex items-center gap-1">{titulo}<BotaoInfo titulo={titulo} info={info} /></p>}
      {children}
    </div>
  )
}

// Filtro cruzado da aba O.S. Pendentes (igual ao Power BI): clicar num consultor, fatia, barra ou na reincidência
// filtra a aba inteira; clicar de novo no mesmo item limpa. Cada gráfico mostra as próprias categorias (com os
// OUTROS filtros aplicados) e destaca a escolhida — por isso `casa(r, exceto)` ignora a dimensão do próprio gráfico.
const FILTROS_PEND_VAZIO = { consultor: null, tipo: null, situacao: null, reinc: null }
const ROTULO_FILTRO = { consultor: 'Consultor', tipo: 'Tipo de OS', situacao: 'Situação', reinc: 'O.S. na Auditoria' }

// rows: todas as OS da auditoria · base: as pendentes (sem veículo na oficina), sem filtro
// reincidentes: Set das OS que já apareceram em auditorias anteriores da empresa (null = carregando)
// txt: textos do painel — O.S. Pendentes ({ grupo: 'Pendências', indicador: 'O.S. Pendentes', pct: 'Pendência' }) ou O.S. ≥ 30 Dias
// meta: percentual (0–100) da engrenagem → Metas dos indicadores (a da aba aberta) ou null
function PainelPendentes({ rows, base, reincidentes, fx, setFx, casa, txt, meta = null, info = {} }) {
  const alternarFx = (dim, valor) => setFx(f => ({ ...f, [dim]: f[dim] === valor ? null : valor }))
  const limparFx = () => setFx(FILTROS_PEND_VAZIO)
  // Reincidência de um consultor: liga consultor + reincidência juntos; clicar de novo desliga os dois
  const alternarReincConsultor = (nome) => setFx(f => (f.reinc && f.consultor === nome ? { ...f, consultor: null, reinc: null } : { ...f, consultor: nome, reinc: true }))
  const total = somar(rows.filter(r => casa(r)))
  const pendentes = base.filter(r => casa(r))
  const tot = somar(pendentes)
  const pct = total.valor ? tot.valor / total.valor : 0
  const esmaecer = (dim, nome) => fx[dim] !== null && fx[dim] !== nome

  // Por consultor (tabela e rosca): com todos os filtros, menos o de consultor
  const porConsultor = useMemo(() => {
    const m = new Map()
    const linha = (k) => { if (!m.has(k)) m.set(k, { nome: k, abertoQtd: 0, abertoValor: 0, pendQtd: 0, pendValor: 0, reincQtd: 0, reincValor: 0 }); return m.get(k) }
    // Total de O.S. em aberto do consultor (todas as O.S. da auditoria, com os outros filtros da aba)
    rows.filter(r => casa(r, 'consultor')).forEach(r => { const c = linha(nomeConsultor(r)); c.abertoQtd++; c.abertoValor += Number(r.total) || 0 })
    base.filter(r => casa(r, 'consultor')).forEach(r => {
      const c = linha(nomeConsultor(r))
      c.pendQtd++; c.pendValor += Number(r.total) || 0
      if (reincidentes?.has(chaveOs(r))) { c.reincQtd++; c.reincValor += Number(r.total) || 0 }
    })
    return [...m.values()].sort((a, b) => b.pendValor - a.pendValor || b.abertoValor - a.abertoValor)
  }, [rows, base, casa, reincidentes])
  const totReinc = somar(pendentes.filter(r => reincidentes?.has(chaveOs(r))))
  const donut = porConsultor.filter(c => c.pendValor > 0)
    .map((c, i) => ({ nome: c.nome, valor: c.pendValor, cor: PALETA[i % PALETA.length] }))
  const totDonut = donut.reduce((s, d) => s + d.valor, 0)
  // Barras pelo Tipo Interno do Tipo de OS (Cliente, TruckPag, Garantia, Interna...) — no balão, os tipos que entraram
  const porTipo = agrupar(base.filter(r => casa(r, 'tipo')), r => r._grupoTipo).map(g => ({
    nome: g.chave, valor: g.valor, qtd: g.qtd, tipos: [...new Set(g.itens.map(tipoOs))].join(', '),
  }))
  const porSituacao = agrupar(base.filter(r => casa(r, 'situacao')), r => r.situacao_nome || '(Em branco)')
    .map(g => ({ nome: g.chave, valor: g.valor, qtd: g.qtd }))

  const tooltipValor = (v, _n, p) => [`${fmt(v)} · ${p?.payload?.qtd ?? ''} OS`, `Total O.S. ${txt.indicador.replace('O.S. ', '')}`]
  const ativos = Object.entries(fx).filter(([, v]) => v !== null)
  const celReinc = (ativo) => `p-1 text-right whitespace-nowrap text-orange-700 cursor-pointer hover:underline ${ativo ? 'bg-orange-100 font-bold' : ''}`

  return (
    <div className="space-y-3">
      {/* Filtros ativos (clicados nos gráficos/tabelas) */}
      {ativos.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-indigo-200 bg-indigo-50 px-3 py-2">
          <span className="text-[11px] font-bold text-indigo-700">Filtrando:</span>
          {ativos.map(([dim, v]) => (
            <button key={dim} type="button" onClick={() => alternarFx(dim, v)} title="Clique para tirar este filtro"
              className="inline-flex items-center gap-1 rounded-full bg-white border border-indigo-200 px-2 py-0.5 text-[11px] text-indigo-700 hover:bg-indigo-100">
              {ROTULO_FILTRO[dim]}: <strong>{dim === 'reinc' ? 'Reincidência' : v}</strong> <X className="h-3 w-3" />
            </button>
          ))}
          <button type="button" onClick={limparFx} className="ml-auto text-[11px] font-semibold text-indigo-700 hover:underline">Limpar filtros</button>
        </div>
      )}

      {/* Indicadores lado a lado: total em aberto · total pendentes · % do valor em pendência */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500 flex items-center gap-1">Total O.S. em Aberto<BotaoInfo titulo="Total O.S. em Aberto" info={info.aberto} /></p>
          <p className="text-base font-bold text-slate-900 mt-1">{fmtK(total.valor)}</p>
          <p className="text-[11px] text-slate-600 mt-3 pt-2 border-t border-slate-200">Qtde O.S. em Aberto {total.qtd}</p>
        </div>
        <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] text-slate-500 flex items-center gap-1">Total {txt.indicador}<BotaoInfo titulo={`Total ${txt.indicador}`} info={info.total} /></p>
          <p className="text-base font-bold text-slate-900 mt-1">{fmtK(tot.valor)}</p>
          <p className="text-[11px] text-slate-600 mt-3 pt-2 border-t border-slate-200">Qtde {txt.indicador} {tot.qtd}</p>
        </div>
        {/* % Vlr Pendência — só o indicador (meia-lua), sem card */}
        {/* Com meta: arco verde até a meta e vermelho acima, risco sutil na posição da meta e "Meta X%" embaixo */}
        <div className="flex flex-col items-center justify-center">
          {(() => {
            const temMeta = meta != null && meta !== ''
            const metaNum = temMeta ? Number(meta) : null
            const corArco = temMeta && pct * 100 <= metaNum ? '#059669' : '#dc2626'
            const a = temMeta ? Math.PI * (1 - Math.max(0, Math.min(1, metaNum / 100))) : null
            const pt = (raio) => [60 + raio * Math.cos(a), 62 - raio * Math.sin(a)]
            return (
              <svg viewBox="0 0 120 70" className="w-40 h-24">
                <path d="M12 62 A48 48 0 0 1 108 62" fill="none" stroke="#e2e8f0" strokeWidth="14" />
                <path d="M12 62 A48 48 0 0 1 108 62" fill="none" stroke={corArco} strokeWidth="14"
                  strokeDasharray={`${Math.max(0, Math.min(1, pct)) * Math.PI * 48} ${Math.PI * 48}`} />
                {temMeta && (() => { const [p1, p2] = [pt(48 - 8), pt(48 + 8)]; return (
                  <line x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke="#475569" strokeOpacity="0.7" strokeWidth="1.1" strokeLinecap="round" />
                ) })()}
                <text x="60" y="60" textAnchor="middle" fill="#0f172a" style={{ fontSize: '15px', fontWeight: 700 }}>
                  {(pct * 100).toFixed(2).replace('.', ',')}%
                </text>
              </svg>
            )
          })()}
          <p className="text-[11px] text-slate-500 -mt-1 flex items-center gap-1">% Vlr {txt.pct}<BotaoInfo titulo={`% Vlr ${txt.pct}`} info={info.pct} /></p>
          {meta != null && meta !== '' && (
            <p className="text-[11px] font-bold text-slate-700">Meta {Number(meta).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%</p>
          )}
        </div>
      </div>

      {/* Tabela por consultor e, ao lado, a rosca por consultor (lado a lado desde telas médias) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        {/* Tabela por consultor — clicar na linha filtra pelo consultor; na reincidência, só as reincidentes */}
        <CaixaPbi titulo={`Total de ${txt.grupo} por Consultor`} info={info.porConsultor} className="md:col-span-7 overflow-x-auto">
          <table className="w-full text-[10px]">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <th className="text-left font-semibold p-1">Consultor</th>
                <th className="text-right font-semibold p-1">Total O.S. em Aberto</th>
                <th className="text-right font-semibold p-1">Qtde</th>
                <th className="text-right font-semibold p-1">O.S. Pendentes</th>
                <th className="text-right font-semibold p-1">Qtde</th>
                <th className="text-right font-semibold p-1" title="Valor das O.S. pendentes ÷ valor total de O.S. em aberto">%</th>
                <th className="text-right font-semibold p-1 text-orange-700" title="Pendentes que já apareceram em auditorias anteriores da empresa">Reincidência</th>
                <th className="text-right font-semibold p-1 text-orange-700">Qtde</th>
              </tr>
            </thead>
            <tbody>
              {porConsultor.map(c => (
                <tr key={c.nome}
                  className={`border-b border-slate-100 cursor-pointer ${fx.consultor === c.nome ? 'bg-indigo-100 font-semibold' : 'odd:bg-slate-50/60 hover:bg-indigo-50'} ${esmaecer('consultor', c.nome) ? 'opacity-40' : ''}`}
                  onClick={() => alternarFx('consultor', c.nome)} title="Clique para filtrar a aba por este consultor">
                  <td className="p-1 whitespace-nowrap">{c.nome}</td>
                  <td className="p-1 text-right whitespace-nowrap">{fmt(c.abertoValor)}</td>
                  <td className="p-1 text-right">{c.abertoQtd}</td>
                  <td className="p-1 text-right whitespace-nowrap">{fmt(c.pendValor)}</td>
                  <td className="p-1 text-right">{c.pendQtd}</td>
                  <td className="p-1 text-right">{c.abertoValor ? `${(c.pendValor / c.abertoValor * 100).toFixed(2).replace('.', ',')}%` : '—'}</td>
                  <td className={celReinc(fx.reinc && fx.consultor === c.nome)}
                    onClick={e => { e.stopPropagation(); if (reincidentes) alternarReincConsultor(c.nome) }}
                    title="Clique para ver só as reincidências deste consultor">{reincidentes ? fmt(c.reincValor) : '…'}</td>
                  <td className={celReinc(fx.reinc && fx.consultor === c.nome)}
                    onClick={e => { e.stopPropagation(); if (reincidentes) alternarReincConsultor(c.nome) }}>
                    {reincidentes ? c.reincQtd : '…'}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td className="p-1">Total</td>
                <td className="p-1 text-right whitespace-nowrap">{fmt(total.valor)}</td>
                <td className="p-1 text-right">{total.qtd}</td>
                <td className="p-1 text-right whitespace-nowrap">{fmt(tot.valor)}</td>
                <td className="p-1 text-right">{tot.qtd}</td>
                <td className="p-1 text-right">{total.valor ? `${(pct * 100).toFixed(2).replace('.', ',')}%` : '—'}</td>
                <td className={celReinc(fx.reinc && !fx.consultor)} onClick={() => reincidentes && alternarFx('reinc', true)}
                  title="Clique para ver só as reincidências">{reincidentes ? fmt(totReinc.valor) : '…'}</td>
                <td className={celReinc(fx.reinc && !fx.consultor)} onClick={() => reincidentes && alternarFx('reinc', true)}>
                  {reincidentes ? totReinc.qtd : '…'}</td>
              </tr>
            </tbody>
          </table>
        </CaixaPbi>

        {/* Rosca por consultor — clicar na fatia ou na legenda filtra */}
        <CaixaPbi titulo={`Total de ${txt.grupo} por Consultor`} info={info.rosca} className="md:col-span-5">
          {donut.length === 0 ? <p className="text-[11px] text-slate-400">Sem pendências.</p> : (
            <div className="flex items-center gap-2">
              <div className="w-40 h-40 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={donut} dataKey="valor" nameKey="nome" innerRadius="55%" outerRadius="90%" paddingAngle={1} stroke="none"
                      onClick={(d) => { const n = d?.payload?.nome || d?.nome || d?.name; if (n) alternarFx('consultor', n) }} className="cursor-pointer"
                      labelLine={false}
                      label={({ cx, cy, midAngle, innerRadius, outerRadius, percent, index }) => {
                        // % só nas 4 maiores fatias (já vêm em ordem) e quando a fatia comporta o texto
                        if (index > 3 || percent < 0.05) return null
                        const r = innerRadius + (outerRadius - innerRadius) / 2
                        const x = cx + r * Math.cos(-midAngle * Math.PI / 180)
                        const y = cy + r * Math.sin(-midAngle * Math.PI / 180)
                        return (
                          <text x={x} y={y} fill="#fff" textAnchor="middle" dominantBaseline="central" className="pointer-events-none" style={{ fontSize: 9, fontWeight: 700 }}>
                            {`${Math.round(percent * 100)}%`}
                          </text>
                        )
                      }}>
                      {donut.map(d => <Cell key={d.nome} fill={d.cor} fillOpacity={esmaecer('consultor', d.nome) ? 0.3 : 1} />)}
                    </Pie>
                    <Tooltip contentStyle={{ fontSize: 11 }} formatter={(v, n) => [`${fmt(v)} (${totDonut ? ((v / totDonut) * 100).toFixed(2).replace('.', ',') : 0}%)`, n]} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex-1 min-w-0 space-y-1">
                <p className="text-[10px] font-bold text-slate-600">Consultor</p>
                {donut.map(d => (
                  <button key={d.nome} type="button" onClick={() => alternarFx('consultor', d.nome)}
                    className={`w-full flex items-center gap-1.5 text-[10px] text-left text-slate-700 truncate hover:underline ${esmaecer('consultor', d.nome) ? 'opacity-40' : ''} ${fx.consultor === d.nome ? 'font-bold' : ''}`}
                    title={`${d.nome} · ${fmt(d.valor)}`}>
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ background: d.cor }} />{d.nome}
                  </button>
                ))}
              </div>
            </div>
          )}
        </CaixaPbi>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        <CaixaPbi titulo={`Total de ${txt.grupo} por Tipo de OS`} info={info.porTipo}>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={porTipo} margin={{ top: 18, right: 8, left: 8, bottom: 4 }}>
                <XAxis dataKey="nome" tick={{ fontSize: 10 }} interval={0} />
                <YAxis hide />
                <Tooltip contentStyle={{ fontSize: 11, maxWidth: 360, whiteSpace: 'normal' }}
                  formatter={tooltipValor}
                  labelFormatter={(nome, itens) => {
                    const tipos = itens?.[0]?.payload?.tipos
                    return tipos ? `${nome} — ${tipos}` : nome
                  }} />
                <Bar dataKey="valor" fill={AZUL_PBI} label={{ position: 'top', fontSize: 9, formatter: fmtK }}
                  className="cursor-pointer" onClick={(d) => { const n = d?.payload?.nome || d?.nome; if (n) alternarFx('tipo', n) }}>
                  {porTipo.map(d => <Cell key={d.nome} fill={AZUL_PBI} fillOpacity={esmaecer('tipo', d.nome) ? 0.3 : 1} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CaixaPbi>
        <CaixaPbi titulo={`Total de ${txt.grupo} por Situação`} info={info.porSituacao}>
          <div style={{ height: Math.max(180, porSituacao.length * 34 + 20) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={porSituacao} layout="vertical" margin={{ top: 4, right: 70, left: 8, bottom: 4 }}>
                <XAxis type="number" hide />
                {/* Situação numa linha só: largura do eixo pelo maior nome e texto desenhado sem quebra */}
                <YAxis type="category" dataKey="nome" interval={0}
                  width={Math.min(360, Math.max(80, ...porSituacao.map(s => String(s.nome).length * 5.2 + 12)))}
                  tick={({ x, y, payload }) => (
                    <text x={x - 4} y={y} textAnchor="end" dominantBaseline="central" fill="#475569"
                      style={{ fontSize: 9, whiteSpace: 'nowrap', cursor: 'pointer', fontWeight: fx.situacao === payload.value ? 700 : 400 }}
                      onClick={() => alternarFx('situacao', payload.value)}>
                      {payload.value}
                    </text>
                  )} />
                <Tooltip contentStyle={{ fontSize: 11 }} formatter={tooltipValor} />
                <Bar dataKey="valor" fill={AZUL_PBI} label={{ position: 'right', fontSize: 9, formatter: fmtK }}
                  className="cursor-pointer" onClick={(d) => { const n = d?.payload?.nome || d?.nome; if (n) alternarFx('situacao', n) }}>
                  {porSituacao.map(d => <Cell key={d.nome} fill={AZUL_PBI} fillOpacity={esmaecer('situacao', d.nome) ? 0.3 : 1} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CaixaPbi>
      </div>
    </div>
  )
}

// Lista de OS das abas (Pendentes, Sem veículo, ≥ 30 dias)
// reincidentes: Set das OS que já apareceram em auditorias anteriores (null = carregando) → coluna O.S. na Auditoria
function TabelaOs({ linhas, mostrarEmpresa, vazio, reincidentes, onVerHistorico }) {
  // Ordenação ao clicar no cabeçalho: crescente → decrescente → ordem original (vazios sempre no fim)
  const [ord, setOrd] = useState({ col: null, dir: 'asc' })
  if (!linhas.length) return <p className="text-[11px] text-slate-400 p-4">{vazio}</p>
  const tot = somar(linhas)
  const valorCol = {
    situacao: r => statusResposta(r),
    empresa: r => r._empresa,
    dt_os: r => r.data_criacao,
    dias: r => diasOficina(r.data_criacao, r.data_auditoria),
    os: r => Number(r.os_numero) || r.os_numero,
    consultor: r => r.consultor_nome,
    proprietario: r => r.proprietario_veiculo,
    placa: r => r.veiculo_placa,
    tipo: r => tipoOs(r),
    total: r => Number(r.total) || 0,
    na_oficina: r => (r.na_oficina === true ? 2 : r.na_oficina === false ? 1 : null),
    situacao_os: r => r.situacao_nome,
    observacao: r => r.observacao,
    previsao: r => r.data_previsao,
    na_auditoria: r => (!reincidentes ? null : reincidentes.has(chaveOs(r)) ? 'Reincidência' : 'Nova'),
  }
  const vazioV = (v) => v === null || v === undefined || v === ''
  const ordenadas = !ord.col ? linhas : [...linhas].sort((a, b) => {
    const va = valorCol[ord.col](a), vb = valorCol[ord.col](b)
    if (vazioV(va) || vazioV(vb)) return vazioV(va) === vazioV(vb) ? 0 : vazioV(va) ? 1 : -1
    const r = typeof va === 'number' && typeof vb === 'number' ? va - vb
      : String(va).localeCompare(String(vb), 'pt-BR', { numeric: true, sensitivity: 'base' })
    return ord.dir === 'asc' ? r : -r
  })
  const th = (col, label, cls = '') => {
    const Icone = ord.col !== col ? ArrowUpDown : ord.dir === 'asc' ? ArrowUp : ArrowDown
    return (
      <th className={`p-2 ${cls}`}>
        <button type="button"
          onClick={() => setOrd(o => o.col !== col ? { col, dir: 'asc' } : o.dir === 'asc' ? { col, dir: 'desc' } : { col: null, dir: 'asc' })}
          className={`inline-flex items-center gap-1 uppercase whitespace-nowrap hover:text-slate-800 ${ord.col === col ? 'text-indigo-600' : ''}`}>
          {label} <Icone className="h-3 w-3" />
        </button>
      </th>
    )
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[11px]">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold">
            {th('situacao', 'Situação')}
            {mostrarEmpresa && th('empresa', 'Empresa')}
            {th('dt_os', 'Dt. OS')}
            {th('dias', 'Dias', 'text-center')}
            {th('os', 'Nº OS')}
            {th('consultor', 'Consultor')}
            {th('proprietario', 'Proprietário')}
            {th('placa', 'Placa')}
            {th('tipo', 'Tipo OS')}
            {th('total', 'Total', 'text-right')}
            {th('na_oficina', 'Na Oficina', 'text-center')}
            {th('situacao_os', 'Situação OS')}
            {th('observacao', 'Descrição da Situação')}
            {th('previsao', 'Dt. Previsão')}
            {th('na_auditoria', 'O.S. na Auditoria')}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 text-slate-700">
          {ordenadas.map(r => {
            const st = statusResposta(r)
            const d = diasOficina(r.data_criacao, r.data_auditoria)
            return (
              <tr key={r.id} className="hover:bg-slate-50/70">
                <td className="p-2"><span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ${COR_STATUS[st]}`}>{st}</span></td>
                {mostrarEmpresa && <td className="p-2 whitespace-nowrap">{r._empresa}</td>}
                <td className="p-2 whitespace-nowrap">{fmtDate(r.data_criacao)}</td>
                <td className="p-2 text-center">
                  {d === null ? '—' : <span className={`inline-flex px-1.5 rounded font-bold ${d >= 30 ? 'bg-red-100 text-red-700' : d >= 20 ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'}`}>{d}d</span>}
                </td>
                <td className="p-2 font-mono font-bold text-slate-900">{r.os_numero || '—'}</td>
                <td className="p-2 whitespace-nowrap">{primeiroUltimoNome(r.consultor_nome)}</td>
                <td className="p-2 min-w-[200px]">{r.proprietario_veiculo || '—'}</td>
                <td className="p-2 font-mono whitespace-nowrap">{r.veiculo_placa || '—'}</td>
                <td className="p-2 whitespace-nowrap">{tipoOs(r)}</td>
                <td className="p-2 text-right whitespace-nowrap font-semibold">{r.total > 0 ? fmt(r.total) : '—'}</td>
                <td className="p-2 text-center">{r.na_oficina === true ? 'Sim' : r.na_oficina === false ? 'Não' : '—'}</td>
                <td className="p-2 whitespace-nowrap">{r.situacao_nome || '—'}</td>
                <td className="p-2 min-w-[220px]">{r.observacao || '—'}</td>
                <td className="p-2 whitespace-nowrap">{r.data_previsao ? fmtDate(r.data_previsao) : '—'}</td>
                <td className="p-2 whitespace-nowrap">
                  {!reincidentes ? <span className="text-slate-300">…</span>
                    : reincidentes.has(chaveOs(r))
                      ? <span className="inline-flex items-center gap-1.5">
                          <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-700 border border-orange-200">Reincidência</span>
                          {onVerHistorico && (
                            <button type="button" onClick={() => onVerHistorico(r)} title="Ver em quais auditorias anteriores a OS apareceu"
                              className="inline-flex items-center justify-center h-6 w-6 rounded-md text-orange-600 hover:bg-orange-50 border border-orange-200">
                              <History className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </span>
                      : <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-700 border border-sky-200">Nova</span>}
                </td>
              </tr>
            )
          })}
          <tr className="bg-slate-50 font-bold text-slate-900">
            <td className="p-2" colSpan={mostrarEmpresa ? 9 : 8}>Total — {tot.qtd} OS</td>
            <td className="p-2 text-right whitespace-nowrap">{fmt(tot.valor)}</td>
            <td colSpan={5} />
          </tr>
        </tbody>
      </table>
    </div>
  )
}

// Seletor de empresas com caixinhas por agrupamento (mesmo modelo do BI Planos de Manutenção / Possibilidades).
// "Todos" marca todas; marcar o agrupamento marca/desmarca as empresas dele. Nenhuma marcada = "— Selecione —".
function SeletorEmpresasAud({ grupos, selecionadas, onChange }) {
  const [aberto, setAberto] = useState(false)
  const [pos, setPos] = useState(null)
  const ref = useRef(null)
  const todas = grupos.flatMap(([, l]) => l)
  const alternar = (ids, marcar) => {
    const set = new Set(selecionadas)
    ids.forEach(id => (marcar ? set.add(id) : set.delete(id)))
    onChange([...set])
  }
  const tudo = todas.length > 0 && todas.every(e => selecionadas.includes(e.id))
  const resumo = selecionadas.length === 0 ? '— Selecione —'
    : tudo ? 'Todos'
    : selecionadas.length === 1 ? nomeSeletorEmpresa(todas.find(e => e.id === selecionadas[0]) || {}) || '1 empresa'
    : `${selecionadas.length} empresas`
  const abrir = () => {
    if (ref.current) {
      const r = ref.current.getBoundingClientRect()
      setPos({ top: r.bottom + 4, left: r.left, width: Math.max(r.width, 300) })
    }
    setAberto(a => !a)
  }
  return (
    <>
      <button ref={ref} type="button" onClick={abrir}
        className="h-9 w-full text-[11px] px-2 rounded-md bg-white border border-slate-300 text-slate-900 flex items-center justify-between gap-2">
        <span className="truncate">{resumo}</span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
      </button>
      {aberto && pos && createPortal(
        <>
          <div className="fixed inset-0 z-40" onClick={() => setAberto(false)} />
          <div style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width }}
            className="z-50 bg-white border border-slate-200 rounded-md shadow-lg py-1 text-xs text-slate-800 max-h-[380px] overflow-y-auto whitespace-nowrap">
            <button type="button" onClick={() => onChange(tudo ? [] : todas.map(e => e.id))}
              className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 font-semibold ${tudo ? 'text-orange-600' : 'text-orange-700/80'}`}>
              Todos
            </button>
            {grupos.map(([nome, lista]) => {
              const ids = lista.map(e => e.id)
              const qtd = ids.filter(id => selecionadas.includes(id)).length
              return (
                <div key={nome} className="border-t border-slate-100 mt-1 pt-1">
                  <label className="flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 cursor-pointer font-bold uppercase text-[11px] text-slate-600">
                    <input type="checkbox" className="h-3.5 w-3.5 accent-indigo-600"
                      checked={qtd === ids.length}
                      ref={el => { if (el) el.indeterminate = qtd > 0 && qtd < ids.length }}
                      onChange={ev => alternar(ids, ev.target.checked)} />
                    {nome}
                  </label>
                  {lista.map(e => (
                    <label key={e.id} className="flex items-center gap-2 pl-8 pr-3 py-1.5 hover:bg-slate-50 cursor-pointer">
                      <input type="checkbox" className="h-3.5 w-3.5 accent-indigo-600" checked={selecionadas.includes(e.id)}
                        onChange={ev => alternar([e.id], ev.target.checked)} />
                      {nomeSeletorEmpresa(e)}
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

// selecao/onSelecao: empresa e auditoria compartilhadas com a visão Controle ({ empresa, auditoria, data })
// slotFiltros: elemento do cabeçalho do BI para os seletores; onSlotVisao: ref p/ os ícones Dashboard | Controle
// versao: muda quando a engrenagem altera alguma auditoria → recarrega auditorias e OS
// aba / barraAbas: no BI as abas (Indicadores · O.S. Pendentes · O.S. ≥ 30 Dias · Auditoria) são desenhadas pela página
export default function AuditoriaOsAbertoDashboard({ selecao = null, onSelecao = null, slotFiltros = null, onSlotVisao = null, versao = 0, onStatusAuditoria = null, aba: abaExterna = null, barraAbas = null }) {
  const { isAdminEfetivo, empresasPermitidasEfetivas } = useAuth()
  // Metas dos indicadores (aud_configuracoes — engrenagem do Controle → Metas dos indicadores)
  const [metasAud, setMetasAud] = useState(null)
  useEffect(() => { apiService.getAuditoriaConfig().then(setMetasAud).catch(() => {}) }, [versao])
  const [empresas, setEmpresas] = useState([])
  const [auditorias, setAuditorias] = useState([])
  // Empresas marcadas no seletor (caixinhas por agrupamento). Nenhuma = painel vazio; uma = escolhe a data da
  // auditoria; várias (ou Todos) = última auditoria de cada empresa marcada (isGrupo)
  const [empresasSel, setEmpresasSel] = useState(() => selecao?.empresa ? [selecao.empresa]
    : String(selecao?.data || '').startsWith('emps:') ? selecao.data.slice(5).split(',').filter(Boolean) : [])
  const isGrupo = empresasSel.length > 1
  const empresaId = empresasSel.length === 1 ? empresasSel[0] : isGrupo ? 'varias' : '' // '' = nenhuma marcada
  // dataSel: id da auditoria (uma empresa). Com várias não se escolhe data (vale a última de cada empresa)
  const [dataSel, setDataSel] = useState(selecao?.empresa ? (selecao.auditoria || '') : '')
  useEffect(() => {
    // Várias empresas vão no parâmetro "data" da URL; a visão Controle recebe empresa vazia (escolhe uma lá)
    onSelecao?.(isGrupo ? { empresa: '', auditoria: '', data: `emps:${empresasSel.join(',')}` } : { empresa: empresaId, auditoria: dataSel, data: '' })
  }, [empresasSel, dataSel]) // eslint-disable-line react-hooks/exhaustive-deps
  const [abaInterna, setAba] = useState('indicadores')
  const aba = abaExterna || abaInterna
  const [rows, setRows] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [carregandoOs, setCarregandoOs] = useState(false)
  const [erro, setErro] = useState('')

  // Mês da meta = mês da data da auditoria aberta (a mais recente, quando "Todas" junta várias empresas);
  // sem auditoria, o mês atual
  const anoMesRef = useMemo(() => {
    const datas = rows.map(r => String(r.data_auditoria || '')).filter(Boolean).sort()
    const ref = datas.length ? datas[datas.length - 1] : new Date().toISOString().slice(0, 10)
    return ref.slice(0, 7) // 'aaaa-mm'
  }, [rows])
  const [metaMes, setMetaMes] = useState(null)
  useEffect(() => {
    const [a, m] = anoMesRef.split('-').map(Number)
    let vivo = true
    apiService.getAuditoriaMetaMes(a, m).then(d => { if (vivo) setMetaMes(d) }).catch(() => { if (vivo) setMetaMes(null) })
    return () => { vivo = false }
  }, [anoMesRef, versao])

  // Empresas e auditorias (mesma regra de empresas da visão Controle)
  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        await apiService.encerrarPrazosAuditoria().catch(() => {})
        const [emps, auds] = await Promise.all([apiService.getEmpresas(), apiService.getAuditorias()])
        if (!vivo) return
        const permitidas = (isAdminEfetivo ? emps : emps.filter(e => empresasPermitidasEfetivas.has(e.id)))
          .filter(empresaDaAuditoria)
          .sort((a, b) => nomeSeletorEmpresa(a).localeCompare(nomeSeletorEmpresa(b), 'pt-BR'))
        const ids = new Set(permitidas.map(e => e.id))
        const nomes = new Set(permitidas.map(e => e.nome_empresa))
        setEmpresas(permitidas)
        setAuditorias(auds.filter(a => (a.empresa_id ? ids.has(a.empresa_id) : nomes.has(a.empresa_nome))))
      } catch (e) { if (vivo) setErro(e.message || String(e)) }
      finally { if (vivo) setCarregando(false) }
    })()
    return () => { vivo = false }
  }, [isAdminEfetivo, empresasPermitidasEfetivas, versao])

  // ?loja=CAMPO GRANDE (ou TRUCKS = todas as Trucks) — link de origem da Matriz de KPIs (14/11/2026): abre com a
  // empresa do quadro marcada, uma vez, quando as empresas chegam (só se a URL não trouxe outra seleção).
  const lojaDoLink = useRef(new URLSearchParams(window.location.search).get('loja'))
  // ?finalizadas=1 (link da Matriz de KPIs, 29/12/2026): abre com a última auditoria FINALIZADA de cada empresa — a
  // mesma que a Matriz usa (as em andamento não entram).
  const soFinalizadas = useRef(new URLSearchParams(window.location.search).get('finalizadas') === '1').current
  const ehFinalizada = (a) => STATUS_ENCERRADOS.includes(a.status)
  useEffect(() => {
    const alvo = lojaDoLink.current
    if (!alvo || !empresas.length) return
    lojaDoLink.current = null
    if (empresasSel.length) return
    const n = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/ DO SUL$/, '').trim()
    const sel = empresas.filter(e => {
      const nome = n(e.empresa_fantasia || e.nome_empresa_sistema || e.nome_empresa)
      return nome.includes('TRUCKS') && (n(alvo) === 'TRUCKS' || nome.includes(n(alvo)))
    }).map(e => e.id)
    if (sel.length) setEmpresasSel(sel)
  }, [empresas]) // eslint-disable-line react-hooks/exhaustive-deps

  const nomeEmpresaAud = useMemo(() => {
    const porId = new Map(empresas.map(e => [e.id, nomeSeletorEmpresa(e)]))
    return (a) => porId.get(a.empresa_id) || a.empresa_nome || '—'
  }, [empresas])
  const ordemAud = (a, b) => `${b.data_auditoria}|${b.criado_em || ''}`.localeCompare(`${a.data_auditoria}|${a.criado_em || ''}`)

  // Empresas por agrupamento (Caiobá Motos / Caiobá Trucks), para o seletor com caixinhas
  const gruposEmpresas = useMemo(() => {
    const m = new Map()
    empresas.forEach(e => { const k = (e.agrupamento_nome || 'Outras').trim().toUpperCase(); if (!m.has(k)) m.set(k, []); m.get(k).push(e) })
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
  }, [empresas])
  const empresasDoGrupo = useMemo(() => (isGrupo ? empresas.filter(e => empresasSel.includes(e.id)) : []), [empresas, empresasSel, isGrupo])
  // Auditorias das empresas marcadas, mais recente primeiro
  const audsEmpresa = useMemo(() => {
    const ids = new Set(empresasSel)
    return auditorias.filter(a => ids.has(a.empresa_id)).sort(ordemAud)
  }, [auditorias, empresasSel])

  // Ao trocar a empresa: já seleciona a última auditoria dela (ou "última de cada empresa" em Todas).
  // Se a escolha atual (ex.: vinda da visão Controle) continua válida, mantém.
  useEffect(() => {
    if (carregando) return
    setDataSel(atual => empresaId && !isGrupo
      ? (audsEmpresa.some(a => a.id === atual) ? atual : ((soFinalizadas ? audsEmpresa.find(ehFinalizada) : audsEmpresa[0])?.id || ''))
      : '')
  }, [empresaId, isGrupo, audsEmpresa, carregando]) // eslint-disable-line react-hooks/exhaustive-deps

  // Auditorias consideradas no painel
  const audsSelecionadas = useMemo(() => {
    // Sem empresa e data escolhidas, o painel fica vazio (nenhum valor)
    if (isGrupo) {
      // Agrupamento: a última auditoria de cada empresa (audsEmpresa já vem da mais recente para a mais antiga)
      const ultima = new Map()
      audsEmpresa.forEach(a => { if (!ultima.has(a.empresa_id) && (!soFinalizadas || ehFinalizada(a))) ultima.set(a.empresa_id, a) })
      return [...ultima.values()]
    }
    if (!empresaId || !dataSel) return []
    return audsEmpresa.filter(a => a.id === dataSel)
  }, [empresaId, isGrupo, dataSel, audsEmpresa])
  // Avisa o BI o status da auditoria escolhida (etiqueta "Em andamento" ao lado de Dashboard | Controle)
  const statusSelecionada = isGrupo ? null : (audsSelecionadas[0]?.status || null)
  useEffect(() => { onStatusAuditoria?.(statusSelecionada) }, [statusSelecionada]) // eslint-disable-line react-hooks/exhaustive-deps

  // Reincidência: OS da auditoria escolhida que já apareceram em auditorias ANTERIORES da mesma empresa
  // (mesma regra da coluna "O.S. na Auditoria" do Controle). null = carregando.
  // historicoOs: Map os_numero → aparições anteriores (mais recente primeiro); reincidentes = as chaves
  const [historicoOs, setHistoricoOs] = useState(null)
  const reincidentes = useMemo(() => (historicoOs ? new Set(historicoOs.keys()) : null), [historicoOs])
  const [modalHistoricoOs, setModalHistoricoOs] = useState(null) // OS (linha) cujo histórico está aberto
  const [modalInfoOs, setModalInfoOs] = useState(null) // OS (linha) cujos dados estão abertos (ícone ⓘ)

  // Cadastro Tipos de OS → agrupamento (Tipo Interno) usado no gráfico "por Tipo de OS"
  const [tiposOs, setTiposOs] = useState([])
  useEffect(() => { apiService.getTiposOS().then(setTiposOs).catch(() => setTiposOs([])) }, [])
  const classificarTipo = useMemo(() => montarClassificador(tiposOs), [tiposOs])

  // Filtro cruzado da aba O.S. Pendentes (clique em consultor, fatia, barra ou reincidência); zera ao trocar a auditoria
  const [fxPend, setFxPend] = useState(FILTROS_PEND_VAZIO)
  useEffect(() => { setFxPend(FILTROS_PEND_VAZIO) }, [dataSel, empresaId, aba])
  // OS com o grupo do Tipo de OS já calculado (usado no gráfico e no filtro)
  const rowsPend = useMemo(() => rows.map(r => ({ ...r, _grupoTipo: classificarTipo(r) })), [rows, classificarTipo])
  // casa(r, exceto): a OS passa em todos os filtros ativos, menos o da dimensão "exceto" (a do próprio gráfico)
  const casaPend = useCallback((r, exceto) =>
    (exceto === 'consultor' || !fxPend.consultor || nomeConsultor(r) === fxPend.consultor) &&
    (exceto === 'tipo' || !fxPend.tipo || r._grupoTipo === fxPend.tipo) &&
    (exceto === 'situacao' || !fxPend.situacao || (r.situacao_nome || '(Em branco)') === fxPend.situacao) &&
    (exceto === 'reinc' || !fxPend.reinc || !!reincidentes?.has(chaveOs(r))),
  [fxPend, reincidentes])
  useEffect(() => {
    let vivo = true
    setHistoricoOs(null)
    if (!audsSelecionadas.length || !rows.length) return
    // Para cada auditoria escolhida, as anteriores da MESMA empresa (no agrupamento, uma por empresa)
    const anteriores = []
    audsSelecionadas.forEach(atual => audsEmpresa.forEach(a => {
      if (a.empresa_id === atual.empresa_id && a.id !== atual.id && ordemAud(atual, a) < 0) anteriores.push(a)
    }))
    if (!anteriores.length) { setHistoricoOs(new Map()); return }
    const dataPorAud = new Map(anteriores.map(a => [a.id, a.data_auditoria]))
    const empPorAud = new Map(anteriores.map(a => [a.id, a.empresa_id || a.empresa_nome]))
    const numeros = [...new Set(rows.map(r => r.os_numero).filter(Boolean))]
    apiService.getAuditoriaOsHistorico(anteriores.map(a => a.id), numeros)
      .then(lista => {
        if (!vivo) return
        const m = new Map()
        lista.forEach(h => {
          const k = chaveOs({ _empKey: empPorAud.get(h.auditoria_id), os_numero: h.os_numero })
          if (!m.has(k)) m.set(k, [])
          m.get(k).push({ ...h, data_auditoria: dataPorAud.get(h.auditoria_id) || h.data_auditoria })
        })
        m.forEach(v => v.sort((a, b) => String(b.data_auditoria).localeCompare(String(a.data_auditoria))))
        setHistoricoOs(m)
      })
      .catch(() => { if (vivo) setHistoricoOs(new Map()) })
    return () => { vivo = false }
  }, [audsSelecionadas, rows]) // eslint-disable-line react-hooks/exhaustive-deps

  // OS das auditorias selecionadas, marcadas com empresa e se a auditoria está encerrada
  const marcar = (lista, auds) => {
    const porId = new Map(auds.map(a => [a.id, a]))
    return lista.map(r => {
      const a = porId.get(r.auditoria_id)
      return { ...r, _empresa: a ? nomeEmpresaAud(a) : '—', _empKey: a ? (a.empresa_id || a.empresa_nome) : '', _encerrada: STATUS_ENCERRADOS.includes(a?.status) }
    })
  }
  useEffect(() => {
    let vivo = true
    if (!audsSelecionadas.length) { setRows([]); return }
    setCarregandoOs(true)
    apiService.getAuditoriaOsDeVarias(audsSelecionadas.map(a => a.id))
      .then(lista => { if (vivo) setRows(marcar(lista, audsSelecionadas)) })
      .catch(e => { if (vivo) setErro(e.message || String(e)) })
      .finally(() => { if (vivo) setCarregandoOs(false) })
    return () => { vivo = false }
  }, [audsSelecionadas])


  // ── Números do painel ──
  const total = somar(rows)
  const totSemVeic = somar(rows.filter(semVeiculo))
  const tot30 = somar(rows.filter(mais30))
  // Cor do card: com meta (engrenagem → Metas dos indicadores), verde até a meta e vermelho acima;
  // sem meta, como antes: vermelho se houver alguma O.S., verde se não houver
  const pctDoTotal = (t) => (total.valor ? t.valor / total.valor : 0)
  const corIndicador = (t, metaPct) => metaPct != null
    ? (pctDoTotal(t) * 100 > Number(metaPct) ? 'bg-red-600' : 'bg-emerald-600')
    : (t.qtd ? 'bg-red-600' : 'bg-emerald-600')
  // Meta do mês da auditoria (aud_metas_indicadores); mês sem meta usa a meta geral (aud_configuracoes)
  const metaDe = (campo) => metaMes?.[campo] ?? metasAud?.[campo] ?? null
  const metaPendentes = metaDe('meta_pendentes_pct')
  const metaMais30 = metaDe('meta_mais30_pct')
  const responsaveis = [...new Set(rows.map(r => r.responsavel_nome).filter(Boolean))]
  // Aba O.S. Pendentes: só as OS sem veículo na oficina
  // Abas com painel (O.S. Pendentes e O.S. ≥ 30 Dias): base de OS e textos de cada uma
  const PAINEIS = {
    pendentes: { filtro: semVeiculo, campoMeta: 'meta_pendentes_pct', txt: { grupo: 'Pendências', indicador: 'O.S. Pendentes', pct: 'Pendência' } },
    mais30: { filtro: mais30, campoMeta: 'meta_mais30_pct', txt: { grupo: 'O.S. com 30+ Dias', indicador: 'O.S. > 30 Dias', pct: '> 30 Dias' } },
  }
  const painelAba = PAINEIS[aba]
  const baseAba = painelAba ? rowsPend.filter(painelAba.filtro) : []


  if (carregando) return <div className="flex items-center gap-2 text-[11px] text-slate-500 p-6"><Loader2 className="h-4 w-4 animate-spin" /> Carregando auditorias...</div>
  const abaAtual = ABAS.find(a => a.key === aba)
  const mostrarEmpresa = isGrupo
  // Sem empresa e data escolhidas não mostra nenhum valor (no agrupamento basta escolhê-lo)
  const semSelecao = !empresaId || (!isGrupo && !dataSel)

  // Seletores Empresa / Data — dentro do BI vão para o cabeçalho (slotFiltros), com rótulo branco
  const corRotulo = slotFiltros ? 'text-white' : 'text-slate-500'
  const filtros = (
    <div className="flex items-end gap-3">
      <div className="flex flex-col gap-1 w-[240px]">
        <label className={`text-[10px] font-bold ${corRotulo} uppercase flex items-center gap-1`}><Building2 className="h-3 w-3" /> Empresas</label>
        <SeletorEmpresasAud grupos={gruposEmpresas} selecionadas={empresasSel} onChange={setEmpresasSel} />
      </div>
      <div className="flex flex-col gap-1 w-[190px]">
        <label className={`text-[10px] font-bold ${corRotulo} uppercase flex items-center gap-1`}><Calendar className="h-3 w-3" /> Data da Auditoria</label>
        <select value={dataSel} onChange={e => setDataSel(e.target.value)} disabled={!empresaId || isGrupo}
          className="h-9 text-[11px] px-2 border border-slate-300 rounded-md bg-white disabled:opacity-50 disabled:cursor-not-allowed">
          <option value="">{isGrupo ? 'Última de cada empresa' : '— Selecione uma auditoria —'}</option>
          {empresaId && !isGrupo && audsEmpresa.map(a => <option key={a.id} value={a.id}>{fmtDate(a.data_auditoria)} — {STATUS_ENCERRADOS.includes(a.status) ? 'Finalizada' : 'Em andamento'}</option>)}
        </select>
      </div>
    </div>
  )

  return (
    <div className="space-y-4">
      {/* FILTROS — no cabeçalho do BI quando embutido; senão acima das abas, à direita */}
      {slotFiltros ? createPortal(filtros, slotFiltros) : <div className="flex justify-end">{filtros}</div>}

      {/* ABAS à esquerda · ícones Dashboard | Controle à direita (desenhados pela página do BI) */}
      <div className="flex items-end justify-between gap-3">
        {/* Abas tipo "pasta" (mesmo modelo da aba Auditoria da visão Controle): cantos de cima arredondados,
            inativas cinza-claro com borda, ativa azul preenchida e um pouco mais alta */}
        {barraAbas || <div className="flex items-end gap-1 border-b-2 border-sky-600 flex-wrap">
          {ABAS.map(a => (
            <button key={a.key} type="button" onClick={() => setAba(a.key)}
              className={`inline-flex items-center gap-1.5 px-4 rounded-t-md border border-b-0 text-[11px] font-semibold uppercase transition-colors ${
                aba === a.key
                  ? 'py-2 bg-gradient-to-b from-sky-500 to-sky-600 border-sky-600 text-white shadow-sm'
                  : 'py-1.5 bg-gradient-to-b from-white to-slate-100 border-slate-300 text-slate-500 hover:text-slate-800 hover:to-slate-50'}`}>
              <a.icon className="h-3.5 w-3.5" />{a.label}
            </button>
          ))}
        </div>}
        {onSlotVisao && <div ref={onSlotVisao} />}
      </div>

      {/* Aviso (29/12/2026, pedido do usuário): a tela mostra a auditoria finalizada, mas há outra em andamento mais
          recente na mesma empresa. */}
      {(() => {
        const usadas = new Map(audsSelecionadas.map(a => [a.empresa_id, a]))
        const andamento = audsEmpresa.filter(a => !ehFinalizada(a) && usadas.has(a.empresa_id) && ehFinalizada(usadas.get(a.empresa_id))
          && `${a.data_auditoria}|${a.criado_em || ''}` > `${usadas.get(a.empresa_id).data_auditoria}|${usadas.get(a.empresa_id).criado_em || ''}`)
        if (!andamento.length) return null
        return (
          <div className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
            <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <span>
              Você está vendo a auditoria <b>finalizada</b>. Existe auditoria <b>em andamento</b>, ainda não considerada:{' '}
              {andamento.map(a => `${nomeEmpresaAud(a)} (${fmtDate(a.data_auditoria)})`).join(' · ')}.
            </span>
          </div>
        )
      })()}

      {/* Agrupamento: qual auditoria de cada empresa entrou no cálculo (a última de cada uma) */}
      {isGrupo && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
          <span className="text-[11px] font-bold text-slate-600">Auditorias no cálculo:</span>
          {empresasDoGrupo.map(e => {
            const a = audsSelecionadas.find(x => x.empresa_id === e.id)
            const encerrada = a && STATUS_ENCERRADOS.includes(a.status)
            return (
              <span key={e.id} className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] ${a ? 'bg-white border-slate-200 text-slate-700' : 'bg-slate-100 border-slate-200 text-slate-400'}`}>
                <strong className="font-semibold">{nomeSeletorEmpresa(e)}</strong>
                {a ? (
                  <>
                    <span>{fmtDate(a.data_auditoria)}</span>
                    <span className={`rounded px-1.5 text-[10px] font-bold ${encerrada ? 'bg-green-100 text-green-700' : 'bg-yellow-200 text-yellow-900'}`}>
                      {encerrada ? 'Finalizada' : 'Em andamento'}
                    </span>
                  </>
                ) : <span>sem auditoria</span>}
              </span>
            )
          })}
        </div>
      )}

      {erro &&<p className="text-[11px] text-red-600 font-semibold">{erro}</p>}
      {carregandoOs && <div className="flex items-center gap-2 text-[11px] text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando OS...</div>}

      {semSelecao && (
        <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-[11px] text-slate-500">
          {!empresaId ? 'Selecione a empresa' : 'Selecione a data da auditoria'} para ver os indicadores.
        </div>
      )}

      {!semSelecao && aba === 'indicadores' && (
        <>
          {/* Linha 1: Responsável · Total em aberto · Qtde em aberto */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-md border border-slate-200 bg-slate-100 p-4 text-center">
              <p className="text-base font-bold text-slate-900 truncate" title={responsaveis.join(', ')}>
                {responsaveis.length ? responsaveis.map(primeiroUltimoNome).join(', ') : '(Em branco)'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 flex items-center justify-center gap-1"><User className="h-3 w-3" /> Responsável</p>
            </div>
            <div className="rounded-md border border-slate-200 bg-white p-4 text-center">
              <p className="text-base font-bold text-slate-900">{fmt(total.valor)}</p>
              <p className="text-[11px] text-slate-500 mt-1 flex items-center justify-center gap-1"><Banknote className="h-3 w-3" /> Total O.S. em Aberto <BotaoInfo titulo="Total O.S. em Aberto" info={INFO_AUD.aberto} /></p>
            </div>
            <div className="rounded-md border border-slate-200 bg-white p-4 text-center">
              <p className="text-base font-bold text-slate-900">{total.qtd}</p>
              <p className="text-[11px] text-slate-500 mt-1 flex items-center justify-center gap-1"><Hash className="h-3 w-3" /> Qtde O.S. em Aberto <BotaoInfo titulo="Qtde O.S. em Aberto" info={INFO_AUD.aberto} /></p>
            </div>
          </div>

          {/* Linha 2: indicadores, cada um com sua tabela embaixo. O 1º é o das O.S. Pendentes = sem veículo na
              oficina (os mesmos números da aba O.S. Pendentes e do card do Controle) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <CardIndicador titulo="Total de O.S. em aberto sem que o veículo esteja na oficina" rotulo="Total O.S. pendentes"
                valor={totSemVeic.qtd ? fmt(totSemVeic.valor) : '- -'} qtdTxt={`Qtde O.S. pendentes = ${totSemVeic.qtd || '--'}`}
                cor={corIndicador(totSemVeic, metaPendentes)}
                medidor={pctDoTotal(totSemVeic)} meta={metaPendentes} info={INFO_AUD.semVeiculo} />
              <div className="rounded-md border border-slate-200 bg-white">
                {/* Situação → Tipo de OS (grupo do Tipo Interno) → Tipo de OS → O.S. */}
                <TabelaNiveis cabecalho="Situação" itens={rowsPend.filter(semVeiculo)} info={INFO_AUD.tabPendentes} onInfo={setModalInfoOs} reincidentes={reincidentes} onHistorico={setModalHistoricoOs}
                  niveis={[
                    r => r.situacao_nome || '(Em branco)',
                    r => r._grupoTipo,
                    tipoOs,
                    r => `O.S. ${r.os_numero || '—'} - ${r.proprietario_veiculo || '—'}`,
                  ]} />
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <CardIndicador titulo="Total de veículos na oficina com O.S. aberta há mais de 30 dias" rotulo="Total O.S. > 30 dias"
                valor={tot30.qtd ? fmt(tot30.valor) : '- -'} qtdTxt={`Qtde O.S. > 30 dias = ${tot30.qtd || '--'}`}
                cor={corIndicador(tot30, metaMais30)}
                medidor={pctDoTotal(tot30)} meta={metaMais30} info={INFO_AUD.mais30} />
              <div className="rounded-md border border-slate-200 bg-white">
                {/* Mesma tabela do 1º card: Situação → Tipo de OS (grupo) → Tipo de OS → O.S. */}
                <TabelaNiveis cabecalho="Situação" itens={rowsPend.filter(mais30)} info={INFO_AUD.tabMais30} onInfo={setModalInfoOs} reincidentes={reincidentes} onHistorico={setModalHistoricoOs}
                  niveis={[
                    r => r.situacao_nome || '(Em branco)',
                    r => r._grupoTipo,
                    tipoOs,
                    r => `O.S. ${r.os_numero || '—'} - ${r.proprietario_veiculo || '—'}`,
                  ]} />
              </div>
            </div>
          </div>
        </>
      )}

      {/* O.S. Pendentes: painel de gráficos acima da tabela */}
      {!semSelecao && painelAba && (
        <PainelPendentes key={aba} rows={rowsPend} base={baseAba} reincidentes={reincidentes} fx={fxPend} setFx={setFxPend} casa={casaPend} txt={painelAba.txt} meta={metaDe(painelAba.campoMeta)} info={INFO_PAINEL[aba]} />
      )}

      {!semSelecao && abaAtual?.filtro && (
        <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
          {INFO_PAINEL[aba] && <p className="text-[11px] font-bold text-slate-700 uppercase px-3 pt-3 pb-2 flex items-center gap-1">Relação das O.S.<BotaoInfo titulo="Relação das O.S." info={INFO_PAINEL[aba].tabela} /></p>}
          <TabelaOs reincidentes={reincidentes} onVerHistorico={setModalHistoricoOs} linhas={(painelAba ? baseAba.filter(r => casaPend(r)) : rows.filter(abaAtual.filtro)).slice().sort((a, b) => (Number(b.total) || 0) - (Number(a.total) || 0))}
            mostrarEmpresa={mostrarEmpresa} vazio={abaAtual.vazio} />
        </div>
      )}

      {/* Dados da O.S. (ícone ⓘ nas tabelas em níveis) */}
      {modalInfoOs && (() => {
        const o = modalInfoOs
        const d = diasOficina(o.data_criacao, o.data_auditoria)
        const reinc = historicoOs?.get(chaveOs(o)) || []
        const campo = (rotulo, valor) => (
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase">{rotulo}</p>
            <p className="text-xs text-slate-800 mt-0.5 whitespace-pre-wrap">{valor || <span className="text-slate-300">—</span>}</p>
          </div>
        )
        return (
          <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setModalInfoOs(null)}>
            <div className="bg-white rounded-lg border border-slate-200 w-full max-w-2xl max-h-[85vh] shadow-xl overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Info className="h-4 w-4 text-indigo-600" /> O.S. {o.os_numero || '—'}
                </h3>
                <button onClick={() => setModalInfoOs(null)} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
              </div>
              <div className="p-4 overflow-auto grid grid-cols-2 md:grid-cols-3 gap-4">
                {campo('Proprietário', o.proprietario_veiculo)}
                {campo('Consultor', o.consultor_nome)}
                {campo('Dt. OS', fmtDate(o.data_criacao))}
                {campo('Dias na oficina', d === null ? null : `${d} dias`)}
                {campo('Placa', o.veiculo_placa)}
                {campo('Chassi', o.veiculo_chassi)}
                {campo('Modelo', o.veiculo_modelo)}
                {campo('Tipo de OS', tipoOs(o))}
                {campo('Total', o.total > 0 ? fmt(o.total) : null)}
                {campo('Na Oficina', o.na_oficina === true ? 'Sim' : o.na_oficina === false ? 'Não' : null)}
                {campo('Situação', o.situacao_nome)}
                {campo('Dt. Previsão', o.data_previsao ? fmtDate(o.data_previsao) : null)}
                <div className="col-span-2 md:col-span-3">{campo('Descrição da Situação', o.observacao)}</div>
                <div className="col-span-2 md:col-span-3 flex items-center gap-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">O.S. na Auditoria</span>
                  {!historicoOs ? <span className="text-slate-300 text-xs">…</span> : reinc.length
                    ? <>
                        <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-orange-100 text-orange-700 border border-orange-200">Reincidência</span>
                        <button type="button" onClick={() => { setModalInfoOs(null); setModalHistoricoOs(o) }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-700 hover:underline">
                          <History className="h-3.5 w-3.5" /> ver {reinc.length} auditoria(s) anterior(es)
                        </button>
                      </>
                    : <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-700 border border-sky-200">Nova</span>}
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Histórico da OS reincidente — mesma janela da visão Controle */}
      {modalHistoricoOs && (() => {
        const lista = historicoOs?.get(chaveOs(modalHistoricoOs)) || []
        return (
          <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
            onClick={() => setModalHistoricoOs(null)}>
            <div className="bg-white rounded-lg border border-slate-200 w-full max-w-4xl max-h-[85vh] shadow-xl overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <History className="h-4 w-4 text-orange-600" /> OS {modalHistoricoOs.os_numero} — auditorias anteriores
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {modalHistoricoOs.proprietario_veiculo || '—'}{modalHistoricoOs.veiculo_placa ? ` · ${modalHistoricoOs.veiculo_placa}` : ''} · apareceu em {lista.length} auditoria(s) anterior(es)
                  </p>
                </div>
                <button onClick={() => setModalHistoricoOs(null)} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
              </div>
              <div className="overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                      <th className="p-3">Auditoria</th>
                      <th className="p-3 text-center">Na Oficina</th>
                      <th className="p-3">Situação</th>
                      <th className="p-3">Descrição da Situação</th>
                      <th className="p-3">Dt. Previsão</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {lista.map(h => (
                      <tr key={h.id} className="align-top">
                        <td className="p-3 whitespace-nowrap font-semibold">{fmtDate(h.data_auditoria)}</td>
                        <td className="p-3 text-center">{h.na_oficina === true ? 'Sim' : h.na_oficina === false ? 'Não' : '—'}</td>
                        <td className="p-3">{h.situacao_nome || <span className="text-slate-300">—</span>}</td>
                        <td className="p-3 whitespace-pre-wrap">{h.observacao || <span className="text-slate-300">—</span>}</td>
                        <td className="p-3 whitespace-nowrap">{h.data_previsao ? fmtDate(h.data_previsao) : <span className="text-slate-300">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
