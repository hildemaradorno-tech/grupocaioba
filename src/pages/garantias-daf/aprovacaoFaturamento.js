import { useEffect, useMemo, useState } from 'react'
import { apiService } from '../../services/api'

// Com Garantista › card Aprovada: prazo para faturar depois da autorização (status FA — Financeiro Aprovado).
// O início é o dia em que a garantia virou FA (último registro no histórico de status, gar_garantias_log).
// Mesma regra do KPI "Garantias Aprovada sem Faturamento" da Matriz (backend/services/kpiGarantias.js).

// garantias → Map id → 'aaaa-mm-dd' (dia local em que virou FA), só das que estão em FA
export function useDatasAprovacao(garantias, ativo = true) {
  const ids = useMemo(() => (garantias || []).filter(g => g.status_codigo === 'FA').map(g => g.id).sort().join(','), [garantias])
  const [datas, setDatas] = useState(() => new Map())
  useEffect(() => {
    if (!ativo || !ids) { setDatas(new Map()); return }
    let vivo = true
    apiService.getDatasStatusGarantias(ids.split(','), 'FA')
      .then(m => { if (vivo) setDatas(m) })
      .catch(() => { if (vivo) setDatas(new Map()) })
    return () => { vivo = false }
  }, [ids, ativo])
  return datas
}

const hojeISO = () => new Date().toLocaleDateString('sv')
export const diasDesdeAprovacao = (inicio) => (inicio
  ? Math.max(0, Math.round((new Date(hojeISO() + 'T12:00:00') - new Date(inicio + 'T12:00:00')) / 86400000))
  : null)

// 'prazo' = até N dias · 'fora' = mais de N dias · sem data de aprovação = 'fora' (para não sumir do controle)
export function situacaoFaturamento(inicio, prazo) {
  const d = diasDesdeAprovacao(inicio)
  return d === null || d > prazo ? 'fora' : 'prazo'
}
