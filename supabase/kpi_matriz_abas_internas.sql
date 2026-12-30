-- Matriz de KPIs - DAF (29/12/2026): abas internas de Resultados e do Bloco 2 viram permissões próprias no Grupo de Acessos.
-- Quem já tinha a aba principal continua vendo todas as sub-abas (nada some para ninguém).
insert into permissoes_grupo (grupo_id, menu_path)
select p.grupo_id, n.novo
from permissoes_grupo p
join (values
  ('kpi/resultados', 'kpi/resultados/vendas'),
  ('kpi/resultados', 'kpi/resultados/servicos'),
  ('kpi/resultados', 'kpi/resultados/pecas'),
  ('kpi/bloco2-operacional', 'kpi/bloco2-operacional/vendas'),
  ('kpi/bloco2-operacional', 'kpi/bloco2-operacional/servicos'),
  ('kpi/bloco2-operacional', 'kpi/bloco2-operacional/pecas')
) as n(pai, novo) on n.pai = p.menu_path
on conflict (grupo_id, menu_path) do nothing;
