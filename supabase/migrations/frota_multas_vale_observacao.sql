-- Controle de Frota › Multas (11/12/2026): observação do vale, impressa na Referência do PDF. Como as outras colunas vale_*,
-- só o backend altera (sem GRANT UPDATE). Rodar depois de frota_multas_protocolo_recusa.sql.
ALTER TABLE frota_multas ADD COLUMN IF NOT EXISTS vale_observacao text;

-- a view usa m.*: recria para trazer a coluna nova (mesmas regras)
BEGIN;
DROP VIEW IF EXISTS vw_frota_multas;
CREATE VIEW vw_frota_multas WITH (security_invoker = true) AS
WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Campo_Grande')::date AS d),
an AS (
  SELECT multa_id,
         max(status) FILTER (WHERE tipo = 'notificacao' AND status IN ('aguardando', 'aprovado')) AS st_notificacao,
         max(status) FILTER (WHERE tipo = 'identificacao' AND status IN ('aguardando', 'aprovado')) AS st_identificacao,
         max(status) FILTER (WHERE tipo = 'pagamento' AND status IN ('aguardando', 'aprovado')) AS st_pagamento,
         max(status) FILTER (WHERE tipo = 'vale' AND status IN ('aguardando', 'aprovado')) AS st_vale,
         bool_or(status = 'aguardando' AND tipo NOT IN ('identificacao', 'vale', 'pagamento')) AS tem_aguardando
  FROM frota_multa_anexos GROUP BY multa_id
)
SELECT m.*, v.placa, v.modelo, v.empresa_id,
       an.st_notificacao, an.st_identificacao, an.st_pagamento, an.st_vale, COALESCE(an.tem_aguardando, false) AS tem_aguardando,
       (m.prazo_identificacao - h.d) AS dias_identificacao,
       (m.vencimento_boleto - h.d) AS dias_pagamento,
       CASE WHEN an.st_identificacao IN ('aguardando', 'aprovado') THEN 'identificada'
            WHEN m.responsavel = 'empresa' THEN 'dispensada'
            WHEN m.prazo_identificacao IS NULL THEN 'sem_prazo'
            WHEN m.prazo_identificacao < h.d THEN 'vencido'
            WHEN m.prazo_identificacao - h.d <= 10 THEN 'a_vencer'
            ELSE 'no_prazo' END AS status_identificacao,
       CASE WHEN an.st_pagamento IN ('aguardando', 'aprovado') THEN 'pago'
            WHEN m.vencimento_boleto IS NULL THEN 'sem_boleto'
            WHEN m.vencimento_boleto < h.d THEN 'vencido'
            WHEN m.vencimento_boleto - h.d <= 10 THEN 'a_vencer'
            ELSE 'no_prazo' END AS status_pagamento,
       CASE WHEN m.responsavel = 'empresa' THEN 'dispensado'
            WHEN an.st_vale IN ('aguardando', 'aprovado') THEN 'assinado'
            WHEN m.vale_gerado_em IS NOT NULL THEN 'aguardando_assinatura'
            ELSE 'pendente' END AS status_vale
FROM frota_multas m
JOIN frota_veiculos v ON v.id = m.veiculo_id
CROSS JOIN hoje h
LEFT JOIN an ON an.multa_id = m.id;
REVOKE ALL ON vw_frota_multas FROM anon;
GRANT SELECT ON vw_frota_multas TO authenticated, service_role;
COMMIT;

NOTIFY pgrst, 'reload schema';
