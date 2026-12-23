// Conteúdo do manual Integração SharePoint (18/12/2026): estático, fica aqui no código e não no banco.
// Para mudar o texto, editar este arquivo e publicar. Nunca colocar senhas ou códigos reais de acesso aqui.
import inicioAzure from '../../assets/manuais/azure/01-inicio.webp'
import novoRegistro from '../../assets/manuais/azure/02-novo-registro.webp'
import registrarApp from '../../assets/manuais/azure/03-registrar.webp'
import visaoGeral from '../../assets/manuais/azure/04-visao-geral.webp'
import gerenciar from '../../assets/manuais/azure/05-gerenciar.webp'
import addPermissao from '../../assets/manuais/azure/06-adicionar-permissao.webp'
import msGraph from '../../assets/manuais/azure/07-microsoft-graph.webp'
import tipoPermissao from '../../assets/manuais/azure/08-tipo-permissao.webp'
import pesquisarPermissao from '../../assets/manuais/azure/09-pesquisar-permissao.webp'
import marcarPermissao from '../../assets/manuais/azure/10-marcar-permissao.webp'
import consentimento from '../../assets/manuais/azure/11-consentimento.webp'
import concedido from '../../assets/manuais/azure/12-concedido.webp'
import menuSegredos from '../../assets/manuais/azure/13-menu-segredos.webp'
import novoSegredo from '../../assets/manuais/azure/14-novo-segredo.webp'
import criarSegredo from '../../assets/manuais/azure/15-criar-segredo.webp'
import copiarValor from '../../assets/manuais/azure/16-copiar-valor.webp'
import biblioteca from '../../assets/manuais/azure/17-biblioteca.webp'
import pastaAberta from '../../assets/manuais/azure/18-pasta.webp'
import comandoBiblioteca from '../../assets/manuais/azure/20-comando-biblioteca.webp'
import semConta from '../../assets/manuais/azure/21-erro-400.webp'
import contaConectada from '../../assets/manuais/azure/22-conta-conectada.webp'
import abrirResultado from '../../assets/manuais/azure/23-abrir-resultado.webp'
import resultadoBiblioteca from '../../assets/manuais/azure/24-resultado-biblioteca.webp'
import comandoPasta from '../../assets/manuais/azure/25-comando-pasta.webp'
import resultadoPasta from '../../assets/manuais/azure/26-abrir-resultado-pasta.webp'
import codigoPasta from '../../assets/manuais/azure/27-resultado-pasta.webp'
import comandoLiberar from '../../assets/manuais/azure/28-comando-liberar.webp'
import requestBody from '../../assets/manuais/azure/29-request-body.webp'
import liberado from '../../assets/manuais/azure/30-liberado.webp'
import permissionId from '../../assets/manuais/azure/31-permission-id.webp'

const cod = (t) => '```\n' + t.trim() + '\n```' // bloco de código (ver textoManual.jsx)

export const SHAREPOINT_AZURE = [
  {
    id: "como-funciona-a-liberacao-por-pasta",
    categoria: "1. Entender",
    titulo: "Como funciona a liberação por pasta",
    descricao: "A liberação tem duas partes, e as duas são obrigatórias.",
    passos: [
      { titulo: "No Azure: criar o acesso do sistema", texto: `Um registro de aplicativo com a permissão Files.SelectedOperations.Selected. Sozinha, ela não abre nenhuma pasta.` },
      { titulo: "No SharePoint: dizer qual pasta", texto: `Uma chamada no Graph Explorer liga esse aplicativo à pasta, somente como leitura. O portal do Azure não tem tela para escolher a pasta.` },
      { titulo: "Regras importantes", texto: `• Crie um aplicativo para cada sistema ou fornecedor. Assim dá para retirar um sem afetar os outros.
• Nunca envie as credenciais do aplicativo do Portal: ele enxerga todos os arquivos.
• Não use Files.Read.All, Files.ReadWrite.All, Sites.Read.All nem Sites.ReadWrite.All: elas liberam tudo, não só a pasta.` },
    ],
  },
  {
    id: "criar-o-aplicativo-e-a-senha",
    categoria: "2. No Azure",
    titulo: "Criar o aplicativo e a senha",
    descricao: "Em portal.azure.com. Os nomes dos menus podem mudar um pouco conforme a versão do portal.",
    passos: [
      { titulo: "Abrir Registros de aplicativo", texto: `Na página inicial do Azure, em Serviços do Azure, clique em Registros de aplicativo.
Para ir direto: [Abrir Registros de aplicativo no Azure](https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade)`, imagens: [inicioAzure] },
      { titulo: "Clicar em Novo registro", texto: `Na tela Registros de aplicativo, clique em + Novo registro, no alto à esquerda.
Não altere nem exclua os aplicativos que já estão na lista.`, imagens: [novoRegistro] },
      { titulo: "Registrar o aplicativo", texto: `Na tela Registrar um aplicativo, preencha:
• Nome: use um padrão, por exemplo API-NOMEDOSISTEMA.
• Tipos de conta com suporte: Somente locatário único (já vem marcado).
• URI de redirecionamento e Service management reference: deixe em branco.
Clique em Registrar.`, imagens: [registrarApp] },
      { titulo: "Anotar os dois códigos", texto: `Depois de registrar, abre a Visão geral do aplicativo. Copie a ficha abaixo, cole no Bloco de Notas e preencha depois do sinal de igual, sem espaços:
${cod(`
SISTEMA:
PASTA LIBERADA:

SP_TENANT_ID=
SP_CLIENT_ID=
SP_CLIENT_SECRET=
SP_DRIVE_ID=
SP_FOLDER_ID=

PERMISSION_ID:`)}
Agora preencha só estes dois, que estão em Fundamentos:
• ID do diretório (locatário) = SP_TENANT_ID
• ID do aplicativo (cliente) = SP_CLIENT_ID
O ID do Objeto não é usado. Os outros campos você preenche nos próximos passos.
Quando terminar, apague o valor da SP_CLIENT_SECRET do Bloco de Notas: a senha fica só no cofre de senhas e no Railway.`, imagens: [visaoGeral] },
      { titulo: "Abrir Permissões de APIs", texto: `Na mesma tela, no menu da esquerda, clique em Gerenciar. Na lista que abrir logo abaixo, clique em Permissões de APIs.`, imagens: [gerenciar] },
      { titulo: "Clicar em Adicionar uma permissão", texto: `Em Permissões configuradas, clique em + Adicionar uma permissão.
A permissão User.Read já vem em todo aplicativo novo e não dá acesso à pasta. Pode deixar.`, imagens: [addPermissao] },
      { titulo: "Escolher Microsoft Graph", texto: `No painel Solicitar permissões de API, que abre à direita, fique na aba APIs da Microsoft e clique em Microsoft Graph.`, imagens: [msGraph] },
      { titulo: "Escolher Permissões de aplicativo", texto: `Clique em Permissões de aplicativo. Não use Permissões delegadas.`, imagens: [tipoPermissao] },
      { titulo: "Pesquisar a permissão", texto: `Em Selecionar permissões, cole este nome no campo de pesquisa:
${cod(`
Files.SelectedOperations.Selected`)}`, imagens: [pesquisarPermissao] },
      { titulo: "Marcar e adicionar", texto: `Abra o grupo Files, marque somente Files.SelectedOperations.Selected e clique em Adicionar permissões, no fim do painel.`, imagens: [marcarPermissao] },
      { titulo: "Dar o consentimento", texto: `A permissão aparece na lista com o status Não concedido. Clique em Conceder consentimento do administrador e confirme em Sim.
O status precisa ficar verde, Concedido, como na segunda imagem.`, imagens: [consentimento, concedido] },
      { titulo: "Abrir Certificados e segredos", texto: `No menu da esquerda, em Gerenciar, clique em Certificados e segredos.`, imagens: [menuSegredos] },
      { titulo: "Clicar em Novo segredo do cliente", texto: `Na aba Segredos do cliente, clique em + Novo segredo do cliente.`, imagens: [novoSegredo] },
      { titulo: "Criar a senha", texto: `No painel Adicionar um segredo de cliente, preencha:
• Descrição: onde a senha vai ser usada, por exemplo Railway nome-do-sistema.
• Expira em: 365 dias (12 meses). O padrão é 180 dias (6 meses). Quando vence, o sistema para de ler a pasta.
Clique em Adicionar.`, imagens: [criarSegredo] },
      { titulo: "Copiar a senha na hora", texto: `Na coluna Valor, clique no ícone de copiar e cole na SP_CLIENT_SECRET da ficha. Ela não aparece de novo depois.
Não copie a coluna ID secreto: ela não é a senha.
Guarde também no cofre de senhas, com a data da coluna Expira em. Nunca envie print desta tela.
Se a senha vazar ou se perder, crie outra e exclua a antiga na lixeira.`, imagens: [copiarValor] },
    ],
  },
  {
    id: "descobrir-o-drive-id-e-o-folder-id",
    categoria: "3. Na pasta",
    titulo: "Encontrar a pasta e os seus códigos",
    descricao: "Aqui você só consulta: nada é alterado nem liberado. No final, a ficha fica com o SP_DRIVE_ID e o SP_FOLDER_ID.",
    passos: [
      { titulo: "Abrir a biblioteca no SharePoint", texto: `Abra o site e clique na biblioteca onde está a pasta (neste exemplo, Banco de Dados). Depois clique na pasta que vai ser liberada.
Escolha uma pasta que tenha só o que o sistema pode ver: ele vai ler tudo o que estiver dentro dela, inclusive as subpastas.`, imagens: [biblioteca] },
      { titulo: "Copiar o endereço da pasta", texto: `Com a pasta aberta, copie o endereço da barra do navegador e cole na ficha. Ele tem este formato:
${cod(`
https://DOMINIO.sharepoint.com/sites/NOME_DO_SITE/BIBLIOTECA/Forms/AllItems.aspx?id=%2Fsites%2FNOME_DO_SITE%2FBIBLIOTECA%2FNOME_DA_PASTA&viewid=...`)}
Você vai usar o NOME_DA_PASTA em um dos próximos passos.`, imagens: [pastaAberta] },
      { titulo: "Abrir o Graph Explorer e entrar na conta", texto: `[Abrir o Graph Explorer](https://developer.microsoft.com/graph/graph-explorer)
Enquanto aparecer Tenant: Sample, você ainda não entrou. Clique no ícone de pessoa, no alto à direita, e entre com a mesma conta que usou no Azure.`, imagens: [semConta] },
      { titulo: "Conferir se entrou", texto: `No lugar de Sample aparece a sua empresa, e o ícone fica com um sinal verde.
Nunca mostre nem envie o conteúdo da aba Access token.`, imagens: [contaConectada] },
      { titulo: "Buscar a biblioteca", texto: `Para o site do Banco de Dados (Grupo Caiobá - BD), o comando já está pronto. Deixe o método em GET, copie o comando, cole no campo de endereço e clique em Run query:
${cod(`
https://graph.microsoft.com/v1.0/sites/caiobatruckscombr.sharepoint.com:/sites/grupocaiobabd:/drives?$select=id,name,webUrl`)}
Não cole ali o endereço da pasta: o campo só aceita comandos que começam com https://graph.microsoft.com.
O aviso No resource was found matching this query, abaixo do campo, é normal: pode continuar.
Se a pasta for de outro site, troque grupocaiobabd pelo nome que aparece no endereço da pasta, logo depois de /sites/.`, imagens: [comandoBiblioteca] },
      { titulo: "Abrir o resultado", texto: `A barra verde OK - 200 mostra que deu certo. Clique no ícone do quadrado com setas, à direita, para abrir o resultado inteiro.`, imagens: [abrirResultado] },
      { titulo: "Copiar o código da biblioteca (SP_DRIVE_ID)", texto: `Cada biblioteca aparece em um bloco. Ache o que tem o name Banco de Dados e o webUrl terminando em /BD.
Copie o id desse mesmo bloco, sem as aspas (começa com b!), e cole na SP_DRIVE_ID da ficha. O começo dos códigos é igual nas duas bibliotecas, então confira se pegou o bloco certo.
Para sair da janela, clique fora dela, na parte escura da tela.`, imagens: [resultadoBiblioteca] },
      { titulo: "Descobrir o NOME_DA_PASTA no endereço", texto: `No endereço da pasta que você copiou, pegue só o trecho que fica depois de BD%2F e antes de &viewid. Por exemplo, neste endereço:
${cod(`
https://.../BD/Forms/AllItems.aspx?id=%2Fsites%2Fgrupocaiobabd%2FBD%2FMinha%20Pasta%20%2D%20Vendas&viewid=72a18f72...`)}
o nome da pasta é:
${cod(`
Minha%20Pasta%20%2D%20Vendas`)}
Copie do jeito que está, com os códigos: %20 é espaço e %2D é traço. Não copie BD%2F, &viewid nem o que vem depois. Cuidado com o F do %2F: ele não faz parte do nome. O certo é root:/Minha%20Pasta, e não root:/FMinha%20Pasta.
Se aparecer %2F no meio do trecho, é uma subpasta: troque cada %2F por uma barra. Exemplo: Pasta%2FSubpasta vira Pasta/Subpasta.` },
      { titulo: "Buscar a pasta", texto: `Cole este comando no Graph Explorer:
${cod(`
https://graph.microsoft.com/v1.0/drives/DRIVE_ID/root:/NOME_DA_PASTA?$select=id,name,folder,webUrl`)}
Troque as duas palavras marcadas na imagem, sem aspas nem espaços, e clique em Run query:
• DRIVE_ID: o código da SP_DRIVE_ID que está na ficha.
• NOME_DA_PASTA: o trecho que você copiou no passo anterior.`, imagens: [comandoPasta] },
      { titulo: "Copiar o código da pasta (SP_FOLDER_ID)", texto: `Com a barra verde OK - 200, clique no quadrado com setas para abrir o resultado.
Confira se o name é o da pasta certa. Copie o valor da linha "id", sem as aspas (costuma começar com 01), para a SP_FOLDER_ID da ficha. Não copie as linhas @odata.context nem @odata.etag.
Atenção: copie o código INTEIRO, até o último caractere. Ele é longo (mais de 30 caracteres) e cada pasta tem o seu, com tamanho e final diferentes. Se ficar faltando o final, a liberação dá itemNotFound. Depois de colar, confira se o fim do código na ficha é igual ao fim do código na janela.
Para sair da janela, clique fora dela, na parte escura da tela.`, imagens: [resultadoPasta, codigoPasta] },
      { titulo: "Se der erro", texto: `• 400 (Bad Request): confira se você entrou na conta. Se aparecer Tenant: Sample, entre e execute o comando de novo.
• 404 (itemNotFound): confira o DRIVE_ID e o NOME_DA_PASTA que você trocou no comando. O erro mais comum é sobrar um F antes do nome da pasta. Na liberação (POST), o mais comum é o FOLDER_ID colado incompleto, sem os últimos caracteres: copie de novo o código inteiro.
• 401 ou 403: abra a aba Modify Permissions, dê o consentimento para Sites.Read.All e clique em Run query de novo.` },
    ],
  },
  {
    id: "liberar-a-pasta-para-o-aplicativo",
    categoria: "3. Na pasta",
    titulo: "Liberar a pasta para o aplicativo",
    descricao: "É este passo que dá o acesso, e somente a esta pasta.",
    passos: [
      { titulo: "Preparar o comando", texto: `Troque o método de GET para POST. Cole este endereço no campo e troque DRIVE_ID e FOLDER_ID pelos códigos da ficha:
${cod(`
https://graph.microsoft.com/v1.0/drives/DRIVE_ID/items/FOLDER_ID/permissions`)}
Cuidado: o FOLDER_ID precisa estar COMPLETO. Se faltar o final (o código aparece cortado, sem os últimos caracteres), a resposta é itemNotFound. Antes de clicar, leia o fim do endereço e compare com a ficha.
Não clique ainda em Run query: falta o texto do próximo passo.`, imagens: [comandoLiberar] },
      { titulo: "Preencher o Request Body", texto: `1. Clique na área escura grande, abaixo de Request Body.
2. Cole este texto:
${cod(`
{
  "grantedToV2": {
    "application": {
      "id": "CLIENT_ID"
    }
  },
  "roles": ["read"]
}`)}
3. Troque CLIENT_ID pelo código da SP_CLIENT_ID que está na ficha, mantendo as aspas.
4. Em roles, deixe só read (somente leitura). Não use write, owner nem fullcontrol: eles permitem alterar e excluir arquivos.`, imagens: [requestBody] },
      { titulo: "Liberar a pasta", texto: `Confira se o método está em POST, se a pasta é a certa e se o texto está preenchido. Então clique em Run query: é esse clique que libera a pasta.
A barra verde Created - 201 mostra que deu certo. Não clique de novo.
Se der 403, a sua conta ainda não foi autorizada: clique no ícone da conta › Consent to permissions, pesquise Sites.FullControl.All e clique em Consent.`, imagens: [liberado] },
      { titulo: "Guardar o PERMISSION_ID", texto: `Abra o resultado no quadrado com setas. Copie o primeiro id, que é bem longo, sem as aspas, para a linha PERMISSION_ID da ficha. Ele é usado se um dia você precisar retirar o acesso.
Os outros id, mais abaixo, são o CLIENT_ID do aplicativo: não copie. Confira também se em roles aparece só read.
Para sair da janela, clique fora dela, na parte escura da tela.`, imagens: [permissionId] },
      { titulo: "Atenção à herança de permissões", texto: `Ao liberar, a pasta deixa de herdar as permissões do site. Mudanças futuras nas permissões do site podem não chegar a ela, então confira os acessos das pessoas nessa pasta quando mudar o site.` },
      { titulo: "Observação: se for cadastrar no Railway", texto: `A pasta já está liberada. Para o sistema do usuário usar esse acesso, siga o manual do Railway:
[Abrir o manual Integração Deploy Railway › Cadastrar as variáveis](/suporte/manual-railway?topico=cadastrar-as-variaveis)

Informações da ficha que devem ser cadastradas lá:
• SP_TENANT_ID: ID do diretório (locatário).
• SP_CLIENT_ID: ID do aplicativo (cliente).
• SP_CLIENT_SECRET: a senha, copiada da coluna Valor. Use o Seal nela.
• SP_DRIVE_ID: código da biblioteca.
• SP_FOLDER_ID: código da pasta liberada.
Cadastre também a porta, PORT=8080, se ela ainda não estiver lá.
O PERMISSION_ID não vai para o Railway: fica só na ficha, para retirar o acesso um dia.

Depois de cadastrar, siga o próximo tópico deste manual:
[O que informar ao usuário](/suporte/manual-sharepoint-azure?topico=o-que-informar-ao-usuario)` },
    ],
  },
  {
    id: "o-que-informar-ao-usuario",
    categoria: "3. Na pasta",
    titulo: "O que informar ao usuário",
    descricao: "Depois de liberar a pasta e cadastrar as variáveis no Railway. Nenhuma senha ou código do SharePoint é passado a ele.",
    passos: [
      { titulo: "Preencher as informações", texto: `Copie, preencha e deixe pronto para o usuário:
${cod(`
A pasta do SharePoint está liberada para o seu sistema.

PASTA LIBERADA:
ARQUIVOS DA PASTA: todos, inclusive os das subpastas
TIPO DE ACESSO: somente leitura`)}
• PASTA LIBERADA: só o nome da pasta. Não precisa do endereço.
• ARQUIVOS DA PASTA: já vem preenchido, porque a liberação vale sempre para a pasta inteira, inclusive para os arquivos incluídos depois.` },
      { titulo: "Como informar", texto: `• Backend: para ler a pasta, o sistema do usuário precisa ter um, por exemplo no Railway. É nele que ficam a senha e os códigos do SharePoint.
• Só o site (frontend) não consegue ler a pasta com segurança.
• Sistemas da empresa: o acesso é liberado direto no Railway. O administrador cadastra as variáveis lá, e o usuário não recebe nenhuma senha do SharePoint.
• O que entregar: a ficha e a Parte 2 do manual do Railway, pelo login no portal ou em PDF.
• O que ele faz com a pasta: está na Parte 2, no tópico Ler a pasta do SharePoint.` },
      { titulo: "O que não informar", texto: `• O valor da SP_CLIENT_SECRET, que é a senha.
• Os valores das outras variáveis SP_ e o PERMISSION_ID.
• Qualquer acesso ao Azure ou ao Graph Explorer.
O sistema publicado usa esses valores direto do Railway, e o usuário não precisa deles. Antes de entregar o RAILWAY_TOKEN, confira se a SP_CLIENT_SECRET está com o Seal: sem ele, quem tem o token pode conseguir ver a senha.` },
    ],
  },
  {
    id: "conferir-alterar-ou-retirar-o-acesso",
    categoria: "4. Manter",
    titulo: "Conferir, trocar ou retirar o acesso",
    descricao: "No Graph Explorer, com a sua conta de administrador.",
    passos: [
      { titulo: "Ver quem tem acesso à pasta", texto: `${cod(`
GET https://graph.microsoft.com/v1.0/drives/DRIVE_ID/items/FOLDER_ID/permissions`)}
Os aplicativos aparecem em grantedToV2 › application. O id de cada item é o PERMISSION_ID.` },
      { titulo: "Retirar o acesso à pasta", texto: `${cod(`
DELETE https://graph.microsoft.com/v1.0/drives/DRIVE_ID/items/FOLDER_ID/permissions/PERMISSION_ID`)}
Confira antes se o id é o do aplicativo certo: a mesma lista traz as permissões das pessoas. O retorno esperado é 204.` },
      { titulo: "Liberar mais uma pasta", texto: `Se a pasta nova estiver dentro da que já foi liberada, não precisa fazer nada: o sistema já consegue ler.
Se estiver fora, use o mesmo aplicativo e a mesma senha:
1. Descubra o FOLDER_ID da pasta nova e faça a liberação dela, como na primeira.
2. No Railway do usuário, cadastre o código em uma variável nova, SP_FOLDER_ID_2 (depois SP_FOLDER_ID_3 e assim por diante), e clique em Deploy. Se a pasta for de outra biblioteca, cadastre também SP_DRIVE_ID_2.
3. Informe ao usuário o nome da pasta e o da variável nova. O que ele deve fazer está no manual do Railway, Parte 2, tópico Ler a pasta do SharePoint.` },
      { titulo: "Trocar a pasta", texto: `Retire a liberação atual e faça outra na nova pasta. No Railway do usuário, troque só a SP_FOLDER_ID (e a SP_DRIVE_ID, se a biblioteca mudar) e clique em Deploy.` },
      { titulo: "Encerrar de vez", texto: `Retire o acesso à pasta e exclua o aplicativo em Registros de aplicativo.
Em caso de vazamento, faça primeiro a retirada da pasta: excluir só a senha impede novos tokens, mas um token já emitido ainda vale até vencer (cerca de 1 hora).` },
    ],
  },
  {
    id: "renovar-a-senha",
    categoria: "4. Manter",
    titulo: "Renovar a senha",
    descricao: "Faça antes do vencimento, para a integração não parar.",
    passos: [
      { titulo: "Criar a nova", texto: `Certificados e segredos › Novo segredo do cliente. A antiga continua funcionando, pois o aplicativo aceita mais de uma.` },
      { titulo: "Trocar no Railway", texto: `No projeto do usuário, abra Variables, troque o valor da SP_CLIENT_SECRET, clique em Deploy e use o Seal. Confira se o sistema continua lendo a pasta.` },
      { titulo: "Excluir a antiga", texto: `Só depois de conferir que o sistema está funcionando. A liberação da pasta não muda.` },
    ],
  },
  {
    id: "erros-mais-comuns",
    categoria: "5. Problemas",
    titulo: "Erros mais comuns",
    descricao: "Peça ao usuário a mensagem de erro que o Claude Code mostrou.",
    passos: [
      { titulo: "Falta uma variável SP_", texto: `Confira no Railway se as cinco variáveis estão no serviço certo, com o nome exato, e clique em Deploy.` },
      { titulo: "invalid_client ou unauthorized_client", texto: `A senha venceu ou algum código foi cadastrado errado. Confira SP_TENANT_ID e SP_CLIENT_ID e, se precisar, renove a senha. Em SP_CLIENT_SECRET vai a coluna Valor, e não o ID secreto.` },
      { titulo: "403 (accessDenied)", texto: `A pasta não foi liberada para esse aplicativo ou falta o consentimento no Azure. Confira em Ver quem tem acesso à pasta. Também acontece quando o sistema tenta abrir algo fora da pasta ou alterar um arquivo.` },
      { titulo: "404 (itemNotFound)", texto: `O arquivo mudou de nome ou a pasta foi excluída ou recriada. Se a pasta foi recriada, libere de novo e troque a SP_FOLDER_ID no Railway.` },
      { titulo: "429 ou 503", texto: `O sistema está consultando demais em pouco tempo. Peça ao usuário para diminuir a frequência.` },
      { titulo: "No computador do usuário não lê a pasta", texto: `É esperado. As senhas ficam só no Railway, então a leitura funciona depois de publicado.` },
    ],
  },
]
