import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, BookOpen, Clock, RefreshCw, Search, Settings2, UserCheck } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useEmpresasPermitidas } from '../../hooks/useEmpresasPermitidas'
import { useSessionState } from '../../hooks/useSessionState'
import MenuEngrenagem from '../../components/MenuEngrenagem'
import FiltroMultiSelect from '../../components/FiltroMultiSelect'
import logoCaioba from '../../assets/logo-grupo.png'
import { Badge } from '../armazenamento/ArmazenamentoUI'
import DocumentoModal from './DocumentoModal'
import RegrasAba from './RegrasAba'
import ConfigModal from './ConfigModal'
import { COLUNAS, MENU, MODOS, TIPOS, atualizar, dataBr, dataHora, diasParado, dinheiro, lerSituacao, listarColuna } from './entradaService'

// Controle de Processos › Lançamento de Entrada de Documentos (29/12/2026): XML da Pégasus → regras → robô → Dealer.net/MicroWork.
// Os cards não são arrastados: quem move é o sistema; a pessoa age pelos botões do documento.
const campo = 'text-[11px] bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#004080]'
const FILTROS = { empresas: [], sistema: '', tipo: '', de: '', ate: '', busca: '' }

export default function EntradaDocumentos() {
  const { hasAction } = useAuth()
  const { permitidas } = useEmpresasPermitidas()
  const [aba, setAba] = useSessionState('entrada_doc_aba', 'quadro')
  const [filtros, setFiltros] = useSessionState('entrada_doc_filtros', FILTROS)
  const [verIgnorados, setVerIgnorados] = useSessionState('entrada_doc_ignorados', false)
  const [busca, setBusca] = useState(filtros.busca)
  const [situacao, setSituacao] = useState(null)
  const [erro, setErro] = useState('')
  const [versao, setVersao] = useState(0) // muda = todas as colunas recarregam
  const [aberto, setAberto] = useState(null)
  const [config, setConfig] = useState(false)
  const recarregar = useCallback(() => setVersao(v => v + 1), [])

  const empresas = useMemo(() => permitidas.filter(e => !e.empresa_visual), [permitidas])
  const nomes = useMemo(() => new Map(permitidas.map(e => [e.id, e.empresa_fantasia || e.nome_empresa])), [permitidas])
  const nomeEmpresa = useCallback((id) => nomes.get(id) || 'Sem empresa', [nomes])
  const mudar = (k, v) => setFiltros(f => ({ ...f, [k]: v }))

  useEffect(() => {
    const t = setTimeout(() => setFiltros(f => (f.busca === busca ? f : { ...f, busca })), 400)
    return () => clearTimeout(t)
  }, [busca, setFiltros])

  // Situação a cada 30 s (5 s durante uma leitura); o quadro acompanha
  const lendo = !!situacao?.lendo
  const antes = useRef(null)
  const lerSit = useCallback(async () => {
    try {
      const s = await lerSituacao()
      setSituacao(s); setErro('')
      if (antes.current?.lendo && !s.lendo && s.import_resultado) {
        const r = s.import_resultado
        if (!r.ok) alert(`Erro na leitura dos XMLs: ${r.erro}`)
      }
      antes.current = s
    } catch (e) { setErro(e.message) }
  }, [])
  useEffect(() => { lerSit() }, [lerSit])
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) { lerSit(); recarregar() } }, lendo ? 5000 : 30000)
    return () => clearInterval(t)
  }, [lendo, lerSit, recarregar])

  const ler = async () => { try { await atualizar(); setSituacao(s => ({ ...s, lendo: true })); antes.current = { lendo: true } } catch (e) { alert(`Erro ao iniciar a leitura: ${e.message}`) } }
  const colunas = verIgnorados ? [...COLUNAS, { id: 'ignorado', label: 'Ignorado', dica: 'Tirado do processo por uma pessoa', cor: 'border-slate-300' }] : COLUNAS

  return (
    <div className="min-h-full bg-slate-100 text-slate-800">
      <header className="bg-[#081c2f] text-white px-6 py-3 shadow">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3">
            <img src={logoCaioba} alt="Caiobá" className="h-11 w-auto" />
            <div>
              <h1 className="text-sm font-bold text-slate-100">Lançamento de Entrada de Documentos</h1>
              <span className="text-[11px] text-slate-400">XML da Pégasus conferido com as regras e lançado pelo robô no Dealer.net ou MicroWork</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <UltimaLeitura situacao={situacao} />
            {hasAction(MENU, 'atualizar') && (
              <button type="button" onClick={ler} disabled={lendo} aria-label={lendo ? 'Lendo' : 'Atualizar'} title="Lê agora os XMLs novos da pasta da Pégasus. Também roda sozinho de hora em hora."
                className="p-2 bg-white text-[#004080] hover:bg-blue-50 rounded-xl shadow-sm disabled:opacity-70"><RefreshCw className={`h-4 w-4 ${lendo ? 'animate-spin' : ''}`} /></button>
            )}
            <button type="button" onClick={() => window.open('/entrada-documentos/manual', '_blank')} title="Manual de operação" aria-label="Manual de operação" className="p-2 bg-white text-[#004080] hover:bg-blue-50 rounded-xl shadow-sm"><BookOpen className="h-4 w-4" /></button>
            {hasAction(MENU, 'configurar') && (
              <div className="bg-white rounded-xl"><MenuEngrenagem itens={[{ icon: Settings2, cor: 'text-blue-600', titulo: 'Configurar conferências e robôs', descricao: 'Conferências obrigatórias, condições extras, robôs e data inicial', onClick: () => setConfig(true) }]} /></div>
            )}
          </div>
        </div>
      </header>

      <div className="px-4 sm:px-6 pt-3 flex items-center gap-1 border-b border-slate-200 bg-white">
        {[['quadro', 'Quadro'], ['regras', 'Regras']].map(([id, l]) => (
          <button key={id} type="button" onClick={() => setAba(id)} className={`px-3 pb-2 text-[11px] font-semibold border-b-2 ${aba === id ? 'border-[#004080] text-[#004080]' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>{l}</button>
        ))}
        <div className="ml-auto flex flex-wrap gap-2 pb-2">
          {Object.entries(situacao?.robos || {}).map(([s, r]) => <EstadoRobo key={s} sistema={s} robo={r} />)}
        </div>
      </div>

      {erro && <p className="mx-6 mt-4 bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-700">Erro ao carregar: {erro}</p>}

      {aba === 'regras' ? <RegrasAba empresas={empresas} nomeEmpresa={nomeEmpresa} aoMudar={recarregar} /> : (
        <section className="p-4 sm:px-6 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <Search className="absolute left-2 top-2 h-3.5 w-3.5 text-slate-400" />
              <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Número, chave, fornecedor ou CNPJ" aria-label="Buscar" className={`${campo} pl-7 w-60`} />
            </label>
            <FiltroMultiSelect placeholder="Todas as empresas" opcoes={empresas.map(e => e.id)} selecionados={filtros.empresas} onChange={v => mudar('empresas', v)} labelFor={nomeEmpresa} comBusca={empresas.length > 8} />
            <select value={filtros.sistema} onChange={e => mudar('sistema', e.target.value)} aria-label="Sistema" className={campo}>
              <option value="">Todos os sistemas</option><option>Dealer.net</option><option value="MicroWork Cloud">MicroWork</option>
            </select>
            <select value={filtros.tipo} onChange={e => mudar('tipo', e.target.value)} aria-label="Tipo de documento" className={campo}>
              <option value="">Todos os tipos</option>{Object.entries(TIPOS).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}
            </select>
            <span className="text-[11px] text-slate-500">Emissão</span>
            <input type="date" value={filtros.de} onChange={e => mudar('de', e.target.value)} aria-label="Emissão de" className={campo} />
            <input type="date" value={filtros.ate} onChange={e => mudar('ate', e.target.value)} aria-label="Emissão até" className={campo} />
            <label className="flex items-center gap-1.5 text-[11px] text-slate-600"><input type="checkbox" checked={verIgnorados} onChange={e => setVerIgnorados(e.target.checked)} /> Ver ignorados</label>
            {JSON.stringify(filtros) !== JSON.stringify(FILTROS) && <button type="button" onClick={() => { setFiltros(FILTROS); setBusca('') }} className="text-[11px] text-[#004080] underline">Limpar filtros</button>}
          </div>
          <div className="flex gap-3 overflow-x-auto pb-3 items-start">
            {colunas.map(c => <Coluna key={c.id} coluna={c} filtros={filtros} versao={versao} nomeEmpresa={nomeEmpresa} onAbrir={setAberto} />)}
          </div>
        </section>
      )}

      {aberto && <DocumentoModal id={aberto} nomeEmpresa={nomeEmpresa} robos={situacao?.robos} onFechar={() => setAberto(null)} aoMudar={recarregar} />}
      {config && <ConfigModal onFechar={() => setConfig(false)} aoSalvar={() => { setConfig(false); lerSit(); recarregar() }} />}
    </div>
  )
}

function UltimaLeitura({ situacao }) {
  if (!situacao) return null
  if (situacao.lendo) return <span className="text-[11px] text-slate-300">Lendo os XMLs…</span>
  const r = situacao.import_resultado
  if (!situacao.import_em) return <span className="text-[11px] text-slate-300">Ainda não houve leitura</span>
  const dica = r?.ok ? `${r.incluidos} documento(s) novo(s), ${r.conferidos} conferido(s)${r.faltam ? `, ${r.faltam} ficaram para a próxima leitura` : ''}${r.erros_leitura ? `, ${r.erros_leitura} arquivo(s) não abriram e serão tentados de novo` : ''}. Emissão a partir de ${dataBr(situacao.data_inicio)}.` : r?.erro
  return <span title={dica} className={`text-[11px] ${r?.ok ? 'text-slate-300' : 'text-amber-300'}`}>{r?.ok ? 'Atualizado em' : 'Falhou em'} {dataHora(situacao.import_em)}{r?.faltam ? ` · faltam ${r.faltam}` : ''}</span>
}

function EstadoRobo({ sistema, robo }) {
  const parado = robo.modo !== 'desligado' && (!robo.pronto || robo.falha)
  const cor = robo.modo === 'desligado' ? 'bg-slate-100 text-slate-600' : parado ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
  const dica = robo.falha ? `${robo.falha.mensagem} (${dataHora(robo.falha.em)}). Nova tentativa a cada 5 minutos.` : robo.modo !== 'desligado' && !robo.pronto ? 'Falta a chave da API da Roberty no servidor.' : robo.modo === 'desligado' ? 'Nada é enviado: os documentos conciliados esperam na fila.' : ''
  return <span title={dica}><Badge info={{ label: `Robô ${sistema === 'MicroWork Cloud' ? 'MicroWork' : sistema}: ${parado ? 'com problema' : MODOS[robo.modo]}`, cor }} /></span>
}

function Coluna({ coluna, filtros, versao, nomeEmpresa, onAbrir }) {
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState('')
  const [mais, setMais] = useState(false)
  const paginas = useRef(1)
  const chave = JSON.stringify(filtros)
  const consulta = useMemo(() => ({ ...JSON.parse(chave), ...(coluna.id === 'lancado' && !JSON.parse(chave).busca && !JSON.parse(chave).de && !JSON.parse(chave).ate ? { lancados_dias: 7 } : {}) }), [chave, coluna.id])
  useEffect(() => { paginas.current = 1; setDados(null) }, [consulta])
  // Recarrega mantendo as páginas já abertas
  useEffect(() => {
    let vale = true
    Promise.all(Array.from({ length: paginas.current }, (_, p) => listarColuna(coluna.id, consulta, p)))
      .then(rs => { if (vale) { setDados({ total: rs[0].total, itens: unicos(rs.flatMap(r => r.itens)) }); setErro('') } })
      .catch(e => { if (vale) setErro(e.message) })
    return () => { vale = false }
  }, [coluna.id, consulta, versao])
  const verMais = async () => {
    setMais(true)
    try {
      const r = await listarColuna(coluna.id, consulta, paginas.current)
      paginas.current += 1
      setDados(d => ({ total: r.total, itens: unicos([...(d?.itens || []), ...r.itens]) }))
    } catch (e) { setErro(e.message) } finally { setMais(false) }
  }
  return (
    <div className={`w-64 shrink-0 bg-slate-200/60 rounded-xl border-t-4 ${coluna.cor}`}>
      <div className="flex items-center justify-between px-3 py-2" title={coluna.dica}>
        <h2 className="text-xs font-bold text-slate-700">{coluna.label}</h2>
        <span className="text-[11px] font-semibold text-slate-500">{dados ? dados.total.toLocaleString('pt-BR') : '…'}</span>
      </div>
      <div className="px-2 pb-2 space-y-2 overflow-y-auto max-h-[calc(100vh-260px)]">
        {erro && <p className="text-[11px] text-red-700 px-1">Erro: {erro}</p>}
        {dados?.itens.length === 0 && !erro && <p className="text-[11px] text-slate-400 text-center py-4">Nenhum documento</p>}
        {dados?.itens.map(d => <Cartao key={d.id} d={d} empresa={nomeEmpresa(d.empresa_id)} onAbrir={() => onAbrir(d.id)} />)}
        {dados && dados.itens.length < dados.total && <button type="button" onClick={verMais} disabled={mais} className="w-full py-1.5 text-[11px] font-semibold text-[#004080] hover:underline disabled:opacity-50">{mais ? 'Carregando…' : 'Ver mais'}</button>}
      </div>
    </div>
  )
}
const unicos = (l) => [...new Map(l.map(d => [d.id, d])).values()]

function Cartao({ d, empresa, onAbrir }) {
  const dias = diasParado(d)
  const final = ['lancado', 'ignorado'].includes(d.status)
  return (
    <button type="button" onClick={onAbrir} className="w-full text-left bg-white rounded-lg border border-slate-200 p-2.5 shadow-sm hover:border-[#004080] focus:outline-none focus:ring-2 focus:ring-[#004080] space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <Badge info={TIPOS[d.tipo]} />
        <span className="text-[11px] font-semibold text-slate-700 truncate">{d.numero ? `${d.numero}${d.serie ? ` / ${d.serie}` : ''}` : `${d.chave.slice(0, 14)}…`}</span>
      </div>
      <p className="text-[11px] font-semibold text-slate-800 truncate" title={d.emitente_nome}>{d.emitente_nome || 'Fornecedor não identificado'}</p>
      <p className="text-[11px] text-slate-500 truncate" title={empresa}>{empresa}</p>
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-bold text-slate-800">{dinheiro(d.valor_total)}</span><span className="text-slate-500">{dataBr(d.emissao)}</span>
      </div>
      {d.motivo && ['divergencia', 'erro', 'ignorado', 'lancado'].includes(d.status) && (
        <p className={`text-[11px] line-clamp-2 ${d.status === 'erro' ? 'text-red-700' : d.status === 'divergencia' ? 'text-amber-800' : 'text-slate-500'}`} title={d.motivo}>{d.motivo}</p>
      )}
      <div className="flex items-center gap-2 text-[11px] text-slate-500">
        {d.status === 'lancado' && d.lancamento_numero && <span>Lançamento {d.lancamento_numero}</span>}
        {d.liberado_em && <span title="Liberado com divergência" className="inline-flex items-center gap-1 text-amber-700"><UserCheck className="h-3 w-3" /> Liberado</span>}
        {!final && dias > 0 && <span className={`inline-flex items-center gap-1 ml-auto ${dias >= 3 ? 'text-red-600 font-semibold' : ''}`}>{dias >= 3 ? <AlertTriangle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}{dias} dia{dias > 1 ? 's' : ''}</span>}
      </div>
    </button>
  )
}
