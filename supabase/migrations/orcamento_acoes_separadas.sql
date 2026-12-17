-- 17/12/2026 — Orçamento: ações separadas no Grupo de Acessos.
-- Antes "editar" cobria valores + Centro de Resultado + Incluir Conta; quem tinha "editar" ganha as 2 ações novas.
insert into public.permissoes_grupo_acoes (grupo_id, menu_path, acao)
select g.grupo_id, 'gestao/orcamentos', a.acao
from public.permissoes_grupo_acoes g
cross join (values ('centro'), ('incluir')) a(acao)
where g.menu_path = 'gestao/orcamentos' and g.acao = 'editar'
  and not exists (select 1 from public.permissoes_grupo_acoes x
                  where x.grupo_id = g.grupo_id and x.menu_path = 'gestao/orcamentos' and x.acao = a.acao);
