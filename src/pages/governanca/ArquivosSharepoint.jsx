// Governança › Pasta SharePoint (10/12/2026).
// O usuário envia, substitui, renomeia, baixa e exclui arquivos de pastas do SharePoint sem entrar no SharePoint.
// Quem pode cada coisa = ações do menu governanca/arquivos-sharepoint no Grupo de Acessos (navegar = abrir subpastas,
// baixar, inserir, substituir, editar = renomear, excluir, configurar_pastas). Sem ação: só vê a lista da pasta liberada. As pastas que aparecem (e para quais grupos) ficam na engrenagem.
// Tudo passa pelo backend (/api/sharepoint-arquivos), que confere as permissões de novo e registra cada ação.
import React, { useEffect, useRef, useState } from 'react'
import {
  Folder, FileText, ChevronRight, RefreshCw, Upload, Download, Replace, Pencil, Trash2, Settings, Loader2, X, Plus,
  History, FolderOpen, ArrowLeft, AlertTriangle, CheckCircle2,
} from 'lucide-react'
import { confirmar, solicitarTexto } from '../../components/AvisoGlobal'
import { MultiSearchCombobox } from '../../components/SearchCombobox'
import logoSharepoint from '../../assets/logo-sharepoint.webp'

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
const LIMITE_MB = 14

async function api(caminho, opcoes = {}) {
  const r = await fetch(`${BACKEND_URL}/api/sharepoint-arquivos${caminho}`, opcoes.corpo !== undefined
    ? { method: opcoes.metodo || 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(opcoes.corpo) }
    : { method: opcoes.metodo || 'GET' })
  let j = null
  try { j = await r.json() } catch { /* */ }
  if (!r.ok) throw new Error(j?.error || `Erro ${r.status}`)
  return j
}
const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== '')).toString()
const tam = (b) => b == null ? '' : b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1048576).toFixed(1).replace('.', ',')} MB`
const dataHora = (iso) => iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'
const extensao = (n) => (String(n).match(/\.[^.]+$/) || [''])[0].toLowerCase()
const ROTULO_ACAO = { inserir: 'Inseriu', substituir: 'Substituiu', renomear: 'Renomeou', excluir: 'Excluiu' }
const COR_ACAO = { inserir: 'bg-emerald-100 text-emerald-700', substituir: 'bg-blue-100 text-blue-700', renomear: 'bg-amber-100 text-amber-700', excluir: 'bg-red-100 text-red-700' }

const paraBase64 = (arquivo) => new Promise((resolver, rejeitar) => {
  const leitor = new FileReader()
  leitor.onload = () => resolver(String(leitor.result).split(',')[1] || '')
  leitor.onerror = () => rejeitar(new Error('Não foi possível ler o arquivo.'))
  leitor.readAsDataURL(arquivo)
})

const Botao = ({ icon: Icon, children, className = '', ...p }) => (
  <button type="button" {...p} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold disabled:opacity-50 ${className}`}>
    {Icon && <Icon className="h-3.5 w-3.5" />}{children}
  </button>
)

export default function ArquivosSharepoint() {
  const [inicio, setInicio] = useState(null) // { pastas, pode }
  const [erro, setErro] = useState(null)
  const [pastaId, setPastaId] = useState('')
  const [sub, setSub] = useState('') // subpasta dentro da pasta cadastrada, ex.: "2026/Dezembro"
  const [itens, setItens] = useState(null)
  const [carregando, setCarregando] = useState(false)
  const [aba, setAba] = useState('arquivos')
  const [envios, setEnvios] = useState([]) // [{ nome, status: 'enviando'|'ok'|'erro', msg }]
  const [arrastando, setArrastando] = useState(false)
  const [configAberta, setConfigAberta] = useState(false)
  const inputNovo = useRef(null)
  const inputSubst = useRef(null)
  const alvoSubst = useRef(null)

  const carregarInicio = async () => {
    try {
      const d = await api('/pastas')
      setInicio(d)
      setPastaId(atual => (d.pastas.some(p => p.id === atual) ? atual : d.pastas[0]?.id || ''))
    } catch (e) { setErro(e.message) }
  }
  useEffect(() => { carregarInicio() }, [])

  const listar = async () => {
    if (!pastaId) { setItens(null); return }
    setCarregando(true); setErro(null)
    try { setItens((await api(`/listar?${qs({ pasta_id: pastaId, sub })}`)).itens) } catch (e) { setErro(e.message); setItens([]) } finally { setCarregando(false) }
  }
  useEffect(() => { listar() }, [pastaId, sub]) // eslint-disable-line react-hooks/exhaustive-deps

  const pode = inicio?.pode || {}
  const pasta = inicio?.pastas.find(p => p.id === pastaId)
  const partesSub = sub ? sub.split('/') : []
  const entrar = (nome) => setSub(s => (s ? `${s}/${nome}` : nome))

  // Enviar (novos) — vários de uma vez, um por um
  const enviarArquivos = async (lista, substituirNome = null) => {
    const arquivos = [...lista]
    if (!arquivos.length) return
    for (const arq of arquivos) {
      const nome = substituirNome || arq.name
      const marca = (status, msg) => setEnvios(e => [...e.filter(x => x.nome !== nome), { nome, status, msg }])
      if (arq.size > LIMITE_MB * 1048576) { marca('erro', `Passa de ${LIMITE_MB} MB. Para arquivos maiores, use o SharePoint.`); continue }
      marca('enviando')
      try {
        await api('/enviar', { corpo: { pasta_id: pastaId, sub, nome, conteudo: await paraBase64(arq), substituir: !!substituirNome } })
        marca('ok', substituirNome ? 'Substituído' : 'Enviado')
      } catch (e) { marca('erro', e.message) }
    }
    listar()
  }
  const aoEscolherNovos = (e) => { enviarArquivos(e.target.files); e.target.value = '' }
  const escolherSubstituto = (item) => { alvoSubst.current = item; inputSubst.current?.click() }
  const aoEscolherSubstituto = async (e) => {
    const arq = e.target.files?.[0]; e.target.value = ''
    const item = alvoSubst.current
    if (!arq || !item) return
    const avisoExt = extensao(arq.name) !== extensao(item.nome) ? `\n\nAtenção: o arquivo escolhido é "${extensao(arq.name) || 'sem extensão'}" e o atual é "${extensao(item.nome) || 'sem extensão'}".` : ''
    const ok = await confirmar(`Substituir o conteúdo de "${item.nome}" pelo arquivo "${arq.name}"?\nO nome continua "${item.nome}" e o SharePoint guarda a versão anterior no histórico.${avisoExt}`)
    if (ok) enviarArquivos([arq], item.nome)
  }
  const renomear = async (item) => {
    let novo = await solicitarTexto(`Novo nome para "${item.nome}":`, { valorInicial: item.nome })
    if (novo == null) return
    novo = novo.trim()
    if (!novo || novo === item.nome) return
    if (extensao(novo) !== extensao(item.nome) && !(await confirmar(`O nome novo muda a extensão de "${extensao(item.nome) || 'nenhuma'}" para "${extensao(novo) || 'nenhuma'}". Isso pode impedir que o arquivo abra. Continuar?`))) return
    try { await api('/renomear', { corpo: { pasta_id: pastaId, sub, nome: item.nome, novo } }); listar() } catch (e) { setErro(e.message) }
  }
  const excluir = async (item) => {
    if (!(await confirmar(`Excluir "${item.nome}"?\nEle vai para a lixeira do SharePoint (dá para recuperar por lá).`))) return
    try { await api('/excluir', { corpo: { pasta_id: pastaId, sub, nome: item.nome } }); listar() } catch (e) { setErro(e.message) }
  }
  const baixar = async (item) => {
    try {
      const r = await fetch(`${BACKEND_URL}/api/sharepoint-arquivos/baixar?${qs({ pasta_id: pastaId, sub, nome: item.nome })}`)
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Erro ${r.status}`)
      const url = URL.createObjectURL(await r.blob())
      const a = document.createElement('a'); a.href = url; a.download = item.nome; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
    } catch (e) { setErro(e.message) }
  }

  const aoSoltar = (e) => {
    e.preventDefault(); setArrastando(false)
    if (!pode.inserir) { setErro('Seu grupo de acesso não tem permissão para inserir arquivos.'); return }
    enviarArquivos(e.dataTransfer.files)
  }

  return (
    <div className="p-6 space-y-4">
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img src={logoSharepoint} alt="SharePoint" className="h-10 w-10 object-contain shrink-0" />
          <div className="min-w-0">
            <h1 className="text-lg font-bold text-slate-900 tracking-tight">Pasta SharePoint</h1>
            <p className="text-[10px] text-slate-500">Envie, substitua e organize arquivos das pastas liberadas do SharePoint sem precisar entrar no SharePoint</p>
          </div>
        </div>
        {pode.configurar && (
          <button type="button" onClick={() => setConfigAberta(true)} title="Configurar pastas (quais aparecem e para quais grupos)"
            className="p-2 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100"><Settings className="h-4 w-4" /></button>
        )}
      </div>

      {erro && (
        <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-[11px] rounded-lg px-3 py-2">
          <AlertTriangle className="h-4 w-4 shrink-0" /><span className="flex-1">{erro}</span>
          <button onClick={() => setErro(null)} aria-label="Fechar"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}

      {inicio && !inicio.pastas.length ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-[11px] text-slate-500">
          Nenhuma pasta liberada para você.{pode.configurar ? ' Use a engrenagem para cadastrar as pastas.' : ' Fale com o administrador do portal.'}
        </div>
      ) : (
        <>
          {/* Pasta + abas */}
          <div className="flex flex-wrap items-center gap-2">
            <select value={pastaId} onChange={e => { setPastaId(e.target.value); setSub('') }}
              className="text-xs py-1.5 px-2 border border-slate-200 rounded-md bg-white font-semibold text-slate-800 min-w-[260px]">
              {(inicio?.pastas || []).map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
            <div className="flex gap-1 ml-auto">
              {[['arquivos', 'Arquivos', FolderOpen], ['historico', 'Histórico', History]].map(([k, rot, Ic]) => (
                <button key={k} type="button" onClick={() => setAba(k)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold ${aba === k ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                  <Ic className="h-3.5 w-3.5" />{rot}
                </button>
              ))}
            </div>
          </div>

          {aba === 'historico' ? <Historico pastaId={pastaId} pastas={inicio?.pastas || []} /> : (
            <div className={`bg-white border rounded-xl shadow-sm ${arrastando ? 'border-blue-400 ring-2 ring-blue-200' : 'border-slate-200'}`}
              onDragOver={e => { e.preventDefault(); if (pode.inserir) setArrastando(true) }} onDragLeave={() => setArrastando(false)} onDrop={aoSoltar}>
              {/* Migalhas + botões */}
              <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-1 text-[11px] min-w-0 flex-1">
                  {sub && <button onClick={() => setSub(partesSub.slice(0, -1).join('/'))} title="Voltar" className="p-1 rounded hover:bg-slate-100 text-slate-500"><ArrowLeft className="h-3.5 w-3.5" /></button>}
                  <button onClick={() => setSub('')} className="font-semibold text-blue-700 hover:underline">{pasta?.nome || '—'}</button>
                  {partesSub.map((p, i) => (
                    <React.Fragment key={i}>
                      <ChevronRight className="h-3 w-3 text-slate-300" />
                      <button onClick={() => setSub(partesSub.slice(0, i + 1).join('/'))} className={i === partesSub.length - 1 ? 'font-semibold text-slate-800' : 'text-blue-700 hover:underline'}>{p}</button>
                    </React.Fragment>
                  ))}
                </div>
                <Botao icon={RefreshCw} onClick={listar} disabled={carregando} className="text-slate-600 hover:bg-slate-100">Atualizar</Botao>
                {pode.inserir && <Botao icon={Upload} onClick={() => inputNovo.current?.click()} className="text-white bg-blue-600 hover:bg-blue-700">Inserir arquivos</Botao>}
                <input ref={inputNovo} type="file" multiple className="hidden" onChange={aoEscolherNovos} />
                <input ref={inputSubst} type="file" className="hidden" onChange={aoEscolherSubstituto} />
              </div>

              {/* Andamento dos envios */}
              {envios.length > 0 && (
                <div className="px-4 py-2 border-b border-slate-100 space-y-1">
                  {envios.map(e => (
                    <div key={e.nome} className="flex items-center gap-2 text-[11px]">
                      {e.status === 'enviando' ? <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" /> : e.status === 'ok' ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <AlertTriangle className="h-3.5 w-3.5 text-red-600" />}
                      <span className="font-semibold text-slate-700">{e.nome}</span>
                      <span className={e.status === 'erro' ? 'text-red-600' : 'text-slate-500'}>{e.status === 'enviando' ? 'enviando...' : e.msg}</span>
                    </div>
                  ))}
                  {envios.every(e => e.status !== 'enviando') && <button onClick={() => setEnvios([])} className="text-[10px] text-slate-400 hover:text-slate-600">Limpar lista</button>}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-[11px]">
                  <thead className="bg-slate-50 text-[11px] text-slate-500 uppercase tracking-wide">
                    <tr>
                      <th className="text-left px-4 py-2 font-semibold">Nome</th>
                      <th className="text-right px-3 py-2 font-semibold">Tamanho</th>
                      <th className="text-left px-3 py-2 font-semibold">Alterado em</th>
                      <th className="text-left px-3 py-2 font-semibold">Alterado por</th>
                      <th className="text-right px-4 py-2 font-semibold">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {carregando && itens == null && <tr><td colSpan={5} className="px-4 py-4 text-slate-400"><Loader2 className="inline h-3.5 w-3.5 animate-spin mr-1" />Carregando...</td></tr>}
                    {itens?.length === 0 && !carregando && <tr><td colSpan={5} className="px-4 py-4 text-slate-400">Pasta vazia.{pode.inserir ? ' Arraste arquivos para cá ou use Inserir arquivos.' : ''}</td></tr>}
                    {(itens || []).map(it => (
                      <tr key={it.nome} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2">
                          {it.pasta && pode.navegar
                            ? <button onClick={() => entrar(it.nome)} className="inline-flex items-center gap-2 font-semibold text-slate-800 hover:text-blue-700"><Folder className="h-4 w-4 text-amber-500" />{it.nome}</button>
                            : <span className="inline-flex items-center gap-2 text-slate-700">{it.pasta ? <Folder className="h-4 w-4 text-amber-500" /> : <FileText className="h-4 w-4 text-slate-400" />}{it.nome}</span>}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-500">{it.pasta ? (it.filhos != null ? `${it.filhos} itens` : '') : tam(it.tamanho)}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-500">{dataHora(it.alterado_em)}</td>
                        <td className="px-3 py-2 text-slate-500">{it.alterado_por || '—'}</td>
                        <td className="px-4 py-2">
                          {!it.pasta && (
                            <div className="flex justify-end gap-0.5">
                              {pode.baixar && <IconeAcao icon={Download} titulo="Baixar" onClick={() => baixar(it)} />}
                              {pode.substituir && <IconeAcao icon={Replace} titulo="Substituir por outro arquivo" onClick={() => escolherSubstituto(it)} />}
                              {pode.editar && <IconeAcao icon={Pencil} titulo="Renomear" onClick={() => renomear(it)} />}
                              {pode.excluir && <IconeAcao icon={Trash2} titulo="Excluir (vai para a lixeira do SharePoint)" onClick={() => excluir(it)} perigo />}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="px-4 py-2 text-[10px] text-slate-400 border-t border-slate-100">
                Arquivos de até {LIMITE_MB} MB. Ao substituir, o SharePoint guarda a versão anterior; ao excluir, o arquivo vai para a lixeira do SharePoint.
              </p>
            </div>
          )}
        </>
      )}

      {configAberta && <ConfigPastas onFechar={() => { setConfigAberta(false); carregarInicio() }} />}
    </div>
  )
}

const IconeAcao = ({ icon: Icon, titulo, onClick, perigo }) => (
  <button type="button" onClick={onClick} title={titulo} aria-label={titulo}
    className={`p-1.5 rounded ${perigo ? 'text-slate-400 hover:text-red-600 hover:bg-red-50' : 'text-slate-400 hover:text-blue-700 hover:bg-blue-50'}`}>
    <Icon className="h-3.5 w-3.5" />
  </button>
)

function Historico({ pastaId, pastas }) {
  const [linhas, setLinhas] = useState(null)
  const [todas, setTodas] = useState(false)
  const [erro, setErro] = useState(null)
  useEffect(() => {
    setLinhas(null)
    api(`/historico?${qs({ pasta_id: todas ? '' : pastaId })}`).then(d => setLinhas(d.linhas)).catch(e => { setErro(e.message); setLinhas([]) })
  }, [pastaId, todas])
  const nomePasta = (id) => pastas.find(p => p.id === (id || 'raiz'))?.nome || '—' // sem pasta = Todo o SharePoint (administrador)
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm">
      <div className="flex items-center gap-3 px-4 py-2.5 border-b border-slate-100 text-[11px]">
        <span className="font-semibold text-slate-700">O que foi feito pelo portal</span>
        <label className="ml-auto inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
          <input type="checkbox" checked={todas} onChange={e => setTodas(e.target.checked)} /> Todas as pastas
        </label>
      </div>
      {erro && <p className="px-4 py-2 text-[11px] text-red-600">{erro}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-[11px]">
          <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide">
            <tr>
              <th className="text-left px-4 py-2 font-semibold">Quando</th>
              <th className="text-left px-3 py-2 font-semibold">Usuário</th>
              <th className="text-left px-3 py-2 font-semibold">Ação</th>
              <th className="text-left px-3 py-2 font-semibold">Arquivo</th>
              {todas && <th className="text-left px-3 py-2 font-semibold">Pasta</th>}
              <th className="text-left px-3 py-2 font-semibold">Local</th>
              <th className="text-right px-4 py-2 font-semibold">Tamanho</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {linhas == null && <tr><td colSpan={7} className="px-4 py-4 text-slate-400">Carregando...</td></tr>}
            {linhas?.length === 0 && <tr><td colSpan={7} className="px-4 py-4 text-slate-400">Nada registrado ainda.</td></tr>}
            {(linhas || []).map((l, i) => (
              <tr key={i}>
                <td className="px-4 py-2 whitespace-nowrap text-slate-600">{dataHora(l.em)}</td>
                <td className="px-3 py-2 text-slate-600">{l.usuario}</td>
                <td className="px-3 py-2"><span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${COR_ACAO[l.acao] || 'bg-slate-100'}`}>{ROTULO_ACAO[l.acao] || l.acao}</span></td>
                <td className="px-3 py-2 text-slate-800 font-medium">{l.arquivo}{l.anterior ? <span className="text-slate-400 font-normal"> (era {l.anterior})</span> : null}</td>
                {todas && <td className="px-3 py-2 text-slate-600">{nomePasta(l.pasta_id)}</td>}
                <td className="px-3 py-2 text-slate-400 break-all">{l.caminho}</td>
                <td className="px-4 py-2 text-right tabular-nums text-slate-500">{tam(l.tamanho)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// Engrenagem: quais pastas aparecem na tela e para quais grupos (ação configurar_pastas)
function ConfigPastas({ onFechar }) {
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState(null)
  const [editando, setEditando] = useState(null) // { id?, nome, caminho, grupos_ids, ativo }
  const [salvando, setSalvando] = useState(false)
  const carregar = () => api('/config').then(setDados).catch(e => setErro(e.message))
  useEffect(() => { carregar() }, [])
  const nomeGrupos = (ids) => !ids?.length ? 'Todos os grupos com o menu' : ids.map(id => dados?.grupos.find(g => g.id === id)?.nome || '?').join(', ')

  const salvar = async () => {
    setSalvando(true); setErro(null)
    try { await api('/config/pastas', { corpo: editando }); setEditando(null); carregar() } catch (e) { setErro(e.message) } finally { setSalvando(false) }
  }
  const remover = async (p) => {
    if (!(await confirmar(`Tirar a pasta "${p.nome}" da tela?\nOs arquivos continuam no SharePoint; só deixa de aparecer aqui.`))) return
    try { await api(`/config/pastas/${p.id}`, { metodo: 'DELETE' }); carregar() } catch (e) { setErro(e.message) }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onFechar}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[88vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">{editando ? (editando.id ? 'Editar pasta' : 'Nova pasta') : 'Pastas liberadas'}</h3>
          <button onClick={onFechar} className="p-1 rounded hover:bg-slate-100" aria-label="Fechar"><X className="h-4 w-4 text-slate-500" /></button>
        </div>
        <div className="p-4 overflow-y-auto space-y-3">
          {erro && <p className="text-[11px] text-red-600">{erro}</p>}
          {!dados ? <p className="text-[11px] text-slate-400">Carregando...</p> : editando ? (
            <FormPasta valor={editando} onChange={setEditando} grupos={dados.grupos} />
          ) : (
            <>
              <p className="text-[11px] text-slate-500">O que cada pessoa pode fazer (abrir subpastas, baixar, inserir, substituir, renomear, excluir) é liberado no Grupo de Acessos, no menu Pasta SharePoint. Aqui você escolhe quais pastas aparecem e para quais grupos.</p>
              <table className="w-full text-[11px] border border-slate-200 rounded">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide">
                  <tr><th className="text-left px-3 py-2 font-semibold">Nome</th><th className="text-left px-3 py-2 font-semibold">Pasta no SharePoint</th><th className="text-left px-3 py-2 font-semibold">Grupos</th><th className="w-16" /></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!dados.pastas.length && <tr><td colSpan={4} className="px-3 py-3 text-slate-400">Nenhuma pasta cadastrada.</td></tr>}
                  {dados.pastas.map(p => (
                    <tr key={p.id} className={p.ativo ? '' : 'opacity-50'}>
                      <td className="px-3 py-2 font-semibold text-slate-800">{p.nome}{!p.ativo && ' (inativa)'}</td>
                      <td className="px-3 py-2 text-slate-500 break-all">{p.caminho}</td>
                      <td className="px-3 py-2 text-slate-600">{nomeGrupos(p.grupos_ids)}</td>
                      <td className="px-2 py-2 whitespace-nowrap text-right">
                        <IconeAcao icon={Pencil} titulo="Editar" onClick={() => setEditando({ ...p })} />
                        <IconeAcao icon={Trash2} titulo="Tirar da tela" onClick={() => remover(p)} perigo />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
        <div className="flex justify-end gap-2 px-4 py-3 bg-slate-50 border-t border-slate-100 rounded-b-xl">
          {editando ? (
            <>
              <Botao onClick={() => setEditando(null)} className="text-slate-600 hover:bg-slate-200/60">Voltar</Botao>
              <Botao onClick={salvar} disabled={salvando || !editando.caminho || !editando.nome?.trim()} className="text-white bg-blue-600 hover:bg-blue-700">{salvando ? 'Salvando...' : 'Salvar'}</Botao>
            </>
          ) : (
            <Botao icon={Plus} onClick={() => setEditando({ nome: '', caminho: '', grupos_ids: [], ativo: true })} className="text-white bg-blue-600 hover:bg-blue-700">Nova pasta</Botao>
          )}
        </div>
      </div>
    </div>
  )
}

function FormPasta({ valor, onChange, grupos }) {
  const [navegando, setNavegando] = useState(!valor.caminho)
  const [atual, setAtual] = useState(valor.caminho ? valor.caminho.split('/').slice(0, -1).join('/') : '')
  const [pastas, setPastas] = useState(null)
  const [erro, setErro] = useState(null)
  useEffect(() => {
    if (!navegando) return
    setPastas(null); setErro(null)
    api(`/config/navegar?${qs({ caminho: atual })}`).then(d => setPastas(d.itens)).catch(e => { setErro(e.message); setPastas([]) })
  }, [atual, navegando])
  const partes = atual ? atual.split('/').filter(Boolean) : []
  const escolher = (caminho) => {
    onChange({ ...valor, caminho, nome: valor.nome || caminho.split('/').pop() })
    setNavegando(false)
  }
  const inp = 'w-full text-xs p-2 border border-slate-200 rounded-md font-medium text-slate-800 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500'
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Pasta no SharePoint *</label>
        {!navegando ? (
          <div className="flex items-center gap-2">
            <div className="flex-1 text-xs p-2 border border-slate-200 rounded-md bg-slate-50 text-slate-700 break-all">{valor.caminho}</div>
            <Botao icon={FolderOpen} onClick={() => setNavegando(true)} className="text-blue-700 hover:bg-blue-50">Trocar</Botao>
          </div>
        ) : (
          <div className="border border-slate-200 rounded-md">
            <div className="flex flex-wrap items-center gap-1 px-3 py-2 border-b border-slate-100 text-[11px]">
              <button onClick={() => setAtual('')} className="font-semibold text-blue-700 hover:underline">Banco de Dados</button>
              {partes.map((p, i) => (
                <React.Fragment key={i}>
                  <ChevronRight className="h-3 w-3 text-slate-300" />
                  <button onClick={() => setAtual('/' + partes.slice(0, i + 1).join('/'))} className="text-blue-700 hover:underline">{p}</button>
                </React.Fragment>
              ))}
              {atual && <Botao icon={CheckCircle2} onClick={() => escolher(atual)} className="ml-auto text-white bg-emerald-600 hover:bg-emerald-700">Escolher esta pasta</Botao>}
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
              {erro && <p className="px-3 py-2 text-[11px] text-red-600">{erro}</p>}
              {pastas == null && <p className="px-3 py-2 text-[11px] text-slate-400">Carregando...</p>}
              {pastas?.length === 0 && !erro && <p className="px-3 py-2 text-[11px] text-slate-400">Sem subpastas.</p>}
              {(pastas || []).map(p => (
                <button key={p.nome} onClick={() => setAtual(`${atual}/${p.nome}`)} className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] text-left hover:bg-blue-50">
                  <Folder className="h-3.5 w-3.5 text-amber-500" /><span className="flex-1">{p.nome}</span>
                  <ChevronRight className="h-3 w-3 text-slate-300" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="space-y-1.5">
        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Nome na tela *</label>
        <input value={valor.nome} onChange={e => onChange({ ...valor, nome: e.target.value })} className={inp} placeholder="Ex.: Dattos — ISS" />
      </div>
      <div className="space-y-1.5">
        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">Grupos que veem esta pasta</label>
        <MultiSearchCombobox compacto value={valor.grupos_ids || []} onChange={ids => onChange({ ...valor, grupos_ids: ids })} opcoes={grupos}
          placeholder="Todos os grupos com o menu" searchPlaceholder="Buscar grupo..." notFoundLabel="Nenhum grupo encontrado"
          getLabel={g => g.nome} getSearchText={g => g.nome || ''} resumo={sel => sel.map(g => g.nome).join(', ')} />
        <p className="text-[10px] text-slate-400">Vazio = todos os grupos que têm o menu Pasta SharePoint. Administradores veem todas.</p>
      </div>
      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
        <input type="checkbox" checked={valor.ativo !== false} onChange={e => onChange({ ...valor, ativo: e.target.checked })} className="w-4 h-4" /> Ativa
      </label>
    </div>
  )
}
