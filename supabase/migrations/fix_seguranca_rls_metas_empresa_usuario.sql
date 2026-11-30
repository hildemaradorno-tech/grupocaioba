-- Metas: escopo por empresa no banco passa a conferir o cadastro do USUÁRIO (30/11/2026), acompanhando a
-- mudança "Acesso por Usuário" (acesso_por_usuario.sql). Antes conferia permissoes_empresa_grupo.
-- Administrador continua vendo tudo. Desfazer: rodar de novo fix_seguranca_rls_metas_empresa.sql.

CREATE OR REPLACE FUNCTION public.sec_usuario_id()
RETURNS uuid
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT id FROM public.usuarios
  WHERE ativo IS NOT FALSE AND lower(email) = lower(auth.jwt() ->> 'email')
  LIMIT 1
$$;

do $$
declare
  t text;
begin
  foreach t in array array['fato_rascunho_metas_pecas','fato_rascunho_metas_servicos_mecanico',
                           'fato_rascunho_metas_servicos_consultor','fato_metas_publicadas'] loop
    execute format('drop policy if exists metas_por_empresa on public.%I', t);
    execute format($f$
      create policy metas_por_empresa on public.%I
        for all to authenticated
        using ((select public.sec_is_admin())
               or empresa_id in (select pe.empresa_id from public.permissoes_empresa_usuario pe
                                 where pe.usuario_id = (select public.sec_usuario_id())))
        with check ((select public.sec_is_admin())
               or empresa_id in (select pe.empresa_id from public.permissoes_empresa_usuario pe
                                 where pe.usuario_id = (select public.sec_usuario_id())))
    $f$, t);
  end loop;
end $$;

NOTIFY pgrst, 'reload schema';
