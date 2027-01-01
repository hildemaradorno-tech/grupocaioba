import React, { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { ArrowDown, ArrowUp, Award, BarChart3, CalendarDays, ChevronLeft, ChevronRight, Layers, Loader2, Minus, Package, Trophy, Wrench, DollarSign, TrendingUp, Settings, FileDown, RefreshCw, Calculator, X } from 'lucide-react'
import logoCaioba from '../../assets/logo-grupo.png'
import { apiService } from '../../services/api'
import { resolverPorDepartamento, normalizaBusca } from '../../utils/biDimensoes'
import { useEmpresasPermitidas } from '../../hooks/useEmpresasPermitidas'
import { useAuth } from '../../context/AuthContext'
import logoDaf from '../../assets/logo-daf.png'
import logoHondaMotos from '../../assets/logo-honda-motos.jpg'

// BI › Gestão Estratégica › Sintonia Geral de Pós-Vendas (27/12/2026) — réplica do Power BI "Sintonia Geral de
// Pós-Vendas - Grupo Caiobá": compara as casas do grupo lado a lado. Visual igual ao da Possibilidades - Sintonia do
// Dia (cabeçalho, seletores, abas e tabelas). Os números são os MESMOS da Sintonia: realizado de fato_bi_medidas_diario
// (Trucks pelo Dealer.net, Motos pela MicroWork) e meta das metas publicadas, proporcional aos dias úteis do período.
//   Realizado   = Real Peças + Real Serviços
//   % Real      = Realizado ÷ Meta (Meta Ouro 100%); Prata = 90% e Bronze = 80% da meta
//   Classificação: ≥ 100% OURO · ≥ 90% PRATA · ≥ 80% BRONZE
//   Margem      = Lucro de Peças ÷ Real Peças (igual ao Power BI: só peças)
//   Ticket Médio = (Peças + Serviços da Oficina) ÷ Passagens da Oficina
//   Atacado     = Balcão Peças: Meta Peças, Real Peças, % e Margem de Peças do balcão
// Período padrão: o ano inteiro até hoje (pedido do usuário).

const DEPTO_BALCAO_PECAS = 'af05c274-d017-4618-bb5f-87d46b589c36'
const DEPTO_OFICINA = 'd549c5fc-79dd-4346-bfd9-cbef8e902a3f'
const AGRUPAMENTOS_FATURAMENTO = ['3d942f69-7f0e-4f1c-bbc0-45a00ca0de85', '219e9965-1808-407e-8459-91e8c6a8a400']
const EMPRESA_CALENDARIO_PADRAO = '6e140292-fb21-4ade-8d23-c66aa00890b6' // CAIOBÁ TRUCKS - CAMPO GRANDE
const TIPOS_FORA_DA_META = ['mecanico', 'funilaria', 'terceiros'] // igual à Sintonia: Oficina pela meta dos consultores
const SLOTS = ['realPecas', 'margemPecas', 'realServicos', 'margemServicos', 'pass']
const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export const SINTONIA_GERAL_ABAS = [
  { key: 'classificacao', label: 'Classificação', perm: 'bi/sintonia-geral/classificacao', icon: Trophy },
  { key: 'fechamento', label: 'Fechamento', perm: 'bi/sintonia-geral/fechamento', icon: Award },
  { key: 'metaGrupo', label: 'Meta Grupo', perm: 'bi/sintonia-geral/meta-grupo', icon: BarChart3 },
  { key: 'metaGeral', label: 'Meta Geral', perm: 'bi/sintonia-geral/meta-geral', icon: Layers },
  { key: 'atacado', label: 'Balcão Peças', perm: 'bi/sintonia-geral/atacado', icon: Package },
  { key: 'servicos', label: 'Serviços', perm: 'bi/sintonia-geral/servicos', icon: Wrench },
  { key: 'realizados', label: 'Realizados', perm: 'bi/sintonia-geral/realizados', icon: DollarSign },
  { key: 'desempenho', label: 'Desempenho', perm: 'bi/sintonia-geral/desempenho', icon: TrendingUp },
]

const fmtMoeda = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const fmtPct = (v) => (v == null || !Number.isFinite(v) ? '—' : `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`)
const fmtInt = (v) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 })
const isoLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const div = (a, b) => (b ? a / b : null)
const classificar = (pct) => (pct == null ? null : pct >= 1 ? 'OURO' : pct >= 0.9 ? 'PRATA' : pct >= 0.8 ? 'BRONZE' : null)
const COR_CLASSE = {
  OURO: 'bg-amber-400 text-amber-950 border-amber-500',
  PRATA: 'bg-slate-300 text-slate-800 border-slate-400',
  BRONZE: 'bg-orange-700 text-white border-orange-800',
}
const vazio = () => ({ realPecas: 0, margemPecas: 0, realServicos: 0, margemServicos: 0, pass: 0, balcaoPecas: 0, balcaoMargem: 0, ofPecas: 0, ofServicos: 0, ofPass: 0, meta: 0, metaPecas: 0, metaServicos: 0 })
const somar = (a, b) => { const r = { ...a }; for (const k of Object.keys(r)) r[k] += b[k] || 0; return r }
const derivados = (v) => {
  const realizado = v.realPecas + v.realServicos
  const pctReal = div(realizado, v.meta)
  return {
    ...v, realizado, pctReal, classe: classificar(pctReal),
    margem: div(v.margemPecas, v.realPecas),
    ticket: div(v.ofPecas + v.ofServicos, v.ofPass),
    pctPecas: div(v.balcaoPecas, v.metaPecas),
    mrgBalcao: div(v.balcaoMargem, v.balcaoPecas),
    pctServicos: div(v.realServicos, v.metaServicos),
    mrgServicos: div(v.margemServicos, v.realServicos),
  }
}

function SeloClasse({ classe }) {
  if (!classe) return <span className="text-slate-300">—</span>
  return <span className={`inline-block min-w-[64px] text-center px-2 py-0.5 rounded border text-[10px] font-bold ${COR_CLASSE[classe]}`}>{classe}</span>
}

export default function BiSintoniaGeral() {
  const { hasPermission } = useAuth()
  const abas = SINTONIA_GERAL_ABAS.filter(a => hasPermission(a.perm))
  const [aba, setAba] = useState(() => {
    try { const v = sessionStorage.getItem('bi-sintonia-geral-aba'); if (abas.some(a => a.key === v)) return v } catch { /* sem sessionStorage */ }
    return abas[0]?.key || null
  })
  const trocarAba = (k) => { setAba(k); try { sessionStorage.setItem('bi-sintonia-geral-aba', k) } catch { /* sem sessionStorage */ } }

  // Engrenagem › Exportar PDF (pedido do usuário, 28/12/2026): acima do calendário, gera UM PDF com todas as abas
  // liberadas ao usuário — passa aba por aba na tela, espera carregar e captura tabelas e gráficos (cada aba começa
  // em página nova; o que não cabe vai para a página seguinte). Ação 'exportar' da tela no Grupo de Acessos.
  const { hasActionOrDefault } = useAuth()
  const podeExportar = hasActionOrDefault('bi/sintonia-geral', 'exportar')
  const [menuEngrenagem, setMenuEngrenagem] = useState(false)
  const [exportando, setExportando] = useState('')
  const conteudoRef = React.useRef(null)

  // Período: o ano inteiro até hoje (pedido do usuário, 27/12/2026). Na aba Classificação, o mês atual até hoje — com
  // as setas passando o mês (pedido do usuário, 27/12/2026). Cada um guarda as próprias datas.
  const hoje = new Date()
  // Classificação e Fechamento (27/12/2026) usam o mês atual até hoje, com as mesmas datas entre as duas.
  const ehClassificacao = ['classificacao', 'fechamento', 'realizados'].includes(aba)
  const [periodoAno, setPeriodoAno] = useState({ inicio: `${hoje.getFullYear()}-01-01`, fim: isoLocal(hoje) })
  const [periodoMes, setPeriodoMes] = useState({ inicio: isoLocal(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), fim: isoLocal(hoje) })
  const periodoAtivo = ehClassificacao ? periodoMes : periodoAno
  const setPeriodoAtivo = ehClassificacao ? setPeriodoMes : setPeriodoAno
  const dataInicio = periodoAtivo.inicio
  const dataFim = periodoAtivo.fim
  const setDataInicio = (v) => setPeriodoAtivo(p => ({ ...p, inicio: v }))
  const setDataFim = (v) => setPeriodoAtivo(p => ({ ...p, fim: v }))
  // Setas: Classificação passa o mês inteiro (o mês atual vai até hoje); demais abas, o ano inteiro.
  const passar = (delta) => {
    if (ehClassificacao) {
      const ini = new Date(Number(dataInicio.slice(0, 4)), Number(dataInicio.slice(5, 7)) - 1 + delta, 1)
      const fimMes = new Date(ini.getFullYear(), ini.getMonth() + 1, 0)
      setPeriodoMes({ inicio: isoLocal(ini), fim: isoLocal(fimMes > hoje ? hoje : fimMes) })
      return
    }
    const ano = Number(dataInicio.slice(0, 4)) + delta
    setPeriodoAno({ inicio: `${ano}-01-01`, fim: ano >= hoje.getFullYear() ? isoLocal(hoje) : `${ano}-12-31` })
  }
  const podeAvancarPrincipal = ehClassificacao
    ? dataInicio.slice(0, 7) < isoLocal(hoje).slice(0, 7)
    : Number(dataInicio.slice(0, 4)) < hoje.getFullYear()

  // Desempenho (pedido do usuário, 28/12/2026): os últimos 5 anos contando o atual (1º/01 de 4 anos atrás até hoje),
  // com datas próprias no cabeçalho; as setas andam a janela um ano. As outras abas continuam com as delas.
  const ehDesempenho = aba === 'desempenho'
  const [periodoDesempenho, setPeriodoDesempenho] = useState({ inicio: `${hoje.getFullYear() - 4}-01-01`, fim: isoLocal(hoje) })
  const cabInicio = ehDesempenho ? periodoDesempenho.inicio : dataInicio
  const cabFim = ehDesempenho ? periodoDesempenho.fim : dataFim
  const setCabInicio = (v) => (ehDesempenho ? setPeriodoDesempenho(p => ({ ...p, inicio: v })) : setDataInicio(v))
  const setCabFim = (v) => (ehDesempenho ? setPeriodoDesempenho(p => ({ ...p, fim: v })) : setDataFim(v))
  const passarCab = (delta) => {
    if (!ehDesempenho) return passar(delta)
    const fimAno = Number(periodoDesempenho.fim.slice(0, 4)) + delta
    setPeriodoDesempenho({ inicio: `${fimAno - 4}-01-01`, fim: fimAno >= hoje.getFullYear() ? isoLocal(hoje) : `${fimAno}-12-31` })
  }
  const podeAvancar = ehDesempenho ? Number(periodoDesempenho.fim.slice(0, 4)) < hoje.getFullYear() : podeAvancarPrincipal
  const rotuloSeta = (delta) => (ehClassificacao ? (delta < 0 ? 'Mês anterior' : 'Próximo mês') : (delta < 0 ? 'Ano anterior' : 'Próximo ano'))

  const exportarPdf = async () => {
    setMenuEngrenagem(false)
    const abaOriginal = aba
    const espera = (ms) => new Promise(r => setTimeout(r, ms))
    // pronto = sem nenhum "Carregando" (girando) na área da aba por 400 ms seguidos (até 90 s por aba)
    const esperarCarregar = async () => {
      await espera(250)
      let estavel = 0
      for (let t = 0; t < 900 && estavel < 4; t++) {
        await espera(100)
        estavel = conteudoRef.current && !conteudoRef.current.querySelector('.animate-spin') ? estavel + 1 : 0
      }
      await espera(300)
    }
    const fmtBr = (iso) => iso.split('-').reverse().join('/')
    const fix = document.createElement('style')
    // Tailwind deixa img em bloco (o html2canvas desloca o texto) e as tabelas largas ficam sem rolagem na captura
    // Tabelas mês a mês (data-pdf-largo, 31/12/2026): na captura abrem na largura inteira (até a coluna Total), sem
    // cortar à direita; depois o PDF reduz para caber na página.
    fix.textContent = 'img{display:inline} [data-pdf-exportando] .overflow-x-auto,[data-pdf-exportando] .overflow-auto{overflow:visible!important}'
      + ' [data-pdf-exportando] [data-pdf-largo]{overflow:visible!important;width:max-content!important;max-width:none!important}'
      + ' [data-pdf-exportando] [data-pdf-largo] *{overflow:visible!important}'
      // Classificação: duas colunas como na tela (a cópia que o html2canvas desenha não pega a regra de tela larga)
      // Largura fixa e fonte menor na captura (pedido do usuário, 31/12/2026): tabelas compactas, sem ficar espichadas
      + ' [data-pdf-exportando]{width:1050px!important;max-width:1050px!important}'
      + ' [data-pdf-exportando] table{font-size:11px!important}'
      + ' [data-pdf-exportando] [data-pdf-ajustar]{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;column-gap:2rem!important;row-gap:1.5rem!important}'
    try {
      setExportando('Preparando o PDF...')
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])
      document.head.appendChild(fix)
      const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' })
      // Logo do grupo para o cabeçalho das páginas (mesmo da tela)
      const logoPng = await new Promise((ok) => {
        const img = new Image()
        img.onload = () => { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0); ok({ url: c.toDataURL('image/png'), r: img.naturalWidth / img.naturalHeight }) }
        img.onerror = () => ok(null)
        img.src = logoCaioba
      })
      const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight(), M = 24, TOPO = 54, GAP = 12, ROTULO = 14
      const CW = W - 2 * M, CH = H - TOPO - M
      let pagina = 0, x = M, y = TOPO, alturaLinha = 0, tituloAba = '', periodoAba = ''
      const novaPagina = () => {
        if (pagina) pdf.addPage()
        pagina++; x = M; y = TOPO; alturaLinha = 0
        // Cabeçalho igual ao da tela (31/12/2026): logo | título do BI e, abaixo, o nome da aba em itálico; período à direita
        let xt = M
        if (logoPng) {
          const alt = 30
          pdf.addImage(logoPng.url, 'PNG', M, 12, alt * logoPng.r, alt)
          xt = M + alt * logoPng.r + 8
          pdf.setDrawColor(26, 77, 143); pdf.setLineWidth(1.5); pdf.line(xt, 12, xt, 42)
          xt += 8
        }
        pdf.setFont('times', 'bold'); pdf.setFontSize(15); pdf.setTextColor(15, 23, 42)
        pdf.text('SINTONIA GERAL DE PÓS-VENDAS', xt, 26)
        pdf.setFont('times', 'italic'); pdf.setFontSize(11)
        pdf.text(tituloAba.toUpperCase(), xt, 40)
        pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(90, 90, 90)
        pdf.text(periodoAba, W - M, 26, { align: 'right' })
        pdf.text(`pág. ${pagina}`, W - M, H - 10, { align: 'right' })
      }
      // A aba Desempenho fica fora do PDF (pedido do usuário, 31/12/2026): só as demais abas liberadas.
      const abasPdf = abas.filter(x => x.key !== 'desempenho')
      for (let n = 0; n < abasPdf.length; n++) {
        const a = abasPdf[n]
        setExportando(`Gerando o PDF — aba ${n + 1} de ${abasPdf.length}: ${a.label}...`)
        setAba(a.key)
        await esperarCarregar()
        const area = conteudoRef.current
        if (!area) continue
        const p = a.key === 'desempenho' ? periodoDesempenho : ['classificacao', 'fechamento', 'realizados'].includes(a.key) ? periodoMes : periodoAno
        tituloAba = a.label; periodoAba = `${fmtBr(p.inicio)} a ${fmtBr(p.fim)}`
        novaPagina()
        area.setAttribute('data-pdf-exportando', '')
        // blocos = tabelas e gráficos de fora para dentro (um bloco dentro de outro vai junto com o de fora)
        const todos = [...area.querySelectorAll('[data-pdf-bloco]')]
        const blocos = todos.length ? todos.filter(el => !el.parentElement.closest('[data-pdf-bloco]')) : [area]
        for (const el of blocos) {
          const largura = Math.max(el.scrollWidth, el.offsetWidth, el.getBoundingClientRect().width)
          const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', logging: false, width: largura, windowWidth: Math.max(document.documentElement.clientWidth, largura + 64) })
          const rotulo = el.dataset.pdfGrafico || ''
          const extra = rotulo ? ROTULO : 0
          // tamanho natural (1 px = 0,75 pt), reduzido só se passar da largura da página
          // data-pdf-ajustar (Classificação, 31/12/2026): o quadro inteiro vai como está na tela (tabelas lado a lado),
          // reduzido para caber numa página só.
          const esc = el.dataset.pdfAjustar !== undefined
            ? Math.min(CW / canvas.width, CH / canvas.height)
            : Math.min(0.75 / 2, CW / canvas.width)
          const w = canvas.width * esc
          let alt = canvas.height * esc
          // lado a lado quando cabe na mesma linha; senão desce; não coube na página, página nova
          if (x > M && x + w > W - M + 0.5) { x = M; y += alturaLinha + GAP; alturaLinha = 0 }
          if (y > TOPO && y + extra + Math.min(alt, CH) > H - M) novaPagina()
          if (rotulo) {
            pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(30, 41, 59)
            pdf.text(rotulo, x, y + 10)
          }
          let origem = 0, yImg = y + extra
          while (alt > 0.5) { // maior que a página: fatia a imagem
            const cabe = Math.min(alt, H - M - yImg)
            const px = Math.round(cabe / esc)
            const parte = document.createElement('canvas')
            parte.width = canvas.width; parte.height = px
            parte.getContext('2d').drawImage(canvas, 0, origem, canvas.width, px, 0, 0, canvas.width, px)
            pdf.addImage(parte.toDataURL('image/jpeg', 0.92), 'JPEG', x, yImg, w, cabe)
            origem += px; alt -= cabe
            if (alt > 0.5) { novaPagina(); yImg = y } else alturaLinha = Math.max(alturaLinha, yImg + cabe - y)
          }
          x += w + GAP
        }
        area.removeAttribute('data-pdf-exportando')
      }
      pdf.save(`Sintonia Geral de Pós-Vendas - ${isoLocal(new Date()).split('-').reverse().join('-')}.pdf`)
    } catch (e) {
      setErro(`Não foi possível gerar o PDF: ${e.message}`)
    } finally {
      fix.remove()
      conteudoRef.current?.removeAttribute('data-pdf-exportando')
      setAba(abaOriginal)
      setExportando('')
    }
  }

  const { permiteId } = useEmpresasPermitidas()
  const [empresas, setEmpresas] = useState([])
  const [tiposOS, setTiposOS] = useState([])
  const [setores, setSetores] = useState([])
  const [medidas, setMedidas] = useState([])
  useEffect(() => {
    const ehEmpresaDoGrupo = (e) => normalizaBusca(e.empresa_fantasia || e.nome_empresa) === normalizaBusca(e.agrupamento_nome)
    apiService.getEmpresas().then(l => setEmpresas((l || []).filter(e => e.ativo !== false && AGRUPAMENTOS_FATURAMENTO.includes(e.agrupamento_empresa_id) && !ehEmpresaDoGrupo(e)))).catch(() => setEmpresas([]))
    apiService.getTiposOS().then(l => setTiposOS(l || [])).catch(() => setTiposOS([]))
    apiService.getSetores().then(l => setSetores(l || [])).catch(() => setSetores([]))
    apiService.getMedidasBiComFonte().then(l => setMedidas((l || []).filter(m => m.ativo && SLOTS.includes(m.slot_faturamento)))).catch(() => setMedidas([]))
  }, [])
  const empresasVisiveis = useMemo(() => empresas.filter(e => permiteId(e.id)), [empresas, permiteId])
  const empresasDoBi = useMemo(() => {
    // Sem seletor de empresa (pedido do usuário, 27/12/2026): sempre todas as casas liberadas para o usuário.
    const lista = empresasVisiveis
    const nome = (e) => e.empresa_fantasia || e.nome_empresa
    return [...lista].sort((a, b) => (a.agrupamento_nome || '').localeCompare(b.agrupamento_nome || '', 'pt-BR') || nome(a).localeCompare(nome(b), 'pt-BR'))
  }, [empresasVisiveis])

  // Dados: realizado por empresa × mês × Tipo de OS, metas publicadas e calendário de cada empresa.
  const [linhas, setLinhas] = useState([])
  const [metas, setMetas] = useState([])
  const [calendario, setCalendario] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  // Botão Atualizar (pedido do usuário, 31/12/2026): relê do Dealer.net (Trucks) e da MicroWork (Motos) só o mês
  // atual (1º do mês até hoje) e recarrega a tela. "Atualizado em" = gravação mais recente do realizado no período do
  // cabeçalho (função bi_medidas_ultima_atualizacao). Liberado para todos que acessam a tela, igual à Sintonia do Dia.
  const [recarga, setRecarga] = useState(0)
  const [sincronizando, setSincronizando] = useState(false)
  const [ultimaAtualizacao, setUltimaAtualizacao] = useState(null)
  useEffect(() => {
    const ids = medidas.filter(m => ['realPecas', 'realServicos'].includes(m.slot_faturamento)).map(m => m.id)
    if (!ids.length || !cabInicio || !cabFim || cabInicio > cabFim) return
    let cancelado = false
    apiService.getBiMedidasUltimaAtualizacao({ dataInicio: cabInicio, dataFim: cabFim, medidaIds: ids })
      .then(v => { if (!cancelado) setUltimaAtualizacao(v) })
      .catch(() => { if (!cancelado) setUltimaAtualizacao(null) })
    return () => { cancelado = true }
  }, [medidas, cabInicio, cabFim, recarga])
  const atualizarAgora = async () => {
    const hojeIso = isoLocal(new Date())
    setSincronizando(true); setErro('')
    try {
      const r = await apiService.sincronizarBiMedidas({ dataInicio: `${hojeIso.slice(0, 7)}-01`, dataFim: hojeIso })
      const falhas = (r.detalhes || []).filter(d => !d.ok)
      if (falhas.length) setErro(`Não atualizou: ${falhas.map(x => `${x.medida} (${x.erro})`).join('; ')}`)
    } catch (e) {
      setErro(e.message || String(e))
    } finally {
      setSincronizando(false)
      setRecarga(n => n + 1)
    }
  }
  const fmtDataHora = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')
  useEffect(() => {
    if (!medidas.length || !dataInicio || !dataFim || dataInicio > dataFim) return
    let cancelado = false
    setCarregando(true); setErro('')
    const anos = []
    for (let a = Number(dataInicio.slice(0, 4)); a <= Number(dataFim.slice(0, 4)); a++) anos.push(a)
    // Calendário do mês inteiro (início do 1º mês ao fim do último) para a fração da meta.
    const fimMes = new Date(Number(dataFim.slice(0, 4)), Number(dataFim.slice(5, 7)), 0)
    Promise.all([
      apiService.getBiMedidasMensalEmpresa({ dataInicio, dataFim, medidaIds: medidas.map(m => m.id) }),
      Promise.all(anos.map(a => apiService.getTotalGrupoPublicado(a))).then(l => l.flat()),
      apiService.getCalendarioPeriodo({ dataInicio: `${dataInicio.slice(0, 7)}-01`, dataFim: isoLocal(fimMes) }),
    ]).then(([l, m, c]) => { if (!cancelado) { setLinhas(l || []); setMetas(m || []); setCalendario(c || []) } })
      .catch(e => { if (!cancelado) { setLinhas([]); setMetas([]); setCalendario([]); setErro(`Não foi possível carregar os dados: ${e.message}`) } })
      .finally(() => { if (!cancelado) setCarregando(false) })
    return () => { cancelado = true }
  }, [medidas, dataInicio, dataFim, recarga])

  // Meses do período (ano-mes), em ordem.
  const meses = useMemo(() => {
    const out = []
    let a = Number(dataInicio.slice(0, 4)), m = Number(dataInicio.slice(5, 7))
    const af = Number(dataFim.slice(0, 4)), mf = Number(dataFim.slice(5, 7))
    while (a < af || (a === af && m <= mf)) { out.push({ ano: a, mes: m, chave: `${a}-${m}` }); m++; if (m > 12) { m = 1; a++ } }
    return out
  }, [dataInicio, dataFim])

  // Fração da meta do mês que cabe no período: dias úteis da empresa no período ÷ no mês (mesma regra da Sintonia).
  const fracao = useMemo(() => {
    const acc = new Map()
    for (const r of calendario) {
      const k = `${r.empresa_id}|${Number(r.ano)}|${Number(r.mes)}`
      const a = acc.get(k) || { mes: 0, per: 0 }
      const p = Number(r.dias_uteis || 0)
      a.mes += p
      if (r.data >= dataInicio && r.data <= dataFim) a.per += p
      acc.set(k, a)
    }
    return (empresaId, ano, mes) => {
      const a = acc.get(`${empresaId}|${ano}|${mes}`) || acc.get(`${EMPRESA_CALENDARIO_PADRAO}|${ano}|${mes}`)
      return a?.mes ? a.per / a.mes : 0
    }
  }, [calendario, dataInicio, dataFim])

  // Valores por empresa: total do período e por mês.
  const dados = useMemo(() => {
    const medidaPorSlot = new Map(medidas.map(m => [m.slot_faturamento, m]))
    const nomeNorm = (e) => normalizaBusca(e.nome_empresa_sistema || e.empresa_fantasia || e.nome_empresa)
    const linhasPorEmpresa = new Map()
    for (const l of linhas) {
      if (!linhasPorEmpresa.has(l.empresa_norm)) linhasPorEmpresa.set(l.empresa_norm, [])
      linhasPorEmpresa.get(l.empresa_norm).push(l)
    }
    // Soma das Medidas de um conjunto de linhas, pelo departamento do Tipo de OS (igual à Sintonia).
    const calcular = (rows) => {
      const v = vazio()
      for (const slot of SLOTS) {
        const medida = medidaPorSlot.get(slot)
        if (!medida) continue
        const grupos = rows.filter(r => r.medida_id === medida.id)
          .map(r => ({ dims: { tipo_os: r.tipo_os }, soma: Number(r.soma || 0), linhas: Number(r.linhas || 0), distintos: r.distintos || undefined }))
        if (!grupos.length) continue
        const res = resolverPorDepartamento(grupos, medida, { tiposOS, setores })
        const balcao = res.valoresPorDepartamento.get(DEPTO_BALCAO_PECAS) || 0
        const oficina = res.valoresPorDepartamento.get(DEPTO_OFICINA) || 0
        v[slot] = res.valorTotal || 0
        if (slot === 'realPecas') { v.balcaoPecas = balcao; v.ofPecas = oficina }
        if (slot === 'margemPecas') v.balcaoMargem = balcao
        if (slot === 'realServicos') v.ofServicos = oficina
        if (slot === 'pass') v.ofPass = oficina
      }
      return v
    }
    // Meta de Serviços = mesma regra da Sintonia: consultor com meta_servicos usa ela; sem, reparte a meta pela
    // proporção de serviços das metas dos mecânicos (do setor, senão da empresa no mês). Balcão (pecas) não tem serviço.
    const proporcao = new Map()
    for (const r of metas) {
      if (r.tipo !== 'mecanico') continue
      const base = `${r.empresa_id}|${Number(r.ano)}|${Number(r.mes)}|`
      for (const k of [`${base}${r.setor_id || ''}`, base]) {
        const p = proporcao.get(k) || { fat: 0, serv: 0 }
        p.fat += Number(r.meta_faturamento || 0); p.serv += Number(r.meta_servicos || 0)
        proporcao.set(k, p)
      }
    }
    const fracaoServ = (r) => {
      const base = `${r.empresa_id}|${Number(r.ano)}|${Number(r.mes)}|`
      const ref = proporcao.get(`${base}${r.setor_id || ''}`)
      const p = ref?.fat ? ref : proporcao.get(base)
      return p?.fat ? p.serv / p.fat : 0
    }
    const metaDe = (empresaId, ano, mes) => {
      let meta = 0, metaPecas = 0, metaServicos = 0
      for (const r of metas) {
        if (r.empresa_id !== empresaId || Number(r.ano) !== ano || Number(r.mes) !== mes || TIPOS_FORA_DA_META.includes(r.tipo)) continue
        const v = Number(r.meta_faturamento || 0)
        meta += v
        if (r.departamento_id === DEPTO_BALCAO_PECAS) metaPecas += v
        if (r.tipo !== 'pecas') metaServicos += r.meta_servicos != null ? Number(r.meta_servicos || 0) : v * fracaoServ(r)
      }
      const f = fracao(empresaId, ano, mes)
      return { meta: meta * f, metaPecas: metaPecas * f, metaServicos: metaServicos * f }
    }
    return empresasDoBi.map(e => {
      const rows = linhasPorEmpresa.get(nomeNorm(e)) || []
      const porMes = new Map()
      let metaTotal = 0, metaPecasTotal = 0, metaServicosTotal = 0
      for (const m of meses) {
        const v = calcular(rows.filter(r => Number(r.ano) === m.ano && Number(r.mes) === m.mes))
        const mt = metaDe(e.id, m.ano, m.mes)
        v.meta = mt.meta; v.metaPecas = mt.metaPecas; v.metaServicos = mt.metaServicos
        metaTotal += mt.meta; metaPecasTotal += mt.metaPecas; metaServicosTotal += mt.metaServicos
        porMes.set(m.chave, v)
      }
      const total = calcular(rows) // Passagens do período sem contar a mesma O.S. duas vezes
      total.meta = metaTotal; total.metaPecas = metaPecasTotal; total.metaServicos = metaServicosTotal
      return {
        id: e.id, nome: e.empresa_fantasia || e.nome_empresa, norm: nomeNorm(e),
        marca: /motos/i.test(e.agrupamento_nome || '') ? 'HONDA' : 'DAF',
        grupo: e.agrupamento_nome || '',
        total, porMes,
      }
    })
  }, [linhas, metas, medidas, tiposOS, setores, empresasDoBi, meses, fracao])

  // Somas (Grupo / Marca) — somando as empresas (a mesma O.S. de casas diferentes não se mistura).
  const somaEmpresas = (lista, mesChave = null) => lista.reduce((acc, e) => somar(acc, mesChave ? (e.porMes.get(mesChave) || vazio()) : e.total), vazio())
  const marcas = useMemo(() => {
    const m = new Map()
    for (const e of dados) { if (!m.has(e.marca)) m.set(e.marca, []); m.get(e.marca).push(e) }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [dados])

  if (!abas.length) return <div className="p-6 text-slate-500 text-sm">Sem acesso às abas deste BI. Peça a liberação no Grupo de Acessos › Sintonia Geral de Pós-Vendas.</div>

  const inputData = 'text-[11px] px-1.5 py-1 rounded-md bg-white border border-slate-300 text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500/40'
  const botaoSeta = 'flex items-center justify-center h-[26px] w-[26px] rounded-md border border-slate-300 bg-white text-slate-600 shadow-sm hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed'
  const semDados = !carregando && dados.length === 0

  return (
    <div className="min-h-full bg-[#020617] p-6 space-y-5">
      {/* Cabeçalho no modelo da Possibilidades - Sintonia do Dia (degradê, logo, título em serifa) */}
      <div className="relative rounded-lg shadow-sm"
        style={{ background: 'linear-gradient(90deg, #fdf8ec 0%, #f8d78c 28%, #f0a30a 50%, #a08a35 68%, #4f6a6a 84%, #1a4d8f 100%)' }}>
        <div className="relative flex flex-wrap items-stretch justify-between gap-4 px-5 py-3">
          <div className="flex items-center gap-4 self-start">
            <img src={logoCaioba} alt="Caiobá" className="h-11 w-auto shrink-0" />
            <div className="w-0.5 self-stretch bg-[#1a4d8f]" />
            <div style={{ fontFamily: "Cambria, Georgia, 'Times New Roman', serif" }}>
              {/* Título = nome do BI; abaixo, o nome da aba aberta (pedido do usuário, 31/12/2026) */}
              <h1 className="text-[22px] font-bold text-slate-900 uppercase leading-tight">Sintonia Geral de Pós-Vendas</h1>
              <p className="text-[15px] italic text-slate-900 uppercase leading-tight mt-0.5">{abas.find(x => x.key === aba)?.label || ''}</p>
            </div>
          </div>
          <div className="flex flex-col items-end justify-end gap-2">
            <div className="flex items-center gap-2">
            <p className="text-[10px] text-white leading-tight text-right">
              Atualizado em:<br /><strong>{sincronizando ? '...' : fmtDataHora(ultimaAtualizacao)}</strong>
            </p>
            <button type="button" onClick={atualizarAgora} disabled={sincronizando || carregando || !!exportando}
              title={sincronizando ? 'Atualizando...' : 'Atualizar dados (mês atual)'} aria-label="Atualizar dados"
              className="flex items-center justify-center h-9 w-9 rounded-md border border-slate-300 bg-white text-slate-600 shadow-sm hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed transition-colors">
              <RefreshCw className={`h-4 w-4 ${sincronizando ? 'animate-spin' : ''}`} />
            </button>
            {podeExportar && <div className="relative">
              <button type="button" onClick={() => setMenuEngrenagem(m => !m)} disabled={!!exportando} title="Opções" aria-label="Opções"
                className="flex items-center justify-center h-9 w-9 rounded-md border border-slate-300 bg-white text-slate-600 shadow-sm hover:bg-slate-50 transition-colors disabled:opacity-60">
                {exportando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Settings className="h-4 w-4" />}
              </button>
              {menuEngrenagem && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setMenuEngrenagem(false)} />
                  <div className="absolute right-0 top-10 z-50 w-60 rounded-md border border-slate-200 bg-white py-1 shadow-lg">
                    <button type="button" onClick={exportarPdf} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs text-slate-700 hover:bg-slate-50">
                      <FileDown className="h-3.5 w-3.5 text-slate-500" /> Exportar PDF (todas as abas)
                    </button>
                  </div>
                </>
              )}
            </div>}
            </div>
            {exportando && <p className="text-[10px] text-slate-700 bg-white/90 rounded px-2 py-1 max-w-[420px] text-right leading-tight">{exportando}</p>}
            {erro && <p className="text-[10px] text-red-600 bg-white/90 rounded px-2 py-1 max-w-[420px] text-right leading-tight">{erro}</p>}
            <div className="flex flex-wrap items-end gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-white uppercase flex items-center gap-1"><CalendarDays className="h-3 w-3" /> Data</label>
                <div className="flex items-center gap-1.5">
                  <input type="date" value={cabInicio} onChange={e => setCabInicio(e.target.value)} className={inputData} />
                  <span className="text-white text-xs">até</span>
                  <input type="date" value={cabFim} onChange={e => setCabFim(e.target.value)} className={inputData} />
                  <button type="button" onClick={() => passarCab(-1)} title={rotuloSeta(-1)} aria-label={rotuloSeta(-1)} className={botaoSeta}><ChevronLeft className="h-3.5 w-3.5" /></button>
                  <button type="button" onClick={() => passarCab(1)} disabled={!podeAvancar} title={rotuloSeta(1)} aria-label={rotuloSeta(1)} className={botaoSeta}><ChevronRight className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Abas tipo "pasta" — mesmo modelo da Sintonia */}
      <div className="flex items-end gap-1 flex-wrap border-b-2 border-slate-200">
        {abas.map(a => (
          <button key={a.key} type="button" onClick={() => trocarAba(a.key)}
            className={`inline-flex items-center gap-1.5 px-4 rounded-t-md border border-b-0 text-[11px] font-semibold uppercase transition-colors ${
              aba === a.key ? 'py-2 bg-[#1a4d8f] border-[#1a4d8f] text-white shadow-sm'
                : 'py-1.5 bg-gradient-to-b from-white to-slate-100 border-slate-300 text-slate-500 hover:text-slate-800 hover:to-slate-50'}`}>
            <a.icon className="h-3.5 w-3.5" />{a.label}
          </button>
        ))}
      </div>

      <div ref={conteudoRef} className="space-y-4">
      {carregando ? (
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-16 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
        </div>
      ) : semDados ? (
        <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-16 text-center text-slate-400 text-xs">Nenhuma empresa liberada para o seu usuário.</div>
      ) : (
        <>
          {aba === 'classificacao' && <AbaClassificacao dados={dados} somaEmpresas={somaEmpresas} />}
          {aba === 'fechamento' && <AbaFechamento marcas={marcas} somaEmpresas={somaEmpresas} dados={dados} />}
          {aba === 'metaGrupo' && <AbaMetaGrupo dados={dados} meses={meses} somaEmpresas={somaEmpresas} />}
          {aba === 'metaGeral' && <AbaMetaGeral dados={dados} meses={meses} />}
          {aba === 'atacado' && <AbaAtacado marcas={marcas} dados={dados} meses={meses} somaEmpresas={somaEmpresas} />}
          {aba === 'servicos' && <AbaAtacado modo="servicos" marcas={marcas} dados={dados} meses={meses} somaEmpresas={somaEmpresas} />}
          {aba === 'realizados' && <AbaRealizados marcas={marcas} dados={dados} somaEmpresas={somaEmpresas} medidas={medidas} dataInicio={dataInicio} dataFim={dataFim} linhas={linhas} tiposOS={tiposOS} />}
          {aba === 'desempenho' && <AbaDesempenho medidas={medidas} empresas={empresasDoBi} dataInicio={periodoDesempenho.inicio} dataFim={periodoDesempenho.fim} recarga={recarga} />}
        </>
      )}
      </div>
    </div>
  )
}

// ── Classificação: ranking das casas ─────────────────────────────────────────────────────────────────────
// Tabelas no modelo do Power BI (pedido do usuário, 27/12/2026): faixa colorida com o título, cabeçalho branco com
// linha azul e a seta ▼ na coluna que ordena, linhas zebradas em cinza-claro.
const COR_FAIXA = { azul: '#1428a0', roxo: '#6b0f7a', laranja: '#e8703a' }
// 1ª coluna à esquerda; Marca (logo) e Classificação (selo) centralizadas; números à direita.
const alinhar = (colunas, i) => (i === 0 ? 'text-left' : ['Marca', 'Classif.'].includes(colunas[i]) ? 'text-center' : 'text-right')
// destaque: índice da coluna com fundo azul-claro (aba Realizados, coluna Realizado).
function TabelaPbi({ titulo, cor, colunas, ordenada, linhas, destaque = null }) {
  return (
    <div data-pdf-bloco className="rounded-sm overflow-hidden bg-white shadow-sm">
      <p className="px-2 py-1 text-[12px] font-bold uppercase text-white" style={{ background: COR_FAIXA[cor] }}>{titulo}</p>
      <div className="overflow-x-auto custom-scrollbar-light px-2 pb-2">
        <table className="w-full text-[12px] text-slate-800 border-collapse">
          <thead>
            <tr className="border-b border-[#3987e5]">
              {colunas.map((c, i) => (
                <th key={c} className={`px-1.5 pt-1.5 pb-1 font-normal whitespace-nowrap align-bottom ${alinhar(colunas, i)}`}>
                  {c}{ordenada === i && <span className="block text-[8px] leading-none text-slate-600">▼</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {/* Linha = lista de células, ou { celulas, tipo: 'grupo' | 'total', indent } (Fechamento: marca e total em negrito). */}
            {linhas.map((linha, r) => {
              const { celulas, tipo, indent = 0 } = Array.isArray(linha) ? { celulas: linha } : linha
              const fundo = tipo === 'total' ? 'bg-slate-200 font-bold border-t border-[#3987e5]' : tipo === 'grupo' ? 'bg-blue-50 font-bold' : r % 2 ? 'bg-slate-100' : 'bg-white'
              return (
                <tr key={r} className={fundo}>
                  {celulas.map((c, i) => (
                    <td key={i} className={`px-1.5 py-1 whitespace-nowrap ${alinhar(colunas, i)} ${i === destaque ? 'bg-[#a9cdf5]' : ''}`}
                      style={i === 0 && indent ? { paddingLeft: `${6 + indent * 18}px` } : undefined}>{c}</td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
// Coluna Marca: logo da marca (DAF / HONDA), com o nome escondido para leitor de tela e busca (27/12/2026).
// HONDA usa o logo das motos (asa + HONDA) enviado pelo usuário; o fundo branco do JPG some nas linhas cinza
// (mix-blend-multiply). Só neste BI — o LogosMarca das outras telas continua igual.
// Nome mostrado ao lado do logo nas linhas de marca (pedido do usuário, 27/12/2026): DAF = Caiobá Trucks, HONDA = Caiobá Motos.
const nomeMarca = (marca) => (marca === 'HONDA' ? 'CAIOBÁ MOTOS' : 'CAIOBÁ TRUCKS')
// Logos com largura e altura na proporção real da imagem (31/12/2026): o PDF (html2canvas) ignora object-contain e
// esticava os logos. HONDA 1384×218, DAF 2000×600, Grupo 583×451 — tamanho na altura do texto.
const LogoMarca = ({ marca }) => (
  <span className="inline-flex items-center justify-center" title={marca}>
    {marca === 'HONDA'
      ? <img src={logoHondaMotos} alt="HONDA" style={{ width: 76, height: 12 }} className="shrink-0 mix-blend-multiply" />
      : <img src={logoDaf} alt="DAF" style={{ width: 47, height: 14 }} className="shrink-0" />}
    <span className="sr-only">{marca}</span>
  </span>
)
const LogoGrupo = () => <img src={logoCaioba} alt="Grupo Caiobá" style={{ width: 23, height: 18 }} className="shrink-0 inline-block" />
function AbaClassificacao({ dados, somaEmpresas }) {
  const comDerivados = dados.map(e => ({ ...e, d: derivados(e.total) }))
  const ordenar = (campo) => [...comDerivados].sort((a, b) => (b.d[campo] ?? -Infinity) - (a.d[campo] ?? -Infinity))
  const grupo = derivados(somaEmpresas(dados))
  const nomeTabela = (n) => n.toUpperCase()
  return (
    <div data-pdf-bloco data-pdf-ajustar className="grid grid-cols-2 gap-x-8 gap-y-6 items-start">
      <TabelaPbi titulo="📊 Meta x Realizado" cor="azul" colunas={['Empresas Fantasia', 'Marca', '% Real', 'Classif.']} ordenada={2}
        linhas={ordenar('pctReal').map(e => [nomeTabela(e.nome), <LogoMarca marca={e.marca} />, fmtPct(e.d.pctReal), e.d.classe ? <SeloClasse classe={e.d.classe} /> : ''])} />
      <TabelaPbi titulo="💵 Ticket Médio" cor="roxo" colunas={['Empresas Fantasia', 'Marca', 'Ticket Médio']} ordenada={2}
        linhas={ordenar('ticket').map(e => [nomeTabela(e.nome), <LogoMarca marca={e.marca} />, e.d.ticket == null ? '—' : fmtMoeda(e.d.ticket)])} />
      <TabelaPbi titulo="💲 Margem de Venda" cor="laranja" colunas={['Empresas Fantasia', 'Marca', 'Margem']} ordenada={2}
        linhas={ordenar('margem').map(e => [nomeTabela(e.nome), <LogoMarca marca={e.marca} />, fmtPct(e.d.margem)])} />
      <TabelaPbi titulo="🏢 Grupo Caiobá" cor="azul" colunas={['Grupo', '% Real', 'Classif.', 'Margem']} ordenada={1}
        linhas={[[<span className="inline-flex items-center gap-2"><LogoGrupo />GRUPO CAIOBÁ</span>, fmtPct(grupo.pctReal), grupo.classe ? <SeloClasse classe={grupo.classe} /> : '', fmtPct(grupo.margem)]]} />
    </div>
  )
}

// ── Fechamento: Marca › Empresa com as três metas ────────────────────────────────────────────────────────
// Mesmo modelo das tabelas da Classificação (pedido do usuário, 27/12/2026): marca com o logo, casas abaixo.
const COLUNAS_FECHAMENTO = ['Marca / Empresas Fantasia', 'Meta Ouro 100%', 'Meta Prata 90%', 'Meta Bronze 80%', 'Realizado', '% Real', 'Classif.', 'Margem', 'Passagens', 'Ticket Médio']
const celulasFechamento = (rotulo, v) => {
  const d = derivados(v)
  return [
    rotulo, fmtMoeda(d.meta), fmtMoeda(d.meta * 0.9), fmtMoeda(d.meta * 0.8), fmtMoeda(d.realizado), fmtPct(d.pctReal),
    d.classe ? <SeloClasse classe={d.classe} /> : '', fmtPct(d.margem), fmtInt(d.pass), d.ticket == null ? '—' : fmtMoeda(d.ticket),
  ]
}
function AbaFechamento({ marcas, somaEmpresas, dados }) {
  const linhas = []
  for (const [marca, lista] of marcas) {
    linhas.push({ tipo: 'grupo', celulas: celulasFechamento(<span className="inline-flex items-center gap-2"><LogoMarca marca={marca} />{nomeMarca(marca)}</span>, somaEmpresas(lista)) })
    for (const e of lista) linhas.push({ indent: 1, celulas: celulasFechamento(e.nome.toUpperCase(), e.total) })
  }
  linhas.push({ tipo: 'total', celulas: celulasFechamento(<span className="inline-flex items-center gap-2"><LogoGrupo />GRUPO CAIOBÁ</span>, somaEmpresas(dados)) })
  return <TabelaPbi titulo="🏁 Fechamento" cor="azul" colunas={COLUNAS_FECHAMENTO} linhas={linhas} />
}

// ── Realizados: Marca › Empresa com Real Peças, Real Serviços, Realizado e Margem (pedido do usuário, 27/12/2026) ──
const fmtMoeda2 = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const fmtNum2 = (v) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
function AbaRealizados({ marcas, dados, somaEmpresas, medidas, dataInicio, dataFim, linhas: linhasMes = [], tiposOS = [] }) {
  // Calculadora ao lado do Real Peças (pedido do usuário, 31/12/2026): abre o valor por tipo de movimento (vendas,
  // seguradora, devoluções que abatem) para conferir com o painel da MicroWork / Dealer.net.
  // Serviços (pedido do usuário, 31/12/2026): não há tipo de movimento gravado em serviços — a calculadora abre o
  // Real Serviços por Tipo de O.S., com as linhas do mês que a tela já carregou (sem nova consulta).
  const [calc, setCalc] = useState(null) // { modo, titulo, norms, valor, itens? }
  const medidaPecas = medidas.find(m => m.slot_faturamento === 'realPecas')
  const medidaServicos = medidas.find(m => m.slot_faturamento === 'realServicos')
  const nomeTipo = new Map()
  for (const t of tiposOS) if (t.sigla && !nomeTipo.has(t.sigla)) nomeTipo.set(t.sigla, t.tipo_os)
  const itensServicos = (norms) => {
    const alvo = new Set(norms), m = new Map()
    for (const l of linhasMes) {
      if (l.medida_id !== medidaServicos?.id || !alvo.has(l.empresa_norm)) continue
      const sigla = String(l.tipo_os || '').trim() || '(sem tipo de O.S.)'
      const nome = nomeTipo.get(sigla)
      const k = nome && normalizaBusca(nome) !== normalizaBusca(sigla) ? `${sigla} — ${nome}` : sigla
      m.set(k, (m.get(k) || 0) + Number(l.soma || 0))
    }
    return [...m].map(([nome, valor]) => ({ nome, valor })).filter(i => Math.abs(i.valor) >= 0.005).sort((a, b) => (a.valor < 0) - (b.valor < 0) || b.valor - a.valor)
  }
  const botaoCalc = (aoClicar, rotulo) => (
    <button type="button" data-html2canvas-ignore onClick={aoClicar} title={rotulo} aria-label={rotulo}
      className="text-slate-400 hover:text-[#1428a0] transition-colors"><Calculator className="h-3.5 w-3.5" /></button>
  )
  const celulas = (rotulo, v, titulo, lista) => {
    const d = derivados(v)
    const pecas = (
      <span className="inline-flex items-center justify-end gap-1.5">
        {fmtNum2(d.realPecas)}
        {medidaPecas && botaoCalc(() => setCalc({ modo: 'pecas', titulo, norms: lista.map(e => e.norm), valor: d.realPecas }), 'Ver o faturamento de peças por tipo de movimento')}
      </span>
    )
    const servicos = (
      <span className="inline-flex items-center justify-end gap-1.5">
        {fmtNum2(d.realServicos)}
        {medidaServicos && botaoCalc(() => setCalc({ modo: 'servicos', titulo, norms: lista.map(e => e.norm), valor: d.realServicos, itens: itensServicos(lista.map(e => e.norm)) }), 'Ver o faturamento de serviços por Tipo de O.S.')}
      </span>
    )
    return [rotulo, pecas, servicos, fmtMoeda2(d.realizado), fmtPct(d.margem)]
  }
  const linhas = []
  for (const [marca, lista] of marcas) {
    linhas.push({ tipo: 'grupo', celulas: celulas(<span className="inline-flex items-center gap-2"><LogoMarca marca={marca} />{nomeMarca(marca)}</span>, somaEmpresas(lista), nomeMarca(marca), lista) })
    for (const e of lista) linhas.push({ indent: 1, celulas: celulas(e.nome.toUpperCase(), e.total, e.nome.toUpperCase(), [e]) })
  }
  linhas.push({ tipo: 'total', celulas: celulas(<span className="inline-flex items-center gap-2"><LogoGrupo />Total</span>, somaEmpresas(dados), 'GRUPO CAIOBÁ', dados) })
  return (
    <div className="max-w-4xl">
      <TabelaPbi titulo="💰 Realizados" cor="azul" colunas={['Marca', 'Real Peças', 'Real Serviços', 'Realizado', 'Margem']} destaque={3} linhas={linhas} />
      {calc && <CalculadoraPecas {...calc} medidaId={medidaPecas?.id} dataInicio={dataInicio} dataFim={dataFim} onFechar={() => setCalc(null)} />}
    </div>
  )
}

// Janela da calculadora: soma do Real Peças por tipo de movimento (natureza gravada no Atualizar, fato_bi_natureza_diario).
// Cada linha tem uma caixa: desmarcando, a "Soma dos marcados" refaz a conta na hora (ex.: tirar a Seguradora Balcão
// e a devolução para bater com o gráfico da MicroWork, que mostra só as vendas).
function CalculadoraPecas({ modo = 'pecas', itens: itensProntos = null, titulo, norms, valor, medidaId, dataInicio, dataFim, onFechar }) {
  const ehServicos = modo === 'servicos'
  const [itens, setItens] = useState(itensProntos)
  const [erro, setErro] = useState('')
  const [desmarcados, setDesmarcados] = useState(() => new Set())
  useEffect(() => {
    if (ehServicos) return
    let cancelado = false
    apiService.getBiNaturezaPeriodo({ dataInicio, dataFim, medidaIds: [medidaId], empresasNorm: norms })
      .then(l => {
        if (cancelado) return
        const m = new Map()
        for (const r of l || []) { const k = String(r.natureza || '').trim() || '(sem tipo de movimento)'; m.set(k, (m.get(k) || 0) + Number(r.soma || 0)) }
        setItens([...m].map(([nome, v]) => ({ nome, valor: v })).filter(i => Math.abs(i.valor) >= 0.005).sort((a, b) => (a.valor < 0) - (b.valor < 0) || b.valor - a.valor))
      })
      .catch(e => { if (!cancelado) { setItens([]); setErro(e.message) } })
    return () => { cancelado = true }
  }, [medidaId, dataInicio, dataFim, norms.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps
  const lista = itens || []
  const vendas = lista.filter(i => i.valor > 0).reduce((s, i) => s + i.valor, 0)
  const devolucoes = lista.filter(i => i.valor < 0).reduce((s, i) => s + i.valor, 0)
  const marcados = lista.filter(i => !desmarcados.has(i.nome)).reduce((s, i) => s + i.valor, 0)
  const diferenca = valor - (vendas + devolucoes)
  const alternar = (nome) => setDesmarcados(p => { const n = new Set(p); if (n.has(nome)) n.delete(nome); else n.add(nome); return n })
  const fmtBr = (iso) => iso.split('-').reverse().join('/')
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onFechar}>
      <div className="w-full max-w-xl max-h-[85vh] overflow-auto rounded-lg bg-white shadow-xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 px-4 py-3 text-white" style={{ background: COR_FAIXA.azul }}>
          <div>
            <p className="text-[13px] font-bold uppercase flex items-center gap-1.5"><Calculator className="h-4 w-4" /> Faturamento de {ehServicos ? 'Serviços' : 'Peças'} — {titulo}</p>
            <p className="text-[11px] opacity-90">{fmtBr(dataInicio)} a {fmtBr(dataFim)} · {ehServicos ? 'por Tipo de O.S.' : 'por tipo de movimento'}</p>
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="opacity-80 hover:opacity-100"><X className="h-4 w-4" /></button>
        </div>
        {!itens ? (
          <div className="p-10 text-center text-xs text-slate-400 flex items-center justify-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Carregando...</div>
        ) : erro ? (
          <p className="p-4 text-xs text-red-600">Não foi possível carregar: {erro}</p>
        ) : (
          <div className="p-4 space-y-3">
            <p className="text-[11px] text-slate-500">Desmarque {ehServicos ? 'um Tipo de O.S.' : 'um movimento'} para tirá-lo da soma e conferir com outro relatório.</p>
            <table className="w-full text-[12px]">
              <tbody>
                {lista.map((i, n) => (
                  <tr key={i.nome} className={n % 2 ? 'bg-slate-50' : ''}>
                    <td className="py-1 px-2 w-6"><input type="checkbox" checked={!desmarcados.has(i.nome)} onChange={() => alternar(i.nome)} aria-label={`Somar ${i.nome}`} /></td>
                    <td className={`py-1 px-2 ${desmarcados.has(i.nome) ? 'text-slate-400 line-through' : 'text-slate-700'}`}>{i.nome}</td>
                    <td className={`py-1 px-2 text-right tabular-nums ${i.valor < 0 ? 'text-red-600' : 'text-slate-800'} ${desmarcados.has(i.nome) ? 'opacity-40' : ''}`}>{fmtMoeda2(i.valor)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-300">
                {(!ehServicos || devolucoes < 0) && <>
                  <tr><td /><td className="py-1 px-2 text-slate-600">Vendas</td><td className="py-1 px-2 text-right tabular-nums">{fmtMoeda2(vendas)}</td></tr>
                  <tr><td /><td className="py-1 px-2 text-slate-600">Devoluções (abatem)</td><td className="py-1 px-2 text-right tabular-nums text-red-600">{fmtMoeda2(devolucoes)}</td></tr>
                </>}
                <tr className="font-bold"><td /><td className="py-1 px-2">{ehServicos ? 'Real Serviços' : 'Real Peças (vendas − devoluções)'}</td><td className="py-1 px-2 text-right tabular-nums">{fmtMoeda2(vendas + devolucoes)}</td></tr>
                <tr className="font-bold bg-[#a9cdf5]"><td /><td className="py-1.5 px-2">Soma dos marcados</td><td className="py-1.5 px-2 text-right tabular-nums">{fmtMoeda2(marcados)}</td></tr>
              </tfoot>
            </table>
            {Math.abs(diferenca) >= 0.01 && (
              <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-300 rounded-md px-3 py-2">
                {ehServicos
                  ? <>A soma por Tipo de O.S. difere do Real Serviços da tela em {fmtMoeda2(diferenca)}.</>
                  : <>{fmtMoeda2(diferenca)} do Real Peças da tela não têm tipo de movimento gravado (o relatório de origem não traz essa coluna).</>}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Desempenho: Realizado e Margem por ano desde 2020 (pedido do usuário, 27/12/2026) ─────────────────────
// Leitura própria, com as datas do cabeçalho da aba (padrão: últimos 5 anos contando o atual, até hoje). Realizado = Peças + Serviços;
// Margem = Lucro de Peças ÷ Real Peças; no Realizado, a variação % de cada ano sobre o anterior.
function AbaDesempenho({ medidas, empresas, dataInicio, dataFim, recarga = 0 }) {
  const [linhas, setLinhas] = useState(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    if (!medidas.length || !dataInicio || !dataFim || dataInicio > dataFim) return
    let cancelado = false
    setLinhas(null); setErro('')
    apiService.getBiMedidasMensalEmpresa({ dataInicio, dataFim, medidaIds: medidas.filter(m => ['realPecas', 'margemPecas', 'realServicos'].includes(m.slot_faturamento)).map(m => m.id) })
      .then(l => { if (!cancelado) setLinhas(l || []) })
      .catch(e => { if (!cancelado) { setLinhas([]); setErro(e.message) } })
    return () => { cancelado = true }
  }, [medidas, dataInicio, dataFim, recarga])
  // Uma série por bloco (pedido do usuário, 28/12/2026): Grupo Caiobá, Caiobá Trucks e Caiobá Motos, separados.
  // Só entram as marcas com empresa liberada ao usuário.
  const series = useMemo(() => {
    if (!linhas) return []
    const slotDe = new Map(medidas.map(m => [m.id, m.slot_faturamento]))
    const marcaDe = new Map(empresas.map(e => [normalizaBusca(e.nome_empresa_sistema || e.empresa_fantasia || e.nome_empresa), /motos/i.test(e.agrupamento_nome || '') ? 'HONDA' : 'DAF']))
    const acc = { GRUPO: new Map(), DAF: new Map(), HONDA: new Map() }
    const somar = (mapa, ano, slot, v) => {
      const a = mapa.get(ano) || { realPecas: 0, margemPecas: 0, realServicos: 0 }
      if (slot in a) a[slot] += v
      mapa.set(ano, a)
    }
    for (const l of linhas) {
      const marca = marcaDe.get(l.empresa_norm)
      if (!marca) continue
      const ano = Number(l.ano), slot = slotDe.get(l.medida_id), v = Number(l.soma || 0)
      somar(acc.GRUPO, ano, slot, v)
      somar(acc[marca], ano, slot, v)
    }
    const lista = (mapa) => [...mapa.entries()].sort((x, y) => x[0] - y[0]).map(([ano, v]) => ({
      ano: String(ano), realizado: v.realPecas + v.realServicos, margem: v.realPecas ? (v.margemPecas / v.realPecas) * 100 : 0,
    }))
    const marcasComEmpresa = new Set(marcaDe.values())
    return [
      { chave: 'GRUPO', anos: lista(acc.GRUPO) },
      ...['DAF', 'HONDA'].filter(m => marcasComEmpresa.has(m)).map(m => ({ chave: m, anos: lista(acc[m]) })),
    ]
  }, [linhas, medidas, empresas])
  const anos = series[0]?.anos || []

  if (!linhas) return <div className="bg-white rounded-lg border border-slate-200 shadow-sm p-16 text-center text-slate-400 text-xs flex items-center justify-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Carregando os anos...</div>
  // Realizado por Ano (pedido do usuário, 28/12/2026): entre duas barras seguidas, a variação % do ano sobre o anterior —
  // linha que sai do topo da barra anterior, selo com o % no meio e seta descendo na barra do ano (verde sobe, vermelho cai).
  // As posições das barras são anotadas na ordem em que os rótulos são desenhados (o índice 0 vem antes do 1, e assim por diante).
  const conteudoVariacao = (anos, campo) => {
    const pos = []
    return (p) => {
      const i = Number(p.index), cx = Number(p.x) + Number(p.width) / 2, cy = Number(p.y)
      pos[i] = { cx, cy }
      const a = pos[i - 1], ant = anos[i - 1]?.[campo], at = anos[i]?.[campo]
      if (!i || !a || !ant) return null
      const v = at / ant - 1
      const cor = v >= 0 ? '#15803d' : '#dc2626'
      const topo = Math.min(a.cy, cy) - 44, ya = a.cy - 20, yb = cy - 20
      const x1 = a.cx + 10, x2 = cx - 10, mx = (x1 + x2) / 2
      const txt = `${v >= 0 ? '+' : ''}${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%`
      return (
        <g>
          <path d={`M${x1},${ya} V${topo} H${x2} V${yb - 6}`} fill="none" stroke="#334155" strokeWidth={1.2} />
          <path d={`M${x2 - 4},${yb - 7} L${x2},${yb} L${x2 + 4},${yb - 7} Z`} fill="#334155" />
          <rect x={mx - 24} y={topo - 9} width={48} height={18} rx={9} fill="#fff" stroke={cor} strokeWidth={1.2} />
          <text x={mx} y={topo + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill={cor}>{txt}</text>
        </g>
      )
    }
  }
  const grafico = (anos, titulo, campo, fmt, comVariacao = false, bloco = '') => (
    <div data-pdf-bloco data-pdf-grafico={bloco} className="bg-white rounded-lg border border-slate-200 shadow-sm p-4">
      <p className="text-sm font-semibold text-slate-800 mb-2">{titulo}</p>
      <ResponsiveContainer width="100%" height={comVariacao ? 300 : 260}>
        <BarChart data={anos} margin={{ top: comVariacao ? 64 : 24, right: 12, left: 12, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="ano" tick={{ fontSize: 12, fill: '#475569' }} />
          <YAxis hide />
          <Bar dataKey={campo} fill="#118dff" radius={[3, 3, 0, 0]} maxBarSize={120} isAnimationActive={false}>
            <LabelList dataKey={campo} position="top" formatter={fmt} style={{ fontSize: 11, fill: '#475569' }} />
            {comVariacao && <LabelList dataKey={campo} content={conteudoVariacao(anos, campo)} />}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
  return (
    <div className="space-y-5">
      {erro && <p className="text-[11px] text-red-600 bg-white rounded px-2 py-1">Não foi possível carregar: {erro}</p>}
      {anos.length < Number(dataFim.slice(0, 4)) - Number(dataInicio.slice(0, 4)) + 1 && (
        <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-300 rounded-md px-3 py-2">
          Anos com realizado gravado: {anos.map(a => a.ano).join(', ') || 'nenhum'}. Os demais anos do período aparecem aqui conforme o histórico for carregado.
        </p>
      )}
      {series.map(({ chave, anos: dadosBloco }) => (
        <section key={chave} className="space-y-2">
          <h2 className="flex items-center gap-2 text-[13px] font-bold text-white uppercase">
            {chave === 'GRUPO' ? <><span className="bg-white rounded px-1.5 py-0.5 inline-flex items-center"><LogoGrupo /></span>Grupo Caiobá</> : <><span className="bg-white rounded px-1.5 py-0.5 inline-flex items-center"><LogoMarca marca={chave} /></span>{nomeMarca(chave)}</>}
          </h2>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {grafico(dadosBloco, 'Realizado por Ano', 'realizado', (v) => fmtMoeda(v), true, chave === 'GRUPO' ? 'GRUPO CAIOBÁ' : nomeMarca(chave))}
            {grafico(dadosBloco, 'Margem por Ano', 'margem', (v) => `${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`, false, chave === 'GRUPO' ? 'GRUPO CAIOBÁ' : nomeMarca(chave))}
          </div>
        </section>
      ))}
    </div>
  )
}

// ── Meta Grupo / Meta Geral: mês a mês ───────────────────────────────────────────────────────────────────
// Meta Grupo no modelo do Power BI (pedido do usuário, 27/12/2026): matriz com as linhas Meta / Realizado / % Real /
// Margem e os meses nas colunas, agrupados por Ano, com uma coluna Total (azul) no fim de cada ano.
// Seta do % Real em relação ao MÊS ANTERIOR (pedido do usuário, 27/12/2026): ▲ verde subiu, ▼ vermelha caiu,
// ▬ amarela igual. Sem mês anterior com % (1º mês do período ou mês sem meta) e nas colunas Total, sem seta.
function IconePct({ pct, anterior }) {
  if (pct == null || anterior == null) return null
  const dif = Math.round(pct * 10000) - Math.round(anterior * 10000)
  if (dif > 0) return <ArrowUp className="h-3.5 w-3.5 text-green-600 shrink-0" strokeWidth={3} />
  if (dif < 0) return <ArrowDown className="h-3.5 w-3.5 text-red-600 shrink-0" strokeWidth={3} />
  return <Minus className="h-3.5 w-3.5 text-amber-500 shrink-0" strokeWidth={4} />
}
// modo 'atacado' (27/12/2026): linhas do Balcão Peças — Meta Peças / Real Peças / % Real Peças / Mrg Peças.
function TabelaPivotMeses({ titulo, meses, valorDoMes, modo = 'geral' }) {
  const campoPct = modo === 'atacado' ? 'pctPecas' : modo === 'servicos' ? 'pctServicos' : 'pctReal'
  // Colunas: por ano, os meses e o Total do ano.
  const anos = []
  for (const m of meses) {
    let a = anos.find(x => x.ano === m.ano)
    if (!a) { a = { ano: m.ano, meses: [] }; anos.push(a) }
    a.meses.push(m)
  }
  const colunas = anos.flatMap(a => [
    ...a.meses.map(m => ({ chave: m.chave, rotulo: NOMES_MES[m.mes - 1], total: false, v: derivados(valorDoMes(m.chave)) })),
    { chave: `total-${a.ano}`, rotulo: 'Total', total: true, v: derivados(a.meses.reduce((acc, m) => somar(acc, valorDoMes(m.chave)), vazio())) },
  ])
  // % do mês anterior (pula as colunas Total) para a seta do % Real.
  let pctAnt = null
  for (const c of colunas) { if (c.total) continue; c.v.pctAnterior = pctAnt; pctAnt = c.v[campoPct] }
  const celPct = (pct, anterior) => (pct == null ? '' : <span className="inline-flex items-center justify-between gap-2 w-full"><IconePct pct={pct} anterior={anterior} /><span className="ml-auto">{fmtPct(pct)}</span></span>)
  // modo 'servicos' (27/12/2026): igual ao Balcão Peças, com a meta e o real de Serviços.
  const LINHAS = modo === 'servicos' ? [
    { rotulo: 'Meta Serviços', cel: (v) => (v.metaServicos ? fmtMoeda(v.metaServicos) : '') },
    { rotulo: 'Real Serviços', cel: (v) => (v.realServicos ? fmtMoeda(v.realServicos) : '') },
    { rotulo: '% Real Serviços', cel: (v) => celPct(v.pctServicos, v.pctAnterior) },
    { rotulo: 'Classif.', cel: (v) => { const c = classificar(v.pctServicos); return c ? <SeloClasse classe={c} /> : '' } },
    { rotulo: 'Mrg Serviços', cel: (v) => fmtPct(v.mrgServicos) },
  ] : modo === 'atacado' ? [
    { rotulo: 'Meta Peças', cel: (v) => (v.metaPecas ? fmtMoeda(v.metaPecas) : '') },
    { rotulo: 'Real Peças', cel: (v) => (v.balcaoPecas ? fmtMoeda(v.balcaoPecas) : '') },
    { rotulo: '% Real Peças', cel: (v) => celPct(v.pctPecas, v.pctAnterior) },
    // Classificação do Balcão Peças pelo % Real Peças (mesmas faixas: Ouro ≥ 100%, Prata ≥ 90%, Bronze ≥ 80%) — 27/12/2026
    { rotulo: 'Classif.', cel: (v) => { const c = classificar(v.pctPecas); return c ? <SeloClasse classe={c} /> : '' } },
    { rotulo: 'Mrg Peças', cel: (v) => fmtPct(v.mrgBalcao) },
  ] : [
    { rotulo: 'Meta', cel: (v) => (v.meta ? fmtMoeda(v.meta) : '') },
    { rotulo: 'Realizado', cel: (v) => (v.realizado ? fmtMoeda(v.realizado) : '') },
    { rotulo: '% Real', cel: (v) => (v.pctReal == null ? '' : <span className="inline-flex items-center justify-between gap-2 w-full"><IconePct pct={v.pctReal} anterior={v.pctAnterior} /><span className="ml-auto">{fmtPct(v.pctReal)}</span></span>) },
    // Classificação logo abaixo do % Real (pedido do usuário, 27/12/2026)
    { rotulo: 'Classif.', cel: (v) => (v.classe ? <SeloClasse classe={v.classe} /> : '') },
    { rotulo: 'Margem', cel: (v) => fmtPct(v.margem) },
  ]
  const clsTotal = 'bg-[#1428a0] text-white font-bold'
  return (
    <div data-pdf-bloco data-pdf-largo className="rounded-sm overflow-hidden bg-white shadow-sm">
      <p className="px-2 py-1 text-[12px] font-bold uppercase text-white" style={{ background: COR_FAIXA.azul }}>{titulo}</p>
      <div className="overflow-x-auto custom-scrollbar-light px-2 pb-2">
        <table className="text-[12px] text-slate-800 border-collapse">
          <thead>
            <tr>
              <th className="px-1.5 pt-1.5 text-left font-normal align-top" rowSpan={2}>Ano</th>
              {anos.map(a => <th key={a.ano} colSpan={a.meses.length + 1} className="px-1.5 pt-1.5 text-left font-normal">{a.ano}</th>)}
            </tr>
            <tr className="border-b border-[#3987e5]">
              {colunas.map(c => <th key={c.chave} className={`px-1.5 pb-1 text-left whitespace-nowrap ${c.total ? 'font-bold' : 'font-normal'}`}>{c.rotulo}</th>)}
            </tr>
          </thead>
          <tbody>
            {LINHAS.map((l, r) => (
              <tr key={l.rotulo} className={r % 2 ? 'bg-slate-100' : 'bg-white'}>
                <td className="px-1.5 py-1 whitespace-nowrap border-r border-[#3987e5]">{l.rotulo}</td>
                {colunas.map(c => <td key={c.chave} className={`px-1.5 py-1 whitespace-nowrap text-right min-w-[96px] ${c.total ? clsTotal : ''}`}>{l.cel(c.v)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
function AbaMetaGrupo({ dados, meses, somaEmpresas }) {
  return <TabelaPivotMeses titulo="Grupo Caiobá" meses={meses} valorDoMes={(k) => somaEmpresas(dados, k)} />
}
// Meta Geral no mesmo modelo da Meta Grupo (pedido do usuário, 27/12/2026): uma matriz por casa, uma embaixo da outra.
function AbaMetaGeral({ dados, meses }) {
  return (
    <div className="space-y-5">
      {dados.map(e => <TabelaPivotMeses key={e.id} titulo={e.nome} meses={meses} valorDoMes={(k) => e.porMes.get(k) || vazio()} />)}
    </div>
  )
}

// ── Atacado: Balcão Peças por marca, mês a mês ───────────────────────────────────────────────────────────
// Balcão Peças (ex-Atacado) no mesmo modelo da Meta Grupo (pedido do usuário, 27/12/2026): uma matriz por marca e a do grupo.
function AbaAtacado({ marcas, dados, meses, somaEmpresas, modo = 'atacado' }) {
  const titulo = (marca) => nomeMarca(marca)
  return (
    <div className="space-y-5">
      {marcas.map(([marca, lista]) => (
        <TabelaPivotMeses key={marca} modo={modo} titulo={titulo(marca, lista)} meses={meses} valorDoMes={(k) => somaEmpresas(lista, k)} />
      ))}
      {marcas.length > 1 && <TabelaPivotMeses modo={modo} titulo="GRUPO CAIOBÁ" meses={meses} valorDoMes={(k) => somaEmpresas(dados, k)} />}
    </div>
  )
}
