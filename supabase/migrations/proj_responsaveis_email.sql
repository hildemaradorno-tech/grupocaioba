-- Gestão de Projetos: e-mail no cadastro de Responsáveis (03/12/2026).
-- Para responsáveis sem login no portal (sem usuario_id) poderem acompanhar tarefas e receber e-mail.
-- Quando o responsável está vinculado a um usuário, vale o e-mail do usuário.
ALTER TABLE proj_responsaveis
  ADD COLUMN IF NOT EXISTS email text;

NOTIFY pgrst, 'reload schema';
