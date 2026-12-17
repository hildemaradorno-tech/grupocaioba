-- Usuário PJ (prestador de serviços): marcado em Usuários → Dados do Usuário, ao lado do Nome no sistema.
-- PJ não precisa de funcionário vinculado (não entra no aviso "Sem funcionário vinculado").
ALTER TABLE public.usuarios ADD COLUMN IF NOT EXISTS is_pj boolean NOT NULL DEFAULT false;
SELECT count(*) FILTER (WHERE is_pj) AS pj, count(*) AS total FROM public.usuarios;
