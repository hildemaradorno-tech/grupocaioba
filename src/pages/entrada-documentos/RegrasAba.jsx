import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { FileSpreadsheet, Lightbulb, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { confirmar } from '../../components/AvisoGlobal'
import SeletorEmpresasAgrupado from '../../components/SeletorEmpresasAgrupado'
import { buscaComCoringa } from '../../utils/buscaTexto'
import { Badge, CampoDaf, JanelaDaf, btnClaro, btnDaf, inputDaf } from '../armazenamento/ArmazenamentoUI'
import { MENU, TIPOS, cnpjBr, criarRegras, excluirRegra, importarPlanilha, lerApoio, lerSugestoes, listarRegras, salvarRegra } from './entradaService'

const VAZIA = { nome: '', fornecedor_nome: '', ativo: true, empresa_ids: [], tipos: [], fornecedores: [], cfops: [], ncms: [], tem_chassi: null, cst_esperados: [], natureza_operacao: '', departamento: '', rateio: [], revisar: null, conta: '', classificacao: '', observacao: '' }
const LISTAS = ['fornecedores', 'cfops', 'ncms', 'cst_esperados']
// Separa por vírgula, ponto e vírgula, espaço ou linha. CNPJ pode vir com pontuação
const separar = (t) => String(t).split(/[,;\s]+/).map(v => v.replace(/[^A-Za-z0-9]/g, '').toUpperCase()).filter(Boolean)

// Percentual digitado com vírgula ou ponto
const numero = (v) => (typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')) || 0)
const somaRateio = (r) => Math.round(r.reduce((a, l) => a + numero(l.percentual), 0) * 100) / 100
const pct = (v) => `${numero(v).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
const nomeCentro = (l) => (l.codigo ? `${l.codigo} - ${l.centro}` : l.centro)
export const textoRateio = (rateio) => (rateio || []).map(l => `${nomeCentro(l)} (${pct(l.percentual)})`).join(' · ')

function Rateio({ valor, centros, onChange }) {
  const linhas = valor?.length ? valor : [{ codigo: '', centro: '', percentual: 100 }]
  const trocar = (i, campos) => onChange(linhas.map((l, n) => (n === i ? { ...l, ...campos } : l)))
  // Escolhido da lista vem "código - nome"; digitado à mão que não esteja na lista fica sem código
  const escolher = (i, texto) => {
    const c = centros?.find(x => nomeCentro(x) === texto || x.centro === texto)
    trocar(i, c ? { codigo: c.codigo, centro: c.centro } : { codigo: '', centro: texto })
  }
  const soma = somaRateio(linhas)
  const usado = linhas.some(l => l.centro)
  const incluir = () => onChange([...linhas, { codigo: '', centro: '', percentual: Math.max(0, Math.round((100 - soma) * 100) / 100) }])
  const igualar = () => {
    const parte = Math.floor(10000 / linhas.length) / 100
    onChange(linhas.map((l, i) => ({ ...l, percentual: i ? parte : Math.round((100 - parte * (linhas.length - 1)) * 100) / 100 })))
  }
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-slate-600">Centros de resultado (rateio)</p>
      {linhas.map((l, i) => (
        <div key={i} className="flex items-center gap-2">
          <input value={nomeCentro(l)} onChange={e => escolher(i, e.target.value)} list="ent-centros" placeholder="Código ou nome do centro" aria-label={`Centro de resultado ${i + 1}`} className={`${inputDaf} flex-1 min-w-0`} />
          <input value={typeof l.percentual === 'number' ? String(l.percentual).replace('.', ',') : l.percentual} onChange={e => trocar(i, { percentual: e.target.value })} inputMode="decimal" aria-label={`Percentual do centro ${i + 1}`} className={`${inputDaf} !w-20 text-right`} /><span className="text-xs text-slate-500">%</span>
          <button type="button" title="Retirar centro" aria-label={`Retirar centro ${i + 1}`} onClick={() => onChange(linhas.filter((_, n) => n !== i))} className="p-1.5 text-slate-500 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3 text-[11px]">
        <button type="button" onClick={incluir} className={btnClaro}><Plus className="h-3.5 w-3.5" /> Incluir centro</button>
        {linhas.length > 1 && <button type="button" onClick={igualar} className="text-[#004080] underline">Dividir em partes iguais</button>}
        {usado && <span className={`ml-auto font-semibold ${soma === 100 ? 'text-emerald-700' : 'text-red-700'}`}>Soma: {pct(soma)}{soma !== 100 && ' (precisa ser 100%)'}</span>}
      </div>
      <datalist id="ent-centros">{(centros || []).map(c => <option key={c.centro} value={nomeCentro(c)} />)}</datalist>
    </div>
  )
}
// Linha em branco não vai para o servidor; percentual vira número
export const limparDestino = (d) => ({ ...d, rateio: (d.rateio || []).filter(l => l.centro.trim()).map(l => ({ ...l, percentual: numero(l.percentual) })) })

// Campos que o robô recebe (usado na regra e em "Liberar com divergência")
export function CamposDestino({ valor, apoio, onChange, naturezaObrigatoria }) {
  const c = (k, label, lista, extra = {}) => (
    <CampoDaf label={label}>
      <input value={valor[k] || ''} onChange={e => onChange({ ...valor, [k]: e.target.value })} list={lista?.length ? `ent-${k}` : undefined} className={inputDaf} {...extra} />
      {lista?.length > 0 && <datalist id={`ent-${k}`}>{lista.map(v => <option key={v} value={v} />)}</datalist>}
    </CampoDaf>
  )
  return (
    <div className="space-y-4">
      <Rateio valor={valor.rateio} centros={apoio?.centros} onChange={rateio => onChange({ ...valor, rateio })} />
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">{c('natureza_operacao', `Natureza de operação${naturezaObrigatoria ? ' *' : ''}`, apoio?.naturezas, { required: !!naturezaObrigatoria, placeholder: naturezaObrigatoria ? 'Como aparece no sistema. Ex.: 4-COMPRA DE MATERIAL DE CONSUMO' : 'Em branco, vem de uma regra mais geral que também sirva' })}</div>
        {c('departamento', 'Departamento', apoio?.departamentos)}
        {c('conta', 'Conta')}
        {c('classificacao', 'Classificação', apoio?.classificacoes)}
      </div>
    </div>
  )
}

const SITUACOES = {
  '': { label: 'Todas as situações', ok: () => true }, prontas: { label: 'Confirmadas', ok: r => r.ativo && !r.revisar },
  revisar: { label: 'A revisar', ok: r => !!r.revisar }, sem_natureza: { label: 'Sem natureza própria', ok: r => !r.natureza_operacao },
  rateio: { label: 'Com rateio (2+ centros)', ok: r => r.rateio.length > 1 }, inativas: { label: 'Inativas', ok: r => !r.ativo },
}
const POR_VEZ = 100

export default function RegrasAba({ empresas, nomeEmpresa, aoMudar }) {
  const { hasAction } = useAuth()
  const [regras, setRegras] = useState(null)
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const [apoio, setApoio] = useState(null)
  const [form, setForm] = useState(null)
  const [sugerir, setSugerir] = useState(false)
  const [importar, setImportar] = useState(false)
  const [situacao, setSituacao] = useState('')
  const [empresa, setEmpresa] = useState('')
  const [mostrar, setMostrar] = useState(POR_VEZ)
  useEffect(() => { setMostrar(POR_VEZ) }, [busca, situacao, empresa])
  const carregar = useCallback(() => listarRegras().then(r => { setRegras(r); setErro('') }).catch(e => setErro(e.message)), [])
  useEffect(() => { carregar(); lerApoio().then(setApoio).catch(() => {}) }, [carregar])
  const depois = () => { setForm(null); setSugerir(false); setImportar(false); carregar(); aoMudar(); lerApoio().then(setApoio).catch(() => {}) }
  const apagar = async (r) => {
    if (!(await confirmar(`Excluir a regra "${r.nome}"? Os documentos que dependem dela voltam para Divergência.`))) return
    try { await excluirRegra(r.id); depois() } catch (e) { alert(`Erro ao excluir: ${e.message}`) }
  }
  const lista = useMemo(() => (regras || []).filter(r => SITUACOES[situacao].ok(r) && (!empresa || !r.empresa_ids.length || r.empresa_ids.includes(empresa))
    && buscaComCoringa(`${r.nome} ${r.fornecedor_nome || ''} ${r.natureza_operacao || ''} ${r.departamento || ''} ${textoRateio(r.rateio)} ${r.fornecedores.map(f => `${f} ${cnpjBr(f)}`).join(' ')} ${r.cfops.join(' ')} ${r.ncms.join(' ')}`, busca.trim())), [regras, situacao, empresa, busca])
  const aRevisar = (regras || []).filter(r => r.revisar).length
  return (
    <section className="p-4 sm:px-6 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative"><Search className="absolute left-2 top-2.5 h-3.5 w-3.5 text-slate-400" /><input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar fornecedor, CNPJ ou centro" aria-label="Buscar regra" className={`${inputDaf} pl-7 w-64`} /></label>
        <select value={empresa} onChange={e => setEmpresa(e.target.value)} aria-label="Empresa" className={`${inputDaf} !w-auto`}><option value="">Todas as empresas</option>{empresas.map(e => <option key={e.id} value={e.id}>{nomeEmpresa(e.id)}</option>)}</select>
        <select value={situacao} onChange={e => setSituacao(e.target.value)} aria-label="Situação" className={`${inputDaf} !w-auto`}>{Object.entries(SITUACOES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
        <div className="ml-auto flex gap-2">
          {hasAction(MENU, 'importar_regras') && <button type="button" onClick={() => setImportar(true)} className={btnClaro}><FileSpreadsheet className="h-3.5 w-3.5" /> Importar planilha</button>}
          {hasAction(MENU, 'criar_regra') && <button type="button" onClick={() => setSugerir(true)} className={btnClaro}><Lightbulb className="h-3.5 w-3.5" /> Sugestões do Dealer.net</button>}
          {hasAction(MENU, 'criar_regra') && <button type="button" onClick={() => setForm(VAZIA)} className={btnDaf}><Plus className="h-3.5 w-3.5" /> Nova regra</button>}
        </div>
      </div>
      <p className="text-[11px] text-slate-500">Vale a regra mais específica (fornecedor, depois NCM, CFOP, chassi, tipo e empresa). O campo que ela deixar em branco vem da próxima regra que também sirva.
        {aRevisar > 0 && <> <button type="button" onClick={() => setSituacao('revisar')} className="font-semibold text-amber-800 underline">{aRevisar} regra(s) a revisar</button> ainda não valem.</>}</p>
      {erro && <p className="text-xs text-red-700">Erro ao carregar: {erro}</p>}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-[11px]">
          <thead className="bg-slate-50 text-slate-600"><tr>{['CNPJ do fornecedor', 'Nome do fornecedor', 'Regra', 'Quando', 'Centros de resultado', 'Departamento', 'Natureza de operação', ''].map((t, i) => <th key={i} className="px-3 py-2 text-left font-semibold">{t}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {lista.slice(0, mostrar).map(r => (
              <tr key={r.id} className={r.ativo ? '' : 'opacity-60'}>
                <td className="px-3 py-2 whitespace-nowrap">{r.fornecedores.length ? r.fornecedores.slice(0, 3).map(f => <span key={f} className="block">{f.length === 8 ? `${f} (todas as filiais)` : cnpjBr(f)}</span>) : <span className="text-slate-400">Qualquer</span>}{r.fornecedores.length > 3 && <span className="text-slate-500">e mais {r.fornecedores.length - 3}</span>}</td>
                <td className="px-3 py-2">{r.fornecedor_nome || '—'}</td>
                <td className="px-3 py-2 font-semibold text-slate-800">{r.nome}{!r.ativo && <Badge info={{ label: 'Inativa', cor: 'bg-slate-200 text-slate-700' }} className="ml-2" />}{r.revisar && <><Badge info={{ label: 'A revisar', cor: 'bg-amber-100 text-amber-800' }} className="ml-2" /><span className="block font-normal text-amber-800">{r.revisar}</span></>}</td>
                <td className="px-3 py-2 text-slate-600">{resumo(r, nomeEmpresa)}</td>
                <td className="px-3 py-2">{r.rateio.length ? r.rateio.map(l => <span key={l.centro} className="block">{r.rateio.length > 1 && <b>{pct(l.percentual)} </b>}{nomeCentro(l)}</span>) : '—'}</td>
                <td className="px-3 py-2 text-slate-600">{r.departamento || '—'}</td>
                <td className="px-3 py-2">{r.natureza_operacao || <span className="text-slate-400">Da regra geral</span>}</td>
                <td className="px-3 py-2 whitespace-nowrap text-right">
                  {hasAction(MENU, 'editar_regra') && <button type="button" title="Editar" aria-label={`Editar ${r.nome}`} onClick={() => setForm(r)} className="p-1.5 text-slate-500 hover:text-[#004080]"><Pencil className="h-3.5 w-3.5" /></button>}
                  {hasAction(MENU, 'excluir_regra') && <button type="button" title="Excluir" aria-label={`Excluir ${r.nome}`} onClick={() => apagar(r)} className="p-1.5 text-slate-500 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>}
                </td>
              </tr>
            ))}
            {regras && !lista.length && <tr><td colSpan={8} className="px-3 py-8 text-center text-slate-500">{regras.length ? 'Nenhuma regra encontrada.' : 'Nenhuma regra cadastrada. Sem regra, todo documento para em Divergência.'}</td></tr>}
            {!regras && !erro && <tr><td colSpan={8} className="px-3 py-8 text-center text-slate-400">Carregando…</td></tr>}
          </tbody>
        </table>
      </div>
      {regras && lista.length > 0 && <p className="text-[11px] text-slate-500">{Math.min(mostrar, lista.length)} de {lista.length} regra(s) {lista.length > mostrar && <button type="button" onClick={() => setMostrar(m => m + POR_VEZ)} className="ml-2 text-[#004080] underline">Mostrar mais</button>}</p>}
      {importar && <ImportarPlanilha onFechar={() => setImportar(false)} aoSalvar={depois} />}
      {form && <RegraForm inicial={form} empresas={empresas} apoio={apoio} onFechar={() => setForm(null)} aoSalvar={depois} />}
      {sugerir && <Sugestoes nomeEmpresa={nomeEmpresa} onFechar={() => setSugerir(false)} aoSalvar={depois} />}
    </section>
  )
}

function resumo(r, nomeEmpresa) {
  const curto = (l, f = v => v) => (l.length > 3 ? `${l.slice(0, 3).map(f).join(', ')} e mais ${l.length - 3}` : l.map(f).join(', '))
  return [r.tipos.length && r.tipos.map(t => TIPOS[t]?.label).join(', '), r.cfops.length && `CFOP ${curto(r.cfops)}`, r.ncms.length && `NCM ${curto(r.ncms)}`,
    r.tem_chassi === true && 'Com chassi', r.tem_chassi === false && 'Sem chassi', r.empresa_ids.length ? curto(r.empresa_ids, nomeEmpresa) : 'Todas as empresas'].filter(Boolean).join(' · ')
}

function RegraForm({ inicial, empresas, apoio, onFechar, aoSalvar }) {
  const [f, setF] = useState(() => ({ ...inicial, ...Object.fromEntries(LISTAS.map(k => [k, inicial[k].join(', ')])) }))
  const [salvando, setSalvando] = useState(false)
  const mudar = (k, v) => setF(x => ({ ...x, [k]: v }))
  const salvar = async () => {
    setSalvando(true)
    try { await salvarRegra(inicial.id, { ...limparDestino(f), ...Object.fromEntries(LISTAS.map(k => [k, separar(f[k])])) }); aoSalvar() } catch (e) { alert(`Erro ao salvar: ${e.message}`) } finally { setSalvando(false) }
  }
  const texto = (k, label, placeholder) => <CampoDaf label={label}><input value={f[k]} onChange={e => mudar(k, e.target.value)} placeholder={placeholder} className={inputDaf} /></CampoDaf>
  return (
    <JanelaDaf titulo={inicial.id ? 'Editar regra' : 'Nova regra'} subtitulo="Pelo CNPJ do fornecedor, com um ou mais centros de resultado" largura="max-w-3xl" onFechar={onFechar} onSalvar={salvar} salvando={salvando}>
      <div className="space-y-5">
        {inicial.revisar && (
          <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2"><p>{inicial.revisar}</p>
            <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={!f.revisar} onChange={e => mudar('revisar', e.target.checked ? null : inicial.revisar)} /> Revisei esta regra: pode valer</label></div>
        )}
        <div className="flex flex-wrap items-end gap-4">
          <CampoDaf label="CNPJ/CPF do fornecedor" className="w-64"><input value={f.fornecedores} onChange={e => mudar('fornecedores', e.target.value)} placeholder="Ou os 8 primeiros: todas as filiais" className={inputDaf} /></CampoDaf>
          <CampoDaf label="Nome do fornecedor" className="flex-1 min-w-60"><input maxLength={120} value={f.fornecedor_nome || ''} onChange={e => setF(x => ({ ...x, fornecedor_nome: e.target.value, nome: !x.nome || x.nome === x.fornecedor_nome ? e.target.value : x.nome }))} className={inputDaf} /></CampoDaf>
          <CampoDaf label="Nome da regra *" className="flex-1 min-w-60"><input required autoFocus maxLength={120} value={f.nome} onChange={e => mudar('nome', e.target.value)} className={inputDaf} /></CampoDaf>
          <label className="flex items-center gap-2 text-xs pb-2.5"><input type="checkbox" checked={f.ativo} onChange={e => mudar('ativo', e.target.checked)} /> Regra ativa</label>
        </div>
        <div><p className="text-xs font-semibold text-slate-600 mb-1">Empresas (nenhuma marcada = todas)</p><SeletorEmpresasAgrupado empresas={empresas} selecionados={f.empresa_ids} onChange={v => mudar('empresa_ids', v)} /></div>
        <fieldset><legend className="text-xs font-bold text-slate-700 mb-2">O robô lança com</legend><CamposDestino valor={f} apoio={apoio} onChange={setF} /></fieldset>
        <details open={!!(inicial.tipos.length || inicial.cfops.length || inicial.ncms.length || inicial.cst_esperados.length || inicial.tem_chassi !== null) || undefined}><summary className="text-xs font-bold text-slate-700 cursor-pointer">Outras condições (tipo, CFOP, NCM, CST, chassi)</summary>
          <div className="space-y-3 mt-3"><p className="text-[11px] text-slate-500">Vazio vale para qualquer valor.</p>
          <div className="flex flex-wrap gap-4 text-xs">
            {['NFE', 'CTE', 'NFSE'].map(t => <label key={t} className="flex items-center gap-1.5"><input type="checkbox" checked={f.tipos.includes(t)} onChange={() => mudar('tipos', f.tipos.includes(t) ? f.tipos.filter(x => x !== t) : [...f.tipos, t])} /> {TIPOS[t].label}</label>)}
            <select value={f.tem_chassi === null ? '' : String(f.tem_chassi)} onChange={e => mudar('tem_chassi', e.target.value === '' ? null : e.target.value === 'true')} aria-label="Chassi" className="border border-slate-300 rounded-lg px-2 py-1">
              <option value="">Com ou sem chassi</option><option value="true">Só com chassi (veículo/moto)</option><option value="false">Só sem chassi</option>
            </select>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {texto('cfops', 'CFOP do XML (saída do fornecedor)', 'Ex.: 5102, 6102, 5405')}
            {texto('ncms', 'NCM', 'Completo ou só o começo. Ex.: 2710')}
            {texto('cst_esperados', 'CST/CSOSN esperado', 'Diferente disso vira divergência')}
          </div>
          </div>
        </details>
        <CampoDaf label="Observação"><textarea rows={2} value={f.observacao || ''} onChange={e => mudar('observacao', e.target.value)} className={inputDaf} /></CampoDaf>
      </div>
    </JanelaDaf>
  )
}

// Planilha "Fornecedores x Centro de Resultado": mostra a prévia e só grava depois de confirmar
function ImportarPlanilha({ onFechar, aoSalvar }) {
  const [arquivo, setArquivo] = useState(null)
  const [previa, setPrevia] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const escolher = async (file) => {
    setPrevia(null); setArquivo(null)
    if (!file) return
    setOcupado(true)
    try {
      const base64 = await new Promise((ok, erro) => { const l = new FileReader(); l.onload = () => ok(String(l.result).split(',')[1] || ''); l.onerror = () => erro(new Error('não consegui ler o arquivo')); l.readAsDataURL(file) })
      setPrevia(await importarPlanilha(base64, false)); setArquivo(base64)
    } catch (e) { alert(`Erro ao ler a planilha: ${e.message}`) } finally { setOcupado(false) }
  }
  const gravar = async () => {
    setOcupado(true)
    try { const r = await importarPlanilha(arquivo, true); alert(`${r.criadas} regra(s) criada(s) com sucesso.`); aoSalvar() } catch (e) { alert(`Erro ao importar: ${e.message}`) } finally { setOcupado(false) }
  }
  return (
    <JanelaDaf titulo="Importar planilha de fornecedores" subtitulo="Fornecedores x Centro de Resultado: uma aba por empresa, com a sigla no nome da aba" largura="max-w-3xl" onFechar={onFechar} onSalvar={previa?.novas ? gravar : undefined} salvando={ocupado} textoSalvar={`Criar ${previa?.novas || 0} regra(s)`}>
      <div className="space-y-4 text-xs text-slate-700">
        <input type="file" accept=".xlsx" aria-label="Planilha" disabled={ocupado} onChange={e => escolher(e.target.files[0])} />
        <p>Cada CNPJ vira uma regra na empresa da aba. Quem já tem regra própria não é alterado.</p>
        {ocupado && !previa && <p className="text-slate-500">Lendo…</p>}
        {previa && <>
          <table className="w-full border border-slate-200 text-[11px]"><thead className="bg-slate-50 text-slate-600"><tr>{['Empresa', 'Fornecedores', 'Prontas', 'A revisar', 'Já têm regra'].map((t, i) => <th key={t} className={`px-3 py-2 font-semibold ${i ? 'text-right' : 'text-left'}`}>{t}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{previa.empresas.map(e => <tr key={e.sigla}><td className="px-3 py-2 font-semibold">{e.empresa}</td>{[e.linhas, e.prontas, e.revisar, e.ja_tem].map((n, i) => <td key={i} className="px-3 py-2 text-right">{n}</td>)}</tr>)}</tbody></table>
          <p><b>Prontas</b>: um centro só e nenhum alerta. <b>A revisar</b>: o percentual da planilha é a quantidade de itens já lançados em cada centro, não um rateio definido; ou há alerta na linha. Essas regras só valem depois que alguém confirmar.</p>
          {previa.avisos.length > 0 && <ul className="list-disc pl-5 text-amber-800 max-h-40 overflow-auto">{previa.avisos.map((a, i) => <li key={i}>{a}</li>)}</ul>}
          {!previa.novas && <p className="font-semibold">Nenhuma regra nova para criar.</p>}
        </>}
      </div>
    </JanelaDaf>
  )
}

// Fornecedores que no Dealer.net entraram quase sempre com a mesma natureza. Nada é criado sem marcar e salvar.
function Sugestoes({ nomeEmpresa, onFechar, aoSalvar }) {
  const [dados, setDados] = useState(null)
  const [erro, setErro] = useState('')
  const [marcadas, setMarcadas] = useState([])
  const [busca, setBusca] = useState('')
  const [salvando, setSalvando] = useState(false)
  useEffect(() => { lerSugestoes().then(setDados).catch(e => setErro(e.message)) }, [])
  const lista = useMemo(() => (dados?.sugestoes || []).filter(s => buscaComCoringa(`${s.nome} ${s.fornecedor} ${s.natureza}`, busca.trim())), [dados, busca])
  const alternar = (id) => setMarcadas(m => (m.includes(id) ? m.filter(x => x !== id) : [...m, id]))
  const salvar = async () => {
    if (!marcadas.length) return alert('Atenção: marque pelo menos uma sugestão.')
    setSalvando(true)
    try {
      const r = await criarRegras(dados.sugestoes.filter(s => marcadas.includes(s.fornecedor)).map(s => ({ nome: s.nome.slice(0, 120), fornecedor_nome: s.nome.slice(0, 120), fornecedores: [s.fornecedor], empresa_ids: s.empresa_ids, natureza_operacao: s.natureza, observacao: `Sugestão: ${s.notas} notas no Dealer.net, ${s.percentual}% com esta natureza.` })))
      alert(`${r.criadas} regra(s) criada(s). Complete os centros de resultado, o departamento e a conta.`)
      aoSalvar()
    } catch (e) { alert(`Erro ao criar: ${e.message}`) } finally { setSalvando(false) }
  }
  return (
    <JanelaDaf titulo="Sugestões do Dealer.net" subtitulo="Fornecedores com 3 ou mais entradas nos últimos meses e pelo menos 95% delas na mesma natureza" largura="max-w-4xl" onFechar={onFechar} onSalvar={dados ? salvar : undefined} salvando={salvando} textoSalvar={`Criar ${marcadas.length} regra(s)`}>
      {erro && <p className="text-xs text-red-700">Erro: {erro}</p>}
      {!dados && !erro && <p className="text-xs text-slate-500">Lendo as entradas do Dealer.net…</p>}
      {dados && <div className="space-y-3">
        <p className="text-xs text-slate-600">{dados.sugestoes.length} sugestões. Outros {dados.com_varias_naturezas} fornecedores usam naturezas variadas e precisam de regra feita à mão, por CFOP ou NCM. Confira antes de criar: a sugestão repete o que foi lançado, inclusive eventuais erros.</p>
        <div className="flex items-center gap-3"><input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar" aria-label="Buscar sugestão" className={`${inputDaf} max-w-xs`} />
          <button type="button" className="text-[11px] text-[#004080] underline" onClick={() => setMarcadas(m => (lista.every(s => m.includes(s.fornecedor)) ? m.filter(x => !lista.some(s => s.fornecedor === x)) : [...new Set([...m, ...lista.map(s => s.fornecedor)])]))}>Marcar ou desmarcar a lista</button></div>
        <div className="border border-slate-200 rounded-lg overflow-auto max-h-[50vh]"><table className="w-full text-[11px]">
          <thead className="bg-slate-50 text-slate-600 sticky top-0"><tr>{['', 'Fornecedor', 'Natureza', 'Notas', 'Empresas'].map((t, i) => <th key={i} className="px-2 py-2 text-left font-semibold">{t}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{lista.map(s => (
            <tr key={s.fornecedor}><td className="px-2 py-1.5"><input type="checkbox" aria-label={`Marcar ${s.nome}`} checked={marcadas.includes(s.fornecedor)} onChange={() => alternar(s.fornecedor)} /></td>
              <td className="px-2 py-1.5 font-semibold">{s.nome}<span className="block font-normal text-slate-500">{cnpjBr(s.fornecedor)}</span></td><td className="px-2 py-1.5">{s.natureza}</td><td className="px-2 py-1.5 whitespace-nowrap">{s.notas} ({s.percentual}%)</td><td className="px-2 py-1.5 text-slate-600">{s.empresa_ids.map(nomeEmpresa).join(', ')}</td></tr>
          ))}</tbody></table></div>
      </div>}
    </JanelaDaf>
  )
}
