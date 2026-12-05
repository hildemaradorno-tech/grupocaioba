import React from 'react'
import ManualSuporte from './ManualSuporte'

// Suporte › Manuais › Manual Sistema Dealer.net (04/12/2026)
export default function ManualDealernet() {
  return (
    <ManualSuporte
      manual="dealernet"
      menuPath="suporte/manual-dealernet"
      titulo="Manual Sistema Dealer.net"
      descricao="Passo a passo, com prints de tela e vídeos, de como configurar e realizar operações no Dealer.net."
    />
  )
}
