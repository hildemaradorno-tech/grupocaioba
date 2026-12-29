import React from 'react'

// Manual de operação (29/12/2026). Livre para todos (manuais não entram no grupo de acesso).
// Manter igual à tela e ao contrato em backend/services/entradaDocumentos/roberty.js (montarArgs e lerResposta).
const SECOES = [['fluxo', 'Como funciona'], ['colunas', 'Colunas do quadro'], ['conferencias', 'Conferências'], ['regras', 'Regras'], ['acoes', 'O que fazer em cada caso'], ['robo', 'Robô: modos e proteção'], ['contrato', 'Contrato do robô (técnico)']]
const Secao = ({ id, children }) => (
  <section id={id} className="bg-white border border-slate-200 rounded-xl p-5 scroll-mt-4">
    <h2 className="text-sm font-bold text-[#004080] mb-3">{SECOES.find(s => s[0] === id)[1]}</h2>
    <div className="space-y-2 text-[13px] text-slate-700 leading-relaxed">{children}</div>
  </section>
)
const Tabela = ({ cab, linhas }) => (
  <div className="overflow-x-auto"><table className="w-full text-[13px] border border-slate-200">
    <thead className="bg-slate-50"><tr>{cab.map(c => <th key={c} className="text-left px-3 py-2 font-semibold">{c}</th>)}</tr></thead>
    <tbody className="divide-y divide-slate-100">{linhas.map((l, i) => <tr key={i}>{l.map((c, j) => <td key={j} className={`px-3 py-2 align-top ${j ? '' : 'font-semibold whitespace-nowrap'}`}>{c}</td>)}</tr>)}</tbody>
  </table></div>
)
const Cod = ({ children }) => <pre className="bg-slate-900 text-slate-100 text-xs rounded-lg p-3 overflow-x-auto">{children}</pre>

export default function EntradaDocumentosManual() {
  return (
    <div className="min-h-full bg-slate-100 p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-4">
        <div><h1 className="text-lg font-bold text-slate-900">Manual: Lançamento de Entrada de Documentos</h1><p className="text-[13px] text-slate-600">Controle de Processos › Lançamento de Entrada de Documentos</p></div>
        <nav className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">{SECOES.map(([id, l]) => <a key={id} href={`#${id}`} className="text-[#004080] underline">{l}</a>)}</nav>
        <Secao id="fluxo">
          <ol className="list-decimal pl-5 space-y-1">
            <li>O robô da Pégasus salva os XMLs (NF-e, CT-e e NFS-e) no SharePoint.</li>
            <li>O portal lê os arquivos novos de hora em hora, ou quando alguém clica em <b>Atualizar</b>. Cada leitura traz até 400 arquivos; se houver mais, o resto entra na leitura seguinte.</li>
            <li>Cada documento é conferido. A empresa sai do CNPJ do destinatário (no frete e no serviço, do tomador), e o sistema sai do cadastro de Empresas.</li>
            <li>Passou em tudo: vai sozinho para a <b>Fila do robô</b>. Não passou: para em <b>Divergência</b>, com o motivo no card.</li>
            <li>O robô lança no Dealer.net ou no MicroWork e devolve o número do lançamento.</li>
          </ol>
          <p>Só entram documentos emitidos a partir da data inicial definida na engrenagem.</p>
        </Secao>
        <Secao id="colunas"><Tabela cab={['Coluna', 'Significado']} linhas={[
          ['Recebido', 'XML lido, aguardando conferência.'], ['Divergência', 'Precisa de uma pessoa. É conferido de novo sozinho a cada leitura e quando uma regra muda.'], ['Fila do robô', 'Conciliado. Espera a vez: o robô faz um documento por vez em cada sistema.'],
          ['Lançando', 'O robô está trabalhando no documento.'], ['Lançado', 'Lançado pelo robô, marcado à mão ou já estava no sistema. Mostra os últimos 7 dias; para ver mais, use a busca ou as datas.'], ['Erro no lançamento', 'O robô não concluiu ou não confirmou. Confira no sistema antes de reenviar.']]} />
          <p>Os cards não são arrastados. Clique no card para ver os detalhes e os botões.</p></Secao>
        <Secao id="conferencias"><Tabela cab={['Conferência', 'O que verifica']} linhas={[
          ['Regra cadastrada', 'Se existe uma regra para o documento e se todos os itens levam ao mesmo lançamento.'], ['Validação fiscal', 'Documento autorizado, chave válida, valores fechando, e se não é uma nota de entrada do próprio fornecedor.'],
          ['Já lançada no sistema', 'Procura o fornecedor, o número e a série nas entradas do Dealer.net (relatório RFS026). Na NFS-e compara também o valor. Se achar, o card vai para Lançado.'], ['Pedido de compra', 'Mostra o pedido que veio no XML. Ainda não há relatório de pedidos para comparar.'], ['Condições extras', 'As que forem criadas na engrenagem.']]} />
          <p><b>Sem fonte</b> significa que falta o relatório para comparar ou que ele está há mais de 4 dias sem atualizar. Hoje isso acontece com todos os documentos do MicroWork na conferência "Já lançada no sistema". Por segurança, eles param em Divergência até o relatório existir.</p>
          <p>O portal não consulta a SEFAZ: uma nota cancelada depois de baixada não aparece como cancelada.</p></Secao>
        <Secao id="regras">
          <p>Na aba <b>Regras</b>, cadastre pelo <b>CNPJ do fornecedor</b> e pela empresa, com um ou mais <b>centros de resultado</b>. Com mais de um, informe o percentual de cada um: a soma precisa fechar em 100%. O robô recebe o percentual e o valor de cada centro.</p>
          <p>A regra também pode ter natureza, departamento, conta, classificação e outras condições (tipo, CFOP, NCM, CST, chassi).</p>
          <p><b>As regras se completam.</b> O campo que a regra do CNPJ deixar em branco vem de uma regra mais geral que também sirva. Exemplo: a regra do CNPJ diz os centros, e uma regra "NFS-e da Caiobá Motos" diz a natureza de todos os serviços. Se nenhuma tiver a natureza, o documento fica em Divergência.</p>
          <p><b>Importar planilha</b> lê a "Fornecedores x Centro de Resultado" (uma aba por empresa, com a sigla no nome) e mostra uma prévia antes de gravar. Fornecedor com um centro só e sem alerta já vale. Com vários centros ou com alerta, entra <b>A revisar</b>: o percentual da planilha é a quantidade de itens já lançados, não um rateio definido. Abra a regra, acerte os percentuais, marque "Revisei esta regra" e salve. Importar de novo só acrescenta CNPJ que ainda não tem regra na empresa.</p>
          <p>O CFOP da regra é o que vem no XML, de saída do fornecedor (5102, 6102), e não o de entrada (1102, 2102).</p>
          <p>Se mais de uma regra servir, vale a mais específica (fornecedor, depois NCM, CFOP, chassi, tipo e empresa). Se empatarem com informações diferentes, o documento vai para Divergência.</p>
          <p><b>Sugestões do Dealer.net</b> propõe regras para fornecedores lançados quase sempre com a mesma natureza. Nada é criado sem você marcar.</p></Secao>
        <Secao id="acoes"><Tabela cab={['Situação', 'O que fazer']} linhas={[
          ['Sem regra', 'Crie a regra. Os documentos parados são conferidos de novo sozinhos.'], ['Caso único', 'Use Liberar com divergência, com o motivo e a natureza. Mesmo liberado, um documento já lançado não vai ao robô.'], ['Empresa não identificada', 'Corrija o CNPJ ou o Sistema (DMS) no cadastro de Empresas.'],
          ['Lançado à mão', 'Use Marcar como lançado e informe o número do lançamento.'], ['Não deve ser lançado', 'Use Ignorar, com o motivo. Dá para restaurar em Ver ignorados.'], ['Erro no lançamento', 'Procure o documento no sistema. Se foi lançado, marque como lançado. Se não foi, use Reenviar ao robô.']]} /></Secao>
        <Secao id="robo">
          <Tabela cab={['Modo', 'O que acontece']} linhas={[['Desligado', 'Nada é enviado; os conciliados esperam na fila.'], ['Teste', 'Só vai o documento em que alguém clicar em Enviar ao robô.'], ['Automático', 'Todo documento da fila é enviado, sem aprovação.']]} />
          <p>Para não lançar em dobro: o documento é conferido outra vez na hora do envio, só um envio fica aberto por sistema e o portal nunca reenvia sozinho quando há dúvida se o robô lançou.</p></Secao>
        <Secao id="contrato">
          <p>O portal chama o webhook do robô na Roberty (POST /webhook/robot/request/robotKey) com estes argumentos:</p>
          <Cod>{`{ "args": {
  "documento_id": "uuid do portal",
  "sistema": "Dealer.net" ou "MicroWork Cloud",
  "empresa_cnpj": "18482907000108",
  "tipo": "NFE", "CTE" ou "NFSE",
  "chave": "44 posições (50 na NFS-e)",
  "numero": "1399056", "serie": "1",
  "emitente_cnpj": "13114506000173", "emitente_nome": "...",
  "valor_total": 54396.37, "data_emissao": "2026-12-29",
  "caminho_xml": "/Banco de Dados - Dattos/XML - Arquivos Pégasus/...",
  "natureza_operacao": "1-COMPRA DE PEÇAS FORA DO ESTADO",
  "departamento": "ADMINISTRATIVO", "conta": "", "classificacao": "",
  "centros_resultado": [
    { "codigo": "88", "centro": "SOFTWARES", "percentual": 60, "valor": 32637.82 },
    { "codigo": "106", "centro": "SERVIÇOS DE TERCEIROS - PJ", "percentual": 40, "valor": 21758.55 }
  ]
} }`}</Cod>
          <p>A soma dos valores em centros_resultado é sempre igual a valor_total. A lista vem vazia se a regra não tiver centro, e o código vem vazio quando o centro não tem código no cadastro.</p>
          <p>Antes de lançar, o robô deve procurar o documento no sistema. No fim, a ação "Responder Webhook" devolve:</p>
          <Cod>{`{ "resultado": "LANCADO", "JA_LANCADA" ou "ERRO",
  "numero_lancamento": "180407",
  "mensagem": "texto para a pessoa ler no card" }`}</Cod>
          <p>Sem resposta nesse formato, com a execução interrompida ou passando do tempo máximo, o documento vai para Erro no lançamento.</p></Secao>
      </div>
    </div>
  )
}
