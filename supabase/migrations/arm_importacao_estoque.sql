-- Controle de Armazenamento de Veículos Novos (15/12/2026): entrada automática pelo estoque do Dealer.net.
-- Arquivo: SharePoint /Banco de Dados - DAF - Veículos/Rel_MalaDireta Estoque de Veiculos.xls (estoque "CM - CAMINHÕES NOVOS").
-- Regra do usuário: a leitura SÓ ACRESCENTA veículos; nunca exclui nem encerra. Excluir/dar saída fica com o usuário.
-- Um chassi importado uma vez não volta (arm_import_chassis), mesmo que o usuário exclua o veículo do controle.
-- Lê 1 vez por dia (backend) e pelo botão "Atualizar do Dealer.net"; veículo incluído gera alerta (tela + e-mail).

ALTER TABLE arm_veiculos ADD COLUMN IF NOT EXISTS origem text NOT NULL DEFAULT 'manual';
ALTER TABLE arm_veiculos DROP CONSTRAINT IF EXISTS arm_veiculos_origem_check;
ALTER TABLE arm_veiculos ADD CONSTRAINT arm_veiculos_origem_check CHECK (origem IN ('manual', 'dealernet'));
ALTER TABLE arm_veiculos ADD COLUMN IF NOT EXISTS importado_em timestamptz;
ALTER TABLE arm_veiculos ADD COLUMN IF NOT EXISTS novo_conferido_em timestamptz;   -- null = veículo incluído pelo Dealer.net ainda não conferido
ALTER TABLE arm_veiculos ADD COLUMN IF NOT EXISTS novo_conferido_por text;

CREATE TABLE IF NOT EXISTS arm_import_chassis (
  chassi       text PRIMARY KEY,
  veiculo_id   uuid,             -- sem FK de propósito: continua aqui depois que o veículo é excluído
  importado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE arm_import_chassis ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON arm_import_chassis FROM anon;
-- sem policy: só o backend (service_role)

ALTER TABLE arm_config ADD COLUMN IF NOT EXISTS import_ultima_exec date;          -- dia da leitura automática
ALTER TABLE arm_config ADD COLUMN IF NOT EXISTS import_em timestamptz;            -- última leitura (automática ou manual)
ALTER TABLE arm_config ADD COLUMN IF NOT EXISTS import_resultado jsonb;           -- { incluidos, ja_existentes, sem_casa, arquivo_em, erro }

ALTER TABLE arm_alertas_enviados DROP CONSTRAINT IF EXISTS arm_alertas_enviados_marco_check;
ALTER TABLE arm_alertas_enviados ADD CONSTRAINT arm_alertas_enviados_marco_check CHECK (marco IN ('semana', 'atrasada', '30', 'vencido', 'novo'));

-- Veículos já cadastrados à mão contam como conhecidos (não são importados de novo)
INSERT INTO arm_import_chassis (chassi, veiculo_id) SELECT chassi, id FROM arm_veiculos ON CONFLICT DO NOTHING;

NOTIFY pgrst, 'reload schema';
