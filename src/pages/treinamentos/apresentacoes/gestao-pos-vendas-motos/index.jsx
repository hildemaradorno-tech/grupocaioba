import React from 'react'
import { Map as MapaIcone, Search, Phone, MapPin, Facebook, Instagram, Globe, PhoneCall, ExternalLink, Pin, Linkedin, CalendarCheck, FileSearch, Wallet, Check, AlertTriangle, Clock, PieChart, Folder, FileText, RefreshCw, Send, Workflow, Cog, ShieldCheck, Radar, TrendingUp, ClipboardCheck, Banknote, FileBadge, ArrowRight, Camera, CalendarClock, Smartphone, ScanLine, Download, Presentation, RefreshCcw, Trophy, ZoomIn, Gauge, Users, Target, Activity, DollarSign, Percent, Truck, Receipt, Calculator, BadgeDollarSign, Coins, Eye, History, Landmark } from 'lucide-react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts'
import { Slide, Titulo, ItemCheck, ListaVisto, Foto, sangrar, COR, FONTE_TITULO, FundoEscuro, FundoFachada, FUNDO_ESCURO, VIDRO, DESTAQUE, LINHA_ESCURO, LogoCaiobaCentro } from './ui'
import { MS_VIEWBOX, MS_PATH, BRASIL_VIEWBOX, BRASIL_PATH } from '../gestao-pos-vendas/mapas'

import br163 from '../../../../assets/apresentacoes/gestao-pos-vendas/br163.jpg'
import dafAcademy from '../../../../assets/apresentacoes/gestao-pos-vendas/daf-academy.jpg'
import assistanceVan from '../../../../assets/apresentacoes/gestao-pos-vendas/assistance-van.jpg'
import webshop from '../../../../assets/apresentacoes/gestao-pos-vendas/webshop.jpg'
import trpCatalogo from '../../../../assets/apresentacoes/gestao-pos-vendas/trp-catalogo.jpg'
import paccarPartsLinhas from '../../../../assets/apresentacoes/gestao-pos-vendas/paccar-parts-linhas.jpg'
import paccarCaixa from '../../../../assets/apresentacoes/gestao-pos-vendas/paccar-caixa.png'
import dafPecas from '../../../../assets/apresentacoes/gestao-pos-vendas/daf-pecas.jpg'
import dafAcessorios from '../../../../assets/apresentacoes/gestao-pos-vendas/daf-acessorios.jpg'
import trpPecas from '../../../../assets/apresentacoes/gestao-pos-vendas/trp-pecas.jpg'
import multisuporteLogo from '../../../../assets/apresentacoes/gestao-pos-vendas/multisuporte-logo.jpg'
import msOleos from '../../../../assets/apresentacoes/gestao-pos-vendas/multisuporte-oleos.png'
import msPreventivo from '../../../../assets/apresentacoes/gestao-pos-vendas/multisuporte-preventivo.png'
import msPleno from '../../../../assets/apresentacoes/gestao-pos-vendas/multisuporte-pleno.png'
import frotaClientes from '../../../../assets/apresentacoes/gestao-pos-vendas/frota-clientes.jpg'
import logoCaioba from '../../../../assets/apresentacoes/gestao-pos-vendas/logo-caioba-trucks.png'
import logoDaf from '../../../../assets/apresentacoes/gestao-pos-vendas/logo-daf.png'
import logoTrp from '../../../../assets/apresentacoes/gestao-pos-vendas/logo-trp.jpg'
import capaMotos from '../../../../assets/apresentacoes/gestao-pos-vendas-motos/capa-concessionaria.jpg'
import logoCaiobaCinza from '../../../../assets/apresentacoes/gestao-pos-vendas-motos/logo-caioba-grupo-cinza.png'
import logoPaccarParts from '../../../../assets/apresentacoes/gestao-pos-vendas/logo-paccar-parts.png'
import logoPaccar from '../../../../assets/apresentacoes/gestao-pos-vendas/logo-paccar.png'
import logoTrpGrande from '../../../../assets/apresentacoes/gestao-pos-vendas/logo-trp-grande.png'
import telaAuditoriaOS from '../../../../assets/apresentacoes/gestao-pos-vendas/tela-auditoria-os.jpg'
import caminhoAuditoriaOS from '../../../../assets/apresentacoes/gestao-pos-vendas/caminho-auditoria-os.jpg'
import contasReceberResumo from '../../../../assets/apresentacoes/gestao-pos-vendas-motos/contas-receber-resumo.jpg'
import telaAuditoriaRelatorio from '../../../../assets/apresentacoes/gestao-pos-vendas/tela-auditoria-relatorio.jpg'
import ZoomDiagrama from '../ZoomDiagrama'
import { criarSlidesFluxo } from '../fluxogramasProdutividade'
import contasReceberTabela from '../../../../assets/apresentacoes/gestao-pos-vendas-motos/contas-receber-tabela.jpg'
import caminhoContasReceber from '../../../../assets/apresentacoes/gestao-pos-vendas-motos/caminho-contas-receber.jpg'
import caminhoProdutividade from '../../../../assets/apresentacoes/gestao-pos-vendas/caminho-produtividade.jpg'
import telaProdutividade from '../../../../assets/apresentacoes/gestao-pos-vendas/tela-produtividade.jpg'
import caminhoSintonia from '../../../../assets/apresentacoes/gestao-pos-vendas/caminho-sintonia.jpg'
import caminhoComissoes from '../../../../assets/apresentacoes/gestao-pos-vendas-motos/caminho-comissoes.jpg'
import logoBizneo from '../../../../assets/apresentacoes/gestao-pos-vendas/logo-bizneo.png'
// logos das marcas (os mesmos do componente LogosMarca do sistema)
import logoMarcaDaf from '../../../../assets/logo-daf.png'
import logoMarcaHonda from '../../../../assets/logo-honda.png'
import fotoHildemar from '../../../../assets/apresentacoes/gestao-pos-vendas/foto-hildemar.png'


// ─── 1. Capa (padrão Caiobá Motos) ──────────────────────────────────────────
function Capa() {
  return (
    <Slide fundo="#111">
      <img src={capaMotos} alt="" draggable={false} style={{ ...sangrar(0, 0, 1280, 720), objectFit: 'cover' }} />
      <div style={{ ...sangrar(0, 0, 1280, 720), background: 'linear-gradient(180deg, rgba(0,0,0,.10) 0%, rgba(0,0,0,.25) 45%, rgba(0,0,0,.72) 100%)' }} />
      <div style={{ position: 'absolute', left: 0, top: 395, width: 1280, textAlign: 'center' }}>
        <span style={{ display: 'inline-block', marginBottom: 16, padding: '7px 22px', border: `2px solid ${COR.bege}`, borderRadius: 999, background: 'rgba(0,0,0,.35)', color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 17, letterSpacing: 4 }}>IMERSÃO EM GESTÃO DE INDICADORES</span>
        <div style={{ color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 60, letterSpacing: 2, textShadow: '0 3px 12px rgba(0,0,0,.55)' }}>GESTÃO DE PÓS-VENDAS</div>
        <div style={{ marginTop: 12, color: 'rgba(255,255,255,.92)', fontFamily: FONTE_TITULO, fontSize: 20, letterSpacing: 1.5, fontVariant: 'small-caps', textShadow: '0 2px 8px rgba(0,0,0,.6)' }}>
          Gestão que se mede, indicadores que guiam, performance que se entrega
        </div>
        {/* display block + margin auto: o CSS base do sistema deixa toda <img> como bloco, então text-align não centraliza */}
        <img src={logoCaiobaCinza} alt="Caiobá" style={{ display: 'block', margin: '26px auto 0', width: 170, filter: 'brightness(0) invert(1)' }} />
      </div>
    </Slide>
  )
}

// ─── 2. Apresentação: imersão em gestão de indicadores ─────────────────────
const IMERSAO_MODULOS = [
  [CalendarCheck, 'Agendamento de Serviços', 'Planejamento e ocupação da oficina'],
  [FileSearch, 'Auditoria de O.S. em Aberto', 'O.S. sem veículo, veículos parados há mais de 30 dias e veículos sem O.S.'],
  [Wallet, 'Contas a Receber HONDA', 'Garantias, revisões gratuitas e seguradoras em aberto'],
  [Gauge, 'Indicadores de Produtividade e Eficiência', 'Produtividade e eficiência da oficina'],
  [Activity, 'Possibilidades - Sintonia do Dia', 'Real × Meta do dia: peças, serviços, margem e ticket'],
  [BadgeDollarSign, 'Comissões Pós-Vendas', 'Onde acessar, políticas e regras de comissionamento'],
]

function Imersao() {
  return (
    <SlideFachada titulo="Imersão em Gestão de Indicadores" linha={420}>
      <div style={{ position: 'absolute', left: 96, top: 160, width: 560 }}>
        <div style={{ fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 44, lineHeight: 1.08, color: '#fff' }}>
          Gestão de<br /><span style={{ color: COR.bege }}>indicadores na prática</span>
        </div>
        <p style={{ margin: '24px 0 0', fontSize: 19, lineHeight: 1.6, color: TXT }}>
          Esta apresentação é uma imersão na gestão de Pós-Vendas: vamos demonstrar, direto no Portal de Gestão, os indicadores que acompanhamos, como cada um é medido e como eles apoiam as decisões do dia a dia.
        </p>
      </div>
      <div style={{ ...VIDRO_F, position: 'absolute', left: 720, top: 140, width: 480, padding: '20px 24px', boxSizing: 'border-box' }}>
        <div style={{ color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 20 }}>O que será demonstrado</div>
        <div style={{ marginTop: 10, width: 70, height: 3, background: COR.bege }} />
        <div style={{ marginTop: 12, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 17 }}>Indicadores:</div>
        {IMERSAO_MODULOS.map(([Icone, nome, texto]) => (
          <div key={nome} style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 11 }}>
            <span style={{ ...DESTAQUE, width: 36, height: 36, borderRadius: 9, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icone size={18} color="#fff" strokeWidth={1.9} />
            </span>
            <div style={{ lineHeight: 1.25 }}>
              <div style={{ fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 15.5, color: '#fff' }}>{nome}</div>
              <div style={{ fontSize: 12.5, color: TXT_SUAVE }}>{texto}</div>
            </div>
          </div>
        ))}
      </div>
    </SlideFachada>
  )
}

// ─── Organização da empresa: organograma ────────────────────────────────────
// Caixas em HTML; linhas e setas em SVG (mesmas coordenadas do palco).
// Caixa do organograma no padrão escuro (mesmo cartão de vidro / destaque do slide Atribuições).
//  tipo 'destaque' = azul-petróleo (Presidência e Inteligência de Negócios)
//  tipo 'diretoria' = vidro um pouco mais forte · tipo 'vidro' = demais
//  marca = cor da empresa (bolinha antes do nome)
//  tipo 'apresentador' = cobre (Hildemar)
function CaixaOrg({ x, y, w = 200, h = 60, nome, cargo, tipo = 'vidro', marca }) {
  const apresentador = tipo === 'apresentador'
  const fundo = tipo === 'destaque' ? DESTAQUE
    : apresentador ? { background: 'linear-gradient(160deg, #C8865A 0%, #A9653D 55%, #8C4F2E 100%)', border: '1px solid rgba(240,207,160,.5)', boxShadow: '0 10px 24px rgba(0,0,0,.3)', boxSizing: 'border-box' }
    : tipo === 'diretoria' ? { ...VIDRO, background: 'rgba(255,255,255,.10)', border: '1px solid rgba(240,207,160,.38)' }
    : VIDRO
  return (
    <div style={{ ...fundo, position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: 12, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontFamily: FONTE_TITULO, lineHeight: 1.2 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fff', fontWeight: 700, fontSize: 16 }}>
        {marca && <span style={{ width: 11, height: 11, borderRadius: '50%', background: marca, boxShadow: `0 0 8px ${marca}` }} />}
        {nome}
      </div>
      {cargo && <div style={{ marginTop: 2, color: apresentador ? '#FBEBD3' : COR.bege, fontWeight: 600, fontSize: 13 }}>{cargo}</div>}
    </div>
  )
}

function Organograma() {
  const linha = { stroke: LINHA_ESCURO, strokeWidth: 1.8, fill: 'none' }
  const seta = { markerEnd: 'url(#org-seta)' }

  // Níveis (y) e colunas (centro x) — tudo alinhado ao tronco central (x = 640)
  const TRONCO = 640
  const Y_PRES = 122, H_PRES = 56
  const Y_BARRA_ASSES = 198, Y_ASSES = 214, H_ASSES = 52
  const Y_BARRA_DIR = 298, Y_DIR = 322, H_DIR = 56
  const Y_BARRA_EMP = 558, Y_EMP = 582
  const COL_DIR = [300, 640, 980]
  const ASSES_ESQ = [['PEDRITA', 'Gerente de Contabilidade', 135], ['EDIANE', 'Gerente de Controladoria', 330], ['VALDIR', 'Auditor Interno', 525]]

  return (
    <Slide fundo={FUNDO_ESCURO}>
      <FundoEscuro />
      <Titulo claro maiusculo tamanho={40} y={40} linha={260}>Organograma</Titulo>

      <svg width={1280} height={720} style={{ position: 'absolute', left: 0, top: 0 }}>
        <defs>
          <marker id="org-seta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill={LINHA_ESCURO} />
          </marker>
        </defs>
        {/* Tronco: Presidente → barra da diretoria */}
        <path d={`M${TRONCO} ${Y_PRES + H_PRES} V${Y_BARRA_DIR}`} style={linha} />
        {/* Assessoria do Presidente (à esquerda) */}
        <path d={`M135 ${Y_BARRA_ASSES} H${TRONCO}`} style={linha} />
        {ASSES_ESQ.map(([, , x]) => <path key={x} d={`M${x} ${Y_BARRA_ASSES} V${Y_ASSES - 2}`} style={linha} {...seta} />)}
        {/* Inteligência de Negócios (à direita) → Assistente */}
        <path d={`M${TRONCO} ${Y_BARRA_ASSES} H800 V${Y_ASSES - 2}`} style={linha} {...seta} />
        <path d={`M900 ${Y_ASSES + H_ASSES / 2} H933`} style={linha} {...seta} />
        {/* Diretoria */}
        <path d={`M${COL_DIR[0]} ${Y_BARRA_DIR} H${COL_DIR[2]}`} style={linha} />
        {COL_DIR.map(x => <path key={x} d={`M${x} ${Y_BARRA_DIR} V${Y_DIR - 2}`} style={linha} {...seta} />)}
        {/* Diretor Financeiro → Gerente Financeiro */}
        <path d={`M${COL_DIR[0]} ${Y_DIR + H_DIR} V410`} style={linha} {...seta} />
        {/* Tronco continua → empresas */}
        <path d={`M${TRONCO} ${Y_DIR + H_DIR} V${Y_BARRA_EMP} M${COL_DIR[0]} ${Y_BARRA_EMP} H${COL_DIR[2]}`} style={linha} />
        {COL_DIR.map(x => <path key={x} d={`M${x} ${Y_BARRA_EMP} V${Y_EMP - 2}`} style={linha} {...seta} />)}
      </svg>

      {/* Presidência */}
      <CaixaOrg x={TRONCO - 115} y={Y_PRES} w={230} h={H_PRES} tipo="destaque" nome="EVALDO" cargo="Presidente" />

      {/* Assessoria do Presidente */}
      {ASSES_ESQ.map(([nome, cargo, x]) => (
        <CaixaOrg key={nome} x={x - 92} y={Y_ASSES} w={184} h={H_ASSES} nome={nome} cargo={cargo} />
      ))}
      <CaixaOrg x={700} y={Y_ASSES} w={200} h={H_ASSES} tipo="apresentador" nome="HILDEMAR" cargo="Inteligência de Negócios" />
      <CaixaOrg x={935} y={Y_ASSES} w={180} h={H_ASSES} nome="LOHANA" cargo="Assistente Adm" />

      {/* Diretoria */}
      <CaixaOrg x={COL_DIR[0] - 120} y={Y_DIR} w={240} h={H_DIR} tipo="diretoria" nome="YURI" cargo="Diretor Financeiro" />
      <CaixaOrg x={COL_DIR[1] - 120} y={Y_DIR} w={240} h={H_DIR} tipo="diretoria" nome="ALBANY" cargo="Diretora de ADM e RH" />
      <CaixaOrg x={COL_DIR[2] - 120} y={Y_DIR} w={240} h={H_DIR} tipo="diretoria" nome="URIÁ" cargo="Diretor Comercial e Marketing" />
      <CaixaOrg x={COL_DIR[0] - 105} y={412} w={210} h={50} nome="FERNANDA" cargo="Gerente Financeiro" />

      {/* Empresas */}
      <CaixaOrg x={COL_DIR[0] - 110} y={Y_EMP} w={220} h={52} marca="#FF3B30" nome="Caiobá Motos" />
      <CaixaOrg x={COL_DIR[1] - 110} y={Y_EMP} w={220} h={52} marca="#A78BDA" nome="Caiobá Trucks" />
      <CaixaOrg x={COL_DIR[2] - 110} y={Y_EMP} w={220} h={52} marca="#E08A4F" nome="Outras Caiobá" />

      {/* Organograma completo no Bizneo — mesmo estilo dos botões de redes do slide Atribuições
          (abre em outra aba; o clique não passa o slide) */}
      <style>{'@keyframes orgBizneoPulso{0%,100%{box-shadow:0 0 0 0 rgba(240,207,160,.55)}50%{box-shadow:0 0 0 10px rgba(240,207,160,0)}}'}</style>
      <a
        href={LINK_ORGANOGRAMA_BIZNEO}
        target="_blank"
        rel="noopener noreferrer"
        onClick={e => e.stopPropagation()}
        style={{ position: 'absolute', left: 900, top: 44, width: 320, display: 'flex', alignItems: 'center', gap: 12, padding: '9px 16px 9px 9px', borderRadius: 999, background: 'rgba(255,255,255,.08)', border: '1px solid rgba(240,207,160,.45)', color: '#fff', textDecoration: 'none', cursor: 'pointer', boxSizing: 'border-box', animation: 'orgBizneoPulso 2.4s ease-in-out infinite' }}
      >
        <span style={{ width: 40, height: 40, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <img src={logoBizneo} alt="Bizneo" style={{ width: 30, height: 30, display: 'block' }} />
        </span>
        <span style={{ flex: 1, lineHeight: 1.2, fontFamily: FONTE_TITULO }}>
          <span style={{ display: 'block', fontWeight: 700, fontSize: 16 }}>Organograma completo</span>
          <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: COR.bege }}>Abrir no Bizneo</span>
        </span>
        <ExternalLink size={17} color={COR.bege} />
      </a>
    </Slide>
  )
}

const LINK_ORGANOGRAMA_BIZNEO = 'https://grupocaioba.bizneohr.com/people/chart?taxonomy_id=15599025'

// ─── Organização da empresa: Hildemar — atribuições e foco ──────────────────
// Ícones desenhados em SVG (traço branco + detalhe bege), inspirados na arte original.
function IconeSvg({ children, tamanho = 76 }) {
  return (
    <svg viewBox="0 0 64 64" width={tamanho} height={tamanho} fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  )
}
const B = COR.bege

const IcoMira = ({ tamanho }) => (
  <IconeSvg tamanho={tamanho}>
    <path d="M6 18v-8a4 4 0 0 1 4-4h8M46 6h8a4 4 0 0 1 4 4v8M58 46v8a4 4 0 0 1-4 4h-8M18 58h-8a4 4 0 0 1-4-4v-8" />
    <circle cx="32" cy="32" r="11" />
    <path d="M32 15v9M32 40v9M15 32h9M40 32h9" />
    <circle cx="32" cy="32" r="2.6" fill={B} stroke={B} />
  </IconeSvg>
)

const IcoAlvo = ({ tamanho }) => (
  <IconeSvg tamanho={tamanho}>
    <circle cx="29" cy="35" r="23" />
    <circle cx="29" cy="35" r="15" />
    <circle cx="29" cy="35" r="7" fill="rgba(255,255,255,.12)" />
    <path d="M29 35L53 11" stroke={B} strokeWidth={2.8} />
    <path d="M48 6v10h10M53 3v8h8" stroke={B} />
  </IconeSvg>
)

// Engrenagem: círculo + dentes radiais (gerados por ângulo)
function Engrenagem({ cx, cy, r, dentes, dente, espessura, cor = '#fff', furo }) {
  const d = Array.from({ length: dentes }, (_, i) => {
    const a = (i / dentes) * Math.PI * 2
    const x1 = cx + Math.cos(a) * r, y1 = cy + Math.sin(a) * r
    const x2 = cx + Math.cos(a) * (r + dente), y2 = cy + Math.sin(a) * (r + dente)
    return `M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}`
  }).join('')
  return (
    <g stroke={cor}>
      <circle cx={cx} cy={cy} r={r} />
      <path d={d} strokeWidth={espessura} strokeLinecap="butt" />
      <circle cx={cx} cy={cy} r={furo} />
    </g>
  )
}

// Automação de processos: engrenagens + setas de ciclo contínuo
const IcoAutomacao = ({ tamanho }) => (
  <IconeSvg tamanho={tamanho}>
    <Engrenagem cx={25} cy={30} r={11} dentes={8} dente={5} espessura={5} furo={4} />
    <Engrenagem cx={45} cy={45} r={6.5} dentes={7} dente={3.5} espessura={3.6} furo={2.2} cor={B} />
    {/* setas de ciclo */}
    <path d="M38 6a26 26 0 0 1 20 16" stroke={B} strokeWidth={2.6} />
    <path d="M59 14l-1 8-8-2" stroke={B} strokeWidth={2.6} />
    <path d="M26 60A26 26 0 0 1 5 46" stroke={B} strokeWidth={2.6} />
    <path d="M4 54l1-8 8 1" stroke={B} strokeWidth={2.6} />
  </IconeSvg>
)

// Digitalização de processos: documento de papel → seta → tela com fluxo digital
const IcoDigitalizacao = ({ tamanho }) => (
  <IconeSvg tamanho={tamanho}>
    {/* papel */}
    <path d="M4 8h14l6 6v24H4z" />
    <path d="M18 8v6h6M8 20h12M8 26h12M8 32h8" />
    {/* seta */}
    <path d="M27 24h9" stroke={B} strokeWidth={2.8} />
    <path d="M32 19l5 5-5 5" stroke={B} strokeWidth={2.8} />
    {/* tela */}
    <rect x="39" y="10" width="22" height="28" rx="2.5" />
    <path d="M46 44h8M50 38v6" />
    {/* fluxo digital dentro da tela */}
    <circle cx="45" cy="18" r="2" fill={B} stroke={B} />
    <circle cx="55" cy="24" r="2" fill={B} stroke={B} />
    <circle cx="45" cy="30" r="2" fill={B} stroke={B} />
    <path d="M47 18h4a2 2 0 0 1 2 2v2M53 26v2a2 2 0 0 1-2 2h-4" stroke={B} strokeWidth={1.8} />
    {/* base: etapas do processo */}
    <path d="M10 52h44" />
    <circle cx="10" cy="52" r="3" fill="rgba(255,255,255,.15)" />
    <circle cx="32" cy="52" r="3" fill="rgba(255,255,255,.15)" />
    <circle cx="54" cy="52" r="3" fill={B} stroke={B} />
  </IconeSvg>
)

// Gestão de projetos: quadro de cronograma (Gantt) com marco de entrega
const IcoProjetos = ({ tamanho }) => (
  <IconeSvg tamanho={tamanho}>
    <rect x="5" y="8" width="54" height="48" rx="4" />
    <path d="M5 18h54M16 8v-4M48 8v-4" />
    <rect x="11" y="24" width="20" height="6" rx="2" fill="rgba(255,255,255,.18)" />
    <rect x="21" y="34" width="22" height="6" rx="2" fill={B} stroke={B} />
    <rect x="31" y="44" width="16" height="6" rx="2" fill="rgba(255,255,255,.18)" />
    <path d="M53 41l3.5 3.5L53 48l-3.5-3.5z" fill={B} stroke={B} />
  </IconeSvg>
)

const ATRIBUICOES = [
  { Icone: IcoMira, texto: 'Suporte à direção da empresa' },
  { Icone: IcoAlvo, texto: 'Desenvolvimento de dashboards' },
  { Icone: IcoDigitalizacao, texto: 'Digitalização de processos' },
  { Icone: IcoAutomacao, texto: 'Automação de processos' },
  { Icone: IcoProjetos, texto: 'Gestão de projetos' },
]

// Redes do Hildemar no cartão de perfil
const REDES_HILDEMAR = [
  { Icone: Linkedin, rotulo: 'LinkedIn', usuario: 'hildemarlima', url: 'https://www.linkedin.com/in/hildemarlima/', cor: '#0A66C2' },
  { Icone: Instagram, rotulo: 'Instagram', usuario: '@limainteligenciadenegocios', url: 'https://www.instagram.com/limainteligenciadenegocios', cor: 'linear-gradient(45deg, #F58529, #DD2A7B 50%, #8134AF)' },
]

// Layout em três painéis: perfil (esquerda) · atribuições (centro) · foco (direita).
function Atribuicoes() {
  const vidro = VIDRO
  const impar = ATRIBUICOES.length % 2 === 1
  return (
    <Slide fundo={FUNDO_ESCURO}>
      {/* fundo escuro com brilho suave azul-petróleo e bege */}
      <FundoEscuro />

      <Titulo claro maiusculo tamanho={40} y={40} linha={260}>Atribuições</Titulo>

      {/* Perfil */}
      <div style={{ ...vidro, position: 'absolute', left: 96, top: 150, width: 290, height: 480, padding: '36px 14px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <div style={{ width: 150, height: 150, borderRadius: '50%', padding: 6, background: `conic-gradient(${COR.bege}, ${COR.petroleo}, ${COR.bege})` }}>
          <div style={{ width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', background: '#0E4F5A' }}>
            <img src={fotoHildemar} alt="Hildemar" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', transform: 'scale(1.06)' }} />
          </div>
        </div>
        <div style={{ marginTop: 26, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 34 }}>Hildemar</div>
        <div style={{ marginTop: 22, width: 70, height: 3, background: COR.bege, opacity: 0.7 }} />
        {/* Redes sociais (abrem em outra aba; o clique não passa o slide) */}
        <div style={{ marginTop: 26, display: 'flex', flexDirection: 'column', gap: 12, width: '100%' }}>
          {REDES_HILDEMAR.map(({ Icone, rotulo, usuario, url, cor }) => (
            <a
              key={url}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px 9px 9px', borderRadius: 999, background: 'rgba(255,255,255,.08)', border: '1px solid rgba(240,207,160,.3)', color: '#fff', textDecoration: 'none', fontSize: 13.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}
            >
              <span style={{ width: 32, height: 32, borderRadius: '50%', background: cor, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icone size={17} color="#fff" />
              </span>
              <span style={{ flex: 1, minWidth: 0, textAlign: 'left', lineHeight: 1.2 }}>
                <span style={{ display: 'block', fontSize: 14 }}>{rotulo}</span>
                <span style={{ display: 'block', fontSize: 11.5, fontWeight: 500, color: 'rgba(255,255,255,.65)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{usuario}</span>
              </span>
              <ExternalLink size={15} color={COR.bege} />
            </a>
          ))}
        </div>
      </div>

      {/* Atribuições */}
      <div style={{ position: 'absolute', left: 416, top: 150, width: 480, display: 'grid', gridTemplateColumns: '1fr 1fr', gridAutoRows: 145, gap: 22 }}>
        {ATRIBUICOES.map(({ Icone, texto }, i) => (
          <div key={texto} style={{ ...vidro, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '10px 14px', gridColumn: impar && i === ATRIBUICOES.length - 1 ? '1 / span 2' : undefined }}>
            <Icone tamanho={58} />
            <div style={{ marginTop: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 17, lineHeight: 1.25 }}>{texto}</div>
          </div>
        ))}
      </div>

      {/* Foco */}
      <div style={{ position: 'absolute', left: 926, top: 150, width: 294, height: 480, borderRadius: 16, overflow: 'hidden', background: DESTAQUE.background, border: DESTAQUE.border, boxShadow: '0 14px 34px rgba(0,0,0,.35)' }}>
        {/* alvo concêntrico decorativo */}
        <svg width={294} height={480} style={{ position: 'absolute', left: 0, top: 0 }}>
          {[150, 115, 80, 45].map((r, i) => <circle key={r} cx={230} cy={420} r={r} fill="none" stroke={COR.bege} strokeOpacity={0.1 + i * 0.07} strokeWidth={2} />)}
          <circle cx={230} cy={420} r={14} fill={COR.bege} fillOpacity={0.5} />
        </svg>
        <div style={{ position: 'relative', padding: '38px 30px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 22, textTransform: 'uppercase', letterSpacing: 2 }}>
            <Pin size={22} color="#E2445C" fill="#E2445C" /> Foco
          </div>
          <div style={{ marginTop: 18, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 26, lineHeight: 1.25 }}>
            Inteligência de Negócios
          </div>
          <div style={{ margin: '14px 0', color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 30 }}>&amp;</div>
          <div style={{ color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 26, lineHeight: 1.25 }}>
            Desenvolvimento da concessionária
          </div>
        </div>
      </div>
    </Slide>
  )
}

// ═══ Slides 4 em diante: fundo da fachada + padrão das Atribuições ══════════
// (título branco 40px com traço bege, texto claro, cartões de vidro, destaques azul-petróleo)
const TXT = 'rgba(255,255,255,.88)'
const TXT_SUAVE = 'rgba(255,255,255,.7)'
// Sobre a foto da fachada o vidro precisa ser mais denso para o texto ler bem
const VIDRO_F = { ...VIDRO, background: 'rgba(14,22,27,.62)', backdropFilter: 'blur(6px)' }

function SlideFachada({ titulo, linha = 260, semLogo = false, children }) {
  return (
    <Slide fundo={FUNDO_ESCURO} style={{ color: TXT }}>
      <FundoFachada semLogo={semLogo} />
      {titulo && <Titulo claro maiusculo tamanho={40} y={40} linha={linha}>{titulo}</Titulo>}
      {children}
    </Slide>
  )
}

// Cartão de vidro posicionado
function Cartao({ x, y, w, h, children, style, destaque }) {
  return (
    <div style={{ ...(destaque ? { ...DESTAQUE, borderRadius: 16 } : VIDRO_F), position: 'absolute', left: x, top: y, width: w, height: h, padding: '22px 26px', ...style }}>
      {children}
    </div>
  )
}

// Foto em cartão arredondado. branco = imagem com fundo branco (logo/produto) → cartão branco com respiro.
function CartaoFoto({ src, x, y, w, h, branco = false, posicao = 'center' }) {
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: 16, overflow: 'hidden', background: branco ? '#fff' : '#0E181E', border: '1px solid rgba(240,207,160,.3)', boxShadow: '0 12px 28px rgba(0,0,0,.35)', boxSizing: 'border-box', padding: branco ? 18 : 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <img src={src} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: branco ? 'contain' : 'cover', objectPosition: posicao, display: 'block' }} />
    </div>
  )
}

// Link externo clicável (abre em outra aba; o clique não passa o slide)
function LinkExterno({ href, children, style }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
      style={{ color: COR.bege, fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', ...style }}>
      {children} <ExternalLink size={14} />
    </a>
  )
}

const P = (mb = 12) => ({ margin: `0 0 ${mb}px` })
const SUBTITULO = { fontFamily: FONTE_TITULO, fontWeight: 700, color: '#fff', fontSize: 19, marginBottom: 8 }

// ─── 4. Sobre o Grupo Caiobá (conteúdo do "Quem somos" do site) ──────────────
const LINHA_DO_TEMPO = [
  { ano: '1984', titulo: 'O início da jornada', texto: 'Auto Moto — primeiros passos com seminovas em Campo Grande/MS.' },
  { ano: '1997', titulo: 'Primeira Honda em Campo Grande', texto: 'Concessionária oficial Honda 2W no Mato Grosso do Sul.' },
  { ano: '2005–2006', titulo: 'Expansão para São Paulo', texto: 'Abertura das unidades em Olímpia e Barretos/SP.' },
  { ano: '2013', titulo: 'Entrada no segmento DAF', texto: 'Nasce a Caiobá Trucks, concessionária DAF Caminhões em Campo Grande/MS.' },
  { ano: 'Hoje', titulo: '~13 pontos · 2 marcas · +210 pessoas', texto: 'Grupo consolidado em MS e SP, com as operações Honda e DAF.', atual: true },
]

const QUEM_SOMOS_SITES = [
  { nome: 'Caiobá Trucks', url: 'https://caiobatrucks.com.br/quem-somos', logo: logoMarcaDaf },
  { nome: 'Caiobá Motos', url: 'https://caiobahonda.com.br/quem-somos/', logo: logoMarcaHonda },
]

function Sobre() {
  const numeros = [['~13', 'pontos'], ['2', 'marcas · Honda e DAF'], ['+210', 'pessoas']]
  return (
    <SlideFachada titulo="Sobre o Grupo Caiobá" linha={330}>
      {/* Quem somos */}
      <Cartao x={96} y={140} w={520} h={360} style={{ padding: '32px 34px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 15, letterSpacing: 4 }}>
          <span style={{ width: 34, height: 3, background: COR.bege }} /> QUEM SOMOS
        </div>
        <div style={{ marginTop: 12, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 40, lineHeight: 1.05, color: '#fff' }}>
          Uma história<br /><span style={{ color: COR.bege }}>de movimento</span>
        </div>
        <p style={{ margin: '16px 0 0', fontSize: 16, lineHeight: 1.55, color: TXT }}>
          Um grupo familiar com mais de quatro décadas de história e gestão profissional — presença consolidada em dois estados, conectando a mobilidade das pessoas à logística que move a economia.
        </p>
        {/* Nossa história completa nos sites (abrem em outra aba; o clique não passa o slide) */}
        <div style={{ marginTop: 18, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {QUEM_SOMOS_SITES.map(({ nome, url, logo }) => (
            <a key={url} href={url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px 8px 12px', borderRadius: 999, background: '#fff', border: '1px solid rgba(217,169,61,.6)', boxShadow: '0 6px 16px rgba(0,0,0,.3)', color: '#16171A', textDecoration: 'none', cursor: 'pointer' }}>
              <span style={{ width: 40, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <img src={logo} alt="" style={{ display: 'block', maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
              </span>
              <span style={{ flex: 1, lineHeight: 1.15 }}>
                <span style={{ display: 'block', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 14 }}>{nome}</span>
                <span style={{ display: 'block', fontSize: 11.5, color: '#2B7BC0', fontWeight: 600 }}>Quem somos</span>
              </span>
              <ExternalLink size={14} color="#2B7BC0" />
            </a>
          ))}
        </div>
      </Cartao>
      <div style={{ position: 'absolute', left: 96, top: 520, width: 520, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
        {numeros.map(([n, r]) => (
          <div key={r} style={{ ...VIDRO_F, padding: '16px 10px', textAlign: 'center', height: 120, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 34, color: COR.bege, lineHeight: 1 }}>{n}</div>
            <div style={{ fontSize: 13.5, color: TXT_SUAVE, marginTop: 8, lineHeight: 1.3 }}>{r}</div>
          </div>
        ))}
      </div>

      {/* Linha do tempo */}
      <Cartao x={646} y={140} w={574} h={500} style={{ padding: '26px 30px 26px 26px' }}>
        <div style={{ position: 'relative', height: '100%' }}>
          {/* trilho vertical que liga os marcos */}
          <div style={{ position: 'absolute', left: 10, top: 14, bottom: 30, width: 2, background: `linear-gradient(180deg, rgba(217,169,61,.35), ${COR.bege})` }} />
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%' }}>
            {LINHA_DO_TEMPO.map(m => (
              <div key={m.ano} style={{ display: 'flex', gap: 20, position: 'relative' }}>
                <span style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, marginTop: 4, boxSizing: 'border-box', border: `2.5px solid ${COR.bege}`, background: m.atual ? COR.bege : '#16171A', boxShadow: m.atual ? '0 0 0 5px rgba(217,169,61,.22)' : 'none', position: 'relative', zIndex: 1 }} />
                <div style={{ lineHeight: 1.35 }}>
                  <div style={{ fontFamily: FONTE_TITULO, fontWeight: 700, fontStyle: 'italic', fontSize: 22, color: COR.bege }}>{m.ano}</div>
                  <div style={{ fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 17, color: '#fff' }}>{m.titulo}</div>
                  <div style={{ fontSize: 14, color: TXT_SUAVE }}>{m.texto}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Cartao>
    </SlideFachada>
  )
}

// ─── Capa de seção: Agendamento de Serviços ─────────────────────────────────
function CapaAgendamento() {
  return (
    <SlideFachada semLogo>
      <div style={{ ...DESTAQUE, position: 'absolute', left: 190, top: 130, width: 900, height: 460, borderRadius: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <div style={{ width: 104, height: 104, borderRadius: '50%', background: 'rgba(255,255,255,.12)', border: `2px solid ${COR.bege}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <CalendarCheck size={52} color="#fff" strokeWidth={1.6} />
        </div>
        <div style={{ marginTop: 26, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 16, letterSpacing: 5 }}>PÓS-VENDAS</div>
        <div style={{ marginTop: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 48, lineHeight: 1.05, letterSpacing: 1 }}>AGENDAMENTO DE SERVIÇOS</div>
        <div style={{ marginTop: 20, width: 140, height: 4, background: COR.bege }} />
        <LogoCaiobaCentro width={150} marginTop={30} />
      </div>
    </SlideFachada>
  )
}

// ─── Capa de seção: Auditoria de Ordens de Serviço em Aberto ────────────────
function CapaAuditoriaOS() {
  return (
    <SlideFachada semLogo>
      <div style={{ ...DESTAQUE, position: 'absolute', left: 190, top: 130, width: 900, height: 460, borderRadius: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <div style={{ width: 104, height: 104, borderRadius: '50%', background: 'rgba(255,255,255,.12)', border: `2px solid ${COR.bege}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <FileSearch size={50} color="#fff" strokeWidth={1.6} />
        </div>
        <div style={{ marginTop: 26, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 16, letterSpacing: 5 }}>PÓS-VENDAS</div>
        <div style={{ marginTop: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 44, lineHeight: 1.1, letterSpacing: 1 }}>AUDITORIA DE ORDENS<br />DE SERVIÇO EM ABERTO</div>
        <div style={{ marginTop: 20, width: 140, height: 4, background: COR.bege }} />
        <LogoCaiobaCentro width={150} marginTop={30} />
      </div>
    </SlideFachada>
  )
}

// ─── Capa de seção: Contas a Receber HONDA ──────────────────────────────────
function CapaContasReceberHonda() {
  return (
    <SlideFachada semLogo>
      <div style={{ ...DESTAQUE, position: 'absolute', left: 190, top: 130, width: 900, height: 460, borderRadius: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <div style={{ width: 104, height: 104, borderRadius: '50%', background: 'rgba(255,255,255,.12)', border: `2px solid ${COR.bege}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Wallet size={52} color="#fff" strokeWidth={1.6} />
        </div>
        <div style={{ marginTop: 26, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 16, letterSpacing: 5 }}>PÓS-VENDAS</div>
        <div style={{ marginTop: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 48, lineHeight: 1.05, letterSpacing: 1 }}>CONTAS A RECEBER HONDA</div>
        <div style={{ marginTop: 20, width: 140, height: 4, background: COR.bege }} />
        <LogoCaiobaCentro width={150} marginTop={30} />
      </div>
    </SlideFachada>
  )
}

// Slide padrão da seção: tela à esquerda (moldura de largura fixa, altura da imagem) e texto à direita
function SlideTelaTexto({ titulo, imagem, alt, pergunta, subtitulo, rotulo, itens }) {
  return (
    <SlideFachada titulo={titulo} linha={300}>
      <div style={{ position: 'absolute', left: 90, top: 214, width: 600, boxSizing: 'border-box', padding: 6, background: '#fff', borderRadius: 14, boxShadow: '0 18px 40px rgba(0,0,0,.45)', border: `2px solid ${COR.bege}` }}>
        <div style={{ borderRadius: 9, overflow: 'hidden' }}>
          <img src={imagem} alt={alt} style={{ display: 'block', width: '100%', height: 'auto' }} />
        </div>
      </div>
      <div style={{ position: 'absolute', left: 750, top: 222, width: 450 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
          <Check size={32} color={COR.bege} strokeWidth={2.6} /> {pergunta}
        </div>
        <div style={{ marginTop: 18, width: 90, height: 3, background: COR.bege }} />
        {subtitulo && <div style={{ marginTop: 12, color: TXT_SUAVE, fontSize: 15, fontStyle: 'italic', lineHeight: 1.35 }}>{subtitulo}</div>}
        {rotulo && <div style={{ marginTop: 18, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 24 }}>{rotulo}</div>}
        {itens.map(t => (
          <div key={t} style={{ marginTop: 18, display: 'flex', alignItems: 'flex-start', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontStyle: 'italic', fontSize: 22, lineHeight: 1.35 }}>
            <span style={{ fontStyle: 'normal', fontSize: 17, marginTop: 4 }}>❖</span>
            <span>{t}</span>
          </div>
        ))}
      </div>
    </SlideFachada>
  )
}

// ─── Contas a Receber Honda: o que é ────────────────────────────────────────
function ContasReceberOQueE() {
  return (
    <SlideTelaTexto titulo="Contas a Receber HONDA" imagem={contasReceberResumo} alt="Resumo do Contas a Receber Honda" pergunta="KPIs" subtitulo="Key Performance Indicators, ou Indicadores-Chave de Desempenho" itens={[
      'Garantias com pendências',
      'Revisões gratuitas com pendências',
      'Seguradoras com pendências',
    ]} />
  )
}

// ─── Contas a Receber Honda: como funciona ──────────────────────────────────
function ContasReceberComoFunciona() {
  const laranja = '#D2691E'
  const cartoes = [
    [Wallet, 'Controlar Recebimentos', 'Acompanhar o recebimento dos processos junto à Honda.', COR.petroleo],
    [Send, 'Controlar Envios', 'Controlar o envio de processos e notas fiscais para pagamento.', laranja],
  ]
  return (
    <SlideFachada titulo="Contas a Receber HONDA" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 116, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Para que serve?
      </div>
      <div style={{ position: 'absolute', left: 96, top: 168, width: 90, height: 3, background: COR.bege }} />
      <p style={{ position: 'absolute', left: 96, top: 186, width: 1088, margin: 0, color: '#fff', fontSize: 21, lineHeight: 1.5 }}>
        O Contas a Receber HONDA é a ferramenta para acompanhar tudo o que a Honda tem a pagar à concessionária — garantias, revisões gratuitas e seguradoras — do envio do processo até o recebimento.
      </p>
      <div style={{ position: 'absolute', left: 96, top: 330, width: 1088, display: 'flex', justifyContent: 'center', gap: 40 }}>
        {cartoes.map(([Icone, titulo, texto, cor]) => (
          <div key={titulo} style={{ width: 440, height: 190, boxSizing: 'border-box', background: '#fff', borderRadius: 10, borderTop: `6px solid ${cor}`, boxShadow: '0 14px 30px rgba(0,0,0,.35)', padding: '26px 28px', display: 'flex', alignItems: 'flex-start', gap: 22 }}>
            <span style={{ width: 68, height: 68, borderRadius: 16, flexShrink: 0, background: `${cor}1A`, border: `1.5px solid ${cor}55`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icone size={34} color={cor} strokeWidth={1.8} />
            </span>
            <div style={{ lineHeight: 1.35 }}>
              <div style={{ color: cor, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 25 }}>{titulo}</div>
              <div style={{ marginTop: 8, color: '#2B333B', fontSize: 18 }}>{texto}</div>
            </div>
          </div>
        ))}
      </div>
    </SlideFachada>
  )
}

// ─── Contas a Receber Honda: onde acessar ───────────────────────────────────
function ContasReceberCaminho() {
  const passos = ['BI - Dashboard', 'Pós-Vendas', 'Contas a Receber HONDA']
  return (
    <SlideFachada titulo="Contas a Receber HONDA" linha={300}>
      <div style={{ position: 'absolute', left: 90, top: 214, width: 600, boxSizing: 'border-box', padding: 6, background: '#fff', borderRadius: 14, boxShadow: '0 18px 40px rgba(0,0,0,.45)', border: `2px solid ${COR.bege}` }}>
        <div style={{ borderRadius: 9, overflow: 'hidden' }}><img src={caminhoContasReceber} alt="Caminho do Contas a Receber HONDA no menu do Portal" style={{ display: 'block', width: '100%', height: 'auto' }} /></div>
      </div>
      <div style={{ position: 'absolute', left: 750, top: 222, width: 450 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
          <Check size={32} color={COR.bege} strokeWidth={2.6} /> Onde acessar?
        </div>
        <div style={{ marginTop: 18, width: 90, height: 3, background: COR.bege }} />
        <div style={{ marginTop: 26, position: 'relative' }}>
          <div style={{ position: 'absolute', left: 21, top: 30, bottom: 30, width: 2, background: COR.bege, opacity: 0.5 }} />
          {passos.map((p, i) => {
            const ultimo = i === passos.length - 1
            return (
              <div key={p} style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: i ? 22 : 0, position: 'relative' }}>
                <span style={{ width: 44, height: 44, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box', border: `2.5px solid ${COR.bege}`, background: ultimo ? COR.bege : 'rgba(0,0,0,.55)', color: ultimo ? '#111' : COR.bege, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 20 }}>{i + 1}</span>
                <span style={ultimo
                  ? { ...DESTAQUE, padding: '10px 18px', borderRadius: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 22 }
                  : { color: COR.bege, fontFamily: FONTE_TITULO, fontStyle: 'italic', fontSize: 24 }}>{p}</span>
              </div>
            )
          })}
        </div>
      </div>
    </SlideFachada>
  )
}

// ─── Contas a Receber Honda: procedimentos ─────────────────────────────────
function ContasReceberProcedimentos() {
  const passos = [
    [RefreshCw, 'Atualização diária', 'O Contas a Receber HONDA deve ser atualizado diariamente.'],
    [Send, 'Solicitação de baixa', 'Enviar ao setor financeiro a solicitação de baixa dos valores identificados.'],
  ]
  return (
    <SlideFachada titulo="Contas a Receber HONDA" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 150, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Regras
      </div>
      <div style={{ position: 'absolute', left: 96, top: 200, width: 90, height: 3, background: COR.bege }} />
      <div style={{ position: 'absolute', left: 96, top: 250, width: 1088, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 28 }}>
        {passos.map(([Icone, titulo, texto], i) => (
          <div key={titulo} style={{ ...VIDRO_F, padding: '30px 32px', boxSizing: 'border-box', minHeight: 260, position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <span style={{ ...DESTAQUE, width: 64, height: 64, borderRadius: 16, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icone size={30} color="#fff" strokeWidth={1.9} />
              </span>
              <div>
                <div style={{ color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 14, letterSpacing: 3 }}>PASSO {i + 1}</div>
                <div style={{ color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 26, marginTop: 2 }}>{titulo}</div>
              </div>
            </div>
            <div style={{ marginTop: 22, width: 60, height: 3, background: COR.bege }} />
            <p style={{ margin: '20px 0 0', color: TXT, fontSize: 21, lineHeight: 1.5 }}>{texto}</p>
          </div>
        ))}
      </div>
    </SlideFachada>
  )
}

// ─── Contas a Receber Honda: procedimentos (preenchimento) ─────────────────
function ContasReceberPreenchimento() {
  const fonte = "'Segoe UI', Montserrat, Arial, sans-serif"
  // tabela recortada (colunas preenchidas): 1336 × 192 px, exibida com 1072 px de largura a partir de (104, 204)
  const IMG_H = 192
  const K = 1072 / 1336
  const px = x => 104 + x * K
  const py = y => 204 + y * K
  // balões: posição/largura no slide e ponto da tela para onde apontam (coordenadas da tela original)
  const baloes = [
    { x: 390, y: 410, w: 260, alvo: [711, 85], titulo: 'Status', corpo: 'Selecionar o status do processo.' },
    { x: 680, y: 410, w: 290, alvo: [952, 156], titulo: 'Situação', corpo: <>Descrever <b>como o processo está sendo tratado</b>, com datas e responsáveis.</> },
    { x: 1000, y: 410, w: 200, alvo: [1227, 156], titulo: 'Data de Envio', corpo: <>Informar a <b>data em que o processo foi enviado</b>.</> },
  ]

  return (
    <SlideFachada titulo="Contas a Receber HONDA" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 116, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Procedimentos
      </div>
      <div style={{ position: 'absolute', left: 96, top: 168, width: 90, height: 3, background: COR.bege }} />

      {/* tela do Portal (aba Auditoria) */}
      <div style={{ position: 'absolute', left: 96, top: 196, width: 1088, boxSizing: 'border-box', padding: 6, background: '#fff', borderRadius: 14, boxShadow: '0 18px 40px rgba(0,0,0,.45)', border: `2px solid ${COR.bege}` }}>
        <div style={{ borderRadius: 9, overflow: 'hidden' }}>
          <img src={contasReceberTabela} alt="Contas a Receber HONDA com as colunas preenchidas" style={{ display: 'block', width: '100%', height: 'auto' }} />
        </div>
      </div>
      {/* véu leve para os balões se destacarem */}
      <div style={{ position: 'absolute', left: 104, top: 204, width: 1072, height: IMG_H * K, borderRadius: 9, background: 'rgba(15,23,42,0)' }} />

      {/* ligações balão → ponto da tela */}
      <svg width="1280" height="720" style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
        {baloes.map(b => {
          const [tx, ty] = [px(b.alvo[0]), py(b.alvo[1])]
          const sx = Math.min(Math.max(tx, b.x + 30), b.x + b.w - 30)
          return (
            <g key={b.titulo}>
              <line x1={sx} y1={b.y + 40} x2={tx} y2={ty} stroke="#E0242B" strokeWidth="2.5" strokeDasharray="6 4" />
              <circle cx={tx} cy={ty} r="8" fill="#E0242B" stroke="#fff" strokeWidth="2.5" />
            </g>
          )
        })}
      </svg>

      {/* balões explicativos */}
      {baloes.map(b => (
        <div key={b.titulo} style={{ position: 'absolute', left: b.x, top: b.y, width: b.w, boxSizing: 'border-box', background: '#fff', borderRadius: 10, border: '2px solid #E0242B', boxShadow: '0 12px 26px rgba(15,23,42,.35)', padding: '12px 14px', fontFamily: fonte, color: '#14181C' }}>
          <div style={{ fontWeight: 700, fontSize: 16.5, lineHeight: 1.25, color: COR.petroleoEscuro || COR.petroleo }}>{b.titulo}</div>
          {b.corpo && <div style={{ marginTop: 6, fontSize: 13.5, lineHeight: 1.4 }}>{b.corpo}</div>}
          {b.lista && <ul style={{ margin: '6px 0 0', paddingLeft: 16, fontSize: 13.5, lineHeight: 1.4, listStyleType: 'disc' }}>{b.lista.map(t => <li key={t}>{t}</li>)}</ul>}
        </div>
      ))}
    </SlideFachada>
  )
}

// ─── Auditoria de O.S. em Aberto: o que é ───────────────────────────────────
function AuditoriaOSOQueE() {
  return (
    <SlideFachada titulo="Auditoria de O.S. em Aberto" linha={300}>
      <div style={{ position: 'absolute', left: 90, top: 248, width: 600, boxSizing: 'border-box', padding: 6, background: '#fff', borderRadius: 14, boxShadow: '0 18px 40px rgba(0,0,0,.45)', border: `2px solid ${COR.bege}` }}>
        <div style={{ borderRadius: 9, overflow: 'hidden' }}>
          <img src={telaAuditoriaOS} alt="Tela da Auditoria de O.S. em Aberto" style={{ display: 'block', width: '100%', height: 'auto' }} />
        </div>
      </div>
      <div style={{ position: 'absolute', left: 750, top: 240, width: 450 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
          <Check size={32} color={COR.bege} strokeWidth={2.6} /> KPIs
        </div>
        <div style={{ marginTop: 18, width: 90, height: 3, background: COR.bege }} />
        <div style={{ marginTop: 12, color: TXT_SUAVE, fontSize: 15, fontStyle: 'italic', lineHeight: 1.35 }}>Key Performance Indicators, ou Indicadores-Chave de Desempenho</div>
        {['O.S. sem o veículo na oficina', 'O.S. em aberto com veículo parado há mais de 30 dias na oficina', 'Veículo na oficina sem a ordem de serviço em aberto*'].map(t => (
          <div key={t} style={{ marginTop: 20, display: 'flex', alignItems: 'flex-start', gap: 14, color: COR.bege, fontFamily: FONTE_TITULO, fontStyle: 'italic', fontSize: 21, lineHeight: 1.35 }}>
            <Check size={24} color={COR.bege} strokeWidth={2.6} style={{ flexShrink: 0, marginTop: 4 }} />
            <span>{t}</span>
          </div>
        ))}
      </div>
    </SlideFachada>
  )
}

// ─── Auditoria de O.S. em Aberto: para que serve ────────────────────────────
function AuditoriaOSParaQueServe() {
  const laranja = '#D2691E'
  const cartoes = [
    [Workflow, 'Validar Fluxo', 'Garantir a adesão total ao processo de trabalho.', COR.petroleo],
    [Cog, 'Melhorar Processo', 'Identificar gargalos operacionais em tempo real.', laranja],
    [ShieldCheck, 'Segurança', 'Proteger a operação contra inconformidades fiscais e físicas.', COR.petroleo],
    [Radar, 'Previsibilidade', 'Manter o controle exato do pátio e da oficina.', laranja],
    [TrendingUp, 'Eficiência', 'Aumentar a produtividade do time de Pós-Venda.', COR.petroleo],
  ]
  const Cartao5 = ([Icone, titulo, texto, cor]) => (
    <div key={titulo} style={{ width: 340, height: 150, boxSizing: 'border-box', background: '#fff', borderRadius: 10, borderTop: `6px solid ${cor}`, boxShadow: '0 14px 30px rgba(0,0,0,.35)', padding: '20px 22px', display: 'flex', alignItems: 'flex-start', gap: 18 }}>
      <span style={{ width: 58, height: 58, borderRadius: 14, flexShrink: 0, background: `${cor}1A`, border: `1.5px solid ${cor}55`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icone size={30} color={cor} strokeWidth={1.8} />
      </span>
      <div style={{ lineHeight: 1.35 }}>
        <div style={{ color: cor, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 22 }}>{titulo}</div>
        <div style={{ marginTop: 6, color: '#2B333B', fontSize: 15.5 }}>{texto}</div>
      </div>
    </div>
  )
  return (
    <SlideFachada titulo="Auditoria de O.S. em Aberto" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 116, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Para que serve?
      </div>
      <div style={{ position: 'absolute', left: 96, top: 168, width: 90, height: 3, background: COR.bege }} />
      <p style={{ position: 'absolute', left: 96, top: 186, width: 1088, margin: 0, color: '#fff', fontSize: 21, lineHeight: 1.5 }}>
        A auditoria rigorosa de Ordens de Serviço (O.S.) em aberto não é apenas um procedimento de conformidade; é a ferramenta central para garantir que nossa oficina opere com a máxima performance, segurança e rentabilidade.
      </p>
      <div style={{ position: 'absolute', left: 96, top: 314, width: 1088, display: 'flex', justifyContent: 'space-between' }}>
        {cartoes.slice(0, 3).map(Cartao5)}
      </div>
      <div style={{ position: 'absolute', left: 96, top: 488, width: 1088, display: 'flex', justifyContent: 'center', gap: 34 }}>
        {cartoes.slice(3).map(Cartao5)}
      </div>
    </SlideFachada>
  )
}

// ─── Auditoria de O.S. em Aberto: os 5 pilares inegociáveis da oficina ─────
function AuditoriaOSPilares() {
  const laranja = '#F2A31B'
  const pilares = [
    [ClipboardCheck, 'Abertura de O.S.', 'Todo veículo que entrar na oficina deve ter a O.S. aberta imediatamente.'],
    [Banknote, 'Faturamento', 'Assim que o veículo sair da oficina, a O.S. deve ser faturada imediatamente.'],
    [FileBadge, 'Notas Fiscais', 'Zero tolerância para notas paradas no caixa ou com erro de validação.'],
    [Clock, 'Prazos de Permanência', 'Limite de 30 dias na oficina. Após este prazo, exige acompanhamento gerencial com metas.'],
    [ShieldCheck, 'Garantias', 'Processos de veículos entregues vão imediatamente ao setor de garantia.'],
  ]
  return (
    <SlideFachada titulo="Auditoria de O.S. em Aberto" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 116, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Regras
      </div>
      <div style={{ position: 'absolute', left: 96, top: 168, width: 90, height: 3, background: COR.bege }} />
      <div style={{ position: 'absolute', left: 96, top: 196, width: 1088, height: 430, display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 18 }}>
        {pilares.map(([Icone, titulo, texto], i) => {
          const claro = i % 2 === 1
          const fundo = claro ? laranja : COR.petroleo
          const cor = claro ? '#14181C' : '#fff'
          return (
            <div key={titulo} style={{ background: fundo, borderRadius: 10, overflow: 'hidden', boxShadow: '0 16px 34px rgba(0,0,0,.4)', display: 'flex', flexDirection: 'column' }}>
              <div style={{ height: 132, background: 'rgba(0,0,0,.16)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 16 }}>
                <span style={{ color: cor, fontFamily: FONTE_TITULO, fontWeight: 800, fontSize: 84, lineHeight: 1 }}>{i + 1}</span>
                <Icone size={60} color={cor} strokeWidth={1.4} />
              </div>
              <div style={{ padding: '22px 18px 20px', color: cor }}>
                <div style={{ fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 22, lineHeight: 1.2, minHeight: 54 }}>{titulo}</div>
                <div style={{ marginTop: 16, fontSize: 17.5, lineHeight: 1.45, opacity: 0.95 }}>{texto}</div>
              </div>
            </div>
          )
        })}
      </div>
    </SlideFachada>
  )
}

// ─── Auditoria de O.S. em Aberto: onde acessar ──────────────────────────────
function AuditoriaOSCaminho() {
  const passos = ['BI - Dashboard', 'Pós-Vendas', 'Auditoria O.S. Aberta']
  return (
    <SlideFachada titulo="Auditoria de O.S. em Aberto" linha={300}>
      <div style={{ position: 'absolute', left: 90, top: 214, width: 600, boxSizing: 'border-box', padding: 6, background: '#fff', borderRadius: 14, boxShadow: '0 18px 40px rgba(0,0,0,.45)', border: `2px solid ${COR.bege}` }}>
        <div style={{ borderRadius: 9, overflow: 'hidden' }}>
          <img src={caminhoAuditoriaOS} alt="Caminho da Auditoria O.S. Aberta no menu do sistema" style={{ display: 'block', width: '100%', height: 'auto' }} />
        </div>
      </div>
      <div style={{ position: 'absolute', left: 750, top: 222, width: 450 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
          <Check size={32} color={COR.bege} strokeWidth={2.6} /> Onde acessar?
        </div>
        <div style={{ marginTop: 18, width: 90, height: 3, background: COR.bege }} />
        <div style={{ marginTop: 26, position: 'relative' }}>
          {/* trilho ligando os passos */}
          <div style={{ position: 'absolute', left: 21, top: 30, bottom: 30, width: 2, background: COR.bege, opacity: 0.5 }} />
          {passos.map((p, i) => {
            const ultimo = i === passos.length - 1
            return (
              <div key={p} style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: i ? 22 : 0, position: 'relative' }}>
                <span style={{ width: 44, height: 44, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box', border: `2.5px solid ${COR.bege}`, background: ultimo ? COR.bege : 'rgba(0,0,0,.55)', color: ultimo ? '#111' : COR.bege, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 20 }}>{i + 1}</span>
                <span style={ultimo
                  ? { ...DESTAQUE, padding: '10px 18px', borderRadius: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 24 }
                  : { color: COR.bege, fontFamily: FONTE_TITULO, fontStyle: 'italic', fontSize: 24 }}>{p}</span>
              </div>
            )
          })}
        </div>
      </div>
    </SlideFachada>
  )
}

// ─── Auditoria de O.S. em Aberto: fluxograma ────────────────────────────────
// Desenhado em coordenadas próprias (≈ 620×525) e ampliado por FLUXO_K no slide.
const FLUXO_K = 1.1
const FLUXO_COR = {
  branco: { background: '#fff', color: '#14181C' },
  cinza: { background: '#5B6B78', color: '#fff' },
  laranja: { background: '#F2A31B', color: '#14181C' },
  azul: { background: '#1F5FE0', color: '#fff' },
  prazo: { background: '#FFE7A3', color: '#14181C', outline: '2.5px solid #E0242B', outlineOffset: 2 },
}
const FLUXO_CAIXAS = [
  { x: 110, y: 95, t: 'Auditoria Interna\nO.S. Aberta' },
  { x: 270, y: 148, t: 'Objetivo', c: 'cinza', h: 42 },
  { x: 397, y: 102, t: 'O.S. Aberta sem o Veículo na Oficina' },
  { x: 397, y: 149, t: 'O.S. Aberta com Veículos ≥ 30 dias na Oficina', h: 46 },
  { x: 397, y: 201, t: 'Veículos na oficina sem a ordem de serviço em aberto', h: 46 },
  { x: 145, y: 264, t: 'Presencial' },
  { x: 397, y: 264, t: 'Remoto' },
  { x: 145, y: 325, t: 'Conferência física com relatório', c: 'laranja' },
  { x: 270, y: 325, t: 'Depto Inteligência de Negócios' },
  { x: 397, y: 325, t: 'Envio de Fotos', c: 'laranja' },
  { x: 14, y: 406, t: 'Conferência O.S. Aberta x Veículo na Oficina' },
  { x: 140, y: 404, t: 'Relatório disponibilizado informado por e-mail', h: 44 },
  { x: 267, y: 406, t: 'Providenciar Soluções', c: 'laranja' },
  { x: 397, y: 406, t: 'Fechamento da Auditoria\n15 hrs Próx. Dia', c: 'prazo' },
  { x: 526, y: 406, t: 'Auditoria Fechada Reunião Direção da Empresa' },
  { x: 140, y: 482, t: 'Auditoria Fechada Reunião Direção da Empresa', c: 'azul' },
  { x: 270, y: 482, t: 'Resultado', c: 'cinza' },
]
// [pontos, tracejado?, seta?]
const FLUXO_LINHAS = [
  ['69,115 110,115'],
  ['192,115 311,115 311,148'],
  ['352,169 375,169', true, false],
  ['375,122 375,224', true, false],
  ['375,122 397,122', true],
  ['375,172 397,172', true],
  ['375,224 397,224', true],
  ['311,190 311,257'],
  ['284,284 227,284'],
  ['338,284 397,284'],
  ['186,304 186,325'],
  ['438,304 438,325'],
  ['227,345 270,345'],
  ['397,345 352,345'],
  ['311,365 311,386 55,386 55,406'],
  ['96,426 140,426'],
  ['222,426 267,426'],
  ['349,426 397,426'],
  ['479,426 526,426'],
  ['567,446 567,464 181,464 181,482'],
  ['222,502 270,502'],
  ['352,502 402,502'],
  ['311,522 311,568 334,568', true, false],
  ['344,538 336,538 336,598 344,598', true, false],
]
const FLUXO_RESULTADOS = ['Validar Fluxo de Trabalho', 'Melhorar Processo', 'Segurança na operação', 'Previsibilidade da Oficina', 'Produtividade e Eficiência']
const FLUXO_CALENDARIO = {
  unidades: 'Campo Grande & Barretos',
  eventos: [
    ['Quarta', '08:00', 'Emissão do Relatório', '#F2A31B', '#14181C'],
    ['Quarta', '10:00', 'Fechamento do Relatório', '#2F7FD1', '#fff'],
    ['Quinta', '15:00', 'Prazo para responder a auditoria', '#A3171D', '#fff'],
  ],
}
const CAL_ALTURA = 170

// Desenho do fluxograma (620 × 615) — usado no slide e no visualizador ampliado
function FluxoDiagrama({ idSeta }) {
  const fonte = "'Segoe UI', Montserrat, Arial, sans-serif"
  return (
    <>
      <svg width="620" height="615" style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
        <defs>
          <marker id={idSeta} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="#fff" />
          </marker>
        </defs>
        {FLUXO_LINHAS.map(([pts, tracejado, seta = true], i) => (
          <polyline key={i} points={pts} fill="none" stroke="#fff" strokeWidth={1.4} strokeDasharray={tracejado ? '4 3' : undefined} markerEnd={seta ? `url(#${idSeta})` : undefined} />
        ))}
        <circle cx="55" cy="115" r="14" fill="#1E9E3A" stroke="#fff" strokeWidth="1.5" />
        <circle cx="417" cy="502" r="14" fill="#E0242B" stroke="#fff" strokeWidth="1.5" />
        <rect x="292" y="265" width="38" height="38" fill="#fff" transform="rotate(45 311 284)" />
      </svg>
      {FLUXO_CAIXAS.map((b, i) => (
        <div key={i} style={{ ...FLUXO_COR[b.c || 'branco'], position: 'absolute', left: b.x, top: b.y, width: 82, height: b.h || 40, boxSizing: 'border-box', padding: '2px 4px', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', whiteSpace: 'pre-line', fontFamily: fonte, fontWeight: 600, fontSize: 8.3, lineHeight: 1.16, border: '1px solid rgba(0,0,0,.35)', boxShadow: '0 2px 6px rgba(0,0,0,.35)' }}>
          {b.t}
        </div>
      ))}
      <ol style={{ position: 'absolute', left: 352, top: 538, margin: 0, padding: '0 0 0 14px', listStyleType: 'decimal', color: '#fff', fontFamily: fonte, fontWeight: 600, fontSize: 8.8, lineHeight: 1.33 }}>
        {FLUXO_RESULTADOS.map(r => <li key={r}>{r}</li>)}
      </ol>
    </>
  )
}

function AuditoriaOSFluxograma() {
  const fonte = "'Segoe UI', Montserrat, Arial, sans-serif"
  const [zoom, setZoom] = React.useState(false)
  return (
    <SlideFachada titulo="Auditoria de O.S. em Aberto" linha={300}>
      <div style={{ position: 'absolute', left: 744, top: 116, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Fluxograma da Auditoria
      </div>
      <div style={{ position: 'absolute', left: 744, top: 168, width: 90, height: 3, background: COR.bege }} />
      {/* fluxograma — clique abre ampliado, com zoom */}
      <div
        onClick={(e) => { e.stopPropagation(); setZoom(true) }}
        title="Clique para ampliar"
        style={{ position: 'absolute', left: 26, top: 118 - 85 * FLUXO_K, width: 620, height: 615, transform: `scale(${FLUXO_K})`, transformOrigin: '0 0', cursor: 'zoom-in' }}
      >
        <FluxoDiagrama idSeta="fluxo-seta" />
      </div>
      <div
        onClick={(e) => { e.stopPropagation(); setZoom(true) }}
        style={{ position: 'absolute', left: 26, top: 660, display: 'flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 999, background: 'rgba(0,0,0,.55)', border: `1px solid ${COR.bege}`, color: COR.bege, fontSize: 12.5, fontWeight: 600, cursor: 'zoom-in' }}
      >
        <ZoomIn size={14} /> Clique no fluxograma para ampliar
      </div>
      {zoom && (
        <ZoomDiagrama largura={620} altura={615} titulo="Fluxograma da Auditoria de O.S. em Aberto" onFechar={() => setZoom(false)}>
          <div style={{ width: 620, height: 615, position: 'relative', background: '#0B0D10' }}>
            <FluxoDiagrama idSeta="fluxo-seta-zoom" />
          </div>
        </ZoomDiagrama>
      )}

      {/* calendário da auditoria (linha do tempo) */}
      <div style={{ position: 'absolute', left: 744, top: 190, width: 480, height: CAL_ALTURA, boxSizing: 'border-box', borderRadius: 12, background: 'rgba(235,242,250,.95)', boxShadow: '0 12px 30px rgba(0,0,0,.4)', fontFamily: fonte, color: '#14181C', padding: '12px 14px' }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>Manhã: <span style={{ fontWeight: 600 }}>{FLUXO_CALENDARIO.unidades}</span></div>
        <div style={{ position: 'relative', marginTop: 8, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {FLUXO_CALENDARIO.eventos.map(([dia, hora, texto, fundo, cor]) => (
            <div key={texto} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', borderLeft: '1px dashed rgba(20,24,28,.25)', paddingLeft: 8 }}>
              <div style={{ fontSize: 17, fontWeight: 700, color: '#334155' }}>{hora}</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#475569', marginTop: 2 }}>{dia}</div>
              <div style={{ marginTop: 6, width: '100%', minHeight: 62, boxSizing: 'border-box', borderRadius: 8, background: fundo, color: cor, padding: '6px 6px', fontSize: 12.5, fontWeight: 600, lineHeight: 1.2, textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 3px 8px rgba(0,0,0,.22)', gap: 5, flexDirection: texto.startsWith('Prazo') ? 'column' : 'row', outline: texto.startsWith('Prazo') ? `2px solid ${COR.bege}` : 'none', outlineOffset: 2 }}>{texto.startsWith('Prazo') && <Clock size={16} color="#fff" strokeWidth={2.4} />}{texto}</div>
            </div>
          ))}
        </div>
      </div>

      {/* legenda */}
      <div style={{ ...VIDRO_F, position: 'absolute', left: 744, top: 190 + CAL_ALTURA + 18, width: 480, padding: '16px 22px', boxSizing: 'border-box', fontFamily: fonte }}>
        <div style={{ color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 20 }}>Legenda</div>
        {[
          [<span style={{ width: 16, height: 16, background: FLUXO_COR.laranja.background, borderRadius: 3, display: 'block' }} />, 'Responsabilidade do Gestor de Serviços e/ou Pós-Vendas: acompanhar e realizar os procedimentos'],
          [<span style={{ width: 16, height: 16, background: FLUXO_COR.azul.background, borderRadius: 3, display: 'block' }} />, 'Gerente Geral de Pós-Vendas e/ou Diretor de Vendas e Pós-Vendas: apresentar como está a evolução das soluções'],
          [<AlertTriangle size={18} color="#F5C518" strokeWidth={2.2} />, 'Procedimento de auditoria realizado semanalmente, conforme calendário'],
        ].map(([ico, txt], i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginTop: 9, color: 'rgba(255,255,255,.92)', fontSize: 13.5, lineHeight: 1.35 }}>
            <span style={{ flexShrink: 0, marginTop: 2 }}>{ico}</span>
            <span>{txt}</span>
          </div>
        ))}
      </div>
    </SlideFachada>
  )
}

// ─── Auditoria de O.S. em Aberto: preenchimento do relatório ───────────────
function AuditoriaOSPreenchimento() {
  const fonte = "'Segoe UI', Montserrat, Arial, sans-serif"
  // tabela recortada (colunas preenchidas): 1280 × 182 px, exibida com 1072 px de largura a partir de (104, 204)
  const IMG_H = 182
  const K = 1072 / 1280
  const px = x => 104 + x * K
  const py = y => 204 + y * K
  // balões: posição/largura no slide e ponto da tela para onde apontam (coordenadas da tela original)
  const baloes = [
    { x: 112, y: 410, w: 300, alvo: [213, 82], titulo: 'Situação', corpo: <>Selecionar a situação da O.S. em aberto <b>sem o veículo na oficina</b> ou <b>com mais de 30 dias na oficina</b>, representando de forma <b>resumida a situação da pendência</b>.</> },
    { x: 428, y: 410, w: 326, alvo: [765, 150], titulo: 'Descrição da Situação', corpo: <>Deixar claro <b>como a pendência está sendo solucionada</b>:</>, lista: ['Quem está tratando (pessoas e setores).', 'Datas: contato, previsão de entrega e prazos.', 'Nº de processos: Pedido de Compra, Solicitação de Garantia e chamados de suporte.', 'Próximo passo para resolver a pendência.'] },
    { x: 986, y: 410, w: 190, alvo: [1165, 150], titulo: 'O.S. na Auditoria', corpo: <>Indica se a O.S. é <b>reincidente</b> (já apareceu em auditorias anteriores) ou se é <b>nova</b>.</> },
    { x: 770, y: 410, w: 200, alvo: [1010, 150], titulo: 'Dt. Previsão', corpo: 'Data em que a pendência será solucionada.' },
  ]
  return (
    <SlideFachada titulo="Auditoria de O.S. em Aberto" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 116, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Procedimentos
      </div>
      <div style={{ position: 'absolute', left: 96, top: 168, width: 90, height: 3, background: COR.bege }} />

      {/* tela do Portal (aba Auditoria) */}
      <div style={{ position: 'absolute', left: 96, top: 196, width: 1088, boxSizing: 'border-box', padding: 6, background: '#fff', borderRadius: 14, boxShadow: '0 18px 40px rgba(0,0,0,.45)', border: `2px solid ${COR.bege}` }}>
        <div style={{ borderRadius: 9, overflow: 'hidden' }}>
          <img src={telaAuditoriaRelatorio} alt="Relatório da auditoria com as colunas preenchidas" style={{ display: 'block', width: '100%', height: 'auto' }} />
        </div>
      </div>
      {/* véu leve para os balões se destacarem */}
      <div style={{ position: 'absolute', left: 104, top: 204, width: 1072, height: IMG_H * K, borderRadius: 9, background: 'rgba(15,23,42,0)' }} />

      {/* ligações balão → ponto da tela */}
      <svg width="1280" height="720" style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }}>
        {baloes.map(b => {
          const [tx, ty] = [px(b.alvo[0]), py(b.alvo[1])]
          const sx = Math.min(Math.max(tx, b.x + 30), b.x + b.w - 30)
          return (
            <g key={b.titulo}>
              <line x1={sx} y1={b.y + 40} x2={tx} y2={ty} stroke="#E0242B" strokeWidth="2.5" strokeDasharray="6 4" />
              <circle cx={tx} cy={ty} r="8" fill="#E0242B" stroke="#fff" strokeWidth="2.5" />
            </g>
          )
        })}
      </svg>

      {/* balões explicativos */}
      {baloes.map(b => (
        <div key={b.titulo} style={{ position: 'absolute', left: b.x, top: b.y, width: b.w, boxSizing: 'border-box', background: '#fff', borderRadius: 10, border: '2px solid #E0242B', boxShadow: '0 12px 26px rgba(15,23,42,.35)', padding: '12px 14px', fontFamily: fonte, color: '#14181C' }}>
          <div style={{ fontWeight: 700, fontSize: 16.5, lineHeight: 1.25, color: COR.petroleoEscuro || COR.petroleo }}>{b.titulo}</div>
          {b.corpo && <div style={{ marginTop: 6, fontSize: 13.5, lineHeight: 1.4 }}>{b.corpo}</div>}
          {b.lista && <ul style={{ margin: '6px 0 0', paddingLeft: 16, fontSize: 13.5, lineHeight: 1.4, listStyleType: 'disc' }}>{b.lista.map(t => <li key={t}>{t}</li>)}</ul>}
        </div>
      ))}
    </SlideFachada>
  )
}

// ─── Auditoria de O.S. em Aberto: aplicativo usado nas fotos ───────────────
const APP_FOTOS_URL = 'https://play.google.com/store/apps/details?id=com.jeyluta.timestampcamerafree&hl=pt_BR'

function AuditoriaOSAppFotos() {
  const itens = [
    [CalendarClock, 'Data e hora na foto', 'O registro sai gravado na própria imagem, comprovando quando a foto foi tirada.'],
    [MapPin, 'Localização', 'Mostra onde a foto foi feita — confirma que o veículo está na oficina.'],
    [ScanLine, 'Chassi e placa', 'Fotografar o chassi e a placa de cada veículo da auditoria.'],
  ]
  return (
    <SlideFachada titulo="Auditoria de O.S. em Aberto" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 116, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Aplicativo para as fotos
      </div>
      <div style={{ position: 'absolute', left: 96, top: 168, width: 90, height: 3, background: COR.bege }} />

      {/* cartão do aplicativo, no estilo da loja */}
      <div style={{ position: 'absolute', left: 96, top: 210, width: 470, height: 420, boxSizing: 'border-box', background: '#fff', borderRadius: 18, boxShadow: '0 18px 40px rgba(0,0,0,.45)', padding: '28px 34px 28px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', fontFamily: "'Segoe UI', Montserrat, Arial, sans-serif" }}>
        {/* ícone do app (redesenhado em código, como na Google Play) */}
        <svg width="120" height="120" viewBox="0 0 300 300" style={{ display: 'block', filter: 'drop-shadow(0 8px 16px rgba(0,0,0,.25))' }}>
          <rect x="4" y="4" width="292" height="292" rx="56" fill="#FBFBFB" stroke="#E3E5E8" strokeWidth="3" />
          <rect x="128" y="4" width="18" height="292" fill="#D63C7C" />
          <rect x="146" y="4" width="18" height="292" fill="#F7C72F" />
          <rect x="164" y="4" width="18" height="292" fill="#4FC3F2" />
          <circle cx="150" cy="150" r="104" fill="#DADCDF" />
          <circle cx="150" cy="150" r="88" fill="#3E4655" />
          <path d="M 88 212 A 88 88 0 0 0 212 88 Z" fill="#2E3542" />
          <circle cx="150" cy="150" r="44" fill="#6E7584" />
          <circle cx="150" cy="150" r="27" fill="#2A2F3A" />
          <circle cx="150" cy="150" r="5" fill="#9AA1AE" />
          <circle cx="244" cy="54" r="9" fill="#5B7A90" />
        </svg>
        <div style={{ marginTop: 16, fontSize: 30, fontWeight: 800, color: '#14181C' }}>Timestamp Camera</div>
        <div style={{ marginTop: 2, fontSize: 15, fontWeight: 600, color: '#01875F' }}>Bian Di</div>
        <div style={{ marginTop: 14, display: 'flex', alignItems: 'center', gap: 22, color: '#334155' }}>
          <div style={{ lineHeight: 1.3 }}><div style={{ fontSize: 17, fontWeight: 700 }}>4,8 ★</div><div style={{ fontSize: 12.5, color: '#64748B' }}>438 mil avaliações</div></div>
          <span style={{ width: 1, height: 32, background: '#E2E8F0' }} />
          <div style={{ lineHeight: 1.3 }}><div style={{ fontSize: 17, fontWeight: 700 }}>50 mi+</div><div style={{ fontSize: 12.5, color: '#64748B' }}>downloads</div></div>
        </div>
        <div style={{ marginTop: 18, display: 'flex', alignItems: 'center', gap: 8, fontSize: 15, color: '#334155' }}>
          <Smartphone size={18} color="#334155" /> Instalar no celular de quem faz a auditoria
        </div>
        <a href={APP_FOTOS_URL} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
          style={{ marginTop: 'auto', display: 'inline-flex', alignItems: 'center', gap: 10, padding: '12px 26px', borderRadius: 999, background: '#01875F', color: '#fff', fontSize: 17, fontWeight: 700, textDecoration: 'none', cursor: 'pointer' }}>
          <Download size={19} /> Baixar na Google Play <ExternalLink size={15} />
        </a>
      </div>

      {/* por que usar */}
      <div style={{ position: 'absolute', left: 610, top: 222, width: 574 }}>
        <p style={{ margin: 0, color: '#fff', fontSize: 20, lineHeight: 1.5 }}>
          Aplicativo utilizado para <b style={{ color: COR.bege }}>fotografar o chassi e a placa</b> dos veículos na auditoria.
        </p>
        {itens.map(([Icone, titulo, texto]) => (
          <div key={titulo} style={{ ...VIDRO_F, marginTop: 18, padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 18 }}>
            <span style={{ ...DESTAQUE, width: 54, height: 54, borderRadius: 14, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icone size={26} color="#fff" strokeWidth={1.9} />
            </span>
            <div style={{ lineHeight: 1.35 }}>
              <div style={{ color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 19 }}>{titulo}</div>
              <div style={{ color: TXT_SUAVE, fontSize: 15, marginTop: 3 }}>{texto}</div>
            </div>
          </div>
        ))}
      </div>
    </SlideFachada>
  )
}

// ─── Auditoria de O.S. em Aberto: fechamento de ciclo ──────────────────────
function AuditoriaOSFechamento() {
  const laranja = '#F2A31B'
  const blocos = [
    [Presentation, 'Reunião de Direção', 'O Gerente Geral de Pós-Vendas apresenta os resultados e a evolução das soluções para a Direção da Empresa.', COR.petroleo],
    [RefreshCcw, 'Ação Contínua', 'A auditoria não termina com a planilha; termina com o acompanhamento e a eliminação definitiva das pendências reportadas.', COR.petroleo],
  ]
  return (
    <SlideFachada titulo="Auditoria de O.S. em Aberto" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 116, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Fechamento de Ciclo: Auditoria Concluída
      </div>
      <div style={{ position: 'absolute', left: 96, top: 168, width: 90, height: 3, background: COR.bege }} />

      <div style={{ position: 'absolute', left: 96, top: 206, width: 1088 }}>
        {blocos.map(([Icone, titulo, texto, cor]) => (
          <div key={titulo} style={{ ...VIDRO_F, marginBottom: 18, borderLeft: `6px solid ${cor}`, borderRadius: 10, padding: '20px 26px', display: 'flex', alignItems: 'center', gap: 22 }}>
            <span style={{ ...DESTAQUE, width: 56, height: 56, borderRadius: 14, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icone size={28} color="#fff" strokeWidth={1.9} />
            </span>
            <p style={{ margin: 0, color: TXT, fontSize: 21, lineHeight: 1.5 }}>
              <b style={{ color: '#fff', fontFamily: FONTE_TITULO }}>{titulo}:</b> {texto}
            </p>
          </div>
        ))}

        {/* meta final em destaque */}
        <div style={{ marginTop: 8, borderRadius: 12, borderLeft: `6px solid ${laranja}`, background: 'rgba(242,163,27,.14)', border: `1.5px solid ${laranja}`, borderLeftWidth: 6, padding: '22px 26px', display: 'flex', alignItems: 'center', gap: 22, boxShadow: '0 14px 30px rgba(0,0,0,.35)' }}>
          <span style={{ width: 56, height: 56, borderRadius: 14, flexShrink: 0, background: laranja, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Trophy size={28} color="#14181C" strokeWidth={2} />
          </span>
          <div>
            <div style={{ color: laranja, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 15, letterSpacing: 3 }}>META FINAL</div>
            <div style={{ marginTop: 4, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 28 }}>
              Veículos liberados. Notas faturadas. <span style={{ color: laranja }}>Oficina 100% regular.</span>
            </div>
          </div>
        </div>
      </div>
    </SlideFachada>
  )
}

// ─── Capa de seção: Indicadores de Produtividade e Eficiência ──────────────
function CapaProdutividade() {
  return (
    <SlideFachada semLogo>
      <div style={{ ...DESTAQUE, position: 'absolute', left: 190, top: 130, width: 900, height: 460, borderRadius: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <div style={{ width: 104, height: 104, borderRadius: '50%', background: 'rgba(255,255,255,.12)', border: `2px solid ${COR.bege}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Gauge size={52} color="#fff" strokeWidth={1.6} />
        </div>
        <div style={{ marginTop: 26, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 16, letterSpacing: 5 }}>PÓS-VENDAS</div>
        <div style={{ marginTop: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 44, lineHeight: 1.1, letterSpacing: 1 }}>INDICADORES DE PRODUTIVIDADE<br />E EFICIÊNCIA</div>
        <div style={{ marginTop: 20, width: 140, height: 4, background: COR.bege }} />
        <LogoCaiobaCentro width={150} marginTop={30} />
      </div>
    </SlideFachada>
  )
}

// ─── Indicadores de Produtividade e Eficiência: onde acessar ───────────────
function ProdutividadeCaminho() {
  const passos = ['BI - Dashboard', 'Pós-Vendas', 'Indicadores de Produtividade']
  return (
    <SlideFachada titulo="Produtividade e Eficiência" linha={300}>
      <div style={{ position: 'absolute', left: 90, top: 214, width: 600, boxSizing: 'border-box', padding: 6, background: '#fff', borderRadius: 14, boxShadow: '0 18px 40px rgba(0,0,0,.45)', border: `2px solid ${COR.bege}` }}>
        <div style={{ borderRadius: 9, overflow: 'hidden' }}>
          <img src={caminhoProdutividade} alt="Caminho dos Indicadores de Produtividade no menu do sistema" style={{ display: 'block', width: '100%', height: 'auto' }} />
        </div>
      </div>
      <div style={{ position: 'absolute', left: 750, top: 222, width: 450 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
          <Check size={32} color={COR.bege} strokeWidth={2.6} /> Onde acessar?
        </div>
        <div style={{ marginTop: 18, width: 90, height: 3, background: COR.bege }} />
        <div style={{ marginTop: 26, position: 'relative' }}>
          {/* trilho ligando os passos */}
          <div style={{ position: 'absolute', left: 21, top: 30, bottom: 30, width: 2, background: COR.bege, opacity: 0.5 }} />
          {passos.map((p, i) => {
            const ultimo = i === passos.length - 1
            return (
              <div key={p} style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: i ? 22 : 0, position: 'relative' }}>
                <span style={{ width: 44, height: 44, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box', border: `2.5px solid ${COR.bege}`, background: ultimo ? COR.bege : 'rgba(0,0,0,.55)', color: ultimo ? '#111' : COR.bege, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 20 }}>{i + 1}</span>
                <span style={ultimo
                  ? { ...DESTAQUE, padding: '10px 18px', borderRadius: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 24 }
                  : { color: COR.bege, fontFamily: FONTE_TITULO, fontStyle: 'italic', fontSize: 24 }}>{p}</span>
              </div>
            )
          })}
        </div>
      </div>
    </SlideFachada>
  )
}

// ─── Indicadores de Produtividade e Eficiência: KPIs ───────────────────────
function ProdutividadeKpis() {
  return (
    <SlideFachada titulo="Produtividade e Eficiência" linha={300}>
      <div style={{ position: 'absolute', left: 90, top: 214, width: 600, boxSizing: 'border-box', padding: 6, background: '#fff', borderRadius: 14, boxShadow: '0 18px 40px rgba(0,0,0,.45)', border: `2px solid ${COR.bege}` }}>
        <div style={{ borderRadius: 9, overflow: 'hidden' }}>
          <img src={telaProdutividade} alt="Tela dos Indicadores de Produtividade" style={{ display: 'block', width: '100%', height: 'auto' }} />
        </div>
      </div>
      <div style={{ position: 'absolute', left: 750, top: 240, width: 450 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
          <Check size={32} color={COR.bege} strokeWidth={2.6} /> KPIs
        </div>
        <div style={{ marginTop: 18, width: 90, height: 3, background: COR.bege }} />
        <div style={{ marginTop: 12, color: TXT_SUAVE, fontSize: 15, fontStyle: 'italic', lineHeight: 1.35 }}>Key Performance Indicators, ou Indicadores-Chave de Desempenho</div>
        {['% Produtividade', '% Eficiência', '% Eficácia'].map(t => (
          <div key={t} style={{ marginTop: 20, display: 'flex', alignItems: 'flex-start', gap: 14, color: COR.bege, fontFamily: FONTE_TITULO, fontStyle: 'italic', fontSize: 21, lineHeight: 1.35 }}>
            <Check size={24} color={COR.bege} strokeWidth={2.6} style={{ flexShrink: 0, marginTop: 4 }} />
            <span>{t}</span>
          </div>
        ))}
      </div>
    </SlideFachada>
  )
}

// ─── Indicadores de Produtividade e Eficiência: para que serve ─────────────
function ProdutividadeParaQueServe() {
  const laranja = '#D2691E'
  const cartoes = [
    [Gauge, 'Medir Capacidade', 'Acompanhar as horas disponíveis, vendidas e gastas da oficina.', COR.petroleo],
    [Users, 'Desempenho', 'Comparar o resultado de mecânicos, consultores e boxes.', laranja],
    [Search, 'Gargalos', 'Encontrar perdas de tempo e retrabalho na oficina.', COR.petroleo],
    [Target, 'Acompanhar Metas', 'Ver a evolução dos indicadores mês a mês.', laranja],
    [TrendingUp, 'Aumentar Resultado', 'Converter mais horas trabalhadas em faturamento.', COR.petroleo],
  ]

  const Cartao5 = ([Icone, titulo, texto, cor]) => (
    <div key={titulo} style={{ width: 340, height: 150, boxSizing: 'border-box', background: '#fff', borderRadius: 10, borderTop: `6px solid ${cor}`, boxShadow: '0 14px 30px rgba(0,0,0,.35)', padding: '20px 22px', display: 'flex', alignItems: 'flex-start', gap: 18 }}>
      <span style={{ width: 58, height: 58, borderRadius: 14, flexShrink: 0, background: `${cor}1A`, border: `1.5px solid ${cor}55`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icone size={30} color={cor} strokeWidth={1.8} />
      </span>
      <div style={{ lineHeight: 1.35 }}>
        <div style={{ color: cor, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 22 }}>{titulo}</div>
        <div style={{ marginTop: 6, color: '#2B333B', fontSize: 15.5 }}>{texto}</div>
      </div>
    </div>
  )
  return (
    <SlideFachada titulo="Produtividade e Eficiência" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 116, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Para que serve?
      </div>
      <div style={{ position: 'absolute', left: 96, top: 168, width: 90, height: 3, background: COR.bege }} />
      <p style={{ position: 'absolute', left: 96, top: 186, width: 1088, margin: 0, color: '#fff', fontSize: 21, lineHeight: 1.5 }}>
        Os indicadores de produtividade e eficiência mostram como o tempo da oficina se transforma em resultado: quanto foi disponível, quanto foi vendido e quanto foi gasto em cada serviço.
      </p>
      <div style={{ position: 'absolute', left: 96, top: 314, width: 1088, display: 'flex', justifyContent: 'space-between' }}>
        {cartoes.slice(0, 3).map(Cartao5)}
      </div>
      <div style={{ position: 'absolute', left: 96, top: 488, width: 1088, display: 'flex', justifyContent: 'center', gap: 34 }}>
        {cartoes.slice(3).map(Cartao5)}
      </div>
    </SlideFachada>
  )
}

// ─── Capa de seção: Possibilidades - Sintonia do Dia ───────────────────────
function CapaSintonia() {
  return (
    <SlideFachada semLogo>
      <div style={{ ...DESTAQUE, position: 'absolute', left: 190, top: 130, width: 900, height: 460, borderRadius: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <div style={{ width: 104, height: 104, borderRadius: '50%', background: 'rgba(255,255,255,.12)', border: `2px solid ${COR.bege}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Activity size={52} color="#fff" strokeWidth={1.6} />
        </div>
        <div style={{ marginTop: 26, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 16, letterSpacing: 5 }}>PÓS-VENDAS</div>
        <div style={{ marginTop: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 44, lineHeight: 1.1, letterSpacing: 1 }}>POSSIBILIDADES<br />SINTONIA DO DIA</div>
        <div style={{ marginTop: 20, width: 140, height: 4, background: COR.bege }} />
        <LogoCaiobaCentro width={150} marginTop={30} />
      </div>
    </SlideFachada>
  )
}

// ─── Possibilidades - Sintonia do Dia: onde acessar ────────────────────────
function SintoniaCaminho() {
  const passos = ['BI - Dashboard', 'Pós-Vendas', 'Possibilidades - Sintonia do Dia']
  return (
    <SlideFachada titulo="Sintonia do Dia" linha={300}>
      <div style={{ position: 'absolute', left: 90, top: 214, width: 600, boxSizing: 'border-box', padding: 6, background: '#fff', borderRadius: 14, boxShadow: '0 18px 40px rgba(0,0,0,.45)', border: `2px solid ${COR.bege}` }}>
        <div style={{ borderRadius: 9, overflow: 'hidden' }}>
          <img src={caminhoSintonia} alt="Caminho do Possibilidades - Sintonia do Dia no menu do sistema" style={{ display: 'block', width: '100%', height: 'auto' }} />
        </div>
      </div>
      <div style={{ position: 'absolute', left: 750, top: 222, width: 450 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
          <Check size={32} color={COR.bege} strokeWidth={2.6} /> Onde acessar?
        </div>
        <div style={{ marginTop: 18, width: 90, height: 3, background: COR.bege }} />
        <div style={{ marginTop: 26, position: 'relative' }}>
          {/* trilho ligando os passos */}
          <div style={{ position: 'absolute', left: 21, top: 30, bottom: 30, width: 2, background: COR.bege, opacity: 0.5 }} />
          {passos.map((p, i) => {
            const ultimo = i === passos.length - 1
            return (
              <div key={p} style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: i ? 22 : 0, position: 'relative' }}>
                <span style={{ width: 44, height: 44, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box', border: `2.5px solid ${COR.bege}`, background: ultimo ? COR.bege : 'rgba(0,0,0,.55)', color: ultimo ? '#111' : COR.bege, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 20 }}>{i + 1}</span>
                <span style={ultimo
                  ? { ...DESTAQUE, padding: '10px 18px', borderRadius: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 24 }
                  : { color: COR.bege, fontFamily: FONTE_TITULO, fontStyle: 'italic', fontSize: 24 }}>{p}</span>
              </div>
            )
          })}
        </div>
      </div>
    </SlideFachada>
  )
}

// ─── Possibilidades - Sintonia do Dia: KPIs ─────────────────────────────────
function SintoniaKpis() {
  const grupos = [
    [DollarSign, 'Faturamento × Meta', ['Real Total', 'Real Peças', 'Real Serviços'], 'Realizado no mês contra a meta publicada.', COR.petroleo],
    [Percent, 'Margem', ['Margem Peças', 'Margem Serviços'], 'Lucro sobre o faturamento (%).', '#D2691E'],
    [Truck, 'Passagens', ['Passagens'], 'Veículos atendidos no período.', COR.petroleo],
    [Receipt, 'Ticket Médio', ['Ticket Total', 'Ticket Peças', 'Ticket Serviços'], 'Faturamento da oficina ÷ passagens.', '#D2691E'],
  ]
  return (
    <SlideFachada titulo="Sintonia do Dia" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 116, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> KPIs
      </div>
      <div style={{ position: 'absolute', left: 96, top: 168, width: 90, height: 3, background: COR.bege }} />
      <div style={{ position: 'absolute', left: 210, top: 150, color: TXT_SUAVE, fontSize: 15, fontStyle: 'italic' }}>Key Performance Indicators, ou Indicadores-Chave de Desempenho</div>
      <div style={{ position: 'absolute', left: 96, top: 205, width: 1088, display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 22 }}>
        {grupos.map(([Icone, titulo, itens, texto, cor]) => (
          <div key={titulo} style={{ background: '#fff', borderRadius: 10, borderTop: `6px solid ${cor}`, boxShadow: '0 14px 30px rgba(0,0,0,.35)', padding: '18px 20px', boxSizing: 'border-box', minHeight: 190 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ width: 46, height: 46, borderRadius: 12, flexShrink: 0, background: `${cor}1A`, border: `1.5px solid ${cor}55`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icone size={24} color={cor} strokeWidth={1.9} />
              </span>
              <div style={{ color: cor, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 20 }}>{titulo}</div>
            </div>
            <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {itens.map(t => <span key={t} style={{ padding: '4px 10px', borderRadius: 999, background: `${cor}14`, color: '#1F2933', fontSize: 13.5, fontWeight: 600 }}>{t}</span>)}
            </div>
            <div style={{ marginTop: 12, color: '#475569', fontSize: 14.5, lineHeight: 1.4 }}>{texto}</div>
          </div>
        ))}
      </div>
    </SlideFachada>
  )
}

// ─── Possibilidades - Sintonia do Dia: para que serve ──────────────────────
function SintoniaParaQueServe() {
  const laranja = '#D2691E'
  const cartoes = [
    [CalendarCheck, 'Sintonia Diária', 'Ver, dia a dia, quanto já foi realizado e quanto falta para a meta.', COR.petroleo],
    [Target, 'Metas', 'Comparar Real × Meta de peças, serviços e total.', laranja],
    [Percent, 'Rentabilidade', 'Acompanhar a margem de peças e de serviços.', COR.petroleo],
    [Receipt, 'Ticket e Passagens', 'Medir o volume de veículos e o ticket médio da oficina.', laranja],
    [TrendingUp, 'Agir no Mês', 'Corrigir o rumo ainda dentro do mês, pela evolução diária.', COR.petroleo],
  ]


  const Cartao5 = ([Icone, titulo, texto, cor]) => (
    <div key={titulo} style={{ width: 340, height: 150, boxSizing: 'border-box', background: '#fff', borderRadius: 10, borderTop: `6px solid ${cor}`, boxShadow: '0 14px 30px rgba(0,0,0,.35)', padding: '20px 22px', display: 'flex', alignItems: 'flex-start', gap: 18 }}>
      <span style={{ width: 58, height: 58, borderRadius: 14, flexShrink: 0, background: `${cor}1A`, border: `1.5px solid ${cor}55`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icone size={30} color={cor} strokeWidth={1.8} />
      </span>
      <div style={{ lineHeight: 1.35 }}>
        <div style={{ color: cor, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 22 }}>{titulo}</div>
        <div style={{ marginTop: 6, color: '#2B333B', fontSize: 15.5 }}>{texto}</div>
      </div>
    </div>
  )
  return (
    <SlideFachada titulo="Sintonia do Dia" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 116, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Para que serve?
      </div>
      <div style={{ position: 'absolute', left: 96, top: 168, width: 90, height: 3, background: COR.bege }} />
      <p style={{ position: 'absolute', left: 96, top: 186, width: 1088, margin: 0, color: '#fff', fontSize: 21, lineHeight: 1.5 }}>
        O Possibilidades — Sintonia do Dia mostra, dia a dia, quanto o pós-vendas já realizou frente às metas publicadas e quanto ainda falta — em peças, serviços, margem e ticket — para agir ainda dentro do mês.
      </p>
      <div style={{ position: 'absolute', left: 96, top: 314, width: 1088, display: 'flex', justifyContent: 'space-between' }}>
        {cartoes.slice(0, 3).map(Cartao5)}
      </div>
      <div style={{ position: 'absolute', left: 96, top: 488, width: 1088, display: 'flex', justifyContent: 'center', gap: 34 }}>
        {cartoes.slice(3).map(Cartao5)}
      </div>
    </SlideFachada>
  )
}

// ─── Comissões Pós-Vendas ───────────────────────────────────────────────────
// Caminho no menu em passos horizontais (sem print da tela)
// Menu do Portal desenhado em código (mesmo visual dos prints) — usado onde ainda não há print da tela
function MenuPortalMock({ modulo, pasta, itens, alvo }) {
  const f = "'Segoe UI', Montserrat, Arial, sans-serif"
  const card = { background: '#fff', borderRadius: 10, border: '1px solid #E5E9EF', boxShadow: '0 2px 6px rgba(15,23,42,.06)', overflow: 'hidden' }
  const ico = (s) => <span style={{ width: s, height: s, borderRadius: s * 0.28, background: 'linear-gradient(135deg,#34D399,#059669)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Calculator size={s * 0.58} color="#fff" strokeWidth={2.2} /></span>
  const cab = t => <div style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '8px 10px', background: '#ECFDF5', borderBottom: '1px solid #E5E9EF', fontSize: 9.5, fontWeight: 700, color: '#1E293B' }}>{ico(18)} {t}<span style={{ marginLeft: 'auto', color: '#94A3B8' }}>✕</span></div>
  return (
    <div style={{ background: '#F8FAFC', padding: '18px 20px 22px', fontFamily: f, color: '#0F172A' }}>
      <div style={{ fontSize: 23, fontWeight: 800 }}>Bem-vindo ao Portal de Gestão</div>
      <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>Grupo Caiobá</div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, marginTop: 18 }}>
        <div style={{ ...card, width: 112, border: '2px solid #6EE7B7' }}>
          <div style={{ height: 86, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F1F5F9' }}>{ico(44)}</div>
          <div style={{ padding: '7px 8px', fontSize: 10, fontWeight: 700, background: '#E2E8F0' }}>{modulo}</div>
        </div>
        <div style={{ ...card, width: 170, borderLeft: '3px solid #34D399' }}>
          {cab(modulo)}
          <div style={{ margin: 8, padding: '8px 10px', borderRadius: 7, background: '#D1FAE5', fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Folder size={13} color="#F5B301" fill="#FCD34D" /> {pasta} <span style={{ marginLeft: 'auto', color: '#94A3B8' }}>›</span>
          </div>
        </div>
        <div style={{ ...card, flex: 1, borderLeft: '3px solid #34D399' }}>
          {cab(pasta)}
          <div style={{ padding: 7 }}>
            {itens.map(t => (
              <div key={t} style={{ marginTop: 4, padding: '7px 8px', borderRadius: 6, background: '#F1F5F9', fontSize: 10, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, outline: t === alvo ? '2.5px solid #E11D24' : 'none', outlineOffset: 2 }}>
                <FileText size={12} color="#94A3B8" /> {t}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

function CaminhoPassos({ passos, top = 300 }) {
  return (
    <div style={{ position: 'absolute', left: 96, top, width: 1088, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 18 }}>
      {passos.map((p, i) => {
        const ultimo = i === passos.length - 1
        return (
          <React.Fragment key={p}>
            {i > 0 && <ArrowRight size={34} color={COR.bege} strokeWidth={2.2} style={{ flexShrink: 0 }} />}
            <div style={{ ...(ultimo ? DESTAQUE : VIDRO_F), width: 300, minHeight: 150, boxSizing: 'border-box', borderRadius: 14, padding: '20px 22px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', border: ultimo ? `2px solid ${COR.bege}` : undefined }}>
              <span style={{ width: 46, height: 46, borderRadius: '50%', boxSizing: 'border-box', border: `2.5px solid ${COR.bege}`, background: ultimo ? COR.bege : 'rgba(0,0,0,.45)', color: ultimo ? '#111' : COR.bege, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 20 }}>{i + 1}</span>
              <div style={{ marginTop: 14, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 24, lineHeight: 1.2 }}>{p}</div>
            </div>
          </React.Fragment>
        )
      })}
    </div>
  )
}

function CapaComissoes() {
  return (
    <SlideFachada semLogo>
      <div style={{ ...DESTAQUE, position: 'absolute', left: 190, top: 130, width: 900, height: 460, borderRadius: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <div style={{ width: 104, height: 104, borderRadius: '50%', background: 'rgba(255,255,255,.12)', border: `2px solid ${COR.bege}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <BadgeDollarSign size={52} color="#fff" strokeWidth={1.6} />
        </div>
        <div style={{ marginTop: 26, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 16, letterSpacing: 5 }}>PÓS-VENDAS</div>
        <div style={{ marginTop: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 48, lineHeight: 1.05, letterSpacing: 1 }}>COMISSÕES PÓS-VENDAS</div>
        <div style={{ marginTop: 20, width: 140, height: 4, background: COR.bege }} />
        <LogoCaiobaCentro width={150} marginTop={30} />
      </div>
    </SlideFachada>
  )
}

function ComissoesCaminho() {
  const passos = ['Comissões', 'Comissões Pós-Vendas', 'Comissões - HONDA']
  return (
    <SlideFachada titulo="Comissões Pós-Vendas" linha={300}>
      <div style={{ position: 'absolute', left: 90, top: 214, width: 600, boxSizing: 'border-box', padding: 6, background: '#fff', borderRadius: 14, boxShadow: '0 18px 40px rgba(0,0,0,.45)', border: `2px solid ${COR.bege}` }}>
        <div style={{ borderRadius: 9, overflow: 'hidden' }}>
          <img src={caminhoComissoes} alt="Caminho das Comissões - HONDA no menu do sistema" style={{ display: 'block', width: '100%', height: 'auto' }} />
        </div>
      </div>
      <div style={{ position: 'absolute', left: 750, top: 222, width: 450 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
          <Check size={32} color={COR.bege} strokeWidth={2.6} /> Onde acessar?
        </div>
        <div style={{ marginTop: 18, width: 90, height: 3, background: COR.bege }} />
        <div style={{ marginTop: 26, position: 'relative' }}>
          {/* trilho ligando os passos */}
          <div style={{ position: 'absolute', left: 21, top: 30, bottom: 30, width: 2, background: COR.bege, opacity: 0.5 }} />
          {passos.map((p, i) => {
            const ultimo = i === passos.length - 1
            return (
              <div key={p} style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: i ? 22 : 0, position: 'relative' }}>
                <span style={{ width: 44, height: 44, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box', border: `2.5px solid ${COR.bege}`, background: ultimo ? COR.bege : 'rgba(0,0,0,.55)', color: ultimo ? '#111' : COR.bege, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 20 }}>{i + 1}</span>
                <span style={ultimo
                  ? { ...DESTAQUE, padding: '10px 18px', borderRadius: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 24 }
                  : { color: COR.bege, fontFamily: FONTE_TITULO, fontStyle: 'italic', fontSize: 24 }}>{p}</span>
              </div>
            )
          })}
        </div>
      </div>
    </SlideFachada>
  )
}

function ComissoesParaQueServe() {
  const laranja = '#D2691E'
  const cartoes = [
    [Calculator, 'Cálculo Automático', 'A comissão é calculada pelo sistema a partir das regras de cada política.', COR.petroleo],
    [Eye, 'Transparência', 'Mostra a base e o valor de cada colaborador no período.', laranja],
    [ShieldCheck, 'Conferência', 'O gestor confere os valores antes do pagamento.', COR.petroleo],
    [History, 'Histórico', 'Consulta das comissões dos meses anteriores.', laranja],
    [Coins, 'Pagamento Correto', 'Cada colaborador recebe conforme a política vigente.', COR.petroleo],
  ]
  const Cartao5 = ([Icone, titulo, texto, cor]) => (
    <div key={titulo} style={{ width: 340, height: 150, boxSizing: 'border-box', background: '#fff', borderRadius: 10, borderTop: `6px solid ${cor}`, boxShadow: '0 14px 30px rgba(0,0,0,.35)', padding: '20px 22px', display: 'flex', alignItems: 'flex-start', gap: 18 }}>
      <span style={{ width: 58, height: 58, borderRadius: 14, flexShrink: 0, background: `${cor}1A`, border: `1.5px solid ${cor}55`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icone size={30} color={cor} strokeWidth={1.8} />
      </span>
      <div style={{ lineHeight: 1.35 }}>
        <div style={{ color: cor, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 21 }}>{titulo}</div>
        <div style={{ marginTop: 6, color: '#2B333B', fontSize: 15.5 }}>{texto}</div>
      </div>
    </div>
  )
  return (
    <SlideFachada titulo="Comissões Pós-Vendas" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 116, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Para que serve?
      </div>
      <div style={{ position: 'absolute', left: 96, top: 168, width: 90, height: 3, background: COR.bege }} />
      <p style={{ position: 'absolute', left: 96, top: 186, width: 1088, margin: 0, color: '#fff', fontSize: 21, lineHeight: 1.5 }}>
        A tela de Comissões Pós-Vendas calcula e organiza a comissão de cada colaborador do pós-vendas, seguindo as políticas cadastradas no sistema.
      </p>
      <div style={{ position: 'absolute', left: 96, top: 300, width: 1088, display: 'flex', justifyContent: 'space-between' }}>
        {cartoes.slice(0, 3).map(Cartao5)}
      </div>
      <div style={{ position: 'absolute', left: 96, top: 478, width: 1088, display: 'flex', justifyContent: 'center', gap: 34 }}>
        {cartoes.slice(3).map(Cartao5)}
      </div>
    </SlideFachada>
  )
}

function ComissoesPoliticas() {
  const passos = ['Comissões', 'Regras de Comissões', 'Política de Comissões']
  return (
    <SlideFachada titulo="Comissões Pós-Vendas" linha={300}>
      <div style={{ position: 'absolute', left: 90, top: 214, width: 600, boxSizing: 'border-box', padding: 6, background: '#fff', borderRadius: 14, boxShadow: '0 18px 40px rgba(0,0,0,.45)', border: `2px solid ${COR.bege}` }}>
        <div style={{ borderRadius: 9, overflow: 'hidden' }}>
          <MenuPortalMock modulo="Comissões" pasta="Regras de Comissões" itens={['Política de Comissões', 'Regras']} alvo="Política de Comissões" />
        </div>
      </div>
      <div style={{ position: 'absolute', left: 750, top: 222, width: 450 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
          <Check size={32} color={COR.bege} strokeWidth={2.6} /> Políticas e regras
        </div>
        <div style={{ marginTop: 18, width: 90, height: 3, background: COR.bege }} />
        <div style={{ marginTop: 26, position: 'relative' }}>
          {/* trilho ligando os passos */}
          <div style={{ position: 'absolute', left: 21, top: 30, bottom: 30, width: 2, background: COR.bege, opacity: 0.5 }} />
          {passos.map((p, i) => {
            const ultimo = i === passos.length - 1
            return (
              <div key={p} style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: i ? 22 : 0, position: 'relative' }}>
                <span style={{ width: 44, height: 44, borderRadius: '50%', flexShrink: 0, boxSizing: 'border-box', border: `2.5px solid ${COR.bege}`, background: ultimo ? COR.bege : 'rgba(0,0,0,.55)', color: ultimo ? '#111' : COR.bege, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 20 }}>{i + 1}</span>
                <span style={ultimo
                  ? { ...DESTAQUE, padding: '10px 18px', borderRadius: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 24 }
                  : { color: COR.bege, fontFamily: FONTE_TITULO, fontStyle: 'italic', fontSize: 24 }}>{p}</span>
              </div>
            )
          })}
        </div>
      </div>
    </SlideFachada>
  )
}

function ComissoesRegras() {
  const regras = [
    [FileText, 'Venda', 'Todos que recebem sobre faturamento ou lucro', 'Data de emissão da nota fiscal', COR.petroleo],
    [Landmark, 'Processos', 'Todos que recebem sobre processos (seguradoras, garantias etc.)', 'Data da baixa realizada pelo financeiro', '#D2691E'],
  ]
  return (
    <SlideFachada titulo="Comissões Pós-Vendas" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 116, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Regras de comissionamento
      </div>
      <div style={{ position: 'absolute', left: 96, top: 168, width: 90, height: 3, background: COR.bege }} />
      <div style={{ position: 'absolute', left: 96, top: 215, width: 1088, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 34 }}>
        {regras.map(([Icone, titulo, quem, data, cor]) => (
          <div key={titulo} style={{ background: '#fff', borderRadius: 14, borderTop: `8px solid ${cor}`, boxShadow: '0 18px 40px rgba(0,0,0,.45)', padding: '28px 30px', boxSizing: 'border-box', minHeight: 380, display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <span style={{ width: 62, height: 62, borderRadius: 16, flexShrink: 0, background: `${cor}1A`, border: `1.5px solid ${cor}55`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icone size={32} color={cor} strokeWidth={1.8} />
              </span>
              <div style={{ color: cor, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 28 }}>{titulo}</div>
            </div>
            <div style={{ marginTop: 22, color: '#2B333B', fontSize: 20, lineHeight: 1.45 }}>{quem}</div>
            <div style={{ marginTop: 'auto', borderRadius: 12, background: `${cor}14`, border: `1.5px solid ${cor}55`, padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14 }}>
              <CalendarCheck size={30} color={cor} strokeWidth={1.9} style={{ flexShrink: 0 }} />
              <div style={{ lineHeight: 1.3 }}>
                <div style={{ color: '#64748B', fontSize: 13, fontWeight: 700, letterSpacing: 2 }}>CALCULADO PELA</div>
                <div style={{ color: '#14181C', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 23 }}>{data}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </SlideFachada>
  )
}

// ─── Indicadores de Produtividade e Eficiência: regras (mínimos) ───────────
function ProdutividadeRegras() {
  const minimos = [
    [Gauge, 'Produtividade', '80%'],
    [TrendingUp, 'Eficiência', '100%'],
  ]
  return (
    <SlideFachada titulo="Produtividade e Eficiência" linha={300}>
      <div style={{ position: 'absolute', left: 96, top: 150, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> Regras
      </div>
      <div style={{ position: 'absolute', left: 96, top: 200, width: 90, height: 3, background: COR.bege }} />
      <div style={{ position: 'absolute', left: 96, top: 250, width: 1088, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 28 }}>
        {minimos.map(([Icone, titulo, valor]) => (
          <div key={titulo} style={{ ...VIDRO_F, padding: '30px 32px', boxSizing: 'border-box', height: 340, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <span style={{ ...DESTAQUE, width: 64, height: 64, borderRadius: 16, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icone size={30} color="#fff" strokeWidth={1.9} />
              </span>
              <div style={{ color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>{titulo}</div>
            </div>
            <div style={{ marginTop: 22, width: 60, height: 3, background: COR.bege }} />
            <div style={{ marginTop: 20, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 15, letterSpacing: 4 }}>NO MÍNIMO</div>
            <div style={{ marginTop: 4, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 108, lineHeight: 1.1 }}>{valor}</div>
          </div>
        ))}
      </div>
    </SlideFachada>
  )
}

// ─── Indicadores de Produtividade e Eficiência: fluxograma e percurso das horas
const { ProdutividadeFluxograma, ProdutividadePercurso } = criarSlidesFluxo({ SlideFachada, COR, FONTE_TITULO, sistema: 'honda' })

// ─── Mapas (7, 8, 9) ────────────────────────────────────────────────────────
// Posições relativas (0–1) das cidades dentro do contorno de MS.
const CIDADES = {
  campoGrande: { x: 0.473, y: 0.453, nome: 'CAMPO GRANDE', rotulo: { dx: -0.33, dy: 0.06 } },
  dourados: { x: 0.568, y: 0.676, nome: 'DOURADOS', rotulo: { dx: -0.19, dy: 0.06 } },
  tresLagoas: { x: 0.919, y: 0.413, nome: 'TRÊS LAGOAS', rotulo: { dx: -0.33, dy: 0.0 } },
}
const COR_MAPA = '#2B7BC0'

function MapaMS({ x, y, w, cidades }) {
  const h = w * (384.4 / 400)
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h }}>
      <svg viewBox={MS_VIEWBOX} width={w} height={h} style={{ display: 'block', filter: 'drop-shadow(0 8px 18px rgba(0,0,0,.4))' }}>
        <path d={MS_PATH} fill={COR_MAPA} stroke={COR.bege} strokeOpacity={0.7} strokeWidth={1.5} />
      </svg>
      {cidades.map(({ id, cor }) => {
        const c = CIDADES[id]
        const r = w / 26
        return (
          <React.Fragment key={id}>
            <div style={{ position: 'absolute', left: c.x * w - r / 2, top: c.y * h - r / 2, width: r, height: r, borderRadius: '50%', background: cor, border: '1.5px solid #fff', boxShadow: `0 0 10px ${cor}` }} />
            <div style={{ position: 'absolute', left: (c.x + c.rotulo.dx) * w, top: (c.y + c.rotulo.dy) * h, width: w * 0.33, textAlign: 'center', color: '#fff', fontSize: Math.max(9, w / 37), fontWeight: 700 }}>{c.nome}</div>
          </React.Fragment>
        )
      })}
    </div>
  )
}

function MapaBrasil({ x, y, w }) {
  const h = w * (311.6 / 300)
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, height: h }}>
      <svg viewBox={BRASIL_VIEWBOX} width={w} height={h} style={{ display: 'block' }}>
        <path d={BRASIL_PATH} fill={COR_MAPA} stroke="rgba(255,255,255,.6)" strokeWidth={0.6} />
      </svg>
      <div style={{ position: 'absolute', left: 0.333 * w, top: 0.4 * h, width: 0.43 * w, height: 0.343 * h, border: `2px solid ${COR.bege}` }} />
    </div>
  )
}

function Localizacao() {
  return (
    <SlideFachada titulo="Localização estratégica" linha={330}>
      <CartaoFoto src={br163} x={96} y={140} w={560} h={315} />
      <Cartao x={686} y={140} w={534} h={315} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '20px 24px' }}>
        <div style={{ position: 'relative', width: 250, height: 240, flexShrink: 0 }}>
          <MapaMS x={0} y={0} w={250} cidades={[{ id: 'campoGrande', cor: '#fff' }]} />
        </div>
        <div style={{ fontSize: 17, lineHeight: 1.4 }}>
          <div style={{ ...SUBTITULO, fontSize: 20 }}>1 concessionária DAF</div>
          Atendendo todo o estado de Mato Grosso do Sul a partir de <b style={{ color: COR.bege }}>Campo Grande</b>.
        </div>
      </Cartao>
      {[
        { el: <div style={{ position: 'relative', width: 80, height: 84 }}><MapaBrasil x={0} y={0} w={80} /></div>, texto: <>No centro-oeste do país, em <b style={{ color: COR.bege }}>Mato Grosso do Sul</b></> },
        { el: <MapaIcone size={46} strokeWidth={1.6} color="#fff" />, texto: <>Em uma das principais rodovias do país: <b style={{ color: COR.bege }}>BR-163</b></> },
        { el: <Search size={46} strokeWidth={1.8} color="#fff" />, texto: <>Área total de aproximadamente <b style={{ color: COR.bege }}>22.000 m²</b></> },
      ].map((c, i) => (
        <Cartao key={i} x={96 + i * 385} y={480} w={355} h={130} style={{ display: 'flex', alignItems: 'center', gap: 18, padding: '18px 22px', fontSize: 16, lineHeight: 1.4 }}>
          <div style={{ width: 80, display: 'flex', justifyContent: 'center', flexShrink: 0 }}>{c.el}</div>
          <div>{c.texto}</div>
        </Cartao>
      ))}
    </SlideFachada>
  )
}

function Bolinha({ cor }) {
  return <span style={{ display: 'inline-block', width: 14, height: 14, borderRadius: '50%', background: cor, marginRight: 10, verticalAlign: -1, boxShadow: `0 0 8px ${cor}` }} />
}

function ExpansaoConcessionarias() {
  return (
    <SlideFachada titulo="DAF Caiobá Trucks — expansão futura" linha={330}>
      <MapaMS x={150} y={150} w={380} cidades={[{ id: 'campoGrande', cor: '#fff' }, { id: 'dourados', cor: '#ED7D31' }, { id: 'tresLagoas', cor: '#ED7D31' }]} />
      <MapaBrasil x={70} y={510} w={110} />
      <Cartao x={640} y={260} w={540} h={190} style={{ fontSize: 19, lineHeight: 1.6, padding: '30px 34px' }}>
        <div style={{ ...SUBTITULO, fontSize: 21 }}><Bolinha cor="#ED7D31" />Investimentos em concessionárias futuras</div>
        <div style={{ paddingLeft: 26 }}>• Dourados<br />• Três Lagoas</div>
      </Cartao>
    </SlideFachada>
  )
}

function ExpansaoPosto() {
  return (
    <SlideFachada titulo="DAF Caiobá Trucks — expansão futura" linha={330}>
      <MapaMS x={150} y={150} w={380} cidades={[{ id: 'campoGrande', cor: '#fff' }, { id: 'dourados', cor: '#8C8C8C' }, { id: 'tresLagoas', cor: '#FFE600' }]} />
      <div style={{ ...DESTAQUE, position: 'absolute', left: 470, top: 128, width: 290, height: 150, borderRadius: '50%', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 19, lineHeight: 1.3, padding: 30 }}>
        Abertura de Posto Avançado de Serviços
      </div>
      {/* "rabicho" do balão apontando para Três Lagoas */}
      <div style={{ position: 'absolute', left: 494, top: 262, width: 0, height: 0, borderLeft: '13px solid transparent', borderRight: '13px solid transparent', borderTop: '34px solid #2B7BC0', transform: 'rotate(28deg)' }} />
      <MapaBrasil x={70} y={510} w={110} />
      <Cartao x={640} y={300} w={540} h={190} style={{ fontSize: 19, lineHeight: 1.6, padding: '30px 34px' }}>
        <div style={{ ...SUBTITULO, fontSize: 21 }}><Bolinha cor="#FFE600" />Abertura de Posto Avançado de Serviços</div>
        <div style={{ paddingLeft: 26 }}>• Três Lagoas<br />• Até dezembro de 2020</div>
      </Cartao>
    </SlideFachada>
  )
}

// ─── 10. Oficina especializada ──────────────────────────────────────────────
function OficinaEspecializada() {
  return (
    <SlideFachada titulo="Oficina especializada" linha={330}>
      <CartaoFoto src={dafAcademy} x={96} y={140} w={470} h={500} />
      <Cartao x={596} y={140} w={624} h={500} style={{ padding: '34px 38px' }}>
        <ItemCheck claro icone={30} tamanho={20} titulo="Mecânicos treinados pela fábrica" />
        <ItemCheck claro icone={30} tamanho={16.5} style={{ marginTop: 26, lineHeight: 1.6 }}>
          A <b style={{ color: COR.bege }}>DAF Academy</b> foi implementada no Brasil seguindo o padrão de treinamento da companhia na Europa e é responsável pela capacitação das equipes de fábrica, serviços e comercial da Rede de Concessionárias.
          <p style={{ margin: '14px 0 0' }}>O centro local é equivalente ao da matriz em tecnologia, com ferramental, componentes, equipamentos de diagnóstico e veículos que simulam a manutenção dos caminhões DAF.</p>
        </ItemCheck>
      </Cartao>
    </SlideFachada>
  )
}

// ─── 11. DAF Assistance ─────────────────────────────────────────────────────
function DafAssistance() {
  const vantagens = [
    'Serviço 24 horas x 365 dias/ano', 'Maior disponibilidade dos caminhões', 'Uso das Peças Genuínas DAF', 'Uso do Serviço Genuíno DAF',
    'Garantia de suporte e reposição de peças', 'Acompanhamento do caso até a liberação do veículo', 'Informação para o cliente e concessionária de origem',
    'Atendimento gratuito durante o período de garantia', 'Deslocamento até a oficina e mão de obra incluídos durante a garantia',
  ]
  return (
    <SlideFachada titulo="DAF Assistance" linha={260}>
      <CartaoFoto src={assistanceVan} x={96} y={140} w={360} h={300} branco />
      <Cartao x={96} y={460} w={360} h={180} destaque style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', textAlign: 'center', padding: '18px 20px' }}>
        <div style={{ fontFamily: FONTE_TITULO, fontWeight: 700, color: COR.bege, fontSize: 15, letterSpacing: 1 }}>DAF ASSISTANCE · 24 HORAS</div>
        <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
          <PhoneCall size={28} /> 0800 703 3360
        </div>
        <div style={{ marginTop: 6, fontSize: 12.5, color: 'rgba(255,255,255,.8)' }}>Chamada gratuita · tenha em mãos o documento do veículo e a localização exata.</div>
      </Cartao>
      <Cartao x={486} y={140} w={734} h={500} style={{ padding: '28px 32px', fontSize: 15, lineHeight: 1.5 }}>
        <p style={{ ...P(16), color: '#fff', fontWeight: 600 }}>Serviço de assistência técnica emergencial 24 horas para todos os caminhões DAF — gratuito para caminhões em período de garantia.</p>
        <p style={P(14)}>Com o DAF Assistance o cliente viaja mais tranquilo, com o suporte de toda uma rede DAF altamente qualificada no Brasil. Principais vantagens:</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 22, rowGap: 10 }}>
          {vantagens.map(v => (
            <ItemCheck key={v} claro icone={20} tamanho={14}>{v}</ItemCheck>
          ))}
        </div>
      </Cartao>
    </SlideFachada>
  )
}

// ─── 12. DAF Webshop ────────────────────────────────────────────────────────
function Webshop() {
  return (
    <SlideFachada titulo="DAF Webshop" linha={260}>
      <CartaoFoto src={webshop} x={96} y={140} w={540} h={330} branco />
      <div style={{ position: 'absolute', left: 96, top: 490, width: 540, textAlign: 'center', fontSize: 17 }}>
        <LinkExterno href="https://parts.daf.com/pt-BR">parts.daf.com/pt-BR</LinkExterno>
      </div>
      <Cartao x={666} y={140} w={554} h={500} style={{ padding: '28px 32px', fontSize: 15, lineHeight: 1.55 }}>
        <p style={P(14)}>Com o DAF Webshop é possível selecionar e comprar peças pela internet diretamente com os concessionários da marca.</p>
        <p style={P(14)}>A pesquisa pode ser feita de forma visual, por desenhos técnicos, para encontrar a peça exata e a aplicação correta — com disponibilidade e preço na hora.</p>
        <p style={P(14)}>O site traz o portfólio completo de peças DAF e TRP: clientes de todo o Brasil recebem as peças onde estiverem. Basta filtrar, adicionar ao carrinho e comprar.</p>
        <p style={{ ...P(0), color: '#fff', fontWeight: 600 }}>Disponível 24 h por dia, 7 dias por semana — no smartphone, computador ou tablet.</p>
      </Cartao>
    </SlideFachada>
  )
}

// ─── 13. Catálogo eletrônico TRP ────────────────────────────────────────────
function CatalogoTrp() {
  return (
    <SlideFachada titulo="Catálogo eletrônico TRP" linha={330}>
      <CartaoFoto src={trpCatalogo} x={96} y={170} w={520} h={290} branco />
      <div style={{ position: 'absolute', left: 96, top: 480, width: 520, textAlign: 'center', fontSize: 17 }}>
        <LinkExterno href="https://www.trp.eu/pt-BR">trp.eu/pt-BR</LinkExterno>
      </div>
      <Cartao x={646} y={170} w={574} h={330} style={{ padding: '34px 38px', fontSize: 17, lineHeight: 1.6 }}>
        <ItemCheck claro icone={26} tamanho={17}>
          <p style={P(18)}>O catálogo de peças TRP conta com <b style={{ color: COR.bege }}>mais de 5.000 peças multimarcas</b>, todas com 1 ano de garantia nacional e sem limite de quilometragem.</p>
          <p style={P(0)}>Com navegação simples, é possível buscar, filtrar e visualizar as peças, conferir informações técnicas e encontrar a concessionária DAF mais próxima.</p>
        </ItemCheck>
      </Cartao>
    </SlideFachada>
  )
}

// ─── 14. Disponibilidade de peças ───────────────────────────────────────────
function CirculoMarca({ cx, cy, r, anel, cor, logo, logoW, titulo, sub, rotuloY }) {
  return (
    <>
      <div style={{ position: 'absolute', left: cx - r, top: cy - r, width: r * 2, height: r * 2, borderRadius: '50%', background: '#fff', border: `${anel}px solid ${cor}`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 14px 34px rgba(0,0,0,.45)' }}>
        <img src={logo} alt="" style={{ width: logoW }} />
      </div>
      <div style={{ position: 'absolute', left: cx - 160, top: rotuloY, width: 320, textAlign: 'center' }}>
        <div style={{ color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 21 }}>{titulo}</div>
        <div style={{ color: COR.bege, fontSize: 16 }}>{sub}</div>
      </div>
    </>
  )
}

function DisponibilidadePecas() {
  return (
    <SlideFachada titulo="Disponibilidade de peças" linha={330}>
      <div style={{ ...sangrar(0, 300, 1280, 130), background: 'rgba(43,123,192,.40)', borderTop: '1px solid rgba(240,207,160,.25)', borderBottom: '1px solid rgba(240,207,160,.25)' }} />
      <CirculoMarca cx={310} cy={365} r={140} anel={18} cor="#6AB3C2" logo={logoPaccar} logoW={200} titulo="Peças Genuínas PACCAR" sub="Peças para o motor PACCAR" rotuloY={525} />
      <CirculoMarca cx={970} cy={365} r={140} anel={18} cor="#6AB3C2" logo={logoTrpGrande} logoW={180} titulo="Peças Multimarcas TRP" sub="Para caminhões, carretas e ônibus" rotuloY={525} />
      <CirculoMarca cx={640} cy={372} r={195} anel={34} cor={COR.bege} logo={logoDaf} logoW={235} titulo="Peças Genuínas DAF" sub="Peças para veículos DAF" rotuloY={590} />
    </SlideFachada>
  )
}

// ─── 15–19. Peças ───────────────────────────────────────────────────────────
function PaccarParts() {
  return (
    <SlideFachada titulo="PACCAR Parts" linha={260}>
      <CartaoFoto src={paccarPartsLinhas} x={96} y={160} w={520} h={300} branco />
      <Cartao x={646} y={160} w={574} h={380} style={{ padding: '34px 38px', fontSize: 17, lineHeight: 1.6 }}>
        <ItemCheck claro icone={26} tamanho={17}>
          <p style={P(18)}>A <b style={{ color: COR.bege }}>PACCAR Parts</b> é a fornecedora líder em peças de alta qualidade para veículos pesados e extrapesados, com serviços e soluções de suporte desenvolvidos em torno das necessidades do transporte profissional.</p>
          <p style={P(0)}>Atinge os mais altos padrões de eficiência de distribuição, serviço e suporte comercial no mercado brasileiro, em estreita cooperação com fornecedores estratégicos e concessionários DAF.</p>
        </ItemCheck>
      </Cartao>
    </SlideFachada>
  )
}

function PecasPaccar() {
  return (
    <SlideFachada titulo="Peças Genuínas PACCAR" linha={330}>
      <CartaoFoto src={paccarCaixa} x={96} y={170} w={440} h={300} branco />
      <Cartao x={566} y={150} w={654} h={470} style={{ padding: '30px 36px', fontSize: 16.5, lineHeight: 1.6 }}>
        <ItemCheck claro icone={26} tamanho={16.5}>
          <p style={P(14)}>A DAF conta com uma linha completa de peças genuínas para o motor exclusivo <b style={{ color: COR.bege }}>PACCAR MX13</b>, garantindo qualidade e desempenho em qualquer aplicação.</p>
          <ListaVisto tamanho={16.5} itens={['Qualidade premium, valor e performance', 'Peças de motores']} />
          <div style={{ ...SUBTITULO, marginTop: 18 }}>Desempenho</div>
          <p style={P(0)}>Materiais de primeira linha trazem alta confiança e durabilidade ao motor PACCAR — e aumentam o seu desempenho.</p>
        </ItemCheck>
      </Cartao>
    </SlideFachada>
  )
}

function PecasDaf() {
  return (
    <SlideFachada titulo="Peças Genuínas DAF" linha={330}>
      <CartaoFoto src={dafPecas} x={96} y={170} w={440} h={300} />
      <Cartao x={566} y={150} w={654} h={470} style={{ padding: '30px 36px', fontSize: 16, lineHeight: 1.6 }}>
        <ItemCheck claro icone={26} tamanho={16}>
          <p style={P(14)}>O desenho preciso de cada peça genuína DAF garante desempenho otimizado, segurança máxima e vida útil prolongada.</p>
          <div style={SUBTITULO}>Benefícios das peças Genuínas DAF</div>
          <p style={P(14)}>Selecionadas junto aos melhores fornecedores globais, seguindo os padrões DAF de qualidade e disponibilidade de entrega.</p>
          <ListaVisto tamanho={16} itens={['Qualidade premium, valor e desempenho', 'Peça genuína DAF ou patenteada', 'Peças vendidas globalmente', 'Embalagem genuína DAF']} />
        </ItemCheck>
      </Cartao>
    </SlideFachada>
  )
}

function AcessoriosDaf() {
  return (
    <SlideFachada titulo="Acessórios Genuínos DAF" linha={330}>
      <CartaoFoto src={dafAcessorios} x={96} y={190} w={520} h={260} branco />
      <Cartao x={646} y={190} w={574} h={300} style={{ padding: '34px 38px', fontSize: 17, lineHeight: 1.6 }}>
        <ItemCheck claro icone={26} tamanho={17} titulo="Funcional e confortável">
          Os caminhões DAF oferecem excelente retorno sobre o investimento, com baixo consumo de combustível, alta qualidade e baixos custos de manutenção. Com a linha de acessórios DAF, você aprimora o desempenho e a aparência do veículo, ajustando o caminhão às suas necessidades.
        </ItemCheck>
      </Cartao>
    </SlideFachada>
  )
}

function PecasTrp() {
  const blocos = [
    ['Qualidade TRP', 'Peças multimarcas que atendem às mais rigorosas exigências de qualidade: todos os produtos passam por testes rigorosos e condições extremas e cumprem as normas do setor.'],
    ['Uma solução para seu veículo', 'Ampla gama de peças de alta qualidade e equipamentos de oficina para todas as marcas de caminhões, ônibus e carretas.'],
    ['Multimarcas e marcas conhecidas', 'Os pontos de venda TRP também têm uma gama completa de peças de marcas conhecidas: o produto certo e o preço justo para cada cliente.'],
    ['Garantia de peças e mão de obra', 'Toda a gama TRP tem garantia total de um ano. Com instalação na oficina TRP, a garantia abrange peças e mão de obra.'],
  ]
  return (
    <SlideFachada titulo="Peças TRP" linha={260}>
      <CartaoFoto src={trpPecas} x={96} y={150} w={440} h={250} />
      <div style={{ position: 'absolute', left: 566, top: 150, width: 654, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        {blocos.map(([t, d]) => (
          <div key={t} style={{ ...VIDRO_F, padding: '18px 20px', height: 222, fontSize: 14, lineHeight: 1.5 }}>
            <div style={{ ...SUBTITULO, fontSize: 17 }}>{t}</div>
            {d}
          </div>
        ))}
      </div>
    </SlideFachada>
  )
}

// ─── 20–21. DAF Multisuporte ────────────────────────────────────────────────
function Multisuporte() {
  return (
    <SlideFachada titulo="DAF Multisuporte" linha={330}>
      <CartaoFoto src={multisuporteLogo} x={96} y={190} w={440} h={240} branco />
      <Cartao x={566} y={150} w={654} h={440} style={{ padding: '30px 36px', fontSize: 16.5, lineHeight: 1.6 }}>
        <ItemCheck claro icone={26} tamanho={16.5}>
          <div style={SUBTITULO}>Produtos para melhor gestão da sua frota</div>
          <p style={P(14)}>Os contratos de manutenção DAF Multisuporte dão ao cliente mais confiabilidade nas manutenções, a um <b style={{ color: COR.bege }}>preço fixo por quilômetro rodado</b>. Você decide o nível de serviço.</p>
          <p style={P(14)}>Você fica sempre informado da manutenção necessária, com o máximo de disponibilidade do veículo — e pode se concentrar na atividade-fim do seu negócio.</p>
          <p style={P(0)}>Uma ferramenta importante para a administração e o planejamento da manutenção dos caminhões DAF.</p>
        </ItemCheck>
      </Cartao>
    </SlideFachada>
  )
}

function PlanoMultisuporte() {
  const planos = [msOleos, msPreventivo, msPleno]
  return (
    <SlideFachada titulo="Plano de manutenção DAF Multisuporte" linha={330}>
      <div style={{ position: 'absolute', left: 96, top: 170, width: 1124, display: 'flex', justifyContent: 'space-between' }}>
        {planos.map(src => (
          <div key={src} style={{ width: 340, height: 360, borderRadius: 16, background: '#fff', border: '1px solid rgba(240,207,160,.3)', boxShadow: '0 12px 28px rgba(0,0,0,.35)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, boxSizing: 'border-box' }}>
            <img src={src} alt="" style={{ width: '100%' }} />
          </div>
        ))}
      </div>
    </SlideFachada>
  )
}

// ─── 22–25. Clientes ────────────────────────────────────────────────────────
function NossosClientesAbertura() {
  return (
    <SlideFachada>
      <CartaoFoto src={frotaClientes} x={96} y={110} w={520} h={500} />
      <div style={{ ...DESTAQUE, position: 'absolute', left: 646, top: 210, width: 574, height: 300, borderRadius: 16, padding: '70px 60px' }}>
        <div style={{ color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 40, lineHeight: 1.1 }}>NOSSOS CLIENTES</div>
        <div style={{ marginTop: 14, width: 260, height: 4, background: COR.bege }} />
        <div style={{ marginTop: 22, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 36 }}>CAIOBÁ</div>
      </div>
    </SlideFachada>
  )
}

function TotalClientes() {
  const itens = [['197', 'Clientes'], ['449', 'Veículos vendidos']]
  return (
    <SlideFachada titulo="Nossos clientes" linha={260}>
      <div style={{ position: 'absolute', left: 240, top: 200, width: 800, textAlign: 'center', fontFamily: FONTE_TITULO, color: COR.bege, fontWeight: 700, fontSize: 18, letterSpacing: 2 }}>TOTAL DE CLIENTES CAIOBÁ</div>
      {itens.map(([valor, rotulo], i) => (
        <div key={rotulo} style={{ ...(i === 0 ? { ...DESTAQUE, borderRadius: 16 } : VIDRO_F), position: 'absolute', left: 240 + i * 420, top: 250, width: 380, height: 260, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 96, color: '#fff', lineHeight: 1 }}>{valor}</div>
          <div style={{ fontSize: 20, color: COR.bege, marginTop: 14, fontWeight: 600 }}>{rotulo}</div>
        </div>
      ))}
    </SlideFachada>
  )
}

const MESES = ['jan/20', 'fev/20', 'mar/20', 'abr/20', 'mai/20', 'jun/20', 'jul/20']
const MARCAS = [
  { nome: 'Volvo', cor: '#00B0F0', v: [27.4, 26.8, 37.2, 38.3, 30.0, 23.0, 30.5], total: 29.8 },
  { nome: 'MB', cor: '#00B050', v: [41.1, 21.6, 10.3, 44.7, 20.0, 29.9, 27.6], total: 26.6 },
  { nome: 'DAF', cor: '#FFC000', v: [4.1, 23.7, 6.4, 8.5, 13.8, 19.5, 21.0], total: 15.0 },
  { nome: 'Scania', cor: '#B37FE0', v: [26.0, 11.3, 17.9, 2.1, 16.2, 13.8, 10.5], total: 14.3 },
  { nome: 'Iveco', cor: '#FF5CF0', v: [0.0, 14.4, 16.7, 0.0, 8.8, 2.3, 3.8], total: 7.1 },
  { nome: 'Man', cor: '#C99A6B', v: [1.4, 1.0, 9.0, 4.3, 11.2, 8.0, 6.7], total: 6.0 },
  { nome: 'VW', cor: '#FF4D4D', v: [0.0, 1.0, 2.6, 2.1, 0.0, 3.4, 0.0], total: 1.2 },
]
const pct = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%'

function MarketShare() {
  const dados = MESES.map((m, i) => Object.fromEntries([['mes', m], ...MARCAS.map(b => [b.nome, b.v[i]])]))
  const eixo = { fontSize: 12, fill: 'rgba(255,255,255,.7)' }
  return (
    <SlideFachada titulo="Market share de pesados — 2020" linha={330}>
      <Cartao x={96} y={130} w={1124} h={300} style={{ padding: '14px 18px 6px' }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={dados} margin={{ top: 6, right: 16, bottom: 0, left: -6 }}>
            <CartesianGrid stroke="rgba(255,255,255,.1)" vertical={false} />
            <XAxis dataKey="mes" tick={eixo} axisLine={{ stroke: 'rgba(255,255,255,.25)' }} tickLine={false} />
            <YAxis tickFormatter={v => v + '%'} tick={eixo} axisLine={false} tickLine={false} domain={[0, 50]} ticks={[0, 10, 20, 30, 40, 50]} />
            <Tooltip formatter={(v, n) => [pct(v), n]} contentStyle={{ fontSize: 13, background: '#132028', border: '1px solid rgba(240,207,160,.4)', borderRadius: 8, color: '#fff' }} labelStyle={{ color: COR.bege }} />
            <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: 13, paddingBottom: 4, color: '#fff' }} />
            {MARCAS.map(b => (
              <Line key={b.nome} type="monotone" dataKey={b.nome} stroke={b.cor} strokeWidth={b.nome === 'DAF' ? 4 : 2.2} strokeOpacity={b.nome === 'DAF' ? 1 : 0.85} dot={{ r: 3.5, fill: b.cor }} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </Cartao>
      <Cartao x={96} y={444} w={1124} h={196} style={{ padding: '10px 18px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, color: TXT }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(240,207,160,.35)', color: COR.bege }}>
              <th style={{ textAlign: 'left', padding: '3px 6px', width: 100 }} />
              {MESES.map(m => <th key={m} style={{ padding: '3px 6px', fontWeight: 600 }}>{m}</th>)}
              <th style={{ padding: '3px 6px', fontWeight: 700 }}>TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {MARCAS.map(b => (
              <tr key={b.nome} style={{ borderBottom: '1px solid rgba(255,255,255,.06)', fontWeight: b.nome === 'DAF' ? 700 : 400, background: b.nome === 'DAF' ? 'rgba(255,192,0,.14)' : 'transparent', color: b.nome === 'DAF' ? '#fff' : TXT }}>
                <td style={{ padding: '2px 6px' }}><span style={{ display: 'inline-block', width: 18, height: 3, background: b.cor, marginRight: 8, verticalAlign: 3 }} />{b.nome}</td>
                {b.v.map((v, i) => <td key={i} style={{ textAlign: 'center', padding: '2px 6px' }}>{pct(v)}</td>)}
                <td style={{ textAlign: 'center', padding: '2px 6px', fontWeight: 700 }}>{pct(b.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Cartao>
    </SlideFachada>
  )
}

// Principais clientes: nome do proprietário e telefone do original NÃO entram
// (dados pessoais ficariam no código do site, acessível sem login).
const CLIENTES = [
  ['LONTANO TRANSPORTES EIRELI', 90], ['RODOMAIOR TRANSPORTES LTDA', 26], ['GS LOGISTICA LTDA', 19],
  ['TRANSPORTADORA SANTA IZABEL LTDA', 6], ['CENZE', 5], ['ZERO HUM LOGISTICA E TRANSPORTES LTDA - EPP', 12],
  ['MS TRANSPORTES LTDA', 10], ['CEZAR QUEIROZ EIRELI', 7], ['CONSTRUPEDRA MATERIAIS PARA CONSTRUCAO EIRELI-EPP', 4],
  ['BOTTAN & CIA LTDA', 5], ['C.S. MENDES TRANSPORTES LTDA', 7], ['RODOBELO TRANSPORTES RODOVIARIOS LTDA', 5],
  ['TRANSPORTADORA RODOMASTER LTDA', 5], ['TRENTIN & TRENTIN TRANSPORTES LTDA', 4], ['PAJOARA INDUSTRIA E COMERCIO LTDA', 7],
]

function PrincipaisClientes() {
  return (
    <SlideFachada titulo="Principais clientes" linha={330}>
      <Cartao x={96} y={130} w={820} h={510} style={{ padding: '10px 14px', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
          <thead>
            <tr style={{ color: COR.bege, textAlign: 'left', borderBottom: '1px solid rgba(240,207,160,.35)' }}>
              <th style={{ padding: '7px 10px' }}>CLIENTE</th>
              <th style={{ padding: '7px 10px', textAlign: 'center', width: 70 }}>MODELO</th>
              <th style={{ padding: '7px 10px', textAlign: 'center', width: 90 }}>QUANT.</th>
            </tr>
          </thead>
          <tbody>
            {CLIENTES.map(([nome, qtd], i) => (
              <tr key={nome} style={{ background: i % 2 ? 'transparent' : 'rgba(255,255,255,.04)', color: TXT }}>
                <td style={{ padding: '5.5px 10px' }}>{nome}</td>
                <td style={{ padding: '5.5px 10px', textAlign: 'center' }}>XF</td>
                <td style={{ padding: '5.5px 10px', textAlign: 'center', fontWeight: 700, color: '#fff' }}>{qtd}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Cartao>
      <div style={{ ...DESTAQUE, position: 'absolute', left: 946, top: 130, width: 274, borderRadius: 16, color: '#fff', textAlign: 'center', padding: '34px 16px' }}>
        <div style={{ fontSize: 66, fontWeight: 700, lineHeight: 1, fontFamily: FONTE_TITULO }}>{CLIENTES.reduce((s, [, q]) => s + q, 0)}</div>
        <div style={{ fontSize: 15, marginTop: 10, color: COR.bege, fontWeight: 600 }}>caminhões XF<br />nos 15 principais clientes</div>
      </div>
    </SlideFachada>
  )
}

// ─── 26–27. Encerramento ────────────────────────────────────────────────────
function SigaDaf() {
  const links = [
    [Facebook, 'facebook.com/DAFcaminhoes', 'https://www.facebook.com/DAFcaminhoes'],
    [Instagram, 'instagram.com/dafcaminhoes', 'https://www.instagram.com/dafcaminhoes'],
    [Globe, 'caiobatrucks.com.br', 'https://caiobatrucks.com.br'],
    [Instagram, 'instagram.com/dafcaiobatrucks', 'https://www.instagram.com/dafcaiobatrucks'],
    [Facebook, 'facebook.com/caiobatrucks', 'https://www.facebook.com/caiobatrucks'],
  ]
  return (
    <SlideFachada titulo="Siga a DAF" linha={260}>
      <div style={{ position: 'absolute', left: 0, top: 170, width: 1280, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
        {links.map(([Icone, t, url]) => (
          <a key={url} href={url} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
            style={{ ...VIDRO_F, borderRadius: 999, display: 'flex', alignItems: 'center', gap: 14, padding: '9px 20px 9px 9px', width: 460, fontSize: 19, color: '#fff', textDecoration: 'none', cursor: 'pointer' }}>
            <span style={{ width: 42, height: 42, borderRadius: '50%', background: '#2B7BC0', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icone size={21} color="#fff" /></span>
            <span style={{ flex: 1 }}>{t}</span>
            <ExternalLink size={17} color={COR.bege} />
          </a>
        ))}
      </div>
    </SlideFachada>
  )
}

function Obrigado() {
  const linha = { display: 'flex', alignItems: 'flex-start', gap: 16, color: COR.bege, fontSize: 20, lineHeight: 1.5, fontWeight: 600 }
  const icone = { width: 36, height: 36, borderRadius: '50%', border: `2px solid ${COR.bege}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }
  return (
    <SlideFachada>
      <div style={{ ...DESTAQUE, position: 'absolute', left: 96, top: 130, width: 620, height: 460, borderRadius: 16, padding: '56px 56px' }}>
        <div style={{ color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 60 }}>OBRIGADO!</div>
        <div style={{ marginTop: 12, width: 260, height: 4, background: COR.bege }} />
        <div style={{ ...linha, marginTop: 46 }}>
          <span style={{ ...icone, marginTop: 2 }}><MapPin size={18} /></span>
          <div><span style={{ color: '#fff' }}>CAIOBÁ TRUCKS</span><br />Av. Zilá Correa Machado, 2281<br />Campo Grande – MS</div>
        </div>
        <div style={{ ...linha, marginTop: 16 }}>
          <span style={icone}><Phone size={17} /></span>
          <div>+55 67 9 99691 6420 · (67) 4141 7271</div>
        </div>
      </div>
      <div style={{ position: 'absolute', left: 760, top: 330, width: 460, textAlign: 'center' }}>
        <LinkExterno href="https://caiobatrucks.com.br" style={{ fontSize: 30, fontFamily: FONTE_TITULO, fontWeight: 700, color: '#fff' }}>caiobatrucks.com.br</LinkExterno>
      </div>
    </SlideFachada>
  )
}

export default {
  slug: 'gestao-pos-vendas-motos',
  titulo: 'Gestão de Pós-Vendas',
  descricao: 'Organização da empresa, estrutura, serviços, peças, contratos de manutenção e clientes da Caiobá Trucks.',
  categoria: 'Pós-Vendas',
  empresa: 'Caiobá Motos',
  // secao = título no índice da apresentação (botão lateral do player);
  // titulo = subtítulo (o slide). Slides seguidos com a mesma seção ficam agrupados.
  slides: [
    { secao: 'Capa', titulo: 'Gestão de Pós-Vendas', Componente: Capa },
    { secao: 'Imersão em Gestão de Indicadores', titulo: 'O que será demonstrado', Componente: Imersao },
    { secao: 'Organização da Empresa', titulo: 'Organograma', Componente: Organograma },
    { secao: 'Organização da Empresa', titulo: 'Hildemar — atribuições e foco', Componente: Atribuicoes },
    { secao: 'Organização da Empresa', titulo: 'Sobre o Grupo Caiobá', Componente: Sobre },
    { secao: 'Agendamento de Serviços', titulo: 'Agendamento de Serviços', Componente: CapaAgendamento, capa: true },
    { secao: 'Auditoria de O.S. em Aberto', titulo: 'Auditoria de Ordens de Serviço em Aberto', Componente: CapaAuditoriaOS, capa: true },
    { secao: 'Auditoria de O.S. em Aberto', titulo: 'Onde acessar?', Componente: AuditoriaOSCaminho },
    { secao: 'Auditoria de O.S. em Aberto', titulo: 'KPIs', Componente: AuditoriaOSOQueE },
    { secao: 'Auditoria de O.S. em Aberto', titulo: 'Para que serve?', Componente: AuditoriaOSParaQueServe },
    { secao: 'Auditoria de O.S. em Aberto', titulo: 'Regras', Componente: AuditoriaOSPilares },
    { secao: 'Auditoria de O.S. em Aberto', titulo: 'Fluxograma da Auditoria', Componente: AuditoriaOSFluxograma },
    { secao: 'Auditoria de O.S. em Aberto', titulo: 'Procedimentos', Componente: AuditoriaOSPreenchimento },
    { secao: 'Auditoria de O.S. em Aberto', titulo: 'Aplicativo para as fotos', Componente: AuditoriaOSAppFotos },
    { secao: 'Auditoria de O.S. em Aberto', titulo: 'Fechamento de ciclo', Componente: AuditoriaOSFechamento },
    { secao: 'Contas a Receber HONDA', titulo: 'Contas a Receber HONDA', Componente: CapaContasReceberHonda, capa: true },
    { secao: 'Contas a Receber HONDA', titulo: 'Onde acessar?', Componente: ContasReceberCaminho },
    { secao: 'Contas a Receber HONDA', titulo: 'KPIs', Componente: ContasReceberOQueE },
    { secao: 'Contas a Receber HONDA', titulo: 'Para que serve?', Componente: ContasReceberComoFunciona },
    { secao: 'Contas a Receber HONDA', titulo: 'Regras', Componente: ContasReceberProcedimentos },
    { secao: 'Contas a Receber HONDA', titulo: 'Procedimentos', Componente: ContasReceberPreenchimento },
    { secao: 'Indicadores de Produtividade e Eficiência', titulo: 'Indicadores de Produtividade e Eficiência', Componente: CapaProdutividade, capa: true },
    { secao: 'Indicadores de Produtividade e Eficiência', titulo: 'Onde acessar?', Componente: ProdutividadeCaminho },
    { secao: 'Indicadores de Produtividade e Eficiência', titulo: 'KPIs', Componente: ProdutividadeKpis },
    { secao: 'Indicadores de Produtividade e Eficiência', titulo: 'Para que serve?', Componente: ProdutividadeParaQueServe },
    { secao: 'Indicadores de Produtividade e Eficiência', titulo: 'Regras', Componente: ProdutividadeRegras },
    { secao: 'Indicadores de Produtividade e Eficiência', titulo: 'Fluxograma dos Indicadores', Componente: ProdutividadeFluxograma },
    { secao: 'Indicadores de Produtividade e Eficiência', titulo: 'Percurso das Horas', Componente: ProdutividadePercurso },
    { secao: 'Possibilidades - Sintonia do Dia', titulo: 'Possibilidades - Sintonia do Dia', Componente: CapaSintonia, capa: true },
    { secao: 'Possibilidades - Sintonia do Dia', titulo: 'Onde acessar?', Componente: SintoniaCaminho },
    { secao: 'Possibilidades - Sintonia do Dia', titulo: 'KPIs', Componente: SintoniaKpis },
    { secao: 'Possibilidades - Sintonia do Dia', titulo: 'Para que serve?', Componente: SintoniaParaQueServe },
    { secao: 'Comissões Pós-Vendas', titulo: 'Comissões Pós-Vendas', Componente: CapaComissoes, capa: true },
    { secao: 'Comissões Pós-Vendas', titulo: 'Onde acessar?', Componente: ComissoesCaminho },
    { secao: 'Comissões Pós-Vendas', titulo: 'Para que serve?', Componente: ComissoesParaQueServe },
    { secao: 'Comissões Pós-Vendas', titulo: 'Políticas e regras', Componente: ComissoesPoliticas },
    { secao: 'Comissões Pós-Vendas', titulo: 'Regras de comissionamento', Componente: ComissoesRegras },
  ],
}
