import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, BookOpen, CalendarClock, Clock, Mail, Receipt, Search, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useEmpresasPermitidas } from '../../hooks/useEmpresasPermitidas'
import { apiService } from '../../services/api'
import { buscaComCoringa } from '../../utils/buscaTexto'
import MenuEngrenagem from '../../components/MenuEngrenagem'
import VeiculosAba from './VeiculosAba'
import KmAba from './KmAba'
import LicenciamentoAba from './LicenciamentoAba'
import IpvaAba from './IpvaAba'
import MultasAba from './MultasAba'
import SegurosAba from './SegurosAba'
import { licenciamentoPrincipal, naSituacao } from './Licenciamento'
import { ipvaPrincipal, naSituacaoIpva } from './Ipva'
import { seguroPrincipal, situacaoSeguro } from './Seguros'
import { VeiculoModais, excluirComConfirmacao } from './VeiculoModais'
import { AlertaEmailModal, CodigosInfracaoModal, PrazosIpvaModal, PrazosModal } from './ConfigFrotaModais'
import { carregarFrota, listarFuncionariosAtivos } from './frotaService'

// Licenciamento e IPVA têm aba própria; na aba Veículos aparecem só como ícone de situação (10/12/2026)
const ABAS = [
  { id: 'veiculos', label: 'Veículos' },
  { id: 'km', label: 'KM' },
  { id: 'licenciamento', label: 'Licenciamento' },
  { id: 'ipva', label: 'IPVA' },
  { id: 'multas', label: 'Multas' },
  { id: 'seguros', label: 'Seguros' },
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
  const [config, setConfig] = useState(null) // 'prazos' | 'prazos_ipva' | 'email'
  const [filtroLic, setFiltroLic] = useState({ tipo: '', filtro: '', n: 0 })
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
    const lic = agrupar(dados.licenciamentos || [])
    const ipva = agrupar(dados.ipva || [])
    const seg = agrupar(dados.seguros || [])
    return dados.veiculos.filter(v => permiteId(v.empresa_id)).map(v => {
      const condutores = cond.get(v.id) || []
      const licenciamentos = lic.get(v.id) || []
      const ipvaV = ipva.get(v.id) || []
      const seguros = seg.get(v.id) || []
      return {
        ...v, empresa: nomeEmpresa.get(v.empresa_id) || '—', condutores, condutor: condutores.find(c => !c.data_fim) || null, leituras: km.get(v.id) || [],
        licenciamentos, lic: licenciamentoPrincipal(licenciamentos), ipva: ipvaV, ipvaLinha: ipvaPrincipal(ipvaV),
        seguros, seg: seguroPrincipal(seguros),
      }
    })
  }, [dados, permiteId, nomeEmpresa])
  const filtrados = useMemo(() => veiculos.filter(v => (!empresaSel || v.empresa_id === empresaSel)
    && buscaComCoringa(`${v.placa} ${v.modelo} ${v.condutor?.funcionario_nome || ''}`, busca.trim())), [veiculos, empresaSel, busca])
  // Multas: seguem a loja do veículo; a busca olha placa, modelo, auto de infração e condutor da multa
  const multas = useMemo(() => {
    if (!dados) return []
    const anexos = agrupar((dados.multaAnexos || []).map(a => ({ ...a, veiculo_id: a.multa_id })))
    return (dados.multas || []).filter(m => permiteId(m.empresa_id) && (!empresaSel || m.empresa_id === empresaSel)
      && buscaComCoringa(`${m.placa} ${m.modelo} ${m.auto_infracao} ${m.funcionario_nome || ''}`, busca.trim()))
      .map(m => ({ ...m, loja: nomeEmpresa.get(m.empresa_id) || '', anexos: anexos.get(m.id) || [] }))
  }, [dados, permiteId, empresaSel, busca, nomeEmpresa])
  const lojas = useMemo(() => [...new Set(veiculos.map(v => v.empresa_id))].map(id => [id, nomeEmpresa.get(id) || '—'])
    .sort((a, b) => a[1].localeCompare(b[1])), [veiculos, nomeEmpresa])

  // Alerta acima das abas: segue a loja escolhida, mas não a busca (digitar uma placa não esconde os vencidos)
  // Conta veículos (igual aos cards da aba), pela situação principal de cada um
  const verLic = hasPermission('frota/licenciamento')
  const verIpva = hasPermission('frota/ipva')
  const verMultas = hasPermission('frota/multas')
  const verSeguros = hasPermission('frota/seguros')
  const alertas = useMemo(() => {
    const daLoja = veiculos.filter(v => v.situacao === 'em_uso' && (!empresaSel || v.empresa_id === empresaSel))
    const lista = []
    for (const [tipo, nome, na, pode] of [['lic', 'licenciamento', naSituacao, verLic], ['ipva', 'IPVA', naSituacaoIpva, verIpva]]) {
      if (!pode) continue
      for (const filtro of ['vencido', 'a_vencer']) {
        const n = daLoja.filter(v => na(v, filtro)).length
        if (n) lista.push({ tipo, filtro, n, texto: `${n === 1 ? 'veículo' : 'veículos'} com ${nome} ${filtro === 'vencido' ? 'vencido' : 'a vencer em até 30 dias'}` })
      }
    }
    if (verSeguros) {
      for (const [filtro, texto] of [['vencido', 'com seguro vencido'], ['a_vencer', 'com seguro vencendo em até 30 dias']]) {
        const n = daLoja.filter(v => situacaoSeguro(v) === filtro).length
        if (n) lista.push({ tipo: 'seg', filtro, n, texto: `${n === 1 ? 'veículo' : 'veículos'} ${texto}` })
      }
    }
    if (verMultas) {
      const daLoja = (dados?.multas || []).filter(m => permiteId(m.empresa_id) && (!empresaSel || m.empresa_id === empresaSel))
      for (const [filtro, campo, venc, texto] of [
        ['ident_vencido', 'status_identificacao', true, 'com prazo para identificar o condutor vencido'],
        ['pag_vencido', 'status_pagamento', true, 'com boleto vencido'],
        ['ident_a_vencer', 'status_identificacao', false, 'para identificar o condutor em até 10 dias'],
        ['pag_a_vencer', 'status_pagamento', false, 'com boleto a vencer em até 10 dias'],
      ]) {
        const n = daLoja.filter(m => m[campo] === (venc ? 'vencido' : 'a_vencer')).length
        if (n) lista.push({ tipo: 'multa', filtro, venc, n, texto: `${n === 1 ? 'multa' : 'multas'} ${texto}` })
      }
    }
    return lista.sort((a, b) => Number(b.venc ?? b.filtro === 'vencido') - Number(a.venc ?? a.filtro === 'vencido'))
  }, [veiculos, dados, permiteId, empresaSel, verLic, verIpva, verMultas, verSeguros])
  // Clicar no alerta abre a aba já filtrada (n muda a key da aba, que recomeça com esse filtro)
  const verAlerta = (tipo, filtro) => {
    setBusca('')
    setFiltroLic(p => ({ tipo, filtro, n: p.n + 1 }))
    setParams({ aba: { lic: 'licenciamento', ipva: 'ipva', multa: 'multas', seg: 'seguros' }[tipo] }, { replace: true })
  }
  // Ícone da aba Veículos: abre a aba Licenciamento/IPVA já buscando a placa
  const irPara = (destino, placa) => {
    setBusca(placa)
    setFiltroLic(p => ({ tipo: '', filtro: '', n: p.n + 1 }))
    setParams({ aba: destino }, { replace: true })
  }
  const abrir = (tipo, id) => (tipo === 'excluir' ? excluirComConfirmacao(veiculos.find(v => v.id === id), recarregar) : setModal({ tipo, id }))

  if (!abas.length) return <div className="p-6 text-xs text-slate-500">Nenhuma aba do Controle de Frota está liberada para o seu grupo de acesso.</div>

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Controle de Frota</h1>
          <p className="text-xs text-slate-500">Veículos, condutores, quilometragem, licenciamento, IPVA, multas e seguros.</p>
        </div>
        <div className="flex items-center gap-2">
          <select value={empresaSel} onChange={e => setEmpresaSel(e.target.value)} aria-label="Filtrar por loja" className="text-xs p-2 border border-slate-200 rounded-md bg-white">
            <option value="">Todas as lojas</option>
            {lojas.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
          </select>
          {hasAction('frota', 'configurar') && (
            <MenuEngrenagem itens={[
              { icon: CalendarClock, cor: 'text-amber-600', titulo: 'Prazo de Licenciamento', descricao: 'Data limite por final de placa, por estado e ano', onClick: () => setConfig('prazos') },
              { icon: Receipt, cor: 'text-emerald-600', titulo: 'Prazo de IPVA', descricao: 'Vencimento da cota única por final de placa, por estado e ano; isenção por idade', onClick: () => setConfig('prazos_ipva') },
              { icon: BookOpen, cor: 'text-purple-600', titulo: 'Códigos de infração', descricao: 'Tabela oficial para preencher a multa pelo código', onClick: () => setConfig('codigos') },
              { icon: Mail, cor: 'text-blue-600', titulo: 'Alerta por e-mail', descricao: 'Quem recebe os avisos de licenciamento, IPVA, multas e seguros', onClick: () => setConfig('email') },
            ]} />
          )}
        </div>
      </div>

      {alertas.length > 0 && (
        <div className="flex flex-wrap gap-3" role="status">
          {alertas.map(a => (
            <button key={`${a.tipo}|${a.filtro}`} type="button" onClick={() => verAlerta(a.tipo, a.filtro)}
              className={`flex-1 min-w-[280px] flex items-center gap-2 px-4 py-2.5 rounded-lg border text-xs text-left ${(a.venc ?? a.filtro === 'vencido') ? 'border-red-300 bg-red-100 text-red-800 hover:bg-red-200' : 'border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-200'}`}>
              {(a.venc ?? a.filtro === 'vencido') ? <AlertTriangle className="h-4 w-4 shrink-0" /> : <Clock className="h-4 w-4 shrink-0" />}
              <span><strong>{a.n}</strong> {a.texto}</span>
              <span className="ml-auto font-semibold underline">Ver</span>
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex gap-1">
          {abas.map(a => (
            <button key={a.id} type="button" onClick={() => { setFiltroLic(p => ({ ...p, tipo: '', filtro: '' })); setParams({ aba: a.id }, { replace: true }) }}
              className={`px-4 py-2 text-[11px] font-semibold border-b-2 -mb-px ${aba === a.id ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>{a.label}</button>
          ))}
        </div>
        <div className="flex gap-2 pb-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input ref={buscaRef} value={busca} onChange={e => setBusca(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setBusca('') }} placeholder="Placa, modelo ou condutor" aria-label="Buscar veículo"
              className="w-[28rem] text-xs pl-8 pr-8 py-2 border border-slate-200 rounded-md focus:outline-none focus:border-blue-400" />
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
          {aba === 'veiculos' && <VeiculosAba veiculos={filtrados} multas={(dados?.multas || []).filter(m => permiteId(m.empresa_id))} abrir={abrir} irPara={irPara} />}
          {aba === 'licenciamento' && <LicenciamentoAba key={filtroLic.n} filtroInicial={filtroLic.tipo === 'lic' ? filtroLic.filtro : ''} veiculos={filtrados} abrir={abrir} recarregar={recarregar} />}
          {aba === 'multas' && <MultasAba key={filtroLic.n} filtroInicial={filtroLic.tipo === 'multa' ? filtroLic.filtro : ''} multas={multas} veiculos={veiculos} funcionarios={funcionarios} recarregar={recarregar} />}
          {aba === 'ipva' && <IpvaAba key={filtroLic.n} filtroInicial={filtroLic.tipo === 'ipva' ? filtroLic.filtro : ''} veiculos={filtrados} abrir={abrir} recarregar={recarregar} />}
          {aba === 'seguros' && <SegurosAba key={filtroLic.n} filtroInicial={filtroLic.tipo === 'seg' ? filtroLic.filtro : ''} veiculos={filtrados} recarregar={recarregar} />}
          {aba === 'km' && <KmAba veiculos={filtrados} abrir={abrir} recarregar={recarregar} />}
        </>
      )}

      <VeiculoModais modal={modal} todos={veiculos} empresas={permitidas} funcionarios={funcionarios} departamentos={departamentos} onFechar={() => setModal(null)} recarregar={recarregar} />
      {config === 'prazos' && <PrazosModal onFechar={() => setConfig(null)} onSalvo={recarregar} />}
      {config === 'prazos_ipva' && <PrazosIpvaModal onFechar={() => setConfig(null)} onSalvo={recarregar} />}
      {config === 'codigos' && <CodigosInfracaoModal onFechar={() => setConfig(null)} />}
      {config === 'email' && <AlertaEmailModal onFechar={() => setConfig(null)} />}
    </div>
  )
}
