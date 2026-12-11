-- Garantias DAF — Na Oficina (Em Andamento): prazo para a O.S. ser encerrada no Dealer.net depois que o mecânico
-- encerrou o serviço (último Término do ROF036 — Cartão Tarefa). Circular 01 (09/12/2026).
-- Regra geral (gar_configuracoes, padrão 2 dias) + regra por mês (gar_regras_mes; NULL = geral), pelo mês em que o
-- mecânico encerrou. Engrenagem → Regras e Metas → Na Oficina.
ALTER TABLE gar_configuracoes ADD COLUMN IF NOT EXISTS dias_encerrar_mecanico INTEGER NOT NULL DEFAULT 2 CHECK (dias_encerrar_mecanico > 0);
ALTER TABLE gar_regras_mes    ADD COLUMN IF NOT EXISTS dias_encerrar_mecanico INTEGER CHECK (dias_encerrar_mecanico > 0);
NOTIFY pgrst, 'reload schema';
