import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, CheckCircle2, Download, ExternalLink, Trophy, Calculator, BookOpen, BarChart2, Loader2, RefreshCw, Info as InfoIcon, Lock, Unlock, Plus, Trash2, Eraser, Copy, CopyPlus, Settings, FileText, X, ChevronDown, Banknote, Users, Pencil, Wrench, Link2, Unlink, ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react'
import { Bloco3ServicosVisualizacao } from '../kpi/KpiBloco3Servicos'
import { createPortal } from 'react-dom'
import { apiService } from '../../services/api'
import { fetchBloco3Servicos, fetchBloco3Pecas, fetchBloco3PosVenda, pedirQuadroCampanha } from '../../services/kpiService'
import { useSincronizacaoKpi, useAtualizacaoDiaria } from '../../hooks/useSincronizacaoKpi'
import { UltimaAtualizacao } from '../../components/kpi/DataSourceBadge'
import { useAuth } from '../../context/AuthContext'
import {
  CAMPANHA, UNIDADES_MOTOS, REGRAS_PADRAO, faixasDe, trimestreDoMes, atingimentoBlocoMatriz, montarSemanas, pesoSemana, pesoTotal, pctTxt,
  mesclarRegras, metasAprovadasDaUnidade, semanasMatrizDoMes, contribSemanaMatriz, somarQuadrosMatriz,
} from '../../utils/campanhaPosVenda'
import { confirmar } from '../../components/AvisoGlobal'
import { buscaComCoringa } from '../../utils/buscaTexto'
import BotaoInfo from '../../components/BotaoInfo'
import { INFO_PAGAMENTO, INFO_RESULTADO, INFO_RESULTADO_BLOCOS } from './campanhaInfo'
import { baixarRelatorioPagamento } from './campanhaRelatorioPagamento'
import { blocoAtingido, lerBlocosDaLoja, linksMatrizBlocos } from './campanhaBlocos'

// BI da Campanha de Bônus do Pós-Venda.
//   Regras   = em reconstrução (vazia). As regras vigentes continuam vindo de REGRAS_PADRAO e de
//              fato_campanha_regras (gravadas por mês) e são usadas pela Apuração.
//   Apuração = cada pessoa avaliada nos blocos 1, 2 e 3 da Matriz de KPIs, no mês escolhido
//              (ou no trimestre acumulado, no programa trimestral)
// Realizado vem de fato_campanha_diario (1 linha por dia × empresa × pessoa), gravada pelo
// sync da Matriz de KPIs no backend — a tela nunca lê o SharePoint, só essa tabela pequena.

// Seletores do topo (Ano/Mês) no mesmo modelo da Matriz de KPIs.
export const SEL_TOPO = 'bg-white text-slate-700 text-[11px] rounded-md px-2 py-1 border border-slate-300 focus:outline-none focus:border-blue-400 cursor-pointer'
const MESES = [
  { v: '01', label: 'Janeiro' }, { v: '02', label: 'Fevereiro' }, { v: '03', label: 'Março' },
  { v: '04', label: 'Abril' }, { v: '05', label: 'Maio' }, { v: '06', label: 'Junho' },
  { v: '07', label: 'Julho' }, { v: '08', label: 'Agosto' }, { v: '09', label: 'Setembro' },
  { v: '10', label: 'Outubro' }, { v: '11', label: 'Novembro' }, { v: '12', label: 'Dezembro' },
]
const TH = 'p-2 text-[10px] font-bold uppercase tracking-wider text-slate-400'
const CARD = 'rounded-lg border border-slate-200 bg-white shadow-sm'


const CORES_FUNCAO = {
  consultor: '#2563eb', mecanico: '#0891b2', box: '#64748b', chefe: '#7c3aed', prog: '#d97706', gerente: '#059669',
}

// Fundo de destaque das colunas Realizado Total, Realizado Ticket e Realizado Margem (Meta Total sem cor).
const COR_TOTAL = { meta: '', real: 'bg-blue-50' }
const corPct = (v) => (v >= 1 ? 'text-emerald-700' : v >= 0.8 ? 'text-amber-700' : 'text-red-600')

export const normNome = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
const PREPOSICOES = ['de', 'da', 'do', 'das', 'dos', 'e']
const nomeProprio = (s) => (s || '').toLowerCase().split(' ')
  .map((w) => (PREPOSICOES.includes(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ')

// Consultores da unidade = funcionários "1 - Trabalhando" ou "9 - Férias" no menu Funcionários, da empresa, cargo no agrupamento e departamento
// definidos na regra da função (menu Funcionários).
function consultoresDaUnidade(funcionarios, u) {
  const { agrupamentoCargo, departamento } = CAMPANHA.funcoes.consultor
  return (funcionarios || [])
    .filter((f) => f.empresa_id === u.empresaId && f.agrupamento === agrupamentoCargo
      && (!departamento || f.departamentos.some((d) => normNome(d) === normNome(departamento))))
    .map((f) => ({ id: f.id, nome: nomeProprio(f.nome_funcionario), nomeErp: normNome(f.nome_funcionario), codigo: f.codigo_sistema_bi ? String(f.codigo_sistema_bi).trim() : null }))
    .sort((a, b) => a.nome.localeCompare(b.nome))
}
// Participa quem está com Situação do Funcionário = "1 - Trabalhando" ou "9 - Férias" no menu Funcionários
// (e sem data de demissão) — quem está de férias continua na campanha. Outros afastamentos (doença,
// licença…), demitidos e cadastros sem situação ficam fora.
const SITUACOES_PARTICIPAM = new Set(['1', '9'])
export const trabalhando = (f) => SITUACOES_PARTICIPAM.has(String(f.situacao_funcionario ?? '').trim()) && !f.data_demissao

// Funcionários ativos da empresa no agrupamento + departamento da função (menu Funcionários).
function doAgrupamento(funcionarios, u, funcao) {
  const { agrupamentoCargo, departamento } = CAMPANHA.funcoes[funcao]
  const agrupamentos = [].concat(agrupamentoCargo)
  return (funcionarios || []).filter((f) => f.empresa_id === u.empresaId && agrupamentos.includes(f.agrupamento)
    && (!departamento || f.departamentos.some((d) => normNome(d) === normNome(departamento))))
}
// Cargo entra como Mecânico? Regra salva (lista de cargos) ou, sem regra, cargos que começam com "MECÂNICO".
const cargoEhMecanico = (cargo, cargosRegra) => (Array.isArray(cargosRegra)
  ? cargosRegra.includes(normNome(cargo))
  : normNome(cargo).startsWith('MECANICO'))
function mecanicosDaUnidade(funcionarios, u, regras) {
  return doAgrupamento(funcionarios, u, 'mecanico')
    .filter((f) => cargoEhMecanico(f.cargo_nome, regras.funcoes.mecanico.cargos))
    .map((f) => ({ id: f.id, nome: nomeProprio(f.nome_funcionario), nomeErp: normNome(f.nome_funcionario), cargo: f.cargo_nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome))
}
// Chefe de Oficina: ativos do agrupamento da função nos cargos marcados para a unidade na regra.
function porCargosDaUnidade(funcionarios, u, regras, funcao) {
  const cargos = regras.funcoes[funcao].cargos?.[u.id] || []
  return doAgrupamento(funcionarios, u, funcao)
    .filter((f) => cargos.includes(normNome(f.cargo_nome)))
    .map((f) => ({ id: f.id, nome: nomeProprio(f.nome_funcionario), cargo: f.cargo_nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome))
}
// Gerente Geral de Pós-Vendas: ativos do agrupamento da regra, em qualquer empresa Trucks, nos cargos da regra.
function gerentesGeraisTrucks(funcionarios, regras) {
  const { agrupamento, cargos = [] } = regras.funcoes.gerenteGeral
  const empresas = new Set(CAMPANHA.unidades.map((x) => x.empresaId))
  return (funcionarios || [])
    .filter((f) => empresas.has(f.empresa_id) && f.agrupamento === agrupamento && cargos.includes(normNome(f.cargo_nome)))
    .map((f) => ({ id: f.id, nome: nomeProprio(f.nome_funcionario), cargo: f.cargo_nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome))
}

// ── Permissões (Configurações › Grupos de Acessos / Matriz de Permissões) ────────────────────────
// Abas e empresas são itens de menu (marcar = pode ver); botões são ações da aba (acoesMenu.js).
export const CAMPANHA_ABAS = [
  { k: 'regras', label: 'Regras', icon: BookOpen, perm: 'bi/campanha/regras' },
  { k: 'apuracao', label: 'Apuração', icon: Calculator, perm: 'bi/campanha/apuracao' },
  { k: 'resultado', label: 'Resultado', icon: BarChart2, perm: 'bi/campanha/resultado' },
  { k: 'pagamento', label: 'Pagamento', icon: Banknote, perm: 'bi/campanha/pagamento' },
]
export const CAMPANHA_ABAS_PERMS = CAMPANHA_ABAS.map((a) => a.perm)
// Abas da tela: Apuração e Resultado viraram UMA aba ("Resultado") com uma tabela só: contribuição e
// faixa (permissão da Apuração) + colunas de bônus em R$ (permissão do Resultado).
export const ABAS_TELA = [
  { k: 'regras', label: 'Regras', icon: BookOpen, perms: ['bi/campanha/regras'] },
  { k: 'resultado', label: 'Resultado', icon: BarChart2, perms: ['bi/campanha/apuracao', 'bi/campanha/resultado'] },
  { k: 'pagamento', label: 'Pagamento', icon: Banknote, perms: ['bi/campanha/pagamento'] },
]
export const PERM_EMPRESA = { TRUCKS: 'bi/campanha/empresa-trucks', CG: 'bi/campanha/empresa-cg', DOU: 'bi/campanha/empresa-dou', TL: 'bi/campanha/empresa-tl', CS: 'bi/campanha/empresa-cs' }

// ── Participantes por cargo (Bônus-alvo - Serviços) ──────────────────────────────────────────────
// Cada linha do Bônus-alvo define QUEM aparece na Apuração/Resultado/Pagamento: as pessoas da
// empresa cujos cargos estão agrupados na linha (aba Regras › "Cargos"). Linhas fixas guardam a lista
// em regras.cargosLinha[unidade][linha]; sem lista salva, vale a regra antiga de cada função.
// Grupos criados pelo usuário ("Adicionar cargo") ficam em regras.gruposBonus[unidade][k] =
// { nome, cargos, meta, supermeta }. Ainda NÃO entram na Apuração/Resultado/Pagamento: o valor é ligado
// à performance dos blocos 1, 2 e 3, e o Bloco 3 desses cargos será criado depois.
export const pessoaDe = (f) => ({
  id: f.id, nome: nomeProprio(f.nome_funcionario), nomeErp: normNome(f.nome_funcionario),
  codigo: f.codigo_sistema_bi ? String(f.codigo_sistema_bi).trim() : null, cargo: f.cargo_nome,
})
// Funcionários "1 - Trabalhando" da empresa nos cargos da lista (consultor/mecânico: só do departamento
// da função, ex. OFICINA (SERVIÇOS), porque os indicadores são da oficina).
function porListaDeCargos(funcionarios, u, cargos, departamento = null) {
  const alvo = new Set((cargos || []).map(normNome))
  return (funcionarios || [])
    .filter((f) => f.empresa_id === u.empresaId && alvo.has(normNome(f.cargo_nome))
      && (!departamento || f.departamentos.some((d) => normNome(d) === normNome(departamento))))
    .map(pessoaDe)
    .sort((a, b) => a.nome.localeCompare(b.nome))
}
function montarParticipantes(funcionarios, u, regras, unidade) {
  const lista = regras.cargosLinha?.[unidade] || {}
  const dep = (fn) => CAMPANHA.funcoes[fn]?.departamento || null
  return {
    consultores: lista.consultor ? porListaDeCargos(funcionarios, u, lista.consultor, dep('consultor')) : consultoresDaUnidade(funcionarios, u),
    mecanicos: lista.mecanico ? porListaDeCargos(funcionarios, u, lista.mecanico, dep('mecanico')) : mecanicosDaUnidade(funcionarios, u, regras),
    chefes: lista.chefe ? porListaDeCargos(funcionarios, u, lista.chefe) : porCargosDaUnidade(funcionarios, u, regras, 'chefe'),
    gerentes: lista.gerente ? porListaDeCargos(funcionarios, u, lista.gerente) : porCargosDaUnidade(funcionarios, u, regras, 'gerente'),
    // Funções do Bônus-alvo ainda sem Bloco 3: aparecem na tabela com "—".
    semCalculo: {
      box: porListaDeCargos(funcionarios, u, lista.box || []),
      prog: porListaDeCargos(funcionarios, u, lista.prog || []),
    },
    grupos: Object.entries(regras.gruposBonus?.[unidade] || {}).map(([k, g]) => ({
      k, nome: g.nome || 'Grupo', pessoas: porListaDeCargos(funcionarios, u, g.cargos),
    })),
  }
}

// ── Regras vinculadas por quadro ("Vale também para") ─────────────────────────────────────────────
// Na empresa de origem, cada quadro da aba Regras pode valer também para outras empresas:
// regras.vinculos = { chave: ['DOU'], bonus: [...], faixas: [...] }. A empresa vinculada continua com a
// própria linha em fato_campanha_regras, mas na leitura aquele quadro vem da origem (mesmo mês) — sem
// cópia: mudou na origem, vale na hora. TRUCKS (Gerente Geral) fica fora.
const QUADROS_VINCULO = { chave: 'Regras-chave', bonus: 'Bônus-alvo', faixas: 'Faixas de pagamento' }
const UNIDADES_VINCULO = ['CG', 'DOU', 'TL', 'CS']
// Partes do Bônus-alvo gravadas por empresa (regras[mapa][unidade]). "Empresas que compõem o resultado"
// fica de fora: é de cada empresa.
const MAPAS_BONUS = ['gruposBonus', 'cargosLinha', 'quadroLinha', 'linhasRemovidas', 'nomesLinha', 'bonusBloqueado', 'regrasGarantias', 'resultadoSemanal']
// Quadro de quem segue cada parte: { chave: 'CG', … } (a 1ª origem que listar a empresa).
function origensDosVinculos(linhasMes, unidade) {
  const segue = {}
  if (!UNIDADES_VINCULO.includes(unidade)) return segue
  for (const q of Object.keys(QUADROS_VINCULO)) {
    const origem = (linhasMes || []).find((l) => l.unidade !== unidade && (l.dados?.vinculos?.[q] || []).includes(unidade))
    if (origem) segue[q] = origem.unidade
  }
  return segue
}
// Quadro da Matriz próprio de uma casa (ex.: "GERENTE DE SERVIÇO - CAMPO GRANDE"): ao seguir o Bônus-alvo
// de outra empresa, a função continua apontando para o quadro da própria casa.
const quadroDaCasa = (id) => String(CAMPANHA.unidades.find((u) => u.id === id)?.quadroMatriz || '').toUpperCase()
function trocarQuadroDaCasa(quadroLinha, de, para) {
  if (!quadroLinha) return quadroLinha
  const qDe = normNome(quadroDaCasa(de))
  return Object.fromEntries(Object.entries(quadroLinha).map(([k, c]) => [k,
    c && qDe && normNome(c.quadro) === qDe ? { ...c, quadro: quadroDaCasa(para) } : c]))
}
// Regras efetivas da empresa: as próprias + os quadros que ela segue (copiados da origem para a chave dela).
function aplicarVinculos(regras, unidade, linhasMes) {
  const segue = origensDosVinculos(linhasMes, unidade)
  let r = regras
  const daOrigem = (u) => mesclarRegras(REGRAS_PADRAO, (linhasMes || []).find((l) => l.unidade === u)?.dados)
  if (segue.chave) r = { ...r, regrasChave: daOrigem(segue.chave).regrasChave }
  if (segue.faixas) {
    const o = daOrigem(segue.faixas)
    r = comValor(r, ['faixasUnidade', unidade], faixasDe(o, segue.faixas) || [])
    r = comValor(r, ['faixasGarantias', unidade], o.faixasGarantias?.[segue.faixas] || [])
  }
  if (segue.bonus) {
    const u = segue.bonus
    const o = daOrigem(u)
    r = { ...r, pesosBlocos: o.pesosBlocos }
    for (const [fn, f] of Object.entries(o.funcoes || {})) {
      if (f?.alvo && typeof f.alvo === 'object') r = comValor(r, ['funcoes', fn, 'alvo', unidade], f.alvo[u] ?? 0)
      if (f?.supermeta && typeof f.supermeta === 'object') r = comValor(r, ['funcoes', fn, 'supermeta', unidade], f.supermeta[u] ?? null)
      if (f?.participa && typeof f.participa === 'object') r = comValor(r, ['funcoes', fn, 'participa', unidade], f.participa[u] ?? true)
      // Chefe de Oficina: valor sem separação por empresa (funcoes.chefe.valores).
      if (fn === 'chefe' && f?.valores && !(regras.linhasProprias || []).includes(fn)) r = comValor(r, ['funcoes', fn, 'valores'], f.valores)
    }
    for (const mapa of MAPAS_BONUS) {
      const v = mapa === 'quadroLinha' ? trocarQuadroDaCasa(o[mapa]?.[u], u, unidade) : o[mapa]?.[u]
      r = comValor(r, [mapa, unidade], v ?? {})
    }
    // Funções que a origem marcou como "não vale" para esta empresa (Editar › Vale também nas empresas
    // vinculadas): regras.linhasForaVinculo[linha] = ['DOU', …] → somem aqui (como linha excluída).
    r = { ...r, linhasForaVinculo: o.linhasForaVinculo || {} }
    for (const k of regras.linhasProprias || []) {
      // Função excluída na regra compartilhada: quem tem valor próprio nela continua com a sua.
      if (r.linhasRemovidas?.[unidade]?.[k]) r = comValor(r, ['linhasRemovidas', unidade, k], false)
    }
    for (const [k, ids] of Object.entries(o.linhasForaVinculo || {})) {
      if ((ids || []).includes(unidade)) r = comValor(r, ['linhasRemovidas', unidade, k], true)
    }
    // Funções com VALOR PRÓPRIO nesta empresa (engrenagem › "Usar valor próprio neste cargo"):
    // regras.linhasProprias = ['gmvi3il59', …] na linha da própria empresa. O resto do Bônus-alvo segue
    // a origem; essas funções ficam com meta, supermeta, cargos, quadro, nome e semanal/mensal daqui.
    for (const k of regras.linhasProprias || []) {
      if (regras.funcoes?.[k]) {
        for (const prop of ['alvo', 'supermeta']) r = comValor(r, ['funcoes', k, prop, unidade], regras.funcoes[k]?.[prop]?.[unidade] ?? null)
      }
      const grupo = regras.gruposBonus?.[unidade]?.[k]
      if (grupo) r = comValor(r, ['gruposBonus', unidade, k], grupo)
      for (const mapa of ['cargosLinha', 'quadroLinha', 'nomesLinha', 'resultadoSemanal']) {
        const v = regras[mapa]?.[unidade]?.[k]
        if (v !== undefined) r = comValor(r, [mapa, unidade, k], v)
      }
    }
  }
  return { regras: r, segue }
}
// Caminho inverso (28/12/2026, pedido do usuário): a regra compartilhada pode ser alterada em QUALQUER empresa
// que a segue. Leva para a linha da origem só o que mudou entre `antes` e `depois` (regras efetivas de
// `unidade`); as outras lojas passam a ler o valor novo na hora. Funções com valor próprio não entram.
// dadosOrigem: { [empresa de origem]: regras }. Devolve as origens que mudaram, no mesmo formato.
function levarParaOrigem(dadosOrigem, segue, antes, depois, unidade) {
  const dif = (x, y) => JSON.stringify(x ?? null) !== JSON.stringify(y ?? null)
  const saida = { ...dadosOrigem }
  const gravar = (o, caminho, v) => { saida[o] = comValor(saida[o], caminho, v) }
  if (segue.chave && dif(antes.regrasChave, depois.regrasChave)) gravar(segue.chave, ['regrasChave'], depois.regrasChave)
  if (segue.faixas) {
    for (const mapa of ['faixasUnidade', 'faixasGarantias']) {
      if (dif(antes[mapa]?.[unidade], depois[mapa]?.[unidade])) gravar(segue.faixas, [mapa, segue.faixas], depois[mapa]?.[unidade] || [])
    }
  }
  if (segue.bonus) {
    const o = segue.bonus
    const proprias = new Set([...(antes.linhasProprias || []), ...(depois.linhasProprias || [])])
    if (dif(antes.pesosBlocos, depois.pesosBlocos)) gravar(o, ['pesosBlocos'], depois.pesosBlocos)
    for (const fn of Object.keys(depois.funcoes || {})) {
      if (proprias.has(fn)) continue
      const a = antes.funcoes?.[fn], d = depois.funcoes[fn]
      for (const prop of ['alvo', 'supermeta', 'participa']) {
        if (d?.[prop] && typeof d[prop] === 'object' && dif(a?.[prop]?.[unidade], d[prop][unidade])) gravar(o, ['funcoes', fn, prop, o], d[prop][unidade] ?? null)
      }
      if (fn === 'chefe' && dif(a?.valores, d?.valores)) gravar(o, ['funcoes', fn, 'valores'], d.valores)
    }
    for (const mapa of MAPAS_BONUS) {
      const a = antes[mapa]?.[unidade] || {}, d = depois[mapa]?.[unidade] || {}
      for (const k of new Set([...Object.keys(a), ...Object.keys(d)])) {
        if (proprias.has(k.split(':')[0]) || !dif(a[k], d[k])) continue // bonusBloqueado: chave "<linha>:meta"
        const atual = { ...(saida[o][mapa]?.[o] || {}) }
        if (d[k] === undefined) delete atual[k]
        else atual[k] = mapa === 'quadroLinha' ? trocarQuadroDaCasa({ [k]: d[k] }, unidade, o)[k] : d[k]
        gravar(o, [mapa, o], atual)
      }
    }
    for (const k of Object.keys(depois.linhasForaVinculo || {})) {
      if (!proprias.has(k) && dif(antes.linhasForaVinculo?.[k], depois.linhasForaVinculo[k])) gravar(o, ['linhasForaVinculo', k], depois.linhasForaVinculo[k])
    }
  }
  return Object.fromEntries(Object.entries(saida).filter(([o, d]) => dif(dadosOrigem[o], d)))
}
// Carrega as regras efetivas de uma empresa num mês: { linha (a própria), regras, segue, linhasMes }.
// Vínculos valem para o período de pagamento inteiro: se a forma de pagamento da empresa de origem é
// bimestral/trimestral (definida no 1º mês do período), o "Vale também para" do 1º mês vale nos meses
// seguintes. Os valores de cada quadro continuam sendo os do mês (sem gravação no mês, os do 1º mês).
// Devolve as linhas do mês (por empresa) com `vinculos` já os do período e `vinculoDe` = mês de onde vieram.
function linhasComVinculosDoPeriodo(m, porMes) {
  const q0 = inicioTrimestre(m)
  const b0 = inicioBimestre(m)
  const unidades = new Set(Object.values(porMes).flat().map((l) => l.unidade))
  const linhaDe = (mm, u) => (porMes[mm] || []).find((l) => l.unidade === u)
  return [...unidades].map((u) => {
    const doMes = linhaDe(m, u)
    const perQ = q0 !== m ? periodicidadeDe(mesclarRegras(REGRAS_PADRAO, linhaDe(q0, u)?.dados)) : null
    const perB = b0 !== m ? periodicidadeDe(mesclarRegras(REGRAS_PADRAO, linhaDe(b0, u)?.dados)) : null
    const inicio = perQ === 'trimestral' ? q0 : perB === 'bimestral' ? b0 : null
    const dados = doMes?.dados || (inicio ? linhaDe(inicio, u)?.dados : null)
    if (!dados) return null
    if (!inicio) return { unidade: u, dados }
    // Do 1º mês do período: com quem compartilha (vinculos) e em quais vinculadas cada função vale
    // (linhasForaVinculo) — os dois fazem parte do vínculo.
    const doInicio = linhaDe(inicio, u)?.dados || {}
    return { unidade: u, dados: { ...dados, vinculos: doInicio.vinculos || {}, linhasForaVinculo: doInicio.linhasForaVinculo || {} }, vinculoDe: inicio }
  }).filter(Boolean)
}
// Regras efetivas da empresa no mês, pela forma de pagamento: bimestral/trimestral (definida no 1º mês do
// período) → TODAS as regras do período vêm do 1º mês (os meses seguintes não têm regra própria;
// periodoDe = mês de onde vieram). Mensal/semanal → as do próprio mês.
// campanhaId: null = campanha principal (tabelas fato_campanha_*); senão, a campanha cadastrada (campanha_pv).
// lancarErro: erro de leitura interrompe (cópia de regras) em vez de virar "sem regras".
// periodo: Período da campanha do cadastro (campanha_pv.periodo_pagamento); vazio = campanha antiga, vale o das regras.
export async function carregarRegrasEfetivas(ano, mes, unidade, campanhaId = null, lancarErro = false, periodo = null) {
  const m = Number(mes)
  if (periodo) {
    const ini = inicioDoPeriodo(periodo, m)
    const lido = await carregarRegrasDoMes(ano, ini, unidade, campanhaId, lancarErro)
    return { ...lido, regras: comValor(lido.regras, ['regrasChave', 'periodicidadePagamento'], periodo), periodoDe: ini !== m ? ini : null }
  }
  const q0 = inicioTrimestre(m)
  const b0 = inicioBimestre(m)
  if (q0 !== m) {
    const rq = await carregarRegrasDoMes(ano, q0, unidade, campanhaId, lancarErro)
    if (periodicidadeDe(rq.regras) === 'trimestral') return { ...rq, periodoDe: q0 }
  }
  if (b0 !== m) {
    const rb = await carregarRegrasDoMes(ano, b0, unidade, campanhaId, lancarErro)
    if (periodicidadeDe(rb.regras) === 'bimestral') return { ...rb, periodoDe: b0 }
  }
  return { ...(await carregarRegrasDoMes(ano, m, unidade, campanhaId, lancarErro)), periodoDe: null }
}
async function carregarRegrasDoMes(ano, mes, unidade, campanhaId, lancarErro) {
  const seFalhar = (valor) => (err) => { if (lancarErro) throw err; return valor }
  const m = Number(mes)
  const meses = [...new Set([m, inicioTrimestre(m), inicioBimestre(m)])]
  const [linha, ...listas] = await Promise.all([
    apiService.getCampanhaRegras(ano, mes, unidade, campanhaId).catch(seFalhar(null)),
    ...(UNIDADES_VINCULO.includes(unidade) ? meses.map((mm) => apiService.getCampanhaRegrasMes(ano, mm, campanhaId).catch(seFalhar([]))) : []),
  ])
  const porMes = Object.fromEntries(meses.map((mm, i) => [mm, listas[i] || []]))
  const linhasMes = UNIDADES_VINCULO.includes(unidade) ? linhasComVinculosDoPeriodo(m, porMes) : []
  // Campanha nova sem regras gravadas começa em branco (não nos valores do regulamento da principal).
  let proprias = regrasDaLinha(linha, unidade, campanhaId)
  // Na própria empresa (origem), mostra o "Vale também para" do período (o do 1º mês).
  const minha = linhasMes.find((l) => l.unidade === unidade)
  if (minha?.vinculoDe) proprias = { ...proprias, vinculos: minha.dados.vinculos, linhasForaVinculo: minha.dados.linhasForaVinculo }
  const { regras, segue } = aplicarVinculos(proprias, unidade, linhasMes)
  return { linha, regras, segue, linhasMes, vinculoDe: minha?.vinculoDe || null }
}

// Regras gravadas de uma empresa; sem gravação: padrão do regulamento na campanha principal, em branco nas demais.
const regrasDaLinha = (linha, unidade, campanhaId) => (campanhaId && !linha?.dados
  ? regrasZeradas(REGRAS_PADRAO, unidade, CAMPANHA.unidades)
  : mesclarRegras(REGRAS_PADRAO, linha?.dados))
// Campanha aberta: { id (null = principal), nome, unidades (ids participantes, com TRUCKS) }.
const CampanhaCtx = createContext({ id: null, nome: '', unidades: [], periodo: null })
// Lojas participantes (só CAIOBÁ TRUCKS marcada = todas, pois o Gerente Geral é avaliado em cada loja).
const lojasDaCampanha = (ids) => {
  const lojas = CAMPANHA.unidades.filter((x) => ids.includes(x.id))
  return lojas.length ? lojas : CAMPANHA.unidades
}

const TODAS_EMPRESAS = 'TODAS'
// Seletor Empresa do topo com o X de limpar dentro da caixa, antes da seta (também no Modelo por Categoria).
// onLimpar: volta para todas as empresas; sem ele, o X não aparece. O seletor de Cargo usa o mesmo componente.
export function SeletorEmpresa({ value, onChange, onLimpar = null, children, id = 'campanha-empresa', rotulo = 'Empresa', textoLimpar = 'Limpar: mostrar todas as empresas' }) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="text-xs text-slate-500 font-medium">{rotulo}:</label>
      <div className="relative">
        <select id={id} value={value} onChange={(e) => onChange(e.target.value)}
          className={`${SEL_TOPO} min-w-[18rem] appearance-none ${onLimpar ? 'pr-12' : 'pr-7'}`}>
          {children}
        </select>
        {onLimpar && (
          <button type="button" onClick={onLimpar} title={textoLimpar} aria-label={textoLimpar}
            className="absolute right-6 top-1/2 -translate-y-1/2 inline-flex h-5 w-5 items-center justify-center rounded text-red-600 hover:bg-red-50 hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
      </div>
    </div>
  )
}

// Aba Regras (os dois modelos): modelo, período e vigência do cadastro da campanha, só leitura.
export function PeriodoVigencia({ cadastro }) {
  const data = (d) => d.slice(0, 10).split('-').reverse().join('/')
  const periodo = PERIODICIDADES.find((x) => x.v === (cadastro.periodo_apuracao || cadastro.periodo_pagamento))?.label
  const itens = [
    ['Modelo da campanha', cadastro.modelo === 'categoria' ? 'Modelo por Categoria' : 'Modelo por Peso'],
    ['Período da campanha', periodo || '—'],
    ['Vigência', cadastro.vigencia_fim ? `${data(cadastro.vigencia_inicio)} a ${data(cadastro.vigencia_fim)}` : `Desde ${data(cadastro.vigencia_inicio)}`],
  ]
  return (
    <dl className={`${CARD} flex flex-wrap gap-x-10 gap-y-2 px-4 py-3`}>
      {itens.map(([rotulo, valor]) => (
        <div key={rotulo}>
          <dt className="text-[11px] text-slate-500">{rotulo}</dt>
          <dd className="text-sm font-semibold text-slate-900">{valor}</dd>
        </div>
      ))}
    </dl>
  )
}

// Uma opção por nome: junta os cargos e as empresas de quem aparece mais de uma vez. pessoas = [{ nome, cargo, sigla }].
export function opcoesFuncionarios(pessoas) {
  const mapa = new Map()
  for (const { nome, cargo, sigla } of pessoas) {
    const id = normNome(nome)
    const o = mapa.get(id) || mapa.set(id, { id, nome, cargos: new Set(), siglas: new Set() }).get(id)
    if (cargo) o.cargos.add(cargo)
    if (sigla) o.siglas.add(sigla)
  }
  return [...mapa.values()].map((o) => ({ id: o.id, nome: o.nome, detalhe: [[...o.siglas].join(', '), [...o.cargos].join(', ')].filter(Boolean).join(' · ') }))
    .sort((a, b) => a.nome.localeCompare(b.nome))
}

// Seletor de Funcionário com campo de busca dentro da lista. value = nome normalizado ('' = todos).
export function SeletorFuncionario({ value, onChange, opcoes }) {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')
  const ref = useRef(null)
  const botao = useRef(null)
  useEffect(() => {
    if (!aberto) { setBusca(''); return undefined }
    const fora = (e) => { if (!ref.current?.contains(e.target)) setAberto(false) }
    document.addEventListener('mousedown', fora)
    return () => document.removeEventListener('mousedown', fora)
  }, [aberto])
  const escolhido = opcoes.find((o) => o.id === value)
  const achados = opcoes.filter((o) => buscaComCoringa(o.nome, busca.trim()))
  const fechar = () => { setAberto(false); botao.current?.focus() }
  const escolher = (id) => { onChange(id); fechar() }
  const item = (ativo) => `block w-full px-3 py-1.5 text-left text-[11px] hover:bg-slate-50 focus:outline-none focus-visible:bg-blue-50 ${ativo ? 'bg-blue-50 font-semibold text-blue-700' : 'text-slate-700'}`
  return (
    <div className="flex items-center gap-2">
      <span id="campanha-funcionario" className="text-xs text-slate-500 font-medium">Funcionário:</span>
      <div ref={ref} className="relative" onKeyDown={(e) => { if (e.key === 'Escape' && aberto) { e.stopPropagation(); fechar() } }}>
        <button ref={botao} type="button" aria-haspopup="dialog" aria-expanded={aberto} aria-labelledby="campanha-funcionario campanha-funcionario-valor" onClick={() => setAberto((v) => !v)}
          className={`${SEL_TOPO} w-[18rem] truncate text-left ${escolhido ? 'pr-12' : 'pr-7'}`}>
          <span id="campanha-funcionario-valor">{escolhido?.nome || 'Todos os funcionários'}</span>
        </button>
        {escolhido && (
          <button type="button" onClick={() => onChange('')} title="Limpar: mostrar todos os funcionários" aria-label="Limpar: mostrar todos os funcionários"
            className="absolute right-6 top-1/2 -translate-y-1/2 inline-flex h-5 w-5 items-center justify-center rounded text-red-600 hover:bg-red-50 hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" aria-hidden="true" />
        {aberto && (
          <div role="dialog" aria-label="Escolher funcionário" className="absolute left-0 top-full z-50 mt-1 flex max-h-80 w-[22rem] max-w-[90vw] flex-col overflow-hidden rounded-md border border-slate-200 bg-white shadow-xl">
            <div className="shrink-0 border-b border-slate-100 p-1.5">
              {/* Enter escolhe quando a busca deixa um nome só. */}
              <input type="search" autoFocus value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar funcionário…" aria-label="Buscar funcionário"
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (achados.length === 1) escolher(achados[0].id) } }}
                className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-[11px] focus:border-blue-400 focus:outline-none" />
            </div>
            <div className="overflow-y-auto py-1">
              {!busca.trim() && <button type="button" aria-pressed={!escolhido} onClick={() => escolher('')} className={item(!escolhido)}>Todos os funcionários</button>}
              {achados.map((o) => (
                <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => escolher(o.id)} className={item(o.id === value)}>
                  {o.nome}{o.detalhe && <span className="block text-[10px] font-normal text-slate-500">{o.detalhe}</span>}
                </button>
              ))}
              {!achados.length && <p className="px-3 py-2 text-[11px] text-slate-500">Nenhum funcionário encontrado.</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function BiCampanha({ cadastro, campanhaId = null, abaInicial = null, empresaInicial = null, onVoltar }) {
  const ctxCampanha = useMemo(() => ({ id: campanhaId, nome: cadastro.nome, unidades: cadastro.unidades, periodo: cadastro.periodo_pagamento || null,
    inicio: cadastro.vigencia_inicio?.slice(0, 7), fim: cadastro.vigencia_fim?.slice(0, 7) || null }), [campanhaId, cadastro])
  const periodoCampanha = cadastro.periodo_pagamento || null
  const { user, hasPermission, hasActionOrDefault } = useAuth()
  const abasVisiveis = ABAS_TELA.filter((a) => a.perms.some((p) => hasPermission(p)))
  // Visão da aba Resultado (só as liberadas no grupo de acesso); abre em Apuração % quando pode.
  // Aba Resultado (tabela única): com a permissão do Resultado (Bônus R$), mostra também as colunas de
  // bônus ('completo'); só com a da Apuração, só contribuição e faixa ('apuracao').
  const visao = hasPermission('bi/campanha/resultado') ? 'completo' : 'apuracao'
  // Só as lojas (28/12/2026): o Gerente Geral saiu da opção CAIOBÁ TRUCKS e é uma função de Campo Grande.
  const empresasVisiveis = CAMPANHA.unidades.filter((x) => cadastro.unidades.includes(x.id) && hasPermission(PERM_EMPRESA[x.id]))
  // Empresas da Caiobá Motos marcadas na campanha: ainda sem regras/apuração (só o aviso no topo).
  const motosDaCampanha = UNIDADES_MOTOS.filter((x) => cadastro.unidades.includes(x.id))
  const soMotos = motosDaCampanha.length === cadastro.unidades.length
  const [aba, setAba] = useState(() => abasVisiveis.find((a) => a.k === abaInicial)?.k || abasVisiveis[0]?.k || 'regras')
  const [slotAcoes, setSlotAcoes] = useState(null) // elemento à direita das abas (Salvar + engrenagem da aba Regras)
  // Abre em "Todas as empresas" (Resultado e Pagamento mostram uma loja abaixo da outra); com uma só
  // empresa liberada, abre direto nela.
  const [selecao, setUnidade] = useState(empresaInicial || TODAS_EMPRESAS)
  const unicaEmpresa = empresasVisiveis.length === 1 ? empresasVisiveis[0].id : null
  const todas = !unicaEmpresa && selecao === TODAS_EMPRESAS
  const unidade = unicaEmpresa || (todas ? '' : selecao)
  // Se a aba/empresa aberta não estiver liberada (permissões carregadas depois), vai para a primeira liberada.
  useEffect(() => {
    if (abasVisiveis.length && !abasVisiveis.some((a) => a.k === aba)) setAba(abasVisiveis[0].k)
    if (unidade && !empresasVisiveis.some((x) => x.id === unidade)) setUnidade(TODAS_EMPRESAS)
  }) // eslint-disable-line react-hooks/exhaustive-deps
  const podeAtualizar = true // botão Atualizar Números (só na aba Apuração) liberado para todos — não fica no Grupo de Acessos
  const permRegras = {
    editar: hasActionOrDefault('bi/campanha/regras', 'editar'),
    zerar: hasActionOrDefault('bi/campanha/regras', 'zerar'),
    zerarTodas: hasActionOrDefault('bi/campanha/regras', 'zerar_todas'),
    copiarMes: hasActionOrDefault('bi/campanha/regras', 'copiar_mes_anterior'),
    copiarTodas: hasActionOrDefault('bi/campanha/regras', 'copiar_todas'),
  }

  // Período: do ano de início da campanha até o de fim (sem fim: ano atual + 10). Abre no mês atual, ou no
  // mês da vigência mais próximo dele.
  const hoje = new Date()
  const inicioVig = cadastro.vigencia_inicio.slice(0, 7)
  const fimVig = cadastro.vigencia_fim?.slice(0, 7) || null
  const ANOS = useMemo(() => {
    const de = Number(inicioVig.slice(0, 4))
    const ate = fimVig ? Number(fimVig.slice(0, 4)) : Math.max(de, hoje.getFullYear()) + 10
    return Array.from({ length: ate - de + 1 }, (_, i) => String(de + i))
  }, [inicioVig, fimVig]) // eslint-disable-line react-hooks/exhaustive-deps
  const [mesAbertura] = useState(() => {
    const atual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`
    return atual < inicioVig ? inicioVig : fimVig && atual > fimVig ? fimVig : atual
  })
  const [ano, setAno] = useState(mesAbertura.slice(0, 4))
  const [mes, setMes] = useState(mesAbertura.slice(5, 7))
  // Só os meses da vigência aparecem; trocar o ano leva para o mês mais próximo dentro dela.
  const mesNaVigencia = (a, m) => `${a}-${m}` >= inicioVig && (!fimVig || `${a}-${m}` <= fimVig)
  const mesesDaVigencia = MESES.filter((m) => mesNaVigencia(ano, m.v))
  const trocarAno = (a) => {
    setAno(a)
    if (!mesNaVigencia(a, mes)) setMes(`${a}-${mes}` < inicioVig ? inicioVig.slice(5) : fimVig.slice(5))
  }
  const nomeMes = MESES.find((m) => m.v === mes)?.label

  // Calendário (fato_calendario) do ano, por unidade — define semanas e dias úteis.
  const [calendarios, setCalendarios] = useState({})
  useEffect(() => {
    let vivo = true
    Promise.all(CAMPANHA.unidades.map((u) => apiService.getCalendario(u.empresaId, Number(ano)).catch(() => [])))
      .then((listas) => { if (vivo) setCalendarios(Object.fromEntries(CAMPANHA.unidades.map((u, i) => [u.id, listas[i] || []]))) })
    return () => { vivo = false }
  }, [ano])

  // Realizado do mês (fato_campanha_diario) e metas do mês (fato_campanha_metas).
  const [diario, setDiario] = useState(null) // null = carregando
  const [metasAprovadas, setMetasAprovadas] = useState(null) // Planejamento de Metas aprovado
  const [erroDados, setErroDados] = useState(null)
  const [recarregar, setRecarregar] = useState(0)
  useEffect(() => {
    let vivo = true
    setDiario(null)
    setErroDados(null)
    Promise.all([
      apiService.getCampanhaDiario(Number(ano), Number(mes)),
      apiService.getCampanhaMetasAprovadas(Number(ano), Number(mes)),
    ])
      .then(([linhas, aprovadas]) => {
        if (!vivo) return
        setDiario(linhas)
        setMetasAprovadas(aprovadas)
      })
      .catch((err) => { if (vivo) { setErroDados(err.message || String(err)); setDiario([]) } })
    return () => { vivo = false }
  }, [ano, mes, recarregar])

  // "Atualizar números" = a mesma atualização da Matriz de KPIs (Matriz + Campanha, um processo só no
  // backend). Ao terminar — iniciada aqui, na Matriz ou por outra pessoa — relê os dados da tela.
  const sync = useSincronizacaoKpi((status) => { if (status !== 'ERRO') setRecarregar((n) => n + 1) })
  useAtualizacaoDiaria(sync, user?.email) // 1ª abertura do dia atualiza sozinha, igual à Matriz

  // Regras vigentes da EMPRESA selecionada no mês (fato_campanha_regras, por empresa + mês + ano):
  // as do mês, senão as do último mês salvo da empresa, senão a regra geral, senão o padrão.
  const [regras, setRegras] = useState(REGRAS_PADRAO)
  const [origemRegras, setOrigemRegras] = useState(null) // linha de onde vieram (ano, mes, unidade…)
  // Vínculos por quadro: segue = { chave: 'CG', … } (quadros que esta empresa segue); linhasMes = regras
  // de todas as empresas no mês (para o "Vale também para" mostrar quem já segue quem).
  const [vinculos, setVinculos] = useState({ segue: {}, linhasMes: [] })
  const [versaoRegras, setVersaoRegras] = useState(0)
  // Bimestre/trimestre: mês (1º do período) de onde vêm TODAS as regras deste mês; null = regras do mês.
  const [regrasDoPeriodo, setRegrasDoPeriodo] = useState(null)
  useEffect(() => {
    let vivo = true
    if (!unidade) { setRegras(REGRAS_PADRAO); setOrigemRegras(null); setVinculos({ segue: {}, linhasMes: [] }); setRegrasDoPeriodo(null); return undefined }
    carregarRegrasEfetivas(Number(ano), Number(mes), unidade, campanhaId, false, periodoCampanha)
      .then(({ linha, regras: efetivas, segue, linhasMes, vinculoDe, periodoDe }) => {
        if (!vivo) return
        setRegras(efetivas)
        setOrigemRegras(linha)
        setVinculos({ segue, linhasMes, vinculoDe })
        setRegrasDoPeriodo(periodoDe || null)
      })
      .catch(() => { if (vivo) { setRegras(REGRAS_PADRAO); setOrigemRegras(null); setVinculos({ segue: {}, linhasMes: [] }); setRegrasDoPeriodo(null) } })
    return () => { vivo = false }
  }, [ano, mes, unidade, versaoRegras, campanhaId, periodoCampanha])
  // Bimestre/trimestre tem UMA regra só (28/12/2026): pode ser alterada em qualquer mês do período e é sempre
  // gravada no 1º mês, de onde todos leem.
  const mesDaRegra = regrasDoPeriodo || Number(mes)
  // Grava as regras da empresa selecionada para o mês escolhido e relê (vínculos podem ter mudado).
  const salvarRegras = async (novas) => {
    await apiService.salvarCampanhaRegras(Number(ano), mesDaRegra, unidade, novas, user?.email || null, campanhaId)
    setRegras(novas)
    setOrigemRegras({ ano: Number(ano), mes: mesDaRegra, unidade, atualizado_em: new Date().toISOString(), atualizado_por: user?.email || null })
    setVersaoRegras((n) => n + 1)
  }
  // "Usar regra própria" num quadro que a empresa segue: tira a empresa do "Vale também para" da origem
  // e grava nela os valores que estava seguindo (passam a ser dela, editáveis).
  const desvincularQuadro = async (q, rascunhoAtual) => {
    const origem = vinculos.segue[q]
    if (!origem) return
    // Período bimestral/trimestral: o vínculo que vale está gravado no 1º mês do período da origem.
    const mesVinculo = (vinculos.linhasMes || []).find((l) => l.unidade === origem)?.vinculoDe || mesDaRegra
    const linhaOrigem = await apiService.getCampanhaRegras(Number(ano), mesVinculo, origem, campanhaId)
    const dadosOrigem = linhaOrigem?.dados || {}
    const lista = (dadosOrigem.vinculos?.[q] || []).filter((x) => x !== unidade)
    await apiService.salvarCampanhaRegras(Number(ano), mesVinculo, origem, comValor(dadosOrigem, ['vinculos', q], lista), user?.email || null, campanhaId)
    await apiService.salvarCampanhaRegras(Number(ano), mesDaRegra, unidade, rascunhoAtual, user?.email || null, campanhaId)
    setVersaoRegras((n) => n + 1)
  }

  // Fechamento do mês (por empresa): com o mês fechado, as abas mostram a "foto" gravada (participantes,
  // semanas, valores da Matriz de KPIs de cada função, regras) e não recalculam; as regras ficam travadas.
  const [fechamento, setFechamento] = useState(null)
  const [versaoFech, setVersaoFech] = useState(0)
  useEffect(() => {
    let vivo = true
    setFechamento(null)
    if (!unidade) return undefined
    apiService.getCampanhaFechamento(Number(ano), Number(mes), unidade, campanhaId)
      .then((f) => { if (vivo) setFechamento(f) })
      .catch(() => { if (vivo) setFechamento(null) })
    return () => { vivo = false }
  }, [ano, mes, unidade, versaoFech, campanhaId])
  const foto = fechamento?.status === 'fechado' ? fechamento.dados : null
  const podeFechar = hasActionOrDefault('bi/campanha/apuracao', 'fechar_mes')
  const podeReabrir = hasActionOrDefault('bi/campanha/apuracao', 'reabrir_mes')
  // Valores de cada função (BlocoMatriz) já carregados — só com todos completos dá para fechar o mês.
  const [coletaFech, setColetaFech] = useState({})
  const registrarFech = useCallback((k, info) => setColetaFech((c) => ({ ...c, [k]: info })), [])

  // Periodicidade de pagamento: só é escolhida no mês de ORIGEM do período (1º mês do bimestre /
  // trimestre, calendário fixo). Nos meses seguintes ela vem travada do mês de origem.
  const [periodicidadeOrigem, setPeriodicidadeOrigem] = useState({}) // { mês de origem: periodicidade }
  useEffect(() => {
    let vivo = true
    setPeriodicidadeOrigem({})
    if (!unidade) return undefined
    const m = Number(mes)
    const origens = [...new Set([inicioTrimestre(m), inicioBimestre(m)])].filter((o) => o !== m)
    // Regras efetivas do mês de origem (as Regras-chave podem vir de outra empresa pelo vínculo).
    Promise.all(origens.map((o) => carregarRegrasEfetivas(Number(ano), o, unidade, campanhaId, false, periodoCampanha).catch(() => null)))
      .then((efetivas) => {
        if (vivo) setPeriodicidadeOrigem(Object.fromEntries(origens.map((o, i) => [o, periodicidadeDe(efetivas[i]?.regras || REGRAS_PADRAO)])))
      })
    return () => { vivo = false }
  }, [ano, mes, unidade, regras, campanhaId])
  const travaPeriodicidade = useMemo(() => {
    const m = Number(mes)
    const q0 = inicioTrimestre(m), b0 = inicioBimestre(m)
    if (q0 !== m && periodicidadeOrigem[q0] === 'trimestral') return { periodicidade: 'trimestral', mesOrigem: q0 }
    if (b0 !== m && periodicidadeOrigem[b0] === 'bimestral') return { periodicidade: 'bimestral', mesOrigem: b0 }
    return null
  }, [mes, periodicidadeOrigem])
  const periodicidadeEfetiva = travaPeriodicidade ? travaPeriodicidade.periodicidade : periodicidadeDe(regras)

  const { semanas, semCalendario } = useMemo(
    () => montarSemanas(Number(ano), Number(mes), calendarios, CAMPANHA),
    [ano, mes, calendarios],
  )
  // Todas as metas vêm do Planejamento de Metas aprovado (metasAprovadasDaUnidade).
  // Mês fechado: semanas da foto (o calendário pode ter mudado depois).
  const semanasTela = foto?.semanas || semanas
  const campanha = useMemo(() => ({ ...CAMPANHA, unidades: lojasDaCampanha(cadastro.unidades), semanas: semanasTela }), [semanasTela, cadastro])

  // Funcionários ativos + agrupamento do cargo + departamentos (null = carregando).
  const [funcionarios, setFuncionarios] = useState(null)
  const [erroFunc, setErroFunc] = useState(null)
  const [nomeEmpresa, setNomeEmpresa] = useState({})
  const [siglaEmpresa, setSiglaEmpresa] = useState({}) // sigla do cadastro de Empresas (ex.: DAF CGR)
  const [cargosLista, setCargosLista] = useState([]) // menu Cargos (seletor de cargos do Bônus-alvo)
  useEffect(() => {
    (async () => {
      try {
        const [funcs, cargos, empresas, deptos] = await Promise.all([
          apiService.getFuncionarios(), apiService.getCargos(), apiService.getEmpresas(), apiService.getDepartamentos(),
        ])
        setNomeEmpresa(Object.fromEntries(empresas.map((e) => [e.id, e.empresa_fantasia || e.nome_empresa])))
        setSiglaEmpresa(Object.fromEntries(empresas.map((e) => [e.id, e.sigla_empresa])))
        setCargosLista(cargos)
        const agrupamentoDoCargo = Object.fromEntries(cargos.map((c) => [c.id, c.nome_agrupamento_cargo]))
        // Rótulo "DEPARTAMENTO (AGRUPAMENTO)", ex.: "OFICINA (SERVIÇOS)" — mesmo formato do cadastro.
        const rotuloDepto = Object.fromEntries(deptos.map((d) => [
          d.id, d.agrupamento_departamento_nome ? `${d.nome_departamento} (${d.agrupamento_departamento_nome})` : d.nome_departamento,
        ]))
        // Só quem está "1 - Trabalhando" ou "9 - Férias" no menu Funcionários.
        setFuncionarios(funcs.filter(trabalhando).map((f) => ({
          ...f,
          agrupamento: agrupamentoDoCargo[f.cargo_id] || '',
          departamentos: (f.departamento_ids || []).map((id) => rotuloDepto[id]).filter(Boolean),
        })))
      } catch (err) {
        setErroFunc(err.message || String(err))
        setFuncionarios([])
      }
    })()
  }, [])

  const ehTrucks = unidade === 'TRUCKS'
  const u = campanha.unidades.find((x) => x.id === unidade) || campanha.unidades[0]
  // Quem participa: cargos agrupados em cada linha do Bônus-alvo (montarParticipantes).
  // Mês fechado: as pessoas da foto (o cadastro pode ter mudado depois).
  const participantes = useMemo(() => foto?.participantes || montarParticipantes(funcionarios, u, regras, unidade), [foto, funcionarios, u, regras, unidade])
  const { consultores, mecanicos, chefes, gerentes, grupos, semCalculo } = participantes
  const metasUnidade = useMemo(() => metasAprovadasDaUnidade(metasAprovadas, u.empresaId), [metasAprovadas, u.empresaId])

  // Blocos 1 e 2 da Matriz de KPIs (só existem por trimestre): trimestre do mês escolhido.
  const [kpiBlocos, setKpiBlocos] = useState({})
  useEffect(() => {
    apiService.getKpiCachePlanilhas(['bloco1', 'bloco2']).then(setKpiBlocos).catch(() => setKpiBlocos({}))
  }, [recarregar])
  const qMatriz = trimestreDoMes(mes)
  const blocosMatrizVivo = useMemo(() => ({
    q: qMatriz,
    companhia: atingimentoBlocoMatriz(kpiBlocos.bloco1?.dados, qMatriz),
    departamento: atingimentoBlocoMatriz(kpiBlocos.bloco2?.dados, qMatriz, (r) => /p[oó]s/i.test(r.area || '')),
    pesos: regras.pesosBlocos,
  }), [kpiBlocos, qMatriz, regras.pesosBlocos])
  const blocosMatriz = foto?.blocosMatriz || blocosMatrizVivo

  // CAIOBÁ TRUCKS: Gerente Geral de Pós-Vendas, avaliado em cada unidade separadamente.
  const gerentesGeraisVivo = useMemo(() => gerentesGeraisTrucks(funcionarios, regras), [funcionarios, regras])
  const metasPorUnidadeVivo = useMemo(
    () => Object.fromEntries(CAMPANHA.unidades.map((x) => [x.id, metasAprovadasDaUnidade(metasAprovadas, x.empresaId)])),
    [metasAprovadas],
  )
  // Regras usadas no cálculo: as da foto no mês fechado (iguais às gravadas, que ficam travadas).
  const regrasCalc = useMemo(() => (foto?.regras ? mesclarRegras(REGRAS_PADRAO, foto.regras) : regras), [foto, regras])
  const gerentesGerais = foto?.gerentesGerais || gerentesGeraisVivo
  const metasPorUnidade = foto?.metasPorUnidade || metasPorUnidadeVivo
  const diarioTela = foto?.diario || diario

  // ── Fechar / Reabrir o mês desta empresa ───────────────────────────────────────────────────────
  // (Cada função se registra de novo a cada mudança dos seus valores — troca de empresa/mês incluída.)
  // Funções com quadro do Bloco 3: precisam ter todos os valores carregados (sem erro) para fechar.
  const chavesMatriz = ehTrucks ? [] : linhasBonus(regras, unidade, CAMPANHA.unidades)
    .filter((l) => cfgQuadroDaLinha(regras, unidade, l.k).quadro).map((l) => l.k)
  const faltamFech = chavesMatriz.filter((k) => !coletaFech[k]?.completo)
  // Cargo escolhido no Resultado e no Pagamento ('' = todos). A tela aberta informa os cargos da empresa (cargosTela);
  // se o escolhido não existir nela, mostra todos.
  const [cargo, setCargo] = useState('')
  const [cargosTela, setCargosTela] = useState([]) // [{ setor, nomes }]
  const cargoAtivo = cargosTela.some((g) => g.nomes.includes(cargo)) ? cargo : ''
  // Funcionário escolhido no Resultado e no Pagamento ('' = todos). A tela aberta informa quem participa na empresa
  // (pessoasTela); a lista segue também o Cargo. Se o escolhido não estiver nela, mostra todos.
  const [funcionario, setFuncionario] = useState('')
  const [pessoasTela, setPessoasTela] = useState([]) // [{ nome, cargo, sigla }]
  const opcoesFunc = useMemo(() => opcoesFuncionarios(cargoAtivo ? pessoasTela.filter((p) => p.cargo === cargoAtivo) : pessoasTela), [pessoasTela, cargoAtivo])
  const busca = opcoesFunc.some((o) => o.id === funcionario) ? funcionario : ''
  const [fecharPendente, setFecharPendente] = useState(false)
  useEffect(() => { setFecharPendente(false) }, [ano, mes, unidade])
  const podeClicarFechar = !foto && funcionarios !== null && diario !== null && !fecharPendente
  const [fechando, setFechando] = useState(false)
  const [msgFech, setMsgFech] = useState(null)
  useEffect(() => { setMsgFech(null) }, [ano, mes, unidade])
  const nomeEmpresaTela = unidade === 'TRUCKS' ? 'CAIOBÁ TRUCKS' : (nomeEmpresa[u.empresaId] || u.nome)
  const fecharMes = async () => {
    // Último mês do período de pagamento: a % dos Blocos 1 e 2 da loja é congelada junto. Sem conseguir
    // ler a Matriz, não fecha (senão o Pagamento ficaria sem os dois blocos).
    const mesesPag = mesesDoPeriodo(periodicidadeEfetiva, mes)
    let blocosPagamento = null
    if (!ehTrucks && mesesPag[mesesPag.length - 1] === Number(mes)) {
      setFechando(true)
      setMsgFech(null)
      try {
        blocosPagamento = { meses: mesesPag, ...await lerBlocosDaLoja({ ano, meses: mesesPag, empresaErp: u.empresaErp, forcar: true }) }
      } catch (err) {
        setMsgFech(`Mês não marcado como conferido: ${err.message || err}. Tente novamente em alguns minutos.`)
        return
      } finally {
        setFechando(false)
      }
    }
    const txtBloco = (v) => (v == null ? 'sem resultado na Matriz (não paga)' : `${pctTxt(v)} (${blocoAtingido(v) ? 'paga' : 'não paga'})`)
    const avisoBlocos = blocosPagamento
      ? `\n\nEste mês encerra o período de pagamento. Ficam congelados também:\nBloco 1 - Corporativo: ${txtBloco(blocosPagamento.b1)}\nBloco 2 - Departamental: ${txtBloco(blocosPagamento.b2)}` : ''
    if (!await confirmar(`Marcar ${nomeMes}/${ano} de ${nomeEmpresaTela} como conferido?${avisoBlocos}\n\nOs valores da Apuração, do Resultado e do Pagamento deste mês ficam congelados como estão agora, e as Regras do mês ficam travadas. Só quem tem permissão pode reabrir.`)) return
    setFechando(true)
    setMsgFech(null)
    try {
      const fotoNova = {
        versao: 1,
        semanas,
        regras,
        participantes,
        blocosMatriz: blocosMatrizVivo,
        ...(blocosPagamento ? { blocosPagamento } : {}),
        matriz: Object.fromEntries(chavesMatriz.map((k) => [k, coletaFech[k].dados])),
        ...(ehTrucks ? {
          gerentesGerais: gerentesGeraisVivo,
          metasPorUnidade: metasPorUnidadeVivo,
          diario: (diario || []).filter((r) => r.tipo === 'consultor')
            .map((r) => ({ data: r.data, empresa: r.empresa, tipo: r.tipo, serv_valor: r.serv_valor, pecas_valor: r.pecas_valor })),
        } : {}),
      }
      await apiService.fecharCampanhaMes(Number(ano), Number(mes), unidade, fotoNova, user?.email || null, campanhaId)
      setVersaoFech((n) => n + 1)
    } catch (err) {
      setMsgFech(`Não foi possível marcar o mês como conferido: ${err.message || err}`)
    } finally {
      setFechando(false)
    }
  }
  // Exportar relatório de pagamento (engrenagem do topo, em todas as abas): só com TODOS os meses da campanha conferidos
  // na empresa escolhida (em "Todas as empresas", em todas). O clique leva à aba Pagamento, que calcula e baixa o Excel.
  const podeExportar = abasVisiveis.some((a) => a.k === 'pagamento') && hasActionOrDefault('bi/campanha/pagamento', 'exportar')
  const [exportarPendente, setExportarPendente] = useState(false)
  const [msgExportar, setMsgExportar] = useState(null)
  const fimExportar = useCallback((erro = null) => { setExportarPendente(false); setMsgExportar(erro) }, [])
  useEffect(() => { setExportarPendente(false); setMsgExportar(null) }, [ano, mes, selecao])
  useEffect(() => { if (aba !== 'pagamento') setExportarPendente(false) }, [aba])
  const [conferidos, setConferidos] = useState(null) // null = verificando; { erro } | Set 'unidade|ano-mes'
  useEffect(() => {
    if (!podeExportar) return undefined
    let vivo = true
    setConferidos(null)
    apiService.getCampanhaMesesFechados(campanhaId)
      .then((l) => { if (vivo) setConferidos(new Set(l.map((x) => `${x.unidade}|${x.ano}-${String(x.mes).padStart(2, '0')}`))) })
      .catch(() => { if (vivo) setConferidos({ erro: true }) })
    return () => { vivo = false }
  }, [podeExportar, campanhaId, versaoFech, recarregar])
  const mesesCampanha = mesesDaCampanha(ctxCampanha, ano, mesesDoPeriodo(periodoCampanha || periodicidadeEfetiva, mes))
  const faltaConferir = conferidos instanceof Set
    ? (todas ? empresasVisiveis : empresasVisiveis.filter((x) => x.id === unidade))
      .map((x) => ({ x, sem: mesesCampanha.filter((am) => !conferidos.has(`${x.id}|${am}`)) })).filter((f) => f.sem.length) : []
  const motivoExportar = !empresasVisiveis.length ? 'Nenhuma empresa liberada.'
    : conferidos === null ? 'Verificando os meses conferidos…'
      : conferidos.erro ? 'Não foi possível verificar os meses conferidos.'
        : faltaConferir.length ? `Falta marcar como conferido: ${faltaConferir.map(({ x, sem }) => `${todas ? `${siglaEmpresa[x.empresaId] || x.nome} ` : ''}${sem.map((am) => MESES[Number(am.slice(5)) - 1].label.slice(0, 3)).join(', ')}`).join('; ')}`
          : null
  // Clique em Conferido: com tudo carregado fecha na hora; senão espera as que faltam e fecha
  // assim que todas as funções responderem.
  const pedirFecharMes = () => {
    if (!faltamFech.length) { fecharMes(); return }
    setFecharPendente(true)
  }
  useEffect(() => {
    if (fecharPendente && !faltamFech.length) { setFecharPendente(false); fecharMes() }
  }, [fecharPendente, faltamFech.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const reabrirMes = async () => {
    if (!await confirmar(`Reabrir ${nomeMes}/${ano} de ${nomeEmpresaTela}?\n\nOs valores voltam a ser calculados com os dados atuais (podem mudar) e as Regras do mês voltam a ser editáveis.`)) return
    setFechando(true)
    setMsgFech(null)
    try {
      await apiService.reabrirCampanhaMes(Number(ano), Number(mes), unidade, user?.email || null, campanhaId)
      setVersaoFech((n) => n + 1)
    } catch (err) {
      setMsgFech(`Não foi possível reabrir o mês: ${err.message || err}`)
    } finally {
      setFechando(false)
    }
  }
  const dataHora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '')

  return (
    <CampanhaCtx.Provider value={ctxCampanha}>
    <div className="p-6 space-y-5 max-w-screen-2xl">
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <button type="button" onClick={onVoltar} title="Voltar para Campanhas de Pós-Vendas" aria-label="Voltar para Campanhas de Pós-Vendas"
              className="mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
              <ArrowLeft className="h-4 w-4" />
            </button>
            <Trophy className="h-5 w-5 text-blue-600" /> {cadastro.nome}
          </h1>
          <p className="mt-1 text-xs text-slate-500">Modelo por Peso · Período da campanha: {PERIODICIDADES.find((x) => x.v === cadastro.periodo_pagamento)?.label.toLowerCase() || '—'}</p>
          {sync.mensagem && <p role="status" className="text-xs text-slate-600 mt-1">{sync.mensagem}</p>}
          {erroDados && <p className="text-xs text-red-600 mt-1">Não foi possível carregar os dados: {erroDados}</p>}
        </div>
        {/* Mesmo modelo do topo da Matriz de KPIs: botão só com o ícone + "Ano:" / "Mês:" ao lado. */}
        <div className="flex shrink-0 flex-col items-end gap-2">
          {/* Acima dos seletores: data e hora da última atualização + botão Atualizar números e engrenagem (todas as abas). */}
          <div className="flex min-h-8 items-center gap-2">
            <UltimaAtualizacao sync={sync} />
            {/* Mesma atualização do botão da Matriz de KPIs (Matriz + Campanha). Travado em todas as telas
                enquanto qualquer pessoa estiver atualizando. */}
            {podeAtualizar && <button type="button" onClick={() => sync.iniciar(user?.email)} disabled={sync.executando}
              title={sync.executando ? `Atualizando…${sync.porQuem ? ` (iniciada por ${sync.porQuem})` : ''} — aguarde terminar` : 'Atualizar números'}
              aria-label={sync.executando ? 'Atualizando' : 'Atualizar números'}
              className="inline-flex items-center justify-center rounded-md border border-blue-200 bg-blue-50 p-1.5 text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60">
              <RefreshCw className={`h-4 w-4 ${sync.executando ? 'animate-spin' : ''}`} />
            </button>}
            {podeExportar && <MenuEngrenagem titulo="Ações da campanha" itens={[{ rotulo: 'Exportar relatório de pagamento', icone: Download,
              onClick: () => { setMsgExportar(null); setAba('pagamento'); setExportarPendente(true) },
              desabilitado: exportarPendente, bloqueado: !!motivoExportar, nota: exportarPendente ? 'Gerando o relatório…' : faltaConferir.length ? 'Há meses não conferidos' : motivoExportar, dica: motivoExportar || 'Baixar em Excel' }]} />}
          </div>
          <div className="flex items-center gap-3 shrink-0 min-h-8">
          <label className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">Ano:</span>
            <select className={SEL_TOPO} value={ano} disabled={ANOS.length === 1} title={ANOS.length === 1 ? 'Ano da vigência da campanha' : undefined} onChange={(e) => trocarAno(e.target.value)}>
              {ANOS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">Mês:</span>
            <select className={SEL_TOPO} value={mes} disabled={mesesDaVigencia.length === 1} onChange={(e) => setMes(e.target.value)}>
              {mesesDaVigencia.map((m) => <option key={m.v} value={m.v}>{m.label}</option>)}
            </select>
          </label>
          </div>
        </div>
      </div>

      <div className="flex gap-1 border-b border-slate-200">
        {abasVisiveis.map(({ k, label, icon: Icon }) => (
          <button
            key={k}
            onClick={() => setAba(k)}
            className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border-b-2 -mb-px transition-colors ${
              aba === k ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
        {/* Direita da linha das abas: Fechar mês (Resultado) e, na aba Regras, o
            Salvar e a engrenagem (colocados no slot via portal). */}
        <div className="ml-auto flex items-center gap-2 pb-1.5">
          {/* Fechar mês (Apuração/Resultado): congela os valores desta empresa no mês. Só habilita com
              todas as funções carregadas (sem erro), para não congelar "—" por falta de resposta. */}
          {todas && empresasVisiveis.length > 0 && podeFechar && aba === 'resultado' && (
            <button type="button" disabled title="Escolha uma empresa para marcar o mês como conferido"
              className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 opacity-50">
              <CheckCircle2 className="h-3.5 w-3.5" /> Conferido
            </button>
          )}
          {!!unidade && !foto && podeFechar && aba === 'resultado' && (
            <button type="button" onClick={pedirFecharMes} disabled={!podeClicarFechar || fechando}
              title={fecharPendente ? `Carregando todos os cargos para marcar como conferido (faltam: ${faltamFech.length})`
                : podeClicarFechar ? `Marcar ${nomeMes}/${ano} desta empresa como conferido (congela os valores)` : 'Aguarde carregar os dados'}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">
              {fechando || fecharPendente ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
              {fecharPendente ? `Carregando todos os cargos (faltam ${faltamFech.length})…` : 'Conferido'}
            </button>
          )}
          <div ref={setSlotAcoes} className="flex items-center gap-2" />
        </div>
      </div>

      {/* Filtros abaixo das abas: Empresa (todas as abas) e, no Resultado e no Pagamento, Cargo e Funcionário. */}
      {empresasVisiveis.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          {/* Empresa — vale para todas as abas; só as liberadas no grupo de acesso.
              Largura mínima para caber o nome inteiro (ex.: CAIOBÁ TRUCKS - CHAPADÃO). */}
          <SeletorEmpresa value={todas ? TODAS_EMPRESAS : unidade} onChange={setUnidade} onLimpar={!todas && !unicaEmpresa ? () => setUnidade(TODAS_EMPRESAS) : null}>
            {!unicaEmpresa && <option value={TODAS_EMPRESAS}>Todas as empresas</option>}
            {empresasVisiveis.map((x) => <option key={x.id} value={x.id}>{nomeEmpresa[x.empresaId] || x.nome}</option>)}
          </SeletorEmpresa>
          {(!!unidade || todas) && ['resultado', 'pagamento'].includes(aba) && <>
            <SeletorEmpresa id="campanha-cargo" rotulo="Cargo" textoLimpar="Limpar: mostrar todos os cargos" value={cargoAtivo} onChange={setCargo} onLimpar={cargoAtivo ? () => setCargo('') : null}>
              <option value="">Todos os cargos</option>
              {cargosTela.map((g) => (
                <optgroup key={g.setor} label={g.setor}>
                  {g.nomes.map((n) => <option key={n} value={n}>{n}</option>)}
                </optgroup>
              ))}
            </SeletorEmpresa>
            <SeletorFuncionario value={busca} onChange={setFuncionario} opcoes={opcoesFunc} />
          </>}
        </div>
      )}
      {aba === 'regras' && empresasVisiveis.length > 0 && <PeriodoVigencia cadastro={cadastro} />}
      {motosDaCampanha.length > 0 && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
          ⚠️ <b>{motosDaCampanha.map((x) => nomeEmpresa[x.empresaId] || x.nome).join(', ')}</b> {motosDaCampanha.length > 1 ? 'participam' : 'participa'} desta campanha, mas as regras e a apuração da Caiobá Motos ainda não estão disponíveis.
        </p>
      )}
      {!empresasVisiveis.length && !soMotos && (
        <p className={`${CARD} p-6 text-sm text-slate-600`}>
          Nenhuma empresa da campanha está liberada para o seu grupo de acesso. Peça a liberação em Configurações › Grupos de Acessos.
        </p>
      )}
      {!!empresasVisiveis.length && todas && aba === 'regras' && (
        <RegrasTodas podeEditarRegras={permRegras.editar} slotAcoes={slotAcoes}
          onSalvar={(destino, dados, m) => apiService.salvarCampanhaRegras(Number(ano), m, destino, dados, user?.email || null, campanhaId)} campanha={campanha} semCalendario={semCalendario} nomeMes={nomeMes} ano={ano} mes={mes} lojas={empresasVisiveis} nomeEmpresa={nomeEmpresa} siglaEmpresa={siglaEmpresa} cargosLista={cargosLista} />
      )}
      {msgFech && <p className="text-xs text-red-600">{msgFech}</p>}
      {msgExportar && <p role="alert" className="text-xs text-red-600">{msgExportar}</p>}
      {!!empresasVisiveis.length && !!unidade && foto && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 bg-slate-100 px-4 py-3">
          <p className="text-xs text-slate-700 flex items-center gap-2">
            <Lock className="h-4 w-4 text-slate-600 shrink-0" />
            <span>
              <b>{nomeMes}/{ano} conferido</b> — valores congelados em {dataHora(fechamento.fechado_em)}{fechamento.fechado_por ? ` por ${fechamento.fechado_por}` : ''}.
            </span>
          </p>
          {podeReabrir && (
            <button type="button" onClick={reabrirMes} disabled={fechando}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              {fechando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Unlock className="h-3.5 w-3.5" />} Reabrir mês
            </button>
          )}
        </div>
      )}
      {!!empresasVisiveis.length && !!unidade && aba === 'regras' && (
        <AbaRegras siglaEmpresa={siglaEmpresa} slotAcoes={slotAcoes} cargosLista={cargosLista} mesFechado={!!foto}
          vinculos={vinculos} onDesvincular={desvincularQuadro} regrasDoPeriodo={regrasDoPeriodo}
          // Mês fechado: só leitura. Mês seguinte do bimestre/trimestre: edita a regra única (sem zerar/copiar).
          mesDaRegra={mesDaRegra}
          permRegras={foto || regrasDoPeriodo ? Object.fromEntries(Object.keys(permRegras).map((k) => [k, k === 'editar' && !foto && permRegras.editar])) : permRegras}
          onSalvarOutra={(destino, dados) => apiService.salvarCampanhaRegras(Number(ano), mesDaRegra, destino, dados, user?.email || null, campanhaId)} campanha={campanha} unidade={unidade} semCalendario={semCalendario} nomeMes={nomeMes} ano={ano} mes={mes}
          regras={regras} onSalvar={salvarRegras} origemRegras={origemRegras}
          nomeEmpresa={unidade === 'TRUCKS' ? 'CAIOBÁ TRUCKS' : (nomeEmpresa[u.empresaId] || u.nome)} />
      )}
      {/* Todas as empresas: o Resultado é uma tabela só, com todas as lojas juntas em cada cargo. */}
      {todas && !!empresasVisiveis.length && aba === 'resultado' && (
        <ResultadoTodas key={`${ano}-${mes}-${recarregar}`} modo={visao} ano={ano} mes={mes} lojas={empresasVisiveis} nomeEmpresa={nomeEmpresa} siglaEmpresa={siglaEmpresa}
          semanas={semanas} funcionarios={funcionarios} erroFunc={erroFunc} versaoDados={recarregar} cargo={cargo} onCargos={setCargosTela} onPessoas={setPessoasTela} busca={busca} />
      )}
      {todas && !!empresasVisiveis.length && aba === 'pagamento' && (
        <PagamentoTodas exportarPendente={exportarPendente} onFimExportar={fimExportar} key={`${ano}-${mes}-${recarregar}`} ano={ano} mes={mes} lojas={empresasVisiveis} nomeEmpresa={nomeEmpresa} siglaEmpresa={siglaEmpresa}
          funcionarios={funcionarios} erroFunc={erroFunc} calendarios={calendarios} versaoDados={recarregar} cargo={cargo} onCargos={setCargosTela} onPessoas={setPessoasTela} busca={busca} />
      )}
      {!!empresasVisiveis.length && !!unidade && aba === 'pagamento' && (
        <AbaPagamento exportarPendente={exportarPendente} onFimExportar={fimExportar} nomeUnica={nomeEmpresaTela} ano={ano} mes={mes} lojas={[{ id: unidade, regras }]} periodicidade={periodicidadeEfetiva} funcionarios={funcionarios} erroFunc={erroFunc}
          calendarios={calendarios} versaoDados={recarregar} versaoFech={versaoFech}
          cargo={cargo} onCargos={setCargosTela} onPessoas={setPessoasTela} busca={busca} />
      )}
      {/* Resultado: tabela única — contribuição, faixa e (com a permissão do Bônus) o bônus de cada semana e do mês. */}
      {!!empresasVisiveis.length && !!unidade && !ehTrucks && aba === 'resultado' && (
        <QuadroBlocos ano={ano} mes={mes} comBonus={visao === 'completo'} versaoDados={recarregar} versaoFech={versaoFech}
          lojas={[{ id: unidade, periodicidade: periodicidadeEfetiva, nome: nomeEmpresaTela }]} />
      )}
      {!!empresasVisiveis.length && !!unidade && aba === 'resultado' && (
        <AbaApuracao modo={visao} campanha={campanha} regras={regrasCalc} unidade={unidade} ehTrucks={ehTrucks} diario={diarioTela} consultores={consultores} mecanicos={mecanicos} chefes={chefes} gerentes={gerentes}
          gerentesGerais={gerentesGerais} metasPorUnidade={metasPorUnidade}
          blocosMatriz={blocosMatriz} ano={ano} mes={mes} foto={foto} registrarFech={registrarFech}
          cargo={cargo} onCargos={setCargosTela} onPessoas={setPessoasTela} busca={busca}
          metasUnidade={metasUnidade} funcionarios={funcionarios} erroFunc={erroFunc} versaoDados={recarregar} grupos={grupos} semCalculo={semCalculo} />
      )}
    </div>
    </CampanhaCtx.Provider>
  )
}

// ======================================================================================
// Apuração — só o Bloco 3 (Individual) por enquanto (Blocos 1 e 2 ainda não têm dados).
// Uma coluna por semana do mês (mesmas semanas da Matriz de KPIs) com a contribuição da semana e,
// no fim, o Total = soma das contribuições das semanas.
// ======================================================================================
// Resultado e Pagamento: uma lista só (28/12/2026, pedido do usuário; antes eram as abas Equipe e Gerentes), com os
// cargos agrupados por setor e os Gerentes no final. É gerente quem tem quadro do Bloco 3 de GERENTE/COORDENADOR/
// SUPERVISÃO…; funções de quadro de setor (SETOR…, Garantias) ou sem quadro vão pelo nome do cargo.
const LIDERANCA = /^(GERENTE|COORDENADOR|SUPERVIS|CHEFE|LIDER|ENCARREGAD)/
function ehGerencia(cfg, nomeFuncao) {
  const q = normNome(cfg.quadro || '')
  // Quadro de setor ou sem quadro: pelo nome do cargo (ex.: Gerente de Processos e Qualidade → Gerentes).
  if (!q || cfg.garantias || q.startsWith('SETOR')) {
    return normNome(nomeFuncao || '').split(/[\s/]+/).some((p) => LIDERANCA.test(p))
  }
  return LIDERANCA.test(q)
}

// As funções que não são de gerência vêm agrupadas por setor (linha de título por setor). O setor sai
// do quadro do Bloco 3 da função; sem quadro (ou quadro genérico), do nome do cargo.
const SETORES_EQUIPE = ['Consultores', 'Mecânica', 'Funilaria/Pintura', 'Garantia', 'Peças', 'Equipe de Apoio', 'Outros']
// Equipe de Apoio: Recepcionista de Serviços, Agendamento e Programação / Apontamento (pelo nome da
// função, antes do quadro — Programação usa o quadro do Setor de Mecânica, mas é apoio).
const APOIO = /RECEPCION|AGENDAMENTO|PROGRAMACAO|APONTAMENT/
function setorDaFuncao(cfg, nomeFuncao) {
  if (APOIO.test(normNome(nomeFuncao || ''))) return 'Equipe de Apoio'
  const q = normNome(cfg.quadro || '')
  if (q.startsWith('CONSULTOR')) return 'Consultores'
  if (q === 'MECANICO' || q === 'SETOR DE MECANICA' || q === 'CHEFE DE OFICINA' || q === 'MECANICO SENIOR LIDER') return 'Mecânica'
  if (q.startsWith('SETOR FUNILARIA')) return 'Funilaria/Pintura'
  if (cfg.garantias || q === 'SETOR GARANTIA') return 'Garantia'
  if (cfg.bloco === 'pecas' && q) return 'Peças'
  const n = normNome(nomeFuncao || '')
  if (/CONSULTOR/.test(n)) return 'Consultores'
  if (/MECANIC/.test(n)) return 'Mecânica'
  if (/FUNIL|PINT|PREPARADOR|MONTADOR/.test(n)) return 'Funilaria/Pintura'
  if (/GARANTIA/.test(n)) return 'Garantia'
  if (/PECA|ESTOQU|VENDEDOR|ALMOX/.test(n)) return 'Peças'
  return 'Outros'
}
// Linha de título do setor (mesma em Apuração, Resultado e Pagamento) — cor própria, diferente das
// linhas de função.
function LinhaSetor({ setor, colSpan }) {
  return (
    <tbody>
      <tr>
        <td colSpan={colSpan} className="bg-indigo-50 border-y border-indigo-200 px-2 py-1.5 text-[11px] font-bold uppercase tracking-wide text-indigo-800">
          {setor}
        </td>
      </tr>
    </tbody>
  )
}
// Ordem da tela no Resultado e no Pagamento: [{ setor, itens }], na ordem de SETORES_EQUIPE e Gerentes por último.
// itens = [{ nome, cfg }].
const gruposPorSetor = (itens) => [
  ...SETORES_EQUIPE.map((setor) => ({ setor, itens: itens.filter((it) => !ehGerencia(it.cfg, it.nome) && setorDaFuncao(it.cfg, it.nome) === setor) })),
  { setor: 'Gerentes', itens: itens.filter((it) => ehGerencia(it.cfg, it.nome)) },
].filter((g) => g.itens.length)
// Informa os cargos da tela ao seletor de Cargo e devolve o escolhido, se existir nela ('' = todos).
function useCargoEscolhido(grupos, cargo, onCargos) {
  const lista = grupos.map((g) => ({ setor: g.setor, nomes: g.itens.map((it) => it.nome) }))
  const chave = JSON.stringify(lista)
  useEffect(() => { onCargos?.(JSON.parse(chave)) }, [chave, onCargos])
  return lista.some((g) => g.nomes.includes(cargo)) ? cargo : ''
}

// Informa ao seletor de Funcionário quem está na tela: [{ nome, cargo, sigla }].
function usePessoasDaTela(lista, onPessoas) {
  const chave = JSON.stringify(lista)
  useEffect(() => { onPessoas?.(JSON.parse(chave)) }, [chave, onPessoas])
}

// Pessoas de uma função do Bônus-alvo = cargos agrupados na linha dela (participantes de montarParticipantes).
const pessoasDaFuncao = (l, { consultores, mecanicos, chefes, gerentes, grupos = [], semCalculo = {} }) => (
  { consultor: consultores, mecanico: mecanicos, chefe: chefes, gerente: gerentes }[l.k]
  || (l.grupo ? grupos.find((g) => g.k === l.k)?.pessoas : semCalculo[l.k]) || SEM_PESSOAS)
const SEM_PESSOAS = [] // referência fixa
// Junta a mesma função (pelo nome) de várias lojas: [{ chave, nome, cfg, partes: [função de cada loja] }].
const juntarPorCargo = (funcoes) => [...new Set(funcoes.map((l) => l.nome))].map((nome) => {
  const partes = funcoes.filter((l) => l.nome === nome)
  return { chave: nome, nome, cfg: partes[0].cfg, partes }
})
// Largura mínima da tabela: com 3 colunas por semana (Resultado completo), abaixo dela aparece a barra de
// rolagem horizontal em vez de as colunas espremerem (nome ~12rem + ~17rem por semana + ~18rem dos totais).
const larguraMinTabela = (modo, nSemanas) => (modo === 'completo' ? `${12 + nSemanas * 17 + 18}rem` : '56rem')

// Resultado de "Todas as empresas" (28/12/2026, pedido do usuário): UMA tabela para todas as lojas. Um título por cargo, com as pessoas de todas as lojas embaixo e a sigla da loja ao
// lado do nome; cada pessoa é calculada com as regras (ou a foto do mês fechado) da própria loja.
function ResultadoTodas({ ano, mes, modo, lojas, nomeEmpresa, siglaEmpresa, semanas, funcionarios, erroFunc, versaoDados, cargo: cargoP = '', onCargos, onPessoas = null, busca = '' }) {
  const { id: campanhaId, unidades: participantesIds, periodo } = useContext(CampanhaCtx)
  const buscaNorm = normNome(busca)
  const ids = lojas.map((x) => x.id).join(',')
  const [lidas, setLidas] = useState(null) // null = carregando; { [loja]: { regras, foto } | { erro } }
  useEffect(() => {
    let vivo = true
    setLidas(null)
    // Falha em uma loja vira aviso dela; as outras aparecem normalmente (nunca com as regras padrão do sistema).
    Promise.all(ids.split(',').map((id) => Promise.all([
      carregarRegrasEfetivas(Number(ano), Number(mes), id, campanhaId, true, periodo),
      apiService.getCampanhaFechamento(Number(ano), Number(mes), id, campanhaId),
    ]).then(([efetivas, fech]) => {
      const foto = fech?.status === 'fechado' ? fech.dados : null
      return [id, { foto, regras: foto?.regras ? mesclarRegras(REGRAS_PADRAO, foto.regras) : efetivas.regras }]
    }).catch((err) => [id, { erro: err.message || String(err) }])))
      .then((pares) => { if (vivo) setLidas(Object.fromEntries(pares)) })
    return () => { vivo = false }
  }, [ano, mes, ids, campanhaId, periodo, versaoDados])

  // Tudo o que cada loja precisa para desenhar suas funções (referências estáveis: não busca de novo na Matriz).
  const dados = useMemo(() => ids.split(',').filter((id) => lidas?.[id]?.regras).map((id) => {
    const { regras, foto } = lidas[id]
    const loja = CAMPANHA.unidades.find((x) => x.id === id)
    return {
      id, regras, foto,
      campanha: { ...CAMPANHA, unidades: lojasDaCampanha(participantesIds), semanas: foto?.semanas || semanas },
      participantes: foto?.participantes || montarParticipantes(funcionarios, loja, regras, id),
      blocosMatriz: foto?.blocosMatriz || { q: trimestreDoMes(mes), pesos: regras.pesosBlocos },
      funcoes: linhasBonus(regras, id, CAMPANHA.unidades).map((l) => ({ ...l, unidade: id, cfg: cfgQuadroDaLinha(regras, id, l.k) })),
    }
  }), [ids, lidas, semanas, funcionarios, participantesIds, mes])
  // Um item por cargo (nome da função), com a função de cada loja dentro, na ordem das lojas.
  const grupos = useMemo(() => gruposPorSetor(juntarPorCargo(dados.flatMap((d) => d.funcoes))), [dados])
  const cargo = useCargoEscolhido(grupos, cargoP, lidas ? onCargos : null)
  const siglaDe = (id) => { const loja = CAMPANHA.unidades.find((x) => x.id === id); return siglaEmpresa[loja?.empresaId] || loja?.nome || '' }
  usePessoasDaTela(dados.flatMap((d) => d.funcoes.flatMap((l) => pessoasDaFuncao(l, d.participantes).map((p) => ({ nome: p.nome, cargo: l.nome, sigla: siglaDe(d.id) })))), lidas ? onPessoas : null)
  // Separado de `dados`: digitar na busca não pode recriar as pessoas (cada função buscaria de novo na Matriz).
  const ctxs = useMemo(() => Object.fromEntries(dados.map(({ id, regras, foto }) => {
    const loja = CAMPANHA.unidades.find((x) => x.id === id)
    return [id, { faixas: faixasDe(regras, id) || [], regras, unidade: id, modo, ano, mes, onColeta: null, foto, registrarFech: null, busca: buscaNorm, cargo,
      loja: { sigla: siglaEmpresa[loja.empresaId] || loja.nome, nome: nomeEmpresa[loja.empresaId] || loja.nome, fechado: !!foto } }]
  })), [dados, modo, ano, mes, buscaNorm, cargo, siglaEmpresa, nomeEmpresa])

  if (!lidas) return <CarregandoLoja />
  const comErro = lojas.filter((x) => lidas[x.id]?.erro)
  const semFuncao = dados.filter((d) => !d.funcoes.length)
  const nomeDe = (id) => nomeEmpresa[CAMPANHA.unidades.find((x) => x.id === id)?.empresaId] || id
  const semanasTela = dados[0]?.campanha.semanas || semanas
  const pesos = [...new Set(dados.map((d) => d.blocosMatriz.pesos?.individual || 0))]
  const nCols = semanasTela.length * colsPorSemana(modo) + colsFixas(modo)
  const renderFuncoes = (lista) => lista.flatMap(({ nome, partes }) => {
    const bate = ({ pessoas }) => pessoas.some((p) => !buscaNorm || normNome(p.nome) === buscaNorm)
    // Todas as lojas com gente no cargo ficam montadas; busca e seletor de Cargo só escondem (não buscam de novo).
    const todasLojas = partes.map((l) => {
      const d = dados.find((x) => x.id === l.unidade)
      return { l, d, pessoas: pessoasDaFuncao(l, d.participantes), carregando: !d.foto && funcionarios === null }
    }).filter(({ pessoas }) => pessoas.length)
    const comPessoas = todasLojas.filter(bate)
    const aparece = (!cargo || nome === cargo) && (comPessoas.length > 0 || !buscaNorm)
    const doTitulo = comPessoas.length ? comPessoas : partes.map((l) => ({ l, d: dados.find((x) => x.id === l.unidade), pessoas: [] }))
    const cor = CORES_FUNCAO[partes[0].k] || '#64748b'
    const opcao = ({ l, d }) => ({ unidade: l.unidade, sigla: ctxs[l.unidade].loja.sigla, chaveBonus: l.k, regras: d.regras,
      faixas: ctxs[l.unidade].faixas, pesoB3: d.blocosMatriz.pesos?.individual || 0 })
    const comBloco3 = comPessoas.filter(({ l }) => l.cfg.bloco === 'servicos' && l.cfg.quadro)
    return [
      aparece && <tbody key={`cargo-${nome}`}>
        <FaixasCtx.Provider value={ctxs[doTitulo[0].l.unidade]}>
          <LinhaSecao titulo={nome} cor={cor} colSpan={nCols}>
            {comBloco3.length > 0 && <LinkBloco3 opcoes={comBloco3.map((x) => ({ unidade: x.l.unidade, sigla: ctxs[x.l.unidade].loja.sigla,
              matrizB3: `Bloco 3 - Serviços › ${x.l.cfg.quadro}`, pessoas: x.pessoas.map((p) => p.nome) }))} />}
            <LinkRegraFuncao titulo={nome} opcoes={doTitulo.map(opcao)} />
          </LinhaSecao>
        </FaixasCtx.Provider>
        {!comPessoas.length && (
          <tr><td colSpan={nCols} className="px-2 py-2 text-xs text-slate-500">
            {funcionarios === null ? 'Carregando…' : 'Nenhuma pessoa “1 - Trabalhando” ou “9 - Férias” nos cargos vinculados.'}
          </td></tr>
        )}
      </tbody>,
      ...todasLojas.map(({ l, d, pessoas, carregando }) => (
        <FaixasCtx.Provider key={`${l.unidade}-${l.k}`} value={ctxs[l.unidade]}>
          {!l.cfg.quadro ? <SecaoSemCalculo titulo={nome} pessoas={pessoas} campanha={d.campanha} /> : (
            <BlocoMatriz titulo={nome} chaveBonus={l.k} cor={cor} pessoas={pessoas} cfg={l.cfg} campanha={d.campanha}
              blocosMatriz={d.blocosMatriz} ano={ano} mes={mes} versaoDados={versaoDados} carregandoFunc={carregando} />
          )}
        </FaixasCtx.Provider>
      )),
    ]
  })
  return (
    <div className="space-y-3">
      {erroFunc && <p className="text-xs text-red-600">Não foi possível carregar os funcionários: {erroFunc}</p>}
      {comErro.map((x) => <p key={x.id} className="text-xs text-red-600">Não foi possível carregar {nomeDe(x.id)}: {lidas[x.id].erro}</p>)}
      {semFuncao.length > 0 && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
          Nenhum cargo no Bônus-alvo de <b>{semFuncao.map((d) => nomeDe(d.id)).join(', ')}</b>. Cadastre os cargos na aba Regras.
        </p>
      )}
      {dados.length > 0 && (
        <QuadroBlocos ano={ano} mes={mes} comBonus={modo === 'completo'} versaoDados={versaoDados}
          lojas={dados.map((d) => ({ id: d.id, periodicidade: periodicidadeDe(d.regras), nome: ctxs[d.id].loja.nome }))} />
      )}
      {grupos.length > 0 && (
        <div className={CARD}>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-xs border-collapse" style={{ minWidth: larguraMinTabela(modo, semanasTela.length) }}>
              <CabecalhoTabela modo={modo} semanas={semanasTela} pesoB3={pesos.length === 1 ? pesos[0] : null} />
              {grupos.flatMap(({ setor, itens }) => [
                !buscaNorm && (!cargo || itens.some((it) => it.nome === cargo)) && <LinhaSetor key={`setor-${setor}`} setor={setor} colSpan={nCols} />,
                ...renderFuncoes(itens)])}
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

function AbaApuracao({ campanha, regras, unidade, ehTrucks, diario, consultores, mecanicos, chefes, gerentes, metasUnidade, funcionarios, erroFunc,
  gerentesGerais, metasPorUnidade, blocosMatriz, ano, mes, modo = 'apuracao', versaoDados = 0, onColeta = null, grupos = [], semCalculo = {},
  foto = null, registrarFech = null, cargo: cargoP = '', onCargos = null, onPessoas = null, busca = '' }) {
  // Mês fechado (foto): ninguém espera funcionários — as pessoas vêm da foto.
  const comum = { campanha, regras, unidade, diario, blocosMatriz, ano, mes, versaoDados, carregandoFunc: !foto && funcionarios === null }
  // foto: valores congelados do mês fechado; registrarFech: cada função informa seus valores carregados (para Fechar mês).
  // Extrato do funcionário (clique no nome): { p, titulo, pesoB3, chaveBonus, faixas, campanha } ou null.
  // Busca só filtra o que aparece (no modo coleta do Pagamento não vale: lá tudo é calculado).
  const buscaNorm = modo === 'coleta' ? '' : normNome(busca)
  // Funções = linhas do Bônus-alvo (aba Regras). Cada uma vira uma seção da tabela, agrupadas por setor.
  const funcoes = linhasBonus(regras, unidade, CAMPANHA.unidades)
  const setores = ehTrucks ? [] : gruposPorSetor(funcoes.map((l) => ({ ...l, cfg: cfgQuadroDaLinha(regras, unidade, l.k) })))
  const cargoTela = useCargoEscolhido(setores, cargoP, onCargos)
  const cargo = modo === 'coleta' ? '' : cargoTela
  usePessoasDaTela(modo === 'coleta' || ehTrucks ? [] : funcoes.flatMap((l) => pessoasDaFuncao(l, { consultores, mecanicos, chefes, gerentes, grupos, semCalculo }).map((p) => ({ nome: p.nome, cargo: l.nome }))), onPessoas)
  const ctx = useMemo(() => ({ faixas: faixasDe(regras, unidade) || [], regras, unidade, modo, ano, mes, onColeta, foto, registrarFech, busca: buscaNorm, cargo }),
    [regras, unidade, modo, ano, mes, onColeta, foto, registrarFech, buscaNorm, cargo])
  const pesoB3 = blocosMatriz.pesos?.individual || 0
  const renderFuncoes = (lista) => lista.map((l) => {
      // Pessoas da função = cargos agrupados na linha do Bônus-alvo.
      const pessoas = pessoasDaFuncao(l, { consultores, mecanicos, chefes, gerentes, grupos, semCalculo })
      // Valores = quadro do Bloco 3 escolhido na janela de Cargos (individual ou total). Sem quadro → "—".
      const cfg = cfgQuadroDaLinha(regras, unidade, l.k)
      if (!cfg.quadro) return <SecaoSemCalculo key={l.k} titulo={l.nome} pessoas={pessoas} campanha={campanha} />
      return <BlocoMatriz key={l.k} {...comum} titulo={l.nome} chaveBonus={l.k} cor={CORES_FUNCAO[l.k] || '#64748b'} pessoas={pessoas} cfg={cfg} />
    })

  const nColsTabela = campanha.semanas.length * colsPorSemana(modo) + colsFixas(modo)

  if (modo === 'coleta') {
    return <FaixasCtx.Provider value={ctx}>{ehTrucks ? (funcoes.length ? <BlocoGerenteGeral key="gg" {...comum} gerentesGerais={gerentesGerais} metasPorUnidade={metasPorUnidade} /> : null) : renderFuncoes(funcoes)}</FaixasCtx.Provider>
  }
  const larguraMin = larguraMinTabela(modo, campanha.semanas.length)
  const tabela = (filhos) => (
    <div className="overflow-x-auto">
      {/* Cabeçalho único e uma seção (tbody) por função do Bônus-alvo. */}
      <table className="w-full table-fixed text-xs border-collapse" style={{ minWidth: larguraMin }}>
        <CabecalhoTabela modo={modo} semanas={campanha.semanas} pesoB3={pesoB3} />
        {filhos}
      </table>
    </div>
  )
  return (
    <FaixasCtx.Provider value={ctx}>
    <div className="space-y-3">
      {erroFunc && <p className="text-xs text-red-600">Não foi possível carregar os funcionários: {erroFunc}</p>}
      {!funcoes.length ? (
        <p className={`${CARD} p-6 text-sm text-slate-600`}>Nenhum cargo no Bônus-alvo desta empresa. Cadastre os cargos na aba Regras.</p>
      ) : ehTrucks ? (
        <div className={CARD}>{tabela(<BlocoGerenteGeral key="gg" {...comum} gerentesGerais={gerentesGerais} metasPorUnidade={metasPorUnidade} />)}</div>
      ) : (
        <div className={CARD}>
          {/* Um título por setor e as funções dele embaixo, na ordem do Bônus-alvo. Com busca, sem os títulos de setor
              (ficariam vazios). */}
          {tabela(setores.flatMap(({ setor, itens }) => [
            !buscaNorm && (!cargo || itens.some((it) => it.nome === cargo)) && <LinhaSetor key={`setor-${setor}`} setor={setor} colSpan={nColsTabela} />,
            ...renderFuncoes(itens)]))}
        </div>
      )}
    </div>
    </FaixasCtx.Provider>
  )
}

// ======================================================================================
// Pagamento — só os valores a pagar, por período e por bloco. A periodicidade vem da regra-chave
// "Pagamento" (aba Regras do mês selecionado): semanal, mensal, bimestral ou trimestral (bimestres e
// trimestres no calendário fixo). O bônus continua apurado semana a semana (mesmo cálculo da aba
// Resultado); aqui só se soma o acumulado do período — sem regra extra de liberação do acumulado.
// Cada mês do período é calculado com os dados e as regras DAQUELE mês (MesPagamento, invisível).
// ======================================================================================
// % dos Blocos 1 e 2 da loja no período de pagamento (regra em campanhaBlocos.js). Com o último mês do
// período fechado, vale a % congelada na foto; senão, a da Matriz agora (parcial).
// → { carregando, erro, b1, b2, faltam1, faltam2, congelado, tentar }
function useBlocosDoPeriodo({ ano, meses, unidade, campanhaId, versaoDados, versaoFech }) {
  const [estado, setEstado] = useState({ carregando: true })
  const [tentativa, setTentativa] = useState(0)
  const chaveMeses = meses.join(',')
  useEffect(() => {
    let vivo = true
    setEstado({ carregando: true })
    const lista = chaveMeses.split(',').map(Number)
    const empresaErp = CAMPANHA.unidades.find((x) => x.id === unidade)?.empresaErp || null
    apiService.getCampanhaFechamento(Number(ano), lista[lista.length - 1], unidade, campanhaId)
      .then((fech) => {
        const congelado = fech?.status === 'fechado' ? fech.dados?.blocosPagamento : null
        if (congelado && congelado.meses?.join(',') === chaveMeses) return { ...congelado, congelado: true }
        return lerBlocosDaLoja({ ano, meses: lista, empresaErp, forcar: versaoDados > 0 || tentativa > 0 })
      })
      .then((r) => { if (vivo) setEstado({ carregando: false, ...r }) })
      .catch((err) => { if (vivo) setEstado({ carregando: false, erro: err.message || String(err) }) })
    return () => { vivo = false }
  }, [ano, chaveMeses, unidade, campanhaId, versaoDados, versaoFech, tentativa])
  return useMemo(() => ({ ...estado, tentar: () => setTentativa((n) => n + 1) }), [estado])
}

export const PERIODICIDADES = [
  { v: 'semanal', label: 'Semanal' },
  { v: 'quinzenal', label: 'Quinzenal' },
  { v: 'mensal', label: 'Mensal' },
  { v: 'bimestral', label: 'Bimestral' },
  { v: 'trimestral', label: 'Trimestral' },
  { v: 'quadrimestral', label: 'Quadrimestral' },
  { v: 'semestral', label: 'Semestral' },
  { v: 'anual', label: 'Anual' },
]
// Quantos meses tem cada período (semanal, quinzenal e mensal: o próprio mês).
const MESES_POR_PERIODO = { bimestral: 2, trimestral: 3, quadrimestral: 4, semestral: 6, anual: 12 }
const periodicidadeDe = (regras) => regras?.regrasChave?.periodicidadePagamento || 'mensal'

// 1º mês do trimestre / bimestre (calendário fixo) que contém o mês m (1–12).
const inicioTrimestre = (m) => m - ((m - 1) % 3)
const inicioBimestre = (m) => m - ((m - 1) % 2)

// 1º mês do período, no calendário fixo (semanal, quinzenal e mensal: o próprio mês).
export const inicioDoPeriodo = (periodo, m) => m - ((m - 1) % (MESES_POR_PERIODO[periodo] || 1))

// Meses (1–12) do período de pagamento que contém o mês escolhido (calendário fixo).
export function mesesDoPeriodo(periodicidade, mes) {
  const m = Number(mes)
  return Array.from({ length: MESES_POR_PERIODO[periodicidade] || 1 }, (_, i) => inicioDoPeriodo(periodicidade, m) + i)
}

// Um mês do período de pagamento, calculado por inteiro (dados, regras e pessoas daquele mês) sem
// desenhar nada: usa a mesma Apuração em modo "coleta", que devolve o bônus de cada pessoa.
function MesPagamento({ ano, mes, unidade, funcionarios, erroFunc, calendarios, versaoDados, onColeta, onSemRegras }) {
  const { id: campanhaId, unidades: participantesIds, periodo: periodoCampanha } = useContext(CampanhaCtx)
  const [diario, setDiario] = useState(null)
  const [metasAprovadas, setMetasAprovadas] = useState(null)
  const [regras, setRegras] = useState(null)
  const [foto, setFoto] = useState(null) // mês fechado: valores congelados
  useEffect(() => {
    let vivo = true
    setDiario(null)
    setRegras(null)
    Promise.all([
      apiService.getCampanhaDiario(Number(ano), mes),
      apiService.getCampanhaMetasAprovadas(Number(ano), mes),
      carregarRegrasEfetivas(Number(ano), mes, unidade, campanhaId, false, periodoCampanha).catch(() => null), // com os quadros vinculados
      apiService.getCampanhaFechamento(Number(ano), mes, unidade, campanhaId).catch(() => null),
    ])
      .then(([linhas, aprovadas, efetivas, fech]) => {
        if (!vivo) return
        const f = fech?.status === 'fechado' ? fech.dados : null
        setFoto(f)
        setRegras(f?.regras ? mesclarRegras(REGRAS_PADRAO, f.regras) : (efetivas?.regras || REGRAS_PADRAO))
        onSemRegras?.(mes, !(f?.regras || efetivas?.linha?.dados)) // sem regras salvas → o mês não paga (Pagamento)
        setMetasAprovadas(aprovadas)
        setDiario(f?.diario || linhas)
      })
      .catch(() => {
        if (!vivo) return
        setFoto(null); setRegras(REGRAS_PADRAO); setMetasAprovadas(null); setDiario([])
      })
    return () => { vivo = false }
  }, [ano, mes, unidade, versaoDados, campanhaId, periodoCampanha])

  const { semanas } = useMemo(() => montarSemanas(Number(ano), mes, calendarios, CAMPANHA), [ano, mes, calendarios])
  const semanasMes = foto?.semanas || semanas
  const campanha = useMemo(() => ({ ...CAMPANHA, unidades: lojasDaCampanha(participantesIds), semanas: semanasMes }), [semanasMes, participantesIds])
  const u = campanha.unidades.find((x) => x.id === unidade) || campanha.unidades[0]
  const r = regras || REGRAS_PADRAO
  const { consultores, mecanicos, chefes, gerentes, grupos, semCalculo } = useMemo(
    () => foto?.participantes || montarParticipantes(funcionarios, u, r, unidade), [foto, funcionarios, u, r, unidade])
  const gerentesGeraisVivo = useMemo(() => gerentesGeraisTrucks(funcionarios, r), [funcionarios, r])
  const metasUnidade = useMemo(() => metasAprovadasDaUnidade(metasAprovadas, u.empresaId), [metasAprovadas, u.empresaId])
  const metasPorUnidadeVivo = useMemo(
    () => Object.fromEntries(CAMPANHA.unidades.map((x) => [x.id, metasAprovadasDaUnidade(metasAprovadas, x.empresaId)])),
    [metasAprovadas],
  )
  const blocosMatrizVivo = useMemo(() => ({ q: trimestreDoMes(String(mes).padStart(2, '0')), pesos: r.pesosBlocos }), [mes, r.pesosBlocos])
  const coleta = useCallback((titulo, dados) => onColeta?.(mes, titulo, dados), [mes, onColeta])

  if (!regras) return null
  return (
    <AbaApuracao modo="coleta" onColeta={coleta} campanha={campanha} regras={regras} unidade={unidade} ehTrucks={unidade === 'TRUCKS'}
      diario={diario} consultores={consultores} mecanicos={mecanicos} chefes={chefes} gerentes={gerentes}
      gerentesGerais={foto?.gerentesGerais || gerentesGeraisVivo} metasPorUnidade={foto?.metasPorUnidade || metasPorUnidadeVivo}
      blocosMatriz={foto?.blocosMatriz || blocosMatrizVivo} foto={foto}
      ano={ano} mes={String(mes).padStart(2, '0')} metasUnidade={metasUnidade} funcionarios={funcionarios} erroFunc={erroFunc}
      versaoDados={versaoDados} grupos={grupos} semCalculo={semCalculo} />
  )
}

const CarregandoLoja = () => (
  <div className={`${CARD} p-6 text-xs text-slate-500 flex items-center gap-2`}><Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando…</div>
)

// Pagamento de "Todas as empresas" (28/12/2026, pedido do usuário): uma tabela só com todas as lojas, como no
// Resultado. Aqui só carrega as regras de cada loja; o cálculo e a tela são os mesmos de uma empresa.
function PagamentoTodas({ ano, mes, lojas, nomeEmpresa, siglaEmpresa, exportarPendente = false, onFimExportar = null, ...resto }) {
  const { id: campanhaId, periodo } = useContext(CampanhaCtx)
  const ids = lojas.map((x) => x.id).join(',')
  const [lidas, setLidas] = useState(null) // null = carregando; { [loja]: { regras } | { erro } }
  useEffect(() => {
    let vivo = true
    setLidas(null)
    Promise.all(ids.split(',').map((id) => carregarRegrasEfetivas(Number(ano), Number(mes), id, campanhaId, true, periodo)
      .then((x) => [id, { regras: x.regras }]).catch((err) => [id, { erro: err.message || String(err) }])))
      .then((pares) => { if (vivo) setLidas(Object.fromEntries(pares)) })
    return () => { vivo = false }
  }, [ano, mes, ids, campanhaId, periodo])
  // Relatório nunca sai faltando uma empresa que não carregou.
  const comErro = !!lidas && lojas.some((x) => lidas[x.id]?.erro)
  useEffect(() => {
    if (exportarPendente && comErro) onFimExportar?.('Relatório não exportado: uma das empresas não foi carregada. Tente novamente em alguns minutos.')
  }, [exportarPendente, comErro, onFimExportar])
  if (!lidas) return <CarregandoLoja />
  const prontas = lojas.filter((x) => lidas[x.id]?.regras).map((x) => ({ id: x.id, regras: lidas[x.id].regras,
    rotulo: { sigla: siglaEmpresa[x.empresaId] || x.nome, nome: nomeEmpresa[x.empresaId] || x.nome } }))
  // O período é do cadastro (um só). Campanha antiga sem ele: uma tabela para cada período diferente das regras.
  const periodos = [...new Set(prontas.map((x) => periodicidadeDe(x.regras)))]
  return (
    <div className="space-y-5">
      {lojas.filter((x) => lidas[x.id]?.erro).map((x) => (
        <p key={x.id} className="text-xs text-red-600">Não foi possível carregar {nomeEmpresa[x.empresaId] || x.nome}: {lidas[x.id].erro}</p>
      ))}
      {periodos.map((per) => <AbaPagamento key={per} {...resto} exportarPendente={exportarPendente && !comErro} onFimExportar={onFimExportar} ano={ano} mes={mes} periodicidade={per} lojas={prontas.filter((x) => periodicidadeDe(x.regras) === per)} />)}
    </div>
  )
}

// Cálculo (invisível) do período de pagamento de UMA loja; entrega à AbaPagamento { coleta, semRegras, blocos }.
//   coleta[mes][função] = { cor, semanas, linhas } | null (carregando)
//   semRegras[mes] = sem regras salvas: o mês não paga (senão entrariam os valores do padrão do sistema)
function CalculoPagamentoLoja({ ano, meses, unidade, funcionarios, erroFunc, calendarios, versaoDados, versaoFech, onEstado }) {
  const chaveMeses = meses.join(',')
  const { id: campanhaId } = useContext(CampanhaCtx)
  const [coleta, setColeta] = useState({})
  const [semRegras, setSemRegras] = useState({})
  useEffect(() => { setColeta({}); setSemRegras({}) }, [ano, chaveMeses, versaoDados, versaoFech])
  const onColeta = useCallback((m, titulo, dados) => {
    setColeta((c) => ({ ...c, [m]: { ...(c[m] || {}), [titulo]: dados } }))
  }, [])
  const onSemRegras = useCallback((m, sem) => setSemRegras((x) => ({ ...x, [m]: sem })), [])
  const blocos = useBlocosDoPeriodo({ ano, meses, unidade, campanhaId, versaoDados, versaoFech })
  useEffect(() => { onEstado(unidade, { coleta, semRegras, blocos }) }, [onEstado, unidade, coleta, semRegras, blocos])
  return meses.map((m) => (
    <MesPagamento key={`${ano}-${m}-${versaoDados}-${versaoFech}`} ano={ano} mes={m} unidade={unidade} funcionarios={funcionarios} erroFunc={erroFunc}
      calendarios={calendarios} versaoDados={versaoDados} onColeta={onColeta} onSemRegras={onSemRegras} />
  ))
}

// Meses ('2026-10') da vigência da campanha; sem data final, os do período de pagamento da tela.
export function mesesDaCampanha({ inicio, fim }, ano, mesesPeriodo) {
  if (!inicio || !fim) return mesesPeriodo.map((m) => `${ano}-${String(m).padStart(2, '0')}`)
  const lista = []
  for (let [a, m] = inicio.split('-').map(Number); `${a}-${String(m).padStart(2, '0')}` <= fim; m === 12 ? (a += 1, m = 1) : m += 1) lista.push(`${a}-${String(m).padStart(2, '0')}`)
  return lista
}

// Resultado de um dos Blocos 1/2 da loja no período, com Meta atingida / Meta não atingida.
function ValorBloco({ v }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <b className="tabular-nums text-slate-900">{v == null ? '—' : pctTxt(v)}</b>
      <span className={`text-[10px] font-semibold px-1.5 py-px rounded border ${blocoAtingido(v) ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
        {v == null ? 'Sem resultado' : blocoAtingido(v) ? 'Meta atingida' : 'Meta não atingida'}
      </span>
    </span>
  )
}

// Aba Resultado: Blocos 1 e 2 de cada loja, só no período de pagamento inteiro (trimestre; usuário em 28/12/2026).
// Mesma leitura e mesma % que decidem o pagamento. lojas: [{ id, periodicidade, nome }]
function QuadroBlocos({ ano, mes, lojas, comBonus, versaoDados, versaoFech = 0 }) {
  // Período do cadastro (um só); campanha antiga sem ele pode ter mais de um: um quadro para cada.
  return [...new Set(lojas.map((x) => x.periodicidade))].map((per) => {
    const meses = mesesDoPeriodo(per, mes)
    const nomePer = { bimestral: 'bimestre', trimestral: 'trimestre', quadrimestral: 'quadrimestre', semestral: 'semestre' }[per]
    const periodo = per === 'anual' ? 'Ano inteiro' : nomePer ? `${Math.ceil(meses[0] / meses.length)}º ${nomePer}` : MESES[meses[0] - 1]?.label
    return (
      <div key={per} className={`${CARD} overflow-x-auto`}>
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              <th className={`${TH} text-left`}>Empresa</th>
              {[['b1', 'Bloco 1 - Corporativo'], ['b2', 'Bloco 2 - Departamental']].map(([k, rot]) => (
                <th key={k} className={`${TH} text-left`}>{rot} · {periodo} <BotaoInfo className="align-middle" titulo={rot} info={INFO_RESULTADO_BLOCOS[k]} /></th>
              ))}
            </tr>
          </thead>
          <tbody>
            {lojas.filter((x) => x.periodicidade === per).map((x) => (
              <LinhaBlocosLoja key={x.id} ano={ano} meses={meses} loja={x} comBonus={comBonus} versaoDados={versaoDados} versaoFech={versaoFech} />
            ))}
          </tbody>
        </table>
      </div>
    )
  })
}

function LinhaBlocosLoja({ ano, meses, loja, comBonus, versaoDados, versaoFech }) {
  const { id: campanhaId } = useContext(CampanhaCtx)
  const b = useBlocosDoPeriodo({ ano, meses, unidade: loja.id, campanhaId, versaoDados, versaoFech })
  const { hasPermission } = useAuth()
  const links = linksMatrizBlocos({ ano, meses, empresaErp: CAMPANHA.unidades.find((x) => x.id === loja.id)?.empresaErp })
  return (
    <tr className="border-b border-slate-100 last:border-0">
      <td className="p-2 font-semibold text-slate-700 whitespace-nowrap">{loja.nome}</td>
      {b.erro ? (
        <td colSpan={2} className="p-2 text-red-700">
          Não foi possível ler os Blocos 1 e 2: {b.erro}.{' '}
          <button type="button" onClick={b.tentar} className="ml-1 rounded-md border border-red-300 bg-white px-2 py-0.5 font-semibold hover:bg-red-50">Tentar de novo</button>
        </td>
      ) : [b.b1, b.b2].map((v, i) => (
        <td key={i} className="p-2">
          <span className="inline-flex items-center gap-2">
            {b.carregando ? <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" aria-label="Carregando" />
              : comBonus ? <ValorBloco v={v} /> : <b className="tabular-nums text-slate-900">{v == null ? '—' : pctTxt(v)}</b>}
            {hasPermission(links[i].perm) && (
              <a href={links[i].url} target="_blank" rel="noopener noreferrer"
                title={`Ver de onde vem o valor: ${links[i].rotulo} de ${loja.nome} (Matriz de KPIs, em outra aba)`}
                aria-label={`Ver o ${links[i].rotulo} de ${loja.nome} na Matriz de KPIs`}
                className="inline-flex h-5 w-5 items-center justify-center rounded text-blue-600 hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </span>
        </td>
      ))}
    </tr>
  )
}

const SEM_ESTADO = { coleta: {}, semRegras: {}, blocos: { carregando: true } }

// lojas: [{ id, regras, rotulo? }] — uma (empresa escolhida) ou várias ("Todas as empresas", com rotulo = sigla e
// nome, mostrados ao lado de cada função).
function AbaPagamento({ ano, mes, lojas, periodicidade, funcionarios, erroFunc, calendarios, versaoDados, versaoFech = 0,
  cargo: cargoP = '', onCargos = null, onPessoas = null, busca = '', nomeUnica = '', exportarPendente = false, onFimExportar = null }) {
  const buscaNorm = normNome(busca)
  const varias = lojas.length > 1
  const meses = mesesDoPeriodo(periodicidade, mes)
  const [estados, setEstados] = useState({}) // { [loja]: { coleta, semRegras, blocos } }
  const onEstado = useCallback((id, e) => setEstados((x) => ({ ...x, [id]: e })), [])
  const estadoDe = (id) => estados[id] || SEM_ESTADO
  const blocosOkDe = (id) => { const b = estadoDe(id).blocos; return !b.carregando && !b.erro }
  const nomeLoja = (x) => x.rotulo?.nome || 'esta empresa'

  const nomeMesN = (m) => MESES[m - 1]?.label
  const hoje = new Date()
  const emAberto = (m) => Number(ano) > hoje.getFullYear() || (Number(ano) === hoje.getFullYear() && m > hoje.getMonth() + 1)

  // Funções de cada loja na ordem em que aparecem; a loja entra na tabela quando todos os meses dela responderam.
  const titulosDe = (id) => [...new Set(meses.flatMap((m) => Object.keys(estadoDe(id).coleta[m] || {})))]
  const lojaPronta = (id) => meses.every((m) => { const c = estadoDe(id).coleta[m]; return c && Object.keys(c).length && Object.values(c).every(Boolean) })
  const funcoesDe = Object.fromEntries(lojas.map((x) => [x.id, linhasBonus(x.regras, x.id, CAMPANHA.unidades)]))
  const semFuncao = lojas.filter((x) => !funcoesDe[x.id].length && !titulosDe(x.id).length)
  const prontas = lojas.filter((x) => lojaPronta(x.id))
  const calculando = lojas.filter((x) => !prontas.includes(x) && !semFuncao.includes(x))

  // Colunas do Bloco 3: semanal = semanas do mês; quinzenal = semanas 1 e 2 | as demais; o resto = um mês por coluna.
  // Cargo de resultado mensal não tem valor por semana: entra inteiro na última coluna do mês.
  const colunas = ['semanal', 'quinzenal'].includes(periodicidade)
    ? (prontas.flatMap((x) => Object.values(estadoDe(x.id).coleta[meses[0]])).find((d) => d?.semanas?.length)?.semanas || []).flatMap((label, i, todasSem) => {
      const ultima = todasSem.length - 1
      if (periodicidade === 'semanal') return [{ k: `s${i}`, titulo: `Sem ${i + 1}`, sub: label, mes: meses[0], semanas: [i], fechaMes: i === ultima }]
      if (i > 1) return []
      const semanas = i === 0 ? [0, 1].filter((x) => x <= ultima) : todasSem.map((_, x) => x).slice(2)
      return [{ k: `qz${i}`, titulo: `${i + 1}ª quinzena`, sub: `semanas ${semanas[0] + 1} a ${semanas.at(-1) + 1}`, mes: meses[0], semanas, fechaMes: i === 1 }]
    })
    : meses.map((m) => ({ k: `m${m}`, titulo: nomeMesN(m), sub: emAberto(m) ? 'em aberto' : '', mes: m }))

  const TD = 'p-2 text-right whitespace-nowrap tabular-nums border-l border-slate-200'
  const VAZIO = <span className="text-slate-300">—</span>

  // Mesma organização do Resultado: um título por setor (Gerentes no final) e, em cada um, os cargos (nome da função no
  // Bônus-alvo) com as pessoas de todas as lojas. O seletor de Cargo já lista todos, mesmo com loja ainda calculando.
  const ehTrucks = lojas[0]?.id === 'TRUCKS'
  const itensSecoes = juntarPorCargo(prontas.flatMap((loja) => titulosDe(loja.id).map((t) => {
    const l = funcoesDe[loja.id].find((f) => f.nome === t)
    return { nome: t, loja, linhaBonus: l, cfg: l ? cfgQuadroDaLinha(loja.regras, loja.id, l.k) : { quadro: '' } }
  })))
  const cargosLojas = juntarPorCargo(lojas.flatMap((loja) => funcoesDe[loja.id].map((l) => ({ nome: l.nome, cfg: cfgQuadroDaLinha(loja.regras, loja.id, l.k) }))))
  const cargo = useCargoEscolhido(ehTrucks ? [] : gruposPorSetor(cargosLojas), cargoP, onCargos)
  // Quem participa hoje (já na abertura) + quem aparece em algum mês calculado (ex.: saiu no meio do período).
  usePessoasDaTela(ehTrucks ? [] : lojas.flatMap((loja) => {
    const u = CAMPANHA.unidades.find((x) => x.id === loja.id)
    const participantes = montarParticipantes(funcionarios, u, loja.regras, loja.id)
    const sigla = loja.rotulo?.sigla
    return [
      ...funcoesDe[loja.id].flatMap((l) => pessoasDaFuncao(l, participantes).map((p) => ({ nome: p.nome, cargo: l.nome, sigla }))),
      ...Object.values(estadoDe(loja.id).coleta).flatMap((porCargo) => Object.entries(porCargo).flatMap(([titulo, d]) => (d?.linhas || []).map((l) => ({ nome: l.nome, cargo: titulo, sigla })))),
    ]
  }), onPessoas)
  const itensCargo = cargo ? itensSecoes.filter((it) => it.nome === cargo) : itensSecoes
  const nColsPag = colunas.length + 4
  // Com busca: sem os títulos de setor; só quem bate com o nome.
  const secoesTela = ehTrucks ? itensCargo
    : gruposPorSetor(itensCargo).flatMap(({ setor, itens }) => [...(buscaNorm ? [] : [{ tipo: 'setor', setor }]), ...itens])
  // Valores de cada pessoa de um cargo: a mesma conta para a tabela e para o relatório em Excel.
  const linhasDoCargo = ({ nome: titulo, partes }) => partes.flatMap(({ loja }) => {
    const { coleta, semRegras, blocos } = estadoDe(loja.id)
    const blocosOk = blocosOkDe(loja.id)
    const semCalc = !!meses.map((m) => coleta[m][titulo]).find(Boolean)?.semCalculo
    // Pessoas de todos os meses do período (quem saiu/entrou aparece com "—" no mês em que não estava).
    const pessoas = new Map()
    for (const m of meses) for (const l of coleta[m][titulo]?.linhas || []) if (!pessoas.has(l.id)) pessoas.set(l.id, l.nome)
    return [...pessoas].map(([id, nome]) => {
      const vals = colunas.map((col) => {
        if (semCalc || semRegras[col.mes]) return null
        const l = (coleta[col.mes][titulo]?.linhas || []).find((x) => x.id === id)
        if (!l) return null
        if (!col.semanas) return l.total
        const soma = (idx) => idx.reduce((a, i) => a + (l.semanas[i] || 0), 0)
        const resto = col.fechaMes ? l.total - soma(l.semanas.map((_, i) => i)) : 0
        return soma(col.semanas) + (Math.abs(resto) > 0.005 ? resto : 0)
      })
      // Blocos 1 e 2: soma da parte de cada mês do período em que a pessoa estava.
      const doMes = meses.filter((m) => !semRegras[m]).map((m) => (coleta[m][titulo]?.linhas || []).find((x) => x.id === id)).filter(Boolean)
      // Só paga com o bloco da loja em 100% ou mais no período (tudo ou nada).
      const parteBloco = (k) => (!blocosOk || semCalc || !doMes.length ? null
        : blocoAtingido(blocos[k]) ? doMes.reduce((a2, l) => a2 + (l[k] || 0), 0) : 0)
      const b1 = parteBloco('b1')
      const b2 = parteBloco('b2')
      return { id, nome, loja, blocos, blocosOk, semCalc, vals, doMes, b1, b2, total: vals.reduce((a2, v) => a2 + (v || 0), 0) + (b1 || 0) + (b2 || 0) }
    })
  })

  // Relatório em Excel pedido na engrenagem do topo (que já conferiu os meses): sai quando o cálculo termina.
  const ctxCampanha = useContext(CampanhaCtx)
  const exportar = async () => {
    try {
      const nomeDaLoja = (x) => x.rotulo?.nome || nomeUnica
      // Sempre completo: a busca e o seletor de Cargo da tela não valem no relatório.
      const grupos = ehTrucks ? [{ setor: '', itens: itensSecoes }] : gruposPorSetor(itensSecoes)
      await baixarRelatorioPagamento({
        campanha: ctxCampanha.nome,
        periodo: meses.length > 1 ? `${nomeMesN(meses[0])} a ${nomeMesN(meses[meses.length - 1])} de ${ano}` : `${nomeMesN(meses[0])} de ${ano}`,
        empresas: lojas.map(nomeDaLoja),
        colunas: colunas.map((c) => (c.semanas ? `${c.titulo} (${c.sub})` : c.titulo)),
        linhas: grupos.flatMap(({ setor, itens }) => itens.flatMap((it) => linhasDoCargo(it).map((l) => ({ ...l, empresa: nomeDaLoja(l.loja), setor, cargo: it.nome })))),
      })
      onFimExportar?.()
    } catch (err) {
      onFimExportar?.(`Não foi possível exportar o relatório: ${err.message || err}`)
    }
  }
  const exportando = useRef(false)
  useEffect(() => {
    if (!exportarPendente) { exportando.current = false; return }
    if (exportando.current) return
    const comFalha = lojas.find((x) => estadoDe(x.id).blocos.erro)
    if (comFalha) { onFimExportar?.('Relatório não exportado: os Blocos 1 e 2 não foram lidos. Clique em Tentar de novo e exporte outra vez.'); return }
    if (calculando.length || lojas.some((x) => !blocosOkDe(x.id))) return // ainda calculando
    if (!prontas.length) { onFimExportar?.('Relatório não exportado: nenhum valor no período.'); return }
    exportando.current = true
    exportar()
  }) // sem lista: confere a cada resposta das lojas
  return (
    <div className="space-y-5">
      {/* Faixa "Pagamento trimestral · período / Valor acumulado…" retirada (28/12/2026, pedido do usuário). */}

      {/* Cálculo de cada loja, mês a mês do período (invisível) */}
      <div className="hidden" aria-hidden="true">
        {lojas.map((x) => (
          <CalculoPagamentoLoja key={x.id} ano={ano} meses={meses} unidade={x.id} funcionarios={funcionarios} erroFunc={erroFunc}
            calendarios={calendarios} versaoDados={versaoDados} versaoFech={versaoFech} onEstado={onEstado} />
        ))}
      </div>

      {lojas.map((x) => {
        const sem = meses.filter((m) => estadoDe(x.id).semRegras[m])
        return sem.length > 0 && (
          <p key={x.id} className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
            ⚠️ Sem regras salvas para {nomeLoja(x)} em <b>{sem.map(nomeMesN).join(', ')}</b> — {sem.length > 1 ? 'esses meses não pagam' : 'esse mês não paga'} até as regras serem criadas e salvas na aba Regras.
          </p>
        )
      })}
      {semFuncao.length > 0 && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
          Nenhum cargo no Bônus-alvo de <b>{semFuncao.map(nomeLoja).join(', ')}</b>. Cadastre os cargos na aba Regras.
        </p>
      )}
      {/* A % dos Blocos 1 e 2 de cada loja aparece na aba Resultado (QuadroBlocos); aqui, só o aviso de falha na leitura. */}
      {lojas.filter((x) => estadoDe(x.id).blocos.erro).map((x) => (
        <div key={x.id} className="flex flex-wrap items-center justify-between gap-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-3">
          <span>Não foi possível ler os Blocos 1 e 2{x.rotulo ? ` de ${x.rotulo.nome}` : ''}: {estadoDe(x.id).blocos.erro}. O <b>Total a pagar</b> só aparece depois dessa leitura.</span>
          <button type="button" onClick={estadoDe(x.id).blocos.tentar} className="rounded-md border border-red-300 bg-white px-2.5 py-1 font-semibold hover:bg-red-50">Tentar de novo</button>
        </div>
      ))}
      {calculando.length > 0 && (
        <div className={`${CARD} p-6 text-xs text-slate-500 flex items-center gap-2`}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Calculando os valores de {meses.map(nomeMesN).join(', ')}{varias ? ` — ${calculando.map((x) => x.rotulo?.sigla).join(', ')}` : ''}…
        </div>
      )}
      {/* Uma tabela só: cabeçalho único e uma seção por função do Bônus-alvo. */}
      {itensCargo.length > 0 && (
        <div className={CARD}>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed text-xs border-collapse">
              <colgroup>
                <col className="w-[24%]" />
                <col className="w-[11%]" /><col className="w-[11%]" />
                {colunas.map((c) => <col key={c.k} />)}
                <col className="w-[12%]" />
              </colgroup>
              <thead>
                <tr className="bg-slate-50 border-t border-slate-200">
                  <th rowSpan={2} className={`${TH} text-left align-bottom border-b border-slate-200`}>Cargo / Nome</th>
                  <th rowSpan={2} className={`${TH} text-right align-bottom border-l border-b border-slate-200`}>Bloco 1 - Corporativo <BotaoInfo className="align-middle" titulo="Bloco 1 - Corporativo" info={INFO_PAGAMENTO.bloco1} /></th>
                  <th rowSpan={2} className={`${TH} text-right align-bottom border-l border-b border-slate-200`}>Bloco 2 - Departamental <BotaoInfo className="align-middle" titulo="Bloco 2 - Departamental" info={INFO_PAGAMENTO.bloco2} /></th>
                  <th colSpan={colunas.length} className={`${TH} text-center border-l border-slate-200`}>Bloco 3 - Serviços <BotaoInfo className="ml-1 align-middle" titulo="Bloco 3 - Serviços" info={INFO_PAGAMENTO.bloco3} /></th>
                  <th rowSpan={2} className={`${TH} text-right align-bottom border-l border-b border-slate-200`}>Total a pagar <BotaoInfo className="align-middle" titulo="Total a pagar" info={INFO_PAGAMENTO.total} /></th>
                </tr>
                <tr className="bg-slate-50 border-b border-slate-200">
                  {colunas.map((c) => (
                    <th key={c.k} className={`${TH} text-right border-l border-slate-200`}>
                      {c.titulo}
                      {c.sub && <span className="block text-[9px] font-medium normal-case tracking-normal text-slate-400">{c.sub}</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              {secoesTela.map((item) => {
                if (item.tipo === 'setor') return <LinhaSetor key={`setor-${item.setor}`} setor={item.setor} colSpan={nColsPag} />
                const { nome: titulo, partes } = item
                const nCols = nColsPag
                // Uma linha por pessoa de cada loja, com os valores e os Blocos 1 e 2 da loja dela.
                const linhasCargo = linhasDoCargo(item).filter(({ nome }) => !buscaNorm || normNome(nome) === buscaNorm)
                if (buscaNorm && !linhasCargo.length) return null
                const secoesCargo = partes.map(({ loja }) => meses.map((m) => estadoDe(loja.id).coleta[m][titulo]).find(Boolean)).filter(Boolean)
                const comRegra = partes.filter((x) => x.linhaBonus)
                return (
                  <tbody key={item.chave}>
                    <LinhaSecao titulo={titulo} cor={secoesCargo[0]?.cor} colSpan={nCols}>
                      {secoesCargo.length > 0 && secoesCargo.every((x) => x.semCalculo) && <span className="text-[10px] font-semibold text-slate-500">· sem quadro do Bloco 3</span>}
                      {/* Ver regra da função (mesmas regras do mês selecionado usadas na Apuração/Resultado). */}
                      {comRegra.length > 0 && (
                        <LinkRegraFuncao titulo={titulo} ano={ano} mes={mes} opcoes={comRegra.map(({ loja, linhaBonus }) => ({ unidade: loja.id, sigla: loja.rotulo?.sigla, chaveBonus: linhaBonus.k,
                          regras: loja.regras, faixas: faixasDe(loja.regras, loja.id) || [], pesoB3: Number(loja.regras.pesosBlocos?.individual) || 0 }))} />
                      )}
                    </LinhaSecao>
                    {!linhasCargo.length ? (
                      <tr><td colSpan={nCols} className="px-2 py-2 text-xs text-slate-500">Ninguém neste cargo no período.</td></tr>
                    ) : linhasCargo.map(({ id, nome, loja, blocos, blocosOk, semCalc, vals, doMes, b1, b2, total }) => {
                      const dicaBloco = (k) => (b1 == null ? undefined
                        : !blocoAtingido(blocos[k]) ? 'A loja não chegou a 100% neste bloco no período'
                          : !doMes.some((l) => l[k] > 0) ? 'Sem valor: em nenhum mês do período a pessoa cumpriu o atingimento mínimo (ou está com “Mês zerado” ou sem bônus-alvo)'
                            : 'Parte da Meta dos meses em que a pessoa cumpriu o atingimento mínimo do mês')
                      return (
                        <tr key={`${loja.id}-${id}`} className="border-b border-slate-100">
                          <td className="p-2 font-medium text-slate-800" title={nome}>
                            <span className="flex items-center gap-2"><span className="truncate">{nome}</span> <SiglaLoja loja={loja.rotulo} /></span>
                          </td>
                          <td className={`${TD} ${b1 > 0 ? 'text-slate-900 font-semibold' : 'text-slate-400'}`} title={dicaBloco('b1')}>{b1 == null ? VAZIO : moedaBR(b1)}</td>
                          <td className={`${TD} ${b2 > 0 ? 'text-slate-900 font-semibold' : 'text-slate-400'}`} title={dicaBloco('b2')}>{b2 == null ? VAZIO : moedaBR(b2)}</td>
                          {vals.map((v, i) => (
                            <td key={colunas[i].k} className={`${TD} ${v > 0 ? 'text-slate-900 font-semibold' : 'text-slate-400'}`}>
                              {v == null ? VAZIO : moedaBR(v)}
                            </td>
                          ))}
                          <td className={`${TD} font-bold ${COR_TOTAL.real} ${total > 0 ? 'text-emerald-700' : 'text-slate-500'}`}>{semCalc || !blocosOk ? VAZIO : moedaBR(total)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                )
              })}
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

// Faixas de pagamento e regras da empresa selecionada + modo da tabela: 'apuracao' (Contrib. e
// Faixa por semana) ou 'resultado' (Cálculo e Valor bônus por semana).
const FaixasCtx = createContext({ faixas: [], regras: null, unidade: null, modo: 'apuracao' })

// Bônus-alvo (aba Regras) de uma linha do quadro Bônus-alvo, já com as travas: Meta travada = sem
// bônus; Supermeta travada = Supermeta sem valor. Sem linha (função sem bônus na empresa) = 0.
function bonusAlvoDe(regras, unidade, chave) {
  const l = linhasBonus(regras, unidade, CAMPANHA.unidades).find((x) => x.k === chave)
  if (!l) return { meta: 0, supermeta: 0 }
  const travas = regras.bonusBloqueado?.[unidade] || {}
  const metaTravada = !!travas[`${chave}:meta`] || travas[chave] === true
  const superTravada = metaTravada || !!travas[`${chave}:super`]
  const meta = Number(lerCaminho(regras, l.meta)) || 0
  const sv = lerCaminho(regras, l.supermeta)
  const supermeta = Number(sv) || 0 // só o valor digitado (não preenche mais 120% da Meta sozinho)
  return { meta: metaTravada ? 0 : meta, supermeta: superTravada ? 0 : supermeta }
}

// Faixa em que o valor cai: a de maior "Atingimento ≥" que o valor alcança; o limite superior é o
// início da faixa seguinte (mesma leitura da tabela Faixas de pagamento da aba Regras).
function faixaDoValor(v, faixas) {
  if (v == null || !faixas.length) return null
  const ord = [...faixas].sort((a, b) => a.min - b.min)
  let i = -1
  ord.forEach((f, k) => { if (v >= f.min) i = k })
  if (i < 0) return { abaixo: true, min: ord[0].min }
  return { ...ord[i], max: ord[i + 1]?.min ?? null }
}

// ======================================================================================
// Funções da Apuração — valores do quadro do Bloco 3 - Serviços (Matriz de KPIs) escolhido em cada função
// do Bônus-alvo. Contribuição da semana = linha Total do quadro (soma peso × atingimento).
// ======================================================================================

// Peso da semana na unidade: dias úteis da semana ÷ dias úteis do mês (calendário da empresa).
function fracaoSemana(campanha, unidade, s) {
  const pt = pesoTotal(campanha, unidade)
  return pt ? pesoSemana(s, unidade) / pt : 0
}
const dentro = (r, s) => r.data >= s.inicio && r.data <= s.fim

const div = (a, b) => (b ? a / b : null)

// Botões de loja no topo dos pop-ups de um cargo que junta várias lojas ("Todas as empresas").
function EscolhaLoja({ opcoes, atual, onEscolher }) {
  if (!opcoes || opcoes.length < 2) return null
  return (
    <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Loja">
      {opcoes.map((o, i) => (
        <button key={o.unidade} type="button" aria-pressed={o === atual} onClick={() => onEscolher(i)}
          className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${o === atual ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}>{o.sigla}</button>
      ))}
    </div>
  )
}

// Sigla da loja ao lado do nome do funcionário ("Todas as empresas"); cadeado = mês fechado nela.
function SiglaLoja({ loja }) {
  if (!loja) return null
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded border border-blue-200 bg-blue-50 px-1.5 py-px text-[10px] font-semibold text-blue-700" title={loja.nome}>
      {loja.sigla}{loja.fechado && <Lock className="h-3 w-3" aria-label="Mês conferido: valores congelados" />}
    </span>
  )
}

// Botão (ícone de documento) que abre um pop-up só de leitura com o Bloco 3 - Serviços da Matriz
// KPIs — de onde vêm os valores das tabelas —, na visão Semanal do ano/mês escolhidos na Campanha.
// pessoas: nomes do bloco na Campanha (só da empresa selecionada) — o seletor do pop-up lista só esses.
// opcoes (cargo com várias lojas juntas): [{ unidade, sigla, matrizB3, pessoas }] → botões para escolher a loja.
function LinkBloco3({ opcoes = null, ...props }) {
  const ctx = useContext(FaixasCtx)
  const { ano, mes, modo } = ctx
  const [escolhida, setEscolhida] = useState(0)
  const op = opcoes ? opcoes[escolhida] || opcoes[0] : props
  const { matrizB3, pessoas } = op
  const unidade = op.unidade || ctx.unidade
  const { hasActionOrDefault } = useAuth()
  const podeVer = hasActionOrDefault(modo === 'resultado' ? 'bi/campanha/resultado' : 'bi/campanha/apuracao', 'ver_matriz')
  const empresaErp = CAMPANHA.unidades.find((u) => u.id === unidade)?.empresaErp || null
  // Quadro da Matriz deste bloco: "Bloco 3 - Serviços › Consultor de Serviços" → "CONSULTOR DE SERVIÇOS".
  const quadro = String(matrizB3 || '').split('› ')[1]?.toUpperCase() || null
  const [aberto, setAberto] = useState(false)
  useEffect(() => {
    if (!aberto) return undefined
    const esc = (e) => { if (e.key === 'Escape') setAberto(false) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [aberto])
  if (!podeVer) return null
  return (
    <>
      <button type="button" onClick={() => setAberto(true)}
        title="Ver o Bloco 3 - Serviços (Matriz de KPIs)" aria-label="Ver o Bloco 3 - Serviços (Matriz de KPIs)"
        className="h-4 w-4 inline-flex items-center justify-center rounded text-blue-600 hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
        <FileText className="h-3.5 w-3.5" />
      </button>
      {aberto && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setAberto(false) }}>
          <div role="dialog" aria-modal="true" aria-label="Bloco 3 - Serviços"
            className="w-full max-w-[96vw] h-[92vh] flex flex-col rounded-xl bg-slate-50 shadow-2xl normal-case tracking-normal text-left font-normal">
            <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-200 bg-white rounded-t-xl">
              <div>
                <p className="text-sm font-bold text-slate-900 flex items-center gap-2"><FileText className="h-4 w-4 text-blue-600" /> Bloco 3 - Serviços · Matriz de KPIs</p>
                <p className="text-[11px] text-slate-500">Somente visualização — {MESES[Number(mes) - 1]?.label}/{ano}</p>
                <EscolhaLoja opcoes={opcoes} atual={op} onEscolher={setEscolhida} />
              </div>
              <button type="button" onClick={() => setAberto(false)} aria-label="Fechar"
                className="h-8 w-8 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-5">
              <Bloco3ServicosVisualizacao key={unidade} ano={Number(ano)} mes={Number(mes)} quadro={quadro} pessoas={pessoas} empresa={empresaErp} />
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}

// Botão "Ver regra" (ao lado do 📄 Bloco 3, na linha-título de cada função): pop-up só de leitura com a
// regra do cargo — de onde vêm os valores, apuração, forma de pagamento, bônus-alvo, atingimento mínimo e
// faixas. Lê as mesmas regras do cálculo (no mês fechado, as do fechamento).
// Fora da Apuração/Resultado (ex.: aba Pagamento) as regras vêm por parâmetro (sem FaixasCtx).
// opcoes (cargo com várias lojas juntas): [{ unidade, sigla, chaveBonus, pesoB3, regras, faixas }] → botões para escolher a loja.
function LinkRegraFuncao({ opcoes = null, ...props }) {
  const [escolhida, setEscolhida] = useState(0)
  const op = opcoes ? opcoes[escolhida] || opcoes[0] : null
  const { titulo, chaveBonus, pesoB3, regras: regrasP = null, unidade: unidadeP = null, faixas: faixasP = null, ano: anoP = null, mes: mesP = null } = { ...props, ...op }
  const ctx = useContext(FaixasCtx)
  const regras = regrasP || ctx.regras
  const unidade = unidadeP || ctx.unidade
  const faixas = faixasP || ctx.faixas
  const ano = anoP || ctx.ano
  const mes = mesP || ctx.mes
  const [aberto, setAberto] = useState(false)
  useEffect(() => {
    if (!aberto) return undefined
    const esc = (e) => { if (e.key === 'Escape') setAberto(false) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [aberto])
  if (!chaveBonus || !regras) return null
  const cfg = cfgQuadroDaLinha(regras, unidade, chaveBonus)
  const alvo = bonusAlvoDe(regras, unidade, chaveBonus)
  const nSem = semanasMatrizDoMes(ano, mes).length || 1
  const nomeUnidade = (id) => CAMPANHA.unidades.find((x) => x.id === id)?.nome || id
  const origem = !cfg.quadro ? 'Sem quadro do Bloco 3 (sem cálculo)'
    : `Bloco 3 - Serviços › ${nomeProprio(cfg.quadro)}${cfg.individual ? ' · individual (pelo nome de cada pessoa)' : ''}`
  const empresas = (cfg.empresas || []).length > 1 ? cfg.empresas.map(nomeUnidade).join(' + ') : null
  const minimo = regras?.regrasChave?.atingimentoMinimo
  const formaPag = PERIODICIDADES.find((x) => x.v === periodicidadeDe(regras))?.label || 'Mensal'
  const parteB3 = pesoB3 ?? 0
  const Item = ({ rotulo, children }) => (
    <div className="flex items-baseline justify-between gap-3 border-t border-slate-100 py-1.5 first:border-t-0">
      <span className="text-slate-500">{rotulo}</span>
      <span className="text-right font-medium text-slate-800">{children}</span>
    </div>
  )
  return (
    <>
      <button type="button" onClick={() => setAberto(true)} title={`Ver a regra de ${titulo}`} aria-label={`Ver a regra de ${titulo}`}
        className="inline-flex items-center gap-1 rounded px-1 text-[10px] font-semibold text-blue-600 hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
        <BookOpen className="h-3.5 w-3.5" /> Ver regra
      </button>
      {aberto && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setAberto(false) }}>
          <div role="dialog" aria-modal="true" aria-label={`Regra de ${titulo}`}
            className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-xl bg-white shadow-2xl normal-case tracking-normal text-left font-normal">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3">
              <div>
                <p className="text-sm font-bold text-slate-900 flex items-center gap-2"><BookOpen className="h-4 w-4 text-blue-600" /> Regra — {titulo}</p>
                <p className="text-[11px] text-slate-500">{nomeUnidade(unidade)} · {MESES[Number(mes) - 1]?.label}/{ano} · somente visualização</p>
                <EscolhaLoja opcoes={opcoes} atual={op} onEscolher={setEscolhida} />
              </div>
              <button type="button" onClick={() => setAberto(false)} aria-label="Fechar" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-4 w-4" /></button>
            </div>
            <div className="overflow-y-auto px-5 py-4 space-y-4 text-xs">
              <div>
                <Item rotulo="Valores vêm de">{origem}</Item>
                {empresas && <Item rotulo="Empresas do resultado">soma de {empresas}</Item>}
                <Item rotulo="Apuração">{cfg.mensal ? 'Mensal (sem valor semanal)' : `Semanal (${nSem} semanas no mês)`}</Item>
                <Item rotulo="Período da campanha">{formaPag}</Item>
                <Item rotulo="Bônus-alvo do mês">Meta {moedaBR(alvo.meta)}{alvo.supermeta ? ` · Supermeta ${moedaBR(alvo.supermeta)}` : ''}</Item>
                {parteB3 !== 1 && <Item rotulo="Parte do Bloco 3">{pctTxt(parteB3)} = {moedaBR(alvo.meta * parteB3)} (Meta)</Item>}
                {!cfg.mensal && <Item rotulo="Base por semana (Meta)">{moedaBR((alvo.meta * parteB3) / nSem)}</Item>}
                <Item rotulo="Atingimento mínimo do mês">{minimo?.ativo ? `${pctTxt(Number(minimo.valor) || 0)} (abaixo disso, não libera)` : 'não se aplica'}</Item>
              </div>
              {/* Blocos 1 e 2: parte da Meta, tudo ou nada pelo resultado da loja no período de pagamento. */}
              {parteB3 !== 1 && (
                <div>
                  <p className="font-semibold text-slate-700 mb-1">Blocos 1 e 2</p>
                  {[['companhia', 'Bloco 1 - Corporativo'], ['departamento', 'Bloco 2 - Departamental']].map(([k, rot]) => {
                    const peso = Number(regras?.pesosBlocos?.[k]) || 0
                    return (
                      <Item key={k} rotulo={rot}>
                        {pctTxt(peso)} da Meta = {moedaBR(alvo.meta * peso)}
                        <span className="block text-[10px] font-normal text-slate-400">
                          paga inteiro se a loja fizer 100% ou mais no período; abaixo disso, não paga
                        </span>
                      </Item>
                    )
                  })}
                </div>
              )}
              <div>
                <p className="font-semibold text-slate-700 mb-1">Faixas de pagamento{parteB3 !== 1 ? ' (Bloco 3)' : ''}</p>
                {faixas?.length ? (
                  <table className="w-full">
                    <thead><tr className="text-[10px] uppercase tracking-wide text-slate-500">
                      <th className="text-left py-1">Atingimento</th><th className="text-right py-1">% pago</th><th className="text-right py-1">Sobre</th>
                    </tr></thead>
                    <tbody>
                      <tr className="border-t border-slate-100 text-slate-400"><td className="py-1">abaixo de {pctTxt(faixas[0].min)}</td><td className="text-right">0,00%</td><td className="text-right">—</td></tr>
                      {faixas.map((fx, i) => {
                        const prox = faixas[i + 1]
                        return (
                          <tr key={fx.id || i} className="border-t border-slate-100">
                            <td className="py-1">{prox ? `${pctTxt(fx.min)} a < ${pctTxt(prox.min)}` : `≥ ${pctTxt(fx.min)}`}</td>
                            <td className="text-right tabular-nums">{pctTxt(fx.paga)}</td>
                            <td className="text-right">{fx.base === 'supermeta' ? 'Supermeta' : 'Meta'}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                ) : <p className="text-slate-400">Nenhuma faixa cadastrada — sem pagamento.</p>}
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}

// % sem casas decimais quando inteiro (80%, 120%) — rótulo curto das faixas na Apuração.
const pctCurto = (v) => { const p = Math.round((Number(v) || 0) * 10000) / 100; return `${p.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%` }

// Atingimento do Bloco 3 = soma peso × atingimento dos indicadores (null se faltar algum).
const atingimentoB3 = (itens) => (itens.some((it) => it.atingimento == null) ? null : itens.reduce((a, it) => a + it.peso * it.atingimento, 0))

// Atingimento e contribuição de cada semana de uma linha (pessoa).
function celulasDaLinha(p, pesoB3) {
  return p.semanas.map((w) => {
    // Bloco Consultores: a contribuição já vem pronta da Matriz de KPIs (linha Total
    // do quadro), sem multiplicar por peso do bloco/semana de novo.
    if (Object.prototype.hasOwnProperty.call(w, 'contribDireta')) {
      return { ating: w.contribDireta, contrib: w.contribDireta }
    }
    // Demais cargos: contribuição da semana = soma peso × atingimento dos indicadores (mesma escala
    // da linha Total da Matriz de KPIs), comparável direto com as Faixas de pagamento.
    const ating = atingimentoB3(w.itens)
    // Semana sem dia útil não conta.
    if (!w.fr) return { ating, contrib: null, semDiaUtil: true }
    return { ating, contrib: ating }
  })
}

// Total do mês de uma linha: Consultores = valor mensal da Matriz de KPIs; demais = média das semanas
// ponderada pelos dias úteis (mesma escala das semanas). parcial = alguma semana sem dados.
function totalDaLinha(p, cels) {
  if (Object.prototype.hasOwnProperty.call(p, 'totalDireto')) return { total: p.totalDireto, parcial: p.totalDireto == null }
  let soma = 0, pesos = 0, parcial = false
  cels.forEach((c, i) => {
    if (c.semDiaUtil) return
    if (c.contrib == null) { parcial = true; return }
    const fr = p.semanas[i].fr || 0
    soma += c.contrib * fr
    pesos += fr
  })
  return { total: pesos ? soma / pesos : null, parcial }
}

const moedaBR = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

// Botão ⓘ do Resultado: abre o passo a passo do cálculo da semana. O quadro usa posição fixa (na
// tela), para não ser cortado pela rolagem horizontal da tabela. Fecha ao clicar fora, Esc ou rolar.
function InfoCalculo({ titulo, children }) {
  const [pos, setPos] = useState(null) // null = fechado
  const btn = useRef(null)
  const quadro = useRef(null)
  useEffect(() => {
    if (!pos) return undefined
    const fora = (e) => {
      if (quadro.current?.contains(e.target) || btn.current?.contains(e.target)) return
      setPos(null)
    }
    const fechar = () => setPos(null)
    const esc = (e) => { if (e.key === 'Escape') setPos(null) }
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    window.addEventListener('scroll', fechar, true)
    window.addEventListener('resize', fechar)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', esc)
      window.removeEventListener('scroll', fechar, true)
      window.removeEventListener('resize', fechar)
    }
  }, [pos])
  const abrir = () => {
    if (pos) { setPos(null); return }
    const r = btn.current.getBoundingClientRect()
    const largura = 300
    const left = Math.max(8, Math.min(r.left, window.innerWidth - largura - 8))
    const abaixo = r.bottom + 260 < window.innerHeight
    setPos(abaixo ? { left, top: r.bottom + 6 } : { left, bottom: window.innerHeight - r.top + 6 })
  }
  return (
    <>
      <button ref={btn} type="button" onClick={abrir} aria-expanded={!!pos} aria-label={`Como foi calculado: ${titulo}`}
        className="h-4 w-4 shrink-0 inline-flex items-center justify-center rounded-full text-blue-600 hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
        <InfoIcon className="h-3.5 w-3.5" />
      </button>
      {pos && (
        <div ref={quadro} role="dialog" aria-label={titulo} style={{ position: 'fixed', width: 300, ...pos }}
          className="z-50 rounded-lg border border-slate-200 bg-white shadow-lg p-3 text-xs leading-relaxed text-slate-600 text-left whitespace-normal font-normal">
          <p className="text-[12px] font-bold text-slate-800 mb-1.5">{titulo}</p>
          {children}
        </div>
      )}
    </>
  )
}

// Linha "rótulo ........ valor" do quadro de cálculo.
function LinhaCalc({ rotulo, valor, destaque = false }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-0.5 ${destaque ? 'border-t border-slate-200 mt-1 pt-1.5 font-bold text-slate-900' : ''}`}>
      <span className={destaque ? '' : 'text-slate-500'}>{rotulo}</span>
      <span className="tabular-nums text-right">{valor}</span>
    </div>
  )
}

// Bônus de uma pessoa no mês, semana a semana (usado pelo Resultado e pelo Pagamento):
// contribuição da semana → faixa → % aplicado × bônus-alvo da semana do Bloco 3 (Meta ou Supermeta
// × % do Bloco 3 na divisão do bônus ÷ nº de semanas). Regra-chave de atingimento mínimo do mês (bloqueio) e "Mês zerado" (alerta) zeram tudo.
function bonusDaLinha(p, { pesoB3, faixas, regras, unidade, chaveBonus, nSem }) {
  const alvo = bonusAlvoDe(regras, p.unidadeBonus ? 'TRUCKS' : unidade, p.chaveBonus || chaveBonus)
  const cels = celulasDaLinha(p, pesoB3)
  // Apuração só mensal (Garantias): faixa pelo Total do mês e bônus do mês inteiro (sem ÷ semanas).
  if (p.mensal) {
    const ating = totalDaLinha(p, cels).total
    const bloqueio = bloqueioAtingimentoMinimo(regras, ating)
    const fx = ating == null ? null : faixaDoValor(ating, faixas)
    let mes = { fx, valor: 0 }
    if (fx && !fx.abaixo && !p.alerta && !bloqueio) {
      const mensal = fx.base === 'supermeta' ? alvo.supermeta : alvo.meta
      const parteB3 = mensal * (pesoB3 || 0)
      mes = { fx, mensal, parteB3, base: parteB3, valor: parteB3 * (fx.paga || 0) }
    }
    return { cels, bloqueio, calc: cels.map(() => ({ fx: null, valor: 0 })), mes, total: mes.valor }
  }
  const bloqueio = bloqueioAtingimentoMinimo(regras, totalDaLinha(p, cels).total)
  const calc = cels.map((c) => {
    const fx = c.semDiaUtil ? null : faixaDoValor(c.contrib, faixas)
    if (!fx || fx.abaixo || p.alerta || bloqueio) return { fx, valor: 0 }
    const mensal = fx.base === 'supermeta' ? alvo.supermeta : alvo.meta
    const parteB3 = mensal * (pesoB3 || 0) // parte do bônus do Bloco 3 (divisão em Bônus-alvo)
    const base = parteB3 / (nSem || 1)
    return { fx, mensal, parteB3, base, valor: base * (fx.paga || 0) }
  })
  return { cels, bloqueio, calc, total: calc.reduce((a, c) => a + c.valor, 0) }
}

// Modo "coleta" (aba Pagamento): não desenha nada — calcula o bônus de cada pessoa do bloco no mês
// e entrega para a aba Pagamento (ctx.onColeta). null = ainda carregando.
function ColetaBonus({ titulo, cor, campanha, linhas, carregando, pesoB3, faixas, regras, unidade, chaveBonus, onColeta }) {
  const nSem = campanha.semanas.length || 1
  const dados = carregando ? null : {
    cor,
    semanas: campanha.semanas.map((sm) => sm.label),
    linhas: linhas.map((p) => {
      const r = bonusDaLinha(p, { pesoB3, faixas, regras, unidade, chaveBonus, nSem })
      // Blocos 1 e 2: parte da Meta do mês (sem faixas); quem não liberou o bônus do mês perde também esta
      // parte. Se a loja atingiu ou não cada bloco é conferido no Pagamento, pelo período inteiro.
      const meta = r.bloqueio || p.alerta ? 0 : bonusAlvoDe(regras, p.unidadeBonus ? 'TRUCKS' : unidade, p.chaveBonus || chaveBonus).meta
      const b1 = meta * (Number(regras?.pesosBlocos?.companhia) || 0)
      const b2 = meta * (Number(regras?.pesosBlocos?.departamento) || 0)
      return { id: p.id, nome: p.nome, semanas: r.calc.map((c) => c.valor), total: r.total, b1, b2 }
    }),
  }
  const chave = JSON.stringify(dados)
  // Entrega os valores do bloco para a aba Pagamento.
  useEffect(() => { onColeta?.(titulo, dados) }, [chave]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

// ======================================================================================
// Tabela única (Apuração e Resultado): um cabeçalho só e, para cada função do Bônus-alvo, um <tbody>
// com a linha-título da função e as pessoas dela. Cada bloco (Consultores, Mecânicos…) desenha só o
// seu <tbody>; quem monta o <table> e o cabeçalho é a AbaApuracao.
// ======================================================================================

// Nº de colunas de dados por semana em cada modo (Apuração: Contrib. + Faixa; Resultado: valor).
// 'completo' (aba Resultado unificada): Contrib. + Faixa + Bônus por semana.
const colsPorSemana = (modo) => (modo === 'resultado' ? 1 : modo === 'completo' ? 3 : 2)
// Colunas fixas além das semanas: Função/Nome, Total mês, (Bônus mês no 'completo') e Situação.
const colsFixas = (modo) => (modo === 'completo' ? 4 : 3)

// Coluna "Situação bônus" (depois do Total): bloqueada quando a regra-chave de atingimento mínimo do
// mês bloqueia. Resultado diz Liberado / Não liberado. No atingimento diz Meta atingida /
// Meta não atingida (usuário, 28/12/2026); a dica diz se o mês está aberto (valor parcial) ou fechado.
function CelulaSituacao({ bloqueio, atingimento = false, mesFechado = false }) {
  const [ok, nao, dica] = !atingimento ? ['Liberado', 'Não liberado', 'Bônus liberado']
    : mesFechado ? ['Meta atingida', 'Meta não atingida', 'Mês conferido: atingimento mínimo alcançado']
      : ['Meta atingida', 'Meta não atingida', 'Mês em aberto: atingimento até agora acima do mínimo']
  return (
    <td className="p-2 text-center border-l border-slate-200" title={bloqueio || dica}>
      {bloqueio
        ? <span className="text-[10px] font-semibold px-1.5 py-px rounded border bg-amber-50 text-amber-700 border-amber-200">{nao}</span>
        : <span className="text-[10px] font-semibold px-1.5 py-px rounded border bg-emerald-50 text-emerald-700 border-emerald-200">{ok}</span>}
    </td>
  )
}

// Linha-título de uma função dentro da tabela única.
function LinhaSecao({ titulo, cor, colSpan, children }) {
  return (
    <tr className="bg-slate-100/80 border-y border-slate-200">
      <td colSpan={colSpan} className="px-2 py-1.5">
        <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-800">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: cor }} /> {titulo}
          {children}
        </span>
      </td>
    </tr>
  )
}

// Cabeçalho da tabela única (Apuração ou Resultado).
function CabecalhoTabela({ modo, semanas, pesoB3 }) {
  const ehResultado = modo === 'resultado'
  const completo = modo === 'completo'
  return (
    <>
      <colgroup>
        <col className={ehResultado ? 'w-[24%]' : completo ? 'w-[15%]' : 'w-[19%]'} />
        {semanas.map((s) => (ehResultado
          ? <col key={s.id} />
          : completo
            ? <React.Fragment key={s.id}><col className="w-[5%]" /><col /><col className="w-[7%]" /></React.Fragment>
            : <React.Fragment key={s.id}><col className="w-[6%]" /><col /></React.Fragment>))}
        <col className={ehResultado ? 'w-[11%]' : completo ? 'w-[6%]' : 'w-[7%]'} />
        {completo && <col className="w-[8%]" />}
        <col className={completo ? 'w-[7%]' : 'w-[8%]'} />
      </colgroup>
      <thead>
        <tr className="bg-slate-50 border-t border-slate-200">
          <th rowSpan={ehResultado ? 2 : 3} className={`${TH} text-left align-bottom border-b border-slate-200`}>Cargo / Nome</th>
          <th colSpan={semanas.length * colsPorSemana(modo)} className={`${TH} text-center border-l border-slate-200`}>
            Bloco 3 - Serviços{pesoB3 == null ? '' : ` (${pctTxt(pesoB3)})`} — {ehResultado ? 'bônus por semana' : completo ? 'contribuição e bônus por semana' : 'contribuição por semana'}
            <BotaoInfo className="ml-1 align-middle" titulo={ehResultado ? 'Bônus por semana' : 'Contribuição por semana'} info={ehResultado ? INFO_RESULTADO.bonus : INFO_RESULTADO.contribuicao} />
          </th>
          <th rowSpan={ehResultado ? 2 : 3} className={`${TH} text-right align-bottom border-l border-b border-slate-200`}>Total mês <BotaoInfo className="align-middle" titulo="Total mês" info={INFO_RESULTADO.total} /></th>
          {completo && <th rowSpan={3} className={`${TH} text-right align-bottom border-l border-b border-slate-200`} title="Soma do bônus das semanas (ou bônus do mês, na apuração mensal)"><span>Bônus mês</span> <BotaoInfo className="align-middle" titulo="Bônus da semana e do mês" info={INFO_RESULTADO.bonus} /></th>}
          <th rowSpan={ehResultado ? 2 : 3} className={`${TH} text-center align-bottom border-l border-b border-slate-200`}>Situação bônus</th>
        </tr>
        <tr className={`bg-slate-50 ${ehResultado ? 'border-b border-slate-200' : ''}`}>
          {semanas.map((s, i) => (
            <th key={s.id} colSpan={colsPorSemana(modo)} className={`${TH} ${ehResultado ? 'text-right' : 'text-center'} border-l border-slate-200`} title={s.label}>
              Sem {i + 1}
              <span className="block text-[9px] font-medium normal-case tracking-normal text-slate-400">{s.label}</span>
            </th>
          ))}
        </tr>
        {!ehResultado && (
          <tr className="bg-slate-50 border-b border-slate-200">
            {semanas.map((s) => (
              <React.Fragment key={s.id}>
                <th className={`${TH} text-right border-l border-slate-200`} title="Contribuição">Contrib.</th>
                <th className={`${TH} text-center`} title="Faixa de pagamento (aba Regras) em que o valor da semana se encaixa">Faixa</th>
                {completo && <th className={`${TH} text-right`} title="Valor do bônus da semana (ⓘ = cálculo)">Bônus</th>}
              </React.Fragment>
            ))}
          </tr>
        )}
      </thead>
    </>
  )
}

// Função do Bônus-alvo ainda SEM Bloco 3 (grupos criados em "Adicionar cargo", Box Express,
// Programação): aparece com as pessoas e "—". No Pagamento (modo coleta) entra com valores vazios.
function SecaoSemCalculo({ titulo, pessoas: todasPessoas, campanha }) {
  const { modo, onColeta, busca, cargo, loja } = useContext(FaixasCtx)
  const cor = '#94a3b8'
  const dados = { cor, semCalculo: true, semanas: [], linhas: (todasPessoas || []).map((p) => ({ id: p.id, nome: p.nome, semanas: [], total: 0, b1: 0, b2: 0 })) }
  const chave = JSON.stringify(dados)
  useEffect(() => { if (modo === 'coleta') onColeta?.(titulo, dados) }, [chave, modo]) // eslint-disable-line react-hooks/exhaustive-deps
  if (modo === 'coleta') return null
  if (cargo && titulo !== cargo) return null // seletor de Cargo
  const pessoas = busca ? (todasPessoas || []).filter((p) => normNome(p.nome) === busca) : todasPessoas
  if (busca && !(pessoas || []).length) return null
  const semanas = campanha.semanas
  const nDados = semanas.length * colsPorSemana(modo)
  const nCols = nDados + colsFixas(modo)
  const VAZIO = <span className="text-slate-300">—</span>
  return (
    <tbody>
      {!loja && (
        <LinhaSecao titulo={titulo} cor={cor} colSpan={nCols}>
          <span className="text-[10px] font-semibold text-slate-500">· sem quadro do Bloco 3 (escolha em Regras › Bônus-alvo › Cargos)</span>
        </LinhaSecao>
      )}
      {!(pessoas || []).length ? (
        <tr><td colSpan={nCols} className="px-2 py-2 text-xs text-slate-500">Nenhuma pessoa “1 - Trabalhando” ou “9 - Férias” nos cargos vinculados.</td></tr>
      ) : pessoas.map((p) => (
        <tr key={p.id} className="border-b border-slate-100">
          <td className="p-2 font-medium text-slate-800"><span className="flex flex-wrap items-center gap-x-2 gap-y-1">{p.nome} <SiglaLoja loja={loja} /></span></td>
          {Array.from({ length: nDados }, (_, i) => <td key={i} className="p-2 text-center border-l border-slate-100">{VAZIO}</td>)}
          <td className="p-2 text-right border-l border-slate-200">{VAZIO}</td>
          {modo === 'completo' && <td className="p-2 text-right border-l border-slate-200">{VAZIO}</td>}
          <td className="p-2 text-center border-l border-slate-200">{VAZIO}</td>
        </tr>
      ))}
    </tbody>
  )
}

// Limite de espera por chamada à Matriz: sem resposta em 60 s, a linha fica "—" em vez de travar a tabela.
export const comLimiteTempo = (p) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('tempo esgotado')), 60_000))])
// Quadros do Bloco 3 - Serviços sem pessoa: a Matriz exige a empresa (casa) e cada um tem seu parâmetro.
export const PARAM_EMPRESA_QUADRO = { 'SETOR DE MECÂNICA': 'empresaOficina', 'CHEFE DE OFICINA': 'empresaChefeOficina', 'SETOR FUNILARIA/PINTURA': 'empresaFunilaria', 'SETOR GARANTIA': 'empresaGarantia' }
// Endpoint da Matriz de cada quadro (abas Bloco 3 - Serviços / Bloco 3 - Peças).
const fetchDoQuadro = (bloco, quadro) => (bloco === 'pecas' ? fetchBloco3Pecas
  : (['CONSULTOR DE SERVIÇOS', 'CONSULTOR DE PLANO DE MANUTENÇÃO', 'MECÂNICO', 'MECÂNICO SÊNIOR LÍDER', 'SETOR DE AGENDAMENTO DE SERVIÇOS', ...Object.keys(PARAM_EMPRESA_QUADRO)].includes(quadro) ? fetchBloco3Servicos : fetchBloco3PosVenda))
// Quadros sem pessoa nem empresa que a Matriz monta sozinhos (?apenas=): não espera Consultor/Mecânico.
// MECÂNICO SÊNIOR LÍDER (25/11/2026): fixo em Chapadão do Sul, sem pessoa nem seletor de empresa.
export const QUADROS_APENAS = new Set(['CONSULTOR DE PLANO DE MANUTENÇÃO', 'SETOR DE AGENDAMENTO DE SERVIÇOS', 'MECÂNICO SÊNIOR LÍDER'])

const SEM_VALORES_FOTO = [] // função sem valores na foto do mês fechado (referência fixa)

// Uma função do Bônus-alvo avaliada pelo quadro do Bloco 3 escolhido na janela de Cargos:
// Individual = contribuição de cada pessoa (Matriz filtrada pelo nome); senão, total do quadro para todos.
function BlocoMatriz({ campanha, blocosMatriz, pessoas, carregandoFunc, ano, mes, versaoDados = 0, titulo, chaveBonus, cor, cfg }) {
  const { bloco, quadro, individual } = cfg
  const param = FILTRO_PESSOA[quadro]
  const porPessoa = individual && !!param
  // Quadros OFICINA / CHEFE DE OFICINA não têm pessoa: a Matriz exige a empresa (casa) — vai a da Campanha.
  const { unidade, modo, foto, registrarFech } = useContext(FaixasCtx)
  // Mês fechado: valores congelados desta função ([[id, valores], …]); não busca na Matriz.
  const fotoLinha = foto ? (foto.matriz?.[chaveBonus] || SEM_VALORES_FOTO) : null
  const paramEmpresa = PARAM_EMPRESA_QUADRO[quadro] || null
  // Empresas (nome do ERP) do quadro por empresa: a da Campanha ou, em Garantias, as da regra
  // "Empresas que compõem o resultado" (valores somados). Texto para servir de dependência estável.
  const empresasTxt = paramEmpresa
    ? (cfg.empresas || [unidade]).map((id) => CAMPANHA.unidades.find((u) => u.id === id)?.empresaErp).filter(Boolean).join('|')
    : ''
  const sKeys = useMemo(() => semanasMatrizDoMes(ano, mes), [ano, mes])
  const mKey = `m${String(mes).padStart(2, '0')}`
  const [dados, setDados] = useState(new Map())
  // Pessoas ainda sem resposta da Matriz: cada uma aparece na tabela assim que a dela chega (antes a
  // função inteira esperava a mais lenta).
  const [pendentes, setPendentes] = useState(0)
  useEffect(() => {
    let ativo = true
    if (fotoLinha) { setDados(new Map(fotoLinha)); setPendentes(0); return undefined }
    setDados(new Map())
    if (!quadro || !pessoas.length || !sKeys.length || (paramEmpresa && !empresasTxt)) { setPendentes(0); return undefined }
    // Pedidos de todas as pessoas juntos num POST por quadro (pedirQuadroCampanha), com as bases já
    // guardadas no backend (pré-calculadas na Atualização).
    const buscar = fetchDoQuadro(bloco, quadro)
    const tipo = bloco === 'pecas' ? 'pecas' : buscar === fetchBloco3Servicos ? 'servicos' : 'posvenda'
    // Quadro de uma empresa (ou sem empresa); null = falha/limite de tempo/backend fora do ar.
    const quadroDe = async (nome, empresa) => {
      const params = {}
      if (nome) params[param] = nome
      if (empresa) { params[paramEmpresa] = empresa; params.apenas = quadro } // só esse quadro (rápido)
      if (QUADROS_APENAS.has(quadro)) params.apenas = quadro // idem (não monta Consultor/Mecânico)
      return comLimiteTempo(pedirQuadroCampanha({ year: Number(ano), tipo, quadro, params, forcar: versaoDados > 0 }))
    }
    const ler = async (nome) => {
      try {
        let q
        if (paramEmpresa) {
          // Várias empresas: soma realizado e meta de cada indicador (somarQuadrosMatriz).
          const qs = await Promise.all(empresasTxt.split('|').map((e) => quadroDe(nome, e)))
          if (qs.some((x) => !x)) return null
          q = somarQuadrosMatriz(qs)
        } else {
          q = await quadroDe(nome, null)
        }
        return { semanas: sKeys.map((k) => contribSemanaMatriz(q, k)), mensal: contribSemanaMatriz(q, mKey) }
      } catch { return null }
    }
    const alvos = porPessoa ? pessoas.map((p) => [p.id, p.nome]) : [['__total', null]]
    setPendentes(alvos.length)
    for (const [id, nome] of alvos) {
      ler(nome).then((d) => {
        if (!ativo) return
        setDados((m) => new Map(m).set(id, d))
        setPendentes((n) => n - 1)
      })
    }
    return () => { ativo = false }
  }, [pessoas, ano, sKeys, mKey, quadro, bloco, porPessoa, param, versaoDados, empresasTxt, paramEmpresa, fotoLinha])

  // Para o "Fechar mês": informa os valores desta função; completo = todas as pessoas responderam
  // sem erro (null = falha/limite de tempo — não deixa congelar "—").
  useEffect(() => {
    if (foto || !registrarFech || modo === 'coleta') return
    const completo = !carregandoFunc && pendentes === 0 && [...dados.values()].every(Boolean)
    registrarFech(chaveBonus, { completo, dados: [...dados] })
  }, [dados, pendentes, carregandoFunc, foto, registrarFech, modo, chaveBonus])

  const vazio = { semanas: [], mensal: { contrib: null } }
  // Pagamento (modo coleta) soma tudo: espera todas as pessoas. Nas tabelas, mostra quem já chegou.
  const esperaTodos = modo === 'coleta' || !porPessoa
  const visiveis = esperaTodos || !pendentes ? pessoas : pessoas.filter((p) => dados.has(p.id))
  const carregando = carregandoFunc || (pendentes > 0 && (esperaTodos || !visiveis.length))
  const linhas = visiveis.map((p) => {
    const d = (porPessoa ? dados.get(p.id) : dados.get('__total')) || vazio
    return {
      id: p.id,
      nome: p.nome,
      totalDireto: d.mensal?.contrib ?? null,
      // Apuração só mensal (Garantias): semanas sem valor; o bônus sai do Total do mês.
      mensal: !!cfg.mensal,
      itensMes: d.mensal?.itens || [],
      // Apuração mensal (Garantias, Consultor de Plano): as semanas aparecem na Apuração só como
      // acompanhamento; o bônus continua pelo Total do mês (p.mensal).
      semanas: campanha.semanas.map((_, i) => ({ itens: d.semanas[i]?.itens || [], contribDireta: d.semanas[i]?.contrib ?? null })),
    }
  })
  return (
    <ResumoSemanal titulo={titulo} cor={cor} campanha={campanha} linhas={linhas} chaveBonus={chaveBonus}
      blocosMatriz={blocosMatriz} matrizB3={bloco === 'servicos' && quadro ? `Bloco 3 - Serviços › ${quadro}` : ''}
      carregando={carregando} faltam={carregando ? 0 : pessoas.length - visiveis.length}
      vazio="Nenhuma pessoa “1 - Trabalhando” ou “9 - Férias” nos cargos vinculados." />
  )
}

// Resultado: linhas de uma função (valor do bônus por semana + ⓘ do cálculo e Total).
// Passo a passo do cálculo do bônus (conteúdo do ⓘ): de uma semana e do mês (apuração mensal).
const rotuloFaixaTxt = (fx) => (fx.max == null ? `≥ ${pctTxt(fx.min)}` : `${pctTxt(fx.min)} a < ${pctTxt(fx.max)}`)
function corpoCalculoSemana({ p, c, k, bloqueio, pesoB3, nSem }) {
  const nomeBase = k.fx?.base === 'supermeta' ? 'Supermeta' : 'Meta'
  if (c.semDiaUtil) return <p>Semana sem dia útil — não entra no cálculo.</p>
  if (bloqueio && !p.alerta) return <><LinhaCalc rotulo="Contribuição da semana" valor={c.contrib == null ? '—' : pctTxt(c.contrib)} /><p className="mt-1 text-amber-700">{bloqueio}</p></>
  if (c.contrib == null) return <p>Sem contribuição calculada nesta semana (sem meta ou sem dados).</p>
  if (p.alerta) return <><LinhaCalc rotulo="Contribuição da semana" valor={pctTxt(c.contrib)} /><p className="mt-1 text-red-600">{p.alerta}</p></>
  if (!k.fx || k.fx.abaixo) {
    return (
      <>
        <LinhaCalc rotulo="Contribuição da semana" valor={pctTxt(c.contrib)} />
        {k.fx && <LinhaCalc rotulo="1ª faixa a partir de" valor={pctTxt(k.fx.min)} />}
        <LinhaCalc rotulo="Valor do bônus" valor={`${moedaBR(0)} (sem faixa)`} destaque />
      </>
    )
  }
  return (
    <>
      <LinhaCalc rotulo="Contribuição da semana" valor={pctTxt(c.contrib)} />
      <LinhaCalc rotulo="Faixa" valor={rotuloFaixaTxt(k.fx)} />
      <LinhaCalc rotulo="% aplicado sobre o bônus" valor={pctTxt(k.fx.paga)} />
      <LinhaCalc rotulo="Aplicar sobre" valor={nomeBase} />
      <LinhaCalc rotulo={`${nomeBase} do mês`} valor={moedaBR(k.mensal)} />
      <LinhaCalc rotulo={`Parte do Bloco 3 (${pctTxt(pesoB3)})`} valor={moedaBR(k.parteB3)} />
      <LinhaCalc rotulo={`Bloco 3 por semana (÷ ${nSem})`} valor={moedaBR(k.base)} />
      <LinhaCalc rotulo={`${pctTxt(k.fx.paga)} × ${moedaBR(k.base)}`} valor={moedaBR(k.valor)} destaque />
    </>
  )
}
function corpoCalculoMes({ atingMes, mes, bloqueio, pesoB3, faixas }) {
  const nomeBase = mes.fx?.base === 'supermeta' ? 'Supermeta' : 'Meta'
  if (atingMes == null) return <p>Sem resultado do mês (sem meta ou sem dados).</p>
  if (bloqueio) return <><LinhaCalc rotulo="Resultado do mês" valor={pctTxt(atingMes)} /><p className="mt-1 text-amber-700">{bloqueio}</p></>
  if (!mes.fx || mes.fx.abaixo) {
    return (
      <>
        <LinhaCalc rotulo="Resultado do mês" valor={pctTxt(atingMes)} />
        <LinhaCalc rotulo="1ª faixa a partir de" valor={faixas.length ? pctTxt(faixas[0].min) : '— (sem faixas)'} />
        <LinhaCalc rotulo="Valor do bônus" valor={`${moedaBR(0)} (sem faixa)`} destaque />
      </>
    )
  }
  return (
    <>
      <LinhaCalc rotulo="Resultado do mês" valor={pctTxt(atingMes)} />
      <LinhaCalc rotulo="Faixa" valor={rotuloFaixaTxt(mes.fx)} />
      <LinhaCalc rotulo="% aplicado sobre o bônus" valor={pctTxt(mes.fx.paga)} />
      <LinhaCalc rotulo={`${nomeBase} do mês`} valor={moedaBR(mes.mensal)} />
      {pesoB3 !== 1 && <LinhaCalc rotulo={`Parte do bônus (${pctTxt(pesoB3)})`} valor={moedaBR(mes.parteB3)} />}
      <LinhaCalc rotulo={`${pctTxt(mes.fx.paga)} × ${moedaBR(mes.base)}`} valor={moedaBR(mes.valor)} destaque />
    </>
  )
}

// Apuração: linhas de uma função (contribuição e faixa por semana + Total). Em modo "coleta" entrega
// os valores para o Pagamento; em "resultado" desenha o Resultado.
// linhas: [{ id, nome, alerta?, semanas: [{ fr, itens }] }]
// Linha "Carregando mais N…" no fim da função enquanto ainda faltam pessoas (as demais já aparecem).
function LinhaFaltam({ faltam, colSpan }) {
  if (!faltam) return null
  return (
    <tr><td colSpan={colSpan} className="px-2 py-1.5 text-[11px] text-slate-500">
      <span className="inline-flex items-center gap-2"><Loader2 className="h-3 w-3 animate-spin" /> Carregando mais {faltam} {faltam === 1 ? 'pessoa' : 'pessoas'}…</span>
    </td></tr>
  )
}

function ResumoSemanal({ titulo, cor, campanha, linhas: todasLinhas, carregando, faltam = 0, vazio, blocosMatriz, matrizB3, chaveBonus }) {
  const VAZIO = <span className="text-slate-300">—</span>
  const pesoB3 = blocosMatriz.pesos?.individual || 0
  const semanas = campanha.semanas
  const { faixas, regras, unidade, modo, onColeta, foto, busca, cargo, loja } = useContext(FaixasCtx)
  const { hasActionOrDefault } = useAuth()
  const podeVerCalculo = hasActionOrDefault('bi/campanha/resultado', 'ver_calculo')
  if (modo === 'coleta') {
    return <ColetaBonus titulo={titulo} cor={cor} campanha={campanha} linhas={todasLinhas} carregando={carregando}
      pesoB3={pesoB3} faixas={faixas} regras={regras} unidade={unidade} chaveBonus={chaveBonus} onColeta={onColeta} />
  }
  // Seletor de Cargo: as outras funções só não aparecem (continuam carregadas: trocar de cargo é na hora).
  if (cargo && titulo !== cargo) return null
  // Seletor de Funcionário: só a pessoa escolhida; função sem ela some da tabela.
  const linhas = busca ? todasLinhas.filter((l) => normNome(l.nome) === busca) : todasLinhas
  if (busca && !linhas.length) return null
  // 'completo' (aba Resultado unificada): além da contribuição e da faixa, o bônus de cada semana e do mês.
  const completo = modo === 'completo'
  const nSem = semanas.length || 1
  const nCols = semanas.length * colsPorSemana(modo) + colsFixas(modo)
  const TD = 'p-2 text-right whitespace-nowrap tabular-nums border-l border-slate-200'
  const TDF = 'p-2 text-center whitespace-nowrap tabular-nums'
  const TDB = 'p-2 text-right whitespace-nowrap tabular-nums bg-emerald-50/30'
  const rotuloFaixa = (fx) => (fx.max == null ? `≥ ${pctCurto(fx.min)}` : `${pctCurto(fx.min)} a ${pctCurto(fx.max)}`)
  return (
    <tbody>
      {/* Lojas juntas (ResultadoTodas): o título do cargo é um só, desenhado fora daqui. */}
      {!loja && (
        <LinhaSecao titulo={titulo} cor={cor} colSpan={nCols}>
          {matrizB3 && <LinkBloco3 matrizB3={matrizB3} pessoas={linhas.map((l) => l.nome)} />}
          <LinkRegraFuncao titulo={titulo} chaveBonus={chaveBonus} pesoB3={pesoB3} />
        </LinhaSecao>
      )}
      {carregando ? (
        <tr><td colSpan={nCols} className="px-2 py-2 text-xs text-slate-500"><span className="inline-flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando… <SiglaLoja loja={loja} /></span></td></tr>
      ) : !linhas.length ? (
        <tr><td colSpan={nCols} className="px-2 py-2 text-xs text-slate-500">{vazio}</td></tr>
      ) : linhas.map((p) => {
        const cels = celulasDaLinha(p, pesoB3)
        const temTotalDireto = Object.prototype.hasOwnProperty.call(p, 'totalDireto')
        const { total, parcial } = totalDaLinha(p, cels)
        // Mesma regra-chave do Resultado: atingimento do mês abaixo do mínimo → "Não liberado".
        const bloqueio = bloqueioAtingimentoMinimo(regras, total)
        // Bônus (só na visão completa): mesmo cálculo do Pagamento (bonusDaLinha).
        const bon = completo ? bonusDaLinha(p, { pesoB3, faixas, regras, unidade, chaveBonus, nSem }) : null
        return (
          <tr key={p.id} className="border-b border-slate-100">
            <td className="p-2 font-medium text-slate-800 leading-tight [&>span]:mt-1 [&>span]:ml-0 [&>span]:inline-block" title={p.nome}>
              {loja ? <span className="!mt-0 !flex flex-wrap items-center gap-x-2 gap-y-1">{p.nome} <SiglaLoja loja={loja} /></span> : <span className="block !mt-0">{p.nome}</span>}
              {p.alerta && (
                <span className="ml-2 text-[10px] font-semibold px-1.5 py-px rounded border bg-red-50 text-red-700 border-red-200" title={p.alerta}>Mês zerado</span>
              )}
            </td>
            {cels.map((c, i) => {
              const w = p.semanas[i]
              const detalhe = w.itens.map((it) => `${it.indicador} ${pctTxt(it.peso)} × ${it.atingimento == null ? '—' : pctTxt(it.atingimento)}`).join('\n')
              const temContribDireta = Object.prototype.hasOwnProperty.call(w, 'contribDireta')
              const linhaAting = `Atingimento da semana: ${c.ating == null ? '—' : pctTxt(c.ating)}`
              const linhaPeso = temContribDireta ? 'Contribuição da semana (Matriz de KPIs)' : 'Contribuição = soma peso × atingimento dos indicadores'
              // Apuração mensal (Garantias): a semana é só informativa — faixa e bônus saem do Total do mês.
              const soInfo = p.mensal ? '\nSó informativo: o bônus é apurado pelo Total do mês.' : ''
              const tituloCel = c.semDiaUtil ? 'Semana sem dia útil' : `${linhaAting}\n${linhaPeso}\n${detalhe}${soInfo}`
              // Faixa pelo valor da contribuição da semana.
              const fx = c.semDiaUtil ? null : faixaDoValor(c.contrib, faixas)
              // Só resultado mensal: as semanas não entram no cálculo — colunas da semana em branco.
              if (p.mensal) {
                const dicaMensal = 'Resultado mensal: faixa e bônus pelo Total do mês (sem valor semanal)'
                return (
                  <React.Fragment key={semanas[i].id}>
                    <td className={TD} title={dicaMensal} />
                    <td className={TDF} title={dicaMensal} />
                    {completo && <td className={TDB} title={dicaMensal} />}
                  </React.Fragment>
                )
              }
              return (
                <React.Fragment key={semanas[i].id}>
                  <td className={TD} title={tituloCel}>
                    {c.semDiaUtil || c.contrib == null ? VAZIO : pctTxt(c.contrib)}
                  </td>
                  <td className={TDF}
                    title={!fx ? undefined : (fx.abaixo
                      ? `Abaixo da 1ª faixa (${pctTxt(fx.min)}) — não paga`
                      : `Faixa ${rotuloFaixa(fx)} · paga ${pctTxt(fx.paga)} do bônus da ${fx.base === 'supermeta' ? 'Supermeta' : 'Meta'}`) + soInfo}>
                    {!fx ? VAZIO : fx.abaixo
                      ? <span className="text-[10px] font-semibold text-red-600">Sem faixa</span>
                      : (
                        <span className={`inline-block text-[10px] font-semibold px-1.5 py-px rounded border ${fx.base === 'supermeta' ? 'bg-violet-50 text-violet-700 border-violet-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200'}`}>
                          {rotuloFaixa(fx)}
                        </span>
                      )}
                  </td>
                  {/* Bônus da semana (visão completa); apuração mensal: só no Bônus mês. */}
                  {completo && (
                    <td className={TDB}>
                      {p.mensal ? VAZIO : (
                        <span className="inline-flex items-center justify-end gap-1 w-full">
                          {podeVerCalculo && (
                            <InfoCalculo titulo={`${p.nome} · Sem ${i + 1} (${semanas[i].label})`}>
                              {corpoCalculoSemana({ p, c: bon.cels[i], k: bon.calc[i], bloqueio: bon.bloqueio, pesoB3, nSem })}
                            </InfoCalculo>
                          )}
                          <span className={`font-semibold ${bon.calc[i].valor > 0 ? 'text-slate-900' : 'text-slate-400'}`}>{moedaBR(bon.calc[i].valor)}</span>
                        </span>
                      )}
                    </td>
                  )}
                </React.Fragment>
              )
            })}
            <td className={`${TD} font-bold ${COR_TOTAL.real}`}
              title={parcial ? (temTotalDireto ? 'Sem meta ou sem dados no mês' : 'Parcial: semanas sem meta ou sem dados ficaram de fora') : (temTotalDireto ? 'Contribuição do mês (Matriz de KPIs)' : 'Contribuição do mês: média das semanas ponderada pelos dias úteis')}>
              {total == null ? VAZIO : <span className={corPct(total)}>{pctTxt(total)}{parcial ? '*' : ''}</span>}
            </td>
            {completo && (
              <td className={`${TD} font-bold ${COR_TOTAL.real} ${bon.total > 0 ? 'text-emerald-700' : 'text-slate-500'}`}
                title={p.mensal ? 'Bônus do mês (apuração mensal)' : 'Soma dos valores de bônus das semanas'}>
                <span className="inline-flex items-center justify-end gap-1 w-full">
                  {p.mensal && podeVerCalculo && (
                    <InfoCalculo titulo={`${p.nome} · Total do mês`}>
                      {corpoCalculoMes({ atingMes: p.totalDireto, mes: bon.mes, bloqueio: bon.bloqueio, pesoB3, faixas })}
                    </InfoCalculo>
                  )}
                  {moedaBR(bon.total)}
                </span>
              </td>
            )}
            <CelulaSituacao bloqueio={bloqueio} atingimento mesFechado={!!foto} />
          </tr>
        )
      })}
      {!carregando && <LinhaFaltam faltam={faltam} colSpan={nCols} />}
    </tbody>
  )
}

// Gerente Geral de Pós-Vendas (botão CAIOBÁ TRUCKS): avaliado em cada unidade separadamente.
// Bloco 3 = faturamento total da unidade (peças + serviços de todos os consultores da unidade no
// ERP) ÷ meta da unidade aprovada no Planejamento de Metas (total dos mecânicos, com Funilaria),
// proporcional aos dias úteis da semana naquela unidade.
function BlocoGerenteGeral({ campanha, regras, diario, blocosMatriz, gerentesGerais, metasPorUnidade, carregandoFunc }) {
  // Faturamento por semana × empresa ERP.
  const realPorSemana = useMemo(() => campanha.semanas.map((s) => {
    const m = {}
    for (const r of diario || []) {
      if (r.tipo !== 'consultor' || !dentro(r, s)) continue
      m[r.empresa] = (m[r.empresa] || 0) + (Number(r.serv_valor) || 0) + (Number(r.pecas_valor) || 0)
    }
    return m
  }), [diario, campanha.semanas])
  const linhas = gerentesGerais.flatMap((g) => campanha.unidades.filter((x) => !linhaRemovida(regras, 'TRUCKS', `gg-${x.id}`)).map((x) => {
    const meta = metasPorUnidade?.[x.id]?.unidade?.gg?.fat || 0
    return {
      id: `${g.id}-${x.id}`,
      nome: `${g.nome} · ${x.nome}`,
      chaveBonus: `gg-${x.id}`, // linha "Gerente Geral · <unidade>" do Bônus-alvo de CAIOBÁ TRUCKS
      unidadeBonus: x.id, // dias úteis da semana pelo calendário da unidade
      semanas: campanha.semanas.map((s, i) => {
        const fr = fracaoSemana(campanha, x.id, s)
        return {
          fr,
          itens: [{ indicador: 'Faturamento total da unidade', peso: 1, atingimento: div(realPorSemana[i][x.empresaErp] || 0, meta * fr), matriz: '' }],
        }
      }),
    }
  }))
  return (
    <ResumoSemanal titulo="Gerente Geral de Pós-Vendas" cor="#475569" campanha={campanha} linhas={linhas}
      blocosMatriz={blocosMatriz} matrizB3="Bloco 3 - Serviços › Gerente Geral Pós-Vendas"
      carregando={carregandoFunc || diario === null}
      vazio={`Nenhum funcionário "1 - Trabalhando" ou "9 - Férias" das empresas Trucks no agrupamento "${regras.funcoes.gerenteGeral.agrupamento}" com cargo de Gerente Geral de Pós-Vendas. Confira o cadastro em Funcionários.`} />
  )
}

// ======================================================================================
// Regras — em reconstrução
// ======================================================================================
const diasFmt = (v) => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

// Valor em dinheiro: mostra R$ 1.500,00; ao clicar, edita como 1500,00 (vírgula ou ponto aceitos).
const moedaTxt = (v) => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const lerMoeda = (txt) => {
  const limpo = String(txt).replace(/[^\d,.-]/g, '')
  const n = limpo.includes(',') ? parseFloat(limpo.replace(/\./g, '').replace(',', '.')) : parseFloat(limpo)
  return isNaN(n) ? 0 : n
}
export function MoedaInput({ value, onChange, disabled = false, vazio = false, rotulo }) {
  const [texto, setTexto] = useState(null) // null = fora de edição (mostra formatado)
  return (
    <span className="inline-flex items-center gap-1">
      <span className="text-slate-400 text-xs">R$</span>
      <input type="text" inputMode="decimal" disabled={disabled} aria-label={rotulo}
        className="w-28 text-xs font-semibold text-slate-900 text-right tabular-nums p-1.5 border-2 border-blue-300 rounded-md bg-amber-50/60 shadow-sm hover:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 disabled:bg-slate-50 disabled:border-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:font-normal"
        value={vazio ? '' : (texto ?? (value == null ? '' : moedaTxt(value)))} placeholder=""
        onFocus={(e) => { setTexto(value == null ? '' : moedaTxt(value)); e.target.select() }}
        onChange={(e) => { setTexto(e.target.value); onChange(e.target.value.trim() === '' ? null : lerMoeda(e.target.value)) }}
        onBlur={() => setTexto(null)} />
    </span>
  )
}

// Percentual: mostra 50,00 %; edita em número (50 ou 50,5) e guarda em fração (0.5).
export function PctInput({ value, onChange, rotulo }) {
  const [texto, setTexto] = useState(null)
  const fmt = (v) => ((Number(v) || 0) * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return (
    <span className="inline-flex items-center gap-1">
      <input type="text" inputMode="decimal" aria-label={rotulo}
        className="w-24 text-xs text-right tabular-nums p-1.5 border border-slate-200 rounded bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
        value={texto ?? (value == null ? '' : fmt(value))}
        onFocus={(e) => { setTexto(value == null ? '' : fmt(value)); e.target.select() }}
        onChange={(e) => { setTexto(e.target.value); onChange(lerMoeda(e.target.value) / 100) }}
        onBlur={() => setTexto(null)} />
      <span className="text-slate-400 text-xs">%</span>
    </span>
  )
}

// Cópia imutável de obj com o valor trocado no caminho (ex.: ['funcoes', 'consultor', 'alvo', 'CG']).
function comValor(obj, caminho, valor) {
  if (!caminho.length) return valor
  const [k, ...resto] = caminho
  const copia = Array.isArray(obj) ? [...obj] : { ...(obj || {}) }
  copia[k] = comValor(copia[k], resto, valor)
  return copia
}

// Linhas do quadro Bônus-alvo da empresa selecionada: onde fica a Meta e a Supermeta de cada função.
// Funções com bônus-alvo (alvo[unidade]) guardam a Supermeta em supermeta[unidade] (sem valor salvo,
// vale 120% da Meta, como no regulamento). Chefe e Gerente Geral usam o valor fixo das faixas 100 e 120.
// Linhas excluídas na aba Regras (engrenagem › Excluir) ficam em regras.linhasRemovidas[unidade][linha] = true.
// linhasForaVinculo inclui a própria origem quando a função compartilhada foi criada por outra loja sem ela.
const linhaRemovida = (regras, unidade, k) => !!regras?.linhasRemovidas?.[unidade]?.[k] || (regras?.linhasForaVinculo?.[k] || []).includes(unidade)

// Nome editado (engrenagem › Editar) das funções fixas fica em regras.nomesLinha[unidade][linha];
// grupos criados guardam o nome no próprio grupo.
function linhasBonus(regras, unidade, unidades) {
  const nomes = regras?.nomesLinha?.[unidade] || {}
  return montarLinhasBonus(regras, unidade, unidades)
    .filter((l) => !linhaRemovida(regras, unidade, l.k))
    .map((l) => (!l.grupo && nomes[l.k] ? { ...l, nome: nomes[l.k] } : l))
}
function montarLinhasBonus(regras, unidade, unidades) {
  const F = regras.funcoes
  if (unidade === 'TRUCKS') {
    return unidades.map((u) => ({
      k: `gg-${u.id}`, nome: `Gerente Geral · ${u.nome}`, cargos: ['funcoes', 'gerenteGeral', 'cargos'],
      meta: ['funcoes', 'gerenteGeral', 'valores', u.id, 'f100'],
      supermeta: ['funcoes', 'gerenteGeral', 'valores', u.id, 'f110'],
    }))
  }
  // Linha aparece se a função tem bônus na empresa (alvo > 0), se a Meta foi apagada de propósito (em
  // branco = null; o padrão do sistema usa 0 para "não tem nesta empresa") ou se tem trava antiga
  // registrada (ex.: "Zerar valores" de antes, Meta 0 com cadeado fechado).
  const travasU = regras.bonusBloqueado?.[unidade] || {}
  const porAlvo = (k, nome, semSupermeta = false) => ((F[k]?.alvo?.[unidade] || 0) > 0 || F[k]?.alvo?.[unidade] === null || `${k}:meta` in travasU
    ? [{ k, nome, meta: ['funcoes', k, 'alvo', unidade], supermeta: ['funcoes', k, 'supermeta', unidade], cargos: ['cargosLinha', unidade, k] }]
    : [])
  return [
    ...porAlvo('consultor', 'Consultor Técnico'),
    ...porAlvo('mecanico', 'Mecânico'),
    ...porAlvo('box', 'Mecânico Box Express', true),
    ...(F.chefe?.participa?.[unidade] !== false
      ? [{ k: 'chefe', nome: 'Chefe de Oficina', meta: ['funcoes', 'chefe', 'valores', 'f100'], supermeta: ['funcoes', 'chefe', 'valores', 'f110'], cargos: ['cargosLinha', unidade, 'chefe'] }]
      : []),
    ...porAlvo('prog', 'Programação / Apontamento'),
    ...porAlvo('gerente', unidade === 'CG' ? 'Gerente de Serviços' : 'Gerente de Filial'),
    // Grupos criados em "Adicionar cargo" (regras.gruposBonus[unidade]).
    // area 'garantias' = função do bloco "Bônus-alvo e Regras - Garantias" (sem area = Serviços).
    ...Object.entries(regras.gruposBonus?.[unidade] || {}).map(([k, g]) => ({
      k, nome: g.nome || 'Grupo', grupo: true, area: g.area || null,
      meta: ['gruposBonus', unidade, k, 'meta'], supermeta: ['gruposBonus', unidade, k, 'supermeta'],
      cargos: ['gruposBonus', unidade, k, 'cargos'],
    })),
  ]
}
const lerCaminho = (obj, caminho) => caminho.reduce((o, k) => (o == null ? undefined : o[k]), obj)


// Semanas do mês escolhido e dias úteis de cada uma (Calendário de cada empresa: sábado = 0,5,
// feriado = 0) + Bônus-alvo editável (Meta e Supermeta) da empresa selecionada.
// Texto para os colaboradores entenderem a campanha (topo da aba Regras). Não é editável. Os números (mínimo, faixas,
// divisão dos blocos, período, exemplo) vêm das Regras da tela: mudou a regra, muda o texto (usuário, 28/12/2026).
// O que descreve a CONTA (bonusDaLinha, ColetaBonus, campanhaBlocos.js) é fixo: mudou lá, mude aqui.
// lojas: [{ id, regras }]; iguais = false quando as empresas têm regras diferentes (aí o texto sai sem números).
const pct0 = (v) => `${(Math.round((Number(v) || 0) * 10000) / 100).toLocaleString('pt-BR')}%`
function numerosDaCampanha({ lojas, iguais, mes }) {
  const { id, regras } = lojas[0] || {}
  const lista = regras ? [...(faixasDe(regras, id) || [])].filter((f) => f.min != null).sort((a, b) => a.min - b.min) : []
  const pesos = regras?.pesosBlocos
  if (!iguais || !lista.length || !pesos) return null
  const minimo = regras.regrasChave?.atingimentoMinimo
  const meses = mesesDoPeriodo(periodicidadeDe(regras), mes)
  const r = { periodo: periodicidadeDe(regras), faixas: lista, pesos, minimo: minimo?.ativo ? Number(minimo.valor) || 0 : null, meses }
  // Exemplo: Meta de R$ 1.500,00 por mês, 5 semanas, sempre na 1ª faixa que paga; Bloco 1 atingido e Bloco 2 não.
  const contrib = Math.max(lista[0].min + 0.05, r.minimo || 0)
  const fx = faixaDoValor(contrib, lista)
  if (fx && !fx.abaixo && fx.base !== 'supermeta') {
    const meta = 1500
    const b3 = meta * (pesos.individual || 0)
    const semana = (b3 / 5) * (fx.paga || 0)
    const b1 = meta * (pesos.companhia || 0) * meses.length
    r.exemplo = { meta, contrib, paga: fx.paga || 0, b3, base: b3 / 5, semana, mesB3: semana * 5, totalB3: semana * 5 * meses.length, b1, total: semana * 5 * meses.length + b1 }
  }
  return r
}
// Nomes dos cargos da campanha por tipo de resultado (individual ou do setor/empresa; semanal ou mensal).
function cargosPorTipo(lojas) {
  const tipos = { individual: new Set(), setor: new Set(), mensal: new Set(), semanal: new Set() }
  for (const { id, regras } of lojas) {
    for (const l of linhasBonus(regras, id, CAMPANHA.unidades)) {
      const cfg = cfgQuadroDaLinha(regras, id, l.k)
      if (!cfg.quadro) continue
      tipos[cfg.individual ? 'individual' : 'setor'].add(l.nome)
      tipos[cfg.mensal ? 'mensal' : 'semanal'].add(l.nome)
    }
  }
  return { individual: [...tipos.individual].join(', '), setor: [...tipos.setor].join(', '), mensal: [...tipos.mensal].join(', '), semanal: [...tipos.semanal].join(', ') }
}
function ComoFunciona({ lojas, iguais = true, mes }) {
  const { nome } = useContext(CampanhaCtx)
  // Abre/fecha ao clicar no título; sempre começa fechado.
  const [aberto, setAberto] = useState(false)
  const n = aberto ? numerosDaCampanha({ lojas, iguais, mes }) : null
  const tipos = aberto ? cargosPorTipo(lojas) : null
  const ex = n?.exemplo
  const nomesMeses = n ? n.meses.map((m) => MESES[m - 1]?.label).join(', ').replace(/, ([^,]*)$/, ' e $1') : ''
  const passo = 'flex gap-3'
  const num = 'h-6 w-6 shrink-0 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center'
  return (
    // Cor própria (verde claro) para se destacar das tabelas de regras.
    <section className={`rounded-lg border border-emerald-300 shadow-sm p-5 bg-gradient-to-br from-emerald-50 to-green-50/40 ${aberto ? 'space-y-4' : ''}`}>
      <button type="button" onClick={() => setAberto((v) => !v)} aria-expanded={aberto}
        className="w-full flex items-center justify-between gap-3 text-left">
        <h2 className="text-base font-bold text-emerald-900">🏆 Como funciona: {nome}</h2>
        <ChevronDown className={`h-4 w-4 text-emerald-700 transition-transform ${aberto ? 'rotate-180' : ''}`} />
      </button>
      {aberto && (<>
      <p className="text-xs text-slate-600">
        A campanha premia o seu resultado e também o da sua empresa. O bônus tem três partes, os blocos da Matriz de KPIs:
        a do seu cargo (Bloco 3), apurada durante o mês, e as da empresa (Blocos 1 e 2), apuradas no período inteiro. 💪
      </p>

      <ol className="space-y-3 text-xs text-slate-700 leading-relaxed">
        <li className={passo}>
          <span className={num}>1</span>
          <div>
            <b>👥 Quem participa.</b> Os cargos da tabela <b>Bônus-alvo - Serviços</b>, mais abaixo. É preciso estar no cadastro
            como <b>“1 - Trabalhando”</b> ou <b>“9 - Férias”</b>, na empresa da campanha. Quem está de férias participa
            normalmente; outros afastamentos (doença, licença…) e demitidos não recebem.
          </div>
        </li>
        <li className={passo}>
          <span className={num}>2</span>
          <div>
            <b>💰 Seu bônus-alvo.</b> Cada cargo tem um valor de <b>Meta</b> e um de <b>Supermeta</b> por mês, dividido em três partes:
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              <li><b>Bloco 1 - Corporativo{n ? ` (${pct0(n.pesos.companhia)})` : ''}:</b> resultado da empresa.</li>
              <li><b>Bloco 2 - Departamental{n ? ` (${pct0(n.pesos.departamento)})` : ''}:</b> resultado do departamento de Serviços da empresa.</li>
              <li><b>Bloco 3 - Serviços{n ? ` (${pct0(n.pesos.individual)})` : ''}:</b> resultado do seu cargo.</li>
            </ul>
          </div>
        </li>
        <li className={passo}>
          <span className={num}>3</span>
          <div>
            <b>🎯 Bloco 3: como o seu resultado é medido.</b> Cada indicador do seu cargo na Matriz de KPIs tem uma meta e um peso. A soma de
            (peso × atingimento) é a sua <b>contribuição</b>.
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {tipos.individual && <li><b>Pelo resultado de cada pessoa:</b> {tipos.individual}.</li>}
              {tipos.setor && <li><b>Pelo resultado do setor ou da empresa</b> (igual para todos do cargo): {tipos.setor}.</li>}
            </ul>
          </div>
        </li>
        <li className={passo}>
          <span className={num}>4</span>
          <div>
            <b>📅 Bloco 3: apuração por semana ou por mês</b>, conforme o cargo:
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {tipos.semanal && <li><b>Por semana:</b> {tipos.semanal}. A parte do Bloco 3 é dividida igualmente pelas semanas do mês (<b>4 ou 5</b>), e cada
                semana é apurada separadamente. As semanas vão de domingo a sábado; no começo ou no fim do mês, a semana incompleta que não
                tiver uma quarta-feira é somada à vizinha.</li>}
              {tipos.mensal && <li><b>Por mês:</b> {tipos.mensal}. O resultado é um só, do mês inteiro, sobre a parte inteira do Bloco 3.</li>}
            </ul>
          </div>
        </li>
        <li className={passo}>
          <span className={num}>5</span>
          <div className="min-w-0">
            <b>📊 Bloco 3: quanto paga.</b> A contribuição da semana (ou do mês, conforme o cargo) mostra em qual faixa você ficou:
            {n ? (
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                <li>Abaixo de {pct0(n.faixas[0].min)}: <b>não paga</b>.</li>
                {n.faixas.map((f, i) => (
                  <li key={f.id || i}>
                    {n.faixas[i + 1] ? `De ${pct0(f.min)} até menos de ${pct0(n.faixas[i + 1].min)}` : `${pct0(f.min)} ou mais`}: paga <b>{pct0(f.paga)} da {f.base === 'supermeta' ? 'Supermeta 🚀' : 'Meta'}</b>.
                  </li>
                ))}
              </ul>
            ) : <> cada faixa paga uma parte da <b>Meta</b> ou, na mais alta, da <b>Supermeta</b> 🚀. Abaixo da primeira faixa, não paga. Veja a tabela <b>Faixas de pagamento</b>, mais abaixo.</>}
          </div>
        </li>
        <li className={passo}>
          <span className={num}>6</span>
          <div>
            <b>🏢 Blocos 1 e 2: tudo ou nada.</b> Cada bloco é conferido separadamente, com um resultado só para o período da campanha inteiro{n ? ` (${nomesMeses})` : ''}.
            Se a sua empresa fizer <b>100% ou mais</b> no bloco, a parte dele é paga inteira; abaixo de 100%, não é paga. Aqui não há faixas nem
            Supermeta: a conta é sempre sobre a <b>Meta</b>.
          </div>
        </li>
        {(!n || n.minimo != null) && (
          <li className={passo}>
            <span className={num}>7</span>
            <div>
              <b>⚠️ Atingimento mínimo do mês.</b> Para liberar as bonificações, o seu <b>% de atingimento do mês</b> precisa ser de no
              mínimo <b>{n ? pct0(n.minimo) : 'o definido nas Regras-chave'}</b>. Abaixo disso, aquele mês não paga <b>nenhum dos três blocos</b>, mesmo que alguma
              semana tenha sido boa ou que a empresa tenha atingido os Blocos 1 e 2. Os outros meses não são afetados.
            </div>
          </li>
        )}
        <li className={passo}>
          <span className={num}>{!n || n.minimo != null ? 8 : 7}</span>
          <div>
            <b>➕ Pagamento.</b> Bônus = soma das semanas ou dos meses do Bloco 3 + as partes dos Blocos 1 e 2 que foram atingidas.
            {n && ['semanal', 'quinzenal'].includes(n.periodo) ? <> O Bloco 3 é pago por <b>{n.periodo === 'semanal' ? 'semana' : 'quinzena'}</b>; os cargos apurados por mês e os Blocos 1 e 2, depois do fim do mês.</>
              : n ? <> O valor é acumulado e pago por período: <b>{nomesMeses}</b>.</> : <> O valor é acumulado e pago conforme o <b>período da campanha</b> (Regras-chave).</>}
            {' '}Até os meses serem marcados como <b>conferidos</b>, os valores das abas Resultado e Pagamento são parciais e podem mudar.
          </div>
        </li>
      </ol>

      {ex && (
        <div className="rounded-md border border-blue-100 bg-white px-3 py-2 text-xs text-slate-700 leading-relaxed">
          <b>🧮 Exemplo (cargo apurado por semana):</b> Meta de {moedaBR(ex.meta)} por mês, meses de 5 semanas e contribuição de {pct0(ex.contrib)} em todas as semanas. A empresa atingiu o Bloco 1 e não
          atingiu o Bloco 2.
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            <li><b>Bloco 3:</b> {pct0(n.pesos.individual)} de {moedaBR(ex.meta)} = {moedaBR(ex.b3)} no mês, ou {moedaBR(ex.base)} por semana. A faixa paga {pct0(ex.paga)}: {moedaBR(ex.semana)} por semana, {moedaBR(ex.mesB3)} no mês{n.meses.length > 1 ? ` e ${moedaBR(ex.totalB3)} em ${n.meses.length} meses` : ''}.</li>
            <li><b>Bloco 1:</b> {pct0(n.pesos.companhia)} de {moedaBR(ex.meta)}{n.meses.length > 1 ? ` × ${n.meses.length} meses` : ''} = {moedaBR(ex.b1)}.</li>
            <li><b>Bloco 2:</b> não atingido = {moedaBR(0)}.</li>
            <li><b>Total a receber: {moedaBR(ex.total)}</b>.</li>
          </ul>
        </div>
      )}
      </>)}
    </section>
  )
}

// Regras de uma empresa "zeradas": Regras-chave vazia e desligada; Bônus-alvo com Meta/Supermeta em
// branco (null — a linha continua aparecendo, ver linhasBonus); Faixas = nenhuma.
function regrasZeradas(regras, unidade, unidades) {
  let r = regras
  for (const l of linhasBonus(regras, unidade, unidades)) {
    r = comValor(r, l.meta, null)
    if (l.supermeta) r = comValor(r, l.supermeta, null)
  }
  r = comValor(r, ['bonusBloqueado', unidade], {})
  r = comValor(r, ['regrasChave', 'atingimentoMinimo'], { ativo: false, valor: null })
  r = comValor(r, ['faixasUnidade', unidade], [])
  r = comValor(r, ['faixasGarantias', unidade], [])
  return r
}

// Quadros do Bloco 3 da Matriz de KPIs, por aba (mesmos títulos do backend: BLOCO3_PV/BLOCO_SERVICOS e
// BLOCO3_PECAS). Cada função do Bônus-alvo aponta para um quadro: regras.quadroLinha[unidade][linha] =
// { bloco: 'servicos' | 'pecas', quadro }. Sem escolha salva, vale o padrão da função.
const QUADROS_BLOCO3 = {
  servicos: ['CONSULTOR DE SERVIÇOS', 'CONSULTOR DE PLANO DE MANUTENÇÃO', 'MECÂNICO', 'CHEFE DE OFICINA', 'MECÂNICO SÊNIOR LÍDER', 'SETOR DE MECÂNICA', 'SETOR FUNILARIA/PINTURA', 'SETOR GARANTIA', 'SETOR DE AGENDAMENTO DE SERVIÇOS', 'GERENTE GERAL PÓS-VENDAS', 'GERENTE DE SERVIÇO - CAMPO GRANDE',
    'GERENTE FILIAL - DOURADOS', 'GERENTE FILIAL - TRÊS LAGOAS', 'GERENTE FILIAL - CHAPADÃO DO SUL', 'GERENTE DE PROCESSOS E QUALIDADE'],
  pecas: ['GERENTE ATACADO PEÇAS', 'COORDENADOR ATACADO PEÇAS', 'VENDEDOR DE PEÇAS', 'GERENTE DE COMPRAS',
    'SUPERVISÃO DE PEÇAS/ENCARREGADO ESTOQUE', 'ESTOQUISTA/AUXILIAR PEÇAS'],
}
// Quadros que a Matriz consegue filtrar por pessoa (parâmetro do backend) — só neles existe "Individual".
export const FILTRO_PESSOA = { 'CONSULTOR DE SERVIÇOS': 'consultor', 'MECÂNICO': 'mecanico', 'VENDEDOR DE PEÇAS': 'vendedor' }
// Configuração efetiva do quadro de uma linha: a salva ou o padrão; "individual" só vale se o quadro permitir.
// Quadros renomeados na Matriz: regras já salvas com o nome antigo continuam valendo.
const QUADRO_RENOMEADO = { 'OFICINA': 'SETOR DE MECÂNICA', 'AGENDAMENTO DE SERVIÇOS': 'SETOR DE AGENDAMENTO DE SERVIÇOS', 'GERENTE DE QUALIDADE': 'GERENTE DE PROCESSOS E QUALIDADE' }
// Empresas cujos valores somados formam o resultado da função (quadros por empresa, ex.: SETOR GARANTIA):
// janela Editar da função › "Empresas que compõem o resultado". Gravado em empresasResultado[unidade][linha]; as
// funções do antigo bloco de Garantias tinham em regrasGarantias[unidade][linha].empresas (ainda lido).
// Sem escolha salva = só a própria empresa.
// Só nos quadros listados aqui (hoje, os garantistas).
const QUADROS_COM_EMPRESAS_RESULTADO = new Set(['SETOR GARANTIA'])
const empresasResultadoDe = (regras, unidade, k) =>
  regras?.empresasResultado?.[unidade]?.[k] || regras?.regrasGarantias?.[unidade]?.[k]?.empresas || null
function cfgQuadroDaLinha(regras, unidade, k) {
  // Funções do antigo bloco "Garantias" (gruposBonus area 'garantias') sem quadro salvo: SETOR GARANTIA.
  const doBlocoGarantias = regras?.gruposBonus?.[unidade]?.[k]?.area === 'garantias'
  const c = regras?.quadroLinha?.[unidade]?.[k]
    || (doBlocoGarantias ? { bloco: 'servicos', quadro: 'SETOR GARANTIA', individual: false } : quadroPadraoDaLinha(k, unidade))
  const quadro = QUADRO_RENOMEADO[c.quadro] || c.quadro || ''
  const podeIndividual = !!FILTRO_PESSOA[quadro]
  const cfg = { bloco: c.bloco || 'servicos', quadro, individual: podeIndividual && (c.individual ?? true) }
  if (QUADROS_COM_EMPRESAS_RESULTADO.has(quadro)) {
    const empresas = empresasResultadoDe(regras, unidade, k)
    if (empresas?.length) cfg.empresas = empresas
  }
  // Resultado semanal ou só mensal: flag da linha no Bônus-alvo (resultadoSemanal[unidade][linha]); sem
  // escolha salva, semanal — menos os quadros só mensais (Consultor de Plano). Mensal = faixa e bônus
  // pelo Total do mês; as semanas aparecem na Apuração só como acompanhamento.
  const semanal = regras?.resultadoSemanal?.[unidade]?.[k]
  if (semanal === false || (semanal == null && QUADROS_SO_MENSAIS.has(quadro))) cfg.mensal = true
  return cfg
}
// Consultor de Plano de Manutenção: contratos do BI Planos de Manutenção, que só é apurado por mês.
const QUADROS_SO_MENSAIS = new Set(['CONSULTOR DE PLANO DE MANUTENÇÃO'])
function quadroPadraoDaLinha(k, unidade) {
  if (k === 'consultor') return { bloco: 'servicos', quadro: 'CONSULTOR DE SERVIÇOS', individual: true }
  if (k === 'mecanico') return { bloco: 'servicos', quadro: 'MECÂNICO', individual: true }
  if (k === 'chefe' || k === 'gerente') {
    const u = CAMPANHA.unidades.find((x) => x.id === unidade)
    return u ? { bloco: 'servicos', quadro: String(u.quadroMatriz).toUpperCase() } : { bloco: 'servicos', quadro: '' }
  }
  if (k.startsWith('gg-')) return { bloco: 'servicos', quadro: 'GERENTE GERAL PÓS-VENDAS' }
  return { bloco: 'servicos', quadro: '' }
}

// Cargos padrão de uma linha do Bônus-alvo (quando ainda não há lista salva) — a regra antiga de cada função.
function cargosPadraoDaLinha(k, regras, unidade, cargosLista) {
  const F = regras.funcoes || {}
  const nomes = (filtro) => [...new Set((cargosLista || []).filter(filtro).map((c) => normNome(c.nome_cargo)))]
  if (k === 'consultor') return nomes((c) => c.nome_agrupamento_cargo === CAMPANHA.funcoes.consultor.agrupamentoCargo)
  if (k === 'mecanico') return Array.isArray(F.mecanico?.cargos) ? F.mecanico.cargos : nomes((c) => normNome(c.nome_cargo).startsWith('MECANICO'))
  if (k === 'chefe' || k === 'gerente') return F[k]?.cargos?.[unidade] || []
  if (k.startsWith('gg-')) return F.gerenteGeral?.cargos || []
  return []
}

// Editor de cargos de uma linha do Bônus-alvo (ou de um grupo novo): descrição e cálculo (só grupos
// criados) + cargos do menu Cargos (busca + marcar/desmarcar). Só altera o rascunho — vale no Salvar.
// semQuadro: funções de Garantias (regras próprias) — sem o seletor de quadro do Bloco 3 - Serviços.
// unidades / empresasIniciais: "Empresas que compõem o resultado" (só nos quadros por empresa, ex.:
// SETOR GARANTIA) — a função soma os valores das empresas marcadas; ao menos uma.
function EditorCargos({ cargosLista, empresaPadrao = '', quadroInicial, novo, linha, grupo, selecionados, onCancelar, onSalvar, onRemover, semQuadro = false,
  unidades = [], empresasIniciais = [], seguidoras = [], foraIniciais = [], semanalInicial = true, exigeUma = false }) {
  // Resultado semanal (faixa e bônus semana a semana) ou só mensal (pelo Total do mês).
  const [semanal, setSemanal] = useState(!!semanalInicial)
  // Empresas que seguem o Bônus-alvo desta (vínculo): em quais delas esta função também vale.
  const [valeEm, setValeEm] = useState(() => seguidoras.filter((id) => !foraIniciais.includes(id)))
  const alternarValeEm = (id) => setValeEm((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]))
  // Quadro do Bloco 3 da Matriz de KPIs que dá os valores da Apuração/Resultado desta função.
  const bloco = 'servicos' // só o Bloco 3 - Serviços
  const [quadro, setQuadro] = useState(quadroInicial?.quadro || '')
  const [individual, setIndividual] = useState(!!quadroInicial?.individual)
  const podeIndividual = !!FILTRO_PESSOA[quadro]
  const temEmpresasResultado = QUADROS_COM_EMPRESAS_RESULTADO.has(quadro)
  const [empresasRes, setEmpresasRes] = useState(empresasIniciais)
  const alternarEmpresaRes = (id) => setEmpresasRes((atuais) => {
    const novas = atuais.includes(id) ? atuais.filter((x) => x !== id) : [...atuais, id]
    return unidades.map((x) => x.id).filter((x) => novas.includes(x)) // ordem do cadastro (CG, DOU, TL, CS)
  })
  const [nome, setNome] = useState(grupo?.nome || linha?.nome || '')
  const [marcados, setMarcados] = useState(() => new Set((selecionados || []).map(normNome)))
  const [busca, setBusca] = useState('')
  // Filtro de empresa (só para encontrar os cargos; a seleção vale pelo nome do cargo).
  const [empresa, setEmpresa] = useState(empresaPadrao || '')
  const empresas = useMemo(() => {
    const m = new Map()
    for (const c of cargosLista || []) if (c.empresa_id && !m.has(c.empresa_id)) m.set(c.empresa_id, c.nome_empresa || 'Sem nome')
    return [...m].sort((a, b) => a[1].localeCompare(b[1]))
  }, [cargosLista])
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onCancelar() }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [onCancelar])
  // Cargos do menu Cargos sem repetir o nome (o mesmo cargo pode existir em várias empresas).
  const opcoes = useMemo(() => {
    const m = new Map()
    for (const c of cargosLista || []) {
      if (empresa && c.empresa_id !== empresa) continue
      const k = normNome(c.nome_cargo)
      if (k && !m.has(k)) m.set(k, { k, nome: c.nome_cargo, agrupamento: c.nome_agrupamento_cargo })
    }
    return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome))
  }, [cargosLista, empresa])
  const termo = normNome(busca)
  // Marcados primeiro (em ordem alfabética), depois os demais.
  const visiveis = opcoes
    .filter((o) => !termo || o.k.includes(termo) || normNome(o.agrupamento).includes(termo))
    .sort((a, b) => (marcados.has(b.k) - marcados.has(a.k)) || a.nome.localeCompare(b.nome))
  const alternar = (k) => setMarcados((x) => { const n = new Set(x); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const podeSalvar = !!nome.trim() && marcados.size > 0 && !(exigeUma && seguidoras.length && !valeEm.length)
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancelar() }}>
      <div role="dialog" aria-modal="true" aria-label="Cargos vinculados" className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-slate-200">
          <p className="text-sm font-bold text-slate-900">{novo ? 'Adicionar cargo' : `Editar — ${linha?.nome}`}</p>
          <button type="button" onClick={onCancelar} aria-label="Fechar" className="h-8 w-8 inline-flex items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-5 space-y-3 overflow-auto">
          <label className="block text-xs">
            <span className="font-semibold text-slate-700">Descrição</span>
            <input type="text" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Lavadores"
              className="mt-1 w-full text-xs p-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" />
          </label>
          {/* Bloco 3 da Matriz de KPIs: de onde vêm os valores da Apuração e do Resultado desta função. */}
          {!semQuadro && (
          <div className="text-xs space-y-2 rounded-md border border-slate-200 bg-slate-50/60 p-3">
            <span className="block font-semibold text-slate-700">Bloco 3 - Serviços (Matriz de KPIs)</span>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Quadro do Bloco 3" value={quadro}
                onChange={(e) => { setQuadro(e.target.value); setIndividual(!!FILTRO_PESSOA[e.target.value]) }}
                className="flex-1 min-w-[12rem] text-xs p-1.5 border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500">
                <option value="">Selecione o quadro…</option>
                {(QUADROS_BLOCO3[bloco] || []).map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <label className={`inline-flex items-center gap-2 ${podeIndividual ? 'text-slate-700' : 'text-slate-400'}`}
              title={podeIndividual ? 'Valores buscados na Matriz pelo nome de cada pessoa' : 'Este quadro não tem valor por pessoa na Matriz — usa o total do quadro'}>
              <input type="checkbox" checked={podeIndividual && individual} disabled={!podeIndividual} onChange={(e) => setIndividual(e.target.checked)} className="h-3.5 w-3.5" />
              <span><b>Individual</b> — valores da Apuração buscados pelo nome de cada pessoa (desmarcado: total do quadro para todos)</span>
            </label>
            <label className="flex items-center gap-2 text-slate-700"
              title="Marcado: faixa e bônus apurados semana a semana. Desmarcado: só pelo resultado do mês (as semanas aparecem só como acompanhamento).">
              <input type="checkbox" checked={semanal} onChange={(e) => setSemanal(e.target.checked)} className="h-3.5 w-3.5" />
              <span><b>Resultado semanal</b> — faixa e bônus semana a semana (desmarcado: só mensal, pelo Total do mês)</span>
            </label>
          </div>
          )}
          {/* Empresas que compõem o resultado (quadro por empresa, ex.: SETOR GARANTIA). */}
          {/* Vale também nas empresas vinculadas (só na origem de um Bônus-alvo compartilhado). */}
          {seguidoras.length > 0 && (
            <div className="text-xs space-y-2 rounded-md border border-violet-200 bg-violet-50/60 p-3">
              <span className="flex items-center gap-1 font-semibold text-violet-900"><Link2 className="h-3.5 w-3.5" /> Vale também em</span>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {seguidoras.map((id) => (
                  <label key={id} className="inline-flex items-center gap-2 text-slate-700">
                    <input type="checkbox" className="h-3.5 w-3.5" checked={valeEm.includes(id)} onChange={() => alternarValeEm(id)} />
                    {unidades.find((x) => x.id === id)?.nome || id}
                  </label>
                ))}
              </div>
              <p className="text-[11px] text-slate-500">A regra é a mesma em todas as marcadas. Desmarcada, o cargo não aparece naquela empresa (Regras, Resultado e Pagamento).</p>
            </div>
          )}
          {temEmpresasResultado && unidades.length > 0 && (
            <div className="text-xs space-y-2 rounded-md border border-slate-200 bg-slate-50/60 p-3">
              <span className="block font-semibold text-slate-700">Empresas que compõem o resultado</span>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {unidades.map((x) => {
                  const unica = empresasRes.length === 1 && empresasRes.includes(x.id)
                  return (
                    <label key={x.id} className="inline-flex items-center gap-2 text-slate-700" title={unica ? 'É preciso ao menos uma empresa' : undefined}>
                      <input type="checkbox" className="h-3.5 w-3.5" checked={empresasRes.includes(x.id)} disabled={unica} onChange={() => alternarEmpresaRes(x.id)} />
                      {x.nome}
                    </label>
                  )
                })}
              </div>
              <p className="text-[11px] text-slate-500">
                Resultado = soma de {empresasRes.map((id) => unidades.find((x) => x.id === id)?.nome || id).join(' + ')} (realizado e meta de cada indicador).
              </p>
            </div>
          )}
          <div className="text-xs">
            {/* Empresa e, logo abaixo, a busca — cada um na largura toda. */}
            <div className="space-y-2">
              <span className="block font-semibold text-slate-700">Cargos que fazem parte ({marcados.size})</span>
              <select aria-label="Filtrar cargos por empresa" value={empresa} onChange={(e) => setEmpresa(e.target.value)}
                className="w-full text-xs p-2 border border-slate-300 rounded-md bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500">
                <option value="">Todas as empresas</option>
                {empresas.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
              </select>
              <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cargo ou agrupamento…"
                className="w-full text-xs p-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" />
            </div>
            <div className="mt-2 max-h-72 overflow-auto rounded-md border border-slate-200 divide-y divide-slate-100">
              {visiveis.map((o) => (
                <label key={o.k} className="flex items-center gap-2 px-3 py-1.5 hover:bg-slate-50 cursor-pointer">
                  <input type="checkbox" checked={marcados.has(o.k)} onChange={() => alternar(o.k)} className="h-3.5 w-3.5" />
                  <span className="text-slate-800">{o.nome}</span>
                  {o.agrupamento && <span className="ml-auto text-[10px] text-slate-400">{o.agrupamento}</span>}
                </label>
              ))}
              {!visiveis.length && <p className="px-3 py-3 text-slate-500">Nenhum cargo encontrado.</p>}
            </div>
            {(() => {
              const fora = [...marcados].filter((k) => !opcoes.some((o) => o.k === k)).length
              return fora > 0 && <p className="mt-1.5 text-[11px] text-amber-700">{fora} cargo(s) marcado(s) de outra empresa (não aparecem neste filtro, mas continuam marcados).</p>
            })()}
            <p className="mt-1.5 text-[11px] text-slate-500">Aparecem na Apuração as pessoas “1 - Trabalhando” ou “9 - Férias” da empresa com esses cargos.</p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-slate-200">
          {onRemover ? (
            <button type="button" onClick={onRemover} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-red-600 border border-red-200 bg-white hover:bg-red-50">
              <Trash2 className="h-3.5 w-3.5" /> Remover grupo
            </button>
          ) : <span />}
          <div className="flex items-center gap-2">
            <button type="button" onClick={onCancelar} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-700 border border-slate-200 bg-white hover:bg-slate-50">Cancelar</button>
            <button type="button" disabled={!podeSalvar} onClick={() => onSalvar({ nome: nome.trim(), cargos: [...marcados], quadro: { bloco, quadro, individual: podeIndividual && individual },
              empresas: temEmpresasResultado && empresasRes.length ? empresasRes : null,
              foraVinculo: seguidoras.length ? seguidoras.filter((id) => !valeEm.includes(id)) : null,
              semanal: semQuadro ? null : semanal })}
              className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50">
              {novo ? 'Adicionar' : 'Aplicar'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

// Seletor liga/desliga (ex.: "Considerar" a regra-chave no cálculo).
function Interruptor({ ligado, onChange, rotulo }) {
  return (
    <button type="button" role="switch" aria-checked={ligado} aria-label={rotulo} title={ligado ? 'Considerada no cálculo' : 'Não considerada'}
      onClick={() => onChange(!ligado)}
      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${ligado ? 'bg-blue-600' : 'bg-slate-300'}`}>
      <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${ligado ? 'translate-x-4' : 'translate-x-0.5'}`} />
    </button>
  )
}

// Regra-chave "atingimento mínimo do mês" (aba Regras): ligada e com o atingimento do mês abaixo do
// mínimo (ou sem atingimento calculado), nenhuma semana é liberada.
function bloqueioAtingimentoMinimo(regras, totalMes) {
  const r = regras?.regrasChave?.atingimentoMinimo
  if (!r?.ativo) return null
  const minimo = Number(r.valor) || 0
  if (totalMes != null && totalMes >= minimo) return null
  return `Bonificações não liberadas: atingimento do mês ${totalMes == null ? '—' : pctTxt(totalMes)} abaixo do mínimo de ${pctTxt(minimo)} (Regras-chave)`
}

// Botão de engrenagem com um menu de ações (fecha ao clicar fora ou Esc).
// desabilitado = ação em andamento (ícone gira); bloqueado = ainda não pode (nota diz o motivo).
// flutuante: menu aberto por cima da página, alinhado à esquerda do botão (dentro de tabela com
// rolagem, o menu comum ficaria cortado). Fecha ao rolar a página.
export function MenuEngrenagem({ itens, flutuante = false, titulo = 'Mais ações', compacto = false }) {
  const [aberto, setAberto] = useState(false)
  const [pos, setPos] = useState(null)
  const ref = useRef(null)
  const menuRef = useRef(null)
  useEffect(() => {
    if (!aberto) return undefined
    const fora = (e) => {
      if (ref.current?.contains(e.target) || menuRef.current?.contains(e.target)) return
      setAberto(false)
    }
    const esc = (e) => { if (e.key === 'Escape') setAberto(false) }
    const rolou = () => setAberto(false)
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    if (flutuante) window.addEventListener('scroll', rolou, true)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', esc)
      window.removeEventListener('scroll', rolou, true)
    }
  }, [aberto, flutuante])
  if (!itens.length) return null // nenhuma ação liberada para o grupo: sem engrenagem
  const alternar = () => {
    if (!aberto && flutuante && ref.current) {
      const r = ref.current.getBoundingClientRect()
      setPos({ top: r.bottom + 4, left: Math.min(r.left, window.innerWidth - 232) }) // w-56 + margem: não sai da tela
    }
    setAberto((v) => !v)
  }
  const menu = (
    <div ref={menuRef} role="menu"
      className={`${flutuante ? 'fixed z-50 w-56' : 'absolute right-0 top-full mt-1 z-30 w-64'} rounded-lg border border-slate-200 bg-white shadow-lg py-1`}
      style={flutuante && pos ? { top: pos.top, left: pos.left } : undefined}>
      {itens.map(({ rotulo, icone: Icone, onClick, desabilitado, bloqueado, nota, dica, perigo }) => (
        <button key={rotulo} type="button" role="menuitem" disabled={desabilitado || bloqueado} title={dica}
          onClick={() => { setAberto(false); onClick() }}
          className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-left disabled:opacity-50 ${perigo ? 'text-red-600 hover:bg-red-50' : 'text-slate-700 hover:bg-slate-50'}`}>
          <Icone className={`h-3.5 w-3.5 ${perigo ? 'text-red-500' : 'text-slate-500'} ${desabilitado ? 'animate-spin' : ''} shrink-0`} />
          <span>{rotulo}{nota && <span className="block text-[10px] font-normal">{nota}</span>}</span>
        </button>
      ))}
    </div>
  )
  return (
    <div ref={ref} className="relative inline-block">
      <button type="button" onClick={alternar} aria-expanded={aberto} aria-haspopup="menu"
        title={titulo} aria-label={titulo}
        className={`inline-flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 ${compacto ? 'h-7 w-7' : 'p-1.5'}`}>
        <Settings className={compacto ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
      </button>
      {aberto && (flutuante ? createPortal(menu, document.body) : menu)}
    </div>
  )
}

// Engrenagem de uma função do Bônus-alvo: as ações dela e "Ver cargos vinculados (n)", que só mostra a lista (alterar é no Editar).
// Aparece também para quem não edita as Regras, só com os Cargos. cargos: null = função sem lista de cargos.
function MenuFuncao({ nome, cargos, itens }) {
  const [aberto, setAberto] = useState(false)
  useEffect(() => {
    if (!aberto) return undefined
    const esc = (e) => { if (e.key === 'Escape') setAberto(false) }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [aberto])
  return (
    <>
      <MenuEngrenagem flutuante compacto titulo={`Ações — ${nome}`} itens={[
        ...(cargos ? [{ rotulo: `Ver cargos vinculados (${cargos.length})`, icone: Users, onClick: () => setAberto(true), dica: 'Ver os cargos do cadastro que fazem parte deste cargo da campanha' }] : []),
        ...itens,
      ]} />
      {aberto && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setAberto(false) }}>
          <div role="dialog" aria-modal="true" aria-label={`Cargos vinculados — ${nome}`} className="flex max-h-[80vh] w-full max-w-md flex-col rounded-xl bg-white text-left shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
              <p className="flex items-center gap-2 text-sm font-bold text-slate-900"><Users className="h-4 w-4 text-blue-600" /> {nome} · Cargos vinculados ({cargos.length})</p>
              <button type="button" onClick={() => setAberto(false)} aria-label="Fechar"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
            </div>
            {itens.some((i) => i.rotulo === 'Editar') && (
              <p className="mx-5 mt-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
                Somente consulta. Para alterar os cargos, clique na engrenagem deste cargo e escolha <b>Editar</b>.
              </p>
            )}
            <ul className="overflow-auto px-5 py-3 text-xs text-slate-700">
              {cargos.length ? cargos.map((c) => <li key={c} className="border-b border-slate-100 py-1.5 last:border-0">{c}</li>) : <li className="text-slate-500">Nenhum cargo vinculado.</li>}
            </ul>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}

// ── Peças da aba Regras usadas em uma empresa (AbaRegras) e em "Todas as empresas" (RegrasTodas) ──
// Edição de um quadro das Regras: engrenagem → abre os campos; aberto → Salvar e Cancelar.
function BotoesEditarQuadro({ nome, aberto, alterado, salvando, onAlternar, onCancelar }) {
  if (!aberto) {
    return (
      <button type="button" onClick={onAlternar} disabled={salvando} title={`Editar ${nome}`} aria-label={`Editar ${nome}`}
        className="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-blue-700 disabled:opacity-50">
        <Settings className="h-4 w-4" />
      </button>
    )
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" onClick={onCancelar} disabled={salvando}
        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancelar</button>
      <button type="button" onClick={onAlternar} disabled={salvando || !alterado} title={alterado ? `Salvar ${nome}` : 'Nada foi alterado'}
        className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
        {salvando && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Salvar
      </button>
    </span>
  )
}
// Meses do período da campanha, um selo para cada (OUT NOV DEZ).
const SelosMeses = ({ meses }) => (
  <span className={`inline-flex justify-center gap-1 ${meses.length > 4 ? 'flex-wrap' : 'whitespace-nowrap'}`}>
    {meses.map((m) => <span key={m} className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 text-[11px] font-semibold text-blue-700">{MESES[m - 1]?.label.slice(0, 3).toUpperCase()}</span>)}
  </span>
)
const textoPeriodo = (meses, ano) => `${meses.map((m) => MESES[m - 1]?.label.slice(0, 3).toUpperCase()).join('/')}/${ano}`
const novaChaveGrupo = () => `g${Date.now().toString(36)}`
const novaFaixa = (lista) => {
  const ultima = lista[lista.length - 1]
  return { id: `f${Date.now().toString(36)}`, min: ultima ? Math.round((ultima.min + 0.1) * 10000) / 10000 : 0.8, paga: 1, base: 'meta' }
}
// A regra é uma só para o período: com algum mês dele fechado em alguma das empresas, não pode mudar.
export async function exigirMesesAbertos({ ano, meses, empresas, campanhaId, nomeUn }) {
  const pares = empresas.flatMap((u) => meses.map((m) => ({ u, m })))
  const fechs = await Promise.all(pares.map(({ u, m }) => apiService.getCampanhaFechamento(Number(ano), m, u, campanhaId)))
  const fechados = pares.filter((_, i) => fechs[i]?.status === 'fechado')
  if (fechados.length) throw new Error(`mês já conferido em ${fechados.map(({ u, m }) => `${nomeUn(u)} (${MESES[m - 1]?.label})`).join(', ')}; reabra para mudar a regra`)
}
// Janela Editar / Adicionar cargo → regras da empresa com a função alterada (ou criada com a chave k).
function aplicarEdicaoCargo(regras, unidade, ed, { nome, cargos, quadro, empresas, foraVinculo, semanal }, k) {
  let r = regras
  const por = (caminho, v) => { r = comValor(r, caminho, v) }
  if (semanal != null) por(['resultadoSemanal', unidade, k], semanal) // resultado semanal × só mensal
  if (!ed.area) por(['quadroLinha', unidade, k], quadro)
  if (empresas) por(['empresasResultado', unidade, k], empresas) // empresas que compõem o resultado
  if (foraVinculo) por(['linhasForaVinculo', k], foraVinculo) // outras empresas em que a função NÃO vale
  if (ed.novo) por(['gruposBonus', unidade, k], { nome, cargos, meta: 0, supermeta: null, ...(ed.area ? { area: ed.area } : {}) })
  else if (ed.linha.grupo) por(['gruposBonus', unidade, k], { ...(regras.gruposBonus?.[unidade]?.[k] || {}), nome, cargos })
  else {
    por(ed.linha.cargos, cargos)
    if (nome && nome !== ed.linha.nome) por(['nomesLinha', unidade, k], nome)
  }
  return r
}
// Tabela de faixas de pagamento (sempre ao menos uma faixa).
function TabelaFaixas({ lista, onMudar }) {
  const mudar = (id, campo, v) => onMudar(lista.map((x) => (x.id === id ? { ...x, [campo]: v } : x)))
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="bg-slate-50 border-y border-slate-200">
            <th className={`${TH} w-10`} aria-label="Remover" />
            <th className={`${TH} text-left`}>Atingimento ≥</th>
            <th className={`${TH} text-left`}>e menor que</th>
            <th className={`${TH} text-left`}>% aplicado sobre o bônus</th>
            <th className={`${TH} text-left`}>Aplicar sobre</th>
          </tr>
        </thead>
        <tbody>
          <tr className="border-b border-slate-100 text-slate-500">
            <td className="p-2" />
            <td className="p-2">—</td>
            <td className="p-2 tabular-nums">&lt; {lista.length ? pctTxt(lista[0].min) : '—'}</td>
            <td className="p-2 tabular-nums">0,00%</td>
            <td className="p-2" />
          </tr>
          {lista.map((f, i) => {
            const prox = lista[i + 1]
            return (
              <tr key={f.id} className="border-b border-slate-100 last:border-0">
                <td className="p-1.5 text-center">
                  <button type="button" onClick={() => onMudar(lista.filter((x) => x.id !== f.id))} disabled={lista.length <= 1}
                    title="Remover esta faixa" aria-label={`Remover faixa a partir de ${pctTxt(f.min)}`}
                    className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:text-red-600 hover:border-red-200 disabled:opacity-40 disabled:cursor-not-allowed">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
                <td className="p-1.5"><PctInput rotulo="Atingimento maior ou igual a" value={f.min} onChange={(v) => mudar(f.id, 'min', v)} /></td>
                <td className="p-2 tabular-nums text-slate-600 whitespace-nowrap">{prox ? <>&lt; {pctTxt(prox.min)}</> : 'sem limite'}</td>
                <td className="p-1.5"><PctInput rotulo="% aplicado sobre o bônus" value={f.paga} onChange={(v) => mudar(f.id, 'paga', v)} /></td>
                <td className="p-1.5">
                  <select aria-label="Aplicar o percentual sobre" value={f.base || 'meta'} onChange={(e) => mudar(f.id, 'base', e.target.value)}
                    className="text-xs p-1.5 border border-slate-200 rounded bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500">
                    <option value="meta">Meta</option>
                    <option value="supermeta">Supermeta</option>
                  </select>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// Linhas a gravar quando se edita em "Todas as empresas": { [empresa]: regras }. lojas = [{ id, regras (antes), segue }],
// rascunhos = { [id]: regras (depois) }, lidas = { [id]: regras gravadas } das empresas de origem.
// Cada loja alterada grava a sua linha; o que é da regra compartilhada vai também para a linha da origem.
function linhasParaGravar(lojas, rascunhos, lidas) {
  const mudadas = lojas.filter((d) => JSON.stringify(d.regras) !== JSON.stringify(rascunhos[d.id]))
  const saida = Object.fromEntries(mudadas.map((d) => [d.id, rascunhos[d.id]]))
  for (const d of mudadas) {
    const origens = [...new Set(Object.values(d.segue || {}))]
    if (!origens.length) continue
    Object.assign(saida, levarParaOrigem(Object.fromEntries(origens.map((o) => [o, saida[o] || lidas[o]])), d.segue, d.regras, rascunhos[d.id], d.id))
  }
  return saida
}

// Aba Regras em "Todas as empresas": todos os cargos da campanha numa tabela só, com a empresa embaixo do
// nome. Cargo com a mesma regra em várias lojas ocupa uma linha; regra diferente, linha própria.
// Editável (28/12/2026): alterar uma linha muda todas as empresas listadas nela.
function RegrasTodas({ podeEditarRegras = false, slotAcoes = null, onSalvar, campanha, semCalendario, nomeMes, ano, mes, lojas, nomeEmpresa, siglaEmpresa = {}, cargosLista }) {
  const { id: campanhaId, unidades: participantes, periodo: periodoCampanha } = useContext(CampanhaCtx)
  const [dados, setDados] = useState(null) // null = carregando
  const [erro, setErro] = useState(null)
  const [rascunhos, setRascunhos] = useState({}) // { [empresa]: regras em edição }
  const [secaoAberta, setSecaoAberta] = useState(null) // quadro em edição: null | 'chave' | 'bonus' | 'faixas'
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState(null)
  const [editor, setEditor] = useState(null) // { novo: true } | { f } (linha da tabela)
  const [versao, setVersao] = useState(0)
  const ids = lojas.map((x) => x.id).join(',')
  useEffect(() => {
    let vivo = true
    setDados(null)
    setErro(null)
    setSecaoAberta(null)
    Promise.all(ids.split(',').map((id) => carregarRegrasEfetivas(Number(ano), Number(mes), id, campanhaId, true, periodoCampanha).then((r) => ({ id, ...r }))))
      .then((l) => { if (vivo) { setRascunhos(Object.fromEntries(l.map((d) => [d.id, d.regras]))); setDados(l) } })
      .catch((err) => { if (vivo) setErro(err.message || String(err)) })
    return () => { vivo = false }
  }, [ano, mes, ids, campanhaId, versao, periodoCampanha])
  useEffect(() => { setMsg(null) }, [ano, mes, ids, campanhaId])
  if (erro) return <p className="text-xs text-red-600">Não foi possível carregar as regras: {erro}</p>
  if (!dados) return <CarregandoLoja />

  const nomeUn = (id) => CAMPANHA.unidades.find((x) => x.id === id)?.nome || id
  const nomeLoja = (id) => { const x = lojas.find((l) => l.id === id); return nomeEmpresa[x?.empresaId] || x?.nome || id }
  const comRegras = dados.filter((d) => d.linha?.dados || Object.keys(d.segue || {}).length)
  const semRegras = dados.filter((d) => !comRegras.includes(d))
  const ras = (id) => rascunhos[id]
  const alterado = comRegras.some((d) => JSON.stringify(d.regras) !== JSON.stringify(ras(d.id)))
  // Junta as lojas com conteúdo igual, na ordem em que aparecem: [{ lojas: [ids], itens }]. O agrupamento usa as
  // regras GRAVADAS (não as em edição), para a linha não pular enquanto se digita.
  const juntar = (itens) => {
    const m = new Map()
    for (const { loja, chave: ch, item } of itens) {
      const chave = JSON.stringify(ch)
      if (!m.has(chave)) m.set(chave, { chave, lojas: [], itens: [] })
      m.get(chave).lojas.push(loja)
      m.get(chave).itens.push(item)
    }
    return [...m.values()]
  }
  // Sempre as siglas, mesmo quando a regra vale para todas (usuário, 28/12/2026).
  const siglaDe = (id) => siglaEmpresa[lojas.find((x) => x.id === id)?.empresaId] || nomeLoja(id)
  const txtLojas = (l) => l.map(siglaDe).join(' · ')
  const selosLojas = (l) => <span className="flex flex-wrap gap-1">{l.map((id) => <SiglaLoja key={id} loja={{ sigla: siglaDe(id), nome: nomeLoja(id) }} />)}</span>
  const cargosDe = (regras, id, l) => {
    const salvos = l.cargos ? lerCaminho(regras, l.cargos) : null
    return Array.isArray(salvos) ? salvos : cargosPadraoDaLinha(l.k, regras, id, cargosLista)
  }
  const assinatura = (regras, id, l) => {
    const cfg = cfgQuadroDaLinha(regras, id, l.k)
    return [l.nome, bonusAlvoDe(regras, id, l.k), cfg.quadro, cfg.individual, !!cfg.mensal, cfg.empresas?.length > 1 ? cfg.empresas : null, cargosDe(regras, id, l), regras.pesosBlocos]
  }
  const funcoes = juntar(comRegras.flatMap(({ id, regras }) => linhasBonus(ras(id), id, CAMPANHA.unidades).map((l) => {
    const gravada = linhasBonus(regras, id, CAMPANHA.unidades).find((x) => x.k === l.k)
    return { loja: id, chave: gravada ? assinatura(regras, id, gravada) : ['nova', l.k], item: { id, l, nomeGravado: gravada?.nome || l.nome } }
  })))
  // Mesma função junta, mesmo quando a regra muda de uma loja para outra.
  const ordem = [...new Set(funcoes.map((f) => f.itens[0].nomeGravado))]
  funcoes.sort((x, y) => ordem.indexOf(x.itens[0].nomeGravado) - ordem.indexOf(y.itens[0].nomeGravado))
  const agrupar = (de) => juntar(comRegras.map(({ id, regras }) => ({ loja: id, chave: de(regras, id), item: id })))
  const chaves = agrupar((g) => [g.regrasChave?.atingimentoMinimo, periodicidadeDe(g)])
  const divisoes = agrupar((g) => g.pesosBlocos || {})
  const faixas = agrupar((g, id) => (faixasDe(g, id) || []).map(({ min, paga, base }) => [min, paga, base === 'supermeta' ? 1 : 0]))
  const semCal = lojas.filter((x) => semCalendario?.includes(x.id))

  // ── Edição ──
  const aberto = (q) => podeEditarRegras && secaoAberta === q
  // mudar: aplica fn(regras, id) nas empresas da linha/quadro.
  const mudar = (idsMudar, fn) => { setRascunhos((x) => ({ ...x, ...Object.fromEntries(idsMudar.map((id) => [id, fn(x[id], id)])) })); setMsg(null) }
  const travaDe = (regras, id, k, campo) => {
    const t = regras.bonusBloqueado?.[id] || {}
    const meta = !!t[`${k}:meta`] || t[k] === true
    return campo === 'meta' ? meta : meta || !!t[`${k}:super`]
  }
  const mudarValor = (f, campo, v) => mudar(f.lojas, (g, id) => {
    const { l } = f.itens.find((x) => x.id === id)
    let novo = g
    if (travaDe(g, id, l.k, campo)) { // trava antiga ("sem valor") sai ao digitar
      const t = { ...(g.bonusBloqueado?.[id] || {}) }
      delete t[l.k]; delete t[`${l.k}:super`]
      if (campo === 'meta') delete t[`${l.k}:meta`]
      novo = comValor(novo, ['bonusBloqueado', id], t)
    }
    return comValor(novo, l[campo], v)
  })
  const segueDe = (id) => dados.find((d) => d.id === id)?.segue?.bonus || null
  const propria = (id, k) => !!segueDe(id) && (ras(id).linhasProprias || []).includes(k)
  const existeNaOrigem = (id, k) => {
    const g = dados.find((d) => d.id === id)?.linhasMes?.find((x) => x.unidade === segueDe(id))?.dados
    return !!(REGRAS_PADRAO.funcoes?.[k] || g?.gruposBonus?.[segueDe(id)]?.[k])
  }
  const podeExcluir = (f) => f.itens.every(({ id, l }) => !propria(id, l.k) || !existeNaOrigem(id, l.k))
  const excluir = async (f) => {
    if (!await confirmar(`Excluir o cargo "${f.itens[0].l.nome}" e as metas dele?\n\nEle sai de: ${f.lojas.map(nomeUn).join(', ')}. Clique em Salvar para gravar.`)) return
    setSecaoAberta('bonus')
    mudar(f.lojas, (g, id) => {
      const { l } = f.itens.find((x) => x.id === id)
      if (!l.grupo) return comValor(g, ['linhasRemovidas', id, l.k], true)
      const resto = { ...(g.gruposBonus?.[id] || {}) }
      delete resto[l.k]
      const sem = comValor(g, ['gruposBonus', id], resto)
      return propria(id, l.k) ? { ...sem, linhasProprias: sem.linhasProprias.filter((k) => k !== l.k) } : sem
    })
  }
  // Empresas que dividem o mesmo Bônus-alvo (origem + quem segue).
  const raiz = (id) => segueDe(id) || id
  const grupoDe = (id) => {
    const o = raiz(id)
    const linha = dados.flatMap((d) => d.linhasMes || []).find((x) => x.unidade === o)
    const lista = [o, ...(linha?.dados?.vinculos?.bonus || [])]
    return UNIDADES_VINCULO.filter((x) => lista.includes(x) && participantes.includes(x))
  }
  const linhaEditada = editor?.f || null
  // "Vale também em" só quando a linha é uma função compartilhada (mesma chave, sem valor próprio).
  const compartilhada = !!linhaEditada && linhaEditada.itens.every(({ id, l }) => l.k === linhaEditada.itens[0].l.k && !propria(id, l.k) && raiz(id) === raiz(linhaEditada.lojas[0]))
  const seguidorasEditor = editor?.novo ? comRegras.map((d) => d.id) : compartilhada ? grupoDe(linhaEditada.lojas[0]) : []
  const salvarEditor = (d) => {
    setEditor(null)
    setSecaoAberta('bonus')
    const { foraVinculo: fora, ...resto } = d
    if (!editor.novo) {
      mudar(linhaEditada.lojas, (g, id) => {
        const { l } = linhaEditada.itens.find((x) => x.id === id)
        // Quadro da própria casa (ex.: Gerente Filial - Dourados) continua o de cada loja.
        const quadro = l.k === linhaEditada.itens[0].l.k ? trocarQuadroDaCasa({ q: resto.quadro }, linhaEditada.lojas[0], id).q : resto.quadro
        return aplicarEdicaoCargo(g, id, { linha: l }, { ...resto, quadro, foraVinculo: fora }, l.k)
      })
      return
    }
    const k = novaChaveGrupo()
    const marcadas = seguidorasEditor.filter((id) => !(fora || []).includes(id))
    // Cria uma vez por regra compartilhada (na origem, se marcada; senão na 1ª loja marcada) e marca onde não vale.
    for (const o of new Set(marcadas.map(raiz))) {
      const doGrupo = marcadas.filter((id) => raiz(id) === o)
      const base = doGrupo.includes(o) ? o : doGrupo[0]
      // Empresa do grupo sem acesso para este usuário acompanha a regra.
      const foraGrupo = grupoDe(base).filter((id) => (fora || []).includes(id))
      mudar([base], (g, id) => aplicarEdicaoCargo(g, id, { novo: true }, { ...resto, foraVinculo: foraGrupo }, k))
    }
  }
  const mesRegraDe = (id) => dados.find((d) => d.id === id)?.periodoDe || Number(mes)
  const mesesDaRegra = mesesDoPeriodo(periodicidadeDe(comRegras[0]?.regras), mesRegraDe(comRegras[0]?.id))
  const periodoTxt = textoPeriodo(mesesDaRegra, ano)
  const pbDe = (id) => ras(id).pesosBlocos || {}
  const somaDivisao = (id) => ['companhia', 'departamento', 'individual'].reduce((t, k) => t + (Number(pbDe(id)[k]) || 0), 0)
  const salvar = async () => {
    if (!await confirmar(`Gravar as mudanças da regra da campanha?\n\nValem para ${periodoTxt}, em todas as empresas de cada linha ou quadro alterado.`)) return false
    setSalvando(true)
    setMsg(null)
    try {
      const mudadas = comRegras.filter((d) => JSON.stringify(d.regras) !== JSON.stringify(ras(d.id)))
      const origens = [...new Set(mudadas.flatMap((d) => Object.values(d.segue || {})))]
      const lidas = {}
      for (const o of origens) {
        const m = mesRegraDe(mudadas.find((d) => Object.values(d.segue || {}).includes(o)).id)
        const linha = await apiService.getCampanhaRegras(Number(ano), m, o, campanhaId)
        if (!linha?.dados) throw new Error(`as regras de ${nomeUn(o)} não foram encontradas`)
        lidas[o] = mesclarRegras(REGRAS_PADRAO, linha.dados)
      }
      const gravar = linhasParaGravar(comRegras, rascunhos, lidas)
      // Todas as empresas que leem alguma das linhas gravadas.
      const afetadas = [...new Set(Object.keys(gravar).flatMap((id) => [id, ...grupoDe(id)]))]
      await exigirMesesAbertos({ ano, meses: mesesDaRegra, empresas: afetadas, campanhaId, nomeUn })
      const mesDe = (id) => (comRegras.some((d) => d.id === id) ? mesRegraDe(id) : mesRegraDe(mudadas.find((d) => Object.values(d.segue || {}).includes(id)).id))
      // Regra compartilhada (origens) primeiro; depois a linha de cada loja.
      for (const id of Object.keys(gravar).sort((x, y) => origens.includes(y) - origens.includes(x))) await onSalvar(id, gravar[id], mesDe(id))
      setMsg({ erro: false, txt: `Salvo — ${periodoTxt}.` })
      setVersao((n) => n + 1)
      return true
    } catch (err) {
      setMsg({ erro: true, txt: `Não foi possível salvar: ${err.message || err}` })
      return false
    } finally {
      setSalvando(false)
    }
  }
  const alternarSecao = async (q) => {
    if (secaoAberta && alterado) { await salvar(); return } // grava e fecha (a tela relê as regras)
    setSecaoAberta(secaoAberta === q ? null : q)
  }
  const cancelar = () => { setRascunhos(Object.fromEntries(dados.map((d) => [d.id, d.regras]))); setMsg(null); setSecaoAberta(null) }
  const botoesQuadro = (q) => podeEditarRegras && (
    <BotoesEditarQuadro nome={QUADROS_VINCULO[q]} aberto={aberto(q)} alterado={alterado} salvando={salvando} onAlternar={() => alternarSecao(q)} onCancelar={cancelar} />
  )
  const barra = msg && <span className={`text-xs ${msg.erro ? 'text-red-600' : 'text-emerald-700'}`}>{msg.txt}</span>
  const NUM = 'p-2 text-right tabular-nums whitespace-nowrap'
  const nSemanas = campanha.semanas.length || 1
  const parte = (v, peso, porSemana = null) => (v == null ? '—' : (
    <>
      {moedaBR((Number(v) || 0) * (Number(peso) || 0))}
      {porSemana != null && <span className="block text-[10px] text-slate-400">{porSemana ? `${moedaBR(((Number(v) || 0) * (Number(peso) || 0)) / nSemanas)}/sem` : 'mensal'}</span>}
    </>
  ))
  return (
    <div className="space-y-5">
      {slotAcoes ? createPortal(barra, slotAcoes) : barra}
      <ComoFunciona mes={mes} lojas={lojas.filter((x) => !semRegras.some((d) => d.id === x.id)).map((x) => ({ id: x.id, regras: ras(x.id) }))}
        iguais={chaves.length === 1 && faixas.length === 1 && divisoes.length === 1} />
      {!podeEditarRegras && <p className="text-xs text-slate-500">🔒 Somente visualização — seu grupo de acesso não pode editar as regras.</p>}
      {semRegras.length > 0 && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
          ⚠️ Sem regras salvas para <b>{semRegras.map((d) => nomeLoja(d.id)).join(', ')}</b> neste mês.
        </p>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        <section className={`${CARD} p-4 space-y-3`}>
          <h2 className="text-sm font-bold text-slate-900">Semanas de {nomeMes}/{ano}</h2>
          {semCal.length > 0 && (
            <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">
              Calendário de {ano} não gerado para {semCal.map((x) => x.nome).join(', ')} — usando seg–sex = 1 e sábado = 0,5 até ser gerado.
            </p>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-y border-slate-200">
                  <th className={`${TH} text-left`}>Semana</th>
                  <th className={`${TH} text-left`}>Período</th>
                  {lojas.map((x) => <th key={x.id} className={`${TH} text-right`} title={`Dias úteis — ${nomeLoja(x.id)}`}>{x.nome}</th>)}
                </tr>
              </thead>
              <tbody>
                {campanha.semanas.map((sm) => (
                  <tr key={sm.id} className="border-b border-slate-100">
                    <td className="p-2 font-semibold text-slate-700 whitespace-nowrap">Sem {sm.id.slice(1)}</td>
                    <td className="p-2 text-slate-600 whitespace-nowrap">{sm.label}</td>
                    {lojas.map((x) => <td key={x.id} className="p-2 text-right tabular-nums">{diasFmt(pesoSemana(sm, x.id))}</td>)}
                  </tr>
                ))}
                <tr className="bg-slate-50 font-semibold">
                  <td className="p-2 text-slate-900" colSpan={2}>Total do mês (dias úteis)</td>
                  {lojas.map((x) => <td key={x.id} className="p-2 text-right tabular-nums">{diasFmt(pesoTotal(campanha, x.id))}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <section className={`${CARD} p-4 space-y-3`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Regras-chave</h2>
            {botoesQuadro('chave')}
          </div>
          {chaves.map((g) => {
            const m = ras(g.lojas[0]).regrasChave?.atingimentoMinimo || {}
            const mudarMinimo = (campo, v) => mudar(g.lojas, (x) => comValor(x, ['regrasChave', 'atingimentoMinimo', campo], v))
            const pagamento = periodicidadeDe(ras(g.lojas[0]))
            return (
              <div key={g.chave} className="min-w-0">
                {chaves.length > 1 && <div className="mb-1">{selosLojas(g.lojas)}</div>}
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-y border-slate-200">
                      <th className={`${TH} text-left`}>Regra</th><th className={`${TH} text-left`}>Valor</th><th className={`${TH} text-center w-28`}>Considerar</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-100">
                      <td className="p-2 text-slate-700">
                        Para liberar as bonificações, o <b>% de atingimento do mês</b> precisa ser de no mínimo
                      </td>
                      <td className="p-1.5"><fieldset disabled={!aberto('chave')} className="min-w-0"><PctInput rotulo="% de atingimento mínimo para liberar as bonificações" value={m.valor} onChange={(v) => mudarMinimo('valor', v)} /></fieldset></td>
                      <td className="p-2 text-center"><fieldset disabled={!aberto('chave')} className="min-w-0"><Interruptor ligado={!!m.ativo} rotulo="Considerar a regra de atingimento mínimo" onChange={(v) => mudarMinimo('ativo', v)} /></fieldset></td>
                    </tr>
                    <tr>
                      <td className="p-2 text-slate-700"><b>Período da campanha</b><span className="block text-[10px] text-slate-500 mt-0.5">Definido no cadastro da campanha</span></td>
                      <td className="p-2 font-semibold text-slate-800">{PERIODICIDADES.find((x) => x.v === pagamento)?.label}</td>
                      <td className="p-2 text-center"><SelosMeses meses={mesesDoPeriodo(pagamento, mes)} /></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )
          })}
        </section>
      </div>
      <section className={`${CARD} p-4 space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Bônus-alvo - Serviços</h2>
          {botoesQuadro('bonus')}
        </div>
        <div className="space-y-3 min-w-0">
        {divisoes.map((g) => {
          const soma = somaDivisao(g.lojas[0])
          const certo = Math.abs(soma - 1) < 0.0001
          return (
            <fieldset key={g.chave} disabled={!aberto('bonus')} className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600 min-w-0">
              <span className="font-semibold text-slate-700">Divisão do bônus{divisoes.length > 1 ? ` (${txtLojas(g.lojas)})` : ''}:</span>
              {[['companhia', 'Bloco 1 - Corporativo'], ['departamento', 'Bloco 2 - Departamental'], ['individual', 'Bloco 3 - Serviços']].map(([k, rot]) => (
                <label key={k} className="inline-flex items-center gap-1.5"><span>{rot}</span>
                  <PctInput rotulo={`% do bônus para o ${rot}`} value={pbDe(g.lojas[0])[k] ?? 0} onChange={(v) => mudar(g.lojas, (x) => comValor(x, ['pesosBlocos', k], v))} />
                </label>
              ))}
              <span className={`font-semibold ${certo ? 'text-emerald-700' : 'text-red-600'}`}>= {pctTxt(soma)} {certo ? '✔' : '(precisa somar 100%)'}</span>
            </fieldset>
          )
        })}
        {!funcoes.length ? <p className="text-xs text-slate-500">Nenhum cargo com bônus nas empresas.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-t border-slate-200">
                  <th rowSpan={2} className={`${TH} w-9 border-b border-slate-200`} aria-label="Ações" />
                  <th rowSpan={2} className={`${TH} text-left align-bottom border-b border-slate-200`}>Cargo</th>
                  <th colSpan={4} className={`${TH} text-center border-l border-slate-200`}>Meta</th>
                  <th colSpan={4} className={`${TH} text-center border-l border-slate-200`}>Supermeta</th>
                </tr>
                <tr className="bg-slate-50 border-b border-slate-200">
                  {['meta', 'super'].map((g) => (
                    <React.Fragment key={g}>
                      <th className={`${TH} text-right border-l border-slate-200`}>Total</th>
                      <th className={`${TH} text-right`} title="Bloco 1 - Corporativo">B1</th>
                      <th className={`${TH} text-right`} title="Bloco 2 - Departamental">B2</th>
                      <th className={`${TH} text-right bg-blue-50/60`} title="Bloco 3 - Serviços">B3</th>
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {funcoes.map((f) => {
                  const { id, l } = f.itens[0]
                  const g = ras(id)
                  const cfg = cfgQuadroDaLinha(g, id, l.k)
                  const cargos = cargosDe(g, id, l)
                  const pb = pbDe(id)
                  const soma = cfg.empresas?.length > 1 ? cfg.empresas : null
                  return (
                    <tr key={f.chave} className="border-b border-slate-100 last:border-0">
                      <td className="p-1.5 text-center">
                        <MenuFuncao nome={l.nome} cargos={cargos} itens={!podeEditarRegras ? [] : [
                          { rotulo: 'Editar', icone: Pencil, onClick: () => setEditor({ f }), dica: `Editar em ${f.lojas.map(nomeUn).join(', ')}` },
                          // Valor próprio de uma loja: lá, na empresa, é "Voltar à regra de todas".
                          ...(podeExcluir(f) ? [{ rotulo: 'Excluir', icone: Trash2, perigo: true, onClick: () => excluir(f), dica: `Excluir de ${f.lojas.map(nomeUn).join(', ')}` }] : []),
                        ]} />
                      </td>
                      <td className="p-2 font-medium text-slate-700">
                        {l.nome}
                        <span className="my-1 block">{selosLojas(f.lojas)}</span>
                        <span className={`block text-[10px] font-normal ${cfg.quadro ? 'text-slate-400' : 'text-amber-600'}`}>
                          {cfg.quadro ? `Bloco 3 - Serviços / ${nomeProprio(cfg.quadro)}${cfg.individual ? ' · individual' : ''}` : 'Sem quadro do Bloco 3'}
                          {soma && ` · soma ${soma.map(nomeUn).join(' + ')}`}
                        </span>
                      </td>
                      {['meta', 'supermeta'].map((campo) => {
                        const v = !l[campo] || travaDe(g, id, l.k, campo) ? null : (lerCaminho(g, l[campo]) ?? null)
                        return (
                          <React.Fragment key={campo}>
                            <td className="p-1.5 text-right border-l border-slate-100">
                              {l[campo] && <MoedaInput rotulo={`${campo === 'meta' ? 'Meta' : 'Supermeta'} — ${l.nome}`} disabled={!aberto('bonus')} value={v} onChange={(x) => mudarValor(f, campo, x)} />}
                            </td>
                            <td className={`${NUM} text-slate-600`}>{parte(v, pb.companhia)}</td>
                            <td className={`${NUM} text-slate-600`}>{parte(v, pb.departamento)}</td>
                            <td className={`${NUM} text-blue-800 bg-blue-50/40`}>{parte(v, pb.individual, !cfg.mensal)}</td>
                          </React.Fragment>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        </div>
        {podeEditarRegras && (
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setEditor({ novo: true })} disabled={salvando}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-blue-700 border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed">
              <Plus className="h-3.5 w-3.5" /> Adicionar cargo
            </button>
            {botoesQuadro('bonus')}
          </div>
        )}
      </section>
      {editor && (
        <EditorCargos cargosLista={cargosLista} novo={!!editor.novo} linha={linhaEditada?.itens[0].l || null}
          quadroInicial={linhaEditada ? cfgQuadroDaLinha(ras(linhaEditada.lojas[0]), linhaEditada.lojas[0], linhaEditada.itens[0].l.k) : { bloco: 'servicos', quadro: '', individual: false }}
          grupo={linhaEditada?.itens[0].l.grupo ? ras(linhaEditada.lojas[0]).gruposBonus?.[linhaEditada.lojas[0]]?.[linhaEditada.itens[0].l.k] : null}
          selecionados={linhaEditada ? cargosDe(ras(linhaEditada.lojas[0]), linhaEditada.lojas[0], linhaEditada.itens[0].l) : []}
          // Quadro que soma empresas: só editável com a linha de uma empresa (cada loja tem a sua soma).
          unidades={!linhaEditada || linhaEditada.lojas.length > 1 ? [] : campanha.unidades}
          empresasIniciais={linhaEditada ? (empresasResultadoDe(ras(linhaEditada.lojas[0]), linhaEditada.lojas[0], linhaEditada.itens[0].l.k) || [linhaEditada.lojas[0]]) : []}
          seguidoras={seguidorasEditor} exigeUma foraIniciais={linhaEditada ? (ras(linhaEditada.lojas[0]).linhasForaVinculo?.[linhaEditada.itens[0].l.k] || []) : []}
          semanalInicial={linhaEditada ? !cfgQuadroDaLinha(ras(linhaEditada.lojas[0]), linhaEditada.lojas[0], linhaEditada.itens[0].l.k).mensal : true}
          onCancelar={() => setEditor(null)} onSalvar={salvarEditor} />
      )}
      <section className={`${CARD} p-4 space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Faixas de pagamento</h2>
          {botoesQuadro('faixas')}
        </div>
        {faixas.map((g) => {
          const lista = faixasDe(ras(g.lojas[0]), g.lojas[0]) || []
          const gravarLista = (v) => mudar(g.lojas, (x, id) => comValor(x, ['faixasUnidade', id], v))
          return (
            <fieldset key={g.chave} disabled={!aberto('faixas')} className="space-y-2 min-w-0">
              {faixas.length > 1 && selosLojas(g.lojas)}
              <TabelaFaixas lista={lista} onMudar={gravarLista} />
              {podeEditarRegras && (
                <button type="button" onClick={() => gravarLista([...lista, novaFaixa(lista)])} title={aberto('faixas') ? undefined : 'Clique na engrenagem para editar'}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-blue-700 border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed">
                  <Plus className="h-3.5 w-3.5" /> Adicionar faixa
                </button>
              )}
            </fieldset>
          )
        })}
      </section>
    </div>
  )
}

function AbaRegras({ siglaEmpresa = {}, cargosLista = [], permRegras = {}, mesFechado = false, onSalvarOutra, mesDaRegra,
  vinculos = { segue: {}, linhasMes: [] }, onDesvincular = null, regrasDoPeriodo = null, slotAcoes, campanha, unidade, semCalendario, nomeMes, ano, mes, regras, onSalvar, origemRegras, nomeEmpresa }) {
  const { id: campanhaId, unidades: participantesIds } = useContext(CampanhaCtx)
  const unidades = unidade === 'TRUCKS' ? campanha.unidades : campanha.unidades.filter((u) => u.id === unidade)
  const semCal = unidades.filter((u) => semCalendario.includes(u.id))

  // Meses em que a regra vale: o trimestre/bimestre inteiro, ou só o mês.
  const periodoTxt = textoPeriodo(mesesDoPeriodo(periodicidadeDe(regras), mesDaRegra), ano)
  // Rascunho do Bônus-alvo: acompanha as regras carregadas do mês; salvar grava para o mês escolhido.
  const [rascunho, setRascunho] = useState(regras)
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState(null)
  // Edição por quadro (Regras-chave, Bônus-alvo, Faixas): engrenagem abre, Salvar grava e fecha.
  // secaoAberta: null (tudo travado) | 'chave' | 'bonus' | 'faixas' | 'todas' (Zerar / Copiar do mês
  // anterior mexem em tudo). Fecha ao trocar empresa/mês ou depois de gravar.
  const [secaoAberta, setSecaoAberta] = useState(null)
  useEffect(() => { setRascunho(regras); setMsg(null); setSecaoAberta(null) }, [regras])
  const alterado = JSON.stringify(rascunho) !== JSON.stringify(regras)
  const linhas = linhasBonus(rascunho, unidade, campanha.unidades)
  // Todas as funções no Bônus-alvo - Serviços (o antigo bloco "Garantias" foi juntado aqui).
  const linhasServicos = linhas
  const valorSuper = (l) => {
    const v = lerCaminho(rascunho, l.supermeta)
    return v // só o valor digitado (sem preencher 120% da Meta automaticamente)
  }
  // Qualquer mudança no rascunho (inclusive Zerar / Copiar do mês anterior) abre a edição: para gravar,
  // basta fechá-lo.
  const alterar = (caminho, v) => { setRascunho((r) => comValor(r, caminho, v)); setMsg(null); setSecaoAberta((x) => x || 'todas') }
  // Bônus-alvo é do mês: por semana = valor ÷ nº de semanas do mês (5 semanas ÷ 5, 4 semanas ÷ 4).
  const nSemanas = campanha.semanas.length || 1
  const porSemana = (v) => `R$ ${moedaTxt((Number(v) || 0) / nSemanas)}`
  // Ordenação da coluna Função na tabela do Bônus-alvo (null | 'asc' | 'desc') — abre sempre de A a Z.
  const [ordemFuncao, setOrdemFuncao] = useState('asc')
  // Cargos de cada linha do Bônus-alvo (quem participa). Sem lista salva, mostra a regra padrão da função.
  const [editorCargos, setEditorCargos] = useState(null) // { linha } | { novo: true }
  // Quadro do Bloco 3 (Matriz de KPIs) de cada linha: Serviços ou Peças + o quadro (ex.: CONSULTOR DE SERVIÇOS).
  const quadroDaLinha = (l) => cfgQuadroDaLinha(rascunho, unidade, l.k)
  // Empresa da tela (filtro de empresa do editor de cargos abre nela); CAIOBÁ TRUCKS = todas.
  const empresaIdTela = campanha.unidades.find((x) => x.id === unidade)?.empresaId || ''
  const cargosDaLinha = (l) => {
    const salvo = lerCaminho(rascunho, l.cargos)
    if (Array.isArray(salvo)) return salvo
    return cargosPadraoDaLinha(l.k, rascunho, unidade, cargosLista)
  }
  const salvarCargos = (ed, dados) => {
    const k = ed.novo ? novaChaveGrupo() : ed.linha.k
    setRascunho((r) => aplicarEdicaoCargo(r, unidade, ed, dados, k))
    setMsg(null)
    setSecaoAberta((x) => x || 'bonus')
  }
  // (Sem "Copiar para os próximos meses": em bimestre/trimestre as regras do 1º mês já valem no período.)

  // Excluir uma linha do Bônus-alvo: grupo criado é apagado; função fixa é marcada como removida
  // (some da tabela e da Apuração/Resultado/Pagamento desta empresa e mês). Vale depois de Salvar.
  const excluirLinha = async (l) => {
    const outras = lojasDaFuncao(l).iguais
    const onde = outras.length ? `Este cargo também está em ${outras.map(nomeUn).join(', ')} e será excluído de todas.` : 'Ela deixa de aparecer nesta empresa.'
    if (!await confirmar(`Excluir o cargo "${l.nome}" e as metas dele do Bônus-alvo?\n\n${onde}\n\nVale para Resultado e Pagamento (${periodoTxt}). Clique em Salvar para gravar.`)) return
    if (l.grupo) { removerGrupo(l.k); return }
    alterar(['linhasRemovidas', unidade, l.k], true)
  }
  const removerGrupo = (k) => {
    const resto = { ...(rascunho.gruposBonus?.[unidade] || {}) }
    delete resto[k]
    alterar(['gruposBonus', unidade], resto)
  }
  // Divisão do bônus entre os blocos (Bloco 1/2/3 da Matriz) — precisa somar 100%.
  const pb = rascunho.pesosBlocos || {}
  const somaBlocos = (Number(pb.companhia) || 0) + (Number(pb.departamento) || 0) + (Number(pb.individual) || 0)
  const somaBlocosOk = Math.abs(somaBlocos - 1) < 0.0001
  // Células B1, B2 e B3 de Meta/Supermeta: valor do mês (parte do bloco) e, embaixo, por semana.
  const BLOCOS_BONUS = [['companhia', 'B1'], ['departamento', 'B2'], ['individual', 'B3']]
  // mensal: função só com resultado mensal — sem o valor por semana embaixo do Bloco 3.
  const celulasBlocos = (v, mensal = false) => BLOCOS_BONUS.map(([k, rot]) => {
    const cls = `p-2 text-right tabular-nums whitespace-nowrap ${k === 'individual' ? 'text-blue-800 bg-blue-50/40' : 'text-slate-600'}`
    if (v == null) return <td key={k} className={cls}>—</td>
    const parte = (Number(v) || 0) * (Number(pb[k]) || 0)
    return (
      <td key={k} className={cls} title={`${rot} (${pctTxt(Number(pb[k]) || 0)})${k === 'individual' && mensal ? ' · resultado mensal' : ''}`}>
        R$ {moedaTxt(parte)}
        {k === 'individual' && (mensal
          ? <span className="block text-[10px] text-slate-400">mensal</span>
          : <span className="block text-[10px] text-slate-400">R$ {moedaTxt(parte / nSemanas)}/sem</span>)}
      </td>
    )
  })
  // Regra compartilhada: empresas que usam o mesmo quadro (a de origem e as do "Vale também para"), sem esta.
  const nomeUn = (id) => campanha.unidades.find((x) => x.id === id)?.nome || id
  const siglaUn = (id) => siglaEmpresa[CAMPANHA.unidades.find((x) => x.id === id)?.empresaId] || nomeUn(id)
  const linhasMes = vinculos.linhasMes || []
  const grupoDoQuadro = (q) => {
    const origem = vinculos.segue?.[q]
    const lista = origem ? [origem, ...(linhasMes.find((x) => x.unidade === origem)?.dados?.vinculos?.[q] || [])] : (rascunho.vinculos?.[q] || [])
    return UNIDADES_VINCULO.filter((id) => id !== unidade && participantesIds.includes(id) && lista.includes(id))
  }
  // Funções de cada uma das outras lojas (regras gravadas), para avisar onde mais o cargo está.
  const funcoesOutras = useMemo(() => UNIDADES_VINCULO.filter((id) => id !== unidade && participantesIds.includes(id)).map((id) => {
    const linha = linhasMes.find((x) => x.unidade === id)
    if (!linha) return { id, proprias: [], linhas: [] }
    const { regras: efetivas } = aplicarVinculos(regrasDaLinha(linha, id, campanhaId), id, linhasMes)
    return { id, proprias: efetivas.linhasProprias || [], linhas: linhasBonus(efetivas, id, CAMPANHA.unidades) }
  }), [vinculos, unidade, participantesIds, campanhaId]) // eslint-disable-line react-hooks/exhaustive-deps
  // iguais: lojas em que é a MESMA regra (mudou aqui, muda lá); separadas: mesmo cargo com valor próprio.
  const lojasDaFuncao = (l) => {
    const grupo = grupoDoQuadro('bonus')
    const minha = (rascunho.linhasProprias || []).includes(l.k)
    const iguais = [], separadas = []
    for (const o of funcoesOutras) {
      if (!minha && grupo.includes(o.id) && !o.proprias.includes(l.k) && o.linhas.some((x) => x.k === l.k)) iguais.push(o.id)
      else if (o.linhas.some((x) => normNome(x.nome) === normNome(l.nome))) separadas.push(o.id)
    }
    return { iguais, separadas }
  }
  // Quadros compartilhados que mudaram → { nomes dos quadros, empresas afetadas }.
  const alcanceDaMudanca = () => {
    const mudou = (x, y) => JSON.stringify(x ?? null) !== JSON.stringify(y ?? null)
    const segueB = vinculos.segue?.bonus
    const semOutros = ({ regrasChave: _c, faixasUnidade: _f, faixasGarantias: _g, vinculos: _v, empresasResultado: _e, ...resto }) => resto // eslint-disable-line no-unused-vars
    const quadros = [
      mudou(regras.regrasChave, rascunho.regrasChave) && 'chave',
      (segueB ? Object.keys(levarParaOrigem({ [segueB]: {} }, { bonus: segueB }, regras, rascunho, unidade)).length > 0 : mudou(semOutros(regras), semOutros(rascunho))) && 'bonus',
      (mudou(regras.faixasUnidade, rascunho.faixasUnidade) || mudou(regras.faixasGarantias, rascunho.faixasGarantias)) && 'faixas',
    ].filter((q) => q && grupoDoQuadro(q).length)
    return { quadros, empresas: UNIDADES_VINCULO.filter((id) => quadros.some((q) => grupoDoQuadro(q).includes(id))) }
  }
  const salvar = async () => {
    const alcance = alcanceDaMudanca()
    if (alcance.quadros.length && !await confirmar(`Gravar a mudança em todas as empresas?\n\nEm ${alcance.quadros.map((q) => QUADROS_VINCULO[q]).join(', ')} a regra é a mesma para ${[unidade, ...alcance.empresas].map(nomeUn).join(', ')}. O que foi alterado aqui vale para todas (nos cargos, só onde o cargo existe e não tem valor próprio).`)) return false
    setSalvando(true)
    try {
      await exigirMesesAbertos({ ano, meses: mesesDoPeriodo(periodicidadeDe(regras), mesDaRegra), empresas: [unidade, ...alcance.empresas], campanhaId, nomeUn })
      // Quadros que esta empresa segue: a mudança é gravada na regra compartilhada (linha da origem, relida agora).
      const origens = [...new Set(Object.values(vinculos.segue || {}))]
      if (origens.length) {
        const dados = {}
        for (const o of origens) {
          const linha = await apiService.getCampanhaRegras(Number(ano), mesDaRegra, o, campanhaId)
          if (!linha?.dados) throw new Error(`as regras de ${nomeUn(o)} não foram encontradas em ${nomeMes}/${ano}`)
          dados[o] = mesclarRegras(REGRAS_PADRAO, linha.dados)
        }
        for (const [o, novas] of Object.entries(levarParaOrigem(dados, vinculos.segue, regras, rascunho, unidade))) {
          await onSalvarOutra(o, novas)
        }
      }
      await onSalvar(rascunho)
      setMsg({ erro: false, txt: `Salvo para ${alcance.empresas.length ? [unidade, ...alcance.empresas].map(nomeUn).join(', ') : nomeEmpresa} — ${periodoTxt}.` })
      return true
    } catch (err) {
      setMsg({ erro: true, txt: `Não foi possível salvar: ${err.message || err}` })
      return false
    } finally {
      setSalvando(false)
    }
  }
  // Edição de um quadro: fechado = campos travados; abrir libera só esse quadro (se outro estava aberto
  // com mudanças, grava antes); fechar grava as regras (se algo mudou) e trava. Se a gravação falhar,
  // continua aberto com a mensagem de erro.
  // Quadro compartilhado também é editável aqui: a mudança vale para todas as empresas dele (salvar).
  const podeEditar = (s) => secaoAberta === 'todas' || secaoAberta === s
  const segueBonus = !!vinculos.segue?.bonus
  const linhasProprias = new Set(rascunho.linhasProprias || [])
  const podeEditarLinha = () => permRegras.editar && podeEditar('bonus')
  const alternarSecao = async (s) => {
    if (podeEditar(s)) {
      if (alterado && !(await salvar())) return
      setSecaoAberta(null)
      return
    }
    if (secaoAberta && alterado && !(await salvar())) return
    setSecaoAberta(s)
    setMsg(null)
  }

  // Zerar valores (aba inteira desta empresa), só no rascunho — vale depois de Salvar:
  //   Regras-chave: sem valor e "Considerar" desligado;
  //   Bônus-alvo: Meta e Supermeta em branco (linha continua aparecendo — ver
  //               linhasBonus: linha com trava registrada não some com valor 0);
  //   Faixas de pagamento: nenhuma faixa.
  const zerarValores = () => {
    setRascunho(regrasZeradas(rascunho, unidade, campanha.unidades))
    setSecaoAberta('todas')
    setMsg({ erro: false, txt: 'Valores zerados — clique em Salvar para gravar.' })
  }

  // Zerar valores de TODAS as empresas (CG, DOU, TL, CS e CAIOBÁ TRUCKS) no mês/ano selecionado:
  // mesma limpeza do "Zerar valores", já GRAVADA em cada empresa (pede confirmação). Outros meses
  // não são afetados.
  const [zerandoTodas, setZerandoTodas] = useState(false)
  const zerarTodas = async () => {
    const empresas = campanha.unidades.map((x) => ({ id: x.id, nome: x.nome })).filter((x) => participantesIds.includes(x.id))
    if (!await confirmar(`Zerar Regras-chave, Bônus-alvo e Faixas de TODAS as empresas (${empresas.map((x) => x.nome).join(', ')}) em ${nomeMes}/${ano}?\n\nOs valores são apagados e gravados na hora. Outros meses não são afetados.`)) return
    setZerandoTodas(true)
    setMsg(null)
    try {
      for (const e of empresas) {
        if (e.id === unidade) continue
        const linha = await apiService.getCampanhaRegras(Number(ano), Number(mes), e.id, campanhaId)
        await onSalvarOutra(e.id, regrasZeradas(regrasDaLinha(linha, e.id, campanhaId), e.id, campanha.unidades))
      }
      // A empresa aberta grava pelo Salvar normal (atualiza a tela junto).
      await onSalvar(regrasZeradas(rascunho, unidade, campanha.unidades))
      setMsg({ erro: false, txt: `Valores zerados e salvos em todas as empresas (${nomeMes}/${ano}).` })
    } catch (err) {
      setMsg({ erro: true, txt: `Não foi possível zerar todas: ${err.message || err}` })
    } finally {
      setZerandoTodas(false)
    }
  }

  // Copiar do mês anterior: traz as regras gravadas desta empresa no mês anterior (Bônus-alvo,
  // travas e Faixas). Sem nada salvo nesse mês, avisa. Vale depois de Salvar.
  const [copiando, setCopiando] = useState(false)
  const anterior = Number(mes) === 1 ? { ano: Number(ano) - 1, mes: 12 } : { ano: Number(ano), mes: Number(mes) - 1 }
  const nomeMesAnterior = `${MESES[anterior.mes - 1].label}/${anterior.ano}`
  const copiarMesAnterior = async () => {
    setCopiando(true)
    setMsg(null)
    try {
      const linha = await apiService.getCampanhaRegras(anterior.ano, anterior.mes, unidade, campanhaId)
      if (!linha?.dados) {
        setMsg({ erro: true, txt: `Nada salvo em ${nomeMesAnterior} para ${nomeEmpresa}.` })
        return
      }
      setRascunho(mesclarRegras(REGRAS_PADRAO, linha.dados))
      setSecaoAberta('todas')
      const deOnde = linha.unidade === 'GERAL' ? 'regra geral' : nomeEmpresa
      setMsg({ erro: false, txt: `Copiado de ${MESES[Number(linha.mes) - 1]?.label}/${linha.ano} (${deOnde}) — clique em Salvar para gravar.` })
    } catch (err) {
      setMsg({ erro: true, txt: `Não foi possível copiar: ${err.message || err}` })
    } finally {
      setCopiando(false)
    }
  }

  // Copiar valores para todas as empresas: pega o que está na tela desta empresa (mesmo sem salvar) —
  // Regras-chave, Bônus-alvo (Meta, Supermeta e cadeados de cada função) e Faixas — e GRAVA nas demais
  // empresas do mesmo mês/ano, mantendo o resto das regras de cada uma. Esta empresa continua
  // precisando do Salvar. CAIOBÁ TRUCKS fica de fora (só tem o Gerente Geral, com bônus por unidade).
  const [copiandoTodas, setCopiandoTodas] = useState(false)
  const outrasEmpresas = campanha.unidades.filter((x) => x.id !== unidade)
  const copiarParaTodas = async () => {
    const nomes = outrasEmpresas.map((x) => x.nome).join(', ')
    if (!await confirmar(`Copiar Regras-chave, Bônus-alvo e Faixas desta tela para ${nomes} em ${nomeMes}/${ano}?\n\nIsso substitui esses valores já salvos nessas empresas.`)) return
    setCopiandoTodas(true)
    setMsg(null)
    try {
      const funcoes = ['consultor', 'mecanico', 'box', 'prog', 'gerente']
      const travasOrigem = rascunho.bonusBloqueado?.[unidade] || {}
      for (const destino of outrasEmpresas) {
        const linha = await apiService.getCampanhaRegras(Number(ano), Number(mes), destino.id, campanhaId)
        let r = regrasDaLinha(linha, destino.id, campanhaId)
        for (const k of funcoes) {
          if (!rascunho.funcoes?.[k]) continue
          r = comValor(r, ['funcoes', k, 'alvo', destino.id], rascunho.funcoes[k].alvo?.[unidade] ?? 0)
          const sup = rascunho.funcoes[k].supermeta?.[unidade]
          if (sup !== undefined) r = comValor(r, ['funcoes', k, 'supermeta', destino.id], sup)
        }
        if (rascunho.funcoes?.chefe?.valores) r = comValor(r, ['funcoes', 'chefe', 'valores'], rascunho.funcoes.chefe.valores)
        r = comValor(r, ['bonusBloqueado', destino.id], travasOrigem)
        r = comValor(r, ['regrasChave'], rascunho.regrasChave || {})
        if (rascunho.pesosBlocos) r = comValor(r, ['pesosBlocos'], rascunho.pesosBlocos)
        if (rascunho.gruposBonus?.[unidade]) r = comValor(r, ['gruposBonus', destino.id], rascunho.gruposBonus[unidade])
        r = comValor(r, ['faixasUnidade', destino.id], faixasDe(rascunho, unidade) || [])
        r = comValor(r, ['faixasGarantias', destino.id], rascunho.faixasGarantias?.[unidade] || [])
        await onSalvarOutra(destino.id, r)
      }
      setMsg({ erro: false, txt: `Copiado e salvo em ${nomes} (${nomeMes}/${ano}).${alterado ? ' Esta empresa ainda precisa do Salvar para gravar as próprias mudanças.' : ''}` })
    } catch (err) {
      setMsg({ erro: true, txt: `Não foi possível copiar para todas: ${err.message || err}` })
    } finally {
      setCopiandoTodas(false)
    }
  }

  // Engrenagem no título de cada quadro: abre a edição; aberto mostra Salvar e Cancelar.
  const cancelar = () => { setRascunho(regras); setMsg(null); setSecaoAberta(null) }
  const botoesSecao = (s) => permRegras.editar && (
    <BotoesEditarQuadro nome={QUADROS_VINCULO[s]} aberto={podeEditar(s)} alterado={alterado} salvando={salvando} onAlternar={() => alternarSecao(s)} onCancelar={cancelar} />
  )

  // Vínculo do quadro (embaixo do título de cada quadro):
  //  · esta empresa SEGUE outra → aviso "Segue a regra de X" + "Cadastro independente" (desvincula);
  //  · senão → "Vale também para": empresas marcadas passam a seguir este quadro (grava no Salvar).
  //    Fica de fora quem já segue outra origem neste quadro, ou quem é origem dele para outras empresas.
  // Valor próprio por função (loja que segue o Bônus-alvo de outra): a função passa a usar os valores
  // desta empresa — começa com os que estava seguindo — e o quadro abre para editar; ao
  // fechar, grava. "Voltar a seguir" desfaz.
  const usarValorProprioLinha = (l) => {
    alterar(['linhasProprias'], [...linhasProprias, l.k])
    setSecaoAberta('bonus')
    setMsg({ erro: false, txt: `"${l.nome}" com valor próprio — edite e clique em Salvar para gravar.` })
  }
  // Dados da empresa de origem do Bônus-alvo (para saber se uma função existe lá).
  const origemBonusDados = segueBonus ? (vinculos.linhasMes || []).find((x) => x.unidade === vinculos.segue.bonus)?.dados : null
  // Função criada só nesta loja: some daqui (grupo e marca de valor próprio).
  const excluirFuncaoDaLoja = async (l) => {
    if (!await confirmar(`Excluir o cargo "${l.nome}" de ${nomeEmpresa}?`)) return
    removerGrupo(l.k)
    alterar(['linhasProprias'], [...linhasProprias].filter((k) => k !== l.k))
    setSecaoAberta('bonus')
    setMsg({ erro: false, txt: `"${l.nome}" excluída — clique em Salvar para gravar.` })
  }
  const voltarASeguirLinha = async (l) => {
    if (!await confirmar(`"${l.nome}" volta a usar os valores de ${nomeUn(vinculos.segue.bonus)} nesta empresa?`)) return
    alterar(['linhasProprias'], [...linhasProprias].filter((k) => k !== l.k))
    setSecaoAberta('bonus')
    setMsg({ erro: false, txt: `"${l.nome}" volta a seguir ${nomeUn(vinculos.segue.bonus)} — clique em Salvar para gravar.` })
  }
  const [desvinculando, setDesvinculando] = useState(null)
  const usarRegraPropria = async (q) => {
    if (!await confirmar(`Cadastro independente em ${QUADROS_VINCULO[q]} de ${nomeEmpresa} (${nomeMes}/${ano})?\n\nA empresa deixa de seguir ${nomeUn(vinculos.segue[q])}: os valores de hoje ficam gravados nela e passam a ser editados aqui.`)) return
    setDesvinculando(q)
    setMsg(null)
    try {
      await onDesvincular?.(q, rascunho)
    } catch (err) {
      setMsg({ erro: true, txt: `Não foi possível desvincular: ${err.message || err}` })
    } finally {
      setDesvinculando(null)
    }
  }
  const controleVinculo = (q) => {
    if (!UNIDADES_VINCULO.includes(unidade)) return null
    const origem = vinculos.segue?.[q]
    // Quadro compartilhado: com quem + o botão "Cadastro independente".
    if (origem) {
      const aviso = (
        <span className="inline-flex items-center gap-1 text-[11px] text-violet-800"><Link2 className="h-3.5 w-3.5 shrink-0" />
          <span>Mesma regra de <b>{grupoDoQuadro(q).map(nomeUn).join(', ')}</b>: o que mudar aqui muda em todas.</span>
        </span>
      )
      if (!permRegras.editar || mesFechado) return aviso
      return (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {aviso}
          <button type="button" onClick={() => usarRegraPropria(q)} disabled={!!desvinculando}
            title="Separar: este quadro passa a ter regra só desta empresa, sem afetar as outras"
            className="inline-flex items-center gap-1 rounded border border-violet-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-violet-800 hover:bg-violet-100 disabled:opacity-50">
            {desvinculando === q ? <Loader2 className="h-3 w-3 animate-spin" /> : <Unlink className="h-3 w-3" />} Cadastro independente
          </button>
        </div>
      )
    }
    const marcadas = rascunho.vinculos?.[q] || []
    const outras = UNIDADES_VINCULO.filter((id) => id !== unidade && participantesIds.includes(id))
    // Quem já segue outra origem neste quadro / quem é origem dele.
    const segueOutra = (id) => (vinculos.linhasMes || []).find((l) => l.unidade !== unidade && l.unidade !== id && (l.dados?.vinculos?.[q] || []).includes(id))?.unidade
    const ehOrigem = (id) => ((vinculos.linhasMes || []).find((l) => l.unidade === id)?.dados?.vinculos?.[q] || []).length > 0
    // Bimestre/trimestre: o "Vale também para" é definido no 1º mês do período e vale nos seguintes.
    const doPeriodo = vinculos.vinculoDe
    const editavel = permRegras.editar && podeEditar(q) && !doPeriodo
    const alternar = (id) => alterar(['vinculos', q], UNIDADES_VINCULO.filter((x) => (x === id ? !marcadas.includes(x) : marcadas.includes(x))))
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1 font-semibold text-slate-700"><Link2 className="h-3.5 w-3.5" /> Vale também para:</span>
        {outras.map((id) => {
          const outra = segueOutra(id)
          const origemDeOutras = ehOrigem(id)
          const bloqueada = !!outra || origemDeOutras
          return (
            <label key={id} className={`inline-flex items-center gap-1 ${bloqueada ? 'text-slate-400' : ''}`}
              title={outra ? `${nomeUn(id)} já segue ${nomeUn(outra)} neste quadro` : origemDeOutras ? `${nomeUn(id)} é origem deste quadro para outras empresas`
                : doPeriodo ? `Definido em ${MESES[doPeriodo - 1]?.label} (1º mês do período)` : !editavel ? 'Clique na engrenagem do quadro para mudar' : undefined}>
              <input type="checkbox" className="h-3.5 w-3.5" checked={marcadas.includes(id)} disabled={!editavel || bloqueada} onChange={() => alternar(id)} />
              {nomeUn(id)}{outra ? ` (segue ${nomeUn(outra)})` : ''}
            </label>
          )
        })}
      </div>
    )
  }

  // "Só esta empresa" não existe quando ela usa a regra compartilhada (iria para todas).
  const segueAlgo = Object.keys(vinculos.segue || {}).length > 0
  const botoesSalvar = (
    <div className="flex items-center gap-2">
      {msg && <span className={`text-xs ${msg.erro ? 'text-red-600' : 'text-emerald-700'}`}>{msg.txt}</span>}
      <MenuEngrenagem itens={[
        {
          permitido: permRegras.zerar && permRegras.editar && !segueAlgo,
          rotulo: 'Zerar valores (só esta empresa)', icone: Eraser, onClick: zerarValores,
          dica: `Limpa Regras-chave, Bônus-alvo (Meta/Supermeta em branco) e Faixas desta empresa só em ${nomeMes}/${ano}`,
        },
        {
          permitido: permRegras.zerarTodas,
          rotulo: 'Zerar valores de todas as empresas', icone: zerandoTodas ? Loader2 : Eraser, onClick: zerarTodas,
          desabilitado: zerandoTodas,
          dica: `Zera e grava todas as empresas só em ${nomeMes}/${ano}`,
        },
        { permitido: permRegras.copiarMes && permRegras.editar && !segueAlgo, rotulo: 'Copiar do mês anterior (só esta empresa)', icone: copiando ? Loader2 : Copy, onClick: copiarMesAnterior, desabilitado: copiando, dica: `Copiar as regras de ${nomeMesAnterior} desta empresa` },
        {
          permitido: permRegras.copiarTodas,
          rotulo: 'Copiar valores para todas as empresas', icone: copiandoTodas ? Loader2 : CopyPlus, onClick: copiarParaTodas,
          desabilitado: copiandoTodas || unidade === 'TRUCKS',
          dica: unidade === 'TRUCKS'
            ? 'Disponível nas abas das empresas (CAIOBÁ TRUCKS tem só o Gerente Geral)'
            : `Grava Regras-chave, Bônus-alvo e Faixas desta tela em ${outrasEmpresas.map((x) => x.nome).join(', ')} — ${nomeMes}/${ano}`,
        },
      ].filter((it) => it.permitido)} />
    </div>
  )

  // Faixas de pagamento DA ABA (empresa ou CAIOBÁ TRUCKS), gravadas em faixasUnidade[aba]; sem faixas
  // próprias, a aba mostra as gerais e a 1ª edição cria a cópia dela. "De" e "Percentual" editáveis;
  // Faixa = atingimento >= "De" e < início da faixa seguinte (a última não tem limite).
  // Ordem fixa (1ª, 2ª, 3ª, 4ª faixa) — sem reordenar pelo valor, senão a linha "pula" enquanto se digita.
  const faixas = faixasDe(rascunho, unidade) || []
  const adicionarFaixa = () => alterar(['faixasUnidade', unidade], [...faixas, novaFaixa(faixas)])
  // Empresas que compõem o resultado: a função soma os valores das empresas marcadas (ex.: garantista
  // de Campo Grande responde por Campo Grande + Chapadão do Sul). Gravado em empresasResultado[unidade][linha]
  // = ['CG', 'CS']; sem escolha salva, vale a própria empresa.
  const empresasDaLinha = (l) => empresasResultadoDe(rascunho, unidade, l.k) || [unidade]
  const nomesEmpresas = (ids) => ids.map((id) => campanha.unidades.find((x) => x.id === id)?.nome || id).join(' + ')

  // Tabela do Bônus-alvo: Serviços (com a parte de cada bloco) ou Garantias (só Meta e Supermeta).
  // Ordenação da coluna Função (só na tela; não muda a ordem gravada): null = ordem do cadastro,
  // 'asc' = A→Z, 'desc' = Z→A. Cada clique no título alterna.
  const ordenarLinhas = (lista) => (!ordemFuncao ? lista
    : [...lista].sort((a, b) => (ordemFuncao === 'asc' ? 1 : -1) * String(a.nome).localeCompare(String(b.nome), 'pt-BR')))
  const tabelaBonus = (lista, garantias = false) => (
    lista.length === 0 ? (
          <p className="text-xs text-slate-500">{garantias ? 'Nenhum cargo de Garantias nesta empresa.' : 'Nenhum cargo com bônus nesta empresa.'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-t border-slate-200">
                  <th rowSpan={2} className={`${TH} w-9 align-bottom border-b border-slate-200`} aria-label="Excluir" />
                  <th rowSpan={2} className={`${TH} text-left align-bottom border-b border-slate-200`}
                    aria-sort={ordemFuncao === 'asc' ? 'ascending' : ordemFuncao === 'desc' ? 'descending' : 'none'}>
                    <button type="button" onClick={() => setOrdemFuncao((o) => (o === null ? 'asc' : o === 'asc' ? 'desc' : null))}
                      title={ordemFuncao === null ? 'Ordenar de A a Z' : ordemFuncao === 'asc' ? 'Ordenar de Z a A' : 'Voltar à ordem do cadastro'}
                      className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-blue-700">
                      Cargo
                      {ordemFuncao === 'asc' ? <ArrowUp className="h-3 w-3" /> : ordemFuncao === 'desc' ? <ArrowDown className="h-3 w-3" /> : <ArrowUpDown className="h-3 w-3 text-slate-300" />}
                    </button>
                  </th>
                  <th colSpan={garantias ? 1 : 4} className={`${TH} text-center border-l border-slate-200`}>Meta</th>
                  <th colSpan={garantias ? 1 : 4} className={`${TH} text-center border-l border-slate-200`}>Supermeta</th>
                </tr>
                <tr className="bg-slate-50 border-b border-slate-200">
                  {['meta', 'super'].map((g) => (
                    <React.Fragment key={g}>
                      <th className={`${TH} text-right border-l border-slate-200`} title="Valor do mês">Total</th>
                      {!garantias && BLOCOS_BONUS.map(([k, rot]) => (
                        <th key={k} className={`${TH} text-right ${k === 'individual' ? 'bg-blue-50/60' : ''}`} title={k === 'individual' ? `Parte do ${rot} (mês e, embaixo, ÷ ${nSemanas} semanas)` : `Parte do ${rot} no mês (paga integralmente)`}>{rot}</th>
                      ))}
                    </React.Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ordenarLinhas(lista).map((l) => {
                  // Meta e Supermeta: campos sempre editáveis; apagar = em branco (sem bônus). As travas
                  // antigas (bonusBloqueado[unidade]: '<linha>:meta' / '<linha>:super' / '<linha>') ainda
                  // contam como "sem valor" e saem ao digitar um valor no campo.
                  const travas = rascunho.bonusBloqueado?.[unidade] || {}
                  const metaTravada = !!travas[`${l.k}:meta`] || travas[l.k] === true
                  const superTravada = metaTravada || !!travas[`${l.k}:super`]
                  const destravar = (campo) => {
                    if (campo === 'meta' ? !metaTravada : !superTravada) return
                    const t = { ...travas }
                    delete t[l.k] // formato antigo
                    if (campo === 'meta') { delete t[`${l.k}:meta`]; delete t[`${l.k}:super`] } else delete t[`${l.k}:super`]
                    alterar(['bonusBloqueado', unidade], t)
                  }
                  const editavelLinha = podeEditarLinha(l)
                  const propria = segueBonus && linhasProprias.has(l.k)
                  // Função criada só nesta loja (não existe na origem): Excluir em vez de "Voltar a seguir".
                  const soDaLoja = propria && l.grupo && !origemBonusDados?.gruposBonus?.[vinculos.segue.bonus]?.[l.k]
                  // Loja que segue o Bônus-alvo de outra: por função, "Usar valor próprio" / "Voltar a seguir".
                  const itensEngrenagem = !permRegras.editar ? [] : [
                    { rotulo: 'Editar', icone: Pencil, onClick: () => setEditorCargos({ linha: l }), dica: 'Editar descrição, quadro do Bloco 3, empresas do resultado e cargos vinculados' },
                    ...(!propria || soDaLoja ? [{ rotulo: 'Excluir', icone: Trash2, perigo: true, onClick: () => (soDaLoja ? excluirFuncaoDaLoja(l) : excluirLinha(l)), dica: `Excluir o cargo "${l.nome}" e as metas dele` }] : []),
                    ...(segueBonus && !propria ? [{ rotulo: 'Usar valor próprio neste cargo', icone: Unlink, onClick: () => usarValorProprioLinha(l), dica: 'Só este cargo deixa de acompanhar as outras empresas; os demais continuam iguais' }] : []),
                    ...(propria && !soDaLoja ? [{ rotulo: 'Voltar à regra de todas', icone: Link2, onClick: () => voltarASeguirLinha(l), dica: `Este cargo volta a usar os valores de ${nomeUn(vinculos.segue.bonus)}` }] : []),
                  ]
                  const onde = lojasDaFuncao(l)
                  return (
                    <tr key={l.k} className={`border-b border-slate-100 last:border-0 ${propria ? 'bg-violet-50/40' : ''}`}>
                      <td className="p-1.5 text-center">
                        <MenuFuncao nome={l.nome} cargos={l.cargos ? cargosDaLinha(l) : null} itens={itensEngrenagem} />
                      </td>
                      <td className="p-2 font-medium whitespace-nowrap text-slate-700">
                        {l.nome}
                        {propria && (
                          <span className="ml-2 text-[10px] font-semibold text-violet-700"
                            title={soDaLoja ? `Cargo só desta empresa (não existe em ${nomeUn(vinculos.segue.bonus)})` : `Este cargo não segue ${nomeUn(vinculos.segue.bonus)}: usa os valores desta empresa`}>
                            {soDaLoja ? 'só desta empresa' : 'valor próprio'}
                          </span>
                        )}
                        <span className="my-1 block"><SiglaLoja loja={{ sigla: siglaUn(unidade), nome: nomeEmpresa }} /></span>
                        {onde.iguais.length > 0 && (
                          <span className="block text-[10px] font-normal text-violet-700" title="É a mesma regra: alterar ou excluir aqui vale para todas">
                            Também em {onde.iguais.map(siglaUn).join(' · ')} — alterar aqui muda em todas
                          </span>
                        )}
                        {onde.separadas.length > 0 && (
                          <span className="block text-[10px] font-normal text-slate-400" title="Mesmo cargo, com regra separada: a mudança aqui não altera lá">
                            Também em {onde.separadas.map(siglaUn).join(' · ')} — com regra separada
                          </span>
                        )}
                        {/* Bloco/quadro da Matriz de KPIs desta função (escolhido na janela de Cargos). */}
                        {!garantias && (() => {
                          const q = quadroDaLinha(l)
                          return (
                            <span className={`block text-[10px] font-normal ${q.quadro ? 'text-slate-400' : 'text-amber-600'}`}>
                              {q.quadro ? `Bloco 3 - Serviços / ${nomeProprio(q.quadro)}${q.individual ? ' · individual' : ''}` : 'Sem quadro do Bloco 3'}
                              {q.empresas?.length > 1 && ` · soma ${nomesEmpresas(q.empresas)}`}
                            </span>
                          )
                        })()}
                      </td>
                      <td className="p-1.5 text-right border-l border-slate-100">
                        <MoedaInput rotulo={`Meta — ${l.nome}`} disabled={!editavelLinha}
                          value={metaTravada ? null : (lerCaminho(rascunho, l.meta) ?? null)}
                          onChange={(v) => { destravar('meta'); alterar(l.meta, v) }} />
                      </td>
                      {!garantias && celulasBlocos(metaTravada ? null : lerCaminho(rascunho, l.meta), !!quadroDaLinha(l).mensal)}
                      <td className="p-1.5 text-right border-l border-slate-100">
                        {l.supermeta && (
                          <MoedaInput rotulo={`Supermeta — ${l.nome}`} disabled={!editavelLinha}
                            value={superTravada ? null : (valorSuper(l) ?? null)}
                            onChange={(v) => { destravar('super'); alterar(l.supermeta, v) }} />
                        )}
                      </td>
                      {!garantias && celulasBlocos(!l.supermeta || superTravada ? null : valorSuper(l), !!quadroDaLinha(l).mensal)}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )
  )

  return (
    <div className="space-y-5">
      {/* Um só Salvar para a aba inteira (na linha das abas): grava as regras DESTA empresa para o mês/ano. */}
      {slotAcoes ? createPortal(botoesSalvar, slotAcoes) : <div className="flex justify-end">{botoesSalvar}</div>}
      <ComoFunciona mes={mes} lojas={[{ id: unidade, regras: rascunho }]} />
      {!permRegras.editar && (
        <p className="text-xs text-slate-500">
          {mesFechado ? `🔒 Somente visualização — ${nomeMes}/${ano} está conferido para esta empresa (reabra o mês para editar).`
              : '🔒 Somente visualização — seu grupo de acesso não pode editar as regras.'}
        </p>
      )}
      {/* Bloco normal (não "contents"): assim o espaçamento entre os quadros da aba funciona. */}
      <fieldset disabled={!permRegras.editar} className="space-y-5 min-w-0">
    <div className="grid grid-cols-1 gap-5">
    {/* Semanas e Regras-chave lado a lado; Bônus-alvo e Faixas abaixo. */}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
      <section className={`${CARD} p-4 space-y-3`}>
        <h2 className="text-sm font-bold text-slate-900">Semanas de {nomeMes}/{ano}</h2>
        {semCal.length > 0 && (
          <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1">
            Calendário de {ano} não gerado para {semCal.map((u) => u.nome).join(', ')} — usando seg–sex = 1 e sábado = 0,5 até ser gerado.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-y border-slate-200">
                <th className={`${TH} text-left`}>Semana</th>
                <th className={`${TH} text-left`}>Período</th>
                {unidades.map((u) => (
                  <th key={u.id} className={`${TH} text-right`}>{unidades.length > 1 ? u.nome : 'Dias úteis'}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {campanha.semanas.map((s) => (
                <tr key={s.id} className="border-b border-slate-100">
                  <td className="p-2 font-semibold text-slate-700 whitespace-nowrap">
                    Sem {s.id.slice(1)}
                  </td>
                  <td className="p-2 text-slate-600 whitespace-nowrap">{s.label}</td>
                  {unidades.map((u) => (
                    <td key={u.id} className="p-2 text-right tabular-nums">{diasFmt(pesoSemana(s, u.id))}</td>
                  ))}
                </tr>
              ))}
              <tr className="bg-slate-50 font-semibold">
                <td className="p-2 text-slate-900" colSpan={2}>Total do mês</td>
                {unidades.map((u) => (
                  <td key={u.id} className="p-2 text-right tabular-nums">{diasFmt(pesoTotal(campanha, u.id))}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Regras-chave: condições que liberam (ou não) as bonificações. Cada uma tem um seletor
          "Considerar" — desligada, não entra no cálculo. Gravadas em regras.regrasChave. */}
      <section className={`${CARD} p-4 space-y-3`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">Regras-chave</h2>
          {botoesSecao('chave')}
        </div>
        {controleVinculo('chave')}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-y border-slate-200">
                <th className={`${TH} text-left`}>Regra</th>
                <th className={`${TH} text-left`}>Valor</th>
                <th className={`${TH} text-center w-28`}>Considerar</th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                const r = rascunho.regrasChave?.atingimentoMinimo || {}
                const ativo = !!r.ativo
                return (
                  <tr className="border-b border-slate-100 last:border-0">
                    <td className={`p-2 ${ativo ? 'text-slate-700' : 'text-slate-400'}`}>
                      Para liberar as bonificações, o <b>% de atingimento do mês</b> precisa ser de no mínimo
                    </td>
                    <td className="p-1.5 text-left">
                      <fieldset disabled={!podeEditar('chave')} className="min-w-0">
                      <span className={`inline-flex items-center gap-1 ${ativo ? '' : 'opacity-50 pointer-events-none'}`}>
                        <PctInput rotulo="% de atingimento mínimo para liberar as bonificações" value={r.valor}
                          onChange={(v) => alterar(['regrasChave', 'atingimentoMinimo', 'valor'], v)} />
                        <button type="button" onClick={() => alterar(['regrasChave', 'atingimentoMinimo', 'valor'], null)}
                          title="Limpar valor" aria-label="Limpar o % de atingimento mínimo"
                          className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:bg-red-50 hover:text-red-600 hover:border-red-200">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                      </fieldset>
                    </td>
                    <td className="p-2 text-center">
                      <fieldset disabled={!podeEditar('chave')} className="min-w-0">
                      <Interruptor ligado={ativo} rotulo="Considerar a regra de atingimento mínimo"
                        onChange={(v) => alterar(['regrasChave', 'atingimentoMinimo', 'ativo'], v)} />
                      </fieldset>
                    </td>
                  </tr>
                )
              })()}
              {/* Período da campanha: escolhido ao criar a campanha (cadastro); aqui é só leitura. */}
              <tr className="border-b border-slate-100 last:border-0">
                <td className="p-2 text-slate-700"><b>Período da campanha</b><span className="block text-[10px] text-slate-500 mt-0.5">Definido no cadastro da campanha</span></td>
                <td className="p-2 font-semibold text-slate-800">{PERIODICIDADES.find((x) => x.v === periodicidadeDe(regras))?.label}</td>
                <td className="p-2 text-center">
                  <SelosMeses meses={mesesDoPeriodo(periodicidadeDe(regras), mes)} />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

      <section className={`${CARD} p-4 space-y-3`}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-bold text-slate-900">Bônus-alvo - Serviços</h2>
          {botoesSecao('bonus')}
        </div>
        {controleVinculo('bonus')}
        <fieldset disabled={!permRegras.editar} className="space-y-3 min-w-0">
        {/* Divisão do bônus entre os blocos da Matriz (iguais para todas as funções; gravado em
            regras.pesosBlocos). A parte de cada bloco é a base de cálculo daquele bloco — hoje só o
            Bloco 3 tem dados (Resultado e Pagamento usam a parte do Bloco 3). */}
        <fieldset disabled={!podeEditar('bonus')} className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600 min-w-0">
          <span className="font-semibold text-slate-700">Divisão do bônus:</span>
          {[['companhia', 'Bloco 1 - Corporativo'], ['departamento', 'Bloco 2 - Departamental'], ['individual', 'Bloco 3 - Serviços']].map(([k, rot]) => (
            <label key={k} className="inline-flex items-center gap-1.5">
              <span>{rot}</span>
              <PctInput rotulo={`% do bônus para o ${rot}`} value={rascunho.pesosBlocos?.[k] ?? 0}
                onChange={(v) => alterar(['pesosBlocos', k], v)} />
            </label>
          ))}
          <span className={`font-semibold ${somaBlocosOk ? 'text-emerald-700' : 'text-red-600'}`}>
            = {pctTxt(somaBlocos)} {somaBlocosOk ? '✔' : '(precisa somar 100%)'}
          </span>
        </fieldset>
        {tabelaBonus(linhasServicos)}
        </fieldset>
        {/* Novo grupo de cargos (não existe em CAIOBÁ TRUCKS, que só tem o Gerente Geral) + os botões do
            quadro (fora do fieldset travado, para continuar clicável). */}
        <div className="flex items-center gap-2">
          {unidade !== 'TRUCKS' && (
            <button type="button" onClick={() => setEditorCargos({ novo: true })} disabled={!permRegras.editar || salvando}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-blue-700 border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed">
              <Plus className="h-3.5 w-3.5" /> Adicionar cargo
            </button>
          )}
          {botoesSecao('bonus')}
        </div>
      </section>
    </div>
      {editorCargos && (
        <EditorCargos cargosLista={cargosLista} empresaPadrao={empresaIdTela} novo={!!editorCargos.novo} semQuadro={editorCargos.area === 'garantias'}
          quadroInicial={editorCargos.linha ? quadroDaLinha(editorCargos.linha) : { bloco: 'servicos', quadro: '', individual: false }} linha={editorCargos.linha || null}
          grupo={editorCargos.linha?.grupo ? rascunho.gruposBonus?.[unidade]?.[editorCargos.linha.k] : null}
          selecionados={editorCargos.linha ? cargosDaLinha(editorCargos.linha) : []}
          unidades={campanha.unidades} empresasIniciais={editorCargos.linha ? empresasDaLinha(editorCargos.linha) : [unidade]}
          seguidoras={vinculos.vinculoDe || (editorCargos.linha && linhasProprias.has(editorCargos.linha.k)) ? [] : grupoDoQuadro('bonus')}
          foraIniciais={editorCargos.linha ? (rascunho.linhasForaVinculo?.[editorCargos.linha.k] || []) : []}
          semanalInicial={editorCargos.linha ? !quadroDaLinha(editorCargos.linha).mensal : true}
          onCancelar={() => setEditorCargos(null)}
          onRemover={editorCargos.linha?.grupo && !linhasProprias.has(editorCargos.linha.k) ? () => { const l = editorCargos.linha; setEditorCargos(null); excluirLinha(l) } : null}
          onSalvar={(dados) => { salvarCargos(editorCargos, dados); setEditorCargos(null) }} />
      )}

      <section className={`${CARD} p-4 space-y-3`}>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-bold text-slate-900">Faixas de pagamento</h2>
          {botoesSecao('faixas')}
        </div>
        {controleVinculo('faixas')}
        <fieldset disabled={!podeEditar('faixas')} className="space-y-3 min-w-0">
        <TabelaFaixas lista={faixas} onMudar={(v) => alterar(['faixasUnidade', unidade], v)} />
        </fieldset>
        <div className="flex items-center gap-2">
          <button type="button" onClick={adicionarFaixa} disabled={!permRegras.editar || !podeEditar('faixas')}
            title={podeEditar('faixas') ? undefined : 'Clique na engrenagem para editar'}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-blue-700 border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed">
            <Plus className="h-3.5 w-3.5" /> Adicionar faixa
          </button>
          {botoesSecao('faixas')}
        </div>
      </section>
      </fieldset>
    </div>
  )
}
