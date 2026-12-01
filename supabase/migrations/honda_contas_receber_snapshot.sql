-- Última consulta do Contas a Receber HONDA (API MicroWork), compartilhada por todos os usuários.
-- Uma única linha (id = 1), sobrescrita a cada atualização: a automática diária (5h, fuso Campo Grande)
-- ou a manual pelo botão "Atualizar". Só o backend (service role) grava; a tela lê pela API.
-- ultima_auto_data evita rodar a automática duas vezes no dia quando há mais de um backend no ar.

CREATE TABLE IF NOT EXISTS honda_contas_receber_snapshot (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  dados jsonb,
  consultado_em timestamptz,
  origem text,                 -- 'automatica' | 'manual'
  consultado_por text,         -- e-mail de quem atualizou (manual) ou 'Sistema (agendamento)'
  total_registros int,
  ultima_auto_data date
);

ALTER TABLE honda_contas_receber_snapshot ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "por_modulo" ON honda_contas_receber_snapshot;
CREATE POLICY "por_modulo" ON honda_contas_receber_snapshot FOR ALL TO authenticated
  USING (public.sec_tem_menu_like('honda')) WITH CHECK (public.sec_tem_menu_like('honda'));

INSERT INTO honda_contas_receber_snapshot (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
