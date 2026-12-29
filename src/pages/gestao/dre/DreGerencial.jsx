import React, { useEffect, useMemo, useRef, useState } from 'react'
import { BarChart3, Landmark, CircleDollarSign, Presentation, Wallet, Building2, CalendarDays, Loader2, RefreshCw, Search, AlertTriangle, ClipboardList, Settings, FileSpreadsheet, FileText, Download, X, Plus } from 'lucide-react'
import logoCaioba from '../../../assets/logo-grupo.png'
import FiltroMultiSelect from '../../../components/FiltroMultiSelect'
import { casaConta } from '../buscaConta'
import { Link } from 'react-router-dom'
import { apiService } from '../../../services/api'
import { useAuth } from '../../../context/AuthContext'
import SeletorEmpresasCascata from '../SeletorEmpresasCascata'
import { prepararCadastros, montarFatos, montarMatriz, listarMeses, mesAnterior, seriesResumo, CENTROS_POS_VENDA } from './motorDre'
import MatrizDre from './MatrizDre'
import ResumoResultado from './ResumoResultado'
import DetalheContaModal from './DetalheContaModal'
import AnaliseResultado from './AnaliseResultado'
import ExportarExcelModal from './ExportarExcelModal'
import Orcamentos from '../Orcamentos'

// Contabilidade › Gestão › DRE Gerencial — recriação do Power BI "DRE - Demonstrativo do Resultado do Exercício -
// Gerencial". Cada página do PBI é uma aba: Resumo Resultado, DRE Gerencial, DRE Centro Resultado, Orçado e Orçado
// Centro Resultado (+ Detalhe da conta ao clicar numa conta analítica).
// Realizado = Livro Razão do SharePoint (ctb_realizado, lido pelo backend). Orçado = orçamento do próprio sistema.
const MENU = 'gestao/dre-gerencial'
// Memória dos dados já carregados (empresas|período) enquanto a aba do navegador estiver aberta.
const CACHE = new Map() // limpa ao abrir a página (o orçamento pode ter mudado no Planejamento)
const ABAS = [
  // 16/12/2026: cada aba tem a sua permissão no Grupo de Acessos (MENU sozinho = botão Atualizar realizado)
  { id: 'resumo', rotulo: 'RESUMO', titulo: 'RESUMO DO RESULTADO LÍQUIDO', icon: BarChart3, menu: MENU + '/resumo' },
  { id: 'dre', rotulo: 'DRE GERENCIAL', titulo: 'DRE GERENCIAL', icon: Landmark, menu: MENU + '/dre' },
  { id: 'orcado', rotulo: 'DRE ORÇAMENTÁRIA', titulo: 'DRE ORÇAMENTÁRIA', icon: Presentation, menu: MENU + '/orcada' },
  { id: 'analise', rotulo: 'ANÁLISE DE RESULTADO', titulo: 'ANÁLISE DE RESULTADO', icon: ClipboardList, menu: MENU + '/analise' },
  // Planejamento (ex-menu Contabilidade › Gestão › Planejamento, 03/12/2026): mesma permissão de antes (gestao/orcamentos).
  // Aba renomeada para ORÇAMENTO em 16/12/2026 (id 'planejamento' e ?aba=planejamento mantidos).
  { id: 'planejamento', rotulo: 'ORÇAMENTO', titulo: 'ORÇAMENTO', icon: Wallet, menu: 'gestao/orcamentos' },
]
const nomeEmpresa = (e) => e ? (e.empresa_fantasia || e.nome_empresa) : ''
const fmtDataHora = (iso) => iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—'
const MES_INPUT = 'text-[11px] px-1.5 py-1 rounded-md bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/40'
// Seletor e rótulo abaixo das abas — mesmo cinza do BI Possibilidades
const SELETOR ='h-8 pl-3 pr-8 rounded-md border border-slate-600 bg-slate-600 text-[11px] font-semibold uppercase text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-slate-300/50 min-w-[200px] cursor-pointer'
const ROTULO = 'text-[10px] font-bold uppercase tracking-wide text-slate-600'
// Rótulo pequeno acima do seletor — mesmo padrão da aba Orçamento (Orcamentos.jsx ROT_SEL)
const ROT_SEL = 'text-[9px] font-semibold uppercase tracking-wide text-slate-400 leading-none pl-0.5'

export default function DreGerencial() {
  const { hasActionOrDefault, hasPermission, isAdminEfetivo, empresasPermitidasEfetivas, centrosPermitidosEfetivos } = useAuth()
  const centrosPermitidos = centrosPermitidosEfetivos || null // null = todos os centros
  const canEdit = hasPermission(MENU) // botão Atualizar realizado (checkbox próprio no Grupo de Acessos)
  // Exportar: cada modelo da engrenagem depende do "Exportar" da sua aba
  const modelosExportar = [['gerencial', 'Exportar DRE Gerencial', 'Excel', FileSpreadsheet, 'text-emerald-600', '/dre'],
    ['orcamentaria', 'Exportar DRE Orçamentária', 'Excel', FileSpreadsheet, 'text-emerald-600', '/orcada'],
    ['analise', 'Exportar Análise de Resultado', 'PDF', FileText, 'text-red-600', '/analise']]
    .filter(m => hasPermission(MENU + m[5]) && hasActionOrDefault(MENU + m[5], 'exportar'))
  const canExportar = modelosExportar.length > 0
  // Orçamento (aba): exportar no modelo da tela e Incluir Conta — ações do próprio Orçamento (acoesOrc)
  const canExpOrc = hasPermission('gestao/orcamentos') && hasActionOrDefault('gestao/orcamentos', 'exportar')
  const canIncOrc = hasPermission('gestao/orcamentos') && hasActionOrDefault('gestao/orcamentos', 'incluir')
  const acoesOrc = useRef(null)
  const [exportandoOrc, setExportandoOrc] = useState(false)
  const [erroOrc, setErroOrc] = useState(null)
  const [sinalIncluir, setSinalIncluir] = useState(0) // engrenagem › Incluir conta no orçamento
  const [menuEngrenagem, setMenuEngrenagem] = useState(false)
  const [exportarAberto, setExportarAberto] = useState(false) // false | 'gerencial' | 'orcamentaria' | 'analise'
  const [escolherExportar, setEscolherExportar] = useState(false) // janela com os modelos de exportação

  // Abre na aba do link (?aba=planejamento) ou na primeira liberada no grupo de acesso.
  const [aba, setAba] = useState(() => {
    const pedida = new URLSearchParams(window.location.search).get('aba')
    const livres = ABAS.filter(a => hasPermission(a.menu))
    return (livres.find(a => a.id === pedida) || livres[0] || ABAS[0]).id
  })
  const [empresasTodas, setEmpresas] = useState([])
  // Só as empresas liberadas ao usuário (Usuários › Liberar Acessos); admin vê todas.
  const empresas = useMemo(() => isAdminEfetivo ? empresasTodas
    : empresasTodas.filter(e => e.empresa_visual || empresasPermitidasEfetivas?.has(e.id)), [empresasTodas, isAdminEfetivo, empresasPermitidasEfetivas])
  const [empresaIds, setEmpresaIds] = useState([]) // vazio = todas
  // Link da Matriz de KPIs (Bloco 1, 27/12/2026): ?grupo=TRUCKS|MOTOS marca as empresas do grupo (entre as liberadas)
  // e ?de=AAAA-MM&ate=AAAA-MM abre no período.
  const linkInicial = useRef(new URLSearchParams(window.location.search))
  // Usuário com uma empresa só ou com empresas de um agrupamento só: já abre com elas selecionadas no seletor.
  const preSelecionou = useRef(false)
  useEffect(() => {
    const grupo = (linkInicial.current.get('grupo') || '').toUpperCase()
    if (preSelecionou.current || !grupo) return
    const reGrupo = grupo === 'TRUCKS' ? /TRUCK|DAF/ : grupo === 'MOTOS' ? /MOTO|HONDA/ : null
    // ?cidades=CAMPO GRANDE,DOURADOS (28/12/2026): só as lojas marcadas no seletor da Matriz de KPIs.
    const cidades = (linkInicial.current.get('cidades') || '').toUpperCase().split(',').map(c => c.trim()).filter(Boolean)
    const daCidade = (e) => !cidades.length || cidades.some(c => (e.empresa_fantasia || '').toUpperCase().includes(c))
    const doGrupo = reGrupo ? empresas.filter(e => !e.empresa_visual && reGrupo.test(`${e.agrupamento_nome || ''} ${e.marca || ''} ${e.empresa_fantasia || ''}`.toUpperCase()) && daCidade(e)) : []
    if (!doGrupo.length) return
    preSelecionou.current = true
    setEmpresaIds(doGrupo.map(e => e.id))
  }, [empresas])
  useEffect(() => {
    if (preSelecionou.current || isAdminEfetivo || empresaIds.length || linkInicial.current.get('grupo')) return
    const reais = empresas.filter(e => !e.empresa_visual)
    if (!reais.length) return
    preSelecionou.current = true
    if (new Set(reais.map(e => e.agrupamento_nome || '')).size === 1) setEmpresaIds(reais.map(e => e.id))
  }, [empresas, isAdminEfetivo]) // eslint-disable-line react-hooks/exhaustive-deps
  // Abre de janeiro até o mês anterior (em janeiro, o ano todo anterior).
  const mesDoLink = (n) => { const v = new URLSearchParams(window.location.search).get(n); return /^\d{4}-\d{2}$/.test(v || '') ? v : null }
  const [de, setDe] = useState(() => mesDoLink('de') || (() => { const h = new Date(); h.setDate(1); h.setMonth(h.getMonth() - 1); return `${h.getFullYear()}-01` })())
  const [ate, setAte] = useState(() => mesDoLink('ate') || (() => { const h = new Date(); h.setDate(1); h.setMonth(h.getMonth() - 1); return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}` })())
  const [centro, setCentro] = useState([]) // lista de cr_visual_id e/ou '__sem'; vazia = todos
  const [analise, setAnalise] = useState('AV')
  const [modoDre, setModoDre] = useState('conta') // abas DRE Gerencial e Orçamento: 'conta' | 'centro' (antigas abas "... Centro Resultado")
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
  useEffect(() => { CACHE.clear() }, [])

  useEffect(() => {
    (async () => {
      try {
        const [e, d, c, v, u] = await Promise.all([apiService.getEmpresas(), apiService.getCtbDreLinhas(), apiService.getCtbCentrosResultado(), apiService.getCtbCrVisuais(), apiService.getCtbRealizadoUltimaLeitura()])
        setEmpresas(e.filter(x => x.ativo !== false))
        setBase({ linhasDre: d, centros: c, crVisuais: v })
        setUltimaLeitura(u)
      } catch (err) { setErro(err.message || String(err)) }
    })()
    // leitura já em andamento (clicada por outro usuário ou no Planejamento): trava o botão e acompanha
    apiService.statusCtbRealizado().then(st => { if (st?.rodando) { setLeitura(st); acompanhar() } }).catch(() => {})
    return () => clearInterval(poll.current)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const idsEfetivos = useMemo(() => empresaIds.length ? empresaIds : empresas.filter(e => !e.empresa_visual).map(e => e.id), [empresaIds, empresas])

  // Uma chamada só ao banco (ctb_dre_dados_compacto) + memória por empresas/período: voltar a um filtro já aberto não busca de novo.
  // Só vale a resposta do último pedido (27/12/2026): ao abrir pelo link da Matriz, a busca de "todas" (mais lenta)
  // terminava depois da das empresas do link e a tabela ficava com o grupo inteiro, com o seletor nas Trucks.
  const pedidoAtual = useRef(0)
  const carregar = async (forcar = false) => {
    if (!base || !idsEfetivos.length || de > ate) return
    // Link com ?grupo=: espera as empresas do grupo serem marcadas antes de buscar.
    if (linkInicial.current.get('grupo') && !preSelecionou.current && !empresaIds.length) return
    const n = ++pedidoAtual.current
    const deAH = mesAnterior(de) // um mês antes para o AH do primeiro mês
    const chave = `${[...idsEfetivos].sort().join(',')}|${deAH}|${ate}`
    if (!forcar && CACHE.has(chave)) { setDados(CACHE.get(chave)); setCarregando(false); return }
    setCarregando(true)
    setErro(null)
    try {
      const d = await apiService.getCtbDreDados(idsEfetivos, deAH + '-01', ate + '-01')
      CACHE.set(chave, d)
      if (CACHE.size > 8) CACHE.delete(CACHE.keys().next().value)
      if (n === pedidoAtual.current) setDados(d)
    } catch (err) {
      if (n === pedidoAtual.current) setErro(err.message || String(err))
    } finally {
      if (n === pedidoAtual.current) setCarregando(false)
    }
  }
  useEffect(() => { carregar() }, [base, idsEfetivos.join(','), de, ate]) // eslint-disable-line react-hooks/exhaustive-deps

  // Arquivos do Razão das empresas: base do alerta de meses repetidos / arquivos duplicados (relido junto com os dados).
  const [arquivosRazao, setArquivosRazao] = useState([])
  const [verArquivos, setVerArquivos] = useState(true)
  useEffect(() => {
    if (!idsEfetivos.length) return
    let vivo = true
    apiService.getCtbRazaoArquivos(idsEfetivos).then(a => { if (vivo) setArquivosRazao(a) }).catch(() => {})
    return () => { vivo = false }
  }, [idsEfetivos.join(','), dados]) // eslint-disable-line react-hooks/exhaustive-deps
  const alertasArquivos = useMemo(() => {
    const mes = (d) => String(d || '').slice(0, 7)
    const txt = (m) => m.slice(5, 7) + '/' + m.slice(0, 4)
    const noPeriodo = (m) => m >= de && m <= ate
    const out = []
    // 1) arquivo que traz outros meses
    for (const a of arquivosRazao) {
      const outros = (a.meses_outros || []).map(o => ({ m: mes(o.mes), ignorado: o.ignorado }))
      if (!outros.length || !(noPeriodo(mes(a.competencia)) || outros.some(o => noPeriodo(o.m)))) continue
      const ign = outros.filter(o => o.ignorado).map(o => txt(o.m))
      const usados = outros.filter(o => !o.ignorado).map(o => txt(o.m))
      out.push({ empresa_id: a.empresa_id, arquivo: a.nome, tipo: ign.length ? 'repetido' : 'varios',
        texto: (ign.length ? `Também traz ${ign.join(', ')}, que já ${ign.length > 1 ? 'têm' : 'tem'} arquivo próprio.` : '')
          + (usados.length ? `${ign.length ? ' ' : ''}Traz ${usados.join(', ')} sem arquivo próprio.` : ''),
        acao: `Salvar o arquivo só com ${txt(mes(a.competencia))}${usados.length ? ' e um arquivo para cada um dos outros meses' : ''}.` })
    }
    // 2) dois arquivos ou mais da mesma empresa para o mesmo mês
    const porMes = new Map()
    for (const a of arquivosRazao) { const k = a.empresa_id + '|' + mes(a.competencia); porMes.set(k, [...(porMes.get(k) || []), a]) }
    for (const lista of porMes.values()) {
      if (lista.length < 2 || !noPeriodo(mes(lista[0].competencia))) continue
      out.push({ empresa_id: lista[0].empresa_id, arquivo: lista.map(a => a.nome).join(' | '), tipo: 'duplicado',
        texto: `${lista.length} arquivos para ${txt(mes(lista[0].competencia))} — só o último lido é considerado.`,
        acao: 'Deixar só um arquivo para o mês (apagar ou mover os outros para uma pasta que comece com "_").' })
    }
    return out.map(x => ({ ...x, empresa: nomeEmpresa(empresas.find(e => e.id === x.empresa_id)) }))
      .sort((a, b) => a.empresa.localeCompare(b.empresa) || a.arquivo.localeCompare(b.arquivo))
  }, [arquivosRazao, de, ate, empresas])

  const visualPorId = useMemo(() => Object.fromEntries((base?.crVisuais || []).map(v => [v.id, v])), [base])
  const rotuloCentro = (id) => visualPorId[id]?.descricao || '(Sem centro de resultado)'
  const cad = useMemo(() => dados && base ? prepararCadastros({ contas: dados.contas, centros: base.centros, linhasDre: base.linhasDre }) : null, [dados, base])
  const { fatos: fatosTodos, semVinculoLista } = useMemo(() => cad ? montarFatos({ realizado: dados.realizado, orcado: dados.orcado, cad }) : { fatos: [], semVinculoLista: [] }, [cad, dados])
  // Usuário restrito por Centro de Resultado: só os fatos dos centros liberados (sem centro fica de fora).
  const fatos = useMemo(() => centrosPermitidos ? fatosTodos.filter(f => f.centro && centrosPermitidos.has(f.centro)) : fatosTodos, [fatosTodos, centrosPermitidos])
  const [verSemVinculo, setVerSemVinculo] = useState(true)
  // Código com pontos (como veio no Razão) das contas que não existem no Plano de Contas da empresa.
  const [codigosRazao, setCodigosRazao] = useState(() => new Map())
  const foraPlanoChave = (semVinculoLista || []).filter(it => !it.noPlano).map(it => it.empresa_id + '|' + it.digitos).join(',')
  useEffect(() => {
    const pares = (semVinculoLista || []).filter(it => !it.noPlano).map(it => ({ empresa_id: it.empresa_id, digitos: it.digitos }))
    if (!pares.length) return
    let vivo = true
    apiService.getCtbRazaoCodigos(pares).then(m => { if (vivo) setCodigosRazao(m) }).catch(() => {})
    return () => { vivo = false }
  }, [foraPlanoChave]) // eslint-disable-line react-hooks/exhaustive-deps
  const meses = useMemo(() => listarMeses(de, ate), [de, ate])

  // Filtros de centro e de conta analítica aplicados aos fatos.
  // centro = lista de cr_visual_id (e/ou '__sem'); vazia = todos (22/12/2026: seleção de um ou mais).
  const passaCentro = (f) => !centro.length || centro.some(c => c === '__sem' ? !f.centro : f.centro === c)
  const fatosFiltrados = useMemo(() => {
    const t = buscaConta.trim().toLowerCase()
    return fatos.filter(f =>
      passaCentro(f) &&
      (!t || casaConta(t, f.conta?.codigo, f.conta?.descricao))) // código com ou sem pontos, ou texto
  }, [fatos, centro, buscaConta]) // eslint-disable-line react-hooks/exhaustive-deps

  const centrosNoPeriodo = useMemo(() => {
    const ids = new Set(fatos.map(f => f.centro))
    return [...ids].filter(Boolean).map(id => visualPorId[id]).filter(Boolean).sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'))
  }, [fatos, visualPorId])

  const config = {
    dre: { medidas: ['R'], porCentro: modoDre === 'centro' },
    orcado: { medidas: ['O', 'R'], porCentro: modoDre === 'centro' },
  }[aba]
  const matriz = useMemo(() => {
    if (!cad || !config) return null
    // Centros de Pós-Venda para a linha % ABSORÇÃO DO PÓS-VENDAS (abaixo de % Margem Líquida).
    const centrosPV = new Set((base?.crVisuais || []).filter(v => CENTROS_POS_VENDA.includes(v.codigo)).map(v => v.id))
    return montarMatriz({ fatos: fatosFiltrados, cad, meses, medidas: config.medidas, porCentro: config.porCentro, rotuloCentro, mesesExtra: [mesAnterior(de)], centrosPV })
  }, [cad, fatosFiltrados, meses, aba, modoDre]) // eslint-disable-line react-hooks/exhaustive-deps
  const series = useMemo(() => aba === 'resumo' ? seriesResumo({ fatos: fatos.filter(passaCentro), meses, indicador, centro: null }) : null, [aba, fatos, meses, indicador, centro]) // eslint-disable-line react-hooks/exhaustive-deps

  // Leitura do Livro Razão (botão): acompanha o andamento até terminar e recarrega.
  // Uma leitura por vez: quem clicar primeiro inicia; os demais botões só acompanham essa mesma leitura.
  const lerRazao = async () => {
    try {
      const st = await apiService.sincronizarCtbRealizado()
      setLeitura(st)
      if (!st?.rodando && st?.erros?.length) { setErro(st.erros[0]); return }
      acompanhar()
    } catch (err) { setErro(err.message || String(err)) }
  }
  function acompanhar() {
    try {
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

  // Saindo do Planejamento: o orçamento pode ter sido editado — descarta a memória e recarrega a DRE.
  const orcamentoAlterado = useRef(false)
  const [analiseAberta, setAnaliseAberta] = useState(aba === 'analise')
  useEffect(() => { if (aba === 'analise') setAnaliseAberta(true) }, [aba])
  const [planejamentoAberto, setPlanejamentoAberto] = useState(aba === 'planejamento')
  const [slotPlan, setSlotPlan] = useState(null) // espaço no cabeçalho para o Ano do Planejamento
  const [slotAcoes, setSlotAcoes] = useState(null) // espaço ao lado do Atualizar para a engrenagem do Planejamento
  useEffect(() => { if (aba === 'planejamento') setPlanejamentoAberto(true) }, [aba])
  const trocarAba = (nova) => {
    // Saindo do Planejamento: só busca de novo se algum valor do orçamento foi gravado lá.
    if (aba === 'planejamento' && nova !== 'planejamento' && orcamentoAlterado.current) { orcamentoAlterado.current = false; CACHE.clear(); carregar(true) }
    setAba(nova)
  }
  // Título igual nos dois modos (Por conta / Por centro de resultado) — 17/12/2026
  const abaAtual = ABAS.find(x => x.id === aba)
  const empresaPorId = useMemo(() => Object.fromEntries(empresas.map(e => [e.id, e])), [empresas])
  // Aviso: somas do Razão que não entram na DRE (conta fora do Plano de Contas ou sem Cód. Grupo DRE).
  // Usuário restrito por centro não vê os avisos de cadastro (são do Razão inteiro da empresa).
  const avisoContas = useMemo(() => centrosPermitidos ? [] : (semVinculoLista || []).map(it => ({
    ...it, codigo: it.noPlano ? it.conta : (codigosRazao.get(it.empresa_id + '|' + it.digitos) || it.conta),
    empresa: nomeEmpresa(empresaPorId[it.empresa_id]),
    mesesTxt: [...it.meses].sort().map(m => m.slice(5) + '/' + m.slice(0, 4)).join(', '),
  })).sort((a, b) => (a.noPlano - b.noPlano) || a.empresa.localeCompare(b.empresa) || a.codigo.localeCompare(b.codigo)), [semVinculoLista, codigosRazao, empresaPorId, centrosPermitidos])
  const qtdForaPlano = avisoContas.filter(it => !it.noPlano).length
  const centroDoLancamento = (l) => l.centro ? (cad?.centroPorSigla.get(l.empresa_id + '|' + l.centro) || null) : null

  return (
    <div className="min-h-full bg-white p-6 space-y-5">
      {/* CABEÇALHO — cores e logo do painel Power BI da Caiobá (mesmo modelo do BI Possibilidades).
          Linha 1: logo + título | "Atualizado em" + atualizar (na altura do título). Linha 2: Empresas e Data à direita. */}
      <div className="relative rounded-lg shadow-sm"
        style={{ background: 'linear-gradient(90deg, #fdf8ec 0%, #f8d78c 28%, #f0a30a 50%, #a08a35 68%, #4f6a6a 84%, #1a4d8f 100%)' }}>
        <div className="relative px-5 py-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <img src={logoCaioba} alt="Caiobá" className="h-11 w-auto shrink-0" />
              <div className="w-0.5 self-stretch bg-[#1a4d8f]" />
              <div style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}>
                <h1 className="text-[22px] font-bold text-slate-900 uppercase leading-tight">{abaAtual.titulo}</h1>
                <p className="text-[15px] italic text-slate-900 uppercase leading-tight mt-0.5">DRE - Demonstrativo do Resultado do Exercício 2.0</p>
              </div>
            </div>
            <div className="flex items-center gap-2 ml-auto">
              {/* Aba Planejamento: engrenagem (Incluir Conta) ao lado do Atualizar (portal) */}
              <div ref={setSlotAcoes} className={aba === 'planejamento' ? 'order-last flex items-center' : 'hidden'} />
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
              {/* Engrenagem da DRE (depois do Atualizar), em todas as abas: Exportar (+ Incluir Conta na aba Orçamento) */}
              {(canExportar || canExpOrc || canIncOrc) && (
                <div className="relative">
                  <button type="button" onClick={() => setMenuEngrenagem(v => !v)} title="Ações" aria-label="Ações"
                    className="flex items-center justify-center h-9 w-9 rounded-md border border-slate-300 bg-white text-slate-600 shadow-sm hover:bg-slate-50">
                    <Settings className="h-4 w-4" />
                  </button>
                  {menuEngrenagem && (
                    <>
                      <div className="fixed inset-0 z-30" onClick={() => setMenuEngrenagem(false)} />
                      <div className="absolute right-0 mt-1 z-40 min-w-[13rem] bg-white border border-slate-200 rounded-lg shadow-lg p-1">
                        {/* Exportar: abre a janela com os modelos liberados */}
                        {(canExportar || canExpOrc) && (
                          <button type="button" onClick={() => { setMenuEngrenagem(false); setErroOrc(null); setEscolherExportar(true) }}
                            className="w-full flex items-center gap-2 px-2 py-2 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-100">
                            <Download className="h-3.5 w-3.5 text-[#1a4d8f]" /> Exportar
                          </button>
                        )}
                        {/* Incluir conta no orçamento (todas as abas): vai para a aba Orçamento e abre a janela */}
                        {canIncOrc && (
                          <button type="button" disabled={empresaIds.length !== 1}
                            title={empresaIds.length === 1 ? undefined : 'Selecione uma única empresa'}
                            onClick={() => { setMenuEngrenagem(false); trocarAba('planejamento'); setSinalIncluir(n => n + 1) }}
                            className="w-full flex items-center gap-2 px-2 py-2 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap">
                            <Plus className="h-3.5 w-3.5 text-[#1a4d8f]" /> Incluir conta no orçamento
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
          {leitura && !leitura.rodando && leitura.erros?.length > 0 && (
            <p className="ml-auto w-fit text-[10px] text-slate-700 bg-white/90 rounded px-2 py-1 max-w-[420px] text-right leading-tight">
              {leitura.resumo ? `${leitura.erros.length} erro(s) na leitura do Razão` : leitura.erros[0]}
            </p>
          )}
          <div className="flex flex-wrap items-end justify-end gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-white uppercase flex items-center gap-1"><Building2 className="h-3 w-3" /> Empresas</label>
              <SeletorEmpresasCascata empresas={empresas} value={empresaIds} onChange={setEmpresaIds} />
            </div>
            {/* Aba Planejamento: Ano e engrenagem do Planejamento entram aqui (portal), no lugar da Data */}
            <div ref={setSlotPlan} className={aba === 'planejamento' ? 'flex items-end gap-3' : 'hidden'} />
            {aba !== 'planejamento' && <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold text-white uppercase flex items-center gap-1"><CalendarDays className="h-3 w-3" /> Data</label>
              <div className="flex items-center gap-1.5">
                <input type="month" value={de} onChange={e => e.target.value && setDe(e.target.value)} className={MES_INPUT} />
                <span className="text-white text-xs">até</span>
                <input type="month" value={ate} onChange={e => e.target.value && setAte(e.target.value)} className={MES_INPUT} />
              </div>
            </div>}
          </div>
        </div>
      </div>

      {/* ABAS tipo "pasta" (páginas do Power BI) */}
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-slate-200">
        <div className="flex items-end gap-1 flex-wrap">
          {ABAS.filter(a => hasPermission(a.menu)).map(a => (
            <button key={a.id} type="button" onClick={() => trocarAba(a.id)}
              className={`inline-flex items-center gap-1.5 px-4 rounded-t-md border border-b-0 text-[11px] font-semibold uppercase transition-colors ${
                aba === a.id
                  ? 'py-2 bg-[#1a4d8f] border-[#1a4d8f] text-white shadow-sm'
                  : 'py-1.5 bg-gradient-to-b from-white to-slate-100 border-slate-300 text-slate-500 hover:text-slate-800 hover:to-slate-50'}`}>
              <a.icon className="h-3.5 w-3.5" />{a.rotulo}
            </button>
          ))}
        </div>
      </div>

      {/* Planejamento: fica montado depois de aberto (não perde valores digitados ao trocar de aba). */}
      {planejamentoAberto && (
        <div className={aba === 'planejamento' ? '' : 'hidden'}>
          <Orcamentos embutido empresaIdsExt={idsEfetivos} slotCabecalho={slotPlan} slotAcoes={slotAcoes} acoesRef={acoesOrc} sinalIncluir={sinalIncluir} onAlterou={() => { orcamentoAlterado.current = true }} />
        </div>
      )}

      {/* Fica montado ao ir para o Planejamento (voltar não refaz nada) */}
      <div className={aba === 'planejamento' ? 'hidden' : 'space-y-5'}>
      {/* SELETORES da aba — abaixo da linha das abas, no cinza do BI */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-4">
          {(aba === 'dre' || aba === 'orcado') && (
            <div className="flex flex-col gap-0.5">
              <span className={ROT_SEL}>Modo de visualização</span>
              <div className="flex items-center gap-1">
              {[['conta', 'Por conta'], ['centro', 'Por centro de resultado']].map(([v, rot]) => (
                <button key={v} type="button" onClick={() => setModoDre(v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[11px] font-semibold uppercase transition-colors ${modoDre === v
                    ? 'bg-slate-600 border-slate-600 text-white shadow-sm'
                    : 'bg-gradient-to-b from-white to-slate-100 border-slate-300 text-slate-500 hover:text-slate-800 hover:to-slate-50'}`}>
                  {v === 'centro' ? <CircleDollarSign className="h-3.5 w-3.5" /> : <Landmark className="h-3.5 w-3.5" />}{rot}
                </button>
              ))}
              </div>
            </div>
          )}
          {aba !== 'analise' && <div className="flex flex-col gap-0.5">
            <span className={ROT_SEL}>Centro de Resultado</span>
            <FiltroMultiSelect placeholder="Todos" selecionados={centro} onChange={setCentro}
              opcoes={[...centrosNoPeriodo.map(v => v.id), '__sem']} labelFor={rotuloCentro}
              classeBotao={`${SELETOR.replace('pr-8', 'pr-2')} flex items-center justify-between gap-1 text-left max-w-[260px]`} />
          </div>}
          {aba === 'resumo' && (
            <div className="flex flex-col gap-0.5">
              <span className={ROT_SEL}>Tipo Indicador</span>
              <select value={indicador} onChange={e => setIndicador(e.target.value)} className={SELETOR}>
                <option value="RESULTADO">Resultado líquido por mês</option>
                <option value="DESPESAS">Despesas por mês</option>
              </select>
            </div>
          )}
          {aba === 'dre' && (
            <div className="flex flex-col gap-0.5">
              <span className={ROT_SEL}>Tipo de Análise</span>
              <select value={analise} onChange={e => setAnalise(e.target.value)} className={SELETOR.replace('min-w-[200px]', 'w-auto')}>
                <option value="AV">AV (%)</option>
                <option value="AH">AH (%)</option>
              </select>
            </div>
          )}
        {/* Conta Analítica logo depois dos seletores (na DRE Gerencial, ao lado de Tipo de Análise) */}
        {aba !== 'resumo' && aba !== 'analise' && (
          <div className="flex flex-col gap-0.5">
            <span className={ROT_SEL}>Conta Analítica</span>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-300 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input value={buscaConta} onChange={e => setBuscaConta(e.target.value)} placeholder="BUSCA CÓDIGO OU TEXTO"
                className="h-8 pl-8 pr-3 rounded-md border border-slate-600 bg-slate-600 text-[11px] font-semibold uppercase text-white placeholder:text-slate-300 shadow-sm focus:outline-none focus:ring-2 focus:ring-slate-300/50 w-[26rem] max-w-full" />
            </div>
          </div>
        )}
        </div>
      </div>

      {erro && <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700">{erro}</div>}
      {de > ate && <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-800">A data inicial está depois da final.</div>}

      {!isAdminEfetivo && empresasTodas.length > 0 && !empresas.some(e => !e.empresa_visual) && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-xs text-amber-800">
          Nenhuma empresa liberada para o seu usuário. Peça ao administrador para liberar em Usuários › Liberar Acessos.
        </div>
      )}
      {!carregando && !centrosPermitidos && alertasArquivos.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-[11px] text-red-800">
          <div className="flex items-center gap-2 flex-wrap">
            <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
            <span className="font-semibold">Arquivos do Razão a corrigir no SharePoint ({alertasArquivos.length}): meses repetidos ou arquivos duplicados.</span>
            <button type="button" onClick={() => setVerArquivos(v => !v)} className="underline font-semibold hover:text-red-900">
              {verArquivos ? 'Ocultar' : 'Ver arquivos'}
            </button>
          </div>
          {verArquivos && (
            <table className="mt-2 w-full text-[11px] text-slate-700">
              <thead><tr className="text-red-800 text-left border-b border-red-200">
                <th className="px-2 py-1 font-semibold">Empresa</th><th className="px-2 py-1 font-semibold">Arquivo</th>
                <th className="px-2 py-1 font-semibold">Problema</th><th className="px-2 py-1 font-semibold">Como corrigir</th>
              </tr></thead>
              <tbody>{alertasArquivos.map((x, i) => (
                <tr key={i} className="border-t border-red-100 align-top">
                  <td className="px-2 py-1 whitespace-nowrap">{x.empresa}</td>
                  <td className="px-2 py-1">{x.arquivo}</td>
                  <td className="px-2 py-1">{x.texto}</td>
                  <td className="px-2 py-1">{x.acao}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}

      {!carregando && avisoContas.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 text-[11px] text-amber-800">
          <div className="flex items-center gap-2 flex-wrap">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
            <span className="font-semibold">
              {qtdForaPlano > 0 && `${qtdForaPlano} conta(s) do Razão não existem no Plano de Contas`}
              {qtdForaPlano > 0 && qtdForaPlano < avisoContas.length && ' e '}
              {avisoContas.length - qtdForaPlano > 0 && `${avisoContas.length - qtdForaPlano} conta(s) estão sem Cód. Grupo DRE`}
              {' '}— os valores delas não entram na DRE.
            </span>
            <button type="button" onClick={() => setVerSemVinculo(v => !v)} className="underline font-semibold hover:text-amber-900">
              {verSemVinculo ? 'Ocultar' : 'Ver contas'}
            </button>
            <Link to="/controladoria/plano-contas" className="ml-auto px-2 py-1 rounded-md bg-amber-600 text-white font-semibold hover:bg-amber-700">Abrir Plano de Contas</Link>
          </div>
          {verSemVinculo && (
            <table className="mt-2 w-full text-[11px] text-slate-700">
              <thead><tr className="text-amber-800 text-left border-b border-amber-200">
                <th className="px-2 py-1 font-semibold">Empresa</th><th className="px-2 py-1 font-semibold">Conta</th>
                <th className="px-2 py-1 font-semibold">Situação</th><th className="px-2 py-1 font-semibold">Meses</th>
                <th className="px-2 py-1 font-semibold text-right">Valor no período</th>
              </tr></thead>
              <tbody>{avisoContas.map(it => (
                <tr key={it.empresa_id + '|' + it.digitos} className="border-t border-amber-100">
                  <td className="px-2 py-1">{it.empresa}</td>
                  <td className="px-2 py-1 font-mono">{it.codigo}</td>
                  <td className="px-2 py-1">{it.noPlano ? 'Sem Cód. Grupo DRE' : 'Cadastrar no Plano de Contas'}</td>
                  <td className="px-2 py-1">{it.mesesTxt}</td>
                  <td className="px-2 py-1 text-right tabular-nums">{it.valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      )}

      {/* Trocando empresa/período: a tela anterior continua visível (esmaecida) até os dados novos chegarem. */}
      {!cad ? (
        <div className="flex items-center gap-2 text-sm text-slate-500 p-6"><Loader2 className="h-4 w-4 animate-spin" /> Carregando DRE...</div>
      ) : (
        <div className="relative">
          {carregando && (
            <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-white border border-slate-200 shadow rounded-full px-3 py-1 text-xs text-slate-600">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Atualizando...
            </div>
          )}
          <div className={carregando ? 'opacity-40 pointer-events-none transition-opacity' : 'transition-opacity'}>
            {/* Análise de Resultado: depois de aberta fica montada (escondida nas outras abas) — voltar a ela é imediato */}
            {analiseAberta && (
              <div className={aba === 'analise' ? '' : 'hidden'}>
                <AnaliseResultado fatos={fatos} visualPorId={visualPorId} meses={meses} />
              </div>
            )}
            {aba === 'analise' || aba === 'planejamento' ? null : aba === 'resumo' ? (
              <ResumoResultado series={series} indicador={indicador} />
            ) : (
              <MatrizDre key={aba + modoDre} titulo={abaAtual.titulo} matriz={matriz} medidas={config.medidas} rotuloCentro={rotuloCentro} analise={aba === 'orcado' ? 'AV' : analise}
                onDetalhe={(no) => setDetalhe({ conta: no.contaRef, centro: no.centroRef && no.centroRef !== '__sem' ? no.centroRef : (no.centroRef === '__sem' ? '__sem' : (centro.length ? centro : null)) })} />
            )}
          </div>
        </div>
      )}
      </div>

      {/* Janela "Exportar": escolhe o arquivo a baixar (só os modelos liberados no Grupo de Acessos) */}
      {escolherExportar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setEscolherExportar(false)}>
          <div className="w-full max-w-md bg-white rounded-lg shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2"><Download className="h-4 w-4 text-[#1a4d8f]" /> Exportar</h3>
              <button type="button" onClick={() => setEscolherExportar(false)} className="p-1 rounded hover:bg-slate-100 text-slate-500" aria-label="Fechar"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-3 space-y-2">
              <p className="text-[11px] text-slate-500 px-1">Escolha o arquivo que deseja baixar:</p>
              {modelosExportar.map(([m, rot, tipo, Ic, cor]) => (
                <button key={m} type="button" disabled={!dados} onClick={() => { setEscolherExportar(false); setExportarAberto(m) }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50">
                  <Ic className={`h-4 w-4 ${cor}`} /> {rot}
                  <span className="ml-auto text-[10px] font-normal text-slate-400">{tipo}</span>
                </button>
              ))}
              {/* Orçamento no modelo que está na tela (só na aba Orçamento) */}
              {aba === 'planejamento' && canExpOrc && (
                <button type="button" disabled={!acoesOrc.current?.exportar || exportandoOrc}
                  title={acoesOrc.current?.exportar ? 'Baixa exatamente o que está na tela: filtros, linhas abertas, Modo conta orçada e Somente meta' : 'Aguarde os valores carregarem'}
                  onClick={async () => {
                    setExportandoOrc(true)
                    try { await acoesOrc.current?.exportar?.(); setEscolherExportar(false) }
                    catch (err) { setErroOrc('Erro ao exportar o Orçamento: ' + (err.message || String(err))) }
                    finally { setExportandoOrc(false) }
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-md border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:border-slate-300 disabled:opacity-50">
                  {exportandoOrc ? <Loader2 className="h-4 w-4 animate-spin text-emerald-600" /> : <FileSpreadsheet className="h-4 w-4 text-emerald-600" />} Exportar Orçamento (modelo da tela)
                  <span className="ml-auto text-[10px] font-normal text-slate-400">Excel</span>
                </button>
              )}
              {aba !== 'planejamento' && canExpOrc && <p className="text-[10px] text-slate-400 px-1">O Orçamento é exportado na aba ORÇAMENTO, no modelo que estiver na tela.</p>}
              {erroOrc && <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">{erroOrc}</p>}
            </div>
          </div>
        </div>
      )}

      {exportarAberto && base && (
        <ExportarExcelModal modelo={exportarAberto} empresaIds={idsEfetivos} deInicial={de} ateInicial={ate} dadosTela={dados} base={base}
          visualPorId={visualPorId} nomeEmpresa={(id) => nomeEmpresa(empresaPorId[id])} rotuloCentro={rotuloCentro} centrosPermitidos={centrosPermitidos}
          nomeEmpresas={idsEfetivos.length === 1 ? nomeEmpresa(empresaPorId[idsEfetivos[0]]) : empresaIds.length || !isAdminEfetivo ? `${idsEfetivos.length} empresas` : 'Grupo Caiobá'}
          onClose={() => setExportarAberto(false)} />
      )}

      {detalhe && (
        <DetalheContaModal conta={detalhe.conta} empresaIds={idsEfetivos} de={de} ate={ate} centroVisualId={detalhe.centro}
          centroDoLancamento={centroDoLancamento} nomeEmpresa={(id) => nomeEmpresa(empresaPorId[id])} rotuloCentro={rotuloCentro}
          centrosPermitidos={centrosPermitidos} onClose={() => setDetalhe(null)} />
      )}
    </div>
  )
}
