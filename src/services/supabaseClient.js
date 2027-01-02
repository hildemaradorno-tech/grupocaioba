import { createClient } from '@supabase/supabase-js'
import { resolverPosicaoMecanico } from '../utils/metasMecanico'
import { chaveMenuEmpresa } from '../config/menusEmpresa'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Um cliente só por página: quando o Vite recarrega este arquivo (HMR, no localhost) um segundo
// createClient disputava a trava da sessão com o primeiro e as consultas ficavam presas em
// "Carregando..." até dar F5.
export const supabase = (typeof window !== 'undefined' && window.__supabaseCliente)
  || createClient(supabaseUrl, supabaseAnonKey)
if (typeof window !== 'undefined') window.__supabaseCliente = supabase

// Cabeçalho de autenticação pras rotas do backend que exigem sessão (validada no servidor com o
// mesmo access_token do Supabase Auth).
// getSession devolve a sessão guardada no navegador — com a aba parada (computador suspenso, aba
// em segundo plano) o access_token pode já ter vencido sem a renovação automática ter rodado, e o
// backend respondia "Token inválido ou expirado". Vencendo em menos de 1 min (ou forçado), renova.
let renovacaoEmAndamento = null
const tokenAtual = async (forcarRenovacao = false) => {
  const { data } = await supabase.auth.getSession()
  const sessao = data.session
  if (!sessao) return null
  const venceEm = (sessao.expires_at || 0) * 1000 - Date.now()
  if (forcarRenovacao || venceEm < 60_000) {
    // Várias chamadas ao backend ao mesmo tempo dividem UMA renovação (renovar em paralelo
    // gastava o mesmo refresh token mais de uma vez).
    if (!renovacaoEmAndamento) {
      renovacaoEmAndamento = supabase.auth.refreshSession().finally(() => { renovacaoEmAndamento = null })
    }
    const { data: novo } = await renovacaoEmAndamento
    return novo?.session?.access_token || null
  }
  return sessao.access_token
}

const authHeaders = async () => {
  const token = await tokenAtual()
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// Todas as rotas do backend exigem login: anexa o access_token do Supabase Auth em toda requisição
// feita ao backend (e só a ele — nunca ao Supabase nem a terceiros). Cabeçalho Authorization já
// informado pela chamada é respeitado.
const BACKEND_HOSTS = [
  import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001',
  'https://portal-gestao-backend-production.up.railway.app',
].map(u => u.replace(/\/+$/, ''))

if (typeof window !== 'undefined' && !window.__backendFetchPatched) {
  window.__backendFetchPatched = true
  const fetchOriginal = window.fetch.bind(window)
  window.fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input?.url || ''
    if (!BACKEND_HOSTS.some(h => url.startsWith(h + '/api/'))) return fetchOriginal(input, init)
    const headers = new Headers(init.headers || (typeof input !== 'string' ? input.headers : undefined))
    const token = await tokenAtual()
    // Sempre o token renovado (o Authorization vindo da chamada pode ter sido montado com um vencido).
    if (token) headers.set('Authorization', `Bearer ${token}`)
    // "Visualizar como": o backend responde como o usuário visualizado (só vale se o login real for administrador)
    if (window.__visualizarComoEmail) headers.set('X-Visualizar-Como', window.__visualizarComoEmail)
    // Matriz Empresa: o backend filtra pelas empresas do menu em que a pessoa está
    const menuEmpresa = chaveMenuEmpresa(window.location.pathname)
    if (menuEmpresa) headers.set('X-Menu-Empresa', menuEmpresa)
    const resposta = await fetchOriginal(input, { ...init, headers })
    // Recusado por token vencido: renova a sessão e tenta mais uma vez.
    if (resposta.status === 401 && typeof input === 'string') {
      const novo = await tokenAtual(true)
      if (novo && novo !== token) {
        headers.set('Authorization', `Bearer ${novo}`)
        return fetchOriginal(input, { ...init, headers })
      }
    }
    return resposta
  }
}

// ── Auditoria Externa — fechamento automático de Ciclo ───────────────────────
// O status do ciclo não é mais editável manualmente: fica "em_andamento" até
// que TODAS as Divergências (achados) do ciclo tenham um Plano de Ação
// concluído/validado pela auditoria — aí o ciclo passa sozinho para
// "concluido". Se alguma voltar a ficar pendente depois disso, o ciclo
// reabre ("em_andamento") automaticamente. Chamado sempre que um Plano de
// Ação é criado/editado/excluído.
function calcularRiscoPorValor(totalApontado) {
  const v = Number(totalApontado || 0)
  if (v >= 100000) return 'alta'
  if (v >= 20000) return 'media'
  return 'baixa'
}

async function cicloIdDoAchado(achadoId) {
  const { data } = await supabase.from('audext_achados').select('ciclo_id').eq('id', achadoId).single()
  return data?.ciclo_id || null
}

// Valor Corrigido da divergência = soma do Valor Corrigido de todas as suas
// Ações (audext_planos_acao) — campo travado, recalculado sempre que uma ação
// é criada/editada/excluída.
async function atualizarValorCorrigidoAchado(achadoId) {
  if (!achadoId) return
  try {
    const { data: planos } = await supabase.from('audext_planos_acao').select('valor_corrigido').eq('achado_id', achadoId)
    const soma = (planos || []).reduce((s, p) => s + Number(p.valor_corrigido || 0), 0)
    await supabase.from('audext_achados').update({ valor_corrigido: soma }).eq('id', achadoId)
  } catch (err) {
    console.warn('[auditoria-externa] Falha ao recalcular Valor Corrigido da divergência:', err.message)
  }
}

async function verificarFechamentoCiclo(cicloId) {
  if (!cicloId) return
  try {
    const { data: achados } = await supabase.from('audext_achados').select('id').eq('ciclo_id', cicloId)
    if (!achados || achados.length === 0) return

    const { data: planos } = await supabase
      .from('audext_planos_acao')
      .select('achado_id, status')
      .in('achado_id', achados.map(a => a.id))

    // Uma divergência pode ter várias ações — só conta como resolvida quando
    // TODAS as ações cadastradas estiverem concluídas/validadas (não basta uma).
    const statusPorAchado = new Map()
    for (const p of planos || []) {
      if (!statusPorAchado.has(p.achado_id)) statusPorAchado.set(p.achado_id, [])
      statusPorAchado.get(p.achado_id).push(p.status)
    }

    const todosResolvidos = achados.every(a => {
      const stats = statusPorAchado.get(a.id)
      return !!stats && stats.length > 0 && stats.every(s => s === 'concluido' || s === 'validado_auditoria')
    })

    const { data: ciclo } = await supabase.from('audext_ciclos').select('status').eq('id', cicloId).single()
    if (!ciclo || ciclo.status === 'arquivado') return

    if (todosResolvidos && ciclo.status !== 'concluido') {
      await supabase.from('audext_ciclos').update({ status: 'concluido' }).eq('id', cicloId)
    } else if (!todosResolvidos && ciclo.status === 'concluido') {
      await supabase.from('audext_ciclos').update({ status: 'em_andamento' }).eq('id', cicloId)
    }
  } catch (err) {
    console.warn('[auditoria-externa] Falha ao verificar fechamento automático do ciclo:', err.message)
  }
}

// Política de Comissão se vincula à Fonte/Base de Cálculo por ID (fonte_calculo_id/base_calculo_id),
// não mais por um "código" texto — evita quebrar o vínculo quando a Fonte/Base é renomeada.
const SELECT_POLITICA_COM_FONTE_BASE = `
  *,
  fonte_calculo:dim_fontes_calculo(id, nome, codigo, pasta_sharepoint, prefixo_arquivo, usa_subpasta_ano, subpasta_padrao, linha_cabecalho, coluna_empresa, coluna_data, coluna_funcionario),
  base_calculo:dim_bases_calculo(id, nome, codigo, coluna_valor, coluna_tipo_movimento, tipo_agregacao, desconto_percentual, fonte_microwork_id, fonte_microwork:dim_fontes_microwork(*)),
  regra_comissao:dim_regras_comissao(id, nome, tipo_faixa, meta_tipo, base_politica_ids, meta_equipe_agrupamento_ids, meta_campo, desconto_percentual, faixas:dim_regras_comissao_faixas(ordem, operador, valor, percentual))
`
const enriquecePoliticaFonteBase = (p) => ({
  ...p,
  tipo_evento_nome: p.fonte_calculo?.nome || p.base_calculo?.fonte_microwork?.nome || null,
  base_tipo_nome: p.base_calculo?.nome || null,
})

// Mapeia uma linha aprovada de um rascunho de meta (fato_rascunho_metas_*) pro formato de
// fato_metas_publicadas — usada logo após aprovar (ver approveMetasXEmpresa abaixo), pra
// publicar automaticamente só aquela empresa+tipo+ano, sem precisar de um botão "Publicar"
// separado. Campos que a tabela de origem não tiver (ex: colaborador_id em Terceiros) ficam
// null, que é o valor esperado em fato_metas_publicadas mesmo.
const _uuidOuNull = (v) => (typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) ? v : null

// Contexto usado para publicar: cadastros necessários para gravar a POSIÇÃO ATUAL do funcionário (a mesma
// das telas) e o Segmento/Marca da empresa.
const _contextoPublicacao = async () => {
  const [funcionarios, cargos, boxes, setores, departamentos, empresas] = await Promise.all([
    apiService.getFuncionarios(), apiService.getCargos(), apiService.getBox(),
    apiService.getSetores(), apiService.getDepartamentos(), apiService.getEmpresas(),
  ])
  const boxParaSetor = {}
  boxes.forEach(b => {
    const ids = Array.isArray(b.setor_ids) ? b.setor_ids : (b.setor_id ? [b.setor_id] : [])
    const valido = ids.find(id => setores.some(s => s.id === id))
    if (valido) boxParaSetor[b.id] = valido
  })
  return { funcionarios, cargos, boxes, setores, departamentos, empresas, boxParaSetor }
}

// Departamento / setor / box / cargo publicados, na mesma regra das telas:
//  - Mecânico: posição atual do funcionário no cadastro (com a linha da meta como reserva);
//  - Consultor: setor da linha (Mecânica / Funilaria-Pintura; linha antiga presa a um box reroteia pro setor atual do box);
//  - Funilaria / Terceiros: as tabelas de rascunho não têm setor/departamento gravado
//    na linha (só empresa+mês) — resolve pelo setor do cadastro (Funilaria/Pintura,
//    Terceiro), igual à árvore do Total Pós-Vendas (src/utils/totalPosVendas.js →
//    setorPorNome), pra cair certo em Departamento = OFICINA;
//  - demais: o que está gravado na linha.
const _posicaoPublicada = (r, tipo, ctx) => {
  let did = r.departamento_id, sid = r.setor_id, bid = r.box_id, cid = r.cargo_id
  if (ctx && tipo === 'mecanico') {
    const p = resolverPosicaoMecanico(r, ctx)
    did = p.did; sid = p.sId; bid = p.bId; cid = p.cId
  } else if (ctx && tipo === 'consultor') {
    sid = (r.box_id && ctx.boxParaSetor[r.box_id]) || r.setor_id
    did = ctx.setores.find(x => x.id === sid)?.departamento_id || r.departamento_id
  } else if (ctx && (tipo === 'funilaria' || tipo === 'terceiros')) {
    const trecho = tipo === 'funilaria' ? 'funilaria' : 'terceiro'
    const setor  = ctx.setores.find(s => (s.nome_setor || '').toLowerCase().includes(trecho))
    if (setor) { sid = setor.id; did = setor.departamento_id }
  }
  did = _uuidOuNull(did); sid = _uuidOuNull(sid); bid = _uuidOuNull(bid); cid = _uuidOuNull(cid)
  const empresa = ctx?.empresas?.find(e => e.id === r.empresa_id)
  return {
    departamento_id: did, departamento_nome: ctx?.departamentos?.find(d => d.id === did)?.nome_departamento || r.departamento_nome || null,
    setor_id: sid,        setor_nome:        ctx?.setores?.find(x => x.id === sid)?.nome_setor              || r.setor_nome        || null,
    box_id: bid,          box_nome:          ctx?.boxes?.find(x => x.id === bid)?.nome_box                  || r.box_nome          || null,
    cargo_id: cid,        cargo_nome:        ctx?.cargos?.find(x => x.id === cid)?.nome_cargo               || r.cargo_nome        || null,
    segmento_nome: empresa?.segmento_nome || null, marca: empresa?.marca || null,
  }
}

const _toRowPublicada = (r, tipo, ts, ctx) => ({
  empresa_id: r.empresa_id, empresa_nome: r.empresa_nome, ano: r.ano, mes: r.mes, tipo,
  colaborador_id: r.colaborador_id || null, colaborador_nome: r.colaborador_nome || null,
  ..._posicaoPublicada(r, tipo, ctx),
  meta_faturamento: r.meta_aprovada,
  meta_pecas: r.meta_pecas || null, meta_servicos: r.meta_servicos || null,
  ...(tipo === 'pecas' ? { fat_parceira: r.fat_parceira ?? null } : {}),
  ...(tipo === 'consultor' ? { ticket_total: r.ticket_total ?? null, passagens: r.passagens ?? null } : {}),
  aprovado_por: r.aprovado_por || null, aprovado_por_nome: r.aprovado_por_nome || null, aprovado_em: r.aprovado_em || null,
  publicado_em: ts,
})

// Publica SUBSTITUINDO o que estava publicado no escopo aprovado (empresa + ano + tipo; na aprovação de
// Peças por setor, só os funcionários daquele setor). Cada meta publicada é única por empresa +
// período + funcionário (com o departamento/setor/box da linha do rascunho). Antes a publicação só
// gravava por cima e nunca removia: quem era zerado no Planejamento continuava publicado com a meta
// antiga e somava em dobro no BI (ex.: consultores com 0% depois de a meta da unidade passar pra outro).
// Grava só as aprovadas com meta > 0 e apaga do escopo tudo que não veio nesta publicação.
const _publicarSubstituindo = async ({ tipo, empresaId, ano, rows, ctx, colaboradoresDoEscopo = null }) => {
  const ts = new Date().toISOString()
  const validas = (rows || []).filter(r => Number(r.meta_faturamento) > 0 && Number(r.meta_aprovada) > 0)
  if (validas.length > 0) {
    const { error } = await supabase.from('fato_metas_publicadas')
      .upsert(validas.map(r => _toRowPublicada(r, tipo, ts, ctx)), { onConflict: 'empresa_id,ano,mes,tipo,colaborador_id' })
    if (error) throw error
  }
  if (colaboradoresDoEscopo && colaboradoresDoEscopo.length === 0) return validas
  let del = supabase.from('fato_metas_publicadas').delete()
    .eq('tipo', tipo).eq('empresa_id', empresaId).eq('ano', Number(ano)).lt('publicado_em', ts)
  if (colaboradoresDoEscopo) del = del.in('colaborador_id', colaboradoresDoEscopo)
  const { error: errDel } = await del
  if (errDel) throw errDel
  return validas
}

// As funções de aprovação do banco (approve_metas_*) só aprovam meta > 0 — quem foi zerado ficava
// com a aprovação antiga (meta_aprovada) valendo. Zera essa aprovação junto com a aprovação da empresa.
const _aprovarZerados = async ({ tabela, empresaId, ano, setorId = null, usuario = null }) => {
  let q = supabase.from(tabela)
    .update({ meta_aprovada: 0, aprovado_em: new Date().toISOString(), aprovado_por: usuario?.id || null, aprovado_por_nome: usuario?.nome || null })
    .eq('empresa_id', empresaId).eq('ano', Number(ano)).eq('meta_faturamento', 0).gt('meta_aprovada', 0)
  if (setorId) q = q.eq('setor_id', setorId)
  const { error } = await q
  if (error) throw error
}

// Histórico de aprovação (quem, quando, o quê): só inclui — a tabela não aceita alteração pelo sistema.
const _registrarHistorico = async ({ evento, tipo, empresaId, empresaNome, ano, setorId = null, setorNome = null, usuario, linhas, valorTotal }) => {
  const { error } = await supabase.from('metas_aprovacao_historico').insert([{
    evento, tipo, empresa_id: empresaId, empresa_nome: empresaNome || null, ano: Number(ano),
    setor_id: _uuidOuNull(setorId), setor_nome: setorNome || null,
    usuario_id: usuario?.id || null, usuario_nome: usuario?.nome || null,
    linhas, valor_total: valorTotal,
  }])
  if (error) throw error
}

// Pendenciar: limpa a aprovação (incluindo quem aprovou) e registra o evento. NÃO mexe no que já foi publicado.
const _pendenciarComHistorico = async ({ tabela, tipo, empresaId, ano, setorId = null, usuario }) => {
  let q = supabase.from(tabela).select('empresa_nome,setor_nome,meta_aprovada')
    .eq('empresa_id', empresaId).eq('ano', ano).not('meta_aprovada', 'is', null)
  if (setorId) q = q.eq('setor_id', setorId)
  const { data: aprovadas, error: e0 } = await q
  if (e0) throw e0
  let up = supabase.from(tabela)
    .update({ meta_aprovada: null, aprovado_em: null, aprovado_por: null, aprovado_por_nome: null })
    .eq('empresa_id', empresaId).eq('ano', ano)
  if (setorId) up = up.eq('setor_id', setorId)
  const { error } = await up
  if (error) throw error
  if (aprovadas && aprovadas.length > 0) {
    await _registrarHistorico({
      evento: 'PENDENCIOU', tipo, empresaId, empresaNome: aprovadas[0].empresa_nome, ano,
      setorId, setorNome: setorId ? aprovadas[0].setor_nome : null, usuario,
      linhas: aprovadas.length, valorTotal: aprovadas.reduce((t, r) => t + (Number(r.meta_aprovada) || 0), 0),
    })
  }
}

const _TABELA_META = {
  mecanico:  'fato_rascunho_metas_servicos_mecanico',
  consultor: 'fato_rascunho_metas_servicos_consultor',
  pecas:     'fato_rascunho_metas_pecas',
}

// Meta já aprovada ou publicada não pode ser excluída: só é alterada (a alteração fica pendente até um diretor
// aprovar) — ou o administrador limpa a aprovação na Gestão de Aprovação.
const _bloquearExclusaoSeAprovada = async (tabela, tipo, filtros) => {
  let q1 = supabase.from(tabela).select('id', { count: 'exact', head: true }).not('meta_aprovada', 'is', null)
  let q2 = supabase.from('fato_metas_publicadas').select('id', { count: 'exact', head: true }).eq('tipo', tipo)
  Object.entries(filtros).forEach(([k, v]) => { q1 = q1.eq(k, v); q2 = q2.eq(k, v) })
  const [r1, r2] = await Promise.all([q1, q2])
  if (r1.error) throw r1.error
  if (r2.error) throw r2.error
  if ((r1.count || 0) > 0 || (r2.count || 0) > 0) {
    throw new Error('Metas já aprovadas ou publicadas não podem ser excluídas. Para mudar os valores, edite a meta: a alteração fica pendente até um diretor aprovar. Para limpar a aprovação, peça a um administrador (Gestão de Aprovação).')
  }
}

// Campanhas de Pós-Vendas: a principal (campanhaId null) usa fato_campanha_*; as cadastradas, campanha_pv_*.
const tabelaCampanha = (tipo, campanhaId) => (campanhaId ? `campanha_pv_${tipo}` : `fato_campanha_${tipo}`)
const daCampanha = (consulta, campanhaId) => (campanhaId ? consulta.eq('campanha_id', campanhaId) : consulta)

export const apiService = {
  // USUÁRIOS
  getUsuarios: async () => {
    const { data, error } = await supabase
      .from('usuarios')
      .select('id, nome, nome_completo, email, ativo, criado_em, grupo_id, cargo_id, funcionario_id, senha_atualizada_em, aviso_bloqueio_em, empresas_vinculo, is_pj, is_terceiro, is_diretoria')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  // GRUPOS DE ACESSO
  getGrupos: async () => {
    const { data, error } = await supabase
      .from('grupos_acesso')
      .select('*')
      .order('nome_grupo', { ascending: true })
    if (error) throw error
    return data || []
  },

  createGrupo: async (nome_grupo, is_admin = false, departamento = null, agrupamento_empresa_id = null, tipo_id = null) => {
    const { data, error } = await supabase
      .from('grupos_acesso')
      .insert([{ nome_grupo, is_admin, departamento, agrupamento_empresa_id: agrupamento_empresa_id || null, tipo_id: tipo_id || null }])
      .select()
      .single()
    if (error) throw error
    return data
  },

  // agrupamento_empresa_id: undefined = não mexe (telas antigas que não enviam o campo)
  updateGrupo: async (id, nome_grupo, is_admin = false, departamento = null, agrupamento_empresa_id = undefined, tipo_id = undefined) => {
    const payload = { nome_grupo, is_admin, departamento }
    if (agrupamento_empresa_id !== undefined) payload.agrupamento_empresa_id = agrupamento_empresa_id || null
    if (tipo_id !== undefined) payload.tipo_id = tipo_id || null
    const { data, error } = await supabase
      .from('grupos_acesso')
      .update(payload)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return data
  },

  // Tipos de grupo de acesso (Gerentes, Diretores…) — só classificação
  getTiposGrupoAcesso: async () => {
    const { data, error } = await supabase.from('grupos_acesso_tipos').select('*').eq('ativo', true).order('nome')
    if (error) throw error
    return data || []
  },
  createTipoGrupoAcesso: async (nome) => {
    const { data, error } = await supabase.from('grupos_acesso_tipos').insert([{ nome: nome.trim() }]).select().single()
    if (error) throw error
    return data
  },

  deleteGrupo: async (id) => {
    const { error } = await supabase.from('grupos_acesso').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  getPermissoesGrupo: async (grupoId) => {
    const { data, error } = await supabase
      .from('permissoes_grupo')
      .select('menu_path')
      .eq('grupo_id', grupoId)
    if (error) throw error
    return (data || []).map(p => p.menu_path)
  },

  setPermissoesGrupo: async (grupoId, { is_admin, paths }) => {
    const { error: e1 } = await supabase
      .from('grupos_acesso')
      .update({ is_admin })
      .eq('id', grupoId)
    if (e1) throw e1

    const { error: e2 } = await supabase
      .from('permissoes_grupo')
      .delete()
      .eq('grupo_id', grupoId)
    if (e2) throw e2

    if (paths.length > 0) {
      const { error: e3 } = await supabase
        .from('permissoes_grupo')
        .insert(paths.map(menu_path => ({ grupo_id: grupoId, menu_path })))
      if (e3) throw e3
    }
  },

  // Ações especiais por menu (além do acesso binário de permissoes_grupo) — usado hoje
  // só por 'calculo-comissoes': 'conferir' (Gerente) e 'processar' (RH).
  getPermissoesGrupoAcoes: async (grupoId) => {
    const { data, error } = await supabase
      .from('permissoes_grupo_acoes')
      .select('menu_path, acao')
      .eq('grupo_id', grupoId)
    if (error) throw error
    return data || []
  },

  setPermissoesGrupoAcoes: async (grupoId, acoes) => {
    const { error: eDel } = await supabase
      .from('permissoes_grupo_acoes')
      .delete()
      .eq('grupo_id', grupoId)
    if (eDel) throw eDel

    if (acoes.length > 0) {
      const { error: eIns } = await supabase
        .from('permissoes_grupo_acoes')
        .insert(acoes.map(({ menu_path, acao }) => ({ grupo_id: grupoId, menu_path, acao })))
      if (eIns) throw eIns
    }
  },

  getPermissoesEmpresasGrupo: async (grupoId) => {
    const { data, error } = await supabase
      .from('permissoes_empresa_grupo')
      .select('empresa_id')
      .eq('grupo_id', grupoId)
    if (error) throw error
    return (data || []).map(p => p.empresa_id)
  },

  getAllPermissoesEmpresasGrupos: async () => {
    const { data, error } = await supabase
      .from('permissoes_empresa_grupo')
      .select('grupo_id, empresa_id')
    if (error) throw error
    return data || []
  },

  setPermissoesEmpresasGrupo: async (grupoId, empresaIds) => {
    const { error: e1 } = await supabase
      .from('permissoes_empresa_grupo')
      .delete()
      .eq('grupo_id', grupoId)
    if (e1) throw e1
    if (empresaIds.length > 0) {
      const { error: e2 } = await supabase
        .from('permissoes_empresa_grupo')
        .insert(empresaIds.map(empresa_id => ({ grupo_id: grupoId, empresa_id })))
      if (e2) throw e2
    }
  },

  getAgrupamentoEmpresas: async () => {
    const { data, error } = await supabase
      .from('dim_agrupamento_empresas')
      .select('*')
      .order('nome_agrupamento', { ascending: true })
    if (error) throw error
    return data || []
  },

  getSegmentos: async () => {
    const { data, error } = await supabase
      .from('dim_segmentos')
      .select('*')
      .order('nome_segmento', { ascending: true })
    if (error) throw error
    return data || []
  },

  createSegmento: async ({ nome_segmento, ativo }) => {
    const { data, error } = await supabase
      .from('dim_segmentos')
      .insert([{
        nome_segmento,
        ativo: ativo ?? true
      }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateSegmento: async (id, { nome_segmento, ativo }) => {
    const { data, error } = await supabase
      .from('dim_segmentos')
      .update({ nome_segmento, ativo: ativo ?? true, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteSegmento: async (id) => {
    const { error } = await supabase
      .from('dim_segmentos')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // AGRUPAMENTO DE DEPARTAMENTOS
  getAgrupamentoDepartamentos: async () => {
    const { data, error } = await supabase
      .from('dim_agrupamento_departamentos')
      .select('*')
      .order('nome_agrupamento', { ascending: true })
    if (error) throw error
    return data || []
  },

  createAgrupamentoDepartamento: async ({ nome_agrupamento, area, ativo }) => {
    const { data, error } = await supabase
      .from('dim_agrupamento_departamentos')
      .insert([{ nome_agrupamento, area: area || null, ativo: ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateAgrupamentoDepartamento: async (id, { nome_agrupamento, area, ativo }) => {
    const { data, error } = await supabase
      .from('dim_agrupamento_departamentos')
      .update({ nome_agrupamento, area: area || null, ativo: ativo ?? true, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteAgrupamentoDepartamento: async (id) => {
    const { error } = await supabase
      .from('dim_agrupamento_departamentos')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  getDepartamentos: async () => {
    const { data, error } = await supabase
      .from('dim_departamentos')
      .select('*')
      .order('nome_departamento', { ascending: true })
    if (error) throw error
    return data || []
  },

  createDepartamento: async ({ nome_departamento, empresa_ids, agrupamento_departamento_id, agrupamento_departamento_nome, area, ativo }) => {
    const { data, error } = await supabase
      .from('dim_departamentos')
      .insert([{
        nome_departamento,
        empresa_ids,
        agrupamento_departamento_id: agrupamento_departamento_id || null,
        agrupamento_departamento_nome: agrupamento_departamento_nome || null,
        area: area || null,
        ativo: ativo ?? true
      }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateDepartamento: async (id, { nome_departamento, empresa_ids, agrupamento_departamento_id, agrupamento_departamento_nome, area, ativo }) => {
    const { data, error } = await supabase
      .from('dim_departamentos')
      .update({
        nome_departamento,
        empresa_ids,
        agrupamento_departamento_id: agrupamento_departamento_id || null,
        agrupamento_departamento_nome: agrupamento_departamento_nome || null,
        area: area || null,
        ativo: ativo ?? true,
        atualizado_em: new Date().toISOString()
      })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteDepartamento: async (id) => {
    const { error } = await supabase
      .from('dim_departamentos')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // SETORES
  getSetores: async () => {
    const { data, error } = await supabase
      .from('dim_setores')
      .select('*')
      .order('nome_setor', { ascending: true })
    if (error) throw error
    return data || []
  },

  createSetor: async ({ nome_setor, departamento_id, tipo_setor, ativo }) => {
    const { data, error } = await supabase
      .from('dim_setores')
      .insert([{ nome_setor, departamento_id, tipo_setor: tipo_setor ?? null, ativo: ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateSetor: async (id, { nome_setor, departamento_id, tipo_setor, ativo }) => {
    const { data, error } = await supabase
      .from('dim_setores')
      .update({ nome_setor, departamento_id, tipo_setor: tipo_setor ?? null, ativo: ativo ?? true, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteSetor: async (id) => {
    const { error } = await supabase
      .from('dim_setores')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // TIPOS OS
  getTiposOS: async () => {
    const { data, error } = await supabase
      .from('dim_tipos_os')
      .select('*')
      .order('codigo', { ascending: true })
    if (error) throw error
    return data || []
  },

  createTipoOS: async (payload) => {
    const { data, error } = await supabase
      .from('dim_tipos_os')
      .insert([{ ...payload, ativo: payload.ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateTipoOS: async (id, payload) => {
    const { data, error } = await supabase
      .from('dim_tipos_os')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteTipoOS: async (id) => {
    const { error } = await supabase
      .from('dim_tipos_os')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // NATUREZA DE OPERAÇÕES
  getNaturezaOperacoes: async () => {
    const { data, error } = await supabase
      .from('dim_natureza_operacoes')
      .select('*')
      .order('codigo', { ascending: true })
    if (error) throw error
    return data || []
  },

  createNaturezaOperacao: async (payload) => {
    const { data, error } = await supabase
      .from('dim_natureza_operacoes')
      .insert([{ ...payload, ativo: payload.ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateNaturezaOperacao: async (id, payload) => {
    const { data, error } = await supabase
      .from('dim_natureza_operacoes')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteNaturezaOperacao: async (id) => {
    const { error } = await supabase
      .from('dim_natureza_operacoes')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // CARGOS
  getCargos: async () => {
    const { data, error } = await supabase
      .from('dim_cargos')
      .select(`
        *,
        agrupamento:dim_agrupamento_cargos(nome_agrupamento_cargo),
        departamentos:rel_cargos_departamentos(departamento_id),
        setores_rel:rel_cargos_setores(setor_id),
        empresa:dim_empresas(cnpj, nome_empresa, empresa_fantasia, agrupamento_nome, empresa_visual)
      `)
      .order('nome_cargo', { ascending: true })
    if (error) throw error
    return (data || []).map(c => ({
      ...c,
      nome_agrupamento_cargo: c.agrupamento?.nome_agrupamento_cargo || '',
      departamento_ids: (c.departamentos || []).map(r => r.departamento_id),
      setor_ids: (c.setores_rel || []).map(r => r.setor_id),
      cnpj_empresa: c.empresa?.cnpj || '',
      nome_empresa: c.empresa?.empresa_fantasia || c.empresa?.nome_empresa || '',
      nome_agrupamento_empresa: c.empresa?.agrupamento_nome || '',
      empresa_visual: !!c.empresa?.empresa_visual,
    }))
  },

  createCargo: async ({ nome_cargo, agrupamento_id, codigo_cargo, empresa_id, departamento_ids, setor_ids, ativo, nivel_cargo, tipo_contratacao, codigo_cargo_clt, codigo_cargo_pj }) => {
    const { data, error } = await supabase
      .from('dim_cargos')
      .insert([{
        nome_cargo, agrupamento_id, codigo_cargo: codigo_cargo || null, empresa_id: empresa_id || null,
        ativo: ativo ?? true, nivel_cargo: nivel_cargo || null,
        tipo_contratacao: tipo_contratacao || 'CLT', codigo_cargo_clt: codigo_cargo_clt || null, codigo_cargo_pj: codigo_cargo_pj || null,
      }])
      .select()
    if (error) throw error
    const cargo = data?.[0]

    if (departamento_ids?.length > 0) {
      const { error: dErr } = await supabase
        .from('rel_cargos_departamentos')
        .insert(departamento_ids.map(departamento_id => ({ cargo_id: cargo.id, departamento_id })))
      if (dErr) throw dErr
    }

    if (setor_ids?.length > 0) {
      const { error: sErr } = await supabase
        .from('rel_cargos_setores')
        .insert(setor_ids.map(setor_id => ({ cargo_id: cargo.id, setor_id })))
      if (sErr) throw sErr
    }

    return cargo
  },

  updateCargo: async (id, { nome_cargo, agrupamento_id, codigo_cargo, empresa_id, departamento_ids, setor_ids, ativo, nivel_cargo, tipo_contratacao, codigo_cargo_clt, codigo_cargo_pj }) => {
    const { data, error } = await supabase
      .from('dim_cargos')
      .update({
        nome_cargo, agrupamento_id, codigo_cargo: codigo_cargo || null, empresa_id: empresa_id || null,
        ativo: ativo ?? true, nivel_cargo: nivel_cargo || null,
        tipo_contratacao: tipo_contratacao || 'CLT', codigo_cargo_clt: codigo_cargo_clt || null, codigo_cargo_pj: codigo_cargo_pj || null,
      })
      .eq('id', id)
      .select()
    if (error) throw error

    await supabase.from('rel_cargos_departamentos').delete().eq('cargo_id', id)
    if (departamento_ids?.length > 0) {
      const { error: dErr } = await supabase
        .from('rel_cargos_departamentos')
        .insert(departamento_ids.map(departamento_id => ({ cargo_id: id, departamento_id })))
      if (dErr) throw dErr
    }

    await supabase.from('rel_cargos_setores').delete().eq('cargo_id', id)
    if (setor_ids?.length > 0) {
      const { error: sErr } = await supabase
        .from('rel_cargos_setores')
        .insert(setor_ids.map(setor_id => ({ cargo_id: id, setor_id })))
      if (sErr) throw sErr
    }

    return data?.[0]
  },

  deleteCargo: async (id) => {
    const { error } = await supabase
      .from('dim_cargos')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ÁREAS
  getAreas: async () => {
    const { data, error } = await supabase
      .from('dim_areas')
      .select('*')
      .order('nome_area', { ascending: true })
    if (error) throw error
    return data || []
  },

  createArea: async ({ nome_area, ativo }) => {
    const { data, error } = await supabase
      .from('dim_areas')
      .insert([{ nome_area, ativo: ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateArea: async (id, { nome_area, ativo }) => {
    const { data, error } = await supabase
      .from('dim_areas')
      .update({ nome_area, ativo: ativo ?? true, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteArea: async (id) => {
    const { error } = await supabase.from('dim_areas').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // RUBRICAS — cadastro que alimenta o seletor "Código da Rubrica" em Política de Comissão.
  getRubricas: async () => {
    const { data, error } = await supabase
      .from('dim_rubricas')
      .select('*')
      .order('codigo', { ascending: true })
    if (error) throw error
    return data || []
  },

  createRubrica: async ({ codigo, descricao, ativo, empresa_ids }) => {
    const { data, error } = await supabase
      .from('dim_rubricas')
      .insert([{ codigo, descricao: descricao || null, ativo: ativo ?? true, empresa_ids: empresa_ids || [] }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateRubrica: async (id, { codigo, descricao, ativo, empresa_ids }) => {
    const { data, error } = await supabase
      .from('dim_rubricas')
      .update({ codigo, descricao: descricao || null, ativo: ativo ?? true, empresa_ids: empresa_ids || [] })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteRubrica: async (id) => {
    const { error } = await supabase.from('dim_rubricas').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // TIPOS DE PROCESSO — cadastro que alimenta o seletor "Tipo do Processo" em Política de Comissão.
  getTiposProcesso: async () => {
    const { data, error } = await supabase
      .from('dim_tipos_processo')
      .select('*')
      .order('codigo', { ascending: true })
    if (error) throw error
    return data || []
  },

  createTipoProcesso: async ({ codigo, descricao, ativo }) => {
    const { data, error } = await supabase
      .from('dim_tipos_processo')
      .insert([{ codigo, descricao: descricao || null, ativo: ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateTipoProcesso: async (id, { codigo, descricao, ativo }) => {
    const { data, error } = await supabase
      .from('dim_tipos_processo')
      .update({ codigo, descricao: descricao || null, ativo: ativo ?? true })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteTipoProcesso: async (id) => {
    const { error } = await supabase.from('dim_tipos_processo').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // AGRUPAMENTO CARGOS
  getAgrupamentoCargos: async () => {
    const { data, error } = await supabase
      .from('dim_agrupamento_cargos')
      .select('*')
      .order('nome_agrupamento_cargo', { ascending: true })
    if (error) throw error
    return data || []
  },

  createAgrupamentoCargo: async ({ nome_agrupamento_cargo, area, ativo }) => {
    const { data, error } = await supabase
      .from('dim_agrupamento_cargos')
      .insert([{ nome_agrupamento_cargo, area: area || null, ativo: ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateAgrupamentoCargo: async (id, { nome_agrupamento_cargo, area, ativo }) => {
    const { data, error } = await supabase
      .from('dim_agrupamento_cargos')
      .update({ nome_agrupamento_cargo, area: area || null, ativo: ativo ?? true, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteAgrupamentoCargo: async (id) => {
    const { error } = await supabase
      .from('dim_agrupamento_cargos')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // BOX
  getBox: async () => {
    const { data, error } = await supabase
      .from('dim_box')
      .select('*')
      .order('nome_box', { ascending: true })
    if (error) throw error
    return data || []
  },

  createBox: async ({ nome_box, setor_ids, ativo }) => {
    const { data, error } = await supabase
      .from('dim_box')
      .insert([{ nome_box, setor_ids, ativo: ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateBox: async (id, { nome_box, setor_ids, ativo }) => {
    const { data, error } = await supabase
      .from('dim_box')
      .update({ nome_box, setor_ids, ativo: ativo ?? true, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteBox: async (id) => {
    const { error } = await supabase
      .from('dim_box')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  getEmpresas: async () => {
    const { data, error } = await supabase
      .from('dim_empresas')
      .select('*')
      .order('codigo_empresa', { ascending: true })
    if (error) throw error
    return data || []
  },

  createEmpresa: async ({ agrupamento_empresa_id, agrupamento_nome, segmento_id, segmento_nome, codigo_empresa, codigo_empresa_dominio, sigla_empresa, nome_empresa, empresa_fantasia, marca, cnpj, codigo_concessionaria, nome_empresa_sistema, sistema_dms, numero_filial, inscricao_estadual, endereco, numero, bairro, cep, cidade, uf, telefone, banco, agencia, conta, empresa_visual, processa_comissoes, ativo }) => {
    const { data, error } = await supabase
      .from('dim_empresas')
      .insert([{
        agrupamento_empresa_id,
        agrupamento_nome,
        segmento_id,
        segmento_nome,
        codigo_empresa,
        codigo_empresa_dominio: codigo_empresa_dominio || null,
        sigla_empresa,
        nome_empresa,
        empresa_fantasia,
        marca,
        cnpj,
        codigo_concessionaria,
        nome_empresa_sistema: nome_empresa_sistema || null,
        sistema_dms: sistema_dms || null,
        numero_filial: numero_filial || null,
        inscricao_estadual: inscricao_estadual || null,
        endereco: endereco || null,
        numero: numero || null,
        bairro: bairro || null,
        cep: cep || null,
        cidade: cidade || null,
        uf: uf || null,
        telefone: telefone || null,
        banco: banco || null,
        agencia: agencia || null,
        conta: conta || null,
        empresa_visual: !!empresa_visual,
        processa_comissoes: !!processa_comissoes,
        ativo: ativo ?? true
      }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  // Switch único por empresa: pra qual setor (Mecânica ou Funilaria/Pintura) vai o valor de Terceiro
  // (aba Mecânico, Setor "Terceiro") na Referência dos consultores. null = não entra em nenhum dos dois.
  // Único pra não contar em dobro, e pra Consultor/Total sempre baterem (mesma fonte pros dois).
  updateEmpresaTerceirosSetor: async (id, terceirosSetor) => {
    const { data, error } = await supabase.from('dim_empresas')
      .update({ terceiros_setor: terceirosSetor || null }).eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },

  // Mês em que a empresa passou a fazer as comissões pelo portal (yyyy-mm-01) — antes dele o
  // Processamento de Comissões não mostra pendência e a conferência de retroativos não volta.
  updateEmpresaComissaoInicio: async (id, inicio) => {
    const { data, error } = await supabase.from('dim_empresas')
      .update({ comissao_inicio: inicio || null }).eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },

  updateEmpresa: async (id, { agrupamento_empresa_id, agrupamento_nome, segmento_id, segmento_nome, codigo_empresa, codigo_empresa_dominio, sigla_empresa, nome_empresa, empresa_fantasia, marca, cnpj, codigo_concessionaria, nome_empresa_sistema, sistema_dms, numero_filial, inscricao_estadual, endereco, numero, bairro, cep, cidade, uf, telefone, banco, agencia, conta, empresa_visual, processa_comissoes, ativo }) => {
    const { data, error } = await supabase
      .from('dim_empresas')
      .update({
        agrupamento_empresa_id,
        agrupamento_nome,
        segmento_id,
        segmento_nome,
        codigo_empresa,
        codigo_empresa_dominio: codigo_empresa_dominio || null,
        sigla_empresa,
        nome_empresa,
        empresa_fantasia,
        marca,
        cnpj,
        codigo_concessionaria,
        nome_empresa_sistema: nome_empresa_sistema || null,
        sistema_dms: sistema_dms || null,
        numero_filial: numero_filial || null,
        inscricao_estadual: inscricao_estadual || null,
        endereco: endereco || null,
        numero: numero || null,
        bairro: bairro || null,
        cep: cep || null,
        cidade: cidade || null,
        uf: uf || null,
        telefone: telefone || null,
        banco: banco || null,
        agencia: agencia || null,
        conta: conta || null,
        empresa_visual: !!empresa_visual,
        processa_comissoes: !!processa_comissoes,
        ativo: ativo ?? true
      })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteEmpresa: async (id) => {
    const { error } = await supabase
      .from('dim_empresas')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  createAgrupamentoEmpresa: async ({ nome_agrupamento, segmento_id, segmento_nome, marca, ativo }) => {
    const { data, error } = await supabase
      .from('dim_agrupamento_empresas')
      .insert([{
        nome_agrupamento,
        segmento_id,
        segmento_nome,
        marca: marca || null,
        ativo: ativo ?? true
      }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateAgrupamentoEmpresa: async (id, { nome_agrupamento, segmento_id, segmento_nome, marca, ativo }) => {
    const { data, error } = await supabase
      .from('dim_agrupamento_empresas')
      .update({ nome_agrupamento, segmento_id, segmento_nome, marca: marca || null, ativo: ativo ?? true, data_alteracao: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteAgrupamentoEmpresa: async (id) => {
    const { error } = await supabase
      .from('dim_agrupamento_empresas')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  createUsuario: async (nome, email, grupo_id = null, redirectTo, cargo_id = null, funcionario_id = null) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/auth/create-user`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome, email, grupo_id, redirectTo, cargo_id, funcionario_id }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao criar usuário')
    return body
  },

  // Troca o e-mail de login no Supabase Auth (backend com service key)
  updateEmailUsuarioAuth: async (id, email) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/auth/update-email/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao atualizar e-mail de login')
    return body
  },

  getEmailStatusAuth: async () => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/auth/email-status`)
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao consultar confirmação de e-mail')
    return body
  },

  // E-mail "seu acesso será bloqueado por falta de uso" (backend monta com último acesso e dias sem acessar)
  enviarAvisoBloqueio: async (id, ccIds = []) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/auth/aviso-bloqueio/${id}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cc_ids: ccIds }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao enviar o aviso')
    return body
  },

  confirmarEmailUsuario: async (id) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/auth/confirm-email/${id}`, { method: 'PUT' })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao confirmar e-mail')
    return body
  },

  updateSenhaUsuario: async (id, senha) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/auth/update-password/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senha }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao atualizar senha')
    return body
  },

  deleteUsuarioAuth: async (id) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/auth/delete-user/${id}`, { method: 'DELETE' })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao deletar usuário')
    return body
  },

  updateUsuario: async (id, nome, email, grupo_id = undefined, cargo_id = undefined, funcionario_id = undefined) => {
    const payload = { nome, email, atualizado_em: new Date().toISOString() }
    if (grupo_id !== undefined) payload.grupo_id = grupo_id || null
    if (cargo_id !== undefined) payload.cargo_id = cargo_id || null
    if (funcionario_id !== undefined) payload.funcionario_id = funcionario_id || null
    const { data, error } = await supabase
      .from('usuarios')
      .update(payload)
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  // Empresas de que o usuário faz parte (só informativo)
  salvarEmpresasVinculoUsuario: async (email, empresaIds) => {
    const { error } = await supabase.from('usuarios').update({ empresas_vinculo: empresaIds || [] }).eq('email', email)
    if (error) throw error
  },


  deleteUsuario: async (id) => {
    return apiService.deleteUsuarioAuth(id)
  },


  getAuthStatus: async () => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    try {
      const res = await fetch(`${backendUrl}/api/auth/status`)
      const body = await res.json()
      if (!res.ok) return { serviceRoleConfigured: false }
      return body
    } catch {
      return { serviceRoleConfigured: false }
    }
  },

  // PERMISSÕES
  // AUTH
  login: async (email, senha) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: senha })
    if (error) throw error
    return { token: data.session?.access_token }
  },

  logout: async () => {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }

  ,

  // MOVIMENTO DE VENDA
  getMovimentoVenda: async () => {
    const { data, error } = await supabase
      .from('dim_movimento_venda')
      .select('*')
      .order('codigo', { ascending: true })
    if (error) throw error
    return data || []
  },

  createMovimentoVenda: async ({ agrupamento_empresa_id, agrupamento_nome, codigo, tipo_movimento, sigla, ativo }) => {
    const { data, error } = await supabase
      .from('dim_movimento_venda')
      .insert([{ agrupamento_empresa_id, agrupamento_nome, codigo, tipo_movimento, sigla, ativo: ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateMovimentoVenda: async (id, { agrupamento_empresa_id, agrupamento_nome, codigo, tipo_movimento, sigla, ativo }) => {
    const { data, error } = await supabase
      .from('dim_movimento_venda')
      .update({ agrupamento_empresa_id, agrupamento_nome, codigo, tipo_movimento, sigla, ativo: ativo ?? true, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteMovimentoVenda: async (id) => {
    const { error } = await supabase
      .from('dim_movimento_venda')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // CLASSIFICAÇÃO COMPRA
  getClassificacaoCompras: async () => {
    const { data, error } = await supabase
      .from('dim_classificacao_compras')
      .select('*')
      .order('codigo', { ascending: true })
    if (error) throw error
    return data || []
  },

  createClassificacaoCompra: async ({ agrupamento_empresa_id, agrupamento_nome, codigo, descricao, sigla, ativo }) => {
    const { data, error } = await supabase
      .from('dim_classificacao_compras')
      .insert([{ agrupamento_empresa_id, agrupamento_nome, codigo, descricao, sigla, ativo: ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateClassificacaoCompra: async (id, { agrupamento_empresa_id, agrupamento_nome, codigo, descricao, sigla, ativo }) => {
    const { data, error } = await supabase
      .from('dim_classificacao_compras')
      .update({ agrupamento_empresa_id, agrupamento_nome, codigo, descricao, sigla, ativo: ativo ?? true, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteClassificacaoCompra: async (id) => {
    const { error } = await supabase
      .from('dim_classificacao_compras')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // TIPOS DE PRODUTOS
  getTiposProdutos: async () => {
    const { data, error } = await supabase
      .from('dim_tipos_produtos')
      .select('*')
      .order('nome_tipo_produto', { ascending: true })
    if (error) throw error
    return data || []
  },

  createTipoProduto: async ({ agrupamento_empresa_id, agrupamento_nome, codigo, nome_tipo_produto, grupo, grupo_contabil, agrupamento_produto, ativo }) => {
    const { data, error } = await supabase
      .from('dim_tipos_produtos')
      .insert([{ agrupamento_empresa_id, agrupamento_nome, codigo, nome_tipo_produto, grupo, grupo_contabil, agrupamento_produto, ativo: ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateTipoProduto: async (id, { agrupamento_empresa_id, agrupamento_nome, codigo, nome_tipo_produto, grupo, grupo_contabil, agrupamento_produto, ativo }) => {
    const { data, error } = await supabase
      .from('dim_tipos_produtos')
      .update({ agrupamento_empresa_id, agrupamento_nome, codigo, nome_tipo_produto, grupo, grupo_contabil, agrupamento_produto, ativo: ativo ?? true, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteTipoProduto: async (id) => {
    const { error } = await supabase
      .from('dim_tipos_produtos')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // CARGOS E REMUNERAÇÕES — Descrições de Ganho cadastradas manualmente por cargo (Salário
  // Fixo, Bonificação etc.), complementando as Políticas de Comissão na tela de relatório.
  getCargoGanhos: async () => {
    const { data, error } = await supabase
      .from('dim_cargo_ganhos')
      .select('*')
      .order('ordem', { ascending: true })
    if (error) throw error
    return data || []
  },

  createCargoGanho: async (payload) => {
    const { data, error } = await supabase
      .from('dim_cargo_ganhos')
      .insert([payload])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateCargoGanho: async (id, payload) => {
    const { data, error } = await supabase
      .from('dim_cargo_ganhos')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteCargoGanho: async (id) => {
    const { error } = await supabase
      .from('dim_cargo_ganhos')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // SOBREAVISO/PLANTÃO — controle mensal por colaborador (substitui a planilha enviada ao RH).
  getSobreavisoConfig: async () => {
    const { data, error } = await supabase
      .from('config_sobreaviso')
      .select('*')
      .limit(1)
      .single()
    if (error) throw error
    return data
  },

  updateSobreavisoConfig: async (id, payload) => {
    const { data, error } = await supabase
      .from('config_sobreaviso')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return data
  },

  getSobreavisoLancamentos: async (mesReferencia) => {
    const { data, error } = await supabase
      .from('rh_sobreaviso_plantao')
      .select('*')
      .eq('mes_referencia', mesReferencia)
      .order('funcionario_nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  createSobreavisoLancamento: async (payload) => {
    const { data, error } = await supabase
      .from('rh_sobreaviso_plantao')
      .insert([payload])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateSobreavisoLancamento: async (id, payload) => {
    const { data, error } = await supabase
      .from('rh_sobreaviso_plantao')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteSobreavisoLancamento: async (id) => {
    const { error } = await supabase
      .from('rh_sobreaviso_plantao')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // POLÍTICA DE COMISSÃO
  getPoliticaComissao: async () => {
    const { data, error } = await supabase
      .from('fato_politica_comissao')
      .select(SELECT_POLITICA_COM_FONTE_BASE)
      .order('empresa_nome', { ascending: true })
    if (error) throw error
    return (data || []).map(enriquecePoliticaFonteBase)
  },

  createPoliticaComissao: async (payload) => {
    const { data, error } = await supabase
      .from('fato_politica_comissao')
      .insert([{ ...payload, ativo: payload.ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updatePoliticaComissao: async (id, payload) => {
    const { data, error } = await supabase
      .from('fato_politica_comissao')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  // COPARTICIPAÇÃO (Regra PJ): valor do boleto lançado por regra × funcionário × mês ('YYYY-MM').
  getCoparticipacaoLancamentos: async (periodo) => {
    const { data, error } = await supabase
      .from('pj_coparticipacao_lancamentos')
      .select('regra_id, funcionario_id, valor_boleto')
      .eq('periodo', periodo)
    if (error) throw error
    return data || []
  },

  salvarCoparticipacaoLancamento: async ({ regraId, funcionarioId, periodo, valorBoleto }) => {
    if (valorBoleto == null) {
      const { error } = await supabase
        .from('pj_coparticipacao_lancamentos')
        .delete()
        .eq('regra_id', regraId).eq('funcionario_id', funcionarioId).eq('periodo', periodo)
      if (error) throw error
      return { success: true }
    }
    const { error } = await supabase
      .from('pj_coparticipacao_lancamentos')
      .upsert({ regra_id: regraId, funcionario_id: funcionarioId, periodo, valor_boleto: valorBoleto, atualizado_em: new Date().toISOString() },
        { onConflict: 'regra_id,funcionario_id,periodo' })
    if (error) throw error
    return { success: true }
  },

  // ANEXOS PJ (tabela pj_anexos + bucket privado 'pj-anexos', caminho {funcionario_id}/{periodo}/...):
  // documentos exigidos pelas Regras PJ (tipo DOCUMENTO) e Notas Fiscais do prestador (tipo NF).
  getPjAnexos: async ({ periodos, funcionarioIds } = {}) => {
    let q = supabase.from('pj_anexos').select('*').order('enviado_em')
    if (periodos?.length) q = q.in('periodo', periodos)
    if (funcionarioIds?.length) q = q.in('funcionario_id', funcionarioIds)
    const { data, error } = await q
    if (error) throw error
    return data || []
  },

  // ENVIO DA NOTA FISCAL PJ (pj_nf_envios): o PJ confirma em Minha Nota Fiscal (ENVIADA), o
  // Processamento devolve (DEVOLVIDA) ou confirma o recebimento (RECEBIDA + processarLote).
  getPjNfEnvios: async ({ periodos, funcionarioIds, loteIds } = {}) => {
    let q = supabase.from('pj_nf_envios').select('*')
    if (periodos?.length) q = q.in('periodo', periodos)
    if (funcionarioIds?.length) q = q.in('funcionario_id', funcionarioIds)
    if (loteIds?.length) q = q.in('lote_id', loteIds)
    const { data, error } = await q
    if (error) throw error
    return data || []
  },
  enviarNfPj: async ({ loteId, funcionarioId, periodo }) => {
    const { data: sessao } = await supabase.auth.getSession()
    const { error } = await supabase.from('pj_nf_envios').upsert({
      lote_id: loteId, funcionario_id: funcionarioId, periodo, status: 'ENVIADA',
      enviado_em: new Date().toISOString(), enviado_por: sessao?.session?.user?.email || null,
    }, { onConflict: 'lote_id,funcionario_id' })
    if (error) throw error
    return { success: true }
  },
  devolverNfPj: async (loteId, funcionarioIds, motivo, usuario) => {
    const { error } = await supabase.from('pj_nf_envios')
      .update({ status: 'DEVOLVIDA', motivo_devolucao: motivo || null, devolvido_em: new Date().toISOString(), devolvido_por: usuario })
      .eq('lote_id', loteId).in('funcionario_id', funcionarioIds)
    if (error) throw error
    await supabase.from('fato_comissoes_lotes_historico').insert([{ lote_id: loteId, acao: 'NF_DEVOLVIDA', usuario }])
    return { success: true }
  },
  // Recebimento = processamento do PJ (não gera TXT): entra em funcionarios_processados.
  confirmarRecebimentoNfPj: async (loteId, usuario, funcionarioIds, todosFuncionarioIds) => {
    const lote = await apiService.processarLote(loteId, usuario, funcionarioIds, todosFuncionarioIds)
    const { error } = await supabase.from('pj_nf_envios')
      .update({ status: 'RECEBIDA', recebido_em: new Date().toISOString(), recebido_por: usuario })
      .eq('lote_id', loteId).in('funcionario_id', funcionarioIds)
    if (error) throw error
    return lote
  },

  // DOCUMENTOS PJ (menu Documentos PJ): documentos que o prestador envia todo mês (pj_documentos_exigidos).
  getPjDocumentosExigidos: async () => {
    const { data, error } = await supabase.from('pj_documentos_exigidos').select('*').order('nome')
    if (error) throw error
    return data || []
  },
  salvarPjDocumentoExigido: async (id, payload) => {
    const q = id
      ? supabase.from('pj_documentos_exigidos').update(payload).eq('id', id)
      : supabase.from('pj_documentos_exigidos').insert(payload)
    const { error } = await q
    if (error) throw error
    return { success: true }
  },
  excluirPjDocumentoExigido: async (id) => {
    const { error } = await supabase.from('pj_documentos_exigidos').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  uploadPjAnexo: async ({ funcionarioId, periodo, tipo, regraId = null, documentoId = null, documento = null, cnpj = null, empresaNome = null, file }) => {
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(file.type)) throw new Error('envie um PDF ou imagem (PNG/JPG).')
    if (file.size > 5 * 1024 * 1024) throw new Error('o arquivo passa de 5 MB.')
    const ext = (file.name?.split('.').pop() || 'pdf').toLowerCase()
    const path = `${funcionarioId}/${periodo}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
    const { error: eUp } = await supabase.storage.from('pj-anexos').upload(path, file, { contentType: file.type })
    if (eUp) throw eUp
    const { data: sessao } = await supabase.auth.getSession()
    const { data, error } = await supabase.from('pj_anexos').insert({
      funcionario_id: funcionarioId, periodo, tipo, regra_id: regraId, documento_id: documentoId, documento, cnpj, empresa_nome: empresaNome,
      nome_arquivo: file.name, path, tamanho: file.size, content_type: file.type,
      enviado_por: sessao?.session?.user?.email || null,
    }).select().single()
    if (error) {
      await supabase.storage.from('pj-anexos').remove([path])
      throw error
    }
    return data
  },

  removerPjAnexo: async (anexo) => {
    const { error } = await supabase.from('pj_anexos').delete().eq('id', anexo.id)
    if (error) throw error
    await supabase.storage.from('pj-anexos').remove([anexo.path])
    return { success: true }
  },

  // URL assinada (10 min) pra visualizar; com download = true o navegador baixa com o nome original.
  urlPjAnexo: async (anexo, { download = false } = {}) => {
    const { data, error } = await supabase.storage.from('pj-anexos')
      .createSignedUrl(anexo.path, 600, download ? { download: anexo.nome_arquivo || true } : undefined)
    if (error) throw error
    return data.signedUrl
  },

  // Bucket privado: abre o arquivo por URL assinada (10 min). A aba abre antes do await
  // (ainda dentro do clique) pra o navegador não bloquear como pop-up.
  abrirPjAnexo: async (anexo) => {
    const aba = window.open('about:blank', '_blank')
    const { data, error } = await supabase.storage.from('pj-anexos').createSignedUrl(anexo.path, 600)
    if (error) { aba?.close(); throw error }
    if (aba) aba.location.href = data.signedUrl
    else window.location.assign(data.signedUrl)
  },

  deletePoliticaComissao: async (id) => {
    const { error } = await supabase
      .from('fato_politica_comissao')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // FONTES DE CÁLCULO (comissões — origem de dados no SharePoint)
  getFontesCalculo: async () => {
    const { data, error } = await supabase
      .from('dim_fontes_calculo')
      .select('*')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  createFonteCalculo: async (payload) => {
    const { data, error } = await supabase
      .from('dim_fontes_calculo')
      .insert([{ ...payload, ativo: payload.ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateFonteCalculo: async (id, payload) => {
    const { data, error } = await supabase
      .from('dim_fontes_calculo')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteFonteCalculo: async (id) => {
    const { error } = await supabase
      .from('dim_fontes_calculo')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // FONTES MICROWORK (comissões — origem de dados via API do MicroWork Cloud)
  getFontesMicrowork: async () => {
    const { data, error } = await supabase
      .from('dim_fontes_microwork')
      .select('*')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  createFonteMicrowork: async (payload) => {
    const { data, error } = await supabase
      .from('dim_fontes_microwork')
      .insert([{ ...payload, ativo: payload.ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateFonteMicrowork: async (id, payload) => {
    const { data, error } = await supabase
      .from('dim_fontes_microwork')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteFonteMicrowork: async (id) => {
    const { error } = await supabase
      .from('dim_fontes_microwork')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Chama o relatório MicroWork pro mês/ano informado (via backend, que guarda o token) —
  // usado pelo botão "Testar" antes de decidir como guardar o retorno.
  testarFonteMicrowork: async (fonte, { ano, mes }) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/microwork/testar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idrelatorioconfiguracao: fonte.idrelatorioconfiguracao,
        idrelatorioconsulta: fonte.idrelatorioconsulta,
        idrelatorioconfiguracaoleiaute: fonte.idrelatorioconfiguracaoleiaute,
        idrelatoriousuarioleiaute: fonte.idrelatoriousuarioleiaute,
        ididioma: fonte.ididioma,
        listaempresas: fonte.listaempresas,
        filtros_fixos: fonte.filtros_fixos,
        campo_periodo_inicio: fonte.campo_periodo_inicio,
        campo_periodo_fim: fonte.campo_periodo_fim,
        ano, mes,
      }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(body.message || body.error || 'Erro ao testar relatório MicroWork')
    return body
  },

  // REGRAS DE COMISSÃO POR FAIXA (sempre em cima do valor da Base de Cálculo)
  getRegrasComissao: async () => {
    const { data, error } = await supabase
      .from('dim_regras_comissao')
      .select('*, faixas:dim_regras_comissao_faixas(id, ordem, operador, valor, percentual)')
      .order('nome', { ascending: true })
    if (error) throw error
    return (data || []).map(r => ({ ...r, faixas: [...(r.faixas || [])].sort((a, b) => a.ordem - b.ordem) }))
  },

  // Cria/atualiza a regra e substitui todas as faixas (delete + insert) — faixas: [{ operador, valor, percentual }]
  salvarRegraComissao: async (id, { nome, descricao, ativo, tipo_faixa, meta_tipo, base_politica_ids, meta_equipe_agrupamento_ids, meta_campo, desconto_percentual }, faixas) => {
    let regraId = id
    // meta_tipo vale pros dois tipos que comparam com Meta (% e Valor Fixo); base_politica_ids
    // só faz sentido no tipo por % (Valor Fixo paga direto, sem multiplicar por nenhuma política).
    // meta_equipe_agrupamento_ids também vale pros dois tipos por Meta — quando preenchido, a
    // Meta comparada é a soma das metas publicadas de todos os cargos desses Agrupamentos de
    // Cargos, não a do próprio funcionário. meta_campo escolhe qual parte da meta publicada
    // comparar (Total/Peças/Serviços) — alguns tipos (Consultor, Mecânico, Funilaria) guardam a
    // meta já separada em meta_pecas/meta_servicos dentro do mesmo registro.
    const campos = { nome, descricao: descricao || null, ativo: ativo ?? true, tipo_faixa: tipo_faixa || 'VALOR', meta_tipo: tipo_faixa !== 'VALOR' ? (meta_tipo || null) : null, base_politica_ids: tipo_faixa === 'PERCENTUAL_META' ? (base_politica_ids || []) : [], meta_equipe_agrupamento_ids: tipo_faixa !== 'VALOR' ? (meta_equipe_agrupamento_ids || []) : [], meta_campo: tipo_faixa !== 'VALOR' ? (meta_campo || 'total') : 'total', desconto_percentual: desconto_percentual || 0 }
    if (id) {
      const { error } = await supabase.from('dim_regras_comissao')
        .update({ ...campos, atualizado_em: new Date().toISOString() }).eq('id', id)
      if (error) throw error
      const { error: e2 } = await supabase.from('dim_regras_comissao_faixas').delete().eq('regra_id', id)
      if (e2) throw e2
    } else {
      const { data, error } = await supabase.from('dim_regras_comissao')
        .insert([campos]).select()
      if (error) throw error
      regraId = data[0].id
    }
    if (faixas.length > 0) {
      const { error } = await supabase.from('dim_regras_comissao_faixas').insert(
        faixas.map((f, i) => ({ regra_id: regraId, ordem: i, operador: f.operador, valor: f.valor, percentual: f.percentual })))
      if (error) throw error
    }
    return regraId
  },

  // Metas publicadas (Planejamento de Metas) de vários funcionários, num mês/ano e tipos
  // específicos — usado pela Regra por % de Meta Atingida (fato_metas_publicadas.meta_faturamento
  // é sempre a meta daquele tipo, independente da categoria). Chave do mapa: "colaboradorId|tipo".
  getMetasFuncionariosPeriodo: async (colaboradorIds, ano, mes, tipos) => {
    if (!colaboradorIds?.length || !tipos?.length) return {}
    const { data, error } = await supabase
      .from('fato_metas_publicadas')
      .select('colaborador_id, tipo, meta_faturamento, meta_pecas, meta_servicos')
      .eq('ano', ano).eq('mes', mes)
      .in('colaborador_id', colaboradorIds)
      .in('tipo', tipos)
    if (error) throw error
    const mapa = {}
    // Guarda os 3 campos — quem consome escolhe (via regra.meta_campo) se compara com o total
    // ou só a parte de Peças/Serviços da meta (ex: Consultor tem as duas dentro da mesma meta).
    for (const r of data || []) mapa[`${r.colaborador_id}|${r.tipo}`] = {
      total: Number(r.meta_faturamento) || 0,
      pecas: Number(r.meta_pecas) || 0,
      servicos: Number(r.meta_servicos) || 0,
    }
    return mapa
  },

  // Meta de Pós-Vendas por EMPRESA no mês (Regra PJ "Bonificação por Meta") — { [empresa_id]:
  // { balcao, oficina, funilaria } }. Mecânico e Consultor repartem a MESMA meta da oficina entre
  // pessoas diferentes, então a oficina vem de um tipo só (Mecânico; Consultor se a loja não tiver).
  // A meta da oficina já INCLUI a Funilaria/Pintura (ex: CG Trucks out/26: 2.095.660 = 1.815.660 +
  // 280.000) — tira a funilaria dela, pra cada parte marcada na regra contar só uma vez.
  getMetasEmpresasPeriodo: async (empresaIds, ano, mes) => {
    if (!empresaIds?.length) return {}
    const { data, error } = await supabase
      .from('fato_metas_publicadas')
      .select('empresa_id, tipo, meta_faturamento')
      .eq('ano', ano).eq('mes', mes)
      .in('empresa_id', empresaIds)
      .in('tipo', ['pecas', 'mecanico', 'consultor', 'funilaria'])
    if (error) throw error
    const soma = {}
    for (const r of data || []) {
      const e = soma[r.empresa_id] || (soma[r.empresa_id] = { pecas: 0, mecanico: 0, consultor: 0, funilaria: 0 })
      e[r.tipo] += Number(r.meta_faturamento) || 0
    }
    return Object.fromEntries(Object.entries(soma).map(([id, e]) => [id, {
      balcao: e.pecas,
      oficina: Math.max(0, (e.mecanico || e.consultor) - e.funilaria),
      funilaria: e.funilaria,
    }]))
  },

  // "Meta de Equipe" de uma Regra (meta_equipe_agrupamento_ids preenchido): soma as metas
  // publicadas de TODOS os funcionários da MESMA empresa cujo cargo pertence a algum desses
  // Agrupamentos de Cargos, no mês/ano — usado quando quem recebe a comissão (ex: um
  // coordenador) não tem meta própria cadastrada, e a meta dele é a soma do time da própria loja
  // (não de todas as lojas que têm cargos nesse agrupamento). Resolve os cargos do agrupamento
  // na hora (não é uma lista congelada) — se um cargo mudar de agrupamento depois, a soma acompanha.
  getMetaEquipePeriodo: async (agrupamentoIds, empresaId, ano, mes, tipo) => {
    const vazio = { total: 0, pecas: 0, servicos: 0 }
    if (!agrupamentoIds?.length || !empresaId || !tipo) return vazio
    const { data: cargosDoAgrupamento, error: eCargos } = await supabase
      .from('dim_cargos')
      .select('id')
      .in('agrupamento_id', agrupamentoIds)
      .eq('empresa_id', empresaId)
    if (eCargos) throw eCargos
    const cargoIds = (cargosDoAgrupamento || []).map(c => c.id)
    if (cargoIds.length === 0) return vazio
    const { data, error } = await supabase
      .from('fato_metas_publicadas')
      .select('meta_faturamento, meta_pecas, meta_servicos')
      .eq('ano', ano).eq('mes', mes).eq('tipo', tipo)
      .in('cargo_id', cargoIds)
    if (error) throw error
    // Soma os 3 campos — quem consome escolhe (via regra.meta_campo) comparar com o total ou só
    // a parte de Peças/Serviços da meta somada da equipe.
    return (data || []).reduce((acc, r) => ({
      total: acc.total + (Number(r.meta_faturamento) || 0),
      pecas: acc.pecas + (Number(r.meta_pecas) || 0),
      servicos: acc.servicos + (Number(r.meta_servicos) || 0),
    }), vazio)
  },

  // Vincula a Regra às Políticas escolhidas (grupoIds = grupo_politica_id ou id da linha sem grupo)
  // e desvincula as que estavam antes e saíram da lista. Política com regra: usa_faixa = SIM e
  // os percentuais/valor fixos ficam nulos (o percentual vem das faixas).
  vincularPoliticasRegra: async (regraId, grupoIds, grupoIdsAnteriores = []) => {
    const filtro = (ids) => `grupo_politica_id.in.(${ids.join(',')}),id.in.(${ids.join(',')})`
    const agora = new Date().toISOString()
    if (grupoIds.length > 0) {
      const { error } = await supabase.from('fato_politica_comissao')
        .update({ regra_comissao_id: regraId, usa_faixa: 'SIM', comissao_servicos: null, comissao_pecas: null, comissao_total: null, comissao_valor: null, atualizado_em: agora })
        .or(filtro(grupoIds))
      if (error) throw error
    }
    const removidos = grupoIdsAnteriores.filter(g => !grupoIds.includes(g))
    if (removidos.length > 0) {
      const { error } = await supabase.from('fato_politica_comissao')
        .update({ regra_comissao_id: null, usa_faixa: 'NÃO', atualizado_em: agora })
        .eq('regra_comissao_id', regraId)
        .or(filtro(removidos))
      if (error) throw error
    }
  },

  deleteRegraComissao: async (id) => {
    const { error } = await supabase.from('dim_regras_comissao').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // BASES DE CÁLCULO (comissões — coluna + agregação extraída da Fonte)
  getBasesCalculo: async () => {
    const { data, error } = await supabase
      .from('dim_bases_calculo')
      .select('*')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  // Variante com a Fonte de Cálculo vinculada já embutida — evita N+1 na tela
  // de cadastro e no painel de conferência (que precisa da pasta/colunas da Fonte).
  getBasesCalculoComFonte: async () => {
    const { data, error } = await supabase
      .from('dim_bases_calculo')
      .select('*, fonte_calculo:dim_fontes_calculo(id, nome, codigo, pasta_sharepoint, prefixo_arquivo, usa_subpasta_ano, subpasta_padrao, linha_cabecalho, coluna_empresa, coluna_data, coluna_funcionario), fonte_microwork:dim_fontes_microwork(id, nome)')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  createBaseCalculo: async (payload) => {
    const { data, error } = await supabase
      .from('dim_bases_calculo')
      .insert([{ ...payload, ativo: payload.ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateBaseCalculo: async (id, payload) => {
    const { data, error } = await supabase
      .from('dim_bases_calculo')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteBaseCalculo: async (id) => {
    const { error } = await supabase
      .from('dim_bases_calculo')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Diagnóstico: lista as colunas reais de um arquivo do SharePoint (botão "Detectar Colunas")
  getColunasFonteCalculo: async ({ pasta, prefixo, usaSubpastaAno, subpastaPadrao, ano, linhaCabecalho }) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const qs = new URLSearchParams({
      pasta, prefixo,
      usaSubpastaAno: String(!!usaSubpastaAno),
      linhaCabecalho: String(linhaCabecalho || 0),
      ...(subpastaPadrao ? { subpastaPadrao } : {}),
      ...(ano ? { ano: String(ano) } : {}),
    })
    const res = await fetch(`${backendUrl}/api/calculo-comissao/colunas?${qs}`, { headers: await authHeaders() })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao detectar colunas do arquivo SharePoint')
    return body
  },

  // Colunas reais do relatório de uma Fonte MicroWork (botão "Detectar Colunas" da Base)
  getColunasFonteMicrowork: async (fonte, { ano, mes } = {}) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/microwork/colunas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fonte, ano, mes }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(body.message || body.error || 'Erro ao detectar colunas do MicroWork')
    return body
  },

  // Painel de conferência: calcula o valor agregado para uma empresa/período específicos,
  // aplicando as Regras de Cálculo da Base (se houver). POST porque `regras` é uma lista
  // aninhada de tamanho variável.
  previewCalculoComissao: async ({ pasta, prefixo, usaSubpastaAno, subpastaPadrao, linhaCabecalho, colunaEmpresa, colunaData, colunaValor, tipoAgregacao, empresaNome, dataInicio, dataFim, regras, microwork }) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/calculo-comissao/preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({
        pasta, prefixo,
        microwork: microwork || null,
        usaSubpastaAno: !!usaSubpastaAno,
        subpastaPadrao: subpastaPadrao || null,
        linhaCabecalho: linhaCabecalho || 0,
        colunaEmpresa: colunaEmpresa || '',
        colunaData: colunaData || '',
        colunaValor: colunaValor || '',
        tipoAgregacao: tipoAgregacao || 'SOMA',
        empresaNome: empresaNome || null,
        dataInicio: dataInicio || null,
        dataFim: dataFim || null,
        regras: regras || [],
      }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao calcular valor de conferência')
    return body
  },

  // REGRAS DE CÁLCULO (motor de regras por Base — filtros/transformações antes da agregação)
  getRegrasComCondicoes: async (baseCalculoId) => {
    const { data, error } = await supabase
      .from('dim_regras_calculo')
      .select('*, condicoes:dim_regra_condicoes(*)')
      .eq('base_calculo_id', baseCalculoId)
      .order('ordem', { ascending: true })
      .order('ordem', { referencedTable: 'dim_regra_condicoes', ascending: true })
    if (error) throw error
    return data || []
  },

  // Versão pra CÁLCULO: igual a getRegrasComCondicoes, mas traduz as condições "Setor da O.S."
  // (que guardam o NOME do setor) pra lista de siglas dos Tipos de O.S. daquele setor — o
  // backend compara a coluna do arquivo contra as siglas. A edição usa a versão crua, pra
  // continuar mostrando/gravando o nome do setor (se o cadastro mudar, o cálculo acompanha).
  getRegrasParaCalculo: async (baseCalculoId) => {
    const regras = await apiService.getRegrasComCondicoes(baseCalculoId)
    const temSetorOS = regras.some(r => (r.condicoes || []).some(c => (c.operador || '').startsWith('SETOR_OS')))
    if (!temSetorOS) return regras

    const tipos = await apiService.getTiposOS()
    const siglasPorSetor = {}
    for (const t of tipos) {
      const setor = (t.setor_servico || '').trim().toLowerCase()
      const sigla = (t.sigla || '').trim()
      if (!setor || !sigla) continue
      if (!siglasPorSetor[setor]) siglasPorSetor[setor] = new Set()
      siglasPorSetor[setor].add(sigla)
    }

    return regras.map(r => ({
      ...r,
      condicoes: (r.condicoes || []).map(c => (c.operador || '').startsWith('SETOR_OS')
        ? { ...c, valor: [...(siglasPorSetor[(c.valor || '').trim().toLowerCase()] || [])].join('|') }
        : c),
    }))
  },

  // Substitui TODAS as regras (e condições) de uma Base — delete-then-reinsert,
  // mesmo padrão de setPermissoesGrupo. regras: [{ ordem, tipo_acao, coluna_alvo,
  // condicao_logica, condicoes: [{ ordem, coluna, operador, valor }] }]
  setRegrasCalculo: async (baseCalculoId, regras) => {
    const { error: eDel } = await supabase
      .from('dim_regras_calculo')
      .delete()
      .eq('base_calculo_id', baseCalculoId)
    if (eDel) throw eDel // condições somem via ON DELETE CASCADE

    if (!regras || regras.length === 0) return

    const { data: novasRegras, error: eIns } = await supabase
      .from('dim_regras_calculo')
      .insert(regras.map((r, i) => ({
        base_calculo_id: baseCalculoId,
        ordem: r.ordem ?? i,
        tipo_acao: r.tipo_acao,
        coluna_alvo: r.coluna_alvo || null,
        condicao_logica: r.condicao_logica || null,
        ativo: true,
      })))
      .select()
    if (eIns) throw eIns

    const todasCondicoes = novasRegras.flatMap((regraSalva, i) =>
      (regras[i].condicoes || []).map((c, j) => ({
        regra_id: regraSalva.id,
        ordem: c.ordem ?? j,
        coluna: c.coluna,
        operador: c.operador,
        valor: c.valor ?? null,
      }))
    )
    if (todasCondicoes.length > 0) {
      const { error: eCond } = await supabase.from('dim_regra_condicoes').insert(todasCondicoes)
      if (eCond) throw eCond
    }
  },

  // CÁLCULO DE COMISSÕES (lote — vários funcionários de uma vez, agrupado por arquivo)
  calcularComissoesLote: async (itens) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/calculo-comissao/lote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ itens }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao calcular comissões')
    return body.resultados
  },

  // ==================== BI - DASHBOARD (Fontes / Medidas) ====================
  // Cadastro próprio de BI, independente de Comissões — não referencia dim_fontes_calculo/
  // dim_bases_calculo/dim_regras_calculo. Mesmo motor (coluna + agregação + regras), tabelas
  // e rota backend (/api/bi-medidas) dedicadas.

  // FONTES BI — unificadas com as Fontes de Cálculo (dim_fontes_calculo, cadastro em Regras de
  // Comissões › Fonte de Cálculo). O BI só lê; criar/editar/excluir fonte é pela aba lá.
  getFontesBi: async () => {
    const { data, error } = await supabase
      .from('dim_fontes_calculo')
      .select('*')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  // Diagnóstico: lista as colunas reais de um arquivo do SharePoint (botão "Detectar Colunas")
  getColunasFonteBi: async ({ pasta, prefixo, usaSubpastaAno, ano, linhaCabecalho }) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const qs = new URLSearchParams({
      pasta, prefixo,
      usaSubpastaAno: String(!!usaSubpastaAno),
      linhaCabecalho: String(linhaCabecalho || 0),
      ...(ano ? { ano: String(ano) } : {}),
    })
    const res = await fetch(`${backendUrl}/api/bi-medidas/colunas?${qs}`)
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao detectar colunas do arquivo SharePoint')
    return body
  },

  // MEDIDAS BI (coluna + agregação extraída da Fonte BI)
  getMedidasBiComFonte: async () => {
    const { data, error } = await supabase
      .from('dim_medidas_bi')
      .select('*, fonte_bi:dim_fontes_calculo(id, nome, codigo, pasta_sharepoint, prefixo_arquivo, usa_subpasta_ano, linha_cabecalho, coluna_empresa, coluna_data, coluna_funcionario, campo_relacao_funcionario, coluna_tipo_os, coluna_natureza_operacao, coluna_movimento)')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  createMedidaBi: async (payload) => {
    const { data, error } = await supabase
      .from('dim_medidas_bi')
      .insert([{ ...payload, ativo: payload.ativo ?? true }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateMedidaBi: async (id, payload) => {
    const { data, error } = await supabase
      .from('dim_medidas_bi')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteMedidaBi: async (id) => {
    const { error } = await supabase
      .from('dim_medidas_bi')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  getRegrasMedidaBiComCondicoes: async (medidaBiId) => {
    const { data, error } = await supabase
      .from('dim_medidas_bi_regras')
      .select('*, condicoes:dim_medidas_bi_regra_condicoes(*)')
      .eq('medida_bi_id', medidaBiId)
      .order('ordem', { ascending: true })
      .order('ordem', { referencedTable: 'dim_medidas_bi_regra_condicoes', ascending: true })
    if (error) throw error
    return data || []
  },

  // Versão pra CÁLCULO: mesma tradução SETOR_OS → siglas de Tipos de O.S. que
  // getRegrasParaCalculo faz pra Base de Cálculo (ver comentário lá).
  getRegrasParaCalculoMedidaBi: async (medidaBiId) => {
    const regras = await apiService.getRegrasMedidaBiComCondicoes(medidaBiId)
    const temSetorOS = regras.some(r => (r.condicoes || []).some(c => (c.operador || '').startsWith('SETOR_OS')))
    if (!temSetorOS) return regras

    const tipos = await apiService.getTiposOS()
    const siglasPorSetor = {}
    for (const t of tipos) {
      const setor = (t.setor_servico || '').trim().toLowerCase()
      const sigla = (t.sigla || '').trim()
      if (!setor || !sigla) continue
      if (!siglasPorSetor[setor]) siglasPorSetor[setor] = new Set()
      siglasPorSetor[setor].add(sigla)
    }

    return regras.map(r => ({
      ...r,
      condicoes: (r.condicoes || []).map(c => (c.operador || '').startsWith('SETOR_OS')
        ? { ...c, valor: [...(siglasPorSetor[(c.valor || '').trim().toLowerCase()] || [])].join('|') }
        : c),
    }))
  },

  setRegrasMedidaBi: async (medidaBiId, regras) => {
    const { error: eDel } = await supabase
      .from('dim_medidas_bi_regras')
      .delete()
      .eq('medida_bi_id', medidaBiId)
    if (eDel) throw eDel // condições somem via ON DELETE CASCADE

    if (!regras || regras.length === 0) return

    const { data: novasRegras, error: eIns } = await supabase
      .from('dim_medidas_bi_regras')
      .insert(regras.map((r, i) => ({
        medida_bi_id: medidaBiId,
        ordem: r.ordem ?? i,
        tipo_acao: r.tipo_acao,
        coluna_alvo: r.coluna_alvo || null,
        condicao_logica: r.condicao_logica || null,
        ativo: true,
      })))
      .select()
    if (eIns) throw eIns

    const todasCondicoes = novasRegras.flatMap((regraSalva, i) =>
      (regras[i].condicoes || []).map((c, j) => ({
        regra_id: regraSalva.id,
        ordem: c.ordem ?? j,
        coluna: c.coluna,
        operador: c.operador,
        valor: c.valor ?? null,
      }))
    )
    if (todasCondicoes.length > 0) {
      const { error: eCond } = await supabase.from('dim_medidas_bi_regra_condicoes').insert(todasCondicoes)
      if (eCond) throw eCond
    }
  },

  // Painel de Conferência com corte por dimensão: agrega o valor da Medida agrupado pela
  // combinação de dimensões pedida (valores brutos do arquivo). colunasDimensao mapeia
  // 'funcionario'|'tipo_os'|'natureza_operacao'|'movimento' -> nome da coluna no arquivo
  // (vem da Fonte BI vinculada) — só inclui as que a tela pediu pra cortar.
  // BI Possibilidades: resultado já gravado por dia (fato_bi_medidas_diario), somado no banco
  // pro período — por Medida × Tipo de OS. empresasNorm = lista de nomes de empresa normalizados
  // (sem acento, maiúsculo), iguais ao gravado; null/vazio = todas.
  // BI Possibilidades: metas APROVADAS do Planejamento com ticket e margem (não vão para fato_metas_publicadas).
  // consultor: Metas - Consultor (ticket Peças/Serviços/Total, margem Peças/Serviços); pecas: Metas - Peças (margem).
  getMetasPlanejadasAprovadas: async (ano) => {
    const [cons, pecas] = await Promise.all([
      supabase.from('fato_rascunho_metas_servicos_consultor')
        .select('empresa_id, departamento_id, setor_id, ano, mes, colaborador_id, meta_aprovada, meta_pecas, meta_servicos, ticket_pecas, ticket_servicos, ticket_total, margem_pecas_pct, margem_servicos_pct')
        .eq('ano', ano).not('meta_aprovada', 'is', null),
      supabase.from('fato_rascunho_metas_pecas')
        .select('empresa_id, departamento_id, setor_id, ano, mes, colaborador_id, meta_aprovada, margem_pecas_pct')
        .eq('ano', ano).not('meta_aprovada', 'is', null),
    ])
    if (cons.error) throw cons.error
    if (pecas.error) throw pecas.error
    return { consultor: cons.data || [], pecas: pecas.data || [] }
  },

  // BI Possibilidades › aba Tempo na Oficina: O.S. fechadas gravadas no "Atualizar" (fato_tempo_oficina_os), pelos números.
  getTempoOficinaOs: async (osNumeros) => {
    const lista = [...new Set((osNumeros || []).map(o => String(o).trim()).filter(Boolean))]
    const out = []
    for (let i = 0; i < lista.length; i += 200) {
      const { data, error } = await supabase.from('fato_tempo_oficina_os')
        .select('empresa_nome, os_numero, tipo_os_sigla, consultor_nome, proprietario_veiculo, veiculo_placa, veiculo_chassi, total, data_criacao, fechado_data, situacao')
        .in('os_numero', lista.slice(i, i + 200))
      if (error) throw error
      out.push(...(data || []))
    }
    return out
  },

  // BI Possibilidades › aba Peças: separação por Natureza de Operação gravada no "Atualizar" (fato_bi_natureza_diario).
  getBiNaturezaPeriodo: async ({ dataInicio, dataFim, medidaIds, empresasNorm }) => {
    if (!medidaIds?.length) return []
    const PAGE = 1000
    const todas = []
    for (let de = 0; ; de += PAGE) {
      let q = supabase.from('fato_bi_natureza_diario')
        .select('medida_id, empresa_norm, tipo_os, funcionario, natureza, soma, linhas')
        .in('medida_id', medidaIds).gte('data', dataInicio).lte('data', dataFim)
      if (empresasNorm?.length) q = q.in('empresa_norm', empresasNorm)
      const { data, error } = await q.order('data').order('medida_id').order('empresa_norm').order('tipo_os').order('funcionario').order('natureza')
        .range(de, de + PAGE - 1)
      if (error) throw error
      todas.push(...(data || []))
      if (!data || data.length < PAGE) break
    }
    return todas
  },

  // BI Possibilidades: regras de cor dos indicadores (uma linha, id = 1)
  getBiPossibRegrasCores: async () => {
    const { data, error } = await supabase.from('bi_possib_regras_cores').select('*').eq('id', 1).maybeSingle()
    if (error) throw error
    return data
  },
  salvarBiPossibRegrasCores: async (r) => {
    const n = (v) => Number(v)
    const { error } = await supabase.from('bi_possib_regras_cores').upsert({
      id: 1,
      realizado_verde: n(r.realizado_verde), realizado_amarelo: n(r.realizado_amarelo),
      possib_verde: n(r.possib_verde), possib_amarelo: n(r.possib_amarelo),
      mrg_pecas_verde: n(r.mrg_pecas_verde), mrg_pecas_amarelo: n(r.mrg_pecas_amarelo),
      mrg_serv_verde: n(r.mrg_serv_verde), mrg_serv_amarelo: n(r.mrg_serv_amarelo),
      atualizado_em: new Date().toISOString(),
    })
    if (error) throw error
  },

  // Tempo na Oficina (BI Possibilidades) — regras do indicador "% dos veículos que saíram em até N dias".
  getTempoOficinaRegras: async () => {
    const { data, error } = await supabase.from('tempo_oficina_regras').select('*')
      .order('ano', { ascending: false }).order('mes', { ascending: true, nullsFirst: true })
    if (error) throw error
    return data || []
  },
  salvarTempoOficinaRegra: async (regra) => {
    const linha = {
      ano: Number(regra.ano), mes: regra.mes ? Number(regra.mes) : null, empresa_id: regra.empresa_id || null,
      dias_limite: Number(regra.dias_limite), meta_pct: Number(regra.meta_pct), atencao_pct: Number(regra.atencao_pct),
      media_meta_dias: regra.media_meta_dias === '' || regra.media_meta_dias == null ? null : Number(regra.media_meta_dias),
      media_atencao_dias: regra.media_atencao_dias === '' || regra.media_atencao_dias == null ? null : Number(regra.media_atencao_dias),
      atualizado_em: new Date().toISOString(),
    }
    const q = regra.id
      ? supabase.from('tempo_oficina_regras').update(linha).eq('id', regra.id)
      : supabase.from('tempo_oficina_regras').insert([linha])
    const { error } = await q
    if (error) {
      if (error.code === '23505') throw new Error('Já existe regra para esse ano, mês e empresa.')
      throw error
    }
  },
  excluirTempoOficinaRegra: async (id) => {
    const { error } = await supabase.from('tempo_oficina_regras').delete().eq('id', id)
    if (error) throw error
  },

  // O.S. do Pass (Medida BI com Slot 'pass' — contagem distinta de OS_Codigo da Venda de Serviços, pela data
  // de emissão da nota) no período: [{ data (emissão da nota), empresa_norm, tipo_os, os }]. Base do Tempo na Oficina (BI Possibilidades).
  getPassOsPeriodo: async ({ dataInicio, dataFim }) => {
    const { data: medidas, error: eM } = await supabase.from('dim_medidas_bi').select('id').eq('slot_faturamento', 'pass').eq('ativo', true)
    if (eM) throw eM
    const ids = (medidas || []).map(m => m.id)
    if (!ids.length) return []
    const PAGE = 1000
    const out = []
    for (let de = 0; ; de += PAGE) {
      const { data, error } = await supabase.from('fato_bi_medidas_diario')
        .select('data, empresa_norm, tipo_os, distintos')
        .in('medida_id', ids).gte('data', dataInicio).lte('data', dataFim)
        .order('data').order('empresa_norm').order('tipo_os').order('funcionario')
        .range(de, de + PAGE - 1)
      if (error) throw error
      for (const r of data || []) for (const os of r.distintos || []) out.push({ data: r.data, empresa_norm: r.empresa_norm, tipo_os: r.tipo_os, os: String(os).trim() })
      if (!data || data.length < PAGE) break
    }
    return out
  },

  getBiMedidasAgregado: async ({ dataInicio, dataFim, empresasNorm }) => {
    // Paginado: com o corte por Funcionário, um período longo pode passar de 1000 linhas.
    const PAGE = 1000
    const todas = []
    for (let de = 0; ; de += PAGE) {
      const { data, error } = await supabase.rpc('bi_medidas_agregado', {
        p_inicio: dataInicio, p_fim: dataFim, p_empresas_norm: empresasNorm?.length ? empresasNorm : null,
      }).order('medida_id').order('tipo_os').order('funcionario').range(de, de + PAGE - 1)
      if (error) throw error
      todas.push(...(data || []))
      if (!data || data.length < PAGE) break
    }
    return todas
  },

  // Aba Evolução: mesma soma por MÊS × Medida × Tipo de OS (função bi_medidas_agregado_mensal). Paginado.
  getBiMedidasAgregadoMensal: async ({ dataInicio, dataFim, empresasNorm }) => {
    const PAGE = 1000
    const todas = []
    for (let de = 0; ; de += PAGE) {
      const { data, error } = await supabase.rpc('bi_medidas_agregado_mensal', {
        p_inicio: dataInicio, p_fim: dataFim, p_empresas_norm: empresasNorm?.length ? empresasNorm : null,
      }).order('medida_id').order('ano').order('mes').order('tipo_os').range(de, de + PAGE - 1)
      if (error) throw error
      todas.push(...(data || []))
      if (!data || data.length < PAGE) break
    }
    return todas
  },

  // Aba Evolução › tabela por vendedor/consultor: soma por MÊS × Medida × Tipo de OS × funcionário (04/12/2026). Paginado.
  getBiMedidasMensalFuncionario: async ({ dataInicio, dataFim, empresasNorm, medidaIds }) => {
    const PAGE = 1000
    const todas = []
    for (let de = 0; ; de += PAGE) {
      const { data, error } = await supabase.rpc('bi_medidas_mensal_funcionario', {
        p_inicio: dataInicio, p_fim: dataFim, p_empresas_norm: empresasNorm?.length ? empresasNorm : null,
        p_medida_ids: medidaIds?.length ? medidaIds : null,
      }).order('medida_id').order('ano').order('mes').order('tipo_os').order('funcionario').range(de, de + PAGE - 1)
      if (error) throw error
      todas.push(...(data || []))
      if (!data || data.length < PAGE) break
    }
    return todas
  },

  // BI Sintonia Geral de Pós-Vendas: soma por EMPRESA × mês × Medida × Tipo de OS (27/12/2026). Paginado.
  // Sintonia Geral (31/12/2026): gravação mais recente do realizado no período ("Atualizado em" do cabeçalho).
  getBiMedidasUltimaAtualizacao: async ({ dataInicio, dataFim, medidaIds }) => {
    const { data, error } = await supabase.rpc('bi_medidas_ultima_atualizacao', { p_inicio: dataInicio, p_fim: dataFim, p_medida_ids: medidaIds })
    if (error) throw error
    return data || null
  },

  getBiMedidasMensalEmpresa: async ({ dataInicio, dataFim, medidaIds }) => {
    const PAGE = 1000
    const todas = []
    for (let de = 0; ; de += PAGE) {
      const { data, error } = await supabase.rpc('bi_medidas_mensal_empresa', {
        p_inicio: dataInicio, p_fim: dataFim, p_medida_ids: medidaIds?.length ? medidaIds : null,
      }).order('medida_id').order('empresa_norm').order('ano').order('mes').order('tipo_os').range(de, de + PAGE - 1)
      if (error) throw error
      todas.push(...(data || []))
      if (!data || data.length < PAGE) break
    }
    return todas
  },

  // Botão "Atualizar agora": backend relê o SharePoint no período e regrava fato_bi_medidas_diario.
  sincronizarBiMedidas: async ({ dataInicio, dataFim }) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/bi-medidas/sincronizar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ dataInicio, dataFim }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || `Erro ao atualizar o BI (HTTP ${res.status})`)
    return body
  },

  agregarMedidaBi: async ({ pasta, prefixo, usaSubpastaAno, linhaCabecalho, colunaEmpresa, colunaData, colunaValor, tipoAgregacao, colunasDimensao, empresaNome, dataInicio, dataFim, regras }) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/bi-medidas/agregar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pasta, prefixo,
        usaSubpastaAno: !!usaSubpastaAno,
        linhaCabecalho: linhaCabecalho || 0,
        colunaEmpresa: colunaEmpresa || '',
        colunaData: colunaData || '',
        colunaValor: colunaValor || '',
        tipoAgregacao: tipoAgregacao || 'SOMA',
        colunasDimensao: colunasDimensao || {},
        empresaNome: empresaNome || null,
        dataInicio: dataInicio || null,
        dataFim: dataFim || null,
        regras: regras || [],
      }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao agregar Medida BI')
    return body
  },

  // ==================== RH FÉRIAS ====================

  // Só a data de modificação do arquivo de férias no SharePoint (metadado da pasta, sem baixar
  // o arquivo) — usado em Cálculo de Comissões pra avisar quando o arquivo pode estar
  // desatualizado em relação ao período sendo calculado.
  getInfoArquivoFerias: async () => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/rh-ferias/info`)
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao consultar o arquivo de férias no SharePoint')
    return body
  },

  // Lê o arquivo de férias do SharePoint (via backend) — só as colunas escolhidas, já tipadas.
  lerArquivoFerias: async () => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/rh-ferias/linhas`)
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao ler o arquivo de férias do SharePoint')
    return body
  },

  getFerias: async () => {
    const { data, error } = await supabase
      .from('rh_ferias')
      .select('*')
      .order('inicio_gozo', { ascending: false })
    if (error) throw error
    return data || []
  },

  getUltimaImportacaoFerias: async () => {
    const { data, error } = await supabase
      .from('rh_ferias_importacoes')
      .select('*')
      .order('data_hora', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (error) throw error
    return data || null
  },

  // Sincroniza a tabela rh_ferias com o arquivo: insere o que é novo, remove o que não existe
  // mais no arquivo. Chave natural: empregado + empresa + período de gozo. Usada tanto pelo
  // Importar (tabela vazia) quanto pelo Reprocessar.
  sincronizarFerias: async (linhasArquivo, usuario, acao) => {
    const chave = (r) => [r.codigo_empregado ?? '', r.cnpj_empresa ?? '', r.inicio_gozo ?? '', r.fim_gozo ?? ''].join('|')

    const { data: existentes, error: eSel } = await supabase.from('rh_ferias').select('id, codigo_empregado, cnpj_empresa, inicio_gozo, fim_gozo')
    if (eSel) throw eSel

    const chavesExistentes = new Set((existentes || []).map(chave))
    const chavesArquivo = new Set(linhasArquivo.map(chave))

    const novos = linhasArquivo.filter(r => !chavesExistentes.has(chave(r)))
    const removidos = (existentes || []).filter(r => !chavesArquivo.has(chave(r)))

    if (novos.length > 0) {
      const { error: eIns } = await supabase.from('rh_ferias')
        .insert(novos.map(r => ({ ...r, importado_por: usuario })))
      if (eIns) throw eIns
    }
    if (removidos.length > 0) {
      const { error: eDel } = await supabase.from('rh_ferias')
        .delete()
        .in('id', removidos.map(r => r.id))
      if (eDel) throw eDel
    }

    const { data: log, error: eLog } = await supabase.from('rh_ferias_importacoes')
      .insert([{ acao, usuario, qtd_arquivo: linhasArquivo.length, qtd_novos: novos.length, qtd_removidos: removidos.length }])
      .select()
    if (eLog) throw eLog

    return { novos: novos.length, removidos: removidos.length, log: log?.[0] || null }
  },

  // Antes de inserir, remove os registros antigos DENTRO do período do lote pros MESMOS
  // funcionários sendo salvos — re-salvar não acumula duplicatas, e registros de funcionários
  // fora do filtro atual (salvos numa leva anterior) ficam intactos. A limpeza é por intervalo
  // (não igualdade exata) porque cada registro pode cobrir um segmento menor do período — ex:
  // funcionário com férias no meio do mês gera dois registros com datas parciais.
  // politicaIds (opcional): salvar só algumas comissões (filtro Comissão da tela) — apaga e regrava
  // só essas políticas do funcionário; as outras comissões dele no período ficam como estavam.
  salvarComissoesCalculadas: async (registros, lotePeriodoInicio, lotePeriodoFim, politicaIds = null) => {
    const periodoInicio = lotePeriodoInicio || registros[0]?.periodo_inicio
    const periodoFim = lotePeriodoFim || registros[0]?.periodo_fim
    const funcionarioIds = [...new Set(registros.map(r => r.funcionario_id).filter(Boolean))]
    if (periodoInicio && periodoFim && funcionarioIds.length > 0) {
      let del = supabase
        .from('fato_comissoes_calculadas')
        .delete()
        .gte('periodo_inicio', periodoInicio)
        .lte('periodo_fim', periodoFim)
        .in('funcionario_id', funcionarioIds)
      if (politicaIds?.length) del = del.in('politica_id', politicaIds)
      const { error: eDel } = await del
      if (eDel) throw eDel
    }
    const { data, error } = await supabase
      .from('fato_comissoes_calculadas')
      .insert(registros)
      .select()
    if (error) throw error
    return data || []
  },

  getComissoesCalculadas: async (periodoInicio, periodoFim) => {
    let query = supabase
      .from('fato_comissoes_calculadas')
      .select('*, funcionario:dim_funcionarios(nome_funcionario)')
      .order('calculado_em', { ascending: false })
    if (periodoInicio) query = query.gte('periodo_inicio', periodoInicio)
    if (periodoFim) query = query.lte('periodo_fim', periodoFim)
    const { data, error } = await query
    if (error) throw error
    return data || []
  },

  // WORKFLOW DE APROVAÇÃO DE COMISSÕES (lote por período + empresa — cada empresa tem seu
  // próprio lote no mesmo período, pra um gerente conferir/processar/excluir a própria loja
  // sem travar ou apagar o trabalho de outro gerente em outra empresa)
  // Rascunho (calculado/salvo) -> Conferido (Gerente) -> Processado (RH) -> RH pode
  // autorizar reprocessamento, o que reabre o lote como Rascunho de novo.
  // funcionarioId: lote individual daquele funcionário (ex: rescisão); sem ele, o lote do setor
  // (funcionario_id nulo) — um nunca devolve o outro.
  // prestadores: lote de setor da tela Prestadores de Serviços (true) ou DAF/HONDA (false) — cada tela
  // tem o seu, um nunca trava o outro. Lote individual (funcionarioId) não filtra pela tela.
  getLoteComissoes: async (periodoInicio, periodoFim, empresaId, setorId, funcionarioId = null, prestadores = false) => {
    let query = supabase
      .from('fato_comissoes_lotes')
      .select('*')
      .eq('periodo_inicio', periodoInicio)
      .eq('periodo_fim', periodoFim)
    query = empresaId ? query.eq('empresa_id', empresaId) : query.is('empresa_id', null)
    query = setorId ? query.eq('setor_id', setorId) : query.is('setor_id', null)
    query = funcionarioId ? query.eq('funcionario_id', funcionarioId) : query.is('funcionario_id', null).eq('prestadores', !!prestadores)
    const { data, error } = await query.maybeSingle()
    if (error) throw error
    return data || null
  },

  // Lote mais recente de empresa+setor cujo período está DENTRO do intervalo informado —
  // fallback quando o usuário olha o mês inteiro mas o cálculo foi gerado até uma data anterior
  // (ex: 01/09 a 25/09 visto no filtro 01/09 a 30/09).
  getLoteContidoNoPeriodo: async (periodoInicio, periodoFim, empresaId, setorId, funcionarioId = null, prestadores = false) => {
    if (!empresaId || !setorId) return null
    let query = supabase
      .from('fato_comissoes_lotes')
      .select('*')
      .gte('periodo_inicio', periodoInicio)
      .lte('periodo_fim', periodoFim)
      .eq('empresa_id', empresaId)
      .eq('setor_id', setorId)
    query = funcionarioId ? query.eq('funcionario_id', funcionarioId) : query.is('funcionario_id', null).eq('prestadores', !!prestadores)
    const { data, error } = await query
      .order('periodo_fim', { ascending: false })
      .limit(1)
    if (error) throw error
    return data?.[0] || null
  },

  // TODOS os lotes de uma empresa num período, de qualquer setor — usado só pra achar lotes
  // "órfãos": um setor que já teve cálculo salvo mas hoje não tem mais nenhum funcionário
  // elegível nele (ex: o cargo foi remanejado pra outro setor depois do cálculo). Sem isso, esse
  // lote fica preso — nunca aparece como aba pra selecionar e excluir.
  getLotesPorEmpresaPeriodo: async (periodoInicio, periodoFim, empresaId, prestadores = false) => {
    if (!empresaId) return []
    const { data, error } = await supabase
      .from('fato_comissoes_lotes')
      .select('*')
      .eq('periodo_inicio', periodoInicio)
      .eq('periodo_fim', periodoFim)
      .eq('empresa_id', empresaId)
      .is('funcionario_id', null)
      .eq('prestadores', !!prestadores)
    if (error) throw error
    return data || []
  },

  // Lotes já FECHADOS (conferidos em diante) da empresa que cruzam o período em qualquer dia, com
  // os funcionários de cada um (funcionarioIds). Trava o setor mesmo trocando as datas (ex: lote
  // 01/11 a 30/11 visto em 16/11 a 30/11) e diz quem já está pago/conferido.
  getLotesFechadosNoPeriodo: async (periodoInicio, periodoFim, empresaId) => {
    if (!empresaId) return []
    const { data: lotes, error } = await supabase
      .from('fato_comissoes_lotes')
      .select('*')
      .eq('empresa_id', empresaId)
      .neq('status', 'RASCUNHO')
      .lte('periodo_inicio', periodoFim)
      .gte('periodo_fim', periodoInicio)
      .order('periodo_fim', { ascending: false })
    if (error) throw error
    if (!lotes?.length) return []
    const { data: linhas, error: eLinhas } = await supabase
      .from('fato_comissoes_calculadas')
      .select('funcionario_id, lote_id')
      .in('lote_id', lotes.map(l => l.id))
    if (eLinhas) throw eLinhas
    return lotes.map(l => ({
      ...l,
      funcionarioIds: [...new Set([l.funcionario_id, ...(linhas || []).filter(r => r.lote_id === l.id).map(r => r.funcionario_id)].filter(Boolean))],
    }))
  },

  // Lotes individuais (um funcionário só, ex: rescisão) de uma empresa que tocam o período — quem
  // aparece aqui fica de fora do cálculo/gravação do setor.
  getLotesIndividuaisPeriodo: async (periodoInicio, periodoFim, empresaId) => {
    if (!empresaId) return []
    const { data, error } = await supabase
      .from('fato_comissoes_lotes')
      .select('*')
      .eq('empresa_id', empresaId)
      .not('funcionario_id', 'is', null)
      .lte('periodo_inicio', periodoFim)
      .gte('periodo_fim', periodoInicio)
    if (error) throw error
    return data || []
  },

  // Cria o lote (Rascunho) se não existir, ou atualiza o snapshot enquanto ainda for Rascunho.
  // Se já estiver Conferido/Processado, não mexe no lote (precisa de Autorizar Reprocessamento antes).
  // departamentoId/departamentoNome são só informativos (o departamento "pai" do setor, resolvido
  // por quem chama) — não entram na trava de unicidade, que agora é por setor.
  // funcionarioId/funcionarioNome: lote individual (só aquele funcionário); rescisao só sinaliza.
  salvarLoteRascunho: async ({ periodoInicio, periodoFim, empresaId, empresaNome, setorId, setorNome, departamentoId, departamentoNome, qtdFuncionarios, valorTotal, usuario, funcionarioId = null, funcionarioNome = null, rescisao = false, prestadores = false }) => {
    const existente = await apiService.getLoteComissoes(periodoInicio, periodoFim, empresaId, setorId, funcionarioId, prestadores)
    if (existente && existente.status !== 'RASCUNHO') return existente

    if (existente) {
      const { data, error } = await supabase
        .from('fato_comissoes_lotes')
        .update({ qtd_funcionarios: qtdFuncionarios, valor_total: valorTotal, departamento_id: departamentoId || null, departamento_nome: departamentoNome || null, ...(funcionarioId ? { rescisao: !!rescisao } : {}), atualizado_em: new Date().toISOString() })
        .eq('id', existente.id)
        .select()
      if (error) throw error
      return data?.[0]
    }

    const { data, error } = await supabase
      .from('fato_comissoes_lotes')
      .insert([{ periodo_inicio: periodoInicio, periodo_fim: periodoFim, empresa_id: empresaId || null, empresa_nome: empresaNome || null, setor_id: setorId || null, setor_nome: setorNome || null, departamento_id: departamentoId || null, departamento_nome: departamentoNome || null, status: 'RASCUNHO', qtd_funcionarios: qtdFuncionarios, valor_total: valorTotal, funcionario_id: funcionarioId || null, funcionario_nome: funcionarioId ? (funcionarioNome || null) : null, rescisao: funcionarioId ? !!rescisao : false, prestadores: !!prestadores }])
      .select()
    if (error) throw error
    const lote = data?.[0]
    await supabase.from('fato_comissoes_lotes_historico').insert([{ lote_id: lote.id, acao: 'CRIADO', usuario, valor_no_momento: valorTotal }])
    return lote
  },

  // rescisao (opcional, lote individual): resposta da pergunta "é rescisão?" feita ao conferir.
  conferirLote: async (loteId, usuario, rescisao) => {
    const agora = new Date().toISOString()
    const { data, error } = await supabase
      .from('fato_comissoes_lotes')
      .update({ status: 'CONFERIDO', conferido_por: usuario, conferido_em: agora, atualizado_em: agora, ...(rescisao !== undefined ? { rescisao: !!rescisao } : {}) })
      .eq('id', loteId)
      .select()
    if (error) throw error
    const lote = data?.[0]
    await supabase.from('fato_comissoes_lotes_historico').insert([{ lote_id: loteId, acao: 'CONFERIDO', usuario, valor_no_momento: lote?.valor_total }])
    return lote
  },

  // Segunda conferência, feita pelo DP, depois do Gerente já ter conferido — só depois dessa
  // etapa o RH/Seletiva pode processar o pagamento (ver processarLote).
  confirmarConferenciaDpLote: async (loteId, usuario) => {
    const agora = new Date().toISOString()
    const { data, error } = await supabase
      .from('fato_comissoes_lotes')
      .update({ status: 'CONFERIDO_DP', conferido_dp_por: usuario, conferido_dp_em: agora, atualizado_em: agora })
      .eq('id', loteId)
      .select()
    if (error) throw error
    const lote = data?.[0]
    await supabase.from('fato_comissoes_lotes_historico').insert([{ lote_id: loteId, acao: 'CONFERIDO_DP', usuario, valor_no_momento: lote?.valor_total }])
    // Lote PJ reconferido (ex: depois de reprocessar): o envio de Nota Fiscal anterior não vale mais.
    await supabase.from('pj_nf_envios').delete().eq('lote_id', loteId)
    return lote
  },

  processarLote: async (loteId, usuario, funcionarioIds, todosFuncionarioIds) => {
    const { data: atual, error: erroAtual } = await supabase
      .from('fato_comissoes_lotes')
      .select('status, funcionarios_processados, funcionarios_conferidos_dp, funcionarios_liberados_reprocessamento, valor_total')
      .eq('id', loteId)
      .single()
    if (erroAtual) throw erroAtual
    if (!['CONFERIDO_DP', 'PROCESSAMENTO_PARCIAL'].includes(atual?.status)) {
      throw new Error('O lote não está aguardando processamento nem em processamento parcial.')
    }

    const idsSelecionados = [...new Set(funcionarioIds || [])]
    const idsRevisados = new Set(atual.funcionarios_conferidos_dp || [])
    const idsEmReprocessamento = new Set(atual.funcionarios_liberados_reprocessamento || [])
    const idsInvalidos = idsSelecionados.filter(id => !idsRevisados.has(id) || idsEmReprocessamento.has(id))
    if (idsSelecionados.length === 0 || idsInvalidos.length > 0) {
      throw new Error('Selecione funcionários revisados e sem reprocessamento pendente.')
    }

    const processados = new Set([...(atual.funcionarios_processados || []), ...idsSelecionados])
    const idsDoLote = [...new Set(todosFuncionarioIds || [])]
    const loteCompleto = idsDoLote.length > 0 && idsDoLote.every(id => processados.has(id))
    const status = loteCompleto ? 'PROCESSADO' : 'PROCESSAMENTO_PARCIAL'
    const agora = new Date().toISOString()
    const { data, error } = await supabase
      .from('fato_comissoes_lotes')
      .update({
        status,
        funcionarios_processados: [...processados],
        processado_por: usuario,
        processado_em: agora,
        atualizado_em: agora,
      })
      .eq('id', loteId)
      .select()
    if (error) throw error
    const lote = data?.[0]
    await supabase.from('fato_comissoes_lotes_historico').insert([{ lote_id: loteId, acao: status, usuario, valor_no_momento: lote?.valor_total }])
    return lote
  },

  // Desfaz o pagamento processado de funcionários (ou de todo o lote, se funcionarioIds vier vazio):
  // eles voltam a "Aguardando Processamento". Sem ninguém processado sobrando, o lote volta pra
  // Conferido pelo DP; senão fica em Processamento Parcial.
  desprocessarLote: async (loteId, funcionarioIds, usuario) => {
    const { data: atual, error: erroAtual } = await supabase
      .from('fato_comissoes_lotes')
      .select('status, funcionarios_processados, valor_total')
      .eq('id', loteId)
      .single()
    if (erroAtual) throw erroAtual
    if (!['PROCESSAMENTO_PARCIAL', 'PROCESSADO'].includes(atual?.status)) {
      throw new Error('O lote não tem pagamento processado pra desfazer.')
    }
    const processadosAtuais = atual.funcionarios_processados || []
    const desfazer = new Set(funcionarioIds?.length ? funcionarioIds : processadosAtuais)
    const restantes = processadosAtuais.filter(id => !desfazer.has(id))
    const status = restantes.length === 0 ? 'CONFERIDO_DP' : 'PROCESSAMENTO_PARCIAL'
    const agora = new Date().toISOString()
    const { data, error } = await supabase
      .from('fato_comissoes_lotes')
      .update({
        status,
        funcionarios_processados: restantes,
        ...(restantes.length === 0 ? { processado_por: null, processado_em: null } : {}),
        atualizado_em: agora,
      })
      .eq('id', loteId)
      .select()
    if (error) throw error
    const lote = data?.[0]
    await supabase.from('fato_comissoes_lotes_historico').insert([{ lote_id: loteId, acao: 'PROCESSAMENTO_DESFEITO', usuario, valor_no_momento: lote?.valor_total }])
    return lote
  },

  // Reabertura TOTAL — todo mundo do lote volta pra Rascunho, perde Conferido/Processado.
  autorizarReprocessamentoLote: async (loteId, usuario) => {
    const { data: atual, error: eGet } = await supabase
      .from('fato_comissoes_lotes')
      .select('status, valor_total')
      .eq('id', loteId)
      .single()
    if (eGet) throw eGet
    // Desfaz só a ÚLTIMA etapa concluída (um passo por vez), não pula direto pra Rascunho:
    // Processado -> Conferido pelo DP (RH reprocessa); Conferido pelo DP -> Conferido (DP
    // confere de novo); Conferido -> Rascunho (Gerente recalcula). Preserva as etapas
    // anteriores já feitas — só quem fez a última etapa precisa agir de novo.
    const update = { atualizado_em: new Date().toISOString() }
    if (atual?.status === 'PROCESSADO' || atual?.status === 'PROCESSAMENTO_PARCIAL') {
      update.status = 'CONFERIDO_DP'
      update.processado_por = null
      update.processado_em = null
      update.funcionarios_processados = []
    } else if (atual?.status === 'CONFERIDO_DP') {
      update.status = 'CONFERIDO'
      update.conferido_dp_por = null
      update.conferido_dp_em = null
      update.funcionarios_conferidos_dp = []
    } else {
      update.status = 'RASCUNHO'
      update.conferido_por = null
      update.conferido_em = null
      update.conferido_dp_por = null
      update.conferido_dp_em = null
      update.processado_por = null
      update.processado_em = null
      update.funcionarios_liberados_reprocessamento = []
      update.funcionarios_conferidos_dp = []
      update.funcionarios_processados = []
    }
    const { data, error } = await supabase
      .from('fato_comissoes_lotes')
      .update(update)
      .eq('id', loteId)
      .select()
    if (error) throw error
    const lote = data?.[0]
    await supabase.from('fato_comissoes_lotes_historico').insert([{ lote_id: loteId, acao: 'REPROCESSAMENTO_AUTORIZADO', usuario, valor_no_momento: lote?.valor_total }])
    return lote
  },

  // Reabertura PARCIAL — o lote continua Conferido/Processado pra quem não foi selecionado;
  // só os funcionarioIds informados voltam a ficar recalculáveis/salváveis em Cálculo de
  // Comissões (ver elegiveisFiltrados/handleSalvar lá). União com quem já estava liberado.
  liberarReprocessamentoLote: async (loteId, funcionarioIds, usuario) => {
    const { data: atual, error: eGet } = await supabase
      .from('fato_comissoes_lotes')
      .select('funcionarios_liberados_reprocessamento, funcionarios_conferidos_dp, funcionarios_processados, valor_total')
      .eq('id', loteId)
      .single()
    if (eGet) throw eGet
    const uniao = [...new Set([...(atual?.funcionarios_liberados_reprocessamento || []), ...funcionarioIds])]
    const conferidosDpRestantes = (atual?.funcionarios_conferidos_dp || []).filter(id => !funcionarioIds.includes(id))
    const processadosRestantes = (atual?.funcionarios_processados || []).filter(id => !funcionarioIds.includes(id))
    const { data, error } = await supabase
      .from('fato_comissoes_lotes')
      .update({ funcionarios_liberados_reprocessamento: uniao, funcionarios_conferidos_dp: conferidosDpRestantes, funcionarios_processados: processadosRestantes, atualizado_em: new Date().toISOString() })
      .eq('id', loteId)
      .select()
    if (error) throw error
    const lote = data?.[0]
    await supabase.from('fato_comissoes_lotes_historico').insert([{ lote_id: loteId, acao: 'REPROCESSAMENTO_AUTORIZADO', usuario, valor_no_momento: atual?.valor_total }])
    return lote
  },

  // Chamado depois que Cálculo de Comissões salva de novo um funcionário liberado — ele trava
  // de novo sozinho (some da lista). Se o lote já tinha passado da conferência do DP
  // (CONFERIDO_DP ou até PROCESSADO), a correção volta o status pra CONFERIDO — o valor mudou
  // depois que o DP olhou, então precisa passar pelo DP de novo antes do RH/Seletiva processar
  // (só a etapa do DP é desfeita; a conferência do Gerente continua valendo, já que foi ele
  // quem corrigiu e salvou). Se o lote ainda estava só CONFERIDO (DP nem tinha revisado ainda),
  // não muda nada — sem linha de histórico nesse caso, é rotina, não uma reabertura.
  destravarFuncionariosSalvosLote: async (loteId, funcionarioIdsSalvos, usuario) => {
    const { data: atual, error: eGet } = await supabase
      .from('fato_comissoes_lotes')
      .select('funcionarios_liberados_reprocessamento, funcionarios_conferidos_dp, funcionarios_processados, status, valor_total')
      .eq('id', loteId)
      .single()
    if (eGet) throw eGet
    const restantes = (atual?.funcionarios_liberados_reprocessamento || []).filter(id => !funcionarioIdsSalvos.includes(id))
    const conferidosDpRestantes = (atual?.funcionarios_conferidos_dp || []).filter(id => !funcionarioIdsSalvos.includes(id))
    const processadosRestantes = (atual?.funcionarios_processados || []).filter(id => !funcionarioIdsSalvos.includes(id))
    const precisaVoltarPraConferido = atual?.status === 'CONFERIDO_DP' || atual?.status === 'PROCESSAMENTO_PARCIAL' || atual?.status === 'PROCESSADO'
    const update = { funcionarios_liberados_reprocessamento: restantes, funcionarios_conferidos_dp: conferidosDpRestantes, funcionarios_processados: processadosRestantes, atualizado_em: new Date().toISOString() }
    if (precisaVoltarPraConferido) {
      update.status = 'CONFERIDO'
      update.conferido_dp_por = null
      update.conferido_dp_em = null
      update.processado_por = null
      update.processado_em = null
    }
    const { data, error } = await supabase
      .from('fato_comissoes_lotes')
      .update(update)
      .eq('id', loteId)
      .select()
    if (error) throw error
    const lote = data?.[0]
    if (precisaVoltarPraConferido) {
      await supabase.from('fato_comissoes_lotes_historico').insert([{ lote_id: loteId, acao: 'REPROCESSAMENTO_SALVO', usuario, valor_no_momento: lote?.valor_total }])
    }
    return lote
  },

  // Checklist visual pro DP/RH não se perder revisando um lote com muitos funcionários — não
  // trava nada, é só ajuda de tela. Alterna o funcionário dentro/fora de funcionarios_conferidos_dp.
  toggleFuncionarioConferidoDp: async (loteId, funcionarioId) => {
    const { data: atual, error: eGet } = await supabase
      .from('fato_comissoes_lotes')
      .select('funcionarios_conferidos_dp')
      .eq('id', loteId)
      .single()
    if (eGet) throw eGet
    const lista = atual?.funcionarios_conferidos_dp || []
    const novaLista = lista.includes(funcionarioId) ? lista.filter(id => id !== funcionarioId) : [...lista, funcionarioId]
    const { data, error } = await supabase
      .from('fato_comissoes_lotes')
      .update({ funcionarios_conferidos_dp: novaLista, atualizado_em: new Date().toISOString() })
      .eq('id', loteId)
      .select()
    if (error) throw error
    return data?.[0]
  },

  getLotesPorIds: async (loteIds) => {
    if (!loteIds || loteIds.length === 0) return []
    const { data, error } = await supabase
      .from('fato_comissoes_lotes')
      .select('*')
      .in('id', loteIds)
    if (error) throw error
    return data || []
  },

  getHistoricoLote: async (loteId) => {
    const { data, error } = await supabase
      .from('fato_comissoes_lotes_historico')
      .select('*')
      .eq('lote_id', loteId)
      .order('data_hora', { ascending: false })
    if (error) throw error
    return data || []
  },

  // Só deve ser chamado com o lote em RASCUNHO (checagem de status é feita em quem chama) —
  // apaga os valores salvos do período e o próprio lote (histórico de eventos some junto, via
  // ON DELETE CASCADE), voltando o período pro estado "nunca calculado" NAQUELA empresa.
  // Com loteId, apaga só os registros DESSE lote (via lote_id) — preciso e seguro mesmo se o
  // departamento do lote não bater mais com o departamento atual do funcionário (ex: cargo
  // remanejado depois do cálculo, ver "PÓS-VENDAS" órfã na Chapadão em ago/2026).
  // loteId pode vir null: se os valores foram salvos mas o lote não chegou a ser criado (estado
  // órfão), cai pro fallback por funcionarioIds+período — e recusa se funcionarioIds vier vazio,
  // pra nunca apagar por período sozinho (isso alcançaria TODAS as empresas daquele período).
  excluirHistoricoLote: async (loteId, periodoInicio, periodoFim, funcionarioIds) => {
    let queryDel = supabase.from('fato_comissoes_calculadas').delete()
    if (loteId) {
      queryDel = queryDel.eq('lote_id', loteId)
    } else {
      if (!funcionarioIds || funcionarioIds.length === 0) {
        throw new Error('Não foi possível identificar com segurança quais registros excluir (nenhum funcionário correspondente encontrado). Nada foi apagado.')
      }
      queryDel = queryDel
        .gte('periodo_inicio', periodoInicio)
        .lte('periodo_fim', periodoFim)
        .in('funcionario_id', funcionarioIds)
    }
    const { error: e1 } = await queryDel
    if (e1) throw e1

    if (!loteId) return { success: true }
    const { error: e2 } = await supabase
      .from('fato_comissoes_lotes')
      .delete()
      .eq('id', loteId)
    if (e2) throw e2

    return { success: true }
  },

  // FUNCIONÁRIOS
  getFuncionarios: async () => {
    const { data, error } = await supabase
      .from('dim_funcionarios')
      .select('*')
      .order('nome_funcionario', { ascending: true })
    if (error) throw error
    return data || []
  },

  createFuncionario: async (payload) => {
    const { data, error } = await supabase
      .from('dim_funcionarios')
      .insert([{ ...payload }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateFuncionario: async (id, payload) => {
    const { data, error } = await supabase
      .from('dim_funcionarios')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  getAssinaturaFuncionario: async (funcionarioId) => {
    const { data, error } = await supabase.from('dim_funcionarios_assinatura')
      .select('imagem').eq('funcionario_id', funcionarioId).maybeSingle()
    if (error) throw error
    return data?.imagem || ''
  },
  // imagem vazia = remove a assinatura
  salvarAssinaturaFuncionario: async (funcionarioId, imagem, usuario) => {
    if (!imagem) {
      const { error } = await supabase.from('dim_funcionarios_assinatura').delete().eq('funcionario_id', funcionarioId)
      if (error) throw error
      return
    }
    const { error } = await supabase.from('dim_funcionarios_assinatura').upsert({
      funcionario_id: funcionarioId, imagem, atualizado_em: new Date().toISOString(), atualizado_por: usuario || null,
    })
    if (error) throw error
  },

  deleteFuncionario: async (id) => {
    const { error } = await supabase
      .from('dim_funcionarios')
      .delete()
      .eq('id', id)
    if (error) throw error
    return { success: true }
  },

  getPoliticaByCargoEmpresa: async (cargoId, agrupamentoId) => {
    // Tenta primeiro por cargo + agrupamento de empresa (modelo atual)
    if (agrupamentoId) {
      const { data, error } = await supabase
        .from('fato_politica_comissao')
        .select(SELECT_POLITICA_COM_FONTE_BASE)
        .eq('cargo_id', cargoId)
        .eq('agrupamento_empresa_id', agrupamentoId)
        .eq('ativo', true)
        .order('criado_em', { ascending: false })
        .limit(1)
      if (error) throw error
      if (data?.length > 0) return enriquecePoliticaFonteBase(data[0])
    }
    // Fallback: somente pelo cargo
    const { data: d2, error: e2 } = await supabase
      .from('fato_politica_comissao')
      .select(SELECT_POLITICA_COM_FONTE_BASE)
      .eq('cargo_id', cargoId)
      .eq('ativo', true)
      .order('criado_em', { ascending: false })
      .limit(1)
    if (e2) throw e2
    return d2?.[0] ? enriquecePoliticaFonteBase(d2[0]) : null
  },

  // FERIADOS E CALENDÁRIO
  getFeriados: async (empresaId, ano) => {
    let query = supabase
      .from('dim_calendario_feriados')
      .select('*')
      .order('data_feriado', { ascending: true })
    if (empresaId) query = query.eq('empresa_id', empresaId)
    if (ano)       query = query.eq('ano', ano)
    const { data, error } = await query
    if (error) throw error
    return data || []
  },

  // Um feriado cadastrado uma vez pode valer pra várias empresas: no banco continua uma linha
  // por empresa (o gerar_calendario_anual cruza por empresa_id + data), a tela é que agrupa.
  // `empresas` = [{ id, nome }]; `base` = campos comuns (data, descrição, tipos, ano...).
  createFeriadoEmpresas: async (base, empresas) => {
    const { error } = await supabase
      .from('dim_calendario_feriados')
      .insert(empresas.map(e => ({ ...base, empresa_id: e.id, empresa_nome: e.nome })))
    if (error) throw error
  },

  // `existentes` = linhas atuais do grupo (com id/empresa_id). Empresas novas ganham linha,
  // as mantidas são atualizadas e as desmarcadas perdem a linha.
  salvarFeriadoEmpresas: async (existentes, base, empresas) => {
    const jaTem = new Set(existentes.map(r => r.empresa_id))
    const selecionadas = new Set(empresas.map(e => e.id))
    const novos = empresas.filter(e => !jaTem.has(e.id)).map(e => ({ ...base, empresa_id: e.id, empresa_nome: e.nome }))
    const manter = existentes.filter(r => selecionadas.has(r.empresa_id)).map(r => r.id)
    const remover = existentes.filter(r => !selecionadas.has(r.empresa_id)).map(r => r.id)
    if (novos.length > 0) {
      const { error } = await supabase.from('dim_calendario_feriados').insert(novos)
      if (error) throw error
    }
    if (manter.length > 0) {
      const { error } = await supabase
        .from('dim_calendario_feriados')
        .update({ ...base, atualizado_em: new Date().toISOString() })
        .in('id', manter)
      if (error) throw error
    }
    if (remover.length > 0) {
      const { error } = await supabase.from('dim_calendario_feriados').delete().in('id', remover)
      if (error) throw error
    }
  },

  deleteFeriadosLote: async (ids) => {
    const { error } = await supabase
      .from('dim_calendario_feriados')
      .delete()
      .in('id', ids)
    if (error) throw error
    return { success: true }
  },

  duplicarAnoFeriados: async (registros, anoDestino) => {
    const novos = registros.map(({ id, criado_em, atualizado_em, ...r }) => {
      if (r.tipo_data === 'FIXA') {
        const novaData = r.data_feriado.replace(/^\d{4}/, String(anoDestino))
        return { ...r, data_feriado: novaData, ano: anoDestino }
      }
      return { ...r, ano: anoDestino }
    })
    const { data, error } = await supabase
      .from('dim_calendario_feriados')
      .insert(novos)
      .select()
    if (error) throw error
    return data || []
  },

  // METAS PEÇAS
  getMetasPecas: async (empresaId, ano) => {
    let q = supabase
      .from('fato_rascunho_metas_pecas')
      .select('*')
      .order('colaborador_nome', { ascending: true })
    if (empresaId) q = q.eq('empresa_id', empresaId)
    if (ano)       q = q.eq('ano', ano)
    const { data, error } = await q
    if (error) throw error
    return data || []
  },

  upsertMetaPecas: async (payload) => {
    const { data, error } = await supabase
      .from('fato_rascunho_metas_pecas')
      .upsert([{ ...payload }], { onConflict: 'empresa_id,colaborador_id,ano,mes' })
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateMetaPecas: async (id, payload) => {
    const { data, error } = await supabase
      .from('fato_rascunho_metas_pecas')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  // Rele o calendário (fato_calendario, já recalculado em Calendário > Recalcular com Feriados) e regrava
  // Dias Úteis de todos os vendedores da empresa/ano. Não mexe na Meta R$, então não afeta aprovação.
  atualizarDiasUteisPecas: async (empresaId, ano) => {
    const { data: cal, error: errCal } = await supabase
      .from('fato_calendario')
      .select('mes, dias_uteis')
      .eq('empresa_id', empresaId)
      .eq('ano', ano)
    if (errCal) throw errCal
    const duPorMes = {}
    for (let m = 1; m <= 12; m++) duPorMes[m] = 0
    ;(cal || []).forEach(r => { duPorMes[r.mes] = (duPorMes[r.mes] || 0) + Number(r.dias_uteis || 0) })

    const { data: rows, error: errRows } = await supabase
      .from('fato_rascunho_metas_pecas')
      .select('id, mes, meta_faturamento')
      .eq('empresa_id', empresaId)
      .eq('ano', ano)
    if (errRows) throw errRows

    for (const r of (rows || [])) {
      const dias = duPorMes[r.mes] || 0
      const meta = Number(r.meta_faturamento) || 0
      const media = (meta > 0 && dias > 0) ? meta / dias : 0
      const { error } = await supabase
        .from('fato_rascunho_metas_pecas')
        .update({ dias_uteis_reais: dias, media_diaria_venda: media, atualizado_em: new Date().toISOString() })
        .eq('id', r.id)
      if (error) throw error
    }
    return (rows || []).length
  },

  // Aprova E publica na hora pra fato_metas_publicadas (só essa empresa+tipo+ano) — sem passo
  // separado de "Publicar", ver _toRowPublicada acima.
  approveMetasPecasEmpresa: async (empresaId, ano, usuario = null) => {
    const { error } = await supabase.rpc('approve_metas_pecas_empresa', {
      p_empresa_id: empresaId,
      p_ano: Number(ano),
      p_usuario_id: usuario?.id || null,
      p_usuario_nome: usuario?.nome || null,
    })
    if (error) throw error
    await _aprovarZerados({ tabela: 'fato_rascunho_metas_pecas', empresaId, ano, usuario })

    // fato_rascunho_metas_pecas não tem colunas meta_pecas/meta_servicos (o registro inteiro já
    // É de peças) — só meta_faturamento mesmo, que é o que BiPossibilidades.jsx lê pra tipo='pecas'.
    const { data: rows, error: errFetch } = await supabase.from('fato_rascunho_metas_pecas')
      .select('empresa_id,empresa_nome,ano,mes,colaborador_id,colaborador_nome,departamento_id,departamento_nome,setor_id,setor_nome,box_id,box_nome,cargo_id,cargo_nome,meta_faturamento,meta_aprovada,aprovado_em,aprovado_por,aprovado_por_nome')
      .eq('empresa_id', empresaId).eq('ano', ano).not('meta_aprovada', 'is', null)
    if (errFetch) throw errFetch
    const ctx = await _contextoPublicacao()
    const publicadas = await _publicarSubstituindo({ tipo: 'pecas', empresaId, ano, rows, ctx })
    if (publicadas.length > 0) {
      await _registrarHistorico({ evento: 'APROVOU', tipo: 'pecas', empresaId, empresaNome: publicadas[0].empresa_nome, ano, usuario,
        linhas: publicadas.length, valorTotal: publicadas.reduce((t, r) => t + (Number(r.meta_aprovada) || 0), 0) })
    }
    return { success: true }
  },

  // Aprovação de Peças por setor (a função approve_metas_pecas_setor está em supabase/migrations).
  approveMetasPecasSetor: async (empresaId, ano, setorId, usuario = null) => {
    const { error } = await supabase.rpc('approve_metas_pecas_setor', {
      p_empresa_id: empresaId, p_ano: Number(ano), p_setor_id: setorId,
      p_usuario_id: usuario?.id || null, p_usuario_nome: usuario?.nome || null,
    })
    if (error) throw error
    await _aprovarZerados({ tabela: 'fato_rascunho_metas_pecas', empresaId, ano, setorId, usuario })
    const { data: rows, error: errFetch } = await supabase.from('fato_rascunho_metas_pecas')
      .select('empresa_id,empresa_nome,ano,mes,colaborador_id,colaborador_nome,departamento_id,departamento_nome,setor_id,setor_nome,box_id,box_nome,cargo_id,cargo_nome,meta_faturamento,meta_aprovada,aprovado_em,aprovado_por,aprovado_por_nome')
      .eq('empresa_id', empresaId).eq('ano', ano).eq('setor_id', setorId).not('meta_aprovada', 'is', null)
    if (errFetch) throw errFetch
    // Escopo = funcionários do setor no rascunho (aprovar um setor não pode apagar os outros setores).
    const { data: doSetor, error: errSetor } = await supabase.from('fato_rascunho_metas_pecas')
      .select('colaborador_id').eq('empresa_id', empresaId).eq('ano', ano).eq('setor_id', setorId)
    if (errSetor) throw errSetor
    const ctx = await _contextoPublicacao()
    const publicadas = await _publicarSubstituindo({ tipo: 'pecas', empresaId, ano, rows, ctx,
      colaboradoresDoEscopo: [...new Set((doSetor || []).map(r => r.colaborador_id).filter(Boolean))] })
    if (publicadas.length > 0) {
      await _registrarHistorico({ evento: 'APROVOU', tipo: 'pecas', empresaId, empresaNome: publicadas[0].empresa_nome, ano, setorId, setorNome: publicadas[0].setor_nome, usuario,
        linhas: publicadas.length, valorTotal: publicadas.reduce((t, r) => t + (Number(r.meta_aprovada) || 0), 0) })
    }
    return { success: true }
  },
  unapproveMetasPecasSetor: async (empresaId, ano, setorId, usuario = null) => {
    await _pendenciarComHistorico({ tabela: 'fato_rascunho_metas_pecas', tipo: 'pecas', empresaId, ano, setorId, usuario })
    return { success: true }
  },

  getPendingApprovals: async () => {
    const { data, error } = await supabase.rpc('get_pending_metas_pecas')
    if (error) throw error
    return data || []
  },

  getPendingApprovalsMecanico: async () => {
    const { data, error } = await supabase
      .from('fato_rascunho_metas_servicos_mecanico')
      .select('id,empresa_id,empresa_nome,departamento_nome,setor_nome,colaborador_id,colaborador_nome,mes,ano,meta_faturamento,meta_aprovada,aprovado_em')
      .gt('meta_faturamento', 0)
      .order('empresa_nome').order('colaborador_nome').order('mes')
    if (error) throw error
    return (data || []).filter(r => {
      const cur = Number(r.meta_faturamento) || 0
      if (cur === 0) return false
      if (r.meta_aprovada === null || r.meta_aprovada === undefined) return true
      return Math.abs(cur - Number(r.meta_aprovada)) > 0.001
    })
  },

  deleteMetasPecasColab: async (colaboradorId, empresaId, ano) => {
    await _bloquearExclusaoSeAprovada('fato_rascunho_metas_pecas', 'pecas', { colaborador_id: colaboradorId, empresa_id: empresaId, ano })
    const { error } = await supabase
      .from('fato_rascunho_metas_pecas')
      .delete()
      .eq('colaborador_id', colaboradorId)
      .eq('empresa_id', empresaId)
      .eq('ano', ano)
    if (error) throw error
    return { success: true }
  },

  // METAS SERVIÇOS — MECÂNICO
  getMetasMecanico: async (empresaId, ano) => {
    let q = supabase.from('fato_rascunho_metas_servicos_mecanico').select('*').eq('ano', ano).order('empresa_nome').order('colaborador_nome').order('mes')
    if (empresaId) q = q.eq('empresa_id', empresaId)
    const { data, error } = await q
    if (error) throw error
    return data || []
  },
  upsertMetaMecanico: async (payload) => {
    const { data, error } = await supabase.from('fato_rascunho_metas_servicos_mecanico')
      .upsert([{ ...payload }], { onConflict: 'empresa_id,colaborador_id,ano,mes' }).select()
    if (error) throw error
    return data?.[0]
  },
  deleteMetasMecanicoColab: async (colaboradorId, empresaId, ano) => {
    await _bloquearExclusaoSeAprovada('fato_rascunho_metas_servicos_mecanico', 'mecanico', { colaborador_id: colaboradorId, empresa_id: empresaId, ano })
    const { error } = await supabase.from('fato_rascunho_metas_servicos_mecanico')
      .delete().eq('colaborador_id', colaboradorId).eq('empresa_id', empresaId).eq('ano', ano)
    if (error) throw error
    return { success: true }
  },

  approveMetasMecanicoEmpresa: async (empresaId, ano, usuario = null) => {
    const { error } = await supabase.rpc('approve_metas_mecanico_empresa', {
      p_empresa_id: empresaId, p_ano: Number(ano), p_usuario_id: usuario?.id || null, p_usuario_nome: usuario?.nome || null,
    })
    if (error) throw error
    await _aprovarZerados({ tabela: 'fato_rascunho_metas_servicos_mecanico', empresaId, ano, usuario })

    const { data: rows, error: errFetch } = await supabase.from('fato_rascunho_metas_servicos_mecanico')
      .select('empresa_id,empresa_nome,ano,mes,colaborador_id,colaborador_nome,departamento_id,departamento_nome,setor_id,setor_nome,box_id,box_nome,cargo_id,cargo_nome,meta_faturamento,meta_pecas,meta_servicos,meta_aprovada,aprovado_em,aprovado_por,aprovado_por_nome')
      .eq('empresa_id', empresaId).eq('ano', ano).not('meta_aprovada', 'is', null)
    if (errFetch) throw errFetch
    const ctx = await _contextoPublicacao()
    const publicadas = await _publicarSubstituindo({ tipo: 'mecanico', empresaId, ano, rows, ctx })
    if (publicadas.length > 0) {
      await _registrarHistorico({ evento: 'APROVOU', tipo: 'mecanico', empresaId, empresaNome: publicadas[0].empresa_nome, ano, usuario,
        linhas: publicadas.length, valorTotal: publicadas.reduce((t, r) => t + (Number(r.meta_aprovada) || 0), 0) })
    }
    return { success: true }
  },
  getMetasMecanicoTotaisPorMes: async (empresaId, ano) => {
    const { data, error } = await supabase.from('fato_rascunho_metas_servicos_mecanico')
      .select('mes, meta_servicos, meta_pecas').eq('empresa_id', empresaId).eq('ano', ano)
    if (error) throw error
    const totais = {}
    ;(data || []).forEach(r => {
      if (!totais[r.mes]) totais[r.mes] = { servicos: 0, pecas: 0 }
      totais[r.mes].servicos += Number(r.meta_servicos) || 0
      totais[r.mes].pecas    += Number(r.meta_pecas)    || 0
    })
    return totais
  },

  // METAS SERVIÇOS — CONSULTOR
  getMetasConsultor: async (empresaId, ano) => {
    let q = supabase.from('fato_rascunho_metas_servicos_consultor').select('*').eq('ano', ano).order('empresa_nome').order('colaborador_nome').order('mes')
    if (empresaId) q = q.eq('empresa_id', empresaId)
    const { data, error } = await q
    if (error) throw error
    return data || []
  },
  upsertMetaConsultor: async (payload) => {
    const { data, error } = await supabase.from('fato_rascunho_metas_servicos_consultor')
      .upsert([{ ...payload }], { onConflict: 'empresa_id,colaborador_id,ano,mes' }).select()
    if (error) throw error
    return data?.[0]
  },
  deleteMetasConsultorColab: async (colaboradorId, empresaId, ano) => {
    await _bloquearExclusaoSeAprovada('fato_rascunho_metas_servicos_consultor', 'consultor', { colaborador_id: colaboradorId, empresa_id: empresaId, ano })
    const { error } = await supabase.from('fato_rascunho_metas_servicos_consultor')
      .delete().eq('colaborador_id', colaboradorId).eq('empresa_id', empresaId).eq('ano', ano)
    if (error) throw error
    return { success: true }
  },

  approveMetasConsultorEmpresa: async (empresaId, ano, usuario = null) => {
    const { error } = await supabase.rpc('approve_metas_consultor_empresa', {
      p_empresa_id: empresaId, p_ano: Number(ano), p_usuario_id: usuario?.id || null, p_usuario_nome: usuario?.nome || null,
    })
    if (error) throw error
    await _aprovarZerados({ tabela: 'fato_rascunho_metas_servicos_consultor', empresaId, ano, usuario })

    const { data: rows, error: errFetch } = await supabase.from('fato_rascunho_metas_servicos_consultor')
      // ticket_total e passagens: metas de Ticket Médio da Oficina (Matriz de KPIs) — sem eles a meta
      // publicada ia vazia e o ticket não aparecia na Matriz.
      .select('empresa_id,empresa_nome,ano,mes,colaborador_id,colaborador_nome,departamento_id,departamento_nome,setor_id,setor_nome,box_id,box_nome,cargo_id,cargo_nome,meta_faturamento,meta_pecas,meta_servicos,meta_aprovada,aprovado_em,aprovado_por,aprovado_por_nome,ticket_total,passagens')
      .eq('empresa_id', empresaId).eq('ano', ano).not('meta_aprovada', 'is', null)
    if (errFetch) throw errFetch
    const ctx = await _contextoPublicacao()
    const publicadas = await _publicarSubstituindo({ tipo: 'consultor', empresaId, ano, rows, ctx })
    if (publicadas.length > 0) {
      await _registrarHistorico({ evento: 'APROVOU', tipo: 'consultor', empresaId, empresaNome: publicadas[0].empresa_nome, ano, usuario,
        linhas: publicadas.length, valorTotal: publicadas.reduce((t, r) => t + (Number(r.meta_aprovada) || 0), 0) })
    }
    return { success: true }
  },
  getPendingApprovalsConsultor: async () => {
    const { data, error } = await supabase
      .from('fato_rascunho_metas_servicos_consultor')
      .select('*')
      .gt('meta_faturamento', 0)
      .order('empresa_nome').order('colaborador_nome').order('mes')
    if (error) throw error
    return (data || []).filter(r => {
      const cur = Number(r.meta_faturamento) || 0
      if (cur === 0) return false
      if (r.meta_aprovada === null || r.meta_aprovada === undefined) return true
      return Math.abs(cur - Number(r.meta_aprovada)) > 0.001
    })
  },

  // METAS — FUNILARIA E PINTURA
  getMetasFunilaria: async (empresaId, ano) => {
    let q = supabase.from('fato_rascunho_metas_funilaria_pintura').select('*').eq('ano', ano).order('empresa_nome').order('mes')
    if (empresaId) q = q.eq('empresa_id', empresaId)
    const { data, error } = await q
    if (error) throw error
    return data || []
  },
  // METAS — TERCEIROS
  getMetasTerceiros: async (empresaId, ano) => {
    let q = supabase.from('fato_rascunho_metas_terceiros').select('*').eq('ano', ano).order('empresa_nome').order('mes')
    if (empresaId) q = q.eq('empresa_id', empresaId)
    const { data, error } = await q
    if (error) throw error
    return data || []
  },

  approveMetasTerceirosEmpresa: async (empresaId, ano) => {
    const { data: rows, error: errFetch } = await supabase.from('fato_rascunho_metas_terceiros')
      .select('id,meta_faturamento').eq('empresa_id', empresaId).eq('ano', ano)
    if (errFetch) throw errFetch
    for (const r of (rows || [])) {
      const { error } = await supabase.from('fato_rascunho_metas_terceiros')
        .update({ meta_aprovada: r.meta_faturamento, aprovado_em: new Date().toISOString() }).eq('id', r.id)
      if (error) throw error
    }

    const { data: aprovadas, error: errFetch2 } = await supabase.from('fato_rascunho_metas_terceiros')
      .select('empresa_id,empresa_nome,ano,mes,meta_faturamento,meta_servicos,meta_aprovada')
      .eq('empresa_id', empresaId).eq('ano', ano).not('meta_aprovada', 'is', null)
    if (errFetch2) throw errFetch2
    await _publicarSubstituindo({ tipo: 'terceiros', empresaId, ano, rows: aprovadas, ctx: await _contextoPublicacao() })
    return { success: true }
  },

  approveMetasFunilariaEmpresa: async (empresaId, ano) => {
    const { data: rows, error: errFetch } = await supabase.from('fato_rascunho_metas_funilaria_pintura')
      .select('id,meta_faturamento').eq('empresa_id', empresaId).eq('ano', ano)
    if (errFetch) throw errFetch
    for (const r of (rows || [])) {
      const { error } = await supabase.from('fato_rascunho_metas_funilaria_pintura')
        .update({ meta_aprovada: r.meta_faturamento, aprovado_em: new Date().toISOString() }).eq('id', r.id)
      if (error) throw error
    }

    // fato_rascunho_metas_funilaria_pintura não tem colaborador_id/departamento_id/setor_id/
    // cargo_id (é por empresa+mês só) — Funilaria/Pintura é sempre um Setor do departamento
    // Oficina (cadastro em /departamentos), então fixamos os dois na publicação.
    const { data: aprovadas, error: errFetch2 } = await supabase.from('fato_rascunho_metas_funilaria_pintura')
      .select('empresa_id,empresa_nome,ano,mes,meta_faturamento,meta_pecas,meta_servicos,meta_aprovada')
      .eq('empresa_id', empresaId).eq('ano', ano).not('meta_aprovada', 'is', null)
    if (errFetch2) throw errFetch2
    const comDepartamentoFixo = (aprovadas || []).map(r => ({
      ...r,
      departamento_id: 'd549c5fc-79dd-4346-bfd9-cbef8e902a3f', departamento_nome: 'OFICINA',
      setor_id: '1dc0a6ce-ced3-4084-8eb9-14084821adbe', setor_nome: 'Funilaria/Pintura',
    }))
    await _publicarSubstituindo({ tipo: 'funilaria', empresaId, ano, rows: comDepartamentoFixo, ctx: await _contextoPublicacao() })
    return { success: true }
  },

  // PENDENCIAR — só o administrador: limpa meta_aprovada (as telas de metas voltam a mostrar pendente).
  // O que já foi publicado em fato_metas_publicadas NÃO é apagado: continua valendo no Power BI até um
  // diretor aprovar de novo (aí a linha publicada é atualizada).
  unapproveMetasPecasEmpresa: async (empresaId, ano, usuario = null) => {
    await _pendenciarComHistorico({ tabela: 'fato_rascunho_metas_pecas', tipo: 'pecas', empresaId, ano, usuario })
    return { success: true }
  },
  unapproveMetasMecanicoEmpresa: async (empresaId, ano, usuario = null) => {
    await _pendenciarComHistorico({ tabela: 'fato_rascunho_metas_servicos_mecanico', tipo: 'mecanico', empresaId, ano, usuario })
    return { success: true }
  },
  unapproveMetasConsultorEmpresa: async (empresaId, ano, usuario = null) => {
    await _pendenciarComHistorico({ tabela: 'fato_rascunho_metas_servicos_consultor', tipo: 'consultor', empresaId, ano, usuario })
    return { success: true }
  },
  unapproveMetasFunilariaEmpresa: async (empresaId, ano) => {
    const { error } = await supabase.from('fato_rascunho_metas_funilaria_pintura')
      .update({ meta_aprovada: null, aprovado_em: null })
      .eq('empresa_id', empresaId).eq('ano', ano)
    if (error) throw error
    return { success: true }
  },
  unapproveMetasTerceirosEmpresa: async (empresaId, ano) => {
    const { error } = await supabase.from('fato_rascunho_metas_terceiros')
      .update({ meta_aprovada: null, aprovado_em: null })
      .eq('empresa_id', empresaId).eq('ano', ano)
    if (error) throw error
    return { success: true }
  },

  // TOTAIS CONSOLIDADOS PARA VISÃO GERAL (aprovação)
  getResumoMetasAprovacao: async (ano) => {
    const [pecas, mecanico, consultor, funilaria, terceiros] = await Promise.all([
      supabase.from('fato_rascunho_metas_pecas').select('empresa_id,empresa_nome,setor_nome,colaborador_nome,mes,meta_faturamento,meta_aprovada').eq('ano', ano).gt('meta_faturamento', 0),
      supabase.from('fato_rascunho_metas_servicos_mecanico').select('empresa_id,empresa_nome,setor_nome,colaborador_nome,mes,meta_faturamento,meta_aprovada').eq('ano', ano).gt('meta_faturamento', 0),
      supabase.from('fato_rascunho_metas_servicos_consultor').select('empresa_id,empresa_nome,setor_nome,colaborador_nome,mes,meta_faturamento,meta_aprovada').eq('ano', ano).gt('meta_faturamento', 0),
      supabase.from('fato_rascunho_metas_funilaria_pintura').select('empresa_id,empresa_nome,mes,meta_faturamento,meta_aprovada').eq('ano', ano).gt('meta_faturamento', 0),
      supabase.from('fato_rascunho_metas_terceiros').select('empresa_id,empresa_nome,mes,meta_faturamento,meta_aprovada').eq('ano', ano).gt('meta_faturamento', 0),
    ])
    return {
      pecas:     pecas.data     || [],
      mecanico:  mecanico.data  || [],
      consultor: consultor.data || [],
      funilaria: funilaria.data || [],
      terceiros: terceiros.data || [],
    }
  },

  getUltimaPublicacao: async (ano) => {
    const { data, error } = await supabase.from('fato_metas_publicadas')
      .select('publicado_em').eq('ano', ano).order('publicado_em', { ascending: false }).limit(1)
    if (error) return null
    return data?.[0]?.publicado_em || null
  },

  // Peso de cada dia (dias_uteis: 1, sábado 0,5, domingo/feriado 0) de várias empresas num intervalo —
  // BI Possibilidades proporcionaliza a meta mensal de cada empresa pelo calendário dela. Paginado:
  // 6 empresas × 1 ano já passam do limite de 1000 linhas por consulta do Supabase.
  getCalendarioPeriodo: async ({ dataInicio, dataFim, empresaIds }) => {
    const PAGE = 1000
    const todas = []
    for (let de = 0; ; de += PAGE) {
      let q = supabase.from('fato_calendario')
        .select('empresa_id, data, ano, mes, dias_uteis')
        .gte('data', dataInicio).lte('data', dataFim)
        .order('data', { ascending: true })
        .range(de, de + PAGE - 1)
      if (empresaIds?.length) q = q.in('empresa_id', empresaIds)
      const { data, error } = await q
      if (error) throw error
      todas.push(...(data || []))
      if (!data || data.length < PAGE) break
    }
    return todas
  },

  getTotalGrupoPublicado: async (ano) => {
    const { data, error } = await supabase.from('fato_metas_publicadas')
      .select('empresa_id,empresa_nome,ano,mes,tipo,colaborador_id,colaborador_nome,departamento_id,departamento_nome,setor_id,setor_nome,cargo_id,cargo_nome,meta_faturamento,meta_pecas,meta_servicos,passagens,publicado_em')
      .eq('ano', ano)
      .order('empresa_nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  // Troca o colaborador de um lançamento (Mecânico / Consultor / Peças) mantendo os valores — mesmo já
  // aprovado/publicado. As linhas passam pro novo colaborador e voltam a pendente (aprovação limpa); o que
  // estava publicado do colaborador antigo é removido do Power BI. Bloqueia se o novo já tem lançamento
  // na empresa/ano, ou (Mecânico) se foi admitido depois de meses que já têm valor.
  trocarColaboradorMeta: async ({ tipo, empresaId, ano, antigoId, novo, usuario = null }) => {
    const tabela = _TABELA_META[tipo]
    if (!tabela) throw new Error('Tipo de meta inválido.')
    if (!novo?.id || novo.id === antigoId) throw new Error('Selecione outro colaborador.')
    const anoN = Number(ano)
    const { count, error: eDup } = await supabase.from(tabela).select('id', { count: 'exact', head: true })
      .eq('empresa_id', empresaId).eq('ano', anoN).eq('colaborador_id', novo.id)
    if (eDup) throw eDup
    if ((count || 0) > 0) throw new Error(`${novo.nome} já tem lançamento nesta empresa em ${anoN}. Escolha outro colaborador.`)
    const { data: rows, error: e1 } = await supabase.from(tabela)
      .select('id,mes,empresa_nome,meta_faturamento,meta_aprovada')
      .eq('empresa_id', empresaId).eq('ano', anoN).eq('colaborador_id', antigoId)
    if (e1) throw e1
    if (!rows?.length) throw new Error('Nenhum lançamento encontrado para o colaborador atual.')
    if (tipo === 'mecanico' && novo.data_admissao) {
      const [aa, am] = String(novo.data_admissao).slice(0, 10).split('-').map(Number)
      const antes = rows.filter(r => Number(r.meta_faturamento) > 0 && (aa > anoN || (aa === anoN && Number(r.mes) < am)))
      if (antes.length) throw new Error(`${novo.nome} foi admitido(a) em ${String(novo.data_admissao).slice(0, 10).split('-').reverse().join('/')} e há valores lançados em meses anteriores. Zere esses meses antes de trocar.`)
    }
    const upd = { colaborador_id: novo.id, colaborador_nome: novo.nome, meta_aprovada: null, aprovado_em: null, aprovado_por: null, aprovado_por_nome: null }
    if (novo.cargo_id) { upd.cargo_id = novo.cargo_id; upd.cargo_nome = novo.cargo_nome || null }
    if (tipo === 'mecanico' && novo.box_id) { upd.box_id = novo.box_id; upd.box_nome = novo.box_nome || null }
    const { error: eUp } = await supabase.from(tabela).update(upd).in('id', rows.map(r => r.id))
    if (eUp) throw eUp
    const { error: eDel } = await supabase.from('fato_metas_publicadas').delete()
      .eq('tipo', tipo).eq('empresa_id', empresaId).eq('ano', anoN).eq('colaborador_id', antigoId)
    if (eDel) throw eDel
    try {
      await _registrarHistorico({ evento: 'TROCOU_COLABORADOR', tipo, empresaId, empresaNome: rows[0].empresa_nome, ano: anoN, usuario,
        linhas: rows.length, valorTotal: rows.reduce((t, r) => t + (Number(r.meta_aprovada) || 0), 0) })
    } catch { /* histórico é complementar */ }
    return { success: true, linhas: rows.length }
  },

  // Exclusão total de um colaborador (rascunho + publicado) — mesmo aprovado. Só administrador (a tela já restringe).
  excluirColaboradorMetaForcado: async ({ tipo, empresaId, ano, colaboradorId, usuario = null }) => {
    const tabela = _TABELA_META[tipo]
    if (!tabela) throw new Error('Tipo de meta inválido.')
    const anoN = Number(ano)
    const { data: rows, error: e1 } = await supabase.from(tabela).select('empresa_nome,meta_aprovada')
      .eq('empresa_id', empresaId).eq('ano', anoN).eq('colaborador_id', colaboradorId)
    if (e1) throw e1
    const { error: eDel } = await supabase.from(tabela).delete()
      .eq('empresa_id', empresaId).eq('ano', anoN).eq('colaborador_id', colaboradorId)
    if (eDel) throw eDel
    const { error: eDelPub } = await supabase.from('fato_metas_publicadas').delete()
      .eq('tipo', tipo).eq('empresa_id', empresaId).eq('ano', anoN).eq('colaborador_id', colaboradorId)
    if (eDelPub) throw eDelPub
    if (rows?.length) {
      try {
        await _registrarHistorico({ evento: 'EXCLUIU_COLABORADOR', tipo, empresaId, empresaNome: rows[0].empresa_nome, ano: anoN, usuario,
          linhas: rows.length, valorTotal: rows.reduce((t, r) => t + (Number(r.meta_aprovada) || 0), 0) })
      } catch { /* histórico é complementar */ }
    }
    return { success: true, linhas: rows?.length || 0 }
  },

  getPendingCountTotal: async (ano) => {
    const tables = [
      'fato_rascunho_metas_pecas',
      'fato_rascunho_metas_servicos_mecanico',
      'fato_rascunho_metas_servicos_consultor',
      'fato_rascunho_metas_funilaria_pintura',
      'fato_rascunho_metas_terceiros',
    ]
    const results = await Promise.all(tables.map(t =>
      supabase.from(t).select('meta_faturamento,meta_aprovada').eq('ano', ano).gt('meta_faturamento', 0)
    ))
    let pending = 0
    results.forEach(({ data }) => {
      ;(data || []).forEach(r => {
        const cur = Number(r.meta_faturamento) || 0
        const apr = r.meta_aprovada === null || r.meta_aprovada === undefined ? null : Number(r.meta_aprovada)
        if (cur > 0 && (apr === null || Math.abs(cur - apr) > 0.001)) pending++
      })
    })
    return pending
  },

  getDiasUteisPorMes: async (empresaId, ano) => {
    const { data, error } = await supabase
      .from('fato_calendario')
      .select('mes, dias_uteis')
      .eq('empresa_id', empresaId)
      .eq('ano', ano)
    if (error) throw error
    const result = {}
    for (let m = 1; m <= 12; m++) result[m] = 0
    ;(data || []).forEach(r => { result[r.mes] = (result[r.mes] || 0) + Number(r.dias_uteis || 0) })
    return result
  },

  // CALENDÁRIO OPERACIONAL
  getCalendario: async (empresaId, ano) => {
    let query = supabase
      .from('fato_calendario')
      .select('*')
      .order('data', { ascending: true })
    if (empresaId) query = query.eq('empresa_id', empresaId)
    if (ano)       query = query.eq('ano', ano)
    const { data, error } = await query
    if (error) throw error
    return data || []
  },

  // CAMPANHA PÓS-VENDA (BI — Campanha Pós-Venda)
  // Realizado por dia × empresa × pessoa, gravado pelo sync do backend (fato_campanha_diario).
  // Um mês inteiro das 4 empresas cabe em poucas centenas de linhas.
  getCampanhaDiario: async (ano, mes) => {
    const { data, error } = await supabase
      .from('fato_campanha_diario')
      .select('data, empresa, tipo, pessoa_nome, pessoa_codigo, serv_valor, pecas_valor, pecas_margem, os_codigos, horas_aplicadas, horas_vendidas, horas_disponiveis, atualizado_em')
      .eq('ano', ano)
      .eq('mes', mes)
    if (error) throw error
    return data || []
  },

  // Metas APROVADAS do mês (Gestão de Aprovação de Metas → fato_metas_publicadas) de consultores
  // e mecânicos + margem de peças e ticket médio aprovados no planejamento do consultor (só existem no rascunho;
  // vale apenas a linha hoje aprovada: meta_aprovada = meta_faturamento).
  getCampanhaMetasAprovadas: async (ano, mes) => {
    const [pub, rasc] = await Promise.all([
      supabase.from('fato_metas_publicadas')
        .select('empresa_id, empresa_nome, tipo, colaborador_id, colaborador_nome, setor_nome, meta_faturamento, meta_pecas, meta_servicos, aprovado_em, aprovado_por_nome')
        .eq('ano', ano).eq('mes', mes).in('tipo', ['consultor', 'mecanico']),
      supabase.from('fato_rascunho_metas_servicos_consultor')
        .select('empresa_id, colaborador_nome, setor_nome, percentual, meta_faturamento, meta_aprovada, margem_pecas_pct, ticket_total, ticket_pecas, ticket_servicos')
        .eq('ano', ano).eq('mes', mes),
    ])
    if (pub.error) throw pub.error
    if (rasc.error) throw rasc.error
    return { publicadas: pub.data || [], rascunhoConsultor: rasc.data || [] }
  },

  // Blocos 1 (Corporativo) e 2 (Departamental) da Matriz de KPIs, gravados pelo sync da Matriz
  // (planilha de KPIs do SharePoint → kpi_cache_planilhas). Vazio enquanto o sync não preencher.
  getKpiCachePlanilhas: async (chaves) => {
    const { data, error } = await supabase
      .from('kpi_cache_planilhas')
      .select('chave, dados, atualizado_em')
      .in('chave', chaves)
    if (error) throw error
    return Object.fromEntries((data || []).map((r) => [r.chave, r]))
  },

  // Regras de UMA empresa em UM mês/ano (unidade: CG, DOU, TL, CS, TRUCKS). Cada mês é independente:
  // só vale o que foi salvo para aquele mês — não herda meses anteriores (antes herdava, e zerar/salvar
  // um mês afetava os seguintes). Sem gravação da empresa no mês, usa a GERAL do mesmo mês (gravações
  // antigas, de antes da separação por empresa); sem nenhuma, null (padrão do sistema). Para trazer
  // valores de outro mês, a aba Regras tem "Copiar do mês anterior".
  getCampanhaRegras: async (ano, mes, unidade, campanhaId = null) => {
    const doMes = async (u) => {
      const { data, error } = await daCampanha(supabase
        .from(tabelaCampanha('regras', campanhaId))
        .select('ano, mes, unidade, dados, atualizado_em, atualizado_por'), campanhaId)
        .eq('unidade', u)
        .eq('ano', ano)
        .eq('mes', mes)
        .maybeSingle()
      if (error) throw error
      return data || null
    }
    return (await doMes(unidade)) || (campanhaId ? null : await doMes('GERAL'))
  },

  // Regras de TODAS as empresas em um mês (uma linha por empresa) — para os vínculos por quadro
  // ("Vale também para"): a empresa vinculada lê o quadro da empresa de origem.
  getCampanhaRegrasMes: async (ano, mes, campanhaId = null) => {
    const { data, error } = await daCampanha(supabase
      .from(tabelaCampanha('regras', campanhaId))
      .select('unidade, dados'), campanhaId)
      .eq('ano', ano)
      .eq('mes', mes)
    if (error) throw error
    return data || []
  },

  salvarCampanhaRegras: async (ano, mes, unidade, dados, usuarioEmail = null, campanhaId = null) => {
    const { error } = await supabase
      .from(tabelaCampanha('regras', campanhaId))
      .upsert({ ...(campanhaId ? { campanha_id: campanhaId } : {}), ano, mes, unidade, dados, atualizado_em: new Date().toISOString(), atualizado_por: usuarioEmail },
        { onConflict: `${campanhaId ? 'campanha_id,' : ''}ano,mes,unidade` })
    if (error) throw error
  },

  // Fechamento do mês da Campanha (por empresa): linha de fato_campanha_fechamento com periodo 'MES'.
  // status 'fechado' = valores congelados (dados = foto); 'reaberto' = histórico do último fechamento.
  getCampanhaFechamento: async (ano, mes, unidade, campanhaId = null) => {
    const { data, error } = await daCampanha(supabase
      .from(tabelaCampanha('fechamento', campanhaId))
      .select('ano, mes, unidade, status, dados, fechado_em, fechado_por, reaberto_em, reaberto_por'), campanhaId)
      .eq('ano', ano).eq('mes', mes).eq('unidade', unidade).eq('periodo', 'MES')
      .maybeSingle()
    if (error) throw error
    return data || null
  },

  // Meses conferidos (fechados) da campanha, sem os valores: [{ ano, mes, unidade }].
  getCampanhaMesesFechados: async (campanhaId = null) => {
    const { data, error } = await daCampanha(supabase
      .from(tabelaCampanha('fechamento', campanhaId)).select('ano, mes, unidade'), campanhaId)
      .eq('periodo', 'MES').eq('status', 'fechado')
    if (error) throw error
    return data || []
  },

  fecharCampanhaMes: async (ano, mes, unidade, dados, usuarioEmail = null, campanhaId = null) => {
    const { error } = await supabase
      .from(tabelaCampanha('fechamento', campanhaId))
      .upsert({ ...(campanhaId ? { campanha_id: campanhaId } : {}), ano, mes, unidade, periodo: 'MES', status: 'fechado', dados, fechado_em: new Date().toISOString(),
        fechado_por: usuarioEmail, reaberto_em: null, reaberto_por: null }, { onConflict: `${campanhaId ? 'campanha_id,' : ''}ano,mes,unidade,periodo` })
    if (error) throw error
  },

  // Modelo por Categoria: Conferido por PERÍODO e empresa, na mesma tabela, com periodo = 'CAT:<id do período>'
  // (mes = último mês dele). Conferidos da campanha, sem os valores: [{ unidade, periodoId }].
  getCampanhaPeriodosConferidos: async (campanhaId) => {
    const { data, error } = await supabase.from('campanha_pv_fechamento').select('unidade, periodo')
      .eq('campanha_id', campanhaId).like('periodo', 'CAT:%').eq('status', 'fechado')
    if (error) throw error
    return (data || []).map((x) => ({ unidade: x.unidade, periodoId: x.periodo.slice(4) }))
  },
  // Fotos (valores congelados) de um período: { [unidade]: { dados, fechado_em, fechado_por } }.
  getCampanhaPeriodoFotos: async (campanhaId, periodoId) => {
    const { data, error } = await supabase.from('campanha_pv_fechamento').select('unidade, dados, fechado_em, fechado_por')
      .eq('campanha_id', campanhaId).eq('periodo', `CAT:${periodoId}`).eq('status', 'fechado')
    if (error) throw error
    return Object.fromEntries((data || []).map((x) => [x.unidade, x]))
  },
  conferirCampanhaPeriodo: async (campanhaId, { id, ano, meses }, unidade, dados, usuarioEmail = null) => {
    const { error } = await supabase.from('campanha_pv_fechamento')
      .upsert({ campanha_id: campanhaId, ano, mes: meses[meses.length - 1], unidade, periodo: `CAT:${id}`, status: 'fechado', dados,
        fechado_em: new Date().toISOString(), fechado_por: usuarioEmail, reaberto_em: null, reaberto_por: null }, { onConflict: 'campanha_id,ano,mes,unidade,periodo' })
    if (error) throw error
  },
  reabrirCampanhaPeriodo: async (campanhaId, periodoId, unidade, usuarioEmail = null) => {
    const { data, error } = await supabase.from('campanha_pv_fechamento')
      .update({ status: 'reaberto', reaberto_em: new Date().toISOString(), reaberto_por: usuarioEmail })
      .eq('campanha_id', campanhaId).eq('periodo', `CAT:${periodoId}`).eq('unidade', unidade).select('unidade')
    if (error) throw error
    if (!data?.length) throw new Error('período não encontrado ou sem permissão.')
  },

  reabrirCampanhaMes: async (ano, mes, unidade, usuarioEmail = null, campanhaId = null) => {
    const { error } = await daCampanha(supabase
      .from(tabelaCampanha('fechamento', campanhaId))
      .update({ status: 'reaberto', reaberto_em: new Date().toISOString(), reaberto_por: usuarioEmail }), campanhaId)
      .eq('ano', ano).eq('mes', mes).eq('unidade', unidade).eq('periodo', 'MES')
    if (error) throw error
  },

  // Campanhas de Pós-Vendas (campanha_pv): tabela inicial de /bi/campanha. A principal primeiro.
  getCampanhasPv: async () => {
    const { data, error } = await supabase.from('campanha_pv').select('*')
      .order('principal', { ascending: false }).order('vigencia_inicio', { ascending: false }).order('nome')
    if (error) throw error
    return (data || []).map((c) => ({ ...c, nome: c.nome.toUpperCase() })) // nome sempre em maiúsculas (pedido de 28/12/2026)
  },
  salvarCampanhaPv: async (id, dados, usuarioEmail = null) => {
    const { data, error } = await (id
      ? supabase.from('campanha_pv').update({ ...dados, atualizado_em: new Date().toISOString(), atualizado_por: usuarioEmail }).eq('id', id)
      : supabase.from('campanha_pv').insert({ ...dados, criado_por: usuarioEmail, atualizado_por: usuarioEmail })
    ).select().single()
    if (error) throw error
    return data
  },
  excluirCampanhaPv: async (id) => {
    const { data, error } = await supabase.from('campanha_pv').delete().eq('id', id).select('id')
    if (error) throw error
    if (!data?.length) throw new Error('sem permissão para excluir esta campanha.')
  },
  // Modelo por Categoria: regras da campanha (cargos + empresas + indicador + % e R$ de cada categoria).
  getCampanhaCategoriaRegras: async (campanhaId) => {
    const { data, error } = await supabase.from('campanha_pv_categoria_regras').select('*').eq('campanha_id', campanhaId).order('criado_em')
    if (error) throw error
    return data || []
  },
  salvarCampanhaCategoriaRegra: async (id, campanhaId, dados, usuarioEmail = null) => {
    const { data, error } = await (id
      ? supabase.from('campanha_pv_categoria_regras').update({ ...dados, atualizado_em: new Date().toISOString(), atualizado_por: usuarioEmail }).eq('id', id)
      : supabase.from('campanha_pv_categoria_regras').insert({ ...dados, campanha_id: campanhaId, criado_por: usuarioEmail, atualizado_por: usuarioEmail })
    ).select('id')
    if (error) throw error
    if (!data?.length) throw new Error('sem permissão para alterar esta regra.')
    return data[0]
  },
  excluirCampanhaCategoriaRegra: async (id) => {
    const { data, error } = await supabase.from('campanha_pv_categoria_regras').delete().eq('id', id).select('id')
    if (error) throw error
    if (!data?.length) throw new Error('sem permissão para excluir esta regra.')
  },
  // Regras copiadas ao criar a campanha: linhas = [{ ano, mes, unidade, dados }].
  salvarCampanhaPvRegrasLote: async (campanhaId, linhas, usuarioEmail = null) => {
    const { error } = await supabase.from('campanha_pv_regras')
      .insert(linhas.map((l) => ({ ...l, campanha_id: campanhaId, atualizado_por: usuarioEmail })))
    if (error) throw error
  },

  // Resumo de dias úteis de TODAS as empresas de uma vez. Só busca o último dia de cada mês
  // (onde dias_total_mes já está acumulado): 12 linhas por empresa em vez de 365 — o
  // PostgREST corta em 1000 linhas, e com 3+ empresas o ano inteiro passava disso e as
  // últimas empresas geradas simplesmente não apareciam.
  getResumoDiasUteisPorEmpresa: async (ano) => {
    const ultimosDias = Array.from({ length: 12 }, (_, i) => {
      const d = new Date(ano, i + 1, 0)
      return `${ano}-${String(i + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    })
    const { data, error } = await supabase
      .from('fato_calendario')
      .select('empresa_id, mes, dias_total_mes')
      .eq('ano', ano)
      .in('data', ultimosDias)
    if (error) throw error
    return data || []
  },

  gerarCalendarioAnual: async (empresaId, ano) => {
    const { data, error } = await supabase.rpc('gerar_calendario_anual', {
      p_empresa_id: empresaId,
      p_ano:        ano,
    })
    if (error) throw error
    return data
  },

  limparCalendarioAno: async (empresaId, ano) => {
    const { error } = await supabase
      .from('fato_calendario')
      .delete()
      .eq('empresa_id', empresaId)
      .eq('ano', ano)
    if (error) throw error
    return { success: true }
  },

  sendResetPasswordEmail: async (email, redirectTo) => {
    try {
      const opts = redirectTo ? { redirectTo } : undefined
      const { data, error } = await supabase.auth.resetPasswordForEmail(email, opts)
      if (error) throw error
      return data
    } catch (err) {
      throw err
    }
  },

  // ══════════════════════════════════════════
  // ══════════════════════════════════════════
  // GARANTIAS DAF — TABELA PRINCIPAL
  // ══════════════════════════════════════════

  // Busca paginada — retorna TODOS os registros independente do max_rows do servidor
  getAllGarantiasParaImport: async (filtros = {}) => {
    if (filtros.empresa_ids !== undefined && filtros.empresa_ids.length === 0) return []
    const PAGE = 1000
    const all  = []
    let from   = 0
    while (true) {
      let q = supabase
        .from('gar_garantias')
        .select('id, numero_os, tipo_garantia_descricao, tipo_os_sigla, empresa_nome')
        .range(from, from + PAGE - 1)
      if (filtros.empresa_ids?.length) q = q.in('empresa_id', filtros.empresa_ids)
      const { data, error } = await q
      if (error) throw error
      all.push(...(data || []))
      if (!data || data.length < PAGE) break
      from += PAGE
    }
    return all
  },

  // Regras do sistema — Garantias DAF (registro único, id=1). dias_digitacao controla os cards
  // A Digitar/Digitação Atrasada, o corte em Aguardando Aprovação DAF e o alerta de OS na
  // oficina sem movimentação.
  getConfiguracoesGarantias: async () => {
    const { data, error } = await supabase
      .from('gar_configuracoes')
      .select('*')
      .eq('id', 1)
      .single()
    if (error) throw error
    return data
  },

  // Justificativa de atraso (Com Garantista, 17/12/2026) — gar_situacoes_atraso + gar_justificativas (histórico)
  getSituacoesAtraso: async () => {
    const { data, error } = await supabase.from('gar_situacoes_atraso').select('*').order('ordem').order('nome')
    if (error) throw error
    return data || []
  },
  saveSituacaoAtraso: async (item) => {
    const dados = { nome: item.nome.trim(), ativo: item.ativo !== false, ordem: Number(item.ordem) || 0 }
    const q = item.id
      ? supabase.from('gar_situacoes_atraso').update(dados).eq('id', item.id)
      : supabase.from('gar_situacoes_atraso').insert(dados)
    const { error } = await q
    if (error) throw error
  },
  deleteSituacaoAtraso: async (id) => {
    const { error } = await supabase.from('gar_situacoes_atraso').delete().eq('id', id)
    if (error) throw error
  },
  // Última justificativa de cada garantia (Map garantia_id → registro), em lotes de 200 ids
  getUltimasJustificativas: async (ids) => {
    const mapa = new Map()
    const lista = [...new Set((ids || []).filter(Boolean))]
    for (let i = 0; i < lista.length; i += 200) {
      const { data, error } = await supabase.from('gar_justificativas').select('*')
        .in('garantia_id', lista.slice(i, i + 200)).order('criado_em', { ascending: false })
      if (error) throw error
      for (const j of data || []) if (!mapa.has(j.garantia_id)) mapa.set(j.garantia_id, j)
    }
    return mapa
  },
  getJustificativasGarantia: async (garantiaId) => {
    const { data, error } = await supabase.from('gar_justificativas').select('*')
      .eq('garantia_id', garantiaId).order('criado_em', { ascending: false })
    if (error) throw error
    return data || []
  },
  createJustificativa: async (j, userEmail) => {
    const { data, error } = await supabase.from('gar_justificativas')
      .insert({ ...j, criado_por: userEmail || null }).select().single()
    if (error) throw error
    return data
  },

  updateConfiguracoesGarantias: async (campos, userEmail) => {
    const { data, error } = await supabase
      .from('gar_configuracoes')
      .update({ ...campos, atualizado_por: userEmail, atualizado_em: new Date().toISOString() })
      .eq('id', 1)
      .select()
      .single()
    if (error) throw error
    return data
  },

  // Regras do sistema por mês (gar_regras_mes) — sem ano = todos os meses cadastrados.
  // NULL no mês = vale a regra geral (gar_configuracoes).
  getRegrasGarantiasMes: async (ano) => {
    let q = supabase.from('gar_regras_mes').select('*')
    if (ano) q = q.eq('ano', ano)
    const { data, error } = await q.order('ano').order('mes')
    if (error) throw error
    return data || []
  },

  // linhas: [{ mes, ...só os campos da aba }] — o upsert altera só as colunas enviadas
  saveRegrasGarantiasMes: async (ano, linhas, userEmail) => {
    const agora = new Date().toISOString()
    const { error } = await supabase
      .from('gar_regras_mes')
      .upsert(linhas.map(l => ({ ano, ...l, atualizado_em: agora, atualizado_por: userEmail })), { onConflict: 'ano,mes' })
    if (error) throw error
  },

  // Metas dos indicadores do SETOR GARANTIA (Matriz de KPIs), por empresa: geral (ano 0, mes 0) e por mês.
  getGarantiaMetas: async (empresa) => {
    let q = supabase.from('gar_metas_indicadores').select('empresa, ano, mes, indicador, meta')
    if (empresa) q = q.eq('empresa', empresa)
    const { data, error } = await q
    if (error) throw error
    return data || []
  },

  // linhas: [{ empresa, ano, mes, indicador, meta }] — meta null/'' apaga a linha (volta a valer a geral / sem meta)
  saveGarantiaMetas: async (linhas, userEmail) => {
    const agora = new Date().toISOString()
    const gravar = linhas.filter(l => l.meta != null && l.meta !== '')
      .map(l => ({ ...l, meta: Number(l.meta), atualizado_em: agora, atualizado_por: userEmail }))
    const apagar = linhas.filter(l => l.meta == null || l.meta === '')
    if (gravar.length) {
      const { error } = await supabase.from('gar_metas_indicadores').upsert(gravar, { onConflict: 'empresa,ano,mes,indicador' })
      if (error) throw error
    }
    for (const l of apagar) {
      const { error } = await supabase.from('gar_metas_indicadores').delete()
        .eq('empresa', l.empresa).eq('ano', l.ano).eq('mes', l.mes).eq('indicador', l.indicador)
      if (error) throw error
    }
  },

  // Meta do indicador "Tempo de garantia em aberto" (gar_metas_tempo_aberto): mes 1..12 = mês, mes 0 = anual
  getGarMetasTempoAno: async (ano) => {
    const { data, error } = await supabase.from('gar_metas_tempo_aberto').select('*').eq('ano', ano).order('mes')
    if (error) throw error
    return data || []
  },
  saveGarMetasTempoAno: async (ano, linhas, userEmail) => {
    const agora = new Date().toISOString()
    const { error } = await supabase
      .from('gar_metas_tempo_aberto')
      .upsert(linhas.map(l => ({ ano, ...l, atualizado_em: agora, atualizado_por: userEmail })), { onConflict: 'ano,mes' })
    if (error) throw error
  },

  // Meta do indicador "Recusas de garantia" (gar_metas_recusas_pct, % máximo): mes 1..12 = mês, mes 0 = anual (25/11/2026)
  getGarMetasRecusasAno: async (ano) => {
    const { data, error } = await supabase.from('gar_metas_recusas_pct').select('*').eq('ano', ano).order('mes')
    if (error) throw error
    return data || []
  },
  saveGarMetasRecusasAno: async (ano, linhas, userEmail) => {
    const agora = new Date().toISOString()
    const { error } = await supabase
      .from('gar_metas_recusas_pct')
      .upsert(linhas.map(l => ({ ano, ...l, atualizado_em: agora, atualizado_por: userEmail })), { onConflict: 'ano,mes' })
    if (error) throw error
  },

  getGarantias: async (filtros = {}) => {
    // Non-admin with no empresa permissions → nothing to show (prevent full-table leak)
    if (filtros.empresa_ids !== undefined && filtros.empresa_ids.length === 0) return []
    // Lê em páginas de 1.000 (o banco devolve no máximo 1.000 linhas por consulta) — antes de 11/12/2026 as
    // garantias mais antigas ficavam de fora (ex.: título da O.S. 471 aparecia como sem vínculo).
    const montar = () => {
    let q = supabase
      .from('gar_garantias')
      .select('*')
      .order('data_abertura_os', { ascending: false })
      .order('id', { ascending: true })
    if (filtros.status_codigo)        q = q.eq('status_codigo', filtros.status_codigo)
    if (filtros.status_neq)           q = q.neq('status_codigo', filtros.status_neq)
    if (filtros.status_in)            q = q.in('status_codigo', filtros.status_in)
    if (filtros.status_not_in)        q = q.not('status_codigo', 'in', `(${filtros.status_not_in.join(',')})`)
    if (filtros.consultor_id)         q = q.eq('consultor_id', filtros.consultor_id)
    if (filtros.empresa_id)           q = q.eq('empresa_id', filtros.empresa_id)
    if (filtros.empresa_ids?.length)  q = q.in('empresa_id', filtros.empresa_ids)
    if (filtros.chassi)               q = q.ilike('chassi', `%${filtros.chassi}%`)
    if (filtros.cliente)              q = q.ilike('cliente', `%${filtros.cliente}%`)
    if (filtros.numero_nf)            q = q.ilike('numero_nf', `%${filtros.numero_nf}%`)
    if (filtros.numero_os)            q = q.eq('numero_os', filtros.numero_os.trim())
    if (filtros.data_inicio)          q = q.gte('data_abertura_os', filtros.data_inicio)
    if (filtros.data_fim)             q = q.lte('data_abertura_os', filtros.data_fim)
    if (filtros.data_fechamento_inicio) q = q.gte('data_fechamento_os', filtros.data_fechamento_inicio)
    if (filtros.data_fechamento_fim)    q = q.lte('data_fechamento_os', filtros.data_fechamento_fim)
    if (filtros.sem_fechamento)       q = q.is('data_fechamento_os', null)
    return q
    }
    const PAGE = 1000
    const todas = []
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await montar().range(from, from + PAGE - 1)
      if (error) throw error
      todas.push(...(data || []))
      if (!data || data.length < PAGE) break
    }
    return todas
  },

  getGarantiaById: async (id) => {
    const { data, error } = await supabase
      .from('gar_garantias')
      .select('*')
      .eq('id', id)
      .single()
    if (error) throw error
    return data
  },

  createGarantia: async (payload, userEmail) => {
    const agora = new Date().toISOString()
    const { data, error } = await supabase
      .from('gar_garantias')
      .insert([{ ...payload, criado_por: userEmail, atualizado_por: userEmail, criado_em: agora, atualizado_em: agora }])
      .select()
    if (error) throw error
    const nova = data?.[0]
    if (nova) {
      await supabase.from('gar_garantias_log').insert([{
        garantia_id: nova.id, campo: 'status_codigo',
        valor_antes: null, valor_depois: nova.status_codigo,
        alterado_por: userEmail, alterado_em: agora,
      }])
    }
    return nova
  },

  updateGarantia: async (id, payload, userEmail, statusAnterior, wAnteriores = null) => {
    const agora = new Date().toISOString()
    const { data, error } = await supabase
      .from('gar_garantias')
      .update({ ...payload, atualizado_por: userEmail, atualizado_em: agora })
      .eq('id', id)
      .select()
    if (error) throw error
    const atualizado = data?.[0]

    const logs = []

    if (atualizado && payload.status_codigo && payload.status_codigo !== statusAnterior) {
      logs.push({
        garantia_id: id, campo: 'status_codigo',
        valor_antes: statusAnterior, valor_depois: payload.status_codigo,
        alterado_por: userEmail, alterado_em: agora,
      })
    }

    if (payload.status_codigo === 'W' && wAnteriores) {
      const CAMPOS_W = [
        { key: 'nf_peca_numero', label: 'Nº NF Envio Peça/Inf.' },
        { key: 'nf_peca_data',   label: 'Data NF Peça/Inf.' },
        { key: 'observacoes',    label: 'Informações (W)' },
      ]
      // Loga todos os campos W que possuem valor, mostrando antes→depois quando mudou
      for (const { key, label } of CAMPOS_W) {
        const antes = wAnteriores[key] || ''
        const depois = payload[key] || ''
        if (depois) {
          logs.push({
            garantia_id: id, campo: label,
            valor_antes: antes !== depois ? (antes || null) : null,
            valor_depois: depois,
            alterado_por: userEmail, alterado_em: agora,
          })
        }
      }
    }

    if (logs.length > 0) await supabase.from('gar_garantias_log').insert(logs)
    return atualizado
  },

  deleteGarantia: async (id) => {
    const { data, error } = await supabase.from('gar_garantias').delete().eq('id', id).select('id')
    if (error) throw error
    if (!data || data.length === 0) throw new Error(`Registro ${id} não foi removido (0 linhas afetadas — verifique as políticas de RLS em gar_garantias no Supabase)`)
    return { success: true }
  },

  // Dia (local) em que cada garantia entrou por último no status informado — Map id → 'aaaa-mm-dd'
  getDatasStatusGarantias: async (ids, status) => {
    const out = new Map()
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await supabase.from('gar_garantias_log')
        .select('garantia_id, alterado_em').eq('campo', 'status_codigo').eq('valor_depois', status).in('garantia_id', ids.slice(i, i + 200))
      if (error) throw error
      for (const r of data || []) {
        const dia = new Date(r.alterado_em).toLocaleDateString('sv')
        if (!out.has(r.garantia_id) || dia > out.get(r.garantia_id)) out.set(r.garantia_id, dia)
      }
    }
    return out
  },

  getGarantiaLog: async (garantiaId) => {
    const { data, error } = await supabase
      .from('gar_garantias_log')
      .select('*')
      .eq('garantia_id', garantiaId)
      .order('alterado_em', { ascending: false })
    if (error) throw error
    return data || []
  },

  // ══════════════════════════════════════════
  // TÍTULOS A RECEBER — OBSERVAÇÕES EDITÁVEIS (RFN003 não tem campo editável)
  // ══════════════════════════════════════════

  getTitulosObservacoes: async () => {
    const { data, error } = await supabase
      .from('gar_titulos_observacoes')
      .select('*')
      .order('criado_em', { ascending: false })
    if (error) throw error
    return data || []
  },

  createTituloObservacao: async (nroTitulo, observacao, userEmail) => {
    const { data, error } = await supabase
      .from('gar_titulos_observacoes')
      .insert([{ nro_titulo: nroTitulo, observacao, atualizado_por: userEmail, atualizado_em: new Date().toISOString() }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateTituloObservacao: async (id, observacao, userEmail) => {
    const { data, error } = await supabase
      .from('gar_titulos_observacoes')
      .update({ observacao, atualizado_por: userEmail, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteTituloObservacao: async (id) => {
    const { error } = await supabase.from('gar_titulos_observacoes').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ══════════════════════════════════════════
  // GARANTIAS — RESPOSTA CONCESSIONÁRIA (histórico, abaixo de Resposta SHC)
  // ══════════════════════════════════════════

  getRespostasConcessionaria: async (garantiaId) => {
    const { data, error } = await supabase
      .from('gar_garantias_respostas')
      .select('*')
      .eq('garantia_id', garantiaId)
      .order('criado_em', { ascending: false })
    if (error) throw error
    return data || []
  },

  createRespostaConcessionaria: async (garantiaId, observacao, userEmail) => {
    const { data, error } = await supabase
      .from('gar_garantias_respostas')
      .insert([{ garantia_id: garantiaId, observacao, atualizado_por: userEmail, atualizado_em: new Date().toISOString() }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateRespostaConcessionaria: async (id, observacao, userEmail) => {
    const { data, error } = await supabase
      .from('gar_garantias_respostas')
      .update({ observacao, atualizado_por: userEmail, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteRespostaConcessionaria: async (id) => {
    const { error } = await supabase.from('gar_garantias_respostas').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ══════════════════════════════════════════
  // AUDITORIA DE O.S.
  // ══════════════════════════════════════════


  // ── Situações ──
  getAuditoriaSituacoes: async () => {
    const { data, error } = await supabase.from('aud_situacoes').select('*').order('nome')
    if (error) throw error
    return data || []
  },
  createAuditoriaSituacao: async ({ nome, cor, ativo }) => {
    const { data, error } = await supabase.from('aud_situacoes').insert([{ nome, cor, ativo }]).select()
    if (error) throw error
    return data?.[0]
  },
  updateAuditoriaSituacao: async (id, { nome, cor, ativo }) => {
    const { data, error } = await supabase.from('aud_situacoes')
      .update({ nome, cor, ativo, atualizado_em: new Date().toISOString() }).eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },
  deleteAuditoriaSituacao: async (id) => {
    const { error } = await supabase.from('aud_situacoes').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ── Tipo de Título Garantia ──
  getTipoTituloGarantia: async () => {
    const { data, error } = await supabase.from('dim_tipo_titulo_garantia').select('*').order('descricao')
    if (error) throw error
    return data || []
  },
  createTipoTituloGarantia: async (form) => {
    const { data, error } = await supabase.from('dim_tipo_titulo_garantia').insert([{ descricao: form.descricao, ativo: form.ativo }]).select()
    if (error) throw error
    return data?.[0]
  },
  updateTipoTituloGarantia: async (id, form) => {
    const { data, error } = await supabase.from('dim_tipo_titulo_garantia').update({ descricao: form.descricao, ativo: form.ativo }).eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },
  deleteTipoTituloGarantia: async (id) => {
    const { error } = await supabase.from('dim_tipo_titulo_garantia').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ── Modelos de Nota de Débito (Garantias) ──
  getModelosNotaDebito: async () => {
    const { data, error } = await supabase.from('gar_modelos_nota_debito').select('*').order('nome')
    if (error) throw error
    return data || []
  },
  salvarModeloNotaDebito: async (id, { nome, descricao, tipos_codigos, logo, conteudo_html, ativo, nome_arquivo }) => {
    const payload = {
      nome: (nome || '').trim(),
      descricao: (descricao || '').trim() || null,
      tipos_codigos: (tipos_codigos || '').trim() || null,
      logo: logo || null,
      conteudo_html: conteudo_html || '',
      nome_arquivo: (nome_arquivo || '').trim() || null,
      ativo: ativo ?? true,
      atualizado_em: new Date().toISOString(),
    }
    const q = id
      ? supabase.from('gar_modelos_nota_debito').update(payload).eq('id', id)
      : supabase.from('gar_modelos_nota_debito').insert([payload])
    const { data, error } = await q.select()
    if (error) throw error
    return data?.[0]
  },
  deleteModeloNotaDebito: async (id) => {
    const { error } = await supabase.from('gar_modelos_nota_debito').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ── Extrato de Pagamento DAF — códigos de tipo de título p/ arquivo de baixa ──
  // (antes fixo no código, "GARANTIA FABRICA" = 4; agora cadastrável pela tela)
  getExtratoDafCodigosBaixa: async () => {
    const { data, error } = await supabase.from('gar_codigos_baixa_tipo_titulo').select('*').order('tipo_titulo')
    if (error) throw error
    return data || []
  },
  salvarExtratoDafCodigoBaixa: async (tipo_titulo, codigo) => {
    const { data, error } = await supabase
      .from('gar_codigos_baixa_tipo_titulo')
      .upsert([{ tipo_titulo, codigo: String(codigo).trim(), atualizado_em: new Date().toISOString() }], { onConflict: 'tipo_titulo' })
      .select()
    if (error) throw error
    return data?.[0]
  },
  deleteExtratoDafCodigoBaixa: async (id) => {
    const { error } = await supabase.from('gar_codigos_baixa_tipo_titulo').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },
  getResponsavelUsuario: async (email) => {
    if (!email) return null
    const { data, error } = await supabase.from('usuarios')
      .select('nome, nome_completo, funcionario_id, cargo:dim_cargos(nome_cargo)').eq('email', email).maybeSingle()
    if (error) throw error
    if (!data) return null
    return { nome: data.nome || '', nome_completo: data.nome_completo || '', cargo: data.cargo?.nome_cargo || '', funcionario_id: data.funcionario_id || null }
  },
  getNomeCargo: async (cargoId) => {
    if (!cargoId) return ''
    const { data, error } = await supabase.from('dim_cargos').select('nome_cargo').eq('id', cargoId).maybeSingle()
    if (error) throw error
    return data?.nome_cargo || ''
  },
  getNotasDebitoDaGarantia: async (garantiaId) => {
    const { data, error } = await supabase.from('gar_notas_debito').select('*')
      .eq('garantia_id', garantiaId).order('criado_em', { ascending: false })
    if (error) throw error
    return data || []
  },
  excluirNotaDebito: async (id) => {
    const { error } = await supabase.from('gar_notas_debito').delete().eq('id', id)
    if (error) throw error
  },
  // Próximo número sequencial por empresa/ano; repete se outra pessoa gerar o mesmo número ao mesmo tempo.
  emitirNotaDebito: async ({ modelo, garantiaId, empresaId, dataEmissao, valorTotal, dados, usuario }) => {
    const ano = Number(String(dataEmissao || new Date().toISOString()).slice(0, 4))
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      let q = supabase.from('gar_notas_debito').select('sequencia').eq('ano', ano)
        .order('sequencia', { ascending: false }).limit(1)
      q = empresaId ? q.eq('empresa_id', empresaId) : q.is('empresa_id', null)
      const { data: ult, error: e1 } = await q
      if (e1) throw e1
      const sequencia = (ult?.[0]?.sequencia || 0) + 1
      const numero = `${String(sequencia).padStart(4, '0')}/${ano}`
      const { data, error } = await supabase.from('gar_notas_debito').insert([{
        modelo_id: modelo?.id || null, modelo_nome: modelo?.nome || null,
        garantia_id: garantiaId || null, empresa_id: empresaId || null,
        ano, sequencia, numero, data_emissao: dataEmissao || new Date().toISOString().slice(0, 10),
        valor_total: valorTotal ?? null, dados_json: dados || null, criado_por: usuario || null,
      }]).select()
      if (!error) return data?.[0]
      if (error.code !== '23505') throw error
    }
    throw new Error('Não foi possível gerar o número da nota. Tente novamente.')
  },

  // ── Auditorias (cabeçalho) ──
  getAuditorias: async () => {
    const { data, error } = await supabase.from('aud_auditorias').select('*').order('data_auditoria', { ascending: false })
    if (error) throw error
    return data || []
  },
  createAuditoria: async ({ data_auditoria, importado_por, total_os, empresa_id, empresa_nome }) => {
    const { data, error } = await supabase.from('aud_auditorias')
      .insert([{ data_auditoria, importado_por, total_os, empresa_id: empresa_id || null, empresa_nome: empresa_nome || null }]).select()
    if (error) throw error
    return data?.[0]
  },
  updateAuditoriaStatus: async (id, status, userEmail, procedimento, prazoResposta) => {
    const agora = new Date().toISOString()
    const por = userEmail || null
    // Carimbo de cada etapa: avançar grava quem/quando; voltar limpa as etapas desfeitas.
    // A Responder sempre recebe um prazo (Conferido ou Reaberta); voltar para Conferência limpa o prazo.
    const etapas = {
      a_responder: procedimento === 'Conferido'
        ? { conferido_por: por, conferido_em: agora, respondido_por: null, respondido_em: null, prazo_resposta: prazoResposta || null }
        : { respondido_por: null, respondido_em: null, prazo_resposta: prazoResposta || null },   // Reaberta
      respondido_total: { respondido_por: por, respondido_em: agora },
      conferencia: { conferido_por: null, conferido_em: null, respondido_por: null, respondido_em: null, prazo_resposta: null },
    }[status] || {}
    const { data, error } = await supabase.from('aud_auditorias')
      .update({ status, status_atualizado_em: agora, status_atualizado_por: por, ultimo_procedimento: procedimento || null, ...etapas })
      .eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },
  // Altera só o prazo de resposta (data/hora de fechamento) — Editar auditoria, status A Responder
  updateAuditoriaPrazo: async (id, prazoResposta) => {
    const { data, error } = await supabase.from('aud_auditorias')
      .update({ prazo_resposta: prazoResposta }).eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },
  deleteAuditoria: async (id) => {
    // Apaga as OS filhas primeiro (garante exclusão mesmo sem CASCADE)
    const { error: e1 } = await supabase.from('aud_auditoria_os').delete().eq('auditoria_id', id)
    if (e1) throw e1
    const { error } = await supabase.from('aud_auditorias').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ── Configurações gerais da Auditoria O.S. Aberta (regra de reabertura etc.) ──
  getAuditoriaConfig: async () => {
    const { data, error } = await supabase.from('aud_configuracoes').select('*').eq('id', 'geral').maybeSingle()
    if (error) throw error
    return data
  },
  saveAuditoriaConfig: async (payload, userEmail) => {
    const { data, error } = await supabase.from('aud_configuracoes')
      .upsert({ id: 'geral', ...payload, atualizado_em: new Date().toISOString(), atualizado_por: userEmail || null })
      .select()
    if (error) throw error
    return data?.[0]
  },

  // ── Metas mensais dos indicadores da Auditoria O.S. Aberta (aud_metas_indicadores, ano a ano) ──
  getAuditoriaMetasAno: async (ano) => {
    const { data, error } = await supabase.from('aud_metas_indicadores').select('*').eq('ano', ano).order('mes')
    if (error) throw error
    return data || []
  },
  getAuditoriaMetaMes: async (ano, mes) => {
    const { data, error } = await supabase.from('aud_metas_indicadores').select('*').eq('ano', ano).eq('mes', mes).maybeSingle()
    if (error) throw error
    return data
  },
  // linhas: [{ mes, meta_pendentes_pct, meta_mais30_pct }] — grava os 12 meses do ano de uma vez
  saveAuditoriaMetasAno: async (ano, linhas, userEmail) => {
    const agora = new Date().toISOString()
    const { error } = await supabase.from('aud_metas_indicadores')
      .upsert(linhas.map(l => ({ ano, ...l, atualizado_em: agora, atualizado_por: userEmail || null })), { onConflict: 'ano,mes' })
    if (error) throw error
  },

  // ── Metas dos indicadores do BI Agendamento de Serviços (engrenagem do BI) ──
  getBiAgendamentoMetas: async () => {
    const { data, error } = await supabase.from('bi_agendamento_metas').select('indicador, meta, atualizado_em, atualizado_por')
    if (error) throw error
    return data || []
  },
  saveBiAgendamentoMetas: async (metas, userEmail) => {
    const agora = new Date().toISOString()
    const linhas = Object.entries(metas).map(([indicador, meta]) => ({ indicador, meta, atualizado_em: agora, atualizado_por: userEmail || null }))
    const { error } = await supabase.from('bi_agendamento_metas').upsert(linhas)
    if (error) throw error
    return { success: true }
  },
  // Histórico do botão Gerar campanhas (aba Geração de Campanhas), mais recente primeiro. Gravado só pelo backend.
  getBiAgendamentoGeracoes: async (limite = 200) => {
    const { data, error } = await supabase.from('bi_agendamento_geracoes').select('*')
      .order('gerado_em', { ascending: false }).limit(limite)
    if (error) throw error
    return data || []
  },
  // Metas mês a mês (indicador + ano + mês); mês sem meta usa a padrão de bi_agendamento_metas.
  getBiAgendamentoMetasMes: async () => {
    const { data, error } = await supabase.from('bi_agendamento_metas_mes').select('indicador, ano, mes, meta, atualizado_em, atualizado_por')
    if (error) throw error
    return data || []
  },
  // gravar: [{ indicador, ano, mes, meta }] · apagar: [{ indicador, ano, mes }] (mês volta a usar a meta padrão)
  saveBiAgendamentoMetasMes: async (gravar, apagar, userEmail) => {
    const agora = new Date().toISOString()
    if (gravar.length) {
      const { error } = await supabase.from('bi_agendamento_metas_mes')
        .upsert(gravar.map(l => ({ ...l, atualizado_em: agora, atualizado_por: userEmail || null })))
      if (error) throw error
    }
    for (const l of apagar) {
      const { error } = await supabase.from('bi_agendamento_metas_mes').delete()
        .eq('indicador', l.indicador).eq('ano', l.ano).eq('mes', l.mes)
      if (error) throw error
    }
    return { success: true }
  },

  // ── Metas dos indicadores do BI Planos de Manutenção (engrenagem do BI) ──
  // Uma meta por indicador + ano + mês.
  getBiPlanosMetas: async () => {
    const { data, error } = await supabase.from('bi_planos_metas').select('indicador, ano, mes, meta, atualizado_em, atualizado_por')
    if (error) throw error
    return data || []
  },
  // gravar: [{ indicador, ano, mes, meta }] · apagar: [{ indicador, ano, mes }] (mês volta a herdar a meta anterior)
  saveBiPlanosMetas: async (gravar, apagar, userEmail) => {
    const agora = new Date().toISOString()
    if (gravar.length) {
      const { error } = await supabase.from('bi_planos_metas')
        .upsert(gravar.map(l => ({ ...l, atualizado_em: agora, atualizado_por: userEmail || null })))
      if (error) throw error
    }
    for (const l of apagar) {
      const { error } = await supabase.from('bi_planos_metas').delete()
        .eq('indicador', l.indicador).eq('ano', l.ano).eq('mes', l.mes)
      if (error) throw error
    }
    return { success: true }
  },

  // ── BI Planos de Manutenção: cadastro de ações e oportunidades gravadas (aba Oportunidades) ──
  getBiPlanosAcoes: async () => {
    const { data, error } = await supabase.from('bi_planos_acoes').select('id, nome, ativo').order('nome')
    if (error) throw error
    return data || []
  },
  // { id? , nome, ativo } — sem id cria; com id altera.
  saveBiPlanosAcao: async (acao, userEmail) => {
    const linha = { nome: acao.nome.trim(), ativo: acao.ativo !== false, atualizado_em: new Date().toISOString(), atualizado_por: userEmail || null }
    const q = acao.id ? supabase.from('bi_planos_acoes').update(linha).eq('id', acao.id) : supabase.from('bi_planos_acoes').insert(linha)
    const { error } = await q
    if (error) throw error
    return { success: true }
  },
  getBiPlanosOportunidades: async () => {
    const { data, error } = await supabase.from('bi_planos_oportunidades').select('*')
    if (error) throw error
    return data || []
  },
  // Grava (ou atualiza) a oportunidade com a ação e a descrição; os dados da oportunidade vão junto.
  saveBiPlanosOportunidade: async (op, userEmail) => {
    const { error } = await supabase.from('bi_planos_oportunidades')
      .upsert({ ...op, atualizado_em: new Date().toISOString(), atualizado_por: userEmail || null })
    if (error) throw error
    return { success: true }
  },

  // ── Programação de auditorias automáticas (executadas pelo backend, node-cron) ──
  getAuditoriaAgendamentos: async () => {
    const { data, error } = await supabase.from('aud_agendamentos').select('*').order('criado_em')
    if (error) throw error
    return data || []
  },
  saveAuditoriaAgendamento: async (id, payload, userEmail) => {
    const q = id
      ? supabase.from('aud_agendamentos').update({ ...payload, atualizado_em: new Date().toISOString() }).eq('id', id)
      : supabase.from('aud_agendamentos').insert([{ ...payload, criado_por: userEmail || null }])
    const { data, error } = await q.select()
    if (error) throw error
    return data?.[0]
  },
  deleteAuditoriaAgendamento: async (id) => {
    const { error } = await supabase.from('aud_agendamentos').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ── Histórico de reaberturas ──
  getAuditoriaReaberturas: async (auditoriaId) => {
    const { data, error } = await supabase.from('aud_auditoria_reaberturas')
      .select('*').eq('auditoria_id', auditoriaId).order('reaberto_em', { ascending: true }) // linha do tempo: fechamentos e reaberturas
    if (error) throw error
    return data || []
  },
  createAuditoriaReabertura: async (row) => {
    const { data, error } = await supabase.from('aud_auditoria_reaberturas').insert([row]).select()
    if (error) throw error
    return data?.[0]
  },

  // Encerra auditorias com prazo de resposta vencido (Respondido Total/Parcial). Também roda via pg_cron.
  encerrarPrazosAuditoria: async () => {
    const { data, error } = await supabase.rpc('aud_encerrar_prazos')
    if (error) throw error
    return data || 0
  },

  // ── OS por auditoria ──
  getAuditoriaOs: async (auditoriaId) => {
    const { data, error } = await supabase.from('aud_auditoria_os')
      .select('*').eq('auditoria_id', auditoriaId).order('os_numero')
    if (error) throw error
    return data || []
  },
  // Histórico das OS (coluna "Status da OS"): as mesmas OS (por número) nas auditorias anteriores da empresa
  getAuditoriaOsHistorico: async (auditoriaIds, osNumeros) => {
    if (!auditoriaIds?.length || !osNumeros?.length) return []
    const todas = []
    for (let de = 0; ; de += 1000) {
      const { data, error } = await supabase.from('aud_auditoria_os')
        .select('id, auditoria_id, os_numero, data_auditoria, na_oficina, situacao_nome, observacao, data_previsao')
        .in('auditoria_id', auditoriaIds).in('os_numero', osNumeros).order('id').range(de, de + 999)
      if (error) throw error
      todas.push(...(data || []))
      if (!data || data.length < 1000) break
    }
    return todas
  },
  // OS de várias auditorias (Dashboard) — paginado, o PostgREST devolve no máximo 1000 linhas por chamada
  getAuditoriaOsDeVarias: async (auditoriaIds) => {
    if (!auditoriaIds?.length) return []
    const todas = []
    for (let de = 0; ; de += 1000) {
      const { data, error } = await supabase.from('aud_auditoria_os')
        .select('*').in('auditoria_id', auditoriaIds).order('id').range(de, de + 999)
      if (error) throw error
      todas.push(...(data || []))
      if (!data || data.length < 1000) break
    }
    return todas
  },
  createAuditoriaOsLote: async (rows) => {
    if (!rows.length) return []
    const { data, error } = await supabase.from('aud_auditoria_os').insert(rows).select()
    if (error) throw error
    return data || []
  },
  updateAuditoriaOsLote: async (ids, payload, userEmail) => {
    if (!ids.length) return []
    const { data, error } = await supabase.from('aud_auditoria_os')
      .update({ ...payload, atualizado_em: new Date().toISOString(), atualizado_por: userEmail })
      .in('id', ids).select()
    if (error) throw error
    return data || []
  },
  updateAuditoriaOsItem: async (id, payload, userEmail) => {
    const { data, error } = await supabase.from('aud_auditoria_os')
      .update({ ...payload, atualizado_em: new Date().toISOString(), atualizado_por: userEmail })
      .eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },

  // ══════════════════════════════════════════
  // ══════════════════════════════════════════
  // GESTÃO DE PROJETOS — CADASTROS DE APOIO (SISTEMA, RESPONSÁVEL, FASE, ÁREA)
  // ══════════════════════════════════════════

  // Redireciona para dim_empresas (unificado com Configurações)
  // Normaliza para { id, nome, ativo } usando empresa_fantasia como nome de exibição
  getProjEmpresas: async () => {
    const { data, error } = await supabase
      .from('dim_empresas')
      .select('id, empresa_fantasia, ativo')
      .eq('ativo', true)
      .order('empresa_fantasia', { ascending: true })
    if (error) throw error
    return (data || []).map(e => ({ id: e.id, nome: e.empresa_fantasia, ativo: e.ativo }))
  },

  getProjStatus: async () => {
    const { data, error } = await supabase.from('proj_status').select('*').order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },
  createProjStatus: async ({ nome, ativo }) => {
    const { data, error } = await supabase.from('proj_status').insert([{ nome, ativo: ativo ?? true }]).select()
    if (error) throw error
    return data?.[0]
  },
  updateProjStatus: async (id, { nome, ativo }) => {
    const { data, error } = await supabase.from('proj_status').update({ nome, ativo: ativo ?? true }).eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },
  deleteProjStatus: async (id) => {
    const { error } = await supabase.from('proj_status').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Áreas dos Projetos = cadastro de Áreas da organização (dim_areas), no formato { id, nome, ativo }
  // que as telas de Projetos já usam. O antigo cadastro próprio (proj_areas) foi excluído em 16/11/2026.
  getProjAreas: async () => {
    const { data, error } = await supabase.from('dim_areas').select('id, nome_area, ativo').order('nome_area', { ascending: true })
    if (error) throw error
    return (data || []).map(a => ({ id: a.id, nome: a.nome_area, ativo: a.ativo }))
  },

  getProjSistemas: async () => {
    const { data, error } = await supabase.from('proj_sistemas').select('*').order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },
  createProjSistema: async ({ nome, ativo, cor, cor_texto }) => {
    const { data, error } = await supabase.from('proj_sistemas').insert([{ nome, ativo: ativo ?? true, cor: cor || '#1e293b', cor_texto: cor_texto || null }]).select()
    if (error) throw error
    return data?.[0]
  },
  updateProjSistema: async (id, { nome, ativo, cor, cor_texto }) => {
    const { data, error } = await supabase.from('proj_sistemas').update({ nome, ativo: ativo ?? true, cor: cor || '#1e293b', cor_texto: cor_texto || null }).eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },
  deleteProjSistema: async (id) => {
    const { error } = await supabase.from('proj_sistemas').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  getProjResponsaveis: async () => {
    const { data, error } = await supabase.from('proj_responsaveis').select('*').order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },
  createProjResponsavel: async ({ nome, ativo, usuario_id, email }) => {
    const { data, error } = await supabase.from('proj_responsaveis').insert([{ nome, ativo: ativo ?? true, usuario_id: usuario_id || null, email: (email || '').trim() || null }]).select()
    if (error) throw error
    return data?.[0]
  },
  updateProjResponsavel: async (id, { nome, ativo, usuario_id, email }) => {
    const { data, error } = await supabase.from('proj_responsaveis').update({ nome, ativo: ativo ?? true, usuario_id: usuario_id || null, email: (email || '').trim() || null }).eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },
  deleteProjResponsavel: async (id) => {
    const { error } = await supabase.from('proj_responsaveis').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Configuração dos e-mails automáticos da Gestão de Projetos (linha única id=1)
  getProjEmailConfig: async () => {
    const { data, error } = await supabase.from('proj_email_config').select('*').eq('id', 1).maybeSingle()
    if (error) throw error
    return data
  },
  updateProjEmailConfig: async (campos) => {
    const { data: sessao } = await supabase.auth.getSession()
    const { data, error } = await supabase.from('proj_email_config')
      .update({ ...campos, atualizado_em: new Date().toISOString(), atualizado_por: sessao?.session?.user?.email || null })
      .eq('id', 1).select().maybeSingle()
    if (error) throw error
    if (!data) throw new Error('Sem permissão para alterar a configuração de e-mails.')
    return data
  },

  getProjFases: async () => {
    const { data, error } = await supabase.from('proj_fases').select('*').order('ordem', { ascending: true, nullsFirst: false }).order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },
  createProjFase: async ({ nome, ativo, cor, ordem }) => {
    if (ordem != null) {
      const { data: existentes } = await supabase.from('proj_fases').select('id, ordem').gte('ordem', ordem)
      if (existentes?.length) await Promise.all(existentes.map(f => supabase.from('proj_fases').update({ ordem: f.ordem + 1 }).eq('id', f.id)))
    }
    const { data, error } = await supabase.from('proj_fases').insert([{ nome, ativo: ativo ?? true, cor: cor || '#1e293b', ordem: ordem ?? null }]).select()
    if (error) throw error
    return data?.[0]
  },
  updateProjFase: async (id, { nome, ativo, cor, ordem }) => {
    if (ordem != null) {
      const { data: atual } = await supabase.from('proj_fases').select('ordem').eq('id', id).single()
      const oldOrdem = atual?.ordem
      if (oldOrdem != null && oldOrdem !== ordem) {
        if (ordem < oldOrdem) {
          // Movendo para cima: fases entre [novaOrdem, oldOrdem-1] descem 1
          const { data: afetadas } = await supabase.from('proj_fases').select('id, ordem').gte('ordem', ordem).lt('ordem', oldOrdem).neq('id', id)
          if (afetadas?.length) await Promise.all(afetadas.map(f => supabase.from('proj_fases').update({ ordem: f.ordem + 1 }).eq('id', f.id)))
        } else {
          // Movendo para baixo: fases entre [oldOrdem+1, novaOrdem] sobem 1
          const { data: afetadas } = await supabase.from('proj_fases').select('id, ordem').gt('ordem', oldOrdem).lte('ordem', ordem).neq('id', id)
          if (afetadas?.length) await Promise.all(afetadas.map(f => supabase.from('proj_fases').update({ ordem: f.ordem - 1 }).eq('id', f.id)))
        }
      } else if (oldOrdem == null) {
        // Fase sem ordem anterior: empurra as que já têm ordem >= novaOrdem
        const { data: afetadas } = await supabase.from('proj_fases').select('id, ordem').gte('ordem', ordem).neq('id', id)
        if (afetadas?.length) await Promise.all(afetadas.map(f => supabase.from('proj_fases').update({ ordem: f.ordem + 1 }).eq('id', f.id)))
      }
    }
    const { data, error } = await supabase.from('proj_fases').update({ nome, ativo: ativo ?? true, cor: cor || '#1e293b', ordem: ordem ?? null }).eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },
  deleteProjFase: async (id) => {
    const { error } = await supabase.from('proj_fases').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Departamento de Gestão de Projetos/Auditoria Externa foi unificado com o
  // cadastro único de Departamentos (dim_departamentos, gerenciado em
  // Configurações) — proj_departamentos não existe mais. Mantido o nome do
  // método e o formato { id, nome, ativo } pra não precisar mexer em quem já
  // chama getProjDepartamentos() (Grupos.jsx, ProjetoForm.jsx, PlanoAcaoFormModal.jsx etc.).
  getProjDepartamentos: async () => {
    const { data, error } = await supabase.from('dim_departamentos').select('id, nome_departamento, ativo').order('nome_departamento', { ascending: true })
    if (error) throw error
    return (data || []).map(d => ({ id: d.id, nome: d.nome_departamento, ativo: d.ativo }))
  },

  // Restringe Gestão de Projetos por departamento. Modo TODOS/INDIVIDUAL igual ao de
  // Cálculo de Comissões e Auditoria Externa: TODOS = sem restrição (inclusive
  // departamentos futuros), INDIVIDUAL = só os nomes marcados em permissoes_depto_grupo.
  // Visão que abre primeiro em Garantias DAF: grupos_acesso.garantias_daf_default_view ('dashboard' | 'tabela' = Controle)
  getVisaoGarantiasGrupo: async (grupoId) => {
    const { data, error } = await supabase.from('grupos_acesso').select('garantias_daf_default_view').eq('id', grupoId).maybeSingle()
    if (error) throw error
    return data?.garantias_daf_default_view === 'dashboard' ? 'dashboard' : 'tabela'
  },
  setVisaoGarantiasGrupo: async (grupoId, visao) => {
    const { error } = await supabase.from('grupos_acesso')
      .update({ garantias_daf_default_view: visao === 'dashboard' ? 'dashboard' : 'tabela' }).eq('id', grupoId)
    if (error) throw error
  },
  // Visão que abre primeiro na Auditoria O.S. Aberta: grupos_acesso.auditoria_os_default_view ('dashboard' | 'controle')
  getVisaoAuditoriaGrupo: async (grupoId) => {
    const { data, error } = await supabase.from('grupos_acesso').select('auditoria_os_default_view').eq('id', grupoId).maybeSingle()
    if (error) throw error
    return data?.auditoria_os_default_view === 'controle' ? 'controle' : 'dashboard'
  },
  setVisaoAuditoriaGrupo: async (grupoId, visao) => {
    const { error } = await supabase.from('grupos_acesso')
      .update({ auditoria_os_default_view: visao === 'controle' ? 'controle' : 'dashboard' }).eq('id', grupoId)
    if (error) throw error
  },
  // `modo` fica em grupos_acesso.projetos_depto_modo (default 'TODOS').
  getPermissoesDeptoPorGrupo: async (grupoId) => {
    const [{ data, error }, { data: grupoRow, error: e2 }] = await Promise.all([
      supabase.from('permissoes_depto_grupo').select('departamento_nome').eq('grupo_id', grupoId),
      supabase.from('grupos_acesso').select('projetos_depto_modo').eq('id', grupoId).maybeSingle(),
    ])
    if (error) throw error
    if (e2) throw e2
    return {
      modo: grupoRow?.projetos_depto_modo === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'TODOS',
      valores: (data || []).map(r => r.departamento_nome),
    }
  },
  setPermissoesDeptoPorGrupo: async (grupoId, modo, nomes) => {
    const modoFinal = modo === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'TODOS'
    const [{ error: delErr }, { error: errModo }] = await Promise.all([
      supabase.from('permissoes_depto_grupo').delete().eq('grupo_id', grupoId),
      supabase.from('grupos_acesso').update({ projetos_depto_modo: modoFinal }).eq('id', grupoId),
    ])
    if (delErr) throw delErr
    if (errModo) throw errModo
    if (modoFinal === 'INDIVIDUAL' && nomes.length > 0) {
      const { error } = await supabase.from('permissoes_depto_grupo').insert(nomes.map(nome => ({ grupo_id: grupoId, departamento_nome: nome })))
      if (error) throw error
    }
  },

  // ── Liberar Acessos do usuário (Empresas e Departamentos) ──
  // Matriz Empresa: { [menu]: [empresa_id, ...] } — só os menus personalizados (sem linha = Padrão)
  // Usuário PJ: não precisa de funcionário vinculado
  salvarPjUsuario: async (email, isPj, isTerceiro = false, isDiretoria = false) => {
    const { error } = await supabase.from('usuarios').update({ is_pj: !!isPj, is_terceiro: !!isTerceiro, is_diretoria: !!isDiretoria }).eq('email', email)
    if (error) throw error
  },
  getEmpresasMenuUsuario: async (usuarioId) => {
    const { data, error } = await supabase.from('permissoes_empresa_usuario_menu').select('menu, empresas').eq('usuario_id', usuarioId)
    if (error) throw error
    return Object.fromEntries((data || []).map(l => [l.menu, l.empresas || []]))
  },
  salvarEmpresasMenuUsuario: async (usuarioId, mapa) => {
    const { error: e1 } = await supabase.from('permissoes_empresa_usuario_menu').delete().eq('usuario_id', usuarioId)
    if (e1) throw e1
    const linhas = Object.entries(mapa || {}).map(([menu, empresas]) => ({ usuario_id: usuarioId, menu, empresas }))
    if (linhas.length) {
      const { error: e2 } = await supabase.from('permissoes_empresa_usuario_menu').insert(linhas)
      if (e2) throw e2
    }
  },
  getAcessosUsuario: async (usuarioId) => {
    const [{ data: u, error: e0 }, { data: emps, error: e1 }, { data: deps, error: e2 }] = await Promise.all([
      supabase.from('usuarios').select('depto_modo').eq('id', usuarioId).maybeSingle(),
      supabase.from('permissoes_empresa_usuario').select('empresa_id').eq('usuario_id', usuarioId),
      supabase.from('permissoes_depto_usuario').select('departamento_nome').eq('usuario_id', usuarioId),
    ])
    for (const e of [e0, e1, e2]) if (e) throw e
    // Centro de Resultado (Contabilidade) — busca à parte: sem a migration, fica "Todos".
    let crModo = 'TODOS', crs = []
    try {
      const [{ data: uc, error: e3 }, { data: c, error: e4 }] = await Promise.all([
        supabase.from('usuarios').select('cr_modo').eq('id', usuarioId).maybeSingle(),
        supabase.from('permissoes_cr_usuario').select('cr_visual_id').eq('usuario_id', usuarioId),
      ])
      if (!e3 && !e4) { crModo = uc?.cr_modo || 'TODOS'; crs = (c || []).map(r => r.cr_visual_id) }
    } catch { /* sem migration */ }
    return {
      empresas: (emps || []).map(r => r.empresa_id),
      deptoModo: u?.depto_modo || '',
      deptos: (deps || []).map(r => r.departamento_nome),
      crModo, crs,
    }
  },
  salvarAcessosUsuario: async (usuarioId, { empresas, deptoModo, deptos, crModo, crs }) => {
    if (crModo !== undefined) {
      const cm = ['INDIVIDUAL', 'DESABILITADO'].includes(crModo) ? crModo : 'TODOS'
      const [r1, r2] = await Promise.all([
        supabase.from('usuarios').update({ cr_modo: cm }).eq('id', usuarioId),
        supabase.from('permissoes_cr_usuario').delete().eq('usuario_id', usuarioId),
      ])
      if (r1.error || r2.error) throw new Error('Acesso por Centro de Resultado ainda não está no banco (falta rodar a migration acesso_cr_usuario.sql).')
      if (cm === 'INDIVIDUAL' && crs?.length) {
        const r3 = await supabase.from('permissoes_cr_usuario').insert(crs.map(cr_visual_id => ({ usuario_id: usuarioId, cr_visual_id })))
        if (r3.error) throw r3.error
      }
    }
    const dm = ['INDIVIDUAL', 'TODOS', 'DESABILITADO'].includes(deptoModo) ? deptoModo : 'TODOS'
    const resultados = await Promise.all([
      supabase.from('usuarios').update({ depto_modo: dm }).eq('id', usuarioId),
      supabase.from('permissoes_empresa_usuario').delete().eq('usuario_id', usuarioId),
      supabase.from('permissoes_depto_usuario').delete().eq('usuario_id', usuarioId),
    ])
    for (const r of resultados) if (r.error) throw r.error
    const inserts = []
    if (empresas.length) inserts.push(supabase.from('permissoes_empresa_usuario').insert(empresas.map(empresa_id => ({ usuario_id: usuarioId, empresa_id }))))
    if (dm === 'INDIVIDUAL' && deptos.length) inserts.push(supabase.from('permissoes_depto_usuario').insert(deptos.map(departamento_nome => ({ usuario_id: usuarioId, departamento_nome }))))
    for (const r of await Promise.all(inserts)) if (r.error) throw r.error
  },
  getIdUsuarioPorEmail: async (email) => {
    const { data, error } = await supabase.from('usuarios').select('id').ilike('email', email).maybeSingle()
    if (error) throw error
    return data?.id || null
  },

  // Restringe Auditoria Externa por departamento, independente de Projetos (antes as duas
  // telas compartilhavam a mesma restrição). Modo TODOS/INDIVIDUAL igual ao de
  // Cálculo de Comissões: TODOS = sem restrição (inclusive departamentos futuros),
  // INDIVIDUAL = só os nomes marcados em permissoes_depto_grupo_auditoria.
  // `modo` fica em grupos_acesso.auditoria_depto_modo (default 'TODOS').
  getPermissoesDeptoAuditoriaPorGrupo: async (grupoId) => {
    const [{ data, error }, { data: grupoRow, error: e2 }] = await Promise.all([
      supabase.from('permissoes_depto_grupo_auditoria').select('departamento_nome').eq('grupo_id', grupoId),
      supabase.from('grupos_acesso').select('auditoria_depto_modo').eq('id', grupoId).maybeSingle(),
    ])
    if (error) throw error
    if (e2) throw e2
    return {
      modo: grupoRow?.auditoria_depto_modo === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'TODOS',
      valores: (data || []).map(r => r.departamento_nome),
    }
  },
  setPermissoesDeptoAuditoriaPorGrupo: async (grupoId, modo, nomes) => {
    const modoFinal = modo === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'TODOS'
    const [{ error: delErr }, { error: errModo }] = await Promise.all([
      supabase.from('permissoes_depto_grupo_auditoria').delete().eq('grupo_id', grupoId),
      supabase.from('grupos_acesso').update({ auditoria_depto_modo: modoFinal }).eq('id', grupoId),
    ])
    if (delErr) throw delErr
    if (errModo) throw errModo
    if (modoFinal === 'INDIVIDUAL' && nomes.length > 0) {
      const { error } = await supabase.from('permissoes_depto_grupo_auditoria').insert(nomes.map(nome => ({ grupo_id: grupoId, departamento_nome: nome })))
      if (error) throw error
    }
  },

  // Mesma ideia acima, mas pra Empresa — fica em tabela própria (não reaproveita
  // permissoes_empresa_grupo) porque é exclusiva de Auditoria Externa, com seu
  // próprio modo (grupos_acesso.auditoria_empresa_modo), independente da
  // restrição de Empresa usada em Garantias DAF/Comissões. Ambas guardam
  // dim_empresas.id (Ciclo de Auditoria também referencia dim_empresas agora).
  getPermissoesEmpresaAuditoriaPorGrupo: async (grupoId) => {
    const [{ data, error }, { data: grupoRow, error: e2 }] = await Promise.all([
      supabase.from('permissoes_empresa_grupo_auditoria').select('empresa_id').eq('grupo_id', grupoId),
      supabase.from('grupos_acesso').select('auditoria_empresa_modo').eq('id', grupoId).maybeSingle(),
    ])
    if (error) throw error
    if (e2) throw e2
    return {
      modo: grupoRow?.auditoria_empresa_modo === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'TODOS',
      valores: (data || []).map(r => r.empresa_id),
    }
  },
  setPermissoesEmpresaAuditoriaPorGrupo: async (grupoId, modo, ids) => {
    const modoFinal = modo === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'TODOS'
    const [{ error: delErr }, { error: errModo }] = await Promise.all([
      supabase.from('permissoes_empresa_grupo_auditoria').delete().eq('grupo_id', grupoId),
      supabase.from('grupos_acesso').update({ auditoria_empresa_modo: modoFinal }).eq('id', grupoId),
    ])
    if (delErr) throw delErr
    if (errModo) throw errModo
    if (modoFinal === 'INDIVIDUAL' && ids.length > 0) {
      const { error } = await supabase.from('permissoes_empresa_grupo_auditoria').insert(ids.map(empresa_id => ({ grupo_id: grupoId, empresa_id })))
      if (error) throw error
    }
  },

  // Escopo de acesso exclusivo do módulo Cálculo de Comissões (empresa + setor,
  // cada uma TODOS ou INDIVIDUAL) — separado da restrição de Empresa usada em Garantias DAF.
  getPermissoesComissaoGrupo: async (grupoId) => {
    const dims = ['empresa', 'setor']
    const [{ data: modos, error: e1 }, { data: valores, error: e2 }, { data: grupoRow, error: e3 }, { data: nivelSetor, error: e4 }] = await Promise.all([
      supabase.from('permissoes_comissao_modo').select('dimensao, modo').eq('grupo_id', grupoId),
      supabase.from('permissoes_comissao_valor').select('dimensao, valor').eq('grupo_id', grupoId),
      supabase.from('grupos_acesso').select('comissao_escopo_habilitado').eq('id', grupoId).maybeSingle(),
      supabase.from('permissoes_comissao_setor_nivel').select('setor_id, nivel_acesso, responsavel').eq('grupo_id', grupoId),
    ])
    if (e1) throw e1
    if (e2) throw e2
    if (e3) throw e3
    if (e4) throw e4
    const escopo = { habilitado: !!grupoRow?.comissao_escopo_habilitado }
    for (const dim of dims) {
      const modoRow = (modos || []).find(m => m.dimensao === dim)
      escopo[dim] = {
        modo: modoRow?.modo === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'TODOS',
        valores: (valores || []).filter(v => v.dimensao === dim).map(v => v.valor),
      }
    }
    // Nível de acesso (editar/visualizar) + marcação de responsável, por setor.
    escopo.setorNivel = Object.fromEntries(
      (nivelSetor || []).map(r => [r.setor_id, { nivel_acesso: r.nivel_acesso, responsavel: !!r.responsavel }])
    )
    return escopo
  },

  // `habilitado` é a trava mestre (grupos_acesso.comissao_escopo_habilitado): enquanto
  // false, o grupo não enxerga nenhum funcionário em Cálculo de Comissões. `setorNivel` é
  // { [setor_id]: { nivel_acesso, responsavel } } e só persiste níveis/responsáveis que não
  // sejam o padrão ('editar' + não-responsável).
  setPermissoesComissaoGrupo: async (grupoId, escopo, habilitado, setorNivel) => {
    // 'empresa' é controlada por permissoes_empresa_grupo (Acesso por Empresa), não aqui
    const dims = ['setor']
    const [{ error: delModo }, { error: delValor }, { error: errHab }, { error: delNivel }] = await Promise.all([
      supabase.from('permissoes_comissao_modo').delete().eq('grupo_id', grupoId),
      supabase.from('permissoes_comissao_valor').delete().eq('grupo_id', grupoId),
      supabase.from('grupos_acesso').update({ comissao_escopo_habilitado: !!habilitado }).eq('id', grupoId),
      supabase.from('permissoes_comissao_setor_nivel').delete().eq('grupo_id', grupoId),
    ])
    if (delModo) throw delModo
    if (delValor) throw delValor
    if (errHab) throw errHab
    if (delNivel) throw delNivel

    const modoRows = dims.map(dim => ({ grupo_id: grupoId, dimensao: dim, modo: escopo[dim]?.modo === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'TODOS' }))
    const valorRows = dims
      .filter(dim => escopo[dim]?.modo === 'INDIVIDUAL')
      .flatMap(dim => (escopo[dim]?.valores || []).map(valor => ({ grupo_id: grupoId, dimensao: dim, valor })))

    const { error: insModo } = await supabase.from('permissoes_comissao_modo').insert(modoRows)
    if (insModo) throw insModo
    if (valorRows.length > 0) {
      const { error: insValor } = await supabase.from('permissoes_comissao_valor').insert(valorRows)
      if (insValor) throw insValor
    }

    // Individual: só os setores marcados guardam nível. Todos: todo setor está liberado, então
    // qualquer setor pode ter Visualizar/Responsável configurado.
    const setorIndividual = escopo.setor?.modo === 'INDIVIDUAL'
    const setoresVisiveis = new Set(setorIndividual ? (escopo.setor?.valores || []) : [])
    const nivelRows = Object.entries(setorNivel || {})
      .filter(([setorId, v]) => (!setorIndividual || setoresVisiveis.has(setorId)) && (v?.nivel_acesso === 'visualizar' || v?.responsavel))
      .map(([setorId, v]) => ({ grupo_id: grupoId, setor_id: setorId, nivel_acesso: v?.nivel_acesso === 'visualizar' ? 'visualizar' : 'editar', responsavel: !!v?.responsavel }))
    if (nivelRows.length > 0) {
      const { error: insNivel } = await supabase.from('permissoes_comissao_setor_nivel').insert(nivelRows)
      if (insNivel) throw insNivel
    }
  },

  // ── Acesso à Cálculo de Comissões por usuário (desde 28/11/2026; antes era do grupo) ──
  getPermissoesComissaoUsuario: async (usuarioId) => {
    const [{ data: modos, error: e1 }, { data: valores, error: e2 }, { data: u, error: e3 }, { data: nivel, error: e4 }] = await Promise.all([
      supabase.from('permissoes_comissao_usuario_modo').select('dimensao, modo').eq('usuario_id', usuarioId),
      supabase.from('permissoes_comissao_usuario_valor').select('dimensao, valor').eq('usuario_id', usuarioId),
      supabase.from('usuarios').select('comissao_escopo_habilitado, comissao_responsavel_empresas').eq('id', usuarioId).maybeSingle(),
      supabase.from('permissoes_comissao_usuario_setor_nivel').select('setor_id, nivel_acesso, responsavel').eq('usuario_id', usuarioId),
    ])
    for (const e of [e1, e2, e3, e4]) if (e) throw e
    const modoSetor = (modos || []).find(m => m.dimensao === 'setor')?.modo
    return {
      habilitado: !!u?.comissao_escopo_habilitado,
      // null = responsável em todas as empresas liberadas; lista = só nessas
      responsavelEmpresas: Array.isArray(u?.comissao_responsavel_empresas) ? u.comissao_responsavel_empresas : null,
      setor: { modo: modoSetor === 'INDIVIDUAL' ? 'INDIVIDUAL' : 'TODOS', valores: (valores || []).filter(v => v.dimensao === 'setor').map(v => v.valor) },
      setorNivel: Object.fromEntries((nivel || []).map(r => [r.setor_id, { nivel_acesso: r.nivel_acesso, responsavel: !!r.responsavel }])),
    }
  },
  setPermissoesComissaoUsuario: async (usuarioId, { habilitado, setor, setorNivel, responsavelEmpresas }) => {
    const resultados = await Promise.all([
      supabase.from('usuarios').update({ comissao_escopo_habilitado: !!habilitado, comissao_responsavel_empresas: Array.isArray(responsavelEmpresas) ? responsavelEmpresas : null }).eq('id', usuarioId),
      supabase.from('permissoes_comissao_usuario_modo').delete().eq('usuario_id', usuarioId),
      supabase.from('permissoes_comissao_usuario_valor').delete().eq('usuario_id', usuarioId),
      supabase.from('permissoes_comissao_usuario_setor_nivel').delete().eq('usuario_id', usuarioId),
    ])
    for (const r of resultados) if (r.error) throw r.error
    const individual = setor?.modo === 'INDIVIDUAL'
    const { error: e1 } = await supabase.from('permissoes_comissao_usuario_modo').insert([{ usuario_id: usuarioId, dimensao: 'setor', modo: individual ? 'INDIVIDUAL' : 'TODOS' }])
    if (e1) throw e1
    const marcados = [...(setor?.valores || [])]
    if (individual && marcados.length) {
      const { error } = await supabase.from('permissoes_comissao_usuario_valor').insert(marcados.map(valor => ({ usuario_id: usuarioId, dimensao: 'setor', valor })))
      if (error) throw error
    }
    // Só guarda nível/responsável diferente do padrão (Editar, não responsável), e só de setor liberado
    const visiveis = new Set(marcados)
    const niveis = Object.entries(setorNivel || {})
      .filter(([id, v]) => (!individual || visiveis.has(id)) && (v?.nivel_acesso === 'visualizar' || v?.responsavel))
      .map(([id, v]) => ({ usuario_id: usuarioId, setor_id: id, nivel_acesso: v?.nivel_acesso === 'visualizar' ? 'visualizar' : 'editar', responsavel: !!v?.responsavel }))
    if (niveis.length) {
      const { error } = await supabase.from('permissoes_comissao_usuario_setor_nivel').insert(niveis)
      if (error) throw error
    }
  },

  // Setores marcados como "Responsável" — { [setor_id]: { [empresa_id]: [nomes] } }.
  // Um mesmo setor pode existir em várias lojas ao mesmo tempo — por isso o
  // resultado é bucketizado por Empresa também, usando o "Acesso por Empresa" de CADA grupo
  // marcado como responsável, pra não misturar o responsável de uma loja com o de outra que só
  // compartilha o mesmo departamento. Grupo sem nenhuma empresa liberada não aparece em lugar
  // nenhum (fail-closed, mesmo critério de comissaoEscopoEfetivo).
  getResponsaveisComissaoSetores: async () => {
    // Responsável marcado no "Acesso à Cálculo de Comissões" de cada usuário, separado pelas empresas
    // liberadas ao próprio usuário (sem empresa liberada não aparece — fail-closed).
    const { data: linhas, error: e1 } = await supabase
      .from('permissoes_comissao_usuario_setor_nivel')
      .select('usuario_id, setor_id')
      .eq('responsavel', true)
    if (e1) throw e1
    if (!linhas || linhas.length === 0) return {}
    const ids = [...new Set(linhas.map(l => l.usuario_id))]
    const [{ data: usuarios, error: e2 }, { data: empresasUsuario, error: e3 }] = await Promise.all([
      supabase.from('usuarios').select('id, nome, email, comissao_responsavel_empresas').in('id', ids).eq('ativo', true),
      supabase.from('permissoes_empresa_usuario').select('usuario_id, empresa_id').in('usuario_id', ids),
    ])
    if (e2) throw e2
    if (e3) throw e3
    const nomePorId = new Map((usuarios || []).map(u => [u.id, u.nome || u.email]))
    // Empresas em que cada um é responsável: a lista definida no usuário (dentro das liberadas) ou todas as liberadas
    const respEmpresas = new Map((usuarios || []).map(u => [u.id, Array.isArray(u.comissao_responsavel_empresas) ? new Set(u.comissao_responsavel_empresas) : null]))
    const empresasPorUsuario = new Map()
    for (const e of empresasUsuario || []) {
      if (!empresasPorUsuario.has(e.usuario_id)) empresasPorUsuario.set(e.usuario_id, [])
      empresasPorUsuario.get(e.usuario_id).push(e.empresa_id)
    }
    const mapa = {}
    for (const l of linhas) {
      const nome = nomePorId.get(l.usuario_id)
      const restringe = respEmpresas.get(l.usuario_id)
      const empresaIds = (empresasPorUsuario.get(l.usuario_id) || []).filter(id => !restringe || restringe.has(id))
      if (!nome || empresaIds.length === 0) continue
      if (!mapa[l.setor_id]) mapa[l.setor_id] = {}
      for (const empresaId of empresaIds) {
        if (!mapa[l.setor_id][empresaId]) mapa[l.setor_id][empresaId] = []
        if (!mapa[l.setor_id][empresaId].includes(nome)) mapa[l.setor_id][empresaId].push(nome)
      }
    }
    return mapa
  },

  // ══════════════════════════════════════════
  // ══════════════════════════════════════════
  // GESTÃO DE PROJETOS — PROJETOS, TAREFAS, DEPENDÊNCIAS
  // ══════════════════════════════════════════

  getProjetosLista: async () => {
    const { data, error } = await supabase
      .from('proj_projetos')
      .select('id, nome, status, sistema_nome, sistemas_nomes')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  // ── Custos de Projetos (proj_custos_lancamentos) ──
  getProjCustos: async () => {
    const base = '*, proj_projetos(id, nome, departamento_nome), proj_tarefas(id, nome, status_kanban)'
    const buscar = (sel) => supabase.from('proj_custos_lancamentos').select(sel)
      .order('data', { ascending: false }).order('criado_em', { ascending: false })
    // documento (fatura/NF) vinculado — migration proj_custos_documentos.sql; sem ela, segue sem o documento
    let { data, error } = await buscar(`${base}, proj_custos_documentos(id, tipo, numero, emissao, valor, forma_pagamento, parcelas, fornecedor_nome, fornecedor_cnpj, descricao)`)
    if (error) ({ data, error } = await buscar(base))
    if (error) throw error
    return data || []
  },
  createProjCusto: async ({ projeto_id, data, descricao, categoria, tipo, valor, status, data_entrega, tarefa_id, horas, criado_por, documento_id }) => {
    const { data: row, error } = await supabase.from('proj_custos_lancamentos')
      .insert([{ projeto_id, data, descricao, categoria, tipo: tipo || null, valor, status: status || 'em_andamento', data_entrega: data_entrega || null, tarefa_id: tarefa_id || null, horas: horas ?? null, criado_por: criado_por || null, ...(documento_id ? { documento_id } : {}) }]).select()
    if (error) throw error
    return row?.[0]
  },
  updateProjCusto: async (id, { projeto_id, data, descricao, categoria, tipo, valor, status, data_entrega, tarefa_id, horas }) => {
    const { error } = await supabase.from('proj_custos_lancamentos')
      .update({ projeto_id, data, descricao, categoria, tipo: tipo || null, valor, ...(status ? { status } : {}), data_entrega: data_entrega || null, tarefa_id: tarefa_id || null, horas: horas ?? null, atualizado_em: new Date().toISOString() }).eq('id', id)
    if (error) throw error
  },
  // troca só o status (clique no selo da tabela)
  updateProjCustoStatus: async (id, status, data_entrega) => {
    const { error } = await supabase.from('proj_custos_lancamentos')
      .update({ status, ...(data_entrega ? { data_entrega } : {}), atualizado_em: new Date().toISOString() }).eq('id', id)
    if (error) throw error
  },
  deleteProjCusto: async (id) => {
    const { error } = await supabase.from('proj_custos_lancamentos').delete().eq('id', id)
    if (error) throw error
  },
  // ── Documentos dos custos (fatura / NF importada; o arquivo não é guardado) ──
  // mesmo fornecedor + tipo + número → atualiza o registro em vez de duplicar
  salvarProjCustoDocumento: async (doc) => {
    const campos = {
      tipo: doc.tipo, numero: String(doc.numero), fornecedor_nome: doc.fornecedor_nome || null,
      fornecedor_cnpj: doc.fornecedor_cnpj || null, emissao: doc.emissao || null, valor: doc.valor ?? 0,
      forma_pagamento: doc.forma_pagamento || null, parcelas: doc.parcelas || [], descricao: doc.descricao || null,
      arquivos: doc.arquivos || null, atualizado_em: new Date().toISOString(),
    }
    let q = supabase.from('proj_custos_documentos').select('id').eq('tipo', campos.tipo).eq('numero', campos.numero)
    q = campos.fornecedor_cnpj ? q.eq('fornecedor_cnpj', campos.fornecedor_cnpj) : q.is('fornecedor_cnpj', null)
    const { data: ja, error: e1 } = await q.limit(1)
    if (e1) throw e1
    if (ja?.[0]) {
      const { error } = await supabase.from('proj_custos_documentos').update(campos).eq('id', ja[0].id)
      if (error) throw error
      return ja[0].id
    }
    const { data: row, error } = await supabase.from('proj_custos_documentos').insert([{ ...campos, criado_por: doc.criado_por || null }]).select('id')
    if (error) throw error
    return row[0].id
  },
  // ajusta forma de pagamento / parcelas de um documento já importado
  updateProjCustoDocumento: async (id, campos) => {
    const { error } = await supabase.from('proj_custos_documentos').update({ ...campos, atualizado_em: new Date().toISOString() }).eq('id', id)
    if (error) throw error
  },
  // procura documento já importado (para mostrar "já importado" e casar com os lançamentos dele)
  buscarProjCustoDocumento: async ({ tipo, numero, fornecedor_cnpj }) => {
    let q = supabase.from('proj_custos_documentos').select('id, criado_em').eq('tipo', tipo).eq('numero', String(numero))
    q = fornecedor_cnpj ? q.eq('fornecedor_cnpj', fornecedor_cnpj) : q.is('fornecedor_cnpj', null)
    const { data, error } = await q.limit(1)
    if (error) throw error
    return data?.[0] || null
  },
  // vincula (ou desvincula com docId null) lançamentos a um documento; horas/valor/status opcionais por lançamento
  vincularProjCustosDocumento: async (docId, itens) => {
    for (const it of itens) {
      const upd = { documento_id: docId, atualizado_em: new Date().toISOString() }
      if (it.horas != null) upd.horas = it.horas
      if (it.valor != null) upd.valor = it.valor
      if (it.data) upd.data = it.data
      if (it.status) upd.status = it.status
      const { error } = await supabase.from('proj_custos_lancamentos').update(upd).eq('id', it.id)
      if (error) throw error
    }
  },

  getProjetos: async (filtros = {}) => {
    let q = supabase
      .from('proj_projetos')
      .select('*, proj_tarefas(id, nome, descricao, progresso_pct, data_inicio, data_fim, status_kanban, responsavel_nome, fase_nome, sistema_nome, empresa_nome, proj_deliberacoes(id, texto))')
      .order('data_inicio', { ascending: false })
    if (filtros.status)              q = q.eq('status', filtros.status)
    if (filtros.responsavel_id)      q = q.eq('responsavel_id', filtros.responsavel_id)
    if (filtros.sistema_id)          q = q.eq('sistema_id', filtros.sistema_id)
    if (filtros.fase_id)             q = q.eq('fase_id', filtros.fase_id)
    if (filtros.nome)                q = q.ilike('nome', `%${filtros.nome}%`)
    if (filtros.empresa_ids?.length) q = q.in('empresa_id', [...filtros.empresa_ids])
    const { data, error } = await q
    if (error) throw error
    return data || []
  },

  getProjetosParaAta: async (filtros = {}) => {
    let q = supabase
      .from('proj_projetos')
      .select('id, nome, status, empresa_id, empresa_nome, departamento_nome, area_nome, sistema_nome, sistemas_nomes, responsavel_nome, responsavel2_nome, data_inicio, data_fim_prevista, data_fim_real, criado_em, proj_tarefas(id, nome, area_nome, empresa_nome, progresso_pct, data_inicio, data_fim, status_kanban, fase_nome, sistema_nome, responsavel_nome, etapa, proj_deliberacoes(id, data, texto, criado_em, aprovacao_status, aprovador_id, aprovador_nome, aprovacao_respondida_por, aprovacao_respondida_em, aprovacao_motivo))')
      .order('departamento_nome', { ascending: true })
    if (filtros.empresa_ids?.length) q = q.in('empresa_id', [...filtros.empresa_ids])
    const { data, error } = await q
    if (error) throw error
    return data || []
  },

  getAtaLocais: async () => {
    const { data, error } = await supabase
      .from('proj_ata_locais')
      .select('*')
      .eq('ativo', true)
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  createAtaLocal: async (nome) => {
    const { data, error } = await supabase
      .from('proj_ata_locais')
      .insert([{ nome }])
      .select()
      .single()
    if (error) throw error
    return data
  },

  updateAtaLocal: async (id, nome) => {
    const { data, error } = await supabase
      .from('proj_ata_locais')
      .update({ nome })
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return data
  },

  deleteAtaLocal: async (id) => {
    const { error } = await supabase
      .from('proj_ata_locais')
      .delete()
      .eq('id', id)
    if (error) throw error
  },

  getAtasReuniao: async () => {
    const { data, error } = await supabase
      .from('proj_atas_reuniao')
      .select('*')
      .order('data', { ascending: false })
    if (error) throw error
    return data || []
  },

  createAtaReuniao: async (payload) => {
    const { data, error } = await supabase
      .from('proj_atas_reuniao')
      .insert([payload])
      .select()
      .single()
    if (error) throw error
    return data
  },

  updateAtaReuniao: async (id, payload) => {
    const { data, error } = await supabase
      .from('proj_atas_reuniao')
      .update(payload)
      .eq('id', id)
      .select()
      .single()
    if (error) throw error
    return data
  },

  deleteAtaReuniao: async (id) => {
    const { error } = await supabase
      .from('proj_atas_reuniao')
      .delete()
      .eq('id', id)
    if (error) throw error
  },

  // Dados para o dashboard BI (visão executiva) — projetos com data de conclusão real e
  // tarefas aninhadas, para agregação de concluídos por mês/departamento no client.
  getProjetosParaBi: async () => {
    const { data, error } = await supabase
      .from('proj_projetos')
      .select('id, nome, status, departamento_nome, responsavel_nome, responsavel2_nome, area_nome, sistema_nome, sistemas_nomes, data_inicio, data_fim_prevista, data_fim_real, proj_tarefas(id, nome, status_kanban, data_fim, progresso_pct)')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  getProjetoById: async (id) => {
    const { data, error } = await supabase
      .from('proj_projetos')
      .select('*')
      .eq('id', id)
      .single()
    if (error) throw error
    return data
  },

  createProjeto: async (payload, userEmail) => {
    const agora = new Date().toISOString()
    const { data, error } = await supabase
      .from('proj_projetos')
      .insert([{ ...payload, criado_por: userEmail, criado_em: agora, atualizado_em: agora }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateProjeto: async (id, payload) => {
    const { data, error } = await supabase
      .from('proj_projetos')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteProjeto: async (id) => {
    const { error } = await supabase.from('proj_projetos').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  getTarefas: async (projetoId) => {
    const { data, error } = await supabase
      .from('proj_tarefas')
      .select('*, proj_deliberacoes(id, data, texto, criado_em, aprovacao_status, aprovador_id, aprovador_nome, aprovacao_respondida_por, aprovacao_respondida_em, aprovacao_motivo)')
      .eq('projeto_id', projetoId)
      .order('ordem', { ascending: true })
    if (error) throw error
    return data || []
  },

  getTarefaById: async (id) => {
    const { data, error } = await supabase
      .from('proj_tarefas')
      .select('*')
      .eq('id', id)
      .single()
    if (error) throw error
    return data
  },

  getTarefasByResponsavelNome: async (responsavelNome, excludeTarefaId = null) => {
    let q = supabase
      .from('proj_tarefas')
      .select('id, nome, data_inicio, data_fim, status_kanban')
      .eq('responsavel_nome', responsavelNome)
      .not('data_inicio', 'is', null)
      .neq('status_kanban', 'concluido')
      .order('data_inicio', { ascending: true })
    if (excludeTarefaId) q = q.neq('id', excludeTarefaId)
    const { data, error } = await q
    if (error) throw error
    return data || []
  },

  createTarefa: async (payload) => {
    const agora = new Date().toISOString()
    const { data, error } = await supabase
      .from('proj_tarefas')
      .insert([{ ...payload, criado_em: agora, atualizado_em: agora }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateTarefa: async (id, payload) => {
    const { data, error } = await supabase
      .from('proj_tarefas')
      .update({ ...payload, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteTarefa: async (id) => {
    await supabase.from('proj_deliberacoes').delete().eq('tarefa_id', id)
    const { error } = await supabase.from('proj_tarefas').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  getDependencias: async (projetoId) => {
    const { data: tarefas, error: errTarefas } = await supabase
      .from('proj_tarefas')
      .select('id')
      .eq('projeto_id', projetoId)
    if (errTarefas) throw errTarefas
    const ids = (tarefas || []).map(t => t.id)
    if (ids.length === 0) return []
    const { data, error } = await supabase
      .from('proj_tarefas_dependencias')
      .select('*')
      .in('tarefa_id', ids)
    if (error) throw error
    return data || []
  },

  getDependenciasDetalhadas: async (tarefaIds) => {
    if (!tarefaIds?.length) return []
    const { data, error } = await supabase
      .from('proj_tarefas_dependencias')
      .select('id, tarefa_id, depende_de_tarefa_id, predecessora:proj_tarefas!depende_de_tarefa_id(id, nome, etapa, status_kanban, data_fim, projeto_id, proj_projetos(nome))')
      .in('tarefa_id', tarefaIds)
    if (error) throw error
    return data || []
  },

  getTarefasResumoByIds: async (ids) => {
    if (!ids?.length) return []
    const { data, error } = await supabase
      .from('proj_tarefas')
      .select('id, nome, etapa, status_kanban, projeto_id, proj_projetos(nome)')
      .in('id', ids)
    if (error) throw error
    return data || []
  },

  createDependencia: async (tarefaId, dependeDeTarefaId) => {
    const { data, error } = await supabase
      .from('proj_tarefas_dependencias')
      .insert([{ tarefa_id: tarefaId, depende_de_tarefa_id: dependeDeTarefaId }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteDependencia: async (id) => {
    const { error } = await supabase.from('proj_tarefas_dependencias').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  getDeliberacoes: async (tarefaId) => {
    const { data, error } = await supabase
      .from('proj_deliberacoes')
      .select('*')
      .eq('tarefa_id', tarefaId)
      .order('data', { ascending: false })
      .order('criado_em', { ascending: false })
    if (error) throw error
    return data || []
  },

  createDeliberacao: async (tarefaId, data, texto, criadoPor) => {
    const { data: row, error } = await supabase
      .from('proj_deliberacoes')
      .insert([{ tarefa_id: tarefaId, data, texto, criado_por: criadoPor || null }])
      .select()
    if (error) throw error
    return row?.[0]
  },

  updateDeliberacao: async (id, data, texto) => {
    const { data: row, error } = await supabase
      .from('proj_deliberacoes')
      .update({ data, texto })
      .eq('id', id)
      .select()
    if (error) throw error
    return row?.[0]
  },

  deleteDeliberacao: async (id) => {
    const { error } = await supabase.from('proj_deliberacoes').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ══════════════════════════════════════════
  // GESTÃO DE PROJETOS — PERÍODO DE MANIFESTAÇÃO (ETAPA 2)
  // ══════════════════════════════════════════

  getManifestacoes: async (projetoId) => {
    const { data, error } = await supabase
      .from('proj_manifestacoes')
      .select('*')
      .eq('projeto_id', projetoId)
      .order('data_hora_envio', { ascending: false })
    if (error) throw error
    return data || []
  },

  deleteManifestacao: async (id) => {
    const { error } = await supabase.from('proj_manifestacoes').delete().eq('id', id)
    if (error) throw error
  },

  createManifestacao: async (payload) => {
    const deAcordo = payload.tipo_manifestacao === 'De Acordo'
    const status = deAcordo ? 'Respondido' : 'Pendente'
    const resultado_manifestacao = deAcordo ? 'De Acordo' : null
    const { data, error } = await supabase
      .from('proj_manifestacoes')
      .insert([{ ...payload, status, resultado_manifestacao, data_hora_envio: new Date().toISOString() }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateManifestacao: async (id, { tipo_manifestacao, texto_manifestacao }) => {
    const { data, error } = await supabase
      .from('proj_manifestacoes')
      .update({ tipo_manifestacao, texto_manifestacao })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  responderManifestacao: async (id, { resposta_responsavel, responsavel_email, responsavel_nome, resultado_manifestacao, usuario_email, usuario_nome, projeto_id }) => {
    const { data, error } = await supabase
      .from('proj_manifestacoes')
      .update({
        resposta_responsavel,
        responsavel_email,
        responsavel_nome,
        resultado_manifestacao: resultado_manifestacao || null,
        status: 'Respondido',
        data_hora_resposta: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
    if (error) throw error
    const m = data?.[0]
    const emailNotif = m?.usuario_email || usuario_email
    const projetoIdNotif = m?.projeto_id || projeto_id
    if (emailNotif && resultado_manifestacao) {
      const { data: projeto } = await supabase.from('proj_projetos').select('nome').eq('id', projetoIdNotif).single()
      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
      const manifestacaoPayload = {
        ...(m || {}),
        usuario_email: emailNotif,
        usuario_nome: m?.usuario_nome || usuario_nome,
        resultado_manifestacao: m?.resultado_manifestacao || resultado_manifestacao,
        resposta_responsavel,
        projeto_id: projetoIdNotif,
      }
      fetch(`${backendUrl}/api/projetos/${projetoIdNotif}/notificar-resultado`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manifestacao: manifestacaoPayload, projeto }),
      }).catch(e => console.warn('[manifestacao] Falha ao notificar resultado:', e.message))
    }
    return m
  },

  getManifestacoesByProjetoIds: async (ids) => {
    if (!ids || ids.length === 0) return []
    const { data, error } = await supabase
      .from('proj_manifestacoes')
      .select('projeto_id, resultado_manifestacao, tipo_manifestacao')
      .in('projeto_id', ids)
    if (error) throw error
    return data || []
  },

  getProjetosConvidadoIds: async (usuarioId = null) => {
    // usuarios.id ≠ auth.users.id — precisa buscar pelo email, exceto quando já veio um
    // usuarioId explícito (ex: modo "Visualizar como", que não é uma sessão auth real).
    let perfilId = usuarioId
    if (!perfilId) {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return []
      const { data: perfil } = await supabase.from('usuarios').select('id').eq('email', user.email).maybeSingle()
      perfilId = perfil?.id
    }
    if (!perfilId) return []
    const { data, error } = await supabase
      .from('proj_manifestacao_convidados')
      .select('projeto_id')
      .eq('usuario_id', perfilId)
    if (error) return []
    return (data || []).map(r => r.projeto_id)
  },

  getConvidadosByProjetoIds: async (ids) => {
    if (!ids || ids.length === 0) return []
    const { data, error } = await supabase
      .from('proj_manifestacao_convidados')
      .select('projeto_id, usuarios(id, nome, email)')
      .in('projeto_id', ids)
    if (error) throw error
    return data || []
  },

  getConvidadosManifestacao: async (projetoId) => {
    const { data, error } = await supabase
      .from('proj_manifestacao_convidados')
      .select('usuario_id, usuarios(id, nome, email)')
      .eq('projeto_id', projetoId)
    if (error) throw error
    return data || []
  },

  setConvidadosManifestacao: async (projetoId, usuarioIds) => {
    const { error: delErr } = await supabase.from('proj_manifestacao_convidados').delete().eq('projeto_id', projetoId)
    if (delErr) throw delErr
    if (usuarioIds.length > 0) {
      const { error } = await supabase
        .from('proj_manifestacao_convidados')
        .insert(usuarioIds.map(usuario_id => ({ projeto_id: projetoId, usuario_id })))
      if (error) throw error
    }
  },

  enviarConvitesManifestacao: async (projetoId, usuariosIds, destinatariosOverride = null, projetoOverride = null) => {
    // Se o chamador já tem os dados prontos (nome, email) — usa direto sem nova query
    if (destinatariosOverride) {
      const destinatarios = destinatariosOverride.filter(u => u.email)
      if (destinatarios.length === 0) return { enviados: 0 }
      const projetoData = projetoOverride || (await supabase.from('proj_projetos').select('nome, manifestacao_prazo').eq('id', projetoId).single()).data
      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
      const res = await fetch(`${backendUrl}/api/projetos/${projetoId}/enviar-convites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projeto: projetoData, destinatarios }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Erro ao enviar convites')
      return json
    }

    if (!usuariosIds || usuariosIds.length === 0) return { enviados: 0 }
    const [{ data: projeto }, { data: usuarios }] = await Promise.all([
      supabase.from('proj_projetos').select('nome, manifestacao_prazo').eq('id', projetoId).single(),
      supabase.from('usuarios').select('id, nome, email').in('id', usuariosIds),
    ])
    const destinatarios = (usuarios || []).filter(u => u.email)
    if (destinatarios.length === 0) return { enviados: 0 }

    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/projetos/${projetoId}/enviar-convites`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ projeto, destinatarios }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(json.error || 'Erro ao enviar convites')
    return json
  },

  reabrirPeriodoManifestacao: async (projetoId) => {
    const { data: faseManif } = await supabase
      .from('proj_fases')
      .select('id, nome')
      .eq('aciona_manifestacao', true)
      .limit(1)
      .maybeSingle()
    const { error } = await supabase
      .from('proj_projetos')
      .update({
        fase_id:                    faseManif?.id   ?? null,
        fase_nome:                  faseManif?.nome ?? null,
        manifestacao_status:        'aberto',
        manifestacao_encerrada_em:  null,
        manifestacao_encerrada_por: null,
      })
      .eq('id', projetoId)
    if (error) throw error
    return { success: true }
  },

  // Encerramento manual direto no Supabase. O scheduler do Railway chama
  // manifestacaoService.js diretamente (não por HTTP), então este endpoint
  // não precisa passar pelo backend para funcionar.
  encerrarPeriodoManifestacao: async (projetoId) => {
    const { data: faseFinal } = await supabase
      .from('proj_fases')
      .select('id, nome')
      .eq('aciona_consolidacao', true)
      .limit(1)
      .maybeSingle()
    const { data: { user } } = await supabase.auth.getUser()
    const { error } = await supabase
      .from('proj_projetos')
      .update({
        fase_id:                    faseFinal?.id   ?? null,
        fase_nome:                  faseFinal?.nome ?? null,
        manifestacao_status:        'encerrado',
        manifestacao_encerrada_em:  new Date().toISOString(),
        manifestacao_encerrada_por: user?.email || 'manual',
      })
      .eq('id', projetoId)
    if (error) throw error
    // Notifica participantes sobre encerramento (não bloqueia)
    ;(async () => {
      try {
        const [{ data: projeto }, { data: convidados }] = await Promise.all([
          supabase.from('proj_projetos').select('nome').eq('id', projetoId).single(),
          supabase.from('proj_manifestacao_convidados').select('usuarios(nome, email)').eq('projeto_id', projetoId),
        ])
        const participantes = (convidados || []).map(c => c.usuarios).filter(u => u?.email)
        if (participantes.length > 0) {
          const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
          await fetch(`${backendUrl}/api/projetos/${projetoId}/notificar-encerramento`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ projeto, participantes }),
          })
        }
      } catch (e) {
        console.warn('[manifestacao] Falha ao notificar encerramento:', e.message)
      }
    })()
    return { success: true }
  },

  getProjTemplates: async () => {
    const { data, error } = await supabase.from('proj_templates').select('*').order('ordem', { ascending: true }).order('texto', { ascending: true })
    if (error) throw error
    return data || []
  },

  createProjTemplate: async (dados) => {
    const { data, error } = await supabase.from('proj_templates').insert([dados]).select()
    if (error) throw error
    return data?.[0]
  },

  updateProjTemplate: async (id, dados) => {
    const { data, error } = await supabase.from('proj_templates').update(dados).eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },

  deleteProjTemplate: async (id) => {
    const { error } = await supabase.from('proj_templates').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ── Fornecedores ──────────────────────────────────────────────────────────
  getFornecedores: async () => {
    const { data, error } = await supabase
      .from('fornecedores')
      .select('*')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  createFornecedor: async (payload) => {
    const { data, error } = await supabase
      .from('fornecedores')
      .insert([payload])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateFornecedor: async (id, payload) => {
    const { data, error } = await supabase
      .from('fornecedores')
      .update(payload)
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteFornecedor: async (id) => {
    const { error } = await supabase.from('fornecedores').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ── RPA / Power BI — Agendamento de Rotinas ─────────────────────────────────
  getRpaProcessos: async () => {
    const { data, error } = await supabase
      .from('rpa_processos')
      .select('*')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  createRpaProcesso: async ({ nome, departamento_id, departamento_nome, tipo, rpa_vinculado_id, rpa_vinculado_nome, tempo_atualizacao_min, relatorios_extraidos, local_fonte, objetivo, tipo_processo, arquivos_extraidos, tempo_humano_min, video_url, sistemas_ids, data_inicio }) => {
    const { data, error } = await supabase
      .from('rpa_processos')
      .insert([{
        tipo_processo: tipo_processo || null, // EXTRACAO | OPERACIONAL (21/11/2026)
        // Tempo Humano (min) por execução — card Tempo total humano (21/11/2026)
        tempo_humano_min: tempo_humano_min === '' || tempo_humano_min == null || !(Number(tempo_humano_min) >= 0) ? null : Math.round(Number(tempo_humano_min)),
        // Arquivos Extraídos em tabela [{ arquivo, pasta }] (21/11/2026)
        ...(Array.isArray(arquivos_extraidos) ? { arquivos_extraidos } : {}),
        ...(video_url !== undefined ? { video_url: video_url?.trim() || null } : {}), // link do vídeo (07/12/2026)
        ...(data_inicio !== undefined ? { data_inicio: data_inicio || null } : {}), // início do robô (17/12/2026)
        ...(Array.isArray(sistemas_ids) ? { sistemas_ids } : {}), // sistemas do processo (proj_sistemas, 07/12/2026)
        objetivo: objetivo?.trim().toUpperCase() || null,
        relatorios_extraidos: relatorios_extraidos?.trim().toUpperCase() || null,
        local_fonte: local_fonte?.trim().toUpperCase() || null,
        nome: nome.trim().toUpperCase(),
        departamento_id: departamento_id || null,
        departamento_nome: departamento_nome || null,
        tipo: tipo || 'RPA',
        rpa_vinculado_id: tipo === 'PBI' || tipo === 'FAB' ? (rpa_vinculado_id || null) : null,
        rpa_vinculado_nome: tipo === 'PBI' || tipo === 'FAB' ? (rpa_vinculado_nome || null) : null,
        tempo_atualizacao_min: Number.isFinite(Number(tempo_atualizacao_min)) && tempo_atualizacao_min !== '' && tempo_atualizacao_min !== null && tempo_atualizacao_min !== undefined ? Math.max(0, parseInt(tempo_atualizacao_min, 10)) : 15,
      }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  // Atualiza o cadastro e propaga nome/setor para os campos denormalizados
  // das rotinas que usam o processo, e o tipo para as execuções agendadas.
  updateRpaProcesso: async (id, { nome, departamento_id, departamento_nome, tipo, rpa_vinculado_id, rpa_vinculado_nome, tempo_atualizacao_min, ativo, relatorios_extraidos, local_fonte, objetivo, tipo_processo, arquivos_extraidos, tempo_humano_min, video_url, sistemas_ids, data_inicio }) => {
    const { data, error } = await supabase
      .from('rpa_processos')
      .update({
        tipo_processo: tipo_processo || null, // EXTRACAO | OPERACIONAL (21/11/2026)
        // Tempo Humano (min) por execução — card Tempo total humano (21/11/2026)
        tempo_humano_min: tempo_humano_min === '' || tempo_humano_min == null || !(Number(tempo_humano_min) >= 0) ? null : Math.round(Number(tempo_humano_min)),
        // Arquivos Extraídos em tabela [{ arquivo, pasta }] (21/11/2026)
        ...(Array.isArray(arquivos_extraidos) ? { arquivos_extraidos } : {}),
        ...(video_url !== undefined ? { video_url: video_url?.trim() || null } : {}), // link do vídeo (07/12/2026)
        ...(data_inicio !== undefined ? { data_inicio: data_inicio || null } : {}), // início do robô (17/12/2026)
        ...(Array.isArray(sistemas_ids) ? { sistemas_ids } : {}), // sistemas do processo (proj_sistemas, 07/12/2026)
        objetivo: objetivo?.trim().toUpperCase() || null,
        relatorios_extraidos: relatorios_extraidos?.trim().toUpperCase() || null,
        local_fonte: local_fonte?.trim().toUpperCase() || null,
        nome: nome.trim().toUpperCase(),
        departamento_id: departamento_id || null,
        departamento_nome: departamento_nome || null,
        tipo: tipo || 'RPA',
        rpa_vinculado_id: tipo === 'PBI' || tipo === 'FAB' ? (rpa_vinculado_id || null) : null,
        rpa_vinculado_nome: tipo === 'PBI' || tipo === 'FAB' ? (rpa_vinculado_nome || null) : null,
        tempo_atualizacao_min: Number.isFinite(Number(tempo_atualizacao_min)) && tempo_atualizacao_min !== '' && tempo_atualizacao_min !== null && tempo_atualizacao_min !== undefined ? Math.max(0, parseInt(tempo_atualizacao_min, 10)) : 15,
        ativo: ativo ?? true,
      })
      .eq('id', id)
      .select()
    if (error) throw error
    const proc = data?.[0]
    if (proc) {
      const { data: rotinas, error: rotError } = await supabase
        .from('rpa_rotinas')
        .update({
          processo: proc.nome,
          departamento_id: proc.departamento_id,
          departamento_nome: proc.departamento_nome,
          ativo: proc.ativo,
        })
        .eq('processo_id', id)
        .select('id')
      if (rotError) throw rotError
      const rotinaIds = (rotinas || []).map(r => r.id)
      if (rotinaIds.length) {
        const { error: execError } = await supabase
          .from('rpa_rotina_execucoes')
          .update({ tipo: proc.tipo })
          .in('rotina_id', rotinaIds)
        if (execError) throw execError
      }
      // Quem deixou de ser RPA não pode mais ser "RPA vinculado" de um relatório
      if (proc.tipo !== 'RPA') {
        const { error: vincError } = await supabase
          .from('rpa_processos')
          .update({ rpa_vinculado_id: null, rpa_vinculado_nome: null })
          .eq('rpa_vinculado_id', id)
        if (vincError) throw vincError
      }
      // Nome do RPA mudou: atualiza a cópia denormalizada nos relatórios vinculados
      const { error: nomeError } = await supabase
        .from('rpa_processos')
        .update({ rpa_vinculado_nome: proc.nome })
        .eq('rpa_vinculado_id', id)
      if (nomeError) throw nomeError
    }
    return proc
  },

  // Bloqueia a exclusão se houver rotinas (a FK é SET NULL: sem a trava as
  // rotinas ficariam órfãs) e limpa o nome denormalizado dos vínculos.
  deleteRpaProcesso: async (id) => {
    const { count, error: cntError } = await supabase
      .from('rpa_rotinas')
      .select('id', { count: 'exact', head: true })
      .eq('processo_id', id)
    if (cntError) throw cntError
    if (count > 0) throw new Error('Este processo está em uso por rotinas. Exclua as rotinas antes ou apenas inative o processo.')
    const { error: vincError } = await supabase
      .from('rpa_processos')
      .update({ rpa_vinculado_id: null, rpa_vinculado_nome: null })
      .eq('rpa_vinculado_id', id)
    if (vincError) throw vincError
    const { error } = await supabase.from('rpa_processos').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  getRpaRotinas: async () => {
    const { data, error } = await supabase
      .from('rpa_rotinas')
      .select('*, execucoes:rpa_rotina_execucoes(*)')
      .order('criado_em', { ascending: true })
    if (error) throw error
    return data || []
  },

  // Grade semanal: cada rotina ganha um mapa porDia[1..7] = [ { hora, tipo }, ... ]
  // (lista, pois um dia pode ter mais de uma execução).
  getRpaGradeSemanal: async () => {
    const rotinas = await apiService.getRpaRotinas()
    return rotinas.map(r => {
      const porDia = {}
      ;(r.execucoes || []).forEach(e => {
        if (!porDia[e.dia_semana]) porDia[e.dia_semana] = []
        porDia[e.dia_semana].push(e)
      })
      return { ...r, porDia }
    })
  },

  createRpaRotina: async ({ processo_id, processo, departamento_id, departamento_nome, ativo, execucoes }) => {
    const { data, error } = await supabase
      .from('rpa_rotinas')
      .insert([{
        processo_id: processo_id || null,
        processo: processo?.trim().toUpperCase() || null,
        departamento_id: departamento_id || null,
        departamento_nome: departamento_nome || null,
        ativo: ativo ?? true,
      }])
      .select()
    if (error) throw error
    const rotina = data?.[0]
    if (rotina) {
      try {
        await apiService.salvarRpaRotinaExecucoes(rotina.id, execucoes)
      } catch (err) {
        // não deixa uma rotina vazia para trás se os horários falharem
        await supabase.from('rpa_rotinas').delete().eq('id', rotina.id)
        throw err
      }
    }
    return rotina
  },

  updateRpaRotina: async (id, { processo_id, processo, departamento_id, departamento_nome, ativo, execucoes }) => {
    const { data, error } = await supabase
      .from('rpa_rotinas')
      .update({
        processo_id: processo_id || null,
        processo: processo?.trim().toUpperCase() || null,
        departamento_id: departamento_id || null,
        departamento_nome: departamento_nome || null,
        ativo: ativo ?? true,
        atualizado_em: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
    if (error) throw error
    await apiService.salvarRpaRotinaExecucoes(id, execucoes)
    return data?.[0]
  },

  deleteRpaRotina: async (id) => {
    const { error } = await supabase.from('rpa_rotinas').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Substitui todas as execuções/dias de uma rotina — função SQL transacional
  // (rpa_salvar_execucoes): se algo falhar, os horários anteriores permanecem.
  salvarRpaRotinaExecucoes: async (rotinaId, execucoes) => {
    const linhas = (execucoes || [])
      .filter(e => e.hora)
      .map(e => ({ dia_semana: e.dia_semana, hora: e.hora, tipo: e.tipo || null }))
    const { error } = await supabase.rpc('rpa_salvar_execucoes', { p_rotina_id: rotinaId, p_execucoes: linhas })
    if (error) throw error
    return linhas
  },

  // ── Grade de Treinamentos ───────────────────────────────────────────────────
  getTreinCategorias: async () => {
    const { data, error } = await supabase
      .from('trein_categorias')
      .select('*')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  createTreinCategoria: async ({ nome }) => {
    const { data, error } = await supabase
      .from('trein_categorias')
      .insert([{ nome: nome.trim().toUpperCase() }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  // Atualiza o nome e propaga para os cursos que já usam a categoria
  // (categoria_nome é denormalizado em trein_cursos)
  updateTreinCategoria: async (id, { nome }) => {
    const nomeUp = nome.trim().toUpperCase()
    const { data, error } = await supabase
      .from('trein_categorias')
      .update({ nome: nomeUp })
      .eq('id', id)
      .select()
    if (error) throw error
    const { error: cursosError } = await supabase
      .from('trein_cursos')
      .update({ categoria_nome: nomeUp })
      .eq('categoria_id', id)
    if (cursosError) throw cursosError
    return data?.[0]
  },

  deleteTreinCategoria: async (id) => {
    const { error } = await supabase.from('trein_categorias').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Sistema (ex.: Bizneo, SAP, Portal de Gestão) — mesmo padrão de categoria
  getTreinSistemas: async () => {
    const { data, error } = await supabase
      .from('trein_sistemas')
      .select('*')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  createTreinSistema: async ({ nome }) => {
    const { data, error } = await supabase
      .from('trein_sistemas')
      .insert([{ nome: nome.trim().toUpperCase() }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  // Organograma de Treinamentos — cadastro de cargos em árvore, importado do
  // relatório de organograma do Bizneo (chart-report.xlsx). Fonte de cargos
  // da Grade de Treinamentos (substitui dim_cargos).
  getTreinOrganograma: async () => {
    const { data, error } = await supabase
      .from('trein_organograma')
      .select('*')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  // Upsert em lote a partir do import da planilha. `linhas` = [{ bizneo_org_id,
  // nome, bizneo_pai_id, supervisor_nome, headcount }]. Feito em 3 passos:
  // 1) upsert por bizneo_org_id (nome/supervisor/headcount, reativa se preciso);
  // 2) resolve pai_id de cada linha buscando o id interno pelo bizneo_pai_id;
  // 3) quem estava no banco e não veio nesse import vira ativo=false (não
  //    apaga, pra não perder vínculos de curso já feitos com aquele cargo).
  salvarTreinOrganogramaLote: async (linhas) => {
    const payload = linhas.map(l => ({
      bizneo_org_id: l.bizneo_org_id,
      nome: l.nome,
      supervisor_nome: l.supervisor_nome || null,
      headcount: l.headcount || 0,
      ativo: true,
      atualizado_em: new Date().toISOString(),
    }))
    const { error: upsertErr } = await supabase
      .from('trein_organograma')
      .upsert(payload, { onConflict: 'bizneo_org_id' })
    if (upsertErr) throw upsertErr

    const { data: todos, error: selErr } = await supabase.from('trein_organograma').select('id, bizneo_org_id')
    if (selErr) throw selErr
    const idPorBizneoId = Object.fromEntries(todos.map(r => [r.bizneo_org_id, r.id]))

    const updatesPai = linhas
      .filter(l => l.bizneo_pai_id)
      .map(l => ({ id: idPorBizneoId[l.bizneo_org_id], pai_id: idPorBizneoId[l.bizneo_pai_id] || null }))
      .filter(u => u.id)
    await Promise.all(updatesPai.map(u =>
      supabase.from('trein_organograma').update({ pai_id: u.pai_id }).eq('id', u.id)
    ))

    const idsImportados = new Set(linhas.map(l => idPorBizneoId[l.bizneo_org_id]).filter(Boolean))
    const idsInativar = todos.filter(r => !idsImportados.has(r.id)).map(r => r.id)
    if (idsInativar.length) {
      const { error } = await supabase.from('trein_organograma').update({ ativo: false }).in('id', idsInativar)
      if (error) throw error
    }

    return { success: true, total: linhas.length, inativados: idsInativar.length }
  },

  getTreinCursos: async () => {
    const { data, error } = await supabase
      .from('trein_cursos')
      .select('*, cargos:trein_curso_cargos(*)')
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  createTreinCurso: async ({ nome, categoria_id, categoria_nome, sistema_id, sistema_nome, ativo, cargos }) => {
    const { data, error } = await supabase
      .from('trein_cursos')
      .insert([{
        nome: nome.trim().toUpperCase(),
        categoria_id: categoria_id || null,
        categoria_nome: categoria_nome || null,
        sistema_id: sistema_id || null,
        sistema_nome: sistema_nome || null,
        ativo: ativo ?? true,
      }])
      .select()
    if (error) throw error
    const curso = data?.[0]
    if (curso) await apiService.salvarTreinCursoVinculos(curso.id, cargos)
    return curso
  },

  updateTreinCurso: async (id, { nome, categoria_id, categoria_nome, sistema_id, sistema_nome, ativo, cargos }) => {
    const { data, error } = await supabase
      .from('trein_cursos')
      .update({
        nome: nome.trim().toUpperCase(),
        categoria_id: categoria_id || null,
        categoria_nome: categoria_nome || null,
        sistema_id: sistema_id || null,
        sistema_nome: sistema_nome || null,
        ativo: ativo ?? true,
        atualizado_em: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
    if (error) throw error
    await apiService.salvarTreinCursoVinculos(id, cargos)
    return data?.[0]
  },

  deleteTreinCurso: async (id) => {
    const { error } = await supabase.from('trein_cursos').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Substitui os cursos obrigatórios de um cargo (visão inversa: delete +
  // insert em lote de trein_curso_cargos filtrando por cargo_id)
  salvarTreinCargoCursos: async (cargoId, cargoNome, cursos) => {
    const { error: delErr } = await supabase.from('trein_curso_cargos').delete().eq('cargo_id', cargoId)
    if (delErr) throw delErr
    const linhas = (cursos || []).map(c => ({ curso_id: c.id, cargo_id: cargoId, cargo_nome: cargoNome || null, obrigatorio: c.obrigatorio ?? true }))
    if (linhas.length) {
      const { error } = await supabase.from('trein_curso_cargos').insert(linhas)
      if (error) throw error
    }
    return { success: true }
  },

  // Substitui os cargos vinculados a um curso — delete + insert em lote,
  // mesmo padrão do módulo RPA
  salvarTreinCursoVinculos: async (cursoId, cargos) => {
    const { error: delCargosErr } = await supabase.from('trein_curso_cargos').delete().eq('curso_id', cursoId)
    if (delCargosErr) throw delCargosErr
    const linhasCargos = (cargos || []).map(c => ({ curso_id: cursoId, cargo_id: c.id, cargo_nome: c.nome || null, obrigatorio: c.obrigatorio ?? true }))
    if (linhasCargos.length) {
      const { error } = await supabase.from('trein_curso_cargos').insert(linhasCargos)
      if (error) throw error
    }
    return { success: true }
  },

  // Ecossistema — "Minha Concessionária" (departamentos + sistemas de cada um,
  // todos ligados ao hub central fixo "Concessionária" no diagrama)
  getEcossistemaDepartamentos: async () => {
    const { data, error } = await supabase
      .from('ecossistema_departamentos')
      .select('*')
      .order('ordem', { ascending: true })
    if (error) throw error
    return data || []
  },

  createEcossistemaDepartamento: async ({ nome, sistemas, cor }) => {
    const { data, error } = await supabase
      .from('ecossistema_departamentos')
      .insert([{ nome: nome.trim(), sistemas: sistemas || [], cor: cor || null }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateEcossistemaDepartamento: async (id, { nome, sistemas, cor }) => {
    const { data, error } = await supabase
      .from('ecossistema_departamentos')
      .update({ nome: nome.trim(), sistemas: sistemas || [], cor: cor || null })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteEcossistemaDepartamento: async (id) => {
    const { error } = await supabase.from('ecossistema_departamentos').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ══════════════════════════════════════════
  // GESTÃO DE PROJETOS — AUDITORIA EXTERNA (Achados/Divergências/Plano de Ação)
  // ══════════════════════════════════════════

  // CICLOS DE AUDITORIA (Audit Engagement)
  getAuditExtCiclos: async () => {
    const { data, error } = await supabase
      .from('audext_ciclos')
      .select('*, proj_empresas:dim_empresas(id, empresa_fantasia, nome_empresa)')
      .order('criado_em', { ascending: false })
    if (error) throw error
    return data || []
  },
  createAuditExtCiclo: async (payload, userEmail) => {
    const { data, error } = await supabase
      .from('audext_ciclos')
      .insert([{ ...payload, criado_por: userEmail }])
      .select()
    if (error) throw error
    return data?.[0]
  },
  updateAuditExtCiclo: async (id, payload) => {
    const { data, error } = await supabase
      .from('audext_ciclos')
      .update(payload)
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },
  deleteAuditExtCiclo: async (id) => {
    const { error } = await supabase.from('audext_ciclos').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ACHADOS (Findings)
  getAuditExtAchados: async () => {
    const { data, error } = await supabase
      .from('audext_achados')
      .select('*, audext_ciclos(id, periodo_competencia, empresa_id, proj_empresas:dim_empresas(id, empresa_fantasia, nome_empresa)), audext_tipos_divergencia(id, nome)')
      .order('criado_em', { ascending: false })
    if (error) throw error
    return data || []
  },
  createAuditExtAchado: async (payload, userEmail) => {
    // numero_codigo não é mais preenchido no formulário — gera automaticamente
    // como sequência dentro do ciclo (ex: "#01", "#02"...).
    const { count } = await supabase
      .from('audext_achados')
      .select('id', { count: 'exact', head: true })
      .eq('ciclo_id', payload.ciclo_id)
    const numero_codigo = `#${String((count || 0) + 1).padStart(2, '0')}`
    const classificacao_risco = calcularRiscoPorValor(payload.total_apontado)
    const { data, error } = await supabase
      .from('audext_achados')
      .insert([{ ...payload, numero_codigo, classificacao_risco, criado_por: userEmail }])
      .select()
    if (error) throw error
    return data?.[0]
  },
  updateAuditExtAchado: async (id, payload) => {
    const extra = { ...payload, atualizado_em: new Date().toISOString() }
    if (payload.total_apontado !== undefined) extra.classificacao_risco = calcularRiscoPorValor(payload.total_apontado)
    const { data, error } = await supabase
      .from('audext_achados')
      .update(extra)
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },
  deleteAuditExtAchado: async (id) => {
    const { error } = await supabase.from('audext_achados').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // TIPOS DE AÇÃO (cadastro usado no Plano de Ação)
  getAuditExtTiposAcao: async () => {
    const { data, error } = await supabase.from('audext_tipos_acao').select('*').order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },
  createAuditExtTipoAcao: async ({ nome, ativo }) => {
    const { data, error } = await supabase.from('audext_tipos_acao').insert([{ nome, ativo: ativo ?? true }]).select()
    if (error) throw error
    return data?.[0]
  },
  updateAuditExtTipoAcao: async (id, { nome, ativo }) => {
    const { data, error } = await supabase.from('audext_tipos_acao').update({ nome, ativo: ativo ?? true }).eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },
  deleteAuditExtTipoAcao: async (id) => {
    const { error } = await supabase.from('audext_tipos_acao').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // TIPOS DE DIVERGÊNCIA (cadastro usado em Nova/Editar Divergência — em
  // Configurações > Cadastro de Tabelas > Auditoria Externa)
  getAuditExtTiposDivergencia: async () => {
    const { data, error } = await supabase.from('audext_tipos_divergencia').select('*').order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },
  createAuditExtTipoDivergencia: async ({ nome, ativo }) => {
    const { data, error } = await supabase.from('audext_tipos_divergencia').insert([{ nome, ativo: ativo ?? true }]).select()
    if (error) throw error
    return data?.[0]
  },
  updateAuditExtTipoDivergencia: async (id, { nome, ativo }) => {
    const { data, error } = await supabase.from('audext_tipos_divergencia').update({ nome, ativo: ativo ?? true }).eq('id', id).select()
    if (error) throw error
    return data?.[0]
  },
  deleteAuditExtTipoDivergencia: async (id) => {
    const { error } = await supabase.from('audext_tipos_divergencia').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Evidências (imagens) — bucket privado "auditoria-evidencias", controle de
  // upload/edição/exclusão feito pela aplicação (mesmo padrão do resto do módulo).
  uploadAuditExtEvidencia: async (pastaId, file) => {
    const ext = (file.name?.split('.').pop() || (file.type === 'image/png' ? 'png' : 'jpg')).toLowerCase()
    const path = `${pastaId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
    const { error } = await supabase.storage.from('auditoria-evidencias').upload(path, file, { contentType: file.type })
    if (error) throw error
    const { data } = supabase.storage.from('auditoria-evidencias').getPublicUrl(path)
    return data.publicUrl
  },
  removeAuditExtEvidencia: async (url) => {
    const marker = '/auditoria-evidencias/'
    const idx = url.indexOf(marker)
    if (idx === -1) return
    const path = decodeURIComponent(url.slice(idx + marker.length))
    await supabase.storage.from('auditoria-evidencias').remove([path])
  },
  // Bucket privado: converte as URLs salvas no banco em URLs assinadas (1h) para exibir.
  // Retorna { [urlSalva]: urlAssinada }.
  signAuditExtEvidencias: async (urls) => {
    const marker = '/auditoria-evidencias/'
    const itens = (urls || [])
      .map(url => ({ url, idx: url.indexOf(marker) }))
      .filter(i => i.idx !== -1)
      .map(i => ({ url: i.url, path: decodeURIComponent(i.url.slice(i.idx + marker.length).split('?')[0]) }))
    if (!itens.length) return {}
    const { data, error } = await supabase.storage.from('auditoria-evidencias').createSignedUrls(itens.map(i => i.path), 3600)
    if (error) throw error
    const mapa = {}
    itens.forEach((i, n) => { if (data[n]?.signedUrl) mapa[i.url] = data[n].signedUrl })
    return mapa
  },

  // PLANOS DE AÇÃO (Action Items)
  getAuditExtPlanosAcao: async () => {
    const { data, error } = await supabase
      .from('audext_planos_acao')
      .select('*, audext_achados(id, numero_codigo, titulo, classificacao_risco), proj_responsaveis(id, nome), proj_departamentos:dim_departamentos(id, nome:nome_departamento), audext_tipos_acao(id, nome), dim_empresas(id, empresa_fantasia, nome_empresa)')
      .order('criado_em', { ascending: false })
    if (error) throw error
    return data || []
  },
  createAuditExtPlanoAcao: async (payload) => {
    const { data, error } = await supabase
      .from('audext_planos_acao')
      .insert([payload])
      .select()
    if (error) throw error
    await atualizarValorCorrigidoAchado(payload.achado_id)
    await verificarFechamentoCiclo(await cicloIdDoAchado(payload.achado_id))
    return data?.[0]
  },
  updateAuditExtPlanoAcao: async (id, payload, userEmail) => {
    const extra = { ...payload, atualizado_em: new Date().toISOString() }
    if (payload.status === 'validado_auditoria') {
      extra.validado_em = new Date().toISOString()
      extra.validado_por = userEmail
    } else if (payload.status) {
      // Voltando de "Validado" (ou qualquer troca de status) — limpa o carimbo de validação.
      extra.validado_em = null
      extra.validado_por = null
    }
    const { data, error } = await supabase
      .from('audext_planos_acao')
      .update(extra)
      .eq('id', id)
      .select()
    if (error) throw error
    if (data?.[0]?.achado_id) {
      await atualizarValorCorrigidoAchado(data[0].achado_id)
      await verificarFechamentoCiclo(await cicloIdDoAchado(data[0].achado_id))
    }
    return data?.[0]
  },
  deleteAuditExtPlanoAcao: async (id) => {
    const { data: existente } = await supabase.from('audext_planos_acao').select('achado_id').eq('id', id).single()
    const { error } = await supabase.from('audext_planos_acao').delete().eq('id', id)
    if (error) throw error
    if (existente?.achado_id) {
      await atualizarValorCorrigidoAchado(existente.achado_id)
      await verificarFechamentoCiclo(await cicloIdDoAchado(existente.achado_id))
    }
    return { success: true }
  },

  // COPILOTO DE IA — chama o backend (adapter Gemini/OpenAI/Anthropic)
  diagnosticoAuditIA: async ({ achado }) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/audit-ai/diagnostico`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ achado }),
    })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || 'Erro ao gerar diagnóstico.')
    return body
  },

  // Governança — Grupo de Acessos (Dealer.net / MicroWork)
  getGovernancaGrupos: async () => {
    const { data, error } = await supabase
      .from('governanca_grupos_acesso')
      .select('*')
      .order('sistema', { ascending: true })
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  createGovernancaGrupo: async ({ nome, sistema, descricao, permissoes }) => {
    const { data, error } = await supabase
      .from('governanca_grupos_acesso')
      .insert([{ nome: nome.trim(), sistema, descricao: descricao?.trim() || null, permissoes: permissoes || [] }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateGovernancaGrupo: async (id, { nome, sistema, descricao, permissoes }) => {
    const { data, error } = await supabase
      .from('governanca_grupos_acesso')
      .update({ nome: nome.trim(), sistema, descricao: descricao?.trim() || null, permissoes: permissoes || [] })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteGovernancaGrupo: async (id) => {
    const { error } = await supabase.from('governanca_grupos_acesso').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Governança — Perfis de Acesso (matriz menu × perfil, por sistema)
  getGovernancaMenus: async (sistema) => {
    // Supabase/PostgREST limita a 1000 linhas por requisição por padrão —
    // o catálogo de menus (Dealer.net tem 2115 nós) passa disso, então
    // pagina em blocos até esgotar os resultados.
    const PAGE = 1000
    let inicio = 0
    let todos = []
    while (true) {
      const { data, error } = await supabase
        .from('governanca_menus')
        .select('*')
        .eq('sistema', sistema)
        .order('ordem', { ascending: true })
        .order('id', { ascending: true }) // desempate: só 'ordem' repete entre milhares de nós e a paginação duplicava/pulava linhas
        .range(inicio, inicio + PAGE - 1)
      if (error) throw error
      todos = todos.concat(data || [])
      if (!data || data.length < PAGE) break
      inicio += PAGE
    }
    return todos
  },

  // Aplica o plano de importação (RSG001/RSG003) no catálogo. `criar` vem com o pai antes do
  // filho (pai = id real ou tempId de outro item criado); `atualizar` = [{ id, campos }] (campos
  // pode trazer nome, ordem, tipo e pai_id — este também aceita tempId). A exclusão vai por
  // último e só dos topos dos ramos; os filhos saem por cascata. Não é atômico, mas é
  // idempotente: rodar a importação de novo termina o que faltou.
  aplicarImportacaoGovernancaMenus: async ({ sistema, criar, atualizar, excluirIds }) => {
    const idReal = new Map(criar.map(c => [c.tempId, crypto.randomUUID()]))
    const resolver = (id) => (id ? (idReal.get(id) || id) : null)
    const linhas = criar.map(c => ({
      id: idReal.get(c.tempId),
      sistema,
      pai_id: resolver(c.pai),
      nome: c.nome.trim(),
      ordem: c.ordem || 0,
      codigo: c.codigo,
      tipo: c.tipo,
    }))
    for (let i = 0; i < linhas.length; i += 500) {
      const { error } = await supabase.from('governanca_menus').insert(linhas.slice(i, i + 500))
      if (error) throw error
    }
    for (let i = 0; i < atualizar.length; i += 25) {
      await Promise.all(atualizar.slice(i, i + 25).map(async (u) => {
        const patch = { ...u.campos }
        if ('pai_id' in patch) patch.pai_id = resolver(patch.pai_id)
        const { error } = await supabase.from('governanca_menus').update(patch).eq('id', u.id)
        if (error) throw error
      }))
    }
    for (let i = 0; i < excluirIds.length; i += 200) {
      const { error } = await supabase.from('governanca_menus').delete().in('id', excluirIds.slice(i, i + 200))
      if (error) throw error
    }
    return { criados: linhas.length, atualizados: atualizar.length, excluidos: excluirIds.length }
  },

  getGovernancaPerfis: async (sistema) => {
    const { data, error } = await supabase
      .from('governanca_perfis')
      .select('*')
      .eq('sistema', sistema)
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  createGovernancaPerfil: async ({ sistema, nome, descricao }) => {
    const { data, error } = await supabase
      .from('governanca_perfis')
      .insert([{ sistema, nome: nome.trim(), descricao: descricao?.trim() || null }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateGovernancaPerfil: async (id, { nome, descricao }) => {
    const { data, error } = await supabase
      .from('governanca_perfis')
      .update({ nome: nome.trim(), descricao: descricao?.trim() || null })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteGovernancaPerfil: async (id) => {
    const { error } = await supabase.from('governanca_perfis').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Retorna todos os pares (grupo_id, menu_id) marcados para os grupos informados
  getGovernancaGrupoMenus: async (grupoIds) => {
    if (!grupoIds || grupoIds.length === 0) return []
    // Pagina (limite de 1000 linhas por requisição) com ordem estável — um grupo com muitos
    // menus marcados passa disso e as marcações do final simplesmente não apareciam.
    const PAGE = 1000
    let inicio = 0
    let todos = []
    while (true) {
      const { data, error } = await supabase
        .from('governanca_grupo_menus')
        .select('grupo_id, menu_id')
        .in('grupo_id', grupoIds)
        .order('grupo_id', { ascending: true })
        .order('menu_id', { ascending: true })
        .range(inicio, inicio + PAGE - 1)
      if (error) throw error
      todos = todos.concat(data || [])
      if (!data || data.length < PAGE) break
      inicio += PAGE
    }
    return todos
  },

  marcarGovernancaGrupoMenu: async (grupoId, menuId) => {
    const { error } = await supabase
      .from('governanca_grupo_menus')
      .upsert([{ grupo_id: grupoId, menu_id: menuId }], { onConflict: 'grupo_id,menu_id' })
    if (error) throw error
    return { success: true }
  },

  desmarcarGovernancaGrupoMenu: async (grupoId, menuId) => {
    const { error } = await supabase
      .from('governanca_grupo_menus')
      .delete()
      .eq('grupo_id', grupoId)
      .eq('menu_id', menuId)
    if (error) throw error
    return { success: true }
  },

  // ── TruckPag — Conciliação de Contas a Receber ──────────────────────────

  getTruckPagTitulos: async () => {
    const { data, error } = await supabase
      .from('truckpag_titulos')
      .select('*')
      .order('titulo_data_venc', { ascending: true })
    if (error) throw error
    // A coluna "Atr." do RFN003 (dias em atraso) não é confiável — fica em 0 pra títulos já
    // vencidos —, então os dias em atraso e o is_vencido são recalculados aqui a partir da data
    // de vencimento: positivo = vencido há N dias, 0 = vence hoje, negativo = a vencer.
    const agora = new Date()
    const hojeUtc = Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate())
    return (data || []).map(t => {
      const m = String(t.titulo_data_venc ?? '').match(/^(\d{4})-(\d{2})-(\d{2})/)
      if (!m) return t
      const dias = Math.round((hojeUtc - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86400000)
      return { ...t, titulo_dias_atraso: dias, is_vencido: dias > 0 }
    })
  },

  // Títulos já exportados em "Exportar Baixa" (tabela separada, não é recriada no sync diário).
  getTruckPagBaixasTitulos: async () => {
    const { data, error } = await supabase.from('truckpag_baixas_titulos').select('titulo_codigo, baixado_em')
    if (error) throw error
    return data || []
  },

  // registros: [{ titulo_codigo, titulo_numero }]
  registrarTruckPagBaixas: async (registros) => {
    if (!registros || registros.length === 0) return { success: true }
    const { error } = await supabase
      .from('truckpag_baixas_titulos')
      .upsert(registros.map(r => ({ ...r, baixado_em: new Date().toISOString() })), { onConflict: 'titulo_codigo' })
    if (error) throw error
    return { success: true }
  },

  // ── Contas a Receber HONDA — anotações manuais por título ───────────────────
  getHondaAnotacoes: async () => {
    const { data, error } = await supabase.from('honda_contas_receber_anotacoes').select('*')
    if (error) throw error
    return data || []
  },

  // registro: { chave, categoria, empresa, documento, parcela, nota_fiscal, numero_sg, numero_sinistro, data_envio, status_id, situacao }
  salvarHondaAnotacao: async (registro) => {
    const { error } = await supabase
      .from('honda_contas_receber_anotacoes')
      .upsert({ ...registro, atualizado_em: new Date().toISOString() }, { onConflict: 'chave' })
    if (error) throw error
    return { success: true }
  },

  getHondaStatus: async () => {
    const { data, error } = await supabase
      .from('honda_contas_receber_status')
      .select('*')
      .order('ordem', { ascending: true })
      .order('nome', { ascending: true })
    if (error) throw error
    return data || []
  },

  // status: { id?, nome, cor, ordem, ativo }
  salvarHondaStatus: async (status) => {
    const { id, ...campos } = status
    const q = supabase.from('honda_contas_receber_status')
    const { error } = id ? await q.update(campos).eq('id', id) : await q.insert(campos)
    if (error) throw error
    return { success: true }
  },

  excluirHondaStatus: async (id) => {
    const { error } = await supabase.from('honda_contas_receber_status').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Apaga as anotações cujo título não consta mais na API (pago/baixado). Recebe as chaves ainda em aberto.
  limparHondaAnotacoesBaixadas: async (chavesEmAberto) => {
    const emAberto = new Set(chavesEmAberto)
    const { data, error } = await supabase.from('honda_contas_receber_anotacoes').select('chave')
    if (error) throw error
    const obsoletas = (data || []).map(r => r.chave).filter(c => !emAberto.has(c))
    for (let i = 0; i < obsoletas.length; i += 100) {
      const { error: errDel } = await supabase
        .from('honda_contas_receber_anotacoes')
        .delete()
        .in('chave', obsoletas.slice(i, i + 100))
      if (errDel) throw errDel
    }
    return { removidas: obsoletas.length }
  },

  getTruckPagCreditos: async () => {
    const { data, error } = await supabase
      .from('truckpag_creditos_nao_identificados')
      .select('*')
      .order('data_caixa', { ascending: false })
    if (error) throw error
    return data || []
  },

  getTruckPagRepasses: async (filtros = {}) => {
    // Supabase/PostgREST limita a 1000 linhas por requisição por padrão — o histórico de
    // repasses já passa bem disso (~6 mil linhas), então pagina em blocos até esgotar.
    // Pagina por CURSOR (id > último visto), não por OFFSET: com OFFSET, cada página reavalia a
    // política de RLS (checa permissão de menu) em todas as linhas já puladas também — na página
    // 5 isso já significa reavaliar ~5000 linhas de novo, e o SELECT estourava o statement_timeout
    // (8s) assim que a tabela passou de uns milhares de linhas. Por cursor, cada página só avalia
    // as linhas que ela de fato traz. A ordenação por `id` não importa pra tela (ela reordena por
    // data/empresa do jeito que quiser depois).
    const PAGE = 1000
    let ultimoId = null
    let todos = []
    while (true) {
      let q = supabase.from('truckpag_repasses').select('*').order('id', { ascending: true }).limit(PAGE)
      if (ultimoId) q = q.gt('id', ultimoId)
      if (filtros.dataInicio) q = q.gte('data_pagamento', filtros.dataInicio)
      if (filtros.dataFim) q = q.lte('data_pagamento', filtros.dataFim)
      const { data, error } = await q
      if (error) throw error
      todos = todos.concat(data || [])
      if (!data || data.length < PAGE) break
      ultimoId = data[data.length - 1].id
    }
    return todos
  },

  // Apaga TUDO de uma tabela TruckPag em lotes pequenos (por id), em vez de um DELETE só pra
  // tabela inteira. Motivo: a política de RLS (checagem de permissão por menu) é reavaliada
  // linha a linha também num DELETE — um "delete tudo" numa tabela de milhares de linhas (ex.:
  // truckpag_repasses, ~6 mil) estourava o statement_timeout (8s) sozinho, antes mesmo de inserir
  // nada de novo. Em lotes de 500, cada DELETE individual fica bem abaixo do limite.
  limparTabelaTruckPag: async (tabela) => {
    while (true) {
      const { data, error } = await supabase.from(tabela).select('id').order('id', { ascending: true }).limit(500)
      if (error) throw error
      if (!data || data.length === 0) break
      const { error: delError } = await supabase.from(tabela).delete().in('id', data.map(r => r.id))
      if (delError) throw delError
    }
  },

  // truckpag_titulos e truckpag_creditos_nao_identificados são um "retrato" do momento
  // (relatório de posição) — cada importação substitui o conteúdo inteiro da tabela,
  // em vez de casar linha a linha contra o que já existe.
  importarTruckPagTitulos: async (linhas) => {
    await apiService.limparTabelaTruckPag('truckpag_titulos')
    const CHUNK = 500
    for (let i = 0; i < linhas.length; i += CHUNK) {
      const { error } = await supabase.from('truckpag_titulos').insert(linhas.slice(i, i + CHUNK))
      if (error) throw error
    }
    return { success: true, total: linhas.length }
  },

  importarTruckPagCreditos: async (linhas) => {
    await apiService.limparTabelaTruckPag('truckpag_creditos_nao_identificados')
    const CHUNK = 500
    for (let i = 0; i < linhas.length; i += CHUNK) {
      const { error } = await supabase.from('truckpag_creditos_nao_identificados').insert(linhas.slice(i, i + CHUNK))
      if (error) throw error
    }
    return { success: true, total: linhas.length }
  },

  // truckpag_repasses também virou snapshot (substitui tudo a cada "Atualizar do SharePoint") —
  // o arquivo contas-receber-daf.xlsx já traz o histórico acumulado inteiro a cada leitura (não só
  // as novidades), então não tem por que manter via upsert: mais simples é limpar e inserir de
  // novo, igual títulos/créditos, e garante que baixa/exclusão feita direto na planilha também
  // reflete aqui (upsert nunca removia linha que sumiu da fonte).
  importarTruckPagRepasses: async (linhas) => {
    await apiService.limparTabelaTruckPag('truckpag_repasses')
    const CHUNK = 500
    for (let i = 0; i < linhas.length; i += CHUNK) {
      const { error } = await supabase.from('truckpag_repasses').insert(linhas.slice(i, i + CHUNK))
      if (error) throw error
    }
    return { success: true, total: linhas.length }
  },

  // ── TruckPag — Configurações (Tipo de Saldo) ────────────────────────────

  getTruckPagTiposSaldo: async () => {
    const { data, error } = await supabase
      .from('truckpag_config_tipos_saldo')
      .select('*')
      .order('texto', { ascending: true })
    if (error) throw error
    return data || []
  },

  createTruckPagTipoSaldo: async (texto) => {
    const { data, error } = await supabase
      .from('truckpag_config_tipos_saldo')
      .insert([{ texto: texto.trim() }])
      .select()
    if (error) throw error
    return data?.[0]
  },

  updateTruckPagTipoSaldo: async (id, campos) => {
    const { data, error } = await supabase
      .from('truckpag_config_tipos_saldo')
      .update({ ...campos, atualizado_em: new Date().toISOString() })
      .eq('id', id)
      .select()
    if (error) throw error
    return data?.[0]
  },

  deleteTruckPagTipoSaldo: async (id) => {
    const { error } = await supabase.from('truckpag_config_tipos_saldo').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Tolerância de valor pra vincular Repasse x Crédito (linha única, editada in-place).
  getTruckPagToleranciaConciliacao: async () => {
    const { data, error } = await supabase
      .from('truckpag_config_conciliacao')
      .select('*')
      .limit(1)
      .maybeSingle()
    if (error) throw error
    return data?.tolerancia_valor ?? 0.02
  },

  updateTruckPagToleranciaConciliacao: async (valor) => {
    const { data: existente, error: selError } = await supabase
      .from('truckpag_config_conciliacao')
      .select('id')
      .limit(1)
      .maybeSingle()
    if (selError) throw selError
    if (existente) {
      const { error } = await supabase
        .from('truckpag_config_conciliacao')
        .update({ tolerancia_valor: valor, atualizado_em: new Date().toISOString() })
        .eq('id', existente.id)
      if (error) throw error
    } else {
      const { error } = await supabase.from('truckpag_config_conciliacao').insert([{ tolerancia_valor: valor }])
      if (error) throw error
    }
    return { success: true }
  },

  // Tolerância de diferença de taxa — compara (Saldo do título - Valor Recebido do repasse) com o
  // Valor Taxa esperado, no detalhe do título dentro de Repasses TruckPag (mesma linha única acima).
  getTruckPagToleranciaTaxa: async () => {
    const { data, error } = await supabase
      .from('truckpag_config_conciliacao')
      .select('*')
      .limit(1)
      .maybeSingle()
    if (error) throw error
    return data?.tolerancia_taxa ?? 0.50
  },

  updateTruckPagToleranciaTaxa: async (valor) => {
    const { data: existente, error: selError } = await supabase
      .from('truckpag_config_conciliacao')
      .select('id')
      .limit(1)
      .maybeSingle()
    if (selError) throw selError
    if (existente) {
      const { error } = await supabase
        .from('truckpag_config_conciliacao')
        .update({ tolerancia_taxa: valor, atualizado_em: new Date().toISOString() })
        .eq('id', existente.id)
      if (error) throw error
    } else {
      const { error } = await supabase.from('truckpag_config_conciliacao').insert([{ tolerancia_taxa: valor }])
      if (error) throw error
    }
    return { success: true }
  },

  // CONTROLADORIA — DRE (linhas), Plano de Contas e Centros de Resultado (tabelas ctb_*; o
  // Power BI lê pelas views vw_ctb_*, ver supabase/migrations/controladoria.sql).
  getCtbDreLinhas: async () => {
    const { data, error } = await supabase.from('ctb_dre_linhas').select('*').order('ordem').order('codigo_grupo')
    if (error) throw error
    return data || []
  },
  // Linha da DRE: CodGrupoDRE (codigo_grupo), Conta Gerencial (descricao), Tipo A/ST/PCT/NA, Descrição, Fórmula.
  salvarCtbDreLinha: async (id, { codigo_grupo, ordem, descricao, tipo, sinal, destaque, ativo, descricao_detalhe, formula }) => {
    const payload = {
      codigo_grupo: codigo_grupo === '' || codigo_grupo == null ? null : Number(codigo_grupo),
      ordem: Number(ordem) || 0, descricao: descricao.trim(), tipo, sinal: Number(sinal) === -1 ? -1 : 1,
      destaque: !!destaque, ativo: ativo ?? true,
      descricao_detalhe: (descricao_detalhe || '').trim() || null, formula: (formula || '').trim() || null,
    }
    const query = id
      ? supabase.from('ctb_dre_linhas').update(payload).eq('id', id)
      : supabase.from('ctb_dre_linhas').insert([payload])
    const { data, error } = await query.select()
    if (error) throw error
    return data?.[0]
  },
  deleteCtbDreLinha: async (id) => {
    const { error } = await supabase.from('ctb_dre_linhas').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Paginado: um plano do Dealer.net sozinho passa de 1.000 contas (limite por requisição do Supabase).
  // Desempenho (02/12/2026): a 1ª página já traz o total; as demais são buscadas todas ao mesmo tempo
  // (antes iam uma depois da outra — 11 idas ao banco em sequência para o plano de todas as empresas).
  getCtbPlanoContas: async (empresaId) => {
    const PAGE = 1000
    const pagina = (de, comTotal) => {
      let q = supabase.from('ctb_plano_contas').select('*', comTotal ? { count: 'exact' } : undefined).order('codigo').order('id')
      if (empresaId) q = q.eq('empresa_id', empresaId)
      return q.range(de, de + PAGE - 1)
    }
    const { data: primeira, count, error } = await pagina(0, true)
    if (error) throw error
    const total = count ?? (primeira?.length || 0)
    const resto = []
    for (let de = PAGE; de < total; de += PAGE) resto.push(pagina(de, false))
    const outras = await Promise.all(resto)
    for (const r of outras) if (r.error) throw r.error
    return [...(primeira || []), ...outras.flatMap(r => r.data || [])]
  },
  // Plano de Contas › Atualizar do SharePoint: qual arquivo da pasta atende quais empresas + última atualização.
  getCtbPlanoContasArquivos: async () => {
    const { data, error } = await supabase.from('ctb_plano_contas_arquivos').select('*').order('arquivo')
    if (error) throw error
    return data || []
  },
  // Cria ou altera o vínculo de um arquivo (pelo nome) — campos: empresa_ids, ultima_atualizacao, arquivo_modificado_em, atualizado_por.
  salvarCtbPlanoContasArquivo: async (arquivo, campos) => {
    const { data, error } = await supabase.from('ctb_plano_contas_arquivos')
      .upsert({ arquivo, ...campos }, { onConflict: 'arquivo' }).select().single()
    if (error) throw error
    return data
  },
  // Arquivos "…planoconta…" da pasta Banco de Dados - Contabilidade/1 - Plano de Contas (via backend).
  // conteudo=true traz também o arquivo em base64; sem ele, só nome e data (leve, para o aviso de atualização).
  getArquivosPlanoContasSharePoint: async (conteudo = false) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/ctb-plano-contas/arquivos${conteudo ? '?conteudo=1' : ''}`)
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || `Erro ao ler a pasta do Plano de Contas no SharePoint (HTTP ${res.status})`)
    return body
  },
  // Importação: insere em lote e devolve as linhas criadas (com id), pra resolver a conta pai do nível seguinte.
  inserirCtbPlanoContasLote: async (linhas) => {
    const criadas = []
    for (let i = 0; i < linhas.length; i += 500) {
      const { data, error } = await supabase.from('ctb_plano_contas').insert(linhas.slice(i, i + 500)).select()
      if (error) throw error
      criadas.push(...(data || []))
    }
    return criadas
  },
  // Atualiza só os campos informados (a importação não mexe em Linha da DRE nem em Ativo).
  atualizarCtbPlanoConta: async (id, campos) => {
    const { error } = await supabase.from('ctb_plano_contas').update(campos).eq('id', id)
    if (error) throw error
  },
  // Contas com o mesmo código em outras empresas (De Para / Cód. Grupo DRE valem pelo código, como no Power BI). Balanço fica de fora.
  // tipo: ANALITICA (De Para) ou SINTETICA (Cód. Grupo DRE da conta logo acima das analíticas).
  getCtbContasMesmoCodigo: async (codigo, tipo = 'ANALITICA') => {
    const { data, error } = await supabase.from('ctb_plano_contas').select('id, empresa_id, codigo, descricao').eq('tipo', tipo).eq('codigo', codigo).or('demonstrativo.is.null,demonstrativo.neq.BALANCO')
    if (error) throw error
    return data || []
  },
  // Cód. Grupo DRE (linha_dre_id) em várias contas de uma vez — seleção em lote no Plano de Contas. null = tira o vínculo.
  definirCtbLinhaDreContas: async (ids, linhaDreId) => {
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await supabase.from('ctb_plano_contas').update({ linha_dre_id: linhaDreId || null }).in('id', ids.slice(i, i + 200))
      if (error) throw error
    }
  },
  // Tipo de Conta (DRE / BALANCO) em várias contas de uma vez — usado pra descer o valor de uma sintética às filhas.
  definirCtbDemonstrativo: async (ids, demonstrativo) => {
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await supabase.from('ctb_plano_contas').update({ demonstrativo: demonstrativo || null }).in('id', ids.slice(i, i + 200))
      if (error) throw error
    }
  },
  salvarCtbPlanoConta: async (id, { empresa_id, codigo, descricao, tipo, natureza, conta_pai_id, linha_dre_id, conta_reduzida, conta_referencial, demonstrativo, ativo, cr_visual_id }) => {
    const payload = {
      codigo: codigo.trim(), descricao: descricao.trim(), tipo, natureza,
      conta_pai_id: conta_pai_id || null, linha_dre_id: linha_dre_id || null, ativo: ativo ?? true,
      conta_reduzida: conta_reduzida?.trim() || null, conta_referencial: conta_referencial?.trim() || null,
      demonstrativo: demonstrativo || null,
    }
    if (empresa_id !== undefined) payload.empresa_id = empresa_id || null
    if (cr_visual_id !== undefined) payload.cr_visual_id = cr_visual_id || null // Centro de Resultado (PARA) padrão da conta (orçamento)
    const query = id
      ? supabase.from('ctb_plano_contas').update(payload).eq('id', id)
      : supabase.from('ctb_plano_contas').insert([payload])
    const { data, error } = await query.select()
    if (error) throw error
    return data?.[0]
  },
  deleteCtbPlanoConta: async (id) => {
    const { error } = await supabase.from('ctb_plano_contas').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // Cada centro vem com empresa_ids (tabela ctb_centro_resultado_empresas: uma linha por centro × empresa).
  getCtbCentrosResultado: async () => {
    const { data, error } = await supabase.from('ctb_centros_resultado').select('*, ctb_centro_resultado_empresas(empresa_id)').order('codigo')
    if (error) throw error
    return (data || []).map(({ ctb_centro_resultado_empresas: vinc, ...c }) => ({ ...c, empresa_ids: (vinc || []).map(v => v.empresa_id) }))
  },
  // Deixa o centro ligado exatamente a estas empresas (remove as desmarcadas, cria as novas).
  definirEmpresasCtbCentro: async (centroId, empresaIds) => {
    const { data: atuais, error } = await supabase.from('ctb_centro_resultado_empresas').select('empresa_id').eq('centro_resultado_id', centroId)
    if (error) throw error
    const ja = new Set((atuais || []).map(a => a.empresa_id))
    const remover = [...ja].filter(id => !empresaIds.includes(id))
    const incluir = empresaIds.filter(id => !ja.has(id))
    if (remover.length) {
      const { error: e1 } = await supabase.from('ctb_centro_resultado_empresas').delete().eq('centro_resultado_id', centroId).in('empresa_id', remover)
      if (e1) throw e1
    }
    if (incluir.length) {
      const { error: e2 } = await supabase.from('ctb_centro_resultado_empresas').insert(incluir.map(empresa_id => ({ centro_resultado_id: centroId, empresa_id })))
      if (e2) throw e2
    }
  },
  // Exclusão em lote (ctb_centro_resultado_empresas e ctb_orcamento caem junto por ON DELETE CASCADE).
  deleteCtbCentrosResultadoLote: async (ids) => {
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await supabase.from('ctb_centros_resultado').delete().in('id', ids.slice(i, i + 200))
      if (error) throw error
    }
  },
  // Lote: mesmo Centro de Resultado (Visual) em vários centros (null remove o vínculo).
  definirCrVisualCtbCentros: async (ids, crVisualId) => {
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await supabase.from('ctb_centros_resultado').update({ cr_visual_id: crVisualId || null }).in('id', ids.slice(i, i + 200))
      if (error) throw error
    }
  },
  // Lote de empresas em vários centros. modo: 'acrescentar' (mantém as atuais), 'substituir'
  // (fica só com as marcadas) ou 'remover' (tira as marcadas).
  definirEmpresasCtbCentrosLote: async (centroIds, empresaIds, modo) => {
    for (let i = 0; i < centroIds.length; i += 100) {
      const lote = centroIds.slice(i, i + 100)
      if (modo === 'substituir' || modo === 'remover') {
        let q = supabase.from('ctb_centro_resultado_empresas').delete().in('centro_resultado_id', lote)
        if (modo === 'remover') q = q.in('empresa_id', empresaIds)
        else if (empresaIds.length) q = q.not('empresa_id', 'in', `(${empresaIds.join(',')})`)
        const { error } = await q
        if (error) throw error
      }
      if (modo !== 'remover' && empresaIds.length) {
        const linhas = lote.flatMap(centro_resultado_id => empresaIds.map(empresa_id => ({ centro_resultado_id, empresa_id })))
        const { error } = await supabase.from('ctb_centro_resultado_empresas')
          .upsert(linhas, { onConflict: 'centro_resultado_id,empresa_id', ignoreDuplicates: true })
        if (error) throw error
      }
    }
  },
  // Só acrescenta empresas (importação): nunca remove as que o centro já tem.
  vincularEmpresasCtbCentro: async (centroId, empresaIds) => {
    if (!empresaIds.length) return
    const { error } = await supabase.from('ctb_centro_resultado_empresas')
      .upsert(empresaIds.map(empresa_id => ({ centro_resultado_id: centroId, empresa_id })), { onConflict: 'centro_resultado_id,empresa_id', ignoreDuplicates: true })
    if (error) throw error
  },
  salvarCtbCentroResultado: async (id, { codigo, descricao, sistema_id, sigla, cr_visual_id, ativo }) => {
    const payload = { codigo: codigo.trim(), descricao: descricao.trim(), sistema_id: sistema_id || null, sigla: (sigla || '').trim() || null, ativo: ativo ?? true }
    // Importação não envia cr_visual_id: só grava quando vier do formulário.
    if (cr_visual_id !== undefined) payload.cr_visual_id = cr_visual_id || null
    const query = id
      ? supabase.from('ctb_centros_resultado').update(payload).eq('id', id)
      : supabase.from('ctb_centros_resultado').insert([payload])
    const { data, error } = await query.select()
    if (error) throw error
    return data?.[0]
  },
  deleteCtbCentroResultado: async (id) => {
    const { error } = await supabase.from('ctb_centros_resultado').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  getCtbCrVisuais: async () => {
    const { data, error } = await supabase.from('ctb_cr_visuais').select('*')
    if (error) throw error
    return (data || []).sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }))
  },
  salvarCtbCrVisual: async (id, { codigo, descricao, ativo }) => {
    // Centro de Resultado (Visual) é sempre gravado em maiúsculas.
    const payload = { codigo: codigo.trim().toUpperCase(), descricao: descricao.trim().toUpperCase(), ativo: ativo ?? true }
    const query = id
      ? supabase.from('ctb_cr_visuais').update(payload).eq('id', id)
      : supabase.from('ctb_cr_visuais').insert([payload])
    const { data, error } = await query.select()
    if (error) throw error
    return data?.[0]
  },
  deleteCtbCrVisual: async (id) => {
    const { error } = await supabase.from('ctb_cr_visuais').delete().eq('id', id)
    if (error) throw error
    return { success: true }
  },

  // ==================== GESTÃO › ORÇAMENTOS ====================
  // Linhas do orçamento de uma empresa (empresa × conta × centro), com os valores do ano. Paginado.
  getCtbOrcamentoLinhas: async (empresaId, ano) => {
    const PAGE = 1000
    const todas = []
    for (let de = 0; ; de += PAGE) {
      const { data, error } = await supabase.from('ctb_orcamento_linhas')
        .select('id, empresa_id, conta_id, conta_codigo, conta_descricao, cr_visual_id, centro_texto, grupo_arquivo, ordem, ctb_orcamento_valores(id, competencia, valor, atualizado_por, atualizado_em)')
        .eq('empresa_id', empresaId)
        .gte('ctb_orcamento_valores.competencia', `${ano}-01-01`)
        .lte('ctb_orcamento_valores.competencia', `${ano}-12-31`)
        .order('ordem').order('id')
        .range(de, de + PAGE - 1)
      if (error) throw error
      todas.push(...(data || []))
      if (!data || data.length < PAGE) break
    }
    return todas
  },
  // Anos que têm valor de orçamento (para o seletor de ano).
  getCtbOrcamentoAnos: async () => {
    const anos = new Set()
    for (const lado of ['asc', 'desc']) {
      const { data, error } = await supabase.from('ctb_orcamento_valores').select('competencia').order('competencia', { ascending: lado === 'asc' }).limit(1)
      if (error) throw error
      if (data?.[0]) anos.add(Number(data[0].competencia.slice(0, 4)))
    }
    const [min, max] = [Math.min(...anos), Math.max(...anos)]
    return anos.size ? Array.from({ length: max - min + 1 }, (_, i) => min + i) : []
  },
  // Valor de um mês: grava (upsert) ou, vazio/zero, apaga.
  salvarCtbOrcamentoValor: async (linhaId, competencia, valor, usuario) => {
    const n = Number(valor)
    if (!Number.isFinite(n) || n === 0) {
      const { error } = await supabase.from('ctb_orcamento_valores').delete().eq('linha_id', linhaId).eq('competencia', competencia)
      if (error) throw error
      return null
    }
    const { data, error } = await supabase.from('ctb_orcamento_valores')
      .upsert({ linha_id: linhaId, competencia, valor: n, atualizado_por: usuario || null, atualizado_em: new Date().toISOString() }, { onConflict: 'linha_id,competencia' })
      .select().single()
    if (error) throw error
    return data
  },
  // Centro de Resultado (PARA) só desta linha do orçamento.
  // ==================== GESTÃO › DRE GERENCIAL ====================
  // (getCtbRealizado / getCtbOrcamentoPeriodo em páginas de 1.000 foram retirados em 02/12/2026: estouravam o tempo do
  // banco. Use getCtbDreDados, que traz realizado + orçado + plano numa chamada só.)
  // DRE Gerencial: realizado + orçado + plano de contas do período numa chamada só. Função ctb_dre_dados_compacto
  // (07/12/2026): cada conta/centro vem uma vez, com os meses em listas (~1/3 do tamanho); aqui volta a uma linha por mês.
  // soRealizado = true (Planejamento): não traz orçado nem plano de contas.
  getCtbDreDados: async (empresaIds, de, ate, { soRealizado = false } = {}) => {
    const { data, error } = await supabase.rpc('ctb_dre_dados_compacto', { p_empresas: empresaIds, p_de: de, p_ate: ate, p_so_realizado: soRealizado })
    if (error) throw error
    const empresaDe = (pos) => empresaIds[pos - 1] // posição começa em 1
    const competenciaDe = (m) => `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}-01` // m = ano*12 + (mês-1)
    return {
      realizado: (data?.realizado || []).flatMap(([e, conta_digitos, centro_texto, meses, valores]) =>
        meses.map((m, i) => ({ empresa_id: empresaDe(e), competencia: competenciaDe(m), conta_digitos, centro_texto, valor: valores[i] }))),
      orcado: (data?.orcado || []).flatMap(([e, conta_id, cr_visual_id, meses, valores]) => {
        const linha = { empresa_id: empresaDe(e), conta_id, cr_visual_id }
        return meses.map((m, i) => ({ competencia: competenciaDe(m), valor: valores[i], ctb_orcamento_linhas: linha }))
      }),
      contas: (data?.contas || []).map(([id, e, codigo, descricao, tipo, conta_pai_id, linha_dre_id, cr_visual_id, demonstrativo]) => ({ id, empresa_id: empresaDe(e), codigo, descricao, tipo, conta_pai_id, linha_dre_id, cr_visual_id, demonstrativo })),
    }
  },
  // Código da conta como veio no Razão (com pontos), para o aviso de contas fora do Plano de Contas na DRE.
  // pares = [{ empresa_id, digitos }] → Map 'empresa|digitos' → código
  getCtbRazaoCodigos: async (pares) => {
    const out = new Map()
    const porEmpresa = new Map()
    for (const p of pares) porEmpresa.set(p.empresa_id, [...(porEmpresa.get(p.empresa_id) || []), p.digitos])
    for (const [empresaId, digitos] of porEmpresa) {
      const { data, error } = await supabase.from('ctb_realizado').select('conta_digitos, conta_codigo')
        .eq('empresa_id', empresaId).in('conta_digitos', [...new Set(digitos)]).limit(500)
      if (error) throw error
      for (const r of data || []) out.set(empresaId + '|' + r.conta_digitos, r.conta_codigo)
    }
    return out
  },
  // Arquivos do Razão das empresas (para o alerta de meses repetidos / arquivos duplicados na DRE Gerencial).
  getCtbRazaoArquivos: async (empresaIds) => {
    const { data, error } = await supabase.from('ctb_realizado_arquivos')
      .select('caminho, nome, empresa_id, competencia, meses_outros')
      .in('empresa_id', empresaIds).neq('caminho', '__trava_leitura__')
    if (error) throw error
    return data || []
  },
  // Data da última leitura do Livro Razão ("Data da Atualização").
  getCtbRealizadoUltimaLeitura: async () => {
    const { data, error } = await supabase.from('ctb_realizado_arquivos').select('processado_em').neq('caminho', '__trava_leitura__').order('processado_em', { ascending: false, nullsFirst: false }).limit(1)
    if (error) throw error
    return data?.[0]?.processado_em || null
  },
  // Leitura do Livro Razão no SharePoint (backend; só lê os arquivos).
  sincronizarCtbRealizado: async (forcar = false) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/ctb-realizado/sincronizar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ forcar }) })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || `Erro ao iniciar a leitura do Livro Razão (HTTP ${res.status})`)
    return body
  },
  statusCtbRealizado: async () => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const res = await fetch(`${backendUrl}/api/ctb-realizado/status`)
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || `Erro ao consultar a leitura do Livro Razão (HTTP ${res.status})`)
    return body
  },
  // Lançamentos de uma conta no período (Detalhe da conta) — lidos na hora dos arquivos do Razão.
  getCtbLancamentosConta: async ({ empresaIds, de, ate, conta }) => {
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001'
    const qs = new URLSearchParams({ empresas: empresaIds.join(','), de, ate, conta })
    const res = await fetch(`${backendUrl}/api/ctb-realizado/lancamentos?${qs}`)
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || `Erro ao ler os lançamentos (HTTP ${res.status})`)
    return body.lancamentos || []
  },

  // Planejamento: grava vários meses de uma linha existente de uma vez (atalhos Copiar Real / Aplicar %).
  // valores = { 'AAAA-MM-01': número }; zero apaga o mês.
  salvarCtbOrcamentoValoresLinha: async (linhaId, valores, usuario) => {
    const agora = new Date().toISOString()
    const gravar = Object.entries(valores).filter(([, v]) => Number(v) !== 0).map(([competencia, v]) => ({ linha_id: linhaId, competencia, valor: Number(v), atualizado_por: usuario || null, atualizado_em: agora }))
    const apagar = Object.entries(valores).filter(([, v]) => Number(v) === 0).map(([c]) => c)
    if (gravar.length) {
      const { error } = await supabase.from('ctb_orcamento_valores').upsert(gravar, { onConflict: 'linha_id,competencia' })
      if (error) throw error
    }
    if (apagar.length) {
      const { error } = await supabase.from('ctb_orcamento_valores').delete().eq('linha_id', linhaId).in('competencia', apagar)
      if (error) throw error
    }
  },
  // Incluir conta no orçamento pela tela: cria a linha (empresa × conta × centro) e grava os meses com valor.
  // valores = { 'AAAA-MM-01': número }. Sem nenhum valor não grava (linha vazia não fica no banco).
  incluirCtbOrcamentoLinha: async ({ empresaId, conta, crVisual, valores }, usuario) => {
    const meses = Object.entries(valores || {}).filter(([, v]) => Number.isFinite(Number(v)) && Number(v) !== 0)
    if (!meses.length) throw new Error('Informe o valor de pelo menos um mês.')
    const centroTexto = crVisual?.descricao || ''
    const { data: existe, error: e1 } = await supabase.from('ctb_orcamento_linhas').select('id')
      .eq('empresa_id', empresaId).eq('conta_codigo', conta.codigo).eq('centro_texto', centroTexto).maybeSingle()
    if (e1) throw e1
    let linhaId = existe?.id
    if (!linhaId) {
      const { data, error } = await supabase.from('ctb_orcamento_linhas').insert({
        empresa_id: empresaId, conta_id: conta.id, conta_codigo: conta.codigo, conta_descricao: conta.descricao,
        cr_visual_id: crVisual?.id || null, centro_texto: centroTexto, arquivo: 'Incluída no portal',
      }).select('id').single()
      if (error) throw error
      linhaId = data.id
    }
    const agora = new Date().toISOString()
    const { error } = await supabase.from('ctb_orcamento_valores').upsert(
      meses.map(([competencia, v]) => ({ linha_id: linhaId, competencia, valor: Number(v), atualizado_por: usuario || null, atualizado_em: agora })),
      { onConflict: 'linha_id,competencia' })
    if (error) throw error
    return { linhaId, jaExistia: !!existe }
  },
  // Excluir conta do orçamento (28/12/2026): apaga os 12 meses do ano da linha; se a linha não tiver valor em
  // nenhum outro ano, apaga a linha também (a mesma linha guarda os valores de todos os anos).
  excluirCtbOrcamentoLinhaAno: async (linhaId, ano) => {
    const { error } = await supabase.from('ctb_orcamento_valores').delete().eq('linha_id', linhaId)
      .gte('competencia', `${ano}-01-01`).lte('competencia', `${ano}-12-31`)
    if (error) throw error
    const { count, error: e2 } = await supabase.from('ctb_orcamento_valores').select('id', { count: 'exact', head: true }).eq('linha_id', linhaId)
    if (e2) throw e2
    if (!count) {
      const { error: e3 } = await supabase.from('ctb_orcamento_linhas').delete().eq('id', linhaId)
      if (e3) throw e3
    }
    return { linhaApagada: !count }
  },
  // Linhas "sem meta" excluídas da tela (28/12/2026) — ctb_orcamento_ocultas, por empresa × conta × centro × ano.
  getCtbOrcamentoOcultas: async (empresaId, ano) => {
    const { data, error } = await supabase.from('ctb_orcamento_ocultas').select('empresa_id, conta_id, centro_chave').eq('empresa_id', empresaId).eq('ano', ano)
    if (error) throw error
    return data || []
  },
  ocultarCtbOrcamentoLinha: async ({ empresaId, contaId, centroChave, ano }, usuario) => {
    const { error } = await supabase.from('ctb_orcamento_ocultas').upsert(
      { empresa_id: empresaId, conta_id: contaId, centro_chave: centroChave || '', ano, excluido_por: usuario || null, excluido_em: new Date().toISOString() },
      { onConflict: 'empresa_id,conta_id,centro_chave,ano' })
    if (error) throw error
  },
  definirCrVisualLinhaOrcamento: async (linhaId, crVisualId) => {
    const { error } = await supabase.from('ctb_orcamento_linhas').update({ cr_visual_id: crVisualId || null, atualizado_em: new Date().toISOString() }).eq('id', linhaId)
    if (error) throw error
  },
  // Centro de Resultado (PARA) padrão da conta no Plano de Contas — toda linha de orçamento da conta sem centro assume.
  definirCrVisualConta: async (contaId, crVisualId) => {
    const { error } = await supabase.from('ctb_plano_contas').update({ cr_visual_id: crVisualId || null }).eq('id', contaId)
    if (error) throw error
  },
}

// ── Cache dos cadastros (01/12/2026) ────────────────────────────────────────
// As telas de Metas liam empresas, departamentos, setores, box, cargos e funcionários do Supabase a CADA carga
// (trocar filtro, aprovar, salvar...). Esses cadastros quase não mudam, e cada leitura conta no egress do plano.
// apiCadastros guarda o resultado por 5 minutos (e junta pedidos simultâneos num só). O cache é limpo na hora
// sempre que o portal cria/altera/exclui qualquer um desses cadastros (ou agrupamentos), então quem edita
// vê a mudança na mesma hora; mudanças feitas por outra pessoa aparecem em até 5 minutos.
const CADASTROS_TTL_MS = 5 * 60 * 1000
const CADASTROS_GETTERS = ['getEmpresas', 'getDepartamentos', 'getSetores', 'getBox', 'getCargos', 'getFuncionarios']
const cacheCadastros = new Map() // nome -> { em, promessa }
export const limparCacheCadastros = () => cacheCadastros.clear()
export const apiCadastros = Object.fromEntries(CADASTROS_GETTERS.map(nome => [nome, async () => {
  const atual = cacheCadastros.get(nome)
  if (atual && Date.now() - atual.em < CADASTROS_TTL_MS) return (await atual.promessa).slice()
  const promessa = apiService[nome]()
  cacheCadastros.set(nome, { em: Date.now(), promessa })
  try { return (await promessa).slice() }
  catch (e) { cacheCadastros.delete(nome); throw e } // erro não fica guardado
}]))
// Qualquer gravação nesses cadastros limpa o cache
const ALTERA_CADASTRO = /^(create|update|delete|upsert|salvar|importar|import|sincronizar|sync|inativar|ativar)\w*(Empresa|Departamento|Setor|Box|Cargo|Funcionario)/
Object.keys(apiService).forEach(nome => {
  if (!ALTERA_CADASTRO.test(nome) || typeof apiService[nome] !== 'function') return
  const original = apiService[nome]
  apiService[nome] = async (...args) => {
    try { return await original(...args) } finally { limparCacheCadastros() }
  }
})
