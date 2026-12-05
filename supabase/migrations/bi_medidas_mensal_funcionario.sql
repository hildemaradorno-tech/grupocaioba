-- BI Possibilidades › aba Evolução (04/12/2026): tabela abaixo do gráfico de Realizado com o valor por MÊS de
-- cada vendedor (Balcão) ou consultor (Oficina). Soma por Medida × mês × Tipo de OS × funcionário, só das
-- Medidas pedidas (Real Peças / Real Serviços) — sem "distintos", que a tabela não usa.
CREATE OR REPLACE FUNCTION bi_medidas_mensal_funcionario(p_inicio date, p_fim date, p_empresas_norm text[] DEFAULT NULL, p_medida_ids uuid[] DEFAULT NULL)
RETURNS TABLE (medida_id uuid, ano int, mes int, tipo_os text, funcionario text, soma numeric)
LANGUAGE sql STABLE SECURITY INVOKER AS $$
  SELECT d.medida_id, extract(year FROM d.data)::int, extract(month FROM d.data)::int, d.tipo_os, d.funcionario, sum(d.soma)
  FROM fato_bi_medidas_diario d
  WHERE d.data BETWEEN p_inicio AND p_fim
    AND (p_empresas_norm IS NULL OR cardinality(p_empresas_norm) = 0 OR d.empresa_norm = ANY (p_empresas_norm))
    AND (p_medida_ids IS NULL OR d.medida_id = ANY (p_medida_ids))
  GROUP BY 1, 2, 3, 4, 5
$$;

GRANT EXECUTE ON FUNCTION bi_medidas_mensal_funcionario(date, date, text[], uuid[]) TO authenticated;
