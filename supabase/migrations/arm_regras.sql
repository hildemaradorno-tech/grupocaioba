-- Controle de Armazenamento de Veículos Novos › engrenagem "Regras do armazenamento" (15/12/2026).
-- Regras do BT-096-26 (semanas até o armazenamento, ações com nome e prazo, cronograma, meses do diesel/óleo e aviso)
-- passam a ser configuráveis. NULL = padrão do BT (src/pages/armazenamento/armazenamentoRegras.js e cópia no backend).
-- Leitura: quem tem o menu (política leitura já existente); gravação: ação 'configurar' (política editar já existente).
ALTER TABLE arm_config ADD COLUMN IF NOT EXISTS regras jsonb;
ALTER TABLE arm_config ADD COLUMN IF NOT EXISTS regras_em timestamptz;
ALTER TABLE arm_config ADD COLUMN IF NOT EXISTS regras_por text;

-- Ações agora são cadastradas na engrenagem: a inspeção aceita qualquer identificação de ação (não só as 4 do BT)
ALTER TABLE arm_inspecoes DROP CONSTRAINT IF EXISTS arm_inspecoes_tipo_check;
ALTER TABLE arm_inspecoes ADD CONSTRAINT arm_inspecoes_tipo_check CHECK (tipo ~ '^[a-z0-9_]{1,40}$');

NOTIFY pgrst, 'reload schema';
