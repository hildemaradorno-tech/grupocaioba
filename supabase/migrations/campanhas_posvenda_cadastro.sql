-- ============================================================
-- Campanhas de Pós-Vendas (28/12/2026): cadastro de várias campanhas em /bi/campanha.
--   campanha_pv             uma linha por campanha (tabela inicial da tela)
--   campanha_pv_regras      regras por campanha × empresa × mês (campanhas novas)
--   campanha_pv_fechamento  foto do mês fechado (campanhas novas)
-- A campanha original (principal = true) continua em fato_campanha_regras / fato_campanha_fechamento:
-- nada nessas tabelas muda, para a versão já publicada do portal seguir funcionando.
-- ============================================================
CREATE TABLE IF NOT EXISTS campanha_pv (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome            text NOT NULL CHECK (btrim(nome) <> ''),
  descricao       text,
  vigencia_inicio date NOT NULL,
  vigencia_fim    date,                       -- vazio = sem data para terminar
  unidades        text[] NOT NULL CHECK (cardinality(unidades) > 0 AND unidades <@ ARRAY['TRUCKS','CG','DOU','TL','CS']),
  principal       boolean NOT NULL DEFAULT false,
  criado_em       timestamptz NOT NULL DEFAULT now(),
  criado_por      text,
  atualizado_em   timestamptz NOT NULL DEFAULT now(),
  atualizado_por  text,
  CHECK (vigencia_fim IS NULL OR vigencia_fim >= vigencia_inicio)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_campanha_pv_principal ON campanha_pv (principal) WHERE principal;
CREATE UNIQUE INDEX IF NOT EXISTS uq_campanha_pv_nome ON campanha_pv (lower(btrim(nome)));

CREATE TABLE IF NOT EXISTS campanha_pv_regras (
  campanha_id    uuid     NOT NULL REFERENCES campanha_pv(id) ON DELETE CASCADE,
  ano            smallint NOT NULL,
  mes            smallint NOT NULL CHECK (mes BETWEEN 1 AND 12),
  unidade        text     NOT NULL,
  dados          jsonb    NOT NULL DEFAULT '{}'::jsonb,
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  atualizado_por text,
  PRIMARY KEY (campanha_id, ano, mes, unidade)
);

CREATE TABLE IF NOT EXISTS campanha_pv_fechamento (
  campanha_id  uuid     NOT NULL REFERENCES campanha_pv(id) ON DELETE CASCADE,
  ano          smallint NOT NULL,
  mes          smallint NOT NULL CHECK (mes BETWEEN 1 AND 12),
  unidade      text     NOT NULL,
  periodo      text     NOT NULL DEFAULT 'MES',
  status       text     NOT NULL DEFAULT 'fechado' CHECK (status IN ('fechado','reaberto')),
  dados        jsonb    NOT NULL,
  fechado_em   timestamptz NOT NULL DEFAULT now(),
  fechado_por  text,
  reaberto_em  timestamptz,
  reaberto_por text,
  PRIMARY KEY (campanha_id, ano, mes, unidade, periodo)
);

-- Regras de mês fechado não mudam (mesma trava da campanha principal).
CREATE OR REPLACE FUNCTION campanha_pv_bloqueia_regras_mes_fechado() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public' AS $$
DECLARE r record;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  IF EXISTS (SELECT 1 FROM campanha_pv_fechamento f
              WHERE f.campanha_id = r.campanha_id AND f.ano = r.ano AND f.mes = r.mes AND f.unidade = r.unidade
                AND f.periodo = 'MES' AND f.status = 'fechado') THEN
    RAISE EXCEPTION 'Mês fechado: as regras de %/% (%) não podem ser alteradas. Reabra o mês para editar.', r.mes, r.ano, r.unidade;
  END IF;
  RETURN r;
END $$;
DROP TRIGGER IF EXISTS trg_campanha_pv_regras_mes_fechado ON campanha_pv_regras;
CREATE TRIGGER trg_campanha_pv_regras_mes_fechado
  BEFORE INSERT OR UPDATE OR DELETE ON campanha_pv_regras
  FOR EACH ROW EXECUTE FUNCTION campanha_pv_bloqueia_regras_mes_fechado();

-- Excluir: nunca a principal nem campanha com mês fechado.
CREATE OR REPLACE FUNCTION campanha_pv_protege_exclusao() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF OLD.principal THEN
    RAISE EXCEPTION 'A campanha principal não pode ser excluída.';
  END IF;
  IF EXISTS (SELECT 1 FROM campanha_pv_fechamento f WHERE f.campanha_id = OLD.id AND f.status = 'fechado') THEN
    RAISE EXCEPTION 'Esta campanha tem mês fechado e não pode ser excluída. Reabra os meses antes.';
  END IF;
  RETURN OLD;
END $$;
DROP TRIGGER IF EXISTS trg_campanha_pv_protege_exclusao ON campanha_pv;
CREATE TRIGGER trg_campanha_pv_protege_exclusao BEFORE DELETE ON campanha_pv
  FOR EACH ROW EXECUTE FUNCTION campanha_pv_protege_exclusao();

-- Acesso: ver = quem tem alguma aba da Campanha; criar/editar/excluir = ações próprias.
ALTER TABLE campanha_pv            ENABLE ROW LEVEL SECURITY;
ALTER TABLE campanha_pv_regras     ENABLE ROW LEVEL SECURITY;
ALTER TABLE campanha_pv_fechamento ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON campanha_pv, campanha_pv_regras, campanha_pv_fechamento FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON campanha_pv, campanha_pv_regras, campanha_pv_fechamento TO authenticated;

DROP POLICY IF EXISTS ver ON campanha_pv;
DROP POLICY IF EXISTS criar ON campanha_pv;
DROP POLICY IF EXISTS editar ON campanha_pv;
DROP POLICY IF EXISTS excluir ON campanha_pv;
CREATE POLICY ver     ON campanha_pv FOR SELECT TO authenticated USING ((SELECT sec_tem_menu_like('bi/campanha')));
CREATE POLICY criar   ON campanha_pv FOR INSERT TO authenticated WITH CHECK ((SELECT sec_tem_acao('bi/campanha/regras','criar_campanha')) AND NOT principal);
CREATE POLICY editar  ON campanha_pv FOR UPDATE TO authenticated USING ((SELECT sec_tem_acao('bi/campanha/regras','editar_campanha')))
  WITH CHECK ((SELECT sec_tem_acao('bi/campanha/regras','editar_campanha')));
CREATE POLICY excluir ON campanha_pv FOR DELETE TO authenticated USING ((SELECT sec_tem_acao('bi/campanha/regras','excluir_campanha')));

DROP POLICY IF EXISTS por_modulo ON campanha_pv_regras;
DROP POLICY IF EXISTS por_modulo ON campanha_pv_fechamento;
CREATE POLICY por_modulo ON campanha_pv_regras FOR ALL TO authenticated
  USING ((SELECT sec_tem_menu_like('bi/campanha'))) WITH CHECK ((SELECT sec_tem_menu_like('bi/campanha')));
CREATE POLICY por_modulo ON campanha_pv_fechamento FOR ALL TO authenticated
  USING ((SELECT sec_tem_menu_like('bi/campanha'))) WITH CHECK ((SELECT sec_tem_menu_like('bi/campanha')));

-- A campanha que já existe vira a primeira linha da tabela.
INSERT INTO campanha_pv (nome, descricao, vigencia_inicio, unidades, principal)
SELECT 'Campanha Pós-Venda - DAF', 'Bônus do Pós-Venda pelos resultados da Matriz de KPIs - DAF', DATE '2026-10-01',
       ARRAY['TRUCKS','CG','DOU','TL','CS'], true
WHERE NOT EXISTS (SELECT 1 FROM campanha_pv WHERE principal);
