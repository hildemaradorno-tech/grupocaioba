-- Controle de Frota › IPVA (10/12/2026). Mesma lógica do licenciamento:
--   * cada veículo em uso × exercício nasce com a COTA ÚNICA (sem desconto), na data de frota_ipva_prazos (estado/ano/final);
--   * "Parcelar / mudar prazo" troca a cota única por parcelas definidas pelo usuário (frota_ipva_parcelas);
--   * cada parcela (ou a cota única) recebe o próprio comprovante (PDF ou imagem) e a própria conferência,
--     feita por outra pessoa (administrador pode conferir o que ele mesmo anexou);
--   * isento: campo ipva_isento no veículo, ou idade acima de frota_ipva_estados.isencao_anos; "emplacado no ano" = paga na compra.
-- Só o backend (/api/frota/ipva) grava parcelas e comprovantes. Rodar depois de frota.sql e frota_crlv_conferencia_admin.sql.
-- Prazos 2026/2027 conferidos em 10/12/2026:
--   MS: sefaz.ms.gov.br/ipva (2027: cota única com desconto 28/12/2026, 1ª parcela/sem desconto 29/01/2027);
--       2026: 1ª parcela/sem desconto 30/01/2026 (legisweb.com.br/noticia/?id=32381). Data única para todos os finais.
--   SP (automóveis): fevereiro = cota única sem desconto por final (legisweb.com.br/noticia/?id=32551 e ?id=34778).
--   Caminhões de SP têm calendário próprio (abril) — não carregado.

ALTER TABLE frota_veiculos ADD COLUMN IF NOT EXISTS ipva_isento boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS frota_ipva_estados (
  uf text PRIMARY KEY CHECK (uf ~ '^[A-Z]{2}$' AND uf <> 'BR'),
  isencao_anos integer CHECK (isencao_anos IS NULL OR isencao_anos BETWEEN 1 AND 99) -- isento com MAIS de N anos de fabricação
);
INSERT INTO frota_ipva_estados (uf, isencao_anos) VALUES ('MS', 15), ('SP', 20) ON CONFLICT (uf) DO NOTHING;

CREATE TABLE IF NOT EXISTS frota_ipva_prazos (
  uf text NOT NULL CHECK (uf ~ '^[A-Z]{2}$' AND uf <> 'BR'),
  ano integer NOT NULL CHECK (ano BETWEEN 2000 AND 2100),
  final integer NOT NULL CHECK (final BETWEEN 0 AND 9),
  vencimento date NOT NULL, -- data completa: MS chega a vencer em dezembro do ano anterior
  PRIMARY KEY (uf, ano, final)
);
DELETE FROM frota_ipva_prazos WHERE uf IN ('MS', 'SP') AND ano IN (2026, 2027);
INSERT INTO frota_ipva_prazos (uf, ano, final, vencimento)
SELECT 'MS', 2026, f, date '2026-01-30' FROM generate_series(0, 9) f
UNION ALL SELECT 'MS', 2027, f, date '2027-01-29' FROM generate_series(0, 9) f
UNION ALL SELECT 'SP', 2026, f, make_date(2026, 2, d) FROM (VALUES (1,12),(2,13),(3,14),(4,15),(5,16),(6,19),(7,20),(8,21),(9,22),(0,23)) x(f, d)
UNION ALL SELECT 'SP', 2027, f, make_date(2027, 2, d) FROM (VALUES (1,11),(2,12),(3,13),(4,14),(5,15),(6,18),(7,19),(8,20),(9,21),(0,22)) x(f, d);

CREATE TABLE IF NOT EXISTS frota_ipva_parcelas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veiculo_id uuid NOT NULL REFERENCES frota_veiculos(id) ON DELETE RESTRICT,
  exercicio integer NOT NULL CHECK (exercicio BETWEEN 2000 AND 2100),
  vencimento date NOT NULL,
  valor numeric(12,2) CHECK (valor IS NULL OR valor >= 0),
  criado_por text,
  criado_em timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS frota_ipva_parcelas_veic ON frota_ipva_parcelas (veiculo_id, exercicio);

CREATE TABLE IF NOT EXISTS frota_ipva_comprovantes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veiculo_id uuid NOT NULL REFERENCES frota_veiculos(id) ON DELETE RESTRICT,
  exercicio integer NOT NULL CHECK (exercicio BETWEEN 2000 AND 2100),
  parcela_id uuid REFERENCES frota_ipva_parcelas(id) ON DELETE CASCADE, -- null = cota única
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
  CONSTRAINT frota_ipva_outra_pessoa CHECK (status <> 'aprovado' OR (conferido_por IS NOT NULL AND conferido_em IS NOT NULL
    AND (conferido_por_admin OR lower(conferido_por) <> lower(criado_por))))
);
-- um comprovante valendo por cota única / parcela
CREATE UNIQUE INDEX IF NOT EXISTS frota_ipva_comp_valendo ON frota_ipva_comprovantes
  (veiculo_id, exercicio, COALESCE(parcela_id, '00000000-0000-0000-0000-000000000000'::uuid)) WHERE status IN ('aguardando', 'aprovado');

-- alertas por e-mail: o mesmo registro do licenciamento, separado por item ('lic', 'ipva' = cota única, 'ipva:<parcela>')
ALTER TABLE frota_alertas_enviados ADD COLUMN IF NOT EXISTS item text NOT NULL DEFAULT 'lic';
ALTER TABLE frota_alertas_enviados DROP CONSTRAINT IF EXISTS frota_alertas_enviados_pkey;
ALTER TABLE frota_alertas_enviados ADD PRIMARY KEY (veiculo_id, exercicio, item, marco, usuario_id);

-- RLS: leitura segue o veículo (que já filtra empresa); escrita de parcela/comprovante só pelo backend
ALTER TABLE frota_ipva_estados ENABLE ROW LEVEL SECURITY;
ALTER TABLE frota_ipva_prazos ENABLE ROW LEVEL SECURITY;
ALTER TABLE frota_ipva_parcelas ENABLE ROW LEVEL SECURITY;
ALTER TABLE frota_ipva_comprovantes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON frota_ipva_estados, frota_ipva_prazos, frota_ipva_parcelas, frota_ipva_comprovantes FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON frota_ipva_estados, frota_ipva_prazos TO authenticated;
GRANT SELECT ON frota_ipva_parcelas, frota_ipva_comprovantes TO authenticated;
REVOKE INSERT, UPDATE, DELETE ON frota_ipva_parcelas, frota_ipva_comprovantes FROM authenticated;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['frota_ipva_estados', 'frota_ipva_prazos'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS leitura ON %I', t);
    EXECUTE format('DROP POLICY IF EXISTS escrita ON %I', t);
    EXECUTE format('CREATE POLICY leitura ON %I FOR SELECT TO authenticated USING ((SELECT sec_tem_menu(''frota'')))', t);
    EXECUTE format('CREATE POLICY escrita ON %I FOR ALL TO authenticated USING ((SELECT sec_tem_acao(''frota'', ''configurar''))) WITH CHECK ((SELECT sec_tem_acao(''frota'', ''configurar'')))', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['frota_ipva_parcelas', 'frota_ipva_comprovantes'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS leitura ON %I', t);
    EXECUTE format('CREATE POLICY leitura ON %I FOR SELECT TO authenticated USING (veiculo_id IN (SELECT id FROM frota_veiculos))', t);
  END LOOP;
END $$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('frota-ipva', 'frota-ipva', false, 5242880, ARRAY['application/pdf', 'image/jpeg', 'image/png'])
ON CONFLICT (id) DO NOTHING;

-- Uma linha por veículo em uso × exercício × (cota única ou parcela). Exercícios: do inicial até o ano atual,
-- e o próximo ano se o estado já tiver tabela dele (o IPVA vence no começo do ano, às vezes em dezembro).
DROP VIEW IF EXISTS vw_frota_ipva;
CREATE VIEW vw_frota_ipva WITH (security_invoker = true) AS
WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Campo_Grande')::date AS d),
ex AS (
  SELECT v.*, e.exercicio, h.d AS hoje
  FROM frota_veiculos v
  CROSS JOIN hoje h
  CROSS JOIN frota_config c
  CROSS JOIN LATERAL generate_series(c.exercicio_inicial, extract(year FROM h.d)::int + 1) AS e(exercicio)
  WHERE v.situacao = 'em_uso'
    AND (e.exercicio <= extract(year FROM h.d)::int
         OR EXISTS (SELECT 1 FROM frota_ipva_prazos p WHERE p.uf = v.uf_placa AND p.ano = e.exercicio))
),
base AS (
  SELECT ex.*,
         -- tabela do ano; sem ela, a do ano anterior mais recente, com a data levada para o ano do exercício
         (SELECT (pz.vencimento + make_interval(years => ex.exercicio - pz.ano))::date FROM frota_ipva_prazos pz
          WHERE pz.uf = ex.uf_placa AND pz.final = right(ex.placa, 1)::int AND pz.ano <= ex.exercicio
          ORDER BY pz.ano DESC LIMIT 1) AS cota_unica,
         CASE WHEN ex.ipva_isento THEN 'isento'
              WHEN es.isencao_anos IS NOT NULL AND ex.ano_fabricacao IS NOT NULL AND ex.exercicio - ex.ano_fabricacao > es.isencao_anos THEN 'isento'
              WHEN COALESCE(ex.ano_fabricacao, 0) >= ex.exercicio OR COALESCE(extract(year FROM ex.data_emplacamento)::int, 0) >= ex.exercicio THEN 'emplacado'
         END AS dispensa
  FROM ex LEFT JOIN frota_ipva_estados es ON es.uf = ex.uf_placa
),
itens AS (
  -- cota única quando não há parcelas (ou quando o veículo não paga no exercício)
  SELECT b.*, NULL::uuid AS parcela_id, 0 AS numero, 0 AS total_parcelas, b.cota_unica AS prazo, NULL::numeric AS valor
  FROM base b
  WHERE b.dispensa IS NOT NULL OR NOT EXISTS (SELECT 1 FROM frota_ipva_parcelas p WHERE p.veiculo_id = b.id AND p.exercicio = b.exercicio)
  UNION ALL
  SELECT b.*, p.id, (row_number() OVER (PARTITION BY p.veiculo_id, p.exercicio ORDER BY p.vencimento, p.criado_em, p.id))::int,
         (count(*) OVER (PARTITION BY p.veiculo_id, p.exercicio))::int, p.vencimento, p.valor
  FROM base b JOIN frota_ipva_parcelas p ON p.veiculo_id = b.id AND p.exercicio = b.exercicio
  WHERE b.dispensa IS NULL
)
SELECT i.id AS veiculo_id, i.placa, i.modelo, i.empresa_id, i.uf_placa, i.exercicio, i.parcela_id, i.numero, i.total_parcelas,
       i.prazo, i.cota_unica, i.valor, (i.prazo - i.hoje) AS dias,
       d.id AS comprovante_id, d.status AS comprovante_status, d.arquivo_tipo, d.criado_por AS anexado_por, d.criado_em AS anexado_em,
       d.conferido_por, d.conferido_em, d.motivo_recusa,
       CASE WHEN d.status = 'aprovado' THEN 'pago'
            WHEN i.dispensa IS NOT NULL THEN i.dispensa
            WHEN i.prazo IS NULL THEN 'sem_prazo'
            WHEN i.prazo < i.hoje THEN 'vencido'
            WHEN i.prazo - i.hoje <= 30 THEN 'a_vencer'
            ELSE 'no_prazo' END AS status
FROM itens i
LEFT JOIN LATERAL (
  SELECT * FROM frota_ipva_comprovantes c
  WHERE c.veiculo_id = i.id AND c.exercicio = i.exercicio AND c.parcela_id IS NOT DISTINCT FROM i.parcela_id AND c.status <> 'substituido'
  ORDER BY (c.status IN ('aprovado', 'aguardando')) DESC, c.criado_em DESC LIMIT 1
) d ON true;
REVOKE ALL ON vw_frota_ipva FROM anon;
GRANT SELECT ON vw_frota_ipva TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
