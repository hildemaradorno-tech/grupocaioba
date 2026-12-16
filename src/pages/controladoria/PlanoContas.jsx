import React, { useEffect, useMemo, useState } from 'react'
import { Plus, ListTree, Search, FolderOpen, FolderClosed, FileText, FileSpreadsheet, ChevronRight, ChevronsDownUp, ChevronsUpDown, DownloadCloud, AlertTriangle, Link2, ArrowRightLeft } from 'lucide-react'
import ImportarPlanoContasModal from './ImportarPlanoContasModal'
import AtualizarPlanoSharePointModal, { situacaoArquivo } from './AtualizarPlanoSharePointModal'
import MenuEngrenagem from '../../components/MenuEngrenagem'
import { useAuth } from '../../context/AuthContext'
import PermissionActionButtons from '../../components/PermissionActionButtons'
import { apiService } from '../../services/api'
import { CabecalhoControladoria, ModalForm, ConfirmarExclusao, BadgeAtivo, INPUT, LABEL, mensagemErro } from './ControladoriaNav'

const MENU = 'controladoria/plano-contas'
const FORM_VAZIO = { empresa_id: '', codigo: '', descricao: '', conta_reduzida: '', conta_referencial: '', tipo: 'ANALITICA', natureza: 'DEVEDORA', conta_pai_id: '', linha_dre_id: '', demonstrativo: '', cr_visual_id: '', ativo: true }
// Tipo de Conta: em qual demonstrativo a conta entra.
const DEMONSTRATIVOS = { DRE: { label: 'DRE', cor: 'bg-violet-50 text-violet-700 border-violet-200' }, BALANCO: { label: 'Balanço Patrimonial', cor: 'bg-teal-50 text-teal-700 border-teal-200' } }
const SEM_EMPRESA = '__sem'
// Nome da empresa primeiro; código depois, entre parênteses (02/12/2026)
const nomeEmpresa = (e) => e ? `${e.empresa_fantasia || e.nome_empresa} (${e.codigo_empresa})` : ''

// Ordena em árvore (pai antes dos filhos, irmãos por código) e calcula o nível de cada conta.
// Conta cujo pai sumiu (ou ciclo) vira raiz, pra nunca desaparecer da lista.
function montarArvore(contas) {
  const porPai = new Map()
  const ids = new Set(contas.map(c => c.id))
  for (const c of contas) {
    const pai = c.conta_pai_id && ids.has(c.conta_pai_id) && c.conta_pai_id !== c.id ? c.conta_pai_id : null
    if (!porPai.has(pai)) porPai.set(pai, [])
    porPai.get(pai).push(c)
  }
  for (const lista of porPai.values()) lista.sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }))
  const saida = []
  const visitados = new Set()
  const visitar = (pai, nivel) => {
    for (const c of porPai.get(pai) || []) {
      if (visitados.has(c.id)) continue
      visitados.add(c.id)
      saida.push({ ...c, nivel })
      visitar(c.id, nivel + 1)
    }
  }
  visitar(null, 0)
  for (const c of contas) if (!visitados.has(c.id)) saida.push({ ...c, nivel: 0 })
  return saida
}

// Ids da conta e de todos os descendentes — não podem ser escolhidos como "conta pai" dela.
function descendentes(contas, id) {
  const resultado = new Set([id])
  let mudou = true
  while (mudou) {
    mudou = false
    for (const c of contas) if (c.conta_pai_id && resultado.has(c.conta_pai_id) && !resultado.has(c.id)) { resultado.add(c.id); mudou = true }
  }
  return resultado
}

export default function PlanoContas() {
  const [contas, setContas] = useState([])
  const [crVisuais, setCrVisuais] = useState([]) // Centro de Resultado (PARA) — padrão da conta no orçamento
  const [linhasDre, setLinhasDre] = useState([]) // linhas da DRE (aba DRE) — só as do tipo A recebem contas
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busca, setBusca] = useState('')
  const [filtroDemonstrativo, setFiltroDemonstrativo] = useState('') // '' | DRE | BALANCO | __sem
  const [aplicarFilhas, setAplicarFilhas] = useState(true)
  const [abertas, setAbertas] = useState(() => new Set()) // contas expandidas na árvore (começa tudo recolhido)
  const [empresas, setEmpresas] = useState([])
  const [selecionados, setSelecionados] = useState(() => new Set()) // contas marcadas para definir o Cód. Grupo DRE em lote
  const [loteDre, setLoteDre] = useState('') // Cód. Grupo DRE escolhido na barra de lote
  const [aplicandoLote, setAplicandoLote] = useState(false)
  const [deParaTodas, setDeParaTodas] = useState(false) // De Para: aplicar também no mesmo código das outras empresas
  const [modoDre, setModoDre] = useState(false) // com "Contas do Cód. Grupo DRE": cascata Linha da DRE › conta › analíticas
  const [dreFechadas, setDreFechadas] = useState(() => new Set()) // linhas da DRE recolhidas no Modo DRE
  const [soDePara, setSoDePara] = useState(false) // filtro: só contas analíticas com De Para
  const [soVinculaveis, setSoVinculaveis] = useState(false) // só as contas do Cód. Grupo DRE (logo antes das analíticas)
  const [soSemDre, setSoSemDre] = useState(false) // mostra só as contas de DRE sem Cód. Grupo DRE
  const [alertaAberto, setAlertaAberto] = useState(false) // lista de empresas do alerta (sem empresa selecionada)
  const [filtroEmpresa, setFiltroEmpresa] = useState('') // id da empresa | SEM_EMPRESA
  const [modalImportarAberto, setModalImportarAberto] = useState(false)
  const [modalSharePointAberto, setModalSharePointAberto] = useState(false)
  const [avisoSharePoint, setAvisoSharePoint] = useState([]) // arquivos do SharePoint com atualização pendente

  const [modalAberto, setModalAberto] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(FORM_VAZIO)
  const [erroModal, setErroModal] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const [excluir, setExcluir] = useState(null)

  const { hasActionOrDefault } = useAuth()
  const canEdit = hasActionOrDefault(MENU, 'editar')

  const loadData = async () => {
    setLoading(true)
    setError(null)
    try {
      const [c, e, d, v] = await Promise.all([apiService.getCtbPlanoContas(), apiService.getEmpresas(), apiService.getCtbDreLinhas(), apiService.getCtbCrVisuais()])
      setCrVisuais(v)
      setContas(c)
      setEmpresas(e)
      setLinhasDre(d)
    } catch (err) {
      setError(err.message || String(err))
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { loadData() }, [])

  // Ao abrir a aba: confere (só nome e data, sem baixar) se algum arquivo de plano de contas do
  // SharePoint é mais novo que a última atualização — se for, mostra o aviso com o botão Atualizar.
  const verificarSharePoint = async () => {
    try {
      const [sp, vs] = await Promise.all([apiService.getArquivosPlanoContasSharePoint(false), apiService.getCtbPlanoContasArquivos()])
      const porNome = Object.fromEntries(vs.map(v => [v.arquivo, v]))
      setAvisoSharePoint((sp.arquivos || []).filter(a => situacaoArquivo(a, porNome[a.nome]) !== 'em_dia'))
    } catch {
      setAvisoSharePoint([]) // SharePoint fora do ar ou backend sem acesso: só não avisa
    }
  }
  useEffect(() => { if (canEdit) verificarSharePoint() }, [canEdit]) // eslint-disable-line react-hooks/exhaustive-deps

  // Cada empresa tem o seu plano: o seletor lista só as empresas que têm conta cadastrada.
  // Em ordem alfabética pelo nome (não pelo código).
  const empresasComPlano = useMemo(
    () => empresas.filter(e => contas.some(c => c.empresa_id === e.id))
      .sort((a, b) => (a.empresa_fantasia || a.nome_empresa || '').localeCompare(b.empresa_fantasia || b.nome_empresa || '', 'pt-BR')),
    [empresas, contas]
  )
  const temSemEmpresa = useMemo(() => contas.some(c => !c.empresa_id), [contas])
  // A tela abre sem empresa escolhida ("Selecione a empresa"); só limpa se a escolhida deixar de existir.
  useEffect(() => {
    if (!filtroEmpresa) return
    const valido = filtroEmpresa === SEM_EMPRESA ? temSemEmpresa : empresasComPlano.some(e => e.id === filtroEmpresa)
    if (!valido) setFiltroEmpresa('')
  }, [empresasComPlano, temSemEmpresa, filtroEmpresa])
  const contasDaEmpresa = useMemo(
    () => contas.filter(c => filtroEmpresa === SEM_EMPRESA ? !c.empresa_id : c.empresa_id === filtroEmpresa),
    [contas, filtroEmpresa]
  )

  // Linha da DRE: vinculada na conta logo acima das analíticas; as contas de baixo herdam a do pai mais próximo.
  const linhasDreA = useMemo(() => linhasDre.filter(l => l.tipo === 'A').sort((a, b) => a.ordem - b.ordem), [linhasDre])
  const linhaDrePorId = useMemo(() => Object.fromEntries(linhasDre.map(l => [l.id, l])), [linhasDre])
  const contaPorId = useMemo(() => new Map(contas.map(c => [c.id, c])), [contas])
  const linhaDreEfetiva = (c) => {
    let atual = c
    for (let i = 0; atual && i < 30; i++) {
      if (atual.linha_dre_id && linhaDrePorId[atual.linha_dre_id]) return { linha: linhaDrePorId[atual.linha_dre_id], herdada: atual.id !== c.id }
      atual = atual.conta_pai_id ? contaPorId.get(atual.conta_pai_id) : null
    }
    return null
  }
  const rotuloDre = (l) => `${l.codigo_grupo} · ${l.descricao}`

  // Seleção em lote: só nas contas que podem receber Cód. Grupo DRE (Tipo de Conta DRE):
  //  • a sintética logo acima das analíticas (TODAS as filhas são analíticas) — é onde o vínculo é feito;
  //    sintética que também tem sintética embaixo (ex.: 3.1.1.04 VENDA SERVIÇOS) não entra; analítica nunca entra.
  const temFilhaAnalitica = useMemo(() => {
    const comAnalitica = new Set()
    const comSintetica = new Set()
    for (const c of contas) {
      if (!c.conta_pai_id) continue
      ;(c.tipo === 'ANALITICA' ? comAnalitica : comSintetica).add(c.conta_pai_id)
    }
    return new Set([...comAnalitica].filter(id => !comSintetica.has(id)))
  }, [contas])

  // Alerta "sem Cód. Grupo DRE": analíticas de DRE (ativas) sem grupo nelas nem acima. O botão mostra a conta ONDE O
  // VÍNCULO É FEITO: a sintética logo acima das analíticas (todas as filhas analíticas); só quando a analítica fica
  // embaixo de uma sintética que também tem sintética (exceção) é a própria analítica.
  const contasSemDre = useMemo(() => {
    const m = new Map()
    for (const c of contas) {
      if (c.tipo !== 'ANALITICA' || c.demonstrativo !== 'DRE' || c.ativo === false || linhaDreEfetiva(c)) continue
      const pai = c.conta_pai_id && temFilhaAnalitica.has(c.conta_pai_id) ? contaPorId.get(c.conta_pai_id) : null
      const alvo = pai || c
      m.set(alvo.id, alvo)
    }
    return [...m.values()]
  }, [contas, linhaDrePorId, contaPorId, temFilhaAnalitica]) // eslint-disable-line react-hooks/exhaustive-deps
  const semDreIds = useMemo(() => new Set(contasSemDre.map(c => c.id)), [contasSemDre])
  const semDrePorEmpresa = useMemo(() => {
    const m = new Map()
    for (const c of contasSemDre) m.set(c.empresa_id || SEM_EMPRESA, (m.get(c.empresa_id || SEM_EMPRESA) || 0) + 1)
    return m
  }, [contasSemDre])
  const qtdSemDre = filtroEmpresa ? (semDrePorEmpresa.get(filtroEmpresa) || 0) : contasSemDre.length
  useEffect(() => { if (!filtroEmpresa || !qtdSemDre) setSoSemDre(false) }, [filtroEmpresa, qtdSemDre])
  useEffect(() => { if (!filtroEmpresa) { setSoVinculaveis(false); setSoDePara(false) } }, [filtroEmpresa])
  useEffect(() => { if (soSemDre) setSoVinculaveis(false) }, [soSemDre])
  useEffect(() => { if (soVinculaveis) setSoSemDre(false) }, [soVinculaveis])

  // Exceções (01/12/2026, para a DRE igual ao Power BI): analítica que já tem grupo próprio (aba "De Para" da planilha
  // Plano de Contas - Padrão) ou que fica direto embaixo de uma sintética que não é a penúltima (ex.: 3.1.1.04.03).
  const analiticaExcecao = (c) => c.tipo === 'ANALITICA' && (!!c.linha_dre_id || (!!c.conta_pai_id && !temFilhaAnalitica.has(c.conta_pai_id)))
  const vinculavel = (c) => c.demonstrativo === 'DRE' && ((c.tipo === 'SINTETICA' && temFilhaAnalitica.has(c.id)) || analiticaExcecao(c))
  const qtdDePara = useMemo(() => contasDaEmpresa.filter(c => c.tipo === 'ANALITICA' && c.linha_dre_id).length, [contasDaEmpresa])
  // Botão "Contas do Cód. Grupo DRE": só as contas onde o vínculo é feito (vinculadas e em branco).
  const qtdVinculaveis = useMemo(() => {
    const lista = contasDaEmpresa.filter(vinculavel)
    return { total: lista.length, vinculadas: lista.filter(c => c.linha_dre_id).length }
  }, [contasDaEmpresa, temFilhaAnalitica]) // eslint-disable-line react-hooks/exhaustive-deps

  const arvore = useMemo(() => montarArvore(contasDaEmpresa), [contasDaEmpresa])
  const filtrando = !!busca.trim() || !!filtroDemonstrativo || soSemDre || soVinculaveis || soDePara
  // Quantos filhos diretos cada conta tem (só as que têm filhos ganham o botão de expandir).
  const filhosPorConta = useMemo(() => {
    const m = new Map()
    for (const c of contasDaEmpresa) if (c.conta_pai_id) m.set(c.conta_pai_id, (m.get(c.conta_pai_id) || 0) + 1)
    return m
  }, [contasDaEmpresa])
  const visiveis = useMemo(() => {
    const t = busca.trim().toLowerCase()
    let lista = arvore
    if (soSemDre) lista = lista.filter(c => semDreIds.has(c.id))
    if (soVinculaveis) lista = lista.filter(vinculavel)
    if (soDePara) lista = lista.filter(c => c.tipo === 'ANALITICA' && c.linha_dre_id)
    if (filtroDemonstrativo) lista = lista.filter(c => filtroDemonstrativo === '__sem' ? !c.demonstrativo : c.demonstrativo === filtroDemonstrativo)
    if (t) lista = lista.filter(c => c.codigo.toLowerCase().includes(t) || c.descricao.toLowerCase().includes(t) || (c.conta_reduzida || '').includes(t))
    // Modo DRE: Linha da DRE (cabeçalho) › contas vinculadas a ela › analíticas de cada sintética vinculada.
    if (soVinculaveis && modoDre) {
      const saida = []
      const porGrupo = new Map()
      for (const c of lista) { const g = c.linha_dre_id || '__sem'; if (!porGrupo.has(g)) porGrupo.set(g, []); porGrupo.get(g).push(c) }
      const ordemConta = (a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true })
      const grupos = [...linhasDreA.map(l => ({ key: l.id, linha: l })), { key: '__sem', linha: null }].filter(g => porGrupo.has(g.key))
      for (const g of grupos) {
        const contasG = porGrupo.get(g.key).sort(ordemConta)
        saida.push({ __dre: true, id: 'dre:' + g.key, key: g.key, linha: g.linha, qtd: contasG.length })
        if (dreFechadas.has(g.key)) continue
        for (const c of contasG) {
          saida.push({ ...c, __recuo: 22, __k: g.key + '>' + c.id })
          if (c.tipo === 'SINTETICA') {
            for (const a of contasDaEmpresa.filter(x => x.conta_pai_id === c.id && x.tipo === 'ANALITICA' && !x.linha_dre_id /* com De Para aparece só no grupo PARA */).sort(ordemConta)) saida.push({ ...a, __recuo: 44, __k: c.id + '>' + a.id })
          }
        }
      }
      return saida
    }
    if (filtrando) return lista // buscando/filtrando: lista achatada, sem recolher
    // Árvore recolhível: a árvore vem em pré-ordem, então tudo abaixo de uma conta fechada é pulado
    // até voltar a um nível igual ou acima dela.
    const saida = []
    let escondeAbaixoDe = null
    for (const c of lista) {
      if (escondeAbaixoDe !== null && c.nivel > escondeAbaixoDe) continue
      escondeAbaixoDe = null
      saida.push(c)
      if (filhosPorConta.get(c.id) && !abertas.has(c.id)) escondeAbaixoDe = c.nivel
    }
    return saida
  }, [arvore, busca, filtroDemonstrativo, filtrando, filhosPorConta, abertas, soSemDre, semDreIds, soVinculaveis, temFilhaAnalitica, soDePara, modoDre, dreFechadas, linhasDreA, contasDaEmpresa])

  const alternar = (id) => setAbertas(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const expandirTudo = () => setAbertas(new Set(contasDaEmpresa.filter(c => filhosPorConta.get(c.id)).map(c => c.id)))
  const retrairTudo = () => setAbertas(new Set())

  // Conta pai: só da mesma empresa do formulário.
  const opcoesPai = useMemo(() => {
    const bloqueados = editingId ? descendentes(contas, editingId) : new Set()
    const daEmpresa = contas.filter(c => (c.empresa_id || '') === (form.empresa_id || ''))
    return montarArvore(daEmpresa).filter(c => c.tipo === 'SINTETICA' && !bloqueados.has(c.id))
  }, [contas, editingId, form.empresa_id])

  const abrirIncluir = (pai = null) => {
    setEditingId(null)
    const empresa_id = pai ? (pai.empresa_id || '') : (filtroEmpresa === SEM_EMPRESA ? '' : filtroEmpresa)
    setForm({ ...FORM_VAZIO, empresa_id, conta_pai_id: pai?.id || '', codigo: pai ? `${pai.codigo}.` : '', demonstrativo: pai?.demonstrativo || '' })
    setAplicarFilhas(true)
    setDeParaTodas(false)
    setErroModal(null)
    setModalAberto(true)
  }
  const abrirEditar = (c) => {
    setEditingId(c.id)
    setForm({
      empresa_id: c.empresa_id || '', codigo: c.codigo, descricao: c.descricao, tipo: c.tipo, natureza: c.natureza,
      conta_reduzida: c.conta_reduzida || '', conta_referencial: c.conta_referencial || '',
      conta_pai_id: c.conta_pai_id || '', linha_dre_id: c.linha_dre_id || '', demonstrativo: c.demonstrativo || '', cr_visual_id: c.cr_visual_id || '', ativo: c.ativo ?? true,
    })
    setAplicarFilhas(true)
    setDeParaTodas(false)
    setErroModal(null)
    setModalAberto(true)
  }

  const handleSalvar = async () => {
    setSalvando(true)
    setErroModal(null)
    try {
      // Só conta Analítica entra na DRE — Sintética só agrupa.
      await apiService.salvarCtbPlanoConta(editingId, { ...form, linha_dre_id: form.demonstrativo === 'BALANCO' ? null : form.linha_dre_id })
      // Sintética: o Tipo de Conta pode descer pra todas as contas abaixo dela.
      // De Para (analítica) ou Cód. Grupo DRE (sintética): também nas outras empresas com a mesma conta.
      if (form.demonstrativo === 'DRE' && deParaTodas) {
        const ids = (await apiService.getCtbContasMesmoCodigo(form.codigo.trim(), form.tipo)).map(c => c.id)
        if (ids.length) await apiService.definirCtbLinhaDreContas(ids, form.linha_dre_id || null)
      }
      if (editingId && form.tipo === 'SINTETICA' && aplicarFilhas) {
        const abaixo = [...descendentes(contas, editingId)].filter(id => id !== editingId)
        if (abaixo.length) await apiService.definirCtbDemonstrativo(abaixo, form.demonstrativo || null)
      }
      await loadData()
      setModalAberto(false)
    } catch (err) {
      setErroModal(mensagemErro(err, 'uma conta'))
    } finally {
      setSalvando(false)
    }
  }

  const handleExcluir = async () => {
    try {
      await apiService.deleteCtbPlanoConta(excluir.id)
      await loadData()
    } catch (err) {
      alert('Erro ao excluir: ' + (err.message || String(err)))
    } finally {
      setExcluir(null)
    }
  }

  const podeSelecionar = canEdit && visiveis.some(vinculavel)
  useEffect(() => { setSelecionados(new Set()); setLoteDre('') }, [filtroEmpresa, soSemDre, soVinculaveis])
  const alternarSel = (id) => setSelecionados(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const visiveisVinculaveis = visiveis.filter(vinculavel)
  const todasVisiveisMarcadas = visiveisVinculaveis.length > 0 && visiveisVinculaveis.every(c => selecionados.has(c.id))

  // Grava o Cód. Grupo DRE escolhido em todas as contas marcadas (vazio = tira o vínculo) e atualiza a tela sem recarregar.
  const aplicarDreLote = async () => {
    const ids = [...selecionados]
    if (!ids.length || !loteDre) return
    setAplicandoLote(true)
    try {
      await apiService.definirCtbLinhaDreContas(ids, loteDre || null)
      const marcados = new Set(ids)
      setContas(cs => cs.map(c => marcados.has(c.id) ? { ...c, linha_dre_id: loteDre || null } : c))
      setSelecionados(new Set())
    } catch (err) {
      setError('Erro ao gravar o Cód. Grupo DRE: ' + (err.message || String(err)))
    } finally {
      setAplicandoLote(false)
    }
  }

  const qtdFilhos = (id) => contas.filter(c => c.conta_pai_id === id).length

  return (
    <div className="p-6 space-y-4 max-w-screen-xl">
      <CabecalhoControladoria
        descricao="Plano de Contas: estrutura hierárquica das contas contábeis de cada empresa, separadas em DRE e Balanço Patrimonial."
        acao={canEdit && (
          <MenuEngrenagem itens={[
            { icon: Plus, cor: 'text-indigo-600', titulo: 'Incluir Conta', descricao: 'Cadastra uma conta no plano da empresa selecionada', onClick: () => abrirIncluir() },
            { icon: DownloadCloud, cor: 'text-sky-600', titulo: 'Atualizar do SharePoint', descricao: 'Lê os arquivos "planoconta" da pasta Contabilidade › 1 - Plano de Contas e aplica nas empresas de cada arquivo', onClick: () => setModalSharePointAberto(true) },
            { icon: FileSpreadsheet, cor: 'text-emerald-600', titulo: 'Importar Plano de Contas', descricao: 'Arquivo do computador — Dealer.net (.xlsx) ou .txt: cria as novas e atualiza as alteradas, por empresa', onClick: () => setModalImportarAberto(true) },
          ]} />
        )}
      />

      {canEdit && avisoSharePoint.length > 0 && (
        <div className="flex items-center gap-3 bg-sky-50 border border-sky-200 rounded-lg px-4 py-2.5">
          <DownloadCloud className="h-4 w-4 text-sky-600 shrink-0" />
          <p className="text-xs text-sky-800 flex-1">
            <strong>{avisoSharePoint.length} arquivo(s) de plano de contas no SharePoint</strong> com atualização pendente: {avisoSharePoint.map(a => a.nome).join(', ')}.
          </p>
          <button type="button" onClick={() => setModalSharePointAberto(true)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-sky-600 hover:bg-sky-700 shrink-0">Ver e atualizar</button>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-slate-500">Carregando...</div>
      ) : error ? (
        <div className="bg-yellow-50 border border-yellow-200 rounded p-6">
          <h2 className="text-lg font-semibold mb-2">Erro ao carregar dados</h2>
          <p className="mb-4 text-sm text-slate-700">{error}</p>
          <button onClick={loadData} className="bg-blue-600 text-white px-4 py-2 rounded-md text-sm">Tentar novamente</button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-3 flex-wrap">
            {/* Só as empresas que têm plano cadastrado; INPUT sem w-full pra caber no tamanho do nome. */}
            {(empresasComPlano.length > 0 || temSemEmpresa) && (
              <select value={filtroEmpresa} onChange={e => setFiltroEmpresa(e.target.value)} className={`${INPUT.replace('w-full ', '')} w-auto shrink-0 pr-7`}>
                <option value="">Selecione a empresa</option>
                {empresasComPlano.map(e => <option key={e.id} value={e.id}>{nomeEmpresa(e)}</option>)}
                {temSemEmpresa && <option value={SEM_EMPRESA}>Sem empresa</option>}
              </select>
            )}
            <select value={filtroDemonstrativo} onChange={e => setFiltroDemonstrativo(e.target.value)} className={`${INPUT.replace('w-full ', '')} w-auto shrink-0 pr-7`}>
              <option value="">Todos os tipos de conta</option>
              <option value="DRE">DRE</option>
              <option value="BALANCO">Balanço Patrimonial</option>
              <option value="__sem">Sem tipo de conta</option>
            </select>
            {filtroEmpresa && qtdVinculaveis.total > 0 && (
              <button type="button" onClick={() => setSoVinculaveis(v => !v)}
                title={soVinculaveis ? 'Mostrar todas as contas' : 'Mostrar só as contas que recebem o Cód. Grupo DRE (logo antes das analíticas), vinculadas e em branco'}
                className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-bold transition-colors ${soVinculaveis ? 'bg-violet-600 border-violet-600 text-white' : 'bg-violet-50 border-violet-300 text-violet-700 hover:bg-violet-100'}`}>
                <Link2 className="h-3.5 w-3.5" /> Contas do Cód. Grupo DRE
                <span className={`font-semibold ${soVinculaveis ? 'text-violet-100' : 'text-violet-500'}`}>{qtdVinculaveis.vinculadas} vinculadas · {qtdVinculaveis.total - qtdVinculaveis.vinculadas} em branco</span>
              </button>
            )}
            {soVinculaveis && (
              <label className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-bold cursor-pointer select-none transition-colors ${modoDre ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-indigo-300 text-indigo-700 hover:bg-indigo-50'}`}
                title="Mostra em cascata: linha da DRE › conta vinculada › contas analíticas">
                <input type="checkbox" checked={modoDre} onChange={e => setModoDre(e.target.checked)} className="w-3.5 h-3.5" />
                Modo DRE
              </label>
            )}
            {filtroEmpresa && qtdDePara > 0 && (
              <button type="button" onClick={() => setSoDePara(v => !v)}
                title={soDePara ? 'Mostrar todas as contas' : 'Mostrar só as contas analíticas com De Para (grupo próprio)'}
                className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-bold transition-colors ${soDePara ? 'bg-violet-600 border-violet-600 text-white' : 'bg-white border-violet-300 text-violet-700 hover:bg-violet-50'}`}>
                <ArrowRightLeft className="h-3.5 w-3.5" /> De Para <span className={soDePara ? 'text-violet-100' : 'text-violet-500'}>{qtdDePara}</span>
              </button>
            )}
            {contasSemDre.length > 0 && (filtroEmpresa ? qtdSemDre > 0 : true) && (
              <div className="relative shrink-0">
                <button type="button"
                  onClick={() => filtroEmpresa ? setSoSemDre(v => !v) : setAlertaAberto(v => !v)}
                  title={filtroEmpresa ? (soSemDre ? 'Mostrar todas as contas' : 'Mostrar só as contas de DRE sem Cód. Grupo DRE') : 'Ver as empresas com contas de DRE sem Cód. Grupo DRE'}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-bold transition-colors ${soSemDre ? 'bg-amber-500 border-amber-500 text-white' : 'bg-amber-50 border-amber-300 text-amber-700 hover:bg-amber-100'}`}>
                  <AlertTriangle className="h-3.5 w-3.5" /> {qtdSemDre} sem Cód. Grupo DRE
                </button>
                {alertaAberto && !filtroEmpresa && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setAlertaAberto(false)} />
                    <div className="absolute left-0 top-full mt-1 z-40 w-80 bg-white border border-slate-200 rounded-lg shadow-xl py-1">
                      <p className="px-3 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wide">Contas de DRE sem Cód. Grupo DRE</p>
                      {[...semDrePorEmpresa.entries()]
                        .map(([id, qtd]) => ({ id, qtd, nome: id === SEM_EMPRESA ? 'Sem empresa' : nomeEmpresa(empresas.find(e => e.id === id)) }))
                        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
                        .map(x => (
                          <button key={x.id} type="button" onClick={() => { setFiltroEmpresa(x.id); setSoSemDre(true); setAlertaAberto(false) }}
                            className="w-full flex items-center justify-between gap-3 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-amber-50">
                            <span className="truncate">{x.nome}</span>
                            <span className="text-[11px] font-bold text-amber-700 shrink-0">{x.qtd}</span>
                          </button>
                        ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Linha de baixo: busca + Expandir / Retrair (não são empurrados pelos botões de filtro). */}
          <div className="flex items-center gap-3">
            <div className="relative flex-1 max-w-2xl">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por código, conta reduzida ou descrição" className={`${INPUT} pl-8`} />
            </div>
            {!filtrando && (
              <div className="flex items-center gap-1 ml-auto shrink-0">
                <button type="button" onClick={expandirTudo} className="flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition-colors">
                  <ChevronsUpDown className="h-3.5 w-3.5" /> Expandir tudo
                </button>
                <button type="button" onClick={retrairTudo} className="flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition-colors">
                  <ChevronsDownUp className="h-3.5 w-3.5" /> Retrair tudo
                </button>
              </div>
            )}
          </div>

          {podeSelecionar && selecionados.size > 0 && (
            <div className="flex items-center gap-3 flex-wrap bg-violet-50 border border-violet-200 rounded-lg px-4 py-2.5">
              <span className="text-xs font-bold text-violet-800">{selecionados.size} conta(s) selecionada(s)</span>
              <select value={loteDre} onChange={e => setLoteDre(e.target.value)} className={`${INPUT.replace('w-full ', '')} w-auto pr-7`}>
                <option value="">Selecione o Cód. Grupo DRE</option>
                {linhasDreA.map(l => <option key={l.id} value={l.id}>{rotuloDre(l)}</option>)}
              </select>
              <button type="button" onClick={aplicarDreLote} disabled={aplicandoLote || !loteDre}
                className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-violet-600 hover:bg-violet-700 disabled:opacity-50">
                {aplicandoLote ? 'Gravando...' : 'Aplicar Cód. Grupo DRE'}
              </button>
              <button type="button" onClick={() => setSelecionados(new Set())} className="ml-auto text-[11px] font-semibold text-slate-500 hover:text-slate-700 hover:underline">Limpar seleção</button>
            </div>
          )}

          {/* Descrição sem quebra de linha: se não couber, a tabela rola na horizontal. */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-left border-collapse [&_td]:whitespace-nowrap">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[11px] font-semibold uppercase tracking-wider">
                  {podeSelecionar && (
                    <th className="p-3 w-8 text-center">
                      <input type="checkbox" className="w-3.5 h-3.5 cursor-pointer" title="Marcar / desmarcar as contas que podem receber Cód. Grupo DRE e estão aparecendo"
                        checked={todasVisiveisMarcadas}
                        onChange={e => setSelecionados(s => { const n = new Set(s); visiveisVinculaveis.forEach(c => e.target.checked ? n.add(c.id) : n.delete(c.id)); return n })} />
                    </th>
                  )}
                  <th className="p-3">Descrição</th>
                  <th className="p-3 w-24">Reduzida</th>
                  <th className="p-3 w-28 text-center">Tipo</th>
                  <th className="p-3 w-28 text-center">Natureza</th>
                  <th className="p-3 w-40 text-center">Tipo de Conta</th>
                  <th className="p-3 whitespace-nowrap">Cód. Grupo DRE</th>
                  <th className="p-3 w-24 text-center">Situação</th>
                  <th className="p-3 w-28 text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                {visiveis.length === 0 ? (
                  <tr><td colSpan={podeSelecionar ? 9 : 8} className="p-6 text-center text-slate-400">{!filtroEmpresa && (empresasComPlano.length > 0 || temSemEmpresa) ? 'Selecione a empresa para ver o plano de contas.' : contasDaEmpresa.length === 0 ? 'Nenhuma conta cadastrada. Use a engrenagem → Importar Plano de Contas.' : 'Nenhuma conta encontrada.'}</td></tr>
                ) : visiveis.map(c => {
                  if (c.__dre) {
                    const fechada = dreFechadas.has(c.key)
                    return (
                      <tr key={c.id} className="bg-indigo-50/70 border-t border-indigo-100">
                        <td colSpan={podeSelecionar ? 9 : 8} className="px-3 py-2">
                          <button type="button" onClick={() => setDreFechadas(sx => { const n = new Set(sx); n.has(c.key) ? n.delete(c.key) : n.add(c.key); return n })}
                            className="inline-flex items-center gap-2 text-xs font-bold text-indigo-900">
                            <ChevronRight className={`h-3.5 w-3.5 transition-transform ${fechada ? '' : 'rotate-90'}`} />
                            {c.linha ? rotuloDre(c.linha) : 'Em branco (sem Cód. Grupo DRE)'}
                            <span className="text-[10px] font-semibold text-indigo-500">{c.qtd} conta(s)</span>
                          </button>
                        </td>
                      </tr>
                    )
                  }
                  const sintetica = c.tipo === 'SINTETICA'
                  return (
                    <tr key={c.__k || c.id} className={`transition-colors ${selecionados.has(c.id) ? 'bg-violet-50/70' : sintetica ? 'bg-slate-50/40 hover:bg-slate-50/70' : 'hover:bg-slate-50/70'}`}>
                      {podeSelecionar && (
                        <td className="p-3 text-center">
                          {vinculavel(c) && <input type="checkbox" className="w-3.5 h-3.5 cursor-pointer" title="Selecionar para definir o Cód. Grupo DRE" checked={selecionados.has(c.id)} onChange={() => alternarSel(c.id)} />}
                        </td>
                      )}
                      <td className={`p-3 whitespace-nowrap ${sintetica ? 'font-bold text-slate-900' : ''}`}>
                        <span style={{ paddingLeft: c.__recuo ?? (filtrando ? 0 : c.nivel * 18) }} className="inline-flex items-center gap-1.5">
                          {!filtrando && (filhosPorConta.get(c.id) ? (
                            <button type="button" onClick={() => alternar(c.id)} title={abertas.has(c.id) ? 'Retrair' : `Expandir (${filhosPorConta.get(c.id)} conta(s))`}
                              className="p-0.5 -ml-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors shrink-0">
                              <ChevronRight className={`h-3.5 w-3.5 transition-transform ${abertas.has(c.id) ? 'rotate-90' : ''}`} />
                            </button>
                          ) : <span className="w-4 shrink-0" />)}
                          {sintetica
                            ? (abertas.has(c.id) || filtrando ? <FolderOpen className="h-3.5 w-3.5 text-amber-500 shrink-0" /> : <FolderClosed className="h-3.5 w-3.5 text-amber-500 shrink-0" />)
                            : <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" />}
                          {/* Só na tela: no Supabase código e descrição seguem em colunas separadas (relacionamentos pelo código). */}
                          <span><span className="font-mono text-[11px] text-slate-500 mr-1">{c.codigo} -</span>{c.descricao}</span>
                        </span>
                      </td>
                      <td className="p-3 font-mono text-[11px] text-slate-500">{c.conta_reduzida || <span className="text-slate-300">—</span>}</td>
                      <td className="p-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${sintetica ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>
                          {sintetica ? 'Sintética' : 'Analítica'}
                        </span>
                      </td>
                      <td className="p-3 text-center text-[11px] text-slate-500">{c.natureza === 'CREDORA' ? 'Credora' : 'Devedora'}</td>
                      <td className="p-3 text-center">
                        {DEMONSTRATIVOS[c.demonstrativo]
                          ? <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${DEMONSTRATIVOS[c.demonstrativo].cor}`}>{DEMONSTRATIVOS[c.demonstrativo].label}</span>
                          : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="p-3 whitespace-nowrap text-[11px]">
                        {(() => {
                          const d = linhaDreEfetiva(c)
                          if (!d) return <span className="text-slate-300">—</span>
                          if (d.herdada) return <span className="text-slate-400" title="Herdada da conta acima">{rotuloDre(d.linha)}</span>
                          const chip = <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-violet-50 text-violet-700 border-violet-200">{rotuloDre(d.linha)}</span>
                          if (c.tipo !== 'ANALITICA') return chip
                          // De Para: em cima, o grupo onde a conta estaria pela conta de cima; embaixo, onde ela está (De Para).
                          const pelaContaDeCima = c.conta_pai_id ? linhaDreEfetiva(contaPorId.get(c.conta_pai_id)) : null
                          return (
                            <span className="inline-flex flex-col items-start gap-0.5 py-0.5">
                              <span className="text-[10px] text-slate-400" title="Grupo pela conta de cima (onde estaria sem o De Para)">
                                {pelaContaDeCima ? rotuloDre(pelaContaDeCima.linha) : 'Sem grupo pela conta de cima'}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase bg-violet-600 text-white" title="De Para: grupo próprio desta conta, no lugar do da conta de cima">De Para</span>
                                {chip}
                              </span>
                            </span>
                          )
                        })()}
                      </td>
                      <td className="p-3 text-center"><BadgeAtivo ativo={c.ativo} /></td>
                      <td className="p-3">
                        <PermissionActionButtons engrenagem menuPath={MENU} onEdit={() => abrirEditar(c)} onDelete={() => setExcluir(c)}
                          extras={[canEdit && sintetica && { icon: Plus, cor: 'text-emerald-600', titulo: 'Incluir conta filha', descricao: 'Nova conta dentro desta', onClick: () => abrirIncluir(c) }]} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {modalAberto && (
        <ModalForm
          titulo={editingId ? 'Editar Conta' : 'Incluir Conta'}
          icon={ListTree}
          erro={erroModal}
          salvando={salvando}
          onFechar={() => setModalAberto(false)}
          onSalvar={handleSalvar}
        >
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>Empresa</label>
            <select value={form.empresa_id} onChange={e => setForm(f => ({ ...f, empresa_id: e.target.value, conta_pai_id: '' }))} className={INPUT}>
              <option value="">— Sem empresa —</option>
              {empresas.filter(e => e.ativo !== false || e.id === form.empresa_id).map(e => <option key={e.id} value={e.id}>{nomeEmpresa(e)}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className={LABEL}>Código *</label>
              <input required value={form.codigo} onChange={e => setForm(f => ({ ...f, codigo: e.target.value }))} placeholder="Ex: 3.1.01" className={`${INPUT} font-mono`} />
            </div>
            <div className="flex flex-col gap-1.5 col-span-2">
              <label className={LABEL}>Descrição *</label>
              <input required value={form.descricao} onChange={e => setForm(f => ({ ...f, descricao: e.target.value }))} placeholder="Ex: Receita de Venda de Peças" className={INPUT} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className={LABEL}>Conta Reduzida</label>
              <input value={form.conta_reduzida} onChange={e => setForm(f => ({ ...f, conta_reduzida: e.target.value }))} placeholder="Ex: 000101" className={`${INPUT} font-mono`} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LABEL}>Conta Ref. ECD/ECF</label>
              <input value={form.conta_referencial} onChange={e => setForm(f => ({ ...f, conta_referencial: e.target.value }))} placeholder="Ex: 1.01.01.01.01" className={`${INPUT} font-mono`} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className={LABEL}>Tipo *</label>
              <select value={form.tipo} onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))} className={INPUT}>
                <option value="SINTETICA">Sintética (agrupa contas)</option>
                <option value="ANALITICA">Analítica (recebe lançamento)</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className={LABEL}>Natureza *</label>
              <select value={form.natureza} onChange={e => setForm(f => ({ ...f, natureza: e.target.value }))} className={INPUT}>
                <option value="DEVEDORA">Devedora</option>
                <option value="CREDORA">Credora</option>
              </select>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>Conta Pai</label>
            <select value={form.conta_pai_id} onChange={e => setForm(f => ({ ...f, conta_pai_id: e.target.value }))} className={INPUT}>
              <option value="">— Nenhuma (conta de 1º nível) —</option>
              {opcoesPai.map(c => <option key={c.id} value={c.id}>{'  '.repeat(c.nivel)}{c.codigo} — {c.descricao}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>Tipo de Conta</label>
            <select value={form.demonstrativo} onChange={e => setForm(f => ({ ...f, demonstrativo: e.target.value }))} className={INPUT}>
              <option value="">— Não definido —</option>
              <option value="DRE">DRE</option>
              <option value="BALANCO">Balanço Patrimonial</option>
            </select>
            {editingId && form.tipo === 'SINTETICA' && qtdFilhos(editingId) > 0 && (
              <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer mt-0.5">
                <input type="checkbox" checked={aplicarFilhas} onChange={e => setAplicarFilhas(e.target.checked)} className="w-3.5 h-3.5" />
                Aplicar também a todas as contas abaixo desta ({[...descendentes(contas, editingId)].length - 1})
              </label>
            )}
          </div>
          {/* De Para (01/12/2026): na própria conta analítica — grupo próprio no lugar do da conta de cima. */}
          {form.demonstrativo === 'DRE' && form.tipo === 'ANALITICA' && (() => {
            const atual = editingId ? contaPorId.get(editingId) : null
            const pai = atual?.conta_pai_id ? linhaDreEfetiva(contaPorId.get(atual.conta_pai_id)) : (form.conta_pai_id ? linhaDreEfetiva(contaPorId.get(form.conta_pai_id)) : null)
            return (
              <div className="flex flex-col gap-1.5 border border-violet-200 bg-violet-50/50 rounded-lg p-3">
                <label className={LABEL}>De Para — Cód. Grupo DRE desta conta</label>
                <select value={form.linha_dre_id} onChange={e => setForm(f => ({ ...f, linha_dre_id: e.target.value }))} className={INPUT}>
                  <option value="">— Segue a conta de cima{pai ? `: ${rotuloDre(pai.linha)}` : ''} —</option>
                  {linhasDreA.map(l => <option key={l.id} value={l.id}>{rotuloDre(l)}</option>)}
                </select>
                <p className="text-[11px] text-slate-500">Use só quando esta conta deve entrar numa linha da DRE diferente da conta de cima (aba "De Para" da planilha Plano de Contas - Padrão).</p>
                <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
                  <input type="checkbox" checked={deParaTodas} onChange={e => setDeParaTodas(e.target.checked)} className="w-3.5 h-3.5" />
                  Aplicar também nas outras empresas que têm conta com o mesmo código ({form.codigo || '—'})
                </label>
              </div>
            )
          })()}
          {/* Cód. Grupo DRE (regra geral) na conta sintética logo acima das analíticas. */}
          {form.demonstrativo === 'DRE' && form.tipo === 'SINTETICA' && (!editingId || temFilhaAnalitica.has(editingId)) && (
            <div className="flex flex-col gap-1.5">
              <label className={LABEL}>Cód. Grupo DRE</label>
              <select value={form.linha_dre_id} onChange={e => setForm(f => ({ ...f, linha_dre_id: e.target.value }))} className={INPUT}>
                <option value="">— Não vinculada —</option>
                {linhasDreA.map(l => <option key={l.id} value={l.id}>{rotuloDre(l)}</option>)}
              </select>
              <label className="flex items-center gap-2 text-[11px] text-slate-600 cursor-pointer">
                <input type="checkbox" checked={deParaTodas} onChange={e => setDeParaTodas(e.target.checked)} className="w-3.5 h-3.5" />
                Aplicar também nas outras empresas que têm conta com o mesmo código ({form.codigo || '—'})
              </label>
              {(() => {
                const atual = editingId ? contaPorId.get(editingId) : null
                const herdada = !form.linha_dre_id && atual?.conta_pai_id ? linhaDreEfetiva(contaPorId.get(atual.conta_pai_id)) : null
                return <p className="text-[11px] text-slate-400">
                  Vincule na conta logo acima das analíticas — as contas abaixo dela entram na mesma linha.
                  {herdada && <> Hoje esta conta já entra em <strong className="text-slate-600">{rotuloDre(herdada.linha)}</strong> pela conta acima.</>}
                </p>
              })()}
            </div>
          )}
          {/* Centro de Resultado saiu da conta (02/12/2026): fica só na linha do orçamento (Planejamento). */}
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input type="checkbox" checked={form.ativo} onChange={e => setForm(f => ({ ...f, ativo: e.target.checked }))} className="w-4 h-4" />
            Ativo
          </label>
        </ModalForm>
      )}

      {modalImportarAberto && (
        <ImportarPlanoContasModal
          empresas={empresas}
          empresaInicial={filtroEmpresa === SEM_EMPRESA ? '' : filtroEmpresa}
          onClose={() => setModalImportarAberto(false)}
          onImported={async (empId) => { await loadData(); setFiltroEmpresa(empId) }}
        />
      )}

      {modalSharePointAberto && (
        <AtualizarPlanoSharePointModal
          empresas={empresas}
          onClose={() => { setModalSharePointAberto(false); verificarSharePoint() }}
          onImported={async (empId) => { await loadData(); setFiltroEmpresa(empId) }}
        />
      )}

      {excluir && (
        <ConfirmarExclusao
          texto={<>Tem certeza que deseja excluir a conta <strong className="text-slate-800">"{excluir.codigo} — {excluir.descricao}"</strong>?{qtdFilhos(excluir.id) > 0 && ` As ${qtdFilhos(excluir.id)} conta(s) filha(s) ficarão sem conta pai.`}</>}
          onVoltar={() => setExcluir(null)}
          onConfirmar={handleExcluir}
        />
      )}
    </div>
  )
}
