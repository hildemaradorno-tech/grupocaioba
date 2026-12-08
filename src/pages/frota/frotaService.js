import { supabase } from '../../services/supabaseClient'

// Controle de Processos › Controle de Frota (08/12/2026). Tabelas frota_* e vw_frota_licenciamento: supabase/migrations/frota.sql
// e frota_licenciamento_crlv.sql. Quem grava é conferido no banco (ou no backend, no CRLV-e); a tela só esconde os botões.

export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']
export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
export const SITUACAO = {
  em_uso: { label: 'Em uso', cor: 'bg-green-50 text-green-700 border-green-200' },
  vendido: { label: 'Vendido', cor: 'bg-slate-100 text-slate-500 border-slate-200' },
  baixado: { label: 'Fora da frota', cor: 'bg-slate-100 text-slate-500 border-slate-200' },
}
export const STATUS_LIC = {
  vencido: { label: 'Vencido', cor: 'bg-red-50 text-red-700 border-red-200' },
  a_vencer: { label: 'A vencer', cor: 'bg-amber-50 text-amber-700 border-amber-200' },
  no_prazo: { label: 'No prazo', cor: 'bg-blue-50 text-blue-700 border-blue-200' },
  licenciado: { label: 'Licenciado', cor: 'bg-green-50 text-green-700 border-green-200' },
  isento: { label: 'Emplacado no ano', cor: 'bg-slate-100 text-slate-600 border-slate-200' },
}

export const dataBr = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—')
export const dataHoraBr = (d) => (d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Campo_Grande', dateStyle: 'short', timeStyle: 'short' }) : '—')
export const numero = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'))
export const hojeIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Campo_Grande' }).format(new Date())
export const normalizarPlaca = (p) => String(p || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7)
export const placaValida = (p) => /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(p)

function ok({ data, error }) {
  if (!error) return data
  if (error.code === '23505' && /placa/.test(error.message)) throw new Error('já existe um veículo com esta placa.')
  if (error.code === '23503' && /frota_licenciamentos/.test(error.message)) throw new Error('o veículo tem CRLV-e anexado e não pode ser excluído. Mude a situação para Vendido ou Fora da frota.')
  if (error.code === '42501' || error.code === 'PGRST116') throw new Error('sem permissão para esta ação ou para a empresa do veículo.')
  throw new Error(error.message)
}

// O Supabase devolve no máximo 1000 linhas por pedido: lê em páginas (o histórico de KM cresce todo mês)
async function lerTudo(montar) {
  const tudo = []
  for (let i = 0; ; i += 1000) {
    const parte = ok(await montar().range(i, i + 999))
    tudo.push(...parte)
    if (parte.length < 1000) return tudo
  }
}

export async function carregarFrota() {
  const [veiculos, condutores, km, licenciamentos] = await Promise.all([
    lerTudo(() => supabase.from('frota_veiculos').select('*').order('placa')),
    lerTudo(() => supabase.from('frota_condutores').select('*').order('data_inicio', { ascending: false }).order('criado_em', { ascending: false }).order('id')),
    lerTudo(() => supabase.from('frota_km').select('id, veiculo_id, data, km, criado_por').order('data', { ascending: false }).order('id')),
    lerTudo(() => supabase.from('vw_frota_licenciamento').select('*').order('prazo').order('placa')),
  ])
  return { veiculos, condutores, km, licenciamentos }
}

export const listarFuncionariosAtivos = () => lerTudo(() => supabase.from('dim_funcionarios')
  .select('id, nome_funcionario, empresa_nome, cargo_nome').eq('ativo', true).order('nome_funcionario').order('id'))

export async function salvarVeiculo(id, dados) {
  if (!id) return ok(await supabase.from('frota_veiculos').insert(dados).select().single())
  const { data } = await supabase.auth.getSession()
  return ok(await supabase.from('frota_veiculos')
    .update({ ...dados, atualizado_em: new Date().toISOString(), atualizado_por: data?.session?.user?.email || null })
    .eq('id', id).select().single())
}
// .select().single() nas exclusões: sem permissão o banco não apaga nada e também não dá erro sozinho
const excluir = (tabela) => async (id) => ok(await supabase.from(tabela).delete().eq('id', id).select('id').single())
export const excluirVeiculo = excluir('frota_veiculos')
export const excluirCondutor = excluir('frota_condutores')
export const excluirKm = excluir('frota_km')

export const trocarCondutor = async (veiculoId, funcionarioId, data, observacao) => ok(await supabase.rpc('frota_trocar_condutor',
  { p_veiculo: veiculoId, p_funcionario: funcionarioId || null, p_data: data, p_observacao: observacao || null }))

export const lancarKm = async (linhas) => ok(await supabase.from('frota_km').upsert(linhas, { onConflict: 'veiculo_id,data' }).select('id'))

export const lerPrazos = async () => ok(await supabase.from('frota_licenciamento_prazos').select('*'))
export const salvarPrazos = async (uf, meses) => ok(await supabase.from('frota_licenciamento_prazos')
  .upsert(meses.map((mes, final) => ({ uf, final, mes })), { onConflict: 'uf,final' }).select('uf'))
export const excluirPrazosUf = async (uf) => ok(await supabase.from('frota_licenciamento_prazos').delete().eq('uf', uf).neq('uf', 'BR').select('uf'))

export const lerConfig = async () => ok(await supabase.from('frota_config').select('*').eq('id', 1).single())
export const salvarConfig = async (dados) => ok(await supabase.from('frota_config').update(dados).eq('id', 1).select('id').single())
export const listarUsuarios = async () => ok(await supabase.from('usuarios').select('id, nome, nome_completo, email, ativo').order('nome'))
  .filter(u => u.ativo !== false && u.email)

// ── CRLV-e (backend /api/frota; o token vai sozinho no fetch, ver supabaseClient) ──
const API = `${import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'}/api/frota`
async function api(caminho, corpo) {
  const r = await fetch(`${API}${caminho}`, corpo
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {})
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `o servidor respondeu ${r.status}`)
  return j
}
const base64 = (file) => new Promise((resolve, reject) => {
  const l = new FileReader()
  l.onload = () => resolve(String(l.result).split(',')[1] || '')
  l.onerror = () => reject(new Error('não foi possível ler o arquivo.'))
  l.readAsDataURL(file)
})
export async function anexarCrlv(linha, file, observacao) {
  if (file.size > 5 * 1024 * 1024) throw new Error('o PDF passa de 5 MB.')
  return api('/documentos', { veiculo_id: linha.veiculo_id, exercicio: linha.exercicio, nome: file.name, observacao, conteudo: await base64(file) })
}
export const linkCrlv = async (id) => (await api(`/documentos/${id}/link`)).url
export const conferirCrlv = (id, aprovar, motivo) => api(`/documentos/${id}/conferir`, { aprovar, motivo })
