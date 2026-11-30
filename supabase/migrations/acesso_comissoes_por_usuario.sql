-- "Acesso à Cálculo de Comissões" passa do Grupo de Acessos para o cadastro do Usuário (28/11/2026),
-- junto com Empresas/Departamentos/Setores. Copia a configuração atual de cada grupo para os usuários dele.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS comissao_escopo_habilitado boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS permissoes_comissao_usuario_modo (
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  dimensao   text NOT NULL,
  modo       text NOT NULL DEFAULT 'TODOS',
  PRIMARY KEY (usuario_id, dimensao)
);
CREATE TABLE IF NOT EXISTS permissoes_comissao_usuario_valor (
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  dimensao   text NOT NULL,
  valor      text NOT NULL,
  PRIMARY KEY (usuario_id, dimensao, valor)
);
CREATE TABLE IF NOT EXISTS permissoes_comissao_usuario_setor_nivel (
  usuario_id   uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  setor_id     uuid NOT NULL REFERENCES dim_setores(id) ON DELETE CASCADE,
  nivel_acesso text NOT NULL DEFAULT 'editar',
  responsavel  boolean NOT NULL DEFAULT false,
  PRIMARY KEY (usuario_id, setor_id)
);

UPDATE usuarios u SET comissao_escopo_habilitado = COALESCE(g.comissao_escopo_habilitado, false)
FROM grupos_acesso g WHERE g.id = u.grupo_id;
INSERT INTO permissoes_comissao_usuario_modo (usuario_id, dimensao, modo)
SELECT u.id, m.dimensao, m.modo FROM usuarios u JOIN permissoes_comissao_modo m ON m.grupo_id = u.grupo_id
ON CONFLICT DO NOTHING;
INSERT INTO permissoes_comissao_usuario_valor (usuario_id, dimensao, valor)
SELECT DISTINCT u.id, v.dimensao, v.valor FROM usuarios u JOIN permissoes_comissao_valor v ON v.grupo_id = u.grupo_id
ON CONFLICT DO NOTHING;
INSERT INTO permissoes_comissao_usuario_setor_nivel (usuario_id, setor_id, nivel_acesso, responsavel)
SELECT u.id, n.setor_id, n.nivel_acesso, n.responsavel FROM usuarios u JOIN permissoes_comissao_setor_nivel n ON n.grupo_id = u.grupo_id
ON CONFLICT DO NOTHING;

ALTER TABLE permissoes_comissao_usuario_modo ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissoes_comissao_usuario_valor ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissoes_comissao_usuario_setor_nivel ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['permissoes_comissao_usuario_modo','permissoes_comissao_usuario_valor','permissoes_comissao_usuario_setor_nivel'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS sel_auth ON %I', t);
    EXECUTE format('DROP POLICY IF EXISTS escrita_usuarios ON %I', t);
    EXECUTE format('CREATE POLICY sel_auth ON %I FOR SELECT TO authenticated USING (true)', t);
    EXECUTE format('CREATE POLICY escrita_usuarios ON %I FOR ALL TO authenticated USING ((SELECT sec_tem_menu(VARIADIC ARRAY[''usuarios'']))) WITH CHECK ((SELECT sec_tem_menu(VARIADIC ARRAY[''usuarios''])))', t);
  END LOOP;
END $$;

SELECT (SELECT count(*) FROM usuarios WHERE comissao_escopo_habilitado) AS habilitados,
       (SELECT count(*) FROM permissoes_comissao_usuario_modo) AS modos,
       (SELECT count(*) FROM permissoes_comissao_usuario_valor) AS valores,
       (SELECT count(*) FROM permissoes_comissao_usuario_setor_nivel) AS niveis;
