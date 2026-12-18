import React, { useMemo, useRef, useState } from 'react'
import { X, Upload, Loader2, CheckCircle2, AlertTriangle, PlusCircle, HelpCircle, FileText, Trash2, Plus, Info } from 'lucide-react'
import { apiService } from '../../services/api'
import { confirmar } from '../../components/AvisoGlobal'
import { lerArquivo, agruparDocumentos, conferirDocumento, TIPOS_DOCUMENTO, FORMAS_PAGAMENTO } from './leitorDocumentosCusto'

// Custos de Projetos › Importar fatura / NF (18/12/2026).
// Os arquivos são lidos no navegador e não são salvos; grava só os dados do documento e o vínculo com os lançamentos.
// Mensagens: alert() já abre a janela do portal (AvisoGlobal).
// Linhas: ✅ encontrado | ⚠️ divergente (horas/valor/data) | ➕ não lançado (cria na hora) | ❓ lançado no período sem documento

const fmtData = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('pt-BR') : '—')
const fmtValor = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }))
const fmtHoras = (h) => (h == null ? '—' : `${Number(h).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} h`)
const fmtCnpj = (c) => { const d = String(c || ''); return d.length === 14 ? d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : d }
const parseValor = (s) => {
  const t = String(s ?? '').trim().replace(/[R$\s]/g, '')
  if (!t) return null
  const n = t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null
}
const valorInput = (v) => (v == null ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))

// sugestão de categoria pelo texto do item
function sugerirCategoria(txt, categorias) {
  const t = String(txt || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const tem = (c) => categorias.includes(c) ? c : ''
  if (/manutencao corretiva|correcao|corretiv|ajuste de resolucao|quebrad|refatora/.test(t)) return tem('Manutenção Corretiva')
  if (/licenc|power bi|sharepoint|subscri|software|power embedded|fabric|azure/.test(t)) return tem('Licença / Software')
  if (/novo processo|desenvolvimento|criacao|implementacao|integracao/.test(t)) return tem('Novo Desenvolvimento')
  if (/melhoria|ajuste|inclusao|incluir|acompanhamento/.test(t)) return tem('Melhorias')
  return ''
}

const SITUACAO = {
  ok:         { icon: CheckCircle2,  cls: 'text-green-600', label: 'Encontrado' },
  divergente: { icon: AlertTriangle, cls: 'text-amber-600', label: 'Diferente' },
  novo:       { icon: PlusCircle,    cls: 'text-blue-600',  label: 'Não lançado' },
}
const NOME_DIF = { horas: 'horas', valor: 'valor', data: 'data' }

export default function ImportarDocumentosCustoModal({ custos, projetos, categorias, tipos, usuario, onClose, onSalvo }) {
  const [lendo, setLendo] = useState(false)
  const [docs, setDocs] = useState(null)      // [{ doc, linhas, sobras, existente, gravar }]
  const [avisos, setAvisos] = useState([])
  const [gravando, setGravando] = useState(false)
  const [arrastando, setArrastando] = useState(false)
  const inputRef = useRef(null)

  // tipo e projeto mais comuns entre os lançamentos já casados do documento (sugestão para os novos)
  const sugestaoDoDoc = (linhas) => {
    const conta = (arr) => { const m = {}; arr.filter(Boolean).forEach(v => { m[v] = (m[v] || 0) + 1 }); return Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0] || '' }
    const casados = linhas.map(l => l.custo).filter(Boolean)
    return { tipo: conta(casados.map(c => c.tipo)), projeto_id: conta(casados.map(c => c.projeto_id)) }
  }

  const lerArquivos = async (files) => {
    const lista = [...files].filter(f => /\.(pdf|xml|txt)$/i.test(f.name))
    if (!lista.length) { alert('Escolha arquivos PDF ou XML.'); return }
    setLendo(true)
    try {
      const lidos = []
      for (const f of lista) lidos.push(await lerArquivo(f))
      const { docs: encontrados, avisos: avs } = agruparDocumentos(lidos)
      const montados = []
      for (const doc of encontrados) {
        let existente = null
        try { existente = await apiService.buscarProjCustoDocumento(doc) } catch { /* tabela ainda não criada: segue */ }
        const { linhas, sobras } = conferirDocumento(doc, custos, existente?.id)
        const sug = sugestaoDoDoc(linhas)
        montados.push({
          doc: { ...doc, valorTxt: valorInput(doc.valor), parcelas: doc.parcelas.map(p => ({ ...p, valorTxt: valorInput(p.valor) })) },
          existente,
          gravar: true,
          linhas: linhas.map(l => ({
            ...l,
            atualizar: false,
            criar: l.situacao === 'novo' && !!sug.projeto_id,
            novo: l.situacao === 'novo' ? {
              descricao: l.item.descricao || '',
              projeto_id: sug.projeto_id,
              categoria: sugerirCategoria(`${l.item.descricao} ${doc.descricao || ''}`, categorias),
              tipo: sug.tipo || (l.item.horas != null ? 'RPA' : ''),
              data: l.item.data || doc.emissao || new Date().toISOString().slice(0, 10),
              valorTxt: valorInput(l.item.valor),
            } : null,
          })),
          sobras: sobras.map(c => ({ custo: c, vincular: false })),
        })
      }
      setDocs(montados)
      setAvisos(avs)
    } finally {
      setLendo(false)
    }
  }

  const alterarDoc = (i, campos) => setDocs(ds => ds.map((d, k) => k === i ? { ...d, doc: { ...d.doc, ...campos } } : d))
  const alterarParcela = (i, p, campos) => setDocs(ds => ds.map((d, k) => k === i ? { ...d, doc: { ...d.doc, parcelas: d.doc.parcelas.map((x, j) => j === p ? { ...x, ...campos } : x) } } : d))
  const alterarLinha = (i, l, campos) => setDocs(ds => ds.map((d, k) => k === i ? { ...d, linhas: d.linhas.map((x, j) => j === l ? { ...x, ...campos } : x) } : d))
  const alterarNovo = (i, l, campos) => setDocs(ds => ds.map((d, k) => k === i ? { ...d, linhas: d.linhas.map((x, j) => j === l ? { ...x, novo: { ...x.novo, ...campos } } : x) } : d))
  const alterarSobra = (i, s, campos) => setDocs(ds => ds.map((d, k) => k === i ? { ...d, sobras: d.sobras.map((x, j) => j === s ? { ...x, ...campos } : x) } : d))
  const setGravar = (i, v) => setDocs(ds => ds.map((d, k) => k === i ? { ...d, gravar: v } : d))

  // soma do que fica vinculado ao documento depois de gravar
  const somaVinculada = (d) => {
    let s = 0
    d.linhas.forEach(l => {
      if (l.custo) s += Number(l.atualizar && l.item.valor != null ? l.item.valor : l.custo.valor || 0)
      else if (l.criar) s += parseValor(l.novo?.valorTxt) || 0
    })
    d.sobras.forEach(x => { if (x.vincular) s += Number(x.custo.valor || 0) })
    return Math.round(s * 100) / 100
  }

  const gravar = async () => {
    const sel = (docs || []).filter(d => d.gravar)
    if (!sel.length) { alert('Marque ao menos um documento para gravar.'); return }
    for (const d of sel) {
      if (!d.doc.numero) { alert('Informe o número de todos os documentos marcados.'); return }
      const falta = d.linhas.find(l => l.criar && (!l.novo.projeto_id || !l.novo.categoria || !l.novo.descricao.trim()))
      if (falta) { alert(`${TIPOS_DOCUMENTO[d.doc.tipo] || 'Documento'} ${d.doc.numero}: para criar o lançamento "${falta.novo.descricao || falta.item.descricao}" escolha projeto e categoria (ou desmarque "Criar").`); return }
    }
    setGravando(true)
    let feitos = 0
    try {
      for (const d of sel) {
        const doc = d.doc
        const docId = await apiService.salvarProjCustoDocumento({
          ...doc,
          valor: parseValor(doc.valorTxt) ?? 0,
          parcelas: doc.parcelas.map((p, j) => ({ numero: Number(p.numero) || j + 1, vencimento: p.vencimento || null, valor: parseValor(p.valorTxt) })),
          criado_por: usuario,
        })
        const vincular = []
        d.linhas.forEach(l => {
          if (l.custo) vincular.push(l.atualizar ? { id: l.custo.id, horas: l.item.horas, valor: l.item.valor, data: l.item.data } : { id: l.custo.id })
        })
        d.sobras.forEach(x => { if (x.vincular) vincular.push({ id: x.custo.id }) })
        await apiService.vincularProjCustosDocumento(docId, vincular.map(v => ({ ...v, status: 'nf_emitida' })))
        for (const l of d.linhas.filter(x => x.criar)) {
          const n = l.novo
          await apiService.createProjCusto({
            projeto_id: n.projeto_id, data: n.data, descricao: n.descricao.trim(), categoria: n.categoria, tipo: n.tipo || null,
            valor: parseValor(n.valorTxt) ?? 0, horas: l.item.horas ?? null, status: 'nf_emitida', data_entrega: n.data,
            criado_por: usuario, documento_id: docId,
          })
        }
        feitos++
      }
      await onSalvo?.()
      const criados = sel.reduce((n, d) => n + d.linhas.filter(l => l.criar).length, 0)
      const vinculados = sel.reduce((n, d) => n + d.linhas.filter(l => l.custo).length + d.sobras.filter(x => x.vincular).length, 0)
      onClose()
      alert(`Documento(s) gravado(s) com sucesso: ${sel.map(d => `${TIPOS_DOCUMENTO[d.doc.tipo] || 'Documento'} ${d.doc.numero}`).join(', ')}.\n${vinculados} custo(s) vinculado(s)${criados ? ` e ${criados} criado(s)` : ''}. O selo da fatura/NF aparece embaixo da descrição na tabela.`)
    } catch (err) {
      const msg = err?.message || String(err)
      alert(/proj_custos_documentos|documento_id/.test(msg)
        ? 'A tabela de documentos ainda não foi criada no banco (migration proj_custos_documentos.sql).'
        : `Erro ao gravar${feitos ? ` (${feitos} documento(s) já gravados)` : ''}: ${msg}`)
      if (feitos) await onSalvo?.()
    } finally {
      setGravando(false)
    }
  }

  const fechar = async () => {
    if (docs?.length && !gravando && !await confirmar('Os documentos lidos ainda não foram gravados. Descartar e fechar?')) return
    onClose()
  }

  const inputCls = 'w-full text-xs p-1.5 border border-slate-200 rounded-md font-medium text-slate-800 bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500'
  const labelCls = 'text-[10px] font-bold text-slate-400 uppercase tracking-wide'
  const projetosOrd = useMemo(() => [...projetos].sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR')), [projetos])

  return (
    <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-white rounded-lg border border-slate-200 w-[1180px] max-w-[96vw] max-h-[94vh] flex flex-col shadow-xl">
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50 rounded-t-lg">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2"><FileText className="h-4 w-4 text-slate-500" /> Importar fatura / nota fiscal</h3>
            <p className="text-[11px] text-slate-500">Os arquivos são lidos aqui no navegador e não ficam salvos — só os dados (número, emissão, valor, pagamento e parcelas) e o vínculo com os custos.</p>
          </div>
          <button onClick={fechar} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto">
          {/* escolha dos arquivos */}
          <div
            onDragOver={e => { e.preventDefault(); setArrastando(true) }}
            onDragLeave={() => setArrastando(false)}
            onDrop={e => { e.preventDefault(); setArrastando(false); if (!lendo) lerArquivos(e.dataTransfer.files) }}
            onClick={() => !lendo && inputRef.current?.click()}
            className={`border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors ${arrastando ? 'border-blue-400 bg-blue-50' : 'border-slate-200 hover:border-blue-300 bg-slate-50/50'}`}>
            <input ref={inputRef} type="file" multiple accept=".pdf,.xml,.txt" className="hidden" onChange={e => { lerArquivos(e.target.files); e.target.value = '' }} />
            {lendo ? (
              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Lendo os arquivos...</div>
            ) : (
              <>
                <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-700"><Upload className="h-4 w-4 text-blue-600" /> {docs ? 'Ler outros arquivos' : 'Clique ou arraste os arquivos aqui'}</div>
                <p className="text-[11px] text-slate-400 mt-1">Selecione tudo de uma vez: fatura/nota (PDF ou XML) e os boletos — cada boleto vira uma parcela. NF-e e NFS-e em XML trazem os dados mais completos.</p>
              </>
            )}
          </div>

          {avisos.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-md p-2.5 space-y-0.5">
              {avisos.map((a, i) => (
                <div key={i} className="text-[11px] text-amber-800 flex gap-1.5"><Info className="h-3.5 w-3.5 shrink-0 mt-px" /><span><strong>{a.arquivo}:</strong> {a.texto}</span></div>
              ))}
            </div>
          )}

          {docs && docs.length === 0 && !lendo && (
            <p className="text-xs text-slate-500 text-center py-4">Nenhuma fatura ou nota fiscal reconhecida nos arquivos.</p>
          )}

          {(docs || []).map((d, i) => {
            const doc = d.doc
            const valorDoc = parseValor(doc.valorTxt)
            const soma = somaVinculada(d)
            const diferenca = valorDoc != null ? Math.round((valorDoc - soma) * 100) / 100 : null
            const somaParcelas = doc.parcelas.reduce((s, p) => s + (parseValor(p.valorTxt) || 0), 0)
            const parcelasDivergem = doc.parcelas.length > 0 && valorDoc != null && Math.abs(somaParcelas - valorDoc) > 0.05
            const totalHoras = d.linhas.reduce((s, l) => s + (l.item.horas || 0), 0)
            return (
              <div key={i} className={`border rounded-lg ${d.gravar ? 'border-slate-200' : 'border-slate-100 opacity-60'}`}>
                {/* cabeçalho do documento */}
                <div className="p-3 bg-slate-50 border-b border-slate-100 rounded-t-lg space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                      <input type="checkbox" checked={d.gravar} onChange={e => setGravar(i, e.target.checked)} />
                      {TIPOS_DOCUMENTO[doc.tipo] || 'Documento'} {doc.numero} {doc.fornecedor_nome ? `— ${doc.fornecedor_nome}` : ''}
                    </label>
                    <div className="flex items-center gap-2">
                      {d.existente && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200" title="Gravar de novo atualiza o documento (não duplica)">Já importado em {new Date(d.existente.criado_em).toLocaleDateString('pt-BR')}</span>}
                      <span className="text-[10px] text-slate-400" title={doc.arquivos.join('\n')}>{doc.arquivos.length} arquivo(s)</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <div className="col-span-2 flex flex-col gap-0.5">
                      <span className={labelCls}>Tipo</span>
                      <select value={doc.tipo} onChange={e => alterarDoc(i, { tipo: e.target.value })} className={inputCls}>
                        <option value="fatura">Fatura</option><option value="nfse">NFS-e</option><option value="nfe">NF-e</option><option value="invoice">Fatura (invoice)</option>
                      </select>
                    </div>
                    <div className="col-span-2 flex flex-col gap-0.5">
                      <span className={labelCls}>Número</span>
                      <input value={doc.numero || ''} onChange={e => alterarDoc(i, { numero: e.target.value })} className={inputCls} />
                    </div>
                    <div className="col-span-4 flex flex-col gap-0.5">
                      <span className={labelCls}>Fornecedor</span>
                      <input value={doc.fornecedor_nome || ''} onChange={e => alterarDoc(i, { fornecedor_nome: e.target.value })} className={inputCls} />
                    </div>
                    <div className="col-span-2 flex flex-col gap-0.5">
                      <span className={labelCls}>CNPJ</span>
                      <input value={fmtCnpj(doc.fornecedor_cnpj)} onChange={e => alterarDoc(i, { fornecedor_cnpj: e.target.value.replace(/\D/g, '') || null })} className={inputCls} />
                    </div>
                    <div className="col-span-2 flex flex-col gap-0.5">
                      <span className={labelCls}>Emissão</span>
                      <input type="date" value={doc.emissao || ''} onChange={e => alterarDoc(i, { emissao: e.target.value })} className={inputCls} />
                    </div>
                    <div className="col-span-2 flex flex-col gap-0.5">
                      <span className={labelCls}>Valor</span>
                      <input value={doc.valorTxt} onChange={e => alterarDoc(i, { valorTxt: e.target.value })} onBlur={() => { const v = parseValor(doc.valorTxt); if (v != null) alterarDoc(i, { valorTxt: valorInput(v) }) }} className={`${inputCls} text-right`} />
                    </div>
                    <div className="col-span-2 flex flex-col gap-0.5">
                      <span className={labelCls}>Forma de pagamento</span>
                      <select value={doc.forma_pagamento || ''} onChange={e => alterarDoc(i, { forma_pagamento: e.target.value })} className={inputCls}>
                        <option value="">—</option>
                        {FORMAS_PAGAMENTO.map(f => <option key={f} value={f}>{f}</option>)}
                        {doc.forma_pagamento && !FORMAS_PAGAMENTO.includes(doc.forma_pagamento) && <option value={doc.forma_pagamento}>{doc.forma_pagamento}</option>}
                      </select>
                    </div>
                    <div className="col-span-8 flex flex-col gap-0.5">
                      <span className={labelCls}>Parcelas / vencimentos {parcelasDivergem && <span className="text-red-600 normal-case">— soma {fmtValor(somaParcelas)} diferente do valor</span>}</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {doc.parcelas.map((p, j) => (
                          <div key={j} className="flex items-center gap-1 bg-white border border-slate-200 rounded-md px-1.5 py-1">
                            <span className="text-[10px] font-bold text-slate-400">{j + 1}ª</span>
                            <input type="date" value={p.vencimento || ''} onChange={e => alterarParcela(i, j, { vencimento: e.target.value })} className="text-[11px] border-0 p-0 w-[105px] focus:ring-0" />
                            <input value={p.valorTxt} onChange={e => alterarParcela(i, j, { valorTxt: e.target.value })} className="text-[11px] border-0 p-0 w-[70px] text-right focus:ring-0" />
                            <button type="button" title="Remover parcela" onClick={() => alterarDoc(i, { parcelas: doc.parcelas.filter((_, k) => k !== j) })} className="text-slate-300 hover:text-red-500"><Trash2 className="h-3 w-3" /></button>
                          </div>
                        ))}
                        <button type="button" onClick={() => alterarDoc(i, { parcelas: [...doc.parcelas, { numero: doc.parcelas.length + 1, vencimento: '', valorTxt: '' }] })}
                          className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 px-1.5 py-1"><Plus className="h-3 w-3" /> parcela</button>
                      </div>
                    </div>
                  </div>
                  {doc.descricao && <p className="text-[11px] text-slate-500"><strong className="text-slate-600">Descrição:</strong> {doc.descricao}</p>}
                </div>

                {/* conferência com os lançamentos */}
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                      <th className="p-2 w-28">Situação</th>
                      <th className="p-2 w-20">Data</th>
                      <th className="p-2">No documento</th>
                      <th className="p-2 w-16 text-right">Horas</th>
                      <th className="p-2 w-24 text-right">Valor</th>
                      <th className="p-2 w-[40%]">Lançamento</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 text-[11px] text-slate-700">
                    {d.linhas.map((l, j) => {
                      const S = SITUACAO[l.situacao]
                      return (
                        <tr key={j} className="align-top">
                          <td className={`p-2 font-semibold ${S.cls}`}>
                            <span className="flex items-center gap-1"><S.icon className="h-3.5 w-3.5 shrink-0" /> {S.label}</span>
                            {l.diferencas?.length > 0 && <span className="text-[10px] font-medium text-amber-700">em {l.diferencas.map(x => NOME_DIF[x]).join(', ')}</span>}
                          </td>
                          <td className="p-2 whitespace-nowrap">{fmtData(l.item.data)}</td>
                          <td className="p-2">{l.item.descricao}</td>
                          <td className="p-2 text-right whitespace-nowrap">{fmtHoras(l.item.horas)}</td>
                          <td className="p-2 text-right whitespace-nowrap">{fmtValor(l.item.valor)}</td>
                          <td className="p-2">
                            {l.custo ? (
                              <div className="space-y-1">
                                <div className="text-slate-600">{l.custo.descricao}</div>
                                <div className="text-[10px] text-slate-400">
                                  {fmtData(l.custo.data)} · {fmtHoras(l.custo.horas)} · {fmtValor(l.custo.valor)} · {l.custo.proj_projetos?.nome || '—'}
                                </div>
                                {l.situacao === 'divergente' && (
                                  <label className="flex items-center gap-1.5 text-[10px] font-semibold text-amber-700 cursor-pointer">
                                    <input type="checkbox" checked={l.atualizar} onChange={e => alterarLinha(i, j, { atualizar: e.target.checked })} />
                                    Atualizar o lançamento com {[l.diferencas.includes('data') && 'data', l.diferencas.includes('horas') && 'horas', l.diferencas.includes('valor') && 'valor'].filter(Boolean).join(', ')} do documento
                                  </label>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <label className="flex items-center gap-1.5 text-[10px] font-bold text-blue-700 cursor-pointer">
                                  <input type="checkbox" checked={l.criar} onChange={e => alterarLinha(i, j, { criar: e.target.checked })} /> Criar o lançamento
                                </label>
                                {l.criar && (
                                  <div className="grid grid-cols-2 gap-1">
                                    <input value={l.novo.descricao} onChange={e => alterarNovo(i, j, { descricao: e.target.value })} placeholder="Descrição" className={`${inputCls} col-span-2`} />
                                    <select value={l.novo.projeto_id} onChange={e => alterarNovo(i, j, { projeto_id: e.target.value })} className={`${inputCls} col-span-2 ${!l.novo.projeto_id ? 'border-red-300' : ''}`}>
                                      <option value="">Projeto *</option>
                                      {projetosOrd.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                                    </select>
                                    <select value={l.novo.categoria} onChange={e => alterarNovo(i, j, { categoria: e.target.value })} className={`${inputCls} ${!l.novo.categoria ? 'border-red-300' : ''}`}>
                                      <option value="">Categoria *</option>
                                      {categorias.map(c => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                    <select value={l.novo.tipo} onChange={e => alterarNovo(i, j, { tipo: e.target.value })} className={inputCls}>
                                      <option value="">Tipo</option>
                                      {tipos.map(t => <option key={t} value={t}>{t}</option>)}
                                    </select>
                                    <input type="date" value={l.novo.data} onChange={e => alterarNovo(i, j, { data: e.target.value })} className={inputCls} />
                                    <input value={l.novo.valorTxt} onChange={e => alterarNovo(i, j, { valorTxt: e.target.value })} placeholder="Valor" className={`${inputCls} text-right`} />
                                  </div>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                    {d.sobras.map((x, s) => (
                      <tr key={`s${s}`} className="align-top bg-slate-50/60">
                        <td className="p-2 font-semibold text-slate-500"><span className="flex items-center gap-1"><HelpCircle className="h-3.5 w-3.5" /> Sem documento</span></td>
                        <td className="p-2 whitespace-nowrap">{fmtData(x.custo.data)}</td>
                        <td className="p-2 text-slate-400 italic">não aparece neste documento</td>
                        <td className="p-2 text-right">{fmtHoras(x.custo.horas)}</td>
                        <td className="p-2 text-right">{fmtValor(x.custo.valor)}</td>
                        <td className="p-2">
                          <div className="text-slate-600">{x.custo.descricao}</div>
                          <label className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-600 cursor-pointer mt-1">
                            <input type="checkbox" checked={x.vincular} onChange={e => alterarSobra(i, s, { vincular: e.target.checked })} /> Vincular a este documento mesmo assim
                          </label>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {/* totais */}
                <div className="flex flex-wrap items-center justify-end gap-4 p-2.5 border-t border-slate-100 text-[11px]">
                  {totalHoras > 0 && <span className="text-slate-500">Horas no documento: <strong className="text-slate-800">{fmtHoras(totalHoras)}</strong></span>}
                  <span className="text-slate-500">Valor do documento: <strong className="text-slate-800">{fmtValor(valorDoc)}</strong></span>
                  <span className="text-slate-500">Custos vinculados: <strong className="text-slate-800">{fmtValor(soma)}</strong></span>
                  {diferenca != null && (
                    Math.abs(diferenca) <= 0.05
                      ? <span className="font-bold text-green-700 flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5" /> Confere</span>
                      : <span className="font-bold text-red-600">Diferença: {fmtValor(diferenca)}</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>

        <div className="flex items-center justify-between gap-2 p-3 bg-slate-50 border-t border-slate-100 rounded-b-lg">
          <span className="text-[11px] text-slate-500">{docs?.length ? <>{docs.filter(d => d.gravar).length} de {docs.length} documento(s) marcado(s) — <strong className="text-amber-700">nada é salvo até clicar em "Gravar e vincular"</strong></> : ''}</span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={fechar} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors">Cancelar</button>
            <button type="button" onClick={gravar} disabled={gravando || !docs?.some(d => d.gravar)}
              className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 shadow-sm transition-colors flex items-center gap-1.5">
              {gravando && <Loader2 className="h-3.5 w-3.5 animate-spin" />} {gravando ? 'Gravando...' : 'Gravar e vincular'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
