import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ClipboardList, Download, ChevronDown, Save, AlertTriangle, Building2, ShieldAlert, Trash2, Calendar, User, Banknote, Search, XCircle, X, Clock, ClipboardCheck, FileText, List, ThumbsUp, CheckCircle2, ShieldCheck, ArrowUpDown, ArrowUp, ArrowDown, Settings, RotateCcw, History, Pencil, Tag, CalendarClock, FileDown, FileSpreadsheet, Truck, BookOpen, Target } from 'lucide-react'
import MetasIndicadoresAuditoriaModal from './MetasIndicadoresAuditoriaModal'
import { apiService } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import AuditoriaSituacoes from '../auditoria/AuditoriaSituacoes'
import { fmt, fmtDate, primeiroUltimoNome, diasOficina, nomeSeletorEmpresa, empresaDaAuditoria, isPendente, isRespondida } from './auditoriaOsRegras'

// Fonte da importação por agrupamento: Caiobá Motos → API MicroWork; Caiobá Trucks → SharePoint
const fonteMicrowork = (e) => (e?.agrupamento_nome || '').trim().toLowerCase() === 'caiobá motos'

// Status da AUDITORIA (aud_auditorias.status) — toda auditoria passa pelas 3 etapas, em ordem
const ETAPAS_AUDITORIA = [
  { id: 'conferencia', label: 'Modo Conferência', icon: ClipboardCheck },
  { id: 'a_responder', label: 'Modo Relatório — A Responder', icon: FileText },
  { id: 'respondido_total', label: 'Modo Relatório — Respondido Total', icon: CheckCircle2 },
  { id: 'respondido_parcial', label: 'Modo Relatório — Respondido Parcial', icon: AlertTriangle },
  { id: 'sem_resposta', label: 'Modo Relatório — Sem Resposta', icon: XCircle },
]

// embedded: dentro do BI Auditoria O.S. Aberta (visão Controle) — sem título próprio
// slotFiltros: elemento do cabeçalho do BI onde ficam os seletores Empresa / Data da Auditoria
// onSlotVisao: ref onde o BI desenha os ícones Dashboard | Controle (ao lado da engrenagem)
// selecao/onSelecao: empresa e auditoria compartilhadas com o Dashboard ({ empresa, auditoria })
// slotEngrenagem: lugar da engrenagem no cabeçalho do BI
// soEngrenagem: visão Dashboard — mostra só a engrenagem (e as janelas dela), seguindo a empresa/auditoria do
//   Dashboard (selecao); onAlterado avisa o Dashboard quando uma auditoria é criada, excluída ou muda de status
export default function AuditoriaOsAberto({
  embedded = false, slotFiltros = null, slotEngrenagem = null, onSlotVisao = null,
  selecao = null, onSelecao = null, soEngrenagem = false, onAlterado = null, onStatusAuditoria = null,
  barraAbas = null,
}) {
  const { user, isAdminEfetivo, hasAction, empresasPermitidasEfetivas } = useAuth()
  // Permissão por ação (matriz de permissões, menu 'auditoria-os-aberto'); Admin tem tudo
  const pode = (acao) => isAdminEfetivo || hasAction('auditoria-os-aberto', acao)
  const SEM_PERMISSAO = 'Sem permissão (liberar na matriz de permissões)'
  const BACKEND = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'

  // ── Listas de apoio ──
  const [empresas, setEmpresas] = useState([])
  const [responsaveis, setResponsaveis] = useState([])
  const [situacoes, setSituacoes] = useState([])
  const [nomePorEmail, setNomePorEmail] = useState(new Map())

  // ── Filtro e seleção de auditoria ──
  // Começa com a empresa/auditoria escolhidas no Dashboard (BI) e devolve cada troca, para as duas visões andarem juntas
  const [filtroEmpresaId, setFiltroEmpresaId] = useState(selecao?.empresa || '')
  const [auditorias, setAuditorias] = useState([])
  const [auditoriaId, setAuditoriaId] = useState(selecao?.empresa ? (selecao.auditoria || '') : '')
  useEffect(() => { onSelecao?.({ empresa: filtroEmpresaId, auditoria: auditoriaId }) }, [filtroEmpresaId, auditoriaId]) // eslint-disable-line react-hooks/exhaustive-deps
  // Só engrenagem (visão Dashboard): acompanha a empresa/auditoria escolhidas no Dashboard
  useEffect(() => {
    if (!soEngrenagem) return
    setFiltroEmpresaId(selecao?.empresa || '')
    setAuditoriaId(selecao?.empresa ? (selecao?.auditoria || '') : '')
  }, [soEngrenagem, selecao?.empresa, selecao?.auditoria])
  const [rows, setRows] = useState([])

  // ── Estado ──
  const [loading, setLoading] = useState(false)
  const [importando, setImportando] = useState(false)
  const [erro, setErro] = useState(null)

  // ── Modal de detalhe da OS (Situação / Observação / Dt. Previsão) ──
  const [modalDetalheRow, setModalDetalheRow] = useState(null)
  const [formDetalhe, setFormDetalhe] = useState({ situacao_id: '', observacao: '', data_previsao: '' })
  const [salvandoDetalhe, setSalvandoDetalhe] = useState(false)

  // ── Modal de importação ──
  const [modalImportar, setModalImportar] = useState(false)
  const [responsavelImportId, setResponsavelImportId] = useState('')

  // ── Modal de exclusão da auditoria ──
  const [modalExcluir, setModalExcluir] = useState(false)
  const [excluindo, setExcluindo] = useState(false)

  // ── Busca por Nº OS / Placa / Chassi ──
  const [buscaOs, setBuscaOs] = useState('')

  // ── Modo de tela: conferência (checagem física no pátio) ou relatório (visão completa) ──
  const [relatorioVerTodos, setRelatorioVerTodos] = useState(false) // relatório: só pendentes (padrão) ou todas
  const [cardFiltro, setCardFiltro] = useState(null) // null | mais30 | semVeiculo | total
  const [filtroNaOficina, setFiltroNaOficina] = useState('') // conferência: '' | sim | nao | vazio
  const [filtroSituacao, setFiltroSituacao] = useState('')   // relatório: '' | responder | respondido | sem_resposta
  const [filtroSituacaoOs, setFiltroSituacaoOs] = useState('') // relatório: situacao_id da resposta (cadastro de Situações)
  const [filtroPrevisao, setFiltroPrevisao] = useState('')     // relatório: data_previsao (AAAA-MM-DD) informada
  const [filtroOsNaAuditoria, setFiltroOsNaAuditoria] = useState('') // relatório: '' | 'Nova' | 'Reincidência'
  const [filtroConsultor, setFiltroConsultor] = useState('')   // consultor_nome
  const [filtroTipoOs, setFiltroTipoOs] = useState([])         // tipos de OS selecionados (um ou mais); vazio = todos
  const [tipoOsAberto, setTipoOsAberto] = useState(false)      // lista suspensa do filtro de Tipo de OS
  const [ordem, setOrdem] = useState({ key: null, dir: 'asc' }) // ordenação da tabela

  // ── Resposta direto na tabela (relatório) ──
  const [rascunhos, setRascunhos] = useState({})                 // { [osId]: { situacao_id, observacao, data_previsao } } não salvos
  const [salvandoLinhaId, setSalvandoLinhaId] = useState(null)
  const [respostaFaltando, setRespostaFaltando] = useState(null) // { os, campos: [...] } → janela de aviso

  // ── Seleção de OS (Modo Conferência) + Pendenciar em lote ──
  const [selecionadas, setSelecionadas] = useState(new Set())
  const [modalPendenciar, setModalPendenciar] = useState(false)
  const [menuAcoesAberto, setMenuAcoesAberto] = useState(false) // engrenagem do cabeçalho
  const [submenuExportar, setSubmenuExportar] = useState(false) // engrenagem → Exportar (PDF / Excel)
  const [exportando, setExportando] = useState(false)

  // ── Editar auditoria (engrenagem): tabela de conferência com só Na Oficina editável ──
  const [modalEditar, setModalEditar] = useState(false)
  const [edicaoNaOficina, setEdicaoNaOficina] = useState({}) // { [osId]: true | false | null } — só o que mudou
  const [buscaEditar, setBuscaEditar] = useState('')
  const [responsavelEditarId, setResponsavelEditarId] = useState('') // troca do responsável pelas respostas
  const [prazoEditarData, setPrazoEditarData] = useState('')          // data/hora de fechamento (só A Responder)
  const [prazoEditarHora, setPrazoEditarHora] = useState('')
  const [salvandoEdicao, setSalvandoEdicao] = useState(false)

  // ── Programar auditorias automáticas (engrenagem, só Admin) ──
  const [modalProgramar, setModalProgramar] = useState(false)
  const [abaProgramar, setAbaProgramar] = useState('regra') // 'regra' (Regra de Reabertura) | 'programacao' (Programação de Auditorias)
  const [agendamentos, setAgendamentos] = useState([])
  const AG_VAZIO = { id: null, empresa_id: '', dias_semana: [1], hora: '07:00', responsavel_id: '', ativo: true }
  const [formAg, setFormAg] = useState(AG_VAZIO)
  const [salvandoAg, setSalvandoAg] = useState(false)
  const [excluirAgId, setExcluirAgId] = useState(null)

  // ── Cadastro de Situações (engrenagem) ──
  const [modalSituacoes, setModalSituacoes] = useState(false)

  // ── Histórico de reaberturas da auditoria selecionada ──
  const [reaberturas, setReaberturas] = useState([])
  const [modalHistorico, setModalHistorico] = useState(false)
  const [pendenciando, setPendenciando] = useState(false)

  // ── Mudança de status da auditoria (confirmação) ──
  const [modalStatus, setModalStatus] = useState(null) // { para, titulo, texto }
  const [salvandoStatus, setSalvandoStatus] = useState(false)

  // ── Prazo de resposta (abre ao clicar Conferido / Reabrir): padrão amanhã às 15:00 ──
  const [modalPrazo, setModalPrazo] = useState(null) // { procedimento: 'Conferido' | 'Reaberta' }
  const [prazoData, setPrazoData] = useState('')
  const [prazoHora, setPrazoHora] = useState('15:00')
  const [agora, setAgora] = useState(() => Date.now()) // relógio do contador regressivo

  // ── Regra de reabertura (engrenagem, só Admin) — aud_configuracoes ──
  const [configAud, setConfigAud] = useState(null)
  const [modalMetas, setModalMetas] = useState(false) // Metas dos indicadores do Dashboard (engrenagem)
  const [formRegra, setFormRegra] = useState({ reabertura_janela_dias: 1, reabertura_horas: 8, expediente_inicio: '08:00', expediente_fim: '18:00', reabertura_pular_fds: true })
  const [salvandoRegra, setSalvandoRegra] = useState(false)

  // ── Data de atualização do arquivo ROF001_OSABERTA (fonte da importação) ──
  const [arquivoAtualizadoEm, setArquivoAtualizadoEm] = useState(null)
  const [arquivoInfoStatus, setArquivoInfoStatus] = useState('carregando') // carregando | ok | erro

  const carregarArquivoInfo = useCallback(() => {
    setArquivoInfoStatus('carregando')
    fetch(`${BACKEND}/api/garantias/sharepoint/aberta/info`)
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(d => { setArquivoAtualizadoEm(d.lastModified); setArquivoInfoStatus('ok') })
      .catch(() => setArquivoInfoStatus('erro'))
  }, [BACKEND])

  const loadApoio = useCallback(async () => {
    // Encerra prazos vencidos antes de listar (o pg_cron também faz isso a cada 5 min)
    await apiService.encerrarPrazosAuditoria().catch(() => {})
    apiService.getAuditoriaConfig().then(setConfigAud).catch(() => {})
    const [emps, funcs, cargos, sit, auds] = await Promise.all([
      apiService.getEmpresas(),
      apiService.getFuncionarios(),
      apiService.getCargos(),
      apiService.getAuditoriaSituacoes(),
      apiService.getAuditorias(),
    ])
    // Só empresas com auditoria de OS (Caiobá Trucks / Caiobá Motos, sem as "visuais"), em ordem alfabética.
    // Empresas liberadas no grupo de acesso (aba Empresas); Admin vê todas. "Efetivas" respeita o modo "ver como usuário".
    const empsFiltradas = (isAdminEfetivo ? emps : emps.filter(e => empresasPermitidasEfetivas.has(e.id)))
      .filter(empresaDaAuditoria)
      .sort((a, b) => nomeSeletorEmpresa(a).localeCompare(nomeSeletorEmpresa(b), 'pt-BR'))
    setEmpresas(empsFiltradas)
    // Responsável pela auditoria = funcionários ativos cujo cargo está no agrupamento "Gerentes" ou "Gerente Geral"
    const AGRUPAMENTOS_RESPONSAVEL = ['gerentes', 'gerente geral']
    const cargosGerentes = new Set(
      cargos.filter(c => AGRUPAMENTOS_RESPONSAVEL.includes((c.nome_agrupamento_cargo || '').trim().toLowerCase())).map(c => c.id)
    )
    const respAtivos = funcs
      .filter(f => f.ativo && cargosGerentes.has(f.cargo_id))
      .map(f => ({ id: f.id, nome: f.nome_funcionario, empresa_id: f.empresa_id, cargo_nome: f.cargo_nome }))
    setResponsaveis(respAtivos)
    setSituacoes(sit.filter(s => s.ativo))
    // Só auditorias das empresas liberadas no grupo (inclusive link direto ?empresa=&auditoria=); Admin vê todas.
    const daEmpresaLiberada = (a) => empsFiltradas.some(e => a.empresa_id === e.id || a.empresa_nome === e.nome_empresa || a.empresa_nome === e.nome_empresa_sistema)
    setAuditorias(isAdminEfetivo ? auds : auds.filter(daEmpresaLiberada))
    // e-mail → nome do usuário (para "quem fez o quê"); se não puder ler, mostra o e-mail
    apiService.getUsuarios()
      .then(us => setNomePorEmail(new Map(us.filter(u => u.email).map(u => [u.email.toLowerCase(), u.nome]))))
      .catch(() => {})
    return { emps: empsFiltradas, respAtivos }
  }, [isAdminEfetivo, empresasPermitidasEfetivas])

  useEffect(() => { loadApoio() }, [loadApoio])

  // Avisa o Dashboard (onAlterado) quando a lista de auditorias muda depois da 1ª carga
  // (inserir, excluir, conferido, reabrir, concluir...) — ele recarrega os números
  const trocasAuditorias = useRef(0)
  useEffect(() => {
    trocasAuditorias.current += 1
    if (trocasAuditorias.current > 2) onAlterado?.()
  }, [auditorias]) // eslint-disable-line react-hooks/exhaustive-deps

  // Gerentes da empresa selecionada (opções de Responsável na importação)
  const responsaveisEmpresa = useMemo(
    () => responsaveis.filter(r => r.empresa_id === filtroEmpresaId),
    [responsaveis, filtroEmpresaId]
  )

  // Auditorias filtradas pela empresa selecionada
  // Auditorias de uma empresa, da mais recente para a mais antiga (por id; nome como reserva p/ registros antigos)
  const auditoriasDaEmpresa = (empresaId) => {
    const emp = empresas.find(e => e.id === empresaId)
    if (!emp) return []
    return auditorias
      .filter(a => a.empresa_id === emp.id || a.empresa_nome === emp.nome_empresa || a.empresa_nome === emp.nome_empresa_sistema)
      .sort((a, b) => `${b.data_auditoria || ''}|${b.criado_em || ''}`.localeCompare(`${a.data_auditoria || ''}|${a.criado_em || ''}`))
  }

  const auditoriasFiltradas = useMemo(() => {
    if (!filtroEmpresaId) return auditorias
    if (!empresas.some(e => e.id === filtroEmpresaId)) return auditorias
    return auditoriasDaEmpresa(filtroEmpresaId)
  }, [auditorias, filtroEmpresaId, empresas]) // eslint-disable-line react-hooks/exhaustive-deps

  // Quando empresa muda, limpa auditoria se não pertence a ela
  useEffect(() => {
    if (!auditoriaId || !auditorias.length) return // ainda carregando: não descarta a auditoria vinda do Dashboard
    const ainda = auditoriasFiltradas.find(a => a.id === auditoriaId)
    if (!ainda) setAuditoriaId('')
  }, [auditoriasFiltradas])

  const loadRows = useCallback(async (id) => {
    if (!id) { setRows([]); return }
    setLoading(true)
    try { setRows(await apiService.getAuditoriaOs(id)) }
    catch (e) { setErro(e.message) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => {
    loadRows(auditoriaId); setBuscaOs(''); setCardFiltro(null); setFiltroNaOficina(''); setFiltroSituacao(''); setFiltroSituacaoOs(''); setFiltroPrevisao(''); setFiltroOsNaAuditoria(''); setFiltroConsultor(''); setFiltroTipoOs([]); setSelecionadas(new Set()); setRascunhos({})
  }, [auditoriaId, loadRows])

  // ── Abre modal de importação ──
  const empresaImportMicrowork = fonteMicrowork(empresas.find(e => e.id === filtroEmpresaId))
  const handleAbrirImport = () => {
    if (!filtroEmpresaId) { setErro('Selecione uma empresa antes de importar.'); return }
    setResponsavelImportId('')
    if (!empresaImportMicrowork) carregarArquivoInfo() // data do arquivo só faz sentido para o SharePoint (Trucks)
    setModalImportar(true)
  }

  // ── Importar (chamado após confirmar no modal) ──
  const handleImportar = async () => {
    const empSel = empresas.find(e => e.id === filtroEmpresaId)
    if (!empSel) return
    const respSel = responsaveis.find(r => r.id === responsavelImportId)

    setModalImportar(false)
    setImportando(true); setErro(null)
    try {
      const nomeExibicao = empSel.nome_empresa_sistema || empSel.nome_empresa
      let spRows

      if (fonteMicrowork(empSel)) {
        // Caiobá Motos → API MicroWork (OS em aberto), já filtrada pela empresa (codigo_empresa)
        const r = await fetch(`${BACKEND}/api/microwork/os-aberta?empresa=${empSel.codigo_empresa}`)
        const data = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(data.message || data.error || `Erro ao consultar o MicroWork (HTTP ${r.status})`)
        spRows = data.rows || []
        if (spRows.length === 0) { setErro(`Nenhuma OS em aberto encontrada para "${nomeExibicao}" no MicroWork.`); return }
      } else {
        // Caiobá Trucks → SharePoint (ROF001_OSABERTA)
        const r = await fetch(`${BACKEND}/api/garantias/sharepoint/aberta`)
        const data = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(data.message || data.error || `Erro ao ler o SharePoint (HTTP ${r.status})`)
        if (data.lastModified) { setArquivoAtualizadoEm(data.lastModified); setArquivoInfoStatus('ok') }
        const spTodos = Array.isArray(data) ? data : (data.rows ?? [])
        if (!Array.isArray(spTodos)) { setErro('Resposta inválida do servidor.'); return }

        // Filtra apenas OS da empresa selecionada
        spRows = spTodos.filter(sp => {
          const n = (sp.empresa_nome || '').toLowerCase()
          return n === (empSel.nome_empresa || '').toLowerCase()
            || n === (empSel.nome_empresa_sistema || '').toLowerCase()
        })
        if (spRows.length === 0) { setErro(`Nenhuma OS encontrada para "${nomeExibicao}" no SharePoint.`); return }
      }

      // Data local (não UTC) — importação à noite não cai no dia seguinte
      const d = new Date()
      const hoje = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const auditoria = await apiService.createAuditoria({
        data_auditoria: hoje,
        importado_por: user?.email || '',
        total_os: spRows.length,
        empresa_id: filtroEmpresaId,
        empresa_nome: nomeExibicao,
      })

      // Pré-preenche responsável em todas as linhas se selecionado
      const linhas = spRows.map(sp => ({
        auditoria_id: auditoria.id,
        data_auditoria: hoje,
        os_numero:           sp.OS_Numero           || sp.os_numero           || '',
        empresa_nome:        sp.Empresa_Nome         || sp.empresa_nome        || '',
        tipo_os_descricao:   sp.TipoOS_Descricao     || sp.tipo_os_descricao   || sp.tipo_os_sigla || '',
        tipo_os_sigla:       sp.TipoOS_Sigla         || sp.tipo_os_sigla       || '',
        consultor_nome:      sp.Consultor_Nome       || sp.consultor_nome      || '',
        proprietario_veiculo: sp.Proprietario_Veiculo      || sp.proprietario_veiculo || '',
        veiculo_modelo:      sp.modelo_veiculo || '',
        veiculo_placa:       sp.Veiculo_Placa || sp.veiculo_placa || '',
        veiculo_chassi:      sp.Veiculo_Chassi       || sp.veiculo_chassi      || '',
        data_criacao:        sp.Data_Criacao         || sp.data_criacao        || null,
        total:               sp.Total                || sp.total               || 0,
        produto:             sp.Produto              || sp.produto             || 0,
        servico:             sp.Servico              || sp.servico             || 0,
        responsavel_id:   respSel?.id   || null,
        responsavel_nome: respSel?.nome || null,
        na_oficina:       null, // "—" = ainda não conferida; Sim/Não é marcado na conferência
      }))
      try {
        await apiService.createAuditoriaOsLote(linhas)
      } catch (e) {
        // Desfaz o cabeçalho para não deixar auditoria vazia
        await apiService.deleteAuditoria(auditoria.id).catch(() => {})
        throw e
      }
      await loadApoio()
      setAuditoriaId(auditoria.id)
    } catch (e) { setErro(e.message || String(e)) }
    finally { setImportando(false) }
  }

  // ── Modal de detalhe da OS (Situação / Observação / Dt. Previsão) — abre ao clicar na linha ──
  const abrirModalDetalhe = (row) => {
    if (bloqueioEdicaoOs) return // encerrada → ninguém (só reabrindo); aberta → precisa da ação 'responder_os'
    setModalDetalheRow(row)
    setFormDetalhe({
      situacao_id: row.situacao_id || '',
      observacao: row.observacao || '',
      data_previsao: row.data_previsao || '',
    })
  }

  const fecharModalDetalhe = () => {
    setModalDetalheRow(null)
    setFormDetalhe({ situacao_id: '', observacao: '', data_previsao: '' })
  }

  const detalheValido = formDetalhe.situacao_id.trim() !== '' && formDetalhe.observacao.trim() !== '' && formDetalhe.data_previsao.trim() !== ''

  // ── Resposta direto na tabela (Modo Relatório): rascunho por OS + botão Responder por linha ──
  const CAMPOS_RESPOSTA = [
    { campo: 'situacao_id',   label: 'Situação' },
    { campo: 'observacao',    label: 'Descrição da Situação' },
    { campo: 'data_previsao', label: 'Dt. Previsão' },
  ]
  const valorResposta = (row, campo) => (rascunhos[row.id] && campo in rascunhos[row.id] ? rascunhos[row.id][campo] : (row[campo] || ''))
  const setCampoResposta = (row, campo, valor) =>
    setRascunhos(prev => ({ ...prev, [row.id]: { ...(prev[row.id] || {}), [campo]: valor } }))
  const linhaAlterada = (row) => !!rascunhos[row.id] &&
    CAMPOS_RESPOSTA.some(({ campo }) => campo in rascunhos[row.id] && String(rascunhos[row.id][campo] || '') !== String(row[campo] || ''))
  const descartarResposta = (row) => setRascunhos(prev => { const n = { ...prev }; delete n[row.id]; return n })

  const handleResponderLinha = async (row) => {
    // Parcialmente preenchido → janela informando o que falta
    const faltam = CAMPOS_RESPOSTA.filter(({ campo }) => !String(valorResposta(row, campo)).trim()).map(c => c.label)
    if (faltam.length) { setRespostaFaltando({ os: row.os_numero, campos: faltam }); return }
    setSalvandoLinhaId(row.id)
    try {
      const situacaoId = valorResposta(row, 'situacao_id')
      const payload = {
        situacao_id: situacaoId,
        situacao_nome: situacoes.find(s => s.id === situacaoId)?.nome || row.situacao_nome || null,
        observacao: String(valorResposta(row, 'observacao')).trim(),
        data_previsao: valorResposta(row, 'data_previsao'),
      }
      await apiService.updateAuditoriaOsItem(row.id, payload, user?.email || '')
      setRows(prev => prev.map(r => r.id === row.id ? { ...r, ...payload } : r))
      descartarResposta(row)
    } catch (e) { setErro(e.message || String(e)) }
    finally { setSalvandoLinhaId(null) }
  }

  // Excluir informação (apaga a resposta da OS) — direto na linha
  const handleExcluirResposta = async (row) => {
    setSalvandoLinhaId(row.id)
    try {
      const payload = { situacao_id: null, situacao_nome: null, observacao: null, data_previsao: null }
      await apiService.updateAuditoriaOsItem(row.id, payload, user?.email || '')
      setRows(prev => prev.map(r => r.id === row.id ? { ...r, ...payload } : r))
      descartarResposta(row)
    } catch (e) { setErro(e.message || String(e)) }
    finally { setSalvandoLinhaId(null) }
  }

  const temDetalheSalvo = !!(modalDetalheRow && (modalDetalheRow.situacao_id || modalDetalheRow.observacao || modalDetalheRow.data_previsao))

  // Apaga a resposta da OS (Situação, Observação, Dt. Previsão) e fecha o modal
  const handleExcluirDetalhe = async () => {
    if (!modalDetalheRow) return
    setSalvandoDetalhe(true)
    try {
      const payload = { situacao_id: null, situacao_nome: null, observacao: null, data_previsao: null }
      await apiService.updateAuditoriaOsItem(modalDetalheRow.id, payload, user?.email || '')
      setRows(prev => prev.map(r => r.id === modalDetalheRow.id ? { ...r, ...payload } : r))
      fecharModalDetalhe()
    } catch (e) { setErro(e.message || String(e)) }
    finally { setSalvandoDetalhe(false) }
  }

  const handleSalvarDetalhe = async () => {
    if (!modalDetalheRow) return
    if (!detalheValido) { setErro('Preencha Situação, Descrição da Situação e Dt. Previsão antes de salvar.'); return }
    setSalvandoDetalhe(true)
    try {
      const sit = situacoes.find(s => s.id === formDetalhe.situacao_id)
      const payload = {
        situacao_id: formDetalhe.situacao_id || null,
        situacao_nome: sit?.nome || null,
        observacao: formDetalhe.observacao || null,
        data_previsao: formDetalhe.data_previsao || null,
      }
      await apiService.updateAuditoriaOsItem(modalDetalheRow.id, payload, user?.email || '')
      setRows(prev => prev.map(r => r.id === modalDetalheRow.id ? { ...r, ...payload } : r))
      fecharModalDetalhe()
    } catch (e) { setErro(e.message || String(e)) }
    finally { setSalvandoDetalhe(false) }
  }

  // ── Muda "Na Oficina" (Sim/Não) — salva na hora, sem precisar clicar em Salvar ──
  const handleMudarNaOficina = async (row, valor) => {
    const anterior = row.na_oficina
    if (anterior === valor) return
    setRows(prev => prev.map(r => r.id === row.id ? { ...r, na_oficina: valor } : r))
    try {
      await apiService.updateAuditoriaOsItem(row.id, { na_oficina: valor }, user?.email || '')
    } catch (e) {
      setErro(e.message || String(e))
      setRows(prev => prev.map(r => r.id === row.id ? { ...r, na_oficina: anterior } : r))
    }
  }

  // Seletor Na Oficina (Sim/Não) — usado nos dois modos de tela
  const renderNaOficina = (row) => (
    <select
      disabled={!emConferencia || !pode('conferir')} // Na Oficina só muda no Modo Conferência, com a ação 'conferir'
      title={!emConferencia ? 'Na Oficina só pode ser alterado no Modo Conferência' : !pode('conferir') ? SEM_PERMISSAO : undefined}
      value={row.na_oficina === true ? 'sim' : row.na_oficina === false ? 'nao' : ''}
      onChange={e => {
        const v = e.target.value === 'sim' ? true : e.target.value === 'nao' ? false : null
        handleMudarNaOficina(row, v)
      }}
      className={`text-xs p-1 border rounded-md outline-none focus:outline-none focus:ring-0 w-20 font-semibold disabled:cursor-not-allowed disabled:appearance-none disabled:text-center ${
        row.na_oficina === true ? 'bg-green-100 border-green-300 text-green-700'
        : row.na_oficina === false ? 'bg-red-100 border-red-300 text-red-700'
        : 'bg-white border-slate-200 text-slate-700'
      }`}
    >
      {/* Opções com fundo branco próprio — senão herdam a cor do select e se confundem */}
      <option value="" className="bg-white text-slate-500">—</option>
      <option value="sim" className="bg-white text-green-700 font-semibold">Sim</option>
      <option value="nao" className="bg-white text-red-700 font-semibold">Não</option>
    </select>
  )

  const handleExcluirAuditoria = async () => {
    setExcluindo(true); setErro(null)
    try {
      await apiService.deleteAuditoria(auditoriaId)
      setAuditoriaId('')
      setRows([])
      setModalExcluir(false)
      await loadApoio()
    } catch (e) { setErro(e.message || String(e)); setModalExcluir(false) }
    finally { setExcluindo(false) }
  }

  const auditoriaAtual = useMemo(() => auditorias.find(a => a.id === auditoriaId), [auditorias, auditoriaId])
  // Avisa o BI o status da auditoria aberta (etiqueta "Em andamento" ao lado de Dashboard | Controle)
  useEffect(() => { onStatusAuditoria?.(auditoriaAtual?.status || null) }, [auditoriaAtual?.status]) // eslint-disable-line react-hooks/exhaustive-deps
  const totalValorOS = useMemo(() => rows.reduce((acc, r) => acc + (Number(r.total) || 0), 0), [rows])

  // Status da auditoria define a tela:
  //  conferencia            → tabela de conferência (todas as OS)
  //  a_responder/respondido → tabela de relatório (só pendentes; "Ver todas" inclui as não pendentes)
  const statusAud = auditoriaAtual?.status || 'conferencia'
  const etapaIdx = ETAPAS_AUDITORIA.findIndex(e => e.id === statusAud)
  const emConferencia = statusAud === 'conferencia'
  // Encerrada (prazo vencido ou concluída): OS ficam só para consulta
  const auditoriaEncerrada = ['respondido_total', 'respondido_parcial', 'sem_resposta'].includes(statusAud)
  // Editar a OS (Situação/Observação/Dt. Previsão): aberta → ação 'responder_os'; encerrada → somente Admin.
  // Retorna o motivo do bloqueio (texto) ou '' quando liberado.
  // Resposta das OS (Situação / Observação / Dt. Previsão): auditoria encerrada fica só leitura para TODOS,
  // inclusive o Admin — para alterar, é preciso reabrir a auditoria
  const bloqueioEdicaoOs = auditoriaEncerrada
    ? 'Auditoria encerrada — para alterar as respostas, reabra a auditoria'
    : (pode('responder_os') ? '' : SEM_PERMISSAO)

  // ── Quem pode reabrir ──
  //  Admin: qualquer auditoria, sem limite.
  //  Grupo com a ação 'reabrir': só a última auditoria da empresa e só 1 vez (reabertura por não-admin).
  const ehUltimaDaEmpresa = useMemo(() => {
    if (!auditoriaAtual) return false
    const daEmpresa = auditorias.filter(a =>
      auditoriaAtual.empresa_id ? a.empresa_id === auditoriaAtual.empresa_id : a.empresa_nome === auditoriaAtual.empresa_nome
    )
    const chave = (a) => `${a.data_auditoria || ''}|${a.criado_em || ''}`
    const ultima = daEmpresa.reduce((m, a) => (!m || chave(a) > chave(m) ? a : m), null)
    return ultima?.id === auditoriaAtual.id
  }, [auditorias, auditoriaAtual])
  // Histórico (fechamentos + reaberturas): recarrega ao trocar de auditoria e a cada mudança de status
  // (inclusive o encerramento automático por prazo, que grava o fechamento no banco)
  useEffect(() => {
    setReaberturas([])
    if (auditoriaId) apiService.getAuditoriaReaberturas(auditoriaId).then(setReaberturas).catch(() => {})
  }, [auditoriaId, statusAud])
  const soReaberturas = reaberturas.filter(r => (r.tipo || 'reabertura') === 'reabertura')

  // Janela de reabertura: até o FIM DO EXPEDIENTE do N-ésimo dia (útil, se marcado) após o fechamento.
  // 0 = só no mesmo dia do fechamento. Admin não tem essa trava.
  const fmtDataHora = (d) => `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
  const limiteJanelaReabertura = (() => {
    const fechadoEm = auditoriaAtual?.respondido_em || auditoriaAtual?.status_atualizado_em
    if (!auditoriaEncerrada || !fechadoEm || !configAud) return null
    const dias = Number(configAud.reabertura_janela_dias ?? 1)
    const pularFds = configAud.reabertura_pular_fds ?? true
    const ehFds = (dt) => dt.getDay() === 0 || dt.getDay() === 6
    const d = new Date(fechadoEm)
    let restantes = dias
    while (restantes > 0) { d.setDate(d.getDate() + 1); if (!pularFds || !ehFds(d)) restantes-- }
    const [hh, mm] = String(configAud.expediente_fim || '18:00').split(':').map(Number)
    d.setHours(hh || 0, mm || 0, 0, 0)
    return d
  })()

  // Admin ou grupo com a ação 'reabrir_sem_limite': reabre qualquer auditoria, a qualquer momento, prazo livre
  const reabrirSemLimite = isAdminEfetivo || hasAction('auditoria-os-aberto', 'reabrir_sem_limite')
  const reabrir = (() => {
    if (!auditoriaAtual) return { pode: false, motivo: 'Selecione uma auditoria' }
    if (!auditoriaEncerrada) return { pode: false, motivo: 'Só para auditoria encerrada (Respondido / Sem Resposta)' }
    if (reabrirSemLimite) return { pode: true, motivo: `Volta para A Responder com novo prazo (${isAdminEfetivo ? 'Admin' : 'Reabrir sem limite'})` }
    if (!hasAction('auditoria-os-aberto', 'reabrir')) return { pode: false, motivo: 'Sem permissão para reabrir' }
    if (!ehUltimaDaEmpresa) return { pode: false, motivo: 'Só a última auditoria da empresa pode ser reaberta — antigas: somente Admin' }
    if (soReaberturas.some(r => !r.por_admin)) return { pode: false, motivo: 'Já reaberta uma vez — somente o Admin pode reabrir novamente' }
    if (limiteJanelaReabertura && Date.now() > limiteJanelaReabertura.getTime()) {
      return { pode: false, motivo: `Prazo para reabrir encerrou em ${fmtDataHora(limiteJanelaReabertura)} — somente o Admin` }
    }
    return {
      pode: true,
      motivo: `Volta para A Responder (1 vez)${limiteJanelaReabertura ? ` — pode reabrir até ${fmtDataHora(limiteJanelaReabertura)}` : ''}`,
    }
  })()
  const podeCadastrarSituacoes = pode('cadastrar_situacoes')

  // ── Programar auditorias: carregar / salvar / excluir ──
  const abrirModalProgramar = async () => {
    setFormAg(AG_VAZIO); setExcluirAgId(null); setAbaProgramar('regra'); setModalProgramar(true)
    // Regra de reabertura fica dentro de Programar auditorias
    setFormRegra({
      reabertura_janela_dias: configAud?.reabertura_janela_dias ?? 1,
      reabertura_horas: configAud?.reabertura_horas ?? 8,
      expediente_inicio: String(configAud?.expediente_inicio || '08:00').slice(0, 5),
      expediente_fim: String(configAud?.expediente_fim || '18:00').slice(0, 5),
      reabertura_pular_fds: configAud?.reabertura_pular_fds ?? true,
    })
    try { setAgendamentos(await apiService.getAuditoriaAgendamentos()) } catch (e) { setErro(e.message || String(e)) }
  }
  const formAgValido = formAg.empresa_id && formAg.dias_semana.length > 0 && /^\d{2}:\d{2}/.test(formAg.hora || '')
  const handleSalvarAg = async () => {
    if (!formAgValido) return
    setSalvandoAg(true)
    try {
      const resp = responsaveis.find(r => r.id === formAg.responsavel_id)
      const payload = {
        empresa_id: formAg.empresa_id,
        dias_semana: [...formAg.dias_semana].sort(),
        hora: formAg.hora,
        responsavel_id: resp?.id || null,
        responsavel_nome: resp?.nome || null,
        ativo: formAg.ativo,
      }
      await apiService.saveAuditoriaAgendamento(formAg.id, payload, user?.email || '')
      setAgendamentos(await apiService.getAuditoriaAgendamentos())
      setFormAg(AG_VAZIO)
    } catch (e) { setErro(e.message || String(e)) }
    finally { setSalvandoAg(false) }
  }
  const handleExcluirAg = async (id) => {
    try {
      await apiService.deleteAuditoriaAgendamento(id)
      setAgendamentos(prev => prev.filter(a => a.id !== id))
      if (formAg.id === id) setFormAg(AG_VAZIO)
    } catch (e) { setErro(e.message || String(e)) }
    finally { setExcluirAgId(null) }
  }

  // ── Editar auditoria: quem pode e salvar ──
  const editar = (() => {
    if (!auditoriaAtual) return { pode: false, motivo: 'Selecione uma auditoria' }
    if (emConferencia) return { pode: false, motivo: 'No Modo Conferência a coluna Na Oficina já é editável na tabela' }
    if (auditoriaEncerrada && !isAdminEfetivo) return { pode: false, motivo: 'Auditoria encerrada — somente o Admin pode editar' }
    if (!pode('editar_na_oficina')) return { pode: false, motivo: SEM_PERMISSAO }
    return { pode: true, motivo: 'Alterar Na Oficina das OS (tabela de conferência)' }
  })()
  // Responsável atual da auditoria (gravado em todas as OS) e gerentes da empresa para troca
  const responsavelAtualId = rows.find(r => r.responsavel_id)?.responsavel_id || ''
  const gerentesAuditoria = responsaveis.filter(r => r.empresa_id === auditoriaAtual?.empresa_id)
  const responsavelMudou = responsavelEditarId !== responsavelAtualId
  // Prazo de resposta (data/hora de fechamento): editável só enquanto A Responder
  const pad2 = (n) => String(n).padStart(2, '0')
  const prazoAtualLocal = (() => {
    if (!auditoriaAtual?.prazo_resposta) return { data: '', hora: '' }
    const d = new Date(auditoriaAtual.prazo_resposta)
    return { data: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`, hora: `${pad2(d.getHours())}:${pad2(d.getMinutes())}` }
  })()
  const podeEditarPrazo = statusAud === 'a_responder'
  const prazoEditado = podeEditarPrazo && prazoEditarData && prazoEditarHora ? new Date(`${prazoEditarData}T${prazoEditarHora}:00`) : null
  const prazoMudou = podeEditarPrazo && (prazoEditarData !== prazoAtualLocal.data || prazoEditarHora !== prazoAtualLocal.hora)
  const prazoEditadoValido = !prazoMudou || (!!prazoEditado && !isNaN(prazoEditado.getTime()) && prazoEditado.getTime() > Date.now())

  const abrirModalEditar = () => {
    setEdicaoNaOficina({}); setBuscaEditar(''); setResponsavelEditarId(responsavelAtualId)
    setPrazoEditarData(prazoAtualLocal.data); setPrazoEditarHora(prazoAtualLocal.hora)
    setModalEditar(true)
  }
  const qtdAlteracoes = Object.keys(edicaoNaOficina).length
  const handleSalvarEdicao = async () => {
    if (!qtdAlteracoes && !responsavelMudou && !prazoMudou) { setModalEditar(false); return }
    if (!prazoEditadoValido) { setErro('Informe um prazo de fechamento no futuro.'); return }
    setSalvandoEdicao(true)
    try {
      // Novo prazo de fechamento
      if (prazoMudou) {
        const atualizada = await apiService.updateAuditoriaPrazo(auditoriaAtual.id, prazoEditado.toISOString())
        setAuditorias(prev => prev.map(a => a.id === auditoriaAtual.id ? { ...a, ...atualizada } : a))
      }
      // Troca do responsável: grava em todas as OS da auditoria
      if (responsavelMudou) {
        const resp = responsaveis.find(r => r.id === responsavelEditarId)
        const payloadResp = { responsavel_id: resp?.id || null, responsavel_nome: resp?.nome || null }
        await apiService.updateAuditoriaOsLote(rows.map(r => r.id), payloadResp, user?.email || '')
        setRows(prev => prev.map(r => ({ ...r, ...payloadResp })))
      }
      // agrupa por valor para gravar em lote (Sim / Não / —)
      const grupos = new Map()
      Object.entries(edicaoNaOficina).forEach(([id, v]) => {
        const k = String(v); if (!grupos.has(k)) grupos.set(k, { valor: v, ids: [] }); grupos.get(k).ids.push(id)
      })
      for (const { valor, ids } of grupos.values()) {
        await apiService.updateAuditoriaOsLote(ids, { na_oficina: valor }, user?.email || '')
      }
      setRows(prev => prev.map(r => r.id in edicaoNaOficina ? { ...r, na_oficina: edicaoNaOficina[r.id] } : r))
      setModalEditar(false)
      setEdicaoNaOficina({})
    } catch (e) { setErro(e.message || String(e)) }
    finally { setSalvandoEdicao(false) }
  }

  const soPendentes = !emConferencia && !relatorioVerTodos
  const pendentesSemResposta = useMemo(() => rows.filter(r => isPendente(r) && !isRespondida(r)).length, [rows])
  // Responsável da auditoria: gravado em todas as OS na importação (junta os nomes caso haja mais de um)
  const responsavelAuditoria = useMemo(
    () => [...new Set(rows.map(r => r.responsavel_nome).filter(Boolean))].join(', '),
    [rows]
  )
  const naoConferidas = useMemo(() => rows.filter(r => r.na_oficina !== true && r.na_oficina !== false).length, [rows])
  // Cards de resumo — clicar filtra a tabela (clicar de novo limpa)
  // Ordem: Sem veículo na oficina · Mais de 30 dias · Total (pendentes)
  const CARDS_RESUMO = [
    { id: 'semVeiculo', label: 'OS em aberto sem veículo na oficina', pred: r => r.na_oficina === false, cor: 'red', icon: Truck },
    { id: 'mais30', label: 'Veículos com mais de 30 dias na oficina', pred: r => { const d = diasOficina(r.data_criacao, r.data_auditoria); return d !== null && d >= 30 }, cor: 'amber', icon: AlertTriangle }, // 30+ dias, com ou sem veículo na oficina
    // Total: quantidade e valor de TODAS as OS da auditoria (pendentes ou não)
    { id: 'total', label: 'Total de OS em aberto', pred: () => true, cor: 'blue', icon: ClipboardList },
  ]
  const resumoCards = useMemo(() => {
    const out = {}
    for (const c of CARDS_RESUMO) {
      const lista = rows.filter(c.pred)
      out[c.id] = { qtd: lista.length, valor: lista.reduce((acc, r) => acc + (Number(r.total) || 0), 0) }
    }
    return out
  }, [rows, soPendentes]) // eslint-disable-line react-hooks/exhaustive-deps

  const rowsDoModo = useMemo(() => {
    if (cardFiltro) return rows.filter(CARDS_RESUMO.find(c => c.id === cardFiltro).pred)
    return soPendentes ? rows.filter(isPendente) : rows
  }, [rows, soPendentes, cardFiltro]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleMudarStatus = async () => {
    if (!modalStatus || !auditoriaAtual) return
    setSalvandoStatus(true)
    try {
      const atualizada = await apiService.updateAuditoriaStatus(auditoriaAtual.id, modalStatus.para, user?.email || '', modalStatus.procedimento)
      // Fechamento manual (Concluir respostas) entra na linha do tempo do histórico
      if (modalStatus.para === 'respondido_total') {
        await apiService.createAuditoriaReabertura({
          auditoria_id: auditoriaAtual.id, tipo: 'fechamento', resultado: 'respondido_total',
          reaberto_por: user?.email || null, reaberto_em: atualizada?.respondido_em || new Date().toISOString(),
          por_admin: !!isAdminEfetivo,
        }).catch(() => {})
      }
      setAuditorias(prev => prev.map(a => a.id === auditoriaAtual.id ? { ...a, ...atualizada } : a))
      setRelatorioVerTodos(false)
      setModalStatus(null)
    } catch (e) { setErro(e.message || String(e)); setModalStatus(null) }
    finally { setSalvandoStatus(false) }
  }

  // ── Prazo de resposta ──
  const abrirModalPrazo = (procedimento) => {
    const pad = (n) => String(n).padStart(2, '0')
    // Reabertura → prazo calculado pela Regra de Reabertura (engrenagem); Conferido → amanhã 15:00
    const d = procedimento === 'Reaberta' ? calcularPrazoReabertura() : (() => {
      const a = new Date(); a.setDate(a.getDate() + 1); a.setHours(15, 0, 0, 0); return a
    })()
    setPrazoData(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`)
    setPrazoHora(`${pad(d.getHours())}:${pad(d.getMinutes())}`)
    // Reabertura: a regra define o LIMITE (data/hora máxima); o usuário escolhe até ele
    setModalPrazo({ procedimento, limite: procedimento === 'Reaberta' ? d.getTime() : null })
  }

  // Regra de reabertura: prazo MÁXIMO = agora + N horas, contando só dentro do expediente
  // (início–fim) e, se marcado, só em dias úteis. Fora do expediente, a contagem começa no próximo início.
  const calcularPrazoReabertura = (cfg = configAud, base = new Date()) => {
    const horas = Math.max(1, Number(cfg?.reabertura_horas ?? 8))
    const hm = (v, padrao) => { const [h, m] = String(v || padrao).split(':').map(Number); return (h || 0) * 60 + (m || 0) }
    const ini = hm(cfg?.expediente_inicio, '08:00')
    let fim = hm(cfg?.expediente_fim, '18:00')
    if (fim <= ini) fim = ini + 60 // proteção: expediente inválido vira 1h
    const pularFds = cfg?.reabertura_pular_fds ?? true
    const ehFds = (dt) => dt.getDay() === 0 || dt.getDay() === 6
    const emMinuto = (dt, min) => { const x = new Date(dt); x.setHours(Math.floor(min / 60), min % 60, 0, 0); return x }
    const proximoDia = (dt) => { const x = new Date(dt); x.setDate(x.getDate() + 1); return emMinuto(x, ini) }

    let restante = horas * 60
    let cur = new Date(base); cur.setSeconds(0, 0)
    for (let guarda = 0; guarda < 400; guarda++) {
      if (pularFds && ehFds(cur)) { cur = proximoDia(cur); continue }
      const inicioDia = emMinuto(cur, ini), fimDia = emMinuto(cur, fim)
      if (cur < inicioDia) cur = inicioDia
      if (cur >= fimDia) { cur = proximoDia(cur); continue }
      const disponivel = Math.round((fimDia - cur) / 60000)
      if (restante <= disponivel) return new Date(cur.getTime() + restante * 60000)
      restante -= disponivel
      cur = proximoDia(cur)
    }
    return cur
  }
  // Na reabertura, só o Admin pode mudar o prazo calculado pela regra
  // Reabertura por não-Admin: o prazo pode ser qualquer data/hora ATÉ o limite da regra
  const limiteRegraMs = modalPrazo?.procedimento === 'Reaberta' && !reabrirSemLimite ? modalPrazo.limite : null
  const limiteRegraTexto = limiteRegraMs
    ? `${new Date(limiteRegraMs).toLocaleDateString('pt-BR')} às ${new Date(limiteRegraMs).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
    : ''
  const limiteRegraData = limiteRegraMs ? (() => { const d = new Date(limiteRegraMs); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })() : undefined

  const prazoEscolhido = prazoData && prazoHora ? new Date(`${prazoData}T${prazoHora}:00`) : null // horário local
  const prazoNoFuturo = !!prazoEscolhido && !isNaN(prazoEscolhido.getTime()) && prazoEscolhido.getTime() > Date.now()
  const prazoDentroDoLimite = !limiteRegraMs || (!!prazoEscolhido && prazoEscolhido.getTime() <= limiteRegraMs)
  const prazoValido = prazoNoFuturo && prazoDentroDoLimite

  const handleConfirmarPrazo = async () => {
    if (!modalPrazo || !auditoriaAtual || !prazoValido) return
    const reabrindo = modalPrazo.procedimento === 'Reaberta'
    if (reabrindo && !reabrir.pode) { setErro(reabrir.motivo); setModalPrazo(null); return }
    setSalvandoStatus(true)
    try {
      // Reabertura: registra no histórico antes de mudar o status (guarda o status anterior)
      if (reabrindo) {
        const reg = await apiService.createAuditoriaReabertura({
          auditoria_id: auditoriaAtual.id,
          tipo: 'reabertura',
          reaberto_por: user?.email || null,
          // Reabertura sem limite (Admin ou ação 'reabrir_sem_limite') não consome a "1 vez" dos demais usuários
          por_admin: !!reabrirSemLimite,
          status_anterior: statusAud,
          prazo_novo: prazoEscolhido.toISOString(),
        })
        setReaberturas(prev => [...prev, reg])
      }
      const atualizada = await apiService.updateAuditoriaStatus(
        auditoriaAtual.id, 'a_responder', user?.email || '', modalPrazo.procedimento, prazoEscolhido.toISOString()
      )
      setAuditorias(prev => prev.map(a => a.id === auditoriaAtual.id ? { ...a, ...atualizada } : a))
      setRelatorioVerTodos(false)
      setModalPrazo(null)
    } catch (e) { setErro(e.message || String(e)); setModalPrazo(null) }
    finally { setSalvandoStatus(false) }
  }

  // Contador regressivo: atualiza a cada 30s; ao vencer, encerra no banco e recarrega o status
  const prazoMs = statusAud === 'a_responder' && auditoriaAtual?.prazo_resposta ? new Date(auditoriaAtual.prazo_resposta).getTime() : null
  useEffect(() => {
    if (!prazoMs) return
    const t = setInterval(() => setAgora(Date.now()), 30000)
    return () => clearInterval(t)
  }, [prazoMs])
  useEffect(() => {
    if (prazoMs && agora >= prazoMs) loadApoio()
  }, [agora, prazoMs]) // eslint-disable-line react-hooks/exhaustive-deps

  const restanteTexto = (() => {
    if (!prazoMs) return ''
    const ms = prazoMs - agora
    if (ms <= 0) return 'Prazo encerrado'
    const min = Math.floor(ms / 60000)
    const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60
    return `Faltam ${d > 0 ? `${d}d ` : ''}${h}h ${String(m).padStart(2, '0')}min`
  })()
  const prazoUrgente = prazoMs && prazoMs - agora <= 2 * 3600000 // menos de 2 horas

  // Situação da OS no relatório (1ª coluna): só para pendentes
  const situacaoDe = (r) => !isPendente(r) ? '' : isRespondida(r) ? 'respondido' : auditoriaEncerrada ? 'sem_resposta' : 'responder'
  const contagemSituacao = useMemo(() => {
    const c = { responder: 0, respondido: 0, sem_resposta: 0 }
    rowsDoModo.forEach(r => { const s = situacaoDe(r); if (s) c[s]++ })
    return c
  }, [rowsDoModo, auditoriaEncerrada]) // eslint-disable-line react-hooks/exhaustive-deps

  // Filtro Na Oficina (Modo Conferência) / filtro de Situação (Modo Relatório)
  // Opções dos filtros do relatório: só situações e datas de previsão que aparecem nas OS
  const situacoesUsadas = useMemo(() => {
    const m = new Map()
    rowsDoModo.forEach(r => { if (r.situacao_id) m.set(r.situacao_id, r.situacao_nome || '—') })
    return [...m.entries()].map(([id, nome]) => ({ id, nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  }, [rowsDoModo])
  const previsoesUsadas = useMemo(
    () => [...new Set(rowsDoModo.map(r => r.data_previsao).filter(Boolean))].sort(),
    [rowsDoModo]
  )

  // ── Status da OS: "Nova" (não estava em nenhuma auditoria anterior da empresa) ou "Reincidência"
  //    (já apareceu antes); o ícone ao lado abre em quais auditorias e com qual resposta ──
  const [historicoOs, setHistoricoOs] = useState(null) // Map os_numero → [aparições anteriores]; null = carregando
  const [modalHistoricoOs, setModalHistoricoOs] = useState(null) // row
  useEffect(() => {
    let vivo = true
    setHistoricoOs(null)
    if (!auditoriaAtual || !filtroEmpresaId || !rows.length) return
    const chave = (a) => `${a.data_auditoria || ''}|${a.criado_em || ''}`
    const atual = chave(auditoriaAtual)
    const anteriores = auditoriasDaEmpresa(filtroEmpresaId).filter(a => a.id !== auditoriaAtual.id && chave(a) < atual)
    if (!anteriores.length) { setHistoricoOs(new Map()); return }
    const dataPorAud = new Map(anteriores.map(a => [a.id, a.data_auditoria]))
    const numeros = [...new Set(rows.map(r => r.os_numero).filter(Boolean))]
    apiService.getAuditoriaOsHistorico(anteriores.map(a => a.id), numeros)
      .then(lista => {
        if (!vivo) return
        const m = new Map()
        lista.forEach(h => {
          const item = { ...h, data_auditoria: dataPorAud.get(h.auditoria_id) || h.data_auditoria }
          if (!m.has(h.os_numero)) m.set(h.os_numero, [])
          m.get(h.os_numero).push(item)
        })
        m.forEach(v => v.sort((a, b) => String(b.data_auditoria).localeCompare(String(a.data_auditoria))))
        setHistoricoOs(m)
      })
      .catch(() => { if (vivo) setHistoricoOs(new Map()) })
    return () => { vivo = false }
  }, [auditoriaAtual?.id, filtroEmpresaId, rows.length, auditorias.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const statusOs = (r) => !historicoOs ? '' : (historicoOs.get(r.os_numero)?.length ? 'Reincidência' : 'Nova')

  const renderStatusOs = (row) => {
    const st = statusOs(row)
    const qtd = historicoOs?.get(row.os_numero)?.length || 0
    return (
      <td className="p-3 whitespace-nowrap">
        {!st ? <span className="text-slate-300">…</span> : (
          <span className="inline-flex items-center gap-1.5">
            <span className={`inline-flex px-2 py-0.5 rounded text-[10px] font-bold ${st === 'Nova' ? 'bg-sky-100 text-sky-700 border border-sky-200' : 'bg-orange-100 text-orange-700 border border-orange-200'}`}>{st}</span>
            {qtd > 0 && (
              <button type="button" onClick={() => setModalHistoricoOs(row)} title={`Ver as ${qtd} auditoria(s) anteriores em que a OS apareceu`}
                className="inline-flex items-center justify-center h-6 w-6 rounded-md text-orange-600 hover:bg-orange-50 border border-orange-200">
                <History className="h-3.5 w-3.5" />
              </button>
            )}
          </span>
        )}
      </td>
    )
  }

  // Consultores e tipos de OS presentes na auditoria (opções dos filtros), com contagem
  const tipoOsDe = (r) => r.tipo_os_descricao || r.tipo_os_sigla || ''
  const opcoesDe = (fn) => {
    const m = new Map()
    rowsDoModo.forEach(r => { const v = fn(r); if (v) m.set(v, (m.get(v) || 0) + 1) })
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
  }
  const consultoresUsados = useMemo(() => opcoesDe(r => r.consultor_nome), [rowsDoModo]) // eslint-disable-line react-hooks/exhaustive-deps
  const tiposOsUsados = useMemo(() => opcoesDe(tipoOsDe), [rowsDoModo]) // eslint-disable-line react-hooks/exhaustive-deps

  const porNaOficina = useMemo(() => {
    const base = rowsDoModo.filter(r =>
      (!filtroConsultor || r.consultor_nome === filtroConsultor) &&
      (!filtroTipoOs.length || filtroTipoOs.includes(tipoOsDe(r)))
    )
    if (!emConferencia) {
      return base.filter(r =>
        (!filtroSituacao || situacaoDe(r) === filtroSituacao) &&
        (!filtroSituacaoOs || r.situacao_id === filtroSituacaoOs) &&
        (!filtroPrevisao || r.data_previsao === filtroPrevisao) &&
        (!filtroOsNaAuditoria || statusOs(r) === filtroOsNaAuditoria)
      )
    }
    if (!filtroNaOficina) return base
    return base.filter(r =>
      filtroNaOficina === 'sim' ? r.na_oficina === true
      : filtroNaOficina === 'nao' ? r.na_oficina === false
      : r.na_oficina !== true && r.na_oficina !== false
    )
  }, [rowsDoModo, emConferencia, filtroNaOficina, filtroSituacao, filtroSituacaoOs, filtroPrevisao, filtroOsNaAuditoria, historicoOs, filtroConsultor, filtroTipoOs, auditoriaEncerrada]) // eslint-disable-line react-hooks/exhaustive-deps

  const rowsFiltradas = useMemo(() => {
    const q = buscaOs.trim().toLowerCase()
    if (!q) return porNaOficina
    return porNaOficina.filter(r =>
      String(r.os_numero || '').toLowerCase().includes(q) ||
      String(r.veiculo_placa || '').toLowerCase().includes(q) ||
      String(r.veiculo_chassi || '').toLowerCase().includes(q)
    )
  }, [porNaOficina, buscaOs])

  // ── Ordenação das colunas (clique no cabeçalho: asc → desc → sem ordenação) ──
  const valorOrdenacao = (r, k) => {
    switch (k) {
      case 'status_os':  return statusOs(r)
      case 'auto':       return isPendente(r) ? (isRespondida(r) ? 1 : 2) : 0 // P > R > OK
      case 'dias':       return diasOficina(r.data_criacao, r.data_auditoria)
      case 'tipo_os':    return r.tipo_os_descricao || r.tipo_os_sigla
      case 'total':      return Number(r.total) || 0
      case 'na_oficina': return r.na_oficina === true ? 2 : r.na_oficina === false ? 1 : null
      case 'os_numero':  return Number(r.os_numero) || r.os_numero
      default:           return r[k]
    }
  }
  const rowsOrdenadas = useMemo(() => {
    if (!ordem.key) return rowsFiltradas
    const sinal = ordem.dir === 'asc' ? 1 : -1
    return [...rowsFiltradas].sort((a, b) => {
      const va = valorOrdenacao(a, ordem.key), vb = valorOrdenacao(b, ordem.key)
      const vaVazio = va === null || va === undefined || va === ''
      const vbVazio = vb === null || vb === undefined || vb === ''
      if (vaVazio || vbVazio) return vaVazio === vbVazio ? 0 : vaVazio ? 1 : -1 // vazios sempre no fim
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * sinal
      return String(va).localeCompare(String(vb), 'pt-BR', { numeric: true, sensitivity: 'base' }) * sinal
    })
  }, [rowsFiltradas, ordem, historicoOs]) // eslint-disable-line react-hooks/exhaustive-deps

  // Seleção: "todas" = todas as OS visíveis (respeita busca, filtros e cards)
  const todasVisiveisSelecionadas = rowsOrdenadas.length > 0 && rowsOrdenadas.every(r => selecionadas.has(r.id))
  const algumaVisivelSelecionada = rowsOrdenadas.some(r => selecionadas.has(r.id))
  const alternarSelecao = (id) => setSelecionadas(prev => {
    const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s
  })
  const alternarTodas = () => setSelecionadas(prev => {
    const s = new Set(prev)
    if (todasVisiveisSelecionadas) rowsOrdenadas.forEach(r => s.delete(r.id))
    else rowsOrdenadas.forEach(r => s.add(r.id))
    return s
  })

  // Pendenciar = marcar Na Oficina = Não nas OS selecionadas
  const handlePendenciar = async () => {
    const ids = [...selecionadas]
    if (!ids.length) return
    setPendenciando(true)
    try {
      await apiService.updateAuditoriaOsLote(ids, { na_oficina: false }, user?.email || '')
      const idSet = new Set(ids)
      setRows(prev => prev.map(r => idSet.has(r.id) ? { ...r, na_oficina: false } : r))
      setSelecionadas(new Set())
      setModalPendenciar(false)
    } catch (e) { setErro(e.message || String(e)); setModalPendenciar(false) }
    finally { setPendenciando(false) }
  }

  const alternarOrdem = (k) => setOrdem(o =>
    o.key !== k ? { key: k, dir: 'asc' } : o.dir === 'asc' ? { key: k, dir: 'desc' } : { key: null, dir: 'asc' }
  )

  const thOrd = (k, label, cls = '', alinhar = 'start') => {
    const ativo = ordem.key === k
    const Icone = !ativo ? ArrowUpDown : ordem.dir === 'asc' ? ArrowUp : ArrowDown
    return (
      <th
        key={k}
        onClick={() => alternarOrdem(k)}
        className={`p-3 whitespace-nowrap cursor-pointer select-none hover:text-slate-600 transition-colors ${ativo ? 'text-indigo-600' : ''} ${cls}`}
        title="Clique para ordenar"
      >
        <span className={`inline-flex items-center gap-1 ${alinhar === 'center' ? 'justify-center w-full' : alinhar === 'end' ? 'justify-end w-full' : ''}`}>
          {label}
          <Icone className={`h-3 w-3 ${ativo ? '' : 'opacity-40'}`} />
        </span>
      </th>
    )
  }

  // ── Exportar (PDF / Excel): exatamente o que está na tabela — mesmo modo, filtros e ordenação ──
  const colunasExportacao = () => {
    const txt = (v) => (v === null || v === undefined || v === '' ? '—' : String(v))
    const naOficinaTxt = (r) => (r.na_oficina === true ? 'Sim' : r.na_oficina === false ? 'Não' : '—')
    const situacaoAuto = (r) => isPendente(r)
      ? (isRespondida(r) ? 'Respondido' : auditoriaEncerrada ? 'Sem resposta' : 'Responder')
      : 'OK'
    if (emConferencia) return [
      { label: 'Dt. OS', peso: 9, valor: r => fmtDate(r.data_criacao) },
      { label: 'Nº OS', peso: 8, valor: r => txt(r.os_numero) },
      { label: 'Placa', peso: 8, valor: r => txt(r.veiculo_placa) },
      { label: 'Chassi', peso: 14, valor: r => txt(r.veiculo_chassi) },
      { label: 'Na Oficina', peso: 7, valor: naOficinaTxt },
      { label: 'Proprietário', peso: 30, valor: r => txt(r.proprietario_veiculo) },
      { label: 'Modelo', peso: 20, valor: r => txt(r.veiculo_modelo) },
    ]
    return [
      { label: 'Situação', peso: 8, valor: situacaoAuto },
      { label: 'Dt. Criação', peso: 7, valor: r => fmtDate(r.data_criacao) },
      { label: 'Dias', peso: 4, valor: r => diasOficina(r.data_criacao, r.data_auditoria) ?? '—', alinhar: 'center' },
      { label: 'Nº OS', peso: 6, valor: r => txt(r.os_numero) },
      { label: 'Consultor', peso: 9, valor: r => txt(primeiroUltimoNome(r.consultor_nome)) },
      { label: 'Proprietário', peso: 16, valor: r => txt(r.proprietario_veiculo) },
      { label: 'Placa', peso: 6, valor: r => txt(r.veiculo_placa) },
      { label: 'Chassi', peso: 11, valor: r => txt(r.veiculo_chassi) },
      { label: 'Modelo', peso: 10, valor: r => txt(r.veiculo_modelo) },
      { label: 'Tipo OS', peso: 10, valor: r => txt(r.tipo_os_descricao || r.tipo_os_sigla) },
      { label: 'Total', peso: 8, valor: r => (r.total > 0 ? fmt(r.total) : '—'), excel: r => Number(r.total) || 0, alinhar: 'right' },
      { label: 'Na Oficina', peso: 5, valor: naOficinaTxt },
      { label: 'Situação OS', peso: 10, valor: r => txt(r.situacao_nome) },
      { label: 'Descrição da Situação', peso: 18, valor: r => txt(r.observacao) },
      { label: 'Dt. Previsão', peso: 7, valor: r => (r.data_previsao ? fmtDate(r.data_previsao) : '—') },
      { label: 'O.S. na Auditoria', peso: 8, valor: r => statusOs(r) || '—' },
    ]
  }

  const handleExportar = async (tipo) => {
    if (!auditoriaAtual || rowsOrdenadas.length === 0) return
    setExportando(true)
    try {
      const empresa = empresas.find(e => e.id === filtroEmpresaId)
      const nomeEmpresa = empresa ? nomeSeletorEmpresa(empresa) : (auditoriaAtual.empresa_nome || '')
      const etapa = ETAPAS_AUDITORIA.find(e => e.id === statusAud)?.label || ''
      const colunas = colunasExportacao()
      const titulo = `Auditoria O.S. Aberta — ${nomeEmpresa}`
      const subtitulo = `Auditoria de ${fmtDate(auditoriaAtual.data_auditoria)} · ${etapa} · ${rowsOrdenadas.length} OS · Exportado em ${new Date().toLocaleString('pt-BR')}`
      const nomeArquivo = `Auditoria OS - ${nomeEmpresa} - ${fmtDate(auditoriaAtual.data_auditoria).replace(/\//g, '-')}`
        .replace(/[\\/:*?"<>|]/g, '')

      if (tipo === 'excel') {
        // Mesmo visual do PDF: título, subtítulo cinza, cabeçalho cinza-claro em maiúsculas, linhas zebradas
        const { default: ExcelJS } = await import('exceljs')
        const wb = new ExcelJS.Workbook()
        const ws = wb.addWorksheet('Auditoria', {
          pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '4:4' },
          views: [{ state: 'frozen', ySplit: 4 }],
        })
        const n = colunas.length
        const borda = { bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } } }
        const alinhamento = (c) => ({ vertical: 'top', horizontal: c.alinhar || 'left', wrapText: true })

        ws.columns = colunas.map(c => ({ width: Math.max(8, Math.round(c.peso * 1.6)) }))
        ws.mergeCells(1, 1, 1, n)
        ws.getCell(1, 1).value = titulo
        ws.getCell(1, 1).font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FF0F172A' } }
        ws.getRow(1).height = 22
        ws.mergeCells(2, 1, 2, n)
        ws.getCell(2, 1).value = subtitulo
        ws.getCell(2, 1).font = { name: 'Arial', size: 9, color: { argb: 'FF64748B' } }

        const cab = ws.getRow(4)
        colunas.forEach((c, i) => {
          const cel = cab.getCell(i + 1)
          cel.value = c.label.toUpperCase()
          cel.font = { name: 'Arial', size: 8, bold: true, color: { argb: 'FF475569' } }
          cel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } }
          cel.alignment = { ...alinhamento(c), vertical: 'middle' }
          cel.border = borda
        })
        cab.height = 18

        rowsOrdenadas.forEach((r, idx) => {
          const linha = ws.getRow(5 + idx)
          colunas.forEach((c, i) => {
            const cel = linha.getCell(i + 1)
            cel.value = c.excel ? c.excel(r) : c.valor(r)
            cel.font = { name: 'Arial', size: 8, color: { argb: 'FF1E293B' } }
            cel.alignment = alinhamento(c)
            cel.border = borda
            if (c.excel) cel.numFmt = '"R$" #,##0.00'
            if (idx % 2) cel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }
          })
        })
        ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: n } }

        const buffer = await wb.xlsx.writeBuffer()
        const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
        const a = document.createElement('a')
        a.href = url; a.download = `${nomeArquivo}.xlsx`; a.click()
        URL.revokeObjectURL(url)
        return
      }

      // PDF — A4 paisagem, tabela com quebra de linha nas células e cabeçalho repetido em cada página
      const { default: jsPDF } = await import('jspdf')
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
      const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 8
      const pesoTotal = colunas.reduce((s, c) => s + c.peso, 0)
      const larguras = colunas.map(c => ((W - 2 * M) * c.peso) / pesoTotal)
      const LH = 3.2, PAD = 1.2
      // Fonte padrão do jsPDF não tem travessão (—): troca por hífen para não sair caractere estranho
      const pdfTxt = (t) => String(t).replace(/[—–]/g, '-')
      let y = M

      const celulaX = (i) => M + larguras.slice(0, i).reduce((s, w) => s + w, 0)
      const escreverLinha = (textos, negrito) => {
        doc.setFont('helvetica', negrito ? 'bold' : 'normal')
        const quebrados = textos.map((t, i) => doc.splitTextToSize(pdfTxt(t), larguras[i] - 2 * PAD))
        const altura = Math.max(...quebrados.map(q => q.length)) * LH + 2 * PAD
        return { quebrados, altura }
      }
      const desenharLinha = ({ quebrados, altura }, fundo) => {
        if (fundo) { doc.setFillColor(...fundo); doc.rect(M, y, W - 2 * M, altura, 'F') }
        quebrados.forEach((linhas, i) => {
          const al = colunas[i].alinhar
          const x = al === 'right' ? celulaX(i) + larguras[i] - PAD : al === 'center' ? celulaX(i) + larguras[i] / 2 : celulaX(i) + PAD
          doc.text(linhas, x, y + PAD + 2.4, { align: al || 'left' })
        })
        doc.setDrawColor(226, 232, 240); doc.line(M, y + altura, W - M, y + altura)
        y += altura
      }
      const cabecalho = () => {
        doc.setFontSize(11); doc.setFont('helvetica', 'bold'); doc.setTextColor(15, 23, 42)
        doc.text(pdfTxt(titulo), M, y + 4)
        doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(100, 116, 139)
        doc.text(pdfTxt(subtitulo), M, y + 9)
        y += 13
        doc.setFontSize(7); doc.setTextColor(71, 85, 105)
        desenharLinha(escreverLinha(colunas.map(c => c.label.toUpperCase()), true), [241, 245, 249])
        doc.setTextColor(30, 41, 59)
      }

      cabecalho()
      rowsOrdenadas.forEach((r, idx) => {
        doc.setFontSize(7)
        const linha = escreverLinha(colunas.map(c => c.valor(r)), false)
        if (y + linha.altura > H - M) { doc.addPage(); y = M; cabecalho(); doc.setFontSize(7) }
        doc.setFont('helvetica', 'normal')
        desenharLinha(linha, idx % 2 ? [248, 250, 252] : null)
      })
      const paginas = doc.getNumberOfPages()
      for (let p = 1; p <= paginas; p++) {
        doc.setPage(p); doc.setFontSize(7); doc.setTextColor(148, 163, 184)
        doc.text(`Página ${p} de ${paginas}`, W - M, H - 3, { align: 'right' })
      }
      doc.save(`${nomeArquivo}.pdf`)
    } catch (e) { setErro(`Erro ao exportar: ${e.message || e}`) }
    finally { setExportando(false) }
  }

  // Opções da engrenagem: só aparece o que o grupo tem liberado (sem permissão = oculto).
  // Itens liberados mas indisponíveis no momento (ex.: sem empresa selecionada) ficam apagados com o motivo.
  const opcoesEngrenagem = [
    {
      id: 'inserir', visivel: pode('inserir_auditoria'), icon: Download, label: 'Inserir auditoria',
      desc: importando ? 'Importando...' : !filtroEmpresaId ? 'Selecione uma empresa antes' : empresaImportMicrowork ? 'Importar OS do MicroWork (API)' : 'Importar OS do SharePoint',
      disabled: importando || !filtroEmpresaId, onClick: handleAbrirImport, cor: 'text-indigo-600',
    },
    {
      id: 'editar', visivel: pode('editar_na_oficina'), icon: Pencil, label: 'Editar auditoria',
      desc: editar.motivo, disabled: !editar.pode, onClick: abrirModalEditar, cor: 'text-slate-600',
    },
    {
      id: 'voltar', visivel: pode('voltar_etapa'), icon: ArrowUp, label: 'Voltar etapa',
      desc: statusAud === 'a_responder' ? 'Volta para o Modo Conferência (nada é apagado)' : 'Só quando a auditoria está em A Responder',
      disabled: statusAud !== 'a_responder',
      onClick: () => setModalStatus({ para: 'conferencia', procedimento: 'Voltou para Conferência', titulo: 'Voltar para Conferência', texto: 'A auditoria volta para o Modo Conferência. Nada do que foi preenchido é apagado.' }),
      cor: 'text-slate-600',
    },
    {
      id: 'reabrir', visivel: pode('reabrir') || reabrirSemLimite, icon: RotateCcw, label: 'Reabrir auditoria',
      desc: reabrir.motivo, disabled: !reabrir.pode, onClick: () => abrirModalPrazo('Reaberta'), cor: 'text-amber-600',
    },
    {
      // Admin ou grupo com a ação 'programar_auditorias'
      id: 'programar', visivel: pode('programar_auditorias'), icon: CalendarClock, label: 'Programar auditorias',
      desc: 'Auditorias automáticas e regra de reabertura', disabled: false, onClick: abrirModalProgramar, cor: 'text-emerald-600',
    },
    {
      // Admin ou grupo com a ação 'metas_indicadores' — metas em % dos cards do Dashboard
      id: 'metas', visivel: pode('metas_indicadores'), icon: Target, label: 'Metas dos indicadores',
      desc: 'Meta em % de O.S. pendentes e > 30 dias', disabled: false, onClick: () => setModalMetas(true), cor: 'text-rose-600',
    },
    {
      id: 'situacoes', visivel: podeCadastrarSituacoes, icon: Tag, label: 'Situações de auditoria',
      desc: 'Cadastrar / editar as situações das OS', disabled: false, onClick: () => setModalSituacoes(true), cor: 'text-violet-600',
    },
    {
      // Abre o submenu PDF / Excel — exporta a tabela como está na tela (modo, filtros e ordenação)
      id: 'exportar', visivel: pode('exportar'), icon: FileDown, label: 'Exportar',
      desc: exportando ? 'Gerando arquivo...' : !auditoriaAtual ? 'Selecione uma auditoria' : rowsOrdenadas.length === 0 ? 'Nenhuma OS na tabela' : 'PDF ou Excel da tabela atual',
      disabled: exportando || !auditoriaAtual || rowsOrdenadas.length === 0, submenu: true, cor: 'text-sky-600',
    },
    {
      id: 'excluir', visivel: pode('excluir_auditoria'), icon: Trash2, label: 'Excluir auditoria',
      desc: auditoriaAtual ? `Auditoria de ${fmtDate(auditoriaAtual.data_auditoria)}` : 'Selecione uma auditoria',
      disabled: !auditoriaAtual, onClick: () => setModalExcluir(true), cor: 'text-red-600',
    },
  ].filter(op => op.visivel)

  // Engrenagem (Inserir / Editar / Reabrir / Exportar / Excluir...) — só as opções liberadas para o grupo
  const engrenagem = opcoesEngrenagem.length > 0 && (
      <div className="relative">
        <button
          onClick={() => setMenuAcoesAberto(v => !v)}
          aria-label="Opções da auditoria"
          title="Opções da auditoria"
          className={`flex items-center justify-center h-9 w-9 rounded-md border shadow-sm transition-colors ${
            menuAcoesAberto ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Settings className={`h-4 w-4 ${importando ? 'animate-spin' : ''}`} />
        </button>

        {menuAcoesAberto && (
          <>
            {/* clique fora fecha */}
            <div className="fixed inset-0 z-30" onClick={() => { setMenuAcoesAberto(false); setSubmenuExportar(false) }} />
            <div className="absolute right-0 top-full mt-1.5 z-40 w-64 rounded-lg border border-slate-200 bg-white shadow-xl py-1">
              {opcoesEngrenagem.map(op => (
                <React.Fragment key={op.id}>
                <button
                  disabled={op.disabled}
                  onClick={() => {
                    if (op.submenu) { setSubmenuExportar(v => !v); return }
                    setMenuAcoesAberto(false); setSubmenuExportar(false); op.onClick()
                  }}
                  className="w-full flex items-start gap-2.5 px-3 py-2 text-left hover:bg-slate-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                >
                  <op.icon className={`h-4 w-4 mt-0.5 shrink-0 ${op.cor}`} />
                  <span className="leading-tight flex-1">
                    <span className="block text-xs font-semibold text-slate-800">{op.label}</span>
                    <span className="block text-[10px] text-slate-400 mt-0.5">{op.desc}</span>
                  </span>
                  {op.submenu && <ChevronDown className={`h-3.5 w-3.5 mt-0.5 shrink-0 text-slate-400 transition-transform ${submenuExportar && !op.disabled ? 'rotate-180' : ''}`} />}
                </button>
                {op.submenu && submenuExportar && !op.disabled && (
                  <div className="ml-9 mr-3 mb-1.5 flex gap-1.5">
                    <button
                      onClick={() => { setMenuAcoesAberto(false); setSubmenuExportar(false); handleExportar('pdf') }}
                      className="flex-1 flex items-center justify-center gap-1.5 h-7 rounded-md border border-red-200 bg-red-50 text-red-700 text-[11px] font-bold hover:bg-red-100 transition-colors"
                    >
                      <FileText className="h-3.5 w-3.5" /> PDF
                    </button>
                    <button
                      onClick={() => { setMenuAcoesAberto(false); setSubmenuExportar(false); handleExportar('excel') }}
                      className="flex-1 flex items-center justify-center gap-1.5 h-7 rounded-md border border-green-200 bg-green-50 text-green-700 text-[11px] font-bold hover:bg-green-100 transition-colors"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
                    </button>
                  </div>
                )}
                </React.Fragment>
              ))}
            </div>
          </>
        )}
      </div>
  )

  // Seletores Empresa / Data da Auditoria — dentro do BI vão para o cabeçalho (slotFiltros), com rótulo branco
  const corRotulo = slotFiltros ? 'text-white' : 'text-slate-400'
  const filtrosSelecao = (
    <>
    <div className="flex flex-col gap-1 w-[240px]">
      <label className={`h-4 text-[10px] font-bold ${corRotulo} uppercase flex items-center gap-1`}>
        <Building2 className="h-3 w-3" /> Empresa
      </label>
      <div className="relative">
        <select
          value={filtroEmpresaId}
          onChange={e => {
            // Já seleciona a última auditoria realizada da empresa; sem auditoria → "Selecione uma auditoria"
            setFiltroEmpresaId(e.target.value)
            setAuditoriaId(e.target.value ? (auditoriasDaEmpresa(e.target.value)[0]?.id || '') : '')
          }}
          className="w-full h-9 text-[11px] px-2 pr-8 border border-slate-300 rounded-md focus:ring-2 focus:ring-indigo-500/20 bg-white appearance-none"
        >
          <option value="">— Selecione uma empresa —</option>
          {empresas.map(e => (
            <option key={e.id} value={e.id}>{nomeSeletorEmpresa(e)}</option>
          ))}
        </select>
        <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
      </div>
    </div>

    {/* Auditoria */}
    <div className="flex flex-col gap-1 w-[190px]">{/* cabe "dd/mm/aaaa — Em andamento" */}
      <label className={`h-4 text-[10px] font-bold ${corRotulo} uppercase flex items-center`}>Data da Auditoria</label>
      <div className="relative">
        <select
          value={auditoriaId}
          onChange={e => setAuditoriaId(e.target.value)}
          disabled={!filtroEmpresaId}
          className="w-full h-9 text-[11px] px-2 pr-8 border border-slate-300 rounded-md focus:ring-2 focus:ring-indigo-500/20 bg-white appearance-none disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <option value="">— Selecione uma auditoria —</option>
          {auditoriasFiltradas.map(a => (
            <option key={a.id} value={a.id}>
              {fmtDate(a.data_auditoria)} — {['respondido_total', 'respondido_parcial', 'sem_resposta'].includes(a.status) ? 'Finalizada' : 'Em andamento'}
            </option>
          ))}
        </select>
        <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
      </div>
    </div>
    </>
  )

  // Janelas (modais) da engrenagem e da tabela — também usadas no modo soEngrenagem (visão Dashboard do BI)
  const modais = (
    <>
      {/* MODAL PRAZO DE RESPOSTA (Conferido / Reabrir) */}
      {modalPrazo && auditoriaAtual && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[420px] shadow-xl overflow-hidden">
            <div className="p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="p-2 bg-amber-50 text-amber-600 rounded-full shrink-0">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {modalPrazo.procedimento === 'Conferido' ? 'Conferido — prazo de resposta' : 'Reabrir — novo prazo de resposta'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Até quando as OS pendentes devem ser respondidas no Modo Relatório — A Responder.
                    Vencido o prazo, a auditoria vira <strong>Respondido Total</strong> (tudo respondido), <strong>Respondido Parcial</strong> ou <strong>Sem Resposta</strong> (nada respondido).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Data</label>
                  <input
                    type="date"
                    value={prazoData}
                    onChange={e => setPrazoData(e.target.value)}
                    max={limiteRegraData}
                    className="w-full text-xs p-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Horário</label>
                  <input
                    type="time"
                    value={prazoHora}
                    onChange={e => setPrazoHora(e.target.value)}
                    className="w-full text-xs p-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>
              {modalPrazo.procedimento === 'Reaberta' && (
                <p className="text-[10px] text-amber-700 font-semibold">
                  {limiteRegraMs
                    ? `Regra de Reabertura: prazo máximo até ${limiteRegraTexto}. Pode escolher qualquer data e horário até esse limite.`
                    : 'Regra de Reabertura aplicada — como Admin, você pode definir qualquer prazo.'}
                </p>
              )}
              {!prazoNoFuturo && (
                <p className="text-[10px] text-red-600 font-semibold">Informe uma data e horário no futuro.</p>
              )}
              {prazoNoFuturo && !prazoDentroDoLimite && (
                <p className="text-[10px] text-red-600 font-semibold">Passou do limite da regra — escolha até {limiteRegraTexto}.</p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 p-3 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => setModalPrazo(null)}
                disabled={salvandoStatus}
                className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmarPrazo}
                disabled={salvandoStatus || !prazoValido}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-semibold text-white bg-green-600 hover:bg-green-700 shadow-sm transition-colors disabled:opacity-40"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {salvandoStatus ? 'Salvando...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDITAR AUDITORIA — tabela de conferência, só Na Oficina editável */}
      {modalEditar && auditoriaAtual && (() => {
        const q = buscaEditar.trim().toLowerCase()
        const lista = [...rows]
          .sort((a, b) => String(a.os_numero).localeCompare(String(b.os_numero), 'pt-BR', { numeric: true }))
          .filter(r => !q || [r.os_numero, r.veiculo_placa, r.veiculo_chassi].some(v => String(v || '').toLowerCase().includes(q)))
        const valorDe = (r) => (r.id in edicaoNaOficina ? edicaoNaOficina[r.id] : r.na_oficina)
        return (
          <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg border border-slate-200 w-full max-w-5xl max-h-[90vh] shadow-xl overflow-hidden flex flex-col">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Pencil className="h-4 w-4 text-indigo-600" /> Editar auditoria — Na Oficina e Responsável
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Auditoria de {fmtDate(auditoriaAtual.data_auditoria)}{auditoriaAtual.empresa_nome ? ` — ${auditoriaAtual.empresa_nome}` : ''} · só a coluna Na Oficina e o responsável podem ser alterados.
                  </p>
                </div>
              </div>

              {/* Linha 1: Responsável + Prazo de fechamento · Linha 2: Busca (antes da tabela) */}
              <div className="px-4 py-3 border-b border-slate-100 space-y-3">
              <div className="flex items-end gap-4 flex-wrap">
                {/* Responsável pelas respostas da auditoria (gerentes da empresa) — largo p/ "NOME COMPLETO — CARGO" */}
                <div className="flex flex-col gap-1 w-[520px] max-w-full">
                  <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                    <ShieldCheck className="h-3 w-3" /> Responsável pelas respostas
                  </label>
                  <select
                    value={responsavelEditarId}
                    onChange={e => setResponsavelEditarId(e.target.value)}
                    className={`text-xs p-2 border rounded-md bg-white ${responsavelMudou ? 'border-indigo-400 ring-2 ring-indigo-500/20' : 'border-slate-300'}`}
                  >
                    <option value="">— Sem responsável —</option>
                    {/* mantém o atual na lista mesmo se não for mais gerente ativo */}
                    {responsavelAtualId && !gerentesAuditoria.some(g => g.id === responsavelAtualId) && (
                      <option value={responsavelAtualId}>{rows.find(r => r.responsavel_id)?.responsavel_nome || 'Responsável atual'}</option>
                    )}
                    {gerentesAuditoria.map(r => <option key={r.id} value={r.id}>{r.nome}{r.cargo_nome ? ` — ${r.cargo_nome}` : ''}</option>)}
                  </select>
                </div>

                {/* Data e horário de fechamento (prazo de resposta) — só enquanto A Responder */}
                {podeEditarPrazo && (
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
                      <Clock className="h-3 w-3" /> Fechamento da auditoria (prazo)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="date"
                        value={prazoEditarData}
                        onChange={e => setPrazoEditarData(e.target.value)}
                        className={`text-xs p-2 border rounded-md ${prazoMudou ? 'border-indigo-400 ring-2 ring-indigo-500/20' : 'border-slate-300'}`}
                      />
                      <input
                        type="time"
                        value={prazoEditarHora}
                        onChange={e => setPrazoEditarHora(e.target.value)}
                        className={`text-xs p-2 border rounded-md ${prazoMudou ? 'border-indigo-400 ring-2 ring-indigo-500/20' : 'border-slate-300'}`}
                      />
                    </div>
                    {!prazoEditadoValido && <span className="text-[10px] text-red-600 font-semibold">Informe data e horário no futuro.</span>}
                  </div>
                )}
              </div>

                {/* Busca — abaixo do responsável */}
                <div className="relative max-w-md">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                  <input
                    value={buscaEditar}
                    onChange={e => setBuscaEditar(e.target.value)}
                    placeholder="Buscar Nº OS, placa ou chassi..."
                    className="w-full pl-8 pr-2 py-2 text-xs border border-slate-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 outline-none"
                  />
                </div>
              </div>

              <div className="overflow-auto flex-1">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                      <th className="p-3 whitespace-nowrap">Dt. OS</th>
                      <th className="p-3 whitespace-nowrap">Nº OS</th>
                      <th className="p-3 whitespace-nowrap">Placa</th>
                      <th className="p-3 whitespace-nowrap">Chassi</th>
                      <th className="p-3 whitespace-nowrap text-center w-28">Na Oficina</th>
                      <th className="p-3 whitespace-nowrap min-w-[240px]">Proprietário</th>
                      <th className="p-3 whitespace-nowrap min-w-[150px]">Modelo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                    {lista.map(r => {
                      const v = valorDe(r)
                      const alterado = r.id in edicaoNaOficina
                      return (
                        <tr key={r.id} className={alterado ? 'bg-indigo-50/60' : ''}>
                          <td className="p-3 whitespace-nowrap text-slate-500">{fmtDate(r.data_criacao)}</td>
                          <td className="p-3 font-mono font-bold text-slate-900 whitespace-nowrap">{r.os_numero || '—'}</td>
                          <td className="p-3 font-mono whitespace-nowrap font-semibold">{r.veiculo_placa || '—'}</td>
                          <td className="p-3 font-mono text-slate-500 whitespace-nowrap">{r.veiculo_chassi || '—'}</td>
                          <td className="p-3 text-center">
                            <select
                              value={v === true ? 'sim' : v === false ? 'nao' : ''}
                              onChange={e => {
                                const novo = e.target.value === 'sim' ? true : e.target.value === 'nao' ? false : null
                                setEdicaoNaOficina(prev => {
                                  const n = { ...prev }
                                  if (novo === (r.na_oficina ?? null)) delete n[r.id]; else n[r.id] = novo // voltou ao original = sem alteração
                                  return n
                                })
                              }}
                              className={`text-xs p-1 border rounded-md outline-none w-20 font-semibold ${
                                v === true ? 'bg-green-100 border-green-300 text-green-700'
                                : v === false ? 'bg-red-100 border-red-300 text-red-700'
                                : 'bg-white border-slate-200 text-slate-700'
                              }`}
                            >
                              <option value="" className="bg-white text-slate-500">—</option>
                              <option value="sim" className="bg-white text-green-700 font-semibold">Sim</option>
                              <option value="nao" className="bg-white text-red-700 font-semibold">Não</option>
                            </select>
                          </td>
                          <td className="p-3">{r.proprietario_veiculo || '—'}</td>
                          <td className="p-3 text-slate-600">{r.veiculo_modelo || '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between gap-2 p-3 bg-slate-50 border-t border-slate-100">
                <span className="text-[11px] text-slate-500">
                  {qtdAlteracoes || responsavelMudou || prazoMudou ? (
                    <>
                      {qtdAlteracoes > 0 && <><strong className="text-indigo-700">{qtdAlteracoes}</strong> OS alterada(s)</>}
                      {qtdAlteracoes > 0 && responsavelMudou && ' · '}
                      {responsavelMudou && <strong className="text-indigo-700">responsável alterado</strong>}
                      {prazoMudou && (qtdAlteracoes > 0 || responsavelMudou) && ' · '}
                      {prazoMudou && <strong className="text-indigo-700">prazo de fechamento alterado</strong>}
                      {' — ainda não salvo'}
                    </>
                  ) : 'Nenhuma alteração'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => { setModalEditar(false); setEdicaoNaOficina({}) }}
                    disabled={salvandoEdicao}
                    className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleSalvarEdicao}
                    disabled={salvandoEdicao || (!qtdAlteracoes && !responsavelMudou && !prazoMudou) || !prazoEditadoValido}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-colors disabled:opacity-40"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {salvandoEdicao ? 'Salvando...' : 'Salvar'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {/* MODAL PROGRAMAR AUDITORIAS (só Admin) */}
      {modalProgramar && (() => {
        const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
        const empresaDe = (id) => empresas.find(e => e.id === id)
        const gerentesForm = responsaveis.filter(r => r.empresa_id === formAg.empresa_id)
        const dh = (d) => d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
        const corResultado = { gerada: 'bg-green-100 text-green-700', pulada: 'bg-amber-100 text-amber-700', erro: 'bg-red-100 text-red-700' }
        return (
          <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-slate-50 rounded-lg border border-slate-200 w-full max-w-5xl max-h-[92vh] shadow-xl overflow-hidden flex flex-col">
              <div className="p-4 bg-white border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <CalendarClock className="h-4 w-4 text-emerald-600" /> Programar auditorias
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {abaProgramar === 'regra'
                      ? 'Prazo para reabrir uma auditoria encerrada e por quanto tempo ela pode ficar reaberta.'
                      : <>A auditoria é gerada sozinha no dia e horário programados (Trucks: SharePoint · Motos: MicroWork).
                        Não é gerada se a empresa já tiver auditoria em Conferência ou A Responder.</>}
                  </p>
                </div>
                <button onClick={() => setModalProgramar(false)} className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Abas tipo "pasta": Regra de Reabertura | Programação de Auditorias */}
              <div className="px-4 pt-3 bg-white">
                <div className="flex items-end gap-1 border-b-2 border-sky-600">
                  {[['regra', 'Regra de Reabertura', Clock], ['programacao', 'Programação de Auditorias', CalendarClock]].map(([id, label, Icone]) => (
                    <button key={id} type="button" onClick={() => setAbaProgramar(id)}
                      className={`inline-flex items-center gap-1.5 px-4 rounded-t-md border border-b-0 text-[11px] font-semibold uppercase transition-colors ${
                        abaProgramar === id
                          ? 'py-2 bg-gradient-to-b from-sky-500 to-sky-600 border-sky-600 text-white shadow-sm'
                          : 'py-1.5 bg-gradient-to-b from-white to-slate-100 border-slate-300 text-slate-500 hover:text-slate-800 hover:to-slate-50'}`}>
                      <Icone className="h-3.5 w-3.5" />{label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4 space-y-4 overflow-y-auto">
                {/* Regra de reabertura (prazo de toda reabertura; usuário não altera, só o Admin) */}
                {abaProgramar === 'regra' && (() => {
                  const horasNum = Number(formRegra.reabertura_horas)
                  const janelaNum = Number(formRegra.reabertura_janela_dias)
                  const horaOk = (v) => /^\d{2}:\d{2}/.test(v || '')
                  const valida = horasNum >= 1 && horasNum <= 200 && janelaNum >= 0 && janelaNum <= 30
                    && horaOk(formRegra.expediente_inicio) && horaOk(formRegra.expediente_fim)
                    && formRegra.expediente_fim > formRegra.expediente_inicio
                  const previa = calcularPrazoReabertura({ ...formRegra, reabertura_horas: horasNum || 1 })
                  const salvarRegra = async () => {
                    if (!valida) return
                    setSalvandoRegra(true)
                    try {
                      const salvo = await apiService.saveAuditoriaConfig({
                        reabertura_janela_dias: janelaNum,
                        reabertura_horas: horasNum,
                        expediente_inicio: formRegra.expediente_inicio,
                        expediente_fim: formRegra.expediente_fim,
                        reabertura_pular_fds: formRegra.reabertura_pular_fds,
                      }, user?.email || '')
                      setConfigAud(salvo)
                    } catch (e) { setErro(e.message || String(e)) }
                    finally { setSalvandoRegra(false) }
                  }
                  const mudou = !configAud
                    || janelaNum !== Number(configAud.reabertura_janela_dias)
                    || horasNum !== Number(configAud.reabertura_horas)
                    || formRegra.expediente_inicio !== String(configAud.expediente_inicio || '').slice(0, 5)
                    || formRegra.expediente_fim !== String(configAud.expediente_fim || '').slice(0, 5)
                    || formRegra.reabertura_pular_fds !== configAud.reabertura_pular_fds
                  return (
                    <div className="bg-white rounded-lg border border-amber-200 shadow-sm p-4 space-y-3">
                      <div className="flex items-start gap-2">
                        <Clock className="h-4 w-4 text-amber-600 mt-0.5" />
                        <div>
                          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Regra de reabertura</h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            1) Até quantos dias depois do FECHAMENTO a auditoria ainda pode ser reaberta (vale até o fim do expediente do último dia).
                            2) Depois de reaberta, por quantas HORAS DE EXPEDIENTE ela pode ficar aberta — o usuário escolhe qualquer prazo até esse limite. O Admin não tem limites.
                          </p>
                        </div>
                      </div>
                      <div className="flex items-end gap-3 flex-wrap">
                        <div className="flex flex-col gap-1 w-48">
                          <label className="text-[10px] font-bold text-slate-400 uppercase">Pode reabrir até (dias após fechar)</label>
                          <input
                            type="number" min={0} max={30}
                            value={formRegra.reabertura_janela_dias}
                            onChange={e => setFormRegra(p => ({ ...p, reabertura_janela_dias: e.target.value }))}
                            className="text-xs p-2 border border-slate-300 rounded-md"
                          />
                        </div>
                        <div className="flex flex-col gap-1 w-44">
                          <label className="text-[10px] font-bold text-slate-400 uppercase">Horas de expediente (máx.)</label>
                          <input
                            type="number" min={1} max={200}
                            value={formRegra.reabertura_horas}
                            onChange={e => setFormRegra(p => ({ ...p, reabertura_horas: e.target.value }))}
                            className="text-xs p-2 border border-slate-300 rounded-md"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-bold text-slate-400 uppercase">Início do expediente</label>
                          <input
                            type="time"
                            value={formRegra.expediente_inicio}
                            onChange={e => setFormRegra(p => ({ ...p, expediente_inicio: e.target.value }))}
                            className="text-xs p-2 border border-slate-300 rounded-md"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] font-bold text-slate-400 uppercase">Fim do expediente</label>
                          <input
                            type="time"
                            value={formRegra.expediente_fim}
                            onChange={e => setFormRegra(p => ({ ...p, expediente_fim: e.target.value }))}
                            className="text-xs p-2 border border-slate-300 rounded-md"
                          />
                        </div>
                        <label className="flex items-center gap-2 text-xs text-slate-600 pb-2">
                          <input
                            type="checkbox"
                            checked={formRegra.reabertura_pular_fds}
                            onChange={e => setFormRegra(p => ({ ...p, reabertura_pular_fds: e.target.checked }))}
                            className="accent-amber-600"
                          />
                          Contar só dias úteis (pular sábado e domingo)
                        </label>
                        <button
                          onClick={salvarRegra}
                          disabled={salvandoRegra || !valida || !mudou}
                          className="ml-auto flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 shadow-sm disabled:opacity-40"
                        >
                          <Save className="h-3.5 w-3.5" />
                          {salvandoRegra ? 'Salvando...' : 'Salvar regra'}
                        </button>
                      </div>
                      <div className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                        Exemplo: auditoria fechada hoje pode ser reaberta até o fim do expediente de{' '}
                        <strong>{janelaNum === 0 ? 'hoje' : `${janelaNum} dia(s)${formRegra.reabertura_pular_fds ? ' úteis' : ''} depois`}</strong>
                        {' '}({formRegra.expediente_fim}). Se reaberta agora, o prazo poderia ir até{' '}
                        <strong>{previa.toLocaleDateString('pt-BR')} às {previa.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</strong>.
                        {!mudou && <span className="ml-1 text-green-700 font-semibold">· Regra salva.</span>}
                      </div>
                      {!valida && <p className="text-[10px] text-red-600 font-semibold">Dias para reabrir entre 0 e 30, horas entre 1 e 200, e o fim do expediente precisa ser depois do início.</p>}
                    </div>
                  )
                })()}

                {abaProgramar === 'programacao' && (<>
                {/* Formulário */}
                <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 space-y-3">
                  <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider">{formAg.id ? 'Editar programação' : 'Nova programação'}</h4>
                  <div className="flex items-end gap-3 flex-wrap">
                    <div className="flex flex-col gap-1 w-[240px]">
                      <label className="text-[10px] font-bold text-slate-400 uppercase">Empresa</label>
                      <select
                        value={formAg.empresa_id}
                        onChange={e => setFormAg(p => ({ ...p, empresa_id: e.target.value, responsavel_id: '' }))}
                        className="text-xs p-2 border border-slate-300 rounded-md bg-white"
                      >
                        <option value="">— Selecione —</option>
                        {empresas.map(e => <option key={e.id} value={e.id}>{nomeSeletorEmpresa(e)}</option>)}
                      </select>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase">Dias da semana</label>
                      <div className="flex gap-1">
                        {DIAS_SEMANA.map((d, i) => {
                          const on = formAg.dias_semana.includes(i)
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setFormAg(p => ({ ...p, dias_semana: on ? p.dias_semana.filter(x => x !== i) : [...p.dias_semana, i] }))}
                              className={`px-2 py-1.5 rounded-md text-[11px] font-semibold border transition-colors ${
                                on ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'
                              }`}
                            >{d}</button>
                          )
                        })}
                      </div>
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[10px] font-bold text-slate-400 uppercase">Horário</label>
                      <input
                        type="time"
                        value={formAg.hora}
                        onChange={e => setFormAg(p => ({ ...p, hora: e.target.value }))}
                        className="text-xs p-2 border border-slate-300 rounded-md"
                      />
                    </div>
                    <div className="flex flex-col gap-1 w-[260px]">
                      <label className="text-[10px] font-bold text-slate-400 uppercase">Responsável pela auditoria</label>
                      <select
                        value={formAg.responsavel_id}
                        onChange={e => setFormAg(p => ({ ...p, responsavel_id: e.target.value }))}
                        disabled={!formAg.empresa_id}
                        className="text-xs p-2 border border-slate-300 rounded-md bg-white disabled:opacity-50"
                      >
                        <option value="">— Sem responsável —</option>
                        {gerentesForm.map(r => <option key={r.id} value={r.id}>{r.nome}{r.cargo_nome ? ` — ${r.cargo_nome}` : ''}</option>)}
                      </select>
                    </div>
                    <label className="flex items-center gap-1.5 text-xs text-slate-600 pb-2">
                      <input type="checkbox" checked={formAg.ativo} onChange={e => setFormAg(p => ({ ...p, ativo: e.target.checked }))} className="accent-emerald-600" />
                      Ativo
                    </label>
                    <div className="flex items-center gap-2 ml-auto">
                      {formAg.id && (
                        <button onClick={() => setFormAg(AG_VAZIO)} className="px-3 py-2 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-100">Cancelar</button>
                      )}
                      <button
                        onClick={handleSalvarAg}
                        disabled={salvandoAg || !formAgValido}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 shadow-sm transition-colors disabled:opacity-40"
                      >
                        <Save className="h-3.5 w-3.5" />
                        {salvandoAg ? 'Salvando...' : formAg.id ? 'Salvar' : 'Adicionar'}
                      </button>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400">Horário de Mato Grosso do Sul (Campo Grande). Verificação a cada 5 minutos — a auditoria aparece em até 5 min após o horário.</p>
                </div>

                {/* Lista */}
                <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
                  {agendamentos.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-400">Nenhuma auditoria programada.</p>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] font-bold uppercase">
                          <th className="p-3">Empresa</th>
                          <th className="p-3">Dias</th>
                          <th className="p-3">Horário</th>
                          <th className="p-3">Responsável</th>
                          <th className="p-3 text-center">Ativo</th>
                          <th className="p-3">Última execução</th>
                          <th className="p-3 text-center">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {agendamentos.map(ag => {
                          const emp = empresaDe(ag.empresa_id)
                          return (
                            <tr key={ag.id} className={formAg.id === ag.id ? 'bg-emerald-50/60' : ''}>
                              <td className="p-3 font-semibold whitespace-nowrap">{emp ? nomeSeletorEmpresa(emp) : '—'}</td>
                              <td className="p-3 whitespace-nowrap">{(ag.dias_semana || []).map(i => DIAS_SEMANA[i]).join(', ')}</td>
                              <td className="p-3 whitespace-nowrap">{String(ag.hora || '').slice(0, 5)}</td>
                              <td className="p-3">{ag.responsavel_nome || '—'}</td>
                              <td className="p-3 text-center">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${ag.ativo ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>{ag.ativo ? 'Sim' : 'Não'}</span>
                              </td>
                              <td className="p-3">
                                {ag.ultimo_resultado ? (
                                  <div className="space-y-0.5">
                                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${corResultado[ag.ultimo_resultado] || ''}`}>
                                      {{ gerada: 'Gerada', pulada: 'Não gerada', erro: 'Erro' }[ag.ultimo_resultado]}
                                    </span>
                                    <span className="ml-1.5 text-slate-500">{dh(ag.ultima_execucao_em)}</span>
                                    {ag.ultima_mensagem && <p className="text-[10px] text-slate-500">{ag.ultima_mensagem}</p>}
                                  </div>
                                ) : <span className="text-slate-300">Ainda não executado</span>}
                              </td>
                              <td className="p-3 text-center whitespace-nowrap">
                                {excluirAgId === ag.id ? (
                                  <span className="inline-flex items-center gap-1">
                                    <button onClick={() => handleExcluirAg(ag.id)} className="px-2 py-1 rounded text-[10px] font-bold text-white bg-red-600 hover:bg-red-700">Excluir</button>
                                    <button onClick={() => setExcluirAgId(null)} className="px-2 py-1 rounded text-[10px] font-semibold text-slate-500 hover:bg-slate-100">Voltar</button>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1">
                                    <button
                                      onClick={() => setFormAg({ id: ag.id, empresa_id: ag.empresa_id, dias_semana: ag.dias_semana || [], hora: String(ag.hora || '').slice(0, 5), responsavel_id: ag.responsavel_id || '', ativo: ag.ativo })}
                                      className="p-1 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded" title="Editar (trocar responsável, dias, horário)"
                                    ><Pencil className="h-3.5 w-3.5" /></button>
                                    <button onClick={() => setExcluirAgId(ag.id)} className="p-1 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded" title="Excluir">
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
                </>)}
              </div>
            </div>
          </div>
        )
      })()}

      {/* MODAL SITUAÇÕES DE AUDITORIA (cadastro, aberto pela engrenagem) */}
      {modalMetas && (
        <MetasIndicadoresAuditoriaModal config={configAud} usuario={user?.email}
          onClose={() => setModalMetas(false)} onSalvo={(salvo) => salvo && setConfigAud(salvo)} />
      )}
      {modalSituacoes && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-slate-50 rounded-lg border border-slate-200 w-full max-w-6xl max-h-[92vh] shadow-xl overflow-hidden flex flex-col">
            <div className="p-4 bg-white border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Tag className="h-4 w-4 text-violet-600" /> Situações de Auditoria
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">Cadastro de situações para classificar as OS nas auditorias.</p>
              </div>
              <button onClick={() => setModalSituacoes(false)} className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto">
              <AuditoriaSituacoes embedded onChange={lista => setSituacoes(lista.filter(s => s.ativo))} />
            </div>
          </div>
        </div>
      )}

      {/* MODAL HISTÓRICO DA OS — em quais auditorias anteriores a OS apareceu e com qual resposta */}
      {modalHistoricoOs && (() => {
        const lista = historicoOs?.get(modalHistoricoOs.os_numero) || []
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

      {/* MODAL HISTÓRICO DE REABERTURAS */}
      {modalHistorico && auditoriaAtual && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-xl shadow-xl overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <History className="h-4 w-4 text-amber-600" /> Histórico de fechamentos e reaberturas
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Auditoria de {fmtDate(auditoriaAtual.data_auditoria)}{auditoriaAtual.empresa_nome ? ` — ${auditoriaAtual.empresa_nome}` : ''}
                </p>
              </div>
              <button onClick={() => setModalHistorico(false)} className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[60vh] overflow-y-auto">
              {reaberturas.length === 0 ? (
                <p className="p-8 text-center text-xs text-slate-400">Esta auditoria ainda não foi fechada nem reaberta.</p>
              ) : (
                // Linha do tempo, em ordem: Fechada → Reaberta → Fechada → …
                <ol className="p-4 space-y-3">
                  {reaberturas.map((r, i) => {
                    const dh = (d) => d ? new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
                    const fechamento = r.tipo === 'fechamento'
                    const nomeStatus = (s) => ({ respondido_total: 'Respondido Total', respondido_parcial: 'Respondido Parcial', sem_resposta: 'Sem Resposta' }[s] || s || '')
                    const quem = nomePorEmail.get((r.reaberto_por || '').toLowerCase()) || r.reaberto_por || '—'
                    return (
                      <li key={r.id} className="flex items-start gap-3">
                        <span className={`mt-0.5 h-6 w-6 shrink-0 rounded-full flex items-center justify-center text-[10px] font-bold ${
                          fechamento ? 'bg-slate-700 text-white' : 'bg-amber-100 text-amber-700'
                        }`}>{i + 1}</span>
                        <div className="text-xs text-slate-600 leading-relaxed">
                          <span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold mr-1.5 ${
                            fechamento ? 'bg-slate-100 text-slate-700' : 'bg-amber-100 text-amber-700'
                          }`}>
                            {fechamento ? `Fechada — ${nomeStatus(r.resultado)}` : 'Reaberta'}
                          </span>
                          por <strong className="text-slate-800">{quem}</strong>
                          {r.por_admin && <span className="ml-1 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 text-[9px] font-bold">{fechamento ? 'ADMIN' : 'SEM LIMITE'}</span>}
                          {' '}em <strong className="text-slate-800">{dh(r.reaberto_em)}</strong>
                          {!fechamento && (
                            <span className="block text-[11px] text-slate-500">
                              Estava em {nomeStatus(r.status_anterior) || '—'} · novo prazo: {dh(r.prazo_novo)}
                            </span>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AVISO: resposta incompleta — informa o que falta preencher na OS */}
      {respostaFaltando && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[400px] shadow-xl overflow-hidden">
            <div className="p-5 flex items-start gap-3">
              <div className="p-2 bg-amber-50 text-amber-600 rounded-full shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900">Resposta incompleta — OS {respostaFaltando.os}</h3>
                <p className="text-xs text-slate-500">Para responder, preencha também:</p>
                <ul className="space-y-1">
                  {respostaFaltando.campos.map(c => (
                    <li key={c} className="flex items-center gap-1.5 text-xs font-semibold text-red-600">
                      <XCircle className="h-3.5 w-3.5" /> {c}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <div className="flex items-center justify-end p-3 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => setRespostaFaltando(null)}
                className="px-4 py-1.5 rounded-md text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PENDENCIAR */}
      {modalPendenciar && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[420px] shadow-xl overflow-hidden">
            <div className="p-5 flex items-start gap-3">
              <div className="p-2 bg-red-50 text-red-600 rounded-full shrink-0">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Pendenciar OS</h3>
                <p className="text-xs text-slate-500">
                  Marcar <strong className="text-slate-700">{selecionadas.size} OS</strong> selecionada(s) como <strong className="text-red-600">Na Oficina = Não</strong>?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 p-3 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => setModalPendenciar(false)}
                disabled={pendenciando}
                className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handlePendenciar}
                disabled={pendenciando}
                className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-red-600 hover:bg-red-700 shadow-sm transition-colors disabled:opacity-50"
              >
                {pendenciando ? 'Pendenciando...' : 'Pendenciar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL MUDAR STATUS DA AUDITORIA */}
      {modalStatus && auditoriaAtual && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[420px] shadow-xl overflow-hidden">
            <div className="p-5 space-y-1">
              <h3 className="text-sm font-bold text-slate-900">{modalStatus.titulo}</h3>
              <p className="text-xs text-slate-500">
                Auditoria de <strong className="text-slate-700">{fmtDate(auditoriaAtual.data_auditoria)}</strong>
                {auditoriaAtual.empresa_nome ? ` — ${auditoriaAtual.empresa_nome}` : ''}.
              </p>
              <p className="text-xs text-slate-600 pt-1">{modalStatus.texto}</p>
            </div>
            <div className="flex items-center justify-end gap-2 p-3 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => setModalStatus(null)}
                disabled={salvandoStatus}
                className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleMudarStatus}
                disabled={salvandoStatus}
                className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-colors disabled:opacity-50"
              >
                {salvandoStatus ? 'Salvando...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EXCLUIR AUDITORIA */}
      {modalExcluir && auditoriaAtual && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[420px] shadow-xl overflow-hidden">
            <div className="p-5 flex items-start gap-3">
              <div className="p-2 bg-red-50 text-red-600 rounded-full shrink-0">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Excluir Auditoria</h3>
                <p className="text-xs text-slate-500">
                  Confirma a exclusão da auditoria de <strong className="text-slate-700">{fmtDate(auditoriaAtual.data_auditoria)}</strong>
                  {auditoriaAtual.empresa_nome ? ` — ${auditoriaAtual.empresa_nome}` : ''}?
                </p>
                <p className="text-xs text-red-600 font-semibold mt-1">
                  Todas as {auditoriaAtual.total_os} OS e edições serão removidas permanentemente.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 p-3 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => setModalExcluir(false)}
                disabled={excluindo}
                className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleExcluirAuditoria}
                disabled={excluindo}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-red-600 hover:bg-red-700 shadow-sm transition-colors disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {excluindo ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE IMPORTAÇÃO */}
      {modalImportar && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-lg border border-slate-200 w-[440px] shadow-xl overflow-hidden">
            <div className="p-5 border-b border-slate-100">
              <div className="flex items-start gap-3">
                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-full shrink-0">
                  <Download className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {empresaImportMicrowork ? 'Importar OS do MicroWork' : 'Importar OS do SharePoint'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Empresa: <strong className="text-slate-700">{(() => { const e = empresas.find(e => e.id === filtroEmpresaId); return e ? nomeSeletorEmpresa(e) : '' })()}</strong>
                  </p>
                  {empresaImportMicrowork ? (
                    <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      Fonte: <strong className="text-slate-700">API MicroWork — consulta em tempo real</strong>
                    </p>
                  ) : (
                  <p
                    className="text-xs text-slate-500 mt-0.5 flex items-center gap-1"
                    title="Data de atualização do arquivo ROF001_OSABERTA no SharePoint, usado na importação"
                  >
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    Arquivo atualizado em
                    <strong className={arquivoInfoStatus === 'erro' ? 'text-red-600' : 'text-slate-700'}>
                      {arquivoInfoStatus === 'carregando' ? '...'
                        : arquivoInfoStatus === 'erro' || !arquivoAtualizadoEm ? 'indisponível'
                        : new Date(arquivoAtualizadoEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </strong>
                  </p>
                  )}
                </div>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase">
                  Responsável pela Auditoria
                </label>
                <div className="relative">
                  <select
                    value={responsavelImportId}
                    onChange={e => setResponsavelImportId(e.target.value)}
                    className="w-full text-xs p-2.5 pr-8 border border-slate-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 bg-white appearance-none"
                  >
                    <option value="">— Sem responsável definido —</option>
                    {responsaveisEmpresa.map(r => (
                      <option key={r.id} value={r.id}>{r.nome}{r.cargo_nome ? ` — ${r.cargo_nome}` : ''}</option>
                    ))}
                  </select>
                  <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
                </div>
                <p className="text-[10px] text-slate-400">
                  {responsaveisEmpresa.length === 0
                    ? 'Nenhum funcionário ativo dos agrupamentos Gerentes / Gerente Geral nesta empresa (verifique em Funcionários / Cargos).'
                    : 'Funcionários ativos dos agrupamentos Gerentes e Gerente Geral desta empresa. O responsável será gravado em todas as OS importadas.'}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 p-4 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => setModalImportar(false)}
                className="px-4 py-2 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={handleImportar}
                className="flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-colors"
              >
                <Download className="h-3.5 w-3.5" />
                Confirmar Importação
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DETALHE DA OS — Situação / Observação / Dt. Previsão */}
      {modalDetalheRow && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-md shadow-xl overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">OS {modalDetalheRow.os_numero}</h3>
                <p className="text-xs text-slate-500 mt-0.5">Situação, descrição da situação e data de previsão.</p>
              </div>
              <button onClick={fecharModalDetalhe} className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Situação <span className="text-red-500">*</span></label>
                <select
                  value={formDetalhe.situacao_id}
                  onChange={e => setFormDetalhe(prev => ({ ...prev, situacao_id: e.target.value }))}
                  className="w-full text-xs p-2 border border-slate-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 bg-white"
                >
                  <option value="">— Selecionar —</option>
                  {situacoes.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Descrição da Situação <span className="text-red-500">*</span></label>
                <textarea
                  value={formDetalhe.observacao}
                  onChange={e => setFormDetalhe(prev => ({ ...prev, observacao: e.target.value }))}
                  placeholder="Descrição da situação..."
                  rows={3}
                  className="w-full text-xs p-2 border border-slate-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 resize-none"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Dt. Previsão <span className="text-red-500">*</span></label>
                <input
                  type="date"
                  value={formDetalhe.data_previsao}
                  onChange={e => setFormDetalhe(prev => ({ ...prev, data_previsao: e.target.value }))}
                  className="w-full text-xs p-2 border border-slate-200 rounded-md focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              {!detalheValido && (
                <p className="text-[10px] text-amber-600 font-semibold">Preencha todos os campos para poder salvar.</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 p-4 bg-slate-50 border-t border-slate-100">
              {/* Excluir informação: limpa Situação/Observação/Dt. Previsão da OS e fecha */}
              <button
                onClick={handleExcluirDetalhe}
                disabled={salvandoDetalhe || !temDetalheSalvo}
                title={temDetalheSalvo ? 'Apagar Situação, Descrição da Situação e Dt. Previsão desta OS' : 'Nada salvo para excluir'}
                className="mr-auto flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold text-red-600 border border-red-200 hover:bg-red-50 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Excluir informação
              </button>
              <button
                onClick={fecharModalDetalhe}
                disabled={salvandoDetalhe}
                className="px-3 py-2 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={handleSalvarDetalhe}
                disabled={salvandoDetalhe || !detalheValido}
                className="flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-colors disabled:opacity-40"
              >
                <Save className={`h-3.5 w-3.5 ${salvandoDetalhe ? 'animate-spin' : ''}`} />
                {salvandoDetalhe ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  )

  // Engrenagem: no BI vai para o cabeçalho (slotEngrenagem); fora do BI fica ao lado dos seletores
  // Manual de operação — abre numa aba nova; livre para todos, fica ao lado da engrenagem.
  // Dentro do BI (embedded) o botão é da página do BI, que mostra nas duas visões.
  const botaoManual = !embedded && (
    <button
      type="button"
      onClick={() => window.open('/auditoria-os-aberto-manual', '_blank')}
      title="Manual de operação"
      aria-label="Manual de operação"
      className="flex items-center justify-center h-9 w-9 rounded-md border border-slate-300 bg-white text-slate-600 shadow-sm hover:bg-slate-50 transition-colors"
    >
      <BookOpen className="h-4 w-4" />
    </button>
  )
  const acoesCabecalho = (engrenagem || botaoManual) && (
    <div className="flex items-end gap-2">{engrenagem}{botaoManual}</div>
  )
  const engrenagemPosicionada = slotEngrenagem ? (acoesCabecalho && createPortal(acoesCabecalho, slotEngrenagem)) : acoesCabecalho

  // Visão Dashboard do BI: só a engrenagem e as janelas dela, sem a tabela
  if (soEngrenagem) return <>{engrenagemPosicionada}{modais}</>

  return (
    <div className={embedded ? 'space-y-5' : 'p-6 space-y-5 max-w-screen-2xl'}>

      {/* CABEÇALHO — dentro do BI (embedded) o título fica no cabeçalho do BI; aqui sobram os seletores e a engrenagem */}
      <div className={embedded ? `flex items-end ${onSlotVisao ? 'justify-between' : 'justify-end'}` : 'flex items-center justify-between border-b border-slate-200 pb-4'}>
        {/* No BI: abas (Indicadores · O.S. Pendentes · O.S. ≥ 30 Dias · Auditoria) desenhadas pela página, à esquerda */}
        {embedded && barraAbas}
        {embedded && onSlotVisao && !barraAbas && (
          <div className="flex items-end gap-1 border-b-2 border-sky-600">
            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-t-md border border-b-0 border-sky-600 bg-gradient-to-b from-sky-500 to-sky-600 text-white shadow-sm text-[11px] font-semibold uppercase">
              <ClipboardList className="h-3.5 w-3.5" />Auditoria
            </span>
          </div>
        )}
        {!embedded && (
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-indigo-600" />
            Auditoria O.S. Aberta
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Selecione a empresa, importe as OS do SharePoint e acompanhe por auditoria.
          </p>
        </div>
        )}
        <div className="flex items-end gap-3 flex-wrap justify-end">
          {/* Empresa / Data da Auditoria: no cabeçalho do BI quando embutido */}
          {!slotFiltros && filtrosSelecao}
          {slotFiltros && createPortal(<div className="flex items-end gap-3">{filtrosSelecao}</div>, slotFiltros)}

          {/* No BI a engrenagem vai para o cabeçalho, ao lado da Data da Auditoria */}
          {engrenagemPosicionada}
          {/* Ícones Dashboard | Controle do BI (desenhados pela página do BI) */}
          {onSlotVisao && <div ref={onSlotVisao} />}
        </div>
      </div>

      {/* ERRO */}
      {erro && (
        <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          <AlertTriangle className="h-4 w-4 text-red-600 shrink-0" />
          <p className="text-xs text-red-700 font-semibold">{erro}</p>
          <button onClick={() => setErro(null)} className="ml-auto text-red-400 hover:text-red-600 text-xs">✕</button>
        </div>
      )}

      {/* Aviso: empresa sem auditoria */}
      {filtroEmpresaId && auditoriasFiltradas.length === 0 && (
        <p className="text-xs text-slate-500">Nenhuma auditoria para esta empresa. Use o botão de inserir auditoria (ícone de download) no topo.</p>
      )}

      {/* Status da auditoria — etapas (concluída / atual / próxima) + ação para avançar */}
      {auditoriaAtual && (
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm px-4 py-3 flex items-center justify-between gap-4 flex-wrap md:flex-nowrap">
          {/* Informações à esquerda (quebram linha dentro da coluna); quadro de status à direita, sempre
              centralizado na altura — não desce para baixo quando a linha de etapas é longa */}
          <div className="flex flex-col gap-1.5 flex-1 min-w-0">
          {/* Status fica à direita: Conferência (etiqueta), A Responder (quadro do prazo), encerradas (etiqueta colorida) */}

          {/* Linha 2: quantidade de OS + valor total + responsável (definido na importação) */}
          <div className="flex items-center gap-4 flex-wrap text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <ClipboardList className="h-3.5 w-3.5 text-slate-400" />
              <strong className="text-slate-700">{auditoriaAtual.total_os}</strong> OS
            </span>
            {!loading && rows.length > 0 && (
              <span className="flex items-center gap-1">
                <Banknote className="h-3.5 w-3.5 text-slate-400" />
                <strong className="text-slate-700">{fmt(totalValorOS)}</strong>
              </span>
            )}
            <span className="hidden sm:block h-4 w-px bg-slate-200" />
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
              Responsável:
              <strong className="text-slate-700">{responsavelAuditoria || '—'}</strong>
            </span>
          </div>

          {/* Linha 3: etapas realizadas, lado a lado — Aberta · Conferido · Respondido (quem e quando) */}
          {(() => {
            const a = auditoriaAtual
            const nomeDe = (email) => nomePorEmail.get((email || '').toLowerCase()) || email || '—'
            const fmtDH = (d) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
            // Reaberturas ficam só no histórico; o fechamento é sempre o último da linha
            const etapas = [
              { proc: 'Aberta',     por: a.importado_por,  em: a.criado_em },
              { proc: 'Conferido',  por: a.conferido_por,  em: a.conferido_em },
              // Encerramento na linha de etapas: sempre "Finalizado" (o resultado aparece no quadro à direita)
              { proc: 'Finalizado', por: a.respondido_por, em: a.respondido_em },
            ].filter(e => e && e.em)
             .sort((x, y) => new Date(x.em) - new Date(y.em))
            return (
              <span className="flex items-center gap-x-3 gap-y-1 text-xs text-slate-500 flex-wrap">
                <User className="h-3.5 w-3.5 text-slate-400" />
                {etapas.map((e, i) => (
                  <React.Fragment key={e.proc}>
                    {i > 0 && <span className="text-slate-300">·</span>}
                    <span className="flex items-center gap-1">
                      <strong className="text-slate-700">{e.proc}</strong>
                      por <strong className="text-slate-700">{nomeDe(e.por)}</strong>
                      em {fmtDH(e.em)}
                    </span>
                  </React.Fragment>
                ))}

                {/* Histórico de fechamentos/reaberturas — só ícone + quantidade; descrição no balão */}
                <span className="relative group ml-1">
                  <button
                    onClick={() => setModalHistorico(true)}
                    aria-label="Histórico de reaberturas"
                    className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md border transition-colors ${
                      soReaberturas.length ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100' : 'border-slate-200 text-slate-400 hover:bg-slate-50'
                    }`}
                  >
                    <History className="h-3.5 w-3.5" />
                    <span className="text-[10px] font-bold">{soReaberturas.length}</span>
                  </button>
                  <span className="pointer-events-none absolute left-0 top-full mt-1.5 z-20 whitespace-nowrap rounded-md bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg opacity-0 group-hover:opacity-100 transition-opacity">
                    Histórico de fechamentos e reaberturas ({soReaberturas.length} reabertura{soReaberturas.length === 1 ? '' : 's'})
                  </span>
                </span>
              </span>
            )
          })()}
          </div>

          {/* Lado direito: prazo de resposta e, abaixo dele, os botões de etapa */}
          <div className="flex flex-col items-end gap-2 ml-auto shrink-0">
          {/* Modo Conferência: etiqueta verde sinalizando a etapa atual, acima do botão Conferido */}
          {emConferencia && (
            <span className="flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-100 border border-emerald-300 text-emerald-800 text-sm font-semibold">
              <ClipboardCheck className="h-4 w-4" />
              Modo Conferência
            </span>
          )}
          {/* Encerrada: Respondido Total (verde) / Parcial (amarelo) / Sem Resposta (vermelho) também à direita */}
          {/* Mesmo modelo do quadro "Prazo para responder": rótulo pequeno + status + quando encerrou */}
          {auditoriaEncerrada && (() => {
            const et = ETAPAS_AUDITORIA.find(e => e.id === statusAud)
            const visual = {
              respondido_total:   { texto: 'Respondido Total',   cor: 'border-green-300 bg-green-50 text-green-800' },
              respondido_parcial: { texto: 'Respondido Parcial', cor: 'border-amber-300 bg-amber-50 text-amber-800' },
              sem_resposta:       { texto: 'Sem Resposta',       cor: 'border-red-300 bg-red-50 text-red-700' },
            }[statusAud]
            if (!et || !visual) return null
            const quando = auditoriaAtual.respondido_em || auditoriaAtual.status_atualizado_em
            return (
              <div className={`flex items-center gap-3 rounded-lg border-2 px-4 py-2 ${visual.cor}`}>
                <et.icon className="h-6 w-6 shrink-0" />
                <div className="leading-tight">
                  <p className="text-[10px] font-bold uppercase opacity-80">Auditoria encerrada</p>
                  <p className="text-sm font-bold">{visual.texto}</p>
                  {quando && (
                    <p className="text-[11px] font-semibold opacity-80">
                      em {new Date(quando).toLocaleDateString('pt-BR')} às {new Date(quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  )}
                </div>
              </div>
            )
          })()}
          {/* Prazo de resposta — bem visível enquanto A Responder */}
          {prazoMs && (
            <div className={`flex items-center gap-3 rounded-lg border-2 px-4 py-2 ${
              prazoUrgente ? 'border-red-400 bg-red-50 text-red-700' : 'border-amber-300 bg-amber-50 text-amber-800'
            }`}>
              <Clock className={`h-6 w-6 shrink-0 ${prazoUrgente ? 'animate-pulse' : ''}`} />
              <div className="leading-tight">
                <p className="text-[10px] font-bold uppercase opacity-80">Prazo para responder</p>
                <p className="text-sm font-bold">
                  {new Date(prazoMs).toLocaleDateString('pt-BR')} às {new Date(prazoMs).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>
          )}

          </div>
        </div>
      )}


      {/* CARDS DE RESUMO — filtram a tabela */}
      {auditoriaId && !loading && rows.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {CARDS_RESUMO.map(c => {
            const ativo = cardFiltro === c.id
            const r = resumoCards[c.id] || { qtd: 0, valor: 0 }
            // Mesmo modelo dos cards do Garantias DAF (Na Oficina): fundo claro, ícone no quadradinho, título e
            // descrição na cor do card, valor em destaque e "Qtde O.S." abaixo da linha
            const tons = {
              red:   { card: 'bg-red-50 border-red-200',     icone: 'bg-red-100 text-red-600',     titulo: 'text-red-600',    desc: 'text-red-400',    valor: 'text-red-600',    linha: 'border-red-200',    anel: 'ring-red-300' },
              amber: { card: 'bg-yellow-50 border-yellow-200', icone: 'bg-yellow-100 text-yellow-700', titulo: 'text-yellow-700', desc: 'text-yellow-600', valor: 'text-yellow-700', linha: 'border-yellow-200', anel: 'ring-yellow-300' },
              blue:  { card: 'bg-blue-50 border-blue-200',   icone: 'bg-blue-100 text-blue-600',   titulo: 'text-blue-600',   desc: 'text-blue-400',   valor: 'text-blue-700',   linha: 'border-blue-200',   anel: 'ring-blue-300' },
            }[c.cor]
            const Icone = c.icon
            return (
              <button
                key={c.id}
                onClick={() => setCardFiltro(ativo ? null : c.id)}
                title={ativo ? 'Clique para limpar o filtro' : 'Clique para filtrar a tabela'}
                className={`text-left rounded-lg border p-4 transition-all hover:shadow-md ${tons.card} ${ativo ? `ring-2 ring-offset-1 ${tons.anel}` : ''}`}
              >
                <div className="flex items-center gap-2">
                  <span className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${tons.icone}`}>
                    <Icone className="h-4 w-4" />
                  </span>
                  <p className={`text-[11px] font-bold uppercase leading-tight ${tons.titulo}`}>{c.label}</p>
                </div>
                <p className={`text-xl font-bold mt-3 pb-2 border-b ${tons.valor} ${tons.linha}`}>{fmt(r.valor)}</p>
                <p className={`text-[11px] font-bold mt-2 ${tons.valor}`}>Qtde O.S. {r.qtd}</p>
              </button>
            )
          })}
        </div>
      )}

      {/* BUSCA */}
      {auditoriaId && rows.length > 0 && (
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm px-4 py-3 space-y-3">
          {/* Linha 1: seletores (Status, Situação, Consultor, Tipo de OS, Dt. Previsão / Na Oficina) + Pendenciar/Conferido */}
          <div className="flex items-center justify-between gap-2 flex-wrap xl:flex-nowrap">

          {/* Relatório: filtro por Situação ao lado da busca (clicar de novo limpa) */}
          {!emConferencia && (() => {
            // Seletor de status da OS (1ª coluna): Responder (aberta) / Respondido / Sem resposta (encerrada)
            const opcoes = [
              { id: 'responder',    label: 'Responder',    cor: 'border-red-300 bg-red-50 text-red-700',       mostra: !auditoriaEncerrada },
              { id: 'respondido',   label: 'Respondido',   cor: 'border-green-300 bg-green-50 text-green-700', mostra: true },
              { id: 'sem_resposta', label: 'Sem resposta', cor: 'border-slate-900 bg-slate-900 text-white',    mostra: auditoriaEncerrada },
            ].filter(o => o.mostra)
            const ativa = opcoes.find(o => o.id === filtroSituacao)
            return (
              <div className="relative w-[160px] shrink-0">
                <select
                  value={filtroSituacao}
                  onChange={e => setFiltroSituacao(e.target.value)}
                  className={`w-full text-xs font-semibold py-1.5 pl-2 pr-8 border rounded-md outline-none appearance-none ${ativa ? ativa.cor : 'bg-white border-slate-200 text-slate-600'}`}
                  title="Filtrar pelo status da OS (Responder / Respondido / Sem resposta)"
                >
                  <option value="" className="bg-white text-slate-600">Status: todos</option>
                  {opcoes.map(o => (
                    <option key={o.id} value={o.id} className="bg-white text-slate-700">{o.label} ({contagemSituacao[o.id]})</option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 opacity-60 pointer-events-none" />
              </div>
            )
          })()}

          {/* Relatório: filtro pela Situação da resposta e pela Dt. Previsão (só as datas informadas) */}
          {!emConferencia && (
            <>
              <div className="relative w-[200px] shrink-0">
                <select
                  value={filtroSituacaoOs}
                  onChange={e => setFiltroSituacaoOs(e.target.value)}
                  className={`w-full text-xs py-1.5 pl-2 pr-8 border rounded-md outline-none bg-white appearance-none ${filtroSituacaoOs ? 'border-indigo-400 ring-2 ring-indigo-500/20' : 'border-slate-200'}`}
                  title="Filtrar pela Situação informada na resposta da OS"
                >
                  <option value="">Situação: todas</option>
                  {situacoesUsadas.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
              </div>
            </>
          )}

          {/* Consultor e Tipo de OS (os dois modos) — só valores presentes na auditoria, com contagem */}
          <div className="relative w-[180px] shrink-0">
            <User className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            <select
              value={filtroConsultor}
              onChange={e => setFiltroConsultor(e.target.value)}
              className={`w-full text-xs py-1.5 pl-7 pr-8 border rounded-md outline-none bg-white appearance-none ${filtroConsultor ? 'border-indigo-400 ring-2 ring-indigo-500/20' : 'border-slate-200'}`}
              title="Filtrar por consultor"
            >
              <option value="">Consultor: todos</option>
              {consultoresUsados.map(([nome, qtd]) => <option key={nome} value={nome}>{primeiroUltimoNome(nome)} ({qtd})</option>)}
            </select>
            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
          </div>
          {/* Tipo de OS — seleção múltipla (marcar um ou mais) */}
          <div className="relative w-[200px] shrink-0">
            <button
              type="button"
              onClick={() => setTipoOsAberto(v => !v)}
              title="Filtrar por tipo de OS (um ou mais)"
              className={`w-full text-left text-xs py-1.5 pl-2 pr-8 border rounded-md bg-white truncate ${filtroTipoOs.length ? 'border-indigo-400 ring-2 ring-indigo-500/20 text-slate-800 font-semibold' : 'border-slate-200 text-slate-600'}`}
            >
              {filtroTipoOs.length === 0 ? 'Tipo de OS: todos'
                : filtroTipoOs.length === 1 ? filtroTipoOs[0]
                : `Tipo de OS: ${filtroTipoOs.length} selecionados`}
            </button>
            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            {tipoOsAberto && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setTipoOsAberto(false)} />
                <div className="absolute left-0 top-full mt-1 z-40 w-[340px] max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-xl py-1">
                  <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-100">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Tipo de OS</span>
                    {filtroTipoOs.length > 0 && (
                      <button onClick={() => setFiltroTipoOs([])} className="text-[11px] font-semibold text-indigo-600 hover:underline">Limpar</button>
                    )}
                  </div>
                  {tiposOsUsados.map(([tipo, qtd]) => {
                    const marcado = filtroTipoOs.includes(tipo)
                    return (
                      <label key={tipo} className="flex items-center gap-2 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={marcado}
                          onChange={() => setFiltroTipoOs(prev => marcado ? prev.filter(t => t !== tipo) : [...prev, tipo])}
                          className="h-3.5 w-3.5 accent-indigo-600"
                        />
                        <span className="flex-1">{tipo}</span>
                        <span className="text-[10px] font-bold text-slate-400">{qtd}</span>
                      </label>
                    )
                  })}
                  {tiposOsUsados.length === 0 && <p className="px-3 py-2 text-xs text-slate-400">Nenhum tipo de OS.</p>}
                </div>
              </>
            )}
          </div>

          {/* Relatório: Dt. Previsão (só as datas informadas), na mesma linha, logo após o Tipo de OS */}
          {!emConferencia && (
            <div className="relative w-[170px] shrink-0">
              <Calendar className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
              <select
                value={filtroPrevisao}
                onChange={e => setFiltroPrevisao(e.target.value)}
                className={`w-full text-xs py-1.5 pl-7 pr-8 border rounded-md outline-none bg-white appearance-none ${filtroPrevisao ? 'border-indigo-400 ring-2 ring-indigo-500/20' : 'border-slate-200'}`}
                title="Filtrar pela Dt. Previsão informada"
              >
                <option value="">Dt. Previsão: todas</option>
                {previsoesUsadas.map(d => (
                  <option key={d} value={d}>
                    {fmtDate(d)} ({rowsDoModo.filter(r => r.data_previsao === d).length})
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            </div>
          )}

          {/* Relatório: O.S. na Auditoria (Nova / Reincidência), logo após a Dt. Previsão */}
          {!emConferencia && (
            <div className="relative w-[210px] shrink-0">
              <History className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
              <select
                value={filtroOsNaAuditoria}
                onChange={e => setFiltroOsNaAuditoria(e.target.value)}
                disabled={!historicoOs}
                className={`w-full text-xs py-1.5 pl-7 pr-8 border rounded-md outline-none bg-white appearance-none disabled:opacity-50 ${filtroOsNaAuditoria ? 'border-indigo-400 ring-2 ring-indigo-500/20' : 'border-slate-200'}`}
                title="Filtrar: OS nova ou que já apareceu em auditoria anterior"
              >
                <option value="">O.S. na Auditoria: todas</option>
                {['Nova', 'Reincidência'].map(v => (
                  <option key={v} value={v}>{v} ({rowsDoModo.filter(r => statusOs(r) === v).length})</option>
                ))}
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            </div>
          )}

          {/* Conferência: filtro por Na Oficina, ao lado da busca */}
          {emConferencia && (
            <div className="relative w-[230px]">
              <select
                value={filtroNaOficina}
                onChange={e => setFiltroNaOficina(e.target.value)}
                className="w-full text-xs py-1.5 pl-2 pr-8 border border-slate-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 outline-none bg-white appearance-none"
              >
                {/* Sem filtro = mostra todas; o texto funciona como instrução */}
                <option value="">Selecione o status Na Oficina</option>
                <option value="sim">Sim</option>
                <option value="nao">Não</option>
                <option value="vazio">Não conferidas</option>
              </select>
              <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            </div>
          )}

          {/* Pendenciar — só ícone, vermelho; descrição no balão ao passar o mouse (oculto sem permissão) */}
          {emConferencia && pode('pendenciar') && (
            <div className="relative group">
              <button
                onClick={() => setModalPendenciar(true)}
                disabled={selecionadas.size === 0 || !pode('pendenciar')}
                aria-label="Pendenciar"
                className="relative flex items-center justify-center h-8 w-8 rounded-md bg-red-600 hover:bg-red-700 text-white shadow-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <AlertTriangle className="h-4 w-4" />
                {selecionadas.size > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-white text-red-600 border border-red-300 text-[9px] font-bold flex items-center justify-center">
                    {selecionadas.size}
                  </span>
                )}
              </button>
              <span className="pointer-events-none absolute left-0 top-full mt-1.5 z-20 whitespace-nowrap rounded-md bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg opacity-0 group-hover:opacity-100 transition-opacity">
                {!pode('pendenciar') ? `Pendenciar — ${SEM_PERMISSAO}`
                  : selecionadas.size === 0
                  ? 'Pendenciar — selecione uma ou mais OS'
                  : `Pendenciar ${selecionadas.size} OS selecionada(s) (Na Oficina = Não)`}
              </span>
            </div>
          )}
          <div className="flex-1" />

          <div className="flex items-center gap-2 flex-wrap">
          {/* Modo Conferência: botão Conferido à direita, na linha da busca */}
          {statusAud === 'conferencia' && pode('concluir_conferencia') && (
            <div className="relative group">
              <button
                onClick={() => abrirModalPrazo('Conferido')}
                disabled={loading || rows.length === 0 || naoConferidas > 0}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-green-600 hover:bg-green-700 shadow-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Conferido
              </button>
              {naoConferidas > 0 && (
                <span className="pointer-events-none absolute right-0 top-full mt-1.5 z-20 whitespace-nowrap rounded-md bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg opacity-0 group-hover:opacity-100 transition-opacity">
                  Faltam {naoConferidas} OS sem Na Oficina (Sim/Não)
                </span>
              )}
            </div>
          )}

          </div>
          </div>

          {/* Linha 2: campo de busca + Ver todas (relatório), abaixo dos seletores */}
          <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[280px] max-w-2xl">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={buscaOs}
              onChange={e => setBuscaOs(e.target.value)}
              placeholder="Buscar por Nº OS, placa ou chassi..."
              className="w-full pl-8 pr-8 py-1.5 text-xs border border-slate-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 outline-none"
            />
            {buscaOs && (
              <button
                onClick={() => setBuscaOs('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                title="Limpar busca"
              >
                <XCircle className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {!emConferencia && (
            <button
              onClick={() => setRelatorioVerTodos(v => !v)}
              title={relatorioVerTodos ? 'Mostrar só as OS pendentes' : 'Mostrar pendentes e não pendentes'}
              className={`ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                relatorioVerTodos
                  ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              {relatorioVerTodos ? 'Ver só pendentes' : 'Ver todas'}
            </button>
          )}

          {/* A Responder: Concluir respostas, na mesma linha, depois do Ver todas */}
          {statusAud === 'a_responder' && pode('concluir_respostas') && (
                <div className="relative group">
                  <button
                    onClick={() => setModalStatus({ para: 'respondido_total', procedimento: 'Respondido Total', titulo: 'Concluir respostas', texto: 'Todas as OS pendentes estão respondidas. A auditoria passa para Modo Relatório — Respondido Total (concluída).' })}
                    disabled={pendentesSemResposta > 0}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Concluir respostas →
                  </button>
                  {pendentesSemResposta > 0 && (
                    <span className="pointer-events-none absolute right-0 top-full mt-1.5 z-20 whitespace-nowrap rounded-md bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg opacity-0 group-hover:opacity-100 transition-opacity">
                      Faltam {pendentesSemResposta} OS pendentes sem resposta
                    </span>
                  )}
                </div>
          )}
          </div>
        </div>
      )}

      {/* TABELA */}
      {auditoriaId && (
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto custom-scrollbar-light">
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-400">Carregando OS da auditoria...</div>
          ) : rows.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">Nenhuma OS nesta auditoria.</div>
          ) : rowsDoModo.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              {cardFiltro ? 'Nenhuma OS neste filtro.' : 'Nenhuma OS pendente nesta auditoria.'}
            </div>
          ) : rowsFiltradas.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              {buscaOs.trim() ? `Nenhuma OS encontrada para "${buscaOs.trim()}".` : 'Nenhuma OS neste filtro.'}
            </div>
          ) : emConferencia ? (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  {pode('pendenciar') && (
                  <th className="p-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={todasVisiveisSelecionadas}
                      ref={el => { if (el) el.indeterminate = !todasVisiveisSelecionadas && algumaVisivelSelecionada }}
                      onChange={alternarTodas}
                      title="Selecionar todas"
                      className="h-3.5 w-3.5 accent-indigo-600 cursor-pointer"
                    />
                  </th>
                  )}
                  {thOrd('data_criacao', 'Dt. OS')}
                  {thOrd('os_numero', 'Nº OS')}
                  {thOrd('veiculo_placa', 'Placa')}
                  {thOrd('veiculo_chassi', 'Chassi')}
                  {thOrd('na_oficina', 'Na Oficina', 'text-center w-28', 'center')}
                  {thOrd('proprietario_veiculo', 'Proprietário', 'min-w-[280px]')}
                  {thOrd('veiculo_modelo', 'Modelo', 'min-w-[160px]')}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                {rowsOrdenadas.map(row => (
                  <tr key={row.id} className={`transition-colors ${selecionadas.has(row.id) ? 'bg-indigo-50/60' : 'hover:bg-slate-50/70'}`}>
                    {pode('pendenciar') && (
                    <td className="p-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={selecionadas.has(row.id)}
                        onChange={() => alternarSelecao(row.id)}
                        className="h-3.5 w-3.5 accent-indigo-600 cursor-pointer"
                      />
                    </td>
                    )}
                    <td className="p-3 whitespace-nowrap text-slate-500">{fmtDate(row.data_criacao)}</td>
                    <td className="p-3 font-mono font-bold text-slate-900 whitespace-nowrap">{row.os_numero || '—'}</td>
                    <td className="p-3 font-mono text-slate-700 whitespace-nowrap font-semibold">{row.veiculo_placa || '—'}</td>
                    <td className="p-3 font-mono text-slate-500 whitespace-nowrap">{row.veiculo_chassi || '—'}</td>
                    <td className="p-3 text-center">{renderNaOficina(row)}</td>
                    <td className="p-3 text-slate-700">{row.proprietario_veiculo || '—'}</td>
                    <td className="p-3 text-slate-600">{row.veiculo_modelo || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] font-bold uppercase tracking-wider">
                  {thOrd('auto', 'Situação', 'text-center w-28', 'center')}
                  {thOrd('data_criacao', 'Dt. Criação')}
                  {thOrd('dias', 'Dias Oficina', 'text-center', 'center')}
                  {thOrd('os_numero', 'Nº OS')}
                  {thOrd('consultor_nome', 'Consultor')}
                  {thOrd('proprietario_veiculo', 'Proprietário', 'min-w-[320px]')}
                  {thOrd('veiculo_placa', 'Placa')}
                  {thOrd('veiculo_chassi', 'Chassi')}
                  {thOrd('veiculo_modelo', 'Modelo', 'min-w-[160px]')}
                  {thOrd('tipo_os', 'Tipo OS', 'min-w-[180px]')}
                  {thOrd('total', 'Total', 'text-right', 'end')}
                  {thOrd('na_oficina', 'Na Oficina', 'text-center w-28', 'center')}
                  {thOrd('situacao_nome', 'Situação', 'min-w-[320px]')}
                  {thOrd('observacao', 'Descrição da Situação', 'min-w-[260px]')}
                  {thOrd('data_previsao', 'Dt. Previsão')}
                  {thOrd('status_os', 'O.S. na Auditoria')}
                  {!bloqueioEdicaoOs && <th className="p-3 whitespace-nowrap text-center">Resposta</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                {rowsOrdenadas.map(row => {
                  return (
                    <tr
                      key={row.id}
                      className={`transition-colors ${linhaAlterada(row) ? 'bg-indigo-50/50' : 'hover:bg-slate-50/70'}`}
                    >
                      {/* Auto — P (vermelho) quando dias >= 30 ou Na Oficina = Não */}
                      <td className="p-3 text-center">
                        {(() => {
                          // P = pendente sem resposta (vermelho forte) · R = pendente já respondida (vermelho claro)
                          // Pendente sem resposta → "Responder" (vermelho claro) · pendente respondida → "Respondido" (verde claro)
                          // Auditoria encerrada (prazo vencido) e OS pendente sem resposta → "Sem resposta" (preto)
                          if (isPendente(row)) return isRespondida(row)
                            ? <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap bg-green-100 text-green-700 border border-green-200" title="Pendência respondida">Respondido</span>
                            : auditoriaEncerrada
                              ? <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap bg-slate-900 text-white" title="Prazo encerrado sem resposta">Sem resposta</span>
                              : <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap bg-red-100 text-red-700 border border-red-200" title="Pendente — sem resposta">Responder</span>
                          return<span className="inline-flex px-1.5 py-0.5 rounded bg-green-100 text-green-700" title="OK — não pendente"><ThumbsUp className="h-3 w-3" /></span>
                        })()}
                      </td>
                      <td className="p-3 whitespace-nowrap text-slate-500">{fmtDate(row.data_criacao)}</td>
                      <td className="p-3 text-center whitespace-nowrap">
                        {(() => {
                          const d = diasOficina(row.data_criacao, row.data_auditoria)
                          if (d === null) return <span className="text-slate-300">—</span>
                          const cls = d >= 30 ? 'bg-red-100 text-red-700' : d >= 20 ? 'bg-yellow-100 text-yellow-700' : 'bg-green-100 text-green-700'
                          return <span className={`inline-flex px-2 py-0.5 rounded font-bold text-[11px] ${cls}`}>{d}d</span>
                        })()}
                      </td>
                      <td className="p-3 font-mono font-bold text-slate-900 whitespace-nowrap">{row.os_numero || '—'}</td>
                      <td className="p-3 whitespace-nowrap text-slate-600">{primeiroUltimoNome(row.consultor_nome)}</td>
                      <td className="p-3 text-slate-700">{row.proprietario_veiculo || '—'}</td>
                      <td className="p-3 font-mono text-slate-700 whitespace-nowrap font-semibold">{row.veiculo_placa || '—'}</td>
                      <td className="p-3 font-mono text-slate-500 whitespace-nowrap">{row.veiculo_chassi || '—'}</td>
                      <td className="p-3 text-slate-600">{row.veiculo_modelo || '—'}</td>
                      <td className="p-3 whitespace-nowrap text-slate-600">{row.tipo_os_descricao || row.tipo_os_sigla || '—'}</td>
                      <td className="p-3 text-right whitespace-nowrap font-semibold text-slate-900">{row.total > 0 ? fmt(row.total) : '—'}</td>

                      {/* Na Oficina */}
                      <td className="p-3 text-center" onClick={e => e.stopPropagation()}>
                        {renderNaOficina(row)}
                      </td>

                      {/* Resposta da OS — editável direto na tabela (Situação / Observação / Dt. Previsão + botão Responder) */}
                      {bloqueioEdicaoOs ? (
                        <>
                          <td className="p-3">
                            {row.situacao_nome ? (
                              <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                                situacoes.find(s => s.id === row.situacao_id)?.cor || 'bg-slate-100 text-slate-700'
                              }`}>
                                {row.situacao_nome}
                              </span>
                            ) : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="p-3 text-slate-600 max-w-[320px]">
                            {row.observacao
                              ? <span className="line-clamp-2" title={row.observacao}>{row.observacao}</span>
                              : <span className="text-slate-300">—</span>}
                          </td>
                          <td className="p-3 whitespace-nowrap text-slate-600">
                            {row.data_previsao ? fmtDate(row.data_previsao) : <span className="text-slate-300">—</span>}
                          </td>
                          {renderStatusOs(row)}
                        </>
                      ) : (
                        <>
                          <td className="p-2">
                            <select
                              value={valorResposta(row, 'situacao_id')}
                              onChange={e => setCampoResposta(row, 'situacao_id', e.target.value)}
                              className="w-full min-w-[300px] text-xs p-1.5 border border-slate-200 rounded-md bg-white focus:ring-2 focus:ring-indigo-500/20 outline-none"
                            >
                              <option value="">— Selecionar —</option>
                              {situacoes.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}
                              {/* mantém a situação gravada mesmo se tiver sido inativada no cadastro */}
                              {row.situacao_id && !situacoes.some(s => s.id === row.situacao_id) && (
                                <option value={row.situacao_id}>{row.situacao_nome}</option>
                              )}
                            </select>
                          </td>
                          <td className="p-2">
                            <textarea
                              value={valorResposta(row, 'observacao')}
                              onChange={e => setCampoResposta(row, 'observacao', e.target.value)}
                              placeholder="Descrição da situação..."
                              rows={2}
                              className="w-full min-w-[240px] text-xs p-1.5 border border-slate-200 rounded-md resize-y focus:ring-2 focus:ring-indigo-500/20 outline-none"
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="date"
                              value={valorResposta(row, 'data_previsao')}
                              onChange={e => setCampoResposta(row, 'data_previsao', e.target.value)}
                              className="text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-indigo-500/20 outline-none"
                            />
                          </td>
                          {renderStatusOs(row)}
                          <td className="p-2 text-center whitespace-nowrap">
                            {(() => {
                              // Só o ícone de gravar: roxo = há algo para responder/salvar; verde = já respondida (nada a salvar)
                              const alterada = linhaAlterada(row)
                              const algumCampo = ['situacao_id', 'observacao', 'data_previsao'].some(c => String(valorResposta(row, c)).trim())
                              const respondidaSemMudanca = !alterada && isRespondida(row)
                              const salvando = salvandoLinhaId === row.id
                              return (
                                <button
                                  onClick={() => handleResponderLinha(row)}
                                  disabled={respondidaSemMudanca || !algumCampo || salvando}
                                  title={salvando ? 'Salvando...' : respondidaSemMudanca ? 'Respondido' : 'Responder (gravar)'}
                                  aria-label="Responder"
                                  className={`inline-flex items-center justify-center h-8 w-8 rounded-md shadow-sm transition-colors disabled:cursor-not-allowed ${
                                    respondidaSemMudanca
                                      ? 'bg-green-100 text-green-700'
                                      : 'text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40'
                                  }`}
                                >
                                  <Save className={`h-4 w-4 ${salvando ? 'animate-pulse' : ''}`} />
                                </button>
                              )
                            })()}
                          </td>
                        </>
                      )}

                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {auditoriaId && !loading && (
        <p className="text-[10px] text-slate-400">
          {cardFiltro
            ? `${rowsFiltradas.length} de ${rows.length} OS — filtro: ${CARDS_RESUMO.find(c => c.id === cardFiltro).label}`
            : soPendentes
            ? `${rowsFiltradas.length} OS pendentes de ${rows.length}${statusAud === 'a_responder' ? ` · ${pendentesSemResposta} sem resposta` : ''}`
            : `${rowsFiltradas.length} de ${rows.length} OS`} — auditoria de {auditoriaAtual ? fmtDate(auditoriaAtual.data_auditoria) : ''}
          {auditoriaAtual?.empresa_nome ? ` · ${auditoriaAtual.empresa_nome}` : ''}
        </p>
      )}

      {!auditoriaId && !filtroEmpresaId && (
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-16 flex flex-col items-center gap-3">
          <div className="p-3 bg-slate-100 rounded-full">
            <Building2 className="h-6 w-6 text-slate-400" />
          </div>
          <p className="text-sm font-semibold text-slate-500">Selecione uma empresa para começar</p>
          <p className="text-xs text-slate-400">Depois escolha uma auditoria existente ou importe novas OS.</p>
        </div>
      )}

      {modais}
    </div>
  )
}
