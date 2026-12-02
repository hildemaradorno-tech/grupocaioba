import React, { useEffect, useMemo, useState } from 'react'
import { X, DownloadCloud, AlertTriangle, CheckCircle2, Loader2, Building2, Pencil, FileSpreadsheet, FileText, ChevronRight } from 'lucide-react'
import { apiService } from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import SeletorEmpresas, { siglaEmpresa, nomeEmpresaCompleto } from './SeletorEmpresas'
import { lerArquivoPlano, analisar, importarEmpresa, base64ParaBytes, STATUS, ROTULO_CAMPO, fmtValor, chaveDe } from './planoContasArquivo'

// Estrutura Contábil › Atualizar do SharePoint.
// Lê os arquivos "…planoconta…" da pasta Banco de Dados - Contabilidade/1 - Plano de Contas (backend
// /api/ctb-plano-contas) e aplica cada um nas empresas vinculadas a ele (ctb_plano_contas_arquivos —
// um arquivo pode servir várias empresas). Mesma conferência da importação manual: Novo / Atualizar /
// Igual / Fora do arquivo, por empresa. Ao atualizar, grava a data do arquivo: quando o arquivo do
// SharePoint ficar mais novo que isso, a aba Plano de Contas avisa que há atualização.

const fmtData = (iso) => iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

// Situação do arquivo em relação à última atualização gravada.
export function situacaoArquivo(item, vinculo) {
  if (!vinculo || !(vinculo.empresa_ids || []).length) return 'sem_empresa'
  if (!vinculo.arquivo_modificado_em) return 'nunca'
  if (item.modificadoEm && new Date(item.modificadoEm) > new Date(vinculo.arquivo_modificado_em)) return 'mais_novo'
  return 'em_dia'
}
const SITUACAO = {
  sem_empresa: { label: 'Sem empresa vinculada', chip: 'bg-red-50 text-red-700 border-red-200' },
  nunca: { label: 'Nunca atualizado', chip: 'bg-blue-50 text-blue-700 border-blue-200' },
  mais_novo: { label: 'Arquivo mais novo', chip: 'bg-amber-50 text-amber-700 border-amber-200' },
  em_dia: { label: 'Em dia', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

export default function AtualizarPlanoSharePointModal({ empresas, onClose, onImported }) {
  const { userNome } = useAuth()
  const [etapa, setEtapa] = useState('carregando') // carregando | pronto | importando | resultado
  const [erro, setErro] = useState(null)
  const [itens, setItens] = useState([]) // [{ nome, modificadoEm, arquivo, erroLeitura }]
  const [vinculos, setVinculos] = useState({}) // nome do arquivo → linha de ctb_plano_contas_arquivos
  const [planos, setPlanos] = useState({}) // empresaId → contas cadastradas
  const [errosPlano, setErrosPlano] = useState({}) // empresaId → 'carregando' | mensagem | null
  const [marcados, setMarcados] = useState(() => new Set()) // arquivos a atualizar
  const [editando, setEditando] = useState(null) // { nome, ids, salvando, erro }
  const [vista, setVista] = useState(null) // { nome, empresaId } — detalhe aberto
  const [mostrarIguais, setMostrarIguais] = useState(false)
  const [progresso, setProgresso] = useState('')
  const [resultado, setResultado] = useState(null)

  const empresaPorId = useMemo(() => Object.fromEntries(empresas.map(e => [e.id, e])), [empresas])
  const idsDoArquivo = (nome) => (vinculos[nome]?.empresa_ids || []).filter(id => empresaPorId[id])

  const carregarPlanos = (ids, forcar = false) => {
    for (const id of ids) {
      if (!forcar && (planos[id] || errosPlano[id] === 'carregando')) continue
      setErrosPlano(p => ({ ...p, [id]: 'carregando' }))
      apiService.getCtbPlanoContas(id)
        .then(c => { setPlanos(p => ({ ...p, [id]: c })); setErrosPlano(p => ({ ...p, [id]: null })) })
        .catch(err => setErrosPlano(p => ({ ...p, [id]: err.message || String(err) })))
    }
  }

  useEffect(() => {
    (async () => {
      try {
        const [sp, vs] = await Promise.all([apiService.getArquivosPlanoContasSharePoint(true), apiService.getCtbPlanoContasArquivos()])
        const lidos = (sp.arquivos || []).map(a => {
          if (a.erro || !a.conteudoBase64) return { ...a, erroLeitura: a.erro || 'Arquivo vazio.' }
          try {
            return { nome: a.nome, modificadoEm: a.modificadoEm, arquivo: lerArquivoPlano(a.nome, base64ParaBytes(a.conteudoBase64)) }
          } catch (err) {
            return { nome: a.nome, modificadoEm: a.modificadoEm, erroLeitura: err.message || String(err) }
          }
        })
        const porNome = Object.fromEntries(vs.map(v => [v.arquivo, v]))
        setItens(lidos)
        setVinculos(porNome)
        // Já vem marcado o que tem empresa vinculada e não está em dia.
        setMarcados(new Set(lidos.filter(i => i.arquivo && ['nunca', 'mais_novo'].includes(situacaoArquivo(i, porNome[i.nome]))).map(i => i.nome)))
        carregarPlanos([...new Set(lidos.flatMap(i => (porNome[i.nome]?.empresa_ids || [])))])
        setEtapa('pronto')
      } catch (err) {
        setErro(err.message || String(err))
        setEtapa('pronto')
      }
    })()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Análise de cada arquivo em cada empresa vinculada (null enquanto o plano da empresa carrega).
  const analises = useMemo(() => {
    const out = {}
    for (const i of itens) {
      if (!i.arquivo) continue
      out[i.nome] = Object.fromEntries(idsDoArquivo(i.nome).map(id => [id, planos[id] ? analisar(i.arquivo, planos[id]) : null]))
    }
    return out
  }, [itens, vinculos, planos]) // eslint-disable-line react-hooks/exhaustive-deps

  const pendentesDo = (nome) => Object.values(analises[nome] || {}).reduce((s, a) => s + (a?.pendentes || 0), 0)
  const carregandoAlgum = itens.some(i => marcados.has(i.nome) && idsDoArquivo(i.nome).some(id => !planos[id]))

  // A mesma empresa em dois arquivos: o segundo sobrescreveria o primeiro.
  const conflitos = useMemo(() => {
    const porEmpresa = new Map()
    for (const i of itens) for (const id of idsDoArquivo(i.nome)) porEmpresa.set(id, [...(porEmpresa.get(id) || []), i.nome])
    return [...porEmpresa.entries()].filter(([, nomes]) => nomes.length > 1)
  }, [itens, vinculos]) // eslint-disable-line react-hooks/exhaustive-deps

  const alternarMarcado = (nome) => setMarcados(s => { const n = new Set(s); n.has(nome) ? n.delete(nome) : n.add(nome); return n })

  const salvarEmpresas = async () => {
    setEditando(e => ({ ...e, salvando: true, erro: null }))
    try {
      const linha = await apiService.salvarCtbPlanoContasArquivo(editando.nome, { empresa_ids: editando.ids })
      setVinculos(v => ({ ...v, [editando.nome]: linha }))
      carregarPlanos(editando.ids)
      if (editando.ids.length) setMarcados(s => new Set([...s, editando.nome]))
      setEditando(null)
    } catch (err) {
      setEditando(e => ({ ...e, salvando: false, erro: err.message || String(err) }))
    }
  }

  const aAtualizar = itens.filter(i => i.arquivo && marcados.has(i.nome) && idsDoArquivo(i.nome).length)
  const totalPendentes = aAtualizar.reduce((s, i) => s + pendentesDo(i.nome), 0)
  const podeAtualizar = aAtualizar.length > 0 && !carregandoAlgum && conflitos.length === 0

  const handleAtualizar = async () => {
    setEtapa('importando')
    const saida = []
    let ultimaEmpresa = null
    for (const i of aAtualizar) {
      const porEmpresa = []
      for (const id of idsDoArquivo(i.nome)) {
        const analise = analises[i.nome]?.[id]
        if (!analise || analise.pendentes === 0) { porEmpresa.push({ empresaId: id, criados: 0, atualizados: 0, erros: [] }); continue }
        const r = await importarEmpresa({
          empresaId: id, existentes: planos[id], analise,
          progresso: (txt) => setProgresso(`${i.nome} → ${siglaEmpresa(empresaPorId[id])}: ${txt}`),
        })
        porEmpresa.push({ empresaId: id, ...r })
        if (r.criados || r.atualizados) ultimaEmpresa = id
      }
      // Grava a data do arquivo aplicada — só quando tudo deu certo, pra continuar avisando se houve erro.
      if (porEmpresa.every(r => r.erros.length === 0)) {
        try {
          const linha = await apiService.salvarCtbPlanoContasArquivo(i.nome, {
            ultima_atualizacao: new Date().toISOString(), arquivo_modificado_em: i.modificadoEm, atualizado_por: userNome || null,
          })
          setVinculos(v => ({ ...v, [i.nome]: linha }))
        } catch (err) {
          porEmpresa.push({ empresaId: null, criados: 0, atualizados: 0, erros: ['Não foi possível gravar a data da atualização: ' + (err.message || String(err))] })
        }
      }
      saida.push({ nome: i.nome, porEmpresa })
    }
    if (ultimaEmpresa) onImported?.(ultimaEmpresa)
    setResultado(saida)
    setEtapa('resultado')
  }

  // Detalhe de um arquivo numa empresa.
  const analiseVista = vista ? analises[vista.nome]?.[vista.empresaId] : null
  const linhasVista = useMemo(() => {
    if (!analiseVista) return []
    const l = mostrarIguais ? analiseVista.linhas : analiseVista.linhas.filter(x => x.status !== 'igual')
    return mostrarIguais ? [...l, ...analiseVista.fora] : l
  }, [analiseVista, mostrarIguais])

  const totalErros = resultado ? resultado.reduce((s, r) => s + r.porEmpresa.reduce((t, e) => t + e.erros.length, 0), 0) : 0

  return (
    <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50">
      <div className="bg-white rounded-xl border border-slate-200 w-[1000px] max-w-[95vw] max-h-[90vh] shadow-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 bg-slate-50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-sky-100 rounded-lg"><DownloadCloud className="h-5 w-5 text-sky-600" /></div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Atualizar Plano de Contas do SharePoint</h2>
              <p className="text-[11px] text-slate-500">Pasta Banco de Dados - Contabilidade › 1 - Plano de Contas — só os arquivos com "planoconta" no nome. Cada arquivo é aplicado nas empresas vinculadas a ele.</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {etapa === 'carregando' && (
            <div className="flex flex-col items-center justify-center py-16 gap-3">
              <Loader2 className="h-8 w-8 text-sky-500 animate-spin" />
              <p className="text-xs text-slate-500">Lendo os arquivos do SharePoint...</p>
            </div>
          )}

          {etapa === 'pronto' && erro && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex gap-2">
              <AlertTriangle className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
              <p className="text-xs text-red-700">{erro}</p>
            </div>
          )}

          {etapa === 'pronto' && !erro && (
            <>
              {itens.length === 0 && <p className="text-xs text-slate-500">Nenhum arquivo com "planoconta" no nome na pasta.</p>}

              {conflitos.length > 0 && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-1">
                  <p className="text-[11px] font-bold text-red-700 flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" /> Empresa vinculada a mais de um arquivo</p>
                  {conflitos.map(([id, nomes]) => (
                    <p key={id} className="text-[11px] text-red-800"><strong>{nomeEmpresaCompleto(empresaPorId[id])}</strong>: {nomes.join(' e ')}. Deixe a empresa em um arquivo só.</p>
                  ))}
                </div>
              )}

              <div className="space-y-3">
                {itens.map(i => {
                  const vinc = vinculos[i.nome]
                  const sit = situacaoArquivo(i, vinc)
                  const ids = idsDoArquivo(i.nome)
                  const Icone = /\.txt$/i.test(i.nome) ? FileText : FileSpreadsheet
                  const emEdicao = editando?.nome === i.nome
                  return (
                    <div key={i.nome} className="border border-slate-200 rounded-lg overflow-hidden">
                      <div className="flex items-start gap-3 p-3 bg-slate-50/60">
                        <input type="checkbox" className="w-4 h-4 mt-0.5" disabled={!i.arquivo || !ids.length}
                          checked={marcados.has(i.nome) && !!i.arquivo && ids.length > 0} onChange={() => alternarMarcado(i.nome)} />
                        <Icone className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                        <div className="flex-1 min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-800">{i.nome}</span>
                            <span className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-bold ${SITUACAO[sit].chip}`}>{SITUACAO[sit].label}</span>
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {i.arquivo ? <>{i.arquivo.formato} · {i.arquivo.linhas.length} contas{i.arquivo.razaoSocial ? ` · ${i.arquivo.razaoSocial}` : ''} · </> : null}
                            arquivo de {fmtData(i.modificadoEm)} · última atualização {fmtData(vinc?.ultima_atualizacao)}{vinc?.atualizado_por ? ` por ${vinc.atualizado_por}` : ''}
                          </p>
                          {i.erroLeitura && <p className="text-[11px] text-red-600">Não foi possível ler: {i.erroLeitura}</p>}
                        </div>
                        {!emEdicao && (
                          <button type="button" onClick={() => setEditando({ nome: i.nome, ids, salvando: false, erro: null })}
                            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 shrink-0">
                            <Pencil className="h-3 w-3" /> Empresas
                          </button>
                        )}
                      </div>

                      {emEdicao && (
                        <div className="p-3 border-t border-slate-100 space-y-2 bg-indigo-50/30">
                          <SeletorEmpresas empresas={empresas} value={editando.ids} onChange={(v) => setEditando(e => ({ ...e, ids: v }))}
                            sistemaNome={i.arquivo?.sistema === 'Dealer.net' ? 'Dealer.net' : undefined} titulo="Empresas atendidas por este arquivo" />
                          {editando.erro && <p className="text-[11px] text-red-600">{editando.erro}</p>}
                          <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setEditando(null)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60">Cancelar</button>
                            <button type="button" onClick={salvarEmpresas} disabled={editando.salvando} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50">
                              {editando.salvando ? 'Salvando...' : 'Salvar empresas'}
                            </button>
                          </div>
                        </div>
                      )}

                      {!emEdicao && i.arquivo && ids.length > 0 && (
                        <table className="w-full text-left border-collapse border-t border-slate-100">
                          <thead>
                            <tr className="text-slate-400 text-[10px] font-bold uppercase tracking-wide">
                              <th className="px-3 py-1.5">Empresa</th>
                              {['novo', 'atualizar', 'igual', 'fora'].map(s => <th key={s} className="px-2 py-1.5 w-24 text-center">{STATUS[s].label}</th>)}
                              <th className="w-8" />
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {ids.map(id => {
                              const a = analises[i.nome]?.[id]
                              const e = errosPlano[id]
                              const aberto = vista?.nome === i.nome && vista?.empresaId === id
                              return (
                                <tr key={id} onClick={() => a && setVista(aberto ? null : { nome: i.nome, empresaId: id })}
                                  className={`text-[11px] ${a ? 'cursor-pointer' : ''} ${aberto ? 'bg-sky-50' : 'hover:bg-slate-50'}`}>
                                  <td className="px-3 py-1.5 font-semibold text-slate-700 whitespace-nowrap">
                                    <Building2 className="h-3 w-3 inline mr-1 text-slate-400" />{nomeEmpresaCompleto(empresaPorId[id])}
                                  </td>
                                  {a ? ['novo', 'atualizar', 'igual', 'fora'].map(s => (
                                    <td key={s} className={`px-2 py-1.5 text-center font-bold ${a.contagem[s] ? '' : 'text-slate-300'}`}>{a.contagem[s]}</td>
                                  )) : (
                                    <td colSpan="4" className="px-2 py-1.5 text-center">
                                      {e && e !== 'carregando'
                                        ? <span className="text-red-600">Erro ao carregar: {e}</span>
                                        : <span className="text-slate-400 inline-flex items-center gap-1.5"><Loader2 className="h-3 w-3 animate-spin" /> comparando...</span>}
                                    </td>
                                  )}
                                  <td className="px-2"><ChevronRight className={`h-3.5 w-3.5 text-slate-400 transition-transform ${aberto ? 'rotate-90' : ''}`} /></td>
                                </tr>
                              )
                            })}
                          </tbody>
                        </table>
                      )}

                      {!emEdicao && vista?.nome === i.nome && analiseVista && (
                        <div className="border-t border-slate-100 p-3 space-y-2">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold text-slate-700">{siglaEmpresa(empresaPorId[vista.empresaId])}: o que muda</span>
                            <button type="button" onClick={() => setMostrarIguais(m => !m)} className="ml-auto text-[11px] font-semibold text-blue-600 hover:underline">
                              {mostrarIguais ? 'Mostrar só o que muda' : 'Mostrar todas (inclui iguais e fora do arquivo)'}
                            </button>
                          </div>
                          <div className="overflow-x-auto rounded-lg border border-slate-200 max-h-64 overflow-y-auto">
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
                                {linhasVista.length === 0 ? (
                                  <tr><td colSpan="5" className="p-4 text-center text-[11px] text-slate-400">Nada a criar ou atualizar: o plano desta empresa já está igual ao arquivo.</td></tr>
                                ) : linhasVista.map(l => (
                                  <tr key={`${l.status}|${chaveDe(l.codigo, l.reduzida)}`} className={l.status === 'igual' || l.status === 'fora' ? 'opacity-60' : ''}>
                                    <td className="p-2 text-[11px] font-mono text-slate-600 whitespace-nowrap">{l.codigo}</td>
                                    <td className="p-2 text-[11px] font-mono text-slate-500">{l.reduzida || '—'}</td>
                                    <td className="p-2 text-[11px] text-slate-800">
                                      <span className={l.tipo === 'SINTETICA' ? 'font-bold' : 'font-medium'}>{l.descricao}</span>
                                      {l.mudancas.map(m => (
                                        <div key={m.campo} className="text-[10px] text-amber-700">{ROTULO_CAMPO[m.campo]}: <span className="line-through text-slate-400">{fmtValor(m.de)}</span> → {fmtValor(m.para)}</div>
                                      ))}
                                    </td>
                                    <td className="p-2 text-[11px] text-slate-500">{fmtValor(l.tipo)}</td>
                                    <td className="p-2"><span className={`inline-flex px-2 py-0.5 rounded-full border text-[10px] font-bold ${STATUS[l.status].chip}`}>{STATUS[l.status].label}</span></td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              <p className="text-[11px] text-slate-400">
                Igual à importação manual: cria as contas novas e atualiza descrição, tipo, código, referencial e conta pai das existentes; Tipo de Conta (DRE/Balanço) e Situação não são alterados e nenhuma conta é excluída (as que saíram do arquivo só aparecem como "Fora do arquivo").
              </p>
            </>
          )}

          {etapa === 'importando' && (
            <div className="flex flex-col items-center justify-center py-16 gap-4">
              <Loader2 className="h-10 w-10 text-sky-500 animate-spin" />
              <p className="text-sm font-semibold text-slate-700">Atualizando plano de contas...</p>
              <p className="text-xs text-slate-400">{progresso || 'Não feche esta janela.'}</p>
            </div>
          )}

          {etapa === 'resultado' && resultado && (
            <div className="space-y-3">
              <div className={`rounded-lg p-4 border flex items-start gap-3 ${totalErros ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200'}`}>
                {totalErros ? <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" /> : <CheckCircle2 className="h-5 w-5 text-emerald-500 shrink-0 mt-0.5" />}
                <p className="text-sm font-bold text-slate-900">{totalErros ? 'Atualização concluída com avisos' : 'Atualização concluída'}</p>
              </div>
              {resultado.map(r => (
                <div key={r.nome} className="rounded-lg border border-slate-200">
                  <p className="text-xs font-bold text-slate-800 px-3 py-2 bg-slate-50 border-b border-slate-100">{r.nome}</p>
                  <div className="divide-y divide-slate-100">
                    {r.porEmpresa.map((e, k) => (
                      <div key={k} className="px-3 py-2 space-y-1">
                        {e.empresaId && (
                          <p className="text-[11px] text-slate-700"><strong>{nomeEmpresaCompleto(empresaPorId[e.empresaId])}</strong> — <strong>{e.criados}</strong> criada(s) · <strong>{e.atualizados}</strong> atualizada(s)</p>
                        )}
                        {e.erros.length > 0 && (
                          <div className="bg-red-50 border border-red-200 rounded p-2 space-y-0.5 max-h-32 overflow-y-auto">
                            {e.erros.map((m, j) => <p key={j} className="text-[11px] text-red-700">{m}</p>)}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 p-4 bg-slate-50 border-t border-slate-100 shrink-0">
          {etapa === 'pronto' && (
            <>
              <button onClick={onClose} className="px-4 py-2 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors">Cancelar</button>
              {carregandoAlgum && <span className="text-[11px] text-slate-400 inline-flex items-center gap-1"><Loader2 className="h-3 w-3 animate-spin" /> comparando...</span>}
              <button onClick={handleAtualizar} disabled={!podeAtualizar}
                className={`px-4 py-2 rounded-md text-xs font-semibold shadow-sm transition-colors ${!podeAtualizar ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'text-white bg-sky-600 hover:bg-sky-700'}`}>
                Atualizar {aAtualizar.length} arquivo(s){totalPendentes > 0 ? ` — ${totalPendentes} alteração(ões)` : ''}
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
