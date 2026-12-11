import { useCallback, useEffect, useState } from 'react'

// Na Oficina (Em Andamento) — O.S. que o mecânico já encerrou e continuam abertas no Dealer.net.
// Fonte: GET /api/garantias/sharepoint/aberta/mecanico (ROF036 — Cartão Tarefa, último Término de cada O.S.).
// Usado pelo card/tabela do Controle e pelo card do Dashboard, para os dois mostrarem os mesmos números.
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
const chave = (r) => [r.empresa_nome, r.os_numero, r.tipo_os_sigla].map(v => String(v ?? '').trim().toUpperCase()).join('|')

// estado: 'carregando' | 'ok' | 'erro'. ativo=false não busca nada.
export function useEncerramentoMecanico(ativo = true) {
  const [mapa, setMapa] = useState(() => new Map())
  const [estado, setEstado] = useState('carregando')
  const recarregar = useCallback(() => {
    if (!ativo) return
    setEstado('carregando')
    fetch(`${BACKEND_URL}/api/garantias/sharepoint/aberta/mecanico`)
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json() })
      .then(d => { setMapa(new Map((d.rows || []).map(r => [chave(r), r]))); setEstado('ok') })
      .catch(() => setEstado('erro'))
  }, [ativo])
  useEffect(() => { recarregar() }, [recarregar])
  return { mapa, estado, recarregar }
}

// Dias corridos (pela data do calendário) do encerramento do mecânico até hoje
const diasDesde = (fim) => {
  const h = new Date(), f = new Date(fim.slice(0, 10) + 'T12:00:00')
  return Math.max(0, Math.round((new Date(h.getFullYear(), h.getMonth(), h.getDate(), 12) - f) / 86400000))
}

// Acrescenta à linha da O.S.: mecanico_fim, mecanico_nome, mecanico_encerrado e dias_mecanico
// (dias_mecanico só quando o mecânico encerrou e a O.S. continua aberta; senão null)
export function comMecanico(r, mapa) {
  const m = mapa.get(chave(r))
  const encerrado = !!m?.mecanico_encerrado
  return {
    ...r,
    mecanico_fim: m?.mecanico_fim || '', mecanico_nome: m?.mecanico_nome || '', mecanico_encerrado: encerrado,
    dias_mecanico: encerrado && !r.fechado_data ? diasDesde(m.mecanico_fim) : null,
  }
}

// 'prazo' = até N dias · 'fora' = mais de N dias · null = mecânico ainda não encerrou (ou sem marcação)
export const situacaoMecanico = (r, prazo) => (r.dias_mecanico == null ? null : r.dias_mecanico > prazo ? 'fora' : 'prazo')

// Quantidade e valor das O.S. que o mecânico já encerrou e continuam abertas, sem repetir a mesma O.S. + tipo
export function resumoMecanico(rows) {
  const out = { qtd: 0, valor: 0, pecas: 0, servicos: 0 }
  const vistos = new Set()
  for (const r of rows) {
    const k = chave(r)
    if (r.dias_mecanico == null || vistos.has(k)) continue
    vistos.add(k)
    out.qtd += 1
    out.valor += Number(r.total || 0)
    out.pecas += Number(r.produto || 0)
    out.servicos += Number(r.servico || 0)
  }
  return out
}

export const fmtEncerramento = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 16)}` : '')
