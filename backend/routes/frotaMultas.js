// Controle de Frota › Multas (10/12/2026): anexos (notificação, identificação, pagamento, vale assinado), conferência,
// geração do vale e exclusão. Única porta de escrita de frota_multa_anexos e das colunas vale_* de frota_multas.
// Conferir exige pessoa diferente de quem anexou, exceto administrador (também é regra do banco).
import { Router } from 'express'
import { randomUUID } from 'node:crypto'
import { getSupabaseAdmin } from '../services/supabaseAdmin.js'
import { requireAcao, idsEmpresasPermitidas } from '../middleware/authMiddleware.js'

const router = Router()
const BUCKET = 'frota-multas'
const LIMITE = 2 * 1024 * 1024 // limite dos arquivos do Controle de Frota (10/12/2026)
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const TIPOS = ['notificacao', 'identificacao', 'pagamento', 'vale']
// Sem conferência (10/12/2026): anexou = vale (identificado / assinado); pode ser substituído a qualquer momento
const SEM_CONFERENCIA = ['identificacao', 'vale', 'pagamento']

class Recusa extends Error { constructor(status, msg) { super(msg); this.status = status } }
const wrap = (fn) => async (req, res) => {
  try { res.json(await fn(req)) } catch (e) {
    if (!e.status) console.error('[frota/multas]', e.message)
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
async function conferirEmpresa(req, empresaId) {
  if (req.perfil.is_admin) return
  // Matriz Empresa: empresas do usuário no menu Controle de Frota
  if (!(await idsEmpresasPermitidas(req.perfil.id, 'frota')).has(empresaId)) throw new Recusa(403, 'Sem permissão para a empresa deste veículo.')
}
async function lerMulta(req, id) {
  if (!UUID.test(id || '')) throw new Recusa(400, 'Multa inválida.')
  const m = ok(await getSupabaseAdmin().from('frota_multas').select('*, frota_veiculos(empresa_id, placa)').eq('id', id).maybeSingle())
  if (!m) throw new Recusa(404, 'Multa não encontrada.')
  await conferirEmpresa(req, m.frota_veiculos.empresa_id)
  return m
}
async function lerAnexo(req) {
  if (!UUID.test(req.params.id)) throw new Recusa(400, 'Anexo inválido.')
  const a = ok(await getSupabaseAdmin().from('frota_multa_anexos').select('*').eq('id', req.params.id).maybeSingle())
  if (!a) throw new Recusa(404, 'Anexo não encontrado.')
  await lerMulta(req, a.multa_id)
  return a
}

// POST /api/frota/multas/:id/anexos { tipo, nome, conteudo (base64), observacao }
router.post('/:id/anexos', requireAcao('frota/multas', 'anexar'), wrap(async (req) => {
  const sb = getSupabaseAdmin()
  const multa = await lerMulta(req, req.params.id)
  const { tipo, nome, conteudo, observacao } = req.body || {}
  if (!TIPOS.includes(tipo) || typeof conteudo !== 'string') throw new Recusa(400, 'Dados inválidos.')
  if (multa.responsavel === 'empresa' && ['identificacao', 'vale'].includes(tipo)) throw new Recusa(409, 'Multa assumida pela empresa: não tem identificação nem vale.')
  if (tipo === 'vale' && multa.condutor_externo) throw new Recusa(409, 'O condutor não é funcionário: esta multa não tem vale.')
  if (tipo === 'vale' && !multa.vale_gerado_em) throw new Recusa(409, 'Gere o vale antes de anexar o vale assinado.')
  const buffer = Buffer.from(conteudo, 'base64')
  if (buffer.length > LIMITE) throw new Recusa(400, 'O arquivo passa de 2 MB. Diminua o tamanho do arquivo (escaneie em resolução menor, comprima o PDF ou tire a foto em qualidade menor) e anexe de novo.')
  const formato = tipoDoArquivo(buffer)
  if (!formato) throw new Recusa(400, 'Envie o arquivo em PDF, JPG ou PNG.')

  const valendo = ok(await sb.from('frota_multa_anexos').select('id, status').eq('multa_id', multa.id).eq('tipo', tipo).in('status', ['aguardando', 'aprovado']).maybeSingle())
  const livre = SEM_CONFERENCIA.includes(tipo)
  if (valendo?.status === 'aprovado' && !livre) throw new Recusa(409, 'Este documento já foi conferido. Para trocar, recuse o atual primeiro.')
  const path = `${multa.id}/${tipo}-${randomUUID()}.${formato[1]}`
  ok(await sb.storage.from(BUCKET).upload(path, buffer, { contentType: formato[0] }))
  try {
    if (valendo) {
      const trocado = ok(await sb.from('frota_multa_anexos').update({ status: 'substituido' }).eq('id', valendo.id).eq('status', valendo.status).select('id'))
      if (!trocado.length) throw new Recusa(409, 'O documento anterior acabou de ser conferido. Atualize a tela.')
    }
    ok(await sb.from('frota_multa_anexos').insert({
      multa_id: multa.id, tipo, arquivo_path: path, arquivo_tipo: formato[0], arquivo_nome: String(nome || `${tipo}.${formato[1]}`).slice(0, 200),
      observacao: String(observacao || '').trim().slice(0, 500) || null, criado_por: autor(req),
    }))
  } catch (e) {
    await sb.storage.from(BUCKET).remove([path])
    if (valendo) await sb.from('frota_multa_anexos').update({ status: valendo.status }).eq('id', valendo.id).eq('status', 'substituido')
    throw e
  }
  return { ok: true }
}))

// GET /api/frota/multas/anexos/:id/link — link temporário (10 min)
router.get('/anexos/:id/link', wrap(async (req) => {
  const a = await lerAnexo(req)
  const { signedUrl } = ok(await getSupabaseAdmin().storage.from(BUCKET).createSignedUrl(a.arquivo_path, 600))
  return { url: signedUrl, tipo: a.arquivo_tipo }
}))

// POST /api/frota/multas/anexos/:id/conferir { aprovar, motivo } — recusar também desfaz uma aprovação errada
router.post('/anexos/:id/conferir', requireAcao('frota/multas', 'conferir'), wrap(async (req) => {
  const a = await lerAnexo(req)
  if (a.tipo === 'identificacao') throw new Recusa(409, 'A notificação com a identificação do condutor não passa por conferência.')
  if (['vale', 'pagamento'].includes(a.tipo)) throw new Recusa(409, 'Este documento não passa por conferência. Para trocar o arquivo, use Substituir.')
  const aprovar = req.body?.aprovar === true
  const motivo = String(req.body?.motivo || '').trim().slice(0, 500)
  const quem = autor(req)
  if (aprovar && !req.perfil.is_admin && a.criado_por.toLowerCase() === quem) throw new Recusa(403, 'Quem anexou o documento não pode conferir. Peça a conferência de outra pessoa.')
  if (!aprovar && !motivo) throw new Recusa(400, 'Informe o motivo da recusa.')
  if (!(aprovar ? ['aguardando'] : ['aguardando', 'aprovado']).includes(a.status)) throw new Recusa(409, 'Este documento já foi conferido. Atualize a tela.')
  const feito = ok(await getSupabaseAdmin().from('frota_multa_anexos')
    .update({ status: aprovar ? 'aprovado' : 'recusado', conferido_por: quem, conferido_por_admin: req.perfil.is_admin, conferido_em: new Date().toISOString(), motivo_recusa: aprovar ? null : motivo })
    .eq('id', a.id).eq('status', a.status).select('id'))
  if (!feito.length) throw new Recusa(409, 'Este documento acabou de ser conferido. Atualize a tela.')
  return { ok: true }
}))

// POST /api/frota/multas/:id/vale { periodo: 'AAAA-MM', valor, filial, observacao } — grava os dados do vale; o PDF é montado na tela
router.post('/:id/vale', requireAcao('frota/multas', 'gerar_vale'), wrap(async (req) => {
  const sb = getSupabaseAdmin()
  const multa = await lerMulta(req, req.params.id)
  if (multa.responsavel === 'empresa') throw new Recusa(409, 'Multa assumida pela empresa: não tem vale.')
  if (multa.condutor_externo) throw new Recusa(409, 'O condutor não é funcionário: esta multa não tem vale.')
  if (!multa.funcionario_id && !multa.funcionario_nome) throw new Recusa(409, 'Informe o condutor da multa antes de gerar o vale.')
  const periodo = String(req.body?.periodo || '')
  const valor = Number(req.body?.valor)
  const filial = String(req.body?.filial || '').trim().slice(0, 120)
  const observacao = String(req.body?.observacao || '').trim().slice(0, 300)
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo)) throw new Recusa(400, 'Informe o mês do desconto.')
  if (!Number.isFinite(valor) || valor <= 0) throw new Recusa(400, 'Informe o valor do vale.')
  const assinado = ok(await sb.from('frota_multa_anexos').select('id').eq('multa_id', multa.id).eq('tipo', 'vale').in('status', ['aguardando', 'aprovado']).limit(1))
  if (assinado.length) throw new Recusa(409, 'Já existe vale assinado anexado. Para trocar o arquivo, use Substituir na engrenagem do vale.')
  ok(await sb.from('frota_multas').update({
    vale_periodo: `${periodo}-01`, vale_valor: Math.round(valor * 100) / 100, vale_filial: filial || null, vale_observacao: observacao || null,
    vale_gerado_em: new Date().toISOString(), vale_gerado_por: autor(req),
  }).eq('id', multa.id))
  return { ok: true }
}))

// POST /api/frota/multas/:id/limpar { item: notificacao | protocolo | vale } — engrenagem Excluir (10/12/2026)
//   notificacao: apaga a notificação com a identificação (volta a Identificar) e leva junto o protocolo, que depende dela;
//   protocolo: limpa número, data e recusa; vale: apaga os dados do vale e o vale assinado (volta a Gerar vale)
router.post('/:id/limpar', requireAcao('frota/multas', 'excluir_info'), wrap(async (req) => {
  const sb = getSupabaseAdmin()
  const multa = await lerMulta(req, req.params.id)
  const item = req.body?.item
  if (!['notificacao', 'protocolo', 'vale'].includes(item)) throw new Recusa(400, 'Item inválido.')
  const agora = { atualizado_em: new Date().toISOString(), atualizado_por: autor(req) }
  if (item === 'protocolo') {
    ok(await sb.from('frota_multas').update({ protocolo_numero: null, protocolo_data: null, protocolo_recusa: null, ...agora }).eq('id', multa.id))
    return { ok: true }
  }
  const tipo = item === 'notificacao' ? 'identificacao' : 'vale'
  const anexos = ok(await sb.from('frota_multa_anexos').select('id, arquivo_path').eq('multa_id', multa.id).eq('tipo', tipo))
  if (anexos.length) ok(await sb.from('frota_multa_anexos').delete().in('id', anexos.map(a => a.id)))
  ok(await sb.from('frota_multas').update(item === 'notificacao'
    ? { protocolo_numero: null, protocolo_data: null, protocolo_recusa: null, ...agora }
    : { vale_periodo: null, vale_valor: null, vale_filial: null, vale_observacao: null, vale_gerado_em: null, vale_gerado_por: null, ...agora }).eq('id', multa.id))
  if (anexos.length) await sb.storage.from(BUCKET).remove(anexos.map(a => a.arquivo_path))
  return { ok: true }
}))

// DELETE /api/frota/multas/:id — só sem documento conferido; leva junto os anexos não conferidos
router.delete('/:id', requireAcao('frota/multas', 'excluir'), wrap(async (req) => {
  const sb = getSupabaseAdmin()
  const multa = await lerMulta(req, req.params.id)
  const anexos = ok(await sb.from('frota_multa_anexos').select('id, status, arquivo_path').eq('multa_id', multa.id))
  if (anexos.some(a => a.status === 'aprovado')) throw new Recusa(409, 'A multa tem documento conferido e não pode ser excluída.')
  if (anexos.length) ok(await sb.from('frota_multa_anexos').delete().eq('multa_id', multa.id))
  ok(await sb.from('frota_multas').delete().eq('id', multa.id))
  if (anexos.length) await sb.storage.from(BUCKET).remove(anexos.map(a => a.arquivo_path))
  return { ok: true }
}))

export default router
