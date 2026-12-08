import React from 'react'
import ManualSuporte from './ManualSuporte'

// Suporte › Manuais › Orientações Sistema Dattos (08/12/2026)
export default function ManualDattos() {
  return (
    <ManualSuporte
      manual="dattos"
      menuPath="suporte/manual-dattos"
      titulo="Orientações Sistema Dattos"
      descricao="Perguntas e respostas sobre o Dattos: atualização dos arquivos, agendamentos, conferência do processamento, integrações e suporte."
    />
  )
}
