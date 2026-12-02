-- Desempenho da DRE Gerencial (01/12/2026): uma chamada só traz realizado, orçado e plano de contas do período,
-- em listas compactas (arrays), no lugar de dezenas de páginas de 1.000 linhas. SECURITY INVOKER: respeita o RLS
-- de cada tabela (o usuário só recebe o que já podia ler).
--   realizado: [empresa_id, competencia, conta_digitos, centro_texto, valor]
--   orcado:    [empresa_id, competencia, conta_id, cr_visual_id, valor]
--   contas:    [id, empresa_id, codigo, descricao, tipo, conta_pai_id, linha_dre_id, cr_visual_id]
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
      SELECT json_agg(json_build_array(p.id, p.empresa_id, p.codigo, p.descricao, p.tipo, p.conta_pai_id, p.linha_dre_id, p.cr_visual_id))
        FROM ctb_plano_contas p
       WHERE p.empresa_id = ANY (p_empresas)), '[]'::json)
  )
$$;
REVOKE ALL ON FUNCTION public.ctb_dre_dados(uuid[], date, date) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.ctb_dre_dados(uuid[], date, date) TO authenticated;

NOTIFY pgrst, 'reload schema';
