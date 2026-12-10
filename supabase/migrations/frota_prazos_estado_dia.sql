-- Controle de Frota (10/12/2026): prazo só por estado (a tabela nacional saiu, a pedido do usuário) e com o dia
-- (o Detran-MS usa datas como 29/07 e 30/10; dia vazio = último dia do mês). Veículo cujo estado não tem tabela
-- fica "sem prazo cadastrado". Rodar depois de frota_prazos_por_ano.sql.
-- Calendários 2026 conferidos em 10/12/2026:
--   MS: detran.ms.gov.br/informativo/calendario-de-licenciamento (versão prorrogada, após a Portaria 209/2026)
--   SP (carros e motos): agenciasp.sp.gov.br, "calendário oficial do licenciamento de veículos 2026" (24/06/2026)

ALTER TABLE frota_licenciamento_prazos ADD COLUMN IF NOT EXISTS dia integer;
ALTER TABLE frota_licenciamento_prazos DROP CONSTRAINT IF EXISTS frota_lic_prazos_dia;
ALTER TABLE frota_licenciamento_prazos ADD CONSTRAINT frota_lic_prazos_dia CHECK (dia IS NULL OR dia BETWEEN 1 AND 31);
ALTER TABLE frota_licenciamento_prazos DROP CONSTRAINT IF EXISTS frota_lic_prazos_uf;
ALTER TABLE frota_licenciamento_prazos ADD CONSTRAINT frota_lic_prazos_uf CHECK (uf <> 'BR') NOT VALID;

DELETE FROM frota_licenciamento_prazos WHERE uf = 'BR' OR (uf IN ('MS', 'SP') AND ano = 2026);
ALTER TABLE frota_licenciamento_prazos VALIDATE CONSTRAINT frota_lic_prazos_uf;
INSERT INTO frota_licenciamento_prazos (uf, ano, final, mes, dia) VALUES
  ('MS', 2026, 1, 7, 29), ('MS', 2026, 2, 7, 29), ('MS', 2026, 3, 7, 29),
  ('MS', 2026, 4, 7, 31), ('MS', 2026, 5, 7, 31), ('MS', 2026, 6, 7, 31),
  ('MS', 2026, 7, 8, 31), ('MS', 2026, 8, 8, 31), ('MS', 2026, 9, 9, 30), ('MS', 2026, 0, 10, 30),
  ('SP', 2026, 1, 7, NULL), ('SP', 2026, 2, 7, NULL), ('SP', 2026, 3, 8, NULL), ('SP', 2026, 4, 8, NULL),
  ('SP', 2026, 5, 9, NULL), ('SP', 2026, 6, 9, NULL), ('SP', 2026, 7, 10, NULL), ('SP', 2026, 8, 10, NULL),
  ('SP', 2026, 9, 11, NULL), ('SP', 2026, 0, 12, NULL);

DROP VIEW IF EXISTS vw_frota_licenciamento;
CREATE VIEW vw_frota_licenciamento WITH (security_invoker = true) AS
WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Campo_Grande')::date AS d),
base AS (
  SELECT v.id AS veiculo_id, v.placa, v.modelo, v.empresa_id, v.uf_placa, ex.exercicio,
         -- dia vazio (ou maior que o mês) = último dia do mês
         CASE WHEN p.mes IS NOT NULL THEN LEAST(
           make_date(ex.exercicio, p.mes, 1) + (COALESCE(p.dia, 31) - 1),
           (make_date(ex.exercicio, p.mes, 1) + interval '1 month - 1 day')::date) END AS prazo,
         p.ano AS prazo_ano,
         d.id AS documento_id, d.status AS documento_status, d.leitura_ok, d.criado_por AS anexado_por, d.criado_em AS anexado_em,
         d.conferido_por, d.conferido_em, d.motivo_recusa,
         (COALESCE(v.ano_fabricacao, 0) >= ex.exercicio
          OR COALESCE(extract(year FROM v.data_emplacamento)::int, 0) >= ex.exercicio) AS isento,
         h.d AS hoje
  FROM frota_veiculos v
  CROSS JOIN hoje h
  CROSS JOIN frota_config c
  CROSS JOIN LATERAL generate_series(c.exercicio_inicial, extract(year FROM h.d)::int) AS ex(exercicio)
  -- tabela do estado da placa: a do ano do exercício; sem ela, a do ano anterior mais recente; só anos futuros, a mais antiga
  LEFT JOIN LATERAL (
    SELECT pz.mes, pz.dia, pz.ano FROM frota_licenciamento_prazos pz
    WHERE pz.final = right(v.placa, 1)::int AND pz.uf = v.uf_placa
    ORDER BY (pz.ano <= ex.exercicio) DESC, CASE WHEN pz.ano <= ex.exercicio THEN pz.ano END DESC NULLS LAST, pz.ano
    LIMIT 1
  ) p ON true
  LEFT JOIN LATERAL (
    SELECT * FROM frota_licenciamentos l
    WHERE l.veiculo_id = v.id AND l.exercicio = ex.exercicio AND l.status <> 'substituido'
    ORDER BY (l.status IN ('aprovado', 'aguardando')) DESC, l.criado_em DESC LIMIT 1
  ) d ON true
  WHERE v.situacao = 'em_uso'
)
SELECT veiculo_id, placa, modelo, empresa_id, uf_placa, exercicio, prazo, prazo_ano, (prazo - hoje) AS dias,
       documento_id, documento_status, leitura_ok, anexado_por, anexado_em, conferido_por, conferido_em, motivo_recusa,
       CASE WHEN documento_status = 'aprovado' THEN 'licenciado'
            WHEN isento THEN 'isento'
            WHEN prazo IS NULL THEN 'sem_prazo'
            WHEN prazo < hoje THEN 'vencido'
            WHEN prazo - hoje <= 30 THEN 'a_vencer'
            ELSE 'no_prazo' END AS status
FROM base;
REVOKE ALL ON vw_frota_licenciamento FROM anon;
GRANT SELECT ON vw_frota_licenciamento TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
