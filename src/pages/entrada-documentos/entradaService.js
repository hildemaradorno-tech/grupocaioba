// Controle de Processos › Lançamento de Entrada de Documentos (29/12/2026).
// Tudo pelo backend (/api/entrada-documentos): ele confere menu, ação e empresa. O token vai sozinho no fetch.
export const MENU = 'entrada-documentos'
const API = `${import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'}/api/entrada-documentos`

async function pedir(caminho, metodo = 'GET', corpo) {
  const r = await fetch(API + caminho, { method: metodo, ...(corpo !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {}) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || `o servidor respondeu ${r.status}`)
  return j
}

export const listarColuna = (status, filtros, pagina = 0) => {
  const p = new URLSearchParams({ status, pagina })
  for (const [k, v] of Object.entries(filtros)) if (Array.isArray(v) ? v.length : v) p.set(k, Array.isArray(v) ? v.join(',') : v)
  return pedir(`/documentos?${p}`)
}
export const lerDocumento = (id) => pedir(`/documentos/${id}`)
export const agir = (id, acao, corpo = {}) => pedir(`/documentos/${id}/${acao}`, 'POST', corpo)
export const lerSituacao = () => pedir('/situacao')
export const atualizar = () => pedir('/atualizar', 'POST', {})
export const lerApoio = () => pedir('/apoio')
export const listarRegras = () => pedir('/regras')
export const salvarRegra = (id, regra) => (id ? pedir(`/regras/${id}`, 'PUT', regra) : pedir('/regras', 'POST', regra))
export const criarRegras = (regras) => pedir('/regras', 'POST', { regras })
export const importarPlanilha = (arquivo, gravar) => pedir('/regras/planilha', 'POST', { arquivo, gravar })
export const excluirRegra = (id) => pedir(`/regras/${id}`, 'DELETE')
export const lerSugestoes = () => pedir('/sugestoes')
export const lerConfig = () => pedir('/config')
export const salvarConfig = (c) => pedir('/config', 'PUT', c)

export async function baixarXml(doc) {
  const r = await fetch(`${API}/documentos/${doc.id}/xml`)
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `o servidor respondeu ${r.status}`)
  const url = URL.createObjectURL(await r.blob())
  const a = Object.assign(document.createElement('a'), { href: url, download: `${doc.chave}.xml` })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const TIPOS = {
  NFE: { label: 'NF-e', cor: 'bg-blue-100 text-blue-800' },
  CTE: { label: 'CT-e', cor: 'bg-violet-100 text-violet-800' },
  NFSE: { label: 'NFS-e', cor: 'bg-teal-100 text-teal-800' },
  DESCONHECIDO: { label: 'Não reconhecido', cor: 'bg-slate-200 text-slate-700' },
}
// Colunas do quadro, na ordem do processo
export const COLUNAS = [
  { id: 'recebido', label: 'Recebido', dica: 'XML lido, aguardando conferência', cor: 'border-slate-400' },
  { id: 'divergencia', label: 'Divergência', dica: 'Alguma conferência obrigatória não passou: precisa de uma pessoa', cor: 'border-amber-500' },
  { id: 'fila', label: 'Fila do robô', dica: 'Conciliado com a regra, aguardando o robô', cor: 'border-blue-500' },
  { id: 'lancando', label: 'Lançando', dica: 'O robô está lançando agora', cor: 'border-indigo-500' },
  { id: 'lancado', label: 'Lançado', dica: 'Lançado pelo robô, à mão ou já estava no sistema (últimos 7 dias)', cor: 'border-emerald-500' },
  { id: 'erro', label: 'Erro no lançamento', dica: 'O robô não concluiu: confira no sistema antes de reenviar', cor: 'border-red-500' },
]
export const STATUS = { ...Object.fromEntries(COLUNAS.map(c => [c.id, c.label])), ignorado: 'Ignorado' }
export const SITUACAO_CONF = {
  ok: { label: 'OK', cor: 'bg-emerald-100 text-emerald-800' },
  reprovada: { label: 'Reprovada', cor: 'bg-red-100 text-red-800' },
  sem_fonte: { label: 'Sem fonte', cor: 'bg-amber-100 text-amber-800' },
  encontrada: { label: 'Já lançada', cor: 'bg-blue-100 text-blue-800' },
}
export const MODOS = { desligado: 'Desligado', teste: 'Teste (só envio manual)', automatico: 'Automático' }
export const dinheiro = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
export const dataBr = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—')
export const dataHora = (d) => (d ? new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Campo_Grande', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—')
export const diasParado = (d) => Math.max(0, Math.floor((Date.now() - Date.parse(d.status_em)) / 86400000))
export const cnpjBr = (c) => (/^[A-Z0-9]{14}$/.test(c || '') ? c.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, '$1.$2.$3/$4-$5') : /^\d{11}$/.test(c || '') ? c.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4') : c || '—')
