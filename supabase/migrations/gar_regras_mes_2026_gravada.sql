-- Garantias DAF — prazos passam a ficar gravados mês a mês (11/12/2026): copia os valores que já valiam
-- (gar_configuracoes) para todos os meses de 2026. Não muda nenhum prazo em vigor. Mês que já tivesse valor próprio
-- fica como está. gar_configuracoes continua valendo só para datas anteriores ao primeiro mês gravado.
INSERT INTO gar_regras_mes AS r (ano, mes, dias_oficina, dias_encerrar_mecanico, dias_digitacao, dias_solucao, dias_solucao_por_tipo,
                                 dias_recusa, dias_nf_envio, atualizado_em, atualizado_por)
SELECT 2026, m, c.dias_oficina, c.dias_encerrar_mecanico, c.dias_digitacao, c.dias_solucao, c.dias_solucao_por_tipo,
       c.dias_recusa, c.dias_nf_envio, now(), 'migration gar_regras_mes_2026_gravada'
FROM gar_configuracoes c, generate_series(1, 12) m
WHERE c.id = 1
ON CONFLICT (ano, mes) DO UPDATE SET
  dias_oficina           = COALESCE(r.dias_oficina, EXCLUDED.dias_oficina),
  dias_encerrar_mecanico = COALESCE(r.dias_encerrar_mecanico, EXCLUDED.dias_encerrar_mecanico),
  dias_digitacao         = COALESCE(r.dias_digitacao, EXCLUDED.dias_digitacao),
  -- Solução do mês sem os tipos valia para todos os tipos: só traz os tipos quando o mês não tinha Solução própria
  dias_solucao_por_tipo  = CASE WHEN r.dias_solucao IS NULL THEN EXCLUDED.dias_solucao_por_tipo || COALESCE(r.dias_solucao_por_tipo, '{}'::jsonb) ELSE r.dias_solucao_por_tipo END,
  dias_solucao           = COALESCE(r.dias_solucao, EXCLUDED.dias_solucao),
  dias_recusa            = COALESCE(r.dias_recusa, EXCLUDED.dias_recusa),
  dias_nf_envio          = COALESCE(r.dias_nf_envio, EXCLUDED.dias_nf_envio),
  atualizado_em = now();
