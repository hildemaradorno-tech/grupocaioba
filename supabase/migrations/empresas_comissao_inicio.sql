-- Início das comissões no portal, por empresa (engrenagem em Processamento de Comissões).
-- Antes deste mês o Processamento não mostra setores pendentes sem cálculo e a conferência
-- de retroativos não volta. NULL = sem limite.
ALTER TABLE dim_empresas ADD COLUMN IF NOT EXISTS comissao_inicio date;

NOTIFY pgrst, 'reload schema';
