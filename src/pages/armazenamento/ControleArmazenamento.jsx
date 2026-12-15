import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, BookOpen, RefreshCw, Sparkles, Check, AlertCircle, ClipboardCheck, Clock, FileText, KeyRound, Lock, Mail, Settings2, QrCode, Search, Truck, Warehouse, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useEmpresasPermitidas } from '../../hooks/useEmpresasPermitidas'
import { confirmar } from '../../components/AvisoGlobal'
import MenuEngrenagem from '../../components/MenuEngrenagem'
import FiltroMultiSelect from '../../components/FiltroMultiSelect'
import logoCaioba from '../../assets/logo-grupo.png'
import { buscaComCoringa } from '../../utils/buscaTexto'
import { Badge } from './ArmazenamentoUI'
import { AlertaEmailModal, FichaVeiculo, RegrasModal, PartidaModal, QrModal, SaidaModal, VeiculoForm } from './ArmazenamentoModais'
import {
  ACAO_ENTRADA, FLUIDO, MENU, PARTIDA, SITUACAO, TIPOS, atualizarEstoque, regrasAtuais, lerUltimaImportacao, carregarArmazenamento, dataBr, excluirVeiculo, hojeIso, listarFuncionariosAtivos, normalizarChassi, partidaSemanal, situacaoVeiculo,
} from './armazenamentoService'

// Controle de Processos › Controle de Armazenamento de Veículos Novos (15/12/2026). Visual do mockup "Controle de Pátio
// Digital DAF" (Gemini) a pedido do usuário; campos da folha "Controle de Pátio.docx"; regra: BT-096-26 REV. 1.
const agrupar = (linhas) => {
  const m = new Map()
  for (const l of linhas || []) { if (!m.has(l.veiculo_id)) m.set(l.veiculo_id, []); m.get(l.veiculo_id).push(l) }
  return m
}
const noPatio = (v) => v.situacao === 'no_patio'
const novoNaoConferido = (v) => v.origem === 'dealernet' && !v.novo_conferido_em
const FILTROS = {
  '': { label: 'Todos no pátio', teste: noPatio },
  novos: { label: 'Novos do Dealer.net a conferir', teste: novoNaoConferido },
  // rótulos com prazos: get = lê as regras em uso (engrenagem › Regras do armazenamento)
  armazenamento: { get label() { return `Em armazenamento (≥ ${regrasAtuais().semanas_patio_inicial} semanas)` }, teste: v => noPatio(v) && v.sit.emRegime },
  esta_semana: { label: 'Inspeção esta semana', teste: v => v.sit.status === 'esta_semana' },
  atrasada: { label: 'Inspeção atrasada', teste: v => v.sit.status === 'atrasada' },
  em_dia: { label: 'Em dia com RMI', teste: v => v.sit.status === 'em_dia' },
  patio_inicial: { get label() { return `Pátio recente (< ${regrasAtuais().semanas_patio_inicial} semanas)` }, teste: v => v.sit.status === 'patio_inicial' },
  critico: { get label() { return `Fluidos críticos (≥ ${regrasAtuais().meses_fluido} meses)` }, teste: v => noPatio(v) && v.sit.fluidoPior.status === 'vencido' },
  fluido_a_vencer: { get label() { return `Fluidos vencem em ${regrasAtuais().dias_aviso_fluido} dias` }, teste: v => noPatio(v) && v.sit.fluidoPior.status === 'a_vencer' },
  partida: { label: 'Partida da semana pendente', teste: v => noPatio(v) && v.partida?.status !== 'feita' },
  saiu: { label: 'Vendidos (saída)', teste: v => !noPatio(v) },
}
const selectCls = 'text-xs bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#004080]'

export default function ControleArmazenamento() {
  const { hasAction } = useAuth()
  const { permitidas, permiteId, carregado } = useEmpresasPermitidas()
  const [params, setParams] = useSearchParams()
  const [dados, setDados] = useState(null)
  const [funcionarios, setFuncionarios] = useState([])
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const [empresaSel, setEmpresaSel] = useState([]) // nenhuma marcada = todas as empresas liberadas
  const [filtro, setFiltro] = useState('')
  const [modal, setModal] = useState(null) // { tipo: 'editar'|'ficha'|'qr'|'saida'|'partida'|'email', id }

  const [importacao, setImportacao] = useState(null) // última leitura do estoque do Dealer.net
  const [atualizando, setAtualizando] = useState(false)
  const recarregar = useCallback(async () => {
    try { setDados(await carregarArmazenamento()); setErro('') } catch (e) { setErro(e.message) }
    lerUltimaImportacao().then(setImportacao).catch(() => {})
  }, [])
  // Botão "Atualizar do Dealer.net": só acrescenta veículos novos; nunca exclui nem encerra
  const atualizar = async () => {
    setAtualizando(true)
    try {
      const r = await atualizarEstoque()
      await recarregar()
      const partes = [r.incluidos.length ? `${r.incluidos.length} veículo(s) novo(s) incluído(s) no controle: ${r.incluidos.join(', ')}.` : 'Nenhum veículo novo para incluir.',
        `${r.ja_existentes} já estavam no controle (ou já foram importados antes).`]
      if (r.sem_casa?.length) partes.push(`Atenção: ${r.sem_casa.length} sem casa no cadastro de Empresas: ${r.sem_casa.join(', ')}.`)
      if (r.invalidos?.length) partes.push(`Atenção: ${r.invalidos.length} com chassi ou data de chegada inválidos: ${r.invalidos.join(', ')}.`)
      if (r.erro_email) partes.push(`O aviso por e-mail não saiu: ${r.erro_email}`)
      alert(`Estoque do Dealer.net atualizado. ${partes.join(' ')}`)
      if (r.incluidos.length) setFiltro('novos')
    } catch (e) { alert(`Erro ao ler o estoque do Dealer.net: ${e.message}`) } finally { setAtualizando(false) }
  }
  useEffect(() => { recarregar(); listarFuncionariosAtivos().then(setFuncionarios).catch(() => {}) }, [recarregar])

  // Casas = cadastro de Empresas (Configurações), só as liberadas para o usuário
  const casas = useMemo(() => [...permitidas].sort((a, b) => (a.empresa_fantasia || a.nome_empresa || '').localeCompare(b.empresa_fantasia || b.nome_empresa || '')), [permitidas])
  // Seletor do alto: só as Caiobá Trucks (agrupamento do cadastro de Empresas), sem a empresa 'visual' do agrupamento
  const casasTrucks = useMemo(() => casas.filter(e => e.agrupamento_nome === 'Caiobá Trucks' && !e.empresa_visual), [casas])
  const nomes = useMemo(() => new Map(permitidas.map(e => [e.id, e.empresa_fantasia || e.nome_empresa])), [permitidas])
  const nomeEmpresa = useCallback((id) => nomes.get(id) || '—', [nomes])
  // permiteId repete o filtro do banco por causa do "Visualizar como" (login real é admin)
  const veiculos = useMemo(() => {
    if (!dados) return []
    const hoje = hojeIso()
    const insp = agrupar(dados.inspecoes)
    const mov = agrupar(dados.movimentos)
    const par = agrupar(dados.partidas)
    const obs = agrupar(dados.observacoes)
    return dados.veiculos.filter(v => permiteId(v.empresa_id)).map(v => {
      const inspecoes = insp.get(v.id) || []
      const partidas = par.get(v.id) || []
      return {
        ...v, casa: nomeEmpresa(v.empresa_id), inspecoes, partidas, movimentos: mov.get(v.id) || [], observacoes: obs.get(v.id) || [],
        sit: situacaoVeiculo(v, inspecoes, hoje), partida: partidaSemanal(v, partidas, hoje),
      }
    })
  }, [dados, permiteId, nomeEmpresa])

  const daCasa = useMemo(() => veiculos.filter(v => !empresaSel.length || empresaSel.includes(v.empresa_id)), [veiculos, empresaSel])
  const filtrados = useMemo(() => daCasa.filter(v => FILTROS[filtro].teste(v)
    && buscaComCoringa(`${v.chassi} ${v.modelo} ${v.nota_fiscal || ''} ${v.cliente_nome || ''} ${v.responsavel_nome || ''}`, busca.trim()))
    .sort((a, b) => ordem(a) - ordem(b) || a.data_entrada.localeCompare(b.data_entrada)), [daCasa, filtro, busca])
  const conta = (k) => daCasa.filter(FILTROS[k].teste).length

  // QR Code: /armazenamento-veiculos?chassi=XXXX abre a ficha direto
  const chassiUrl = normalizarChassi(params.get('chassi'))
  useEffect(() => {
    if (!chassiUrl || !dados || !carregado) return
    const v = veiculos.find(x => x.chassi === chassiUrl)
    if (v) setModal({ tipo: 'ficha', id: v.id })
    else alert(`Atenção: o chassi ${chassiUrl} não está no controle ou não está liberado para você.`)
    setParams({}, { replace: true })
  }, [chassiUrl, dados, carregado, veiculos, setParams])

  const sel = modal?.id ? veiculos.find(v => v.id === modal.id) : null
  const fechar = () => setModal(null)
  const apagar = async (v) => {
    if (!(await confirmar(`Excluir o veículo ${v.chassi} e todo o histórico? Para veículo vendido, use Saída (venda) na ficha.`))) return
    try { await excluirVeiculo(v.id); await recarregar(); return true } catch (e) { alert(`Erro ao excluir: ${e.message}`) }
  }
  const acoes = {
    registrar: hasAction(MENU, 'registrar_partida'), // clique no status da partida semanal
  }
  const clicarCartao = (k) => setFiltro(f => (f === k ? '' : k))

  return (
    <div className="min-h-full bg-slate-100 text-slate-800">
      {/* Cabeçalho no visual do mockup */}
      <header className="bg-[#081c2f] text-white border-b-4 border-[#D01026] px-6 py-3 shadow-xl">
        <div className="flex flex-wrap justify-between items-start gap-3">
          <div className="flex items-center gap-3">
            {/* Logo do Grupo Caiobá, mesmo padrão dos BIs (só o logo, sem quadro) */}
            <img src={logoCaioba} alt="Caiobá" className="h-11 w-auto" />
            <div className="flex flex-col">
              <h1 className="text-sm font-bold text-slate-100">Controle de Armazenamento de Veículos Novos</h1>
              <span className="text-[10px] text-slate-400">Em conformidade com o Boletim Técnico DAF BT-096-26 REV. 1</span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            {/* Atualizar = lê agora o estoque do Dealer.net (só acrescenta); a data é da última leitura, manual ou das 07:00 */}
            {hasAction(MENU, 'criar') && (
              <div className="flex items-center gap-2">
                <DataAtualizacao importacao={importacao} />
                <button type="button" onClick={atualizar} disabled={atualizando}
                  title="Lê agora o estoque de veículos do Dealer.net (SharePoint) e inclui os veículos novos que ainda não estão no controle. Também roda sozinho todo dia às 07:00."
                  aria-label={atualizando ? 'Atualizando' : 'Atualizar'} className="flex items-center justify-center p-2 bg-white text-[#004080] hover:bg-blue-50 rounded-xl shadow-sm transition disabled:opacity-70">
                  <RefreshCw className={`h-4 w-4 ${atualizando ? 'animate-spin' : ''}`} />
                </button>
              </div>
            )}
            {/* Manual: livre para todos que acessam a tela (não vira ação no grupo de acesso) */}
            <button type="button" onClick={() => window.open('/armazenamento-veiculos/manual', '_blank')} title="Manual de operação — passo a passo até a saída do veículo" aria-label="Manual de operação"
              className="flex items-center justify-center p-2 bg-white text-[#004080] hover:bg-blue-50 rounded-xl shadow-sm transition">
              <BookOpen className="h-4 w-4" />
            </button>
            {(hasAction(MENU, 'configurar') || hasAction(MENU, 'configurar_regras')) && (
              <div className="bg-white rounded-xl">
                <MenuEngrenagem itens={[
                  // Sem inclusão manual (pedido do usuário, 15/12/2026): veículo entra só pelo estoque do Dealer.net (Atualizar)
                  ...(hasAction(MENU, 'configurar') ? [{ icon: Mail, cor: 'text-blue-600', titulo: 'Alerta por e-mail', descricao: 'Quem recebe os avisos de inspeção e de diesel/óleo, e o horário', onClick: () => setModal({ tipo: 'email' }) }] : []),
                  ...(hasAction(MENU, 'configurar_regras') ? [{ icon: Settings2, cor: 'text-amber-600', titulo: 'Regras do armazenamento', descricao: 'Ações, prazos, cronograma de semanas e troca de diesel/óleo', onClick: () => setModal({ tipo: 'regras' }) }] : []),
                ]} />
              </div>
            )}
          </div>
          {/* Empresa (cadastro de Empresas, só as liberadas para o usuário), abaixo do Atualizar */}
          {/* Uma, várias ou todas (nenhuma marcada); largura do texto; lista abre para a esquerda (canto da tela) */}
          {/* Largura = nome de empresa mais comprido, para o botão e a lista abertos ficarem do mesmo tamanho */}
          <div className="w-max text-slate-700 [&_.absolute]:right-0 [&_.absolute]:w-full">
            <FiltroMultiSelect placeholder="Todas as empresas" opcoes={casasTrucks.map(e => e.id)} selecionados={empresaSel} onChange={setEmpresaSel}
              labelFor={nomeEmpresa} comBusca={casasTrucks.length > 8} />
            <div aria-hidden="true" className="h-0 overflow-hidden invisible text-xs pl-[30px] pr-[42px]">
              {['Todas as empresas', ...casasTrucks.map(e => nomeEmpresa(e.id))].map(n => <div key={n} className="whitespace-nowrap">{n}</div>)}
            </div>
          </div>
          </div>
        </div>
      </header>

      <section className="p-4 sm:p-6 space-y-6">
        {erro && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-3 text-xs text-red-700 flex items-center justify-between">
            <span>Erro ao carregar: {erro}</span>
            <button type="button" onClick={recarregar} className="font-semibold underline">Tentar novamente</button>
          </div>
        )}
        {!erro && (!dados || !carregado) && <div className="text-xs text-slate-400">Carregando...</div>}
        {dados && carregado && (
          <>
            {/* Indicadores */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
              <Kpi titulo="Total no pátio" valor={conta('')} rodape="Entradas via NF" icone={Truck} cor="slate" ativo={filtro === ''} onClick={() => setFiltro('')} />
              <Kpi titulo="Armazenamento" valor={conta('armazenamento')} rodape={`≥ ${regrasAtuais().semanas_patio_inicial} semanas (BT-096-26)`} icone={Warehouse} cor="blue" ativo={filtro === 'armazenamento'} onClick={() => clicarCartao('armazenamento')} />
              <Kpi titulo="Ação esta semana" valor={conta('esta_semana')} rodape="Checklist DAF / RMI" icone={ClipboardCheck} cor="amber" ativo={filtro === 'esta_semana'} onClick={() => clicarCartao('esta_semana')} />
              <Kpi titulo="Inspeção atrasada" valor={conta('atrasada')} rodape="Passou da semana prevista" icone={Clock} cor="red" ativo={filtro === 'atrasada'} onClick={() => clicarCartao('atrasada')} />
              <Kpi titulo="Fluidos críticos" valor={conta('critico')} rodape={`≥ ${regrasAtuais().meses_fluido} meses (Actioil A550) · ${conta('fluido_a_vencer')} vencem em ${regrasAtuais().dias_aviso_fluido} dias`} icone={AlertTriangle} cor="red" ativo={filtro === 'critico'} onClick={() => clicarCartao('critico')} />
              <Kpi titulo="Partida semanal" valor={conta('partida')} rodape="Pendentes nesta semana" icone={KeyRound} cor="emerald" ativo={filtro === 'partida'} onClick={() => clicarCartao('partida')} />
            </div>

            {/* Veículos incluídos pela leitura do estoque e ainda não conferidos */}
            {conta('novos') > 0 && (
              <button type="button" onClick={() => setFiltro('novos')}
                className="w-full flex items-center gap-2 px-4 py-3 rounded-2xl border border-blue-300 bg-blue-50 text-left text-xs text-[#004080] hover:bg-blue-100">
                <Sparkles className="h-4 w-4 shrink-0" />
                <span><strong>{conta('novos')}</strong> veículo(s) novo(s) incluído(s) pelo estoque do Dealer.net. Confira a casa, as datas da etiqueta de diesel e óleo e o início da armazenagem, e clique em <strong>Ciente</strong> na ficha.</span>
                <span className="ml-auto font-bold underline">Ver</span>
              </button>
            )}

            {/* Busca, filtros e ação */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 flex-1">
                <select value={filtro} onChange={e => setFiltro(e.target.value)} aria-label="Filtrar por situação" className={selectCls}>
                  {Object.entries(FILTROS).map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
                </select>
                <div className="relative min-w-[220px] flex-1 max-w-sm">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input value={busca} onChange={e => setBusca(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setBusca('') }} placeholder="Buscar chassi, modelo, NF ou cliente..." aria-label="Buscar veículo"
                    className="w-full pl-9 pr-8 py-2.5 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#004080] focus:outline-none font-medium" />
                  {busca && <button type="button" title="Limpar busca" aria-label="Limpar busca" onClick={() => setBusca('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-red-600"><X className="h-3.5 w-3.5" /></button>}
                </div>
              </div>
            </div>

            {/* Tabela operacional */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-slate-200 border-b border-slate-800 text-[11px] uppercase tracking-wider font-bold">
                      {['Empresa', 'Chassi / VIN', 'Modelo DAF', 'Entrada NF', 'Tempo em pátio', 'Situação no pátio', 'Próxima ação', `Diesel / óleo (${regrasAtuais().meses_fluido}m)`, 'Partida semanal', 'Ações'].map((h, i) => (
                        <th key={h} className={`py-3 px-4 ${[4, 7, 8, 9].includes(i) ? 'text-center' : ''}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filtrados.map(v => <Linha key={v.id} v={v} setModal={setModal} acoes={acoes} />)}
                    {!filtrados.length && <tr><td colSpan={10} className="p-8 text-center text-slate-400">Nenhum veículo {veiculos.length ? 'neste filtro' : 'registrado. Use "Atualizar" no alto da tela para ler o estoque do Dealer.net'}.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </section>

      {modal?.tipo === 'editar' && sel && (
        <VeiculoForm veiculo={sel} empresas={casas} funcionarios={funcionarios} onFechar={() => setModal({ tipo: 'ficha', id: sel.id })} recarregar={recarregar} />
      )}
      {modal?.tipo === 'ficha' && sel && (
        <FichaVeiculo veiculo={sel} sit={sel.sit} partida={sel.partida} casa={sel.casa} nomeEmpresa={nomeEmpresa} funcionarios={funcionarios}
          onFechar={fechar} recarregar={recarregar} onQr={() => setModal({ tipo: 'qr', id: sel.id })} onEditar={() => setModal({ tipo: 'editar', id: sel.id })}
          onSaida={() => setModal({ tipo: 'saida', id: sel.id })} onExcluir={async () => { if (await apagar(sel)) fechar() }} />
      )}
      {modal?.tipo === 'qr' && sel && <QrModal veiculo={sel} casa={sel.casa} onFechar={fechar} onAbrirFicha={() => setModal({ tipo: 'ficha', id: sel.id })} />}
      {modal?.tipo === 'partida' && sel && <PartidaModal veiculo={sel} funcionarios={funcionarios} onFechar={fechar} recarregar={recarregar} />}
      {modal?.tipo === 'email' && <AlertaEmailModal onFechar={fechar} />}
      {modal?.tipo === 'regras' && dados && <RegrasModal dados={dados} onFechar={fechar} recarregar={recarregar} />}
      {modal?.tipo === 'saida' && sel && <SaidaModal veiculo={sel} empresas={casas} nomeEmpresa={nomeEmpresa} onFechar={() => setModal({ tipo: 'ficha', id: sel.id })} recarregar={recarregar} />}
    </div>
  )
}

const CORES_KPI = {
  slate: { caixa: 'border-slate-200', titulo: 'text-slate-500', valor: 'text-slate-900', rodape: 'text-slate-400', icone: 'text-slate-400', anel: 'ring-slate-400' },
  blue: { caixa: 'border-blue-200 bg-blue-50/40', titulo: 'text-[#004080]', valor: 'text-[#004080]', rodape: 'text-blue-600', icone: 'text-[#004080]', anel: 'ring-blue-400' },
  amber: { caixa: 'border-amber-200 bg-amber-50/40', titulo: 'text-amber-700', valor: 'text-amber-700', rodape: 'text-amber-600', icone: 'text-amber-700', anel: 'ring-amber-400' },
  red: { caixa: 'border-red-200 bg-red-50/40', titulo: 'text-red-700', valor: 'text-red-700', rodape: 'text-red-600', icone: 'text-red-700', anel: 'ring-red-400' },
  emerald: { caixa: 'border-emerald-200 bg-emerald-50/40', titulo: 'text-emerald-800', valor: 'text-emerald-800', rodape: 'text-emerald-700', icone: 'text-emerald-600', anel: 'ring-emerald-400' },
}
function Kpi({ titulo, valor, rodape, icone: Icone, cor, ativo, onClick }) {
  const c = CORES_KPI[cor]
  return (
    <button type="button" onClick={onClick} aria-pressed={ativo}
      className={`text-left bg-white p-4 rounded-2xl border shadow-sm hover:shadow-md transition ${c.caixa} ${ativo ? `ring-2 ${c.anel}` : ''}`}>
      <div className="flex items-center justify-between">
        <span className={`text-[11px] font-bold uppercase tracking-wider ${c.titulo}`}>{titulo}</span>
        <Icone className={`h-4 w-4 ${c.icone}`} />
      </div>
      <span className={`text-2xl sm:text-3xl font-black block mt-1 ${c.valor}`}>{valor}</span>
      <span className={`text-[11px] block ${c.rodape}`}>{rodape}</span>
    </button>
  )
}

// Ordem da tabela: o que pede ação primeiro
const PRIORIDADE = { atrasada: 0, esta_semana: 1, em_dia: 3, patio_inicial: 4, transferido: 5, vendido: 5 }
const ordem = (v) => (noPatio(v) && v.sit.fluidoPior.status === 'vencido' ? -1 : PRIORIDADE[v.sit.status] ?? 9)
// Nome da ação igual ao cronograma do BT-096-26 (item 4) ou ao cadastrado em Regras do armazenamento
const curtoTipo = (t) => TIPOS[t] || t

function Linha({ v, setModal, acoes }) {
  const { sit, partida } = v
  const regularizado = !sit.naoRealizadas?.length // nenhuma etapa do cronograma passou do prazo sem registro
  const iconeBtn = 'p-2 text-slate-500 rounded-lg transition'
  return (
    <tr className="hover:bg-slate-50 transition">
      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{v.casa}</td>
      <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">{v.chassi}{novoNaoConferido(v) && <span className="ml-1.5 align-middle"><Badge info={{ label: 'NOVO', cor: 'bg-[#004080] text-white font-sans' }} /></span>}</td>
      <td className="py-3 px-4 text-slate-700">{v.modelo}{v.ano_modelo && <span className="block text-[10px] text-slate-400">{v.ano_modelo}</span>}</td>
      <td className="py-3 px-4 font-mono text-slate-500 whitespace-nowrap">{dataBr(v.data_entrada)}{v.nota_fiscal && <span className="block text-[10px] text-slate-400 font-sans">NF {v.nota_fiscal}</span>}</td>
      <td className="py-3 px-4 text-center whitespace-nowrap"><span className="font-bold text-slate-800">{sit.semanasPatio} sem</span><span className="block text-[10px] text-slate-400">({sit.diasPatio} dias)</span></td>
      {/* Situação no pátio (regra do usuário, 15/12/2026): com etapa atrasada = "Pendência";
          regularizado = etapa atual do cronograma do BT e se foi realizada (ou pendente dentro do prazo) */}
      <td className="py-3 px-4">
        {!noPatio(v) ? <Badge info={SITUACAO[v.situacao]} />
          : !regularizado ? (
            <div>
              <Badge info={{ label: 'Pendência', cor: 'bg-red-100 text-red-800' }} icone={AlertTriangle} className="!whitespace-normal !rounded-xl max-w-[230px]" />
            </div>
          )
          : sit.emRegime ? (
            <>
              <Badge info={{ label: TIPOS[sit.atual?.tipo] || sit.atual?.tipo || 'Em armazenamento', cor: 'bg-amber-100 text-amber-800' }} icone={Lock} className="!whitespace-normal !rounded-xl max-w-[230px]" />
              {sit.atual?.inspecao
                ? <span className="block mt-1 text-[10px] font-semibold text-emerald-700">✔ Realizada em {dataBr(sit.atual.inspecao.data)}</span>
                : sit.atual && <span className="block mt-1 text-[10px] font-semibold text-amber-700">Pendente — prevista {dataBr(sit.atual.data)}</span>}
            </>
          )
          : <Badge info={SITUACAO.patio_inicial} icone={Clock} />}
      </td>
      {/* Próxima ação: com pendência = "Regularizar ficha digital"; regularizado = próxima etapa do cronograma (no pátio inicial, a entrada) */}
      <td className="py-3 px-4">
        {!noPatio(v) ? <span className="text-slate-500">{v.situacao === 'vendido' ? `Cliente: ${v.cliente_nome}` : `Destino: ${v.saida_destino}`} · {dataBr(v.saida_data)}</span>
          : !regularizado ? <Badge info={{ label: 'Regularizar ficha digital', cor: 'bg-red-100 text-red-800' }} icone={AlertCircle} />
          : sit.proxima && (
            <>
              <Badge info={{ label: curtoTipo(sit.proxima.tipo), cor: 'bg-sky-50 text-sky-700' }} icone={AlertCircle} />
              {sit.proxima.inspecao
                ? <span className="block mt-1 text-[10px] font-semibold text-emerald-700">✔ Realizada em {dataBr(sit.proxima.inspecao.data)}</span>
                : <span className="block mt-1 text-[10px] font-semibold text-slate-500">{sit.proxima.tipo === ACAO_ENTRADA ? 'Armazenamento a partir de' : 'Pendente — prevista'} {dataBr(sit.proxima.data)}</span>}
            </>
          )}
      </td>
      <td className="py-3 px-4 text-center">
        {noPatio(v) && (
          sit.diesel.status === sit.oleo.status ? <Badge info={FLUIDO[sit.diesel.status]} />
            : <div className="flex flex-col items-center gap-1"><Badge info={{ ...FLUIDO[sit.diesel.status], label: `Diesel: ${FLUIDO[sit.diesel.status].label}` }} /><Badge info={{ ...FLUIDO[sit.oleo.status], label: `Óleo: ${FLUIDO[sit.oleo.status].label}` }} /></div>
        )}
      </td>
      <td className="py-3 px-4 text-center">
        {partida && (
          acoes.registrar && partida.status !== 'feita'
            ? <button type="button" onClick={() => setModal({ tipo: 'partida', id: v.id })} title="Registrar a partida desta semana"><Badge info={PARTIDA[partida.status]} icone={KeyRound} className="hover:ring-2 hover:ring-amber-300 cursor-pointer" /></button>
            : <Badge info={PARTIDA[partida.status]} icone={partida.status === 'feita' ? Check : KeyRound} />
        )}
        {partida?.ultima && <span className="block mt-0.5 text-[10px] text-slate-400">Última: {dataBr(partida.ultima)}</span>}
      </td>
      <td className="py-3 px-4">
        <div className="flex items-center justify-center gap-1">
          <button type="button" title="QR Code digital" onClick={() => setModal({ tipo: 'qr', id: v.id })} className={`${iconeBtn} hover:text-[#004080] hover:bg-blue-50`}><QrCode className="h-4 w-4" /></button>
          <button type="button" onClick={() => setModal({ tipo: 'ficha', id: v.id })} className="px-3 py-1.5 bg-[#004080] hover:bg-[#081c2f] text-white text-xs font-bold rounded-lg shadow-sm transition flex items-center gap-1.5 whitespace-nowrap">
            <FileText className="h-3.5 w-3.5 text-sky-300" /> Ficha Digital
          </button>
        </div>
      </td>
    </tr>
  )
}

// Data da última leitura do estoque, embaixo do botão Atualizar (se a última leitura falhou, fica em vermelho)
function DataAtualizacao({ importacao }) {
  if (!importacao?.import_em) return <span className="text-[11px] text-slate-300 whitespace-nowrap">Ainda não atualizado</span>
  const r = importacao.import_resultado || {}
  const quando = new Date(importacao.import_em).toLocaleString('pt-BR', { timeZone: 'America/Campo_Grande', dateStyle: 'short', timeStyle: 'short' })
  return r.ok === false
    ? <span className="text-[11px] text-red-400 whitespace-nowrap" title={r.erro}>Falhou em {quando}</span>
    : <span className="text-[11px] text-slate-300 whitespace-nowrap">Atualizado em {quando}</span>
}
