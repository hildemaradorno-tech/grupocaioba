// Governança › Pasta SharePoint (10/12/2026).
// O usuário envia, substitui, renomeia, baixa e exclui arquivos de pastas do SharePoint sem entrar no SharePoint.
// Quem pode cada coisa = ações do menu governanca/arquivos-sharepoint no Grupo de Acessos (navegar = abrir subpastas,
// baixar, inserir, substituir, editar = renomear, excluir, configurar_pastas). Sem ação: só vê a lista da pasta liberada. As pastas que aparecem (e para quais grupos) ficam na engrenagem.
// Tudo passa pelo backend (/api/sharepoint-arquivos), que confere as permissões de novo e registra cada ação.
import React, { useEffect, useRef, useState } from 'react'
import {
  Folder, FolderPlus, FolderX, FolderInput, FileText, ChevronRight, RefreshCw, Upload, Download, Replace, Pencil, Trash2, Settings, Loader2, X, Plus,
  History, FolderOpen, ArrowLeft, AlertTriangle, CheckCircle2,
} from 'lucide-react'
import { confirmar, solicitarTexto } from '../../components/AvisoGlobal'
import { MultiSearchCombobox } from '../../components/SearchCombobox'
import { useAuth } from '../../context/AuthContext'
import logoSharepoint from '../../assets/logo-sharepoint.webp'

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
const LIMITE_MB = 14
// Seletor "Todas as pastas" (10/12/2026): mostra as pastas liberadas como pastas da lista; clicar abre a pasta
const TODAS = 'todas'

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
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const diaLocal = (deslocamento) => { const d = new Date(); d.setDate(d.getDate() + deslocamento); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const dataHora = (iso) => iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'
const extensao = (n) => (String(n).match(/\.[^.]+$/) || [''])[0].toLowerCase()
const ROTULO_ACAO = { inserir: 'Inseriu', substituir: 'Substituiu', renomear: 'Renomeou', excluir: 'Excluiu', criar_pasta: 'Criou pasta', excluir_pasta: 'Excluiu pasta', mover: 'Moveu', liberar_pasta: 'Liberou pasta', alterar_pasta: 'Modificou liberação', remover_pasta: 'Removeu liberação' }
const COR_ACAO = { criar_pasta: 'bg-emerald-100 text-emerald-700', excluir_pasta: 'bg-red-100 text-red-700', mover: 'bg-violet-100 text-violet-700', inserir: 'bg-emerald-100 text-emerald-700', substituir: 'bg-blue-100 text-blue-700', renomear: 'bg-amber-100 text-amber-700', excluir: 'bg-red-100 text-red-700', liberar_pasta: 'bg-slate-200 text-slate-700', alterar_pasta: 'bg-slate-200 text-slate-700', remover_pasta: 'bg-slate-200 text-slate-700' }
const ACAO_CONFIG = new Set(['liberar_pasta', 'alterar_pasta', 'remover_pasta'])
// Histórico garantido (10/12/2026): gravado antes da ação; depois vira Concluído ou Falhou
function Situacao({ l }) {
  if (l.status === 'falhou') return <span title={l.erro || ''} className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-100 text-red-700 cursor-help">Falhou</span>
  if (l.status === 'iniciado') return <span title="A ação começou, mas o portal não recebeu a confirmação do SharePoint. Confira o arquivo na pasta." className="inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-700 cursor-help">Sem confirmação</span>
  return <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 text-emerald-700">Concluído</span>
}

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
  const { emailEfetivo } = useAuth() // muda ao entrar/sair do Visualizar como
  const [inicio, setInicio] = useState(null) // { pastas, pode }
  const [erro, setErro] = useState(null)
  const [pastaId, setPastaId] = useState('')
  const [grupoVer, setGrupoVer] = useState('') // administrador: '' = SharePoint inteiro; id = pastas que o grupo vê
  const [sub, setSub] = useState('') // subpasta dentro da pasta cadastrada, ex.: "2026/Dezembro"
  const [itens, setItens] = useState(null)
  const [carregando, setCarregando] = useState(false)
  const [historicoAberto, setHistoricoAberto] = useState(false)
  const [menuEngrenagem, setMenuEngrenagem] = useState(false)
  const [movendo, setMovendo] = useState(null) // itens que estão sendo movidos (lista)
  // Seleção em lote (10/12/2026): marcar um, vários ou todos para Baixar, Mover ou Excluir
  const [selecionados, setSelecionados] = useState(() => new Set())
  const [emLote, setEmLote] = useState(null) // texto do andamento ("Excluindo 2 de 5...")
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
      // Administrador: "Todas as pastas" = a biblioteca inteira do SharePoint (id raiz), já é o padrão
      const raiz = d.pastas.some(p => p.id === 'raiz')
      setPastaId(atual => ((atual === TODAS && d.pastas.length > 1 && !raiz) || d.pastas.some(p => p.id === atual) ? atual : raiz ? 'raiz' : d.pastas.length > 1 ? TODAS : d.pastas[0]?.id || ''))
    } catch (e) { setErro(e.message) }
  }
  // Recarrega tudo ao entrar/sair do Visualizar como (10/12/2026): pastas, permissões e a pasta aberta voltam ao padrão
  useEffect(() => {
    setInicio(null); setItens(null); setSub(''); setEnvios([]); setErro(null); setPastaId(''); setGrupoVer('')
    setConfigAberta(false); setHistoricoAberto(false); setMovendo(null)
    memoria.current = new Map() // outro usuário (Visualizar como) não aproveita a lista de quem estava antes
    carregarInicio()
  }, [emailEfetivo]) // eslint-disable-line react-hooks/exhaustive-deps

  // Só vale a resposta do último pedido (10/12/2026): ao trocar de pasta rápido, uma resposta atrasada da pasta
  // anterior chegava depois e mostrava o conteúdo errado — clicar numa subpasta dela dava 404.
  const pedidoLista = useRef(0)
  // Pastas já abertas ficam na memória da tela (10/12/2026): ao voltar, aparecem na hora e são atualizadas
  // em seguida com o SharePoint (o ícone do Atualizar gira enquanto isso)
  const memoria = useRef(new Map())
  const listar = async () => {
    const n = ++pedidoLista.current
    if (!pastaId) { setItens(null); return }
    if (pastaId === TODAS) {
      const ids = grupoVer ? new Set(inicio?.grupos?.find(g => g.id === grupoVer)?.pastas || []) : null
      setCarregando(false)
      setItens((inicio?.pastas || []).filter(p => p.id !== 'raiz' && (!ids || ids.has(p.id))).map(p => ({ nome: p.nome, pasta: true, raizId: p.id }))); return
    }
    const chave = `${pastaId}|${sub}`
    setCarregando(true); setErro(null); setItens(memoria.current.get(chave) || null)
    try {
      const d = await api(`/listar?${qs({ pasta_id: pastaId, sub })}`)
      memoria.current.set(chave, d.itens)
      if (n === pedidoLista.current) setItens(d.itens)
    } catch (e) {
      memoria.current.delete(chave)
      if (n === pedidoLista.current) { setErro(e.message); setItens([]) }
    } finally { if (n === pedidoLista.current) setCarregando(false) }
  }
  useEffect(() => { listar() }, [pastaId, sub, inicio, grupoVer]) // eslint-disable-line react-hooks/exhaustive-deps
  // Ao trocar de pasta a seleção zera; ao recarregar a lista, só ficam marcados os itens que ainda existem
  useEffect(() => { setSelecionados(new Set()) }, [pastaId, sub, emailEfetivo])
  useEffect(() => { setSelecionados(s => { const nomes = new Set((itens || []).map(i => i.nome)); return new Set([...s].filter(n => nomes.has(n))) }) }, [itens])

  const pode = inicio?.pode || {}
  const pasta = inicio?.pastas.find(p => p.id === pastaId)
  // Coluna Ações só quando há algum botão (10/12/2026): arquivo = baixar/substituir/renomear/excluir; pasta = abrir
  const emTodas = pastaId === TODAS
  // "Todas as pastas" virtual só para quem não é administrador (o administrador já tem a biblioteca inteira)
  const ehAdmin = (inicio?.pastas || []).some(p => p.id === 'raiz')
  const multiplas = !ehAdmin && (inicio?.pastas || []).length > 1
  // "Todas as pastas" na trilha: administrador volta ao SharePoint inteiro (ou às pastas do grupo escolhido)
  const irParaTodas = () => { setPastaId(ehAdmin && !grupoVer ? 'raiz' : TODAS); setSub('') }
  const naRaizDeTodas = emTodas || (ehAdmin && !grupoVer && pastaId === 'raiz' && !sub)
  const temPasta = itens?.some(i => i.pasta)
  const colAcoes = emTodas || !!(pode.baixar || pode.substituir || pode.editar || pode.excluir || pode.mover || (temPasta && (pode.navegar || pode.excluir_pasta)))
  const partesSub = sub ? sub.split('/') : []
  const entrar = (nome) => setSub(s => (s ? `${s}/${nome}` : nome))
  const abrirItem = (it) => { if (it.raizId) { setPastaId(it.raizId); setSub('') } else entrar(it.nome) }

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
  const criarPasta = async () => {
    const nome = (await solicitarTexto('Nome da nova pasta:'))?.trim()
    if (!nome) return
    try { await api('/criar-pasta', { corpo: { pasta_id: pastaId, sub, nome } }); listar() } catch (e) { setErro(e.message) }
  }
  const excluirPasta = async (item) => {
    if (item.filhos > 0) { setErro(`A pasta "${item.nome}" não está vazia (${item.filhos} item(ns)). Esvazie a pasta antes de excluir.`); return }
    if (!(await confirmar(`Excluir a pasta "${item.nome}"?\nEla vai para a lixeira do SharePoint (dá para recuperar por lá).`))) return
    try { await api('/excluir-pasta', { corpo: { pasta_id: pastaId, sub, nome: item.nome } }); listar() } catch (e) { setErro(e.message) }
  }
  const baixarUm = async (item) => {
    const r = await fetch(`${BACKEND_URL}/api/sharepoint-arquivos/baixar?${qs({ pasta_id: pastaId, sub, nome: item.nome })}`)
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Erro ${r.status}`)
    const url = URL.createObjectURL(await r.blob())
    const a = document.createElement('a'); a.href = url; a.download = item.nome; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  const baixar = async (item) => { try { await baixarUm(item) } catch (e) { setErro(e.message) } }

  // ── Em lote ──
  const marcados = (itens || []).filter(i => selecionados.has(i.nome))
  const marcadosArq = marcados.filter(i => !i.pasta)
  const marcadosPasta = marcados.filter(i => i.pasta)
  // Caixinha só nos itens que têm alguma ação em lote para o usuário
  const selecionavel = (it) => !it.raizId && (it.pasta ? (pode.mover || pode.excluir_pasta) : (pode.baixar || pode.mover || pode.excluir))
  const colSelecao = !emTodas && (itens || []).some(selecionavel)
  const todosSelecionaveis = (itens || []).filter(selecionavel)
  const todosMarcados = todosSelecionaveis.length > 0 && todosSelecionaveis.every(i => selecionados.has(i.nome))
  const alternar = (nome) => setSelecionados(s => { const n = new Set(s); n.has(nome) ? n.delete(nome) : n.add(nome); return n })
  const alternarTodos = () => setSelecionados(todosMarcados ? new Set() : new Set(todosSelecionaveis.map(i => i.nome)))
  const falhasLote = (falhas) => falhas.length ? setErro(`Não foi possível em ${falhas.length} item(ns): ${falhas.map(f => `"${f.nome}" (${f.msg})`).join('; ')}`) : null

  const baixarLote = async () => {
    const lista = marcadosArq
    const falhas = []
    for (let i = 0; i < lista.length; i++) {
      setEmLote(`Baixando ${i + 1} de ${lista.length}...`)
      try { await baixarUm(lista[i]); await new Promise(r => setTimeout(r, 400)) } catch (e) { falhas.push({ nome: lista[i].nome, msg: e.message }) }
    }
    setEmLote(null); falhasLote(falhas)
  }
  const excluirLote = async () => {
    const arqs = pode.excluir ? marcadosArq : []
    const pastas = pode.excluir_pasta ? marcadosPasta : []
    const cheias = pastas.filter(p => p.filhos > 0)
    const vazias = pastas.filter(p => !(p.filhos > 0))
    const lista = [...arqs, ...vazias]
    if (!lista.length) { setErro(cheias.length ? 'As pastas marcadas não estão vazias. Só é possível excluir pasta vazia.' : 'Nenhum item marcado pode ser excluído com a sua permissão.'); return }
    const avisoCheias = cheias.length ? `\n\n${cheias.length} pasta(s) não vazia(s) ficam de fora: ${cheias.map(p => p.nome).join(', ')}.` : ''
    if (!(await confirmar(`Excluir ${lista.length} item(ns) marcado(s)?\nEles vão para a lixeira do SharePoint (dá para recuperar por lá).${avisoCheias}`))) return
    const falhas = []
    for (let i = 0; i < lista.length; i++) {
      const it = lista[i]
      setEmLote(`Excluindo ${i + 1} de ${lista.length}...`)
      try { await api(it.pasta ? '/excluir-pasta' : '/excluir', { corpo: { pasta_id: pastaId, sub, nome: it.nome } }) } catch (e) { falhas.push({ nome: it.nome, msg: e.message }) }
    }
    setEmLote(null); falhasLote(falhas); listar()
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
        {/* Atualizar + engrenagem (Histórico e Configurar pastas), 10/12/2026 */}
        <div className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={() => { carregarInicio(); listar() }} disabled={carregando} 
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${carregando ? "animate-spin" : ""}`} />Atualizar</button>
          <div className="relative">
            <button type="button" onClick={() => setMenuEngrenagem(v => !v)} title="Opções" aria-label="Opções"
              className="p-2 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100"><Settings className="h-4 w-4" /></button>
            {menuEngrenagem && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenuEngrenagem(false)} />
                <div className="absolute right-0 top-full mt-1 z-40 w-56 bg-white border border-slate-200 rounded-lg shadow-lg py-1 text-[11px]">
                  <button type="button" onClick={() => { setMenuEngrenagem(false); setHistoricoAberto(true) }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-left text-slate-700 hover:bg-blue-50"><History className="h-3.5 w-3.5" /> Histórico</button>
                  {pode.configurar && (
                    <button type="button" onClick={() => { setMenuEngrenagem(false); setConfigAberta(true) }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-left text-slate-700 hover:bg-blue-50"><FolderOpen className="h-3.5 w-3.5" /> Configurar pastas</button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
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
          {/* Sem seletor de pasta (10/12/2026): clicar na pasta já entra. Administrador escolhe ver as pastas de um grupo. */}
          {ehAdmin && (inicio?.grupos || []).length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-500">Ver pastas do grupo:</span>
              <select value={grupoVer} onChange={e => { const g = e.target.value; setGrupoVer(g); setPastaId(g ? TODAS : 'raiz'); setSub('') }}
                className="text-xs py-1.5 px-2 border border-slate-200 rounded-md bg-white font-semibold text-slate-800 min-w-[260px]">
                <option value="">Todos (SharePoint inteiro)</option>
                {inicio.grupos.map(g => <option key={g.id} value={g.id}>{g.nome}</option>)}
              </select>
            </div>
          )}

          {(
            <div className={`bg-white border rounded-xl shadow-sm ${arrastando ? 'border-blue-400 ring-2 ring-blue-200' : 'border-slate-200'}`}
              onDragOver={e => { e.preventDefault(); if (pode.inserir && !emTodas) setArrastando(true) }} onDragLeave={() => setArrastando(false)} onDrop={aoSoltar}>
              {/* Migalhas + botões */}
              <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-1 text-[11px] min-w-0 flex-1">
                  {sub && <button onClick={() => setSub(partesSub.slice(0, -1).join('/'))} title="Voltar" className="p-1 rounded hover:bg-slate-100 text-slate-500"><ArrowLeft className="h-3.5 w-3.5" /></button>}
                  {(multiplas || ehAdmin) && (<>
                    <button onClick={irParaTodas} className={naRaizDeTodas ? 'font-semibold text-slate-800' : 'text-blue-700 hover:underline'}>Todas as pastas</button>
                    {!naRaizDeTodas && !(pastaId === 'raiz') && <ChevronRight className="h-3 w-3 text-slate-300" />}
                  </>)}
                  {!emTodas && pastaId !== 'raiz' && <button onClick={() => setSub('')} className="font-semibold text-blue-700 hover:underline">{pasta?.nome || '—'}</button>}
                  {partesSub.map((p, i) => (
                    <React.Fragment key={i}>
                      <ChevronRight className="h-3 w-3 text-slate-300" />
                      <button onClick={() => setSub(partesSub.slice(0, i + 1).join('/'))} className={i === partesSub.length - 1 ? 'font-semibold text-slate-800' : 'text-blue-700 hover:underline'}>{p}</button>
                    </React.Fragment>
                  ))}
                </div>
                {pode.criar_pasta && !emTodas && <Botao icon={FolderPlus} onClick={criarPasta} className="text-blue-700 border border-blue-200 hover:bg-blue-50">Nova pasta</Botao>}
                {pode.inserir && !emTodas && <Botao icon={Upload} onClick={() => inputNovo.current?.click()} className="text-white bg-blue-600 hover:bg-blue-700">Inserir arquivos</Botao>}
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

              {/* Ações em lote: aparece quando há itens marcados */}
              {marcados.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 px-4 py-2 border-b border-blue-100 bg-blue-50/60 text-[11px]">
                  <span className="font-semibold text-blue-800">{marcados.length} selecionado(s)</span>
                  {emLote ? <span className="inline-flex items-center gap-1.5 text-slate-600"><Loader2 className="h-3.5 w-3.5 animate-spin" />{emLote}</span> : (<>
                    {pode.baixar && marcadosArq.length > 0 && <Botao icon={Download} onClick={baixarLote} className="text-blue-700 border border-blue-200 bg-white hover:bg-blue-50">Baixar{marcadosPasta.length ? ` (${marcadosArq.length} arquivo(s))` : ''}</Botao>}
                    {pode.mover && (marcadosArq.length > 0 || marcadosPasta.length > 0) && <Botao icon={FolderInput} onClick={() => setMovendo(marcados)} className="text-blue-700 border border-blue-200 bg-white hover:bg-blue-50">Mover</Botao>}
                    {((pode.excluir && marcadosArq.length > 0) || (pode.excluir_pasta && marcadosPasta.length > 0)) && <Botao icon={Trash2} onClick={excluirLote} className="text-red-700 border border-red-200 bg-white hover:bg-red-50">Excluir</Botao>}
                    <button type="button" onClick={() => setSelecionados(new Set())} className="ml-auto text-slate-500 hover:text-slate-700">Limpar seleção</button>
                  </>)}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-[11px]">
                  <thead className="bg-slate-50 text-[11px] text-slate-500 uppercase tracking-wide">
                    <tr>
                      {colSelecao && <th className="w-8 pl-4 py-2"><input type="checkbox" checked={todosMarcados} onChange={alternarTodos} title="Selecionar todos" aria-label="Selecionar todos" className="align-middle" /></th>}
                      <th className="text-left px-4 py-2 font-semibold">Nome</th>
                      <th className="text-right px-3 py-2 font-semibold">Tamanho</th>
                      <th className="text-left px-3 py-2 font-semibold">Modificado em</th>
                      <th className="text-left px-3 py-2 font-semibold">Modificado por</th>
                      {colAcoes && <th className="text-right px-4 py-2 font-semibold">Ações</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {carregando && itens == null && <tr><td colSpan={6} className="px-4 py-4 text-slate-400"><Loader2 className="inline h-3.5 w-3.5 animate-spin mr-1" />Carregando...</td></tr>}
                    {itens?.length === 0 && !carregando && <tr><td colSpan={6} className="px-4 py-4 text-slate-400">Pasta vazia.{pode.inserir ? ' Arraste arquivos para cá ou use Inserir arquivos.' : ''}</td></tr>}
                    {(itens || []).map(it => (
                      <tr key={it.nome} className={selecionados.has(it.nome) ? 'bg-blue-50/60' : 'hover:bg-slate-50/70'}>
                        {colSelecao && <td className="w-8 pl-4 py-2">{selecionavel(it) && <input type="checkbox" checked={selecionados.has(it.nome)} onChange={() => alternar(it.nome)} aria-label={`Selecionar ${it.nome}`} className="align-middle" />}</td>}
                        <td className="px-4 py-2">
                          {it.pasta && (pode.navegar || it.raizId)
                            ? <button onClick={() => abrirItem(it)} className="inline-flex items-center gap-2 font-semibold text-slate-800 hover:text-blue-700"><Folder className="h-4 w-4 text-amber-500" />{it.nome}</button>
                            : <span className="inline-flex items-center gap-2 text-slate-700">{it.pasta ? <Folder className="h-4 w-4 text-amber-500" /> : <FileText className="h-4 w-4 text-slate-400" />}{it.nome}</span>}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-500">{it.pasta ? (it.filhos != null ? `${it.filhos} itens` : '') : tam(it.tamanho)}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-500">{dataHora(it.alterado_em)}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-slate-500">{it.alterado_por || '—'}</td>
                        {colAcoes && <td className="px-4 py-2">
                          {it.pasta ? (
                            <div className="flex justify-end gap-0.5">
                              {(pode.navegar || it.raizId) && <IconeAcao icon={FolderOpen} titulo="Abrir pasta" onClick={() => abrirItem(it)} />}
                              {pode.mover && !it.raizId && <IconeAcao icon={FolderInput} titulo="Mover para outra pasta" onClick={() => setMovendo([it])} />}
                              {pode.excluir_pasta && !it.raizId && <IconeAcao icon={FolderX} titulo={it.filhos > 0 ? 'Só é possível excluir pasta vazia' : 'Excluir pasta (vai para a lixeira do SharePoint)'} onClick={() => excluirPasta(it)} perigo />}
                            </div>
                          ) : (
                            <div className="flex justify-end gap-0.5">
                              {pode.baixar && <IconeAcao icon={Download} titulo="Baixar" onClick={() => baixar(it)} />}
                              {pode.substituir && <IconeAcao icon={Replace} titulo="Substituir por outro arquivo" onClick={() => escolherSubstituto(it)} />}
                              {pode.editar && <IconeAcao icon={Pencil} titulo="Renomear" onClick={() => renomear(it)} />}
                              {pode.mover && <IconeAcao icon={FolderInput} titulo="Mover para outra pasta" onClick={() => setMovendo([it])} />}
                              {pode.excluir && <IconeAcao icon={Trash2} titulo="Excluir (vai para a lixeira do SharePoint)" onClick={() => excluir(it)} perigo />}
                            </div>
                          )}
                        </td>}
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

      {movendo && <ModalMover itens={movendo} pastaId={pastaId} pasta={pasta} sub={sub}
        onFechar={() => setMovendo(null)} onMovido={(falhas) => { setMovendo(null); falhasLote(falhas || []); listar() }} />}
      {historicoAberto && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => setHistoricoAberto(false)}>
          <div className="bg-white rounded-xl shadow-xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">Histórico — {pasta?.nome || 'Pasta SharePoint'}</h3>
              <button onClick={() => setHistoricoAberto(false)} className="p-1 rounded hover:bg-slate-100" aria-label="Fechar"><X className="h-4 w-4 text-slate-500" /></button>
            </div>
            <div className="overflow-y-auto"><Historico pastaId={emTodas ? '' : pastaId} pastas={inicio?.pastas || []} /></div>
          </div>
        </div>
      )}
      {configAberta && <ConfigPastas onFechar={() => { setConfigAberta(false); carregarInicio() }} />}
    </div>
  )
}

// Mover: escolhe a pasta de destino dentro da pasta liberada (nunca sai dela)
// Em lote (10/12/2026): recebe a lista de itens marcados; move um por um (cada um fica no Histórico)
function ModalMover({ itens, pastaId, pasta, sub, onFechar, onMovido }) {
  const [atual, setAtual] = useState('') // destino relativo à pasta liberada
  const [pastas, setPastas] = useState(null)
  const [erro, setErro] = useState(null)
  const [salvando, setSalvando] = useState(null) // texto do andamento
  useEffect(() => {
    setPastas(null); setErro(null)
    api(`/destinos?${qs({ pasta_id: pastaId, sub: atual })}`).then(d => setPastas(d.itens)).catch(e => { setErro(e.message); setPastas([]) })
  }, [atual, pastaId])
  const origens = itens.filter(i => i.pasta).map(i => (sub ? `${sub}/${i.nome}` : i.nome))
  const proibida = (c) => origens.some(o => c === o || c.startsWith(o + '/')) // pasta para dentro dela mesma
  const partes = atual ? atual.split('/') : []
  const mesmaPasta = atual === sub
  const mover = async () => {
    setErro(null)
    const falhas = []
    for (let i = 0; i < itens.length; i++) {
      setSalvando(itens.length > 1 ? `Movendo ${i + 1} de ${itens.length}...` : 'Movendo...')
      try { await api('/mover', { corpo: { pasta_id: pastaId, sub, nome: itens[i].nome, destino: atual } }) } catch (e) { falhas.push({ nome: itens[i].nome, msg: e.message }) }
    }
    setSalvando(null)
    if (itens.length === 1 && falhas.length) { setErro(falhas[0].msg); return }
    onMovido(falhas)
  }
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onFechar}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900 truncate">{itens.length === 1 ? `Mover "${itens[0].nome}"` : `Mover ${itens.length} itens`}</h3>
          <button onClick={onFechar} className="p-1 rounded hover:bg-slate-100" aria-label="Fechar"><X className="h-4 w-4 text-slate-500" /></button>
        </div>
        <div className="flex flex-wrap items-center gap-1 px-4 py-2 border-b border-slate-100 text-[11px]">
          <span className="text-slate-500 mr-1">Para:</span>
          <button onClick={() => setAtual('')} className="font-semibold text-blue-700 hover:underline">{pasta?.nome}</button>
          {partes.map((p, i) => (
            <React.Fragment key={i}>
              <ChevronRight className="h-3 w-3 text-slate-300" />
              <button onClick={() => setAtual(partes.slice(0, i + 1).join('/'))} className="text-blue-700 hover:underline">{p}</button>
            </React.Fragment>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 min-h-[160px]">
          {pastas == null && <p className="px-4 py-2 text-[11px] text-slate-400">Carregando...</p>}
          {pastas?.length === 0 && <p className="px-4 py-2 text-[11px] text-slate-400">Sem subpastas aqui.</p>}
          {(pastas || []).map(p => {
            const c = atual ? `${atual}/${p.nome}` : p.nome
            const bloq = proibida(c)
            return (
              <button key={p.nome} disabled={bloq} onClick={() => setAtual(c)} title={bloq ? 'Não dá para mover uma pasta para dentro dela mesma' : ''}
                className="w-full flex items-center gap-2 px-4 py-1.5 text-[11px] text-left hover:bg-blue-50 disabled:opacity-40 disabled:hover:bg-transparent">
                <Folder className="h-3.5 w-3.5 text-amber-500" /><span className="flex-1">{p.nome}</span><ChevronRight className="h-3 w-3 text-slate-300" />
              </button>
            )
          })}
        </div>
        {erro && <p className="px-4 py-2 text-[11px] text-red-600">{erro}</p>}
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-slate-50 border-t border-slate-100 rounded-b-xl">
          <span className="text-[10px] text-slate-400">{mesmaPasta ? (itens.length > 1 ? 'Os itens já estão nesta pasta.' : 'O item já está nesta pasta.') : 'Abra a pasta de destino e clique em Mover para cá.'}</span>
          <div className="flex gap-2">
            <Botao onClick={onFechar} disabled={!!salvando} className="text-slate-600 hover:bg-slate-200/60">Cancelar</Botao>
            <Botao icon={FolderInput} onClick={mover} disabled={!!salvando || mesmaPasta || proibida(atual)} className="text-white bg-blue-600 hover:bg-blue-700">{salvando || 'Mover para cá'}</Botao>
          </div>
        </div>
      </div>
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
  // Filtros (10/12/2026): período (padrão: últimos 30 dias) + uma busca só (usuário, ação, arquivo, local, pasta, situação)
  const [de, setDe] = useState(() => diaLocal(-30))
  const [ate, setAte] = useState(() => diaLocal(0))
  const [busca, setBusca] = useState('')
  useEffect(() => {
    setLinhas(null); setErro(null)
    api(`/historico?${qs({ pasta_id: todas ? '' : pastaId, de, ate })}`).then(d => setLinhas(d.linhas)).catch(e => { setErro(e.message); setLinhas([]) })
  }, [pastaId, todas, de, ate])
  const nomePasta = (id) => pastas.find(p => p.id === (id || 'raiz'))?.nome || '—' // sem pasta = Todo o SharePoint (administrador)
  const termos = semAcento(busca).split(/\s+/).filter(Boolean)
  const visiveis = !linhas || !termos.length ? linhas : linhas.filter(l => {
    const situacao = l.status === 'falhou' ? 'falhou' : l.status === 'iniciado' ? 'sem confirmação' : 'concluído'
    const texto = semAcento([l.usuario_nome, l.usuario, ROTULO_ACAO[l.acao] || l.acao, l.arquivo, l.anterior, l.caminho, ACAO_CONFIG.has(l.acao) ? '' : nomePasta(l.pasta_id), situacao, l.erro, dataHora(l.em)].filter(Boolean).join(' '))
    return termos.every(t => texto.includes(t))
  })
  const campo = 'border border-slate-200 rounded-md px-2 py-1 text-[11px] text-slate-700 focus:outline-none focus:ring-1 focus:ring-blue-300'
  return (
    <div className="bg-white">
      <div className="flex flex-wrap items-center gap-3 px-4 py-2.5 border-b border-slate-100 text-[11px]">
        <span className="font-semibold text-slate-700">O que foi feito pelo portal</span>
        <label className="inline-flex items-center gap-1.5 text-slate-600">
          De <input type="date" value={de} max={ate || undefined} onChange={e => setDe(e.target.value)} className={campo} />
        </label>
        <label className="inline-flex items-center gap-1.5 text-slate-600">
          até <input type="date" value={ate} min={de || undefined} onChange={e => setAte(e.target.value)} className={campo} />
        </label>
        <input type="search" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar usuário, ação, arquivo, local..." className={`${campo} w-64`} />        <label className="ml-auto inline-flex items-center gap-1.5 text-slate-600 cursor-pointer">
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
              <th className="text-left px-3 py-2 font-semibold">Situação</th>
              <th className="text-right px-4 py-2 font-semibold">Tamanho</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {linhas == null && <tr><td colSpan={8} className="px-4 py-4 text-slate-400">Carregando...</td></tr>}
            {visiveis?.length === 0 && <tr><td colSpan={8} className="px-4 py-4 text-slate-400">{linhas.length ? 'Nada encontrado com essa busca.' : 'Nada registrado no período.'}</td></tr>}
            {(visiveis || []).map((l, i) => (
              <tr key={i}>
                <td className="px-4 py-2 whitespace-nowrap text-slate-600">{dataHora(l.em)}</td>
                <td className="px-3 py-2 whitespace-nowrap text-slate-600" title={l.usuario}>{l.usuario_nome || l.usuario}</td>
                <td className="px-3 py-2"><span className={`inline-block whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold ${COR_ACAO[l.acao] || 'bg-slate-100'}`}>{ROTULO_ACAO[l.acao] || l.acao}</span></td>
                <td className="px-3 py-2 text-slate-800 font-medium">{l.arquivo}{l.anterior ? <span className="text-slate-400 font-normal"> ({l.acao === 'mover' ? 'veio de' : l.acao === 'alterar_pasta' ? 'antes' : 'era'} {l.anterior})</span> : null}</td>
                {todas && <td className="px-3 py-2 text-slate-600">{ACAO_CONFIG.has(l.acao) ? '—' : nomePasta(l.pasta_id)}</td>}
                <td className="px-3 py-2 text-slate-400 break-all">{l.caminho}</td>
                <td className="px-3 py-2"><Situacao l={l} /></td>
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

  // Uma linha por grupo (10/12/2026): as pastas liberadas para os mesmos grupos ficam juntas e são editadas juntas.
  // No banco continua um cadastro por pasta (sp_pastas_liberadas); salvar atualiza, cria e tira as que mudaram.
  const chaveGrupos = (ids) => [...(ids || [])].sort().join(',')
  const linhas = (() => {
    const m = new Map()
    for (const p of dados?.pastas || []) { const k = chaveGrupos(p.grupos_ids); if (!m.has(k)) m.set(k, []); m.get(k).push(p) }
    return [...m.values()].map(regs => ({ regs: regs.sort((a, b) => a.caminho.localeCompare(b.caminho, 'pt-BR')), grupos_ids: regs[0].grupos_ids || [] }))
      .sort((a, b) => nomeGrupos(a.grupos_ids).localeCompare(nomeGrupos(b.grupos_ids), 'pt-BR'))
  })()
  const editar = (l) => setEditando({ regs: l.regs, caminhos: l.regs.map(p => p.caminho), grupos_ids: l.grupos_ids, ativo: l.regs.every(p => p.ativo) })

  const salvar = async () => {
    setSalvando(true); setErro(null)
    try {
      const regs = editando.regs || []
      const porCaminho = new Map(regs.map(p => [p.caminho, p]))
      const falhas = []
      for (const caminho of editando.caminhos) {
        try { await api('/config/pastas', { corpo: { id: porCaminho.get(caminho)?.id, caminho, grupos_ids: editando.grupos_ids, ativo: editando.ativo } }) }
        catch (e) { falhas.push(`${caminho}: ${e.message}`) }
      }
      for (const p of regs.filter(p => !editando.caminhos.includes(p.caminho))) { // desmarcadas: saem da tela
        try { await api(`/config/pastas/${p.id}`, { metodo: 'DELETE' }) } catch (e) { falhas.push(`${p.caminho}: ${e.message}`) }
      }
      carregar()
      if (falhas.length) setErro(falhas.join('\n'))
      else setEditando(null)
    } finally { setSalvando(false) }
  }
  const remover = async (l) => {
    if (!(await confirmar(`Tirar da tela as ${l.regs.length} pasta(s) liberadas para "${nomeGrupos(l.grupos_ids)}"?\nOs arquivos continuam no SharePoint; só deixam de aparecer aqui.`))) return
    try { for (const p of l.regs) await api(`/config/pastas/${p.id}`, { metodo: 'DELETE' }); carregar() } catch (e) { setErro(e.message); carregar() }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onFechar}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[88vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">{editando ? (editando.regs ? 'Editar pastas do grupo' : 'Liberar pastas') : 'Pastas liberadas'}</h3>
          <button onClick={onFechar} className="p-1 rounded hover:bg-slate-100" aria-label="Fechar"><X className="h-4 w-4 text-slate-500" /></button>
        </div>
        <div className="p-4 overflow-y-auto space-y-3">
          {erro && <p className="text-[11px] text-red-600 whitespace-pre-line">{erro}</p>}
          {!dados ? <p className="text-[11px] text-slate-400">Carregando...</p> : editando ? (
            <FormPasta valor={editando} onChange={setEditando} grupos={dados.grupos} />
          ) : (
            <>
              <p className="text-[11px] text-slate-500">O que cada pessoa pode fazer (abrir subpastas, baixar, inserir, substituir, renomear, excluir) é liberado no Grupo de Acessos, no menu Pasta SharePoint. Aqui você escolhe quais pastas aparecem e para quais grupos.</p>
              <table className="w-full text-[11px] border border-slate-200 rounded">
                <thead className="bg-slate-50 text-slate-500 uppercase tracking-wide">
                  <tr><th className="text-left px-3 py-2 font-semibold">Grupos</th><th className="text-left px-3 py-2 font-semibold">Pastas no SharePoint</th><th className="w-16" /></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {!dados.pastas.length && <tr><td colSpan={4} className="px-3 py-3 text-slate-400">Nenhuma pasta cadastrada.</td></tr>}
                  {linhas.map(l => (
                    <tr key={chaveGrupos(l.grupos_ids)} className="align-top">
                      <td className="px-3 py-2 font-semibold text-slate-800">{nomeGrupos(l.grupos_ids)}</td>
                      <td className="px-3 py-2 text-slate-600">
                        {l.regs.map(p => <div key={p.id} className={`break-all ${p.ativo ? '' : 'opacity-50'}`}>{p.caminho}{!p.ativo && ' (inativa)'}</div>)}
                      </td>
                      <td className="px-2 py-2 whitespace-nowrap text-right">
                        <IconeAcao icon={Pencil} titulo="Editar as pastas deste grupo" onClick={() => editar(l)} />
                        <IconeAcao icon={Trash2} titulo="Tirar da tela as pastas deste grupo" onClick={() => remover(l)} perigo />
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
              <Botao onClick={salvar} disabled={salvando || !editando.caminhos?.length} className="text-white bg-blue-600 hover:bg-blue-700">{salvando ? 'Salvando...' : (editando.caminhos?.length > 1 ? `Salvar ${editando.caminhos.length} pastas` : 'Salvar')}</Botao>
            </>
          ) : (
            <Botao icon={Plus} onClick={() => setEditando({ caminhos: [], grupos_ids: [], ativo: true })} className="text-white bg-blue-600 hover:bg-blue-700">Nova pasta</Botao>
          )}
        </div>
      </div>
    </div>
  )
}

function FormPasta({ valor, onChange, grupos }) {
  const varias = true // marcar uma ou mais pastas, também ao editar (10/12/2026)
  const [navegando, setNavegando] = useState(true)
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
    onChange({ ...valor, caminho, nome: caminho }) // a pasta aparece pelo caminho (10/12/2026)
    setNavegando(false)
  }
  const marcadas = new Set(valor.caminhos || [])
  const marcar = (c) => onChange({ ...valor, caminhos: marcadas.has(c) ? [...marcadas].filter(x => x !== c) : [...marcadas, c].sort() })
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">{varias ? 'Pastas no SharePoint * (marque uma ou mais)' : 'Pasta no SharePoint *'}</label>
        {varias && (marcadas.size ? (
          <div className="flex flex-wrap gap-1.5">
            {[...marcadas].map(c => (
              <span key={c} className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-semibold text-blue-800 break-all">
                {c}<button onClick={() => marcar(c)} className="p-0.5 rounded-full hover:bg-blue-100" aria-label="Tirar"><X className="h-3 w-3" /></button>
              </span>
            ))}
          </div>
        ) : <p className="text-[10px] text-slate-400">Nenhuma pasta marcada. Marque a caixa ao lado de cada pasta; clique no nome para abrir.</p>)}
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
              {atual && (varias
                ? <label className="ml-auto inline-flex items-center gap-1.5 font-semibold text-slate-700 cursor-pointer"><input type="checkbox" checked={marcadas.has(atual)} onChange={() => marcar(atual)} /> Marcar esta pasta</label>
                : <Botao icon={CheckCircle2} onClick={() => escolher(atual)} className="ml-auto text-white bg-emerald-600 hover:bg-emerald-700">Escolher esta pasta</Botao>)}
            </div>
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
              {erro && <p className="px-3 py-2 text-[11px] text-red-600">{erro}</p>}
              {pastas == null && <p className="px-3 py-2 text-[11px] text-slate-400">Carregando...</p>}
              {pastas?.length === 0 && !erro && <p className="px-3 py-2 text-[11px] text-slate-400">Sem subpastas.</p>}
              {(pastas || []).map(p => {
                const c = `${atual}/${p.nome}`
                return (
                  <div key={p.nome} className={`flex items-center gap-2 px-3 py-1.5 text-[11px] hover:bg-blue-50 ${marcadas.has(c) ? 'bg-blue-50/60' : ''}`}>
                    {varias && <input type="checkbox" checked={marcadas.has(c)} onChange={() => marcar(c)} title="Liberar esta pasta" className="shrink-0" />}
                    <button onClick={() => setAtual(c)} className="flex-1 flex items-center gap-2 text-left" title="Abrir">
                      <Folder className="h-3.5 w-3.5 text-amber-500" /><span className="flex-1">{p.nome}</span>
                      <ChevronRight className="h-3 w-3 text-slate-300" />
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
      <div className="space-y-1.5">
        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">{varias ? 'Grupos que veem estas pastas' : 'Grupos que veem esta pasta'}</label>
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
