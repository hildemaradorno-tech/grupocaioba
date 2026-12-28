-- Campanha Pós-Venda - DAF (28/12/2026): Recepcionista de Serviços fora da campanha.
-- Só Campo Grande tinha a função ativa (regras de out/2026, que valem para o trimestre). Marca a linha como
-- excluída, igual ao Excluir da engrenagem na aba Regras; os valores antigos ficam guardados (dá para voltar).
do $$
declare n int;
begin
  update public.fato_campanha_regras
     set dados = jsonb_set(dados, '{linhasRemovidas}',
           coalesce(dados->'linhasRemovidas', '{}'::jsonb)
           || jsonb_build_object('CG', coalesce(dados#>'{linhasRemovidas,CG}', '{}'::jsonb) || '{"gmvi3lu2d": true}'::jsonb))
   where ano = 2026 and mes = 10 and unidade = 'CG'
     and dados#>>'{gruposBonus,CG,gmvi3lu2d,nome}' = 'Recepcionista de Serviços';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Esperava 1 linha, encontrei %', n; end if;
end $$;
