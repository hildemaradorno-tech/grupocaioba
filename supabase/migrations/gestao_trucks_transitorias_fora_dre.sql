-- Trucks: Apuração do Resultado (4.1.1.01.01), Transitórias Ativas (5.1.1.01.01) e Transitórias Passivas (5.1.1.02.01)
-- estavam no Cód. Grupo DRE "( - ) Participações e Contribuições". No Power BI (Plano de Contas - Padrão.xlsx, aba CONTA 4)
-- elas têm CodGrupoDRE em branco e não entram na DRE. Aqui: sem Cód. Grupo DRE e marcadas como Balanço (elas e as de baixo),
-- para a DRE bater com o Power BI e não caírem no alerta de "sem Cód. Grupo DRE".
begin;
with recursive alvo as (
  select p.id from ctb_plano_contas p join dim_empresas e on e.id = p.empresa_id
   where e.empresa_fantasia like 'CAIOBÁ TRUCKS%' and p.codigo in ('4.1.1.01.01', '5.1.1.01.01', '5.1.1.02.01')
  union
  select f.id from ctb_plano_contas f join alvo a on f.conta_pai_id = a.id
)
update ctb_plano_contas set linha_dre_id = null, demonstrativo = 'BALANCO' where id in (select id from alvo);

-- DRE Gerencial: plano de contas passa a trazer o demonstrativo (9º item) para ignorar contas de Balanço.
CREATE OR REPLACE FUNCTION public.ctb_dre_dados(p_empresas uuid[], p_de date, p_ate date)
RETURNS json
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
AS $$
  SELECT json_build_object(
    'realizado', COALESCE((
      SELECT json_agg(json_build_array(r.empresa_id, r.competencia, r.conta_digitos, r.centro_texto, r.valor))
        FROM ctb_realizado r
       WHERE r.empresa_id = ANY (p_empresas) AND r.competencia BETWEEN p_de AND p_ate), '[]'::json),
    'orcado', COALESCE((
      SELECT json_agg(json_build_array(l.empresa_id, v.competencia, l.conta_id, l.cr_visual_id, v.valor))
        FROM ctb_orcamento_valores v
        JOIN ctb_orcamento_linhas l ON l.id = v.linha_id
       WHERE l.empresa_id = ANY (p_empresas) AND v.competencia BETWEEN p_de AND p_ate), '[]'::json),
    'contas', COALESCE((
      SELECT json_agg(json_build_array(p.id, p.empresa_id, p.codigo, p.descricao, p.tipo, p.conta_pai_id, p.linha_dre_id, p.cr_visual_id, p.demonstrativo))
        FROM ctb_plano_contas p
       WHERE p.empresa_id = ANY (p_empresas)), '[]'::json)
  )
$$;
REVOKE ALL ON FUNCTION public.ctb_dre_dados(uuid[], date, date) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.ctb_dre_dados(uuid[], date, date) TO authenticated;
commit;

NOTIFY pgrst, 'reload schema';
