-- O "Nome completo" do usuário deixa de ser digitado: passa a ser o nome do Funcionário vinculado
-- (dim_funcionarios.nome_funcionario), usado em documentos (assinatura da Nota de Débito), comissões,
-- férias e custos de projetos. Sem funcionário vinculado = NULL (as telas usam o "Nome no sistema").
-- O cadastro de Funcionários vem em MAIÚSCULAS: grava em "Nome Próprio", com de/da/do/dos/das/e minúsculos.

CREATE OR REPLACE FUNCTION nome_proprio(txt text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT NULLIF(array_to_string(ARRAY(
    SELECT CASE WHEN lower(p) IN ('de','da','do','dos','das','e') THEN lower(p) ELSE initcap(p) END
    FROM unnest(regexp_split_to_array(btrim(txt), '\s+')) WITH ORDINALITY AS t(p, i)
    ORDER BY i
  ), ' '), '')
$$;

-- Usuário: ao vincular/trocar o funcionário
CREATE OR REPLACE FUNCTION sync_nome_completo_usuario()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.nome_completo := (SELECT nome_proprio(f.nome_funcionario) FROM dim_funcionarios f WHERE f.id = NEW.funcionario_id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_nome_completo_usuario ON usuarios;
CREATE TRIGGER trg_nome_completo_usuario BEFORE INSERT OR UPDATE OF funcionario_id, nome_completo ON usuarios
  FOR EACH ROW EXECUTE FUNCTION sync_nome_completo_usuario();

-- Funcionário: ao mudar o nome no cadastro, os usuários vinculados acompanham
CREATE OR REPLACE FUNCTION sync_nome_usuario_funcionario()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.nome_funcionario IS DISTINCT FROM OLD.nome_funcionario THEN
    UPDATE usuarios SET nome_completo = NULL WHERE funcionario_id = NEW.id; -- o trigger do usuário recalcula
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_sync_nome_usuario ON dim_funcionarios;
CREATE TRIGGER trg_sync_nome_usuario AFTER UPDATE OF nome_funcionario ON dim_funcionarios
  FOR EACH ROW EXECUTE FUNCTION sync_nome_usuario_funcionario();

-- Acerta todos os usuários agora (o trigger preenche a partir do funcionário vinculado)
UPDATE usuarios SET nome_completo = NULL;

SELECT nome, nome_completo FROM usuarios ORDER BY nome;
