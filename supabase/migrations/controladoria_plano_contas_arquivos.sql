-- Plano de Contas › Atualizar do SharePoint: qual arquivo da pasta
-- "Banco de Dados - Contabilidade/1 - Plano de Contas" atende quais empresas.
-- Um arquivo pode servir várias empresas (ex.: o .txt das Motos serve Motos CG e Barretos;
-- CAIOBA TRUCKS_PlanoConta.xlsx serve todas as Trucks). Guarda também quando foi a última
-- atualização e a data do arquivo naquele momento — se o arquivo no SharePoint ficar mais novo,
-- a tela avisa que há atualização.
CREATE TABLE IF NOT EXISTS ctb_plano_contas_arquivos (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  arquivo                text NOT NULL,
  empresa_ids            uuid[] NOT NULL DEFAULT '{}',
  ultima_atualizacao     timestamptz,
  arquivo_modificado_em  timestamptz,
  atualizado_por         text,
  criado_em              timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ctb_plano_contas_arquivos_arquivo_key UNIQUE (arquivo)
);

ALTER TABLE ctb_plano_contas_arquivos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS por_modulo ON ctb_plano_contas_arquivos;
CREATE POLICY por_modulo ON ctb_plano_contas_arquivos FOR ALL TO authenticated
  USING (public.sec_tem_menu_like('controladoria', 'integracoes/controladoria'))
  WITH CHECK (public.sec_tem_menu_like('controladoria', 'integracoes/controladoria'));

-- Vínculos iniciais (editáveis na tela). Empresas achadas pelo CNPJ.
INSERT INTO ctb_plano_contas_arquivos (arquivo, empresa_ids)
SELECT v.arquivo, ARRAY(
  SELECT e.id FROM dim_empresas e
   WHERE regexp_replace(e.cnpj, '\D', '', 'g') = ANY (v.cnpjs)
   ORDER BY e.codigo_empresa)
FROM (VALUES
  ('CAIOBA TRUCKS_PlanoConta.xlsx', ARRAY['18482907000108','18482907000280','18482907000361','18482907000442']),
  ('CAIOBA MOTOS, TEMM, LOCAÇÕES, SERVIÇOS - planoconta2026.txt', ARRAY['70391016000239','05819402000136']),
  ('CAIOBA IMPLEMENTOS - planoconta2026.txt', ARRAY['21879693000104']),
  ('CAIOBA TRANSPORTES - planoconta2026.txt', ARRAY['21902876000101']),
  ('CAIOBA PARTICIPAÇÕES - planoconta2026.txt', ARRAY['17754097000120'])
) AS v(arquivo, cnpjs)
ON CONFLICT (arquivo) DO NOTHING;

NOTIFY pgrst, 'reload schema';
