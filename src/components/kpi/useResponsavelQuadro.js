import { useEffect, useState } from 'react'

// Nome do funcionário responsável ao lado do cargo, nos quadros SEM seletor de funcionário (22/12/2026, pedido do
// usuário). Vem do cadastro de Funcionários (cargo + empresa, ativos) — GET /api/kpi/responsaveis.
// Quadro de várias empresas (Gerente Geral, Processos e Qualidade): o responsável aparece com qualquer empresa marcada.
// Quadros de Setor não têm cargo único: ficam sem nome.
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()

// exigeEmpresa (23/12/2026, pedido do usuário): nos quadros de loja/setor, o nome só aparece com uma ou mais empresas
// escolhidas no cabeçalho (com "todas", aviso ao lado do seletor). Gerente Geral e Processos e Qualidade: sempre.
// cargo: regra no cargo (sem acento); empresa: trecho do nome da empresa (fixa) · grupo: 'TRUCKS' | 'MOTOS' ·
// porEmpresa: filtra pelas empresas marcadas (cidades).
const REGRAS = {
  daf: {
    'GERENTE GERAL PÓS-VENDAS': { cargo: /^GERENTE GERAL DE POS-VENDAS$/, grupo: 'TRUCKS' },
    'GERENTE DE SERVIÇO - CAMPO GRANDE': { cargo: /^GERENTE DE SERVICOS?$/, grupo: 'TRUCKS', empresa: 'CAMPO GRANDE', exigeEmpresa: true },
    'GERENTE FILIAL - DOURADOS': { cargo: /^GERENTE DE FILIAL/, grupo: 'TRUCKS', empresa: 'DOURADOS', exigeEmpresa: true },
    'GERENTE FILIAL - TRÊS LAGOAS': { cargo: /^GERENTE DE FILIAL/, grupo: 'TRUCKS', empresa: 'TRES LAGOAS', exigeEmpresa: true },
    'GERENTE FILIAL - CHAPADÃO DO SUL': { cargo: /^GERENTE DE FILIAL/, grupo: 'TRUCKS', empresa: 'CHAPADAO', exigeEmpresa: true },
    'GERENTE DE PROCESSOS E QUALIDADE': { cargo: /^GERENTE DE (PROCESSOS|QUALIDADE)/, grupo: 'TRUCKS' },
    'CHEFE DE OFICINA': { cargo: /^CHEFE DE OFICINA$/, grupo: 'TRUCKS', porEmpresa: true, exigeEmpresa: true },
    'MECÂNICO SÊNIOR LÍDER': { cargo: /^MECANICO SENIOR LIDER$/, grupo: 'TRUCKS', empresa: 'CHAPADAO', exigeEmpresa: true },
    // Venda de Planos de Manutenção (23/12/2026): cargo único no cadastro.
    'CONSULTOR DE PLANO DE MANUTENÇÃO': { cargo: /^CONSULTOR DE PLANO DE MANUTENCAO$/, grupo: 'TRUCKS', porEmpresa: true, exigeEmpresa: true },
    // Setor de Agendamento (23/12/2026): cargo de agendamento no cadastro (hoje Assistente de Agendamento).
    'SETOR DE AGENDAMENTO DE SERVIÇOS': { cargo: /AGENDAMENTO/, grupo: 'TRUCKS', porEmpresa: true, exigeEmpresa: true },
    // Setor Garantia (23/12/2026): cargos de garantia (Analista de Garantia, Garantista…) das empresas marcadas.
    // exigeEmpresa (23/12/2026): o nome só aparece com uma empresa escolhida no cabeçalho (com "todas", a tela avisa).
    'SETOR GARANTIA': { cargo: /GARANT/, grupo: 'TRUCKS', porEmpresa: true, exigeEmpresa: true },
    // Setor de Mecânica (23/12/2026): o responsável pela mecânica de cada loja marcada — Chefe de Oficina (Campo
    // Grande), Gerente Técnico (Dourados), Mecânico Sênior Líder (Chapadão).
    'SETOR DE MECÂNICA': { cargo: /^(CHEFE DE OFICINA|GERENTE TECNICO|MECANICO SENIOR LIDER)$/, grupo: 'TRUCKS', porEmpresa: true, exigeEmpresa: true },
    // Setor Funilaria/Pintura (23/12/2026): o coordenador (só Campo Grande tem funilaria).
    'SETOR FUNILARIA/PINTURA': { cargo: /^COORDENADOR (DE )?FUNILARIA/, grupo: 'TRUCKS', empresa: 'CAMPO GRANDE', exigeEmpresa: true },
  },
  honda: {
    'GERENTE PÓS-VENDAS': { cargo: /^GERENTE (GERAL )?DE (SERVICOS?|POS-VENDAS)$/, grupo: 'MOTOS', porEmpresa: true },
    'SUPERVISOR PÓS-VENDAS': { cargo: /^SUPERVISOR DE POS[ -]VENDAS?$/, grupo: 'MOTOS', porEmpresa: true },
  },
}

let _lista = null // Promise da lista (uma leitura por abertura da tela)
function carregar() {
  if (!_lista) {
    _lista = fetch(`${BACKEND_URL}/api/kpi/responsaveis`).then(r => (r.ok ? r.json() : [])).catch(() => [])
    _lista.then(l => { if (!Array.isArray(l) || !l.length) _lista = null }) // falha/vazio: tenta de novo depois
  }
  return _lista
}

// Pessoas responsáveis pelos quadros informados (aba Resultados, 27/12/2026): [{ nome, quadro }], uma por pessoa e quadro.
export async function responsaveisDosQuadros(titulos, matriz = 'daf') {
  const lista = await carregar()
  const out = []
  for (const titulo of titulos) {
    const regra = REGRAS[matriz]?.[titulo]
    if (!regra || !Array.isArray(lista)) continue
    const nomes = lista
      .filter(f => regra.cargo.test(norm(f.cargo)))
      .filter(f => norm(f.empresa).includes(regra.grupo))
      .filter(f => !regra.empresa || norm(f.empresa).includes(regra.empresa))
      .map(f => f.nome)
    for (const nome of new Set(nomes)) out.push({ nome, quadro: titulo })
  }
  return out
}

// Cargo atual (cadastro de Funcionários, ativos) de cada pessoa: Map nome normalizado → [{ cargo, empresa }]
// (aba Resultados, 27/12/2026: o Individual lista cada pessoa só no quadro do cargo atual).
export async function cargosAtuais() {
  const lista = await carregar()
  const mapa = new Map()
  for (const f of Array.isArray(lista) ? lista : []) {
    const k = norm(f.nome)
    if (!mapa.has(k)) mapa.set(k, [])
    mapa.get(k).push({ cargo: norm(f.cargo), empresa: norm(f.empresa) })
  }
  return mapa
}
export const normNomeCadastro = norm

// Todos os funcionários ativos do cadastro (aba Resultados, 29/12/2026): [{ nome, cargo, empresa }].
let _todos = null
export function funcionariosAtivos() {
  if (!_todos) {
    _todos = fetch(`${BACKEND_URL}/api/kpi/responsaveis?todos=1`).then(r => (r.ok ? r.json() : [])).catch(() => [])
    _todos.then(l => { if (!Array.isArray(l) || !l.length) _todos = null })
  }
  return _todos
}

// Quadro do Bloco 3 (DAF) de uma pessoa pelo cargo + empresa do cadastro — só gerentes com quadro próprio.
export function quadroGerenteDoCargo(cargo, empresa) {
  const c = norm(cargo); const e = norm(empresa)
  for (const [titulo, regra] of Object.entries(REGRAS.daf)) {
    if (!/^GERENTE/.test(titulo)) continue
    if (regra.cargo.test(c) && e.includes(regra.grupo) && (!regra.empresa || e.includes(regra.empresa))) return titulo
  }
  return null
}

// casas: cidades marcadas (ex.: ['CAMPO GRANDE','BARRETOS']); vazio = todas.
// semEscolha: nenhuma empresa escolhida no cabeçalho (todas) — quadros com exigeEmpresa ficam sem nome.
export const exigeEmpresaParaResponsavel = (titulo, matriz = 'daf') => !!REGRAS[matriz]?.[titulo]?.exigeEmpresa
export function useResponsavelQuadro(titulo, matriz = 'daf', casas = [], semEscolha = false) {
  const regra = REGRAS[matriz]?.[titulo]
  const [lista, setLista] = useState([])
  useEffect(() => {
    if (!regra) return undefined
    let vivo = true
    carregar().then(l => { if (vivo) setLista(Array.isArray(l) ? l : []) })
    return () => { vivo = false }
  }, [regra])
  if (!regra || (regra.exigeEmpresa && semEscolha)) return null
  const cidades = (casas || []).map(c => norm(c).replace(/ DO SUL$/, ''))
  const nomes = lista
    .filter(f => regra.cargo.test(norm(f.cargo)))
    .filter(f => norm(f.empresa).includes(regra.grupo))
    .filter(f => !regra.empresa || norm(f.empresa).includes(regra.empresa))
    .filter(f => !regra.porEmpresa || !cidades.length || cidades.some(c => norm(f.empresa).includes(c)))
    .map(f => f.nome)
  return nomes.length ? [...new Set(nomes)].join(' / ') : null
}
