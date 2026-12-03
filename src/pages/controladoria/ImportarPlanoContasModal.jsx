import React, { useEffect, useMemo, useRef, useState } from 'react'
import { X, Upload, ListTree, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react'
import { apiService } from '../../services/api'
import { INPUT, LABEL } from './ControladoriaNav'
import { lerArquivoPlano, analisar, importarEmpresa, STATUS, ROTULO_CAMPO, fmtValor, chaveDe, soDigitos } from './planoContasArquivo'

// Importação manual do Plano de Contas (arquivo escolhido no computador), para uma ou mais empresas.
// Formatos, leitura, comparação e gravação ficam em planoContasArquivo.js (os mesmos da atualização
// pelo SharePoint). Se o nome do arquivo já tem empresas vinculadas (ctb_plano_contas_arquivos), elas
// já vêm marcadas; senão, a empresa do CNPJ do arquivo.
// Compara, em cada empresa marcada, com o que já existe nela:
// Novo (cria), Atualizar (muda código/descrição/tipo/natureza/referencial/conta pai), Igual (nada).
// Tipo de Conta (DRE/Balanço) e Ativo nunca são alterados pela importação; conta que sumiu do arquivo só é listada.
// Conta nova recebe o Tipo de Conta pelo grupo: 1 Ativo / 2 Passivo = Balanço; todos os demais grupos = DRE.

// Nome da empresa primeiro; código depois, entre parênteses (02/12/2026)
const nomeEmp = (e) => e ? `${e.empresa_fantasia || e.nome_empresa} (${e.codigo_empresa})` : ''

export default function ImportarPlanoContasModal({ empresas, empresaInicial, onClose, onImported }) {
  const fileRef = useRef(null)
  const [etapa, setEtapa] = useState('selecao') // selecao | preview | importando | resultado
  const [arrastando, setArrastando] = useState(false)
  const [erroArquivo, setErroArquivo] = useState(null)
  const [arquivo, setArquivo] = useState(null) // { nome, sistema, cnpj, linhas, repetidos }
  const [empresaIds, setEmpresaIds] = useState(empresaInicial ? [empresaInicial] : [])
  const [planos, setPlanos] = useState({}) // empresaId → contas já cadastradas (cache)
  const [errosPlano, setErrosPlano] = useState({}) // empresaId → erro ao carregar
  const [empresaVista, setEmpresaVista] = useState('') // empresa cujo detalhe aparece na tabela
  const [agrupamento, setAgrupamento] = useState('') // filtra a lista de empresas ('' = todos)
  const [filtro, setFiltro] = useState('pendentes') // pendentes | novo | atualizar | igual | fora | todos
  const [progresso, setProgresso] = useState('')
  const [resultado, setResultado] = useState(null) // [{ empresaId, criados, atualizados, erros }]
  const [vinculos, setVinculos] = useState([]) // arquivo → empresas (ctb_plano_contas_arquivos)

  useEffect(() => { apiService.getCtbPlanoContasArquivos().then(setVinculos).catch(() => {}) }, [])

  const empresasAtivas = useMemo(() => empresas.filter(e => e.ativo !== false), [empresas])
  const agrupamentos = useMemo(
    () => [...new Set(empresasAtivas.map(e => e.agrupamento_nome).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    [empresasAtivas]
  )
  const empresasListadas = useMemo(
    () => agrupamento ? empresasAtivas.filter(e => e.agrupamento_nome === agrupamento) : empresasAtivas,
    [empresasAtivas, agrupamento]
  )
  const empresaPorId = useMemo(() => Object.fromEntries(empresas.map(e => [e.id, e])), [empresas])
  // Mantém a ordem da lista de empresas, não a ordem em que foram marcadas.
  const selecionadas = useMemo(() => empresasAtivas.filter(e => empresaIds.includes(e.id)).map(e => e.id), [empresasAtivas, empresaIds])

  // Carrega o plano de cada empresa marcada (uma vez só por empresa).
  useEffect(() => {
    for (const id of selecionadas) {
      if (planos[id] || errosPlano[id] === 'carregando') continue
      setErrosPlano(p => ({ ...p, [id]: 'carregando' }))
      apiService.getCtbPlanoContas(id)
        .then(c => { setPlanos(p => ({ ...p, [id]: c })); setErrosPlano(p => ({ ...p, [id]: null })) })
        .catch(err => setErrosPlano(p => ({ ...p, [id]: err.message || String(err) })))
    }
  }, [selecionadas]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!selecionadas.includes(empresaVista)) setEmpresaVista(selecionadas[0] || '')
  }, [selecionadas, empresaVista])

  const alternarEmpresa = (id) => setEmpresaIds(ids => ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id])

  const processarArquivo = (file) => {
    if (!file) return
    setErroArquivo(null)
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const lido = lerArquivoPlano(file.name, new Uint8Array(e.target.result))
        setArquivo(lido)
        // Empresas já vinculadas a este arquivo (mesmo nome do SharePoint); senão, a do CNPJ do arquivo.
        const vinculo = vinculos.find(v => v.arquivo.toLowerCase() === file.name.toLowerCase())
        const ativasIds = new Set(empresasAtivas.map(emp => emp.id))
        const doVinculo = (vinculo?.empresa_ids || []).filter(id => ativasIds.has(id))
        if (doVinculo.length) setEmpresaIds(doVinculo)
        else if (lido.cnpj) {
          const achada = empresasAtivas.find(emp => soDigitos(emp.cnpj) === soDigitos(lido.cnpj))
          if (achada) setEmpresaIds(ids => ids.includes(achada.id) ? ids : [...ids, achada.id])
        }
        setFiltro('pendentes')
        setEtapa('preview')
      } catch (err) {
        setErroArquivo(err.message || String(err))
      }
    }
    reader.readAsArrayBuffer(file)
  }

  // Uma análise por empresa marcada (null enquanto o plano dela carrega).
  const analises = useMemo(() => {
    if (!arquivo) return {}
    return Object.fromEntries(selecionadas.map(id => [id, planos[id] ? analisar(arquivo, planos[id]) : null]))
  }, [arquivo, selecionadas, planos])

  const carregando = selecionadas.some(id => !analises[id] && errosPlano[id] === 'carregando')
  const comErro = selecionadas.filter(id => !analises[id] && errosPlano[id] && errosPlano[id] !== 'carregando')
  const totalPendentes = selecionadas.reduce((s, id) => s + (analises[id]?.pendentes || 0), 0)
  const podeImportar = selecionadas.length > 0 && !carregando && comErro.length === 0 && totalPendentes > 0

  const analiseVista = analises[empresaVista]
  const visiveis = useMemo(() => {
    if (!analiseVista) return []
    if (filtro === 'fora') return analiseVista.fora
    if (filtro === 'todos') return analiseVista.linhas
    if (filtro === 'pendentes') return analiseVista.linhas.filter(l => l.status !== 'igual')
    return analiseVista.linhas.filter(l => l.status === filtro)
  }, [analiseVista, filtro])

  const handleImportar = async () => {
    setEtapa('importando')
    const saida = []
    for (const id of selecionadas) {
      const analise = analises[id]
      if (!analise || analise.pendentes === 0) { saida.push({ empresaId: id, criados: 0, atualizados: 0, erros: [] }); continue }
      const nome = nomeEmp(empresaPorId[id])
      const r = await importarEmpresa({
        empresaId: id, arquivo, existentes: planos[id], analise,
        progresso: (txt) => setProgresso(`${nome}: ${txt}`),
      })
      saida.push({ empresaId: id, ...r })
    }
    const alterou = saida.find(r => r.criados > 0 || r.atualizados > 0)
    if (alterou) onImported?.(alterou.empresaId)
    setResultado(saida)
    setEtapa('resultado')
  }

  const totalErros = resultado ? resultado.reduce((s, r) => s + r.erros.length, 0) : 0

  return (
    <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-white rounded-xl border border-slate-200 w-[900px] max-w-[95vw] max-h-[90vh] shadow-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg"><ListTree className="h-5 w-5 text-blue-600" /></div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Importar Plano de Contas</h2>
              <p className="text-[11px] text-slate-500">Dealer.net (planilha .xlsx) ou arquivo .txt (exportação contábil / MicroWork) — o plano é gravado em cada empresa marcada.</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {etapa === 'selecao' && (
            <>
              <div
                onDragOver={(e) => { e.preventDefault(); setArrastando(true) }}
                onDragLeave={() => setArrastando(false)}
                onDrop={(e) => { e.preventDefault(); setArrastando(false); processarArquivo(e.dataTransfer.files[0]) }}
                onClick={() => fileRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${arrastando ? 'border-blue-400 bg-blue-50' : 'border-slate-200 hover:border-blue-300 hover:bg-slate-50'}`}
              >
                <Upload className="h-10 w-10 mx-auto text-slate-300 mb-3" />
                <p className="text-sm font-semibold text-slate-700">Arraste o arquivo do Plano de Contas aqui</p>
                <p className="text-xs text-slate-400 mt-1">ou clique para selecionar — .xlsx (Dealer.net) / .txt (exportação contábil ou MicroWork)</p>
                <input ref={fileRef} type="file" accept=".xlsx,.xls,.txt" className="hidden" onChange={(e) => { processarArquivo(e.target.files[0]); e.target.value = '' }} />
              </div>
              {erroArquivo && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex gap-2">
                  <AlertTriangle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
                  <p className="text-xs text-red-700 whitespace-pre-line">{erroArquivo}</p>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Dealer.net — .xlsx</p>
                  <p className="text-[11px] text-slate-500">Relatório REL_CNT_PLANOCONTA. Usa código (IDNivel), conta reduzida, descrição, tipo (S/A) e natureza (D/C).</p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Arquivo .txt</p>
                  <p className="text-[11px] text-slate-500">Exportação contábil "…planoconta….txt" (registros 01/02/99) ou Listagem do Plano de Contas do MicroWork. Usa código, tipo, reduzida, referencial ECD/ECF e descrição.</p>
                </div>
              </div>
            </>
          )}

          {etapa === 'preview' && arquivo && (
            <>
              <div className="flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-lg p-3">
                <CheckCircle2 className="h-4 w-4 text-blue-500 shrink-0" />
                <p className="text-xs text-blue-700">
                  <strong>{arquivo.nome}</strong> — {arquivo.formato}, {arquivo.linhas.length} conta(s)
                  {arquivo.razaoSocial && <> · {arquivo.razaoSocial}</>}
                  {arquivo.cnpj && <> · CNPJ {arquivo.cnpj}</>}
                </p>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center gap-3">
                  <label className={LABEL}>Empresas * <span className="normal-case font-semibold text-slate-400">({selecionadas.length} marcada(s))</span></label>
                  {/* Agrupamento filtra a lista; "Marcar todas" marca as empresas que estão aparecendo. */}
                  <select value={agrupamento} onChange={e => setAgrupamento(e.target.value)} className={`${INPUT.replace('w-full ', '')} w-auto py-1 pr-7 ml-auto`}>
                    <option value="">Todos os agrupamentos</option>
                    {agrupamentos.map(a => <option key={a} value={a}>{a}</option>)}
                  </select>
                  <button type="button" onClick={() => setEmpresaIds(ids => [...new Set([...ids, ...empresasListadas.map(e => e.id)])])} className="text-[11px] font-semibold text-blue-600 hover:underline whitespace-nowrap">Marcar todas</button>
                  {selecionadas.length > 0 && (
                    <button type="button" onClick={() => setEmpresaIds([])} className="text-[11px] font-semibold text-slate-500 hover:text-slate-700 hover:underline whitespace-nowrap">Desmarcar todas</button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1 border border-slate-200 rounded-lg p-2.5 max-h-44 overflow-y-auto">
                  {empresasListadas.map(e => (
                    <label key={e.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer hover:bg-slate-50 rounded px-1 py-0.5">
                      <input type="checkbox" checked={empresaIds.includes(e.id)} onChange={() => alternarEmpresa(e.id)} className="w-3.5 h-3.5" />
                      <span className="font-medium truncate">{nomeEmp(e)}</span>
                      {e.sistema_dms && <span className="text-[10px] text-slate-400 shrink-0">{e.sistema_dms}</span>}
                    </label>
                  ))}
                </div>
                <p className="text-[11px] text-slate-400">
                  {arquivo.sistema === 'Dealer.net'
                    ? 'Em cada empresa compara pela PlanoConta_Codigo (conta reduzida): cria o que não existe e atualiza código, descrição, tipo, natureza e conta pai.'
                    : 'Em cada empresa compara Código + Conta Reduzida: cria o que não existe e atualiza descrição, tipo, referencial ECD/ECF e conta pai.'} Conta nova já recebe o Tipo de Conta pelo grupo (1 e 2 = Balanço Patrimonial, demais grupos = DRE); nas existentes, Tipo de Conta e Situação não são alterados.
                  {arquivo.sistema === 'TXT' && ' A natureza das contas novas vem do grupo (1 Ativo e 4 Custos = Devedora; 2 Passivo e 3 Receita = Credora), pois o relatório não traz.'}
                </p>
              </div>

              {/* Dealer.net identifica pela conta reduzida: código repetido lá não atrapalha, não avisa. */}
              {arquivo.sistema !== 'Dealer.net' && arquivo.repetidos.length > 0 && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-1">
                  <p className="text-[11px] font-bold text-amber-700 flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" /> Contas diferentes com o mesmo código no arquivo</p>
                  <p className="text-[11px] text-amber-800">Todas serão importadas (a conta reduzida diferencia uma da outra). Se quiser corrigir, ajuste o código delas no sistema contábil e importe de novo.</p>
                  {arquivo.repetidos.map(g => (
                    <div key={g[0].codigo} className="text-[11px] text-amber-900 pl-2 border-l-2 border-amber-300">
                      <span className="font-mono font-bold">{g[0].codigo}</span> está em {g.length} contas:
                      {g.map(l => <div key={l.reduzida} className="pl-3">reduzida <span className="font-mono">{l.reduzida}</span> — {l.descricao}</div>)}
                    </div>
                  ))}
                </div>
              )}

              {selecionadas.length === 0 ? (
                <div className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-3">Marque uma ou mais empresas para ver o que será criado e atualizado em cada uma.</div>
              ) : (
                <>
                  {/* Resumo por empresa — clicar na linha mostra o detalhe dela abaixo. */}
                  <div className="rounded-lg border border-slate-200 overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] font-bold uppercase tracking-wide">
                          <th className="p-2">Empresa</th>
                          {['novo', 'atualizar', 'igual', 'fora'].map(s => <th key={s} className="p-2 w-24 text-center">{STATUS[s].label}</th>)}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {selecionadas.map(id => {
                          const a = analises[id]
                          const erro = errosPlano[id]
                          const vista = id === empresaVista
                          return (
                            <tr key={id} onClick={() => setEmpresaVista(id)} className={`cursor-pointer text-[11px] ${vista ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}>
                              <td className={`p-2 font-semibold ${vista ? 'text-blue-700' : 'text-slate-700'}`}>{nomeEmp(empresaPorId[id])}</td>
                              {a ? ['novo', 'atualizar', 'igual', 'fora'].map(s => (
                                <td key={s} className={`p-2 text-center font-bold ${a.contagem[s] ? '' : 'text-slate-300'}`}>{a.contagem[s]}</td>
                              )) : (
                                <td colSpan="4" className="p-2 text-center">
                                  {erro && erro !== 'carregando'
                                    ? <span className="text-red-600">Erro ao carregar: {erro}</span>
                                    : <span className="text-slate-400 inline-flex items-center gap-1.5"><Loader2 className="h-3 w-3 animate-spin" /> comparando...</span>}
                                </td>
                              )}
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  {analiseVista && (
                    <>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                        <span className="text-[11px] font-bold text-slate-700 mr-1">{nomeEmp(empresaPorId[empresaVista])}:</span>
                        {['novo', 'atualizar', 'igual', 'fora'].map(s => {
                          const { label, chip, icon: Icon } = STATUS[s]
                          const ativo = filtro === s
                          return (
                            <button key={s} type="button" onClick={() => setFiltro(ativo ? 'pendentes' : s)} disabled={!analiseVista.contagem[s]}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-full border transition ${chip} ${ativo ? 'ring-2 ring-offset-1 ring-blue-400' : ''} disabled:opacity-40`}>
                              <Icon className="h-3 w-3" /> {analiseVista.contagem[s]} {label.toLowerCase()}
                            </button>
                          )
                        })}
                        <button type="button" onClick={() => setFiltro(filtro === 'todos' ? 'pendentes' : 'todos')} className="ml-auto text-[11px] font-semibold text-blue-600 hover:underline">
                          {filtro === 'todos' ? 'Mostrar só o que muda' : 'Mostrar todas do arquivo'}
                        </button>
                      </div>
                      {analiseVista.contagem.fora > 0 && (
                        <p className="text-[11px] text-slate-400">{analiseVista.contagem.fora} conta(s) cadastrada(s) nesta empresa não estão no arquivo — não são excluídas; ficam como estão.</p>
                      )}

                      <div className="overflow-x-auto rounded-lg border border-slate-200 max-h-72 overflow-y-auto">
                        <table className="w-full text-left border-collapse">
                          <thead className="sticky top-0">
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[10px] font-bold uppercase tracking-wide">
                              <th className="p-2 w-36">Código</th>
                              <th className="p-2 w-20">Reduzida</th>
                              <th className="p-2">Descrição</th>
                              <th className="p-2 w-20">Tipo</th>
                              <th className="p-2 w-28">Situação</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {visiveis.length === 0 ? (
                              <tr><td colSpan="5" className="p-4 text-center text-[11px] text-slate-400">{filtro === 'pendentes' ? 'Nada a criar ou atualizar: o plano desta empresa já está igual ao arquivo.' : 'Nenhuma conta.'}</td></tr>
                            ) : visiveis.map(l => (
                              <tr key={`${l.status}|${chaveDe(l.codigo, l.reduzida)}`} className={l.status === 'igual' || l.status === 'fora' ? 'opacity-60' : ''}>
                                <td className="p-2 text-[11px] font-mono text-slate-600">{l.codigo}</td>
                                <td className="p-2 text-[11px] font-mono text-slate-500">{l.reduzida || '—'}</td>
                                <td className="p-2 text-[11px] text-slate-800">
                                  <span className={l.tipo === 'SINTETICA' ? 'font-bold' : 'font-medium'}>{l.descricao}</span>
                                  {l.mudancas.map(m => (
                                    <div key={m.campo} className="text-[10px] text-amber-700">{ROTULO_CAMPO[m.campo]}: <span className="line-through text-slate-400">{fmtValor(m.de)}</span> → {fmtValor(m.para)}</div>
                                  ))}
                                </td>
                                <td className="p-2 text-[11px] text-slate-500">{fmtValor(l.tipo)}</td>
                                <td className="p-2">
                                  <span className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-bold ${STATUS[l.status].chip}`}>{STATUS[l.status].label}</span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </>
              )}
            </>
          )}

          {etapa === 'importando' && (
            <div className="flex flex-col items-center justify-center py-16 gap-4">
              <Loader2 className="h-10 w-10 text-blue-500 animate-spin" />
              <p className="text-sm font-semibold text-slate-700">Importando plano de contas...</p>
              <p className="text-xs text-slate-400">{progresso || 'Não feche esta janela.'}</p>
            </div>
          )}

          {etapa === 'resultado' && resultado && (
            <div className="space-y-3">
              <div className={`rounded-lg p-4 border flex items-start gap-3 ${totalErros ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200'}`}>
                {totalErros ? <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" /> : <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />}
                <p className="text-sm font-bold text-slate-900">{totalErros ? 'Importação concluída com avisos' : 'Importação concluída'}</p>
              </div>
              <div className="rounded-lg border border-slate-200 divide-y divide-slate-100">
                {resultado.map(r => (
                  <div key={r.empresaId} className="p-3 space-y-1">
                    <p className="text-xs text-slate-700">
                      <strong>{nomeEmp(empresaPorId[r.empresaId])}</strong> — <strong>{r.criados}</strong> criada(s) · <strong>{r.atualizados}</strong> atualizada(s)
                    </p>
                    {r.erros.length > 0 && (
                      <div className="bg-red-50 border border-red-200 rounded p-2 space-y-0.5 max-h-32 overflow-y-auto">
                        {r.erros.map((e, i) => <p key={i} className="text-[11px] text-red-700">{e}</p>)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 p-4 bg-slate-50 border-t border-slate-100 shrink-0">
          {etapa === 'selecao' && (
            <button onClick={onClose} className="px-4 py-2 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors">Cancelar</button>
          )}
          {etapa === 'preview' && (
            <>
              <button onClick={() => { setEtapa('selecao'); setArquivo(null) }} className="px-4 py-2 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors">Voltar</button>
              {selecionadas.length === 0 && <span className="text-[11px] text-amber-600 font-semibold">Marque ao menos uma empresa</span>}
              <button
                onClick={handleImportar}
                disabled={!podeImportar}
                className={`px-4 py-2 rounded-md text-xs font-semibold shadow-sm transition-colors ${!podeImportar ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'text-white bg-blue-600 hover:bg-blue-700'}`}
              >
                Importar {totalPendentes > 0 ? `(${totalPendentes}${selecionadas.length > 1 ? ` em ${selecionadas.length} empresas` : ''})` : ''}
              </button>
            </>
          )}
          {etapa === 'resultado' && (
            <button onClick={onClose} className="px-4 py-2 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm transition-colors">Fechar</button>
          )}
        </div>
      </div>
    </div>
  )
}
