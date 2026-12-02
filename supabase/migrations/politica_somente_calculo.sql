-- Política "Somente cálculo": calcula e salva nas telas de Comissões, mas não vai para o
-- Processamento de Comissões (nem como pendência) e não entra no TXT de pagamento.
ALTER TABLE fato_politica_comissao ADD COLUMN IF NOT EXISTS somente_calculo boolean NOT NULL DEFAULT false;

NOTIFY pgrst, 'reload schema';
