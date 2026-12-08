import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, CalendarClock, Clock, Mail, Search, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useEmpresasPermitidas } from '../../hooks/useEmpresasPermitidas'
import { apiService } from '../../services/api'
import { buscaComCoringa } from '../../utils/buscaTexto'
import MenuEngrenagem from '../../components/MenuEngrenagem'
import VeiculosAba from './VeiculosAba'
import KmAba from './KmAba'
import LicenciamentoAba from './LicenciamentoAba'
import { VeiculoModais, excluirComConfirmacao } from './VeiculoModais'
import { AlertaEmailModal, PrazosModal } from './ConfigFrotaModais'
import { carregarFrota, listarFuncionariosAtivos } from './frotaService'

const ABAS = [
  { id: 'veiculos', label: 'Veículos' },
  { id: 'km', label: 'KM' },
  { id: 'licenciamento', label: 'Licenciamento' },
]
const agrupar = (linhas) => {
  const m = new Map()
  for (const l of linhas) { if (!m.has(l.veiculo_id)) m.set(l.veiculo_id, []); m.get(l.veiculo_id).push(l) }
  return m
}

export default function ControleFrota() {
  const { hasPermission, hasAction } = useAuth()
  const { permitidas, permiteId, carregado } = useEmpresasPermitidas()
  const [params, setParams] = useSearchParams()
  const abas = ABAS.filter(a => hasPermission(`frota/${a.id}`))
  const aba = abas.find(a => a.id === params.get('aba'))?.id || abas[0]?.id
  const [dados, setDados] = useState(null)
  const [funcionarios, setFuncionarios] = useState([])
  const [departamentos, setDepartamentos] = useState([])
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const buscaRef = useRef(null)
  const [empresaSel, setEmpresaSel] = useState('')
  const [config, setConfig] = useState(null) // 'prazos' | 'email'
  const [filtroLic, setFiltroLic] = useState({ filtro: '', n: 0 })
  const [modal, setModal] = useState(null) // janela do veículo, aberta pela engrenagem de qualquer aba

  const recarregar = useCallback(async () => {
    try { setDados(await carregarFrota()); setErro('') } catch (e) { setErro(e.message) }
  }, [])
  useEffect(() => {
    recarregar()
    listarFuncionariosAtivos().then(setFuncionarios).catch(() => {})
    apiService.getDepartamentos().then(setDepartamentos).catch(() => {})
  }, [recarregar])

  const nomeEmpresa = useMemo(() => new Map(permitidas.map(e => [e.id, e.empresa_fantasia || e.nome_empresa])), [permitidas])
  // Junta os históricos ao veículo. permiteId repete o filtro do banco por causa do "Visualizar como" (login real é admin).
  const veiculos = useMemo(() => {
    if (!dados) return []
    const cond = agrupar(dados.condutores)
    const km = agrupar(dados.km)
    return dados.veiculos.filter(v => permiteId(v.empresa_id)).map(v => {
      const condutores = cond.get(v.id) || []
      return { ...v, empresa: nomeEmpresa.get(v.empresa_id) || '—', condutores, condutor: condutores.find(c => !c.data_fim) || null, leituras: km.get(v.id) || [] }
    })
  }, [dados, permiteId, nomeEmpresa])
  const filtrados = useMemo(() => veiculos.filter(v => (!empresaSel || v.empresa_id === empresaSel)
    && buscaComCoringa(`${v.placa} ${v.modelo} ${v.condutor?.funcionario_nome || ''}`, busca.trim())), [veiculos, empresaSel, busca])
  const lojas = useMemo(() => [...new Set(veiculos.map(v => v.empresa_id))].map(id => [id, nomeEmpresa.get(id) || '—'])
    .sort((a, b) => a[1].localeCompare(b[1])), [veiculos, nomeEmpresa])
  const licenciamentos = useMemo(() => {
    const porId = new Map(filtrados.map(v => [v.id, v]))
    return (dados?.licenciamentos || []).filter(l => porId.has(l.veiculo_id)).map(l => ({ ...l, veiculo: porId.get(l.veiculo_id) }))
  }, [dados, filtrados])

  // Alerta acima das abas: segue a loja escolhida, mas não a busca (digitar uma placa não esconde os vencidos)
  const alertas = useMemo(() => {
    const ids = new Set(veiculos.filter(v => !empresaSel || v.empresa_id === empresaSel).map(v => v.id))
    const qtd = (s) => (dados?.licenciamentos || []).filter(l => l.status === s && ids.has(l.veiculo_id)).length
    return { vencido: qtd('vencido'), a_vencer: qtd('a_vencer') }
  }, [dados, veiculos, empresaSel])
  const podeLicenciamento = abas.some(a => a.id === 'licenciamento')
  // Clicar no alerta abre a aba já filtrada (n muda a key da aba, que recomeça com esse filtro)
  const verAlerta = (filtro) => {
    setBusca('')
    setFiltroLic(p => ({ filtro, n: p.n + 1 }))
    setParams({ aba: 'licenciamento' }, { replace: true })
  }
  const abrir = (tipo, id) => (tipo === 'excluir' ? excluirComConfirmacao(veiculos.find(v => v.id === id), recarregar) : setModal({ tipo, id }))

  if (!abas.length) return <div className="p-6 text-xs text-slate-500">Nenhuma aba do Controle de Frota está liberada para o seu grupo de acesso.</div>

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Controle de Frota</h1>
          <p className="text-xs text-slate-500">Veículos, condutores, quilometragem e licenciamento.</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={empresaSel} onChange={e => setEmpresaSel(e.target.value)} aria-label="Filtrar por loja" className="text-xs p-2 border border-slate-200 rounded-md bg-white">
            <option value="">Todas as lojas</option>
            {lojas.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
          </select>
          {hasAction('frota', 'configurar') && (
            <MenuEngrenagem itens={[
              { icon: CalendarClock, cor: 'text-amber-600', titulo: 'Prazos por final de placa', descricao: 'Mês limite do licenciamento, nacional e por estado', onClick: () => setConfig('prazos') },
              { icon: Mail, cor: 'text-blue-600', titulo: 'Alerta por e-mail', descricao: 'Quem recebe os avisos de licenciamento', onClick: () => setConfig('email') },
            ]} />
          )}
        </div>
      </div>

      {podeLicenciamento && (alertas.vencido > 0 || alertas.a_vencer > 0) && (
        <div className="flex flex-wrap gap-3" role="status">
          {alertas.vencido > 0 && (
            <button type="button" onClick={() => verAlerta('vencido')} className="flex-1 min-w-[280px] flex items-center gap-2 px-4 py-2.5 rounded-lg border border-red-300 bg-red-100 text-red-800 text-xs text-left hover:bg-red-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span><strong>{alertas.vencido}</strong> {alertas.vencido === 1 ? 'licenciamento vencido' : 'licenciamentos vencidos'}</span>
              <span className="ml-auto font-semibold underline">Ver</span>
            </button>
          )}
          {alertas.a_vencer > 0 && (
            <button type="button" onClick={() => verAlerta('a_vencer')} className="flex-1 min-w-[280px] flex items-center gap-2 px-4 py-2.5 rounded-lg border border-amber-300 bg-amber-100 text-amber-800 text-xs text-left hover:bg-amber-200">
              <Clock className="h-4 w-4 shrink-0" />
              <span><strong>{alertas.a_vencer}</strong> {alertas.a_vencer === 1 ? 'licenciamento vence' : 'licenciamentos vencem'} em até 30 dias</span>
              <span className="ml-auto font-semibold underline">Ver</span>
            </button>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex gap-1">
          {abas.map(a => (
            <button key={a.id} type="button" onClick={() => { setFiltroLic(p => ({ ...p, filtro: '' })); setParams({ aba: a.id }, { replace: true }) }}
              className={`px-4 py-2 text-[11px] font-semibold border-b-2 -mb-px ${aba === a.id ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{a.label}</button>
          ))}
        </div>
        <div className="flex gap-2 pb-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input ref={buscaRef} value={busca} onChange={e => setBusca(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setBusca('') }} placeholder="Placa, modelo ou condutor" aria-label="Buscar veículo"
              className="w-56 text-xs pl-8 pr-8 py-2 border border-slate-200 rounded-md focus:outline-none focus:border-blue-400" />
            {busca && (
              <button type="button" title="Limpar busca" aria-label="Limpar busca" onClick={() => { setBusca(''); buscaRef.current?.focus() }}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-red-600"><X className="h-3.5 w-3.5" /></button>
            )}
          </div>
        </div>
      </div>

      {erro && (
        <div className="bg-red-50 border border-red-200 rounded-md p-3 text-xs text-red-700 flex items-center justify-between">
          <span>Erro ao carregar a frota: {erro}</span>
          <button type="button" onClick={recarregar} className="font-semibold underline">Tentar novamente</button>
        </div>
      )}
      {!erro && (!dados || !carregado) && <div className="text-xs text-slate-400">Carregando...</div>}
      {dados && carregado && (
        <>
          {aba === 'veiculos' && <VeiculosAba veiculos={filtrados} abrir={abrir} />}
          {aba === 'km' && <KmAba veiculos={filtrados} abrir={abrir} recarregar={recarregar} />}
          {aba === 'licenciamento' && <LicenciamentoAba key={filtroLic.n} filtroInicial={filtroLic.filtro} linhas={licenciamentos} abrir={abrir} recarregar={recarregar} />}
        </>
      )}

      <VeiculoModais modal={modal} todos={veiculos} empresas={permitidas} funcionarios={funcionarios} departamentos={departamentos} onFechar={() => setModal(null)} recarregar={recarregar} />
      {config === 'prazos' && <PrazosModal onFechar={() => setConfig(null)} onSalvo={recarregar} />}
      {config === 'email' && <AlertaEmailModal onFechar={() => setConfig(null)} />}
    </div>
  )
}
