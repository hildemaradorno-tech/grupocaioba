import { supabase } from '../../services/supabaseClient'
import { definirRegras, regrasAtuais } from './armazenamentoRegras'
export * from './armazenamentoRegras'

// Controle de Processos › Controle de Armazenamento de Veículos Novos (15/12/2026).
// Tabelas arm_*: supabase/migrations/arm_veiculos_novos.sql. Regra: Boletim Técnico DAF BT-096-26 REV. 1.
// Quem grava é conferido no banco (RLS e função arm_movimentar); a tela só esconde os botões.

export const MENU = 'armazenamento-veiculos'
// Trabalho do RMI (Manutenção › Trabalhos) que corresponde a cada etapa
export const TRABALHO_RMI = {
  entrada: 'realizar entrada de veículo novo em armazenamento',
  '3_semanas': 'realizar veículo novo em armazenamento a cada três semanas',
  '2_meses': 'realizar veículo novo em armazenamento a cada dois meses',
  '1_ano': 'realizar veículo novo em armazenamento a cada ano',
}
// Itens que o BT mostra no RMI (páginas 3 e 5). As outras etapas seguem a lista do próprio RMI.
export const ITENS_RMI = {
  entrada: ['Carroceria externa e interior', 'Níveis: arrefecimento, lavador, óleo do motor, direção, transmissão e diferencial',
    'Carga da bateria', 'Pressão dos pneus', 'Viga do eixo', 'Drenar reservatório de ar', 'Desativar sistema EAS', 'Preencher a etiqueta de armazenamento'],
  '2_meses': ['Etiqueta de armazenamento', 'Carga da bateria', 'Interior', 'Válvula EGR', 'Válvula de contrapressão', 'Pressão dos pneus',
    'Combustível (data do último abastecimento)', 'Óleo do motor (data do último abastecimento)'],
}

export const SITUACAO = {
  atrasada: { label: 'Inspeção atrasada', cor: 'bg-red-100 text-red-800' },
  esta_semana: { label: 'Ação esta semana', cor: 'bg-amber-100 text-amber-800' },
  em_dia: { label: 'Em dia com RMI', cor: 'bg-emerald-50 text-emerald-700' },
  patio_inicial: { label: 'Pátio Inicial (<8s)', cor: 'bg-emerald-100 text-emerald-800' },
  transferido: { label: 'Transferido', cor: 'bg-slate-100 text-slate-500' },
  vendido: { label: 'Vendido', cor: 'bg-slate-100 text-slate-500' },
}
export const FLUIDO = {
  // rótulos acompanham a engrenagem › Regras do armazenamento (meses do diesel/óleo e dias de aviso)
  vencido: { get label() { return `Vencido (+${regrasAtuais().meses_fluido}m)` }, cor: 'bg-red-100 text-red-700 border border-red-200' },
  a_vencer: { get label() { return `Vence em ${regrasAtuais().dias_aviso_fluido} dias` }, cor: 'bg-amber-100 text-amber-800' },
  ok: { label: 'Regular', cor: 'bg-slate-100 text-slate-600' },
  sem_data: { label: 'Sem data', cor: 'bg-purple-100 text-purple-700' },
}
export const RESULTADO = {
  ok: { label: 'OK', cor: 'bg-emerald-100 text-emerald-800' },
  nao_ok: { label: 'Não está OK', cor: 'bg-red-100 text-red-700' },
  corrigido: { label: 'Corrigido', cor: 'bg-blue-100 text-blue-700' },
}
export const DESTINOS_EXTERNOS = ['DAF', 'Outros']

export const normalizarChassi = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 17)
export const chassiValido = (c) => /^[A-Z0-9]{17}$/.test(c)
export const linkFicha = (chassi) => `${window.location.origin}/armazenamento-veiculos?chassi=${encodeURIComponent(chassi)}`

// ── Banco ──
function ok({ data, error }) {
  if (!error) return data
  if (error.code === '23505' && /chassi/.test(error.message)) throw new Error('já existe um veículo com este chassi.')
  if (error.code === '23505' && /arm_inspecoes/.test(error.message)) throw new Error('esta etapa do cronograma já foi registrada.')
  if (error.code === '42501' || error.code === 'PGRST116') throw new Error('sem permissão para esta ação ou para a casa do veículo.')
  throw new Error(error.message)
}
async function lerTudo(montar) {
  const tudo = []
  for (let i = 0; ; i += 1000) {
    const parte = ok(await montar().range(i, i + 999))
    tudo.push(...parte)
    if (parte.length < 1000) return tudo
  }
}

// As regras (arm_config.regras) entram em vigor aqui, antes de a tela calcular a situação dos veículos
export async function carregarArmazenamento() {
  const [veiculos, inspecoes, movimentos, partidas, observacoes, config] = await Promise.all([
    lerTudo(() => supabase.from('arm_veiculos').select('*').order('data_entrada', { ascending: false }).order('id')),
    lerTudo(() => supabase.from('arm_inspecoes').select('*').order('semana').order('id')),
    lerTudo(() => supabase.from('arm_movimentos').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false })),
    lerTudo(() => supabase.from('arm_partidas').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false })),
    lerTudo(() => supabase.from('arm_observacoes').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false })),
    supabase.from('arm_config').select('regras, regras_em, regras_por').eq('id', 1).maybeSingle().then(r => (r.error ? null : r.data)),
  ])
  const regras = definirRegras(config?.regras)
  return { veiculos, inspecoes, movimentos, partidas, observacoes, regras, regrasEm: config?.regras_em || null, regrasPor: config?.regras_por || null }
}

export const listarFuncionariosAtivos = () => lerTudo(() => supabase.from('dim_funcionarios')
  .select('id, nome_funcionario, empresa_nome, cargo_nome').eq('ativo', true).order('nome_funcionario').order('id'))

async function email() { const { data } = await supabase.auth.getSession(); return data?.session?.user?.email || null }

export async function salvarVeiculo(id, dados) {
  if (!id) return ok(await supabase.from('arm_veiculos').insert(dados).select().single())
  return ok(await supabase.from('arm_veiculos')
    .update({ ...dados, atualizado_em: new Date().toISOString(), atualizado_por: await email() }).eq('id', id).select().single())
}
// .select().single() nas exclusões: sem permissão o banco não apaga nada e também não dá erro sozinho
export const excluirVeiculo = async (id) => ok(await supabase.from('arm_veiculos').delete().eq('id', id).select('id').single())
export const salvarInspecao = async (dados) => ok(await supabase.from('arm_inspecoes').insert(dados).select().single())
export const excluirInspecao = async (id) => ok(await supabase.from('arm_inspecoes').delete().eq('id', id).select('id').single())

export const movimentar = async ({ veiculoId, tipo, data, empresaDestino, destino, cliente, observacao }) => ok(await supabase.rpc('arm_movimentar', {
  p_veiculo: veiculoId, p_tipo: tipo, p_data: data, p_empresa_destino: empresaDestino || null,
  p_destino: destino || null, p_cliente: cliente || null, p_observacao: observacao || null,
}))

// ── Alerta por e-mail (engrenagem; o envio é do backend: backend/services/armazenamentoAlertas.js) ──
export const lerConfig = async () => ok(await supabase.from('arm_config').select('*').eq('id', 1).single())
export const salvarConfig = async (dados) => ok(await supabase.from('arm_config').update(dados).eq('id', 1).select('id').single())
export const listarUsuarios = async () => ok(await supabase.from('usuarios').select('id, nome, nome_completo, email, ativo').order('nome'))
  .filter(u => u.ativo !== false && u.email)

// ── Partida semanal e observações / ocorrências (arm_partidas_observacoes.sql) ──
export const salvarPartida = async (dados) => ok(await supabase.from('arm_partidas').insert(dados).select().single())
export const excluirPartida = async (id) => ok(await supabase.from('arm_partidas').delete().eq('id', id).select('id').single())
export const salvarObservacao = async (dados) => ok(await supabase.from('arm_observacoes').insert(dados).select().single())
export const excluirObservacao = async (id) => ok(await supabase.from('arm_observacoes').delete().eq('id', id).select('id').single())
export const PARTIDA = {
  feita: { label: 'Feita na semana', cor: 'bg-emerald-50 text-emerald-700' },
  pendente: { label: 'Pendente na semana', cor: 'bg-amber-100 text-amber-800' },
  atrasada: { label: 'Sem partida há +1 semana', cor: 'bg-red-100 text-red-700' },
}

// ── Regras do armazenamento (engrenagem; null = volta ao padrão do BT-096-26) ──
export async function salvarRegras(regras) {
  ok(await supabase.from('arm_config').update({ regras, regras_em: new Date().toISOString(), regras_por: await email() }).eq('id', 1).select('id').single())
}

// ── Entrada automática pelo estoque do Dealer.net (backend /api/armazenamento; o token vai sozinho no fetch) ──
// Só acrescenta veículos novos (estoque CM); nunca exclui nem encerra. Também roda sozinho 1 vez por dia (07:00).
const API = `${import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'}/api/armazenamento`
export async function atualizarEstoque() {
  const r = await fetch(`${API}/atualizar-estoque`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `o servidor respondeu ${r.status}`)
  return j
}
export const lerUltimaImportacao = async () => ok(await supabase.from('arm_config').select('import_em, import_resultado').eq('id', 1).single())
// "Ciente" no veículo incluído pelo Dealer.net (some o aviso de novo)
export async function marcarCiente(id) {
  const em = await email()
  return ok(await supabase.from('arm_veiculos').update({ novo_conferido_em: new Date().toISOString(), novo_conferido_por: em }).eq('id', id).select('id').single())
}
