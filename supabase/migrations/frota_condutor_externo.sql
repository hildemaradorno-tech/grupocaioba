-- Controle de Frota (21/12/2026): condutor que não é funcionário (ex.: familiar de diretor, ex-funcionário que ainda usa o carro).
-- O nome é digitado; no veículo fica no histórico de condutores (externo = true) e na multa não tem vale de desconto.
-- Rodar depois de frota_multas_vale_observacao.sql (a view abaixo é a mesma de lá + a regra do condutor externo).
ALTER TABLE frota_condutores ADD COLUMN IF NOT EXISTS externo boolean NOT NULL DEFAULT false;
ALTER TABLE frota_multas ADD COLUMN IF NOT EXISTS condutor_externo boolean NOT NULL DEFAULT false;
GRANT INSERT (condutor_externo), UPDATE (condutor_externo) ON frota_multas TO authenticated;

-- troca de condutor: p_nome_externo preenchido (e p_funcionario nulo) = condutor que não é funcionário
DROP FUNCTION IF EXISTS frota_trocar_condutor(uuid, uuid, date, text);
CREATE OR REPLACE FUNCTION frota_trocar_condutor(p_veiculo uuid, p_funcionario uuid, p_data date, p_observacao text DEFAULT NULL, p_nome_externo text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE atual frota_condutores%ROWTYPE; nome text; ext text := NULLIF(upper(trim(p_nome_externo)), '');
BEGIN
  IF NOT sec_tem_acao('frota/veiculos', 'trocar_condutor') THEN RAISE EXCEPTION 'Sem permissão para trocar o condutor.'; END IF;
  IF p_data IS NULL THEN RAISE EXCEPTION 'Informe a data da troca.'; END IF;
  IF p_data > (now() AT TIME ZONE 'America/Campo_Grande')::date THEN RAISE EXCEPTION 'A data da troca não pode ser futura.'; END IF;
  IF p_funcionario IS NOT NULL THEN ext := NULL; END IF;
  SELECT * INTO atual FROM frota_condutores WHERE veiculo_id = p_veiculo AND data_fim IS NULL FOR UPDATE;
  IF p_funcionario IS NULL AND ext IS NULL AND atual.id IS NULL THEN RAISE EXCEPTION 'O veículo já está sem condutor.'; END IF;
  IF p_funcionario IS NOT NULL AND atual.funcionario_id = p_funcionario THEN RAISE EXCEPTION 'Este funcionário já é o condutor atual.'; END IF;
  IF ext IS NOT NULL AND atual.externo AND atual.funcionario_nome = ext THEN RAISE EXCEPTION 'Esta pessoa já é o condutor atual.'; END IF;
  IF EXISTS (SELECT 1 FROM frota_condutores WHERE veiculo_id = p_veiculo AND GREATEST(data_inicio, COALESCE(data_fim, data_inicio)) > p_data) THEN
    RAISE EXCEPTION 'A data da troca é anterior ao último registro do histórico.';
  END IF;
  IF atual.id IS NOT NULL THEN UPDATE frota_condutores SET data_fim = p_data WHERE id = atual.id; END IF;
  IF p_funcionario IS NOT NULL THEN
    SELECT nome_funcionario INTO nome FROM dim_funcionarios WHERE id = p_funcionario;
    IF nome IS NULL THEN RAISE EXCEPTION 'Funcionário não encontrado.'; END IF;
    INSERT INTO frota_condutores (veiculo_id, funcionario_id, funcionario_nome, data_inicio, observacao)
    VALUES (p_veiculo, p_funcionario, nome, p_data, NULLIF(trim(p_observacao), ''));
  ELSIF ext IS NOT NULL THEN
    INSERT INTO frota_condutores (veiculo_id, funcionario_id, funcionario_nome, externo, data_inicio, observacao)
    VALUES (p_veiculo, NULL, ext, true, p_data, NULLIF(trim(p_observacao), ''));
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION frota_trocar_condutor(uuid, uuid, date, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION frota_trocar_condutor(uuid, uuid, date, text, text) TO authenticated, service_role;

-- a view usa m.*: recria para trazer a coluna nova; vale dispensado também para condutor que não é funcionário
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
       CASE WHEN m.responsavel = 'empresa' OR (m.responsavel = 'funcionario' AND m.condutor_externo) THEN 'dispensado'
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
