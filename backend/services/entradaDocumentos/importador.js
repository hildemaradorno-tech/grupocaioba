/**
 * Lançamento de Entrada de Documentos › entrada dos XMLs e gravação da conferência (29/12/2026).
 * Só acrescenta: nunca apaga documento. Roda de hora em hora (scheduler.js) e no botão Atualizar.
 */
import { lerXml, anoMesDaChave, soDoc } from './leitorXml.js'
import { listarXmls, baixarPorId, emLotes } from './sharepoint.js'
import { carregarJaLancadas } from './jaLancadas.js'
import { conferir } from './conferencias.js'

const MAX_POR_RODADA = 400 // o resto entra na próxima hora: o limite de downloads do SharePoint vale para o portal inteiro
const TRAVA_MIN = 20
export const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data }

export async function lerTudo(montar) {
  const tudo = []
  for (let i = 0; ; i += 1000) {
    const parte = ok(await montar().range(i, i + 999)) || []
    tudo.push(...parte)
    if (parte.length < 1000) return tudo
  }
}

export const lerConfig = async (sb) => ok(await sb.from('ent_config').select('*').eq('id', 1).single())

export async function montarContexto(sb) {
  const [config, regras, empresas, fontes] = await Promise.all([
    lerConfig(sb), lerTudo(() => sb.from('ent_regras').select('*').order('id')),
    sb.from('dim_empresas').select('id, nome_empresa, empresa_fantasia, cnpj, sistema_dms, empresa_visual, ativo').then(ok),
    carregarJaLancadas(),
  ])
  const empresasPorCnpj = new Map(empresas.filter(e => !e.empresa_visual && e.ativo !== false && soDoc(e.cnpj)).map(e => [soDoc(e.cnpj), e]))
  return { config, regras, fontes, empresasPorCnpj }
}

const CAMPOS_CONFERIDOS = ['status', 'motivo', 'conferencias', 'regra_id', 'destino', 'empresa_id', 'sistema', 'lancamento_numero', 'lancado_em', 'lancado_por']
const ROTULO = { fila: 'Conciliado: foi para a fila do robô', divergencia: 'Divergência', lancado: 'Já estava no sistema' }

// Confere e grava. Só mexe em documento que ainda não foi ao robô (a condição de status protege da corrida com o envio).
export async function conferirEGravar(sb, doc, ctx, por = 'Sistema') {
  const r = conferir(doc, ctx)
  const mudouStatus = r.status !== doc.status
  const igual = CAMPOS_CONFERIDOS.every(k => r[k] === undefined || JSON.stringify(r[k] ?? null) === JSON.stringify(doc[k] ?? null))
  if (igual && por === 'Sistema') return r.status
  const gravou = ok(await sb.from('ent_documentos').update({ ...r, ...(mudouStatus ? { status_em: r.conferido_em } : {}) })
    .eq('id', doc.id).in('status', ['recebido', 'divergencia', 'fila']).select('id'))
  if (gravou.length && (mudouStatus || por !== 'Sistema')) ok(await sb.from('ent_historico').insert({ documento_id: doc.id, por, evento: ROTULO[r.status], detalhe: r.motivo?.slice(0, 1000) || null }))
  return gravou.length ? r.status : null
}

// Confere de novo tudo que ainda não foi ao robô (regra nova, relatório novo, cadastro corrigido)
export async function reconferirPendentes(sb, ctx) {
  const docs = await lerTudo(() => sb.from('ent_documentos').select('*').in('status', ['recebido', 'divergencia', 'fila']).order('id'))
  const erros = await emLotes(docs, d => conferirEGravar(sb, d, ctx), 8)
  if (erros.length) console.error(`[EntradaDocumentos] ${erros.length} documento(s) não conferido(s):`, erros[0].erro)
  return { conferidos: docs.length - erros.length, com_erro: erros.length }
}

function paraLinha(x, arq) {
  return {
    chave: arq.chave, tipo: x.tipo, numero: x.numero || null, serie: x.serie || null, emissao: x.emissao || null,
    emitente_cnpj: x.emitente?.cnpj || null, emitente_nome: x.emitente?.nome || null, destinatario_cnpj: x.destinatario?.cnpj || null,
    valor_total: x.valor_total ?? null, tem_chassi: !!x.tem_chassi, dados: x, sp_item_id: arq.id, sp_caminho: arq.caminho,
  }
}

export async function importar(sb, origem) {
  const agora = new Date()
  const limite = new Date(agora - TRAVA_MIN * 60_000).toISOString()
  const trava = ok(await sb.from('ent_config').update({ import_trava_em: agora.toISOString() }).eq('id', 1)
    .or(`import_trava_em.is.null,import_trava_em.lt.${limite}`).select('*'))
  if (!trava.length) {
    if (origem === 'automática') return { ok: true, em_andamento: true } // outro backend já está lendo: não é erro
    throw new Error('Já existe uma leitura em andamento. Aguarde alguns minutos.')
  }
  const inicio = trava[0].data_inicio
  let resultado
  try {
    const anos = []
    for (let a = Number(inicio.slice(0, 4)); a <= agora.getFullYear(); a++) anos.push(String(a))
    const arquivos = await listarXmls(anos)
    const amInicio = inicio.slice(2, 4) + inicio.slice(5, 7)
    // Nome fora do padrão (sem ano/mês) também entra: é lido e a data vem de dentro do XML
    const candidatos = new Map()
    for (const a of arquivos) { const am = anoMesDaChave(a.chave); if ((!am || am >= amInicio) && !candidatos.has(a.chave)) candidatos.set(a.chave, a) }
    const chaves = [...candidatos.keys()]
    const novas = []
    for (let i = 0; i < chaves.length; i += 2000) novas.push(...(ok(await sb.rpc('ent_chaves_novas', { p_chaves: chaves.slice(i, i + 2000) })) || []))
    const ler = novas.slice(0, MAX_POR_RODADA).map(c => candidatos.get(c))
    let incluidos = 0, anteriores = 0, desconhecidos = 0
    const erros = await emLotes(ler, async (arq) => {
      const x = lerXml(await baixarPorId(arq.id), arq.chave)
      if (x.emissao && x.emissao < inicio) {
        ok(await sb.from('ent_chaves_anteriores').upsert({ chave: arq.chave, emissao: x.emissao }, { ignoreDuplicates: true }))
        anteriores++
        return
      }
      const g = ok(await sb.from('ent_documentos').upsert(paraLinha(x, arq), { onConflict: 'chave', ignoreDuplicates: true }).select('id'))
      if (!g.length) return
      incluidos++
      if (x.tipo === 'DESCONHECIDO') desconhecidos++
      ok(await sb.from('ent_historico').insert({ documento_id: g[0].id, por: 'Sistema', evento: 'Recebido', detalhe: 'XML lido da pasta da Pégasus no SharePoint' }))
    })
    const conferencia = await reconferirPendentes(sb, await montarContexto(sb))
    resultado = { ok: true, origem, na_pasta: arquivos.length, incluidos, anteriores, desconhecidos, erros_leitura: erros.length, erro_exemplo: erros[0]?.erro || null, faltam: novas.length - ler.length, ...conferencia }
  } catch (e) {
    resultado = { ok: false, origem, erro: e.message }
  }
  await sb.from('ent_config').update({ import_em: new Date().toISOString(), import_resultado: resultado, import_trava_em: null }).eq('id', 1)
  if (!resultado.ok) throw new Error(resultado.erro)
  console.log(`[EntradaDocumentos] Leitura (${origem}): ${resultado.incluidos} novo(s), ${resultado.conferidos} conferido(s), ${resultado.faltam} para a próxima`)
  return resultado
}
