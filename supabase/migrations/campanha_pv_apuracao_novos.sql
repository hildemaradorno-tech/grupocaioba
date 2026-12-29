-- Campanhas de Pós-Vendas (29/12/2026): Modelo por Categoria com os mesmos 8 períodos do Modelo por Peso
-- (semanal, quinzenal, mensal, bimestral, trimestral, quadrimestral, semestral e anual). 'vigencia' continua aceito.
-- Só amplia a lista; nenhum dado muda.
ALTER TABLE public.campanha_pv DROP CONSTRAINT IF EXISTS campanha_pv_modelo_check;
ALTER TABLE public.campanha_pv ADD CONSTRAINT campanha_pv_modelo_check CHECK (
  (modelo = 'peso' AND periodo_apuracao IS NULL)
  OR (modelo = 'categoria' AND NOT principal AND periodo_apuracao IS NOT NULL
      AND periodo_apuracao IN ('semanal','quinzenal','mensal','bimestral','trimestral','quadrimestral','semestral','anual','vigencia')
      AND (periodo_apuracao <> 'vigencia'
           OR (vigencia_fim IS NOT NULL AND extract(year FROM vigencia_fim) = extract(year FROM vigencia_inicio))))
);
NOTIFY pgrst, 'reload schema';
