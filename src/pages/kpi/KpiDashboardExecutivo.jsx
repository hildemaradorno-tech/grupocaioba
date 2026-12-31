import React, { useEffect, useMemo, useRef, useState } from 'react'
import { TrendingUp, Calculator, Activity, Wrench } from 'lucide-react'
import { useKpiYear } from '../../context/KpiYearContext'
import { useAuth } from '../../context/AuthContext'
import { useKpiData } from '../../hooks/useKpiData'
import { pesoDoPeriodo } from '../../components/kpi/PesosMes'
import { getPeriodData } from '../../utils/kpiPeriods'
import { funcionariosAtivos, quadroGerenteDoCargo, normNomeCadastro } from '../../components/kpi/useResponsavelQuadro'
import { PessoaSelector } from './KpiBloco3Servicos'
import {
  fetchBloco1Dre, fetchBloco2PosVenda, fetchMetasOperacional, fetchPesos,
  fetchBloco3PosVenda, fetchBloco3Servicos,
} from '../../services/kpiService'
import { montarLinhasBloco1, totalBloco1, BLOCO_PESOS as PESOS_BLOCO1 } from './KpiIndicadoresCorporativos'
import { montarLinhasBloco2, totalAreaBloco2, fetchBloco2SemMock, BLOCO_PESOS as PESOS_BLOCO2 } from './KpiIndicadoresOperacionais'
import { nomeIndicador } from '../../utils/kpiNomes'
import { PESOS_RESULTADOS } from '../../utils/kpiPesosResultados'
import { PeriodLegend } from '../../components/kpi/PeriodSelector'
import { useEmpresasDaf } from '../../components/kpi/EmpresasDafSelector'

// Sub-abas da aba Resultados (27/12/2026, mesmo modelo das abas do Bloco 2 - Departamental); lembrada na sessão.
// Cada sub-aba é uma permissão própria no Grupo de Acessos (29/12/2026).
const ABAS_RESULTADOS = [
  { key: 'vendas', label: 'Vendas', permKey: 'kpi/resultados/vendas' },
  { key: 'servicos', label: 'Serviços', permKey: 'kpi/resultados/servicos' },
  { key: 'pecas', label: 'Peças', permKey: 'kpi/resultados/pecas' },
]
const CHAVE_ABA_RESULTADOS = 'kpi-matriz-resultados-aba'

// Resultados (27/12/2026, pedido do usuário) — Pós-Vendas com os números da própria Matriz DAF:
//   Corporativo  = TOTAL do Bloco 1 - Corporativo (todas as Trucks)
//   Departamental = Total da aba Serviços do Bloco 2 - Departamental (todas as empresas DAF)
//   Individual   = TOTAL do quadro do Bloco 3 do funcionário escolhido (padrão: o gerente das empresas marcadas)
// Pesos fixos 20 / 30 / 50. Contrib. = % Ating. × Peso; Total Consolidado = soma das Contrib. (27/12/2026).
// Vendas e Peças continuam sem dados (ainda não ligados).
// Pesos das linhas em src/utils/kpiPesosResultados.js — o Bloco 1 fica travado no do Corporativo.
const PESOS_LINHA = PESOS_RESULTADOS
// Exportados para a aba Resultados da Matriz Honda (30/12/2026), mesma tabela e contas.
export const VAZIO = { q1: null, q2: null, q3: null, q4: null, fy: null }
export const SEM_DADOS = [
  { bloco: 'Corporativo', peso: PESOS_LINHA.Corporativo, ...VAZIO },
  { bloco: 'Departamental', peso: PESOS_LINHA.Departamental, ...VAZIO },
  { bloco: 'Individual', peso: PESOS_LINHA.Individual, ...VAZIO },
]

// Mesmos ícones das abas da Matriz (KpiMatriz.jsx).
const ICONE_DA_ABA = { bloco1: TrendingUp, bloco2: Activity, 'bloco3-servicos': Wrench }
const PERIODS = ['q1', 'q2', 'q3', 'q4', 'fy']
const PERIOD_LABELS = { q1: 'Q1', q2: 'Q2', q3: 'Q3', q4: 'Q4', fy: 'Total do Ano' }

// Seletor Funcionário (29/12/2026, pedido do usuário): todos os funcionários ATIVOS da Caiobá Trucks (ou das empresas
// marcadas), nenhum pré-selecionado. O quadro do Bloco 3 vem do cargo: gerentes (quadro próprio), consultor de
// serviços e mecânico (pelo nome); outros cargos não têm quadro individual no Bloco 3 (linha sem valor).
const QUADRO_CONSULTOR = 'CONSULTOR DE SERVIÇOS'
const QUADRO_MECANICO = 'MECÂNICO'
function quadroDoFuncionario(cargo, empresa) {
  const g = quadroGerenteDoCargo(cargo, empresa)
  if (g && g !== 'GERENTE DE PROCESSOS E QUALIDADE') return g
  const c = normNomeCadastro(cargo)
  if (/^CONSULTOR (?!DE PLANO)/.test(c)) return QUADRO_CONSULTOR
  if (/^MECANICO/.test(c)) return QUADRO_MECANICO
  return g // Processos e Qualidade (quadro próprio) ou null
}

// Mesma conta do Bloco 3 (KpiBloco3Servicos / KpiBloco3PosVenda).
function calcAtingBloco3(orientacao, meta, realizado) {
  if (realizado === null || realizado === undefined || meta === null || meta === undefined) return null
  if (orientacao === '<') {
    if (realizado <= 0) return 1
    return meta === 0 ? 0 : meta / realizado
  }
  if (meta === 0) return null
  return realizado / meta
}
function detalheQuadroBloco3(quadro, p, year) {
  return (quadro?.kpis || []).map(k => {
    const d = getPeriodData(k, p) || {}
    const a = calcAtingBloco3(k.orientacao, d.meta ?? null, d.realizado ?? null)
    const peso = pesoDoPeriodo(k, p, year)
    return {
      nome: nomeIndicador(k.indicador, quadro.tituloGerente), metrica: k.metrica, orientacao: k.orientacao,
      meta: d.meta ?? null, realizado: d.realizado ?? null, ating: a, peso: peso ?? null,
      contrib: a !== null && peso != null ? a * peso : null,
    }
  })
}
export function totalQuadroBloco3(quadro, p, year) {
  if (!quadro) return null
  const contribs = detalheQuadroBloco3(quadro, p, year).map(l => l.contrib).filter(v => v !== null)
  return contribs.length ? contribs.reduce((s, v) => s + v, 0) : null
}

function pct(val) {
  if (val === null || val === undefined) return '–'
  return `${(val * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
}

// Resultados (27/12/2026, pedido do usuário): cada linha mostra o % Ating. do bloco e a Contribuição = % Ating. × Peso
// (ex.: Departamental 64,99% × 30% = 19,50%). Total Consolidado = soma das contribuições (linha sem valor conta 0).
const contribLinha = (r, p) => (r[p] == null ? null : r[p] * r.peso)
function totalConsolidado(rows, p) {
  const cs = rows.map(r => contribLinha(r, p)).filter(v => v !== null)
  return cs.length ? cs.reduce((a, b) => a + b, 0) : null
}

// Calculadora ao lado do valor: mostra a conta feita (abre/fecha no clique, fecha ao clicar fora).
function Calculadora({ titulo, linhas, resultado }) {
  const [aberta, setAberta] = useState(false)
  const caixa = useRef(null)
  useEffect(() => {
    if (!aberta) return undefined
    const fora = (e) => { if (caixa.current && !caixa.current.contains(e.target)) setAberta(false) }
    const esc = (e) => { if (e.key === 'Escape') setAberta(false) }
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc) }
  }, [aberta])
  return (
    <span ref={caixa} className="relative inline-flex">
      <button type="button" onClick={() => setAberta(a => !a)} title="Ver a conta" aria-label="Ver a conta"
        className={`rounded p-0.5 ${aberta ? 'bg-blue-100 text-blue-700' : 'text-slate-400 hover:bg-slate-100 hover:text-blue-700'}`}>
        <Calculator className="h-3.5 w-3.5" />
      </button>
      {aberta && (
        <span className="absolute right-0 top-full z-30 mt-1 w-max min-w-[220px] rounded-lg border border-slate-200 bg-white p-3 text-left shadow-lg">
          <span className="block text-[11px] font-semibold text-slate-700 mb-1.5">{titulo}</span>
          {linhas.map((l, i) => (
            <span key={i} className="flex justify-between gap-4 text-[11px] text-slate-600">
              <span>{l.rotulo}</span><span className="font-mono">{l.valor}</span>
            </span>
          ))}
          <span className="mt-1.5 flex justify-between gap-4 border-t border-slate-200 pt-1.5 text-[11px] font-bold text-slate-800">
            <span>Resultado</span><span className="font-mono">{resultado}</span>
          </span>
        </span>
      )}
    </span>
  )
}

function badgeClass(val) {
  if (val === null || val === undefined) return 'bg-slate-100 text-slate-400'
  if (val >= 1.0) return 'bg-emerald-100 text-emerald-700'
  if (val >= 0.8) return 'bg-amber-100 text-amber-700'
  return 'bg-red-100 text-red-700'
}

export function VerticalTable({ title, rows, extraIndividual = null, carregando = false, onAbrir = null, orientacao = null }) {
  const th = 'px-2 py-2 font-medium text-slate-500 text-center'
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex items-center gap-2 rounded-t-xl">
        <TrendingUp className="h-4 w-4 text-blue-500" />
        <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
        {carregando && <span className="text-[11px] text-slate-400">carregando…</span>}
        {/* Orientação ao usuário (29/12/2026): em todas as abas (Vendas, Serviços e Peças). */}
        {orientacao || (
          <span className="ml-2 inline-flex items-center gap-1 text-[11px] text-slate-500">
            Clique em <Calculator className="h-3.5 w-3.5 text-slate-400" /> para ver a fórmula do peso e nos ícones
            <TrendingUp className="h-3.5 w-3.5 text-slate-400" /> <Activity className="h-3.5 w-3.5 text-slate-400" /> <Wrench className="h-3.5 w-3.5 text-slate-400" />
            para ver os detalhes do Corporativo, Departamental e Individual.
          </span>
        )}
      </div>
      <div className="overflow-x-auto pb-24 -mb-24">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200">
              <th className="text-left px-4 py-2.5 font-medium text-slate-500 w-36">Bloco</th>
              <th className={`${th} w-16`}>Peso</th>
              {PERIODS.map(p => <th key={p} className={`${th} border-l border-slate-200`}>% Ating. {PERIOD_LABELS[p]}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                <td className="px-4 py-2.5 font-medium text-slate-700">
                  <div>{row.bloco}</div>
                  {row.bloco === 'Individual' && extraIndividual && <div className="mt-1 font-normal">{extraIndividual}</div>}
                </td>
                <td className="px-2 py-2.5 text-center text-slate-500">{(row.peso * 100).toFixed(0)}%</td>
                {PERIODS.map(p => {
                  // Valor da célula = % Ating. do bloco × Peso (a conta fica na calculadora, 27/12/2026); a cor segue o
                  // atingimento do bloco. Clique = abre o bloco de origem em outra aba, no mesmo período.
                  const contrib = contribLinha(row, p)
                  const clicavel = onAbrir && row.link && contrib !== null
                  const cls = `inline-block px-2 py-0.5 rounded-full text-xs ${badgeClass(row[p])}`
                  return (
                    <React.Fragment key={p}>
                      <td className="px-2 py-2.5 text-center border-l border-slate-100">
                        <span className="inline-flex items-center gap-1">
                          <span className={cls}>{pct(contrib)}</span>
                          {contrib !== null && (
                            <Calculadora titulo={`${row.bloco} — ${PERIOD_LABELS[p]}`}
                              linhas={[
                                { rotulo: '% Ating. do bloco', valor: pct(row[p]) },
                                { rotulo: '× Peso', valor: `${(row.peso * 100).toFixed(0)}%` },
                              ]}
                              resultado={`${pct(row[p])} × ${(row.peso * 100).toFixed(0)}% = ${pct(contrib)}`} />
                          )}
                          {/* Ícone da aba de origem ao lado da calculadora (29/12/2026): abre o bloco em outra aba. */}
                          {clicavel && (() => {
                            const Icone = ICONE_DA_ABA[row.link.aba] || TrendingUp
                            return (
                              <button type="button" onClick={() => onAbrir(row, p)} title="Abrir o bloco de origem em outra aba, no mesmo período"
                                aria-label="Abrir o bloco de origem" className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-blue-700">
                                <Icone className="h-3.5 w-3.5" />
                              </button>
                            )
                          })()}
                        </span>
                      </td>
                    </React.Fragment>
                  )
                })}
              </tr>
            ))}
            {/* Total Consolidado = soma das contribuições */}
            <tr className="bg-blue-950/5 border-t-2 border-blue-200">
              <td className="px-4 py-2.5 font-bold text-slate-800 text-xs" colSpan={2}>Total Consolidado</td>
              {PERIODS.map(p => {
                const total = totalConsolidado(rows, p)
                return (
                  <React.Fragment key={p}>
                    <td className="px-2 py-2.5 text-center border-l border-slate-100">
                      <span className="inline-flex items-center gap-1">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${badgeClass(total)}`}>{pct(total)}</span>
                        {total !== null && (
                          <Calculadora titulo={`Total Consolidado — ${PERIOD_LABELS[p]}`}
                            linhas={rows.map(r => ({ rotulo: `${r.bloco} (${pct(r[p])} × ${(r.peso * 100).toFixed(0)}%)`, valor: contribLinha(r, p) == null ? '0,00% (sem valor)' : pct(contribLinha(r, p)) }))}
                            resultado={`${rows.map(r => pct(contribLinha(r, p) ?? 0)).join(' + ')} = ${pct(total)}`} />
                        )}
                      </span>
                    </td>
                  </React.Fragment>
                )
              })}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}

export const porPeriodo = (fn) => Object.fromEntries(PERIODS.map(p => [p, fn(p)]))

function usePesos(bloco, year) {
  const [pesos, setPesos] = useState(null)
  useEffect(() => {
    let ativo = true
    setPesos(null)
    fetchPesos(bloco, year).then(p => { if (ativo) setPesos(p || {}) })
    return () => { ativo = false }
  }, [bloco, year])
  return pesos
}

export default function KpiDashboardExecutivo() {
  const { hasPermission } = useAuth()
  const { year, incluirHoje } = useKpiYear()
  const hoje = incluirHoje || undefined
  // Seletor de empresas DAF do cabeçalho (27/12/2026): Corporativo, Departamental e Individual seguem as marcadas.
  const daf = useEmpresasDaf()
  const empresas = daf.todas ? undefined : daf.efetivas.join(',')

  // Corporativo — Bloco 1
  const { data: dadosB1 } = useKpiData(fetchBloco1Dre, null, { year, empresas })
  const pesosB1 = usePesos(PESOS_BLOCO1, year)
  // Departamental — Bloco 2, aba Serviços (área interna 'Pós Venda')
  const { data: rawB2 } = useKpiData(fetchBloco2SemMock, [], { year })
  const { data: dadosPv } = useKpiData(fetchBloco2PosVenda, null, { year, incluirHoje: hoje, empresas })
  const pesosB2 = usePesos(PESOS_BLOCO2, year)
  const [metasB2, setMetasB2] = useState(null)
  useEffect(() => {
    let ativo = true
    fetchMetasOperacional(year).then(m => { if (ativo) setMetasB2(m) })
    return () => { ativo = false }
  }, [year])

  // Funcionário — ativos da Trucks (ou das empresas marcadas); padrão: o gerente das empresas marcadas
  const [funcionarios, setFuncionarios] = useState(null)
  useEffect(() => {
    let ativo = true
    funcionariosAtivos().catch(() => []).then(l => { if (ativo) setFuncionarios(Array.isArray(l) ? l : []) })
    return () => { ativo = false }
  }, [])
  const cidadesMarcadas = daf.todas ? null : daf.efetivas.map(c => normNomeCadastro(c).replace(/ DO SUL$/, ''))
  const chaveCidades = cidadesMarcadas ? cidadesMarcadas.join('|') : ''
  const pessoas = useMemo(() => {
    const vistos = new Set()
    return (funcionarios || [])
      .filter(f => normNomeCadastro(f.empresa).includes('TRUCKS'))
      // Aba Serviços (29/12/2026, pedido do usuário): o Diretor e o Gerente Geral de Pós-Vendas aparecem sempre;
      // com empresa marcada, também os ativos dela do agrupamento SERVIÇOS (Oficina, Relacionamentos) e o Gerente de Filial.
      .filter(f => {
        const cargo = normNomeCadastro(f.cargo)
        if (/^DIRETOR/.test(cargo) || /^GERENTE GERAL DE POS/.test(cargo)) return true
        if (!cidadesMarcadas || !cidadesMarcadas.some(c => normNomeCadastro(f.empresa).includes(c))) return false
        return /^GERENTE DE FILIAL/.test(cargo) || (f.agrupamentos || []).some(a => normNomeCadastro(a) === 'SERVICOS')
      })
      .map(f => ({ nome: f.nome, cargo: f.cargo || '', quadro: quadroDoFuncionario(f.cargo, f.empresa), rotulo: `${f.nome} — ${f.cargo || 'sem cargo'}` }))
      .filter(p => (vistos.has(p.rotulo) ? false : vistos.add(p.rotulo)))
      .sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'))
  }, [funcionarios, chaveCidades]) // eslint-disable-line react-hooks/exhaustive-deps
  // Nada pré-selecionado (29/12/2026, pedido do usuário); ao trocar as empresas a escolha é limpa.
  const [escolhido, setEscolhido] = useState(null)
  const primeiraEmpresa = useRef(true)
  useEffect(() => {
    if (primeiraEmpresa.current) { primeiraEmpresa.current = false; return }
    setEscolhido(null)
  }, [chaveCidades])
  const pessoa = (escolhido && pessoas.find(p => p.rotulo === escolhido)) || null
  const ehServicos = pessoa && (pessoa.quadro === QUADRO_CONSULTOR || pessoa.quadro === QUADRO_MECANICO)
  const paramsServ = ehServicos
    ? { year, incluirHoje: hoje, ...(pessoa.quadro === QUADRO_CONSULTOR ? { consultor: pessoa.nome } : { mecanico: pessoa.nome }) }
    : { year, incluirHoje: hoje }
  const { data: quadrosServ, atualizado: servOk } = useKpiData(ehServicos ? fetchBloco3Servicos : semBusca, [], paramsServ)
  const { data: quadrosPv, atualizado: pvOk } = useKpiData(pessoa?.quadro && !ehServicos ? fetchBloco3PosVenda : semBusca, [], { year, incluirHoje: hoje, empresas })

  const linhasPosVendas = useMemo(() => {
    const rowsB1 = pesosB1 && dadosB1 ? montarLinhasBloco1(dadosB1, pesosB1) : null
    const rowsB2 = pesosB2 && dadosPv ? montarLinhasBloco2({ rawRows: rawB2, metasAprovadas: metasB2, pesosGravados: pesosB2, dadosPv }) : null
    let quadro = null
    if (pessoa?.quadro) {
      const lista = ehServicos ? (servOk ? quadrosServ : []) : (pvOk ? quadrosPv : [])
      quadro = (lista || []).find(q => q.tituloGerente === pessoa.quadro) || null
    }
    return [
      { bloco: 'Corporativo', peso: PESOS_LINHA.Corporativo, ...(rowsB1 ? porPeriodo(p => totalBloco1(rowsB1, p, year)) : VAZIO),
        origem: 'Bloco 1 - Corporativo (DRE, todas as Trucks)', link: { aba: 'bloco1' } },
      { bloco: 'Departamental', peso: PESOS_LINHA.Departamental, ...(rowsB2 ? porPeriodo(p => totalAreaBloco2(rowsB2, 'Pós Venda', p, year)) : VAZIO),
        origem: 'Bloco 2 - Departamental, aba Serviços (todas as empresas DAF)', link: { aba: 'bloco2', area: 'Pós Venda' } },
      { bloco: 'Individual', peso: PESOS_LINHA.Individual, ...(quadro ? porPeriodo(p => totalQuadroBloco3(quadro, p, year)) : VAZIO),
        origem: pessoa?.quadro ? `Bloco 3, quadro ${pessoa.quadro} — ${pessoa.nome}` : '',
        link: pessoa?.quadro ? { aba: 'bloco3-servicos', quadro: pessoa.quadro,
          ...(pessoa.quadro === QUADRO_CONSULTOR ? { consultor: pessoa.nome } : pessoa.quadro === QUADRO_MECANICO ? { mecanico: pessoa.nome } : {}) } : null },
    ]
  }, [dadosB1, pesosB1, rawB2, dadosPv, pesosB2, metasB2, pessoa?.nome, pessoa?.quadro, ehServicos, quadrosServ, servOk, quadrosPv, pvOk, year]) // eslint-disable-line react-hooks/exhaustive-deps

  // Clique no % Ating. (27/12/2026): abre o bloco de origem em outra aba, no mesmo ano e período.
  const abrirOrigem = (row, p) => {
    const qs = new URLSearchParams({ ...row.link, ano: String(year), periodo: p, ...(incluirHoje ? { hoje: '1' } : {}), ...(empresas ? { empresas } : {}) })
    window.open(`/kpi/matriz?${qs.toString()}`, '_blank', 'noopener')
  }

  const carregandoPv = !dadosB1 || !pesosB1 || !dadosPv || !pesosB2 || (pessoa?.quadro && !(ehServicos ? servOk : pvOk)) || !funcionarios

  const seletor = (
    <div className="w-[520px] max-w-full">
      <PessoaSelector
        lista={pessoas.map(p => p.rotulo)}
        selecionado={pessoa ? pessoa.rotulo : null}
        onSelecionar={setEscolhido}
        onLimpar={() => setEscolhido(null)}
        placeholderTodos={funcionarios ? 'Selecione um funcionário para aparecer os resultados' : 'Carregando funcionários…'}
        placeholderBusca="Buscar funcionário..."
        vazioMsg="Nenhum funcionário encontrado."
        alertaVazio={false}
      />
    </div>
  )

  const abasRes = ABAS_RESULTADOS.filter(a => hasPermission(a.permKey))
  const [abaResGuardada, setAbaResEstado] = useState(() => {
    try { const v = sessionStorage.getItem(CHAVE_ABA_RESULTADOS); if (ABAS_RESULTADOS.some(a => a.key === v)) return v } catch { /* sem sessionStorage */ }
    return 'vendas'
  })
  const abaRes = abasRes.some(a => a.key === abaResGuardada) ? abaResGuardada : abasRes[0]?.key
  const setAbaRes = (v) => { setAbaResEstado(v); try { sessionStorage.setItem(CHAVE_ABA_RESULTADOS, v) } catch { /* sem sessionStorage */ } }

  return (
    <div className="px-6 pb-6 pt-3 space-y-5">
      <h1 className="text-xl font-bold text-slate-800">Resultados</h1>

      {/* Sub-abas Vendas | Serviços | Peças, legenda de cores à direita (padrão das abas da Matriz) */}
      <div className="flex items-center gap-1.5 border-b-2 border-blue-600">
        {abasRes.map(a => (
          <button key={a.key} type="button" aria-pressed={a.key === abaRes} onClick={() => setAbaRes(a.key)}
            className={`px-5 py-2 text-[11px] font-semibold rounded-t-md transition-colors ${
              a.key === abaRes ? 'bg-blue-600 text-white shadow-sm' : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
            }`}>
            {a.label}
          </button>
        ))}
        <span className="ml-auto"><PeriodLegend /></span>
      </div>

      {!abasRes.length && <p className="text-sm text-slate-500">Nenhuma aba de Resultados liberada para o seu grupo de acesso.</p>}
      {abaRes === 'vendas' && <VerticalTable title="Vendas" rows={SEM_DADOS} />}
      {/* Seletor Funcionário abaixo das abas (29/12/2026): o quadro do Bloco 3 dele entra na linha Individual. */}
      {abaRes === 'servicos' && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-600">Funcionário</span>
          {seletor}
          {pessoa && !pessoa.quadro && <span className="text-[11px] text-amber-700">Este cargo não tem quadro individual no Bloco 3.</span>}
        </div>
      )}
      {abaRes === 'servicos' && <VerticalTable title="Serviços" rows={linhasPosVendas} carregando={!!carregandoPv} onAbrir={abrirOrigem} />}
      {abaRes === 'pecas' && <VerticalTable title="Peças" rows={SEM_DADOS} />}
    </div>
  )
}

// Sem pessoa escolhida (ou do outro bloco): não busca nada.
async function semBusca() { return { data: [], source: 'sharepoint' } }
