// Controle de Frota › Seguros (15/12/2026): apólice anexada (sem conferência) e exclusão do seguro.
// Única porta de escrita das colunas apolice_* de frota_seguros e do bucket frota-seguros.
import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { getSupabaseAdmin } from '../services/supabaseAdmin.js'
import { requireAcao } from '../middleware/authMiddleware.js'

const router = Router()
const BUCKET = 'frota-seguros'
const LIMITE = 2 * 1024 * 1024 // limite dos arquivos do Controle de Frota (10/12/2026)
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

class Recusa extends Error { constructor(status, msg) { super(msg); this.status = status } }
const wrap = (fn) => async (req, res) => {
  try { res.json(await fn(req)) } catch (e) {
    if (!e.status) console.error('[frota/seguros]', e.message)
    res.status(e.status || 500).json({ error: e.message })
  }
}
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data }
const autor = (req) => String(req.user.emailReal || req.user.email).toLowerCase()

function tipoDoArquivo(buffer) {
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') return ['application/pdf', 'pdf']
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return ['image/jpeg', 'jpg']
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ['image/png', 'png']
  return null
}
async function lerSeguro(req) {
  if (!UUID.test(req.params.id || '')) throw new Recusa(400, 'Seguro inválido.')
  const s = ok(await getSupabaseAdmin().from('frota_seguros').select('*, frota_veiculos(empresa_id)').eq('id', req.params.id).maybeSingle())
  if (!s) throw new Recusa(404, 'Seguro não encontrado.')
  if (!req.perfil.is_admin) {
    const liberada = ok(await getSupabaseAdmin().from('permissoes_empresa_usuario').select('empresa_id')
      .eq('usuario_id', req.perfil.id).eq('empresa_id', s.frota_veiculos.empresa_id).limit(1))
    if (!liberada.length) throw new Recusa(403, 'Sem permissão para a empresa deste veículo.')
  }
  return s
}

// POST /api/frota/seguros/:id/apolice { nome, conteudo (base64) } — anexa ou substitui
router.post('/:id/apolice', requireAcao('frota/seguros', 'anexar'), wrap(async (req) => {
  const sb = getSupabaseAdmin()
  const s = await lerSeguro(req)
  const { nome, conteudo } = req.body || {}
  if (typeof conteudo !== 'string') throw new Recusa(400, 'Dados inválidos.')
  const buffer = Buffer.from(conteudo, 'base64')
  if (buffer.length > LIMITE) throw new Recusa(400, 'O arquivo passa de 2 MB. Diminua o tamanho do arquivo (escaneie em resolução menor, comprima o PDF ou tire a foto em qualidade menor) e anexe de novo.')
  const formato = tipoDoArquivo(buffer)
  if (!formato) throw new Recusa(400, 'Envie a apólice em PDF, JPG ou PNG.')
  const path = `${s.veiculo_id}/${s.id}-${randomUUID()}.${formato[1]}`
  ok(await sb.storage.from(BUCKET).upload(path, buffer, { contentType: formato[0] }))
  try {
    ok(await sb.from('frota_seguros').update({
      apolice_path: path, apolice_tipo: formato[0], apolice_nome: String(nome || `apolice.${formato[1]}`).slice(0, 200),
      apolice_em: new Date().toISOString(), apolice_por: autor(req),
    }).eq('id', s.id))
  } catch (e) { await sb.storage.from(BUCKET).remove([path]); throw e }
  if (s.apolice_path) await sb.storage.from(BUCKET).remove([s.apolice_path])
  return { ok: true }
}))

// GET /api/frota/seguros/:id/apolice/link — link temporário (10 min)
router.get('/:id/apolice/link', wrap(async (req) => {
  const s = await lerSeguro(req)
  if (!s.apolice_path) throw new Recusa(404, 'Este seguro não tem apólice anexada.')
  const { signedUrl } = ok(await getSupabaseAdmin().storage.from(BUCKET).createSignedUrl(s.apolice_path, 600))
  return { url: signedUrl, tipo: s.apolice_tipo }
}))

// DELETE /api/frota/seguros/:id/apolice — tira o arquivo, o seguro fica
router.delete('/:id/apolice', requireAcao('frota/seguros', 'anexar'), wrap(async (req) => {
  const sb = getSupabaseAdmin()
  const s = await lerSeguro(req)
  if (!s.apolice_path) return { ok: true }
  ok(await sb.from('frota_seguros').update({ apolice_path: null, apolice_tipo: null, apolice_nome: null, apolice_em: null, apolice_por: null }).eq('id', s.id))
  await sb.storage.from(BUCKET).remove([s.apolice_path])
  return { ok: true }
}))

// DELETE /api/frota/seguros/:id — exclui o seguro e a apólice
router.delete('/:id', requireAcao('frota/seguros', 'excluir'), wrap(async (req) => {
  const sb = getSupabaseAdmin()
  const s = await lerSeguro(req)
  ok(await sb.from('frota_seguros').delete().eq('id', s.id))
  if (s.apolice_path) await sb.storage.from(BUCKET).remove([s.apolice_path])
  return { ok: true }
}))

export default router
