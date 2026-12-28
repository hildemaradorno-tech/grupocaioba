// Textos do botão ⓘ da Auditoria O.S. Aberta (24/12/2026), no formato de components/ConteudoInfo.jsx.
// Card: fórmula, fonte, colunas originais e o que entra/não entra. Gráfico e tabela: só de quais cards vêm os valores.
// Colunas = importação em AuditoriaOsAberto.jsx (Trucks: ROF001_OSABERTA; Motos: MicroWork). Mudou lá, mude aqui.
const T = 'Trucks: ROF001_OSABERTA', M = 'Motos: Relatório de O.S. em aberto (MicroWork)'
const fonte = `${T}\n${M}`
const colunas = (extraT = [], extraM = [], sistema = []) => [
  T, '• Empresa_Nome — empresa da O.S.', '• OS_Numero — número da O.S.', ...extraT, '• Total — valor total da O.S. (peças e serviços)',
  M, '• fantasiaempresa — empresa da O.S.', '• numero — número da O.S.', ...extraM, '• valortotal — valor total da O.S.',
  ...(sistema.length ? ['Conferência da auditoria no sistema', ...sistema] : []),
].join('\n')

const ABERTO = {
  formula: 'Total O.S. em Aberto = soma do valor de todas as O.S. da auditoria',
  detalhe: 'Qtde = quantidade dessas O.S.',
  fonte, colunas: colunas(),
  filtros: { fora: ['O.S. já fechadas na data da auditoria'], dentro: ['Todas as O.S. abertas no dia da importação da auditoria'] },
}
const SEM_VEICULO = {
  formula: 'O.S. Pendentes = soma do valor das O.S. em aberto sem o veículo na oficina',
  detalhe: '% = O.S. Pendentes ÷ Total O.S. em Aberto × 100',
  fonte, colunas: colunas([], [], ['• Na Oficina — Sim ou Não, marcado na conferência da auditoria']),
  filtros: { fora: ['O.S. com o veículo na oficina', 'O.S. ainda não conferidas'], dentro: ['O.S. marcadas com Na Oficina = Não'] },
}
const MAIS30 = {
  formula: 'O.S. > 30 Dias = soma do valor das O.S. abertas há 30 dias ou mais',
  detalhe: 'Dias = data da auditoria − data de criação da O.S.\n% = O.S. > 30 Dias ÷ Total O.S. em Aberto × 100',
  fonte, colunas: colunas(['• Data_Criacao — data em que a O.S. foi aberta'], ['• datahoraemissao — data em que a O.S. foi aberta'], ['• Data da Auditoria — dia em que a auditoria foi importada']),
  filtros: { fora: ['O.S. abertas há menos de 30 dias', 'O.S. sem data de criação'], dentro: ['O.S. com ou sem o veículo na oficina'] },
}
const painel = (card, info, pct) => ({
  aberto: ABERTO, total: info,
  pct: { formula: `% Vlr ${pct} = ${card} ÷ Total O.S. em Aberto × 100`, cards: [[`Total ${card}`], ['Total O.S. em Aberto']] },
  porConsultor: { cards: [['Total O.S. em Aberto', 'as de cada consultor'], [`Total ${card}`, 'as de cada consultor'], ['Reincidência', `as de ${card} que já apareceram em auditorias anteriores da mesma empresa`]] },
  rosca: { cards: [[`Total ${card}`, 'separadas por consultor']] },
  porTipo: { cards: [[`Total ${card}`, 'separadas por tipo de O.S.']] },
  porSituacao: { cards: [[`Total ${card}`, 'separadas pela situação informada na auditoria']] },
  tabela: { cards: [[`Total ${card}`, 'uma linha por O.S.']] },
})
export const INFO_AUD = {
  aberto: ABERTO, semVeiculo: SEM_VEICULO, mais30: MAIS30,
  tabPendentes: { cards: [['Total O.S. pendentes', 'separadas por situação e tipo de O.S.']] },
  tabMais30: { cards: [['Total O.S. > 30 dias', 'separadas por situação e tipo de O.S.']] },
}
export const INFO_PAINEL = {
  pendentes: painel('O.S. Pendentes', SEM_VEICULO, 'Pendência'),
  mais30: painel('O.S. > 30 Dias', MAIS30, '> 30 Dias'),
}
