-- Controle de Armazenamento de Veículos Novos (15/12/2026), pedido do usuário da área:
--  - partida semanal: ligar o veículo uma vez por semana (segunda a domingo), fora do cronograma do BT;
--  - observações / ocorrências: registro livre na ficha, a qualquer momento (além da observação de cada inspeção).
-- Gravar = ação 'registrar_inspecao' (mesma pessoa que faz as verificações no pátio).

CREATE TABLE IF NOT EXISTS arm_partidas (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veiculo_id       uuid NOT NULL REFERENCES arm_veiculos(id) ON DELETE CASCADE,
  data             date NOT NULL,
  funcionou        boolean NOT NULL DEFAULT true,   -- false = não pegou / apresentou problema (descrever na observação)
  responsavel_id   uuid REFERENCES dim_funcionarios(id) ON DELETE SET NULL,
  responsavel_nome text NOT NULL,
  observacao       text,
  criado_em        timestamptz NOT NULL DEFAULT now(),
  criado_por       text DEFAULT (auth.jwt() ->> 'email'),
  CHECK (funcionou OR observacao IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS arm_partidas_veiculo ON arm_partidas (veiculo_id, data DESC);

CREATE TABLE IF NOT EXISTS arm_observacoes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  veiculo_id uuid NOT NULL REFERENCES arm_veiculos(id) ON DELETE CASCADE,
  data       date NOT NULL,
  texto      text NOT NULL CHECK (length(trim(texto)) > 0),
  criado_em  timestamptz NOT NULL DEFAULT now(),
  criado_por text DEFAULT (auth.jwt() ->> 'email')
);
CREATE INDEX IF NOT EXISTS arm_observacoes_veiculo ON arm_observacoes (veiculo_id, data DESC);

DO $$
DECLARE t text; r record;
BEGIN
  FOREACH t IN ARRAY ARRAY['arm_partidas','arm_observacoes'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    FOR r IN SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = t LOOP
      EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, t);
    END LOOP;
    EXECUTE format('CREATE POLICY leitura ON public.%I FOR SELECT TO authenticated USING (veiculo_id IN (SELECT id FROM arm_veiculos))', t);
    EXECUTE format('CREATE POLICY escrita ON public.%I FOR ALL TO authenticated
      USING ((SELECT sec_tem_acao(''armazenamento-veiculos'', ''registrar_inspecao'')) AND veiculo_id IN (SELECT id FROM arm_veiculos))
      WITH CHECK ((SELECT sec_tem_acao(''armazenamento-veiculos'', ''registrar_inspecao'')) AND veiculo_id IN (SELECT id FROM arm_veiculos))', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
  END LOOP;
END $$;

NOTIFY pgrst, 'reload schema';
