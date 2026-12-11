-- Garantias DAF — Com Garantista: prazo para faturar depois da autorização de faturamento (status FA — Financeiro
-- Aprovado). Circular 01 (09/12/2026): até 2 dias. Contado do dia em que a garantia virou FA (gar_garantias_log).
-- Card Aprovada (No prazo / Fora do prazo) e KPI "Garantias Aprovada sem Faturamento" da Matriz (só as fora do prazo).
ALTER TABLE gar_configuracoes ADD COLUMN IF NOT EXISTS dias_faturar INTEGER NOT NULL DEFAULT 2 CHECK (dias_faturar > 0);
ALTER TABLE gar_regras_mes    ADD COLUMN IF NOT EXISTS dias_faturar INTEGER CHECK (dias_faturar > 0);
UPDATE gar_regras_mes SET dias_faturar = 2 WHERE ano = 2026 AND dias_faturar IS NULL; -- prazos gravados mês a mês
NOTIFY pgrst, 'reload schema';
