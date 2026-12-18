-- Custos de Projetos › Importar fatura / NF (18/12/2026).
-- O arquivo (PDF/XML) é lido no navegador e NÃO é guardado: aqui ficam só os dados do documento
-- (número, fornecedor, emissão, valor, forma de pagamento e parcelas) e o vínculo com os lançamentos.
CREATE TABLE IF NOT EXISTS proj_custos_documentos (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tipo             text NOT NULL,            -- fatura | nfse | nfe | invoice | boleto
  numero           text NOT NULL,
  fornecedor_nome  text,
  fornecedor_cnpj  text,                     -- só dígitos
  emissao          date,
  valor            numeric(14,2) NOT NULL DEFAULT 0,
  forma_pagamento  text,                     -- Boleto, Cartão de crédito, PIX...
  parcelas         jsonb NOT NULL DEFAULT '[]'::jsonb,  -- [{numero, vencimento, valor}]
  descricao        text,
  arquivos         text[],                   -- nomes dos arquivos lidos (só o nome, o arquivo não é salvo)
  criado_por       text,
  criado_em        timestamptz NOT NULL DEFAULT now(),
  atualizado_em    timestamptz NOT NULL DEFAULT now()
);
-- o mesmo documento importado de novo atualiza o registro (não duplica)
CREATE UNIQUE INDEX IF NOT EXISTS uq_proj_custos_doc ON proj_custos_documentos (coalesce(fornecedor_cnpj, ''), tipo, numero);

ALTER TABLE proj_custos_lancamentos ADD COLUMN IF NOT EXISTS documento_id uuid REFERENCES proj_custos_documentos(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_proj_custos_lanc_documento ON proj_custos_lancamentos(documento_id);

ALTER TABLE proj_custos_documentos ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS custos_docs_por_menu ON proj_custos_documentos;
CREATE POLICY custos_docs_por_menu ON proj_custos_documentos FOR ALL TO authenticated
  USING ((SELECT sec_tem_menu(VARIADIC ARRAY['projetos/custos'])))
  WITH CHECK ((SELECT sec_tem_menu(VARIADIC ARRAY['projetos/custos'])));

-- Grupo de Acessos: ação nova "Importar Faturas / Notas Fiscais"; quem já lança custos recebe a ação
INSERT INTO permissoes_grupo_acoes (grupo_id, menu_path, acao)
SELECT grupo_id, menu_path, 'importar_documento'
FROM permissoes_grupo_acoes
WHERE menu_path = 'projetos/custos' AND acao = 'editar'
ON CONFLICT (grupo_id, menu_path, acao) DO NOTHING;

NOTIFY pgrst, 'reload schema';
