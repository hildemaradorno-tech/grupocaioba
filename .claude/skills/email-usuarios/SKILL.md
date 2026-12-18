---
name: email-usuarios
description: Gera e-mail claro e profissional para comunicar atualização, melhoria, correção ou nova funcionalidade do portal/painéis ao solicitante ou aos usuários, a partir do que foi feito neste chat ou das notas/prints informados. Use quando o usuário digitar /email-usuarios.
---

# /email-usuarios — comunicado de atualização do portal

Redija o e-mail de comunicação com base no que foi implementado **neste chat** e nas informações, notas
ou prints que o usuário passar junto do comando ($ARGUMENTS — ex.: `/email-usuarios Ana, checklist do plano`).

## Não usar no chat de deploy
Se este chat é o de deploy (o que só "atualiza a pasta dist"), não execute: responda em uma linha que
a skill é para os chats de desenvolvimento.

## Antes de escrever
- **Destinatário:** se o pedido veio de alguém (nome no texto colado ou nos argumentos), o e-mail é para
  essa pessoa. Sem nome, use `Olá, pessoal,` (comunicado aos usuários do portal).
- **Perguntar antes de escrever** (janela de opções AskUserQuestion, numa chamada só, com as 3 perguntas):
  1. **Destinatário:** nome do solicitante. O nome é digitado **na própria pergunta**, no campo livre
     ("Other"/"Outro") que a janela sempre oferece — o texto da pergunta deve dizer isso
     (ex.: "Para quem é o e-mail? Para colocar o nome, digite-o no campo Outro.").
     - Opções: "Sem nome — Olá, pessoal" e, se o nome já veio no texto colado ou nos argumentos, esse nome
       como primeira opção. **Não** usar a opção "Vou digitar o nome" (ela não traz o nome).
     - O que for digitado no campo livre é o nome e entra direto na saudação: `Olá, [nome digitado], bom dia!`.
     - Nunca deixar `[Nome]` no e-mail: se mesmo assim faltar o nome, perguntar de novo só o destinatário.
  2. **Quando entra no ar** (o código destes chats fica só no localhost até a próxima atualização):
     "Próxima atualização, a partir das 13h", "Próxima atualização, na parte da manhã",
     "Já se encontra disponível" — marcar como (Recomendado) a que combina com o horário atual
     (manhã → 13h; tarde → manhã seguinte).
  3. **Pedir validação/testes** depois da liberação? ("Não" e "Sim").
  Se o usuário já informou algum desses pontos nos argumentos, não perguntar de novo esse ponto.
- Só o que o usuário final vê e usa (telas, botões, avisos, regras). Nada de tabela, código, arquivo,
  migration ou nome técnico.

## Regras de formatação e estilo (obrigatórias)
1. **Idioma e tom:** português do Brasil, profissional, direto, claro e cordial.
   - **Destaques visuais (pedido do usuário em 18/12/2026):** usar **negrito** nos nomes das funcionalidades,
     caminhos de tela e prazos; *itálico* para observações; e emojis com moderação para chamar atenção
     (um por título de item e no aviso de disponibilidade — ex.: 🏢 📝 🔔 📅 ✅ ⚠️). Sem exagero: o
     e-mail continua profissional.
2. **Estrutura fixa:**
   - **Assunto:** `[Atualização | Correção | Ajuste | Nova Funcionalidade] - [Nome da tela/painel] ([Área, se houver])`
     — ex.: `Nova Funcionalidade - Garantias DAF (Pós-Vendas)`.
   - **Saudação:** `Olá, [Nome do solicitante], bom dia!` (ou `boa tarde!` conforme o horário); sem nome,
     `Olá, pessoal, bom dia!`.
   - **Abertura:** 1 parágrafo curto com o objetivo da entrega
     (ex.: "Conforme solicitado, realizamos a atualização no painel...").
   - **Detalhamento:** lista numerada, um item por mudança: **nome da funcionalidade** — o que faz e onde
     fica (menu › aba › botão). Quando mudar um comportamento, usar os subtópicos
     `- Como era antes:` e `- Como funciona agora:`.
   - **Disponibilidade:** quando entra no ar (conforme acima) e, se pedido, a solicitação de validação
     após a liberação.
   - **Fechamento:** `Fico à disposição caso precise de algum ajuste adicional.`
3. **Proibições absolutas:**
   - **NÃO** incluir assinatura (nada de "Atenciosamente", nome, cargo ou empresa).
   - **NÃO** incluir citações, marcações numéricas ou referências a fontes.
   - **NÃO** inventar funcionalidades que não foram implementadas neste chat, descritas pelo usuário
     ou visíveis no print.

## Saída
Uma linha antes: `Escrito para: [destinatário]`. Depois **apenas** o e-mail, fora de bloco de código,
com a formatação aplicada (negrito/itálico/emojis), para o usuário copiar da tela e colar no Outlook/Gmail
mantendo os destaques. O assunto vai na primeira linha (`**Assunto:** ...`) e um separador `---` antes do
corpo. Não enviar nada.

**Layout aprovado pelo usuário (18/12/2026)** — manter sempre este espaçamento:
- linha em branco entre saudação, abertura, cada item numerado, disponibilidade e fechamento;
- título de cada item em negrito com emoji (`**1. 🏢 Nome da funcionalidade**`) e, logo abaixo, os
  marcadores `- **Rótulo:** texto` (Onde fica, Como funciona, Quando aparece...), sem linha em branco entre eles;
- disponibilidade em parágrafo próprio começando com 📅 e o prazo em negrito.
