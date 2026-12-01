-- Data de envio de cada processo, informada em "Editar" no Contas a Receber HONDA
-- (Garantias, Revisões Gratuitas e Seguradoras).
ALTER TABLE honda_contas_receber_anotacoes
  ADD COLUMN IF NOT EXISTS data_envio date;
