-- ============================================================
-- Garantias DAF — Justificativa de atraso (aba Com Garantista), mesmo modelo da Auditoria de O.S. em Aberto:
-- Situação (lista cadastrada) + Descrição (o que está acontecendo e as providências) + Data de Previsão.
-- Cada justificativa é gravada (histórico); a tela mostra a última. Pedido de 17/12/2026.
--   gar_situacoes_atraso  lista de situações (engrenagem → Situações de Atraso)
--   gar_justificativas    justificativas por garantia; motivo = qual atraso a garantia tinha ao justificar
-- ============================================================

CREATE TABLE IF NOT EXISTS gar_situacoes_atraso (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome       text NOT NULL UNIQUE CHECK (length(trim(nome)) > 0),
  ativo      boolean NOT NULL DEFAULT true,
  ordem      int NOT NULL DEFAULT 0,
  criado_em  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS gar_justificativas (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  garantia_id    uuid NOT NULL REFERENCES gar_garantias(id) ON DELETE CASCADE,
  situacao_id    uuid REFERENCES gar_situacoes_atraso(id) ON DELETE SET NULL,
  situacao_nome  text NOT NULL,
  descricao      text NOT NULL CHECK (length(trim(descricao)) > 0),
  data_previsao  date NOT NULL,
  motivo         text,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  criado_por     text
);
CREATE INDEX IF NOT EXISTS gar_justificativas_garantia_idx ON gar_justificativas (garantia_id, criado_em DESC);

-- Mesma trava das demais tabelas gar_*: só quem tem menu de garantias
ALTER TABLE gar_situacoes_atraso ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "por_modulo" ON gar_situacoes_atraso;
CREATE POLICY "por_modulo" ON gar_situacoes_atraso FOR ALL TO authenticated
  USING ((SELECT sec_tem_menu_like(VARIADIC ARRAY['garantia'::text, 'bi/garantias'::text])))
  WITH CHECK ((SELECT sec_tem_menu_like(VARIADIC ARRAY['garantia'::text, 'bi/garantias'::text])));

ALTER TABLE gar_justificativas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "por_modulo" ON gar_justificativas;
CREATE POLICY "por_modulo" ON gar_justificativas FOR ALL TO authenticated
  USING ((SELECT sec_tem_menu_like(VARIADIC ARRAY['garantia'::text, 'bi/garantias'::text])))
  WITH CHECK ((SELECT sec_tem_menu_like(VARIADIC ARRAY['garantia'::text, 'bi/garantias'::text])));

-- Situações iniciais (editáveis na engrenagem)
INSERT INTO gar_situacoes_atraso (nome, ordem) VALUES
  ('Aguardando peças', 1),
  ('Aguardando retorno da DAF', 2),
  ('Aguardando documentação', 3),
  ('Em análise técnica', 4),
  ('Aguardando o cliente', 5),
  ('Outros', 99)
ON CONFLICT (nome) DO NOTHING;

NOTIFY pgrst, 'reload schema';
