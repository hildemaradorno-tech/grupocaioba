-- Geração de Campanhas: hora da distribuição (campo Hora antes do Intervalo). No Excel vai junto com a
-- Data Inicial Distribuição na mesma célula (dd/mm/aaaa hh:mm). Registros antigos ficam com 08:00.
ALTER TABLE bi_agendamento_geracoes ADD COLUMN IF NOT EXISTS hora_distribuicao time NOT NULL DEFAULT '08:00';

NOTIFY pgrst, 'reload schema';
