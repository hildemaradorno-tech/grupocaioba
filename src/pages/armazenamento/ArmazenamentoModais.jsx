import React, { useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { AlertTriangle, ArrowRightLeft, CheckCircle2, Clock, Droplet, FileSignature, Fuel, KeyRound, MessageSquarePlus, Pencil, Plus, Printer, QrCode, Trash2 } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { confirmar } from '../../components/AvisoGlobal'
import { MultiSearchCombobox, SearchCombobox } from '../../components/SearchCombobox'
import { Badge, CampoDaf as Campo, JanelaDaf as Janela, btnClaro, btnDaf, btnVerde, comboDaf as comboCls, inputDaf as inputCls } from './ArmazenamentoUI'
import {
  ITENS_RMI, MENU, PARTIDA, ACAO_ENTRADA, RESULTADO, SITUACAO, TIPOS, TRABALHO_RMI,
  chassiValido, dataBr, diasEntre, excluirInspecao, excluirObservacao, excluirPartida, hojeIso, lerConfig, linkFicha, listarUsuarios, movimentar,
  marcarCiente, normalizarChassi, normalizarRegras, regrasAtuais, salvarConfig, salvarRegras, validarRegras, salvarInspecao, salvarObservacao, salvarPartida, salvarVeiculo, somarDias,
} from './armazenamentoService'

const rotuloFunc = (o) => [o.nome_funcionario, o.cargo_nome, o.empresa_nome].filter(Boolean).join(' · ')
const buscaFunc = (o) => `${o.nome_funcionario} ${o.empresa_nome || ''}`
const comFuncAtual = (funcionarios, id, nome) => (id && !funcionarios.some(o => o.id === id) ? [{ id, nome_funcionario: nome }, ...funcionarios] : funcionarios)
const litros = (n) => (n == null ? '' : `${Number(n).toLocaleString('pt-BR')} L`)
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const nomeCasa = (e) => e.empresa_fantasia || e.nome_empresa

function SeletorFuncionario({ label, value, onChange, opcoes, vazio }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-semibold text-slate-600">{label}</span>
      <SearchCombobox value={value} onChange={onChange} opcoes={opcoes} buttonClassName={comboCls} placeholder="Selecione o funcionário" emptyOptionLabel={vazio}
        searchPlaceholder="Digite o nome" notFoundLabel="Nenhum funcionário ativo encontrado" getLabel={rotuloFunc} getSearchText={buscaFunc} />
    </div>
  )
}

// ── Cadastro (entrada no pátio pela NF) ──
export function VeiculoForm({ veiculo, empresas, funcionarios, onFechar, recarregar }) {
  const [f, setF] = useState(() => ({
    chassi: veiculo?.chassi || '', modelo: veiculo?.modelo || '', ano_modelo: veiculo?.ano_modelo || '',
    empresa_id: veiculo?.empresa_id || (empresas.length === 1 ? empresas[0].id : ''), nota_fiscal: veiculo?.nota_fiscal || '',
    data_entrada: veiculo?.data_entrada || hojeIso(), data_inicio_armazenagem: veiculo?.data_inicio_armazenagem || '',
    etiqueta_diesel: veiculo?.etiqueta_diesel || '', etiqueta_oleo: veiculo?.etiqueta_oleo || '',
    responsavel_id: veiculo?.responsavel_id || '', observacao: veiculo?.observacao || '',
  }))
  const [salvando, setSalvando] = useState(false)
  const set = (k) => (e) => setF(p => ({ ...p, [k]: e?.target ? e.target.value : e }))
  const opcoesFunc = comFuncAtual(funcionarios, veiculo?.responsavel_id, veiculo?.responsavel_nome)

  const salvar = async () => {
    const chassi = normalizarChassi(f.chassi)
    if (!chassiValido(chassi)) return alert('Atenção: o chassi (VIN) tem 17 letras e números.')
    if (!f.modelo.trim() || !f.empresa_id || !f.data_entrada) return alert('Atenção: preencha chassi, modelo, casa e data de entrada.')
    if (f.data_inicio_armazenagem && f.data_inicio_armazenagem < f.data_entrada) return alert('Atenção: o início da armazenagem não pode ser antes da entrada no pátio.')
    const resp = opcoesFunc.find(o => o.id === f.responsavel_id)
    setSalvando(true)
    try {
      await salvarVeiculo(veiculo?.id, {
        chassi, modelo: f.modelo.trim(), ano_modelo: f.ano_modelo.trim() || null, empresa_id: f.empresa_id,
        nota_fiscal: f.nota_fiscal.trim() || null, data_entrada: f.data_entrada, data_inicio_armazenagem: f.data_inicio_armazenagem || null,
        etiqueta_diesel: f.etiqueta_diesel || null, etiqueta_oleo: f.etiqueta_oleo || null,
        responsavel_id: resp?.id || null, responsavel_nome: resp?.nome_funcionario || null, observacao: f.observacao.trim() || null,
      })
      await recarregar(); onFechar()
    } catch (e) { alert(`Erro ao salvar o veículo: ${e.message}`) } finally { setSalvando(false) }
  }

  return (
    <Janela titulo={veiculo ? `Editar veículo ${veiculo.chassi}` : 'Registrar entrada de veículo novo (NF)'} subtitulo="Dados da nota fiscal e da etiqueta de fluídos da fábrica"
      largura="max-w-2xl" onFechar={onFechar} onSalvar={salvar} salvando={salvando}>
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Chassi DAF (VIN) *"><input value={f.chassi} onChange={e => setF(p => ({ ...p, chassi: normalizarChassi(e.target.value) }))} className={`${inputCls} font-mono uppercase`} placeholder="98PTEM390SB155814" /></Campo>
        <Campo label="Casa / unidade *">
          <select value={f.empresa_id} onChange={set('empresa_id')} className={inputCls}>
            <option value="">Selecione</option>
            {empresas.map(e => <option key={e.id} value={e.id}>{nomeCasa(e)}</option>)}
          </select>
        </Campo>
        <Campo label="Modelo do caminhão *"><input value={f.modelo} onChange={set('modelo')} className={inputCls} placeholder="DAF XF 530 FTS 6X2" /></Campo>
        <Campo label="Ano / modelo"><input value={f.ano_modelo} onChange={set('ano_modelo')} className={inputCls} placeholder="2026/2027" /></Campo>
        <Campo label="Nota fiscal"><input value={f.nota_fiscal} onChange={set('nota_fiscal')} className={inputCls} /></Campo>
        <Campo label="Data de entrada no pátio *"><input type="date" max={hojeIso()} value={f.data_entrada} onChange={set('data_entrada')} className={inputCls} /></Campo>
        <Campo label={`Início da armazenagem (${regrasAtuais().semanas_patio_inicial} semanas+)`} className="col-span-2">
          <input type="date" value={f.data_inicio_armazenagem} min={f.data_entrada} onChange={set('data_inicio_armazenagem')} className={inputCls} />
          <span className="text-[11px] text-slate-400">
            Preencha quando já se sabe que o veículo vai ficar parado {regrasAtuais().semanas_patio_inicial} semanas ou mais. Em branco, o sistema considera a entrada + {regrasAtuais().semanas_patio_inicial} semanas
            {f.data_entrada ? ` (${dataBr(somarDias(f.data_entrada, regrasAtuais().semanas_patio_inicial * 7))})` : ''}.
          </span>
        </Campo>
        <Campo label="Etiqueta — abastecimento do diesel"><input type="date" max={hojeIso()} value={f.etiqueta_diesel} onChange={set('etiqueta_diesel')} className={inputCls} /></Campo>
        <Campo label="Etiqueta — abastecimento do óleo do motor"><input type="date" max={hojeIso()} value={f.etiqueta_oleo} onChange={set('etiqueta_oleo')} className={inputCls} /></Campo>
        <p className="col-span-2 -mt-1 text-[11px] text-slate-400">Datas da etiqueta "DATA DE ABASTECIMENTO DE FLUÍDOS" da fábrica (para-brisa, lado do motorista).</p>
        <div className="col-span-2"><SeletorFuncionario label="Responsável pelo controle" value={f.responsavel_id} onChange={set('responsavel_id')} opcoes={opcoesFunc} vazio="Nenhum" /></div>
        <Campo label="Observação" className="col-span-2"><textarea rows={2} value={f.observacao} onChange={set('observacao')} className={inputCls} /></Campo>
      </div>
    </Janela>
  )
}

// ── Registro da inspeção / serviço de armazenagem (uma linha da folha) ──
function InspecaoForm({ veiculo, sit, funcionarios, onFechar, recarregar }) {
  const opcoes = useMemo(() => sit.etapas.filter(e => !e.inspecao && e.data <= somarDias(hojeIso(), 6)), [sit])
  const padrao = sit.aFazer && !sit.aFazer.inspecao ? sit.aFazer.semana : opcoes.at(-1)?.semana
  const [f, setF] = useState({
    semana: padrao ?? '', data: hojeIso(), ordem_servico: '', km: '', responsavel_id: '', checklist_rmi: true, resultado: 'ok',
    diesel_trocado: sit.diesel.status === 'vencido', diesel_litros: '', actioil: sit.diesel.status === 'vencido',
    oleo_trocado: sit.oleo.status === 'vencido', oleo_litros: '', observacao: '',
  })
  const [salvando, setSalvando] = useState(false)
  const set = (k) => (e) => setF(p => ({ ...p, [k]: e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e }))
  const etapa = opcoes.find(o => o.semana === Number(f.semana))

  const salvar = async () => {
    if (!etapa) return alert('Atenção: escolha a etapa do cronograma.')
    if (!f.ordem_servico.trim()) return alert('Atenção: informe o número da ordem de serviço (O.S.).')
    const resp = funcionarios.find(o => o.id === f.responsavel_id)
    if (!resp) return alert('Atenção: escolha o responsável / técnico.')
    if (f.data < veiculo.data_entrada) return alert('Atenção: a data é anterior à entrada no pátio.')
    if (f.km !== '' && !/^\d+$/.test(f.km)) return alert('Atenção: KM em números inteiros, sem ponto nem vírgula (BT item 5.4 d).')
    if (f.resultado !== 'ok' && !f.observacao.trim()) return alert('Atenção: descreva a não conformidade e a ação corretiva na observação.')
    const avisos = []
    if (sit.diesel.status === 'vencido' && !f.diesel_trocado) avisos.push(`o diesel está com ${regrasAtuais().meses_fluido} meses ou mais e não foi marcado como trocado`)
    if (sit.oleo.status === 'vencido' && !f.oleo_trocado) avisos.push(`o óleo do motor está com ${regrasAtuais().meses_fluido} meses ou mais e não foi marcado como trocado`)
    if (!f.checklist_rmi) avisos.push('o check list digital do RMI não foi feito')
    if (avisos.length && !(await confirmar(`Atenção: ${avisos.join('; ')}. O BT-096-26 exige isso. Registrar mesmo assim?`))) return
    setSalvando(true)
    try {
      await salvarInspecao({
        veiculo_id: veiculo.id, semana: etapa.semana, tipo: etapa.tipo, data: f.data, ordem_servico: f.ordem_servico.trim(),
        km: f.km === '' ? null : Number(f.km), checklist_rmi: f.checklist_rmi, resultado: f.resultado,
        diesel_trocado: f.diesel_trocado, diesel_litros: f.diesel_trocado && f.diesel_litros ? Number(String(f.diesel_litros).replace(',', '.')) : null,
        actioil: f.diesel_trocado && f.actioil, oleo_trocado: f.oleo_trocado,
        oleo_litros: f.oleo_trocado && f.oleo_litros ? Number(String(f.oleo_litros).replace(',', '.')) : null,
        responsavel_id: resp.id, responsavel_nome: resp.nome_funcionario, observacao: f.observacao.trim() || null,
      })
      await recarregar(); onFechar()
    } catch (e) { alert(`Erro ao registrar a inspeção: ${e.message}`) } finally { setSalvando(false) }
  }

  if (!opcoes.length) return (
    <Janela titulo="Registrar inspeção" largura="max-w-md" onFechar={onFechar}>
      <p className="text-xs text-slate-600">Nenhuma etapa do cronograma vence até a próxima semana. A próxima é a {sit.proxima?.semana}ª semana ({dataBr(sit.proxima?.data)}).</p>
    </Janela>
  )
  return (
    <Janela titulo="Registro digital de inspeção & baixa de OS" subtitulo={`${veiculo.chassi} · ${veiculo.modelo}`} largura="max-w-2xl"
      onFechar={onFechar} onSalvar={salvar} salvando={salvando} textoSalvar="Confirmar inspeção digital">
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Etapa do cronograma *" className="col-span-2">
          <select value={f.semana} onChange={set('semana')} className={inputCls}>
            {opcoes.map(o => <option key={o.semana} value={o.semana}>{o.semana}ª semana — {TIPOS[o.tipo]} (prevista {dataBr(o.data)})</option>)}
          </select>
          {etapa && <span className="text-[11px] text-slate-500">No RMI: Manutenção › Trabalhos › <em>{TRABALHO_RMI[etapa.tipo]}</em> › Lista de verificação nova.</span>}
        </Campo>
        <Campo label="Data *"><input type="date" max={hojeIso()} value={f.data} onChange={set('data')} className={inputCls} /></Campo>
        <Campo label="Nº da ordem de serviço (OS) *"><input value={f.ordem_servico} onChange={set('ordem_servico')} className={inputCls} placeholder="Ex: 98421" /></Campo>
        <Campo label="Leitura do hodômetro (km)"><input inputMode="numeric" value={f.km} onChange={set('km')} className={inputCls} placeholder="Sem ponto nem vírgula" /></Campo>
        <SeletorFuncionario label="Responsável / técnico *" value={f.responsavel_id} onChange={set('responsavel_id')} opcoes={funcionarios} />
        <div className="col-span-2 flex flex-wrap items-center gap-4 p-3 rounded-2xl border border-slate-200 bg-slate-50 text-xs">
          <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={f.checklist_rmi} onChange={set('checklist_rmi')} className="w-4 h-4" /> Checklist digital preenchido no <strong>RMI DAF</strong></label>
          <span className="text-slate-300">|</span>
          <span className="font-semibold text-slate-600">Resultado:</span>
          {Object.entries(RESULTADO).map(([k, r]) => (
            <label key={k} className="flex items-center gap-1 cursor-pointer"><input type="radio" name="resultado" checked={f.resultado === k} onChange={() => setF(p => ({ ...p, resultado: k }))} /> {r.label}</label>
          ))}
        </div>
        <div className={`p-3 rounded-2xl border text-xs space-y-2 ${sit.diesel.status === 'vencido' ? 'border-red-200 bg-red-50' : 'border-slate-200'}`}>
          <label className="flex items-center gap-2 font-semibold cursor-pointer"><input type="checkbox" checked={f.diesel_trocado} onChange={set('diesel_trocado')} className="w-4 h-4" /> Diesel trocado</label>
          <p className="text-[11px] text-slate-500">Último: {dataBr(sit.diesel.ultima)} · vence {dataBr(sit.diesel.vence)}</p>
          {f.diesel_trocado && (
            <>
              <input inputMode="decimal" value={f.diesel_litros} onChange={set('diesel_litros')} placeholder="Litros (mín. 20 L)" className={inputCls} />
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={f.actioil} onChange={set('actioil')} className="w-4 h-4" /> Aditivo <strong>Actioil A550 (0,5%)</strong> dosado</label>
            </>
          )}
        </div>
        <div className={`p-3 rounded-2xl border text-xs space-y-2 ${sit.oleo.status === 'vencido' ? 'border-red-200 bg-red-50' : 'border-slate-200'}`}>
          <label className="flex items-center gap-2 font-semibold cursor-pointer"><input type="checkbox" checked={f.oleo_trocado} onChange={set('oleo_trocado')} className="w-4 h-4" /> Óleo do motor trocado (com filtro)</label>
          <p className="text-[11px] text-slate-500">Último: {dataBr(sit.oleo.ultima)} · vence {dataBr(sit.oleo.vence)}</p>
          {f.oleo_trocado && <input inputMode="decimal" value={f.oleo_litros} onChange={set('oleo_litros')} placeholder="Litros" className={inputCls} />}
        </div>
        <Campo label={`Observação${f.resultado !== 'ok' ? ' * (situação encontrada e ação corretiva)' : ''}`} className="col-span-2">
          <textarea rows={2} value={f.observacao} onChange={set('observacao')} className={inputCls} />
        </Campo>
        <p className="col-span-2 text-[11px] text-slate-400">Lembre de anotar na etiqueta de fluídos e no check list do RMI a data de reabastecimento (BT itens 6.3 e 8.3).</p>
      </div>
    </Janela>
  )
}

// ── Partida semanal (ligar o veículo uma vez por semana) ──
export function PartidaModal({ veiculo, funcionarios, onFechar, recarregar }) {
  const [f, setF] = useState({ data: hojeIso(), funcionou: true, responsavel_id: '', observacao: '' })
  const [salvando, setSalvando] = useState(false)
  const salvar = async () => {
    const resp = funcionarios.find(o => o.id === f.responsavel_id)
    if (!resp) return alert('Atenção: escolha quem deu a partida.')
    if (f.data < veiculo.data_entrada) return alert('Atenção: a data é anterior à entrada no pátio.')
    if (!f.funcionou && !f.observacao.trim()) return alert('Atenção: descreva o problema na observação.')
    setSalvando(true)
    try {
      await salvarPartida({ veiculo_id: veiculo.id, data: f.data, funcionou: f.funcionou, responsavel_id: resp.id, responsavel_nome: resp.nome_funcionario, observacao: f.observacao.trim() || null })
      await recarregar(); onFechar()
    } catch (e) { alert(`Erro ao registrar a partida: ${e.message}`) } finally { setSalvando(false) }
  }
  return (
    <Janela titulo="Partida semanal" subtitulo={`${veiculo.chassi} · ${veiculo.modelo}`} largura="max-w-md" onFechar={onFechar} onSalvar={salvar} salvando={salvando} textoSalvar="Registrar partida">
      <div className="space-y-3">
        <p className="text-xs text-slate-500">Ligar o veículo uma vez por semana (segunda a domingo) e registrar aqui.</p>
        <Campo label="Data *"><input type="date" max={hojeIso()} min={veiculo.data_entrada} value={f.data} onChange={e => setF(p => ({ ...p, data: e.target.value }))} className={inputCls} /></Campo>
        <SeletorFuncionario label="Quem deu a partida *" value={f.responsavel_id} onChange={v => setF(p => ({ ...p, responsavel_id: v }))} opcoes={funcionarios} />
        <div className="flex gap-4 text-xs">
          <label className="flex items-center gap-1.5 cursor-pointer"><input type="radio" checked={f.funcionou} onChange={() => setF(p => ({ ...p, funcionou: true }))} /> Funcionou normalmente</label>
          <label className="flex items-center gap-1.5 cursor-pointer"><input type="radio" checked={!f.funcionou} onChange={() => setF(p => ({ ...p, funcionou: false }))} /> Apresentou problema</label>
        </div>
        <Campo label={`Observação${f.funcionou ? '' : ' *'}`}><textarea rows={2} value={f.observacao} onChange={e => setF(p => ({ ...p, observacao: e.target.value }))} className={inputCls} /></Campo>
      </div>
    </Janela>
  )
}

// ── Saída (só venda: transferência entre casas e para DAF/outros retirada pelo usuário em 15/12/2026 — a troca de casa já vem no estoque do Dealer.net) ──
export function SaidaModal({ veiculo, empresas, nomeEmpresa, onFechar, recarregar }) {
  const retorno = veiculo.situacao !== 'no_patio'
  const [f, setF] = useState({ tipo: retorno ? 'retorno' : 'venda', data: hojeIso(), cliente: '', observacao: '' })
  const [salvando, setSalvando] = useState(false)
  const set = (k) => (e) => setF(p => ({ ...p, [k]: e.target.value }))
  const salvar = async () => {
    setSalvando(true)
    try {
      await movimentar({ veiculoId: veiculo.id, tipo: f.tipo, data: f.data, cliente: f.cliente, observacao: f.observacao })
      await recarregar(); onFechar()
    } catch (e) { alert(`Erro: ${e.message}`) } finally { setSalvando(false) }
  }
  return (
    <Janela titulo={retorno ? 'Voltar ao pátio' : 'Saída — venda'} subtitulo={`${veiculo.chassi} · ${veiculo.modelo}`} largura="max-w-lg" onFechar={onFechar} onSalvar={salvar} salvando={salvando} textoSalvar="Confirmar">
      <div className="space-y-3">
        {retorno && (
          <p className="text-xs text-slate-600">O veículo foi {veiculo.situacao === 'vendido' ? `vendido a ${veiculo.cliente_nome}` : `transferido para ${veiculo.saida_destino}`} em {dataBr(veiculo.saida_data)}. Confirmar a volta ao pátio de {nomeEmpresa(veiculo.empresa_id)}? O cronograma continua de onde parou.</p>
        )}
        <Campo label="Data *"><input type="date" max={hojeIso()} min={veiculo.data_entrada} value={f.data} onChange={set('data')} className={inputCls} /></Campo>
        {f.tipo === 'venda' && <Campo label="Cliente *"><input value={f.cliente} onChange={set('cliente')} className={inputCls} /></Campo>}
        <Campo label="Observação"><input value={f.observacao} onChange={set('observacao')} className={inputCls} /></Campo>
      </div>
    </Janela>
  )
}

// ── QR Code e impressão ──
export function useQr(texto) {
  const [url, setUrl] = useState('')
  useEffect(() => { if (texto) QRCode.toDataURL(texto, { margin: 1, width: 320 }).then(setUrl).catch(() => setUrl('')) }, [texto])
  return url
}

function imprimir(titulo, corpo) {
  const w = window.open('', '_blank')
  if (!w) return alert('Atenção: o navegador bloqueou a janela de impressão. Libere pop-ups para o portal.')
  w.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
    body{font-family:Arial,sans-serif;color:#0f172a;margin:24px;font-size:11px} h1{font-size:15px;margin:0} h2{font-size:12px;margin:14px 0 6px}
    table{width:100%;border-collapse:collapse} td,th{border:1px solid #94a3b8;padding:4px 6px;text-align:left} th{background:#081c2f;color:#fff}
    .cab td{width:25%} .rot{font-size:9px;color:#475569;text-transform:uppercase;display:block} .etq{text-align:center;border:3px solid #081c2f;border-bottom:8px solid #D01026;padding:16px;width:300px;margin:auto;border-radius:12px}
    @media print{button{display:none}}</style></head><body>${corpo}<script>window.onload=()=>{window.print()}<\/script></body></html>`)
  w.document.close()
}

export function imprimirEtiqueta(v, qr, casa) {
  imprimir(`Etiqueta ${v.chassi}`, `<div class="etq"><div style="font-weight:900;font-size:16px">DAF | <span style="color:#b45309">CAIOBÁ TRUCKS</span></div>
    <h1 style="margin-top:6px">CONTROLE DE ARMAZENAMENTO</h1><div>BT-096-26 REV. 1 — Veículos novos</div>
    <img src="${qr}" style="width:220px;margin:12px auto;display:block"/><div style="font-family:monospace;font-size:16px;font-weight:bold">${esc(v.chassi)}</div>
    <div>${esc(v.modelo)} · ${esc(casa)}</div><div style="margin-top:8px;font-size:10px">Aponte a câmera do celular para abrir a ficha digital.</div></div>`)
}

function imprimirFicha(v, sit, casa, qr, partidas, observacoes) {
  const sn = (b, l) => (b ? `SIM${l ? ` — ${litros(l)}` : ''}` : 'NÃO')
  const linhas = sit.etapas.map(e => {
    const i = e.inspecao
    return `<tr><td>${e.semana}ª semana</td><td>${esc(TIPOS[e.tipo])}</td><td>${dataBr(e.data)}</td><td>${i ? dataBr(i.data) : ''}</td><td>${esc(i?.ordem_servico || '')}</td>
      <td>${i ? sn(i.diesel_trocado, i.diesel_litros) : ''}</td><td>${i ? sn(i.oleo_trocado, i.oleo_litros) : ''}</td><td>${i ? (i.checklist_rmi ? 'SIM' : 'NÃO') : ''}</td><td>${esc(i?.responsavel_nome || '')}</td><td>${esc(i?.observacao || '')}</td></tr>`
  }).join('')
  const linhasPartida = partidas.slice(0, 12).map(p => `<tr><td>${dataBr(p.data)}</td><td>${p.funcionou ? 'Normal' : 'Problema'}</td><td>${esc(p.responsavel_nome)}</td><td>${esc(p.observacao || '')}</td></tr>`).join('')
  const linhasObs = observacoes.map(o => `<tr><td>${dataBr(o.data)}</td><td>${esc(o.texto)}</td><td>${esc(o.criado_por || '')}</td></tr>`).join('')
  imprimir(`Ficha ${v.chassi}`, `<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:4px solid #D01026;padding-bottom:6px"><div><h1>CAIOBÁ TRUCKS DAF | CONTROLE DE ARMAZENAMENTO DE VEÍCULOS NOVOS</h1>
    <div>BT-096-26 REV. 1 — Armazenamento de veículos novos (XF / CF)</div></div>${qr ? `<img src="${qr}" style="width:80px"/>` : ''}</div>
    <h2>Veículo</h2><table class="cab"><tr><td><span class="rot">Casa / unidade</span>${esc(casa)}</td><td><span class="rot">Responsável pelo controle</span>${esc(v.responsavel_nome || '')}</td>
    <td><span class="rot">Chassi</span><b>${esc(v.chassi)}</b></td><td><span class="rot">Modelo / ano</span>${esc(v.modelo)} ${esc(v.ano_modelo || '')}</td></tr>
    <tr><td><span class="rot">Etiqueta diesel</span>${dataBr(v.etiqueta_diesel)}</td><td><span class="rot">Etiqueta óleo do motor</span>${dataBr(v.etiqueta_oleo)}</td>
    <td><span class="rot">Entrada no pátio</span>${dataBr(v.data_entrada)}${v.nota_fiscal ? ` — NF ${esc(v.nota_fiscal)}` : ''}</td><td><span class="rot">Início armazenagem (${regrasAtuais().semanas_patio_inicial} semanas+)</span>${dataBr(sit.inicio)}</td></tr>
    <tr><td colspan="2"><span class="rot">Transferência</span>${esc(v.situacao === 'transferido' ? `${v.saida_destino} em ${dataBr(v.saida_data)}` : '')}</td>
    <td colspan="2"><span class="rot">Venda — cliente</span>${esc(v.situacao === 'vendido' ? `${v.cliente_nome} em ${dataBr(v.saida_data)}` : '')}</td></tr></table>
    <h2>Histórico de inspeções / serviços de armazenagem</h2><table><tr><th>Nº</th><th>Ação</th><th>Prevista</th><th>Data</th><th>O.S.</th><th>Diesel</th><th>Óleo do motor</th><th>Check list RMI</th><th>Responsável</th><th>Observação</th></tr>${linhas}</table>
    ${linhasPartida ? `<h2>Partida semanal (últimas 12)</h2><table><tr><th>Data</th><th>Resultado</th><th>Responsável</th><th>Observação</th></tr>${linhasPartida}</table>` : ''}
    ${linhasObs ? `<h2>Observações / ocorrências</h2><table><tr><th>Data</th><th>Observação</th><th>Registrado por</th></tr>${linhasObs}</table>` : ''}
    <p style="margin-top:10px">Diesel: último abastecimento ${dataBr(sit.diesel.ultima)}, vence ${dataBr(sit.diesel.vence)}. Óleo do motor: último ${dataBr(sit.oleo.ultima)}, vence ${dataBr(sit.oleo.vence)}.
    Impresso em ${dataBr(hojeIso())}.</p>`)
}

export function QrModal({ veiculo, casa, onFechar, onAbrirFicha }) {
  const qr = useQr(linkFicha(veiculo.chassi))
  return (
    <Janela titulo="Identificação digital mobile" largura="max-w-sm" onFechar={onFechar}
      acoes={<>
        <button type="button" disabled={!qr} onClick={() => imprimirEtiqueta(veiculo, qr, casa)} className={btnClaro}><Printer className="h-3.5 w-3.5" /> Imprimir etiqueta</button>
        {onAbrirFicha && <button type="button" onClick={onAbrirFicha} className={btnDaf}>Abrir ficha digital</button>}
      </>}>
      <div className="text-center space-y-4">
        <p className="text-xs text-slate-500">No pátio, basta apontar o smartphone ou tablet corporativo para abrir a ficha digital deste caminhão (precisa entrar no portal).</p>
        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 inline-block shadow-inner">
          {qr ? <img src={qr} alt={`QR Code do chassi ${veiculo.chassi}`} className="w-48 h-48" /> : <div className="w-48 h-48 bg-slate-100 rounded-md" />}
        </div>
        <div>
          <span className="text-[10px] text-slate-400 uppercase font-semibold">Chassi vinculado</span>
          <div className="font-mono font-black text-sm text-slate-800">{veiculo.chassi}</div>
          <div className="text-[11px] text-slate-500">{veiculo.modelo} · {casa}</div>
        </div>
      </div>
    </Janela>
  )
}

// ── Alerta por e-mail (engrenagem). O envio é do backend: backend/services/armazenamentoAlertas.js ──
export function AlertaEmailModal({ onFechar }) {
  const [f, setF] = useState(null)
  const [usuarios, setUsuarios] = useState([])
  const [salvando, setSalvando] = useState(false)
  useEffect(() => {
    Promise.all([lerConfig(), listarUsuarios()]).then(([c, us]) => {
      const validos = new Set(us.map(u => u.id))
      setUsuarios(us)
      setF({ email_ativo: c.email_ativo, horario_envio: c.horario_envio, destinatarios_ids: (c.destinatarios_ids || []).filter(id => validos.has(id)) })
    }).catch(e => { alert(`Erro ao ler a configuração: ${e.message}`); onFechar() })
  }, [])
  const salvar = async () => {
    setSalvando(true)
    try { await salvarConfig(f); onFechar() } catch (e) { alert(`Erro ao salvar: ${e.message}`) } finally { setSalvando(false) }
  }
  const nome = (u) => u.nome_completo || u.nome || u.email
  return (
    <Janela titulo="Alertas do armazenamento por e-mail" largura="max-w-lg" onFechar={onFechar} onSalvar={f ? salvar : undefined} salvando={salvando}>
      {!f ? <p className="text-xs text-slate-400">Carregando...</p> : (
        <div className="space-y-4">
          <div className="text-xs text-slate-600 space-y-1">
            <p>Uma vez por dia, no horário abaixo, o portal avisa sobre os veículos no pátio:</p>
            <ul className="list-disc pl-5">
              <li>inspeção do cronograma na semana em que deve ser feita e quando fica atrasada;</li>
              <li>diesel e óleo do motor {regrasAtuais().dias_aviso_fluido} dias antes de completar {regrasAtuais().meses_fluido} meses do último abastecimento e quando vencem.</li>
            </ul>
            <p>Cada aviso sai uma vez por pessoa. Cada pessoa recebe só os veículos das casas liberadas para ela.</p>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input type="checkbox" checked={f.email_ativo} onChange={e => setF(p => ({ ...p, email_ativo: e.target.checked }))} className="w-4 h-4" /> Enviar alertas por e-mail
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-slate-600">Quem recebe</span>
            <MultiSearchCombobox value={f.destinatarios_ids} onChange={ids => setF(p => ({ ...p, destinatarios_ids: ids }))} opcoes={usuarios}
              placeholder="Ninguém (nenhum e-mail será enviado)" searchPlaceholder="Digite o nome" notFoundLabel="Nenhum usuário encontrado"
              getLabel={nome} getSearchText={u => `${nome(u)} ${u.email}`} resumo={s => (s.length <= 2 ? s.map(nome).join(', ') : `${s.length} pessoas`)} />
          </div>
          <Campo label="Horário de envio (Campo Grande)"><input type="time" required value={f.horario_envio} onChange={e => setF(p => ({ ...p, horario_envio: e.target.value }))} className={inputCls} /></Campo>
        </div>
      )}
    </Janela>
  )
}

// ── Regras do armazenamento (engrenagem; arm_config.regras). Vazio no banco = padrão do BT-096-26 REV. 1 ──
// Ação com inspeção registrada não pode ser apagada (o histórico perderia o nome). A entrada é fixa.
export function RegrasModal({ dados, onFechar, recarregar }) {
  const atual = dados.regras
  const [f, setF] = useState(() => ({
    semanas_patio_inicial: String(atual.semanas_patio_inicial), semanas_ciclo: String(atual.semanas_ciclo),
    meses_fluido: String(atual.meses_fluido), dias_aviso_fluido: String(atual.dias_aviso_fluido),
    acoes: atual.acoes.map(a => ({ ...a, dias_prazo: String(a.dias_prazo) })),
    ciclo: atual.ciclo.map((e, i) => ({ ...e, semana: String(e.semana), chave: i })),
  }))
  const [salvando, setSalvando] = useState(false)
  const usadas = useMemo(() => new Set(dados.inspecoes.map(i => i.tipo)), [dados.inspecoes])
  const regras = {
    ...f, acoes: f.acoes.map(a => ({ id: a.id, nome: a.nome, dias_prazo: a.dias_prazo })),
    ciclo: f.ciclo.map(e => ({ semana: e.semana, tipo: e.tipo })),
  }
  const erros = validarRegras(regras)
  const set = (k) => (e) => setF(p => ({ ...p, [k]: e.target.value }))
  const setAcao = (i, k) => (e) => setF(p => ({ ...p, acoes: p.acoes.map((a, j) => (j === i ? { ...a, [k]: e.target.value } : a)) }))
  const setEtapa = (i, k) => (e) => setF(p => ({ ...p, ciclo: p.ciclo.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)) }))
  const novaAcao = () => setF(p => ({ ...p, acoes: [...p.acoes, { id: `acao_${Date.now().toString(36)}`, nome: '', dias_prazo: '6' }] }))
  const tirarAcao = async (i) => {
    const a = f.acoes[i]
    const noCiclo = f.ciclo.filter(e => e.tipo === a.id).length
    if (noCiclo && !await confirmar(`A ação "${a.nome || 'sem nome'}" está em ${noCiclo} semana(s) do cronograma. Retirar a ação e essas semanas?`)) return
    setF(p => ({ ...p, acoes: p.acoes.filter((_, j) => j !== i), ciclo: p.ciclo.filter(e => e.tipo !== a.id) }))
  }
  const novaSemana = () => setF(p => ({ ...p, ciclo: [...p.ciclo, { semana: '', tipo: p.acoes.find(a => a.id !== ACAO_ENTRADA)?.id || ACAO_ENTRADA, chave: Date.now() }] }))
  const ordenar = () => setF(p => ({ ...p, ciclo: [...p.ciclo].sort((a, b) => (Number(a.semana) || 9999) - (Number(b.semana) || 9999)) }))

  const gravar = async (valor) => {
    setSalvando(true)
    try { await salvarRegras(valor); await recarregar(); onFechar() } catch (e) { alert(`Erro ao salvar: ${e.message}`) } finally { setSalvando(false) }
  }
  const salvar = async () => {
    if (erros.length) return alert(`Atenção: corrija antes de salvar: ${erros.join('; ')}.`)
    if (!await confirmar('Salvar as regras? A situação de todos os veículos, os avisos da tela e o e-mail diário passam a usar as regras novas.')) return
    const n = normalizarRegras(regras)
    gravar({ semanas_patio_inicial: n.semanas_patio_inicial, semanas_ciclo: n.semanas_ciclo, meses_fluido: n.meses_fluido, dias_aviso_fluido: n.dias_aviso_fluido, acoes: n.acoes, ciclo: n.ciclo })
  }
  const padrao = async () => {
    if (!await confirmar('Voltar todas as regras ao padrão do Boletim Técnico DAF BT-096-26 REV. 1?')) return
    gravar(null)
  }
  const quando = dados.regrasEm ? new Date(dados.regrasEm).toLocaleString('pt-BR', { timeZone: 'America/Campo_Grande', dateStyle: 'short', timeStyle: 'short' }) : null
  const th = 'py-2 px-3 text-left font-bold'
  return (
    <Janela titulo="Regras do armazenamento" subtitulo={quando ? `Alteradas por ${dados.regrasPor || '—'} em ${quando}` : 'Padrão do Boletim Técnico DAF BT-096-26 REV. 1'}
      largura="max-w-3xl" onFechar={onFechar} onSalvar={salvar} salvando={salvando}>
      <div className="space-y-5 text-xs">
        <div className="grid sm:grid-cols-2 gap-3">
          <Campo label="Semanas parado até entrar em armazenamento"><input inputMode="numeric" value={f.semanas_patio_inicial} onChange={set('semanas_patio_inicial')} className={inputCls} /></Campo>
          <Campo label="Semanas do ciclo (depois recomeça, sem a entrada)"><input inputMode="numeric" value={f.semanas_ciclo} onChange={set('semanas_ciclo')} className={inputCls} /></Campo>
          <Campo label="Meses para trocar diesel e óleo do motor"><input inputMode="numeric" value={f.meses_fluido} onChange={set('meses_fluido')} className={inputCls} /></Campo>
          <Campo label="Dias de aviso antes da troca de diesel/óleo"><input inputMode="numeric" value={f.dias_aviso_fluido} onChange={set('dias_aviso_fluido')} className={inputCls} /></Campo>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-700 uppercase tracking-wider">Ações e prazos</h4>
            <button type="button" onClick={novaAcao} className={btnClaro}><Plus className="h-3.5 w-3.5" /> Nova ação</button>
          </div>
          <div className="rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full">
              <thead><tr className="bg-slate-900 text-slate-200 text-[10px] uppercase tracking-wider">
                <th className={th}>Ação</th><th className={th}>Prazo para fazer (dias após a data prevista)</th><th className={th}>Semanas</th><th className={th} />
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {f.acoes.map((a, i) => {
                  const bloqueio = a.id === ACAO_ENTRADA ? 'A entrada é fixa' : usadas.has(a.id) ? 'Já tem inspeção registrada com esta ação' : ''
                  return (
                    <tr key={a.id}>
                      <td className="py-2 px-3"><input value={a.nome} onChange={setAcao(i, 'nome')} placeholder="Nome da ação" className={inputCls} /></td>
                      <td className="py-2 px-3 w-48"><input inputMode="numeric" value={a.dias_prazo} onChange={setAcao(i, 'dias_prazo')} className={inputCls} /></td>
                      <td className="py-2 px-3 text-center text-slate-500">{f.ciclo.filter(e => e.tipo === a.id).length}</td>
                      <td className="py-2 px-3 w-10">
                        <button type="button" disabled={!!bloqueio} title={bloqueio || 'Retirar ação'} onClick={() => tirarAcao(i)} className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-30 disabled:hover:text-slate-400"><Trash2 className="h-3.5 w-3.5" /></button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-slate-400">Passou o prazo sem registro, a inspeção fica atrasada. Antes disso aparece como "Ação esta semana".</p>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-700 uppercase tracking-wider">Cronograma (semana de armazenagem → ação)</h4>
            <div className="flex gap-2">
              <button type="button" onClick={ordenar} className={btnClaro}>Ordenar</button>
              <button type="button" onClick={novaSemana} className={btnClaro}><Plus className="h-3.5 w-3.5" /> Semana</button>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 max-h-72 overflow-y-auto divide-y divide-slate-100">
            {f.ciclo.map((e, i) => (
              <div key={e.chave} className="flex items-center gap-2 px-3 py-1.5">
                <span className="text-slate-500 w-14">Semana</span>
                <input inputMode="numeric" value={e.semana} onChange={setEtapa(i, 'semana')} className={`${inputCls} w-20`} aria-label="Semana" />
                <select value={e.tipo} onChange={setEtapa(i, 'tipo')} className={`${inputCls} flex-1`} aria-label="Ação">
                  {f.acoes.map(a => <option key={a.id} value={a.id}>{a.nome || '(sem nome)'}</option>)}
                </select>
                <button type="button" title="Retirar semana" onClick={() => setF(p => ({ ...p, ciclo: p.ciclo.filter((_, j) => j !== i) }))} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-400">Inspeção já registrada numa semana que sair do cronograma continua gravada, mas deixa de aparecer no histórico da ficha.</p>
        </div>

        {erros.length > 0 && (
          <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-red-700 space-y-0.5">
            {erros.map(e => <p key={e}>• {e}</p>)}
          </div>
        )}
        <div className="flex justify-end">
          <button type="button" onClick={padrao} disabled={salvando} className="text-[11px] font-semibold text-slate-500 underline hover:text-[#004080]">Voltar ao padrão do BT-096-26</button>
        </div>
      </div>
    </Janela>
  )
}

// ── Ficha digital (substitui a folha do para-brisa) ──
const Info = ({ rotulo, children }) => (
  <div><span className="block text-[10px] font-semibold uppercase text-slate-400">{rotulo}</span><span className="text-xs font-bold text-slate-800">{children}</span></div>
)
const Secao = ({ titulo, acao, children }) => (
  <div className="space-y-2">
    <div className="flex items-center justify-between gap-2">
      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">{titulo}</h4>
      {acao}
    </div>
    {children}
  </div>
)

function CaixaFluido({ nome, icone: Icone, f, instrucao }) {
  if (f.status === 'ok') return null
  const cor = f.status === 'vencido' ? 'bg-red-50 border-red-200 text-red-950' : f.status === 'a_vencer' ? 'bg-amber-50 border-amber-200 text-amber-950' : 'bg-purple-50 border-purple-200 text-purple-950'
  return (
    <div className={`p-4 rounded-2xl border text-xs ${cor}`}>
      <div className="font-bold text-sm flex items-center gap-2"><Icone className="h-4 w-4" /> {nome}: {f.status === 'sem_data' ? 'sem data de abastecimento' : f.status === 'vencido' ? `${regrasAtuais().meses_fluido} meses vencidos em ${dataBr(f.vence)}` : `completa ${regrasAtuais().meses_fluido} meses em ${dataBr(f.vence)}`}</div>
      <p className="mt-1 text-slate-600 leading-relaxed">{f.status === 'sem_data' ? 'Informe a data da etiqueta "DATA DE ABASTECIMENTO DE FLUÍDOS" no cadastro do veículo.' : instrucao}</p>
    </div>
  )
}

export function FichaVeiculo({ veiculo, sit, partida, casa, nomeEmpresa, funcionarios, onFechar, recarregar, onQr, onEditar, onSaida, onExcluir }) {
  const { hasAction } = useAuth()
  const pode = hasAction(MENU, 'registrar_inspecao')
  const podePartida = hasAction(MENU, 'registrar_partida')
  const podeObs = hasAction(MENU, 'registrar_observacao')
  // Excluir é ação separada de registrar (16/12/2026)
  const podeExcInspecao = hasAction(MENU, 'excluir_inspecao')
  const podeExcPartida = hasAction(MENU, 'excluir_partida')
  const podeExcObs = hasAction(MENU, 'excluir_observacao')
  const podeEditar = hasAction(MENU, 'editar')
  const podeMovimentar = hasAction(MENU, 'movimentar')
  const podeExcluir = hasAction(MENU, 'excluir')
  const novoPendente = veiculo.origem === 'dealernet' && !veiculo.novo_conferido_em
  const ciente = async () => {
    try { await marcarCiente(veiculo.id); await recarregar() } catch (e) { alert(`Erro: ${e.message}`) }
  }
  const noPatio = veiculo.situacao === 'no_patio'
  const [janela, setJanela] = useState(null) // 'inspecao' | 'partida'
  const [aba, setAba] = useState('historico') // 'historico' | 'partida'
  const [obs, setObs] = useState('')
  const [salvandoObs, setSalvandoObs] = useState(false)
  const qr = useQr(linkFicha(veiculo.chassi))
  const aFazer = sit.aFazer || sit.proxima
  const { movimentos, partidas, observacoes } = veiculo

  const apagar = async (texto, fn) => {
    if (!(await confirmar(`Excluir ${texto}?`))) return
    try { await fn(); await recarregar() } catch (e) { alert(`Erro ao excluir: ${e.message}`) }
  }
  const incluirObs = async () => {
    if (!obs.trim()) return
    setSalvandoObs(true)
    try { await salvarObservacao({ veiculo_id: veiculo.id, data: hojeIso(), texto: obs.trim() }); setObs(''); await recarregar() }
    catch (e) { alert(`Erro ao salvar a observação: ${e.message}`) } finally { setSalvandoObs(false) }
  }
  const regime = !noPatio ? SITUACAO[veiculo.situacao] : sit.emRegime ? { label: TIPOS[sit.atual?.tipo] || sit.atual?.tipo || "Em armazenamento", cor: 'bg-amber-100 text-amber-800' } : SITUACAO.patio_inicial

  return (
    <>
      <Janela titulo={<span className="flex items-center gap-2"><Badge info={{ label: 'Ficha digital de pátio', cor: 'bg-blue-100 text-[#004080] uppercase' }} /><Badge info={regime} /></span>}
        largura="max-w-5xl" onFechar={onFechar} fecharNoFim
        acoes={<>
          {podeEditar && <button type="button" onClick={onEditar} className={btnClaro}><Pencil className="h-3.5 w-3.5" /> Editar veículo</button>}
          <button type="button" onClick={onQr} className={btnClaro}><QrCode className="h-3.5 w-3.5" /> QR Code</button>
          <button type="button" onClick={() => imprimirFicha(veiculo, sit, casa, qr, partidas, observacoes)} className={btnClaro}><Printer className="h-3.5 w-3.5" /> Imprimir ficha</button>
          {novoPendente && podeEditar && <button type="button" onClick={ciente} className={btnDaf}><CheckCircle2 className="h-3.5 w-3.5" /> Ciente (conferido)</button>}
          {podePartida && noPatio && <button type="button" onClick={() => setJanela('partida')} className={btnDaf}><KeyRound className="h-3.5 w-3.5" /> Partida semanal</button>}
          {pode && noPatio && <button type="button" onClick={() => setJanela('inspecao')} className={btnVerde}><FileSignature className="h-3.5 w-3.5" /> Registrar inspeção & OS</button>}
          {podeExcluir && <button type="button" onClick={onExcluir} className="flex items-center gap-1.5 px-3 py-2 bg-white border border-red-200 text-red-600 hover:bg-red-50 text-xs font-bold rounded-xl transition"><Trash2 className="h-3.5 w-3.5" /> Excluir</button>}
          {podeMovimentar && <button type="button" onClick={onSaida} className={btnClaro}><ArrowRightLeft className="h-3.5 w-3.5" /> {noPatio ? 'Saída (venda)' : 'Voltar ao pátio'}</button>}
        </>}>
        <div className="space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3 -mt-2">
            <div>
              <div className="text-2xl font-black font-mono text-slate-900">{veiculo.chassi}</div>
              <div className="text-xs text-slate-500 font-medium">{veiculo.modelo}{veiculo.ano_modelo ? ` ${veiculo.ano_modelo}` : ''} • {casa}{veiculo.responsavel_nome ? ` • Responsável: ${veiculo.responsavel_nome}` : ''}</div>
            </div>
            {!noPatio && (
              <div className="text-xs p-2.5 rounded-xl bg-slate-100 text-slate-600 font-semibold">
                {veiculo.situacao === 'vendido' ? `Vendido a ${veiculo.cliente_nome}` : `Transferido para ${veiculo.saida_destino}`} em {dataBr(veiculo.saida_data)}
              </div>
            )}
          </div>

          {novoPendente && (
            <div className="p-4 rounded-2xl border border-blue-200 bg-blue-50 text-xs text-[#004080]">
              <strong>Veículo novo incluído pelo estoque do Dealer.net</strong> em {veiculo.importado_em ? new Date(veiculo.importado_em).toLocaleDateString('pt-BR') : '—'}.
              Confira a casa, preencha em <em>Editar</em> as datas da etiqueta de diesel e óleo e, se já se sabe, o início da armazenagem. Depois clique em <strong>Ciente</strong>.
            </div>
          )}
          {veiculo.origem === 'dealernet' && veiculo.novo_conferido_em && <p className="text-[11px] text-slate-400 -mt-3">Incluído pelo estoque do Dealer.net · conferido por {veiculo.novo_conferido_por} em {new Date(veiculo.novo_conferido_em).toLocaleDateString('pt-BR')}</p>}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
            <Info rotulo="Entrada da NF">{dataBr(veiculo.data_entrada)}{veiculo.nota_fiscal ? ` · NF ${veiculo.nota_fiscal}` : ''}</Info>
            <Info rotulo="Permanência">{sit.semanasPatio} semanas ({sit.diasPatio} dias)</Info>
            <Info rotulo="Início armazenagem">{dataBr(sit.inicio)}{!veiculo.data_inicio_armazenagem && <span className="font-normal text-slate-400"> (auto)</span>}</Info>
            <Info rotulo="Etiqueta diesel / óleo">{dataBr(veiculo.etiqueta_diesel)} / {dataBr(veiculo.etiqueta_oleo)}</Info>
            <Info rotulo="Diesel — último / vence"><span className={sit.diesel.status === 'vencido' ? 'text-red-700' : ''}>{dataBr(sit.diesel.ultima)} / {dataBr(sit.diesel.vence)}</span></Info>
            <Info rotulo="Óleo — último / vence"><span className={sit.oleo.status === 'vencido' ? 'text-red-700' : ''}>{dataBr(sit.oleo.ultima)} / {dataBr(sit.oleo.vence)}</span></Info>
          </div>

          {noPatio && aFazer && (
            <div className={`p-4 rounded-2xl border text-xs space-y-1 ${sit.status === 'atrasada' ? 'bg-red-50 border-red-200 text-red-950' : sit.status === 'esta_semana' ? 'bg-amber-50 border-amber-200 text-amber-950' : 'bg-blue-50 border-blue-200 text-blue-950'}`}>
              <div className="font-bold text-sm flex items-center gap-2">
                {sit.status === 'atrasada' ? <AlertTriangle className="h-4 w-4 text-red-600" /> : <Clock className="h-4 w-4 text-amber-600" />}
                {sit.status === 'patio_inicial' ? 'Próxima: ' : sit.status === 'em_dia' ? 'Em dia. Próxima: ' : ''}{aFazer.semana}ª semana — {TIPOS[aFazer.tipo]} — prevista para {dataBr(aFazer.data)}
                {sit.status === 'atrasada' && ` (atrasada ${diasEntre(aFazer.data, hojeIso())} dias)`}
              </div>
              <p className="text-slate-600 leading-relaxed">Executar checklist digital no RMI: trabalho <em>"{TRABALHO_RMI[aFazer.tipo]}"</em>, classificar cada verificação como OK, Não está OK ou Corrigido e registrar aqui a OS.</p>
              {ITENS_RMI[aFazer.tipo] && <p className="text-[11px] text-slate-500">Itens: {ITENS_RMI[aFazer.tipo].join(' · ')}.</p>}
            </div>
          )}
          {noPatio && (sit.diesel.status !== 'ok' || sit.oleo.status !== 'ok') && (
            <div className="grid sm:grid-cols-2 gap-3">
              <CaixaFluido nome="Diesel" icone={Fuel} f={sit.diesel} instrucao="Mandatório esvaziar o tanque, limpar o interior se necessário e abastecer com pelo menos 20 litros de diesel + 0,5% de Actioil A550 (PN 0917322 0,5 L · 0917323 1 L · 0917324 5 L). Anotar a data na etiqueta." />
              <CaixaFluido nome="Óleo do motor" icone={Droplet} f={sit.oleo} instrucao="Drenar o óleo do motor, substituir o elemento do filtro de óleo e abastecer conforme especificação e capacidade. Anotar a data na etiqueta." />
            </div>
          )}

          {/* Abas (pedido do usuário, 15/12/2026): histórico de inspeções | partida semanal */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-end gap-1 border-b border-slate-200">
              {[['historico', 'Inspeções / serviços de armazenagem'], ['partida', `Partida semanal (${partidas.length})`]].map(([k, l]) => (
                <button key={k} type="button" onClick={() => setAba(k)}
                  className={`px-4 py-2 text-xs font-bold uppercase tracking-wider rounded-t-xl border-b-2 -mb-px transition ${aba === k ? 'border-[#004080] text-[#004080] bg-blue-50' : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`}>{l}</button>
              ))}
              {aba === 'partida' && partida && <span className="ml-auto mb-1.5"><Badge info={PARTIDA[partida.status]} /></span>}
            </div>
            {aba === 'historico' ? (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr className="bg-slate-900 text-slate-200 text-[10px] uppercase tracking-wider">
                    {['Nº', 'Ação', 'Prevista', 'Realizada', 'OS', 'KM', 'Diesel', 'Óleo do motor', 'Checklist RMI', 'Resultado', 'Responsável / observação', ''].map(h => <th key={h} className="py-2.5 px-3 text-left whitespace-nowrap font-bold">{h}</th>)}
                  </tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {sit.etapas.map(e => {
                      const i = e.inspecao
                      const perdida = !i && sit.naoRealizadas.includes(e)
                      const daVez = !i && e === aFazer && noPatio
                      return (
                        <tr key={e.semana} className={daVez ? 'bg-amber-50/70' : perdida ? 'bg-red-50/50' : e.data > hojeIso() ? 'text-slate-400' : ''}>
                          <td className="py-2 px-3 whitespace-nowrap font-bold">{String(e.semana).padStart(2, '0')}ª sem</td>
                          <td className="py-2 px-3 min-w-[230px]">{TIPOS[e.tipo]}</td>
                          <td className="py-2 px-3 whitespace-nowrap font-mono">{dataBr(e.data)}</td>
                          <td className="py-2 px-3 whitespace-nowrap">{i ? <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold"><CheckCircle2 className="h-3.5 w-3.5" />{dataBr(i.data)}</span> : perdida ? <span className="text-red-600 font-semibold">Não realizada</span> : daVez ? <span className="text-amber-700 font-semibold">A fazer</span> : ''}</td>
                          <td className="py-2 px-3">{i?.ordem_servico}</td>
                          <td className="py-2 px-3">{i?.km != null ? Number(i.km).toLocaleString('pt-BR') : ''}</td>
                          <td className="py-2 px-3 whitespace-nowrap">{i ? (i.diesel_trocado ? `Sim ${litros(i.diesel_litros)}${i.actioil ? ' + Actioil' : ''}` : 'Não') : ''}</td>
                          <td className="py-2 px-3 whitespace-nowrap">{i ? (i.oleo_trocado ? `Sim ${litros(i.oleo_litros)}` : 'Não') : ''}</td>
                          <td className="py-2 px-3">{i ? (i.checklist_rmi ? <Badge info={{ label: 'RMI: OK', cor: 'bg-emerald-100 text-emerald-800' }} /> : <Badge info={{ label: 'Não feito', cor: 'bg-red-100 text-red-700' }} />) : ''}</td>
                          <td className="py-2 px-3">{i?.resultado && <Badge info={RESULTADO[i.resultado]} />}</td>
                          <td className="py-2 px-3">{i?.responsavel_nome}{i?.observacao && <span className="block text-[10px] text-slate-500 max-w-[260px] whitespace-pre-wrap">{i.observacao}</span>}</td>
                          <td className="py-2 px-3">{i && podeExcInspecao && <button type="button" title="Excluir inspeção" onClick={() => apagar(`a inspeção da ${i.semana}ª semana (OS ${i.ordem_servico})`, () => excluirInspecao(i.id))} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 text-xs max-h-80 overflow-y-auto">
                {!partidas.length && <div className="p-3 text-slate-400 text-center">Nenhuma partida registrada.</div>}
                {partidas.map(p => (
                  <div key={p.id} className="p-3 flex justify-between items-start gap-2">
                    <div>
                      <strong className="text-slate-800">{dataBr(p.data)}</strong> <span className="text-slate-500">· {p.responsavel_nome}</span>
                      {p.observacao && <span className="block text-[11px] text-slate-500 whitespace-pre-wrap">{p.observacao}</span>}
                    </div>
                    <div className="flex items-center gap-1">
                      <Badge info={p.funcionou ? { label: 'Normal', cor: 'bg-emerald-100 text-emerald-800' } : { label: 'Problema', cor: 'bg-red-100 text-red-700' }} />
                      {podeExcPartida && <button type="button" title="Excluir partida" onClick={() => apagar(`a partida de ${dataBr(p.data)}`, () => excluirPartida(p.id))} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Secao titulo="Observações / ocorrências">
            {podeObs && (
              <div className="flex gap-2">
                <textarea rows={2} value={obs} onChange={e => setObs(e.target.value)} placeholder="Ocorrências, serviços realizados, informações complementares..." className={inputCls} />
                <button type="button" onClick={incluirObs} disabled={salvandoObs || !obs.trim()} className={btnDaf} title="Incluir observação"><MessageSquarePlus className="h-4 w-4" /></button>
              </div>
            )}
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 text-xs max-h-64 overflow-y-auto">
              {!observacoes.length && !veiculo.observacao && <div className="p-3 text-slate-400 text-center">Nenhuma observação registrada.</div>}
              {observacoes.map(o => (
                <div key={o.id} className="p-3 flex justify-between items-start gap-2">
                  <div>
                    <span className="text-slate-800 whitespace-pre-wrap">{o.texto}</span>
                    <span className="block text-[10px] text-slate-400">{dataBr(o.data)} · {o.criado_por}</span>
                  </div>
                  {podeExcObs && <button type="button" title="Excluir observação" onClick={() => apagar('esta observação', () => excluirObservacao(o.id))} className="p-1 text-slate-400 hover:text-red-600"><Trash2 className="h-3.5 w-3.5" /></button>}
                </div>
              ))}
              {veiculo.observacao && <div className="p-3 text-slate-600"><span className="whitespace-pre-wrap">{veiculo.observacao}</span><span className="block text-[10px] text-slate-400">Observação do cadastro</span></div>}
            </div>
          </Secao>

          {movimentos.length > 0 && (
            <Secao titulo="Saídas">
              <ul className="text-xs text-slate-600 space-y-0.5">
                {movimentos.map(m => (
                  <li key={m.id}>{dataBr(m.data)} — {m.tipo === 'venda' ? `Venda a ${m.cliente_nome}` : m.tipo === 'retorno' ? 'Voltou ao pátio' : m.tipo === 'transferencia_grupo' ? `Transferido de ${nomeEmpresa(m.de_empresa_id)} para ${nomeEmpresa(m.para_empresa_id)}` : `Transferido para ${m.destino}`}
                    {m.observacao ? ` (${m.observacao})` : ''} <span className="text-slate-400">· {m.criado_por}</span></li>
                ))}
              </ul>
            </Secao>
          )}
        </div>
      </Janela>
      {janela === 'inspecao' && <InspecaoForm veiculo={veiculo} sit={sit} funcionarios={funcionarios} onFechar={() => setJanela(null)} recarregar={recarregar} />}
      {janela === 'partida' && <PartidaModal veiculo={veiculo} funcionarios={funcionarios} onFechar={() => setJanela(null)} recarregar={recarregar} />}
    </>
  )
}
