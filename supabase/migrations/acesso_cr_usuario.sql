-- 16/12/2026 — Contabilidade: acesso por Centro de Resultado no cadastro do Usuário
-- e abas da DRE separadas no Grupo de Acessos.

-- 1) Centro de Resultado por usuário (Usuários › Liberar Acessos)
alter table public.usuarios add column if not exists cr_modo text not null default 'TODOS';
alter table public.usuarios drop constraint if exists usuarios_cr_modo_chk;
alter table public.usuarios add constraint usuarios_cr_modo_chk check (cr_modo in ('TODOS', 'INDIVIDUAL'));

create table if not exists public.permissoes_cr_usuario (
  usuario_id   uuid not null references public.usuarios(id) on delete cascade,
  cr_visual_id uuid not null references public.ctb_cr_visuais(id) on delete cascade,
  criado_em    timestamptz not null default now(),
  primary key (usuario_id, cr_visual_id)
);
alter table public.permissoes_cr_usuario enable row level security;
drop policy if exists sel_auth on public.permissoes_cr_usuario;
create policy sel_auth on public.permissoes_cr_usuario for select to authenticated using (true);
drop policy if exists escrita_usuarios on public.permissoes_cr_usuario;
create policy escrita_usuarios on public.permissoes_cr_usuario for all to authenticated
  using ((select sec_tem_menu(variadic array['usuarios'])))
  with check ((select sec_tem_menu(variadic array['usuarios'])));

-- 2) Abas da DRE com permissão própria: quem já tinha gestao/dre-gerencial ganha as 4 abas
insert into public.permissoes_grupo (grupo_id, menu_path)
select p.grupo_id, a.k
from public.permissoes_grupo p
cross join (values ('gestao/dre-gerencial/resumo'), ('gestao/dre-gerencial/dre'),
                   ('gestao/dre-gerencial/orcada'), ('gestao/dre-gerencial/analise')) a(k)
where p.menu_path = 'gestao/dre-gerencial'
  and not exists (select 1 from public.permissoes_grupo x where x.grupo_id = p.grupo_id and x.menu_path = a.k);

-- Exportar passa a ser por aba (DRE Gerencial, DRE Orçamentária, Análise de Resultado)
insert into public.permissoes_grupo_acoes (grupo_id, menu_path, acao)
select g.grupo_id, a.k, 'exportar'
from public.permissoes_grupo_acoes g
cross join (values ('gestao/dre-gerencial/dre'), ('gestao/dre-gerencial/orcada'), ('gestao/dre-gerencial/analise')) a(k)
where g.menu_path = 'gestao/dre-gerencial' and g.acao = 'exportar'
  and not exists (select 1 from public.permissoes_grupo_acoes x where x.grupo_id = g.grupo_id and x.menu_path = a.k and x.acao = 'exportar');

-- gestao/dre-gerencial agora é só o botão "Atualizar realizado" (o próprio checkbox); ações antigas saem
-- (quem tinha a tela mas não o "editar" perde o botão Atualizar, como antes)
delete from public.permissoes_grupo p
where p.menu_path = 'gestao/dre-gerencial'
  and not exists (select 1 from public.permissoes_grupo_acoes g where g.grupo_id = p.grupo_id and g.menu_path = 'gestao/dre-gerencial' and g.acao = 'editar');
delete from public.permissoes_grupo_acoes where menu_path = 'gestao/dre-gerencial';

-- 3) Permissão órfã (tela inexistente)
delete from public.permissoes_grupo_acoes where menu_path = 'auditoria-externa/impactos';
delete from public.permissoes_grupo where menu_path = 'auditoria-externa/impactos';
