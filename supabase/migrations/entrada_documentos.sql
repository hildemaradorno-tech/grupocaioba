-- Controle de Processos › Lançamento de Entrada de Documentos (29/12/2026)
-- XMLs da Pégasus (SharePoint) → conferência com as regras → robô da Roberty lança no Dealer.net / MicroWork.
-- Todas as leituras e gravações passam pelo backend (/api/entrada-documentos), que confere menu, ação e empresa.
-- Por isso as tabelas ficam fechadas para o navegador: RLS ligado, sem policy, e sem GRANT para anon/authenticated.

CREATE TABLE IF NOT EXISTS ent_config (
  id               integer PRIMARY KEY CHECK (id = 1),
  data_inicio      date NOT NULL,                 -- documentos emitidos antes disso não entram no quadro
  conferencias     jsonb NOT NULL DEFAULT '{}',   -- { regra|fiscal|ja_lancada|pedido: { ativa, obrigatoria } }
  condicoes        jsonb NOT NULL DEFAULT '[]',   -- condições extras criadas na tela
  robos            jsonb NOT NULL DEFAULT '{}',   -- { "Dealer.net": { modo, robot_key, limite_min }, "MicroWork Cloud": {...} }
  robos_estado     jsonb NOT NULL DEFAULT '{}',   -- última falha de comunicação por sistema (gravado pelo backend)
  import_em        timestamptz,
  import_resultado jsonb,
  import_trava_em  timestamptz,                   -- só um backend importa por vez (localhost e Railway usam o mesmo banco)
  atualizado_em    timestamptz,
  atualizado_por   text
);
INSERT INTO ent_config (id, data_inicio, conferencias, robos) VALUES (1, (now() AT TIME ZONE 'America/Campo_Grande')::date,
  '{"regra":{"ativa":true,"obrigatoria":true},"fiscal":{"ativa":true,"obrigatoria":true},"ja_lancada":{"ativa":true,"obrigatoria":true},"pedido":{"ativa":true,"obrigatoria":false}}',
  '{"Dealer.net":{"modo":"desligado","robot_key":"","limite_min":30},"MicroWork Cloud":{"modo":"desligado","robot_key":"","limite_min":30}}')
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS ent_regras (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome              text NOT NULL,
  ativo             boolean NOT NULL DEFAULT true,
  -- condições: lista vazia / null = qualquer
  empresa_ids       uuid[] NOT NULL DEFAULT '{}',
  tipos             text[] NOT NULL DEFAULT '{}',   -- NFE, CTE, NFSE
  fornecedores      text[] NOT NULL DEFAULT '{}',   -- CNPJ/CPF completo ou raiz do CNPJ (8)
  cfops             text[] NOT NULL DEFAULT '{}',   -- CFOP que vem no XML (o de saída do fornecedor)
  ncms              text[] NOT NULL DEFAULT '{}',   -- NCM ou começo do NCM
  tem_chassi        boolean,
  cst_esperados     text[] NOT NULL DEFAULT '{}',   -- vazio = não confere
  -- resultado enviado ao robô
  natureza_operacao text NOT NULL,
  departamento      text,
  centro_resultado  text,
  conta             text,
  classificacao     text,
  observacao        text,
  criado_em         timestamptz NOT NULL DEFAULT now(),
  criado_por        text,
  atualizado_em     timestamptz,
  atualizado_por    text
);

CREATE TABLE IF NOT EXISTS ent_documentos (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chave             text NOT NULL UNIQUE,
  tipo              text NOT NULL CHECK (tipo IN ('NFE', 'CTE', 'NFSE', 'DESCONHECIDO')),
  numero            text,
  serie             text,
  emissao           date,
  emitente_cnpj     text,
  emitente_nome     text,
  destinatario_cnpj text,                          -- destinatário (NF-e), tomador (CT-e e NFS-e)
  empresa_id        uuid REFERENCES dim_empresas(id),
  sistema           text,                          -- cópia de dim_empresas.sistema_dms na última conferência
  valor_total       numeric(15,2),
  tem_chassi        boolean NOT NULL DEFAULT false,
  dados             jsonb NOT NULL DEFAULT '{}',   -- leitura completa do XML (itens, impostos, pedidos, autorização)
  status            text NOT NULL DEFAULT 'recebido'
                    CHECK (status IN ('recebido', 'divergencia', 'fila', 'lancando', 'lancado', 'erro', 'ignorado')),
  status_em         timestamptz NOT NULL DEFAULT now(),
  motivo            text,
  conferencias      jsonb NOT NULL DEFAULT '[]',
  conferido_em      timestamptz,
  regra_id          uuid REFERENCES ent_regras(id) ON DELETE SET NULL,
  destino           jsonb,                         -- natureza, departamento, centro, conta, classificação que vão ao robô
  liberado_por      text,                          -- liberado com divergência
  liberado_em       timestamptz,
  liberado_motivo   text,
  envio_solicitado  boolean NOT NULL DEFAULT false, -- modo Teste: só vai o que alguém mandou enviar
  lancamento_numero text,
  lancado_em        timestamptz,
  lancado_por       text,                          -- robô, sistema (já estava lançado) ou e-mail de quem marcou
  sp_item_id        text,
  sp_caminho        text,
  criado_em         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ent_documentos_status  ON ent_documentos (status, status_em DESC);
CREATE INDEX IF NOT EXISTS ent_documentos_empresa ON ent_documentos (empresa_id, status);

-- Chaves já lidas com emissão anterior à data inicial: não entram no quadro nem são baixadas de novo
CREATE TABLE IF NOT EXISTS ent_chaves_anteriores (
  chave   text PRIMARY KEY,
  emissao date
);

CREATE TABLE IF NOT EXISTS ent_envios (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  documento_id    uuid NOT NULL REFERENCES ent_documentos(id) ON DELETE CASCADE,
  sistema         text NOT NULL,
  args            jsonb,
  webhook_call_id text,
  situacao        text NOT NULL DEFAULT 'reservado',
  resposta        jsonb,
  iniciado_em     timestamptz NOT NULL DEFAULT now(),
  finalizado_em   timestamptz,
  por             text
);
CREATE INDEX IF NOT EXISTS ent_envios_documento ON ent_envios (documento_id, iniciado_em DESC);
-- Um lançamento por vez em cada sistema, mesmo com dois backends ligados
CREATE UNIQUE INDEX IF NOT EXISTS ent_envios_um_aberto ON ent_envios (sistema) WHERE finalizado_em IS NULL;

CREATE TABLE IF NOT EXISTS ent_historico (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  documento_id uuid NOT NULL REFERENCES ent_documentos(id) ON DELETE CASCADE,
  em           timestamptz NOT NULL DEFAULT now(),
  por          text,
  evento       text NOT NULL,
  detalhe      text
);
CREATE INDEX IF NOT EXISTS ent_historico_documento ON ent_historico (documento_id, id DESC);

-- Das chaves encontradas no SharePoint, quais ainda não foram lidas
CREATE OR REPLACE FUNCTION ent_chaves_novas(p_chaves text[]) RETURNS text[]
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT COALESCE(array_agg(c), '{}') FROM unnest(p_chaves) c
  WHERE NOT EXISTS (SELECT 1 FROM ent_documentos d WHERE d.chave = c)
    AND NOT EXISTS (SELECT 1 FROM ent_chaves_anteriores a WHERE a.chave = c)
$$;

-- Reserva o documento para envio: fila → lançando + envio aberto, tudo junto ou nada.
-- Devolve null se outro backend já pegou o documento ou se o sistema já tem um envio aberto.
CREATE OR REPLACE FUNCTION ent_reservar_envio(p_documento uuid, p_args jsonb, p_por text) RETURNS uuid
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_sistema text; v_id uuid;
BEGIN
  UPDATE ent_documentos SET status = 'lancando', status_em = now(), motivo = NULL, envio_solicitado = false
    WHERE id = p_documento AND status = 'fila' RETURNING sistema INTO v_sistema;
  IF v_sistema IS NULL THEN RETURN NULL; END IF;
  INSERT INTO ent_envios (documento_id, sistema, args, por) VALUES (p_documento, v_sistema, p_args, p_por) RETURNING id INTO v_id;
  INSERT INTO ent_historico (documento_id, por, evento, detalhe) VALUES (p_documento, p_por, 'Enviado ao robô', v_sistema);
  RETURN v_id;
EXCEPTION WHEN unique_violation THEN
  RETURN NULL;   -- desfaz também o UPDATE acima
END $$;

-- Fecha o envio e move o documento, uma vez só (o segundo backend não encontra o envio aberto e não faz nada)
CREATE OR REPLACE FUNCTION ent_finalizar_envio(p_envio uuid, p_situacao text, p_status text, p_motivo text,
                                               p_lancamento text, p_resposta jsonb) RETURNS boolean
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_doc uuid;
BEGIN
  UPDATE ent_envios SET finalizado_em = now(), situacao = p_situacao, resposta = p_resposta
    WHERE id = p_envio AND finalizado_em IS NULL RETURNING documento_id INTO v_doc;
  IF v_doc IS NULL THEN RETURN false; END IF;
  UPDATE ent_documentos SET status = p_status, status_em = now(), motivo = p_motivo,
      lancamento_numero = COALESCE(p_lancamento, lancamento_numero),
      lancado_em  = CASE WHEN p_status = 'lancado' THEN now() ELSE lancado_em END,
      lancado_por = CASE WHEN p_status = 'lancado' THEN 'Robô' ELSE lancado_por END
    WHERE id = v_doc AND status = 'lancando';
  INSERT INTO ent_historico (documento_id, por, evento, detalhe)
    VALUES (v_doc, 'Robô', CASE p_status WHEN 'lancado' THEN 'Lançado' WHEN 'fila' THEN 'Voltou para a fila' ELSE 'Erro no lançamento' END,
            concat_ws(' · ', p_motivo, p_lancamento));
  RETURN true;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ent_config','ent_regras','ent_documentos','ent_chaves_anteriores','ent_envios','ent_historico'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END $$;
REVOKE EXECUTE ON FUNCTION ent_chaves_novas(text[]), ent_reservar_envio(uuid, jsonb, text),
  ent_finalizar_envio(uuid, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ent_chaves_novas(text[]), ent_reservar_envio(uuid, jsonb, text),
  ent_finalizar_envio(uuid, text, text, text, text, jsonb) TO service_role;

NOTIFY pgrst, 'reload schema';
