-- Gestão › DRE Gerencial (01/12/2026): realizado do Livro Razão.
-- Fonte (só leitura): SharePoint "Banco de Dados - Contabilidade/4 - DRE - Livro Razão/Livro Razão - Gerencial/<Empresa>/
-- MM.AAAA - razão EMPRESA.(xlsx Dealer.net | csv MicroWork)". O backend (/api/ctb-realizado) lê os arquivos novos ou
-- alterados e grava aqui o saldo SOMADO por empresa × mês × conta × centro (CR/C.Custo = Sigla/Fisco do Centro de
-- Resultado). Os lançamentos (histórico) não são gravados: o Detalhe da conta lê o arquivo na hora.
-- Só contas de resultado (grupos 3 em diante); Balanço (1 e 2) fica de fora, como no Power BI.
-- Saldo: Dealer.net = D → −Valor, C → +Valor; MicroWork = Crédito − Débito.

CREATE TABLE IF NOT EXISTS ctb_realizado_arquivos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  caminho        text NOT NULL,                 -- caminho no SharePoint (a partir de "Livro Razão - Gerencial")
  nome           text NOT NULL,
  empresa_id     uuid REFERENCES dim_empresas(id) ON DELETE CASCADE,
  competencia    date,                          -- 1º dia do mês do arquivo
  modificado_em  timestamptz,                   -- data do arquivo no SharePoint quando foi lido
  processado_em  timestamptz,
  lancamentos    integer,
  erro           text,
  CONSTRAINT ctb_realizado_arquivos_caminho_key UNIQUE (caminho)
);

CREATE TABLE IF NOT EXISTS ctb_realizado (
  id             bigserial PRIMARY KEY,
  arquivo_id     uuid NOT NULL REFERENCES ctb_realizado_arquivos(id) ON DELETE CASCADE,
  empresa_id     uuid NOT NULL REFERENCES dim_empresas(id) ON DELETE CASCADE,
  competencia    date NOT NULL,
  conta_codigo   text NOT NULL,                 -- como veio no Razão (Dealer.net só dígitos; MicroWork com pontos)
  conta_digitos  text NOT NULL,                 -- só dígitos: liga com o Plano de Contas da empresa
  centro_texto   text NOT NULL DEFAULT '',      -- CR / C.Custo do Razão (Sigla/Fisco); vazio = sem centro
  valor          numeric(16,2) NOT NULL,
  lancamentos    integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ctb_realizado_emp_comp_idx ON ctb_realizado (empresa_id, competencia);
CREATE INDEX IF NOT EXISTS ctb_realizado_arquivo_idx  ON ctb_realizado (arquivo_id);

ALTER TABLE ctb_realizado_arquivos ENABLE ROW LEVEL SECURITY;
ALTER TABLE ctb_realizado          ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS por_modulo ON ctb_realizado_arquivos;
DROP POLICY IF EXISTS por_modulo ON ctb_realizado;
CREATE POLICY por_modulo ON ctb_realizado_arquivos FOR ALL TO authenticated
  USING (public.sec_tem_menu_like('gestao/', 'controladoria', 'integracoes/controladoria'))
  WITH CHECK (public.sec_tem_menu_like('gestao/', 'controladoria', 'integracoes/controladoria'));
CREATE POLICY por_modulo ON ctb_realizado FOR ALL TO authenticated
  USING (public.sec_tem_menu_like('gestao/', 'controladoria', 'integracoes/controladoria'))
  WITH CHECK (public.sec_tem_menu_like('gestao/', 'controladoria', 'integracoes/controladoria'));

-- Orçamento: leitura por período (várias empresas / anos) para a DRE Gerencial.
DROP POLICY IF EXISTS por_modulo ON ctb_orcamento_linhas;
DROP POLICY IF EXISTS por_modulo ON ctb_orcamento_valores;
CREATE POLICY por_modulo ON ctb_orcamento_linhas FOR ALL TO authenticated
  USING (public.sec_tem_menu_like('gestao/', 'controladoria', 'integracoes/controladoria'))
  WITH CHECK (public.sec_tem_menu_like('gestao/orcamentos', 'controladoria', 'integracoes/controladoria'));
CREATE POLICY por_modulo ON ctb_orcamento_valores FOR ALL TO authenticated
  USING (public.sec_tem_menu_like('gestao/', 'controladoria', 'integracoes/controladoria'))
  WITH CHECK (public.sec_tem_menu_like('gestao/orcamentos', 'controladoria', 'integracoes/controladoria'));

-- Power BI / consultas: realizado já com conta do plano, Cód. Grupo DRE e Centro de Resultado (PARA).
CREATE OR REPLACE VIEW vw_ctb_realizado AS
SELECT
  r.id                AS realizado_id,
  r.competencia,
  extract(year  FROM r.competencia)::int AS ano,
  extract(month FROM r.competencia)::int AS mes,
  r.valor,
  r.lancamentos,
  e.id                AS empresa_id,
  e.codigo_empresa,
  e.sigla_empresa,
  COALESCE(e.empresa_fantasia, e.nome_empresa) AS empresa,
  pc.conta_id,
  r.conta_codigo,
  pc.descricao        AS conta_descricao,
  pc.codigo_grupo_dre,
  pc.linha_dre_efetiva AS linha_dre,
  r.centro_texto      AS centro_sigla,
  cv.id               AS cr_visual_id,
  cv.codigo           AS cr_visual_codigo,
  cv.descricao        AS cr_visual
FROM ctb_realizado r
JOIN dim_empresas e ON e.id = r.empresa_id
LEFT JOIN LATERAL (
  SELECT p.* FROM vw_ctb_plano_contas p
   WHERE p.empresa_id = r.empresa_id AND regexp_replace(p.codigo, '\D', '', 'g') = r.conta_digitos
   ORDER BY (p.tipo = 'ANALITICA') DESC LIMIT 1
) pc ON true
LEFT JOIN LATERAL (
  SELECT c.cr_visual_id FROM ctb_centros_resultado c
    JOIN ctb_centro_resultado_empresas ce ON ce.centro_resultado_id = c.id AND ce.empresa_id = r.empresa_id
   WHERE r.centro_texto <> '' AND c.sigla = r.centro_texto
   LIMIT 1
) cr ON true
LEFT JOIN ctb_cr_visuais cv ON cv.id = cr.cr_visual_id;
ALTER VIEW vw_ctb_realizado SET (security_invoker = true);

NOTIFY pgrst, 'reload schema';
