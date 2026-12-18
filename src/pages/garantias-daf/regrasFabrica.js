import { useEffect, useState } from 'react'
import { apiService } from '../../services/api'

// Regras da Fábrica (Guia de Bolso do Concessionário DAF 2026) — engrenagem → Regras da Fábrica (11/12/2026).
// Um valor só para cada regra, na linha única de gar_configuracoes (colunas fab_*). São os limites da DAF; as
// Regras e Metas (mês a mês) continuam sendo as metas internas, mais curtas.
// Usado em: Com Garantista (aviso "fora do prazo da DAF" e "acima de R$ 40 mil"), Na Oficina (acima de R$ 40 mil),
// Histórico de O.S. (peças em guarda), tela da garantia (checklist antes do SHC e data de descarte) e manual.
export const REGRAS_FABRICA_PADRAO = {
  fab_dias_shc: 15,
  fab_dias_pecas: 10,
  fab_dias_fiscal: 15,
  fab_dias_reapresentacao: 15,
  fab_dias_correcao_doc: 15,
  fab_valor_pre_autorizacao: 40000,
  fab_dias_guarda_pecas: 120,
}

// Lista da janela e do manual. controle: 'auto' = o portal confere com as datas da garantia; 'ref' = só referência
// (o portal não tem a data de início desse prazo).
export const ITENS_REGRAS_FABRICA = [
  { campo: 'fab_dias_shc', tipo: 'dias', titulo: 'Inserção da solicitação no SHC', regra: 'após o fim do reparo (fechamento da O.S.)', controle: 'auto',
    onde: 'Com Garantista: O.S. A Digitar sem Nº SG que passaram do prazo' },
  { campo: 'fab_dias_fiscal', tipo: 'dias', titulo: 'Envio de notas e documentos fiscais', regra: 'após a aprovação (status FA)', controle: 'auto',
    onde: 'Com Garantista: Aprovadas que passaram do prazo sem faturar e enviar' },
  { campo: 'fab_dias_reapresentacao', tipo: 'dias', titulo: 'Correção e reapresentação', regra: 'após a recusa (Data Final Avaliação)', controle: 'auto',
    onde: 'Com Garantista: Recusadas que passaram do prazo sem reapresentar' },
  { campo: 'fab_dias_pecas', tipo: 'dias', titulo: 'Envio dos dados para coleta ou retorno de peças', regra: 'após a solicitação', controle: 'ref',
    onde: 'Só referência: o portal não registra a coleta de peças' },
  { campo: 'fab_dias_correcao_doc', tipo: 'dias', titulo: 'Correção de documentos', regra: 'após a comunicação do erro', controle: 'ref',
    onde: 'Só referência: o portal não registra a comunicação do erro' },
  { campo: 'fab_valor_pre_autorizacao', tipo: 'valor', titulo: 'Pré-autorização da DAF', regra: 'valores acima deste, troca de conjunto principal ou casos complexos', controle: 'auto',
    onde: 'Na Oficina e Com Garantista: aviso das O.S. acima do valor' },
  { campo: 'fab_dias_guarda_pecas', tipo: 'dias', titulo: 'Guarda das peças da garantia', regra: 'depois do fim do reparo, identificadas, antes de descartar', controle: 'auto',
    onde: 'Histórico de O.S.: card Peças em guarda · tela da garantia: data de descarte' },
]

// Conferência antes de lançar no SHC (guia, item 10.1) — aba Análise, antes do Nº SG
export const CHECKLIST_SHC = [
  { chave: 'diagnostico', texto: 'Diagnóstico concluído', detalhe: 'falha e causa raiz identificadas' },
  { chave: 'reparo', texto: 'Reparo finalizado', detalhe: 'procedimento definido completamente executado' },
  { chave: 'falha', texto: 'Falha eliminada e reclamação resolvida', detalhe: 'testes funcionais feitos e solução confirmada' },
  { chave: 'documentacao', texto: 'Documentação e dados completos', detalhe: 'O.S., laudos e informações obrigatórias sem omissões' },
  { chave: 'pecas', texto: 'Peças e evidências disponíveis', detalhe: 'peças identificadas, fotos e relatórios' },
]
// Plano de Manutenção (G03 e G16, pedido de 18/12/2026): o garantista escolhe a modalidade e a conferência muda.
//   Preventiva (revisões) → evidências próprias abaixo; Corretiva → os mesmos 5 itens da garantia (CHECKLIST_SHC).
// A modalidade fica no próprio checklist_shc (campo "modalidade"), sem coluna nova.
export const SIGLAS_PLANO_MANUTENCAO = ['G03', 'G16']
export const ehPlanoManutencao = (sigla) => SIGLAS_PLANO_MANUTENCAO.includes(String(sigla || '').trim().toUpperCase())
export const MODALIDADES_PLANO = [
  { valor: 'preventiva', label: 'Preventiva', detalhe: 'revisões' },
  { valor: 'corretiva', label: 'Corretiva', detalhe: 'mesmos critérios da garantia' },
]
export const CHECKLIST_PREVENTIVA = [
  { chave: 'foto_placa', texto: 'Foto da placa do veículo', detalhe: 'placa legível' },
  { chave: 'foto_painel', texto: 'Foto do painel', detalhe: 'quilometragem/horas visíveis' },
  { chave: 'certificado', texto: 'Certificado de Garantia', detalhe: 'anexado ao processo' },
  { chave: 'registro_ocorrencia', texto: 'Registro de Ocorrência do Veículo', detalhe: 'anexado ao processo' },
]
// Itens que valem para a garantia: Plano de Manutenção sem modalidade → nenhum (precisa escolher primeiro)
export const itensChecklist = (c, sigla) => {
  if (!ehPlanoManutencao(sigla)) return CHECKLIST_SHC
  if (c?.modalidade === 'preventiva') return CHECKLIST_PREVENTIVA
  if (c?.modalidade === 'corretiva') return CHECKLIST_SHC
  return []
}
export const checklistCompleto = (c, sigla) => {
  const itens = itensChecklist(c, sigla)
  return itens.length > 0 && itens.every(i => !!c?.[i.chave])
}

export const EVENTO_REGRAS_FABRICA = 'garantias:regras-fabrica'

export function regrasFabricaDe(cfg) {
  const r = { ...REGRAS_FABRICA_PADRAO }
  for (const k of Object.keys(r)) if (cfg?.[k] != null && Number(cfg[k]) > 0) r[k] = Number(cfg[k])
  return r
}

// Lê as regras e atualiza quando a janela da engrenagem grava (evento EVENTO_REGRAS_FABRICA)
export function useRegrasFabrica() {
  const [regras, setRegras] = useState(REGRAS_FABRICA_PADRAO)
  useEffect(() => {
    let vivo = true
    const carregar = () => apiService.getConfiguracoesGarantias()
      .then(cfg => { if (vivo) setRegras(regrasFabricaDe(cfg)) })
      .catch(() => {})
    carregar()
    window.addEventListener(EVENTO_REGRAS_FABRICA, carregar)
    return () => { vivo = false; window.removeEventListener(EVENTO_REGRAS_FABRICA, carregar) }
  }, [])
  return regras
}

const hojeIso = () => new Date().toLocaleDateString('sv')
// Dias corridos pelo calendário entre a data (AAAA-MM-DD…) e hoje
export function diasDesde(data) {
  if (!data) return null
  return Math.round((new Date(hojeIso() + 'T12:00:00') - new Date(String(data).slice(0, 10) + 'T12:00:00')) / 86400000)
}
const somaDias = (data, n) => {
  const d = new Date(String(data).slice(0, 10) + 'T12:00:00'); d.setDate(d.getDate() + n)
  return d.toLocaleDateString('sv')
}

export const valorTotal = (g) => Number(g?.valor_pecas || 0) + Number(g?.valor_servicos || 0)
export const acimaPreAutorizacao = (valor, regras) => Number(valor || 0) > regras.fab_valor_pre_autorizacao

// Prazos da DAF vencidos de uma garantia ainda com o garantista. dataAprovacao = dia em que virou FA (log).
// Devolve [{ chave, texto }] — vazio quando está dentro dos prazos ou não há data para conferir.
export function foraPrazoFabrica(g, regras, dataAprovacao) {
  const out = []
  const s = g?.status_codigo
  const passou = (data, limite) => { const d = diasDesde(data); return d !== null && d > limite ? d : null }
  if (s === 'A' && !String(g.numero_sg ?? '').trim()) {
    const d = passou(g.data_fechamento_os, regras.fab_dias_shc)
    if (d !== null) out.push({ chave: 'shc', texto: `SHC: ${d} dias do fim do reparo (limite ${regras.fab_dias_shc})` })
  }
  if (s === 'FA') {
    const d = passou(dataAprovacao, regras.fab_dias_fiscal)
    if (d !== null) out.push({ chave: 'fiscal', texto: `Documentos fiscais: ${d} dias da aprovação (limite ${regras.fab_dias_fiscal})` })
  }
  if (s === 'FR' && !g.data_reapresentacao) {
    const d = passou(g.data_final_avaliacao || g.data_recusa, regras.fab_dias_reapresentacao)
    if (d !== null) out.push({ chave: 'reapresentacao', texto: `Reapresentação: ${d} dias da recusa (limite ${regras.fab_dias_reapresentacao})` })
  }
  return out
}

// Guarda das peças: do fim do reparo (fechamento da O.S.) + N dias. null sem data de fechamento.
export function guardaPecas(g, regras) {
  if (!g?.data_fechamento_os) return null
  const ate = somaDias(g.data_fechamento_os, regras.fab_dias_guarda_pecas)
  return { descartarApartir: ate, emGuarda: hojeIso() < ate, diasRestantes: -diasDesde(ate) }
}

export const fmtMoedaBR = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
