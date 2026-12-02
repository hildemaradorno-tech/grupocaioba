-- Acesso por Setor retirado (01/12/2026): só restringia o BI Possibilidades, que passa a mostrar todos os
-- setores para quem tem a tela. O Acesso à Cálculo de Comissões (setores de comissão) não muda.
DROP TABLE IF EXISTS permissoes_setor_usuario;
DROP TABLE IF EXISTS permissoes_setor_grupo;
ALTER TABLE usuarios DROP COLUMN IF EXISTS setor_modo;
ALTER TABLE grupos_acesso DROP COLUMN IF EXISTS setor_modo;
