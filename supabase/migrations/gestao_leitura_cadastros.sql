-- Contabilidade › Gestão (Orçamentos e DRE Gerencial) lê os cadastros da Estrutura Contábil (01/12/2026).
-- As tabelas abaixo só liberavam acesso a quem tem o menu Estrutura Contábil (controladoria/...). Quem tem só os
-- menus da Gestão (gestao/...) precisa LER (sem alterar): Plano de Contas, linhas da DRE e Centros de Resultado.
-- Política extra só de SELECT — a gravação continua restrita à política por_modulo de cada tabela.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ctb_plano_contas', 'ctb_dre_linhas', 'ctb_centros_resultado', 'ctb_centro_resultado_empresas', 'ctb_cr_visuais']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS leitura_gestao ON %I', t);
    EXECUTE format('CREATE POLICY leitura_gestao ON %I FOR SELECT TO authenticated USING (public.sec_tem_menu_like(%L))', t, 'gestao/');
  END LOOP;
END $$;

-- Gestão › Orçamentos: "Definir centro na conta" grava ctb_plano_contas.cr_visual_id — permite UPDATE só para quem tem o menu.
DROP POLICY IF EXISTS gestao_centro_conta ON ctb_plano_contas;
CREATE POLICY gestao_centro_conta ON ctb_plano_contas FOR UPDATE TO authenticated
  USING (public.sec_tem_menu_like('gestao/orcamentos'))
  WITH CHECK (public.sec_tem_menu_like('gestao/orcamentos'));

NOTIFY pgrst, 'reload schema';
