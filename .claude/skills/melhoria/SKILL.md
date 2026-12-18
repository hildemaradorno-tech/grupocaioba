---
name: melhoria
description: Analisa e implementa um pedido de melhoria colado pelo usuário (de qualquer módulo do portal) no padrão do projeto — código, manual, Grupo de Acessos, migration com confirmação, verificação de sintaxe e aviso da pasta dist. Use quando o usuário digitar /melhoria com o texto do pedido.
---

# /melhoria — pedido de melhoria do portal

O usuário cola um pedido (geralmente de um colega/área) e quer vê-lo implementado no padrão do projeto.
Tudo que o usuário lê é em **português do Brasil**.

## Não usar no chat de deploy
Se este chat é o de deploy (o que só "atualiza a pasta dist"), não execute: responda em uma linha que
a skill é para os chats de desenvolvimento.

## Passos

1. **Entender o pedido**
   - Separe o pedido em itens numerados (o que muda, onde, para quem).
   - Localize no código as telas/arquivos envolvidos e o que já existe (não recriar o que já tem).
   - Confira no banco (Supabase, só leitura: `npx supabase db query --linked --file <arquivo>`) os dados
     que definem a regra — siglas, nomes, quantidades — em vez de supor.

2. **Perguntar só o que muda a implementação**
   - Dúvidas reais (escopo, em qual aba, quem pode) vão numa janela de opções (AskUserQuestion),
     com a opção recomendada primeiro e marcada "(Recomendado)".
   - O que tem padrão óbvio no projeto, decida e conte no resumo.

3. **Implementar**
   - Seguir o padrão do módulo (mesmos componentes, cores, nomes). Confirmações com `await confirmar()`
     do AvisoGlobal, nunca `confirm()`/`alert()` nativo para perguntas.
   - Edição de arquivo com Edit/Write (ou Python em UTF-8 preservando CRLF); nunca Get-Content/Set-Content.
   - Permissão nova: ação própria em `src/config/acoesMenu.js` (Excluir sempre separado) e checagem com
     `hasActionOrDefault`. "Visualizar como" tem de ficar igual à tela do usuário (valores efetivos do useAuth).
   - Tabela/coluna nova: arquivo em `supabase/migrations/` com RLS no padrão do módulo.

4. **Manual do módulo**
   - Atualize o manual/ⓘ da tela com o que mudou (texto curto, igual ao que a tela faz).
   - Manual nunca entra no Grupo de Acessos.

5. **Migration**
   - Pergunte numa janela de opções antes de aplicar. Com o "sim", aplique com
     `npx supabase db query --linked --file <arquivo>` e confira o resultado com uma consulta.

6. **Verificar**
   - Só sintaxe de cada arquivo alterado: `npx esbuild <arquivo> --loader:.jsx=jsx --log-level=error`.
   - Não abrir navegador nem testar a tela — o usuário testa manualmente.
   - Sem build, commit, push ou deploy.

7. **Resposta final** (pt-BR, curta, em tópicos)
   - O que ficou pronto, item a item do pedido, e onde fica na tela.
   - O que foi decidido sem perguntar e o que ficou de fora (com o motivo).
   - Migration: aplicada e conferida, ou pendente.
   - Lembrar em uma linha que o e-mail de retorno ao solicitante sai com `/email-usuarios [nome do solicitante]`.
   - Terminar com: "O código está só no localhost; para publicar, é preciso atualizar a pasta dist no
     chat de deploy (incluindo o backend (Railway))." — citar o Railway só se mexeu em `backend/`.
