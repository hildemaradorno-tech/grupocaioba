-- Controle de Processos › Controle de Armazenamento de Veículos Novos (15/12/2026)
-- Regra: Boletim Técnico DAF BT-096-26 REV. 1 (veículo parado 8 semanas ou mais; cronograma de 3 semanas, 2 meses e 1 ano;
-- diesel e óleo do motor com 6 meses ou mais desde o último abastecimento = troca obrigatória).
-- Substitui a folha "Controle de Pátio.docx" no para-brisa. Casa = dim_empresas, responsável = dim_funcionarios.
-- Ver = menu "armazenamento-veiculos" + empresas liberadas no usuário; gravar = ações do Grupo de Acessos (acoesMenu.js).
-- O cronograma (semanas 1, 4, 7, 10 ... 52) é calculado na tela (armazenamentoService.js), não fica gravado.

CREATE TABLE IF NOT EXISTS arm_veiculos (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chassi                  text NOT NULL UNIQUE CHECK (chassi ~ '^[A-Z0-9]{17}$'),
  modelo                  text NOT NULL,
  ano_modelo              text,                           -- "2026/2027"
  empresa_id              uuid NOT NULL REFERENCES dim_empresas(id),   -- casa/unidade onde o veículo está
  responsavel_id          uuid REFERENCES dim_funcionarios(id) ON DELETE SET NULL,
  responsavel_nome        text,                           -- cópia do nome: fica mesmo se o cadastro sair
  nota_fiscal             text,
  data_entrada            date NOT NULL,                  -- entrada no pátio (NF)
  data_inicio_armazenagem date,                           -- null = entrada + 8 semanas
  etiqueta_diesel         date,                           -- etiqueta "DATA DE ABASTECIMENTO DE FLUÍDOS" da fábrica
  etiqueta_oleo           date,
  situacao                text NOT NULL DEFAULT 'no_patio' CHECK (situacao IN ('no_patio', 'transferido', 'vendido')),
  saida_data              date,
  saida_destino           text,                           -- transferência para fora do grupo (DAF, outros)
  cliente_nome            text,                           -- venda
  observacao              text,
  criado_em               timestamptz NOT NULL DEFAULT now(),
  criado_por              text DEFAULT (auth.jwt() ->> 'email'),
  atualizado_em           timestamptz NOT NULL DEFAULT now(),
  atualizado_por          text,
  CHECK (data_inicio_armazenagem IS NULL OR data_inicio_armazenagem >= data_entrada)
);
CREATE INDEX IF NOT EXISTS arm_veiculos_empresa ON arm_veiculos (empresa_id);

-- Inspeções/serviços de armazenagem: uma por semana do cronograma (linha da folha)
CREATE TABLE IF NOT EXISTS arm_inspecoes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veiculo_id       uuid NOT NULL REFERENCES arm_veiculos(id) ON DELETE CASCADE,
  semana           integer NOT NULL CHECK (semana >= 1),
  tipo             text NOT NULL CHECK (tipo IN ('entrada', '3_semanas', '2_meses', '1_ano')),
  data             date NOT NULL,
  ordem_servico    text NOT NULL,
  km               integer CHECK (km >= 0),
  checklist_rmi    boolean NOT NULL DEFAULT false,
  resultado        text CHECK (resultado IN ('ok', 'nao_ok', 'corrigido')),
  diesel_trocado   boolean NOT NULL DEFAULT false,
  diesel_litros    numeric(8,1) CHECK (diesel_litros > 0),
  actioil          boolean NOT NULL DEFAULT false,        -- 0,5% de Actioil A550 no diesel
  oleo_trocado     boolean NOT NULL DEFAULT false,
  oleo_litros      numeric(8,1) CHECK (oleo_litros > 0),
  responsavel_id   uuid REFERENCES dim_funcionarios(id) ON DELETE SET NULL,
  responsavel_nome text NOT NULL,
  observacao       text,
  criado_em        timestamptz NOT NULL DEFAULT now(),
  criado_por       text DEFAULT (auth.jwt() ->> 'email'),
  UNIQUE (veiculo_id, semana)
);

-- Saídas e transferências (histórico). Só a função arm_movimentar grava.
CREATE TABLE IF NOT EXISTS arm_movimentos (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veiculo_id      uuid NOT NULL REFERENCES arm_veiculos(id) ON DELETE CASCADE,
  tipo            text NOT NULL CHECK (tipo IN ('transferencia_grupo', 'transferencia_externa', 'venda', 'retorno')),
  data            date NOT NULL,
  de_empresa_id   uuid REFERENCES dim_empresas(id),
  para_empresa_id uuid REFERENCES dim_empresas(id),
  destino         text,
  cliente_nome    text,
  observacao      text,
  criado_em       timestamptz NOT NULL DEFAULT now(),
  criado_por      text DEFAULT (auth.jwt() ->> 'email')
);
CREATE INDEX IF NOT EXISTS arm_movimentos_veiculo ON arm_movimentos (veiculo_id, data DESC);

-- Transferência/venda/retorno numa operação só. SECURITY DEFINER porque a casa de destino pode não estar
-- liberada para quem transfere; por isso confere aqui a permissão e se o usuário enxerga a casa de origem.
CREATE OR REPLACE FUNCTION arm_movimentar(p_veiculo uuid, p_tipo text, p_data date, p_empresa_destino uuid DEFAULT NULL,
                                          p_destino text DEFAULT NULL, p_cliente text DEFAULT NULL, p_observacao text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v arm_veiculos%ROWTYPE;
BEGIN
  IF NOT sec_tem_acao('armazenamento-veiculos', 'movimentar') THEN RAISE EXCEPTION 'Sem permissão para dar saída ou transferir.'; END IF;
  SELECT * INTO v FROM arm_veiculos WHERE id = p_veiculo FOR UPDATE;
  IF v.id IS NULL THEN RAISE EXCEPTION 'Veículo não encontrado.'; END IF;
  IF NOT (sec_is_admin() OR v.empresa_id IN (SELECT pe.empresa_id FROM permissoes_empresa_usuario pe WHERE pe.usuario_id = sec_usuario_id())) THEN
    RAISE EXCEPTION 'Sem permissão para a casa deste veículo.';
  END IF;
  IF p_data IS NULL THEN RAISE EXCEPTION 'Informe a data.'; END IF;
  IF p_data > (now() AT TIME ZONE 'America/Campo_Grande')::date THEN RAISE EXCEPTION 'A data não pode ser futura.'; END IF;
  IF p_data < v.data_entrada THEN RAISE EXCEPTION 'A data é anterior à entrada no pátio.'; END IF;

  IF p_tipo = 'retorno' THEN
    IF v.situacao = 'no_patio' THEN RAISE EXCEPTION 'O veículo já está no pátio.'; END IF;
    UPDATE arm_veiculos SET situacao = 'no_patio', saida_data = NULL, saida_destino = NULL, cliente_nome = NULL,
      atualizado_em = now(), atualizado_por = auth.jwt() ->> 'email' WHERE id = p_veiculo;
  ELSE
    IF v.situacao <> 'no_patio' THEN RAISE EXCEPTION 'O veículo já saiu do pátio.'; END IF;
    IF p_tipo = 'transferencia_grupo' THEN
      IF p_empresa_destino IS NULL OR p_empresa_destino = v.empresa_id THEN RAISE EXCEPTION 'Escolha a casa de destino.'; END IF;
      UPDATE arm_veiculos SET empresa_id = p_empresa_destino, atualizado_em = now(), atualizado_por = auth.jwt() ->> 'email' WHERE id = p_veiculo;
    ELSIF p_tipo = 'transferencia_externa' THEN
      IF NULLIF(trim(p_destino), '') IS NULL THEN RAISE EXCEPTION 'Informe o destino.'; END IF;
      UPDATE arm_veiculos SET situacao = 'transferido', saida_data = p_data, saida_destino = trim(p_destino),
        atualizado_em = now(), atualizado_por = auth.jwt() ->> 'email' WHERE id = p_veiculo;
    ELSIF p_tipo = 'venda' THEN
      IF NULLIF(trim(p_cliente), '') IS NULL THEN RAISE EXCEPTION 'Informe o cliente.'; END IF;
      UPDATE arm_veiculos SET situacao = 'vendido', saida_data = p_data, cliente_nome = trim(p_cliente),
        atualizado_em = now(), atualizado_por = auth.jwt() ->> 'email' WHERE id = p_veiculo;
    ELSE
      RAISE EXCEPTION 'Tipo de movimento inválido.';
    END IF;
  END IF;

  INSERT INTO arm_movimentos (veiculo_id, tipo, data, de_empresa_id, para_empresa_id, destino, cliente_nome, observacao)
  VALUES (p_veiculo, p_tipo, p_data, v.empresa_id, CASE WHEN p_tipo = 'transferencia_grupo' THEN p_empresa_destino END,
          NULLIF(trim(p_destino), ''), NULLIF(trim(p_cliente), ''), NULLIF(trim(p_observacao), ''));
END $$;
REVOKE EXECUTE ON FUNCTION arm_movimentar(uuid, text, date, uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION arm_movimentar(uuid, text, date, uuid, text, text, text) TO authenticated, service_role;

-- ---------- Segurança ----------
DO $$
DECLARE t text; r record;
BEGIN
  FOREACH t IN ARRAY ARRAY['arm_veiculos','arm_inspecoes','arm_movimentos'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, t);
    END LOOP;
  END LOOP;
END $$;

-- Veículos: escopo de empresa é RESTRICTIVE (vale junto com qualquer uma das permissões abaixo)
CREATE POLICY escopo_empresa ON arm_veiculos AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT sec_is_admin()) OR empresa_id IN (SELECT pe.empresa_id FROM permissoes_empresa_usuario pe WHERE pe.usuario_id = (SELECT sec_usuario_id())))
  WITH CHECK ((SELECT sec_is_admin()) OR empresa_id IN (SELECT pe.empresa_id FROM permissoes_empresa_usuario pe WHERE pe.usuario_id = (SELECT sec_usuario_id())));
CREATE POLICY leitura ON arm_veiculos FOR SELECT TO authenticated USING ((SELECT sec_tem_menu('armazenamento-veiculos')));
CREATE POLICY criar   ON arm_veiculos FOR INSERT TO authenticated WITH CHECK ((SELECT sec_tem_acao('armazenamento-veiculos', 'criar')));
CREATE POLICY editar  ON arm_veiculos FOR UPDATE TO authenticated
  USING ((SELECT sec_tem_acao('armazenamento-veiculos', 'editar'))) WITH CHECK ((SELECT sec_tem_acao('armazenamento-veiculos', 'editar')));
CREATE POLICY excluir ON arm_veiculos FOR DELETE TO authenticated USING ((SELECT sec_tem_acao('armazenamento-veiculos', 'excluir')));

-- Inspeções: só dos veículos que o usuário enxerga (a subconsulta passa pelo RLS de arm_veiculos)
CREATE POLICY leitura ON arm_inspecoes FOR SELECT TO authenticated USING (veiculo_id IN (SELECT id FROM arm_veiculos));
CREATE POLICY escrita ON arm_inspecoes FOR ALL TO authenticated
  USING ((SELECT sec_tem_acao('armazenamento-veiculos', 'registrar_inspecao')) AND veiculo_id IN (SELECT id FROM arm_veiculos))
  WITH CHECK ((SELECT sec_tem_acao('armazenamento-veiculos', 'registrar_inspecao')) AND veiculo_id IN (SELECT id FROM arm_veiculos));
-- Movimentos: só leitura (grava pela função arm_movimentar)
CREATE POLICY leitura ON arm_movimentos FOR SELECT TO authenticated USING (veiculo_id IN (SELECT id FROM arm_veiculos));

GRANT SELECT, INSERT, UPDATE, DELETE ON arm_veiculos, arm_inspecoes TO authenticated;
GRANT SELECT ON arm_movimentos TO authenticated;

NOTIFY pgrst, 'reload schema';
