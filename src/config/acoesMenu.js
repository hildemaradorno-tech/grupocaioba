export const ACOES_POR_MENU = [
  {
    menuPath: 'projetos',
    acoes: [
      { value: 'criar',            label: 'Criar Novo Projeto' },
      { value: 'editar',           label: 'Editar Projeto' },
      { value: 'excluir',          label: 'Excluir Projeto' },
      { value: 'duplicar',         label: 'Duplicar Projeto' },
      { value: 'concluir_projeto', label: 'Concluir Projeto' },
      { value: 'alterar_status',        label: 'Alterar Status do Projeto' },
      { value: 'criar_tarefa',          label: 'Criar Tarefa' },
      { value: 'alterar_status_tarefa', label: 'Alterar Status da Tarefa' },
      { value: 'editar_tarefa',         label: 'Editar Tarefa' },
      { value: 'excluir_tarefa',   label: 'Excluir Tarefa' },
      { value: 'mover_tarefa',     label: 'Mover Tarefa para Outro Projeto' },
      { value: 'copiar_tarefa',    label: 'Copiar Tarefa para Outro Projeto' },
      { value: 'duplicar_tarefa',  label: 'Duplicar Tarefa' },
      { value: 'resetar_tarefa',   label: 'Resetar Tarefas (zerar status/datas/progresso)' },
      { value: 'iniciar_tarefa',   label: 'Iniciar Tarefa (→ Em Andamento)' },
      { value: 'concluir_tarefa',  label: 'Concluir Tarefa (→ Concluído)' },
      { value: 'deliberacao',      label: 'Criar / Editar Comentários' },
      { value: 'excluir_comentario', label: 'Excluir Comentários' },
      { value: 'iniciar_fase',          label: 'Iniciar Fase do Projeto' },
      { value: 'enviar_manifestacao',   label: 'Enviar Manifestação / De Acordo' },
      { value: 'ver_todos_projetos',    label: 'Ver Todos os Projetos (ignora filtro de departamento)' },
    ],
  },
  {
    menuPath: 'projetos/manifestacoes',
    acoes: [
      { value: 'responder_manifestacao',   label: 'Responder / Aprovar Manifestação' },
      { value: 'encerrar_periodo',         label: 'Encerrar Período de Manifestação' },
      { value: 'gerenciar_participantes',  label: 'Gerenciar Participantes (Adicionar / Remover)' },
    ],
  },
  // Pasta SharePoint (10/12/2026): sem as ações, só vê a lista da pasta liberada. Conferidas também no backend
  {
    menuPath: 'governanca/arquivos-sharepoint',
    acoes: [
      { value: 'navegar',           label: 'Abrir Subpastas (sem isto, só a pasta liberada)' },
      { value: 'baixar',            label: 'Baixar Arquivos' },
      { value: 'inserir',           label: 'Inserir Arquivos (botão e arrastar)' },
      { value: 'substituir',        label: 'Substituir Arquivos (mantém o nome; versão anterior no SharePoint)' },
      { value: 'editar',            label: 'Editar (Renomear) Arquivos' },
      { value: 'excluir',           label: 'Excluir Arquivos (vai para a lixeira do SharePoint)' },
      { value: 'criar_pasta',       label: 'Criar Pasta' },
      { value: 'excluir_pasta',     label: 'Excluir Pasta (só pasta vazia; vai para a lixeira do SharePoint)' },
      { value: 'mover',             label: 'Mover Arquivos e Pastas (só dentro da pasta liberada)' },
      { value: 'configurar_pastas', label: 'Configurar Pastas (quais aparecem e para quais grupos)' },
    ],
  },
  // Lançamento de Entrada de Documentos (29/12/2026): conferidas no backend (routes/entradaDocumentos.js). Manual: livre.
  {
    menuPath: 'entrada-documentos',
    acoes: [
      { value: 'atualizar',           label: 'Atualizar — ler os XMLs da Pégasus agora' },
      { value: 'conferir',            label: 'Documento › Conferir de Novo' },
      { value: 'liberar_divergencia', label: 'Documento › Liberar com Divergência' },
      { value: 'reenviar',            label: 'Documento › Enviar / Reenviar ao Robô' },
      { value: 'marcar_lancado',      label: 'Documento › Marcar como Lançado Manualmente' },
      { value: 'ignorar',             label: 'Documento › Ignorar e Restaurar' },
      { value: 'criar_regra',         label: 'Regras › Criar Regra (e Sugestões)' },
      { value: 'importar_regras',     label: 'Regras › Importar Planilha (fornecedor x centro)' },
      { value: 'editar_regra',        label: 'Regras › Editar Regra' },
      { value: 'excluir_regra',       label: 'Regras › Excluir Regra' },
      { value: 'configurar',          label: 'Engrenagem › Configurar (conferências, robôs e data inicial)' },
    ],
  },
  // Controle de Armazenamento de Veículos Novos (15/12/2026): conferidas também no banco (arm_veiculos_novos.sql)
  {
    menuPath: 'armazenamento-veiculos',
    acoes: [
      // Ações separadas por botão em 15/12/2026 (arm_acoes_separadas.sql). Manual: livre, sem ação.
      { value: 'criar',                label: 'Atualizar — ler o estoque do Dealer.net agora (inclui veículos novos)' },
      { value: 'editar',               label: 'Ficha › Editar Veículo e Ciente (conferir veículo novo)' },
      { value: 'excluir',              label: 'Ficha › Excluir Veículo' },
      { value: 'registrar_inspecao',   label: 'Ficha › Registrar Inspeção & OS (diesel, óleo, checklist RMI)' },
      { value: 'excluir_inspecao',     label: 'Ficha › Excluir Inspeção & OS' },
      { value: 'registrar_partida',    label: 'Ficha › Registrar Partida Semanal' },
      { value: 'excluir_partida',      label: 'Ficha › Excluir Partida Semanal' },
      { value: 'registrar_observacao', label: 'Ficha › Incluir Observações e Ocorrências' },
      { value: 'excluir_observacao',   label: 'Ficha › Excluir Observações e Ocorrências' },
      { value: 'movimentar',           label: 'Ficha › Saída (venda) e Voltar ao Pátio' },
      { value: 'configurar',           label: 'Engrenagem › Alerta por E-mail (destinatários e horário)' },
      { value: 'configurar_regras',    label: 'Engrenagem › Regras do Armazenamento (ações, prazos, cronograma, diesel/óleo)' },
    ],
  },
  // Controle de Frota (08/12/2026): sem as ações, só consulta. Conferidas também no banco (frota.sql)
  {
    menuPath: 'frota',
    acoes: [
      { value: 'configurar', label: 'Configurar Prazos de Licenciamento e de IPVA, Códigos de Infração e Alerta por E-mail' },
    ],
  },
  {
    menuPath: 'frota/veiculos',
    acoes: [
      { value: 'criar',           label: 'Incluir Veículo' },
      { value: 'editar',          label: 'Editar Veículo' },
      { value: 'excluir',         label: 'Excluir Veículo' },
      { value: 'trocar_condutor', label: 'Trocar Condutor / Corrigir Histórico de Condutor' },
    ],
  },
  {
    menuPath: 'frota/km',
    acoes: [
      { value: 'lancar',  label: 'Lançar Leituras de KM' },
      { value: 'excluir', label: 'Excluir Leituras de KM' },
    ],
  },
  {
    menuPath: 'frota/licenciamento',
    acoes: [
      { value: 'anexar',   label: 'Anexar CRLV-e' },
      { value: 'conferir', label: 'Conferir CRLV-e (Conferido / Recusar) — nunca o que a própria pessoa anexou, exceto administrador' },
    ],
  },
  {
    menuPath: 'frota/ipva',
    acoes: [
      { value: 'anexar',   label: 'Anexar Comprovante de IPVA' },
      { value: 'parcelar', label: 'Parcelar / Mudar Prazo do IPVA' },
      { value: 'conferir', label: 'Conferir Comprovante de IPVA (Conferido / Recusar) — nunca o que a própria pessoa anexou, exceto administrador' },
    ],
  },
  {
    menuPath: 'frota/multas',
    acoes: [
      { value: 'criar',      label: 'Incluir Multa' },
      { value: 'editar',     label: 'Editar Multa (condutor, prazos, protocolo da notificação) — Identificar condutor precisa também de Anexar' },
      { value: 'excluir',    label: 'Excluir Multa (sem documento conferido)' },
      { value: 'anexar',     label: 'Anexar Documentos da Multa (notificação com a identificação, comprovante de pagamento, vale assinado)' },
      { value: 'conferir',   label: 'Conferir Documentos da Multa (pagamento e vale assinado; a notificação com a identificação não tem conferência) — nunca o que a própria pessoa anexou, exceto administrador' },
      { value: 'gerar_vale', label: 'Gerar Vale da Multa' },
      { value: 'excluir_info', label: 'Excluir Informações da Multa (notificação com a identificação, protocolo, vale) — na engrenagem' },
    ],
  },
  {
    menuPath: 'frota/seguros',
    acoes: [
      { value: 'criar',   label: 'Incluir Seguro (e renovar)' },
      { value: 'editar',  label: 'Editar Seguro (dados, cancelar, não renovado)' },
      { value: 'excluir', label: 'Excluir Seguro' },
      { value: 'anexar',  label: 'Anexar / Substituir Apólice' },
      { value: 'excluir_apolice', label: 'Excluir Apólice (o seguro fica)' },
    ],
  },
  // Suporte › Manuais › Integração Deploy Railway (19/12/2026): cada parte do manual é liberada em separado.
  // Sem nenhuma das duas, o menu abre, mas o manual aparece sem tópicos.
  {
    menuPath: 'suporte/manual-railway',
    acoes: [
      { value: 'ver_parte_1', label: 'Ver Parte 1 — Administrador (criar projeto, variáveis e acessos)' },
      { value: 'ver_parte_2', label: 'Ver Parte 2 — Usuário (testar no localhost e publicar no Railway)' },
    ],
  },
  // Suporte › Manuais › Manual Sistema Dealer.net (04/12/2026): sem a ação, só lê o manual
  {
    menuPath: 'suporte/manual-dattos',
    acoes: [
      { value: 'editar',  label: 'Criar / Editar Tópicos (textos, prints e links de vídeo)' },
      { value: 'excluir', label: 'Excluir Tópicos' },
    ],
  },
  {
    menuPath: 'suporte/manual-dealernet',
    acoes: [
      { value: 'editar',  label: 'Criar / Editar Tópicos (textos, prints e vídeos)' },
      { value: 'excluir', label: 'Excluir Tópicos' },
    ],
  },
  // Custos de Projetos: a tela já conferia esta ação, mas não estava cadastrada (só o admin
  // conseguia lançar). Incluída na varredura do Grupo de Acessos (09/11/2026).
  {
    menuPath: 'projetos/custos',
    acoes: [
      { value: 'editar',  label: 'Lançar / Editar Custos' },
      { value: 'importar_documento', label: 'Importar Faturas / Notas Fiscais' },
      { value: 'excluir', label: 'Excluir Custos' },
    ],
  },
  // Gestor de Peças 2.0 — Trucks: ações que gravam decisões (sem flag = negado; admin sempre pode)
  {
    menuPath: 'pecas/reposicao',
    acoes: [
      { value: 'aprovar_sugestao', label: 'Aprovar / Rejeitar Sugestão de Compra' },
    ],
  },
  {
    menuPath: 'pecas/transferencias',
    acoes: [
      { value: 'gerar_transferencia', label: 'Gerar e Atualizar Transferências' },
    ],
  },
  {
    menuPath: 'pecas/promocoes',
    acoes: [
      { value: 'criar_promocao', label: 'Criar / Editar Campanhas Promocionais' },
    ],
  },
  {
    menuPath: 'pecas/parametros',
    acoes: [
      { value: 'gerar_snapshot', label: 'Gerar Snapshot do Dia' },
    ],
  },
  {
    menuPath: 'pecas/configuracao',
    acoes: [
      { value: 'editar_parametros', label: 'Editar Parâmetros (classificação e política de compra)' },
    ],
  },
  // Gestor de Peças 2.0 — Motos (mesmas ações)
  {
    menuPath: 'pecas-motos/reposicao',
    acoes: [
      { value: 'aprovar_sugestao', label: 'Aprovar / Rejeitar Sugestão de Compra' },
    ],
  },
  {
    menuPath: 'pecas-motos/transferencias',
    acoes: [
      { value: 'gerar_transferencia', label: 'Gerar e Atualizar Transferências' },
    ],
  },
  {
    menuPath: 'pecas-motos/promocoes',
    acoes: [
      { value: 'criar_promocao', label: 'Criar / Editar Campanhas Promocionais' },
    ],
  },
  {
    menuPath: 'pecas-motos/parametros',
    acoes: [
      { value: 'gerar_snapshot', label: 'Gerar Snapshot do Dia' },
    ],
  },
  {
    menuPath: 'pecas-motos/configuracao',
    acoes: [
      { value: 'editar_parametros', label: 'Editar Parâmetros (classificação e política de compra)' },
    ],
  },
  {
    menuPath: 'calculo-comissoes',
    acoes: [
      { value: 'calcular',   label: 'Calcular Comissões' },
      { value: 'salvar',     label: 'Salvar Comissões (Rascunho)' },
      { value: 'conferir',   label: 'Conferir Comissões (Gerente)' },
      { value: 'salvar_pdf', label: 'Salvar PDF' },
      { value: 'excluir',    label: 'Excluir Histórico' },
    ],
  },
  {
    // Comissões - HONDA: mesmas ações da DAF, com permissão própria.
    menuPath: 'calculo-comissoes-motos',
    acoes: [
      { value: 'calcular',   label: 'Calcular Comissões' },
      { value: 'salvar',     label: 'Salvar Comissões (Rascunho)' },
      { value: 'conferir',   label: 'Conferir Comissões (Gerente)' },
      { value: 'salvar_pdf', label: 'Salvar PDF' },
      { value: 'excluir',    label: 'Excluir Histórico' },
    ],
  },
  {
    // Prestadores de Serviços (ex-Comissões GRUPO): ações da DAF + as próprias dos PJ.
    menuPath: 'calculo-comissoes-grupo',
    acoes: [
      { value: 'calcular',   label: 'Calcular Comissões' },
      { value: 'salvar',     label: 'Salvar Comissões (Rascunho)' },
      { value: 'conferir',   label: 'Conferir Comissões (Gerente)' },
      { value: 'salvar_pdf', label: 'Salvar PDF / Exportar' },
      { value: 'excluir',    label: 'Excluir Histórico' },
      { value: 'boleto',     label: 'Lançar Boleto da Coparticipação (Base de Cálculo)' },
      { value: 'documentos', label: 'Documentos do Prestador — Anexar e Remover' },
      { value: 'aba_nota_fiscal', label: 'Aba Nota Fiscal — Ver e Baixar PDF' },
      { value: 'anexar_nota_fiscal', label: 'Aba Nota Fiscal — Anexar Notas e Confirmar Envio' },
    ],
  },
  {
    menuPath: 'processamento-comissoes',
    acoes: [
      { value: 'confirmar_conferencia', label: 'Confirmar Conferência (DP)' },
      { value: 'processar', label: 'Processar p/ Pagamento e Autorizar Reprocessamento (RH/Seletiva)' },
      { value: 'excluir', label: 'Excluir Lote (reabre pra recalcular)' },
      { value: 'configurar_inicio', label: 'Configurar Início das Comissões por Empresa (engrenagem)' },
    ],
  },
  {
    menuPath: 'garantias-daf-andamento',
    acoes: [
      { value: 'regras', label: 'Regras do Sistema (engrenagem — alterar prazos)' },
    ],
  },
  {
    menuPath: 'garantias-daf',
    acoes: [
      { value: 'editar',   label: 'Editar OS (Editar Garantia)' },
      { value: 'excluir',  label: 'Excluir OS (individual e em lote)' },
      { value: 'buscar_nf', label: 'Buscar NF das OS não encontradas no SharePoint' },
      { value: 'regras',   label: 'Regras do Sistema (engrenagem — alterar prazos)' },
      { value: 'justificar_atraso', label: 'Justificar atraso (garantias fora do prazo — situação, descrição e previsão)' },
    ],
  },
  // Contas a Receber HONDA — botão do topo + engrenagem de cada aba (sem flag = negado; admin sempre pode).
  {
    menuPath: 'honda/contas-a-receber',
    acoes: [
      { value: 'gerenciar_status', label: 'Cadastro de Status (engrenagem do topo — criar, renomear, trocar cor, ativar/inativar)' },
      { value: 'excluir_status',   label: 'Excluir Status (dentro do Cadastro de Status)' },
    ],
  },
  {
    menuPath: 'honda/contas-a-receber/garantias',
    acoes: [
      { value: 'editar', label: 'Editar Garantia (engrenagem da linha — Status, Situação e Nº da SG)' },
    ],
  },
  {
    menuPath: 'honda/contas-a-receber/revisoes',
    acoes: [
      { value: 'editar', label: 'Editar Revisão Gratuita (engrenagem da linha — Status e Situação)' },
    ],
  },
  {
    menuPath: 'honda/contas-a-receber/seguradoras',
    acoes: [
      { value: 'editar', label: 'Editar Seguradora (engrenagem da linha — Nº do Sinistro, Status e Situação)' },
    ],
  },
  {
    menuPath: 'garantias-daf-historicodeos',
    acoes: [
      { value: 'importar', label: 'Importar OS Faturadas' },
      { value: 'excluir',  label: 'Excluir OS' },
    ],
  },
  {
    menuPath: 'garantias-daf-titulos',
    acoes: [
      { value: 'editar', label: 'Observações do título (em Visualizar título)' },
      { value: 'editar_garantia', label: 'Informar Envio (vincular OS / NF / envio à fábrica)' },
      { value: 'emitir_nota_debito', label: 'Emitir Nota de Débito (dentro de Informar Envio)' },
      { value: 'excluir_nota_debito', label: 'Excluir Nota de Débito já emitida' },
    ],
  },
  {
    menuPath: 'garantia/modelos-nota-debito',
    acoes: [
      { value: 'criar',   label: 'Criar Modelo (Novo Modelo / Criar modelos padrão)' },
      { value: 'editar',  label: 'Editar Modelo' },
      { value: 'excluir', label: 'Excluir Modelo' },
    ],
  },
  {
    menuPath: 'auditoria-os-aberto',
    acoes: [
      // Admin tem tudo; demais grupos só o que estiver marcado aqui.
      // Engrenagem
      { value: 'inserir_auditoria',    label: 'Inserir Auditoria (importar OS — SharePoint/MicroWork)' },
      { value: 'excluir_auditoria',    label: 'Excluir Auditoria' },
      { value: 'editar_na_oficina',    label: 'Editar Auditoria (Na Oficina, Responsável e Prazo de fechamento — fora do Modo Conferência)' },
      // Admin reabre qualquer auditoria sem limite; quem tem esta ação reabre só a última da empresa, 1 vez,
      // dentro da janela e do prazo máximo definidos na Regra de Reabertura
      { value: 'reabrir',              label: 'Reabrir Auditoria (última da empresa, 1 vez, dentro da Regra de Reabertura)' },
      // Igual ao Admin: qualquer auditoria, quantas vezes quiser, a qualquer momento, prazo livre
      { value: 'reabrir_sem_limite',   label: 'Reabrir Auditoria a qualquer momento (sem limite, igual ao Admin)' },
      { value: 'cadastrar_situacoes',  label: 'Cadastrar Situações de Auditoria' },
      { value: 'programar_auditorias', label: 'Programar Auditorias (geração automática e Regra de Reabertura)' },
      { value: 'metas_indicadores',    label: 'Metas dos Indicadores (Dashboard — % máximo de O.S. pendentes e > 30 dias)' },
      { value: 'exportar',             label: 'Exportar Auditoria (PDF / Excel da tabela atual)' },      // Modo Conferência
      { value: 'conferir',             label: 'Conferir — alterar Na Oficina no Modo Conferência' },
      { value: 'pendenciar',           label: 'Pendenciar OS selecionadas (Na Oficina = Não em lote)' },
      { value: 'concluir_conferencia', label: 'Botão Conferido (concluir conferência e definir prazo)' },
      // Modo Relatório
      { value: 'responder_os',         label: 'Responder OS na tabela (Situação, Observação, Dt. Previsão e botão gravar)' },
      { value: 'concluir_respostas',   label: 'Concluir Respostas (encerrar como Respondido Total)' },
      { value: 'voltar_etapa',         label: 'Voltar Etapa (A Responder → Conferência)' },
    ],
  },
  {
    menuPath: 'auditoria-externa/dashboard',
    acoes: [
      { value: 'ver_todos', label: 'Ver Todos (ignorar restrição de Empresa/Departamento do grupo)' },
    ],
  },
  {
    menuPath: 'auditoria-externa/ciclos',
    acoes: [
      { value: 'editar',  label: 'Editar Ciclo de Auditoria' },
      { value: 'excluir', label: 'Excluir Ciclo de Auditoria' },
    ],
  },
  {
    menuPath: 'auditoria-externa/divergencias',
    acoes: [
      { value: 'editar_achado',          label: 'Criar / Editar Achado' },
      { value: 'excluir_achado',         label: 'Excluir Achado' },
      { value: 'importar_divergencias',  label: 'Importar Divergências via Excel' },
      { value: 'gerenciar_evidencias',   label: 'Anexar / Remover Evidências (imagens)' },
      { value: 'usar_diagnostico_ia',    label: 'Usar Diagnóstico IA' },
    ],
  },
  {
    menuPath: 'auditoria-externa/plano-acao',
    acoes: [
      { value: 'editar_plano',        label: 'Criar / Editar Plano de Ação' },
      { value: 'excluir_plano',       label: 'Excluir Ação do Plano de Ação' },
      { value: 'avancar_status_acao', label: 'Avançar Status da Ação' },
      { value: 'voltar_status_acao',  label: 'Voltar Status da Ação (regredir etapa)' },
      { value: 'validar_plano_acao',  label: 'Validar Plano de Ação (Auditoria)' },
    ],
  },
  {
    menuPath: 'auditoria-externa/tipos-acao',
    acoes: [
      { value: 'editar',  label: 'Criar / Editar Tipo de Ação' },
      { value: 'excluir', label: 'Excluir Tipo de Ação' },
    ],
  },
  {
    menuPath: 'auditoria-externa/tipos-divergencia',
    acoes: [
      { value: 'editar',  label: 'Criar / Editar Tipo de Divergência' },
      { value: 'excluir', label: 'Excluir Tipo de Divergência' },
    ],
  },
  {
    menuPath: 'metas/gestao-aprovacao',
    acoes: [
      { value: 'editar', label: 'Aprovar departamento' },
      { value: 'excluir', label: 'Excluir' },
      { value: 'pendenciar', label: 'Pendenciar (reverter uma aprovação de meta)' },
      { value: 'excluir_colaborador', label: 'Excluir colaborador por completo (planejamento + publicado), mesmo aprovado' },
    ],
  },
  {
    menuPath: 'sobreaviso-plantao',
    acoes: [
      { value: 'editar',             label: 'Editar Lançamentos' },
      { value: 'excluir',            label: 'Excluir Lançamentos' },
      { value: 'configurar_valores', label: 'Configurar Valores (R$/dia e R$/deslocamento)' },
    ],
  },
  {
    menuPath: 'agrup-cargos',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'agrup-departamentos',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'agrup-empresas',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'areas',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  // Controladoria (Configurações → Departamentos → Controladoria)
  ...['controladoria/dre', 'controladoria/plano-contas', 'controladoria/centro-resultado'].map(menuPath => ({
    menuPath,
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  })),
  // DRE: exportar por aba (engrenagem mostra só os modelos liberados)
  { menuPath: 'gestao/dre-gerencial/dre', acoes: [{ value: 'exportar', label: 'Exportar DRE Gerencial (Excel)' }] },
  { menuPath: 'gestao/dre-gerencial/orcada', acoes: [{ value: 'exportar', label: 'Exportar DRE Orçamentária (Excel)' }] },
  { menuPath: 'gestao/dre-gerencial/analise', acoes: [{ value: 'exportar', label: 'Exportar Análise de Resultado (PDF)' }] },
  // Sintonia Geral de Pós-Vendas: engrenagem (acima do calendário) › Exportar PDF com todas as abas (28/12/2026)
  { menuPath: 'bi/sintonia-geral', acoes: [{ value: 'exportar', label: 'Exportar PDF (todas as abas)' }] },
  {
    menuPath: 'gestao/orcamentos',
    acoes: [
      { value: 'editar', label: 'Editar valores (meta)' },
      { value: 'centro', label: 'Definir / alterar Centro de Resultado' },
      { value: 'incluir', label: 'Incluir conta no orçamento (engrenagem)' },
      { value: 'excluir', label: 'Excluir contas do orçamento (selecionar + botão Excluir)' },
      { value: 'exportar', label: 'Exportar Orçamento no modelo da tela (Excel)' },
    ],
  },
  {
    menuPath: 'bases-calculo',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'bi/medidas',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'box',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'calendario',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'cargos',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'politica-comissao',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'regras-pj',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  // Regras de Faixas: a tela já conferia estas ações, mas não estavam cadastradas (só o admin
  // conseguia incluir/editar/excluir). Incluídas na varredura do Grupo de Acessos (09/11/2026).
  {
    menuPath: 'regras-faixas',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'descontos-pj',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'documentos-pj',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'cargos-remuneracoes',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
    ],
  },
  {
    menuPath: 'classificacao-compra',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'departamentos',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'empresas',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'feriados',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
    ],
  },
  {
    menuPath: 'ferias',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
    ],
  },
  {
    menuPath: 'fontes-calculo',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'fontes-microwork',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'fornecedores',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' }, // 21/12/2026: antes o Excluir aparecia para todos
    ],
  },
  {
    menuPath: 'funcionarios',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'governanca/perfis-acesso',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'metas/pos-vendas/distribuicao-consultores',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    // Ações da aba Peças ficam dentro da própria aba (antes eram de 'metas/pos-vendas/pecas', 27/11/2026)
    menuPath: 'metas/pos-vendas/servicos_pecas/aba-pecas',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar vendedores' },
      { value: 'excluir', label: 'Excluir vendedor' },
    ],
  },
  {
    menuPath: 'metas/pos-vendas/servicos_pecas',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar (Mecânico e Consultor)' },
      { value: 'excluir', label: 'Excluir (Mecânico e Consultor)' },
      { value: 'editar_por_mes_mecanico',  label: 'Editar por Mês — aba Mecânico' },
      { value: 'editar_por_mes_consultor', label: 'Editar por Mês — aba Consultor' },
      { value: 'editar_por_mes_pecas',     label: 'Editar por Mês — aba Peças' },
      { value: 'trocar_colaborador', label: 'Trocar o colaborador de um lançamento (mesmo aprovado)' },
      { value: 'atualizar_dias_uteis', label: 'Atualizar Dias Úteis pelo Calendário (aba Peças)' },
    ],
  },
  {
    menuPath: 'movimento-venda',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'natureza-operacoes',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'projetos/fases',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'projetos/responsaveis',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'projetos/sistemas',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'projetos/status',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' }, // 21/12/2026: antes o Excluir aparecia para todos
    ],
  },
  {
    menuPath: 'projetos/templates',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' }, // 21/12/2026: antes o Excluir aparecia para todos
    ],
  },
  {
    menuPath: 'rubricas',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'segmentos',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'setores',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  // BI Possibilidades - Sintonia do Dia — botões do topo e da engrenagem (sem flag = negado; admin sempre pode).
  {
    menuPath: 'bi/possibilidades',
    acoes: [
      // "Atualizar dados" (botão do topo) é livre para quem acessa a tela — não fica no Grupo de Acessos (27/11/2026).
      { value: 'regras_indicadores', label: 'Regras dos indicadores (engrenagem — cores de Realizado, Possibilidades e Margens)' },
      { value: 'regras_tempo',       label: 'Regras do Tempo na Oficina (engrenagem — saída no prazo e média de dias)' },
    ],
  },
  // Pós-Vendas › Indicadores de Produtividade (sem flag = negado; admin sempre pode).
  {
    menuPath: 'pos-vendas/produtividade',
    acoes: [
      { value: 'regras_cores', label: 'Regras de cores dos indicadores (engrenagem — Eficiência, Eficácia e Produtividade mês a mês)' },
    ],
  },
  // BI › Geral › Indicadores de RH — itens da engrenagem (sem flag = só leitura; admin sempre pode).
  {
    menuPath: 'bi/indicadores-rh',
    acoes: [
      { value: 'editar_metas',       label: 'Editar Metas do Turnover (engrenagem — usadas também nas Matrizes DAF e Honda)' },
    ],
  },
  // BI Planos de Manutenção — botões do topo, da engrenagem e das abas (sem flag = negado; admin sempre pode).
  {
    menuPath: 'bi/planos-manutencao',
    acoes: [
      { value: 'importar_arquivo', label: 'Importar Arquivo do CRM DAF (engrenagem)' },
      { value: 'cadastrar_acoes',  label: 'Cadastro de Ações das Oportunidades (engrenagem — incluir, renomear, ativar/inativar)' },
    ],
  },
  {
    menuPath: 'bi/planos-manutencao/resultado',
    acoes: [
      { value: 'editar_metas', label: 'Editar e Salvar Metas (Tabela › Editar metas)' },
    ],
  },
  {
    menuPath: 'bi/planos-manutencao/oportunidades',
    acoes: [
      { value: 'definir_acao', label: 'Informar Ação e Descrição (lápis da coluna Ação)' },
    ],
  },
  // Campanha Pós-Venda (BI) — botões de cada aba.
  {
    menuPath: 'bi/campanha/regras',
    acoes: [
      { value: 'criar_campanha',      label: 'Criar Campanha (tabela inicial)' },
      { value: 'editar_campanha',     label: 'Editar Campanha (nome, vigência, empresas)' },
      { value: 'excluir_campanha',    label: 'Excluir Campanha' },
      { value: 'editar',              label: 'Editar e Salvar Regras (Regras-chave, Bônus-alvo, Faixas)' },
      { value: 'excluir_regra',       label: 'Excluir Regra (Modelo por Categoria)' },
      { value: 'zerar',               label: 'Zerar Valores (só a empresa aberta)' },
      { value: 'zerar_todas',         label: 'Zerar Valores de Todas as Empresas' },
      { value: 'copiar_mes_anterior', label: 'Copiar do Mês Anterior (só a empresa aberta)' },
      { value: 'copiar_todas',        label: 'Copiar Valores para Todas as Empresas' },
    ],
  },
  {
    menuPath: 'bi/campanha/apuracao',
    acoes: [
      { value: 'ver_matriz',        label: 'Ver Bloco 3 da Matriz de KPIs (pop-up)' },
      { value: 'fechar_mes',        label: 'Marcar como Conferido (congela os valores da empresa no mês ou período)' },
      { value: 'reabrir_mes',       label: 'Reabrir Mês ou Período Conferido' },
    ],
  },
  {
    menuPath: 'bi/campanha/pagamento',
    acoes: [
      { value: 'exportar',          label: 'Exportar Relatório de Pagamento (Excel)' },
    ],
  },
  {
    menuPath: 'bi/campanha/resultado',
    acoes: [
      { value: 'ver_matriz',        label: 'Ver Bloco 3 da Matriz de KPIs (pop-up)' },
      { value: 'ver_calculo',       label: 'Ver Cálculo do Bônus de cada Semana (ⓘ)' },
    ],
  },
  {
    menuPath: 'tipos-os',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'tipos-processo',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    menuPath: 'tipos-produtos',
    acoes: [
      { value: 'editar', label: 'Incluir / Editar' },
      { value: 'excluir', label: 'Excluir' },
    ],
  },
  {
    // Bloco 1 - Corporativo (23/12/2026): números do DRE Gerencial; o peso de cada indicador é editável.
    menuPath: 'kpi/bloco1-corporativo',
    acoes: [
      { value: 'editar', label: 'Editar Peso' },
    ],
  },
  {
    menuPath: 'kpi/bloco2-operacional',
    acoes: [
      { value: 'editar', label: 'Editar Peso' },
    ],
  },
  {
    menuPath: 'kpi/bloco3-servicos',
    acoes: [
      { value: 'editar', label: 'Editar Peso e Meta Manual' },
    ],
  },
  {
    // Matriz de KPIs - Honda (22/12/2026)
    menuPath: 'kpi/matriz-honda',
    acoes: [
      { value: 'editar', label: 'Editar Peso e Meta Manual' },
    ],
  },
  {
    menuPath: 'kpi/bloco3-pecas',
    acoes: [
      { value: 'editar', label: 'Editar Peso' },
    ],
  },
  // Grade de Treinamentos (21/12/2026): quem vê a tela inclui e edita cursos; excluir curso é ação própria
  { menuPath: 'treinamentos/grade', acoes: [{ value: 'excluir', label: 'Excluir Curso' }] },
]

export const ACOES_POR_PATH = Object.fromEntries(ACOES_POR_MENU.map(m => [m.menuPath, m.acoes]))
