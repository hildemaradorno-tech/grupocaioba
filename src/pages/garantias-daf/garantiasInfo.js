// Textos do botão ⓘ do BI Garantias DAF (24/12/2026), no formato de components/ConteudoInfo.jsx.
// Card: fórmula, fonte, colunas originais e o que entra/não entra. Gráfico e tabela: só de quais cards vêm os valores.
// Colunas = backend/services/sharepointGarantias.js, sharepointMecanico.js e sharepointFinanceiro.js.
const lista = (nome, ...cols) => [nome, ...cols.map(([c, d]) => `• ${c} — ${d}`)].join('\n')
const so = (card, oQue) => ({ cards: [[card, oQue]] })

// ── Na Oficina (Em Andamento) ──
const R1 = 'ROF001_OSABERTA — O.S. em aberto', R36 = 'ROF036 — Cartão Tarefa'
const NAO_GARANTIA = 'O.S. que não são de garantia (cliente, interna, revisão etc.)'
const colOficina = (...extra) => lista(R1, ['Empresa_Nome', 'empresa da O.S.'], ['OS_Numero', 'número da O.S.'], ['TipoOS_Sigla', 'tipo da O.S.'], ...extra)
const TOTAL = ['Total', 'valor total da O.S. (peças e serviços)'], CRIACAO = ['Data_Criacao', 'data em que a O.S. foi aberta']
export const INFO_OFICINA = {
  total: {
    formula: 'Total na Oficina = soma do valor das O.S. de garantia em aberto',
    fonte: R1, colunas: colOficina(TOTAL), filtros: { fora: [NAO_GARANTIA] },
  },
  mais: {
    formula: 'Mais de N dias = soma do valor das O.S. de garantia abertas há mais dias que o prazo',
    detalhe: 'Dias = hoje − data de criação da O.S.\nPrazo = Dias na Oficina, da engrenagem Regras do Sistema.',
    fonte: R1, colunas: colOficina(CRIACAO, TOTAL), filtros: { fora: [NAO_GARANTIA, 'O.S. dentro do prazo', 'O.S. sem data de criação'] },
  },
  tempo: {
    formula: 'Tempo Médio na Oficina = soma dos dias de cada O.S. ÷ quantidade de O.S.',
    detalhe: 'Dias = hoje − data de criação da O.S.',
    fonte: R1, colunas: colOficina(CRIACAO), filtros: { fora: [NAO_GARANTIA, 'O.S. sem data de criação'] },
  },
  mecanico: {
    formula: 'Encerradas pelo mecânico = soma do valor das O.S. de garantia que o mecânico já encerrou e continuam abertas',
    fonte: `${R1}\n${R36}`,
    colunas: `${colOficina(TOTAL)}\n${lista(R36, ['Empresa', 'empresa da O.S.'], ['OS Número', 'número da O.S.'], ['Tipo', 'tipo da O.S.'], ['Término', 'data e hora em que o mecânico terminou o serviço'], ['Oficina Serviço Status Andamento', 'situação do serviço'])}`,
    filtros: { fora: [NAO_GARANTIA, 'O.S. com algum serviço ainda não encerrado', 'O.S. sem marcação do mecânico'], dentro: ['O.S. com todos os serviços marcados como encerrados'] },
  },
  empresa: so('Total na Oficina', 'separado por empresa'),
  tipoQtd: so('Total na Oficina', 'quantidade de O.S. separada por tipo de garantia'),
  tipoValor: so('Total na Oficina', 'valor separado por tipo de garantia'),
  bolhas: so('Total na Oficina', 'separado por dias em aberto e faixa de valor'),
  tabela: so('Total na Oficina', 'uma linha por O.S.'),
}

// ── Com Garantista (Em Aberto) ──
const RX = 'ROF001_OSAberta_Excel — O.S. encerradas na oficina', SIS = 'Controle de Garantias (sistema)'
const colAberto = (r = [], s = []) => `${lista(RX, ['Empresa', 'empresa da O.S.'], ['OS Numero', 'número da O.S.'], ['Produto', 'valor das peças'], ['Servico', 'valor dos serviços'], ...r)}${s.length ? `\n${lista(SIS, ...s)}` : ''}`
const STATUS = ['Status', 'status da garantia informado no Controle']
const SAIU = 'Garantias com Nota Fiscal emitida ou já enviadas à fábrica (ficam no Histórico de O.S.)', SEM_DATA = 'O.S. sem data de criação'
const fonteAb = `${RX}\n${SIS}`, DC = ['Data Criacao', 'data em que a O.S. foi aberta']
const doStatus = (nome, quais, entra) => ({
  formula: `${nome} = soma de peças + serviços das garantias ${quais}`,
  fonte: fonteAb, colunas: colAberto([DC], [STATUS]), filtros: { fora: [SAIU, 'Garantias em outros status', SEM_DATA], dentro: entra },
})
export const INFO_ABERTO = {
  digitacao: doStatus('A Digitar', 'que ainda não foram digitadas na DAF', ['Status A — Em Análise, no prazo ou com a digitação atrasada']),
  andamento: doStatus('Em andamento', 'aguardando a DAF ou já aprovadas', ['Garantias digitadas, aguardando a DAF', 'Garantias aprovadas que ainda não foram faturadas']),
  recusada: doStatus('Recusas', 'recusadas pela DAF', ['Status FR — Financeiro RECUSADO', 'Status Z — Processo recusado']),
  total: {
    formula: 'Total Aberto = Peças + Serviços de todas as garantias em aberto',
    fonte: fonteAb, colunas: colAberto([], [STATUS]), filtros: { fora: [SAIU], dentro: ['Garantias a digitar, em andamento e recusadas', SEM_DATA] },
  },
  tempo: {
    formula: 'Tempo de garantia em aberto = soma dos dias de cada garantia ÷ quantidade de garantias',
    detalhe: 'Dias = hoje − data de criação da O.S.', ...so('Total Aberto', 'as mesmas garantias em aberto'),
  },
  recusasPct: { formula: 'Recusas de garantia = Qtde O.S. de Recusas ÷ Qtde O.S. do Total Aberto × 100', cards: [['Recusas'], ['Total Aberto']] },
  grafDigitacao: so('A Digitar', 'separado pelo prazo de digitação'),
  grafAndamento: so('Em andamento', 'separado por aguardando DAF e aprovada, no prazo e fora do prazo'),
  grafRecusada: so('Recusas', 'separado pelo prazo'),
  empresa: so('Total Aberto', 'valor separado por empresa'),
  tipo: so('Total Aberto', 'quantidade de O.S. separada por tipo de garantia'),
  bolhas: so('Total Aberto', 'separado por dias desde a abertura e faixa de valor'),
  status: { cards: [['A Digitar', 'por mês de criação da O.S.'], ['Em andamento', 'por mês de criação da O.S.'], ['Recusas', 'por mês de criação da O.S.']] },
  tabela: so('Total Aberto', 'uma linha por O.S.'),
}

// ── Títulos a Receber (Faturadas) ──
const R3 = 'RFN003 — Posição Analítico a Receber'
const colTit = (venc) => lista(R3, ['Empresa', 'empresa do título'], ['Nro Titulo', 'número do título'], ['Tipo de Título', 'tipo do título'], ...(venc ? [['Vencto.', 'data de vencimento do título']] : []), ['Saldo', 'valor do título ainda não recebido'])
const NAO_TIT = 'Títulos que não são de garantia (tipos fora da lista Tipos de Título, na engrenagem)', SEM_VENC = 'Títulos sem data de vencimento'
const tit = (formula, venc, fora = [], dentro) => ({ formula, fonte: R3, colunas: colTit(venc), filtros: { fora: [NAO_TIT, ...fora], dentro } })
export const INFO_TITULOS = {
  vencidos: tit('Vencidos = soma do saldo dos títulos com vencimento antes de hoje', true, [SEM_VENC]),
  hoje: tit('Vence Hoje = soma do saldo dos títulos com vencimento hoje', true, [SEM_VENC]),
  aVencer: tit('A Vencer = soma do saldo dos títulos com vencimento depois de hoje', true, [SEM_VENC]),
  total: tit('Total de Títulos = soma do saldo de todos os títulos de garantia', false, [], [SEM_VENC]),
  empresa: so('Total de Títulos', 'separado por empresa'),
  tipo: so('Total de Títulos', 'separado por tipo de título'),
  pivot: { cards: [['Vencidos'], ['Vence Hoje'], ['A Vencer']].map(([c]) => [c, 'por tipo de título e mês de vencimento']) },
  tabela: so('Total de Títulos', 'uma linha por título'),
}
