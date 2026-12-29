import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, CheckCircle2, Loader2, Lock, Pencil, Plus, RefreshCw, Trash2, Trophy, Unlock, X } from 'lucide-react'
import { apiService } from '../../services/api'
import { pedirQuadroCampanha } from '../../services/kpiService'
import { useAuth } from '../../context/AuthContext'
import { useSincronizacaoKpi, useAtualizacaoDiaria } from '../../hooks/useSincronizacaoKpi'
import { UltimaAtualizacao } from '../../components/kpi/DataSourceBadge'
import { confirmar } from '../../components/AvisoGlobal'
import BotaoInfo from '../../components/BotaoInfo'
import { CAMPANHA, UNIDADES_MOTOS, pctTxt } from '../../utils/campanhaPosVenda'
import { CATEGORIAS, CATEGORIAS_INICIAIS, PERIODOS_APURACAO, aplicarRegraChave, categoriaDe, erroDasCategorias, periodosDaCampanha, valorDoIndicador } from '../../utils/campanhaCategoria'
import { INFO_CATEGORIA } from './campanhaInfo'
import { BLOCOS_QUADRO, indicadoresDoBloco, lerQuadroDoBloco } from './campanhaBlocos'
import { PeriodoVigencia, SeletorEmpresa, SeletorFuncionario, opcoesFuncionarios,
  ABAS_TELA, FILTRO_PESSOA, MoedaInput, PARAM_EMPRESA_QUADRO, PERM_EMPRESA, PctInput, QUADROS_APENAS, SEL_TOPO,
  comLimiteTempo, normNome, pessoaDe, trabalhando,
} from './BiCampanha'

// Campanha no Modelo por Categoria (28/12/2026). Cada regra liga cargos + empresas a UM indicador da Matriz de KPIs
// e diz a % da meta e o valor em R$ de Bronze, Prata, Ouro e Diamante. Quem tem mais de uma regra soma os valores.
// As regras valem para a campanha inteira; o período de apuração é o do cadastro da campanha.

// Quadros da Matriz por alcance. GERENTE_DA_EMPRESA = o quadro do gerente de cada loja (CAMPANHA.unidades.quadroMatriz).
const GERENTE_DA_EMPRESA = 'GERENTE_DA_EMPRESA'
const GRUPOS_QUADROS = [
  { alcance: 'bloco', nome: 'Blocos 1 e 2 (resultado da empresa)', quadros: Object.keys(BLOCOS_QUADRO) },
  { alcance: 'pessoa', nome: 'Resultado de cada pessoa', quadros: ['CONSULTOR DE SERVIÇOS', 'MECÂNICO', 'VENDEDOR DE PEÇAS'] },
  { alcance: 'empresa', nome: 'Resultado da empresa', quadros: [GERENTE_DA_EMPRESA, 'CHEFE DE OFICINA', 'SETOR DE MECÂNICA', 'SETOR FUNILARIA/PINTURA', 'SETOR GARANTIA'] },
  { alcance: 'grupo', nome: 'Resultado geral da Caiobá Trucks', quadros: ['GERENTE GERAL PÓS-VENDAS', 'GERENTE DE PROCESSOS E QUALIDADE', 'CONSULTOR DE PLANO DE MANUTENÇÃO', 'SETOR DE AGENDAMENTO DE SERVIÇOS',
    'GERENTE ATACADO PEÇAS', 'COORDENADOR ATACADO PEÇAS', 'GERENTE DE COMPRAS', 'SUPERVISÃO DE PEÇAS/ENCARREGADO ESTOQUE', 'ESTOQUISTA/AUXILIAR PEÇAS'] },
]
const QUADROS_PECAS = new Set(['VENDEDOR DE PEÇAS', 'GERENTE ATACADO PEÇAS', 'COORDENADOR ATACADO PEÇAS', 'GERENTE DE COMPRAS', 'SUPERVISÃO DE PEÇAS/ENCARREGADO ESTOQUE', 'ESTOQUISTA/AUXILIAR PEÇAS'])
const NOMES_QUADRO = { [GERENTE_DA_EMPRESA]: 'GERENTE DE SERVIÇO / FILIAL', 'BLOCO 1': 'BLOCO 1 - CORPORATIVO', 'BLOCO 2': 'BLOCO 2 - DEPARTAMENTAL (SERVIÇOS)' }
const nomeQuadro = (q) => NOMES_QUADRO[q] || q

const TH = 'p-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-slate-500'
const CARD = 'rounded-lg border border-slate-200 bg-white shadow-sm'
const CAMPO = 'w-full text-xs px-2.5 py-1.5 border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500'
const ROTULO = 'block text-[11px] font-semibold text-slate-600 mb-1'
const moeda = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const msgErro = (err) => err?.message || String(err)
function valorTxt(v, metrica) {
  if (v == null) return '—'
  const n = v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return metrica === 'R$' ? `R$ ${n}` : metrica === '%' ? `${n}%` : v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
}

// Meta ou Realizado do período; na quinzena, uma linha por semana (a % da meta é a média delas).
const valorNaTela = (v, campo) => (v?.semanas
  ? v.semanas.map((s) => <span key={s.rotulo} className="block whitespace-nowrap"><span className="text-[10px] text-slate-500">{s.rotulo}:</span> {valorTxt(s[campo], v.metrica)}</span>)
  : valorTxt(v?.[campo], v?.metrica))

// Pedido de um quadro à Matriz para a loja (e a pessoa, nos quadros por pessoa). null = não existe para esta escolha.
function pedidoDoQuadro(quadro, unidadeId, nome) {
  const loja = CAMPANHA.unidades.find((u) => u.id === unidadeId)
  if (quadro === GERENTE_DA_EMPRESA) return loja ? { tipo: 'posvenda', quadro: String(loja.quadroMatriz).toUpperCase(), params: {} } : null
  if (BLOCOS_QUADRO[quadro]) return loja ? { tipo: 'bloco', quadro, params: { empresaErp: loja.empresaErp } } : null
  const params = {}
  if (nome && FILTRO_PESSOA[quadro]) params[FILTRO_PESSOA[quadro]] = nome
  if (PARAM_EMPRESA_QUADRO[quadro]) {
    if (!loja) return null
    params[PARAM_EMPRESA_QUADRO[quadro]] = loja.empresaErp
    params.apenas = quadro
  } else if (QUADROS_APENAS.has(quadro)) params.apenas = quadro
  const servicos = quadro === 'CONSULTOR DE SERVIÇOS' || quadro === 'MECÂNICO' || !!params.apenas
  return { tipo: QUADROS_PECAS.has(quadro) ? 'pecas' : servicos ? 'servicos' : 'posvenda', quadro, params }
}
// Lê o quadro na Matriz, só com as colunas do período. Os Blocos 1 e 2 têm leitura própria (campanhaBlocos.js).
function lerQuadro(pedido, periodo, forcar) {
  const mesesSel = periodo.chave === 'sel' ? periodo.meses : null
  if (pedido.tipo === 'bloco') {
    return lerQuadroDoBloco({ quadro: pedido.quadro, year: periodo.ano, empresaErp: pedido.params.empresaErp, mesesSel, forcar,
      colunas: periodo.semanas ? periodo.semanas.map((s) => s.chave) : [periodo.chave] })
  }
  return comLimiteTempo(pedirQuadroCampanha({ year: periodo.ano, ...pedido, meses: mesesSel ? mesesSel.join(',') : null, forcar }))
}
const chavePedido = (p) => (p ? JSON.stringify(p) : '')

// Funcionários que participam (Trabalhando ou Férias) da empresa.
function pessoasDaUnidade(funcionarios, unidadeId) {
  const empresaId = CAMPANHA.unidades.find((u) => u.id === unidadeId)?.empresaId
  return (funcionarios || []).filter((f) => f.empresa_id === empresaId)
}

function Selo({ categoria }) {
  if (!categoria) return <span className="text-slate-500">Sem categoria</span>
  return <span className={`inline-block rounded border px-1.5 py-px text-[10px] font-semibold ${categoria.cls}`}>{categoria.nome}</span>
}

const SeloChave = () => <span title="Quem não alcança a 1ª categoria deste indicador não recebe nenhum bônus da campanha no período" className="ml-1.5 inline-block whitespace-nowrap rounded border border-red-300 bg-red-50 px-1.5 py-px text-[10px] font-semibold text-red-700">Regra-chave</span>

// Um indicador da regra: quadro, indicador e a % e o valor de cada categoria.
function ItemIndicador({ item, numero, unidades, ano, onMudar, onRemover }) {
  const mudarCategoria = (k, campo, v) => onMudar({ categorias: { ...item.categorias, [k]: { ...item.categorias[k], [campo]: v || null } } })
  // Indicadores do quadro, lidos da própria Matriz (acompanham o que mudar lá). Gerente da loja: junta os das lojas marcadas.
  const [lista, setLista] = useState({ estado: 'vazio', itens: [] })
  const [tentativa, setTentativa] = useState(0)
  const pedidos = useMemo(() => {
    if (!item.quadro || BLOCOS_QUADRO[item.quadro]) return ''
    const lojas = item.quadro === GERENTE_DA_EMPRESA ? unidades : [unidades[0]]
    return JSON.stringify([...new Set(lojas.map((u) => chavePedido(pedidoDoQuadro(item.quadro, u))))].filter(Boolean))
  }, [item.quadro, unidades])
  useEffect(() => {
    if (BLOCOS_QUADRO[item.quadro]) { setLista({ estado: 'ok', itens: indicadoresDoBloco(item.quadro, ano) }); return undefined }
    const ps = pedidos ? JSON.parse(pedidos).map((x) => JSON.parse(x)) : []
    if (!ps.length) { setLista({ estado: 'vazio', itens: [] }); return undefined }
    let vivo = true
    setLista({ estado: 'carregando', itens: [] })
    Promise.all(ps.map((p) => comLimiteTempo(pedirQuadroCampanha({ year: ano, ...p })).catch(() => null))).then((qs) => {
      if (!vivo) return
      if (qs.some((q) => !q)) { setLista({ estado: 'erro', itens: [] }); return }
      setLista({ estado: 'ok', itens: [...new Set(qs.flatMap((q) => q.kpis.map((k) => k.indicador)))] })
    })
    return () => { vivo = false }
  }, [pedidos, ano, tentativa, item.quadro])

  return (
    <div className="rounded-md border border-slate-200 p-3 space-y-3">
      <div className="flex min-h-6 items-center justify-between">
        <p className="text-xs font-bold text-slate-700">Indicador {numero}{item.regra_chave && <SeloChave />}</p>
        {onRemover && <button type="button" onClick={onRemover} title="Retirar este indicador" aria-label={`Retirar o indicador ${numero}`} className="p-1 rounded text-red-500 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block"><span className={ROTULO}>Quadro da Matriz de KPIs *</span>
          <select className={CAMPO} value={item.quadro} onChange={(e) => onMudar({ quadro: e.target.value, indicador: '' })}>
            <option value="">Selecione…</option>
            {GRUPOS_QUADROS.map((g) => <optgroup key={g.alcance} label={g.nome}>{g.quadros.map((q) => <option key={q} value={q}>{nomeQuadro(q)}</option>)}</optgroup>)}
          </select></label>
        <label className="block"><span className={ROTULO}>Indicador *</span>
          <select className={CAMPO} value={item.indicador} disabled={lista.estado !== 'ok'} onChange={(e) => onMudar({ indicador: e.target.value })}>
            <option value="">{lista.estado === 'carregando' ? 'Carregando indicadores…' : 'Selecione…'}</option>
            {[...new Set([...(item.indicador ? [item.indicador] : []), ...lista.itens])].map((i) => <option key={i} value={i}>{i}</option>)}
          </select></label>
      </div>
      <label className="flex items-start gap-2 text-[11px] text-slate-700 cursor-pointer">
        <input type="checkbox" className="mt-0.5" checked={item.regra_chave} onChange={(e) => onMudar({ regra_chave: e.target.checked })} />
        <span><b>Regra-chave</b><span className="block text-slate-500">Quem não alcançar a 1ª categoria deste indicador não recebe nenhum bônus, mesmo batendo os demais.</span></span>
      </label>
      {lista.estado === 'erro' && <p role="alert" className="text-xs text-red-600">Não foi possível ler os indicadores da Matriz. <button type="button" onClick={() => setTentativa((n) => n + 1)} className="font-semibold underline">Tentar de novo</button></p>}
      <fieldset>
        <legend className={ROTULO}>Categorias *</legend>
        <table className="w-full text-xs">
          <thead><tr><th className={TH}>Categoria</th><th className={TH}>A partir de (% da meta)</th><th className={TH}>Valor por pessoa</th></tr></thead>
          <tbody>
            {CATEGORIAS.map((c) => (
              <tr key={c.k} className="border-t border-slate-100">
                <td className="p-2"><Selo categoria={c} /></td>
                <td className="p-2"><PctInput rotulo={`% da meta para ${c.nome}`} value={item.categorias[c.k]?.min ?? null} onChange={(v) => mudarCategoria(c.k, 'min', v)} /></td>
                <td className="p-2"><MoedaInput rotulo={`Valor de ${c.nome}`} value={item.categorias[c.k]?.valor ?? null} onChange={(v) => mudarCategoria(c.k, 'valor', v)} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-1 text-[11px] text-slate-500">Para não usar uma categoria, apague a % dela.</p>
      </fieldset>
    </div>
  )
}

// Regras com as mesmas empresas e os mesmos cargos ficam juntas: na tela são uma regra só, com vários indicadores
// (no banco, uma linha por indicador).
export function agruparRegras(regras) {
  const grupos = new Map()
  for (const r of regras) {
    const k = JSON.stringify([[...r.unidades].sort(), [...r.cargos].sort()])
    grupos.set(k, [...(grupos.get(k) || []), r])
  }
  return [...grupos.values()]
}

let proximaChave = 1
const novoItem = (x) => ({ chave: proximaChave++, id: null, quadro: '', indicador: '', categorias: CATEGORIAS_INICIAIS, regra_chave: false, ...x })

// regras = os indicadores da regra em edição (mesmas empresas e cargos); null = regra nova.
function FormRegra({ regras, campanhaId, empresas, funcionarios, ano, podeExcluir, onFechar, onSalva, onRecarregar }) {
  const { user } = useAuth()
  const [f, setF] = useState(() => ({
    unidades: regras?.[0].unidades || empresas.map((e) => e.id),
    cargos: regras?.[0].cargos || [],
    itens: regras?.map((x) => novoItem({ id: x.id, quadro: x.quadro, indicador: x.indicador, categorias: x.categorias, regra_chave: !!x.regra_chave })) || [novoItem()],
  }))
  const [retirados, setRetirados] = useState([]) // ids já gravados que saem ao Salvar
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const mudar = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErro(null) }
  const alternarEmpresa = (id) => mudar('unidades', f.unidades.includes(id) ? f.unidades.filter((x) => x !== id) : [...f.unidades, id])
  const mudarItem = (chave, parte) => { setF((x) => ({ ...x, itens: x.itens.map((i) => (i.chave === chave ? { ...i, ...parte } : i)) })); setErro(null) }
  const retirarItem = (i) => { if (i.id) setRetirados((x) => [...x, i.id]); mudar('itens', f.itens.filter((x) => x.chave !== i.chave)) }
  // Indicador novo já vem com o quadro e as % do último; o valor em R$ fica para preencher.
  const adicionarItem = () => {
    const ult = f.itens[f.itens.length - 1]
    mudar('itens', [...f.itens, novoItem({ quadro: ult.quadro, categorias: Object.fromEntries(CATEGORIAS.map((c) => [c.k, { min: ult.categorias[c.k]?.min ?? null, valor: null }])) })])
  }

  // Cargos com gente nas empresas marcadas (e os já escolhidos), com a quantidade de pessoas.
  const cargos = useMemo(() => {
    const qtd = new Map(f.cargos.map((c) => [c, 0]))
    for (const u of f.unidades) for (const p of pessoasDaUnidade(funcionarios, u)) { const c = normNome(p.cargo_nome); if (c) qtd.set(c, (qtd.get(c) || 0) + 1) }
    return [...qtd].sort((a, b) => a[0].localeCompare(b[0]))
  }, [f.unidades, f.cargos, funcionarios])
  const visiveis = cargos.filter(([c]) => c.includes(normNome(busca)))

  const salvar = async (e) => {
    e.preventDefault()
    const faltaNoItem = (x, i) => {
      const msg = !x.quadro ? 'escolha o quadro da Matriz de KPIs.' : !x.indicador ? 'escolha o indicador.'
        : f.itens.some((y, j) => j < i && y.quadro === x.quadro && y.indicador === x.indicador) ? 'já está nesta regra.' : erroDasCategorias(x.categorias)
      return msg && `Indicador ${i + 1}${x.indicador ? ` (${x.indicador})` : ''}: ${msg}`
    }
    const falta = !f.unidades.length ? 'Marque pelo menos uma empresa.' : !f.cargos.length ? 'Marque pelo menos um cargo.'
      : f.itens.map(faltaNoItem).find(Boolean)
    if (falta) { setErro(falta); return }
    setSalvando(true)
    try {
      for (const { chave, id, quadro, indicador, categorias, regra_chave } of f.itens) {
        const salva = await apiService.salvarCampanhaCategoriaRegra(id, campanhaId, { unidades: f.unidades, cargos: f.cargos, quadro, indicador, categorias, regra_chave }, user?.email || null)
        // Guarda o id: se o próximo falhar, salvar de novo atualiza este em vez de repetir.
        if (!id) setF((x) => ({ ...x, itens: x.itens.map((i) => (i.chave === chave ? { ...i, id: salva.id } : i)) }))
      }
      for (const id of retirados) { await apiService.excluirCampanhaCategoriaRegra(id); setRetirados((x) => x.filter((y) => y !== id)) }
      onSalva()
    } catch (err) { setErro(`Nem tudo foi salvo: ${msgErro(err)}`); setSalvando(false); onRecarregar() }
  }

  return (
    <div className="fixed inset-0 z-40 bg-slate-900/40 flex items-center justify-center p-4">
      <form onSubmit={salvar} role="dialog" aria-modal="true" aria-label={regras ? 'Editar regra' : 'Nova regra'} className="w-full max-w-3xl max-h-[96vh] overflow-y-auto rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="text-sm font-bold text-slate-800">{regras ? 'Editar regra' : 'Nova regra'}</h2>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="p-1 rounded text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="p-5 space-y-4">
          <fieldset>
            <legend className={ROTULO}>Empresas *</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {empresas.map((e) => (
                <label key={e.id} className="flex items-start gap-2 text-[11px] text-slate-700">
                  <input type="checkbox" className="mt-0.5" checked={f.unidades.includes(e.id)} onChange={() => alternarEmpresa(e.id)} /> {e.nome}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className={ROTULO}>Cargos * {f.cargos.length > 0 && <span className="font-normal text-slate-500">({f.cargos.length} marcado{f.cargos.length > 1 ? 's' : ''})</span>}</legend>
            <input type="search" className={CAMPO} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar cargo…" aria-label="Buscar cargo" />
            <div className="mt-1.5 max-h-36 overflow-y-auto rounded-md border border-slate-200 p-2 grid grid-cols-1 sm:grid-cols-2 gap-1">
              {!visiveis.length && <p className="text-[11px] text-slate-500">{funcionarios ? 'Nenhum cargo encontrado nas empresas marcadas.' : 'Carregando cargos…'}</p>}
              {visiveis.map(([c, n]) => (
                <label key={c} className="flex items-start gap-2 text-[11px] text-slate-700">
                  <input type="checkbox" className="mt-0.5" checked={f.cargos.includes(c)} onChange={() => mudar('cargos', f.cargos.includes(c) ? f.cargos.filter((x) => x !== c) : [...f.cargos, c])} />
                  <span>{c} <span className="text-slate-500">({n})</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="space-y-3">
            <legend className={ROTULO}>Indicadores * {f.itens.length > 1 && <span className="font-normal text-slate-500">(cada um paga o seu valor, e os valores somam)</span>}</legend>
            {f.itens.map((i, n) => (
              <ItemIndicador key={i.chave} item={i} numero={n + 1} unidades={f.unidades} ano={ano} onMudar={(parte) => mudarItem(i.chave, parte)}
                onRemover={f.itens.length > 1 && (!i.id || podeExcluir) ? () => retirarItem(i) : null} />
            ))}
            <button type="button" onClick={adicionarItem} className="inline-flex items-center gap-1.5 rounded-md border border-blue-600 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"><Plus className="h-3.5 w-3.5" /> Adicionar indicador</button>
          </fieldset>
          {erro && <p role="alert" className="text-xs text-red-600">{erro}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button type="button" onClick={onFechar} className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">Cancelar</button>
          <button type="submit" disabled={salvando} className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
            {salvando && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Salvar
          </button>
        </div>
      </form>
    </div>
  )
}

export default function CampanhaCategoria({ cadastro, onVoltar }) {
  const { user, hasPermission, hasActionOrDefault } = useAuth()
  const abas = ABAS_TELA.filter((a) => a.perms.some((p) => hasPermission(p)))
  const [abaEscolhida, setAba] = useState('regras')
  const aba = abas.some((a) => a.k === abaEscolhida) ? abaEscolhida : abas[0]?.k
  const verBonus = hasPermission('bi/campanha/resultado')
  const podeEditar = hasActionOrDefault('bi/campanha/regras', 'editar')
  const podeExcluir = hasActionOrDefault('bi/campanha/regras', 'excluir_regra')

  const [nomes, setNomes] = useState({})
  const [funcionarios, setFuncionarios] = useState(null) // null = carregando
  const [regras, setRegras] = useState(null)
  const [erro, setErro] = useState(null)
  const [form, setForm] = useState(null)
  const carregarRegras = useCallback(() => apiService.getCampanhaCategoriaRegras(cadastro.id).then(setRegras)
    .catch((err) => { setErro(`Não foi possível carregar as regras: ${msgErro(err)}`) }), [cadastro.id])
  useEffect(() => { carregarRegras() }, [carregarRegras])
  useEffect(() => {
    apiService.getEmpresas().then((l) => setNomes(Object.fromEntries(l.map((e) => [e.id, e.empresa_fantasia || e.nome_empresa])))).catch(() => {})
    apiService.getFuncionarios().then((l) => setFuncionarios(l.filter(trabalhando)))
      .catch((err) => setErro(`Não foi possível carregar os funcionários: ${msgErro(err)}`))
  }, [])

  const empresas = CAMPANHA.unidades.filter((e) => cadastro.unidades.includes(e.id) && hasPermission(PERM_EMPRESA[e.id]))
    .map((e) => ({ id: e.id, nome: nomes[e.empresaId] || `CAIOBÁ TRUCKS - ${e.nome.toUpperCase()}` }))
  const nomeEmpresa = (id) => empresas.find((e) => e.id === id)?.nome || id
  const idsEmpresas = empresas.map((e) => e.id).join(',')
  const [unidade, setUnidade] = useState('') // '' = todas as liberadas
  const motos = UNIDADES_MOTOS.filter((x) => cadastro.unidades.includes(x.id))

  const periodos = useMemo(() => periodosDaCampanha(cadastro), [cadastro])
  // Abre no período em andamento; senão, no último encerrado; senão, no primeiro.
  const [periodoId, setPeriodoId] = useState(() => (periodos.find((p) => p.situacao === 'andamento') || periodos.filter((p) => p.situacao === 'encerrado').pop() || periodos[0]).id)
  const periodo = periodos.find((p) => p.id === periodoId) || periodos[0]

  // Conferido: valores congelados do período, por empresa. fotos = { [unidade]: { dados, fechado_em, fechado_por } }; null = carregando.
  const [versaoFotos, setVersaoFotos] = useState(0)
  const [lidasFotos, setLidasFotos] = useState({ id: null, fotos: null })
  useEffect(() => {
    let vivo = true
    apiService.getCampanhaPeriodoFotos(cadastro.id, periodo.id).then((x) => { if (vivo) setLidasFotos({ id: periodo.id, fotos: x }) })
      .catch((err) => { if (vivo) setErro(`Não foi possível verificar o que já foi conferido: ${msgErro(err)}`) })
    return () => { vivo = false }
  }, [cadastro.id, periodo.id, versaoFotos])
  const fotos = lidasFotos.id === periodo.id ? lidasFotos.fotos : null

  // Uma linha por regra × pessoa, só das empresas liberadas e ainda não conferidas.
  const base = useMemo(() => (!fotos ? [] : regras || []).flatMap((r) => r.unidades.filter((u) => !fotos[u] && idsEmpresas.split(',').includes(u) && (!unidade || u === unidade))
    .flatMap((u) => pessoasDaUnidade(funcionarios, u).filter((f) => r.cargos.includes(normNome(f.cargo_nome))).map((f) => {
      const pessoa = pessoaDe(f)
      const pedido = pedidoDoQuadro(r.quadro, u, pessoa.nome)
      return { id: `${r.id}|${u}|${pessoa.id}`, regra: r, unidade: u, pessoa, pedido: chavePedido(pedido) }
    }))).sort((a, b) => a.pessoa.nome.localeCompare(b.pessoa.nome)), [regras, funcionarios, idsEmpresas, unidade, fotos])

  // Quadros da Matriz de que as linhas precisam: { pedido: quadro | false (não respondeu) }. Cada um aparece ao chegar.
  const [versao, setVersao] = useState(0)
  const sync = useSincronizacaoKpi((status) => { if (status !== 'ERRO') setVersao((n) => n + 1) })
  useAtualizacaoDiaria(sync, user?.email) // 1ª abertura do dia atualiza sozinha, igual à Matriz
  const [quadros, setQuadros] = useState({})
  const pedidos = useMemo(() => JSON.stringify([...new Set(base.map((l) => l.pedido))].filter(Boolean).sort()), [base])
  const apurar = aba !== 'regras' && periodo.situacao !== 'futuro'
  useEffect(() => {
    setQuadros({})
    if (!apurar) return undefined
    let vivo = true
    for (const chave of JSON.parse(pedidos)) {
      lerQuadro(JSON.parse(chave), periodo, versao > 0)
        .catch(() => null).then((q) => { if (vivo) setQuadros((x) => ({ ...x, [chave]: q || false })) })
    }
    return () => { vivo = false }
  }, [pedidos, apurar, periodo, versao])

  const vivas = aplicarRegraChave(base.map((l) => {
    const q = quadros[l.pedido]
    const valor = q ? valorDoIndicador(q, l.regra.indicador, periodo) : null
    const categoria = categoriaDe(valor?.atingimento, l.regra.categorias)
    const aviso = !l.pedido ? 'Quadro não disponível para esta empresa' : q === undefined ? null : q === false ? 'A Matriz não respondeu'
      : !valor ? 'Indicador não existe neste quadro' : valor.meta == null ? 'Sem meta na Matriz' : valor.realizado == null ? 'Sem resultado na Matriz' : valor.atingimento == null ? 'Meta zerada' : null
    return { ...l, carregando: !!l.pedido && q === undefined, valor, categoria, aviso, bonus: categoria?.valor || 0 }
  }))
  // Empresa conferida: as linhas da foto, como estavam (pessoas, regras e valores).
  const congeladas = empresas.filter((e) => fotos?.[e.id] && (!unidade || e.id === unidade))
  const linhas = [...vivas, ...congeladas.flatMap((e) => fotos[e.id].dados.linhas)].sort((a, b) => a.pessoa.nome.localeCompare(b.pessoa.nome))
  const carregando = !fotos || regras === null || funcionarios === null || linhas.some((l) => l.carregando)
  const semResposta = linhas.filter((l) => l.aviso).length

  const regrasDaEmpresa = (regras || []).filter((r) => r.unidades.some((u) => empresas.some((e) => e.id === u) && (!unidade || u === unidade)))
  // Cargo escolhido ('' = todos): os cargos que aparecem na tabela da aba. Se não existir nela, mostra todos.
  const [cargo, setCargo] = useState('')
  const cargosTela = [...new Set(aba === 'regras' ? regrasDaEmpresa.flatMap((r) => r.cargos) : linhas.map((l) => normNome(l.pessoa.cargo)))].sort((a, b) => a.localeCompare(b))
  const cargoAtivo = cargosTela.includes(cargo) ? cargo : ''
  const regrasVisiveis = cargoAtivo ? regrasDaEmpresa.filter((r) => r.cargos.includes(cargoAtivo)) : regrasDaEmpresa
  const doCargo = (l) => !cargoAtivo || normNome(l.pessoa.cargo) === cargoAtivo
  // Funcionário escolhido ('' = todos); se não participar na empresa escolhida, mostra todos.
  const [funcionario, setFuncionario] = useState('')
  const opcoesFunc = opcoesFuncionarios(linhas.filter(doCargo).map((l) => ({ nome: l.pessoa.nome, cargo: l.pessoa.cargo, sigla: unidade ? '' : nomeEmpresa(l.unidade) })))
  const funcionarioAtivo = opcoesFunc.some((o) => o.id === funcionario) ? funcionario : ''
  const achou = (l) => doCargo(l) && (!funcionarioAtivo || normNome(l.pessoa.nome) === funcionarioAtivo)
  // Pagamento: soma das regras de cada pessoa.
  const pagamentos = [...linhas.reduce((m, l) => {
    const p = m.get(l.pessoa.id) || { pessoa: l.pessoa, unidades: new Set(), itens: [], total: 0 }
    p.unidades.add(l.unidade); p.itens.push(l); p.total += l.bonus
    return m.set(l.pessoa.id, p)
  }, new Map()).values()]
  const pagamentosVisiveis = pagamentos.filter(achou)

  // ── Conferido / Reabrir o período da empresa escolhida (mesmas permissões do Modelo por Peso) ──
  const podeConferir = hasActionOrDefault('bi/campanha/apuracao', 'fechar_mes')
  const podeReabrir = hasActionOrDefault('bi/campanha/apuracao', 'reabrir_mes')
  const lojaConf = unidade || (empresas.length === 1 ? empresas[0].id : '')
  const [conferindo, setConferindo] = useState(false)
  const [msgConf, setMsgConf] = useState(null)
  useEffect(() => { setMsgConf(null) }, [periodo.id, unidade])
  const semLeitura = vivas.some((l) => l.aviso === 'A Matriz não respondeu')
  const motivoConferir = !lojaConf ? 'Escolha uma empresa para marcar como conferido'
    : carregando ? 'Aguarde carregar os resultados' : !vivas.length ? 'Nenhum resultado para conferir nesta empresa'
      : semLeitura ? 'A Matriz não respondeu para algum indicador. Atualize os números antes de conferir' : null
  const gravarConferencia = async (acao, falha) => {
    setConferindo(true); setMsgConf(null)
    try { await acao(); setVersaoFotos((n) => n + 1) } catch (err) { setMsgConf(`${falha}: ${msgErro(err)}`) } finally { setConferindo(false) }
  }
  const conferir = async () => {
    const avisos = [
      periodo.situacao === 'andamento' && 'Atenção: este período ainda não terminou.',
      semResposta > 0 && `Atenção: ${semResposta} ${semResposta > 1 ? 'resultados estão' : 'resultado está'} sem valor na Matriz e ${semResposta > 1 ? 'ficam' : 'fica'} como R$ 0,00.`,
    ].filter(Boolean).map((x) => `\n\n${x}`).join('')
    if (!await confirmar(`Marcar ${periodo.label} de ${nomeEmpresa(lojaConf)} como conferido?${avisos}\n\nO Resultado e o Pagamento deste período ficam congelados como estão agora, mesmo que as regras mudem depois. Só quem tem permissão pode reabrir.`)) return
    const dados = { versao: 1, modelo: 'categoria', periodo: { id: periodo.id, label: periodo.label }, linhas: vivas.filter((l) => l.unidade === lojaConf) }
    await gravarConferencia(() => apiService.conferirCampanhaPeriodo(cadastro.id, periodo, lojaConf, dados, user?.email || null), 'Não foi possível marcar como conferido')
  }
  const reabrir = async (id) => {
    if (!await confirmar(`Reabrir ${periodo.label} de ${nomeEmpresa(id)}?\n\nOs valores voltam a ser calculados com os dados e as regras atuais (podem mudar).`)) return
    await gravarConferencia(() => apiService.reabrirCampanhaPeriodo(cadastro.id, periodo.id, id, user?.email || null), 'Não foi possível reabrir')
  }

  const excluirRegra = async (r) => {
    if (!await confirmar(`Excluir a regra de ${r.cargos.join(', ')} (${r.indicador})?\n\nEla sai do Resultado e do Pagamento de todos os períodos da campanha.`)) return
    try { await apiService.excluirCampanhaCategoriaRegra(r.id); carregarRegras() } catch (err) { window.alert(`Não foi possível excluir: ${msgErro(err)}`) }
  }
  // Regra com empresa que o usuário não vê: só leitura, para não apagar a parte que ele não enxerga.
  const regraInteira = (r) => r.unidades.every((u) => empresas.some((e) => e.id === u))

  return (
    <div className="p-6 space-y-5 max-w-screen-2xl">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <button type="button" onClick={onVoltar} title="Voltar para Campanhas de Pós-Vendas" aria-label="Voltar para Campanhas de Pós-Vendas"
              className="mr-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400">
              <ArrowLeft className="h-4 w-4" />
            </button>
            <Trophy className="h-5 w-5 text-blue-600" /> {cadastro.nome}
          </h1>
          <p className="mt-1 text-xs text-slate-500">Modelo por Categoria · Período da campanha: {PERIODOS_APURACAO.find((p) => p.k === cadastro.periodo_apuracao)?.label.toLowerCase()}</p>
          {sync.mensagem && <p role="status" className="text-xs text-slate-600 mt-1">{sync.mensagem}</p>}
          {erro && <p role="alert" className="text-xs text-red-600 mt-1">{erro}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          {/* Acima dos seletores: data e hora da última atualização + botão Atualizar números. */}
          <div className="flex min-h-8 items-center gap-2">
            <UltimaAtualizacao sync={sync} />
            <button type="button" onClick={() => sync.iniciar(user?.email)} disabled={sync.executando} title={sync.executando ? 'Atualizando… aguarde terminar' : 'Atualizar números'} aria-label="Atualizar números"
              className="inline-flex items-center justify-center rounded-md border border-blue-200 bg-blue-50 p-1.5 text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-60">
              <RefreshCw className={`h-4 w-4 ${sync.executando ? 'animate-spin' : ''}`} />
            </button>
          </div>
          <div className="flex items-center gap-3 shrink-0 min-h-8">
          {aba !== 'regras' && (
            <label className="flex items-center gap-2"><span className="text-xs text-slate-500 font-medium">Período:</span>
              <select className={SEL_TOPO} value={periodo.id} onChange={(e) => setPeriodoId(e.target.value)}>
                {periodos.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
              </select></label>
          )}
          </div>
        </div>
      </div>

      <div className="flex gap-1 border-b border-slate-200">
        {abas.map(({ k, label, icon: Icon }) => (
          <button key={k} type="button" onClick={() => setAba(k)}
            className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border-b-2 -mb-px transition-colors ${aba === k ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
        <div className="ml-auto flex items-center gap-2 pb-1.5">
          {aba === 'regras' && podeEditar && empresas.length > 0 && (
            <button type="button" onClick={() => setForm({ regras: null })} className="inline-flex items-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700">
              <Plus className="h-3.5 w-3.5" /> Nova regra
            </button>
          )}
          {aba === 'resultado' && apurar && podeConferir && empresas.some((e) => !fotos?.[e.id]) && !(lojaConf && fotos?.[lojaConf]) && (
            <button type="button" onClick={conferir} disabled={!!motivoConferir || conferindo} title={motivoConferir || `Marcar ${periodo.label} desta empresa como conferido (congela os valores)`}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50">
              {conferindo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />} Conferido
            </button>
          )}
        </div>
      </div>

      {/* Filtros abaixo das abas: Empresa e Cargo (todas as abas) e Funcionário no Resultado e no Pagamento. */}
      {empresas.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <SeletorEmpresa value={unidade} onChange={setUnidade} onLimpar={unidade ? () => setUnidade('') : null}>
            <option value="">Todas as empresas</option>
            {empresas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </SeletorEmpresa>
          {cargosTela.length > 0 && (aba === 'regras' || apurar) && (
            <SeletorEmpresa id="campanha-cargo" rotulo="Cargo" textoLimpar="Limpar: mostrar todos os cargos" value={cargoAtivo} onChange={setCargo} onLimpar={cargoAtivo ? () => setCargo('') : null}>
              <option value="">Todos os cargos</option>
              {cargosTela.map((x) => <option key={x} value={x}>{x}</option>)}
            </SeletorEmpresa>
          )}
          {apurar && <SeletorFuncionario value={funcionarioAtivo} onChange={setFuncionario} opcoes={opcoesFunc} />}
        </div>
      )}
      {msgConf && <p role="alert" className="text-xs text-red-600">{msgConf}</p>}
      {apurar && congeladas.map((e) => (
        <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 bg-slate-100 px-4 py-3">
          <p className="flex items-center gap-2 text-xs text-slate-700">
            <Lock className="h-4 w-4 shrink-0 text-slate-600" />
            <span><b>{nomeEmpresa(e.id)}: {periodo.label} conferido</b> — valores congelados em {new Date(fotos[e.id].fechado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}{fotos[e.id].fechado_por ? ` por ${fotos[e.id].fechado_por}` : ''}.</span>
          </p>
          {podeReabrir && (
            <button type="button" onClick={() => reabrir(e.id)} disabled={conferindo}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              <Unlock className="h-3.5 w-3.5" /> Reabrir
            </button>
          )}
        </div>
      ))}
      {motos.length > 0 && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">
          <b>{motos.map((x) => nomes[x.empresaId] || x.nome).join(', ')}</b>: as regras e a apuração da Caiobá Motos ainda não estão disponíveis.
        </p>
      )}
      {!empresas.length && motos.length < cadastro.unidades.length && (
        <p className={`${CARD} p-6 text-sm text-slate-600`}>Nenhuma empresa da campanha está liberada para o seu grupo de acesso. Peça a liberação em Configurações › Grupos de Acessos.</p>
      )}

      {aba === 'regras' && empresas.length > 0 && <PeriodoVigencia cadastro={cadastro} />}
      {aba === 'regras' && empresas.length > 0 && (
        <div className={`${CARD} overflow-x-auto`}>
          <table className="w-full text-xs border-collapse">
            <thead><tr className="bg-slate-50 border-b border-slate-200">
              <th className={TH}>Cargos</th><th className={TH}>Empresas</th><th className={TH}>Indicador</th>
              {CATEGORIAS.map((c) => <th key={c.k} className={TH}>{c.nome}</th>)}
              {(podeEditar || podeExcluir) && <th className={`${TH} text-right`}>Ações</th>}
            </tr></thead>
            <tbody>
              {!regrasVisiveis.length && <tr><td colSpan={8} className="p-6 text-center text-slate-500">{regras ? 'Nenhuma regra cadastrada.' : erro ? '—' : 'Carregando…'}{regras && podeEditar ? ' Clique em Nova regra para começar.' : ''}</td></tr>}
              {agruparRegras(regrasVisiveis).flatMap((grupo) => [...grupo.map((r, n) => (
                <tr key={r.id} className="border-b border-slate-100 align-top">
                  {n === 0 && <>
                  <td rowSpan={grupo.length + 1} className="p-2.5 font-semibold text-slate-800">{r.cargos.map((c) => <span key={c} className="block">{c}</span>)}</td>
                  <td rowSpan={grupo.length + 1} className="p-2.5 text-slate-700">{r.unidades.filter((u) => empresas.some((e) => e.id === u)).map((u) => <span key={u} className="block">{nomeEmpresa(u)}</span>)}</td>
                  </>}
                  <td className="p-2.5 text-slate-700">{r.indicador}{r.regra_chave && <SeloChave />}<span className="block text-[11px] text-slate-500">{nomeQuadro(r.quadro)}</span></td>
                  {CATEGORIAS.map((c) => (
                    <td key={c.k} className="p-2.5 whitespace-nowrap text-slate-700">
                      {r.categorias[c.k]?.min ? <>≥ {pctTxt(r.categorias[c.k].min)}<span className="block font-semibold text-slate-900">{moeda(r.categorias[c.k].valor)}</span></> : '—'}
                    </td>
                  ))}
                  {(podeEditar || podeExcluir) && (
                    <td className="p-2.5 text-right whitespace-nowrap">
                      {n === 0 && podeEditar && regraInteira(r) && <button type="button" onClick={() => setForm({ regras: grupo })} title="Editar regra e indicadores" aria-label={`Editar regra ${r.cargos.join(', ')}`} className="p-1.5 rounded text-slate-500 hover:bg-slate-100"><Pencil className="h-3.5 w-3.5" /></button>}
                      {podeExcluir && regraInteira(r) && <button type="button" onClick={() => excluirRegra(r)} title="Excluir este indicador" aria-label={`Excluir o indicador ${r.indicador}`} className="p-1.5 rounded text-red-500 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </td>
                  )}
                </tr>
              )),
              // Total de cada categoria: quanto a pessoa recebe se alcançar a mesma categoria em todos os indicadores.
              (
                <tr key={`total-${grupo[0].id}`} className="border-b border-slate-200 bg-slate-50 font-bold text-slate-900">
                  <td className="p-2.5" title="Soma dos indicadores, se a pessoa alcançar a mesma categoria em todos">Total do cargo <span className="block text-[11px] font-normal text-slate-500">por pessoa</span></td>
                  {CATEGORIAS.map((c) => {
                    const usadas = grupo.filter((r) => r.categorias[c.k]?.min)
                    return <td key={c.k} className="p-2.5 whitespace-nowrap tabular-nums">{usadas.length ? moeda(usadas.reduce((a, r) => a + (Number(r.categorias[c.k].valor) || 0), 0)) : '—'}</td>
                  })}
                  {(podeEditar || podeExcluir) && <td />}
                </tr>
              )])}
            </tbody>
          </table>
        </div>
      )}

      {aba !== 'regras' && empresas.length > 0 && periodo.situacao === 'futuro' && <p className={`${CARD} p-6 text-xs text-slate-600`}>O período {periodo.label} ainda não começou.</p>}
      {apurar && empresas.length > 0 && ((carregando && !erro) || periodo.situacao === 'andamento') && (
        <div className="flex flex-wrap items-center gap-3">
          {carregando && !erro && <span role="status" className="inline-flex items-center gap-1.5 text-xs text-slate-600"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Lendo a Matriz de KPIs…</span>}
          {periodo.situacao === 'andamento' && vivas.length > 0 && <span className="text-xs text-amber-700">Período em andamento: a categoria ainda pode mudar.</span>}
        </div>
      )}

      {aba === 'resultado' && apurar && empresas.length > 0 && (
        <div className={`${CARD} overflow-x-auto`}>
          <table className="w-full text-xs border-collapse">
            <thead><tr className="bg-slate-50 border-b border-slate-200">
              <th className={TH}>Funcionário</th><th className={TH}>Empresa</th><th className={TH}>Indicador</th>
              <th className={`${TH} text-right`}>Meta</th><th className={`${TH} text-right`}>Realizado</th>
              <th className={`${TH} text-right`}><span className="inline-flex items-center gap-1">% da meta <BotaoInfo titulo="% da meta" info={INFO_CATEGORIA.atingimento} /></span></th>
              <th className={TH}><span className="inline-flex items-center gap-1">Categoria <BotaoInfo titulo="Categoria" info={INFO_CATEGORIA.categoria} /></span></th>
              {verBonus && <th className={`${TH} text-right`}>Bônus</th>}
            </tr></thead>
            <tbody>
              {!linhas.filter(achou).length && !(regras === null || funcionarios === null) && <tr><td colSpan={8} className="p-6 text-center text-slate-500">{!regras.length ? 'Cadastre as regras da campanha para ver o resultado.' : 'Nenhum funcionário encontrado.'}</td></tr>}
              {linhas.filter(achou).map((l) => (
                <tr key={l.id} className="border-b border-slate-100">
                  <td className="p-2.5 font-medium text-slate-800">{l.pessoa.nome}<span className="block text-[11px] font-normal text-slate-500">{l.pessoa.cargo}</span></td>
                  <td className="p-2.5 text-slate-700">{nomeEmpresa(l.unidade)}</td>
                  <td className="p-2.5 text-slate-700">{l.regra.indicador}{l.regra.regra_chave && <SeloChave />}</td>
                  <td className="p-2.5 text-right tabular-nums text-slate-700">{valorNaTela(l.valor, 'meta')}</td>
                  <td className="p-2.5 text-right tabular-nums text-slate-700">{valorNaTela(l.valor, 'realizado')}</td>
                  <td className="p-2.5 text-right tabular-nums font-semibold text-slate-900">{l.valor?.atingimento == null ? '—' : pctTxt(l.valor.atingimento)}</td>
                  <td className="p-2.5">{l.carregando ? <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" /> : l.aviso ? <span className="text-amber-700">{l.aviso}</span> : <Selo categoria={l.categoria} />}</td>
                  {verBonus && <td className="p-2.5 text-right tabular-nums font-semibold text-slate-900">{l.carregando || l.aguardaChave || l.aviso ? '—' : moeda(l.bonus)}
                    {l.bloqueio.length > 0 && <span className="block text-[10px] font-normal text-red-700" title={`Não atingida: ${l.bloqueio.join(', ')}`}>Regra-chave não atingida</span>}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {aba === 'pagamento' && apurar && empresas.length > 0 && (
        <>
          {!carregando && semResposta > 0 && <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">{semResposta} {semResposta > 1 ? 'resultados estão' : 'resultado está'} sem valor na Matriz e {semResposta > 1 ? 'entraram' : 'entrou'} como R$ 0,00. O motivo de cada um está na aba Resultado.</p>}
          <div className={`${CARD} overflow-x-auto`}>
            <table className="w-full text-xs border-collapse">
              <thead><tr className="bg-slate-50 border-b border-slate-200">
                <th className={TH}>Funcionário</th><th className={TH}>Empresa</th><th className={TH}>Categorias</th>
                <th className={`${TH} text-right`}><span className="inline-flex items-center gap-1">Total a pagar <BotaoInfo titulo="Total a pagar" info={INFO_CATEGORIA.pagamento} /></span></th>
              </tr></thead>
              <tbody>
                {carregando && <tr><td colSpan={4} className="p-6 text-center text-slate-500">{erro ? '—' : 'Os valores aparecem quando todos os resultados chegarem.'}</td></tr>}
                {!carregando && !pagamentosVisiveis.length && <tr><td colSpan={4} className="p-6 text-center text-slate-500">Nenhum funcionário encontrado.</td></tr>}
                {!carregando && pagamentosVisiveis.map((p) => (
                  <tr key={p.pessoa.id} className="border-b border-slate-100">
                    <td className="p-2.5 font-medium text-slate-800">{p.pessoa.nome}<span className="block text-[11px] font-normal text-slate-500">{p.pessoa.cargo}</span></td>
                    <td className="p-2.5 text-slate-700">{[...p.unidades].map(nomeEmpresa).join(', ')}</td>
                    <td className="p-2.5 space-y-1">{p.itens.map((l) => <span key={l.id} className="block text-slate-700">{l.regra.indicador}{l.regra.regra_chave && <SeloChave />}: {l.aviso ? <span className="text-amber-700">{l.aviso}</span> : <><Selo categoria={l.categoria} /> {l.categoria && !l.bloqueio.length && moeda(l.bonus)}</>}</span>)}
                      {p.itens.some((l) => l.bloqueio.length) && <span className="block font-semibold text-red-700">Sem bônus: regra-chave não atingida — {[...new Set(p.itens.flatMap((l) => l.bloqueio))].join(', ')}</span>}</td>
                    <td className="p-2.5 text-right tabular-nums font-semibold text-slate-900">{moeda(p.total)}</td>
                  </tr>
                ))}
              </tbody>
              {!carregando && pagamentosVisiveis.length > 0 && (
                <tfoot><tr className="bg-slate-50 font-bold text-slate-900"><td className="p-2.5" colSpan={3}>Total</td><td className="p-2.5 text-right tabular-nums">{moeda(pagamentosVisiveis.reduce((a, p) => a + p.total, 0))}</td></tr></tfoot>
              )}
            </table>
          </div>
        </>
      )}

      {form && <FormRegra regras={form.regras} podeExcluir={podeExcluir} onRecarregar={carregarRegras} campanhaId={cadastro.id} empresas={empresas} funcionarios={funcionarios} ano={periodo.ano} onFechar={() => setForm(null)} onSalva={() => { setForm(null); carregarRegras() }} />}
    </div>
  )
}
