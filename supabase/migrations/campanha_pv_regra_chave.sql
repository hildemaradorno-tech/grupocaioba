-- Campanhas de Pós-Vendas (29/12/2026): Modelo por Categoria, indicador marcado como Regra-chave.
-- Quem não alcança a 1ª categoria dele não recebe nenhum bônus da campanha no período. Só acrescenta.
ALTER TABLE public.campanha_pv_categoria_regras ADD COLUMN IF NOT EXISTS regra_chave boolean NOT NULL DEFAULT false;
NOTIFY pgrst, 'reload schema';
