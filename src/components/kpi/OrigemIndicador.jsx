import React from 'react'
import { ShieldCheck, ClipboardList, Calendar, Wrench, Target, Gauge, Users, Smile } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'

// Matriz de KPIs › Bloco 3 - Serviços (abas Equipe, Setores e Gerentes): ao lado de cada indicador, um botão
// cinza com o ícone da tela de onde o valor sai (o mesmo ícone do menu) — abre essa tela, na aba certa,
// em outra aba do navegador. Só aparece para quem pode ver a tela de destino; indicador sem tela de
// origem fica sem botão. perm = permissão conferida pela própria tela de destino.
const GARANTIAS_ABERTO = { url: '/bi/garantias-daf?aba=aberto&modo=dashboard', perm: 'bi/garantias-daf', nome: 'Garantias DAF › Com Garantista (Em Aberto)', icone: ShieldCheck }
const GARANTIAS_TITULOS = { url: '/bi/garantias-daf?aba=titulos&modo=dashboard', perm: 'bi/garantias-daf', nome: 'Garantias DAF › Títulos a Receber', icone: ShieldCheck }
// finalizadas=1 (29/12/2026): o Dashboard abre com a última auditoria FINALIZADA de cada loja, a mesma da Matriz.
const AUDITORIA_OS = { url: '/bi/auditoria-os-aberto?modo=dashboard&finalizadas=1', perm: 'auditoria-os-aberto/dashboard', nome: 'Auditoria O.S. Aberta › Dashboard', icone: ClipboardList }
const DRE_GERENCIAL = { url: '/gestao/dre-gerencial', perm: 'gestao/dre-gerencial/dre', nome: 'Gestão › DRE Gerencial › % Absorção do Pós-Vendas', icone: Gauge }
// Turnover geral = Departamentos OFICINA + RELACIONAMENTOS + PÓS-VENDAS; técnicos = Agrupamento de Cargos Mecânicos.
const INDICADORES_RH = { url: '/bi/indicadores-rh?aba=Turnover&departamentos=OFICINA,RELACIONAMENTOS,P%C3%93S-VENDAS', perm: 'bi/indicadores-rh', nome: 'BI › Indicadores de RH › Turnover (Oficina + Relacionamentos + Pós-Vendas)', icone: Users }
const INDICADORES_RH_TECNICOS = { url: '/bi/indicadores-rh?aba=Turnover&agrupamentos=Mec%C3%A2nicos', perm: 'bi/indicadores-rh', nome: 'BI › Indicadores de RH › Turnover (Agrupamento de Cargos Mecânicos)', icone: Users }
const PLANOS = { url: '/bi/planos-manutencao?aba=Resultado', perm: 'bi/planos-manutencao', nome: 'BI Planos de Manutenção › Resultado', icone: Wrench }
const agendamento = (aba) => ({ url: `/bi/agendamento-servicos?aba=${encodeURIComponent(aba)}`, perm: 'bi/agendamento-servicos', nome: `BI › Agendamento de Serviços › ${aba}`, icone: Calendar })

const ORIGEM_INDICADOR = {
  // (Faturamento, Margens, Ticket, Eficácia e Produtividade apontavam para Matriz › Fontes — aba retirada em
  // 14/11/2026; agora cada quadro aponta para a Possibilidades ou os Indicadores, em ORIGEM_POR_QUADRO.)
  // BI Planos de Manutenção
  'Contratos novos': PLANOS,
  'Contratos renovados': PLANOS,
  // Auditoria O.S. Aberta
  'O.S. aberta sem veículo na oficina': AUDITORIA_OS,
  'O.S. abertas >= 30 dias': AUDITORIA_OS,
  'O.S. >= 30 dias (% do Valor)': AUDITORIA_OS,
  'O.S. >= 30 dias': AUDITORIA_OS, // Bloco 2 › Pós-Vendas (25/11/2026)
  // Garantias DAF
  'Garantias com Digitação Atrasada': GARANTIAS_ABERTO,
  'Garantias Aguardando Aprovação DAF (fora do prazo)': GARANTIAS_ABERTO,
  'Garantias Aprovada sem Faturamento': GARANTIAS_ABERTO,
  'Garantias Recusadas (fora do prazo)': GARANTIAS_ABERTO,
  'Garantias a Receber Vencidas': GARANTIAS_TITULOS,
  // DRE Gerencial (23/12/2026): linha % ABSORÇÃO DO PÓS-VENDAS
  'Absorção de Pós-Venda': DRE_GERENCIAL,
  'Absorção de PV': DRE_GERENCIAL,
  // BI › Indicadores de RH (23/12/2026): Pós-Vendas › Serviços
  'Turnover geral': INDICADORES_RH,
  'Turnover técnicos': INDICADORES_RH_TECNICOS,
  // BI › Pesquisa NPS DAF (30/12/2026): Gerente Geral da DAF › NPS = Q.1 - ÍNDICE CSI
  'NPS (Net Promoter Score)': { url: '/bi/nps-daf', perm: 'bi/nps-daf', nome: 'BI › Pesquisa NPS DAF - Pesquisa de Satisfação › Q.1 - ÍNDICE CSI', icone: Smile },
  // BI Agendamento de Serviços
  'Taxa de Agendamento (Por Campanhas)': agendamento('Por Campanhas'),
  'Taxa de Agendamento Ativo (Por Data Agendamento)': agendamento('Por Data Agendamento'),
  'Taxa de No-show (Por Data Agendamento)': agendamento('Por Data Agendamento'),
}

// Mesmo indicador com origem diferente em um quadro: chave "QUADRO|Indicador" (vale antes da tabela acima).
// Consultor de Serviços › Produtividade da Oficina: valor e meta vêm de Pós-Vendas › Indicadores de
// Produtividade (aba Consultores) — ícone de alvo, o mesmo da meta do consultor naquela tela.
// Bloco 3 - Serviços: faturamento/margem/ticket vêm do BI Possibilidades - Sintonia do Dia (aba Serviços),
// não mais de Matriz › Fontes (13/11/2026) — nos quadros de Gerentes continuam das Fontes.
const POSSIBILIDADES = { url: '/pos-vendas/possibilidades?visao=oficina', perm: 'bi/possibilidades', nome: 'Pós-Vendas › Possibilidades - Sintonia do Dia › Serviços', icone: Gauge }
const ORIGEM_POR_QUADRO = {
  // NPS Fábrica dos gerentes da DAF (30/12/2026): BI Pesquisa NPS DAF (por quadro — na Honda o mesmo nome é o TSI, sem fonte).
  ...Object.fromEntries(['GERENTE DE SERVIÇO - CAMPO GRANDE', 'GERENTE FILIAL - DOURADOS', 'GERENTE FILIAL - TRÊS LAGOAS', 'GERENTE FILIAL - CHAPADÃO DO SUL', 'GERENTE DE PROCESSOS E QUALIDADE']
    .map(t => [`${t}|NPS Fábrica`, { url: '/bi/nps-daf', perm: 'bi/nps-daf', nome: 'BI › Pesquisa NPS DAF - Pesquisa de Satisfação › Q.1 - ÍNDICE CSI', icone: Smile }])),
  'CONSULTOR DE SERVIÇOS|Produtividade da Oficina': { url: '/pos-vendas/produtividade?aba=consultores', perm: 'pos-vendas/produtividade', nome: 'Pós-Vendas › Indicadores de Produtividade › Consultores', icone: Target },
  'CONSULTOR DE SERVIÇOS|Faturamento Total Oficina (Peças + Serviços)': POSSIBILIDADES,
  'CONSULTOR DE SERVIÇOS|Margem Bruta Serviços': POSSIBILIDADES,
  'CONSULTOR DE SERVIÇOS|Margem Bruta Peças Oficina': POSSIBILIDADES,
  'CONSULTOR DE SERVIÇOS|Ticket Médio da Oficina': POSSIBILIDADES,
  'MECÂNICO|Faturamento Total Oficina (Serviços)': POSSIBILIDADES,
  'SETOR FUNILARIA/PINTURA|Faturamento Total Funilaria/Pintura (Departamento)': POSSIBILIDADES,
  // Linha do setor Mecânica (abaixo de OFICINA) na empresa escolhida — 14/11/2026.
  'CHEFE DE OFICINA|Faturamento Total Oficina (Equipe)': { ...POSSIBILIDADES, nome: 'Pós-Vendas › Possibilidades - Sintonia do Dia › Serviços (setor Mecânica)' },
}
// Gerentes (14/11/2026): Faturamento Total Oficina e Margens vêm da linha OFICINA da Possibilidades.
for (const g of ['GERENTE GERAL PÓS-VENDAS', 'GERENTE DE SERVIÇO - CAMPO GRANDE', 'GERENTE FILIAL - DOURADOS', 'GERENTE FILIAL - TRÊS LAGOAS', 'GERENTE FILIAL - CHAPADÃO DO SUL']) {
  for (const ind of ['Faturamento Total Oficina (Peças + Serviços)', 'Margem Bruta Serviços', 'Margem Bruta Peças Oficina']) {
    // Abre direto na aba Serviços (14/11/2026), como o Balcão abre na aba Peças.
    ORIGEM_POR_QUADRO[`${g}|${ind}`] = { ...POSSIBILIDADES, url: '/pos-vendas/possibilidades?visao=oficina', nome: 'Pós-Vendas › Possibilidades - Sintonia do Dia › Serviços (linha OFICINA)' }
  }
}
// Gerentes Filial (14/11/2026): Faturamento Balcão e Margem Bruta Peças Balcão — linha BALCÃO PEÇAS da Possibilidades.
for (const g of ['GERENTE FILIAL - DOURADOS', 'GERENTE FILIAL - TRÊS LAGOAS', 'GERENTE FILIAL - CHAPADÃO DO SUL']) {
  for (const ind of ['Faturamento Balcão', 'Margem Bruta Peças Balcão']) {
    ORIGEM_POR_QUADRO[`${g}|${ind}`] = { ...POSSIBILIDADES, url: '/pos-vendas/possibilidades?visao=balcao', nome: 'Pós-Vendas › Possibilidades - Sintonia do Dia › Peças (linha BALCÃO PEÇAS)' }
  }
}
// SETOR DE MECÂNICA (14/11/2026): Eficácia da Oficina = total da empresa escolhida na tela Indicadores de Produtividade.
ORIGEM_POR_QUADRO['SETOR DE MECÂNICA|Eficácia da Oficina'] = { url: '/pos-vendas/produtividade', perm: 'pos-vendas/produtividade', nome: 'Pós-Vendas › Indicadores de Produtividade (total da empresa)', icone: Target }
ORIGEM_POR_QUADRO['CHEFE DE OFICINA|Eficácia da Oficina'] = ORIGEM_POR_QUADRO['SETOR DE MECÂNICA|Eficácia da Oficina']
// SETOR DE MECÂNICA › Faturamento (23/12/2026): mesma origem do Faturamento do Chefe de Oficina (setor Mecânica).
ORIGEM_POR_QUADRO['SETOR DE MECÂNICA|Faturamento Total Oficina (Mecânica)'] = ORIGEM_POR_QUADRO['CHEFE DE OFICINA|Faturamento Total Oficina (Equipe)']
// MECÂNICO SÊNIOR LÍDER (Chapadão do Sul, 25/11/2026): mesmas origens do Chefe de Oficina.
ORIGEM_POR_QUADRO['MECÂNICO SÊNIOR LÍDER|Faturamento Total Oficina (Peças + Serviços)'] = { ...POSSIBILIDADES, nome: 'Pós-Vendas › Possibilidades - Sintonia do Dia › Serviços (linha OFICINA)' }
ORIGEM_POR_QUADRO['MECÂNICO SÊNIOR LÍDER|Eficácia da Oficina'] = ORIGEM_POR_QUADRO['SETOR DE MECÂNICA|Eficácia da Oficina']
ORIGEM_POR_QUADRO['CHEFE DE OFICINA|Eficácia %'] = ORIGEM_POR_QUADRO['SETOR DE MECÂNICA|Eficácia da Oficina'] // nome novo (23/11/2026)
// MECÂNICO (14/11/2026): Eficácia e Produtividade do mecânico — aba Mecânicos da tela Indicadores de Produtividade.
for (const ind of ['Eficácia da Oficina', 'Eficácia %', 'Produtividade da Oficina', 'Eficiência %']) {
  ORIGEM_POR_QUADRO[`MECÂNICO|${ind}`] = { url: '/pos-vendas/produtividade?aba=mecanicos', perm: 'pos-vendas/produtividade', nome: 'Pós-Vendas › Indicadores de Produtividade › Mecânicos', icone: Target }
}
// Gerentes de loja (14/11/2026): Eficácia e Produtividade da Oficina vêm do total da empresa na tela
// Indicadores de Produtividade (Resumo).
for (const g of ['GERENTE DE SERVIÇO - CAMPO GRANDE', 'GERENTE FILIAL - DOURADOS', 'GERENTE FILIAL - TRÊS LAGOAS', 'GERENTE FILIAL - CHAPADÃO DO SUL']) {
  for (const ind of ['Eficácia da Oficina', 'Produtividade da Oficina']) {
    ORIGEM_POR_QUADRO[`${g}|${ind}`] = { url: '/pos-vendas/produtividade', perm: 'pos-vendas/produtividade', nome: 'Pós-Vendas › Indicadores de Produtividade (total da empresa)', icone: Target }
  }
}
// Bloco 2 - Departamental › Pós-Vendas (24/11/2026): mesmas origens do Gerente Geral (quadro BLOCO2_POS_VENDA).
export const QUADRO_BLOCO2_PV = 'BLOCO 2 › PÓS-VENDAS'
for (const ind of ['Faturamento Total Oficina (Peças + Serviços)', 'Margem Serviços', 'Margem Peças Oficina', 'Ticket Médio Total Oficina', 'Passagem Total']) {
  ORIGEM_POR_QUADRO[`${QUADRO_BLOCO2_PV}|${ind}`] = { ...POSSIBILIDADES, nome: 'Pós-Vendas › Possibilidades - Sintonia do Dia › Serviços (linha OFICINA)' }
}
ORIGEM_POR_QUADRO[`${QUADRO_BLOCO2_PV}|Margem Peças Balcão`] = { ...POSSIBILIDADES, url: '/pos-vendas/possibilidades?visao=balcao', nome: 'Pós-Vendas › Possibilidades - Sintonia do Dia › Peças (linha BALCÃO PEÇAS)' }
// Faturamento do Bloco 2 = linha Total da Possibilidades (Balcão Peças + Oficina) — abre na aba Total.
ORIGEM_POR_QUADRO[`${QUADRO_BLOCO2_PV}|Faturamento Total Oficina (Peças + Serviços)`] = { ...POSSIBILIDADES, url: '/pos-vendas/possibilidades', nome: 'Pós-Vendas › Possibilidades - Sintonia do Dia › Total (linha Total)' }
for (const ind of ['Eficiência %', 'Eficácia %', 'Produtividade %']) {
  ORIGEM_POR_QUADRO[`${QUADRO_BLOCO2_PV}|${ind}`] = { url: '/pos-vendas/produtividade', perm: 'pos-vendas/produtividade', nome: 'Pós-Vendas › Indicadores de Produtividade (total da empresa)', icone: Target }
}
// Tempo veículo oficina / funilaria = Média de dias na oficina (setor Mecânica / Funilaria-Pintura) da aba Tempo na Oficina.
for (const ind of ['Tempo veículo oficina', 'Tempo veículo funilaria']) {
  const funilaria = ind.endsWith('funilaria')
  ORIGEM_POR_QUADRO[`${QUADRO_BLOCO2_PV}|${ind}`] = { ...POSSIBILIDADES, url: `/pos-vendas/possibilidades?visao=tempo&setor=${funilaria ? 'funilaria' : 'mecanica'}`, nome: `Pós-Vendas › Possibilidades - Sintonia do Dia › Passagens (Média de dias na oficina, setor ${funilaria ? 'Funilaria/Pintura' : 'Mecânica'})` }
}
// Garantia em aberto = Tempo de garantia em aberto do Dashboard Garantias DAF (aba Com Garantista).
ORIGEM_POR_QUADRO[`${QUADRO_BLOCO2_PV}|Tempo de garantia em aberto`] = { ...GARANTIAS_ABERTO, nome: 'Garantias DAF › Com Garantista › Tempo de garantia em aberto' }
ORIGEM_POR_QUADRO[`${QUADRO_BLOCO2_PV}|Recusa de Garantia`] = { ...GARANTIAS_ABERTO, nome: 'Garantias DAF › Com Garantista › Recusas de garantia' }
ORIGEM_POR_QUADRO[`${QUADRO_BLOCO2_PV}|Agendamentos ativos`] = agendamento('Por Data Agendamento')
ORIGEM_POR_QUADRO[`${QUADRO_BLOCO2_PV}|Total agendamento`] = agendamento('Por Data Agendamento')
// Produtividade % do Bloco 2 = % Produtividade dos Consultores do Resumo, modo Consultores (24/11/2026).
ORIGEM_POR_QUADRO[`${QUADRO_BLOCO2_PV}|Produtividade %`] = { url: '/pos-vendas/produtividade?modo=consultor', perm: 'pos-vendas/produtividade', nome: 'Pós-Vendas › Indicadores de Produtividade › Resumo (modo Consultores)', icone: Target }

// Matriz de KPIs - Honda (22/12/2026): Faturamento do GERENTE PÓS-VENDAS = linha Total da Sintonia do Dia.
// Abre em Entre Datas (dia 1 até ontem), o mesmo corte da Matriz. Só a linha OFICINA, aba Serviços (22/12/2026).
ORIGEM_POR_QUADRO['GERENTE PÓS-VENDAS|Faturamento Total Oficina (Peças + Serviços)'] = { ...POSSIBILIDADES, url: '/pos-vendas/possibilidades?visao=oficina&modo=entreDatas', nome: 'Pós-Vendas › Possibilidades - Sintonia do Dia › Serviços (linha OFICINA)' }

// Margem Bruta Serviços do GERENTE PÓS-VENDAS (Honda): aba Margem da Sintonia, Entre Datas (dia 1 até ontem).
ORIGEM_POR_QUADRO['GERENTE PÓS-VENDAS|Margem Bruta Serviços'] = { ...POSSIBILIDADES, url: '/pos-vendas/possibilidades?visao=margem&modo=entreDatas', nome: 'Pós-Vendas › Possibilidades - Sintonia do Dia › Margem (% Margem de Serviços)' }

// Margens de peças do GERENTE PÓS-VENDAS (Honda): aba Margem da Sintonia, Entre Datas (dia 1 até ontem).
ORIGEM_POR_QUADRO['GERENTE PÓS-VENDAS|Margem Bruta Peças Balcão'] = { ...POSSIBILIDADES, url: '/pos-vendas/possibilidades?visao=margem&modo=entreDatas', nome: 'Pós-Vendas › Possibilidades - Sintonia do Dia › Margem (% Margem Peças Balcão)' }
ORIGEM_POR_QUADRO['GERENTE PÓS-VENDAS|Margem Bruta Peças Oficina'] = { ...POSSIBILIDADES, url: '/pos-vendas/possibilidades?visao=margem&modo=entreDatas', nome: 'Pós-Vendas › Possibilidades - Sintonia do Dia › Margem (% Margem Peças Oficina)' }

// Eficácia e Produtividade do GERENTE PÓS-VENDAS (Honda): tela Indicadores de Produtividade (Produtividade = Resumo,
// modo Consultores).
ORIGEM_POR_QUADRO['GERENTE PÓS-VENDAS|Eficácia da Oficina'] = { url: '/pos-vendas/produtividade', perm: 'pos-vendas/produtividade', nome: 'Pós-Vendas › Indicadores de Produtividade (total da empresa)', icone: Target }
ORIGEM_POR_QUADRO['GERENTE PÓS-VENDAS|Produtividade da Oficina'] = { url: '/pos-vendas/produtividade?modo=consultor', perm: 'pos-vendas/produtividade', nome: 'Pós-Vendas › Indicadores de Produtividade › Resumo (modo Consultores)', icone: Target }

// Contas a Receber HONDA (títulos vencidos por Portador) do GERENTE PÓS-VENDAS (Honda).
for (const ind of ['Garantias atrasadas', 'Revisões atrasadas', 'Seguradoras atrasadas']) {
  ORIGEM_POR_QUADRO[`GERENTE PÓS-VENDAS|${ind}`] = { url: '/honda/contas-a-receber', perm: 'honda/contas-a-receber', nome: 'Honda › Contas a Receber (card Vencido)', icone: ShieldCheck }
}

// SUPERVISOR PÓS-VENDAS (Honda, 23/12/2026): mesmas origens do GERENTE PÓS-VENDAS.
for (const chave of Object.keys(ORIGEM_POR_QUADRO).filter(k => k.startsWith('GERENTE PÓS-VENDAS|'))) {
  ORIGEM_POR_QUADRO[chave.replace('GERENTE PÓS-VENDAS|', 'SUPERVISOR PÓS-VENDAS|')] = ORIGEM_POR_QUADRO[chave]
}

// Empresa que o link leva para a tela de destino (Possibilidades / Indicadores de Produtividade abrem com ela
// marcada, 14/11/2026): gerentes pelo quadro (Gerente Geral = todas as Trucks); quadros com seletor de empresa
// passam a escolhida (prop empresa).
const EMPRESA_DO_QUADRO = {
  'GERENTE GERAL PÓS-VENDAS': 'TRUCKS',
  'GERENTE PÓS-VENDAS': 'HONDA', // Matriz Honda: todas as Caiobá Motos (ou a escolhida no seletor)
  'SUPERVISOR PÓS-VENDAS': 'HONDA',
  'BLOCO 2 › PÓS-VENDAS': 'TRUCKS',
  'GERENTE DE SERVIÇO - CAMPO GRANDE': 'CAMPO GRANDE',
  'GERENTE FILIAL - DOURADOS': 'DOURADOS',
  'GERENTE FILIAL - TRÊS LAGOAS': 'TRÊS LAGOAS',
  'GERENTE FILIAL - CHAPADÃO DO SUL': 'CHAPADÃO DO SUL',
}

export default function OrigemIndicador({ indicador, quadro = null, empresa = null }) {
  const { hasPermission } = useAuth()
  const origem = ORIGEM_POR_QUADRO[`${quadro}|${indicador}`] || ORIGEM_INDICADOR[indicador]
  if (!origem || !hasPermission(origem.perm)) return null
  const Icone = origem.icone
  const emp = (empresa && empresa !== 'TODAS' ? empresa : null) || EMPRESA_DO_QUADRO[quadro]
  // Matriz Honda (22/12/2026): empresa 'HONDA' ou 'CAIOBÁ MOTOS - …'. Auditoria O.S. e Garantias DAF não têm as Motos
  // (sem botão); a Sintonia do Dia abre em Entre Datas (dia 1 até ontem), o mesmo corte da Matriz. A DAF não passa por aqui.
  const ehHonda = !!emp && /HONDA|MOTOS/i.test(String(emp))
  if (ehHonda && origem.url.startsWith('/bi/garantias-daf')) return null // Auditoria O.S. tem as Motos (22/12/2026)
  const urlBase = ehHonda && origem.url.startsWith('/pos-vendas/possibilidades') && !origem.url.includes('modo=')
    ? `${origem.url}${origem.url.includes('?') ? '&' : '?'}modo=entreDatas` : origem.url
  // Parâmetro da empresa em cada tela de destino (a Auditoria já usa "empresa" para o código, então "loja").
  const param = origem.url.startsWith('/pos-vendas/') || origem.url.startsWith('/bi/indicadores-rh') ? 'empresa'
    : origem.url.startsWith('/bi/auditoria-os-aberto') || origem.url.startsWith('/bi/garantias-daf') ? 'loja' : null
  const url = emp && param
    ? `${urlBase}${urlBase.includes('?') ? '&' : '?'}${param}=${encodeURIComponent(emp)}`
    : urlBase
  return (
    <button type="button" onClick={() => window.open(url, '_blank', 'noopener')}
      title={`Abrir em outra aba: ${origem.nome}`}
      aria-label={`Abrir a origem de ${indicador} (${origem.nome}) em outra aba`}
      className="ml-1.5 inline-flex items-center justify-center h-5 w-5 rounded border border-slate-300 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-slate-700 align-middle shrink-0 transition-colors">
      <Icone className="h-3 w-3" />
    </button>
  )
}
