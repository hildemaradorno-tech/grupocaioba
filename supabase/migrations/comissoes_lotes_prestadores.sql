-- Lotes de Comissões de Prestadores de Serviços separados dos lotes de Comissões DAF/HONDA (02/01/2027).
-- Antes o lote era só por empresa + setor + período, então um setor com CLT e PJ (ex: Mecânica da
-- Trucks CG com o Anderson Damario PJ) usava o mesmo lote nas duas telas e um travava o outro.
-- prestadores = true: lote gerado na tela Prestadores de Serviços; false: DAF/HONDA.
ALTER TABLE public.fato_comissoes_lotes
  ADD COLUMN IF NOT EXISTS prestadores boolean NOT NULL DEFAULT false;

-- Lotes já existentes: da tela Prestadores quando a empresa é de "Outras Caiobá" ou quando TODOS os
-- funcionários do lote são de cargo PJ hoje. Lote misto (CLT + PJ) continua sendo da DAF/HONDA.
UPDATE public.fato_comissoes_lotes l
SET prestadores = true
WHERE l.prestadores = false
  AND (
    EXISTS (SELECT 1 FROM public.dim_empresas e WHERE e.id = l.empresa_id AND e.agrupamento_nome = 'Outras Caiobá')
    OR (
      EXISTS (SELECT 1 FROM public.fato_comissoes_calculadas c WHERE c.lote_id = l.id)
      AND NOT EXISTS (
        SELECT 1 FROM public.fato_comissoes_calculadas c
        JOIN public.dim_funcionarios f ON f.id = c.funcionario_id
        LEFT JOIN public.dim_cargos cg ON cg.id = f.cargo_id
        WHERE c.lote_id = l.id AND coalesce(cg.tipo_contratacao, '') <> 'PJ'
      )
    )
  );

-- Unicidade passa a considerar a tela: o mesmo setor pode ter um lote DAF/HONDA e um de Prestadores.
DROP INDEX IF EXISTS public.fato_comissoes_lotes_periodo_empresa_setor_idx;
CREATE UNIQUE INDEX fato_comissoes_lotes_periodo_empresa_setor_idx ON public.fato_comissoes_lotes
  (periodo_inicio, periodo_fim, empresa_id, setor_id, COALESCE(funcionario_id, '00000000-0000-0000-0000-000000000000'::uuid), prestadores);

NOTIFY pgrst, 'reload schema';
