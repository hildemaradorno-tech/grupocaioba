-- Controle de Frota › Seguros (15/12/2026): situação do pagamento — em andamento | quitado | cancelado.
-- Carga inicial conforme cada seguro está hoje: seguro cancelado = cancelado; QUITADO na observação, à vista (1 parcela)
-- ou parcelas mensais já vencidas (início + nº de parcelas meses <= hoje) = quitado; o resto = em andamento.
-- Rodar depois de frota_seguros.sql e frota_seguros_carga_planilha.sql.
ALTER TABLE frota_seguros ADD COLUMN IF NOT EXISTS pagamento_status text NOT NULL DEFAULT 'em_andamento'
  CHECK (pagamento_status IN ('em_andamento', 'quitado', 'cancelado'));
GRANT UPDATE (pagamento_status) ON frota_seguros TO authenticated;

UPDATE frota_seguros SET pagamento_status = CASE
  WHEN situacao = 'cancelado' THEN 'cancelado'
  WHEN observacao ILIKE '%QUITADO%' OR parcelas = 1 THEN 'quitado'
  WHEN parcelas IS NOT NULL AND (vigencia_inicio + make_interval(months => parcelas))::date <= (now() AT TIME ZONE 'America/Campo_Grande')::date THEN 'quitado'
  ELSE 'em_andamento' END;

-- a view usa s.*: recria para trazer a coluna nova (mesmas regras de frota_seguros.sql)
BEGIN;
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
COMMIT;

NOTIFY pgrst, 'reload schema';
