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
  sem_prazo: { label: 'Sem prazo cadastrado', cor: 'bg-purple-50 text-purple-700 border-purple-200' },
}

export const STATUS_IPVA = {
  vencido: { label: 'Vencido', cor: 'bg-red-50 text-red-700 border-red-200' },
  a_vencer: { label: 'A vencer', cor: 'bg-amber-50 text-amber-700 border-amber-200' },
  no_prazo: { label: 'No prazo', cor: 'bg-blue-50 text-blue-700 border-blue-200' },
  pago: { label: 'Pago', cor: 'bg-green-50 text-green-700 border-green-200' },
  isento: { label: 'Isento', cor: 'bg-slate-100 text-slate-600 border-slate-200' },
  emplacado: { label: 'Emplacado no ano', cor: 'bg-slate-100 text-slate-600 border-slate-200' },
  sem_prazo: { label: 'Sem prazo cadastrado', cor: 'bg-purple-50 text-purple-700 border-purple-200' },
}
export const moeda = (n) => (n == null || n === '' ? '—' : Number(n).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))

export const dataBr = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—')
export const dataHoraBr = (d) => (d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Campo_Grande', dateStyle: 'short', timeStyle: 'short' }) : '—')
export const numero = (n) => (n == null ? '—' : Number(n).toLocaleString('pt-BR'))
export const hojeIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Campo_Grande' }).format(new Date())
export const normalizarPlaca = (p) => String(p || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 7)
export const placaValida = (p) => /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(p)

function ok({ data, error }) {
  if (!error) return data
  if (error.code === '23505' && /placa/.test(error.message)) throw new Error('já existe um veículo com esta placa.')
  if (error.code === '23505' && /frota_multas_auto/.test(error.message)) throw new Error('já existe multa com este auto de infração neste órgão.')
  if (error.code === '23503' && /frota_licenciamentos|frota_ipva|frota_multas|frota_seguros/.test(error.message)) throw new Error('o veículo tem CRLV-e, IPVA, multa ou seguro registrados e não pode ser excluído. Mude a situação para Vendido ou Fora da frota.')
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
  const [veiculos, condutores, km, licenciamentos, ipva, multas, multaAnexos, seguros] = await Promise.all([
    lerTudo(() => supabase.from('frota_veiculos').select('*').order('placa')),
    lerTudo(() => supabase.from('frota_condutores').select('*').order('data_inicio', { ascending: false }).order('criado_em', { ascending: false }).order('id')),
    lerTudo(() => supabase.from('frota_km').select('id, veiculo_id, data, km, criado_por').order('data', { ascending: false }).order('id')),
    lerTudo(() => supabase.from('vw_frota_licenciamento').select('*').order('prazo').order('placa')),
    lerTudo(() => supabase.from('vw_frota_ipva').select('*').order('placa').order('exercicio').order('numero')),
    lerTudo(() => supabase.from('vw_frota_multas').select('*').order('data_infracao', { ascending: false }).order('id')),
    lerTudo(() => supabase.from('frota_multa_anexos').select('id, multa_id, tipo, status, arquivo_nome, arquivo_tipo, observacao, criado_por, criado_em, conferido_por, conferido_em, motivo_recusa')
      .neq('status', 'substituido').order('criado_em', { ascending: false }).order('id')),
    lerTudo(() => supabase.from('vw_frota_seguros').select('*').order('vigencia_inicio', { ascending: false }).order('id')),
  ])
  return { veiculos, condutores, km, licenciamentos, ipva, multas, multaAnexos, seguros }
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

// nomeExterno (21/12/2026): condutor que não é funcionário, nome digitado (funcionarioId vazio)
export const trocarCondutor = async (veiculoId, funcionarioId, data, observacao, nomeExterno, tipoExterno) => ok(await supabase.rpc('frota_trocar_condutor',
  { p_veiculo: veiculoId, p_funcionario: funcionarioId || null, p_data: data, p_observacao: observacao || null, p_nome_externo: nomeExterno || null,
    p_tipo_externo: tipoExterno || 'terceiro' }))
// Tipo do condutor (21/12/2026): Funcionário (seletor dos ativos), Terceiro ou PJ (nome digitado, em maiúsculas)
export const TIPOS_CONDUTOR = [['funcionario', 'Funcionário'], ['terceiro', 'Terceiro'], ['pj', 'PJ']]
export const rotuloTipoExterno = (t) => (t === 'pj' ? 'PJ' : 'Terceiro')

export const lancarKm = async (linhas) => ok(await supabase.from('frota_km').upsert(linhas, { onConflict: 'veiculo_id,data' }).select('id'))

export const lerPrazos = async () => ok(await supabase.from('frota_licenciamento_prazos').select('*'))
// linhas: índice = final da placa, { mes, dia } (dia null = último dia do mês)
export const salvarPrazos = async (uf, ano, linhas) => ok(await supabase.from('frota_licenciamento_prazos')
  .upsert(linhas.map(({ mes, dia }, final) => ({ uf, ano, final, mes, dia: dia || null })), { onConflict: 'uf,ano,final' }).select('uf'))
export const excluirPrazos = async (uf, ano) => ok(await supabase.from('frota_licenciamento_prazos').delete().eq('uf', uf).eq('ano', ano).select('uf'))

// IPVA: data completa por estado/ano/final (MS chega a vencer em dezembro do ano anterior) e idade de isenção por estado
export const lerPrazosIpva = async () => {
  const [prazos, estados] = await Promise.all([supabase.from('frota_ipva_prazos').select('*'), supabase.from('frota_ipva_estados').select('*')])
  return { prazos: ok(prazos), estados: ok(estados) }
}
export async function salvarPrazosIpva(uf, ano, datas, isencaoAnos) {
  ok(await supabase.from('frota_ipva_estados').upsert({ uf, isencao_anos: isencaoAnos || null }, { onConflict: 'uf' }).select('uf'))
  return ok(await supabase.from('frota_ipva_prazos').upsert(datas.map((vencimento, final) => ({ uf, ano, final, vencimento })), { onConflict: 'uf,ano,final' }).select('uf'))
}
export const excluirPrazosIpva = async (uf, ano) => ok(await supabase.from('frota_ipva_prazos').delete().eq('uf', uf).eq('ano', ano).select('uf'))

export const lerConfig = async () => ok(await supabase.from('frota_config').select('*').eq('id', 1).single())
export const salvarConfig = async (dados) => ok(await supabase.from('frota_config').update(dados).eq('id', 1).select('id').single())
export const listarUsuarios = async () => ok(await supabase.from('usuarios').select('id, nome, nome_completo, email, ativo').order('nome'))
  .filter(u => u.ativo !== false && u.email)

// ── CRLV-e (backend /api/frota; o token vai sozinho no fetch, ver supabaseClient) ──
const API = `${import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'}/api/frota`
async function api(caminho, corpo, method = 'POST') {
  const r = await fetch(`${API}${caminho}`, corpo
    ? { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {})
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `o servidor respondeu ${r.status}`)
  return j
}
// Arquivos do Controle de Frota: no máximo 2 MB (pedido de 10/12/2026; o backend confere de novo)
export const LIMITE_ARQUIVO = 2 * 1024 * 1024
export const avisoTamanho = (file) => `o arquivo "${file.name}" tem ${(file.size / 1024 / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB e o limite é 2 MB. Diminua o tamanho do arquivo (escaneie em resolução menor, comprima o PDF ou tire a foto em qualidade menor) e anexe de novo.`
// Só PDF, JPG e PNG em todos os documentos do Controle de Frota (o backend confere pelo conteúdo)
export const ACEITOS = 'application/pdf,.pdf,image/jpeg,.jpg,.jpeg,image/png,.png'
const tipoAceito = (file) => ['application/pdf', 'image/jpeg', 'image/png'].includes(file.type) || /\.(pdf|jpe?g|png)$/i.test(file.name)
// onChange do <input type="file">: avisa na hora e limpa o campo quando o tipo não serve ou passa do limite
export function escolherArquivo(e, setArquivo) {
  const file = e.target.files?.[0] || null
  if (file && !tipoAceito(file)) {
    alert(`Atenção: o arquivo "${file.name}" não é aceito. Envie só PDF, JPG ou PNG.`)
    e.target.value = ''
    return setArquivo(null)
  }
  if (file && file.size > LIMITE_ARQUIVO) {
    alert(`Atenção: ${avisoTamanho(file)}`)
    e.target.value = ''
    return setArquivo(null)
  }
  setArquivo(file)
}
const base64 = (file) => new Promise((resolve, reject) => {
  const l = new FileReader()
  l.onload = () => resolve(String(l.result).split(',')[1] || '')
  l.onerror = () => reject(new Error('não foi possível ler o arquivo.'))
  l.readAsDataURL(file)
})
export async function anexarCrlv(linha, file, observacao) {
  if (file.size > LIMITE_ARQUIVO) throw new Error(avisoTamanho(file))
  return api('/documentos', { veiculo_id: linha.veiculo_id, exercicio: linha.exercicio, nome: file.name, observacao, conteudo: await base64(file) })
}
export const linkCrlv = (id) => api(`/documentos/${id}/link`) // { url, tipo }
export const conferirCrlv = (id, aprovar, motivo) => api(`/documentos/${id}/conferir`, { aprovar, motivo })

// ── IPVA (backend /api/frota/ipva) ──
export async function anexarComprovanteIpva(linha, file, observacao) {
  if (file.size > LIMITE_ARQUIVO) throw new Error(avisoTamanho(file))
  return api('/ipva/comprovantes', { veiculo_id: linha.veiculo_id, exercicio: linha.exercicio, parcela_id: linha.parcela_id || null, nome: file.name, observacao, conteudo: await base64(file) })
}
export const linkComprovanteIpva = (id) => api(`/ipva/comprovantes/${id}/link`)
export const conferirComprovanteIpva = (id, aprovar, motivo) => api(`/ipva/comprovantes/${id}/conferir`, { aprovar, motivo })
// parcelas: [{ id?, vencimento, valor }]; lista vazia = volta para a cota única
export const salvarParcelasIpva = (veiculoId, exercicio, parcelas) => api('/ipva/parcelas', { veiculo_id: veiculoId, exercicio, parcelas }, 'PUT')

// ── Multas: cadastro direto (RLS frota/multas criar/editar); anexos, vale e exclusão pelo backend /api/frota/multas ──
export async function salvarMulta(id, dados) {
  if (!id) return ok(await supabase.from('frota_multas').insert(dados).select('id').single())
  const { data } = await supabase.auth.getSession()
  return ok(await supabase.from('frota_multas')
    .update({ ...dados, atualizado_em: new Date().toISOString(), atualizado_por: data?.session?.user?.email || null })
    .eq('id', id).select('id').single())
}
export const excluirMulta = (id) => api(`/multas/${id}`, {}, 'DELETE')
export const limparInfoMulta = (id, item) => api(`/multas/${id}/limpar`, { item })
export async function anexarDocMulta(multaId, tipo, file, observacao) {
  if (file.size > LIMITE_ARQUIVO) throw new Error(avisoTamanho(file))
  return api(`/multas/${multaId}/anexos`, { tipo, nome: file.name, observacao, conteudo: await base64(file) })
}
export const linkDocMulta = (id) => api(`/multas/anexos/${id}/link`)
export const conferirDocMulta = (id, aprovar, motivo) => api(`/multas/anexos/${id}/conferir`, { aprovar, motivo })
export const registrarVale = (multaId, periodo, valor, filial, observacao) => api(`/multas/${multaId}/vale`, { periodo, valor, filial, observacao })

// ── Códigos de infração (frota_infracoes; carga oficial RENAINF pelo backend, códigos que faltam cadastrados à mão) ──
// Valores do art. 258 do CTB (Lei 13.281/2016); a multa = valor da gravidade × multiplicador da infração
export const VALOR_GRAVIDADE = { leve: 88.38, media: 130.16, grave: 195.23, gravissima: 293.47 }
export const valorInfracao = (i) => (i?.gravidade ? Math.round(VALOR_GRAVIDADE[i.gravidade] * Number(i.multiplicador || 1) * 100) / 100 : null)
// "746-3/0", "746-30", "7463 0", "74630" → { codigo: '7463', desdobramento: 0 }; "7463" → desdobramento null (escolher)
export function lerCodigoInfracao(texto) {
  const d = String(texto || '').replace(/\D/g, '')
  if (d.length === 4) return { codigo: d, desdobramento: null }
  if (d.length === 5) return { codigo: d.slice(0, 4), desdobramento: Number(d[4]) }
  return null
}
export const codigoTexto = (codigo, desd) => `${codigo.slice(0, 3)}-${codigo[3]}/${desd ?? 0}`
export const lerInfracoes = () => lerTudo(() => supabase.from('frota_infracoes').select('*').order('codigo').order('desdobramento'))
export const salvarInfracaoManual = async (linha) => ok(await supabase.from('frota_infracoes').insert({ ...linha, origem: 'manual' }).select('codigo').single())
export const atualizarCodigosInfracao = () => api('/infracoes/atualizar', {})

// ── Seguros (15/12/2026): cadastro direto pela tela (RLS com as ações); apólice e exclusão pelo backend ──
export const STATUS_SEGURO = {
  vigente: { label: 'Vigente', cor: 'bg-green-50 text-green-700 border-green-200' },
  a_vencer: { label: 'Vence em 30 dias', cor: 'bg-amber-50 text-amber-700 border-amber-200' },
  vencido: { label: 'Vencido', cor: 'bg-red-50 text-red-700 border-red-200' },
  renovado: { label: 'Renovado', cor: 'bg-slate-100 text-slate-600 border-slate-200' },
  cancelado: { label: 'Cancelado', cor: 'bg-slate-100 text-slate-600 border-slate-200' },
  nao_renovado: { label: 'Não renovado', cor: 'bg-slate-100 text-slate-600 border-slate-200' },
}
// situação do pagamento do seguro (15/12/2026)
export const PAGAMENTO_SEGURO = {
  em_andamento: { label: 'Em andamento', cor: 'bg-blue-50 text-blue-700 border-blue-200' },
  quitado: { label: 'Quitado', cor: 'bg-green-50 text-green-700 border-green-200' },
  cancelado: { label: 'Cancelado', cor: 'bg-slate-100 text-slate-600 border-slate-200' },
}
export const FORMA_PAGAMENTO = { boleto: 'Boleto', debito: 'Débito', cartao: 'Cartão de crédito', a_vista: 'À vista', pix: 'PIX' }
export async function salvarSeguro(id, dados) {
  if (!id) return ok(await supabase.from('frota_seguros').insert(dados).select('id').single())
  const { data } = await supabase.auth.getSession()
  return ok(await supabase.from('frota_seguros')
    .update({ ...dados, atualizado_em: new Date().toISOString(), atualizado_por: data?.session?.user?.email || null })
    .eq('id', id).select('id').single())
}
export const excluirSeguro = (id) => api(`/seguros/${id}`, {}, 'DELETE')
export async function anexarApolice(id, file) {
  if (file.size > LIMITE_ARQUIVO) throw new Error(avisoTamanho(file))
  return api(`/seguros/${id}/apolice`, { nome: file.name, conteudo: await base64(file) })
}
export const linkApolice = (id) => api(`/seguros/${id}/apolice/link`) // { url, tipo }
export const excluirApolice = (id) => api(`/seguros/${id}/apolice`, {}, 'DELETE')
