-- Controle de Processos › Controle de Frota (08/12/2026): cadastro de veículos, histórico de condutor e de KM e
-- licenciamento com alerta por final de placa. Loja/proprietário = dim_empresas, condutor = dim_funcionarios,
-- setor = dim_departamentos (nenhum cadastro duplicado).
-- Ver = menu "frota" + empresas liberadas no cadastro do usuário; gravar = ações do Grupo de Acessos (acoesMenu.js).

CREATE TABLE IF NOT EXISTS frota_veiculos (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  placa                   text NOT NULL UNIQUE CHECK (placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  modelo                  text NOT NULL,
  ano_fabricacao          integer,
  ano_modelo              integer,
  data_emplacamento       date,                 -- 1º emplacamento: no ano dele o licenciamento já está pago
  uf_placa                text NOT NULL DEFAULT 'MS',
  tipo                    text NOT NULL DEFAULT 'proprio' CHECK (tipo IN ('proprio', 'cedido')),
  situacao                text NOT NULL DEFAULT 'em_uso' CHECK (situacao IN ('em_uso', 'vendido', 'baixado')),
  empresa_id              uuid NOT NULL REFERENCES dim_empresas(id),   -- loja que usa (define quem vê)
  proprietario_empresa_id uuid REFERENCES dim_empresas(id),
  proprietario_nome       text,                 -- quando o proprietário não é empresa do grupo
  departamento_id         uuid REFERENCES dim_departamentos(id) ON DELETE SET NULL,
  rastreador              boolean,              -- null = não informado
  cobli_codigo            text,
  cobli_financeiro        text,
  truckpag_codigo         text,
  truckpag_custo          text,
  identificador           boolean,
  observacao              text,
  criado_em               timestamptz NOT NULL DEFAULT now(),
  criado_por              text DEFAULT (auth.jwt() ->> 'email'),
  atualizado_em           timestamptz NOT NULL DEFAULT now(),
  atualizado_por          text
);
CREATE INDEX IF NOT EXISTS frota_veiculos_empresa ON frota_veiculos (empresa_id);

CREATE TABLE IF NOT EXISTS frota_condutores (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veiculo_id       uuid NOT NULL REFERENCES frota_veiculos(id) ON DELETE CASCADE,
  funcionario_id   uuid REFERENCES dim_funcionarios(id) ON DELETE SET NULL,
  funcionario_nome text NOT NULL,               -- cópia do nome: o histórico fica mesmo se o cadastro sair
  data_inicio      date NOT NULL,
  data_fim         date,                        -- null = condutor atual
  observacao       text,
  criado_em        timestamptz NOT NULL DEFAULT now(),
  criado_por       text DEFAULT (auth.jwt() ->> 'email'),
  CHECK (data_fim IS NULL OR data_fim >= data_inicio)
);
CREATE INDEX IF NOT EXISTS frota_condutores_veiculo ON frota_condutores (veiculo_id, data_inicio DESC);
CREATE UNIQUE INDEX IF NOT EXISTS frota_condutores_um_atual ON frota_condutores (veiculo_id) WHERE data_fim IS NULL;

CREATE TABLE IF NOT EXISTS frota_km (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veiculo_id uuid NOT NULL REFERENCES frota_veiculos(id) ON DELETE CASCADE,
  data       date NOT NULL,
  km         integer NOT NULL CHECK (km >= 0),
  criado_em  timestamptz NOT NULL DEFAULT now(),
  criado_por text DEFAULT (auth.jwt() ->> 'email'),
  UNIQUE (veiculo_id, data)
);

CREATE TABLE IF NOT EXISTS frota_licenciamentos (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veiculo_id     uuid NOT NULL REFERENCES frota_veiculos(id) ON DELETE CASCADE,
  exercicio      integer NOT NULL CHECK (exercicio BETWEEN 2000 AND 2100),
  data_pagamento date NOT NULL,
  observacao     text,
  criado_em      timestamptz NOT NULL DEFAULT now(),
  criado_por     text DEFAULT (auth.jwt() ->> 'email'),
  UNIQUE (veiculo_id, exercicio)
);

-- Mês limite por final de placa. uf 'BR' = prazo máximo nacional; estado cadastrado vale no lugar dele.
CREATE TABLE IF NOT EXISTS frota_licenciamento_prazos (
  uf    text NOT NULL,
  final integer NOT NULL CHECK (final BETWEEN 0 AND 9),
  mes   integer NOT NULL CHECK (mes BETWEEN 1 AND 12),
  PRIMARY KEY (uf, final)
);
INSERT INTO frota_licenciamento_prazos (uf, final, mes) VALUES
  ('BR',1,9),('BR',2,9),('BR',3,10),('BR',4,10),('BR',5,10),('BR',6,11),('BR',7,11),('BR',8,11),('BR',9,12),('BR',0,12)
ON CONFLICT DO NOTHING;

-- Alerta por e-mail (linha única). Destinatários = usuários do portal.
CREATE TABLE IF NOT EXISTS frota_config (
  id                integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  exercicio_inicial integer NOT NULL DEFAULT 2026,   -- anos anteriores não são cobrados
  email_ativo       boolean NOT NULL DEFAULT true,
  horario_envio     text NOT NULL DEFAULT '08:00',
  destinatarios_ids uuid[] NOT NULL DEFAULT '{}',
  ultima_exec       date
);
INSERT INTO frota_config (id) VALUES (1) ON CONFLICT DO NOTHING;

-- Cada aviso (30 dias, 7 dias, vencido) sai uma vez por veículo, exercício e destinatário. Só o backend usa.
CREATE TABLE IF NOT EXISTS frota_alertas_enviados (
  veiculo_id uuid NOT NULL REFERENCES frota_veiculos(id) ON DELETE CASCADE,
  exercicio  integer NOT NULL,
  marco      text NOT NULL CHECK (marco IN ('30', '7', 'vencido')),
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  enviado_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (veiculo_id, exercicio, marco, usuario_id)
);

-- Situação do licenciamento: uma linha por veículo em uso e exercício. Fonte única da tela e do e-mail.
CREATE OR REPLACE VIEW vw_frota_licenciamento WITH (security_invoker = true) AS
WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Campo_Grande')::date AS d),
base AS (
  SELECT v.id AS veiculo_id, v.placa, v.modelo, v.empresa_id, v.uf_placa, ex.exercicio,
         (make_date(ex.exercicio, COALESCE(pu.mes, pb.mes), 1) + interval '1 month - 1 day')::date AS prazo,
         l.id AS licenciamento_id, l.data_pagamento, l.observacao,
         (COALESCE(v.ano_fabricacao, 0) >= ex.exercicio
          OR COALESCE(extract(year FROM v.data_emplacamento)::int, 0) >= ex.exercicio) AS isento,
         h.d AS hoje
  FROM frota_veiculos v
  CROSS JOIN hoje h
  CROSS JOIN frota_config c
  CROSS JOIN LATERAL generate_series(c.exercicio_inicial, extract(year FROM h.d)::int) AS ex(exercicio)
  LEFT JOIN frota_licenciamento_prazos pu ON pu.uf = v.uf_placa AND pu.final = right(v.placa, 1)::int
  LEFT JOIN frota_licenciamento_prazos pb ON pb.uf = 'BR' AND pb.final = right(v.placa, 1)::int
  LEFT JOIN frota_licenciamentos l ON l.veiculo_id = v.id AND l.exercicio = ex.exercicio
  WHERE v.situacao = 'em_uso'
)
SELECT veiculo_id, placa, modelo, empresa_id, uf_placa, exercicio, prazo, licenciamento_id, data_pagamento, observacao,
       (prazo - hoje) AS dias,
       CASE WHEN licenciamento_id IS NOT NULL THEN 'licenciado'
            WHEN isento THEN 'isento'
            WHEN prazo < hoje THEN 'vencido'
            WHEN prazo - hoje <= 30 THEN 'a_vencer'
            ELSE 'no_prazo' END AS status
FROM base;
REVOKE ALL ON vw_frota_licenciamento FROM anon;
GRANT SELECT ON vw_frota_licenciamento TO authenticated, service_role;

-- Troca de condutor numa operação só: encerra o atual e abre o novo. p_funcionario null = veículo devolvido.
CREATE OR REPLACE FUNCTION frota_trocar_condutor(p_veiculo uuid, p_funcionario uuid, p_data date, p_observacao text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE atual frota_condutores%ROWTYPE; nome text;
BEGIN
  IF NOT sec_tem_acao('frota/veiculos', 'trocar_condutor') THEN RAISE EXCEPTION 'Sem permissão para trocar o condutor.'; END IF;
  IF p_data IS NULL THEN RAISE EXCEPTION 'Informe a data da troca.'; END IF;
  IF p_data > (now() AT TIME ZONE 'America/Campo_Grande')::date THEN RAISE EXCEPTION 'A data da troca não pode ser futura.'; END IF;
  SELECT * INTO atual FROM frota_condutores WHERE veiculo_id = p_veiculo AND data_fim IS NULL FOR UPDATE;
  IF p_funcionario IS NULL AND atual.id IS NULL THEN RAISE EXCEPTION 'O veículo já está sem condutor.'; END IF;
  IF p_funcionario IS NOT NULL AND atual.funcionario_id = p_funcionario THEN RAISE EXCEPTION 'Este funcionário já é o condutor atual.'; END IF;
  IF EXISTS (SELECT 1 FROM frota_condutores WHERE veiculo_id = p_veiculo AND GREATEST(data_inicio, COALESCE(data_fim, data_inicio)) > p_data) THEN
    RAISE EXCEPTION 'A data da troca é anterior ao último registro do histórico.';
  END IF;
  IF atual.id IS NOT NULL THEN UPDATE frota_condutores SET data_fim = p_data WHERE id = atual.id; END IF;
  IF p_funcionario IS NOT NULL THEN
    SELECT nome_funcionario INTO nome FROM dim_funcionarios WHERE id = p_funcionario;
    IF nome IS NULL THEN RAISE EXCEPTION 'Funcionário não encontrado.'; END IF;
    INSERT INTO frota_condutores (veiculo_id, funcionario_id, funcionario_nome, data_inicio, observacao)
    VALUES (p_veiculo, p_funcionario, nome, p_data, NULLIF(trim(p_observacao), ''));
  END IF;
END $$;
REVOKE EXECUTE ON FUNCTION frota_trocar_condutor(uuid, uuid, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION frota_trocar_condutor(uuid, uuid, date, text) TO authenticated, service_role;

-- ---------- Segurança ----------
DO $$
DECLARE t text; r record;
BEGIN
  FOREACH t IN ARRAY ARRAY['frota_veiculos','frota_condutores','frota_km','frota_licenciamentos',
                           'frota_licenciamento_prazos','frota_config','frota_alertas_enviados'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, t);
    END LOOP;
  END LOOP;
END $$;

-- Veículos: escopo de empresa é RESTRICTIVE (vale junto com qualquer uma das permissões abaixo)
CREATE POLICY escopo_empresa ON frota_veiculos AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT sec_is_admin()) OR empresa_id IN (SELECT pe.empresa_id FROM permissoes_empresa_usuario pe WHERE pe.usuario_id = (SELECT sec_usuario_id())))
  WITH CHECK ((SELECT sec_is_admin()) OR empresa_id IN (SELECT pe.empresa_id FROM permissoes_empresa_usuario pe WHERE pe.usuario_id = (SELECT sec_usuario_id())));
CREATE POLICY leitura ON frota_veiculos FOR SELECT TO authenticated USING ((SELECT sec_tem_menu('frota')));
CREATE POLICY criar   ON frota_veiculos FOR INSERT TO authenticated WITH CHECK ((SELECT sec_tem_acao('frota/veiculos', 'criar')));
CREATE POLICY editar  ON frota_veiculos FOR UPDATE TO authenticated
  USING ((SELECT sec_tem_acao('frota/veiculos', 'editar'))) WITH CHECK ((SELECT sec_tem_acao('frota/veiculos', 'editar')));
CREATE POLICY excluir ON frota_veiculos FOR DELETE TO authenticated USING ((SELECT sec_tem_acao('frota/veiculos', 'excluir')));

-- Históricos: só dos veículos que o usuário enxerga (a subconsulta passa pelo RLS de frota_veiculos)
DO $$
DECLARE x text[];
BEGIN
  FOREACH x SLICE 1 IN ARRAY ARRAY[['frota_condutores','frota/veiculos','trocar_condutor'],
                                   ['frota_km','frota/km','lancar'],
                                   ['frota_licenciamentos','frota/licenciamento','licenciar']] LOOP
    EXECUTE format('CREATE POLICY leitura ON public.%I FOR SELECT TO authenticated USING (veiculo_id IN (SELECT id FROM frota_veiculos))', x[1]);
    EXECUTE format('CREATE POLICY escrita ON public.%I FOR ALL TO authenticated
      USING ((SELECT sec_tem_acao(%L, %L)) AND veiculo_id IN (SELECT id FROM frota_veiculos))
      WITH CHECK ((SELECT sec_tem_acao(%L, %L)) AND veiculo_id IN (SELECT id FROM frota_veiculos))', x[1], x[2], x[3], x[2], x[3]);
  END LOOP;
END $$;

CREATE POLICY leitura ON frota_licenciamento_prazos FOR SELECT TO authenticated USING ((SELECT sec_tem_menu('frota')));
CREATE POLICY escrita ON frota_licenciamento_prazos FOR ALL TO authenticated
  USING ((SELECT sec_tem_acao('frota', 'configurar'))) WITH CHECK ((SELECT sec_tem_acao('frota', 'configurar')));
CREATE POLICY leitura ON frota_config FOR SELECT TO authenticated USING ((SELECT sec_tem_menu('frota')));
CREATE POLICY editar  ON frota_config FOR UPDATE TO authenticated
  USING ((SELECT sec_tem_acao('frota', 'configurar'))) WITH CHECK ((SELECT sec_tem_acao('frota', 'configurar')));
-- frota_alertas_enviados: sem policy de propósito (só service_role)

NOTIFY pgrst, 'reload schema';
