-- Controle de Frota › Multas (10/12/2026). Uma multa por auto de infração, com três controles:
--   * identificação do condutor: prazo do órgão; fica "identificada" com o formulário/comprovante de indicação conferido;
--   * pagamento do boleto: vencimento e comprovante conferido;
--   * vale (um por multa): gerado pelo portal no modelo da empresa, assinado pelo funcionário e anexado/conferido.
-- Responsável "empresa" = sem identificação e sem vale (ex.: condutor não é funcionário, empresa assume).
-- Todo anexo (notificação, identificação, pagamento, vale) passa por conferência de OUTRA pessoa (administrador pode o próprio).
-- Anexos, exclusão da multa e geração do vale só pelo backend (/api/frota/multas). Rodar depois de frota.sql.

CREATE TABLE IF NOT EXISTS frota_multas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veiculo_id uuid NOT NULL REFERENCES frota_veiculos(id) ON DELETE RESTRICT,
  auto_infracao text NOT NULL CHECK (btrim(auto_infracao) <> ''),
  orgao text,
  data_infracao date NOT NULL,
  hora_infracao time,
  local text,
  codigo_infracao text,
  descricao text,
  gravidade text CHECK (gravidade IN ('leve', 'media', 'grave', 'gravissima')),
  pontos integer CHECK (pontos IS NULL OR pontos BETWEEN 0 AND 99),
  valor numeric(12,2) CHECK (valor IS NULL OR valor >= 0),
  prazo_identificacao date,
  prazo_defesa date,
  responsavel text NOT NULL DEFAULT 'funcionario' CHECK (responsavel IN ('funcionario', 'empresa')),
  funcionario_id uuid REFERENCES dim_funcionarios(id) ON DELETE SET NULL,
  funcionario_nome text,
  vencimento_boleto date,
  valor_boleto numeric(12,2) CHECK (valor_boleto IS NULL OR valor_boleto >= 0),
  vale_valor numeric(12,2) CHECK (vale_valor IS NULL OR vale_valor >= 0),
  vale_periodo date CHECK (vale_periodo IS NULL OR extract(day FROM vale_periodo) = 1), -- mês do desconto (dia 1)
  vale_filial text,
  vale_gerado_em timestamptz,
  vale_gerado_por text,
  observacao text,
  criado_por text DEFAULT (auth.jwt() ->> 'email'),
  criado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_por text,
  atualizado_em timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS frota_multas_auto ON frota_multas (upper(btrim(auto_infracao)), upper(COALESCE(btrim(orgao), '')));
CREATE INDEX IF NOT EXISTS frota_multas_veiculo ON frota_multas (veiculo_id);

CREATE TABLE IF NOT EXISTS frota_multa_anexos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  multa_id uuid NOT NULL REFERENCES frota_multas(id) ON DELETE RESTRICT,
  tipo text NOT NULL CHECK (tipo IN ('notificacao', 'identificacao', 'pagamento', 'vale')),
  status text NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando', 'aprovado', 'recusado', 'substituido')),
  arquivo_path text NOT NULL,
  arquivo_nome text,
  arquivo_tipo text,
  observacao text,
  criado_por text NOT NULL,
  criado_em timestamptz NOT NULL DEFAULT now(),
  conferido_por text,
  conferido_em timestamptz,
  conferido_por_admin boolean NOT NULL DEFAULT false,
  motivo_recusa text,
  CONSTRAINT frota_multa_outra_pessoa CHECK (status <> 'aprovado' OR (conferido_por IS NOT NULL AND conferido_em IS NOT NULL
    AND (conferido_por_admin OR lower(conferido_por) <> lower(criado_por))))
);
CREATE UNIQUE INDEX IF NOT EXISTS frota_multa_anexo_valendo ON frota_multa_anexos (multa_id, tipo) WHERE status IN ('aguardando', 'aprovado');

-- RLS: a multa segue o veículo (que já filtra a empresa). Cadastro/edição direto pela tela, com as ações;
-- excluir, anexos e vale só pelo backend.
ALTER TABLE frota_multas ENABLE ROW LEVEL SECURITY;
ALTER TABLE frota_multa_anexos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON frota_multas, frota_multa_anexos FROM anon;
GRANT SELECT, INSERT, UPDATE ON frota_multas TO authenticated;
REVOKE DELETE ON frota_multas FROM authenticated;
GRANT SELECT ON frota_multa_anexos TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON frota_multa_anexos FROM authenticated;
-- colunas do vale só o backend grava
REVOKE UPDATE ON frota_multas FROM authenticated;
GRANT UPDATE (veiculo_id, auto_infracao, orgao, data_infracao, hora_infracao, local, codigo_infracao, descricao, gravidade, pontos, valor,
  prazo_identificacao, prazo_defesa, responsavel, funcionario_id, funcionario_nome, vencimento_boleto, valor_boleto, observacao,
  atualizado_por, atualizado_em) ON frota_multas TO authenticated;

DROP POLICY IF EXISTS leitura ON frota_multas;
DROP POLICY IF EXISTS criar ON frota_multas;
DROP POLICY IF EXISTS editar ON frota_multas;
CREATE POLICY leitura ON frota_multas FOR SELECT TO authenticated USING (veiculo_id IN (SELECT id FROM frota_veiculos));
CREATE POLICY criar ON frota_multas FOR INSERT TO authenticated
  WITH CHECK ((SELECT sec_tem_acao('frota/multas', 'criar')) AND veiculo_id IN (SELECT id FROM frota_veiculos));
CREATE POLICY editar ON frota_multas FOR UPDATE TO authenticated
  USING ((SELECT sec_tem_acao('frota/multas', 'editar')) AND veiculo_id IN (SELECT id FROM frota_veiculos))
  WITH CHECK ((SELECT sec_tem_acao('frota/multas', 'editar')) AND veiculo_id IN (SELECT id FROM frota_veiculos));
DROP POLICY IF EXISTS leitura ON frota_multa_anexos;
CREATE POLICY leitura ON frota_multa_anexos FOR SELECT TO authenticated USING (multa_id IN (SELECT id FROM frota_multas));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('frota-multas', 'frota-multas', false, 5242880, ARRAY['application/pdf', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO NOTHING;

-- Situação de cada controle, a mesma para a tela e o e-mail.
--   identificação: identificada | dispensada (empresa) | vencido | a_vencer (até 10 dias) | no_prazo | sem_prazo
--   pagamento:     pago | sem_boleto | vencido | a_vencer (até 10 dias) | no_prazo
--   vale:          assinado | aguardando_assinatura (gerado, sem vale assinado conferido) | pendente | dispensado
DROP VIEW IF EXISTS vw_frota_multas;
CREATE VIEW vw_frota_multas WITH (security_invoker = true) AS
WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Campo_Grande')::date AS d),
an AS (
  SELECT multa_id,
         max(status) FILTER (WHERE tipo = 'notificacao' AND status IN ('aguardando', 'aprovado')) AS st_notificacao,
         max(status) FILTER (WHERE tipo = 'identificacao' AND status IN ('aguardando', 'aprovado')) AS st_identificacao,
         max(status) FILTER (WHERE tipo = 'pagamento' AND status IN ('aguardando', 'aprovado')) AS st_pagamento,
         max(status) FILTER (WHERE tipo = 'vale' AND status IN ('aguardando', 'aprovado')) AS st_vale,
         bool_or(status = 'aguardando') AS tem_aguardando
  FROM frota_multa_anexos GROUP BY multa_id
)
SELECT m.*, v.placa, v.modelo, v.empresa_id,
       an.st_notificacao, an.st_identificacao, an.st_pagamento, an.st_vale, COALESCE(an.tem_aguardando, false) AS tem_aguardando,
       (m.prazo_identificacao - h.d) AS dias_identificacao,
       (m.vencimento_boleto - h.d) AS dias_pagamento,
       CASE WHEN an.st_identificacao = 'aprovado' THEN 'identificada'
            WHEN m.responsavel = 'empresa' THEN 'dispensada'
            WHEN m.prazo_identificacao IS NULL THEN 'sem_prazo'
            WHEN m.prazo_identificacao < h.d THEN 'vencido'
            WHEN m.prazo_identificacao - h.d <= 10 THEN 'a_vencer'
            ELSE 'no_prazo' END AS status_identificacao,
       CASE WHEN an.st_pagamento = 'aprovado' THEN 'pago'
            WHEN m.vencimento_boleto IS NULL THEN 'sem_boleto'
            WHEN m.vencimento_boleto < h.d THEN 'vencido'
            WHEN m.vencimento_boleto - h.d <= 10 THEN 'a_vencer'
            ELSE 'no_prazo' END AS status_pagamento,
       CASE WHEN m.responsavel = 'empresa' THEN 'dispensado'
            WHEN an.st_vale = 'aprovado' THEN 'assinado'
            WHEN m.vale_gerado_em IS NOT NULL THEN 'aguardando_assinatura'
            ELSE 'pendente' END AS status_vale
FROM frota_multas m
JOIN frota_veiculos v ON v.id = m.veiculo_id
CROSS JOIN hoje h
LEFT JOIN an ON an.multa_id = m.id;
REVOKE ALL ON vw_frota_multas FROM anon;
GRANT SELECT ON vw_frota_multas TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
