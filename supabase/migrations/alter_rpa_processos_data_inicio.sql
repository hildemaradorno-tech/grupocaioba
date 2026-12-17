-- Processos RPA (17/12/2026): data em que o robô começou a ser executado.
-- O Monitor Robert não conta horários "Não executado" antes desta data (o robô nem existia).
alter table public.rpa_processos add column if not exists data_inicio date;
comment on column public.rpa_processos.data_inicio is 'Data em que o robô começou a rodar; antes dela o Monitor Robert não cobra os horários agendados';
