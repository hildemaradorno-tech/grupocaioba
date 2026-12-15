-- Controle de Armazenamento de Veículos Novos › alerta por e-mail (15/12/2026), no modelo do Controle de Frota.
-- O backend (services/armazenamentoAlertas.js) roda 1 vez por dia no horário configurado e avisa:
--   inspeção do cronograma na semana (marco 'semana') e atrasada (marco 'atrasada');
--   diesel / óleo do motor a 30 dias de completar 6 meses (marco '30') e vencido (marco 'vencido').
-- Configuração na engrenagem da tela (ação 'configurar' do menu armazenamento-veiculos).

CREATE TABLE IF NOT EXISTS arm_config (
  id                integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  email_ativo       boolean NOT NULL DEFAULT true,
  horario_envio     text NOT NULL DEFAULT '08:00',
  destinatarios_ids uuid[] NOT NULL DEFAULT '{}',
  ultima_exec       date
);
INSERT INTO arm_config (id) VALUES (1) ON CONFLICT DO NOTHING;

-- Cada aviso sai uma vez por veículo, item e destinatário.
-- item: 'insp:<semana>' | 'diesel:<data do último abastecimento>' | 'oleo:<data>' (abasteceu de novo = item novo). Só o backend usa.
CREATE TABLE IF NOT EXISTS arm_alertas_enviados (
  veiculo_id uuid NOT NULL REFERENCES arm_veiculos(id) ON DELETE CASCADE,
  item       text NOT NULL,
  marco      text NOT NULL CHECK (marco IN ('semana', 'atrasada', '30', 'vencido')),
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  enviado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (veiculo_id, item, marco, usuario_id)
);

ALTER TABLE arm_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE arm_alertas_enviados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON arm_config, arm_alertas_enviados FROM anon;
DROP POLICY IF EXISTS leitura ON arm_config;
DROP POLICY IF EXISTS editar ON arm_config;
CREATE POLICY leitura ON arm_config FOR SELECT TO authenticated USING ((SELECT sec_tem_menu('armazenamento-veiculos')));
CREATE POLICY editar  ON arm_config FOR UPDATE TO authenticated
  USING ((SELECT sec_tem_acao('armazenamento-veiculos', 'configurar'))) WITH CHECK ((SELECT sec_tem_acao('armazenamento-veiculos', 'configurar')));
GRANT SELECT, UPDATE ON arm_config TO authenticated;
-- arm_alertas_enviados: sem policy de propósito (só service_role)

NOTIFY pgrst, 'reload schema';
