/**
 * Lançamento de Entrada de Documentos › leitura do XML (29/12/2026).
 * Um leitor por tipo de documento: NF-e (55), CT-e (57), NFS-e nacional e NFS-e/RPS ABRASF.
 * Para um tipo novo: escrever a função e acrescentar em LEITORES (e o tipo no CHECK de ent_documentos).
 * Só lê; não valida assinatura digital nem consulta a SEFAZ — cancelamento posterior à emissão não aparece aqui.
 */
import { XMLParser } from 'fast-xml-parser'

const parser = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: '@', removeNSPrefix: true, parseTagValue: false, parseAttributeValue: false, trimValues: true,
})

const lista = (v) => (v === undefined || v === null || v === '' ? [] : Array.isArray(v) ? v : [v])
const txt = (v) => (v === undefined || v === null || typeof v === 'object' ? '' : String(v).trim())
const num = (v) => { const n = Number(txt(v)); return Number.isFinite(n) ? n : 0 }
// CNPJ novo pode ter letras (2026): mantém letras e números
export const soDoc = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
const dia = (v) => (/^\d{4}-\d{2}-\d{2}/.test(txt(v)) ? txt(v).slice(0, 10) : null)
const doc = (p) => soDoc(txt(p?.CNPJ) || txt(p?.CPF) || txt(p?.Cnpj) || txt(p?.Cpf) || txt(p?.idEstrangeiro))
const pessoa = (p, end) => ({ cnpj: doc(p), nome: txt(p?.xNome) || txt(p?.RazaoSocial), municipio: txt(end?.xMun), uf: txt(end?.UF) })

function lerNFe(raiz) {
  const nfe = raiz.nfeProc?.NFe || raiz.NFe
  const inf = nfe?.infNFe
  if (!inf) return null
  const tot = inf.total?.ICMSTot || {}
  const prot = raiz.nfeProc?.protNFe?.infProt || {}
  const itens = lista(inf.det).map(d => {
    const p = d.prod || {}
    const icms = Object.values(d.imposto?.ICMS || {})[0] || {}
    return {
      codigo: txt(p.cProd), descricao: txt(p.xProd), ncm: txt(p.NCM), cfop: txt(p.CFOP), cst: txt(icms.CST) || txt(icms.CSOSN),
      quantidade: num(p.qCom), unidade: txt(p.uCom), valor_unitario: num(p.vUnCom), valor: num(p.vProd), soma_total: txt(p.indTot) !== '0',
      pedido: txt(p.xPed), pedido_item: txt(p.nItemPed), chassi: txt(lista(p.veicProd)[0]?.chassi),
    }
  })
  const totais = Object.fromEntries(['vProd', 'vDesc', 'vICMSDeson', 'vST', 'vFCPST', 'vICMSMonoReten', 'vFrete', 'vSeg', 'vOutro', 'vII', 'vIPI', 'vIPIDevol', 'vICMS', 'vPIS', 'vCOFINS', 'vNF'].map(k => [k, num(tot[k])]))
  totais.vServ = num(inf.total?.ISSQNtot?.vServ)
  return {
    tipo: 'NFE', chave: soDoc(inf['@Id']).replace(/^NFE/, ''), numero: txt(inf.ide?.nNF), serie: txt(inf.ide?.serie),
    emissao: dia(inf.ide?.dhEmi) || dia(inf.ide?.dEmi), natureza: txt(inf.ide?.natOp), tp_nf: txt(inf.ide?.tpNF), finalidade: txt(inf.ide?.finNFe), ambiente: txt(inf.ide?.tpAmb),
    emitente: pessoa(inf.emit, inf.emit?.enderEmit), destinatario: pessoa(inf.dest, inf.dest?.enderDest),
    valor_total: totais.vNF, itens, totais,
    pedidos: [...new Set([txt(inf.compra?.xPed), ...itens.map(i => i.pedido)].filter(Boolean))],
    parcelas: lista(inf.cobr?.dup).map(d => ({ numero: txt(d.nDup), vencimento: dia(d.dVenc), valor: num(d.vDup) })),
    referenciadas: lista(inf.ide?.NFref).map(r => txt(r.refNFe)).filter(Boolean),
    autorizacao: { cstat: txt(prot.cStat), protocolo: txt(prot.nProt), mensagem: txt(prot.xMotivo) },
    observacao: txt(inf.infAdic?.infCpl).slice(0, 4000),
  }
}

// Quem paga o frete (tomador) é quem lança o CT-e; o código aponta para um dos participantes
const TOMADOR = { 0: 'rem', 1: 'exped', 2: 'receb', 3: 'dest' }
const ENDERECO = { rem: 'enderReme', exped: 'enderExped', receb: 'enderReceb', dest: 'enderDest' }
function lerCTe(raiz) {
  const inf = (raiz.cteProc?.CTe || raiz.CTe)?.infCte
  if (!inf) return null
  const prot = raiz.cteProc?.protCTe?.infProt || {}
  const toma3 = inf.ide?.toma3 || inf.ide?.toma03
  const quem = TOMADOR[txt(toma3?.toma)]
  const t4 = inf.ide?.toma4 || inf.ide?.toma04
  const tomador = quem ? pessoa(inf[quem], inf[quem]?.[ENDERECO[quem]]) : pessoa(t4, t4?.enderToma)
  const icms = Object.values(inf.imp?.ICMS || {})[0] || {}
  return {
    tipo: 'CTE', chave: soDoc(inf['@Id']).replace(/^CTE/, ''), numero: txt(inf.ide?.nCT), serie: txt(inf.ide?.serie), emissao: dia(inf.ide?.dhEmi),
    natureza: txt(inf.ide?.natOp), ambiente: txt(inf.ide?.tpAmb), finalidade: txt(inf.ide?.tpCTe),
    emitente: pessoa(inf.emit, inf.emit?.enderEmit), destinatario: tomador,
    remetente: pessoa(inf.rem, inf.rem?.enderReme), recebedor_carga: pessoa(inf.dest, inf.dest?.enderDest),
    valor_total: num(inf.vPrest?.vTPrest),
    itens: [{ codigo: '', descricao: `Frete ${txt(inf.ide?.xMunIni)}/${txt(inf.ide?.UFIni)} → ${txt(inf.ide?.xMunFim)}/${txt(inf.ide?.UFFim)}`, ncm: '', cfop: txt(inf.ide?.CFOP),
      cst: txt(icms.CST) || (txt(icms.indSN) ? 'SN' : ''), quantidade: 1, unidade: 'UN', valor_unitario: num(inf.vPrest?.vTPrest), valor: num(inf.vPrest?.vTPrest), soma_total: true, pedido: '', chassi: '' }],
    totais: { vTPrest: num(inf.vPrest?.vTPrest), vRec: num(inf.vPrest?.vRec), vICMS: num(icms.vICMS) },
    pedidos: [], parcelas: [], referenciadas: lista(inf.infCTeNorm?.infDoc?.infNFe).map(n => txt(n.chave)).filter(Boolean),
    autorizacao: { cstat: txt(prot.cStat), protocolo: txt(prot.nProt), mensagem: txt(prot.xMotivo) },
    observacao: txt(inf.compl?.xObs).slice(0, 4000),
  }
}

function lerNFSeNacional(raiz) {
  const inf = raiz.NFSe?.infNFSe
  const dps = inf?.DPS?.infDPS
  if (!inf || !dps) return null
  const serv = num(dps.valores?.vServPrest?.vServ)
  const trib = dps.valores?.trib || {}
  const fed = trib.tribFed || {}
  const cod = txt(dps.serv?.cServ?.cTribNac)
  const prest = { ...dps.prest, ...inf.emit }
  return {
    tipo: 'NFSE', chave: soDoc(inf['@Id']).replace(/^NFS/, ''), numero: txt(inf.nNFSe), serie: txt(dps.serie), emissao: dia(dps.dhEmi) || dia(inf.dhProc), competencia: dia(dps.dCompet),
    natureza: txt(inf.xTribNac), ambiente: txt(dps.tpAmb),
    emitente: { cnpj: doc(prest), nome: txt(prest.xNome), municipio: txt(inf.xLocEmi), uf: txt(inf.emit?.enderNac?.UF) }, destinatario: pessoa(dps.toma, null),
    valor_total: serv,
    itens: [{ codigo: cod, descricao: txt(dps.serv?.cServ?.xDescServ).slice(0, 2000), ncm: '', cfop: '', cst: '', quantidade: 1, unidade: 'UN', valor_unitario: serv, valor: serv, soma_total: true, pedido: '', chassi: '' }],
    totais: { vServ: serv, vLiq: num(inf.valores?.vLiq), vISSQN: num(inf.valores?.vISSQN), iss_retido: ['2', '3'].includes(txt(trib.tribMun?.tpRetISSQN)),
      vRetIRRF: num(fed.vRetIRRF), vRetCP: num(fed.vRetCP), vRetCSLL: num(fed.vRetCSLL) },
    pedidos: [], parcelas: [], referenciadas: [], autorizacao: { cstat: txt(inf.cStat), protocolo: txt(inf.nDFSe), mensagem: '' },
    observacao: txt(inf.xOutInf).slice(0, 4000),
  }
}

function lerNFSeAbrasf(raiz, chaveArquivo) {
  const inf = (raiz.CompNfse || raiz.ConsultarNfseResposta?.ListaNfse?.CompNfse)?.Nfse?.InfNfse || raiz.Nfse?.InfNfse
  if (!inf) return null
  const dec = inf.DeclaracaoPrestacaoServico?.InfDeclaracaoPrestacaoServico || inf
  const serv = lista(dec.Servico)[0] || {}
  const prest = inf.PrestadorServico || dec.Prestador || {}
  const toma = dec.Tomador || dec.TomadorServico || {}
  const valor = num(serv.Valores?.ValorServicos)
  const cnpjDe = (p, id) => doc(p?.[id]?.CpfCnpj || p?.[id] || p?.CpfCnpj || p)
  return {
    tipo: 'NFSE', chave: chaveArquivo, numero: txt(inf.Numero), serie: '', emissao: dia(inf.DataEmissao), natureza: txt(serv.ItemListaServico), ambiente: '1',
    emitente: { cnpj: cnpjDe(prest, 'IdentificacaoPrestador'), nome: txt(prest.RazaoSocial), municipio: '', uf: '' },
    destinatario: { cnpj: cnpjDe(toma, 'IdentificacaoTomador'), nome: txt(toma.RazaoSocial), municipio: '', uf: '' }, valor_total: valor,
    itens: [{ codigo: txt(serv.ItemListaServico), descricao: txt(serv.Discriminacao).slice(0, 2000), ncm: '', cfop: '', cst: '', quantidade: 1, unidade: 'UN', valor_unitario: valor, valor, soma_total: true, pedido: '', chassi: '' }],
    totais: { vServ: valor }, pedidos: [], parcelas: [], referenciadas: [],
    autorizacao: { cstat: txt(inf.CodigoVerificacao) ? '100' : '', protocolo: txt(inf.CodigoVerificacao), mensagem: '' }, observacao: '',
  }
}

const LEITORES = [lerNFe, lerCTe, lerNFSeNacional, lerNFSeAbrasf]

// Lê o conteúdo do arquivo. Nunca lança erro: o que não reconhece volta como DESCONHECIDO com o motivo.
export function lerXml(conteudo, chaveArquivo = '') {
  let texto = Buffer.isBuffer(conteudo) ? conteudo.toString('utf8') : String(conteudo)
  if (Buffer.isBuffer(conteudo) && /encoding=["']iso-8859-1/i.test(texto.slice(0, 200))) texto = conteudo.toString('latin1')
  try {
    const raiz = parser.parse(texto.replace(/^\uFEFF/, ''))
    for (const ler of LEITORES) {
      const r = ler(raiz, chaveArquivo)
      if (r) return { ...r, chave: r.chave || chaveArquivo, tem_chassi: r.itens.some(i => i.chassi) }
    }
    return { tipo: 'DESCONHECIDO', chave: chaveArquivo, itens: [], erro: `Tipo de XML não reconhecido (${Object.keys(raiz).filter(k => k !== '?xml').join(', ') || 'arquivo vazio'}).` }
  } catch (e) {
    return { tipo: 'DESCONHECIDO', chave: chaveArquivo, itens: [], erro: `Não foi possível ler o XML: ${e.message}` }
  }
}

// Ano e mês de emissão ('2612') pelo nome: NF-e/CT-e (44) nas posições 3-6; NFS-e nacional (50) nas posições 37-40
export function anoMesDaChave(chave) {
  const am = chave.length === 44 ? chave.slice(2, 6) : chave.length === 50 ? chave.slice(36, 40) : ''
  return /^\d{2}(0[1-9]|1[0-2])$/.test(am) ? am : null
}

// Dígito verificador da chave de 44 posições (módulo 11; letras valem o código ASCII − 48, regra do CNPJ alfanumérico)
export function chaveValida(chave) {
  if (!/^[A-Z0-9]{44}$/.test(chave)) return false
  let soma = 0
  for (let i = 0; i < 43; i++) soma += (chave.charCodeAt(42 - i) - 48) * (2 + (i % 8))
  const r = soma % 11
  return Number(chave[43]) === (r < 2 ? 0 : 11 - r)
}
