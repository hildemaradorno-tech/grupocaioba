-- Indicadores de Produtividade: os 5 relatórios Dealer.net (Caiobá Trucks) passam a vir do cadastro
-- Comissões › Fonte de Dados › Dealer.net (dim_fontes_calculo): pasta e prefixo do arquivo editáveis pela tela
-- (pedido do usuário 05/12/2026). IDs fixos: o backend (produtividadeSync.js, DL_FONTES_IDS) procura por eles;
-- as colunas lidas continuam no código. ON CONFLICT DO NOTHING: rodar de novo não apaga correções.

INSERT INTO dim_fontes_calculo (id, nome, codigo, descricao, pasta_sharepoint, prefixo_arquivo, usa_subpasta_ano, subpasta_padrao, linha_cabecalho, ativo) VALUES
('7a1c3e10-5b2d-4f6a-9c02-000000000096', 'Produtividade - Fechamento Cartão Produção (ROF096)', 'PROD_ROF096',
 'Indicadores de Produtividade (Trucks): Hr. Disponíveis e Hr. Disp. Reais', '/Banco de Dados - DAF - Pós-Vendas/Fechamento Cartão Produção', 'ROF096', true, '{ano}', 0, true),
('7a1c3e10-5b2d-4f6a-9c02-000000000036', 'Produtividade - Cartão Tarefa (ROF036)', 'PROD_ROF036',
 'Indicadores de Produtividade (Trucks): Hr. Vendidas e Gastas do Tempo Encerrado Mecânico; Análise de Horas › Encerrado', '/Banco de Dados - DAF - Pós-Vendas/Cartão Tarefa', 'ROF036', false, NULL, 0, true),
('7a1c3e10-5b2d-4f6a-9c02-000000000001', 'Produtividade - Relatório Geral de O.S. (anual)', 'PROD_RELATORIOGERALOS',
 'Indicadores de Produtividade (Trucks): Hr. Aplicadas. Arquivo anual (nome com o ano)', '/Banco de Dados - DAF - Pós-Vendas/Relatório Geral OS', 'RELATORIOGERALOS', false, NULL, 0, true),
('7a1c3e10-5b2d-4f6a-9c02-000000000042', 'Produtividade - Faturamento Serviços Produtivos (ROF042)', 'PROD_ROF042',
 'Indicadores de Produtividade (Trucks): Nota Fiscal Emitida, consultores; Análise de Horas › Faturado', '/Banco de Dados - DAF - Pós-Vendas/Vendas Mecânicos', 'ROF042', false, NULL, 0, true),
('7a1c3e10-5b2d-4f6a-9c02-000000000101', 'Produtividade - Serviços Executados Não Cobrados (ROF101)', 'PROD_ROF101',
 'Indicadores de Produtividade (Trucks): Análise de Horas › Não cobrado', '/Banco de Dados - DAF - Pós-Vendas/Serviços executados Não Cobrados', 'ROF101', false, NULL, 0, true)
ON CONFLICT (id) DO NOTHING;
