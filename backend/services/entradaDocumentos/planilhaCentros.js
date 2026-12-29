/**
 * Lançamento de Entrada de Documentos › planilha "Fornecedores x Centro de Resultado" (29/12/2026).
 * Uma aba por empresa (nome = sigla). Os % da planilha contam ITENS DE NOTA já lançados, não são rateio combinado:
 * por isso só fica pronta a regra de fornecedor com um único centro e sem alerta; as outras entram "a revisar".
 */
import { createRequire } from 'module'
import { soDoc } from './leitorXml.js'
import { MAX_CENTROS, destinoDe } from './conferencias.js'
import { lerTudo, ok } from './importador.js'
const XLSX = createRequire(import.meta.url)('xlsx')

export const SISTEMA_PLANILHA = 'MicroWork Cloud'
const SEM_CENTRO = '(SEM CENTRO)'
const COLUNAS = ['CNPJ', 'Fornecedor', 'Centro principal', '% principal', 'Qtd itens', 'Centro padrão sugerido']
const t = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
const num = (v) => (typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.')) || 0)

// Leva pesos quaisquer para percentuais com 2 casas que somam exatamente 100 (a sobra fica no maior)
export function para100(linhas) {
  const total = linhas.reduce((a, l) => a + l.peso, 0)
  if (!(total > 0)) return []
  const out = linhas.map(({ peso, ...l }) => ({ ...l, percentual: Math.round((peso / total) * 10000) / 100 })).filter(l => l.percentual > 0).sort((a, b) => b.percentual - a.percentual)
  const sobra = 100 - out.reduce((a, l) => a + l.percentual, 0)
  out[0].percentual = Math.round((out[0].percentual + sobra) * 100) / 100
  return out
}

export function lerPlanilha(buffer) {
  let wb
  try { wb = XLSX.read(buffer, { type: 'buffer' }) } catch { throw new Error('Não consegui abrir o arquivo. Envie a planilha em .xlsx.') }
  const ler = (nome) => XLSX.utils.sheet_to_json(wb.Sheets[nome], { defval: '' })
  const centros = new Map() // nome → código
  const abaCentros = wb.SheetNames.includes('Centros de Resultado') ? ler('Centros de Resultado') : []
  for (const l of abaCentros) if (t(l['Descrição'])) centros.set(t(l['Descrição']), t(l['Código']) || null)
  const inutilizar = new Set(abaCentros.filter(l => t(l['Sugestão']) === 'Inutilizar').map(l => t(l['Descrição'])))

  const linhas = [], problemas = []
  for (const aba of wb.SheetNames) {
    const dados = ler(aba)
    if (!dados.length || !COLUNAS.every(c => c in dados[0])) continue
    dados.forEach((l, i) => {
      const onde = `${aba}, linha ${i + 2}`
      const cnpj = soDoc(l.CNPJ)
      if (!cnpj) return
      if (![11, 14].includes(cnpj.length)) return problemas.push(`${onde}: CNPJ/CPF inválido (${t(l.CNPJ)}).`)
      const itens = num(l['Qtd itens'])
      const usados = [[t(l['Centro principal']), num(l['% principal'])], [t(l['Centro secundário']), num(l['% secundário'])]]
      for (const parte of t(l['Outros centros']).split(' ; ').filter(Boolean)) {
        const m = parte.match(/^(.*) \(([\d.,]+)\)$/)
        if (!m) return problemas.push(`${onde}: não entendi "Outros centros" (${parte}).`)
        usados.push([m[1], itens ? num(m[2]) / itens : 0])
      }
      const validos = usados.filter(([c, p]) => c && p > 0)
      const soma = validos.reduce((a, [, p]) => a + p, 0)
      if (Math.abs(soma - 1) > 0.01) return problemas.push(`${onde}: os percentuais somam ${Math.round(soma * 1000) / 10}%.`)
      if (validos.length > MAX_CENTROS) return problemas.push(`${onde}: mais de ${MAX_CENTROS} centros.`)

      const sugerido = t(l['Centro padrão sugerido'])
      const comCentro = validos.filter(([c]) => c !== SEM_CENTRO)
      const alerta = [t(l['Divergência']) && `Divergência ${t(l['Divergência']).toLowerCase()} na planilha`, t(l['Justificativa da sugestão'])].filter(Boolean)
      let base = comCentro, motivos = [...alerta]
      if (validos.length === 1) { // um centro só: vale o sugerido (igual ao principal quando não há alerta)
        base = sugerido && sugerido !== SEM_CENTRO ? [[sugerido, 1]] : comCentro
        if (sugerido && sugerido !== validos[0][0]) motivos.push(`Centro usado até hoje: ${validos[0][0]}`)
      } else {
        motivos.unshift(`Rateio calculado pela quantidade de itens lançados em ${validos.length} centros: confirme os percentuais`)
        if (validos.length !== comCentro.length) motivos.push('Itens sem centro foram desconsiderados')
        if (sugerido && sugerido !== SEM_CENTRO && sugerido !== comCentro[0]?.[0]) motivos.push(`Centro sugerido na planilha: ${sugerido}`)
      }
      const rateio = para100(base.map(([centro, peso]) => ({ codigo: centros.get(centro) || '', centro, peso })))
      const antigos = rateio.filter(r => inutilizar.has(r.centro)).map(r => r.centro)
      if (antigos.length) motivos.push(`Centro sugerido para inutilização: ${antigos.join(', ')}`)
      if (!rateio.length) motivos.push('Sem centro de resultado definido')
      rateio.forEach(r => { if (!centros.has(r.centro)) centros.set(r.centro, null) })
      linhas.push({ sigla: aba, fornecedor: cnpj, nome: t(l.Fornecedor).slice(0, 120) || cnpj, departamento: t(l['Departamento sugerido']), rateio, revisar: motivos.length ? `${motivos.join('. ')}.`.slice(0, 1000) : null, itens })
    })
  }
  if (!linhas.length && !problemas.length) throw new Error(`Nenhuma aba com as colunas esperadas (${COLUNAS.join(', ')}).`)
  return { linhas, problemas, centros: [...centros].filter(([n]) => !inutilizar.has(n)).map(([nome, codigo]) => ({ sistema: SISTEMA_PLANILHA, nome, codigo })) }
}

const lerRegraImportada = (l, empresa) => ({
  nome: l.nome, fornecedor_nome: l.nome, ativo: true, empresa_ids: [empresa], fornecedores: [l.fornecedor], ...destinoDe(l), revisar: l.revisar,
  observacao: `Planilha Fornecedores x Centro de Resultado: ${l.itens.toLocaleString('pt-BR')} item(ns) no histórico.`,
})
// ids = empresas que a pessoa pode mexer (null = todas). Sem gravar, devolve só a prévia
export async function importarPlanilha(sb, lida, { ids, por, gravar }) {
  const [empresas, regras] = await Promise.all([
    sb.from('dim_empresas').select('id, sigla_empresa, empresa_fantasia, sistema_dms, empresa_visual, ativo').then(ok),
    lerTudo(() => sb.from('ent_regras').select('fornecedores, empresa_ids').order('id'))])
  const porSigla = new Map(empresas.filter(e => !e.empresa_visual && e.ativo !== false && e.sigla_empresa).map(e => [e.sigla_empresa.trim().toUpperCase(), e]))
  const existe = new Set(regras.flatMap(r => r.fornecedores.flatMap(f => r.empresa_ids.map(e => `${e}|${f}`))))
  const resumo = new Map(), novas = [], avisos = [...lida.problemas]
  for (const l of lida.linhas) {
    if (!resumo.has(l.sigla)) {
      const emp = porSigla.get(l.sigla.trim().toUpperCase())
      const recusa = !emp ? 'sigla não encontrada no cadastro de Empresas' : ids && !ids.includes(emp.id) ? 'empresa não liberada para você' : emp.sistema_dms !== SISTEMA_PLANILHA ? `empresa não é do ${SISTEMA_PLANILHA}` : null
      if (recusa) avisos.push(`Aba ${l.sigla}: ${recusa}. Não será importada.`)
      resumo.set(l.sigla, { sigla: l.sigla, empresa_id: recusa ? null : emp.id, empresa: emp?.empresa_fantasia || l.sigla, linhas: 0, prontas: 0, revisar: 0, ja_tem: 0 })
    }
    const r = resumo.get(l.sigla)
    r.linhas++
    if (!r.empresa_id) continue
    const chave = `${r.empresa_id}|${l.fornecedor}`
    if (existe.has(chave)) { r.ja_tem++; continue }
    existe.add(chave)
    r[l.revisar ? 'revisar' : 'prontas']++
    novas.push({ ...lerRegraImportada(l, r.empresa_id), criado_por: por })
  }
  const saida = { empresas: [...resumo.values()], avisos, novas: novas.length }
  if (!gravar) return saida
  if (lida.centros.length) ok(await sb.from('ent_centros').upsert(lida.centros, { onConflict: 'sistema,nome' }))
  if (novas.length) ok(await sb.from('ent_regras').insert(novas)) // um comando só: entra tudo ou nada
  return { ...saida, criadas: novas.length }
}
