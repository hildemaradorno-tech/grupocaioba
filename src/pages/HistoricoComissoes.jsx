import React, { useState, useEffect, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Settings, Search, Loader2, AlertTriangle, ChevronDown, ChevronLeft, ChevronRight, Eye, X, RotateCcw, Truck, ShieldCheck, CheckCircle2, Circle, Download, Trash2, ClipboardCheck, Calculator, History, BookOpen, Paperclip, Receipt } from 'lucide-react'
import { apiService } from '../services/api'
import { passaEscopoComissao, setorSoVisualizacao, empresaNoEscopoComissao } from '../utils/permissoesComissao'
import { useAuth } from '../context/AuthContext'
import TabelaBonificacao from '../components/TabelaBonificacao'
import TabelaPercentualPJ from '../components/TabelaPercentualPJ'
import { fmtBRL, fmtPct, fmtDiaMes, TIPOS_META_LABEL, CAMPO_META_LABEL, faixasDaRegra, ROTULO_ACAO_HISTORICO, codigoPolitica, compararCodigoPolitica, comissaoComCodigo, ordenarColunasBase } from '../utils/comissoesFormat'
import { gerarPdfComissoes, paraNomeArquivo } from '../utils/comissoesPdf'
import { rotuloColuna } from '../utils/rotuloColuna'
import { AGRUPAMENTOS_COMISSAO, funcionarioAtivoComissao, resolvePoliticas, politicaConfigurada, empresaProcessaComissao } from '../utils/comissoesElegibilidade'
import { montarPercentualPj } from '../utils/regrasPj'
import { montarNotaFiscalPj, montarHtmlNotaFiscal, montarPaginasCalculoPj, chaveNotaFiscal, anexosDaNota, fmtCnpj, etapaNfPj } from '../utils/notaFiscalPj'
import TabelaNotaFiscal from '../components/TabelaNotaFiscal'
import AnexoPjSlot from '../components/AnexoPjSlot'
import VisualizadorAnexosPj from '../components/VisualizadorAnexosPj'
import { ResumoRetroativos } from '../components/RetroativosComissao'
import { documentosDoPrestador, anexosDoDocumentoPj, origemDocumentoPj, dadosAnexoDocumento } from '../utils/documentosPj'
import { confirmar, solicitarTexto } from '../components/AvisoGlobal'


const SEL = 'text-xs p-2 border border-slate-200 rounded-md bg-white font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500'
const LBL = 'text-[11px] font-bold text-slate-500 uppercase tracking-wide'

const fmtData = (v) => v ? String(v).split('-').reverse().join('/') : ''


const juntaUnicos = (arr) => [...new Set(arr.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
// O arquivo do RH traz o CNPJ só com dígitos; no cadastro de Empresas ele pode estar formatado —
// compara sempre pelos dígitos, mesmo padrão já usado em Férias/Cálculo de Comissões.
const soDigitos = (v) => String(v || '').replace(/\D/g, '')

// Mesma lógica da tela de Cálculo de Comissões: a coluna de valor respeita a natureza da Base —
// CONTAGEM (ex: Agendamentos) é quantidade, não dinheiro, então mostra número puro em vez de
// "R$"; bases de horas aparecem como HR; as demais (SOMA em R$, ex: faturamento) como moeda.
const baseEmContagem = (base) => base?.tipo_agregacao === 'CONTAGEM'
const baseEmHoras = (base) => /hora/.test((base?.nome || '').toLowerCase())
const fmtValorBase = (base, v) => {
  if (v == null) return '-'
  if (baseEmContagem(base)) return v.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
  if (baseEmHoras(base)) return `HR ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  return fmtBRL(v)
}
const tipoComissaoPorBase = (base) => {
  const nomeBaseNorm = (base?.nome || '').trim().toLowerCase()
  if (/pe(ç|c)a/.test(nomeBaseNorm)) return '% Peças'
  if (/servi(ç|c)o/.test(nomeBaseNorm)) return '% Serviços'
  return null
}

const MESES = [
  { v: '01', label: 'Janeiro' }, { v: '02', label: 'Fevereiro' }, { v: '03', label: 'Março' },
  { v: '04', label: 'Abril' }, { v: '05', label: 'Maio' }, { v: '06', label: 'Junho' },
  { v: '07', label: 'Julho' }, { v: '08', label: 'Agosto' }, { v: '09', label: 'Setembro' },
  { v: '10', label: 'Outubro' }, { v: '11', label: 'Novembro' }, { v: '12', label: 'Dezembro' },
]

// Fluxo de aprovação do lote: Rascunho (Gerente ainda calculando) -> Conferido (Gerente) ->
// Conferido pelo DP -> Processado (RH/Seletiva). Um badge/cor por fase.
const STATUS_LOTE_INFO = {
  RASCUNHO: { label: 'Aguardando Gerente', className: 'bg-slate-100 text-slate-500 border-slate-200' },
  CONFERIDO: { label: 'Aguardando DP', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  CONFERIDO_DP: { label: 'Aguardando Processamento', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  PROCESSAMENTO_PARCIAL: { label: 'Processamento Parcial', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  PROCESSADO: { label: 'Processado', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}
const STATUS_CHIPS = [
  { value: '', label: 'Todos' },
  { value: 'RASCUNHO', label: 'Aguardando Gerente' },
  { value: 'CONFERIDO', label: 'Aguardando DP' },
  { value: 'CONFERIDO_DP', label: 'Aguardando Processamento' },
  { value: 'AGUARDANDO_NF', label: 'Aguardando Nota Fiscal' },
  { value: 'RECEBER_NF', label: 'Receber Nota Fiscal' },
  { value: 'PROCESSAMENTO_PARCIAL', label: 'Processamento Parcial' },
  { value: 'PROCESSADO', label: 'Processados' },
]
// Etapa do lote nos botões de filtro: lote PJ depois do Conferido DP não vai pra "Aguardando
// Processamento" — fica em "Aguardando Nota Fiscal" e, quando algum PJ confirma o envio em Minha
// Nota Fiscal, em "Receber Nota Fiscal". Com o recebimento de todos, vira Processado.
const loteNfPjAberto = (g) => g.pj && ['CONFERIDO_DP', 'PROCESSAMENTO_PARCIAL'].includes(g.status)
const statusDoChip = (g) => loteNfPjAberto(g) ? (g.etapaNf === 'enviada' ? 'RECEBER_NF' : 'AGUARDANDO_NF') : g.status

// Botão com menu suspenso (Salvar em TXT / Salvar em PDF etc.) — os cards de lote rodam dentro
// de um container com overflow-hidden, então um menu "absolute" comum fica cortado quando o
// card é baixo (ex: colapsado). Renderiza o painel via portal em document.body, "fixed" na
// posição real do botão, igual o mesmo problema já resolvido em Cargos.jsx (FiltroMultiSelect).
// `onAntesDeAbrir` (opcional) roda antes de abrir — retorna `false` pra cancelar (ex: confirm
// recusado), `'open'` pra abrir mesmo sem alternar, ou nada pra cair no toggle padrão.
function DropdownAcao({ label, icon: Icon, carregando, disabled, title, className, onAntesDeAbrir, opcoes }) {
  const [aberto, setAberto] = useState(false)
  const [pos, setPos] = useState(null)
  const btnRef = useRef(null)

  const abrirNaPosicao = () => {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect()
      setPos({ top: r.bottom + 4, right: window.innerWidth - r.right })
    }
    setAberto(true)
  }

  useEffect(() => {
    if (!aberto) return
    const fechar = (e) => {
      if (e.target?.closest?.('[data-dropdown-acao-panel]')) return
      if (btnRef.current && btnRef.current.contains(e.target)) return
      setAberto(false)
    }
    document.addEventListener('mousedown', fechar)
    window.addEventListener('scroll', fechar, true)
    window.addEventListener('resize', fechar)
    return () => {
      document.removeEventListener('mousedown', fechar)
      window.removeEventListener('scroll', fechar, true)
      window.removeEventListener('resize', fechar)
    }
  }, [aberto])

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={async () => {
          if (onAntesDeAbrir) {
            const resultado = await onAntesDeAbrir()
            if (resultado === false) return
            if (resultado === 'open') { abrirNaPosicao(); return }
          }
          if (aberto) setAberto(false)
          else abrirNaPosicao()
        }}
        disabled={disabled}
        title={title}
        className={`flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold px-3 py-1.5 rounded-md transition-colors ${className}`}
      >
        <Icon className={`h-3.5 w-3.5 ${carregando ? 'animate-spin' : ''}`} />
        {label}
        <ChevronDown className="h-3.5 w-3.5" />
      </button>
      {aberto && pos && createPortal(
        <div data-dropdown-acao-panel style={{ position: 'fixed', top: pos.top, right: pos.right }} className="z-50 w-44 bg-white border border-slate-200 rounded-md shadow-lg py-1">
          {opcoes.map((op, i) => (
            <button
              key={i}
              onClick={() => { setAberto(false); op.onClick() }}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <op.icon className="h-3.5 w-3.5 text-slate-500" />
              {op.label}
            </button>
          ))}
        </div>,
        document.body
      )}
    </>
  )
}

// Colunas da tabela de lotes (seleção, expandir, Status, Empresa, Área, Setor, Responsável) —
// a linha expandida ocupa todas. Ações do lote ficam na barra acima da tabela.
const COLUNAS_LOTE = 8

// Lote PJ depois do Conferido DP: aguarda o prestador anexar e confirmar as Notas Fiscais (Minha Nota
// Fiscal) → "Receber Nota Fiscal" → Confirmar recebimento deixa o PJ "Processado" (etapaNfPj).
const STATUS_NF_PJ = {
  aguardando: { label: 'Aguardando Nota Fiscal', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  devolvida: { label: 'Nota Fiscal Devolvida', className: 'bg-rose-50 text-rose-700 border-rose-200' },
  enviada: { label: 'Receber Nota Fiscal', className: 'bg-teal-600 text-white border-teal-600' },
  recebida: { label: 'Processado', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

// Uma linha por lote (Empresa + Setor + Período) — o botão de expandir abre logo abaixo as
// comissões individuais dos funcionários dele. Os botões de ação (Conferido DP / Reprocessar /
// Excluir) já sabem exatamente qual lote é o seu, direto pela linha.
function LoteLinha({ grupo, expandido, onToggleExpand, selecionados, onToggleSelecionado, onToggleSelecionarTodos, loteSelecionadoProcessamento, onToggleLoteProcessamento, podeProcessar, podeConfirmarConferenciaDp, podeExcluirLote, processandoAcao, onVisualizar, onToggleConferidoDp, onVerHistorico, onVerNotaFiscal }) {
  const { lote, status } = grupo
  // Enquanto tiver alguém "Aguardando Reprocessamento" dentro de um lote já Processado, o badge
  // não pode dizer "Processado" liso — dá a entender que está tudo certo. Mostra "Processado
  // Parcialmente" até o último pendente ser recalculado/salvo (some da lista automaticamente).
  const temReprocessamentoPendente = (lote?.funcionarios_liberados_reprocessamento || []).length > 0
  const statusInfo = (status === 'PROCESSADO' && temReprocessamentoPendente)
    ? { label: 'Processado Parcialmente', className: 'bg-amber-50 text-amber-700 border-amber-200' }
    : loteNfPjAberto(grupo)
    ? STATUS_NF_PJ[grupo.etapaNf]
    : STATUS_LOTE_INFO[status] || { label: status || 'Sem lote', className: 'bg-slate-100 text-slate-500 border-slate-200' }
  const selecionadosDoLote = grupo.funcionarios.filter(f => selecionados.has(f.funcionario_id))
  const todosSelecionados = grupo.funcionarios.length > 0 && selecionadosDoLote.length === grupo.funcionarios.length
  // grupo.soVisualizacao: departamento liberado só pra visualização (Grupos de Acesso) — soma-se
  // às Ações já marcadas pro grupo, desligando toda ação neste lote específico.
  // Checkbox por funcionário: lote já conferido (quem processa) ou ainda em Aguardando Gerente
  // (quem processa ou exclui) — marcar o lote marca todos eles.
  const podeSelecionar = !grupo.soVisualizacao && !grupo.semCalculo && !!status && (
    (podeProcessar && status !== 'RASCUNHO') || (status === 'RASCUNHO' && (podeProcessar || podeExcluirLote))
  )
  // Lote selecionável pra qualquer ação da barra de cima (Conferido DP, Pagamento Processado,
  // Processar Selecionados) — cada uma valida o status do lote escolhido antes de agir.
  const podeSelecionarLote = !grupo.soVisualizacao && !grupo.semCalculo && (
    ((podeProcessar || podeConfirmarConferenciaDp) && ['CONFERIDO', 'CONFERIDO_DP', 'PROCESSAMENTO_PARCIAL', 'PROCESSADO'].includes(status)) ||
    (podeExcluirLote && (!status || status === 'RASCUNHO'))
  )
  const podeMarcarRevisado = (podeConfirmarConferenciaDp || podeProcessar) && !!lote && !grupo.soVisualizacao

  return (
    <>
      <tr className={`border-b border-slate-100 align-top transition-colors ${expandido ? 'bg-blue-50/40' : 'hover:bg-slate-50'}`}>
        <td className="pl-4 pr-1 py-2.5 w-8">
          {podeSelecionarLote && (
            <input
              type="checkbox"
              aria-label={`Selecionar lote ${grupo.empresaNome} — ${grupo.setorNome} para processamento`}
              checked={loteSelecionadoProcessamento}
              onChange={onToggleLoteProcessamento}
              className="mt-1 h-3.5 w-3.5 rounded accent-blue-600"
            />
          )}
        </td>
        <td className="px-1 py-2.5 w-8">
          <button
            type="button"
            onClick={onToggleExpand}
            title={expandido ? 'Recolher comissões individuais' : 'Ver comissões individuais deste lote'}
            className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors"
          >
            {expandido ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        </td>
        <td className="px-3 py-2.5">
          <div className="flex flex-col items-start gap-1">
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${statusInfo.className}`}>{statusInfo.label}</span>
            {lote?.rescisao && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap bg-rose-50 text-rose-700 border-rose-200">Rescisão</span>
            )}
            {grupo.soVisualizacao && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap bg-slate-100 text-slate-500 border-slate-200" title="Este departamento está liberado só pra visualização (Grupos de Acesso) — sem botões de ação.">
                Somente Visualização
              </span>
            )}
          </div>
        </td>
        <td className="px-3 py-2.5 font-semibold text-slate-900 whitespace-nowrap">{grupo.empresaNome}</td>
        <td className="px-3 py-2.5 whitespace-nowrap">{grupo.areaNome || '—'}</td>
        <td className="px-3 py-2.5 whitespace-nowrap">
          <button type="button" onClick={onToggleExpand} className="font-semibold text-slate-900 hover:text-blue-600 text-left transition-colors">
            {grupo.setorNome}
          </button>
          {/* Lote da tela Prestadores de Serviços (separado do lote DAF/HONDA do mesmo setor). */}
          {(lote?.prestadores || grupo.prestadores) && (
            <span className="ml-1.5 align-middle px-1.5 py-0.5 rounded-full text-[10px] font-bold border bg-violet-50 text-violet-700 border-violet-200">Prestadores</span>
          )}
          {/* Lote individual (ex: rescisão): só um funcionário, separado do lote do setor. */}
          {lote?.funcionario_id && (
            <div className="text-[11px] text-slate-500 mt-0.5">{lote.funcionario_nome || 'Funcionário'} <span className="text-slate-400">— lote individual</span></div>
          )}
        </td>
        <td className="px-3 py-2.5">{grupo.responsavelNomes.length > 0 ? grupo.responsavelNomes.join(', ') : '—'}</td>
        <td className="px-3 py-2.5">
          <button
            type="button"
            onClick={() => onVerHistorico(grupo)}
            disabled={!lote}
            title={lote ? 'Histórico do lote' : 'Lote ainda não foi criado — sem histórico'}
            className="p-1.5 rounded-md text-slate-500 hover:text-blue-600 hover:bg-blue-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <History className="h-4 w-4" />
          </button>
        </td>
      </tr>
      {expandido && grupo.semCalculo && (
        <tr className="border-b border-slate-200 bg-slate-50/70">
          <td colSpan={COLUNAS_LOTE} className="px-4 py-3 text-xs text-slate-500">
            Ainda sem cálculo salvo neste período — o gerente precisa calcular e salvar em Comissões.
          </td>
        </tr>
      )}
      {expandido && !grupo.semCalculo && (
        <tr className="border-b border-slate-200 bg-slate-50/70">
          <td colSpan={COLUNAS_LOTE} className="px-4 py-3">
            <div className="bg-white rounded-md border border-slate-200 overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[11px] font-semibold uppercase tracking-wider">
                    {podeSelecionar && (
                      <th className="p-3">
                        <input type="checkbox" checked={todosSelecionados} onChange={onToggleSelecionarTodos} className="w-3.5 h-3.5 rounded accent-blue-600" />
                      </th>
                    )}
                    <th className="p-3"></th>
                    {podeMarcarRevisado && <th className="p-3">Revisado</th>}
                    <th className="p-3">Status</th>
                    <th className="p-3">Funcionário</th>
                    <th className="p-3">Cargo</th>
                    <th className="p-3 text-right">Valor Comissão</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                  {grupo.funcionarios.map(f => (
                    <tr key={f.funcionario_id}>
                      {podeSelecionar && (
                        <td className="p-3">
                          <input
                            type="checkbox"
                            checked={selecionados.has(f.funcionario_id)}
                            onChange={() => onToggleSelecionado(f.funcionario_id)}
                            className="w-3.5 h-3.5 rounded accent-blue-600"
                          />
                        </td>
                      )}
                      <td className="p-3">
                        <button onClick={() => onVisualizar(f)} title="Visualizar cálculo"
                          className="p-1.5 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors">
                          <Eye className="h-4 w-4" />
                        </button>
                      </td>
                      {podeMarcarRevisado && (() => {
                        const aguardandoReprocessamento = !!lote?.funcionarios_liberados_reprocessamento?.includes(f.funcionario_id)
                        const revisado = !!lote?.funcionarios_conferidos_dp?.includes(f.funcionario_id)
                        return (
                          <td className="p-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => !aguardandoReprocessamento && onToggleConferidoDp(grupo.loteId, f.funcionario_id)}
                              disabled={aguardandoReprocessamento}
                              title={aguardandoReprocessamento ? 'Aguardando Reprocessamento — recalcule e salve em Cálculo de Comissões DAF antes de revisar' : revisado ? 'Revisado — clique pra desmarcar' : 'Marcar como revisado'}
                              className="p-1 rounded-md hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent transition-colors"
                            >
                              {revisado
                                ? <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                                : <Circle className="h-4 w-4 text-slate-300" />}
                            </button>
                            {/* Prestador PJ: Nota Fiscal (emissão + notas anexadas pelo PJ). */}
                            {grupo.pj && ['CONFERIDO_DP', 'PROCESSAMENTO_PARCIAL', 'PROCESSADO'].includes(status) && (
                              <button type="button" onClick={() => onVerNotaFiscal(grupo, f)}
                                title="Nota Fiscal — emissão e notas anexadas pelo prestador"
                                className={`ml-1 p-1 rounded-md border transition-colors ${['enviada', 'recebida'].includes(f.etapaNf) ? 'border-teal-300 bg-teal-50 text-teal-700 hover:bg-teal-100' : 'border-slate-200 text-slate-400 hover:text-blue-600 hover:bg-blue-50'}`}>
                                <Receipt className="h-4 w-4" />
                              </button>
                            )}
                          </td>
                        )
                      })()}
                      <td className="p-3">
                        {(() => {
                          // Status de cada funcionário: o do lote só vale pra quem ainda não foi
                          // processado — num processamento parcial, quem já saiu fica "Processado"
                          // e o restante "Aguardando Processamento".
                          const info = lote?.funcionarios_liberados_reprocessamento?.includes(f.funcionario_id)
                            ? { label: 'Aguardando Reprocessamento', className: 'bg-amber-100 text-amber-700 border-amber-200' }
                            : lote?.funcionarios_processados?.includes(f.funcionario_id)
                              ? { label: 'Processado', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
                              : (status === 'PROCESSAMENTO_PARCIAL' || status === 'CONFERIDO_DP')
                                ? (grupo.pj ? STATUS_NF_PJ[f.etapaNf] : { label: 'Aguardando Processamento', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' })
                                : statusInfo
                          return (
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${info.className}`}>
                              {info.label}
                            </span>
                          )
                        })()}
                      </td>
                      <td className="p-3 font-bold text-slate-900 whitespace-nowrap">{f.funcionarioNome}</td>
                      <td className="p-3 whitespace-nowrap">
                        {f.cargoCodigo && <span className="font-mono text-[10px] text-slate-400 mr-1">{f.cargoCodigo}</span>}
                        {f.cargoNome}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-emerald-700">{fmtBRL(f.valorComissaoTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

export default function HistoricoComissoes() {
  const { user, userNome, userNomeCompleto, hasAction, comissaoEscopoEfetivo, comissaoNivelSetorEfetivo } = useAuth()
  const podeConfirmarConferenciaDp = hasAction('processamento-comissoes', 'confirmar_conferencia')
  const podeProcessar = hasAction('processamento-comissoes', 'processar')
  const podeExcluirLote = hasAction('processamento-comissoes', 'excluir')
  const podeConfigurarInicio = hasAction('processamento-comissoes', 'configurar_inicio')
  // Quem fez a ação (calculou/conferiu/processou/importou): nome do usuário; e-mail só se não tiver nome.
  const usuarioLabel = userNomeCompleto || userNome || user?.email || 'desconhecido'
  const anoAtual = new Date().getFullYear()
  const ANOS = useMemo(() => Array.from({ length: 6 }, (_, i) => String(anoAtual - i)), [anoAtual])

  // Vem pré-selecionado com o mês anterior — é o mês recém-fechado que o DP/RH normalmente está
  // processando, mesmo padrão já usado como período padrão em Cálculo de Comissões.
  const mesAnterior = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)
  const [ano, setAno] = useState(String(mesAnterior.getFullYear()))
  const [mes, setMes] = useState(String(mesAnterior.getMonth() + 1).padStart(2, '0'))

  const [carregandoBase, setCarregandoBase] = useState(true)
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState(null)

  const [buscando, setBuscando] = useState(false)
  const [jaBuscou, setJaBuscou] = useState(false)
  const [periodoBuscado, setPeriodoBuscado] = useState(null) // yyyy-mm-01 do último Visualizar
  const [configInicio, setConfigInicio] = useState(null) // engrenagem: { [empresa_id]: 'yyyy-mm' } em edição
  const [salvandoInicio, setSalvandoInicio] = useState(false)
  const [resultados, setResultados] = useState([])
  const [detalheAberto, setDetalheAberto] = useState(null)
  const [historicoAberto, setHistoricoAberto] = useState(null) // { grupo, itens: null | [] }
  const abrirHistoricoLote = async (grupo) => {
    if (!grupo.lote) return
    setHistoricoAberto({ grupo, itens: null })
    try {
      const itens = await apiService.getHistoricoLote(grupo.lote.id)
      setHistoricoAberto({ grupo, itens })
    } catch (err) {
      setErro(err.message || String(err))
      setHistoricoAberto(null)
    }
  }
  // Mesma calculadora de Cálculo de Comissões, lendo o detalhe_calculo já salvo (não recalcula
  // nada aqui) — regraModal = "Regra da Comissão" (políticas com faixa), colunaModal = Venda/
  // Devolução (políticas sem faixa, quando a Base tem Coluna Tipo de Movimento ou soma 2+ colunas).
  const [regraModal, setRegraModal] = useState(null)
  const [variaveisModal, setVariaveisModal] = useState(null)
  // Visualizar de prestador PJ: aba "Detalhe do Cálculo" (padrão) ou "Nota Fiscal".
  const [abaDetalhe, setAbaDetalhe] = useState('calculo')
  // Anexos PJ (pj_anexos) dos meses na tela: Notas Fiscais e documentos exigidos pelas Regras PJ.
  const [anexosPj, setAnexosPj] = useState([])
  const [docsExigidos, setDocsExigidos] = useState([]) // menu Documentos PJ
  const [verAnexos, setVerAnexos] = useState(null) // { anexos, titulo, subtitulo } abertos na tela de visualização
  const [nfEmissao, setNfEmissao] = useState(null) // { loteId, funcionarioId } — janela Nota Fiscal do PJ (botão ao lado do Revisado)
  const [gerandoNfPdf, setGerandoNfPdf] = useState(false) // linha "Variáveis" (Regra PJ) aberta no Visualizar
  const [colunaModal, setColunaModal] = useState(null)
  const [lotesMap, setLotesMap] = useState({})
  const [selecionados, setSelecionados] = useState(new Set())
  const [lotesSelecionadosProcessamento, setLotesSelecionadosProcessamento] = useState(new Set())
  const [lotesExpandidos, setLotesExpandidos] = useState(new Set())
  const [filtroStatusLote, setFiltroStatusLote] = useState('')
  const [processandoAcao, setProcessandoAcao] = useState(null)

  const [filtroEmpresa, setFiltroEmpresa] = useState('')
  const [filtroArea, setFiltroArea] = useState('')
  const [filtroSetor, setFiltroSetor] = useState('')
  const [filtroResponsavel, setFiltroResponsavel] = useState('')

  useEffect(() => {
    (async () => {
      setCarregandoBase(true)
      setErro(null)
      try {
        const [funcionarios, empresas, cargos, departamentos, setores, politicas, ferias, rubricas, tiposProcesso] = await Promise.all([
          apiService.getFuncionarios(),
          apiService.getEmpresas(),
          apiService.getCargos(),
          apiService.getDepartamentos(),
          apiService.getSetores(),
          apiService.getPoliticaComissao(),
          apiService.getFerias(),
          apiService.getRubricas(),
          apiService.getTiposProcesso(),
        ])
        setDados({ funcionarios, empresas, cargos, departamentos, setores, politicas, ferias, rubricas, tiposProcesso })
      } catch (err) {
        setErro(err.message || String(err))
      } finally {
        setCarregandoBase(false)
      }
    })()
  }, [])

  // Setores marcados como "Responsável" em Grupos de Acesso — { [setor_id]: { [empresa_id]: [nomes] } }.
  const [responsaveisPorSetor, setResponsaveisPorSetor] = useState({})
  useEffect(() => {
    apiService.getResponsaveisComissaoSetores().then(setResponsaveisPorSetor).catch(() => setResponsaveisPorSetor({}))
  }, [])

  const mapas = useMemo(() => {
    if (!dados) return null
    const { funcionarios, empresas, cargos, departamentos, setores, politicas } = dados
    return {
      funcionariosMap: Object.fromEntries(funcionarios.map(f => [f.id, f])),
      empresasMap: Object.fromEntries(empresas.map(e => [e.id, e])),
      cargosMap: Object.fromEntries(cargos.map(c => [c.id, c])),
      departamentosMap: Object.fromEntries(departamentos.map(d => [d.id, d])),
      setoresMap: Object.fromEntries(setores.map(s => [s.id, s])),
      politicasMap: Object.fromEntries(politicas.map(p => [p.id, p])),
      rubricasPorCodigo: Object.fromEntries((dados.rubricas || []).map(r => [r.codigo, r])),
      tiposProcessoPorCodigo: Object.fromEntries((dados.tiposProcesso || []).map(t => [t.codigo, t])),
    }
  }, [dados])

  // Opções dos filtros vêm dos cadastros completos (não dependem de já ter buscado um período),
  // pra dar pra pré-filtrar antes de clicar em Visualizar.
  const empresasUnicas = useMemo(() => juntaUnicos((dados?.empresas || [])
    .filter(e => empresaProcessaComissao(e) && AGRUPAMENTOS_COMISSAO.includes(e.agrupamento_nome) && empresaNoEscopoComissao(e.id, comissaoEscopoEfetivo))
    .map(e => e.empresa_fantasia || e.nome_empresa)), [dados, comissaoEscopoEfetivo])
  const setoresUnicas = useMemo(() => juntaUnicos((dados?.setores || []).map(s => s.nome_setor)), [dados])
  const areasUnicas = useMemo(() => juntaUnicos((dados?.departamentos || []).map(d => d.area)), [dados])
  const responsaveisUnicos = useMemo(() => juntaUnicos(
    Object.values(responsaveisPorSetor || {}).flatMap(porEmpresa => Object.values(porEmpresa || {}).flat())
  ), [responsaveisPorSetor])

  // Férias importadas, indexadas por código do empregado + CNPJ da empresa — mesmo padrão de
  // Cálculo de Comissões, usado no Detalhe do Cálculo pra mostrar o período de férias de quem
  // esteve de férias durante o cálculo (já não fica mais escondido/excluído da tabela).
  const feriasPorCodigo = useMemo(() => {
    const mapa = new Map()
    for (const f of dados?.ferias || []) {
      if (f.codigo_empregado == null) continue
      const chave = `${f.codigo_empregado}|${soDigitos(f.cnpj_empresa)}`
      if (!mapa.has(chave)) mapa.set(chave, [])
      mapa.get(chave).push(f)
    }
    return mapa
  }, [dados])
  const feriasNoPeriodo = (func, empresa, ini, fim) => {
    if (!func?.codigo_funcionario) return []
    const cnpj = soDigitos(empresa?.cnpj)
    if (!cnpj) return []
    const chave = `${parseInt(func.codigo_funcionario, 10)}|${cnpj}`
    const lista = feriasPorCodigo.get(chave) || []
    return lista.filter(f => f.inicio_gozo && f.fim_gozo && f.inicio_gozo <= fim && f.fim_gozo >= ini)
  }

  const periodoFim = useMemo(() => {
    const ultimoDia = new Date(Number(ano), Number(mes), 0).getDate()
    return `${ano}-${mes}-${String(ultimoDia).padStart(2, '0')}`
  }, [ano, mes])
  const periodoInicio = `${ano}-${mes}-01`

  const mudarMes = (delta) => {
    const data = new Date(Number(ano), Number(mes) - 1 + delta, 1)
    setAno(String(data.getFullYear()))
    setMes(String(data.getMonth() + 1).padStart(2, '0'))
  }

  // Engrenagem — Início das comissões no portal, por empresa (dim_empresas.comissao_inicio).
  const empresasConfigInicio = useMemo(() => (dados?.empresas || [])
    .filter(e => empresaProcessaComissao(e) && AGRUPAMENTOS_COMISSAO.includes(e.agrupamento_nome) && empresaNoEscopoComissao(e.id, comissaoEscopoEfetivo))
    .sort((a, b) => (a.empresa_fantasia || a.nome_empresa || '').localeCompare(b.empresa_fantasia || b.nome_empresa || '', 'pt-BR')),
  [dados, comissaoEscopoEfetivo])
  const abrirConfigInicio = () => setConfigInicio(Object.fromEntries(empresasConfigInicio.map(e => [e.id, (e.comissao_inicio || '').slice(0, 7)])))
  const salvarConfigInicio = async () => {
    setSalvandoInicio(true)
    try {
      const alteradas = empresasConfigInicio.filter(e => (configInicio[e.id] || '') !== (e.comissao_inicio || '').slice(0, 7))
      for (const e of alteradas) {
        const v = configInicio[e.id]
        await apiService.updateEmpresaComissaoInicio(e.id, v ? v + '-01' : null)
      }
      const porId = new Map(alteradas.map(e => [e.id, configInicio[e.id] ? configInicio[e.id] + '-01' : null]))
      setDados(d => ({ ...d, empresas: d.empresas.map(e => porId.has(e.id) ? { ...e, comissao_inicio: porId.get(e.id) } : e) }))
      setConfigInicio(null)
    } catch (err) {
      alert('Erro ao salvar o início das comissões: ' + (err.message || err))
    } finally {
      setSalvandoInicio(false)
    }
  }

  const handleVisualizar = async () => {
    if (!mapas) return
    setBuscando(true)
    setErro(null)
    setJaBuscou(true)
    setPeriodoBuscado(periodoInicio)
    try {
      const salvos = await apiService.getComissoesCalculadas(periodoInicio, periodoFim)
      const { funcionariosMap, empresasMap, cargosMap, departamentosMap, setoresMap, politicasMap } = mapas
      const enriquecidos = salvos.map(s => {
        const func = funcionariosMap[s.funcionario_id] || null
        const empresa = func ? empresasMap[func.empresa_id] : null
        const cargo = func ? cargosMap[func.cargo_id] : null
        const politica = politicasMap[s.politica_id] || null
        return {
          ...s,
          func,
          empresa,
          cargo,
          politica,
          funcionarioNome: func?.nome_funcionario || s.funcionario?.nome_funcionario || '-',
          empresaNome: empresa?.empresa_fantasia || empresa?.nome_empresa || '-',
          cargoNome: cargo?.nome_cargo || '-',
          cargoCodigo: cargo?.codigo_cargo || null,
          agrupamentoCargoNome: cargo?.nome_agrupamento_cargo || null,
          empresaId: func?.empresa_id || null,
          departamentoIds: func?.departamento_ids || [],
          setorIds: func?.setor_ids || [],
          agrupamentoCargoId: cargo?.agrupamento_id || null,
          departamentoNomes: (func?.departamento_ids || []).map(id => departamentosMap[id]?.nome_departamento).filter(Boolean),
          setorNomes: (func?.setor_ids || []).map(id => setoresMap[id]?.nome_setor).filter(Boolean),
          areaNomes: [...new Set((func?.departamento_ids || []).map(id => departamentosMap[id]?.area).filter(Boolean))],
          comissaoDescricao: politica?.descricao_comissao || '-',
        }
      })
      // Restrição de acesso do grupo (mesma regra de CalculoComissoes.jsx) — registros
      // salvos fora do escopo do usuário não aparecem no histórico.
      // Política "Somente cálculo": calculada e salva nas telas de Comissões, mas fora do Processamento (e do TXT).
      setResultados(enriquecidos.filter(r => passaEscopoComissao(r, comissaoEscopoEfetivo) && !r.politica?.somente_calculo))
      setSelecionados(new Set())
      setLotesSelecionadosProcessamento(new Set())
      setLotesExpandidos(new Set())
    } catch (err) {
      setErro(err.message || String(err))
    } finally {
      setBuscando(false)
    }
  }

  // Lotes distintos dos resultados visíveis — usados pra saber o status (Rascunho/Conferido/
  // Conferido DP/Processado) de cada card e habilitar os botões de ação certos.
  const loteIdsResultados = useMemo(() => [...new Set(resultados.map(r => r.lote_id).filter(Boolean))], [resultados])
  useEffect(() => {
    if (loteIdsResultados.length === 0) { setLotesMap({}); return }
    let cancelado = false
    apiService.getLotesPorIds(loteIdsResultados)
      .then(lotes => { if (!cancelado) setLotesMap(Object.fromEntries(lotes.map(l => [l.id, l]))) })
      .catch(() => { if (!cancelado) setLotesMap({}) })
    return () => { cancelado = true }
  }, [loteIdsResultados])

  const periodosResultados = useMemo(() => [...new Set(resultados.map(r => (r.periodo_inicio || '').slice(0, 7)).filter(Boolean))].sort().join(','), [resultados])
  const carregarAnexosPj = async () => {
    if (!periodosResultados) { setAnexosPj([]); return }
    try {
      setAnexosPj(await apiService.getPjAnexos({ periodos: periodosResultados.split(',') }))
    } catch {
      setAnexosPj([])
    }
  }
  useEffect(() => { carregarAnexosPj() }, [periodosResultados]) // eslint-disable-line react-hooks/exhaustive-deps
  // Envio da Nota Fiscal de cada PJ (pj_nf_envios) — Receber / Devolver.
  const [enviosNf, setEnviosNf] = useState([])
  const carregarEnviosNf = async () => {
    if (loteIdsResultados.length === 0) { setEnviosNf([]); return }
    try {
      setEnviosNf(await apiService.getPjNfEnvios({ loteIds: loteIdsResultados }))
    } catch {
      setEnviosNf([])
    }
  }
  useEffect(() => { carregarEnviosNf() }, [loteIdsResultados]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    apiService.getPjDocumentosExigidos().then(setDocsExigidos).catch(() => setDocsExigidos([]))
  }, [])

  const resultadosFiltrados = useMemo(() => resultados.filter(r => !filtroEmpresa || r.empresaNome === filtroEmpresa), [resultados, filtroEmpresa])

  // Agrupa os resultados por LOTE e, dentro de cada lote, por funcionário — a tela é organizada
  // por lote (card expansível), então essa é a estrutura principal de renderização. Valor Base e
  // Valor Comissão continuam somados por funcionário (múltiplas políticas viram uma linha só);
  // "Visualizar" mostra o detalhamento de cada linha que compõe o total.
  const lotesAgrupados = useMemo(() => {
    const porLote = new Map() // loteId (ou 'sem-lote') -> { loteId, lote, funcionariosMap }
    for (const r of resultadosFiltrados) {
      const loteId = r.lote_id || 'sem-lote'
      if (!porLote.has(loteId)) porLote.set(loteId, { loteId, lote: r.lote_id ? lotesMap[r.lote_id] : null, funcionariosMap: new Map() })
      const grupo = porLote.get(loteId)
      if (!grupo.funcionariosMap.has(r.funcionario_id)) grupo.funcionariosMap.set(r.funcionario_id, [])
      grupo.funcionariosMap.get(r.funcionario_id).push(r)
    }
    // O registro já passou pelo escopo pelo setor do funcionário, mas o lote pode ser de outro
    // setor dele (funcionário em 2 setores) — lote de setor fora do escopo não aparece.
    const escopoSetor = comissaoEscopoEfetivo?.setor
    const lotePermitido = (g) => !escopoSetor || escopoSetor.modo !== 'INDIVIDUAL' || !g.lote?.setor_id || escopoSetor.valores.has(g.lote.setor_id)
    const comLote = [...porLote.values()].filter(lotePermitido).map(g => {
      const funcionarios = [...g.funcionariosMap.entries()].map(([funcionario_id, registrosLote]) => {
        const registros = [...registrosLote].sort((a, b) => compararCodigoPolitica(a.politica, b.politica)
          || (a.periodo_inicio || '').localeCompare(b.periodo_inicio || ''))
        const base = registros[0]
        const envioNf = enviosNf.find(e => e.lote_id === g.loteId && e.funcionario_id === funcionario_id) || null
        return {
          funcionario_id,
          envioNf,
          etapaNf: etapaNfPj(g.lote, funcionario_id, envioNf),
          funcionarioNome: base.funcionarioNome,
          empresaNome: base.empresaNome,
          cargoNome: base.cargoNome,
          cargoCodigo: base.cargoCodigo,
          lote_id: base.lote_id,
          registros,
          valorComissaoTotal: registros.reduce((acc, r) => acc + (r.valor_comissao || 0), 0),
          calculadoEmMax: registros.reduce((max, r) => (!max || r.calculado_em > max) ? r.calculado_em : max, null),
        }
      }).sort((a, b) => a.funcionarioNome.localeCompare(b.funcionarioNome, 'pt-BR'))
      // Nome de Empresa/Setor salvo no lote é um retrato do momento em que ele foi criado — se o
      // cadastro for renomeado depois (ex: Setores), o lote antigo continuaria com o nome velho.
      // Resolve pelo id (cadastro atual) primeiro, e só cai pro nome salvo no lote como fallback
      // (lote legado sem id, ou cadastro excluído desde então).
      const empresaCadastro = g.lote?.empresa_id ? mapas?.empresasMap[g.lote.empresa_id] : null
      const setorCadastro = g.lote?.setor_id ? mapas?.setoresMap[g.lote.setor_id] : null
      return {
        loteId: g.loteId,
        lote: g.lote,
        status: g.lote?.status || null,
        // Lote de prestadores PJ: não gera TXT — depois do Conferido DP fica "Aguardando Nota Fiscal"
        // (o próprio PJ vê a Nota Fiscal em Minha Nota Fiscal) e não entra no Processar.
        pj: funcionarios.length > 0 && funcionarios.every(f => f.registros.some(r => r.politica?.prestacao_pj)),
        // Algum PJ com nota enviada e ainda não recebida → o lote fica "Receber Nota Fiscal".
        etapaNf: funcionarios.some(f => f.etapaNf === 'enviada') ? 'enviada' : 'aguardando',
        empresaNome: (empresaCadastro?.empresa_fantasia || empresaCadastro?.nome_empresa) || g.lote?.empresa_nome || funcionarios[0]?.empresaNome || 'Empresa',
        setorNome: setorCadastro?.nome_setor || g.lote?.setor_nome || 'Sem setor',
        // Área = área do departamento "pai" do setor (cadastro atual); lote legado sem setor cai
        // no departamento salvo no próprio lote.
        areaNome: mapas?.departamentosMap[setorCadastro?.departamento_id || g.lote?.departamento_id]?.area || null,
        // Nível de acesso extra por Setor (Grupos de Acesso) — "Visualizar" desliga os
        // botões de ação deste lote, mesmo com a Ação marcada pro grupo (soma-se às Ações).
        soVisualizacao: setorSoVisualizacao(g.lote?.setor_id, comissaoNivelSetorEfetivo),
        responsavelNomes: (g.lote?.setor_id && g.lote?.empresa_id && responsaveisPorSetor[g.lote.setor_id]?.[g.lote.empresa_id]) || [],
        funcionarios,
      }
    })

    // Empresa × Setor que aparecem nas telas Comissões - DAF / HONDA (funcionário ativo com
    // política configurada, dentro do escopo do usuário) mas ainda sem cálculo salvo no período —
    // entram como "Aguardando Gerente", sem lote e sem ação, só pra mostrar a pendência.
    const pendentes = []
    if (jaBuscou && dados && mapas) {
      // Comparado por empresa + NOME do setor, igual às abas da tela de Cálculo: setores de mesmo
      // nome em departamentos diferentes (ex: "Geral" de GERAL e de PÓS-VENDAS) viram uma aba e um
      // lote só lá.
      // Prestadores de Serviços x DAF/HONDA têm lotes separados: a chave inclui a tela (lote.prestadores).
      const jaTem = new Set(comLote.filter(g => g.lote?.empresa_id && !g.lote?.funcionario_id).map(g => `${g.lote.empresa_id}|${g.setorNome}|${!!g.lote.prestadores}`))
      const vistos = new Set()
      for (const func of dados.funcionarios) {
        if (!funcionarioAtivoComissao(func)) continue
        const empresa = mapas.empresasMap[func.empresa_id]
        if (!empresaProcessaComissao(empresa) || !AGRUPAMENTOS_COMISSAO.includes(empresa.agrupamento_nome)) continue
        const cargo = mapas.cargosMap[func.cargo_id]
        const areaNomes = [...new Set((func.departamento_ids || []).map(id => mapas.departamentosMap[id]?.area).filter(Boolean))]
        if (!passaEscopoComissao({ empresaId: func.empresa_id, areaNomes, departamentoIds: func.departamento_ids, setorIds: func.setor_ids, agrupamentoCargoId: cargo?.agrupamento_id }, comissaoEscopoEfetivo)) continue
        if (!resolvePoliticas(func, dados.politicas, mapas.empresasMap).some(p => politicaConfigurada(p) && !p.somente_calculo)) continue
        // Início das comissões no portal (engrenagem) é o ponto de partida: empresa sem data ou mês
        // antes dela não mostra pendência.
        if (!empresa.comissao_inicio || !periodoBuscado || periodoBuscado < empresa.comissao_inicio) continue
        const empresaNome = empresa.empresa_fantasia || empresa.nome_empresa
        if (filtroEmpresa && empresaNome !== filtroEmpresa) continue
        // Tela de origem: cargo PJ ou empresa de Outras Caiobá = Prestadores de Serviços.
        const telaPrestadores = cargo?.tipo_contratacao === 'PJ' || empresa.agrupamento_nome === 'Outras Caiobá'
        for (const setorId of func.setor_ids || []) {
          const setor = mapas.setoresMap[setorId]
          if (!setor || setor.ativo === false) continue
          const chave = `${empresa.id}|${setor.nome_setor}|${telaPrestadores}`
          if (jaTem.has(chave) || vistos.has(chave)) continue
          const depto = mapas.departamentosMap[setor.departamento_id]
          if (escopoSetor?.modo === 'INDIVIDUAL' && !escopoSetor.valores.has(setorId)) continue
          vistos.add(chave)
          pendentes.push({
            loteId: `pendente-${chave}`,
            lote: null,
            status: 'RASCUNHO',
            semCalculo: true,
            prestadores: telaPrestadores,
            empresaNome,
            setorNome: setor.nome_setor,
            areaNome: depto?.area || null,
            soVisualizacao: setorSoVisualizacao(setorId, comissaoNivelSetorEfetivo),
            responsavelNomes: responsaveisPorSetor[setorId]?.[empresa.id] || [],
            funcionarios: [],
          })
        }
      }
    }

    // Área, Setor e Responsável filtram pelo próprio lote (as colunas da tabela).
    return [...comLote, ...pendentes]
      .filter(g => (!filtroArea || g.areaNome === filtroArea)
        && (!filtroSetor || g.setorNome === filtroSetor)
        && (!filtroResponsavel || g.responsavelNomes.includes(filtroResponsavel)))
      .sort((a, b) => (a.empresaNome + a.setorNome).localeCompare(b.empresaNome + b.setorNome, 'pt-BR'))
  }, [resultadosFiltrados, lotesMap, mapas, dados, enviosNf, jaBuscou, comissaoNivelSetorEfetivo, responsaveisPorSetor, comissaoEscopoEfetivo,
    filtroEmpresa, filtroArea, filtroSetor, filtroResponsavel, periodoBuscado])

  const lotesVisiveis = useMemo(() => (
    filtroStatusLote ? lotesAgrupados.filter(l => statusDoChip(l) === filtroStatusLote) : lotesAgrupados
  ), [lotesAgrupados, filtroStatusLote])

  // Lote único marcado (checkbox) — alimenta Conferido DP e Pagamento Processado da barra.
  const lotesMarcados = useMemo(() => lotesAgrupados.filter(g => lotesSelecionadosProcessamento.has(g.loteId)), [lotesAgrupados, lotesSelecionadosProcessamento])
  const loteUnicoSelecionado = lotesMarcados.length === 1 ? lotesMarcados[0] : null
  const temLoteElegivelProcessamento = lotesMarcados.some(g => ['CONFERIDO_DP', 'PROCESSAMENTO_PARCIAL'].includes(g.status) && !g.soVisualizacao && !g.pj)
  // Mesmo critério de handleProcessarSelecionados: funcionário marcado precisa estar revisado, sem
  // reprocessamento pendente e ainda não processado.
  const temFuncionarioElegivelProcessamento = lotesAgrupados.some(g => ['CONFERIDO_DP', 'PROCESSAMENTO_PARCIAL'].includes(g.status) && !g.soVisualizacao && !g.pj
    && g.funcionarios.some(f => selecionados.has(f.funcionario_id)
      && !!g.lote?.funcionarios_conferidos_dp?.includes(f.funcionario_id)
      && !g.lote?.funcionarios_liberados_reprocessamento?.includes(f.funcionario_id)
      && !g.lote?.funcionarios_processados?.includes(f.funcionario_id)))
  const temAlgoElegivelProcessamento = temLoteElegivelProcessamento || temFuncionarioElegivelProcessamento
  // Ações por funcionário (Baixar Selecionados / Reprocessar): o lote é o dos funcionários marcados,
  // mesmo sem marcar o checkbox do lote — só vale quando todos os marcados estão no mesmo lote.
  const lotesComFuncionarioMarcado = lotesAgrupados.filter(g => g.funcionarios.some(f => selecionados.has(f.funcionario_id)))
  const grupoFuncionarios = lotesComFuncionarioMarcado.length === 1 ? lotesComFuncionarioMarcado[0] : null
  // Lote dos botões de lote (Conferido DP / Pagamento Processado): o marcado no checkbox, ou o dos
  // funcionários marcados quando todos eles estão no mesmo lote.
  const grupoAcaoLote = loteUnicoSelecionado ?? grupoFuncionarios
  // Alvos de Exportar e Voltar Processamento (aceitam vários lotes): em cada lote, os funcionários
  // marcados; sem nenhum marcado nele, o lote inteiro quando o checkbox do lote está marcado.
  const alvos = lotesAgrupados.map(g => {
    const marcados = g.funcionarios.filter(f => selecionados.has(f.funcionario_id))
    // Todos marcados (ex: marcou o lote) vale como o lote inteiro.
    if (marcados.length > 0) return { grupo: g, funcionarios: marcados, loteInteiro: marcados.length === g.funcionarios.length }
    if (lotesSelecionadosProcessamento.has(g.loteId)) return { grupo: g, funcionarios: g.funcionarios, loteInteiro: true }
    return null
  }).filter(Boolean)
  // Seleção com lotes de CNPJs diferentes não libera nenhuma ação da barra.
  const cnpjDoLote = (g) => soDigitos(mapas?.empresasMap[g.lote?.empresa_id]?.cnpj) || g.lote?.empresa_id || g.empresaNome
  const selecaoMesmoCnpj = new Set(alvos.map(a => cnpjDoLote(a.grupo))).size <= 1
  const processadoNoLote = (g, f) => !!g.lote?.funcionarios_processados?.includes(f.funcionario_id)
  const alvosVoltar = alvos
    .map(a => ({ ...a, ids: a.funcionarios.filter(f => processadoNoLote(a.grupo, f)).map(f => f.funcionario_id) }))
    .filter(a => a.ids.length > 0 && !a.grupo.soVisualizacao)
  const podeVoltarProcessamento = podeProcessar && alvosVoltar.length > 0
  const handleVoltarProcessamento = async () => {
    const quantidade = alvosVoltar.reduce((soma, a) => soma + a.ids.length, 0)
    if (!await confirmar(`Desfazer o pagamento processado de ${quantidade} funcionário(s)${alvosVoltar.length > 1 ? ` em ${alvosVoltar.length} lotes` : ''}? Eles voltam a Aguardando Processamento.`)) return
    setProcessandoAcao('desprocessar')
    setErro(null)
    try {
      for (const a of alvosVoltar) {
        await apiService.desprocessarLote(a.grupo.lote.id, a.ids, usuarioLabel)
      }
      setSelecionados(new Set())
      setLotesSelecionadosProcessamento(new Set())
      await handleVisualizar()
    } catch (err) {
      setErro(err.message || String(err))
    } finally {
      setProcessandoAcao(null)
    }
  }
  // PJs marcados com Nota Fiscal enviada (Minha Nota Fiscal) e ainda não recebida — Confirmar
  // recebimento (vira Processado, sem TXT) ou Devolver ao prestador.
  const alvosNfPj = alvos
    .filter(a => podeProcessar && loteNfPjAberto(a.grupo) && !a.grupo.soVisualizacao)
    .map(a => ({ ...a, ids: a.funcionarios.filter(f => f.etapaNf === 'enviada').map(f => f.funcionario_id) }))
    .filter(a => a.ids.length > 0)
  const qtdNfPj = alvosNfPj.reduce((soma, a) => soma + a.ids.length, 0)
  // lista: [{ grupo, ids }] — padrão = PJs marcados; a janela da Nota Fiscal passa um só.
  const handleConfirmarRecebimentoNf = async (lista = alvosNfPj) => {
    const qtd = lista.reduce((soma, a) => soma + a.ids.length, 0)
    if (qtd === 0) return
    if (!await confirmar(`Confirmar o recebimento da Nota Fiscal de ${qtd} prestador(es)? Eles ficam como Processado (para o PJ: Nota Fiscal Recebida).`)) return
    setProcessandoAcao('receber-nf')
    setErro(null)
    try {
      for (const a of lista) {
        const todosIds = [...new Set(resultados.filter(r => r.lote_id === a.grupo.loteId).map(r => r.funcionario_id))]
        await apiService.confirmarRecebimentoNfPj(a.grupo.lote.id, usuarioLabel, a.ids, todosIds)
      }
      setSelecionados(new Set())
      setLotesSelecionadosProcessamento(new Set())
      await handleVisualizar()
      await carregarEnviosNf()
    } catch (err) {
      setErro(err.message || String(err))
    } finally {
      setProcessandoAcao(null)
    }
  }
  const handleDevolverNf = async (lista = alvosNfPj) => {
    const qtd = lista.reduce((soma, a) => soma + a.ids.length, 0)
    if (qtd === 0) return
    const motivo = await solicitarTexto(`Devolver a Nota Fiscal de ${qtd} prestador(es)? Informe o motivo (o PJ vê em Minha Nota Fiscal):`)
    if (motivo === null) return
    if (!motivo.trim()) { setErro('Informe o motivo da devolução.'); return }
    setProcessandoAcao('devolver-nf')
    setErro(null)
    try {
      for (const a of lista) await apiService.devolverNfPj(a.grupo.lote.id, a.ids, motivo.trim(), usuarioLabel)
      setSelecionados(new Set())
      setLotesSelecionadosProcessamento(new Set())
      await carregarEnviosNf()
    } catch (err) {
      setErro(err.message || String(err))
    } finally {
      setProcessandoAcao(null)
    }
  }
  const grupoAcaoRevisado = !!grupoAcaoLote && grupoAcaoLote.funcionarios.length > 0
    && grupoAcaoLote.funcionarios.every(f => grupoAcaoLote.lote?.funcionarios_conferidos_dp?.includes(f.funcionario_id))
  // Exportar: todos os alvos revisados e sem reprocessamento pendente. TXT só quando já processados.
  const podeExportar = podeProcessar && alvos.length > 0 && alvos.every(({ grupo, funcionarios }) =>
    ['CONFERIDO_DP', 'PROCESSAMENTO_PARCIAL', 'PROCESSADO'].includes(grupo.status) && !grupo.soVisualizacao && funcionarios.length > 0
    && funcionarios.every(f => !!grupo.lote?.funcionarios_conferidos_dp?.includes(f.funcionario_id)
      && !grupo.lote?.funcionarios_liberados_reprocessamento?.includes(f.funcionario_id)))
  const podeExportarTxt = podeExportar && alvos.every(({ grupo, funcionarios }) => funcionarios.every(f => processadoNoLote(grupo, f)))
  // Reprocessar: todos os lotes/funcionários selecionados que já passaram do Gerente e ainda não
  // foram processados (os processados voltam pelo Voltar Processamento).
  const alvosReprocessar = alvos.filter(a => podeProcessar && !!a.grupo.lote && !!a.grupo.status && a.grupo.status !== 'RASCUNHO'
    && !a.grupo.soVisualizacao && a.funcionarios.length > 0 && !a.funcionarios.every(f => processadoNoLote(a.grupo, f)))
  // Excluir: todos os lotes marcados ainda em Aguardando Gerente (Rascunho) ou sem lote.
  const lotesParaExcluir = lotesMarcados.filter(g => podeExcluirLote && (!g.status || g.status === 'RASCUNHO') && !g.soVisualizacao && !g.semCalculo)


  const mesLabel = MESES.find(m => m.v === mes)?.label || mes

  const toggleExpandirLote = (loteId) => {
    setLotesExpandidos(prev => {
      const novo = new Set(prev)
      if (novo.has(loteId)) novo.delete(loteId)
      else novo.add(loteId)
      return novo
    })
  }

  // ── Seleção (por lote) pra Autorizar Reprocessamento ────────────────────────────────────
  const toggleSelecionado = (funcionarioId) => {
    setSelecionados(prev => {
      const novo = new Set(prev)
      if (novo.has(funcionarioId)) novo.delete(funcionarioId)
      else novo.add(funcionarioId)
      return novo
    })
  }
  const toggleSelecionarTodosDoLote = (grupo) => {
    setSelecionados(prev => {
      const novo = new Set(prev)
      const todos = grupo.funcionarios.length > 0 && grupo.funcionarios.every(f => novo.has(f.funcionario_id))
      grupo.funcionarios.forEach(f => { if (todos) novo.delete(f.funcionario_id); else novo.add(f.funcionario_id) })
      return novo
    })
  }
  // Marcar o lote marca junto todos os funcionários dele (e desmarcar desmarca) — só onde os
  // funcionários têm checkbox (lote já conferido, fora de Somente Visualização).
  const toggleSelecionarLoteProcessamento = (grupo) => {
    const marcando = !lotesSelecionadosProcessamento.has(grupo.loteId)
    setLotesSelecionadosProcessamento(prev => {
      const proximo = new Set(prev)
      if (marcando) proximo.add(grupo.loteId)
      else proximo.delete(grupo.loteId)
      return proximo
    })
    const funcionariosComCheckbox = !grupo.soVisualizacao && !grupo.semCalculo && !!grupo.status && (
      (podeProcessar && grupo.status !== 'RASCUNHO') || (grupo.status === 'RASCUNHO' && (podeProcessar || podeExcluirLote)))
    if (!funcionariosComCheckbox) return
    setSelecionados(prev => {
      const novo = new Set(prev)
      grupo.funcionarios.forEach(f => { if (marcando) novo.add(f.funcionario_id); else novo.delete(f.funcionario_id) })
      return novo
    })
  }

  // Checklist visual (revisado/pendente) — não trava nada por si só, mas alimenta o gate de
  // "Confirmar Conferência" (só libera com todo mundo marcado). Refresca só o lote afetado.
  const handleToggleConferidoDp = async (loteId, funcionarioId) => {
    try {
      const loteAtualizado = await apiService.toggleFuncionarioConferidoDp(loteId, funcionarioId)
      if (loteAtualizado) setLotesMap(prev => ({ ...prev, [loteId]: loteAtualizado }))
    } catch (err) {
      setErro(err.message || String(err))
    }
  }

  const handleConfirmarConferenciaDp = async (lote, pj = false) => {
    if (!lote || lote.status !== 'CONFERIDO') return
    const depois = pj
      ? 'Depois disso fica Aguardando Nota Fiscal: o prestador PJ vê a Nota Fiscal em Minha Nota Fiscal para emitir e baixar o PDF (não gera arquivo de pagamento).'
      : 'Depois disso ele fica liberado pro RH/Seletiva processar o pagamento.'
    if (!await confirmar(`Confirmar a conferência do DP pro lote de ${lote.empresa_nome || 'este período'} — ${lote.setor_nome || ''}? ${depois}`)) return
    setProcessandoAcao(`confirmar-${lote.id}`)
    setErro(null)
    try {
      await apiService.confirmarConferenciaDpLote(lote.id, usuarioLabel)
      await handleVisualizar()
    } catch (err) {
      setErro(err.message || String(err))
    } finally {
      setProcessandoAcao(null)
    }
  }

  // Lote inteiro (marcado ou com todos os funcionários marcados): o lote volta UMA etapa
  // (Processado → Conferido DP → Conferido → Rascunho). Só alguns funcionários: libera o
  // reprocessamento só deles, o resto do lote fica como está.
  const handleReprocessarSelecionados = async () => {
    const itens = alvosReprocessar
    if (itens.length === 0) return
    const lotesInteiros = itens.filter(a => a.loteInteiro)
    const parciais = itens.filter(a => !a.loteInteiro)
    const qtdParciais = parciais.reduce((soma, a) => soma + a.funcionarios.length, 0)
    const partes = []
    if (lotesInteiros.length > 0) partes.push(`${lotesInteiros.length} lote(s) inteiro(s) voltam uma etapa (Processado → Aguardando Processamento → Aguardando DP → Aguardando Gerente)`)
    if (parciais.length > 0) partes.push(`${qtdParciais} funcionário(s) em ${parciais.length} lote(s) ficam liberados pra reprocessamento — o restante desses lotes continua como está`)
    if (!await confirmar(`Autorizar reprocessamento?\n\n${partes.join('\n')}`)) return
    setProcessandoAcao('reprocessar')
    setErro(null)
    try {
      for (const a of lotesInteiros) await apiService.autorizarReprocessamentoLote(a.grupo.lote.id, usuarioLabel)
      for (const a of parciais) await apiService.liberarReprocessamentoLote(a.grupo.lote.id, a.funcionarios.map(f => f.funcionario_id), usuarioLabel)
      await handleVisualizar()
    } catch (err) {
      setErro(err.message || String(err))
    } finally {
      setProcessandoAcao(null)
    }
  }

  const handleExcluirSelecionados = async () => {
    const lista = lotesParaExcluir
    if (lista.length === 0) return
    const nomes = lista.map(g => `• ${g.empresaNome} — ${g.setorNome}${g.lote?.funcionario_nome ? ` (${g.lote.funcionario_nome})` : ''}`).join('\n')
    if (!await confirmar(`Excluir ${lista.length} lote(s) de ${mesLabel}/${ano}?\n\n${nomes}\n\nOs valores calculados serão apagados e o período volta a poder ser calculado do zero. Essa ação não pode ser desfeita.`)) return
    setProcessandoAcao('excluir')
    setErro(null)
    try {
      for (const grupo of lista) {
        await apiService.excluirHistoricoLote(grupo.lote?.id || null, periodoInicio, periodoFim, grupo.funcionarios.map(f => f.funcionario_id))
      }
      await handleVisualizar()
    } catch (err) {
      setErro(err.message || String(err))
      await handleVisualizar()
    } finally {
      setProcessandoAcao(null)
    }
  }

  // Domínio Sistemas — Leiaute de Importação de Arquivo Texto | Registro de Lançamentos
  // (tipo "10"): linha de largura FIXA (48 posições), sem separador, um lançamento por linha.
  //   001-002 (02) Fixo "10"
  //   003-012 (10) Código do empregado
  //   013-018 (06) Competência — AAAAMM
  //   019-027 (09) Código da rubrica
  //   028-029 (02) Tipo do processo (ex: "11" = Mensal)
  //   030-038 (09) Valor — 2 casas decimais IMPLÍCITAS, sem vírgula (R$ 200,00 = "000020000")
  //   039-048 (10) Empresa
  // Código da rubrica e Tipo do processo vêm da Política de Comissão (por comissão, não fixo no
  // código) — sem os dois cadastrados, a comissão fica de fora do TXT.
  // Sempre a partir de `resultados` (não resultadosFiltrados/lotesAgrupados) pra garantir que o
  // arquivo saia com o LOTE INTEIRO, mesmo que algum filtro secundário esteja escondendo
  // linhas na tela — um arquivo de pagamento incompleto por causa de um filtro seria grave.
  const padNumerico = (valor, tamanho) => {
    const digitos = String(valor ?? '').replace(/\D/g, '')
    if (!digitos || digitos.length > tamanho) return null
    return digitos.padStart(tamanho, '0')
  }
  // itens: [{ loteId, funcionarioIds }] — funcionarioIds null = lote inteiro. Vários lotes saem no
  // mesmo arquivo.
  const montarTxtPagamento = (itens) => {
    const registros = resultados.filter(r => itens.some(i => r.lote_id === i.loteId && (!i.funcionarioIds || i.funcionarioIds.includes(r.funcionario_id))))
    const problemas = []
    // O Domínio espera 1 lançamento por rubrica — um funcionário pode ter várias políticas
    // (comissões) diferentes caindo na MESMA rubrica (ex: duas comissões com Rubrica 318), então
    // agrupa por funcionário+rubrica+tipo do processo+competência+empresa e soma os valores antes
    // de gerar a linha, em vez de gerar uma linha por política.
    const grupos = new Map()
    for (const r of registros) {
      const nomeRegistro = `${r.funcionarioNome} — ${r.comissaoDescricao}`
      if (!r.politica?.codigo_rubrica) { problemas.push(`${nomeRegistro}: falta Código da Rubrica (Política de Comissão)`); continue }
      if (!r.politica?.tipo_processo) { problemas.push(`${nomeRegistro}: falta Tipo do Processo (Política de Comissão)`); continue }
      const [anoComp, mesComp] = (r.periodo_inicio || '').split('-')
      const competencia = anoComp && mesComp ? `${anoComp}${mesComp}` : ''
      const chave = `${r.funcionario_id}|${r.politica.codigo_rubrica}|${r.politica.tipo_processo}|${competencia}|${r.empresaId || ''}`
      if (!grupos.has(chave)) {
        grupos.set(chave, { nomeRegistro, competencia, func: r.func, politica: r.politica, empresa: r.empresa, valorTotal: 0 })
      }
      grupos.get(chave).valorTotal += (r.valor_comissao ?? 0)
    }
    const linhas = []
    for (const g of grupos.values()) {
      const empregado = padNumerico(g.func?.codigo_funcionario, 10)
      const rubrica = padNumerico(g.politica.codigo_rubrica, 9)
      const tipoProcesso = padNumerico(g.politica.tipo_processo, 2)
      const empresa = padNumerico(g.empresa?.codigo_empresa_dominio, 10)
      const valorCentavos = Math.round(g.valorTotal * 100)
      const valor = valorCentavos >= 0 ? String(valorCentavos).padStart(9, '0') : null
      if (!empregado || g.competencia.length !== 6 || !rubrica || !tipoProcesso || !valor || valor.length > 9 || !empresa) {
        const motivos = []
        if (!empregado) motivos.push('Código do Empregado (Funcionários)')
        if (g.competencia.length !== 6) motivos.push('Competência')
        if (!rubrica) motivos.push('Código da Rubrica (Política de Comissão)')
        if (!tipoProcesso) motivos.push('Tipo do Processo (Política de Comissão)')
        if (!valor || valor.length > 9) motivos.push('Valor')
        if (!empresa) motivos.push('Código Empresa no Domínio (Empresas)')
        problemas.push(`${g.nomeRegistro}: ${motivos.join(', ')} inválido/não cadastrado`)
        continue
      }
      linhas.push(`10${empregado}${g.competencia}${rubrica}${tipoProcesso}${valor}${empresa}`)
    }
    return { conteudo: linhas.join('\n'), totalLancamentos: linhas.length, problemas }
  }

  // Um TXT só pra tudo que foi pedido (um ou vários lotes, ou funcionários avulsos). itens: [{ lote,
  // funcionarioIds }] — funcionarioIds null = lote inteiro.
  const baixarTxtPagamento = (itens) => {
    const { conteudo, totalLancamentos, problemas } = montarTxtPagamento(itens.map(i => ({ loteId: i.lote.id, funcionarioIds: i.funcionarioIds })))
    if (totalLancamentos > 0) {
      const empresas = [...new Set(itens.map(i => i.lote.empresa_nome).filter(Boolean))]
      const parcial = itens.some(i => i.funcionarioIds)
      const partesNome = itens.length === 1
        ? [itens[0].lote.empresa_nome, itens[0].lote.setor_nome, itens[0].lote.funcionario_nome, itens[0].lote.rescisao ? 'Rescisao' : null, parcial ? 'selecionados' : null]
        : [empresas.join('_'), parcial ? 'selecionados' : null]
      const nomeArquivo = ['Lancamentos', periodoInicio, periodoFim, ...partesNome]
        .filter(Boolean).map(paraNomeArquivo).join('_')
    const blob = new Blob([conteudo], { type: 'text/plain;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${nomeArquivo}.txt`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    }
    if (problemas.length > 0) {
      window.alert(`${problemas.length} lançamento(s) ficaram de fora do TXT — corrija e baixe de novo:\n\n${problemas.join('\n')}`)
    }
  }

  // Muda o status pra Processado e já baixa UM TXT de pagamento com tudo o que foi processado
  // agora (todos os lotes/funcionários marcados juntos).
  const handleProcessarSelecionados = async () => {
    const lotesEscolhidos = new Set(lotesSelecionadosProcessamento)
    const funcionariosEscolhidos = new Set(selecionados)
    const gruposElegiveis = lotesVisiveis.filter(grupo =>
      ['CONFERIDO_DP', 'PROCESSAMENTO_PARCIAL'].includes(grupo.status) && !grupo.soVisualizacao && !grupo.pj &&
      (lotesEscolhidos.has(grupo.loteId) || grupo.funcionarios.some(f => funcionariosEscolhidos.has(f.funcionario_id)))
    )
    const trabalhos = gruposElegiveis.map(grupo => {
      const lote = grupo.lote
      const todosIds = [...new Set(resultados.filter(r => r.lote_id === grupo.loteId).map(r => r.funcionario_id))]
      const processados = new Set(lote?.funcionarios_processados || [])
      const revisados = new Set(lote?.funcionarios_conferidos_dp || [])
      const aguardandoReprocessamento = new Set(lote?.funcionarios_liberados_reprocessamento || [])
      const pendentes = todosIds.filter(id => !processados.has(id) && revisados.has(id) && !aguardandoReprocessamento.has(id))
      const ids = lotesEscolhidos.has(grupo.loteId)
        ? pendentes
        : pendentes.filter(id => funcionariosEscolhidos.has(id))
      return { grupo, todosIds, ids }
    }).filter(item => item.ids.length > 0)

    const totalFuncionarios = trabalhos.reduce((soma, item) => soma + item.ids.length, 0)
    if (totalFuncionarios === 0) {
      setErro('Selecione setores ou funcionários revisados e sem reprocessamento pendente.')
      return
    }
    if (!await confirmar(`Processar ${totalFuncionarios} funcionário(s) em ${trabalhos.length} lote(s)? Lotes incompletos ficarão como Processamento Parcial.`)) return

    setProcessandoAcao('processar-selecionados')
    setErro(null)
    const processados = []
    try {
      for (const item of trabalhos) {
        await apiService.processarLote(item.grupo.loteId, usuarioLabel, item.ids, item.todosIds)
        processados.push({ lote: item.grupo.lote, funcionarioIds: item.ids.length === item.todosIds.length ? null : item.ids })
      }
    } catch (err) {
      setErro(err.message || String(err))
    }
    try {
      // TXT sai dos registros já carregados, antes de recarregar a tela.
      if (processados.length > 0) baixarTxtPagamento(processados)
      setSelecionados(new Set())
      setLotesSelecionadosProcessamento(new Set())
      await handleVisualizar()
    } catch (err) {
      setErro(err.message || String(err))
    } finally {
      setProcessandoAcao(null)
    }
  }

  // Baixa de novo o TXT de pagamento (ex: o arquivo se perdeu ou precisa reenviar pro banco) — dos
  // funcionários marcados, ou do lote marcado inteiro.
  const handleExportarTxt = (alvosExport) => {
    baixarTxtPagamento(alvosExport.map(a => ({ lote: a.grupo.lote, funcionarioIds: a.loteInteiro ? null : a.funcionarios.map(f => f.funcionario_id) })))
  }

  // Exporta em PDF os funcionários marcados (ou o lote marcado inteiro) no mesmo layout padrão do
  // Cálculo de Comissões (utils/comissoesPdf.js).
  const handleExportarPdf = async (alvosExport) => {
    const blocos = alvosExport.map(({ grupo, funcionarios }) => {
      const ids = new Set(funcionarios.map(f => f.funcionario_id))
      const registros = resultados
        .filter(r => r.lote_id === grupo.loteId && ids.has(r.funcionario_id))
        .sort((a, b) => (a.funcionarioNome || '').localeCompare(b.funcionarioNome || '', 'pt-BR')
          || compararCodigoPolitica(a.politica, b.politica)
          || (a.periodo_inicio || '').localeCompare(b.periodo_inicio || ''))
      return { grupo, registros }
    }).filter(b => b.registros.length > 0)
    if (blocos.length === 0) {
      setErro('Sem valores calculados pra exportar.')
      return
    }
    setProcessandoAcao('exportar-pdf')
    setErro(null)
    try {
      const montarSetor = ({ grupo, registros }) => {
      const porCargo = new Map()
      for (const r of registros) {
        const titulo = r.cargoCodigo ? `${r.cargoNome} (${r.cargoCodigo})` : r.cargoNome
        if (!porCargo.has(titulo)) porCargo.set(titulo, [])
        porCargo.get(titulo).push(r)
      }
      const cargos = [...porCargo.entries()]
        .sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
        .map(([titulo, itens]) => {
          const regras = new Map()
          for (const r of itens) {
            const regra = r.politica?.usa_faixa === 'SIM' ? r.politica.regra_comissao : null
            if (regra?.id && !regras.has(regra.id)) regras.set(regra.id, { nome: regra.nome, faixas: faixasDaRegra(r.politica, null) })
          }
          const porFuncionario = new Map()
          for (const r of itens) {
            if (!porFuncionario.has(r.funcionario_id)) porFuncionario.set(r.funcionario_id, [])
            porFuncionario.get(r.funcionario_id).push(r)
          }
          return {
            titulo,
            regras: [...regras.values()],
            empresas: [{
              nomeEmpresa: grupo.empresaNome,
              funcionarios: [...porFuncionario.values()].map(linhas => {
                const f = linhas[0].func
                return {
                  nome: f?.codigo_funcionario ? `${f.codigo_funcionario} — ${linhas[0].funcionarioNome}` : linhas[0].funcionarioNome,
                  nomeCurto: linhas[0].funcionarioNome,
                  total: linhas.reduce((acc, r) => acc + (r.valor_comissao || 0), 0),
                  linhas: linhas.map(r => {
                    const baseCalculo = r.politica?.base_calculo
                    return {
                      comissao: comissaoComCodigo(r.politica, r.comissaoDescricao),
                      tipo: tipoComissaoPorBase(baseCalculo),
                      periodo: r.periodo_inicio && r.periodo_fim ? `${fmtDiaMes(r.periodo_inicio)} a ${fmtDiaMes(r.periodo_fim)}` : '',
                      detalhes: (Array.isArray(r.detalhe_empresas) ? r.detalhe_empresas : [])
                        .filter(d => Math.round(Math.abs(Number(d.valorBase) || 0) * 100) !== 0 || Math.round(Math.abs(Number(d.valorComissao) || 0) * 100) !== 0)
                        .map(d => ({ empresa: d.empresa, base: fmtValorBase(baseCalculo, d.valorBase), comissao: fmtBRL(d.valorComissao) })),
                      base: fmtValorBase(baseCalculo, r.valor_base),
                      pctServicos: fmtPct(r.politica?.comissao_servicos),
                      pctPecas: fmtPct(r.politica?.comissao_pecas),
                      pctTotal: fmtPct(r.politica?.comissao_total),
                      valorFixo: fmtBRL(r.politica?.comissao_valor != null ? parseFloat(r.politica.comissao_valor) : null),
                      valorComissao: fmtBRL(r.valor_comissao),
                      // Regra por % de meta sem meta cadastrada é salva sem valor de comissão.
                      semMeta: r.valor_comissao == null && r.politica?.usa_faixa === 'SIM' && !!r.politica.regra_comissao && r.politica.regra_comissao.tipo_faixa !== 'VALOR',
                    }
                  }),
                }
              }),
            }],
          }
        })
        return {
          empresasLabel: grupo.empresaNome,
          nomeSetor: grupo.setorNome,
          total: registros.reduce((acc, r) => acc + (r.valor_comissao || 0), 0),
          cargos,
        }
      }
      const setores = blocos.map(montarSetor)
      const partesNome = blocos.length === 1
        ? [blocos[0].grupo.empresaNome, blocos[0].grupo.setorNome]
        : [[...new Set(blocos.map(b => b.grupo.empresaNome))].join('_')]
      const nomeArquivo = ['Comissoes', periodoInicio, periodoFim, ...partesNome].filter(Boolean).map(paraNomeArquivo).join('_')
      await gerarPdfComissoes({ setores, periodoInicio, periodoFim, nomeArquivo })
    } catch (err) {
      setErro('Erro ao gerar PDF: ' + (err.message || String(err)))
    } finally {
      setProcessandoAcao(null)
    }
  }

  // Período de férias do funcionário aberto no Detalhe do Cálculo, se ele esteve de férias
  // durante o período selecionado na tela — desde que quem está de férias passou a aparecer
  // normal na tabela (não fica mais escondido num card separado), isso mostra aqui pra não
  // perder a informação de quando ele esteve fora. Usa o período do Ano/Mês selecionado (não o
  // periodo_inicio/periodo_fim do registro salvo, que pode ser um segmento mais curto — a
  // apuração já exclui os dias de férias de quem não recebe comissão nas férias, então o
  // registro salvo às vezes nem cobre a data da própria férias).
  const feriasDoDetalhe = useMemo(() => {
    if (!detalheAberto) return []
    const primeiro = detalheAberto.registros[0]
    if (!primeiro?.func || !primeiro?.empresa) return []
    return feriasNoPeriodo(primeiro.func, primeiro.empresa, periodoInicio, periodoFim)
  }, [detalheAberto, feriasPorCodigo, periodoInicio, periodoFim])

  // Regra PJ "Variáveis" (tela Regras PJ) do cargo do funcionário: as comissões marcadas
  // nela viram UMA linha (valor total) no Detalhe do Cálculo; Visualizar mostra a composição.
  const ehPrestadorPj = !!detalheAberto?.registros.some(r => r.politica?.prestacao_pj)
  // Prestador PJ vê só a Nota Fiscal (com a calculadora em cada regra); os demais, o Detalhe do Cálculo.
  useEffect(() => { setAbaDetalhe(ehPrestadorPj ? 'nf' : 'calculo') }, [detalheAberto, ehPrestadorPj])
  const notaFiscalDetalhe = useMemo(() => {
    if (!detalheAberto || !ehPrestadorPj) return null
    const r0 = detalheAberto.registros[0]
    return montarNotaFiscalPj({
      linhas: detalheAberto.registros.map(r => ({ politica: r.politica, valor: r.valor_comissao, detalhe: Array.isArray(r.detalhe_empresas) ? r.detalhe_empresas : [] })),
      politicas: dados?.politicas || [], empresas: dados?.empresas || [],
      emissaoConfig: r0?.func?.pj_emissao_nf || null,
      prestador: `${r0?.func?.codigo_funcionario ? `${r0.func.codigo_funcionario} — ` : ''}${detalheAberto.funcionarioNome}`,
    })
  }, [detalheAberto, ehPrestadorPj, dados])
  const salvarNfPdf = async () => {
    if (!notaFiscalDetalhe) return
    setGerandoNfPdf(true)
    try {
      const ini = detalheAberto.registros[0]?.periodo_inicio
      const fim = detalheAberto.registros[detalheAberto.registros.length - 1]?.periodo_fim
      const periodoLabel = `${fmtData(ini)} a ${fmtData(fim)}`
      await gerarPdfComissoes({
        paginasIniciais: [
          montarHtmlNotaFiscal(notaFiscalDetalhe, { periodoLabel }),
          ...montarPaginasCalculoPj({ registros: detalheAberto.registros, prestador: notaFiscalDetalhe.prestador, periodoLabel, politicas: dados?.politicas || [] }),
        ],
        setores: [],
        periodoInicio: ini, periodoFim: fim,
        nomeArquivo: ['Nota_Fiscal', ini, fim, detalheAberto.funcionarioNome].map(paraNomeArquivo).join('_'),
      })
    } catch (err) {
      setErro('Erro ao gerar o PDF da Nota Fiscal: ' + (err.message || String(err)))
    } finally {
      setGerandoNfPdf(false)
    }
  }

  const linhasDetalhe = useMemo(() => {
    if (!detalheAberto) return []
    const regs = detalheAberto.registros
    const func = regs[0]?.func
    if (!func || !dados?.politicas || !mapas) return regs
    const regrasVariaveis = resolvePoliticas(func, dados.politicas.filter(p => p.pj_variaveis), mapas.empresasMap)
    let restantes = regs
    const agrupadas = []
    for (const regra of regrasVariaveis) {
      const ids = new Set(regra.pj_politica_ids || [])
      const componentes = restantes.filter(r => r.politica && ids.has(r.politica.grupo_politica_id || r.politica.id))
      if (componentes.length === 0) continue
      restantes = restantes.filter(r => !componentes.includes(r))
      agrupadas.push({
        _variaveis: true,
        id: `variaveis-${regra.id}`,
        politica: regra,
        comissaoDescricao: regra.descricao_comissao || 'Variáveis',
        componentes,
        valor_comissao: componentes.reduce((s, r) => s + (r.valor_comissao || 0), 0),
        periodo_inicio: componentes.reduce((m, r) => (!m || r.periodo_inicio < m ? r.periodo_inicio : m), null),
        periodo_fim: componentes.reduce((m, r) => (!m || r.periodo_fim > m ? r.periodo_fim : m), null),
      })
    }
    if (agrupadas.length === 0) return regs
    return [...restantes, ...agrupadas].sort((a, b) => compararCodigoPolitica(a.politica, b.politica)
      || (a.periodo_inicio || '').localeCompare(b.periodo_inicio || ''))
  }, [detalheAberto, dados, mapas])

  // Modal "Base de Cálculo" de uma linha do Detalhe do Cálculo (também aberto pela aba Nota Fiscal).
  const temBaseCalculo = (r) => !(r.politica?.usa_faixa === 'SIM' && r.politica.regra_comissao?.id)
    && (r.detalhe_calculo?.valorPorColuna?.length > 0 || r.detalhe_empresas?.length > 0 || r.detalhe_calculo?.bonificacao || r.detalhe_calculo?.percentualPj || r.detalhe_calculo?.retroativos?.length > 0)
  const abrirBaseCalculo = (r) => setColunaModal({
    baseNome: r.politica?.base_calculo?.nome,
    colunas: r.politica?.pj_percentual ? [] : (r.detalhe_calculo?.valorPorColuna || []),
    total: r.valor_base,
    bonificacao: r.detalhe_calculo?.bonificacao ? { ...r.detalhe_calculo.bonificacao, faixas: r.detalhe_calculo.bonificacao.faixas || r.politica?.pj_bonificacao?.faixas || [] } : null,
    percentualPj: montarPercentualPj({ politica: r.politica, percentualPj: r.detalhe_calculo?.percentualPj, valorPorColuna: r.detalhe_calculo?.valorPorColuna, valorComissao: r.valor_comissao, politicas: dados?.politicas }) || r.detalhe_calculo?.percentualPj || null,
    // Detalhe por empresa fica dentro deste modal (não abaixo da descrição).
    empresas: (Array.isArray(r.detalhe_empresas) ? r.detalhe_empresas : [])
      .map(d => ({ empresa: d.empresa, base: fmtValorBase(r.politica?.base_calculo, d.valorBase), valorComissao: d.valorComissao })),
    // Conferência de pagamentos retroativos + títulos do mês (política com "Conferir retroativos").
    conferencia: r.detalhe_calculo?.retroativos?.length > 0 ? {
      retroativos: r.detalhe_calculo.retroativos || [], retroTotal: r.detalhe_calculo.retroTotal, titulos: r.detalhe_calculo.titulos || null,
      rotulo: `${r.funcionarioNome || r.funcionario?.nome_funcionario || ''} — ${codigoPolitica(r.politica) ? `${codigoPolitica(r.politica)} ` : ''}${r.politica?.descricao_comissao || ''}`,
      periodo: r.periodo_inicio && r.periodo_fim ? `${fmtDiaMes(r.periodo_inicio)} a ${fmtDiaMes(r.periodo_fim)}` : '',
    } : null,
    valorComissao: r.valor_comissao,
  })
  // Aba Nota Fiscal: calculadora (ou olho, nas Variáveis) ao lado de cada regra, igual ao Detalhe do Cálculo.
  const botaoCalculoNf = (l) => {
    const r = linhasDetalhe.find(x => x.politica?.id === l.politicaId)
    if (!r) return null
    if (r._variaveis) {
      return (
        <button type="button" onClick={() => setVariaveisModal(r)} title="Visualizar de onde vêm os valores"
          className="ml-1.5 align-middle inline-flex items-center justify-center w-5 h-5 rounded border border-indigo-200 bg-white text-indigo-600 hover:bg-indigo-50 transition-colors">
          <Eye className="h-3 w-3" />
        </button>
      )
    }
    if (!temBaseCalculo(r)) return null
    return (
      <button type="button" onClick={() => abrirBaseCalculo(r)} title="Ver a base de cálculo desta comissão"
        className="ml-1.5 align-middle inline-flex items-center justify-center w-5 h-5 rounded border border-blue-200 bg-white text-blue-600 hover:bg-blue-50 transition-colors">
        <Calculator className="h-3 w-3" />
      </button>
    )
  }

  return (
    <div className="min-h-full w-full p-6 space-y-4">

      {/* CABEÇALHO */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-blue-600" />
            Processamento de Comissões
          </h1>
          <p className="text-xs text-slate-500">Confira, aprove e processe os lotes de comissão calculados — gera o TXT de pagamento no final do fluxo.</p>
        </div>
        <div className="flex items-end gap-2">
          <div className="flex flex-col gap-1.5">
            <label className={LBL}>Ano</label>
            <select value={ano} onChange={e => setAno(e.target.value)} className={SEL}>
              {ANOS.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={LBL}>Mês</label>
            <div className="flex items-center gap-1">
              <select value={mes} onChange={e => setMes(e.target.value)} className={`${SEL} w-32`}>
                {MESES.map(m => <option key={m.v} value={m.v}>{m.label}</option>)}
              </select>
              <button type="button" onClick={() => mudarMes(-1)} title="Mês anterior"
                className="shrink-0 p-2 border border-slate-200 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors">
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => mudarMes(1)} title="Próximo mês"
                className="shrink-0 p-2 border border-slate-200 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors">
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
          {podeConfigurarInicio && (
            <button
              type="button"
              onClick={abrirConfigInicio}
              disabled={!dados}
              title="Configurações — início das comissões no portal por empresa"
              aria-label="Configurações"
              className="flex items-center justify-center p-2 rounded-md text-slate-600 border border-slate-200 bg-white hover:bg-slate-50 shadow-sm transition-colors disabled:opacity-50"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => window.open('/processamento-comissoes-manual', '_blank')}
            title="Manual de operação"
            aria-label="Manual de operação"
            className="flex items-center justify-center p-2 rounded-md text-slate-600 border border-slate-200 bg-white hover:bg-slate-50 shadow-sm transition-colors"
          >
            <BookOpen className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {erro && (
        <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-md px-3 py-2 text-red-700 text-xs leading-relaxed">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" /> {erro}
        </div>
      )}

      {configInicio && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => !salvandoInicio && setConfigInicio(null)}>
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-[560px] shadow-xl overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Settings className="h-4 w-4 text-blue-600" /> Início das Comissões no Portal
              </h3>
              <button onClick={() => setConfigInicio(null)} disabled={salvandoInicio} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-[11px] text-slate-500 leading-relaxed">
                Mês em que cada empresa passou a fazer as comissões pelo portal. Antes dele, o Processamento não mostra
                setores pendentes (Aguardando Gerente sem cálculo) e a conferência de retroativos não volta para esses meses.
                Empresa em branco não mostra pendências em nenhum mês.
              </p>
              <div className="rounded-md border border-slate-200 divide-y divide-slate-100 max-h-[55vh] overflow-y-auto">
                {empresasConfigInicio.map(e => (
                  <div key={e.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="text-xs text-slate-700">{e.empresa_fantasia || e.nome_empresa}</span>
                    <div className="flex items-center gap-1">
                      <input type="month" value={configInicio[e.id] || ''} disabled={salvandoInicio}
                        onChange={ev => { const v = ev.target.value; setConfigInicio(c => ({ ...c, [e.id]: v })) }}
                        className="text-xs p-1.5 border border-slate-200 rounded-md text-slate-700" />
                      {configInicio[e.id] && (
                        <button type="button" title="Limpar" disabled={salvandoInicio}
                          onClick={() => setConfigInicio(c => ({ ...c, [e.id]: '' }))}
                          className="p-1 text-slate-400 hover:text-slate-600"><X className="h-3.5 w-3.5" /></button>
                      )}
                    </div>
                  </div>
                ))}
                {empresasConfigInicio.length === 0 && (
                  <p className="px-3 py-3 text-[11px] text-slate-400">Nenhuma empresa que processa comissões no seu acesso.</p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50">
              <button type="button" onClick={() => setConfigInicio(null)} disabled={salvandoInicio}
                className="px-4 py-2 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold">Cancelar</button>
              <button type="button" onClick={salvarConfigInicio} disabled={salvandoInicio}
                className="px-4 py-2 rounded-md bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5">
                {salvandoInicio && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {carregandoBase ? (
        <div className="p-8 text-center text-xs text-slate-400 flex items-center justify-center gap-1.5">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
        </div>
      ) : (
        <>
          {/* PERÍODO */}
          <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4">
            <div className="grid grid-cols-9 gap-3 items-end">
              <div className="col-span-2 flex flex-col gap-1.5">
                <label className={LBL}>Empresa</label>
                <select value={filtroEmpresa} onChange={e => setFiltroEmpresa(e.target.value)} className={`${SEL} w-full`}>
                  <option value="">Todas</option>
                  {empresasUnicas.map(e => <option key={e} value={e}>{e}</option>)}
                </select>
              </div>
              <div className="col-span-2 flex flex-col gap-1.5">
                <label className={LBL}>Área</label>
                <select value={filtroArea} onChange={e => setFiltroArea(e.target.value)} className={`${SEL} w-full`}>
                  <option value="">Todas</option>
                  {areasUnicas.map(a => <option key={a} value={a}>{a}</option>)}
                </select>
              </div>
              <div className="col-span-2 flex flex-col gap-1.5">
                <label className={LBL}>Setor</label>
                <select value={filtroSetor} onChange={e => setFiltroSetor(e.target.value)} className={`${SEL} w-full`}>
                  <option value="">Todos</option>
                  {setoresUnicas.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="col-span-2 flex flex-col gap-1.5">
                <label className={LBL}>Responsável</label>
                <select value={filtroResponsavel} onChange={e => setFiltroResponsavel(e.target.value)} className={`${SEL} w-full`}>
                  <option value="">Todos</option>
                  {responsaveisUnicos.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div className="col-span-1 flex justify-end">
                <button
                  onClick={handleVisualizar}
                  disabled={buscando || !mapas}
                  className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold px-3 py-2 rounded-md shadow-sm transition-colors"
                >
                  {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  Visualizar
                </button>
              </div>
            </div>
          </div>

          {/* RESULTADOS — um card por lote (Empresa + Setor + Período) */}
          {jaBuscou && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900">Processamento — {mesLabel}/{ano}</span>
                {/* Ações de lote: marque o checkbox de UM lote pra liberar Conferido DP (status
                    Conferido) ou Pagamento Processado (status Processado). Processar Selecionados
                    usa os lotes/funcionários marcados (ver handleProcessarSelecionados). */}
                <div className="flex flex-wrap items-center gap-2">
                  {selecaoMesmoCnpj && podeConfirmarConferenciaDp && grupoAcaoLote?.status === 'CONFERIDO' && (
                    <button
                      type="button"
                      onClick={() => handleConfirmarConferenciaDp(grupoAcaoLote.lote, grupoAcaoLote.pj)}
                      disabled={processandoAcao === `confirmar-${grupoAcaoLote.lote?.id}` || !grupoAcaoRevisado || grupoAcaoLote.soVisualizacao}
                      title={grupoAcaoLote.soVisualizacao ? 'Este departamento está liberado só pra visualização — peça pra alguém com edição fazer isso.' : !grupoAcaoRevisado ? 'Marque todos os funcionários como revisados (expanda o lote) pra liberar' : ''}
                      className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold px-3 py-1.5 rounded-md shadow-sm transition-colors"
                    >
                      {processandoAcao === `confirmar-${grupoAcaoLote.lote?.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                      Conferido DP
                    </button>
                  )}
                  {selecaoMesmoCnpj && lotesParaExcluir.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExcluirSelecionados}
                      disabled={processandoAcao === 'excluir'}
                      title="Apaga os valores calculados dos lotes marcados (Aguardando Gerente) e reabre o período pra recalcular do zero"
                      className="flex items-center gap-1.5 border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold px-3 py-1.5 rounded-md transition-colors"
                    >
                      {processandoAcao === 'excluir' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                      Excluir{lotesParaExcluir.length > 1 ? ` (${lotesParaExcluir.length})` : ''}
                    </button>
                  )}
                  {selecaoMesmoCnpj && alvosReprocessar.length > 0 && (
                    <button
                      type="button"
                      onClick={handleReprocessarSelecionados}
                      disabled={processandoAcao === 'reprocessar'}
                      title="Libera o reprocessamento de todos os lotes/funcionários marcados (lote inteiro volta uma etapa)"
                      className="flex items-center gap-1.5 border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold px-3 py-1.5 rounded-md transition-colors"
                    >
                      {processandoAcao === 'reprocessar' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                      Reprocessar{alvosReprocessar.length > 1 ? ` (${alvosReprocessar.length})` : ''}
                    </button>
                  )}
                  {selecaoMesmoCnpj && podeProcessar && temAlgoElegivelProcessamento && (
                    <button
                      type="button"
                      onClick={handleProcessarSelecionados}
                      disabled={processandoAcao === 'processar-selecionados'}
                      title="Processa o pagamento dos lotes/funcionários marcados — lotes incompletos ficam como Processamento Parcial"
                      className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold px-3 py-1.5 rounded-md shadow-sm transition-colors"
                    >
                      {processandoAcao === 'processar-selecionados' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Truck className="h-3.5 w-3.5" />}
                      Processar
                    </button>
                  )}
                  {qtdNfPj > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleConfirmarRecebimentoNf()}
                        disabled={!!processandoAcao}
                        title="Confirma o recebimento das Notas Fiscais dos prestadores PJ marcados — ficam como Processado"
                        className="flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold px-3 py-1.5 rounded-md shadow-sm transition-colors"
                      >
                        {processandoAcao === 'receber-nf' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                        Confirmar recebimento{qtdNfPj > 1 ? ` (${qtdNfPj})` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDevolverNf()}
                        disabled={!!processandoAcao}
                        title="Devolve as Notas Fiscais ao prestador PJ para corrigir (pede o motivo)"
                        className="flex items-center gap-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold px-3 py-1.5 rounded-md transition-colors"
                      >
                        {processandoAcao === 'devolver-nf' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                        Devolver
                      </button>
                    </>
                  )}
                  {selecaoMesmoCnpj && podeVoltarProcessamento && (
                    <button
                      type="button"
                      onClick={handleVoltarProcessamento}
                      disabled={processandoAcao === 'desprocessar'}
                      title="Desfaz o pagamento processado dos funcionários marcados (ou do lote marcado) — voltam a Aguardando Processamento"
                      className="flex items-center gap-1.5 border border-amber-300 text-amber-700 hover:bg-amber-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold px-3 py-1.5 rounded-md transition-colors"
                    >
                      {processandoAcao === 'desprocessar' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                      Voltar Processamento
                    </button>
                  )}
                  {selecaoMesmoCnpj && podeExportar && (
                    <DropdownAcao
                      label="Exportar"
                      icon={Download}
                      title="Exporta os funcionários marcados (ou o lote marcado inteiro)"
                      className="border border-slate-300 text-slate-700 hover:bg-slate-100"
                      opcoes={[
                        { icon: Download, label: 'Salvar em PDF', onClick: () => handleExportarPdf(alvos) },
                        ...(podeExportarTxt ? [{ icon: Download, label: 'Salvar em TXT', onClick: () => handleExportarTxt(alvos) }] : []),
                      ]}
                    />
                  )}
                </div>
              </div>

              {!buscando && lotesAgrupados.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {STATUS_CHIPS.map(chip => {
                    const qtd = chip.value ? lotesAgrupados.filter(l => statusDoChip(l) === chip.value).length : lotesAgrupados.length
                    return (
                      <button
                        key={chip.value || 'todos'}
                        type="button"
                        onClick={() => setFiltroStatusLote(chip.value)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                          filtroStatusLote === chip.value
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {chip.label} ({qtd})
                      </button>
                    )
                  })}
                </div>
              )}

              {buscando ? (
                <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 text-xs text-slate-400 flex items-center gap-1.5"><Loader2 className="h-3 w-3 animate-spin" /> Carregando...</div>
              ) : lotesVisiveis.length === 0 ? (
                <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-4 text-xs text-slate-400">Nenhum lote encontrado para este período/filtros.</div>
              ) : (
                <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[1000px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[11px] font-semibold uppercase tracking-wider">
                        <th className="pl-4 pr-1 py-2.5 w-8"></th>
                        <th className="px-1 py-2.5 w-8"></th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5">Empresa</th>
                        <th className="px-3 py-2.5">Área</th>
                        <th className="px-3 py-2.5">Setor</th>
                        <th className="px-3 py-2.5">Responsável</th>
                        <th className="px-3 py-2.5 w-12"></th>
                      </tr>
                    </thead>
                    <tbody className="text-xs font-medium text-slate-700">
                      {lotesVisiveis.map(grupo => (
                        <LoteLinha
                          key={grupo.loteId}
                          grupo={grupo}
                          expandido={lotesExpandidos.has(grupo.loteId)}
                          onToggleExpand={() => toggleExpandirLote(grupo.loteId)}
                          selecionados={selecionados}
                          onToggleSelecionado={toggleSelecionado}
                          onToggleSelecionarTodos={() => toggleSelecionarTodosDoLote(grupo)}
                          loteSelecionadoProcessamento={lotesSelecionadosProcessamento.has(grupo.loteId)}
                          onToggleLoteProcessamento={() => toggleSelecionarLoteProcessamento(grupo)}
                          podeProcessar={podeProcessar}
                          podeConfirmarConferenciaDp={podeConfirmarConferenciaDp}
                          podeExcluirLote={podeExcluirLote}
                          processandoAcao={processandoAcao}
                          onVisualizar={setDetalheAberto}
                          onToggleConferidoDp={handleToggleConferidoDp}
                          onVerNotaFiscal={(g, f) => setNfEmissao({ loteId: g.loteId, funcionarioId: f.funcionario_id })}
                          onVerHistorico={abrirHistoricoLote}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* NOTA FISCAL DO PJ — emissão (pra quem / CNPJ / valor) com as notas anexadas pelo prestador. */}
      {nfEmissao && (() => {
        const g = lotesAgrupados.find(x => x.loteId === nfEmissao.loteId)
        const f = g?.funcionarios.find(x => x.funcionario_id === nfEmissao.funcionarioId)
        if (!g || !f) return null
        const r0 = f.registros[0]
        const periodo = (r0?.periodo_inicio || '').slice(0, 7)
        const nf = montarNotaFiscalPj({
          linhas: f.registros.map(r => ({ politica: r.politica, valor: r.valor_comissao, detalhe: Array.isArray(r.detalhe_empresas) ? r.detalhe_empresas : [] })),
          politicas: dados?.politicas || [], empresas: dados?.empresas || [], emissaoConfig: r0?.func?.pj_emissao_nf || null, prestador: f.funcionarioNome,
        })
        const notas = nf?.emissao?.notas || []
        const info = STATUS_NF_PJ[f.etapaNf]
        const envio = f.envioNf
        const lista = [{ grupo: g, ids: [f.funcionario_id] }]
        const podeAgir = podeProcessar && !g.soVisualizacao && f.etapaNf === 'enviada'
        // Anexos do prestador no mês — "Visualizar" de cada quadro abre todos os do tipo numa tela só.
        const doMes = anexosPj.filter(a => a.funcionario_id === f.funcionario_id && a.periodo === periodo)
        const notasMes = doMes.filter(a => a.tipo === 'NF')
        const docsMes = doMes.filter(a => a.tipo !== 'NF')
        const botaoVerTodos = (lista, rotulo, titulo) => (
          <button type="button" disabled={lista.length === 0}
            onClick={() => setVerAnexos({ anexos: lista, titulo: `${titulo} — ${f.funcionarioNome}`, subtitulo: `${lista.length} arquivo(s)`, cabecalhos })}
            title={lista.length === 0 ? 'Nenhum arquivo anexado ainda' : `Abrir ${rotulo.toLowerCase()} numa tela só`}
            className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 border border-blue-200 bg-white hover:bg-blue-50 disabled:opacity-40 disabled:cursor-not-allowed px-2.5 py-1 rounded-md">
            <Eye className="h-3.5 w-3.5" /> {rotulo} ({lista.length})
          </button>
        )
        const docsPrestador = documentosDoPrestador(docsExigidos, f.registros.map(r => r.politica), periodo)
        // Cabeçalho de cada anexo na tela de visualização: a nota (empresa, valor, CNPJ) ou o documento.
        const cabecalhos = {}
        notas.forEach(n => anexosDaNota(anexosPj, n, f.funcionario_id, periodo).forEach(a => {
          cabecalhos[a.id] = { titulo: `${n.nome} — ${fmtBRL(n.valor)}`, subtitulo: `${n.cnpj ? `CNPJ ${fmtCnpj(n.cnpj)} · ` : ''}Referente a: ${n.referente.join(', ')}` }
        }))
        docsPrestador.forEach(it => anexosDoDocumentoPj(doMes, it.doc, f.funcionario_id, periodo).forEach(a => {
          cabecalhos[a.id] = { titulo: it.doc.nome, subtitulo: origemDocumentoPj(it) }
        }))
        return (
          <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setNfEmissao(null)}>
            <div className="bg-white rounded-xl border border-slate-200 w-full max-w-4xl max-h-[85vh] shadow-2xl flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50 shrink-0">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2"><Receipt className="h-4 w-4 text-teal-600" /> Nota Fiscal — {f.funcionarioNome}</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">{g.empresaNome} — {fmtData(r0?.periodo_inicio)} a {fmtData(f.registros[f.registros.length - 1]?.periodo_fim)}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${info.className}`}>{info.label}</span>
                  <button onClick={() => setNfEmissao(null)} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
                </div>
              </div>
              <div className="p-5 overflow-y-auto space-y-3">
                {envio && (
                  <div className="text-[11px] text-slate-500 space-y-0.5">
                    {envio.enviado_em && <div>Enviada pelo prestador em {new Date(envio.enviado_em).toLocaleString('pt-BR')}{envio.enviado_por ? ` (${envio.enviado_por})` : ''}</div>}
                    {envio.status === 'DEVOLVIDA' && <div className="text-rose-700">Devolvida em {new Date(envio.devolvido_em).toLocaleString('pt-BR')} por {envio.devolvido_por}{envio.motivo_devolucao ? `: ${envio.motivo_devolucao}` : ''}</div>}
                    {envio.recebido_em && <div className="text-teal-700">Recebimento confirmado em {new Date(envio.recebido_em).toLocaleString('pt-BR')} por {envio.recebido_por}</div>}
                  </div>
                )}
                {notas.length === 0 ? <p className="text-xs text-slate-400">Sem notas a emitir.</p> : (
                  <div className="rounded-md border border-emerald-200 overflow-hidden">
                    <div className="flex items-center justify-between px-3 py-1.5 bg-emerald-50 text-xs font-bold text-emerald-800">
                      Emissão das Notas Fiscais
                      {botaoVerTodos(notasMes, 'Visualizar notas', 'Notas Fiscais')}
                    </div>
                    <div className="p-3 space-y-2">
                      {notas.map(n => (
                        <div key={chaveNotaFiscal(n)}>
                          <AnexoPjSlot rotulo={`${n.nome} — ${fmtBRL(n.valor)}`}
                            detalhe={`${n.cnpj ? `CNPJ ${fmtCnpj(n.cnpj)} · ` : ''}Referente a: ${n.referente.join(', ')}`}
                            anexos={anexosDaNota(anexosPj, n, f.funcionario_id, periodo)}
                            dados={{ funcionarioId: f.funcionario_id, periodo, tipo: 'NF', cnpj: chaveNotaFiscal(n), empresaNome: n.nome }}
                            podeEditar={false} onVisualizar={(lista, cab) => setVerAnexos({ anexos: lista, ...cab })} />
                        </div>
                      ))}
                      <div className="flex justify-between px-1 pt-1 text-xs font-bold text-slate-800">
                        <span>Valor Total da Nota Fiscal</span>
                        <span className="font-mono text-emerald-700">{fmtBRL(nf.total)}</span>
                      </div>
                    </div>
                  </div>
                )}
                {/* Documentos do prestador no mês (menu Documentos PJ), logo abaixo da emissão. */}
                <div className="rounded-md border border-indigo-200 overflow-hidden">
                  <div className="flex items-center justify-between px-3 py-1.5 bg-indigo-50 text-xs font-bold text-indigo-800">
                    Documentos anexados
                    {botaoVerTodos(docsMes, 'Visualizar documentos', 'Documentos')}
                  </div>
                  <div className="p-3 space-y-2">
                    {docsPrestador.length === 0 ? <p className="text-[11px] text-slate-400">Nenhum documento exigido deste prestador.</p> : docsPrestador.map(it => (
                      <AnexoPjSlot key={it.doc.id} rotulo={it.doc.nome} detalhe={origemDocumentoPj(it)} opcional={!it.doc.obrigatorio}
                        anexos={anexosDoDocumentoPj(doMes, it.doc, f.funcionario_id, periodo)}
                        dados={dadosAnexoDocumento(it, f.funcionario_id, periodo)}
                        podeEditar={false} onVisualizar={(lista, cab) => setVerAnexos({ anexos: lista, ...cab })} />
                    ))}
                  </div>
                </div>
              </div>
              {podeAgir && (
                <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50 shrink-0">
                  <button type="button" onClick={() => handleDevolverNf(lista)} disabled={!!processandoAcao}
                    className="flex items-center gap-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-40 text-xs font-semibold px-3 py-1.5 rounded-md">
                    {processandoAcao === 'devolver-nf' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />} Devolver
                  </button>
                  <button type="button" onClick={() => handleConfirmarRecebimentoNf(lista)} disabled={!!processandoAcao}
                    className="flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white text-xs font-semibold px-3 py-1.5 rounded-md">
                    {processandoAcao === 'receber-nf' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />} Confirmar recebimento
                  </button>
                </div>
              )}
            </div>
            {verAnexos && <VisualizadorAnexosPj anexos={verAnexos.anexos} titulo={verAnexos.titulo} subtitulo={verAnexos.subtitulo} cabecalhos={verAnexos.cabecalhos} onFechar={() => setVerAnexos(null)} />}
          </div>
        )
      })()}

      {/* DETALHE DO CÁLCULO — mesma visualização de linha usada na tabela de Cálculo de Comissões */}
      {historicoAberto && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setHistoricoAberto(null)}>
          <div className="bg-white rounded-xl border border-slate-200 w-full max-w-2xl max-h-[80vh] shadow-2xl flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50 shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Histórico do lote</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">{historicoAberto.grupo.empresaNome} — {historicoAberto.grupo.setorNome}</p>
              </div>
              <button onClick={() => setHistoricoAberto(null)} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-5 overflow-y-auto">
              {historicoAberto.itens === null ? (
                <div className="text-xs text-slate-400 flex items-center gap-1.5"><Loader2 className="h-3 w-3 animate-spin" /> Carregando...</div>
              ) : historicoAberto.itens.length === 0 ? (
                <p className="text-[11px] text-slate-400">Nenhum evento registrado ainda.</p>
              ) : (
                <div className="space-y-2">
                  {historicoAberto.itens.map(h => (
                    <div key={h.id} className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                      <span className="font-bold text-slate-800">{ROTULO_ACAO_HISTORICO[h.acao] || h.acao}</span>
                      <span>{h.usuario}</span>
                      <span className="text-slate-400">{new Date(h.data_hora).toLocaleString('pt-BR')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {detalheAberto && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setDetalheAberto(null)}>
          <div className="bg-white rounded-xl border border-slate-200 w-fit min-w-0 max-w-full max-h-[85vh] shadow-2xl flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50 shrink-0">
              <div>
                <h3 className="text-sm font-bold text-slate-900">{abaDetalhe === 'nf' ? 'Nota Fiscal — Prestação de Serviços' : 'Detalhe do Cálculo'}</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">{detalheAberto.empresaNome} — {fmtData(detalheAberto.registros[0]?.periodo_inicio)} a {fmtData(detalheAberto.registros[detalheAberto.registros.length - 1]?.periodo_fim)}</p>
                {feriasDoDetalhe.length > 0 && (
                  <p className="text-[11px] text-amber-600 font-semibold mt-0.5">
                    Férias: {feriasDoDetalhe.map((f, i) => (
                      <span key={i}>{i > 0 && ' · '}{fmtData(f.inicio_gozo)} a {fmtData(f.fim_gozo)}</span>
                    ))}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {ehPrestadorPj && (
                  <button type="button" onClick={salvarNfPdf} disabled={gerandoNfPdf || !notaFiscalDetalhe}
                    className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold px-3 py-1.5 rounded-md">
                    {gerandoNfPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                    Salvar em PDF
                  </button>
                )}
                <button onClick={() => setDetalheAberto(null)} className="text-slate-400 hover:text-slate-600">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            {abaDetalhe === 'nf' ? (
              <div className="p-5 overflow-auto min-w-[860px]">
                {(() => {
                  // Quadros de anexos abaixo da tabela, lado a lado, cada um com Visualizar.
                  const funcId = detalheAberto.funcionario_id
                  const periodo = (detalheAberto.registros[0]?.periodo_inicio || '').slice(0, 7)
                  const notas = notaFiscalDetalhe?.emissao?.notas || []
                  const docsPrestador = documentosDoPrestador(docsExigidos, detalheAberto.registros.map(r => r.politica), periodo)
                  const doMes = anexosPj.filter(a => a.funcionario_id === funcId && a.periodo === periodo)
                  const cabecalho = (titulo, lista) => (
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5"><Paperclip className="h-3.5 w-3.5" /> {titulo}</h4>
                      <button type="button" onClick={() => setVerAnexos({ anexos: lista, titulo })} disabled={lista.length === 0}
                        title={lista.length === 0 ? 'Nenhum arquivo anexado ainda' : 'Abrir os arquivos'}
                        className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-700 border border-blue-200 bg-white hover:bg-blue-50 disabled:opacity-40 disabled:cursor-not-allowed px-2.5 py-1 rounded-md">
                        <Eye className="h-3.5 w-3.5" /> Visualizar ({lista.length})
                      </button>
                    </div>
                  )
                  const paineis = (
                    <div className="grid grid-cols-2 gap-5">
                      {/* order: Documentos das regras à esquerda, Notas Fiscais à direita. */}
                      <div className="space-y-2 order-2">
                        {cabecalho('Notas Fiscais anexadas', doMes.filter(a => a.tipo === 'NF'))}
                        {notas.length === 0 ? <p className="text-[11px] text-slate-400">Sem notas a emitir.</p> : notas.map(n => (
                          <AnexoPjSlot key={chaveNotaFiscal(n)} rotulo={n.nome} detalhe={`${n.cnpj ? `CNPJ ${fmtCnpj(n.cnpj)} · ` : ''}${fmtBRL(n.valor)}`}
                            anexos={anexosDaNota(anexosPj, n, funcId, periodo)}
                            dados={{ funcionarioId: funcId, periodo, tipo: 'NF', cnpj: chaveNotaFiscal(n), empresaNome: n.nome }}
                            onAlterado={carregarAnexosPj} />
                        ))}
                      </div>
                      <div className="space-y-2 order-1">
                        {cabecalho('Documentos', doMes.filter(a => a.tipo === 'DOCUMENTO'))}
                        {docsPrestador.length === 0 ? <p className="text-[11px] text-slate-400">Nenhum documento exigido deste prestador.</p> : docsPrestador.map(it => (
                          <AnexoPjSlot key={it.doc.id} rotulo={it.doc.nome} detalhe={origemDocumentoPj(it)} opcional={!it.doc.obrigatorio}
                            anexos={anexosDoDocumentoPj(doMes, it.doc, funcId, periodo)}
                            dados={dadosAnexoDocumento(it, funcId, periodo)}
                            podeEditar={false} onVisualizar={(lista, cab) => setVerAnexos({ anexos: lista, ...cab })}
                            onAlterado={carregarAnexosPj} />
                        ))}
                      </div>
                    </div>
                  )
                  return <><TabelaNotaFiscal nf={notaFiscalDetalhe} acaoLinha={botaoCalculoNf} /><div className="mt-5">{paineis}</div></>
                })()}
                {verAnexos && <VisualizadorAnexosPj anexos={verAnexos.anexos} titulo={verAnexos.titulo} subtitulo={verAnexos.subtitulo} cabecalhos={verAnexos.cabecalhos} onFechar={() => setVerAnexos(null)} />}
              </div>
            ) : (
            <div className="overflow-auto">
              <table className="text-left border-collapse min-w-[860px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[11px] font-semibold uppercase tracking-wider">
                    <th className="p-3">Nome / Cargo</th>
                    <th className="p-3">Comissão</th>
                    <th className="p-3">Período</th>
                    <th className="p-3 text-right">Base Comissão</th>
                    <th className="p-3 text-right">% Serviços</th>
                    <th className="p-3 text-right">% Peças</th>
                    <th className="p-3 text-right">% Total</th>
                    <th className="p-3 text-right">R$ Valor</th>
                    <th className="p-3 text-right">Valor Comissão</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
                  {linhasDetalhe.map((r, i) => r._variaveis ? (
                    <tr key={r.id} className="bg-indigo-50/30">
                      <td className="px-3 py-1.5 font-bold text-slate-900 whitespace-nowrap">
                        {i === 0 && (
                          <>
                            <span className="inline-block w-14 font-mono font-normal text-slate-400">{detalheAberto.registros[0]?.func?.codigo_funcionario || ''}</span>
                            {detalheAberto.funcionarioNome}
                          </>
                        )}
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        {codigoPolitica(r.politica) && <span className="font-mono font-semibold text-slate-400 mr-1.5">{codigoPolitica(r.politica)}</span>}
                        {r.comissaoDescricao}
                        <button type="button" onClick={() => setVariaveisModal(r)}
                          title="Visualizar de onde vêm os valores"
                          className="ml-1.5 align-middle inline-flex items-center justify-center w-5 h-5 rounded border border-indigo-200 bg-white text-indigo-600 hover:bg-indigo-50 transition-colors">
                          <Eye className="h-3 w-3" />
                        </button>
                        <div className="text-[10px] font-normal text-slate-400 mt-0.5">
                          {r.componentes.length} comissõe{r.componentes.length === 1 ? '' : 's'}: {[...new Set(r.componentes.map(x => codigoPolitica(x.politica)))].join(', ')}
                        </div>
                      </td>
                      <td className="px-3 py-1.5 font-mono whitespace-nowrap">{fmtData(r.periodo_inicio)} – {fmtData(r.periodo_fim)}</td>
                      <td /><td /><td /><td /><td />
                      <td className={`px-3 py-1.5 text-right font-mono font-semibold ${r.valor_comissao < 0 ? "text-rose-600" : "text-slate-800"}`}>{fmtBRL(r.valor_comissao)}</td>
                    </tr>
                  ) : (
                    <tr key={r.id}>
                      <td className="px-3 py-1.5 font-bold text-slate-900 whitespace-nowrap">
                        {i === 0 && (
                          <>
                            <span className="inline-block w-14 font-mono font-normal text-slate-400">{r.func?.codigo_funcionario || ''}</span>
                            {detalheAberto.funcionarioNome}
                          </>
                        )}
                      </td>
                      <td className="px-3 py-1.5 whitespace-nowrap">
                        {codigoPolitica(r.politica) && <span className="font-mono font-semibold text-slate-400 mr-1.5">{codigoPolitica(r.politica)}</span>}
                        {r.comissaoDescricao}
                        {r.politica?.usa_faixa === 'SIM' && r.politica.regra_comissao?.id && (
                          <button type="button"
                            onClick={() => {
                              const dc = r.detalhe_calculo || {}
                              setRegraModal({
                                nome: r.politica.regra_comissao.nome, baseNome: r.politica.base_calculo?.nome,
                                faixas: faixasDaRegra(r.politica, r.politica.regra_comissao.tipo_faixa === 'VALOR_FIXO_META' ? dc.valorFixo : r.percentual_aplicado),
                                porMeta: r.politica.regra_comissao.tipo_faixa !== 'VALOR',
                                tipoFaixa: r.politica.regra_comissao.tipo_faixa,
                                metaTipoLabel: (TIPOS_META_LABEL[r.politica.regra_comissao.meta_tipo] || r.politica.regra_comissao.meta_tipo) + (CAMPO_META_LABEL[r.politica.regra_comissao.meta_campo] || '') + (r.politica.regra_comissao.meta_equipe_agrupamento_ids?.length > 0 ? ' (soma da equipe)' : ''),
                                semMeta: dc.meta == null, meta: dc.meta, percentualAtingido: dc.percentualAtingido,
                                valorApurado: dc.valorApurado ?? r.valor_base, baseComissao: dc.valorApurado != null ? r.valor_base : null,
                                valorBruto: dc.valorBruto, descontoPct: dc.descontoPct,
                                segmentos: dc.segmentos, valorPorColuna: dc.valorPorColuna,
                                // Políticas marcadas na Regra (Base da Comissão), com o valor salvo de cada uma.
                                composicaoBase: (() => {
                                  const ids = new Set(r.politica.regra_comissao.base_politica_ids || [])
                                  if (ids.size === 0) return []
                                  return detalheAberto.registros
                                    .filter(x => x.politica && ids.has(x.politica.grupo_politica_id || x.politica.id))
                                    .map(x => ({ codigo: codigoPolitica(x.politica), descricao: x.comissaoDescricao, periodo: '', valor: x.valor_comissao }))
                                })(),
                              })
                            }}
                            title="Ver a regra desta comissão"
                            className="ml-1.5 align-middle inline-flex items-center justify-center w-5 h-5 rounded border border-indigo-200 bg-white text-indigo-600 hover:bg-indigo-50 transition-colors">
                            <Calculator className="h-3 w-3" />
                          </button>
                        )}
                        {temBaseCalculo(r) && (
                          <button type="button"
                            onClick={() => abrirBaseCalculo(r)}
                            title="Ver a base de cálculo desta comissão"
                            className="ml-1.5 align-middle inline-flex items-center justify-center w-5 h-5 rounded border border-blue-200 bg-white text-blue-600 hover:bg-blue-50 transition-colors">
                            <Calculator className="h-3 w-3" />
                          </button>
                        )}
                        {tipoComissaoPorBase(r.politica?.base_calculo) && (
                          <span className="italic text-slate-400"> ({tipoComissaoPorBase(r.politica?.base_calculo)})</span>
                        )}
                        {(r.politica?.codigo_rubrica || r.politica?.tipo_processo) && (
                          <div className="text-[10px] font-normal text-slate-400 mt-0.5">
                            {r.politica?.codigo_rubrica && (
                              <>Rubrica <span className="font-mono text-slate-500">{r.politica.codigo_rubrica}</span>
                                {mapas?.rubricasPorCodigo[r.politica.codigo_rubrica]?.descricao && <> — {mapas.rubricasPorCodigo[r.politica.codigo_rubrica].descricao}</>}
                              </>
                            )}
                            {r.politica?.codigo_rubrica && r.politica?.tipo_processo && <span className="mx-1">·</span>}
                            {r.politica?.tipo_processo && (
                              <>Tipo <span className="font-mono text-slate-500">{r.politica.tipo_processo}</span>
                                {mapas?.tiposProcessoPorCodigo[r.politica.tipo_processo]?.descricao && <> — {mapas.tiposProcessoPorCodigo[r.politica.tipo_processo].descricao}</>}
                              </>
                            )}
                          </div>
                        )}
                        {Array.isArray(r.detalhe_empresas) && r.detalhe_empresas.length > 0 && r.politica?.usa_faixa === 'SIM' && r.politica.regra_comissao?.id && (
                          <div className="mt-1 space-y-0.5">
                            {r.detalhe_empresas.map(d => (
                              <div key={d.empresa} className="text-[10px] font-normal text-slate-400">
                                {d.empresa}: Base <span className="text-slate-500">{fmtValorBase(r.politica?.base_calculo, d.valorBase)}</span>
                                <span className="text-slate-300"> → </span>
                                Comissão <span className="text-emerald-600 font-semibold">{fmtBRL(d.valorComissao)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-1.5 font-mono whitespace-nowrap">{fmtData(r.periodo_inicio)} – {fmtData(r.periodo_fim)}</td>
                      {/* Regra PJ: Base e %/R$ só na calculadora — na linha, apenas o valor final. */}
                      {r.politica?.prestacao_pj ? (
                        <><td /><td /><td /><td /><td /></>
                      ) : (
                        <>
                          <td className="px-3 py-1.5 text-right font-mono">{fmtValorBase(r.politica?.base_calculo, r.valor_base)}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{fmtPct(r.politica?.comissao_servicos)}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{fmtPct(r.politica?.comissao_pecas)}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{fmtPct(r.politica?.comissao_total)}</td>
                          <td className="px-3 py-1.5 text-right font-mono">{fmtBRL(r.politica?.comissao_valor != null ? parseFloat(r.politica.comissao_valor) : null)}</td>
                        </>
                      )}
                      <td className={`px-3 py-1.5 text-right font-mono font-semibold ${r.valor_comissao < 0 ? "text-rose-600" : "text-slate-800"}`}>{fmtBRL(r.valor_comissao)}</td>
                    </tr>
                  ))}
                  {linhasDetalhe.length > 1 && (
                    <tr className="bg-emerald-50/50">
                      <td colSpan="8" className="px-3 py-1.5 text-right text-[11px] font-bold text-slate-600">Total {detalheAberto.funcionarioNome}</td>
                      <td className="px-3 py-1.5 text-right font-mono font-bold text-emerald-700">{fmtBRL(detalheAberto.valorComissaoTotal)}</td>
                    </tr>
                  )}
                </tbody>
              </table>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 border-t border-slate-100 text-[11px] text-slate-400">
                <span>Calculado em <strong className="text-slate-600">{new Date(detalheAberto.calculadoEmMax).toLocaleString('pt-BR')}</strong></span>
              </div>
            </div>
            )}
          </div>
        </div>
      )}

      {/* VARIÁVEIS (Regra PJ) — composição da linha agrupada: cada comissão, base, % e valor */}
      {variaveisModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-[60] p-4" onClick={() => setVariaveisModal(null)}>
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-[720px] max-h-[85vh] shadow-xl flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50 shrink-0">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Eye className="h-4 w-4 text-indigo-600" />
                {codigoPolitica(variaveisModal.politica) && <span className="font-mono text-slate-400">{codigoPolitica(variaveisModal.politica)}</span>}
                {variaveisModal.comissaoDescricao}
              </h3>
              <button onClick={() => setVariaveisModal(null)} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-5 space-y-3 overflow-y-auto">
              {variaveisModal.componentes.map(r => {
                const pct = r.percentual_aplicado ?? r.politica?.comissao_total ?? r.politica?.comissao_pecas ?? r.politica?.comissao_servicos
                const empresas = (Array.isArray(r.detalhe_empresas) ? r.detalhe_empresas : [])
                  .filter(d => Math.round(Math.abs(Number(d.valorBase) || 0) * 100) !== 0 || Math.round(Math.abs(Number(d.valorComissao) || 0) * 100) !== 0)
                return (
                  <div key={r.id} className="rounded-md border border-slate-200">
                    <div className="flex items-center justify-between gap-3 px-3 py-2 bg-slate-50 border-b border-slate-100 text-xs">
                      <span className="font-semibold text-slate-800">
                        {codigoPolitica(r.politica) && <span className="font-mono text-slate-400 mr-1.5">{codigoPolitica(r.politica)}</span>}
                        {r.comissaoDescricao}
                      </span>
                      <span className="font-mono font-bold text-emerald-700 shrink-0">{fmtBRL(r.valor_comissao)}</span>
                    </div>
                    <div className="px-3 py-1.5 text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-0.5">
                      <span>Período <span className="font-mono text-slate-600">{fmtData(r.periodo_inicio)} – {fmtData(r.periodo_fim)}</span></span>
                      {r.politica?.base_calculo?.nome && <span>Base de Cálculo <span className="font-semibold text-slate-600">{r.politica.base_calculo.nome}</span></span>}
                      <span>Base <span className="font-mono text-slate-600">{fmtValorBase(r.politica?.base_calculo, r.valor_base)}</span></span>
                      {pct != null && <span>% <span className="font-mono text-slate-600">{fmtPct(pct)}</span></span>}
                    </div>
                    {empresas.length > 0 && (
                      <div className="divide-y divide-slate-100 border-t border-slate-100">
                        {empresas.map(d => (
                          <div key={d.empresa} className="flex items-center justify-between gap-3 px-3 py-1 text-[11px]">
                            <span className="text-slate-600">{d.empresa}</span>
                            <span className="text-slate-500 shrink-0">
                              Base <span className="font-mono text-slate-600">{fmtValorBase(r.politica?.base_calculo, d.valorBase)}</span>
                              <span className="text-slate-300"> → </span>
                              <span className="font-mono font-semibold text-emerald-600">{fmtBRL(d.valorComissao)}</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
              <div className="flex items-center justify-between px-3 py-2 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-bold">
                <span className="text-slate-700">Total {variaveisModal.comissaoDescricao}</span>
                <span className="font-mono text-emerald-700">{fmtBRL(variaveisModal.valor_comissao)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CALCULADORA "Regra da Comissão" — mesma telinha de Cálculo de Comissões, lendo
          detalhe_calculo já salvo (sem recalcular nada aqui). */}
      {regraModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setRegraModal(null)}>
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-[420px] shadow-xl overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Calculator className="h-4 w-4 text-indigo-600" /> Regra da Comissão
              </h3>
              <button onClick={() => setRegraModal(null)} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div className="text-sm font-bold text-slate-800">{regraModal.nome}</div>
              {regraModal.baseNome && (
                <div className="text-[11px] text-slate-500">Base de Cálculo: <span className="font-semibold text-slate-700">{regraModal.baseNome}</span></div>
              )}
              {regraModal.porMeta && (
                <div className="text-[11px] text-slate-500">Meta de Referência: <span className="font-semibold text-slate-700">{regraModal.metaTipoLabel}</span></div>
              )}
              {regraModal.porMeta && regraModal.semMeta && (
                <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-md px-3 py-2 text-amber-700 text-[11px] leading-relaxed">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" /> Sem meta cadastrada em Planejamento de Metas pra este funcionário/mês — comissão pendente.
                </div>
              )}
              <div className="rounded-md border border-slate-200 divide-y divide-slate-100">
                {regraModal.faixas.map((f, i) => (
                  <div key={i} className={`flex items-center justify-between px-3 py-2 text-xs ${f.aplicada ? 'bg-indigo-50' : ''}`}>
                    <span className={`font-mono ${f.aplicada ? 'font-bold text-indigo-700' : 'text-slate-600'}`}>{f.aplicada ? '▸ ' : ''}{f.texto}</span>
                    <span className={`font-mono font-bold ${f.aplicada ? 'text-indigo-700' : 'text-slate-500'}`}>{f.percentual}</span>
                  </div>
                ))}
              </div>
              {regraModal.valorPorColuna?.length > 0 && (
                <div className="rounded-md border border-slate-200 divide-y divide-slate-100">
                  {ordenarColunasBase(regraModal.valorPorColuna).map((col, i) => (
                    <div key={i} className="flex items-center justify-between px-3 py-2 text-xs">
                      <span className="font-mono text-slate-600">{rotuloColuna(col.coluna)}</span>
                      <span className="font-mono font-semibold text-slate-700">{fmtBRL(col.valor)}</span>
                    </div>
                  ))}
                  {regraModal.valorPorColuna.length > 1 && (
                    <div className="flex items-center justify-between px-3 py-2 text-xs bg-slate-50">
                      <span className="font-mono font-bold text-slate-700">Total</span>
                      <span className="font-mono font-bold text-slate-800">{fmtBRL(regraModal.valorPorColuna.reduce((s, c) => s + (Number(c.valor) || 0), 0))}</span>
                    </div>
                  )}
                </div>
              )}
              {regraModal.porMeta && (
                <div className="rounded-md border border-sky-200 overflow-hidden">
                  <div className="px-3 py-1.5 bg-sky-50 border-b border-sky-100 text-[10px] font-bold text-sky-700 uppercase tracking-wide">Valores apurados (comparados com a Meta)</div>
                  <div className="divide-y divide-slate-100">
                    {(regraModal.segmentos?.length > 0 ? regraModal.segmentos : [{ dataInicio: null, dataFim: null, valorBase: regraModal.valorBruto }]).map((s, i) => (
                      <div key={i} className="flex items-center justify-between px-3 py-1.5 text-[11px]">
                        <span className="font-mono text-slate-500">{s.dataInicio && s.dataFim ? `${fmtDiaMes(s.dataInicio)} a ${fmtDiaMes(s.dataFim)}` : 'Período apurado'}</span>
                        <span className="font-mono font-semibold text-slate-700">{fmtBRL(s.valorBase)}</span>
                      </div>
                    ))}
                    {!!regraModal.descontoPct && (
                      <>
                        <div className="flex items-center justify-between px-3 py-1.5 text-[11px]">
                          <span className="text-slate-500">Total bruto</span>
                          <span className="font-mono font-semibold text-slate-700">{fmtBRL(regraModal.valorBruto)}</span>
                        </div>
                        <div className="flex items-center justify-between px-3 py-1.5 text-[11px]">
                          <span className="text-amber-600">Desconto ({fmtPct(regraModal.descontoPct)})</span>
                          <span className="font-mono font-semibold text-amber-600">− {fmtBRL(regraModal.valorBruto - regraModal.valorApurado)}</span>
                        </div>
                        <div className="flex items-center justify-between px-3 py-1.5 text-[11px]">
                          <span className="font-semibold text-slate-600">Valor líquido</span>
                          <span className="font-mono font-bold text-slate-800">{fmtBRL(regraModal.valorApurado)}</span>
                        </div>
                      </>
                    )}
                    <div className="flex items-center justify-between px-3 py-1.5 bg-slate-50 text-[11px]">
                      <span className="font-semibold text-slate-600">Meta</span>
                      <span className={`font-mono font-semibold ${regraModal.semMeta ? 'text-amber-600' : 'text-slate-700'}`}>
                        {regraModal.semMeta ? 'Não cadastrada' : fmtBRL(regraModal.meta)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2 bg-sky-50 border-t border-sky-100 text-[11px] font-bold">
                    <span className="text-slate-700">{regraModal.descontoPct ? 'Comparado (líquido) · % Atingido' : 'Total apurado · % Atingido'}</span>
                    <span>
                      <span className="text-slate-800">{fmtBRL(regraModal.valorApurado)}</span>
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className="text-sky-700">
                        {regraModal.semMeta ? '—' : `${regraModal.percentualAtingido?.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`}
                      </span>
                    </span>
                  </div>
                </div>
              )}
              {!regraModal.porMeta && !!regraModal.descontoPct && (
                <div className="rounded-md border border-amber-200 bg-amber-50/60 px-3 py-2 text-[11px] text-slate-600 space-y-1">
                  <div className="flex items-center justify-between"><span>Valor bruto apurado</span><span className="font-mono font-semibold text-slate-700">{fmtBRL(regraModal.valorBruto)}</span></div>
                  <div className="flex items-center justify-between"><span className="text-amber-600">Desconto ({fmtPct(regraModal.descontoPct)})</span><span className="font-mono font-semibold text-amber-600">− {fmtBRL(regraModal.valorBruto - regraModal.valorApurado)}</span></div>
                  <div className="flex items-center justify-between"><span className="font-semibold text-slate-700">Valor líquido (usado na faixa)</span><span className="font-mono font-bold text-slate-800">{fmtBRL(regraModal.valorApurado)}</span></div>
                </div>
              )}
              {regraModal.porMeta && !regraModal.semMeta && regraModal.baseComissao != null && (
                <div className="rounded-md border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-[11px] text-slate-600 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span>Base da Comissão (soma das comissões das políticas selecionadas na Regra)</span>
                    <span className="font-mono font-bold text-emerald-700">{fmtBRL(regraModal.baseComissao)}</span>
                  </div>
                  {/* O que entra na soma: as políticas marcadas na Regra, com a comissão de cada uma. */}
                  {regraModal.composicaoBase?.length > 0 && (
                    <div className="border-t border-emerald-200 pt-1.5 space-y-0.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Entram nesta base</p>
                      {regraModal.composicaoBase.map((p, idx) => (
                        <div key={idx} className="flex items-center justify-between gap-3">
                          <span className="truncate">
                            {p.codigo && <span className="font-mono font-semibold text-slate-400 mr-1">{p.codigo}</span>}
                            {p.descricao}
                            {p.periodo && <span className="ml-1 text-[10px] font-semibold text-blue-600">{p.periodo}</span>}
                          </span>
                          <span className="font-mono text-slate-700 shrink-0">{p.valor == null ? '—' : fmtBRL(p.valor)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className="text-[10px] text-slate-400">
                {regraModal.tipoFaixa === 'VALOR_FIXO_META'
                  ? 'A primeira faixa cujo % de meta atingida casar paga esse valor FIXO em R$ — não multiplica nem depende de nenhuma outra política.'
                  : regraModal.porMeta
                  ? 'O percentual da primeira faixa cujo % de meta atingida casar é aplicado sobre a Base da Comissão (não sobre o valor apurado acima).'
                  : 'O percentual da primeira faixa que casar com o valor da Base é aplicado sobre o valor todo.'}
              </div>
            </div>
          </div>
        </div>
      )}

      {colunaModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={() => setColunaModal(null)}>
          <div className={`bg-white rounded-lg border border-slate-200 w-full ${colunaModal.bonificacao ? 'max-w-[860px]' : colunaModal.percentualPj ? 'max-w-[680px]' : colunaModal.conferencia ? 'max-w-[560px]' : 'max-w-[440px]'} shadow-xl overflow-hidden`} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Calculator className="h-4 w-4 text-blue-600" /> Base de Cálculo
              </h3>
              <button onClick={() => setColunaModal(null)} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-5 space-y-3">
              {colunaModal.baseNome && (
                <div className="text-[11px] text-slate-500">Base de Cálculo: <span className="font-semibold text-slate-700">{colunaModal.baseNome}</span></div>
              )}
              <TabelaBonificacao bonificacao={colunaModal.bonificacao} />
              <TabelaPercentualPJ percentualPj={colunaModal.percentualPj} />
              {colunaModal.colunas.length > 0 && (
                <div className="rounded-md border border-slate-200 divide-y divide-slate-100">
                  {ordenarColunasBase(colunaModal.colunas).map((col, i) => (
                    <div key={i} className="flex items-center justify-between px-3 py-2 text-xs">
                      <span className="font-mono text-slate-600">{col.coluna}</span>
                      <span className="font-mono font-semibold text-slate-700">{fmtBRL(col.valor)}</span>
                    </div>
                  ))}
                </div>
              )}
              {colunaModal.empresas?.length > 0 && (
                <div className="rounded-md border border-slate-200">
                  <p className="px-3 pt-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">Por empresa</p>
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {colunaModal.empresas.map(d => (
                      <div key={d.empresa} className="px-3 py-1.5 text-[11px]">
                        <div className="font-semibold text-slate-700">{d.empresa}</div>
                        <div className="flex items-center justify-between text-slate-500">
                          <span>Base <span className="font-mono text-slate-600">{d.base}</span></span>
                          <span>Comissão <span className="font-mono font-semibold text-emerald-600">{fmtBRL(d.valorComissao)}</span></span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between px-3 py-2 rounded-md bg-blue-50 border border-blue-200 text-xs font-bold">
                <span className="text-slate-700">Total (Base de Cálculo)</span>
                <span className="font-mono text-blue-700">{fmtBRL(colunaModal.total)}</span>
              </div>
              {colunaModal.conferencia && (
                <>
                  <ResumoRetroativos retroativos={colunaModal.conferencia.retroativos} retroTotal={colunaModal.conferencia.retroTotal}
                    valorComissao={colunaModal.valorComissao} temTitulos />
                  <div className="flex items-center justify-between px-3 py-2 rounded-md bg-emerald-50 border border-emerald-200 text-xs font-bold">
                    <span className="text-slate-700">Valor da Comissão</span>
                    <span className="font-mono text-emerald-700">{fmtBRL(colunaModal.valorComissao)}</span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}
