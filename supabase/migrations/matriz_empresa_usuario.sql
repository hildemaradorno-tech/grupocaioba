-- Matriz Empresa (Usuários → Editar → aba "Matriz Empresa", 16/12/2026)
-- Empresas por menu e por usuário. Sem linha = Padrão (empresas da aba Liberar Acessos,
-- permissoes_empresa_usuario). Com linha = Personalizado: naquele menu valem só as empresas da lista.
-- As chaves de menu são as de src/config/menusEmpresa.js.

CREATE TABLE IF NOT EXISTS public.permissoes_empresa_usuario_menu (
  usuario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE CASCADE,
  menu       text NOT NULL,
  empresas   uuid[] NOT NULL DEFAULT '{}',
  PRIMARY KEY (usuario_id, menu)
);
ALTER TABLE public.permissoes_empresa_usuario_menu ENABLE ROW LEVEL SECURITY;
-- Mesmas regras de permissoes_empresa_usuario: leitura para logados, gravação por quem tem o menu Usuários
DROP POLICY IF EXISTS sel_auth ON public.permissoes_empresa_usuario_menu;
CREATE POLICY sel_auth ON public.permissoes_empresa_usuario_menu FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS escrita_usuarios ON public.permissoes_empresa_usuario_menu;
CREATE POLICY escrita_usuarios ON public.permissoes_empresa_usuario_menu FOR ALL TO authenticated
  USING ((SELECT sec_tem_menu(VARIADIC ARRAY['usuarios'])))
  WITH CHECK ((SELECT sec_tem_menu(VARIADIC ARRAY['usuarios'])));

-- Empresas do usuário logado num menu: a lista personalizada ou, sem ela, as da aba Liberar Acessos.
CREATE OR REPLACE FUNCTION public.sec_empresas_menu(p_menu text)
RETURNS uuid[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT m.empresas FROM permissoes_empresa_usuario_menu m
      WHERE m.usuario_id = sec_usuario_id() AND m.menu = p_menu),
    ARRAY(SELECT pe.empresa_id FROM permissoes_empresa_usuario pe WHERE pe.usuario_id = sec_usuario_id())
  )
$$;

-- Tabelas que já conferiam a empresa no banco passam a conferir pelo menu delas
ALTER POLICY escopo_empresa ON public.frota_veiculos
  USING ((SELECT sec_is_admin()) OR empresa_id IN (SELECT unnest(sec_empresas_menu('frota'))))
  WITH CHECK ((SELECT sec_is_admin()) OR empresa_id IN (SELECT unnest(sec_empresas_menu('frota'))));
ALTER POLICY escopo_empresa ON public.arm_veiculos
  USING ((SELECT sec_is_admin()) OR empresa_id IN (SELECT unnest(sec_empresas_menu('armazenamento-veiculos'))))
  WITH CHECK ((SELECT sec_is_admin()) OR empresa_id IN (SELECT unnest(sec_empresas_menu('armazenamento-veiculos'))));
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['fato_rascunho_metas_pecas','fato_rascunho_metas_servicos_mecanico','fato_rascunho_metas_servicos_consultor','fato_metas_publicadas']
  LOOP
    EXECUTE format('ALTER POLICY metas_por_empresa ON public.%I
      USING ((SELECT sec_is_admin()) OR empresa_id IN (SELECT unnest(sec_empresas_menu(''metas''))))
      WITH CHECK ((SELECT sec_is_admin()) OR empresa_id IN (SELECT unnest(sec_empresas_menu(''metas''))))', t);
  END LOOP;
END $$;

SELECT tablename, policyname, left(qual, 120) AS regra FROM pg_policies
WHERE qual LIKE '%sec_empresas_menu%' ORDER BY 1;
