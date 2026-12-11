// Títulos a Receber — o que falta para o título sair de "Pendente" e ir para "Aguard. Pagto" (11/12/2026).
// Mesma lista na situação da tabela, no card Pendências e no quadro "Pendências deste título" do Informar Envio.
//   g: garantia vinculada (gar_garantias ou o formulário) · temEnvio: envio da NF à fábrica registrado
// Cada item: { etapa (aba da tela da garantia: 2 Análise, 3 Faturamento; null = vincular), aba, texto }
export function pendenciasGarantia(g, temEnvio) {
  if (!g) return [{ etapa: null, aba: 'O.S.', texto: 'Vincular a O.S. ao portal (Histórico de O.S. → Importar O.S. Faturadas).' }]
  return [
    !(String(g.numero_sg ?? '').trim() && g.data_sg) && { etapa: 2, aba: 'Análise', texto: 'Preencha o Nº SG e a Data SG da solicitação na DAF.' },
    !(String(g.numero_nf ?? '').trim() && g.data_emissao_nf) && { etapa: 3, aba: 'Faturamento', texto: 'Clique em Buscar Faturamento para trazer a NF emitida no Dealer.net (ROF017).' },
    !temEnvio && { etapa: 3, aba: 'Faturamento', texto: 'Informe a Data de Envio da NF à fábrica.' },
  ].filter(Boolean)
}

// Garantia de cada O.S. (a do Histórico de O.S., status E/F, quando houver mais de uma)
export function garantiaPorOs(garantias) {
  const m = new Map()
  for (const g of garantias || []) {
    const os = String(g.numero_os ?? '').trim()
    if (os && (!m.has(os) || ['E', 'F'].includes(g.status_codigo))) m.set(os, g)
  }
  return m
}
