import React, { useEffect, useMemo, useState } from 'react'
import { Plus, Search, ArrowRightLeft, Trash2, Loader2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import PermissionActionButtons from '../../components/PermissionActionButtons'
import MenuEngrenagem from '../../components/MenuEngrenagem'
import { apiService } from '../../services/api'
import { CabecalhoControladoria, ModalForm, ConfirmarExclusao, INPUT, LABEL } from './ControladoriaNav'

// Estrutura Contábil › De Para (01/12/2026): contas ANALÍTICAS com Cód. Grupo DRE próprio — a exceção à regra
// "o grupo fica na conta antes da analítica". Veio da aba "De Para" da planilha Plano de Contas - Padrão (como o
// Power BI faz). A conta passa a entrar na linha da DRE escolhida aqui, e não na da conta de cima.
// Excluir = a conta volta a herdar o grupo da conta de cima. É o mesmo campo do Plano de Contas (linha_dre_id).
const MENU = 'controladoria/de-para'
const nomeEmpresa = (e) => e ? (e.empresa_fantasia || e.nome_empresa) : ''

export default function DePara() {
  const { hasActionOrDefault } = useAuth()
  const canEdit = hasActionOrDefault(MENU, 'editar')
  const [contas, setContas] = useState([])
  const [paiGrupo, setPaiGrupo] = useState({}) // conta_pai_id → { codigo_grupo_dre, linha_dre_efetiva }
  const [empresas, setEmpresas] = useState([])
  const [linhasDre, setLinhasDre] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [filtroEmpresa, setFiltroEmpresa] = useState('')
  const [busca, setBusca] = useState('')
  const [salvandoId, setSalvandoId] = useState(null)
  const [excluir, setExcluir] = useState(null)
  const [incluir, setIncluir] = useState(null) // { empresaId, contas, busca, contaId, linhaId, todas, salvando, erro }

  const carregar = async () => {
    setCarregando(true); setErro(null)
    try {
      const [c, e, d] = await Promise.all([apiService.getCtbDeParaContas(), apiService.getEmpresas(), apiService.getCtbDreLinhas()])
      const pais = [...new Set(c.map(x => x.conta_pai_id).filter(Boolean))]
      const g = pais.length ? await apiService.getCtbGrupoEfetivoContas(pais) : []
      setContas(c); setEmpresas(e); setLinhasDre(d)
      setPaiGrupo(Object.fromEntries(g.map(x => [x.conta_id, x])))
    } catch (err) { setErro(err.message || String(err)) } finally { setCarregando(false) }
  }
  useEffect(() => { carregar() }, [])

  const empresaPorId = useMemo(() => Object.fromEntries(empresas.map(e => [e.id, e])), [empresas])
  const drePorId = useMemo(() => Object.fromEntries(linhasDre.map(l => [l.id, l])), [linhasDre])
  const linhasA = useMemo(() => linhasDre.filter(l => l.tipo === 'A').sort((a, b) => a.ordem - b.ordem), [linhasDre])
  const rotulo = (l) => l ? `${l.codigo_grupo} · ${l.descricao}` : '—'
  const empresasComDePara = useMemo(() => [...new Set(contas.map(c => c.empresa_id))].map(id => empresaPorId[id]).filter(Boolean)
    .sort((a, b) => nomeEmpresa(a).localeCompare(nomeEmpresa(b), 'pt-BR')), [contas, empresaPorId])

  const visiveis = useMemo(() => {
    const t = busca.trim().toLowerCase()
    return contas
      .filter(c => (!filtroEmpresa || c.empresa_id === filtroEmpresa) && (!t || `${c.codigo} ${c.descricao}`.toLowerCase().includes(t)))
      .sort((a, b) => nomeEmpresa(empresaPorId[a.empresa_id]).localeCompare(nomeEmpresa(empresaPorId[b.empresa_id]), 'pt-BR') || a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }))
  }, [contas, filtroEmpresa, busca, empresaPorId])

  const trocar = async (c, linhaId) => {
    setSalvandoId(c.id)
    try {
      await apiService.definirCtbLinhaDreContas([c.id], linhaId)
      setContas(cs => cs.map(x => x.id === c.id ? { ...x, linha_dre_id: linhaId } : x))
    } catch (err) { setErro(err.message || String(err)) } finally { setSalvandoId(null) }
  }
  const confirmarExcluir = async () => {
    try {
      await apiService.definirCtbLinhaDreContas([excluir.id], null)
      setContas(cs => cs.filter(x => x.id !== excluir.id))
    } catch (err) { setErro(err.message || String(err)) } finally { setExcluir(null) }
  }

  // Incluir: escolhe empresa, conta analítica e grupo; opção de aplicar no mesmo código das outras empresas.
  const abrirIncluir = () => setIncluir({ empresaId: filtroEmpresa || '', contas: [], busca: '', contaId: '', linhaId: '', todas: true, carregando: false, salvando: false, erro: null })
  useEffect(() => {
    if (!incluir?.empresaId) return
    setIncluir(m => ({ ...m, carregando: true, contas: [], contaId: '' }))
    apiService.getCtbPlanoContas(incluir.empresaId)
      .then(cs => setIncluir(m => m && ({ ...m, carregando: false, contas: cs.filter(x => x.tipo === 'ANALITICA' && x.demonstrativo !== 'BALANCO') })))
      .catch(err => setIncluir(m => m && ({ ...m, carregando: false, erro: err.message || String(err) })))
  }, [incluir?.empresaId]) // eslint-disable-line react-hooks/exhaustive-deps
  const salvarIncluir = async () => {
    const conta = incluir.contas.find(c => c.id === incluir.contaId)
    if (!conta) return setIncluir(m => ({ ...m, erro: 'Escolha a conta analítica.' }))
    if (!incluir.linhaId) return setIncluir(m => ({ ...m, erro: 'Escolha o Cód. Grupo DRE.' }))
    setIncluir(m => ({ ...m, salvando: true, erro: null }))
    try {
      const ids = incluir.todas ? (await apiService.getCtbContasMesmoCodigo(conta.codigo)).map(c => c.id) : [conta.id]
      await apiService.definirCtbLinhaDreContas([...new Set([conta.id, ...ids])], incluir.linhaId)
      setIncluir(null)
      carregar()
    } catch (err) { setIncluir(m => ({ ...m, salvando: false, erro: err.message || String(err) })) }
  }
  const contasIncluir = useMemo(() => {
    if (!incluir) return []
    const t = incluir.busca.trim().toLowerCase()
    return incluir.contas.filter(c => !t || `${c.codigo} ${c.descricao}`.toLowerCase().includes(t)).slice(0, 150)
  }, [incluir])

  return (
    <div className="p-6 space-y-4 max-w-screen-xl">
      <CabecalhoControladoria acao={canEdit && (
        <MenuEngrenagem itens={[{ icon: Plus, cor: 'text-indigo-600', titulo: 'Incluir De Para', descricao: 'Conta analítica que entra numa linha da DRE diferente da conta de cima', onClick: abrirIncluir }]} />
      )} />

      <div className="flex items-center gap-3 flex-wrap">
        <select value={filtroEmpresa} onChange={e => setFiltroEmpresa(e.target.value)} className={`${INPUT.replace('w-full ', '')} w-auto pr-7`}>
          <option value="">Todas as empresas</option>
          {empresasComDePara.map(e => <option key={e.id} value={e.id}>{nomeEmpresa(e)}</option>)}
        </select>
        <div className="relative flex-1 max-w-xl">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por código ou descrição da conta" className={`${INPUT} pl-8`} />
        </div>
        <span className="ml-auto text-xs text-slate-500">{visiveis.length} conta(s)</span>
      </div>

      {erro && <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs text-red-700">{erro}</div>}

      <div className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-400 text-[11px] font-semibold uppercase tracking-wider">
              <th className="p-3 w-20 text-center">Ações</th>
              <th className="p-3 whitespace-nowrap">Empresa</th>
              <th className="p-3 whitespace-nowrap">Conta analítica (DE)</th>
              <th className="p-3 whitespace-nowrap">Grupo pela conta de cima</th>
              <th className="p-3 whitespace-nowrap">Cód. Grupo DRE (PARA)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
            {carregando ? (
              <tr><td colSpan={5} className="p-6 text-center text-slate-400"><Loader2 className="h-4 w-4 animate-spin inline mr-1.5" />Carregando...</td></tr>
            ) : visiveis.length === 0 ? (
              <tr><td colSpan={5} className="p-6 text-center text-slate-400">Nenhuma conta no De Para.</td></tr>
            ) : visiveis.map(c => {
              const pai = paiGrupo[c.conta_pai_id]
              return (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="p-2">
                    <PermissionActionButtons engrenagem menuPath={MENU} onDelete={() => setExcluir(c)} />
                  </td>
                  <td className="p-3 whitespace-nowrap">{nomeEmpresa(empresaPorId[c.empresa_id])}</td>
                  <td className="p-3 whitespace-nowrap"><span className="font-mono text-slate-500 mr-1">{c.codigo} -</span>{c.descricao}</td>
                  <td className="p-3 whitespace-nowrap text-slate-400">{pai?.codigo_grupo_dre ? `${pai.codigo_grupo_dre} · ${pai.linha_dre_efetiva}` : '—'}</td>
                  <td className="p-3 whitespace-nowrap">
                    {canEdit ? (
                      <div className="flex items-center gap-1.5">
                        <ArrowRightLeft className="h-3.5 w-3.5 text-violet-500" />
                        <select value={c.linha_dre_id} disabled={salvandoId === c.id} onChange={e => trocar(c, e.target.value)}
                          className="text-xs p-1 border border-violet-200 bg-violet-50 text-violet-800 font-semibold rounded">
                          {linhasA.map(l => <option key={l.id} value={l.id}>{rotulo(l)}</option>)}
                        </select>
                        {salvandoId === c.id && <Loader2 className="h-3 w-3 animate-spin text-slate-400" />}
                      </div>
                    ) : <span className="font-semibold text-violet-700">{rotulo(drePorId[c.linha_dre_id])}</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {incluir && (
        <ModalForm titulo="Incluir De Para" icon={ArrowRightLeft} erro={incluir.erro} salvando={incluir.salvando} onFechar={() => setIncluir(null)} onSalvar={salvarIncluir} largura="w-[620px]">
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>Empresa *</label>
            <select value={incluir.empresaId} onChange={e => setIncluir(m => ({ ...m, empresaId: e.target.value }))} className={INPUT}>
              <option value="">Selecione</option>
              {empresas.filter(e => e.ativo !== false && !e.empresa_visual).sort((a, b) => nomeEmpresa(a).localeCompare(nomeEmpresa(b), 'pt-BR')).map(e => <option key={e.id} value={e.id}>{nomeEmpresa(e)}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>Conta analítica (DE) *</label>
            <input value={incluir.busca} onChange={e => setIncluir(m => ({ ...m, busca: e.target.value }))} disabled={!incluir.empresaId} placeholder="Buscar por código ou descrição" className={INPUT} />
            <div className="border border-slate-200 rounded-md max-h-44 overflow-y-auto">
              {incluir.carregando ? <p className="p-2 text-xs text-slate-400">Carregando contas...</p>
                : contasIncluir.map(c => (
                  <button key={c.id} type="button" onClick={() => setIncluir(m => ({ ...m, contaId: c.id }))}
                    className={`w-full text-left px-3 py-1 text-xs whitespace-nowrap ${incluir.contaId === c.id ? 'bg-blue-100 text-blue-800 font-semibold' : 'hover:bg-blue-50'}`}>
                    <span className="font-mono text-slate-500 mr-1">{c.codigo}</span>{c.descricao}
                  </button>
                ))}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className={LABEL}>Cód. Grupo DRE (PARA) *</label>
            <select value={incluir.linhaId} onChange={e => setIncluir(m => ({ ...m, linhaId: e.target.value }))} className={INPUT}>
              <option value="">Selecione</option>
              {linhasA.map(l => <option key={l.id} value={l.id}>{rotulo(l)}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input type="checkbox" checked={incluir.todas} onChange={e => setIncluir(m => ({ ...m, todas: e.target.checked }))} className="w-4 h-4" />
            Aplicar também nas outras empresas que têm conta com o mesmo código (como o Power BI faz)
          </label>
        </ModalForm>
      )}

      {excluir && (
        <ConfirmarExclusao
          texto={<>Tirar <strong className="text-slate-800">{excluir.codigo} - {excluir.descricao}</strong> do De Para? A conta volta a entrar na linha da DRE da conta de cima.</>}
          onVoltar={() => setExcluir(null)} onConfirmar={confirmarExcluir} />
      )}
    </div>
  )
}
