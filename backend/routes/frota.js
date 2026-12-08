// Controle de Frota › Licenciamento (08/12/2026): anexar, abrir, aprovar e recusar o CRLV-e.
// Única porta de escrita de frota_licenciamentos. Aprovar exige pessoa diferente de quem anexou,
// exceto administrador (também é regra do banco).
import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { getSupabaseAdmin } from '../services/supabaseAdmin.js'
import { requireAcao } from '../middleware/authMiddleware.js'
import { analisarCrlv, textoDoPdf } from '../services/frotaCrlv.js'

const router = Router()
const BUCKET = 'frota-crlv'
const LIMITE = 5 * 1024 * 1024
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

class Recusa extends Error { constructor(status, msg) { super(msg); this.status = status } }
const wrap = (fn) => async (req, res) => {
  try { res.json(await fn(req)) } catch (e) {
    if (!e.status) console.error('[frota]', e.message)
    res.status(e.status || 500).json({ error: e.message })
  }
}
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data }
// Em "Visualizar como" quem responde pelo registro é o login real
const autor = (req) => String(req.user.emailReal || req.user.email).toLowerCase()

async function conferirEmpresa(req, empresaId) {
  if (req.perfil.is_admin) return
  const liberada = ok(await getSupabaseAdmin().from('permissoes_empresa_usuario').select('empresa_id')
    .eq('usuario_id', req.perfil.id).eq('empresa_id', empresaId).limit(1))
  if (!liberada.length) throw new Recusa(403, 'Sem permissão para a empresa deste veículo.')
}

async function lerDocumento(req) {
  if (!UUID.test(req.params.id)) throw new Recusa(400, 'Documento inválido.')
  const doc = ok(await getSupabaseAdmin().from('frota_licenciamentos').select('*, frota_veiculos(empresa_id)').eq('id', req.params.id).maybeSingle())
  if (!doc) throw new Recusa(404, 'Documento não encontrado.')
  await conferirEmpresa(req, doc.frota_veiculos.empresa_id)
  return doc
}

// POST /api/frota/documentos { veiculo_id, exercicio, nome, conteudo (base64), observacao }
router.post('/documentos', requireAcao('frota/licenciamento', 'anexar'), wrap(async (req) => {
  const sb = getSupabaseAdmin()
  const { veiculo_id, nome, conteudo, observacao } = req.body || {}
  const exercicio = Number(req.body?.exercicio)
  if (!UUID.test(veiculo_id || '') || !Number.isInteger(exercicio) || typeof conteudo !== 'string') throw new Recusa(400, 'Dados inválidos.')
  const veiculo = ok(await sb.from('frota_veiculos').select('id, placa, empresa_id').eq('id', veiculo_id).maybeSingle())
  if (!veiculo) throw new Recusa(404, 'Veículo não encontrado.')
  await conferirEmpresa(req, veiculo.empresa_id)

  const buffer = Buffer.from(conteudo, 'base64')
  if (buffer.length > LIMITE) throw new Recusa(400, 'O PDF passa de 5 MB.')
  if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw new Recusa(400, 'Envie o CRLV-e em PDF.')
  const leitura = analisarCrlv(await textoDoPdf(buffer), veiculo.placa, exercicio)
  if (leitura.recusar) throw new Recusa(422, leitura.recusar)

  const valendo = ok(await sb.from('frota_licenciamentos').select('id, status').eq('veiculo_id', veiculo.id).eq('exercicio', exercicio).in('status', ['aguardando', 'aprovado']).maybeSingle())
  if (valendo?.status === 'aprovado') throw new Recusa(409, 'Este exercício já tem documento aprovado.')

  const path = `${veiculo.id}/${exercicio}-${randomUUID()}.pdf`
  ok(await sb.storage.from(BUCKET).upload(path, buffer, { contentType: 'application/pdf' }))
  try {
    if (valendo) {
      const trocado = ok(await sb.from('frota_licenciamentos').update({ status: 'substituido' }).eq('id', valendo.id).eq('status', 'aguardando').select('id'))
      if (!trocado.length) throw new Recusa(409, 'O documento anterior acabou de ser conferido. Atualize a tela.')
    }
    ok(await sb.from('frota_licenciamentos').insert({
      veiculo_id: veiculo.id, exercicio, arquivo_path: path, arquivo_nome: String(nome || 'crlv.pdf').slice(0, 200),
      observacao: String(observacao || '').trim().slice(0, 500) || null, leitura_ok: leitura.ok, criado_por: autor(req),
    }))
  } catch (e) {
    await sb.storage.from(BUCKET).remove([path])
    if (valendo) await sb.from('frota_licenciamentos').update({ status: 'aguardando' }).eq('id', valendo.id).eq('status', 'substituido')
    throw e
  }
  return { leitura_ok: leitura.ok }
}))

// GET /api/frota/documentos/:id/link — link temporário (10 min) do PDF
router.get('/documentos/:id/link', wrap(async (req) => {
  const doc = await lerDocumento(req)
  const { signedUrl } = ok(await getSupabaseAdmin().storage.from(BUCKET).createSignedUrl(doc.arquivo_path, 600))
  return { url: signedUrl }
}))

// POST /api/frota/documentos/:id/conferir { aprovar, motivo } — recusar também desfaz uma aprovação errada
router.post('/documentos/:id/conferir', requireAcao('frota/licenciamento', 'conferir'), wrap(async (req) => {
  const doc = await lerDocumento(req)
  const aprovar = req.body?.aprovar === true
  const motivo = String(req.body?.motivo || '').trim().slice(0, 500)
  const quem = autor(req)
  if (aprovar && !req.perfil.is_admin && doc.criado_por.toLowerCase() === quem) throw new Recusa(403, 'Quem anexou o documento não pode conferir. Peça a conferência de outra pessoa.')
  if (!aprovar && !motivo) throw new Recusa(400, 'Informe o motivo da recusa.')
  if (!(aprovar ? ['aguardando'] : ['aguardando', 'aprovado']).includes(doc.status)) throw new Recusa(409, 'Este documento já foi conferido. Atualize a tela.')
  const feito = ok(await getSupabaseAdmin().from('frota_licenciamentos')
    .update({ status: aprovar ? 'aprovado' : 'recusado', conferido_por: quem, conferido_por_admin: req.perfil.is_admin, conferido_em: new Date().toISOString(), motivo_recusa: aprovar ? null : motivo })
    .eq('id', doc.id).eq('status', doc.status).select('id'))
  if (!feito.length) throw new Recusa(409, 'Este documento acabou de ser conferido. Atualize a tela.')
  return { ok: true }
}))

export default router
