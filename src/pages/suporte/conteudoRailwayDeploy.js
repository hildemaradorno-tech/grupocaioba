// Conteúdo do manual Integração Deploy Railway (18/12/2026): estático, fica aqui no código e não no banco.
// Um manual só (pedido do usuário): Parte 1 do administrador e Parte 2 do usuário.
// Para mudar o texto, editar este arquivo e publicar. Nunca colocar senhas ou códigos reais de acesso aqui.
import telaProjects from '../../assets/manuais/railway/01-projects-new.webp'
import telaEmptyProject from '../../assets/manuais/railway/02-empty-project.webp'
import telaProjetoCriado from '../../assets/manuais/railway/03-projeto-criado.webp'
import telaEmptyService from '../../assets/manuais/railway/04-empty-service.webp'
import telaNomeProjeto from '../../assets/manuais/railway/05-nome-projeto.webp'
import telaIconeInicial from '../../assets/manuais/railway/06-icone-inicial.webp'
import telaServicoCriado from '../../assets/manuais/railway/07-servico-criado.webp'
import telaNetworking from '../../assets/manuais/railway/08-networking.webp'
import telaGenerateDomain from '../../assets/manuais/railway/09-generate-domain.webp'
import telaPorta from '../../assets/manuais/railway/10-porta.webp'
import telaEndereco from '../../assets/manuais/railway/11-endereco.webp'
import telaTokensMenu from '../../assets/manuais/railway/12-tokens-menu.webp'
import telaNovoToken from '../../assets/manuais/railway/13-novo-token.webp'
import telaClicarServico from '../../assets/manuais/railway/14-clicar-servico.webp'
import telaAbaVariables from '../../assets/manuais/railway/15-aba-variables.webp'
import telaRawEditor from '../../assets/manuais/railway/16-raw-editor.webp'
import telaColarVariaveis from '../../assets/manuais/railway/17-colar-variaveis.webp'
import telaDeployVariaveis from '../../assets/manuais/railway/18-deploy-variaveis.webp'
import telaSealMenu from '../../assets/manuais/railway/19-seal-menu.webp'

const cod = (t) => '```\n' + t.trim() + '\n```' // bloco de código (ver textoManual.jsx)
const exemplo = (t) => '```exemplo\n' + t.trim() + '\n```' // quadro só de referência, sem o botão Copiar

const AVISO_BACKEND = {
  titulo: 'O que vai para o Railway é o BACKEND do seu sistema',
  texto: `Backend é a parte que roda no servidor. Se o seu sistema só tem telas (frontend), será preciso criar um backend antes. Não sabe se tem? Pergunte ao Claude Code: "Este sistema tem backend?"`,
}

export const RAILWAY_DEPLOY = [
  {
    id: 'liberar-o-projeto',
    categoria: 'Parte 1 — Administrador',
    titulo: 'Criar o projeto passo a passo',
    descricao: 'Siga na ordem, em railway.com, com a conta da empresa. Os nomes dos botões podem mudar um pouco conforme a versão do site.',
    aviso: {
      titulo: 'A conta do Railway é uma só para todos os sistemas',
      texto: `O gasto de todos os projetos é somado. Se houver um limite máximo (hard limit) e ele for atingido, o Railway tira tudo do ar, inclusive o portal. Por isso, comece pelo passo 1.`,
    },
    passos: [
      { titulo: 'Conferir o limite de gastos', texto: `No menu Usage do workspace:
• Custom email alert: avisa por e-mail e não para nada. Deixe configurado.
• Hard limit: se estiver em uso, aumente-o com boa folga para caber o sistema novo.` },
      { titulo: 'Criar o projeto vazio', texto: `Antes, copie esta ficha para um bloco de notas. Entre parênteses está o passo deste tópico de onde vem cada informação: ao chegar nele, troque o texto entre parênteses pelo valor. No final, passe a ficha pronta ao usuário:
${cod(`
Seu projeto no Railway está pronto.

PROJETO: (passo 3 - Trocar o nome do projeto)
SERVIÇO: (passo 4 - Criar o serviço do backend)
ENDEREÇO: (passo 5 - Gerar o endereço)
RAILWAY_TOKEN: (passo 6 - Criar o token do projeto)

O RAILWAY_TOKEN é uma senha: não repasse nem cole em conversas.

Siga o manual "Integração Deploy Railway".`)}
Agora, no menu Projects, clique em New (botão roxo, no alto à direita) e escolha Empty Project, a última opção da lista.`, imagens: [telaProjects, telaEmptyProject] },
      { titulo: 'Trocar o nome do projeto', texto: `O projeto é criado na hora, com um nome inventado pelo Railway, que aparece no alto da tela. A lista de opções continua aberta: isso é normal.
Clique na engrenagem, no menu da esquerda. Em General › Name, escreva o novo nome e clique em Update. Use um padrão, por exemplo sistema-setor.
A tela continua a mesma depois de salvar. Está certo quando o nome novo aparece no alto e o botão Update fica apagado.
📝 Anote na ficha, em PROJETO: o nome que você deu.`, imagens: [telaProjetoCriado, telaNomeProjeto] },
      { titulo: 'Criar o serviço do backend', texto: `Volte para a tela inicial do projeto, clicando no primeiro ícone do menu da esquerda (três quadradinhos ligados por linhas). Na lista de opções, escolha Empty Service, a última.
Se a lista não estiver aberta, clique em Create (ou Add).
O serviço aparece com um nome inventado pelo Railway. Clique no nome, no alto do painel da direita, e troque por um nome simples, sem espaços nem acentos, por exemplo api.
Enquanto estiver escrito "Service will be created", ele ainda não existe. Clique em Deploy, no alto à esquerda, para criar de verdade.
Depois, vai aparecer "Service is offline". É normal: ainda não há nenhum sistema publicado nele.
📝 Anote na ficha, em SERVIÇO: o nome que você deu, igual ao da tela.`, imagens: [telaIconeInicial, telaEmptyService, telaServicoCriado] },
      { titulo: 'Gerar o endereço', texto: `Clique no serviço e abra a aba Settings. Na lista à direita, clique em Networking e, em Public networking, em Generate Domain. Não use Custom Domain nem TCP Proxy.
Quando ele pedir a porta (port), digite 8080 e clique no botão roxo Generate Domain. O endereço aparece na hora e termina em railway.app. Copie pelo ícone de cópia, ao lado dele. Se abrir agora, vai dar erro: é normal, porque ainda não há sistema publicado.
📝 Anote na ficha, em ENDEREÇO: o link copiado.`, imagens: [telaNetworking, telaGenerateDomain, telaPorta, telaEndereco] },
      { titulo: 'Criar o token do projeto', texto: `Clique na engrenagem do menu da esquerda (a do projeto, não a da sua conta) e em Tokens. Preencha:
• Token Name: sistema e pessoa, por exemplo publicar-nome.
• Environment: production.
Clique em Create e copie o valor na hora: o Railway não mostra de novo.
📝 Anote na ficha, em RAILWAY_TOKEN: o valor copiado. É uma senha: guarde também no cofre de senhas e, depois de passar ao usuário, apague do bloco de notas.
Quem tem o token também consegue ver as variáveis do projeto. Por isso, não pule o passo de esconder as senhas (Seal).`, imagens: [telaTokensMenu, telaNovoToken] },
    ],
  },
  {
    id: 'cadastrar-as-variaveis',
    categoria: 'Parte 1 — Administrador',
    titulo: 'Cadastrar as variáveis',
    descricao: 'Variáveis são as senhas e configurações de que o sistema precisa para funcionar. Cadastre todas antes de entregar o projeto.',
    passos: [
      { titulo: 'Clicar no serviço', texto: `Entre no projeto do usuário e confira o nome, no alto à esquerda. Clique no quadro do serviço, no meio da tela: abre um painel à direita.
O aviso "Service is offline" é normal enquanto o sistema ainda não foi publicado.`, imagens: [telaClicarServico] },
      { titulo: 'Abrir a aba Variables', texto: `O painel abre em Deployments. Clique na aba ao lado, Variables. Não clique em Make a deployment: quem publica é o usuário.`, imagens: [telaAbaVariables] },
      { titulo: 'Abrir o Raw Editor', texto: `Clique em Raw Editor, à direita de Service Variables. Nele você cola todas as variáveis de uma vez. Para cadastrar só uma, use New Variable.
Não mexa em "variables added by Railway": são do próprio Railway.`, imagens: [telaRawEditor] },
      { titulo: 'Colar as variáveis', texto: `Fique na aba ENV e cole uma variável por linha, no formato NOME=valor. O texto HELLO=world que aparece é só um exemplo e some quando você cola. A porta é obrigatória em todo sistema, a mesma usada ao gerar o endereço:
${cod(`
PORT=8080`)}
Se o sistema for ler uma pasta do SharePoint, libere antes a pasta: [Abrir o manual Integração SharePoint](/suporte/manual-sharepoint-azure)
Depois, cole também as cinco linhas da ficha, já preenchidas:
${cod(`
SP_TENANT_ID=
SP_CLIENT_ID=
SP_CLIENT_SECRET=
SP_DRIVE_ID=
SP_FOLDER_ID=`)}
Não deixe espaços nem aspas depois do sinal de igual. Se já houver outras variáveis, não apague: acrescente as novas embaixo.
O PERMISSION_ID não vai para o Railway. O usuário não precisa receber essas senhas.
Confira e clique em Update Variables. Nunca envie print desta tela preenchida: as senhas aparecem.`, imagens: [telaColarVariaveis] },
      { titulo: 'Aplicar com o Deploy', texto: `As variáveis aparecem na lista com os valores escondidos, mas ainda não valem: no alto à esquerda aparece Apply changes, com a quantidade de alterações.
Confira se os nomes estão certos e clique em Deploy. Anote só os nomes: o usuário vai confirmar com você se todas estão cadastradas.`, imagens: [telaDeployVariaveis] },
      { titulo: 'Esconder as senhas (Seal)', texto: `Está aplicado quando o aviso Apply changes some. O serviço continua offline até o usuário publicar: é normal.
Guarde antes a senha no cofre de senhas. Depois, clique nos três pontinhos da linha da senha e escolha Seal. No SharePoint, faça isso só na SP_CLIENT_SECRET.
O sistema continua usando o valor, mas ninguém mais consegue vê-lo. Sem o Seal, quem tem o token do projeto consegue ver a senha. Não dá para desfazer.`, imagens: [telaSealMenu] },
    ],
  },
  {
    id: 'entregar-ao-usuario',
    categoria: 'Parte 1 — Administrador',
    titulo: 'Passar o acesso ao usuário',
    descricao: 'Só o que depende do administrador, depois de cadastrar as variáveis. O resto o usuário faz pela Parte 2.',
    passos: [
      { titulo: 'Dar o manual ao usuário', texto: `Ele só precisa da Parte 2. Escolha uma forma:
• Pelo portal: no Grupo de Acessos, libere o menu Integração Deploy Railway e, nas ações dele, marque só Ver Parte 2 — Usuário.
• Em PDF: clique em PDF do usuário, no alto desta tela, e escolha Salvar como PDF. Ele sai só com a Parte 2.` },
      { titulo: 'Passar os dados do projeto', texto: `Passe ao usuário a ficha que você preencheu ao criar o projeto. Ela deve estar parecida com este exemplo (os valores são inventados):
${exemplo(`
Seu projeto no Railway está pronto.

PROJETO: sistema-setor
SERVIÇO: api
ENDEREÇO: https://api-exemplo.up.railway.app
RAILWAY_TOKEN: 00000000-exemplo-0000-000000000000

O RAILWAY_TOKEN é uma senha: não repasse nem cole em conversas.

Siga o manual "Integração Deploy Railway".`)}
• Como tem senha, passe pessoalmente ou por um link de uso único de cofre de senhas, nunca em grupo de mensagens.
• Se liberou uma pasta do SharePoint, passe também a ficha do outro manual: [Abrir O que informar ao usuário](/suporte/manual-sharepoint-azure?topico=o-que-informar-ao-usuario)` },
      { titulo: 'Ativar a verificação de funcionamento', texto: `Depois que o usuário publicar pela primeira vez: no serviço, em Settings, procure Healthcheck e informe o caminho /health. Assim, uma versão nova só entra no ar se estiver respondendo.` },
      { titulo: 'Registrar a liberação', texto: `Anote: sistema, responsável, projeto no Railway e, se houver SharePoint, a pasta, o CLIENT_ID, o PERMISSION_ID e o vencimento da senha. Nunca anote o CLIENT_SECRET nem o RAILWAY_TOKEN nesse controle.` },
    ],
  },
  {
    id: 'trocar-ou-retirar-o-acesso',
    categoria: 'Parte 1 — Administrador',
    titulo: 'Trocar ou retirar o acesso',
    descricao: 'Use só a parte que precisar. Nada aqui afeta os outros projetos.',
    passos: [
      { titulo: 'Cadastrar uma variável nova', texto: `O usuário envia o nome e o valor. Na aba Variables do serviço, cadastre, clique em Deploy e, se for senha, use o Seal.
Depois, avise o usuário que ele já pode publicar.` },
      { titulo: 'Trocar o token', texto: `Em Settings do projeto › Tokens, crie um novo, envie ao usuário e, depois que ele confirmar, exclua o antigo. O sistema continua no ar durante a troca.` },
      { titulo: 'Retirar o acesso da pessoa', texto: `Exclua o token dela. O efeito é imediato: ela não publica mais, e o sistema continua no ar.
Troque também as senhas do sistema que ela conhecia.` },
      { titulo: 'Trocar uma senha do sistema', texto: `Em Variables, edite a variável, informe o novo valor e clique em Deploy. O sistema reinicia com o valor novo.` },
      { titulo: 'Encerrar o sistema', texto: `Confirme se há dados para guardar. Depois, em Settings do projeto, use a opção de excluir o projeto (Danger). Antes de confirmar, confira duas vezes o nome: a exclusão tira o sistema do ar.` },
    ],
  },
  {
    id: 'comece-por-aqui',
    categoria: 'Parte 2 — Usuário',
    titulo: 'Comece por aqui: os dois modos',
    descricao: 'O seu sistema já está pronto e funcionando. Aqui você troca o import manual pela leitura automática da pasta.',
    aviso: AVISO_BACKEND,
    passos: [
      { titulo: 'O que vai mudar no seu sistema', texto: `Hoje: você baixa os arquivos e importa no sistema para atualizar os dados.
Depois: o sistema lê os arquivos direto da pasta do SharePoint, que é o seu banco de dados. Você não precisa mais importar.
• As telas, os dashboards e os cálculos continuam os mesmos. Só muda de onde vêm os dados.
• Para atualizar, basta o arquivo novo estar na pasta.
• Quem faz essa leitura é o backend, publicado no Railway.
A ordem é: preparar e testar no localhost, publicar no Railway e, por último, trocar o import pela pasta.` },
      { titulo: 'Entenda os dois modos', texto: `Modo 1 — Localhost (teste)
• O sistema roda no seu computador, e só você vê.
• O link começa com http://localhost.
• Serve para testar cada mudança antes de publicar. Só funciona com o computador e o sistema ligados.
Modo 2 — Railway (publicado)
• O backend roda no servidor do Railway, o dia todo, mesmo com o seu computador desligado.
• As pessoas usam pelo link do seu site.
• Uma mudança só aparece para elas depois que você publica.` },
      { titulo: 'Confira se você tem tudo', texto: `No seu computador, para os dois modos:
• A pasta do seu sistema.
• O Claude Code instalado.
• O Node.js instalado. Se não souber, cole no Claude Code:
${cod(`
Confira se o Node.js está instalado neste computador. Se não estiver, me explique e pergunte se pode instalar.`)}
Dados que o administrador passa para você, só para o Railway:
• PROJETO: o nome do seu projeto no Railway.
• SERVIÇO: o nome do seu sistema dentro do projeto.
• ENDEREÇO: o link do Railway, que termina em railway.app. Ele liga o seu site ao backend publicado.
• RAILWAY_TOKEN: a senha para publicar. Não repasse a ninguém.
As senhas usadas pelo sistema publicado ficam guardadas no Railway, e você não precisa delas. Se o sistema for ler uma pasta do SharePoint, o administrador informa também o nome da pasta.
Enquanto os dados não chegam, você já pode usar o localhost.` },
      { titulo: 'Veja se o sistema tem backend', texto: `Abra o Claude Code na pasta do seu sistema e cole:
${cod(`
Este sistema tem backend? Em qual pasta ele fica? Responda de forma simples, sem alterar nada. O sistema já está pronto e funcionando: hoje eu importo os arquivos na mão, e quero que ele leia direto de uma pasta do SharePoint. Se não tiver backend, me explique e pergunte se pode criar um só para essa leitura, sem mudar as telas nem o que já funciona.`)}
Responda às perguntas. Quando ele confirmar que o sistema tem backend, siga para o Modo 1.` },
    ],
  },
  {
    id: 'testar-no-localhost',
    categoria: 'Parte 2 — Usuário',
    titulo: 'Modo 1 — Testar no localhost',
    descricao: 'O sistema rodando no seu computador, só para você testar. Não precisa do token nem dos dados do Railway.',
    passos: [
      { titulo: 'Prepare o sistema para os dois modos', texto: `Faça uma vez só. Cole no Claude Code do jeito que está. Se precisar de algo, ele pergunta:
${cod(`
O meu sistema já está pronto e funcionando, com os dados que eu importo na mão. Prepare ele para funcionar de dois modos, sem publicar nada e sem mudar o visual nem o que já funciona:
- LOCALHOST: no meu computador, para teste. O site local usa o backend local.
- RAILWAY: publicado. O site publicado usa o backend do Railway.

REGRAS
- O endereço do backend deve vir de configuração, uma para cada modo, e nunca ficar fixo no código. Eu não quero mudar nada na mão para trocar de modo.
- Se o endereço do Railway ainda não estiver configurado, deixe o lugar dele pronto e me avise. Vou informar na hora de publicar.
- O backend deve usar a porta da variável PORT e, se ela não existir, uma porta local livre.
- O backend local deve aceitar chamadas só do site local.
- As configurações do localhost ficam em um arquivo .env, incluído no .gitignore. Não mostre o conteúdo dele. Se faltar algum valor, abra o arquivo para mim no Bloco de Notas e me diga qual linha preencher. Não me peça senhas na conversa.
- Se faltar uma senha que só existe no Railway, o sistema deve abrir normalmente e avisar, na tela, qual parte só funciona publicada.
- Me avise se o localhost usar o mesmo banco de dados do sistema publicado, porque um teste pode alterar dados reais.

NO FINAL
- Confira se o import atual continua funcionando.
- Crie um comando único que ligue o site e o backend juntos.
- Ligue o sistema, teste e me passe o link do localhost.`)}` },
      { titulo: 'Abra o sistema no localhost', texto: `Abra no navegador o link que o Claude Code passar, parecido com http://localhost:5173. O número no final pode ser outro.
Nas próximas vezes, para ligar o sistema, cole:
${cod(`
Ligue o sistema no localhost, o site e o backend, e me passe o link.`)}
O link só abre no seu computador e enquanto o sistema estiver ligado. Não adianta enviar para outras pessoas.` },
      { titulo: 'Teste antes de publicar', texto: `Use o sistema como uma pessoa usaria:
• Entre com o seu login e senha.
• Abra as telas que mudaram e clique nos botões.
• Confira se os dados estão certos.
Se aparecer erro, use o texto do passo 1 do tópico Erros mais comuns. Repita até ficar certo.
Se o Claude Code avisou que o banco de dados é o mesmo do sistema publicado, cuidado: o que você incluir, mudar ou excluir no teste vale de verdade.` },
      { titulo: 'O que não funciona no localhost', texto: `A leitura da pasta do SharePoint: as senhas dela ficam só no Railway.
Para testar as telas no localhost, continue usando o import, como você já faz hoje. No sistema publicado, os dados vêm direto da pasta.` },
      { titulo: 'Desligue quando terminar', texto: `Cole no Claude Code:
${cod(`
Desligue o sistema do localhost.`)}
O sistema publicado no Railway continua no ar.` },
    ],
  },
  {
    id: 'conectar-com-o-claude-code',
    categoria: 'Parte 2 — Usuário',
    titulo: 'Modo 2 — Publicar no Railway',
    descricao: 'Depois de testar no localhost. Esta conexão você faz uma vez só, e não precisa ter conta no Railway.',
    passos: [
      { titulo: 'Cole o prompt da conexão', texto: `Deixe à mão a ficha que o administrador enviou. Copie o texto abaixo e cole no Claude Code do jeito que está, sem mudar nada. Ele vai fazer as perguntas:
${cod(`
O meu sistema já está pronto e funcionando. Integre ele ao Railway e publique o backend lá. O próximo passo, que ainda não é agora, será ler os dados de uma pasta do SharePoint no lugar do import manual. O projeto no Railway já foi criado pelo administrador, e eu tenho os dados dele. Não mude o visual nem o que já funciona, só o que for preciso para integrar.

ANTES DE COMEÇAR, ME PERGUNTE
Faça uma pergunta por vez, em português simples, e espere a minha resposta:
1. Qual é o nome do PROJETO?
2. Qual é o nome do SERVIÇO?
3. Qual é o ENDEREÇO (o link que termina em railway.app)?
Depois, cuide do RAILWAY_TOKEN, que é uma senha e não pode passar por esta conversa:
4. Inclua .env e .env.railway no .gitignore. Na pasta do backend, crie o arquivo .env.railway com RAILWAY_SERVICO já preenchido com a minha resposta e a linha RAILWAY_TOKEN= vazia.
5. Abra esse arquivo para mim no Bloco de Notas e me peça para colar o token depois do sinal de igual, salvar, fechar e responder "pronto".
6. Quando eu responder, confira só se o token foi preenchido, sem mostrar o valor. Se eu colar o token na conversa por engano, me avise para pedir outro ao administrador.

REGRAS
- Nunca mostre o conteúdo do .env e do .env.railway.
- O token só serve para publicar e ver logs. Não use railway login, init ou link, e não crie projeto nem serviço.
- Senhas só em variáveis de ambiente, nunca no código nem no frontend. Quem cadastra as variáveis no Railway é o administrador: eu não tenho os valores.
- O endereço é público: telas e rotas com dados precisam exigir login. Se não houver login, me avise antes de publicar.

O QUE FAZER
1. Analise o sistema e prepare o backend para o Railway: porta da variável PORT, host 0.0.0.0, comando de início e rota /health que responda 200 sem mostrar dados.
2. Ligue o site publicado ao ENDEREÇO e libere o acesso (CORS) do backend publicado só para ele. O localhost continua usando o backend local. Descubra o link do site no projeto; se não encontrar, me pergunte.
3. Se o sistema grava dados em arquivo no servidor, me avise: isso se perde a cada publicação e precisa de um banco de dados.
4. Crie um script de publicação que leia o .env.railway sem imprimir o token, garanta que RAILWAY_API_TOKEN não esteja definida e execute na pasta do backend: railway up --service {RAILWAY_SERVICO} --ci. Se faltar a ferramenta, instale com npm i -g @railway/cli. Confira qual pasta será enviada.
5. Teste no localhost e confirme que os dois modos continuam separados.
6. Me diga os NOMES das variáveis que o sistema usa e para que servem. Espere eu confirmar com o administrador que todas estão cadastradas.
7. Me avise quando estiver pronto e só publique depois que eu autorizar. Acompanhe até terminar.
8. Teste o ENDEREÇO e o meu site publicado, inclusive se nenhum dado aparece sem login, e me diga em uma frase se está tudo certo e se preciso publicar o site de novo. Se der erro, veja os logs e me explique em português antes de tentar de novo.`)}` },
      { titulo: 'Responda às perguntas', texto: `O Claude Code pergunta um item por vez. As respostas estão na ficha do administrador:
• PROJETO, SERVIÇO e ENDEREÇO: responda na própria conversa.
• RAILWAY_TOKEN: é uma senha, então não escreva na conversa. O Claude Code abre um arquivo no Bloco de Notas: cole o token depois de RAILWAY_TOKEN=, sem espaços, salve, feche e responda "pronto".
Ele também pode perguntar o link do seu site, se não encontrar no projeto, e se as variáveis estão cadastradas: confirme com o administrador antes de responder.
Se não souber alguma resposta, escreva "não sei".` },
      { titulo: 'Autorize a publicação', texto: `Quando o Claude Code avisar que está tudo pronto, cole:
${cod(`
Pode publicar.`)}
Espere ele terminar, testar e dizer que está tudo certo.` },
      { titulo: 'Pronto, é só usar', texto: `O sistema está no ar, e o Claude Code já fez os testes.
Continue abrindo o seu site, no mesmo link de sempre. O Railway trabalha por trás dele, e ninguém precisa abrir o link do Railway.
Se aparecer algum erro, use o texto do passo 1 do tópico Erros mais comuns.` },
      { titulo: 'Teste sem login', texto: `Abra o seu site e também o ENDEREÇO do projeto em uma janela anônima do navegador (Ctrl + Shift + N). Nenhum dado pode aparecer antes do login.
Se aparecer, avise o administrador e cole no Claude Code:
${cod(`
Os dados estão aparecendo sem login. Corrija para que nada seja mostrado antes de o usuário entrar e me avise antes de publicar.`)}` },
    ],
  },
  {
    id: 'mudar-testar-e-publicar',
    categoria: 'Parte 2 — Usuário',
    titulo: 'No dia a dia: mudar, testar e publicar',
    descricao: 'Use esta sequência toda vez que mudar o sistema, depois que os dois modos estiverem prontos.',
    passos: [
      { titulo: 'Mude e teste no localhost', texto: `Peça a mudança ao Claude Code com as suas palavras e, no final, acrescente:
${cod(`
Faça só no localhost, ligue o sistema e me passe o link para eu testar. Não publique ainda.`)}
Teste até ficar certo. Nada muda para as outras pessoas nesta etapa.` },
      { titulo: 'Publique no Railway', texto: `Quando estiver certo no localhost, cole:
${cod(`
Testei no localhost e está certo. Pode publicar a nova versão no Railway com o script de publicação. Se esta versão usar alguma variável nova, me avise antes de publicar. No final, confira se o meu site continua funcionando e me diga se preciso publicar o site de novo.`)}` },
      { titulo: 'Confira no site publicado', texto: `Abra o link do seu site, e não o do localhost, e veja se a mudança apareceu. Se não apareceu, atualize a página com Ctrl + F5.
Se algo parou de funcionar, cole:
${cod(`
Depois da última publicação, o site parou de funcionar. Me pergunte o que estou vendo na tela, veja os logs, me explique em português e me diga se é melhor corrigir ou voltar para a versão anterior. Não publique sem eu autorizar.`)}` },
      { titulo: 'Só quando o sistema pedir uma variável nova', texto: `Se o Claude Code disser que falta uma variável, ela precisa existir nos dois modos. No localhost, você mesmo preenche no arquivo .env. No Railway, quem cadastra é o administrador, antes de você publicar. Cole no Claude Code:
${cod(`
Monte a mensagem para eu enviar ao administrador pedindo o cadastro das variáveis novas no Railway. Inclua o nome do projeto, o nome de cada variável e para que serve. Não coloque nem me peça os valores.`)}
Envie a mensagem que ele montar. Se você tiver o valor, passe ao administrador separado, por um meio seguro, por exemplo um link de uso único de cofre de senhas. Nunca cole no Claude Code.
Depois que confirmarem o cadastro, avise o Claude Code e publique.` },
    ],
  },
  {
    id: 'ler-a-pasta-do-sharepoint',
    categoria: 'Parte 2 — Usuário',
    titulo: 'Ler a pasta do SharePoint',
    descricao: 'Para o sistema ler os arquivos sozinho, no lugar do import manual. Faça depois do Modo 2 — Publicar no Railway.',
    passos: [
      { titulo: 'Entenda o que foi liberado', texto: `• Somente leitura: o seu sistema consulta os arquivos e mostra as informações. Não é permitido incluir, editar, renomear ou excluir arquivos, nem guardar cópias deles.
• Só a pasta liberada e as subpastas dela.
• As senhas já estão no Railway. Por isso, a leitura só funciona com o sistema publicado. No localhost, continue usando o import.
• Os arquivos da pasta precisam ter o mesmo formato dos que você importa hoje, com as mesmas colunas.` },
      { titulo: 'Cole o prompt no Claude Code', texto: `Copie o texto abaixo e cole no Claude Code do jeito que está, sem mudar nada. Ele encontra sozinho o import do seu sistema e pergunta só o que faltar:
${cod(`
O meu sistema já está pronto e funcionando. Hoje eu importo os arquivos na mão para atualizar os dados. Quero que ele leia esses mesmos arquivos direto de uma pasta do SharePoint, usando a Microsoft Graph API, no lugar do import.

ANTES DE COMEÇAR, ME PERGUNTE
Primeiro, analise o sistema e encontre onde ele importa arquivos hoje. Me mostre uma lista simples: cada import, o arquivo que ele usa e as telas ou dashboards que dependem dele. Depois, faça uma pergunta por vez, em português simples, e espere a minha resposta:
1. Essa lista está certa?
2. Qual é o nome da PASTA LIBERADA que o administrador informou?
3. Quais desses imports vão passar a ler da pasta: todos ou só alguns?
4. Quando os dados devem ser atualizados: em um horário, ao abrir a tela ou ao clicar em um botão?

O QUE NÃO PODE MUDAR
- O visual, os filtros, os cálculos e as regras que já funcionam. Só muda a origem dos dados: use o mesmo tratamento que o import já faz.
- No localhost, o import continua funcionando, para eu testar. No sistema publicado, a leitura é pela pasta.
- Se hoje o import grava os dados em um banco de dados, me avise e me pergunte como seguir antes de mudar.
Use sempre todos os arquivos da pasta liberada, inclusive os das subpastas e os que forem incluídos depois.

CREDENCIAIS
O administrador já cadastrou estas variáveis no Railway, no serviço do meu backend:
SP_TENANT_ID, SP_CLIENT_ID, SP_CLIENT_SECRET, SP_DRIVE_ID, SP_FOLDER_ID
- Eu não tenho os valores. Não me peça, não tente ler nem mostrar, e não crie valores de exemplo. Só use as variáveis no código do backend.
- Elas só existem no Railway. No meu computador, o sistema deve abrir normalmente e apenas avisar que a leitura do SharePoint funciona depois de publicado.
- Nunca use essas variáveis no frontend nem em variável que vá para o navegador (ex.: com prefixo VITE_ ou NEXT_PUBLIC_).

COMO CONECTAR
1. Token (client credentials): POST https://login.microsoftonline.com/{SP_TENANT_ID}/oauth2/v2.0/token, em x-www-form-urlencoded, com grant_type=client_credentials, client_id, client_secret e scope=https://graph.microsoft.com/.default. Reaproveite o token até perto de expirar (expires_in).
2. Base: https://graph.microsoft.com/v1.0/drives/{SP_DRIVE_ID}/items/{SP_FOLDER_ID}
   - Listar: GET {base}/children, seguindo @odata.nextLink até o fim. Para cada subpasta (item com a propriedade folder), repita com GET https://graph.microsoft.com/v1.0/drives/{SP_DRIVE_ID}/items/{id da subpasta}/children, até listar todos os arquivos. Liste de novo a cada atualização, para incluir os arquivos novos.
   - Ler o conteúdo: GET https://graph.microsoft.com/v1.0/drives/{SP_DRIVE_ID}/items/{id do arquivo}/content, com o id que veio na listagem, seguindo redirecionamentos. Leia direto na memória, sem salvar o arquivo em disco, banco ou storage.
   - Use sempre o id, e não o nome, para abrir arquivos e subpastas.

LIMITES DO ACESSO
- O acesso é SOMENTE LEITURA. Não crie nenhuma função, botão ou rota para incluir, editar, substituir, renomear, mover ou excluir arquivos no SharePoint. Na pasta, use apenas chamadas GET.
- Não crie opção de baixar os arquivos nem guarde cópia deles. O sistema só lê e mostra as informações.
- O acesso vale só para essa pasta e suas subpastas. Não tente buscar o site, a lista de bibliotecas ou outras pastas: use sempre o DRIVE_ID e o FOLDER_ID.
- 401: renove o token uma vez e repita. 403: sem permissão; pare e me avise, sem pedir permissões maiores. 429 ou 503: espere o tempo do cabeçalho Retry-After.

ORDEM DO TRABALHO
1. Analise o projeto e me diga onde a integração vai ficar.
2. Crie primeiro só um teste de leitura: ao iniciar no Railway, o backend confere se o nome da pasta (GET {base}) é o que eu informei, lista os arquivos da pasta e das subpastas e escreve no log somente o nome da pasta, os nomes dos arquivos e, nas planilhas, os títulos das colunas, sem nenhum dado das linhas. Nunca escreva senhas nem o token no log.
3. Me avise e espere eu autorizar. Então publique com o script de publicação do Railway, leia os logs e me mostre os nomes dos arquivos encontrados.
4. Só depois de eu confirmar que são os arquivos certos, compare com os arquivos que o import usa hoje e me diga qual arquivo da pasta substitui cada import. Se faltar arquivo ou alguma coluna estiver diferente, me pergunte antes de seguir. Então retire o teste e faça o restante, com mensagens de erro claras em português. As telas e rotas com esses dados devem exigir login.
5. Me avise e espere eu autorizar a publicação final. Mantenha o import antigo no sistema até eu confirmar que os números pela pasta estão iguais aos do import.
6. Depois de publicar, confira se está funcionando. Quando eu confirmar os números, me pergunte se pode retirar o botão de import do sistema publicado.`)}` },
      { titulo: 'Autorize o teste', texto: `Quando o Claude Code avisar que o teste está pronto, cole:
${cod(`
Pode publicar o teste.`)}` },
      { titulo: 'Veja se os arquivos são os certos', texto: `Ele vai mostrar os nomes dos arquivos que encontrou na pasta. Se forem os que você espera, responda:
${cod(`
São esses. Pode continuar.`)}
Ele diz qual arquivo da pasta vai substituir cada import e pergunta se algo estiver diferente. Responda com as suas palavras.
Se a lista vier errada, vazia ou der erro, veja o tópico Erros mais comuns.` },
      { titulo: 'Autorize a publicação', texto: `Quando ele avisar que terminou, cole:
${cod(`
Pode publicar.`)}
Abra o seu site normalmente: os dados da pasta já aparecem nele.` },
      { titulo: 'Compare com o import', texto: `Antes de deixar de importar, compare os totais das telas com os do último import. Se os arquivos forem os mesmos, os números precisam ser iguais.
Se estiverem iguais, cole no Claude Code:
${cod(`
Conferi, e os números lidos da pasta estão iguais aos do import. Retire o botão de import do sistema publicado, mantenha no localhost e me avise antes de publicar.`)}
Se estiverem diferentes, cole:
${cod(`
Os números lidos da pasta estão diferentes dos do import. Me pergunte, uma coisa por vez, em qual tela e quais valores, encontre o motivo e me explique antes de corrigir.`)}` },
      { titulo: 'Só quando liberarem mais uma pasta', texto: `O administrador informa o nome da pasta e o da variável nova, por exemplo SP_FOLDER_ID_2. Cole no Claude Code, sem mudar nada, e responda às perguntas:
${cod(`
O administrador liberou mais uma pasta do SharePoint e já cadastrou o código dela no Railway, em uma variável nova. Antes de começar, me pergunte, uma coisa por vez: o nome da variável nova, quais imports ou telas vão passar a usar os arquivos dessa pasta. Use o mesmo acesso e as mesmas regras de somente leitura da primeira pasta. Me avise antes de publicar.`)}` },
    ],
  },
  {
    id: 'erros-mais-comuns',
    categoria: 'Parte 2 — Usuário',
    titulo: 'Erros mais comuns',
    descricao: 'No localhost e no Railway. Comece pelo passo 1, que serve para qualquer erro.',
    passos: [
      { titulo: 'Para qualquer erro, cole este texto', texto: `Copie, cole no Claude Code do jeito que está e responda às perguntas:
${cod(`
O sistema está com erro. Antes de mexer, me pergunte, uma coisa por vez:
1. O erro é no localhost ou no site publicado?
2. O que aparece na tela? (posso colar a mensagem ou um print)
3. O que eu estava fazendo quando apareceu?
Depois, veja os logs, me explique o motivo em português simples e diga se eu resolvo aqui ou se preciso falar com o administrador. Nunca mostre nem me peça senhas, e não publique sem eu autorizar.`)}
Os próximos passos explicam os erros mais frequentes.` },
      { titulo: 'Localhost: a página não abre', texto: `O sistema está desligado ou o link mudou de número. Cole no Claude Code:
${cod(`
Ligue o sistema no localhost, o site e o backend, e me passe o link.`)}` },
      { titulo: 'Localhost: a porta já está em uso', texto: `O sistema já está ligado em outra janela. Cole no Claude Code:
${cod(`
A porta do localhost já está em uso. Veja o que está usando e desligue só se for este mesmo sistema. Se for outro programa, use outra porta e me passe o link.`)}` },
      { titulo: 'Localhost: a tela abre, mas sem dados', texto: `O backend local está desligado ou falta um valor no arquivo .env. Se os dados vêm do SharePoint, é normal: eles só aparecem no sistema publicado. Se não vêm, cole no Claude Code:
${cod(`
No localhost, a tela abre sem dados. Confira se o backend está ligado e se falta algum valor no arquivo .env, sem mostrar o conteúdo. Se faltar, abra o arquivo no Bloco de Notas e me diga qual linha preencher.`)}` },
      { titulo: 'Mudei, mas o site publicado não mudou', texto: `A mudança está só no localhost. Siga o tópico No dia a dia: mudar, testar e publicar.` },
      { titulo: 'Unauthorized ou Invalid token', texto: `O token foi copiado incompleto, foi cancelado ou há outra variável de acesso do Railway no computador (RAILWAY_API_TOKEN). Cole no Claude Code:
${cod(`
O Railway recusou o token. Confira se RAILWAY_API_TOKEN está definida neste computador e atrapalhando. Depois, abra o arquivo .env.railway no Bloco de Notas para eu colar o token de novo, sem mostrar o valor na conversa, e espere eu responder pronto.`)}
Se continuar, peça um token novo ao administrador.` },
      { titulo: 'Serviço não encontrado', texto: `O nome em RAILWAY_SERVICO está diferente do que existe no Railway. Cole no Claude Code:
${cod(`
O Railway não encontrou o serviço. Me pergunte o nome do SERVIÇO que o administrador enviou e corrija só a linha RAILWAY_SERVICO do arquivo .env.railway, sem mostrar o token.`)}` },
      { titulo: 'A publicação termina, mas o endereço mostra erro (502)', texto: `O sistema não iniciou ou não está usando a porta da variável PORT. Cole no Claude Code:
${cod(`
A publicação terminou, mas o endereço do Railway mostra erro 502. Confira os logs, a porta da variável PORT e o comando de início. Me explique o motivo e espere eu autorizar antes de publicar de novo.`)}` },
      { titulo: 'Funciona no computador, mas não publicado', texto: `Quase sempre falta uma variável no Railway. Cole no Claude Code e confirme a lista com o administrador:
${cod(`
O sistema funciona no localhost, mas não publicado. Veja os logs e me passe a lista dos NOMES das variáveis que ele usa, sem os valores, para eu confirmar com o administrador se todas estão cadastradas no Railway.`)}` },
      { titulo: 'Os dados somem depois de publicar', texto: `O sistema está gravando em arquivo dentro do servidor, e isso se perde a cada publicação. Cole no Claude Code:
${cod(`
Os dados somem depois de publicar. Veja onde o sistema está gravando e me proponha um banco de dados. Antes de mudar, me explique e me pergunte o que precisar saber.`)}` },
      { titulo: 'SharePoint: falta uma variável SP_', texto: `Avise o administrador e informe o nome da variável que aparece no erro.` },
      { titulo: 'SharePoint: invalid_client ou unauthorized_client', texto: `O acesso precisa ser renovado. Avise o administrador.` },
      { titulo: 'SharePoint: 403 (accessDenied)', texto: `O sistema tentou abrir algo fora da pasta liberada ou alterar um arquivo, o que não é permitido. Se não for isso, avise o administrador.` },
      { titulo: 'SharePoint: 404 (itemNotFound)', texto: `O arquivo não existe ou mudou de nome. Confira o nome. Se a pasta foi excluída ou recriada, avise o administrador.` },
    ],
  },
]
