-- Gestão › Orçamentos (01/12/2026).
-- Fonte: planilhas "Orçamentos - <Empresa>.xlsx" (aba Orçamento) da pasta
-- Banco de Dados - Contabilidade/2 - Orçamentos por Centro de Custo:
--   EMPRESAS | CONTA SUPERIOR | CONTA ANALITICA ("código - descrição") | CENTRO DE RESULTADO | VISUALIZAÇÃO | meses...
-- Cada linha do orçamento = empresa × conta × centro; já ligada ao Plano de Contas (conta_id, pelo código
-- dentro da empresa) e ao Centro de Resultado (PARA) (cr_visual_id, pelo nome). Valores por mês em tabela própria.
-- Substitui a ctb_orcamento antiga (vazia; a aba Orçamento da Estrutura Contábil foi retirada).

DROP VIEW IF EXISTS vw_ctb_orcamento;
DROP TABLE IF EXISTS ctb_orcamento;

CREATE TABLE IF NOT EXISTS ctb_orcamento_linhas (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id       uuid NOT NULL REFERENCES dim_empresas(id) ON DELETE CASCADE,
  conta_id         uuid REFERENCES ctb_plano_contas(id) ON DELETE SET NULL,
  conta_codigo     text NOT NULL,
  conta_descricao  text,
  cr_visual_id     uuid REFERENCES ctb_cr_visuais(id) ON DELETE SET NULL,
  centro_texto     text NOT NULL DEFAULT '',   -- como veio na planilha (vazio = sem centro, ex.: Ativo/Passivo)
  grupo_arquivo    text,                       -- CONTA SUPERIOR da planilha (ex.: "3 - RECEITA")
  visualizacao     text,
  arquivo          text,
  ordem            integer,
  criado_em        timestamptz NOT NULL DEFAULT now(),
  atualizado_em    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ctb_orcamento_linhas_chave UNIQUE (empresa_id, conta_codigo, centro_texto)
);
CREATE INDEX IF NOT EXISTS ctb_orcamento_linhas_conta_idx  ON ctb_orcamento_linhas (conta_id);
CREATE INDEX IF NOT EXISTS ctb_orcamento_linhas_visual_idx ON ctb_orcamento_linhas (cr_visual_id);

CREATE TABLE IF NOT EXISTS ctb_orcamento_valores (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  linha_id       uuid NOT NULL REFERENCES ctb_orcamento_linhas(id) ON DELETE CASCADE,
  competencia    date NOT NULL,                -- 1º dia do mês
  valor          numeric(16,2) NOT NULL,
  atualizado_por text,
  atualizado_em  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ctb_orcamento_valores_chave UNIQUE (linha_id, competencia)
);
CREATE INDEX IF NOT EXISTS ctb_orcamento_valores_comp_idx ON ctb_orcamento_valores (competencia);

ALTER TABLE ctb_orcamento_linhas  ENABLE ROW LEVEL SECURITY;
ALTER TABLE ctb_orcamento_valores ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS por_modulo ON ctb_orcamento_linhas;
DROP POLICY IF EXISTS por_modulo ON ctb_orcamento_valores;
CREATE POLICY por_modulo ON ctb_orcamento_linhas FOR ALL TO authenticated
  USING (public.sec_tem_menu_like('gestao/orcamentos', 'controladoria', 'integracoes/controladoria'))
  WITH CHECK (public.sec_tem_menu_like('gestao/orcamentos', 'controladoria', 'integracoes/controladoria'));
CREATE POLICY por_modulo ON ctb_orcamento_valores FOR ALL TO authenticated
  USING (public.sec_tem_menu_like('gestao/orcamentos', 'controladoria', 'integracoes/controladoria'))
  WITH CHECK (public.sec_tem_menu_like('gestao/orcamentos', 'controladoria', 'integracoes/controladoria'));

-- Power BI: uma linha por orçamento × mês, já com conta, Cód. Grupo DRE (herdado), centro e empresa.
CREATE VIEW vw_ctb_orcamento AS
SELECT
  v.id                AS orcamento_id,
  l.id                AS linha_id,
  v.competencia,
  extract(year  FROM v.competencia)::int AS ano,
  extract(month FROM v.competencia)::int AS mes,
  v.valor,
  e.id                AS empresa_id,
  e.codigo_empresa,
  e.sigla_empresa,
  COALESCE(e.empresa_fantasia, e.nome_empresa) AS empresa,
  l.conta_id,
  l.conta_codigo,
  COALESCE(pc.descricao, l.conta_descricao) AS conta_descricao,
  pc.tipo             AS conta_tipo,
  pc.demonstrativo,
  pc.codigo_grupo_dre,
  pc.linha_dre_efetiva AS linha_dre,
  l.cr_visual_id,
  cv.codigo           AS cr_visual_codigo,
  cv.descricao        AS cr_visual,
  l.centro_texto,
  l.grupo_arquivo,
  v.atualizado_por,
  v.atualizado_em
FROM ctb_orcamento_valores v
JOIN ctb_orcamento_linhas l ON l.id = v.linha_id
JOIN dim_empresas e        ON e.id = l.empresa_id
LEFT JOIN vw_ctb_plano_contas pc ON pc.conta_id = l.conta_id
LEFT JOIN ctb_cr_visuais cv      ON cv.id = l.cr_visual_id;
ALTER VIEW vw_ctb_orcamento SET (security_invoker = true);

NOTIFY pgrst, 'reload schema';
