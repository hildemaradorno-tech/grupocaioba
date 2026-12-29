-- Campanhas de Pós-Vendas (28/12/2026): novos Períodos da campanha no Modelo por Peso — quinzenal, quadrimestral,
-- semestral e anual, além de semanal, mensal, bimestral e trimestral. Só amplia a lista aceita; nenhum dado muda.
ALTER TABLE public.campanha_pv DROP CONSTRAINT IF EXISTS campanha_pv_periodo_pagamento_check;
ALTER TABLE public.campanha_pv ADD CONSTRAINT campanha_pv_periodo_pagamento_check CHECK (
  periodo_pagamento IS NULL OR (modelo = 'peso' AND periodo_pagamento IN
    ('semanal','quinzenal','mensal','bimestral','trimestral','quadrimestral','semestral','anual')));
NOTIFY pgrst, 'reload schema';
