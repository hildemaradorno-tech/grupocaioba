-- BI Agendamento de Serviços (Mesa de Agendamento) › aba Geração de Campanhas › botão Gerar campanhas.
-- Cada geração fica gravada aqui (além do Excel Geracao_Campanhas_Datas.xlsx gravado no SharePoint para o Robert).
-- Gravada pelo backend (service role) só depois que o arquivo foi gravado no SharePoint.
CREATE TABLE IF NOT EXISTS bi_agendamento_geracoes (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  data_campanha            date NOT NULL,           -- Data da campanha (Parâmetros)
  passagem_anterior_dias   int  NOT NULL,           -- Passagem anterior (dias)
  range_dias               int  NOT NULL,           -- Range (dias)
  data_inicial             date NOT NULL,           -- Condição MAIOR OU IGUAL A
  data_final               date NOT NULL,           -- Condição MENOR OU IGUAL A
  data_restricao           date NOT NULL,           -- Restrição MAIOR OU IGUAL A
  data_inicial_distribuicao date NOT NULL,
  intervalo_minutos        int  NOT NULL,
  agendador_usuario_id     uuid,                    -- usuário do sistema escolhido em Agendador
  agendador_funcionario    text NOT NULL,           -- nome do funcionário vinculado (o que vai no Excel)
  arquivo                  text NOT NULL,           -- caminho do Excel gravado no SharePoint
  gerado_em                timestamptz NOT NULL DEFAULT now(),
  gerado_por               text                     -- e-mail de quem clicou em Gerar campanhas
);
CREATE INDEX IF NOT EXISTS bi_agendamento_geracoes_gerado_em ON bi_agendamento_geracoes (gerado_em DESC);

ALTER TABLE bi_agendamento_geracoes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS sel_menu ON bi_agendamento_geracoes;
CREATE POLICY sel_menu ON bi_agendamento_geracoes FOR SELECT TO authenticated
  USING ((SELECT sec_tem_menu(VARIADIC ARRAY['bi/agendamento-servicos'])));
-- Sem policy de escrita: só o backend (service role) grava.

NOTIFY pgrst, 'reload schema';
