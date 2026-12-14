-- Processos RPA (14/12/2026): o campo "Atende" foi retirado de todos os processos, a pedido do usuário.
-- Nenhuma view ou tela usa a coluna (conferido antes de apagar).
alter table public.rpa_processos drop column if exists atende;
