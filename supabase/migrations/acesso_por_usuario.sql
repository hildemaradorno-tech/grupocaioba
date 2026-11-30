-- Liberação de Empresas, Departamentos e Setores passa do Grupo de Acessos para o cadastro do Usuário
-- (28/11/2026). O grupo continua definindo telas e ações. Copia a configuração atual de cada grupo para
-- os usuários dele, para ninguém perder acesso. As tabelas por grupo ficam no banco, sem uso.

-- Empresas (mesma regra de antes: sem nenhuma marcada = nenhuma empresa; administrador vê todas)
CREATE TABLE IF NOT EXISTS permissoes_empresa_usuario (
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  empresa_id uuid NOT NULL REFERENCES dim_empresas(id) ON DELETE CASCADE,
  criado_em  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, empresa_id)
);

-- Departamentos: modo NULL = sem configuração (Projetos mostra só os projetos do próprio responsável),
-- TODOS = sem restrição, INDIVIDUAL = só os marcados
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS depto_modo text;
CREATE TABLE IF NOT EXISTS permissoes_depto_usuario (
  usuario_id        uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  departamento_nome text NOT NULL,
  criado_em         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, departamento_nome)
);

-- Setores: TODOS = sem restrição, INDIVIDUAL = só os marcados
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS setor_modo text NOT NULL DEFAULT 'TODOS';
CREATE TABLE IF NOT EXISTS permissoes_setor_usuario (
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  setor_id   uuid NOT NULL REFERENCES dim_setores(id) ON DELETE CASCADE,
  criado_em  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (usuario_id, setor_id)
);

-- Cópia do grupo para cada usuário (só roda para quem ainda não tem nada próprio)
INSERT INTO permissoes_empresa_usuario (usuario_id, empresa_id)
SELECT u.id, p.empresa_id FROM usuarios u JOIN permissoes_empresa_grupo p ON p.grupo_id = u.grupo_id
WHERE NOT EXISTS (SELECT 1 FROM permissoes_empresa_usuario x WHERE x.usuario_id = u.id)
ON CONFLICT DO NOTHING;

UPDATE usuarios u SET depto_modo = g.projetos_depto_modo
FROM grupos_acesso g WHERE g.id = u.grupo_id AND u.depto_modo IS NULL;
INSERT INTO permissoes_depto_usuario (usuario_id, departamento_nome)
SELECT u.id, p.departamento_nome FROM usuarios u JOIN permissoes_depto_grupo p ON p.grupo_id = u.grupo_id
WHERE NOT EXISTS (SELECT 1 FROM permissoes_depto_usuario x WHERE x.usuario_id = u.id)
ON CONFLICT DO NOTHING;

UPDATE usuarios u SET setor_modo = COALESCE(g.setor_modo, 'TODOS')
FROM grupos_acesso g WHERE g.id = u.grupo_id;
INSERT INTO permissoes_setor_usuario (usuario_id, setor_id)
SELECT u.id, p.setor_id FROM usuarios u JOIN permissoes_setor_grupo p ON p.grupo_id = u.grupo_id
WHERE NOT EXISTS (SELECT 1 FROM permissoes_setor_usuario x WHERE x.usuario_id = u.id)
ON CONFLICT DO NOTHING;

-- Segurança: todos leem (o login lê o próprio escopo); só quem gerencia usuários grava
ALTER TABLE permissoes_empresa_usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissoes_depto_usuario ENABLE ROW LEVEL SECURITY;
ALTER TABLE permissoes_setor_usuario ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['permissoes_empresa_usuario','permissoes_depto_usuario','permissoes_setor_usuario'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS sel_auth ON %I', t);
    EXECUTE format('DROP POLICY IF EXISTS escrita_usuarios ON %I', t);
    EXECUTE format('CREATE POLICY sel_auth ON %I FOR SELECT TO authenticated USING (true)', t);
    EXECUTE format('CREATE POLICY escrita_usuarios ON %I FOR ALL TO authenticated USING ((SELECT sec_tem_menu(VARIADIC ARRAY[''usuarios'']))) WITH CHECK ((SELECT sec_tem_menu(VARIADIC ARRAY[''usuarios''])))', t);
  END LOOP;
END $$;

SELECT (SELECT count(*) FROM permissoes_empresa_usuario) AS empresas,
       (SELECT count(*) FROM permissoes_depto_usuario) AS deptos,
       (SELECT count(*) FROM permissoes_setor_usuario) AS setores,
       (SELECT count(*) FROM usuarios WHERE depto_modo = 'INDIVIDUAL') AS usuarios_depto_individual;
