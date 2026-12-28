-- ============================================================
-- Campanhas de Pós-Vendas (28/12/2026): dois modelos de campanha.
--   peso      = o que já existe (indicadores com peso, regras por empresa e mês)
--   categoria = Bronze, Prata, Ouro e Diamante pela % da meta atingida em indicadores da Matriz de KPIs
-- campanha_pv_categoria_regras: uma linha por regra (cargos + empresas + indicador + % e R$ de cada categoria).
-- Só acrescenta; a campanha atual fica como 'peso'.
-- ============================================================
ALTER TABLE campanha_pv ADD COLUMN IF NOT EXISTS modelo text NOT NULL DEFAULT 'peso';
ALTER TABLE campanha_pv ADD COLUMN IF NOT EXISTS periodo_apuracao text; -- só no modelo categoria

ALTER TABLE campanha_pv DROP CONSTRAINT IF EXISTS campanha_pv_modelo_check;
ALTER TABLE campanha_pv ADD CONSTRAINT campanha_pv_modelo_check CHECK (
  (modelo = 'peso' AND periodo_apuracao IS NULL)
  OR (modelo = 'categoria' AND NOT principal AND periodo_apuracao IS NOT NULL
      AND periodo_apuracao IN ('mensal','bimestral','trimestral','vigencia')
      -- Vigência inteira: a Matriz de KPIs é por ano, então início e fim ficam no mesmo ano.
      AND (periodo_apuracao <> 'vigencia'
           OR (vigencia_fim IS NOT NULL AND extract(year FROM vigencia_fim) = extract(year FROM vigencia_inicio))))
);

CREATE TABLE IF NOT EXISTS campanha_pv_categoria_regras (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campanha_id    uuid NOT NULL REFERENCES campanha_pv(id) ON DELETE CASCADE,
  unidades       text[] NOT NULL CHECK (cardinality(unidades) > 0 AND unidades <@ ARRAY['TRUCKS','CG','DOU','TL','CS']),
  cargos         text[] NOT NULL CHECK (cardinality(cargos) > 0),
  quadro         text NOT NULL,   -- quadro da Matriz de KPIs ('GERENTE_DA_EMPRESA' = o gerente de cada loja)
  indicador      text NOT NULL,   -- nome do indicador nesse quadro
  categorias     jsonb NOT NULL,  -- { bronze: { min: 0.8, valor: 500 }, prata, ouro, diamante }; min vazio = não usada
  criado_em      timestamptz NOT NULL DEFAULT now(),
  criado_por     text,
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  atualizado_por text
);
CREATE INDEX IF NOT EXISTS idx_campanha_pv_categoria_regras ON campanha_pv_categoria_regras (campanha_id);

ALTER TABLE campanha_pv_categoria_regras ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON campanha_pv_categoria_regras FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON campanha_pv_categoria_regras TO authenticated;
DROP POLICY IF EXISTS ver ON campanha_pv_categoria_regras;
DROP POLICY IF EXISTS criar ON campanha_pv_categoria_regras;
DROP POLICY IF EXISTS editar ON campanha_pv_categoria_regras;
DROP POLICY IF EXISTS excluir ON campanha_pv_categoria_regras;
CREATE POLICY ver     ON campanha_pv_categoria_regras FOR SELECT TO authenticated USING ((SELECT sec_tem_menu_like('bi/campanha')));
CREATE POLICY criar   ON campanha_pv_categoria_regras FOR INSERT TO authenticated WITH CHECK ((SELECT sec_tem_acao('bi/campanha/regras','editar')));
CREATE POLICY editar  ON campanha_pv_categoria_regras FOR UPDATE TO authenticated USING ((SELECT sec_tem_acao('bi/campanha/regras','editar')))
  WITH CHECK ((SELECT sec_tem_acao('bi/campanha/regras','editar')));
CREATE POLICY excluir ON campanha_pv_categoria_regras FOR DELETE TO authenticated USING ((SELECT sec_tem_acao('bi/campanha/regras','excluir_regra')));
