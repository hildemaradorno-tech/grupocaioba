-- Gestão de Projetos › Configurar E-mails (10/12/2026): toda segunda-feira, um e-mail por responsável com todas
-- as suas tarefas em atraso, até serem concluídas. Ligado por padrão; desliga na engrenagem › Configurar E-mails.
ALTER TABLE proj_email_config
  ADD COLUMN IF NOT EXISTS tarefa_atraso_semanal_ativo boolean NOT NULL DEFAULT true;
