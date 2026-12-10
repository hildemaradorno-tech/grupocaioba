-- Controle de Frota (10/12/2026): prazo de licenciamento por estado E por ano (engrenagem › Prazo de licenciamento).
-- Para cada veículo/exercício vale a tabela mais específica: ano do exercício (estado antes da nacional); sem tabela
-- desse ano, a do ano anterior mais recente (estado antes da nacional). Rodar depois de frota_crlv_conferencia_admin.sql.

ALTER TABLE frota_licenciamento_prazos ADD COLUMN IF NOT EXISTS ano integer;
UPDATE frota_licenciamento_prazos SET ano = 2026 WHERE ano IS NULL;
ALTER TABLE frota_licenciamento_prazos ALTER COLUMN ano SET NOT NULL;
ALTER TABLE frota_licenciamento_prazos DROP CONSTRAINT IF EXISTS frota_lic_prazos_ano;
ALTER TABLE frota_licenciamento_prazos ADD CONSTRAINT frota_lic_prazos_ano CHECK (ano BETWEEN 2000 AND 2100);
ALTER TABLE frota_licenciamento_prazos DROP CONSTRAINT IF EXISTS frota_licenciamento_prazos_pkey;
ALTER TABLE frota_licenciamento_prazos ADD PRIMARY KEY (uf, ano, final);

DROP VIEW IF EXISTS vw_frota_licenciamento;
CREATE VIEW vw_frota_licenciamento WITH (security_invoker = true) AS
WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Campo_Grande')::date AS d),
base AS (
  SELECT v.id AS veiculo_id, v.placa, v.modelo, v.empresa_id, v.uf_placa, ex.exercicio,
         (make_date(ex.exercicio, p.mes, 1) + interval '1 month - 1 day')::date AS prazo,
         p.uf AS prazo_uf, p.ano AS prazo_ano,
         d.id AS documento_id, d.status AS documento_status, d.leitura_ok, d.criado_por AS anexado_por, d.criado_em AS anexado_em,
         d.conferido_por, d.conferido_em, d.motivo_recusa,
         (COALESCE(v.ano_fabricacao, 0) >= ex.exercicio
          OR COALESCE(extract(year FROM v.data_emplacamento)::int, 0) >= ex.exercicio) AS isento,
         h.d AS hoje
  FROM frota_veiculos v
  CROSS JOIN hoje h
  CROSS JOIN frota_config c
  CROSS JOIN LATERAL generate_series(c.exercicio_inicial, extract(year FROM h.d)::int) AS ex(exercicio)
  LEFT JOIN LATERAL (
    SELECT pz.mes, pz.uf, pz.ano FROM frota_licenciamento_prazos pz
    WHERE pz.final = right(v.placa, 1)::int AND pz.uf IN (v.uf_placa, 'BR')
    ORDER BY (pz.ano <= ex.exercicio) DESC,                              -- tabela do ano ou de antes
             CASE WHEN pz.ano <= ex.exercicio THEN pz.ano END DESC NULLS LAST, -- a mais recente
             pz.ano,                                                     -- só anos futuros: a mais antiga
             (pz.uf = v.uf_placa) DESC                                   -- no mesmo ano, estado antes da nacional
    LIMIT 1
  ) p ON true
  LEFT JOIN LATERAL (
    SELECT * FROM frota_licenciamentos l
    WHERE l.veiculo_id = v.id AND l.exercicio = ex.exercicio AND l.status <> 'substituido'
    ORDER BY (l.status IN ('aprovado', 'aguardando')) DESC, l.criado_em DESC LIMIT 1
  ) d ON true
  WHERE v.situacao = 'em_uso'
)
SELECT veiculo_id, placa, modelo, empresa_id, uf_placa, exercicio, prazo, prazo_uf, prazo_ano, (prazo - hoje) AS dias,
       documento_id, documento_status, leitura_ok, anexado_por, anexado_em, conferido_por, conferido_em, motivo_recusa,
       CASE WHEN documento_status = 'aprovado' THEN 'licenciado'
            WHEN isento THEN 'isento'
            WHEN prazo IS NULL THEN 'no_prazo'
            WHEN prazo < hoje THEN 'vencido'
            WHEN prazo - hoje <= 30 THEN 'a_vencer'
            ELSE 'no_prazo' END AS status
FROM base;
REVOKE ALL ON vw_frota_licenciamento FROM anon;
GRANT SELECT ON vw_frota_licenciamento TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
