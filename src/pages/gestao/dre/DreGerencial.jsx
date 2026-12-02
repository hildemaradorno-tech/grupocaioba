import React, { useEffect, useMemo, useRef, useState } from 'react'
import { BarChart3, Landmark, CircleDollarSign, Presentation, Building, Building2, CalendarDays, ChevronLeft, ChevronRight, Loader2, RefreshCw, Search, AlertTriangle } from 'lucide-react'
import logoCaioba from '../../../assets/logo-grupo.png'
import { apiService } from '../../../services/api'
import { useAuth } from '../../../context/AuthContext'
import SeletorEmpresasCascata from '../SeletorEmpresasCascata'
import { prepararCadastros, montarFatos, montarMatriz, listarMeses, mesAnterior, seriesResumo } from './motorDre'
import MatrizDre from './MatrizDre'
import ResumoResultado from './ResumoResultado'
import DetalheContaModal from './DetalheContaModal'

// Contabilidade › Gestão › DRE Gerencial — recriação do Power BI "DRE - Demonstrativo do Resultado do Exercício -
// Gerencial". Cada página do PBI é uma aba: Resumo Resultado, DRE Gerencial, DRE Centro Resultado, Orçado e Orçado
// Centro Resultado (+ Detalhe da conta ao clicar numa conta analítica).
// Realizado = Livro Razão do SharePoint (ctb_realizado, lido pelo backend). Orçado = orçamento do próprio sistema.
const MENU = 'gestao/dre-gerencial'
// Memória dos dados já carregados (empresas|período) enquanto a aba do navegador estiver aberta.
const CACHE = new Map()
const ABAS = [
  { id: 'resumo', rotulo: 'RESUMO RESULTADO', titulo: 'RESUMO DO RESULTADO LÍQUIDO', icon: BarChart3 },
  { id: 'dre', rotulo: 'DRE GERENCIAL', titulo: 'DRE GERENCIAL', icon: Landmark },
  { id: 'dre-centro', rotulo: 'DRE CENTRO RESULTADO', titulo: 'DRE GERENCIAL - POR CENTRO DE RESULTADO', icon: CircleDollarSign },
  { id: 'orcado', rotulo: 'ORÇADO', titulo: 'ORÇAMENTO', icon: Presentation },
  { id: 'orcado-centro', rotulo: 'ORÇADO CENTRO RESULTADO', titulo: 'ORÇAMENTO - POR CENTRO DE RESULTADO', icon: Building },
]
const nomeEmpresa = (e) => e ? (e.empresa_fantasia || e.nome_empresa) : ''
const fmtDataHora = (iso) => iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'
const MES_INPUT = 'text-[11px] px-1.5 py-1 rounded-md bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/40'
// Seletor e rótulo abaixo das abas — mesmo cinza do BI Possibilidades
const SELETOR = 'h-8 pl-3 pr-8 rounded-md border border-slate-600 bg-slate-600 text-[11px] font-semibold uppercase text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-slate-300/50 min-w-[200px] cursor-pointer'
const ROTULO = 'text-[10px] font-bold uppercase tracking-wide text-slate-600'
const somarMes = (mes, n) => { let [a, m] = mes.split('-').map(Number); m += n; while (m < 1) { m += 12; a-- } while (m > 12) { m -= 12; a++ } return `${a}-${String(m).padStart(2, '0')}` }

export default function DreGerencial() {
  const { hasActionOrDefault } = useAuth()
  const canEdit = hasActionOrDefault(MENU, 'editar')
  const anoAtual = new Date().getFullYear()

  const [aba, setAba] = useState('resumo')
  const [empresas, setEmpresas] = useState([])
  const [empresaIds, setEmpresaIds] = useState([]) // vazio = todas
  const [de, setDe] = useState(`${anoAtual}-01`)
  const [ate, setAte] = useState(`${anoAtual}-12`)
  const [centro, setCentro] = useState('') // cr_visual_id | '__sem' | ''
  const [analise, setAnalise] = useState('AV')
  const [indicador, setIndicador] = useState('RESULTADO')
  const [buscaConta, setBuscaConta] = useState('')

  const [base, setBase] = useState(null) // { linhasDre, centros, crVisuais }
  const [dados, setDados] = useState(null) // { contas, realizado, orcado }
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [ultimaLeitura, setUltimaLeitura] = useState(null)
  const [leitura, setLeitura] = useState(null) // estado da leitura do Razão
  const [detalhe, setDetalhe] = useState(null)
  const poll = useRef(null)

  useEffect(() => {
    (async () => {
      try {
        const [e, d, c, v, u] = await Promise.all([apiService.getEmpresas(), apiService.getCtbDreLinhas(), apiService.getCtbCentrosResultado(), apiService.getCtbCrVisuais(), apiService.getCtbRealizadoUltimaLeitura()])
        setEmpresas(e.filter(x => x.ativo !== false))
        setBase({ linhasDre: d, centros: c, crVisuais: v })
        setUltimaLeitura(u)
      } catch (err) { setErro(err.message || String(err)) }
    })()
    return () => clearInterval(poll.current)
  }, [])

  const idsEfetivos = useMemo(() => empresaIds.length ? empresaIds : empresas.filter(e => !e.empresa_visual).map(e => e.id), [empresaIds, empresas])

  // Uma chamada só ao banco (ctb_dre_dados) + memória por empresas/período: voltar a um filtro já aberto não busca de novo.
  const carregar = async (forcar = false) => {
    if (!base || !idsEfetivos.length || de > ate) return
    const deAH = mesAnterior(de) // um mês antes para o AH do primeiro mês
    const chave = `${[...idsEfetivos].sort().join(',')}|${deAH}|${ate}`
    if (!forcar && CACHE.has(chave)) { setDados(CACHE.get(chave)); setCarregando(false); return }
    setCarregando(true)
    setErro(null)
    try {
      const d = await apiService.getCtbDreDados(idsEfetivos, deAH + '-01', ate + '-01')
      CACHE.set(chave, d)
      if (CACHE.size > 8) CACHE.delete(CACHE.keys().next().value)
      setDados(d)
    } catch (err) {
      setErro(err.message || String(err))
    } finally {
      setCarregando(false)
    }
  }
  useEffect(() => { carregar() }, [base, idsEfetivos.join(','), de, ate]) // eslint-disable-line react-hooks/exhaustive-deps

  const visualPorId = useMemo(() => Object.fromEntries((base?.crVisuais || []).map(v => [v.id, v])), [base])
  const rotuloCentro = (id) => visualPorId[id]?.descricao || '(Sem centro de resultado)'
  const cad = useMemo(() => dados && base ? prepararCadastros({ contas: dados.contas, centros: base.centros, linhasDre: base.linhasDre }) : null, [dados, base])
  const { fatos, semVinculo } = useMemo(() => cad ? montarFatos({ realizado: dados.realizado, orcado: dados.orcado, cad }) : { fatos: [], semVinculo: 0 }, [cad, dados])
  const meses = useMemo(() => listarMeses(de, ate), [de, ate])

  // Filtros de centro e de conta analítica aplicados aos fatos.
  const fatosFiltrados = useMemo(() => {
    const t = buscaConta.trim().toLowerCase()
    return fatos.filter(f =>
      (!centro || (centro === '__sem' ? !f.centro : f.centro === centro)) &&
      (!t || `${f.conta?.codigo} ${f.conta?.descricao}`.toLowerCase().includes(t)))
  }, [fatos, centro, buscaConta])

  const centrosNoPeriodo = useMemo(() => {
    const ids = new Set(fatos.map(f => f.centro))
    return [...ids].filter(Boolean).map(id => visualPorId[id]).filter(Boolean).sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'))
  }, [fatos, visualPorId])

  const config = {
    dre: { medidas: ['R'], porCentro: false },
    'dre-centro': { medidas: ['R'], porCentro: true },
    orcado: { medidas: ['O', 'R'], porCentro: false },
    'orcado-centro': { medidas: ['O', 'R'], porCentro: true },
  }[aba]
  const matriz = useMemo(() => {
    if (!cad || !config) return null
    return montarMatriz({ fatos: fatosFiltrados, cad, meses, medidas: config.medidas, porCentro: config.porCentro, rotuloCentro, mesesExtra: [mesAnterior(de)] })
  }, [cad, fatosFiltrados, meses, aba]) // eslint-disable-line react-hooks/exhaustive-deps
  const series = useMemo(() => aba === 'resumo' ? seriesResumo({ fatos: fatos.filter(f => !centro || (centro === '__sem' ? !f.centro : f.centro === centro)), meses, indicador, centro: null }) : null, [aba, fatos, meses, indicador, centro])

  // Leitura do Livro Razão (botão): acompanha o andamento até terminar e recarrega.
  const lerRazao = async () => {
    try {
      setLeitura(await apiService.sincronizarCtbRealizado())
      clearInterval(poll.current)
      poll.current = setInterval(async () => {
        const st = await apiService.statusCtbRealizado().catch(() => null)
        if (!st) return
        setLeitura(st)
        if (!st.rodando) {
          clearInterval(poll.current)
          setUltimaLeitura(await apiService.getCtbRealizadoUltimaLeitura())
          CACHE.clear()
          carregar(true)
        }
      }, 3000)
    } catch (err) { setErro(err.message || String(err)) }
  }

  const abaAtual = ABAS.find(a => a.id === aba)
  const empresaPorId = useMemo(() => Object.fromEntries(empresas.map(e => [e.id, e])), [empresas])
  const centroDoLancamento = (l) => l.centro ? (cad?.centroPorSigla.get(l.empresa_id + '|' + l.centro) || null) : null

  // Setas do período: anda o intervalo inteiro (de/até) um mês para trás ou para frente.
  const passarMes = (n) => { setDe(d => somarMes(d, n)); setAte(a => somarMes(a, n)) }

  return (
    <div className="min-h-full bg-white p-6 space-y-5">
      {/* CABEÇALHO — cores e logo do painel Power BI da Caiobá (mesmo modelo do BI Possibilidades) */}
      <div className="relative rounded-lg shadow-sm"
        style={{ background: 'linear-gradient(90deg, #fdf8ec 0%, #f8d78c 28%, #f0a30a 50%, #a08a35 68%, #4f6a6a 84%, #1a4d8f 100%)' }}>
        <div className="relative flex flex-wrap items-stretch justify-between gap-4 px-5 py-3">
          <div className="flex items-center gap-4">
            <img src={logoCaioba} alt="Caiobá" className="h-11 w-auto shrink-0" />
            <div className="w-0.5 self-stretch bg-[#1a4d8f]" />
            <div style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}>
              <h1 className="text-[22px] font-bold text-slate-900 uppercase leading-tight">{abaAtual.titulo}</h1>
              <p className="text-[15px] italic text-slate-900 uppercase leading-tight mt-0.5">Demonstrativo do Resultado do Exercício</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            {/* Atualizado em (última leitura do Livro Razão) + Atualizar realizado */}
            <div className="flex items-center gap-2">
              <p className="text-[10px] text-white leading-tight text-right">
                Atualizado em:<br /><strong>{leitura?.rodando ? `lendo Razão ${leitura.feitos}/${leitura.total || '…'}` : fmtDataHora(ultimaLeitura)}</strong>
              </p>
              {canEdit && (
                <button type="button" onClick={lerRazao} disabled={leitura?.rodando}
                  title="Atualizar realizado: lê os arquivos novos ou alterados do Livro Razão no SharePoint (só leitura)"
                  aria-label="Atualizar realizado"
                  className="flex items-center justify-center h-9 w-9 rounded-md border border-slate-300 bg-white text-slate-600 shadow-sm hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed transition-colors">
                  <RefreshCw className={`h-4 w-4 ${leitura?.rodando ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
            {leitura && !leitura.rodando && (leitura.resumo || leitura.erros?.length > 0) && (
              <p className="text-[10px] text-slate-700 bg-white/90 rounded px-2 py-1 max-w-[420px] text-right leading-tight">
                {leitura.resumo ? `${leitura.resumo.lidos} arquivo(s) do Razão lido(s)${leitura.erros?.length ? ` · ${leitura.erros.length} erro(s)` : ''}` : leitura.erros[0]}
              </p>
            )}
            <div className="flex flex-wrap items-end gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-white uppercase flex items-center gap-1"><Building2 className="h-3 w-3" /> Empresas</label>
                <SeletorEmpresasCascata empresas={empresas} value={empresaIds} onChange={setEmpresaIds} />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-white uppercase flex items-center gap-1"><CalendarDays className="h-3 w-3" /> Data</label>
                <div className="flex items-center gap-1.5">
                  <input type="month" value={de} onChange={e => e.target.value && setDe(e.target.value)} className={MES_INPUT} />
                  <span className="text-white text-xs">até</span>
                  <input type="month" value={ate} onChange={e => e.target.value && setAte(e.target.value)} className={MES_INPUT} />
                  <button type="button" onClick={() => passarMes(-1)} title="Mês anterior" aria-label="Mês anterior"
                    className="flex items-center justify-center h-[26px] w-[26px] rounded-md border border-slate-300 bg-white text-slate-600 shadow-sm hover:bg-slate-50">
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                  <button type="button" onClick={() => passarMes(1)} title="Próximo mês" aria-label="Próximo mês"
                    className="flex items-center justify-center h-[26px] w-[26px] rounded-md border border-slate-300 bg-white text-slate-600 shadow-sm hover:bg-slate-50">
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ABAS tipo "pasta" (páginas do Power BI) */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-slate-200">
        <div className="flex items-end gap-1 flex-wrap">
          {ABAS.map(a => (
            <button key={a.id} type="button" onClick={() => setAba(a.id)}
              className={`inline-flex items-center gap-1.5 px-4 rounded-t-md border border-b-0 text-[11px] font-semibold uppercase transition-colors ${
                aba === a.id
                  ? 'py-2 bg-[#1a4d8f] border-[#1a4d8f] text-white shadow-sm'
                  : 'py-1.5 bg-gradient-to-b from-white to-slate-100 border-slate-300 text-slate-500 hover:text-slate-800 hover:to-slate-50'}`}>
              <a.icon className="h-3.5 w-3.5" />{a.rotulo}
            </button>
          ))}
        </div>
      </div>

      {/* SELETORES da aba — abaixo da linha das abas, no cinza do BI */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className={ROTULO}>Centro de Resultado</span>
            <select value={centro} onChange={e => setCentro(e.target.value)} className={SELETOR}>
              <option value="">Todos</option>
              {centrosNoPeriodo.map(v => <option key={v.id} value={v.id}>{v.descricao}</option>)}
              <option value="__sem">(Sem centro de resultado)</option>
            </select>
          </div>
          {aba === 'resumo' && (
            <div className="flex items-center gap-2">
              <span className={ROTULO}>Tipo Indicador</span>
              <select value={indicador} onChange={e => setIndicador(e.target.value)} className={SELETOR}>
                <option value="RESULTADO">Resultado líquido por mês</option>
                <option value="DESPESAS">Despesas por mês</option>
              </select>
            </div>
          )}
          {(aba === 'dre' || aba === 'dre-centro') && (
            <div className="flex items-center gap-2">
              <span className={ROTULO}>Tipo de Análise</span>
              <select value={analise} onChange={e => setAnalise(e.target.value)} className={`${SELETOR} min-w-[120px]`}>
                <option value="AV">AV (%)</option>
                <option value="AH">AH (%)</option>
              </select>
            </div>
          )}
        </div>
        {aba !== 'resumo' && (
          <div className="flex items-center gap-2">
            <span className={ROTULO}>Buscar por conta analítica</span>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-300 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input value={buscaConta} onChange={e => setBuscaConta(e.target.value)} placeholder="CÓDIGO OU TEXTO"
                className="h-8 pl-8 pr-3 rounded-md border border-slate-600 bg-slate-600 text-[11px] font-semibold uppercase text-white placeholder:text-slate-300 shadow-sm focus:outline-none focus:ring-2 focus:ring-slate-300/50 w-72" />
            </div>
          </div>
        )}
      </div>

      {erro && <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700">{erro}</div>}
      {de > ate && <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-800">A data inicial está depois da final.</div>}

      {carregando || !cad ? (
        <div className="flex items-center gap-2 text-sm text-slate-500 p-6"><Loader2 className="h-4 w-4 animate-spin" /> Carregando DRE...</div>
      ) : aba === 'resumo' ? (
        <ResumoResultado series={series} indicador={indicador} />
      ) : (
        <MatrizDre key={aba} titulo={abaAtual.titulo} matriz={matriz} medidas={config.medidas} analise={aba === 'orcado' || aba === 'orcado-centro' ? 'AV' : analise}
          onDetalhe={(no) => setDetalhe({ conta: no.contaRef, centro: no.centroRef && no.centroRef !== '__sem' ? no.centroRef : (no.centroRef === '__sem' ? '__sem' : (centro || null)) })} />
      )}
      {!carregando && semVinculo > 0 && (
        <p className="text-[11px] text-amber-700 flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" />
          {semVinculo} soma(s) do Razão no período estão em contas sem Cód. Grupo DRE (ou fora do Plano de Contas) e não entram na DRE — veja o alerta no Plano de Contas.</p>
      )}

      {detalhe && (
        <DetalheContaModal conta={detalhe.conta} empresaIds={idsEfetivos} de={de} ate={ate} centroVisualId={detalhe.centro}
          centroDoLancamento={centroDoLancamento} nomeEmpresa={(id) => nomeEmpresa(empresaPorId[id])} rotuloCentro={rotuloCentro}
          onClose={() => setDetalhe(null)} />
      )}
    </div>
  )
}
