/**
 * Controle de Armazenamento de Veículos Novos › alerta por e-mail (15/12/2026), no modelo do Controle de Frota (frotaAlertas.js).
 * Uma vez por dia (arm_config.horario_envio, fuso Campo Grande) calcula, com a MESMA regra da tela (armazenamentoRegras.js,
 * cópia de src/pages/armazenamento/armazenamentoRegras.js), os veículos no pátio que entraram em novo marco:
 *   - inspeção do cronograma do BT-096-26: 'semana' (na semana da etapa) e 'atrasada' (passou o prazo da ação sem registro);
 *   - diesel / óleo do motor: '30' (aviso antes de completar os meses do último abastecimento) e 'vencido';
 * Prazos, ações e cronograma vêm de arm_config.regras (engrenagem › Regras do armazenamento; vazio = padrão do BT).
 *   - veículo novo incluído pela leitura do estoque do Dealer.net ainda não conferido ('novo'; também sai na hora da leitura).
 * Também faz a leitura diária do estoque (armazenamentoEstoque.js) a partir das 07:00, uma vez por dia.
 * Cada marco sai uma vez por veículo/item/destinatário (arm_alertas_enviados). Os marcos são faixas: se o backend ficar
 * parado no dia certo, o aviso sai na próxima execução. Quem não é administrador recebe só as casas liberadas para ele.
 */
import cron from 'node-cron'
import { getSupabaseAdmin } from './supabaseAdmin.js'
import { enviarEmail, meioEnvio, PORTAL_URL } from './emailService.js'
import { agoraLocal } from './projetosEmailConfig.js'
import { batimento, registrar } from './monitorRotinas.js'
import { TIPOS, dataBr, definirRegras, diasEntre, regrasAtuais, situacaoVeiculo } from './armazenamentoRegras.js'
import { importarEstoque } from './armazenamentoEstoque.js'

const ROTINA = 'armazenamento-alertas'
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data || [] }
async function lerTudo(montar) {
  const tudo = []
  for (let i = 0; ; i += 1000) {
    const parte = ok(await montar().range(i, i + 999))
    tudo.push(...parte)
    if (parte.length < 1000) return tudo
  }
}

// Pendências de cada veículo no pátio (o que já foi avisado é filtrado depois, por destinatário)
export function pendenciasDe(v, inspecoes, hoje) {
  const sit = situacaoVeiculo(v, inspecoes, hoje)
  const lista = []
  if (sit.emRegime && sit.aFazer && (sit.status === 'atrasada' || sit.status === 'esta_semana')) {
    const e = sit.aFazer
    lista.push({ grupo: sit.status === 'atrasada' ? 'insp_atrasada' : 'insp_semana', item: `insp:${e.semana}`, marco: sit.status === 'atrasada' ? 'atrasada' : 'semana',
      detalhe: `${e.semana}ª semana — ${TIPOS[e.tipo]}`, prazo: e.data,
      situacao: sit.status === 'atrasada' ? `Atrasada há ${diasEntre(e.data, hoje)} dia(s)` : e.data > hoje ? `Prevista em ${diasEntre(hoje, e.data)} dia(s)` : 'Fazer esta semana' })
  }
  for (const [campo, nome, f] of [['diesel', 'Diesel', sit.diesel], ['oleo', 'Óleo do motor', sit.oleo]]) {
    if (f.status !== 'vencido' && f.status !== 'a_vencer') continue
    const dias = diasEntre(hoje, f.vence)
    lista.push({ grupo: f.status === 'vencido' ? 'fluido_vencido' : 'fluido_30', item: `${campo}:${f.ultima}`, marco: f.status === 'vencido' ? 'vencido' : '30',
      detalhe: `${nome} — último abastecimento ${dataBr(f.ultima)}`, prazo: f.vence,
      situacao: dias < 0 ? `${meses()} meses vencidos há ${-dias} dia(s)` : dias === 0 ? `Completa ${meses()} meses hoje` : `Completa ${meses()} meses em ${dias} dia(s)` })
  }
  return lista
}

const meses = () => regrasAtuais().meses_fluido
const td = 'padding:6px 10px;border:1px solid #e2e8f0'
const grupos = () => [
  ['novo', 'Veículos novos incluídos no controle pelo estoque do Dealer.net', '#004080'],
  ['insp_atrasada', 'Inspeções atrasadas', '#b91c1c'],
  ['fluido_vencido', `Diesel / óleo do motor com ${meses()} meses ou mais — troca obrigatória`, '#b91c1c'],
  ['insp_semana', 'Inspeções desta semana', '#b45309'],
  ['fluido_30', `Diesel / óleo do motor completam ${meses()} meses em até ${regrasAtuais().dias_aviso_fluido} dias`, '#b45309'],
]
export function montarEmail(nome, itens) {
  const conta = (g) => itens.filter(i => i.grupo === g).length
  const partes = [[conta('novo'), 'veículo(s) novo(s) no controle'], [conta('insp_atrasada'), 'inspeção(ões) atrasada(s)'], [conta('insp_semana'), 'inspeção(ões) na semana'],
    [conta('fluido_vencido'), 'diesel/óleo vencido(s)'], [conta('fluido_30'), 'diesel/óleo a vencer']].filter(([n]) => n).map(([n, t]) => `${n} ${t}`)
  const tabelas = grupos().map(([g, titulo, cor]) => {
    const lista = itens.filter(i => i.grupo === g).sort((a, b) => a.prazo.localeCompare(b.prazo))
    if (!lista.length) return ''
    const linhas = lista.map(i => `<tr><td style="${td}"><a href="${PORTAL_URL}/armazenamento-veiculos?chassi=${encodeURIComponent(i.chassi)}"><strong>${esc(i.chassi)}</strong></a></td>
      <td style="${td}">${esc(i.modelo)}</td><td style="${td}">${esc(i.casa)}</td><td style="${td}">${esc(i.detalhe)}</td><td style="${td}">${dataBr(i.prazo)}</td>
      <td style="${td};color:${cor}"><strong>${esc(i.situacao)}</strong></td></tr>`).join('')
    return `<p style="margin-top:16px"><strong>${titulo}: ${lista.length}</strong></p>
      <table style="border-collapse:collapse;font-size:12px"><tr style="background:#f1f5f9;text-align:left">
      ${['Chassi', 'Modelo', 'Casa', 'O que fazer', 'Data', 'Situação'].map(h => `<th style="${td}">${h}</th>`).join('')}</tr>${linhas}</table>`
  }).join('')
  return {
    subject: `Armazenamento de veículos novos: ${partes.join('; ')}`,
    html: `<div style="font-family:sans-serif;font-size:13px;color:#1e293b">
      <p>Olá, ${esc(nome)}.</p>
      <p>Veículos novos no pátio com pendência do Boletim Técnico DAF BT-096-26 REV. 1.</p>
      ${tabelas}
      <p style="margin-top:16px">Veículo novo: confira no portal a casa, as datas da etiqueta de fluídos (diesel e óleo) e o início da armazenagem, e clique em "Ciente".
      A inspeção sai da lista quando é registrada no portal com a O.S.; o diesel e o óleo, quando a troca é registrada na inspeção.
      Diesel com ${meses()} meses ou mais: esvaziar o tanque e abastecer com pelo menos 20 L + 0,5% de Actioil A550. Óleo: drenar, trocar o filtro e abastecer.<br/>
      <a href="${PORTAL_URL}/armazenamento-veiculos">${PORTAL_URL}/armazenamento-veiculos</a></p></div>`,
  }
}

// soNovos: só o aviso de veículo incluído (logo depois da leitura do estoque)
async function enviarAlertas(sb, config, { soNovos = false } = {}) {
  if (!meioEnvio().meio) throw new Error('E-mail não configurado no backend')
  definirRegras(config.regras) // mesmas regras da tela (engrenagem › Regras do armazenamento)
  const { data: hoje } = agoraLocal()
  const [usuarios, grupos, acessos, empresas] = (await Promise.all([
    sb.from('usuarios').select('id, nome, nome_completo, email, ativo, grupo_id').in('id', config.destinatarios_ids),
    sb.from('grupos_acesso').select('id, is_admin'),
    sb.from('permissoes_empresa_usuario').select('usuario_id, empresa_id').in('usuario_id', config.destinatarios_ids),
    sb.from('dim_empresas').select('id, empresa_fantasia, nome_empresa'),
  ])).map(ok)
  const porMenu = new Map()
  {
    const { data: linhasMenu } = await sb.from('permissoes_empresa_usuario_menu').select('usuario_id, empresas')
      .eq('menu', 'armazenamento-veiculos').in('usuario_id', config.destinatarios_ids)
    for (const l of linhasMenu || []) porMenu.set(l.usuario_id, new Set(l.empresas || []))
  }
  const veiculos = await lerTudo(() => sb.from('arm_veiculos').select('*').eq('situacao', 'no_patio').order('id'))
  if (!veiculos.length) return
  const inspecoes = await lerTudo(() => sb.from('arm_inspecoes').select('veiculo_id, semana, data, diesel_trocado, oleo_trocado').order('id'))
  const porVeiculo = new Map()
  for (const i of inspecoes) { if (!porVeiculo.has(i.veiculo_id)) porVeiculo.set(i.veiculo_id, []); porVeiculo.get(i.veiculo_id).push(i) }
  const nomeEmpresa = new Map(empresas.map(e => [e.id, e.empresa_fantasia || e.nome_empresa]))
  const novo = (v) => (v.origem === 'dealernet' && !v.novo_conferido_em
    ? [{ grupo: 'novo', item: 'novo', marco: 'novo', detalhe: `Entrada no pátio${v.nota_fiscal ? ` · NF ${v.nota_fiscal}` : ''} — conferir etiquetas e início da armazenagem`, prazo: v.data_entrada, situacao: 'Novo no controle' }] : [])
  const pendentes = veiculos.flatMap(v => [...novo(v), ...(soNovos ? [] : pendenciasDe(v, porVeiculo.get(v.id) || [], hoje))]
    .map(p => ({ ...p, veiculo_id: v.id, empresa_id: v.empresa_id, chassi: v.chassi, modelo: v.modelo, casa: nomeEmpresa.get(v.empresa_id) || '—' })))
  if (!pendentes.length) return

  const enviados = await lerTudo(() => sb.from('arm_alertas_enviados').select('veiculo_id, item, marco, usuario_id')
    .in('usuario_id', config.destinatarios_ids).order('veiculo_id').order('item').order('marco').order('usuario_id'))
  const chave = (v, i, m, u) => `${v}|${i}|${m}|${u}`
  const jaFoi = new Set(enviados.map(e => chave(e.veiculo_id, e.item, e.marco, e.usuario_id)))
  const admins = new Set(grupos.filter(g => g.is_admin).map(g => g.id))

  const erros = []
  for (const u of usuarios) {
    if (u.ativo === false || !u.email) continue
    // Matriz Empresa: empresas personalizadas do menu, senão as da aba Liberar Acessos
    const liberadas = porMenu.get(u.id) || new Set(acessos.filter(a => a.usuario_id === u.id).map(a => a.empresa_id))
    const itens = pendentes.filter(p => (admins.has(u.grupo_id) || liberadas.has(p.empresa_id)) && !jaFoi.has(chave(p.veiculo_id, p.item, p.marco, u.id)))
    if (!itens.length) continue
    try {
      await enviarEmail({ to: u.email, ...montarEmail(u.nome_completo || u.nome || '', itens) })
      ok(await sb.from('arm_alertas_enviados').upsert(
        itens.map(i => ({ veiculo_id: i.veiculo_id, item: i.item, marco: i.marco, usuario_id: u.id })), { ignoreDuplicates: true }))
    } catch (e) { erros.push(e.message) } // um destinatário com erro não impede os outros; tenta de novo no dia seguinte
  }
  if (erros.length) throw new Error(`${erros.length} e-mail(s) com erro: ${[...new Set(erros)].join('; ')}`)
}

// Botão "Atualizar do Dealer.net": lê agora e avisa por e-mail os veículos incluídos (se o alerta estiver ligado)
export async function atualizarEstoqueAgora(sb, quem) {
  const resultado = await importarEstoque(sb, quem)
  if (resultado.incluidos.length) {
    const { data: config } = await sb.from('arm_config').select('*').eq('id', 1).maybeSingle()
    if (config?.email_ativo && config.destinatarios_ids?.length) {
      try { await enviarAlertas(sb, config, { soNovos: true }) } catch (e) { resultado.erro_email = e.message }
    }
  }
  return resultado
}

const HORA_LEITURA = '07:00' // leitura automática do estoque: 1 vez por dia, a partir desse horário

export function iniciarSchedulerArmazenamento() {
  const sb = getSupabaseAdmin()
  if (!sb) return console.warn('[Armazenamento] Supabase não configurado — alerta por e-mail desativado.')
  cron.schedule('*/5 * * * *', async () => {
    batimento(ROTINA)
    batimento('armazenamento-estoque')
    try {
      const { data: config, error } = await sb.from('arm_config').select('*').eq('id', 1).maybeSingle()
      if (error) throw new Error(error.message)
      const { data: hoje, hora } = agoraLocal()
      // Leitura diária do estoque (independe do e-mail). Update condicional: só um backend reserva o dia.
      if (config && hora >= HORA_LEITURA && config.import_ultima_exec !== hoje) {
        const reservou = ok(await sb.from('arm_config').update({ import_ultima_exec: hoje }).eq('id', 1)
          .or(`import_ultima_exec.is.null,import_ultima_exec.lt.${hoje}`).select('id'))
        if (reservou.length) {
          await registrar('armazenamento-estoque', async () => {
            const r = await importarEstoque(sb, 'automática')
            if (r.incluidos.length && config.email_ativo && config.destinatarios_ids?.length) await enviarAlertas(sb, config, { soNovos: true })
          }).catch(e => console.error('[Armazenamento] Erro na leitura do estoque:', e.message)) // erro aqui não impede o alerta do dia
        }
      }
      if (!config?.email_ativo || !config.destinatarios_ids?.length) return
      if (hora < config.horario_envio || config.ultima_exec === hoje) return
      // update condicional: com mais de um backend ligado (localhost + Railway) só um reserva o dia
      const reservado = ok(await sb.from('arm_config').update({ ultima_exec: hoje }).eq('id', 1)
        .or(`ultima_exec.is.null,ultima_exec.lt.${hoje}`).select('id'))
      if (reservado.length) await registrar(ROTINA, () => enviarAlertas(sb, config))
    } catch (e) { console.error('[Armazenamento] Erro no alerta por e-mail:', e.message) }
  })
  console.log('[Armazenamento] Alerta por e-mail iniciado (Controle de Armazenamento de Veículos Novos › engrenagem).')
}
