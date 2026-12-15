-- Controle de Frota › Seguros (15/12/2026): uma apólice por linha (veículo, segurado, seguradora, vigência,
-- nº de parcelas e forma de pagamento), como a planilha "SEGUROS ATIVOS GRUPO CAIOBA". Só veículos.
-- Apólice anexada sem conferência (anexou = está no sistema). Renovar = incluir a apólice nova; a anterior vira "Renovado".
-- Situação (vw_frota_seguros), a mesma para a tela e o e-mail:
--   cancelado | nao_renovado | renovado (há apólice mais nova do veículo) | vencido | a_vencer (até 30 dias) | vigente
CREATE TABLE IF NOT EXISTS frota_seguros (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veiculo_id      uuid NOT NULL REFERENCES frota_veiculos(id),
  segurado        text,                         -- empresa titular da apólice (nome e CNPJ), pode ser outra que a do veículo
  seguradora      text NOT NULL CHECK (btrim(seguradora) <> ''),
  numero_apolice  text,                         -- número que identifica o seguro na seguradora (sinistro, corretor)
  vigencia_inicio date NOT NULL,
  vigencia_fim    date NOT NULL,
  parcelas        integer CHECK (parcelas IS NULL OR parcelas BETWEEN 1 AND 24),
  forma_pagamento text CHECK (forma_pagamento IN ('boleto', 'debito', 'cartao', 'a_vista', 'pix')),
  situacao        text NOT NULL DEFAULT 'ativo' CHECK (situacao IN ('ativo', 'cancelado', 'nao_renovado')),
  situacao_data   date,                         -- data do cancelamento / da não renovação
  observacao      text,
  apolice_path    text,
  apolice_nome    text,
  apolice_tipo    text,
  apolice_em      timestamptz,
  apolice_por     text,
  criado_em       timestamptz NOT NULL DEFAULT now(),
  criado_por      text DEFAULT (auth.jwt() ->> 'email'),
  atualizado_em   timestamptz,
  atualizado_por  text,
  CONSTRAINT frota_seguros_vigencia CHECK (vigencia_fim > vigencia_inicio)
);
CREATE INDEX IF NOT EXISTS frota_seguros_veiculo ON frota_seguros (veiculo_id, vigencia_inicio DESC);

-- RLS: o seguro segue o veículo (que já filtra a empresa). Incluir/editar pela tela, com as ações;
-- excluir e a apólice só pelo backend.
ALTER TABLE frota_seguros ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON frota_seguros FROM anon;
GRANT SELECT, INSERT ON frota_seguros TO authenticated;
REVOKE UPDATE, DELETE ON frota_seguros FROM authenticated;
GRANT UPDATE (veiculo_id, segurado, seguradora, numero_apolice, vigencia_inicio, vigencia_fim, parcelas, forma_pagamento, situacao, situacao_data,
  observacao, atualizado_em, atualizado_por) ON frota_seguros TO authenticated;
DROP POLICY IF EXISTS leitura ON frota_seguros;
DROP POLICY IF EXISTS criar ON frota_seguros;
DROP POLICY IF EXISTS editar ON frota_seguros;
CREATE POLICY leitura ON frota_seguros FOR SELECT TO authenticated USING (veiculo_id IN (SELECT id FROM frota_veiculos));
CREATE POLICY criar ON frota_seguros FOR INSERT TO authenticated
  WITH CHECK ((SELECT sec_tem_acao('frota/seguros', 'criar')) AND veiculo_id IN (SELECT id FROM frota_veiculos) AND apolice_path IS NULL);
CREATE POLICY editar ON frota_seguros FOR UPDATE TO authenticated
  USING ((SELECT sec_tem_acao('frota/seguros', 'editar')) AND veiculo_id IN (SELECT id FROM frota_veiculos))
  WITH CHECK ((SELECT sec_tem_acao('frota/seguros', 'editar')) AND veiculo_id IN (SELECT id FROM frota_veiculos));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('frota-seguros', 'frota-seguros', false, 2097152, ARRAY['application/pdf', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO NOTHING;

DROP VIEW IF EXISTS vw_frota_seguros;
CREATE VIEW vw_frota_seguros WITH (security_invoker = true) AS
WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Campo_Grande')::date AS d)
SELECT s.*, v.placa, v.modelo, v.empresa_id, v.situacao AS veiculo_situacao,
       (s.vigencia_fim - h.d) AS dias,
       CASE WHEN s.situacao = 'cancelado' THEN 'cancelado'
            WHEN s.situacao = 'nao_renovado' THEN 'nao_renovado'
            WHEN EXISTS (SELECT 1 FROM frota_seguros n WHERE n.veiculo_id = s.veiculo_id AND n.id <> s.id
                         AND n.situacao = 'ativo' AND n.vigencia_inicio > s.vigencia_inicio) THEN 'renovado'
            WHEN s.vigencia_fim < h.d THEN 'vencido'
            WHEN s.vigencia_fim - h.d <= 30 THEN 'a_vencer'
            ELSE 'vigente' END AS status
FROM frota_seguros s
JOIN frota_veiculos v ON v.id = s.veiculo_id
CROSS JOIN hoje h;
REVOKE ALL ON vw_frota_seguros FROM anon;
GRANT SELECT ON vw_frota_seguros TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
