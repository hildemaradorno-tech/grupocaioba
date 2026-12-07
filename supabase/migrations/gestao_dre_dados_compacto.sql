-- Desempenho da DRE (07/12/2026, achado pelo Monitor Supabase): ctb_dre_dados devolvia até ~9 MB de texto por chamada
-- (empresa, conta e centro repetidos em todos os meses; média 1,7 s e pico 7,3 s no servidor Nano).
-- Esta versão traz os MESMOS dados com cada conta/centro uma vez só e os meses em listas. O portal desmonta em
-- getCtbDreDados (supabaseClient.js). A função antiga continua existindo para a versão do portal já publicada.
--   empresa = posição (1, 2, 3...) em p_empresas; mês = ano*12 + (mês-1)
--   realizado: [empresa, conta_digitos, centro_texto, [meses], [valores]]
--   orcado:    [empresa, conta_id, cr_visual_id, [meses], [valores]]
--   contas:    [id, empresa, codigo, descricao, tipo, conta_pai_id, linha_dre_id, cr_visual_id, demonstrativo]
-- p_so_realizado = true (Planejamento): não monta orçado nem plano de contas, que aquela tela não usa daqui.
-- SECURITY INVOKER: respeita o RLS de cada tabela, como a antiga.
CREATE OR REPLACE FUNCTION public.ctb_dre_dados_compacto(p_empresas uuid[], p_de date, p_ate date, p_so_realizado boolean DEFAULT false)
RETURNS json
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public'
SET work_mem TO '16MB'
AS $$
  SELECT json_build_object(
    'realizado', COALESCE((
      SELECT json_agg(json_build_array(array_position(p_empresas, g.empresa_id), g.conta_digitos, g.centro_texto, g.meses, g.valores))
        FROM (SELECT r.empresa_id, r.conta_digitos, r.centro_texto,
                     array_agg((extract(year FROM r.competencia) * 12 + extract(month FROM r.competencia) - 1)::int) AS meses,
                     array_agg(r.valor) AS valores
                FROM ctb_realizado r
               WHERE r.empresa_id = ANY (p_empresas) AND r.competencia BETWEEN p_de AND p_ate
               GROUP BY r.empresa_id, r.conta_digitos, r.centro_texto) g), '[]'::json),
    'orcado', CASE WHEN p_so_realizado THEN '[]'::json ELSE COALESCE((
      SELECT json_agg(json_build_array(array_position(p_empresas, l.empresa_id), l.conta_id, l.cr_visual_id, g.meses, g.valores))
        FROM (SELECT v.linha_id,
                     array_agg((extract(year FROM v.competencia) * 12 + extract(month FROM v.competencia) - 1)::int) AS meses,
                     array_agg(v.valor) AS valores
                FROM ctb_orcamento_valores v
               WHERE v.competencia BETWEEN p_de AND p_ate
               GROUP BY v.linha_id) g
        JOIN ctb_orcamento_linhas l ON l.id = g.linha_id
       WHERE l.empresa_id = ANY (p_empresas)), '[]'::json) END,
    'contas', CASE WHEN p_so_realizado THEN '[]'::json ELSE COALESCE((
      SELECT json_agg(json_build_array(p.id, array_position(p_empresas, p.empresa_id), p.codigo, p.descricao, p.tipo, p.conta_pai_id, p.linha_dre_id, p.cr_visual_id, p.demonstrativo))
        FROM ctb_plano_contas p
       WHERE p.empresa_id = ANY (p_empresas)), '[]'::json) END
  )
$$;
REVOKE ALL ON FUNCTION public.ctb_dre_dados_compacto(uuid[], date, date, boolean) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.ctb_dre_dados_compacto(uuid[], date, date, boolean) TO authenticated;

NOTIFY pgrst, 'reload schema';
