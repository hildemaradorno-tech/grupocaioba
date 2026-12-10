import { buscaComCoringa } from '../../utils/buscaTexto'
import { textoPlano } from './textoFormatado'

// Busca da tela Projetos e do detalhe do projeto: sem acento, sem maiúsculas e sem as marcas de formatação (10/12/2026).
const algumContem = (textos, busca) => textos.some(t => t && buscaComCoringa(textoPlano(t), busca.trim()))

export const comentarioContem = (c, busca) => algumContem([c.texto], busca)

/** Tarefa: nome, descrição, responsável ou qualquer comentário. */
export const tarefaContem = (t, busca) =>
  algumContem([t.nome, t.descricao, t.responsavel_nome], busca) || (t.proj_deliberacoes || []).some(c => comentarioContem(c, busca))

/** Só os dados do próprio projeto (sem olhar as tarefas). */
export const projetoContem = (p, busca) => algumContem([p.nome, p.descricao, p.responsavel_nome, p.responsavel2_nome], busca)
