import React, { useEffect, useMemo, useState } from 'react'
import { Search, AlertTriangle, Target, Loader2, Link2, ArrowUpDown, ArrowUp, ArrowDown, ChevronRight, FolderOpen, FolderClosed, FileText, ChevronsDownUp, ChevronsUpDown, Plus } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { apiService } from '../../services/api'
import { INPUT, LABEL, ModalForm } from '../controladoria/ControladoriaNav'
import SeletorEmpresasCascata from './SeletorEmpresasCascata'
import IncluirContaOrcamentoModal from './IncluirContaOrcamentoModal'

// Gestão › Orçamentos.
// Linhas = empresa × conta × Centro de Resultado (PARA), carregadas das planilhas "Orçamentos - <Empresa>.xlsx"
// (pasta Banco de Dados - Contabilidade/2 - Orçamentos por Centro de Custo) — ctb_orcamento_linhas / _valores.
// Conta, descrição, Cód. Grupo DRE e centro vêm dos cadastros (Plano de Contas e Centro de Resultado), não do texto da planilha.
// Centro efetivo da linha = o da própria linha ou, se vazio, o padrão da conta no Plano de Contas (cr_visual_id).
// Só linhas com valor ficam no banco; valor zerado/apagado some.

const MENU = 'gestao/orcamentos'
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const nomeEmpresa = (e) => e ? (e.empresa_fantasia || e.nome_empresa) : ''
const fmt = (n) => n ? n.toLocaleString('pt-BR', { maximumFractionDigits: 0 }) : ''
const fmtCompleto = (n) => (n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const competencia = (ano, mes) => `${ano}-${String(mes + 1).padStart(2, '0')}-01`
// Aceita "1.234,56", "1234.56", "-500".
const lerNumero = (txt) => {
  const s = String(txt ?? '').trim().replace(/R\$|\s/g, '')
  if (!s) return 0
  const n = s.includes(',') ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s)
  return Number.isFinite(n) ? n : NaN
}

export default function Orcamentos() {
  const { hasActionOrDefault, userNome } = useAuth()
  const canEdit = hasActionOrDefault(MENU, 'editar')

  const [empresas, setEmpresas] = useState([])
  const [crVisuais, setCrVisuais] = useState([])
  const [linhasDre, setLinhasDre] = useState([])
  const [anos, setAnos] = useState([])
  const [empresaIds, setEmpresaIds] = useState([]) // seletor em cascata (grupo › agrupamento › empresa)
  const empresaId = empresaIds[0] || '' // há empresa selecionada?
  const variasEmpresas = empresaIds.length > 1 // várias: soma os orçamentos e bloqueia a edição
  const [ano, setAno] = useState(new Date().getFullYear())
  const [linhas, setLinhas] = useState([])
  const [contas, setContas] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [carregandoEmpresa, setCarregandoEmpresa] = useState(false)
  const [erro, setErro] = useState(null)

  const [filtroCentro, setFiltroCentro] = useState('')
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
  const [modalCentro, setModalCentro] = useState(null) // { linha, crVisualId, onde: 'CONTA' | 'LINHA', salvando, erro }

  useEffect(() => {
    (async () => {
      try {
        const [e, v, d, a] = await Promise.all([apiService.getEmpresas(), apiService.getCtbCrVisuais(), apiService.getCtbDreLinhas(), apiService.getCtbOrcamentoAnos()])
        setEmpresas(e.filter(x => x.ativo !== false).sort((x, y) => nomeEmpresa(x).localeCompare(nomeEmpresa(y), 'pt-BR')))
        setCrVisuais(v)
        setLinhasDre(d)
        setAnos(a)
        if (a.length && !a.includes(new Date().getFullYear())) setAno(a[a.length - 1])
      } catch (err) {
        setErro(err.message || String(err))
      } finally {
        setCarregando(false)
      }
    })()
  }, [])

  const carregarEmpresa = async () => {
    if (!empresaIds.length) { setLinhas([]); setContas([]); return }
    setCarregandoEmpresa(true)
    setErro(null)
    try {
      const res = await Promise.all(empresaIds.map(id => Promise.all([apiService.getCtbOrcamentoLinhas(id, ano), apiService.getCtbPlanoContas(id)])))
      setLinhas(res.flatMap(r => r[0]))
      setContas(res.flatMap(r => r[1]))
    } catch (err) {
      setErro(err.message || String(err))
    } finally {
      setCarregandoEmpresa(false)
    }
  }
  useEffect(() => { carregarEmpresa(); setAlerta(''); setFiltroCentro(''); setFiltroDre(''); setFiltroConta('') }, [empresaIds.join(','), ano]) // eslint-disable-line react-hooks/exhaustive-deps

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

  // Linhas montadas com os cadastros + valores do ano por mês.
  const montadas = useMemo(() => linhas.map(l => {
    const conta = l.conta_id ? contaPorId.get(l.conta_id) : null
    const centroId = l.cr_visual_id || conta?.cr_visual_id || null
    const valores = Array(12).fill(0)
    for (const v of l.ctb_orcamento_valores || []) valores[Number(v.competencia.slice(5, 7)) - 1] = Number(v.valor)
    return {
      ...l, conta, valores,
      total: valores.reduce((s, v) => s + v, 0),
      centroId, centroDaConta: !l.cr_visual_id && !!conta?.cr_visual_id,
      dre: conta ? grupoDre(conta) : null,
    }
  }).filter(l => l.total !== 0 || l.valores.some(v => v)), [linhas, contaPorId, drePorId]) // eslint-disable-line react-hooks/exhaustive-deps

  const semCentro = montadas.filter(l => !l.centroId)
  const semConta = montadas.filter(l => !l.conta)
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
    if (filtroCentro) lista = lista.filter(l => l.centroId === filtroCentro)
    if (filtroDre) lista = lista.filter(l => filtroDre === '__sem' ? !l.dre : l.dre?.id === filtroDre)
    if (filtroConta) lista = lista.filter(l => l.conta_codigo === filtroConta)
    if (t) lista = lista.filter(l => l.conta_codigo.toLowerCase().includes(t) || (l.conta?.descricao || l.conta_descricao || '').toLowerCase().includes(t))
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
      if (!m.has(k)) m.set(k, { ...l, id: 'ag:' + k, agregada: true, centroDaConta: false, valores: Array(12).fill(0), total: 0, qtdEmpresas: new Set() })
      const a = m.get(k)
      l.valores.forEach((v, i) => { a.valores[i] += v })
      a.total += l.total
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

  // ── Árvore do Plano de Contas ─────────────────────────────────────────────
  // Cada linha do orçamento fica embaixo da sua conta; sintéticas somam tudo o que está abaixo.
  // "Contas orçadas": só contas com orçamento (e as acima delas). "Todas": o plano inteiro (com filtro ativo, só as orçadas).
  const filtrandoArvore = !!(busca.trim() || filtroCentro || filtroDre || filtroConta || alerta)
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
    const zeros = () => Array(12).fill(0)
    const somaEm = (alvo, valores) => valores.forEach((v, i) => { alvo[i] += v })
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
      if (!g.has(vinc.codigo)) g.set(vinc.codigo, { conta: vinc, valores: zeros(), subs: new Map() })
      const gv = g.get(vinc.codigo)
      somaEm(gv.valores, l.valores)
      if (!gv.subs.has(l.conta.codigo)) gv.subs.set(l.conta.codigo, { conta: l.conta, valores: zeros(), linhas: [] })
      const sub = gv.subs.get(l.conta.codigo)
      somaEm(sub.valores, l.valores)
      sub.linhas.push(l)
    }
    // valores de cada linha da DRE
    const valorDre = new Map()
    const acumulado = zeros()
    for (const d of ordenadas) {
      if (d.tipo === 'A') {
        const v = zeros()
        for (const gv of (porDre.get(d.id) || new Map()).values()) somaEm(v, gv.valores)
        somaEm(acumulado, v)
        valorDre.set(d.id, v)
      } else if (d.tipo === 'ST') valorDre.set(d.id, [...acumulado])
    }
    const porNome = new Map()
    for (const d of ordenadas) if (d.tipo === 'A' || d.tipo === 'ST') { const k = normNome(d.descricao); if (!porNome.has(k) || d.tipo === 'ST') porNome.set(k, d) }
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
        saida.push({ tipo: 'conta', key: k, chave: k, conta: sub.conta, nivel, valores: sub.valores, total: sub.valores.reduce((s, v) => s + v, 0), linhaUnica: unica, qtdCentros: sub.linhas.length, temFilhos: sub.linhas.length > 1, aberta: aberto(k) })
        if (!unica && aberto(k)) for (const l of sub.linhas.sort(ordCentro)) saida.push({ tipo: 'linha', key: l.id, linha: l, nivel: nivel + 1 })
      }
    }
    for (const d of ordenadas) {
      if (d.tipo === 'NA') { saida.push({ tipo: 'dre', key: 'dre:' + d.id, dre: d }); continue }
      const valores = valorDre.get(d.id) || zeros()
      const grupos = [...(porDre.get(d.id) || new Map()).values()].sort(ordConta)
      // filtrando: linha A sem nada que passe no filtro não aparece
      if (filtrandoArvore && d.tipo === 'A' && !grupos.length) continue
      const k = 'dre:' + d.id
      saida.push({ tipo: 'dre', key: k, dre: d, valores, total: d.tipo === 'PCT' ? totalPct(d) : valores.reduce((s, v) => s + v, 0), temFilhos: grupos.length > 0, aberta: aberto(k) })
      if (!grupos.length || !aberto(k)) continue
      for (const gv of grupos) {
        const kv = 'vinc:' + gv.conta.codigo
        saida.push({ tipo: 'conta', key: kv, chave: kv, conta: gv.conta, nivel: 1, valores: gv.valores, total: gv.valores.reduce((s, v) => s + v, 0), linhaUnica: null, qtdCentros: 0, temFilhos: true, aberta: aberto(kv) })
        if (aberto(kv)) pushSubs(gv, 2)
      }
    }
    if (semDre.length) {
      const valores = zeros(); semDre.forEach(l => somaEm(valores, l.valores))
      const k = 'dre:__sem'
      saida.push({ tipo: 'semdre', key: k, valores, total: valores.reduce((s, v) => s + v, 0), aberta: aberto(k), qtd: semDre.length })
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
  }, [exibicao, visiveis, contaPorId, filhosDe, abertas, filtrandoArvore, visualPorId, linhasDre]) // eslint-disable-line react-hooks/exhaustive-deps
  const alternarConta = (id) => setAbertas(a => { const n = new Set(a); n.has(id) ? n.delete(id) : n.add(id); return n })
  const expandirTudo = () => setAbertas(new Set([...contas.flatMap(c => [c.id, 'vinc:' + c.codigo, 'sub:' + c.codigo]), ...linhasDre.map(d => 'dre:' + d.id), 'dre:__sem', '__fora']))
  const retrairTudo = () => setAbertas(new Set())
  // Modo DRE sempre abre recolhido (só as linhas da DRE): ao trocar de empresa, ano ou modo.
  useEffect(() => { setAbertas(new Set()) }, [contas, exibicao])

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
      const gravado = await apiService.salvarCtbOrcamentoValor(linhaId, comp, valor, userNome)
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

  const abrirCentro = (linha) => setModalCentro({
    linha, crVisualId: linha.centroId || '',
    // Sem centro na linha: o natural é definir na conta (vale para todas as linhas dela sem centro).
    onde: linha.cr_visual_id || !linha.conta ? 'LINHA' : 'CONTA', salvando: false, erro: null,
  })
  const salvarCentro = async () => {
    const { linha, crVisualId, onde } = modalCentro
    if (!crVisualId) { setModalCentro(m => ({ ...m, erro: 'Escolha o Centro de Resultado.' })); return }
    setModalCentro(m => ({ ...m, salvando: true, erro: null }))
    try {
      if (onde === 'CONTA') {
        await apiService.definirCrVisualConta(linha.conta_id, crVisualId)
        setContas(cs => cs.map(c => c.id === linha.conta_id ? { ...c, cr_visual_id: crVisualId } : c))
      } else {
        await apiService.definirCrVisualLinhaOrcamento(linha.id, crVisualId)
        setLinhas(ls => ls.map(l => l.id === linha.id ? { ...l, cr_visual_id: crVisualId } : l))
      }
      setModalCentro(null)
    } catch (err) {
      setModalCentro(m => ({ ...m, salvando: false, erro: err.message || String(err) }))
    }
  }
  const qtdMesmaConta = modalCentro?.linha?.conta_id ? montadas.filter(l => l.conta_id === modalCentro.linha.conta_id && !l.cr_visual_id).length : 0

  const rotuloDre = (d) => d ? `${d.codigo_grupo} · ${d.descricao}` : <span className="text-slate-300">—</span>
  const textoConta = (l) => (
    <>
      <span className="font-mono text-slate-500 mr-1">{l.conta_codigo} -</span>
      <span className={l.conta ? '' : 'text-red-600'}>{l.conta?.descricao || l.conta_descricao}</span>
      {!l.conta && <span className="ml-1 text-[10px] font-bold text-red-600">(fora do Plano)</span>}
    </>
  )
  const celulaCentro = (l) => l.agregada ? (
    l.centroId ? <span className="font-semibold text-violet-700">{visualPorId[l.centroId]?.descricao}</span> : <span className="text-amber-600 font-semibold">Sem centro</span>
  ) : l.centroId ? (
    <button type="button" disabled={!canEdit} onClick={() => abrirCentro(l)} title={l.centroDaConta ? 'Centro padrão da conta (Plano de Contas)' : 'Centro da linha do orçamento'}
      className="inline-flex items-center gap-1 font-semibold text-violet-700 hover:underline disabled:no-underline disabled:cursor-default">
      {visualPorId[l.centroId]?.descricao}
      {l.centroDaConta && <Link2 className="h-3 w-3 text-slate-400" />}
    </button>
  ) : canEdit ? (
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
    return (
      <td key={m} className={`p-0 text-right whitespace-nowrap ${v < 0 ? 'text-red-600' : ''}`} title={v ? fmtCompleto(v) : ''}>
        {ed ? (
          <input autoFocus value={editando.texto} onChange={e => setEditando(x => ({ ...x, texto: e.target.value }))}
            onBlur={salvarCelula} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') setEditando(null) }}
            className="w-24 text-right text-[11px] px-1 py-1 border border-blue-400 rounded outline-none" />
        ) : (
          <button type="button" disabled={!canEdit || gravando}
            onClick={() => setEditando({ linhaId: linha.id, mes: m, texto: v ? String(v).replace('.', ',') : '' })}
            className="w-full px-2 py-1.5 text-right hover:bg-blue-50 disabled:hover:bg-transparent disabled:cursor-default">
            {gravando ? <Loader2 className="h-3 w-3 animate-spin inline" /> : fmt(v)}
          </button>
        )}
      </td>
    )
  })
  const celulaTotal = (total, forte) => <td className={`p-2 text-right whitespace-nowrap ${forte ? 'font-bold' : ''} ${total < 0 ? 'text-red-600' : 'text-slate-800'}`} title={fmtCompleto(total)}>{fmt(total)}</td>

  return (
    <div className="p-6 space-y-4 max-w-[1800px]">
      {/* Título com Empresa e Ano na mesma linha, à direita. */}
      <div className="border-b border-slate-200 pb-4 flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-xl font-bold text-slate-900 tracking-tight">Orçamentos</h1>
        {!carregando && (
          <div className="flex items-center gap-3">
            <SeletorEmpresasCascata empresas={empresas} value={empresaIds} onChange={setEmpresaIds} />
            <select value={ano} onChange={e => setAno(Number(e.target.value))} className={`${INPUT.replace('w-full ', '')} w-auto pr-7`}>
              {(anos.length ? anos : [ano]).map(a => <option key={a} value={a}>{a}</option>)}
            </select>
            {canEdit && (
              <button type="button" onClick={() => setIncluirAberto(true)}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3 py-2 rounded-md shadow-sm">
                <Plus className="h-4 w-4" /> Incluir Conta
              </button>
            )}
          </div>
        )}
      </div>

      {carregando ? (
        <div className="text-sm text-slate-500">Carregando...</div>
      ) : (
        <>
          <div className="flex items-center gap-3 flex-wrap">
            {empresaId && (
              <select value={filtroDre} onChange={e => setFiltroDre(e.target.value)} className={`${INPUT.replace('w-full ', '')} w-auto pr-7 max-w-xs`}>
                <option value="">Todos os Cód. Grupo DRE</option>
                {dresUsados.map(d => <option key={d.id} value={d.id}>{d.codigo_grupo} · {d.descricao}</option>)}
                {temSemDre && <option value="__sem">Sem Cód. Grupo DRE</option>}
              </select>
            )}
            {empresaId && (
              <select value={filtroConta} onChange={e => setFiltroConta(e.target.value)} className={`${INPUT.replace('w-full ', '')} w-auto pr-7 max-w-sm`}>
                <option value="">Todas as contas</option>
                {contasUsadas.map(([cod, desc]) => <option key={cod} value={cod}>{cod} - {desc}</option>)}
              </select>
            )}
            {empresaId && (
              <select value={filtroCentro} onChange={e => setFiltroCentro(e.target.value)} className={`${INPUT.replace('w-full ', '')} w-auto pr-7`}>
                <option value="">Todos os centros de resultado</option>
                {centrosUsados.map(v => <option key={v.id} value={v.id}>{v.descricao}</option>)}
              </select>
            )}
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
          </div>
          {empresaId && (
            <div className="flex items-center gap-3">
              {/* Modo de exibição: botões (pedido do usuário). */}
              <div className="flex items-center gap-0.5 bg-slate-100 border border-slate-200 rounded-lg p-0.5 shrink-0">
                {[['dre', 'Modo DRE'], ['orcadas', 'Modo Conta Orçada']].map(([v, rot]) => (
                  <button key={v} type="button" onClick={() => setExibicao(v)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${exibicao === v ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700 hover:bg-white/60'}`}>
                    {rot}
                  </button>
                ))}
              </div>
              <div className="relative flex-1 max-w-2xl">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por código ou descrição da conta" className={`${INPUT} pl-8`} />
              </div>
              {exibicao === 'dre' && !filtrandoArvore && (
                <div className="flex items-center gap-1 ml-auto shrink-0">
                  <button type="button" onClick={expandirTudo} className="flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-slate-100">
                    <ChevronsUpDown className="h-3.5 w-3.5" /> Expandir tudo
                  </button>
                  <button type="button" onClick={retrairTudo} className="flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-slate-100">
                    <ChevronsDownUp className="h-3.5 w-3.5" /> Recolher tudo
                  </button>
                </div>
              )}
            </div>
          )}

          {variasEmpresas && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 text-xs text-blue-800">
              Somando o orçamento de <strong>{empresaIds.length} empresas</strong>. Para editar valores ou centro, selecione uma empresa só.
            </div>
          )}
          {erro && <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700">{erro}</div>}

          {!empresaId ? (
            <div className="bg-white rounded-lg border border-slate-200 p-8 text-center text-sm text-slate-400">Selecione a empresa para ver o orçamento.</div>
          ) : carregandoEmpresa ? (
            <div className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Carregando orçamento...</div>
          ) : (
            <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto max-h-[calc(100vh-260px)]">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] font-semibold uppercase tracking-wider">
                    {exibicao === 'lista' ? <>
                      <Th campo="dre">Cód. Grupo DRE</Th>
                      <Th campo="conta">Conta</Th>
                      <Th campo="centro">Centro de Resultado</Th>
                    </> : <>
                      <th className="p-2 whitespace-nowrap">Cód. Grupo DRE</th>
                      <th className="p-2 whitespace-nowrap">Conta</th>
                      <th className="p-2 whitespace-nowrap">Centro de Resultado</th>
                    </>}
                    {MESES.map(m => <th key={m} className="p-2 text-right whitespace-nowrap">{m}/{String(ano).slice(2)}</th>)}
                    <th className="p-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {visiveis.length === 0 ? (
                    <tr><td colSpan={16} className="p-6 text-center text-slate-400">Nenhum orçamento {montadas.length ? 'com esse filtro' : `para ${ano}`}.</td></tr>
                  ) : exibicao === 'lista' ? visiveis.map(l => (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="p-2 whitespace-nowrap text-slate-500">{rotuloDre(l.dre)}</td>
                      <td className="p-2 whitespace-nowrap">{textoConta(l)}</td>
                      <td className="p-2 whitespace-nowrap">{celulaCentro(l)}</td>
                      {celulasValores(l.valores, l)}
                      {celulaTotal(l.total, true)}
                    </tr>
                  )) : arvore.map(r => {
                    if (r.tipo === 'linha') return (
                      <tr key={r.key} className="hover:bg-slate-50/70 bg-white">
                        <td className="p-2 whitespace-nowrap text-slate-500">{exibicao === 'dre' ? null : rotuloDre(r.linha.dre)}</td>
                        <td className={`p-2 whitespace-nowrap ${r.mostrarConta ? 'text-slate-700' : 'text-slate-400'}`} style={r.nivel ? { paddingLeft: 8 + r.nivel * 18 + 22 } : undefined}>
                          {r.linha.conta && !r.mostrarConta ? <span className="text-[10px]">↳ por centro</span> : textoConta(r.linha)}
                        </td>
                        <td className="p-2 whitespace-nowrap">{celulaCentro(r.linha)}</td>
                        {celulasValores(r.linha.valores, r.linha)}
                        {celulaTotal(r.linha.total, false)}
                      </tr>
                    )
                    if (r.tipo === 'dre') {
                      const d = r.dre
                      if (d.tipo === 'NA') return (
                        <tr key={r.key}><td className="p-1.5 text-center font-mono text-slate-300">{d.codigo_grupo}</td><td className="p-1.5 text-slate-300 whitespace-nowrap" colSpan={15}>{d.descricao}</td></tr>
                      )
                      const pct = d.tipo === 'PCT'
                      const st = d.tipo === 'ST'
                      return (
                        <tr key={r.key} className={st ? 'bg-indigo-50/70' : pct ? 'bg-amber-50/40' : 'bg-slate-100/70'}>
                          <td className="p-2 whitespace-nowrap font-mono font-bold text-slate-600 text-center">{d.codigo_grupo}</td>
                          <td className="p-2 whitespace-nowrap font-bold text-slate-900" colSpan={2}>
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
                          {pct
                            ? r.valores.map((v, m) => <td key={m} className="p-2 text-right whitespace-nowrap font-semibold text-amber-700">{v == null ? '' : v.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'}</td>)
                            : celulasValores(r.valores, null)}
                          {pct
                            ? <td className="p-2 text-right whitespace-nowrap font-bold text-amber-700">{r.total == null ? '' : r.total.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%'}</td>
                            : celulaTotal(r.total, true)}
                        </tr>
                      )
                    }
                    if (r.tipo === 'semdre') return (
                      <tr key={r.key} className="bg-amber-50/60">
                        <td className="p-2" />
                        <td className="p-2 whitespace-nowrap font-bold text-amber-800" colSpan={2}>
                          <button type="button" onClick={() => alternarConta(r.key)} className="inline-flex items-center gap-1.5">
                            <ChevronRight className={`h-3.5 w-3.5 transition-transform ${r.aberta ? 'rotate-90' : ''}`} />
                            Sem Cód. Grupo DRE ({r.qtd})
                          </button>
                        </td>
                        {celulasValores(r.valores, null)}
                        {celulaTotal(r.total, true)}
                      </tr>
                    )
                    if (r.tipo === 'fora') return (
                      <tr key={r.key} className="bg-red-50/60">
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
                    return (
                      <tr key={r.key} className={`hover:bg-slate-50/70 ${sintetica ? 'bg-slate-50/60' : ''}`}>
                        <td className="p-2 whitespace-nowrap text-slate-500">{exibicao === 'dre' ? null : rotuloDre(grupoDre(c))}</td>
                        <td className={`p-2 whitespace-nowrap ${sintetica ? 'font-bold text-slate-900' : ''}`}>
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
                        <td className="p-2 whitespace-nowrap">
                          {r.linhaUnica ? celulaCentro(r.linhaUnica)
                            : r.qtdCentros > 1 ? <span className="text-slate-500">{r.qtdCentros} centros</span> : null}
                        </td>
                        {celulasValores(r.valores, r.linhaUnica)}
                        {celulaTotal(r.total, true)}
                      </tr>
                    )
                  })}
                </tbody>
                {visiveis.length > 0 && (
                  <tfoot className="sticky bottom-0">
                    <tr className="bg-slate-100 border-t border-slate-300 font-bold text-slate-800">
                      <td className="p-2" colSpan={3}>Total ({visiveis.length} linha(s))</td>
                      {totaisMes.map((v, m) => <td key={m} className={`p-2 text-right whitespace-nowrap ${v < 0 ? 'text-red-600' : ''}`} title={fmtCompleto(v)}>{fmt(v)}</td>)}
                      <td className={`p-2 text-right whitespace-nowrap ${totalGeral < 0 ? 'text-red-600' : ''}`} title={fmtCompleto(totalGeral)}>{fmt(totalGeral)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </>
      )}

      {incluirAberto && (
        <IncluirContaOrcamentoModal
          empresas={empresaIds.length ? empresas.filter(e => empresaIds.includes(e.id)) : empresas.filter(e => !e.empresa_visual)}
          empresaInicial={empresaIds.length === 1 ? empresaIds[0] : ''}
          ano={ano} crVisuais={crVisuais} usuario={userNome}
          onClose={() => setIncluirAberto(false)}
          onSaved={carregarEmpresa}
        />
      )}

      {modalCentro && (
        <ModalForm titulo="Centro de Resultado" icon={Target} erro={modalCentro.erro} salvando={modalCentro.salvando}
          onFechar={() => setModalCentro(null)} onSalvar={salvarCentro} largura="w-[520px]">
          <p className="text-xs text-slate-600">
            <span className="font-mono text-slate-500">{modalCentro.linha.conta_codigo}</span> — {modalCentro.linha.conta?.descricao || modalCentro.linha.conta_descricao}
          </p>
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>Centro de Resultado (PARA) *</label>
            <select value={modalCentro.crVisualId} onChange={e => setModalCentro(m => ({ ...m, crVisualId: e.target.value }))} className={INPUT}>
              <option value="">Selecione</option>
              {crVisuais.filter(v => v.ativo !== false || v.id === modalCentro.crVisualId).sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR')).map(v => <option key={v.id} value={v.id}>{v.descricao}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <label className={`flex items-start gap-2 text-xs cursor-pointer ${modalCentro.linha.conta ? 'text-slate-700' : 'text-slate-300 cursor-not-allowed'}`}>
              <input type="radio" className="mt-0.5" disabled={!modalCentro.linha.conta} checked={modalCentro.onde === 'CONTA'} onChange={() => setModalCentro(m => ({ ...m, onde: 'CONTA' }))} />
              <span><strong>Na conta (Plano de Contas)</strong> — vira o padrão da conta: esta e todas as linhas de orçamento dela sem centro assumem
                {qtdMesmaConta > 0 && <> (hoje {qtdMesmaConta} linha(s) nesta empresa)</>}.</span>
            </label>
            <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
              <input type="radio" className="mt-0.5" checked={modalCentro.onde === 'LINHA'} onChange={() => setModalCentro(m => ({ ...m, onde: 'LINHA' }))} />
              <span><strong>Só nesta linha do orçamento</strong> — para quando a mesma conta é orçada em mais de um centro.</span>
            </label>
          </div>
        </ModalForm>
      )}
    </div>
  )
}
