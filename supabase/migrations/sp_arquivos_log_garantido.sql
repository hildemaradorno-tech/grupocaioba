-- Pasta SharePoint (10/12/2026): histórico garantido.
-- O registro é gravado ANTES da ação no SharePoint (status 'iniciado') e atualizado depois
-- ('concluido' ou 'falhou' + erro). Se não der para gravar, a ação não é feita.
-- O histórico não pode ser apagado nem alterado (só status/erro do próprio registro).

alter table public.sp_arquivos_log add column if not exists status text not null default 'concluido';
alter table public.sp_arquivos_log add column if not exists erro text;
alter table public.sp_arquivos_log add column if not exists concluido_em timestamptz;

alter table public.sp_arquivos_log drop constraint if exists sp_arquivos_log_status_check;
alter table public.sp_arquivos_log add constraint sp_arquivos_log_status_check
  check (status in ('iniciado', 'concluido', 'falhou'));

alter table public.sp_arquivos_log drop constraint if exists sp_arquivos_log_acao_check;
alter table public.sp_arquivos_log add constraint sp_arquivos_log_acao_check
  check (acao in ('inserir', 'substituir', 'renomear', 'excluir', 'criar_pasta', 'excluir_pasta', 'mover',
                  'liberar_pasta', 'alterar_pasta', 'remover_pasta'));

-- A pasta liberada removida não pode levar o histórico junto (já era "on delete set null").

create or replace function public.sp_arquivos_log_protege()
returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'O histórico da Pasta SharePoint não pode ser apagado.';
  end if;
  if tg_op = 'TRUNCATE' then
    raise exception 'O histórico da Pasta SharePoint não pode ser apagado.';
  end if;
  -- UPDATE: o conteúdo do registro nunca muda. Só pode:
  --  • fechar um registro 'iniciado' (status, erro, concluido_em);
  --  • pasta_id virar null quando a pasta liberada é removida (on delete set null).
  if new.id is distinct from old.id or new.em is distinct from old.em
     or new.usuario is distinct from old.usuario or new.acao is distinct from old.acao
     or new.caminho is distinct from old.caminho or new.arquivo is distinct from old.arquivo
     or new.anterior is distinct from old.anterior or new.tamanho is distinct from old.tamanho
     or (new.pasta_id is distinct from old.pasta_id and new.pasta_id is not null) then
    raise exception 'O histórico da Pasta SharePoint não pode ser alterado.';
  end if;
  if old.status <> 'iniciado'
     and (new.status is distinct from old.status or new.erro is distinct from old.erro
          or new.concluido_em is distinct from old.concluido_em) then
    raise exception 'O histórico da Pasta SharePoint não pode ser alterado.';
  end if;
  return new;
end $$;

drop trigger if exists sp_arquivos_log_protege_upd on public.sp_arquivos_log;
create trigger sp_arquivos_log_protege_upd before update on public.sp_arquivos_log
  for each row execute function public.sp_arquivos_log_protege();
drop trigger if exists sp_arquivos_log_protege_del on public.sp_arquivos_log;
create trigger sp_arquivos_log_protege_del before delete on public.sp_arquivos_log
  for each row execute function public.sp_arquivos_log_protege();
drop trigger if exists sp_arquivos_log_protege_trunc on public.sp_arquivos_log;
create trigger sp_arquivos_log_protege_trunc before truncate on public.sp_arquivos_log
  for each statement execute function public.sp_arquivos_log_protege();
