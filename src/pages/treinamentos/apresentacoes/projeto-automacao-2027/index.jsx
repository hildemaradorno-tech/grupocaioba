import React from 'react'
import {
  Bot, FileInput, Receipt, Package, ScanLine, Warehouse, BrainCircuit, Workflow, Network, ShoppingCart,
  Clock, AlertTriangle, Users, Target, Flag, Rocket, Building2, FileCheck2, Boxes, Database, PlugZap,
  Gauge, LineChart, ShieldCheck, FolderOpen, Play, ArrowRight, CheckCircle, FileText, MessageSquare, ExternalLink, Tablet, ClipboardCheck, Sparkles, Braces, UserCheck, ClipboardList, Settings2, GraduationCap, Activity,
} from 'lucide-react'
import logoCaioba from '../../../../assets/apresentacoes/gestao-pos-vendas/logo-caioba-grupo.png'
import imgBaseConhecimento from '../../../../assets/apresentacoes/gestao-pos-vendas/roberty-consulta-agente.png'

// Apresentação "Projeto Automação 2.0 — 2027" (Caiobá Trucks e Caiobá Motos), para a Diretoria.
// Tema próprio: fundo azul-marinho, destaques ciano (tecnologia) e dourado (marca Caiobá).
// Palco fixo 1280 × 720; sangrar() estica fundos até a borda real da tela (ver Palco.jsx).

const COR = {
  fundoA: '#081322',
  fundoB: '#0E2442',
  ciano: '#2EC4D6',
  cianoEscuro: '#127C8C',
  ouro: '#E8B04A',
  texto: 'rgba(255,255,255,.90)',
  suave: 'rgba(255,255,255,.62)',
  linha: 'rgba(255,255,255,.12)',
}
const FONTE_TITULO = 'Montserrat, "Segoe UI", Arial, sans-serif'
const FONTE_TEXTO = '"Segoe UI", Montserrat, Arial, sans-serif'

const SX = 'var(--sx, 0px)'
const SY = 'var(--sy, 0px)'
function sangrar(x, y, w, h) {
  const l = x <= 0, r = x + w >= 1280, t = y <= 0, b = y + h >= 720
  return {
    position: 'absolute',
    left: l ? `calc(${x}px - ${SX})` : x,
    top: t ? `calc(${y}px - ${SY})` : y,
    width: `calc(${w}px${l ? ` + ${SX}` : ''}${r ? ` + ${SX}` : ''})`,
    height: `calc(${h}px${t ? ` + ${SY}` : ''}${b ? ` + ${SY}` : ''})`,
  }
}

// Fundo padrão: degradê marinho + grade técnica suave + brilho ciano; logo do Grupo Caiobá no canto.
function Fundo({ semLogo = false }) {
  return (
    <>
      <div style={{ ...sangrar(0, 0, 1280, 720), background: `radial-gradient(ellipse 60% 70% at 85% 10%, rgba(46,196,214,.16), rgba(46,196,214,0) 60%), radial-gradient(ellipse 50% 60% at 5% 100%, rgba(232,176,74,.10), rgba(232,176,74,0) 60%), linear-gradient(150deg, ${COR.fundoB} 0%, ${COR.fundoA} 70%)` }} />
      <div style={{ ...sangrar(0, 0, 1280, 720), backgroundImage: 'linear-gradient(rgba(255,255,255,.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
      {!semLogo && <img src={logoCaioba} alt="Grupo Caiobá" draggable={false} style={{ position: 'absolute', right: `calc(40px - ${SX})`, bottom: `calc(26px - ${SY})`, width: 120, filter: 'brightness(0) invert(1)', opacity: 0.9 }} />}
    </>
  )
}

function Slide({ children, semLogo }) {
  return (
    <div style={{ position: 'absolute', inset: 0, fontFamily: FONTE_TEXTO, color: COR.texto }}>
      <Fundo semLogo={semLogo} />
      {children}
    </div>
  )
}

// Cabeçalho dos slides: sobretítulo (seção) em ciano + título branco + traço dourado.
function Cabecalho({ secao, titulo }) {
  return (
    <div style={{ position: 'absolute', left: 80, top: 38, width: 1120 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, color: COR.ciano, fontFamily: FONTE_TITULO, fontWeight: 800, fontSize: 34, letterSpacing: 2, lineHeight: 1.1, textShadow: '0 0 18px rgba(46,196,214,.35)' }}>
        <span style={{ width: 6, height: 34, borderRadius: 3, background: COR.ciano, flexShrink: 0 }} /> {secao.toUpperCase()}
      </div>
      {titulo && <div style={{ marginTop: 8, marginLeft: 22, color: 'rgba(255,255,255,.88)', fontFamily: FONTE_TITULO, fontWeight: 600, fontSize: 22, lineHeight: 1.2 }}>{titulo}</div>}
      <div style={{ marginTop: 12, marginLeft: 22, width: 70, height: 3, background: COR.ouro }} />
    </div>
  )
}

const VIDRO = { background: 'rgba(255,255,255,.05)', border: `1px solid ${COR.linha}`, borderRadius: 14, boxSizing: 'border-box', backdropFilter: 'blur(4px)' }

function Icone({ I, cor = COR.ciano, tam = 48 }) {
  return (
    <span style={{ width: tam, height: tam, borderRadius: tam * 0.27, flexShrink: 0, background: `${cor}22`, border: `1.5px solid ${cor}66`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <I size={tam * 0.5} color={cor} strokeWidth={1.8} />
    </span>
  )
}

// Fluxo em etapas (caixas ligadas por seta)
function Fluxo({ etapas, top, cor = COR.ciano }) {
  return (
    <div style={{ position: 'absolute', left: 80, top, width: 1120, display: 'flex', alignItems: 'stretch', gap: 10 }}>
      {etapas.map(([I, t, d], i) => (
        <React.Fragment key={t}>
          {i > 0 && <div style={{ display: 'flex', alignItems: 'center' }}><ArrowRight size={22} color={COR.ouro} /></div>}
          <div style={{ ...VIDRO, flex: 1, padding: '16px 14px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <Icone I={I} cor={cor} tam={44} />
            <div style={{ marginTop: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 15.5 }}>{t}</div>
            <div style={{ marginTop: 6, color: COR.suave, fontSize: 13, lineHeight: 1.35 }}>{d}</div>
          </div>
        </React.Fragment>
      ))}
    </div>
  )
}

function Ganhos({ itens, top }) {
  return (
    <div style={{ position: 'absolute', left: 80, top, width: 1120, display: 'grid', gridTemplateColumns: `repeat(${itens.length}, 1fr)`, gap: 14 }}>
      {itens.map(t => (
        <div key={t} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, color: COR.texto, fontSize: 15, lineHeight: 1.4 }}>
          <CheckCircle size={20} color={COR.ouro} style={{ flexShrink: 0, marginTop: 1 }} /> {t}
        </div>
      ))}
    </div>
  )
}

// ─── 1. Capa ────────────────────────────────────────────────────────────────
function Capa() {
  return (
    <Slide semLogo>
      <div style={{ position: 'absolute', left: 80, top: 70 }}>
        <img src={logoCaioba} alt="Grupo Caiobá" draggable={false} style={{ display: 'block', width: 200, filter: 'brightness(0) invert(1)' }} />
      </div>
      <div style={{ position: 'absolute', left: 80, top: 200, width: 760 }}>
        <span style={{ display: 'inline-block', padding: '7px 18px', border: `1.5px solid ${COR.ouro}`, borderRadius: 999, color: COR.ouro, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 14, letterSpacing: 4 }}>APRESENTAÇÃO</span>
        <div style={{ marginTop: 26, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 800, fontSize: 70, lineHeight: 1.02 }}>
          Projeto<br />Automação <span style={{ color: COR.ciano }}>2.0</span>
        </div>
        <div style={{ marginTop: 22, width: 90, height: 4, background: COR.ouro }} />
        <div style={{ marginTop: 22, color: COR.texto, fontSize: 21, lineHeight: 1.5 }}>
          Automação inteligente dos processos administrativos, de compras e de estoque — com robôs, IA e integração via API.
        </div>
      </div>
      {/* ano em destaque */}
      <div style={{ position: 'absolute', right: 90, top: 210, textAlign: 'right' }}>
        <div style={{ color: 'rgba(46,196,214,.16)', fontFamily: FONTE_TITULO, fontWeight: 800, fontSize: 210, lineHeight: 1, letterSpacing: -6 }}>2027</div>
        <div style={{ marginTop: 6, display: 'inline-flex', alignItems: 'center', gap: 10, color: COR.ciano, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 16, letterSpacing: 3 }}>
          <Bot size={22} color={COR.ciano} /> ROBÔS · IA · API
        </div>
      </div>
    </Slide>
  )
}

// ─── 4. Objetivo ────────────────────────────────────────────────────────────
function Objetivo() {
  return (
    <Slide>
      <Cabecalho secao="01 · Objetivo" titulo="Visão futura" />
      {/* objetivo principal em destaque */}
      <div style={{ position: 'absolute', left: 80, top: 190, width: 1120, boxSizing: 'border-box', padding: '40px 50px', borderRadius: 20, background: 'linear-gradient(135deg, rgba(46,196,214,.20) 0%, rgba(14,36,66,.85) 55%, rgba(232,176,74,.14) 100%)', border: `1.5px solid ${COR.ciano}88`, boxShadow: '0 24px 60px rgba(0,0,0,.5), 0 0 40px rgba(46,196,214,.15)' }}>
        <div style={{ color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 34, lineHeight: 1.4 }}>
          Automatizar, <span style={{ color: COR.ouro }}>de ponta a ponta</span>, os lançamentos administrativos, as compras e o estoque de peças de todo o <span style={{ color: COR.ciano }}>Grupo Caiobá</span> — com robôs e IA orquestrados pela plataforma Roberty — e disponibilizar aos colaboradores uma <span style={{ color: COR.ouro }}>base de conhecimento</span> que oriente os procedimentos.
        </div>
      </div>
    </Slide>
  )
}

// Cartão de automação no estilo das vitrines da Roberty (área, título, descrição e tecnologias)
const TAG_COR = { IDP: '#C98A1E', AI: '#6D28D9', RPA: '#1D4ED8' }
function CartaoAutomacao({ x, y, w, area, titulo, texto, tags }) {
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: w, boxSizing: 'border-box', padding: '20px 22px 22px', borderRadius: 14, background: 'rgba(6,10,18,.85)', border: '1px solid rgba(59,130,246,.55)', boxShadow: '0 16px 36px rgba(0,0,0,.45)', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <span style={{ fontFamily: 'Consolas, "Courier New", monospace', fontSize: 14, letterSpacing: 2.5, color: 'rgba(255,255,255,.65)' }}>{area.toUpperCase()}</span>
        <span style={{ marginLeft: 'auto', width: 9, height: 9, borderRadius: '50%', background: '#22C55E', boxShadow: '0 0 8px #22C55E' }} />
      </div>
      <div style={{ marginTop: 10, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 21 }}>{titulo}</div>
      <div style={{ marginTop: 8, color: 'rgba(255,255,255,.78)', fontSize: 15.5, lineHeight: 1.5 }}>{texto}</div>
      <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
        {tags.map(t => <span key={t} style={{ padding: '4px 10px', borderRadius: 6, background: TAG_COR[t] || COR.cianoEscuro, color: '#fff', fontFamily: 'Consolas, "Courier New", monospace', fontWeight: 700, fontSize: 13 }}>{t}</span>)}
      </div>
      <span style={{ position: 'absolute', left: 0, bottom: 0, width: '22%', height: 3, background: COR.ciano }} />
    </div>
  )
}

// ─── 6. Frente 1: Fiscal e Financeiro ───────────────────────────────────────
function FrenteFiscal() {
  return (
    <Slide>
      <Cabecalho secao="Automação de Lançamento de Documentos" titulo="Documentos lançados automaticamente" />
      <CartaoAutomacao x={80} y={410} w={600} area="Contas a pagar" titulo="Nota fiscal de entrada"
        texto="A NF-e chega por e-mail, o IDP lê a nota, o agente confere com o pedido e o robô lança no sistema de gestão."
        tags={['IDP', 'AI', 'RPA']} />
      <div style={{ position: 'absolute', left: 740, top: 425, width: 460 }}>
        {['Fim da digitação manual de documentos', 'Validação antes de lançar', 'Exceções vão para a pessoa certa'].map(t => (
          <div key={t} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginTop: 14, color: COR.texto, fontSize: 17, lineHeight: 1.4 }}>
            <CheckCircle size={21} color={COR.ouro} style={{ flexShrink: 0, marginTop: 1 }} /> {t}
          </div>
        ))}
      </div>
      {/* IDP da Roberty */}
      <div style={{ position: 'absolute', left: 80, top: 170, width: 1120, boxSizing: 'border-box', padding: '20px 26px', borderRadius: 14, background: 'linear-gradient(90deg, rgba(6,8,12,.92) 0%, rgba(43,30,12,.85) 100%)', border: '1px solid rgba(201,138,30,.35)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ padding: '6px 12px', borderRadius: 8, background: '#C98A1E', color: '#fff', fontFamily: 'Consolas, "Courier New", monospace', fontWeight: 700, fontSize: 18 }}>IDP</span>
          <span style={{ color: '#E8B871', fontFamily: 'Consolas, "Courier New", monospace', fontWeight: 600, fontSize: 18, letterSpacing: 3 }}>PROCESSAMENTO INTELIGENTE DE DOCUMENTOS</span>
        </div>
        <p style={{ margin: '16px 0 0', color: COR.texto, fontSize: 19, lineHeight: 1.55 }}>
          Notas fiscais, boletos, contratos e comprovantes passam por um pipeline visual de quatro estágios. O resultado sai conferido contra os seus sistemas, pronto para o próximo robô ou agente.
        </p>
        <a href="https://www.roberty.app/plataforma/idp/" target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
          style={{ marginTop: 16, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 16px', borderRadius: 999, border: '1.5px solid #C98A1E', color: '#E8B871', fontWeight: 700, fontSize: 15, textDecoration: 'none', cursor: 'pointer' }}>
          Conhecer o IDP da Roberty <ExternalLink size={15} />
        </a>
      </div>
    </Slide>
  )
}

// ─── 7. Frente 2: Compras ───────────────────────────────────────────────────
function FrenteCompras() {
  return (
    <Slide>
      <Cabecalho secao="Automação do Pedido de Compras" titulo="Pedido de compra de mercadorias" />
      <div style={{ ...VIDRO, position: 'absolute', left: 80, top: 170, width: 1120, padding: '24px 28px' }}>
        <p style={{ margin: 0, color: COR.texto, fontSize: 19, lineHeight: 1.6 }}>
          O pedido de compra passa a ser lançado pelo robô a partir da necessidade aprovada — sem redigitação e com rastreio do pedido até a entrada da nota.
        </p>
      </div>
      <CartaoAutomacao x={80} y={330} w={600} area="Suprimentos" titulo="Pedido de compra"
        texto="O pedido chega pela API, o agente de IA define a prioridade e o robô cria o pedido no sistema de gestão."
        tags={['AI', 'RPA']} />
      <div style={{ position: 'absolute', left: 740, top: 345, width: 460 }}>
        {['Pedido e nota conferidos automaticamente', 'Menos divergência de preço e quantidade', 'Histórico completo de cada compra'].map(t => (
          <div key={t} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginTop: 14, color: COR.texto, fontSize: 17, lineHeight: 1.4 }}>
            <CheckCircle size={21} color={COR.ouro} style={{ flexShrink: 0, marginTop: 1 }} /> {t}
          </div>
        ))}
      </div>
    </Slide>
  )
}

// ─── 8. Frente 3: Estoque de peças ──────────────────────────────────────────
function FrenteEstoque() {
  const etapas = [[Package, 'Recebimento'], [ScanLine, 'Conferência'], [Warehouse, 'Alocação']]
  const necessidades = [[Tablet, 'Equipamentos'], [Settings2, 'Configurações e parametrizações'], [GraduationCap, 'Treinamento'], [Activity, 'Acompanhamento/Suporte']]
  return (
    <Slide>
      <Cabecalho secao="Digitalização e Automação do Estoque de Peças" titulo="Do recebimento à prateleira, digital" />
      {/* digitalização do estoque */}
      <div style={{ ...VIDRO, position: 'absolute', left: 80, top: 165, width: 1120, padding: '20px 26px' }}>
        <p style={{ margin: 0, color: COR.texto, fontSize: 18.5, lineHeight: 1.55 }}>
          Digitalização completa do estoque de peças: <b style={{ color: '#fff' }}>leitores de código de barras</b> e <b style={{ color: '#fff' }}>tablets</b> na conferência e na auditoria, com equipamentos que permitem conferir as mercadorias com <b style={{ color: COR.ouro }}>mais facilidade, rapidez e segurança</b>.
        </p>
        <div style={{ marginTop: 14, display: 'flex', gap: 10 }}>
          {[[ScanLine, 'Leitores de código de barras / QR Code'], [Tablet, 'Tablets']].map(([I, t]) => (
            <span key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '7px 14px', borderRadius: 999, background: 'rgba(46,196,214,.12)', border: `1px solid ${COR.ciano}55`, color: '#fff', fontWeight: 600, fontSize: 14.5 }}>
              <I size={16} color={COR.ciano} /> {t}
            </span>
          ))}
        </div>
      </div>

      {/* etapas */}
      <div style={{ position: 'absolute', left: 80, top: 335, width: 1120, display: 'flex', alignItems: 'stretch', gap: 14 }}>
        {etapas.map(([I, t], i) => (
          <React.Fragment key={t}>
            {i > 0 && <div style={{ display: 'flex', alignItems: 'center' }}><ArrowRight size={30} color={COR.ouro} /></div>}
            <div style={{ ...VIDRO, flex: 1, padding: '22px 24px', display: 'flex', alignItems: 'center', gap: 18 }}>
              <Icone I={I} tam={62} />
              <div>
                <div style={{ color: COR.ouro, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 13, letterSpacing: 3 }}>ETAPA {i + 1}</div>
                <div style={{ color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 27 }}>{t}</div>
              </div>
            </div>
          </React.Fragment>
        ))}
      </div>

      {/* necessidades */}
      <div style={{ position: 'absolute', left: 80, top: 490, width: 1120 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: COR.ouro, fontFamily: FONTE_TITULO, fontWeight: 800, fontSize: 15, letterSpacing: 3 }}>
          <span style={{ width: 28, height: 2, background: COR.ouro }} /> NECESSIDADES
        </div>
        <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
          {necessidades.map(([I, t], i) => (
            <div key={t} style={{ padding: '16px 18px', borderRadius: 12, background: 'rgba(232,176,74,.08)', border: '1px solid rgba(232,176,74,.35)', display: 'flex', alignItems: 'center', gap: 14, minHeight: 74, boxSizing: 'border-box' }}>
              <span style={{ color: COR.ouro, fontFamily: FONTE_TITULO, fontWeight: 800, fontSize: 26, width: 22 }}>{i + 1}</span>
              <I size={24} color={COR.ouro} strokeWidth={1.8} style={{ flexShrink: 0 }} />
              <span style={{ color: '#fff', fontWeight: 600, fontSize: 16, lineHeight: 1.3 }}>{t}</span>
            </div>
          ))}
        </div>
      </div>
    </Slide>
  )
}

// ─── 9. Frente 4: Base de conhecimento ──────────────────────────────────────
function FrenteConhecimento() {
  const roxo = '#8B5CF6'
  return (
    <Slide>
      <Cabecalho secao="Base de Conhecimento com IA (RAG)" titulo="Respostas embasadas nos documentos da operação" />
      {/* Agentes da Roberty */}
      <div style={{ position: 'absolute', left: 80, top: 162, width: 1120, boxSizing: 'border-box', padding: '16px 24px', borderRadius: 14, background: 'linear-gradient(90deg, rgba(6,8,12,.92) 0%, rgba(40,22,70,.85) 100%)', border: '1px solid rgba(139,92,246,.4)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ padding: '6px 12px', borderRadius: 8, background: '#6D28D9', color: '#fff', fontFamily: 'Consolas, "Courier New", monospace', fontWeight: 700, fontSize: 18 }}>AI</span>
          <span style={{ color: '#C4B5FD', fontFamily: 'Consolas, "Courier New", monospace', fontWeight: 600, fontSize: 18, letterSpacing: 3 }}>BASE DE CONHECIMENTO · AGENTES</span>
        </div>
        <p style={{ margin: '10px 0 0', color: COR.texto, fontSize: 17, lineHeight: 1.5 }}>
          Envie políticas, manuais, planilhas e imagens. O conteúdo é indexado e o agente recupera os trechos que respondem ao pedido.
        </p>
        <a href="https://www.roberty.app/plataforma/agentes/" target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
          style={{ marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 14px', borderRadius: 999, border: `1.5px solid ${roxo}`, color: '#C4B5FD', fontWeight: 700, fontSize: 15, textDecoration: 'none', cursor: 'pointer' }}>
          Conhecer os Agentes da Roberty <ExternalLink size={15} />
        </a>
      </div>

      {/* base de conhecimento e consulta (tela da Roberty) */}
      <div style={{ position: 'absolute', left: 80, top: 345, width: 520, borderRadius: 14, overflow: 'hidden', border: '1px solid rgba(139,92,246,.45)', boxShadow: '0 16px 36px rgba(0,0,0,.45)' }}>
        <img src={imgBaseConhecimento} alt="Consulta ao agente com as fontes da resposta" draggable={false} style={{ display: 'block', width: '100%', height: 'auto' }} />
      </div>
      <div style={{ position: 'absolute', left: 680, top: 330, width: 520 }}>
        {['PDF, XLSX, TXT e imagens como fonte de consulta', 'Indexação semântica e recuperação por relevância', 'Status de processamento visível por documento', 'Trechos recuperados registrados em cada resposta'].map(t => (
          <div key={t} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginTop: 8, color: COR.texto, fontSize: 15, lineHeight: 1.35 }}>
            <CheckCircle size={18} color={roxo} style={{ flexShrink: 0, marginTop: 1 }} /> {t}
          </div>
        ))}
      </div>
      {/* quando a resposta foge da regra */}
      <div style={{ position: 'absolute', left: 680, top: 462, width: 520, boxSizing: 'border-box', padding: '14px 16px', borderRadius: 14, background: 'rgba(14,14,16,.85)', border: '1px solid rgba(255,255,255,.10)' }}>
        {[[Sparkles, '#8B5CF6', 'Agente responde com base na política e no histórico'], [Braces, '#F59E0B', 'Saída fora da regra de negócio definida'], [UserCheck, '#EC4899', 'Encaminhado para a equipe responsável']].map(([I, c, t], i) => (
          <React.Fragment key={t}>
            {i > 0 && <div style={{ width: 1.5, height: 10, margin: '0 auto', background: 'rgba(255,255,255,.25)' }} />}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 14px', borderRadius: 10, background: '#0B0B0D', border: '1px solid rgba(255,255,255,.10)', color: '#fff', fontSize: 15 }}>
              <I size={18} color={c} strokeWidth={2} /> {t}
            </div>
          </React.Fragment>
        ))}
      </div>
    </Slide>
  )
}

// ─── 10. Tecnologia: integração com a Roberty ───────────────────────────────
function Tecnologia() {
  const capacidades = [
    [Play, 'Disparar', 'Robôs, projetos de código, agentes e templates de IDP'],
    [Workflow, 'Acompanhar', 'Execuções em andamento e concluídas'],
    [Network, 'Consultar runners', 'Máquinas que executam as automações'],
    [LineChart, 'Indicadores', 'Desempenho das automações e dos agentes'],
    [FolderOpen, 'Arquivos', 'Navegação nos arquivos do workspace'],
  ]
  const caixa = (I, t, d, cor = COR.ciano, destaque = false) => (
    <div style={{ ...VIDRO, padding: '16px 18px', textAlign: 'center', borderColor: destaque ? COR.ciano : COR.linha, background: destaque ? 'rgba(46,196,214,.12)' : VIDRO.background }}>
      <div style={{ display: 'flex', justifyContent: 'center' }}><Icone I={I} cor={cor} tam={44} /></div>
      <div style={{ marginTop: 8, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 16 }}>{t}</div>
      <div style={{ marginTop: 4, color: COR.suave, fontSize: 12.5, lineHeight: 1.35 }}>{d}</div>
    </div>
  )
  return (
    <Slide>
      <Cabecalho secao="Conexão com a Roberty por API" titulo="Integração com sistemas" />
      {/* API pública da Roberty */}
      <div style={{ position: 'absolute', left: 80, top: 162, width: 1120, boxSizing: 'border-box', padding: '16px 24px', borderRadius: 14, background: 'linear-gradient(90deg, rgba(6,8,12,.92) 0%, rgba(10,52,64,.85) 100%)', border: `1px solid ${COR.ciano}66` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <span style={{ padding: '6px 12px', borderRadius: 8, background: COR.cianoEscuro, color: '#fff', fontFamily: 'Consolas, "Courier New", monospace', fontWeight: 700, fontSize: 18 }}>API</span>
          <span style={{ color: '#9BE7F0', fontFamily: 'Consolas, "Courier New", monospace', fontWeight: 600, fontSize: 18, letterSpacing: 3 }}>API PÚBLICA DA ROBERTY</span>
        </div>
        <p style={{ margin: '10px 0 0', color: COR.texto, fontSize: 17, lineHeight: 1.5 }}>
          Dispare robôs, projetos de código, agentes e templates de IDP, acompanhe as execuções, consulte os runners e os indicadores das automações e agentes, e navegue pelos arquivos do workspace.
        </p>
        <a href="https://docs.api.roberty.app/#description/introduction" target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}
          style={{ marginTop: 10, display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 14px', borderRadius: 999, border: `1.5px solid ${COR.ciano}`, color: '#9BE7F0', fontWeight: 700, fontSize: 15, textDecoration: 'none', cursor: 'pointer' }}>
          Ver a documentação da API <ExternalLink size={15} />
        </a>
      </div>
      {/* como funciona */}
      <div style={{ ...VIDRO, position: 'absolute', left: 80, top: 365, width: 545, height: 295, padding: '20px 22px', display: 'flex', flexDirection: 'column' }}>
        <div style={{ color: COR.ciano, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 14, letterSpacing: 2 }}>COMO FUNCIONA</div>
        <div style={{ marginTop: 'auto', marginBottom: 'auto', display: 'grid', gridTemplateColumns: '1fr 30px 1fr 30px 1fr', alignItems: 'center' }}>
          {caixa(Gauge, 'Portal de Gestão', 'Solicita e acompanha', COR.ouro)}
          <div style={{ display: 'flex', justifyContent: 'center' }}><ArrowRight size={22} color={COR.ouro} /></div>
          {caixa(PlugZap, 'API Roberty', 'Plataforma de automação', COR.ciano, true)}
          <div style={{ display: 'flex', justifyContent: 'center' }}><ArrowRight size={22} color={COR.ouro} /></div>
          {caixa(Bot, 'Robôs e Agentes', 'Executam o processo')}
        </div>
        <div style={{ color: COR.suave, fontSize: 14.5, lineHeight: 1.45 }}>
          O Portal de Gestão solicita a automação; a Roberty executa com robôs e agentes nos sistemas da empresa e devolve o resultado.
        </div>
      </div>
      {/* o que a API permite */}
      <div style={{ ...VIDRO, position: 'absolute', left: 655, top: 365, width: 545, height: 295, padding: '20px 24px' }}>
        <div style={{ color: COR.ciano, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 14, letterSpacing: 2 }}>O QUE A API PERMITE</div>
        {capacidades.map(([I, t, d]) => (
          <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 10 }}>
            <Icone I={I} tam={38} />
            <div style={{ lineHeight: 1.3 }}>
              <div style={{ color: '#fff', fontWeight: 700, fontSize: 16 }}>{t}</div>
              <div style={{ color: COR.suave, fontSize: 13.5 }}>{d}</div>
            </div>
          </div>
        ))}
      </div>
    </Slide>
  )
}

// ─── Objetivos (lista) ──────────────────────────────────────────────────────
function Objetivos() {
  const itens = [
    'Automatizar o lançamento de documentos: notas fiscais, boletos, contratos e comprovantes.',
    'Automatizar o lançamento do pedido de compras de mercadorias.',
    'Digitalizar e automatizar o estoque de peças (recebimento, conferência e alocação) com leitores de código de barras e equipamentos móveis.',
    'Disponibilizar aos colaboradores uma base de conhecimento com IA que oriente os procedimentos.',
    'Integrar o Portal de Gestão à plataforma Roberty por API.',
  ]
  return (
    <Slide>
      <Cabecalho secao="Objetivos" titulo="Projeto Automação 2.0" />
      <div style={{ position: 'absolute', left: 80, top: 175, width: 1120 }}>
        {itens.map((t, i) => (
          <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 22, padding: '16px 0', borderBottom: `1px solid ${COR.linha}` }}>
            <span style={{ width: 50, height: 50, borderRadius: '50%', flexShrink: 0, border: `2px solid ${COR.ouro}`, color: COR.ouro, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONTE_TITULO, fontWeight: 800, fontSize: 21 }}>{i + 1}</span>
            <div style={{ color: '#fff', fontSize: 21, lineHeight: 1.4 }}>{t}</div>
          </div>
        ))}
      </div>
    </Slide>
  )
}

// ─── 15. Encerramento ───────────────────────────────────────────────────────
function Encerramento() {
  return (
    <Slide semLogo>
      <div style={{ position: 'absolute', left: 0, top: 0, width: 1280, height: 720, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <img src={logoCaioba} alt="Grupo Caiobá" draggable={false} style={{ display: 'block', width: 230, filter: 'brightness(0) invert(1)' }} />
        <div style={{ marginTop: 40, color: '#fff', fontFamily: FONTE_TITULO, fontWeight: 800, fontSize: 56 }}>Obrigado!</div>
        <div style={{ marginTop: 14, width: 90, height: 4, background: COR.ouro }} />
        <div style={{ marginTop: 20, color: COR.texto, fontSize: 21 }}>
          Projeto Automação <span style={{ color: COR.ciano, fontWeight: 700 }}>2.0</span> · 2027
        </div>
      </div>
    </Slide>
  )
}

export default {
  slug: 'projeto-automacao-2027',
  titulo: 'Projeto Automação 2.0 — 2027',
  descricao: 'Automação de lançamentos fiscais e financeiros, compras, estoque de peças e base de conhecimento, com robôs e IA integrados à Roberty por API.',
  categoria: 'Diretoria',
  empresa: 'Caiobá Trucks e Caiobá Motos',
  slides: [
    { secao: 'Capa', titulo: 'Projeto Automação 2.0', Componente: Capa },
    { secao: 'Visão geral', titulo: 'Visão futura', Componente: Objetivo },
    { secao: 'Escopo', titulo: 'Fiscal e Financeiro', Componente: FrenteFiscal },
    { secao: 'Escopo', titulo: 'Compras', Componente: FrenteCompras },
    { secao: 'Escopo', titulo: 'Estoque de Peças', Componente: FrenteEstoque },
    { secao: 'Escopo', titulo: 'Base de Conhecimento', Componente: FrenteConhecimento },
    { secao: 'Tecnologia', titulo: 'Conexão com a Roberty por API', Componente: Tecnologia },
    { secao: 'Objetivos', titulo: 'Objetivos', Componente: Objetivos },
    { secao: 'Encerramento', titulo: 'Obrigado!', Componente: Encerramento },
  ],
}
