import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { apiService } from '../services/api'

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

// Garantias DAF é só do agrupamento Caiobá Trucks (cadastro de Empresas → Agrupamento).
const AGRUPAMENTO_GARANTIAS = 'caioba trucks'
const ehDoAgrupamento = (e) => normalizar(e.agrupamento_nome) === AGRUPAMENTO_GARANTIAS

// Empresas escolhidas no cabeçalho do Dashboard da Garantias DAF (17/12/2026; várias desde 18/12): lista de ids,
// vazia = todas. Fica na sessão do navegador (ids separados por vírgula) e avisa as telas pelo evento EVENTO_CASA.
const CHAVE_CASA = 'garantias_dashboard_casa'
const EVENTO_CASA = 'garantias:casa'
const lerCasa = () => { try { return (sessionStorage.getItem(CHAVE_CASA) || '').split(',').filter(Boolean) } catch { return [] } }
export function setCasaGarantias(ids) {
  const lista = (Array.isArray(ids) ? ids : [ids]).filter(Boolean)
  try { if (lista.length) sessionStorage.setItem(CHAVE_CASA, lista.join(',')); else sessionStorage.removeItem(CHAVE_CASA) } catch { /* sem sessão */ }
  window.dispatchEvent(new Event(EVENTO_CASA))
}
export function useCasaGarantias() {
  const [casa, setCasa] = useState(lerCasa)
  useEffect(() => {
    const ouvir = () => setCasa(lerCasa())
    window.addEventListener(EVENTO_CASA, ouvir)
    return () => window.removeEventListener(EVENTO_CASA, ouvir)
  }, [])
  return casa
}

// Empresas que o usuário pode ver em Garantias DAF: só as do agrupamento Caiobá Trucks e, para quem
// não é administrador, só as liberadas no grupo (inclusive em "Visualizar como"). Os arquivos do
// SharePoint trazem só o nome da empresa, então o nome é casado com fantasia, nome oficial e nome no
// sistema do cadastro de Empresas, sem diferenciar acento e maiúscula.
// porCasa: true nos dashboards — com uma casa escolhida no cabeçalho, tudo (permiteNome, permiteId, filtrosEmpresa)
// passa a valer só para ela. Casa fora das liberadas para o usuário é ignorada.
export function useEmpresasGarantias({ porCasa = false } = {}) {
  const { isAdminEfetivo, empresasPermitidasEfetivas } = useAuth()
  const restrito = !isAdminEfetivo
  const [empresas, setEmpresas] = useState([])

  useEffect(() => {
    apiService.getEmpresas().then(setEmpresas).catch(() => {})
  }, [])

  const permitidas = useMemo(
    () => empresas.filter(e => ehDoAgrupamento(e) && (!restrito || empresasPermitidasEfetivas.has(e.id))),
    [empresas, restrito, empresasPermitidasEfetivas]
  )
  const casa = useCasaGarantias()
  // casasAtivas: as escolhidas que o usuário pode ver (as demais são ignoradas); vazia = todas
  const chaveCasas = porCasa ? casa.filter(id => permitidas.some(e => e.id === id)).sort().join(',') : ''
  const casasAtivas = useMemo(() => (chaveCasas ? chaveCasas.split(',') : []), [chaveCasas])
  const escopo = useMemo(() => (casasAtivas.length ? permitidas.filter(e => casasAtivas.includes(e.id)) : permitidas), [permitidas, casasAtivas])
  const idsPermitidos = useMemo(() => new Set(escopo.map(e => e.id)), [escopo])
  const nomesPermitidos = useMemo(() => {
    const set = new Set()
    for (const e of escopo) {
      for (const n of [e.empresa_fantasia, e.nome_empresa, e.nome_empresa_sistema]) if (n) set.add(normalizar(n))
    }
    return set
  }, [escopo])

  const permiteId = useCallback((id) => idsPermitidos.has(id), [idsPermitidos])
  const permiteNome = useCallback((nome) => nomesPermitidos.has(normalizar(nome)), [nomesPermitidos])

  // Filtro para as consultas do Supabase (mesmo formato já usado pelas telas). Enquanto o cadastro
  // não carrega, administrador busca tudo (o que não for Trucks é tirado pelas telas via permiteNome).
  const filtrosEmpresa = useMemo(() => {
    if (casasAtivas.length) return { empresa_ids: [...casasAtivas] }
    if (restrito) return { empresa_ids: [...empresasPermitidasEfetivas].filter(id => empresas.length === 0 || idsPermitidos.has(id)) }
    return empresas.length > 0 ? { empresa_ids: [...idsPermitidos] } : {}
  }, [restrito, empresasPermitidasEfetivas, empresas.length, idsPermitidos, casasAtivas])

  // permitidas: todas as liberadas (sem o filtro de empresas) — lista do seletor Empresa
  return { restrito, permiteId, permiteNome, filtrosEmpresa, carregado: empresas.length > 0, permitidas, casasAtivas }
}
