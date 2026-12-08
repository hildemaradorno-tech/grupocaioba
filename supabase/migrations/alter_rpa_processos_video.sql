-- Monitores de Processos (07/12/2026): link do vídeo de cada processo (YouTube, SharePoint, Drive...).
alter table public.rpa_processos add column if not exists video_url text;
notify pgrst, 'reload schema';
