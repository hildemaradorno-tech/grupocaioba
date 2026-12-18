import React, { useMemo, useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useSessionState } from '../hooks/useSessionState'
import { Trash2, Plus, Edit2, Eye, EyeOff, X, UserCheck, Search, UserPlus, Send, Link2, Settings, MailCheck, MailWarning, AlertTriangle, ArrowUp, ArrowDown, ArrowUpDown } from 'lucide-react'
import { SearchCombobox, MultiSearchCombobox } from '../components/SearchCombobox'
import SeletorDimensaoComissao from '../components/SeletorDimensaoComissao'
import { apiService } from '../services/api'
import { supabase } from '../services/supabaseClient'
import { useAuth } from '../context/AuthContext'
import { confirmar } from '../components/AvisoGlobal'
import { MENUS_EMPRESA } from '../config/menusEmpresa'

// Link de definição/redefinição de senha enviado por e-mail sempre precisa apontar pro
// sistema em produção — nunca pro localhost de quem está logado criando/reenviando o
// convite (window.location.origin varia conforme onde o admin está rodando o sistema).
const URL_PRODUCAO = 'https://portalgestaocaioba.pages.dev'

function traduzirErroSenha(msg = '') {
  if (msg.toLowerCase().includes('different from the old password')) return 'A nova senha deve ser diferente da senha atual.'
  if (msg.toLowerCase().includes('password should be at least')) return 'A senha deve ter no mínimo 6 caracteres.'
  if (msg.toLowerCase().includes('user not found')) return 'Usuário não encontrado no sistema de autenticação.'
  if (msg.toLowerCase().includes('invalid login credentials')) return 'Credenciais inválidas.'
  return null
}

// Menu de ações por linha (engrenagem) — reúne Visualizar/Editar/Excluir/Reenviar e-mail/
// Visualizar como num só botão em vez de vários ícones lado a lado. Mesmo padrão de portal
// (document.body, position fixed) usado no SearchCombobox, pra não ficar cortado pelo
// overflow-x-auto da tabela; alinhado pela direita do botão pra não estourar a borda da tela.
function AcoesMenu({ acoes }) {
  const [aberto, setAberto] = useState(false)
  const [pos, setPos] = useState(null)
  const ref = useRef(null)

  useEffect(() => {
    const fecharSeClicarFora = (e) => {
      if (ref.current && !ref.current.contains(e.target) && !e.target.closest('[data-acoes-menu-panel]')) setAberto(false)
    }
    document.addEventListener('mousedown', fecharSeClicarFora)
    return () => document.removeEventListener('mousedown', fecharSeClicarFora)
  }, [])

  const LARGURA_PAINEL = 224 // w-56
  const ALTURA_ITEM = 37 // px-3 py-2 + ícone/texto text-sm

  const abrir = () => {
    if (!aberto && ref.current) {
      const r = ref.current.getBoundingClientRect()
      const alturaPainel = visiveis.length * ALTURA_ITEM + 8 // + py-1 do painel
      // Alinha pela esquerda do botão (abre pra direita); só alinha pela direita se não couber
      // (coluna de Ações agora fica no início da tabela, perto da borda esquerda da tela).
      const cabeNaDireita = r.left + LARGURA_PAINEL <= window.innerWidth - 8
      // Abre pra baixo por padrão; se não couber (linha perto do fim da tela), abre pra cima.
      const cabeEmbaixo = r.bottom + 4 + alturaPainel <= window.innerHeight - 8
      const top = cabeEmbaixo ? r.bottom + 4 : Math.max(8, r.top - 4 - alturaPainel)
      setPos(cabeNaDireita
        ? { top, left: r.left }
        : { top, right: window.innerWidth - r.right })
    }
    setAberto(v => !v)
  }

  useEffect(() => {
    if (!aberto) return
    const fechar = (e) => {
      if (e.target?.closest?.('[data-acoes-menu-panel]')) return
      setAberto(false)
    }
    window.addEventListener('scroll', fechar, true)
    window.addEventListener('resize', fechar)
    return () => {
      window.removeEventListener('scroll', fechar, true)
      window.removeEventListener('resize', fechar)
    }
  }, [aberto])

  const visiveis = acoes.filter(Boolean)
  if (visiveis.length === 0) return null

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        onClick={abrir}
        title="Ações"
        className="inline-flex items-center justify-center p-1.5 rounded border border-slate-300 text-slate-500 bg-white hover:bg-slate-50 hover:text-slate-700 transition-colors"
      >
        <Settings size={14} />
      </button>
      {aberto && pos && createPortal(
        <div
          data-acoes-menu-panel
          style={{ position: 'fixed', top: pos.top, left: pos.left, right: pos.right }}
          className="z-50 w-56 bg-white border border-slate-200 rounded-md shadow-lg overflow-hidden py-1"
        >
          {visiveis.map((a, i) => (
            <button
              key={i}
              type="button"
              disabled={a.disabled}
              onClick={() => { setAberto(false); a.onClick() }}
              className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-left transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                a.danger ? 'text-red-600 hover:bg-red-50' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {a.icon}
              {a.label}
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  )
}

// Colunas da lista (Ações fica sempre primeiro). Clicar no título ordena de A a Z / Z a A.
const COLUNAS_USUARIOS = [
  { id: 'nome', label: 'Nome' },
  { id: 'empresas', label: 'Empresas' },
  { id: 'grupo', label: 'Grupo de Acesso' },
  { id: 'cargo', label: 'Cargo' },
  { id: 'email', label: 'E-mail' },
  { id: 'ultimo_login', label: 'Último login' },
  { id: 'senha', label: 'Senha' },
]
// Usuário novo: tudo Desabilitado (Projetos, Centro de Resultado e Comissões) até liberar
const ACESSOS_VAZIO = { empresas: new Set(), deptoModo: 'DESABILITADO', deptos: new Set(), crModo: 'DESABILITADO', crs: new Set(),
  comissao: { habilitado: false, setor: { modo: 'TODOS', valores: new Set() }, setorNivel: {}, responsavelEmpresas: null },
  empresasMenu: {} } // Matriz Empresa: { [menu]: [empresa_id] } só dos menus personalizados

// Um comparador só para ordenar a tabela (criar um a cada comparação deixava a tela lenta)
const COLLATOR_TABELA = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })

// Data/hora de acesso com destaque: até 7 dias normal, até 30 dias âmbar, mais de 30 dias vermelho.
function DataAcesso({ valor }) {
  if (!valor) return <span className="text-sm text-slate-300">Nunca</span>
  const d = new Date(valor)
  const dias = Math.floor((Date.now() - d.getTime()) / 86400000)
  const cor = dias > 30 ? 'text-red-600' : dias > 7 ? 'text-amber-600' : 'text-slate-600'
  const quando = dias <= 0 ? 'hoje' : dias === 1 ? 'há 1 dia' : `há ${dias} dias`
  return (
    <span className={`text-sm ${cor}`} title={d.toLocaleString('pt-BR')}>
      {d.toLocaleDateString('pt-BR')} {d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
      <span className="ml-1 text-[11px] text-slate-400">({quando})</span>
    </span>
  )
}

// Aba "Matriz Empresa": linha Padrão (permissoes_empresa_usuario, vale para todas as telas) + empresas por menu;
// clicar numa empresa passa a linha para Personalizado (só as marcadas valem naquele menu).
function MatrizEmpresa({ acessos, setAcessos, carregando, empresas, ehAdmin }) {
  const colunas = useMemo(() => {
    const m = new Map()
    for (const e of empresas) { const k = e.agrupamento_nome || 'Sem agrupamento'; if (!m.has(k)) m.set(k, []); m.get(k).push(e) }
    for (const l of m.values()) l.sort((a, b) => (a.empresa_fantasia || a.nome_empresa || '').localeCompare(b.empresa_fantasia || b.nome_empresa || '', 'pt-BR'))
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
  }, [empresas])
  const mapa = acessos.empresasMenu || {}
  // Filtro rápido de menus (a linha Padrão aparece sempre)
  const [filtroMenus, setFiltroMenus] = useState([])
  const opcoesMenus = useMemo(() => MENUS_EMPRESA.map(m => ({ id: m.chave, label: m.label })), [])
  const menusVisiveis = filtroMenus.length ? MENUS_EMPRESA.filter(m => filtroMenus.includes(m.chave)) : MENUS_EMPRESA
  const setLinha = (chave, lista) => setAcessos(a => {
    const n = { ...(a.empresasMenu || {}) }
    if (lista === null) delete n[chave]; else n[chave] = lista
    return { ...a, empresasMenu: n }
  })
  const alternar = (chave, id) => {
    const atual = mapa[chave] ?? [...acessos.empresas]
    setLinha(chave, atual.includes(id) ? atual.filter(x => x !== id) : [...atual, id])
  }
  if (carregando) return <p className="text-sm text-slate-400 py-6 text-center">Carregando acessos...</p>
  const sigla = (e) => e.sigla_empresa || (e.empresa_fantasia || e.nome_empresa || '').slice(0, 6)
  return (
    <div className="space-y-3">
      {ehAdmin && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2">O grupo deste usuário é Administrador: ele vê todas as empresas em todos os menus, independente do que estiver marcado aqui.</p>}
      <p className="text-[11px] text-slate-500">
        A linha <b>Padrão</b> vale para todas as telas e para os menus em Padrão (em cinza). Nenhuma marcada = o usuário não vê dados de nenhuma empresa.
        Clique numa empresa de um menu para deixá-lo <b>Personalizado</b>: aí valem só as marcadas na linha.
      </p>
      <div className="flex items-center gap-2">
        <div className="w-80">
          <MultiSearchCombobox
            value={filtroMenus}
            onChange={setFiltroMenus}
            placeholder="Filtrar menus (todos)"
            searchPlaceholder="Buscar menu..."
            notFoundLabel="Nenhum menu encontrado."
            opcoes={opcoesMenus}
            getLabel={(o) => o.label}
            getSearchText={(o) => o.label}
          />
        </div>
        {filtroMenus.length > 0 && (
          <button type="button" onClick={() => setFiltroMenus([])} className="text-xs text-slate-500 hover:underline">Limpar filtro</button>
        )}
        <span className="ml-auto text-[11px] text-slate-400">{menusVisiveis.length}/{MENUS_EMPRESA.length} menus</span>
      </div>
      <div className="overflow-x-auto border border-slate-200 rounded-md">
        <table className="text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50">
              <th rowSpan={2} className="sticky left-0 z-10 bg-slate-50 text-left px-2 py-1.5 font-bold text-slate-600 border-b border-r border-slate-200 min-w-[230px]">Menu</th>
              {colunas.map(([ag, lista]) => (
                <th key={ag} colSpan={lista.length} className="px-1 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-500 border-b border-l border-slate-200 text-center whitespace-nowrap">{ag}</th>
              ))}
            </tr>
            <tr className="bg-slate-50">
              {colunas.map(([ag, lista]) => lista.map((e, i) => (
                <th key={e.id} title={e.empresa_fantasia || e.nome_empresa}
                  className={`px-1 py-1 text-[10px] font-semibold text-slate-600 border-b border-slate-200 text-center whitespace-nowrap ${i === 0 ? 'border-l' : ''}`}>{sigla(e)}</th>
              )))}
            </tr>
          </thead>
          <tbody>
            <tr className="bg-blue-50/50">
              <td className="sticky left-0 z-10 bg-blue-50 px-2 py-1.5 border-b-2 border-r border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-900 font-bold whitespace-nowrap">Padrão — todas as telas</span>
                  <span className="flex items-center gap-1.5 text-[10px] whitespace-nowrap">
                    <button type="button" onClick={() => setAcessos(a => ({ ...a, empresas: new Set(empresas.map(e => e.id)) }))} className="text-blue-600 hover:underline">Todas</button>
                    <button type="button" onClick={() => setAcessos(a => ({ ...a, empresas: new Set() }))} className="text-slate-500 hover:underline">Nenhuma</button>
                    <span className="text-slate-400">{acessos.empresas.size}/{empresas.length}</span>
                  </span>
                </div>
              </td>
              {colunas.map(([ag, lista]) => lista.map((e, i) => (
                <td key={e.id} className={`text-center px-1 py-1.5 border-b-2 border-slate-200 ${i === 0 ? 'border-l border-l-slate-200' : ''}`}>
                  <input type="checkbox" checked={acessos.empresas.has(e.id)} title={`Padrão — ${e.empresa_fantasia || e.nome_empresa}`}
                    onChange={() => setAcessos(a => { const n = new Set(a.empresas); if (n.has(e.id)) n.delete(e.id); else n.add(e.id); return { ...a, empresas: n } })}
                    className="w-3.5 h-3.5 rounded cursor-pointer accent-blue-600" />
                </td>
              )))}
            </tr>
            {menusVisiveis.map(m => {
              const personalizado = Array.isArray(mapa[m.chave])
              const marcadas = new Set(personalizado ? mapa[m.chave] : [...acessos.empresas])
              return (
                <tr key={m.chave} className="hover:bg-slate-50/60">
                  <td className="sticky left-0 z-10 bg-white px-2 py-1 border-b border-r border-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-800 font-medium whitespace-nowrap">{m.label}</span>
                      {personalizado ? (
                        <button type="button" onClick={() => setLinha(m.chave, null)} title="Voltar ao Padrão (empresas da linha Padrão)"
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 hover:bg-blue-200 whitespace-nowrap">Personalizado ✕</button>
                      ) : (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 whitespace-nowrap">Padrão</span>
                      )}
                    </div>
                  </td>
                  {colunas.map(([ag, lista]) => lista.map((e, i) => (
                    <td key={e.id} className={`text-center px-1 py-1 border-b border-slate-100 ${i === 0 ? 'border-l border-l-slate-200' : ''}`}>
                      <input type="checkbox" checked={marcadas.has(e.id)} onChange={() => alternar(m.chave, e.id)}
                        title={`${m.label} — ${e.empresa_fantasia || e.nome_empresa}`}
                        className={`w-3.5 h-3.5 rounded cursor-pointer ${personalizado ? 'accent-blue-600' : 'accent-slate-400 opacity-60'}`} />
                    </td>
                  )))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// Aba "Liberar Acessos": Empresas que o usuário vê, Departamentos de Projetos e o acesso a Comissões
function LiberarAcessos({ acessos, setAcessos, carregando, empresas, departamentos, setores, centros = [], ehAdmin }) {
  const alternar = (campo, valor) => setAcessos(a => {
    const n = new Set(a[campo]); if (n.has(valor)) n.delete(valor); else n.add(valor); return { ...a, [campo]: n }
  })
  const Modo = ({ valor, onChange, opcoes }) => (
    <div className="inline-flex rounded-md border border-slate-200 overflow-hidden text-xs font-semibold">
      {opcoes.map(([v, l], i) => (
        <button key={v} type="button" onClick={() => onChange(v)}
          className={`px-2.5 py-1 ${i ? 'border-l border-slate-200' : ''} ${valor === v ? 'bg-blue-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}>{l}</button>
      ))}
    </div>
  )
  if (carregando) return <p className="text-sm text-slate-400 py-6 text-center">Carregando acessos...</p>
  return (
    <div className="space-y-5">
      {ehAdmin && <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-3 py-2">O grupo deste usuário é Administrador: ele vê todos os departamentos, centros e comissões, independente do que estiver marcado aqui.</p>}

      {/* Departamentos */}
      <div>
        <div className="flex items-center justify-between mb-1.5 gap-2 flex-wrap">
          <span className="text-sm font-bold text-slate-800">Acesso por Departamento — Projetos</span>
          <Modo valor={acessos.deptoModo || ''} onChange={v => setAcessos(a => ({ ...a, deptoModo: v }))}
            opcoes={[['TODOS', 'Todos'], ['INDIVIDUAL', 'Individual'], ['DESABILITADO', 'Desabilitado']]} />
        </div>
        <p className="text-[11px] text-slate-400 mb-2">
          Vale só para Gestão de Projetos (projetos, calendário e BI Projetos). Todos = todos os projetos; Individual = só os projetos dos departamentos marcados; Desabilitado = não vê nenhum projeto.
        </p>
        {acessos.deptoModo === 'INDIVIDUAL' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-0.5 max-h-72 overflow-y-auto border border-slate-200 rounded-md p-1.5">
            {departamentos.map(d => (
              <label key={d} className="flex items-center gap-2 px-1 py-1 rounded hover:bg-slate-50 cursor-pointer select-none">
                <input type="checkbox" checked={acessos.deptos.has(d)} onChange={() => alternar('deptos', d)} className="w-3.5 h-3.5 rounded accent-blue-600" />
                <span className="text-sm text-slate-700 truncate">{d}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Centro de Resultado — Contabilidade (DRE, Análise de Resultado e Orçamento) */}
      <div className="border-t border-slate-100 pt-4">
        <div className="flex items-center justify-between mb-1.5 gap-2 flex-wrap">
          <span className="text-sm font-bold text-slate-800">Acesso por Centro de Resultado — Contabilidade</span>
          <div className="flex items-center gap-3">
            {acessos.crModo === 'INDIVIDUAL' && <span className="text-xs text-slate-400">{acessos.crs.size}/{centros.length}</span>}
            <Modo valor={acessos.crModo || 'TODOS'} onChange={v => setAcessos(a => ({ ...a, crModo: v }))}
              opcoes={[['TODOS', 'Todos'], ['INDIVIDUAL', 'Individual'], ['DESABILITADO', 'Desabilitado']]} />
          </div>
        </div>
        <p className="text-[11px] text-slate-400 mb-2">
          Vale para a DRE (Resumo, DRE Gerencial, DRE Orçamentária, Análise de Resultado) e o Orçamento, sempre dentro das empresas da linha Padrão da aba Liberar Empresas. Todos = todos os centros; Individual = só os centros marcados; Desabilitado = não vê nenhum centro.
        </p>
        {acessos.crModo === 'INDIVIDUAL' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-0.5 max-h-72 overflow-y-auto border border-slate-200 rounded-md p-1.5">
            {centros.map(c => (
              <label key={c.id} className="flex items-center gap-2 px-1 py-1 rounded hover:bg-slate-50 cursor-pointer select-none">
                <input type="checkbox" checked={acessos.crs.has(c.id)} onChange={() => alternar('crs', c.id)} className="w-3.5 h-3.5 rounded accent-blue-600" />
                <span className="text-sm text-slate-700 truncate" title={c.descricao}>{c.descricao}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Acesso à Cálculo de Comissões */}
      <div className="border-t border-slate-100 pt-4">
        <div className="flex items-center justify-between mb-1.5 gap-2">
          <span className="text-sm font-bold text-slate-800">Acesso à Cálculo de Comissões</span>
          {/* Todos / Individual (setores) / Desabilitado (não vê nenhum funcionário) — novo usuário vem Desabilitado */}
          <Modo
            valor={!acessos.comissao.habilitado ? 'DESABILITADO' : acessos.comissao.setor.modo}
            onChange={v => setAcessos(a => ({ ...a, comissao: v === 'DESABILITADO'
              ? { ...a.comissao, habilitado: false }
              : { ...a.comissao, habilitado: true, setor: { ...a.comissao.setor, modo: v } } }))}
            opcoes={[['TODOS', 'Todos'], ['INDIVIDUAL', 'Individual'], ['DESABILITADO', 'Desabilitado']]} />
        </div>
        {acessos.comissao.habilitado && (
          <SeletorDimensaoComissao
            semModo
            label="Setor"
            escopo={acessos.comissao.setor}
            opcoes={setores.map(st => ({ valor: st.id, label: st.nome, grupo: st.departamento || 'Sem departamento' }))}
            disabled={false}
            onModoChange={m => setAcessos(a => ({ ...a, comissao: { ...a.comissao, setor: { ...a.comissao.setor, modo: m } } }))}
            onToggleValor={v => setAcessos(a => { const n = new Set(a.comissao.setor.valores); if (n.has(v)) n.delete(v); else n.add(v); return { ...a, comissao: { ...a.comissao, setor: { ...a.comissao.setor, valores: n } } } })}
            onSelecionarTodos={() => setAcessos(a => ({ ...a, comissao: { ...a.comissao, setor: { ...a.comissao.setor, valores: new Set(setores.map(st => st.id)) } } }))}
            onLimpar={() => setAcessos(a => ({ ...a, comissao: { ...a.comissao, setor: { ...a.comissao.setor, valores: new Set() } } }))}
            nivelPorValor={acessos.comissao.setorNivel}
            onNivelChange={(id, nivel) => setAcessos(a => ({ ...a, comissao: { ...a.comissao, setorNivel: { ...a.comissao.setorNivel, [id]: { ...(a.comissao.setorNivel[id] || {}), nivel_acesso: nivel } } } }))}
            onToggleResponsavel={(id) => setAcessos(a => ({ ...a, comissao: { ...a.comissao, setorNivel: { ...a.comissao.setorNivel, [id]: { ...(a.comissao.setorNivel[id] || {}), responsavel: !a.comissao.setorNivel[id]?.responsavel } } } }))}
          />
        )}
        {acessos.comissao.habilitado && Object.values(acessos.comissao.setorNivel || {}).some(v => v?.responsavel) && (() => {
          // Em quais empresas ele é o Responsável (dentre as empresas liberadas acima)
          const liberadas = empresas.filter(e => acessos.empresas.has(e.id))
            .sort((a, b) => (a.empresa_fantasia || a.nome_empresa || '').localeCompare(b.empresa_fantasia || b.nome_empresa || '', 'pt-BR'))
          const lista = acessos.comissao.responsavelEmpresas
          const todas = lista === null
          const setLista = (v) => setAcessos(a => ({ ...a, comissao: { ...a.comissao, responsavelEmpresas: v } }))
          return (
            <div className="mt-2 border border-indigo-100 bg-indigo-50/40 rounded-md p-3">
              <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                <span className="text-xs font-bold text-indigo-800">Responsável pelas comissões nas empresas</span>
                <div className="inline-flex rounded-md border border-slate-200 overflow-hidden text-xs font-semibold">
                  <button type="button" onClick={() => setLista(null)} className={`px-2.5 py-1 ${todas ? 'bg-indigo-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}>Todas as liberadas</button>
                  <button type="button" onClick={() => setLista(todas ? [] : lista)} className={`px-2.5 py-1 border-l border-slate-200 ${!todas ? 'bg-indigo-600 text-white' : 'bg-white text-slate-500 hover:bg-slate-50'}`}>Somente algumas</button>
                </div>
              </div>
              {!todas && (
                liberadas.length === 0
                  ? <p className="text-[11px] text-slate-400">Libere as empresas na linha Padrão da aba Liberar Empresas.</p>
                  : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-0.5">
                      {liberadas.map(e => (
                        <label key={e.id} className="flex items-center gap-2 px-1 py-1 rounded hover:bg-white cursor-pointer select-none">
                          <input type="checkbox" checked={lista.includes(e.id)}
                            onChange={() => setLista(lista.includes(e.id) ? lista.filter(x => x !== e.id) : [...lista, e.id])}
                            className="w-3.5 h-3.5 rounded accent-indigo-600" />
                          <span className="text-sm text-slate-700 truncate">{e.empresa_fantasia || e.nome_empresa}</span>
                        </label>
                      ))}
                    </div>
                  )
              )}
            </div>
          )
        })()}
      </div>
    </div>
  )
}

export default function Usuarios() {
  const { isAdminReal: isAdmin, iniciarVisualizacao, user } = useAuth()
  const [usuarios, setUsuarios] = useState([])
  // e-mails (minúsculos) de login ainda não confirmados no Supabase Auth
  const [naoConfirmados, setNaoConfirmados] = useState(new Set())
  const [ultimoLogin, setUltimoLogin] = useState(new Map()) // e-mail → data do último login (Supabase Auth)
  const [funcionarioPorId, setFuncionarioPorId] = useState(new Map())
  const [empresasTodas, setEmpresasTodas] = useState([]) // empresas de que o usuário faz parte (só informativo)
  const [filtroVinculo, setFiltroVinculo] = useState(null) // null | 'desligados' | 'sem_vinculo'
  const colunasVisiveis = COLUNAS_USUARIOS
  // Ordenação da lista: clicar no título da coluna alterna A→Z / Z→A
  const [ordem, setOrdem] = useState({ col: 'nome', dir: 'asc' })
  const valorOrdem = (u) => {
    switch (ordem.col) {
      case 'nome': return u.nome || ''
      case 'email': return u.email || ''
      case 'grupo': return grupos.find(g => g.id === u.grupo_id)?.nome_grupo || ''
      case 'empresas': return textoEmpresas(u.empresas_vinculo)
      case 'cargo': return cargos.find(c => c.id === u.cargo_id)?.nome_cargo || ''
      case 'ultimo_login': return ultimoLogin.get((u.email || '').toLowerCase()) || ''
      case 'senha': return u.senha_atualizada_em || u.criado_em || ''
      default: return ''
    }
  }
  // Vazios sempre no fim; texto em ordem alfabética (pt-BR), datas em ordem cronológica
  const compararUsuarios = (a, b) => {
    const va = valorOrdem(a), vb = valorOrdem(b)
    if (!va && !vb) return 0
    if (!va) return 1
    if (!vb) return -1
    const r = COLLATOR_TABELA.compare(String(va), String(vb))
    return ordem.dir === 'asc' ? r : -r
  }
  // Funcionário vinculado desligado (data de demissão ou inativo no cadastro de Funcionários)
  const desligamento = (u) => {
    const f = u.funcionario_id ? funcionarioPorId.get(u.funcionario_id) : null
    if (!f) return null
    if (f.data_demissao) return f.data_demissao
    return f.ativo === false ? 'sem data' : null
  }
  const usuariosDesligados = usuarios.filter(u => desligamento(u))
  const usuariosSemVinculo = usuarios.filter(u => !u.funcionario_id && !u.is_pj && !u.is_terceiro && !u.is_diretoria)
  // Seletor de empresas agrupado por Agrupamento (marcar o grupo marca todas as empresas dele)
  const opcoesEmpresas = useMemo(() => [...empresasTodas]
    .sort((a, b) => (a.empresa_fantasia || a.nome_empresa || '').localeCompare(b.empresa_fantasia || b.nome_empresa || '', 'pt-BR'))
    .map(e => ({ id: e.id, nome: e.empresa_fantasia || e.nome_empresa, agrupamento: e.agrupamento_nome || 'Sem agrupamento' })), [empresasTodas])
  const gruposEmpresas = useMemo(() => {
    const m = new Map()
    for (const o of opcoesEmpresas) { if (!m.has(o.agrupamento)) m.set(o.agrupamento, []); m.get(o.agrupamento).push(o.id) }
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([label, ids]) => ({ id: label, label, ids }))
  }, [opcoesEmpresas])
  // Texto da coluna: grupo inteiro aparece pelo nome do grupo; o resto, pelo nome das empresas
  const textoEmpresas = (ids) => {
    const sel = new Set(ids || [])
    if (!sel.size) return ''
    const partes = []
    for (const g of gruposEmpresas) {
      const marcadas = g.ids.filter(id => sel.has(id))
      if (!marcadas.length) continue
      if (marcadas.length === g.ids.length) partes.push(g.label)
      else partes.push(...marcadas.map(id => opcoesEmpresas.find(o => o.id === id)?.nome).filter(Boolean))
    }
    return partes.join(', ')
  }
  const alternarOrdem = (col) => setOrdem(o => (o.col === col ? { col, dir: o.dir === 'asc' ? 'desc' : 'asc' } : { col, dir: 'asc' }))
  // Aba do formulário e liberação de Empresas/Departamentos/Setores do usuário
  const [abaForm, setAbaForm] = useState('dados')
  const [acessos, setAcessos] = useState(ACESSOS_VAZIO)
  const [carregandoAcessos, setCarregandoAcessos] = useState(false)
  const [empresasLista, setEmpresasLista] = useState([])
  const [departamentosLista, setDepartamentosLista] = useState([])
  const [setoresLista, setSetoresLista] = useState([])
  const [centrosLista, setCentrosLista] = useState([])
  const [grupos, setGrupos] = useState([])
  const [cargos, setCargos] = useState([])
  const [funcionarios, setFuncionarios] = useState([])
  // Ordenada uma vez só (antes reordenava a lista toda a cada tecla/clique no formulário — deixava a tela lenta)
  const funcionariosOrdenados = useMemo(() => {
    const col = new Intl.Collator('pt-BR')
    return [...funcionarios].sort((a, b) => col.compare(a.nome_funcionario || '', b.nome_funcionario || ''))
  }, [funcionarios])
  const [showForm, setShowForm] = useSessionState('usr_showform', false)
  const [editingId, setEditingId] = useSessionState('usr_editid', null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [form, setForm] = useState({ nome: '', email: '', senha: '', senhaConfirm: '', grupo_id: '', cargo_id: '', funcionario_id: '', empresas_vinculo: [], is_pj: false, is_terceiro: false, is_diretoria: false })
  const [alterarSenha, setAlterarSenha] = useState(false)
  const [showSenha, setShowSenha] = useState(false)
  const [showSenhaConfirm, setShowSenhaConfirm] = useState(false)
  const [authServiceConfigured, setAuthServiceConfigured] = useState(false)
  const [modalVisualizarAberto, setModalVisualizarAberto] = useState(false)
  const [itemVisualizado, setItemVisualizado] = useState(null)
  const [busca, setBusca] = useState('')
  const [conviteEnviado, setConviteEnviado] = useState(null) // { nome, email }
  const abrirVisualizar = (item) => { setItemVisualizado(item); setModalVisualizarAberto(true) }

  useEffect(() => { loadData() }, [])

  const loadData = async () => {
    setLoading(true)
    setError(null)
    try {
      const [usuariosData, gruposData, cargosData, funcionariosData, authStatus] = await Promise.all([
        apiService.getUsuarios(),
        apiService.getGrupos(),
        apiService.getCargos(),
        apiService.getFuncionarios(),
        apiService.getAuthStatus(),
      ])
      setUsuarios(usuariosData)
      setGrupos(gruposData)
      setCargos(cargosData.filter(c => c.ativo !== false))
      setFuncionarios(funcionariosData.filter(f => f.ativo !== false))
      // Todos (inclusive desligados) — para saber se o funcionário vinculado ao usuário foi desligado
      setFuncionarioPorId(new Map(funcionariosData.map(f => [f.id, f])))
      apiService.getEmpresas().then(e => setEmpresasTodas((e || []).filter(x => x.ativo !== false))).catch(() => {})
      setAuthServiceConfigured(Boolean(authStatus.serviceRoleConfigured))
      carregarConfirmacoes()
      Promise.all([apiService.getEmpresas(), apiService.getDepartamentos(), apiService.getSetores()]).then(([emps, deps, sets]) => {
        setEmpresasLista((emps || []).filter(e => e.ativo !== false))
        const ativos = (deps || []).filter(d => d.ativo !== false)
        setDepartamentosLista([...new Set(ativos.map(d => d.nome_departamento).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR')))
        const nomeDep = new Map((deps || []).map(d => [d.id, d.nome_departamento]))
        setSetoresLista((sets || []).filter(x => x.ativo !== false)
          .map(x => ({ id: x.id, nome: x.nome_setor, departamento: nomeDep.get(x.departamento_id) || '' }))
          .sort((a, b) => a.departamento.localeCompare(b.departamento, 'pt-BR') || a.nome.localeCompare(b.nome, 'pt-BR')))
      }).catch(() => {})
      apiService.getCtbCrVisuais().then(c => setCentrosLista((c || []).filter(x => x.ativo !== false)
        .sort((a, b) => (a.descricao || '').localeCompare(b.descricao || '', 'pt-BR')))).catch(() => {})
    } catch (err) {
      console.error('Erro ao carregar dados', err)
      setError(err.message || String(err))
    } finally {
      setLoading(false)
    }
  }

  const acessosParaSalvar = () => ({
    empresas: [...acessos.empresas], deptoModo: acessos.deptoModo, deptos: [...acessos.deptos],
    crModo: acessos.crModo, crs: [...acessos.crs],
  })

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (alterarSenha && editingId) {
      if (!authServiceConfigured) return alert('A alteração de senha exige SUPABASE_SERVICE_KEY configurada no backend.')
      if (form.senha.length < 6) return alert('A senha deve ter no mínimo 6 caracteres.')
      if (form.senha !== form.senhaConfirm) return alert('As senhas não coincidem.')
    }

    setSaving(true)
    try {
      if (editingId) {
        // E-mail mudou: troca primeiro no login (Auth). Se ficar diferente do cadastro, o perfil não
        // carrega no login e a redefinição de senha não chega.
        const emailAnterior = usuarios.find(u => u.id === editingId)?.email || ''
        if (emailAnterior && emailAnterior.trim().toLowerCase() !== form.email.trim().toLowerCase()) {
          await apiService.updateEmailUsuarioAuth(editingId, form.email)
        }
        await apiService.updateUsuario(editingId, form.nome, form.email, form.grupo_id || null, (form.is_pj || form.is_terceiro || form.is_diretoria) ? null : (form.cargo_id || null), (form.is_pj || form.is_terceiro || form.is_diretoria) ? null : (form.funcionario_id || null))
        await apiService.salvarPjUsuario(form.email, form.is_pj, form.is_terceiro, form.is_diretoria)
        await apiService.salvarEmpresasVinculoUsuario(form.email, form.empresas_vinculo)
        await apiService.salvarAcessosUsuario(editingId, acessosParaSalvar())
        await apiService.setPermissoesComissaoUsuario(editingId, acessos.comissao)
        await apiService.salvarEmpresasMenuUsuario(editingId, acessos.empresasMenu)
        if (alterarSenha && form.senha) {
          if (form.email === user?.email) {
            // Próprio usuário logado: usa a sessão atual, sem precisar do service key
            const { error } = await supabase.auth.updateUser({ password: form.senha })
            if (error) throw error
            await supabase.from('usuarios').update({ senha_atualizada_em: new Date().toISOString() }).eq('id', editingId)
          } else {
            await apiService.updateSenhaUsuario(editingId, form.senha)
          }
        }
        loadData()
        resetForm()
      } else {
        if (!authServiceConfigured) {
          throw new Error('Criação de usuário exige SUPABASE_SERVICE_KEY configurada no backend.')
        }
        const redirectTo = `${URL_PRODUCAO}/redefinir-senha`
        await apiService.createUsuario(form.nome, form.email, form.grupo_id || null, redirectTo, (form.is_pj || form.is_terceiro || form.is_diretoria) ? null : (form.cargo_id || null), (form.is_pj || form.is_terceiro || form.is_diretoria) ? null : (form.funcionario_id || null))
        if (form.is_pj || form.is_terceiro || form.is_diretoria) await apiService.salvarPjUsuario(form.email, form.is_pj, form.is_terceiro, form.is_diretoria)
        if (form.empresas_vinculo.length) await apiService.salvarEmpresasVinculoUsuario(form.email, form.empresas_vinculo)
        const novoId = await apiService.getIdUsuarioPorEmail(form.email)
        if (novoId) {
          await apiService.salvarAcessosUsuario(novoId, acessosParaSalvar())
          await apiService.setPermissoesComissaoUsuario(novoId, acessos.comissao)
          await apiService.salvarEmpresasMenuUsuario(novoId, acessos.empresasMenu)
        }
        setConviteEnviado({ nome: form.nome, email: form.email })
        resetForm()
        loadData()
      }
    } catch (err) {
      console.error('Erro ao salvar usuário', err)
      alert(traduzirErroSenha(err.message) || ('Erro ao salvar usuário: ' + (err.message || String(err))))
    } finally {
      setSaving(false)
    }
  }

  // Com funcionário vinculado, o cargo é sempre o atual do funcionário (cadastro de Funcionários)
  const handleEdit = (usuario) => {
    setForm({ nome: usuario.nome, email: usuario.email, senha: '', senhaConfirm: '', grupo_id: usuario.grupo_id || '', cargo_id: (usuario.funcionario_id && funcionarioPorId.get(usuario.funcionario_id)?.cargo_id) || '', funcionario_id: usuario.funcionario_id || '', empresas_vinculo: usuario.empresas_vinculo || [], is_pj: !!usuario.is_pj, is_terceiro: !!usuario.is_terceiro, is_diretoria: !!usuario.is_diretoria })
    setEditingId(usuario.id)
    setAbaForm('dados')
    setAcessos(ACESSOS_VAZIO)
    setCarregandoAcessos(true)
    Promise.all([apiService.getAcessosUsuario(usuario.id), apiService.getPermissoesComissaoUsuario(usuario.id),
      apiService.getEmpresasMenuUsuario(usuario.id).catch(() => ({}))])
      .then(([a, c, em]) => setAcessos({
        empresasMenu: em,
        empresas: new Set(a.empresas), deptoModo: a.deptoModo, deptos: new Set(a.deptos),
        crModo: a.crModo || 'TODOS', crs: new Set(a.crs || []),
        comissao: { habilitado: c.habilitado, setor: { modo: c.setor.modo, valores: new Set(c.setor.valores) }, setorNivel: c.setorNivel, responsavelEmpresas: c.responsavelEmpresas },
      }))
      .catch(() => {})
      .finally(() => setCarregandoAcessos(false))
    setAlterarSenha(false)
    setShowSenha(false)
    setShowSenhaConfirm(false)
    setShowForm(true)
  }

  const carregarConfirmacoes = () => {
    apiService.getEmailStatusAuth()
      .then(lista => {
        setNaoConfirmados(new Set(lista.filter(x => !x.confirmado).map(x => x.email)))
        setUltimoLogin(new Map(lista.map(x => [x.email, x.ultimo_login || null])))
      })
      .catch(() => { setNaoConfirmados(new Set()); setUltimoLogin(new Map()) })
  }

  const handleConfirmarEmail = async (usuario) => {
    if (!await confirmar(`Confirmar o e-mail de ${usuario.nome} (${usuario.email}) e liberar o acesso?`)) return
    try {
      await apiService.confirmarEmailUsuario(usuario.id)
      carregarConfirmacoes()
      alert('E-mail confirmado. O usuário já pode entrar.')
    } catch (err) {
      alert('Erro ao confirmar e-mail: ' + (err.message || String(err)))
    }
  }

  // Aviso de bloqueio: abre a janela de envio (com cópia para outros usuários cadastrados)
  const [avisoUsuario, setAvisoUsuario] = useState(null)
  const [avisoCc, setAvisoCc] = useState([])
  const [enviandoAviso, setEnviandoAviso] = useState(false)
  const handleAvisoBloqueio = (usuario) => { setAvisoCc([]); setAvisoUsuario(usuario) }
  const confirmarAvisoBloqueio = async () => {
    setEnviandoAviso(true)
    try {
      const r = await apiService.enviarAvisoBloqueio(avisoUsuario.id, avisoCc)
      setUsuarios(prev => prev.map(x => x.id === avisoUsuario.id ? { ...x, aviso_bloqueio_em: r.enviado_em } : x))
      setAvisoUsuario(null)
      alert(`Aviso enviado para ${r.email}${r.cc?.length ? ` (com cópia para ${r.cc.join(', ')})` : ''}.`)
    } catch (err) {
      alert('Erro ao enviar o aviso: ' + (err.message || String(err)))
    } finally {
      setEnviandoAviso(false)
    }
  }

  const handleReenviarConvite = async (usuario) => {
    try {
      await apiService.sendResetPasswordEmail(usuario.email, `${URL_PRODUCAO}/redefinir-senha`)
      setConviteEnviado({ nome: usuario.nome, email: usuario.email, tipo: 'reenvio' })
    } catch (err) {
      alert('Erro ao enviar e-mail: ' + (err.message || String(err)))
    }
  }

  const handleDelete = async (id) => {
    if (!authServiceConfigured) {
      return alert('Excluir usuário exige SUPABASE_SERVICE_KEY configurada no backend.')
    }
    if (await confirmar('Tem certeza que deseja excluir este usuário?')) {
      try {
        await apiService.deleteUsuario(id)
        loadData()
      } catch (err) {
        alert('Erro ao deletar: ' + (err.message || String(err)))
      }
    }
  }

  const resetForm = () => {
    setForm({ nome: '', email: '', senha: '', senhaConfirm: '', grupo_id: '', cargo_id: '', funcionario_id: '', empresas_vinculo: [], is_pj: false, is_terceiro: false, is_diretoria: false })
    setEditingId(null)
    setAbaForm('dados')
    setAcessos(ACESSOS_VAZIO)
    setAlterarSenha(false)
    setShowSenha(false)
    setShowSenhaConfirm(false)
    setShowForm(false)
  }

  if (loading) return <div className="p-6">Carregando...</div>

  if (error) return (
    <div className="p-6">
      <div className="bg-yellow-50 border border-yellow-200 rounded p-6">
        <h2 className="text-lg font-semibold mb-2">Erro ao carregar dados</h2>
        <p className="mb-4 text-sm text-slate-700">{error}</p>
        <button onClick={loadData} className="bg-blue-600 text-white px-4 py-2 rounded-md">Tentar novamente</button>
      </div>
    </div>
  )

  const showSenhaSection = editingId && alterarSenha

  return (
    <div className="p-6">
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Usuários</h1>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar em todas as colunas..."
              value={busca}
              onChange={e => setBusca(e.target.value)}
              className="pl-8 pr-8 py-2 text-sm border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 w-64"
            />
            {busca && (
              <button onClick={() => setBusca('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            onClick={() => { if (showForm && !editingId) { resetForm() } else { resetForm(); setShowForm(true) } }}
            className="flex items-center gap-2 px-4 py-2 rounded-md bg-blue-600 text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Novo Usuário
          </button>
        </div>
      </div>

      {/* MODAL: CRIAR / EDITAR */}
      {showForm && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-lg border border-slate-200 w-[920px] max-w-full max-h-[92vh] shadow-xl overflow-y-auto my-auto">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50">
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900">
                  {editingId ? 'Editar Usuário' : 'Novo Usuário'}
                </h2>
                {/* Qual usuário está sendo alterado — visível em todas as abas */}
                {(form.nome || form.email) && (
                  <p className="text-base font-semibold text-blue-700 truncate mt-0.5">
                    {form.nome || '—'}
                    {form.email && <span className="ml-2 text-xs font-normal text-slate-500">{form.email}</span>}
                  </p>
                )}
              </div>
              <button onClick={resetForm} className="text-slate-400 hover:text-slate-600">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex gap-1 px-5 pt-3 border-b border-slate-100">
              {[['dados', 'Dados do Usuário'], ['acessos', 'Liberar Acessos'], ['matriz', 'Liberar Empresas']].map(([id, label]) => (
                <button key={id} type="button" onClick={() => setAbaForm(id)}
                  className={`px-3 py-2 text-xs font-semibold border-b-2 -mb-px transition-colors ${abaForm === id ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
                  {label}
                </button>
              ))}
            </div>
            <form onSubmit={handleSubmit} onInvalidCapture={() => setAbaForm('dados')} className="p-5 space-y-3">
              {abaForm === 'matriz' && (
                <MatrizEmpresa acessos={acessos} setAcessos={setAcessos} carregando={carregandoAcessos}
                  empresas={empresasLista} ehAdmin={!!grupos.find(g => g.id === form.grupo_id)?.is_admin} />
              )}
              {abaForm === 'acessos' && (
                <LiberarAcessos
                  acessos={acessos} setAcessos={setAcessos} carregando={carregandoAcessos}
                  empresas={empresasLista} departamentos={departamentosLista} setores={setoresLista} centros={centrosLista}
                  ehAdmin={!!grupos.find(g => g.id === form.grupo_id)?.is_admin}
                />
              )}
              <div className={abaForm === 'dados' ? 'space-y-3' : 'hidden'}>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide -mb-2">Nome no sistema *</label>
              {/* PJ, Terceiro/Fornecedor e Diretoria ao lado do nome: só um; nenhum precisa de funcionário vinculado */}
              <div className="flex items-center gap-4">
              <input
                type="text"
                placeholder="Nome no sistema"
                value={form.nome}
                onChange={(e) => setForm({ ...form, nome: e.target.value })}
                required
                className="flex-1 min-w-0 px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
                <div className="flex items-center gap-3 shrink-0 flex-wrap">
                  <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wide cursor-pointer select-none" title="Prestador de serviços (PJ): não precisa de funcionário vinculado">
                    <input type="checkbox" checked={!!form.is_pj}
                      onChange={e => setForm(f => ({ ...f, is_pj: e.target.checked, ...(e.target.checked ? { is_terceiro: false, is_diretoria: false, funcionario_id: '', cargo_id: '' } : {}) }))}
                      className="w-3.5 h-3.5 rounded accent-blue-600" />
                    Usuário PJ
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wide cursor-pointer select-none" title="Terceiro / Fornecedor: não precisa de funcionário vinculado">
                    <input type="checkbox" checked={!!form.is_terceiro}
                      onChange={e => setForm(f => ({ ...f, is_terceiro: e.target.checked, ...(e.target.checked ? { is_pj: false, is_diretoria: false, funcionario_id: '', cargo_id: '' } : {}) }))}
                      className="w-3.5 h-3.5 rounded accent-blue-600" />
                    Terceiro / Fornecedor
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wide cursor-pointer select-none" title="Diretoria: não precisa de funcionário vinculado">
                    <input type="checkbox" checked={!!form.is_diretoria}
                      onChange={e => setForm(f => ({ ...f, is_diretoria: e.target.checked, ...(e.target.checked ? { is_pj: false, is_terceiro: false, funcionario_id: '', cargo_id: '' } : {}) }))}
                      className="w-3.5 h-3.5 rounded accent-blue-600" />
                    Diretoria
                  </label>
                </div>
              </div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide -mb-2">E-mail *</label>
              <input
                type="email"
                placeholder="E-mail"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide -mb-2">Grupo de acesso</label>
              <select
                value={form.grupo_id}
                onChange={(e) => setForm({ ...form, grupo_id: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-sm"
              >
                <option value="">— Sem grupo de acesso —</option>
                {grupos.map(g => (
                  <option key={g.id} value={g.id}>{g.nome_grupo}{g.is_admin ? ' (Admin)' : ''}</option>
                ))}
              </select>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide -mb-2">Empresas de que faz parte (só informativo)</label>
              <MultiSearchCombobox
                value={form.empresas_vinculo}
                onChange={(ids) => setForm(f => ({ ...f, empresas_vinculo: ids }))}
                placeholder="— Empresas de que faz parte (só informativo) —"
                searchPlaceholder="Buscar empresa ou grupo..."
                notFoundLabel="Nenhuma empresa encontrada."
                opcoes={opcoesEmpresas}
                grupos={gruposEmpresas}
                getLabel={(o) => o.nome}
                getSearchText={(o) => `${o.nome} ${o.agrupamento}`}
                resumo={(sel) => textoEmpresas(sel.map(o => o.id))}
              />
              {(form.is_pj || form.is_terceiro || form.is_diretoria) ? (
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                  {form.is_pj ? 'Usuário PJ (prestador de serviços)' : form.is_terceiro ? 'Usuário Terceiro / Fornecedor' : 'Usuário da Diretoria'}: não precisa de funcionário vinculado nem de cargo.
                </p>
              ) : (<>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide -mb-2">Funcionário vinculado</label>
              <SearchCombobox
                value={form.funcionario_id}
                onChange={(id) => {
                  const func = funcionarios.find(f => f.id === id)
                  setForm(prev => ({ ...prev, funcionario_id: id, cargo_id: func ? (func.cargo_id || '') : '' }))
                }}
                placeholder="— Nenhum funcionário vinculado —"
                emptyOptionLabel="— Nenhum funcionário vinculado —"
                searchPlaceholder="Buscar funcionário, empresa ou cargo..."
                notFoundLabel="Nenhum funcionário encontrado."
                opcoes={funcionariosOrdenados}
                getLabel={(f) => <>{f.nome_funcionario}{f.cargo_nome ? <span className="text-slate-400"> — {f.cargo_nome}</span> : ''}{f.empresa_nome ? <span className="text-slate-400"> — {f.empresa_nome}</span> : ''}</>}
                getSearchText={(f) => `${f.nome_funcionario || ''} ${f.empresa_nome || ''} ${f.cargo_nome || ''} ${f.codigo_funcionario || ''}`}
              />
              <p className="text-[11px] text-slate-400 -mt-1">
                Vincule o funcionário correspondente pra trazer o cargo dele automaticamente (busque por nome, empresa ou cargo).
              </p>

              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide -mb-2">Cargo</label>
              {form.funcionario_id ? (
                <div className="w-full flex items-center gap-1.5 px-3 py-2 border border-slate-200 rounded-md bg-slate-50 text-sm text-slate-600">
                  <Link2 className="h-3.5 w-3.5 text-blue-500 shrink-0" title="Vinculado ao funcionário selecionado acima" />
                  {cargos.find(c => c.id === form.cargo_id)?.nome_cargo || <span className="text-slate-400">— Sem cargo —</span>}
                  {cargos.find(c => c.id === form.cargo_id)?.nome_empresa && (
                    <span className="text-slate-400"> — {cargos.find(c => c.id === form.cargo_id).nome_empresa}</span>
                  )}
                </div>
              ) : (
                <div className="w-full px-3 py-2 border border-dashed border-slate-300 rounded-md bg-slate-50 text-sm text-slate-400">
                  — Sem cargo — vincule o funcionário acima
                </div>
              )}
              <p className="text-[11px] text-slate-400 -mt-1">
                {form.funcionario_id
                  ? 'O cargo vem do cadastro de Funcionários e acompanha as mudanças de cargo do funcionário.'
                  : 'O cargo do usuário vem do cadastro de Funcionários: vincule o funcionário para ele aparecer.'}
              </p>
              </>)}

              {!editingId && (
                <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                  Um e-mail de boas-vindas será enviado para o usuário definir a própria senha de acesso.
                </p>
              )}

              {editingId && (
                <label className="flex items-center gap-2 text-sm text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={alterarSenha}
                    onChange={(e) => setAlterarSenha(e.target.checked)}
                    disabled={!authServiceConfigured}
                    className="rounded"
                  />
                  Alterar senha
                </label>
              )}

              {showSenhaSection && (
                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-medium text-slate-500 uppercase tracking-wide">Nova senha</p>
                  <div className="relative">
                    <input
                      type={showSenha ? 'text' : 'password'}
                      placeholder="Senha (mínimo 6 caracteres)"
                      value={form.senha}
                      onChange={(e) => setForm({ ...form, senha: e.target.value })}
                      required={alterarSenha}
                      minLength={6}
                      className="w-full px-3 py-2 pr-10 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-sm"
                    />
                    <button type="button" onClick={() => setShowSenha(v => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" tabIndex={-1}>
                      {showSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showSenhaConfirm ? 'text' : 'password'}
                      placeholder="Confirmar senha"
                      value={form.senhaConfirm}
                      onChange={(e) => setForm({ ...form, senhaConfirm: e.target.value })}
                      required={alterarSenha}
                      className="w-full px-3 py-2 pr-10 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-sm"
                    />
                    <button type="button" onClick={() => setShowSenhaConfirm(v => !v)} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600" tabIndex={-1}>
                      {showSenhaConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {form.senha && form.senhaConfirm && form.senha !== form.senhaConfirm && (
                    <p className="text-xs text-red-600">As senhas não coincidem.</p>
                  )}
                </div>
              )}

              </div>

              <div className="flex gap-2 pt-1 flex-wrap">
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-md text-sm font-semibold transition-colors disabled:opacity-50 bg-green-600 hover:bg-green-700 text-white">
                  {saving ? 'Salvando...' : 'Salvar'}
                </button>
                {!editingId && (
                  <button type="button" onClick={resetForm} className="bg-slate-200 text-slate-700 px-4 py-2 rounded-md hover:bg-slate-300 text-sm font-semibold">
                    Cancelar
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Avisos: funcionário desligado com login ativo / usuário sem funcionário vinculado */}
      {(usuariosDesligados.length > 0 || usuariosSemVinculo.length > 0) && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {usuariosDesligados.length > 0 && (
            <button type="button" onClick={() => setFiltroVinculo(f => f === 'desligados' ? null : 'desligados')}
              className={`flex items-center gap-2 px-3 py-2 rounded-md border text-sm font-semibold transition-colors ${filtroVinculo === 'desligados' ? 'bg-red-600 text-white border-red-600' : 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'}`}>
              <AlertTriangle className="h-4 w-4" />
              {usuariosDesligados.length} usuário{usuariosDesligados.length > 1 ? 's' : ''} com funcionário desligado e login ativo
            </button>
          )}
          {usuariosSemVinculo.length > 0 && (
            <button type="button" onClick={() => setFiltroVinculo(f => f === 'sem_vinculo' ? null : 'sem_vinculo')}
              className={`px-3 py-2 rounded-md border text-sm font-semibold transition-colors ${filtroVinculo === 'sem_vinculo' ? 'bg-slate-700 text-white border-slate-700' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}`}>
              {usuariosSemVinculo.length} sem funcionário vinculado
            </button>
          )}
          {filtroVinculo && (
            <button type="button" onClick={() => setFiltroVinculo(null)} className="text-xs text-slate-500 hover:underline">Mostrar todos</button>
          )}
        </div>
      )}

      {conviteEnviado && (
        <div className="mb-6 bg-green-50 border border-green-200 rounded-lg overflow-hidden shadow-sm">
          <div className="flex items-center justify-between px-5 py-3 bg-green-100 border-b border-green-200">
            <div className="flex items-center gap-2 text-green-800 font-semibold text-sm">
              <UserPlus className="h-4 w-4" />
              {conviteEnviado.tipo === 'reenvio' ? 'E-mail reenviado' : 'Usuário criado — e-mail de boas-vindas enviado'}
            </div>
            <button onClick={() => setConviteEnviado(null)} className="text-green-600 hover:text-green-800">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="px-5 py-4 text-sm text-slate-700">
            {conviteEnviado.tipo === 'reenvio'
              ? <>Um e-mail com o link de redefinição de senha foi reenviado para <span className="font-semibold">{conviteEnviado.nome}</span> em{' '}
                  <span className="font-mono text-slate-800">{conviteEnviado.email}</span>.</>
              : <>Um e-mail de boas-vindas foi enviado para <span className="font-semibold">{conviteEnviado.nome}</span> em{' '}
                  <span className="font-mono text-slate-800">{conviteEnviado.email}</span> com um link para ele mesmo definir a senha de acesso.</>}
          </div>
        </div>
      )}

      <div className="bg-white rounded-lg shadow overflow-x-auto">
        <table className="w-full">
          <thead className="bg-slate-100 border-b border-slate-200">
            <tr>
              <th className="px-6 py-3 text-left text-sm font-semibold text-slate-700">Ações</th>
              {colunasVisiveis.map(c => (
                <th key={c.id} className={`px-6 py-3 text-sm font-semibold text-slate-700 whitespace-nowrap ${c.id === 'senha' ? 'text-center' : 'text-left'}`}>
                  <button type="button" onClick={() => alternarOrdem(c.id)} title="Ordenar de A a Z / Z a A"
                    className={`inline-flex items-center gap-1 hover:text-blue-700 ${c.id === 'senha' ? 'mx-auto' : ''}`}>
                    {c.label}
                    {ordem.col === c.id
                      ? (ordem.dir === 'asc' ? <ArrowUp className="h-3.5 w-3.5 text-blue-600" /> : <ArrowDown className="h-3.5 w-3.5 text-blue-600" />)
                      : <ArrowUpDown className="h-3.5 w-3.5 text-slate-300" />}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(busca.trim()
              ? usuarios.filter(u =>
                  (u.nome || '').toLowerCase().includes(busca.toLowerCase()) ||
                  (u.email || '').toLowerCase().includes(busca.toLowerCase()) ||
                  (grupos.find(g => g.id === u.grupo_id)?.nome_grupo || '').toLowerCase().includes(busca.toLowerCase())
                )
              : usuarios
            ).filter(u => !filtroVinculo || (filtroVinculo === 'desligados' ? desligamento(u) : (!u.funcionario_id && !u.is_pj && !u.is_terceiro && !u.is_diretoria)))
            .slice().sort(compararUsuarios).map(u => {
              const refDate = u.senha_atualizada_em || u.criado_em
              const diasDesdeReset = refDate ? Math.floor((Date.now() - new Date(refDate).getTime()) / (1000 * 60 * 60 * 24)) : null
              const senhaOk = diasDesdeReset !== null && diasDesdeReset <= 30
              const senhaVencida = diasDesdeReset !== null && diasDesdeReset > 30
              return (
              <tr key={u.id} className="border-b border-slate-200 hover:bg-slate-50">
                <td className="px-6 py-3 text-sm">
                  <AcoesMenu acoes={[
                    { label: 'Visualizar', icon: <Eye size={14} />, onClick: () => abrirVisualizar(u) },
                    { label: 'Editar', icon: <Edit2 size={14} />, onClick: () => handleEdit(u) },
                    { label: 'Reenviar e-mail', icon: <Send size={14} />, onClick: () => handleReenviarConvite(u) },
                    { label: 'Enviar aviso de bloqueio', icon: <MailWarning size={14} />, onClick: () => handleAvisoBloqueio(u) },
                    naoConfirmados.has((u.email || '').toLowerCase()) && { label: 'Confirmar e-mail', icon: <MailCheck size={14} />, onClick: () => handleConfirmarEmail(u) },
                    (isAdmin && u.email !== user?.email) && { label: `Visualizar como ${u.nome}`, icon: <UserCheck size={14} />, onClick: () => iniciarVisualizacao(u) },
                    { label: 'Excluir', icon: <Trash2 size={14} />, onClick: () => handleDelete(u.id), danger: true },
                  ]} />
                </td>
                {colunasVisiveis.map(c => ({
                  nome: (
                <td key="nome" className="px-6 py-3 text-sm text-slate-900 whitespace-nowrap">
                  {u.nome}
                  {desligamento(u) && (
                    <span title="O funcionário vinculado a este usuário está desligado no cadastro de Funcionários"
                      className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                      Funcionário desligado{desligamento(u) !== 'sem data' ? ` em ${new Date(desligamento(u) + 'T00:00:00').toLocaleDateString('pt-BR')}` : ''}
                    </span>
                  )}
                  {u.is_pj && (
                    <span title="Prestador de serviços (PJ): não precisa de funcionário vinculado"
                      className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-violet-50 text-violet-700 border border-violet-200">PJ</span>
                  )}
                  {u.is_terceiro && (
                    <span title="Terceiro / Fornecedor: não precisa de funcionário vinculado"
                      className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">Terceiro</span>
                  )}
                  {u.is_diretoria && (
                    <span title="Diretoria: não precisa de funcionário vinculado"
                      className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">Diretoria</span>
                  )}
                  {!u.funcionario_id && !u.is_pj && !u.is_terceiro && !u.is_diretoria && (
                    <span title="Usuário sem funcionário vinculado — vincule em Editar para saber se a pessoa foi desligada"
                      className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                      Sem funcionário vinculado
                    </span>
                  )}
                </td>
                  ),
                  email: (
                <td key="email" className="px-6 py-3 text-sm text-slate-600">
                  {u.email}
                  {naoConfirmados.has((u.email || '').toLowerCase()) && (
                    <span title="E-mail ainda não confirmado — use a engrenagem → Confirmar e-mail para liberar o acesso"
                      className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                      não confirmado
                    </span>
                  )}
                </td>
                  ),
                  grupo: (
                <td key="grupo" className="px-6 py-3 text-sm text-slate-500 whitespace-nowrap">
                  {grupos.find(g => g.id === u.grupo_id)?.nome_grupo || <span className="text-slate-300">—</span>}
                </td>
                  ),
                  empresas: (
                <td key="empresas" className="px-6 py-3 text-sm text-slate-500 max-w-[260px] truncate" title={textoEmpresas(u.empresas_vinculo)}>
                  {textoEmpresas(u.empresas_vinculo) || <span className="text-slate-300">—</span>}
                </td>
                  ),
                  cargo: (
                <td key="cargo" className="px-6 py-3 text-sm text-slate-500 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1.5">
                    {u.funcionario_id && <Link2 className="h-3.5 w-3.5 text-blue-500 shrink-0" title="Cargo vinculado a um funcionário" />}
                    {cargos.find(a => a.id === u.cargo_id)?.nome_cargo || <span className="text-slate-300">—</span>}
                  </span>
                </td>
                  ),
                  ultimo_login: (
                <td key="ultimo_login" className="px-6 py-3 whitespace-nowrap">
                  <DataAcesso valor={ultimoLogin.get((u.email || '').toLowerCase())} />
                  {u.aviso_bloqueio_em && (
                    <span title="Aviso de bloqueio por falta de uso enviado" className="ml-2 px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                      Aviso enviado em {new Date(u.aviso_bloqueio_em).toLocaleDateString('pt-BR')}
                    </span>
                  )}
                </td>
                  ),
                  senha: (
                <td key="senha" className="px-6 py-3 text-center">
                  {senhaOk && (
                    <span title={`Senha atualizada há ${diasDesdeReset} dia(s)`} className="inline-block w-3 h-3 rounded-full bg-green-500 shadow-sm" />
                  )}
                  {senhaVencida && (
                    <span title={`Senha não renovada há ${diasDesdeReset} dia(s) — exige redefinição`} className="inline-block w-3 h-3 rounded-full bg-red-500 shadow-sm" />
                  )}
                  {diasDesdeReset === null && (
                    <span title="Sem registro de data" className="inline-block w-3 h-3 rounded-full bg-slate-300" />
                  )}
                </td>
                  ),
                }[c.id]))}
              </tr>
              )
            })}
            {(busca.trim() ? usuarios.filter(u =>
                (u.nome || '').toLowerCase().includes(busca.toLowerCase()) ||
                (u.email || '').toLowerCase().includes(busca.toLowerCase()) ||
                (grupos.find(g => g.id === u.grupo_id)?.nome_grupo || '').toLowerCase().includes(busca.toLowerCase())
              ) : usuarios).length === 0 && (
              <tr>
                <td colSpan={colunasVisiveis.length + 1} className="px-6 py-6 text-center text-sm text-slate-400">
                  {busca.trim() ? `Nenhum usuário encontrado para "${busca}".` : 'Nenhum usuário cadastrado.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* MODAL: AVISO DE BLOQUEIO */}
      {avisoUsuario && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-[480px] max-w-full shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2"><MailWarning className="h-4 w-4 text-red-600" /> Enviar aviso de bloqueio</h2>
              <button onClick={() => setAvisoUsuario(null)} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-600">
                O e-mail avisa que o acesso <strong>será bloqueado</strong> por falta de uso, com o grupo de acesso, a data do último login e os dias sem acessar.
              </p>
              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase mb-1">Para</p>
                <div className="text-sm text-slate-800 px-3 py-2 border border-slate-200 rounded-md bg-slate-50">
                  {avisoUsuario.nome_completo || avisoUsuario.nome} <span className="text-slate-400">— {avisoUsuario.email}</span>
                </div>
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase mb-1">Com cópia para (opcional)</p>
                <MultiSearchCombobox
                  value={avisoCc}
                  onChange={setAvisoCc}
                  placeholder="— Ninguém —"
                  searchPlaceholder="Buscar usuário pelo nome ou e-mail..."
                  notFoundLabel="Nenhum usuário encontrado."
                  opcoes={usuarios.filter(x => x.id !== avisoUsuario.id && x.email).sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'))}
                  getLabel={(x) => <>{x.nome}<span className="text-slate-400"> — {x.email}</span></>}
                  getSearchText={(x) => `${x.nome || ''} ${x.nome_completo || ''} ${x.email || ''}`}
                  resumo={(sel) => sel.length === 1 ? sel[0].nome : `${sel.length} usuários em cópia`}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 px-5 py-3 bg-slate-50 border-t border-slate-100">
              <button onClick={() => setAvisoUsuario(null)} className="px-4 py-2 rounded-md text-sm font-semibold text-slate-600 hover:bg-slate-200/60">Cancelar</button>
              <button onClick={confirmarAvisoBloqueio} disabled={enviandoAviso}
                className="px-4 py-2 rounded-md text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50">
                {enviandoAviso ? 'Enviando...' : 'Enviar aviso'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: VISUALIZAR */}
      {modalVisualizarAberto && itemVisualizado && (
        <div className="fixed top-0 right-0 bottom-0 left-16 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-lg border border-slate-200 w-[420px] max-w-full max-h-[90vh] shadow-xl overflow-y-auto my-auto">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Eye className="h-4 w-4 text-slate-500" />Visualizar Usuário
              </h3>
              <button onClick={() => setModalVisualizarAberto(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Nome</span>
                <span className="text-xs font-semibold text-slate-800">{itemVisualizado.nome || '-'}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Nome completo (do funcionário)</span>
                <span className="text-xs font-semibold text-slate-800">{itemVisualizado.nome_completo || '-'}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Empresas</span>
                <span className="text-xs font-semibold text-slate-800">{textoEmpresas(itemVisualizado.empresas_vinculo) || '-'}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">E-mail</span>
                <span className="text-xs font-semibold text-slate-800">{itemVisualizado.email || '-'}</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Grupo de Acesso</span>
                <span className="text-xs font-semibold text-slate-800">
                  {grupos.find(g => g.id === itemVisualizado.grupo_id)?.nome_grupo || '—'}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Cargo</span>
                <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5">
                  {itemVisualizado.funcionario_id && <Link2 className="h-3 w-3 text-blue-500 shrink-0" title="Cargo vinculado a um funcionário" />}
                  {cargos.find(a => a.id === itemVisualizado.cargo_id)?.nome_cargo || '—'}
                </span>
              </div>

            </div>
            <div className="flex justify-end p-3 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => setModalVisualizarAberto(false)}
                className="px-3 py-1.5 rounded-md text-xs font-semibold text-slate-600 hover:bg-slate-200/60 transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
