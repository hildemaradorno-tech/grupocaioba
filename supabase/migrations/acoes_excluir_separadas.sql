-- Grupo de Acessos: "Excluir" sempre separado de Criar/Editar/Registrar (pedido de 16/12/2026).
-- Ações novas: projetos/excluir_comentario, armazenamento-veiculos/excluir_inspecao|excluir_partida|excluir_observacao,
-- frota/km/excluir, frota/seguros/excluir_apolice, suporte/manual-dealernet|manual-dattos/excluir, projetos/custos/excluir.
-- Quem já tinha a ação antiga (que incluía excluir) recebe a nova, para ninguém perder o que já fazia;
-- depois é só desmarcar no Grupo de Acessos.

INSERT INTO permissoes_grupo_acoes (grupo_id, menu_path, acao)
SELECT a.grupo_id, a.menu_path, m.nova
FROM permissoes_grupo_acoes a
JOIN (VALUES
  ('projetos', 'deliberacao', 'excluir_comentario'),
  ('armazenamento-veiculos', 'registrar_inspecao', 'excluir_inspecao'),
  ('armazenamento-veiculos', 'registrar_partida', 'excluir_partida'),
  ('armazenamento-veiculos', 'registrar_observacao', 'excluir_observacao'),
  ('frota/km', 'lancar', 'excluir'),
  ('frota/seguros', 'anexar', 'excluir_apolice'),
  ('suporte/manual-dealernet', 'editar', 'excluir'),
  ('suporte/manual-dattos', 'editar', 'excluir'),
  ('projetos/custos', 'editar', 'excluir')
) AS m(menu, antiga, nova) ON m.menu = a.menu_path AND m.antiga = a.acao
ON CONFLICT (grupo_id, menu_path, acao) DO NOTHING;

-- Banco: gravar/alterar continua com a ação antiga; apagar passa a exigir a ação de excluir.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('arm_inspecoes',   'armazenamento-veiculos', 'registrar_inspecao',   'excluir_inspecao',   'arm_veiculos'),
    ('arm_partidas',    'armazenamento-veiculos', 'registrar_partida',    'excluir_partida',    'arm_veiculos'),
    ('arm_observacoes', 'armazenamento-veiculos', 'registrar_observacao', 'excluir_observacao', 'arm_veiculos'),
    ('frota_km',        'frota/km',               'lancar',               'excluir',            'frota_veiculos')
  ) AS t(tabela, menu, gravar, excluir, pai)
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS escrita ON %I', r.tabela);
    EXECUTE format('DROP POLICY IF EXISTS escrita_inserir ON %I', r.tabela);
    EXECUTE format('DROP POLICY IF EXISTS escrita_alterar ON %I', r.tabela);
    EXECUTE format('DROP POLICY IF EXISTS escrita_excluir ON %I', r.tabela);
    EXECUTE format('CREATE POLICY escrita_inserir ON %I FOR INSERT TO authenticated
      WITH CHECK ((SELECT sec_tem_acao(%L, %L)) AND veiculo_id IN (SELECT id FROM %I))', r.tabela, r.menu, r.gravar, r.pai);
    EXECUTE format('CREATE POLICY escrita_alterar ON %I FOR UPDATE TO authenticated
      USING ((SELECT sec_tem_acao(%L, %L)) AND veiculo_id IN (SELECT id FROM %I))
      WITH CHECK ((SELECT sec_tem_acao(%L, %L)) AND veiculo_id IN (SELECT id FROM %I))', r.tabela, r.menu, r.gravar, r.pai, r.menu, r.gravar, r.pai);
    EXECUTE format('CREATE POLICY escrita_excluir ON %I FOR DELETE TO authenticated
      USING ((SELECT sec_tem_acao(%L, %L)) AND veiculo_id IN (SELECT id FROM %I))', r.tabela, r.menu, r.excluir, r.pai);
  END LOOP;
END $$;

-- Manuais: tópico criado/editado com "editar", excluído com "excluir" (os passos saem junto, em cascata).
DROP POLICY IF EXISTS escrita_por_acao ON sup_manual_topicos;
DROP POLICY IF EXISTS escrita_inserir ON sup_manual_topicos;
DROP POLICY IF EXISTS escrita_alterar ON sup_manual_topicos;
DROP POLICY IF EXISTS escrita_excluir ON sup_manual_topicos;
CREATE POLICY escrita_inserir ON sup_manual_topicos FOR INSERT TO authenticated
  WITH CHECK ((manual = 'dealernet' AND (SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')))
           OR (manual = 'dattos'    AND (SELECT sec_tem_acao('suporte/manual-dattos', 'editar'))));
CREATE POLICY escrita_alterar ON sup_manual_topicos FOR UPDATE TO authenticated
  USING ((manual = 'dealernet' AND (SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')))
      OR (manual = 'dattos'    AND (SELECT sec_tem_acao('suporte/manual-dattos', 'editar'))))
  WITH CHECK ((manual = 'dealernet' AND (SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')))
           OR (manual = 'dattos'    AND (SELECT sec_tem_acao('suporte/manual-dattos', 'editar'))));
CREATE POLICY escrita_excluir ON sup_manual_topicos FOR DELETE TO authenticated
  USING ((manual = 'dealernet' AND (SELECT sec_tem_acao('suporte/manual-dealernet', 'excluir')))
      OR (manual = 'dattos'    AND (SELECT sec_tem_acao('suporte/manual-dattos', 'excluir'))));

-- Arquivos do manual: apagar vale para quem edita (troca de imagem) ou exclui o tópico.
DROP POLICY IF EXISTS suporte_manuais_delete ON storage.objects;
CREATE POLICY suporte_manuais_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'suporte-manuais' AND (storage.foldername(name))[1] IN (
    SELECT t.id::text FROM sup_manual_topicos t
    WHERE (t.manual = 'dealernet' AND ((SELECT sec_tem_acao('suporte/manual-dealernet', 'editar')) OR (SELECT sec_tem_acao('suporte/manual-dealernet', 'excluir'))))
       OR (t.manual = 'dattos'    AND ((SELECT sec_tem_acao('suporte/manual-dattos', 'editar')) OR (SELECT sec_tem_acao('suporte/manual-dattos', 'excluir'))))));

SELECT menu_path, acao, count(*) AS grupos FROM permissoes_grupo_acoes
WHERE acao LIKE 'excluir%' AND menu_path IN ('projetos','armazenamento-veiculos','frota/km','frota/seguros','suporte/manual-dealernet','suporte/manual-dattos','projetos/custos')
GROUP BY 1, 2 ORDER BY 1, 2;
