import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Calculator, Wrench } from 'lucide-react'
import { useKpiYear } from '../../context/KpiYearContext'
import { funcionariosAtivos, normNomeCadastro } from '../../components/kpi/useResponsavelQuadro'
import { PessoaSelector } from './KpiBloco3Servicos'
import { PeriodLegend } from '../../components/kpi/PeriodSelector'
import { fetchHondaBloco3Servicos, fetchHondaPessoas } from '../../services/kpiService'
import { VerticalTable, SEM_DADOS, VAZIO, porPeriodo, totalQuadroBloco3 } from './KpiDashboardExecutivo'

// Aba Resultados da Matriz de KPIs - Honda (30/12/2026, pedido do usuário): mesma tabela da aba Resultados da DAF
// (Corporativo 20% · Departamental 30% · Individual 50%, Contrib. = % Ating. × Peso, Total Consolidado = soma).
// A Honda ainda não tem Bloco 1 nem Bloco 2: Corporativo e Departamental ficam em branco (contam 0 no Total).
// Individual = TOTAL do quadro do Bloco 3 - Serviços da Honda do funcionário escolhido, na loja dele.
// Sub-abas Vendas · Serviços · Peças (Vendas e Peças ainda sem dados), lembradas na sessão.
const ABAS = [{ key: 'vendas', label: 'Vendas' }, { key: 'servicos', label: 'Serviços' }, { key: 'pecas', label: 'Peças' }]
const CHAVE_ABA = 'kpi-matriz-honda-resultados-aba'

// Quadro do Bloco 3 da Honda pelo cargo (mesmas regras do responsável em useResponsavelQuadro) ou, para consultor e
// mecânico, pelo nome nas listas da MicroWork (o cadastro tem montador/técnico que também aparecem como mecânico).
const CARGO_GERENTE = /^GERENTE (GERAL )?DE (SERVICOS?|POS-VENDAS)$/
const CARGO_SUPERVISOR = /^SUPERVISOR DE POS[ -]VENDAS?$/
const CARGO_DIRETOR = /^DIRETOR( GERAL|$)/
function quadroHonda(f, mw) {
  const cargo = normNomeCadastro(f.cargo)
  if (CARGO_GERENTE.test(cargo)) return { grupo: 'gerente', quadro: 'GERENTE PÓS-VENDAS' }
  if (CARGO_SUPERVISOR.test(cargo)) return { grupo: 'supervisor', quadro: 'SUPERVISOR PÓS-VENDAS' }
  const nome = normNomeCadastro(f.nome)
  if (mw.consultores.some(n => normNomeCadastro(n) === nome)) return { grupo: 'consultor', quadro: 'CONSULTOR DE SERVIÇOS' }
  if (mw.mecanicos.some(n => normNomeCadastro(n) === nome)) return { grupo: 'mecanico', quadro: 'MECÂNICO' }
  return null
}
const casaDe = (empresa) => (normNomeCadastro(empresa).includes('BARRETOS') ? 'BARRETOS' : normNomeCadastro(empresa).includes('CAMPO GRANDE') ? 'CAMPO GRANDE' : null)


export default function KpiResultadosHonda({ casas = [], onAbrirIndividual }) {
  const { year, incluirHoje } = useKpiYear()
  const [aba, setAbaEstado] = useState(() => {
    try { const v = sessionStorage.getItem(CHAVE_ABA); if (ABAS.some(a => a.key === v)) return v } catch { /* sem sessionStorage */ }
    return 'vendas'
  })
  const setAba = (v) => { setAbaEstado(v); try { sessionStorage.setItem(CHAVE_ABA, v) } catch { /* sem sessionStorage */ } }

  // Funcionários ativos da Caiobá Motos + consultores e mecânicos da MicroWork (para achar o quadro de cada um).
  const [funcionarios, setFuncionarios] = useState(null)
  const [mw, setMw] = useState({ consultores: [], mecanicos: [] })
  useEffect(() => {
    let ativo = true
    funcionariosAtivos().catch(() => []).then(l => { if (ativo) setFuncionarios(Array.isArray(l) ? l : []) })
    return () => { ativo = false }
  }, [])
  useEffect(() => {
    let ativo = true
    fetchHondaPessoas(year, '').then(p => { if (ativo && p) setMw({ consultores: p.consultores || [], mecanicos: p.mecanicos || [] }) })
    return () => { ativo = false }
  }, [year])

  // Mesma regra da DAF (29/12/2026): Todas as empresas → só o Diretor; com empresa marcada → também os ativos dela do
  // agrupamento SERVIÇOS (Oficina, Relacionamentos) e o Gerente / Supervisor de Pós-Vendas da loja.
  const chaveCasas = casas.join('|')
  const pessoas = useMemo(() => {
    const vistos = new Set()
    return (funcionarios || [])
      .filter(f => normNomeCadastro(f.empresa).includes('MOTOS'))
      .filter(f => {
        const cargo = normNomeCadastro(f.cargo)
        if (CARGO_DIRETOR.test(cargo)) return true
        if (!casas.length || !casas.includes(casaDe(f.empresa))) return false
        return CARGO_GERENTE.test(cargo) || CARGO_SUPERVISOR.test(cargo) || (f.agrupamentos || []).some(a => normNomeCadastro(a) === 'SERVICOS')
      })
      .map(f => ({ nome: f.nome, casa: casaDe(f.empresa), ...(quadroHonda(f, mw) || {}), rotulo: `${f.nome} — ${f.cargo || 'sem cargo'}` }))
      .filter(p => (vistos.has(p.rotulo) ? false : vistos.add(p.rotulo)))
      .sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'))
  }, [funcionarios, mw, chaveCasas]) // eslint-disable-line react-hooks/exhaustive-deps

  // Nada pré-selecionado; ao trocar as empresas a escolha é limpa.
  const [escolhido, setEscolhido] = useState(null)
  const primeira = useRef(true)
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return }
    setEscolhido(null)
  }, [chaveCasas])
  const pessoa = (escolhido && pessoas.find(p => p.rotulo === escolhido)) || null

  // Quadro do Bloco 3 da Honda do funcionário, na loja dele (resposta antiga não sobrescreve a nova).
  const [quadro, setQuadro] = useState(null)
  const [carregando, setCarregando] = useState(false)
  const pedido = useRef(0)
  useEffect(() => {
    const n = ++pedido.current
    setQuadro(null)
    if (!pessoa?.quadro) { setCarregando(false); return }
    setCarregando(true)
    fetchHondaBloco3Servicos({ year, empresas: pessoa.casa || '', grupo: pessoa.grupo, incluirHoje,
      consultor: pessoa.grupo === 'consultor' ? pessoa.nome : null, mecanico: pessoa.grupo === 'mecanico' ? pessoa.nome : null })
      .then(d => { if (n === pedido.current) setQuadro((Array.isArray(d) ? d : []).find(q => q.tituloGerente === pessoa.quadro) || null) })
      .catch(() => { if (n === pedido.current) setQuadro(null) })
      .finally(() => { if (n === pedido.current) setCarregando(false) })
  }, [year, incluirHoje, pessoa?.rotulo, pessoa?.quadro]) // eslint-disable-line react-hooks/exhaustive-deps

  const linhas = useMemo(() => [
    { ...SEM_DADOS[0], origem: 'Bloco 1 - Corporativo (a Honda ainda não tem)' },
    { ...SEM_DADOS[1], origem: 'Bloco 2 - Departamental (a Honda ainda não tem)' },
    { ...SEM_DADOS[2], ...(quadro ? porPeriodo(p => totalQuadroBloco3(quadro, p, year)) : VAZIO),
      origem: pessoa?.quadro ? `Bloco 3, quadro ${pessoa.quadro} — ${pessoa.nome}` : '',
      link: pessoa?.quadro ? { aba: 'bloco3-servicos' } : null },
  ], [quadro, pessoa?.quadro, pessoa?.nome, year])

  const abrir = (row, p) => {
    if (!pessoa?.quadro || !onAbrirIndividual) return
    onAbrirIndividual({ grupo: pessoa.grupo, nome: pessoa.nome, casa: pessoa.casa, periodo: p })
  }

  const orientacao = (
    <span className="ml-2 inline-flex items-center gap-1 text-[11px] text-slate-500">
      Clique em <Calculator className="h-3.5 w-3.5 text-slate-400" /> para ver a fórmula do peso e no ícone
      <Wrench className="h-3.5 w-3.5 text-slate-400" /> para ver os detalhes do Individual.
    </span>
  )

  return (
    <div className="px-6 pb-6 pt-3 space-y-5">
      <h1 className="text-xl font-bold text-slate-800">Resultados</h1>

      <div className="flex items-center gap-1.5 border-b-2 border-blue-600">
        {ABAS.map(a => (
          <button key={a.key} type="button" aria-pressed={a.key === aba} onClick={() => setAba(a.key)}
            className={`px-5 py-2 text-[11px] font-semibold rounded-t-md transition-colors ${
              a.key === aba ? 'bg-blue-600 text-white shadow-sm' : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
            }`}>
            {a.label}
          </button>
        ))}
        <span className="ml-auto"><PeriodLegend /></span>
      </div>

      {aba === 'vendas' && <VerticalTable title="Vendas" rows={SEM_DADOS} orientacao={orientacao} />}
      {aba === 'servicos' && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold text-slate-600">Funcionário</span>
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
          {pessoa && !pessoa.quadro && <span className="text-[11px] text-amber-700">Este cargo não tem quadro individual no Bloco 3.</span>}
        </div>
      )}
      {aba === 'servicos' && <VerticalTable title="Serviços" rows={linhas} carregando={carregando || !funcionarios} onAbrir={abrir} orientacao={orientacao} />}
      {aba === 'pecas' && <VerticalTable title="Peças" rows={SEM_DADOS} orientacao={orientacao} />}
    </div>
  )
}
