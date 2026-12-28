import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, RefreshCw, Search, AlertTriangle, Target, Loader2, Link2, ArrowUpDown, ArrowUp, ArrowDown, ChevronRight, FolderOpen, FolderClosed, FileText, ChevronsDownUp, ChevronsUpDown, Plus, Landmark, Settings, Pencil, Save, X, BarChart3, Maximize2, Minimize2, Trash2 } from 'lucide-react'
import { confirmar } from '../../components/AvisoGlobal'
import { useAuth } from '../../context/AuthContext'
import { apiService } from '../../services/api'
import { INPUT, LABEL, ModalForm } from '../controladoria/ControladoriaNav'
import SeletorEmpresasCascata from './SeletorEmpresasCascata'
import IncluirContaOrcamentoModal from './IncluirContaOrcamentoModal'
import ResumoPlanejamento from './ResumoPlanejamento'
import FiltroMultiSelect from '../../components/FiltroMultiSelect'
import { casaConta } from './buscaConta'

// Gestão › Orçamentos.
// Linhas = empresa × conta × Centro de Resultado (PARA), carregadas das planilhas "Orçamentos - <Empresa>.xlsx"
// (pasta Banco de Dados - Contabilidade/2 - Orçamentos por Centro de Custo) — ctb_orcamento_linhas / _valores.
// Conta, descrição, Cód. Grupo DRE e centro vêm dos cadastros (Plano de Contas e Centro de Resultado), não do texto da planilha.
// Centro efetivo da linha = o da própria linha ou, se vazio, o padrão da conta no Plano de Contas (cr_visual_id).
// Só linhas com valor ficam no banco; valor zerado/apagado some.

const MENU = 'gestao/orcamentos'
const ROT_SEL = 'text-[9px] font-semibold uppercase tracking-wide text-slate-400 leading-none pl-0.5'
// Seletores compactos na linha do "Modo de visualização" (mesma altura dos botões Resumo/Orçamento)
// Seletor cinza-escuro das abas da DRE (DreGerencial.jsx SELETOR) — filtros da aba Orçamento no mesmo modelo
const SELETOR_DRE = 'h-8 pl-3 pr-8 rounded-md border border-slate-600 bg-slate-600 text-[11px] font-semibold uppercase text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-slate-300/50 min-w-[200px] cursor-pointer'
const SEL_LINHA ='text-[11px] font-semibold px-2 py-0 h-[30px] rounded-md border border-slate-300 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 w-auto pr-7 truncate'
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const nomeEmpresa = (e) => e ? (e.empresa_fantasia || e.nome_empresa) : ''
const fmt = (n) => n ? n.toLocaleString('pt-BR', { maximumFractionDigits: 0 }) : ''
const fmtCompleto = (n) => (n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const zeros = () => Array(12).fill(0)
const digitos = (s) => String(s || '').replace(/\D/g, '')
// Var. % da meta contra o real do ano anterior. Com o sinal da conta (receita +, custo/despesa −), meta maior = melhor.
const variacao = (meta, real) => (real ? (meta - real) / Math.abs(real) : null)
const fmtVar = (v) => v == null || !Number.isFinite(v) ? '' : (v > 0 ? '+' : '') + (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'
const competencia = (ano, mes) => `${ano}-${String(mes + 1).padStart(2, '0')}-01`
// Aceita "1.234,56", "1234.56", "-500".
const lerNumero = (txt) => {
  const s = String(txt ?? '').trim().replace(/R\$|\s/g, '')
  if (!s) return 0
  const n = s.includes(',') || /^-?\d{1,3}(\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s)
  return Number.isFinite(n) ? n : NaN
}
// Máscara de digitação da meta: pontos de milhar automáticos ("1234567" → "1.234.567"; vírgula = decimais).
const mascaraMilhar = (txt) => {
  const s = String(txt ?? '')
  const neg = s.trim().startsWith('-')
  const [int, ...dec] = s.replace(/[^\d,]/g, '').split(',')
  const intFmt = int.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return (neg ? '-' : '') + intFmt + (dec.length ? ',' + dec.join('').slice(0, 2) : '')
}
const valorParaEdicao = (v) => v ? mascaraMilhar(String(v).replace('.', ',')) : ''
// Aplica a máscara no próprio campo mantendo o cursor depois do mesmo dígito.
const aplicarMascara = (el) => {
  const pos = el.selectionStart ?? el.value.length
  const digitosAntes = el.value.slice(0, pos).replace(/[^\d,-]/g, '').length
  const novo = mascaraMilhar(el.value)
  if (novo === el.value) return novo
  el.value = novo
  let i = 0, cont = 0
  while (i < novo.length && cont < digitosAntes) { if (/[\d,-]/.test(novo[i])) cont++; i++ }
  el.setSelectionRange(i, i)
  return novo
}

// embutido: dentro da aba Planejamento da DRE Gerencial (sem título próprio e sem margem de página).
// empresaIdsExt / anoExt: vêm de Empresas e Data do cabeçalho da DRE Gerencial — aí a tela não mostra seletor próprio.
// slotCabecalho: elemento do cabeçalho da DRE onde ficam o Ano e a engrenagem (portal).
export default function Orcamentos({ embutido = false, empresaIdsExt = null, anoExt = null, slotCabecalho = null, slotAcoes = null, onAlterou = null, acoesRef = null, sinalIncluir = 0 }) {
  const { hasActionOrDefault, userNome, isAdminEfetivo, empresasPermitidasEfetivas, centrosPermitidosEfetivos } = useAuth()
  // Ações separadas no Grupo de Acessos (17/12/2026)
  const canEdit = hasActionOrDefault(MENU, 'editar')       // editar valores (meta)
  const canCentro = hasActionOrDefault(MENU, 'centro')     // definir / trocar Centro de Resultado da linha
  const canIncluir = hasActionOrDefault(MENU, 'incluir')   // Incluir Conta (engrenagem)
  const canExcluir = hasActionOrDefault(MENU, 'excluir')   // Excluir contas do orçamento (seleção + botão Excluir, 28/12/2026)
  // Acesso do usuário (Usuários › Liberar Acessos): empresas e Centros de Resultado liberados. null = todos os centros.
  const centrosPermitidos = centrosPermitidosEfetivos || null
  const centroLiberado = (id) => !centrosPermitidos || (!!id && centrosPermitidos.has(id))

  const [empresasTodas, setEmpresas] = useState([])
  const empresas = useMemo(() => isAdminEfetivo ? empresasTodas
    : empresasTodas.filter(e => e.empresa_visual || empresasPermitidasEfetivas?.has(e.id)), [empresasTodas, isAdminEfetivo, empresasPermitidasEfetivas])
  const [crVisuaisTodos, setCrVisuais] = useState([])
  const crVisuais = useMemo(() => centrosPermitidos ? crVisuaisTodos.filter(v => centrosPermitidos.has(v.id)) : crVisuaisTodos, [crVisuaisTodos, centrosPermitidos])
  const [linhasDre, setLinhasDre] = useState([])
  const [anos, setAnos] = useState([])
  const [empresaIds, setEmpresaIds] = useState([]) // seletor em cascata (grupo › agrupamento › empresa)
  const empresaId = empresaIds[0] || '' // há empresa selecionada?
  const variasEmpresas = empresaIds.length > 1 // várias: soma os orçamentos e bloqueia a edição
  // Orçamento abre em 2027 (ano em trabalho, pedido de 21/12/2026); quando o ano atual passar de 2027, abre no ano atual.
  // A lista tem os anos com orçamento + o atual + o próximo.
  const ANO_EM_TRABALHO = 2027
  const proximoAno = new Date().getFullYear() + 1
  const [ano, setAno] = useState(anoExt || Math.max(ANO_EM_TRABALHO, proximoAno - 1))
  const externo = Array.isArray(empresaIdsExt)
  // Seletores do cabeçalho da DRE: acompanha empresas e ano escolhidos lá.
  useEffect(() => { if (externo) setEmpresaIds(empresaIdsExt) }, [externo ? empresaIdsExt.join(',') : '']) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (anoExt) setAno(anoExt) }, [anoExt])
  const [linhas, setLinhas] = useState([])
  const [ocultas, setOcultas] = useState(() => new Set()) // linhas "sem meta" excluídas no ano: empresa|conta|centro ('' = sugerida pelo Razão)
  const [contas, setContas] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [carregandoEmpresa, setCarregandoEmpresa] = useState(false)
  const [erro, setErro] = useState(null)

  const [filtroCentro, setFiltroCentro] = useState([]) // lista de cr_visual_id e/ou '__sem' (Definir centro); vazia = todos
  const [filtroDre, setFiltroDre] = useState('') // id da linha da DRE | '__sem'
  const [filtroConta, setFiltroConta] = useState('') // conta_codigo
  const [busca, setBusca] = useState('')
  const [exibicao, setExibicao] = useState('dre') // dre (modelo da aba DRE) | orcadas | todas (árvore do Plano de Contas) | lista
  const [abertas, setAbertas] = useState(() => new Set()) // contas abertas na árvore
  const [ordem, setOrdem] = useState({ campo: 'dre', dir: 1 }) // padrão: Cód. Grupo DRE e depois Conta (A→Z)
  const [alerta, setAlerta] = useState('') // '' | 'sem_centro' | 'sem_conta'
  const [editando, setEditando] = useState(null) // { linhaId, mes, texto }
  const [salvandoCel, setSalvandoCel] = useState(null)
  const [incluirAberto, setIncluirAberto] = useState(false)
  const [centros, setCentros] = useState([]) // Centro de Resultado (Sigla/Fisco → PARA), para o real do Razão
  const [realizadoAnt, setRealizadoAnt] = useState([]) // Livro Razão do ano anterior (ctb_realizado)
  const [menuAtalhos, setMenuAtalhos] = useState(false) // engrenagem ao lado de Incluir Conta
  const [centroVirtual, setCentroVirtual] = useState(() => new Map()) // id da linha "sem meta" → centro escolhido
  const [modalCentro, setModalCentro] = useState(null) // { linha, crVisualId, salvando, erro } — centro da linha do orçamento

  useEffect(() => {
    (async () => {
      try {
        const [e, v, d, a, cr] = await Promise.all([apiService.getEmpresas(), apiService.getCtbCrVisuais(), apiService.getCtbDreLinhas(), apiService.getCtbOrcamentoAnos(), apiService.getCtbCentrosResultado()])
        setCentros(cr)
        setEmpresas(e.filter(x => x.ativo !== false).sort((x, y) => nomeEmpresa(x).localeCompare(nomeEmpresa(y), 'pt-BR')))
        setCrVisuais(v)
        setLinhasDre(d)
        setAnos([...new Set([...a, proximoAno - 1, proximoAno])].sort((x, y) => x - y))
      } catch (err) {
        setErro(err.message || String(err))
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  const carregarEmpresa = async () => {
    if (!empresaIds.length) { setLinhas([]); setContas([]); setRealizadoAnt([]); return }
    setCarregandoEmpresa(true)
    setErro(null)
    try {
      const [res, real] = await Promise.all([
        Promise.all(empresaIds.map(id => Promise.all([apiService.getCtbOrcamentoLinhas(id, ano), apiService.getCtbPlanoContas(id),
          apiService.getCtbOrcamentoOcultas(id, ano).catch(() => [])]))),
        // realizado do ano anterior numa chamada só (função ctb_dre_dados_compacto) — em páginas de 1.000 estourava o tempo do banco
        apiService.getCtbDreDados(empresaIds, `${ano - 1}-01-01`, `${ano - 1}-12-01`, { soRealizado: true }).then(d => d.realizado),
      ])
      setLinhas(res.flatMap(r => r[0]))
      setContas(res.flatMap(r => r[1]))
      setOcultas(new Set(res.flatMap(r => r[2]).map(o => o.empresa_id + '|' + o.conta_id + '|' + (o.centro_chave || ''))))
      setRealizadoAnt(real)
    } catch (err) {
      setErro(err.message || String(err))
    } finally {
      setCarregandoEmpresa(false)
    }
  }
  useEffect(() => { setLinhas([]); setRealizadoAnt([]); setCentroVirtual(new Map()); carregarEmpresa(); setAlerta(''); setFiltroCentro([]); setFiltroDre(''); setFiltroConta('') }, [empresaIds.join(','), ano]) // eslint-disable-line react-hooks/exhaustive-deps

  // Atualizar realizado (mesmo botão da DRE): lê no SharePoint só os arquivos do Razão novos ou alterados
  // e, ao terminar, recarrega o Real do ano anterior desta tela.
  const [leitura, setLeitura] = useState(null) // { rodando, feitos, total }
  const [ultimaLeitura, setUltimaLeitura] = useState(null)
  const poll = useRef(null)
  const modoRef = useRef(false) // em modo Editar? (a leitura do Razão não recarrega a tela no meio da digitação)
  const recarregarDepois = useRef(false)
  // Uma leitura por vez: quem clicar primeiro inicia; os demais botões (aqui e na DRE, de qualquer usuário)
  // ficam travados acompanhando o andamento dessa mesma leitura.
  const acompanhar = () => {
    clearInterval(poll.current)
    poll.current = setInterval(async () => {
      const st = await apiService.statusCtbRealizado().catch(() => null)
      if (!st) return
      setLeitura(st)
      if (!st.rodando) {
        clearInterval(poll.current)
        setUltimaLeitura(await apiService.getCtbRealizadoUltimaLeitura().catch(() => null))
        if (modoRef.current) recarregarDepois.current = true // recarrega ao Salvar/Cancelar
        else carregarEmpresa()
      }
    }, 3000)
  }
  useEffect(() => {
    apiService.getCtbRealizadoUltimaLeitura().then(setUltimaLeitura).catch(() => {})
    apiService.statusCtbRealizado().then(st => { if (st?.rodando) { setLeitura(st); acompanhar() } }).catch(() => {})
    return () => clearInterval(poll.current)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const lerRazao = async () => {
    try {
      const st = await apiService.sincronizarCtbRealizado()
      setLeitura(st)
      if (!st?.rodando && st?.erros?.length) { setErro(st.erros[0]); return }
      acompanhar()
    } catch (err) { setErro(err.message || String(err)) }
  }
  const fmtDataHora = (d) => d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

  const contaPorId = useMemo(() => new Map(contas.map(c => [c.id, c])), [contas])
  const visualPorId = useMemo(() => Object.fromEntries(crVisuais.map(v => [v.id, v])), [crVisuais])
  const drePorId = useMemo(() => Object.fromEntries(linhasDre.map(l => [l.id, l])), [linhasDre])
  // Cód. Grupo DRE: da conta ou da conta acima mais próxima (mesma regra do Plano de Contas).
  const grupoDre = (conta) => {
    let atual = conta
    for (let i = 0; atual && i < 30; i++) {
      if (atual.linha_dre_id && drePorId[atual.linha_dre_id]) return drePorId[atual.linha_dre_id]
      atual = atual.conta_pai_id ? contaPorId.get(atual.conta_pai_id) : null
    }
    return null
  }

  // Real do ano anterior (Livro Razão) por empresa × conta × Centro de Resultado (PARA).
  const realPorChave = useMemo(() => {
    const contaPorDig = new Map()
    for (const c of contas) { const k = c.empresa_id + '|' + digitos(c.codigo); const a = contaPorDig.get(k); if (!a || (c.tipo === 'ANALITICA' && a.tipo !== 'ANALITICA')) contaPorDig.set(k, c) }
    const centroPorSigla = new Map()
    for (const c of centros) for (const e of c.empresa_ids || []) if (c.sigla && c.cr_visual_id && !centroPorSigla.has(e + '|' + c.sigla)) centroPorSigla.set(e + '|' + String(c.sigla).trim(), c.cr_visual_id)
    const m = new Map()
    for (const r of realizadoAnt) {
      const conta = contaPorDig.get(r.empresa_id + '|' + r.conta_digitos)
      if (!conta || conta.demonstrativo === 'BALANCO') continue // conta de Balanço não entra no Planejamento
      const centroId = (r.centro_texto && centroPorSigla.get(r.empresa_id + '|' + r.centro_texto)) || conta.cr_visual_id || null
      if (!centroLiberado(centroId)) continue // centro não liberado ao usuário
      const k = r.empresa_id + '|' + conta.id + '|' + (centroId || '')
      if (!m.has(k)) m.set(k, { conta, centroId, empresa_id: r.empresa_id, real: zeros() })
      m.get(k).real[Number(String(r.competencia).slice(5, 7)) - 1] += Number(r.valor) || 0
    }
    return m
  }, [realizadoAnt, contas, centros, centrosPermitidos]) // eslint-disable-line react-hooks/exhaustive-deps

  // Linhas montadas com os cadastros + valores do ano por mês (+ real do ano anterior).
  const montadas = useMemo(() => {
    const usadas = new Set()
    const todas = linhas.map(l => {
    const conta = l.conta_id ? contaPorId.get(l.conta_id) : null
    const centroId = l.cr_visual_id || conta?.cr_visual_id || null
    const valores = Array(12).fill(0)
    for (const v of l.ctb_orcamento_valores || []) valores[Number(v.competencia.slice(5, 7)) - 1] = Number(v.valor)
    const chave = l.empresa_id + '|' + l.conta_id + '|' + (centroId || '')
    usadas.add(chave)
    const real = realPorChave.get(chave)?.real || zeros()
    return {
      ...l, conta, valores, real,
      total: valores.reduce((s, v) => s + v, 0), totalReal: real.reduce((s, v) => s + v, 0),
      centroId, centroDaConta: !l.cr_visual_id && !!conta?.cr_visual_id,
      dre: conta ? grupoDre(conta) : null,
      semMeta: !valores.some(v => v), // linha de outro ano, sem valor neste ano
    }
    // linha sem valor no ano fica se a conta teve real no ano anterior (aparece "sem meta" para digitar)
    })
    // linha "sem meta" excluída (ctb_orcamento_ocultas) some, e a conta também não volta como sugestão do Razão
    const contaOculta = new Set()
    const ocultaLinha = (l) => {
      if (l.valores.some(v => v) || !ocultas.has(l.empresa_id + '|' + l.conta_id + '|' + (l.centroId || ''))) return false
      contaOculta.add(l.empresa_id + '|' + l.conta_id); return true
    }
    const lista = todas.filter(l => (l.valores.some(v => v) || l.real.some(v => Math.abs(v) >= 1)) && !ocultaLinha(l) && centroLiberado(l.centroId))
    // Contas que tiveram real no ano anterior e ainda não têm meta: UMA linha por conta (real de todos os centros somado),
    // SEM centro — o usuário escolhe o Centro de Resultado (02/12/2026: centro escolhido do zero, não vem do Razão).
    // A linha só é gravada no 1º valor salvo (linha sem valor não fica no banco).
    const contaComLinha = new Set(lista.map(l => l.empresa_id + '|' + l.conta_id))
    const porConta = new Map()
    for (const r of realPorChave.values()) {
      const k = r.empresa_id + '|' + r.conta.id
      if (!porConta.has(k)) porConta.set(k, { conta: r.conta, empresa_id: r.empresa_id, real: zeros() })
      r.real.forEach((v, i) => { porConta.get(k).real[i] += v })
    }
    for (const [k, r] of porConta) {
      // só sugere meta para conta com realizado de verdade (≥ R$ 1 em algum mês); sem realizado → botão Incluir Conta
      if (contaComLinha.has(k) || contaOculta.has(k) || !r.real.some(v => Math.abs(v) >= 1) || ocultas.has(k + '|')) continue
      const id = 'novo:' + k
      const centroId = centroVirtual.get(id) || null
      lista.push({
        id, virtual: true, empresa_id: r.empresa_id, conta_id: r.conta.id, conta: r.conta,
        conta_codigo: r.conta.codigo, conta_descricao: r.conta.descricao, cr_visual_id: centroId, centroId,
        centroDaConta: false, valores: zeros(), real: r.real, total: 0, totalReal: r.real.reduce((s, v) => s + v, 0), dre: grupoDre(r.conta),
      })
    }
    return lista
  }, [linhas, contaPorId, drePorId, realPorChave, centroVirtual, centrosPermitidos, ocultas]) // eslint-disable-line react-hooks/exhaustive-deps

  const semCentro = montadas.filter(l => !l.virtual && !l.centroId)
  const semConta = montadas.filter(l => !l.virtual && !l.conta)
  useEffect(() => {
    if (alerta === 'sem_centro' && !semCentro.length) setAlerta('')
    if (alerta === 'sem_conta' && !semConta.length) setAlerta('')
  }, [alerta, semCentro.length, semConta.length])

  const centrosUsados = useMemo(
    () => [...new Set(montadas.map(l => l.centroId).filter(Boolean))].map(id => visualPorId[id]).filter(Boolean).sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR')),
    [montadas, visualPorId]
  )

  const dresUsados = useMemo(() => {
    const m = new Map()
    for (const l of montadas) if (l.dre) m.set(l.dre.id, l.dre)
    return [...m.values()].sort((a, b) => a.codigo_grupo - b.codigo_grupo)
  }, [montadas])
  const temSemDre = montadas.some(l => !l.dre)
  // Conta: só as do Cód. Grupo DRE escolhido (se houver).
  const contasUsadas = useMemo(() => {
    const m = new Map()
    for (const l of montadas) {
      if (filtroDre && (filtroDre === '__sem' ? l.dre : l.dre?.id !== filtroDre)) continue
      if (!m.has(l.conta_codigo)) m.set(l.conta_codigo, l.conta?.descricao || l.conta_descricao || '')
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR', { numeric: true }))
  }, [montadas, filtroDre])
  useEffect(() => { if (filtroConta && !contasUsadas.some(([c]) => c === filtroConta)) setFiltroConta('') }, [contasUsadas, filtroConta])

  const visiveisBase = useMemo(() => {
    const t = busca.trim().toLowerCase()
    let lista = montadas
    if (alerta === 'sem_centro') lista = lista.filter(l => !l.centroId)
    if (alerta === 'sem_conta') lista = lista.filter(l => !l.conta)
    if (filtroCentro.length) lista = lista.filter(l => filtroCentro.some(c => c === '__sem' ? !l.centroId : l.centroId === c))
    if (filtroDre) lista = lista.filter(l => filtroDre === '__sem' ? !l.dre : l.dre?.id === filtroDre)
    if (filtroConta) lista = lista.filter(l => l.conta_codigo === filtroConta)
    if (t) lista = lista.filter(l => casaConta(t, l.conta_codigo, l.conta?.descricao || l.conta_descricao)) // código com ou sem pontos, ou texto
    // Ordenação pelos cabeçalhos (A→Z / Z→A). Cód. Grupo DRE desempata pela Conta; Conta desempata pelo Centro.
    const porDre = (a, b) => (a.dre?.codigo_grupo ?? 1e9) - (b.dre?.codigo_grupo ?? 1e9)
    const porConta = (a, b) => a.conta_codigo.localeCompare(b.conta_codigo, 'pt-BR', { numeric: true })
    const porCentro = (a, b) => (visualPorId[a.centroId]?.descricao || '~').localeCompare(visualPorId[b.centroId]?.descricao || '~', 'pt-BR')
    const { campo, dir } = ordem
    return [...lista].sort((a, b) =>
      campo === 'conta' ? dir * porConta(a, b) || porCentro(a, b)
        : campo === 'centro' ? dir * porCentro(a, b) || porDre(a, b) || porConta(a, b)
          : dir * porDre(a, b) || porConta(a, b) || porCentro(a, b))
  }, [montadas, alerta, filtroCentro, filtroDre, filtroConta, busca, visualPorId, ordem])
  // Várias empresas: soma as linhas de mesma conta (código) e mesmo centro. Linha somada não é editável.
  const visiveis = useMemo(() => {
    if (!variasEmpresas) return visiveisBase
    const m = new Map()
    for (const l of visiveisBase) {
      const k = l.conta_codigo + '|' + (l.centroId || '')
      if (!m.has(k)) m.set(k, { ...l, id: 'ag:' + k, agregada: true, virtual: false, centroDaConta: false, valores: zeros(), real: zeros(), total: 0, totalReal: 0, qtdEmpresas: new Set() })
      const a = m.get(k)
      l.valores.forEach((v, i) => { a.valores[i] += v })
      l.real.forEach((v, i) => { a.real[i] += v })
      a.total += l.total
      a.totalReal += l.totalReal
      a.qtdEmpresas.add(l.empresa_id)
    }
    return [...m.values()]
  }, [visiveisBase, variasEmpresas])
  const ordenar = (campo) => setOrdem(o => ({ campo, dir: o.campo === campo ? -o.dir : 1 }))
  const Th = ({ campo, children }) => (
    <th className="p-2 whitespace-nowrap">
      <button type="button" onClick={() => ordenar(campo)} className="inline-flex items-center gap-1 uppercase hover:text-slate-600"
        title="Ordenar de A a Z / de Z a A">
        {children}
        {ordem.campo !== campo ? <ArrowUpDown className="h-3 w-3 opacity-50" /> : ordem.dir === 1 ? <ArrowUp className="h-3 w-3 text-blue-600" /> : <ArrowDown className="h-3 w-3 text-blue-600" />}
      </button>
    </th>
  )

  const totaisMes = useMemo(() => MESES.map((_, m) => visiveis.reduce((s, l) => s + l.valores[m], 0)), [visiveis])
  const totalGeral = totaisMes.reduce((s, v) => s + v, 0)
  const totaisReal = useMemo(() => MESES.map((_, m) => visiveis.reduce((s, l) => s + (l.real?.[m] || 0), 0)), [visiveis])
  const totalGeralReal = totaisReal.reduce((s, v) => s + v, 0)

  // ── Árvore do Plano de Contas ─────────────────────────────────────────────
  // Cada linha do orçamento fica embaixo da sua conta; sintéticas somam tudo o que está abaixo.
  // "Contas orçadas": só contas com orçamento (e as acima delas). "Todas": o plano inteiro (com filtro ativo, só as orçadas).
  const filtrandoArvore = !!(busca.trim() || filtroCentro.length || filtroDre || filtroConta || alerta)
  const filhosDe = useMemo(() => {
    const m = new Map()
    for (const c of contas) {
      const pai = c.conta_pai_id && contaPorId.has(c.conta_pai_id) ? c.conta_pai_id : null
      if (!m.has(pai)) m.set(pai, [])
      m.get(pai).push(c)
    }
    for (const l of m.values()) l.sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }))
    return m
  }, [contas, contaPorId])
  // ── Modelo DRE ─────────────────────────────────────────────────────────────
  // Linhas da aba DRE em ordem. A = soma das contas vinculadas a ela (conta vinculada = a conta, ou a mais próxima
  // acima, que tem o Cód. Grupo DRE) › subcontas (analíticas) › centros. ST = acumulado das linhas A acima
  // (os valores já vêm com sinal: receita +, deduções/custos/despesas −). PCT = fórmula "(X / Y) * 100" da aba DRE.
  // NA = separador. Linhas de orçamento sem Cód. Grupo DRE ficam num grupo no fim.
  const normNome = (t) => String(t || '').replace(/\(\s*[-=+]\s*\)|%/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase()
  const montarModeloDre = () => {
    const ordenadas = [...linhasDre].filter(d => d.ativo !== false).sort((a, b) => a.ordem - b.ordem)
    const somaEm = (alvo, valores) => (valores || []).forEach((v, i) => { alvo[i] += v })
    // vinculada de cada linha do orçamento
    const porDre = new Map() // dreId → Map(vincId → { conta, valores, subs: Map(contaId → { conta, valores, linhas }) })
    const semDre = []
    for (const l of visiveis) {
      let vinc = l.conta
      for (let i = 0; vinc && i < 30 && !(vinc.linha_dre_id && drePorId[vinc.linha_dre_id]); i++) vinc = vinc.conta_pai_id ? contaPorId.get(vinc.conta_pai_id) : null
      if (!vinc) { semDre.push(l); continue }
      const dreId = vinc.linha_dre_id
      if (!porDre.has(dreId)) porDre.set(dreId, new Map())
      const g = porDre.get(dreId)
      if (!g.has(vinc.codigo)) g.set(vinc.codigo, { conta: vinc, valores: zeros(), real: zeros(), subs: new Map() })
      const gv = g.get(vinc.codigo)
      somaEm(gv.valores, l.valores); somaEm(gv.real, l.real)
      if (!gv.subs.has(l.conta.codigo)) gv.subs.set(l.conta.codigo, { conta: l.conta, valores: zeros(), real: zeros(), linhas: [] })
      const sub = gv.subs.get(l.conta.codigo)
      somaEm(sub.valores, l.valores); somaEm(sub.real, l.real)
      sub.linhas.push(l)
    }
    // valores de cada linha da DRE — calculados para a meta (valores) e para o real do ano anterior (real)
    const porNome = new Map()
    for (const d of ordenadas) if (d.tipo === 'A' || d.tipo === 'ST') { const k = normNome(d.descricao); if (!porNome.has(k) || d.tipo === 'ST') porNome.set(k, d) }
    const calcular = (campo) => {
      const valorDre = new Map()
      const acumulado = zeros()
      for (const d of ordenadas) {
        if (d.tipo === 'A') {
          const v = zeros()
          for (const gv of (porDre.get(d.id) || new Map()).values()) somaEm(v, gv[campo])
          somaEm(acumulado, v)
          valorDre.set(d.id, v)
        } else if (d.tipo === 'ST') valorDre.set(d.id, [...acumulado])
      }
      for (const d of ordenadas) {
        if (d.tipo !== 'PCT') continue
        const m = String(d.formula || '').match(/\(\s*(.+?)\s*\/\s*(.+?)\s*\)/)
        const num = m && porNome.get(normNome(m[1])), den = m && porNome.get(normNome(m[2]))
        valorDre.set(d.id, num && den ? valorDre.get(num.id).map((v, i) => { const b = valorDre.get(den.id)[i]; return b ? (v / b) * 100 : null }) : Array(12).fill(null))
      }
      const totalPct = (d) => {
        const m = String(d.formula || '').match(/\(\s*(.+?)\s*\/\s*(.+?)\s*\)/)
        const num = m && porNome.get(normNome(m[1])), den = m && porNome.get(normNome(m[2]))
        if (!num || !den) return null
        const a = valorDre.get(num.id).reduce((s, v) => s + v, 0), b = valorDre.get(den.id).reduce((s, v) => s + v, 0)
        return b ? (a / b) * 100 : null
      }
      return { valorDre, totalPct }
    }
    const meta = calcular('valores'), realC = calcular('real')
    const ordCentro = (a, b) => (visualPorId[a.centroId]?.descricao || '~').localeCompare(visualPorId[b.centroId]?.descricao || '~', 'pt-BR')
    const ordConta = (a, b) => a.conta.codigo.localeCompare(b.conta.codigo, 'pt-BR', { numeric: true })
    const saida = []
    const aberto = (k) => filtrandoArvore || abertas.has(k)
    const pushSubs = (gv, nivel) => {
      for (const sub of [...gv.subs.values()].sort(ordConta)) {
        if (sub.conta.codigo === gv.conta.codigo) { // vinculada direto na analítica: centros direto
          for (const l of sub.linhas.sort(ordCentro)) saida.push({ tipo: 'linha', key: l.id, linha: l, nivel })
          continue
        }
        const k = 'sub:' + sub.conta.codigo
        const unica = sub.linhas.length === 1 ? sub.linhas[0] : null
        saida.push({ tipo: 'conta', key: k, chave: k, conta: sub.conta, nivel, valores: sub.valores, total: sub.valores.reduce((s, v) => s + v, 0), real: sub.real, totalReal: sub.real.reduce((s, v) => s + v, 0), linhaUnica: unica, qtdCentros: sub.linhas.length, temFilhos: sub.linhas.length > 1, aberta: aberto(k) })
        if (!unica && aberto(k)) for (const l of sub.linhas.sort(ordCentro)) saida.push({ tipo: 'linha', key: l.id, linha: l, nivel: nivel + 1 })
      }
    }
    for (const d of ordenadas) {
      // conta / Cód. Grupo DRE selecionado: só a linha da DRE dela, a conta e a subconta (sem subtotais, % e separadores)
      const soDaConta = !!(filtroConta || filtroDre)
      if (d.tipo === 'NA') { if (!soDaConta) saida.push({ tipo: 'dre', key: 'dre:' + d.id, dre: d }); continue }
      const valores = meta.valorDre.get(d.id) || zeros()
      const real = realC.valorDre.get(d.id) || zeros()
      const grupos = [...(porDre.get(d.id) || new Map()).values()].sort(ordConta)
      // filtrando: linha A sem nada que passe no filtro não aparece
      if (filtrandoArvore && d.tipo === 'A' && !grupos.length) continue
      if (soDaConta && d.tipo !== 'A') continue
      const k = 'dre:' + d.id
      saida.push({ tipo: 'dre', key: k, dre: d, valores, real, total: d.tipo === 'PCT' ? meta.totalPct(d) : valores.reduce((s, v) => s + v, 0), totalReal: d.tipo === 'PCT' ? realC.totalPct(d) : real.reduce((s, v) => s + (v || 0), 0), temFilhos: grupos.length > 0, aberta: aberto(k) })
      if (!grupos.length || !aberto(k)) continue
      for (const gv of grupos) {
        const kv = 'vinc:' + gv.conta.codigo
        saida.push({ tipo: 'conta', key: kv, chave: kv, conta: gv.conta, nivel: 1, valores: gv.valores, total: gv.valores.reduce((s, v) => s + v, 0), real: gv.real, totalReal: gv.real.reduce((s, v) => s + v, 0), linhaUnica: null, qtdCentros: 0, temFilhos: true, aberta: aberto(kv) })
        if (aberto(kv)) pushSubs(gv, 2)
      }
    }
    if (semDre.length) {
      const valores = zeros(), real = zeros(); semDre.forEach(l => { somaEm(valores, l.valores); somaEm(real, l.real) })
      const k = 'dre:__sem'
      saida.push({ tipo: 'semdre', key: k, valores, real, total: valores.reduce((s, v) => s + v, 0), totalReal: real.reduce((s, v) => s + v, 0), aberta: aberto(k), qtd: semDre.length })
      if (aberto(k)) for (const l of [...semDre].sort((a, b) => a.conta_codigo.localeCompare(b.conta_codigo, 'pt-BR', { numeric: true }))) saida.push({ tipo: 'linha', key: l.id, linha: l, nivel: 1, mostrarConta: true })
    }
    return saida
  }

  const arvore = useMemo(() => {
    if (exibicao === 'lista') return []
    if (exibicao === 'dre') return montarModeloDre()
    const soma = new Map() // contaId → 12 meses (própria + descendentes)
    const somar = (id, valores) => {
      if (!soma.has(id)) soma.set(id, Array(12).fill(0))
      const a = soma.get(id)
      valores.forEach((v, i) => { a[i] += v })
    }
    const foraDoPlano = []
    const porConta = new Map()
    for (const l of visiveis) {
      if (!l.conta) { foraDoPlano.push(l); continue }
      if (!porConta.has(l.conta.id)) porConta.set(l.conta.id, [])
      porConta.get(l.conta.id).push(l)
      let atual = l.conta
      for (let i = 0; atual && i < 30; i++) { somar(atual.id, l.valores); atual = atual.conta_pai_id ? contaPorId.get(atual.conta_pai_id) : null }
    }
    for (const lista of porConta.values()) lista.sort((a, b) => (visualPorId[a.centroId]?.descricao || '~').localeCompare(visualPorId[b.centroId]?.descricao || '~', 'pt-BR'))
    const mostrarTodas = exibicao === 'todas' && !filtrandoArvore
    const saida = []
    // Modo Conta Orçada: só as contas usadas no orçamento, uma linha por conta × centro, sem agrupar:
    // Cód. Grupo DRE | Conta | Centro de Resultado | meses. Ordem: conta, depois centro.
    if (exibicao === 'orcadas') {
      const todas = [...[...porConta.values()].flat(), ...foraDoPlano].sort((a, b) =>
        a.conta_codigo.localeCompare(b.conta_codigo, 'pt-BR', { numeric: true }) ||
        (visualPorId[a.centroId]?.descricao || '~').localeCompare(visualPorId[b.centroId]?.descricao || '~', 'pt-BR'))
      for (const l of todas) saida.push({ tipo: 'linha', key: l.id, linha: l, nivel: 0, mostrarConta: true })
      return saida
    }
    const visitar = (paiId, nivel, escondido) => {
      for (const c of filhosDe.get(paiId) || []) {
        const temValor = soma.has(c.id)
        if (!mostrarTodas && !temValor) continue
        const valores = soma.get(c.id) || Array(12).fill(0)
        const proprias = porConta.get(c.id) || []
        const temFilhos = (filhosDe.get(c.id) || []).some(x => mostrarTodas || soma.has(x.id)) || proprias.length > 1
        const aberta = filtrandoArvore || abertas.has(c.id)
        if (!escondido) {
          saida.push({ tipo: 'conta', key: c.id, conta: c, nivel, valores, total: valores.reduce((s, v) => s + v, 0), linhaUnica: proprias.length === 1 ? proprias[0] : null, qtdCentros: proprias.length, temFilhos, aberta })
          if (proprias.length > 1 && aberta) for (const l of proprias) saida.push({ tipo: 'linha', key: l.id, linha: l, nivel: nivel + 1 })
        }
        visitar(c.id, nivel + 1, escondido || !aberta)
      }
    }
    visitar(null, 0, false)
    if (foraDoPlano.length) {
      const valores = Array(12).fill(0)
      foraDoPlano.forEach(l => l.valores.forEach((v, i) => { valores[i] += v }))
      const aberta = filtrandoArvore || abertas.has('__fora')
      saida.push({ tipo: 'fora', key: '__fora', nivel: 0, valores, total: valores.reduce((s, v) => s + v, 0), aberta, qtd: foraDoPlano.length })
      if (aberta) for (const l of foraDoPlano) saida.push({ tipo: 'linha', key: l.id, linha: l, nivel: 1 })
    }
    return saida
  }, [exibicao, visiveis, contaPorId, filhosDe, abertas, filtrandoArvore, filtroConta, filtroDre, visualPorId, linhasDre]) // eslint-disable-line react-hooks/exhaustive-deps
  const alternarConta = (id) => setAbertas(a => { const n = new Set(a); n.has(id) ? n.delete(id) : n.add(id); return n })
  const expandirTudo = () => setAbertas(new Set([...contas.flatMap(c => [c.id, 'vinc:' + c.codigo, 'sub:' + c.codigo]), ...linhasDre.map(d => 'dre:' + d.id), 'dre:__sem', '__fora']))
  const retrairTudo = () => setAbertas(new Set())
  // Modo DRE sempre abre recolhido (só as linhas da DRE): ao trocar de empresa, ano ou modo.
  // (não depende de "contas": recarregar depois de salvar não fecha a árvore)
  useEffect(() => { setAbertas(new Set()) }, [empresaIds.join(','), ano, exibicao]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Editar / Salvar ───────────────────────────────────────────────────────
  // Editar: toda célula da Meta vira campo (Tab passa para a próxima). Salvar grava tudo de uma vez; Cancelar descarta.
  // O que foi digitado fica num ref (não redesenha a tabela a cada tecla).
  const [modoEdicao, setModoEdicao] = useState(false)
  const [soMeta, setSoMeta] = useState(false) // flag "Somente meta"
  const [abaPlan, setAbaPlan] = useState('orcamento') // orcamento | resumo
  const [telaCheia, setTelaCheia] = useState(false) // tabela do Orçamento em tela inteira
  useEffect(() => {
    if (!telaCheia) return
    const tecla = (e) => { if (e.key === 'Escape' && !document.querySelector('[role="dialog"]')) setTelaCheia(false) }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [telaCheia])
  useEffect(() => { if (abaPlan !== 'orcamento') setTelaCheia(false) }, [abaPlan])
  // Resumo (gráficos): linhas da DRE mês a mês — Real do ano anterior × Meta do ano (todas as contas, sem os filtros da tela).
  // Mesma regra do Orçamento: A = contas vinculadas; ST = acumulado das A acima; PCT = fórmula "(X / Y) * 100".
  const resumoDre = useMemo(() => {
    const ordenadas = [...linhasDre].filter(d => d.ativo !== false).sort((a, b) => a.ordem - b.ordem)
    const somaA = new Map() // dreId → { meta: [12], real: [12] }
    for (const l of montadas) {
      let v = l.conta
      for (let i = 0; v && i < 30 && !(v.linha_dre_id && drePorId[v.linha_dre_id]); i++) v = v.conta_pai_id ? contaPorId.get(v.conta_pai_id) : null
      if (!v) continue
      if (!somaA.has(v.linha_dre_id)) somaA.set(v.linha_dre_id, { meta: zeros(), real: zeros() })
      const a = somaA.get(v.linha_dre_id)
      l.valores.forEach((x, i) => { a.meta[i] += x || 0 })
      ;(l.real || []).forEach((x, i) => { a.real[i] += x || 0 })
    }
    const val = new Map()
    const acc = { meta: zeros(), real: zeros() }
    for (const d of ordenadas) {
      if (d.tipo === 'A') {
        const a = somaA.get(d.id) || { meta: zeros(), real: zeros() }
        a.meta.forEach((x, i) => { acc.meta[i] += x }); a.real.forEach((x, i) => { acc.real[i] += x })
        val.set(d.id, { meta: a.meta, real: a.real })
      } else if (d.tipo === 'ST') val.set(d.id, { meta: [...acc.meta], real: [...acc.real] })
    }
    const soma = (arr) => arr.reduce((t, x) => t + (x || 0), 0)
    const porNome = new Map()
    for (const d of ordenadas) if (d.tipo === 'A' || d.tipo === 'ST') { const k = normNome(d.descricao); if (!porNome.has(k) || d.tipo === 'ST') porNome.set(k, d) }
    const saida = {}
    for (const d of ordenadas) {
      if (d.tipo === 'A' || d.tipo === 'ST') { const v = val.get(d.id); saida[d.codigo_grupo] = { ...v, totalMeta: soma(v.meta), totalReal: soma(v.real) }; continue }
      if (d.tipo !== 'PCT') continue
      const m = String(d.formula || '').match(/\(\s*(.+?)\s*\/\s*(.+?)\s*\)/)
      const num = m && porNome.get(normNome(m[1])), den = m && porNome.get(normNome(m[2]))
      if (!num || !den) continue
      const N = val.get(num.id), D = val.get(den.id)
      const mes = (c) => N[c].map((x, i) => (D[c][i] ? (x / D[c][i]) * 100 : null))
      const tot = (c) => (soma(D[c]) ? (soma(N[c]) / soma(D[c])) * 100 : null)
      saida[d.codigo_grupo] = { meta: mes('meta'), real: mes('real'), totalMeta: tot('meta'), totalReal: tot('real') }
    }
    return saida
  }, [montadas, linhasDre, drePorId, contaPorId]) // eslint-disable-line react-hooks/exhaustive-deps
  // ── Exportar o Orçamento (Excel) no modelo da tela (17/12/2026) ─────────────
  // Orçamento: exatamente as linhas visíveis (filtros, linhas abertas/recolhidas, Modo conta orçada, Somente meta).
  // Resumo: as linhas da DRE (Meta do ano × Real do ano anterior).
  const exportarOrcamentoExcel = async () => {
    const XLSX = await import('xlsx')
    const sufAno = String(ano).slice(2)
    const cab = ['Cód. Grupo DRE', 'Conta', 'Descrição', 'Centro de Resultado', 'Linha', ...MESES.map(m => `${m}/${sufAno}`), 'Total']
    const aoa = [cab]
    const dreTxt = (d) => d ? `${d.codigo_grupo ?? ''} · ${d.descricao}` : ''
    const num = (v) => (v == null || !Number.isFinite(v) ? null : v)
    const add = (dre, conta, desc, centro, valores, real, total, totalReal) => {
      aoa.push([dre, conta, desc, centro, `Meta ${ano}`, ...(valores || zeros()).map(num), num(total)])
      if (!soMeta && real) aoa.push([dre, conta, desc, centro, `Real ${ano - 1}`, ...real.map(num), num(totalReal)])
    }
    if (abaPlan === 'resumo') {
      for (const d of [...linhasDre].filter(x => x.ativo !== false).sort((a, b) => a.ordem - b.ordem)) {
        const v = resumoDre[d.codigo_grupo]
        if (!v) continue
        add(dreTxt(d), '', '', '', v.meta, v.real, v.totalMeta, v.totalReal)
      }
    } else {
      const recuo = (n) => '   '.repeat(n || 0)
      for (const r of arvore) {
        if (r.tipo === 'dre') { if (r.dre.tipo !== 'NA') add(dreTxt(r.dre), '', '', '', r.valores, r.real, r.total, r.totalReal) }
        else if (r.tipo === 'semdre') add('Sem Cód. Grupo DRE', '', '', '', r.valores, r.real, r.total, r.totalReal)
        else if (r.tipo === 'fora') add('', '', 'Fora do Plano de Contas', '', r.valores, null, r.total, null)
        else if (r.tipo === 'conta') {
          const u = r.linhaUnica
          add('', recuo(r.nivel) + r.conta.codigo, r.conta.descricao, u ? (visualPorId[u.centroId]?.descricao || 'Sem centro') : r.qtdCentros > 1 ? `${r.qtdCentros} centros` : '', r.valores, r.real, r.total, r.totalReal)
        } else if (r.tipo === 'linha') {
          const l = r.linha
          add(exibicao === 'dre' ? '' : dreTxt(l.dre), recuo(r.nivel) + l.conta_codigo, l.conta?.descricao || l.conta_descricao || '', visualPorId[l.centroId]?.descricao || 'Sem centro', l.valores, l.real, l.total, l.totalReal)
        }
      }
      add('Total', '', '', '', totaisMes, totaisReal, totalGeral, totalGeralReal)
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    ws['!cols'] = [{ wch: 34 }, { wch: 22 }, { wch: 40 }, { wch: 26 }, { wch: 11 }, ...MESES.map(() => ({ wch: 13 })), { wch: 15 }]
    for (let r = 1; r < aoa.length; r++) for (let c = 5; c < cab.length; c++) { const cel = ws[XLSX.utils.encode_cell({ r, c })]; if (cel) cel.z = '#,##0.00;[Red]-#,##0.00' }
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 1, c: cab.length - 1 } }) }
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, abaPlan === 'resumo' ? 'Resumo Orçamento' : 'Orçamento')
    const nomes = empresaIds.length === 1 ? nomeEmpresa(empresasTodas.find(e => e.id === empresaIds[0])) : `${empresaIds.length} empresas`
    const arquivo = `Orcamento ${ano} - ${abaPlan === 'resumo' ? 'Resumo' : exibicao === 'orcadas' ? 'Contas orcadas' : 'Modelo DRE'} - ${nomes}`.replace(/[\\/:*?"<>|]/g, '-')
    XLSX.writeFile(wb, `${arquivo}.xlsx`, { compression: true })
  }
  const canExportarOrc = hasActionOrDefault(MENU, 'exportar')
  // "Incluir conta no orçamento" clicado na engrenagem da DRE (de qualquer aba): abre assim que a empresa estiver pronta.
  const sinalVisto = useRef(0)
  useEffect(() => {
    if (sinalIncluir > sinalVisto.current && canIncluir && empresaId && !variasEmpresas) { sinalVisto.current = sinalIncluir; setIncluirAberto(true) }
  }, [sinalIncluir, empresaId, variasEmpresas, canIncluir])
  // A DRE (engrenagem do cabeçalho) chama estas ações do Orçamento.
  if (acoesRef) acoesRef.current = {
    incluir: canIncluir && empresaId && !variasEmpresas ? () => setIncluirAberto(true) : null,
    exportar: canExportarOrc && empresaIds.length && !carregando && !carregandoEmpresa ? exportarOrcamentoExcel : null,
  }

  useEffect(() => { modoRef.current = modoEdicao }, [modoEdicao])
  // fechar/atualizar a aba do navegador com valores não salvos: o navegador pergunta antes
  useEffect(() => {
    if (!modoEdicao) return
    const aviso = (e) => { if (rascunho.current.size) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [modoEdicao])
  // trocar empresa ou ano no meio da edição: confirma antes de descartar o que foi digitado
  const podeSairDaEdicao = async () => !modoEdicao || !rascunho.current.size || await confirmar('Há valores digitados e não salvos. Trocar e descartar?')
  const [salvandoTudo, setSalvandoTudo] = useState(false)
  const rascunho = useRef(new Map()) // `${linhaId}|${mes}` → texto digitado
  const [qtdAlteradas, setQtdAlteradas] = useState(0)
  useEffect(() => { setModoEdicao(false); rascunho.current = new Map(); setQtdAlteradas(0) }, [empresaIds.join(','), ano]) // eslint-disable-line react-hooks/exhaustive-deps
  const iniciarEdicao = () => { rascunho.current = new Map(); setQtdAlteradas(0); setEditando(null); setModoEdicao(true) }
  const cancelarEdicao = async () => {
    if (rascunho.current.size && !await confirmar('Descartar os valores digitados e não salvar?')) return
    rascunho.current = new Map(); setQtdAlteradas(0); setModoEdicao(false)
    if (recarregarDepois.current) { recarregarDepois.current = false; carregarEmpresa() }
  }
  const salvarTudo = async () => {
    const porLinha = new Map() // linhaId → { linha, mapa }
    for (const [k, texto] of rascunho.current) {
      const i = k.lastIndexOf('|')
      const linhaId = k.slice(0, i), mes = Number(k.slice(i + 1))
      const linha = montadas.find(l => l.id === linhaId)
      if (!linha) continue
      const valor = lerNumero(texto)
      if (Number.isNaN(valor)) { setErro(`Valor inválido em ${linha.conta_codigo} (${MESES[mes]}): "${texto}"`); return }
      if (valor === (linha.valores[mes] || 0)) continue
      if (!porLinha.has(linhaId)) porLinha.set(linhaId, { linha, mapa: {} })
      porLinha.get(linhaId).mapa[competencia(ano, mes)] = valor
    }
    if (!porLinha.size) { rascunho.current = new Map(); setQtdAlteradas(0); setModoEdicao(false); return }
    // meta nova precisa de Centro de Resultado escolhido
    const semCentroNovas = [...porLinha.values()].filter(({ linha, mapa }) => linha.virtual && !linha.centroId && Object.values(mapa).some(v => v))
    if (semCentroNovas.length) {
      setErro(`Defina o Centro de Resultado antes de salvar: ${semCentroNovas.slice(0, 5).map(x => x.linha.conta_codigo).join(', ')}${semCentroNovas.length > 5 ? ` e mais ${semCentroNovas.length - 5}` : ''}.`)
      return
    }
    setSalvandoTudo(true); setErro(null)
    try {
      for (const { linha, mapa } of porLinha.values()) {
        if (linha.virtual) {
          if (Object.values(mapa).some(v => v)) await apiService.incluirCtbOrcamentoLinha({ empresaId: linha.empresa_id, conta: linha.conta, crVisual: visualPorId[linha.centroId] || null, valores: mapa }, userNome)
        } else await apiService.salvarCtbOrcamentoValoresLinha(linha.id, mapa, userNome)
      }
      onAlterou?.()
      rascunho.current = new Map(); setQtdAlteradas(0); setModoEdicao(false)
      recarregarDepois.current = false
      await carregarEmpresa()
    } catch (err) {
      setErro('Erro ao salvar: ' + (err.message || String(err)))
    } finally {
      setSalvandoTudo(false)
    }
  }

  // Grava um mês (valor vazio/zero apaga o mês). Atualiza só o estado local.
  const salvarCelula = async () => {
    if (!editando) return
    const { linhaId, mes, texto } = editando
    const linha = montadas.find(l => l.id === linhaId)
    const valor = lerNumero(texto)
    setEditando(null)
    if (Number.isNaN(valor) || !linha || valor === linha.valores[mes]) return
    setSalvandoCel(`${linhaId}|${mes}`)
    try {
      const comp = competencia(ano, mes)
      if (linha.virtual) {
        if (!valor) return
        const crVisual = visualPorId[linha.centroId] || null
        const { linhaId: novoId } = await apiService.incluirCtbOrcamentoLinha({ empresaId: linha.empresa_id, conta: linha.conta, crVisual, valores: { [comp]: valor } }, userNome)
        onAlterou?.()
        // Sem recarregar a tela (não fecha a árvore nem perde a célula seguinte): a linha "sem meta" vira linha gravada no estado local.
        const valorGravado = { competencia: comp, valor }
        setLinhas(ls => ls.some(l => l.id === novoId)
          ? ls.map(l => l.id !== novoId ? l : { ...l, ctb_orcamento_valores: [...(l.ctb_orcamento_valores || []).filter(v => v.competencia !== comp), valorGravado] })
          : [...ls, {
            id: novoId, empresa_id: linha.empresa_id, conta_id: linha.conta.id, conta_codigo: linha.conta.codigo, conta_descricao: linha.conta.descricao,
            cr_visual_id: crVisual?.id || null, centro_texto: crVisual?.descricao || '', ctb_orcamento_valores: [valorGravado],
          }])
        // se já clicou em outro mês da mesma linha, a edição segue na linha gravada
        setEditando(e => e?.linhaId === linhaId ? { ...e, linhaId: novoId } : e)
        return
      }
      const gravado = await apiService.salvarCtbOrcamentoValor(linhaId, comp, valor, userNome)
      onAlterou?.()
      setLinhas(ls => ls.map(l => {
        if (l.id !== linhaId) return l
        const outros = (l.ctb_orcamento_valores || []).filter(v => v.competencia !== comp)
        return { ...l, ctb_orcamento_valores: gravado ? [...outros, gravado] : outros }
      }))
    } catch (err) {
      setErro('Erro ao gravar o valor: ' + (err.message || String(err)))
    } finally {
      setSalvandoCel(null)
    }
  }


  // Centro de Resultado é sempre da linha do orçamento (a mesma conta pode ter vários centros, uma linha cada).
  const abrirCentro = (linha) => setModalCentro({ linha, crVisualId: linha.centroId || '', salvando: false, erro: null })
  const salvarCentro = async () => {
    const { linha, crVisualId } = modalCentro
    if (!crVisualId) { setModalCentro(m => ({ ...m, erro: 'Escolha o Centro de Resultado.' })); return }
    if (linha.virtual) {
      setCentroVirtual(m => new Map(m).set(linha.id, crVisualId))
      setModalCentro(null)
      return
    }
    setModalCentro(m => ({ ...m, salvando: true, erro: null }))
    try {
      await apiService.definirCrVisualLinhaOrcamento(linha.id, crVisualId)
      onAlterou?.()
      setLinhas(ls => ls.map(l => l.id === linha.id ? { ...l, cr_visual_id: crVisualId } : l))
      setModalCentro(null)
    } catch (err) {
      setModalCentro(m => ({ ...m, salvando: false, erro: err.message || String(err) }))
    }
  }

  const rotuloDre = (d) => d ? `${d.codigo_grupo} · ${d.descricao}` : <span className="text-slate-300">—</span>
  const textoConta = (l) => (
    <>
      <span className="font-mono text-slate-500 mr-1">{l.conta_codigo} -</span>
      <span className={l.conta ? '' : 'text-red-600'}>{l.conta?.descricao || l.conta_descricao}</span>
      {!l.conta && <span className="ml-1 text-[10px] font-bold text-red-600">(fora do Plano)</span>}
    </>
  )
  // Excluir contas do orçamento (28/12/2026, ação própria "excluir" no Grupo de Acessos): marca uma ou mais linhas
  // na coluna antes do Cód. Grupo DRE e clica em Excluir. Só com uma empresa e fora do Modo Edição.
  // - linha com meta: apaga os meses do ano (empresa × conta × centro);
  // - toda linha excluída fica marcada no ano (ctb_orcamento_ocultas) para não voltar como "sem meta" (real do ano
  //   anterior). Volta a aparecer se a conta receber meta pelo Incluir Conta.
  const [selecionadas, setSelecionadas] = useState(() => new Map()) // id da linha → linha
  const [excluindo, setExcluindo] = useState(false)
  useEffect(() => { setSelecionadas(new Map()) }, [empresaIds.join(','), ano, modoEdicao]) // eslint-disable-line react-hooks/exhaustive-deps
  const mostraSelecao = canExcluir && !variasEmpresas && !modoEdicao // coluna de seleção, antes do Cód. Grupo DRE
  const podeSelecionar = (l) => !!l && !l.agregada && !!l.conta_id
  const alternarSelecao = (l) => setSelecionadas(s => { const n = new Map(s); n.has(l.id) ? n.delete(l.id) : n.set(l.id, l); return n })
  const caixaSelecao = (l) => mostraSelecao && podeSelecionar(l) && (
    <input type="checkbox" checked={selecionadas.has(l.id)} onChange={() => alternarSelecao(l)} disabled={excluindo}
      title={`Selecionar para excluir do orçamento de ${ano}`}
      className="h-3.5 w-3.5 align-middle rounded border-slate-300 text-red-600 focus:ring-0 cursor-pointer" />
  )
  // contas visíveis na tabela que podem ser marcadas (caixa do cabeçalho = selecionar todas)
  const selecionaveis = !mostraSelecao ? [] : (exibicao === 'lista' ? visiveis
    : arvore.flatMap(r => r.tipo === 'linha' ? [r.linha] : r.tipo === 'conta' && r.linhaUnica ? [r.linhaUnica] : [])).filter(podeSelecionar)
  const excluirSelecionadas = async () => {
    const lista = [...selecionadas.values()]
    if (!lista.length) return
    const comMeta = lista.filter(l => !l.virtual && !l.semMeta).length
    if (!await confirmar(`Excluir ${lista.length} conta(s) do orçamento de ${ano}?`
      + (comMeta ? ` ${comMeta} delas têm meta: os valores dos 12 meses de ${ano} serão apagados.` : '')
      + ` Elas deixam de aparecer nesta tela em ${ano}.`)) return
    setExcluindo(true); setErro(null)
    const feitas = []
    try {
      for (const l of lista) {
        if (!l.virtual) await apiService.excluirCtbOrcamentoLinhaAno(l.id, ano)
        const centroChave = l.virtual ? '' : (l.centroId || '')
        await apiService.ocultarCtbOrcamentoLinha({ empresaId: l.empresa_id, contaId: l.conta_id, centroChave, ano }, userNome)
        feitas.push({ l, chave: l.empresa_id + '|' + l.conta_id + '|' + centroChave })
      }
    } catch (err) {
      setErro('Erro ao excluir: ' + (err.message || String(err)) + (feitas.length ? ` (${feitas.length} de ${lista.length} já excluída(s))` : ''))
    } finally {
      if (feitas.length) {
        const ids = new Set(feitas.filter(f => !f.l.virtual).map(f => f.l.id))
        setLinhas(ls => ls.map(x => ids.has(x.id) ? { ...x, ctb_orcamento_valores: [] } : x))
        setOcultas(s => { const n = new Set(s); feitas.forEach(f => n.add(f.chave)); return n })
        setSelecionadas(s => { const n = new Map(s); feitas.forEach(f => n.delete(f.l.id)); return n })
        if (ids.size) onAlterou?.()
      }
      setExcluindo(false)
    }
  }
  const celulaCentro = (l) => l.agregada ? (
    l.centroId ? <span className="font-semibold text-violet-700">{visualPorId[l.centroId]?.descricao}</span> : <span className="text-amber-600 font-semibold">Sem centro</span>
  ) : l.centroId ? (
    <button type="button" disabled={!canCentro} onClick={() => abrirCentro(l)} title={l.centroDaConta ? 'Centro padrão da conta (Plano de Contas)' : 'Centro da linha do orçamento'}
      className="inline-flex items-center gap-1 font-semibold text-violet-700 hover:underline disabled:no-underline disabled:cursor-default">
      {visualPorId[l.centroId]?.descricao}
      {l.centroDaConta && <Link2 className="h-3 w-3 text-slate-400" />}
    </button>
  ) : canCentro ? (
    <button type="button" onClick={() => abrirCentro(l)} className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-300 bg-amber-50 text-amber-700 font-bold hover:bg-amber-100">
      <Target className="h-3 w-3" /> Definir centro
    </button>
  ) : <span className="text-amber-600 font-semibold">Sem centro</span>
  // linha = linha do orçamento editável; sem linha (sintética, conta com vários centros) só mostra a soma.
  const celulasValores = (valores, linhaOrig) => valores.map((v, m) => {
    const linha = linhaOrig?.agregada ? null : linhaOrig
    if (!linha) return <td key={m} className={`p-2 text-right whitespace-nowrap font-semibold ${v < 0 ? 'text-red-600' : 'text-slate-700'}`} title={v ? fmtCompleto(v) : ''}>{fmt(v)}</td>
    const ed = editando?.linhaId === linha.id && editando?.mes === m
    const gravando = salvandoCel === `${linha.id}|${m}`
    if (modoEdicao) {
      const k = `${linha.id}|${m}`
      return (
        <td key={m} className="px-0.5 py-0.5">
          <input defaultValue={rascunho.current.get(k) ?? valorParaEdicao(v)} disabled={salvandoTudo} inputMode="decimal"
            onChange={e => { const antes = rascunho.current.size; rascunho.current.set(k, aplicarMascara(e.target)); if (rascunho.current.size !== antes) setQtdAlteradas(rascunho.current.size) }}
            onFocus={e => e.target.select()}
            className="w-full min-w-[64px] text-right text-[11px] px-1 py-1 border border-slate-300 rounded bg-amber-50/40 outline-none focus:border-blue-500 focus:bg-white" />
        </td>
      )
    }
    // fora do modo Editar: só leitura (o preenchimento é pelo botão Editar)
    if (!ed && !gravando) return <td key={m} className={`p-2 text-right whitespace-nowrap ${v < 0 ? 'text-red-600' : ''}`} title={v ? fmtCompleto(v) : ''}>{fmt(v)}</td>
    return (
      <td key={m} className={`p-0 text-right whitespace-nowrap ${v < 0 ? 'text-red-600' : ''}`} title={v ? fmtCompleto(v) : ''}>
        {ed ? (
          <input autoFocus value={editando.texto} inputMode="decimal" onChange={e => { const t = mascaraMilhar(e.target.value); setEditando(x => ({ ...x, texto: t })) }}
            onBlur={salvarCelula} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditando(null) }}
            className="w-24 text-right text-[11px] px-1 py-1 border border-blue-400 rounded outline-none" />
        ) : (
          <button type="button" disabled={!canEdit || gravando}
            onClick={() => setEditando({ linhaId: linha.id, mes: m, texto: valorParaEdicao(v) })}
            className="w-full px-2 py-1.5 text-right hover:bg-blue-50 disabled:hover:bg-transparent disabled:cursor-default">
            {gravando ? <Loader2 className="h-3 w-3 animate-spin inline" /> : fmt(v)}
          </button>
        )}
      </td>
    )
  })
  // Uma linha da tabela vira três: Real do ano anterior (só leitura) / Meta (editável) / Var. %.
  // info(rowSpan) = as 3 primeiras células (Cód. Grupo DRE, Conta, Centro) que ocupam as três linhas.
  const trio = ({ key, classe = '', info, valores, real, linha, total, totalReal, pct = false }) => {
    const fmtPct = (v) => v == null ? '' : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'
    const celReal = (v, i) => <td key={i} className="px-2 py-1 text-right whitespace-nowrap text-slate-400" title={v ? fmtCompleto(v) : ''}>{pct ? fmtPct(v) : fmt(v)}</td>
    const celVar = (meta, rl, i) => {
      if (pct) { const d = meta != null && rl != null ? meta - rl : null; return <td key={i} className={`px-2 py-0.5 text-right whitespace-nowrap text-[10px] font-semibold ${d == null ? '' : d >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{d == null ? '' : (d > 0 ? '+' : '') + d.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' p.p.'}</td> }
      const v = meta ? variacao(meta, rl) : null
      return <td key={i} className={`px-2 py-0.5 text-right whitespace-nowrap text-[10px] font-semibold ${v == null ? '' : v >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{fmtVar(v)}</td>
    }
    const r = real || zeros()
    // coluna de seleção para excluir (antes do Cód. Grupo DRE): só na linha de conta do orçamento
    const lixeira = (rs) => mostraSelecao && <td rowSpan={rs} className="pl-2 pr-0 py-1 align-top text-center">{caixaSelecao(linha)}</td>
    // flag "Somente meta": só a linha da Meta (sem Real do ano anterior e sem Var. %)
    if (soMeta) return [
      <tr key={key + ':m'} className={`${classe} border-y border-slate-200`}>
        {lixeira(1)}{info(1)}
        <td className="px-2 py-1 whitespace-nowrap text-[10px] font-bold text-indigo-700">Meta {ano}</td>
        {pct ? valores.map((v, m) => <td key={m} className="p-2 text-right whitespace-nowrap font-semibold text-amber-700">{fmtPct(v)}</td>) : celulasValores(valores, linha)}
        {pct ? <td className="p-2 text-right whitespace-nowrap font-bold text-amber-700">{fmtPct(total)}</td> : celulaTotal(total, true)}
      </tr>,
    ]
    return [
      <tr key={key + ':r'} className={`${classe} border-t border-slate-200`}>
        {lixeira(3)}{info(3)}
        <td className="px-2 py-1 whitespace-nowrap text-[10px] font-semibold text-slate-400">Real {ano - 1}</td>
        {r.map((v, i) => celReal(v, i))}
        <td className="px-2 py-1 text-right whitespace-nowrap text-slate-400 font-semibold">{pct ? fmtPct(totalReal) : fmt(totalReal)}</td>
      </tr>,
      <tr key={key + ':m'} className={classe}>
        <td className="px-2 py-1 whitespace-nowrap text-[10px] font-bold text-indigo-700">Meta {ano}</td>
        {pct ? valores.map((v, m) => <td key={m} className="p-2 text-right whitespace-nowrap font-semibold text-amber-700">{fmtPct(v)}</td>) : celulasValores(valores, linha)}
        {pct ? <td className="p-2 text-right whitespace-nowrap font-bold text-amber-700">{fmtPct(total)}</td> : celulaTotal(total, true)}
      </tr>,
      <tr key={key + ':v'} className={`${classe} border-b border-slate-200`}>
        <td className="px-2 py-0.5 whitespace-nowrap text-[10px] text-slate-400">Var. %</td>
        {valores.map((v, i) => celVar(v, r[i], i))}
        {celVar(total, totalReal, 'T')}
      </tr>,
    ]
  }
  const celulaTotal = (total, forte) => <td className={`p-2 text-right whitespace-nowrap ${forte ? 'font-bold' : ''} ${total < 0 ? 'text-red-600' : 'text-slate-800'}`} title={fmtCompleto(total)}>{fmt(total)}</td>

  // Ano (o orçamento é do ano inteiro) e engrenagem de ações — na própria tela ou no cabeçalho da DRE (slotCabecalho).
  const seletorAno = (
    <select value={ano} onChange={async e => { const novo = Number(e.target.value); if (await podeSairDaEdicao()) setAno(novo) }}
      className={slotCabecalho ? 'text-xs font-medium px-2 py-0 h-[34px] rounded-md bg-white border border-slate-200 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/40' : `${INPUT.replace('w-full ', '')} w-auto pr-7`}>
      {(anos.length ? anos : [ano]).map(a => <option key={a} value={a}>{a}</option>)}
    </select>
  )
  const engrenagem = (
    <div className="relative self-end">
      <button type="button" onClick={() => setMenuAtalhos(v => !v)} title="Ações"
        className={`flex items-center justify-center ${slotAcoes ? 'h-9 w-9 shadow-sm' : 'h-8 w-8'} rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-50`}>
        <Settings className="h-4 w-4" />
      </button>
      {menuAtalhos && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setMenuAtalhos(false)} />
          <div className="absolute right-0 mt-1 z-40 w-48 bg-white border border-slate-200 rounded-lg shadow-lg p-1">
            <button type="button" onClick={() => { setMenuAtalhos(false); setIncluirAberto(true) }}
              className="w-full flex items-center gap-2 px-2 py-2 rounded-md text-xs font-semibold text-slate-700 hover:bg-slate-100">
              <Plus className="h-3.5 w-3.5" /> Incluir conta no orçamento
            </button>
          </div>
        </>
      )}
    </div>
  )

  return (
    <div className={embutido ? 'space-y-4' : 'p-6 space-y-4 max-w-[1800px]'}>
      {/* Linha do título: Planejamento à esquerda e Incluir Conta no canto direito. Abaixo, à direita: empresa, ano e atalhos. */}
      {/* Dentro da DRE (ano/engrenagem vão por portal para o cabeçalho) esta faixa fica vazia: escondida para não abrir espaço abaixo das abas */}
      <div hidden={!!(embutido && slotCabecalho)} className={`${embutido ? '' : 'border-b border-slate-200 pb-4'} space-y-3`}>
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center gap-4">
          {!embutido && <h1 className="text-xl font-bold text-slate-900 tracking-tight">Planejamento</h1>}
        </div>
        {!carregando && !embutido && (
          <div className="flex items-center gap-2 ml-auto">
            <p className="text-[10px] text-slate-500 leading-tight text-right">
              Realizado atualizado em:<br /><strong className="text-slate-700">{leitura?.rodando ? `lendo Razão ${leitura.feitos}/${leitura.total || '…'}` : fmtDataHora(ultimaLeitura)}</strong>
            </p>
            <button type="button" onClick={lerRazao} disabled={leitura?.rodando}
              title="Atualizar realizado: lê os arquivos novos ou alterados do Livro Razão no SharePoint (só leitura)"
              aria-label="Atualizar realizado"
              className="flex items-center justify-center h-8 w-8 rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed">
              <RefreshCw className={`h-4 w-4 ${leitura?.rodando ? 'animate-spin' : ''}`} />
            </button>
          </div>
        )}
        {canIncluir && !slotCabecalho && engrenagem}
      </div>
        {(!externo || (!anoExt && !slotCabecalho)) && (
          <div className="flex items-center justify-end gap-3 flex-wrap">
            {!externo && <SeletorEmpresasCascata empresas={empresas} value={empresaIds} onChange={async ids => { if (await podeSairDaEdicao()) setEmpresaIds(ids) }} />}
            {!anoExt && !slotCabecalho && <>
              <span className="text-[11px] font-semibold text-slate-600">Ano</span>
              {seletorAno}
            </>}
          </div>
        )}
        {/* Dentro da DRE: Ano e engrenagem vão para o cabeçalho da página (slot no lugar do filtro Data). */}
        {slotCabecalho && createPortal(
          <>
            {!anoExt && (
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-white uppercase flex items-center gap-1"><CalendarDays className="h-3 w-3" /> Ano</label>
                {seletorAno}
              </div>
            )}
            {canIncluir && !slotAcoes && !acoesRef && engrenagem}
          </>, slotCabecalho)}
        {/* Na DRE (acoesRef) o Incluir Conta fica na engrenagem da própria DRE */}
        {slotAcoes && !acoesRef && canIncluir && createPortal(engrenagem, slotAcoes)}
      </div>

      {/* Uma aba só (tipo pasta, mesmo modelo da DRE); a flag "Modo conta orçada" troca a visão */}
      {(
        <div className="flex items-center justify-between gap-3 flex-wrap">
          {/* Resumo / Orçamento no mesmo modelo do "Modo de visualização" da DRE */}
          <div className="flex items-end gap-1 flex-wrap">
            {/* Modo de visualização com rótulo pequeno acima, como os seletores */}
            <div className="flex flex-col gap-0.5">
            <span className={ROT_SEL}>Modo de visualização</span>
            <div className="flex items-center gap-1">
            {[['resumo', 'Resumo', BarChart3], ['orcamento', 'Orçamento', Landmark]].map(([v, rot, Icone]) => (
              <button key={v} type="button" onClick={() => setAbaPlan(v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-[11px] font-semibold uppercase transition-colors ${abaPlan === v
                  ? 'bg-slate-600 border-slate-600 text-white shadow-sm'
                  : 'bg-gradient-to-b from-white to-slate-100 border-slate-300 text-slate-500 hover:text-slate-800 hover:to-slate-50'}`}>
                <Icone className="h-3.5 w-3.5" /> {rot}
              </button>
            ))}
            </div>
            </div>
            {/* Avisos ao lado do Modo de visualização (23/12/2026; antes ficavam numa linha acima) */}
            {(variasEmpresas || (abaPlan === 'orcamento' && (carregando || carregandoEmpresa || salvandoTudo))) && (
              <div className="flex items-center gap-2 flex-wrap ml-2">
                {variasEmpresas && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-amber-300 bg-amber-50 text-[11px] font-semibold text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5" /> Para editar valores, selecione uma única empresa.
                  </span>
                )}
                {abaPlan === 'orcamento' && (carregando || carregandoEmpresa) && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-blue-200 bg-blue-50 text-[11px] font-semibold text-blue-700">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Aguarde, os valores estão carregando...
                  </span>
                )}
                {abaPlan === 'orcamento' && salvandoTudo && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-700">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Aguarde, salvando os valores...
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}
      {/* Filtros do Orçamento numa linha abaixo do Modo de visualização (23/12/2026); rótulo pequeno acima de cada seletor */}
      {abaPlan === 'orcamento' && (
          // Mesmo modelo das abas DRE Gerencial / DRE Orçamentária (seletores cinza-escuros, busca escura) — 23/12/2026
          <div className="flex items-end gap-4 flex-wrap">
              <div className="flex flex-col gap-0.5">
                <span className={ROT_SEL}>Cód. Grupo DRE</span>
                <select value={filtroDre} onChange={e => setFiltroDre(e.target.value)} className={`${SELETOR_DRE} max-w-[240px]`}>
                  <option value="">Todos</option>
                  {dresUsados.map(d => <option key={d.id} value={d.id}>{d.codigo_grupo} · {d.descricao}</option>)}
                  {temSemDre && <option value="__sem">Sem Cód. Grupo DRE</option>}
                </select>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className={ROT_SEL}>Conta</span>
                <select value={filtroConta} onChange={e => setFiltroConta(e.target.value)} className={`${SELETOR_DRE} max-w-[280px]`}>
                  <option value="">Todas</option>
                  {contasUsadas.map(([cod, desc]) => <option key={cod} value={cod}>{cod} - {desc}</option>)}
                </select>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className={ROT_SEL}>Centro de Resultado</span>
                {/* um ou mais centros (22/12/2026); "Definir centro" = linhas ainda sem centro */}
                <FiltroMultiSelect placeholder="Todos" selecionados={filtroCentro} onChange={setFiltroCentro}
                  opcoes={[...(montadas.some(l => !l.centroId) ? ['__sem'] : []), ...centrosUsados.map(v => v.id)]}
                  labelFor={id => id === '__sem' ? 'Definir centro' : (visualPorId[id]?.descricao || id)}
                  classeBotao={`${SELETOR_DRE.replace('pr-8', 'pr-2')} flex items-center justify-between gap-1 text-left max-w-[260px]`} />
              </div>
              <div className="flex flex-col gap-0.5">
                <span className={ROT_SEL}>Conta Analítica</span>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-slate-300 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="BUSCA CÓDIGO OU TEXTO"
                    className="h-8 pl-8 pr-7 rounded-md border border-slate-600 bg-slate-600 text-[11px] font-semibold uppercase text-white placeholder:text-slate-300 shadow-sm focus:outline-none focus:ring-2 focus:ring-slate-300/50 w-[26rem] max-w-full" />
                  {busca && (
                    <button type="button" onClick={() => setBusca('')} title="Limpar" className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-300 hover:text-white">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
          </div>
      )}

      {(
        // Tela inteira (17/12/2026): barra (Editar, flags, alertas, Expandir/Recolher) + tabela ocupam a tela toda; Esc sai.
        // Começa depois do menu lateral (w-16 = 4rem) e só a tabela rola (lateral e de cima para baixo).
        <div className={telaCheia ? 'fixed top-0 bottom-0 right-0 left-16 z-[45] bg-white p-4 flex flex-col gap-3 overflow-hidden' : 'space-y-4'}>
          {telaCheia && (
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-2">
              <span className="text-sm font-bold text-slate-800 uppercase">Orçamento {ano}{empresaIds.length === 1 ? ` — ${nomeEmpresa(empresasTodas.find(e => e.id === empresaIds[0]))}` : ` — ${empresaIds.length} empresas`}</span>
              <button type="button" onClick={() => setTelaCheia(false)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50">
                <Minimize2 className="h-3.5 w-3.5" /> Sair da tela inteira (Esc)
              </button>
            </div>
          )}
          {/* Linha abaixo dos seletores: Editar + flags, alertas e Expandir/Recolher */}
          {abaPlan === 'orcamento' && <div className="flex items-center gap-3 flex-wrap">
          {/* Editar + flags à direita, ao lado de Expandir/Recolher (alertas ficam à esquerda) */}
          <div className="flex items-center gap-3 ml-auto order-1">
          {canEdit && empresaId && !variasEmpresas && (modoEdicao ? (
            <div className="flex items-center gap-2">
              {qtdAlteradas > 0 && <span className="text-[10px] text-amber-700 font-semibold">{qtdAlteradas} célula(s) alterada(s)</span>}
              <button type="button" onClick={cancelarEdicao} disabled={salvandoTudo}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                <X className="h-3.5 w-3.5" /> Cancelar
              </button>
              <button type="button" onClick={salvarTudo} disabled={salvandoTudo}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm disabled:opacity-60">
                {salvandoTudo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Salvar
              </button>
            </div>
          ) : (
            <button type="button" onClick={iniciarEdicao} disabled={carregando || carregandoEmpresa}
              title={carregando || carregandoEmpresa ? 'Aguarde os valores carregarem' : undefined}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-sm disabled:opacity-50 disabled:cursor-not-allowed">
              <Pencil className="h-3.5 w-3.5" /> Editar
            </button>
          ))}
          {mostraSelecao && empresaId && (
            <button type="button" onClick={excluirSelecionadas} disabled={excluindo || !selecionadas.size}
              title={selecionadas.size ? `Excluir as contas selecionadas do orçamento de ${ano}` : 'Selecione as contas na primeira coluna da tabela'}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold bg-red-600 hover:bg-red-700 text-white shadow-sm disabled:opacity-40 disabled:cursor-not-allowed">
              {excluindo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />} Excluir{selecionadas.size ? ` (${selecionadas.size})` : ''}
            </button>
          )}
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer select-none">
            <input type="checkbox" checked={exibicao === 'orcadas'} onChange={e => setExibicao(e.target.checked ? 'orcadas' : 'dre')}
              className="h-3.5 w-3.5 rounded border-slate-300 text-[#1a4d8f] focus:ring-0" />
            Modo conta orçada
          </label>
          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer select-none">
            <input type="checkbox" checked={soMeta} onChange={e => setSoMeta(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-[#1a4d8f] focus:ring-0" />
            Somente meta
          </label>
          </div>
            {semCentro.length > 0 && (
              <button type="button" onClick={() => setAlerta(a => a === 'sem_centro' ? '' : 'sem_centro')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-bold transition-colors ${alerta === 'sem_centro' ? 'bg-amber-500 border-amber-500 text-white' : 'bg-amber-50 border-amber-300 text-amber-700 hover:bg-amber-100'}`}>
                <AlertTriangle className="h-3.5 w-3.5" /> {semCentro.length} sem Centro de Resultado
              </button>
            )}
            {semConta.length > 0 && (
              <button type="button" onClick={() => setAlerta(a => a === 'sem_conta' ? '' : 'sem_conta')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-bold transition-colors ${alerta === 'sem_conta' ? 'bg-red-500 border-red-500 text-white' : 'bg-red-50 border-red-300 text-red-700 hover:bg-red-100'}`}
                title="Conta da planilha que não existe no Plano de Contas da empresa">
                <AlertTriangle className="h-3.5 w-3.5" /> {semConta.length} conta(s) fora do Plano de Contas
              </button>
            )}
            {/* Expandir / Recolher na linha dos seletores, à direita (só no Modo DRE) */}
            {exibicao === 'dre' && !filtrandoArvore && (
              <div className="flex items-center gap-1 order-2 shrink-0">
                <button type="button" onClick={expandirTudo} className="flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-slate-100">
                  <ChevronsUpDown className="h-3.5 w-3.5" /> Expandir
                </button>
                <button type="button" onClick={retrairTudo} className="flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-slate-100">
                  <ChevronsDownUp className="h-3.5 w-3.5" /> Recolher
                </button>
              </div>
            )}
            {!telaCheia && (
              <button type="button" onClick={() => setTelaCheia(true)} title="Abrir a tabela em tela inteira"
                className="order-3 flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-slate-100 shrink-0">
                <Maximize2 className="h-3.5 w-3.5" /> Tela inteira
              </button>
            )}
          </div>}

          {erro && <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700">{erro}</div>}

          {!carregando && !empresaId && <div className="text-[11px] text-slate-400">Selecione a empresa para trazer os valores.</div>}
          {abaPlan !== 'orcamento' && (carregando || carregandoEmpresa) && <div className="flex items-center gap-2 text-[11px] text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando valores...</div>}
          {abaPlan === 'resumo' ? (
            <ResumoPlanejamento dados={resumoDre} ano={ano} />
          ) : (
            <div className={`bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto ${telaCheia ? 'flex-1 min-h-0 min-w-0 overflow-scroll' : 'max-h-[calc(100vh-260px)]'}`}>
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] font-semibold uppercase tracking-wider">
                    {mostraSelecao && <th className="pl-2 pr-0 py-2 w-6 text-center">
                      <input type="checkbox" disabled={excluindo || !selecionaveis.length}
                        checked={selecionaveis.length > 0 && selecionaveis.every(l => selecionadas.has(l.id))}
                        onChange={e => setSelecionadas(s => { const n = new Map(s); selecionaveis.forEach(l => e.target.checked ? n.set(l.id, l) : n.delete(l.id)); return n })}
                        title="Selecionar todas as contas visíveis"
                        className="h-3.5 w-3.5 align-middle rounded border-slate-300 text-red-600 focus:ring-0 cursor-pointer" />
                    </th>}
                    {exibicao === 'lista' ? <>
                      <Th campo="dre">Cód. Grupo DRE</Th>
                      <Th campo="conta">Conta</Th>
                      <Th campo="centro">Centro de Resultado</Th>
                    </> : <>
                      <th className="p-2 whitespace-nowrap">Cód. Grupo DRE</th>
                      <th className="p-2 whitespace-nowrap">Conta</th>
                      <th className="p-2 whitespace-nowrap">Centro de Resultado</th>
                    </>}
                    <th className="p-2 whitespace-nowrap"></th>
                    {MESES.map(m => <th key={m} className="p-2 text-right whitespace-nowrap">{m}/{String(ano).slice(2)}</th>)}
                    <th className="p-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {visiveis.length === 0 && exibicao !== 'dre' ? (
                    <tr><td colSpan={17 + (mostraSelecao ? 1 : 0)} className="p-6 text-center text-slate-400">Nenhum orçamento {montadas.length ? 'com esse filtro' : `para ${ano}`}.</td></tr>
                  ) : exibicao === 'lista' ? visiveis.map(l => (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      {mostraSelecao && <td className="pl-2 pr-0 py-1 text-center">{caixaSelecao(l)}</td>}
                      <td className="p-2 whitespace-nowrap text-slate-500">{rotuloDre(l.dre)}</td>
                      <td className="p-2 whitespace-nowrap">{textoConta(l)}</td>
                      <td className="p-2 whitespace-nowrap">{celulaCentro(l)}</td>
                      {celulasValores(l.valores, l)}
                      {celulaTotal(l.total, true)}
                    </tr>
                  )) : arvore.map(r => {
                    if (r.tipo === 'linha') return trio({
                      key: r.key, classe: r.linha.virtual ? 'bg-sky-50/30' : 'bg-white',
                      valores: r.linha.valores, real: r.linha.real, linha: r.linha, total: r.linha.total, totalReal: r.linha.totalReal,
                      info: (rs) => <>
                        <td rowSpan={rs} className="p-2 whitespace-nowrap text-slate-500 align-top">{exibicao === 'dre' ? null : rotuloDre(r.linha.dre)}</td>
                        <td rowSpan={rs} className={`p-2 whitespace-nowrap align-top ${r.mostrarConta ? 'text-slate-700' : 'text-slate-400'}`} style={r.nivel ? { paddingLeft: 8 + r.nivel * 18 + 22 } : undefined}>
                          {r.linha.conta && !r.mostrarConta ? <span className="text-[10px]">↳ por centro</span> : textoConta(r.linha)}
                          {(r.linha.virtual || r.linha.semMeta) && <span className="ml-1 text-[9px] font-bold uppercase text-sky-600" title="Teve real no ano anterior e ainda não tem meta">sem meta</span>}
                        </td>
                        <td rowSpan={rs} className="p-2 whitespace-nowrap align-top">{celulaCentro(r.linha)}</td>
                      </>,
                    })
                    if (r.tipo === 'dre') {
                      const d = r.dre
                      if (d.tipo === 'NA') return (
                        <tr key={r.key}>{mostraSelecao && <td />}<td className="p-1.5 text-center font-mono text-slate-300">{d.codigo_grupo}</td><td className="p-1.5 text-slate-300 whitespace-nowrap" colSpan={16}>{d.descricao}</td></tr>
                      )
                      const pct = d.tipo === 'PCT'
                      const st = d.tipo === 'ST'
                      return trio({
                        key: r.key, classe: st ? 'bg-indigo-50/70' : pct ? 'bg-amber-50/40' : 'bg-slate-100/70', pct,
                        valores: r.valores, real: r.real, linha: null, total: r.total, totalReal: r.totalReal,
                        info: (rs) => <>
                          <td rowSpan={rs} className="p-2 whitespace-nowrap font-mono font-bold text-slate-600 text-center align-top">{d.codigo_grupo}</td>
                          <td rowSpan={rs} className="p-2 whitespace-nowrap font-bold text-slate-900 align-top" colSpan={2}>
                            <span className="inline-flex items-center gap-1.5">
                              {r.temFilhos ? (
                                <button type="button" onClick={() => alternarConta(r.key)} disabled={filtrandoArvore}
                                  className="p-0.5 -ml-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 disabled:hover:bg-transparent">
                                  <ChevronRight className={`h-3.5 w-3.5 transition-transform ${r.aberta ? 'rotate-90' : ''}`} />
                                </button>
                              ) : <span className="w-4 shrink-0" />}
                              {d.descricao}
                            </span>
                          </td>
                        </>,
                      })
                    }
                    if (r.tipo === 'semdre') return trio({
                      key: r.key, classe: 'bg-amber-50/60', valores: r.valores, real: r.real, linha: null, total: r.total, totalReal: r.totalReal,
                      info: (rs) => <>
                        <td rowSpan={rs} className="p-2" />
                        <td rowSpan={rs} className="p-2 whitespace-nowrap font-bold text-amber-800 align-top" colSpan={2}>
                          <button type="button" onClick={() => alternarConta(r.key)} className="inline-flex items-center gap-1.5">
                            <ChevronRight className={`h-3.5 w-3.5 transition-transform ${r.aberta ? 'rotate-90' : ''}`} />
                            Sem Cód. Grupo DRE ({r.qtd})
                          </button>
                        </td>
                      </>,
                    })
                    if (r.tipo === 'fora') return (
                      <tr key={r.key} className="bg-red-50/60">
                        {mostraSelecao && <td />}
                        <td className="p-2" />
                        <td className="p-2 whitespace-nowrap font-bold text-red-700">
                          <button type="button" onClick={() => alternarConta('__fora')} className="inline-flex items-center gap-1.5">
                            <ChevronRight className={`h-3.5 w-3.5 transition-transform ${r.aberta ? 'rotate-90' : ''}`} />
                            Fora do Plano de Contas ({r.qtd})
                          </button>
                        </td>
                        <td className="p-2" />
                        {celulasValores(r.valores, null)}
                        {celulaTotal(r.total, true)}
                      </tr>
                    )
                    const c = r.conta
                    const sintetica = c.tipo === 'SINTETICA'
                    return trio({
                      key: r.key, classe: sintetica ? 'bg-slate-50/60' : 'bg-white',
                      valores: r.valores, real: r.real, linha: r.linhaUnica, total: r.total, totalReal: r.totalReal,
                      info: (rs) => <>
                        <td rowSpan={rs} className="p-2 whitespace-nowrap text-slate-500 align-top">{exibicao === 'dre' ? null : rotuloDre(grupoDre(c))}</td>
                        <td rowSpan={rs} className={`p-2 whitespace-nowrap align-top ${sintetica ? 'font-bold text-slate-900' : ''}`}>
                          <span style={{ paddingLeft: r.nivel * 18 }} className="inline-flex items-center gap-1.5">
                            {r.temFilhos ? (
                              <button type="button" onClick={() => alternarConta(r.chave || c.id)} disabled={filtrandoArvore}
                                className="p-0.5 -ml-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 disabled:hover:bg-transparent">
                                <ChevronRight className={`h-3.5 w-3.5 transition-transform ${r.aberta ? 'rotate-90' : ''}`} />
                              </button>
                            ) : <span className="w-4 shrink-0" />}
                            {sintetica
                              ? (r.aberta ? <FolderOpen className="h-3.5 w-3.5 text-amber-500 shrink-0" /> : <FolderClosed className="h-3.5 w-3.5 text-amber-500 shrink-0" />)
                              : <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />}
                            <span><span className="font-mono text-slate-500 mr-1">{c.codigo} -</span>{c.descricao}</span>
                          </span>
                        </td>
                        <td rowSpan={rs} className="p-2 whitespace-nowrap align-top">
                          {r.linhaUnica ? celulaCentro(r.linhaUnica)
                            : r.qtdCentros > 1 ? <span className="text-slate-500">{r.qtdCentros} centros</span> : null}
                        </td>
                      </>,
                    })
                  })}
                </tbody>
                {visiveis.length > 0 && (
                  <tfoot className="sticky bottom-0">
                    {/* "Somente meta": o Total também mostra só a Meta */}
                    {!soMeta && <tr className="bg-slate-100 border-t border-slate-300 text-slate-500 font-semibold">
                      <td className="p-2" colSpan={3 + (mostraSelecao ? 1 : 0)} rowSpan={3}><span className="font-bold text-slate-800">Total</span></td>
                      <td className="px-2 py-1 text-[10px]">Real {ano - 1}</td>
                      {totaisReal.map((v, m) => <td key={m} className="px-2 py-1 text-right whitespace-nowrap" title={fmtCompleto(v)}>{fmt(v)}</td>)}
                      <td className="px-2 py-1 text-right whitespace-nowrap" title={fmtCompleto(totalGeralReal)}>{fmt(totalGeralReal)}</td>
                    </tr>}
                    <tr className={`bg-slate-100 font-bold text-slate-800 ${soMeta ? 'border-t border-slate-300' : ''}`}>
                      {soMeta && <td className="p-2" colSpan={3 + (mostraSelecao ? 1 : 0)}><span className="font-bold text-slate-800">Total</span></td>}
                      <td className="px-2 py-1 text-[10px] text-indigo-700">Meta {ano}</td>
                      {totaisMes.map((v, m) => <td key={m} className={`p-2 text-right whitespace-nowrap ${v < 0 ? 'text-red-600' : ''}`} title={fmtCompleto(v)}>{fmt(v)}</td>)}
                      <td className={`p-2 text-right whitespace-nowrap ${totalGeral < 0 ? 'text-red-600' : ''}`} title={fmtCompleto(totalGeral)}>{fmt(totalGeral)}</td>
                    </tr>
                    {!soMeta && <tr className="bg-slate-100 text-[10px] font-semibold">
                      <td className="px-2 py-0.5 text-slate-500">Var. %</td>
                      {totaisMes.map((v, m) => { const x = v ? variacao(v, totaisReal[m]) : null; return <td key={m} className={`px-2 py-0.5 text-right ${x == null ? '' : x >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{fmtVar(x)}</td> })}
                      {(() => { const x = totalGeral ? variacao(totalGeral, totalGeralReal) : null; return <td className={`px-2 py-0.5 text-right ${x == null ? '' : x >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{fmtVar(x)}</td> })()}
                    </tr>}
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>
      )}

      {incluirAberto && (
        <IncluirContaOrcamentoModal
          empresas={empresaIds.length ? empresas.filter(e => empresaIds.includes(e.id)) : empresas.filter(e => !e.empresa_visual)}
          empresaInicial={empresaIds.length === 1 ? empresaIds[0] : ''}
          ano={ano} crVisuais={crVisuais} usuario={userNome}
          onClose={() => setIncluirAberto(false)}
          onSaved={() => { onAlterou?.(); carregarEmpresa() }}
        />
      )}

      {modalCentro && (
        <ModalForm titulo="Centro de Resultado" icon={Target} erro={modalCentro.erro} salvando={modalCentro.salvando}
          onFechar={() => setModalCentro(null)} onSalvar={salvarCentro} largura="w-[520px]">
          <p className="text-xs text-slate-600">
            <span className="font-mono text-slate-500">{modalCentro.linha.conta_codigo}</span> — {modalCentro.linha.conta?.descricao || modalCentro.linha.conta_descricao}
          </p>
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>Centro de Resultado *</label>
            <select value={modalCentro.crVisualId} onChange={e => setModalCentro(m => ({ ...m, crVisualId: e.target.value }))} className={INPUT}>
              <option value="">Selecione</option>
              {crVisuais.filter(v => v.ativo !== false || v.id === modalCentro.crVisualId).sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR')).map(v => <option key={v.id} value={v.id}>{v.descricao}</option>)}
            </select>
          </div>
        </ModalForm>
      )}
    </div>
  )
}
