import { Router } from 'express'
import { getSupabaseAdmin } from '../services/supabaseAdmin.js'
import { getFiltroBoxOficina } from '../services/boxFuncionarios.js'
import { isConfigured } from '../services/graphClient.js'
import {
  getResultados, getBloco1, getBloco2,
  getBacklog,
  invalidateCache, SHEET_NAMES,
} from '../services/sharepointKpi.js'
import {
  getConsolidatedKpiData,
  listVendasProdutoFiles,
  clearExtractorCache,
  extractServicosOficina,
  listRecepcionistaFiles,
  listROF042Files,
  extractROF042,
  listROF096Files,
  extractROF096,
  extractBalcao,
  listVendedoresBalcao,
  extractPecasOficinaPorConsultor,
  extractPassagensConsultor,
  listConsultoresOficina,
  extractServicosPorConsultor,
  listConsultoresServicos,
  extractROF042PorMecanico,
  listMecanicosROF042,
  extractROF096PorMecanico,
  listMecanicosROF096,
  extractROF042PorData,
  extractROF096PorData,
  extractServicosOficinaPorData,
  extractFaturamentoEquipeOficina,
  extractFaturamentoEquipeOficinaPorData,
  extractROF096EquipeOficina,
  extractFaturamentoFunilariaPintura,
  extractFaturamentoFunilariaPinturaPorData,
  getAuditoriaPorData,
  extractBalcaoPorData,
} from '../services/sharepointExtractor.js'
import { CASA_EMPRESA_MAP, EMPRESAS_SYNC } from '../services/kpiEmpresas.js'
import {
  getCachePlanilha,
  getCacheExtrator,
  getStatusSincronizacao,
  executarSincronizacao,
  executarSincronizacaoCampanha,
  sincronizacaoEmAndamento,
  aoTerminarSincronizacao, executarSincronizacaoHonda, statusSincronizacaoHonda, aoTerminarSincronizacaoHonda } from '../services/kpiSyncService.js'
import { getPesos, setPesosMes, aplicarPesos } from '../services/kpiPesos.js'
import { getMetasManuais, setMetaManual, aplicarMetasManuais } from '../services/kpiMetasManuais.js'
import { getMetaPecasPeriodos, getMetaOficinaPeriodos, getMetaMecanicoPeriodos, getMetaMargemOficinaPeriodos, getMetaPecasBalcaoPeriodos, getMetaMargemBalcaoPeriodos, getMetaTrpPeriodos, getMetaTicketMedioPeriodos, getMetaPassagensPeriodos, getMetaFunilariaPeriodos, limparCacheMetas } from '../services/kpiMetas.js'
import { getIndicadoresGarantia } from '../services/kpiGarantias.js'
import { cacheSwr } from '../services/cacheSwr.js'
import { getAbsorcaoPosVenda, getBloco1Dre } from '../services/kpiAbsorcaoDre.js'
import { getTurnoverMatriz } from '../services/rhTurnover.js'
import { getNpsCsiDaf } from '../services/kpiNpsDaf.js'
import { getIndicadoresAuditoriaOs, normConsultor } from '../services/kpiAuditoriaOs.js'
import { getEficaciaProdutividadeMotos } from '../services/kpiProdutividadeConsultor.js'
import { getIndicadoresAgendamentoMotos, getTaxaCampanhasMotos } from '../services/kpiAgendamento.js'
import { getIndicadoresAuditoriaOsMotos, normConsultor as normConsultorAud } from '../services/kpiAuditoriaOs.js'
import { lerUltimaConsulta as lerContasReceberHonda } from '../services/hondaContasReceber.js'
import { numeroSemanaDoDia as semanaDoDiaHonda } from '../services/kpiSemanas.js'
import { getProdutividadeConsultores, metaProdutividadeRegrasCor, getEficaciaProdutividadePorCasa, getEficaciaProdutividadeCasas, getEficaciaProdutividadeMecanico, semAcento as semAcentoProd } from '../services/kpiProdutividadeConsultor.js'
import { getIndicadoresAgendamento, comMetasAtuaisAgendamento } from '../services/kpiAgendamento.js'
import { resultado as resultadoRotina } from '../services/monitorRotinas.js'
import { getIndicadoresPlanos, getPercentuaisPlanos, contarPlanosPorMes } from '../services/kpiPlanosManutencao.js'
import { getPossibilidadesEmpresas, getPessoasEmpresas, CASAS_POSSIBILIDADES } from '../services/kpiPossibilidades.js'
import { getValoresPossibilidades, getOficinaPorCasa, getTempoOficinaPorSetor, getFaturamentoSetorMecanica, getBalcaoPecas, getCasasPorPessoa, limparCachePossibilidades } from '../services/kpiPossibilidades.js'
import { mesesSelDe, comMesesSel, mesesSelAtual, periodoSelExtra, chaveSel, semMesesSel } from '../services/kpiMesesSel.js'
import { taxaSelDasContagens } from '../services/kpiAgendamento.js'

const router = Router()
// "Total selecionado" (27/12/2026): ?meses=11,12 (ou no corpo, na Campanha em lote) fica no contexto do pedido.
router.use((req, _res, next) => comMesesSel(mesesSelDe(req.query?.meses ?? req.body?.meses), next))

// Lê o cache (kpi_cache_extrator); se ainda não sincronizado para essa
// fonte/ano/empresa, cai no caminho ao vivo como rede de segurança.
async function getExtratorComCache(fonte, fn, ano, empresaChave, empresaFiltro) {
  const cache = await getCacheExtrator(fonte, ano, empresaChave)
  if (cache !== null) return cache
  return fn(ano, empresaFiltro)
}

function requireConfig(req, res, next) {
  if (!isConfigured()) {
    return res.status(503).json({
      error: 'sharepoint_not_configured',
      message: 'Credenciais Azure AD não configuradas. O frontend usará dados mock.',
    })
  }
  next()
}

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next)

const np = { meta: null, realizado: null }

// ── Template Bloco 3 PV — QuadroGerente[] sem valores; preenchido pelo SharePoint ──
const BLOCO3_PV_TEMPLATE = [
  {
    tituloGerente: 'GERENTE GERAL PÓS-VENDAS',
    cor: 'blue',
    kpis: [
      { id: 1, indicador: 'Faturamento Total Oficina (Peças + Serviços)', orientacao: '>', metrica: 'R$',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Margem Bruta Serviços',                        orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 3, indicador: 'Margem Bruta Peças Oficina',                   orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Produtividade e Eficiência da Oficina (29/12/2026, pedido do usuário): horas dos mecânicos das empresas marcadas
      // (todas = as 4 Trucks), mesma conta da tela Indicadores de Produtividade; meta = Regras de Cores da tela.
      // Indicadores dos gerentes abaixo dele (29/12/2026, pedido do usuário: o Gerente Geral tem os indicadores de
      // Serviço CG, Filiais e Processos e Qualidade), sempre das empresas marcadas (todas = as 4 Trucks).
      { id: 21, indicador: 'Eficácia da Oficina',                         orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 19, indicador: 'Produtividade da Oficina',                    orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 20, indicador: 'Eficiência da Oficina',                       orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Balcão (Faturamento e Margem Peças Balcão) NÃO entra: é indicador do gerente de Peças (29/12/2026, pedido do usuário).
      { id: 25, indicador: 'Taxa de Agendamento (Por Campanhas)',              orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 26, indicador: 'Taxa de Agendamento Ativo (Por Data Agendamento)', orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 27, indicador: 'Taxa de No-show (Por Data Agendamento)',           orientacao: '<', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // id 7 (Penetração Plano de Manutenção) trocado a pedido pelos indicadores do Consultor de Plano
      // (mesmos números e metas do BI Planos; ids novos para não herdar o peso do 7).
      { id: 10, indicador: 'Contratos novos',                             orientacao: '>', metrica: 'un',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 11, indicador: 'Contratos renovados',                         orientacao: '>', metrica: 'un',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 4, indicador: 'O.S. aberta sem veículo na oficina',           orientacao: '<', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 9, indicador: 'O.S. abertas >= 30 dias',                      orientacao: '<', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // id 6 (Recusa de Garantia) trocado a pedido pelo indicador do SETOR GARANTIA (todas as empresas; meta digitada).
      // Garantias com Digitação Atrasada (23/12/2026, pedido do usuário): mesmo número do Gerente de Processos e
      // Qualidade (Garantias DAF, empresas marcadas) e a meta das Regras e Metas de Garantias DAF; id novo.
      { id: 18, indicador: 'Garantias com Digitação Atrasada',                              orientacao: '<', metrica: 'un',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 24, indicador: 'Garantias Aguardando Aprovação DAF (fora do prazo)', orientacao: '<', metrica: 'un', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 12, indicador: 'Garantias Recusadas (fora do prazo)',       orientacao: '<', metrica: 'un',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 5, indicador: 'Absorção de Pós-Venda',                        orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 8, indicador: 'NPS (Net Promoter Score)',                    orientacao: '>', metrica: 'pts', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Pesquisa de Satisfação da Concessionária (23/12/2026): sem fonte por enquanto (em branco); id novo.
      { id: 13, indicador: 'Pesquisa de Satisfação da Concessionária', orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Auditoria Padrão de todas as lojas (23/12/2026): uma linha só, agrupada; para ver uma loja, usa o seletor de
      // empresa. Sem fonte por enquanto. (ids 15–17, das linhas por loja, retirados.)
      { id: 14, indicador: 'Auditoria Padrão',                     orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    tituloGerente: 'GERENTE DE SERVIÇO - CAMPO GRANDE',
    cor: 'indigo',
    kpis: [
      { id:  1, indicador: 'Faturamento Total Oficina (Peças + Serviços)', orientacao: '>', metrica: 'R$',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  2, indicador: 'Margem Bruta Serviços',                orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  3, indicador: 'Margem Bruta Peças Oficina',           orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  4, indicador: 'Eficácia da Oficina',                  orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  5, indicador: 'Produtividade da Oficina',             orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  6, indicador: 'O.S. aberta sem veículo na oficina',   orientacao: '<', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  7, indicador: 'O.S. >= 30 dias (% do Valor)',         orientacao: '<', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  8, indicador: 'Absorção de PV',                       orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  9, indicador: 'NPS Fábrica',                          orientacao: '>', metrica: 'pts', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Pesquisa de Satisfação da Concessionária (23/12/2026): sem fonte por enquanto (em branco); id novo.
      { id: 10, indicador: 'Pesquisa de Satisfação da Concessionária', orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    tituloGerente: 'GERENTE FILIAL - DOURADOS',
    cor: 'violet',
    kpis: [
      { id: 1, indicador: 'Faturamento Total Oficina (Peças + Serviços)',  orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Margem Bruta Serviços',           orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 3, indicador: 'Margem Bruta Peças Oficina',      orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 4, indicador: 'Eficácia da Oficina',             orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 5, indicador: 'Produtividade da Oficina',        orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 6, indicador: 'Faturamento Balcão',              orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  7, indicador: 'Margem Bruta Peças Balcão',             orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  8, indicador: 'O.S. aberta sem veículo na oficina',   orientacao: '<', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  9, indicador: 'O.S. >= 30 dias (% do Valor)',         orientacao: '<', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 10, indicador: 'Absorção de PV',                       orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 11, indicador: 'NPS Fábrica',                          orientacao: '>', metrica: 'pts', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Pesquisa de Satisfação da Concessionária (23/12/2026): sem fonte por enquanto (em branco); id novo.
      { id: 13, indicador: 'Pesquisa de Satisfação da Concessionária', orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 12, indicador: 'Auditoria Padrão',                     orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    tituloGerente: 'GERENTE FILIAL - TRÊS LAGOAS',
    cor: 'purple',
    kpis: [
      { id: 1, indicador: 'Faturamento Total Oficina (Peças + Serviços)', orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Margem Bruta Serviços',           orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 3, indicador: 'Margem Bruta Peças Oficina',      orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 4, indicador: 'Eficácia da Oficina',             orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 5, indicador: 'Produtividade da Oficina',        orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 6, indicador: 'Faturamento Balcão',              orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  7, indicador: 'Margem Bruta Peças Balcão',             orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  8, indicador: 'O.S. aberta sem veículo na oficina',   orientacao: '<', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  9, indicador: 'O.S. >= 30 dias (% do Valor)',         orientacao: '<', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 10, indicador: 'Absorção de PV',                       orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 11, indicador: 'NPS Fábrica',                          orientacao: '>', metrica: 'pts', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Pesquisa de Satisfação da Concessionária (23/12/2026): sem fonte por enquanto (em branco); id novo.
      { id: 13, indicador: 'Pesquisa de Satisfação da Concessionária', orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 12, indicador: 'Auditoria Padrão',                     orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    tituloGerente: 'GERENTE FILIAL - CHAPADÃO DO SUL',
    cor: 'fuchsia',
    kpis: [
      { id: 1, indicador: 'Faturamento Total Oficina (Peças + Serviços)', orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Margem Bruta Serviços',           orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 3, indicador: 'Margem Bruta Peças Oficina',      orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 4, indicador: 'Eficácia da Oficina',             orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 5, indicador: 'Produtividade da Oficina',        orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 6, indicador: 'Faturamento Balcão',              orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  7, indicador: 'Margem Bruta Peças Balcão',             orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  8, indicador: 'O.S. aberta sem veículo na oficina',   orientacao: '<', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id:  9, indicador: 'O.S. >= 30 dias (% do Valor)',         orientacao: '<', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 10, indicador: 'Absorção de PV',                       orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 11, indicador: 'NPS Fábrica',                          orientacao: '>', metrica: 'pts', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Pesquisa de Satisfação da Concessionária (23/12/2026): sem fonte por enquanto (em branco); id novo.
      { id: 13, indicador: 'Pesquisa de Satisfação da Concessionária', orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 12, indicador: 'Auditoria Padrão',                     orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    tituloGerente: 'GERENTE DE PROCESSOS E QUALIDADE',
    cor: 'teal',
    // ids 1 (O.S. de Garantia em Aberto), 2 (Agendamentos Ativos), 3 (Total Agendamento) e 4 (Penetração Plano de Manutenção) removidos a pedido; os demais mantêm o id (pesos e metas gravados por id).
    // A ordem da lista é a da tela (os de garantia primeiro); a coluna # mostra a posição.
    kpis: [
      // Mesmos indicadores do SETOR GARANTIA (kpiGarantias.js), todas as empresas ou a escolhida; meta digitada.
      { id: 11, indicador: 'Garantias com Digitação Atrasada',                   orientacao: '<', metrica: 'un',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 12, indicador: 'Garantias Aguardando Aprovação DAF (fora do prazo)', orientacao: '<', metrica: 'un', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Mesmos indicadores e metas do SETOR DE AGENDAMENTO DE SERVIÇOS (BI Agendamento; grupo todo).
      { id: 13, indicador: 'Taxa de Agendamento (Por Campanhas)',              orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 14, indicador: 'Taxa de Agendamento Ativo (Por Data Agendamento)', orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 15, indicador: 'Taxa de No-show (Por Data Agendamento)',           orientacao: '<', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Mesmos indicadores e metas do CONSULTOR DE PLANO DE MANUTENÇÃO (BI Planos; grupo todo).
      { id: 16, indicador: 'Contratos novos',     orientacao: '>', metrica: 'un', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 17, indicador: 'Contratos renovados', orientacao: '>', metrica: 'un', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // id 5 (Recusa de Garantia) trocado a pedido pelo indicador do SETOR GARANTIA (todas as empresas; meta de Garantias DAF).
      { id: 18, indicador: 'Garantias Recusadas (fora do prazo)',          orientacao: '<', metrica: 'un',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Auditoria Padrão agrupada (23/12/2026, pedido do usuário): uma linha só (id 6); para ver uma loja, usa o seletor
      // de empresa. Ids 7–9 (linhas por loja) retirados — não tinham peso nem meta gravados.
      { id:  6, indicador: 'Auditoria Padrão',                     orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 10, indicador: 'NPS Fábrica',                          orientacao: '>', metrica: 'pts', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
]

// ── Template Bloco 3 Peças — QuadroGerente[] sem valores; preenchido pelo SharePoint ─
const BLOCO3_PECAS_TEMPLATE = [
  {
    tituloGerente: 'GERENTE ATACADO PEÇAS',
    cor: 'blue',
    kpis: [
      { id: 1, indicador: 'Faturamento Total Peças Balcão',           orientacao: '>', metrica: 'R$',     metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Margem Bruta de Peças Balcão',            orientacao: '>', metrica: '%',      metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 3, indicador: 'Faturamento TRP',                         orientacao: '>', metrica: 'R$',     metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 4, indicador: 'Gestão de Clientes (Evolução Carteira)',  orientacao: '>', metrica: '%',      metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 5, indicador: 'Giro de Estoque',                         orientacao: '>', metrica: 'índice', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 6, indicador: 'Resultado de Auditoria',                  orientacao: '>', metrica: '%',      metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 7, indicador: 'Obsoletos',                               orientacao: '<', metrica: '%',      metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    tituloGerente: 'COORDENADOR ATACADO PEÇAS',
    cor: 'blue',
    kpis: [
      { id: 1, indicador: 'Faturamento Total Peças Balcão',           orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Margem Bruta de Peças Balcão',            orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 3, indicador: 'Faturamento TRP',                         orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 4, indicador: 'Ativação Clientes (Carteira Coordenador)', orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 5, indicador: 'Gestão de Clientes (Evolução Carteira)',  orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    tituloGerente: 'VENDEDOR DE PEÇAS',
    cor: 'indigo',
    kpis: [
      { id: 1, indicador: 'Faturamento Total Peças Balcão',            orientacao: '>', metrica: 'R$',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Margem Bruta de Peças Balcão',              orientacao: '>', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 3, indicador: 'Ticket Médio da Carteira',                  orientacao: '>', metrica: 'R$',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 4, indicador: 'Positivação de Clientes (Inativos e Leads)', orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 5, indicador: 'Índice de Devoluções (Vendedor)',           orientacao: '<', metrica: '%',   metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 6, indicador: 'CRM — Contatos de Relacionamento',          orientacao: '=', metrica: 'qtd', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    tituloGerente: 'GERENTE DE COMPRAS',
    cor: 'violet',
    kpis: [
      { id: 1, indicador: 'Giro de Estoque',                         orientacao: '>', metrica: 'índice', metaAnual: null, pesoObj: 0.50, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Gestão de Obsoletos',                     orientacao: '<', metrica: '%',      metaAnual: null, pesoObj: 0.15, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 3, indicador: 'MDI — Nível de Atendimento',              orientacao: '>', metrica: '%',      metaAnual: null, pesoObj: 0.10, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 4, indicador: 'Fluxo de Caixa (Compra vs. Venda)',       orientacao: '>', metrica: '%',      metaAnual: null, pesoObj: 0.20, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 5, indicador: 'Bônus Compra',                            orientacao: '>', metrica: 'R$',     metaAnual: null, pesoObj: 0.05, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    tituloGerente: 'SUPERVISÃO DE PEÇAS/ENCARREGADO ESTOQUE',
    cor: 'purple',
    kpis: [
      { id: 1, indicador: 'Acuracidade do Estoque (Auditoria)',      orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: 0.40, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Auditoria Ferramentas Especiais',         orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: 0.20, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 3, indicador: 'Controle dos Canhotos',                   orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: 0.20, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 4, indicador: 'Controle de Cascos',                      orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: 0.20, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    tituloGerente: 'ESTOQUISTA/AUXILIAR PEÇAS',
    cor: 'teal',
    kpis: [
      { id: 1, indicador: 'Divergência de Inventário (Faltas)',      orientacao: '<', metrica: '%',  metaAnual: null, pesoObj: 0.15, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Divergência de Inventário (Sobras)',      orientacao: '<', metrica: '%',  metaAnual: null, pesoObj: 0.15, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 3, indicador: 'Cumprimento de Inventário Cíclico',       orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: 0.30, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 4, indicador: 'Controle dos Canhotos',                   orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: 0.20, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 5, indicador: 'Controle de Cascos',                      orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: 0.20, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
]

/**
 * Injeta realizados do extractor nos quadros QuadroGerente[] do Bloco 3 PV.
 */
const ALL_MONTHS = ['m01','m02','m03','m04','m05','m06','m07','m08','m09','m10','m11','m12']
const ALL_WEEKS  = Array.from({length: 70}, (_, i) => `s${String(i + 1).padStart(2, '0')}`)

// Soma dois objetos de períodos campo a campo — inclui semanas s01..s52.
function sumPeriods(a, b) {
  if (!a && !b) return null
  const keys = ['q1','q2','q3','q4','fy',...ALL_MONTHS,...ALL_WEEKS,...periodoSelExtra()]
  const result = {}
  for (const k of keys) {
    const va = a?.[k] ?? null
    const vb = b?.[k] ?? null
    result[k] = (va === null && vb === null) ? null : (va ?? 0) + (vb ?? 0)
  }
  return result
}

// Injeta as metas aprovadas (kpiMetas.js) na coluna "Meta" de cada período,
// preservando o realizado já injetado. metas = null deixa tudo como está.
function injectMeta(kpi, metas) {
  if (!metas) return kpi
  const out = { ...kpi, metaAnual: metas.fy ?? kpi.metaAnual }
  for (const k of ['q1', 'q2', 'q3', 'q4', 'fy', ...ALL_MONTHS, ...ALL_WEEKS, ...periodoSelExtra()]) {
    out[k] = { ...(kpi[k] ?? { meta: null, realizado: null }), meta: metas[k] ?? null }
  }
  return out
}

function injectPeriods(kpi, src, fn) {
  src = src ?? {}
  const base = {
    q1: { ...kpi.q1, realizado: fn(src.q1) },
    q2: { ...kpi.q2, realizado: fn(src.q2) },
    q3: { ...kpi.q3, realizado: fn(src.q3) },
    q4: { ...kpi.q4, realizado: fn(src.q4) },
    fy: { ...kpi.fy, realizado: fn(src.fy) },
    ...(mesesSelAtual() ? { sel: { ...kpi.sel, realizado: fn(src.sel) } } : {}),
  }
  for (const m of ALL_MONTHS) {
    base[m] = { meta: kpi[m]?.meta ?? null, realizado: fn(src[m]) }
  }
  for (const s of ALL_WEEKS) {
    base[s] = { meta: null, realizado: fn(src?.[s]) }
  }
  return { ...kpi, ...base }
}

function mergeBloco3PV(quadros, pv, horas = null, meta = null, margem = null, metaBalcao = null, margemBalcao = null) {
  if (!pv && !horas) return quadros
  const r = (v) => (v != null ? Math.round(v) : null)
  const p = (v) => (v != null ? v : null)

  return quadros.map(quadro => {
    const kpis = quadro.kpis.map(kpi => {
      if (quadro.tituloGerente === 'GERENTE GERAL PÓS-VENDAS') {
        switch (kpi.id) {
          case 1: return injectMeta(injectPeriods(kpi, sumPeriods(pv?.faturamentoOficina, pv?.faturamentoBrutoServicos), r), meta)
          case 2: return injectMeta(injectPeriods(kpi, pv?.margemBrutaServicosRecep, p), margem?.servicos)
          case 3: return injectMeta(injectPeriods(kpi, pv?.margemBrutaPecasOficina, p), margem?.pecas)
        }
      }
      if (CASA_EMPRESA_MAP[quadro.tituloGerente]) {
        if (kpi.indicador === 'Faturamento Oficina (Serviços)') return injectPeriods(kpi, pv?.faturamentoBrutoServicos ?? {}, r)
        if (kpi.indicador === 'Faturamento Total Oficina (Peças + Serviços)') return injectMeta(injectPeriods(kpi, sumPeriods(pv?.faturamentoOficina, pv?.faturamentoBrutoServicos), r), meta)
        if (kpi.indicador === 'Faturamento Balcão')             return injectMeta(injectPeriods(kpi, pv?.faturamentoBalcao        ?? {}, r), metaBalcao)
        if (kpi.indicador === 'Margem Bruta Peças Balcão')    return injectMeta(injectPeriods(kpi, pv?.margemBrutaPecasBalcao   ?? {}, p), margemBalcao)
        if (kpi.indicador === 'Margem Bruta Serviços')          return injectMeta(injectPeriods(kpi, pv?.margemBrutaServicosRecep ?? {}, p), margem?.servicos)
        if (kpi.indicador === 'Margem Bruta Peças Oficina')     return injectMeta(injectPeriods(kpi, pv?.margemBrutaPecasOficina  ?? {}, p), margem?.pecas)
        if (kpi.indicador === 'Eficácia da Oficina')            return horas ? injectPeriods(kpi, horas.eficacia,      p) : kpi
        if (kpi.indicador === 'Produtividade da Oficina')       return horas ? injectPeriods(kpi, horas.produtividade, p) : kpi
      }
      return kpi
    })
    return { ...quadro, kpis }
  })
}

function computeHoras(rof042, rof096) {
  const hrVend  = rof042?.hrVend  ?? {}
  const hrAplic = rof042?.hrAplic ?? {}
  const disp    = rof096?.disponiveis ?? {}
  const keys    = [...new Set([...Object.keys(hrVend), ...Object.keys(hrAplic), ...Object.keys(disp)])]
  const eficacia = {}, produtividade = {}
  for (const k of keys) {
    const v = hrVend[k] ?? null, a = hrAplic[k] ?? null, d = disp[k] ?? null
    eficacia[k]     = (d != null && d > 0) ? (v ?? 0) / d * 100 : null
    produtividade[k] = (d != null && d > 0) ? (a ?? 0) / d * 100 : null
  }
  return { eficacia, produtividade }
}

/**
 * Injeta realizados do extractor nos quadros QuadroGerente[] do Bloco 3 Peças.
 * balcaoTodas    = Balcão agregado de TODAS as lojas (mesma fonte dos Indicadores
 *                  8 e 9 da Auditoria — extractBalcao sem filtro de empresa), usado
 *                  no Faturamento Total Peças Balcão e Margem Bruta de Peças Balcão
 *                  do GERENTE e COORDENADOR ATACADO PEÇAS.
 * balcaoVendedor = mesma fonte, mas filtrada pelo vendedor selecionado na tela (ou
 *                  igual a balcaoTodas quando nenhum vendedor está selecionado) —
 *                  usado só no quadro VENDEDOR DE PEÇAS.
 * metaTodos / metaVendedor = metas aprovadas de Peças (Total Grupo → Gestão de
 *                  Aprovação) no mesmo recorte: soma de todos os vendedores ou só o
 *                  vendedor selecionado. Alimentam a coluna Meta do Faturamento Total
 *                  Peças Balcão.
 */
function mergeBloco3Pecas(quadros, pecas, balcaoTodas, balcaoVendedor, metaTodos, metaVendedor, margemTodos = null, margemVendedor = null, trpTodos = null) {
  if (!pecas && !balcaoTodas) return quadros
  const r = (v) => (v != null ? Math.round(v) : null)
  const p = (v) => (v != null ? v : null)
  const isAtacado = (t) => t === 'GERENTE ATACADO PEÇAS' || t === 'COORDENADOR ATACADO PEÇAS'

  return quadros.map(quadro => {
    const ehVendedor = quadro.tituloGerente === 'VENDEDOR DE PEÇAS'
    const balcaoFonte = ehVendedor ? balcaoVendedor : balcaoTodas
    const metaFonte   = ehVendedor ? metaVendedor   : metaTodos
    const margemFonte = ehVendedor ? margemVendedor : margemTodos
    const kpis = quadro.kpis.map(kpi => {
      if ((isAtacado(quadro.tituloGerente) || ehVendedor) && kpi.id === 1) {
        return injectMeta(injectPeriods(kpi, balcaoFonte?.liquido, r), metaFonte)
      }
      if ((isAtacado(quadro.tituloGerente) || ehVendedor) && kpi.id === 2) {
        return injectMeta(injectPeriods(kpi, balcaoFonte?.margemPct, p), margemFonte)
      }
      if (pecas && isAtacado(quadro.tituloGerente)) {
        switch (kpi.id) {
          case 3: return injectMeta(injectPeriods(kpi, pecas.faturamentoTrp, r), trpTodos)
        }
      }
      return kpi
    })
    return { ...quadro, kpis }
  })
}

// ── Template Bloco 3 Serviços — CONSULTOR DE SERVIÇOS + MECÂNICO ────────────
const BLOCO_SERVICOS_TEMPLATE = [
  {
    tituloGerente: 'CONSULTOR DE SERVIÇOS',
    cor: 'blue',
    kpis: [
      { id: 1, indicador: 'Faturamento Total Oficina (Peças + Serviços)', orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Margem Bruta Serviços',                        orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 3, indicador: 'Margem Bruta Peças Oficina',                   orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Ticket Médio logo abaixo da Margem Bruta Peças Oficina (pedido do usuário, 13/11/2026). O id não
      // muda (pesos e metas gravados por ele); a tela numera pela posição.
      { id: 7, indicador: 'Ticket Médio da Oficina',                      orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 4, indicador: 'Produtividade da Oficina',                     orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 5, indicador: 'O.S. aberta sem veículo na oficina',           orientacao: '<', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 6, indicador: 'O.S. >= 30 dias (% do Valor)',                 orientacao: '<', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    // Total do grupo (o CRM DAF não traz a empresa), mesma regra e metas do BI Planos de Manutenção —
    // ver kpiPlanosManutencao.js.
    tituloGerente: 'CONSULTOR DE PLANO DE MANUTENÇÃO',
    cor: 'blue',
    kpis: [
      { id: 1, indicador: 'Contratos novos',     orientacao: '>', metrica: 'un', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Contratos renovados', orientacao: '>', metrica: 'un', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    tituloGerente: 'MECÂNICO',
    cor: 'indigo',
    kpis: [
      { id: 1, indicador: 'Faturamento Total Oficina (Serviços)', orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Eficácia % (23/11/2026, era 'Eficácia da Oficina' — aba Individual): mesma conta, só o nome.
      { id: 2, indicador: 'Eficácia %',                           orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Eficiência % (23/11/2026, no lugar de Produtividade da Oficina): Horas Vendidas ÷ Horas Gastas do mecânico
      // (tela Indicadores de Produtividade › Mecânicos). Mesmo id 3 — o peso gravado continua valendo.
      { id: 3, indicador: 'Eficiência %',                         orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    // Sem seletor de pessoa (cargo único por casa) — exige empresa, igual SETOR DE MECÂNICA.
    // Mesmo filtro do indicador 15 da Fontes (departamento Oficina/setor Mecânica), não o de Box.
    tituloGerente: 'CHEFE DE OFICINA',
    cor: 'purple',
    kpis: [
      { id: 1, indicador: 'Faturamento Total Oficina (Equipe)', orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Eficácia da Oficina',                 orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np }, // líder: mantém 'Eficácia da Oficina' (só o Mecânico usa 'Eficácia %')
    ],
  },
  {
    // MECÂNICO SÊNIOR LÍDER (25/11/2026, aba Individual): cargo de Chapadão do Sul — fixo nela, sem seletor.
    // Faturamento Total Oficina (Peças + Serviços) = linha OFICINA da Possibilidades em Chapadão, com a meta aprovada da
    // oficina da empresa — mesma conta do GERENTE FILIAL - CHAPADÃO DO SUL (25/11/2026; antes, setor Mecânica).
    // Eficácia = total da empresa na tela Indicadores de Produtividade (meta das Regras de Cores).
    tituloGerente: 'MECÂNICO SÊNIOR LÍDER',
    cor: 'purple',
    kpis: [
      { id: 1, indicador: 'Faturamento Total Oficina (Peças + Serviços)', orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Eficácia da Oficina',       orientacao: '>', metrica: '%',  metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    // Total da oficina (todos os mecânicos) — sem seletor de pessoa; não muda se um mecânico
    // for selecionado no quadro MECÂNICO acima (ver montarOficinaBloco3Servicos).
    tituloGerente: 'SETOR DE MECÂNICA',
    cor: 'teal',
    kpis: [
      // Faturamento da equipe de mecânica (23/12/2026, pedido do usuário — unifica com o CHEFE DE OFICINA): setor
      // Mecânica da Possibilidades nas empresas marcadas; meta = aprovada da oficina, sem o "Produtivo Não Associado".
      { id: 2, indicador: 'Faturamento Total Oficina (Mecânica)', orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 1, indicador: 'Eficácia da Oficina', orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    // Sem seletor de pessoa — exige empresa, igual SETOR DE MECÂNICA/CHEFE DE OFICINA. Mesmo
    // cálculo do indicador 14 da Fontes (Tipo de O.S. = departamento Oficina/setor Funilaria-Pintura).
    tituloGerente: 'SETOR FUNILARIA/PINTURA',
    cor: 'amber',
    kpis: [
      { id: 1, indicador: 'Faturamento Total Funilaria/Pintura (Departamento)', orientacao: '>', metrica: 'R$', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    // Sem seletor de pessoa — exige empresa, igual aos outros setores. Contagem de O.S. de garantia
    // (gar_garantias) pelas regras da tela Garantias DAF Aberto — ver kpiGarantias.js.
    tituloGerente: 'SETOR GARANTIA',
    cor: 'rose',
    kpis: [
      { id: 1, indicador: 'Garantias com Digitação Atrasada',                              orientacao: '<', metrica: 'un', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Garantias Aguardando Aprovação DAF (fora do prazo)',          orientacao: '<', metrica: 'un', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Cards "Aprovada" e "Recusas › Fora do prazo" da tela de Garantias (quantidade de O.S.).
      { id: 3, indicador: 'Garantias Aprovada sem Faturamento',                        orientacao: '<', metrica: 'un', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 4, indicador: 'Garantias Recusadas (fora do prazo)',             orientacao: '<', metrica: 'un', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      // Card "Vencidos" da aba Títulos a Receber (RFN003): só período atual (sem histórico no arquivo).
      { id: 5, indicador: 'Garantias a Receber Vencidas',                     orientacao: '<', metrica: 'un', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
  {
    // Sem seletor (todas as empresas): mesmos indicadores e metas do BI Agendamento de Serviços — ver kpiAgendamento.js.
    tituloGerente: 'SETOR DE AGENDAMENTO DE SERVIÇOS',
    cor: 'emerald',
    kpis: [
      { id: 1, indicador: 'Taxa de Agendamento (Por Campanhas)',            orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 2, indicador: 'Taxa de Agendamento Ativo (Por Data Agendamento)', orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
      { id: 3, indicador: 'Taxa de No-show (Por Data Agendamento)',         orientacao: '<', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np },
    ],
  },
]

/**
 * Injeta realizados nos quadros do Bloco 3 Serviços.
 * consultorData = { pecasOficina, servicos } já filtrados pelo Consultor selecionado
 *                 (ou agregado de todos, sem seleção) — RPR001 linhas de Oficina +
 *                 Recepcionista, mesma dupla fonte do Faturamento Total Oficina do
 *                 Gerente Geral Pós-Venda.
 * mecanicoData  = { vlLiquido, eficacia, produtividade } já filtrados pelo Mecânico
 *                 selecionado (ROF042 "Produtivo" + ROF096 "Usuario_Nome").
 * metaConsultor = meta de Faturamento Total Oficina (fato_metas_publicadas, tipo
 *                 'consultor' sem seleção = todos os tipos mecanico+funilaria+
 *                 terceiros; com consultor selecionado = só a meta dele).
 */
// Ticket médio do consultor = faturamento da oficina (peças líquidas + serviços) ÷ OS únicas (passagens).
function ticketMedioConsultor(consultorData) {
  const fat = sumPeriods(consultorData?.pecasOficina?.liquido, consultorData?.servicos?.faturamentoBruto) ?? {}
  const pas = consultorData?.pecasOficina?.passagens ?? {}
  const out = {}
  for (const k of new Set([...Object.keys(fat), ...Object.keys(pas)])) {
    out[k] = (pas[k] > 0 && fat[k] != null) ? fat[k] / pas[k] : null
  }
  return out
}

function mergeBlocoServicos(quadros, consultorData, mecanicoData, metaConsultor, metaMecanico, margemConsultor = null, metaTicket = null, oficinaData = null, chefeOficinaData = null, depFunilariaData = null, garantiaData = null, planosData = null, agendamentoData = null) {
  const r = (v) => (v != null ? Math.round(v) : null)
  const p = (v) => (v != null ? v : null)

  return quadros.map(quadro => {
    if (quadro.tituloGerente === 'CONSULTOR DE SERVIÇOS') {
      const kpis = quadro.kpis.map(kpi => {
        switch (kpi.id) {
          case 1: return injectMeta(injectPeriods(kpi, sumPeriods(consultorData?.pecasOficina?.liquido, consultorData?.servicos?.faturamentoBruto), r), metaConsultor)
          case 2: return injectMeta(injectPeriods(kpi, consultorData?.servicos?.margemBruta ?? {}, p), margemConsultor?.servicos)
          case 3: return injectMeta(injectPeriods(kpi, consultorData?.pecasOficina?.margemPct ?? {}, p), margemConsultor?.pecas)
          case 7: return injectMeta(injectPeriods(kpi, ticketMedioConsultor(consultorData), r), metaTicket)
        }
        return kpi
      })
      return { ...quadro, kpis }
    }
    if (quadro.tituloGerente === 'MECÂNICO') {
      const kpis = quadro.kpis.map(kpi => {
        switch (kpi.id) {
          case 1: return injectMeta(injectPeriods(kpi, mecanicoData?.vlLiquido ?? {}, r), metaMecanico)
          case 2: return injectPeriods(kpi, mecanicoData?.eficacia ?? {}, p)
          case 3: return injectPeriods(kpi, mecanicoData?.produtividade ?? {}, p)
        }
        return kpi
      })
      return { ...quadro, kpis }
    }
    if (quadro.tituloGerente === 'SETOR DE MECÂNICA') {
      const kpis = quadro.kpis.map(kpi => {
        if (kpi.id === 1) return injectPeriods(kpi, oficinaData?.eficacia ?? {}, p)
        return kpi
      })
      return { ...quadro, kpis }
    }
    if (quadro.tituloGerente === 'CHEFE DE OFICINA') {
      const kpis = quadro.kpis.map(kpi => {
        if (kpi.id === 1) return injectMeta(injectPeriods(kpi, chefeOficinaData?.faturamento ?? {}, r), chefeOficinaData?.metaFaturamento)
        if (kpi.id === 2) return injectPeriods(kpi, chefeOficinaData?.eficacia    ?? {}, p)
        return kpi
      })
      return { ...quadro, kpis }
    }
    if (quadro.tituloGerente === 'SETOR FUNILARIA/PINTURA') {
      const kpis = quadro.kpis.map(kpi => {
        if (kpi.id === 1) return injectMeta(injectPeriods(kpi, depFunilariaData?.liquido ?? {}, r), depFunilariaData?.meta)
        return kpi
      })
      return { ...quadro, kpis }
    }
    if (quadro.tituloGerente === 'CONSULTOR DE PLANO DE MANUTENÇÃO') {
      const kpis = quadro.kpis.map(kpi => {
        const d = kpi.id === 1 ? planosData?.novos : kpi.id === 2 ? planosData?.renovados : null
        return d ? injectMeta(injectPeriods(kpi, d.realizado, p), d.meta) : kpi
      })
      return { ...quadro, kpis }
    }
    if (quadro.tituloGerente === 'SETOR DE AGENDAMENTO DE SERVIÇOS') {
      const kpis = quadro.kpis.map(kpi => {
        const d = kpi.id === 1 ? agendamentoData?.taxaAgendamento : kpi.id === 2 ? agendamentoData?.taxaAtivo : kpi.id === 3 ? agendamentoData?.taxaNoShow : null
        return d ? injectMeta(injectPeriods(kpi, d.realizado, p), d.meta) : kpi
      })
      return { ...quadro, kpis }
    }
    if (quadro.tituloGerente === 'SETOR GARANTIA') {
      const kpis = quadro.kpis.map(kpi => {
        if (kpi.id === 1) return injectMeta(injectPeriods(kpi, garantiaData?.digitacaoAtrasada ?? {}, p), garantiaData?.metas?.digitacaoAtrasada)
        if (kpi.id === 2) return injectMeta(injectPeriods(kpi, garantiaData?.aguardandoForaPrazo ?? {}, p), garantiaData?.metas?.aguardandoForaPrazo)
        if (kpi.id === 3) return injectMeta(injectPeriods(kpi, garantiaData?.aprovadaSemFaturamento ?? {}, p), garantiaData?.metas?.aprovadaSemFaturamento)
        if (kpi.id === 4) return injectMeta(injectPeriods(kpi, garantiaData?.recusadaForaPrazo ?? {}, p), garantiaData?.metas?.recusadaForaPrazo)
        if (kpi.id === 5) return injectMeta(injectPeriods(kpi, garantiaData?.titulosVencidos ?? {}, p), garantiaData?.metas?.titulosVencidos)
        return kpi
      })
      return { ...quadro, kpis }
    }
    return quadro
  })
}

router.get('/status', (req, res) => {
  res.json({ configured: isConfigured(), sheets: SHEET_NAMES, cacheTtlMin: parseInt(process.env.KPI_CACHE_TTL_MIN || '10') })
})

router.get('/bloco3-pos-venda', requireConfig, wrap(async (req, res) => {
  const year = parseInt(req.query.year) || new Date().getFullYear()
  res.json(await quadrosBloco3PosVenda({ year, refresh: !!req.query.refresh, empresaQualidade: req.query.empresaQualidade || null, empresas: req.query.empresas || null, incluirHoje: !!req.query.incluirHoje }))
}))

// Quadros dos gerentes (Bloco 3 - Serviços, parte Pós-Venda) com pesos e metas manuais. A base (realizado
// + metas aprovadas) fica guardada como a do Bloco 3 - Serviços: antes era montada a cada pedido (a
// Campanha pedia uma vez por função de gerente).
// empresaQualidade: seletor de empresa do GERENTE DE PROCESSOS E QUALIDADE ('CAMPO GRANDE'…); vazio = todas somadas.
// incluirHoje: período em andamento até agora; padrão até ONTEM (Matriz › Considerar o dia atual).
// empresas (23/11/2026, seletor de empresas DAF da Matriz): casas marcadas ('DOURADOS,TRÊS LAGOAS'; vazio/'TODAS' = todas).
// O Gerente Geral e o Gerente de Processos e Qualidade passam a mostrar só essas casas: Faturamento/Margens
// (Possibilidades) e as metas aprovadas delas, O.S. da Auditoria e Garantias. Agendamento e Planos de Manutenção
// continuam do grupo todo (as fontes não trazem a empresa).
async function quadrosBloco3PosVenda({ year, refresh = false, fundo = false, empresaQualidade = null, empresas = null, incluirHoje = false }) {
  if (refresh) limparCachePossibilidades()
  const casasSel = (empresas && empresas !== EMPRESA_TODAS) ? String(empresas).split(',').map(x => x.trim()).filter(Boolean) : null
  const nomesSel = casasSel ? casasSel.map(c => EMPRESA_KEY_TO_RECEP[c] || c) : null
  const [base, garantia, agendamento, planos, auditoriaOsTodas, oficinaPoss, efProdCasa, metaFatSel, margemSel] = await Promise.all([
    // v2 (14/11/2026): metas do Gerente Geral só Trucks — base guardada antes disso tinha a meta com Motos.
    obterBaseBloco3Servicos(`bloco3-posvenda-v2|${year}`, () => montarBaseBloco3PosVenda(year), { refresh, checarMetas: metasModo(fundo) }),
    // GERENTE DE PROCESSOS E QUALIDADE › Digitação Atrasada / Aguardando Aprovação DAF (fora do prazo): as garantias
    // de todas as empresas ou da escolhida (lidas na hora, como no SETOR GARANTIA — consulta leve no Supabase).
    (casasSel
      ? Promise.all(casasSel.map(c => getIndicadoresGarantia(year, c, { incluirHoje }).catch(() => null))).then(somarGarantias)
      : getIndicadoresGarantia(year, empresaQualidade || null, { incluirHoje })
    ).catch(err => { console.error('[bloco3-pos-venda] garantias:', err.message); return null }),
    // Agendamento (grupo todo — o relatório não traz a empresa): base guardada + metas do BI na hora.
    baseAgendamentoServicos(year, { refresh, incluirHoje }).then(comMetasAtuaisAgendamento)
      .catch(err => { console.error('[bloco3-pos-venda] agendamento:', err.message); return null }),
    // Planos de manutenção: contagens guardadas + metas do BI na hora (como no Consultor de Plano).
    basePlanosServicos(year, { refresh, incluirHoje }).then(meses => getIndicadoresPlanos(year, meses))
      .catch(err => { console.error('[bloco3-pos-venda] planos:', err.message); return null }),
    // Auditoria O.S. Aberta (aud_*): O.S. sem veículo e 30+ dias, por empresa e grupo — lida na hora.
    getIndicadoresAuditoriaOs(year, { incluirHoje }).catch(err => { console.error('[bloco3-pos-venda] auditoria O.S.:', err.message); return null }),
    // Faturamento Total Oficina e Margens (Serviços / Peças Oficina): linha OFICINA do BI Possibilidades.
    getOficinaPorCasa(year, { incluirHoje, casas: casasSel }).catch(err => { console.error('[bloco3-pos-venda] possibilidades:', err.message); return null }),
    // Eficácia / Produtividade da Oficina dos gerentes de loja: tela Indicadores de Produtividade (total da empresa).
    getEficaciaProdutividadePorCasa(year, { incluirHoje }).catch(err => { console.error('[bloco3-pos-venda] indicadores produtividade:', err.message); return null }),
    // Metas aprovadas (Faturamento Oficina e Margens) só das casas marcadas — Gerente Geral.
    nomesSel ? getMetaOficinaPeriodos(year, { empresaNome: nomesSel }).catch(() => null) : null,
    nomesSel ? getMetaMargemOficinaPeriodos(year, { empresaNome: nomesSel }).catch(() => null) : null,
  ])
  // Auditoria O.S. do Gerente Geral: só as casas marcadas (última auditoria de cada uma, somadas).
  const auditoriaOs = (casasSel && auditoriaOsTodas?.casasSel) ? { ...auditoriaOsTodas, grupo: auditoriaOsTodas.casasSel(casasSel) } : auditoriaOsTodas
  // Base guardada antes de um quadro ser renomeado: passa para o nome novo (QUADROS_NOME_ANTIGO).
  const baseNomesNovos = base.map(q => (QUADROS_NOME_ANTIGO[q.tituloGerente] ? { ...q, tituloGerente: QUADROS_NOME_ANTIGO[q.tituloGerente] } : q))
  // Base guardada antes de um indicador novo existir (ex.: Pesquisa de Satisfação, 23/12/2026): completa pelo template.
  const PV_IDS_RETIRADOS = new Set(['GERENTE GERAL PÓS-VENDAS|15', 'GERENTE GERAL PÓS-VENDAS|16', 'GERENTE GERAL PÓS-VENDAS|17',
    'GERENTE GERAL PÓS-VENDAS|22', 'GERENTE GERAL PÓS-VENDAS|23', // Balcão: indicador do gerente de Peças (29/12/2026)
    'GERENTE DE PROCESSOS E QUALIDADE|7', 'GERENTE DE PROCESSOS E QUALIDADE|8', 'GERENTE DE PROCESSOS E QUALIDADE|9'])
  const PV_NOME_DO_MODELO = new Set(['GERENTE GERAL PÓS-VENDAS|14', 'GERENTE DE PROCESSOS E QUALIDADE|6'])
  const completarPeloTemplate = (q) => {
    const tpl = BLOCO3_PV_TEMPLATE.find(t => t.tituloGerente === q.tituloGerente)
    if (!tpl) return q
    const porId = new Map(q.kpis.map(k => [k.id, k]))
    // Auditoria Padrão agrupada leva o nome novo do modelo; linhas retiradas do modelo não voltam da base guardada.
    const kpis = tpl.kpis.map(k => (porId.has(k.id) ? (PV_NOME_DO_MODELO.has(`${q.tituloGerente}|${k.id}`) ? { ...porId.get(k.id), indicador: k.indicador } : porId.get(k.id)) : JSON.parse(JSON.stringify(k))))
    for (const k of q.kpis) if (!tpl.kpis.some(t => t.id === k.id) && !PV_IDS_RETIRADOS.has(`${q.tituloGerente}|${k.id}`)) kpis.push(k)
    return { ...q, kpis }
  }
  let quadros = comGarantiasQualidade(baseNomesNovos.map(completarPeloTemplate), garantia, agendamento, planos, auditoriaOs)
    .map(q => comPossibilidadesGerentes(q, oficinaPoss, casasSel ? casasSel.join(',') : 'TODAS'))
    .map(q => {
      if (!casasSel || q.tituloGerente !== 'GERENTE GERAL PÓS-VENDAS') return q
      const metas = { 'Faturamento Total Oficina (Peças + Serviços)': metaFatSel, 'Margem Bruta Serviços': margemSel?.servicos, 'Margem Bruta Peças Oficina': margemSel?.pecas }
      return { ...q, kpis: q.kpis.map(k => (k.indicador in metas ? injectMeta(k, metas[k.indicador] || {}) : k)) }
    })
    .map(q => {
      const v = efProdCasa?.[CASA_DO_GERENTE[q.tituloGerente]]
      return v ? comRealizadoDe(q, { 'Eficácia da Oficina': v.eficacia, 'Produtividade da Oficina': v.produtividade }) : q
    })
  // Gerente Geral › Produtividade / Eficiência da Oficina (29/12/2026): empresas marcadas (horas somadas) ou as 4 Trucks.
  const efProdGeral = casasSel ? await getEficaciaProdutividadeCasas(year, casasSel, { incluirHoje }).catch(() => null) : efProdCasa?.TODAS
  if (efProdGeral) {
    quadros = quadros.map(q => (q.tituloGerente === 'GERENTE GERAL PÓS-VENDAS'
      ? comRealizadoDe(q, { 'Eficácia da Oficina': efProdGeral.eficacia, 'Produtividade da Oficina': efProdGeral.produtividade, 'Eficiência da Oficina': efProdGeral.eficiencia }) : q))
  }
  // NPS dos gerentes (30/12/2026, pedido do usuário): Q.1 - ÍNDICE CSI do BI Pesquisa NPS DAF. Gerente Geral e Processos e
  // Qualidade: empresas marcadas (todas = as Caiobá Trucks); Gerente de Serviço CG e Filiais: a loja de cada um.
  // Sem meta por enquanto. ('NPS (Net Promoter Score)' no Geral, 'NPS Fábrica' nos demais.)
  const npsDe = (casas) => getNpsCsiDaf(year, { casas }).catch(err => { console.error('[bloco3-pos-venda] NPS DAF:', err.message); return null })
  const [npsSel, ...npsCasas] = await Promise.all([npsDe(casasSel), ...Object.values(CASA_DO_GERENTE).map(c => npsDe([c]))])
  const npsDaCasa = Object.fromEntries(Object.values(CASA_DO_GERENTE).map((c, i) => [c, npsCasas[i]]))
  quadros = quadros.map(q => {
    const v = CASA_DO_GERENTE[q.tituloGerente] ? npsDaCasa[CASA_DO_GERENTE[q.tituloGerente]]
      : ['GERENTE GERAL PÓS-VENDAS', 'GERENTE DE PROCESSOS E QUALIDADE'].includes(q.tituloGerente) ? npsSel : null
    return v ? comRealizadoDe(q, { 'NPS (Net Promoter Score)': v, 'NPS Fábrica': v }) : q
  })
  quadros = aplicarPesos(quadros, comNomesAntigos(await getPesos('bloco3-pos-venda', year)), year)
  // Indicadores com meta de Garantias DAF: as metas digitadas na Matriz não valem (seriam aplicadas por cima).
  const chavesMetaGar = new Set(quadros.flatMap(q => q.kpis.filter(k => META_DE_GARANTIAS_DAF.has(k.indicador)).map(k => `${q.tituloGerente}|${k.id}`)))
  const metasManuaisPv = Object.fromEntries(Object.entries(comNomesAntigos(await getMetasManuais('bloco3-pos-venda', year)) || {})
    .filter(([k]) => !chavesMetaGar.has(k)))
  // Gerentes de loja › Eficácia / Produtividade da Oficina (14/11/2026): meta das Regras de Cores da tela
  // Indicadores de Produtividade (limite inferior da faixa verde de cada indicador) — a digitada na Matriz não vale.
  const [metaEficacia, metaProdutividade, metaEficiencia] = await Promise.all([
    metaProdutividadeRegrasCor(year, 'eficacia').catch(() => null),
    metaProdutividadeRegrasCor(year, 'produtividade').catch(() => null),
    metaProdutividadeRegrasCor(year, 'eficiencia').catch(() => null),
  ])
  for (const q of quadros) {
    if (q.tituloGerente === 'GERENTE GERAL PÓS-VENDAS') {
      for (const k of q.kpis) {
        const meta = k.indicador === 'Produtividade da Oficina' ? metaProdutividade : k.indicador === 'Eficiência da Oficina' ? metaEficiencia
          : k.indicador === 'Eficácia da Oficina' ? metaEficacia : undefined
        if (meta !== undefined) { if (meta) metasManuaisPv[`${q.tituloGerente}|${k.id}`] = meta; else delete metasManuaisPv[`${q.tituloGerente}|${k.id}`] }
      }
      continue
    }
    if (!CASA_DO_GERENTE[q.tituloGerente]) continue
    for (const k of q.kpis) {
      const meta = k.indicador === 'Eficácia da Oficina' ? metaEficacia : k.indicador === 'Produtividade da Oficina' ? metaProdutividade : undefined
      if (meta !== undefined) { if (meta) metasManuaisPv[`${q.tituloGerente}|${k.id}`] = meta; else delete metasManuaisPv[`${q.tituloGerente}|${k.id}`] }
    }
  }
  quadros = aplicarMetasManuais(quadros, metasManuaisPv, year)
  // Absorção de Pós-Venda / Absorção de PV (23/12/2026): % ABSORÇÃO DO PÓS-VENDAS do DRE Gerencial (realizado do Razão;
  // meta = o Orçamento). Gerente Geral = empresas marcadas; gerentes de loja = a casa deles. Por cima da meta digitada.
  const casasAbs = [...new Set(quadros.map(q => (q.tituloGerente === 'GERENTE GERAL PÓS-VENDAS' ? (casasSel ? casasSel.join(',') : '') : CASA_DO_GERENTE[q.tituloGerente])).filter(c => c !== undefined))]
  const absPorChave = Object.fromEntries(await Promise.all(casasAbs.map(async c =>
    [c, await getAbsorcaoPosVenda(year, { grupo: 'TRUCKS', cidades: c ? c.split(',') : null }).catch(err => { console.error('[bloco3-pos-venda] absorção DRE:', err.message); return null })])))
  quadros = quadros.map(q => {
    const chave = q.tituloGerente === 'GERENTE GERAL PÓS-VENDAS' ? (casasSel ? casasSel.join(',') : '') : CASA_DO_GERENTE[q.tituloGerente]
    const abs = chave !== undefined ? absPorChave[chave] : null
    if (!abs) return q
    const nomes = { 'Absorção de Pós-Venda': abs.realizado, 'Absorção de PV': abs.realizado }
    const out = comRealizadoDe(q, nomes)
    return { ...out, kpis: out.kpis.map(k => (k.indicador in nomes ? injectMeta(k, abs.meta) : k)) }
  })
  // NPS - Pesquisa de Satisfação DAF (30/12/2026, pedido do usuário): meta fixa de 95 pontos em todos os gerentes e
  // períodos, por cima da meta digitada.
  const metaNps = metaNpsDaf()
  quadros = quadros.map(q => ({ ...q, kpis: q.kpis.map(k => (['NPS (Net Promoter Score)', 'NPS Fábrica'].includes(k.indicador) ? injectMeta(k, metaNps) : k)) }))
  return quadros
}
// Meta do NPS da DAF (30/12/2026, pedido do usuário): 95 pontos, igual em todos os períodos (Bloco 2 e Bloco 3).
const META_NPS_DAF = 95
const metaNpsDaf = () => Object.fromEntries([...ALL_MONTHS, ...ALL_WEEKS, 'q1', 'q2', 'q3', 'q4', 'fy', ...periodoSelExtra()].map(p => [p, META_NPS_DAF]))

// Preenche no GERENTE DE PROCESSOS E QUALIDADE os indicadores de garantia (realizado e meta de Garantias DAF).
// Base guardada antes desses indicadores existirem: acrescenta as linhas que faltam (ordem do template).
const INDICADORES_GARANTIA_QUALIDADE = { 'Garantias com Digitação Atrasada': 'digitacaoAtrasada', 'Garantias Aguardando Aprovação DAF (fora do prazo)': 'aguardandoForaPrazo', 'Garantias Recusadas (fora do prazo)': 'recusadaForaPrazo' }
// Indicadores de garantia dos gerentes cuja META vem de Garantias DAF (gar_metas_indicadores, soma das lojas).
// Digitação Atrasada e Aguardando Aprovação DAF entraram em 14/11/2026 (antes a meta era digitada na Matriz).
const META_DE_GARANTIAS_DAF = new Set(['Garantias Recusadas (fora do prazo)', 'Garantias com Digitação Atrasada', 'Garantias Aguardando Aprovação DAF (fora do prazo)'])
// Agendamento (realizado + meta do BI), mesmos do SETOR DE AGENDAMENTO DE SERVIÇOS.
const INDICADORES_AGENDAMENTO_QUALIDADE = {
  'Taxa de Agendamento (Por Campanhas)': 'taxaAgendamento',
  'Taxa de Agendamento Ativo (Por Data Agendamento)': 'taxaAtivo',
  'Taxa de No-show (Por Data Agendamento)': 'taxaNoShow',
}
// Planos de manutenção (quantidade + meta do BI), mesmos do CONSULTOR DE PLANO DE MANUTENÇÃO.
const INDICADORES_PLANOS_QUALIDADE = { 'Contratos novos': 'novos', 'Contratos renovados': 'renovados' }
// Quadros dos gerentes que recebem esses indicadores (pelo nome do indicador): o de Processos e
// Qualidade (garantia, agendamento, planos) e o Gerente Geral (planos, no lugar da Penetração).
// A lista de indicadores segue o modelo (BLOCO3_PV_TEMPLATE) — base guardada antes da troca se ajusta.
// Auditoria O.S. Aberta: Gerente Geral = grupo (todas as empresas); gerentes de loja = a própria empresa.
const INDICADORES_AUDITORIA_OS = {
  'O.S. abertas >= 30 dias': 'mais30',                 // Gerente Geral
  'O.S. aberta sem veículo na oficina': 'semVeiculo',  // gerentes de loja
  'O.S. >= 30 dias (% do Valor)': 'mais30',            // gerentes de loja
}
const CASA_DO_GERENTE = {
  'GERENTE DE SERVIÇO - CAMPO GRANDE': 'CAMPO GRANDE',
  'GERENTE FILIAL - DOURADOS': 'DOURADOS',
  'GERENTE FILIAL - TRÊS LAGOAS': 'TRÊS LAGOAS',
  'GERENTE FILIAL - CHAPADÃO DO SUL': 'CHAPADÃO DO SUL',
}
const QUADROS_PV_COM_EXTRAS = new Set(['GERENTE DE PROCESSOS E QUALIDADE', 'GERENTE GERAL PÓS-VENDAS', ...Object.keys(CASA_DO_GERENTE)])
function comGarantiasQualidade(base, garantia, agendamento = null, planos = null, auditoriaOs = null) {
  return base.map(q => {
    if (!QUADROS_PV_COM_EXTRAS.has(q.tituloGerente)) return q
    // Auditoria O.S. do quadro: a empresa do gerente de loja, ou o grupo (Gerente Geral).
    const audQuadro = CASA_DO_GERENTE[q.tituloGerente] ? auditoriaOs?.porCasa?.[CASA_DO_GERENTE[q.tituloGerente]]
      : q.tituloGerente === 'GERENTE GERAL PÓS-VENDAS' ? auditoriaOs?.grupo : null
    const modelo = BLOCO3_PV_TEMPLATE.find(t => t.tituloGerente === q.tituloGerente)
    // Nome, orientação e métrica sempre do modelo atual (base guardada pode ter o nome antigo).
    const kpis = modelo.kpis.map(t => {
      const k = q.kpis.find(x => x.id === t.id)
      return k ? { ...k, indicador: t.indicador, orientacao: t.orientacao, metrica: t.metrica } : t
    })
    return {
      ...q,
      kpis: kpis.map(k => {
        const campoAud = audQuadro && INDICADORES_AUDITORIA_OS[k.indicador]
        if (campoAud) {
          const d = audQuadro[campoAud]
          // dataAud (29/12/2026): data da auditoria finalizada usada em cada período — a tela mostra ao lado do nome.
          return d ? { ...injectMeta(injectPeriods(k, d.realizado, v => v ?? null), d.meta), dataAud: d.dataAud || {} } : k
        }
        const campoAg = INDICADORES_AGENDAMENTO_QUALIDADE[k.indicador]
        const campoPl = INDICADORES_PLANOS_QUALIDADE[k.indicador]
        if (campoAg || campoPl) {
          const d = campoAg ? agendamento?.[campoAg] : planos?.[campoPl]
          return d ? injectMeta(injectPeriods(k, d.realizado, v => v ?? null), d.meta) : k
        }
        const campo = INDICADORES_GARANTIA_QUALIDADE[k.indicador]
        const valores = campo && garantia?.[campo]
        if (!valores) return k
        const out = { ...k }
        // Meta de Garantias DAF (engrenagem → Metas — Setor Garantia; soma das lojas) nos indicadores
        // listados em META_DE_GARANTIAS_DAF; nos demais, a meta é digitada na Matriz (metas manuais).
        const metasGar = META_DE_GARANTIAS_DAF.has(k.indicador) ? garantia?.metas?.[campo] : null
        for (const [p, realizado] of Object.entries(valores)) out[p] = { meta: metasGar?.[p] ?? null, realizado }
        return out
      }),
    }
  })
}

async function montarBaseBloco3PosVenda(year) {
  // Carrega dados consolidados + ROF042 + ROF096 para cada empresa em paralelo
  // (lê primeiro do cache sincronizado; só cai no SharePoint ao vivo se a
  // combinação fonte/ano/empresa ainda não tiver sido sincronizada)
  const empresas = EMPRESAS_SYNC
  const results  = await Promise.allSettled(
    empresas.map(emp => {
      const filtro = emp === 'todas' ? null : emp
      return Promise.allSettled([
        getExtratorComCache('CONSOLIDADO', getConsolidatedKpiData, year, emp, filtro),
        getExtratorComCache('SERVICOS_OFICINA', extractServicosOficina, year, emp, filtro),
        getExtratorComCache('ROF042', extractROF042, year, emp, filtro),
        getExtratorComCache('ROF096', extractROF096, year, emp, filtro),
        getExtratorComCache('BALCAO', extractBalcao, year, emp, filtro),
      ]).then(rs => rs.map(r => r.status === 'fulfilled' ? r.value : null))
    })
  )

  const pvByEmpresa = {}
  const horasByEmpresa = {}
  empresas.forEach((emp, i) => {
    const [extData, servData, rof042Data, rof096Data, blcData] = results[i].status === 'fulfilled' ? results[i].value : [null, null, null, null, null]
    pvByEmpresa[emp] = {
      ...(extData?.bloco3PvRealizado ?? {}),
      faturamentoBrutoServicos: servData?.faturamentoBruto      ?? null,
      margemBrutaServicosRecep: servData?.margemBruta           ?? null,
      margemBrutaPecasOficina:  extData?.auditoria?.ind3_margem ?? null,
      faturamentoBalcao:        blcData?.liquido                ?? null,
      margemBrutaPecasBalcao:   blcData?.margemPct             ?? null,
    }
    horasByEmpresa[emp] = computeHoras(rof042Data, rof096Data)
  })

  // Meta de Faturamento Total Oficina: geral (todas as empresas) pro Gerente
  // Geral, e uma por casa (empresa_nome em fato_metas_publicadas) pros
  // quadros das casas.
  const casasNomes = [...new Set(Object.values(CASA_EMPRESA_MAP))]
  const [metaGeral, ...metasCasas] = await Promise.all([
    // Gerente Geral: só Caiobá Trucks (o realizado vem da Possibilidades, que é só Trucks).
    getMetaOficinaPeriodos(year, { soTrucks: true }).catch(() => null),
    ...casasNomes.map(nome => getMetaOficinaPeriodos(year, { empresaNome: nome }).catch(() => null)),
  ])
  const metaByEmpresa = Object.fromEntries(casasNomes.map((nome, i) => [nome, metasCasas[i]]))
  const [margemGeral, ...margensCasas] = await Promise.all([
    getMetaMargemOficinaPeriodos(year, { soTrucks: true }).catch(() => null),
    ...casasNomes.map(nome => getMetaMargemOficinaPeriodos(year, { empresaNome: nome }).catch(() => null)),
  ])
  const margemByEmpresa = Object.fromEntries(casasNomes.map((nome, i) => [nome, margensCasas[i]]))
  const metasBalcao = await Promise.all(casasNomes.map(nome => getMetaPecasBalcaoPeriodos(year, { empresaNome: nome }).catch(() => null)))
  const balcaoByEmpresa = Object.fromEntries(casasNomes.map((nome, i) => [nome, metasBalcao[i]]))
  const margensBalcao = await Promise.all(casasNomes.map(nome => getMetaMargemBalcaoPeriodos(year, { empresaNome: nome }).catch(() => null)))
  const margemBalcaoByEmpresa = Object.fromEntries(casasNomes.map((nome, i) => [nome, margensBalcao[i]]))

  // Injeta dados por quadro: GERENTE GERAL PÓS-VENDAS usa 'todas', casas usam a empresa mapeada
  return BLOCO3_PV_TEMPLATE.map(quadro => {
    const empresa = CASA_EMPRESA_MAP[quadro.tituloGerente] || 'todas'
    const pv    = pvByEmpresa[empresa] ?? pvByEmpresa['todas']
    const horas = horasByEmpresa[empresa] ?? null
    const meta  = CASA_EMPRESA_MAP[quadro.tituloGerente] ? metaByEmpresa[empresa] : metaGeral
    const margem = CASA_EMPRESA_MAP[quadro.tituloGerente] ? margemByEmpresa[empresa] : margemGeral
    const metaBalcao = CASA_EMPRESA_MAP[quadro.tituloGerente] ? balcaoByEmpresa[empresa] : null
    const margemBalcao = CASA_EMPRESA_MAP[quadro.tituloGerente] ? margemBalcaoByEmpresa[empresa] : null
    return mergeBloco3PV([quadro], pv, horas, meta, margem, metaBalcao, margemBalcao)[0]
  })
}

// Pesos mês a mês por ano (26/12/2026) — engrenagem ao lado de "Peso" nas Matrizes DAF e Honda.
// GET /api/kpi/pesos?bloco=&ano=           — { 'tituloGerente|kpiId': { m01: peso, …, m12: peso } }
// PUT /api/kpi/pesos { bloco, ano, linhas: [{ tituloGerente, kpiId, mes, peso }], usuario } — peso null apaga o mês
router.get('/pesos', wrap(async (req, res) => {
  if (!req.query.bloco) return res.status(400).json({ error: 'parametro_obrigatorio', message: 'bloco é obrigatório.' })
  res.json(await getPesos(req.query.bloco, parseInt(req.query.ano) || new Date().getFullYear()))
}))

router.put('/pesos', wrap(async (req, res) => {
  const { bloco, ano, linhas, usuario } = req.body || {}
  if (!bloco || !parseInt(ano) || !Array.isArray(linhas)) {
    return res.status(400).json({ error: 'parametros_invalidos', message: 'bloco, ano e linhas são obrigatórios.' })
  }
  const r = await setPesosMes(bloco, parseInt(ano), linhas, usuario || null)
  res.json({ ok: true, ...r })
}))

// GET  /api/kpi/metas-manuais?bloco=bloco3-pos-venda&ano=2026 — { 'tituloGerente|kpiId': { m01: valor, ... } }
// PUT  /api/kpi/metas-manuais { bloco, tituloGerente, kpiId, ano, mes, valor } — grava/atualiza uma meta digitada
router.get('/metas-manuais', wrap(async (req, res) => {
  if (!req.query.bloco) return res.status(400).json({ error: 'parametro_obrigatorio', message: 'bloco é obrigatório.' })
  const ano = parseInt(req.query.ano) || new Date().getFullYear()
  res.json(await getMetasManuais(req.query.bloco, ano))
}))

router.put('/metas-manuais', wrap(async (req, res) => {
  const { bloco, tituloGerente, kpiId, ano, mes, valor } = req.body || {}
  if (!bloco || !tituloGerente || kpiId == null || !ano || !mes || valor == null) {
    return res.status(400).json({ error: 'parametros_invalidos', message: 'bloco, tituloGerente, kpiId, ano, mes e valor são obrigatórios.' })
  }
  await setMetaManual(bloco, tituloGerente, kpiId, ano, mes, valor)
  res.json({ ok: true })
}))

router.get('/bloco3-pecas', requireConfig, wrap(async (req, res) => {
  res.json(await quadrosBloco3Pecas({
    year: parseInt(req.query.year) || new Date().getFullYear(),
    empresa: req.query.empresa || null,
    empresas: req.query.empresas || null,
    vendedor: req.query.vendedor || null,
    refresh: !!req.query.refresh,
  }))
}))

// Quadros do Bloco 3 - Peças com pesos. Base guardada por empresa + vendedor (como o Bloco 3 - Serviços).
// empresas (23/11/2026): casas do seletor DAF da Matriz, separadas por vírgula ('DOURADOS,TRÊS LAGOAS'; vazio ou
// 'TODAS' = todas). Filtra o Balcão da Possibilidades e as metas de Peças/Margem Balcão dos quadros Gerente/
// Coordenador Atacado (e Vendedor sem vendedor escolhido). Vendedor escolhido = as vendas dele, sem filtro de casa.
async function quadrosBloco3Pecas({ year, empresa = null, empresas = null, vendedor = null, refresh = false, fundo = false, incluirHoje = false }) {
  if (refresh) limparCachePossibilidades()
  const casas = (empresas && empresas !== EMPRESA_TODAS) ? String(empresas).split(',').map(s => s.trim()).filter(Boolean) : null
  const nomesMeta = casas ? casas.map(c => EMPRESA_KEY_TO_RECEP[c] || c) : null
  const [base, balTodas, balVendedor, metaFatCasas, metaMargemCasas] = await Promise.all([
    obterBaseBloco3Servicos(`bloco3-pecas-v2|${year}|${empresa || 'todas'}|${normPessoa(vendedor)}`,
      () => montarBaseBloco3Pecas(year, empresa, vendedor), { refresh, checarMetas: metasModo(fundo) }),
    // Faturamento / Margem Balcão: linha BALCÃO PEÇAS da Possibilidades (14/11/2026) — antes, Fontes (ind. 9 e 10).
    getBalcaoPecas(year, { incluirHoje, casas }).catch(err => { console.error('[bloco3-pecas] possibilidades:', err.message); return null }),
    vendedor ? getBalcaoPecas(year, { vendedor, incluirHoje }).catch(() => null) : null,
    nomesMeta ? getMetaPecasBalcaoPeriodos(year, { empresaNome: nomesMeta }).catch(() => null) : null,
    nomesMeta ? getMetaMargemBalcaoPeriodos(year, { empresaNome: nomesMeta }).catch(() => null) : null,
  ])
  const quadros = base.map(q => {
    const ehVendedor = q.tituloGerente === 'VENDEDOR DE PEÇAS'
    const bal = ehVendedor ? (vendedor ? balVendedor : balTodas) : balTodas
    let out = bal ? comRealizadoDe(q, { 'Faturamento Total Peças Balcão': bal.fat, 'Margem Bruta de Peças Balcão': bal.margem }) : q
    // Metas só das casas escolhidas (o Vendedor com vendedor escolhido continua com a meta dele).
    if (casas && !(ehVendedor && vendedor)) {
      out = { ...out, kpis: out.kpis.map(k => (k.indicador === 'Faturamento Total Peças Balcão' ? injectMeta(k, metaFatCasas || {})
        : k.indicador === 'Margem Bruta de Peças Balcão' ? injectMeta(k, metaMargemCasas || {}) : k)) }
    }
    // Faturamento TRP: sem fonte por enquanto (14/11/2026) — realizado em branco até ser vinculado; a meta continua.
    out = comRealizadoDe(out, { 'Faturamento TRP': {} })
    return out
  })
  return aplicarPesos(quadros, await getPesos('bloco3-pecas', year), year)
}

async function montarBaseBloco3Pecas(year, empresa, vendedor) {
  const empresaChave = empresa || 'todas'

  let extractorData = null
  try { extractorData = await getExtratorComCache('CONSOLIDADO', getConsolidatedKpiData, year, empresaChave, empresa) } catch (_) { /* sem dados */ }

  // Faturamento Total do GERENTE/COORDENADOR ATACADO PEÇAS vem do Balcão
  // agregando TODAS as lojas (Indicador 9 da Auditoria), independente do
  // filtro de empresa/vendedor da tela.
  let balcaoTodas = null
  try { balcaoTodas = await getExtratorComCache('BALCAO', extractBalcao, year, 'todas', null) } catch (_) { /* sem dados */ }

  // Balcão filtrado pelo vendedor selecionado — só afeta o quadro VENDEDOR DE
  // PEÇAS. Sem vendedor selecionado, cai no mesmo agregado de todas as lojas.
  // Busca ao vivo (não passa pelo cache do sync agendado, que só cobre as
  // combinações fonte/ano/empresa sincronizadas, sem recorte por vendedor).
  // Desde 14/11/2026 o realizado do Balcão (total e por vendedor) vem da Possibilidades (quadrosBloco3Pecas) —
  // a leitura ao vivo do relatório por vendedor (lenta, no pré-cálculo de cada vendedor) saiu em 17/11/2026.
  const balcaoVendedor = vendedor ? null : balcaoTodas

  // Metas aprovadas de Peças (tipo 'pecas' em fato_metas_publicadas): soma de
  // todos os vendedores pros quadros Gerente/Coordenador e, no VENDEDOR DE
  // PEÇAS, só a do vendedor selecionado (ou a soma quando não há seleção).
  // Gerente/Coordenador Atacado: metas de Peças do departamento Balcão, só Caiobá Trucks (14/11/2026) — mesma meta
  // da linha BALCÃO PEÇAS da Possibilidades (o realizado vem de lá).
  let metaTodos = null
  try { metaTodos = await getMetaPecasBalcaoPeriodos(year, { soTrucks: true }) } catch (_) { /* sem meta */ }
  let metaVendedor = metaTodos
  if (vendedor) {
    try { metaVendedor = await getMetaPecasPeriodos(year, vendedor) } catch (_) { metaVendedor = null }
  }

  // Margem de Peças Balcão planejada (departamento Balcão da Total Pós-Vendas): todos os vendedores
  // pros quadros Gerente/Coordenador; no VENDEDOR DE PEÇAS, só o selecionado.
  let margemTodos = null, margemVendedor = null
  try { margemTodos = await getMetaMargemBalcaoPeriodos(year, { soTrucks: true }) } catch (_) { /* sem meta */ }
  margemVendedor = margemTodos
  if (vendedor) {
    try { margemVendedor = await getMetaMargemBalcaoPeriodos(year, { vendedorNome: vendedor }) } catch (_) { margemVendedor = null }
  }

  let trpTodos = null
  try { trpTodos = await getMetaTrpPeriodos(year) } catch (_) { /* sem meta */ }

  return mergeBloco3Pecas(BLOCO3_PECAS_TEMPLATE, extractorData?.bloco3PecasRealizado, balcaoTodas, balcaoVendedor, metaTodos, metaVendedor, margemTodos, margemVendedor, trpTodos)
}

// Só nomes de funcionários ATIVOS (cadastro dim_funcionarios: sem situação, "1" em
// atividade ou "9" férias, e sem data de demissão) entram nos seletores de pessoa.
const _ativosCache = { ts: 0, porNome: null }
const normPessoa = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase().replace(/\s+/g, ' ')
// setorTrecho (opcional): só quem está agrupado num setor cujo nome contém o trecho (ex.: 'mecanic').
async function filtrarAtivos(nomes, setorTrecho = null) {
  const admin = getSupabaseAdmin()
  if (!admin) return nomes
  if (!_ativosCache.porNome || Date.now() - _ativosCache.ts > 60_000) {
    const { data: setores, error: eS } = await admin.from('dim_setores').select('id, nome_setor')
    if (eS) return nomes
    const nomeSetor = new Map((setores || []).map(x => [String(x.id), normPessoa(x.nome_setor)]))
    const porNome = new Map()
    for (let from = 0; ; from += 1000) {
      const { data, error } = await admin.from('dim_funcionarios')
        .select('nome_funcionario, situacao_funcionario, data_demissao, setor_ids').order('id').range(from, from + 999)
      if (error) return nomes
      for (const f of data || []) {
        const sit = f.situacao_funcionario
        if (f.data_demissao || !(!sit || sit === '1' || sit === '9')) continue
        const k = normPessoa(f.nome_funcionario)
        if (!porNome.has(k)) porNome.set(k, new Set())
        for (const id of (f.setor_ids || [])) { const n = nomeSetor.get(String(id)); if (n) porNome.get(k).add(n) }
      }
      if (!data || data.length < 1000) break
    }
    _ativosCache.porNome = porNome
    _ativosCache.ts = Date.now()
  }
  const trecho = setorTrecho ? normPessoa(setorTrecho) : null
  return nomes.filter(n => {
    const setores = _ativosCache.porNome.get(normPessoa(n))
    if (!setores) return false
    return !trecho || [...setores].some(x => x.includes(trecho))
  })
}

// GET /api/kpi/extractor/balcao/vendedores?year=2026 — lista de vendedores do
// Balcão pro seletor da tela de Peças (bloco VENDEDOR DE PEÇAS)
router.get('/extractor/balcao/vendedores', requireConfig, wrap(async (req, res) => {
  const year = parseInt(req.query.year) || new Date().getFullYear()
  const vendedores = await filtrarAtivos(await listVendedoresBalcao(year, null))
  res.json({ year, vendedores })
}))

// ── Bloco 3 - Serviços: resposta com cache "devolve na hora, atualiza por trás" ─────────────────
// Montar os quadros lê os arquivos do SharePoint (cache do extrator dura KPI_CACHE_TTL_MIN, 15 min);
// com o cache frio, cada pedido levava ~3 min (Campanha Pós-Venda pede 1 por consultor e ficava em
// "Carregando…"). Agora a base (quadros já com realizado e metas, ANTES de pesos/metas manuais) fica
// em memória e em kpi_cache_planilhas (sobrevive a reinício do backend): o pedido devolve a última
// base na hora e, se ela tiver mais de BLOCO3_SERV_TTL_MS, recalcula em segundo plano. Pesos e metas
// manuais são aplicados a cada pedido, então edições na Matriz aparecem na hora. ?refresh=1 força o
// recálculo e espera.
const BLOCO3_SERV_TTL_MS = parseInt(process.env.KPI_CACHE_TTL_MIN || '15') * 60 * 1000
const _b3ServMem = new Map()      // chave → { ts, base }
const _b3ServCalculando = new Map() // chave → Promise (um recálculo por chave de cada vez)

// Bases do "Total selecionado" (chave com '|sel=') ficam só em memória — não vão para kpi_cache_planilhas.
const baseSoMemoria = (chave) => chave.includes('|sel=')
async function lerBaseBloco3Servicos(chave) {
  const admin = getSupabaseAdmin()
  if (!admin || baseSoMemoria(chave)) return null
  try {
    const { data } = await admin.from('kpi_cache_planilhas').select('dados, atualizado_em').eq('chave', chave).maybeSingle()
    return data?.dados ? { ts: new Date(data.atualizado_em).getTime(), base: data.dados } : null
  } catch { return null }
}

async function gravarBaseBloco3Servicos(chave, base) {
  const admin = getSupabaseAdmin()
  if (!admin || baseSoMemoria(chave)) return
  try { await admin.from('kpi_cache_planilhas').upsert({ chave, dados: base, atualizado_em: new Date().toISOString() }) } catch { /* só cache */ }
}

function recalcularBaseBloco3Servicos(chave, montar) {
  if (!_b3ServCalculando.has(chave)) {
    const p = montar()
      .then(async (base) => {
        _b3ServMem.set(chave, { ts: Date.now(), base })
        await gravarBaseBloco3Servicos(chave, base)
        return base
      })
      .finally(() => _b3ServCalculando.delete(chave))
    _b3ServCalculando.set(chave, p)
  }
  return _b3ServCalculando.get(chave)
}

// Momento (ms) da última aprovação/publicação de metas (Planejamento de Metas): fato_metas_publicadas e
// metas do consultor (margem/ticket). Consulta leve, guardada por 20 s.
const _ultimaAprovacao = { ts: 0, valor: 0 }
async function ultimaAprovacaoMetas() {
  if (Date.now() - _ultimaAprovacao.ts < 20_000) return _ultimaAprovacao.valor
  const admin = getSupabaseAdmin()
  if (!admin) return 0
  try {
    const [pub, rasc] = await Promise.all([
      admin.from('fato_metas_publicadas').select('publicado_em').order('publicado_em', { ascending: false }).limit(1).maybeSingle(),
      admin.from('fato_rascunho_metas_servicos_consultor').select('atualizado_em').order('atualizado_em', { ascending: false }).limit(1).maybeSingle(),
    ])
    const t = (v) => (v ? new Date(v).getTime() || 0 : 0)
    _ultimaAprovacao.valor = Math.max(t(pub.data?.publicado_em), t(rasc.data?.atualizado_em))
  } catch { /* sem consulta: mantém o último valor */ }
  _ultimaAprovacao.ts = Date.now()
  return _ultimaAprovacao.valor
}

// Base guardada (memória → kpi_cache_planilhas) ou recalculada. checarMetas: se houve aprovação de
// metas depois da base guardada, recalcula na hora (senão a meta nova só apareceria depois de até 15 min).
// checarMetas = 'fundo' (Campanha Pós-Venda): devolve a base guardada na hora e recalcula por trás — a
// meta nova aparece na próxima abertura, sem a tela ficar esperando.
// porPeriodo = false: base só mês a mês (sem trimestres), vale para qualquer "Total selecionado".
async function obterBaseBloco3Servicos(chave, montar, { refresh = false, checarMetas = true, porPeriodo = true } = {}) {
  if (porPeriodo) chave += chaveSel() // "Total selecionado": base própria por conjunto de meses (27/12/2026)
  if (refresh) return recalcularBaseBloco3Servicos(chave, montar)
  let hit = _b3ServMem.get(chave)
  if (!hit) {
    hit = await lerBaseBloco3Servicos(chave)
    if (hit) _b3ServMem.set(chave, hit)
  }
  const falhaFundo = err => console.error('[bloco3-servicos] recálculo em segundo plano falhou:', err.message)
  if (hit && checarMetas && (await ultimaAprovacaoMetas()) > hit.ts) {
    if (!_b3ServCalculando.has(chave)) limparCacheMetas()
    if (checarMetas !== 'fundo') hit = null
    else { recalcularBaseBloco3Servicos(chave, montar).catch(falhaFundo); return hit.base }
  }
  if (!hit) return recalcularBaseBloco3Servicos(chave, montar)
  if (Date.now() - hit.ts > BLOCO3_SERV_TTL_MS) recalcularBaseBloco3Servicos(chave, montar).catch(falhaFundo)
  return hit.base
}

// Bases guardadas de cada parte do Bloco 3 - Serviços (usadas pela rota, pela Campanha em lote e pelo
// pré-cálculo depois da Atualização). Nome da pessoa normalizado na chave: "Fulano de Tal" (Campanha) e
// "FULANO DE TAL" (seletor da Matriz) usam a mesma base.
const metasModo = (fundo, padrao = true) => (padrao && fundo ? 'fundo' : padrao)
// Sem checar metas (13/11/2026): as metas do Consultor (quadroConsultorServicos) e do Mecânico
// (comMetaMecanico) são lidas na hora — antes, qualquer aprovação no Planejamento fazia o mecânico escolhido
// reler o ROF042/ROF096 (~20 s) só pra trocar a meta.
const basePessoaServicos = (year, consultor, mecanico, { refresh = false } = {}) =>
  obterBaseBloco3Servicos(`bloco3-servicos|${year}|${normPessoa(consultor)}|${normPessoa(mecanico)}`,
    () => montarBaseBloco3Servicos(year, consultor, mecanico), { refresh, checarMetas: false })

// MECÂNICO › Faturamento Total Oficina (Serviços): meta aprovada do Planejamento lida na hora (leve, 60 s
// de cache em kpiMetas); sem meta aprovada = sem meta (não fica a da base guardada).
async function comMetaMecanico(quadros, year, mecanico) {
  const meta = await getMetaMecanicoPeriodos(year, mecanico, await getFiltroBoxOficina()).catch(() => undefined)
  if (meta === undefined) return quadros // falha na leitura: mantém o que veio na base
  return quadros.map(q => (q.tituloGerente !== 'MECÂNICO' ? q : {
    ...q,
    kpis: q.kpis.map(k => (k.id !== 1 ? k : injectMeta(k, meta || Object.fromEntries(['q1', 'q2', 'q3', 'q4', 'fy', ...ALL_MONTHS, ...ALL_WEEKS, ...periodoSelExtra()].map(p => [p, null]))))),
  }))
}
const baseOficinaServicos = (year, empresa, { refresh = false } = {}) =>
  obterBaseBloco3Servicos(`bloco3-servicos-oficina|${year}|${empresa}`,
    () => montarOficinaBloco3Servicos(year, empresa), { refresh, checarMetas: false })
const baseChefeOficinaServicos = (year, empresa, { refresh = false, fundo = false } = {}) =>
  obterBaseBloco3Servicos(`bloco3-servicos-chefeoficina|${year}|${empresa}`,
    () => montarChefeOficinaBloco3Servicos(year, empresa), { refresh, checarMetas: metasModo(fundo) }) // tem meta aprovada
const baseFunilariaServicos = (year, empresa, { refresh = false, fundo = false } = {}) =>
  obterBaseBloco3Servicos(`bloco3-servicos-funilaria|${year}|${empresa}`,
    () => montarSetorFunilariaPinturaBloco3Servicos(year, empresa), { refresh, checarMetas: metasModo(fundo) }) // tem meta aprovada
// Contagens guardadas (devolve na hora e atualiza por trás, como a base); metas lidas na hora.
const basePlanosServicos = (year, { refresh = false, incluirHoje = false } = {}) =>
  obterBaseBloco3Servicos(`bloco3-servicos-planos-v2|${year}${incluirHoje ? '|hoje' : ''}`, () => contarPlanosPorMes(year, { incluirHoje }), { refresh, checarMetas: false, porPeriodo: false }) // v2: com semanas
// BI Agendamento de Serviços: realizados guardados (leitura do SharePoint leva ~15 s a frio); metas lidas na hora.
const baseAgendamentoServicos = (year, { refresh = false, incluirHoje = false } = {}) =>
  obterBaseBloco3Servicos(`bloco3-servicos-agendamento-v3|${year}${incluirHoje ? '|hoje' : ''}`, () => getIndicadoresAgendamento(year, { incluirHoje }), { refresh, checarMetas: false })

const QUADROS_EMPRESA_SERVICOS = ['SETOR DE MECÂNICA', 'CHEFE DE OFICINA', 'SETOR FUNILARIA/PINTURA', 'SETOR GARANTIA']
// Aba Individual › MECÂNICO SÊNIOR LÍDER: cargo só de Chapadão do Sul (25/11/2026).
const QUADRO_MEC_LIDER = 'MECÂNICO SÊNIOR LÍDER'
const CASA_MEC_LIDER = 'CHAPADÃO DO SUL'
const QUADRO_PLANOS_SERVICOS = 'CONSULTOR DE PLANO DE MANUTENÇÃO'
const QUADRO_AGENDAMENTO_SERVICOS = 'SETOR DE AGENDAMENTO DE SERVIÇOS' // sem seletor; vem junto com os quadros por empresa

// Quadros renomeados: pesos/metas gravados (kpi_pesos, kpi_metas_manuais) com o nome antigo continuam
// valendo no nome novo. Gravado com o nome novo tem prioridade. Chaves no formato 'TITULO|kpiId'.
const QUADROS_NOME_ANTIGO = { 'AGENDAMENTO DE SERVIÇOS': QUADRO_AGENDAMENTO_SERVICOS, 'GERENTE DE QUALIDADE': 'GERENTE DE PROCESSOS E QUALIDADE' }
function comNomesAntigos(mapa) {
  if (!mapa) return mapa
  const out = { ...mapa }
  for (const [chave, valor] of Object.entries(mapa)) {
    const [titulo, ...resto] = chave.split('|')
    const novo = QUADROS_NOME_ANTIGO[titulo]
    if (!novo) continue
    const chaveNova = [novo, ...resto].join('|')
    if (!(chaveNova in out)) out[chaveNova] = valor
  }
  return out
}

// ?apenas=OFICINA | CHEFE DE OFICINA: só os quadros por empresa (Campanha Pós-Venda) — não monta Consultor
// e Mecânico, que são a parte cara. O quadro OFICINA tem cache próprio por empresa (não depende da
// pessoa escolhida nos outros quadros), então trocar consultor/mecânico na Matriz não o recalcula.
router.get('/bloco3-servicos', requireConfig, wrap(async (req, res) => {
  res.json(await quadrosBloco3Servicos({
    year: parseInt(req.query.year) || new Date().getFullYear(),
    consultor: req.query.consultor || null,
    mecanico: req.query.mecanico || null,
    empresaOficina: req.query.empresaOficina || null,
    empresaChefeOficina: req.query.empresaChefeOficina || null,
    empresaFunilaria: req.query.empresaFunilaria || null,
    empresaGarantia: req.query.empresaGarantia || null,
    apenas: req.query.apenas || null,
    refresh: !!req.query.refresh,
    incluirHoje: !!req.query.incluirHoje, // período em andamento até agora (padrão: até ontem)
  }))
}))

// CONSULTOR DE SERVIÇOS › O.S. aberta sem veículo na oficina / O.S. >= 30 dias (% do Valor): auditorias
// O.S. Aberta — só as O.S. do consultor escolhido; sem consultor, o grupo (todas as empresas).
// Consultor sem O.S. em nenhuma auditoria do período = sem valor.
function comAuditoriaConsultor(q, auditoriaOs, consultor) {
  if (q.tituloGerente !== 'CONSULTOR DE SERVIÇOS' || !auditoriaOs) return q
  const dados = consultor ? auditoriaOs.porConsultor?.[normConsultor(consultor)] : auditoriaOs.grupo
  return {
    ...q,
    kpis: q.kpis.map(k => {
      const campo = INDICADORES_AUDITORIA_OS[k.indicador]
      if (!campo) return k
      const d = dados?.[campo] || { realizado: {}, meta: auditoriaOs.grupo?.[campo]?.meta || {} }
      return { ...injectMeta(injectPeriods(k, d.realizado, v => v ?? null), d.meta), dataAud: d.dataAud || {} }
    }),
  }
}

// CONSULTOR DE SERVIÇOS › Produtividade da Oficina: Produtividade % da aba Consultores de Pós-Vendas ›
// Indicadores de Produtividade (Hr. Faturadas ÷ Hr. Disp. Reais do consultor). Só o realizado; a meta
// continua a da Matriz. Sem consultor escolhido = total dos consultores (Trucks).
function comProdutividadeConsultor(q, prod, consultor) {
  if (q.tituloGerente !== 'CONSULTOR DE SERVIÇOS' || !prod) return q
  const dados = consultor ? prod.porConsultor?.[semAcentoProd(consultor)] : prod.grupo
  return {
    ...q,
    // metaHoras: { período: h } — Meta Horas do consultor (aba Consultores), mostrada embaixo da meta em %.
    kpis: q.kpis.map(k => (k.indicador === 'Produtividade da Oficina'
      ? { ...injectPeriods(k, dados?.realizado || {}, v => v ?? null), metaHoras: dados?.metaHoras || null } : k)),
  }
}

// Realizado tirado do BI Possibilidades - Sintonia do Dia (kpiPossibilidades.js) — troca SÓ o realizado de
// cada período; a meta continua a da Matriz. mapa = { 'Nome do indicador': { período: valor } }.
const POSS_POR_QUADRO = {
  'CONSULTOR DE SERVIÇOS': (v) => ({
    'Faturamento Total Oficina (Peças + Serviços)': v.consultor.fatTotal,
    'Margem Bruta Serviços': v.consultor.margemServicos,
    'Margem Bruta Peças Oficina': v.consultor.margemPecas,
    'Ticket Médio da Oficina': v.consultor.ticket,
  }),
  'MECÂNICO': (v) => ({ 'Faturamento Total Oficina (Serviços)': v.mecanico.fatServicos }),
  'SETOR FUNILARIA/PINTURA': (v) => (v.funilaria ? { 'Faturamento Total Funilaria/Pintura (Departamento)': v.funilaria.fatTotal } : {}),
}
function comPossibilidades(q, poss) {
  const montar = poss && POSS_POR_QUADRO[q.tituloGerente]
  if (!montar) return q
  return comRealizadoDe(q, montar(poss))
}

// Gerentes (Bloco 3 › Gerentes, 14/11/2026): linha OFICINA da Possibilidades — Gerente Geral = todas as
// empresas; gerentes de loja = a empresa deles (CASA_DO_GERENTE). Só o realizado; a meta continua a aprovada.
// chaveGeral: casas do Gerente Geral ('TODAS' ou as marcadas no seletor de empresas, 'DOURADOS,TRÊS LAGOAS').
function comPossibilidadesGerentes(q, oficinaPorCasa, chaveGeral = 'TODAS') {
  if (!oficinaPorCasa) return q
  const casa = q.tituloGerente === 'GERENTE GERAL PÓS-VENDAS' ? chaveGeral : CASA_DO_GERENTE[q.tituloGerente]
  const v = casa && oficinaPorCasa[casa]
  if (!v) return q
  return comRealizadoDe(q, {
    'Faturamento Total Oficina (Peças + Serviços)': v.fatTotal,
    'Margem Bruta Serviços': v.margemServicos,
    'Margem Bruta Peças Oficina': v.margemPecas,
    // Linha BALCÃO PEÇAS da Possibilidades (Gerentes Filial).
    'Faturamento Balcão': v.balcaoFat,
    'Margem Bruta Peças Balcão': v.balcaoMargemPecas,
  })
}

// Troca SÓ o realizado de cada período dos indicadores do mapa ({ 'Indicador': { período: valor } }).
function comRealizadoDe(q, mapa) {
  const PERIODOS = [...ALL_MONTHS, ...ALL_WEEKS, 'q1', 'q2', 'q3', 'q4', 'fy', ...periodoSelExtra()]
  return {
    ...q,
    kpis: q.kpis.map(k => {
      const valores = mapa[k.indicador]
      if (!valores) return k
      const out = { ...k }
      for (const p of PERIODOS) out[p] = { ...(k[p] ?? { meta: null }), realizado: valores[p] ?? null }
      return out
    }),
  }
}

// Linhas do quadro na ordem do template (a base guardada em cache pode ter a ordem antiga); pelo id.
function naOrdemDoTemplate(q) {
  const tpl = BLOCO_SERVICOS_TEMPLATE.find(t => t.tituloGerente === q.tituloGerente)
  if (!tpl) return q
  const pos = new Map(tpl.kpis.map((k, i) => [k.id, i]))
  return { ...q, kpis: [...q.kpis].sort((a, b) => (pos.get(a.id) ?? 999) - (pos.get(b.id) ?? 999)) }
}

// Quadros do Bloco 3 - Serviços já com pesos e metas manuais (rota GET e Campanha em lote).
async function quadrosBloco3Servicos({ year, consultor = null, mecanico = null, empresaOficina = null, empresaChefeOficina = null,
  empresaFunilaria = null, empresaGarantia = null, apenas = null, refresh = false, fundo = false, incluirHoje = false }) {
  const QUADROS_EMPRESA = QUADROS_EMPRESA_SERVICOS
  const QUADRO_PLANOS = QUADRO_PLANOS_SERVICOS
  const QUADRO_AGENDAMENTO = QUADRO_AGENDAMENTO_SERVICOS
  // ?apenas=<quadro por empresa> → só os quadros por empresa; ?apenas=CONSULTOR DE PLANO… → só ele.
  // Nos dois casos não monta Consultor/Mecânico (a parte cara).
  const soOficina = QUADROS_EMPRESA.includes(apenas)
  const soPlanos = apenas === QUADRO_PLANOS
  // ?apenas=SETOR DE AGENDAMENTO DE SERVIÇOS (Campanha Pós-Venda) → só ele.
  const soAgendamento = apenas === QUADRO_AGENDAMENTO
  // ?apenas=MECÂNICO SÊNIOR LÍDER (Campanha Pós-Venda, 25/11/2026) → só ele.
  const soLider = apenas === QUADRO_MEC_LIDER
  const semBase = soOficina || soPlanos || soAgendamento || soLider
  const opts = { refresh, fundo }
  if (refresh) limparCachePossibilidades()

  // Várias empresas (seletor de empresas DAF da Matriz, 23/11/2026): o parâmetro chega como lista separada por
  // vírgula ("DOURADOS,TRÊS LAGOAS"). Com 2+ casas o quadro soma as casas (R$ e quantidades; Eficácia sobre as
  // horas somadas) a partir das bases de cada casa, que já ficam guardadas. Uma casa ou 'TODAS' = caminho de sempre.
  const casasDe = (v) => (v ? String(v).split(',').map(s => s.trim()).filter(Boolean) : [])
  const casasOficina = casasDe(empresaOficina), casasChefe = casasDe(empresaChefeOficina), casasGarantia = casasDe(empresaGarantia)
  const multiOficina = casasOficina.length > 1, multiChefe = casasChefe.length > 1, multiGarantia = casasGarantia.length > 1

  // SETOR GARANTIA lê o Supabase (gar_garantias) ao vivo — consulta leve e muda a cada atualização
  // de garantia, então não passa pelo cache da base.
  // CONSULTOR DE PLANO DE MANUTENÇÃO: contagens guardadas como a base; metas lidas na hora.
  let [base, oficina, chefeOficina, funilaria, garantia, planos, agendamento, auditoriaOs, prodConsultores, possibilidades, quadroConsultor, efProdCasa, fatEquipeChefe] = await Promise.all([
    // Consultor e Mecânico montados na hora, sem planilha (14/11/2026) — antes, base guardada por mecânico (ROF042/ROF096).
    semBase ? null : quadroMecanicoServicos(year, mecanico, incluirHoje).then(q => [q]).catch(err => { console.error('[bloco3-servicos] mecânico:', err.message); return [] }),
    // Várias casas: a Eficácia (único indicador) vem das horas somadas logo abaixo — não precisa da base.
    (empresaOficina && !multiOficina) ? baseOficinaServicos(year, empresaOficina, opts) : null,
    !empresaChefeOficina ? null : multiChefe
      ? Promise.all(casasChefe.map(c => baseChefeOficinaServicos(year, c, opts).catch(() => null)))
        .then(bs => ({ faturamento: somarMapas(bs.map(b => b?.faturamento)), metaFaturamento: somarMapas(bs.map(b => b?.metaFaturamento)), eficacia: {} }))
      : baseChefeOficinaServicos(year, empresaChefeOficina, opts),
    empresaFunilaria ? baseFunilariaServicos(year, empresaFunilaria, opts) : null,
    !empresaGarantia ? null : multiGarantia
      ? Promise.all(casasGarantia.map(c => getIndicadoresGarantia(year, c, { incluirHoje }).catch(() => null))).then(somarGarantias)
      : getIndicadoresGarantia(year, semTodas(empresaGarantia), { incluirHoje }).catch(() => null),
    (soAgendamento || soLider) ? null : basePlanosServicos(year, { ...opts, incluirHoje }) // aba Setores (soOficina) também mostra o Consultor de Plano
      .then(meses => getIndicadoresPlanos(year, meses))
      .catch(err => { console.error('[bloco3-servicos] planos:', err.message); return null }),
    (soPlanos || soLider) ? null : baseAgendamentoServicos(year, { ...opts, incluirHoje })
      .then(comMetasAtuaisAgendamento)
      .catch(err => { console.error('[bloco3-servicos] agendamento:', err.message); return null }),
    // Auditoria O.S. Aberta para o CONSULTOR DE SERVIÇOS (só quando o quadro dele é montado).
    semBase ? null : getIndicadoresAuditoriaOs(year, { incluirHoje }).catch(err => { console.error('[bloco3-servicos] auditoria O.S.:', err.message); return null }),
    // Produtividade % do consultor: mesma conta da aba Consultores de Pós-Vendas › Indicadores de Produtividade.
    semBase ? null : getProdutividadeConsultores(year, { incluirHoje }).catch(err => { console.error('[bloco3-servicos] produtividade consultor:', err.message); return null }),
    // Faturamento/Margem/Ticket do Consultor, Faturamento do Mecânico e da Funilaria: BI Possibilidades.
    (semBase && !empresaFunilaria) ? null : getValoresPossibilidades(year, { incluirHoje, consultor, mecanico, empresaFunilaria })
      .catch(err => { console.error('[bloco3-servicos] possibilidades:', err.message); return null }),
    semBase ? null : quadroConsultorServicos(year, consultor).catch(err => { console.error('[bloco3-servicos] consultor:', err.message); return null }),
    // SETOR DE MECÂNICA › Eficácia da Oficina: total da empresa na tela Indicadores de Produtividade (14/11/2026).
    (empresaOficina || empresaChefeOficina) ? getEficaciaProdutividadePorCasa(year, { incluirHoje }).catch(err => { console.error('[bloco3-servicos] indicadores produtividade:', err.message); return null }) : null,
    // CHEFE DE OFICINA › Faturamento Total Oficina (Equipe): setor Mecânica da Possibilidades na empresa (14/11/2026).
    !empresaChefeOficina ? null : (multiChefe
      ? Promise.all(casasChefe.map(c => getFaturamentoSetorMecanica(year, c, { incluirHoje }))).then(somarMapas)
      : getFaturamentoSetorMecanica(year, empresaChefeOficina, { incluirHoje })
    ).catch(err => { console.error('[bloco3-servicos] possibilidades (mecânica):', err.message); return null }),
  ])
  // SETOR DE MECÂNICA › Faturamento Total Oficina (Mecânica) (23/12/2026): setor Mecânica de cada casa marcada, somado,
  // e a meta aprovada da oficina de cada casa (sem "Produtivo Não Associado") — as contas do CHEFE DE OFICINA.
  let fatSetorMec = null
  if (empresaOficina) {
    const casasMec = (casasOficina.length === 1 && casasOficina[0] === EMPRESA_TODAS) ? CASAS_POSSIBILIDADES : casasOficina
    const [fats, metas] = await Promise.all([
      Promise.all(casasMec.map(c => getFaturamentoSetorMecanica(year, c, { incluirHoje }).catch(() => null))),
      Promise.all(casasMec.map(c => getMetaOficinaPeriodos(year, { empresaNome: EMPRESA_KEY_TO_RECEP[c] || c, semNaoAssociado: true }).catch(() => null))),
    ])
    fatSetorMec = { realizado: somarMapas(fats), meta: metas.some(Boolean) ? somarMapas(metas) : null }
  }
  // Eficácia das várias casas juntas (horas somadas), no mesmo mapa por "casa" usado abaixo.
  if (multiOficina || multiChefe) {
    efProdCasa = { ...(efProdCasa || {}) }
    for (const [param, casas, multi] of [[empresaOficina, casasOficina, multiOficina], [empresaChefeOficina, casasChefe, multiChefe]]) {
      if (multi && !efProdCasa[param]) efProdCasa[param] = await getEficaciaProdutividadeCasas(year, casas, { incluirHoje }).catch(() => null)
    }
  }
  // MECÂNICO SÊNIOR LÍDER (Chapadão do Sul): faturamento da linha OFICINA + meta da oficina + Eficácia da empresa.
  let lider = null
  if (!semBase || soLider) {
    const [fat, meta, ef] = await Promise.all([
      getOficinaPorCasa(year, { incluirHoje }).then(m => m?.[CASA_MEC_LIDER]?.fatTotal || null).catch(err => { console.error('[bloco3-servicos] mecânico líder (faturamento):', err.message); return null }),
      getMetaOficinaPeriodos(year, { empresaNome: EMPRESA_KEY_TO_RECEP[CASA_MEC_LIDER] }).catch(() => null),
      efProdCasa ? efProdCasa : getEficaciaProdutividadePorCasa(year, { incluirHoje }).catch(() => null),
    ])
    lider = { fat, meta, eficacia: ef?.[CASA_MEC_LIDER]?.eficacia || null }
  }
  if (base && quadroConsultor) base = [quadroConsultor, ...base]
  if (base) base = await comMetaMecanico(base, year, mecanico)
  const extras = mergeBlocoServicos(BLOCO_SERVICOS_TEMPLATE.filter(q => QUADROS_EMPRESA.includes(q.tituloGerente) || q.tituloGerente === QUADRO_PLANOS || q.tituloGerente === QUADRO_AGENDAMENTO),
    null, null, null, null, null, null, oficina, chefeOficina, funilaria, garantia, planos, agendamento)
  const porTitulo = Object.fromEntries(extras.map(q => [q.tituloGerente, q]))
  // A base guardada em cache pode ser de antes de um quadro novo existir: segue a ordem do template.
  const baseMap = Object.fromEntries((base || []).map(q => [q.tituloGerente, q]))
  const montados = BLOCO_SERVICOS_TEMPLATE
    .filter(q => base ? true : soLider ? q.tituloGerente === QUADRO_MEC_LIDER : soPlanos ? q.tituloGerente === QUADRO_PLANOS : soAgendamento ? q.tituloGerente === QUADRO_AGENDAMENTO
      : QUADROS_EMPRESA.includes(q.tituloGerente) || q.tituloGerente === QUADRO_AGENDAMENTO || q.tituloGerente === QUADRO_PLANOS)
    .map(q => porTitulo[q.tituloGerente] ?? baseMap[q.tituloGerente] ?? q)
    .map(q => comAuditoriaConsultor(q, auditoriaOs, consultor))
    .map(q => comProdutividadeConsultor(q, prodConsultores, consultor))
    .map(q => comPossibilidades(q, possibilidades))
    .map(q => {
      if (q.tituloGerente !== QUADRO_MEC_LIDER || !lider) return q
      const out = comRealizadoDe(q, { 'Faturamento Total Oficina (Peças + Serviços)': lider.fat || {}, 'Eficácia da Oficina': lider.eficacia || {} })
      return { ...out, kpis: out.kpis.map(k => (k.id === 1 && lider.meta ? injectMeta(k, lider.meta) : k)) }
    })
    .map(q => {
      // SETOR DE MECÂNICA e CHEFE DE OFICINA › Eficácia: total da empresa escolhida (tela Indicadores de Produtividade).
      const casa = q.tituloGerente === 'SETOR DE MECÂNICA' ? (empresaOficina || 'TODAS') : q.tituloGerente === 'CHEFE DE OFICINA' ? empresaChefeOficina : null
      const v = casa && efProdCasa?.[casa]
      let out = v ? comRealizadoDe(q, { 'Eficácia da Oficina': v.eficacia, 'Eficácia %': v.eficacia }) : q
      if (q.tituloGerente === 'CHEFE DE OFICINA' && fatEquipeChefe) out = comRealizadoDe(out, { 'Faturamento Total Oficina (Equipe)': fatEquipeChefe })
      if (q.tituloGerente === 'SETOR DE MECÂNICA' && fatSetorMec) {
        out = comRealizadoDe(out, { 'Faturamento Total Oficina (Mecânica)': fatSetorMec.realizado })
        out = { ...out, kpis: out.kpis.map(k => (k.id === 2 && fatSetorMec.meta ? injectMeta(k, fatSetorMec.meta) : k)) }
      }
      return out
    })
    .map(naOrdemDoTemplate)

  let quadros = aplicarPesos(montados, comNomesAntigos(await getPesos('bloco3-servicos', year)), year)
  // SETOR GARANTIA: meta das Regras de Garantias DAF (gar_metas_indicadores) — as digitadas na Matriz não valem.
  const metasManuaisServ = Object.fromEntries(Object.entries(comNomesAntigos(await getMetasManuais('bloco3-servicos', year)) || {}).filter(([k]) => !k.startsWith('SETOR GARANTIA|')))
  // CONSULTOR DE SERVIÇOS › Produtividade da Oficina: meta das Regras de Cores da tela de Indicadores de
  // Produtividade (limite inferior da faixa verde) — a digitada na Matriz não vale mais.
  const kpiProdCons = quadros.find(q => q.tituloGerente === 'CONSULTOR DE SERVIÇOS')?.kpis.find(k => k.indicador === 'Produtividade da Oficina')
  if (kpiProdCons) {
    const metaRegras = await metaProdutividadeRegrasCor(year).catch(err => { console.error('[bloco3-servicos] meta produtividade (regras de cores):', err.message); return null })
    if (metaRegras) metasManuaisServ[`CONSULTOR DE SERVIÇOS|${kpiProdCons.id}`] = metaRegras
  }
  // MECÂNICO › Eficácia / Produtividade da Oficina: meta das Regras de Cores da tela Indicadores de Produtividade
  // (14/11/2026) — a digitada na Matriz não vale mais.
  const qMec = quadros.find(q => q.tituloGerente === 'MECÂNICO')
  if (qMec) {
    // Eficiência %: meta das Regras de Cores › Eficiência (23/11/2026).
    const [mEf, mEi] = await Promise.all([metaProdutividadeRegrasCor(year, 'eficacia').catch(() => null), metaProdutividadeRegrasCor(year, 'eficiencia').catch(() => null)])
    for (const k of qMec.kpis) {
      const m = k.indicador === 'Eficácia %' ? mEf : k.indicador === 'Eficiência %' ? mEi : null
      if (m) metasManuaisServ[`MECÂNICO|${k.id}`] = m
    }
  }
  // SETOR DE MECÂNICA › Eficácia da Oficina: meta das Regras de Cores (Eficácia) da tela Indicadores de Produtividade.
  // Também o CHEFE DE OFICINA › Eficácia da Oficina (14/11/2026).
  const metaEf = await metaProdutividadeRegrasCor(year, 'eficacia').catch(() => null)
  for (const titulo of ['SETOR DE MECÂNICA', 'CHEFE DE OFICINA', QUADRO_MEC_LIDER]) {
    const kEf = quadros.find(q => q.tituloGerente === titulo)?.kpis.find(k => k.indicador === 'Eficácia da Oficina' || k.indicador === 'Eficácia %')
    if (kEf && metaEf) metasManuaisServ[`${titulo}|${kEf.id}`] = metaEf
  }
  quadros = aplicarMetasManuais(quadros, metasManuaisServ, year)
  return quadros
}

// ── Campanha Pós-Venda: quadros da Matriz em lote ────────────────────────────────────────────────
// POST /api/kpi/campanha-lote { year, pedidos: [{ k, tipo: 'servicos'|'posvenda'|'pecas', quadro, params }] }
// → { resultados: { k: quadro | null } }. Antes a Campanha fazia um pedido por pessoa (cada um montando
// planos/agendamento de novo); aqui pedidos iguais são calculados uma vez e as bases guardadas são devolvidas
// na hora (recálculo por trás, inclusive quando há meta nova aprovada).
const PARAMS_LOTE = {
  servicos: ['consultor', 'mecanico', 'empresaOficina', 'empresaChefeOficina', 'empresaFunilaria', 'empresaGarantia', 'apenas'],
  posvenda: ['empresaQualidade'],
  pecas: ['empresa', 'vendedor'],
}
const FN_LOTE = { servicos: quadrosBloco3Servicos, posvenda: quadrosBloco3PosVenda, pecas: quadrosBloco3Pecas }

// No máximo n cálculos ao mesmo tempo (pessoa sem base guardada lê os arquivos do SharePoint).
function limitador(n) {
  let ativos = 0
  const fila = []
  const proximo = () => {
    if (ativos >= n || !fila.length) return
    ativos++
    const { fn, ok, falha } = fila.shift()
    fn().then(ok, falha).finally(() => { ativos--; proximo() })
  }
  return fn => new Promise((ok, falha) => { fila.push({ fn, ok, falha }); proximo() })
}

router.post('/campanha-lote', requireConfig, wrap(async (req, res) => {
  const year = parseInt(req.body?.year) || new Date().getFullYear()
  const pedidos = Array.isArray(req.body?.pedidos) ? req.body.pedidos.slice(0, 500) : []
  const limitar = limitador(4)
  const consultas = new Map()
  const consulta = (tipo, params) => {
    const chave = `${tipo}|${JSON.stringify(params)}`
    if (!consultas.has(chave)) {
      consultas.set(chave, limitar(() => FN_LOTE[tipo]({ ...params, year, fundo: true }))
        .catch(err => { console.error('[campanha-lote]', tipo, err.message); return null }))
    }
    return consultas.get(chave)
  }
  const resultados = {}
  await Promise.all(pedidos.map(async (p) => {
    if (!p || !FN_LOTE[p.tipo] || p.k == null) return
    const params = {}
    for (const campo of PARAMS_LOTE[p.tipo]) if (p.params?.[campo]) params[campo] = String(p.params[campo])
    const quadros = await consulta(p.tipo, params)
    resultados[p.k] = (quadros || []).find(q => normPessoa(q.tituloGerente) === normPessoa(p.quadro)) || null
  }))
  res.json({ resultados })
}))

// Pré-cálculo depois da Atualização (Matriz + Campanha): recalcula e grava as bases de todos os
// consultores, mecânicos, vendedores, empresas e gerentes — a Campanha abre lendo o que já está pronto.
// Roda por trás, uma coisa de cada vez (memória do Railway). Empresas = as da Campanha (empresaErp).
const EMPRESAS_CAMPANHA = ['CAMPO GRANDE', 'DOURADOS', 'TRÊS LAGOAS', 'CHAPADÃO DO SUL']
let _aquecendo = false
export async function aquecerCacheCampanha(year = new Date().getFullYear()) {
  if (_aquecendo) return
  _aquecendo = true
  const t0 = Date.now()
  let ok = 0, falhas = 0
  const passo = async (nome, fn) => {
    try { await fn(); ok++ } catch (err) { falhas++; console.error('[pré-cálculo Campanha]', nome, err.message) }
  }
  const op = { refresh: true }
  try {
    // Medidas BI do ano (BI Possibilidades) já lidas: o 1º consultor escolhido abre na hora.
    await passo('possibilidades', () => getValoresPossibilidades(year))
    await passo('agendamento', () => baseAgendamentoServicos(year, op))
    await passo('planos', () => basePlanosServicos(year, op))
    await passo('gerentes', () => quadrosBloco3PosVenda({ year, refresh: true }))
    await passo('peças', () => quadrosBloco3Pecas({ year, refresh: true }))
    // Bloco 3 - Serviços como a tela pede (17/11/2026): aba Individual (sem pessoa) e Setores de cada empresa —
    // deixa guardados para todos garantias, auditoria, produtividade e Possibilidades (cacheSwr).
    await passo('serviços › individual', () => quadrosBloco3Servicos({ year }))
    await passo('serviços › setores (todas)', () => quadrosBloco3Servicos({ year, empresaGarantia: 'TODAS', empresaFunilaria: 'CAMPO GRANDE', apenas: 'SETOR DE MECÂNICA' }))
    for (const emp of EMPRESAS_CAMPANHA) {
      await passo(`serviços › setores ${emp}`, () => quadrosBloco3Servicos({ year, empresaOficina: emp, empresaChefeOficina: emp, empresaGarantia: emp, empresaFunilaria: 'CAMPO GRANDE', apenas: 'SETOR DE MECÂNICA' }))
    }
    for (const emp of EMPRESAS_CAMPANHA) {
      await passo(`setor mecânica ${emp}`, () => baseOficinaServicos(year, emp, op))
      await passo(`chefe de oficina ${emp}`, () => baseChefeOficinaServicos(year, emp, op))
      await passo(`funilaria ${emp}`, () => baseFunilariaServicos(year, emp, op))
    }
    // Listas dos seletores renovadas e guardadas (a Matriz abre com os nomes na hora).
    const [nomesC, nomesM, vend] = await Promise.all([
      listaNomesConsultores(year, null, op), listaNomesMecanicos(year, null, op), listVendedoresBalcao(year, null),
    ])
    const consultores = await filtrarAtivos(nomesC)
    const mecanicos = await filtrarAtivos(nomesM, 'mecanic')
    const vendedores = await filtrarAtivos(vend)
    // Consultores: não há mais base por consultor (quadroConsultorServicos não lê planilha) — nada a pré-calcular.
    void consultores
    // Mecânicos: não há mais base por mecânico (quadroMecanicoServicos não lê planilha) — nada a pré-calcular.
    void mecanicos
    for (const n of vendedores) await passo(`vendedor ${n}`, () => quadrosBloco3Pecas({ year, vendedor: n, refresh: true }))
    // Bloco 2 › Pós-Vendas (todas as empresas), já pronto para a Matriz abrir na hora (25/11/2026).
    await passo('bloco 2 › pós-vendas', () => indicadoresBloco2PosVenda({ year }))
  } finally {
    _aquecendo = false
    console.log(`[pré-cálculo Campanha] ${ok} bases gravadas, ${falhas} falhas, ${Math.round((Date.now() - t0) / 1000)} s`)
  }
}
aoTerminarSincronizacao((ano) => aquecerCacheCampanha(ano))

// Aquecimento ao ligar o servidor (19/11/2026): 1 min depois de subir (deploy/reinício), monta por trás os
// quadros principais do Bloco 3 — o primeiro usuário não espera o cálculo. Versão enxuta: só leituras do banco
// (Possibilidades, Produtividade, Garantias, Auditoria) e bases já guardadas; sem SharePoint, sem o laço de
// vendedores; uma coisa de cada vez; não roda com Atualização em andamento; falha só vai para o log.
// Desligar: KPI_AQUECER_AO_INICIAR=0.
async function aquecerAoIniciar() {
  if (process.env.KPI_AQUECER_AO_INICIAR === '0') return
  if (sincronizacaoEmAndamento() || _aquecendo) { console.log('[aquecimento ao iniciar] pulado: Atualização/pré-cálculo em andamento'); return }
  const year = new Date().getFullYear()
  const t0 = Date.now()
  let ok = 0, falhas = 0
  const passo = async (nome, fn) => {
    if (sincronizacaoEmAndamento()) return // a Atualização refaz tudo no fim
    try { await fn(); ok++ } catch (err) { falhas++; console.error('[aquecimento ao iniciar]', nome, err.message) }
  }
  await passo('possibilidades', () => getValoresPossibilidades(year))
  await passo('gerentes', () => quadrosBloco3PosVenda({ year }))
  await passo('serviços › individual', () => quadrosBloco3Servicos({ year }))
  await passo('serviços › setores (todas)', () => quadrosBloco3Servicos({ year, empresaGarantia: 'TODAS', empresaFunilaria: 'CAMPO GRANDE', apenas: 'SETOR DE MECÂNICA' }))
  for (const emp of EMPRESAS_CAMPANHA) {
    await passo(`serviços › setores ${emp}`, () => quadrosBloco3Servicos({ year, empresaOficina: emp, empresaChefeOficina: emp, empresaGarantia: emp, empresaFunilaria: 'CAMPO GRANDE', apenas: 'SETOR DE MECÂNICA' }))
  }
  await passo('peças', () => quadrosBloco3Pecas({ year }))
  // Bloco 2 › Pós-Vendas (todas as empresas) por último — lê SharePoint (Tempo na Oficina, Agendamento), 25/11/2026.
  await passo('bloco 2 › pós-vendas', () => indicadoresBloco2PosVenda({ year }))
  console.log(`[aquecimento ao iniciar] ${ok} quadros prontos, ${falhas} falhas, ${Math.round((Date.now() - t0) / 1000)} s`)
  // Saúde do Sistema (19/11/2026)
  resultadoRotina('aquecimento-kpi', { ok: falhas === 0, mensagem: `${ok} quadros prontos, ${falhas} falha(s)`, inicio: t0 })
}
setTimeout(() => { aquecerAoIniciar().catch(err => console.error('[aquecimento ao iniciar]', err.message)) }, 60_000).unref()

// Quadro OFICINA: não tem seletor de pessoa, então "todas as casas somadas" não é um número
// real de nenhuma unidade — exige escolher a empresa (como o Consultor/Mecânico exigem pessoa)
// pra só então calcular o total daquela casa. Montado à parte (cache próprio por empresa).
// Quadros por empresa da aba Setores: 'TODAS' = todas as lojas juntas (leitores sem filtro de empresa;
// Eficácia sobre as horas somadas, não média das lojas).
const EMPRESA_TODAS = 'TODAS'
const semTodas = (empresa) => (empresa === EMPRESA_TODAS ? null : empresa)

// (Soma período a período: somarMapas, mais abaixo — período sem valor em todas as casas fica null.)
// SETOR GARANTIA com várias casas: quantidades e metas somadas (meta só onde alguma casa tem meta).
const CAMPOS_GARANTIA = ['digitacaoAtrasada', 'aguardandoForaPrazo', 'aprovadaSemFaturamento', 'recusadaForaPrazo', 'titulosVencidos']
function somarGarantias(lista) {
  const validas = (lista || []).filter(Boolean)
  if (!validas.length) return null
  const out = { metas: null }
  for (const c of CAMPOS_GARANTIA) out[c] = somarMapas(validas.map(g => g[c]))
  const comMeta = validas.filter(g => g.metas)
  if (comMeta.length) out.metas = Object.fromEntries(CAMPOS_GARANTIA.map(c => [c, somarMapas(comMeta.map(g => g.metas[c]))]))
  return out
}

async function montarOficinaBloco3Servicos(year, empresaOficinaParam) {
  const empresaOficina = semTodas(empresaOficinaParam)
  let rof042Oficina = null, rof096Oficina = null
  try { rof042Oficina = await extractROF042PorMecanico(year, empresaOficina, null) } catch (_) { /* sem dados */ }
  try { rof096Oficina = await extractROF096PorMecanico(year, empresaOficina, null) } catch (_) { /* sem dados */ }
  const horas = computeHoras(rof042Oficina, rof096Oficina)
  return { eficacia: horas.eficacia }
}

// Quadro CHEFE DE OFICINA: mesmo padrão do OFICINA (sem pessoa, exige empresa, cache próprio), mas
// com o filtro Departamento Oficina/Setor Mecânica (mesmo do indicador 15 da Fontes), não o de Box.
async function montarChefeOficinaBloco3Servicos(year, empresaChefeOficina) {
  let rof042Equipe = null, rof096Equipe = null
  try { rof042Equipe = await extractFaturamentoEquipeOficina(year, empresaChefeOficina) } catch (_) { /* sem dados */ }
  try { rof096Equipe = await extractROF096EquipeOficina(year, empresaChefeOficina) } catch (_) { /* sem dados */ }
  const horas = computeHoras(rof042Equipe, rof096Equipe)
  // Meta do Faturamento (Equipe): Planejamento de Metas → departamento Oficina, setor Mecânica
  // (tipo 'mecanico' publicado = boxes Mecânica + Box Express), Peças + Serviços, só desta casa,
  // sem a linha "Produtivo Não Associado" (não tem box/setor).
  let metaFaturamento = null
  try { metaFaturamento = await getMetaOficinaPeriodos(year, { empresaNome: EMPRESA_KEY_TO_RECEP[empresaChefeOficina] || empresaChefeOficina, semNaoAssociado: true }) } catch (_) { /* sem meta */ }
  return {
    faturamento: sumPeriods(rof042Equipe?.vlProduto, rof042Equipe?.vlLiquido),
    metaFaturamento,
    eficacia: horas.eficacia,
  }
}

// Quadro SETOR FUNILARIA/PINTURA: mesmo padrão do SETOR DE MECÂNICA/CHEFE DE OFICINA (sem pessoa,
// exige empresa, cache próprio) — mesmo cálculo do indicador 14 da Fontes.
async function montarSetorFunilariaPinturaBloco3Servicos(year, empresaFunilariaParam) {
  const empresaFunilaria = semTodas(empresaFunilariaParam)
  let fat = null
  try { fat = await extractFaturamentoFunilariaPintura(year, empresaFunilaria) } catch (_) { /* sem dados */ }
  // Meta: Planejamento de Metas aprovado do setor Funilaria/Pintura (tipo 'funilaria'), desta casa.
  let meta = null
  try { meta = await getMetaFunilariaPeriodos(year, { empresaNome: EMPRESA_KEY_TO_RECEP[empresaFunilaria] || empresaFunilaria }) } catch (_) { /* sem meta */ }
  return { liquido: fat?.liquido ?? {}, meta }
}

// Quadros do Bloco 3 - Serviços com realizado e metas (sem pesos/metas manuais — aplicados na rota).
// Os quadros OFICINA e CHEFE DE OFICINA saem vazios daqui: a rota os preenche à parte
// (montarOficinaBloco3Servicos / montarChefeOficinaBloco3Servicos).
// Quadro CONSULTOR DE SERVIÇOS sem ler planilha nenhuma (13/11/2026): os realizados vêm do BI Possibilidades
// (comPossibilidades), da Produtividade (Indicadores) e da Auditoria O.S.; aqui só as metas aprovadas do
// Planejamento (fato_metas_publicadas / consultor aprovado — leitura leve, guardada 60 s em kpiMetas).
async function quadroConsultorServicos(year, consultor) {
  const [metaConsultor, margemConsultor, metaTicket] = await Promise.all([
    getMetaOficinaPeriodos(year, consultor ? { consultorNome: consultor } : {}).catch(() => null),
    getMetaMargemOficinaPeriodos(year, { consultorNome: consultor }).catch(() => null),
    getMetaTicketMedioPeriodos(year, { consultorNome: consultor }).catch(() => null),
  ])
  const tpl = BLOCO_SERVICOS_TEMPLATE.filter(q => q.tituloGerente === 'CONSULTOR DE SERVIÇOS')
  return mergeBlocoServicos(tpl, null, null, metaConsultor, null, margemConsultor, metaTicket)[0]
}

// Quadro MECÂNICO sem ler planilha (14/11/2026): Faturamento Total Oficina (Serviços) da Possibilidades
// (comPossibilidades) com a meta aprovada (comMetaMecanico); Eficácia e Produtividade da tela Indicadores de
// Produtividade (aba Mecânicos — horas do mecânico), meta das Regras de Cores (ver metas no fim da rota).
async function quadroMecanicoServicos(year, mecanico, incluirHoje) {
  const ep = await getEficaciaProdutividadeMecanico(year, mecanico, { incluirHoje })
  const tpl = BLOCO_SERVICOS_TEMPLATE.filter(q => q.tituloGerente === 'MECÂNICO')
  const q = mergeBlocoServicos(tpl, null, null, null, null)[0]
  return ep ? comRealizadoDe(q, { 'Eficácia %': ep.eficacia, 'Eficiência %': ep.eficiencia }) : q
}

// (antiga) Base pesada do Bloco 3 - Serviços: só o MECÂNICO (ROF042/ROF096 do SharePoint). O consultor não entra mais
// (quadroConsultorServicos) — antes cada consultor escolhido relia 3 relatórios (~20 s na primeira vez).
async function montarBaseBloco3Servicos(year, consultor, mecanico) {
  const pecasOficina = null, servicos = null

  // Mecânico: ROF042 (Vl Líquido + horas) e ROF096 (Horas Disponíveis) do
  // mesmo mecânico selecionado.
  let rof042 = null, rof096 = null
  try { rof042 = await extractROF042PorMecanico(year, null, mecanico) } catch (_) { /* sem dados */ }
  try { rof096 = await extractROF096PorMecanico(year, null, mecanico) } catch (_) { /* sem dados */ }
  const horas = computeHoras(rof042, rof096)

  // Meta de Faturamento Total Oficina: sem consultor selecionado, usa o total
  // (mecanico+funilaria+terceiros); com consultor, a meta já quebrada por ele.
  let metaConsultor = null
  try {
    metaConsultor = consultor
      ? await getMetaOficinaPeriodos(year, { consultorNome: consultor })
      : await getMetaOficinaPeriodos(year)
  } catch (_) { /* sem meta */ }

  let margemConsultor = null
  try { margemConsultor = await getMetaMargemOficinaPeriodos(year, { consultorNome: consultor }) } catch (_) { /* sem meta */ }

  let metaTicket = null
  try { metaTicket = await getMetaTicketMedioPeriodos(year, { consultorNome: consultor }) } catch (_) { /* sem meta */ }

  let metaMecanico = null
  try { metaMecanico = await getMetaMecanicoPeriodos(year, mecanico, await getFiltroBoxOficina()) } catch (_) { /* sem meta */ }

  return mergeBlocoServicos(
    BLOCO_SERVICOS_TEMPLATE,
    { pecasOficina, servicos },
    { vlLiquido: rof042?.vlLiquido ?? null, eficacia: horas.eficacia, produtividade: horas.produtividade },
    metaConsultor,
    metaMecanico,
    margemConsultor,
    metaTicket
  )
}

// GET /api/kpi/extractor/consultores?year=2026 — lista de consultores (RPR001
// Oficina + Recepcionista) pro seletor do bloco CONSULTOR DE SERVIÇOS
// Listas de nomes dos seletores (Consultor / Mecânico): lidas dos relatórios do SharePoint (lento, ~4–8 s
// a frio) e guardadas como as bases do Bloco 3 (devolve na hora, atualiza por trás). O filtro de
// funcionário ativo (dim_funcionarios) é aplicado na hora, sobre a lista guardada.
const listaNomesConsultores = (year, empresa, { refresh = false } = {}) =>
  obterBaseBloco3Servicos(`lista-consultores|${year}|${empresa || 'todas'}`, async () => {
    const [a, b] = await Promise.all([listConsultoresOficina(year, empresa), listConsultoresServicos(year, empresa)])
    return [...new Set([...a, ...b])]
  }, { refresh, checarMetas: false, porPeriodo: false })
const listaNomesMecanicos = (year, empresa, { refresh = false } = {}) =>
  obterBaseBloco3Servicos(`lista-mecanicos|${year}|${empresa || 'todas'}`, async () => {
    const [a, b] = await Promise.all([listMecanicosROF042(year, empresa), listMecanicosROF096(year, empresa)])
    return [...new Set([...a, ...b])]
  }, { refresh, checarMetas: false, porPeriodo: false })

router.get('/extractor/consultores', requireConfig, wrap(async (req, res) => {
  const year    = parseInt(req.query.year) || new Date().getFullYear()
  const empresa = req.query.empresa && req.query.empresa !== 'todas' ? req.query.empresa : null
  const consultores = (await filtrarAtivos(await listaNomesConsultores(year, empresa))).sort((x, y) => x.localeCompare(y, 'pt-BR'))
  res.json({ year, consultores })
}))

// GET /api/kpi/pessoas-por-empresa?year=2026 — em quais empresas DAF cada consultor, mecânico e vendedor teve
// movimento (BI Possibilidades). Os seletores de pessoa da Matriz filtram pelo seletor de empresas (23/11/2026).
router.get('/pessoas-por-empresa', requireConfig, wrap(async (req, res) => {
  const year = parseInt(req.query.year) || new Date().getFullYear()
  res.json({ year, ...((await getCasasPorPessoa(year)) || { consultores: {}, mecanicos: {}, vendedores: {} }) })
}))

// GET /api/kpi/extractor/mecanicos?year=2026 — lista de mecânicos (ROF042 +
// ROF096) pro seletor do bloco MECÂNICO
router.get('/extractor/mecanicos', requireConfig, wrap(async (req, res) => {
  const year    = parseInt(req.query.year) || new Date().getFullYear()
  const empresa = req.query.empresa && req.query.empresa !== 'todas' ? req.query.empresa : null
  const mecanicos = (await filtrarAtivos(await listaNomesMecanicos(year, empresa), 'mecanic')).sort((x, y) => x.localeCompare(y, 'pt-BR'))
  res.json({ year, mecanicos })
}))

// Metas aprovadas (fato_metas_publicadas) por período pros indicadores da aba Operacional
// que já têm meta na Gestão de Aprovação: hoje só o Faturamento total oficina (Peças + Serviços).
router.get('/bloco2-metas', wrap(async (req, res) => {
  const year = parseInt(req.query.year) || new Date().getFullYear()
  let oficina = null
  try { oficina = await getMetaOficinaPeriodos(year) } catch (_) { /* sem meta */ }
  res.json({ year, faturamentoTotalOficina: oficina })
}))

// Bloco 2 - Departamental › aba Pós-Vendas (24/11/2026): indicadores com as MESMAS contas do Bloco 3, sem conta nova.
// GET /api/kpi/bloco2-pos-venda?year=&empresas=&incluirHoje= → { indicadores: { 'nome do Bloco 2': { período: { meta, realizado } } } }
//   Faturamento Total Oficina, Margens (Serviços / Peças Oficina), O.S. sem veículo e O.S. >= 30 dias: os do GERENTE GERAL
//     PÓS-VENDAS (Bloco 3 › Gerentes), com as empresas marcadas.
//   Ticket médio e Passagem Total: linha OFICINA do BI Possibilidades (O.S. distintas); sem meta.
//   EFICIÊNCIA / EFICÁCIA / PRODUTIVIDADE: tela Indicadores de Produtividade (horas dos mecânicos Trucks); meta = Regras de Cores.
const BLOCO2_PV_DO_GERENTE_GERAL = {
  // (Faturamento Total Oficina: linha Total da Possibilidades, montado em indicadoresBloco2PosVenda.)
  // Nomes no Bloco 2 sem "Bruta" e sem "(total)" (24/11/2026).
  'Margem Serviços': 'Margem Bruta Serviços',
  'Margem Peças Oficina': 'Margem Bruta Peças Oficina',
  'O.S. aberta sem veículo na oficina': 'O.S. aberta sem veículo na oficina',
  'O.S. >= 30 dias': 'O.S. abertas >= 30 dias', // sem '(% do Valor)' (25/11/2026)
}
// Do GERENTE DE PROCESSOS E QUALIDADE (BI Agendamento de Serviços; grupo todo — o relatório não traz a empresa).
const BLOCO2_PV_DO_QUALIDADE = {
  'Agendamentos ativos': 'Taxa de Agendamento Ativo (Por Data Agendamento)', // 24/11/2026
  // 23/12/2026 (pedido do usuário): mesmos números e metas do Bloco 3.
  'Taxa de Agendamento (Por Campanhas)': 'Taxa de Agendamento (Por Campanhas)',
  'Taxa de No-show (Por Data Agendamento)': 'Taxa de No-show (Por Data Agendamento)',
}
router.get('/bloco2-pos-venda', requireConfig, wrap(async (req, res) => {
  const year = parseInt(req.query.year) || new Date().getFullYear()
  res.json(await indicadoresBloco2PosVenda({ year, empresas: req.query.empresas || null, incluirHoje: !!req.query.incluirHoje }))
}))

// Resultado inteiro guardado para todos até a próxima Atualização (cacheSwr, 25/11/2026): a aba abria esperando
// todas as fontes (SharePoint do Tempo na Oficina, Agendamento, Planos…) — ~27 s na 1ª vez. Agora a 1ª conta é
// feita por trás no aquecimento (ao ligar o servidor e depois de cada Atualização) e a tela abre na hora.
const _cacheBloco2Pv = new Map()
async function indicadoresBloco2PosVenda({ year, empresas = null, incluirHoje = false }) {
  const chave = `${year}|${empresas && empresas !== EMPRESA_TODAS ? empresas : 'TODAS'}|${incluirHoje ? 1 : 0}`
  const base = await cacheSwr(_cacheBloco2Pv, chave, () => calcularBloco2PosVenda({ year, empresas, incluirHoje }), { rotulo: 'bloco2-pos-venda' })
  // Turnover geral / técnicos (23/12/2026): BI › Indicadores de RH (Pós-Vendas › Serviços das lojas marcadas; meta da
  // engrenagem do BI). Fora do cache acima: segue a leitura do relatório do RH (30 min ou o Atualizar do BI).
  const casasSel = (empresas && empresas !== EMPRESA_TODAS) ? String(empresas).split(',').map(x => x.trim()).filter(Boolean) : null
  // NPS Fábrica (30/12/2026, pedido do usuário): Q.1 - ÍNDICE CSI do BI Pesquisa NPS DAF das empresas marcadas; sem meta.
  const [turnover, nps] = await Promise.all([
    getTurnoverMatriz(year, { grupo: 'TRUCKS', cidades: casasSel }).catch(err => { console.error('[bloco2-pos-venda] turnover RH:', err.message); return null }),
    getNpsCsiDaf(year, { casas: casasSel }).catch(err => { console.error('[bloco2-pos-venda] NPS DAF:', err.message); return null }),
  ])
  if (!turnover && !nps) return base
  const PERIODOS = [...ALL_MONTHS, 'q1', 'q2', 'q3', 'q4', 'fy', ...periodoSelExtra()]
  const linha = (t) => Object.fromEntries(PERIODOS.map(p => [p, { meta: t.meta?.[p] ?? null, realizado: t.realizado?.[p] ?? null }]))
  return { ...base, indicadores: { ...(base?.indicadores || {}),
    ...(turnover ? { 'Turnover geral': linha(turnover.geral), 'Turnover técnicos': linha(turnover.tecnicos) } : {}),
    ...(nps ? { 'NPS Fábrica': linha({ realizado: nps, meta: metaNpsDaf() }) } : {}) } }
}

async function calcularBloco2PosVenda({ year, empresas = null, incluirHoje = false }) {
  const casasSel = (empresas && empresas !== EMPRESA_TODAS) ? String(empresas).split(',').map(x => x.trim()).filter(Boolean) : null
  const chave = casasSel ? casasSel.join(',') : 'TODAS'
  const nomesSel = casasSel ? casasSel.map(c => EMPRESA_KEY_TO_RECEP[c] || c) : null
  const optsMeta = nomesSel ? { empresaNome: nomesSel } : { soTrucks: true }
  const [pv, oficina, efProd, mEficacia, mEficiencia, mProdutividade, metaOficina, metaBalcao, metaMargemBalcao, metaTicket, metaPassagens, prodConsultores, agendamento, planosPct, tempoOficina, garantias] = await Promise.all([
    quadrosBloco3PosVenda({ year, empresas: casasSel ? chave : null, incluirHoje })
      .catch(err => { console.error('[bloco2-pos-venda] gerentes:', err.message); return [] }),
    getOficinaPorCasa(year, { incluirHoje, casas: casasSel }).catch(err => { console.error('[bloco2-pos-venda] possibilidades:', err.message); return null }),
    (casasSel && casasSel.length > 1
      ? getEficaciaProdutividadeCasas(year, casasSel, { incluirHoje })
      : getEficaciaProdutividadePorCasa(year, { incluirHoje }).then(m => m?.[chave] || null)
    ).catch(err => { console.error('[bloco2-pos-venda] produtividade:', err.message); return null }),
    metaProdutividadeRegrasCor(year, 'eficacia').catch(() => null),
    metaProdutividadeRegrasCor(year, 'eficiencia').catch(() => null),
    metaProdutividadeRegrasCor(year, 'produtividade').catch(() => null),
    getMetaOficinaPeriodos(year, optsMeta).catch(() => null),
    getMetaPecasBalcaoPeriodos(year, optsMeta).catch(() => null),
    getMetaMargemBalcaoPeriodos(year, optsMeta).catch(() => null),
    // Ticket Médio e Passagens: metas publicadas (aprovadas) no planejamento dos consultores (24/11/2026).
    getMetaTicketMedioPeriodos(year, optsMeta).catch(() => null),
    getMetaPassagensPeriodos(year, optsMeta).catch(() => null),
    // Produtividade %: linha Total da aba Consultores da tela Indicadores de Produtividade (24/11/2026).
    getProdutividadeConsultores(year, { incluirHoje }).catch(err => { console.error('[bloco2-pos-venda] produtividade consultores:', err.message); return null }),
    // Total agendamento: Taxa de Agendamento da aba Por Data Agendamento do BI Agendamento (grupo todo).
    baseAgendamentoServicos(year, { incluirHoje }).then(comMetasAtuaisAgendamento).catch(err => { console.error('[bloco2-pos-venda] agendamento:', err.message); return null }),
    // Contratos novos / renovados em %: velocímetros da aba Resultado do BI Planos de Manutenção (grupo todo).
    basePlanosServicos(year, { incluirHoje }).then(meses => getPercentuaisPlanos(year, meses)).catch(err => { console.error('[bloco2-pos-venda] planos:', err.message); return null }),
    // Tempo veículo oficina / funilaria: Média de dias na oficina da aba Tempo na Oficina (Possibilidades), por setor.
    getTempoOficinaPorSetor(year, { incluirHoje, casas: casasSel }).catch(err => { console.error('[bloco2-pos-venda] tempo na oficina:', err.message); return null }),
    // Garantia em aberto: "Tempo de garantia em aberto" do Dashboard Garantias DAF (aba Com Garantista) + meta da engrenagem.
    getIndicadoresGarantia(year, casasSel ? casasSel.join(',') : null, { incluirHoje }).catch(err => { console.error('[bloco2-pos-venda] garantias:', err.message); return null }),
  ])
  const PERIODOS = [...ALL_MONTHS, ...ALL_WEEKS, 'q1', 'q2', 'q3', 'q4', 'fy', ...periodoSelExtra()]
  const soPeriodos = (k) => Object.fromEntries(PERIODOS.map(p => [p, { meta: k?.[p]?.meta ?? null, realizado: k?.[p]?.realizado ?? null }]))
  const indicadores = {}

  const geral = (pv || []).find(q => q.tituloGerente === 'GERENTE GERAL PÓS-VENDAS')
  for (const [nomeB2, nomeB3] of Object.entries(BLOCO2_PV_DO_GERENTE_GERAL)) {
    const k = geral?.kpis.find(x => x.indicador === nomeB3)
    if (k) indicadores[nomeB2] = soPeriodos(k)
  }
  for (const [nome, v] of [['Contratos novos', planosPct?.novos], ['Contratos renovados', planosPct?.renovados]]) {
    if (v) indicadores[nome] = Object.fromEntries(PERIODOS.map(p => [p, { meta: v.meta?.[p] ?? null, realizado: v.realizado?.[p] ?? null }]))
  }
  for (const [nome, v] of [['Tempo veículo oficina', tempoOficina?.mecanica], ['Tempo veículo funilaria', tempoOficina?.funilaria]]) {
    if (v) indicadores[nome] = Object.fromEntries(PERIODOS.map(p => [p, { meta: v.meta?.[p] ?? null, realizado: v.realizado?.[p] ?? null }]))
  }
  // Recusa de Garantia: card "Recusas de garantia" do Dashboard Com Garantista (% em quantidade) + meta da engrenagem.
  if (garantias?.recusasPct) {
    indicadores['Recusa de Garantia'] = Object.fromEntries(PERIODOS.map(p => [p, { meta: garantias.metas?.recusasPct?.[p] ?? null, realizado: garantias.recusasPct[p] ?? null }]))
  }
  // Absorção de PV (23/12/2026): % ABSORÇÃO DO PÓS-VENDAS do DRE Gerencial das empresas marcadas; meta = Orçamento.
  const absorcao = await getAbsorcaoPosVenda(year, { grupo: 'TRUCKS', cidades: casasSel }).catch(err => { console.error('[bloco2-pos-venda] absorção DRE:', err.message); return null })
  if (absorcao) indicadores['Absorção de PV'] = Object.fromEntries(PERIODOS.map(p => [p, { meta: absorcao.meta[p] ?? null, realizado: absorcao.realizado[p] ?? null }]))
  // Garantias (23/12/2026, pedido do usuário): mesmos números do Bloco 3 (Garantias DAF, empresas marcadas) e
  // meta das Regras e Metas de Garantias DAF.
  for (const [nome, campo] of [['Garantias com Digitação Atrasada', 'digitacaoAtrasada'], ['Garantias Recusadas (fora do prazo)', 'recusadaForaPrazo'], ['Garantias a Receber Vencidas', 'titulosVencidos']]) {
    const v = garantias?.[campo]
    if (v) indicadores[nome] = Object.fromEntries(PERIODOS.map(p => [p, { meta: garantias.metas?.[campo]?.[p] ?? null, realizado: v[p] ?? null }]))
  }
  if (garantias?.tempoAberto) {
    indicadores['Tempo de garantia em aberto'] = Object.fromEntries(PERIODOS.map(p => [p, { meta: garantias.metas?.tempoAberto?.[p] ?? null, realizado: garantias.tempoAberto[p] ?? null }]))
  }
  if (agendamento?.taxaAgData) {
    const t = agendamento.taxaAgData
    indicadores['Total agendamento'] = Object.fromEntries(PERIODOS.map(p => [p, { meta: t.meta?.[p] ?? null, realizado: t.realizado?.[p] ?? null }]))
  }
  const qualidade = (pv || []).find(q => q.tituloGerente === 'GERENTE DE PROCESSOS E QUALIDADE')
  for (const [nomeB2, nomeB3] of Object.entries(BLOCO2_PV_DO_QUALIDADE)) {
    const k = qualidade?.kpis.find(x => x.indicador === nomeB3)
    if (k) indicadores[nomeB2] = soPeriodos(k)
  }

  // Ticket / Passagem / Eficiência / Eficácia / Produtividade: quadro montado aqui (realizado + metas mês a mês).
  const o = oficina?.[chave]
  const q = {
    tituloGerente: 'BLOCO2-PV',
    kpis: [
      { id: 1, indicador: 'Ticket Médio Total Oficina' }, { id: 2, indicador: 'Passagem Total' },
      { id: 3, indicador: 'Eficiência %' }, { id: 4, indicador: 'Eficácia %' }, { id: 5, indicador: 'Produtividade %' },
    ],
  }
  const comValores = comRealizadoDe(q, {
    'Ticket Médio Total Oficina': o?.ticket, 'Passagem Total': o?.passagens,
    'Eficiência %': efProd?.eficiencia, 'Eficácia %': efProd?.eficacia, 'Produtividade %': casasSel ? prodConsultores?.casasSel?.(casasSel) : prodConsultores?.grupo?.realizado,
  })
  // Faturamento Total Oficina (Peças + Serviços) do Bloco 2 (24/11/2026, pedido do usuário): linha TOTAL da
  // Possibilidades - Sintonia do Dia (BALCÃO PEÇAS + OFICINA), não só a OFICINA do Gerente Geral.
  // Realizado = Real Total das duas linhas; Meta = meta aprovada da Oficina + meta de Peças Balcão.
  const FAT = 'Faturamento Total Oficina (Peças + Serviços)'
  const realTotal = somarMapas([o?.fatTotal, o?.balcaoFat])
  const metaTotal = somarMapas([metaOficina, metaBalcao])
  indicadores[FAT] = Object.fromEntries(PERIODOS.map(p => [p, { meta: metaTotal?.[p] ?? null, realizado: realTotal?.[p] ?? null }]))
  // Margem Bruta Peças Balcão (24/11/2026): linha BALCÃO PEÇAS da Possibilidades (Margem Peças ÷ Real Peças) e a meta
  // de margem do Balcão (fato_rascunho_metas_pecas) — mesma conta dos Gerentes Filial / Gerente Atacado Peças.
  indicadores['Margem Peças Balcão'] = Object.fromEntries(PERIODOS.map(p => [p, { meta: metaMargemBalcao?.[p] ?? null, realizado: o?.balcaoMargemPecas?.[p] ?? null }]))

  const metas = {}
  // Metas de Ticket / Passagens já vêm por período (não mês a mês): entram depois, direto.
  if (mEficiencia) metas['BLOCO2-PV|3'] = mEficiencia
  if (mEficacia) metas['BLOCO2-PV|4'] = mEficacia
  if (mProdutividade) metas['BLOCO2-PV|5'] = mProdutividade
  const [final] = aplicarMetasManuais([comValores], metas, year)
  for (const k of final.kpis) indicadores[k.indicador] = soPeriodos(k)
  for (const [nome, m] of [['Ticket Médio Total Oficina', metaTicket], ['Passagem Total', metaPassagens]]) {
    if (!m || !indicadores[nome]) continue
    for (const p of PERIODOS) indicadores[nome][p] = { ...indicadores[nome][p], meta: m[p] ?? null }
  }

  return { year, empresas: chave, indicadores }
}

router.get('/bloco2', requireConfig, wrap(async (req, res) => {
  const cache = await getCachePlanilha('bloco2')
  res.json(cache ?? await getBloco2())
}))

// GET /api/kpi/bloco1-dre?year=2026 — Bloco 1 - Corporativo (23/12/2026): indicadores da DRE Gerencial (realizado =
// Livro Razão, meta = Orçamento) de todas as empresas Trucks (o Bloco 1 é do grupo todo na Matriz).
// { indicadores: { [nome]: { m01..m12, q1..q4, fy: { meta, realizado } } } }
router.get('/bloco1-dre', wrap(async (req, res) => {
  const year = parseInt(req.query.year) || new Date().getFullYear()
  // empresas (27/12/2026): cidades marcadas no seletor DAF ('DOURADOS,TRÊS LAGOAS'); sem = todas as Trucks.
  const cidades = String(req.query.empresas || '').split(',').map(s => s.trim()).filter(Boolean)
  res.json({ indicadores: (await getBloco1Dre(year, { grupo: 'TRUCKS', cidades: cidades.length ? cidades : null, meses: mesesSelDe(req.query.meses) })) || {} })
}))

router.get('/bloco1', requireConfig, wrap(async (_, res) => {
  const cache = await getCachePlanilha('bloco1')
  res.json(cache ?? await getBloco1())
}))
router.get('/resultados', requireConfig, wrap(async (_, res) => {
  const cache = await getCachePlanilha('resultados')
  res.json(cache ?? await getResultados())
}))

router.get('/backlog', requireConfig, wrap(async (_, res) => {
  const cache = await getCachePlanilha('backlog')
  res.json(cache ?? await getBacklog())
}))

// ── Sincronização manual da Matriz de KPIs ───────────────────────────────────────

// GET /api/kpi/sync/status — última execução manual
router.get('/sync/status', wrap(async (_, res) => {
  const status = await getStatusSincronizacao()
  res.json({ ...status, executandoAgora: sincronizacaoEmAndamento() })
}))

// POST /api/kpi/sync/executar — dispara "Atualizar KPIs"; roda em background e
// responde de imediato (o passe completo pode levar minutos) — o frontend faz
// polling de /sync/status até ultimaExecucao.finalizado_em aparecer.
router.post('/sync/executar', requireConfig, (req, res) => {
  if (sincronizacaoEmAndamento()) {
    return res.status(409).json({ error: 'sincronizacao_em_andamento', message: 'Já existe uma sincronização em andamento.' })
  }
  executarSincronizacao('MANUAL', req.body?.usuario_email || null)
    .catch(err => console.error('[KPI Sync] Erro na sincronização manual:', err.message))
  res.status(202).json({ message: 'Sincronização iniciada.' })
})

// POST /api/kpi/sync/campanha?year=2026 — só o passo da Campanha Pós-Venda (fato_campanha_diario).
// Espera terminar (normalmente segundos, quando os arquivos já estão no cache do extrator).
router.post('/sync/campanha', requireConfig, wrap(async (req, res) => {
  if (sincronizacaoEmAndamento()) {
    return res.status(409).json({ error: 'sincronizacao_em_andamento', message: 'Já existe uma sincronização em andamento. Tente em alguns minutos.' })
  }
  const ano = parseInt(req.query.year) || new Date().getFullYear()
  const resultado = await executarSincronizacaoCampanha(ano)
  res.json({ ok: true, ano, ...resultado })
}))

router.post('/cache/invalidate', requireConfig, (req, res) => {
  invalidateCache()
  clearExtractorCache()
  res.json({ message: 'Cache limpo. Próxima requisição buscará dados frescos do SharePoint.' })
})

// ── Rotas do Extractor (Vendas de Produtos) ──────────────────────────────────

// GET /api/kpi/extractor/files?year=2026  — lista arquivos disponíveis na pasta
router.get('/extractor/files', requireConfig, wrap(async (req, res) => {
  const year = parseInt(req.query.year) || new Date().getFullYear()
  const files = await listVendasProdutoFiles(year)
  res.json({ year, count: files.length, files })
}))

// GET /api/kpi/extractor/consolidado?year=2026  — pipeline completo RPR001
router.get('/extractor/consolidado', requireConfig, wrap(async (req, res) => {
  const year = parseInt(req.query.year) || new Date().getFullYear()
  const data = await getConsolidatedKpiData(year)
  if (!data) return res.status(404).json({ error: 'Nenhum arquivo encontrado para o ano solicitado.' })
  res.json(data)
}))

// Converte chave do EmpresaSelector → nome usado no arquivo recepcionista
const EMPRESA_KEY_TO_RECEP = {
  'CAMPO GRANDE':     'CAIOBA TRUCKS - CAMPO GRANDE',
  'DOURADOS':         'CAIOBA TRUCKS - DOURADOS',
  'TRÊS LAGOAS':      'CAIOBA TRUCKS - TRES LAGOAS',
  'CHAPADÃO DO SUL':  'CAIOBA TRUCKS - CHAPADAO',
}


// Descrição de origem de cada linha da Auditoria de Fontes (botão "i" na tela): arquivo,
// coluna usada e filtros aplicados. Letras/índices seguem o mapa C do sharepointExtractor.
// ── Mesclagem de várias empresas no Auditoria de Fontes ──────────────────────
// Mapas por período (q1..q4, fy, meses, semanas) são somados; percentuais são
// recalculados a partir das somas (lucro ÷ faturamento), nunca somados.
function somarMapas(mapas) {
  const chaves = new Set(mapas.flatMap(m => Object.keys(m || {})))
  const out = {}
  for (const k of chaves) {
    const vals = mapas.map(m => m?.[k]).filter(v => typeof v === 'number')
    out[k] = vals.length ? vals.reduce((s, v) => s + v, 0) : null
  }
  return out
}
function razaoMapas(num, den) {
  const out = {}
  for (const k of new Set([...Object.keys(num || {}), ...Object.keys(den || {})])) {
    const n = num?.[k], d = den?.[k]
    out[k] = (typeof d === 'number' && d > 0 && typeof n === 'number') ? (n / d) * 100 : null
  }
  return out
}
function mesclarFontes(partes) {
  const primeiroMeta = (campo) => partes.map(p => p[campo]?.metaData).find(Boolean) ?? null
  const ext = partes.map(p => p.extractorData).filter(Boolean)
  const srv = partes.map(p => p.servicosData).filter(Boolean)
  const r42 = partes.map(p => p.rof042Data).filter(Boolean)
  const r96 = partes.map(p => p.rof096Data).filter(Boolean)
  const blc = partes.map(p => p.blcData).filter(Boolean)
  const equ = partes.map(p => p.equipeData).filter(Boolean)
  const fun = partes.map(p => p.funilariaData).filter(Boolean)
  const campos = (lista, nomes) => Object.fromEntries(nomes.map(n => [n, somarMapas(lista.map(x => x[n]))]))

  let extractorData = null
  if (ext.length) {
    const auds = ext.map(e => e.auditoria ?? {})
    const chaves = new Set(auds.flatMap(a => Object.keys(a)))
    const aud = {}
    for (const k of chaves) {
      if (/_margem$/.test(k)) continue
      aud[k] = somarMapas(auds.map(a => a[k]))
    }
    aud.ind3_margem = razaoMapas(aud.ind3_lucroLiquido, aud.ind3_fatLiquido)
    extractorData = { auditoria: aud, metaData: ext.find(e => e.metaData)?.metaData ?? null }
  }
  let servicosData = null
  if (srv.length) {
    const c = campos(srv, ['faturamentoBruto', 'margemBrutaRs'])
    servicosData = { ...c, margemBruta: razaoMapas(c.margemBrutaRs, c.faturamentoBruto), metaData: primeiroMeta('servicosData') }
  }
  let rof042Data = null
  if (r42.length) rof042Data = { ...campos(r42, ['hrVend', 'hrAplic', 'vlLiquido']), metaData: primeiroMeta('rof042Data') }
  let rof096Data = null
  if (r96.length) rof096Data = { ...campos(r96, ['disponiveis']), metaData: primeiroMeta('rof096Data') }
  let blcData = null
  if (blc.length) {
    const c = campos(blc, ['vendas', 'devolucoes', 'liquido', 'margemContVendas', 'margemContDevolucoes', 'margemContLiquido'])
    blcData = { ...c, margemPct: razaoMapas(c.margemContLiquido, c.liquido), metaData: primeiroMeta('blcData') }
  }
  let equipeData = null
  if (equ.length) equipeData = { ...campos(equ, ['vlLiquido', 'vlProduto']), metaData: primeiroMeta('equipeData') }
  let funilariaData = null
  if (fun.length) funilariaData = { ...campos(fun, ['totServ', 'totPec']), metaData: primeiroMeta('funilariaData') }
  return { extractorData, servicosData, rof042Data, rof096Data, blcData, equipeData, funilariaData }
}

function infoAuditoria(row) {
  if (row.fonte === 'RESULTADO') return null
  const f = row.fonte
  const m = row.metrica || ''
  const boxFiltro = ['Somente produtivos dos boxes Mecânica e Box Express (pelo nome, no Cadastro de Funcionários; quem não está no cadastro ou não tem box fica de fora)']
  if (/RPR001/.test(f)) {
    const balcao = row.id === 9 || row.id === 10
    const coluna = /VlMargemCont/.test(m) ? 'NFItem_VlMargemCont (coluna U)' : /VlTotal/.test(m) ? 'NFItem_VlTotal (coluna AV)' : m
    const filtros = [
      balcao ? 'Somente linhas SEM OS vinculada (NF_OsTipoDes, coluna H, em branco) — Balcão'
             : 'Somente linhas COM OS vinculada (NF_OsTipoDes, coluna H, preenchida) — Oficina',
      'Natureza da operação (coluna E): "VEN" = venda, "DVE"/"DEVOLU" = devolução; outras linhas são ignoradas',
      'Linhas com valor total zerado são ignoradas',
      'Período pela data de movimento (NF_DataMov, coluna AG)',
    ]
    if (row.id === 11) filtros.splice(2, 0, 'Somente tipo de produto (NFItem_ProdTipoCod, coluna AL) 2, 24, 27 ou 28 (TRP)')
    if (/VEN/.test(m) && !/−/.test(m)) filtros.splice(2, 0, 'Considera só as linhas de venda (VEN)')
    if (/DVE/.test(m) && !/−/.test(m)) filtros.splice(2, 0, 'Considera só as linhas de devolução (DVE)')
    return { arquivo: 'RPR001_VENDAPRODUTO AAAA.MM.xlsx (Vendas de Produtos)', coluna, filtros }
  }
  if (/recepcionista/i.test(f)) {
    const coluna = m === 'margem_servico' ? 'margem_servico' : /tot_pec/.test(m) ? 'tot_pec' : 'tot_serv'
    const filtros = ['Período pela data de emissão (NotaFiscal_DataEmissao)', 'Linhas com valor zerado são ignoradas']
    if (row.id === 14) filtros.push('Somente linhas cujo Tipo de O.S. (TipoOS_Sigla) está cadastrado em Tipos de O.S. como departamento Oficina e setor Funilaria/Pintura')
    return { arquivo: 'REL_VENDARECEPCIONISTA_REPORT', coluna, filtros }
  }
  if (/ROF042/.test(f)) {
    const coluna = /Hr\. Total/.test(m) ? 'Hr. Total (coluna P)'
      : /Hr\. Vend\./.test(m) ? 'Hr. Vend. (coluna Q)'
      : /Vl Produto/.test(m) ? 'Vl Produto (coluna Z)'
      : /Vl Líquido/.test(m) ? 'Vl Líquido (coluna V)'
      : m
    const depSetorFiltro = ['Somente produtivos do departamento Oficina e setor Mecânica (pelo nome, no Cadastro de Funcionários; quem não está no cadastro ou não tem os dois fica de fora)']
    return {
      arquivo: 'ROF042_FaturamentoServicosProdutivos_Excel',
      coluna,
      filtros: ['Período pela data NF Data (coluna AB)', 'Linhas cujo Produtivo (coluna B) é "Produtivo Não Associado ..." ficam de fora', 'Linhas sem horas e sem valor líquido são ignoradas', ...(row.id === 15 ? depSetorFiltro : boxFiltro)],
    }
  }
  if (/ROF096/.test(f)) {
    return {
      arquivo: 'ROF096_FECHAMENTOCARTAOPRODUCAO',
      coluna: 'Horas disponíveis (coluna M)',
      filtros: ['Período pela data (coluna D)', 'Linhas com horas disponíveis zeradas são ignoradas', ...boxFiltro],
    }
  }
  return null
}

// GET /api/kpi/auditoria?year=2026&empresa=CAMPO+GRANDE  — valores brutos por fonte para conferência
router.get('/auditoria', requireConfig, wrap(async (req, res) => {
  const year        = parseInt(req.query.year) || new Date().getFullYear()
  if (req.query.refresh === '1') clearExtractorCache()
  // empresas: uma, várias (separadas por vírgula) ou nenhuma = todas.
  const lista = String(req.query.empresas || req.query.empresa || '')
    .split(',').map(e => e.trim()).filter(e => e && e !== 'todas')
  const indicadorId = parseInt(req.query.indicador) || null
  const USA = { consolidado: [1, 2, 5, 11, 12], servicos: [1, 3, 4, 12], rof042: [6, 7, 8], rof096: [6, 7], balcao: [9, 10], equipe: [15], funilaria: [14] }
  const precisa = (fontes) => !indicadorId || fontes.includes(indicadorId)

  // "Entre datas" — conferência pontual por intervalo de datas (em vez de mês), em qualquer
  // indicador: toda fonte usada aqui (RPR001, Recepcionista, ROF042, ROF096, Balcão) já tem `dia`
  // na linha bruta. Ao criar um indicador novo, só ligar o id dele num dos grupos do USA acima (se
  // a fonte já existir) e acrescentar o bloco `if (indicadorId === N)` abaixo com o cálculo.
  const dataInicio = req.query.dataInicio || null
  const dataFim     = req.query.dataFim || null
  if (dataInicio && dataFim) {
    const empresaKey   = lista[0] ?? null
    const empresaRecep = empresaKey ? EMPRESA_KEY_TO_RECEP[empresaKey.toUpperCase()] ?? null : null
    const [a, serv, rof042, rof096, blc, equ, fun] = await Promise.all([
      precisa(USA.consolidado) ? getAuditoriaPorData(year, empresaKey, dataInicio, dataFim) : null,
      precisa(USA.servicos)    ? extractServicosOficinaPorData(year, empresaRecep, dataInicio, dataFim) : null,
      precisa(USA.rof042)      ? extractROF042PorData(year, empresaKey, dataInicio, dataFim) : null,
      precisa(USA.rof096)      ? extractROF096PorData(year, empresaKey, dataInicio, dataFim) : null,
      precisa(USA.balcao)      ? extractBalcaoPorData(year, empresaKey, dataInicio, dataFim) : null,
      precisa(USA.equipe)      ? extractFaturamentoEquipeOficinaPorData(year, empresaKey, dataInicio, dataFim) : null,
      precisa(USA.funilaria)   ? extractFaturamentoFunilariaPinturaPorData(year, empresaRecep, dataInicio, dataFim) : null,
    ])
    const v = (x) => ({ intervalo: x })
    let indicadores = []
    if (indicadorId === 1) {
      const fonteA = a?.ind1_fatLiquido ?? null
      const fonteB = serv?.totServ ?? null
      const soma = (fonteA != null || fonteB != null) ? (fonteA ?? 0) + (fonteB ?? 0) : null
      indicadores = [
        { id: 1, indicador: 'Faturamento Total Oficina', fonte: 'Fonte A — RPR001',        metrica: 'NFItem_VlTotal — VEN',      tipo: 'R$', valores: v(a?.ind1_fatVendas ?? null) },
        { id: 1, indicador: 'Faturamento Total Oficina', fonte: 'Fonte A — RPR001',        metrica: 'NFItem_VlTotal — DVE',      tipo: 'R$', valores: v(a?.ind1_fatDevolucoes ?? null) },
        { id: 1, indicador: 'Faturamento Total Oficina', fonte: 'Fonte A — RPR001',        metrica: 'VEN − DVE (líquido)',       tipo: 'R$', valores: v(fonteA) },
        { id: 1, indicador: 'Faturamento Total Oficina', fonte: 'Fonte B — Recepcionista', metrica: 'tot_serv',                  tipo: 'R$', valores: v(fonteB) },
        { id: 1, indicador: 'Faturamento Total Oficina', fonte: 'RESULTADO',               metrica: 'Fonte A líquido + Fonte B', tipo: 'R$', valores: v(soma) },
      ]
    } else if (indicadorId === 2) {
      indicadores = [
        { id: 2, indicador: 'Faturamento Total Peças Oficina', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlTotal — VEN',      tipo: 'R$', valores: v(a?.ind1_fatVendas ?? null) },
        { id: 2, indicador: 'Faturamento Total Peças Oficina', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlTotal — DVE',      tipo: 'R$', valores: v(a?.ind1_fatDevolucoes ?? null) },
        { id: 2, indicador: 'Faturamento Total Peças Oficina', fonte: 'RESULTADO',        metrica: 'Fonte A VEN − Fonte A DVE', tipo: 'R$', valores: v(a?.ind1_fatLiquido ?? null) },
      ]
    } else if (indicadorId === 3) {
      indicadores = [
        { id: 3, indicador: 'Faturamento Total Serviços Oficina', fonte: 'Fonte A — Recepcionista', metrica: 'tot_serv', tipo: 'R$', valores: v(serv?.totServ ?? null) },
        { id: 3, indicador: 'Faturamento Total Serviços Oficina', fonte: 'RESULTADO',               metrica: 'SUM(tot_serv)', tipo: 'R$', valores: v(serv?.totServ ?? null) },
      ]
    } else if (indicadorId === 4) {
      const margemPct = (serv?.totServ > 0 && serv?.margemServico != null) ? (serv.margemServico / serv.totServ) * 100 : null
      indicadores = [
        { id: 4, indicador: 'Margem Bruta Serviços', fonte: 'Fonte A — Recepcionista', metrica: 'margem_servico', tipo: 'R$', valores: v(serv?.margemServico ?? null) },
        { id: 4, indicador: 'Margem Bruta Serviços', fonte: 'Fonte B — Recepcionista', metrica: 'tot_serv',        tipo: 'R$', valores: v(serv?.totServ ?? null) },
        { id: 4, indicador: 'Margem Bruta Serviços', fonte: 'RESULTADO',               metrica: 'Fonte A ÷ Fonte B × 100', tipo: '%', valores: v(margemPct) },
      ]
    } else if (indicadorId === 5) {
      indicadores = [
        { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlMargemCont — VEN', tipo: 'R$', valores: v(a?.ind3_lucroVendas ?? null) },
        { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlMargemCont — DVE', tipo: 'R$', valores: v(a?.ind3_lucroDevolucoes ?? null) },
        { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'Fonte A — RPR001', metrica: 'VEN − DVE (líquido)',       tipo: 'R$', valores: v(a?.ind3_lucroLiquido ?? null) },
        { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'Fonte B — RPR001', metrica: 'NFItem_VlTotal — VEN',      tipo: 'R$', valores: v(a?.ind3_fatVendas ?? null) },
        { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'Fonte B — RPR001', metrica: 'NFItem_VlTotal — DVE',      tipo: 'R$', valores: v(a?.ind3_fatDevolucoes ?? null) },
        { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'Fonte B — RPR001', metrica: 'VEN − DVE (líquido)',       tipo: 'R$', valores: v(a?.ind3_fatLiquido ?? null) },
        { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'RESULTADO',        metrica: 'Fonte A ÷ Fonte B × 100',   tipo: '%',  valores: v(a?.ind3_margem ?? null) },
      ]
    } else if (indicadorId === 6) {
      const eficacia = (rof096?.disponiveis > 0 && rof042?.hrVend != null) ? (rof042.hrVend / rof096.disponiveis) * 100 : null
      indicadores = [
        { id: 6, indicador: 'Eficácia da Oficina', fonte: 'Fonte A — ROF042_FaturamentoServicosProdutivos_Excel', metrica: 'Hr. Vend.',   tipo: 'h', valores: v(rof042?.hrVend ?? null) },
        { id: 6, indicador: 'Eficácia da Oficina', fonte: 'Fonte B — ROF096_FECHAMENTOCARTAOPRODUCAO', metrica: 'disponíveis', tipo: 'h', valores: v(rof096?.disponiveis ?? null) },
        { id: 6, indicador: 'Eficácia da Oficina', fonte: 'RESULTADO',        metrica: 'Hr. Vend. ÷ Disponíveis × 100', tipo: '%', valores: v(eficacia) },
      ]
    } else if (indicadorId === 7) {
      const produtividade = (rof096?.disponiveis > 0 && rof042?.hrAplic != null) ? (rof042.hrAplic / rof096.disponiveis) * 100 : null
      indicadores = [
        { id: 7, indicador: 'Produtividade da Oficina', fonte: 'Fonte A — ROF042_FaturamentoServicosProdutivos_Excel', metrica: 'Hr. Total',   tipo: 'h', valores: v(rof042?.hrAplic ?? null) },
        { id: 7, indicador: 'Produtividade da Oficina', fonte: 'Fonte B — ROF096_FECHAMENTOCARTAOPRODUCAO', metrica: 'disponíveis', tipo: 'h', valores: v(rof096?.disponiveis ?? null) },
        { id: 7, indicador: 'Produtividade da Oficina', fonte: 'RESULTADO',        metrica: 'Hr. Total ÷ Disponíveis × 100', tipo: '%', valores: v(produtividade) },
      ]
    } else if (indicadorId === 8) {
      const eficiencia = (rof042?.hrAplic > 0 && rof042?.hrVend != null) ? (rof042.hrVend / rof042.hrAplic) * 100 : null
      indicadores = [
        { id: 8, indicador: 'Eficiência da Oficina', fonte: 'Fonte A — ROF042_FaturamentoServicosProdutivos_Excel', metrica: 'Hr. Vend.',  tipo: 'h', valores: v(rof042?.hrVend ?? null) },
        { id: 8, indicador: 'Eficiência da Oficina', fonte: 'Fonte B — ROF042_FaturamentoServicosProdutivos_Excel', metrica: 'Hr. Total',  tipo: 'h', valores: v(rof042?.hrAplic ?? null) },
        { id: 8, indicador: 'Eficiência da Oficina', fonte: 'RESULTADO',        metrica: 'Hr. Vend. ÷ Hr. Total × 100', tipo: '%', valores: v(eficiencia) },
      ]
    } else if (indicadorId === 9) {
      indicadores = [
        { id: 9, indicador: 'Faturamento Total Peças Balcão', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlTotal — VEN', tipo: 'R$', valores: v(blc?.vendas ?? null) },
        { id: 9, indicador: 'Faturamento Total Peças Balcão', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlTotal — DVE', tipo: 'R$', valores: v(blc?.devolucoes ?? null) },
        { id: 9, indicador: 'Faturamento Total Peças Balcão', fonte: 'RESULTADO',        metrica: 'VEN − DVE (líquido)', tipo: 'R$', valores: v(blc?.liquido ?? null) },
      ]
    } else if (indicadorId === 10) {
      indicadores = [
        { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlMargemCont — VEN',   tipo: 'R$', valores: v(blc?.margemContVendas ?? null) },
        { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlMargemCont — DVE',   tipo: 'R$', valores: v(blc?.margemContDevolucoes ?? null) },
        { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'Fonte A — RPR001', metrica: 'VEN − DVE (líquido margem)', tipo: 'R$', valores: v(blc?.margemContLiquido ?? null) },
        { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'Fonte B — RPR001', metrica: 'NFItem_VlTotal — VEN',        tipo: 'R$', valores: v(blc?.vendas ?? null) },
        { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'Fonte B — RPR001', metrica: 'NFItem_VlTotal — DVE',        tipo: 'R$', valores: v(blc?.devolucoes ?? null) },
        { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'Fonte B — RPR001', metrica: 'VEN − DVE (líquido fat.)',   tipo: 'R$', valores: v(blc?.liquido ?? null) },
        { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'RESULTADO',        metrica: 'Fonte A ÷ Fonte B × 100',    tipo: '%',  valores: v(blc?.margemPct ?? null) },
      ]
    } else if (indicadorId === 11) {
      indicadores = [
        { id: 11, indicador: 'Faturamento TRP', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlTotal — VEN (ProdTipoCod 2,24,27,28)', tipo: 'R$', valores: v(a?.ind10_trpVendas ?? null) },
        { id: 11, indicador: 'Faturamento TRP', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlTotal — DVE (ProdTipoCod 2,24,27,28)', tipo: 'R$', valores: v(a?.ind10_trpDevolucoes ?? null) },
        { id: 11, indicador: 'Faturamento TRP', fonte: 'RESULTADO',        metrica: 'VEN − DVE (líquido)',                           tipo: 'R$', valores: v(a?.ind10_trpLiquido ?? null) },
      ]
    } else if (indicadorId === 12) {
      const fonteA = (() => {
        const a1 = a?.ind1_fatLiquido ?? null, b1 = serv?.totServ ?? null
        return (a1 != null || b1 != null) ? (a1 ?? 0) + (b1 ?? 0) : null
      })()
      const pas = a?.ind12_passagens ?? null
      const ticket = (pas > 0 && fonteA != null) ? fonteA / pas : null
      indicadores = [
        { id: 12, indicador: 'Ticket Médio da Oficina', fonte: 'Fonte A — Faturamento Total Oficina', metrica: 'Fonte A líquido + Fonte B',        tipo: 'R$', valores: v(fonteA) },
        { id: 12, indicador: 'Ticket Médio da Oficina', fonte: 'Fonte B — RPR001',                     metrica: 'OS únicas (passagens na oficina)', tipo: 'un', valores: v(pas) },
        { id: 12, indicador: 'Ticket Médio da Oficina', fonte: 'RESULTADO',                            metrica: 'Fonte A ÷ Fonte B',                tipo: 'R$', valores: v(ticket) },
      ]
    } else if (indicadorId === 14) {
      const soma = (fun?.totServ != null || fun?.totPec != null) ? (fun?.totServ ?? 0) + (fun?.totPec ?? 0) : null
      indicadores = [
        { id: 14, indicador: 'Faturamento Total Funilaria/Pintura (Departamento)', fonte: 'Fonte A — REL_VENDARECEPCIONISTA_REPORT', metrica: 'tot_serv (serviços)', tipo: 'R$', valores: v(fun?.totServ ?? null) },
        { id: 14, indicador: 'Faturamento Total Funilaria/Pintura (Departamento)', fonte: 'Fonte B — REL_VENDARECEPCIONISTA_REPORT', metrica: 'tot_pec (peças)',     tipo: 'R$', valores: v(fun?.totPec ?? null) },
        { id: 14, indicador: 'Faturamento Total Funilaria/Pintura (Departamento)', fonte: 'RESULTADO',                               metrica: 'Fonte A + Fonte B',   tipo: 'R$', valores: v(soma) },
      ]
    } else if (indicadorId === 15) {
      const soma = (equ?.vlProduto != null || equ?.vlLiquido != null) ? (equ?.vlProduto ?? 0) + (equ?.vlLiquido ?? 0) : null
      indicadores = [
        { id: 15, indicador: 'Faturamento Total Oficina (Equipe)', fonte: 'Fonte A — ROF042_FaturamentoServicosProdutivos_Excel', metrica: 'Vl Produto (peças)',   tipo: 'R$', valores: v(equ?.vlProduto ?? null) },
        { id: 15, indicador: 'Faturamento Total Oficina (Equipe)', fonte: 'Fonte B — ROF042_FaturamentoServicosProdutivos_Excel', metrica: 'Vl Líquido (serviços)', tipo: 'R$', valores: v(equ?.vlLiquido ?? null) },
        { id: 15, indicador: 'Faturamento Total Oficina (Equipe)', fonte: 'RESULTADO',         metrica: 'Fonte A + Fonte B',     tipo: 'R$', valores: v(soma) },
      ]
    }
    return res.json({
      year, porData: true, dataInicio, dataFim,
      indicadores: indicadores.map(r => ({ ...r, info: infoAuditoria(r) })),
      metaData: null,
    })
  }

  const buscarFontes = async (empresaKey) => {
    const empresaRecep = empresaKey ? EMPRESA_KEY_TO_RECEP[empresaKey.toUpperCase()] ?? null : null
    const pedidos = [
      precisa(USA.consolidado) ? getConsolidatedKpiData(year, empresaKey) : null,
      precisa(USA.servicos)    ? extractServicosOficina(year, empresaRecep) : null,
      precisa(USA.rof042)      ? extractROF042(year, empresaKey) : null,
      precisa(USA.rof096)      ? extractROF096(year, empresaKey) : null,
      precisa(USA.balcao)      ? extractBalcao(year, empresaKey) : null,
      precisa(USA.equipe)      ? extractFaturamentoEquipeOficina(year, empresaKey) : null,
      precisa(USA.funilaria)   ? extractFaturamentoFunilariaPintura(year, empresaRecep) : null,
    ]
    const [extractorData, servicosData, rof042Data, rof096Data, blcData, equipeData, funilariaData] = await Promise.allSettled(
      pedidos.map(p => p ?? Promise.resolve(null))
    ).then(rs => rs.map(r => r.status === 'fulfilled' ? r.value : null))
    return { extractorData, servicosData, rof042Data, rof096Data, blcData, equipeData, funilariaData }
  }

  let fontes
  if (lista.length <= 1) {
    fontes = await buscarFontes(lista[0] ?? null)
  } else {
    const partes = await Promise.all(lista.map(buscarFontes))
    fontes = mesclarFontes(partes)
  }
  const { extractorData, servicosData, rof042Data, rof096Data, blcData, equipeData, funilariaData } = fontes

  if (precisa(USA.consolidado) && !extractorData) return res.status(404).json({ error: 'Sem dados para o ano solicitado.' })

  const a = extractorData?.auditoria ?? {}

  const indicadores = [
      // ── Indicador 1 ──────────────────────────────────────────────────────
      { id: 1, indicador: 'Faturamento Total Oficina', fonte: 'Fonte A — RPR001',        metrica: 'NFItem_VlTotal — VEN',         tipo: 'R$', valores: a.ind1_fatVendas },
      { id: 1, indicador: 'Faturamento Total Oficina', fonte: 'Fonte A — RPR001',        metrica: 'NFItem_VlTotal — DVE',         tipo: 'R$', valores: a.ind1_fatDevolucoes },
      { id: 1, indicador: 'Faturamento Total Oficina', fonte: 'Fonte A — RPR001',        metrica: 'VEN − DVE (líquido)',          tipo: 'R$', valores: a.ind1_fatLiquido },
      { id: 1, indicador: 'Faturamento Total Oficina', fonte: 'Fonte B — Recepcionista', metrica: 'tot_serv',                     tipo: 'R$', valores: servicosData?.faturamentoBruto ?? {} },
      { id: 1, indicador: 'Faturamento Total Oficina', fonte: 'RESULTADO',               metrica: 'Fonte A líquido + Fonte B',    tipo: 'R$', valores: (() => {
        const a1 = a.ind1_fatLiquido ?? {}, b1 = servicosData?.faturamentoBruto ?? {}
        const r = {}; for (const k of Object.keys(a1)) r[k] = (a1[k] ?? 0) + (b1[k] ?? 0); return r
      })() },

      // ── Indicador 2 — Faturamento Total Peças Oficina ───────────────────
      { id: 2, indicador: 'Faturamento Total Peças Oficina', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlTotal — VEN',   tipo: 'R$', valores: a.ind1_fatVendas },
      { id: 2, indicador: 'Faturamento Total Peças Oficina', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlTotal — DVE',   tipo: 'R$', valores: a.ind1_fatDevolucoes },
      { id: 2, indicador: 'Faturamento Total Peças Oficina', fonte: 'RESULTADO',        metrica: 'Fonte A VEN − Fonte A DVE', tipo: 'R$', valores: a.ind1_fatLiquido },

      // ── Indicador 3 — Faturamento Total Serviços Oficina ───────────────
      { id: 3, indicador: 'Faturamento Total Serviços Oficina', fonte: 'Fonte A — Recepcionista', metrica: 'tot_serv',         tipo: 'R$', valores: servicosData?.faturamentoBruto ?? {} },
      { id: 3, indicador: 'Faturamento Total Serviços Oficina', fonte: 'RESULTADO',               metrica: 'SUM(tot_serv)',    tipo: 'R$', valores: servicosData?.faturamentoBruto ?? {} },

      // ── Indicador 4 — Margem Bruta Serviços ─────────────────────────────
      { id: 4, indicador: 'Margem Bruta Serviços',     fonte: 'Fonte A — Recepcionista', metrica: 'margem_servico',               tipo: 'R$', valores: servicosData?.margemBrutaRs ?? {} },
      { id: 4, indicador: 'Margem Bruta Serviços',     fonte: 'Fonte B — Recepcionista', metrica: 'tot_serv',                     tipo: 'R$', valores: servicosData?.faturamentoBruto ?? {} },
      { id: 4, indicador: 'Margem Bruta Serviços',     fonte: 'RESULTADO',               metrica: 'Fonte A ÷ Fonte B × 100',      tipo: '%',  valores: servicosData?.margemBruta ?? {} },

      // ── Indicador 5 — Margem Bruta Peças Oficina ────────────────────────
      { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'Fonte A — RPR001',         metrica: 'NFItem_VlMargemCont — VEN',   tipo: 'R$', valores: a.ind3_lucroVendas },
      { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'Fonte A — RPR001',         metrica: 'NFItem_VlMargemCont — DVE',   tipo: 'R$', valores: a.ind3_lucroDevolucoes },
      { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'Fonte A — RPR001',         metrica: 'VEN − DVE (líquido)',         tipo: 'R$', valores: a.ind3_lucroLiquido },
      { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'Fonte B — RPR001',         metrica: 'NFItem_VlTotal — VEN',        tipo: 'R$', valores: a.ind3_fatVendas },
      { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'Fonte B — RPR001',         metrica: 'NFItem_VlTotal — DVE',        tipo: 'R$', valores: a.ind3_fatDevolucoes },
      { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'Fonte B — RPR001',         metrica: 'VEN − DVE (líquido)',         tipo: 'R$', valores: a.ind3_fatLiquido },
      { id: 5, indicador: 'Margem Bruta Peças Oficina', fonte: 'RESULTADO',                metrica: 'Fonte A ÷ Fonte B × 100',    tipo: '%',  valores: a.ind3_margem },

      // ── Indicador 9 — Faturamento Total Peças Balcão ────────────────────
      { id: 9, indicador: 'Faturamento Total Peças Balcão', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlTotal — VEN', tipo: 'R$', valores: blcData?.vendas      ?? {} },
      { id: 9, indicador: 'Faturamento Total Peças Balcão', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlTotal — DVE', tipo: 'R$', valores: blcData?.devolucoes  ?? {} },
      { id: 9, indicador: 'Faturamento Total Peças Balcão', fonte: 'RESULTADO',        metrica: 'VEN − DVE (líquido)', tipo: 'R$', valores: blcData?.liquido     ?? {} },

      // ── Indicador 10 — Margem Bruta Peças Balcão ──────────────────────────
      { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlMargemCont — VEN',    tipo: 'R$', valores: blcData?.margemContVendas     ?? {} },
      { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlMargemCont — DVE',    tipo: 'R$', valores: blcData?.margemContDevolucoes  ?? {} },
      { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'Fonte A — RPR001', metrica: 'VEN − DVE (líquido margem)',  tipo: 'R$', valores: blcData?.margemContLiquido     ?? {} },
      { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'Fonte B — RPR001', metrica: 'NFItem_VlTotal — VEN',         tipo: 'R$', valores: blcData?.vendas               ?? {} },
      { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'Fonte B — RPR001', metrica: 'NFItem_VlTotal — DVE',         tipo: 'R$', valores: blcData?.devolucoes            ?? {} },
      { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'Fonte B — RPR001', metrica: 'VEN − DVE (líquido fat.)',     tipo: 'R$', valores: blcData?.liquido               ?? {} },
      { id: 10, indicador: 'Margem Bruta Peças Balcão', fonte: 'RESULTADO',        metrica: 'Fonte A ÷ Fonte B × 100',     tipo: '%',  valores: blcData?.margemPct              ?? {} },

      // ── Indicador 11 — Faturamento TRP ──────────────────────────────────
      // ── Indicador 12 — Ticket Médio da Oficina (Faturamento Total Oficina ÷ Passagens) ──
      { id: 12, indicador: 'Ticket Médio da Oficina', fonte: 'Fonte A — Faturamento Total Oficina', metrica: 'Fonte A líquido + Fonte B', tipo: 'R$', valores: (() => {
        const a1 = a.ind1_fatLiquido ?? {}, b1 = servicosData?.faturamentoBruto ?? {}
        const r = {}; for (const k of new Set([...Object.keys(a1), ...Object.keys(b1)])) r[k] = (a1[k] ?? 0) + (b1[k] ?? 0); return r
      })() },
      { id: 12, indicador: 'Ticket Médio da Oficina', fonte: 'Fonte B — RPR001', metrica: 'OS únicas (passagens na oficina)', tipo: 'un', valores: a.ind12_passagens ?? {} },
      { id: 12, indicador: 'Ticket Médio da Oficina', fonte: 'RESULTADO', metrica: 'Fonte A ÷ Fonte B', tipo: 'R$', valores: (() => {
        const fat = (() => { const a1 = a.ind1_fatLiquido ?? {}, b1 = servicosData?.faturamentoBruto ?? {}; const r = {}; for (const k of new Set([...Object.keys(a1), ...Object.keys(b1)])) r[k] = (a1[k] ?? 0) + (b1[k] ?? 0); return r })()
        const pas = a.ind12_passagens ?? {}
        const r = {}
        for (const k of new Set([...Object.keys(fat), ...Object.keys(pas)])) r[k] = (pas[k] > 0 && fat[k] != null) ? fat[k] / pas[k] : null
        return r
      })() },

      // ── Indicador 11 — Faturamento TRP ──
      { id: 11, indicador: 'Faturamento TRP', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlTotal — VEN (ProdTipoCod 2,24,27,28)', tipo: 'R$', valores: a.ind10_trpVendas },
      { id: 11, indicador: 'Faturamento TRP', fonte: 'Fonte A — RPR001', metrica: 'NFItem_VlTotal — DVE (ProdTipoCod 2,24,27,28)', tipo: 'R$', valores: a.ind10_trpDevolucoes },
      { id: 11, indicador: 'Faturamento TRP', fonte: 'RESULTADO',        metrica: 'VEN − DVE (líquido)',                           tipo: 'R$', valores: a.ind10_trpLiquido },

      // ── Indicador 6 — Eficácia da Oficina ───────────────────────────────
      { id: 6, indicador: 'Eficácia da Oficina', fonte: 'Fonte A — ROF042_FaturamentoServicosProdutivos_Excel', metrica: 'Hr. Vend.',      tipo: 'h',  valores: rof042Data?.hrVend      ?? {} },
      { id: 6, indicador: 'Eficácia da Oficina', fonte: 'Fonte B — ROF096_FECHAMENTOCARTAOPRODUCAO', metrica: 'disponíveis',    tipo: 'h',  valores: rof096Data?.disponiveis ?? {} },
      { id: 6, indicador: 'Eficácia da Oficina', fonte: 'RESULTADO',        metrica: 'Hr. Vend. ÷ Disponíveis × 100', tipo: '%', valores: (() => {
        const vend = rof042Data?.hrVend      ?? {}
        const disp = rof096Data?.disponiveis ?? {}
        const keys = [...new Set([...Object.keys(vend), ...Object.keys(disp)])]
        const r = {}
        for (const k of keys) {
          const v = vend[k] ?? null, d = disp[k] ?? null
          r[k] = (d != null && d > 0) ? (v ?? 0) / d * 100 : null
        }
        return r
      })() },

      // ── Indicador 7 — Produtividade da Oficina ──────────────────────────
      { id: 7, indicador: 'Produtividade da Oficina', fonte: 'Fonte A — ROF042_FaturamentoServicosProdutivos_Excel', metrica: 'Hr. Total',    tipo: 'h',  valores: rof042Data?.hrAplic     ?? {} },
      { id: 7, indicador: 'Produtividade da Oficina', fonte: 'Fonte B — ROF096_FECHAMENTOCARTAOPRODUCAO', metrica: 'disponíveis',  tipo: 'h',  valores: rof096Data?.disponiveis ?? {} },
      { id: 7, indicador: 'Produtividade da Oficina', fonte: 'RESULTADO',        metrica: 'Hr. Total ÷ Disponíveis × 100', tipo: '%', valores: (() => {
        const aplic = rof042Data?.hrAplic    ?? {}
        const disp  = rof096Data?.disponiveis ?? {}
        const keys  = [...new Set([...Object.keys(aplic), ...Object.keys(disp)])]
        const r = {}
        for (const k of keys) {
          const a = aplic[k] ?? null, d = disp[k] ?? null
          r[k] = (d != null && d > 0) ? (a ?? 0) / d * 100 : null
        }
        return r
      })() },

      // ── Indicador 8 — Eficiência da Oficina ─────────────────────────────
      { id: 8, indicador: 'Eficiência da Oficina', fonte: 'Fonte A — ROF042_FaturamentoServicosProdutivos_Excel', metrica: 'Hr. Vend.',  tipo: 'h', valores: rof042Data?.hrVend  ?? {} },
      { id: 8, indicador: 'Eficiência da Oficina', fonte: 'Fonte B — ROF042_FaturamentoServicosProdutivos_Excel', metrica: 'Hr. Total',  tipo: 'h', valores: rof042Data?.hrAplic ?? {} },
      { id: 8, indicador: 'Eficiência da Oficina', fonte: 'RESULTADO',        metrica: 'Hr. Vend. ÷ Hr. Total × 100', tipo: '%', valores: (() => {
        const vend = rof042Data?.hrVend  ?? {}
        const gast = rof042Data?.hrAplic ?? {}
        const keys = [...new Set([...Object.keys(vend), ...Object.keys(gast)])]
        const r = {}
        for (const k of keys) {
          const v = vend[k] ?? null, g = gast[k] ?? null
          r[k] = (g != null && g > 0) ? (v ?? 0) / g * 100 : null
        }
        return r
      })() },

      // ── Indicador 14 — Faturamento Total Funilaria/Pintura (Departamento) ──
      // tot_serv + tot_pec do Recepcionista (relatório de faturamento dos consultores de serviço),
      // só das linhas cujo Tipo de O.S. (dim_tipos_os) é departamento Oficina/setor Funilaria-Pintura.
      { id: 14, indicador: 'Faturamento Total Funilaria/Pintura (Departamento)', fonte: 'Fonte A — REL_VENDARECEPCIONISTA_REPORT', metrica: 'tot_serv (serviços)', tipo: 'R$', valores: funilariaData?.totServ ?? {} },
      { id: 14, indicador: 'Faturamento Total Funilaria/Pintura (Departamento)', fonte: 'Fonte B — REL_VENDARECEPCIONISTA_REPORT', metrica: 'tot_pec (peças)',     tipo: 'R$', valores: funilariaData?.totPec  ?? {} },
      { id: 14, indicador: 'Faturamento Total Funilaria/Pintura (Departamento)', fonte: 'RESULTADO', metrica: 'Fonte A + Fonte B', tipo: 'R$', valores: (() => {
        const s = funilariaData?.totServ ?? {}, p = funilariaData?.totPec ?? {}
        const r = {}; for (const k of new Set([...Object.keys(s), ...Object.keys(p)])) r[k] = (s[k] ?? 0) + (p[k] ?? 0); return r
      })() },

      // ── Indicador 15 — Faturamento Total Oficina (Equipe) ───────────────
      // Peças (Vl Produto) + Serviços (Vl Líquido) do ROF042, só dos produtivos do
      // departamento Oficina/setor Mecânica (diferente do filtro de Box dos ids 6/7/8).
      { id: 15, indicador: 'Faturamento Total Oficina (Equipe)', fonte: 'Fonte A — ROF042_FaturamentoServicosProdutivos_Excel', metrica: 'Vl Produto (peças)', tipo: 'R$', valores: equipeData?.vlProduto ?? {} },
      { id: 15, indicador: 'Faturamento Total Oficina (Equipe)', fonte: 'Fonte B — ROF042_FaturamentoServicosProdutivos_Excel', metrica: 'Vl Líquido (serviços)', tipo: 'R$', valores: equipeData?.vlLiquido ?? {} },
      { id: 15, indicador: 'Faturamento Total Oficina (Equipe)', fonte: 'RESULTADO', metrica: 'Fonte A + Fonte B', tipo: 'R$', valores: (() => {
        const p = equipeData?.vlProduto ?? {}, l = equipeData?.vlLiquido ?? {}
        const r = {}; for (const k of new Set([...Object.keys(p), ...Object.keys(l)])) r[k] = (p[k] ?? 0) + (l[k] ?? 0); return r
      })() },
  ]
  res.json({
    year,
    indicadores: indicadores.filter(r => !indicadorId || r.id === indicadorId).map(r => ({ ...r, info: infoAuditoria(r) })),
    metaData: (extractorData ?? rof042Data ?? rof096Data ?? blcData ?? servicosData ?? equipeData ?? funilariaData)?.metaData ?? null,
  })
}))

// GET /api/kpi/extractor/rof096/files
router.get('/extractor/rof096/files', requireConfig, wrap(async (req, res) => {
  const files = await listROF096Files()
  res.json({ count: files.length, files })
}))

// GET /api/kpi/extractor/rof096/horas?year=2026&empresa=CAMPO+GRANDE
router.get('/extractor/rof096/horas', requireConfig, wrap(async (req, res) => {
  const year    = parseInt(req.query.year) || new Date().getFullYear()
  const empresa = req.query.empresa && req.query.empresa !== 'todas' ? req.query.empresa : null
  const data    = await extractROF096(year, empresa)
  if (!data) return res.status(404).json({ error: 'Nenhum dado ROF096 encontrado.' })
  res.json(data)
}))

// GET /api/kpi/extractor/rof042/files  — lista arquivos ROF042
router.get('/extractor/rof042/files', requireConfig, wrap(async (req, res) => {
  const files = await listROF042Files()
  res.json({ count: files.length, files })
}))

// GET /api/kpi/extractor/rof042/horas?year=2026&empresa=CAMPO+GRANDE
router.get('/extractor/rof042/horas', requireConfig, wrap(async (req, res) => {
  const year    = parseInt(req.query.year) || new Date().getFullYear()
  const empresa = req.query.empresa && req.query.empresa !== 'todas' ? req.query.empresa : null
  const data    = await extractROF042(year, empresa)
  if (!data) return res.status(404).json({ error: 'Nenhum dado ROF042 encontrado.' })
  res.json(data)
}))

// GET /api/kpi/extractor/recepcionista/files  — lista todos os arquivos REL_VENDARECEPCIONISTA_REPORT
router.get('/extractor/recepcionista/files', requireConfig, wrap(async (req, res) => {
  const files = await listRecepcionistaFiles()
  res.json({ count: files.length, files })
}))

// GET /api/kpi/extractor/recepcionista/servicos?year=2026  — faturamento bruto de serviços consolidado
router.get('/extractor/recepcionista/servicos', requireConfig, wrap(async (req, res) => {
  const year = parseInt(req.query.year) || new Date().getFullYear()
  const data = await extractServicosOficina(year)
  if (!data) return res.status(404).json({ error: 'Nenhum dado de serviços encontrado para o ano solicitado.' })
  res.json(data)
}))

// Handler de erros das rotas KPI
router.use((err, req, res, _next) => {
  console.error('[KPI]', err.message)
  res.status(500).json({ error: 'sharepoint_error', message: err.message })
})

// ══ Matriz de KPIs - Honda (22/12/2026) ═══════════════════════════════════════════════════════════════════════════
// Cópia do Bloco 3 - Serviços para a Caiobá Motos (Campo Grande e Barretos), com as MESMAS contas da DAF:
//   Faturamento / margens / ticket  → Possibilidades - Sintonia do Dia (realizado das Motos vem da MicroWork)
//   Eficácia / Produtividade / Eficiência → tela Indicadores de Produtividade (empresas Caiobá Motos)
//   Metas → Planejamento de Metas aprovado (fato_metas_publicadas) e Regras de Cores (Eficácia/Produtividade)
// Quadros sem fonte das Motos (Garantia, Agendamento, Plano de Manutenção, Auditoria O.S., Absorção, NPS) ficam em
// branco. Pesos e metas digitadas: bloco 'honda-bloco3-servicos' (kpi_pesos / kpi_metas_manuais).
// GET /api/kpi/honda/bloco3-servicos?year=&empresas=CAMPO GRANDE,BARRETOS&consultor=&mecanico=&incluirHoje=
const HONDA_EMPRESAS = {
  'CAMPO GRANDE': { norm: 'CAIOBA - CAMPO GRANDE', nome: 'CAIOBÁ MOTOS - CAMPO GRANDE' },
  BARRETOS: { norm: 'TEMM MOTOS - BARRETOS', nome: 'CAIOBÁ MOTOS - BARRETOS' },
}
const META_ZERO_HONDA = Object.fromEntries([...ALL_MONTHS, ...ALL_WEEKS, 'q1', 'q2', 'q3', 'q4', 'fy', 'sel'].map(p => [p, 0]))
const BLOCO_HONDA = 'honda-bloco3-servicos'
const copiaQuadro = (lista, titulo, novoTitulo = titulo) => {
  const q = lista.find(x => x.tituloGerente === titulo)
  return q ? { ...JSON.parse(JSON.stringify(q)), tituloGerente: novoTitulo } : null
}
// Gerentes (22/12/2026, pedido do usuário): na Honda um gerente só, GERENTE PÓS-VENDAS, com todos os indicadores
// dos gerentes da DAF juntos (os do Gerente de Serviço + Garantias Recusadas do Geral; Contratos novos/renovados saíram);
// os valores seguem o seletor de empresas (Todas = as duas lojas). Sem Gerente de Processos e Qualidade.
const QUADRO_GERENTE_HONDA = 'GERENTE PÓS-VENDAS'
function gerenteHonda() {
  const q = copiaQuadro(BLOCO3_PV_TEMPLATE, 'GERENTE DE SERVIÇO - CAMPO GRANDE', QUADRO_GERENTE_HONDA)
  const geral = copiaQuadro(BLOCO3_PV_TEMPLATE, 'GERENTE GERAL PÓS-VENDAS')
  if (!q) return null
  void geral
  // Garantias do Garantias DAF trocadas (22/12/2026, pedido do usuário) pelo Contas a Receber HONDA, em 3 tópicos:
  // títulos vencidos (atrasados) de Garantias, Revisões e Seguradoras (ids 51-53, novos).
  const novoKpi = (id, indicador) => ({ id, indicador, orientacao: '<', metrica: 'un', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np })
  const recusadas = [novoKpi(51, 'Garantias atrasadas'), novoKpi(52, 'Revisões atrasadas'), novoKpi(53, 'Seguradoras atrasadas')]
  const garantia = []
  // Setor de Agendamento unificado no gerente (22/12/2026): ids novos (30+), sem conflito.
  const doSetor = (titulo, idBase) => (copiaQuadro(BLOCO_SERVICOS_TEMPLATE, titulo)?.kpis || []).map(k => ({ ...k, id: idBase + k.id }))
  const agendamento = doSetor('SETOR DE AGENDAMENTO DE SERVIÇOS', 30)
  // Depois dos indicadores de oficina, antes de O.S./Absorção/NPS.
  const pos = q.kpis.findIndex(k => k.indicador === 'O.S. aberta sem veículo na oficina')
  q.kpis.splice(pos < 0 ? q.kpis.length : pos, 0, ...recusadas, ...garantia, ...agendamento)
  // Margem Bruta Peças Balcão (id 40) retirada em 30/12/2026, pedido do usuário: não é do Bloco 3 - Serviços (é do Balcão).
  // Eficiência da Oficina (30/12/2026, pedido do usuário): como no Gerente Geral da DAF, logo depois da Produtividade —
  // horas dos mecânicos das Motos marcadas (tela Indicadores de Produtividade), meta = Regras de Cores (id 41, novo).
  const posProd = q.kpis.findIndex(k => k.indicador === 'Produtividade da Oficina')
  q.kpis.splice(posProd < 0 ? q.kpis.length : posProd + 1, 0,
    { id: 41, indicador: 'Eficiência da Oficina', orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np })
  // Programa 4 Asas (30/12/2026, pedido do usuário): programa da Honda, em %, sem fonte por enquanto (id 42, novo).
  q.kpis.push({ id: 42, indicador: 'Programa 4 Asas', orientacao: '>', metrica: '%', metaAnual: null, pesoObj: null, q1: np, q2: np, q3: np, q4: np, fy: np })
  // Turnover geral / técnicos (ids 54-55, de 23/12/2026) retirados em 30/12/2026, pedido do usuário: o Bloco 3 da DAF
  // não tem (lá o Turnover fica no Bloco 2).
  return ordenarGerenteHonda(q)
}
const RETIRADOS_GERENTE_HONDA = ['Margem Bruta Peças Balcão', 'Turnover geral', 'Turnover técnicos'] // 30/12/2026
function ordenarGerenteHonda(q) {
  // Mesma ordem do GERENTE GERAL PÓS-VENDAS da DAF (30/12/2026, pedido do usuário). Só da Honda: as atrasadas do Contas
  // a Receber no lugar das Garantias DAF. A Margem Bruta Peças Balcão e o Turnover saem também do que já estava
  // guardado no banco. Os ids não mudam (pesos e metas gravados continuam).
  const ORDEM = ['Faturamento Total Oficina (Peças + Serviços)', 'Margem Bruta Serviços', 'Margem Bruta Peças Oficina',
    'Eficácia da Oficina', 'Produtividade da Oficina', 'Eficiência da Oficina',
    'Taxa de Agendamento (Por Campanhas)', 'Taxa de Agendamento Ativo (Por Data Agendamento)', 'Taxa de No-show (Por Data Agendamento)',
    'O.S. aberta sem veículo na oficina', 'O.S. >= 30 dias (% do Valor)',
    'Garantias atrasadas', 'Revisões atrasadas', 'Seguradoras atrasadas',
    'Absorção de PV', 'NPS Fábrica', 'Pesquisa de Satisfação da Concessionária', 'Programa 4 Asas']
  const posOrdem = (k) => { const i = ORDEM.indexOf(k.indicador); return i < 0 ? ORDEM.length : i }
  return { ...q, kpis: q.kpis.filter(k => !RETIRADOS_GERENTE_HONDA.includes(k.indicador)).map((k, i) => ({ k, i })).sort((a, b) => posOrdem(a.k) - posOrdem(b.k) || a.i - b.i).map(x => x.k) }
}
// SUPERVISOR PÓS-VENDAS (23/12/2026, pedido do usuário): os mesmos indicadores (e números) do GERENTE PÓS-VENDAS;
// pesos e metas digitadas são do quadro dele (título próprio).
const QUADRO_SUPERVISOR_HONDA = 'SUPERVISOR PÓS-VENDAS'
const HONDA_TEMPLATE = () => [
  gerenteHonda(),
  { ...gerenteHonda(), tituloGerente: QUADRO_SUPERVISOR_HONDA },
  // SETOR DE MECÂNICA saiu (22/12/2026): a Eficácia da Oficina já está no GERENTE PÓS-VENDAS (mesmo valor).
  // SETOR GARANTIA e SETOR DE AGENDAMENTO saíram (22/12/2026): os indicadores estão no GERENTE PÓS-VENDAS.
  // CONSULTOR DE PLANO DE MANUTENÇÃO retirado da Honda (22/12/2026, pedido do usuário).
  copiaQuadro(BLOCO_SERVICOS_TEMPLATE, 'CONSULTOR DE SERVIÇOS'),
  copiaQuadro(BLOCO_SERVICOS_TEMPLATE, 'MECÂNICO'),
].filter(Boolean)


const casasHondaDe = (param) => {
  const lista = String(param || '').split(',').map(x => x.trim().toUpperCase()).filter(c => HONDA_EMPRESAS[c])
  return lista.length ? lista : Object.keys(HONDA_EMPRESAS)
}

// Atualizar da Honda: POST dispara por trás (202) e a tela acompanha pelo GET status.
router.get('/honda/sync/status', wrap(async (_req, res) => res.json(await statusSincronizacaoHonda())))
router.post('/honda/sync/executar', requireConfig, wrap(async (req, res) => {
  if ((await statusSincronizacaoHonda()).executandoAgora) return res.status(409).json({ error: 'sincronizacao_em_andamento', message: 'Já existe uma atualização da Honda em andamento.' })
  executarSincronizacaoHonda(req.body?.usuario_email || null).catch(err => console.error('[Honda Sync]', err.message))
  res.status(202).json({ message: 'Atualização da Honda iniciada.' })
}))

// Responsáveis pelos quadros sem seletor de funcionário (22/12/2026): nome ao lado do cargo, nas Matrizes DAF e Honda.
// Só cargos de gerente / chefe / líder / consultor de plano / agendamento / garantia / coordenador (23/12/2026), funcionários ativos — a tela escolhe quem vai em cada quadro (useResponsavelQuadro).
router.get('/responsaveis', requireConfig, wrap(async (req, res) => {
  // ?todos=1 (29/12/2026, aba Resultados): todos os funcionários ativos, sem filtro de cargo (lido em páginas).
  if (req.query.todos) {
    const todos = []
    for (let de = 0; ; de += 1000) {
      const { data, error } = await getSupabaseAdmin().from('dim_funcionarios')
        .select('nome_funcionario, cargo_nome, empresa_nome, ativo, data_demissao, departamento_ids').order('nome_funcionario').range(de, de + 999)
      if (error) throw error
      todos.push(...(data || []))
      if (!data || data.length < 1000) break
    }
    // Agrupamento de departamentos de cada um (29/12/2026): a aba Serviços lista só quem está no agrupamento SERVIÇOS.
    const { data: deps, error: errDeps } = await getSupabaseAdmin().from('dim_departamentos').select('id, agrupamento_departamento_nome')
    if (errDeps) throw errDeps
    const agrupDe = new Map((deps || []).map(d => [String(d.id), d.agrupamento_departamento_nome || '']))
    return res.json(todos.filter(f => f.ativo !== false && !f.data_demissao && f.nome_funcionario)
      .map(f => ({ nome: f.nome_funcionario, cargo: f.cargo_nome, empresa: f.empresa_nome,
        agrupamentos: [...new Set((Array.isArray(f.departamento_ids) ? f.departamento_ids : []).map(id => agrupDe.get(String(id))).filter(Boolean))] })))
  }
  const { data, error } = await getSupabaseAdmin().from('dim_funcionarios')
    .select('nome_funcionario, cargo_nome, empresa_nome, ativo, data_demissao')
    .or('cargo_nome.ilike.%supervisor%,cargo_nome.ilike.%gerente%,cargo_nome.ilike.%chefe%,cargo_nome.ilike.%lider%,cargo_nome.ilike.%líder%,cargo_nome.ilike.%plano%,cargo_nome.ilike.%agendamento%,cargo_nome.ilike.%garant%,cargo_nome.ilike.%coordenador%,cargo_nome.ilike.%consult%,cargo_nome.ilike.%mec%')
  // consult/mec (27/12/2026): aba Resultados lista o Individual só pelo cargo ATUAL do cadastro (consultor/mecânico).
  if (error) throw error
  res.json((data || []).filter(f => f.ativo !== false && !f.data_demissao)
    .map(f => ({ nome: f.nome_funcionario, cargo: f.cargo_nome, empresa: f.empresa_nome })))
}))

router.get('/honda/pessoas', requireConfig, wrap(async (req, res) => {
  const year = parseInt(req.query.year) || new Date().getFullYear()
  const casas = casasHondaDe(req.query.empresas)
  res.json(await getPessoasEmpresas(year, { empresasNorm: casas.map(c => HONDA_EMPRESAS[c].norm) }))
}))

router.get('/honda/bloco3-servicos', requireConfig, wrap(async (req, res) => {
  res.json(await quadrosHondaBloco3Servicos({
    year: parseInt(req.query.year) || new Date().getFullYear(),
    casas: casasHondaDe(req.query.empresas),
    consultor: req.query.consultor || null,
    mecanico: req.query.mecanico || null,
    incluirHoje: !!req.query.incluirHoje,
    // grupo (22/12/2026, seletor "Indicadores de" da tela): 'gerente' | 'consultor' | 'mecanico' — só esse quadro.
    grupo: ['gerente', 'supervisor', 'consultor', 'mecanico'].includes(req.query.grupo) ? req.query.grupo : null,
  }))
}))

// Quadros PRONTOS (22/12/2026, pedido do usuário): o cálculo (Sintonia, Produtividade, metas e o agendamento das Motos,
// que lê a MicroWork) fica guardado por filtro até o próximo Atualizar da Honda (ou reinício do servidor) — a tela abre
// na hora. Pesos e metas digitadas são aplicados a cada pedido (o que se salva aparece logo). Guardado à parte do
// cacheSwr: o Atualizar da DAF não apaga a Honda.
const _cacheHonda = new Map() // chave do filtro → Promise({ quadros, metasRegras })
// Também gravado no banco (kpi_cache_planilhas, chaves 'honda-base|…'): reiniciar o servidor não obriga a recalcular
// (nem a ler a MicroWork de novo). O Atualizar da Honda apaga tudo e refaz a visão inicial.
const PREFIXO_HONDA_DB = 'honda-base|'
async function limparCacheHonda() {
  _cacheHonda.clear()
  try { await getSupabaseAdmin()?.from('kpi_cache_planilhas').delete().like('chave', `${PREFIXO_HONDA_DB}%`) } catch (err) { console.error('[Honda] limpar guardados:', err.message) }
}
async function baseHondaGuardadaOuCalculada(p, chave) {
  const admin = getSupabaseAdmin()
  // "Total selecionado" (27/12/2026): calculado na hora e guardado só em memória (_cacheHonda), não no banco.
  if (mesesSelAtual()) return calcularHondaBase(p)
  try {
    const { data } = await admin.from('kpi_cache_planilhas').select('dados').eq('chave', PREFIXO_HONDA_DB + chave).maybeSingle()
    // Guardado de antes da Eficiência da Oficina e do Programa 4 Asas (30/12/2026) no Gerente ou no Supervisor:
    // recalcula uma vez.
    const semEficiencia = (data?.dados?.quadros || []).some(q => [QUADRO_GERENTE_HONDA, QUADRO_SUPERVISOR_HONDA].includes(q.tituloGerente) && ![41, 42].every(id => q.kpis.some(k => k.id === id)))
    if (data?.dados?.quadros && !semEficiencia) return data.dados
  } catch { /* sem guardado: calcula */ }
  const base = await calcularHondaBase(p)
  try { await admin.from('kpi_cache_planilhas').upsert({ chave: PREFIXO_HONDA_DB + chave, dados: base, atualizado_em: new Date().toISOString() }) } catch { /* só cache */ }
  return base
}
// Agendamento das Motos (único dado da Matriz Honda que vem direto da API da MicroWork): lido SÓ no Atualizar da Honda
// (ou na 1ª vez, se ainda não houver) e guardado no banco por empresa(s) — trocar de filtro, aba, consultor ou
// mecânico não chama a MicroWork (22/12/2026, pedido do usuário: cada leitura conta no consumo da API).
async function agendaHondaGuardada(year, casas, incluirHoje) {
  const admin = getSupabaseAdmin()
  const chave = `${PREFIXO_HONDA_DB}agenda|${year}|${casas.join(',')}|${incluirHoje ? 1 : 0}`
  try {
    const { data } = await admin.from('kpi_cache_planilhas').select('dados').eq('chave', chave).maybeSingle()
    // Guardado antigo, sem as contagens mensais: com "Total selecionado" ligado, lê a MicroWork UMA vez e guarda de
    // novo já com elas (27/12/2026); sem o total selecionado, segue usando o guardado.
    if (data?.dados && (data.dados.contagens || !mesesSelAtual()?.length)) return taxaSelDasContagens(data.dados, mesesSelAtual())
  } catch { /* sem guardado: lê */ }
  const r = await semMesesSel(() => getIndicadoresAgendamentoMotos(year, { incluirHoje, empresas: casas.map(c => HONDA_EMPRESAS[c].nome) }))
  try { await admin.from('kpi_cache_planilhas').upsert({ chave, dados: r, atualizado_em: new Date().toISOString() }) } catch { /* só cache */ }
  return taxaSelDasContagens(r, mesesSelAtual())
}
async function quadrosHondaBloco3Servicos(p) {
  const chave = JSON.stringify([p.year, p.casas, p.consultor || null, p.mecanico || null, !!p.incluirHoje, p.grupo || null]) + chaveSel()
  let promessa = _cacheHonda.get(chave)
  if (!promessa) {
    promessa = baseHondaGuardadaOuCalculada(p, chave)
    _cacheHonda.set(chave, promessa)
    promessa.catch(() => { if (_cacheHonda.get(chave) === promessa) _cacheHonda.delete(chave) }) // falha não fica guardada
  }
  const { quadros, metasRegras } = await promessa
  let saida = aplicarPesos(await comCampanhasHonda(JSON.parse(JSON.stringify(quadros)), p), await getPesos(BLOCO_HONDA, p.year), p.year)
  // Ordem da DAF aplicada na entrega (30/12/2026): o guardado no banco pode estar na ordem antiga.
  saida = saida.map(q => ([QUADRO_GERENTE_HONDA, QUADRO_SUPERVISOR_HONDA].includes(q.tituloGerente) ? ordenarGerenteHonda(q) : q))
  const manuais = (await getMetasManuais(BLOCO_HONDA, p.year).catch(() => null)) || {}
  return aplicarMetasManuais(saida, { ...manuais, ...metasRegras }, p.year)
}
// Taxa de Agendamento (Por Campanhas) nos quadros GERENTE e SUPERVISOR PÓS-VENDAS (30/12/2026): aba Por Campanhas do BI
// Agendamento de Serviços, só as campanhas das lojas Honda marcadas (getTaxaCampanhasMotos; 0% enquanto não houver
// campanha das Motos); meta = a da engrenagem do BI. Entra depois da base guardada (lê só o SharePoint, não a MicroWork).
async function comCampanhasHonda(quadros, p) {
  const alvos = [QUADRO_GERENTE_HONDA, QUADRO_SUPERVISOR_HONDA]
  if (!quadros.some(q => alvos.includes(q.tituloGerente))) return quadros
  const t = await getTaxaCampanhasMotos(p.year, { incluirHoje: !!p.incluirHoje, empresas: p.casas.map(c => HONDA_EMPRESAS[c].nome) })
    .catch(err => { console.error('[honda] campanhas:', err.message); return null })
  if (!t) return quadros
  const IND = 'Taxa de Agendamento (Por Campanhas)'
  return quadros.map(q => {
    if (!alvos.includes(q.tituloGerente)) return q
    const out = comRealizadoDe(q, { [IND]: t.realizado })
    return { ...out, kpis: out.kpis.map(k => (k.indicador === IND ? injectMeta(k, t.meta) : k)) }
  })
}
// Deixa pronto o que a tela abre primeiro: Todas as empresas, sem pessoa escolhida, até ontem.
async function aquecerHonda() {
  const year = new Date().getFullYear()
  const t0 = Date.now()
  // Agendamento de todas as combinações de empresa (uma leitura da MicroWork só — guardada 5 min em memória).
  for (const casas of [casasHondaDe(''), ['CAMPO GRANDE'], ['BARRETOS']]) {
    for (const incluirHoje of [false, true]) await agendaHondaGuardada(year, casas, incluirHoje).catch(() => null)
  }
  await quadrosHondaBloco3Servicos({ year, casas: casasHondaDe(''), incluirHoje: false, grupo: 'gerente' })
  console.log(`[Honda] quadros prontos em ${Math.round((Date.now() - t0) / 1000)} s`)
}
aoTerminarSincronizacaoHonda(async () => { await limparCacheHonda(); aquecerHonda().catch(err => console.error('[Honda] pré-cálculo:', err.message)) })
// Ao ligar: só lê o guardado no banco (ou calcula se ainda não houver) — não chama a MicroWork se já estiver pronto.
setTimeout(() => { aquecerHonda().catch(err => console.error('[Honda] pré-cálculo ao iniciar:', err.message)) }, 90_000).unref()

const QUADRO_DO_GRUPO_HONDA = { gerente: QUADRO_GERENTE_HONDA, supervisor: QUADRO_SUPERVISOR_HONDA, consultor: 'CONSULTOR DE SERVIÇOS', mecanico: 'MECÂNICO' }
async function calcularHondaBase({ year, casas, consultor = null, mecanico = null, incluirHoje = false, grupo = null }) {
  // Só o que o agrupamento pedido usa (sem grupo = todos).
  // 'gerente' também vale para o SUPERVISOR PÓS-VENDAS (mesmas fontes).
  const quer = (g) => !grupo || grupo === g || (g === 'gerente' && grupo === 'supervisor')
  const nada = Promise.resolve(null)
  const normDe = (cs) => cs.map(c => HONDA_EMPRESAS[c].norm)
  const nomeDe = (cs) => cs.map(c => HONDA_EMPRESAS[c].nome)
  const semErro = (p, rotulo) => p.catch(err => { console.error(`[honda] ${rotulo}:`, err.message); return null })
  // Valores de um conjunto de casas (gerentes e setores): Possibilidades (linha OFICINA), horas dos mecânicos e metas.
  const daCasas = async (cs) => {
    const [poss, ef, metaOfi, metaMargem, metaBalcao, metaMargemBalcao] = await Promise.all([
      semErro(getPossibilidadesEmpresas(year, { empresasNorm: normDe(cs), incluirHoje }), 'possibilidades'),
      semErro(getEficaciaProdutividadeMotos(year, { empresas: nomeDe(cs), incluirHoje }), 'produtividade'),
      semErro(getMetaOficinaPeriodos(year, { empresaNome: nomeDe(cs) }), 'meta oficina'),
      semErro(getMetaMargemOficinaPeriodos(year, { empresaNome: nomeDe(cs) }), 'meta margem'),
      semErro(getMetaPecasBalcaoPeriodos(year, { empresaNome: nomeDe(cs) }), 'meta balcão'),
      semErro(getMetaMargemBalcaoPeriodos(year, { empresaNome: nomeDe(cs) }), 'meta margem balcão'),
    ])
    // Faturamento do Gerente: só a linha OFICINA da Sintonia do Dia (aba Serviços, departamento Oficina), sem o Balcão
    // (22/12/2026, pedido do usuário — antes era a linha Total); meta = a aprovada da oficina.
    void metaBalcao
    const fatTotal = poss ? poss.oficina.fatTotal : null
    const metaFat = metaOfi
    return { poss, ef, metaFat, metaMargem, metaMargemBalcao, fatTotal }
  }
  const casasGerentes = { [QUADRO_GERENTE_HONDA]: casas, [QUADRO_SUPERVISOR_HONDA]: casas }
  const chaves = [...new Set(Object.values(casasGerentes).map(cs => cs.join(',')))]
  const porChave = quer('gerente') ? Object.fromEntries(await Promise.all(chaves.map(async k => [k, await daCasas(k.split(','))]))) : {}

  // Contas a Receber HONDA (tela /honda/contas-a-receber, última consulta à MicroWork guardada): quantidade de títulos
  // VENCIDOS (vencimento antes de hoje, como o card "Vencido" da tela) por Portador — Garantias, Revisões, Seguradoras —
  // das empresas marcadas. Só existe a foto de hoje: o valor entra só no mês/semana/trimestre/ano atuais.
  const contasReceber = !quer('gerente') ? null : await semErro((async () => {
    const r = await lerContasReceberHonda()
    const lista = Array.isArray(r?.dados) ? r.dados : Object.values(r?.dados || {}).find(Array.isArray) || []
    const semAc = (x) => String(x ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().trim()
    const alvos = new Set(normDe(casas).map(semAc))
    const hoje = new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10)
    const cont = { garantias: 0, revisoes: 0, seguradoras: 0 }
    for (const row of lista) {
      const campo = (nome) => row[Object.keys(row).find(k => k.toLowerCase() === nome)]
      if (!alvos.has(semAc(campo('nomefantasia')))) continue
      const venc = String(campo('vencimento') ?? '').slice(0, 10)
      if (!venc || venc >= hoje) continue
      const portador = semAc(campo('portador'))
      const cat = portador.includes('REVIS') ? 'revisoes' : portador.includes('SEGUR') ? 'seguradoras' : portador.includes('GARANT') ? 'garantias' : null
      if (cat) cont[cat]++
    }
    const [a, m, d] = hoje.split('-').map(Number)
    const atuais = year === a ? [`m${String(m).padStart(2, '0')}`, `s${String(semanaDoDiaHonda(a, m, d)).padStart(2, '0')}`, `q${Math.ceil(m / 3)}`, 'fy',
      ...(mesesSelAtual()?.includes(m) ? ['sel'] : [])] : []
    const mapa = (v) => Object.fromEntries(atuais.map(p => [p, v]))
    return { garantias: mapa(cont.garantias), revisoes: mapa(cont.revisoes), seguradoras: mapa(cont.seguradoras) }
  })(), 'contas a receber honda')
  // Agendamento das Motos (MicroWork) das empresas marcadas — vai para o GERENTE PÓS-VENDAS.
  const agendaMotos = quer('gerente') ? await semErro(agendaHondaGuardada(year, casas, incluirHoje), 'agendamento') : null
  // Absorção de PV (23/12/2026): % ABSORÇÃO DO PÓS-VENDAS do DRE Gerencial das lojas Honda marcadas; meta = Orçamento.
  const absorcaoMotos = quer('gerente') ? await semErro(getAbsorcaoPosVenda(year, { grupo: 'MOTOS', cidades: casas }), 'absorção DRE') : null
  const [possPessoa, prodCons, efMec, metaCons, metaMargemCons, metaTicket, metaMecFat, mEficacia, mProd, mEficiencia] = await Promise.all([
    (quer('consultor') || quer('mecanico')) ? semErro(getPossibilidadesEmpresas(year, { empresasNorm: normDe(casas), consultor, mecanico, incluirHoje }), 'possibilidades (pessoa)') : nada,
    (quer('gerente') || quer('consultor')) ? semErro(getProdutividadeConsultores(year, { incluirHoje, grupo: 'motos' }), 'produtividade consultores') : nada,
    quer('mecanico') ? semErro(getEficaciaProdutividadeMotos(year, { empresas: nomeDe(casas), mecanico, incluirHoje }), 'produtividade mecânico') : nada,
    quer('consultor') ? semErro(getMetaOficinaPeriodos(year, consultor ? { consultorNome: consultor } : { empresaNome: nomeDe(casas) }), 'meta consultor') : nada,
    quer('consultor') ? semErro(getMetaMargemOficinaPeriodos(year, consultor ? { consultorNome: consultor } : { empresaNome: nomeDe(casas) }), 'meta margem consultor') : nada,
    quer('consultor') ? semErro(getMetaTicketMedioPeriodos(year, consultor ? { consultorNome: consultor } : { empresaNome: nomeDe(casas) }), 'meta ticket') : nada,
    !quer('mecanico') ? nada : mecanico
      ? semErro(getMetaMecanicoPeriodos(year, mecanico), 'meta mecânico')
      : semErro(Promise.all(nomeDe(casas).map(n => getMetaMecanicoPeriodos(year, null, null, n))).then(somarMapas), 'meta mecânicos'),
    semErro(metaProdutividadeRegrasCor(year, 'eficacia'), 'regras de cor (eficácia)'),
    semErro(metaProdutividadeRegrasCor(year, 'produtividade'), 'regras de cor (produtividade)'),
    semErro(metaProdutividadeRegrasCor(year, 'eficiencia'), 'regras de cor (eficiência)'),
  ])
  // Auditoria O.S. Aberta (Dashboard), só as Motos: O.S. sem veículo e O.S. >= 30 dias (% do valor) — 22/12/2026.
  const audMotos = (quer('gerente') || quer('consultor')) ? await semErro(getIndicadoresAuditoriaOsMotos(year, { incluirHoje }), 'auditoria O.S.') : null
  const audGerente = audMotos?.casasSel?.(casas)
  // Sem consultor (22/12/2026): o total do setor (todos os consultores) das empresas marcadas.
  const audCons = consultor ? audMotos?.porConsultor?.[normConsultorAud(consultor)] : audGerente
  const comAuditoria = (q, aud) => {
    const mapa = { 'O.S. aberta sem veículo na oficina': aud?.semVeiculo, 'O.S. >= 30 dias (% do Valor)': aud?.mais30 }
    const out = comRealizadoDe(q, Object.fromEntries(Object.entries(mapa).map(([k, v]) => [k, v?.realizado || {}])))
    return { ...out, kpis: out.kpis.map(k => {
      const d = mapa[k.indicador]
      if (!d) return k
      return { ...(d.meta ? injectMeta(k, d.meta) : k), dataAud: d.dataAud || {} } // data da auditoria usada (29/12/2026)
    }) }
  }
  const consNorm = consultor ? semAcentoProd(consultor) : null
  const prodConsultor = consNorm ? prodCons?.porConsultor?.[consNorm]?.realizado : prodCons?.casasSel?.(nomeDe(casas))

  const metasRegras = {} // 'TITULO|id' → { m01: %, … } (metas que vêm das Regras de Cores)
  const quadros = HONDA_TEMPLATE().filter(q => !grupo || q.tituloGerente === QUADRO_DO_GRUPO_HONDA[grupo]).map(q => {
    const metaDe = (ind) => q.kpis.find(k => k.indicador === ind)
    const regra = (ind, m) => { const k = metaDe(ind); if (k && m) metasRegras[`${q.tituloGerente}|${k.id}`] = m }
    const cs = casasGerentes[q.tituloGerente]
    if (cs) {
      const v = porChave[cs.join(',')]
      let out = comRealizadoDe(q, {
        'Faturamento Total Oficina (Peças + Serviços)': v?.fatTotal,
        'Margem Bruta Serviços': v?.poss?.oficina.margemServicos,
        'Margem Bruta Peças Oficina': v?.poss?.oficina.margemPecas,
        'Margem Bruta Peças Balcão': v?.poss?.oficina.balcaoMargemPecas,
        'Eficácia da Oficina': v?.ef?.eficacia,
        // Produtividade (22/12/2026): a dos Consultores (Hr. Faturadas ÷ Hr. Disp. Reais), tela Indicadores de
        // Produtividade › Resumo no modo Consultores — mesma conta do Bloco 2 da DAF, com as Motos marcadas.
        'Produtividade da Oficina': prodCons?.casasSel?.(nomeDe(cs)),
        'Eficiência da Oficina': v?.ef?.eficiencia,
      })
      out = comRealizadoDe(out, {
        'Garantias atrasadas': contasReceber?.garantias,
        'Revisões atrasadas': contasReceber?.revisoes,
        'Seguradoras atrasadas': contasReceber?.seguradoras,
        'Taxa de Agendamento Ativo (Por Data Agendamento)': agendaMotos?.taxaAtivo?.realizado,
        'Taxa de No-show (Por Data Agendamento)': agendaMotos?.taxaNoShow?.realizado,
        'Absorção de PV': absorcaoMotos?.realizado,
      })
      out = { ...out, kpis: out.kpis.map(k => k.indicador === 'Absorção de PV' ? injectMeta(k, absorcaoMotos?.meta)
        : k.indicador === 'Taxa de Agendamento Ativo (Por Data Agendamento)' ? injectMeta(k, agendaMotos?.taxaAtivo?.meta)
        : k.indicador === 'Taxa de No-show (Por Data Agendamento)' ? injectMeta(k, agendaMotos?.taxaNoShow?.meta)
        // Atrasados do Contas a Receber Honda: meta zero (22/12/2026) — qualquer título vencido já é desvio.
        : ['Garantias atrasadas', 'Revisões atrasadas', 'Seguradoras atrasadas'].includes(k.indicador) ? injectMeta(k, META_ZERO_HONDA)
        : k.indicador === 'Margem Bruta Peças Balcão' ? injectMeta(k, v?.metaMargemBalcao)
        : k.indicador === 'Faturamento Total Oficina (Peças + Serviços)' ? injectMeta(k, v?.metaFat)
        : k.indicador === 'Margem Bruta Serviços' ? injectMeta(k, v?.metaMargem?.servicos)
        : k.indicador === 'Margem Bruta Peças Oficina' ? injectMeta(k, v?.metaMargem?.pecas) : k) }
      regra('Eficácia da Oficina', mEficacia); regra('Produtividade da Oficina', mProd); regra('Eficiência da Oficina', mEficiencia)
      return comAuditoria(out, audGerente)
    }
    if (q.tituloGerente === 'SETOR DE MECÂNICA') {
      regra('Eficácia da Oficina', mEficacia)
      return comRealizadoDe(q, { 'Eficácia da Oficina': porChave[casas.join(',')]?.ef?.eficacia })
    }
    if (q.tituloGerente === 'CONSULTOR DE SERVIÇOS') {
      const c = possPessoa?.consultor
      const out = comRealizadoDe(q, {
        'Faturamento Total Oficina (Peças + Serviços)': c?.fatTotal, 'Margem Bruta Serviços': c?.margemServicos,
        'Margem Bruta Peças Oficina': c?.margemPecas, 'Ticket Médio da Oficina': c?.ticket, 'Produtividade da Oficina': prodConsultor,
      })
      regra('Produtividade da Oficina', mProd)
      return comAuditoria({ ...out, kpis: out.kpis.map(k => k.indicador === 'Faturamento Total Oficina (Peças + Serviços)' ? injectMeta(k, metaCons)
        : k.indicador === 'Margem Bruta Serviços' ? injectMeta(k, metaMargemCons?.servicos)
        : k.indicador === 'Margem Bruta Peças Oficina' ? injectMeta(k, metaMargemCons?.pecas)
        : k.indicador === 'Ticket Médio da Oficina' ? injectMeta(k, metaTicket) : k) }, audCons)
    }
    if (q.tituloGerente === 'MECÂNICO') {
      const out = comRealizadoDe(q, { 'Faturamento Total Oficina (Serviços)': possPessoa?.mecanico.fatServicos, 'Eficácia %': efMec?.eficacia, 'Eficiência %': efMec?.eficiencia })
      regra('Eficácia %', mEficacia); regra('Eficiência %', mEficiencia)
      return { ...out, kpis: out.kpis.map(k => (k.indicador === 'Faturamento Total Oficina (Serviços)' ? injectMeta(k, metaMecFat) : k)) }
    }
    return q // Garantia, Agendamento, Plano de Manutenção: ainda sem fonte das Motos (em branco)
  })
  return { quadros, metasRegras }
}

export default router
