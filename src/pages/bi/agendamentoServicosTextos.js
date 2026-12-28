// Textos do BI Agendamento de Serviços: objetivo/cálculo do botão ⓘ dos cards e
// indicadores (BiAgendamentoServicos.jsx) e o conteúdo do Manual operacional (BiAgendamentoServicosManual.jsx).
// Mesmo formato de planosManutencaoTextos.js. Ao mudar uma regra do BI, atualizar aqui também (e vice-versa):
// o manual é usado para auditoria — os números do BI têm que poder ser conferidos pelos relatórios descritos.

const ARQ_OS = 'ROF001_OSAberta_Excel <ano>'
const ARQ_AGEND = 'ROF037_AGENDAMENTOSERVICO'
const ARQ_CAMPANHA = 'RCR038_CampanhaCRM_Clientes_Excel'
const ARQ_CONTATO = 'RCR017_LISTAPORDATACONTATOENCERRAMENTO'
// Caiobá Motos (10/12/2026): API do MicroWork, somada à Trucks nas abas Por Data Agendamento e Por Data da O.S.
const ARQ_MW_AGEND = 'API MicroWork — relatório de Agendamentos da Oficina (Motos; cadastro em Fonte de Dados › MicroWork: API - AGENDAMENTOS)'
const ARQ_MW_OS = 'API MicroWork — Relatório Geral de O.S. (Motos)'

// "Regras" e "Colunas utilizadas" do manual. Formato, uma informação por linha:
//   linha terminada em ":"  → subtítulo
//   "• texto"               → item de lista
//   "• Coluna — para quê"   → linha da tabela de colunas (coluna à esquerda, uso à direita)

// ── Aba Passagens ───────────────────────────────────────────────────────────────────────────────────────────
const REGRAS_OS = [
  'Regras das O.S.:',
  '• O filtro Data vale para a data de abertura da O.S. (Data Criacao)',
  '• O.S. com "Cancelada" na Situacao Tipo OS ficam fora; as pendentes de autorização contam',
  '• Cada O.S. conta uma vez (Empresa + OS Numero); o arquivo tem várias linhas por O.S.',
  'Regras das O.S. — Caiobá Motos (MicroWork):',
  '• O filtro Data vale para a data de emissão da O.S. (datahoraemissao)',
  '• O.S. CANCELADA fica fora',
  '• Cada O.S. conta uma vez (empresa + número); o relatório traz uma linha por tipo de O.S.',
].join('\n')
const REGRAS_AGEND = [
  'Regras do agendamento — Trucks:',
  '• O ROF037 é a fonte padrão dos agendamentos da Trucks em todas as abas',
  '• A O.S. vem de agendamento quando está no ROF037: Empresa + OS Numero (ROF001) = EmpresaNome + OSNumero (ROF037)',
  '• O tipo (Ativo × Passivo) vem do mesmo agendamento do ROF037',
  '• A coluna Agendador do ROF001 não é usada (O.S. com Agendador que não está no ROF037 não conta)',
  '• Ativo = tipo Ativo · Passivo = Receptivo, Presencial ou Internet',
  'Regras do agendamento — Caiobá Motos (MicroWork):',
  '• O relatório de agendamentos não traz o número da O.S.: o agendamento que compareceu é ligado à O.S. da mesma empresa e chassi emitida no mesmo dia ou, sem ela, à mais próxima em até 3 dias',
  '• Havendo mais de uma O.S., fica a do mesmo tipo de O.S. do agendamento e, depois, a de maior valor; cada O.S. serve a um agendamento só',
  '• Ativo = ATIVO · Passivo = RECEPTIVO, PASSANTE ou INTERNO',
].join('\n')
const REGRAS_VALOR = [
  'Regras dos valores:',
  '• Soma de todas as linhas de cada O.S. (cada linha traz uma parte dos valores, ex: uma por NF)',
  '• Faturamento Total = Peças + Serviços − Descontos (como vem no relatório)',
  '• Entram as O.S. ainda não faturadas, com o valor atual da O.S.',
  '• Motos (MicroWork): Faturamento Total = valortotal · Peças = itens do tipo Mercadoria · Serviços = Total − Peças (a revisão gratuita entra em Serviços; a cortesia vem com valor zero). O relatório não traz desconto',
].join('\n')
const COL_OS = [
  `${ARQ_OS}:`,
  '• Empresa — empresa (filtro Empresas)',
  '• OS Numero — número da O.S.',
  '• Data Criacao — data de abertura (filtro Data)',
  '• Situacao Tipo OS — tira as "Cancelada"; alerta das pendentes',
  '• Tipo OS Sigla — tipo da O.S. (lista do alerta)',
  '• Consultor Nome — consultor (lista do alerta)',
  `${ARQ_MW_OS}:`,
  '• fantasiaempresa — empresa (filtro Empresas)',
  '• numero — número da O.S.',
  '• datahoraemissao — data de abertura (filtro Data)',
  '• ossituacao — tira as CANCELADA',
  '• ostipo — tipo da O.S.',
  '• chassi — liga com o agendamento',
].join('\n')
const COL_OS_VALOR = [
  `${ARQ_OS}:`,
  '• Produto — Faturamento Peças',
  '• Servico — Faturamento Serviços',
  '• Desconto — descontos (já abatidos do Total)',
  '• Total — Faturamento Total',
  `${ARQ_MW_OS}:`,
  '• valortotal — Faturamento Total',
  '• valortotal com Tipo de item = Mercadoria — Faturamento Peças',
].join('\n')
const COL_AGEND = [
  `${ARQ_AGEND}:`,
  '• EmpresaNome — empresa da O.S.',
  '• OSNumero — número da O.S. gerada pelo agendamento',
  '• AgendamentoTipo — Ativo / Receptivo / Presencial / Internet',
  `${ARQ_MW_AGEND}:`,
  '• fantasiaempresa + chassi + datainiciorecepcao — ligam com a O.S.',
  '• tipodeagendamento — ATIVO / RECEPTIVO / PASSANTE / INTERNO',
].join('\n')


// ── Aba Por Data Agendamento ─────────────────────────────────────────────────────────────────────────────────────
const REGRAS_AGENDA = [
  'Regras dos agendamentos:',
  '• O filtro Data vale para a data do agendamento (DtAgendamento), não para a O.S. nem para o contato',
  '• Fonte: ROF037 (Trucks) e relatório de agendamentos do MicroWork (Motos), somados',
  '• Um agendamento com vários serviços aparece em várias linhas do ROF037 e conta uma vez',
  '• Agendamentos cancelados (status CAN) contam em Agendamentos realizados, Ativos e Passivos (desde 28/12/2026) e têm card próprio',
  '• Ativo = tipo Ativo · Passivo = Receptivo, Presencial ou Internet',
  'Regras dos agendamentos — Caiobá Motos (MicroWork):',
  '• O filtro Data vale para a data da recepção (datainiciorecepcao)',
  '• Cada agendamento conta uma vez (idoficinaagendamento)',
  '• CANCELADO conta em Agendamentos realizados, Ativos e Passivos, e no card Agendamentos cancelados',
  '• Ativo = ATIVO · Passivo = RECEPTIVO, PASSANTE ou INTERNO',
].join('\n')
const REGRAS_DESFECHO = [
  'O que aconteceu com o agendamento:',
  '• Agendamento comparecido: o agendamento tem número de O.S. (OSNumero) no ROF037',
  '• Agendamentos Não comparecidos (No-Show): sem O.S. e status NSW (o cliente não compareceu)',
  '• Agendamento a comparecer: sem O.S. e sem no-show (AGE, CON, RAG: data por vir ou ainda não resolvido)',
  'O que aconteceu com o agendamento — Caiobá Motos (MicroWork):',
  '• Comparecido: situação BAIXADO ou agendamento marcado com "OS" no MicroWork',
  '• Não comparecido (No-Show): situação NÃO COMPARECEU ou REAGENDADO (o cliente não veio na data marcada)',
  '• A comparecer: situação ABERTO, sem O.S.',
].join('\n')
const COL_AGENDA = [
  `${ARQ_AGEND}:`,
  '• EmpresaNome — empresa',
  '• DtAgendamento — data do agendamento (filtro Data)',
  '• AgendamentoTipo — Ativo / Receptivo / Presencial / Internet',
  '• StatusAgendamento — AGE, CON, RAG, FIM, NSW, CAN',
  '• OSNumero — O.S. gerada pelo agendamento',
  '• CodCliente + Chassi — identificam o agendamento (uma vez só)',
  `${ARQ_MW_AGEND}:`,
  '• fantasiaempresa — empresa',
  '• datainiciorecepcao — data do agendamento (filtro Data)',
  '• tipodeagendamento — ATIVO / RECEPTIVO / PASSANTE / INTERNO',
  '• oficinaagendamentosituacao — BAIXADO, NÃO COMPARECEU, REAGENDADO, CANCELADO, ABERTO',
  '• badgesituacao — "OS" = o agendamento virou O.S.',
  '• idoficinaagendamento — identifica o agendamento (uma vez só)',
].join('\n')
const FONTE_AGENDA = ARQ_AGEND

// ── Aba Campanhas ─── (3 relatórios: RCR038 + RCR017 pelo ID do atendimento + ROF037 pelo chassi e cliente)
// Distribuídos por ATENDIMENTO (veículo repetido em outra campanha conta de novo); cada agendamento do ROF037
// conta UMA vez (na 1ª campanha do veículo) — as outras linhas do mesmo veículo ficam como não agendadas.
const REGRAS_CAMPANHA = [
  'Regras da campanha:',
  '• Um arquivo RCR038 por execução de campanha e unidade, ex: "... CGR 20261019.xls"',
  '• A data da campanha vem do nome do arquivo (a planilha não traz data); o filtro Data vale para ela',
  '• Filtro Empresas: pela unidade da campanha — a sigla no nome do arquivo RCR038 (CGR Campo Grande, DOU Dourados, TLG Três Lagoas, CPD Chapadão); as linhas do RCR038 não trazem a empresa. O agendamento conta na unidade da campanha, mesmo se foi feito em outra empresa',
  '• Cada contato gerado (ID_Campanha_Execucao + id_atendimento) conta uma vez; o mesmo veículo em outra campanha conta de novo (ex: as campanhas 165 e 168 de 03/10 são a mesma lista de 63 veículos)',
  '• O agendamento conta UMA vez: se o mesmo veículo está em mais de uma campanha e o agendamento do ROF037 serve para as duas, ele conta só na 1ª campanha (data mais antiga; mesma data, menor número de campanha)',
  '• As outras linhas desse veículo (nas outras campanhas) contam como Não agendados, com o motivo de encerramento delas no RCR017 (ex: S03 ou Agendamento cancelado); na aba Contatos Gerados, a coluna Veículo agendado na mostra a campanha onde o agendamento contou',
  '• Não agendados = Contatos gerados − Contatos agendados',
  '• O Sintético do Dealer.net conta o agendamento em cada atendimento (ex: outubro — 8 no Dealer.net × 5 aqui; os outros 3 atendimentos dos mesmos veículos estão em Não agendados)',
].join('\n')
const REGRAS_AGENDADO = [
  'Regras do agendamento da campanha:',
  '• Agendado: o chassi do contato gerado tem agendamento do tipo Ativo no ROF037, do mesmo cliente (CodCliente = ID_Cliente), criado (AgendamentoHistorico_Data) da data da campanha até 30 dias depois',
  '• Agendamento cancelado (status CAN) não conta',
  '• Não agendado: contato gerado sem agendamento nessas condições',
  '• Ligação pelo chassi e cliente: o ROF037 não traz o ID da campanha nem o atendimento do CRM',
  'Datas usadas no agendamento:',
  '• Início da janela: data da campanha (nome do arquivo RCR038)',
  '• Data comparada: criação do agendamento (AgendamentoHistorico_Data do ROF037), não a data para quando foi agendado (DtAgendamento)',
  '• Fim da janela: 30 dias depois da data da campanha. Depois disso o agendamento não é atribuído à campanha (o Dealer.net também não conta)',
  '• A data de contato do RCR017 não entra: o cliente costuma recusar no contato e ser agendado dias depois por fora do atendimento, e o contato com "Serviços:" nem sempre tem a data da criação do agendamento',
  '• Com essas datas, contando o agendamento em cada atendimento, o número bate com o Agendamento Realizado do Sintético do Dealer.net; o BI conta cada agendamento uma vez (ver Regras da campanha)',
].join('\n')
const REGRAS_CONTATO = [
  'Regras dos não agendados (RCR017):',
  '• Quem agendou vem sempre do ROF037; o RCR017 só explica os NÃO agendados',
  '• Liga pelo ID do atendimento: id_atendimento do RCR038 = Atendimento_Codigo do RCR017',
  '• Contatos encerrados: não agendado cujo atendimento tem motivo de encerramento (MotivoEncerramento), foi dado como venda perdida (Atendimento_MotVendaPerdidaCod preenchido) ou tem o agendamento registrado num contato ativo ("Serviços:" na descrição, meio de contato que não é Receptivo) sem agendamento Ativo no ROF037',
  '• Motivo: um por cliente — o do contato mais recente com motivo; sem MotivoEncerramento e com venda perdida, o motivo é "Venda perdida - <nome do motivo>" (o RCR017 só traz o código; o nome vem do cadastro de Motivos de Venda Perdida do Dealer.net: 8 Duplicidade de atendimento, 9 Outros, 12 Falta estoque, 124 Encerrado sem contato, 125 B3 - Cliente não compareceu, 141 Liberado produto para venda, 161 Teste de sistema; código sem nome cadastrado aparece como "Venda perdida - cód. X")',
  '• Contatos a realizar: não agendado sem motivo e sem venda perdida — o atendimento não aparece no RCR017 (sem contato) ou aparece sem resultado (já contatado, ex: retorno programado, contato receptivo)',
].join('\n')
const COL_CONTATO = [
  `${ARQ_CONTATO}:`,
  '• Atendimento_Codigo — liga com o id_atendimento da campanha',
  '• MotivoEncerramento — motivo do encerramento do contato',
  '• Atendimento_MotVendaPerdidaCod — código da venda perdida; preenchido = atendimento encerrado',
  '• AtendimentoContato_Descricao — "Serviços:" = agendamento registrado no contato',
  '• MeioContato_Descricao — tira o contato Receptivo',
].join('\n')
const REGRAS_SITUACAO = [
  'O que aconteceu com o agendamento (ROF037):',
  '• Agendamentos comparecidos: o agendamento tem número de O.S. (OSNumero) ou status FIM',
  '• Agendamentos não comparecidos (No-show): status NSW (agendou e não compareceu)',
  '• Agendamentos a comparecer: AGE, CON ou RAG, ainda sem O.S.',
].join('\n')
const COL_CAMPANHA = [
  `${ARQ_CAMPANHA}:`,
  '• (nome do arquivo) — data da campanha',
  '• ID_Campanha_Execucao — número da campanha',
  '• ID_Cliente — cliente; liga com o CodCliente do ROF037',
  '• id_atendimento — atendimento da campanha; liga com o RCR017',
  '• Chassi — liga com o ROF037',
].join('\n')
const COL_AGEND_CAMPANHA = [
  `${ARQ_AGEND}:`,
  '• Chassi — liga com o chassi da campanha',
  '• CodCliente — tem que ser o mesmo cliente da campanha',
  '• AgendamentoTipo — só Ativo',
  '• AgendamentoHistorico_Data — data em que o agendamento foi criado',
  '• StatusAgendamento — AGE, CON, RAG, FIM, NSW, CAN',
  '• OSNumero — O.S. gerada pelo agendamento',
].join('\n')
const META = 'Meta: definida mês a mês na engrenagem (⚙) › Metas dos indicadores — a do mês do filtro Data (vários meses = média das metas dos meses) aparece no velocímetro (padrão 80%). Cor pelo atingimento da meta: abaixo de 80% vermelho, de 80% a 99% amarelo, 100% ou mais verde.'
const META_MENOR = (meta) => `Meta: definida mês a mês na engrenagem (⚙) › Metas dos indicadores — a do mês do filtro Data (vários meses = média das metas dos meses) aparece no velocímetro (padrão ${meta}%); quanto menor, melhor: atingimento = meta ÷ valor. Abaixo de 80% de atingimento vermelho, de 80% a 99% amarelo, 100% ou mais verde.`

export const INFO = {
  // Aba Passagens
  gaugeAgendamentoOs: {
    objetivo: 'Medir quanto das O.S. abertas no período vieram de agendamento.',
    fonte: `${ARQ_OS}\n${ARQ_AGEND}`,
    calculo: `O.S. com agendamento ÷ Quant. O.S. por data de abertura × 100. Conciliação: cada O.S. do ROF001 (Empresa + OS Numero, aberta no período, sem "Cancelada") é procurada no ROF037 pela EmpresaNome + OSNumero; se existir, é O.S. com agendamento.\n${META}`,
    filtros: `${REGRAS_OS}\n${REGRAS_AGEND}`,
    colunas: `${COL_OS}\n${COL_AGEND}`,
  },
  gaugeAtivo: {
    objetivo: 'Medir quanto das O.S. com agendamento do período vieram de agendamento ativo (a equipe procurou o cliente).',
    fonte: `${ARQ_OS}\n${ARQ_AGEND}`,
    calculo: `Agendamentos ativos ÷ O.S. com agendamento × 100. Conciliação: O.S. do ROF001 encontrada no ROF037 (Empresa + OS Numero = EmpresaNome + OSNumero) com AgendamentoTipo = Ativo.\n${META}`,
    filtros: `${REGRAS_OS}\n${REGRAS_AGEND}`,
    colunas: `${COL_OS}\n${COL_AGEND}`,
  },
  gaugePassivo: {
    objetivo: 'Medir quanto das O.S. com agendamento do período vieram de agendamento passivo (o cliente procurou).',
    fonte: `${ARQ_OS}\n${ARQ_AGEND}`,
    calculo: `Agendamentos passivos ÷ O.S. com agendamento × 100. Conciliação: O.S. do ROF001 encontrada no ROF037 (Empresa + OS Numero = EmpresaNome + OSNumero) com AgendamentoTipo = Receptivo, Presencial ou Internet.\n${META}`,
    filtros: `${REGRAS_OS}\n${REGRAS_AGEND}`,
    colunas: `${COL_OS}\n${COL_AGEND}`,
  },
  osAbertura: {
    objetivo: 'Mostrar quantas O.S. (passagens) foram abertas no período.',
    fonte: ARQ_OS,
    calculo: 'O.S. do ROF001 com Data Criacao no período, cada uma contada uma vez por Empresa + OS Numero (o arquivo tem várias linhas por O.S.). Ficam fora as com Situacao Tipo OS "Cancelada"; as pendentes de autorização contam (alerta ⚠). Filtro Empresas pela coluna Empresa.',
    filtros: REGRAS_OS,
    colunas: COL_OS,
  },
  osAgendamento: {
    objetivo: 'Mostrar quantas das O.S. abertas no período vieram de agendamento.',
    fonte: `${ARQ_OS}\n${ARQ_AGEND}`,
    calculo: 'Das O.S. do card Quant. O.S. por data de abertura, conta as que existem no ROF037: Empresa + OS Numero (ROF001) = EmpresaNome + OSNumero (ROF037). O.S. que não está no ROF037 não conta, mesmo com a coluna Agendador preenchida no ROF001.',
    filtros: `${REGRAS_OS}\n${REGRAS_AGEND}`,
    colunas: `${COL_OS}\n${COL_AGEND}`,
  },
  agAtivos: {
    objetivo: 'Mostrar quantas O.S. com agendamento vieram de agendamento ativo.',
    fonte: `${ARQ_OS}\n${ARQ_AGEND}`,
    calculo: 'Das O.S. com agendamento, as que no ROF037 (mesma EmpresaNome + OSNumero) têm AgendamentoTipo = Ativo.',
    filtros: `${REGRAS_OS}\n${REGRAS_AGEND}`,
    colunas: `${COL_OS}\n${COL_AGEND}`,
  },
  agPassivos: {
    objetivo: 'Mostrar quantas O.S. com agendamento vieram de agendamento passivo.',
    fonte: `${ARQ_OS}\n${ARQ_AGEND}`,
    calculo: 'Das O.S. com agendamento, as que no ROF037 (mesma EmpresaNome + OSNumero) têm AgendamentoTipo = Receptivo, Presencial ou Internet.',
    filtros: `${REGRAS_OS}\n${REGRAS_AGEND}`,
    colunas: `${COL_OS}\n${COL_AGEND}`,
  },
  osCanceladas: {
    objetivo: 'Mostrar quantas O.S. abertas no período foram canceladas (ficam fora de Quant. O.S., das taxas e do faturamento).',
    fonte: ARQ_OS,
    calculo: 'O.S. do ROF001 com Data Criacao no período e Situacao Tipo OS "Cancelada", cada uma contada uma vez por Empresa + OS Numero. São as mesmas do filtro Canceladas da Consulta de O.S. Filtro Empresas pela coluna Empresa.',
    filtros: REGRAS_OS,
    colunas: COL_OS,
  },
  osAgNaoLigado: {
    objetivo: 'Mostrar quantas O.S. foram abertas para veículos que estavam no agendamento, mas não foram abertas pelo agendamento.',
    fonte: `${ARQ_OS}
${ARQ_AGEND}`,
    calculo: 'Das O.S. do card Quant. O.S. por data de abertura, as que NÃO estão no ROF037 (Empresa + OS Numero = EmpresaNome + OSNumero), mas cujo veículo (Veiculo Chassi do ROF001 = Chassi do ROF037) tinha agendamento no ROF037, sem CAN, perto da abertura: (1) 2ª O.S. da mesma visita — no mesmo dia, o agendamento abriu outra O.S.; (2) agendamento marcado para o mesmo dia, sem ligação com esta O.S.; (3) agendamento sem O.S. (no-show ou em aberto) marcado nos 30 dias antes, e o veículo veio depois sem agendar. Na Consulta de O.S., o filtro Estava no agendamento, não aberta por ele mostra cada uma e o caso.',
    filtros: `${REGRAS_OS}
${REGRAS_AGEND}`,
    colunas: `${COL_OS}
${COL_AGEND}`,
  },
  gaugeAgNaoLigado: {
    objetivo: 'Medir quanto das O.S. abertas no período eram de veículos que estavam no agendamento mas não foram abertas por ele.',
    fonte: `${ARQ_OS}
${ARQ_AGEND}`,
    calculo: `O.S. estava no agendamento, não aberta por ele ÷ Quant. O.S. por data de abertura × 100.
${META_MENOR(10)}`,
    filtros: `${REGRAS_OS}
${REGRAS_AGEND}`,
    colunas: `${COL_OS}
${COL_AGEND}`,
  },
  conversaoTotal: {
    objetivo: 'Mostrar quanto faturaram as O.S. que vieram de agendamento.',
    fonte: `${ARQ_OS}\n${ARQ_AGEND}`,
    calculo: 'Pega as O.S. do card O.S. com agendamento e soma no ROF001 todas as linhas de cada O.S. (uma O.S. pode ter várias linhas, ex: uma por NF): Peças = Produto, Serviços = Servico, Faturamento Total = Total (já com o Desconto). Ticket médio = Faturamento Total ÷ quantidade do card O.S. com agendamento.',
    filtros: `${REGRAS_OS}\n${REGRAS_AGEND}\n${REGRAS_VALOR}`,
    colunas: `${COL_OS_VALOR}\n${COL_AGEND}`,
  },
  conversaoAtivos: {
    objetivo: 'Mostrar quanto faturaram as O.S. que vieram de agendamento ativo.',
    fonte: `${ARQ_OS}\n${ARQ_AGEND}`,
    calculo: 'Mesmo cálculo da Conversão — Total, só com as O.S. que no ROF037 têm AgendamentoTipo = Ativo. Ticket médio = Faturamento Total ÷ quantidade do card Agendamentos ativos.',
    filtros: `${REGRAS_OS}\n${REGRAS_AGEND}\n${REGRAS_VALOR}`,
    colunas: `${COL_OS_VALOR}\n${COL_AGEND}`,
  },
  conversaoPassivos: {
    objetivo: 'Mostrar quanto faturaram as O.S. que vieram de agendamento passivo.',
    fonte: `${ARQ_OS}\n${ARQ_AGEND}`,
    calculo: 'Mesmo cálculo da Conversão — Total, só com as O.S. que no ROF037 têm AgendamentoTipo = Receptivo, Presencial ou Internet. Ticket médio = Faturamento Total ÷ quantidade do card Agendamentos passivos.',
    filtros: `${REGRAS_OS}\n${REGRAS_AGEND}\n${REGRAS_VALOR}`,
    colunas: `${COL_OS_VALOR}\n${COL_AGEND}`,
  },

  // Aba Por Data Agendamento
  agTaxaConversao: {
    objetivo: 'Medir quanto dos agendamentos marcados para o período virou O.S.',
    origem: 'Card Agendamentos comparecidos ÷ card Agendamentos realizados.',
    calculo: `Agendamentos comparecidos ÷ Agendamentos realizados × 100. Os dois saem do ROF037: realizado = agendamento com DtAgendamento no período, inclusive os cancelados (CAN); comparecido = esse agendamento tem OSNumero.\n${META}`,
    filtros: `${REGRAS_AGENDA}\n${REGRAS_DESFECHO}`,
    colunas: COL_AGENDA,
  },
  agTaxaConversaoAtivo: {
    objetivo: 'Medir quanto dos agendamentos realizados no período foram ativos (feitos pela agenda, ligando para o cliente).',
    origem: 'Card Agendamentos ativos ÷ card Agendamentos realizados.',
    calculo: `Agendamentos ativos ÷ Agendamentos realizados × 100. Os dois saem do ROF037: realizado = agendamento com DtAgendamento no período, inclusive os cancelados (CAN); ativo = esse agendamento com AgendamentoTipo = Ativo.\n${META}`,
    filtros: `${REGRAS_AGENDA}\n${REGRAS_DESFECHO}`,
    colunas: COL_AGENDA,
  },
  agTaxaConversaoPassivo: {
    objetivo: 'Medir quanto dos agendamentos realizados no período foram passivos (o cliente procurou: telefone, presencial ou internet).',
    origem: 'Card Agendamentos passivos ÷ card Agendamentos realizados.',
    calculo: `Agendamentos passivos ÷ Agendamentos realizados × 100. Os dois saem do ROF037: realizado = agendamento com DtAgendamento no período, inclusive os cancelados (CAN); passivo = esse agendamento com AgendamentoTipo = Receptivo, Presencial ou Internet.\n${META}`,
    filtros: `${REGRAS_AGENDA}\n${REGRAS_DESFECHO}`,
    colunas: COL_AGENDA,
  },
  agTaxaNoShow: {
    objetivo: 'Medir quanto dos agendamentos marcados para o período o cliente não compareceu.',
    origem: 'Card Agendamentos Não comparecidos (No-Show) ÷ card Agendamentos realizados.',
    calculo: `Agendamentos Não comparecidos (No-Show) ÷ Agendamentos realizados × 100. No-show = agendamento do ROF037 sem OSNumero e com StatusAgendamento = NSW.\n${META_MENOR(15)}`,
    filtros: `${REGRAS_AGENDA}\n${REGRAS_DESFECHO}`,
    colunas: COL_AGENDA,
  },
  agTotal: {
    objetivo: 'Mostrar quantos agendamentos estavam marcados para o período.',
    fonte: FONTE_AGENDA,
    calculo: 'Linhas do ROF037 com DtAgendamento no período e StatusAgendamento FIM (atendido), NSW (no-show), AGE/CON/RAG (a comparecer) ou CAN (cancelado) — todos os agendamentos do período, como no relatório. Diferente do ROF026 e do RCR014, que não trazem os no-shows. O ROF037 repete o agendamento em uma linha por serviço: cada agendamento conta uma vez por EmpresaNome + CodCliente + data/hora do agendamento + Chassi. Filtro Empresas pela EmpresaNome.',
    filtros: REGRAS_AGENDA,
    colunas: COL_AGENDA,
  },
  agAtivosAgenda: {
    objetivo: 'Mostrar quantos dos agendamentos do período foram ativos (a equipe procurou o cliente).',
    fonte: FONTE_AGENDA,
    calculo: 'Dos Agendamentos realizados (ROF037), os com AgendamentoTipo = Ativo.',
    filtros: REGRAS_AGENDA,
    colunas: COL_AGENDA,
  },
  agPassivosAgenda: {
    objetivo: 'Mostrar quantos dos agendamentos do período foram passivos (o cliente procurou).',
    fonte: FONTE_AGENDA,
    calculo: 'Dos Agendamentos realizados (ROF037), os com AgendamentoTipo = Receptivo, Presencial ou Internet.',
    filtros: REGRAS_AGENDA,
    colunas: COL_AGENDA,
  },
  agVirouOs: {
    objetivo: 'Mostrar quantos agendamentos do período tiveram o cliente comparecendo (viraram O.S.).',
    fonte: FONTE_AGENDA,
    calculo: 'Dos Agendamentos realizados, os que têm OSNumero preenchido no ROF037 (o cliente compareceu e a O.S. foi aberta).',
    filtros: `${REGRAS_AGENDA}\n${REGRAS_DESFECHO}`,
    colunas: COL_AGENDA,
  },
  agNoShow: {
    objetivo: 'Mostrar quantos agendamentos do período o cliente não compareceu.',
    fonte: FONTE_AGENDA,
    calculo: 'Dos Agendamentos realizados, os sem OSNumero e com StatusAgendamento = NSW no ROF037.',
    filtros: `${REGRAS_AGENDA}\n${REGRAS_DESFECHO}`,
    colunas: COL_AGENDA,
  },
  agCancelados: {
    objetivo: 'Mostrar quantos dos agendamentos do período foram cancelados (eles estão dentro de Agendamentos realizados).',
    fonte: FONTE_AGENDA,
    calculo: 'Linhas do ROF037 com DtAgendamento no período e StatusAgendamento = CAN, um agendamento por EmpresaNome + CodCliente + data/hora do agendamento + Chassi. Comparecidos + a comparecer + Não comparecidos (No-Show) + cancelados = Agendamentos realizados. São os mesmos do filtro Cancelados da Consulta de agendamentos.',
    filtros: REGRAS_AGENDA,
    colunas: COL_AGENDA,
  },
  agAExecutar: {
    objetivo: 'Mostrar quantos agendamentos do período ainda não tiveram desfecho.',
    fonte: FONTE_AGENDA,
    calculo: 'Dos Agendamentos realizados, os sem OSNumero e sem NSW (StatusAgendamento AGE, CON ou RAG: data ainda por vir ou sem desfecho).',
    filtros: `${REGRAS_AGENDA}\n${REGRAS_DESFECHO}`,
    colunas: COL_AGENDA,
  },
  agConversaoTotal: {
    objetivo: 'Mostrar quanto faturaram as O.S. geradas pelos agendamentos do período.',
    fonte: `${FONTE_AGENDA}\n${ARQ_OS}`,
    calculo: 'Pega os Agendamentos comparecidos e procura a O.S. de cada um no ROF001: EmpresaNome + OSNumero (ROF037) = Empresa + OS Numero (ROF001). Soma todas as linhas de cada O.S., cada O.S. uma vez: Peças = Produto, Serviços = Servico, Faturamento Total = Total. Ticket médio = Faturamento Total ÷ número dessas O.S.',
    filtros: `${REGRAS_AGENDA}\n${REGRAS_DESFECHO}\n${REGRAS_VALOR}`,
    colunas: `${COL_AGENDA}\n${COL_OS_VALOR}`,
  },
  agConversaoAtivos: {
    objetivo: 'Mostrar quanto faturaram as O.S. geradas pelos agendamentos ativos do período.',
    fonte: `${FONTE_AGENDA}\n${ARQ_OS}`,
    calculo: 'Mesmo cálculo da Conversão — Total, só com os agendamentos comparecidos com AgendamentoTipo = Ativo. Ticket médio = Faturamento Total ÷ número dessas O.S.',
    filtros: `${REGRAS_AGENDA}\n${REGRAS_DESFECHO}\n${REGRAS_VALOR}`,
    colunas: `${COL_AGENDA}\n${COL_OS_VALOR}`,
  },
  agConversaoPassivos: {
    objetivo: 'Mostrar quanto faturaram as O.S. geradas pelos agendamentos passivos do período.',
    fonte: `${FONTE_AGENDA}\n${ARQ_OS}`,
    calculo: 'Mesmo cálculo da Conversão — Total, só com os agendamentos comparecidos com AgendamentoTipo = Receptivo, Presencial ou Internet. Ticket médio = Faturamento Total ÷ número dessas O.S.',
    filtros: `${REGRAS_AGENDA}\n${REGRAS_DESFECHO}\n${REGRAS_VALOR}`,
    colunas: `${COL_AGENDA}\n${COL_OS_VALOR}`,
  },

  // Aba Campanhas
  taxaAgendamento: {
    objetivo: 'Medir quanto dos contatos gerados nas campanhas virou agendamento.',
    fonte: `${ARQ_CAMPANHA}\n${ARQ_AGEND}`,
    calculo: `Contatos agendados ÷ Contatos gerados × 100. Contatos gerados = linhas do RCR038 (campanha + atendimento); Contatos agendados = contatos ligados a um agendamento Ativo do ROF037 pelo Chassi + cliente (ID_Cliente = CodCliente), criado até 30 dias após a campanha, sem CAN — cada agendamento contado uma vez.\n${META}`,
    filtros: `${REGRAS_CAMPANHA}\n${REGRAS_AGENDADO}`,
    colunas: `${COL_CAMPANHA}\n${COL_AGEND_CAMPANHA}`,
  },
  taxaEncerrados: {
    objetivo: 'Medir quanto dos contatos gerados nas campanhas já foi trabalhado e encerrado sem agendamento.',
    fonte: `${ARQ_CAMPANHA}\n${ARQ_AGEND}\n${ARQ_CONTATO}`,
    calculo: `Contatos encerrados ÷ Contatos gerados × 100. Contatos encerrados = contatos não agendados (ROF037) cujo atendimento tem, no RCR017, motivo de encerramento, venda perdida ou um contato ativo com "Serviços:" — o mesmo número do card Contatos encerrados.\n${META}`,
    filtros: `${REGRAS_CAMPANHA}\n${REGRAS_AGENDADO}\n${REGRAS_CONTATO}`,
    colunas: `${COL_CAMPANHA}\n${COL_AGEND_CAMPANHA}\n${COL_CONTATO}`,
  },
  taxaConversao: {
    objetivo: 'Medir quanto dos agendamentos das campanhas compareceu (abriu O.S.).',
    fonte: `${ARQ_CAMPANHA}\n${ARQ_AGEND}`,
    calculo: `Agendamentos comparecidos ÷ Contatos agendados × 100. Comparecido = o agendamento do ROF037 ligado ao contato tem OSNumero ou StatusAgendamento = FIM.\n${META}`,
    filtros: `${REGRAS_CAMPANHA}\n${REGRAS_AGENDADO}\n${REGRAS_SITUACAO}`,
    colunas: `${COL_CAMPANHA}\n${COL_AGEND_CAMPANHA}`,
  },
  taxaNoShow: {
    objetivo: 'Medir quanto dos agendados das campanhas não compareceu.',
    fonte: `${ARQ_CAMPANHA}\n${ARQ_AGEND}`,
    calculo: `Agendamentos não comparecidos (No-show) ÷ Contatos agendados × 100. No-show = o agendamento do ROF037 ligado ao contato está com StatusAgendamento = NSW.\n${META_MENOR(15)}`,
    filtros: `${REGRAS_CAMPANHA}\n${REGRAS_AGENDADO}\n${REGRAS_SITUACAO}`,
    colunas: `${COL_CAMPANHA}\n${COL_AGEND_CAMPANHA}`,
  },
  campanhas: {
    objetivo: 'Mostrar quantas campanhas de ativação foram executadas no período.',
    fonte: ARQ_CAMPANHA,
    calculo: 'Números distintos de ID_Campanha_Execucao nos arquivos RCR038 cuja data (no nome do arquivo, ex: "... CGR 20261019.xls" = 19/10/2026) está no período.',
    filtros: REGRAS_CAMPANHA,
    colunas: COL_CAMPANHA,
  },
  contatos: {
    objetivo: 'Mostrar quantos contatos as campanhas geraram.',
    fonte: ARQ_CAMPANHA,
    calculo: 'Linhas do RCR038 dos arquivos com data da campanha no período, cada uma contada uma vez por ID_Campanha_Execucao + id_atendimento (se a mesma campanha foi salva em dois arquivos, a linha repetida é ignorada). O mesmo veículo em outra campanha conta de novo.',
    filtros: REGRAS_CAMPANHA,
    colunas: COL_CAMPANHA,
  },
  agendados: {
    objetivo: 'Mostrar quantos agendamentos as campanhas geraram, sem duplicar.',
    fonte: `${ARQ_CAMPANHA}\n${ARQ_AGEND}`,
    calculo: 'Para cada contato gerado (RCR038), procura no ROF037 um agendamento com: mesmo Chassi; CodCliente = ID_Cliente; AgendamentoTipo = Ativo; StatusAgendamento diferente de CAN; AgendamentoHistorico_Data (criação) entre a data da campanha e 30 dias depois. Achou = contato agendado. O mesmo agendamento conta uma vez: fica no contato da 1ª campanha do veículo; os outros contatos do mesmo veículo vão para Contatos encerrados ou Contatos a realizar.',
    filtros: `${REGRAS_CAMPANHA}\n${REGRAS_AGENDADO}`,
    colunas: `${COL_CAMPANHA}\n${COL_AGEND_CAMPANHA}`,
  },
  encerrados: {
    objetivo: 'Mostrar quantos não agendados já foram trabalhados e não agendaram — e por quê.',
    fonte: `${ARQ_CAMPANHA}\n${ARQ_AGEND}\n${ARQ_CONTATO}`,
    calculo: 'Contatos gerados não agendados (ROF037) cujo atendimento, no RCR017 (id_atendimento do RCR038 = Atendimento_Codigo), tem MotivoEncerramento preenchido, Atendimento_MotVendaPerdidaCod preenchido (venda perdida) — ou um contato ativo com "Serviços:" na descrição. O motivo de cada um está no quadro Motivo de Encerramento.',
    filtros: `${REGRAS_CAMPANHA}\n${REGRAS_AGENDADO}\n${REGRAS_CONTATO}`,
    colunas: `${COL_CAMPANHA}\n${COL_AGEND_CAMPANHA}\n${COL_CONTATO}`,
  },
  faltaContatar: {
    objetivo: 'Mostrar quantos não agendados ainda precisam de contato para agendar.',
    fonte: `${ARQ_CAMPANHA}\n${ARQ_AGEND}\n${ARQ_CONTATO}`,
    calculo: 'Contatos gerados não agendados (ROF037) e sem motivo de encerramento nem venda perdida no RCR017: o id_atendimento não aparece no RCR017 (sem contato) ou aparece só com contato sem resultado (na aba Contatos Gerados, filtro Contato a realizar, a coluna Contato (RCR017) separa os dois casos). Contatos gerados = Contatos agendados + Contatos encerrados + Contatos a realizar.',
    filtros: `${REGRAS_CAMPANHA}\n${REGRAS_AGENDADO}\n${REGRAS_CONTATO}`,
    colunas: `${COL_CAMPANHA}\n${COL_AGEND_CAMPANHA}\n${COL_CONTATO}`,
  },
  motivos: {
    objetivo: 'Mostrar por que os clientes das campanhas não agendaram.',
    fonte: `${ARQ_CAMPANHA}\n${ARQ_AGEND}\n${ARQ_CONTATO}`,
    calculo: 'Os clientes do card Contatos encerrados, um por cliente, pelo MotivoEncerramento do contato mais recente no RCR017; o total é igual ao card. "Venda perdida - <motivo>" = atendimento dado como venda perdida no Dealer.net, sem MotivoEncerramento (o RCR017 só traz o código, em Atendimento_MotVendaPerdidaCod; o nome vem do cadastro de Motivos de Venda Perdida do Dealer.net — ex: 124 Encerrado sem contato). "Agendamento no CRM sem Ativo no ROF037" = o contato registrou agendamento ("Serviços:"), mas não há agendamento Ativo no ROF037 dentro da regra. Quem agendou depois de recusar (ROF037) fica fora: conta em Contatos agendados. % = quantidade ÷ total do quadro.',
    filtros: `${REGRAS_CAMPANHA}\n${REGRAS_AGENDADO}\n${REGRAS_CONTATO}`,
    colunas: `${COL_CAMPANHA}\n${COL_AGEND_CAMPANHA}\n${COL_CONTATO}`,
  },
  quadroAgendados: {
    objetivo: 'Mostrar o que aconteceu com os contatos agendados das campanhas: compareceram, ainda vão comparecer ou não compareceram.',
    fonte: `${ARQ_CAMPANHA}\n${ARQ_AGEND}`,
    calculo: 'Contatos agendados por situação do agendamento no ROF037 — Agendamentos comparecidos: tem número de O.S. (ou status FIM) · Agendamentos a comparecer: AGE, CON ou RAG, ainda sem O.S. · Agendamentos não comparecidos (No-show): status NSW. O total é igual ao card Contatos agendados; % = quantidade ÷ total do quadro.',
    filtros: `${REGRAS_CAMPANHA}\n${REGRAS_AGENDADO}\n${REGRAS_SITUACAO}`,
    colunas: `${COL_CAMPANHA}\n${COL_AGEND_CAMPANHA}`,
  },

  // Aba Visão Período
  evolucaoTaxa: {
    objetivo: 'Mostrar a evolução mês a mês da taxa de agendamento.',
    fonte: 'Ainda sem fonte de dados.',
    calculo: 'Ainda não calculado (mostra "Sem fonte de dados ainda").',
    filtros: '',
    colunas: '',
  },
  evolucaoFaturamento: {
    objetivo: 'Mostrar a evolução mês a mês do faturamento convertido.',
    fonte: 'Ainda sem fonte de dados.',
    calculo: 'Ainda não calculado (mostra "Sem fonte de dados ainda").',
    filtros: '',
    colunas: '',
  },
}

// Caiobá Motos (MicroWork): complemento do cálculo e da fonte, no ⓘ e no manual, dos números das abas Por Data
// Agendamento e Por Data da O.S. (os textos acima descrevem a conta da Trucks; os dois são somados).
const MW_LIGA = 'O.S. da mesma empresa e chassi do agendamento que compareceu, emitida no mesmo dia ou em até 3 dias'
const MOTOS = {
  gaugeAgendamentoOs: `O.S. ligadas a agendamento (${MW_LIGA}) e O.S. emitidas no período, sem CANCELADA.`,
  gaugeAtivo: 'O.S. ligadas a agendamento ATIVO.',
  gaugePassivo: 'O.S. ligadas a agendamento RECEPTIVO, PASSANTE ou INTERNO.',
  osAbertura: 'O.S. do Relatório Geral de O.S. com datahoraemissao no período, uma vez por empresa + número, sem CANCELADA.',
  osAgendamento: `${MW_LIGA}.`,
  agAtivos: 'O.S. ligadas a agendamento ATIVO.',
  agPassivos: 'O.S. ligadas a agendamento RECEPTIVO, PASSANTE ou INTERNO.',
  osCanceladas: 'O.S. do Relatório Geral de O.S. com datahoraemissao no período e situação CANCELADA (todas as linhas da O.S.), uma vez por empresa + número.',
  osAgNaoLigado: 'Mesmos três casos, pelo chassi, com os agendamentos do MicroWork (sem CANCELADO).',
  gaugeAgNaoLigado: 'Mesmos três casos, pelo chassi, com os agendamentos do MicroWork.',
  conversaoTotal: 'Total = valortotal; Peças = itens Mercadoria; Serviços = Total − Peças.',
  conversaoAtivos: 'O.S. ligadas a agendamento ATIVO, com os mesmos valores da Conversão — Total.',
  conversaoPassivos: 'O.S. ligadas a agendamento RECEPTIVO, PASSANTE ou INTERNO, com os mesmos valores da Conversão — Total.',
  agTaxaConversao: 'Comparecido = situação BAIXADO ou marcado com "OS".',
  agTaxaConversaoAtivo: 'Ativo = tipo ATIVO.',
  agTaxaConversaoPassivo: 'Passivo = tipo RECEPTIVO, PASSANTE ou INTERNO.',
  agTaxaNoShow: 'No-show = situação NÃO COMPARECEU ou REAGENDADO.',
  agTotal: 'Agendamentos com datainiciorecepcao no período, um por idoficinaagendamento, inclusive CANCELADO (o mesmo total do relatório).',
  agAtivosAgenda: 'Os de tipo ATIVO.',
  agPassivosAgenda: 'Os de tipo RECEPTIVO, PASSANTE ou INTERNO.',
  agVirouOs: 'Situação BAIXADO ou marcado com "OS" no MicroWork.',
  agNoShow: 'Situação NÃO COMPARECEU ou REAGENDADO (o cliente não veio na data marcada).',
  agAExecutar: 'Situação ABERTO, ainda sem O.S.',
  agCancelados: 'Situação CANCELADO, um por idoficinaagendamento.',
  agConversaoTotal: `${MW_LIGA}. Total = valortotal; Peças = itens Mercadoria; Serviços = Total − Peças. Agendamento que compareceu sem O.S. encontrada conta como comparecido, mas fica sem valor.`,
  agConversaoAtivos: 'Só os agendamentos ATIVO que compareceram.',
  agConversaoPassivos: 'Só os agendamentos RECEPTIVO, PASSANTE ou INTERNO que compareceram.',
}
Object.entries(MOTOS).forEach(([k, texto]) => {
  const info = INFO[k]
  info.calculo += `\nCaiobá Motos (MicroWork), somada à Trucks: ${texto}`
  if (info.fonte) {
    info.fonte += (info.fonte.includes(ARQ_AGEND) ? `\n${ARQ_MW_AGEND}` : '') + (info.fonte.includes(ARQ_OS) ? `\n${ARQ_MW_OS}` : '')
  }
})

// ── Botão ⓘ do BI (24/12/2026, pedido do usuário) ───────────────────────────────────────────────────────────
// Versão curta dos textos acima, no formato de components/ConteudoInfo.jsx: fórmula, fonte, base de cálculo (colunas) e
// o que entra/não entra. Indicadores, quadros e gráficos dizem só de quais cards vêm os valores. O detalhe fica no
// manual: mudou uma regra, mude aqui e em INFO.
const T_OS = 'Trucks: ROF001_OSAberta_Excel <ano>'
const T_AG = 'Trucks: ROF037_AGENDAMENTOSERVICO'
const M_OS = 'Motos: Relatório Geral de O.S. (MicroWork)'
const M_AG = 'Motos: Agendamentos da Oficina (MicroWork)'
const FONTE_BI_OS = `${T_OS}\n${M_OS}`
const FONTE_BI_AG = `${T_AG}\n${M_AG}`
const FONTE_BI_OS_AG = `${T_OS}\n${T_AG}\n${M_OS}\n${M_AG}`
const bloco = (nome, ...linhas) => [nome, ...linhas.map(([c, d]) => `• ${c} — ${d}`)].join('\n')
const juntar = (...blocos) => blocos.join('\n')

// O.S. (aba Por Data da O.S.)
const L_OS_T = [['Empresa', 'empresa da O.S.'], ['OS Numero', 'número da O.S.'], ['Data Criacao', 'data em que a O.S. foi aberta'], ['Situacao Tipo OS', 'situação da O.S.']]
const L_OS_M = [['fantasiaempresa', 'empresa da O.S.'], ['numero', 'número da O.S.'], ['datahoraemissao', 'data em que a O.S. foi aberta'], ['ossituacao', 'situação da O.S.']]
const L_LIGA_T = [['EmpresaNome', 'empresa do agendamento'], ['OSNumero', 'número da O.S. aberta pelo agendamento']]
const L_LIGA_M = [['fantasiaempresa', 'empresa do agendamento'], ['chassi', 'chassi do veículo agendado'], ['datainiciorecepcao', 'data do agendamento']]
const L_TIPO_T = [['AgendamentoTipo', 'tipo do agendamento']]
const L_TIPO_M = [['tipodeagendamento', 'tipo do agendamento']]
const L_CHASSI_M = [['chassi', 'chassi do veículo']]
const COL_BI_OS = juntar(bloco(T_OS, ...L_OS_T), bloco(M_OS, ...L_OS_M))
const COL_BI_OS_AG = juntar(bloco(T_OS, ...L_OS_T), bloco(T_AG, ...L_LIGA_T), bloco(M_OS, ...L_OS_M, ...L_CHASSI_M), bloco(M_AG, ...L_LIGA_M))
const COL_BI_OS_TIPO = juntar(bloco(T_OS, ...L_OS_T), bloco(T_AG, ...L_LIGA_T, ...L_TIPO_T), bloco(M_OS, ...L_OS_M, ...L_CHASSI_M), bloco(M_AG, ...L_LIGA_M, ...L_TIPO_M))
const FORA_OS = ['O.S. canceladas']
const DENTRO_PEND = 'O.S. pendentes de autorização de cancelamento ou de encerramento'
const FORA_OS_AG = ['O.S. canceladas', 'Trucks: O.S. com o Agendador preenchido, mas que não está no relatório de agendamentos']
const FILTRO_OS_AG = { fora: FORA_OS_AG, dentro: [DENTRO_PEND, 'Motos: O.S. do mesmo veículo aberta no dia do agendamento ou em até 3 dias'] }

// Valores das O.S. (cards Conversão)
const L_VALOR_T = [['Produto', 'valor das peças'], ['Servico', 'valor dos serviços'], ['Desconto', 'desconto da O.S.'], ['Total', 'valor total da O.S., já com o desconto']]
const L_VALOR_M = [['valortotal', 'valor total da O.S.'], ['Tipo de item', 'separa as peças (Mercadoria) dos serviços']]
const DETALHE_VALOR = 'Ticket médio = Faturamento Total ÷ quantidade dessas O.S.'
const DENTRO_VALOR = 'O.S. ainda não faturadas, com o valor atual'
const colValor = (...tipo) => juntar(
  bloco(T_OS, ['Empresa', 'empresa da O.S.'], ['OS Numero', 'número da O.S.'], ...L_VALOR_T), bloco(T_AG, ...L_LIGA_T, ...(tipo[0] || [])),
  bloco(M_OS, ['fantasiaempresa', 'empresa da O.S.'], ['numero', 'número da O.S.'], ...L_CHASSI_M, ...L_VALOR_M), bloco(M_AG, ...L_LIGA_M, ...(tipo[1] || [])))
const COL_BI_VALOR = colValor()
const COL_BI_VALOR_TIPO = colValor(L_TIPO_T, L_TIPO_M)

// Agendamentos (aba Por Data Agendamento)
const L_AG_T = [['EmpresaNome', 'empresa do agendamento'], ['DtAgendamento', 'data para a qual foi agendado'], ['CodCliente / Chassi', 'cliente e veículo do agendamento'], ['StatusAgendamento', 'situação do agendamento']]
const L_AG_M = [['fantasiaempresa', 'empresa do agendamento'], ['datainiciorecepcao', 'data para a qual foi agendado'], ['idoficinaagendamento', 'código do agendamento'], ['oficinaagendamentosituacao', 'situação do agendamento']]
const L_VEIO_T = [['OSNumero', 'número da O.S. aberta pelo agendamento']]
const L_VEIO_M = [['badgesituacao', 'mostra se o agendamento virou O.S.']]
const COL_BI_AG = juntar(bloco(T_AG, ...L_AG_T), bloco(M_AG, ...L_AG_M))
const COL_BI_AG_TIPO = juntar(bloco(T_AG, ...L_AG_T, ...L_TIPO_T), bloco(M_AG, ...L_AG_M, ...L_TIPO_M))
const COL_BI_AG_VEIO = juntar(bloco(T_AG, ...L_AG_T, ...L_VEIO_T), bloco(M_AG, ...L_AG_M, ...L_VEIO_M))
const FORA_AG = ['Agendamentos cancelados']
const REPETIDO = 'Agendamento com vários serviços conta uma vez só'
const TIPO_ATIVO = 'Trucks: tipo Ativo · Motos: tipo ATIVO'
const TIPO_PASSIVO = 'Trucks: tipos Receptivo, Presencial e Internet · Motos: tipos RECEPTIVO, PASSANTE e INTERNO'
const FORA_AG_VALOR = ['Agendamentos cancelados', 'Agendamentos em que o cliente não compareceu ou ainda vai comparecer', 'Motos: agendamento comparecido sem O.S. encontrada (fica sem valor)']

// Campanhas (só Trucks)
const FONTE_BI_CAMP = ARQ_CAMPANHA
const COL_BI_CAMP = bloco(ARQ_CAMPANHA, ['Nome do arquivo', 'data e unidade da campanha'], ['ID_Campanha_Execucao', 'número da campanha'], ['id_atendimento', 'número do atendimento (contato gerado)'])
const COL_BI_CAMP_LIGA = bloco(ARQ_CAMPANHA, ['Nome do arquivo', 'data e unidade da campanha'], ['ID_Campanha_Execucao', 'número da campanha'], ['id_atendimento', 'número do atendimento (contato gerado)'], ['ID_Cliente', 'código do cliente'], ['Chassi', 'chassi do veículo'])
const COL_BI_CAMP_AG = bloco(ARQ_AGEND, ['Chassi', 'chassi do veículo agendado'], ['CodCliente', 'código do cliente'], ['AgendamentoTipo', 'tipo do agendamento'], ['AgendamentoHistorico_Data', 'data em que o agendamento foi criado'], ['StatusAgendamento', 'situação do agendamento'])
const COL_BI_CONTATO = bloco(ARQ_CONTATO, ['Atendimento_Codigo', 'número do atendimento'], ['MotivoEncerramento', 'motivo do encerramento do contato'], ['Atendimento_MotVendaPerdidaCod', 'código do motivo da venda perdida'], ['AtendimentoContato_Descricao', 'descrição do contato'], ['MeioContato_Descricao', 'meio do contato'])
const DENTRO_CAMP = 'O mesmo veículo em campanhas diferentes (um contato em cada campanha)'

export const INFO_BI = {
  // Aba Por Data da O.S.
  gaugeAgendamentoOs: {
    formula: 'Taxa de Agendamento = O.S. com agendamento ÷ Quant. O.S. por data de abertura × 100',
    cards: [['O.S. com agendamento'], ['Quant. O.S. por data de abertura']],
  },
  gaugeAtivo: {
    formula: 'Taxa de Agendamento Ativo = Agendamentos ativos ÷ O.S. com agendamento × 100',
    cards: [['Agendamentos ativos'], ['O.S. com agendamento']],
  },
  gaugePassivo: {
    formula: 'Taxa de Agendamento Passivo = Agendamentos passivos ÷ O.S. com agendamento × 100',
    cards: [['Agendamentos passivos'], ['O.S. com agendamento']],
  },
  gaugeAgNaoLigado: {
    formula: 'Taxa de O.S. fora do Agendamento = O.S. não aberta pelo agendamento ÷ Quant. O.S. por data de abertura × 100',
    cards: [['O.S. estava no agendamento, não aberta por ele'], ['Quant. O.S. por data de abertura']],
  },
  osAbertura: {
    formula: 'Quant. O.S. = O.S. abertas no período',
    fonte: FONTE_BI_OS, colunas: COL_BI_OS,
    filtros: { fora: FORA_OS, dentro: [DENTRO_PEND, 'O.S. que aparece em várias linhas do relatório conta uma vez só'] },
  },
  osAgendamento: {
    formula: 'O.S. com agendamento = O.S. abertas no período que vieram de um agendamento',
    fonte: FONTE_BI_OS_AG, colunas: COL_BI_OS_AG, filtros: FILTRO_OS_AG,
  },
  agAtivos: {
    formula: 'Agendamentos ativos = O.S. com agendamento em que a equipe procurou o cliente',
    fonte: FONTE_BI_OS_AG, colunas: COL_BI_OS_TIPO,
    filtros: { fora: [...FORA_OS_AG, 'Agendamentos passivos'], dentro: [TIPO_ATIVO] },
  },
  agPassivos: {
    formula: 'Agendamentos passivos = O.S. com agendamento em que o cliente procurou a oficina',
    fonte: FONTE_BI_OS_AG, colunas: COL_BI_OS_TIPO,
    filtros: { fora: [...FORA_OS_AG, 'Agendamentos ativos'], dentro: [TIPO_PASSIVO] },
  },
  osCanceladas: {
    formula: 'O.S. canceladas = O.S. abertas no período que foram canceladas',
    detalhe: 'Ficam fora de Quant. O.S. por data de abertura, das taxas e do faturamento.',
    fonte: FONTE_BI_OS, colunas: COL_BI_OS,
    filtros: { fora: ['O.S. não canceladas'], dentro: ['Trucks: Situacao Tipo OS = Cancelada', 'Motos: situação CANCELADA', 'O.S. que aparece em várias linhas do relatório conta uma vez só'] },
  },
  osAgNaoLigado: {
    formula: 'O.S. não aberta pelo agendamento = O.S. sem agendamento ligado a ela, mas de veículo que estava agendado',
    fonte: FONTE_BI_OS_AG,
    colunas: juntar(
      bloco(T_OS, ...L_OS_T, ['Veiculo Chassi', 'chassi do veículo']),
      bloco(T_AG, ...L_LIGA_T, ['Chassi', 'chassi do veículo agendado'], ['DtAgendamento', 'data para a qual foi agendado'], ['StatusAgendamento', 'situação do agendamento']),
      bloco(M_OS, ...L_OS_M, ...L_CHASSI_M), bloco(M_AG, ...L_LIGA_M, ['oficinaagendamentosituacao', 'situação do agendamento'])),
    filtros: {
      fora: ['O.S. canceladas', 'Agendamentos cancelados', 'O.S. abertas pelo agendamento'],
      dentro: ['Veículo agendado para o mesmo dia em que a O.S. foi aberta', 'Veículo com agendamento sem O.S. nos 30 dias antes'],
    },
  },
  conversaoTotal: {
    formula: 'Faturamento Total = Peças + Serviços − Descontos das O.S. com agendamento', detalhe: DETALHE_VALOR,
    fonte: FONTE_BI_OS_AG, colunas: COL_BI_VALOR, filtros: { fora: FORA_OS_AG, dentro: [DENTRO_VALOR] },
  },
  conversaoAtivos: {
    formula: 'Faturamento Total = Peças + Serviços − Descontos das O.S. de agendamentos ativos', detalhe: DETALHE_VALOR,
    fonte: FONTE_BI_OS_AG, colunas: COL_BI_VALOR_TIPO, filtros: { fora: [...FORA_OS_AG, 'Agendamentos passivos'], dentro: [TIPO_ATIVO, DENTRO_VALOR] },
  },
  conversaoPassivos: {
    formula: 'Faturamento Total = Peças + Serviços − Descontos das O.S. de agendamentos passivos', detalhe: DETALHE_VALOR,
    fonte: FONTE_BI_OS_AG, colunas: COL_BI_VALOR_TIPO, filtros: { fora: [...FORA_OS_AG, 'Agendamentos ativos'], dentro: [TIPO_PASSIVO, DENTRO_VALOR] },
  },

  // Aba Por Data Agendamento
  agTaxaConversao: {
    formula: 'Taxa de Agendamento Comparecidos = Agendamentos comparecidos ÷ Agendamentos realizados × 100',
    cards: [['Agendamentos comparecidos'], ['Agendamentos realizados']],
  },
  agTaxaConversaoAtivo: {
    formula: 'Taxa de Agendamento Ativo = Agendamentos ativos ÷ Agendamentos realizados × 100',
    cards: [['Agendamentos ativos'], ['Agendamentos realizados']],
  },
  agTaxaConversaoPassivo: {
    formula: 'Taxa de Agendamento Passivo = Agendamentos passivos ÷ Agendamentos realizados × 100',
    cards: [['Agendamentos passivos'], ['Agendamentos realizados']],
  },
  agTaxaNoShow: {
    formula: 'Taxa de No-show = Agendamentos não comparecidos ÷ Agendamentos realizados × 100',
    cards: [['Agendamentos Não comparecidos (No-Show)'], ['Agendamentos realizados']],
  },
  agTotal: {
    formula: 'Agendamentos realizados = agendamentos marcados para o período',
    fonte: FONTE_BI_AG, colunas: COL_BI_AG,
    filtros: { dentro: ['Agendamentos comparecidos, a comparecer, não comparecidos (No-Show) e cancelados', REPETIDO] },
  },
  agAtivosAgenda: {
    formula: 'Agendamentos ativos = agendamentos do período em que a equipe procurou o cliente',
    fonte: FONTE_BI_AG, colunas: COL_BI_AG_TIPO,
    filtros: { fora: ['Agendamentos passivos'], dentro: [TIPO_ATIVO, 'Agendamentos ativos cancelados'] },
  },
  agPassivosAgenda: {
    formula: 'Agendamentos passivos = agendamentos do período em que o cliente procurou a oficina',
    fonte: FONTE_BI_AG, colunas: COL_BI_AG_TIPO,
    filtros: { fora: ['Agendamentos ativos'], dentro: [TIPO_PASSIVO, 'Agendamentos passivos cancelados'] },
  },
  agVirouOs: {
    formula: 'Agendamentos comparecidos = agendamentos do período em que o cliente veio e a O.S. foi aberta',
    fonte: FONTE_BI_AG, colunas: COL_BI_AG_VEIO,
    filtros: { fora: [...FORA_AG, 'Agendamentos ainda sem O.S.'] },
  },
  agNoShow: {
    formula: 'Não comparecidos (No-Show) = agendamentos do período em que o cliente não veio',
    fonte: FONTE_BI_AG, colunas: COL_BI_AG_VEIO,
    filtros: { fora: [...FORA_AG, 'Agendamentos que viraram O.S.'], dentro: ['Motos: agendamentos reagendados (o cliente não veio na data marcada)'] },
  },
  agCancelados: {
    formula: 'Agendamentos cancelados = agendamentos do período que foram cancelados',
    detalhe: 'Estão dentro de Agendamentos realizados: comparecidos + a comparecer + Não comparecidos (No-Show) + cancelados = Agendamentos realizados.',
    fonte: FONTE_BI_AG, colunas: COL_BI_AG,
    filtros: { fora: ['Agendamentos não cancelados'], dentro: ['Trucks: StatusAgendamento = CAN', 'Motos: situação CANCELADO'] },
  },
  agAExecutar: {
    formula: 'Agendamentos a comparecer = agendamentos do período sem O.S. e sem No-Show',
    fonte: FONTE_BI_AG, colunas: COL_BI_AG_VEIO,
    filtros: { fora: [...FORA_AG, 'Agendamentos que viraram O.S.', 'Agendamentos em que o cliente não compareceu'], dentro: ['Agendamentos com a data já passada, mas ainda sem resultado no sistema'] },
  },
  agConversaoTotal: {
    formula: 'Faturamento Total = Peças + Serviços − Descontos das O.S. dos agendamentos comparecidos', detalhe: DETALHE_VALOR,
    fonte: FONTE_BI_OS_AG, colunas: COL_BI_VALOR, filtros: { fora: FORA_AG_VALOR, dentro: [DENTRO_VALOR] },
  },
  agConversaoAtivos: {
    formula: 'Faturamento Total = Peças + Serviços − Descontos das O.S. dos agendamentos ativos comparecidos', detalhe: DETALHE_VALOR,
    fonte: FONTE_BI_OS_AG, colunas: COL_BI_VALOR_TIPO, filtros: { fora: [...FORA_AG_VALOR, 'Agendamentos passivos'], dentro: [TIPO_ATIVO, DENTRO_VALOR] },
  },
  agConversaoPassivos: {
    formula: 'Faturamento Total = Peças + Serviços − Descontos das O.S. dos agendamentos passivos comparecidos', detalhe: DETALHE_VALOR,
    fonte: FONTE_BI_OS_AG, colunas: COL_BI_VALOR_TIPO, filtros: { fora: [...FORA_AG_VALOR, 'Agendamentos ativos'], dentro: [TIPO_PASSIVO, DENTRO_VALOR] },
  },

  // Aba Por Campanhas
  taxaAgendamento: {
    formula: 'Taxa de Agendamento = Contatos agendados ÷ Contatos gerados × 100',
    cards: [['Contatos agendados'], ['Contatos gerados']],
  },
  taxaEncerrados: {
    formula: 'Taxa de Contatos Encerrados = Contatos encerrados ÷ Contatos gerados × 100',
    cards: [['Contatos encerrados'], ['Contatos gerados']],
  },
  taxaConversao: {
    formula: 'Taxa de Conversão = Agendamentos comparecidos ÷ Contatos agendados × 100',
    cards: [['Contatos agendados', 'total e, no quadro, a linha Agendamentos comparecidos']],
  },
  taxaNoShow: {
    formula: 'Taxa de No-show = Agendamentos não comparecidos ÷ Contatos agendados × 100',
    cards: [['Contatos agendados', 'total e, no quadro, a linha Agendamentos não comparecidos (No-show)']],
  },
  campanhas: {
    formula: 'Campanhas geradas = quantidade de campanhas com data no período',
    fonte: FONTE_BI_CAMP,
    colunas: bloco(ARQ_CAMPANHA, ['Nome do arquivo', 'data e unidade da campanha'], ['ID_Campanha_Execucao', 'número da campanha']),
    filtros: { fora: ['Campanha repetida em mais de um arquivo (conta uma vez só)'] },
  },
  contatos: {
    formula: 'Contatos gerados = atendimentos criados pelas campanhas do período',
    fonte: FONTE_BI_CAMP, colunas: COL_BI_CAMP,
    filtros: { fora: ['Contato repetido da mesma campanha em mais de um arquivo'], dentro: [DENTRO_CAMP] },
  },
  agendados: {
    formula: 'Contatos agendados = contatos gerados com agendamento criado em até 30 dias depois da campanha',
    detalhe: 'O agendamento precisa ser do mesmo veículo e do mesmo cliente.',
    fonte: `${ARQ_CAMPANHA}\n${ARQ_AGEND}`, colunas: juntar(COL_BI_CAMP_LIGA, COL_BI_CAMP_AG),
    filtros: { fora: ['Agendamentos cancelados', 'Agendamentos que não são do tipo Ativo', 'Agendamentos criados mais de 30 dias depois da campanha', 'O mesmo agendamento em outra campanha (conta só na primeira)'] },
  },
  encerrados: {
    formula: 'Contatos encerrados = contatos não agendados que já têm um motivo de encerramento',
    fonte: `${ARQ_CAMPANHA}\n${ARQ_AGEND}\n${ARQ_CONTATO}`, colunas: juntar(COL_BI_CAMP_LIGA, COL_BI_CAMP_AG, COL_BI_CONTATO),
    filtros: { fora: ['Contatos agendados', 'Contatos ainda sem resultado (ficam em Contatos a realizar)'], dentro: ['Atendimentos dados como venda perdida', 'Agendamento registrado no contato, mas sem agendamento Ativo no ROF037'] },
  },
  faltaContatar: {
    formula: 'Contatos a realizar = Contatos gerados − Contatos agendados − Contatos encerrados',
    fonte: `${ARQ_CAMPANHA}\n${ARQ_AGEND}\n${ARQ_CONTATO}`, colunas: juntar(COL_BI_CAMP_LIGA, COL_BI_CAMP_AG, COL_BI_CONTATO),
    filtros: { fora: ['Contatos agendados', 'Contatos encerrados'], dentro: ['Clientes que ainda não foram contatados', 'Clientes já contatados, mas sem resultado'] },
  },
  motivos: { cards: [['Contatos encerrados', 'total do card separado por motivo']] },
  quadroAgendados: { cards: [['Contatos agendados', 'total do card separado pela situação do agendamento']] },

  // Aba Visão Período (gráficos ainda sem fonte de dados)
  evolucaoTaxa: { formula: 'Este gráfico ainda não tem fonte de dados.' },
  evolucaoFaturamento: { formula: 'Este gráfico ainda não tem fonte de dados.' },
}

// Seção do manual sem número próprio (logo depois do card a que se refere).
const ALERTA_PENDENTES = {
  itens: [
    ['O que mostra', 'O botão ⚠ do card Quant. O.S. por data de abertura lista as O.S. do período com Situacao Tipo OS "Pendente Autorização Cancelamento" ou "Pendente de Autorização de Encerramento". Elas contam como passagem.'],
    ['Filtro', 'Clicar numa das situações filtra a lista; clicar de novo mostra todas.'],
  ],
}

// Objetivo de cada aba: 1ª seção de cada aba no manual (no BI saiu de baixo das abas a pedido do usuário, 25/11/2026).
export const OBJETIVO_ABAS = {
  'Campanhas Geradas': 'Mostra os números das campanhas separados por data de geração, um dia por linha, com o Total no fim. Sempre o mês inteiro do filtro Data (do dia 1 ao último dia do mês), independente do dia escolhido.',
  'Contatos Gerados': 'Lista os contatos gerados pelas campanhas, um por linha, com o que foi encontrado em cada relatório (RCR038, RCR017 e ROF037). Sempre o mês inteiro do filtro Data (do dia 1 ao último dia do mês), independente do dia escolhido.',
  'Por Data da O.S.': 'Análise com base na data de abertura da ordem de serviço: considera as ordens de serviço abertas no período e identifica quantas tiveram origem em agendamento. Soma Trucks (Dealer.net) e Motos (MicroWork).',
  'Por Data Agendamento': 'Análise com base na data do agendamento: considera os agendamentos programados para o período e apresenta o seu desfecho. Soma Trucks (Dealer.net) e Motos (MicroWork).',
  'Por Campanhas': 'Análise com base na data de execução da campanha: considera as campanhas de ativação do CRM executadas no período e mostra quantos clientes agendaram, por que os demais não agendaram e quantos ainda falta contatar. Só Trucks: o MicroWork não tem relatório de campanhas nesta integração.',
}

// Aba Campanhas Geradas (antiga tabela Campanhas por data de geração da aba Por Campanhas).
const TABELA_CAMPANHAS = {
  itens: [
    ['O que mostra', 'Uma linha por data de geração (todas as campanhas do dia juntas), da mais recente para a mais antiga, e uma linha de Total no fim.'],
    ['Colunas', 'Data de geração (do nome do arquivo RCR038), Campanhas geradas, Contatos gerados, Contatos agendados, Contatos encerrados, Contatos a realizar, Agendamentos comparecidos, Agendamentos a comparecer, Agendamentos não comparecidos (No-show) e as taxas de Agendamento, Conversão e No-show.'],
    ['Regras', 'As mesmas dos cards e indicadores da aba Por Campanhas, calculadas por data de geração. Período = o mês inteiro do filtro Data (ex: filtro 01/12 a 08/12 → 01/12 a 31/12); com o filtro no mês inteiro, o Total é igual aos cards da aba Por Campanhas.'],
  ],
}

// Aba Contatos Gerados (antiga Conferência linha a linha da aba Por Campanhas).
const TABELA_CONFERENCIA = {
  itens: [
    ['Para que serve', 'Conferir de onde sai cada número das campanhas: um contato gerado (atendimento) por linha, com o que foi encontrado em cada relatório.'],
    ['Filtros', 'Todos, Contato agendado, Contato encerrado e Contato a realizar (quantidade de cada um no botão), e busca por cliente, chassi, atendimento, campanha ou operador. Período = o mês inteiro do filtro Data (do dia 1 ao último dia do mês), independente do dia escolhido; com o filtro no mês inteiro, as quantidades são iguais aos cards da aba Por Campanhas.'],
    ['Colunas do RCR038', 'Data da campanha (nome do arquivo), Campanha (ID_Campanha_Execucao), Atendimento (id_atendimento), Cód. cliente (ID_Cliente), Cliente (nome), Chassi.'],
    ['Colunas do RCR017 (pelo atendimento)', 'Contato (Encerrado / registrado, Já contatado sem resultado, Sem contato), Motivo de encerramento (o do contato mais recente; sem ele e com venda perdida, Venda perdida - <motivo>), Venda perdida (cód.) (Atendimento_MotVendaPerdidaCod), 1º contato e Último contato (AtendimentoContato_Data), Nº contatos (linhas do atendimento), Operador (Atendimento_UsuarioNom). Vazias = atendimento não está no RCR017.'],
    ['Colunas do ROF037 (pelo chassi + cliente)', 'Empresa do agendamento (EmpresaNome — onde o cliente foi agendado), Agendamento criado em (AgendamentoHistorico_Data), Dias após a campanha (criação − data da campanha, até 30), Agendado para (DtAgendamento), Tipo, Status, O.S. (OSNumero) e Resultado (Compareceu, A comparecer, Não compareceu (No-show)). Vazias = não agendado. Veículo agendado na = quando o mesmo veículo foi agendado por outra campanha, mostra a campanha e o atendimento onde o agendamento contou (esta linha fica como não agendada).'],
    ['Situação', 'Contato agendado (achou agendamento no ROF037 — vale mesmo se o RCR017 tiver motivo de recusa) · Contato encerrado (não agendado com motivo no RCR017) · Contato a realizar (não agendado sem motivo).'],
  ],
}

// Botões de visualização logo abaixo das abas (aba Por Data Agendamento): Dashboard | Por Cliente | Por Data Agendamento.
const VISOES_AGENDAMENTOS = {
  itens: [
    ['Visualizações', 'Logo abaixo das abas há três botões: Dashboard (indicadores, cards e quadros de conversão), Por Cliente e Por Data Agendamento (tabelas). Os filtros Data e Empresas da tela valem para as três.'],
  ],
}
const TABELA_AG_CLIENTE = {
  itens: [
    ['O que mostra', 'Uma linha por cliente (Cód. cliente + nome do cliente), dos clientes com mais agendamentos para os com menos, e uma linha de Total no fim. Nas Motos o MicroWork não traz o código: o cliente é agrupado só pelo nome.'],
    ['Colunas', 'Cliente, Cód. cliente, Empresa (todas em que o cliente agendou no período), Último agendamento, Agendamentos, Ativos, Passivos, Agendamentos comparecidos, Agendamentos a comparecer, Agendamentos Não comparecidos (No-Show), Agendamentos cancelados, Taxa de Agendamento Ativo (Ativos ÷ Agendamentos), Taxa de Agendamento Passivo (Passivos ÷ Agendamentos), Taxa de Agendamento Comparecidos (comparecidos ÷ Agendamentos), Taxa de No-show (No-Show ÷ Agendamentos), Faturamento Total e Ticket médio das O.S. geradas.'],
    ['Busca', 'Campo de busca por cliente, código ou empresa; o Total passa a somar só os clientes encontrados.'],
    ['Regras', 'As mesmas dos cards e indicadores da aba; sem busca, o Total é igual aos cards do Dashboard.'],
  ],
}
const TABELA_AGENDAMENTOS = {
  itens: [
    ['O que mostra', 'Visualização Por Data Agendamento: uma linha por data do agendamento, em ordem de data (da mais antiga para a mais recente), e uma linha de Total no fim.'],
    ['Colunas', 'Data do agendamento, Agendamentos, Ativos, Passivos, Agendamentos comparecidos, Agendamentos a comparecer, Agendamentos Não comparecidos (No-Show), Agendamentos cancelados, Taxa de Agendamento Ativo (Ativos ÷ Agendamentos), Taxa de Agendamento Passivo (Passivos ÷ Agendamentos), Taxa de Agendamento Comparecidos (comparecidos ÷ Agendamentos), Taxa de No-show (No-Show ÷ Agendamentos), Faturamento Total e Ticket médio das O.S. geradas.'],
    ['Regras', 'As mesmas dos cards e indicadores da aba, calculadas por data do agendamento; o Total é igual aos cards.'],
  ],
}
// Pop-up do ícone ✓ (Consulta de agendamentos) da aba Por Data Agendamento.
const TABELA_CONSULTA_AGEND = {
  itens: [
    ['Para que serve', 'Consultar os agendamentos (ROF037 da Trucks e MicroWork das Motos) um a um e conferir os cards da aba. Vale o filtro Data (data do agendamento, DtAgendamento) e o filtro Empresas da tela.'],
    ['Filtros', 'Todos — igual ao card Agendamentos realizados (inclui os cancelados) · Ativos · Ativos de campanha · Ativos sem campanha · Passivos (com os cancelados, como nos cards; Receptivo, Presencial, Internet; nas Motos, Receptivo, Passante e Interno) · Com mais de um serviço (o mesmo agendamento tem 2 ou mais serviços no ROF037, uma linha por serviço; sem os cancelados) · Cancelados (status CAN) — igual ao card Agendamentos cancelados. Quantidade de cada um no botão; busca por cliente, chassi, placa, agendador ou O.S.'],
    ['Um agendamento por linha', 'O ROF037 repete o agendamento em várias linhas (uma por serviço); a consulta mostra uma vez (empresa + cliente + data/hora + chassi, a mesma regra dos cards) e junta os serviços na coluna Serviço / Tipo de O.S. (OficinaServico_TMODes); a coluna Nº de serviços mostra quantos são.'],
    ['Colunas do ROF037', 'Data agendada (DtAgendamento), Criado em (AgendamentoHistorico_Data), Empresa (EmpresaNome), Cód. cliente (CodCliente), Cliente, Chassi, Placa, Modelo (ModeloVeiculo), Tipo (AgendamentoTipo), Agendador, Status (StatusAgendamento), O.S. (OSNumero), Abertura da O.S. (DataAbertura), Serviço (OficinaServico_TMODes — os vários serviços do mesmo agendamento ficam juntos, separados por /), Nº de serviços (quantos serviços diferentes o agendamento tem), Observação (OBSAgendamento), Cancelado em (DataCancelamento), Motivo do cancelamento (MotivoCancelamento).'],
    ['Colunas do MicroWork (Motos)', 'Data agendada (datainiciorecepcao), Empresa (fantasiaempresa), Cliente (proprietario), Chassi, Placa, Modelo, Tipo (tipodeagendamento), Agendador (usuariobaseagendamento), Status (oficinaagendamentosituacao), O.S. e Abertura da O.S. (da O.S. ligada pelo chassi), Serviço / Tipo de O.S. (tipoos) e Motivo do cancelamento. Criado em, Cód. cliente, Observação, Cancelado em e as colunas de campanha ficam sem informação: o relatório não traz.'],
    ['Desfecho', 'Comparecido (tem O.S.) · No-show (status NSW) · A comparecer (sem O.S. e sem no-show) · Cancelado (CAN) — as mesmas regras dos cards. Motos: Comparecido (BAIXADO ou com O.S.) · No-show (NÃO COMPARECEU ou REAGENDADO) · A comparecer (ABERTO) · Cancelado (CANCELADO).'],
    ['Veio de campanha?', 'Só para os Ativos. Sim = o mesmo chassi + cliente (Chassi + CodCliente = Chassi + ID_Cliente) está num RCR038 e o agendamento foi criado da data da campanha até 30 dias depois — a mesma regra do Agendado da aba Por Campanhas, olhando ao contrário. Colunas Campanha(s) (data), Atendimento(s), Dias após a campanha e Nº de campanhas vêm do RCR038; o veículo pode estar em mais de uma campanha dentro dos 30 dias, e aí todas aparecem, cada uma com a sua data. Campanhas de meses anteriores contam (ex: agendamento de outubro criado por campanha de setembro).'],
    ['Diferença com a aba Por Campanhas', 'Aqui o filtro Data é a data do AGENDAMENTO; na aba Por Campanhas é a data da CAMPANHA. Por isso aqui entram agendamentos de campanhas de meses anteriores. As duas contam cada agendamento uma vez (ex: outubro — 5 agendados das campanhas de outubro; aqui 15 ativos de campanha agendados para outubro, contando campanhas de setembro).'],
    ['Por que o ROF037 e não o RCR014', 'O ROF037 traz o tipo do agendamento (Ativo/Receptivo/Presencial/Internet), o status (inclusive no-show e cancelado), a empresa, o agendador e o número da O.S.; o RCR014 não traz tipo, status nem empresa.'],
  ],
}

// Pop-up do ícone ✓ (Consulta de O.S.) na linha das abas, à direita (aba Por Data da O.S.).
const TABELA_CONSULTA_OS = {
  itens: [
    ['Para que serve', 'Consultar as O.S. (ROF001 da Trucks e MicroWork das Motos) uma a uma e conferir os cards da aba. Vale o filtro Data (data de abertura, Data Criacao) e o filtro Empresas da tela.'],
    ['Filtros', 'Todas (sem canceladas) — igual ao card Quant. O.S. por data de abertura · Com agendamento — igual ao card O.S. com agendamento · Agendamento ativo · Agendamento ativo de campanha · Agendamento passivo (Receptivo, Presencial, Internet; nas Motos, Receptivo, Passante e Interno) · Sem agendamento · Estava no agendamento, não aberta por ele — igual ao card O.S. estava no agendamento, não aberta por ele · Pendentes de autorização (alerta ⚠) · Canceladas — igual ao card O.S. canceladas (fora dos outros cards). Quantidade de cada um no botão; busca por O.S., chassi, consultor, agendador, empresa ou número da campanha.'],
    ['Uma O.S. por linha', 'O ROF001 tem várias linhas por O.S.; a consulta mostra uma vez (Empresa + OS Numero) com os valores somados de todas as linhas — a mesma regra dos cards.'],
    ['Colunas do ROF001', 'Data de abertura (Data Criacao), Empresa, O.S. (OS Numero), Situação (Situacao Tipo OS), Tipo O.S. (Tipo OS Sigla), Chassi, Consultor (Consultor Nome), Agendador (só informativo — não é usado na conta), Peças (Produto), Serviços (Servico), Desconto e Total.'],
    ['Colunas do MicroWork (Motos)', 'Data de abertura (datahoraemissao), Empresa (fantasiaempresa), O.S. (numero), Situação (ossituacao), Tipo O.S. (ostipo — vários tipos na mesma O.S. ficam juntos, separados por /), Chassi, Consultor (pessoaconsultor), Agendador (do agendamento ligado), Peças (itens Mercadoria), Serviços (Total − Peças) e Total (valortotal). Veio de agendamento? = Sim quando a O.S. foi ligada a um agendamento pelo chassi. Desconto, data de criação do agendamento e campanha: o relatório não traz.'],
    ['Colunas do ROF037', 'Veio de agendamento? = Sim quando a O.S. está no ROF037 (Empresa + OS Numero = EmpresaNome + OSNumero) · Tipo do agendamento (AgendamentoTipo) e Agendamento criado em (AgendamentoHistorico_Data) desse agendamento.'],
    ['Veio de campanha? (RCR038)', 'Só para O.S. de agendamento Ativo. Sim = o Chassi + CodCliente do agendamento do ROF037 está num RCR038 (Chassi + ID_Cliente) e o agendamento foi criado da data da campanha até 30 dias depois — a mesma regra da aba Por Campanhas. Campanha(s) (data), Atendimento(s) e Dias após a campanha vêm do RCR038; se o veículo estava em mais de uma campanha na janela, todas aparecem. Filtro próprio: Agendamento ativo de campanha.'],
    ['Estava no agendamento, não aberta por ele', 'O.S. que NÃO está no ROF037, mas o veículo (chassi) tinha agendamento no ROF037 (sem CAN) perto da abertura: (1) 2ª O.S. da mesma visita — no mesmo dia, o agendamento abriu outra O.S.; (2) agendamento no mesmo dia sem ligação com esta O.S.; (3) agendamento sem O.S. (no-show ou em aberto) nos 30 dias antes, e o veículo veio depois sem agendar. Colunas: Estava no agendamento sem ser aberta por ele (qual dos três casos) e Agendamento do veículo (não ligado) — data, tipo, status, O.S. e empresa do agendamento.'],
  ],
}

// Botões de visualização logo abaixo das abas (aba Por Data da O.S.): Dashboard | Por Cliente | Por Data da O.S.
const VISOES_PASSAGENS = {
  itens: [
    ['Visualizações', 'Logo abaixo das abas há três botões: Dashboard (indicadores, cards e quadros de conversão), Por Cliente e Por Data da O.S. (tabelas). Os filtros Data e Empresas da tela valem para as três.'],
  ],
}
const TABELA_OS_CLIENTE = {
  itens: [
    ['O que mostra', 'Uma linha por cliente, dos clientes com mais O.S. para os com menos, e uma linha de Total no fim. Cliente = Proprietario Veiculo do ROF001 (Trucks) e pessoa do MicroWork (Motos); o agrupamento é pelo nome.'],
    ['Colunas', 'Cliente, Empresa (todas em que o cliente abriu O.S. no período), Última O.S. (data de abertura), Quant. O.S., O.S. com agendamento, Agendamentos ativos, Agendamentos passivos, O.S. canceladas (fora das outras colunas), Taxa de Agendamento (O.S. com agendamento ÷ Quant. O.S.), Taxa de Agendamento Ativo (ativos ÷ O.S. com agendamento), Taxa de Agendamento Passivo (passivos ÷ O.S. com agendamento), Faturamento Total e Ticket médio das O.S. com agendamento.'],
    ['Busca', 'Campo de busca por cliente ou empresa; o Total passa a somar só os clientes encontrados.'],
    ['Regras', 'As mesmas dos cards e indicadores da aba; sem busca, o Total é igual aos cards do Dashboard.'],
  ],
}
const TABELA_PASSAGENS = {
  itens: [
    ['O que mostra', 'Visualização Por Data da O.S.: uma linha por data de abertura da O.S., em ordem de data (da mais antiga para a mais recente), e uma linha de Total no fim.'],
    ['Colunas', 'Data de abertura, Quant. O.S., O.S. com agendamento, Agendamentos ativos e passivos, O.S. canceladas (fora das outras colunas), Taxa de Agendamento (O.S. com agendamento ÷ Quant. O.S.), Taxa de Agendamento Ativo (ativos ÷ O.S. com agendamento), Taxa de Agendamento Passivo (passivos ÷ O.S. com agendamento), Faturamento Total e Ticket médio das O.S. com agendamento.'],
    ['Regras', 'As mesmas dos cards e indicadores da aba, calculadas por data de abertura; o Total é igual aos cards.'],
  ],
}

// ── Manual operacional do BI (botão de livro no cabeçalho) ───────────────────────────────────────────────────
// Indicadores (velocímetros) no manual: só o cálculo, dizendo de quais cards vem cada valor (pedido do usuário,
// 26/11/2026). Fontes, regras, filtros e colunas ficam nos cards e tabelas.
export const CALCULO_INDICADOR = {
  taxaAgendamento: 'Card Contatos agendados ÷ card Contatos gerados × 100.',
  taxaEncerrados: 'Card Contatos encerrados ÷ card Contatos gerados × 100.',
  taxaConversao: 'Agendamentos comparecidos (quadro Contatos agendados) ÷ card Contatos agendados × 100.',
  taxaNoShow: 'Agendamentos não comparecidos (No-show) (quadro Contatos agendados) ÷ card Contatos agendados × 100. Quanto menor, melhor.',
  agTaxaConversao: 'Card Agendamentos comparecidos ÷ card Agendamentos realizados × 100.',
  agTaxaConversaoAtivo: 'Card Agendamentos ativos ÷ card Agendamentos realizados × 100.',
  agTaxaConversaoPassivo: 'Card Agendamentos passivos ÷ card Agendamentos realizados × 100.',
  agTaxaNoShow: 'Card Agendamentos Não comparecidos (No-Show) ÷ card Agendamentos realizados × 100. Quanto menor, melhor.',
  gaugeAgendamentoOs: 'Card O.S. com agendamento ÷ card Quant. O.S. por data de abertura × 100.',
  gaugeAtivo: 'Card Agendamentos ativos ÷ card O.S. com agendamento × 100.',
  gaugePassivo: 'Card Agendamentos passivos ÷ card O.S. com agendamento × 100.',
  gaugeAgNaoLigado: 'Card O.S. estava no agendamento, não aberta por ele ÷ card Quant. O.S. por data de abertura × 100. Quanto menor, melhor.',
}
// Uma aba por título; dentro, um subtítulo por indicador, card, quadro e tabela (chave do INFO, ou um bloco
// { itens } para tabela/alerta), na ordem da tela.
export const MANUAL_ABAS_CARDS = [
  ['Aba Por Data Agendamento', [
    ['Visualizações da aba', VISOES_AGENDAMENTOS],
    ['Indicador — Taxa de Agendamento Ativo', 'agTaxaConversaoAtivo'],
    ['Indicador — Taxa de Agendamento Passivo', 'agTaxaConversaoPassivo'],
    ['Indicador — Taxa de Agendamento Comparecidos', 'agTaxaConversao'],
    ['Indicador — Taxa de No-show', 'agTaxaNoShow'],
    ['Card — Agendamentos realizados', 'agTotal'],
    ['Card — Agendamentos ativos', 'agAtivosAgenda'],
    ['Card — Agendamentos passivos', 'agPassivosAgenda'],
    ['Card — Agendamentos comparecidos', 'agVirouOs'],
    ['Card — Agendamentos Não comparecidos (No-Show)', 'agNoShow'],
    ['Card — Agendamentos a comparecer', 'agAExecutar'],
    ['Card — Agendamentos cancelados', 'agCancelados'],
    ['Card — Conversão — Total', 'agConversaoTotal'],
    ['Card — Conversão — Ativos', 'agConversaoAtivos'],
    ['Card — Conversão — Passivos', 'agConversaoPassivos'],
    ['Tabela — Por Cliente', TABELA_AG_CLIENTE],
    ['Tabela — Por Data Agendamento', TABELA_AGENDAMENTOS],
    ['Tabela — Consulta de agendamentos', TABELA_CONSULTA_AGEND],
  ]],
  ['Aba Por Data da O.S.', [
    ['Visualizações da aba', VISOES_PASSAGENS],
    ['Indicador — Taxa de Agendamento', 'gaugeAgendamentoOs'],
    ['Indicador — Taxa de Agendamento Ativo', 'gaugeAtivo'],
    ['Indicador — Taxa de Agendamento Passivo', 'gaugePassivo'],
    ['Indicador — Taxa de O.S. fora do Agendamento', 'gaugeAgNaoLigado'],
    ['Card — Quant. O.S. por data de abertura', 'osAbertura'],
    ['Alerta — O.S. pendentes', ALERTA_PENDENTES],
    ['Card — O.S. com agendamento', 'osAgendamento'],
    ['Card — Agendamentos ativos', 'agAtivos'],
    ['Card — Agendamentos passivos', 'agPassivos'],
    ['Card — O.S. estava no agendamento, não aberta por ele', 'osAgNaoLigado'],
    ['Card — O.S. canceladas', 'osCanceladas'],
    ['Card — Conversão — Total', 'conversaoTotal'],
    ['Card — Conversão — Ativos', 'conversaoAtivos'],
    ['Card — Conversão — Passivos', 'conversaoPassivos'],
    ['Tabela — Por Cliente', TABELA_OS_CLIENTE],
    ['Tabela — Por Data da O.S.', TABELA_PASSAGENS],
    ['Tabela — Consulta de O.S.', TABELA_CONSULTA_OS],
  ]],
  ['Aba Por Campanhas', [
    ['Indicador — Taxa de Agendamento', 'taxaAgendamento'],
    ['Indicador — Taxa de Contatos Encerrados', 'taxaEncerrados'],
    ['Indicador — Taxa de Conversão', 'taxaConversao'],
    ['Indicador — Taxa de No-show', 'taxaNoShow'],
    ['Card — Campanhas geradas', 'campanhas'],
    ['Card — Contatos gerados', 'contatos'],
    ['Card — Contatos agendados', 'agendados'],
    ['Card — Contatos encerrados', 'encerrados'],
    ['Card — Contatos a realizar', 'faltaContatar'],
    ['Quadro — Contatos agendados', 'quadroAgendados'],
    ['Quadro — Motivo de Encerramento', 'motivos'],
  ]],
  ['Aba Campanhas Geradas', [
    ['Tabela — Campanhas geradas', TABELA_CAMPANHAS],
  ]],
  ['Aba Contatos Gerados', [
    ['Tabela — Contatos gerados', TABELA_CONFERENCIA],
  ]],
]
export const MANUAL_GERAL = [
  {
    titulo: 'Visão geral',
    itens: [
      ['Para que serve', 'Acompanhar o Agendamento de Serviços do Pós-Venda: o resultado das campanhas de ativação do CRM (contatos agendados, encerrados e a realizar, motivos de encerramento), os agendamentos marcados e o seu desfecho (comparecido, a comparecer, no-show), e quantas O.S. vieram de agendamento (ativo ou passivo) e quanto faturaram.'],
      ['Trucks e Motos', 'As abas Por Data Agendamento e Por Data da O.S. somam a Caiobá Trucks (Dealer.net) e a Caiobá Motos — Campo Grande e Barretos (MicroWork); para ver só uma, use o filtro Empresas. As abas de campanhas são só da Trucks.'],
    ],
  },
  {
    titulo: 'Metas dos indicadores',
    itens: [
      ['Onde definir', 'Botão de engrenagem [[metas]] ao lado do botão Atualizar [[atualizar]] › menu Metas dos indicadores.'],
    ],
  },
]
