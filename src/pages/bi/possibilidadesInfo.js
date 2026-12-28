// Textos do botão ⓘ do BI Possibilidades - Sintonia do Dia (24/12/2026), no formato de components/ConteudoInfo.jsx.
// Indicador com relatório próprio: fórmula, fonte, colunas e o que entra/não entra. Total, tabela e gráfico: só de onde
// vêm os valores. Colunas Trucks = Medidas BI cadastradas (dim_medidas_bi); Motos = backend/services/biMotosMicroworkSync.js.
const bloco = (nome, ...cols) => [nome, ...cols.map(([c, d]) => `• ${c} — ${d}`)].join('\n')
const PEC_T = 'Trucks: RPR001 — Venda de Produtos', PEC_M = 'Motos: Vendas de Mercadorias (MicroWork)'
const SER_T = 'Trucks: REL_VENDARECEPCIONISTA — Venda de Serviços', SER_M = 'Motos: Vendas de Ordens de Serviço (MicroWork)'
const R042 = 'Trucks: ROF042 — Faturamento Serviços Produtivos', METAS = 'Planejamento de Metas'
const META = (o) => bloco(METAS, ['Meta', `meta aprovada de ${o}`])

const colPecas = (...v) => [
  bloco(PEC_T, ['EmpNome', 'empresa da venda'], ['NF_DataMov', 'data da Nota Fiscal'], ['NF_UsuNomVendedor', 'nome do vendedor'], ['NF_OsTipoDes', 'tipo da O.S. (vazio = venda no balcão)'], ...v.map(x => x[0])),
  bloco(PEC_M, ['nomefantasia', 'empresa da venda'], ['databaixa', 'data da baixa'], ['pessoavendedor', 'nome do vendedor'], ...v.map(x => x[1])),
].join('\n')
const V_PEC = [['NFItem_VlTotal', 'valor da peça vendida'], ['valortotalrequisicaoitem', 'valor da peça vendida']]
const L_PEC = [['NFItem_VlMargemCont', 'lucro da peça vendida'], ['valorlucro', 'lucro da peça vendida']]
const L_SER = [['margem_servico', 'lucro do serviço'], null] // Motos não têm coluna de lucro (ver MARGEM_MOTOS)
const colServ = (...v) => [
  bloco(SER_T, ['Empresa_Nome', 'empresa da O.S.'], ['NotaFiscal_DataEmissao', 'data da Nota Fiscal'], ['Usuario_Nome', 'nome do consultor'], ['TipoOS_Sigla', 'tipo da O.S.'], ...v.map(x => x[0]).filter(Boolean)),
  bloco(SER_M, ['fantasiaempresa', 'empresa da O.S.'], ['datahorabaixa', 'data da baixa'], ['pessoaconsultor', 'nome do consultor'], ['ostipo', 'tipo da O.S.'], ...v.map(x => x[1]).filter(Boolean)),
].join('\n')
const V_SER = [['tot_mo', 'valor do serviço'], ['totalservico / totalrevisao', 'valor do serviço e da revisão']]
const colProd = (t, m) => [
  bloco(R042, ['Empresa', 'empresa da O.S.'], ['NF Data', 'data da Nota Fiscal'], ['Produtivo', 'nome do mecânico'], ['O.S.', 'número da O.S.'], ...t),
  bloco(SER_M, ['fantasiaempresa', 'empresa da O.S.'], ['datahorabaixa', 'data da baixa'], ['tecniconome', 'nome do mecânico'], ['numero', 'número da O.S.'], ...m),
].join('\n')

const DEV = 'Devoluções de peças, descontando do valor', SEM_NF = 'O.S. sem Nota Fiscal emitida'
const SO_OFICINA = 'Peças vendidas no balcão, sem O.S.', SO_BALCAO = 'Peças vendidas em O.S. (ficam na Oficina)'
const METAS_FORA = 'Metas de mecânico, funilaria e terceiros (já estão na meta do consultor)'
const PROPORCIONAL = 'Meta = meta do mês na proporção dos dias úteis do período.'
const MARGEM_MOTOS = 'Motos: lucro do serviço = valor − 14,25% de impostos.'

const realPecas = (onde) => ({ // onde: total | balcao | oficina
  formula: `Realizado Peças % = Real Peças ÷ Meta Peças × 100`, detalhe: PROPORCIONAL,
  fonte: `${PEC_T}\n${PEC_M}\n${METAS}`, colunas: `${colPecas(V_PEC)}\n${META('peças')}`,
  filtros: { fora: onde === 'balcao' ? [SO_BALCAO] : onde === 'oficina' ? [SO_OFICINA, METAS_FORA] : [METAS_FORA], dentro: [DEV] },
})
const mrgPecas = (onde) => ({
  formula: '% Margem Peças = Lucro de Peças ÷ Real Peças × 100',
  fonte: `${PEC_T}\n${PEC_M}`, colunas: colPecas(V_PEC, L_PEC),
  filtros: { fora: onde === 'balcao' ? [SO_BALCAO] : onde === 'oficina' ? [SO_OFICINA] : [], dentro: onde === 'total' ? ['Peças do Balcão e da Oficina', DEV] : [DEV] },
})
const realServ = {
  formula: 'Realizado Serviços % = Real Serviços ÷ Meta Serviços × 100', detalhe: PROPORCIONAL,
  fonte: `${SER_T}\n${SER_M}\n${METAS}`, colunas: `${colServ(V_SER)}\n${META('serviços')}`,
  filtros: { fora: [SEM_NF, METAS_FORA] },
}
const mrgServ = {
  formula: '% Margem Serviços = Lucro de Serviços ÷ Real Serviços × 100', detalhe: MARGEM_MOTOS,
  fonte: `${SER_T}\n${SER_M}`, colunas: colServ(V_SER, L_SER),
  filtros: { fora: [SEM_NF] },
}
const pass = {
  formula: 'Passagens = quantidade de O.S. diferentes com Nota Fiscal emitida no período',
  fonte: `${SER_T}\n${SER_M}`, colunas: colServ([['OS_Codigo', 'número da O.S.'], ['numero', 'número da O.S.']]),
  filtros: { fora: [SEM_NF, 'A mesma O.S. repetida (conta uma vez só)'] },
}
const possib = (real) => ({
  formula: 'Possibilidades % = (Real ÷ Dias Trabalhados × Dias Úteis) ÷ Meta do mês × 100',
  detalhe: 'É quanto o mês deve fechar se o ritmo atual continuar.',
  cards: [[real, 'valor realizado'], ['Dias Úteis e Dias Trabalhados', 'cabeçalho da tela'], ['Meta do mês', 'meta cheia do Planejamento de Metas']],
})
const real2 = { formula: 'Realizado Total % = (Real Peças + Real Serviços) ÷ (Meta Peças + Meta Serviços) × 100', cards: [['Realizado Peças Acum %'], ['Realizado Serv. Acum %']] }
const ticket = (nome, soma, cards) => ({ formula: `Ticket Médio ${nome} = ${soma} ÷ Passagens`, cards: [...cards.map(c => [c]), ['Passagens']] })
const tickets = { ticketTotal: ticket('Total', '(Real Peças + Real Serviços)', ['Realizado Peças Acum %', 'Realizado Serv. Acum %']), ticketPecas: ticket('Peças', 'Real Peças', ['Realizado Peças Acum %']), ticketServicos: ticket('Serviços', 'Real Serviços', ['Realizado Serv. Acum %']) }

// Modo Oficina da aba Serviços: valores pelo mecânico que executou o serviço
const METAS_MEC = 'Metas dos consultores (neste modo vale a meta dos mecânicos)'
const PRODUTIVO = {
  pecas: { formula: 'Realizado Peças % = Real Peças ÷ Meta Peças × 100', detalhe: PROPORCIONAL, fonte: `${R042}\n${SER_M}\n${METAS}`,
    colunas: `${colProd([['Vl Produto', 'valor das peças aplicadas']], [['totalmercadoria', 'valor das peças aplicadas']])}\n${META('peças dos mecânicos')}`, filtros: { fora: [SO_OFICINA, SEM_NF, METAS_MEC] } },
  serv: { formula: 'Realizado Serviços % = Real Serviços ÷ Meta Serviços × 100', detalhe: PROPORCIONAL, fonte: `${R042}\n${SER_M}\n${METAS}`,
    colunas: `${colProd([['Vl Líquido', 'valor do serviço']], [['totalservico / totalrevisao', 'valor do serviço e da revisão']])}\n${META('serviços dos mecânicos')}`, filtros: { fora: [SEM_NF, METAS_MEC] } },
  mrgPecas: { formula: 'O relatório por mecânico não traz a margem das peças', detalhe: 'Para ver a margem de peças da Oficina, use o modelo de visualização Consultor.' },
  mrgServ: { formula: '% Margem Serviços = Lucro de Serviços ÷ Real Serviços × 100', detalhe: MARGEM_MOTOS, fonte: `${R042}\n${SER_M}`,
    colunas: colProd([['Vl Líquido', 'valor do serviço'], ['Vl. Diferença', 'lucro do serviço']], [['totalservico / totalrevisao', 'valor do serviço e da revisão']]), filtros: { fora: [SEM_NF] } },
  pass: { formula: 'Passagens = quantidade de O.S. diferentes com Nota Fiscal emitida no período', fonte: `${R042}\n${SER_M}`, colunas: colProd([], []),
    filtros: { fora: [SEM_NF, 'A mesma O.S. repetida (conta uma vez só)'] } },
}
const REF = [['Realizado Peças Acum %', 'Meta e Real de Peças'], ['Realizado Serv. Acum %', 'Meta e Real de Serviços'], ['Possibilidades %', 'Possibilidade'], ['% Margem Venda', 'Margens de Peças e Serviços']]

/** Indicadores e tabela das abas Total, Peças, Serviços e Margem. */
export const INFO_POSSIB = {
  total: {
    pecas: realPecas('total'), serv: realServ, total: real2, possib: possib('Realizado Total Acum %'),
    mrgBalcao: mrgPecas('balcao'), mrgOficina: mrgPecas('oficina'), mrgPecas: mrgPecas('total'), mrgServ,
    tabela: { cards: [...REF, ['Pass', 'O.S. diferentes com Nota Fiscal (mesmo card Passagens da aba Serviços)'], ['Ticket Médio', 'Real Total sem o Balcão ÷ Pass']] },
  },
  balcao: {
    pecas: { ...realPecas('balcao'), formula: 'Realizado Balcão % = Real Peças ÷ Meta Peças × 100' }, possib: possib('Realizado Balcão Acum %'), mrgBalcao: mrgPecas('balcao'),
    tabela: { cards: [['Realizado Balcão Acum %', 'Meta e Real de Peças'], ['Possibilidades %', 'Possibilidade'], ['% Margem Peças Balcão', 'Margem']] },
  },
  oficina: {
    pecas: realPecas('oficina'), serv: realServ, total: real2, possib: possib('Realizado Total Acum %'), mrgOficina: mrgPecas('oficina'), mrgServ, pass, ...tickets,
    tabela: { cards: [...REF, ['Passagens', 'Pass'], ['Ticket Médio Total', 'Ticket Médio']] },
  },
  produtivo: {
    pecas: PRODUTIVO.pecas, serv: PRODUTIVO.serv, total: real2, possib: possib('Realizado Total Acum %'), mrgOficina: PRODUTIVO.mrgPecas, mrgServ: PRODUTIVO.mrgServ, pass: PRODUTIVO.pass, ...tickets,
    tabela: { cards: [...REF.slice(0, 3), ['Passagens', 'Pass'], ['Ticket Médio Total', 'Ticket Médio']] },
  },
  margem: { tabela: { cards: [['% Margem Peças Balcão'], ['% Margem Peças Oficina'], ['% Margem de Serviços']].map(([c]) => [c, 'faturamento e margem por departamento e setor']) } },
}

/** Aba Evolução: por indicador escolhido em "Modo Visualização". */
const RP = ['Real Peças', 'mesmo valor do Realizado Peças, mês a mês'], RS = ['Real Serviços', 'mesmo valor do Realizado Serviços, mês a mês'], PS = ['Passagens', 'O.S. diferentes com Nota Fiscal']
export const INFO_EVOLUCAO = {
  realTotal: { formula: 'Real Total = Real Peças + Real Serviços', cards: [RP, RS] },
  realPecas: { formula: 'Real Peças = soma do valor das peças vendidas no mês', cards: [RP] },
  realServicos: { formula: 'Real Serviços = soma do valor dos serviços com Nota Fiscal no mês', cards: [RS] },
  margemServicos: { formula: 'Margem Serviços = Lucro de Serviços ÷ Real Serviços × 100', cards: [['% Margem de Serviços', 'mês a mês']] },
  margemPecas: { formula: 'Margem Peças = Lucro de Peças ÷ Real Peças × 100', cards: [['% Margem Peças', 'mês a mês']] },
  passagens: { formula: 'Passagens = quantidade de O.S. diferentes com Nota Fiscal no mês', cards: [['Passagens', 'mesmo card da aba Serviços']] },
  ticketPecas: { formula: 'Ticket Peças = Real Peças ÷ Passagens', detalhe: 'Só a Oficina.', cards: [RP, PS] },
  ticketServicos: { formula: 'Ticket Serviços = Real Serviços ÷ Passagens', detalhe: 'Só a Oficina.', cards: [RS, PS] },
  ticketTotal: { formula: 'Ticket Total = (Real Peças + Real Serviços) ÷ Passagens', detalhe: 'Só a Oficina.', cards: [RP, RS, PS] },
  coefPecas: { formula: 'Coef. Peças = Real Peças ÷ Real Serviços', detalhe: 'Só a Oficina.', cards: [RP, RS] },
  coefServicos: {
    formula: 'Coef. Serviços = Real Serviços ÷ Horas Vendidas', cards: [RS],
    fonte: `${R042}\n${SER_M}`,
    colunas: [bloco(R042, ['NF Data', 'data da Nota Fiscal'], ['Produtivo', 'nome do mecânico'], ['Hr. Vend.', 'horas vendidas do serviço']), bloco(SER_M, ['datahorabaixa', 'data da baixa'], ['tecniconome', 'nome do mecânico'], ['tmoservicocentesimal', 'horas vendidas do serviço'])].join('\n'),
    filtros: { fora: ['Horas sem mecânico definido', 'Motos: serviços de terceiros e cortesias (só entra a revisão gratuita)'] },
  },
}

/** Aba Passagens (Tempo na Oficina). */
const EXCEL = 'Trucks: ROF001_OSAberta_Excel — O.S. da oficina'
const tempoBase = {
  fonte: `${SER_T}\n${EXCEL}\n${SER_M}`,
  colunas: [
    bloco(SER_T, ['OS_Codigo', 'número da O.S.'], ['NotaFiscal_DataEmissao', 'data da Nota Fiscal']),
    bloco(EXCEL, ['Empresa', 'empresa da O.S.'], ['OS Numero', 'número da O.S.'], ['Data Criacao', 'data em que a O.S. foi aberta']),
    bloco(SER_M, ['numero', 'número da O.S.'], ['dataemissao', 'data em que a O.S. foi aberta'], ['databaixa', 'data da Nota Fiscal']),
  ].join('\n'),
  filtros: { fora: ['O.S. ainda em aberto, sem Nota Fiscal', 'O.S. canceladas', 'O.S. sem data de abertura'] },
}
const DIAS = 'Dias = data da Nota Fiscal − data de abertura da O.S.'
export const INFO_TEMPO = {
  prazo: { formula: '% Realizado = O.S. que saíram dentro do prazo ÷ total de O.S. faturadas no período × 100', detalhe: DIAS, ...tempoBase },
  media: { formula: 'Média de dias = soma dos dias na oficina ÷ quantidade de O.S. faturadas no período', detalhe: DIAS, ...tempoBase },
  faixas: { cards: [['Média de dias na oficina', 'as mesmas O.S., separadas por quantidade de dias']] },
  arvore: { cards: [['Média de dias na oficina', 'separada por setor, tipo interno e tipo de O.S.']] },
  lista: { cards: [['Média de dias na oficina', 'uma linha por O.S. e tipo']] },
}
