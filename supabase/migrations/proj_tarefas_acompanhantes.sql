-- Gestão de Projetos: acompanhantes da tarefa (03/12/2026).
-- Usuários do portal (usuarios.id) que acompanham a tarefa. Ao salvar a tarefa no formulário, o portal
-- pergunta se envia e-mail da atualização a eles (POST /api/projetos/tarefas/:id/avisar-acompanhantes).
-- Não recebem: os responsáveis do projeto e quem fez a alteração.
ALTER TABLE proj_tarefas
  ADD COLUMN IF NOT EXISTS acompanhantes_ids uuid[] NOT NULL DEFAULT '{}';

NOTIFY pgrst, 'reload schema';
