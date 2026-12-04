-- Naturezas de Operação da Caiobá Motos (03/12/2026) — tipos de movimento da MicroWork (relatório BI_MERCADORIAS) que
-- aparecem na Sintonia do Dia › aba Peças › Por Natureza. A MicroWork não manda código: a tela casa pelo NOME.
-- Grupo Movimento igual ao da Trucks (Vendas / Devolução de Venda). Não duplica se rodar de novo.
INSERT INTO dim_natureza_operacoes (agrupamento_empresa_id, agrupamento_nome, codigo, natureza_operacao, grupo_movimento, ativo)
SELECT '3d942f69-7f0e-4f1c-bbc0-45a00ca0de85', 'Caiobá Motos', NULL, v.nome, v.grupo, true
FROM (VALUES
  ('VENDA PEÇAS - ATACADO', 'Vendas'),
  ('VENDA PEÇAS - VAREJO', 'Vendas'),
  ('VENDA PEÇAS - PROPOSTA MOTOCICLETA', 'Vendas'),
  ('VENDA PEÇAS - BOUTIQUE', 'Vendas'),
  ('VENDA PEÇAS - OUTRA CONCESSIONÁRIA', 'Vendas'),
  ('VENDA PEÇAS - E-COMMERCE', 'Vendas'),
  ('VENDA POR O.S. - OFICINA', 'Vendas'),
  ('VENDA POR O.S. - SEGURADORA', 'Vendas'),
  ('VENDA POR O.S. - SEGURADORA MOTO 0KM', 'Vendas'),
  ('VENDA POR O.S. - SERVIÇO EXPRESSO', 'Vendas'),
  ('VENDA POR O.S. - INTERNA', 'Vendas'),
  ('VENDA POR O.S - GARANTIA', 'Vendas'),
  ('DEVOLUÇÃO DE VENDA OFICINA', 'Devolução de Venda'),
  ('DEVOLUÇÃO DE VENDA BALCÃO ATACADO', 'Devolução de Venda'),
  ('DEVOLUÇÃO DE VENDA BALCÃO VAREJO', 'Devolução de Venda'),
  ('DEVOLUÇÃO DE VENDA BALCÃO BOUTIQUE', 'Devolução de Venda')
) AS v(nome, grupo)
WHERE NOT EXISTS (
  SELECT 1 FROM dim_natureza_operacoes n
  WHERE n.agrupamento_empresa_id = '3d942f69-7f0e-4f1c-bbc0-45a00ca0de85' AND upper(n.natureza_operacao) = upper(v.nome)
);
