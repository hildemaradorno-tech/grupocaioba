// Controle de Frota › IPVA (10/12/2026): parcelas e comprovantes de pagamento. Única porta de escrita de
// frota_ipva_parcelas e frota_ipva_comprovantes. Sem parcelas, o exercício é a cota única (comprovante com parcela_id null).
// Conferir exige pessoa diferente de quem anexou, exceto administrador (também é regra do banco).
import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { getSupabaseAdmin } from '../services/supabaseAdmin.js'
import { requireAcao } from '../middleware/authMiddleware.js'

const router = Router()
const BUCKET = 'frota-ipva'
const LIMITE = 2 * 1024 * 1024 // limite dos arquivos do Controle de Frota (10/12/2026)
const MAX_PARCELAS = 12
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const DATA = /^\d{4}-\d{2}-\d{2}$/

class Recusa extends Error { constructor(status, msg) { super(msg); this.status = status } }
const wrap = (fn) => async (req, res) => {
  try { res.json(await fn(req)) } catch (e) {
    if (!e.status) console.error('[frota/ipva]', e.message)
    res.status(e.status || 500).json({ error: e.message })
  }
}
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data }
const autor = (req) => String(req.user.emailReal || req.user.email).toLowerCase()

// Tipo pelo conteúdo, não pelo nome do arquivo
function tipoDoArquivo(buffer) {
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') return ['application/pdf', 'pdf']
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return ['image/jpeg', 'jpg']
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ['image/png', 'png']
  return null
}

async function conferirEmpresa(req, empresaId) {
  if (req.perfil.is_admin) return
  const liberada = ok(await getSupabaseAdmin().from('permissoes_empresa_usuario').select('empresa_id')
    .eq('usuario_id', req.perfil.id).eq('empresa_id', empresaId).limit(1))
  if (!liberada.length) throw new Recusa(403, 'Sem permissão para a empresa deste veículo.')
}
async function lerVeiculo(req, id) {
  if (!UUID.test(id || '')) throw new Recusa(400, 'Veículo inválido.')
  const v = ok(await getSupabaseAdmin().from('frota_veiculos').select('id, placa, empresa_id').eq('id', id).maybeSingle())
  if (!v) throw new Recusa(404, 'Veículo não encontrado.')
  await conferirEmpresa(req, v.empresa_id)
  return v
}
const lerExercicio = (valor) => {
  const n = Number(valor)
  if (!Number.isInteger(n) || n < 2000 || n > 2100) throw new Recusa(400, 'Exercício inválido.')
  return n
}
async function lerComprovante(req) {
  if (!UUID.test(req.params.id)) throw new Recusa(400, 'Comprovante inválido.')
  const doc = ok(await getSupabaseAdmin().from('frota_ipva_comprovantes').select('*, frota_veiculos(empresa_id)').eq('id', req.params.id).maybeSingle())
  if (!doc) throw new Recusa(404, 'Comprovante não encontrado.')
  await conferirEmpresa(req, doc.frota_veiculos.empresa_id)
  return doc
}

// PUT /api/frota/ipva/parcelas { veiculo_id, exercicio, parcelas: [{ id?, vencimento, valor }] }
// Lista vazia = volta para a cota única. Parcela com comprovante aguardando ou aprovado não muda nem sai.
router.put('/parcelas', requireAcao('frota/ipva', 'parcelar'), wrap(async (req) => {
  const sb = getSupabaseAdmin()
  const veiculo = await lerVeiculo(req, req.body?.veiculo_id)
  const exercicio = lerExercicio(req.body?.exercicio)
  const pedidas = Array.isArray(req.body?.parcelas) ? req.body.parcelas : null
  if (!pedidas || pedidas.length > MAX_PARCELAS) throw new Recusa(400, `Informe até ${MAX_PARCELAS} parcelas.`)
  const novas = pedidas.map(p => {
    const valor = p.valor === '' || p.valor == null ? null : Number(p.valor)
    if (!DATA.test(p.vencimento || '') || Number.isNaN(new Date(p.vencimento).getTime())) throw new Recusa(400, 'Toda parcela precisa de data de vencimento.')
    if (valor != null && (!Number.isFinite(valor) || valor < 0)) throw new Recusa(400, 'Valor de parcela inválido.')
    if (p.id != null && !UUID.test(p.id)) throw new Recusa(400, 'Parcela inválida.')
    return { id: p.id || null, vencimento: p.vencimento, valor: valor == null ? null : Math.round(valor * 100) / 100 }
  })

  const [atuais, docs] = await Promise.all([
    sb.from('frota_ipva_parcelas').select('id, vencimento, valor').eq('veiculo_id', veiculo.id).eq('exercicio', exercicio),
    sb.from('frota_ipva_comprovantes').select('id, parcela_id, status, arquivo_path').eq('veiculo_id', veiculo.id).eq('exercicio', exercicio),
  ]).then(r => r.map(ok))
  const valendo = docs.filter(d => ['aguardando', 'aprovado'].includes(d.status))
  if (valendo.some(d => !d.parcela_id)) throw new Recusa(409, 'A cota única já tem comprovante anexado. Recuse o comprovante antes de parcelar.')
  const travadas = new Set(valendo.map(d => d.parcela_id))
  const porId = new Map(atuais.map(p => [p.id, p]))
  for (const n of novas) if (n.id && !porId.has(n.id)) throw new Recusa(409, 'As parcelas mudaram. Atualize a tela.')
  for (const id of travadas) {
    const nova = novas.find(n => n.id === id)
    const atual = porId.get(id)
    if (!nova || nova.vencimento !== atual.vencimento || (nova.valor ?? null) !== (atual.valor == null ? null : Number(atual.valor))) {
      throw new Recusa(409, `A parcela de ${atual.vencimento.split('-').reverse().join('/')} tem comprovante e não pode mudar nem sair.`)
    }
  }

  const sair = atuais.filter(p => !travadas.has(p.id) && !novas.some(n => n.id === p.id)).map(p => p.id)
  if (sair.length) {
    const arquivos = docs.filter(d => sair.includes(d.parcela_id)).map(d => d.arquivo_path)
    ok(await sb.from('frota_ipva_parcelas').delete().in('id', sair)) // comprovantes recusados/substituídos saem junto (cascade)
    if (arquivos.length) await sb.storage.from(BUCKET).remove(arquivos)
  }
  for (const n of novas.filter(n => n.id && !travadas.has(n.id))) {
    ok(await sb.from('frota_ipva_parcelas').update({ vencimento: n.vencimento, valor: n.valor }).eq('id', n.id))
  }
  const inserir = novas.filter(n => !n.id).map(n => ({ veiculo_id: veiculo.id, exercicio, vencimento: n.vencimento, valor: n.valor, criado_por: autor(req) }))
  if (inserir.length) ok(await sb.from('frota_ipva_parcelas').insert(inserir))
  // voltou para a cota única: comprovantes recusados de parcelas antigas já saíram; os da cota única continuam
  return { ok: true }
}))

// POST /api/frota/ipva/comprovantes { veiculo_id, exercicio, parcela_id|null, nome, conteudo (base64), observacao }
router.post('/comprovantes', requireAcao('frota/ipva', 'anexar'), wrap(async (req) => {
  const sb = getSupabaseAdmin()
  const veiculo = await lerVeiculo(req, req.body?.veiculo_id)
  const exercicio = lerExercicio(req.body?.exercicio)
  const parcelaId = req.body?.parcela_id || null
  const { nome, conteudo, observacao } = req.body || {}
  if (typeof conteudo !== 'string') throw new Recusa(400, 'Arquivo inválido.')
  const parcelas = ok(await sb.from('frota_ipva_parcelas').select('id').eq('veiculo_id', veiculo.id).eq('exercicio', exercicio))
  if (parcelaId ? !parcelas.some(p => p.id === parcelaId) : parcelas.length) throw new Recusa(409, 'As parcelas deste exercício mudaram. Atualize a tela.')

  const buffer = Buffer.from(conteudo, 'base64')
  if (buffer.length > LIMITE) throw new Recusa(400, 'O arquivo passa de 2 MB. Diminua o tamanho do arquivo (escaneie em resolução menor, comprima o PDF ou tire a foto em qualidade menor) e anexe de novo.')
  const tipo = tipoDoArquivo(buffer)
  if (!tipo) throw new Recusa(400, 'Envie o comprovante em PDF, JPG ou PNG.')

  let busca = sb.from('frota_ipva_comprovantes').select('id, status').eq('veiculo_id', veiculo.id).eq('exercicio', exercicio).in('status', ['aguardando', 'aprovado'])
  busca = parcelaId ? busca.eq('parcela_id', parcelaId) : busca.is('parcela_id', null)
  const valendo = ok(await busca.maybeSingle())
  if (valendo?.status === 'aprovado') throw new Recusa(409, 'Este pagamento já tem comprovante conferido.')

  const path = `${veiculo.id}/${exercicio}-${parcelaId || 'cota-unica'}-${randomUUID()}.${tipo[1]}`
  ok(await sb.storage.from(BUCKET).upload(path, buffer, { contentType: tipo[0] }))
  try {
    if (valendo) {
      const trocado = ok(await sb.from('frota_ipva_comprovantes').update({ status: 'substituido' }).eq('id', valendo.id).eq('status', 'aguardando').select('id'))
      if (!trocado.length) throw new Recusa(409, 'O comprovante anterior acabou de ser conferido. Atualize a tela.')
    }
    ok(await sb.from('frota_ipva_comprovantes').insert({
      veiculo_id: veiculo.id, exercicio, parcela_id: parcelaId, arquivo_path: path, arquivo_tipo: tipo[0],
      arquivo_nome: String(nome || `comprovante.${tipo[1]}`).slice(0, 200),
      observacao: String(observacao || '').trim().slice(0, 500) || null, criado_por: autor(req),
    }))
  } catch (e) {
    await sb.storage.from(BUCKET).remove([path])
    if (valendo) await sb.from('frota_ipva_comprovantes').update({ status: 'aguardando' }).eq('id', valendo.id).eq('status', 'substituido')
    throw e
  }
  return { ok: true }
}))

// GET /api/frota/ipva/comprovantes/:id/link — link temporário (10 min)
router.get('/comprovantes/:id/link', wrap(async (req) => {
  const doc = await lerComprovante(req)
  const { signedUrl } = ok(await getSupabaseAdmin().storage.from(BUCKET).createSignedUrl(doc.arquivo_path, 600))
  return { url: signedUrl, tipo: doc.arquivo_tipo }
}))

// POST /api/frota/ipva/comprovantes/:id/conferir { aprovar, motivo } — recusar também desfaz uma aprovação errada
router.post('/comprovantes/:id/conferir', requireAcao('frota/ipva', 'conferir'), wrap(async (req) => {
  const doc = await lerComprovante(req)
  const aprovar = req.body?.aprovar === true
  const motivo = String(req.body?.motivo || '').trim().slice(0, 500)
  const quem = autor(req)
  if (aprovar && !req.perfil.is_admin && doc.criado_por.toLowerCase() === quem) throw new Recusa(403, 'Quem anexou o comprovante não pode conferir. Peça a conferência de outra pessoa.')
  if (!aprovar && !motivo) throw new Recusa(400, 'Informe o motivo da recusa.')
  if (!(aprovar ? ['aguardando'] : ['aguardando', 'aprovado']).includes(doc.status)) throw new Recusa(409, 'Este comprovante já foi conferido. Atualize a tela.')
  const feito = ok(await getSupabaseAdmin().from('frota_ipva_comprovantes')
    .update({ status: aprovar ? 'aprovado' : 'recusado', conferido_por: quem, conferido_por_admin: req.perfil.is_admin, conferido_em: new Date().toISOString(), motivo_recusa: aprovar ? null : motivo })
    .eq('id', doc.id).eq('status', doc.status).select('id'))
  if (!feito.length) throw new Recusa(409, 'Este comprovante acabou de ser conferido. Atualize a tela.')
  return { ok: true }
}))

export default router
