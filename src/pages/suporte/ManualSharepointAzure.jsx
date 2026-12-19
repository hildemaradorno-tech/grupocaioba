import React from 'react'
import ManualSuporte from './ManualSuporte'
import { SHAREPOINT_AZURE } from './conteudoSharepointAzure'

// Suporte › Manuais › Integração SharePoint (18/12/2026): para o administrador que faz a liberação.
// Conteúdo fixo no código (conteudoSharepointAzure.js), sem banco de dados.
export default function ManualSharepointAzure() {
  return (
    <ManualSuporte
      conteudo={SHAREPOINT_AZURE}
      menuPath="suporte/manual-sharepoint-azure"
      titulo="Integração SharePoint"
      descricao="Para o administrador: como liberar o acesso de um sistema a uma única pasta do SharePoint, cadastrar no Railway, conferir, renovar e retirar."
    />
  )
}
