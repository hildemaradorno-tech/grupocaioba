import React, { useEffect } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { KpiYearProvider } from './context/KpiYearContext'
import { KpiSourceStatusProvider } from './context/KpiSourceStatusContext'
import { normalizePath } from './config/menuTree'
import Login from './pages/Login'
import RedefinirSenha from './pages/RedefinirSenha'
import SidebarLayout from './layouts/SidebarLayout'
import Home from './pages/Home'
import Usuarios from './pages/Usuarios'
import Grupos from './pages/Grupos'
import PermissoesMatriz from './pages/PermissoesMatriz'
import Empresas from './pages/Empresas'
import Departamentos from './pages/Departamentos'
import Setores from './pages/Setores'
import Box from './pages/Box'
import Cargos from './pages/Cargos'
import TiposOS from './pages/TiposOS'
import TiposProdutos from './pages/TiposProdutos'
import ClassificacaoCompra from './pages/ClassificacaoCompra'
import MovimentoVenda from './pages/MovimentoVenda'
import NaturezaOperacoes from './pages/NaturezaOperacoes'
import AgrupamentoEmpresas from './pages/AgrupamentoEmpresas'
import AgrupamentoDepartamentos from './pages/AgrupamentoDepartamentos'
import AgrupamentoCargos from './pages/AgrupamentoCargos'
import Areas from './pages/Areas'
import Segmentos from './pages/Segmentos'
import TiposProcesso from './pages/TiposProcesso'
import Rubricas from './pages/Rubricas'
import BasesCalculo from './pages/BasesCalculo'
import PoliticaComissao from './pages/PoliticaComissao'
import RegrasFaixas from './pages/RegrasFaixas'
import RegrasPJ from './pages/RegrasPJ'
import DocumentosPJ from './pages/DocumentosPJ'
import CargosRemuneracoes from './pages/CargosRemuneracoes'
import FontesDados from './pages/FontesDados'
import Ferias from './pages/Ferias'
import SobreavisoPlantao from './pages/SobreavisoPlantao'
import CalculoComissoes from './pages/CalculoComissoes'
import HistoricoComissoes from './pages/HistoricoComissoes'
import Funcionarios from './pages/Funcionarios'
import Feriados from './pages/Feriados'
import Calendario from './pages/Calendario'
import MetasPecas from './pages/MetasPecas'
import MetasVendaAbas from './pages/MetasVendaAbas'
import MetasPosVendaServicos from './pages/MetasPosVendaServicos'
import MetasServicosMecanico from './pages/MetasServicosMecanico'
import MetasServicosConsultor from './pages/MetasServicosConsultor'
import MetasDistribuicaoConsultores from './pages/MetasDistribuicaoConsultores'
import MetasGestaoAprovacao from './pages/MetasGestaoAprovacao'
import MetasPosVendaTotal from './pages/MetasPosVendaTotal'
import GarantiasDafForm from './pages/garantias-daf/GarantiasDafForm'
import BiAuditoriaOsAberto from './pages/bi/BiAuditoriaOsAberto'
import GarantiasDafManual from './pages/garantias-daf/GarantiasDafManual'
import AuditoriaOsAbertoManual from './pages/garantias-daf/AuditoriaOsAbertoManual'
import CalculoComissoesManual from './pages/CalculoComissoesManual'
import HistoricoComissoesManual from './pages/HistoricoComissoesManual'
import HondaGarantiasReceber from './pages/honda/HondaGarantiasReceber'
import BpmProcessos from './pages/bpm/BpmProcessos'
import BpmModelador from './pages/bpm/BpmModelador'
import BpmRegras from './pages/bpm/BpmRegras'
import BpmNovaInstancia from './pages/bpm/BpmNovaInstancia'
import BpmInstancia from './pages/bpm/BpmInstancia'
import NfeCancelamentoDevolucao from './pages/bpm/NfeCancelamentoDevolucao'
import NfeSolicitacaoDetalhe from './pages/bpm/NfeSolicitacaoDetalhe'
import TruckPagTitulos from './pages/truckpag/TruckPagTitulos'
import TruckPagConciliacao from './pages/truckpag/TruckPagConciliacao'
import TruckPagRepasses from './pages/truckpag/TruckPagRepasses'
import ExtratoPagamentoDaf from './pages/garantia/ExtratoPagamentoDaf'
import ModelosNotaDebito from './pages/garantia/ModelosNotaDebito'
import ProjetosDashboard from './pages/projetos/ProjetosDashboard'
import ProjetoDetalhe from './pages/projetos/ProjetoDetalhe'
import ProjetoEditor from './pages/projetos/ProjetoEditor'
import ProjFases from './pages/projetos/cadastros/ProjFases'
import CustosProjetos from './pages/projetos/CustosProjetos'
import ProjResponsaveis from './pages/projetos/cadastros/ProjResponsaveis'
import ProjSistemas from './pages/projetos/cadastros/ProjSistemas'
import ProjStatus from './pages/projetos/cadastros/ProjStatus'
import ProjTemplates from './pages/projetos/cadastros/ProjTemplates'
import CalendarioProjetos from './pages/projetos/CalendarioProjetos'
import AprovarComentario from './pages/projetos/AprovarComentario'
import ManifestacoesPainel from './pages/projetos/ManifestacoesPainel'
import AtaReuniao from './pages/projetos/AtaReuniao'
import AuditoriaDashboard from './pages/auditoria-externa/AuditoriaDashboard'
import AchadosPainel from './pages/auditoria-externa/AchadosPainel'
import PlanoAcaoPainel from './pages/auditoria-externa/PlanoAcaoPainel'
import CiclosAuditoria from './pages/auditoria-externa/CiclosAuditoria'
import TiposAcaoAuditoria from './pages/auditoria-externa/TiposAcaoAuditoria'
import TiposDivergenciaAuditoria from './pages/auditoria-externa/TiposDivergenciaAuditoria'
import { ProjetosFiltrosProvider } from './context/ProjetosFiltrosContext'
import Fornecedores from './pages/Fornecedores'
import KpiMatriz, { KPI_MATRIZ_PERMS } from './pages/kpi/KpiMatriz'
import KpiMatrizManual from './pages/kpi/KpiMatrizManual'
import KpiMatrizHonda from './pages/kpi/KpiMatrizHonda'
import CalcVendaServico from './pages/calculadoras/CalcVendaServico'
import Documentacoes from './pages/Documentacoes'
import MonitorRailway from './pages/governanca/MonitorRailway'
import MonitorSupabase from './pages/governanca/MonitorSupabase'
import MonitorSharepoint from './pages/governanca/MonitorSharepoint'
import ArquivosSharepoint from './pages/governanca/ArquivosSharepoint'
import MonitorCloudflare from './pages/governanca/MonitorCloudflare'
import SaudeSistema from './pages/governanca/SaudeSistema'
import GradeTreinamentos from './pages/treinamentos/GradeTreinamentos'
import Apresentacoes from './pages/treinamentos/apresentacoes/Apresentacoes'
import ApresentacaoPlayer from './pages/treinamentos/apresentacoes/ApresentacaoPlayer'
import ControleFrota from './pages/frota/ControleFrota'
import ControleArmazenamento from './pages/armazenamento/ControleArmazenamento'
import ArmazenamentoManual from './pages/armazenamento/ArmazenamentoManual'
import EntradaDocumentos from './pages/entrada-documentos/EntradaDocumentos'
import EntradaDocumentosManual from './pages/entrada-documentos/EntradaDocumentosManual'
import ManualDealernet from './pages/suporte/ManualDealernet'
import ManualDattos from './pages/suporte/ManualDattos'
import ManualSharepointAzure from './pages/suporte/ManualSharepointAzure'
import ManualRailwayDeploy from './pages/suporte/ManualRailwayDeploy'
import CompactadorPdf from './pages/suporte/CompactadorPdf'
import GrupoAcessos from './pages/governanca/GrupoAcessos'
import PerfisAcesso from './pages/governanca/PerfisAcesso'
import Ecossistema from './pages/Ecossistema'
import Dre from './pages/controladoria/Dre'
import DreGerencial from './pages/gestao/dre/DreGerencial'
import PlanoContas from './pages/controladoria/PlanoContas'
import CentroResultado from './pages/controladoria/CentroResultado'
import ControladoriaPowerBi from './pages/integracoes/ControladoriaPowerBi'
import Organograma from './pages/Organograma'
import BiGarantiasDaf from './pages/bi/BiGarantiasDaf'
import BiProjetos from './pages/bi/BiProjetos'
import BiAgendamentoServicos from './pages/bi/BiAgendamentoServicos'
import BiAgendamentoServicosManual from './pages/bi/BiAgendamentoServicosManual'
import BiPlanosManutencao from './pages/bi/BiPlanosManutencao'
import BiIndicadoresRh from './pages/bi/BiIndicadoresRh'
import BiSintoniaGeral from './pages/bi/BiSintoniaGeral'
import BiNpsDaf from './pages/bi/BiNpsDaf'
import BiRpaExecucoes from './pages/bi/BiRpaExecucoes'
import IndicadoresProdutividade from './pages/pos-vendas/IndicadoresProdutividade'
import BiPlanosManutencaoManual from './pages/bi/BiPlanosManutencaoManual'
import BiPossibilidades from './pages/bi/BiPossibilidades'
import MedidasBi from './pages/bi/MedidasBi'
import { CAMPANHA_ABAS_PERMS } from './pages/bi/BiCampanha'
import CampanhasPosVenda, { CampanhaPosVendaDetalhe } from './pages/bi/CampanhasPosVenda'
import PecasCentralAlertas from './pages/pecas/PecasCentralAlertas'
import PecasEstoque from './pages/pecas/PecasEstoque'
import PecasClassificacao from './pages/pecas/PecasClassificacao'
import PecasDemanda from './pages/pecas/PecasDemanda'
import PecasReposicao from './pages/pecas/PecasReposicao'
import PecasCoberturaRuptura from './pages/pecas/PecasCoberturaRuptura'
import PecasExcessoObsoletos from './pages/pecas/PecasExcessoObsoletos'
import PecasPromocoes from './pages/pecas/PecasPromocoes'
import PecasPedidosPendentes from './pages/pecas/PecasPedidosPendentes'
import PecasTransferencias from './pages/pecas/PecasTransferencias'
import PecasAnomalias from './pages/pecas/PecasAnomalias'
import PecasProduto from './pages/pecas/PecasProduto'
import PecasFornecedores from './pages/pecas/PecasFornecedores'
import PecasAssistenteIA from './pages/pecas/PecasAssistenteIA'
import PecasParametros from './pages/pecas/PecasParametros'
import PecasConfiguracao from './pages/pecas/PecasConfiguracao'

const ROTAS_PECAS = [
  ['central-alertas', PecasCentralAlertas], ['estoque', PecasEstoque], ['classificacao', PecasClassificacao],
  ['demanda', PecasDemanda], ['reposicao', PecasReposicao], ['cobertura-ruptura', PecasCoberturaRuptura],
  ['excesso-obsoletos', PecasExcessoObsoletos], ['promocoes', PecasPromocoes], ['pedidos-pendentes', PecasPedidosPendentes],
  ['transferencias', PecasTransferencias], ['anomalias', PecasAnomalias], ['produto', PecasProduto],
  ['fornecedores', PecasFornecedores], ['assistente-ia', PecasAssistenteIA], ['parametros', PecasParametros],
  ['configuracao', PecasConfiguracao],
]

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <span className="text-xs text-slate-400">Carregando...</span>
    </div>
  )
  if (!user) {
    // Links dos e-mails de Projetos (aprovação de comentário, tarefa do aviso): depois do login, volta para o link
    if (/^\/projetos\/(aprovar-comentario|detalhe)\//.test(window.location.pathname)) {
      try { sessionStorage.setItem('voltarAposLogin', window.location.pathname + window.location.search) } catch { /* sem storage */ }
    }
    return <Navigate to="/login" replace />
  }
  return children
}

// Flag em nível de módulo: persiste entre navegações de rota (ao contrário de useRef).
// Garante que TOKEN_REFRESHED não cause unmount de componentes filhos ao navegar.
let _permissionsEverLoaded = false

function PermissionRoute({ menuPath, children }) {
  const { hasPermission, permissionsLoading } = useAuth()
  if (!permissionsLoading) _permissionsEverLoaded = true
  if (!_permissionsEverLoaded && permissionsLoading) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <span className="text-xs text-slate-400">Carregando...</span>
    </div>
  )
  const permitido = Array.isArray(menuPath)
    ? menuPath.some(p => hasPermission(normalizePath(p)))
    : hasPermission(normalizePath(menuPath))
  if (!permitido) return <Navigate to="/" replace />
  return children
}

export default function App() {
  useEffect(() => {
    let savedEl = null

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        const el = document.activeElement
        if (el && el !== document.body && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) {
          savedEl = el
        }
      } else {
        if (savedEl && document.contains(savedEl)) {
          setTimeout(() => {
            savedEl.focus()
            if (savedEl.tagName === 'INPUT' || savedEl.tagName === 'TEXTAREA') {
              try {
                const len = savedEl.value.length
                savedEl.setSelectionRange(len, len)
              } catch {}
            }
          }, 100)
        }
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => document.removeEventListener('visibilitychange', onVisibilityChange)
  }, [])

  return (
    <AuthProvider>
    <KpiYearProvider>
    <KpiSourceStatusProvider>
    <ProjetosFiltrosProvider>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/redefinir-senha" element={<RedefinirSenha />} />
      <Route element={<ProtectedRoute><SidebarLayout /></ProtectedRoute>}>
        {[
          { path: '/', element: <Home /> },
          { path: '/usuarios', element: <Usuarios />, menuPath: 'usuarios' },
          { path: '/grupos', element: <Grupos />, menuPath: 'grupos' },
          { path: '/permissoes-matriz', element: <PermissoesMatriz />, menuPath: 'permissoes-matriz' },
          { path: '/segmentos', element: <Segmentos />, menuPath: 'segmentos' },
          { path: '/agrup-empresas', element: <AgrupamentoEmpresas />, menuPath: 'agrup-empresas' },
          { path: '/empresas', element: <Empresas />, menuPath: 'empresas' },
          { path: '/areas', element: <Areas />, menuPath: 'areas' },
          { path: '/agrup-departamentos', element: <AgrupamentoDepartamentos />, menuPath: 'agrup-departamentos' },
          { path: '/departamentos', element: <Departamentos />, menuPath: 'departamentos' },
          { path: '/setores', element: <Setores />, menuPath: 'setores' },
          { path: '/box', element: <Box />, menuPath: 'box' },
          { path: '/agrup-cargos', element: <AgrupamentoCargos />, menuPath: 'agrup-cargos' },
          { path: '/cargos', element: <Cargos />, menuPath: 'cargos' },
          { path: '/tipos-os', element: <TiposOS />, menuPath: 'tipos-os' },
          { path: '/tipos-produtos', element: <TiposProdutos />, menuPath: 'tipos-produtos' },
          { path: '/classificacao-compra', element: <ClassificacaoCompra />, menuPath: 'classificacao-compra' },
          { path: '/movimento-venda', element: <MovimentoVenda />, menuPath: 'movimento-venda' },
          { path: '/natureza-operacoes', element: <NaturezaOperacoes />, menuPath: 'natureza-operacoes' },
          // Regras de Comissões virou um agrupamento de menu (sem aba/tela única) — cada item
          // abaixo é uma tela própria, na mesma ordem de cima pra baixo do menu lateral.
          { path: '/tipos-processo', element: <TiposProcesso />, menuPath: 'tipos-processo' },
          { path: '/rubricas', element: <Rubricas />, menuPath: 'rubricas' },
          { path: '/bases-calculo', element: <BasesCalculo />, menuPath: 'bases-calculo' },
          { path: '/politica-comissao', element: <PoliticaComissao />, menuPath: 'politica-comissao' },
          { path: '/regras-faixas', element: <RegrasFaixas />, menuPath: 'regras-faixas' },
          { path: '/regras-pj', element: <RegrasPJ />, menuPath: 'regras-pj' },
          { path: '/descontos-pj', element: <RegrasPJ descontos />, menuPath: 'descontos-pj' },
          { path: '/documentos-pj', element: <DocumentosPJ />, menuPath: 'documentos-pj' },
          { path: '/cargos-remuneracoes', element: <CargosRemuneracoes />, menuPath: 'cargos-remuneracoes' },
          // Link antigo (tela única com abas) — manda pro primeiro item da sequência.
          { path: '/regras-comissoes', element: <Navigate to="/tipos-processo" replace /> },
          // Fontes de Dados virou agrupamento de menu dentro de BI - Dashboard (sem aba/tela
          // única), mesmo padrão de Regras de Comissões.
          { path: '/fontes-dados', element: <FontesDados />, menuPath: ['fontes-calculo', 'fontes-microwork'] },
          { path: '/fontes-calculo', element: <Navigate to="/fontes-dados?aba=dealernet" replace /> },
          { path: '/fontes-microwork', element: <Navigate to="/fontes-dados?aba=microwork" replace /> },
          { path: '/fontes-comissoes', element: <Navigate to="/fontes-dados?aba=dealernet" replace /> },
          // Comissões Pós-Vendas virou agrupamento de menu (sem aba/tela única), mesmo padrão
          // de Regras de Comissões — ordem de cima pra baixo do menu lateral.
          { path: '/ferias', element: <Ferias />, menuPath: 'ferias' },
          { path: '/sobreaviso-plantao', element: <SobreavisoPlantao />, menuPath: 'sobreaviso-plantao' },
          // Configuração de Valores do Sobreaviso virou tela própria (menu em Regras de
          // Comissões) — mesma permissão de Sobreaviso/Plantão (ação 'configurar_valores' já
          // controla edição x só-leitura dentro da própria tela).
          { path: '/calculo-comissoes', element: <CalculoComissoes />, menuPath: 'calculo-comissoes' },
          { path: '/calculo-comissoes-manual', element: <CalculoComissoesManual />, menuPath: ['calculo-comissoes', 'calculo-comissoes-motos', 'calculo-comissoes-grupo'] },
          { path: '/calculo-comissoes-motos', element: <CalculoComissoes agrupamentoNome="Caiobá Motos" titulo="Comissões - HONDA" permissao="calculo-comissoes-motos" />, menuPath: 'calculo-comissoes-motos' },
          { path: '/calculo-comissoes-grupo', element: <CalculoComissoes agrupamentoNome="Outras Caiobá" titulo="Prestadores de Serviços" permissao="calculo-comissoes-grupo" />, menuPath: 'calculo-comissoes-grupo' },
          { path: '/processamento-comissoes', element: <HistoricoComissoes />, menuPath: 'processamento-comissoes' },
          { path: '/processamento-comissoes-manual', element: <HistoricoComissoesManual />, menuPath: 'processamento-comissoes' },
          // Link antigo (tela única com abas) — manda pro primeiro item da sequência.
          { path: '/folha-pagamento-daf', element: <Navigate to="/ferias" replace /> },
          { path: '/funcionarios', element: <Funcionarios />, menuPath: 'funcionarios' },
          { path: '/feriados', element: <Feriados />, menuPath: 'feriados' },
          { path: '/calendario', element: <Calendario />, menuPath: 'calendario' },
          { path: '/sincronizacao-dados', element: <Navigate to="/kpi/matriz" replace /> },
          // Quem tem só uma aba liberada (sem a Tela) também entra; o atalho da Home leva ao endereço da aba,
          // que volta para a tela (a tela mostra só as abas liberadas).
          { path: '/metas/vendas', element: <MetasVendaAbas />, menuPath: ['/metas/vendas', 'metas/vendas/aba-novos', 'metas/vendas/aba-seminovos', 'metas/vendas/aba-total'] },
          { path: '/metas/vendas/aba-novos', element: <Navigate to="/metas/vendas" replace />, menuPath: 'metas/vendas/aba-novos' },
          { path: '/metas/vendas/aba-seminovos', element: <Navigate to="/metas/vendas" replace />, menuPath: 'metas/vendas/aba-seminovos' },
          { path: '/metas/vendas/aba-total', element: <Navigate to="/metas/vendas" replace />, menuPath: 'metas/vendas/aba-total' },
          { path: '/metas/pos-vendas/pecas', element: <MetasPecas />, menuPath: 'metas/pos-vendas/servicos_pecas/aba-pecas' },
          { path: '/metas/pos-vendas/servicos_pecas', element: <MetasPosVendaServicos />, menuPath: ['/metas/pos-vendas/servicos_pecas', 'metas/pos-vendas/servicos_pecas/aba-mecanico', 'metas/pos-vendas/servicos_pecas/aba-consultor', 'metas/pos-vendas/servicos_pecas/aba-pecas', 'metas/pos-vendas/servicos_pecas/aba-total', 'metas/pos-vendas/servicos_pecas/aba-grupo'] },
          { path: '/metas/pos-vendas/servicos_pecas/aba-mecanico', element: <Navigate to="/metas/pos-vendas/servicos_pecas" replace />, menuPath: 'metas/pos-vendas/servicos_pecas/aba-mecanico' },
          { path: '/metas/pos-vendas/servicos_pecas/aba-consultor', element: <Navigate to="/metas/pos-vendas/servicos_pecas" replace />, menuPath: 'metas/pos-vendas/servicos_pecas/aba-consultor' },
          { path: '/metas/pos-vendas/servicos_pecas/aba-pecas', element: <Navigate to="/metas/pos-vendas/servicos_pecas" replace />, menuPath: 'metas/pos-vendas/servicos_pecas/aba-pecas' },
          { path: '/metas/pos-vendas/servicos_pecas/aba-total', element: <Navigate to="/metas/pos-vendas/servicos_pecas" replace />, menuPath: 'metas/pos-vendas/servicos_pecas/aba-total' },
          { path: '/metas/pos-vendas/servicos_pecas/aba-grupo', element: <Navigate to="/metas/pos-vendas/servicos_pecas" replace />, menuPath: 'metas/pos-vendas/servicos_pecas/aba-grupo' },
          { path: '/metas/pos-vendas/servicos_pecas/mecanico', element: <MetasServicosMecanico />, menuPath: '/metas/pos-vendas/servicos_pecas' },
          { path: '/metas/pos-vendas/servicos_pecas/consultor', element: <MetasServicosConsultor />, menuPath: '/metas/pos-vendas/servicos_pecas' },
          { path: '/metas/pos-vendas/distribuicao-consultores', element: <MetasDistribuicaoConsultores />, menuPath: '/metas/pos-vendas/distribuicao-consultores' },

          { path: '/metas/pos-vendas/total', element: <MetasPosVendaTotal />, menuPath: '/metas/pos-vendas/total' },
          { path: '/metas/gestao-aprovacao', element: <MetasGestaoAprovacao />, menuPath: '/metas/gestao-aprovacao' },
          // Auditoria O.S. Aberta foi para o BI (Dashboard | Controle) — o endereço antigo abre a visão Controle
          // Endereços antigos / atalhos da Home (que usam a key da permissão) → BI, abrindo na "Visão inicial" do grupo
          { path: '/auditoria-os-aberto', element: <Navigate to="/bi/auditoria-os-aberto" replace /> },
          { path: '/auditoria-os-aberto/dashboard', element: <Navigate to="/bi/auditoria-os-aberto" replace /> },
          { path: '/honda/contas-a-receber', element: <HondaGarantiasReceber />, menuPath: 'honda/contas-a-receber' },
          { path: '/bpm/processos', element: <BpmProcessos />, menuPath: 'bpm/processos' },
          { path: '/bpm/modelador', element: <BpmModelador />, menuPath: ['bpm/modelador', 'bpm/nfe-cancelamento-devolucao'] },
          { path: '/bpm/modelador/:id', element: <BpmModelador />, menuPath: ['bpm/modelador', 'bpm/nfe-cancelamento-devolucao'] },
          { path: '/bpm/regras', element: <BpmRegras />, menuPath: 'bpm/nfe-cancelamento-devolucao' },
          { path: '/bpm/instancias/novo/:definitionId', element: <BpmNovaInstancia />, menuPath: 'bpm/processos' },
          { path: '/bpm/instancias/:id', element: <BpmInstancia />, menuPath: ['bpm/processos', 'bpm/nfe-cancelamento-devolucao'] },
          { path: '/bpm/nfe-cancelamento-devolucao', element: <NfeCancelamentoDevolucao />, menuPath: 'bpm/nfe-cancelamento-devolucao' },
          { path: '/bpm/nfe-solicitacoes/:id', element: <NfeSolicitacaoDetalhe />, menuPath: 'bpm/nfe-cancelamento-devolucao' },
          { path: '/truckpag/titulos', element: <TruckPagTitulos />, menuPath: 'truckpag/titulos' },
          { path: '/truckpag/conciliacao', element: <TruckPagConciliacao />, menuPath: 'truckpag/conciliacao' },
          { path: '/truckpag/repasses', element: <TruckPagRepasses />, menuPath: 'truckpag/repasses' },
          { path: '/garantia/tipo-titulo', element: <Navigate to="/bi/garantias-daf?aba=titulos" replace /> },
          { path: '/garantia/extrato-pagamento-daf', element: <ExtratoPagamentoDaf />, menuPath: 'garantia/extrato-pagamento-daf' },
          { path: '/garantia/modelos-nota-debito', element: <ModelosNotaDebito />, menuPath: 'garantia/modelos-nota-debito' },
          // Garantias DAF ficou dentro de BI — Garantias DAF (Dashboard | Controle); as rotas antigas redirecionam.
          { path: '/garantias-daf-andamento', element: <Navigate to="/bi/garantias-daf?aba=oficina&modo=controle" replace /> },
          { path: '/garantias-daf', element: <Navigate to="/bi/garantias-daf?aba=aberto&modo=controle" replace /> },
          { path: '/garantias-daf/novo', element: <GarantiasDafForm />, menuPath: '/garantias-daf' },
          { path: '/garantias-daf/:id', element: <GarantiasDafForm />, menuPath: ['/garantias-daf-andamento', '/garantias-daf', '/garantias-daf-historicodeos', '/garantias-daf-titulos'] },
          { path: '/garantias-daf-historicodeos', element: <Navigate to="/bi/garantias-daf?aba=historico&modo=controle" replace /> },
          { path: '/garantias-daf-titulos', element: <Navigate to="/bi/garantias-daf?aba=titulos&modo=controle" replace /> },
          { path: '/garantias-daf-manual', element: <GarantiasDafManual /> },
          // Manual da Auditoria O.S. Aberta (visão Controle) — livre para todos, abre numa aba nova
          { path: '/auditoria-os-aberto-manual', element: <AuditoriaOsAbertoManual /> },
          { path: '/projetos', element: <ProjetosDashboard />, menuPath: 'projetos' },
          { path: '/projetos/manifestacoes', element: <ManifestacoesPainel />, menuPath: ['projetos/manifestacoes', 'projetos'] },
          { path: '/projetos/lista-tarefas', element: <CalendarioProjetos />, menuPath: 'projetos/lista-tarefas' },
          { path: '/projetos/ata-reuniao', element: <AtaReuniao />, menuPath: 'projetos/ata-reuniao' },
          { path: '/projetos/custos', element: <CustosProjetos />, menuPath: 'projetos/custos' },
          // Aprovação de comentário (link do e-mail, 09/12/2026): livre para qualquer usuário logado; só o aprovador responde
          { path: '/projetos/aprovar-comentario/:id', element: <AprovarComentario /> },
          { path: '/auditoria-externa/dashboard', element: <AuditoriaDashboard />, menuPath: 'auditoria-externa/dashboard' },
          { path: '/auditoria-externa/divergencias', element: <AchadosPainel />, menuPath: 'auditoria-externa/divergencias' },
          { path: '/auditoria-externa/plano-acao', element: <PlanoAcaoPainel />, menuPath: 'auditoria-externa/plano-acao' },
          { path: '/auditoria-externa/ciclos', element: <CiclosAuditoria />, menuPath: 'auditoria-externa/ciclos' },
          { path: '/auditoria-externa/tipos-acao', element: <TiposAcaoAuditoria />, menuPath: 'auditoria-externa/tipos-acao' },
          { path: '/auditoria-externa/tipos-divergencia', element: <TiposDivergenciaAuditoria />, menuPath: 'auditoria-externa/tipos-divergencia' },
          { path: '/fornecedores', element: <Fornecedores />, menuPath: 'fornecedores' },
          { path: '/projetos/novo', element: <ProjetoEditor />, menuPath: 'projetos' },
          { path: '/projetos/detalhe/:id/editar', element: <ProjetoEditor />, menuPath: 'projetos' },
          { path: '/projetos/detalhe/:id', element: <ProjetoDetalhe />, menuPath: 'projetos' },
          { path: '/projetos/status', element: <ProjStatus />, menuPath: '/projetos/status' },
          { path: '/projetos/sistemas', element: <ProjSistemas />, menuPath: '/projetos/sistemas' },
          { path: '/projetos/responsaveis', element: <ProjResponsaveis />, menuPath: '/projetos/responsaveis' },
          { path: '/projetos/fases', element: <ProjFases />, menuPath: '/projetos/fases' },
          { path: '/projetos/templates', element: <ProjTemplates />, menuPath: '/projetos/templates' },
          { path: '/kpi/matriz', element: <KpiMatriz />, menuPath: KPI_MATRIZ_PERMS },
          // Manual de operação da Matriz (23/11/2026): livre para todos (manuais não entram no grupo de acesso).
          { path: '/kpi/matriz/manual', element: <KpiMatrizManual /> },
          { path: '/kpi/matriz-honda', element: <KpiMatrizHonda />, menuPath: 'kpi/matriz-honda' },
          { path: '/frota', element: <ControleFrota />, menuPath: 'frota' },
          { path: '/armazenamento-veiculos', element: <ControleArmazenamento />, menuPath: 'armazenamento-veiculos' },
          { path: '/armazenamento-veiculos/manual', element: <ArmazenamentoManual /> }, // manual livre (não entra no grupo de acesso)
          { path: '/entrada-documentos', element: <EntradaDocumentos />, menuPath: 'entrada-documentos' },
          { path: '/entrada-documentos/manual', element: <EntradaDocumentosManual /> }, // manual livre (não entra no grupo de acesso)
          { path: '/calculadoras/venda-servico', element: <CalcVendaServico />, menuPath: 'calculadoras/venda-servico' },
          { path: '/documentacoes', element: <Documentacoes />, menuPath: 'documentacoes' },
          { path: '/governanca/monitor-railway', element: <MonitorRailway />, menuPath: 'governanca/monitor-railway' },
          { path: '/governanca/monitor-supabase', element: <MonitorSupabase />, menuPath: 'governanca/monitor-supabase' },
          { path: '/governanca/monitor-sharepoint', element: <MonitorSharepoint />, menuPath: 'governanca/monitor-sharepoint' },
          { path: '/governanca/arquivos-sharepoint', element: <ArquivosSharepoint />, menuPath: 'governanca/arquivos-sharepoint' },
          { path: '/governanca/monitor-cloudflare', element: <MonitorCloudflare />, menuPath: 'governanca/monitor-cloudflare' },
          { path: '/governanca/saude-sistema', element: <SaudeSistema />, menuPath: 'governanca/saude-sistema' },
          { path: '/rpa/agendamentos', element: <Navigate to="/governanca/processos/rpa?modo=controle" replace /> },
          { path: '/treinamentos/grade', element: <GradeTreinamentos />, menuPath: 'treinamentos/grade' },
          { path: '/treinamentos/apresentacoes', element: <Apresentacoes />, menuPath: 'treinamentos/apresentacoes' },
          { path: '/treinamentos/apresentacoes/:slug', element: <ApresentacaoPlayer />, menuPath: 'treinamentos/apresentacoes' },
          { path: '/suporte/manual-dealernet', element: <ManualDealernet />, menuPath: 'suporte/manual-dealernet' },
          { path: '/suporte/manual-dattos', element: <ManualDattos />, menuPath: 'suporte/manual-dattos' },
          { path: '/suporte/manual-sharepoint-integracao', element: <Navigate to="/suporte/manual-sharepoint-azure" replace /> }, // manual unificado (19/12/2026)
          { path: '/suporte/manual-sharepoint-azure', element: <ManualSharepointAzure />, menuPath: 'suporte/manual-sharepoint-azure' },
          { path: '/suporte/manual-railway', element: <ManualRailwayDeploy />, menuPath: 'suporte/manual-railway' },
          // Os dois manuais de Railway viraram um só (18/12/2026); endereços antigos redirecionam.
          { path: '/suporte/manual-railway-liberar', element: <Navigate to="/suporte/manual-railway" replace /> },
          { path: '/suporte/manual-railway-integracao', element: <Navigate to="/suporte/manual-railway" replace /> },
          { path: '/suporte/compactador-pdf', element: <CompactadorPdf />, menuPath: 'suporte/compactador-pdf' },
          { path: '/governanca/grupo-acessos', element: <GrupoAcessos />, menuPath: 'governanca/grupo-acessos' },
          { path: '/governanca/perfis-acesso', element: <PerfisAcesso />, menuPath: 'governanca/perfis-acesso' },
          { path: '/ecossistema', element: <Ecossistema />, menuPath: 'ecossistema' },
          // DRE com abas; Planejamento virou aba da DRE (03/12/2026) — o endereço antigo abre direto nessa aba.
          { path: '/gestao/dre-gerencial', element: <DreGerencial />, menuPath: ['gestao/dre-gerencial/resumo', 'gestao/dre-gerencial/dre', 'gestao/dre-gerencial/orcada', 'gestao/dre-gerencial/analise', 'gestao/orcamentos'] },
          { path: '/gestao/orcamentos', element: <Navigate to="/gestao/dre-gerencial?aba=planejamento" replace /> },
          { path: '/controladoria/dre', element: <Dre />, menuPath: 'controladoria/dre' },
          { path: '/controladoria/plano-contas', element: <PlanoContas />, menuPath: 'controladoria/plano-contas' },
          { path: '/controladoria/centro-resultado', element: <CentroResultado />, menuPath: 'controladoria/centro-resultado' },
          { path: '/integracoes/controladoria', element: <ControladoriaPowerBi />, menuPath: 'integracoes/controladoria' },
          { path: '/organograma', element: <Organograma />, menuPath: 'organograma' },
          { path: '/bi/auditoria-os-aberto', element: <BiAuditoriaOsAberto />, menuPath: ['auditoria-os-aberto/dashboard', '/auditoria-os-aberto'] },
          { path: '/bi/garantias-daf', element: <BiGarantiasDaf />, menuPath: ['bi/garantias-daf', '/garantias-daf-andamento', '/garantias-daf', '/garantias-daf-historicodeos', '/garantias-daf-titulos'] },
          { path: '/bi/projetos', element: <BiProjetos />, menuPath: 'bi/projetos' },
          // Possibilidades mudou do menu BI pro menu Pós-Vendas (13/11/2026); endereço antigo redireciona.
          { path: '/bi/possibilidades', element: <Navigate to="/pos-vendas/possibilidades" replace /> },
          { path: '/bi/agendamento-servicos', element: <BiAgendamentoServicos />, menuPath: 'bi/agendamento-servicos' },
          { path: '/bi/agendamento-servicos/manual', element: <BiAgendamentoServicosManual />, menuPath: 'bi/agendamento-servicos' },
          { path: '/bi/planos-manutencao', element: <BiPlanosManutencao />, menuPath: 'bi/planos-manutencao' },
          // BI › Geral › Indicadores de RH (23/12/2026): a tela dá o acesso; as abas conferem a própria permissão.
          { path: '/bi/indicadores-rh', element: <BiIndicadoresRh />, menuPath: 'bi/indicadores-rh' },
          // BI › Gestão Estratégica › Sintonia Geral de Pós-Vendas (27/12/2026): a tela dá o acesso; cada aba confere a sua.
          { path: '/bi/nps-daf', element: <BiNpsDaf />, menuPath: 'bi/nps-daf' },
          { path: '/bi/sintonia-geral', element: <BiSintoniaGeral />, menuPath: 'bi/sintonia-geral' },
          // Controle de Processos dividido em 3 monitores (21/11/2026) — mesmas permissões de antes (Dashboard e Controle)
          { path: '/bi/rpa-execucoes', element: <BiRpaExecucoes sistema="RPA" />, menuPath: ['bi/rpa-execucoes', 'rpa/agendamentos'] },
          { path: '/governanca/processos/rpa', element: <BiRpaExecucoes key="RPA" sistema="RPA" />, menuPath: ['bi/rpa-execucoes', 'rpa/agendamentos'] },
          { path: '/governanca/processos/power-bi', element: <BiRpaExecucoes key="PBI" sistema="PBI" />, menuPath: 'rpa/agendamentos' },
          { path: '/governanca/processos/fabric', element: <BiRpaExecucoes key="FAB" sistema="FAB" />, menuPath: 'rpa/agendamentos' },
          { path: '/bi/planos-manutencao/manual', element: <BiPlanosManutencaoManual />, menuPath: 'bi/planos-manutencao' },
          { path: '/pos-vendas/produtividade', element: <IndicadoresProdutividade />, menuPath: 'pos-vendas/produtividade' },
          { path: '/pos-vendas/possibilidades', element: <BiPossibilidades />, menuPath: 'bi/possibilidades' },
          { path: '/bi/fontes', element: <Navigate to="/fontes-dados?aba=dealernet" replace /> },
          { path: '/bi/medidas', element: <MedidasBi />, menuPath: 'bi/medidas' },
          { path: '/bi/campanha', element: <CampanhasPosVenda />, menuPath: CAMPANHA_ABAS_PERMS },
          { path: '/bi/campanha/:campanhaId', element: <CampanhaPosVendaDetalhe />, menuPath: CAMPANHA_ABAS_PERMS },
          // Gestor de Peças 2.0 — mesmas telas para Trucks (/pecas, Dealer.net) e Motos (/pecas-motos, MicroWork)
          ...['pecas', 'pecas-motos'].flatMap(m => ROTAS_PECAS.map(([slug, Tela]) => ({ path: `/${m}/${slug}`, element: <Tela />, menuPath: `${m}/${slug}` }))),
        ].map(route => (
          <Route
            key={route.path}
            path={route.path}
            element={route.menuPath ? <PermissionRoute menuPath={route.menuPath}>{route.element}</PermissionRoute> : route.element}
          />
        ))}
      </Route>
    </Routes>
    </ProjetosFiltrosProvider>
    </KpiSourceStatusProvider>
    </KpiYearProvider>
    </AuthProvider>
  )
}
