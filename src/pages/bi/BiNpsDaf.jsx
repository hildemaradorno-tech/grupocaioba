import React, { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Filter, RefreshCw } from 'lucide-react'
import logoDaf from '../../assets/logo-daf.png'
import BotaoInfo from '../../components/BotaoInfo'
import { CasosConsiderados, COR, EvolucaoNps, Rosca, StatusRealizacao, Velocimetro, virgula } from '../../components/nps/GraficosNps'
import { useAuth } from '../../context/AuthContext'
import { useEmpresasPermitidas } from '../../hooks/useEmpresasPermitidas'
import { npsDe, pctSim, redFlagsDe, statusRedFlags } from '../../utils/npsDaf'

// BI › Pós-Vendas › Pesquisa NPS DAF - Pesquisa de Satisfação (30/12/2026): réplica do painel da DAF (Route
// Automotive) a partir dos arquivos "Acompanhamento das Entrevistas AAAA.MM.xls" (SharePoint, /api/nps-daf).
// O quadro Controles vem do "Acompanhamento de Campo - AAAA.MM.xls" (subpasta). O que os arquivos não trazem aparece no mesmo desenho, em branco, com "Sem integração" (pedido do usuário) até
// haver relatório: Q.7.b, Top 3 Motivos, período do campo e parte do Status.

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
const SIGLAS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ']
const NOMES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const rotuloMes = (m) => `${SIGLAS[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`
const nomeMes = (m) => `${NOMES[Number(m.slice(5)) - 1]}/${m.slice(0, 4)}`
const fmtDataHora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')
const pctTexto = (v) => (v === null ? '' : `${virgula(v)}%`)

const NPS = [
  { secao: 'NPS CSI', titulo: 'Q.1 - ÍNDICE CSI', campo: 'q1', coluna: 'Q.1 Satisfação Geral' },
  { secao: 'NPS Dealer', titulo: 'Q.2 - NPS DEALER', campo: 'q2', coluna: 'Q.2 Intenção de voltar' },
  { secao: 'NPS Marca', titulo: 'Q.14 - NPS', campo: 'q14', coluna: 'Q.14 Recomendação' },
]

const FONTE = 'Acompanhamento das Entrevistas AAAA.MM.xls, um arquivo por mês (SharePoint › Banco de Dados - DAF - Pós-Vendas › NPS DAF - Pesquisa de Satisfação › Relatórios online • Entrevistas Realizadas).'
const SEM = 'Sem integração: os arquivos da pasta não trazem esta informação.'
const infoNps = (q) => ({
  formula: 'NPS = % de notas 9 e 10 − % de notas 0 a 6',
  detalhe: 'Cores: vermelho abaixo de 0, amarelo de 0 a menos de 40, verde de 40 em diante.',
  fonte: FONTE,
  colunas: `• ${q.coluna} — nota de 0 a 10 dada pelo cliente\n• Razão Social — concessionária da entrevista`,
  filtros: { fora: ['Entrevista sem nota nesta pergunta'], dentro: ['Notas 7 e 8, só no total de respostas'] },
})
const INFO = {
  indicadores: {
    formula: '% Sim = respostas "Sim" ÷ total de respostas × 100',
    detalhe: `Q.7.b (Tempo para liberação do caminhão): ${SEM}`,
    fonte: FONTE,
    colunas: '• Q.10.2 — contato do concessionário após a entrega\n• Q.10.3 — serviço explicado pelo consultor na entrega\n• Q.10.4 — todos os serviços solicitados resolvidos na visita',
    filtros: { fora: ['Entrevista sem resposta na pergunta'], dentro: ['"Não sabe / Não lembra", só no total de respostas'] },
  },
  controles: {
    formula: 'Aproveitamento de Cadastros = Cadastros Válidos ÷ Cadastros Recebidos × 100',
    detalhe: 'Aproveitamento = WhatsApp/SMS entregue ÷ Cadastros Válidos × 100\nPesquisas Realizadas = quantidade de entrevistas do mês\nOs demais são a soma das concessionárias.',
    fonte: `${FONTE}\nAcompanhamento de Campo - AAAA.MM.xls, um arquivo por mês (subpasta Relatórios de cadastros • Acompanhamento de Campo).\nPrévia de Índice - AAAA.MM.xls, um arquivo por mês (subpasta Relatórios online • Prévia de Índice), só para a Cota do Grupo nos meses sem o Acompanhamento de Campo.`,
    colunas: 'Acompanhamento das Entrevistas:\n• Entrevista — número da entrevista\nAcompanhamento de Campo:\n• Volume total recebido — Cadastros Recebidos\n• Registros disponíveis para a pesquisa — Cadastros Válidos\n• Total de convites enviados WhatsApp + SMS — WhatsApp/SMS entregue\n• Cota — pesquisas previstas no mês',
    filtros: { fora: ['Linha "Nacional" do Acompanhamento de Campo'] },
  },
  motivos: { formula: SEM, detalhe: 'O arquivo traz só o texto livre do cliente, sem a classificação por motivo.' },
  redFlag: {
    formula: '% de Red Flag = entrevistas com Red Flag ÷ entrevistas do mês × 100',
    detalhe: 'O número menor é a quantidade de Red Flags.',
    fonte: FONTE, colunas: '• Red Flag — status do tratamento\n• Entrevista — número da entrevista',
    filtros: { fora: ['Entrevista com a coluna Red Flag vazia, mesmo com nota baixa'] },
  },
  casos: { cards: [['Incidência de Red Flags', '% de cada um dos 3 últimos meses (passe o mouse para ver)']] },
  status: {
    formula: '% = Red Flags em cada status ÷ total de Red Flags do mês × 100',
    detalhe: 'Aprovados = Finalizados + Aprovado com atraso.\nTratado atraso, Finalizado esperando análise, Reprovado para ajuste e Média em dias — sem integração: o painel da DAF usa uma base que não está nos arquivos.',
    fonte: FONTE, colunas: '• Red Flag — status do tratamento ("Aprovado - Finalizado" = Finalizados)',
  },
}

function Cartao({ titulo, sub, info, children, className = '' }) {
  return (
    <div className={`relative bg-white border border-[#dedede] rounded-[14px] px-[21px] pt-3 pb-5 min-w-0 ${className}`}>
      <h3 className="text-[18px] leading-[26px] font-bold text-[#555] pr-6">{titulo}</h3>
      {sub && <p className="text-[14.5px] leading-[24px] text-[#8b93a1]">{sub}</p>}
      <BotaoInfo titulo={titulo} info={info} className="absolute top-3 right-3" />
      {children}
    </div>
  )
}
const Secao = ({ children }) => <h2 className="text-[27px] leading-9 font-normal text-[#5a5a5a] mt-7 mb-2 first:mt-0">{children}</h2>
const Pilula = ({ children }) => <span className="rounded-full bg-[#004a93] text-white text-[13.5px] leading-none px-[9px] py-[7px] uppercase whitespace-nowrap">{children}</span>

function Indicador({ codigo, nome, ...rosca }) {
  return (
    <div className="text-center">
      <Rosca titulo={nome || codigo} {...rosca} />
      <p className="mt-2.5 text-[15px] leading-[23px] text-[#8b93a1]">{codigo}{nome && <><br />{nome}</>}</p>
    </div>
  )
}

// valor undefined = o mês não tem o arquivo Acompanhamento de Campo.
function Controle({ nome, valor, aviso = 'Sem arquivo no mês' }) {
  return (
    <p className="text-[14px] min-[1800px]:text-[18px] leading-5 mb-3 2xl:mb-0 2xl:leading-[37px] text-[#5a5a5a] 2xl:whitespace-nowrap">
      {nome}: {valor === undefined ? <span className="text-[11px] min-[1800px]:text-[12px] text-slate-400">{aviso}</span> : <strong>{valor}</strong>}
    </p>
  )
}

// Último resultado enquanto o portal está aberto (por usuário ou "Visualizar como"): voltar ao menu abre pronto.
let _ultimo = null

export default function BiNpsDaf() {
  const { user } = useAuth()
  const { restrito, permiteNome, carregado } = useEmpresasPermitidas()
  const quem = window.__visualizarComoEmail || user?.email || ''
  const [dados, setDados] = useState(() => (_ultimo?.quem === quem ? _ultimo.dados : null))
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const [mesSel, setMesSel] = useState('')
  const [lojaSel, setLojaSel] = useState('')

  const carregar = async (refresh = false) => {
    setCarregando(true); setErro('')
    try {
      const r = await fetch(`${BACKEND_URL}/api/nps-daf/entrevistas${refresh ? '?refresh=1' : ''}`)
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `HTTP ${r.status}`)
      const novo = await r.json()
      _ultimo = { quem, dados: novo }
      setDados(novo)
    } catch (e) { setErro(`Não foi possível ler os arquivos da pesquisa: ${e.message}`) } finally { setCarregando(false) }
  }
  useEffect(() => { carregar() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const permitidas = useMemo(() => (dados?.entrevistas || []).filter(e => permiteNome(e.empresa_nome)), [dados, permiteNome])
  const lojas = useMemo(() => [...new Set(permitidas.map(e => e.loja))].filter(Boolean).sort((a, b) => a.localeCompare(b, 'pt-BR')), [permitidas])
  const entrevistas = useMemo(() => (lojaSel ? permitidas.filter(e => e.loja === lojaSel) : permitidas), [permitidas, lojaSel])
  const meses = useMemo(() => (dados?.meses || []).map(m => m.mes), [dados])
  const mes = meses.includes(mesSel) ? mesSel : meses.at(-1)

  // Evolução: os 12 meses que terminam no mês escolhido (só os que têm arquivo).
  const serie = useMemo(() => {
    if (!mes) return []
    const inicio = `${Number(mes.slice(0, 4)) - 1}-${mes.slice(5)}`
    return meses.filter(m => m > inicio && m <= mes).map(m => ({ mes: m, rotulo: rotuloMes(m), lista: entrevistas.filter(e => e.mes === m) }))
  }, [meses, mes, entrevistas])
  const doMes = useMemo(() => entrevistas.filter(e => e.mes === mes), [entrevistas, mes])
  const redFlag = redFlagsDe(doMes)
  // Controles: soma das concessionárias visíveis no Acompanhamento de Campo do mês (undefined = mês sem arquivo).
  const campo = (dados?.campo || []).filter(c => c.mes === mes && permiteNome(c.empresa_nome) && (!lojaSel || c.loja === lojaSel))
  const soma = (k) => (campo.length ? campo.reduce((s, c) => s + c[k], 0) : undefined)
  const razao = (a, b) => (campo.length ? (b ? virgula((100 * a) / b) : '0,0') : undefined)
  const recebidos = soma('recebidos'), validos = soma('validos'), entregues = soma('entregues')
  // Sem o arquivo de campo, a Cota sai da Prévia de Índice, que só tem o total do Grupo.
  const cota = soma('cota') ?? (!lojaSel && !restrito ? dados?.meses.find(m => m.mes === mes)?.cota ?? undefined : undefined)
  const st = statusRedFlags(doMes)
  const status = [
    { nome: 'Pendente', valor: st.pendente, cor: '#ffc107' },
    { nome: 'Em andamento', valor: st.andamento, cor: '#ffc107' },
    { nome: 'Finalizados', valor: st.finalizados, cor: COR.verde },
    { nome: 'Aprovados', valor: st.aprovados, cor: COR.verde },
    { nome: 'Não Tratado', valor: st.naoTratado, cor: COR.vermelho },
    { nome: 'Tratado atraso', valor: null },
    { nome: 'Em Andamento com atraso', valor: st.andamentoAtraso, cor: COR.vermelho },
    { nome: 'Aprovado com atraso', valor: st.aprovadoAtraso, cor: COR.verde },
    { nome: 'Finalizado esperando análise', valor: null },
    { nome: 'Reprovado para ajuste', valor: null },
    { nome: 'Reprovado com atraso', valor: st.reprovadoAtraso, cor: COR.vermelho },
    { nome: 'Média em dias', valor: null },
  ]
  const q102 = pctSim(doMes, 'q102'), q103 = pctSim(doMes, 'q103'), q104 = pctSim(doMes, 'q104')
  const select = 'h-9 text-[12px] px-2 rounded-md bg-white border border-slate-300 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#004a93]/30'

  return (
    <div className="min-h-full bg-[#fafafa]" style={{ fontFamily: "'Segoe UI', 'Open Sans', sans-serif" }}>
      <header className="bg-white border-b border-[#e3e3e3] px-7 py-3 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-9">
            <img src={logoDaf} alt="DAF" className="w-[129px] h-auto shrink-0" />
            <div>
              <h1 className="text-[19px] leading-6 font-bold text-[#555]">Pesquisa NPS DAF • Pesquisa de Satisfação</h1>
              {mes && (
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  <Pilula>{nomeMes(mes)}</Pilula><Pilula>Mensal</Pilula><Pilula>Pós-Vendas</Pilula>
                  <Pilula>{lojaSel ? 'Concessionária' : restrito ? 'Empresas liberadas' : 'Grupo'}</Pilula>
                  <Pilula>{lojaSel || (dados?.grupo || '').replace(/\s*-\s*/, ' - ')}</Pilula>
                </div>
              )}
            </div>
          </div>
          <p className="text-[16px] font-bold text-[#555] mt-2">Período do campo: <span className="text-[13px] font-normal text-slate-400">Sem integração</span></p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[10px] text-slate-500 leading-tight text-right mr-1">Atualizado em:<br /><strong>{fmtDataHora(dados?.lastModified)}</strong></p>
          <Filter className="h-5 w-5 text-[#6b78b4]" aria-hidden="true" />
          <select className={select} aria-label="Mês da pesquisa" value={mes || ''} onChange={e => setMesSel(e.target.value)}>
            {[...meses].reverse().map(m => <option key={m} value={m}>{nomeMes(m)}</option>)}
          </select>
          <select className={select} aria-label="Concessionária" value={lojaSel} onChange={e => setLojaSel(e.target.value)}>
            <option value="">Todas as concessionárias</option>
            {lojas.map(l => <option key={l}>{l}</option>)}
          </select>
          <button type="button" onClick={() => carregar(true)} disabled={carregando} title="Atualizar (reler os arquivos da pesquisa)" aria-label="Atualizar dados"
            className="flex items-center justify-center h-9 w-9 rounded-md border border-slate-300 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-60">
            <RefreshCw className={`h-4 w-4 ${carregando ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </header>

      <main className="px-7 pt-3 pb-10">
        {[...(erro ? [erro] : []), ...(dados?.avisos || [])].map(a => (
          <p key={a} className="flex items-center gap-2 rounded-md bg-amber-50 border border-amber-300 px-3 py-2 mb-2 text-[11px] text-amber-900"><AlertTriangle className="h-4 w-4 shrink-0" />{a}</p>
        ))}
        {!erro && (!dados || !carregado) && <p className="text-sm text-slate-500 py-6">Lendo os arquivos da pesquisa...</p>}
        {dados && carregado && !permitidas.length && <p className="text-sm text-slate-500 py-6">Nenhuma entrevista encontrada para as empresas liberadas no seu usuário.</p>}

        {dados && carregado && permitidas.length > 0 && mes && (
          <>
            {NPS.map(q => (
              <React.Fragment key={q.campo}>
                <Secao>{q.secao}</Secao>
                <div className="grid grid-cols-1 md:grid-cols-[minmax(230px,441fr)_1379fr] gap-3 xl:gap-[26px]">
                  <Cartao titulo={q.titulo} sub="% 9 e 10 - % 0 a 6" info={infoNps(q)}>
                    <div className="mt-10 mb-10"><Velocimetro valor={npsDe(doMes, q.campo).nps} titulo={q.titulo} /></div>
                  </Cartao>
                  <Cartao titulo="Evolução do Índice (%)" info={{ cards: [[q.titulo, 'NPS e % de cada faixa de nota, mês a mês (passe o mouse para ver todos)']] }} className="flex flex-col">
                    <div className="my-auto -mx-[21px]"><EvolucaoNps serie={serie.map(s => ({ mes: s.mes, rotulo: s.rotulo, ...npsDe(s.lista, q.campo) }))} /></div>
                  </Cartao>
                </div>
              </React.Fragment>
            ))}

            <div className="grid grid-cols-1 md:grid-cols-[1378fr_minmax(230px,443fr)] gap-3 xl:gap-[26px] mt-[26px]">
              <Cartao titulo="Principais Indicadores" info={INFO.indicadores}>
                <div className="grid grid-cols-4 gap-4 mt-10 mb-20">
                  <Indicador codigo="Q.10.2 (% Sim)" nome="Contato após a entrega" pct={q102} texto={pctTexto(q102)} />
                  <Indicador codigo="Q.7.b (Média em dias)" nome="Tempo para liberação do caminhão" semIntegracao />
                  <Indicador codigo="Q.10.3 (% Sim)" nome="Explicação correta do serviço" pct={q103} texto={pctTexto(q103)} />
                  <Indicador codigo="Q.10.4 (% Sim)" nome="Resolução de todos os serviços na visita" pct={q104} texto={pctTexto(q104)} />
                </div>
              </Cartao>
              <Cartao titulo="Controles" info={INFO.controles}>
                <div className="mt-11 min-[1800px]:pl-[24px]">
                  <Controle nome="Cadastros Recebidos" valor={recebidos} />
                  <Controle nome="Cadastros Válidos" valor={validos} />
                  <Controle nome="Aproveitamento de Cadastros(%)" valor={razao(validos, recebidos)} />
                  <Controle nome="WhatsApp/SMS entregue" valor={entregues} />
                  <Controle nome="Aproveitamento(%)" valor={razao(entregues, validos)} />
                  <Controle nome="Cota" valor={cota} />
                  <Controle nome="Pesquisas Realizadas" valor={doMes.length} />
                </div>
              </Cartao>
            </div>

            <Secao>Comentários e Justificativas</Secao>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 xl:gap-[26px]">
              {['Top 3 Motivos de Insatisfação', 'Top 3 Motivos de Satisfação'].map(t => (
                <Cartao key={t} titulo={t} info={INFO.motivos}>
                  <div className="grid grid-cols-3 gap-4 mt-10 mb-24">
                    {[1, 2, 3].map(n => <Indicador key={n} codigo="%" semIntegracao />)}
                  </div>
                </Cartao>
              ))}
            </div>

            <Secao>Incidência de Red Flags</Secao>
            <div className="grid grid-cols-2 lg:grid-cols-[286fr_287fr_1222fr] gap-3 xl:gap-[26px]">
              <Cartao titulo="Incidência de Red Flags" sub="% de Red Flag" info={INFO.redFlag}>
                <div className="mt-9 mb-10"><Rosca titulo="Incidência de Red Flags" pct={redFlag.pct} texto={pctTexto(redFlag.pct)} sub={String(redFlag.casos)} cor={COR.insatisfacao} tamanho={164} /></div>
              </Cartao>
              <Cartao titulo="Casos Considerados" info={INFO.casos}>
                <div className="mt-14 -mx-3"><CasosConsiderados serie={serie.slice(-3).map(s => ({ mes: s.mes, rotulo: s.rotulo, ...redFlagsDe(s.lista) }))} /></div>
              </Cartao>
              <Cartao titulo="Status de Realização" info={INFO.status} className="col-span-2 lg:col-span-1">
                <div className="mt-8 -mx-4"><StatusRealizacao itens={status} /></div>
                <p className="text-[14.5px] font-bold text-[#555] mt-1">*Aprovados: é composto por finalizados + aprovado com atraso</p>
              </Cartao>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
