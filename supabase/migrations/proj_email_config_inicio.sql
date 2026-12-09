-- Gestão de Projetos › Configurar E-mails (09/12/2026): aviso "Tarefa começa hoje" ao responsável da tarefa
-- no dia da Data Início. Ligado por padrão; desliga na engrenagem › Configurar E-mails.
ALTER TABLE proj_email_config
  ADD COLUMN IF NOT EXISTS tarefa_inicio_ativo boolean NOT NULL DEFAULT true;
