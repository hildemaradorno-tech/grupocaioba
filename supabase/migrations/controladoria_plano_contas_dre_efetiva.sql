-- Plano de Contas × DRE (01/12/2026): o vínculo com a linha da DRE é feito na conta logo acima das
-- analíticas (planilha "Plano de Contas - Padrão", aba Conta 4). As contas de baixo (analíticas, onde
-- caem os valores) herdam a linha do pai mais próximo que tiver vínculo.
-- vw_ctb_plano_contas ganha, NO FIM (CREATE OR REPLACE VIEW só aceita coluna nova no fim):
--   linha_dre_efetiva_id, codigo_grupo_dre, linha_dre_efetiva, linha_dre_efetiva_tipo, linha_dre_herdada.
CREATE OR REPLACE VIEW vw_ctb_plano_contas AS
WITH RECURSIVE arvore AS (
  SELECT c_1.id, c_1.codigo, c_1.descricao, 1 AS nivel,
         c_1.codigo AS caminho_codigo, c_1.descricao AS caminho_descricao, c_1.id AS raiz_id
    FROM ctb_plano_contas c_1
   WHERE c_1.conta_pai_id IS NULL
  UNION ALL
  SELECT f.id, f.codigo, f.descricao, a_1.nivel + 1,
         (a_1.caminho_codigo || ' > ') || f.codigo,
         (a_1.caminho_descricao || ' > ') || f.descricao,
         a_1.raiz_id
    FROM ctb_plano_contas f
    JOIN arvore a_1 ON f.conta_pai_id = a_1.id
   WHERE a_1.nivel < 20
),
-- Para cada conta, sobe pelos pais até achar o primeiro com linha da DRE.
subida AS (
  SELECT c_2.id AS conta_id, c_2.id AS atual_id, c_2.linha_dre_id, c_2.conta_pai_id, 0 AS passos
    FROM ctb_plano_contas c_2
  UNION ALL
  SELECT s.conta_id, p_2.id, p_2.linha_dre_id, p_2.conta_pai_id, s.passos + 1
    FROM subida s
    JOIN ctb_plano_contas p_2 ON p_2.id = s.conta_pai_id
   WHERE s.linha_dre_id IS NULL AND s.passos < 20
),
efetiva AS (
  SELECT DISTINCT ON (conta_id) conta_id, linha_dre_id, passos
    FROM subida
   WHERE linha_dre_id IS NOT NULL
   ORDER BY conta_id, passos
)
SELECT c.id AS conta_id,
       c.codigo,
       c.descricao,
       c.tipo,
       c.natureza,
       c.ativo,
       a.nivel,
       a.caminho_codigo,
       a.caminho_descricao,
       p.id AS conta_pai_id,
       p.codigo AS conta_pai_codigo,
       p.descricao AS conta_pai_descricao,
       r.codigo AS grupo_codigo,
       r.descricao AS grupo_descricao,
       l.id AS linha_dre_id,
       l.ordem AS linha_dre_ordem,
       l.descricao AS linha_dre,
       l.sinal AS linha_dre_sinal,
       e.id AS empresa_id,
       e.codigo_empresa,
       e.sigla_empresa,
       COALESCE(e.empresa_fantasia, e.nome_empresa) AS empresa,
       c.conta_reduzida,
       c.conta_referencial,
       c.demonstrativo,
       CASE c.demonstrativo WHEN 'DRE' THEN 'DRE' WHEN 'BALANCO' THEN 'Balanço Patrimonial' ELSE NULL END AS demonstrativo_descricao,
       le.id AS linha_dre_efetiva_id,
       le.codigo_grupo AS codigo_grupo_dre,
       le.descricao AS linha_dre_efetiva,
       le.tipo AS linha_dre_efetiva_tipo,
       (ef.passos > 0) AS linha_dre_herdada
  FROM ctb_plano_contas c
  LEFT JOIN arvore a ON a.id = c.id
  LEFT JOIN ctb_plano_contas p ON p.id = c.conta_pai_id
  LEFT JOIN ctb_plano_contas r ON r.id = a.raiz_id
  LEFT JOIN ctb_dre_linhas l ON l.id = c.linha_dre_id
  LEFT JOIN dim_empresas e ON e.id = c.empresa_id
  LEFT JOIN efetiva ef ON ef.conta_id = c.id
  LEFT JOIN ctb_dre_linhas le ON le.id = ef.linha_dre_id;

ALTER VIEW vw_ctb_plano_contas SET (security_invoker = true);
NOTIFY pgrst, 'reload schema';
