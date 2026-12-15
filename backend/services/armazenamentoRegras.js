// Regras do Boletim Técnico DAF BT-096-26 REV. 1 — Controle de Armazenamento de Veículos Novos (15/12/2026).
// ATENÇÃO: este arquivo tem uma CÓPIA IDÊNTICA em backend/services/armazenamentoRegras.js (alerta por e-mail).
// O backend é publicado sozinho (Railway) e não enxerga a pasta src. Ao mudar uma regra, copie o arquivo inteiro
// para o outro lugar. Sem imports de propósito: roda no navegador e no Node.


// ── Regras (engrenagem › Regras do armazenamento, arm_config.regras; 15/12/2026) ──
// Padrão = BT-096-26 REV. 1. O que estiver gravado no banco substitui o padrão; regra inválida volta ao padrão inteiro.
// acoes: as etapas do cronograma (nome e prazo em dias para fazer depois da data prevista; passou = atrasada).
//   A ação 'entrada' é fixa (não sai) e só acontece no 1º ciclo.
// ciclo: cronograma do BT (item 4) = folha "Controle de Pátio": semana de armazenagem → ação. Depois de semanas_ciclo recomeça.
export const ACAO_ENTRADA = 'entrada'
export const REGRAS_PADRAO = Object.freeze({
  semanas_patio_inicial: 8, // BT item 2: veículo em armazenamento = parado 8 semanas ou mais
  meses_fluido: 6,          // BT itens 6 e 8: abastecimento com 6 meses ou mais = trocar
  dias_aviso_fluido: 30,    // aviso antes de completar os meses do diesel/óleo
  semanas_ciclo: 52,        // o cronograma recomeça depois dessa semana
  acoes: Object.freeze([
    { id: 'entrada', nome: 'Entrada de veículo no armazenamento', dias_prazo: 6 },
    { id: '3_semanas', nome: 'Veículo no armazenamento a cada 3 semanas', dias_prazo: 6 },
    { id: '2_meses', nome: 'Veículo no armazenamento a cada 2 meses', dias_prazo: 6 },
    { id: '1_ano', nome: 'Veículo no armazenamento a cada 1 ano', dias_prazo: 6 },
  ].map(a => Object.freeze(a))),
  ciclo: Object.freeze([[1, 'entrada'], [4, '3_semanas'], [7, '3_semanas'], [10, '2_meses'], [13, '3_semanas'], [16, '3_semanas'], [19, '2_meses'],
    [22, '3_semanas'], [25, '3_semanas'], [28, '2_meses'], [31, '3_semanas'], [34, '3_semanas'], [37, '2_meses'], [40, '3_semanas'],
    [43, '3_semanas'], [46, '2_meses'], [49, '3_semanas'], [52, '1_ano']].map(([semana, tipo]) => Object.freeze({ semana, tipo }))),
})
export const LIMITES = { semanas_patio_inicial: [0, 104], meses_fluido: [1, 36], dias_aviso_fluido: [0, 180], semanas_ciclo: [1, 260] }
export const LIMITE_PRAZO = [0, 60]
const ROTULO = { semanas_patio_inicial: 'Semanas até o armazenamento', meses_fluido: 'Meses para troca de diesel/óleo', dias_aviso_fluido: 'Dias de aviso antes da troca', semanas_ciclo: 'Semanas do ciclo' }
const inteiro = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN)
const entre = (n, [min, max]) => Number.isInteger(n) && n >= min && n <= max

// Lista de erros (vazia = regras válidas); usada na janela da engrenagem e para decidir se vale o padrão
export function validarRegras(r) {
  const erros = []
  for (const [k, lim] of Object.entries(LIMITES)) if (!entre(inteiro(r?.[k]), lim)) erros.push(`${ROTULO[k]}: número inteiro de ${lim[0]} a ${lim[1]}`)
  const acoes = Array.isArray(r?.acoes) ? r.acoes : []
  const ids = new Set()
  for (const a of acoes) {
    const nome = String(a?.nome ?? '').trim()
    if (!a?.id || ids.has(a.id)) erros.push(`Ação "${nome || '—'}": identificação repetida`)
    ids.add(a?.id)
    if (!nome) erros.push('Toda ação precisa de nome')
    if (!entre(inteiro(a?.dias_prazo), LIMITE_PRAZO)) erros.push(`Ação "${nome || '—'}": prazo de ${LIMITE_PRAZO[0]} a ${LIMITE_PRAZO[1]} dias`)
  }
  if (!ids.has(ACAO_ENTRADA)) erros.push('A ação de entrada não pode ser retirada')
  const ciclo = Array.isArray(r?.ciclo) ? r.ciclo : []
  const total = inteiro(r?.semanas_ciclo)
  const vistas = new Set()
  for (const e of ciclo) {
    const s = inteiro(e?.semana)
    if (!Number.isInteger(s) || s < 1 || (Number.isInteger(total) && s > total)) erros.push(`Cronograma: semana ${e?.semana ?? '—'} fora de 1 a ${total || '—'}`)
    else if (vistas.has(s)) erros.push(`Cronograma: semana ${s} repetida`)
    vistas.add(s)
    if (!ids.has(e?.tipo)) erros.push(`Cronograma: semana ${e?.semana ?? '—'} sem ação`)
  }
  if (!ciclo.some(e => ids.has(e?.tipo) && e.tipo !== ACAO_ENTRADA)) erros.push('Cronograma: precisa de pelo menos uma ação além da entrada')
  return [...new Set(erros)]
}
export function normalizarRegras(r) {
  if (!r || typeof r !== 'object') return REGRAS_PADRAO
  const junto = { ...REGRAS_PADRAO, ...r }
  if (validarRegras(junto).length) return REGRAS_PADRAO
  const n = {
    ...junto,
    acoes: junto.acoes.map(a => ({ id: a.id, nome: String(a.nome).trim(), dias_prazo: inteiro(a.dias_prazo) })),
    ciclo: junto.ciclo.map(e => ({ semana: inteiro(e.semana), tipo: e.tipo })).sort((a, b) => a.semana - b.semana),
  }
  for (const k of Object.keys(LIMITES)) n[k] = inteiro(n[k])
  return n
}

// Regras em uso (a tela define ao carregar; o backend define antes de calcular o e-mail).
// TIPOS (id → nome da ação) acompanha as regras em uso; ação apagada que ainda tem inspeção aparece pelo id.
let ATUAIS = REGRAS_PADRAO
export const TIPOS = {}
function aplicarTipos() {
  for (const k of Object.keys(TIPOS)) delete TIPOS[k]
  for (const a of ATUAIS.acoes) TIPOS[a.id] = a.nome
}
aplicarTipos()
export const definirRegras = (r) => { ATUAIS = normalizarRegras(r); aplicarTipos(); return ATUAIS }
export const regrasAtuais = () => ATUAIS
export const nomeAcao = (id) => TIPOS[id] || id
const prazoDe = (R, tipo) => R.acoes.find(a => a.id === tipo)?.dias_prazo ?? 6

// ── Datas (sempre texto AAAA-MM-DD, sem fuso) ──
export const hojeIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Campo_Grande' }).format(new Date())
export const dataBr = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—')
const paraData = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d)) }
const paraIso = (dt) => dt.toISOString().slice(0, 10)
export const somarDias = (iso, n) => { const d = paraData(iso); d.setUTCDate(d.getUTCDate() + n); return paraIso(d) }
export const diasEntre = (de, ate) => Math.round((paraData(ate) - paraData(de)) / 86400000)
export function somarMeses(iso, n) {
  const d = paraData(iso)
  const dia = d.getUTCDate()
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n)
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()
  d.setUTCDate(Math.min(dia, ultimo))
  return paraIso(d)
}
const maior = (...datas) => datas.filter(Boolean).sort().at(-1) || null

export const inicioArmazenagem = (v, R = ATUAIS) => v.data_inicio_armazenagem || somarDias(v.data_entrada, R.semanas_patio_inicial * 7)

// Etapas do cronograma com a data prevista (semana N começa em início + (N-1) semanas) e a inspeção registrada.
// Vai até o fim do 1º ciclo ou até passar de hoje (o que for maior), sempre com a próxima etapa futura incluída.
export function cronograma(v, inspecoes, hoje = hojeIso(), R = ATUAIS) {
  const inicio = inicioArmazenagem(v, R)
  const porSemana = new Map(inspecoes.map(i => [i.semana, i]))
  const etapas = []
  for (let ano = 0; ; ano++) {
    for (const { semana: s, tipo } of R.ciclo) {
      if (ano > 0 && tipo === ACAO_ENTRADA) continue
      const semana = ano * R.semanas_ciclo + s
      const data = somarDias(inicio, (semana - 1) * 7)
      etapas.push({ semana, tipo, data, inspecao: porSemana.get(semana) || null })
      if (semana >= R.semanas_ciclo && data > hoje) return etapas
    }
  }
}

// Diesel e óleo: vale a data mais recente entre a etiqueta da fábrica e as trocas registradas aqui
export function fluido(dataEtiqueta, inspecoes, campo, hoje = hojeIso(), R = ATUAIS) {
  const ultima = maior(dataEtiqueta, ...inspecoes.filter(i => i[campo]).map(i => i.data))
  if (!ultima) return { status: 'sem_data', ultima: null, vence: null }
  const vence = somarMeses(ultima, R.meses_fluido)
  const status = vence <= hoje ? 'vencido' : somarDias(vence, -R.dias_aviso_fluido) <= hoje ? 'a_vencer' : 'ok'
  return { status, ultima, vence }
}
const PESO_FLUIDO = { vencido: 3, a_vencer: 2, sem_data: 1, ok: 0 }
export const piorFluido = (a, b) => (PESO_FLUIDO[a.status] >= PESO_FLUIDO[b.status] ? a : b)

// Situação do veículo: a etapa "atual" é a última com data prevista até hoje.
// Sem inspeção registrada: até o prazo da ação (dias_prazo, padrão 6) dias depois = ação esta semana; depois disso = atrasada.
export function situacaoVeiculo(v, inspecoes, hoje = hojeIso(), R = ATUAIS) {
  const etapas = cronograma(v, inspecoes, hoje, R)
  const inicio = inicioArmazenagem(v, R)
  const diasPatio = diasEntre(v.data_entrada, v.saida_data && v.situacao !== 'no_patio' ? v.saida_data : hoje)
  const diesel = fluido(v.etiqueta_diesel, inspecoes, 'diesel_trocado', hoje, R)
  const oleo = fluido(v.etiqueta_oleo, inspecoes, 'oleo_trocado', hoje, R)
  const base = { etapas, inicio, diasPatio, semanasPatio: Math.floor(diasPatio / 7), diesel, oleo, fluidoPior: piorFluido(diesel, oleo) }
  const naoRealizadas = etapas.filter(e => e.data < somarDias(hoje, -prazoDe(R, e.tipo)) && !e.inspecao)

  if (v.situacao !== 'no_patio') return { ...base, status: v.situacao, emRegime: false, atual: null, proxima: null, naoRealizadas }
  if (hoje < inicio) return { ...base, status: 'patio_inicial', emRegime: false, atual: null, proxima: etapas[0], naoRealizadas: [] }

  const semanaArmazenagem = Math.floor(diasEntre(inicio, hoje) / 7) + 1
  let iAtual = -1
  etapas.forEach((e, i) => { if (e.data <= hoje) iAtual = i })
  const atual = etapas[iAtual]
  const proxima = etapas[iAtual + 1] || null
  let status
  if (!atual.inspecao) status = diasEntre(atual.data, hoje) <= prazoDe(R, atual.tipo) ? 'esta_semana' : 'atrasada'
  else status = proxima && diasEntre(hoje, proxima.data) <= 6 ? 'esta_semana' : 'em_dia'
  // A etapa a fazer: a atual se ainda não foi feita; senão a próxima
  const aFazer = atual.inspecao ? proxima : atual
  return { ...base, status, emRegime: true, semanaArmazenagem, atual, proxima, aFazer, naoRealizadas }
}

// Partida semanal (pedido da área, 15/12/2026; fora do BT): ligar o veículo uma vez por semana, de segunda a domingo.
// Vale para todo veículo no pátio, mesmo no pátio inicial. Semana da entrada no pátio conta.
export const inicioSemana = (iso) => { const d = paraData(iso); return somarDias(iso, -((d.getUTCDay() + 6) % 7)) }
export function partidaSemanal(v, partidas, hoje = hojeIso()) {
  if (v.situacao !== 'no_patio') return null
  const ultima = partidas.map(p => p.data).sort().at(-1) || null
  const semana = inicioSemana(hoje)
  if (ultima && ultima >= semana) return { status: 'feita', ultima, semana }
  // semana anterior também sem partida (e o veículo já estava no pátio) = atrasada
  const anterior = somarDias(semana, -7)
  const atrasada = v.data_entrada < semana && (!ultima || ultima < anterior)
  return { status: atrasada ? 'atrasada' : 'pendente', ultima, semana }
}
