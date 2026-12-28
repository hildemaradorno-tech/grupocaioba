// Textos do botão ⓘ da Campanha Pós-Venda (24/12/2026), no formato de components/ConteudoInfo.jsx.
// Cálculo = bonusDaLinha / totalDaLinha / bloqueioAtingimentoMinimo em BiCampanha.jsx: mudou lá, mude aqui.
// O ⓘ de cada pessoa (InfoCalculo) continua mostrando a conta com os valores dela.

const MATRIZ = 'Matriz de KPIs - DAF, Bloco 3'
const REGRAS = 'Campanha Pós-Venda, aba Regras'

export const INFO_RESULTADO = {
  contribuicao: {
    formula: 'Contribuição = soma de (peso × atingimento) dos indicadores do quadro da função',
    detalhe: 'Atingimento = realizado ÷ meta de cada indicador. Faixa = a faixa de pagamento em que a contribuição da semana se encaixa.',
    fonte: `${MATRIZ}\n${REGRAS}`,
    filtros: {
      fora: ['Semanas sem dia útil', 'Funções sem quadro do Bloco 3 escolhido (aparecem com —)'],
      dentro: ['Só funcionários “1 - Trabalhando” ou “9 - Férias” dos cargos da função'],
    },
  },
  total: {
    formula: 'Total mês = contribuição do mês inteiro na Matriz de KPIs',
    detalhe: 'Nas funções calculadas semana a semana, é a média das semanas, em que cada uma pesa pelos seus dias úteis.',
    fonte: MATRIZ,
    filtros: { fora: ['Semanas sem dia útil', 'Semanas sem meta ou sem dados (o total aparece com *)'] },
  },
  bonus: {
    formula: 'Bônus da semana = % da faixa × parte do Bloco 3 no bônus-alvo ÷ nº de semanas do mês',
    detalhe: 'Bônus mês = soma das semanas. Função de resultado mensal: % da faixa do Total mês × parte do Bloco 3 no bônus-alvo.',
    fonte: `${MATRIZ}\n${REGRAS} (Bônus-alvo, Faixas de pagamento e Regras-chave)`,
    filtros: { fora: ['Semana com contribuição abaixo da 1ª faixa', 'Pessoa com Total mês abaixo do atingimento mínimo das Regras-chave', 'Pessoa com “Mês zerado”'] },
  },
}

export const INFO_PAGAMENTO = {
  bloco3: { cards: [['Bônus', 'coluna da aba Resultado, com a soma de cada semana ou mês do período de pagamento']] },
  total: {
    formula: 'Total a pagar = soma dos valores do Bloco 3 no período de pagamento',
    cards: [['Bônus mês', 'coluna da aba Resultado, de cada mês do período']],
    filtros: { fora: ['Bloco 1 - Corporativo e Bloco 2 - Departamental (ainda sem regra de pagamento)', 'Meses sem regras salvas para a empresa'] },
  },
}
