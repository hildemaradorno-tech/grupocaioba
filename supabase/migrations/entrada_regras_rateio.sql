-- Lançamento de Entrada de Documentos › regra por CNPJ com rateio entre centros de resultado (29/12/2026).
-- ent_regras está vazia nesta data: trocar a coluna centro_resultado (um só) por rateio não perde nada.

-- [{ "codigo": "88", "centro": "SOFTWARES", "percentual": 60 }, ...] — a soma é sempre 100 (conferida no backend)
ALTER TABLE ent_regras ADD COLUMN IF NOT EXISTS rateio jsonb NOT NULL DEFAULT '[]';
-- Preenchido = a regra ainda não vale: alguém precisa confirmar (o texto diz por quê)
ALTER TABLE ent_regras ADD COLUMN IF NOT EXISTS revisar text;
-- Em branco = completada por outra regra mais geral que também sirva; se nenhuma tiver, o documento fica em Divergência
ALTER TABLE ent_regras ALTER COLUMN natureza_operacao DROP NOT NULL;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'ent_regras' AND column_name = 'centro_resultado') THEN
    IF EXISTS (SELECT 1 FROM ent_regras) THEN RAISE EXCEPTION 'ent_regras não está vazia: leve centro_resultado para rateio antes de continuar'; END IF;
    ALTER TABLE ent_regras DROP COLUMN centro_resultado;
  END IF;
END $$;

-- Centros de resultado do MicroWork (aba "Centros de Resultado" da planilha), para escolher na regra.
-- Não confundir com ctb_centros_resultado, que guarda os centros da Controladoria (departamentos).
CREATE TABLE IF NOT EXISTS ent_centros (
  sistema text NOT NULL,
  nome    text NOT NULL,
  codigo  text,             -- vazio = a planilha não traz o código (fora do cadastro de despesas)
  PRIMARY KEY (sistema, nome)
);
ALTER TABLE ent_centros ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ent_centros FROM anon, authenticated;
GRANT ALL ON ent_centros TO service_role;

NOTIFY pgrst, 'reload schema';
