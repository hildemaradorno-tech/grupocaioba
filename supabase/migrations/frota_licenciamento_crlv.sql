-- Controle de Frota › Licenciamento com comprovação (08/12/2026): veículo só fica "licenciado" com o CRLV-e anexado
-- e APROVADO por outra pessoa. Anexar, aprovar e recusar passam só pelo backend (/api/frota, service_role), que lê o PDF
-- e confere placa e exercício; o navegador não grava nesta tabela. Rodar depois de frota.sql.

DROP VIEW IF EXISTS vw_frota_licenciamento;

ALTER TABLE frota_licenciamentos
  DROP COLUMN IF EXISTS data_pagamento,
  ADD COLUMN IF NOT EXISTS status        text NOT NULL DEFAULT 'aguardando',
  ADD COLUMN IF NOT EXISTS arquivo_path  text NOT NULL,
  ADD COLUMN IF NOT EXISTS arquivo_nome  text NOT NULL,
  ADD COLUMN IF NOT EXISTS leitura_ok    boolean NOT NULL DEFAULT false,   -- true = placa e exercício conferidos no PDF
  ADD COLUMN IF NOT EXISTS conferido_por text,
  ADD COLUMN IF NOT EXISTS conferido_em  timestamptz,
  ADD COLUMN IF NOT EXISTS motivo_recusa text;
ALTER TABLE frota_licenciamentos ALTER COLUMN criado_por SET NOT NULL;      -- quem anexou

ALTER TABLE frota_licenciamentos DROP CONSTRAINT IF EXISTS frota_lic_status;
ALTER TABLE frota_licenciamentos ADD CONSTRAINT frota_lic_status CHECK (status IN ('aguardando', 'aprovado', 'recusado', 'substituido'));
-- Garantia no banco: aprovado exige conferente, e ele não pode ser quem anexou
ALTER TABLE frota_licenciamentos DROP CONSTRAINT IF EXISTS frota_lic_outra_pessoa;
ALTER TABLE frota_licenciamentos ADD CONSTRAINT frota_lic_outra_pessoa CHECK (
  status <> 'aprovado' OR (conferido_por IS NOT NULL AND conferido_em IS NOT NULL AND lower(conferido_por) <> lower(criado_por)));

-- Um documento valendo por exercício; recusados e substituídos ficam no histórico
ALTER TABLE frota_licenciamentos DROP CONSTRAINT IF EXISTS frota_licenciamentos_veiculo_id_exercicio_key;
CREATE UNIQUE INDEX IF NOT EXISTS frota_lic_um_valendo ON frota_licenciamentos (veiculo_id, exercicio) WHERE status IN ('aguardando', 'aprovado');
CREATE INDEX IF NOT EXISTS frota_lic_veiculo ON frota_licenciamentos (veiculo_id, exercicio, criado_em DESC);

-- Veículo com documento não pode ser excluído (perderia a comprovação): usar a situação Vendido / Fora da frota
ALTER TABLE frota_licenciamentos DROP CONSTRAINT IF EXISTS frota_licenciamentos_veiculo_id_fkey;
ALTER TABLE frota_licenciamentos ADD CONSTRAINT frota_licenciamentos_veiculo_id_fkey
  FOREIGN KEY (veiculo_id) REFERENCES frota_veiculos(id) ON DELETE RESTRICT;

DROP POLICY IF EXISTS escrita ON frota_licenciamentos;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON frota_licenciamentos FROM authenticated;

-- Bucket privado sem policy: só o backend lê e grava (a tela abre por link temporário)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('frota-crlv', 'frota-crlv', false, 5242880, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Documento aguardando conferência NÃO muda a situação: continua vencido/a vencer (e nos alertas) até ser aprovado.
CREATE VIEW vw_frota_licenciamento WITH (security_invoker = true) AS
WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Campo_Grande')::date AS d),
base AS (
  SELECT v.id AS veiculo_id, v.placa, v.modelo, v.empresa_id, v.uf_placa, ex.exercicio,
         (make_date(ex.exercicio, COALESCE(pu.mes, pb.mes), 1) + interval '1 month - 1 day')::date AS prazo,
         d.id AS documento_id, d.status AS documento_status, d.leitura_ok, d.criado_por AS anexado_por, d.criado_em AS anexado_em,
         d.conferido_por, d.conferido_em, d.motivo_recusa,
         (COALESCE(v.ano_fabricacao, 0) >= ex.exercicio
          OR COALESCE(extract(year FROM v.data_emplacamento)::int, 0) >= ex.exercicio) AS isento,
         h.d AS hoje
  FROM frota_veiculos v
  CROSS JOIN hoje h
  CROSS JOIN frota_config c
  CROSS JOIN LATERAL generate_series(c.exercicio_inicial, extract(year FROM h.d)::int) AS ex(exercicio)
  LEFT JOIN frota_licenciamento_prazos pu ON pu.uf = v.uf_placa AND pu.final = right(v.placa, 1)::int
  LEFT JOIN frota_licenciamento_prazos pb ON pb.uf = 'BR' AND pb.final = right(v.placa, 1)::int
  LEFT JOIN LATERAL (
    SELECT * FROM frota_licenciamentos l
    WHERE l.veiculo_id = v.id AND l.exercicio = ex.exercicio AND l.status <> 'substituido'
    ORDER BY (l.status IN ('aprovado', 'aguardando')) DESC, l.criado_em DESC LIMIT 1
  ) d ON true
  WHERE v.situacao = 'em_uso'
)
SELECT veiculo_id, placa, modelo, empresa_id, uf_placa, exercicio, prazo, (prazo - hoje) AS dias,
       documento_id, documento_status, leitura_ok, anexado_por, anexado_em, conferido_por, conferido_em, motivo_recusa,
       CASE WHEN documento_status = 'aprovado' THEN 'licenciado'
            WHEN isento THEN 'isento'
            WHEN prazo < hoje THEN 'vencido'
            WHEN prazo - hoje <= 30 THEN 'a_vencer'
            ELSE 'no_prazo' END AS status
FROM base;
REVOKE ALL ON vw_frota_licenciamento FROM anon;
GRANT SELECT ON vw_frota_licenciamento TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
