import { useCallback, useEffect, useRef, useState } from 'react'
import { getStatusSincronizacao, executarSincronizacaoAgora } from '../services/kpiService'

// Atualização da Matriz de KPIs compartilhada entre telas (Matriz de KPIs e BI Campanha Pós-Venda).
// Um único processo no backend: a sincronização completa grava a Matriz e, no último passo, a
// Campanha (fato_campanha_diario). O backend tem uma trava — enquanto alguém está atualizando,
// ninguém mais consegue iniciar. Este hook consulta /sync/status periodicamente para que o botão
// fique travado em TODAS as telas abertas (de qualquer pessoa) até a atualização terminar.
//   executando: true enquanto há uma atualização rodando no backend (iniciada por qualquer um)
//   porQuem:    e-mail de quem iniciou (quando o backend informa)
//   ultima:     última atualização registrada (kpi_sync_execucoes), para mostrar data e hora na tela
//   iniciar():  dispara a atualização (se já houver uma rodando, só passa a acompanhar)
//   onConcluido(status): chamado quando uma atualização acompanhada termina ('SUCESSO' | 'PARCIAL' | 'ERRO')
const INTERVALO_RODANDO_MS = 5000
const INTERVALO_PARADO_MS = 20000

export function useSincronizacaoKpi(onConcluido) {
  const [executando, setExecutando] = useState(false)
  const [porQuem, setPorQuem] = useState(null)
  const [mensagem, setMensagem] = useState('')
  const [ultima, setUltima] = useState(null)
  const rodandoAntes = useRef(false)
  const concluidoRef = useRef(onConcluido)
  concluidoRef.current = onConcluido

  const consultar = useCallback(async () => {
    const st = await getStatusSincronizacao()
    const ult = st?.ultimaExecucao
    const agora = !!st?.executandoAgora
    if (st?.configurado) setUltima(ult || null) // backend fora do ar: mantém a última conhecida
    setExecutando(agora)
    setPorQuem(agora ? (ult?.status === 'EXECUTANDO' ? ult.usuario_email || null : null) : null)
    // Terminou (estava rodando e parou): avisa a tela para recarregar os dados.
    if (rodandoAntes.current && !agora) {
      const status = ult?.status || 'SUCESSO'
      setMensagem(status === 'ERRO' ? 'A atualização terminou com erro. Os dados não foram atualizados.'
        : status === 'PARCIAL' ? 'Atualização parcial concluída.' : 'Dados atualizados.')
      concluidoRef.current?.(status)
    }
    rodandoAntes.current = agora
    return agora
  }, [])

  // Consulta contínua: rápida enquanto há atualização rodando, lenta quando parada.
  useEffect(() => {
    let vivo = true
    let timer = null
    const ciclo = async () => {
      let agora = false
      try { agora = await consultar() } catch { /* backend fora do ar: tenta de novo no próximo ciclo */ }
      if (vivo) timer = setTimeout(ciclo, agora ? INTERVALO_RODANDO_MS : INTERVALO_PARADO_MS)
    }
    ciclo()
    return () => { vivo = false; clearTimeout(timer) }
  }, [consultar])

  // automatica: disparada sozinha ao abrir a Matriz ou a Campanha (1ª vez no dia) — só muda o aviso.
  const iniciar = useCallback(async (usuarioEmail, { automatica = false } = {}) => {
    setMensagem('')
    try {
      if (await consultar()) {
        setMensagem('Já existe uma atualização em andamento — aguarde terminar.')
        return
      }
      await executarSincronizacaoAgora(usuarioEmail)
      setExecutando(true)
      setPorQuem(usuarioEmail || null)
      rodandoAntes.current = true
      setMensagem(automatica
        ? 'Primeiro acesso do dia: atualizando os dados da Matriz de KPIs e da Campanha… pode levar alguns minutos (os números atuais continuam na tela até terminar).'
        : 'Atualizando a Matriz de KPIs e a Campanha… pode levar alguns minutos.')
    } catch (err) {
      // 409 = outra pessoa iniciou no mesmo instante: passa a acompanhar a dela.
      if (/andamento/i.test(err.message || '')) {
        rodandoAntes.current = true
        setExecutando(true)
        setMensagem('Já existe uma atualização em andamento — aguarde terminar.')
      } else {
        setMensagem(err.message || 'Não foi possível iniciar a atualização.')
      }
    }
  }, [consultar])

  return { executando, porQuem, mensagem, ultima, iniciar }
}

// Atualização automática 1 vez por dia (Matriz, 14/11/2026; Campanha, 28/12/2026): ao abrir a tela, se a última
// Atualização não começou HOJE (horário de Campo Grande), qualquer usuário dispara — o botão gira para todos
// e a tela recarrega ao terminar. Se outra pessoa já estiver atualizando, só acompanha (trava do backend).
export function useAtualizacaoDiaria(sync, usuarioEmail) {
  useEffect(() => {
    let vivo = true
    const dia = (d) => d.toLocaleDateString('en-CA', { timeZone: 'America/Campo_Grande' })
    getStatusSincronizacao().then(st => {
      // configurado false = backend sem Supabase ou fora do ar (kpiService devolve assim): não dispara.
      if (!vivo || !st?.configurado || st?.executandoAgora) return
      const ultima = st?.ultimaExecucao?.iniciado_em
      if (ultima && dia(new Date(ultima)) === dia(new Date())) return
      sync.iniciar(usuarioEmail, { automatica: true })
    }).catch(() => { /* backend fora do ar: segue com os dados guardados */ })
    return () => { vivo = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
