// Matriz de KPIs - DAF › Bloco 3 › GERENTE GERAL PÓS-VENDAS › "NPS (Net Promoter Score)" (30/12/2026, pedido do usuário):
// o Q.1 - ÍNDICE CSI do BI › Pesquisa NPS DAF - Pesquisa de Satisfação, com a mesma conta da tela (src/utils/npsDaf.js):
//   NPS = % de notas 9 e 10 − % de notas 0 a 6 (coluna Q.1 Satisfação Geral); entrevista sem nota não entra.
// Fonte: "Acompanhamento das Entrevistas AAAA.MM.xls" (getNpsDaf). Só o mês da entrevista existe no arquivo: valores
// por mês, trimestre, ano e "Total selecionado" (soma das entrevistas dos meses, não média dos NPS); semanas em branco.
// casas: cidades marcadas no seletor de empresas DAF (vazio = todas as Caiobá Trucks).
import { getNpsDaf } from './sharepointNpsDaf.js'
import { mesesSelAtual } from './kpiMesesSel.js'

const semAc = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()

function npsDasNotas(notas) {
  if (!notas.length) return null
  const pro = notas.filter(n => n >= 9).length
  const det = notas.filter(n => n <= 6).length
  return (100 * (pro - det)) / notas.length
}

export async function getNpsCsiDaf(ano, { casas = null } = {}) {
  const dados = await getNpsDaf()
  const lista = Array.isArray(dados?.entrevistas) ? dados.entrevistas : []
  const cidades = (casas || []).map(c => semAc(c).replace(/ DO SUL$/, ''))
  const daEmpresa = (e) => {
    const emp = semAc(e.empresa_nome || e.loja)
    if (!emp.includes('TRUCKS')) return false
    return !cidades.length || cidades.some(c => emp.includes(c))
  }
  const porMes = new Map() // 1..12 → notas
  for (const e of lista) {
    if (!e?.mes || Number(e.mes.slice(0, 4)) !== ano || !daEmpresa(e)) continue
    if (e.q1 === null || e.q1 === undefined) continue
    const m = Number(e.mes.slice(5, 7))
    if (!porMes.has(m)) porMes.set(m, [])
    porMes.get(m).push(e.q1)
  }
  const notasDe = (meses) => meses.flatMap(m => porMes.get(m) || [])
  const out = {}
  for (let m = 1; m <= 12; m++) out[`m${String(m).padStart(2, '0')}`] = npsDasNotas(notasDe([m]))
  for (let q = 1; q <= 4; q++) out[`q${q}`] = npsDasNotas(notasDe([q * 3 - 2, q * 3 - 1, q * 3]))
  out.fy = npsDasNotas(notasDe([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))
  const sel = mesesSelAtual()
  if (sel?.length) out.sel = npsDasNotas(notasDe(sel))
  return out
}
