-- Campanha Pós-Venda - DAF (28/12/2026, pedido do usuário): garantistas com 110% ou mais recebem o valor da Meta.
-- Antes a Supermeta deles estava zerada e travada (pagava R$ 0,00). Regras de out a dez/2026.
DO $$
DECLARE r record; k text; d jsonb;
BEGIN
  FOR r IN SELECT ano, mes, unidade, dados FROM fato_campanha_regras WHERE ano=2026 AND mes BETWEEN 10 AND 12 AND unidade IN ('CG','DOU','TL','CS') FOR UPDATE LOOP
    d := r.dados;
    FOREACH k IN ARRAY ARRAY['gmvi3il59','gmvi3jhyd'] LOOP
      IF d #> ARRAY['gruposBonus',r.unidade,k,'meta'] IS NOT NULL AND coalesce((d #>> ARRAY['gruposBonus',r.unidade,k,'supermeta'])::numeric, 0) = 0 THEN
        d := jsonb_set(d, ARRAY['gruposBonus',r.unidade,k,'supermeta'], d #> ARRAY['gruposBonus',r.unidade,k,'meta']);
        d := d #- ARRAY['bonusBloqueado',r.unidade,k||':super'];
      END IF;
    END LOOP;
    IF d <> r.dados THEN
      UPDATE fato_campanha_regras SET dados=d, atualizado_em=now() WHERE ano=r.ano AND mes=r.mes AND unidade=r.unidade;
    END IF;
  END LOOP;
END $$;
