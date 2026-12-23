// Busca de conta contábil por código ou texto (23/12/2026) — usada em todas as abas da DRE 2.0 / Orçamento.
// • Código com ou sem pontos: "3.1.1.01.001", "31101001" ou "3.1.1" acham a mesma conta.
// • Texto sem diferença de maiúsculas e acentos: "manutencao" acha "MANUTENÇÃO".
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const soDigitos = (s) => String(s || '').replace(/\D/g, '')

export function casaConta(termo, codigo, descricao) {
  const t = semAcento(termo).trim()
  if (!t) return true
  const cod = semAcento(codigo)
  if (cod.includes(t) || semAcento(descricao).includes(t) || `${cod} - ${semAcento(descricao)}`.includes(t)) return true
  // termo só com números, pontos, traços ou espaços: compara os dígitos (ignora os pontos)
  if (/^[\d.\-\s]+$/.test(t)) {
    const d = soDigitos(t)
    return !!d && soDigitos(codigo).includes(d)
  }
  return false
}
