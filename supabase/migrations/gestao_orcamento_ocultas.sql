-- Orçamento (28/12/2026): excluir também as linhas "sem meta" (conta com real no ano anterior e sem valor no ano).
-- Essas linhas não têm valor gravado no ano — vêm do Razão do ano anterior. Excluir = marcar aqui para não aparecer
-- mais na aba Orçamento daquele ano. Se depois a conta receber meta (Incluir Conta), volta a aparecer normalmente.
-- centro_chave: id do Centro de Resultado da linha gravada sem meta; '' = linha sugerida pelo Razão (a conta inteira).
CREATE TABLE IF NOT EXISTS ctb_orcamento_ocultas (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id    uuid NOT NULL,
  conta_id      uuid NOT NULL,
  centro_chave  text NOT NULL DEFAULT '',
  ano           int  NOT NULL,
  excluido_por  text,
  excluido_em   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ctb_orcamento_ocultas_chave UNIQUE (empresa_id, conta_id, centro_chave, ano)
);

ALTER TABLE ctb_orcamento_ocultas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS por_modulo ON ctb_orcamento_ocultas;
CREATE POLICY por_modulo ON ctb_orcamento_ocultas FOR ALL TO authenticated
  USING ((SELECT public.sec_tem_menu_like('gestao/', 'controladoria', 'integracoes/controladoria')))
  WITH CHECK ((SELECT public.sec_tem_menu_like('gestao/orcamentos', 'controladoria', 'integracoes/controladoria')));

NOTIFY pgrst, 'reload schema';
