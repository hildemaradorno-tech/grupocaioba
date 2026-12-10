-- Pasta SharePoint (10/12/2026): o registro passa a guardar também criar pasta, excluir pasta e mover.
alter table public.sp_arquivos_log drop constraint if exists sp_arquivos_log_acao_check;
alter table public.sp_arquivos_log add constraint sp_arquivos_log_acao_check
  check (acao in ('inserir', 'substituir', 'renomear', 'excluir', 'criar_pasta', 'excluir_pasta', 'mover'));
