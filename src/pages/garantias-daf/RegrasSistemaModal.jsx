import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Settings, X, Loader2, Activity, FileText, DollarSign, ChevronLeft, ChevronRight, ChevronDown, Copy, CalendarPlus } from 'lucide-react'
import { apiService } from '../../services/api'
import { carregarRegrasMes, indexarRegrasMes, prazosDoMes } from './regrasGarantiasMes'
import { confirmar } from '../../components/AvisoGlobal'

// Menus da engrenagem: cada aba de Garantias DAF com as regras que ela usa.
// mensais: regras que também têm valor por mês (gar_regras_mes) — colunas da tabela Janeiro..Dezembro.
// inicio: data de onde a contagem parte — o mês dela escolhe a regra. controla: onde o prazo aparece.
const ABAS_REGRAS = [
  { key: 'oficina', label: 'Na Oficina', icon: Activity,
    mensais: [
      { campo: 'dias_oficina', curto: 'Dias na Oficina', inicio: 'criação da OS', controla: 'Controla o card Mais de N Dias na Oficina.' },
      { campo: 'dias_encerrar_mecanico', curto: 'Após o mecânico', inicio: 'encerramento pelo mecânico', controla: 'A coluna Dias após fica verde até o prazo e vermelha acima dele.' },
    ] },
  { key: 'garantista', label: 'Com Garantista', icon: FileText,
    mensais: [
      { campo: 'dias_digitacao', curto: 'Digitação', inicio: 'fechamento da OS', controla: 'Até o prazo fica em A Digitar; depois, em Digitação Atrasada.' },
      { campo: 'dias_solucao', curto: 'Solução', inicio: 'digitação da garantia', controla: 'Dentro / Fora do prazo do card Aguardando Aprovação DAF.' },
      { campo: 'dias_recusa', curto: 'Recusa', inicio: 'Data Final Avaliação', controla: 'No prazo / Fora do prazo do card Recusas.' },
      { campo: 'dias_faturar', curto: 'Faturar', inicio: 'aprovação do faturamento (dia em que virou FA)', controla: 'No prazo / Fora do prazo do card Aprovada e o KPI Aprovada sem Faturamento da Matriz (só as fora do prazo).' },
    ] },
  { key: 'titulos', label: 'Títulos a Receber', icon: DollarSign,
    mensais: [{ campo: 'dias_nf_envio', curto: 'Envio da NF', inicio: 'emissão da NF', controla: 'NF não enviada à fábrica a partir desse prazo entra em NF sem envio.' }] },
]
const grupoDoTipo = (agrupamento) => (/moto/i.test(agrupamento || '') ? 'Motos' : 'Trucks')
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

// '' → null · inteiro > 0 → número · outro → NaN (inválido)
const paraDias = (txt) => {
  const t = String(txt ?? '').trim()
  if (t === '') return null
  const n = Number(t)
  return Number.isInteger(n) && n > 0 ? n : NaN
}
const txt = (v) => (v != null && v !== '' ? String(v) : '')

// Prazos da Garantias DAF, gravados mês a mês, ano a ano (gar_regras_mes) — desde 11/12/2026 não há mais "regra geral"
// na tela: cada mês mostra o seu número. Ano ainda não gravado mostra (e usa) os prazos do último mês gravado antes dele.
// onSalvo(cfg, meses) recebe a configuração (gar_configuracoes: cores da coluna Dias) e os prazos mensais recarregados.
// tiposExtras: Map sigla → descrição de tipos que só existem nas garantias (fora do cadastro).
// abaInicial: 'oficina' | 'garantista' | 'titulos' · somenteAba: sem os menus no topo
// embutido (25/11/2026): só o miolo, dentro da janela única "Regras e Metas" — a aba vem de abaInicial (muda junto) e
// quem grava é a janela de fora, pela função entregue em registrarSalvar.
export default function RegrasSistemaModal({ onClose, onSalvo, usuario, tiposExtras, abaInicial, somenteAba = false, embutido = false, registrarSalvar }) {
  const [aba, setAba] = useState(ABAS_REGRAS.some(a => a.key === abaInicial) ? abaInicial : 'oficina')
  useEffect(() => { if (embutido && ABAS_REGRAS.some(a => a.key === abaInicial)) setAba(abaInicial) }, [abaInicial, embutido])
  const [carregando, setCarregando] = useState(true)
  const [tiposDim, setTiposDim] = useState([])
  // Cores da coluna Dias (tabela Com Garantista): amarelo a partir de N, vermelho acima de M
  const [corAmareloInput, setCorAmareloInput] = useState('20')
  const [corVermelhoInput, setCorVermelhoInput] = useState('30')
  const [temColunaCores, setTemColunaCores] = useState(false)
  const [selecionadosTipos, setSelecionadosTipos] = useState(new Set())
  const [valorAplicarTipos, setValorAplicarTipos] = useState('14')
  // mapa: prazos gravados no banco ('aaaa-mm' → linha) · anos: só os anos mexidos aqui { 2026: [12 linhas] } — Salvar grava
  const [cfgGeral, setCfgGeral] = useState(null)
  const [mapa, setMapa] = useState({})
  const [ano, setAno] = useState(new Date().getFullYear())
  const [anos, setAnos] = useState({})
  const [mesTiposAberto, setMesTiposAberto] = useState(null) // índice do mês com "Por tipo" aberto
  const [replicar, setReplicar] = useState(null) // null | { origem, destinos: Set de índices }
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState(null)

  const abaCfg = ABAS_REGRAS.find(a => a.key === aba)
  const mensais = abaCfg.mensais

  useEffect(() => {
    Promise.all([
      apiService.getConfiguracoesGarantias(),
      apiService.getRegrasGarantiasMes(),
      apiService.getTiposOS().catch(() => []),
    ]).then(([cfg, lista, tipos]) => {
      setCfgGeral(cfg)
      setMapa(indexarRegrasMes(lista))
      setTemColunaCores(!!cfg && 'dias_cor_amarelo' in cfg && 'dias_cor_vermelho' in cfg)
      setCorAmareloInput(String(cfg?.dias_cor_amarelo ?? 20))
      setCorVermelhoInput(String(cfg?.dias_cor_vermelho ?? 30))
      setTiposDim(tipos.filter(t => t.classificacao === 'Garantia' && t.sigla))
      setCarregando(false)
    }).catch(err => setErro('Erro ao carregar os prazos: ' + (err.message || String(err))))
  }, [])

  const chaveMes = (a, idx) => `${a}-${String(idx + 1).padStart(2, '0')}`
  const anoGravado = (a) => MESES.every((_, i) => mapa[chaveMes(a, i)])
  // As 12 linhas do ano com os números que valem em cada mês (texto, para os campos)
  const linhasDoAno = (a) => MESES.map((_, i) => {
    const v = prazosDoMes(mapa, chaveMes(a, i), cfgGeral)
    return {
      ...Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'dias_solucao_por_tipo').map(([k, x]) => [k, txt(x)])),
      dias_solucao_por_tipo: Object.fromEntries(Object.entries(v.dias_solucao_por_tipo).map(([k, x]) => [k, txt(x)])),
    }
  })

  // Todos os tipos de garantia do cadastro de Tipos de OS + os que só existem nas garantias.
  // Aba da lista de tipos (Trucks | Motos), pelo agrupamento do cadastro de Tipos de OS
  const [grupoTipos, setGrupoTipos] = useState('Trucks')
  const tipos = useMemo(() => {
    const map = new Map()
    for (const t of tiposDim) {
      const sigla = String(t.sigla).trim().toUpperCase()
      if (!map.has(sigla)) map.set(sigla, { descricao: t.tipo_os || sigla, grupo: grupoDoTipo(t.agrupamento_nome) })
    }
    // Tipos que só existem nas garantias (fora do cadastro) ficam em Trucks — Garantias DAF é da Caiobá Trucks
    for (const [sigla, descricao] of (tiposExtras || new Map())) {
      if (!map.has(sigla)) map.set(sigla, { descricao, grupo: 'Trucks' })
    }
    return Array.from(map, ([sigla, v]) => ({ sigla, ...v }))
      .sort((a, b) => a.sigla.localeCompare(b.sigla, 'pt-BR'))
  }, [tiposDim, tiposExtras])

  const toggleSelecionado = (sigla) => setSelecionadosTipos(prev => {
    const next = new Set(prev)
    if (next.has(sigla)) next.delete(sigla)
    else next.add(sigla)
    return next
  })

  const linhasAno = anos[ano] || linhasDoAno(ano)
  // fn(linha, índice) → linha nova; o ano passa a ser gravado no Salvar
  const alterarLinhas = (fn) => setAnos(p => ({ ...p, [ano]: (p[ano] || linhasDoAno(ano)).map(fn) }))
  const alterarMes = (idx, campo, valor) => alterarLinhas((l, i) => (i === idx ? { ...l, [campo]: valor } : l))
  const alterarMesTipos = (idx, novos) => alterarLinhas((l, i) => (i === idx ? { ...l, dias_solucao_por_tipo: { ...l.dias_solucao_por_tipo, ...novos } } : l))
  const aplicarAosSelecionados = (idx) => {
    const n = paraDias(valorAplicarTipos)
    if (n) alterarMesTipos(idx, Object.fromEntries([...selecionadosTipos].map(s => [s, String(n)])))
  }

  // Solução do mês tem dois modos: "por tipo" (dias_solucao_por_tipo preenchido) ou o mesmo prazo para todos os tipos
  // (dias_solucao_por_tipo vazio → vale dias_solucao). A caixinha troca de modo; tiposAntes guarda os prazos por tipo
  // para voltar atrás sem redigitar (só nesta janela, não é gravado).
  const solucaoPorTipo = (l) => Object.values(l.dias_solucao_por_tipo || {}).some(v => v !== '' && v != null)
  const marcarMesmoPrazo = (idx, marcar) => alterarLinhas((l, i) => {
    if (i !== idx) return l
    if (marcar) return { ...l, dias_solucao: paraDias(valorAplicarTipos) ? valorAplicarTipos : l.dias_solucao, dias_solucao_por_tipo: {}, tiposAntes: l.dias_solucao_por_tipo }
    return { ...l, dias_solucao_por_tipo: l.tiposAntes || Object.fromEntries(tipos.map(({ sigla }) => [sigla, l.dias_solucao])) }
  })

  // Replica os prazos desta aba de um mês para os meses escolhidos
  const aplicarReplica = () => {
    const base = linhasAno[replicar.origem]
    alterarLinhas((l, i) => {
      if (!replicar.destinos.has(i)) return l
      const n = { ...l }
      for (const { campo } of mensais) n[campo] = base[campo]
      if (aba === 'garantista') n.dias_solucao_por_tipo = { ...base.dias_solucao_por_tipo }
      return n
    })
    setReplicar(null)
  }
  // Copia o ano aberto (as 3 abas) para o ano seguinte e abre ele para conferir
  const copiarProximoAno = async () => {
    const prox = ano + 1
    if ((anos[prox] || MESES.some((_, i) => mapa[chaveMes(prox, i)])) &&
      !await confirmar(`${prox} já tem prazos preenchidos. Substituir pelos de ${ano}?`)) return
    setAnos(p => ({ ...p, [prox]: linhasAno.map(l => ({ ...l, dias_solucao_por_tipo: { ...l.dias_solucao_por_tipo } })) }))
    setMesTiposAberto(null); setReplicar(null); setAno(prox)
  }

  // Grava os anos mexidos (as 3 abas ficam na mesma linha do mês) e as cores da coluna Dias. Lança erro com a
  // mensagem; devolve { cfg, meses } para a tela aplicar na hora.
  const gravarTudo = async () => {
    if (carregando) throw new Error('Os prazos ainda não foram carregados.')
    const corAm = Number(corAmareloInput)
    const corVm = Number(corVermelhoInput)
    if (temColunaCores && (![corAm, corVm].every(n => Number.isInteger(n) && n > 0) || corVm < corAm)) {
      setAba('garantista')
      throw new Error('Cores da coluna Dias: informe dias inteiros maiores que zero, com o vermelho maior ou igual ao amarelo.')
    }
    const porAno = []
    for (const a of Object.keys(anos).map(Number)) {
      porAno.push([a, anos[a].map((l, m) => {
        const linha = { mes: m + 1 }
        for (const abaR of ABAS_REGRAS) {
          for (const { campo, curto } of abaR.mensais) {
            const n = paraDias(l[campo])
            if (!n) { setAno(a); setAba(abaR.key); throw new Error(`${abaR.label} — ${curto}, ${MESES[m]}/${a}: informe um número de dias inteiro maior que zero.`) }
            linha[campo] = n
          }
        }
        linha.dias_solucao_por_tipo = {}
        for (const [sigla, v] of Object.entries(l.dias_solucao_por_tipo)) {
          const n = paraDias(v)
          if (Number.isNaN(n)) { setAno(a); setAba('garantista'); setMesTiposAberto(m); throw new Error(`${MESES[m]}/${a} — Solução do tipo ${sigla}: informe um número de dias inteiro maior que zero.`) }
          if (n != null) linha.dias_solucao_por_tipo[sigla] = n
        }
        return linha
      })])
    }
    for (const [a, linhas] of porAno) await apiService.saveRegrasGarantiasMes(a, linhas, usuario)
    const cfg = temColunaCores ? await apiService.updateConfiguracoesGarantias({ dias_cor_amarelo: corAm, dias_cor_vermelho: corVm }, usuario) : cfgGeral
    return { cfg, meses: await carregarRegrasMes() }
  }
  const gravarRef = useRef(gravarTudo)
  gravarRef.current = gravarTudo
  useEffect(() => { registrarSalvar?.(() => gravarRef.current()) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const salvar = async () => {
    setSalvando(true); setErro(null)
    try {
      const { cfg, meses } = await gravarTudo()
      onSalvo?.(cfg, meses)
      onClose()
    } catch (err) {
      setErro(err.message || String(err))
    } finally {
      setSalvando(false)
    }
  }

  const lblCls = 'text-[10px] font-bold text-slate-400 uppercase'
  const btnCls = 'flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 transition-colors disabled:opacity-40 disabled:cursor-not-allowed'
  const inputMesCls = 'w-14 text-xs text-right p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20'
  const comTipos = aba === 'garantista' && tipos.length > 0
  const qtdPreenchidos = (o) => Object.values(o || {}).filter(v => v !== '' && v != null).length
  const botaoTipos = (chave, qtd) => (
    <button type="button" onClick={() => setMesTiposAberto(mesTiposAberto === chave ? null : chave)}
      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold transition-colors ${
        qtd ? 'text-indigo-700 bg-indigo-50 hover:bg-indigo-100' : 'text-slate-500 bg-slate-50 hover:bg-slate-100'}`}>
      {qtd ? `${qtd} tipo${qtd === 1 ? '' : 's'}` : 'Todos iguais'}
      <ChevronDown className={`h-3 w-3 transition-transform ${mesTiposAberto === chave ? 'rotate-180' : ''}`} />
    </button>
  )
  const mesAtual = ano === new Date().getFullYear() ? new Date().getMonth() : -1

  // Miolo da janela — também usado dentro da janela única "Regras e Metas" (embutido, 25/11/2026)
  const corpo = (
      <>
        {carregando ? (
          erro ? <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">{erro}</p> : <p className="flex items-center gap-2 text-xs text-slate-400 py-6"><Loader2 className="h-4 w-4 animate-spin" /> Carregando regras...</p>
        ) : (
          <div className="overflow-y-auto pr-1 -mr-1">
            {erro && <div className="mb-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">{erro}</div>}
            {/* Um menu por aba — cada um mostra só as regras que aquela aba usa */}
            {!somenteAba && <div className="flex items-center gap-0.5 bg-slate-50 border border-slate-200 rounded-lg p-0.5 mb-4">
              {ABAS_REGRAS.map(a => {
                const Icon = a.icon
                return (
                  <button key={a.key} type="button" onClick={() => { setAba(a.key); setMesTiposAberto(null) }}
                    className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                      aba === a.key ? 'bg-orange-500 text-white shadow-sm' : 'text-slate-500 hover:text-slate-800 hover:bg-white'
                    }`}>
                    <Icon className="h-3.5 w-3.5" /> {a.label}
                  </button>
                )
              })}
            </div>}

            {/* ── Prazos mês a mês, ano a ano ── */}
            <div className="mb-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => { setAno(a => a - 1); setMesTiposAberto(null); setReplicar(null) }} title="Ano anterior"
                    className="p-1 rounded text-slate-500 hover:bg-slate-100"><ChevronLeft className="h-4 w-4" /></button>
                  <span className="text-sm font-bold text-slate-800 w-12 text-center">{ano}</span>
                  <button type="button" onClick={() => { setAno(a => a + 1); setMesTiposAberto(null); setReplicar(null) }} title="Próximo ano"
                    className="p-1 rounded text-slate-500 hover:bg-slate-100"><ChevronRight className="h-4 w-4" /></button>
                  {anos[ano] && <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold">Alterado — clique em Salvar</span>}
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setReplicar(r => (r ? null : { origem: Math.max(mesAtual, 0), destinos: new Set() }))}
                    className={`${btnCls} ${replicar ? 'bg-blue-100' : ''}`}><Copy className="h-3.5 w-3.5" /> Replicar para outros meses</button>
                  <button type="button" onClick={copiarProximoAno} title="Copia os prazos das 3 abas para o ano seguinte"
                    className={btnCls}><CalendarPlus className="h-3.5 w-3.5" /> Copiar para {ano + 1}</button>
                </div>
              </div>

              {replicar && (
                <div className="mb-3 rounded-md border border-blue-200 bg-blue-50/60 p-3 text-xs text-slate-700">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span>Copiar os prazos de</span>
                    <select value={replicar.origem} aria-label="Mês de origem"
                      onChange={e => { const o = Number(e.target.value); setReplicar(r => ({ origem: o, destinos: new Set([...r.destinos].filter(i => i !== o)) })) }}
                      className="text-xs font-semibold p-1.5 border border-slate-200 rounded-md bg-white">
                      {MESES.map((m, i) => <option key={m} value={i}>{m}</option>)}
                    </select>
                    <span>para:</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(() => {
                      const outros = MESES.map((_, i) => i).filter(i => i !== replicar.origem)
                      const todos = outros.every(i => replicar.destinos.has(i))
                      const chip = (ativo) => `px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors ${ativo ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-blue-300'}`
                      return (<>
                        <button type="button" className={chip(todos)} aria-pressed={todos}
                          onClick={() => setReplicar(r => ({ ...r, destinos: new Set(todos ? [] : outros) }))}>Todos os meses</button>
                        {outros.map(i => (
                          <button key={i} type="button" className={chip(replicar.destinos.has(i))} aria-pressed={replicar.destinos.has(i)}
                            onClick={() => setReplicar(r => { const d = new Set(r.destinos); if (d.has(i)) d.delete(i); else d.add(i); return { ...r, destinos: d } })}>{MESES[i]}</button>
                        ))}
                      </>)
                    })()}
                  </div>
                  <div className="flex justify-end gap-2 mt-3">
                    <button type="button" onClick={() => setReplicar(null)} className="px-3 py-1.5 rounded-md text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50">Cancelar</button>
                    <button type="button" onClick={aplicarReplica} disabled={replicar.destinos.size === 0}
                      className="px-3 py-1.5 rounded-md text-[11px] font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50">
                      Replicar{replicar.destinos.size > 0 ? ` para ${replicar.destinos.size} ${replicar.destinos.size === 1 ? 'mês' : 'meses'}` : ''}
                    </button>
                  </div>
                </div>
              )}

              {!anoGravado(ano) && !anos[ano] && (
                <p className="mb-2 text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
                  {ano} ainda não foi gravado. Os números abaixo são os que valem hoje para ele; altere algum mês e salve para gravar o ano.
                </p>
              )}
              <table className="w-full text-xs border border-slate-200 rounded-md overflow-hidden">
                <thead className="bg-slate-50 text-[10px] uppercase text-slate-500 font-bold">
                  <tr>
                    <th className="text-left p-2">Mês</th>
                    {mensais.map(m => <th key={m.campo} className="text-right p-2">{m.curto} (dias)</th>)}
                    {comTipos && <th className="text-right p-2">Solução por tipo</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {linhasAno.map((l, idx) => (
                    <React.Fragment key={idx}>
                      <tr className={idx === mesAtual ? 'bg-amber-50/60' : ''}>
                        <td className="p-1.5 pl-2 font-semibold text-slate-700">{MESES[idx]}</td>
                        {mensais.map(m => (
                          <td key={m.campo} className="p-1.5 text-right">
                            {m.campo === 'dias_solucao' && solucaoPorTipo(l) ? (
                              <button type="button" onClick={() => setMesTiposAberto(mesTiposAberto === idx ? null : idx)}
                                title="Cada tipo de OS tem o seu prazo — clique para ver" className="text-[11px] font-semibold text-indigo-700 hover:underline whitespace-nowrap">
                                Por tipo de OS
                              </button>
                            ) : (
                              <input type="number" min="1" value={l[m.campo] ?? ''} aria-label={`${m.curto} — ${MESES[idx]}/${ano}`}
                                onChange={e => alterarMes(idx, m.campo, e.target.value)} className={inputMesCls} />
                            )}
                          </td>
                        ))}
                        {comTipos && <td className="p-1.5 text-right">{botaoTipos(idx, qtdPreenchidos(l.dias_solucao_por_tipo))}</td>}
                      </tr>
                      {comTipos && mesTiposAberto === idx && (
                        <tr className="bg-indigo-50/40">
                          <td colSpan={mensais.length + 2} className="p-2">
                            {(() => {
                              const porTipo = solucaoPorTipo(l)
                              return (<>
                                <div className="flex flex-wrap items-center gap-2 mb-2">
                                  <p className="flex-1 text-[10px] text-slate-500">
                                    Dias para solucionar em <strong>{MESES[idx]}/{ano}</strong> — {porTipo ? 'cada tipo de OS usa o seu prazo.' : 'o mesmo prazo para todos os tipos de OS.'}
                                  </p>
                                  {porTipo && selecionadosTipos.size > 0 && (
                                    <button type="button" onClick={() => aplicarAosSelecionados(idx)} className={btnCls}>Aplicar aos marcados ({selecionadosTipos.size})</button>
                                  )}
                                  <input type="number" min="1" aria-label="Dias para solucionar" value={porTipo ? valorAplicarTipos : (l.dias_solucao ?? '')}
                                    onChange={e => { setValorAplicarTipos(e.target.value); if (!porTipo) alterarMes(idx, 'dias_solucao', e.target.value) }} className={inputMesCls} />
                                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                                    <input type="checkbox" checked={!porTipo} onChange={e => marcarMesmoPrazo(idx, e.target.checked)} /> Todos os tipos
                                  </label>
                                </div>
                                <div className="flex items-center gap-1 mb-2 border-b border-indigo-100">
                                  {['Trucks', 'Motos'].map(gr => {
                                    const qtd = tipos.filter(x => x.grupo === gr).length
                                    return (
                                      <button key={gr} type="button" onClick={() => setGrupoTipos(gr)} disabled={qtd === 0}
                                        className={`px-3 py-1 -mb-px border-b-2 text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                                          grupoTipos === gr ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                                        {gr} ({qtd})
                                      </button>
                                    )
                                  })}
                                </div>
                                <div className="grid grid-cols-2 gap-x-4 gap-y-1">
                                  {tipos.filter(x => x.grupo === grupoTipos).map(({ sigla, descricao }) => (
                                    <label key={sigla} className="flex items-center gap-2">
                                      {porTipo && <input type="checkbox" checked={selecionadosTipos.has(sigla)} onChange={() => toggleSelecionado(sigla)} className="shrink-0" />}
                                      <span className="flex-1 text-[11px] text-slate-600 truncate" title={descricao}>{descricao}</span>
                                      <input type="number" min="1" disabled={!porTipo} placeholder={l.dias_solucao}
                                        value={porTipo ? (l.dias_solucao_por_tipo[sigla] ?? '') : (l.dias_solucao ?? '')}
                                        onChange={e => alterarMesTipos(idx, { [sigla]: e.target.value })}
                                        className={`${inputMesCls} disabled:bg-slate-50 disabled:text-slate-400`} />
                                    </label>
                                  ))}
                                </div>
                              </>)
                            })()}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
              <ul className="text-[10px] text-slate-500 mt-2 space-y-0.5 leading-relaxed">
                {mensais.map(m => <li key={m.campo}>• <strong>{m.curto}</strong>: contado a partir de {m.inicio}; vale o prazo do mês dessa data. {m.controla}</li>)}
                {comTipos && <li>• <strong>Solução por tipo</strong>: com a caixinha "Todos os tipos" marcada, a Solução do mês vale para todos; desmarcada, cada tipo de OS usa o seu prazo.</li>}
                {aba === 'titulos' && <li>• <strong>Vencidos / Vence Hoje / A Vencer</strong>: regra fixa — data de vencimento comparada com hoje.</li>}
              </ul>
            </div>

            {aba === 'garantista' && (
            <div className="flex flex-col gap-1 mb-4">
              <label className={lblCls}>Cores da coluna Dias (tabela)</label>
              <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Amarelo a partir de</span>
                <input type="number" min="1" value={corAmareloInput} onChange={e => setCorAmareloInput(e.target.value)} disabled={!temColunaCores}
                  className="w-16 text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50 disabled:text-slate-400" />
                <span>dias ·</span>
                <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Vermelho acima de</span>
                <input type="number" min="1" value={corVermelhoInput} onChange={e => setCorVermelhoInput(e.target.value)} disabled={!temColunaCores}
                  className="w-16 text-xs p-1.5 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50 disabled:text-slate-400" />
                <span>dias</span>
              </div>
              <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
                Dias = da criação da O.S. até hoje.{Number(corAmareloInput) > 0 && Number(corVermelhoInput) > 0 && (
                  <> Verde: até {Number(corAmareloInput) - 1} dias · Amarelo: de {Number(corAmareloInput)} a {Number(corVermelhoInput)} dias · Vermelho: a partir de {Number(corVermelhoInput) + 1} dias.</>
                )}
              </p>
              {!temColunaCores && (
                <p className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded p-1.5">
                  Campo ainda não liberado no banco — por enquanto vale o padrão (amarelo 20, vermelho 30).
                </p>
              )}
            </div>
            )}
          </div>
        )}
      </>
  )
  if (embutido) return corpo

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-xl mx-4 max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <Settings className="h-4 w-4 text-slate-500" /> Regras do Sistema
            {somenteAba && <span className="font-semibold text-slate-500">— {abaCfg.label}</span>}
          </h3>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded transition-colors">
            <X className="h-4 w-4" />
          </button>
        </div>
        {corpo}
        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
          <button onClick={onClose} disabled={salvando}
            className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors">
            Cancelar
          </button>
          <button onClick={salvar} disabled={salvando || carregando}
            className="flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-colors disabled:opacity-60">
            {salvando && <Loader2 className="h-3 w-3 animate-spin" />}
            {salvando ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </div>
    </div>
  )
}
