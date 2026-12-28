-- Campanhas de Pós-Vendas (28/12/2026): o "Período da campanha" (semanal, mensal, bimestral ou trimestral) do Modelo por
-- Peso passa a ser do cadastro da campanha, escolhido ao criar. Só acrescenta a coluna; a campanha DAF fica trimestral,
-- como já está nas regras gravadas. Vazio = campanha antiga (vale o que estiver nas regras).
ALTER TABLE public.campanha_pv ADD COLUMN IF NOT EXISTS periodo_pagamento text;
ALTER TABLE public.campanha_pv DROP CONSTRAINT IF EXISTS campanha_pv_periodo_pagamento_check;
ALTER TABLE public.campanha_pv ADD CONSTRAINT campanha_pv_periodo_pagamento_check CHECK (
  periodo_pagamento IS NULL OR (modelo = 'peso' AND periodo_pagamento IN ('semanal','mensal','bimestral','trimestral')));
UPDATE public.campanha_pv SET periodo_pagamento = 'trimestral' WHERE principal AND periodo_pagamento IS NULL;
NOTIFY pgrst, 'reload schema';
