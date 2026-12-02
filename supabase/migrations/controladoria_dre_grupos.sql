-- DRE › estrutura no formato da planilha do usuário (01/12/2026):
-- CodGrupoDRE | ContaGerencial | Tipo | Descrição | Fórmula.
--   Tipo: A = analítica (soma contas do plano), ST = subtotal, PCT = percentual, NA = separador visual.
-- ctb_dre_linhas estava vazia; ganha codigo_grupo (CodGrupoDRE, único), descricao_detalhe e formula.
-- descricao continua sendo o nome da linha (ContaGerencial, já com o "( - )" / "( = )" / "%").
-- ordem = posição na tela (codigo_grupo × 10, sobra espaço para inserir linhas no meio).

ALTER TABLE ctb_dre_linhas ADD COLUMN IF NOT EXISTS codigo_grupo integer;
ALTER TABLE ctb_dre_linhas ADD COLUMN IF NOT EXISTS descricao_detalhe text;
ALTER TABLE ctb_dre_linhas ADD COLUMN IF NOT EXISTS formula text;

ALTER TABLE ctb_dre_linhas DROP CONSTRAINT IF EXISTS ctb_dre_linhas_tipo_check;
UPDATE ctb_dre_linhas SET tipo = CASE tipo WHEN 'CONTAS' THEN 'A' WHEN 'SUBTOTAL' THEN 'ST' ELSE tipo END;
ALTER TABLE ctb_dre_linhas ALTER COLUMN tipo SET DEFAULT 'A';
ALTER TABLE ctb_dre_linhas ADD CONSTRAINT ctb_dre_linhas_tipo_check CHECK (tipo IN ('A', 'ST', 'PCT', 'NA'));

ALTER TABLE ctb_dre_linhas DROP CONSTRAINT IF EXISTS ctb_dre_linhas_codigo_grupo_key;
ALTER TABLE ctb_dre_linhas ADD CONSTRAINT ctb_dre_linhas_codigo_grupo_key UNIQUE (codigo_grupo);

INSERT INTO ctb_dre_linhas (codigo_grupo, ordem, descricao, tipo, sinal, destaque, descricao_detalhe, formula)
SELECT v.cod, v.cod * 10, v.conta, v.tipo, v.sinal, v.destaque, NULLIF(v.descr, ''), NULLIF(v.formula, '')
FROM (VALUES
  (1,  'RECEITA BRUTA',                                  'A',   1,  true,  'Total das vendas ou prestação de serviços antes de deduções.', '-'),
  (2,  '( - ) Deduções da receita',                      'A',   -1, false, 'Descontos, devoluções e abatimentos sobre a receita.', 'RECEITA BRUTA - Deduções da Receita'),
  (3,  '( - ) Impostos e Taxas',                         'A',   -1, false, 'Impostos e taxas incidentes sobre a receita, como ICMS e ISS.', 'RECEITA BRUTA - Impostos e Taxas'),
  (4,  '% RECEITA LÍQUIDA',                              'PCT', 1,  true,  'Percentual da receita líquida sobre a receita bruta.', '(RECEITA LÍQUIDA / RECEITA BRUTA) * 100'),
  (5,  '( = ) RECEITA LÍQUIDA',                          'ST',  1,  true,  'Receita após deduções e impostos.', 'RECEITA BRUTA - Deduções da Receita - Impostos e Taxas'),
  (6,  '( - ) Custos das Mercadorias/Serviços',          'A',   -1, false, 'Custos diretos da mercadoria vendida ou serviço prestado.', 'RECEITA LÍQUIDA - Custos das Mercadorias/Serviços'),
  (7,  '______________________________',                 'NA',  1,  false, '', ''),
  (8,  '( = ) RESULTADO BRUTO',                          'ST',  1,  true,  'Lucro obtido antes das despesas operacionais.', 'RECEITA LÍQUIDA - Custos das Mercadorias/Serviços'),
  (9,  '% MARGEM BRUTA',                                 'PCT', 1,  true,  'Percentual do resultado bruto sobre a receita líquida.', '(RESULTADO BRUTO / RECEITA LÍQUIDA) * 100'),
  (10, '( - ) Despesas',                                 'A',   -1, false, 'Gastos administrativos, comerciais e operacionais.', 'RESULTADO BRUTO - Despesas'),
  (11, '( - ) Outras Receitas e Despesas Operacionais',  'A',   -1, false, 'Outros ganhos e perdas não ligados à operação principal.', 'RESULTADO BRUTO - Despesas - Outras Receitas e Despesas Operacionais'),
  (12, '------------------------------------',           'NA',  1,  false, '', ''),
  (13, '( = ) RESULTADO OPERACIONAL (EBIT)',             'ST',  1,  true,  'Lucro operacional antes do resultado financeiro.', 'RECEITA LÍQUIDA - Custos - Despesas - Outras Receitas e Despesas Operacionais'),
  (14, '( - ) Receitas e Despesas Financeiras',          'A',   -1, false, 'Juros, ganhos e perdas financeiras.', 'RESULTADO OPERACIONAL - Receitas e Despesas Financeiras'),
  (15, '( - ) Receitas e Despesas Não Operacionais',     'A',   -1, false, 'Receitas e despesas que não fazem parte da operação principal.', 'RESULTADO OPERACIONAL - Receitas e Despesas Financeiras - Receitas e Despesas Não Operacionais'),
  (16, '======================',                         'NA',  1,  false, '', ''),
  (17, '( = ) RESULTADO ANTES DO IR E CSLL',             'ST',  1,  true,  'Lucro antes de impostos e contribuições.', 'RESULTADO OPERACIONAL - Receitas e Despesas Financeiras - Receitas e Despesas Não Operacionais'),
  (18, '( - ) Contribuição Social e Imposto de Renda',   'A',   -1, false, 'Imposto de renda e contribuição social sobre o lucro.', 'RESULTADO ANTES DO IR E CSLL - Contribuição Social e Imposto de Renda'),
  (19, '( - ) Participações e Contribuições',            'A',   -1, false, 'Distribuições a sócios, acionistas ou terceiros.', 'RESULTADO ANTES DO IR E CSLL - Contribuição Social e Imposto de Renda - Participações e Contribuições'),
  (20, '■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■',                          'NA',  1,  false, '', ''),
  (21, '( = ) RESULTADO LÍQUIDO',                        'ST',  1,  true,  'Lucro final após todas as deduções.', 'RESULTADO ANTES DO IR E CSLL - Contribuição Social e Imposto de Renda - Participações e Contribuições'),
  (22, '% MARGEM LÍQUIDA',                               'PCT', 1,  true,  'Percentual do resultado líquido sobre a receita líquida.', '(RESULTADO LÍQUIDO / RECEITA LÍQUIDA) * 100')
) AS v(cod, conta, tipo, sinal, destaque, descr, formula)
ON CONFLICT (codigo_grupo) DO NOTHING;

-- Power BI: colunas novas sempre no fim da view.
CREATE OR REPLACE VIEW vw_ctb_dre_estrutura AS
SELECT
  l.id AS linha_dre_id,
  l.ordem,
  l.descricao AS linha_dre,
  l.tipo,
  l.sinal,
  l.destaque,
  l.ativo,
  (SELECT count(*) FROM ctb_plano_contas c WHERE c.linha_dre_id = l.id) AS qtd_contas,
  l.codigo_grupo,
  l.descricao_detalhe,
  l.formula,
  CASE l.tipo WHEN 'A' THEN 'Analítica' WHEN 'ST' THEN 'Subtotal' WHEN 'PCT' THEN 'Percentual' WHEN 'NA' THEN 'Separador' END AS tipo_descricao
FROM ctb_dre_linhas l;
ALTER VIEW vw_ctb_dre_estrutura SET (security_invoker = true);

NOTIFY pgrst, 'reload schema';
