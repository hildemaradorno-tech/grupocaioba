import React, { useEffect, useState, useMemo } from 'react'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import {
  ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Save, ArrowLeft,
  Building2, Wrench, BarChart2, XCircle, History, Lock,
  Search, CheckCircle, AlertCircle, AlertTriangle, Loader2, Eye, FileText,
} from 'lucide-react'

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
import { apiService } from '../../services/api'
import { pendenciasGarantia } from './pendenciasTitulo'
import { checklistCompleto, itensChecklist, ehPlanoManutencao, MODALIDADES_PLANO, useRegrasFabrica, guardaPecas } from './regrasFabrica'
import { useAuth } from '../../context/AuthContext'
import RegistroHistoricoPanel from './RegistroHistoricoPanel'
import EmitirNotaDebitoModal from './EmitirNotaDebitoModal'
import { useEmpresasGarantias } from '../../hooks/useEmpresasGarantias'

const STATUS_OPTIONS = [
  { value: 'A',  label: 'A — Em Análise no Setor de Garantia' },
  { value: 'B',  label: 'B — Em processo de consideração' },
  { value: 'C',  label: 'C — Processo Fora de Garantia (aceita)' },
  { value: 'E',  label: 'E — Nota Fiscal Emitida' },
  { value: 'G',  label: 'G — Reivindicação apresentada' },
  { value: 'M',  label: 'M — Reivindicação para aprovação por matriz' },
  { value: 'N',  label: 'N — Para análise da Subsidiária da DAF' },
  { value: 'P',  label: 'P — Enviada para ASI' },
  { value: 'Q',  label: 'Q — Processo Avaliado, aguardando material (peças)' },
  { value: 'R',  label: 'R — Para avaliação da subsidiária da DAF' },
  { value: 'S',  label: 'S — Processo selecionado' },
  { value: 'T',  label: 'T — Para análise do escritório da DAF' },
  { value: 'U',  label: 'U — Processo em fase de crédito para a concessionária' },
  { value: 'V',  label: 'V — Valor de reembolso calculado' },
  { value: 'W',  label: 'W — Processo aguardando material ou informação' },
  { value: 'X',  label: 'X — Pronta para análise do escritório da DAF' },
  { value: 'Y',  label: 'Y — Processo em fase de crédito para a concessionária' },
  { value: 'F',  label: 'F — Enviado para Fábrica' },
  { value: 'FA', label: 'F — Liberado para o Financeiro - APROVADO' },
  { value: 'FR', label: 'F — Liberado para o Financeiro - RECUSADO' },
  { value: 'Z',  label: 'Z — Processo recusado (automático)' },
]

// Traduz código de status para label legível no histórico
const STATUS_LABEL = Object.fromEntries(STATUS_OPTIONS.map(o => [o.value, o.label]))

const ACOES_TOMADAS = [
  'Débito Interno - Serviços',
  'Débito Interno - Comercial',
  'Recurso junto à DAF',
]

const MOTIVOS_RECUSA_FR = [
  'Falha no Diagnóstico',
  'Falha Preenchimento Diagnóstico',
  'Falta de Evidências',
  'Falta envio da nota fiscal a DAF',
  'Falta Envio Doc/Doc Incompletos',
  'Fora do Cronograma',
  'Inconsistencia na documentação',
  'OS Rasurada',
  'Peça não enviada para análise',
  'Perdeu Prazo Digitação',
  'Reparo Realizado sem Autorização',
  'Serviço realizado em Duplicidade',
  'TMO Incorreto',
  'Veiculo',
  'Veiculo com Contrato vencido',
  'Veiculo Sem Contrato',
]

const FORM_VAZIO = {
  empresa_id: '', empresa_nome: '',
  cliente: '',
  consultor_id: '', consultor_nome: '',
  tipo_garantia_id: '', tipo_garantia_descricao: '',
  numero_os: '', chassi: '', numero_sg: '', data_sg: '', numero_sg_reapresentacao: '', data_abertura_os: '',
  fechado: false, data_fechamento_os: '',
  valor_pecas: '', valor_servicos: '',
  data_lancamento: '', status_codigo: 'A',
  sg_reapresentada: '', data_reapresentacao: '', resposta_shc: '', data_final_avaliacao: '',
  numero_nf: '',
  data_emissao_nf: '', data_envio_fabrica: '',
  numero_titulo: '', titulo_observacao: '',
  titulo_nro_lancamento: '', titulo_data_vencimento: '',
  nf_valor_produto: '', nf_valor_servico: '', nf_margem_contabil: '',
  previsao_pagamento: '', aceite_fabrica: '', data_ultima_verificacao: '',
  data_recusa: '', motivo_recusa_id: '', motivo_recusa_descricao: '', acao_tomada: '', plano_acao: '',
  nf_peca_numero: '', nf_peca_data: '', observacoes: '',
}

const ETAPAS = [
  { id: 1, label: 'Abertura',    icon: Building2 },
  { id: 2, label: 'Análise',     icon: Wrench },
  { id: 3, label: 'Faturamento', icon: BarChart2 },
  { id: 5, label: 'Recusado',    icon: XCircle },
]

// Formata qualquer valor de data (ISO, timestamp, YYYY-MM-DD) para DD/MM/YYYY
const fmtDate = (val) => {
  if (!val) return ''
  const s = String(val).slice(0, 10)         // pega só YYYY-MM-DD
  try { return new Date(s + 'T12:00:00').toLocaleDateString('pt-BR') } catch { return s }
}

const LabelField = ({ children, required, locked }) => (
  <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1">
    {children}{required && <span className="text-red-400 ml-0.5">*</span>}
    {locked && <Lock className="h-2.5 w-2.5 text-slate-300 ml-0.5" />}
  </label>
)

const ReadOnlyField = ({ value, placeholder = '—' }) => (
  <div className="w-full text-xs p-2 border border-slate-100 rounded-md bg-slate-50 font-medium text-slate-600 min-h-[30px] select-none">
    {value || <span className="text-slate-300">{placeholder}</span>}
  </div>
)

// Regras da Fábrica (11/12/2026): conferência dos itens do processo (Guia DAF 10.1) — vai antes do Nº SG.
// Obrigatória ao informar um Nº SG novo; SG já gravado não é bloqueado. Mostra também até quando guardar as peças.
// Plano de Manutenção (G03/G16, 18/12/2026): primeiro escolhe a modalidade (Preventiva/Corretiva) e aparecem os itens dela.
const ChecklistShc = ({ valor, onChange, disabled, guarda, sigla }) => {
  const completo = checklistCompleto(valor, sigla)
  const plano = ehPlanoManutencao(sigla)
  const itens = itensChecklist(valor, sigla)
  return (
    <div className={`rounded-lg border p-3 ${completo ? 'bg-green-50 border-green-200' : 'bg-amber-50 border-amber-200'}`}>
      <p className={`text-[10px] font-bold uppercase tracking-wider mb-2 ${completo ? 'text-green-700' : 'text-amber-700'}`}>
        Confira os itens do processo {completo ? '— conferido' : ''}
      </p>
      {plano && (
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="text-[11px] font-semibold text-slate-600">Modalidade (Plano de Manutenção):</span>
          {MODALIDADES_PLANO.map(m => (
            <label key={m.valor} className={`flex items-center gap-1.5 px-2 py-1 rounded-md border text-[11px] select-none ${valor?.modalidade === m.valor ? 'bg-white border-blue-400 text-blue-700 font-bold' : 'border-slate-200 text-slate-600'} ${disabled ? '' : 'cursor-pointer'}`}>
              <input type="radio" name="modalidade_plano" checked={valor?.modalidade === m.valor} disabled={disabled}
                onChange={() => onChange({ ...(valor || {}), modalidade: m.valor })} className="accent-blue-600 w-3 h-3" />
              {m.label} <span className="font-normal text-slate-400">— {m.detalhe}</span>
            </label>
          ))}
        </div>
      )}
      {plano && itens.length === 0 && (
        <p className="text-[11px] text-amber-700">Escolha a modalidade para ver os itens a conferir.</p>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-1.5">
        {itens.map(i => (
          <label key={i.chave} className={`flex items-start gap-2 text-[11px] select-none ${disabled ? '' : 'cursor-pointer'}`}>
            <input type="checkbox" checked={!!valor?.[i.chave]} disabled={disabled}
              onChange={e => onChange({ ...(valor || {}), [i.chave]: e.target.checked })}
              className="mt-0.5 accent-green-600 w-3.5 h-3.5 shrink-0" />
            <span><span className="font-semibold text-slate-700">{i.texto}</span> <span className="text-slate-400">— {i.detalhe}</span></span>
          </label>
        ))}
      </div>
      {guarda && (
        <p className="mt-2 pt-2 border-t border-dashed border-slate-200 text-[10px] text-slate-500">
          Peças da garantia: guardar identificadas até <strong className="text-slate-700">{new Date(guarda.descartarApartir + 'T12:00:00').toLocaleDateString('pt-BR')}</strong>
          {guarda.emGuarda ? ' — não descartar antes.' : ' — prazo cumprido, pode descartar.'}
        </p>
      )}
    </div>
  )
}

const InputField = (props) => (
  <input
    {...props}
    className="w-full text-xs p-2 border border-slate-200 rounded-md font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
  />
)

const SelectField = ({ children, ...props }) => (
  <select
    {...props}
    className="w-full text-xs p-2 border border-slate-200 rounded-md bg-white font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 outline-none"
  >
    {children}
  </select>
)

function LogHistorico({ log, logAberto, setLogAberto }) {
  const grupos = useMemo(() => {
    const map = new Map()
    for (const entry of log) {
      const key = entry.alterado_em
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(entry)
    }
    return Array.from(map.entries())
  }, [log])

  const fmtValor = (entry, campo) =>
    campo === 'status_codigo' ? (STATUS_LABEL[entry] ?? entry) : entry

  return (
    <div className="bg-white rounded-lg border border-slate-200 shadow-sm">
      <button
        type="button"
        onClick={() => setLogAberto(v => !v)}
        className="w-full flex items-center justify-between gap-2 p-4 hover:bg-slate-50 transition-colors rounded-lg"
      >
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-slate-400" />
          <h3 className="text-sm font-bold text-slate-700">Histórico de Alterações</h3>
          <span className="text-[11px] text-slate-400 font-normal">{log.length} {log.length === 1 ? 'registro' : 'registros'}</span>
        </div>
        {logAberto ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
      </button>

      {logAberto && (
        <>
          <div className="grid grid-cols-[180px_160px_1fr_240px] border-t border-b border-slate-100 px-4 py-2 bg-slate-50">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Data / Hora</span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Campo</span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Alteração</span>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Usuário</span>
          </div>
          <div className="divide-y divide-slate-100">
            {grupos.map(([ts, entries]) => (
              <div key={ts} className="flex hover:bg-slate-50/60 transition-colors">
                {/* Data/hora — aparece uma vez para o grupo */}
                <div className="w-[180px] shrink-0 px-4 py-3 text-xs text-slate-500 font-mono">
                  {new Date(ts).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                </div>
                {/* Campos do grupo */}
                <div className="flex-1 divide-y divide-slate-50">
                  {entries.map((entry, i) => (
                    <div key={entry.id} className="flex items-center text-xs py-3 pr-4">
                      <div className="w-[160px] shrink-0 font-semibold text-slate-800 pr-4">{entry.campo}</div>
                      <div className="flex-1 text-slate-600 pr-4 flex items-center flex-wrap gap-1">
                        {entry.valor_antes && (
                          <>
                            <span className="bg-red-50 text-red-600 px-1.5 py-0.5 rounded font-mono break-all">
                              {fmtValor(entry.valor_antes, entry.campo)}
                            </span>
                            <span className="text-slate-300">→</span>
                          </>
                        )}
                        {entry.valor_depois && (
                          <span className="bg-green-50 text-green-700 px-1.5 py-0.5 rounded font-mono break-all">
                            {fmtValor(entry.valor_depois, entry.campo)}
                          </span>
                        )}
                      </div>
                      {/* Usuário só na primeira linha do grupo */}
                      <div className="w-[240px] shrink-0 text-slate-400 truncate text-[11px]" title={entry.alterado_por}>
                        {i === 0 ? entry.alterado_por : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export default function GarantiasDafForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const { user, hasActionOrDefault } = useAuth()
  const modoEdicao = Boolean(id)
  const modoVisualizar = location.state?.modo === 'visualizar'
  const voltarPara = location.state?.from || '/garantias-daf'
  const { permiteId: permiteEmpresaId } = useEmpresasGarantias()
  // Nota de Débito só é emitida a partir da aba Títulos a Receber
  const vindoDeTitulos = location.state?.from === '/garantias-daf-titulos'
  // Aberta por "Editar Faturamento" (A Receber), vale a permissão daquela aba; senão, Editar OS.
  const canEditarOS = hasActionOrDefault('garantias-daf', 'editar')
    || (vindoDeTitulos && hasActionOrDefault('garantias-daf-titulos', 'editar_garantia'))
  const canEmitirNota = vindoDeTitulos && hasActionOrDefault('garantias-daf-titulos', 'emitir_nota_debito')

  const [etapa, setEtapa] = useState(() => {
    if (id) return 1
    try {
      const s = localStorage.getItem('daf_novo_etapa')
      if (s) return Math.max(1, parseInt(s, 10))
    } catch {}
    return 1
  })
  const [form, setForm] = useState(() => {
    if (id) return FORM_VAZIO
    try {
      const s = localStorage.getItem('daf_novo_form')
      if (s) return { ...FORM_VAZIO, ...JSON.parse(s) }
    } catch {}
    return FORM_VAZIO
  })
  const [statusAnterior, setStatusAnterior] = useState(null)
  const [sgOriginal, setSgOriginal] = useState('') // Nº SG já gravado (checklist do SHC só é exigido para SG novo)
  const regrasFab = useRegrasFabrica()
  const [envioOriginal, setEnvioOriginal] = useState('') // Data de Envio já gravada (não bloqueia salvar registros antigos)
  const [wCamposOriginais, setWCamposOriginais] = useState({ nf_peca_numero: '', nf_peca_data: '', observacoes: '' })
  const [empresas, setEmpresas] = useState([])
  const [tiposOS, setTiposOS] = useState([])
  const [funcionarios, setFuncionarios] = useState([])
  const [log, setLog] = useState([])
  const [loading, setLoading] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [notaDebitoAberta, setNotaDebitoAberta] = useState(false)
  const [error, setError] = useState(null)
  const [buscandoFaturamento, setBuscandoFaturamento] = useState(false)
  const [resultadoFaturamento, setResultadoFaturamento] = useState(null) // null | 'found' | {type:'not_found', siglas:[]} | 'error'
  const [nfList, setNfList] = useState([]) // [{numero, data_faturamento}]
  const [zerandoSG, setZerandoSG] = useState(false)
  const [logAberto, setLogAberto] = useState(false)
  const [tituloEncontrado, setTituloEncontrado] = useState(null) // título a receber (RFN003) localizado por OS + Nota Fiscal
  const [titulosObs, setTitulosObs] = useState([]) // histórico de observações (gar_titulos_observacoes)
  const loadTitulosObs = () => apiService.getTitulosObservacoes().then(setTitulosObs).catch(() => {})
  const [respostasConcessionaria, setRespostasConcessionaria] = useState([]) // histórico de resposta concessionária (gar_garantias_respostas)
  const loadRespostasConcessionaria = () => {
    if (!id) return
    apiService.getRespostasConcessionaria(id).then(setRespostasConcessionaria).catch(() => {})
  }

  useEffect(() => {
    const init = async () => {
      setLoading(true)
      try {
        const [emps, tipos, funcs] = await Promise.all([
          apiService.getEmpresas(),
          apiService.getTiposOS(),
          apiService.getFuncionarios(),
        ])
        setEmpresas(emps)
        setTiposOS(tipos.filter(t => t.ativo))
        setFuncionarios(funcs.filter(f => f.ativo !== false && f.cargo_nome === 'Consultor de Serviços'))
        loadTitulosObs()
        if (modoEdicao) loadRespostasConcessionaria()

        if (modoEdicao) {
          const [garantia, logData] = await Promise.all([
            apiService.getGarantiaById(id),
            apiService.getGarantiaLog(id),
          ])

          setStatusAnterior(garantia.status_codigo)
          setEnvioOriginal(garantia.data_envio_fabrica || '')
          setSgOriginal(garantia.numero_sg || '')
          setWCamposOriginais({
            nf_peca_numero: garantia.nf_peca_numero || '',
            nf_peca_data:   garantia.nf_peca_data   || '',
            observacoes:    garantia.observacoes     || '',
          })
          setLog(logData)

          // Sempre carrega do banco — o PermissionRoute já impede desmontagem por troca de aba
          const statusInicial =
            garantia.numero_sg?.trim() && garantia.status_codigo === 'A'
              ? 'G'
              : garantia.status_codigo

          setForm({
            ...FORM_VAZIO,
            ...garantia,
            valor_pecas:    garantia.valor_pecas    ?? '',
            valor_servicos: garantia.valor_servicos ?? '',
            status_codigo:  statusInicial,
          })
          if (garantia.nf_lista_json) {
            try { setNfList(JSON.parse(garantia.nf_lista_json)) } catch {}
          } else if (garantia.numero_nf) {
            const nums = garantia.numero_nf.split('/').map(n => n.trim()).filter(Boolean)
            setNfList(nums.map(numero => ({ numero, data_faturamento: garantia.data_emissao_nf || null })))
          }
          // Aberta por Títulos a Receber → Informar Envio: entra na aba da primeira pendência (ex.: Análise sem Nº SG),
          // junto com o quadro "Pendências deste título"; sem pendência, segue a regra pelo status
          const primeiraPendencia = vindoDeTitulos && !modoVisualizar
            ? pendenciasGarantia(garantia, !!garantia.data_envio_fabrica).find(p => p.etapa) : null
          if (primeiraPendencia) setEtapa(primeiraPendencia.etapa)
          else if (['FA', 'E', 'F'].includes(statusInicial)) setEtapa(3)
          else if (statusInicial === 'FR') setEtapa(5)
          else if (garantia.numero_sg?.trim()) setEtapa(2)
        }
      } catch (err) { setError(err.message || String(err)) }
      finally { setLoading(false) }
    }
    init()
  }, [id])

  useEffect(() => {
    if (modoEdicao || loading) return
    try { localStorage.setItem('daf_novo_form', JSON.stringify(form)) } catch {}
  }, [form, modoEdicao, loading])


  useEffect(() => {
    if (modoEdicao || loading) return
    try { localStorage.setItem('daf_novo_etapa', String(etapa)) } catch {}
  }, [etapa, modoEdicao, loading])

  // Localiza automaticamente o título a receber (RFN003) desta OS/NF, para exibir
  // Nº Título, Nº Lançamento e Data de Vencimento na aba Faturamento.
  useEffect(() => {
    const osKey = form.numero_os?.trim()
    if (!osKey) { setTituloEncontrado(null); return }
    const nfNums = nfList.length > 0
      ? nfList.map(n => String(n.numero || '').trim()).filter(Boolean)
      : (form.numero_nf ? form.numero_nf.split('/').map(s => s.trim()).filter(Boolean) : [])

    let cancelado = false
    fetch(`${BACKEND_URL}/api/garantias/financeiro/titulos`)
      .then(r => r.ok ? r.json() : { rows: [] })
      .then(data => {
        if (cancelado) return
        const rows = data.rows ?? []
        const match = rows.find(t =>
          String(t.os_numero ?? '').trim() === osKey &&
          (nfNums.length === 0 || nfNums.includes(String(t.nota_fiscal ?? '').trim()))
        )
        setTituloEncontrado(match || null)

        // Persiste Nº Título / Nº Lançamento / Data de Vencimento na própria OS — sem isso,
        // esses dados só existem "ao vivo" e somem da tela assim que o título sai do RFN003
        // (ex: já foi liquidado/pago).
        if (match && modoEdicao && !modoVisualizar && id) {
          const novoTitulo = {
            numero_titulo: match.nro_titulo || '',
            titulo_nro_lancamento: match.nro_lancamento || '',
            titulo_data_vencimento: match.data_vencimento || '',
          }
          const mudou = novoTitulo.numero_titulo !== (form.numero_titulo || '')
            || novoTitulo.titulo_nro_lancamento !== (form.titulo_nro_lancamento || '')
            || novoTitulo.titulo_data_vencimento !== (form.titulo_data_vencimento || '')
          if (mudou) {
            apiService.updateGarantia(id, {
              numero_titulo: novoTitulo.numero_titulo || null,
              titulo_nro_lancamento: novoTitulo.titulo_nro_lancamento || null,
              titulo_data_vencimento: novoTitulo.titulo_data_vencimento || null,
            }, user?.email, form.status_codigo)
              .then(() => setForm(prev => ({ ...prev, ...novoTitulo })))
              .catch(() => {})
          }
        }
      })
      .catch(() => { if (!cancelado) setTituloEncontrado(null) })
    return () => { cancelado = true }
  }, [form.numero_os, form.numero_nf, nfList])

  const handleChange = (e) => {
    if (modoVisualizar) return
    const { name, value, type, checked } = e.target
    if (type === 'checkbox') {
      setForm(prev => ({ ...prev, [name]: checked }))
      return
    }
    if (name === 'empresa_id') {
      const emp = empresas.find(e => e.id === value)
      setForm(prev => ({ ...prev, empresa_id: value, empresa_nome: emp?.empresa_fantasia || emp?.nome_empresa || '' }))
    } else {
      setForm(prev => ({ ...prev, [name]: value }))
    }
  }

  const handleBuscarFaturamento = async () => {
    if (modoVisualizar) return
    if (!form.numero_os?.trim()) {
      alert('Número da OS não informado.')
      return
    }
    // Prioriza a sigla embutida na própria descrição ("G03 - PLANO..." → "G03"): garante
    // que a busca use o tipo real desta OS, mesmo que tipo_os_sigla esteja desatualizado
    // (ex: OS com múltiplas linhas/tipos no ROF001 pode ter sido sincronizada com sigla errada).
    const candidatoDesc = (form.tipo_garantia_descricao?.trim() || '').split(' ')[0].toUpperCase()
    const siglaDaDescricao = /^[A-Z]\d{2,3}$/.test(candidatoDesc) ? candidatoDesc : ''
    const sigla = (siglaDaDescricao || form.tipo_os_sigla?.trim() || '').toUpperCase()
    if (!sigla) {
      alert('Tipo de OS não informado. Preencha o tipo antes de buscar.')
      return
    }
    setBuscandoFaturamento(true)
    setResultadoFaturamento(null)
    // Limpa dados de NF anteriores antes de buscar
    setNfList([])
    setForm(prev => ({
      ...prev,
      numero_nf: '', data_emissao_nf: '',
      nf_valor_produto: '', nf_valor_servico: '', nf_margem_contabil: '',
    }))
    try {
      const params = new URLSearchParams()
      params.set('tipoSigla', sigla)
      if (form.tipo_garantia_descricao?.trim()) params.set('tipoOS', form.tipo_garantia_descricao.trim())
      if (form.chassi?.trim()) params.set('chassi', form.chassi.trim())
      if (form.data_abertura_os) params.set('dataAbertura', String(form.data_abertura_os).slice(0, 10))
      const res = await fetch(`${BACKEND_URL}/api/garantias/faturamento/${encodeURIComponent(form.numero_os.trim())}?${params}`)
      if (res.status === 404) {
        const body = await res.json().catch(() => ({}))
        setResultadoFaturamento({ type: 'not_found', siglas: body.siglas_disponiveis || [] })
        return
      }
      if (!res.ok) throw new Error(`Erro ${res.status}`)
      const data = await res.json()

      // Popula nfList — novo formato: notas_fiscais array; fallback: nf_numeros string (formato antigo)
      if (data.notas_fiscais?.length) {
        setNfList(data.notas_fiscais)
      } else if (data.nf_numeros) {
        const nums = String(data.nf_numeros).split('/').map(n => n.trim()).filter(Boolean)
        setNfList(nums.map(numero => ({ numero, data_faturamento: data.nf_data_emissao || null })))
      }

      setForm(prev => ({
        ...prev,
        tipo_os_sigla:      prev.tipo_os_sigla?.trim() ? prev.tipo_os_sigla : sigla,
        numero_nf:          data.nf_numeros      || '',
        data_emissao_nf:    data.nf_data_emissao  || '',
        nf_valor_produto:   data.nf_valor_produto  ?? '',
        nf_valor_servico:   data.nf_valor_servico  ?? '',
        nf_margem_contabil: data.nf_margem_contabil ?? '',
      }))
      setResultadoFaturamento('found')
    } catch (err) {
      console.error('[Faturamento]', err)
      setResultadoFaturamento('error')
    } finally {
      setBuscandoFaturamento(false)
    }
  }

  const handleZerarSG = async () => {
    if (!modoEdicao || modoVisualizar || !canEditarOS) return
    setZerandoSG(true)
    try {
      await apiService.updateGarantia(id, { numero_sg: null, data_sg: null }, user?.email, statusAnterior)
      setForm(prev => ({ ...prev, numero_sg: '', data_sg: '' }))
    } catch (err) {
      alert('Erro ao zerar SG: ' + (err.message || String(err)))
    } finally {
      setZerandoSG(false)
    }
  }

  const handleSalvar = async () => {
    if (modoVisualizar) return
    if (!form.numero_os) { alert('Informe o Número da OS.'); return }

    // Nº SG e Data SG obrigatórios
    if (!form.numero_sg?.trim()) {
      alert('Preencha o Nº SG (Solicitação de Garantia) antes de salvar.')
      setEtapa(modoEdicao ? 2 : 1)
      return
    }
    if (!form.data_sg?.trim()) {
      alert('Preencha a Data SG antes de salvar.')
      setEtapa(modoEdicao ? 2 : 1)
      return
    }

    // Nº SG novo: só com a conferência antes do SHC completa (Regras da Fábrica)
    if (!String(sgOriginal || '').trim() && !checklistCompleto(form.checklist_shc, siglaExibida)) {
      const itensFaltam = itensChecklist(form.checklist_shc, siglaExibida)
      alert(itensFaltam.length === 0
        ? 'Antes de informar o Nº SG, escolha a modalidade do Plano de Manutenção (Preventiva ou Corretiva) e confira os itens do processo.'
        : `Antes de informar o Nº SG, confira os itens do processo: ${itensFaltam.map(i => i.texto).join(', ')}.`)
      setEtapa(modoEdicao ? 2 : 1)
      return
    }

    // Data de Envio só depois de resolver as outras pendências (Nº/Data SG e NF) — 11/12/2026
    const outrasPendencias = pendenciasGarantia(form, true)
    if (form.data_envio_fabrica && form.data_envio_fabrica !== envioOriginal && outrasPendencias.length) {
      alert(`Resolva as pendências antes de informar a Data de Envio:\n\n${outrasPendencias.map(p => `• Aba ${p.aba}: ${p.texto}`).join('\n')}`)
      setEtapa(outrasPendencias[0].etapa || etapa)
      return
    }

    // Campos obrigatórios quando status FR — Recusado
    if (form.status_codigo === 'FR') {
      if (!form.motivo_recusa_descricao?.trim()) {
        alert('Status RECUSADO: preencha o campo Motivo da Recusa antes de salvar.')
        setEtapa(2)
        return
      }
      if (!form.data_final_avaliacao?.trim()) {
        alert('Status RECUSADO: preencha a Data Final Avaliação antes de salvar.')
        setEtapa(2)
        return
      }
      if (!form.resposta_shc?.trim()) {
        alert('Status RECUSADO: preencha o campo Resposta SHC antes de salvar.')
        setEtapa(2)
        return
      }
      if (!form.acao_tomada?.trim()) {
        alert('Status RECUSADO: selecione a Ação Tomada antes de salvar.')
        setEtapa(5)
        return
      }
      if (!form.data_recusa?.trim()) {
        alert('Status RECUSADO: preencha a Data da Ação Tomada antes de salvar.')
        setEtapa(5)
        return
      }
      if (!form.plano_acao?.trim()) {
        alert('Status RECUSADO: preencha o Plano de Ação antes de salvar.')
        setEtapa(5)
        return
      }
    }

    setSalvando(true)
    try {
      // Avança automaticamente (FR e Z nunca são sobrescritos):
      // • NF + data envio fábrica preenchidos → F — Enviado para Fábrica
      // • NF + data emissão preenchidos (sem envio fábrica) → E — Nota Fiscal Emitida
      // • Ainda em A (sem NF) → G — Reivindicação apresentada
      const STATUSES_PROTEGIDOS = ['FR', 'Z']
      const temNF          = form.numero_nf?.trim() && form.data_emissao_nf?.trim()
      const temEnvioFabrica = form.data_envio_fabrica?.trim()
      const novoStatus = STATUSES_PROTEGIDOS.includes(form.status_codigo)
        ? form.status_codigo
        : temNF && temEnvioFabrica
          ? 'F'
          : temNF
            ? 'E'
            : form.status_codigo === 'A'
              ? 'G'
              : form.status_codigo

      const nullIfEmpty = (v) => (v === '' || v === undefined ? null : v)
      const parseNumeric = (v) => { const n = parseFloat(v); return isNaN(n) ? null : n }
      // Remove campos que não existem no banco (legado / removidos)
      const { numero_nf_servicos: _removed, ...formLimpo } = form
      const payload = {
        ...formLimpo,
        valor_pecas:            parseFloat(form.valor_pecas)    || 0,
        valor_servicos:         parseFloat(form.valor_servicos) || 0,
        nf_valor_produto:       parseNumeric(form.nf_valor_produto),
        nf_valor_servico:       parseNumeric(form.nf_valor_servico),
        nf_margem_contabil:     parseNumeric(form.nf_margem_contabil),
        nf_lista_json:          nfList.length > 0 ? JSON.stringify(nfList) : null,
        status_codigo:          novoStatus,
        // UUID fields — string vazia vira null
        empresa_id:             nullIfEmpty(form.empresa_id),
        consultor_id:           nullIfEmpty(form.consultor_id),
        tipo_garantia_id:       nullIfEmpty(form.tipo_garantia_id),
        motivo_recusa_id:       nullIfEmpty(form.motivo_recusa_id),
        // Date fields — string vazia vira null
        data_abertura_os:       nullIfEmpty(form.data_abertura_os),
        data_fechamento_os:     nullIfEmpty(form.data_fechamento_os),
        data_sg:                nullIfEmpty(form.data_sg),
        data_lancamento:        nullIfEmpty(form.data_lancamento),
        data_reapresentacao:    nullIfEmpty(form.data_reapresentacao),
        data_final_avaliacao:   nullIfEmpty(form.data_final_avaliacao),
        data_emissao_nf:        nullIfEmpty(form.data_emissao_nf),
        data_envio_fabrica:     nullIfEmpty(form.data_envio_fabrica),
        previsao_pagamento:     nullIfEmpty(form.previsao_pagamento),
        data_ultima_verificacao: nullIfEmpty(form.data_ultima_verificacao),
        data_recusa:            nullIfEmpty(form.data_recusa),
        nf_peca_data:           nullIfEmpty(form.nf_peca_data),
        titulo_data_vencimento: nullIfEmpty(form.titulo_data_vencimento),
      }
      if (modoEdicao) {
        await apiService.updateGarantia(id, payload, user?.email, statusAnterior, wCamposOriginais)
        navigate(voltarPara)
      } else {
        const nova = await apiService.createGarantia(payload, user?.email)
        try { localStorage.removeItem('daf_novo_form') } catch {}
        try { localStorage.removeItem('daf_novo_etapa') } catch {}
        navigate(`/garantias-daf/${nova.id}`)
      }
    } catch (err) { alert('Erro ao salvar: ' + (err.message || String(err))) }
    finally { setSalvando(false) }
  }

  const valorTotal = (parseFloat(form.valor_pecas) || 0) + (parseFloat(form.valor_servicos) || 0)
  const mostrarRecusa = form.status_codigo === 'FR'
  // Sigla exibida sempre derivada da própria descrição ("G03 - PLANO..." → "G03"), garantindo
  // que bata com "OS / Tipo de OS" mesmo se tipo_os_sigla estiver desatualizado no banco.
  const candidatoSiglaDesc = (form.tipo_garantia_descricao?.trim() || '').split(' ')[0].toUpperCase()
  const siglaExibida = /^[A-Z]\d{2,3}$/.test(candidatoSiglaDesc) ? candidatoSiglaDesc : (form.tipo_os_sigla?.trim() || '')

  if (loading) return <div className="p-6 text-xs text-slate-400">Carregando...</div>
  if (error) return <div className="p-6 text-sm text-red-600 bg-red-50 border border-red-200 rounded">{error}</div>

  return (
    <div className="p-6 max-w-5xl space-y-5">

      {/* CABEÇALHO */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(voltarPara)} className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors">
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              {modoEdicao ? `Editar Garantia — OS ${form.numero_os}` : 'Nova Garantia DAF'}
              {modoVisualizar && (
                <span className="flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-500 rounded-full text-[10px] font-bold uppercase tracking-wide">
                  <Eye className="h-3 w-3" /> Modo visualização
                </span>
              )}
            </h1>
            <p className="text-xs text-slate-500">
              {modoVisualizar ? 'Somente leitura — nenhuma alteração será salva.' : 'Preencha as etapas conforme o avanço do processo.'}
            </p>
          </div>
        </div>
        {modoEdicao && (form.empresa_nome || form.tipo_garantia_descricao) && (
          <div className="shrink-0 flex flex-col items-end gap-1 pt-1">
            {form.empresa_nome && (
              <div className="text-right text-[11px] font-semibold text-slate-600">{form.empresa_nome}</div>
            )}
            {form.tipo_garantia_descricao && (
              <div className="text-right text-[11px] font-semibold text-slate-600">{form.tipo_garantia_descricao}</div>
            )}
          </div>
        )}
      </div>

      {/* STEPPER */}
      <div className="flex items-center gap-0">
        {ETAPAS.map((e, idx) => {
          const ativo = etapa === e.id
          const concluido = etapa > e.id
          const visivel = e.id !== 5 || mostrarRecusa
          if (!visivel) return null
          return (
            <React.Fragment key={e.id}>
              <button
                onClick={() => setEtapa(e.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold transition-colors ${ativo ? 'bg-blue-600 text-white shadow-sm' : concluido ? 'text-blue-600 bg-blue-50' : 'text-slate-400 hover:bg-slate-100'}`}
              >
                <e.icon className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">{e.label}</span>
              </button>
              {idx < ETAPAS.length - 1 && visivel && (
                <div className="h-px flex-1 bg-slate-200 mx-1" />
              )}
            </React.Fragment>
          )
        })}
      </div>

      {/* PENDÊNCIAS — aberta por Títulos a Receber → Informar Envio (11/12/2026): o que falta em cada aba para o título
          sair de NF não enviado e ir para Aguard. Pagto. Clicar num item leva para a aba. */}
      {vindoDeTitulos && modoEdicao && !modoVisualizar && !loading && (() => {
        // Mesma lista da situação da tabela de Títulos a Receber (pendenciasTitulo.js)
        const pendencias = pendenciasGarantia(form, !!form.data_envio_fabrica)
        const recusada = ['FR', 'Z'].includes(form.status_codigo)
        if (pendencias.length === 0 && !recusada) {
          return (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
              <CheckCircle className="h-4 w-4 shrink-0" /> Nada pendente: NF e envio à fábrica registrados — o título sai de Pendente e fica em Aguard. Pagto.
            </div>
          )
        }
        return (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3">
            <p className="flex items-center gap-2 text-xs font-bold text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0" /> Pendências deste título ({pendencias.length})
            </p>
            {recusada && (
              <p className="mt-1.5 text-[11px] text-red-700">Garantia recusada (status {form.status_codigo}): o status não avança sozinho ao salvar.</p>
            )}
            <ul className="mt-2 space-y-1">
              {pendencias.map((p, i) => (
                <li key={i}>
                  <button type="button" onClick={() => setEtapa(p.etapa)}
                    className="w-full text-left flex items-start gap-2 rounded px-2 py-1 text-[11px] text-slate-700 hover:bg-amber-100 transition-colors">
                    <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-200 text-amber-900 font-bold text-[10px]">Aba {p.aba}</span>
                    <span>{p.texto}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[10px] text-amber-800">
              Depois clique em <strong>Salvar</strong>: com a NF e a Data de Envio preenchidas, o status passa sozinho para
              F — Enviado para Fábrica, e o título vai para Aguard. Pagto.
            </p>
          </div>
        )
      })()}

      {/* CORPO DO FORMULÁRIO */}
      <div className="bg-white rounded-lg border border-slate-200 shadow-sm">

        {/* ── ETAPA 1: ABERTURA ── */}
        {etapa === 1 && (
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <p className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">1 — Abertura e Entrada</p>
              {modoEdicao && (
                <span className="flex items-center gap-1 text-[10px] text-slate-400 font-medium">
                  <Lock className="h-3 w-3" /> Dados importados — somente Nº SG e Data SG editáveis
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3.5">

              {/* Empresa + Data Criação */}
              <div className="flex flex-col gap-1 col-span-2">
                <LabelField locked={modoEdicao}>Empresa</LabelField>
                {modoEdicao
                  ? <ReadOnlyField value={form.empresa_nome} />
                  : <SelectField name="empresa_id" value={form.empresa_id} onChange={handleChange}>
                      <option value="">Selecione</option>
                      {empresas.filter(e => e.id === form.empresa_id || (!e.empresa_visual && permiteEmpresaId(e.id))).map(e => <option key={e.id} value={e.id}>{e.empresa_fantasia || e.nome_empresa}</option>)}
                    </SelectField>
                }
              </div>
              <div className="flex flex-col gap-1">
                <LabelField locked={modoEdicao}>Data de Criação</LabelField>
                {modoEdicao
                  ? <ReadOnlyField value={fmtDate(form.data_abertura_os)} />
                  : <InputField type="date" name="data_abertura_os" value={form.data_abertura_os} onChange={handleChange} />
                }
              </div>

              {/* Data Fechado */}
              <div className="flex flex-col gap-1">
                <LabelField locked={modoEdicao}>Data Fechado</LabelField>
                {modoEdicao
                  ? <ReadOnlyField value={form.data_fechamento_os ? fmtDate(form.data_fechamento_os) : ''} placeholder="Aberto" />
                  : <InputField type="date" name="data_fechamento_os" value={form.data_fechamento_os || ''} onChange={handleChange} />
                }
              </div>

              {/* Nº OS + Tipo OS + Consultor */}
              <div className="flex flex-col gap-1">
                <LabelField locked={modoEdicao} required={!modoEdicao}>OS / Número</LabelField>
                {modoEdicao
                  ? <ReadOnlyField value={form.numero_os} />
                  : <InputField type="text" name="numero_os" value={form.numero_os} onChange={handleChange} placeholder="Ex: 123456" />
                }
              </div>
              <div className="flex flex-col gap-1">
                <LabelField locked={modoEdicao}>OS / Tipo de OS</LabelField>
                {modoEdicao
                  ? (
                    <div className="flex items-center gap-2">
                      <ReadOnlyField value={form.tipo_garantia_descricao} />
                      <div className="flex flex-col items-center shrink-0">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wide mb-0.5">Sigla</span>
                        {siglaExibida
                          ? <span className="px-2 py-1 bg-indigo-100 text-indigo-700 rounded text-[11px] font-bold font-mono">{siglaExibida}</span>
                          : <span className="px-2 py-1 bg-red-50 text-red-400 rounded text-[10px] font-semibold border border-red-100">—</span>
                        }
                      </div>
                    </div>
                  )
                  : <SelectField name="tipo_garantia_descricao" value={form.tipo_garantia_descricao} onChange={handleChange}>
                      <option value="">Selecione</option>
                      {tiposOS.map(t => (
                        <option key={t.id} value={t.tipo_os}>{t.tipo_os}</option>
                      ))}
                    </SelectField>
                }
              </div>
              <div className="flex flex-col gap-1">
                <LabelField locked={modoEdicao}>Consultor Nome</LabelField>
                {modoEdicao
                  ? <ReadOnlyField value={form.consultor_nome} />
                  : <SelectField name="consultor_nome" value={form.consultor_nome} onChange={handleChange}>
                      <option value="">Selecione</option>
                      {funcionarios.map(f => (
                        <option key={f.id} value={f.nome_funcionario}>{f.nome_funcionario}</option>
                      ))}
                    </SelectField>
                }
              </div>

              {/* Proprietário + Chassi */}
              <div className="flex flex-col gap-1 col-span-2">
                <LabelField locked={modoEdicao}>Proprietário do Veículo</LabelField>
                {modoEdicao
                  ? <ReadOnlyField value={form.cliente} />
                  : <InputField type="text" name="cliente" value={form.cliente} onChange={handleChange} placeholder="Nome do proprietário" />
                }
              </div>
              <div className="flex flex-col gap-1">
                <LabelField locked={modoEdicao}>Nº Chassi</LabelField>
                {modoEdicao
                  ? <ReadOnlyField value={form.chassi} />
                  : <InputField type="text" name="chassi" value={form.chassi} onChange={handleChange} placeholder="Ex: 9BM..." />
                }
              </div>

              {/* Valores */}
              <div className="flex flex-col gap-1">
                <LabelField locked={modoEdicao}>Valor Peças (R$)</LabelField>
                {modoEdicao
                  ? <ReadOnlyField value={Number(form.valor_pecas || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} />
                  : <InputField type="number" step="0.01" min="0" name="valor_pecas" value={form.valor_pecas} onChange={handleChange} placeholder="0,00" />
                }
              </div>
              <div className="flex flex-col gap-1">
                <LabelField locked={modoEdicao}>Valor Serviços (R$)</LabelField>
                {modoEdicao
                  ? <ReadOnlyField value={Number(form.valor_servicos || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} />
                  : <InputField type="number" step="0.01" min="0" name="valor_servicos" value={form.valor_servicos} onChange={handleChange} placeholder="0,00" />
                }
              </div>
              <div className="flex flex-col gap-1">
                <LabelField locked>Total (calculado)</LabelField>
                <div className="w-full text-xs p-2 border border-slate-100 rounded-md bg-slate-50 font-bold text-blue-700">
                  {valorTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                </div>
              </div>

              {/* Conferência antes do SHC (Regras da Fábrica) */}
              <div className="col-span-3">
                <ChecklistShc valor={form.checklist_shc} disabled={modoVisualizar}
                  onChange={v => setForm(f => ({ ...f, checklist_shc: v }))} guarda={guardaPecas(form, regrasFab)} sigla={siglaExibida} />
              </div>

              {/* Separador SG */}
              <div className="col-span-3 border-t border-dashed border-blue-100 pt-2 mt-1 flex items-center justify-between">
                <span className="text-[10px] font-bold text-blue-500 uppercase tracking-wider">Solicitação de Garantia</span>
                {modoEdicao && canEditarOS && !modoVisualizar && (form.numero_sg || form.data_sg) && (
                  <button
                    type="button"
                    onClick={handleZerarSG}
                    disabled={zerandoSG || modoVisualizar}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-semibold text-red-600 border border-red-200 hover:bg-red-50 transition-colors disabled:opacity-50"
                  >
                    {zerandoSG ? <Loader2 className="h-3 w-3 animate-spin" /> : <XCircle className="h-3 w-3" />}
                    Zerar Nº SG e Data SG
                  </button>
                )}
              </div>

              {/* Nº SG + Data SG — sempre editáveis */}
              <div className="flex flex-col gap-1">
                <LabelField required>Nº SG (Solicitação de Garantia)</LabelField>
                <InputField type="text" name="numero_sg" value={form.numero_sg} onChange={handleChange} placeholder="Código SG" />
              </div>
              <div className="flex flex-col gap-1">
                <LabelField required>Data SG</LabelField>
                <InputField type="date" name="data_sg" value={form.data_sg || ''} onChange={handleChange} />
              </div>

            </div>
          </div>
        )}

        {/* ── ETAPA 2: ANÁLISE ── */}
        {etapa === 2 && (
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <p className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">2 — Processamento e Análise</p>
              <div className="flex items-center gap-5">
                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="radio"
                    name="sg_reapresentada_toggle"
                    checked={form.sg_reapresentada !== 'S'}
                    onChange={() => setForm(f => ({ ...f, sg_reapresentada: '', data_reapresentacao: '' }))}
                    disabled={modoVisualizar}
                    className="accent-blue-600 w-3.5 h-3.5"
                  />
                  <span className="text-[11px] font-medium text-slate-600">Nova Garantia</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="radio"
                    name="sg_reapresentada_toggle"
                    checked={form.sg_reapresentada === 'S'}
                    onChange={() => setForm(f => ({ ...f, sg_reapresentada: 'S', status_codigo: 'G' }))}
                    disabled={modoVisualizar}
                    className="accent-blue-600 w-3.5 h-3.5"
                  />
                  <span className="text-[11px] font-medium text-slate-600">Garantia Reapresentada</span>
                </label>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3.5">

              {/* Conferência antes do SHC (Regras da Fábrica) */}
              <div className="md:col-span-2 lg:col-span-3">
                <ChecklistShc valor={form.checklist_shc} disabled={modoVisualizar}
                  onChange={v => setForm(f => ({ ...f, checklist_shc: v }))} guarda={guardaPecas(form, regrasFab)} sigla={siglaExibida} />
              </div>

              {/* Linha SG — layout muda conforme Nova/Reapresentada */}
              {form.sg_reapresentada === 'S' ? (
                <>
                  {/* Reapresentação: novos campos + status auto G */}
                  <div className="flex flex-col gap-1">
                    <LabelField>Nº SG (Reapresentação)</LabelField>
                    <InputField type="text" name="numero_sg_reapresentacao" value={form.numero_sg_reapresentacao || ''} onChange={handleChange} placeholder="Código SG da reapresentação" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <LabelField>Data de Reapresentação</LabelField>
                    <InputField type="date" name="data_reapresentacao" value={form.data_reapresentacao || ''} onChange={handleChange} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <LabelField required>Status Atual</LabelField>
                    <SelectField name="status_codigo" value={form.status_codigo} onChange={handleChange}>
                      {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </SelectField>
                  </div>
                  {/* SG original — somente leitura */}
                  <div className="flex flex-col gap-1">
                    <LabelField locked>Nº SG (Solicitação de Garantia)</LabelField>
                    <ReadOnlyField value={form.numero_sg} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <LabelField locked>Data SG</LabelField>
                    <ReadOnlyField value={fmtDate(form.data_sg)} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <LabelField locked>Data Final Avaliação (SG anterior)</LabelField>
                    <ReadOnlyField value={fmtDate(form.data_final_avaliacao)} />
                  </div>
                </>
              ) : (
                <>
                  {/* Nova Garantia: campos editáveis originais */}
                  <div className="flex flex-col gap-1">
                    <LabelField>Nº SG (Solicitação de Garantia)</LabelField>
                    <InputField type="text" name="numero_sg" value={form.numero_sg} onChange={handleChange} placeholder="Código SG" />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between">
                      <LabelField>Data SG</LabelField>
                      {(form.numero_sg || form.data_sg) && (
                        <button
                          type="button"
                          onClick={handleZerarSG}
                          disabled={zerandoSG}
                          className="flex items-center gap-1 text-[10px] font-semibold text-red-500 hover:text-red-700 transition-colors disabled:opacity-50"
                        >
                          {zerandoSG ? <Loader2 className="h-3 w-3 animate-spin" /> : <XCircle className="h-3 w-3" />}
                          Zerar SG
                        </button>
                      )}
                    </div>
                    <InputField type="date" name="data_sg" value={form.data_sg || ''} onChange={handleChange} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <LabelField required>Status Atual</LabelField>
                    <SelectField name="status_codigo" value={form.status_codigo} onChange={handleChange}>
                      {STATUS_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </SelectField>
                  </div>
                </>
              )}

              {/* Referências travadas — Tipo OS, Chassi */}
              <div className="flex flex-col gap-1">
                <LabelField locked>OS / Tipo de OS</LabelField>
                <ReadOnlyField value={form.tipo_garantia_descricao} />
              </div>
              <div className="flex flex-col gap-1">
                <LabelField locked>Nº Chassi</LabelField>
                <ReadOnlyField value={form.chassi} />
              </div>
              {/* coluna vazia para fechar a linha de 3 */}
              <div />

              {/* Datas — Data Criação, Data Fechado, Data Final Avaliação, Data Reapresentação */}
              <div className="flex flex-col gap-1">
                <LabelField locked>Data de Criação</LabelField>
                <ReadOnlyField value={fmtDate(form.data_abertura_os)} />
              </div>
              <div className="flex flex-col gap-1">
                <LabelField locked>Data Fechado</LabelField>
                <ReadOnlyField value={form.data_fechamento_os ? fmtDate(form.data_fechamento_os) : ''} placeholder="Aberto" />
              </div>
              <div className="flex flex-col gap-1">
                <LabelField locked={!['FA','FR','Z'].includes(form.status_codigo)}>
                  Data Final Avaliação
                  {!['FA','FR','Z'].includes(form.status_codigo) && (
                    <span className="ml-1.5 text-[10px] font-normal text-slate-400 normal-case">(disponível em F — Aprovado/Recusado/Z)</span>
                  )}
                </LabelField>
                {['FA','FR','Z'].includes(form.status_codigo)
                  ? <InputField type="date" name="data_final_avaliacao" value={form.data_final_avaliacao || ''} onChange={handleChange} />
                  : <div className="w-full text-xs p-2 border border-slate-100 rounded-md bg-slate-50 text-slate-300 select-none cursor-not-allowed">—</div>
                }
              </div>
              {/* Campos específicos do status W — Aguardando material ou informação */}
              {form.status_codigo === 'W' && (
                <div className="col-span-3 rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-3">
                  <p className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">
                    Aguardando Material / Informação
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3">
                    <div className="flex flex-col gap-1">
                      <LabelField>Nº da NF de Envio de Peça</LabelField>
                      <InputField
                        type="text"
                        name="nf_peca_numero"
                        value={form.nf_peca_numero || ''}
                        onChange={handleChange}
                        placeholder="Número da nota fiscal"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <LabelField>Data da NF de Envio de Peça/Informação</LabelField>
                      <InputField
                        type="date"
                        name="nf_peca_data"
                        value={form.nf_peca_data || ''}
                        onChange={handleChange}
                      />
                    </div>
                    <div className="flex flex-col gap-1 md:col-span-2">
                      <LabelField>Informações</LabelField>
                      <textarea
                        name="observacoes"
                        value={form.observacoes || ''}
                        onChange={handleChange}
                        rows={3}
                        placeholder="Informações sobre o material ou informação aguardada..."
                        className="w-full text-xs p-2 border border-amber-200 rounded-md font-medium text-slate-800 focus:ring-2 focus:ring-amber-400/30 focus:border-amber-400 outline-none resize-none bg-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Motivo da Recusa — visível apenas quando FR */}
              {form.status_codigo === 'FR' && (
                <div className="flex flex-col gap-1 col-span-3">
                  <LabelField>Motivo da Recusa</LabelField>
                  <SelectField
                    name="motivo_recusa_descricao"
                    value={form.motivo_recusa_descricao || ''}
                    onChange={handleChange}
                  >
                    <option value="">Selecione o motivo</option>
                    {MOTIVOS_RECUSA_FR.map(m => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </SelectField>
                </div>
              )}

              {/* Linha 3: Resposta SHC — campo largo */}
              <div className="flex flex-col gap-1 col-span-3">
                <LabelField>Resposta SHC</LabelField>
                <textarea
                  name="resposta_shc"
                  value={form.resposta_shc || ''}
                  onChange={handleChange}
                  rows={3}
                  placeholder="Resposta do SHC..."
                  className="w-full text-xs p-2 border border-slate-200 rounded-md font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 outline-none resize-none"
                />
              </div>

              {/* Resposta Concessionária — histórico com autor/data, abaixo de Resposta SHC */}
              {modoEdicao && (
                <div className="flex flex-col gap-1 col-span-3">
                  <LabelField>Resposta Concessionária</LabelField>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
                    <RegistroHistoricoPanel
                      itens={respostasConcessionaria}
                      podeEditar={canEditarOS && !modoVisualizar}
                      placeholder="Adicionar resposta da concessionária..."
                      onCreate={(texto) => apiService.createRespostaConcessionaria(id, texto, user?.email).then(loadRespostasConcessionaria)}
                      onUpdate={(itemId, texto) => apiService.updateRespostaConcessionaria(itemId, texto, user?.email).then(loadRespostasConcessionaria)}
                      onDelete={(itemId) => apiService.deleteRespostaConcessionaria(itemId).then(loadRespostasConcessionaria)}
                    />
                  </div>
                </div>
              )}

            </div>
          </div>
        )}

        {/* ── ETAPA 3: FATURAMENTO ── */}
        {etapa === 3 && (
          <div className="p-5 space-y-4">

            {/* Cabeçalho */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <BarChart2 className="h-4 w-4 text-indigo-500" />
                <p className="text-[11px] font-bold text-indigo-700 uppercase tracking-wider">3 — Faturamento</p>
              </div>
              <div className="flex items-center gap-2">
                {modoEdicao && canEmitirNota && (
                  <button
                    type="button"
                    onClick={() => setNotaDebitoAberta(true)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 transition-colors"
                  >
                    <FileText className="h-3.5 w-3.5" /> Nota de Débito
                  </button>
                )}
                {nfList.length > 0 && !buscandoFaturamento && (
                  <button
                    type="button"
                    onClick={() => {
                      setNfList([])
                      setResultadoFaturamento(null)
                      setForm(prev => ({ ...prev, numero_nf: '', data_emissao_nf: '', nf_valor_produto: '', nf_valor_servico: '', nf_margem_contabil: '' }))
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold text-slate-500 bg-slate-100 hover:bg-slate-200 transition-colors"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Limpar NFs
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleBuscarFaturamento}
                  disabled={buscandoFaturamento || modoVisualizar}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-colors disabled:opacity-60"
                >
                  {buscandoFaturamento
                    ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando...</>
                    : <><Search className="h-3.5 w-3.5" /> Buscar Faturamento</>
                  }
                </button>
              </div>
            </div>

            {/* Banners de resultado */}
            {resultadoFaturamento === 'found' && (
              <div className="flex items-center gap-2 px-3 py-2 bg-green-50 border border-green-200 rounded-md text-xs text-green-700 font-semibold">
                <CheckCircle className="h-3.5 w-3.5 shrink-0" />
                Dados de faturamento encontrados no ROF017 e preenchidos automaticamente.
              </div>
            )}
            {resultadoFaturamento?.type === 'not_found' && (
              <div className="flex flex-col gap-1 px-3 py-2 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-700">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  Tipo OS <span className="font-mono">{siglaExibida || '—'}</span> não encontrado para OS {form.numero_os} no ROF017.
                </div>
                {resultadoFaturamento.siglas?.length > 0 && (
                  <div className="pl-5 text-amber-600">
                    Tipos disponíveis para esta OS: <span className="font-mono font-bold">{resultadoFaturamento.siglas.join(' | ')}</span>
                  </div>
                )}
              </div>
            )}
            {resultadoFaturamento === 'error' && (
              <div className="flex items-center gap-2 px-3 py-2 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 font-semibold">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                Erro ao consultar o SharePoint. Verifique a conexão e tente novamente.
              </div>
            )}

            {/* Layout principal: NFs + Envio Fábrica lado a lado */}
            <div className="space-y-4">
            <div className="flex gap-4 items-stretch">

              {/* Notas Fiscais */}
              <div className="flex-1 min-w-0 flex flex-col gap-2">
                <div className="flex items-center gap-1.5 h-5">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Notas Fiscais Emitidas</span>
                  {nfList.length > 0 && (
                    <span className="px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded text-[10px] font-bold">{nfList.length} NF{nfList.length > 1 ? 's' : ''}</span>
                  )}
                </div>

                <div className="border border-slate-200 rounded-lg overflow-x-auto">
                  {(() => {
                    const temFinanceiro = nfList.some(n => n.prod_valor || n.serv_valor)
                    const fmtR = v => v != null && Number(v) !== 0 ? Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—'
                    const getTipoDoc = (nf) => {
                      if (nf.prod_valor != null && Number(nf.prod_valor) !== 0) return 'DANFE'
                      if (nf.serv_valor != null && Number(nf.serv_valor) !== 0) return 'RPS'
                      return '—'
                    }
                    const parseNFNum = (numero) => {
                      const parts = String(numero || '').split('/').map(s => s.trim()).filter(Boolean)
                      return parts.length >= 2
                        ? { rps: parts[0], nfse: parts[1] }
                        : { rps: parts[0] || '—', nfse: parts[0] || '—' }
                    }
                    const cols = temFinanceiro
                      ? 'grid-cols-[70px_90px_90px_110px_110px_110px_110px]'
                      : 'grid-cols-[70px_90px_90px_140px]'
                    return (
                      <>
                        <div className={`grid ${cols} bg-slate-50 border-b border-slate-200 px-3 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap`}>
                          <div>Tipo Doc.</div>
                          <div>RPS</div>
                          <div>NFSe</div>
                          <div>Faturamento</div>
                          {temFinanceiro && <>
                            <div className="text-right">Prod Valor</div>
                            <div className="text-right">Serv Valor</div>
                            <div className="text-right">Total</div>
                          </>}
                        </div>
                        {nfList.length > 0 ? (
                          <div className="divide-y divide-slate-50 max-h-64 overflow-y-auto">
                            {nfList.map((nf, i) => {
                              const { rps, nfse } = parseNFNum(nf.numero)
                              return (
                              <div key={i} className={`grid ${cols} px-3 py-2.5 text-xs hover:bg-slate-50/70 transition-colors`}>
                                <div>
                                  {(() => {
                                    const t = getTipoDoc(nf)
                                    return t !== '—'
                                      ? <span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold ${t === 'DANFE' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>{t}</span>
                                      : <span className="text-slate-300">—</span>
                                  })()}
                                </div>
                                <div className="font-mono font-bold text-slate-800">{rps}</div>
                                <div className="font-mono font-semibold text-slate-600">{nfse}</div>
                                <div className="text-slate-500">
                                  {nf.data_faturamento
                                    ? new Date(nf.data_faturamento + 'T12:00:00').toLocaleDateString('pt-BR')
                                    : '—'}
                                </div>
                                {temFinanceiro && (() => {
                                  const tot = (nf.prod_valor || 0) + (nf.serv_valor || 0)
                                  return <>
                                    <div className="text-right text-slate-700 font-mono">{fmtR(nf.prod_valor)}</div>
                                    <div className="text-right text-slate-700 font-mono">{fmtR(nf.serv_valor)}</div>
                                    <div className="text-right text-slate-800 font-mono font-bold">{tot !== 0 ? tot.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—'}</div>
                                  </>
                                })()}
                              </div>
                              )
                            })}
                            {temFinanceiro && nfList.length > 1 && (() => {
                              const totProd = nfList.reduce((s, n) => s + (n.prod_valor || 0), 0)
                              const totServ = nfList.reduce((s, n) => s + (n.serv_valor || 0), 0)
                              const totGeral = totProd + totServ
                              return (
                                <div className={`grid ${cols} px-3 py-2 text-xs bg-slate-50 border-t border-slate-200 font-bold`}>
                                  <div className="text-slate-500 col-span-4">Total</div>
                                  <div className="text-right text-slate-800 font-mono">{fmtR(totProd)}</div>
                                  <div className="text-right text-slate-800 font-mono">{fmtR(totServ)}</div>
                                  <div className="text-right text-blue-700 font-mono">{totGeral !== 0 ? totGeral.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—'}</div>
                                </div>
                              )
                            })()}
                          </div>
                        ) : (
                          <div className="px-3 py-6 text-center text-xs text-slate-400">
                            Clique em <span className="font-semibold text-indigo-500">Buscar Faturamento</span> para carregar as notas fiscais do ROF017.
                          </div>
                        )}
                      </>
                    )
                  })()}
                </div>
              </div>

              {/* Envio para Fábrica — mesma linha de título e mesma altura da tabela de NFs */}
              <div className="w-48 shrink-0 flex flex-col gap-2">
                <div className="flex items-center h-5">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Envio para Fábrica</span>
                </div>
                <div className="flex-1 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3">
                  <div className="flex flex-col gap-1">
                    <LabelField>Data de Envio</LabelField>
                    {(() => {
                      // Só libera depois de resolver as outras pendências (Nº/Data SG e NF)
                      const outras = pendenciasGarantia(form, true)
                      const bloqueado = outras.length > 0 && !form.data_envio_fabrica
                      return (<>
                        <InputField type="date" name="data_envio_fabrica" value={form.data_envio_fabrica} onChange={handleChange}
                          disabled={bloqueado} title={bloqueado ? 'Resolva as pendências antes de informar a Data de Envio' : undefined} />
                        {bloqueado && (
                          <p className="mt-1.5 text-[10px] text-amber-700 leading-snug">
                            Liberado depois de: {outras.map(p => p.aba === 'Análise' ? 'Nº SG e Data SG' : 'buscar a NF').join(' e ')}.
                          </p>
                        )}
                      </>)
                    })()}
                  </div>
                </div>
              </div>

            </div>

              {/* Título a Receber localizado (RFN003) por OS + Nota Fiscal — abaixo de Data de Envio.
                  Nº Título / Nº Lançamento / Data de Vencimento caem no fallback gravado na OS
                  quando o título some do RFN003 (ex: já liquidado). Observações vêm direto de
                  gar_titulos_observacoes, mesma fonte usada em "Informar Envio" (Títulos a Receber). */}
              {(() => {
                const nroTitulo = tituloEncontrado?.nro_titulo || form.numero_titulo
                if (!nroTitulo) return null
                const nroLancamento = tituloEncontrado?.nro_lancamento || form.titulo_nro_lancamento
                const dataVencimento = tituloEncontrado?.data_vencimento || form.titulo_data_vencimento
                return (
                <div className="space-y-2">
                  <div className="bg-indigo-50 border border-indigo-200 rounded-lg px-4 py-3 flex items-center gap-6 flex-wrap">
                    <span className="text-[10px] font-bold text-indigo-500 uppercase tracking-wide shrink-0">Título a Receber</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <LabelField locked>Nº Título</LabelField>
                      <span className="text-xs font-semibold text-slate-600 whitespace-nowrap bg-slate-50 border border-slate-100 rounded-md px-2 py-1">{nroTitulo}</span>
                    </div>
                    {nroLancamento && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <LabelField locked>Nº Lançamento</LabelField>
                        <span className="text-xs font-semibold text-slate-600 whitespace-nowrap bg-slate-50 border border-slate-100 rounded-md px-2 py-1">{nroLancamento}</span>
                      </div>
                    )}
                    {dataVencimento && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <LabelField locked>Data de Vencimento</LabelField>
                        <span className="text-xs font-semibold text-slate-600 whitespace-nowrap bg-slate-50 border border-slate-100 rounded-md px-2 py-1">{fmtDate(dataVencimento)}</span>
                      </div>
                    )}
                  </div>
                  <div className="bg-indigo-50/60 border border-indigo-100 rounded-lg px-4 py-3">
                    <label className="text-[10px] font-bold text-indigo-400 uppercase tracking-wide mb-2 block">Observações do Título</label>
                    <RegistroHistoricoPanel
                      itens={titulosObs.filter(o => o.nro_titulo === nroTitulo)}
                      podeEditar={canEditarOS && !modoVisualizar}
                      placeholder="Adicionar nova observação..."
                      onCreate={(texto) => apiService.createTituloObservacao(nroTitulo, texto, user?.email).then(loadTitulosObs)}
                      onUpdate={(id, texto) => apiService.updateTituloObservacao(id, texto, user?.email).then(loadTitulosObs)}
                      onDelete={(id) => apiService.deleteTituloObservacao(id).then(loadTitulosObs)}
                    />
                  </div>
                </div>
                )
              })()}
            </div>

          </div>
        )}

        {/* ── ETAPA 5: RECUSADO — PLANO DE AÇÃO (condicional, status FR) ── */}
        {etapa === 5 && mostrarRecusa && (
          <div className="p-5 space-y-5">

            {/* Cabeçalho */}
            <div className="flex items-center gap-3 border-b border-red-100 pb-3">
              <XCircle className="h-4 w-4 text-red-500 shrink-0" />
              <p className="text-[11px] font-bold text-red-600 uppercase tracking-wider">5 — Recusado — Plano de Ação</p>
              <span className="bg-red-100 text-red-600 text-[10px] font-bold px-2 py-0.5 rounded-full">F — RECUSADO</span>
            </div>

            {/* ── Resumo: Análise ── */}
            <div className="space-y-3">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Resumo — Processamento e Análise</p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3 p-4 bg-slate-50 rounded-lg border border-slate-100">
                <div className="flex flex-col gap-1">
                  <LabelField locked>Nº SG</LabelField>
                  <ReadOnlyField value={form.numero_sg} />
                </div>
                <div className="flex flex-col gap-1">
                  <LabelField locked>Data SG</LabelField>
                  <ReadOnlyField value={fmtDate(form.data_sg)} />
                </div>
                <div className="flex flex-col gap-1">
                  <LabelField locked>Status</LabelField>
                  <ReadOnlyField value={STATUS_LABEL['FR']} />
                </div>
                <div className="flex flex-col gap-1 col-span-3">
                  <LabelField locked>Motivo da Recusa</LabelField>
                  <ReadOnlyField value={form.motivo_recusa_descricao} placeholder="Não informado" />
                </div>
                <div className="flex flex-col gap-1">
                  <LabelField locked>OS / Tipo de OS</LabelField>
                  <ReadOnlyField value={form.tipo_garantia_descricao} />
                </div>
                <div className="flex flex-col gap-1">
                  <LabelField locked>Nº Chassi</LabelField>
                  <ReadOnlyField value={form.chassi} />
                </div>
                <div className="flex flex-col gap-1">
                  <LabelField locked>Data Final Avaliação</LabelField>
                  <ReadOnlyField value={fmtDate(form.data_final_avaliacao)} />
                </div>
                <div className="flex flex-col gap-1">
                  <LabelField locked>Data de Criação</LabelField>
                  <ReadOnlyField value={fmtDate(form.data_abertura_os)} />
                </div>
                <div className="flex flex-col gap-1">
                  <LabelField locked>Data Fechado</LabelField>
                  <ReadOnlyField value={form.data_fechamento_os ? fmtDate(form.data_fechamento_os) : ''} placeholder="Aberto" />
                </div>
                <div className="flex flex-col gap-1">
                  <LabelField locked>Data de Reapresentação</LabelField>
                  <ReadOnlyField value={fmtDate(form.data_reapresentacao)} />
                </div>
                <div className="flex flex-col gap-1 col-span-3">
                  <LabelField locked>Resposta SHC</LabelField>
                  <div className="w-full text-xs p-2 border border-slate-100 rounded-md bg-white font-medium text-slate-600 min-h-[52px] select-none whitespace-pre-wrap">
                    {form.resposta_shc || <span className="text-slate-300">—</span>}
                  </div>
                </div>
              </div>
            </div>

            {/* ── Resumo: Faturamento ── */}
            <div className="space-y-3">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Resumo — Faturamento</p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3 p-4 bg-slate-50 rounded-lg border border-slate-100">
                <div className="flex flex-col gap-1">
                  <LabelField locked>Nº Nota Fiscal de Peças/Serviços</LabelField>
                  <ReadOnlyField value={form.numero_nf} />
                </div>
                <div className="flex flex-col gap-1">
                  <LabelField locked>Data de Emissão da NF</LabelField>
                  <ReadOnlyField value={fmtDate(form.data_emissao_nf)} />
                </div>
                <div className="flex flex-col gap-1">
                  <LabelField locked>Data de Envio para Fábrica</LabelField>
                  <ReadOnlyField value={fmtDate(form.data_envio_fabrica)} />
                </div>
                <div className="flex flex-col gap-1 col-span-3">
                  <LabelField locked>Total da OS</LabelField>
                  <div className="w-full text-xs p-2 border border-slate-100 rounded-md bg-white font-bold text-red-600">
                    {valorTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    <span className="ml-2 text-[10px] font-normal text-slate-400">(valor em disputa)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* ── Plano de Ação (editável pela direção) ── */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <p className="text-[10px] font-bold text-red-500 uppercase tracking-wider">Plano de Ação — Direção</p>
                <span className="text-[10px] text-slate-400 font-normal">(campos editáveis)</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-4 gap-y-3 p-4 bg-red-50/40 rounded-lg border border-red-100">
                <div className="flex flex-col gap-1">
                  <LabelField required>Data da Ação Tomada</LabelField>
                  <InputField type="date" name="data_recusa" value={form.data_recusa || ''} onChange={handleChange} />
                </div>
                <div className="flex flex-col gap-1 col-span-2">
                  <LabelField required>Ação Tomada</LabelField>
                  <SelectField name="acao_tomada" value={form.acao_tomada || ''} onChange={handleChange}>
                    <option value="">Selecione a ação</option>
                    {ACOES_TOMADAS.map(a => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </SelectField>
                </div>
                <div className="flex flex-col gap-1 col-span-3">
                  <LabelField required>Plano de Ação</LabelField>
                  <textarea
                    name="plano_acao"
                    value={form.plano_acao || ''}
                    onChange={handleChange}
                    rows={6}
                    placeholder="Descreva o plano de ação da direção para recurso, reapresentação ou encerramento do processo..."
                    className="w-full text-xs p-2 border border-red-200 rounded-md font-medium text-slate-800 focus:ring-2 focus:ring-red-500/20 focus:border-red-400 outline-none resize-none bg-white"
                  />
                </div>
              </div>
            </div>

          </div>
        )}

        {/* RODAPÉ DO FORMULÁRIO */}
        <div className="flex items-center justify-between p-4 bg-slate-50 border-t border-slate-100 rounded-b-lg">
          <div className="flex items-center gap-2">
            {etapa > 1 && (
              <button type="button" onClick={() => setEtapa(p => p - 1)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors">
                <ChevronLeft className="h-3.5 w-3.5" /> Anterior
              </button>
            )}
            {etapa < (mostrarRecusa ? 5 : 3) && (
              <button type="button" onClick={() => setEtapa(p => p + 1)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-colors">
                Próxima <ChevronRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
          {!modoVisualizar && (
          <button
            type="button"
            onClick={() => navigate(voltarPara)}
            disabled={salvando}
            title="Volta para a tela anterior sem gravar as alterações"
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-semibold text-red-600 bg-white border border-red-300 hover:bg-red-50 shadow-sm transition-colors disabled:opacity-60"
          >
            <XCircle className="h-3.5 w-3.5" />
            Sair sem salvar
          </button>
          )}
          {!modoVisualizar && (
          <button
            type="button"
            onClick={handleSalvar}
            disabled={salvando || (modoEdicao && !canEditarOS)}
            title={modoEdicao && !canEditarOS ? 'Sem permissão para editar — fale com um administrador' : undefined}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-semibold text-white bg-green-600 hover:bg-green-700 shadow-sm transition-colors disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {salvando ? 'Salvando...' : 'Salvar Garantia'}
          </button>
          )}
          </div>
        </div>
      </div>

      {notaDebitoAberta && (
        <EmitirNotaDebitoModal
          garantia={{ ...form, notas_fiscais: nfList }}
          garantiaId={id}
          empresas={empresas}
          sigla={siglaExibida}
          statusLabel={STATUS_LABEL[form.status_codigo] || ''}
          usuario={user?.email}
          onClose={() => setNotaDebitoAberta(false)}
        />
      )}

      {/* HISTÓRICO DE ALTERAÇÕES (só no modo edição) */}
      {modoEdicao && log.length > 0 && (
        <LogHistorico log={log} logAberto={logAberto} setLogAberto={setLogAberto} />
      )}
    </div>
  )
}
