// Custos de Projetos › Importar fatura / NF (18/12/2026).
// Lê PDF (texto) e XML no navegador — nada é enviado nem guardado; só os dados extraídos vão para a tela de conferência.
// Formatos conhecidos:
//   • Fatura de serviços (Print & Copy): linhas "dd/mm - descrição = 03h30min" + total, emissão, número, vencimento
//   • Boleto (qualquer banco): linha digitável → valor e vencimento; número do documento e parcela
//   • NFS-e padrão nacional (XML e DANFSe em PDF), NFS-e ABRASF (XML), NF-e (XML, com cobr/dup e detPag)
//   • NFS-e de São Paulo (PDF) e fatura Microsoft (PDF, paga no cartão)
//   • Detalhamento de consumo da NF (Westcon/TD SYNNEX) — só anexo, não vira documento

const MESES_BASE_BOLETO = Date.UTC(2025, 1, 22) // fator 1000 a partir de 22/02/2025 (o fator reiniciou)
const DIA = 86400000

async function carregarPdfJs() {
  const [pdfjs, { default: workerUrl }] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  return pdfjs
}

async function textoDoPdf(file) {
  const pdfjs = await carregarPdfJs()
  const tarefa = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const doc = await tarefa.promise
    let out = ''
    for (let p = 1; p <= doc.numPages; p++) {
      const pg = await doc.getPage(p)
      const tc = await pg.getTextContent()
      out += tc.items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join('') + '\n'
    }
    return out
  } finally {
    tarefa.destroy().catch(() => {})
  }
}

// ── utilitários ──
export const soDigitos = (s) => String(s || '').replace(/\D/g, '')
const num = (s) => {
  if (s == null) return null
  const t = String(s).trim().replace(/[R$\s]/g, '')
  if (!t) return null
  const n = t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null
}
const dataBR = (s) => { const m = String(s || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null }
const dataISO = (s) => { const m = String(s || '').match(/(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : null }
const limpa = (s) => String(s || '').replace(/\s+/g, ' ').trim()
const prim = (txt, re) => { const m = txt.match(re); return m ? m[1] : null }

// "03hs", "02h45min", "30min", "01h30", "01h", "17h30min" → horas decimais
export function horasDoTexto(s) {
  const t = String(s || '').toLowerCase().replace(/\s/g, '')
  let m = t.match(/^(\d+)h(?:s|oras?)?(\d+)?(?:m|min)?$/)
  if (m) return Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0)
  m = t.match(/^(\d+)min$/)
  if (m) return Number(m[1]) / 60
  m = t.match(/^(\d+)[,.](\d+)h/)
  if (m) return Number(`${m[1]}.${m[2]}`)
  return null
}

// ── boleto: linha digitável (47 dígitos) → valor e vencimento ──
function linhaDigitavel(txt) {
  const m = txt.match(/(\d{5})\.(\d{5})\s+(\d{5})\.(\d{6})\s+(\d{5})\.(\d{6})\s+(\d)\s+(\d{14})/)
  if (!m) return null
  const fator = Number(m[8].slice(0, 4))
  const valor = Number(m[8].slice(4)) / 100
  // fator 1000..9999 desde 22/02/2025; antes disso a base era 07/10/1997
  let venc = null
  if (fator >= 1000) {
    const novo = new Date(MESES_BASE_BOLETO + (fator - 1000) * DIA)
    const antigo = new Date(Date.UTC(1997, 9, 7) + fator * DIA)
    venc = (novo.getUTCFullYear() >= 2025 ? novo : antigo).toISOString().slice(0, 10)
  }
  return { linha: m[0], valor: valor > 0 ? valor : null, vencimento: venc }
}

function parcelaDoNome(nome) {
  const n = String(nome || '')
  let m = n.match(/(\d+)\s*[ªa°º]?\s*parcela/i) || n.match(/parcela\s*(\d+)/i)
  if (m) return Number(m[1])
  m = n.match(/\b(\d{1,2})\s*-\s*(\d{1,2})\s*\.pdf$/i)
  if (m) return Number(m[1])
  m = n.match(/\((\d{1,2})\)\s*\.pdf$/i)
  if (m) return Number(m[1])
  return null
}

function lerBoleto(txt, nome) {
  const ld = linhaDigitavel(txt)
  if (!ld) return null
  const ref = txt.match(/Referente documento\s+(\d+)[-\w]*\s*-\s*Parcela\s+(\d+)/i)
  // número do documento: "Referente documento 57849-F", "57849-F", ou entre a data do documento e a espécie ("10/12/2026 197783 DM")
  const numero = ref?.[1]
    || prim(txt, /\b(\d{3,})-F\b/)
    || prim(txt, /\d{2}\/\d{2}\/\d{4}\s+(\d{3,})\s+(?:DM|DS|DMI|DSI|NF|FAT|RC)\b/)
    || (String(nome).match(/(\d{4,})(?:_\d+)?(?:\s*[-(]\s*\d.*)?\.pdf$/i)?.[1] ?? null)
  const valor = ld.valor ?? num(prim(txt, /R\$\s*([\d.]+,\d{2})/))
  const datas = [...txt.matchAll(/(\d{2}\/\d{2}\/\d{4})/g)].map(m => dataBR(m[1])).filter(Boolean)
  const vencimento = ld.vencimento || datas.sort().at(-1) || null
  const benef = limpa(prim(txt, /\d{14}\s+(.+?)\s+\d{4}[.\-/]/) || '')
  return {
    tipo: 'boleto', numero, valor, vencimento,
    parcela: ref ? Number(ref[2]) : parcelaDoNome(nome),
    fornecedor_nome: benef && /[A-Z]{3}/.test(benef) && benef.length < 90 ? benef : null,
    linha_digitavel: ld.linha,
  }
}

// ── fatura de serviços com horas (Print & Copy) ──
// duração: "03hs", "02h45min", "01h30", "1h", "30min", "45min"
const DUR = String.raw`\d+\s*h(?:s|oras?)?(?:\s*\d+\s*(?:min|m)|\d+)?|\d+\s*min`
function lerFaturaServicos(txt) {
  // cabeçalho: total, líquido, emissão, número  →  "13.000,00 13.000,00 16/12/2026 57849"
  const cab = txt.match(/([\d.]+,\d{2})\s+([\d.]+,\d{2})\s+(\d{2}\/\d{2}\/\d{4})\s+(\d{3,})/)
  if (!cab) return null
  const numero = cab[4]
  const emissao = dataBR(cab[3])
  const venc = dataBR(prim(txt, new RegExp(`${numero}\\s+(\\d{2}/\\d{2}/\\d{4})\\s+${numero}`)))
  const cnpj = prim(txt, /CNPJ:\s*([\d./-]{14,18})/)
  const nome = prim(txt, new RegExp(`(?:reais|centavos)\\s+${numero}\\s+(.+?(?:LTDA|EIRELI|S\\.?A\\.?|ME)(?:-EPP|-ME)?)\\b`, 'i'))
    || prim(txt, /\b([A-Z0-9&][A-Z0-9&.\- ]{5,}?(?:LTDA|EIRELI)(?:-EPP|-ME)?)\b/)
  const ano = Number(emissao.slice(0, 4))
  const mesEmi = Number(emissao.slice(5, 7))
  const itens = []
  // 1) "dd/mm - texto ... = 02h45min" (o texto pode quebrar linha)
  const plano = txt.replace(/\s+/g, ' ')
  const re = new RegExp(`(?:^|\\s)(\\d{2})/(\\d{2}) - (.+?)\\s*=\\s*(${DUR})(?=\\s|$)`, 'gi')
  let m
  while ((m = re.exec(plano))) {
    const dia = m[1], mes = Number(m[2])
    const y = mes > mesEmi ? ano - 1 : ano
    itens.push({ data: `${y}-${String(mes).padStart(2, '0')}-${dia}`, descricao: limpa(m[3]), horas: horasDoTexto(m[4]) })
  }
  // 2) uma linha por item: "texto-25/05/2026-1h30min" ou "texto - 08hs" (sem data)
  if (!itens.length) {
    const reData = new RegExp(`^(.*?)\\s*-\\s*(\\d{2}/\\d{2}/\\d{4})\\s*-\\s*(${DUR})\\b`, 'i')
    const reSemData = new RegExp(`^(.+?)\\s*[-=]\\s*(${DUR})\\s*$`, 'i')
    for (const bruta of txt.split('\n')) {
      const linha = limpa(bruta.replace(/^\s*\/\s*/, ''))
      if (!linha || /^total/i.test(linha)) continue
      if ((m = linha.match(reData))) itens.push({ data: dataBR(m[2]), descricao: limpa(m[1]), horas: horasDoTexto(m[3]) })
      else if ((m = linha.match(reSemData))) itens.push({ data: null, descricao: limpa(m[1]), horas: horasDoTexto(m[2]) })
    }
  }
  const totalHoras = itens.reduce((s, i) => s + (i.horas || 0), 0)
  // parcelas escritas na própria fatura: "1 BOLETO COM VENCIMENTO EM 29/05/2026"
  const vencs = [...txt.matchAll(/(\d+)\s*BOLETOS?\s+COM\s+VENCIMENTO\s+EM\s+(\d{2}\/\d{2}\/\d{4})/gi)]
  const total = num(cab[1])
  const parcelas = vencs.length
    ? vencs.map((v, i) => ({ numero: Number(v[1]) || i + 1, vencimento: dataBR(v[2]), valor: Math.round(total / vencs.length * 100) / 100 }))
    : (venc ? [{ numero: 1, vencimento: venc, valor: total }] : [])
  return {
    tipo: 'fatura', numero, emissao, valor: total,
    fornecedor_nome: nome ? limpa(nome) : null, fornecedor_cnpj: soDigitos(cnpj) || null,
    forma_pagamento: 'Boleto',
    parcelas,
    itens, total_horas: Math.round(totalHoras * 100) / 100,
    descricao: null,
  }
}

// ── NFS-e São Paulo (PDF) ──
function lerNfseSaoPaulo(txt) {
  const numero = prim(txt, /\n\s*(\d{6,})\s*\n\s*\d{2}\/\d{2}\/\d{4}\s+\d{2}:\d{2}/)
  if (!numero) return null
  const emissao = dataBR(prim(txt, new RegExp(`${numero}\\s*\\n\\s*(\\d{2}/\\d{2}/\\d{4})`)))
  const pres = txt.split(/TOMADOR DE SERVI/i)[0]
  const cnpj = prim(pres, /(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/)
  const nome = prim(pres, /\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}[\s\d.\-]*\n\s*(.+)\n/)
  const discr = limpa(prim(txt, /DISCRIMINA[ÇC][ÃA]O DE SERVI[ÇC]OS\s*\n([\s\S]*?)\n\s*(?:Carga Tribut|VALOR TOTAL)/i) || '')
  const quitada = dataBR(prim(txt, /quitada em (\d{2}\/\d{2}\/\d{4})/i))
  return {
    tipo: 'nfse', numero, emissao, valor: num(prim(txt, /VALOR TOTAL DO SERVI[ÇC]O\s*=\s*R\$\s*([\d.]+,\d{2})/i)),
    fornecedor_nome: nome ? limpa(nome) : null, fornecedor_cnpj: soDigitos(cnpj) || null,
    descricao: discr || null, forma_pagamento: null, parcelas: [], itens: [],
    quitada_em: quitada,
  }
}

// ── DANFSe (NFS-e padrão nacional em PDF) ──
function lerDanfse(txt) {
  const numero = prim(txt, /N[ÚU]MERO DA NFS-E\s*\n\s*(\d+)/i)
  if (!numero) return null
  const pres = txt.split(/TOMADOR (?:\/ ADQUIRENTE|DO SERVI)/i)[0].split(/PRESTADOR \/ FORNECEDOR|EMITENTE DA NFS-e/i)[1] || ''
  const valor = num(prim(txt, /Valor L[íi]quido da NFS-e\s*\n\s*R\$\s*([\d.]+,\d{2})/i)) ?? num(prim(txt, /Valor do Servi[çc]o\s*\n\s*R\$\s*([\d.]+,\d{2})/i))
  return {
    tipo: 'nfse', numero,
    emissao: dataBR(prim(txt, /DATA\s*(?:\/|E)\s*HORA DA EMISS[ÃA]O DA NFS-E\s*\n\s*(\d{2}\/\d{2}\/\d{4})/i)),
    valor,
    fornecedor_cnpj: soDigitos(prim(pres, /(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})/)) || null,
    fornecedor_nome: limpa(prim(pres, /Nome \/ Nome Empresarial\s*\n\s*(.+)\n/i) || '') || null,
    descricao: limpa(prim(txt, /Descri[çc][ãa]o do Servi[çc]o\s*\n\s*(.+)\n/i) || '') || null,
    forma_pagamento: null, parcelas: [], itens: [],
  }
}

// ── fatura Microsoft (PDF) ──
function lerInvoiceMicrosoft(txt) {
  const numero = prim(txt, /N[úu]mero da fatura:\s*(\S+)/i)
  if (!numero) return null
  const naoPague = /N[ÃA]O PAGUE/i.test(txt)
  const limite = dataBR(prim(txt, /Data Limite:\s*(\d{2}\/\d{2}\/\d{4})/i))
  const valor = num(prim(txt, /Total:\s*([\d.]+,\d{2})/i)) ?? num(prim(txt, /([\d.]+,\d{2})\s*BRL/))
  const produto = limpa(prim(txt, /BRL\s*\n\s*(.+?)\s*\n\s*F[óo]rmula/i) || prim(txt, /Produto:\s*(.+)/i) || '')
  const periodo = prim(txt, /Per[íi]odo de Fatura[çc][ãa]o:\s*([\d/]+\s*-\s*[\d/]+)/i)
  return {
    tipo: 'invoice', numero, emissao: dataBR(prim(txt, /Data da fatura:\s*(\d{2}\/\d{2}\/\d{4})/i)), valor,
    fornecedor_nome: 'Microsoft do Brasil', fornecedor_cnpj: null,
    descricao: [produto, periodo ? `período ${periodo}` : null].filter(Boolean).join(' · ') || null,
    forma_pagamento: naoPague ? 'Cartão de crédito' : null,
    parcelas: limite ? [{ numero: 1, vencimento: limite, valor }] : [],
    itens: [],
  }
}

// ── detalhamento de consumo (anexo da NF) ──
function lerDetalhamento(txt) {
  const m = txt.match(/NF\s+(\d+)\s+Valor Total da NF em R\$\s*([\d\s.]+,\d{2})/i)
  if (!m) return null
  return { tipo: 'detalhamento', numero: m[1], valor: num(m[2].replace(/\s/g, '')) }
}

// ── XML ──
const tags = (el, nome) => (el ? [...el.getElementsByTagNameNS('*', nome)] : [])
const tag = (el, nome) => tags(el, nome)[0] || null
const val = (el, nome) => { const t = tag(el, nome); return t ? limpa(t.textContent) : null }

const PAGAMENTO_NFE = {
  '01': 'Dinheiro', '02': 'Cheque', '03': 'Cartão de crédito', '04': 'Cartão de débito', '05': 'Crédito loja',
  '10': 'Vale alimentação', '11': 'Vale refeição', '12': 'Vale presente', '13': 'Vale combustível',
  '15': 'Boleto', '16': 'Depósito', '17': 'PIX', '18': 'Transferência', '19': 'Programa de fidelidade', '90': 'Sem pagamento', '99': 'Outros',
}

function lerXml(texto) {
  const xml = new DOMParser().parseFromString(texto.replace(/^\uFEFF/, ''), 'application/xml')
  if (xml.getElementsByTagName('parsererror').length) return null

  // NF-e (produto)
  const infNFe = tag(xml, 'infNFe')
  if (infNFe) {
    const ide = tag(infNFe, 'ide'), emit = tag(infNFe, 'emit')
    const dups = tags(tag(infNFe, 'cobr'), 'dup').map((d, i) => ({
      numero: Number(val(d, 'nDup')) || i + 1, vencimento: dataISO(val(d, 'dVenc')), valor: num(val(d, 'vDup')),
    }))
    const tPag = tags(infNFe, 'tPag').map(t => PAGAMENTO_NFE[limpa(t.textContent)] || null).filter(Boolean)
    const itens = tags(infNFe, 'det').map(d => ({ descricao: val(d, 'xProd'), valor: num(val(d, 'vProd')) }))
    return {
      tipo: 'nfe', numero: val(ide, 'nNF'), emissao: dataISO(val(ide, 'dhEmi') || val(ide, 'dEmi')),
      valor: num(val(tag(infNFe, 'ICMSTot'), 'vNF')),
      fornecedor_nome: val(emit, 'xNome'), fornecedor_cnpj: soDigitos(val(emit, 'CNPJ') || val(emit, 'CPF')) || null,
      descricao: itens.map(i => i.descricao).filter(Boolean).slice(0, 3).join(' · ') || null,
      forma_pagamento: [...new Set(tPag)].join(' + ') || (dups.length ? 'Boleto' : null),
      parcelas: dups, itens: [], itens_nfe: itens,
    }
  }

  // NFS-e padrão nacional
  const infNFSe = tag(xml, 'infNFSe')
  if (infNFSe) {
    const emit = tag(infNFSe, 'emit') || tag(xml, 'prest')
    const infComp = val(xml, 'xInfComp') || ''
    const venc = dataBR(prim(infComp, /vencimento em (\d{2}\/\d{2}\/\d{4})/i))
    const valor = num(val(tag(infNFSe, 'valores'), 'vLiq')) ?? num(val(xml, 'vServ'))
    return {
      tipo: 'nfse', numero: val(infNFSe, 'nNFSe'),
      emissao: dataISO(val(tag(xml, 'infDPS'), 'dhEmi') || val(infNFSe, 'dhProc')),
      valor,
      fornecedor_nome: val(emit, 'xNome'), fornecedor_cnpj: soDigitos(val(emit, 'CNPJ') || val(emit, 'CPF')) || null,
      descricao: limpa((val(xml, 'xDescServ') || '').split(/Informacao conforme|CONFORME LEI/i)[0]).slice(0, 300) || null,
      forma_pagamento: venc ? 'Boleto' : null,
      parcelas: venc ? [{ numero: 1, vencimento: venc, valor }] : [],
      itens: [],
    }
  }

  // NFS-e ABRASF (várias prefeituras)
  const infNfse = tag(xml, 'InfNfse')
  if (infNfse) {
    const prest = tag(infNfse, 'PrestadorServico') || tag(infNfse, 'Prestador')
    return {
      tipo: 'nfse', numero: val(infNfse, 'Numero'),
      emissao: dataISO(val(infNfse, 'DataEmissao')),
      valor: num(val(infNfse, 'ValorLiquidoNfse')) ?? num(val(infNfse, 'ValorServicos')),
      fornecedor_nome: val(prest, 'RazaoSocial') || val(prest, 'NomeFantasia'),
      fornecedor_cnpj: soDigitos(val(prest, 'Cnpj') || val(prest, 'Cpf')) || null,
      descricao: (val(infNfse, 'Discriminacao') || '').slice(0, 300) || null,
      forma_pagamento: null, parcelas: [], itens: [],
    }
  }
  return null
}

// ── leitura de um arquivo ──
export async function lerArquivo(file) {
  const nome = file.name
  const ext = nome.split('.').pop().toLowerCase()
  try {
    if (ext === 'xml' || ext === 'txt') {
      const txt = await file.text()
      if (!/^\s*(\uFEFF)?</.test(txt)) return { arquivo: nome, tipo: 'desconhecido', aviso: 'Arquivo de texto sem XML.' }
      const d = lerXml(txt)
      return d ? { arquivo: nome, ...d } : { arquivo: nome, tipo: 'desconhecido', aviso: 'XML de um tipo que ainda não é lido (esperado NF-e ou NFS-e).' }
    }
    if (ext !== 'pdf') return { arquivo: nome, tipo: 'desconhecido', aviso: 'Formato não suportado (use PDF ou XML).' }
    return lerTextoPdf(await textoDoPdf(file), nome)
  } catch (e) {
    return { arquivo: nome, tipo: 'desconhecido', aviso: 'Não foi possível ler: ' + (e.message || String(e)) }
  }
}

// detecta o layout pelo texto do PDF (separado para poder testar fora do navegador)
export function lerTextoPdf(txt, nome) {
  if (limpa(txt).length < 30) return { arquivo: nome, tipo: 'desconhecido', aviso: 'PDF sem texto (escaneado/imagem). Importe o XML da nota.' }
  let d = null
  if (/DISCRIMINA[ÇC][ÃA]O DOS SERVI[ÇC]OS/i.test(txt) && /FATURA DE SERVI/i.test(txt)) d = lerFaturaServicos(txt)
  else if (/DANFSe/i.test(txt)) d = lerDanfse(txt)
  else if (/NOTA FISCAL ELETR[ÔO]NICA DE SERVI[ÇC]OS/i.test(txt)) d = lerNfseSaoPaulo(txt)
  else if (/N[úu]mero da fatura:/i.test(txt)) d = lerInvoiceMicrosoft(txt)
  else if (/Valor Total da NF em R\$/i.test(txt)) d = lerDetalhamento(txt)
  if (!d) d = lerBoleto(txt, nome)
  return d ? { arquivo: nome, ...d } : { arquivo: nome, tipo: 'desconhecido', aviso: 'Layout não reconhecido.' }
}

// ── junta os arquivos: boletos viram parcelas do documento; fatura Microsoft completa a NFS-e; XML e PDF da mesma nota viram um só ──
export function agruparDocumentos(lidos) {
  const docs = []
  const avisos = []
  const chave = (d) => `${d.tipo === 'invoice' ? 'invoice' : (d.tipo === 'fatura' ? 'fatura' : 'nota')}|${d.numero}`
  const porChave = new Map()
  const ehXml = (d) => /\.(xml|txt)$/i.test(d.arquivo || '') ? 0 : 1
  const principais = lidos.filter(x => ['fatura', 'nfse', 'nfe', 'invoice'].includes(x.tipo)).sort((a, b) => ehXml(a) - ehXml(b))
  for (const d of principais) {
    if (!d.numero) { avisos.push({ arquivo: d.arquivo, texto: 'Número do documento não encontrado.' }); continue }
    const k = chave(d)
    const ja = porChave.get(k)
    if (ja) {
      // mesma nota em XML e PDF: preenche só o que falta
      for (const c of ['emissao', 'valor', 'fornecedor_nome', 'fornecedor_cnpj', 'descricao', 'forma_pagamento']) if (ja[c] == null && d[c] != null) ja[c] = d[c]
      if (!ja.parcelas.length && d.parcelas?.length) ja.parcelas = d.parcelas
      if (!ja.itens.length && d.itens?.length) { ja.itens = d.itens; ja.total_horas = d.total_horas }
      ja.arquivos.push(d.arquivo)
      continue
    }
    const novo = { ...d, parcelas: [...(d.parcelas || [])], itens: d.itens || [], arquivos: [d.arquivo] }
    delete novo.arquivo
    porChave.set(k, novo)
    docs.push(novo)
  }
  // fatura Microsoft citada na discriminação da NFS-e → a nota herda forma de pagamento e data limite
  for (const inv of docs.filter(d => d.tipo === 'invoice')) {
    const nota = docs.find(d => d.tipo === 'nfse' && (d.descricao || '').includes(inv.numero))
    if (!nota) continue
    nota.forma_pagamento = nota.forma_pagamento || inv.forma_pagamento
    if (!nota.parcelas.length) nota.parcelas = inv.parcelas.map(p => ({ ...p, valor: nota.valor ?? p.valor }))
    nota.descricao = [inv.descricao, nota.descricao && !nota.descricao.startsWith(inv.numero) ? nota.descricao : null].filter(Boolean).join(' — ') || nota.descricao
    nota.fatura_ref = inv.numero
    nota.arquivos.push(...inv.arquivos)
    inv._absorvida = true
  }
  const finais = docs.filter(d => !d._absorvida)
  // boletos → parcelas
  const boletosPorDoc = new Map()
  for (const b of lidos.filter(x => x.tipo === 'boleto')) {
    const alvo = finais.find(d => d.numero === b.numero) || finais.find(d => d.fatura_ref && d.fatura_ref === b.numero)
    if (!alvo) { avisos.push({ arquivo: b.arquivo, texto: `Boleto do documento ${b.numero || '?'} sem a fatura/nota junto — importe os dois.` }); continue }
    if (!boletosPorDoc.has(alvo)) boletosPorDoc.set(alvo, [])
    boletosPorDoc.get(alvo).push(b)
  }
  for (const [d, bs] of boletosPorDoc) {
    bs.sort((a, b) => (a.parcela || 99) - (b.parcela || 99) || String(a.vencimento).localeCompare(String(b.vencimento)))
    d.parcelas = bs.map((b, i) => ({ numero: b.parcela || i + 1, vencimento: b.vencimento, valor: b.valor }))
    d.forma_pagamento = 'Boleto'
    if (!d.fornecedor_nome) d.fornecedor_nome = bs.find(b => b.fornecedor_nome)?.fornecedor_nome || null
    d.arquivos.push(...bs.map(b => b.arquivo))
  }
  for (const x of lidos.filter(x => x.tipo === 'detalhamento')) {
    const alvo = finais.find(d => d.numero === x.numero)
    if (alvo) alvo.arquivos.push(x.arquivo)
    else avisos.push({ arquivo: x.arquivo, texto: `Detalhamento da NF ${x.numero} — importe também o XML da nota.` })
  }
  for (const x of lidos.filter(x => x.tipo === 'desconhecido')) avisos.push({ arquivo: x.arquivo, texto: x.aviso })
  // conferência das parcelas com o total
  for (const d of finais) {
    const soma = d.parcelas.reduce((s, p) => s + (Number(p.valor) || 0), 0)
    d.parcelas_divergem = d.parcelas.length > 0 && d.valor != null && Math.abs(soma - d.valor) > 0.05
  }
  return { docs: finais, avisos }
}

// ── casamento com os lançamentos ──
const STOP = new Set(['de', 'do', 'da', 'dos', 'das', 'e', 'o', 'a', 'os', 'as', 'no', 'na', 'em', 'para', 'por', 'com', 'um', 'uma', 'caioba', 'trucks'])
const palavras = (s) => new Set(String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length >= 3 && !STOP.has(w)))
export function similaridade(a, b) {
  const A = palavras(a), B = palavras(b)
  if (!A.size || !B.size) return 0
  let inter = 0
  A.forEach(w => { if (B.has(w)) inter++ })
  return inter / Math.min(A.size, B.size)
}
const diasEntre = (a, b) => (a && b ? Math.abs((Date.parse(a) - Date.parse(b)) / DIA) : 999)

// Devolve as linhas da conferência:
//   { origem:'item', item, custo|null, situacao:'ok'|'divergente'|'novo' }   (fatura com itens)
//   { origem:'doc', custo|null, situacao }                                    (nota sem itens: o documento inteiro)
//   e "sobras": lançamentos do período sem documento e não casados
export function conferirDocumento(doc, custos, docIdExistente = null) {
  const livres = custos.filter(c => !c.documento_id || (docIdExistente && c.documento_id === docIdExistente))
  const usados = new Set()
  const linhas = []
  if (doc.itens?.length) {
    const valorHora = doc.total_horas > 0 && doc.valor ? doc.valor / doc.total_horas : null
    // pontua todos os pares e casa do melhor para o pior
    const pares = []
    doc.itens.forEach((it, i) => {
      livres.forEach(c => {
        const sim = similaridade(it.descricao, c.descricao)
        const d = diasEntre(it.data, c.data)
        if (d > 3 && sim < 0.6) return
        if (sim < 0.3) return
        const mesmasHoras = it.horas != null && c.horas != null && Math.abs(Number(c.horas) - it.horas) < 0.01
        pares.push({ i, c, score: sim * 10 + (d === 0 ? 3 : d <= 3 ? 1 : 0) + (mesmasHoras ? 2 : 0) })
      })
    })
    pares.sort((a, b) => b.score - a.score)
    const casado = new Map()
    for (const p of pares) {
      if (casado.has(p.i) || usados.has(p.c.id)) continue
      casado.set(p.i, p.c); usados.add(p.c.id)
    }
    doc.itens.forEach((it, i) => {
      const c = casado.get(i) || null
      const valorItem = valorHora && it.horas != null ? Math.round(valorHora * it.horas * 100) / 100 : null
      let situacao = 'novo', diferencas = []
      if (c) {
        if (it.horas != null && Math.abs(Number(c.horas || 0) - it.horas) >= 0.01) diferencas.push('horas')
        if (valorItem != null && Math.abs(Number(c.valor || 0) - valorItem) > 0.05) diferencas.push('valor')
        if (c.data !== it.data) diferencas.push('data')
        situacao = diferencas.length ? 'divergente' : 'ok'
      }
      linhas.push({ origem: 'item', item: { ...it, valor: valorItem }, custo: c, situacao, diferencas })
    })
  } else {
    // documento sem itens: procura lançamento com o mesmo valor perto da emissão, ou a mesma descrição
    let melhor = null, melhorScore = 0
    livres.forEach(c => {
      const mesmoValor = doc.valor != null && Math.abs(Number(c.valor || 0) - doc.valor) <= 0.05
      const sim = similaridade(doc.descricao, c.descricao)
      const d = diasEntre(doc.emissao, c.data)
      const score = (mesmoValor ? 5 : 0) + sim * 4 + (d <= 15 ? 2 : d <= 45 ? 1 : 0)
      if ((mesmoValor && d <= 45) || sim >= 0.6) if (score > melhorScore) { melhor = c; melhorScore = score }
    })
    if (melhor) usados.add(melhor.id)
    const dif = melhor && doc.valor != null && Math.abs(Number(melhor.valor || 0) - doc.valor) > 0.05 ? ['valor'] : []
    linhas.push({ origem: 'doc', item: { data: doc.emissao, descricao: doc.descricao || `${doc.fornecedor_nome || ''} ${doc.numero}`.trim(), horas: null, valor: doc.valor }, custo: melhor, situacao: melhor ? (dif.length ? 'divergente' : 'ok') : 'novo', diferencas: dif })
  }
  // lançamentos sem documento no período dos itens (± 3 dias) que não casaram com nada
  let sobras = []
  if (doc.itens?.length) {
    const datas = doc.itens.map(i => i.data).sort()
    const ini = datas[0], fim = datas.at(-1)
    sobras = livres.filter(c => !usados.has(c.id) && !c.documento_id && diasEntre(c.data, ini) <= 3 + diasEntre(ini, fim) && c.data >= addDias(ini, -3) && c.data <= addDias(fim, 3))
  }
  return { linhas, sobras }
}
const addDias = (iso, n) => new Date(Date.parse(iso) + n * DIA).toISOString().slice(0, 10)

export const TIPOS_DOCUMENTO = { fatura: 'Fatura', nfse: 'NFS-e', nfe: 'NF-e', invoice: 'Fatura', boleto: 'Boleto' }
export const FORMAS_PAGAMENTO = ['Boleto', 'PIX', 'Transferência', 'Cartão de crédito', 'Cartão de débito', 'Débito em conta', 'Dinheiro', 'Outros']
