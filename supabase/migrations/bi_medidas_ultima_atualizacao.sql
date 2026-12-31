-- Sintonia Geral de Pós-Vendas (31/12/2026): "Atualizado em" do cabeçalho = gravação mais recente do realizado
-- (fato_bi_medidas_diario) no período e nas Medidas pedidas. Só leitura; respeita a RLS de quem chama.
create or replace function public.bi_medidas_ultima_atualizacao(p_inicio date, p_fim date, p_medida_ids uuid[])
returns timestamptz
language sql
stable
security invoker
set search_path = public
as $$
  select max(f.atualizado_em)
  from fato_bi_medidas_diario f
  where f.data between p_inicio and p_fim
    and f.medida_id = any(p_medida_ids)
$$;

grant execute on function public.bi_medidas_ultima_atualizacao(date, date, uuid[]) to authenticated;
