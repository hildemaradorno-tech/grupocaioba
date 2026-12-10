import React, { useEffect, useState } from 'react'
import { MultiSearchCombobox } from '../../components/SearchCombobox'
import { confirmar } from '../../components/AvisoGlobal'
import { Campo, Janela, inputCls } from './FrotaUI'
import { MESES, UFS, atualizarCodigosInfracao, excluirPrazos, excluirPrazosIpva, lerConfig, lerPrazos, lerPrazosIpva, listarUsuarios, salvarConfig, salvarPrazos, salvarPrazosIpva } from './frotaService'

const FINAIS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]
const NOVO = '__novo' // opção "+ Inserir estado"
const ultimoDia = (ano, mes) => new Date(ano, mes, 0).getDate()

// Mesma regra da vw_frota_licenciamento: tabela do estado no ano; sem ela, a do ano anterior mais recente;
// só anos futuros cadastrados, a mais antiga. Devolve o ano da tabela usada ou null (estado sem tabela).
function anoUsado(lista, uf, ano) {
  const anos = [...new Set(lista.filter(p => p.uf === uf).map(p => p.ano))]
  return anos.filter(a => a <= ano).sort((x, y) => y - x)[0] ?? anos.sort((x, y) => x - y)[0] ?? null
}
// Índice do array = final da placa: { mes, dia } (dia '' = último dia do mês)
function linhasDe(lista, uf, ano) {
  const l = Array.from({ length: 10 }, () => ({ mes: 12, dia: '' }))
  lista.filter(p => p.uf === uf && p.ano === ano).forEach(p => { l[p.final] = { mes: p.mes, dia: p.dia ?? '' } })
  return l
}

export function PrazosModal({ onFechar, onSalvo }) {
  const anoAtual = new Date().getFullYear()
  const [prazos, setPrazos] = useState(null)
  const [uf, setUf] = useState('MS')
  const [ano, setAno] = useState(anoAtual)
  const [linhas, setLinhas] = useState([])
  const [salvando, setSalvando] = useState(false)
  const [inserindo, setInserindo] = useState(false)
  const escolher = (lista, novaUf, novoAno) => {
    setUf(novaUf); setAno(novoAno)
    const base = anoUsado(lista, novaUf, novoAno)
    setLinhas(base == null ? linhasDe([], novaUf, novoAno) : linhasDe(lista, novaUf, base))
  }
  useEffect(() => {
    lerPrazos().then(l => { setPrazos(l); escolher(l, 'MS', anoAtual) }).catch(e => { alert(`Erro ao ler os prazos: ${e.message}`); onFechar() })
  }, [])

  if (!prazos) return <Janela titulo="Prazo de Licenciamento" largura="w-[600px]" onFechar={onFechar}><p className="text-xs text-slate-400">Carregando...</p></Janela>

  const estados = [...new Set([...prazos.map(p => p.uf), uf])].sort()
  const existe = prazos.some(p => p.uf === uf && p.ano === ano)
  const base = anoUsado(prazos, uf, ano)
  const anos = [...new Set([...prazos.map(p => p.ano), anoAtual - 1, anoAtual, anoAtual + 1])].sort((x, y) => x - y)
  const cadastradas = [...new Map(prazos.map(p => [`${p.uf}|${p.ano}`, p])).values()].sort((x, y) => y.ano - x.ano || x.uf.localeCompare(y.uf))
  const mudar = (f, campo, valor) => setLinhas(p => p.map((l, i) => (i === f ? { ...l, [campo]: valor } : l)))

  const salvar = async () => {
    const errado = FINAIS.find(f => linhas[f].dia && Number(linhas[f].dia) > ultimoDia(ano, linhas[f].mes))
    if (errado !== undefined) return alert(`Atenção: o final ${errado} tem dia ${linhas[errado].dia}, que não existe em ${MESES[linhas[errado].mes - 1]}.`)
    setSalvando(true)
    try { await salvarPrazos(uf, ano, linhas.map(l => ({ mes: l.mes, dia: Number(l.dia) || null }))); await onSalvo(); onFechar() }
    catch (e) { alert(`Erro ao salvar os prazos: ${e.message}`) } finally { setSalvando(false) }
  }
  const remover = async () => {
    if (!(await confirmar(`Remover a tabela ${uf} ${ano}? Os veículos passam a usar a tabela mais próxima do estado.`))) return
    try { await excluirPrazos(uf, ano); await onSalvo(); onFechar() } catch (e) { alert(`Erro ao remover: ${e.message}`) }
  }

  return (
    <Janela titulo="Prazo de Licenciamento" largura="w-[600px]" onFechar={onFechar} onSalvar={salvar} salvando={salvando}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {/* Só os estados já cadastrados (+ o que está sendo inserido); os demais entram por "Inserir estado" */}
          <Campo label="Estado">
            {inserindo ? (
              <div className="flex gap-1.5">
                <select autoFocus value="" onChange={e => { if (e.target.value) { setInserindo(false); escolher(prazos, e.target.value, ano) } }} className={inputCls}>
                  <option value="">Escolha o estado</option>
                  {UFS.filter(u => !estados.includes(u)).map(u => <option key={u} value={u}>{u}</option>)}
                </select>
                <button type="button" onClick={() => setInserindo(false)} className="px-2 text-xs font-semibold text-slate-500 hover:text-slate-800">Cancelar</button>
              </div>
            ) : (
              <select value={uf} onChange={e => (e.target.value === NOVO ? setInserindo(true) : escolher(prazos, e.target.value, ano))} className={inputCls}>
                {estados.map(u => <option key={u} value={u}>{u}{prazos.some(p => p.uf === u) ? '' : ' (novo, ainda não salvo)'}</option>)}
                <option value={NOVO}>+ Inserir estado</option>
              </select>
            )}
          </Campo>
          <Campo label="Ano (exercício)">
            <select value={ano} onChange={e => escolher(prazos, uf, Number(e.target.value))} className={inputCls}>
              {anos.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </Campo>
        </div>
        <p className={`text-xs rounded-md p-2 border ${existe ? 'bg-green-50 border-green-200 text-green-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
          {existe ? <>Tabela cadastrada: <strong>{uf} {ano}</strong>.</>
            : base != null ? <>{uf} {ano} não tem tabela. Hoje os veículos de {uf} usam a de <strong>{base}</strong> (datas abaixo). Ao salvar, {uf} {ano} passa a ter tabela própria.</>
              : <>{uf} não tem nenhuma tabela: os veículos com placa de {uf} ficam "Sem prazo cadastrado". Preencha e salve para cadastrar.</>}
        </p>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          {FINAIS.map(f => (
            <div key={f} className="flex flex-col gap-1">
              <span className="text-[11px] font-bold text-slate-500">Final {f}</span>
              <div className="flex gap-1.5">
                <input type="number" min="1" max={ultimoDia(ano, linhas[f].mes)} value={linhas[f].dia} onChange={e => mudar(f, 'dia', e.target.value)}
                  placeholder={String(ultimoDia(ano, linhas[f].mes))} aria-label={`Dia do final ${f}`} title="Vazio = último dia do mês" className={`${inputCls} w-16`} />
                <select value={linhas[f].mes} onChange={e => mudar(f, 'mes', Number(e.target.value))} aria-label={`Mês do final ${f}`} className={inputCls}>
                  {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </select>
              </div>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">Dia em branco = último dia do mês.</p>
        {existe && <button type="button" onClick={remover} className="text-xs font-semibold text-red-600 hover:underline">Remover a tabela {uf} {ano}</button>}
        {cadastradas.length > 0 && (
          <div>
            <div className="text-[11px] font-bold text-slate-500 mb-1">Tabelas cadastradas</div>
            <div className="flex flex-wrap gap-1.5">
              {cadastradas.map(t => (
                <button key={`${t.uf}|${t.ano}`} type="button" onClick={() => escolher(prazos, t.uf, t.ano)}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${t.uf === uf && t.ano === ano ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-300 hover:border-blue-400'}`}>
                  {t.uf} {t.ano}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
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
    <Janela titulo="Alertas da frota por e-mail" largura="w-[480px]" onFechar={onFechar} onSalvar={f ? salvar : undefined} salvando={salvando}>
      {!f ? <p className="text-xs text-slate-400">Carregando...</p> : (
        <div className="space-y-4">
          <p className="text-xs text-slate-600">O portal avisa 30 dias antes, 7 dias antes e quando vencem o licenciamento, o IPVA (cota única ou cada parcela), o prazo de identificação do condutor de uma multa ou o boleto da multa, até o documento ser conferido. Cada pessoa recebe só os veículos das empresas liberadas para ela.</p>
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

// ── Prazo de IPVA (10/12/2026): vencimento da cota única por estado/ano/final (data completa) e idade de isenção do estado.
// Mesma regra da vw_frota_ipva: sem tabela do ano, vale a do ano anterior mais recente com as datas levadas para o ano.
const moverAno = (iso, anos) => {
  const [a, m, d] = iso.split('-').map(Number)
  const fim = new Date(Date.UTC(a + anos, m, 0)).getUTCDate()
  return `${a + anos}-${String(m).padStart(2, '0')}-${String(Math.min(d, fim)).padStart(2, '0')}`
}
function datasIpva(lista, uf, ano) {
  const base = [...new Set(lista.filter(p => p.uf === uf && p.ano <= ano).map(p => p.ano))].sort((x, y) => y - x)[0]
  const datas = Array(10).fill('')
  if (base != null) lista.filter(p => p.uf === uf && p.ano === base).forEach(p => { datas[p.final] = moverAno(p.vencimento, ano - base) })
  return { base: base ?? null, datas }
}

export function PrazosIpvaModal({ onFechar, onSalvo }) {
  const anoAtual = new Date().getFullYear()
  const [dados, setDados] = useState(null) // { prazos, estados }
  const [uf, setUf] = useState('MS')
  const [ano, setAno] = useState(anoAtual)
  const [datas, setDatas] = useState(Array(10).fill(''))
  const [isencao, setIsencao] = useState('')
  const [todos, setTodos] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [inserindo, setInserindo] = useState(false)
  const escolher = (d, novaUf, novoAno) => {
    setUf(novaUf); setAno(novoAno); setTodos('')
    setDatas(datasIpva(d.prazos, novaUf, novoAno).datas)
    setIsencao(d.estados.find(e => e.uf === novaUf)?.isencao_anos ?? '')
  }
  useEffect(() => {
    lerPrazosIpva().then(d => { setDados(d); escolher(d, 'MS', anoAtual) }).catch(e => { alert(`Erro ao ler os prazos de IPVA: ${e.message}`); onFechar() })
  }, [])

  if (!dados) return <Janela titulo="Prazo de IPVA" largura="w-[600px]" onFechar={onFechar}><p className="text-xs text-slate-400">Carregando...</p></Janela>

  const { prazos, estados: cadEstados } = dados
  const estados = [...new Set([...prazos.map(p => p.uf), ...cadEstados.map(e => e.uf), uf])].sort()
  const existe = prazos.some(p => p.uf === uf && p.ano === ano)
  const { base } = datasIpva(prazos, uf, ano)
  const anos = [...new Set([...prazos.map(p => p.ano), anoAtual - 1, anoAtual, anoAtual + 1])].sort((x, y) => x - y)
  const cadastradas = [...new Map(prazos.map(p => [`${p.uf}|${p.ano}`, p])).values()].sort((x, y) => y.ano - x.ano || x.uf.localeCompare(y.uf))

  const salvar = async () => {
    const vazio = FINAIS.find(f => !datas[f])
    if (vazio !== undefined) return alert(`Atenção: informe o vencimento do final ${vazio}.`)
    const idade = isencao === '' ? null : Number(isencao)
    if (idade != null && (!Number.isInteger(idade) || idade < 1 || idade > 99)) return alert('Atenção: a idade de isenção deve ser um número de 1 a 99 anos, ou ficar em branco.')
    setSalvando(true)
    try { await salvarPrazosIpva(uf, ano, datas, idade); await onSalvo(); onFechar() }
    catch (e) { alert(`Erro ao salvar os prazos de IPVA: ${e.message}`) } finally { setSalvando(false) }
  }
  const remover = async () => {
    if (!(await confirmar(`Remover a tabela de IPVA ${uf} ${ano}? Os veículos passam a usar a tabela do ano anterior mais recente do estado.`))) return
    try { await excluirPrazosIpva(uf, ano); await onSalvo(); onFechar() } catch (e) { alert(`Erro ao remover: ${e.message}`) }
  }

  return (
    <Janela titulo="Prazo de IPVA" largura="w-[600px]" onFechar={onFechar} onSalvar={salvar} salvando={salvando}>
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <Campo label="Estado">
            {inserindo ? (
              <div className="flex gap-1.5">
                <select autoFocus value="" onChange={e => { if (e.target.value) { setInserindo(false); escolher(dados, e.target.value, ano) } }} className={inputCls}>
                  <option value="">Escolha</option>
                  {UFS.filter(u => !estados.includes(u)).map(u => <option key={u} value={u}>{u}</option>)}
                </select>
                <button type="button" onClick={() => setInserindo(false)} className="px-1 text-xs font-semibold text-slate-500 hover:text-slate-800">Cancelar</button>
              </div>
            ) : (
              <select value={uf} onChange={e => (e.target.value === NOVO ? setInserindo(true) : escolher(dados, e.target.value, ano))} className={inputCls}>
                {estados.map(u => <option key={u} value={u}>{u}{prazos.some(p => p.uf === u) ? '' : ' (novo, ainda não salvo)'}</option>)}
                <option value={NOVO}>+ Inserir estado</option>
              </select>
            )}
          </Campo>
          <Campo label="Ano (exercício)">
            <select value={ano} onChange={e => escolher(dados, uf, Number(e.target.value))} className={inputCls}>
              {anos.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </Campo>
          <Campo label={`Isento com mais de (anos) — ${uf}`}>
            <input type="number" min="1" max="99" value={isencao} onChange={e => setIsencao(e.target.value)} placeholder="Sem isenção" className={inputCls} />
          </Campo>
        </div>
        <p className={`text-xs rounded-md p-2 border ${existe ? 'bg-green-50 border-green-200 text-green-800' : 'bg-amber-50 border-amber-200 text-amber-800'}`}>
          {existe ? <>Tabela cadastrada: <strong>{uf} {ano}</strong>.</>
            : base != null ? <>{uf} {ano} não tem tabela. Hoje os veículos de {uf} usam a de <strong>{base}</strong>, com as datas levadas para {ano} (abaixo). Ao salvar, {uf} {ano} passa a ter tabela própria.</>
              : <>{uf} não tem tabela de IPVA até {ano}: os veículos com placa de {uf} ficam "Sem prazo cadastrado". Preencha e salve para cadastrar.</>}
        </p>
        <p className="text-[11px] text-slate-500">Vencimento da <strong>cota única sem desconto</strong>. Quem parcelar ou pagar em outra data ajusta no veículo (IPVA › Parcelar / mudar prazo). A isenção por idade vale para o estado inteiro; caso especial se marca no cadastro do veículo.</p>
        <div className="flex items-end gap-2">
          <Campo label="Mesma data para todos os finais"><input type="date" value={todos} onChange={e => setTodos(e.target.value)} className={inputCls} /></Campo>
          <button type="button" disabled={!todos} onClick={() => setDatas(Array(10).fill(todos))} className="px-3 py-2 rounded-md border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Aplicar</button>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
          {FINAIS.map(f => (
            <Campo key={f} label={`Final ${f}`}>
              <input type="date" required value={datas[f]} onChange={e => setDatas(p => p.map((d, i) => (i === f ? e.target.value : d)))} className={inputCls} />
            </Campo>
          ))}
        </div>
        {existe && <button type="button" onClick={remover} className="text-xs font-semibold text-red-600 hover:underline">Remover a tabela {uf} {ano}</button>}
        {cadastradas.length > 0 && (
          <div>
            <div className="text-[11px] font-bold text-slate-500 mb-1">Tabelas cadastradas</div>
            <div className="flex flex-wrap gap-1.5">
              {cadastradas.map(t => (
                <button key={`${t.uf}|${t.ano}`} type="button" onClick={() => escolher(dados, t.uf, t.ano)}
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${t.uf === uf && t.ano === ano ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-slate-600 border-slate-300 hover:border-blue-400'}`}>
                  {t.uf} {t.ano}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Janela>
  )
}

// ── Códigos de infração (10/12/2026): carga da planilha oficial RENAINF; o backend repete sozinho a cada 30 dias ──
export function CodigosInfracaoModal({ onFechar }) {
  const [cfg, setCfg] = useState(null)
  const [atualizando, setAtualizando] = useState(false)
  const ler = () => lerConfig().then(setCfg).catch(e => { alert(`Erro ao ler a configuração: ${e.message}`); onFechar() })
  useEffect(() => { ler() }, [])
  const atualizar = async () => {
    setAtualizando(true)
    try { const r = await atualizarCodigosInfracao(); await ler(); alert(`Códigos atualizados: ${r.quantidade} da tabela oficial.`) }
    catch (e) { alert(`Erro: ${e.message}`) } finally { setAtualizando(false) }
  }
  return (
    <Janela titulo="Códigos de infração" largura="w-[520px]" onFechar={onFechar}
      acoes={<button type="button" disabled={atualizando || !cfg} onClick={atualizar} className="px-3 py-1.5 rounded-md text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 shadow-sm disabled:opacity-50">{atualizando ? 'Atualizando...' : 'Atualizar agora'}</button>}>
      {!cfg ? <p className="text-xs text-slate-400">Carregando...</p> : (
        <div className="space-y-3 text-xs text-slate-700">
          <p>Ao incluir a multa, digite só o código (ex.: 746-3/0) e o portal preenche descrição, artigo, gravidade, pontos e valor.</p>
          <p>Fonte: planilha oficial "Tabela com código de infrações" (RENAINF) do Ministério dos Transportes. O portal baixa de novo sozinho a cada 30 dias.</p>
          <p className="rounded-md border border-slate-200 bg-slate-50 p-2">
            Última atualização: <strong>{cfg.infracoes_atualizadas_em ? new Date(cfg.infracoes_atualizadas_em).toLocaleString('pt-BR', { timeZone: 'America/Campo_Grande' }) : 'nunca'}</strong>
            {cfg.infracoes_qtd != null && <> · {cfg.infracoes_qtd} códigos oficiais</>}
          </p>
          {cfg.infracoes_erro && <p className="text-red-700">Última tentativa com erro: {cfg.infracoes_erro}</p>}
          <p className="text-[11px] text-slate-500">A planilha oficial não traz todos os códigos nem o valor. O valor é calculado pela gravidade (art. 258 do CTB) e o código que faltar é cadastrado na própria multa.</p>
        </div>
      )}
    </Janela>
  )
}
