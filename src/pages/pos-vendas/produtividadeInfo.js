// Textos do botão ⓘ do Resumo dos Indicadores de Produtividade, no formato de components/ConteudoInfo.jsx
// (24/12/2026, pedido do usuário — mesmo modelo dos outros BIs). Cards: fórmula, fonte, base de cálculo (colunas com o
// nome original do relatório) e o que entra/não entra. Velocímetros e gráficos: só de quais cards vêm os valores.
// Colunas e exclusões = backend/services/produtividadeSync.js: mudou lá, mude aqui.

const bloco = (nome, ...linhas) => [nome, ...linhas.map(([c, d]) => `• ${c} — ${d}`)].join('\n')
const R096 = 'Trucks: ROF096 — Fechamento Cartão Produção'
const R036 = 'Trucks: ROF036 — Cartão Tarefa'
const RGOS = 'Trucks: RELATORIOGERALOS — Relatório Geral de O.S.'
const R042 = 'Trucks: ROF042 — Faturamento Serviços Produtivos'
const MW342 = 'Motos: Apontamentos (MicroWork)'
const MW190 = 'Motos: Relatório Geral de O.S. (MicroWork)'
const MW188 = 'Motos: Vendas de Serviços (MicroWork)'

const SO_OFICINA = 'Mecânicos que não estão no cadastro de Funcionários como Oficina, setor Mecânica'
const SEM_NOME = 'Horas sem mecânico definido'
const TERCEIRO = 'Serviços de terceiros'
const CORTESIA = 'Motos: cortesias (só entra a revisão gratuita)'

const reais = {
  formula: 'Horas Disponíveis Reais = horas disponíveis dos mecânicos − ausências',
  fonte: `${R096}\n${MW342}`,
  colunas: [
    bloco(R096, ['Empresa_Nome', 'empresa do mecânico'], ['Usuario_Nome', 'nome do mecânico'], ['Data', 'dia trabalhado'], ['disponiveis', 'horas disponíveis, já sem as ausências']),
    bloco(MW342, ['descricaoreduzida', 'empresa do mecânico'], ['pessoatecnico', 'nome do mecânico'], ['datainicialapontamento', 'dia trabalhado'], ['temporealcentesimal', 'horas disponíveis, já sem as ausências']),
  ].join('\n'),
  filtros: { fora: [SO_OFICINA, SEM_NOME] },
}

const colEnc = (trucks, motos) => [
  bloco(R036, ['Empresa', 'empresa da O.S.'], ['OS Número', 'número da O.S.'], ['Produtivo', 'nome do mecânico'], ['Data', 'data do serviço'], ['TMO', 'serviço executado'], trucks),
  bloco(MW342, ['descricaoreduzida', 'empresa da O.S.'], ['numero', 'número da O.S.'], ['pessoatecnico', 'nome do mecânico'], ['datainicialapontamento', 'data do serviço'], ['servico', 'serviço executado'], motos),
].join('\n')
const colFat = (pessoaT, pessoaM, trucks, motos) => [
  bloco(R042, ['Empresa', 'empresa da O.S.'], ['O.S.', 'número da O.S.'], pessoaT, ['NF Data', 'data da Nota Fiscal'], ['TMO Referência', 'serviço executado'], ...trucks),
  bloco(MW188, ['fantasiaempresa', 'empresa da O.S.'], ['numero', 'número da O.S.'], pessoaM, ['datahorabaixa', 'data da baixa'], ['servicomercadoria', 'serviço executado'], ...motos),
].join('\n')
const MEC_T = ['Produtivo', 'nome do mecânico'], MEC_M = ['tecniconome', 'nome do mecânico']
const CON_T = ['Consultor', 'nome do consultor'], CON_M = ['pessoaconsultor', 'nome do consultor']
const VEND_T = ['Hr. Vend.', 'horas vendidas do serviço'], VEND_M = ['tmoservicocentesimal', 'horas vendidas do serviço']

const VEND = {
  aplic: {
    formula: 'Horas Aplicadas = tempo dos serviços das O.S. abertas no período',
    fonte: `${RGOS}\n${MW190}`,
    colunas: [
      bloco(RGOS, ['Empresa', 'empresa da O.S.'], ['OS Numero', 'número da O.S.'], ['Data Criacao da OS', 'data em que a O.S. foi aberta'], ['Produtivo Nome', 'nome do mecânico'], ['TMO Referencia', 'código do serviço'], ['Tempo Vendido', 'tempo do serviço em horas']),
      bloco(MW190, ['fantasiaempresa', 'empresa da O.S.'], ['numero', 'número da O.S.'], ['datahoraemissao', 'data em que a O.S. foi aberta'], ['tecniconome', 'nome do mecânico'], ['servicomercadoria', 'serviço da O.S.'], ['tmoservicocentesimal', 'tempo do serviço em horas']),
    ].join('\n'),
    filtros: { fora: [SO_OFICINA, TERCEIRO, 'Trucks: o mesmo serviço repetido na mesma O.S. (conta uma vez só)'], dentro: ['Serviços ainda sem mecânico definido na O.S.'] },
  },
  enc: {
    formula: 'Horas Vendidas = tempo vendido dos serviços que o mecânico encerrou no período',
    fonte: `${R036}\n${MW342}`,
    colunas: colEnc(['Tempo Vendido', 'horas vendidas do serviço'], ['temposervicocentesimal', 'horas vendidas do serviço']),
    filtros: { fora: [SO_OFICINA, SEM_NOME, TERCEIRO], dentro: ['Serviços encerrados que ainda não têm Nota Fiscal'] },
  },
  fat: {
    formula: 'Horas Vendidas = tempo vendido dos serviços com Nota Fiscal emitida no período',
    fonte: `${R042}\n${MW188}`,
    colunas: colFat(MEC_T, MEC_M, [VEND_T], [VEND_M]),
    filtros: { fora: [SO_OFICINA, SEM_NOME, TERCEIRO, 'Serviços sem Nota Fiscal emitida', CORTESIA] },
  },
}
const GASTO = {
  enc: {
    formula: 'Horas Gastas = tempo que o mecânico levou nos serviços que encerrou no período',
    fonte: `${R036}\n${MW342}`,
    colunas: colEnc(['Gasto', 'horas gastas no serviço'], ['tempogastocentesimal', 'horas gastas no serviço']),
    filtros: VEND.enc.filtros,
  },
  fat: {
    formula: 'Horas Gastas = tempo que o mecânico levou nos serviços com Nota Fiscal emitida no período',
    fonte: `${R042}\n${MW188}`,
    colunas: colFat(MEC_T, MEC_M, [['Hr. Total', 'horas gastas no serviço']], [['tempogastocentesimal', 'horas gastas no serviço']]),
    filtros: VEND.fat.filtros,
  },
}

/** Modo Mecânicos, pelo Tipo de Horas escolhido (aplic | enc | fat). */
export function infoMecanicos(vis) {
  return {
    reais, vend: VEND[vis], gasto: GASTO[vis],
    eficiencia: { formula: 'Eficiência = Horas Vendidas ÷ Horas Gastas × 100', cards: [['Horas Vendidas'], ['Horas Gastas']] },
    eficacia: { formula: 'Eficácia = Horas Vendidas ÷ Horas Disponíveis Reais × 100', cards: [['Horas Vendidas'], ['Horas Disponíveis Reais']] },
    produtividade: { formula: 'Produtividade = Horas Gastas ÷ Horas Disponíveis Reais × 100', cards: [['Horas Gastas'], ['Horas Disponíveis Reais']] },
    produtividadeAplic: { formula: 'Produtividade = Horas Aplicadas ÷ Horas Disponíveis Reais × 100', cards: [['Horas Aplicadas'], ['Horas Disponíveis Reais']] },
  }
}
/** Gráfico por Box: os mesmos cards do velocímetro, com as horas dos mecânicos de cada Box. */
export const infoPorBox = (info) => ({ cards: info.cards.map(([card]) => [card, 'separadas por Box']) })

const FORA_CONS = [SEM_NOME, TERCEIRO, 'Serviços sem Nota Fiscal emitida', CORTESIA, 'O.S. do consultor em empresa diferente da empresa da meta dele']
/** Modo Consultores (sempre pela Nota Fiscal emitida). */
export const INFO_CONSULTORES = {
  meta: {
    formula: 'Meta Horas = % do consultor × soma das metas de horas dos mecânicos',
    detalhe: 'Mecânicos da mesma empresa e setor do consultor. Meta do mecânico = Horas Disponíveis × Produtividade %.',
    fonte: 'Planejamento de Metas (Serviços — Mecânico e Serviços — Consultor)',
    colunas: [
      bloco('Serviços — Mecânico', ['Horas Disponíveis', 'horas disponíveis do mecânico no mês'], ['Produtividade %', 'produtividade planejada do mecânico']),
      bloco('Serviços — Consultor', ['%', 'parte da meta que cabe ao consultor']),
    ].join('\n'),
    filtros: { fora: ['Metas ainda não aprovadas', 'Setores Funilaria/Pintura e Montagem/Revisão Entrega'] },
  },
  reais,
  fat: {
    formula: 'Horas Faturadas = tempo vendido dos serviços com Nota Fiscal emitida nas O.S. dos consultores',
    fonte: `${R042}\n${MW188}`,
    colunas: colFat(CON_T, CON_M, [VEND_T], [VEND_M]),
    filtros: { fora: FORA_CONS },
  },
  vlHora: {
    formula: 'Vlr. Hora Vendida = Vlr. Serviços ÷ Horas Faturadas',
    fonte: `${R042}\n${MW188}`,
    colunas: colFat(CON_T, CON_M, [VEND_T, ['Vl Líquido', 'valor do serviço na Nota Fiscal']], [VEND_M, ['totalservico / totalrevisao', 'valor do serviço e da revisão']]),
    filtros: { fora: FORA_CONS },
  },
  produtividade: { formula: 'Produtividade = Horas Faturadas ÷ Horas Disponíveis Reais × 100', cards: [['Horas Faturadas'], ['Horas Disponíveis Reais']] },
  porConsultor: { cards: [['Horas Faturadas', 'as de cada consultor'], ['Horas Disponíveis Reais', 'as da empresa do consultor, divididas pela meta de cada um']] },
}

// ── Abas Mecânicos, Consultores e Evolução: tabelas e gráficos só citam os cards do Resumo ──────────────────────
const nomeVend = (vis) => (vis === 'aplic' ? 'Horas Aplicadas' : 'Horas Vendidas')
const META_MEC = ['Meta Horas', 'do Planejamento de Metas: Horas Disponíveis × Produtividade % do mecânico, só metas aprovadas']
const AUSENTES = ['Hr. Ausentes', 'Hr. Disp. − Hr. Disp. Reais']
const VALOR = ['Vlr. Serviços', 'valor dos serviços com Nota Fiscal emitida']

/** Tabela por Box e mecânico (aba Mecânicos) e tabela mensal da Evolução. */
export const infoTabelaMecanicos = (vis, mensal = false) => ({
  cards: [
    META_MEC, ['Horas Disponíveis Reais'], AUSENTES, [nomeVend(vis)],
    ...(vis === 'aplic' ? [] : [['Horas Gastas'], ['Eficiência, Eficácia e Produtividade', 'mesmas fórmulas do Resumo, com as horas de cada linha']]),
    ...(vis === 'aplic' ? [['Eficácia', 'Horas Aplicadas ÷ Horas Disponíveis Reais (no Resumo se chama Produtividade)']] : []),
    ...(vis === 'fat' || mensal ? [VALOR, [mensal ? 'Vlr. MO/Hr' : 'Vlr. Hora Vendida', `Vlr. Serviços ÷ ${nomeVend(vis)}`]] : []),
  ],
})
/** Gráfico da Evolução (mecânicos): o indicador escolhido, por dia ou por mês. */
export function infoEvolucaoMecanicos(ind, vis, quando) {
  const t = infoMecanicos(vis)
  // Em Horas Aplicadas não há Horas Gastas: só a Eficácia tem valor.
  const base = vis === 'aplic' && ind === 'eficacia'
    ? { formula: 'Eficácia = Horas Aplicadas ÷ Horas Disponíveis Reais × 100', cards: t.produtividadeAplic.cards } : t[ind]
  return { formula: base.formula, cards: base.cards.map(([card]) => [card, `do Resumo, separadas por ${quando}`]) }
}
export const INFO_TABELA_CONSULTORES = {
  cards: [
    ['Meta Horas'], ['Horas Disponíveis Reais', 'as da empresa do consultor, divididas pela meta de cada um'], ['Horas Faturadas'],
    ['% Produtividade dos consultores'], VALOR, ['Vlr. Hora Vendida'],
  ],
}
/** Gráfico da Evolução (consultores), por indicador: prod | fat | vl | vlHora. */
export const infoEvolucaoConsultores = (ind, quando) => ({
  prod: { formula: INFO_CONSULTORES.produtividade.formula, cards: INFO_CONSULTORES.produtividade.cards.map(([c]) => [c, `do Resumo, separadas por ${quando}`]) },
  fat: { cards: [['Horas Faturadas', `do Resumo, separadas por ${quando}`]] },
  vl: { cards: [['Vlr. Hora Vendida', `o Vlr. Serviços usado neste card, separado por ${quando}`]] },
  vlHora: { formula: INFO_CONSULTORES.vlHora.formula, cards: [['Vlr. Hora Vendida', `do Resumo, separado por ${quando}`]] },
}[ind])
export const INFO_APLICADAS_TIPO = { cards: [['Horas Aplicadas', 'separadas pelo tipo de O.S. interno']] }

// ── Análise de Horas (AbaEncerradoFaturado.jsx e AbaNaoCobrado.jsx) ─────────────────────────────────────────────
const R101 = 'Trucks: ROF101 — Serviços Executados Não Cobrados'
const MWCOR = 'Motos: API - TMO CORTESIA (MicroWork)'
const NC_COLUNAS = [
  bloco(R101, ['Descricao', 'empresa da O.S.'], ['OSNumero', 'número da O.S.'], ['Produtivo', 'nome do mecânico'], ['TipoOS', 'tipo da O.S.'], ['DataCriacao', 'data em que a O.S. foi aberta'], ['Servico', 'serviço executado'], ['Horas', 'horas do serviço'], ['ValorTotal', 'valor do serviço não cobrado']),
  bloco(MWCOR, ['empresa', 'empresa da O.S.'], ['numero', 'número da O.S.'], ['tecniconome', 'nome do mecânico'], ['ostipo', 'tipo da O.S.'], ['databaixa', 'data da baixa'], ['servicomercadoria', 'serviço executado'], ['tmoservicocentesimal', 'horas do serviço'], ['totalcortesia', 'valor do serviço não cobrado']),
].join('\n')
const ENC_FONTE = VEND.enc.fonte, FAT_FONTE = VEND.fat.fonte
const LIGA = 'O encerramento e a Nota Fiscal são ligados pela empresa e pelo número da O.S.'
const FAT_COLUNAS = colFat(MEC_T, MEC_M, [VEND_T, ['Vl Líquido', 'valor do serviço na Nota Fiscal']], [VEND_M, ['totalservico / totalrevisao', 'valor do serviço e da revisão']])
const FORA_ANALISE = [SO_OFICINA, SEM_NOME, TERCEIRO]
const TOTAL_ENC = 'Hr. Vendidas encerradas no período', TOTAL_FAT = 'Hr. Faturadas no período'

export const INFO_ANALISE = {
  enc: {
    total: {
      formula: 'Encerradas = Faturado no mês + Faturado mês posterior + Não cobrado + Falta faturar',
      detalhe: 'Horas vendidas dos serviços que o mecânico encerrou no período. Valor = horas × valor da hora na Nota Fiscal da O.S.; sem Nota Fiscal, o valor médio da hora na empresa.',
      fonte: ENC_FONTE, colunas: VEND.enc.colunas, filtros: { fora: FORA_ANALISE },
    },
    fatm: {
      formula: 'Faturado no mês = horas encerradas com Nota Fiscal no mesmo mês do encerramento',
      detalhe: LIGA, fonte: `${ENC_FONTE}\n${FAT_FONTE}`, colunas: FAT_COLUNAS,
      filtros: { fora: ['Parte não cobrada da O.S.'], dentro: ['O.S. com Nota Fiscal emitida antes do encerramento'] },
    },
    fatp: {
      formula: 'Faturado mês posterior = horas encerradas com Nota Fiscal em um mês seguinte',
      detalhe: LIGA, fonte: `${ENC_FONTE}\n${FAT_FONTE}`, colunas: FAT_COLUNAS, filtros: { fora: ['Parte não cobrada da O.S.'] },
    },
    nc: {
      formula: 'Não cobrado = parte das horas encerradas que não será cobrada do cliente',
      detalhe: 'As horas não cobradas da O.S. são divididas entre os serviços encerrados dela, no máximo até o total encerrado.',
      fonte: `${R101}\n${MWCOR}`, colunas: NC_COLUNAS, filtros: { fora: [TERCEIRO, SEM_NOME, 'Motos: revisões de 1.000 km e 6.000 km (faturadas depois em lote)'] },
    },
    nao: {
      formula: 'Falta faturar = horas encerradas em O.S. que ainda não têm Nota Fiscal',
      detalhe: 'Valor estimado: horas × valor médio da hora na empresa (Vlr. Serviços ÷ Horas Faturadas do período).',
      fonte: `${ENC_FONTE}\n${FAT_FONTE}`, colunas: VEND.enc.colunas, filtros: { fora: [...FORA_ANALISE, 'Parte não cobrada da O.S.'] },
    },
  },
  fat: {
    total: {
      formula: 'Faturadas = tempo vendido dos serviços com Nota Fiscal emitida no período',
      detalhe: 'Valor = Vlr. Serviços da Nota Fiscal.',
      fonte: FAT_FONTE, colunas: FAT_COLUNAS, filtros: { fora: [...FORA_ANALISE, CORTESIA] },
    },
    mesmo: { formula: 'Horas faturadas que o mecânico encerrou no mesmo mês da Nota Fiscal', detalhe: `${LIGA} O.S. encerrada em mais de um mês é dividida pelas horas de cada mês.`, fonte: `${FAT_FONTE}\n${ENC_FONTE}`, colunas: VEND.enc.colunas },
    antes: { formula: 'Horas faturadas que o mecânico encerrou em meses antes da Nota Fiscal', detalhe: `${LIGA} O.S. encerrada em mais de um mês é dividida pelas horas de cada mês.`, fonte: `${FAT_FONTE}\n${ENC_FONTE}`, colunas: VEND.enc.colunas },
    sem: { formula: 'Horas faturadas em O.S. sem nenhum tempo encerrado pelo mecânico', fonte: `${FAT_FONTE}\n${ENC_FONTE}`, colunas: FAT_COLUNAS, filtros: { dentro: ['O.S. encerrada antes de janeiro/2025 (início dos dados)'] } },
  },
}
/** Tabelas da Análise de Horas: os cards de cima, separados por tipo ou mecânico. */
export const infoTabelaAnalise = (sentido, cats, por) => ({
  cards: [[sentido === 'enc' ? TOTAL_ENC : TOTAL_FAT], ...cats.map(([, rot]) => [rot])].map(([c]) => [c, `por ${por}`]),
})
const ncBase = { fonte: `${R101}\n${MWCOR}`, colunas: NC_COLUNAS, filtros: INFO_ANALISE.enc.nc.filtros }
const NC = 'Não cobrado no período'
export const INFO_NAO_COBRADO = {
  [NC]: { formula: 'Não cobrado = soma das horas e do valor dos serviços executados e não cobrados', ...ncBase },
  'O.S. com serviço não cobrado': { formula: 'Quantidade de O.S. diferentes com pelo menos um serviço não cobrado', ...ncBase },
  'Mecânicos': { formula: 'Quantidade de mecânicos com serviço não cobrado', ...ncBase },
  'Tipos de O.S. interno': { formula: 'Quantidade de tipos de O.S. interno com serviço não cobrado', ...ncBase },
}
export const infoNaoCobradoPor = (por) => ({ cards: [[NC, `separado por ${por}`]] })
