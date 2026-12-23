import { useEffect, useState } from 'react'

// Nome do funcionário responsável ao lado do cargo, nos quadros SEM seletor de funcionário (22/12/2026, pedido do
// usuário). Vem do cadastro de Funcionários (cargo + empresa, ativos) — GET /api/kpi/responsaveis.
// Quadro de várias empresas (Gerente Geral, Processos e Qualidade): o responsável aparece com qualquer empresa marcada.
// Quadros de Setor não têm cargo único: ficam sem nome.
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()

// cargo: regra no cargo (sem acento); empresa: trecho do nome da empresa (fixa) · grupo: 'TRUCKS' | 'MOTOS' ·
// porEmpresa: filtra pelas empresas marcadas (cidades).
const REGRAS = {
  daf: {
    'GERENTE GERAL PÓS-VENDAS': { cargo: /^GERENTE GERAL DE POS-VENDAS$/, grupo: 'TRUCKS' },
    'GERENTE DE SERVIÇO - CAMPO GRANDE': { cargo: /^GERENTE DE SERVICOS?$/, grupo: 'TRUCKS', empresa: 'CAMPO GRANDE' },
    'GERENTE FILIAL - DOURADOS': { cargo: /^GERENTE DE FILIAL/, grupo: 'TRUCKS', empresa: 'DOURADOS' },
    'GERENTE FILIAL - TRÊS LAGOAS': { cargo: /^GERENTE DE FILIAL/, grupo: 'TRUCKS', empresa: 'TRES LAGOAS' },
    'GERENTE FILIAL - CHAPADÃO DO SUL': { cargo: /^GERENTE DE FILIAL/, grupo: 'TRUCKS', empresa: 'CHAPADAO' },
    'GERENTE DE PROCESSOS E QUALIDADE': { cargo: /^GERENTE DE (PROCESSOS|QUALIDADE)/, grupo: 'TRUCKS' },
    'CHEFE DE OFICINA': { cargo: /^CHEFE DE OFICINA$/, grupo: 'TRUCKS', porEmpresa: true },
    'MECÂNICO SÊNIOR LÍDER': { cargo: /^MECANICO SENIOR LIDER$/, grupo: 'TRUCKS', empresa: 'CHAPADAO' },
  },
  honda: {
    'GERENTE PÓS-VENDAS': { cargo: /^GERENTE (GERAL )?DE (SERVICOS?|POS-VENDAS)$/, grupo: 'MOTOS', porEmpresa: true },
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

// casas: cidades marcadas (ex.: ['CAMPO GRANDE','BARRETOS']); vazio = todas.
export function useResponsavelQuadro(titulo, matriz = 'daf', casas = []) {
  const regra = REGRAS[matriz]?.[titulo]
  const [lista, setLista] = useState([])
  useEffect(() => {
    if (!regra) return undefined
    let vivo = true
    carregar().then(l => { if (vivo) setLista(Array.isArray(l) ? l : []) })
    return () => { vivo = false }
  }, [regra])
  if (!regra) return null
  const cidades = (casas || []).map(c => norm(c).replace(/ DO SUL$/, ''))
  const nomes = lista
    .filter(f => regra.cargo.test(norm(f.cargo)))
    .filter(f => norm(f.empresa).includes(regra.grupo))
    .filter(f => !regra.empresa || norm(f.empresa).includes(regra.empresa))
    .filter(f => !regra.porEmpresa || !cidades.length || cidades.some(c => norm(f.empresa).includes(c)))
    .map(f => f.nome)
  return nomes.length ? [...new Set(nomes)].join(' / ') : null
}
