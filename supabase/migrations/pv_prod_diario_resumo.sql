-- Indicadores de Produtividade: resumo DIÁRIO pronto (07/12/2026, achado pelo Monitor Supabase).
-- vw_pv_prod_diario somava pv_prod_os (~167 mil linhas) a cada página lida (1,0 s em média, 890 vezes em 4 dias).
-- Agora a soma fica guardada em pv_prod_diario_resumo (~25 mil linhas), no mesmo modelo do resumo mensal.
-- Quem refaz é a MESMA função que o backend já chama no fim de cada atualização (pv_prod_mensal_recalcular):
-- não precisa publicar nada. As telas continuam lendo vw_pv_prod_diario, com as mesmas colunas e permissão.
begin;

create table if not exists public.pv_prod_diario_resumo (
  data          date not null,
  marca         text,
  empresa       text,
  papel         text,
  pessoa        text,
  hr_disp       numeric,
  hr_disp_reais numeric,
  hr_aplic      numeric,
  hr_vend_enc   numeric,
  hr_gasto_enc  numeric,
  hr_vend_fat   numeric,
  hr_gasto_fat  numeric,
  vl_servicos   numeric
);
-- mesma ordem usada pela tela (data, empresa, papel, pessoa)
create index if not exists pv_prod_diario_resumo_ordem_idx on public.pv_prod_diario_resumo (data, empresa, papel, pessoa);

alter table public.pv_prod_diario_resumo enable row level security;
drop policy if exists "por_modulo_leitura" on public.pv_prod_diario_resumo;
create policy "por_modulo_leitura" on public.pv_prod_diario_resumo for select to authenticated
  using ((select sec_tem_menu_like(variadic array['pos-vendas/'::text])));
revoke all on public.pv_prod_diario_resumo from anon, authenticated;
grant select on public.pv_prod_diario_resumo to authenticated;
grant select on public.pv_prod_diario_resumo to service_role;

-- Refaz os resumos (mensal e diário) de UM mês a partir de pv_prod_os
create or replace function public.pv_prod_mensal_recalcular(p_ano int, p_mes int)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ini date := make_date(p_ano, p_mes, 1);
  v_fim date := (make_date(p_ano, p_mes, 1) + interval '1 month')::date;
  v_n integer;
begin
  delete from pv_prod_diario_resumo where data >= v_ini and data < v_fim;
  insert into pv_prod_diario_resumo
  select data, marca, empresa, papel, pessoa,
         sum(hr_disp), sum(hr_disp_reais), sum(hr_aplic), sum(hr_vend_enc), sum(hr_gasto_enc),
         sum(hr_vend_fat), sum(hr_gasto_fat), sum(vl_servicos)
    from pv_prod_os
   where data >= v_ini and data < v_fim
   group by data, marca, empresa, papel, pessoa;

  delete from pv_prod_mensal_resumo where mes = v_ini;
  insert into pv_prod_mensal_resumo
  select date_trunc('month', data::timestamp)::date, marca, empresa, papel, pessoa,
         sum(hr_disp), sum(hr_disp_reais), sum(hr_aplic), sum(hr_vend_enc), sum(hr_gasto_enc),
         sum(hr_vend_fat), sum(hr_gasto_fat), sum(vl_servicos)
    from pv_prod_os
   where data >= v_ini and data < v_fim
   group by 1, marca, empresa, papel, pessoa;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.pv_prod_mensal_recalcular(int, int) from public, anon, authenticated;
grant execute on function public.pv_prod_mensal_recalcular(int, int) to service_role;

-- Carga inicial do diário
delete from public.pv_prod_diario_resumo;
insert into public.pv_prod_diario_resumo
select data, marca, empresa, papel, pessoa,
       sum(hr_disp), sum(hr_disp_reais), sum(hr_aplic), sum(hr_vend_enc), sum(hr_gasto_enc),
       sum(hr_vend_fat), sum(hr_gasto_fat), sum(vl_servicos)
  from public.pv_prod_os
 group by data, marca, empresa, papel, pessoa
 order by data, empresa, papel, pessoa;

-- A view que as telas leem passa a vir do resumo (mesmas colunas, mesma ordem)
create or replace view public.vw_pv_prod_diario with (security_invoker = true) as
select data, marca, empresa, papel, pessoa, hr_disp, hr_disp_reais, hr_aplic, hr_vend_enc, hr_gasto_enc,
       hr_vend_fat, hr_gasto_fat, vl_servicos
  from public.pv_prod_diario_resumo;
grant select on public.vw_pv_prod_diario to authenticated;

commit;

analyze public.pv_prod_diario_resumo;
notify pgrst, 'reload schema';
