-- Campanha Pós-Venda - DAF (28/12/2026, pedido do usuário): a faixa da supermeta paga 100% do valor da Supermeta
-- (antes 120% sobre a Supermeta, que já é 120% da Meta). Só faixas com base 'supermeta' de out a dez/2026.
UPDATE fato_campanha_regras r SET atualizado_em = now(), dados = jsonb_set(r.dados, '{faixasUnidade}', (
  SELECT jsonb_object_agg(e.key, (
    SELECT coalesce(jsonb_agg(CASE WHEN f.v->>'base' = 'supermeta' THEN f.v || '{"paga":1}' ELSE f.v END ORDER BY f.o), '[]')
      FROM jsonb_array_elements(e.value) WITH ORDINALITY f(v, o)))
  FROM jsonb_each(r.dados->'faixasUnidade') e))
WHERE r.ano = 2026 AND r.mes BETWEEN 10 AND 12 AND r.dados->'faixasUnidade' @? '$.*[*] ? (@.base == "supermeta" && @.paga != 1)';
