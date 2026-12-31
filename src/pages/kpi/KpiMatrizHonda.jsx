import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Wrench, BarChart2, ChevronDown, Check, Loader2, RefreshCw } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useKpiYear, KPI_YEARS } from '../../context/KpiYearContext'
import { useEmpresasPermitidas } from '../../hooks/useEmpresasPermitidas'
import PeriodSelector, { usePeriodSelector, PeriodLegend, MODES_COM_SEMANAL } from '../../components/kpi/PeriodSelector'
import AvisoCarregando from '../../components/kpi/AvisoCarregando'
import { QuadroTable, PessoaSelector } from './KpiBloco3Servicos'
import { paramMesesSel } from '../../utils/kpiPeriods'
import { fetchHondaBloco3Servicos, fetchHondaPessoas, salvarPesos, salvarMetaManual, getStatusSincronizacaoHonda, iniciarSincronizacaoHonda } from '../../services/kpiService'
import KpiResultadosHonda from './KpiResultadosHonda'
import logoCaioba from '../../assets/logo-grupo.png'

// Matriz de KPIs - Honda (22/12/2026, pedido do usuário): cópia do Bloco 3 - Serviços da Matriz DAF para a Caiobá
// Motos (Campo Grande e Barretos), com as mesmas contas — Possibilidades - Sintonia do Dia (realizado das Motos vem
// da MicroWork), Indicadores de Produtividade e Planejamento de Metas aprovado. Backend: GET /api/kpi/honda/*.
// Quadros sem fonte das Motos (Garantia, Agendamento, Plano de Manutenção…) aparecem em branco.
// Pesos e metas digitadas ficam no bloco 'honda-bloco3-servicos' (separados da DAF).
const BLOCO = 'honda-bloco3-servicos'
const EMPRESAS = [
  { key: 'CAMPO GRANDE', label: 'CAIOBÁ MOTOS - CAMPO GRANDE' },
  { key: 'BARRETOS', label: 'CAIOBÁ MOTOS - BARRETOS' },
]
// Seletor "Indicadores de" (22/12/2026, no lugar das sub-abas Gerentes / Individual): um agrupamento por vez; o backend
// calcula só ele. Consultor e Mecânico mostram também o seletor de funcionário.
// Abas da Matriz Honda (30/12/2026): Resultados (mesmo modelo da DAF) e Bloco 3 - Serviços; lembrada na sessão.
const ABAS = [
  { key: 'resultados', label: 'Resultados', icon: BarChart2 },
  { key: 'bloco3', label: 'Bloco 3 - Serviços', icon: Wrench },
]
const CHAVE_ABA = 'kpi-matriz-honda-aba'

// Link do ícone do Individual na aba Resultados (30/12/2026): ?aba=bloco3&grupo=…&consultor=…|&mecanico=…&empresas=…
// &ano=2026&periodo=q1…q4|fy[&hoje=1] abre o Bloco 3 em outra aba do navegador, já no quadro, pessoa, loja e período.
function filtrosDoLink() {
  try {
    const p = new URLSearchParams(window.location.search)
    const periodo = p.get('periodo')
    return {
      aba: p.get('aba'), grupo: p.get('grupo'), consultor: p.get('consultor'), mecanico: p.get('mecanico'),
      empresas: (p.get('empresas') || '').split(',').map(s => s.trim()).filter(Boolean),
      ano: Number(p.get('ano')) || null, periodo, hoje: p.get('hoje') === '1',
      visao: /^q[1-4]$/.test(periodo || '') ? 'trimestral' : periodo === 'fy' ? 'anual' : null,
    }
  } catch { return {} }
}

const GRUPOS = [
  // Nome exibido = cargo do cadastro (30/12/2026, pedido do usuário); o quadro interno continua GERENTE PÓS-VENDAS.
  { key: 'gerente', label: 'Gerente de Serviços', quadro: 'GERENTE PÓS-VENDAS' },
  // Supervisor Pós-Vendas (23/12/2026): mesmos indicadores do Gerente.
  { key: 'supervisor', label: 'Supervisor Pós-Vendas', quadro: 'SUPERVISOR PÓS-VENDAS' },
  { key: 'consultor', label: 'Consultor de Serviços', quadro: 'CONSULTOR DE SERVIÇOS', pessoa: 'consultores' },
  { key: 'mecanico', label: 'Mecânico', quadro: 'MECÂNICO', pessoa: 'mecanicos' },
]

// Seletor de empresas (27/12/2026): mesmo modelo do seletor da Matriz DAF — sem a opção "Todas" (nenhuma marcada =
// todas), "Limpar (todas)" embaixo; só as empresas liberadas no
// grupo de acesso do usuário.
function SeletorEmpresasHonda({ marcadas: marcadasProp, onMudar }) {
  const { permiteNome } = useEmpresasPermitidas()
  const liberadas = EMPRESAS.filter(e => permiteNome(e.label))
  const [aberto, setAberto] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!aberto) return
    const fora = (e) => { if (ref.current && !ref.current.contains(e.target)) setAberto(false) }
    document.addEventListener('mousedown', fora)
    return () => document.removeEventListener('mousedown', fora)
  }, [aberto])
  const marcadas = marcadasProp.filter(k => liberadas.some(e => e.key === k))
  const todas = marcadas.length === 0 || marcadas.length === liberadas.length
  const rotuloDe = (k) => EMPRESAS.find(e => e.key === k)?.label || k
  const texto = todas ? 'Todas' : marcadas.length === 1 ? rotuloDe(marcadas[0]) : `${marcadas.length} empresas`
  // Clique simples = só essa empresa (fecha a lista); Ctrl/⌘ + clique = marca/desmarca mais de uma.
  const clicar = (k, ev) => {
    if (!(ev.ctrlKey || ev.metaKey)) { onMudar(liberadas.length === 1 ? [] : [k]); setAberto(false); return }
    const base = todas ? [] : marcadas
    const nova = base.includes(k) ? base.filter(x => x !== k) : [...base, k]
    onMudar(nova.length === liberadas.length ? [] : EMPRESAS.map(e => e.key).filter(x => nova.includes(x)))
  }
  if (liberadas.length <= 1) return null // só uma empresa liberada: nada a escolher
  return (
    <div ref={ref} className="relative flex flex-col items-start gap-0.5">
      <span className="text-[10px] font-bold text-white uppercase">Empresa</span>
      <button type="button" onClick={() => setAberto(a => !a)} aria-haspopup="listbox" aria-expanded={aberto}
        title={todas ? 'Todas as empresas Honda' : marcadas.map(rotuloDe).join(', ')}
        className="flex items-center gap-1 bg-white text-slate-700 text-xs font-medium rounded-md px-2 py-1 border border-slate-300 hover:bg-slate-50 focus:outline-none focus:border-blue-400 justify-between">
        <span className="grid text-left">
          <span className="col-start-1 row-start-1 whitespace-nowrap">{texto}</span>
          {liberadas.map(e => <span key={e.key} aria-hidden="true" className="col-start-1 row-start-1 invisible whitespace-nowrap">{e.label}</span>)}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
      </button>
      {aberto && (
        <div role="listbox" aria-multiselectable="true"
          className="absolute right-0 top-full z-30 mt-1 w-64 rounded-md border border-slate-200 bg-white py-1 shadow-lg">
          {liberadas.map(e => {
            const marcado = !todas && marcadas.includes(e.key)
            return (
              <button key={e.key} type="button" role="option" aria-selected={marcado} onClick={(ev) => clicar(e.key, ev)}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-slate-50 text-slate-700">
                <span className={`flex h-3.5 w-3.5 items-center justify-center rounded border ${marcado ? 'bg-blue-600 border-blue-600' : 'border-slate-300'}`}>
                  {marcado && <Check className="h-2.5 w-2.5 text-white" />}
                </span>
                {e.label}
              </button>
            )
          })}
          <div className="mt-1 border-t border-slate-100 px-3 pt-1.5 pb-0.5 flex justify-end">
            <button type="button" onClick={() => onMudar([])} disabled={todas}
              className="text-[11px] font-semibold text-blue-700 hover:underline disabled:text-slate-300 disabled:no-underline">
              Limpar (todas)
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// Botão Atualizar da Honda (22/12/2026): atualiza SÓ a Caiobá Motos (MicroWork da Sintonia do Dia + Produtividade
// das Motos); o da Matriz DAF atualiza só a Trucks. Roda sozinho no 1º acesso do dia (como a DAF). Enquanto roda, o
// botão gira para todos; ao terminar, a tela recarrega os valores.
function useAtualizarHonda(aoTerminar) {
  const [st, setSt] = useState(null)
  const executando = !!st?.executandoAgora
  const timer = useRef(null)
  const acompanhar = () => {
    clearInterval(timer.current)
    timer.current = setInterval(async () => {
      const s = await getStatusSincronizacaoHonda()
      setSt(s)
      if (s && !s.executandoAgora) { clearInterval(timer.current); aoTerminar?.(s) }
    }, 5000)
  }
  const iniciar = async (email) => {
    setSt(s => ({ ...(s || {}), executandoAgora: true, porQuem: email }))
    try { await iniciarSincronizacaoHonda(email) } catch (e) { setSt(s => ({ ...(s || {}), executandoAgora: false, erro: e.message })); return }
    acompanhar()
  }
  useEffect(() => () => clearInterval(timer.current), [])
  return { st, setSt, executando, iniciar, acompanhar }
}

export default function KpiMatrizHonda() {
  const { hasActionOrDefault, user } = useAuth()
  const canEdit = hasActionOrDefault('kpi/matriz-honda', 'editar')
  // Entrar sempre na visão Mensal do mês atual (mesma regra da Matriz DAF), com a seleção própria da Honda.
  const [link] = useState(() => {
    for (const campo of ['viewMode', 'visibleT', 'visibleM', 'weekMonth', 'visibleS']) {
      try { localStorage.removeItem(`period_kpi-matriz-honda_${campo}`) } catch { /* sem localStorage */ }
    }
    const l = filtrosDoLink()
    try {
      if (l.visao === 'trimestral') localStorage.setItem('period_kpi-matriz-honda_visibleT', JSON.stringify({ q1: false, q2: false, q3: false, q4: false, [l.periodo]: true }))
      if (l.grupo && GRUPOS.some(g => g.key === l.grupo)) sessionStorage.setItem('kpi-matriz-honda-grupo', l.grupo)
      if (l.aba && ABAS.some(a => a.key === l.aba)) sessionStorage.setItem(CHAVE_ABA, l.aba)
    } catch { /* sem storage */ }
    return l
  })
  const periodState = usePeriodSelector('kpi-matriz-honda', link.visao || 'mensal')
  const { activePeriods } = periodState
  const { year, setYear, incluirHoje, setIncluirHoje } = useKpiYear()
  // Sempre que entra: mês e ano atuais (23/12/2026). As buscas só começam depois disso.
  const [iniciado, setIniciado] = useState(false)
  useLayoutEffect(() => {
    const anoAtual = link.ano || new Date().getFullYear()
    if (year !== anoAtual) setYear(anoAtual)
    if (link.hoje && !incluirHoje) setIncluirHoje(true)
    setIniciado(true)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [empresas, setEmpresas] = useState(() => link.empresas?.filter(k => EMPRESAS.some(e => e.key === k)) || []) // [] = as duas
  const [aba, setAbaEstado] = useState(() => {
    try { const v = sessionStorage.getItem(CHAVE_ABA); if (ABAS.some(a => a.key === v)) return v } catch { /* sem sessionStorage */ }
    return 'resultados'
  })
  const setAba = (v) => { setAbaEstado(v); try { sessionStorage.setItem(CHAVE_ABA, v) } catch { /* sem sessionStorage */ } }
  const noBloco3 = aba === 'bloco3'
  const paramEmpresas = empresas.length ? empresas.join(',') : ''
  // Agrupamento escolhido lembrado enquanto a aba do navegador estiver aberta (regra das Matrizes, 22/12/2026).
  const CHAVE_GRUPO = 'kpi-matriz-honda-grupo'
  const [grupoKey, setGrupoKeyEstado] = useState(() => {
    try { const v = sessionStorage.getItem(CHAVE_GRUPO); if (GRUPOS.some(g => g.key === v)) return v } catch { /* sem sessionStorage */ }
    return 'gerente'
  })
  const setGrupoKey = (v) => { setGrupoKeyEstado(v); try { sessionStorage.setItem(CHAVE_GRUPO, v) } catch { /* sem sessionStorage */ } }
  const grupo = GRUPOS.find(g => g.key === grupoKey)

  // Atualizar (só Honda) — ao terminar, relê os quadros e as pessoas (recarga muda).
  const [recarga, setRecarga] = useState(0)
  // Pessoas das empresas marcadas (seletores do Consultor e do Mecânico).
  const [pessoas, setPessoas] = useState({ consultores: [], mecanicos: [] })
  const [consultor, setConsultor] = useState(() => link.consultor || null)
  const [mecanico, setMecanico] = useState(() => link.mecanico || null)
  useEffect(() => {
    if (!iniciado || !noBloco3) return undefined
    let vivo = true
    fetchHondaPessoas(year, paramEmpresas).then(p => {
      if (!vivo) return
      setPessoas(p)
      setConsultor(c => (c && !p.consultores.includes(c) ? null : c))
      setMecanico(m => (m && !p.mecanicos.includes(m) ? null : m))
    })
    return () => { vivo = false }
  }, [year, paramEmpresas, recarga, iniciado, noBloco3])

  // Atualizar (só Honda): ver recarga declarada acima.
  const sync = useAtualizarHonda(() => setRecarga(r => r + 1))
  useEffect(() => {
    const dia = (d) => d.toLocaleDateString('en-CA', { timeZone: 'America/Campo_Grande' })
    getStatusSincronizacaoHonda().then(s => {
      if (!s) return // backend fora do ar
      sync.setSt(s)
      if (s.executandoAgora) { sync.acompanhar(); return }
      const ultima = s.ultimaExecucao?.iniciado_em
      if (!ultima || dia(new Date(ultima)) !== dia(new Date())) sync.iniciar(user?.email) // 1º acesso do dia
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const ultima = sync.st?.ultimaExecucao
  const fmtHora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '')

  // Quadros (um pedido por filtro; resposta antiga não sobrescreve a nova).
  const [quadros, setQuadros] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const pedido = useRef(0)
  const mesesSel = paramMesesSel() // "Total selecionado" (conta exata no backend)
  useEffect(() => {
    if (!iniciado || !noBloco3) return
    const n = ++pedido.current
    setCarregando(true); setErro(null)
    // Só a pessoa do agrupamento escolhido vai no pedido (o mesmo filtro aproveita o que já está guardado).
    fetchHondaBloco3Servicos({ year, empresas: paramEmpresas, grupo: grupoKey, incluirHoje, meses: mesesSel,
      consultor: grupoKey === 'consultor' ? consultor : null, mecanico: grupoKey === 'mecanico' ? mecanico : null })
      .then(d => { if (n === pedido.current) setQuadros(Array.isArray(d) ? d : []) })
      .catch(e => { if (n === pedido.current) setErro(e.message || String(e)) })
      .finally(() => { if (n === pedido.current) setCarregando(false) })
  }, [year, paramEmpresas, grupoKey, consultor, mecanico, incluirHoje, recarga, iniciado, mesesSel, noBloco3])

  // Peso e meta digitados: aplica na hora por cima do que veio do backend.
  const [pesosOv, setPesosOv] = useState({})
  const [metasOv, setMetasOv] = useState({})
  // Engrenagem dos pesos mês a mês (26/12/2026): grava o ano escolhido; se for o da tela, aplica na hora.
  const onSalvarPesos = async (tituloGerente, ano, linhas) => {
    await salvarPesos({ bloco: BLOCO, ano, linhas })
    if (ano !== year) return
    setPesosOv(p => {
      const nx = { ...p }
      for (const l of linhas) {
        const key = `${tituloGerente}|${l.kpiId}`
        const base = { ...(nx[key] ?? quadros.find(q => q.tituloGerente === tituloGerente)?.kpis.find(k => k.id === l.kpiId)?.pesos ?? {}) }
        const m = `m${String(l.mes).padStart(2, '0')}`
        if (l.peso === null) delete base[m]; else base[m] = l.peso
        nx[key] = base
      }
      return nx
    })
  }
  const onSalvarMetaManual = async (tituloGerente, kpiId, periodKey, valor) => {
    await salvarMetaManual({ bloco: BLOCO, tituloGerente, kpiId, ano: year, mes: Number(periodKey.slice(1)), valor })
    setMetasOv(p => ({ ...p, [`${tituloGerente}|${kpiId}|${periodKey}`]: valor }))
  }
  const onSalvarMetasVarios = async (tituloGerente, kpiId, meses, valor) => {
    await Promise.all(meses.map(pk => salvarMetaManual({ bloco: BLOCO, tituloGerente, kpiId, ano: year, mes: Number(pk.slice(1)), valor })))
    setMetasOv(p => { const nx = { ...p }; for (const pk of meses) nx[`${tituloGerente}|${kpiId}|${pk}`] = valor; return nx })
  }
  const comOverlay = useMemo(() => quadros.map(q => ({
    ...q,
    kpis: q.kpis.map(k => {
      let x = `${q.tituloGerente}|${k.id}` in pesosOv ? { ...k, pesos: pesosOv[`${q.tituloGerente}|${k.id}`] } : k
      const prefixo = `${q.tituloGerente}|${k.id}|`
      for (const [chave, valor] of Object.entries(metasOv)) {
        if (!chave.startsWith(prefixo)) continue
        const pk = chave.slice(prefixo.length)
        x = { ...x, [pk]: { ...(x[pk] ?? { meta: null, realizado: null }), meta: valor } }
      }
      return x
    }),
  })), [quadros, pesosOv, metasOv])

  // Ícone do Individual na aba Resultados: abre o Bloco 3 em outra aba do navegador, no quadro, pessoa, loja e período.
  const abrirIndividual = ({ grupo: g, nome, casa, periodo }) => {
    const qs = new URLSearchParams({ aba: 'bloco3', grupo: g, ano: String(year), periodo,
      ...(g === 'consultor' ? { consultor: nome } : g === 'mecanico' ? { mecanico: nome } : {}),
      ...(casa ? { empresas: casa } : {}), ...(incluirHoje ? { hoje: '1' } : {}) })
    window.open(`/kpi/matriz-honda?${qs.toString()}`, '_blank', 'noopener')
  }

  const rotuloEmpresas = empresas.length ? EMPRESAS.filter(e => empresas.includes(e.key)).map(e => e.label).join(' + ') : 'Todas as empresas'

  return (
    <div className="flex flex-col h-full">
      <div className="px-6 pt-6">
        <div className="relative rounded-lg shadow-sm"
          style={{ background: 'linear-gradient(90deg, #fdf8ec 0%, #f8d78c 28%, #f0a30a 50%, #a08a35 68%, #4f6a6a 84%, #1a4d8f 100%)' }}>
          <div className="relative flex flex-wrap items-stretch justify-between gap-4 px-5 py-3">
            <div className="flex items-center gap-4 self-start">
              <img src={logoCaioba} alt="Caiobá" className="h-11 w-auto shrink-0" />
              <div className="w-0.5 self-stretch bg-[#1a4d8f]" />
              <div style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}>
                <h1 className="text-[22px] font-bold text-slate-900 uppercase leading-tight">Matriz de KPIs - Honda</h1>
                <p className="text-[15px] italic text-slate-900 uppercase leading-tight mt-0.5">Indicadores de desempenho</p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-2">
              <div className="flex flex-wrap items-center justify-end gap-3">
                {sync.executando ? (
                  <span className="flex items-center gap-1.5 rounded-full font-medium border px-2 py-0.5 text-[10px] bg-amber-50 text-amber-700 border-amber-200"
                    title={sync.st?.porQuem ? `Atualização iniciada por ${sync.st.porQuem}` : 'Atualização em andamento'}>
                    <Loader2 className="h-2.5 w-2.5 animate-spin" /> Sincronizando a Honda… (pode levar alguns minutos)
                  </span>
                ) : carregando && noBloco3 ? (
                  <span className="flex items-center gap-1.5 rounded-full font-semibold border px-2 py-0.5 text-[10px] bg-amber-50 text-amber-700 border-amber-200">
                    <Loader2 className="h-2.5 w-2.5 animate-spin" /> Carregando os valores…
                  </span>
                ) : ultima?.finalizado_em ? (
                  <span className={`rounded-full font-medium border px-2 py-0.5 text-[10px] ${ultima.status === 'SUCESSO' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}
                    title={ultima.status === 'SUCESSO' ? 'MicroWork e Produtividade das Motos atualizadas' : 'Parte da atualização falhou — os valores podem estar desatualizados'}>
                    {ultima.status === 'SUCESSO' ? 'Dados sincronizados' : 'Atualização parcial'} — {fmtHora(ultima.finalizado_em)}
                  </span>
                ) : null}
                <button type="button" onClick={() => sync.iniciar(user?.email)} disabled={sync.executando}
                  title={sync.executando ? 'Atualização da Honda em andamento — aguarde terminar' : 'Atualizar dados da Honda (Caiobá Motos: MicroWork e Produtividade). Não atualiza a Trucks.'}
                  aria-label="Atualizar dados da Honda"
                  className="flex items-center justify-center h-8 w-8 rounded-md border border-slate-300 bg-white text-slate-600 shadow-sm hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed transition-colors">
                  <RefreshCw className={`h-4 w-4 ${sync.executando ? 'animate-spin' : ''}`} />
                </button>
              </div>
              <div className="flex flex-wrap items-end justify-end gap-3">
                <SeletorEmpresasHonda marcadas={empresas} onMudar={setEmpresas} />
                {noBloco3 ? (
                <PeriodSelector state={periodState} inlineTrimestral hideLegend escuro
                  modes={[...MODES_COM_SEMANAL, 'anual']}
                  // "Considerar o dia atual" dentro do calendário (29/12/2026, pedido do usuário).
                  calendario={{ ano: year, anos: KPI_YEARS, onAno: setYear, diaAtual: { marcado: incluirHoje, onAlternar: setIncluirHoje } }} />
                ) : (
                  // Resultados (30/12/2026): só o Ano, como a aba Resultados da DAF.
                  <span className="flex flex-col items-start gap-0.5">
                    <span className="text-[10px] font-bold text-white uppercase">Ano</span>
                    <select value={year} onChange={e => setYear(Number(e.target.value))}
                      className="bg-white text-slate-700 text-xs font-medium rounded-md px-2 py-1 border border-slate-300 focus:outline-none focus:border-blue-400 cursor-pointer">
                      {KPI_YEARS.map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="px-6 pt-4">
        <div className="flex items-center gap-1 flex-wrap border-b border-slate-200">
          {ABAS.map(({ key, label, icon: Icon }) => (
            <button key={key} type="button" onClick={() => setAba(key)}
              className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 -mb-px transition-colors ${
                aba === key ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}>
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>
      </div>

      {!noBloco3 && iniciado && (
        <div className="flex-1 overflow-y-auto">
          <KpiResultadosHonda casas={empresas} onAbrirIndividual={abrirIndividual} />
        </div>
      )}
      {noBloco3 && (
      <div className="flex-1 overflow-y-auto">
        <div className="px-6 pb-6 pt-3 space-y-5">
          <h1 className="text-xl font-bold text-slate-800">Indicadores de Serviços</h1>
          {/* Seletor do agrupamento de indicadores + funcionário (Consultor / Mecânico), legenda à direita */}
          <div className="flex flex-wrap items-center gap-3 border-b-2 border-blue-600 pb-2">
            <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
              Indicadores de
              <select value={grupoKey} onChange={e => setGrupoKey(e.target.value)}
                className="h-8 rounded-md border border-blue-300 bg-white px-2 text-xs font-semibold text-blue-800 focus:outline-none focus:border-blue-500">
                {GRUPOS.map(g => <option key={g.key} value={g.key}>{g.label}</option>)}
              </select>
            </label>
            {grupo.pessoa && (
              <PessoaSelector
                lista={pessoas[grupo.pessoa]}
                selecionado={grupo.key === 'consultor' ? consultor : mecanico}
                onSelecionar={grupo.key === 'consultor' ? setConsultor : setMecanico}
                onLimpar={() => (grupo.key === 'consultor' ? setConsultor(null) : setMecanico(null))}
                placeholderTodos={grupo.key === 'consultor' ? 'Todos os consultores' : 'Todos os mecânicos'}
                alertaVazio={false}
                placeholderBusca={grupo.key === 'consultor' ? 'Buscar consultor...' : 'Buscar mecânico...'}
                vazioMsg={grupo.key === 'consultor' ? 'Nenhum consultor encontrado.' : 'Nenhum mecânico encontrado.'}
              />
            )}
            <span className="ml-auto"><PeriodLegend /></span>
          </div>

          {erro && <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">Não foi possível carregar os valores: {erro}</div>}
          {carregando && <AvisoCarregando />}
          <div className="space-y-6">
            {comOverlay.filter(q => q.tituloGerente === grupo.quadro)
              .map(quadro => {
                const pessoaEscolhida = grupo.key === 'consultor' ? consultor : grupo.key === 'mecanico' ? mecanico : null
                // Consultor e Mecânico sem pessoa escolhida (22/12/2026): mostram o total do setor (todos das empresas
                // marcadas); escolhendo, só o do funcionário.
                const semPessoa = false
                return (
                  <QuadroTable
                    key={quadro.tituloGerente}
                    quadro={quadro}
                    activePeriods={activePeriods}
                    mesTotalKey={periodState.mesTotalKey}
                    year={year}
                    onSalvarPesos={onSalvarPesos}
                    blocoPesos={BLOCO}
                    onSalvarMetaManual={onSalvarMetaManual}
                    onSalvarMetasVarios={onSalvarMetasVarios}
                    somenteLeitura={!canEdit}
                    ocultarValores={semPessoa || carregando}
                    msgOcultar={carregando ? 'Carregando…' : 'Selecione um funcionário no seletor acima para ver os valores'}
                    icon={Wrench}
                    orNaMeta
                    matriz="honda"
                    casasResponsavel={empresas}
                    // Links: a loja escolhida (uma só) ou todas as Motos ('HONDA'), em todos os quadros (22/12/2026).
                    empresaLink={empresas.length === 1 ? EMPRESAS.find(e => e.key === empresas[0])?.label : 'HONDA'}
                    // No lugar do seletor (que agora fica acima do quadro): de quem/onde são os valores.
                    pessoaSelector={(
                      <span className="text-[11px] font-medium text-slate-500">
                        {pessoaEscolhida ? `${pessoaEscolhida} · ${rotuloEmpresas}` : grupo.key === 'consultor' ? `Todos os consultores · ${rotuloEmpresas}` : grupo.key === 'mecanico' ? `Todos os mecânicos · ${rotuloEmpresas}` : rotuloEmpresas}
                      </span>
                    )}
                  />
                )
              })}
          </div>
        </div>
      </div>
      )}
    </div>
  )
}
