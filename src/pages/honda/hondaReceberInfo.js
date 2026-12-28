// Textos do botão ⓘ do Contas a Receber HONDA (24/12/2026), no formato de components/ConteudoInfo.jsx.
// Cards: fórmula, fonte, colunas e o que entra/não entra. Gráfico e tabelas: só de quais cards vêm os valores.
const base = {
  fonte: 'Contas a receber de garantias Honda (MicroWork)',
  colunas: [
    '• nomefantasia — empresa do título', '• portador — tipo do título: Garantia, Revisão Gratuita ou Seguradora',
    '• vencimento — data de vencimento do título', '• aberto — valor do título ainda não recebido',
  ].join('\n'),
}
const OUTROS = 'Títulos de outros portadores (só Garantia, Revisão Gratuita e Seguradora)'
const SEM_VENC = 'Títulos sem data de vencimento'
const card = (formula, fora, dentro) => ({ formula, detalhe: 'A quantidade é o número desses títulos.', ...base, filtros: { fora, dentro } })

export const INFO_RESUMO_HONDA = {
  anteriores: card('Meses anteriores = soma do valor em aberto dos títulos vencidos antes do mês atual', [OUTROS, SEM_VENC, 'Títulos do mês atual e dos meses seguintes']),
  atual: card('Mês atual = soma do valor em aberto dos títulos com vencimento no mês atual', [OUTROS, SEM_VENC, 'Títulos de outros meses'], ['Títulos do mês que já venceram e os que ainda vão vencer']),
  avencer: card('A vencer = soma do valor em aberto dos títulos com vencimento nos próximos meses', [OUTROS, SEM_VENC, 'Títulos do mês atual']),
  total: card('Total em aberto = soma do valor em aberto de todos os títulos', [OUTROS], [SEM_VENC]),
  grafico: { cards: [['Total em aberto', 'separado pelo mês de vencimento'], ['Card selecionado', 'quando um card está clicado, só os títulos dele']] },
  porEmpresa: { cards: [['Total em aberto', 'separado por empresa e mês de vencimento'], ['Card selecionado', 'quando um card está clicado, só os títulos dele']] },
  titulos: { cards: [['Total em aberto', 'uma linha por título'], ['Card selecionado', 'quando um card está clicado, só os títulos dele']] },
}
const SO_ABA = 'Títulos das outras abas'
// Cards das abas Garantias, Revisões Gratuitas e Seguradoras (chave = key do card; Total = null)
export const INFO_ABAS_HONDA = {
  total: card('Total = soma do valor em aberto dos títulos da aba', [SO_ABA], [SEM_VENC]),
  vencido: card('Vencido = soma do valor em aberto dos títulos com vencimento antes de hoje', [SO_ABA, SEM_VENC]),
  hoje: card('Vence Hoje = soma do valor em aberto dos títulos com vencimento hoje', [SO_ABA, SEM_VENC]),
  aVencer: card('A Vencer = soma do valor em aberto dos títulos com vencimento depois de hoje', [SO_ABA, SEM_VENC]),
}
