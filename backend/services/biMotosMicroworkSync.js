/**
 * Sintonia do Dia (BI Possibilidades) — realizado da CAIOBÁ MOTOS, lido da API da MicroWork (03/12/2026).
 *
 * As Motos não têm os arquivos do Dealer.net no SharePoint: o "Atualizar" do BI lê dois relatórios já cadastrados em
 * Fonte MicroWork e grava em fato_bi_medidas_diario com as MESMAS Medidas da Trucks (Venda/Margem de Peças, Venda/Margem
 * de Serviços, Passagens). Assim a tela não muda: Tipo de O.S. → Departamento › Setor pelo cadastro de Tipos de O.S.
 * (agrupamento Caiobá Motos — o tipo é gravado pela SIGLA do cadastro, casando pelo nome que vem da MicroWork).
 *
 *  - Peças: "BI_MERCADORIAS - VENDAS DE MERCADORIAS (POR VENDEDOR)" — valor = valortotalrequisicaoitem, margem =
 *    valorlucro; vendedor = pessoavendedor. Venda de balcão (REQ.) fica sem Tipo de O.S. (= Balcão Peças › Atacado/
 *    Varejo, regra do resolvedor); venda por O.S. pega o Tipo de O.S. da própria O.S. no relatório 188.
 *    Devolução (tipooperacao ENTRADA) abate (decisão do usuário).
 *  - Serviços: "API - VENDAS ORDENS DE SERVIÇOS - CONSULTOR SERVIÇOS" (188) — valor = totalservico + totalrevisao
 *    (revisão gratuita entra, decisão do usuário); margem = valor − 14,25% de impostos (a MicroWork não tem custo de
 *    mão de obra; regra provisória do usuário); passagens = O.S. distintas; consultor = pessoaconsultor.
 *  - Modo Oficina (Medidas "Produtivo"): o mesmo relatório 188 pelo mecânico da linha (tecniconome) — peças =
 *    totalmercadoria, serviços/margem/passagens com as mesmas regras acima.
 *  - Horas Vendidas: relatório 188 no layout da tela Indicadores de Produtividade (MW_RELATORIOS.vendasServicos) —
 *    tmoservicocentesimal pelo mecânico (tecniconome); cortesia só entra se for revisão gratuita, igual à
 *    Produtividade (Hr. Faturadas), para as duas telas baterem.
 *  - Tempo na Oficina: o mesmo layout 810 traz a abertura da O.S. (dataemissao) e a baixa/nota (databaixa) — grava em
 *    fato_tempo_oficina_os, onde a aba já lê a Trucks (03/12/2026). O.S. só de peças (sem item de serviço) não vêm.
 */
import { lerAoAMicrowork, mesesDoIntervalo } from './microworkFonteCalculo.js'
import { buscarRelatorioMicrowork } from './microworkIntegracao.js'
import { MW_EMPRESAS, MW_RELATORIOS } from './produtividadeFiltrosMicrowork.js'
import { normalizaTexto } from './sharepointFonteBi.js'

const FONTE_PECAS = 'ed6d2c58-8b15-4ee4-abdc-a286cd3f6410'     // BI_MERCADORIAS - VENDAS DE MERCADORIAS (POR VENDEDOR)
const FONTE_SERVICOS = 'b1803a73-712f-44e0-a783-0b8603994ba3'  // API - VENDAS ORDENS DE SERVIÇOS - CONSULTOR SERVIÇOS
const AGRUPAMENTO_MOTOS = '3d942f69-7f0e-4f1c-bbc0-45a00ca0de85'
const IMPOSTO_SERVICOS = 0.1425
const HORAS_FORA_MECANICO = /^\s*terceiros?\s*$|produtivo\s+n[aã]o\s+associado|^\s*sem\s+t[eé]cnico\s*$/i
const TMO_TERCEIRO = /^\s*T\d+\b/i
// Na MicroWork o serviço de terceiro vem com o técnico "TERCEIROS"; no Dealer.net (Trucks) o mesmo é "Produtivo Não
// Associado" — e é esse nome que o Planejamento usa na meta. No modo Oficina (prod*) grava com o nome do Dealer (03/12/2026).
const PRODUTIVO_NAO_ASSOCIADO = 'Produtivo Não Associado'
const mecanicoOficina = (nome) => (/^\s*terceiros?\s*$/i.test(String(nome ?? '')) ? PRODUTIVO_NAO_ASSOCIADO : nome)
// prod* = modo Oficina da aba Serviços (por MECÂNICO que executou — tecniconome do relatório 188; 03/12/2026).
const SLOTS = ['realPecas', 'margemPecas', 'realServicos', 'margemServicos', 'pass', 'prodPecas', 'prodServicos', 'prodMargemServicos', 'prodPass', 'horasVendidas']
const LOTE = 500
const r2 = (v) => Math.round((v || 0) * 100) / 100
const num = (v) => Number(v) || 0
const dia = (v) => String(v ?? '').slice(0, 10)

// empresa_norm das empresas Motos (nome no sistema, como vem da MicroWork) — a Trucks não apaga essas linhas.
export async function empresasMotosNorm(supabaseAdmin) {
  const { data, error } = await supabaseAdmin.from('dim_empresas')
    .select('nome_empresa_sistema').eq('agrupamento_empresa_id', AGRUPAMENTO_MOTOS)
  if (error) throw error
  return [...new Set((data || []).map(e => normalizaTexto(e.nome_empresa_sistema)).filter(Boolean))]
}

// Nomes das empresas Motos como vêm da MicroWork (fato_tempo_oficina_os guarda o nome sem normalizar).
export async function empresasMotosNomes(supabaseAdmin) {
  const { data, error } = await supabaseAdmin.from('dim_empresas')
    .select('nome_empresa_sistema').eq('agrupamento_empresa_id', AGRUPAMENTO_MOTOS)
  if (error) throw error
  return [...new Set((data || []).map(e => String(e.nome_empresa_sistema || '').trim()).filter(Boolean))]
}

export async function sincronizarMotosMicrowork(supabaseAdmin, medidas, { dataInicio, dataFim }) {
  const inicio = new Date().toISOString()
  const medidaPorSlot = new Map(medidas.filter(m => SLOTS.includes(m.slot_faturamento)).map(m => [m.slot_faturamento, m]))
  const faltando = SLOTS.filter(s => !medidaPorSlot.has(s))
  if (faltando.length) throw new Error(`Medidas BI sem slot: ${faltando.join(', ')}`)

  const { data: fontes, error } = await supabaseAdmin.from('dim_fontes_microwork').select('*').in('id', [FONTE_PECAS, FONTE_SERVICOS])
  if (error) throw error
  const fPecas = fontes.find(f => f.id === FONTE_PECAS), fServ = fontes.find(f => f.id === FONTE_SERVICOS)
  if (!fPecas || !fServ) throw new Error('Fontes MicroWork de peças/serviços não encontradas.')

  const { data: tipos, error: eT } = await supabaseAdmin.from('dim_tipos_os').select('tipo_os, sigla').eq('agrupamento_empresa_id', AGRUPAMENTO_MOTOS)
  if (eT) throw eT
  const siglaPorNome = new Map((tipos || []).filter(t => t.sigla).map(t => [normalizaTexto(t.tipo_os), t.sigla]))
  // Tipo de O.S. sem cadastro fica com o nome da MicroWork → cai em "(Sem Departamento)" (sinal para cadastrar).
  const siglaDo = (nome) => siglaPorNome.get(normalizaTexto(nome)) || String(nome ?? '').trim() || '(sem tipo de O.S.)'

  const linhasDe = (aoa) => { const [cab, ...ls] = aoa; return ls.map(l => Object.fromEntries(cab.map((k, i) => [k, l[i]]))) }
  const dentro = (d) => d && d >= dataInicio && d <= dataFim

  // Natureza das peças (aba Peças › Por Natureza / abertura do vendedor) = tipo de movimento da MicroWork, pelo nome.
  const accNat = new Map() // slot|data|empresa|tipo|func|natureza -> registro
  const somarNat = (slot, data, empresa, tipo, func, natureza, valor) => {
    const empresaNorm = normalizaTexto(empresa)
    const funcionario = String(func ?? '').trim()
    const chave = `${slot}|${data}|${empresaNorm}|${tipo}|${funcionario}|${natureza}`
    let l = accNat.get(chave)
    if (!l) {
      l = { medida_id: medidaPorSlot.get(slot).id, data, empresa_norm: empresaNorm, tipo_os: tipo, funcionario, natureza, soma: 0, linhas: 0 }
      accNat.set(chave, l)
    }
    l.soma += valor
    l.linhas += 1
  }
  // Aba Tempo na Oficina: abertura (dataemissao) e saída (data da baixa/nota) de cada O.S. — layout 810 do 188.
  const tempoOs = new Map() // empresa|os|sigla -> registro de fato_tempo_oficina_os
  const acc = new Map() // slot|data|empresa|tipo|func -> registro
  const somar = (slot, data, empresa, tipo, func, valor, os) => {
    const empresaNorm = normalizaTexto(empresa)
    const funcionario = String(func ?? '').trim()
    const chave = `${slot}|${data}|${empresaNorm}|${tipo}|${funcionario}`
    let l = acc.get(chave)
    if (!l) {
      l = { medida_id: medidaPorSlot.get(slot).id, data, empresa_norm: empresaNorm, tipo_os: tipo, funcionario, soma: 0, linhas: 0, distintos: slot === 'pass' || slot === 'prodPass' ? new Set() : null }
      acc.set(chave, l)
    }
    l.soma += valor
    l.linhas += 1
    if (l.distintos && os) l.distintos.add(String(os))
  }

  for (const { ano, mes } of mesesDoIntervalo(dataInicio, dataFim)) {
    const servicos = linhasDe(await lerAoAMicrowork(fServ, ano, mes))
    const pecas = linhasDe(await lerAoAMicrowork(fPecas, ano, mes))
    // Tipo de O.S. de cada O.S. (empresa|número) — vale também para as peças vendidas por O.S.
    const tipoDaOs = new Map()
    for (const r of servicos) tipoDaOs.set(`${normalizaTexto(r.fantasiaempresa)}|${String(r.numero).trim()}`, siglaDo(r.ostipo))

    for (const r of servicos) {
      const data = dia(r.datahorabaixa)
      if (!dentro(data)) continue
      const tipo = siglaDo(r.ostipo)
      const valor = num(r.totalservico) + num(r.totalrevisao)
      somar('realServicos', data, r.fantasiaempresa, tipo, r.pessoaconsultor, valor)
      somar('margemServicos', data, r.fantasiaempresa, tipo, r.pessoaconsultor, valor * (1 - IMPOSTO_SERVICOS))
      somar('pass', data, r.fantasiaempresa, tipo, r.pessoaconsultor, 0, String(r.numero).trim())
      // Modo Oficina: mesmos valores pelo mecânico da linha (peças = totalmercadoria da linha).
      const mecanico = mecanicoOficina(r.tecniconome)
      somar('prodPecas', data, r.fantasiaempresa, tipo, mecanico, num(r.totalmercadoria))
      somar('prodServicos', data, r.fantasiaempresa, tipo, mecanico, valor)
      somar('prodMargemServicos', data, r.fantasiaempresa, tipo, mecanico, valor * (1 - IMPOSTO_SERVICOS))
      somar('prodPass', data, r.fantasiaempresa, tipo, mecanico, 0, String(r.numero).trim())
    }
    // Horas vendidas (layout da Produtividade)
    const rh = MW_RELATORIOS.vendasServicos
    const horas = await buscarRelatorioMicrowork({
      ...rh.ids, ididioma: 1, listaempresas: MW_EMPRESAS, filtrosFixos: rh.filtros,
      campoPeriodoInicio: rh.campoInicio, campoPeriodoFim: rh.campoFim, ano, mes,
    })
    for (const v of (Array.isArray(horas) ? horas : (horas?.value || horas?.data || []))) {
      const data = dia(v.datahorabaixa)
      if (!dentro(data)) continue
      const empresaNome = String(v.fantasiaempresa ?? '').trim(), osNum = String(v.numero ?? '').trim()
      if (empresaNome && osNum) {
        const sigla = siglaDo(v.ostipo)
        const k = `${empresaNome}|${osNum}|${sigla}`
        const abertura = dia(v.dataemissao), saida = dia(v.databaixa) || data
        const t = tempoOs.get(k)
        if (!t) {
          tempoOs.set(k, {
            empresa_nome: empresaNome, os_numero: osNum, tipo_os_sigla: sigla, consultor_nome: v.pessoaconsultor || null,
            proprietario_veiculo: null, veiculo_placa: null, veiculo_chassi: null, total: 0,
            data_criacao: abertura || null, fechado_data: saida, situacao: 'Faturada', atualizado_em: inicio,
          })
        } else {
          if (abertura && (!t.data_criacao || abertura < t.data_criacao)) t.data_criacao = abertura
          if (saida > t.fechado_data) t.fechado_data = saida
        }
        tempoOs.get(k).total += num(v.valortotal)
      }
      const tipoItem = normalizaTexto(v.tipoitem), tipoServ = normalizaTexto(v.tiposervico)
      if (tipoItem === 'CORTESIA' && tipoServ !== 'REV GRATUIT MECANICA') continue
      // Terceiro não é mecânico (pedido do usuário 03/12/2026): fora "TERCEIROS", "Sem Técnico"/"Produtivo Não
      // Associado" e TMO de serviço de terceiro (código T + número), mesmas regras da Produtividade.
      if (HORAS_FORA_MECANICO.test(String(v.tecniconome ?? '')) || TMO_TERCEIRO.test(String(v.servicomercadoria ?? ''))) continue
      somar('horasVendidas', data, v.fantasiaempresa, siglaDo(v.ostipo), v.tecniconome, num(v.tmoservicocentesimal))
    }

    for (const r of pecas) {
      const data = dia(r.databaixa)
      if (!dentro(data)) continue
      const sinal = normalizaTexto(r.tipooperacao) === 'ENTRADA' ? -1 : 1
      const os = String(r.numero ?? '').match(/O\.S\.:\s*(\d+)/)
      const movimento = normalizaTexto(r.descricaomercadoriamovimentotipo)
      let tipo = ''
      if (os) tipo = tipoDaOs.get(`${normalizaTexto(r.nomefantasia)}|${os[1]}`) || '(O.S. sem tipo)'
      else if (movimento.includes('OFICINA') || movimento.includes('O.S')) tipo = '(peças oficina sem O.S.)'
      somar('realPecas', data, r.nomefantasia, tipo, r.pessoavendedor, sinal * num(r.valortotalrequisicaoitem))
      somar('margemPecas', data, r.nomefantasia, tipo, r.pessoavendedor, sinal * num(r.valorlucro))
      const natureza = String(r.descricaomercadoriamovimentotipo ?? '').trim()
      somarNat('realPecas', data, r.nomefantasia, tipo, r.pessoavendedor, natureza, sinal * num(r.valortotalrequisicaoitem))
      somarNat('margemPecas', data, r.nomefantasia, tipo, r.pessoavendedor, natureza, sinal * num(r.valorlucro))
    }
  }

  // Horas com 6 casas (a MicroWork manda tempos tipo 0,4472; 2 casas por linha desviava do total da Produtividade)
  const idHoras = medidaPorSlot.get('horasVendidas').id
  const registros = [...acc.values()].map(l => ({ ...l, soma: l.medida_id === idHoras ? Math.round(l.soma * 1e6) / 1e6 : r2(l.soma), distintos: l.distintos ? [...l.distintos] : null, atualizado_em: inicio }))
  for (let i = 0; i < registros.length; i += LOTE) {
    const { error: e } = await supabaseAdmin.from('fato_bi_medidas_diario')
      .upsert(registros.slice(i, i + LOTE), { onConflict: 'medida_id,data,empresa_norm,tipo_os,funcionario' })
    if (e) throw e
  }
  // Remove, só das Motos e no período, o que não veio nesta leitura (ex.: nota cancelada).
  const empresas = await empresasMotosNorm(supabaseAdmin)
  const { error: delErr } = await supabaseAdmin.from('fato_bi_medidas_diario').delete()
    .in('medida_id', SLOTS.map(s => medidaPorSlot.get(s).id))
    .in('empresa_norm', empresas)
    .gte('data', dataInicio).lte('data', dataFim)
    .lt('atualizado_em', inicio)
  if (delErr) throw delErr

  const regNat = [...accNat.values()].map(l => ({ ...l, soma: r2(l.soma), atualizado_em: inicio }))
  for (let i = 0; i < regNat.length; i += LOTE) {
    const { error: e } = await supabaseAdmin.from('fato_bi_natureza_diario')
      .upsert(regNat.slice(i, i + LOTE), { onConflict: 'medida_id,data,empresa_norm,tipo_os,funcionario,natureza' })
    if (e) throw e
  }
  const { error: delNat } = await supabaseAdmin.from('fato_bi_natureza_diario').delete()
    .in('medida_id', ['realPecas', 'margemPecas'].map(s => medidaPorSlot.get(s).id))
    .in('empresa_norm', empresas)
    .gte('data', dataInicio).lte('data', dataFim)
    .lt('atualizado_em', inicio)
  if (delNat) throw delNat

  // Tempo na Oficina (Motos): upsert + remoção, só das Motos e no período, do que não veio nesta leitura.
  const regTempo = [...tempoOs.values()].map(t => ({ ...t, total: r2(t.total) }))
  for (let i = 0; i < regTempo.length; i += LOTE) {
    const { error: e } = await supabaseAdmin.from('fato_tempo_oficina_os')
      .upsert(regTempo.slice(i, i + LOTE), { onConflict: 'empresa_nome,os_numero,tipo_os_sigla' })
    if (e) throw e
  }
  const nomesMotos = await empresasMotosNomes(supabaseAdmin)
  const { error: delTempo } = await supabaseAdmin.from('fato_tempo_oficina_os').delete()
    .in('empresa_nome', nomesMotos)
    .gte('fechado_data', dataInicio).lte('fechado_data', dataFim)
    .lt('atualizado_em', inicio)
  if (delTempo) throw delTempo
  return registros.length
}
