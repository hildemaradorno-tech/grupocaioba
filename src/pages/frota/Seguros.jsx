import React, { useEffect, useMemo, useState } from 'react'
import { SearchCombobox } from '../../components/SearchCombobox'
import { Campo, Janela, PreviaArquivo, VerDocumento, comboCls, inputCls } from './FrotaUI'
import {
  ACEITOS, FORMA_PAGAMENTO, PAGAMENTO_SEGURO, anexarApolice, dataBr, escolherArquivo, hojeIso, linkApolice, salvarSeguro,
} from './frotaService'

// Controle de Frota › Seguros (15/12/2026): regras e janelas; a aba é SegurosAba.jsx.
// Seguro que representa o veículo: o de vigência mais recente (renovar = incluir a apólice nova).
export const seguroPrincipal = (seguros) => seguros.reduce((a, s) => (!a || s.vigencia_inicio > a.vigencia_inicio ? s : a), null)
// Situação do veículo em uso: a do seguro principal; sem seguro (ou cancelado / não renovado) = sem_seguro
export const situacaoSeguro = (v) => {
  const s = v.seg
  if (!s || ['cancelado', 'nao_renovado'].includes(s.status)) return 'sem_seguro'
  return s.status
}
export const textoPagamento = (s) => [s.parcelas && `${s.parcelas}x`, FORMA_PAGAMENTO[s.forma_pagamento]].filter(Boolean).join(' ') || '—'
export const textoDiasSeguro = (s) => {
  if (!['vigente', 'a_vencer', 'vencido'].includes(s.status)) return null
  if (s.dias === 0) return 'Vence hoje'
  return s.dias < 0 ? `Vencido há ${-s.dias} dia(s)` : `Vence em ${s.dias} dia(s)`
}
const maisUmAno = (d) => (d ? `${Number(d.slice(0, 4)) + 1}${d.slice(4)}` : '')
const SEGURADORAS = ['ALLIANZ', 'AZUL', 'BRADESCO', 'HDI', 'MAPFRE', 'PORTO', 'SURA', 'TOKIO', 'YELUM']

// Incluir, editar ou renovar (renovar = incluir já com o veículo, o segurado e a seguradora, vigência a partir do fim da anterior)
export function SeguroForm({ seguro, renovar, veiculoInicial, veiculos, todosSeguros, onFechar, recarregar }) {
  const base = seguro || renovar
  const [f, setF] = useState(() => ({
    veiculo_id: base?.veiculo_id || veiculoInicial || '',
    segurado: base?.segurado || '',
    seguradora: base?.seguradora || '',
    numero_apolice: seguro?.numero_apolice || '',
    vigencia_inicio: seguro?.vigencia_inicio || renovar?.vigencia_fim || '',
    vigencia_fim: seguro?.vigencia_fim || maisUmAno(renovar?.vigencia_fim),
    parcelas: seguro?.parcelas ?? renovar?.parcelas ?? '',
    forma_pagamento: seguro?.forma_pagamento || renovar?.forma_pagamento || '',
    pagamento_status: seguro?.pagamento_status || 'em_andamento',
    situacao: seguro?.situacao || 'ativo',
    situacao_data: seguro?.situacao_data || '',
    observacao: seguro?.observacao || '',
  }))
  const [arquivo, setArquivo] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const set = (k) => (e) => setF(p => ({ ...p, [k]: e.target.value }))
  const opcoesVeic = useMemo(() => veiculos.filter(v => v.situacao === 'em_uso' || v.id === f.veiculo_id)
    .sort((a, b) => a.placa.localeCompare(b.placa)), [veiculos, f.veiculo_id])
  const segurados = useMemo(() => [...new Set(todosSeguros.map(s => s.segurado).filter(Boolean))].sort(), [todosSeguros])
  const seguradoras = useMemo(() => [...new Set([...SEGURADORAS, ...todosSeguros.map(s => s.seguradora)])].sort(), [todosSeguros])

  const salvar = async () => {
    if (!f.veiculo_id || !f.seguradora.trim() || !f.vigencia_inicio || !f.vigencia_fim) return alert('Atenção: informe o veículo, a seguradora e a vigência.')
    if (f.vigencia_fim <= f.vigencia_inicio) return alert('Atenção: o fim da vigência precisa ser depois do início.')
    if (f.situacao !== 'ativo' && !f.situacao_data) return alert(`Atenção: informe a data ${f.situacao === 'cancelado' ? 'do cancelamento' : 'da não renovação'}.`)
    setSalvando(true)
    try {
      const { id } = await salvarSeguro(seguro?.id, {
        veiculo_id: f.veiculo_id, segurado: f.segurado.trim().toUpperCase() || null, seguradora: f.seguradora.trim().toUpperCase(), numero_apolice: f.numero_apolice.trim().toUpperCase() || null,
        vigencia_inicio: f.vigencia_inicio, vigencia_fim: f.vigencia_fim, parcelas: f.parcelas ? Number(f.parcelas) : null,
        forma_pagamento: f.forma_pagamento || null, pagamento_status: f.situacao === 'cancelado' ? 'cancelado' : f.pagamento_status, situacao: f.situacao, situacao_data: f.situacao === 'ativo' ? null : f.situacao_data,
        observacao: f.observacao.trim() || null,
      })
      if (arquivo) {
        try { await anexarApolice(id, arquivo) } catch (e) { alert(`Atenção: o seguro foi gravado, mas a apólice não foi anexada: ${e.message}`) }
      }
      await recarregar()
      onFechar()
    } catch (e) { alert(`Erro ao gravar o seguro: ${e.message}`) } finally { setSalvando(false) }
  }
  const placa = veiculos.find(v => v.id === f.veiculo_id)?.placa
  const titulo = seguro ? `Editar seguro — ${placa || ''}` : renovar ? `Renovar seguro — ${placa || ''}` : 'Incluir seguro'
  return (
    <Janela titulo={titulo} largura="w-[640px]" onFechar={onFechar} onSalvar={salvar} salvando={salvando}>
      <div className="grid grid-cols-2 gap-3">
        {renovar && <p className="col-span-2 text-xs text-slate-600">A apólice nova entra como seguro do veículo e a anterior (até {dataBr(renovar.vigencia_fim)}) passa a aparecer como Renovado.</p>}
        <Campo label="Veículo *">
          <SearchCombobox value={f.veiculo_id} onChange={id => setF(p => ({ ...p, veiculo_id: id || '' }))} opcoes={opcoesVeic} buttonClassName={comboCls}
            disabled={!!renovar} placeholder="Escolha a placa" searchPlaceholder="Digite a placa ou o modelo" notFoundLabel="Nenhum veículo em uso encontrado"
            getLabel={v => `${v.placa} · ${v.modelo}`} getSearchText={v => `${v.placa} ${v.modelo}`} />
        </Campo>
        <Campo label="Seguradora *">
          <input required list="frota-seguradoras" value={f.seguradora} onChange={e => setF(p => ({ ...p, seguradora: e.target.value.toUpperCase() }))} className={inputCls} />
          <datalist id="frota-seguradoras">{seguradoras.map(s => <option key={s} value={s} />)}</datalist>
        </Campo>
        <Campo label="Número da apólice"><input value={f.numero_apolice} onChange={e => setF(p => ({ ...p, numero_apolice: e.target.value.toUpperCase() }))} placeholder="Número que identifica o seguro na seguradora" className={inputCls} /></Campo>
        <div />
        <Campo label="Segurado (empresa titular da apólice)" className="col-span-2">
          <input list="frota-segurados" value={f.segurado} onChange={e => setF(p => ({ ...p, segurado: e.target.value.toUpperCase() }))} placeholder="Ex.: CAIOBA TRUCKS COM CAMINH E PECAS LTDA - 18.482.907/0001-08" className={inputCls} />
          <datalist id="frota-segurados">{segurados.map(s => <option key={s} value={s} />)}</datalist>
        </Campo>
        <Campo label="Início da vigência *">
          <input type="date" required value={f.vigencia_inicio} className={inputCls}
            onChange={e => { const d = e.target.value; setF(p => ({ ...p, vigencia_inicio: d, vigencia_fim: !p.vigencia_fim || p.vigencia_fim === maisUmAno(p.vigencia_inicio) ? maisUmAno(d) : p.vigencia_fim })) }} />
        </Campo>
        <Campo label="Fim da vigência *"><input type="date" required value={f.vigencia_fim} onChange={set('vigencia_fim')} className={inputCls} /></Campo>
        <Campo label="Nº de parcelas"><input type="number" min="1" max="24" value={f.parcelas} onChange={set('parcelas')} className={inputCls} /></Campo>
        <Campo label="Forma de pagamento">
          <select value={f.forma_pagamento} onChange={set('forma_pagamento')} className={inputCls}>
            <option value="">—</option>
            {Object.entries(FORMA_PAGAMENTO).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Campo>
        <Campo label="Situação do pagamento">
          <select value={f.situacao === 'cancelado' ? 'cancelado' : f.pagamento_status} disabled={f.situacao === 'cancelado'} onChange={set('pagamento_status')} className={inputCls}>
            {Object.entries(PAGAMENTO_SEGURO).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
          </select>
        </Campo>
        <div />
        {seguro && (
          <>
            <Campo label="Situação">
              <select value={f.situacao} onChange={set('situacao')} className={inputCls}>
                <option value="ativo">Ativo</option>
                <option value="cancelado">Cancelado</option>
                <option value="nao_renovado">Não renovado</option>
              </select>
            </Campo>
            {f.situacao !== 'ativo'
              ? <Campo label={f.situacao === 'cancelado' ? 'Data do cancelamento *' : 'Data da não renovação *'}><input type="date" required max={hojeIso()} value={f.situacao_data} onChange={set('situacao_data')} className={inputCls} /></Campo>
              : <div />}
          </>
        )}
        <Campo label="Observação" className="col-span-2"><textarea rows={2} maxLength={500} value={f.observacao} onChange={set('observacao')} placeholder="Ex.: 4x de R$ 627,87, quitado, cancelado por venda" className={inputCls} /></Campo>
        {!seguro?.apolice_path && (
          <>
            <Campo label="Apólice (PDF, JPG ou PNG, até 2 MB)" className="col-span-2"><input type="file" accept={ACEITOS} onChange={e => escolherArquivo(e, setArquivo)} className={inputCls} /></Campo>
            {arquivo && <PreviaArquivo arquivo={arquivo} className="col-span-2" />}
          </>
        )}
      </div>
    </Janela>
  )
}

// Anexar ou substituir a apólice (sem conferência: anexou = está no sistema)
export function ApoliceAnexarModal({ seguro, onFechar, recarregar }) {
  const [arquivo, setArquivo] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const salvar = async () => {
    if (!arquivo) return
    setSalvando(true)
    try { await anexarApolice(seguro.id, arquivo); await recarregar(); onFechar() }
    catch (e) { alert(`Erro ao anexar a apólice: ${e.message}`) } finally { setSalvando(false) }
  }
  return (
    <Janela titulo={`Apólice — ${seguro.placa} — ${seguro.seguradora}`} largura="w-[640px]" onFechar={onFechar} onSalvar={salvar} salvando={salvando} textoSalvar={seguro.apolice_path ? 'Substituir' : 'Anexar'}>
      <div className="space-y-4">
        <p className="text-xs text-slate-600">Vigência de {dataBr(seguro.vigencia_inicio)} a {dataBr(seguro.vigencia_fim)}.{seguro.apolice_path && ' A apólice atual será substituída.'}</p>
        <Campo label="Arquivo PDF, JPG ou PNG (até 2 MB) *"><input type="file" required accept={ACEITOS} onChange={e => escolherArquivo(e, setArquivo)} className={inputCls} /></Campo>
        {arquivo && <PreviaArquivo arquivo={arquivo} />}
      </div>
    </Janela>
  )
}

export function ApoliceVerModal({ seguro, onFechar }) {
  const [link, setLink] = useState(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    let vivo = true
    linkApolice(seguro.id).then(l => vivo && setLink(l)).catch(e => vivo && setErro(e.message))
    return () => { vivo = false }
  }, [seguro.id])
  return (
    <Janela titulo={`Apólice — ${seguro.placa} — ${seguro.seguradora}`} largura="w-[860px]" onFechar={onFechar}>
      <div className="space-y-3 text-xs text-slate-700">
        <p>Anexada por <strong>{seguro.apolice_por}</strong>{seguro.apolice_em && ` em ${dataBr(seguro.apolice_em)}`}. Vigência de {dataBr(seguro.vigencia_inicio)} a {dataBr(seguro.vigencia_fim)}.</p>
        {erro && <p className="text-red-700">Erro ao abrir a apólice: {erro}</p>}
        <VerDocumento link={link} titulo="Apólice" />
      </div>
    </Janela>
  )
}
