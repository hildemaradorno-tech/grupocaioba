import React from 'react'
import ManualSuporte from './ManualSuporte'
import { useAuth } from '../../context/AuthContext'
import { RAILWAY_DEPLOY } from './conteudoRailwayDeploy'

// Suporte › Manuais › Integração Deploy Railway (18/12/2026): Parte 1 do administrador e Parte 2 do usuário.
// Conteúdo fixo no código (conteudoRailwayDeploy.js), sem banco de dados.
// Cada parte é liberada no Grupo de Acessos pelas ações ver_parte_1 e ver_parte_2 (19/12/2026); administrador vê as duas.
const MENU = 'suporte/manual-railway'
// Listas fixas: o ManualSuporte recarrega os tópicos quando a referência muda
const PARTE_ADMIN = RAILWAY_DEPLOY.filter(t => t.categoria.startsWith('Parte 1'))
const PARTE_USUARIO = RAILWAY_DEPLOY.filter(t => t.categoria.startsWith('Parte 2'))
const NENHUMA = []
const DESCRICAO_USUARIO = 'Para o seu sistema, que já está pronto, ler os dados direto da pasta do SharePoint, no lugar do import manual. Passo a passo com o Claude Code.'
const PDF_USUARIO = {
  rotulo: 'PDF do usuário',
  dica: 'Só a Parte 2, para enviar ao usuário: na janela de impressão, escolha Salvar como PDF',
  titulo: 'Integração Deploy Railway — Usuário',
  descricao: DESCRICAO_USUARIO,
  topicos: PARTE_USUARIO,
}

export default function ManualRailwayDeploy() {
  const { hasActionOrDefault } = useAuth()
  const parte1 = hasActionOrDefault(MENU, 'ver_parte_1')
  const parte2 = hasActionOrDefault(MENU, 'ver_parte_2')
  const conteudo = parte1 ? (parte2 ? RAILWAY_DEPLOY : PARTE_ADMIN) : (parte2 ? PARTE_USUARIO : NENHUMA)
  return (
    <ManualSuporte
      conteudo={conteudo}
      pdfParcial={parte1 && parte2 ? PDF_USUARIO : null}
      avisoVazio="Nenhuma parte deste manual foi liberada para você. Fale com o administrador do portal."
      menuPath={MENU}
      titulo="Integração Deploy Railway"
      descricao={parte1
        ? 'Como publicar um sistema novo no Railway: a Parte 1 é de quem cria o projeto e libera o acesso; a Parte 2 é do usuário, que testa no localhost e publica com o Claude Code.'
        : DESCRICAO_USUARIO}
    />
  )
}
