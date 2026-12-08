-- Monitores de Processos (07/12/2026): sistema(s) que o processo usa (Dealer.net, MicroWork, Pégasus...).
-- Lista = cadastro de Sistemas da Gestão de Projetos (proj_sistemas.id); pode ter mais de um por processo.
alter table public.rpa_processos add column if not exists sistemas_ids uuid[] not null default '{}';
notify pgrst, 'reload schema';
