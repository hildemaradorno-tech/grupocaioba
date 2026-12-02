-- Desempenho (01/12/2026): "canceling statement due to statement timeout" ao abrir a DRE Gerencial.
-- As políticas criadas para a Gestão chamavam sec_tem_menu_like() direto no USING — o Postgres avalia uma vez POR LINHA
-- (32 mil linhas de realizado + orçamento + plano). Embrulhado em (SELECT ...) vira InitPlan: avalia uma vez por consulta,
-- como já fazem as políticas antigas do sistema. Regras de acesso iguais.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ctb_realizado', 'ctb_realizado_arquivos'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS por_modulo ON %I', t);
    EXECUTE format('CREATE POLICY por_modulo ON %I FOR ALL TO authenticated USING ((SELECT public.sec_tem_menu_like(%L, %L, %L))) WITH CHECK ((SELECT public.sec_tem_menu_like(%L, %L, %L)))',
      t, 'gestao/', 'controladoria', 'integracoes/controladoria', 'gestao/', 'controladoria', 'integracoes/controladoria');
  END LOOP;
  FOREACH t IN ARRAY ARRAY['ctb_orcamento_linhas', 'ctb_orcamento_valores'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS por_modulo ON %I', t);
    EXECUTE format('CREATE POLICY por_modulo ON %I FOR ALL TO authenticated USING ((SELECT public.sec_tem_menu_like(%L, %L, %L))) WITH CHECK ((SELECT public.sec_tem_menu_like(%L, %L, %L)))',
      t, 'gestao/', 'controladoria', 'integracoes/controladoria', 'gestao/orcamentos', 'controladoria', 'integracoes/controladoria');
  END LOOP;
  FOREACH t IN ARRAY ARRAY['ctb_plano_contas', 'ctb_dre_linhas', 'ctb_centros_resultado', 'ctb_centro_resultado_empresas', 'ctb_cr_visuais'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS leitura_gestao ON %I', t);
    EXECUTE format('CREATE POLICY leitura_gestao ON %I FOR SELECT TO authenticated USING ((SELECT public.sec_tem_menu_like(%L)))', t, 'gestao/');
  END LOOP;
END $$;

DROP POLICY IF EXISTS gestao_centro_conta ON ctb_plano_contas;
CREATE POLICY gestao_centro_conta ON ctb_plano_contas FOR UPDATE TO authenticated
  USING ((SELECT public.sec_tem_menu_like('gestao/orcamentos')))
  WITH CHECK ((SELECT public.sec_tem_menu_like('gestao/orcamentos')));

-- Índice para a leitura do orçado por período.
CREATE INDEX IF NOT EXISTS ctb_orcamento_valores_linha_comp_idx ON ctb_orcamento_valores (linha_id, competencia);

NOTIFY pgrst, 'reload schema';
