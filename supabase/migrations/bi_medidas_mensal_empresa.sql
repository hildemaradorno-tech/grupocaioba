-- BI › Gestão Estratégica › Sintonia Geral de Pós-Vendas (27/12/2026): mesma soma da Sintonia do Dia
-- (fato_bi_medidas_diario), mas por EMPRESA × mês × Medida × Tipo de OS — o BI compara as casas lado a lado.
-- Só as Medidas pedidas; "distintos" (O.S. das Passagens) juntado à parte, como em bi_medidas_agregado_mensal.
CREATE OR REPLACE FUNCTION bi_medidas_mensal_empresa(p_inicio date, p_fim date, p_medida_ids uuid[] DEFAULT NULL)
RETURNS TABLE (medida_id uuid, empresa_norm text, ano int, mes int, tipo_os text, soma numeric, linhas bigint, distintos text[])
LANGUAGE sql STABLE SECURITY INVOKER AS $$
  WITH base AS (
    SELECT d.medida_id, d.empresa_norm, extract(year FROM d.data)::int AS ano, extract(month FROM d.data)::int AS mes,
      d.tipo_os, d.soma, d.linhas, d.distintos
    FROM fato_bi_medidas_diario d
    WHERE d.data BETWEEN p_inicio AND p_fim
      AND (p_medida_ids IS NULL OR d.medida_id = ANY (p_medida_ids))
  ),
  somas AS (
    SELECT b.medida_id, b.empresa_norm, b.ano, b.mes, b.tipo_os, sum(b.soma) AS soma, sum(b.linhas)::bigint AS linhas
    FROM base b GROUP BY 1, 2, 3, 4, 5
  ),
  dist AS (
    SELECT b.medida_id, b.empresa_norm, b.ano, b.mes, b.tipo_os, array_agg(DISTINCT v) AS distintos
    FROM base b CROSS JOIN LATERAL unnest(b.distintos) v
    GROUP BY 1, 2, 3, 4, 5
  )
  SELECT s.medida_id, s.empresa_norm, s.ano, s.mes, s.tipo_os, s.soma, s.linhas, d.distintos
  FROM somas s
  LEFT JOIN dist d USING (medida_id, empresa_norm, ano, mes, tipo_os)
$$;

GRANT EXECUTE ON FUNCTION bi_medidas_mensal_empresa(date, date, uuid[]) TO authenticated;
