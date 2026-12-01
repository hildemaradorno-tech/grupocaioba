-- O cargo do usuário vinculado a um funcionário acompanha o cargo do funcionário (cadastro de Funcionários).
-- Antes, o cargo era copiado só na hora de vincular e ficava desatualizado quando o funcionário mudava de cargo.
CREATE OR REPLACE FUNCTION sync_cargo_usuario_funcionario()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.cargo_id IS DISTINCT FROM OLD.cargo_id THEN
    UPDATE usuarios SET cargo_id = NEW.cargo_id WHERE funcionario_id = NEW.id;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_sync_cargo_usuario ON dim_funcionarios;
CREATE TRIGGER trg_sync_cargo_usuario AFTER UPDATE OF cargo_id ON dim_funcionarios
  FOR EACH ROW EXECUTE FUNCTION sync_cargo_usuario_funcionario();

-- Acerta quem já está diferente
UPDATE usuarios u SET cargo_id = f.cargo_id
FROM dim_funcionarios f WHERE f.id = u.funcionario_id AND u.cargo_id IS DISTINCT FROM f.cargo_id;
