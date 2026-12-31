// Nome EXIBIDO dos indicadores nas Matrizes de KPIs (DAF e Honda), 22/12/2026, pedido do usuário. Só o texto da tela:
// o nome interno continua o mesmo (cálculos, pesos, metas e links usam ele), então nada do que está gravado se perde.
// Nas duas Matrizes:
const NOMES = {
  'Margem Bruta Serviços': 'Margem Venda de Serviços',
  'Margem Bruta Peças Oficina': 'Margem Venda de Peças Oficina',
  // Bloco 2 - Departamental (os nomes lá já estavam sem "Bruta")
  'Margem Serviços': 'Margem Venda de Serviços',
  'Margem Peças Oficina': 'Margem Venda de Peças Oficina',
  // Garantias em quantidade (23/12/2026): Bloco 2 e Bloco 3 (Gerentes e Setor Garantia).
  'Garantias com Digitação Atrasada': 'Garantias com Digitação Atrasada (quant.)',
  'Garantias Recusadas (fora do prazo)': 'Garantias Recusadas (fora do prazo) (quant.)',
  'Garantias a Receber Vencidas': 'Garantias a Receber Vencidas (quant.)',
  // Tempos do Bloco 2 (23/12/2026): "Tempo médio" e "(dias)" no nome.
  'Tempo veículo oficina': 'Tempo médio veículo oficina (dias)',
  'Tempo veículo funilaria': 'Tempo médio veículo funilaria (dias)',
  'Tempo de garantia em aberto': 'Tempo médio de garantia em aberto (dias)',
}
// Por quadro, só na Matriz DAF (o mesmo nome em outros quadros, ou na Honda, não muda).
const NOMES_DO_QUADRO_DAF = {
  'CHEFE DE OFICINA': {
    'Faturamento Total Oficina (Equipe)': 'Faturamento Total Oficina (Mecânica)',
    'Eficácia da Oficina': 'Eficácia da Oficina (Mecânica)',
  },
  'MECÂNICO': {
    'Faturamento Total Oficina (Serviços)': 'Faturamento Individual Oficina (Serviços)',
    'Eficácia %': 'Eficácia % (Individual)',
    'Eficiência %': 'Eficiência % (Individual)',
  },
}
// Só na Matriz Honda, por quadro (30/12/2026, pedido do usuário): o mesmo texto da DAF — Gerente/Supervisor com os nomes
// do GERENTE GERAL PÓS-VENDAS da DAF; Mecânico com os do MECÂNICO da DAF. (Antes, a Absorção aparecia como
// "% ABSORÇÃO DO PÓS-VENDAS", nome da linha da DRE — trocado para o da DAF.)
const NOMES_GERENTE_HONDA = {
  'O.S. >= 30 dias (% do Valor)': 'O.S. abertas >= 30 dias',
  'Absorção de PV': 'Absorção de Pós-Venda',
  // Honda (30/12/2026, pedido do usuário): no lugar do NPS da DAF.
  'NPS Fábrica': 'TSI Total Satisfaction Index (Índice de Satisfação Total)',
  // Contas a Receber HONDA (30/12/2026, pedido do usuário)
  'Garantias atrasadas': 'Garantias a Receber (vencidas)',
  'Revisões atrasadas': 'Revisões a Receber (vencidas)',
  'Seguradoras atrasadas': 'Seguradoras a Receber (vencidas)',
}
const NOMES_DO_QUADRO_HONDA = {
  'GERENTE PÓS-VENDAS': NOMES_GERENTE_HONDA,
  'SUPERVISOR PÓS-VENDAS': NOMES_GERENTE_HONDA,
  'MECÂNICO': NOMES_DO_QUADRO_DAF['MECÂNICO'],
}
// Só na Matriz DAF, em todos os blocos e quadros (29/12/2026, pedido do usuário).
const NOMES_DAF = {
  'Contratos novos': 'Contratos novos (Plano de Manutenção DAF)',
  'Contratos renovados': 'Contratos renovados (Plano de Manutenção DAF)',
  // NPS (30/12/2026, pedido do usuário): Q.1 - ÍNDICE CSI do BI Pesquisa NPS DAF, nos Blocos 2 e 3 (Gerente Geral e demais).
  'NPS (Net Promoter Score)': 'NPS - Pesquisa de Satisfação DAF',
  'NPS Fábrica': 'NPS - Pesquisa de Satisfação DAF',
}
// matriz: 'daf' (padrão) | 'honda'
export const nomeIndicador = (n, quadro = null, matriz = 'daf') =>
  (matriz === 'daf' && (NOMES_DO_QUADRO_DAF[quadro]?.[n] || NOMES_DAF[n])) || (matriz === 'honda' && NOMES_DO_QUADRO_HONDA[quadro]?.[n]) || NOMES[n] || n

// Data da auditoria O.S. Aberta usada (29/12/2026, pedido do usuário): só auditorias finalizadas; ao lado do nome do
// indicador, a do último período escolhido que tem valor. row.dataAud = { período: [{ casa, data }] } (backend);
// com várias lojas (Todas), a data de cada uma.
const SIGLA_LOJA = { 'CAMPO GRANDE': 'CG', 'DOURADOS': 'Dourados', 'TRÊS LAGOAS': 'Três Lagoas', 'CHAPADÃO DO SUL': 'Chapadão', 'BARRETOS': 'Barretos' }
export function textoDataAuditoria(row, periodos = []) {
  const datas = row?.dataAud
  if (!datas) return null
  const p = [...periodos].reverse().find(x => datas[x] && (!Array.isArray(datas[x]) || datas[x].length))
  if (!p) return null
  const fmt = (iso) => { const [a, m, d] = String(iso).split('-'); return `${d}/${m}/${a}` }
  const lista = Array.isArray(datas[p]) ? datas[p] : [{ data: datas[p] }]
  if (lista.length === 1) return `Auditoria finalizada de ${fmt(lista[0].data)}`
  return `Auditorias finalizadas: ${lista.map(x => `${SIGLA_LOJA[x.casa] || x.casa} ${fmt(x.data).slice(0, 5)}`).join(' · ')}`
}

// Sinal da meta (23/12/2026, pedido do usuário): sem a coluna "Or." nas Matrizes, o sinal vai dentro da célula da Meta,
// como ≥ (maior ou igual) / ≤ (menor ou igual) — igual à meta já atinge 100%.
export const sinalOrientacao = (o) => (o === '<' ? '≤' : o === '>' ? '≥' : o)
