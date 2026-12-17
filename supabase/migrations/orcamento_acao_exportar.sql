-- 17/12/2026 — Orçamento: nova ação "Exportar Orçamento no modelo da tela (Excel)".
-- Dada a quem já tem a tela Orçamento (gestao/orcamentos) no Grupo de Acessos.
insert into public.permissoes_grupo_acoes (grupo_id, menu_path, acao)
select p.grupo_id, 'gestao/orcamentos', 'exportar'
from public.permissoes_grupo p
where p.menu_path = 'gestao/orcamentos'
  and not exists (select 1 from public.permissoes_grupo_acoes x
                  where x.grupo_id = p.grupo_id and x.menu_path = 'gestao/orcamentos' and x.acao = 'exportar');
