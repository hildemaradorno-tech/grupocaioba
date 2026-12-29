-- Lançamento de Entrada de Documentos › nome do fornecedor em campo próprio na regra (29/12/2026).
ALTER TABLE ent_regras ADD COLUMN IF NOT EXISTS fornecedor_nome text;
-- As regras importadas da planilha nasceram com o nome do fornecedor como nome da regra
UPDATE ent_regras SET fornecedor_nome = nome
 WHERE fornecedor_nome IS NULL AND cardinality(fornecedores) = 1 AND criado_por = 'Importação da planilha';
NOTIFY pgrst, 'reload schema';
