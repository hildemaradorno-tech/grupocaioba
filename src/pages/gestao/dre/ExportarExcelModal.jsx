import React, { useEffect, useRef, useState } from 'react'
import { X, FileSpreadsheet, FileText, Loader2 } from 'lucide-react'
import { apiService } from '../../../services/api'
import { prepararCadastros, montarFatos, listarMeses, CENTROS_POS_VENDA } from './motorDre'
import AnaliseResultado from './AnaliseResultado'

// DRE › engrenagem › Exportar. Três modelos:
//  • gerencial    — Excel: REALIZADO somado até a conta analítica
//  • orcamentaria — Excel: ORÇADO × REALIZADO (e diferença) até a conta analítica
//  • analise      — PDF: a aba Análise de Resultado do período (mesmo visual da tela, página A4 deitada)
// Leve: uma linha por empresa × mês × centro × conta analítica (sem lançamentos). Se o período já está na tela,
// reaproveita os dados; senão faz UMA consulta (ctb_dre_dados). xlsx / jsPDF / html2canvas carregam só na hora.
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const INPUT = 'text-xs px-2 py-1.5 rounded-md border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/30'
export const MODELOS_EXPORTAR = {
  gerencial: { titulo: 'Exportar DRE Gerencial', sub: 'Excel · realizado até a conta analítica', pdf: false },
  orcamentaria: { titulo: 'Exportar DRE Orçamentária', sub: 'Excel · orçado × realizado até a conta analítica', pdf: false },
  analise: { titulo: 'Exportar Análise de Resultado', sub: 'PDF · mesmo modelo da aba Análise de Resultado', pdf: true },
}
const espera = (ms) => new Promise(ok => setTimeout(ok, ms))
const rotPeriodo = (de, ate) => { const r = (m) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`; return de === ate ? r(de) : `${r(de)} a ${r(ate)}` }

export default function ExportarExcelModal({ modelo = 'orcamentaria', empresaIds, nomeEmpresas, deInicial, ateInicial, dadosTela, base, visualPorId, nomeEmpresa, rotuloCentro, centrosPermitidos = null, onClose }) {
  const cfg = MODELOS_EXPORTAR[modelo]
  // Análise abre no período da tela (o relatório é do ano até o mês); os Excel, no último mês.
  const [de, setDe] = useState(cfg.pdf ? deInicial : ateInicial)
  const [ate, setAte] = useState(ateInicial)
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState(null)
  const [info, setInfo] = useState('')
  const [pdfDados, setPdfDados] = useState(null) // { fatos, meses } — Análise montada fora da tela para virar PDF
  const areaPdf = useRef(null)

  const carregarFatos = async () => {
    const naTela = dadosTela && de >= deInicial && ate <= ateInicial
    const dados = naTela ? dadosTela : await apiService.getCtbDreDados(empresaIds, de + '-01', ate + '-01')
    const cad = prepararCadastros({ contas: dados.contas, centros: base.centros, linhasDre: base.linhasDre })
    const fatos = montarFatos({ realizado: dados.realizado, orcado: dados.orcado, cad }).fatos
    // Usuário restrito por Centro de Resultado (Usuários › Liberar Acessos): só os centros liberados.
    return centrosPermitidos ? fatos.filter(f => f.centro && centrosPermitidos.has(f.centro)) : fatos
  }

  const exportarExcel = async (fatos) => {
    const comOrcado = modelo === 'orcamentaria'
    const linhas = new Map()
    for (const f of fatos) {
      if (f.mes < de || f.mes > ate || (!comOrcado && f.t !== 'R')) continue
      const conta = f.conta || f.vinc
      const k = [f.empresa_id, f.mes, f.centro || '', conta.id].join('|')
      let l = linhas.get(k)
      if (!l) {
        l = {
          empresa: nomeEmpresa(f.empresa_id), ano: Number(f.mes.slice(0, 4)), mes: MESES[Number(f.mes.slice(5, 7)) - 1], ordemMes: f.mes,
          grupo: f.dre.codigo_grupo, linhaDre: f.dre.descricao, centro: f.centro ? rotuloCentro(f.centro) : '(Sem centro de resultado)',
          sintCod: f.vinc.codigo, sintDesc: f.vinc.descricao, analCod: conta.codigo, analDesc: conta.descricao, R: 0, O: 0,
        }
        linhas.set(k, l)
      }
      l[f.t] += f.valor
    }
    const ordenadas = [...linhas.values()]
      .filter(l => Math.abs(l.R) >= 0.005 || Math.abs(l.O) >= 0.005)
      .sort((a, b) => a.empresa.localeCompare(b.empresa, 'pt-BR') || a.ordemMes.localeCompare(b.ordemMes) || a.grupo - b.grupo
        || a.analCod.localeCompare(b.analCod, 'pt-BR', { numeric: true }) || a.centro.localeCompare(b.centro, 'pt-BR'))
    if (!ordenadas.length) throw new Error('Nenhum valor no período escolhido.')

    setInfo(`Gerando o arquivo (${ordenadas.length.toLocaleString('pt-BR')} linhas)...`)
    const XLSX = await import('xlsx')
    const r2 = (v) => Math.round(v * 100) / 100
    const fixas = ['Empresa', 'Ano', 'Mês', 'Cód. Grupo DRE', 'Linha da DRE', 'Centro de Resultado', 'Conta Sintética', 'Descrição Sintética', 'Conta Analítica', 'Descrição Analítica']
    const cab = comOrcado ? [...fixas, 'Orçado', 'Realizado', 'Diferença (Real − Orç.)'] : [...fixas, 'Realizado']
    const aoa = [cab, ...ordenadas.map(l => {
      const base = [l.empresa, l.ano, l.mes, l.grupo, l.linhaDre, l.centro, l.sintCod, l.sintDesc, l.analCod, l.analDesc]
      return comOrcado ? [...base, r2(l.O), r2(l.R), r2(l.R - l.O)] : [...base, r2(l.R)]
    })]
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    const colsValor = comOrcado ? [10, 11, 12] : [10]
    for (let r = 1; r < aoa.length; r++) for (const c of colsValor) { const cel = ws[XLSX.utils.encode_cell({ r, c })]; if (cel) cel.z = '#,##0.00;[Red]-#,##0.00' }
    ws['!cols'] = [28, 6, 5, 8, 38, 26, 16, 36, 18, 40, 15, 15, 17].slice(0, cab.length).map(w => ({ wch: w }))
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 1, c: cab.length - 1 } }) }
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, comOrcado ? 'DRE Orçamentária' : 'DRE Gerencial')
    XLSX.utils.book_append_sheet(wb, abaEbitda(XLSX, fatos, comOrcado, r2), 'EBIT, EBITDA e LAIR')
    XLSX.utils.book_append_sheet(wb, abaAbsorcao(XLSX, fatos, comOrcado, r2), 'Absorção Pós-Vendas')
    const per = de === ate ? de : `${de}_a_${ate}`
    XLSX.writeFile(wb, `${comOrcado ? 'DRE Orcamentaria' : 'DRE Gerencial'} - ${per}.xlsx`, { compression: true })
  }

  // Aba "EBIT e EBITDA" (26/12/2026) — mesma conta das linhas da tela: EBIT = linhas da DRE até o grupo 13;
  // EBITDA = EBIT + depreciações e amortizações (contas com DEPRECIA…/AMORTIZA… na descrição, dentro do EBIT).
  // Por empresa × mês, total do período por empresa e, com mais de uma empresa, o consolidado.
  // LAIR (26/12/2026) = EBIT + ( - ) Receitas e Despesas Financeiras (grupo 14) + ( - ) Não Operacionais (grupo 15) — linhas até o grupo 17.
  const abaEbitda = (XLSX, fatos, comOrcado, r2) => {
    const medidas = comOrcado ? ['O', 'R'] : ['R']
    const semAc = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
    const acc = new Map() // empresa|mes → { O:{ebit,dep,fin,nop}, R:{...} }
    const novo = () => ({ O: { ebit: 0, dep: 0, fin: 0, nop: 0 }, R: { ebit: 0, dep: 0, fin: 0, nop: 0 } })
    for (const f of fatos) {
      if (f.mes < de || f.mes > ate || !medidas.includes(f.t) || f.dre?.tipo !== 'A' || f.dre.codigo_grupo > 17) continue
      const g = f.dre.codigo_grupo
      const ehDep = g <= 11 && /DEPRECIA|AMORTIZA/.test(semAc((f.conta || f.vinc)?.descricao))
      for (const k of [f.empresa_id + '|' + f.mes, f.empresa_id + '|TOTAL', '__todas|' + f.mes, '__todas|TOTAL']) {
        if (!acc.has(k)) acc.set(k, novo())
        const a = acc.get(k)[f.t]
        if (g <= 13) a.ebit += f.valor
        else if (g === 14) a.fin += f.valor
        else a.nop += f.valor // 15 e 16 (até o LAIR)
        if (ehDep) a.dep -= f.valor // soma de volta (despesa vem negativa)
      }
    }
    const empresasIds = [...new Set([...acc.keys()].map(k => k.split('|')[0]).filter(e => e !== '__todas'))]
      .sort((a, b) => nomeEmpresa(a).localeCompare(nomeEmpresa(b), 'pt-BR'))
    const meses = listarMeses(de, ate)
    const blocos = [...empresasIds, ...(empresasIds.length > 1 ? ['__todas'] : [])]
    const cab = ['Empresa', 'Ano', 'Mês', ...medidas.flatMap(t => {
      const n = t === 'O' ? 'Orçado' : 'Realizado'
      return [`EBIT (${n})`, `(+) Depreciações e Amortizações (${n})`, `EBITDA (${n})`,
        `Receitas e Despesas Financeiras (${n})`, `Receitas e Despesas Não Operacionais (${n})`, `LAIR (${n})`]
    })]
    const aoa = [cab]
    for (const e of blocos) {
      const nome = e === '__todas' ? 'CONSOLIDADO' : nomeEmpresa(e)
      for (const k of [...meses, 'TOTAL']) {
        const a = acc.get(e + '|' + k)
        if (!a && k !== 'TOTAL') continue
        const v = a || novo()
        aoa.push([nome, k === 'TOTAL' ? '' : Number(k.slice(0, 4)), k === 'TOTAL' ? 'Total do período' : MESES[Number(k.slice(5, 7)) - 1],
          ...medidas.flatMap(t => [r2(v[t].ebit), r2(v[t].dep), r2(v[t].ebit + v[t].dep), r2(v[t].fin), r2(v[t].nop), r2(v[t].ebit + v[t].fin + v[t].nop)])])
      }
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    for (let r = 1; r < aoa.length; r++) for (let c = 3; c < cab.length; c++) {
      const cel = ws[XLSX.utils.encode_cell({ r, c })]; if (cel) cel.z = '#,##0.00;[Red]-#,##0.00'
    }
    ws['!cols'] = [30, 6, 16, ...medidas.flatMap(() => [18, 30, 18, 28, 32, 18])].map(w => ({ wch: w }))
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 1, c: cab.length - 1 } }) }
    return ws
  }

  // Aba "Absorção Pós-Vendas" (22/12/2026) — mesma conta da linha % ABSORÇÃO DO PÓS-VENDAS da tela:
  // quanto o pós-venda cobre das despesas gerais = Resultado Bruto dos centros de Pós-Venda (grupos 1 a 8)
  // ÷ |( - ) Despesas (grupo 10) da loja, todos os centros|. Por empresa × mês,
  // total do período por empresa e, com mais de uma empresa, o consolidado.
  const abaAbsorcao = (XLSX, fatos, comOrcado, r2) => {
    const pv = new Set(Object.values(visualPorId || {}).filter(v => CENTROS_POS_VENDA.includes(v.codigo)).map(v => v.id))
    const medidas = comOrcado ? ['O', 'R'] : ['R']
    const acc = new Map() // empresa|mes → { O:{pv,desp}, R:{pv,desp} }
    const pegar = (k) => { if (!acc.has(k)) acc.set(k, { O: { pv: 0, desp: 0 }, R: { pv: 0, desp: 0 } }); return acc.get(k) }
    for (const f of fatos) {
      if (f.mes < de || f.mes > ate || !medidas.includes(f.t) || f.dre?.tipo !== 'A') continue
      const ehPv = f.dre.codigo_grupo <= 8 && f.centro && pv.has(f.centro) // resultado bruto só do Pós-Venda
      const ehDesp = f.dre.codigo_grupo === 10 // despesas gerais (todos os centros)
      if (!ehPv && !ehDesp) continue
      for (const k of [f.empresa_id + '|' + f.mes, f.empresa_id + '|TOTAL', '__todas|' + f.mes, '__todas|TOTAL']) {
        const a = pegar(k)[f.t]
        if (ehPv) a.pv += f.valor; else a.desp += f.valor
      }
    }
    const pct = (a) => a.desp ? a.pv / Math.abs(a.desp) : null
    const empresasIds = [...new Set([...acc.keys()].map(k => k.split('|')[0]).filter(e => e !== '__todas'))]
      .sort((a, b) => nomeEmpresa(a).localeCompare(nomeEmpresa(b), 'pt-BR'))
    const meses = listarMeses(de, ate)
    const blocos = [...empresasIds, ...(empresasIds.length > 1 ? ['__todas'] : [])]
    const cab = ['Empresa', 'Ano', 'Mês', ...medidas.flatMap(t => {
      const n = t === 'O' ? 'Orçado' : 'Realizado'
      return [`Resultado Bruto Pós-Venda (${n})`, `( - ) Despesas gerais (${n})`, `% Absorção (${n})`]
    })]
    const aoa = [cab]
    for (const e of blocos) {
      const nome = e === '__todas' ? 'CONSOLIDADO' : nomeEmpresa(e)
      for (const k of [...meses, 'TOTAL']) {
        const a = acc.get(e + '|' + k)
        if (!a && k !== 'TOTAL') continue
        const v = a || { O: { pv: 0, desp: 0 }, R: { pv: 0, desp: 0 } }
        aoa.push([nome, k === 'TOTAL' ? '' : Number(k.slice(0, 4)), k === 'TOTAL' ? 'Total do período' : MESES[Number(k.slice(5, 7)) - 1],
          ...medidas.flatMap(t => [r2(v[t].pv), r2(v[t].desp), pct(v[t])])])
      }
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa)
    for (let r = 1; r < aoa.length; r++) medidas.forEach((_, i) => {
      for (const [c, z] of [[3 + i * 3, '#,##0.00;[Red]-#,##0.00'], [4 + i * 3, '#,##0.00;[Red]-#,##0.00'], [5 + i * 3, '0.00%']]) {
        const cel = ws[XLSX.utils.encode_cell({ r, c })]; if (cel) cel.z = z
      }
    })
    ws['!cols'] = [30, 6, 16, ...medidas.flatMap(() => [24, 20, 16])].map(w => ({ wch: w }))
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: aoa.length - 1, c: cab.length - 1 } }) }
    return ws
  }

  // PDF da Análise: a aba é montada fora da tela (largura fixa) e cada seção vira imagem numa página A4 deitada.
  useEffect(() => {
    if (!pdfDados) return
    let vivo = true
    ;(async () => {
      try {
        await espera(700) // gráficos medem o espaço e desenham
        const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')])
        // Tailwind deixa img/svg como bloco e o html2canvas desloca o texto: estilo temporário durante a captura.
        const fix = document.createElement('style')
        fix.textContent = 'img{display:inline}'
        document.head.appendChild(fix)
        const pdf = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' })
        const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight(), M = 22, TOPO = 46
        const CW = W - 2 * M, CH = H - TOPO - M
        let pagina = 0, y = TOPO
        const cabecalho = () => {
          pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12); pdf.setTextColor(31, 56, 100)
          pdf.text('ANÁLISE DE RESULTADO — Margem de Contribuição · Orçado x Realizado', M, 24)
          pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(90, 90, 90)
          pdf.text(`${nomeEmpresas} · ${rotPeriodo(de, ate)}`, M, 37)
          pdf.text(`pág. ${pagina}`, W - M, H - 8, { align: 'right' })
        }
        const novaPagina = () => { if (pagina) pdf.addPage(); pagina++; y = TOPO; cabecalho() }
        novaPagina()
        try {
          const secoes = [...areaPdf.current.querySelectorAll('section')]
          for (let i = 0; i < secoes.length && vivo; i++) {
            setInfo(`Gerando o PDF (${i + 1}/${secoes.length})...`)
            const canvas = await html2canvas(secoes[i], { scale: 2, backgroundColor: '#ffffff', logging: false })
            const esc = CW / canvas.width
            let alturaPt = canvas.height * esc
            if (y > TOPO && y + Math.min(alturaPt, CH) > H - M) novaPagina()
            // seção maior que a página: fatia a imagem
            let origem = 0
            while (alturaPt > 0.5) {
              const cabe = Math.min(alturaPt, H - M - y)
              const px = Math.round(cabe / esc)
              const parte = document.createElement('canvas')
              parte.width = canvas.width; parte.height = px
              parte.getContext('2d').drawImage(canvas, 0, origem, canvas.width, px, 0, 0, canvas.width, px)
              pdf.addImage(parte.toDataURL('image/jpeg', 0.92), 'JPEG', M, y, CW, cabe)
              origem += px; alturaPt -= cabe; y += cabe + 12
              if (alturaPt > 0.5) novaPagina()
            }
          }
        } finally { fix.remove() }
        if (!vivo) return
        const per = de === ate ? de : `${de}_a_${ate}`
        pdf.save(`Analise de Resultado - ${per}.pdf`)
        onClose()
      } catch (err) {
        if (vivo) { setErro(err.message || String(err)); setInfo(''); setGerando(false); setPdfDados(null) }
      }
    })()
    return () => { vivo = false }
  }, [pdfDados]) // eslint-disable-line react-hooks/exhaustive-deps

  const exportar = async () => {
    if (!de || !ate || de > ate) { setErro('Escolha um período válido (início antes do fim).'); return }
    setGerando(true); setErro(null); setInfo('Buscando os dados...')
    try {
      const fatos = await carregarFatos()
      if (cfg.pdf) { setInfo('Montando a análise...'); setPdfDados({ fatos, meses: listarMeses(de, ate) }); return } // segue no efeito acima
      setInfo('Montando a planilha...')
      await exportarExcel(fatos)
      onClose()
    } catch (err) {
      setErro(err.message || String(err)); setInfo(''); setGerando(false)
    }
  }

  const Icone = cfg.pdf ? FileText : FileSpreadsheet
  return (
    <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-white rounded-xl border border-slate-200 w-[440px] max-w-[96vw] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded-lg ${cfg.pdf ? 'bg-red-100' : 'bg-emerald-100'}`}><Icone className={`h-5 w-5 ${cfg.pdf ? 'text-red-600' : 'text-emerald-600'}`} /></div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">{cfg.titulo}</h2>
              <p className="text-[11px] text-slate-500">{cfg.sub}</p>
            </div>
          </div>
          <button onClick={onClose} disabled={gerando} className="text-slate-400 hover:text-slate-600 disabled:opacity-40"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div className="flex items-end gap-2">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold uppercase text-slate-600">De</label>
              <input type="month" value={de} onChange={e => e.target.value && setDe(e.target.value)} className={INPUT} disabled={gerando} />
            </div>
            <span className="text-xs text-slate-500 pb-2">até</span>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-bold uppercase text-slate-600">Até</label>
              <input type="month" value={ate} onChange={e => e.target.value && setAte(e.target.value)} className={INPUT} disabled={gerando} />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 leading-snug">
            Empresas: as selecionadas no topo da DRE.{' '}
            {cfg.pdf
              ? 'O PDF traz todas as seções da aba Análise de Resultado; os "últimos 3 meses" são os 3 últimos do período escolhido.'
              : 'Uma linha por empresa, mês, centro de resultado e conta analítica, com Cód. Grupo DRE, Linha da DRE, Conta Sintética e Conta Analítica. As abas "EBIT, EBITDA e LAIR" e "Absorção Pós-Vendas" trazem esses resultados por empresa e mês.'}
          </p>
          {info && <p className="text-[11px] text-slate-600 flex items-center gap-2"><Loader2 className="h-3.5 w-3.5 animate-spin" /> {info}</p>}
          {erro && <p className="text-[11px] text-red-600">{erro}</p>}
        </div>
        <div className="flex justify-end gap-2 p-4 border-t border-slate-100">
          <button onClick={onClose} disabled={gerando} className="px-3 py-1.5 rounded-md text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancelar</button>
          <button onClick={exportar} disabled={gerando} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-white disabled:opacity-60 ${cfg.pdf ? 'bg-red-600 hover:bg-red-700' : 'bg-emerald-600 hover:bg-emerald-700'}`}>
            {gerando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Icone className="h-3.5 w-3.5" />} {cfg.pdf ? 'Gerar PDF' : 'Exportar Excel'}
          </button>
        </div>
      </div>
      {/* Análise montada fora da tela (largura fixa) só para virar PDF */}
      {pdfDados && (
        <div ref={areaPdf} aria-hidden="true" style={{ position: 'fixed', left: -20000, top: 0, width: 1500, background: '#fff', padding: 8 }}>
          <AnaliseResultado fatos={pdfDados.fatos} visualPorId={visualPorId} meses={pdfDados.meses} />
        </div>
      )}
    </div>
  )
}
