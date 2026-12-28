-- BI › Geral › Indicadores de RH (23/12/2026): Turnover.
-- Os funcionários vêm do relatório "Relacao de Empregados III.xls" (SharePoint, Banco de Dados - RH), lido na hora
-- pelo backend (/api/rh-indicadores) — nada do relatório é gravado. Departamento, Setor e Agrupamento de Cargos vêm
-- dos cadastros (dim_funcionarios / dim_cargos). O cargo Autônomo fica fora da base no código.
--   rh_turnover_metas: metas usadas no BI e nas Matrizes de KPIs (DAF = TRUCKS, Honda = MOTOS). mes = 0 vale
--     para o ano todo; mes 1..12 troca a meta só daquele mês. Valores em %.
-- Histórico: a tabela rh_cargo_agrupamento (antiga janela "Setor dos Cargos") foi criada e excluída em 23/12/2026;
-- no mesmo dia foram apagados do Supabase o cargo AUTONOMO (Caiobá Motos Barretos), seus 49 funcionários e vínculos.

DROP TABLE IF EXISTS rh_cargo_agrupamento;

CREATE TABLE IF NOT EXISTS rh_turnover_metas (
  ano             integer NOT NULL,
  mes             integer NOT NULL DEFAULT 0 CHECK (mes BETWEEN 0 AND 12),
  grupo           text NOT NULL CHECK (grupo IN ('TRUCKS', 'MOTOS')),
  indicador       text NOT NULL CHECK (indicador IN ('total', 'geral', 'tecnicos')),
  meta            numeric(6,2) NOT NULL CHECK (meta >= 0 AND meta <= 100),
  atualizado_em   timestamptz NOT NULL DEFAULT now(),
  atualizado_por  text,
  PRIMARY KEY (ano, mes, grupo, indicador)
);

-- Ler: quem tem a tela. Gravar: a ação da engrenagem (Grupo de Acessos).
ALTER TABLE rh_turnover_metas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sel_menu ON rh_turnover_metas;
DROP POLICY IF EXISTS ins_acao ON rh_turnover_metas;
DROP POLICY IF EXISTS upd_acao ON rh_turnover_metas;
DROP POLICY IF EXISTS del_acao ON rh_turnover_metas;
CREATE POLICY sel_menu ON rh_turnover_metas FOR SELECT TO authenticated
  USING ((SELECT sec_tem_menu(VARIADIC ARRAY['bi/indicadores-rh'])));
CREATE POLICY ins_acao ON rh_turnover_metas FOR INSERT TO authenticated
  WITH CHECK ((SELECT sec_tem_acao('bi/indicadores-rh', 'editar_metas')));
CREATE POLICY upd_acao ON rh_turnover_metas FOR UPDATE TO authenticated
  USING ((SELECT sec_tem_acao('bi/indicadores-rh', 'editar_metas')))
  WITH CHECK ((SELECT sec_tem_acao('bi/indicadores-rh', 'editar_metas')));
CREATE POLICY del_acao ON rh_turnover_metas FOR DELETE TO authenticated
  USING ((SELECT sec_tem_acao('bi/indicadores-rh', 'editar_metas')));

-- 23/12/2026: indicador 'total' = meta geral do Turnover no BI (qualquer filtro que não seja o de uma linha da Matriz).
ALTER TABLE rh_turnover_metas DROP CONSTRAINT IF EXISTS rh_turnover_metas_indicador_check;
ALTER TABLE rh_turnover_metas ADD CONSTRAINT rh_turnover_metas_indicador_check CHECK (indicador IN ('total', 'geral', 'tecnicos'));
