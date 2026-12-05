/**
 * microworkIntegracao.js
 *
 * Integração com a API de terceiros do MicroWork Cloud (relatórios).
 * Requer a variável de ambiente MICROWORK_API_TOKEN (Bearer token).
 */

import axios from 'axios'

const API_URL = 'https://microworkcloud.com.br/api/integracao/terceiro'

export function isMicroworkConfigured() {
  return !!process.env.MICROWORK_API_TOKEN
}

function hojeISO() {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dia}`
}

// Filtros do relatório "Garantias a Receber" (Honda). Data inicial é fixa (2020-01-01);
// data final é sempre a data atual no momento da chamada (clique em "Atualizar" na tela).
function montarFiltrosGarantiasReceber() {
  return [
    'DocumentoCancelado=False',
    'AVista=False',
    'Especie=null',
    'Vendedor=null',
    'Origem=null',
    'QuantidadeParcelas=0',
    'Portador=199,148,599,449,499,649,549,399,299,249,150,349,149,1137,1217,1777,937,938,939,940,941,942,943,944,945,946,947,948,949,1135,1215,1778,597,497,1187,647,547,397,247,143,297,144,347,447,197,1107,142,1708',
    'Pessoa=null',
    'SomenteSemProvisao=True',
    'ComDocumentoFiscal=True',
    'Receita=null',
    'Modalidadedecobranca=null',
    'Municipio=null',
    'DataVencimento=',
    'Datademovimentacaoinicial=2020-01-01',
    'SituacaoCobrancaBancaria=False',
    `Datademovimentacaofinal=${hojeISO()}`,
    'Situacao=1',
    'Departamento=null',
    'SomenteComProvisao=True',
    'RelacaoComercial=null',
  ].join(';')
}

// Primeiro e último dia do mês/ano informado, no formato AAAA-MM-DD exigido pela API.
function primeiroUltimoDiaMes(ano, mes) {
  const primeiro = new Date(ano, mes - 1, 1)
  const ultimo = new Date(ano, mes, 0)
  const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  return { inicio: fmt(primeiro), fim: fmt(ultimo) }
}

// Consulta genérica, usada pelos relatórios cadastrados em dim_fontes_microwork (tela
// Fonte MicroWork, dentro de Regras de Comissões). O período (Periododeconclusaoinicial/
// Periododeconclusaofinal) é sempre o mês/ano escolhido na tela — dia 1 até o último dia do
// mês — e é concatenado aqui no backend, nunca guardado no cadastro.
export async function buscarRelatorioMicrowork({
  idrelatorioconfiguracao, idrelatorioconsulta, idrelatorioconfiguracaoleiaute, idrelatoriousuarioleiaute,
  ididioma, listaempresas, filtrosFixos, ano, mes,
  // Nem todo relatório usa o mesmo nome de campo pro período — cada Fonte MicroWork configura
  // o seu (dim_fontes_microwork.campo_periodo_inicio/fim); default mantém o nome genérico de sempre.
  campoPeriodoInicio = 'Periododeconclusaoinicial', campoPeriodoFim = 'Periododeconclusaofinal',
}) {
  const token = process.env.MICROWORK_API_TOKEN
  if (!token) throw new Error('MICROWORK_API_TOKEN não configurado no ambiente')

  const { inicio, fim } = primeiroUltimoDiaMes(Number(ano), Number(mes))
  // Tira dos filtros cadastrados o período que vier colado junto (ex.: filtros copiados do MicroWork com
  // "Periodoinicial=2026-12-01;Periodofinal=2026-12-04"): o período é sempre o do mês consultado, acrescentado
  // abaixo — repetido, a API recusa com 400 "An item with the same key has already been added" (05/12/2026).
  const camposPeriodo = new Set([campoPeriodoInicio, campoPeriodoFim].map(c => String(c).trim().toLowerCase()))
  const filtrosBase = (filtrosFixos || '').split(';').map(f => f.trim()).filter(Boolean)
    .filter(f => !camposPeriodo.has(f.split('=')[0].trim().toLowerCase()))
    .join(';')
  const filtros = `${filtrosBase}${filtrosBase ? ';' : ''}${campoPeriodoInicio}=${inicio};${campoPeriodoFim}=${fim}`

  const payload = {
    idrelatorioconfiguracao,
    idrelatorioconsulta,
    idrelatorioconfiguracaoleiaute,
    idrelatoriousuarioleiaute,
    ididioma: ididioma ?? 1,
    listaempresas: listaempresas || [],
    filtros,
  }

  const response = await axios.post(API_URL, payload, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    timeout: 60_000,
  })
  return response.data
}

// ── OS em aberto (Auditoria O.S. Aberta — empresas do agrupamento Caiobá Motos) ──
// Relatório MicroWork de ordens de serviço em aberto (OSSituacao=1,8,2,7,5,6). O período de
// emissão vai de 2015-01-01 até hoje, para pegar toda OS ainda aberta. A empresa é o
// dim_empresas.codigo_empresa (= id da empresa no MicroWork: 4 Campo Grande, 9 Barretos).
function montarFiltrosOsAbertas() {
  return [
    'SomenteMercadoriaOriginalFabrica=False', 'ConsiderarTecnico=True', 'SituacaoConcluidaNF=null', 'VeiculoCliente=null',
    `Periododeemissaofinal=${hojeISO()}`, 'Periododeemissaoinicial=2015-01-01',
    'Modelo=null', 'Tipodeordemdeservico=null', 'Consultor=null', 'Tiposervico=null', 'Tecnico=null', 'NumeroOS=null',
    'Segmento=null', 'OSSituacao=1,8,2,7,5,6', 'ItensServicosCancelados=False', 'Municipio=null', 'NaoIncluirPessoa=null',
    'TipoRecepcao=null', 'EstadoVeiculo=null', 'TipoOrdemServicoInterno=null', 'TipoBaixaDocumento=null',
    'NomeEmissaoDocumento=null', 'TipoVeiculoOS=null', 'Pessoa=null', 'Tipoitem=3,1,4,2', 'TipoDeVeiculoModelo=null',
    'GrupoDoModelo=null', 'NumeroContratoFrotista=', 'EquipeAtendimentoFrotista=null', 'SomenteManutencaoFrotista=False',
    'FontePagadora=null', 'NumeroColeta=',
  ].join(';')
}

// Devolve as OS no mesmo formato das linhas do SharePoint (ROF001_OSABERTA) usado na importação.
export async function buscarOsAbertasMicrowork(codigoEmpresa) {
  const token = process.env.MICROWORK_API_TOKEN
  if (!token) throw new Error('MICROWORK_API_TOKEN não configurado no ambiente')

  const payload = {
    idrelatorioconfiguracao: 190,
    idrelatorioconsulta: 95,
    idrelatorioconfiguracaoleiaute: 190,
    idrelatoriousuarioleiaute: 563,
    ididioma: 1,
    listaempresas: [Number(codigoEmpresa)],
    filtros: montarFiltrosOsAbertas(),
  }
  const response = await axios.post(API_URL, payload, {
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    timeout: 60_000,
  })
  const linhas = Array.isArray(response.data) ? response.data : []
  return linhas.map(l => ({
    os_numero:            String(l.numero ?? '').trim(),
    empresa_nome:         String(l.fantasiaempresa ?? '').trim(),
    data_criacao:         l.datahoraemissao ? String(l.datahoraemissao).slice(0, 10) : null,
    consultor_nome:       String(l.pessoaconsultor ?? '').trim(),
    proprietario_veiculo: String(l.pessoa ?? '').trim(),
    modelo_veiculo:       String(l.modelo ?? '').trim(),
    veiculo_placa:        String(l.placa ?? '').trim(),
    veiculo_chassi:       String(l.chassi ?? '').trim(),
    tipo_os_descricao:    String(l.ostipo ?? '').trim(),
    tipo_os_sigla:        '',
    total:                Number(l.valortotal) || 0,
    produto:              0,
    servico:              0,
  })).filter(r => r.os_numero !== '')
}

export async function buscarGarantiasReceberHonda() {
  const token = process.env.MICROWORK_API_TOKEN
  if (!token) throw new Error('MICROWORK_API_TOKEN não configurado no ambiente')

  const payload = {
    idrelatorioconfiguracao: 223,
    idrelatorioconsulta: 111,
    idrelatorioconfiguracaoleiaute: 223,
    idrelatoriousuarioleiaute: 926,
    ididioma: 1,
    listaempresas: [1, 2, 13, 4, 5, 6, 8, 9, 10, 11, 12, 16, 14, 15],
    filtros: montarFiltrosGarantiasReceber(),
  }

  const response = await axios.post(API_URL, payload, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    timeout: 60_000,
  })
  return response.data
}
