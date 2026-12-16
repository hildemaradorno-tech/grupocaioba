-- Acesso por Centro de Resultado — Contabilidade ganha o modo "Desabilitado" (não vê nenhum centro
-- na DRE, Análise de Resultado e Orçamento), igual ao Acesso por Departamento — Projetos.
-- Usuário novo vem Desabilitado (a tela de Usuários grava isso ao criar); os atuais não mudam.
alter table public.usuarios drop constraint if exists usuarios_cr_modo_chk;
alter table public.usuarios add constraint usuarios_cr_modo_chk check (cr_modo in ('TODOS', 'INDIVIDUAL', 'DESABILITADO'));

select cr_modo, count(*) from public.usuarios group by cr_modo;
