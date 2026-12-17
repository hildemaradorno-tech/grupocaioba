-- Usuário Terceiro / Fornecedor: marcado em Usuários → Dados do Usuário, ao lado de "Usuário PJ".
-- Igual ao PJ: não precisa de funcionário vinculado (não entra no aviso "Sem funcionário vinculado").
ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS is_terceiro boolean NOT NULL DEFAULT false;
SELECT count(*) FILTER (WHERE is_terceiro) AS terceiros, count(*) AS total FROM public.usuarios;
