import { supabase } from '../../services/supabaseClient'

// Suporte › Manuais: tópicos (sup_manual_topicos) com passos (sup_manual_passos); prints e vídeos no
// bucket privado 'suporte-manuais' (abertos por URL assinada). Migration: supabase/migrations/sup_manuais.sql.
// Desde 04/12/2026 só imagens, comprimidas no navegador antes de subir (sup_manuais_so_imagens.sql);
// vídeo entra só por link (YouTube, SharePoint...), para não ocupar espaço nem consumo do Supabase.
const BUCKET = 'suporte-manuais'
export const LIMITE_ORIGINAL = 20 * 1024 * 1024   // print/foto antes de comprimir
export const LIMITE_ARQUIVO = 2 * 1024 * 1024     // depois de comprimir (mesmo limite do bucket)
export const TIPOS_ACEITOS = ['image/png', 'image/jpeg', 'image/webp']
const LARGURA_MAX = 1600
const QUALIDADE = 0.82

async function emailLogado() {
  const { data } = await supabase.auth.getSession()
  return data?.session?.user?.email || null
}

export async function listarTopicos(manual) {
  const { data, error } = await supabase.from('sup_manual_topicos')
    .select('id, manual, categoria, titulo, descricao, ordem, atualizado_em, atualizado_por')
    .eq('manual', manual)
    .order('categoria', { ascending: true, nullsFirst: false })
    .order('ordem', { ascending: true })
    .order('titulo', { ascending: true })
  if (error) throw error
  return data || []
}

export async function carregarPassos(topicoId) {
  const { data, error } = await supabase.from('sup_manual_passos')
    .select('*').eq('topico_id', topicoId).order('ordem', { ascending: true })
  if (error) throw error
  return data || []
}

// URLs assinadas (1 h) de todos os arquivos dos passos, num pedido só: { path: url }
export async function urlsDosPassos(passos) {
  const paths = passos.filter(p => p.path).map(p => p.path)
  if (!paths.length) return {}
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600)
  if (error) throw error
  return Object.fromEntries((data || []).filter(d => d.signedUrl).map(d => [d.path, d.signedUrl]))
}

export function validarArquivo(file) {
  if (!TIPOS_ACEITOS.includes(file.type)) throw new Error('envie só imagem (PNG, JPG ou WEBP). Para vídeo, use "Link de vídeo" (YouTube, SharePoint...).')
  if (file.size > LIMITE_ORIGINAL) throw new Error(`"${file.name}" passa de 20 MB.`)
}

// Reduz para no máx. 1600 px de largura e converte para WEBP (JPEG se o navegador não gerar WEBP).
// Um print de tela cheia cai de ~1,5 MB para ~100-250 KB. Se não ficar menor, mantém o original.
export async function comprimirImagem(file) {
  validarArquivo(file)
  const bitmap = await createImageBitmap(file)
  const escala = Math.min(1, LARGURA_MAX / bitmap.width)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * escala)
  canvas.height = Math.round(bitmap.height * escala)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff' // fundo branco caso a imagem tenha transparência e vire JPEG
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  const gerar = (tipo) => new Promise(res => canvas.toBlob(res, tipo, QUALIDADE))
  let blob = await gerar('image/webp')
  if (!blob || blob.type !== 'image/webp') blob = await gerar('image/jpeg')
  let final = file
  if (blob && blob.size < file.size) {
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg'
    const base = (file.name || 'imagem').replace(/\.[^.]+$/, '')
    final = new File([blob], `${base}.${ext}`, { type: blob.type })
  }
  if (final.size > LIMITE_ARQUIVO) throw new Error(`"${file.name}" ficou com mais de 2 MB mesmo comprimida. Recorte só a parte da tela que importa.`)
  return final
}

async function enviarArquivo(topicoId, file) {
  if (!TIPOS_ACEITOS.includes(file.type) || file.size > LIMITE_ARQUIVO) throw new Error(`"${file.name}" não é uma imagem válida de até 2 MB.`)
  const ext = (file.name?.split('.').pop() || 'webp').toLowerCase()
  const path = `${topicoId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type })
  if (error) throw error
  return path
}

// Grava o tópico e todos os passos de uma vez. `passos` = estado do editor; passo com `arquivoNovo`
// (File) sobe agora. Arquivos que deixaram de ser usados são apagados do bucket só depois de gravar.
export async function salvarTopico({ manual, topico, passos, pathsOriginais = [] }) {
  const email = await emailLogado()
  const dados = {
    manual,
    categoria: topico.categoria?.trim() || null,
    titulo: topico.titulo.trim(),
    descricao: topico.descricao?.trim() || null,
    ordem: Number(topico.ordem) || 0,
    atualizado_em: new Date().toISOString(),
    atualizado_por: email,
  }
  let topicoId = topico.id
  if (topicoId) {
    const { error } = await supabase.from('sup_manual_topicos').update(dados).eq('id', topicoId)
    if (error) throw error
  } else {
    const { data, error } = await supabase.from('sup_manual_topicos').insert({ ...dados, criado_por: email }).select('id').single()
    if (error) throw error
    topicoId = data.id
  }

  const enviados = []
  try {
    const linhas = []
    for (const [i, p] of passos.entries()) {
      let { midia_tipo, path, nome_arquivo, content_type, tamanho, url } = p
      if (p.arquivoNovo) {
        path = await enviarArquivo(topicoId, p.arquivoNovo)
        enviados.push(path)
        midia_tipo = 'imagem'
        nome_arquivo = p.arquivoNovo.name || null
        content_type = p.arquivoNovo.type
        tamanho = p.arquivoNovo.size
        url = null
      }
      if (midia_tipo === 'link') { path = null; nome_arquivo = null; content_type = null; tamanho = null; url = url?.trim() || null; if (!url) midia_tipo = null }
      if (!midia_tipo) { path = null; nome_arquivo = null; content_type = null; tamanho = null; url = null }
      linhas.push({
        topico_id: topicoId, ordem: i + 1,
        titulo: p.titulo?.trim() || null, texto: p.texto?.trim() || null,
        midia_tipo: midia_tipo || null, path: path || null, nome_arquivo, content_type, tamanho, url,
      })
    }
    const { error: eDel } = await supabase.from('sup_manual_passos').delete().eq('topico_id', topicoId)
    if (eDel) throw eDel
    if (linhas.length) {
      const { error: eIns } = await supabase.from('sup_manual_passos').insert(linhas)
      if (eIns) throw eIns
    }
    const emUso = new Set(linhas.map(l => l.path).filter(Boolean))
    const sobras = pathsOriginais.filter(pth => !emUso.has(pth))
    if (sobras.length) await supabase.storage.from(BUCKET).remove(sobras)
  } catch (e) {
    if (enviados.length) await supabase.storage.from(BUCKET).remove(enviados)
    throw e
  }
  return topicoId
}

export async function excluirTopico(topicoId) {
  const passos = await carregarPassos(topicoId)
  // Arquivos primeiro: a permissão no bucket depende do tópico ainda existir (sup_manual_dattos.sql).
  const paths = passos.map(p => p.path).filter(Boolean)
  if (paths.length) {
    const { error: eArq } = await supabase.storage.from(BUCKET).remove(paths)
    if (eArq) throw eArq
  }
  const { error } = await supabase.from('sup_manual_topicos').delete().eq('id', topicoId)
  if (error) throw error
}

// Link de vídeo: YouTube e Vimeo viram player embutido; o resto abre em nova aba.
export function urlEmbutida(url) {
  if (!url) return null
  try {
    const u = new URL(url)
    const host = u.hostname.replace(/^www\./, '')
    if (host === 'youtu.be') return `https://www.youtube.com/embed/${u.pathname.slice(1)}`
    if (host.endsWith('youtube.com')) {
      if (u.pathname.startsWith('/embed/')) return url
      if (u.pathname.startsWith('/shorts/')) return `https://www.youtube.com/embed/${u.pathname.split('/')[2]}`
      const v = u.searchParams.get('v')
      if (v) return `https://www.youtube.com/embed/${v}`
    }
    if (host === 'vimeo.com') {
      const id = u.pathname.split('/').filter(Boolean)[0]
      if (/^\d+$/.test(id || '')) return `https://player.vimeo.com/video/${id}`
    }
  } catch { /* URL inválida: cai no link simples */ }
  return null
}
