-- Controle de Frota › Multas (10/12/2026): tabela de códigos de infração para preencher a multa só pelo código.
-- Fonte oficial: planilha "Tabela com código de infrações" (RENAINF) do Ministério dos Transportes, baixada pelo backend
-- todo mês (services/frotaInfracoes.js) e pela engrenagem › Atualizar códigos. A planilha não tem todos os códigos:
-- o que faltar o usuário cadastra na multa (origem 'manual'); a próxima carga oficial substitui se o código aparecer.
-- O valor não vem na planilha: a tela calcula pela gravidade × multiplicador (art. 258 do CTB).

CREATE TABLE IF NOT EXISTS frota_infracoes (
  codigo text NOT NULL CHECK (codigo ~ '^[0-9]{4}$'),           -- 4 dígitos com o verificador (ex.: 7463 = 746-3)
  desdobramento integer NOT NULL DEFAULT 0 CHECK (desdobramento BETWEEN 0 AND 9),
  descricao text NOT NULL,
  amparo_legal text,
  infrator text,
  gravidade text CHECK (gravidade IN ('leve', 'media', 'grave', 'gravissima')),
  pontos integer CHECK (pontos IS NULL OR pontos BETWEEN 0 AND 99),
  multiplicador numeric(6,2) NOT NULL DEFAULT 1 CHECK (multiplicador > 0),
  gravidade_texto text,                                          -- como veio na planilha (ex.: "7 - Gravíss 3X")
  orgao_competente text,
  origem text NOT NULL DEFAULT 'manual' CHECK (origem IN ('oficial', 'manual')),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_por text DEFAULT (auth.jwt() ->> 'email'),
  PRIMARY KEY (codigo, desdobramento)
);

ALTER TABLE frota_config ADD COLUMN IF NOT EXISTS infracoes_atualizadas_em timestamptz;
ALTER TABLE frota_config ADD COLUMN IF NOT EXISTS infracoes_qtd integer;
ALTER TABLE frota_config ADD COLUMN IF NOT EXISTS infracoes_erro text;

ALTER TABLE frota_infracoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON frota_infracoes FROM anon;
GRANT SELECT, INSERT, UPDATE ON frota_infracoes TO authenticated;
DROP POLICY IF EXISTS leitura ON frota_infracoes;
DROP POLICY IF EXISTS manual_criar ON frota_infracoes;
DROP POLICY IF EXISTS manual_editar ON frota_infracoes;
CREATE POLICY leitura ON frota_infracoes FOR SELECT TO authenticated USING ((SELECT sec_tem_menu('frota')));
-- pela tela só entra/muda código manual (quem cadastra ou edita multa); o oficial só o backend grava
CREATE POLICY manual_criar ON frota_infracoes FOR INSERT TO authenticated
  WITH CHECK (origem = 'manual' AND ((SELECT sec_tem_acao('frota/multas', 'criar')) OR (SELECT sec_tem_acao('frota/multas', 'editar'))));
CREATE POLICY manual_editar ON frota_infracoes FOR UPDATE TO authenticated
  USING (origem = 'manual' AND ((SELECT sec_tem_acao('frota/multas', 'criar')) OR (SELECT sec_tem_acao('frota/multas', 'editar'))))
  WITH CHECK (origem = 'manual');


NOTIFY pgrst, 'reload schema';
