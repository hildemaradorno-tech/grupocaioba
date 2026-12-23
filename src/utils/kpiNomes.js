// Nome EXIBIDO dos indicadores nas Matrizes de KPIs (DAF e Honda), 22/12/2026, pedido do usuário. Só o texto da tela:
// o nome interno continua o mesmo (cálculos, pesos, metas e links usam ele), então nada do que está gravado se perde.
// Nas duas Matrizes:
const NOMES = {
  'Margem Bruta Serviços': 'Margem Venda de Serviços',
  'Margem Bruta Peças Oficina': 'Margem Venda de Peças Oficina',
  // Bloco 2 - Departamental (os nomes lá já estavam sem "Bruta")
  'Margem Serviços': 'Margem Venda de Serviços',
  'Margem Peças Oficina': 'Margem Venda de Peças Oficina',
}
// Por quadro, só na Matriz DAF (o mesmo nome em outros quadros, ou na Honda, não muda).
const NOMES_DO_QUADRO_DAF = {
  'CHEFE DE OFICINA': {
    'Faturamento Total Oficina (Equipe)': 'Faturamento Total Oficina (Equipe Oficina Mecânica)',
    'Eficácia da Oficina': 'Eficácia da Oficina (Equipe Oficina Mecânica)',
  },
  'MECÂNICO': {
    'Faturamento Total Oficina (Serviços)': 'Faturamento Individual Oficina (Serviços)',
    'Eficácia %': 'Eficácia % (Individual)',
  },
}
// matriz: 'daf' (padrão) | 'honda'
export const nomeIndicador = (n, quadro = null, matriz = 'daf') =>
  (matriz === 'daf' && NOMES_DO_QUADRO_DAF[quadro]?.[n]) || NOMES[n] || n
