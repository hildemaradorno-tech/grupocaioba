import React, { useEffect, useMemo, useState } from 'react'
import { jsPDF } from 'jspdf'
import { FileSearch, Upload } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { SearchCombobox } from '../../components/SearchCombobox'
import logoCaioba from '../../assets/logo-caioba-grupo-pdf.png'
import { Campo, Janela, VerDocumento, comboCls, inputCls, PreviaArquivo } from './FrotaUI'
import {
  ACEITOS, MESES, anexarDocMulta, escolherArquivo, conferirDocMulta, dataBr, dataHoraBr, hojeIso, linkDocMulta, moeda, registrarVale, salvarMulta,
  codigoTexto, lerCodigoInfracao, lerInfracoes, salvarInfracaoManual, valorInfracao, rotuloTipoExterno,
} from './frotaService'
import { TipoCondutor } from './VeiculoModais'

// Controle de Frota › Multas (10/12/2026): cadastro, documentos com conferência por outra pessoa e o vale (um por multa).
// Regras gravadas no banco (frota_multas.sql) e no backend (routes/frotaMultas.js).
// Documentos que não passam por conferência: anexou = vale (10/12/2026)
export const SEM_CONFERENCIA = ['identificacao', 'vale', 'pagamento']
export const DOCS = {
  notificacao: 'Notificação de autuação',
  identificacao: 'Notificação com a identificação do condutor',
  pagamento: 'Comprovante de pagamento',
  vale: 'Vale assinado',
}
const cor = { verde: 'bg-green-50 text-green-700 border-green-200', vermelho: 'bg-red-50 text-red-700 border-red-200', amarelo: 'bg-amber-50 text-amber-700 border-amber-200',
  azul: 'bg-blue-50 text-blue-700 border-blue-200', cinza: 'bg-slate-100 text-slate-600 border-slate-200', roxo: 'bg-purple-50 text-purple-700 border-purple-200', indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200' }
export const ST_IDENT = {
  identificada: { label: 'Identificado', cor: cor.verde }, dispensada: { label: 'Empresa assume', cor: cor.cinza }, vencido: { label: 'Prazo vencido', cor: cor.vermelho },
  a_vencer: { label: 'Identificar já', cor: cor.amarelo }, no_prazo: { label: 'No prazo', cor: cor.azul }, sem_prazo: { label: 'Sem prazo', cor: cor.roxo },
}
export const ST_PAG = {
  pago: { label: 'Pago', cor: cor.verde }, sem_boleto: { label: 'Sem boleto', cor: cor.cinza }, vencido: { label: 'Vencido', cor: cor.vermelho },
  a_vencer: { label: 'A vencer', cor: cor.amarelo }, no_prazo: { label: 'No prazo', cor: cor.azul },
}
export const ST_VALE = {
  assinado: { label: 'Assinado', cor: cor.verde }, aguardando_assinatura: { label: 'Aguardando assinatura', cor: cor.amarelo },
  pendente: { label: 'A gerar', cor: cor.indigo }, dispensado: { label: 'Sem vale', cor: cor.cinza },
}
export const GRAVIDADE = { leve: 'Leve', media: 'Média', grave: 'Grave', gravissima: 'Gravíssima' }
// identificada só conclui com o protocolo da notificação informado (10/12/2026)
export const concluida = (m) => (m.status_identificacao === 'dispensada' || (m.status_identificacao === 'identificada' && !!m.protocolo_numero)) && m.status_pagamento === 'pago' && ['assinado', 'dispensado'].includes(m.status_vale)

export const dias = (n) => (n == null ? null : n === 0 ? 'Vence hoje' : n < 0 ? `Há ${-n} dia(s)` : `Em ${n} dia(s)`)
// Documento que vale para a multa/tipo: o aguardando ou conferido; sem eles, o último recusado
export const docDe = (m, tipo) => {
  const ds = (m.anexos || []).filter(a => a.tipo === tipo)
  return ds.find(a => ['aguardando', 'aprovado'].includes(a.status)) || ds[0] || null
}

// Condutor pelo histórico do veículo na data da infração
export function condutorNaData(veiculo, data) {
  if (!veiculo || !data) return null
  return (veiculo.condutores || []).filter(c => c.data_inicio <= data && (!c.data_fim || c.data_fim >= data))
    .sort((a, b) => b.data_inicio.localeCompare(a.data_inicio))[0] || null
}

const VAZIO = {
  veiculo_id: '', auto_infracao: '', orgao: '', data_infracao: '', hora_infracao: '', local: '', codigo_infracao: '', descricao: '', gravidade: '', pontos: '', valor: '',
  prazo_identificacao: '', prazo_defesa: '', responsavel: 'funcionario', funcionario_id: '', funcionario_nome: '', condutor_externo: false, condutor_tipo: '', vencimento_boleto: '', valor_boleto: '', observacao: '',
}
const PONTOS = { leve: 3, media: 4, grave: 5, gravissima: 7 }

// Código da infração: digita 746-3/0 (ou 74630) e vem descrição, artigo, gravidade, pontos e valor da tabela frota_infracoes.
// Código que não está na tabela: cadastra aqui (fica salvo para as próximas multas).
function CodigoInfracao({ texto, onTexto, infracoes, achada, candidatos, novo, setNovo, onDesdobramento }) {
  const parsed = lerCodigoInfracao(texto)
  return (
    <div className="col-span-2 flex flex-col gap-1">
      <span className="text-[11px] font-bold text-slate-500">Código da infração</span>
      <div className="flex items-start gap-3">
        <input value={texto} onChange={e => onTexto(e.target.value)} placeholder="Ex.: 746-3/0 (código e desdobramento)" className={`${inputCls} w-[220px] shrink-0`} />
        {achada && (
          <div className="flex-1 text-[11px] rounded-md border border-green-200 bg-green-50 p-2 text-green-900 space-y-0.5">
            <div className="font-semibold">{achada.descricao}</div>
            <div>{[achada.amparo_legal && `Art. ${achada.amparo_legal} do CTB`, achada.infrator, achada.gravidade && `${GRAVIDADE[achada.gravidade]}${Number(achada.multiplicador) !== 1 ? ` ${Number(achada.multiplicador).toLocaleString('pt-BR')}X` : ''}`,
              achada.pontos != null && `${achada.pontos} pontos`, valorInfracao(achada) != null && moeda(valorInfracao(achada))].filter(Boolean).join(' · ')}</div>
            {achada.origem === 'manual' && <div className="text-amber-700">Código cadastrado no portal (não veio da tabela oficial).</div>}
          </div>
        )}
      </div>
      {!infracoes && <span className="text-[11px] text-slate-400">Carregando a tabela de códigos...</span>}
      {infracoes && parsed && !achada && candidatos.length > 1 && (
        <div className="text-[11px] text-slate-600 space-y-1">
          <div>Este código tem mais de um desdobramento. Escolha:</div>
          {candidatos.map(c => (
            <button key={c.desdobramento} type="button" onClick={() => onDesdobramento(c.desdobramento)} className="block text-left text-blue-600 hover:underline">
              {codigoTexto(c.codigo, c.desdobramento)} — {c.descricao}
            </button>
          ))}
        </div>
      )}
      {infracoes && parsed && !candidatos.length && (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-2 space-y-2">
          <div className="text-[11px] text-amber-800">Código {codigoTexto(parsed.codigo, parsed.desdobramento ?? 0)} não está na tabela oficial. Preencha uma vez e ele fica salvo para as próximas multas.</div>
          <input value={novo.descricao} onChange={e => setNovo(p => ({ ...p, descricao: e.target.value }))} placeholder="Descrição da infração *" className={inputCls} />
          <div className="flex gap-2">
            <select value={novo.gravidade} onChange={e => setNovo(p => ({ ...p, gravidade: e.target.value }))} className={inputCls}>
              <option value="">Gravidade</option>{Object.entries(GRAVIDADE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <input type="number" min="0.5" step="0.5" value={novo.multiplicador} onChange={e => setNovo(p => ({ ...p, multiplicador: e.target.value }))} title="Multiplicador (1 = normal; 3 = 3X...)" className={`${inputCls} w-24`} />
            <input value={novo.amparo_legal} onChange={e => setNovo(p => ({ ...p, amparo_legal: e.target.value }))} placeholder="Artigo do CTB" className={inputCls} />
          </div>
          {novo.gravidade && <div className="text-[11px] text-slate-600">{PONTOS[novo.gravidade]} pontos · {moeda(valorInfracao({ gravidade: novo.gravidade, multiplicador: novo.multiplicador || 1 }))}</div>}
        </div>
      )}
    </div>
  )
}

const rotuloFunc = (o) => [o.nome_funcionario, o.cargo_nome, o.empresa_nome].filter(Boolean).join(' · ')

// Dois momentos (10/12/2026): "cadastro" quando a multa chega (veículo, auto, órgão, valor, prazo) e "identificar",
// aberto pela coluna Identificação depois que o documento chega (condutor, responsável, boleto, notificação).
export function MultaForm({ multa, veiculos, funcionarios, onFechar, recarregar, modo = 'cadastro' }) {
  const identificar = modo === 'identificar'
  const temNotificacao = multa && ['aguardando', 'aprovado'].includes(docDe(multa, 'identificacao')?.status)
  const [f, setF] = useState(() => (multa ? Object.fromEntries(Object.keys(VAZIO).map(k => [k, multa[k] ?? VAZIO[k]])) : VAZIO))
  const [arquivo, setArquivo] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const campo = (k) => ({ value: f[k], onChange: e => setF(p => ({ ...p, [k]: e.target.value })), className: inputCls })
  const veiculo = veiculos.find(v => v.id === f.veiculo_id)
  // sugestão: pelo histórico na data da infração (multa antiga que tem a data) ou o condutor atual do veículo
  const sugerido = f.data_infracao ? condutorNaData(veiculo, f.data_infracao) : veiculo?.condutor || null
  // condutor gravado que saiu da lista de ativos continua aparecendo
  const opcoesFunc = multa?.funcionario_id && !funcionarios.some(o => o.id === multa.funcionario_id)
    ? [{ id: multa.funcionario_id, nome_funcionario: multa.funcionario_nome }, ...funcionarios] : funcionarios
  const opcoesVeic = useMemo(() => [...veiculos].sort((a, b) => a.placa.localeCompare(b.placa)), [veiculos])

  // código da infração (só no cadastro)
  const [infracoes, setInfracoes] = useState(null)
  const [codTexto, setCodTexto] = useState(f.codigo_infracao || '')
  const [novo, setNovo] = useState({ descricao: '', gravidade: '', multiplicador: 1, amparo_legal: '' })
  useEffect(() => { if (!identificar) lerInfracoes().then(setInfracoes).catch(() => setInfracoes([])) }, [identificar])
  const parsed = lerCodigoInfracao(codTexto)
  const candidatos = parsed && infracoes ? infracoes.filter(i => i.codigo === parsed.codigo) : []
  const achada = parsed ? (parsed.desdobramento != null ? candidatos.find(c => c.desdobramento === parsed.desdobramento) : candidatos.length === 1 ? candidatos[0] : null) || null : null
  // ao digitar um código achado, preenche descrição, gravidade, pontos e valor (sem apagar o que já veio de uma multa salva)
  const mudarCodigo = (t) => {
    setCodTexto(t)
    const p = lerCodigoInfracao(t)
    const cs = p && infracoes ? infracoes.filter(i => i.codigo === p.codigo) : []
    const a = p ? (p.desdobramento != null ? cs.find(c => c.desdobramento === p.desdobramento) : cs.length === 1 ? cs[0] : null) : null
    if (a) setF(x => ({ ...x, codigo_infracao: codigoTexto(a.codigo, a.desdobramento), descricao: a.descricao, gravidade: a.gravidade || '', pontos: a.pontos ?? '', valor: valorInfracao(a) ?? x.valor }))
    else setF(x => ({ ...x, codigo_infracao: t.trim() }))
  }

  const salvar = async () => {
    if (!f.veiculo_id) return alert('Atenção: escolha o veículo.')
    let extra = {}
    if (!identificar && parsed && infracoes && !candidatos.length) {
      if (!novo.descricao.trim()) return alert('Atenção: o código da infração não está na tabela. Informe a descrição para cadastrá-lo.')
      const linha = { codigo: parsed.codigo, desdobramento: parsed.desdobramento ?? 0, descricao: novo.descricao.trim(), amparo_legal: novo.amparo_legal.trim() || null,
        gravidade: novo.gravidade || null, pontos: novo.gravidade ? PONTOS[novo.gravidade] : null, multiplicador: Number(novo.multiplicador) || 1 }
      try { await salvarInfracaoManual(linha) } catch (e) { return alert(`Erro ao cadastrar o código da infração: ${e.message}`) }
      extra = { codigo_infracao: codigoTexto(linha.codigo, linha.desdobramento), descricao: linha.descricao, gravidade: linha.gravidade, pontos: linha.pontos,
        valor: f.valor === '' || f.valor == null ? valorInfracao(linha) : Number(f.valor) }
    } else if (!identificar && parsed && !achada && candidatos.length > 1) return alert('Atenção: escolha o desdobramento do código da infração.')
    const func = opcoesFunc.find(o => o.id === f.funcionario_id)
    const ext = f.responsavel === 'funcionario' && f.condutor_externo
    if (ext && !String(f.funcionario_nome || '').trim()) return alert(`Atenção: digite o nome do condutor (${rotuloTipoExterno(f.condutor_tipo)}).`)
    const num = (v) => (v === '' || v == null ? null : Number(v))
    const dados = {
      ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'string' ? (v.trim() || null) : v])),
      auto_infracao: f.auto_infracao.trim().toUpperCase(), orgao: String(f.orgao || '').trim().toUpperCase() || null, pontos: num(f.pontos), valor: num(f.valor), valor_boleto: num(f.valor_boleto),
      funcionario_id: f.responsavel === 'funcionario' && !ext ? (f.funcionario_id || null) : null,
      funcionario_nome: ext ? String(f.funcionario_nome).trim().toUpperCase() : f.responsavel === 'funcionario' ? (func?.nome_funcionario || null) : null,
      condutor_externo: ext,
      condutor_tipo: ext ? (f.condutor_tipo || 'terceiro') : null,
      ...extra,
    }
    setSalvando(true)
    try {
      const salvo = await salvarMulta(multa?.id, dados)
      if (arquivo) {
        try { await anexarDocMulta(salvo.id, 'identificacao', arquivo) }
        catch (e) { alert(`Atenção: a multa foi gravada, mas a notificação não foi anexada: ${e.message}`) }
      }
      await recarregar()
      onFechar()
    } catch (e) { alert(`Erro ao salvar a multa: ${e.message}`) } finally { setSalvando(false) }
  }

  // Condutor: já no Incluir multa (vem o condutor atual do veículo) e de novo na identificação, para confirmar ou trocar
  const blocoCondutor = (
        <div className={`flex flex-col gap-1 col-span-2 ${f.responsavel === 'empresa' ? 'opacity-50' : ''}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-500">Condutor</span>
            {f.responsavel === 'funcionario' && (
              <TipoCondutor tipo={f.condutor_externo ? (f.condutor_tipo || 'terceiro') : 'funcionario'}
                setTipo={t => setF(p => ({ ...p, condutor_externo: t !== 'funcionario', condutor_tipo: t === 'funcionario' ? '' : t, funcionario_id: '', funcionario_nome: '' }))} />
            )}
          </div>
          {f.responsavel === 'funcionario' && f.condutor_externo
            ? <input value={f.funcionario_nome || ''} onChange={e => setF(p => ({ ...p, funcionario_nome: e.target.value.toUpperCase() }))} placeholder={`Nome completo do condutor (${rotuloTipoExterno(f.condutor_tipo)}) — sem vale`} className={`${inputCls} uppercase`} />
            : <SearchCombobox value={f.funcionario_id} onChange={id => setF(p => ({ ...p, funcionario_id: id || '' }))} opcoes={opcoesFunc} buttonClassName={comboCls}
            disabled={f.responsavel === 'empresa'} placeholder={f.responsavel === 'empresa' ? 'Empresa assume' : 'Não identificado'} emptyOptionLabel="Não identificado"
            searchPlaceholder="Digite o nome" notFoundLabel="Nenhum funcionário ativo encontrado. Se não for funcionário, marque Terceiro ou PJ."
            getLabel={rotuloFunc} getSearchText={o => `${o.nome_funcionario} ${o.empresa_nome || ''}`} />}
          {f.responsavel === 'funcionario' && sugerido && (sugerido.externo ? !(f.condutor_externo && f.funcionario_nome === sugerido.funcionario_nome) : (f.condutor_externo || sugerido.funcionario_id !== f.funcionario_id)) && (
            <span className="text-[11px] text-slate-600">{f.data_infracao ? `Pelo histórico, em ${dataBr(f.data_infracao)} o condutor era` : 'Condutor atual do veículo:'} <strong>{sugerido.funcionario_nome}</strong>.{' '}
              {(sugerido.funcionario_id || sugerido.externo) && <button type="button" onClick={() => setF(p => (sugerido.externo
                ? { ...p, condutor_externo: true, condutor_tipo: sugerido.tipo_externo || 'terceiro', funcionario_id: '', funcionario_nome: sugerido.funcionario_nome }
                : { ...p, condutor_externo: false, condutor_tipo: '', funcionario_id: sugerido.funcionario_id, funcionario_nome: '' }))} className="font-semibold text-blue-600 hover:underline">Usar</button>}
            </span>
          )}
        </div>
  )

  // Cadastro enxuto (pedido de 10/12/2026): só os campos que o usuário usa; os demais continuam no banco
  return (
    <Janela titulo={identificar ? `Identificar condutor — ${multa.placa} — auto ${multa.auto_infracao}` : multa ? `Editar multa ${multa.auto_infracao}` : 'Incluir multa'}
      largura="w-[800px]" onFechar={onFechar} onSalvar={salvar} salvando={salvando}>
      <div className="grid grid-cols-2 gap-3">
        {!identificar && <>
        <div className="flex flex-col gap-1 col-span-2">
          <span className="text-[11px] font-bold text-slate-500">Veículo *</span>
          <SearchCombobox value={f.veiculo_id} onChange={id => setF(p => {
            const atual = veiculos.find(v => v.id === id)?.condutor
            return { ...p, veiculo_id: id || '', ...(!multa && atual?.funcionario_id ? { funcionario_id: atual.funcionario_id, condutor_externo: false, condutor_tipo: '', funcionario_nome: '' } : {}),
              ...(!multa && atual?.externo ? { funcionario_id: '', condutor_externo: true, condutor_tipo: atual.tipo_externo || 'terceiro', funcionario_nome: atual.funcionario_nome } : {}) }
          })} opcoes={opcoesVeic} buttonClassName={comboCls}
            placeholder="Escolha a placa" searchPlaceholder="Digite a placa ou o modelo" notFoundLabel="Nenhum veículo encontrado"
            getLabel={v => `${v.placa} · ${v.modelo}`} getSearchText={v => `${v.placa} ${v.modelo}`} />
        </div>
        <Campo label="Auto de infração *"><input {...campo('auto_infracao')} required onChange={e => setF(p => ({ ...p, auto_infracao: e.target.value.toUpperCase() }))} /></Campo>
        <Campo label="Órgão autuador"><input {...campo('orgao')} placeholder="Ex.: DETRAN-MS, PRF" onChange={e => setF(p => ({ ...p, orgao: e.target.value.toUpperCase() }))} /></Campo>
        <CodigoInfracao texto={codTexto} onTexto={mudarCodigo} infracoes={infracoes} achada={achada} candidatos={candidatos} novo={novo} setNovo={setNovo}
          onDesdobramento={d => mudarCodigo(codigoTexto(parsed.codigo, d))} />
        <div className="col-span-2 grid grid-cols-3 gap-3">
          <Campo label="Valor da multa (R$)"><input {...campo('valor')} type="number" min="0" step="0.01" /></Campo>
          <Campo label="Prazo p/ identificar condutor"><input {...campo('prazo_identificacao')} type="date" /></Campo>
          <Campo label="Responsável">
            <select {...campo('responsavel')}><option value="funcionario">Condutor (identifica; vale só para funcionário)</option><option value="empresa">Empresa assume (sem identificação e sem vale)</option></select>
          </Campo>
        </div>
        {blocoCondutor}
        </>}
        {identificar && <>
        <p className="col-span-2 text-xs text-slate-600">
          {multa.orgao || 'Órgão não informado'} · valor {moeda(multa.valor)} · prazo para identificar {dataBr(multa.prazo_identificacao)}
          {f.responsavel === 'empresa' && <> · <strong>empresa assume</strong> (para mudar, edite a multa no lápis)</>}
        </p>
        {blocoCondutor}
        {temNotificacao
          ? <p className="col-span-2 text-[11px] text-green-700">A notificação já está anexada (coluna Notificação). Para trocar, recuse a atual na conferência.</p>
          : <Campo label="Notificação com o formulário de identificação assinado (PDF, JPG ou PNG, até 2 MB)" className="col-span-2"><input type="file" accept={ACEITOS} onChange={e => escolherArquivo(e, setArquivo)} className={inputCls} /></Campo>}
        {arquivo && <PreviaArquivo arquivo={arquivo} className="col-span-2" />}
        </>}
      </div>
    </Janela>
  )
}

function AnexarModal({ multa, tipo, onFechar, recarregar }) {
  const [arquivo, setArquivo] = useState(null)
  const [obs, setObs] = useState('')
  const [salvando, setSalvando] = useState(false)
  const atual = docDe(multa, tipo)
  const salvar = async () => {
    if (!arquivo) return
    setSalvando(true)
    try { await anexarDocMulta(multa.id, tipo, arquivo, obs); await recarregar(); onFechar(); alert(SEM_CONFERENCIA.includes(tipo) ? ({ vale: 'Vale assinado salvo.', pagamento: 'Comprovante de pagamento salvo.' }[tipo] || 'Documento salvo.') : 'Documento enviado. Agora falta a conferência.') }
    catch (e) { alert(`Erro ao anexar: ${e.message}`) } finally { setSalvando(false) }
  }
  return (
    <Janela titulo={`${DOCS[tipo]} — ${multa.placa} — auto ${multa.auto_infracao}`} largura="w-[480px]" onFechar={onFechar} onSalvar={salvar} salvando={salvando} textoSalvar={SEM_CONFERENCIA.includes(tipo) ? 'Salvar' : 'Enviar para conferência'}>
      <div className="space-y-4">
        {tipo === 'identificacao' && <p className="text-xs text-slate-600">Anexe o formulário de identificação assinado com o comprovante de envio/protocolo, ou o comprovante da indicação feita no app/portal.</p>}
        {tipo === 'vale' && <p className="text-xs text-slate-600">Anexe o vale gerado pelo portal, assinado pelo funcionário.</p>}
        {SEM_CONFERENCIA.includes(tipo) && ['aguardando', 'aprovado'].includes(atual?.status) && <p className="text-xs text-amber-700">Já existe um arquivo anexado. O novo vai substituí-lo.</p>}
        {!SEM_CONFERENCIA.includes(tipo) && atual?.status === 'aguardando' && <p className="text-xs text-amber-700">Já existe um documento aguardando conferência. O novo vai substituí-lo.</p>}
        {atual?.status === 'recusado' && <p className="text-xs text-red-700">Último documento recusado: {atual.motivo_recusa}</p>}
        <Campo label="Arquivo PDF, JPG ou PNG (até 2 MB) *"><input type="file" required accept={ACEITOS} onChange={e => escolherArquivo(e, setArquivo)} className={inputCls} /></Campo>
      {arquivo && <PreviaArquivo arquivo={arquivo} className="col-span-2" />}
        <Campo label="Observação"><input value={obs} onChange={e => setObs(e.target.value)} className={inputCls} /></Campo>
      </div>
    </Janela>
  )
}

function DocumentoModal({ multa, tipo, onFechar, recarregar }) {
  const { user, hasAction, isAdminEfetivo } = useAuth()
  const semConferencia = SEM_CONFERENCIA.includes(tipo) // anexou = identificado / assinado (10/12/2026)
  const podeConferir = hasAction('frota/multas', 'conferir') && !semConferencia
  const d = docDe(multa, tipo)
  const [link, setLink] = useState(null)
  const [erro, setErro] = useState('')
  const [recusando, setRecusando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [salvando, setSalvando] = useState(false)
  useEffect(() => {
    let vivo = true
    linkDocMulta(d.id).then(l => vivo && setLink(l)).catch(e => vivo && setErro(e.message))
    return () => { vivo = false }
  }, [d.id])
  const aguardando = d.status === 'aguardando'
  const precisaOutro = (d.criado_por || '').toLowerCase() === (user?.email || '').toLowerCase() && !isAdminEfetivo
  const decidir = async (aprovar) => {
    if (!aprovar && !motivo.trim()) return alert('Atenção: informe o motivo da recusa.')
    setSalvando(true)
    try { await conferirDocMulta(d.id, aprovar, motivo); await recarregar(); onFechar() }
    catch (e) { alert(`Erro ao gravar a conferência: ${e.message}`) } finally { setSalvando(false) }
  }
  const btn = 'px-3 py-1.5 rounded-md text-xs font-semibold text-white shadow-sm disabled:opacity-50'
  const acoes = podeConferir && d.status !== 'recusado' && (recusando
    ? <button type="button" disabled={salvando} onClick={() => decidir(false)} className={`${btn} bg-red-600 hover:bg-red-700`}>Confirmar recusa</button>
    : (
      <>
        <button type="button" onClick={() => setRecusando(true)} className="px-3 py-1.5 rounded-md text-xs font-semibold text-red-600 hover:bg-red-50">{aguardando ? 'Recusar' : 'Cancelar conferência'}</button>
        {aguardando && <button type="button" disabled={salvando || !link || precisaOutro} title={precisaOutro ? 'Quem anexou não pode conferir' : undefined} onClick={() => decidir(true)} className={`${btn} bg-green-600 hover:bg-green-700 disabled:cursor-not-allowed`}>Conferido</button>}
      </>
    ))
  const confira = {
    notificacao: `Confira se a notificação é do veículo ${multa.placa} e do auto ${multa.auto_infracao}, e se os dados cadastrados batem com ela.`,
    identificacao: `Confira se o condutor indicado é ${multa.funcionario_nome || '(sem condutor no cadastro)'}, se está assinado e se foi enviado/protocolado dentro do prazo.`,
    pagamento: `Confira se o pagamento é do auto ${multa.auto_infracao} e se o valor e a data batem.`,
    vale: `Confira se o vale é de ${multa.funcionario_nome || '—'}, no valor de ${moeda(multa.vale_valor)}, e se está assinado.`,
  }[tipo]
  return (
    <Janela titulo={`${DOCS[tipo]} — ${multa.placa} — auto ${multa.auto_infracao}`} largura="w-[860px]" onFechar={onFechar} acoes={acoes}>
      <div className="space-y-3 text-xs text-slate-700">
        <p>Anexado por <strong>{d.criado_por}</strong> em {dataHoraBr(d.criado_em)}.
          {d.conferido_por && <> {d.status === 'aprovado' ? 'Conferido' : 'Recusado'} por <strong>{d.conferido_por}</strong> em {dataHoraBr(d.conferido_em)}.</>}</p>
        {!semConferencia && <p className="text-amber-700">{confira}</p>}
        {d.observacao && <p className="text-slate-600">Observação: {d.observacao}</p>}
        {d.motivo_recusa && <p className="text-red-700">Motivo da recusa: {d.motivo_recusa}</p>}
        {aguardando && podeConferir && precisaOutro && <p className="text-amber-700">Você anexou este documento, então a conferência precisa ser de outra pessoa.</p>}
        {recusando && <Campo label="Motivo da recusa *"><input autoFocus value={motivo} onChange={e => setMotivo(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} className={inputCls} /></Campo>}
        {erro && <p className="text-red-700">Erro ao abrir o documento: {erro}</p>}
        <VerDocumento link={link} titulo={DOCS[tipo]} />
      </div>
    </Janela>
  )
}

// Botões de um documento da multa
export function CelulaDoc({ multa, tipo, abrirDoc, somenteVer = false }) {
  const { hasAction } = useAuth()
  const d = docDe(multa, tipo)
  const podeAnexar = !somenteVer && hasAction('frota/multas', 'anexar') && d?.status !== 'aprovado'
    && !(multa.responsavel === 'empresa' && ['identificacao', 'vale'].includes(tipo)) && !(tipo === 'vale' && !multa.vale_gerado_em)
  const podeConferir = hasAction('frota/multas', 'conferir')
  if (!d && !podeAnexar) return <span className="text-slate-300">—</span>
  return (
    <div className="flex flex-col items-start gap-0.5">
      {d && (
        <button type="button" onClick={() => abrirDoc('documento', multa, tipo)}
          className={`inline-flex items-center gap-1 font-semibold hover:underline ${d.status === 'aguardando' ? 'text-indigo-700' : d.status === 'recusado' ? 'text-red-600' : 'text-green-700'}`}>
          <FileSearch className="h-3.5 w-3.5" />{d.status === 'aguardando' ? (podeConferir ? 'Conferir' : 'Aguardando conferência') : d.status === 'recusado' ? 'Recusado' : 'Ver'}
        </button>
      )}
      {podeAnexar && (
        <button type="button" onClick={() => abrirDoc('anexar', multa, tipo)} className="inline-flex items-center gap-1 text-slate-600 hover:text-blue-700"><Upload className="h-3.5 w-3.5" /> {d?.status === 'aguardando' ? 'Substituir' : 'Anexar'}</button>
      )}
    </div>
  )
}

// { tipo: 'anexar' | 'documento', multa, doc } — a multa é buscada de novo na lista ao recarregar (quem chama passa a atual)
export function JanelaDocMulta({ janela, onFechar, recarregar }) {
  if (janela?.tipo === 'anexar') return <AnexarModal multa={janela.multa} tipo={janela.doc} onFechar={onFechar} recarregar={recarregar} />
  if (janela?.tipo === 'documento' && docDe(janela.multa, janela.doc)) return <DocumentoModal multa={janela.multa} tipo={janela.doc} onFechar={onFechar} recarregar={recarregar} />
  return null
}

// ── Vale (modelo da empresa: logo, Filial, Funcionário, Período, Valor, Referência, De acordo) ──
// carrega a logo e recorta a margem branca/transparente; o fundo transparente vira branco
const logoRecortada = (url) => new Promise((resolve, reject) => {
  const img = new Image()
  img.onerror = reject
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0)
    const { data } = ctx.getImageData(0, 0, c.width, c.height)
    let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const i = (y * c.width + x) * 4
      if (data[i + 3] > 20 && (data[i] < 235 || data[i + 1] < 235 || data[i + 2] < 235)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
    }
    if (x1 < 0) { x0 = 0; y0 = 0; x1 = c.width - 1; y1 = c.height - 1 }
    const w = x1 - x0 + 1, h = y1 - y0 + 1
    const r = document.createElement('canvas'); r.width = w; r.height = h
    const rc = r.getContext('2d'); rc.fillStyle = '#fff'; rc.fillRect(0, 0, w, h); rc.drawImage(c, x0, y0, w, h, 0, 0, w, h)
    resolve({ url: r.toDataURL('image/jpeg', 0.95), proporcao: h / w })
  }
  img.src = url
})
export const periodoTexto = (iso) => (iso ? `${MESES[Number(iso.slice(5, 7)) - 1].toUpperCase()}/${iso.slice(0, 4)}` : '')

// baixar = false devolve o arquivo, para mostrar na tela (Visualizar vale)
export async function gerarValePdf(multa, baixar = true) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  try { // logo centralizada no topo (10/12/2026)
    const logo = await logoRecortada(logoCaioba)
    const largura = 90, altura = Math.min(largura * logo.proporcao, 45)
    doc.addImage(logo.url, 'JPEG', 105 - (altura / logo.proporcao) / 2, 14, altura / logo.proporcao, altura)
  } catch { /* sem logo, segue */ }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(30)
  doc.text('VALE', 105, 70, { align: 'center' })
  const referencia = [
    `MULTA AUTO ${multa.auto_infracao}${multa.orgao ? ` (${multa.orgao.toUpperCase()})` : ''} - ${moeda(multa.vale_valor)}`,
    `PLACA ${multa.placa}${multa.data_infracao ? ` - INFRAÇÃO EM ${dataBr(multa.data_infracao)}${multa.hora_infracao ? ` ${String(multa.hora_infracao).slice(0, 5)}` : ''}` : ''}`,
    ...(multa.descricao ? [multa.descricao.toUpperCase()] : []),
    ...(multa.vale_observacao ? [`OBS.: ${multa.vale_observacao.toUpperCase()}`] : []),
  ]
  const linhas = [
    ['Filial', [String(multa.vale_filial || '').toUpperCase()]],
    ['Funcionário', [String(multa.funcionario_nome || '').toUpperCase()]],
    ['Período', [periodoTexto(multa.vale_periodo)]],
    ['Valor', [moeda(multa.vale_valor)]],
    ['Referência', referencia],
  ]
  let y = 85
  doc.setFontSize(11)
  for (const [rotulo, valores] of linhas) {
    const quebradas = valores.flatMap(v => doc.splitTextToSize(v, 108))
    const h = Math.max(10, quebradas.length * 5.5 + 4.5)
    doc.setDrawColor(90); doc.setFillColor(225, 225, 225)
    doc.rect(20, y, 55, h, 'FD'); doc.rect(75, y, 115, h)
    doc.setFont('helvetica', 'normal'); doc.text(rotulo, 23, y + 6.5)
    doc.setFont('helvetica', 'bold'); doc.text(quebradas, 78, y + 6.5)
    y += h + 6
  }
  y += 22
  doc.setFont('helvetica', 'normal'); doc.setFontSize(14)
  doc.text('De acordo:', 20, y)
  doc.line(48, y + 1, 190, y + 1)
  doc.setFontSize(10)
  doc.text(String(multa.funcionario_nome || '').toUpperCase(), 48, y + 7)
  doc.text('Data: ____/____/________', 20, y + 22)
  const nome = `Vale ${multa.funcionario_nome || ''} - multa ${multa.auto_infracao}.pdf`.replace(/[\\/:*?"<>|]/g, '-')
  if (!baixar) return new File([doc.output('blob')], nome, { type: 'application/pdf' })
  doc.save(nome)
}

// Protocolo da notificação de identificação: sem anexo; aceita = número e data, recusada = motivo (11/12/2026)
export function ProtocoloModal({ multa, onFechar, recarregar }) {
  const [resultado, setResultado] = useState(multa.protocolo_recusa ? 'recusada' : multa.protocolo_numero ? 'aceita' : '')
  const [numero, setNumero] = useState(multa.protocolo_numero || '')
  const [data, setData] = useState(multa.protocolo_data || '')
  const [motivo, setMotivo] = useState(multa.protocolo_recusa || '')
  const [salvando, setSalvando] = useState(false)
  const salvar = async () => {
    const aceita = resultado === 'aceita'
    if (!resultado) return alert('Atenção: selecione se a notificação foi aceita ou recusada.')
    if (aceita && (!numero.trim() || !data)) return alert('Atenção: informe o número e a data do protocolo.')
    if (aceita && data > hojeIso()) return alert('Atenção: a data do protocolo não pode ser futura.')
    if (!aceita && !motivo.trim()) return alert('Atenção: informe o motivo da recusa.')
    setSalvando(true)
    try {
      await salvarMulta(multa.id, aceita
        ? { protocolo_numero: numero.trim().toUpperCase(), protocolo_data: data, protocolo_recusa: null }
        : { protocolo_numero: null, protocolo_data: null, protocolo_recusa: motivo.trim() })
      await recarregar(); onFechar()
    } catch (e) { alert(`Erro ao gravar o protocolo: ${e.message}`) } finally { setSalvando(false) }
  }
  return (
    <Janela titulo={`Protocolo da notificação — ${multa.placa} — auto ${multa.auto_infracao}`} largura="w-[480px]" onFechar={onFechar} onSalvar={salvar} salvando={salvando}>
      <div className="space-y-4">
        <p className="text-xs text-slate-600">Informe a resposta do órgão autuador à notificação com a identificação do condutor.</p>
        <Campo label="Resultado *">
          <select required autoFocus value={resultado} onChange={e => setResultado(e.target.value)} className={inputCls}>
            <option value="">Selecione...</option>
            <option value="aceita">Notificação aceita</option>
            <option value="recusada">Notificação recusada</option>
          </select>
        </Campo>
        {resultado === 'aceita' && (
          <div className="grid grid-cols-2 gap-3">
            <Campo label="Número do protocolo *"><input required value={numero} onChange={e => setNumero(e.target.value.toUpperCase())} className={inputCls} /></Campo>
            <Campo label="Data do protocolo *"><input type="date" required max={hojeIso()} value={data} onChange={e => setData(e.target.value)} className={inputCls} /></Campo>
          </div>
        )}
        {resultado === 'recusada' && (
          <Campo label="Motivo da recusa *"><textarea required rows={4} maxLength={1000} value={motivo} onChange={e => setMotivo(e.target.value)} className={inputCls} /></Campo>
        )}
      </div>
    </Janela>
  )
}

export function ValeModal({ multa, funcionarios, onFechar, recarregar }) {
  const func = funcionarios.find(o => o.id === multa.funcionario_id)
  const mesSeguinte = () => { const [a, m] = hojeIso().split('-').map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}` }
  const [periodo, setPeriodo] = useState(multa.vale_periodo ? multa.vale_periodo.slice(0, 7) : mesSeguinte())
  const [valor, setValor] = useState(multa.vale_valor ?? multa.valor_boleto ?? multa.valor ?? '')
  const [filial, setFilial] = useState(multa.vale_filial || func?.empresa_nome || multa.loja || '')
  const [observacao, setObservacao] = useState(multa.vale_observacao || '')
  const [salvando, setSalvando] = useState(false)
  const jaGerado = !!multa.vale_gerado_em
  const salvar = async () => {
    setSalvando(true)
    try {
      await registrarVale(multa.id, periodo, Number(valor), filial, observacao.trim())
      await gerarValePdf({ ...multa, vale_periodo: `${periodo}-01`, vale_valor: Number(valor), vale_filial: filial, vale_observacao: observacao.trim() })
      await recarregar()
      onFechar()
    } catch (e) { alert(`Erro ao gerar o vale: ${e.message}`) } finally { setSalvando(false) }
  }
  return (
    <Janela titulo={`Vale — ${multa.funcionario_nome} — auto ${multa.auto_infracao}`} largura="w-[480px]" onFechar={onFechar} onSalvar={salvar} salvando={salvando} textoSalvar={jaGerado ? 'Gerar de novo' : 'Gerar vale'}>
      <div className="space-y-4">
        <p className="text-xs text-slate-600">O vale sai em PDF no modelo da empresa para imprimir e o funcionário assinar. Depois anexe o vale assinado na coluna Vale.</p>
        {jaGerado && <p className="text-xs text-amber-700">Vale já gerado em {dataHoraBr(multa.vale_gerado_em)} por {multa.vale_gerado_por}. Gerar de novo troca os dados do vale.</p>}
        <Campo label="Filial *"><input required value={filial} onChange={e => setFilial(e.target.value)} className={inputCls} /></Campo>
        <div className="grid grid-cols-2 gap-3">
          <Campo label="Mês do desconto *"><input type="month" required value={periodo} onChange={e => setPeriodo(e.target.value)} className={inputCls} /></Campo>
          <Campo label="Valor (R$) *"><input type="number" required min="0.01" step="0.01" value={valor} onChange={e => setValor(e.target.value)} className={inputCls} /></Campo>
        </div>
        <Campo label="Observação (sai na Referência do vale)"><textarea rows={3} maxLength={300} value={observacao} onChange={e => setObservacao(e.target.value)} className={inputCls} /></Campo>
        <p className="text-[11px] text-slate-500">Valor da multa: {moeda(multa.valor)} · valor do boleto: {moeda(multa.valor_boleto)}.</p>
      </div>
    </Janela>
  )
}
