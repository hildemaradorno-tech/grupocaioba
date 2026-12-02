import React, { useEffect, useState, useMemo } from 'react'
import { useSessionState } from '../hooks/useSessionState'
import { Trash2, X, AlertTriangle, ChevronRight, ChevronDown, Loader2, Sparkles, Pencil, Info, Search, Copy, CalendarDays } from 'lucide-react'
import BotaoAcaoRetratil from '../components/BotaoAcaoRetratil'
import SeletorMeses, { CssMesesOcultos } from '../components/SeletorMeses'
import { useAuth } from '../context/AuthContext'
import { SearchCombobox } from '../components/SearchCombobox'
import { EmpresaMultiFilter, empresaParam, filtrarPorEmpresas, empresaUnica, useEscopoEmpresasMetas, useFiltroEmpresaEfetivo } from '../components/EmpresaMultiFilter'
import { valoresMetaMecanico } from '../utils/metasMecanico'
import { agruparPorSegmento } from '../utils/segmentoMarca'
import { LogoGrupo, LogoSegmento } from '../components/LogosMarca'
import { apiService, apiCadastros } from '../services/api'

const anoAtual = new Date().getFullYear()
const ANOS = Array.from({ length: 7 }, (_, i) => anoAtual - 1 + i)
const MESES_ABR = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']

// Moeda contábil: R$ na frente, negativo entre parênteses em vez de sinal de menos — o CLDR do
// pt-BR não tem um padrão "accounting" próprio, então o parêntese é montado manualmente aqui.
const fmtBRL = (v) => {
  const n = Number(v)
  if (!v && v !== 0) return '—'
  const s = Math.abs(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return n < 0 ? `(${s})` : s
}
const round2 = (v) => Math.round((Number(v) || 0) * 100 + 1e-7) / 100
const fmtPct = (v) => { const n = Number(v); if (!n && n !== 0) return '—'; return n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%' }
function parseBRL(s) { if (!s && s !== 0) return 0; const str = String(s).trim(); if (str.includes(',')) return parseFloat(str.replace(/\./g,'').replace(',','.')) || 0; return parseFloat(str) || 0 }

function cellState(cur, apr) { const c = Number(cur)||0; if(c===0) return 'ok'; if(apr===null||apr===undefined) return 'new'; if(Math.abs(c-Number(apr))>0.001) return 'changed'; return 'ok' }

function aggColabs(cm) { const a=Array(12).fill(0); Object.values(cm).forEach(c=>Object.entries(c.meses).forEach(([m,d])=>{a[+m-1]+=Number(d.meta_faturamento)||0})); return a }
function aggSetor(st)  { const a=Array(12).fill(0); Object.values(st.colabs).forEach(c=>aggColabs({x:c}).forEach((v,i)=>{a[i]+=v})); return a }
function aggDept(d)    { const a=Array(12).fill(0); Object.values(d.setores).forEach(s=>aggSetor(s).forEach((v,i)=>{a[i]+=v})); return a }
function aggEmp(e)     { const a=Array(12).fill(0); Object.values(e.depts).forEach(d=>aggDept(d).forEach((v,i)=>{a[i]+=v})); return a }
function aggTree(t)    { const a=Array(12).fill(0); Object.values(t).forEach(e=>aggEmp(e).forEach((v,i)=>{a[i]+=v})); return a }
function sumArr(a)     { return a.reduce((s,v)=>s+v,0) }

// Soma % por mês de todos colaboradores de uma empresa
function sumPctPorMes(colabsMap) {
  const a = Array(12).fill(0)
  Object.values(colabsMap).forEach(co =>
    Object.entries(co.meses).forEach(([m, d]) => { a[+m-1] += Number(d.percentual)||0 })
  )
  return a
}

const LBL = 'block text-xs font-semibold text-slate-600 mb-1'
const SEL = 'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100'
const BTN_PRI = 'inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors disabled:opacity-50'
const BTN_SEC = 'inline-flex items-center gap-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold px-4 py-2 rounded-lg transition-colors disabled:opacity-50'
const STATUS_CLS = { 'AGUARDANDO APROVACAO': 'bg-amber-100 text-amber-700', 'APROVADO': 'bg-green-100 text-green-700' }
const STATUS_DISPLAY = { 'AGUARDANDO APROVACAO': 'Pendente', 'APROVADO': 'Aprovado', 'REPROVADO': 'Reprovado' }

const FORM_VAZIO = { empresa_id:'', empresa_nome:'', departamento_id:'', departamento_nome:'', setor_id:'', setor_nome:'', box_id:'', box_nome:'', cargo_id:'', cargo_nome:'', colaborador_id:'', colaborador_nome:'', ano: anoAtual }
const mesesVazios = () => Array.from({ length: 12 }, (_, i) => ({ mes: i+1, percentual: '', margem_pecas_pct: '', margem_servicos_pct: '', ticket_pecas: '', ticket_servicos: '' }))
const numOuVazio = (v) => (v === null || v === undefined || v === '') ? '' : Number(v)
const numOuNull  = (v) => (v === '' || v === null || v === undefined) ? null : (Number(v) || 0)
// Passagens = Ref. Total do setor ÷ Ticket Total (0 quando não há ticket)
const calcPassagens = (refTotal, ticketTotal) => (Number(ticketTotal) > 0 ? (Number(refTotal) || 0) / Number(ticketTotal) : 0)
const fmtInt = (v) => Math.round(Number(v) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })

// Input de valor em R$ (mesma máscara pt-BR das outras telas: edita como texto, guarda como número)
function MoneyInput({ value, onChange }) {
  const [focused, setFocused] = useState(false)
  const [raw, setRaw] = useState('')
  const displayed = focused ? raw : (value === '' || value == null ? '' : fmtBRL(value))
  return (
    <input type="text" inputMode="decimal" value={displayed}
      onChange={e => setRaw(e.target.value)}
      onFocus={() => { setRaw(value !== '' && value != null ? String(value).replace('.', ',') : ''); setFocused(true) }}
      onBlur={() => { setFocused(false); onChange(raw.trim() === '' ? '' : parseBRL(raw)) }}
      placeholder="0,00"
      className="w-full text-xs text-right outline-none bg-transparent text-slate-800" />
  )
}

function PctInput({ value, onChange }) {
  const [focused, setFocused] = useState(false)
  const [raw, setRaw] = useState('')
  const fmt = (v) => { const n=Number(v); if(!n&&n!==0) return ''; return n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2}) }
  const displayed = focused ? raw : (value||value===0 ? fmt(value) : '')
  return (
    <input type="text" inputMode="decimal" value={displayed}
      onChange={e => setRaw(e.target.value)}
      onFocus={() => { setRaw(value!=null?String(value).replace('.',','):''); setFocused(true) }}
      onBlur={() => { setFocused(false); onChange(parseFloat(String(raw).replace(',','.'))||0) }}
      placeholder="0,0"
      className="w-full text-xs text-center outline-none bg-transparent text-slate-800" />
  )
}

// empresaExterna/anoExterno/filtroVisuExterno: quando a tela vem embutida como aba (Planejamento de Metas -
// Pós-Vendas), Empresa/Ano/Total-Peças-Serviços ficam só no cabeçalho compartilhado das abas — aqui eles
// substituem o valor salvo. aoDefinirBotaoAcao: registra o botão "+ Adicionar Consultor" nesse cabeçalho.
export default function MetasServicosConsultor({ empresaExterna = null, anoExterno = null, filtroVisuExterno = null, setFiltroVisuExterno = null, aoDefinirBotaoAcao = null } = {}) {
  const [empresas,      setEmpresas]      = useState([])
  const [departamentos, setDepartamentos] = useState([])
  const [setores,       setSetores]       = useState([])
  const [boxes,         setBoxes]         = useState([])
  const [cargos,        setCargos]        = useState([])
  const [funcionarios,  setFuncionarios]  = useState([])
  const [dados,         setDados]         = useState([])
  const [mecRows,       setMecRows]       = useState([]) // linhas brutas de fato_rascunho_metas_servicos_mecanico
  const [totaisFun,     setTotaisFun]     = useState({}) // { empresaId: { mes: { servicos, pecas } } }
  const [filtroVisuSalvo] = useSessionState('mpvs_servicos_visu', 'total')
  const filtroVisu    = filtroVisuExterno ?? filtroVisuSalvo
  const [loading,       setLoading]       = useState(false)
  const [error,         setError]         = useState(null)
  const [filtroEmpresaSalva, setFiltroEmpresaSalva] = useSessionState('mpvs_servicos_empresas', [])
  const [filtroAnoSalvo,     setFiltroAnoSalvo]     = useSessionState('mpvs_servicos_ano', anoAtual)
  // Só as empresas liberadas no grupo de acesso ("Todas" = todas as permitidas); administrador vê tudo.
  const { listar: listarEmpresasPermitidas } = useEscopoEmpresasMetas()
  const filtroEmpresaSel = empresaExterna ?? filtroEmpresaSalva
  const filtroEmpresa = useFiltroEmpresaEfetivo(filtroEmpresaSel, empresas)
  const filtroAno     = anoExterno ?? filtroAnoSalvo
  const filtrosExternos = empresaExterna != null || anoExterno != null
  const [filtroSetor,    setFiltroSetor]    = useSessionState('msc_setor', '')
  const [filtroConsultor,setFiltroConsultor]= useSessionState('msc_consultor', '') // busca por nome (texto livre)
  const [mesesSel,       setMesesSel]       = useSessionState('mpvs_servicos_meses', [])
  const { hasActionOrDefault, usuarioId, userNome } = useAuth()
  // Trocar o colaborador de um lançamento (mesmo aprovado): liberado pela ação Pendenciar (Grupos de Acesso).
  // Ações do Grupo de Acessos (Planejamento de Metas › Pós-Vendas); sem flag = negado, admin sempre pode.
  const podeTrocarColab = hasActionOrDefault('metas/pos-vendas/servicos_pecas', 'trocar_colaborador')
  const podeEditarPorMes = hasActionOrDefault('metas/pos-vendas/servicos_pecas', 'editar_por_mes_consultor')
  const [trocaColab, setTrocaColab] = useState(null) // { antigoId, snapshot } enquanto está trocando
  const canEdit = hasActionOrDefault('metas/pos-vendas/servicos_pecas', 'editar')
  const canDelete = hasActionOrDefault('metas/pos-vendas/servicos_pecas', 'excluir')

  const [grupoAberto,      setGrupoAberto]      = useState(true)
  const [expandedEmpresas, setExpandedEmpresas] = useState(new Set())
  const [expandedDepts,    setExpandedDepts]    = useState(new Set())
  const [expandedSetores,  setExpandedSetores]  = useState(new Set())
  const [segAbertos,      setSegAbertos]      = useState(new Set())

  const [modalAberto,        setModalAberto]        = useState(false)
  const [boxesAberto, setBoxesAberto] = useState(false)
  const [boxMesesSel, setBoxMesesSel] = useState({}) // { [boxId]: Set(meses) } marcados na tela "% por Box"
  useEffect(() => { setTrocaColab(null); setBoxesAberto(false) }, [modalAberto])
  // Recarrega o cadastro ao abrir o modal: quem foi ativado/cadastrado em Funcionários com esta tela já aberta aparece no seletor.
  useEffect(() => { if (modalAberto) apiCadastros.getFuncionarios().then(f => setFuncionarios(sortNome(f, 'nome_funcionario'))).catch(() => {}) }, [modalAberto])
  const [boxCalcSel, setBoxCalcSel] = useState(new Set()) // boxes escolhidos pra "Aplicar % sobre os boxes"
  const [boxCalcPct, setBoxCalcPct] = useState({}) // { [mes]: % a aplicar }
  useEffect(() => { if (boxesAberto) { setBoxMesesSel({}); setBoxCalcSel(new Set()); setBoxCalcPct({}) } }, [boxesAberto])
  const toggleBoxMes = (bId, mes) => setBoxMesesSel(prev => {
    const s = new Set(prev[bId] || [])
    s.has(mes) ? s.delete(mes) : s.add(mes)
    return { ...prev, [bId]: s }
  })
  const [modoModal,          setModoModal]          = useState('incluir')
  const [modalExcluirAberto, setModalExcluirAberto] = useState(false)
  const [form,               setForm]               = useState(FORM_VAZIO)
  const [mesesForm,          setMesesForm]          = useState(mesesVazios())
  const [mecRowsModal,       setMecRowsModal]       = useState([])
  const [diasUteisModal,     setDiasUteisModal]     = useState({})
  const [colabExcluir,       setColabExcluir]       = useState(null)
  const [salvando,           setSalvando]           = useState(false)
  const [erroModal,          setErroModal]          = useState(null)
  useEffect(() => { loadLookups() }, [])
  useEffect(() => { setFiltroSetor(''); setFiltroConsultor(''); loadDados() }, [filtroEmpresa, filtroAno])

  const sortNome = (arr, f) => [...arr].sort((a,b)=>(a[f]||'').localeCompare(b[f]||''))

  const loadLookups = async () => {
    try {
      const [emps, depts, sets, bxs, cargs, funcs] = await Promise.all([
        apiCadastros.getEmpresas(), apiCadastros.getDepartamentos(), apiCadastros.getSetores(),
        apiCadastros.getBox(), apiCadastros.getCargos(), apiCadastros.getFuncionarios(),
      ])
      setEmpresas(sortNome(listarEmpresasPermitidas(emps), 'empresa_fantasia'))
      setDepartamentos(sortNome(depts, 'nome_departamento'))
      setSetores(sortNome(sets, 'nome_setor'))
      setBoxes(sortNome(bxs, 'nome_box'))
      setCargos(sortNome(cargs, 'nome_cargo'))
      setFuncionarios(sortNome(funcs, 'nome_funcionario'))
    } catch (err) { setError(err.message || String(err)) }
  }

  const loadDados = async () => {
    setLoading(true); setError(null)
    try {
      const [rows, funRows, mecRowsAll] = await Promise.all([
        apiService.getMetasConsultor(empresaParam(filtroEmpresa), filtroAno),
        apiService.getMetasFunilaria(empresaParam(filtroEmpresa), filtroAno),
        apiService.getMetasMecanico(empresaParam(filtroEmpresa), filtroAno),
      ])
      setDados(filtrarPorEmpresas(rows, filtroEmpresa))
      setMecRows(mecRowsAll)
      // Funilaria: { empId: { mes: { servicos, pecas } } }
      const funMap = {}
      funRows.forEach(r => {
        if (!funMap[r.empresa_id]) funMap[r.empresa_id] = {}
        if (!funMap[r.empresa_id][r.mes]) funMap[r.empresa_id][r.mes] = { servicos: 0, pecas: 0 }
        funMap[r.empresa_id][r.mes].servicos += Number(r.meta_servicos) || 0
        funMap[r.empresa_id][r.mes].pecas    += Number(r.meta_pecas)    || 0
      })
      setTotaisFun(funMap)
    } catch (err) { setError(err.message || String(err)) }
    finally { setLoading(false) }
  }

  // Mapa box_id → setor_id atual (via dim_box.setor_ids) — usado tanto pra rotear o total do
  // mecânico por setor quanto pra rotear a árvore/modal de consultor pro setor certo mesmo
  // quando a linha gravada antiga ainda aponta pra um box específico.
  const boxToSetorMap = useMemo(() => {
    const setorIds = new Set(setores.map(s => s.id))
    const map = {}
    boxes.forEach(bx => {
      const ids = Array.isArray(bx.setor_ids) ? bx.setor_ids : (bx.setor_id ? [bx.setor_id] : [])
      const validSetor = ids.find(sid => setorIds.has(sid))
      if (validSetor) map[bx.id] = validSetor
    })
    return map
  }, [boxes, setores])

  // Resolve setor/departamento de uma linha do consultor — mesma regra usada pra montar a árvore:
  // linhas antigas (vinculadas a um Box) reroteiam pro setor atual daquele box; linhas novas já vêm
  // com setor_id direto (Mecânica/Funilaria). Usado tanto na árvore quanto nos filtros de Departamento/Setor.
  const resolverSetorDept = useMemo(() => {
    const setorMap    = Object.fromEntries(setores.map(s => [s.id, s.nome_setor]))
    const setorObjMap = Object.fromEntries(setores.map(s => [s.id, s]))
    const deptMap      = Object.fromEntries(departamentos.map(d => [d.id, d.nome_departamento]))
    return (row) => {
      const sId = (row.box_id && boxToSetorMap[row.box_id])
        || (row.setor_id && setorMap[row.setor_id] ? row.setor_id : null)
        || row.setor_id || '—'
      const did = setorObjMap[sId]?.departamento_id || row.departamento_id || '—'
      return { sId, sNome: setorMap[sId] || row.setor_nome || '—', did, dNome: deptMap[did] || row.departamento_nome || '—' }
    }
  }, [setores, departamentos, boxToSetorMap])

  const setoresDisponiveis = useMemo(() => {
    const seen = new Map()
    dados.forEach(r => { const { sId, sNome } = resolverSetorDept(r); if (sId !== '—' && !seen.has(sId)) seen.set(sId, sNome) })
    return [...seen.entries()].map(([id, nome]) => ({ id, nome })).sort((a,b) => a.nome.localeCompare(b.nome))
  }, [dados, resolverSetorDept])

  const dadosFiltrados = useMemo(() => dados.filter(r => {
    if (filtroConsultor && !(r.colaborador_nome || '').toLowerCase().includes(filtroConsultor.trim().toLowerCase())) return false
    if (filtroSetor) {
      const { sId } = resolverSetorDept(r)
      if (sId !== filtroSetor) return false
    }
    return true
  }), [dados, filtroConsultor, filtroSetor, resolverSetorDept])

  // Totais do mecânico SEMPRE por SETOR (não a empresa toda somada, mas também não por box
  // isolado) — o setor Mecânica agrega todos os boxes dele (ex: Mecânica + Express) como uma
  // única referência de distribuição pros consultores. Resolve o box de cada linha pelo cadastro
  // atual do funcionário, senão pelo box gravado na linha, e daí o setor daquele box.
  const totaisMec = useMemo(() => {
    const map = {}
    mecRows.forEach(r => {
      const bId = funcionarios.find(f => f.id === r.colaborador_id)?.box_id || r.box_id
      const sId = bId ? boxToSetorMap[bId] : null
      if (!sId) return
      if (!map[r.empresa_id]) map[r.empresa_id] = {}
      if (!map[r.empresa_id][sId]) map[r.empresa_id][sId] = {}
      if (!map[r.empresa_id][sId][r.mes]) map[r.empresa_id][sId][r.mes] = { servicos: 0, pecas: 0 }
      const v = valoresMetaMecanico(r)
      map[r.empresa_id][sId][r.mes].servicos += v.meta_servicos
      map[r.empresa_id][sId][r.mes].pecas    += v.meta_pecas
    })
    return map
  }, [mecRows, funcionarios, boxToSetorMap])

  // Terceiros: lançados na aba Mecânico com Setor "Terceiro" (sem Box — "Produtivo Não Associado" ou
  // outro colaborador). Antes vinha de uma tabela própria (fato_rascunho_metas_terceiros) que não é
  // mais usada; agora soma direto os lançamentos de Mecânico desse setor, igual Mecânica/Funilaria.
  const totaisTer = useMemo(() => {
    const map = {}
    const setorNomeMap = Object.fromEntries(setores.map(s => [s.id, s.nome_setor]))
    mecRows.forEach(r => {
      const bId = funcionarios.find(f => f.id === r.colaborador_id)?.box_id || r.box_id
      const sId = (bId && boxToSetorMap[bId]) || r.setor_id
      const sNome = setorNomeMap[sId] || r.setor_nome || ''
      if (!/terceiro/i.test(sNome)) return
      if (!map[r.empresa_id]) map[r.empresa_id] = {}
      const v = valoresMetaMecanico(r)
      map[r.empresa_id][r.mes] = (map[r.empresa_id][r.mes] || 0) + v.meta_servicos + v.meta_pecas
    })
    return map
  }, [mecRows, funcionarios, boxToSetorMap, setores])

  const tree = useMemo(() => {
    // Lookup maps for O(1) resolution from dimension tables
    const deptMap    = Object.fromEntries(departamentos.map(d => [d.id, d.nome_departamento]))
    const setorMap   = Object.fromEntries(setores.map(s => [s.id, s.nome_setor]))
    const setorObjMap = Object.fromEntries(setores.map(s => [s.id, s]))
    const funcObjMap = Object.fromEntries(funcionarios.map(f => [f.id, f]))

    const t = {}
    dadosFiltrados.forEach(row => {
      const colid = row.colaborador_id
      const func  = funcObjMap[colid]

      // Setor: linhas antigas (de quando o consultor era vinculado a um Box) reroteiam pro setor
      // atual daquele box; linhas novas já vêm com setor_id direto (Mecânica/Funilaria) e sem box.
      const eid = row.empresa_id
      const sId = (row.box_id && boxToSetorMap[row.box_id])
        || (row.setor_id && setorMap[row.setor_id] ? row.setor_id : null)
        || row.setor_id || '—'
      const did = setorObjMap[sId]?.departamento_id || row.departamento_id || '—'

      // Nomes SEMPRE resolvidos pelo cadastro atual (podem ser renomeados depois que a meta foi
      // lançada) — só cai pro retrato gravado na linha se o próprio ID não existir mais.
      const dNome  = deptMap[did]  || row.departamento_nome || '—'
      const sNome  = setorMap[sId] || row.setor_nome        || '—'
      const coNome = func?.nome_funcionario || row.colaborador_nome || colid

      if(!t[eid]) t[eid]={ nome:row.empresa_nome||eid, depts:{} }
      const depts=t[eid].depts
      if(!depts[did]) depts[did]={ nome:dNome, setores:{} }
      depts[did].nome = dNome
      const stMap=depts[did].setores
      if(!stMap[sId]) stMap[sId]={ nome:sNome, colabs:{} }
      const coMap=stMap[sId].colabs
      if(!coMap[colid]) coMap[colid]={ nome:coNome, meses:{} }
      const _isFun = sNome.toLowerCase().includes('funilaria') || sNome.toLowerCase().includes('pintura')
      const _mec  = totaisMec[eid]?.[sId]?.[row.mes] || {}
      const _ter  = Number(totaisTer[eid]?.[row.mes]) || 0
      const _fun  = totaisFun[eid]?.[row.mes] || {}
      // Referência respeita o filtro Total/Peças/Serviços — Terceiros não tem Peças, então some
      // do filtro "Peças" e entra em "Serviços" (mesmo critério do resto da tela).
      // Terceiros só entram quando o setor do consultor for Mecânica (nunca em Funilaria/Pintura nem
      // em outros setores como Lavagem/Elétrica — padrão fixo; se um dia precisar de Terceiro na
      // Funilaria, ele entra por Box, não por este cálculo).
      const _entraTerceiro = /mec[âa]nica/i.test(sNome)
      const _refPecas    = _isFun ? (_fun.pecas    || 0) : (_mec.pecas || 0)
      const _refServicos = (_isFun ? (_fun.servicos || 0) : (_mec.servicos || 0)) + (_entraTerceiro ? _ter : 0)
      const _pct = (Number(row.percentual) || 0) / 100
      const _metaPecas    = round2(_refPecas * _pct)
      const _metaServicos = round2(_refServicos * _pct)
      // Total = Serviços + Peças (mesmas partes exibidas), nunca calculado à parte.
      const _metaCalc = filtroVisu === 'servicos' ? _metaServicos
                      : filtroVisu === 'pecas'    ? _metaPecas
                      : _metaServicos + _metaPecas
      coMap[colid].meses[row.mes]={
        id:row.id, percentual:row.percentual,
        meta_faturamento:_metaCalc, meta_aprovada:row.meta_aprovada??null,
        dias_uteis_reais:row.dias_uteis_reais,
      }
    })
    return t
  }, [dadosFiltrados, totaisMec, totaisTer, totaisFun, filtroVisu, setores, departamentos, boxToSetorMap, funcionarios, empresas])

  const toggle = (set, setter, key) => setter(prev => { const n=new Set(prev); n.has(key)?n.delete(key):n.add(key); return n })

  const tudoExpandido = grupoAberto && Object.keys(tree).length > 0 &&
    Object.keys(tree).every(eid => expandedEmpresas.has(eid))

  const expandirTudo = () => {
    setGrupoAberto(true)
    const emps = new Set(), depts = new Set(), sets = new Set()
    Object.entries(tree).forEach(([eid, emp]) => {
      emps.add(eid)
      Object.entries(emp.depts).forEach(([did, dept]) => {
        const dKey = `${eid}§${did}`; depts.add(dKey)
        Object.keys(dept.setores).forEach(sid => sets.add(`${dKey}§${sid}`))
      })
    })
    setExpandedEmpresas(emps); setExpandedDepts(depts); setExpandedSetores(sets)
    setSegAbertos(new Set(agruparPorSegmento(Object.entries(tree), empresas).map(([l]) => l)))
  }

  const recolherTudo = () => {
    setGrupoAberto(true)
    setExpandedEmpresas(new Set()); setExpandedDepts(new Set()); setExpandedSetores(new Set())
    setSegAbertos(new Set())
  }

  // "Terceiro" é só o setor usado pra lançar valores na aba Mecânico (sem Box própria); não é um setor
  // de distribuição de consultor — o valor dele entra automático em Mecânica ou Funilaria via o switch
  // da empresa (Terceiro vai para), nunca aparece como opção aqui.
  const setoresDoDepto = useMemo(()=>setores.filter(s=>s.departamento_id===form.departamento_id && s.tipo_setor==='manutencao_reparo' && !/terceiro/i.test(s.nome_setor||'')),[setores,form.departamento_id])
  // Boxes do setor selecionado — não aparece mais como campo no formulário, só usado internamente
  // pra somar a referência (Mecânica + Express, por ex.) de todos os boxes daquele setor.
  const boxesDoSetor   = useMemo(()=>boxes.filter(b=>(Array.isArray(b.setor_ids)?b.setor_ids:[b.setor_id]).includes(form.setor_id)),[boxes,form.setor_id])
  const cargosPorId = useMemo(()=>Object.fromEntries(cargos.map(c=>[c.id,c])),[cargos])
  // Todos os funcionários ativos da empresa selecionada, de qualquer departamento/setor/cargo.
  const funcsEmp = useMemo(() =>
    funcionarios.filter(f => f.empresa_id === form.empresa_id && f.ativo !== false),
    [funcionarios, form.empresa_id])

  const handleFormChange = async (e) => {
    const { name, value } = e.target
    const up = { [name]: value }
    if(name==='empresa_id') {
      const emp=empresas.find(x=>x.id===value)
      up.empresa_nome=emp?(emp.empresa_fantasia||emp.nome_empresa):''; up.colaborador_id=''; up.colaborador_nome=''
      // Carrega linhas de mecânico desta empresa (pra filtrar pelo box selecionado)
      if(value && filtroAno) {
        try { setMecRowsModal(await apiService.getMetasMecanico(value, filtroAno)) } catch {}
        try { setDiasUteisModal(await apiService.getDiasUteisPorMes(value, filtroAno)) } catch {}
      } else { setMecRowsModal([]); setDiasUteisModal({}) }
    }
    if(name==='departamento_id') { const dep=departamentos.find(x=>x.id===value); up.departamento_nome=dep?.nome_departamento||''; up.setor_id=''; up.setor_nome=''; up.cargo_id=''; up.cargo_nome='' }
    if(name==='setor_id') {
      const s=setores.find(x=>x.id===value); up.setor_nome=s?.nome_setor||''
    }
    if(name==='cargo_id') { up.cargo_nome=cargos.find(x=>x.id===value)?.nome_cargo||'' }
    if(name==='colaborador_id') { up.colaborador_nome = value === 'A_CONTRATAR' ? 'A contratar' : (funcionarios.find(x=>x.id===value)?.nome_funcionario||'') }
    setForm(prev=>({...prev,...up}))
  }

  const abrirIncluir = async () => {
    const empIdUnica=empresaUnica(filtroEmpresa)
    const emp=empresas.find(e=>e.id===empIdUnica)
    const deptOficina=departamentos.find(d=>(d.nome_departamento||'').toUpperCase().includes('OFICINA'))
    setForm({...FORM_VAZIO, ano:filtroAno, empresa_id:empIdUnica, empresa_nome:emp?(emp.empresa_fantasia||emp.nome_empresa):'', departamento_id:deptOficina?.id||'', departamento_nome:deptOficina?.nome_departamento||''})
    setMesesForm(mesesVazios())
    setErroModal(null)
    if(empIdUnica) {
      try { setMecRowsModal(await apiService.getMetasMecanico(empIdUnica, filtroAno)) } catch {}
      try { setDiasUteisModal(await apiService.getDiasUteisPorMes(empIdUnica, filtroAno)) } catch {}
    } else { setMecRowsModal([]); setDiasUteisModal({}) }
    setModoModal('incluir')
    setModalAberto(true)
  }

  const _abrirModalConsultor = async (empId, colabId, modo) => {
    const rows = dados.filter(r =>
      String(r.empresa_id) === String(empId) &&
      String(r.colaborador_id) === String(colabId) &&
      Number(r.ano) === Number(filtroAno)
    )
    if (!rows.length) return
    const r0 = rows[0]
    // Setor: mesma regra de roteamento da árvore — linha antiga presa a um Box reroteia pro
    // setor atual daquele box; senão usa o setor_id gravado na linha.
    const r0SId = (r0.box_id && boxToSetorMap[r0.box_id])
      || (r0.setor_id && setores.find(s => s.id === r0.setor_id) ? r0.setor_id : null)
      || r0.setor_id || ''
    const r0Setor = setores.find(s => s.id === r0SId)
    // Linhas antigas foram gravadas sem cargo_id (bug já corrigido na origem) — resolve pelo
    // cadastro atual do funcionário como fallback, pra não perder a posição ao reabrir/editar.
    const r0Func = funcionarios.find(f => f.id === r0.colaborador_id)
    const r0CargoId = r0.cargo_id || r0Func?.cargo_id || ''
    setForm({
      ...FORM_VAZIO,
      empresa_id:       r0.empresa_id,
      empresa_nome:     r0.empresa_nome     || '',
      departamento_id:  r0Setor?.departamento_id || r0.departamento_id  || '',
      departamento_nome:r0.departamento_nome|| '',
      setor_id:         r0SId,
      setor_nome:       r0Setor?.nome_setor || r0.setor_nome || '',
      cargo_id:         r0CargoId,
      cargo_nome:       r0.cargo_nome || cargosPorId[r0CargoId]?.nome_cargo || '',
      colaborador_id:   r0.colaborador_id,
      colaborador_nome: r0.colaborador_nome  || '',
      ano:              filtroAno,
    })
    setMesesForm(Array.from({ length: 12 }, (_, i) => {
      const row = rows.find(r => Number(r.mes) === i + 1)
      return {
        mes: i + 1, percentual: row?.percentual ?? '',
        margem_pecas_pct: numOuVazio(row?.margem_pecas_pct), margem_servicos_pct: numOuVazio(row?.margem_servicos_pct),
        ticket_pecas: numOuVazio(row?.ticket_pecas), ticket_servicos: numOuVazio(row?.ticket_servicos),
      }
    }))
    setErroModal(null)
    if (empId) {
      try { setMecRowsModal(await apiService.getMetasMecanico(empId, filtroAno)) } catch {}
      try { setDiasUteisModal(await apiService.getDiasUteisPorMes(empId, filtroAno)) } catch {}
    } else { setMecRowsModal([]); setDiasUteisModal({}) }
    setModoModal(modo)
    setModalAberto(true)
  }

  const abrirVisualizar = (empId, colabId) => _abrirModalConsultor(empId, colabId, 'visualizar')

  const isFunSetorModal = (form.setor_nome||'').toLowerCase().includes('funilaria') || (form.setor_nome||'').toLowerCase().includes('pintura')
  const isMecSetorModal = /mec[âa]nica/i.test(form.setor_nome || '')

  // Referência do modal, detalhada por Peças/Serviços/Terceiros: Funilaria/Pintura se setor for
  // funilaria, senão soma TODOS os boxes do setor selecionado (ex: Mecânica + Express, não a empresa
  // toda) + Terceiros só quando o setor selecionado for Mecânica (Terceiros não tem box nem Peças,
  // então entra só em Serviços; em outros setores como Lavagem/Elétrica não entra).
  const refModalDetalhePorMes = useMemo(() => {
    const result = {}
    const ter = totaisTer[form.empresa_id] || {}
    if (isFunSetorModal) {
      const fun = totaisFun[form.empresa_id] || {}
      for (let m = 1; m <= 12; m++) {
        const pecas = fun[m]?.pecas || 0, servicos = fun[m]?.servicos || 0
        result[m] = { pecas, servicos, terceiros: 0, total: pecas + servicos }
      }
    } else {
      const boxIdsDoSetor = new Set(boxesDoSetor.map(b => b.id))
      const rowsDoSetor = form.setor_id
        ? mecRowsModal.filter(r => boxIdsDoSetor.has(funcionarios.find(f => f.id === r.colaborador_id)?.box_id || r.box_id))
        : []
      for (let m = 1; m <= 12; m++) {
        const doMes = rowsDoSetor.filter(r => Number(r.mes) === m)
        const servicos  = doMes.reduce((s, r) => s + valoresMetaMecanico(r).meta_servicos, 0)
        const pecas     = doMes.reduce((s, r) => s + valoresMetaMecanico(r).meta_pecas, 0)
        const terceiros = isMecSetorModal ? (Number(ter[m]) || 0) : 0
        result[m] = { pecas, servicos, terceiros, total: pecas + servicos + terceiros }
      }
    }
    return result
  }, [mecRowsModal, totaisTer, totaisFun, funcionarios, form.empresa_id, form.setor_id, boxesDoSetor, isFunSetorModal, isMecSetorModal])

  // Meta do consultor detalhada: Peças isolado; Serviços já soma Terceiros (que não tem Peças).
  // Total é sempre a soma de Serviços + Peças (cada parte em centavos, como exibida/gravada).
  const calcMetaConsultorDetalhe = (mes, percentual) => {
    const ref = refModalDetalhePorMes[mes] || { pecas: 0, servicos: 0, terceiros: 0 }
    const pct = (Number(percentual)||0) / 100
    const pecas    = round2(ref.pecas * pct)
    const servicos = round2((ref.servicos + ref.terceiros) * pct)
    return { pecas, servicos, total: pecas + servicos }
  }


  // Soma % já cadastrada para o mesmo Setor+Empresa no mês (excluindo o consultor atual) — roteia
  // cada linha pelo setor atual do box gravado nela (linhas antigas), pra não deixar escapar
  // consultores lançados antes da mudança pro modelo por Setor.
  const pctSomadoNoMes = useMemo(() => {
    if (!form.empresa_id || !form.setor_id) return {}
    const map = {}
    dados.forEach(r => {
      if (r.empresa_id !== form.empresa_id) return
      if (Number(r.ano) !== Number(form.ano)) return
      if (r.colaborador_id === form.colaborador_id || (trocaColab && r.colaborador_id === trocaColab.antigoId)) return
      const rSId = (r.box_id && boxToSetorMap[r.box_id]) || r.setor_id
      if (rSId !== form.setor_id) return
      map[r.mes] = (map[r.mes]||0) + (Number(r.percentual)||0)
    })
    return map
  }, [dados, form.empresa_id, form.ano, form.colaborador_id, form.setor_id, boxToSetorMap, trocaColab])

  const handleSalvar = async () => {
    if(!form.empresa_id)     { setErroModal('Selecione a Empresa.'); return }
    if(!form.colaborador_id) { setErroModal('Selecione o Colaborador.'); return }
    // Trava de 100%: mesmo se a % não foi digitada agora (ex: só trocou de Setor e o valor
    // salvo anteriormente ficou acima do que ainda está disponível no setor de destino).
    const mesesEstourados = mesesForm
      .filter(m => (Number(m.percentual)||0) > Math.max(0, 100 - (pctSomadoNoMes[m.mes]||0)) + 0.01)
      .map(m => MESES_ABR[m.mes-1])
    if (mesesEstourados.length) {
      setErroModal(`A distribuição ultrapassa 100% do setor em: ${mesesEstourados.join(', ')}. Ajuste a % desses meses antes de salvar.`)
      return
    }
    setSalvando(true); setErroModal(null)
    try {
      // Campos uuid não podem ir como string vazia — vira null. Box não é mais selecionado no
      // formulário (consultor fica ligado direto ao Setor da Oficina), e Cargo também não tem
      // mais seletor na tela desde que o nível de Cargo saiu da árvore.
      const cleanPayload = {
        ...form,
        departamento_id: form.departamento_id || null,
        setor_id:        form.setor_id        || null,
        box_id:          null,
        cargo_id:        form.cargo_id        || null,
      }
      if (trocaColab && form.colaborador_id && form.colaborador_id !== trocaColab.antigoId) {
        await apiService.trocarColaboradorMeta({
          tipo: 'consultor', empresaId: form.empresa_id, ano: Number(form.ano), antigoId: trocaColab.antigoId,
          novo: form.colaborador_id === 'A_CONTRATAR'
            ? { id: '00000000-0000-0000-0000-000000000000', nome: 'A contratar' }
            : { id: form.colaborador_id, nome: form.colaborador_nome, cargo_id: form.cargo_id || null, cargo_nome: form.cargo_nome },
          usuario: { id: usuarioId, nome: userNome },
        })
        setTrocaColab(null)
      }
      for (const m of mesesForm) {
        const pct  = Number(m.percentual) || 0
        const { pecas: metaPecas, servicos: metaServicos, total: meta } = calcMetaConsultorDetalhe(m.mes, pct)
        await apiService.upsertMetaConsultor({
          ...cleanPayload,
          colaborador_id: form.colaborador_id === 'A_CONTRATAR' ? '00000000-0000-0000-0000-000000000000' : form.colaborador_id,
          mes: m.mes, ano: Number(form.ano),
          percentual: pct, meta_faturamento: meta, meta_pecas: metaPecas, meta_servicos: metaServicos,
          margem_pecas_pct:    numOuNull(m.margem_pecas_pct),
          margem_servicos_pct: numOuNull(m.margem_servicos_pct),
          ticket_pecas:        numOuNull(m.ticket_pecas),
          ticket_servicos:     numOuNull(m.ticket_servicos),
          ticket_total:        (numOuNull(m.ticket_pecas) == null && numOuNull(m.ticket_servicos) == null) ? null : (Number(m.ticket_pecas) || 0) + (Number(m.ticket_servicos) || 0),
          passagens:           Math.round(calcPassagens(refModalDetalhePorMes[m.mes]?.total, (Number(m.ticket_pecas) || 0) + (Number(m.ticket_servicos) || 0))),
          dias_uteis_reais: 0, media_diaria_venda: 0,
          status: 'AGUARDANDO APROVACAO',
        })
      }
      setModalAberto(false)
      await loadDados()
    } catch(err) { setErroModal(err.message||String(err)) }
    finally { setSalvando(false) }
  }

  const handleExcluir = async () => {
    try { await apiService.deleteMetasConsultorColab(colabExcluir.colaborador_id, colabExcluir.empresa_id, filtroAno); setModalExcluirAberto(false); await loadDados() }
    catch(err) { setError(err.message||String(err)); setModalExcluirAberto(false) }
  }

  const grupoMeses = aggTree(tree)
  const NCOLS = 15

  // ── EDITAR POR MÊS: todos os consultores de um Setor, um único mês, numa grade só — mesmos
  // campos/cálculo do modal normal (um por colaborador em vez de um por mês). A Ref. do setor
  // (totaisMec/totaisTer/totaisFun) já é calculada por Setor+Mês (não por colaborador), então dá
  // pra calcular uma vez só e compartilhar entre todas as linhas da grade.
  const [modalMesAberto, setModalMesAberto] = useState(false)
  const [mesEdSetorId,   setMesEdSetorId]   = useState('')
  const [mesEdMes,       setMesEdMes]       = useState(null)
  const [mesEdLinhas,    setMesEdLinhas]    = useState([])
  const [salvandoMes,    setSalvandoMes]    = useState(false)
  const [erroMes,        setErroMes]        = useState(null)

  const abrirEditarPorMes = () => {
    setMesEdSetorId(''); setMesEdMes(null); setMesEdLinhas([]); setErroMes(null); setBoxesMesAberto(false)
    setModalMesAberto(true)
  }

  const mesEdSetorNome = setoresDisponiveis.find(s => s.id === mesEdSetorId)?.nome || ''

  const mesEdRef = useMemo(() => {
    const empId = empresaUnica(filtroEmpresa)
    if (!empId || !mesEdSetorId || !mesEdMes) return { pecas: 0, servicos: 0 }
    const isFun = /funilaria|pintura/i.test(mesEdSetorNome)
    const mec = totaisMec[empId]?.[mesEdSetorId]?.[mesEdMes] || {}
    const ter = Number(totaisTer[empId]?.[mesEdMes]) || 0
    const fun = totaisFun[empId]?.[mesEdMes] || {}
    const entraTerceiro = /mec[âa]nica/i.test(mesEdSetorNome)
    const pecas = isFun ? (fun.pecas || 0) : (mec.pecas || 0)
    const servicos = (isFun ? (fun.servicos || 0) : (mec.servicos || 0)) + (entraTerceiro ? ter : 0)
    return { pecas, servicos }
  }, [filtroEmpresa, mesEdSetorId, mesEdMes, mesEdSetorNome, totaisMec, totaisTer, totaisFun])

  // % POR BOX no Editar por Mês: valor de cada Box do setor (e Terceiro, quando entra) no mês escolhido e quanto
  // representa da Ref. Total — mesmos mecânicos/cálculo de totaisMec. Funilaria/Pintura não tem box.
  const [boxesMesAberto, setBoxesMesAberto] = useState(false)
  const [boxesMesSel,    setBoxesMesSel]    = useState(new Set())
  const [boxesMesPct,    setBoxesMesPct]    = useState(100)
  const [boxesMesColab,  setBoxesMesColab]  = useState('')
  useEffect(() => { if (boxesMesAberto) { setBoxesMesSel(new Set()); setBoxesMesPct(100); setBoxesMesColab('') } }, [boxesMesAberto])

  const boxesMes = useMemo(() => {
    const empId = empresaUnica(filtroEmpresa)
    const refTotal = mesEdRef.pecas + mesEdRef.servicos
    if (!empId || !mesEdSetorId || !mesEdMes || /funilaria|pintura/i.test(mesEdSetorNome)) return { linhas: [], refTotal }
    const porBox = {}
    mecRows.forEach(r => {
      if (r.empresa_id !== empId || Number(r.mes) !== mesEdMes) return
      const bId = funcionarios.find(f => f.id === r.colaborador_id)?.box_id || r.box_id
      if (!bId || boxToSetorMap[bId] !== mesEdSetorId) return
      const v = valoresMetaMecanico(r)
      porBox[bId] = (porBox[bId] || 0) + v.meta_servicos + v.meta_pecas
    })
    const linhas = Object.entries(porBox).filter(([, v]) => v > 0)
      .map(([bId, valor]) => ({ bId, nome: boxes.find(b => b.id === bId)?.nome_box || '—', valor }))
      .sort((a, b) => b.valor - a.valor)
    const ter = /mec[âa]nica/i.test(mesEdSetorNome) ? (Number(totaisTer[empId]?.[mesEdMes]) || 0) : 0
    if (linhas.length && ter > 0) linhas.push({ bId: '__terceiro__', nome: 'Terceiro', valor: ter })
    return { linhas, refTotal }
  }, [filtroEmpresa, mesEdSetorId, mesEdMes, mesEdSetorNome, mesEdRef, mecRows, funcionarios, boxToSetorMap, boxes, totaisTer])

  const boxesMesResultado = boxesMes.linhas.filter(b => boxesMesSel.has(b.bId)).reduce((s, b) => s + b.valor, 0) * (Number(boxesMesPct) || 0) / 100
  const aplicarBoxesMes = () => {
    if (!boxesMesColab || !(boxesMes.refTotal > 0) || !(boxesMesResultado > 0)) return
    setMesEdLinhas(prev => prev.map(l => l.colaborador_id === boxesMesColab ? { ...l, percentual: boxesMesResultado / boxesMes.refTotal * 100 } : l))
    setBoxesMesSel(new Set()); setBoxesMesColab('')
  }

  useEffect(() => {
    if (!modalMesAberto || !mesEdSetorId || !mesEdMes) { setMesEdLinhas([]); return }
    const empId = empresaUnica(filtroEmpresa)
    if (!empId) { setMesEdLinhas([]); return }
    const porColab = new Map()
    dados.forEach(r => {
      if (String(r.empresa_id) !== String(empId)) return
      const { sId, sNome, did, dNome } = resolverSetorDept(r)
      if (sId !== mesEdSetorId) return
      if (!porColab.has(r.colaborador_id)) porColab.set(r.colaborador_id, { sNome, did, dNome, rows: [] })
      porColab.get(r.colaborador_id).rows.push(r)
    })
    const linhas = [...porColab.entries()].map(([colabId, { sNome, did, dNome, rows }]) => {
      const rowMes = rows.find(r => Number(r.mes) === mesEdMes)
      const func = funcionarios.find(f => f.id === colabId)
      const cargoId = rowMes?.cargo_id || rows[0]?.cargo_id || func?.cargo_id || ''
      return {
        colaborador_id: colabId,
        colaborador_nome: func?.nome_funcionario || rows[0]?.colaborador_nome || colabId,
        departamento_id: did, departamento_nome: dNome,
        setor_id: mesEdSetorId, setor_nome: sNome,
        cargo_id: cargoId, cargo_nome: cargosPorId[cargoId]?.nome_cargo || rows[0]?.cargo_nome || '',
        percentual: rowMes?.percentual ?? '',
        margem_pecas_pct: numOuVazio(rowMes?.margem_pecas_pct),
        margem_servicos_pct: numOuVazio(rowMes?.margem_servicos_pct),
        ticket_pecas: numOuVazio(rowMes?.ticket_pecas),
        ticket_servicos: numOuVazio(rowMes?.ticket_servicos),
      }
    }).sort((a, b) => (a.colaborador_nome || '').localeCompare(b.colaborador_nome || ''))
    setMesEdLinhas(linhas)
  }, [modalMesAberto, mesEdSetorId, mesEdMes, dados, filtroEmpresa, resolverSetorDept, funcionarios, cargosPorId])

  const setLinhaMesCampo = (colabId, campo, valor) =>
    setMesEdLinhas(prev => prev.map(l => l.colaborador_id === colabId ? { ...l, [campo]: valor } : l))

  const calcMetaLinhaConsultor = (l) => {
    const pct = (Number(l.percentual) || 0) / 100
    const pecas = round2(mesEdRef.pecas * pct)
    const servicos = round2(mesEdRef.servicos * pct)
    return { pecas, servicos, total: pecas + servicos }
  }

  const pctTotalLinhasMes = mesEdLinhas.reduce((s, l) => s + (Number(l.percentual) || 0), 0)
  const pctMesEstourado = pctTotalLinhasMes > 100.01

  const salvarMesEmLote = async () => {
    if (pctMesEstourado) {
      setErroMes(`A soma das % ultrapassa 100% do setor (${pctTotalLinhasMes.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%). Ajuste antes de salvar.`)
      return
    }
    setSalvandoMes(true); setErroMes(null)
    try {
      const empId = empresaUnica(filtroEmpresa)
      const emp = empresas.find(e => e.id === empId)
      const refTotalSetor = mesEdRef.pecas + mesEdRef.servicos
      for (const l of mesEdLinhas) {
        const pct = Number(l.percentual) || 0
        const { pecas: metaPecas, servicos: metaServicos, total: meta } = calcMetaLinhaConsultor(l)
        await apiService.upsertMetaConsultor({
          empresa_id: empId, empresa_nome: emp ? (emp.empresa_fantasia || emp.nome_empresa) : '',
          departamento_id: l.departamento_id || null, departamento_nome: l.departamento_nome || '',
          setor_id: l.setor_id || null, setor_nome: l.setor_nome || '',
          box_id: null,
          cargo_id: l.cargo_id || null, cargo_nome: l.cargo_nome || '',
          colaborador_id: l.colaborador_id, colaborador_nome: l.colaborador_nome,
          mes: mesEdMes, ano: Number(filtroAno),
          percentual: pct, meta_faturamento: meta, meta_pecas: metaPecas, meta_servicos: metaServicos,
          margem_pecas_pct:    numOuNull(l.margem_pecas_pct),
          margem_servicos_pct: numOuNull(l.margem_servicos_pct),
          ticket_pecas:        numOuNull(l.ticket_pecas),
          ticket_servicos:     numOuNull(l.ticket_servicos),
          ticket_total:        (numOuNull(l.ticket_pecas) == null && numOuNull(l.ticket_servicos) == null) ? null : (Number(l.ticket_pecas) || 0) + (Number(l.ticket_servicos) || 0),
          passagens:           Math.round(calcPassagens(refTotalSetor, (Number(l.ticket_pecas) || 0) + (Number(l.ticket_servicos) || 0))),
          dias_uteis_reais: 0, media_diaria_venda: 0,
          status: 'AGUARDANDO APROVACAO',
        })
      }
      setModalMesAberto(false)
      await loadDados()
    } catch (err) { setErroMes(err.message || String(err)) }
    finally { setSalvandoMes(false) }
  }

  // ── % DE CADA BOX DO SETOR (modal do consultor): quanto cada Box do setor Mecânica representa do
  // total dos boxes no mês (mesmos mecânicos e mesmo cálculo da Ref. do modal) — referência pra definir
  // o % do consultor que atende aquele box. Funilaria/Pintura não tem box na referência, então não aparece.
  const refBoxesModal = useMemo(() => {
    if (isFunSetorModal || !form.setor_id) return []
    const boxIds = new Set(boxesDoSetor.map(b => b.id))
    const porBox = {}
    mecRowsModal.forEach(r => {
      const bId = funcionarios.find(f => f.id === r.colaborador_id)?.box_id || r.box_id
      if (!boxIds.has(bId)) return
      const v = valoresMetaMecanico(r)
      if (!porBox[bId]) porBox[bId] = {}
      porBox[bId][r.mes] = (porBox[bId][r.mes] || 0) + v.meta_servicos + v.meta_pecas
    })
    // Base do % = Ref. Total do modal (boxes + Terceiro, quando entra), a mesma que multiplica o % do
    // consultor — assim "% do box × Ref. Total" dá exatamente o valor do box.
    const totalMes = {}
    for (let m = 1; m <= 12; m++) {
      const ref = Number(refModalDetalhePorMes[m]?.total) || 0
      const somaBoxes = Object.values(porBox).reduce((s, mm) => s + (mm[m] || 0), 0)
      totalMes[m] = ref > 0 ? ref : somaBoxes
    }
    const linhas = Object.entries(porBox)
      .map(([bId, meses]) => ({ bId, nome: boxes.find(b => b.id === bId)?.nome_box || '—', meses, totalMes }))
      .filter(b => Object.values(b.meses).some(v => v > 0))
      .sort((a, b) => Object.values(b.meses).reduce((s, v) => s + v, 0) - Object.values(a.meses).reduce((s, v) => s + v, 0))
    const terMeses = {}
    for (let m = 1; m <= 12; m++) { const t = Number(refModalDetalhePorMes[m]?.terceiros) || 0; if (t > 0) terMeses[m] = t }
    if (linhas.length && Object.keys(terMeses).length) linhas.push({ bId: '__terceiro__', nome: 'Terceiro', meses: terMeses, totalMes, terceiro: true })
    return linhas
  }, [isFunSetorModal, form.setor_id, boxesDoSetor, mecRowsModal, funcionarios, boxes, refModalDetalhePorMes])

  // "Aplicar % sobre os boxes": valor = (soma dos boxes escolhidos) × % digitado; no consultor vira o % equivalente
  // sobre a Ref. Total (valor ÷ Ref. Total), pra Meta do consultor bater com esse valor.
  // % por mês (boxCalcPct[mes]); mês sem % não entra.
  const calcBox = useMemo(() => {
    const escolhidos = refBoxesModal.filter(b => boxCalcSel.has(b.bId))
    const tot = refBoxesModal[0]?.totalMes || {}
    const valor = {}
    const mesesAlvo = new Set()
    for (let m = 1; m <= 12; m++) {
      const p = Number(boxCalcPct[m]) || 0
      valor[m] = escolhidos.reduce((s, b) => s + (b.meses[m] || 0), 0) * p / 100
      if (escolhidos.length && p > 0 && (tot[m] || 0) > 0) mesesAlvo.add(m)
    }
    return { ativo: mesesAlvo.size > 0, valor, tot, mesesAlvo }
  }, [refBoxesModal, boxCalcSel, boxCalcPct])

  const aplicarCalcBox = () => {
    if (!calcBox.ativo) return
    setMesesForm(prev => prev.map(x => {
      if (!calcBox.mesesAlvo.has(x.mes)) return x
      const disp = Math.max(0, 100 - (pctSomadoNoMes[x.mes] || 0))
      return { ...x, percentual: Math.min(calcBox.valor[x.mes] / calcBox.tot[x.mes] * 100, disp + 0.01) }
    }))
    setBoxesAberto(false)
  }

  // Copia o % do box pro % deste consultor (meses sem valor no setor ficam como estão), sem passar do disponível.
  // % sem arredondar: % × Ref. Total tem que dar o valor exato do box.
  // mesesSelBox: se tiver meses marcados na tela "% por Box", só esses meses recebem o %.
  const usarPctBox = (b, mesesSelBox = null) => setMesesForm(prev => prev.map(x => {
    if (mesesSelBox && mesesSelBox.size > 0 && !mesesSelBox.has(x.mes)) return x
    const tot = b.totalMes[x.mes] || 0
    if (tot <= 0) return x
    const disp = Math.max(0, 100 - (pctSomadoNoMes[x.mes] || 0))
    // Mesma folga de 0,01 ponto da trava de 100% ao salvar: os outros consultores podem ter % antigos de
    // 2 casas (ex.: 88,70 em vez de 88,69925) e cortariam alguns reais do valor exato do box.
    return { ...x, percentual: Math.min((b.meses[x.mes] || 0) / tot * 100, disp + 0.01) }
  }))


  return (
    <div className="flex flex-col h-full p-6 gap-4">
      <div className="flex flex-col gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-end gap-3">
          {!filtrosExternos && (
            <>
              <div className="flex-1 max-w-sm"><label className={LBL}>Empresa</label>
                <EmpresaMultiFilter value={filtroEmpresaSel} onChange={setFiltroEmpresaSalva} empresas={empresas} /></div>
              <div className="w-28"><label className={LBL}>Ano</label>
                <select className={SEL} value={filtroAno} onChange={e => setFiltroAnoSalvo(Number(e.target.value))}>
                  {ANOS.map(a => <option key={a} value={a}>{a}</option>)}
                </select></div>
            </>
          )}
          <div className="flex-1 max-w-xs">
            <label className={LBL}>Setor</label>
            <select className={SEL} value={filtroSetor} onChange={e => setFiltroSetor(e.target.value)}>
              <option value="">Todos os setores</option>
              {setoresDisponiveis.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </select>
          </div>
          <div className="flex-1 max-w-xs">
            <label className={LBL}>Consultor</label>
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="text" className={`${SEL} pl-8`} placeholder="Buscar por nome..." value={filtroConsultor} onChange={e => setFiltroConsultor(e.target.value)} />
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <SeletorMeses selecionados={mesesSel} onChange={setMesesSel} />
          {(canEdit || podeEditarPorMes) && (
            <div className="flex items-center gap-2">
              {podeEditarPorMes && <BotaoAcaoRetratil texto="Editar por Mês" Icone={CalendarDays} variante="secundario" onClick={abrirEditarPorMes} />}
              {canEdit && <BotaoAcaoRetratil texto="Adicionar Consultor" onClick={abrirIncluir} />}
            </div>
          )}
        </div>
      </div>

      {error && <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg p-3 text-red-700 text-sm"><AlertTriangle size={15}/> {error} <button onClick={()=>setError(null)} className="ml-auto"><X size={14}/></button></div>}

      {/* TABELA TREE */}
      <CssMesesOcultos escopo="tabela-metas-consultor" selecionados={mesesSel} />
      <div className="flex-1 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col min-h-0">
        <div className="overflow-auto flex-1">
          <table className="tabela-metas-consultor text-xs border-separate border-spacing-0" style={{ minWidth: '1700px' }}>
            <thead className="bg-slate-50 sticky top-0 z-20">
              <tr>
                <th className="px-3 py-2.5 text-left font-semibold text-slate-600 uppercase border-b border-slate-200 w-60 sticky left-0 bg-slate-50 z-10">
                  <div className="flex items-center gap-2">
                    <span>Consultor / Nível</span>
                    {Object.keys(tree).length > 0 && (
                      <button
                        onClick={tudoExpandido ? recolherTudo : expandirTudo}
                        title={tudoExpandido ? 'Recolher tudo' : 'Expandir tudo'}
                        className="ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold border border-slate-300 bg-white hover:bg-indigo-50 hover:border-indigo-400 hover:text-indigo-700 text-slate-500 transition-colors whitespace-nowrap"
                      >
                        {tudoExpandido ? '− Recolher' : '+ Expandir'}
                      </button>
                    )}
                  </div>
                </th>
                {MESES_ABR.map(m => <th key={m} className="px-1 py-2.5 text-center font-semibold text-slate-600 uppercase border-b border-slate-200 w-24">{m}</th>)}
                <th className="px-2 py-2.5 text-center font-semibold text-indigo-700 uppercase border-b border-slate-200 w-28 bg-indigo-50">Total Ano</th>
                <th className="px-2 py-2.5 text-center font-semibold text-slate-600 uppercase border-b border-slate-200 w-40 whitespace-nowrap">Situação</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={NCOLS} className="text-center py-16 text-slate-400"><div className="flex items-center justify-center gap-2"><Loader2 size={18} className="animate-spin"/>Carregando...</div></td></tr>
              ) : Object.keys(tree).length === 0 ? (
                <tr><td colSpan={NCOLS} className="text-center py-16 text-slate-400">Nenhum consultor cadastrado.</td></tr>
              ) : (() => {
                const grupoTotal = sumArr(grupoMeses)
                return (
                  <>
                    <tr className="cursor-pointer bg-slate-300 hover:bg-slate-200 transition-colors sticky top-[41px] z-10" onClick={() => setGrupoAberto(v=>!v)}>
                      <td className="px-3 py-2.5 text-slate-900 font-bold sticky left-0 bg-slate-300 z-10 whitespace-nowrap"><div className="flex items-center gap-2">{grupoAberto?<ChevronDown size={15}/>:<ChevronRight size={15}/>}Grupo Caiobá<LogoGrupo /></div></td>
                      {grupoMeses.map((v,i)=><td key={i} className="px-1 py-2.5 text-right text-xs font-bold text-slate-800 whitespace-nowrap">{v>0?fmtBRL(v):'—'}</td>)}
                      <td className="px-2 py-2.5 text-right text-xs font-bold text-indigo-900 bg-slate-400 whitespace-nowrap">{grupoTotal>0?fmtBRL(grupoTotal):'—'}</td>
                      <td colSpan="2"/>
                    </tr>

                    {grupoAberto && agruparPorSegmento(Object.entries(tree), empresas).map(([segLabel, segEntries]) => {
                      const segMeses = Array(12).fill(0)
                      segEntries.forEach(([, e]) => aggEmp(e).forEach((v, i) => { segMeses[i] += v }))
                      const segTotal = sumArr(segMeses)
                      const segAberto = segAbertos.has(segLabel)
                      return (
                        <React.Fragment key={segLabel}>
                          <tr className="cursor-pointer bg-sky-100 hover:bg-sky-50 transition-colors" onClick={() => toggle(segAbertos, setSegAbertos, segLabel)}>
                            <td className="px-3 py-2 text-sky-950 font-bold sticky left-0 bg-sky-100 z-10 whitespace-nowrap"><div className="flex items-center gap-2 pl-2">{segAberto?<ChevronDown size={14}/>:<ChevronRight size={14}/>}{segLabel}<LogoSegmento rotulo={segLabel} /></div></td>
                            {segMeses.map((v,i)=><td key={i} className="px-1 py-2 text-right text-xs font-semibold text-sky-900 whitespace-nowrap">{v>0?fmtBRL(v):'—'}</td>)}
                            <td className="px-2 py-2 text-right text-xs font-bold text-sky-900 bg-sky-200 whitespace-nowrap">{segTotal>0?fmtBRL(segTotal):'—'}</td>
                            <td colSpan="2"/>
                          </tr>
                          {segAberto && segEntries.map(([empId, emp]) => {
                      const empMeses=aggEmp(emp); const empTotal=sumArr(empMeses)

                      return (
                        <React.Fragment key={empId}>
                          <tr className="cursor-pointer bg-emerald-100 hover:bg-emerald-200 transition-colors" onClick={() => toggle(expandedEmpresas,setExpandedEmpresas,empId)}>
                            <td className="px-3 py-2 text-emerald-950 font-bold sticky left-0 bg-emerald-100 z-10 whitespace-nowrap">
                              <div className="flex items-center gap-2 pl-4">{expandedEmpresas.has(empId)?<ChevronDown size={14}/>:<ChevronRight size={14}/>}{emp.nome}</div>
                            </td>
                            {empMeses.map((v,i)=><td key={i} className="px-1 py-2 text-right text-xs font-semibold text-emerald-900 whitespace-nowrap">{v>0?fmtBRL(v):'—'}</td>)}
                            <td className="px-2 py-2 text-right text-xs font-bold text-emerald-900 bg-emerald-200 whitespace-nowrap">{empTotal>0?fmtBRL(empTotal):'—'}</td>
                            <td colSpan="2"/>
                          </tr>



                          {expandedEmpresas.has(empId) && Object.entries(emp.depts).map(([deptId, dept]) => {
                            const dKey=`${empId}§${deptId}`; const dMeses=aggDept(dept); const dTotal=sumArr(dMeses)
                            // Situação por Departamento (a aprovação é por departamento, não mais por setor):
                            // olha todos os meses com valor de todos os setores/consultores dele — se algum
                            // não estiver aprovado, o departamento inteiro fica "Pendente".
                            let deptTemValor = false, deptAprovado = true
                            Object.values(dept.setores).forEach(setor => Object.values(setor.colabs).forEach(co => Object.values(co.meses).forEach(m => {
                              if (Number(m.meta_faturamento) > 0) {
                                deptTemValor = true
                                if (cellState(m.meta_faturamento, m.meta_aprovada) !== 'ok') deptAprovado = false
                              }
                            })))
                            const deptStatusLabel = deptAprovado ? 'APROVADO' : 'AGUARDANDO APROVACAO'
                            return (
                              <React.Fragment key={deptId}>
                                <tr className="cursor-pointer bg-emerald-50 hover:bg-emerald-100 transition-colors" onClick={()=>toggle(expandedDepts,setExpandedDepts,dKey)}>
                                  <td className="px-3 py-1.5 text-slate-800 font-bold sticky left-0 bg-emerald-50 z-10 whitespace-nowrap"><div className="flex items-center gap-2 pl-8">{expandedDepts.has(dKey)?<ChevronDown size={13}/>:<ChevronRight size={13}/>}<span className="text-slate-500 font-normal mr-0.5">Departamento:</span><span className="font-bold">{dept.nome}</span></div></td>
                                  {dMeses.map((v,i)=><td key={i} className="px-1 py-1.5 text-right text-xs font-semibold text-slate-700 whitespace-nowrap">{v>0?fmtBRL(v):'—'}</td>)}
                                  <td className="px-2 py-1.5 text-right text-xs font-bold text-indigo-700 bg-indigo-50 whitespace-nowrap">{dTotal>0?fmtBRL(dTotal):'—'}</td>
                                  <td className="px-2 py-1.5 text-center whitespace-nowrap">
                                    {deptTemValor && <span className={`px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${STATUS_CLS[deptStatusLabel]||'bg-slate-100 text-slate-500'}`}>{STATUS_DISPLAY[deptStatusLabel] || deptStatusLabel}</span>}
                                  </td>
                                </tr>

                                {expandedDepts.has(dKey) && Object.entries(dept.setores).map(([sId, setor]) => {
                                  const sKey=`${dKey}§${sId}`; const sMeses=aggSetor(setor); const sTotal=sumArr(sMeses)
                                  const pctSetor = sumPctPorMes(setor.colabs)
                                  const mecRef = totaisMec[empId]?.[sId] || {}
                                  const terRef = totaisTer[empId] || {}
                                  const funRef = totaisFun[empId] || {}
                                  const isFunSetor = setor.nome.toLowerCase().includes('funilaria') || setor.nome.toLowerCase().includes('pintura')
                                  // Pool de referência do setor (Mecânica+Terceiros ou Funilaria, somando todos
                                  // os boxes daquele setor), usado só pra saber se faz sentido mostrar o
                                  // indicador de % distribuído (denominador > 0).
                                  const getPoolVal = (mes) => {
                                    if (isFunSetor) {
                                      const f = funRef[mes] || {}
                                      if (filtroVisu === 'servicos') return f.servicos || 0
                                      if (filtroVisu === 'pecas')    return f.pecas    || 0
                                      return (f.servicos || 0) + (f.pecas || 0)
                                    }
                                    const m = mecRef[mes] || {}
                                    const t = Number(terRef[mes]) || 0
                                    if (filtroVisu === 'servicos') return (m.servicos || 0) + t
                                    if (filtroVisu === 'pecas')    return  m.pecas    || 0
                                    return (m.servicos || 0) + (m.pecas || 0) + t
                                  }
                                  return (
                                    <React.Fragment key={sId}>
                                      <tr className="cursor-pointer bg-slate-50 hover:bg-slate-100 transition-colors" onClick={()=>toggle(expandedSetores,setExpandedSetores,sKey)}>
                                        <td className="px-3 py-1.5 sticky left-0 bg-slate-50 z-10 whitespace-nowrap"><div className="flex items-center gap-2 pl-12">{expandedSetores.has(sKey)?<ChevronDown size={12}/>:<ChevronRight size={12}/>}<span className="text-slate-400 mr-0.5">Setor:</span><span className="font-semibold text-slate-700">{setor.nome}</span></div></td>
                                        {sMeses.map((v,i)=>{
                                          const pct = pctSetor[i]
                                          const poolVal = getPoolVal(i+1)
                                          return (
                                            <td key={i} className="px-1 py-1.5 text-right whitespace-nowrap">
                                              <div className="text-xs text-slate-600">{v>0?fmtBRL(v):'—'}</div>
                                              {poolVal > 0 && (
                                                <div className={`text-[10px] font-semibold ${pct>=99.9?'text-green-600':pct>0?'text-amber-600':'text-red-500'}`}>
                                                  {fmtPct(pct)} distrib.
                                                </div>
                                              )}
                                            </td>
                                          )
                                        })}
                                        <td className="px-2 py-1.5 text-right text-xs font-semibold text-indigo-600 bg-indigo-50/60 whitespace-nowrap">{sTotal>0?fmtBRL(sTotal):'—'}</td>
                                        {/* Situação fica só no Departamento — a aprovação é por departamento, não por setor. */}
                                        <td />
                                      </tr>

                                      {expandedSetores.has(sKey) && Object.entries(setor.colabs).map(([colabId, colab]) => {
                                        const colMeses=aggColabs({x:colab}); const colTotal=sumArr(colMeses)
                                        return (
                                          <tr key={colabId} className="border-b border-slate-100 hover:bg-indigo-50/30 transition-colors">
                                            <td className="px-3 py-2 sticky left-0 bg-white z-10">
                                              <div className="pl-16 font-semibold text-indigo-600 whitespace-nowrap cursor-pointer hover:text-indigo-800 hover:underline select-none"
                                                onClick={() => abrirVisualizar(empId, colabId)}>
                                                {colab.nome}
                                              </div>
                                            </td>
                                            {Array.from({length:12},(_,i)=>{
                                              const md=colab.meses[i+1]
                                              return (
                                                <td key={i} className={`p-1 border-l border-slate-100 ${md?'':'bg-slate-50'}`}>
                                                  {md ? (
                                                    <div className="relative text-right">
                                                      <div className={`text-xs font-mono ${Number(md.meta_faturamento)>0?'text-slate-800':'text-slate-300'}`}>{Number(md.meta_faturamento)>0?fmtBRL(md.meta_faturamento):'—'}</div>
                                                      {Number(md.percentual)>0 && <div className="text-[10px] text-emerald-600 font-semibold">{fmtPct(md.percentual)}</div>}
                                                      {cellState(md.meta_faturamento,md.meta_aprovada)==='new'&&<span className="absolute -top-1 -right-1 inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-blue-500 text-white"><Sparkles size={8}/></span>}
                                                      {cellState(md.meta_faturamento,md.meta_aprovada)==='changed'&&<span className="absolute -top-1 -right-1 inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-amber-500 text-white"><Pencil size={8}/></span>}
                                                    </div>
                                                  ) : <span className="flex justify-center text-slate-300">—</span>}
                                                </td>
                                              )
                                            })}
                                            <td className="px-2 py-2 text-right text-xs font-bold text-indigo-700 bg-indigo-50 whitespace-nowrap">{colTotal>0?fmtBRL(colTotal):'—'}</td>
                                            <td/>
                                          </tr>
                                        )
                                      })}
                                    </React.Fragment>
                                  )
                                })}
                              </React.Fragment>
                            )
                          })}
                        </React.Fragment>
                      )
                    })}
                        </React.Fragment>
                      )
                    })}
                  </>
                )
              })()}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL ADICIONAR */}
      {modalAberto && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[95vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-bold text-slate-800">{modoModal === 'visualizar' ? 'Visualizar Consultor — Metas' : modoModal === 'editar' ? 'Editar Consultor — Metas' : 'Adicionar Consultor — Metas'}</h2>
              <button onClick={()=>setModalAberto(false)} className="text-slate-400 hover:text-slate-600"><X size={20}/></button>
            </div>
            <div className="overflow-auto flex-1 p-6 space-y-4">
              <div className="grid grid-cols-4 gap-4">
                <div className="col-span-3"><label className={LBL}>Empresa *</label>
                  <select name="empresa_id" className={SEL} value={form.empresa_id} onChange={handleFormChange} disabled={modoModal !== 'incluir'}>
                    <option value="">Selecione...</option>
                    {empresas.filter(e => ['DAF', 'HONDA'].includes(String(e.marca || '').toUpperCase())).map(e=><option key={e.id} value={e.id}>{e.empresa_fantasia||e.nome_empresa}</option>)}
                  </select></div>
                <div><label className={LBL}>Ano</label>
                  <select name="ano" className={SEL} value={form.ano} onChange={handleFormChange} disabled={modoModal !== 'incluir'}>
                    {ANOS.map(a=><option key={a} value={a}>{a}</option>)}
                  </select></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className={LBL}>Departamento</label>
                  <div className={`${SEL} bg-slate-100 text-slate-500 cursor-not-allowed`}>OFICINA</div>
                </div>
                <div><label className={LBL}>Setor</label>
                  {modoModal !== 'visualizar' ? (
                    <select name="setor_id" className={SEL} value={form.setor_id} onChange={handleFormChange} disabled={!form.departamento_id}>
                      <option value="">Selecione...</option>
                      {setoresDoDepto.map(s=><option key={s.id} value={s.id}>{s.nome_setor}</option>)}
                    </select>
                  ) : (
                    <div className={`${SEL} bg-slate-100 text-slate-500 cursor-not-allowed`}>{form.setor_nome || '—'}</div>
                  )}</div>
              </div>
              <div><label className={LBL}>Consultor *</label>
                {(!form.empresa_id || (modoModal !== 'incluir' && !(modoModal === 'editar' && trocaColab))) ? (
                  <div className="flex items-center gap-2">
                    <div className={`${SEL} bg-slate-100 text-slate-500 cursor-not-allowed flex-1`}>
                      {form.colaborador_id === 'A_CONTRATAR' ? 'A contratar' : (form.colaborador_nome || '—')}
                    </div>
                    {modoModal === 'editar' && podeTrocarColab && form.empresa_id && (
                      <button type="button" className={BTN_SEC} title="Trocar o colaborador deste lançamento (valores mantidos; volta a pendente de aprovação)"
                        onClick={() => setTrocaColab({ antigoId: form.colaborador_id, snapshot: { colaborador_id: form.colaborador_id, colaborador_nome: form.colaborador_nome, cargo_id: form.cargo_id, cargo_nome: form.cargo_nome } })}>
                        Trocar
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                  <SearchCombobox
                    value={form.colaborador_id}
                    onChange={(id) => {
                      const func = id === 'A_CONTRATAR' ? null : funcionarios.find(f => f.id === id)
                      setForm(prev => ({
                        ...prev,
                        colaborador_id: id,
                        colaborador_nome: id === 'A_CONTRATAR' ? 'A contratar' : (func?.nome_funcionario || ''),
                        cargo_id: func?.cargo_id || '',
                        cargo_nome: cargosPorId[func?.cargo_id]?.nome_cargo || '',
                      }))
                    }}
                    placeholder="Selecione..."
                    emptyOptionLabel="Selecione..."
                    searchPlaceholder="Buscar pelo nome ou cargo..."
                    notFoundLabel="Nenhum consultor encontrado."
                    opcoes={[{ id: 'A_CONTRATAR', nome_funcionario: 'A contratar' }, ...funcsEmp]}
                    getLabel={(o) => {
                      if (o.id === 'A_CONTRATAR') return o.nome_funcionario
                      const cargoNome = cargosPorId[o.cargo_id]?.nome_cargo
                      return (
                        <>
                          {o.nome_funcionario}
                          {cargoNome ? <span className="text-slate-400"> — {cargoNome}</span> : ''}
                        </>
                      )
                    }}
                    getSearchText={(o) => `${o.nome_funcionario} ${cargosPorId[o.cargo_id]?.nome_cargo || ''}`}
                  />
                  </div>
                  {trocaColab && (
                    <button type="button" className={BTN_SEC} title="Desfazer a troca e voltar ao colaborador original"
                      onClick={() => { setForm(prev => ({ ...prev, ...trocaColab.snapshot })); setTrocaColab(null) }}>
                      Cancelar troca
                    </button>
                  )}
                  </div>
                )}
              </div>

              {/* GRADE DE % POR MÊS */}
              <div>
                <span className="text-xs font-bold text-slate-600 uppercase tracking-wide block mb-2">Distribuição % por Mês</span>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="border-separate border-spacing-1 p-1" style={{ minWidth: '1200px' }}>
                    <thead>
                      <tr>
                        <th className="w-32 text-left text-xs text-slate-500 font-semibold px-1">Campo</th>
                        {MESES_ABR.map((m,i)=><th key={i} className="w-24 text-center text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded px-1 py-1">{m}</th>)}
                        <th className="w-28 text-center text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1 py-1">Total Ano</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Dias Úteis — referência do calendário, igual à aba Mecânico (não é gravado aqui) */}
                      <tr>
                        <td className="text-xs font-semibold text-slate-500 px-1 whitespace-nowrap">Dias Úteis</td>
                        {Array.from({length:12},(_,i)=>{
                          const v = diasUteisModal[i+1] ?? ''
                          return <td key={i} className="bg-slate-100 border border-slate-200 rounded p-1 text-center text-xs text-slate-600 font-mono select-none">{v !== '' && v !== 0 ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—'}</td>
                        })}
                        <td className="bg-indigo-50 border border-indigo-200 rounded p-1 text-right text-xs font-semibold text-slate-600">
                          {(() => { const t = Array.from({length:12},(_,i)=>Number(diasUteisModal[i+1])||0).reduce((s,v)=>s+v,0); return t > 0 ? t.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—' })()}
                        </td>
                      </tr>
                      {/* Referência conforme box selecionado, detalhada por Peças/Serviços/Terceiros/Total */}
                      {[
                        { key: 'pecas',     label: 'Ref. Peças (R$)' },
                        { key: 'servicos',  label: 'Ref. Serviços (R$)' },
                        { key: 'terceiros', label: 'Ref. Terceiros (R$)' },
                        { key: 'total',     label: `Ref. Total ${form.setor_nome || ''}${isMecSetorModal ? ' + Terceiro' : ''} (R$)` },
                      ].map(({ key, label }) => {
                        const isTotal = key === 'total'
                        return (
                          <tr key={key}>
                            <td className={`text-xs px-1 whitespace-nowrap ${isTotal ? 'font-bold text-emerald-700' : 'font-semibold text-emerald-600'}`}>{label}</td>
                            {Array.from({length:12},(_,i)=>{
                              const v = refModalDetalhePorMes[i+1]?.[key] || 0
                              return <td key={i} className={`border rounded p-1 text-right text-xs font-mono ${isTotal ? 'bg-emerald-100 border-emerald-200 font-bold' : 'bg-emerald-50 border-emerald-100'} text-emerald-700`}>{v>0?fmtBRL(v):'—'}</td>
                            })}
                            <td className={`border rounded p-1 text-right text-xs font-bold text-emerald-700 ${isTotal ? 'bg-emerald-200 border-emerald-300' : 'bg-emerald-50 border-emerald-200'}`}>
                              {fmtBRL(Array.from({length:12},(_,i)=>refModalDetalhePorMes[i+1]?.[key]||0).reduce((s,v)=>s+v,0))}
                            </td>
                          </tr>
                        )
                      })}
                      {/* Percentual */}
                      <tr>
                        <td className="text-xs font-semibold text-slate-500 px-1 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            % deste consultor
                            {refBoxesModal.length > 0 && (
                              <button type="button" onClick={() => setBoxesAberto(true)} title="Ver quanto % cada Box representa do setor em cada mês"
                                className="text-[10px] font-semibold text-indigo-600 border border-indigo-200 bg-white rounded px-1.5 py-0.5 hover:bg-indigo-50">% por Box</button>
                            )}
                          </span>
                        </td>
                        {mesesForm.map((m,i)=>{
                          if (modoModal === 'visualizar') {
                            return <td key={i} className="bg-slate-100 border border-slate-200 rounded p-1 text-center text-xs text-slate-600 font-mono">{m.percentual !== '' && m.percentual !== 0 ? fmtPct(m.percentual) : '—'}</td>
                          }
                          const jaUsado = pctSomadoNoMes[m.mes]||0
                          const disponivel = Math.max(0, 100 - jaUsado)
                          const pctAtual = Number(m.percentual)||0
                          const over = pctAtual > disponivel + 0.01
                          return (
                            <td key={i} className={`border rounded p-1 ${over?'bg-red-50 border-red-300':'bg-white border-slate-200'}`}>
                              <PctInput value={m.percentual} onChange={v=>setMesesForm(prev=>prev.map((x,xi)=>xi===i?{...x,percentual:Math.min(v,disponivel)}:x))}/>
                              {jaUsado > 0 && <div className="text-[9px] text-center text-slate-400">disp: {fmtPct(disponivel)}</div>}
                            </td>
                          )
                        })}
                        <td className="bg-indigo-50 border border-indigo-200 rounded p-1 text-center text-xs font-bold text-indigo-700">
                          {fmtPct(mesesForm.reduce((s,m)=>s+(Number(m.percentual)||0),0)/12)}
                        </td>
                      </tr>
                      {/* Meta calculada do consultor, detalhada por Peças/Serviços/Total */}
                      {[
                        { key: 'pecas',    label: 'Meta Peças (R$)' },
                        { key: 'servicos', label: 'Meta Serviços (R$)' },
                        { key: 'total',    label: 'Meta Total (R$)' },
                      ].map(({ key, label }) => {
                        const isTotal = key === 'total'
                        return (
                          <tr key={key}>
                            <td className={`text-xs px-1 whitespace-nowrap ${isTotal ? 'font-bold text-indigo-800' : 'font-semibold text-indigo-600'}`}>{label}</td>
                            {mesesForm.map((m,i)=>{
                              const v = calcMetaConsultorDetalhe(m.mes, m.percentual)[key]
                              return <td key={i} className={`border rounded p-1 text-right text-xs font-bold ${isTotal ? 'bg-indigo-100 border-indigo-200 text-indigo-800' : 'bg-indigo-50 border-indigo-200 text-indigo-700'}`}>{v>0?fmtBRL(v):'—'}</td>
                            })}
                            <td className={`border rounded p-1 text-right text-xs font-bold ${isTotal ? 'bg-indigo-200 border-indigo-300 text-indigo-900' : 'bg-indigo-100 border-indigo-300 text-indigo-800'}`}>
                              {fmtBRL(mesesForm.reduce((s,m)=>s+calcMetaConsultorDetalhe(m.mes,m.percentual)[key],0))}
                            </td>
                          </tr>
                        )
                      })}
                      {/* Margem, tickets e passagens (gravados no Supabase junto do % do mês) */}
                      {[
                        { campo: 'margem_pecas_pct',    label: 'Meta Margem Peças (%)',    tipo: 'pct' },
                        { campo: 'margem_servicos_pct', label: 'Meta Margem Serviços (%)', tipo: 'pct' },
                        { campo: 'ticket_pecas',        label: 'Ticket Peças (R$)',        tipo: 'brl' },
                        { campo: 'ticket_servicos',     label: 'Ticket Serviços (R$)',     tipo: 'brl' },
                      ].map(({ campo, label, tipo }) => {
                        const preenchidos = mesesForm.filter(m => m[campo] !== '' && m[campo] != null)
                        let media = preenchidos.length ? preenchidos.reduce((s, m) => s + (Number(m[campo]) || 0), 0) / preenchidos.length : null
                        let tituloAno = 'Média dos meses preenchidos'
                        if (tipo === 'pct') {
                          // Margem real do ano (cálculo inverso): Lucro do ano ÷ Ref. do ano — pesa cada mês pelo seu valor,
                          // já que as margens de meta podem ser diferentes de um mês pro outro.
                          const chaveRef = campo === 'margem_pecas_pct' ? 'pecas' : 'servicos'
                          const refAno = mesesForm.reduce((s, m) => s + (refModalDetalhePorMes[m.mes]?.[chaveRef] || 0), 0)
                          const lucroAno = mesesForm.reduce((s, m) => s + (refModalDetalhePorMes[m.mes]?.[chaveRef] || 0) * ((Number(m[campo]) || 0) / 100), 0)
                          media = refAno > 0 && preenchidos.length ? (lucroAno / refAno) * 100 : null
                          tituloAno = 'Margem real do ano = Lucro do ano ÷ Ref. do ano'
                        }
                        return (
                          <React.Fragment key={campo}>
                          <tr>
                            <td className="text-xs font-semibold text-slate-600 px-1 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1">
                                {label}
                                {modoModal !== 'visualizar' && (
                                  <button type="button" disabled={preenchidos.length === 0}
                                    title={preenchidos.length ? 'Replicar o primeiro valor preenchido nos 12 meses' : 'Preencha um mês para poder replicar nos demais'}
                                    onClick={() => { const v = preenchidos[0][campo]; setMesesForm(prev => prev.map(x => ({ ...x, [campo]: v }))) }}
                                    className="text-indigo-500 hover:text-indigo-700 hover:bg-indigo-50 disabled:text-slate-300 disabled:hover:bg-transparent disabled:cursor-not-allowed rounded p-0.5 transition-colors">
                                    <Copy size={13} />
                                  </button>
                                )}
                              </span>
                            </td>
                            {mesesForm.map((m, i) => {
                              if (modoModal === 'visualizar') {
                                const v = m[campo]
                                return <td key={i} className="bg-slate-100 border border-slate-200 rounded p-1 text-right text-xs text-slate-600 font-mono">{v === '' || v == null ? '—' : (tipo === 'pct' ? fmtPct(v) : fmtBRL(v))}</td>
                              }
                              return (
                                <td key={i} className="border rounded p-1 bg-white border-slate-200">
                                  {tipo === 'pct'
                                    ? <PctInput value={m[campo]} onChange={v => setMesesForm(prev => prev.map((x, xi) => xi === i ? { ...x, [campo]: v } : x))} />
                                    : <MoneyInput value={m[campo]} onChange={v => setMesesForm(prev => prev.map((x, xi) => xi === i ? { ...x, [campo]: v } : x))} />}
                                </td>
                              )
                            })}
                            <td className="bg-indigo-50 border border-indigo-200 rounded p-1 text-right text-xs font-bold text-indigo-700" title={tituloAno}>
                              {media == null ? '—' : (tipo === 'pct' ? fmtPct(media) : fmtBRL(media))}
                            </td>
                          </tr>
                          {/* Lucro (automático) logo depois das duas margens: Ref. (R$) do mês × Margem (%) */}
                          {campo === 'margem_servicos_pct' && [
                            { chave: 'pecas',    rotulo: 'Lucro Peças (R$)',    margem: 'margem_pecas_pct' },
                            { chave: 'servicos', rotulo: 'Lucro Serviços (R$)', margem: 'margem_servicos_pct' },
                          ].map(({ chave, rotulo, margem }) => {
                            const lucros = mesesForm.map(m => (refModalDetalhePorMes[m.mes]?.[chave] || 0) * ((Number(m[margem]) || 0) / 100))
                            return (
                              <tr key={chave}>
                                <td className="text-xs font-bold text-emerald-700 px-1 whitespace-nowrap" title={`Ref. ${chave === 'pecas' ? 'Peças' : 'Serviços'} (R$) × Meta Margem ${chave === 'pecas' ? 'Peças' : 'Serviços'} (%)`}>{rotulo}</td>
                                {lucros.map((v, i) => <td key={i} className="border rounded p-1 text-right text-xs font-bold bg-emerald-50 border-emerald-200 text-emerald-700">{v > 0 ? fmtBRL(round2(v)) : '—'}</td>)}
                                <td className="border rounded p-1 text-right text-xs font-bold bg-emerald-100 border-emerald-300 text-emerald-800">{fmtBRL(round2(lucros.reduce((a, v) => a + v, 0)))}</td>
                              </tr>
                            )
                          })}
                          </React.Fragment>
                        )
                      })}
                      {/* Ticket Total = Ticket Peças + Ticket Serviços (automático) */}
                      {(() => {
                        const tt = mesesForm.map(m => (Number(m.ticket_pecas) || 0) + (Number(m.ticket_servicos) || 0))
                        const comValor = tt.filter(v => v > 0)
                        const media = comValor.length ? comValor.reduce((s, v) => s + v, 0) / comValor.length : null
                        return (
                          <tr>
                            <td className="text-xs font-bold text-indigo-800 px-1 whitespace-nowrap">Ticket Total (R$)</td>
                            {tt.map((v, i) => <td key={i} className="border rounded p-1 text-right text-xs font-bold bg-indigo-100 border-indigo-200 text-indigo-800">{v > 0 ? fmtBRL(v) : '—'}</td>)}
                            <td className="border rounded p-1 text-right text-xs font-bold bg-indigo-200 border-indigo-300 text-indigo-900" title="Média dos meses preenchidos">{media == null ? '—' : fmtBRL(media)}</td>
                          </tr>
                        )
                      })()}
                      {/* Passagens = Ref. Total do setor ÷ Ticket Total (automático) */}
                      {(() => {
                        const ps = mesesForm.map(m => Math.round(calcPassagens(refModalDetalhePorMes[m.mes]?.total, (Number(m.ticket_pecas) || 0) + (Number(m.ticket_servicos) || 0))))
                        return (
                          <tr>
                            <td className="text-xs font-bold text-emerald-700 px-1 whitespace-nowrap" title="Ref. Total ÷ Ticket Total">Passagens</td>
                            {ps.map((v, i) => <td key={i} className="border rounded p-1 text-right text-xs font-bold bg-emerald-100 border-emerald-200 text-emerald-800">{v > 0 ? fmtInt(v) : '—'}</td>)}
                            <td className="border rounded p-1 text-right text-xs font-bold bg-emerald-200 border-emerald-300 text-emerald-900">{fmtInt(ps.reduce((s, v) => s + v, 0))}</td>
                          </tr>
                        )
                      })()}
                    </tbody>
                  </table>
                </div>
                {!form.empresa_id && <p className="text-xs text-slate-400 mt-1 flex items-center gap-1"><Info size={12}/> Selecione a empresa para ver os totais do mecânico como referência.</p>}
                {form.empresa_id && !form.setor_id && <p className="text-xs text-slate-400 mt-1 flex items-center gap-1"><Info size={12}/> Selecione o Setor para ver a referência de distribuição daquele setor.</p>}
              </div>
            </div>
            {erroModal && <div className="mx-6 mb-2 flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg p-3 text-red-700 text-sm"><AlertTriangle size={15}/> {erroModal}</div>}
            {modoModal === 'visualizar' ? (
              <div className="flex justify-between items-center gap-3 px-6 py-4 border-t border-slate-200">
                <div className="flex gap-2">
                  {canEdit && (
                    <button onClick={() => setModoModal('editar')} className={BTN_SEC}>
                      <Pencil size={14}/> Editar
                    </button>
                  )}
                  {canDelete && (
                    <button
                      onClick={() => { setModalAberto(false); setColabExcluir({ colaborador_id: form.colaborador_id, empresa_id: form.empresa_id, nome: form.colaborador_nome }); setModalExcluirAberto(true) }}
                      className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors">
                      <Trash2 size={14}/> Excluir
                    </button>
                  )}
                </div>
                <button onClick={()=>setModalAberto(false)} className={BTN_SEC}>Fechar</button>
              </div>
            ) : (
              <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-200">
                <button onClick={()=>setModalAberto(false)} className={BTN_SEC} disabled={salvando}>Cancelar</button>
                <button onClick={handleSalvar} className={BTN_PRI} disabled={salvando}>{salvando?<><Loader2 size={15} className="animate-spin"/> Salvando...</>:modoModal==='editar'?'Salvar':'Adicionar'}</button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL EXCLUIR */}
      {modalExcluirAberto && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm">
            <div className="p-6 text-center">
              <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4"><AlertTriangle size={28} className="text-red-600"/></div>
              <h2 className="text-lg font-bold text-slate-800 mb-2">Excluir Consultor</h2>
              <p className="text-sm text-slate-500">Todos os meses de <strong>{colabExcluir?.nome}</strong> para <strong>{filtroAno}</strong> serão excluídos.</p>
            </div>
            <div className="flex gap-3 px-6 pb-6">
              <button onClick={()=>setModalExcluirAberto(false)} className={`${BTN_SEC} flex-1 justify-center`}>Cancelar</button>
              <button onClick={handleExcluir} className="inline-flex items-center justify-center gap-2 flex-1 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"><Trash2 size={15}/> Excluir</button>
            </div>
          </div>
        </div>
      )}

      {/* % POR BOX: quanto cada Box do setor representa do total dos boxes, mês a mês */}
      {boxesAberto && modalAberto && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-black/50 flex items-center justify-center z-[60] p-4" onClick={() => setBoxesAberto(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-bold text-slate-800">% por Box — {form.setor_nome || 'Setor'}</h2>
              <button onClick={() => setBoxesAberto(false)} className="text-slate-400 hover:text-slate-600"><X size={20}/></button>
            </div>
            <div className="overflow-auto flex-1 p-6 space-y-3">
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="border-separate border-spacing-1 p-1" style={{ minWidth: '1200px' }}>
                  <thead>
                    <tr>
                      <th className="text-left text-xs text-slate-500 font-semibold px-1">Box</th>
                      {MESES_ABR.map((m, i) => <th key={i} className="w-24 text-center text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded px-1 py-1">{m}</th>)}
                      <th className="w-24 text-center text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1 py-1">Total Ano</th>
                    </tr>
                  </thead>
                  <tbody>
                    {refBoxesModal.map(b => {
                      const anoBox = Object.values(b.meses).reduce((s, v) => s + v, 0)
                      const anoSetor = Object.values(b.totalMes).reduce((s, v) => s + v, 0)
                      return (
                        <React.Fragment key={b.bId}>
                          <tr>
                            <td rowSpan={2} className="text-xs text-slate-700 font-semibold px-1 whitespace-nowrap align-middle">
                              <span className="inline-flex items-center gap-1.5">
                                <input type="checkbox" checked={boxCalcSel.has(b.bId)} title="Marcar este box para aplicar o % por mês abaixo"
                                  onChange={() => setBoxCalcSel(prev => { const s = new Set(prev); s.has(b.bId) ? s.delete(b.bId) : s.add(b.bId); return s })}
                                  className="h-3.5 w-3.5 accent-indigo-600 cursor-pointer" />
                                {b.nome}
                                {modoModal !== 'visualizar' && (
                                  <button type="button" onClick={() => { usarPctBox(b, boxMesesSel[b.bId]); setBoxesAberto(false) }}
                                    title={(boxMesesSel[b.bId]?.size || 0) > 0 ? 'Usar o % deste box só nos meses marcados (limitado ao disponível)' : 'Usar o % deste box em todos os meses (limitado ao disponível)'}
                                    className="text-[10px] font-semibold text-indigo-600 border border-indigo-200 rounded px-1.5 py-0.5 hover:bg-indigo-50">
                                    {(boxMesesSel[b.bId]?.size || 0) > 0 ? `usar (${boxMesesSel[b.bId].size})` : 'usar'}
                                  </button>
                                )}
                              </span>
                            </td>
                            {Array.from({ length: 12 }, (_, i) => {
                              const tot = b.totalMes[i + 1] || 0
                              const marcado = boxMesesSel[b.bId]?.has(i + 1)
                              const clicavel = modoModal !== 'visualizar' && tot > 0
                              return (
                                <td key={i} onClick={clicavel ? () => toggleBoxMes(b.bId, i + 1) : undefined}
                                  title={clicavel ? (marcado ? 'Clique para desmarcar este mês' : 'Clique para marcar este mês') : ''}
                                  className={`border rounded p-1 text-center text-xs font-mono font-semibold select-none transition-colors ${
                                    marcado ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-amber-50 border-amber-100 text-amber-800'
                                  } ${clicavel ? 'cursor-pointer hover:ring-2 hover:ring-indigo-300' : ''}`}>
                                  {tot > 0 ? fmtPct((b.meses[i + 1] || 0) / tot * 100) : '—'}
                                </td>
                              )
                            })}
                            <td className="bg-amber-100 border border-amber-200 rounded p-1 text-center text-xs font-bold text-amber-800">{anoSetor > 0 ? fmtPct(anoBox / anoSetor * 100) : '—'}</td>
                          </tr>
                          <tr>
                            {Array.from({ length: 12 }, (_, i) => (
                              <td key={i} className="border border-slate-100 rounded p-1 text-right text-[10px] font-mono text-slate-500">{(b.meses[i + 1] || 0) > 0 ? fmtBRL(b.meses[i + 1]) : '—'}</td>
                            ))}
                            <td className="border border-slate-200 rounded p-1 text-right text-[10px] font-mono font-semibold text-slate-600">{fmtBRL(anoBox)}</td>
                          </tr>
                        </React.Fragment>
                      )
                    })}
                    <tr>
                      <td className="text-xs font-bold text-slate-800 px-1">Ref. Total do setor</td>
                      {Array.from({ length: 12 }, (_, i) => {
                        const tot = refBoxesModal[0]?.totalMes[i + 1] || 0
                        return <td key={i} className="bg-slate-100 border border-slate-200 rounded p-1 text-right text-[10px] font-mono font-bold text-slate-700">{tot > 0 ? fmtBRL(tot) : '—'}</td>
                      })}
                      <td className="bg-indigo-50 border border-indigo-200 rounded p-1 text-right text-[10px] font-mono font-bold text-indigo-700">{fmtBRL(Object.values(refBoxesModal[0]?.totalMes || {}).reduce((s, v) => s + v, 0))}</td>
                    </tr>
                    {modoModal !== 'visualizar' && (
                      <tr>
                        <td className="text-xs font-bold text-indigo-700 px-1 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            % a aplicar
                            <span className="text-[10px] font-normal text-slate-400">todos:</span>
                            <span className="w-14 border border-slate-300 rounded bg-white px-0.5 inline-block">
                              <PctInput value="" onChange={v => setBoxCalcPct(() => { const o = {}; for (let m = 1; m <= 12; m++) o[m] = v; return o })} />
                            </span>
                          </span>
                        </td>
                        {Array.from({ length: 12 }, (_, i) => (
                          <td key={i} className="bg-white border border-indigo-200 rounded p-1">
                            <PctInput value={boxCalcPct[i + 1] ?? ''} onChange={v => setBoxCalcPct(prev => ({ ...prev, [i + 1]: v }))} />
                          </td>
                        ))}
                        <td />
                      </tr>
                    )}
                    {calcBox.ativo && (
                      <>
                        <tr>
                          <td className="text-xs font-bold text-emerald-700 px-1 whitespace-nowrap">Resultado (R$)</td>
                          {Array.from({ length: 12 }, (_, i) => (
                            <td key={i} className={`bg-emerald-50 border border-emerald-200 rounded p-1 text-right text-[10px] font-mono font-bold text-emerald-700 ${calcBox.mesesAlvo.has(i + 1) ? '' : 'opacity-40'}`}>{calcBox.valor[i + 1] > 0 ? fmtBRL(calcBox.valor[i + 1]) : '—'}</td>
                          ))}
                          <td className="bg-emerald-100 border border-emerald-300 rounded p-1 text-right text-[10px] font-mono font-bold text-emerald-800">{fmtBRL([...calcBox.mesesAlvo].reduce((s, m) => s + (calcBox.valor[m] || 0), 0))}</td>
                        </tr>
                        <tr>
                          <td className="text-xs font-bold text-indigo-700 px-1 whitespace-nowrap">% deste consultor</td>
                          {Array.from({ length: 12 }, (_, i) => (
                            <td key={i} className={`bg-indigo-50 border border-indigo-200 rounded p-1 text-center text-xs font-mono font-bold text-indigo-700 ${calcBox.mesesAlvo.has(i + 1) ? '' : 'opacity-40'}`}>{calcBox.tot[i + 1] > 0 ? fmtPct(calcBox.valor[i + 1] / calcBox.tot[i + 1] * 100) : '—'}</td>
                          ))}
                          <td />
                        </tr>
                      </>
                    )}
                  </tbody>
                </table>
              </div>
              {/* Aplicar % por mês sobre os boxes marcados (checkbox antes do nome): o consultor recebe o valor
                  resultante, convertido em % da Ref. Total */}
              {modoModal !== 'visualizar' && (
                <div className="flex items-center justify-between gap-3 border border-slate-200 rounded-lg p-3 bg-slate-50">
                  <p className="text-[11px] text-slate-500">
                    Marque o(s) box(es) no quadradinho antes do nome e digite o <strong>% a aplicar</strong> em cada mês (pode ser diferente por mês; mês vazio não muda). O consultor fica com o <strong>Resultado (R$)</strong>, e na tela dele aparece o % equivalente sobre a Ref. Total. Nunca passa do disponível no setor.
                  </p>
                  <button type="button" disabled={!calcBox.ativo} onClick={aplicarCalcBox}
                    className="shrink-0 px-3 py-1.5 rounded-md text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40">
                    Aplicar no consultor
                  </button>
                </div>
              )}
              <p className="text-[11px] text-slate-500">
                Use o % do box que o consultor atende como "% deste consultor". Clique nos % para marcar meses: o botão <strong>usar</strong> copia só os meses marcados daquele box; sem nada marcado, copia todos. Nunca passa do disponível no setor. O % de cada box é sobre a Ref. Total (boxes + Terceiro), então % × Ref. Total dá exatamente o valor do box.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* EDITAR POR MÊS: todos os consultores de um Setor, um único mês, numa grade só */}
      {modalMesAberto && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-6xl max-h-[95vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-lg font-bold text-slate-800">Editar Consultores por Mês</h2>
              <button onClick={() => setModalMesAberto(false)} className="text-slate-400 hover:text-slate-600"><X size={20}/></button>
            </div>
            <div className="overflow-auto flex-1 p-6 space-y-4">
              {!empresaUnica(filtroEmpresa) ? (
                <div className="flex items-center justify-center py-10 text-slate-400 text-sm border border-dashed border-slate-200 rounded-xl">
                  Selecione uma única empresa no filtro do topo pra usar a edição por mês.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div><label className={LBL}>Setor *</label>
                      <select className={SEL} value={mesEdSetorId} onChange={e => setMesEdSetorId(e.target.value)}>
                        <option value="">Selecione...</option>
                        {setoresDisponiveis.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
                      </select></div>
                    <div><label className={LBL}>Mês *</label>
                      <select className={SEL} value={mesEdMes ?? ''} onChange={e => setMesEdMes(e.target.value ? Number(e.target.value) : null)}>
                        <option value="">Selecione...</option>
                        {MESES_ABR.map((m, i) => <option key={i} value={i+1}>{m}</option>)}
                      </select></div>
                  </div>

                  {!mesEdSetorId || !mesEdMes ? (
                    <div className="flex items-center justify-center py-10 text-slate-400 text-sm border border-dashed border-slate-200 rounded-xl">
                      Selecione o Setor e o Mês pra listar os consultores.
                    </div>
                  ) : mesEdLinhas.length === 0 ? (
                    <div className="flex items-center justify-center py-10 text-slate-400 text-sm border border-dashed border-slate-200 rounded-xl">
                      Nenhum consultor encontrado neste setor.
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-4 text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                        <span>Ref. Peças: <strong className="text-slate-700">{fmtBRL(mesEdRef.pecas)}</strong></span>
                        <span>Ref. Serviços: <strong className="text-slate-700">{fmtBRL(mesEdRef.servicos)}</strong></span>
                        <span className={pctMesEstourado ? 'text-red-600 font-bold' : ''}>% distribuída no setor: <strong>{pctTotalLinhasMes.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</strong> / 100%</span>
                        {boxesMes.linhas.length > 0 && (
                          <button type="button" onClick={() => setBoxesMesAberto(v => !v)}
                            className={`ml-auto text-[11px] font-semibold border rounded px-2 py-0.5 transition-colors ${boxesMesAberto ? 'bg-indigo-600 border-indigo-600 text-white' : 'text-indigo-600 border-indigo-200 bg-white hover:bg-indigo-50'}`}>
                            % por Box
                          </button>
                        )}
                      </div>
                      {boxesMesAberto && boxesMes.linhas.length > 0 && (
                        <div className="border border-indigo-200 rounded-lg p-3 space-y-3 bg-indigo-50/30">
                          <div className="text-xs font-bold text-slate-600 uppercase tracking-wide">% por Box — {mesEdSetorNome} ({MESES_ABR[mesEdMes - 1]})</div>
                          <table className="w-full text-xs">
                            <thead className="text-slate-500">
                              <tr>
                                <th className="text-left px-2 py-1 font-semibold">Box</th>
                                <th className="text-right px-2 py-1 font-semibold">Valor (R$)</th>
                                <th className="text-right px-2 py-1 font-semibold">% da Ref. Total</th>
                              </tr>
                            </thead>
                            <tbody>
                              {boxesMes.linhas.map(b => (
                                <tr key={b.bId} className="border-t border-indigo-100">
                                  <td className="px-2 py-1">
                                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                      <input type="checkbox" checked={boxesMesSel.has(b.bId)} className="h-3.5 w-3.5 accent-indigo-600"
                                        onChange={() => setBoxesMesSel(prev => { const s = new Set(prev); s.has(b.bId) ? s.delete(b.bId) : s.add(b.bId); return s })} />
                                      <span className="font-semibold text-slate-700">{b.nome}</span>
                                    </label>
                                  </td>
                                  <td className="px-2 py-1 text-right font-mono text-slate-700">{fmtBRL(b.valor)}</td>
                                  <td className="px-2 py-1 text-right font-mono font-semibold text-amber-800">{boxesMes.refTotal > 0 ? fmtPct(b.valor / boxesMes.refTotal * 100) : '—'}</td>
                                </tr>
                              ))}
                              <tr className="border-t-2 border-indigo-200 font-bold text-slate-800">
                                <td className="px-2 py-1">Ref. Total do setor</td>
                                <td className="px-2 py-1 text-right font-mono">{fmtBRL(boxesMes.refTotal)}</td>
                                <td className="px-2 py-1 text-right font-mono">{fmtPct(100)}</td>
                              </tr>
                            </tbody>
                          </table>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs text-slate-600">Aplicar</span>
                            <span className="w-16 border border-slate-300 rounded bg-white px-0.5 inline-block"><PctInput value={boxesMesPct} onChange={v => setBoxesMesPct(v)} /></span>
                            <span className="text-xs text-slate-600">dos boxes marcados no consultor</span>
                            <select value={boxesMesColab} onChange={e => setBoxesMesColab(e.target.value)} className="border border-slate-300 rounded-md px-2 py-1 text-xs bg-white">
                              <option value="">Selecione...</option>
                              {mesEdLinhas.map(l => <option key={l.colaborador_id} value={l.colaborador_id}>{l.colaborador_nome}</option>)}
                            </select>
                            <span className="text-xs text-slate-500">
                              = <strong className="text-emerald-700">{fmtBRL(boxesMesResultado)}</strong>
                              {boxesMes.refTotal > 0 && boxesMesResultado > 0 && <> → <strong className="text-indigo-700">{fmtPct(boxesMesResultado / boxesMes.refTotal * 100)}</strong> no consultor</>}
                            </span>
                            <button type="button" onClick={aplicarBoxesMes} disabled={!boxesMesColab || !(boxesMesResultado > 0)}
                              className="ml-auto px-3 py-1 rounded-md text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40">
                              Aplicar
                            </button>
                          </div>
                          <p className="text-[11px] text-slate-500">Marque o(s) box(es), informe o % (100% = o box inteiro), escolha o consultor e clique em Aplicar. O % do consultor vira o equivalente sobre a Ref. Total, então a meta dele bate com o valor calculado. Pode repetir para outros consultores e depois clicar em Salvar Mês.</p>
                        </div>
                      )}
                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="border-separate border-spacing-1 p-1 w-full">
                          <thead>
                            <tr>
                              <th className="text-left text-xs text-slate-500 font-semibold px-1 sticky left-0 bg-white">Colaborador</th>
                              <th className="w-24 text-center text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded px-1 py-1">% Distribuição</th>
                              <th className="w-24 text-center text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded px-1 py-1">Meta Margem Peças (%)</th>
                              <th className="w-24 text-center text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded px-1 py-1">Meta Margem Serviços (%)</th>
                              <th className="w-24 text-center text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded px-1 py-1">Ticket Peças (R$)</th>
                              <th className="w-24 text-center text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded px-1 py-1">Ticket Serviços (R$)</th>
                              <th className="w-28 text-center text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1 py-1">Meta Peças (R$)</th>
                              <th className="w-28 text-center text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-1 py-1">Meta Serviços (R$)</th>
                              <th className="w-28 text-center text-xs font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1 py-1">Meta Total (R$)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {mesEdLinhas.map(l => {
                              const calc = calcMetaLinhaConsultor(l)
                              return (
                                <tr key={l.colaborador_id}>
                                  <td className="text-xs text-slate-700 px-1 whitespace-nowrap sticky left-0 bg-white">{l.colaborador_nome}</td>
                                  <td className="bg-white border border-slate-200 rounded p-1"><PctInput value={l.percentual} onChange={v => setLinhaMesCampo(l.colaborador_id, 'percentual', v)} /></td>
                                  <td className="bg-white border border-slate-200 rounded p-1"><PctInput value={l.margem_pecas_pct} onChange={v => setLinhaMesCampo(l.colaborador_id, 'margem_pecas_pct', v)} /></td>
                                  <td className="bg-white border border-slate-200 rounded p-1"><PctInput value={l.margem_servicos_pct} onChange={v => setLinhaMesCampo(l.colaborador_id, 'margem_servicos_pct', v)} /></td>
                                  <td className="bg-white border border-slate-200 rounded p-1"><MoneyInput value={l.ticket_pecas} onChange={v => setLinhaMesCampo(l.colaborador_id, 'ticket_pecas', v)} /></td>
                                  <td className="bg-white border border-slate-200 rounded p-1"><MoneyInput value={l.ticket_servicos} onChange={v => setLinhaMesCampo(l.colaborador_id, 'ticket_servicos', v)} /></td>
                                  <td className="bg-emerald-50 border border-emerald-100 rounded p-1 text-right text-xs font-mono text-emerald-700">{calc.pecas > 0 ? fmtBRL(calc.pecas) : '—'}</td>
                                  <td className="bg-emerald-50 border border-emerald-100 rounded p-1 text-right text-xs font-mono text-emerald-700">{calc.servicos > 0 ? fmtBRL(calc.servicos) : '—'}</td>
                                  <td className="bg-indigo-50 border border-indigo-100 rounded p-1 text-right text-xs font-mono font-semibold text-indigo-700">{calc.total > 0 ? fmtBRL(calc.total) : '—'}</td>
                                </tr>
                              )
                            })}
                          </tbody>
                          <tfoot>
                            <tr>
                              <td className="text-xs font-bold text-slate-700 px-1 whitespace-nowrap sticky left-0 bg-white">Total</td>
                              <td colSpan={5} className="bg-slate-50 border border-slate-200 rounded p-1" />
                              <td className="bg-emerald-100 border border-emerald-300 rounded p-1 text-right text-xs font-bold text-emerald-800">
                                {(() => { const t = mesEdLinhas.reduce((s, l) => s + calcMetaLinhaConsultor(l).pecas, 0); return t > 0 ? fmtBRL(t) : '—' })()}
                              </td>
                              <td className="bg-emerald-100 border border-emerald-300 rounded p-1 text-right text-xs font-bold text-emerald-800">
                                {(() => { const t = mesEdLinhas.reduce((s, l) => s + calcMetaLinhaConsultor(l).servicos, 0); return t > 0 ? fmtBRL(t) : '—' })()}
                              </td>
                              <td className="bg-indigo-100 border border-indigo-300 rounded p-1 text-right text-xs font-bold text-indigo-800">
                                {(() => { const t = mesEdLinhas.reduce((s, l) => s + calcMetaLinhaConsultor(l).total, 0); return t > 0 ? fmtBRL(t) : '—' })()}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </>
                  )}
                </>
              )}
              {erroMes && (
                <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-lg p-3 text-red-700 text-sm">
                  <AlertTriangle size={15} /> {erroMes}
                </div>
              )}
            </div>
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-200">
              <button onClick={() => setModalMesAberto(false)} className={BTN_SEC} disabled={salvandoMes}>Cancelar</button>
              <button onClick={salvarMesEmLote} className={BTN_PRI} disabled={salvandoMes || !mesEdSetorId || !mesEdMes || mesEdLinhas.length === 0}>
                {salvandoMes ? <><Loader2 size={15} className="animate-spin"/> Salvando...</> : 'Salvar Mês'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
