-- Campanhas de Pós-Vendas (28/12/2026): empresas da Caiobá Motos também podem participar.
-- MOTOS_CG = CAIOBÁ MOTOS - CAMPO GRANDE; MOTOS_BAR = CAIOBÁ MOTOS - BARRETOS.
ALTER TABLE campanha_pv DROP CONSTRAINT IF EXISTS campanha_pv_unidades_check;
ALTER TABLE campanha_pv ADD CONSTRAINT campanha_pv_unidades_check
  CHECK (cardinality(unidades) > 0 AND unidades <@ ARRAY['TRUCKS','CG','DOU','TL','CS','MOTOS_CG','MOTOS_BAR']);
