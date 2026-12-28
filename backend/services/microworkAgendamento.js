/**
 * Agendamento de Serviços — Caiobá Motos (MicroWork), somada à Trucks (Dealer.net) no BI Agendamento de Serviços
 * (pedido do usuário, 10/12/2026). Devolve O.S. e agendamentos no MESMO formato de getPassagensOs
 * (sharepointAgendamentoCrm.js), com fonte 'MICROWORK' — a Matriz de KPIs (kpiAgendamento.js) lê só 'ROF037',
 * então continua só com a Trucks.
 *
 *  - Agendamentos: relatório 282/135 (layout 1023), pela data da recepção. Não traz hora, data de criação,
 *    código do cliente nem o número da O.S.
 *  - O.S.: relatório geral de O.S. 190/95 (layout 563), pela data de emissão; uma linha por tipo de O.S., somadas
 *    por número. Peças = os itens do tipo mercadoria (Tipoitem=1), Serviços = total − peças.
 *
 * Fonte dos agendamentos (28/12/2026): cadastro Comissões › Fonte de Dados › MicroWork (dim_fontes_microwork, linha de
 * ID fixo FONTE_AGENDAMENTOS_ID — migration agendamento_fonte_microwork.sql). IDs, empresas, filtros e nomes dos campos
 * de data vêm de lá; sem a linha, valem os do código (reserva); linha inativa = erro (não lê às escondidas).
 *
 * Regras (usuário, 10/12/2026): REAGENDADO = no-show; PASSANTE e INTERNO = passivo; CANCELADO fica fora.
 * Compareceu = o MicroWork mostra "OS" no agendamento (badgesituacao) ou a situação é BAIXADO. O número da O.S. é
 * achado por empresa + chassi: O.S. emitida no mesmo dia ou, sem ela, a mais próxima em até 3 dias.
 */
import axios from 'axios'
import { getSupabaseAdmin } from './supabaseAdmin.js'

const API_URL = 'https://microworkcloud.com.br/api/integracao/terceiro'
export const FONTE_MICROWORK = 'MICROWORK'
const EMPRESAS_MW = [4, 9] // Campo Grande e Barretos
// Nome da empresa no MicroWork → nome fantasia do cadastro de Empresas (filtro Empresas e grupo de acesso).
const EMPRESA_FANTASIA = {
  'CAIOBÁ - CAMPO GRANDE': 'CAIOBÁ MOTOS - CAMPO GRANDE',
  'TEMM MOTOS - BARRETOS': 'CAIOBÁ MOTOS - BARRETOS',
}
const DIAS_AGENDA_FUTURA = 120
const DIAS_LIGACAO_OS = 3

const TIPOS = { ATIVO: 'Ativo', RECEPTIVO: 'Receptivo', PASSANTE: 'Passante', INTERNO: 'Interno' }
// Situação do MicroWork → código de status do ROF037, que a tela já usa (CAN fora, NSW no-show, FIM atendido).
const STATUS = { BAIXADO: 'FIM', 'NÃO COMPARECEU': 'NSW', REAGENDADO: 'NSW', CANCELADO: 'CAN', ABERTO: 'AGE' }

const txt = (v) => String(v ?? '').trim()
const dia = (v) => (v ? String(v).slice(0, 10) : null)
const fantasia = (nome) => EMPRESA_FANTASIA[txt(nome).toUpperCase()] || null
const diasEntre = (a, b) => Math.abs(Math.round((Date.parse(a) - Date.parse(b)) / 864e5))

async function consultar(ids, filtros, listaempresas = EMPRESAS_MW, ididioma = 1) {
  const token = process.env.MICROWORK_API_TOKEN
  if (!token) throw new Error('MICROWORK_API_TOKEN não configurado no ambiente')
  const { data } = await axios.post(API_URL, { ...ids, ididioma, listaempresas, filtros }, {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    timeout: 90_000,
  })
  const linhas = Array.isArray(data) ? data : data?.value || data?.data
  if (!Array.isArray(linhas)) throw new Error('resposta inesperada da API')
  return linhas
}

export const FONTE_AGENDAMENTOS_ID = '7a1c3e10-5b2d-4f6a-9c01-000000000282'
// Reserva: os mesmos valores gravados pela migration (usados se a linha não existir no cadastro).
const RESERVA_AGENDAMENTOS = {
  ids: { idrelatorioconfiguracao: 282, idrelatorioconsulta: 135, idrelatorioconfiguracaoleiaute: 282, idrelatoriousuarioleiaute: 1023 },
  ididioma: 1, empresas: EMPRESAS_MW, campoInicio: 'DataInicio', campoFim: 'DataTermino',
  filtros: 'Segmento=null;TipoOS=null;Modelo=null;Situacao=null;AgendadoPor=;SomenteSemVinculo=False;Consultor=null;Tipoagendamento=null;Estado=1,4,3,2;MotivoCancelamento=null',
}
async function carregarFonteAgendamentos() {
  const { data: f, error } = await getSupabaseAdmin().from('dim_fontes_microwork').select('*').eq('id', FONTE_AGENDAMENTOS_ID).maybeSingle()
  if (error) throw error
  if (!f) return RESERVA_AGENDAMENTOS
  if (!f.ativo) throw new Error(`Fonte MicroWork "${f.nome}" está inativa (Comissões › Fonte de Dados › MicroWork).`)
  return {
    ids: { idrelatorioconfiguracao: f.idrelatorioconfiguracao, idrelatorioconsulta: f.idrelatorioconsulta,
      idrelatorioconfiguracaoleiaute: f.idrelatorioconfiguracaoleiaute, idrelatoriousuarioleiaute: f.idrelatoriousuarioleiaute },
    ididioma: f.ididioma ?? 1,
    empresas: Array.isArray(f.listaempresas) && f.listaempresas.length ? f.listaempresas : EMPRESAS_MW,
    campoInicio: f.campo_periodo_inicio || 'DataInicio', campoFim: f.campo_periodo_fim || 'DataTermino',
    filtros: f.filtros_fixos || '',
  }
}
// Os filtros do cadastro vêm sem as datas (uma por linha ou separados por ";"); o período entra aqui.
const consultarAgendamentos = (fonte) => (ini, fim) => {
  const fixos = String(fonte.filtros || '').split(/[;\r\n]+/).map(x => x.trim()).filter(Boolean)
    .filter(x => { const k = x.split('=')[0].trim().toLowerCase(); return k !== fonte.campoInicio.toLowerCase() && k !== fonte.campoFim.toLowerCase() })
  return consultar(fonte.ids, [`${fonte.campoInicio}=${ini}`, `${fonte.campoFim}=${fim}`, ...fixos].join(';'), fonte.empresas, fonte.ididioma)
}

// OSSituacao 3 = cancelada (vem junto para a Consulta de O.S.; a tela desconta dos cards, como na Trucks).
const consultarOs = (ini, fim, tipoItem) => consultar(
  { idrelatorioconfiguracao: 190, idrelatorioconsulta: 95, idrelatorioconfiguracaoleiaute: 190, idrelatoriousuarioleiaute: 563 },
  ['SomenteMercadoriaOriginalFabrica=False', 'ConsiderarTecnico=True', 'SituacaoConcluidaNF=null', 'VeiculoCliente=null',
    `Periododeemissaoinicial=${ini}`, `Periododeemissaofinal=${fim}`, 'Modelo=null', 'Tipodeordemdeservico=null',
    'Consultor=null', 'Tiposervico=null', 'Tecnico=null', 'NumeroOS=null', 'Segmento=null', 'OSSituacao=1,2,3,4,5,6,7,8',
    'ItensServicosCancelados=False', 'Municipio=null', 'NaoIncluirPessoa=null', 'TipoRecepcao=null', 'EstadoVeiculo=null',
    'TipoOrdemServicoInterno=null', 'TipoBaixaDocumento=null', 'NomeEmissaoDocumento=null', 'TipoVeiculoOS=null',
    'Pessoa=null', `Tipoitem=${tipoItem}`, 'TipoDeVeiculoModelo=null', 'GrupoDoModelo=null', 'NumeroContratoFrotista=',
    'EquipeAtendimentoFrotista=null', 'SomenteManutencaoFrotista=False', 'FontePagadora=null', 'NumeroColeta='].join(';'),
)

const situacaoOs = (s) => { const t = txt(s).toLowerCase(); return t ? t[0].toUpperCase() + t.slice(1) : '' } // CANCELADA → Cancelada

function montarOs(linhas, linhasPecas) {
  const porChave = new Map()
  for (const l of linhas) {
    const empresa = fantasia(l.fantasiaempresa), numero = txt(l.numero), data = dia(l.datahoraemissao)
    if (!empresa || !numero || !data) continue
    const chave = `${empresa}#${numero}`
    const tipo = txt(l.ostipo), situacao = situacaoOs(l.ossituacao), total = Number(l.valortotal) || 0
    const ja = porChave.get(chave)
    if (ja) {
      ja.total += total
      if (tipo && !ja.tipos.includes(tipo)) ja.tipos.push(tipo)
      if (ja.situacao === 'Cancelada') ja.situacao = situacao // só fica Cancelada se todas as linhas forem
      continue
    }
    porChave.set(chave, {
      empresa, numero, data, situacao, tipos: tipo ? [tipo] : [], chassi: txt(l.chassi).toUpperCase(),
      cliente: txt(l.pessoa), consultor: txt(l.pessoaconsultor), agendador: '', servico: 0, produto: 0, desconto: 0, total,
      tipo_agendamento: '', fonte_tipo_agendamento: '', origem: FONTE_MICROWORK,
    })
  }
  for (const l of linhasPecas) {
    const o = porChave.get(`${fantasia(l.fantasiaempresa)}#${txt(l.numero)}`)
    if (o) o.produto += Number(l.valortotal) || 0
  }
  for (const o of porChave.values()) {
    o.total = Math.round(o.total * 100) / 100
    o.produto = Math.round(o.produto * 100) / 100
    o.servico = Math.round((o.total - o.produto) * 100) / 100
    o.tipo_os = o.tipos.join(' / ')
  }
  return [...porChave.values()]
}

function montarAgendamentos(linhas) {
  const porId = new Map()
  for (const l of linhas) {
    const empresa = fantasia(l.fantasiaempresa), data = dia(l.datainiciorecepcao)
    if (!empresa || !data || porId.has(l.idoficinaagendamento)) continue
    const situacao = txt(l.oficinaagendamentosituacao).toUpperCase()
    const badge = txt(l.badgesituacao).replace(/<[^>]+>/g, '').trim().toUpperCase()
    const tipo = txt(l.tipodeagendamento)
    porId.set(l.idoficinaagendamento, {
      empresa, data, status: STATUS[situacao] || 'AGE', status_origem: situacao,
      tipo: TIPOS[tipo.toUpperCase()] || tipo, os: null, fonte: FONTE_MICROWORK,
      compareceu: situacao !== 'CANCELADO' && (badge === 'OS' || situacao === 'BAIXADO'),
      criado: null, cod_cliente: null, cliente: txt(l.proprietario), chassi: txt(l.chassi).toUpperCase(), placa: txt(l.placa),
      modelo: txt(l.modelo), agendador: txt(l.usuariobaseagendamento).replace(/^\d+\s*-\s*/, ''), funcionario: txt(l.consultor),
      servicos: txt(l.tipoos).split(',').map(s => s.trim()).filter(Boolean), obs: '', data_abertura: null,
      data_cancelamento: null, motivo_cancelamento: txt(l.motivocancelamento),
    })
  }
  return [...porId.values()]
}

// Liga o agendamento que compareceu à O.S. (cada O.S. serve a um agendamento só): primeiro as do mesmo dia, depois
// as de até 3 dias. Havendo mais de uma, fica a do mesmo tipo de O.S. do agendamento e, por fim, a de maior valor.
function ligarOs(agendamentos, oses) {
  const porVeiculo = new Map()
  for (const o of oses) {
    if (!o.chassi || o.situacao === 'Cancelada') continue
    const k = `${o.empresa}#${o.chassi}`
    if (porVeiculo.has(k)) porVeiculo.get(k).push(o); else porVeiculo.set(k, [o])
  }
  const usadas = new Set()
  const compareceram = agendamentos.filter(a => a.compareceu && a.chassi)
  for (const limite of [0, DIAS_LIGACAO_OS]) {
    for (const a of compareceram) {
      if (a.os) continue
      const mesmoTipo = (o) => (o.tipos.some(t => a.servicos.includes(t)) ? 0 : 1)
      const os = (porVeiculo.get(`${a.empresa}#${a.chassi}`) || [])
        .filter(o => !usadas.has(o) && diasEntre(o.data, a.data) <= limite)
        .sort((x, y) => diasEntre(x.data, a.data) - diasEntre(y.data, a.data) || mesmoTipo(x) - mesmoTipo(y) || y.total - x.total)[0]
      if (!os) continue
      usadas.add(os)
      a.os = os.numero
      a.data_abertura = os.data
      os.tipo_agendamento = a.tipo
      os.fonte_tipo_agendamento = FONTE_MICROWORK
      os.agendador = a.agendador
    }
  }
}

// O.S. e agendamentos das Motos desde 1º de janeiro de anoInicial (agenda futura incluída).
export async function getAgendamentoMotos(anoInicial) {
  const hoje = new Date()
  const limite = new Date(hoje.getTime() + DIAS_AGENDA_FUTURA * 864e5).toISOString().slice(0, 10)
  const anos = []
  for (let a = anoInicial; a <= Number(limite.slice(0, 4)); a++) anos.push(a)
  const periodos = anos.map(a => [`${a}-01-01`, `${a}-12-31` < limite ? `${a}-12-31` : limite])
  const juntar = async (f) => (await Promise.all(periodos.map(([i, fim]) => f(i, fim)))).flat()
  const fonteAg = await carregarFonteAgendamentos()
  const [ags, os, pecas] = await Promise.all([
    juntar(consultarAgendamentos(fonteAg)),
    juntar((i, f) => consultarOs(i, f, '1,2,3,4')),
    juntar((i, f) => consultarOs(i, f, '1')),
  ])
  const rows = montarOs(os, pecas)
  const agendamentos = montarAgendamentos(ags)
  ligarOs(agendamentos, rows)
  rows.forEach(o => { delete o.tipos })
  console.log(`[AgendamentoCRM] MicroWork (Motos): ${rows.length} O.S. e ${agendamentos.length} agendamento(s)`)
  return { rows, agendamentos }
}
