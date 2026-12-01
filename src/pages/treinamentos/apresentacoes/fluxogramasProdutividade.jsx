import React from 'react'
import { Check, ZoomIn } from 'lucide-react'
import ZoomDiagrama from './ZoomDiagrama'

// Slides "Fluxograma dos Indicadores" e "Percurso das Horas" (Produtividade e Eficiência), usados pelas
// apresentações Trucks e Motos. Os desenhos são SVG em coordenadas próprias; clicar abre ampliado, com zoom.
// `criarSlidesFluxo` recebe o visual de cada apresentação (fachada, cores e fonte dos títulos).

const FONTE = 'Arial, Helvetica, sans-serif'
const TINTA = '#111'
const LINK = '#1D2FB8'
const SISTEMA = '#1F6FC4'

// Texto de várias linhas, centralizado em x; trechos entre ** ** saem em negrito.
function Texto({ x, y, linhas, tam = 9, passo, cor = TINTA, peso = 400, italico = false }) {
  const salto = passo || tam * 1.22
  return (
    <text x={x} y={y} textAnchor="middle" fontFamily={FONTE} fontSize={tam} fontWeight={peso} fontStyle={italico ? 'italic' : 'normal'} fill={cor}>
      {linhas.map((l, i) => (
        <tspan key={i} x={x} dy={i ? salto : 0}>
          {l.split('**').map((parte, j) => (j % 2 ? <tspan key={j} fontWeight={700}>{parte}</tspan> : parte))}
        </tspan>
      ))}
    </text>
  )
}

// Caixa com texto centralizado na horizontal e na vertical.
function Caixa({ x, y, w, h, linhas, tam = 9, fundo = '#fff', borda = TINTA, cor = TINTA, raio = 6 }) {
  const passo = tam * 1.22
  const base = y + h / 2 - ((linhas.length - 1) * passo) / 2 + tam * 0.34
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={raio} fill={fundo} stroke={borda} strokeWidth={1.1} />
      <Texto x={x + w / 2} y={base} linhas={linhas} tam={tam} passo={passo} cor={cor} />
    </g>
  )
}

function Linha({ d, seta, tracejado, pontilhado }) {
  return (
    <path d={d} fill="none" stroke={pontilhado ? '#555' : TINTA} strokeWidth={1.1}
      strokeDasharray={pontilhado ? '1.5 3' : tracejado ? '5 4' : undefined} markerEnd={seta ? `url(#${seta})` : undefined} />
  )
}

function Seta({ id }) {
  return (
    <defs>
      <marker id={id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill={TINTA} />
      </marker>
    </defs>
  )
}

// id único por desenho (o mesmo slide aparece também na grade, no PDF e no visualizador ampliado)
const useIdSeta = () => `seta${React.useId().replace(/:/g, '')}`

// ─── Fluxograma dos indicadores (915 × 1185) ────────────────────────────────
const FLUXO_L = 915
const FLUXO_A = 1185

function Pessoa({ x, y, linhas, gravata = '#9AA7B4' }) {
  return (
    <g>
      <g transform={`translate(${x} ${y})`}>
        <path d="M-24,24 C-24,4 -12,-1 0,-1 C12,-1 24,4 24,24 Z" fill="#E8ECF1" stroke="#9AA7B4" strokeWidth="1" />
        <path d="M-4,0 L0,6 L4,0 L3,22 L0,24 L-3,22 Z" fill={gravata} />
        <circle cx="0" cy="-14" r="12" fill="#E9C3A4" />
        <path d="M-12,-15 C-13,-32 13,-32 12,-15 C7,-22 -3,-20 -12,-15 Z" fill="#5A4334" />
      </g>
      {linhas && <Texto x={x} y={y + 39} linhas={linhas} tam={8.6} />}
    </g>
  )
}

function Computador({ x, y, caminho }) {
  return (
    <g>
      <g transform={`translate(${x} ${y})`}>
        <rect x="-36" y="-25" width="21" height="46" rx="2" fill="#C9CED6" stroke="#6C84B8" strokeWidth="1.2" />
        <rect x="-21" y="-21" width="58" height="36" rx="2" fill="#fff" stroke="#6C84B8" strokeWidth="3" />
        <path d="M-1,16 L17,16 L20,21 L-4,21 Z" fill="#6C84B8" />
        <path d="M-17,22 L25,22 L33,26 L-25,26 Z" fill="#C9CED6" stroke="#6C84B8" strokeWidth="1.2" />
      </g>
      <Texto x={x} y={y + 38} linhas={[].concat(caminho)} tam={8.4} cor={SISTEMA} />
    </g>
  )
}

// Caixa verde de indicador (título em negrito + complemento)
function Indicador({ y, titulo, complemento, x = 661 }) {
  return <Caixa x={x} y={y} w={86} h={43} linhas={[`**${titulo}**`, ...complemento]} tam={8.6} fundo="#D5E8D4" borda="#82B366" />
}

// Fórmula sublinhada ligada por uma curva ao indicador
function Formula({ x, y, texto, ate }) {
  const [ax, ay] = ate
  return (
    <g>
      <Texto x={x} y={y} linhas={[texto]} tam={8.6} cor={LINK} />
      <path d={`M${x + 70},${y + 7} L${x - 54},${y + 7} C${x - 76},${y + 7} ${ax + 22},${ay} ${ax},${ay}`} fill="none" stroke={TINTA} strokeWidth="1" />
    </g>
  )
}

const F_PRODUTIVIDADE = 'Hr. Vendidas / Hr. Disp. Real'
const F_EFICIENCIA = 'Hr. Vendidas / Hr. Gastas'
const F_APROVEITAMENTO = 'Hr. Gastas / Hr. Disp. Real'

// Menus do sistema mostrados sob cada computador (o desenho é o mesmo; muda o sistema de cada operação).
const CAMINHOS = {
  trucks: {
    usuario: 'Administração > Segurança > Usuário',
    feriado: 'Administração > Segurança > Feriado',
    ausencia: 'Oficina > Ausência',
    os: 'Oficina > Ordem de Serviço/Orçamento',
    programacao: 'Oficina > Agendamento > Quadro Agendamento Produtivo',
    apontamento: 'Oficina > Agendamento > Quadro Agendamento Produtivo',
    execucao: 'Oficina > Agendamento > Quadro Agendamento Produtivo',
  },
  honda: {
    usuario: ['Utilitários > Tabelas Gerais > Pessoas > Pessoa', 'Utilitários > GerSys > Controle de Acessos > Usuário'],
    feriado: 'Utilitários > Tabelas Gerais > Feriados',
    ausencia: 'Serviço > Apontamentos > Manutenção de Apontamento',
    os: 'Serviço > Ordem de Serviço',
    programacao: 'Serviço > Programação Oficina',
    apontamento: 'Serviço > Apontamentos > Apontamento',
    execucao: 'Serviço > Programação Oficina',
  },
}

function FluxoIndicadores({ caminhos }) {
  const s = useIdSeta()
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={FLUXO_L} height={FLUXO_A} viewBox="20 18 915 1185" style={{ display: 'block' }}>
      <rect x="20" y="18" width="915" height="1185" fill="#fff" />
      <Seta id={s} />

      {/* capacidade produtiva */}
      <circle cx="179" cy="47" r="18" fill="#008A00" stroke="#005700" strokeWidth="1.5" />
      <Linha d="M179,65 L179,84" seta={s} />
      <Caixa x={135} y={84} w={87} h={30} linhas={['Capacidade', 'Produtiva']} />
      <Linha d="M222,99 L566,99" seta={s} />
      <Pessoa x={597} y={98} linhas={['Gerente/Supervisão', 'Pós-Vendas/Serviços']} />
      <Linha d="M597,153 L597,272" tracejado />
      <Texto x={597} y={285} linhas={['RESPONSÁVEL PELA GESTÃO', 'DO PROCESSO']} tam={8.6} italico />
      <Linha d="M597,300 L597,466" tracejado seta={s} />

      <Linha d="M179,114 L179,142" seta={s} />
      <Caixa x={135} y={142} w={87} h={29} linhas={['Qtde de Técnicos']} />
      <Linha d="M179,171 L179,200" seta={s} />
      <Caixa x={135} y={200} w={87} h={29} linhas={['Qtde Dias Úteis de', 'Trabalho']} />
      <Linha d="M226,214 L410,214" pontilhado seta={s} />
      <Computador x={449} y={214} caminho={caminhos.usuario} />

      {/* disponibilidade */}
      <Linha d="M179,229 L179,258" seta={s} />
      <path d="M179,259 L212,286 L179,314 L146,286 Z" fill="#fff" stroke={TINTA} strokeWidth="1.1" strokeLinejoin="round" />
      <Texto x={179} y={278} linhas={['Disponibilidade', '8 ou 4', 'horas/Dia']} tam={8.6} />
      <Texto x={258} y={254} linhas={['100% Produtividade']} tam={8.6} />
      <path d="M312,258 L212,258 C192,258 218,272 196,272" fill="none" stroke={TINTA} strokeWidth="1" />
      <Linha d="M146,286 L107,286 L107,430 L179,430" />
      <rect x="98" y="345" width="18" height="12" fill="#fff" />
      <Texto x={107} y={354} linhas={['SIM']} tam={8.6} />
      <Linha d="M212,286 L251,286 L251,303" seta={s} />
      <rect x="219" y="280" width="23" height="12" fill="#fff" />
      <Texto x={230} y={289} linhas={['NÃO']} tam={8.6} />
      <Caixa x={208} y={304} w={86} h={29} linhas={['Feriados']} />
      <Linha d="M298,318 L414,318" pontilhado seta={s} />
      <Computador x={452} y={318} caminho={caminhos.feriado} />
      <Linha d="M251,333 L251,379" seta={s} />
      <Caixa x={208} y={380} w={86} h={29} linhas={['Ausências']} />
      <Linha d="M298,394 L414,394" pontilhado seta={s} />
      <Computador x={452} y={393} caminho={caminhos.ausencia} />
      <Linha d="M251,409 L251,430 L179,430 L179,462" seta={s} />
      <Caixa x={135} y={463} w={87} h={29} linhas={['Total Real', 'Horas Disponíveis']} fundo="#6D8764" borda="#3A5431" cor="#fff" />
      <Texto x={298} y={459} linhas={['100% Produtividade']} tam={8.6} />
      <path d="M352,463 L252,463 C236,463 244,477 226,477" fill="none" stroke={TINTA} strokeWidth="1" />

      {/* horas vendidas */}
      <Linha d="M179,492 L179,548" seta={s} />
      <Caixa x={135} y={549} w={87} h={29} linhas={['Horas Vendidas']} />
      <Linha d="M135,564 L108,564" seta={s} />
      <Pessoa x={77} y={565} linhas={['Consultor de Serviços']} />
      <Linha d="M222,564 L253,564" seta={s} />
      <Indicador x={254} y={542} titulo="Produtividade" complemento={['Horas Aplicadas na', 'O.S']} />
      <Formula x={397} y={516} texto={F_PRODUTIVIDADE} ate={[296, 536]} />
      <Linha d="M340,564 L397,564" seta={s} />
      <Caixa x={398} y={542} w={87} h={43} linhas={['**Captação de Horas**']} tam={8.6} />
      <Linha d="M488,564 L542,564" pontilhado seta={s} />
      <Computador x={582} y={563} caminho={caminhos.os} />

      {/* programação */}
      <Linha d="M179,578 L179,631" seta={s} />
      <Caixa x={135} y={632} w={87} h={29} linhas={['Programação dos', 'Serviços']} />
      <Linha d="M135,646 L108,646" seta={s} />
      <Pessoa x={77} y={648} linhas={['Programador/Apontador']} />
      <Linha d="M222,646 L253,646" seta={s} />
      <Caixa x={254} y={632} w={87} h={29} linhas={['Endereçar O.S. ao', 'Mecânico']} />
      <Linha d="M345,646 L395,646" pontilhado seta={s} />
      <Computador x={434} y={646} caminho={caminhos.programacao} />

      {/* apontamento e execução */}
      <Linha d="M179,661 L179,782" seta={s} />
      <Caixa x={135} y={783} w={87} h={29} linhas={['Apontamento do', 'Serviço']} />
      <Linha d="M135,798 L108,798" seta={s} />
      <Pessoa x={77} y={799} linhas={['Programador/Apontador']} />
      <Linha d="M179,815 L179,838" pontilhado seta={s} />
      <Computador x={178} y={865} caminho={caminhos.apontamento} />
      <Linha d="M222,798 L257,798" seta={s} />
      <Caixa x={258} y={783} w={86} h={29} linhas={['Início']} />
      <Linha d="M344,798 L372,798" seta={s} />
      <Caixa x={373} y={783} w={86} h={29} linhas={['Execução dos', 'Serviços']} />
      <Linha d="M416,783 L416,759" seta={s} />
      <Pessoa x={416} y={714} linhas={['Técnico Mecânico']} gravata="#4A6FA5" />
      <Linha d="M416,815 L416,838" pontilhado seta={s} />
      <Computador x={416} y={865} caminho={caminhos.execucao} />
      <Linha d="M459,798 L484,798" seta={s} />
      <Caixa x={485} y={783} w={86} h={29} linhas={['Término']} />

      <Linha d="M571,798 L616,798 L616,747 L660,747" seta={s} />
      <Linha d="M616,798 L660,798" seta={s} />
      <Linha d="M616,798 L616,848 L660,848" seta={s} />
      <Indicador y={725} titulo="Produtividade" complemento={['Tempo Encerrado', 'Mecânico']} />
      <Indicador y={776} titulo="Eficiência" complemento={['Mecânico']} />
      <Indicador y={827} titulo="Aproveitamento" complemento={['Mecânico']} />
      <Formula x={858} y={729} texto={F_PRODUTIVIDADE} ate={[753, 747]} />
      <Formula x={858} y={779} texto={F_EFICIENCIA} ate={[753, 798]} />
      <Formula x={858} y={830} texto={F_APROVEITAMENTO} ate={[753, 848]} />

      {/* fechamento e faturamento */}
      <Linha d="M589,798 L589,905" seta={s} />
      <Caixa x={546} y={906} w={86} h={29} linhas={['Fechamento O.S.']} />
      <Linha d="M546,920 L495,920 L495,941" seta={s} />
      <Pessoa x={495} y={970} linhas={['Consultor de Serviços']} />
      <Linha d="M495,1013 L495,1021 L541,1021" seta={s} />
      <Linha d="M589,935 L589,1005" seta={s} />
      <Caixa x={542} y={1006} w={94} h={29} linhas={['Faturamento da O.S.']} />
      <Linha d="M632,920 L677,920 L677,1021 L636,1021" pontilhado />
      <Linha d="M677,970 L718,970" pontilhado seta={s} />
      <Computador x={758} y={969} caminho={caminhos.os} />

      {/* resultado */}
      <Linha d="M589,1035 L589,1102" seta={s} />
      <circle cx="589" cy="1122" r="18" fill="#C00000" stroke="#7A0000" strokeWidth="2" />
      <Pessoa x={495} y={1121} linhas={['Gerente/Supervisão', 'Pós-Vendas/Serviços']} />
      <Linha d="M524,1122 L570,1122" seta={s} />
      <Linha d="M607,1122 L634,1122 L634,1071 L660,1071" seta={s} />
      <Linha d="M634,1122 L660,1122" seta={s} />
      <Linha d="M634,1122 L634,1172 L660,1172" seta={s} />
      <Indicador y={1050} titulo="Produtividade" complemento={['Tempo Encerrado', 'Mecânico']} />
      <Indicador y={1100} titulo="Eficiência" complemento={['Mecânico']} />
      <Indicador y={1151} titulo="Aproveitamento" complemento={['Mecânico']} />
      <Formula x={858} y={1053} texto={F_PRODUTIVIDADE} ate={[753, 1071]} />
      <Formula x={858} y={1104} texto={F_EFICIENCIA} ate={[753, 1122]} />
      <Formula x={858} y={1154} texto={F_APROVEITAMENTO} ate={[753, 1172]} />
    </svg>
  )
}

// ─── Percurso das horas trabalhadas (1240 × 495) ────────────────────────────
const PERCURSO_L = 1240
const PERCURSO_A = 495

const PERCURSO_FINAIS = [
  { x: 640, nome: ['Produtivas'], cor: '#E3F1E2', borda: '#5E9150', texto: ['São as horas relacionadas', 'aos **TMOs** informados nas', 'ordens de serviço que', 'foram **executadas em um**', '**determinado veículo**'] },
  { x: 808, nome: ['Improdutivas'], cor: '#FBE6E4', borda: '#B85450', texto: ['São as horas relacionadas', 'às **paradas**', '**momentâneas** no', 'expediente, por exemplo:', 'reuniões e treinamentos', 'breves, intervalos', 'momentâneos etc.'] },
  { x: 977, nome: ['Cobradas'], cor: '#E3F1E2', borda: '#5E9150', texto: ['São as horas que **houve**', '**um pagamento** (seja', 'cliente ou interna), valores', 'cobrados com emissão de', 'NFSe ou NTI'] },
  { x: 1147, nome: ['Não', 'cobradas/cortesias'], cor: '#FBE6E4', borda: '#B85450', texto: ['São as horas que', '**não houve um**', '**pagamento** (seja cliente', 'ou interna), foram', 'informados no sistema', 'como Valores Não', 'Cobrados ou Cortesia'] },
]

function PercursoHoras() {
  const s = useIdSeta()
  const principal = [
    [20, ['Horas Disponíveis']],
    [233, ['Ausências']],
    [446, ['Horas Disponíveis', 'Reais']],
    [660, ['Horas Encerradas']],
    [998, ['Horas Faturadas']],
  ]
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={PERCURSO_L} height={PERCURSO_A} viewBox={`0 0 ${PERCURSO_L} ${PERCURSO_A}`} style={{ display: 'block' }}>
      <rect width={PERCURSO_L} height={PERCURSO_A} fill="#fff" />
      <Seta id={s} />
      <Linha d="M84,100 L84,52 L510,52 L510,99" tracejado seta={s} />
      <rect x="222" y="42" width="150" height="20" fill="#fff" />
      <Texto x={297} y={57} linhas={['**100% PRODUTIVIDADE**']} tam={13} />
      <Texto x={724} y={19} linhas={['São as horas que os', 'mecânicos levaram para', 'executar um serviço,', '**apontando sua hora**', '**inicial e final**']} tam={13} passo={15} />
      <Linha d="M724,86 L724,99" tracejado seta={s} />

      {principal.map(([x, nome]) => <Caixa key={x} x={x} y={100} w={128} h={64} linhas={nome} tam={13} raio={10} fundo="#EEF2F7" borda="#4B5A6B" />)}
      <Linha d="M148,132 L232,132" seta={s} />
      <Linha d="M361,132 L445,132" seta={s} />
      <Linha d="M574,132 L659,132" seta={s} />
      <Linha d="M788,132 L997,132" seta={s} />

      <Linha d="M297,164 L297,204" tracejado seta={s} />
      <Texto x={297} y={222} linhas={['São as horas que podem', 'ser programadas para não', 'vender, exemplo: **férias,**', '**banco de horas,**', '**atestado médico,**', '**treinamentos** etc.']} tam={13} passo={16} />

      {[724, 1062].map(x => (
        <g key={x}>
          <Linha d={`M${x},164 L${x},185`} seta={s} />
          <path d={`M${x},186 L${x + 36},222 L${x},258 L${x - 36},222 Z`} fill="#fff" stroke={TINTA} strokeWidth="1.1" strokeLinejoin="round" />
        </g>
      ))}
      <Linha d="M724,258 L724,272 L640,272 L640,289" seta={s} />
      <Linha d="M724,272 L808,272 L808,289" seta={s} />
      <Linha d="M1062,258 L1062,272 L977,272 L977,289" seta={s} />
      <Linha d="M1062,272 L1147,272 L1147,289" seta={s} />

      {PERCURSO_FINAIS.map(f => (
        <g key={f.x}>
          <Caixa x={f.x - 64} y={290} w={128} h={56} linhas={f.nome} tam={13} raio={10} fundo={f.cor} borda={f.borda} />
          <Linha d={`M${f.x},346 L${f.x},372`} tracejado seta={s} />
          <Texto x={f.x} y={388} linhas={f.texto} tam={12.4} passo={16} />
        </g>
      ))}
    </svg>
  )
}

// ─── Slides ─────────────────────────────────────────────────────────────────
export function criarSlidesFluxo({ SlideFachada, COR, FONTE_TITULO, sistema = 'trucks' }) {
  const Fluxo = () => <FluxoIndicadores caminhos={CAMINHOS[sistema]} />
  // Quadro branco com o desenho reduzido; clicar abre o visualizador ampliado (zoom e arraste).
  function Quadro({ x, y, w, largura, altura, titulo, Desenho }) {
    const [zoom, setZoom] = React.useState(false)
    const abrir = (e) => { e.stopPropagation(); setZoom(true) } // o clique não pode avançar o slide
    const k = w / largura
    return (
      <>
        <div onClick={abrir} title="Clique para ampliar" style={{ position: 'absolute', left: x, top: y, padding: 6, background: '#fff', borderRadius: 14, boxShadow: '0 18px 40px rgba(0,0,0,.45)', border: `2px solid ${COR.bege}`, cursor: 'zoom-in' }}>
          <div style={{ width: w, height: altura * k, overflow: 'hidden' }}>
            <div style={{ width: largura, height: altura, transform: `scale(${k})`, transformOrigin: '0 0' }}>
              <Desenho />
            </div>
          </div>
        </div>
        {zoom && (
          <ZoomDiagrama largura={largura} altura={altura} titulo={titulo} onFechar={() => setZoom(false)}>
            <Desenho />
          </ZoomDiagrama>
        )}
        <BotaoZoom onClick={abrir} />
      </>
    )
  }

  const BotaoZoom = ({ onClick }) => (
    <div onClick={onClick} style={{ position: 'absolute', left: 96, top: 668, display: 'flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 999, background: 'rgba(0,0,0,.55)', border: `1px solid ${COR.bege}`, color: COR.bege, fontSize: 12.5, fontWeight: 600, cursor: 'zoom-in' }}>
      <ZoomIn size={14} /> Clique no desenho para ampliar
    </div>
  )

  const Cabecalho = ({ x, y, texto }) => (
    <>
      <div style={{ position: 'absolute', left: x, top: y, display: 'flex', alignItems: 'center', gap: 16, color: COR.bege, fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 32 }}>
        <Check size={32} color={COR.bege} strokeWidth={2.6} /> {texto}
      </div>
      <div style={{ position: 'absolute', left: x, top: y + 52, width: 90, height: 3, background: COR.bege }} />
    </>
  )

  function ProdutividadeFluxograma() {
    const formulas = [['Produtividade', F_PRODUTIVIDADE], ['Eficiência', F_EFICIENCIA], ['Aproveitamento', F_APROVEITAMENTO]]
    return (
      <SlideFachada titulo="Produtividade e Eficiência" linha={300}>
        {/* altura útil 546px (116 → 662) → largura proporcional */}
        <Quadro x={96} y={110} w={420} largura={FLUXO_L} altura={FLUXO_A} titulo="Fluxograma — Indicadores de Produtividade e Eficiência" Desenho={Fluxo} />
        <Cabecalho x={580} y={150} texto="Fluxograma dos Indicadores" />
        <div style={{ position: 'absolute', left: 580, top: 244, width: 600 }}>
          {formulas.map(([nome, formula]) => (
            <div key={nome} style={{ marginBottom: 18, background: '#fff', borderRadius: 10, borderLeft: '6px solid #5E9150', boxShadow: '0 14px 30px rgba(0,0,0,.35)', padding: '18px 24px' }}>
              <div style={{ color: '#2F5A25', fontFamily: FONTE_TITULO, fontWeight: 700, fontSize: 26 }}>{nome}</div>
              <div style={{ marginTop: 6, color: '#2B333B', fontSize: 20 }}>{formula}</div>
            </div>
          ))}
        </div>
      </SlideFachada>
    )
  }

  function ProdutividadePercurso() {
    return (
      <SlideFachada titulo="Produtividade e Eficiência" linha={300}>
        <Cabecalho x={96} y={116} texto="Percurso das Horas Trabalhadas" />
        <Quadro x={96} y={200} w={1072} largura={PERCURSO_L} altura={PERCURSO_A} titulo="Percurso das Horas Trabalhadas" Desenho={PercursoHoras} />
      </SlideFachada>
    )
  }

  return { ProdutividadeFluxograma, ProdutividadePercurso }
}
