import React, { useEffect, useState } from 'react'
import { MultiSearchCombobox } from '../../components/SearchCombobox'
import { confirmar } from '../../components/AvisoGlobal'
import { Campo, Janela, inputCls } from './FrotaUI'
import { MESES, UFS, excluirPrazosUf, lerConfig, lerPrazos, listarUsuarios, salvarConfig, salvarPrazos } from './frotaService'

const FINAIS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]

// Nacional (BR) vale para todo estado que não tiver tabela própria. Índice do array = final da placa.
function mesesDe(lista, uf) {
  const m = Array(10).fill(12)
  for (const alvo of ['BR', uf]) lista.filter(p => p.uf === alvo).forEach(p => { m[p.final] = p.mes })
  return m
}

export function PrazosModal({ onFechar, onSalvo }) {
  const [prazos, setPrazos] = useState(null)
  const [uf, setUf] = useState('BR')
  const [meses, setMeses] = useState([])
  const [salvando, setSalvando] = useState(false)
  useEffect(() => {
    lerPrazos().then(l => { setMeses(mesesDe(l, 'BR')); setPrazos(l) }).catch(e => { alert(`Erro ao ler os prazos: ${e.message}`); onFechar() })
  }, [])
  const temTabela = (s) => prazos.some(p => p.uf === s)
  const salvar = async () => {
    setSalvando(true)
    try { await salvarPrazos(uf, meses); await onSalvo(); onFechar() } catch (e) { alert(`Erro ao salvar os prazos: ${e.message}`) } finally { setSalvando(false) }
  }
  const voltarNacional = async () => {
    if (!(await confirmar(`Remover a tabela de ${uf} e voltar a usar o prazo nacional?`))) return
    try { await excluirPrazosUf(uf); await onSalvo(); onFechar() } catch (e) { alert(`Erro ao remover: ${e.message}`) }
  }
  return (
    <Janela titulo="Prazos de licenciamento por final de placa" largura="w-[520px]" onFechar={onFechar} onSalvar={prazos ? salvar : undefined} salvando={salvando}>
      {!prazos ? <p className="text-xs text-slate-400">Carregando...</p> : (
        <div className="space-y-4">
          <Campo label="Tabela">
            <select value={uf} onChange={e => { setUf(e.target.value); setMeses(mesesDe(prazos, e.target.value)) }} className={inputCls}>
              <option value="BR">Nacional (prazo máximo)</option>
              {UFS.map(u => <option key={u} value={u}>{u}{temTabela(u) ? ' — tabela própria' : ' — usa a nacional'}</option>)}
            </select>
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            {FINAIS.map(f => (
              <Campo key={f} label={`Final ${f} — até o fim de`}>
                <select value={meses[f]} onChange={e => setMeses(p => p.map((m, i) => (i === f ? Number(e.target.value) : m)))} className={inputCls}>
                  {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
              </Campo>
            ))}
          </div>
          {uf !== 'BR' && (temTabela(uf)
            ? <button type="button" onClick={voltarNacional} className="text-xs font-semibold text-red-600 hover:underline">Remover a tabela de {uf} e usar a nacional</button>
            : <p className="text-xs text-slate-500">Ao salvar, {uf} passa a ter tabela própria.</p>)}
        </div>
      )}
    </Janela>
  )
}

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
    <Janela titulo="Alerta de licenciamento por e-mail" largura="w-[480px]" onFechar={onFechar} onSalvar={f ? salvar : undefined} salvando={salvando}>
      {!f ? <p className="text-xs text-slate-400">Carregando...</p> : (
        <div className="space-y-4">
          <p className="text-xs text-slate-600">O portal avisa 30 dias antes, 7 dias antes e quando o licenciamento vence, até o CRLV-e ser conferido. Cada pessoa recebe só os veículos das empresas liberadas para ela.</p>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input type="checkbox" checked={f.email_ativo} onChange={e => setF(p => ({ ...p, email_ativo: e.target.checked }))} className="w-4 h-4" /> Enviar alertas por e-mail
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-bold text-slate-500">Quem recebe</span>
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
