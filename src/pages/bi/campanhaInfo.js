// Textos do botão ⓘ da Campanha Pós-Venda (24/12/2026), no formato de components/ConteudoInfo.jsx.
// Cálculo = bonusDaLinha / totalDaLinha / bloqueioAtingimentoMinimo em BiCampanha.jsx: mudou lá, mude aqui.
// O ⓘ de cada pessoa (InfoCalculo) continua mostrando a conta com os valores dela.

const MATRIZ = 'Matriz de KPIs - DAF, Bloco 3'
const REGRAS = 'Campanha Pós-Venda, aba Regras'

export const INFO_RESULTADO = {
  contribuicao: {
    formula: 'Contribuição = soma de (peso × atingimento) dos indicadores do quadro do cargo',
    detalhe: 'Atingimento = realizado ÷ meta de cada indicador. Faixa = a faixa de pagamento em que a contribuição da semana se encaixa.',
    fonte: `${MATRIZ}\n${REGRAS}`,
    filtros: {
      fora: ['Semanas sem dia útil', 'Cargos sem quadro do Bloco 3 escolhido (aparecem com —)'],
      dentro: ['Só funcionários “1 - Trabalhando” ou “9 - Férias” dos cargos vinculados'],
    },
  },
  total: {
    formula: 'Total mês = contribuição do mês inteiro na Matriz de KPIs',
    detalhe: 'Nos cargos calculados semana a semana, é a média das semanas, em que cada uma pesa pelos seus dias úteis.',
    fonte: MATRIZ,
    filtros: { fora: ['Semanas sem dia útil', 'Semanas sem meta ou sem dados (o total aparece com *)'] },
  },
  bonus: {
    formula: 'Bônus da semana = % da faixa × parte do Bloco 3 no bônus-alvo ÷ nº de semanas do mês',
    detalhe: 'Bônus mês = soma das semanas. Cargo de resultado mensal: % da faixa do Total mês × parte do Bloco 3 no bônus-alvo.',
    fonte: `${MATRIZ}\n${REGRAS} (Bônus-alvo, Faixas de pagamento e Regras-chave)`,
    filtros: { fora: ['Semana com contribuição abaixo da 1ª faixa', 'Pessoa com Total mês abaixo do atingimento mínimo das Regras-chave', 'Pessoa com “Mês zerado”'] },
  },
}

// Quadro dos Blocos 1 e 2 da aba Resultado (QuadroBlocos em BiCampanha.jsx).
const infoResultadoBloco = (nome, aba) => ({
  formula: `${nome} = soma de (peso × atingimento) dos indicadores do bloco`,
  detalhe: `É o resultado da loja, não da pessoa. É um resultado só para o período da campanha inteiro, calculado com meta e realizado do período: 100% ou mais paga a parte do bloco.`,
  fonte: `Matriz de KPIs - DAF, ${aba}, só com a loja escolhida`,
  filtros: { fora: ['Indicador sem meta ou sem resultado na Matriz (não soma contribuição)'] },
})
export const INFO_RESULTADO_BLOCOS = {
  b1: infoResultadoBloco('Bloco 1', 'TOTAL do Bloco 1 - Corporativo'),
  b2: infoResultadoBloco('Bloco 2', 'Total da aba Serviços do Bloco 2 - Departamental'),
}

// Blocos 1 e 2: conta em campanhaBlocos.js (e a trava do mês em ColetaBonus).
const infoBloco = (nome, aba) => ({
  formula: `${nome} = parte do bloco na Meta, somando os meses do período, se a loja fizer 100% ou mais; abaixo disso, R$ 0,00`,
  detalhe: 'É tudo ou nada, sem faixas e sempre sobre a Meta (não a Supermeta). A % é uma só para o período de pagamento inteiro, com 2 casas decimais. Fica parcial até fechar o último mês do período.',
  fonte: `Matriz de KPIs - DAF, ${aba}, só com a loja escolhida\n${REGRAS} (Bônus-alvo e Divisão do bônus)`,
  filtros: { fora: ['Mês em que a pessoa ficou abaixo do atingimento mínimo das Regras-chave ou com “Mês zerado”', 'Meses sem regras salvas para a empresa', 'Cargos sem quadro do Bloco 3 (aparecem com —)', 'Indicador sem meta ou sem resultado na Matriz (não soma contribuição)'] },
})

export const INFO_PAGAMENTO = {
  bloco1: infoBloco('Bloco 1', 'TOTAL do Bloco 1 - Corporativo'),
  bloco2: infoBloco('Bloco 2', 'Total da aba Serviços do Bloco 2 - Departamental'),
  bloco3: { cards: [['Bônus', 'coluna da aba Resultado, com a soma de cada semana ou mês do período de pagamento']] },
  total: {
    formula: 'Total a pagar = Bloco 1 + Bloco 2 + soma do Bloco 3 no período de pagamento',
    cards: [['Bloco 1 e Bloco 2', 'colunas desta tabela'], ['Bônus mês', 'coluna da aba Resultado, de cada mês do período']],
    filtros: { fora: ['Meses sem regras salvas para a empresa'] },
  },
}

// Modelo por Categoria (CampanhaCategoria.jsx / utils/campanhaCategoria.js): mudou lá, mude aqui.
export const INFO_CATEGORIA = {
  atingimento: {
    formula: '% da meta = realizado ÷ meta do indicador no período',
    detalhe: 'Nos indicadores em que menor é melhor (ex.: O.S. abertas), a conta é invertida: meta ÷ realizado. Realizado zero conta como 100%. Na quinzena, vale a média da % da meta das semanas que têm valor. Blocos 1 e 2: a % da própria Matriz para a empresa da pessoa.',
    fonte: 'Matriz de KPIs - DAF, Blocos 1, 2 e 3',
    filtros: { fora: ['Indicador sem meta ou sem resultado na Matriz'], dentro: ['Só funcionários “1 - Trabalhando” ou “9 - Férias” dos cargos da regra'] },
  },
  categoria: {
    formula: 'Categoria = a maior cuja % mínima foi alcançada',
    detalhe: 'A % é comparada com 2 casas decimais, igual à que aparece na tela.',
    fonte: 'Campanhas de Pós-Vendas, aba Regras',
    cards: [['% da meta', 'coluna desta tabela']],
  },
  pagamento: {
    formula: 'Total a pagar = soma dos valores das categorias alcançadas em cada indicador da pessoa',
    detalhe: 'Indicador marcado como Regra-chave: quem não alcança a 1ª categoria dele não recebe nenhum bônus da campanha no período. Sem valor na Matriz conta como não alcançado.',
    cards: [['Bônus', 'coluna da aba Resultado, no período escolhido']],
    filtros: { fora: ['Regras sem valor na Matriz (entram como R$ 0,00)'] },
  },
}
