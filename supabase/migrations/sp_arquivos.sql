-- Governança › Arquivos SharePoint (10/12/2026): o usuário envia, substitui, renomeia e exclui arquivos de pastas
-- do SharePoint pelo portal, sem entrar no SharePoint. Quem pode fazer cada coisa = ações do menu
-- governanca/arquivos-sharepoint no Grupo de Acessos. As tabelas são só do backend (RLS ligado, sem políticas).

-- Pastas que aparecem na tela (o usuário só navega dentro delas e das subpastas)
create table if not exists public.sp_pastas_liberadas (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,                 -- nome mostrado na tela
  caminho    text not null unique,          -- caminho na biblioteca "Banco de Dados", ex.: /Banco de Dados - DATTOS/IMPOSTOS - ISS
  grupos_ids uuid[] not null default '{}',  -- grupos que veem a pasta; vazio = todos os grupos com o menu
  ativo      boolean not null default true,
  criado_por text,
  criado_em  timestamptz not null default now()
);

-- Registro de tudo o que foi feito pelo portal (quem, quando, o quê)
create table if not exists public.sp_arquivos_log (
  id        bigint generated always as identity primary key,
  em        timestamptz not null default now(),
  usuario   text not null,                  -- e-mail do login real
  acao      text not null check (acao in ('inserir', 'substituir', 'renomear', 'excluir')),
  pasta_id  uuid references public.sp_pastas_liberadas(id) on delete set null,
  caminho   text not null,                  -- pasta onde ficou o arquivo
  arquivo   text not null,                  -- nome do arquivo (depois da ação)
  anterior  text,                           -- nome antigo, ao renomear
  tamanho   bigint
);
create index if not exists sp_arquivos_log_em_idx on public.sp_arquivos_log (em desc);

alter table public.sp_pastas_liberadas enable row level security;
alter table public.sp_arquivos_log enable row level security;
revoke all on public.sp_pastas_liberadas, public.sp_arquivos_log from anon, authenticated;
