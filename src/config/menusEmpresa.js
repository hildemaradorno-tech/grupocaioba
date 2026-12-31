// Matriz Empresa (Usuários → Editar → aba "Matriz Empresa", 16/12/2026).
// Menus que filtram os dados por empresa. Para cada usuário, cada menu fica:
//   Padrão       = usa as empresas da aba "Liberar Acessos" (sem linha na tabela)
//   Personalizado = só as empresas marcadas na linha (tabela permissoes_empresa_usuario_menu)
// `chave` é gravada no banco e conferida no backend (X-Menu-Empresa) e nas policies (sec_empresas_menu);
// `rotas` são os começos de endereço (sem a barra inicial) que pertencem ao menu.
// Mantenha igual a backend/middleware/authMiddleware.js (CHAVES_MENU_EMPRESA).
export const MENUS_EMPRESA = [
  { chave: 'bi/agendamento-servicos',   label: 'BI › Agendamento de Serviços', rotas: ['bi/agendamento-servicos'] },
  { chave: 'bi/planos-manutencao',      label: 'BI › Planos de Manutenção',            rotas: ['bi/planos-manutencao'] },
  { chave: 'bi/nps-daf',                label: 'BI › Pesquisa NPS DAF',                 rotas: ['bi/nps-daf'] },
  { chave: 'pos-vendas/possibilidades', label: 'Pós-Vendas › BI Faturamento',           rotas: ['pos-vendas/possibilidades', 'bi/possibilidades'] },
  { chave: 'pos-vendas/produtividade',  label: 'Pós-Vendas › Produtividade e Eficiência', rotas: ['pos-vendas/produtividade'] },
  { chave: 'garantias-daf',             label: 'Garantias DAF (BI e Controle)',        rotas: ['bi/garantias-daf', 'garantias-daf', 'garantias-daf-andamento', 'garantias-daf-titulos', 'garantias-daf-historicodeos', 'garantia'] },
  { chave: 'auditoria-os-aberto',       label: 'Auditoria O.S. Aberta',                 rotas: ['bi/auditoria-os-aberto', 'auditoria-os-aberto'] },
  { chave: 'honda/contas-a-receber',    label: 'HONDA › Contas a Receber',              rotas: ['honda/contas-a-receber'] },
  { chave: 'kpi/matriz',                label: 'KPI › Matriz',                          rotas: ['kpi'] },
  { chave: 'metas',                     label: 'Metas',                                 rotas: ['metas'] },
  { chave: 'ferias',                    label: 'Férias',                                rotas: ['ferias'] },
  { chave: 'frota',                     label: 'Controle de Frota',                     rotas: ['frota'] },
  { chave: 'armazenamento-veiculos',    label: 'Armazenamento de Veículos Novos',       rotas: ['armazenamento-veiculos'] },
  { chave: 'entrada-documentos',        label: 'Lançamento de Entrada de Documentos',   rotas: ['entrada-documentos'] },
  { chave: 'gestao',                    label: 'Contabilidade › Gestão (DRE e Orçamento)', rotas: ['gestao'] },
  { chave: 'truckpag',                  label: 'TruckPag',                              rotas: ['truckpag', 'bi/truckpag'] },
  { chave: 'pecas',                     label: 'Gestor de Peças — Trucks',              rotas: ['pecas'] },
  { chave: 'pecas-motos',               label: 'Gestor de Peças — Motos',               rotas: ['pecas-motos'] },
  { chave: 'bi/indicadores-rh',         label: 'BI › Indicadores de RH',                rotas: ['bi/indicadores-rh'] },
]

// Menu da Matriz Empresa a que pertence um endereço (ex.: '/frota/km' → 'frota'); null = nenhum.
// Casa por trecho inteiro ('pecas' não pega 'pecas-motos') e o começo mais longo ganha.
export function chaveMenuEmpresa(pathname) {
  const p = String(pathname || '').replace(/^\/+/, '').replace(/\/+$/, '')
  let melhor = null, tam = -1
  for (const m of MENUS_EMPRESA) {
    for (const r of m.rotas) {
      if ((p === r || p.startsWith(r + '/')) && r.length > tam) { melhor = m.chave; tam = r.length }
    }
  }
  return melhor
}
