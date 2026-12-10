import React, { useEffect, useMemo, useRef, useState } from 'react'
import { History, Save } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { confirmar } from '../../components/AvisoGlobal'
import { Janela } from './FrotaUI'
import { TabelaKm } from './TabelaKm'
import { EngrenagemVeiculo } from './VeiculoModais'
import { dataBr, excluirKm, hojeIso, lancarKm, numero } from './frotaService'

// Mesmo modelo da planilha "Frota Própria" (10/12/2026): um ano por vez, um veículo por linha e, a cada mês,
// a leitura e o KM rodado desde a leitura anterior. Começa em dezembro do ano anterior, como na planilha.
// A leitura é do mês: grava no dia 1, ou na data da leitura que já existe naquele mês.
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const mesesDoAno = (ano) => [`${ano - 1}-12`, ...MES.map((_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`)]
const rotulo = (mes) => `${MES[Number(mes.slice(5)) - 1]}/${mes.slice(2, 4)}`
const chave = (v, mes) => `${v.id}|${mes}`
const leituraDoMes = (v, mes) => v.leituras.find(l => l.data.startsWith(mes)) // da mais nova para a mais antiga
const SITUACAO = { vendido: 'Vendido', baixado: 'Baixado' }

// colunas fixas à esquerda: [largura, posição]
const FIXAS = { acoes: [58, 0], loja: [130, 58], condutor: [150, 188], placa: [74, 338], modelo: [120, 412] }
const fixa = (id) => ({ left: FIXAS[id][1], width: FIXAS[id][0], minWidth: FIXAS[id][0], maxWidth: FIXAS[id][0] })

// Condutor no fim do ano escolhido (no ano corrente, o atual)
const condutorNoAno = (v, ano, anoAtual) => {
  if (ano === anoAtual) return v.condutor?.funcionario_nome
  const fim = `${ano}-12-31`
  return v.condutores.find(c => c.data_inicio <= fim && (!c.data_fim || c.data_fim >= `${ano}-01-01`))?.funcionario_nome
}

export default function KmAba({ veiculos, abrir, recarregar }) {
  const { hasAction } = useAuth()
  const podeLancar = hasAction('frota/km', 'lancar')
  const mesAtual = hojeIso().slice(0, 7)
  const anoAtual = Number(mesAtual.slice(0, 4))
  const [ano, setAno] = useState(anoAtual)
  const [valores, setValores] = useState({}) // veiculo_id|AAAA-MM → texto digitado ('' = apagar a leitura)
  const [salvando, setSalvando] = useState(false)
  const [historicoId, setHistoricoId] = useState(null)
  const rolagem = useRef(null)
  const meses = mesesDoAno(ano)

  const anos = useMemo(() => {
    const primeiro = Math.min(anoAtual, ...veiculos.flatMap(v => v.leituras.map(l => Number(l.data.slice(0, 4)))))
    return Array.from({ length: anoAtual - primeiro + 1 }, (_, i) => anoAtual - i)
  }, [veiculos, anoAtual])
  // Ano corrente: veículos em uso e os que saíram mas têm leitura no ano. Anos anteriores: só quem tem leitura.
  const lista = veiculos
    .filter(v => (ano === anoAtual && v.situacao === 'em_uso') || v.leituras.some(l => l.data.startsWith(String(ano))))
    .sort((a, b) => a.empresa.localeCompare(b.empresa) || a.placa.localeCompare(b.placa))
  const historico = veiculos.find(v => v.id === historicoId)

  // no ano corrente a tabela já abre mostrando o mês atual
  useEffect(() => {
    if (rolagem.current) rolagem.current.scrollLeft = ano === anoAtual ? Math.max(0, Number(mesAtual.slice(5)) - 3) * 160 : 0
  }, [ano, anoAtual, mesAtual])

  // digitado e diferente do que está gravado
  const mudancas = veiculos.flatMap(v => Object.entries(valores).filter(([k]) => k.startsWith(`${v.id}|`)).map(([k, texto]) => {
    const mes = k.split('|')[1]
    return { v, mes, texto, atual: leituraDoMes(v, mes) }
  })).filter(m => m.texto !== (m.atual ? String(m.atual.km) : ''))
  // meses com leitura do veículo, já contando o que foi digitado: [[AAAA-MM, km]] do mais antigo para o mais novo
  const linhaDoTempo = (v) => {
    const m = new Map()
    for (const l of v.leituras) if (!m.has(l.data.slice(0, 7))) m.set(l.data.slice(0, 7), l.km)
    for (const [k, texto] of Object.entries(valores)) {
      const [id, mes] = k.split('|')
      if (id !== v.id) continue
      if (texto) m.set(mes, Number(texto)); else m.delete(mes)
    }
    return [...m].sort((a, b) => a[0].localeCompare(b[0]))
  }

  const salvar = async () => {
    const gravar = mudancas.filter(m => m.texto)
    const apagar = mudancas.filter(m => !m.texto)
    const estranhos = []
    for (const { v, mes, texto } of gravar) {
      const km = Number(texto)
      const tempo = linhaDoTempo(v)
      const i = tempo.findIndex(t => t[0] === mes)
      const ant = tempo[i - 1]
      const prox = tempo[i + 1]
      if (ant && km < ant[1]) estranhos.push(`${v.placa} em ${rotulo(mes)}: ${numero(km)} é menor que ${numero(ant[1])} de ${rotulo(ant[0])}`)
      if (prox && km > prox[1]) estranhos.push(`${v.placa} em ${rotulo(mes)}: ${numero(km)} é maior que ${numero(prox[1])} de ${rotulo(prox[0])}`)
    }
    if (estranhos.length && !(await confirmar(`Confira as leituras abaixo:\n${estranhos.join('\n')}\n\nGravar mesmo assim?`))) return
    const trocas = mudancas.filter(m => m.atual).map(m => `${m.v.placa} em ${rotulo(m.mes)}: ${numero(m.atual.km)} ${m.texto ? `será trocado por ${numero(m.texto)}` : 'será apagado'}`)
    if (trocas.length && !(await confirmar(`Leituras já gravadas vão mudar:\n${trocas.join('\n')}\n\nConfirmar?`))) return
    setSalvando(true)
    try {
      if (gravar.length) await lancarKm(gravar.map(m => ({ veiculo_id: m.v.id, data: m.atual?.data || `${m.mes}-01`, km: Number(m.texto) })))
      for (const m of apagar) await excluirKm(m.atual.id)
      const feitos = new Set(mudancas.map(m => chave(m.v, m.mes)))
      await recarregar()
      setValores(p => Object.fromEntries(Object.entries(p).filter(([k]) => !feitos.has(k))))
    } catch (e) { alert(`Erro ao gravar o KM: ${e.message}`) } finally { setSalvando(false) }
  }
  const remover = async (l) => {
    if (!(await confirmar(`Excluir a leitura de ${dataBr(l.data)} (${numero(l.km)} km)?`))) return
    try { await excluirKm(l.id); await recarregar() } catch (e) { alert(`Erro ao excluir: ${e.message}`) }
  }
  // Enter desce para o mesmo mês do próximo veículo
  const descer = (e, linha, mes) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    rolagem.current?.querySelector(`[data-celula="${linha + 1}|${mes}"]`)?.focus()
  }

  const th = 'px-2 py-2 whitespace-nowrap border-b border-r border-slate-200 text-[11px] font-semibold uppercase text-slate-600'
  const td = 'px-2 py-1.5 border-b border-r border-slate-100'
  const thFixo = `${th} sticky z-20 bg-slate-100`
  const tdFixo = `${td} sticky z-10 bg-white group-hover:bg-slate-50 truncate`
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
        <label className="flex items-center gap-2 font-semibold">Ano
          <select value={ano} onChange={e => setAno(Number(e.target.value))} className="p-2 border border-slate-200 rounded-md bg-white">
            {anos.map(a => <option key={a} value={a}>{a}</option>)}
          </select>
        </label>
        {podeLancar && (
          <button type="button" onClick={salvar} disabled={!mudancas.length || salvando}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-3 py-2 rounded-md shadow-sm disabled:opacity-50">
            <Save className="h-4 w-4" /> {salvando ? 'Gravando...' : `Gravar ${mudancas.length} leitura(s)`}
          </button>
        )}
        {mudancas.length > 0 && <button type="button" disabled={salvando} onClick={() => setValores({})} className="font-semibold text-slate-500 hover:underline">Descartar</button>}
        <span className="text-slate-500">{lista.length} veículo(s)</span>
      </div>
      <div ref={rolagem} className="bg-white rounded-lg border border-slate-200 shadow-sm overflow-auto max-h-[72vh]">
        <table className="text-left text-xs text-slate-700 border-separate border-spacing-0">
          <thead className="sticky top-0 z-30">
            <tr>
              <th colSpan={5} style={{ left: 0 }} className={`${thFixo} text-center`}>Frota própria Grupo Caiobá</th>
              <th colSpan={meses.length * 2 - 1} className={`${th} bg-slate-100 text-center`}>Quilometragem {ano}</th>
            </tr>
            <tr>
              <th style={fixa('acoes')} className={thFixo} />
              <th style={fixa('loja')} className={thFixo}>Loja</th>
              <th style={fixa('condutor')} className={thFixo}>Condutor</th>
              <th style={fixa('placa')} className={thFixo}>Placa</th>
              <th style={fixa('modelo')} className={thFixo}>Modelo</th>
              {meses.map((mes, i) => (
                <React.Fragment key={mes}>
                  {i > 0 && <th className={`${th} bg-slate-50 text-right font-normal min-w-[76px]`}>KM rodado</th>}
                  <th className={`${th} text-right min-w-[84px] ${mes === mesAtual ? 'bg-blue-100 text-blue-800' : 'bg-slate-100'}`}>{rotulo(mes)}</th>
                </React.Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {!lista.length && <tr><td colSpan={4 + meses.length * 2} className="p-6 text-slate-400">Nenhum veículo encontrado em {ano}.</td></tr>}
            {lista.map((v, linha) => {
              const tempo = linhaDoTempo(v)
              const condutor = condutorNoAno(v, ano, anoAtual) || '—'
              return (
                <tr key={v.id} className="group hover:bg-slate-50">
                  <td style={fixa('acoes')} className={`${td} sticky z-10 bg-white group-hover:bg-slate-50`}>
                    <div className="flex items-center">
                      <EngrenagemVeiculo veiculo={v} abrir={abrir} />
                      <button type="button" title="Ver histórico" onClick={() => setHistoricoId(v.id)} className="p-1 text-slate-400 hover:text-blue-600"><History className="h-3.5 w-3.5" /></button>
                    </div>
                  </td>
                  <td style={fixa('loja')} title={v.empresa} className={tdFixo}>{v.empresa}</td>
                  <td style={fixa('condutor')} title={condutor} className={tdFixo}>{condutor}</td>
                  <td style={fixa('placa')} className={`${tdFixo} font-bold text-slate-900`}>{v.placa}{SITUACAO[v.situacao] && <div className="text-[10px] font-normal text-slate-500">{SITUACAO[v.situacao]}</div>}</td>
                  <td style={fixa('modelo')} title={v.modelo} className={tdFixo}>{v.modelo}</td>
                  {meses.map((mes, i) => {
                    const pos = tempo.findIndex(t => t[0] === mes)
                    const ant = pos > 0 ? tempo[pos - 1] : null
                    const rodado = ant ? tempo[pos][1] - ant[1] : null
                    const gravada = leituraDoMes(v, mes)
                    const texto = valores[chave(v, mes)] ?? (gravada ? String(gravada.km) : '')
                    const mudou = texto !== (gravada ? String(gravada.km) : '')
                    return (
                      <React.Fragment key={mes}>
                        {i > 0 && (
                          <td title={ant ? `Desde ${rotulo(ant[0])}` : undefined} className={`${td} bg-slate-50/70 text-right ${rodado < 0 ? 'text-red-600 font-semibold' : 'text-slate-500'}`}>
                            {rodado == null ? '' : numero(rodado)}
                          </td>
                        )}
                        <td className={`${td} text-right ${podeLancar && mes <= mesAtual ? '!p-0.5' : ''}`}>
                          {podeLancar && mes <= mesAtual ? (
                            <input inputMode="numeric" aria-label={`Leitura de ${v.placa} em ${rotulo(mes)}`} data-celula={`${linha}|${mes}`} disabled={salvando}
                              value={texto ? numero(texto) : ''} onKeyDown={e => descer(e, linha, mes)}
                              onChange={e => { const t = e.target.value.replace(/\D/g, '').slice(0, 7); setValores(p => ({ ...p, [chave(v, mes)]: t })) }}
                              className={`w-20 px-1.5 py-1 text-right font-semibold rounded border focus:outline-none focus:border-blue-500 focus:bg-white ${mudou ? 'border-amber-400 bg-amber-50' : 'border-transparent bg-transparent hover:border-slate-300'}`} />
                          ) : <span className="font-semibold">{gravada ? numero(gravada.km) : ''}</span>}
                        </td>
                      </React.Fragment>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {historico && (
        <Janela titulo={`Histórico de KM — ${historico.placa}`} largura="w-[480px]" onFechar={() => setHistoricoId(null)}>
          <TabelaKm leituras={historico.leituras} onExcluir={podeLancar ? remover : undefined} />
        </Janela>
      )}
    </div>
  )
}
