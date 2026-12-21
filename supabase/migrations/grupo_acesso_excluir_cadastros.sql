-- Grupo de Acessos (21/12/2026, varredura "atualizar grupo de acesso"): 4 cadastros mostravam o botão Excluir
-- para todos, sem ação no Grupo de Acessos. Ganham a ação "excluir" própria (regra de 16/12: excluir sempre separado):
--   fornecedores, projetos/status, projetos/templates, treinamentos/grade (cursos).
-- Quem hoje vê a tela já podia excluir: recebe a ação nova, para ninguém perder o que fazia; depois é só desmarcar.

INSERT INTO permissoes_grupo_acoes (grupo_id, menu_path, acao)
SELECT DISTINCT p.grupo_id, p.menu_path, 'excluir'
FROM permissoes_grupo p
WHERE p.menu_path IN ('fornecedores', 'projetos/status', 'projetos/templates', 'treinamentos/grade')
ON CONFLICT (grupo_id, menu_path, acao) DO NOTHING;

-- Banco: apagar passa a exigir a ação. Política RESTRICTIVE só de DELETE: soma com as políticas que já existem
-- (ler, incluir e alterar continuam como estão).
DROP POLICY IF EXISTS excluir_exige_acao ON fornecedores;
CREATE POLICY excluir_exige_acao ON fornecedores AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT sec_tem_acao('fornecedores', 'excluir')));

DROP POLICY IF EXISTS excluir_exige_acao ON proj_status;
CREATE POLICY excluir_exige_acao ON proj_status AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT sec_tem_acao('projetos/status', 'excluir')));

DROP POLICY IF EXISTS excluir_exige_acao ON proj_templates;
CREATE POLICY excluir_exige_acao ON proj_templates AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT sec_tem_acao('projetos/templates', 'excluir')));

DROP POLICY IF EXISTS excluir_exige_acao ON trein_cursos;
CREATE POLICY excluir_exige_acao ON trein_cursos AS RESTRICTIVE FOR DELETE TO authenticated
  USING ((SELECT sec_tem_acao('treinamentos/grade', 'excluir')));
