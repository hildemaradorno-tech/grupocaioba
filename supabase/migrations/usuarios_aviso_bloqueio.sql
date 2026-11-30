-- Data do último "aviso de bloqueio por falta de uso" enviado ao usuário (tela Usuários → engrenagem)
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS aviso_bloqueio_em timestamptz;
