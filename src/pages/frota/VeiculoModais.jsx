import React, { useState } from 'react'
import { History, Trash2, UserCheck } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { confirmar } from '../../components/AvisoGlobal'
import { SearchCombobox } from '../../components/SearchCombobox'
import PermissionActionButtons from '../../components/PermissionActionButtons'
import { Campo, Janela, comboCls, inputCls, theadCls } from './FrotaUI'
import { TabelaKm } from './TabelaKm'
import { SITUACAO, TIPOS_CONDUTOR, UFS, dataBr, rotuloTipoExterno, excluirCondutor, excluirVeiculo, hojeIso, normalizarPlaca, placaValida, salvarVeiculo, trocarCondutor } from './frotaService'

const OUTRO = 'outro' // proprietário que não é empresa do grupo
const VAZIO = {
  placa: '', modelo: '', ano_fabricacao: '', ano_modelo: '', data_emplacamento: '', uf_placa: 'MS', tipo: 'proprio', situacao: 'em_uso',
  empresa_id: '', proprietario_empresa_id: '', proprietario_nome: '', departamento_id: '', rastreador: '', cobli_codigo: '', cobli_financeiro: '',
  truckpag_codigo: '', truckpag_custo: '', identificador: '', observacao: '', ipva_isento: false,
}
const simNao = (v) => (v === true ? 'sim' : v === false ? 'nao' : '')
const deSimNao = (v) => (v === 'sim' ? true : v === 'nao' ? false : null)
export const simNaoTexto = (v) => (v === true ? 'Sim' : v === false ? 'Não' : '—')
const nomeEmp = (e) => e.empresa_fantasia || e.nome_empresa

const rotuloFunc = (o) => [o.nome_funcionario, o.cargo_nome, o.empresa_nome].filter(Boolean).join(' · ')

// Tipo do condutor (21/12/2026): Funcionário abre o seletor dos ativos; Terceiro e PJ abrem o nome digitado (sempre em maiúsculas)
export function TipoCondutor({ tipo, setTipo, disabled }) {
  return (
    <div className="flex items-center gap-3">
      {TIPOS_CONDUTOR.map(([k, rot]) => (
        <label key={k} className={`flex items-center gap-1 text-[11px] text-slate-600 ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
          <input type="checkbox" checked={tipo === k} disabled={disabled} onChange={() => setTipo(k)} /> {rot}
        </label>
      ))}
    </div>
  )
}

function CondutorCampo({ tipo, setTipo, nomeExt, setNomeExt, func, setFunc, opcoes, placeholder, emptyLabel, titulo = 'Condutor', className = '' }) {
  const externo = tipo !== 'funcionario'
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-500">{titulo}</span>
        <TipoCondutor tipo={tipo} setTipo={setTipo} />
      </div>
      {externo
        ? <input value={nomeExt} onChange={e => setNomeExt(e.target.value.toUpperCase())} placeholder={`Nome completo do condutor (${rotuloTipoExterno(tipo)})`} className={`${inputCls} uppercase`} />
        : <SearchCombobox value={func} onChange={setFunc} opcoes={opcoes} buttonClassName={comboCls}
            placeholder={placeholder} emptyOptionLabel={emptyLabel}
            searchPlaceholder="Digite o nome" notFoundLabel="Nenhum funcionário ativo encontrado. Se não for funcionário, marque Terceiro ou PJ."
            getLabel={rotuloFunc} getSearchText={o => `${o.nome_funcionario} ${o.empresa_nome || ''}`} />}
    </div>
  )
}

// Avisa quando o funcionário já está com outro veículo em uso. Devolve false se o usuário desistir.
async function confirmarOutroVeiculo(todos, veiculoId, funcionarioId, placa) {
  const outros = todos.filter(v => v.id !== veiculoId && v.situacao === 'em_uso' && v.condutor?.funcionario_id === funcionarioId).map(v => v.placa)
  return !outros.length || confirmar(`Este funcionário já é condutor de ${outros.join(', ')}. Continuar e deixar também com o ${placa}?`)
}

// Cadastro completo, inclusive loja e condutor. Mudar o condutor aqui usa a mesma troca com histórico (frota_trocar_condutor).
function VeiculoForm({ veiculo, todos, empresas, funcionarios, departamentos, onFechar, recarregar }) {
  const { hasAction } = useAuth()
  const atual = veiculo?.condutor
  const funcInicial = atual?.funcionario_id || ''
  const [func, setFunc] = useState(funcInicial)
  const atualExt = !!atual?.externo
  const tipoInicial = atualExt ? (atual.tipo_externo || 'terceiro') : 'funcionario'
  const [tipo, setTipo] = useState(tipoInicial)
  const externo = tipo !== 'funcionario'
  const [nomeExt, setNomeExt] = useState(atualExt ? atual.funcionario_nome : '')
  const nomeNorm = nomeExt.trim().toUpperCase()
  const [dataTroca, setDataTroca] = useState(hojeIso())
  const podeTrocar = hasAction('frota/veiculos', 'trocar_condutor')
  // condutor atual que já saiu da lista de ativos: continua aparecendo
  const opcoesFunc = atual?.funcionario_id && !funcionarios.some(o => o.id === atual.funcionario_id)
    ? [{ id: atual.funcionario_id, nome_funcionario: atual.funcionario_nome }, ...funcionarios] : funcionarios
  const [f, setF] = useState(() => {
    if (!veiculo) return VAZIO
    const base = Object.fromEntries(Object.keys(VAZIO).map(k => [k, veiculo[k] ?? VAZIO[k]]))
    return {
      ...base, rastreador: simNao(veiculo.rastreador), identificador: simNao(veiculo.identificador),
      proprietario_empresa_id: veiculo.proprietario_empresa_id || (veiculo.proprietario_nome ? OUTRO : ''),
    }
  })
  const trocou = podeTrocar && f.situacao === 'em_uso'
    && (externo ? !!nomeNorm && !(atualExt && atual.funcionario_nome === nomeNorm && tipoInicial === tipo) : func !== funcInicial)
  const [salvando, setSalvando] = useState(false)
  const campo = (k) => ({ value: f[k], onChange: e => setF(p => ({ ...p, [k]: e.target.value })), className: inputCls })
  const selSimNao = (k) => <select {...campo(k)}><option value="">Não informado</option><option value="sim">Sim</option><option value="nao">Não</option></select>

  const salvar = async () => {
    if (!placaValida(f.placa)) return alert('Placa inválida. Use o formato ABC1D23 ou ABC1234.')
    const dados = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'string' ? (v.trim() || null) : v]))
    const outro = f.proprietario_empresa_id === OUTRO
    Object.assign(dados, {
      ano_fabricacao: Number(f.ano_fabricacao) || null, ano_modelo: Number(f.ano_modelo) || null,
      rastreador: deSimNao(f.rastreador), identificador: deSimNao(f.identificador),
      proprietario_empresa_id: outro ? null : dados.proprietario_empresa_id,
      proprietario_nome: outro ? dados.proprietario_nome : null,
    })
    if (trocou && !externo && func && !(await confirmarOutroVeiculo(todos, veiculo?.id, func, f.placa))) return
    setSalvando(true)
    try {
      const salvo = await salvarVeiculo(veiculo?.id, dados)
      if (trocou) {
        try { await trocarCondutor(salvo.id, externo ? null : func, dataTroca, null, externo ? nomeNorm : null, externo ? tipo : null) }
        catch (e) { alert(`Atenção: os dados do veículo foram gravados, mas o condutor não foi trocado: ${e.message}`) }
      }
      await recarregar()
      onFechar()
    } catch (e) { alert(`Erro ao salvar o veículo: ${e.message}`) }
    finally { setSalvando(false) }
  }

  return (
    <Janela titulo={veiculo ? `Editar veículo ${veiculo.placa}` : 'Incluir veículo'} largura="w-[760px]" onFechar={onFechar} onSalvar={salvar} salvando={salvando}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Campo label="Placa *"><input {...campo('placa')} required autoFocus onChange={e => setF(p => ({ ...p, placa: normalizarPlaca(e.target.value) }))} placeholder="ABC1D23" /></Campo>
        <Campo label="Modelo *" className="md:col-span-3"><input {...campo('modelo')} required onChange={e => setF(p => ({ ...p, modelo: e.target.value.toUpperCase() }))} /></Campo>
        <Campo label="Ano de fabricação"><input {...campo('ano_fabricacao')} type="number" min="1950" max="2100" /></Campo>
        <Campo label="Ano do modelo"><input {...campo('ano_modelo')} type="number" min="1950" max="2100" /></Campo>
        <Campo label="1º emplacamento"><input {...campo('data_emplacamento')} type="date" /></Campo>
        <Campo label="UF da placa"><select {...campo('uf_placa')}>{UFS.map(u => <option key={u}>{u}</option>)}</select></Campo>
        <Campo label="Loja que usa *" className="col-span-2">
          <select {...campo('empresa_id')} required><option value="">Selecione</option>{empresas.map(e => <option key={e.id} value={e.id}>{nomeEmp(e)}</option>)}</select>
        </Campo>
        <Campo label="Departamento" className="col-span-2">
          <select {...campo('departamento_id')}><option value="">Não informado</option>{departamentos.map(d => <option key={d.id} value={d.id}>{d.nome_departamento}</option>)}</select>
        </Campo>
        {podeTrocar && f.situacao === 'em_uso' && (
          <>
            <CondutorCampo className={`col-span-2 ${trocou ? 'md:col-span-3' : 'md:col-span-4'}`} tipo={tipo} setTipo={setTipo}
              nomeExt={nomeExt} setNomeExt={setNomeExt} func={func} setFunc={setFunc} opcoes={opcoesFunc}
              placeholder={atual && !funcInicial ? atual.funcionario_nome : 'Sem condutor'} emptyLabel="Sem condutor" />
            {trocou && <Campo label="Data da troca *"><input type="date" required max={hojeIso()} value={dataTroca} onChange={e => setDataTroca(e.target.value)} className={inputCls} /></Campo>}
          </>
        )}
        <Campo label="Proprietário" className="col-span-2">
          <select {...campo('proprietario_empresa_id')}>
            <option value="">Não informado</option>
            {/* dono fora das empresas liberadas ao usuário: mantém a opção para não perder o valor ao salvar */}
            {veiculo?.proprietario_empresa_id && !empresas.some(e => e.id === veiculo.proprietario_empresa_id) && <option value={veiculo.proprietario_empresa_id}>Outra empresa do grupo</option>}
            {empresas.map(e => <option key={e.id} value={e.id}>{nomeEmp(e)}</option>)}
            <option value={OUTRO}>Outro (digitar o nome)</option>
          </select>
        </Campo>
        {f.proprietario_empresa_id === OUTRO
          ? <Campo label="Nome do proprietário *" className="col-span-2"><input {...campo('proprietario_nome')} required /></Campo>
          : <div className="hidden md:block md:col-span-2" />}
        <Campo label="Tipo"><select {...campo('tipo')}><option value="proprio">Próprio</option><option value="cedido">Cedido</option></select></Campo>
        <Campo label="Situação"><select {...campo('situacao')}>{Object.entries(SITUACAO).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</select></Campo>
        <Campo label="Rastreador">{selSimNao('rastreador')}</Campo>
        <Campo label="Identificador">{selSimNao('identificador')}</Campo>
        <Campo label="IPVA" className="col-span-2">
          <select value={f.ipva_isento ? 'sim' : 'nao'} onChange={e => setF(p => ({ ...p, ipva_isento: e.target.value === 'sim' }))} className={inputCls}
            title="A isenção por idade (MS mais de 15 anos, SP mais de 20) já é automática; marque só os casos especiais">
            <option value="nao">Paga (isenção por idade é automática)</option><option value="sim">Isento de IPVA (caso especial)</option>
          </select>
        </Campo>
        <Campo label="Código Cobli"><input {...campo('cobli_codigo')} /></Campo>
        <Campo label="Financeiro Cobli"><input {...campo('cobli_financeiro')} /></Campo>
        <Campo label="Código TruckPag"><input {...campo('truckpag_codigo')} /></Campo>
        <Campo label="Custo TruckPag"><input {...campo('truckpag_custo')} /></Campo>
        <Campo label="Observação" className="col-span-2 md:col-span-4"><textarea {...campo('observacao')} rows={2} /></Campo>
      </div>
    </Janela>
  )
}

function TrocarCondutorModal({ veiculo, todos, funcionarios, onFechar, recarregar }) {
  const [func, setFunc] = useState('')
  const [tipo, setTipo] = useState('funcionario')
  const externo = tipo !== 'funcionario'
  const [nomeExt, setNomeExt] = useState('')
  const nomeNorm = nomeExt.trim().toUpperCase()
  const [data, setData] = useState(hojeIso())
  const [obs, setObs] = useState('')
  const [salvando, setSalvando] = useState(false)
  const atual = veiculo.condutor
  const semNovo = atual ? 'Sem condutor (veículo devolvido)' : 'Selecione o funcionário'

  const salvar = async () => {
    if (externo && !nomeNorm) return alert('Atenção: digite o nome do condutor.')
    const novo = externo ? nomeNorm : func
    if (!novo && !atual) return alert('Atenção: selecione o funcionário.')
    if (!novo && !(await confirmar(`Deixar o veículo ${veiculo.placa} sem condutor a partir de ${dataBr(data)}?`))) return
    if (!externo && func && !(await confirmarOutroVeiculo(todos, veiculo.id, func, veiculo.placa))) return
    setSalvando(true)
    try { await trocarCondutor(veiculo.id, externo ? null : func, data, obs, externo ? nomeNorm : null, externo ? tipo : null); await recarregar(); onFechar() }
    catch (e) { alert(`Erro ao trocar o condutor: ${e.message}`) }
    finally { setSalvando(false) }
  }

  return (
    <Janela titulo={`Condutor do veículo ${veiculo.placa}`} largura="w-[480px]" onFechar={onFechar} onSalvar={salvar} salvando={salvando}>
      <div className="space-y-4">
        <p className="text-xs text-slate-600">Condutor atual: <strong>{atual ? `${atual.funcionario_nome} (desde ${dataBr(atual.data_inicio)})` : 'nenhum'}</strong></p>
        <CondutorCampo titulo="Novo condutor" tipo={tipo} setTipo={setTipo} nomeExt={nomeExt} setNomeExt={setNomeExt}
          func={func} setFunc={setFunc} opcoes={funcionarios} placeholder={semNovo} emptyLabel={semNovo} />
        <Campo label="Data da troca *"><input type="date" required max={hojeIso()} value={data} onChange={e => setData(e.target.value)} className={inputCls} /></Campo>
        {(externo ? nomeNorm : func) && <Campo label="Observação"><input value={obs} onChange={e => setObs(e.target.value)} placeholder={externo ? 'Ex.: esposa do diretor' : undefined} className={inputCls} /></Campo>}
      </div>
    </Janela>
  )
}

function DetalheModal({ veiculo: v, empresas, departamentos, onFechar, recarregar }) {
  const { hasAction } = useAuth()
  const podeCorrigir = hasAction('frota/veiculos', 'trocar_condutor')
  const dono = empresas.find(e => e.id === v.proprietario_empresa_id)
  const dados = [
    ['Modelo', v.modelo],
    ['Ano fab./modelo', [v.ano_fabricacao, v.ano_modelo].filter(Boolean).join('/')],
    ['1º emplacamento', dataBr(v.data_emplacamento)],
    ['Loja', v.empresa],
    ['Proprietário', v.proprietario_nome || (dono ? nomeEmp(dono) : v.proprietario_empresa_id && 'Outra empresa do grupo')],
    ['Departamento', departamentos.find(d => d.id === v.departamento_id)?.nome_departamento],
    ['Tipo', v.tipo === 'cedido' ? 'Cedido' : 'Próprio'],
    ['UF da placa', v.uf_placa],
    ['Rastreador', simNaoTexto(v.rastreador)],
    ['Cobli', [v.cobli_codigo, v.cobli_financeiro].filter(Boolean).join(' · ')],
    ['TruckPag', [v.truckpag_codigo, v.truckpag_custo].filter(Boolean).join(' · ')],
    ['Identificador', simNaoTexto(v.identificador)],
  ]
  const remover = async (c) => {
    if (!(await confirmar(`Excluir do histórico o registro de ${c.funcionario_nome}? Use só para corrigir lançamento errado.`))) return
    try { await excluirCondutor(c.id); await recarregar() } catch (e) { alert(`Erro ao excluir: ${e.message}`) }
  }
  return (
    <Janela titulo={`Veículo ${v.placa}`} largura="w-[760px]" onFechar={onFechar}>
      <div className="space-y-5 text-xs">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {dados.map(([l, x]) => <div key={l}><div className="text-[11px] text-slate-500">{l}</div><div className="font-semibold text-slate-800">{x || '—'}</div></div>)}
        </div>
        {v.observacao && <p className="bg-slate-50 border border-slate-200 rounded-md p-2 text-slate-600">{v.observacao}</p>}
        <div>
          <h4 className="font-bold text-slate-800 mb-1">Histórico de condutores</h4>
          <table className="w-full text-left">
            <thead><tr className={theadCls}><th className="p-2">Condutor</th><th className="p-2">Início</th><th className="p-2">Fim</th><th className="p-2">Observação</th>{podeCorrigir && <th className="w-8" />}</tr></thead>
            <tbody className="divide-y divide-slate-100">
              {!v.condutores.length && <tr><td colSpan={5} className="p-3 text-slate-400">Nenhum condutor registrado.</td></tr>}
              {v.condutores.map(c => (
                <tr key={c.id}>
                  <td className="p-2 font-semibold">{c.funcionario_nome}{c.externo && <span className="ml-1 text-[10px] font-semibold text-indigo-600">{rotuloTipoExterno(c.tipo_externo)}</span>}</td>
                  <td className="p-2">{dataBr(c.data_inicio)}</td>
                  <td className="p-2">{c.data_fim ? dataBr(c.data_fim) : <span className="text-green-700 font-semibold">Atual</span>}</td>
                  <td className="p-2 text-slate-500">{c.observacao || '—'}</td>
                  {podeCorrigir && <td><button type="button" title="Excluir registro" onClick={() => remover(c)} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button></td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h4 className="font-bold text-slate-800 mb-1">Histórico de KM</h4>
          <TabelaKm leituras={v.leituras} />
        </div>
      </div>
    </Janela>
  )
}

// Engrenagem antes da placa, igual nas três abas. abrir(tipo, id) é do ControleFrota.
export function EngrenagemVeiculo({ veiculo: v, abrir }) {
  const { hasAction } = useAuth()
  return (
    <PermissionActionButtons engrenagem menuPath="frota/veiculos" onEdit={() => abrir('form', v.id)} onDelete={() => abrir('excluir', v.id)}
      extras={[
        { icon: History, cor: 'text-slate-500', titulo: 'Dados e históricos', descricao: 'Condutores e KM do veículo', onClick: () => abrir('detalhe', v.id) },
        v.situacao === 'em_uso' && hasAction('frota/veiculos', 'trocar_condutor')
          && { icon: UserCheck, cor: 'text-green-600', titulo: 'Trocar condutor', descricao: 'Encerra o atual e registra o novo', onClick: () => abrir('condutor', v.id) },
      ]} />
  )
}

export async function excluirComConfirmacao(v, recarregar) {
  if (!(await confirmar(`Excluir o veículo ${v.placa} com todo o histórico de condutor e KM? Se ele foi vendido, prefira mudar a situação para Vendido.`))) return
  try { await excluirVeiculo(v.id); await recarregar() } catch (e) { alert(`Erro ao excluir o veículo: ${e.message}`) }
}

// modal: { tipo: 'form' | 'condutor' | 'detalhe', id } — form sem id = veículo novo
export function VeiculoModais({ modal, ...props }) {
  const veiculo = modal?.id ? props.todos.find(v => v.id === modal.id) : null
  if (!modal || (modal.id && !veiculo)) return null
  if (modal.tipo === 'form') return <VeiculoForm veiculo={veiculo} {...props} />
  if (modal.tipo === 'condutor') return <TrocarCondutorModal veiculo={veiculo} {...props} />
  return <DetalheModal veiculo={veiculo} {...props} />
}
