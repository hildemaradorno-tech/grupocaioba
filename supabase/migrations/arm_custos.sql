-- Controle de Armazenamento de Veículos Novos (15/12/2026): tempo e custo de mão de obra por etapa do cronograma,
-- caso feito pela oficina (valores passados pela área: sem remonta de óleo, diesel ou filtros).
-- Editável na engrenagem (ação 'configurar'). Cada inspeção guarda o tempo e o valor do dia em que foi registrada.

CREATE TABLE IF NOT EXISTS arm_custos (
  tipo    text PRIMARY KEY CHECK (tipo IN ('entrada', '3_semanas', '2_meses', '1_ano')),
  minutos integer NOT NULL CHECK (minutos >= 0),
  valor   numeric(10,2) NOT NULL CHECK (valor >= 0)
);
INSERT INTO arm_custos (tipo, minutos, valor) VALUES
  ('entrada', 90, 375.00), ('3_semanas', 15, 62.50), ('2_meses', 30, 125.00), ('1_ano', 60, 250.00)
ON CONFLICT DO NOTHING;

ALTER TABLE arm_inspecoes ADD COLUMN IF NOT EXISTS minutos integer;
ALTER TABLE arm_inspecoes ADD COLUMN IF NOT EXISTS valor numeric(10,2);

-- Preenche tempo e valor da etapa ao registrar (se a tela não mandar)
CREATE OR REPLACE FUNCTION arm_inspecao_custo() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.valor IS NULL OR NEW.minutos IS NULL THEN
    SELECT COALESCE(NEW.minutos, c.minutos), COALESCE(NEW.valor, c.valor) INTO NEW.minutos, NEW.valor FROM arm_custos c WHERE c.tipo = NEW.tipo;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS arm_inspecao_custo ON arm_inspecoes;
CREATE TRIGGER arm_inspecao_custo BEFORE INSERT ON arm_inspecoes FOR EACH ROW EXECUTE FUNCTION arm_inspecao_custo();
UPDATE arm_inspecoes i SET minutos = c.minutos, valor = c.valor FROM arm_custos c WHERE c.tipo = i.tipo AND i.valor IS NULL;

ALTER TABLE arm_custos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON arm_custos FROM anon;
DROP POLICY IF EXISTS leitura ON arm_custos;
DROP POLICY IF EXISTS editar ON arm_custos;
CREATE POLICY leitura ON arm_custos FOR SELECT TO authenticated USING ((SELECT sec_tem_menu('armazenamento-veiculos')));
CREATE POLICY editar  ON arm_custos FOR UPDATE TO authenticated
  USING ((SELECT sec_tem_acao('armazenamento-veiculos', 'configurar'))) WITH CHECK ((SELECT sec_tem_acao('armazenamento-veiculos', 'configurar')));
GRANT SELECT, UPDATE ON arm_custos TO authenticated;

NOTIFY pgrst, 'reload schema';
