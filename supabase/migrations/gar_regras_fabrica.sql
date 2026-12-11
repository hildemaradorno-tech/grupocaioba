-- Garantias DAF — Regras da Fábrica (Guia de Bolso do Concessionário DAF 2026), engrenagem → Regras da Fábrica.
-- Um valor só para cada regra (não é mês a mês como as Regras e Metas). Fica na linha única de gar_configuracoes.
--   fab_dias_shc              Inserir a solicitação no SHC: até N dias após o fim do reparo (fechamento da O.S.)
--   fab_dias_pecas            Enviar os dados para coleta/retorno de peças: até N dias após a solicitação (só referência)
--   fab_dias_fiscal           Enviar notas e documentos fiscais: até N dias após a aprovação (status FA)
--   fab_dias_reapresentacao   Corrigir e reapresentar: até N dias após a recusa (Data Final Avaliação)
--   fab_dias_correcao_doc     Corrigir documentos: até N dias após a comunicação do erro (só referência)
--   fab_valor_pre_autorizacao Pré-autorização da DAF para valores acima deste (R$)
--   fab_dias_guarda_pecas     Guardar as peças da garantia por N dias depois do fim do reparo, antes de descartar
-- gar_garantias.checklist_shc: conferência de 5 itens antes de lançar no SHC (aba Análise), { chave: true }.
ALTER TABLE gar_configuracoes ADD COLUMN IF NOT EXISTS fab_dias_shc              INTEGER       NOT NULL DEFAULT 15    CHECK (fab_dias_shc > 0);
ALTER TABLE gar_configuracoes ADD COLUMN IF NOT EXISTS fab_dias_pecas            INTEGER       NOT NULL DEFAULT 10    CHECK (fab_dias_pecas > 0);
ALTER TABLE gar_configuracoes ADD COLUMN IF NOT EXISTS fab_dias_fiscal           INTEGER       NOT NULL DEFAULT 15    CHECK (fab_dias_fiscal > 0);
ALTER TABLE gar_configuracoes ADD COLUMN IF NOT EXISTS fab_dias_reapresentacao   INTEGER       NOT NULL DEFAULT 15    CHECK (fab_dias_reapresentacao > 0);
ALTER TABLE gar_configuracoes ADD COLUMN IF NOT EXISTS fab_dias_correcao_doc     INTEGER       NOT NULL DEFAULT 15    CHECK (fab_dias_correcao_doc > 0);
ALTER TABLE gar_configuracoes ADD COLUMN IF NOT EXISTS fab_valor_pre_autorizacao NUMERIC(14,2) NOT NULL DEFAULT 40000 CHECK (fab_valor_pre_autorizacao > 0);
ALTER TABLE gar_configuracoes ADD COLUMN IF NOT EXISTS fab_dias_guarda_pecas     INTEGER       NOT NULL DEFAULT 120   CHECK (fab_dias_guarda_pecas > 0);
ALTER TABLE gar_garantias     ADD COLUMN IF NOT EXISTS checklist_shc JSONB;
NOTIFY pgrst, 'reload schema';
