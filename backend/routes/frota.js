// Controle de Frota › Licenciamento (08/12/2026): anexar, abrir, aprovar e recusar o CRLV-e.
// Única porta de escrita de frota_licenciamentos. Aprovar exige pessoa diferente de quem anexou,
// exceto administrador (também é regra do banco).
import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { getSupabaseAdmin } from '../services/supabaseAdmin.js'
import { requireAcao } from '../middleware/authMiddleware.js'
import { analisarCrlv, textoDoPdf } from '../services/frotaCrlv.js'
import ipvaRoutes from './frotaIpva.js'
import multasRoutes from './frotaMultas.js'
import segurosRoutes from './frotaSeguros.js'
import { atualizarInfracoes } from '../services/frotaInfracoes.js'

const router = Router()
router.use('/ipva', ipvaRoutes) // IPVA: parcelas e comprovantes (frotaIpva.js)
router.use('/multas', multasRoutes) // Multas: anexos, conferência, vale (frotaMultas.js)
router.use('/seguros', segurosRoutes) // Seguros: apólice e exclusão (frotaSeguros.js)
const BUCKET = 'frota-crlv'
const LIMITE = 2 * 1024 * 1024 // limite dos arquivos do Controle de Frota (10/12/2026)
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

// Tipo pelo conteúdo, não pelo nome: o Controle de Frota só aceita PDF, JPG e PNG (10/12/2026)
function tipoDoArquivo(buffer) {
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') return ['application/pdf', 'pdf']
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return ['image/jpeg', 'jpg']
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ['image/png', 'png']
  return null
}
const tipoPeloCaminho = (p) => (/\.png$/i.test(p) ? 'image/png' : /\.jpe?g$/i.test(p) ? 'image/jpeg' : 'application/pdf')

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
  if (buffer.length > LIMITE) throw new Recusa(400, 'O arquivo passa de 2 MB. Diminua o tamanho do arquivo (escaneie em resolução menor, comprima o PDF ou tire a foto em qualidade menor) e anexe de novo.')
  const formato = tipoDoArquivo(buffer)
  if (!formato) throw new Recusa(400, 'Envie o CRLV-e em PDF, JPG ou PNG.')
  // imagem não é lida: fica para a conferência de outra pessoa
  const leitura = formato[1] === 'pdf' ? analisarCrlv(await textoDoPdf(buffer), veiculo.placa, exercicio) : { ok: false }
  if (leitura.recusar) throw new Recusa(422, leitura.recusar)

  const valendo = ok(await sb.from('frota_licenciamentos').select('id, status').eq('veiculo_id', veiculo.id).eq('exercicio', exercicio).in('status', ['aguardando', 'aprovado']).maybeSingle())
  if (valendo?.status === 'aprovado') throw new Recusa(409, 'Este exercício já tem documento aprovado.')

  const path = `${veiculo.id}/${exercicio}-${randomUUID()}.${formato[1]}`
  ok(await sb.storage.from(BUCKET).upload(path, buffer, { contentType: formato[0] }))
  try {
    if (valendo) {
      const trocado = ok(await sb.from('frota_licenciamentos').update({ status: 'substituido' }).eq('id', valendo.id).eq('status', 'aguardando').select('id'))
      if (!trocado.length) throw new Recusa(409, 'O documento anterior acabou de ser conferido. Atualize a tela.')
    }
    ok(await sb.from('frota_licenciamentos').insert({
      veiculo_id: veiculo.id, exercicio, arquivo_path: path, arquivo_nome: String(nome || `crlv.${formato[1]}`).slice(0, 200),
      observacao: String(observacao || '').trim().slice(0, 500) || null, leitura_ok: leitura.ok, criado_por: autor(req),
    }))
  } catch (e) {
    await sb.storage.from(BUCKET).remove([path])
    if (valendo) await sb.from('frota_licenciamentos').update({ status: 'aguardando' }).eq('id', valendo.id).eq('status', 'substituido')
    throw e
  }
  return { leitura_ok: leitura.ok }
}))

// GET /api/frota/documentos/:id/link — link temporário (10 min) do documento, com o tipo para a tela mostrar
router.get('/documentos/:id/link', wrap(async (req) => {
  const doc = await lerDocumento(req)
  const { signedUrl } = ok(await getSupabaseAdmin().storage.from(BUCKET).createSignedUrl(doc.arquivo_path, 600))
  return { url: signedUrl, tipo: tipoPeloCaminho(doc.arquivo_path) }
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

// POST /api/frota/infracoes/atualizar — baixa agora a planilha oficial de códigos de infração (engrenagem)
router.post('/infracoes/atualizar', requireAcao('frota', 'configurar'), wrap(async () => {
  try { return await atualizarInfracoes() } catch (e) { throw new Recusa(502, `Não foi possível atualizar os códigos: ${e.message}`) }
}))

export default router
