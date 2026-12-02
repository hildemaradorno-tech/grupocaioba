-- Em quais empresas o usuário é o Responsável pelas comissões (setores marcados como Responsável).
-- NULL = em todas as empresas liberadas a ele (como era antes); lista = só nessas.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS comissao_responsavel_empresas uuid[];
