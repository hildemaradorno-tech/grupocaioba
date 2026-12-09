-- Gestão de Projetos › Comentários (proj_deliberacoes): aprovação opcional (09/12/2026).
-- Quem comenta pode pedir a aprovação de um usuário do portal; ele recebe e-mail, abre o portal e responde
-- Sim (aprovado) ou Não (reprovado, com motivo). Fica registrado quem respondeu, data e hora.
-- Os campos de aprovação só são gravados pelo backend (service_role): pela tela ninguém marca "aprovado".

ALTER TABLE proj_deliberacoes
  ADD COLUMN IF NOT EXISTS aprovacao_status        text,          -- null | 'pendente' | 'aprovado' | 'reprovado'
  ADD COLUMN IF NOT EXISTS aprovador_id            uuid,          -- usuarios.id
  ADD COLUMN IF NOT EXISTS aprovador_nome          text,
  ADD COLUMN IF NOT EXISTS aprovacao_solicitada_por text,         -- nome de quem pediu
  ADD COLUMN IF NOT EXISTS aprovacao_solicitada_email text,       -- e-mail de quem pediu (recebe o resultado)
  ADD COLUMN IF NOT EXISTS aprovacao_solicitada_em timestamptz,
  ADD COLUMN IF NOT EXISTS aprovacao_respondida_por text,         -- nome de quem respondeu
  ADD COLUMN IF NOT EXISTS aprovacao_respondida_em timestamptz,
  ADD COLUMN IF NOT EXISTS aprovacao_motivo        text;          -- obrigatório quando reprovado

DO $$ BEGIN
  ALTER TABLE proj_deliberacoes ADD CONSTRAINT proj_deliberacoes_aprovacao_status_chk
    CHECK (aprovacao_status IS NULL OR aprovacao_status IN ('pendente', 'aprovado', 'reprovado'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS proj_deliberacoes_aprovador_pendente_idx
  ON proj_deliberacoes (aprovador_id) WHERE aprovacao_status = 'pendente';

-- Trava: pela tela (anon/authenticated) não dá para mexer nos campos de aprovação,
-- nem alterar texto/data de comentário já aprovado.
CREATE OR REPLACE FUNCTION proj_deliberacoes_trava_aprovacao() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF coalesce(auth.role(), '') = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.aprovacao_status IS NOT NULL OR NEW.aprovador_id IS NOT NULL OR NEW.aprovacao_respondida_em IS NOT NULL THEN
      RAISE EXCEPTION 'A aprovação do comentário só pode ser feita pelo botão Pedir aprovação.';
    END IF;
    RETURN NEW;
  END IF;
  IF (NEW.aprovacao_status, NEW.aprovador_id, NEW.aprovador_nome, NEW.aprovacao_solicitada_por, NEW.aprovacao_solicitada_email,
      NEW.aprovacao_solicitada_em, NEW.aprovacao_respondida_por, NEW.aprovacao_respondida_em, NEW.aprovacao_motivo)
     IS DISTINCT FROM
     (OLD.aprovacao_status, OLD.aprovador_id, OLD.aprovador_nome, OLD.aprovacao_solicitada_por, OLD.aprovacao_solicitada_email,
      OLD.aprovacao_solicitada_em, OLD.aprovacao_respondida_por, OLD.aprovacao_respondida_em, OLD.aprovacao_motivo) THEN
    RAISE EXCEPTION 'A aprovação do comentário só pode ser alterada pelo aprovador, no portal.';
  END IF;
  IF OLD.aprovacao_status = 'aprovado' AND (NEW.texto IS DISTINCT FROM OLD.texto OR NEW.data IS DISTINCT FROM OLD.data) THEN
    RAISE EXCEPTION 'Comentário aprovado não pode ser alterado.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_proj_deliberacoes_trava_aprovacao ON proj_deliberacoes;
CREATE TRIGGER trg_proj_deliberacoes_trava_aprovacao
  BEFORE INSERT OR UPDATE ON proj_deliberacoes
  FOR EACH ROW EXECUTE FUNCTION proj_deliberacoes_trava_aprovacao();
