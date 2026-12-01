-- Conferência de pagamentos retroativos (nov/2026)
-- Política: "Conferir pagamentos retroativos: N meses" — ao calcular o mês, relê os N meses
-- anteriores já PROCESSADOS e paga (ou desconta) a diferença entre o apurado hoje e o já pago.
ALTER TABLE fato_politica_comissao
  ADD COLUMN IF NOT EXISTS conferir_retroativos_meses integer NOT NULL DEFAULT 0;

-- Fonte: coluna que identifica cada linha (ex: LANCAMENTO do título) + colunas mostradas no
-- detalhe dos títulos. Sem coluna_identificador a conferência fica só pelo total.
ALTER TABLE dim_fontes_calculo
  ADD COLUMN IF NOT EXISTS coluna_identificador text,
  ADD COLUMN IF NOT EXISTS colunas_detalhe text;

UPDATE dim_fontes_calculo
   SET coluna_identificador = 'LANCAMENTO',
       colunas_detalhe = 'NUMERO,PARCELA,CLIENTE,DATA EMISSAO,DATA PAGAMENTO,TIPO TITULO,EMPRESA'
 WHERE codigo = 'PROCESSO_RECEBIDO' AND coluna_identificador IS NULL;

-- Garantistas (todas as políticas "Comissão s/Recebimento de Garantias", fonte Processo
-- Recebido): conferem os 3 meses anteriores.
UPDATE fato_politica_comissao
   SET conferir_retroativos_meses = 3
 WHERE fonte_calculo_id = (SELECT id FROM dim_fontes_calculo WHERE codigo = 'PROCESSO_RECEBIDO')
   AND conferir_retroativos_meses = 0;

NOTIFY pgrst, 'reload schema';
