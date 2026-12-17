-- Usuário Diretoria: marcado em Usuários → Dados do Usuário, ao lado de "Usuário PJ" e "Terceiro / Fornecedor".
-- Igual aos outros dois: não precisa de funcionário vinculado (não entra no aviso "Sem funcionário vinculado").
ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS is_diretoria boolean NOT NULL DEFAULT false;
SELECT count(*) FILTER (WHERE is_diretoria) AS diretoria, count(*) AS total FROM public.usuarios;
