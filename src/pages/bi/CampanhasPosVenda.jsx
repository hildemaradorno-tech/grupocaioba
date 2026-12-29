import React, { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Eye, Loader2, Pencil, Plus, Trash2, Trophy, X } from 'lucide-react'
import { apiService } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { confirmar } from '../../components/AvisoGlobal'
import { CAMPANHA, UNIDADES_MOTOS } from '../../utils/campanhaPosVenda'
import { PERIODOS_APURACAO, periodosDaCampanha } from '../../utils/campanhaCategoria'
import BiCampanha, { MenuEngrenagem, PERIODICIDADES, carregarRegrasEfetivas, exigirMesesAbertos, inicioDoPeriodo, mesesDoPeriodo } from './BiCampanha'
import CampanhaCategoria from './CampanhaCategoria'

// Campanhas de Pós-Vendas (28/12/2026): /bi/campanha = tabela com as campanhas; o botão Visualizar abre
// /bi/campanha/:campanhaId com as abas Regras, Resultado e Pagamento daquela campanha (BiCampanha).
// A campanha "principal" (a que já existia) guarda regras/fechamento nas tabelas fato_campanha_*; as demais,
// em campanha_pv_regras / campanha_pv_fechamento — ver idDados().

// Empresas por grupo. O nome exibido é o fantasia do cadastro de Empresas (nomesEmpresas); o daqui é só reserva.
const GRUPOS_EMPRESAS = [
  { nome: 'Caiobá Trucks', empresas: CAMPANHA.unidades.map((u) => ({ id: u.id, empresaId: u.empresaId, nome: `CAIOBÁ TRUCKS - ${u.nome.toUpperCase()}` })) },
  { nome: 'Caiobá Motos', empresas: UNIDADES_MOTOS },
]
const EMPRESAS = GRUPOS_EMPRESAS.flatMap((g) => g.empresas)
const IDS_TRUCKS = GRUPOS_EMPRESAS[0].empresas.map((e) => e.id)
const nomeDaEmpresa = (e, nomes) => nomes[e.empresaId] || e.nome
// Coluna Empresas: grupo inteiro marcado = só o nome do grupo ("Caiobá Trucks"); senão, os nomes.
const empresasTxt = (ids, nomes) => GRUPOS_EMPRESAS.flatMap((g) => {
  const marcadas = g.empresas.filter((e) => ids.includes(e.id))
  return marcadas.length === g.empresas.length ? [g.nome] : marcadas.map((e) => nomeDaEmpresa(e, nomes))
}).join(', ')
// Modelos de campanha: 'peso' (o que já existia) e 'categoria' (Bronze, Prata, Ouro e Diamante).
const MODELOS = [
  { k: 'peso', nome: 'Modelo por Peso', texto: 'Soma os indicadores do cargo, cada um com o seu peso.' },
  { k: 'categoria', nome: 'Modelo por Categoria', texto: 'Bronze, Prata, Ouro e Diamante, pela % da meta atingida.' },
]
const modeloDe = (c) => c.modelo || 'peso'
const idDados = (c) => (c.principal ? null : c.id)
const MES_VALIDO = /^\d{4}-(0[1-9]|1[0-2])$/
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
// 'AAAA-MM…' → 'out/2026'
const mesTxt = (d) => (d ? `${MESES_CURTOS[Number(d.slice(5, 7)) - 1]}/${d.slice(0, 4)}` : '')
const dataTxt = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '') // '2026-10-01' → '01/10/2026'
const mesAtual = () => { const h = new Date(); return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, '0')}` }
const ultimoDia = (am) => { const [a, m] = am.split('-').map(Number); return `${am}-${String(new Date(a, m, 0).getDate()).padStart(2, '0')}` }

// Finalizada = encerrada pela data e com todos os meses conferidos em todas as empresas (ver todosConferidos).
function situacaoDe(c, finalizada = false) {
  const h = new Date()
  const hoje = `${mesAtual()}-${String(h.getDate()).padStart(2, '0')}`
  if (c.vigencia_inicio.slice(0, 10) > hoje) return { txt: 'A iniciar', cls: 'bg-blue-50 text-blue-700 border-blue-200' }
  if (c.vigencia_fim && c.vigencia_fim.slice(0, 10) < hoje) {
    return finalizada
      ? { txt: 'Finalizada', cls: 'bg-slate-700 text-white border-slate-700', dica: 'Encerrada e com tudo conferido' }
      : { txt: 'Encerrada', cls: 'bg-slate-100 text-slate-600 border-slate-300', dica: 'Passa a Finalizada quando tudo for conferido em todas as empresas' }
  }
  return { txt: 'Em andamento', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
}

// Meses (AAAA-MM) da vigência; sem fim = até dezembro do ano de início.
function mesesDaVigencia(inicio, fim) {
  const ate = fim || `${inicio.slice(0, 4)}-12`
  const out = []
  let [a, m] = inicio.split('-').map(Number)
  for (;;) {
    const am = `${a}-${String(m).padStart(2, '0')}`
    if (am > ate) return out
    out.push(am)
    m += 1
    if (m > 12) { m = 1; a += 1 }
  }
}

// Tudo conferido em todas as empresas? As Motos ainda não têm apuração, então não entram na conta.
// fechados = Peso: [{ ano, mes, unidade }] (todos os meses); Categoria: [{ periodoId, unidade }] (todos os períodos).
export function todosConferidos(c, fechados) {
  const lojas = (c.unidades || []).filter((u) => IDS_TRUCKS.includes(u))
  if (!c.vigencia_fim || !lojas.length) return false
  if (modeloDe(c) === 'categoria') {
    const feitos = new Set(fechados.map((f) => `${f.unidade}|${f.periodoId}`))
    return periodosDaCampanha(c).every((p) => lojas.every((u) => feitos.has(`${u}|${p.id}`)))
  }
  const tem = new Set(fechados.map((f) => `${f.unidade}|${f.ano}-${String(f.mes).padStart(2, '0')}`))
  return mesesDaVigencia(c.vigencia_inicio.slice(0, 7), c.vigencia_fim.slice(0, 7)).every((am) => lojas.every((u) => tem.has(`${u}|${am}`)))
}

// Troca do Período da campanha: as regras ficam gravadas no 1º mês de cada período. Cada período novo recebe as
// regras que já valiam no seu 1º mês (as do período antigo), para nenhum mês ficar sem regra nem mudar de valor.
// lerMes(ano, mes) → linhas gravadas [{ unidade, dados }]. Devolve [{ ano, mes, unidade, dados }] a gravar.
export async function regrasParaNovoPeriodo(meses, de, para, lerMes) {
  const inicios = [...new Set(meses.map((am) => {
    const [ano, mes] = am.split('-').map(Number)
    return `${ano}-${inicioDoPeriodo(para, mes)}`
  }))]
  const listas = await Promise.all(inicios.map(async (x) => {
    const [ano, mes] = x.split('-').map(Number)
    return (await lerMes(ano, inicioDoPeriodo(de, mes))).filter((l) => l.unidade !== 'GERAL' && l.dados)
      .map((l) => ({ ano, mes, unidade: l.unidade, dados: { ...l.dados, regrasChave: { ...(l.dados.regrasChave || {}), periodicidadePagamento: para } } }))
  }))
  return listas.flat()
}

const mensagemErro = (err) => (err?.code === '23505' ? 'Já existe uma campanha com esse nome.' : err?.message || String(err))
const CAMPO = 'w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500'
const ROTULO = 'block text-[11px] font-semibold text-slate-600 mb-1'

const OPCOES_APURACAO = PERIODOS_APURACAO.map((p) => ({ v: p.k, label: p.label }))
// Período em botões: o mesmo visual no Modelo por Peso e no Modelo por Categoria.
function BotoesPeriodo({ opcoes, value, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {opcoes.map((x) => (
        <button key={x.v} type="button" aria-pressed={value === x.v} onClick={() => onChange(x.v)}
          className={`rounded-md border px-2 py-1.5 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 ${value === x.v ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>{x.label}</button>
      ))}
    </div>
  )
}

// Data de fim sugerida: último dia do período (do calendário) que contém a data de início.
// Semanal, quinzenal e mensal: fim do mês, porque a conta usa meses inteiros.
export function fimDoPeriodo(dataInicio, periodo) {
  if (!periodo || !MES_VALIDO.test(dataInicio.slice(0, 7))) return ''
  const mes = mesesDoPeriodo(periodo, Number(dataInicio.slice(5, 7))).at(-1)
  return ultimoDia(`${dataInicio.slice(0, 4)}-${String(mes).padStart(2, '0')}`)
}

function FormCampanha({ campanha, campanhas, nomesEmpresas, onFechar, onSalva }) {
  const { user } = useAuth()
  const [f, setF] = useState(() => ({
    nome: campanha?.nome || '',
    descricao: campanha?.descricao || '',
    dataInicio: campanha?.vigencia_inicio?.slice(0, 10) || `${mesAtual()}-01`,
    dataFim: campanha ? campanha.vigencia_fim?.slice(0, 10) || '' : fimDoPeriodo(`${mesAtual()}-01`, 'mensal'),
    unidades: campanha?.unidades || IDS_TRUCKS,
    modelo: campanha ? modeloDe(campanha) : 'peso',
    periodo: campanha?.periodo_apuracao || 'mensal',
    pagamento: campanha?.periodo_pagamento || (campanha ? '' : 'mensal'), // Período da campanha (Modelo por Peso)
    copiarDe: '',
    copiarMes: mesAtual(),
  }))
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState(null)
  const mudar = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErro(null) }
  // Ao escolher o Período, a Data de fim é preenchida pela Data de início. Na edição ela só aumenta, para não tirar meses da campanha.
  const mudarPeriodo = (campo, v) => {
    setF((x) => {
      const fimNovo = fimDoPeriodo(x.dataInicio, v)
      return { ...x, [campo]: v, dataFim: !fimNovo || (campanha && x.dataFim > fimNovo) ? x.dataFim : fimNovo }
    })
    setErro(null)
  }
  // Trocou o início: a Data de fim acompanha só se estava vazia ou era a preenchida pelo período (não apaga a digitada).
  const mudarInicio = (v) => {
    setF((x) => {
      const per = x.modelo === 'categoria' ? x.periodo : x.pagamento
      const acompanha = !campanha && (!x.dataFim || !x.dataInicio || x.dataFim === fimDoPeriodo(x.dataInicio, per))
      return { ...x, dataInicio: v, dataFim: acompanha ? fimDoPeriodo(v, per) || x.dataFim : x.dataFim }
    })
    setErro(null)
  }
  // Trocou o modelo na criação: a Data de fim automática segue o Período do modelo escolhido.
  const mudarModelo = (k) => {
    setF((x) => {
      const de = x.modelo === 'categoria' ? x.periodo : x.pagamento
      const para = k === 'categoria' ? x.periodo : x.pagamento
      const auto = !x.dataFim || x.dataFim === fimDoPeriodo(x.dataInicio, de)
      return { ...x, modelo: k, copiarDe: '', dataFim: auto ? fimDoPeriodo(x.dataInicio, para) || x.dataFim : x.dataFim }
    })
    setErro(null)
  }
  const alternarEmpresa = (id) => mudar('unidades', EMPRESAS.map((e) => e.id).filter((x) => (x === id ? !f.unidades.includes(x) : f.unidades.includes(x))))

  const ehCategoria = f.modelo === 'categoria'
  // A apuração é por mês inteiro: a data define de que mês até que mês a campanha vale.
  const inicio = f.dataInicio.slice(0, 7)
  const fim = f.dataFim.slice(0, 7)
  const mesesParciais = !!f.dataInicio && !!f.dataFim && (!f.dataInicio.endsWith('-01') || f.dataFim !== ultimoDia(fim))

  const salvar = async (e) => {
    e.preventDefault()
    if (!f.nome.trim()) { setErro('Informe o nome da campanha.'); return }
    if (!MES_VALIDO.test(inicio)) { setErro('Informe a data de início.'); return }
    if (!MES_VALIDO.test(fim)) { setErro('Informe a data de fim.'); return }
    if (f.dataFim < f.dataInicio) { setErro('O fim não pode ser antes do início.'); return }
    if (!f.unidades.length) { setErro('Marque pelo menos uma empresa.'); return }
    // Períodos de mais de um mês seguem o calendário: a vigência precisa começar e terminar junto com eles.
    if (!ehCategoria && mesesDoPeriodo(f.pagamento, 1).length > 1) {
      const [mi, mf] = [inicio, fim].map((x) => Number(x.slice(5)))
      const fecha = !fim || mesesDoPeriodo(f.pagamento, mf).at(-1) === mf
      if (inicioDoPeriodo(f.pagamento, mi) !== mi || !fecha) {
        const inicios = [...new Set(MESES_CURTOS.map((_, i) => inicioDoPeriodo(f.pagamento, i + 1)))]
        const nomes = (l) => l.map((m) => MESES_CURTOS[m - 1]).join(', ').replace(/, ([^,]*)$/, ' ou $1')
        setErro(`Período ${PERIODICIDADES.find((x) => x.v === f.pagamento).label.toLowerCase()}: a campanha precisa começar em ${nomes(inicios)} e terminar em ${nomes(inicios.map((m) => mesesDoPeriodo(f.pagamento, m).at(-1)))}.`); return
      }
    }
    if (!ehCategoria && f.copiarDe && !MES_VALIDO.test(f.copiarMes)) { setErro('Informe o mês das regras a copiar.'); return }
    const antigo = campanha?.periodo_pagamento
    const mudouPeriodo = !ehCategoria && !!antigo && antigo !== f.pagamento
    const rotulo = (v) => PERIODICIDADES.find((x) => x.v === v)?.label
    if (mudouPeriodo && !await confirmar(`Mudar o Período da campanha de ${rotulo(antigo)} para ${rotulo(f.pagamento)}?\n\nMuda como o bônus é somado e pago em todos os meses da campanha. As regras de cada período novo começam iguais às que valem hoje no primeiro mês dele.`)) return
    setSalvando(true)
    setErro(null)
    try {
      if (mudouPeriodo) {
        const hojeAno = mesAtual().slice(0, 4)
        const meses = mesesDaVigencia(inicio, fim || `${hojeAno > inicio.slice(0, 4) ? hojeAno : inicio.slice(0, 4)}-12`)
        const nomeUn = (id) => { const e = EMPRESAS.find((x) => x.id === id); return e ? nomeDaEmpresa(e, nomesEmpresas) : id }
        // Mês fechado já foi pago por este período: não deixa trocar.
        for (const ano of new Set(meses.map((am) => am.slice(0, 4)))) {
          await exigirMesesAbertos({ ano, meses: meses.filter((am) => am.startsWith(ano)).map((am) => Number(am.slice(5))),
            empresas: [...new Set([...campanha.unidades, ...f.unidades])], campanhaId: idDados(campanha), nomeUn })
        }
        const linhas = await regrasParaNovoPeriodo(meses, antigo, f.pagamento, (a, m) => apiService.getCampanhaRegrasMes(a, m, idDados(campanha)))
        for (const l of linhas) await apiService.salvarCampanhaRegras(l.ano, l.mes, l.unidade, l.dados, user?.email || null, idDados(campanha))
      }
      // Regras a copiar são lidas ANTES de criar: sem regras no mês escolhido, nada é gravado.
      let copia = []
      let copiaCategoria = []
      if (!campanha && f.copiarDe && ehCategoria) {
        copiaCategoria = (await apiService.getCampanhaCategoriaRegras(f.copiarDe))
          .map((r) => ({ unidades: r.unidades.filter((x) => f.unidades.includes(x)), cargos: r.cargos, quadro: r.quadro, indicador: r.indicador, categorias: r.categorias, regra_chave: r.regra_chave }))
          .filter((r) => r.unidades.length)
        if (!copiaCategoria.length) { setErro('A campanha escolhida não tem regras para as empresas marcadas.'); return }
      } else if (!campanha && f.copiarDe) {
        const origem = campanhas.find((c) => c.id === f.copiarDe)
        const [a, m] = f.copiarMes.split('-').map(Number)
        const lidas = await Promise.all(f.unidades.map(async (un) => {
          const { linha } = await carregarRegrasEfetivas(a, m, un, idDados(origem), true, origem.periodo_pagamento || null)
          return linha?.dados && linha.unidade === un ? { unidade: un, dados: { ...linha.dados, regrasChave: { ...(linha.dados.regrasChave || {}), periodicidadePagamento: f.pagamento } } } : null
        }))
        copia = lidas.filter(Boolean)
        if (!copia.length) { setErro(`"${origem.nome}" não tem regras salvas em ${mesTxt(f.copiarMes)} para as empresas marcadas.`); return }
      }
      // Período já conferido não pode sumir: datas e Período da campanha só mudam se todos os conferidos continuarem existindo.
      if (campanha && ehCategoria) {
        const novos = new Set(periodosDaCampanha({ vigencia_inicio: f.dataInicio, vigencia_fim: f.dataFim, periodo_apuracao: f.periodo }).map((p) => p.id))
        const feitos = await apiService.getCampanhaPeriodosConferidos(campanha.id)
        if (feitos.some((x) => !novos.has(x.periodoId))) { setErro('Esta campanha já tem período conferido. Reabra-o antes de mudar o Período da campanha ou as datas.'); return }
      }
      const dados = {
        nome: f.nome.trim().toUpperCase(), descricao: f.descricao.trim() || null, unidades: f.unidades,
        vigencia_inicio: f.dataInicio, vigencia_fim: f.dataFim,
        ...(ehCategoria ? { modelo: 'categoria', periodo_apuracao: f.periodo } : { periodo_pagamento: f.pagamento || null }),
      }
      const salva = await apiService.salvarCampanhaPv(campanha?.id || null, dados, user?.email || null)
      if (copia.length) {
        const linhas = mesesDaVigencia(inicio, fim).flatMap((am) => {
          const [ano, mes] = am.split('-').map(Number)
          return copia.map((r) => ({ ano, mes, ...r }))
        })
        try {
          await apiService.salvarCampanhaPvRegrasLote(salva.id, linhas, user?.email || null)
        } catch (err) {
          window.alert(`A campanha foi criada, mas não foi possível copiar as regras: ${mensagemErro(err)}`)
        }
      }
      try {
        for (const r of copiaCategoria) await apiService.salvarCampanhaCategoriaRegra(null, salva.id, r, user?.email || null)
      } catch (err) {
        window.alert(`A campanha foi criada, mas nem todas as regras foram copiadas: ${mensagemErro(err)}`)
      }
      onSalva(salva, !campanha)
    } catch (err) {
      setErro(mensagemErro(err))
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div className="fixed inset-0 z-40 bg-slate-900/40 flex items-center justify-center p-2">
      <form onSubmit={salvar} role="dialog" aria-modal="true" aria-label={campanha ? 'Editar campanha' : 'Nova campanha'}
        className="w-full max-w-3xl h-full flex flex-col overflow-hidden rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-bold text-slate-800">{campanha ? 'Editar campanha' : 'Nova campanha'}</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="p-1 rounded text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          <label className="block"><span className={ROTULO}>Nome da campanha *</span>
            <input autoFocus className={`${CAMPO} uppercase`} value={f.nome} maxLength={120} onChange={(e) => mudar('nome', e.target.value)} /></label>
          <label className="block"><span className={ROTULO}>Objetivo</span>
            <textarea rows={2} className={CAMPO} value={f.descricao} maxLength={500} onChange={(e) => mudar('descricao', e.target.value)} /></label>
          {/* O modelo é escolhido na criação e não muda depois: as regras de um não servem para o outro. */}
          <fieldset disabled={!!campanha}>
            <legend className={ROTULO}>Modelo da campanha *</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {MODELOS.map((m) => (
                <label key={m.k} className={`flex items-start gap-2 rounded-md border p-2.5 text-[11px] ${f.modelo === m.k ? 'border-blue-500 bg-blue-50' : 'border-slate-200'} ${campanha ? 'opacity-70' : 'cursor-pointer'}`}>
                  <input type="radio" name="modelo" className="mt-0.5" checked={f.modelo === m.k} onChange={() => mudarModelo(m.k)} />
                  <span><b className="text-slate-800">{m.nome}</b><span className="block text-slate-500">{m.texto}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className={ROTULO}>Data de início *</span>
              <input type="date" required className={CAMPO} value={f.dataInicio} onChange={(e) => mudarInicio(e.target.value)} /></label>
            <label className="block"><span className={ROTULO}>Data de fim *</span>
              <input type="date" required className={CAMPO} value={f.dataFim} min={f.dataInicio || undefined} onChange={(e) => mudar('dataFim', e.target.value)} /></label>
            {mesesParciais && (
              <p className="col-span-2 -mt-1 text-[11px] text-amber-700">
                Atenção: o cálculo usa meses inteiros. {inicio === fim ? `${mesTxt(inicio)} conta completo` : `De ${mesTxt(inicio)} a ${mesTxt(fim)}, todos os meses contam completos`}.
              </p>
            )}
          </div>
          {/* Escolhido ao criar ou ao editar; na troca, as regras vão junto (regrasParaNovoPeriodo). */}
          {!ehCategoria && (
            <fieldset><legend className={ROTULO}>Período da campanha *</legend>
              <BotoesPeriodo opcoes={PERIODICIDADES} value={f.pagamento} onChange={(v) => mudarPeriodo('pagamento', v)} />
              <span className="block mt-1 text-[11px] text-slate-500">De quanto em quanto tempo o bônus é pago. A regra é uma só para o período inteiro.{campanha ? ' Com algum mês já conferido, não dá para trocar.' : ''}</span></fieldset>
          )}
          {ehCategoria && (
            <fieldset><legend className={ROTULO}>Período da campanha *</legend>
              <BotoesPeriodo opcoes={OPCOES_APURACAO} value={f.periodo} onChange={(v) => mudarPeriodo('periodo', v)} />
              <span className="block mt-1 text-[11px] text-slate-500">De quanto em quanto tempo a categoria é definida e paga. {PERIODOS_APURACAO.find((p) => p.k === f.periodo)?.texto}</span></fieldset>
          )}
          <fieldset>
            <legend className={ROTULO}>Empresas participantes *</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {GRUPOS_EMPRESAS.map((g) => (
                <div key={g.nome} className="space-y-1.5">
                  <p className="text-[11px] font-bold text-slate-500">{g.nome}</p>
                  {g.empresas.map((e) => (
                    <label key={e.id} className="flex items-start gap-2 text-[11px] text-slate-700">
                      <input type="checkbox" className="mt-0.5" checked={f.unidades.includes(e.id)} onChange={() => alternarEmpresa(e.id)} /> {nomeDaEmpresa(e, nomesEmpresas)}
                    </label>
                  ))}
                </div>
              ))}
            </div>
            {UNIDADES_MOTOS.some((e) => f.unidades.includes(e.id)) && (
              <p className="mt-2 text-[11px] text-amber-700">As empresas da Caiobá Motos ficam registradas na campanha, mas as regras e a apuração delas ainda não estão disponíveis.</p>
            )}
          </fieldset>
          {!campanha && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 space-y-3">
              <label className="block"><span className={ROTULO}>Regras iniciais</span>
                <select className={CAMPO} value={f.copiarDe} onChange={(e) => mudar('copiarDe', e.target.value)}>
                  <option value="">Começar em branco</option>
                  {campanhas.filter((c) => modeloDe(c) === f.modelo).map((c) => <option key={c.id} value={c.id}>Copiar de: {c.nome}</option>)}
                </select></label>
              {f.copiarDe && !ehCategoria && (
                <label className="block"><span className={ROTULO}>Copiar as regras do mês</span>
                  <input type="month" className={CAMPO} value={f.copiarMes} onChange={(e) => mudar('copiarMes', e.target.value)} />
                  <span className="block mt-1 text-[11px] text-slate-500">
                    Vão para todos os meses da campanha. Depois, cada mês pode ser ajustado na aba Regras.
                  </span></label>
              )}
            </div>
          )}
          {erro && <p role="alert" className="text-xs text-red-600">{erro}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button type="button" onClick={onFechar} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Cancelar</button>
          <button type="submit" disabled={salvando} className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
            {salvando && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {campanha ? 'Salvar' : 'Criar e abrir as Regras'}
          </button>
        </div>
      </form>
    </div>
  )
}

// Tabela inicial: todas as campanhas cadastradas.
export default function CampanhasPosVenda() {
  const navigate = useNavigate()
  const { hasActionOrDefault } = useAuth()
  const pode = (acao) => hasActionOrDefault('bi/campanha/regras', acao)
  const temAcoes = pode('editar_campanha') || pode('excluir_campanha')
  const [campanhas, setCampanhas] = useState(null) // null = carregando
  const [finalizadas, setFinalizadas] = useState(new Set()) // ids encerrados com todos os meses conferidos
  const [erro, setErro] = useState(null)
  const [nomesEmpresas, setNomesEmpresas] = useState({}) // empresaId → nome fantasia do cadastro
  useEffect(() => {
    apiService.getEmpresas()
      .then((l) => setNomesEmpresas(Object.fromEntries(l.map((e) => [e.id, e.empresa_fantasia || e.nome_empresa]))))
      .catch(() => {}) // fica com os nomes de reserva
  }, [])
  const [form, setForm] = useState(null) // null | { campanha } (campanha null = nova)
  const carregar = useCallback(() => {
    apiService.getCampanhasPv()
      .then(async (l) => {
        // Só as já encerradas precisam da consulta dos meses conferidos; se ela falhar, continuam "Encerrada".
        const encerradas = l.filter((c) => situacaoDe(c).txt === 'Encerrada')
        const ok = await Promise.all(encerradas.map((c) => (modeloDe(c) === 'categoria' ? apiService.getCampanhaPeriodosConferidos(c.id) : apiService.getCampanhaMesesFechados(idDados(c)))
          .then((f) => todosConferidos(c, f)).catch(() => false)))
        setFinalizadas(new Set(encerradas.filter((_, i) => ok[i]).map((c) => c.id)))
        setCampanhas(l); setErro(null)
      })
      .catch((err) => { setCampanhas([]); setErro(mensagemErro(err)) })
  }, [])
  useEffect(() => { carregar() }, [carregar])

  const abrir = (c, state) => navigate(`/bi/campanha/${c.id}`, { state })
  const excluir = async (c) => {
    if (!await confirmar(`Excluir a campanha "${c.nome}"?\n\nAs regras de todos os meses dela também são apagadas. Não dá para desfazer.`)) return
    try { await apiService.excluirCampanhaPv(c.id); carregar() } catch (err) { window.alert(`Não foi possível excluir: ${mensagemErro(err)}`) }
  }
  const TH = 'p-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 text-left'
  return (
    <div className="p-6 space-y-5 max-w-screen-2xl">
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
          <Trophy className="h-5 w-5 text-blue-600" /> Campanhas de Pós-Vendas
        </h1>
        {pode('criar_campanha') && campanhas && !erro && (
          <button type="button" onClick={() => setForm({ campanha: null })}
            className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700">
            <Plus className="h-3.5 w-3.5" /> Nova campanha
          </button>
        )}
      </div>
      {erro && <p role="alert" className="text-xs text-red-600">Não foi possível carregar as campanhas: {erro}</p>}
      {!campanhas ? (
        <p className="text-xs text-slate-500 flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando…</p>
      ) : !erro && (
        <div className="rounded-lg border border-slate-200 bg-white shadow-sm overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className={TH}><span className="sr-only">Visualizar</span></th><th className={TH}>Campanha</th><th className={TH}>Modelo da campanha</th><th className={TH}>Vigência</th><th className={TH}>Empresas</th><th className={TH}>Situação</th>
                {temAcoes && <th className={`${TH} text-right`}>Ações</th>}
              </tr>
            </thead>
            <tbody>
              {!campanhas.length && <tr><td colSpan={7} className="p-6 text-center text-slate-500">Nenhuma campanha cadastrada.</td></tr>}
              {campanhas.map((c) => {
                const s = situacaoDe(c, finalizadas.has(c.id))
                return (
                  <tr key={c.id} className="border-b border-slate-100">
                    <td className="p-2.5 w-px whitespace-nowrap">
                      <button type="button" onClick={() => abrir(c)} aria-label={`Visualizar ${c.nome}`}
                        className="inline-flex items-center gap-1 rounded-md border border-blue-600 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"><Eye className="h-3.5 w-3.5" /> Visualizar</button>
                    </td>
                    <td className="p-2.5">
                      <span className="font-semibold text-slate-800">{c.nome}</span>
                      {c.descricao && <span className="block text-[11px] text-slate-500">{c.descricao}</span>}
                    </td>
                    <td className="p-2.5 whitespace-nowrap text-slate-700">{MODELOS.find((m) => m.k === modeloDe(c))?.nome}</td>
                    <td className="p-2.5 whitespace-nowrap text-slate-700">{c.vigencia_fim ? `${dataTxt(c.vigencia_inicio)} a ${dataTxt(c.vigencia_fim)}` : `Desde ${dataTxt(c.vigencia_inicio)}`}</td>
                    <td className="p-2.5 text-slate-700">{empresasTxt(c.unidades, nomesEmpresas)}</td>
                    <td className="p-2.5"><span title={s.dica} className={`text-[10px] font-semibold px-1.5 py-px rounded border whitespace-nowrap ${s.cls}`}>{s.txt}</span></td>
                    {temAcoes && <td className="p-2.5 text-right whitespace-nowrap">
                      <MenuEngrenagem flutuante compacto titulo={`Ações de ${c.nome}`} itens={[
                        ...(pode('editar_campanha') ? [{ rotulo: 'Editar', icone: Pencil, onClick: () => setForm({ campanha: c }) }] : []),
                        ...(pode('excluir_campanha') && !c.principal ? [{ rotulo: 'Excluir', icone: Trash2, perigo: true, onClick: () => excluir(c) }] : []),
                      ]} />
                    </td>}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {form && (
        <FormCampanha campanha={form.campanha} campanhas={campanhas} nomesEmpresas={nomesEmpresas} onFechar={() => setForm(null)}
          onSalva={(salva, nova) => { setForm(null); if (nova) abrir(salva, { empresa: CAMPANHA.unidades.find((x) => salva.unidades.includes(x.id))?.id || null, aba: 'regras' }); else carregar() }} />
      )}
    </div>
  )
}

// Uma campanha aberta: Regras | Resultado | Pagamento.
export function CampanhaPosVendaDetalhe() {
  const { campanhaId } = useParams()
  const { state } = useLocation()
  const navigate = useNavigate()
  const [campanha, setCampanha] = useState(undefined) // undefined = carregando; null = não encontrada
  const [erro, setErro] = useState(null)
  useEffect(() => {
    let vivo = true
    setCampanha(undefined)
    setErro(null)
    apiService.getCampanhasPv()
      .then((l) => { if (vivo) setCampanha(l.find((c) => c.id === campanhaId) || null) })
      .catch((err) => { if (vivo) { setErro(mensagemErro(err)); setCampanha(null) } })
    return () => { vivo = false }
  }, [campanhaId])
  if (campanha && modeloDe(campanha) === 'categoria') {
    return <CampanhaCategoria key={campanha.id} cadastro={campanha} onVoltar={() => navigate('/bi/campanha')} />
  }
  if (campanha) {
    return <BiCampanha key={campanha.id} cadastro={campanha} campanhaId={idDados(campanha)} abaInicial={state?.aba} empresaInicial={state?.empresa}
      onVoltar={() => navigate('/bi/campanha')} />
  }
  return (
    <div className="p-6 space-y-3 text-xs text-slate-600">
      {campanha === undefined
        ? <p className="flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Carregando…</p>
        : (<>
          <p>{erro ? `Não foi possível abrir a campanha: ${erro}` : 'Campanha não encontrada.'}</p>
          <button type="button" onClick={() => navigate('/bi/campanha')} className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"><ArrowLeft className="h-3.5 w-3.5" /> Voltar para as campanhas</button>
        </>)}
    </div>
  )
}
