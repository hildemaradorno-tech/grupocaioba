// Textos do BI Planos de Manutenção: objetivo/cálculo do botão ⓘ dos cards e indicadores do Resumo
// (BiPlanosManutencao.jsx) e o conteúdo do Manual operacional (BiPlanosManutencaoManual.jsx).
// Ao mudar uma regra do BI, atualizar aqui também.

// INFO_RESUMO: texto completo de cada card/indicador do Resumo, usado no manual. O botão ⓘ usa a versão curta (INFO_BI).
const ARQ_VENDAS = 'REL_VEICULOSVENDIDOSPORPERIODO_REPORT'
const ARQ_OS = 'ROF017_FATURAMENTOPOROS (só O.S. tipo P04)'
const ARQ_CONTRATOS = 'PLANO DE MANUTENÇÃO CRM - RPA <ano>'
// "Regras" e "Colunas utilizadas" do manual. Formato, uma informação por linha:
//   linha terminada em ":"  → subtítulo
//   "• texto"               → item de lista
//   "• Coluna — para quê"   → linha da tabela de colunas (coluna à esquerda, uso à direita)
const FILTRO_VENDAS = [
  'Regras das vendas:',
  '• Data da venda no mês ANTERIOR a cada mês do filtro Mês/Ano',
  '• Só veículos da marca DAF',
  '• Só notas de venda (VEN); a devolução (DVE) desconta',
  '• Notas canceladas ficam fora',
  '• Cada chassi conta uma vez',
  '• Filtra: Empresas (veículos novos e usados juntos)',
].join('\n')
const FILTRO_RENOV = [
  'Regras dos contratos a renovar:',
  '• Fim do contrato no mês ANTERIOR a cada mês do filtro Mês/Ano (como os veículos vendidos)',
  '• Só contratos com status Expirado (Prazo ou KM); Cancelado e os demais status ficam fora',
  '• Cada linha do arquivo (chassi do contrato) conta uma vez',
  '• O seletor de Empresas não filtra (o arquivo não traz a empresa)',
].join('\n')
const COL_VENDAS = [
  'REL_VEICULOSVENDIDOSPORPERIODO_REPORT:',
  '• Veiculo_Chassi — chassi',
  '• NotaFiscal_DataEmissao — data da venda',
  '• NotaFiscal_GrupoMovimento — VEN (venda) / DVE (devolução)',
  '• NotaFiscal_DataCancelamento — nota cancelada (preenchida)',
  '• VeiculoMarca_Descricao — marca (só DAF)',
  '• NotaFiscal_EstoqueTipo — VN (novo) / VU (usado)',
  '• NotaFiscal_EmpresaNom — empresa',
].join('\n')
const COL_OS = [
  'ROF017_FATURAMENTOPOROS:',
  '• TipoOS_Sigla — tipo da O.S. (só P04)',
  '• Veiculo_Chassi — chassi',
  '• OS_DataCriacao — data de abertura da O.S.',
  '• NotaFiscalItem_TMOCod — 3216 = PLAN01 (novo contrato) · 3218 = PLAN02 (renovação)',
].join('\n')
const COL_CONTRATOS = [
  'PLANO DE MANUTENÇÃO CRM - RPA <ano>:',
  '• Chassi — final do chassi (8 caracteres)',
  '• Contrato — número do contrato',
  '• Início Contrato (Contrato) (Contrato DMS) — início',
  '• Fim Contrato (Contrato) (Contrato DMS) — fim',
  '• Razão do Status — status (Expirado, Cancelado...)',
].join('\n')
// Contratos novos / renovados do Resumo: aba Contratos (CRM DAF), coluna Situação, pela Data de Criação.
const REGRAS_CRM = [
  'Regras dos contratos novos e renovados (aba Contratos):',
  '• Data de Criação no CRM nos meses do filtro Mês/Ano (o próprio mês, não o anterior)',
  '• Situação Novo = 1º contrato do chassi; Renovação = o chassi já teve contrato que começou antes deste',
  '• Todos os status contam, inclusive Cancelado',
  '• Cada linha do arquivo (chassi do contrato) conta uma vez',
  '• O seletor de Empresas não filtra (o arquivo não traz a empresa)',
].join('\n')
const COL_CRM = [
  'PLANO DE MANUTENÇÃO CRM - RPA <ano>:',
  '• Chassi — final do chassi (8 caracteres), liga os contratos do mesmo veículo',
  '• Contrato — número do contrato',
  '• Data de Criação — mês em que o contrato conta',
  '• Início Contrato (Contrato) (Contrato DMS) — ordem dos contratos do chassi (Novo × Renovação)',
].join('\n')
const FILTRO_POTENCIAL = [
  'Regras:',
  '• Contratos novos e renovados: aba Contratos, Situação Novo / Renovação, criados nos meses do filtro (todos os status)',
  '• Veículos vendidos: mês anterior a cada mês do filtro, só DAF, venda menos devolução, cada chassi uma vez',
  '• Contratos a serem renovados: só Expirado, com fim no mês anterior a cada mês do filtro',
].join('\n')
export const INFO_RESUMO = {
  vendidos: {
    objetivo: 'Mostrar quantos veículos DAF foram vendidos no mês anterior ao filtro: é a base de oportunidade de contrato novo.',
    fonte: ARQ_VENDAS,
    calculo: 'Chassis distintos com venda (VEN) no mês anterior a cada mês do filtro, descontando devoluções (DVE). Chassi vendido e devolvido não conta; devolvido e revendido conta uma vez. É a mesma lista da aba Veículos Vendidos (sem os filtros da aba).',
    filtros: FILTRO_VENDAS,
    colunas: COL_VENDAS,
  },
  novos: {
    objetivo: 'Mostrar quantos contratos novos de Plano de Manutenção foram criados nos meses do filtro.',
    fonte: ARQ_CONTRATOS,
    calculo: 'Contratos da aba Contratos com Situação Novo (1º contrato do chassi) e Data de Criação nos meses do filtro. Todos os status contam, inclusive Cancelado.',
    filtros: REGRAS_CRM,
    colunas: COL_CRM,
  },
  semContrato: {
    objetivo: 'Mostrar os veículos vendidos (mês anterior ao filtro) que ainda não têm Plano de Manutenção: oportunidade em aberto de contrato novo.',
    fonte: `${ARQ_VENDAS}\n${ARQ_CONTRATOS}`,
    calculo: 'Dos Veículos vendidos (por chassi) mês anterior, os que ainda não fecharam contrato: o chassi não tem contrato no CRM criado na data da venda ou depois. São os mesmos da aba Oportunidades com Tipo Novo e Realizado = Não.',
    filtros: `${FILTRO_VENDAS}\n${REGRAS_CRM}`,
    colunas: `${COL_VENDAS}\n${COL_CRM}`,
  },
  aRenovar: {
    objetivo: 'Mostrar a oportunidade de renovação: contratos que venceram no mês anterior ao filtro.',
    fonte: ARQ_CONTRATOS,
    calculo: 'Contratos (um por chassi) com Fim do contrato no mês anterior a cada mês do filtro e status Expirado (Prazo ou KM). Cancelados e demais status ficam fora. A lista desses contratos está na aba Oportunidades.',
    filtros: FILTRO_RENOV,
    colunas: COL_CONTRATOS,
  },
  renovados: {
    objetivo: 'Mostrar quantos contratos de renovação de Plano de Manutenção foram criados nos meses do filtro.',
    fonte: ARQ_CONTRATOS,
    calculo: 'Contratos da aba Contratos com Situação Renovação (o chassi já teve contrato antes) e Data de Criação nos meses do filtro. Todos os status contam, inclusive Cancelado.',
    filtros: REGRAS_CRM,
    colunas: COL_CRM,
  },
  semRenovacao: {
    objetivo: 'Mostrar os contratos vencidos no mês anterior ao filtro que não foram renovados: oportunidade de renovação em aberto.',
    fonte: `${ARQ_CONTRATOS}\n${ARQ_OS}`,
    calculo: 'Dos Contratos a serem renovados do mês anterior, os que não foram renovados: sem O.S. P04 do chassi nem novo contrato depois do fim. Se o novo contrato foi cancelado, o contrato continua sem renovação. São os mesmos da aba Oportunidades com Tipo Renovação e Realizado = Não.',
    filtros: `${FILTRO_RENOV}\n${REGRAS_CRM}`,
    colunas: `${COL_CONTRATOS}\n${COL_CRM}\n${COL_OS}`,
  },
  totalOportunidades: {
    objetivo: 'Mostrar o total de oportunidades de contrato: veículos vendidos (contrato novo) e contratos vencidos (renovação).',
    fonte: `${ARQ_VENDAS}\n${ARQ_CONTRATOS}`,
    calculo: 'Veículos vendidos (por chassi) mês anterior + Contratos a serem renovados do mês anterior',
    filtros: `${FILTRO_VENDAS}\n${FILTRO_RENOV}`,
    colunas: `${COL_VENDAS}\n${COL_CONTRATOS}`,
  },
  totalRealizados: {
    objetivo: 'Mostrar o total de contratos vendidos: novos e de renovação.',
    fonte: ARQ_CONTRATOS,
    calculo: 'Contratos novos + Contratos renovados',
    filtros: REGRAS_CRM,
    colunas: COL_CRM,
  },
  totalNaoRealizados: {
    objetivo: 'Mostrar o total de oportunidades que ainda não viraram contrato.',
    fonte: `${ARQ_VENDAS}\n${ARQ_CONTRATOS}`,
    calculo: 'Sem contrato + Sem contrato renovado: as oportunidades do mês anterior que ainda não viraram contrato.',
    filtros: `${FILTRO_VENDAS}\n${FILTRO_RENOV}\n${REGRAS_CRM}`,
    colunas: `${COL_VENDAS}\n${COL_CONTRATOS}\n${COL_CRM}`,
  },
  gaugeNovos: {
    objetivo: 'Comparar os contratos novos criados no mês com os veículos vendidos no mês anterior.',
    fonte: `${ARQ_VENDAS}\n${ARQ_CONTRATOS}`,
    calculo: 'Contratos novos ÷ Veículos vendidos (por chassi) mês anterior × 100. Sem veículos vendidos no mês anterior = 0%.',
    filtros: `${FILTRO_VENDAS}\n${REGRAS_CRM}`,
    colunas: `${COL_VENDAS}\n${COL_CRM}`,
  },
  gaugeRenovados: {
    objetivo: 'Comparar os contratos de renovação criados no mês com os contratos que venceram no mês anterior.',
    fonte: ARQ_CONTRATOS,
    calculo: 'Contratos renovados ÷ Contratos a serem renovados do mês anterior × 100. Sem contratos a serem renovados no mês anterior = 0%.',
    filtros: `${REGRAS_CRM}\n${FILTRO_RENOV}`,
    colunas: `${COL_CRM}\n${COL_CONTRATOS}`,
  },
  gaugePotencial: {
    objetivo: 'Medir o aproveitamento geral das duas oportunidades: vendas (contrato novo) e contratos vencendo (renovação).',
    fonte: `${ARQ_VENDAS}\n${ARQ_CONTRATOS}`,
    calculo: '(Contratos novos + Contratos renovados) ÷ (Veículos vendidos (por chassi) mês anterior + Contratos a serem renovados do mês anterior) × 100. Sem oportunidades no mês anterior = 0%.',
    filtros: FILTRO_POTENCIAL,
    colunas: `${COL_VENDAS}\n${COL_CRM}\n${COL_CONTRATOS}`,
  },
}

// ── Botão ⓘ do BI (24/12/2026, pedido do usuário) ───────────────────────────────────────────────────────────
// Versão curta dos textos acima, no formato de components/ConteudoInfo.jsx: fórmula, fonte, base de cálculo (colunas) e
// o que entra/não entra. Indicadores, totais e tabelas dizem só de quais cards vêm os valores. O detalhe fica no manual:
// mudou uma regra, mude aqui e em INFO_RESUMO.
const BI_VENDAS = [
  'REL_VEICULOSVENDIDOSPORPERIODO_REPORT',
  '• Veiculo_Chassi — chassi do veículo vendido',
  '• NotaFiscal_DataEmissao — data da venda',
  '• NotaFiscal_GrupoMovimento — venda ou devolução',
  '• NotaFiscal_DataCancelamento — data em que a nota foi cancelada',
  '• VeiculoMarca_Descricao — marca do veículo',
  '• NotaFiscal_EmpresaNom — empresa que vendeu',
].join('\n')
const BI_CRM = 'PLANO DE MANUTENÇÃO CRM - RPA <ano>'
const BI_CRIADOS = [
  BI_CRM,
  '• Chassi — final do chassi do veículo (8 caracteres)',
  '• Contrato — número do contrato',
  '• Data de Criação — data em que o contrato foi criado no CRM',
  '• Início Contrato — data em que o contrato começa',
].join('\n')
const BI_VENCIDOS = [
  BI_CRM,
  '• Chassi — final do chassi do veículo (8 caracteres)',
  '• Contrato — número do contrato',
  '• Início Contrato — data em que o contrato começa',
  '• Fim Contrato — data em que o contrato termina',
  '• Razão do Status — status do contrato',
].join('\n')
const FORA_VENDAS = ['Veículos de outras marcas (só DAF)', 'Notas de venda canceladas', 'Veículos vendidos e devolvidos']
const FORA_VENCIDOS = ['Contratos cancelados ou com status diferente de Expirado']
const DENTRO_EMPRESAS = 'Contratos de todas as empresas: o seletor Empresas não filtra, porque o relatório não traz a empresa'
const DENTRO_CRM = ['Contratos de todos os status, inclusive cancelados', DENTRO_EMPRESAS]
export const INFO_BI = {
  vendidos: {
    formula: 'Veículos vendidos = chassis DAF vendidos no mês anterior ao do filtro − devolvidos',
    fonte: ARQ_VENDAS, colunas: BI_VENDAS,
    filtros: { fora: FORA_VENDAS, dentro: ['Veículos novos e usados'] },
  },
  novos: {
    formula: 'Contratos novos = contratos criados no mês do filtro que são o primeiro do veículo',
    fonte: ARQ_CONTRATOS, colunas: BI_CRIADOS,
    filtros: { fora: ['Contratos de veículo que já teve contrato antes (contam como renovados)'], dentro: DENTRO_CRM },
  },
  semContrato: {
    formula: 'Sem contrato = veículos vendidos no mês anterior que não têm contrato criado a partir da data da venda',
    fonte: `${ARQ_VENDAS}\n${ARQ_CONTRATOS}`,
    colunas: `${BI_VENDAS}\n${BI_CRM}\n• Chassi — final do chassi do veículo (8 caracteres)\n• Data de Criação — data em que o contrato foi criado no CRM`,
    filtros: { fora: FORA_VENDAS, dentro: ['Veículos novos e usados'] },
  },
  aRenovar: {
    formula: 'Contratos a serem renovados = contratos expirados que terminaram no mês anterior ao do filtro',
    fonte: ARQ_CONTRATOS, colunas: BI_VENCIDOS,
    filtros: { fora: FORA_VENCIDOS, dentro: ['Contratos expirados por prazo ou por KM', DENTRO_EMPRESAS] },
  },
  renovados: {
    formula: 'Contratos renovados = contratos criados no mês do filtro de veículos que já tiveram contrato antes',
    fonte: ARQ_CONTRATOS, colunas: BI_CRIADOS,
    filtros: { fora: ['Primeiro contrato do veículo (conta como novo)'], dentro: DENTRO_CRM },
  },
  semRenovacao: {
    formula: 'Sem contrato renovado = contratos a serem renovados do mês anterior que não tiveram novo contrato nem O.S. P04 depois do fim',
    fonte: `${ARQ_CONTRATOS}\n${ARQ_OS}`,
    colunas: `${BI_VENCIDOS}\nROF017_FATURAMENTOPOROS\n• TipoOS_Sigla — tipo da O.S. (P04 = Plano de Manutenção)\n• Veiculo_Chassi — chassi do veículo\n• OS_DataCriacao — data em que a O.S. foi aberta`,
    filtros: { fora: FORA_VENCIDOS, dentro: ['Contratos em que o novo contrato foi cancelado (continuam sem renovação)', DENTRO_EMPRESAS] },
  },
  totalOportunidades: {
    formula: 'Oportunidades = Veículos vendidos + Contratos a serem renovados',
    cards: [['Veículos vendidos (por chassi) mês anterior'], ['Contratos a serem renovados do mês anterior']],
  },
  totalRealizados: {
    formula: 'Contratos realizados = Contratos novos + Contratos renovados',
    cards: [['Contratos novos'], ['Contratos renovados']],
  },
  totalNaoRealizados: {
    formula: 'Contratos não realizados = Sem contrato + Sem contrato renovado',
    cards: [['Sem contrato'], ['Sem contrato renovado']],
  },
  gaugeNovos: {
    formula: 'Contratos novos (%) = Contratos novos ÷ Veículos vendidos no mês anterior × 100',
    cards: [['Contratos novos'], ['Veículos vendidos (por chassi) mês anterior']],
  },
  gaugeRenovados: {
    formula: 'Contratos renovados (%) = Contratos renovados ÷ Contratos a serem renovados × 100',
    cards: [['Contratos renovados'], ['Contratos a serem renovados do mês anterior']],
  },
  gaugePotencial: {
    formula: 'Potencial de contratos (%) = Contratos realizados ÷ Oportunidades × 100',
    cards: [['Contratos realizados'], ['Oportunidades']],
  },
  // Tabelas das abas (a de Ordens de Serviço não alimenta card: mostra a fonte).
  tabContratos: { cards: [['Contratos novos', 'linhas com Situação Novo'], ['Contratos renovados', 'linhas com Situação Renovação']] },
  tabOportunidades: {
    cards: [
      ['Veículos vendidos (por chassi) mês anterior', 'linhas do tipo Novo'],
      ['Contratos a serem renovados do mês anterior', 'linhas do tipo Renovação'],
      ['Sem contrato', 'tipo Novo com Realizado = Não'],
      ['Sem contrato renovado', 'tipo Renovação com Realizado = Não'],
    ],
  },
  tabVendidos: { cards: [['Veículos vendidos (por chassi) mês anterior', 'um veículo por linha']] },
  tabOs: { fonte: 'ROF001_OSAberta_Excel <ano>\nROF017_FATURAMENTOPOROS' },
}

// ── Manual operacional do BI (botão "Manual" no cabeçalho) ─────────────────────────────────────────────────
// Reúne o que não cabe no ⓘ: fontes, filtros e regras, colunas usadas, abas, seletores e pop-ups.
export const MANUAL_RESUMO = [
  ['Indicador — Contratos novos', 'gaugeNovos'],
  ['Indicador — Contratos renovados', 'gaugeRenovados'],
  ['Indicador — Potencial de contratos', 'gaugePotencial'],
  ['Card — Veículos vendidos (por chassi) mês anterior', 'vendidos'],
  ['Card — Contratos novos', 'novos'],
  ['Card — Sem contrato', 'semContrato'],
  ['Card — Contratos a serem renovados do mês anterior', 'aRenovar'],
  ['Card — Contratos renovados', 'renovados'],
  ['Card — Sem contrato renovado', 'semRenovacao'],
  ['Card — Oportunidades', 'totalOportunidades'],
  ['Card — Contratos realizados', 'totalRealizados'],
  ['Card — Contratos não realizados', 'totalNaoRealizados'],
]
export const MANUAL_GERAL = [
  {
    titulo: 'Visão geral',
    itens: [
      ['Para que serve', 'Acompanhar os Planos de Manutenção DAF: quantos contratos novos e de renovação foram vendidos (criados no CRM), comparando com os veículos vendidos e com os contratos que venceram (oportunidade de renovação).'],
    ],
  },
  {
    titulo: 'Importar arquivo',
    itens: [
      ['Importar arquivo (engrenagem)', 'Use quando o arquivo de contratos do CRM DAF no SharePoint estiver desatualizado:\n• No CRM DAF, exporte a lista Potencial Renovação em Excel (.xlsx)\n• No BI, clique na engrenagem [[engrenagem]] ao lado do botão Atualizar e escolha [[importar]]\n• Selecione o arquivo exportado\n• O sistema confere se é a exportação certa (colunas Chassi, Contrato, Início, Fim e Razão do Status) e substitui o arquivo PLANO DE MANUTENÇÃO CRM - RPA <ano> do SharePoint (o ano vem do nome do arquivo enviado ou, se for outro nome, da Data de Criação dos contratos, que precisa ser de um ano só)\n• Ao terminar, aparece a mensagem com a quantidade de contratos gravados e o BI já passa a usar o arquivo novo'],
      ['Quem pode', 'Só quem tem a ação Importar Arquivo do CRM DAF liberada no grupo de acesso (Grupos › BI — Planos de Manutenção). Sem ela, a engrenagem não aparece.'],
    ],
  },
  {
    titulo: 'Como informar as metas',
    itens: [
      ['Onde', 'Na aba Resultado, clique no ícone [[tabela]] Tabela (à direita, abaixo das abas). O ano é o escolhido no seletor Mês/Ano do cabeçalho. Cada mês tem uma coluna Meta (%) em Contratos novos e outra em Contratos renovados. A meta do Potencial de contratos não é digitada: é calculada a partir das duas.'],
      ['Passo a passo', '• Clique em [[editar]] (canto direito da tabela)\n• Para um mês: digite a meta (%) direto na coluna Meta de Contratos novos e/ou de Contratos renovados\n• Para vários meses de uma vez: marque as caixas [[caixa]] ao lado dos meses (a caixa no título Mês marca o ano inteiro), digite a meta no topo da tabela e clique em [[aplicar]]\n• Clique em [[salvar]] para gravar (ou [[cancelar]] para desfazer)'],
      ['Regras', '• A meta é um percentual de 0 a 100 e vale para todos os usuários\n• Cada mês tem a sua meta; mês sem meta não calcula o % e o velocímetro do Resumo fica sem a marca da meta\n• Para tirar a meta de um mês, apague o valor do campo e salve'],
      ['Quem pode', 'Só quem tem a ação Editar e Salvar Metas liberada no grupo de acesso (Grupos › BI — Planos de Manutenção). Sem ela, a tabela aparece só para consulta, sem o botão Editar metas.'],
    ],
  },
  {
    titulo: 'Cadastro de ações',
    itens: [
      ['Onde', 'Na engrenagem [[engrenagem]] ao lado do botão Atualizar, escolha [[acoes]]. As ações cadastradas aparecem na coluna Ação da aba Oportunidades.'],
      ['Passo a passo', '• Para incluir: digite o nome da ação (ex.: Ligar para o cliente) e clique em [[incluir]]\n• Para renomear: clique no lápis [[lapis]] da ação, ajuste o nome e clique em Salvar\n• Para tirar da lista de escolha: clique em [[ativa]] para deixá-la Inativa (ela continua aparecendo nas oportunidades que já a usaram)'],
      ['Quem pode', 'Só quem tem a ação Cadastrar Ações das Oportunidades liberada no grupo de acesso (Grupos › BI — Planos de Manutenção).'],
    ],
  },
  {
    titulo: 'Acessos (grupo de acesso)',
    itens: [
      ['Onde liberar', 'Em Grupos › BI — Planos de Manutenção. Para usar o BI o grupo precisa da Tela e de pelo menos uma aba.'],
      ['Tela e abas', '• Tela (Planos de Manutenção) — abre o BI pelo menu lateral\n• Aba Resultado — Resumo, Tabela e Gráfico\n• Aba Oportunidades — oportunidades de contrato novo e de renovação\n• Aba Contratos — contratos do CRM DAF\n• Aba Veículos Vendidos — vendas do mês anterior\n• Aba Ordens de Serviço — O.S. de Plano de Manutenção'],
      ['Ações (botões)', '• Atualizar — botão [[atualizar]] do topo\n• Importar Arquivo do CRM DAF — engrenagem [[engrenagem]] › Importar arquivo\n• Cadastro de Ações das Oportunidades — engrenagem [[engrenagem]] › Cadastro de ações\n• Editar e Salvar Metas — botão [[editar]] da aba Resultado › Tabela\n• Informar Ação e Descrição nas Oportunidades — lápis [[lapis]] da coluna Ação'],
      ['Sem a ação', 'O botão não aparece (ou fica só para consulta). As lupas de detalhe, filtros, seletores e a busca (chassi, contrato ou cliente) ficam disponíveis para quem vê a aba. O Manual de Operação (botão [[manual]] do topo) fica disponível para todos os usuários do BI. Administradores podem tudo.'],
    ],
  },
]
// Fonte de cada tabela das abas: botão ⓘ no título da tabela e item "Fonte (arquivo)" de cada aba no manual.
export const FONTE_TABELAS = {
  vendidos: [
    '• REL_VEICULOSVENDIDOSPORPERIODO_REPORT',
    '• ROF017_FATURAMENTOPOROS',
    '• PLANO DE MANUTENÇÃO CRM - RPA <ano>',
  ].join('\n'),
  oportunidade: [
    '• REL_VEICULOSVENDIDOSPORPERIODO_REPORT',
    '• PLANO DE MANUTENÇÃO CRM - RPA <ano>',
    '• ROF017_FATURAMENTOPOROS',
  ].join('\n'),
  os: [
    '• ROF001_OSAberta_Excel <ano>',
    '• ROF017_FATURAMENTOPOROS',
  ].join('\n'),
  contratos: [
    '• PLANO DE MANUTENÇÃO CRM - RPA <ano>',
    '• ROF017_FATURAMENTOPOROS',
    '• ROF001_OSAberta_Excel <ano>',
  ].join('\n'),
}

export const MANUAL_ABAS = [
  {
    titulo: 'Resultado',
    itens: [
      ['O que mostra', 'Mês a mês do ano escolhido no cabeçalho (o seletor de meses não vale nesta aba): a meta e o resultado de Contratos novos, Contratos renovados e Potencial de contratos, com o % de cada um. O % fica verde quando bate a meta, amarelo de 80% a 99% da meta e vermelho abaixo de 80%.'],
      ['Visualização (ícones abaixo das abas)', '[[resumo]] Resumo: os indicadores e cards (seções logo abaixo).\n[[tabela]] Tabela: metas e resultados de cada mês (é onde se editam as metas).\n[[grafico]] Gráfico: um gráfico por mês em que você escolhe o indicador (Contratos novos, Contratos renovados ou Potencial de contratos) e se quer ver Quantidade (ex.: vendidos do mês anterior × contratos novos) ou % (com a meta em linha tracejada).'],
      ['Metas', 'Digitadas nesta tabela pelo botão Editar metas. O passo a passo está na seção Como informar as metas.'],
    ],
  },
  {
    titulo: 'Oportunidades',
    itens: [
      ['O que lista', 'As oportunidades do mês anterior ao escolhido no filtro, em dois tipos (coluna Tipo oportunidade): Novo = veículos DAF vendidos no mês anterior; Renovação = contratos que venceram no mês anterior (status Expirado por prazo ou por KM). A coluna Realizado mostra se a oportunidade virou contrato.'],
      ['Fonte (arquivo)', FONTE_TABELAS.oportunidade],
      ['Seletor Tipo oportunidade', 'Filtra a lista: Todos, Novo (veículos vendidos no mês anterior) ou Renovação (contratos que venceram no mês anterior).'],
      ['Seletor Realizado', 'Filtra a lista: Todos, Sim (a oportunidade virou contrato) ou Não (ainda em aberto).'],
      ['Ver todos (sem filtro de data)', 'Mostra as oportunidades de qualquer data: todos os veículos vendidos do relatório e todos os contratos com status Expirado.'],
      ['Lupa (Ver detalhes)', 'Aparece no Realizado Sim. Novo: o contrato fechado depois da venda e as O.S. P04 do chassi. Renovação: em qual novo contrato foi renovado (com o play verde no que deu início) e as O.S. P04 faturadas depois do fim.'],
      ['Ação e Descrição', 'Para cada oportunidade, informe o que está sendo feito: clique no lápis [[lapis]] da coluna Ação, escolha a ação (cadastrada na engrenagem › Cadastro de ações), escreva a descrição e clique em [[salvarSimples]]. A oportunidade fica gravada no banco com a ação e a descrição, e todos os usuários veem a mesma informação, mesmo saindo da tela. Só quem tem a ação Informar Ação e Descrição nas Oportunidades pode alterar; os demais só consultam pela lupa [[lupa]].'],
    ],
  },
  {
    titulo: 'Contratos',
    itens: [
      ['O que lista', 'Todos os contratos de Plano de Manutenção, novos e de renovação, realizados no período do filtro selecionado (pela Data de Criação do contrato no CRM).'],
      ['Fonte (arquivo)', FONTE_TABELAS.contratos],
      ['Cancelado renovado', 'Contrato com status Cancelado continua Cancelado, mas ganha ao lado o botão [[renovado]] quando o chassi teve renovação depois: um contrato criado depois dele que não está cancelado (se o seguinte também foi cancelado, vale o próximo da sequência). O botão abre os contratos seguintes do chassi, com o play verde no que renovou, e as O.S. P04 dele. Aparece também na aba Oportunidades. Com o flag Excluir cancelados marcado, os cancelados não aparecem.'],
      ['Excluir cancelados', 'Vem marcado: esconde os contratos com status Cancelado. Desmarcando, eles voltam para a tabela. Só vale no botão Todos.'],
      ['Ver todos (sem filtro de data)', 'Ignora o filtro Mês/Ano e mostra todos os contratos do arquivo, de qualquer data. Os demais filtros continuam valendo. Só vale no botão Todos.'],
      ['Lupa (Ver detalhes)', 'Aparece na Situação Renovação: mostra o contrato anterior do chassi (o que este contrato renovou) e as O.S. P04 deste contrato.'],
      ['Lupa na coluna Chassi', 'Aparece quando o veículo está no relatório de vendas: mostra a venda do veículo (data, NF, empresa, placa, modelo, novo ou usado e cliente).'],
    ],
  },
  {
    titulo: 'Veículos Vendidos',
    itens: [
      ['O que lista', 'Chassis DAF vendidos no mês anterior ao do filtro Mês/Ano (venda menos devolução).'],
      ['Fonte (arquivo)', FONTE_TABELAS.vendidos],
      ['Ver todos (sem filtro de data)', 'Mostra os veículos vendidos de todas as datas do relatório, em vez de só os do mês anterior.'],
      ['Lupa (Ver detalhes)', 'Aparece quando o veículo tem contrato: mostra as O.S. P04 do chassi depois da venda e os contratos do chassi no CRM.'],
    ],
  },
  {
    titulo: 'Ordens de Serviço',
    itens: [
      ['O que lista', 'As O.S. de Plano de Manutenção (tipo P04) do período do filtro, abertas ou já faturadas.'],
      ['Fonte (arquivo)', FONTE_TABELAS.os],
      ['Ver todos (sem filtro de data)', 'Mostra as O.S. de todas as datas, sem o filtro Mês/Ano.'],
    ],
  },
]
