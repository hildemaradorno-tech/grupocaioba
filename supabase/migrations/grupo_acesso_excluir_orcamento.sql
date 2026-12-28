-- Orçamento (28/12/2026): ação nova "excluir" (lixeira na linha da conta, ação própria no Grupo de Acessos).
-- Pedido do usuário: liberar para os grupos que já têm "editar" no Orçamento (hoje: Gerente de Controladoria).
INSERT INTO permissoes_grupo_acoes (grupo_id, menu_path, acao)
SELECT DISTINCT a.grupo_id, a.menu_path, 'excluir'
FROM permissoes_grupo_acoes a
WHERE a.menu_path = 'gestao/orcamentos' AND a.acao = 'editar'
ON CONFLICT (grupo_id, menu_path, acao) DO NOTHING;
