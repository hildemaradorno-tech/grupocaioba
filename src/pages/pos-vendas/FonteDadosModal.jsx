/**
 * Engrenagem › Fonte de dados (pedido do usuário 05/12/2026): todos os relatórios, APIs e cadastros usados no
 * BI Indicadores de Produtividade, com o que cada um alimenta e o arquivo/leitura do mês da data final do
 * calendário (pv_prod_sync.detalhes). Manter igual ao cabeçalho de backend/services/produtividadeSync.js.
 */
import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Cloud, Database, FileSpreadsheet, X } from 'lucide-react'
import { supabase } from '../../services/supabaseClient'

const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

// chave = campo de pv_prod_sync.detalhes com o que foi lido no mês
const TRUCKS = [
  { rel: 'ROF096 — Fechamento Cartão Produção', pasta: 'Fechamento Cartão Produção/{ano}', freq: 'Mensal', chave: 'rof096', id: '7a1c3e10-5b2d-4f6a-9c02-000000000096',
    usa: 'Hr. Disponíveis e Hr. Disp. Reais (normais / disponíveis), por data' },
  { rel: 'ROF036 — Cartão Tarefa', pasta: 'Cartão Tarefa', freq: 'Mensal (ou anual)', chave: 'rof036', id: '7a1c3e10-5b2d-4f6a-9c02-000000000036',
    usa: 'Hr. Vendidas e Hr. Gastas do Tempo Encerrado Mecânico; Análise de Horas › Encerrado' },
  { rel: 'RELATORIOGERALOS — Relatório Geral de O.S.', pasta: 'Relatório Geral OS', freq: 'Anual', chave: 'relatorioGeralOs', id: '7a1c3e10-5b2d-4f6a-9c02-000000000001',
    usa: 'Hr. Aplicadas (abertura de O.S., 1 vez por Empresa + O.S. + TMO); gráfico por tipo de O.S. interno' },
  { rel: 'ROF042 — Faturamento Serviços Produtivos', pasta: 'Vendas Mecânicos', freq: 'Mensal', chave: 'rof042', id: '7a1c3e10-5b2d-4f6a-9c02-000000000042',
    usa: 'Nota Fiscal Emitida: Hr. Faturadas, Hr. Gastas, Vlr. Serviços; consultores; Análise de Horas › Faturado' },
  { rel: 'ROF101 — Serviços Executados Não Cobrados', pasta: 'Serviços executados Não Cobrados', freq: 'Mensal', chave: 'rof101', id: '7a1c3e10-5b2d-4f6a-9c02-000000000101',
    usa: 'Análise de Horas › Não cobrado (horas e valor não cobrados)' },
]

const MOTOS = [
  { rel: 'Relatório 342 — Apontamentos', chave: 'apontamentos', id: '7a1c3e10-5b2d-4f6a-9c01-000000000342',
    usa: 'Hr. Disponíveis, Hr. Disp. Reais, Hr. Vendidas e Gastas do apontamento (Tempo Encerrado)' },
  { rel: 'Relatório 190 — Relatório Geral de O.S. (TMO)', chave: 'relatorioGeralOs', id: '7a1c3e10-5b2d-4f6a-9c01-000000000190',
    usa: 'Hr. Aplicadas (por data de emissão da O.S.)' },
  { rel: 'Relatório 188 — Vendas de Serviços (TMO)', chave: 'vendasServicos', id: '7a1c3e10-5b2d-4f6a-9c01-000000000188',
    usa: 'Nota Fiscal Emitida (tempo, total serviço + revisão, por data de baixa); cortesia só REV GRATUIT MECÂNICA' },
  { rel: 'API - TMO CORTESIA', chave: 'naoCobradas', id: '7a1c3e10-5b2d-4f6a-9c01-000000001010',
    usa: 'Análise de Horas › Horas Não Cobradas (TMO em cortesia: horas e valor, por data da baixa)' },
]

const CADASTROS = [
  ['Planejamento de Metas', 'Meta Horas (só metas aprovadas), Box do mecânico, % dos consultores'],
  ['Funcionários', 'Mecânicos do departamento OFICINA + setor Mecânica; Box; exclusões (Funilaria/Pintura, Montagem/Revisão Entrega)'],
  ['Tipos de O.S.', 'Tipo de O.S. interno (Trucks) nas tabelas e gráficos'],
  ['Empresas', 'Filiais Trucks / Motos do seletor de empresas'],
  ['Regras de cores', 'Cores das bolinhas, barras e velocímetros (engrenagem › Regras de cores)'],
]

const TABELAS = [
  ['pv_prod_os', 'horas por dia × empresa × pessoa × O.S. × TMO (todas as fontes acima)'],
  ['pv_prod_nao_cobrado', 'linhas do ROF101'],
  ['pv_prod_sync', 'quando cada mês foi lido e quais arquivos'],
  ['vw_pv_prod_diario / vw_pv_prod_mensal', 'somas usadas nas abas'],
  ['pv_prod_enc_fat (função)', 'Análise de Horas: encerrado × faturado por O.S.'],
]

function lido(sync, chave) {
  const v = sync?.detalhes?.[chave]
  if (Array.isArray(v)) return v.length ? v.join(', ') : 'Nenhum arquivo no mês'
  if (typeof v === 'number') return `${v.toLocaleString('pt-BR')} linhas`
  return '—'
}

export default function FonteDadosModal({ syncs = [], periodo, onClose }) {
  // Nomes / pasta / prefixo / nº do relatório lidos do cadastro Fonte de Dados (o que estiver salvo lá aparece aqui;
  // pedido do usuário 05/12/2026). Sem cadastro = textos fixos acima.
  const [cad, setCad] = useState(() => new Map())
  useEffect(() => {
    Promise.all([
      supabase.from('dim_fontes_calculo').select('id, nome, pasta_sharepoint, prefixo_arquivo, usa_subpasta_ano, subpasta_padrao').in('id', TRUCKS.map(r => r.id)),
      supabase.from('dim_fontes_microwork').select('id, nome, idrelatorioconfiguracao').in('id', MOTOS.map(r => r.id)),
    ]).then(([a, b]) => setCad(new Map([...(a.data || []), ...(b.data || [])].map(x => [x.id, x]))))
  }, [])
  const nomeDe = (r) => cad.get(r.id)?.nome || r.rel
  const pastaDe = (r) => {
    const f = cad.get(r.id)
    if (!f?.pasta_sharepoint) return r.pasta
    const p = f.pasta_sharepoint.replace(/^\/Banco de Dados - DAF - Pós-Vendas\//, '')
    return `${p}${f.usa_subpasta_ano ? '/' + (f.subpasta_padrao || '{ano}') : ''} · ${f.prefixo_arquivo || ''}`
  }
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  const ano = Number(periodo?.fim?.slice(0, 4)), mes = Number(periodo?.fim?.slice(5, 7))
  const doMes = (marca) => syncs.find(s => s.ano === ano && s.mes === mes && s.marca === marca)
  const sT = doMes('TRUCKS'), sM = doMes('MOTOS')
  const quando = (s) => (s?.atualizado_em ? new Date(s.atualizado_em).toLocaleString('pt-BR') : 'não lido')
  const rotMes = ano && mes ? `${MESES[mes - 1]}/${ano}` : ''
  const th = 'text-left font-semibold text-slate-500 px-2 py-1 border-b border-slate-200'
  const td = 'px-2 py-1 align-top border-b border-slate-100'

  return createPortal(
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onMouseDown={onClose}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-5xl max-h-[88vh] flex flex-col" onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <div>
            <p className="text-sm font-bold text-slate-800 flex items-center gap-1.5"><Database className="h-4 w-4 text-[#1a4d8f]" /> Fonte de dados</p>
            <p className="text-[11px] text-slate-500">Relatórios, APIs e cadastros usados nos Indicadores de Produtividade · leitura de {rotMes} (mês da data final)</p>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded text-slate-500 hover:bg-slate-100" aria-label="Fechar"><X className="h-4 w-4" /></button>
        </div>
        <div className="overflow-y-auto p-4 flex flex-col gap-4 text-[11px]">
          <section>
            <p className="font-bold text-slate-700 flex items-center gap-1.5 mb-1"><FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
              Caiobá Trucks — Dealer.net (planilhas no SharePoint; pasta e prefixo editáveis em Comissões › Regras de Comissões › Fonte de Dados › Dealer.net)
              <span className="font-normal text-slate-500">· lido em {quando(sT)}</span></p>
            <table className="w-full">
              <thead><tr><th className={th}>Relatório</th><th className={th}>Pasta · prefixo</th><th className={th}>Arquivo</th><th className={th}>Usado em</th><th className={th}>Lido em {rotMes}</th></tr></thead>
              <tbody>{TRUCKS.map(r => (
                <tr key={r.chave}>
                  <td className={`${td} font-semibold text-slate-700`}>{nomeDe(r)}</td>
                  <td className={td}>{pastaDe(r)}</td>
                  <td className={`${td} whitespace-nowrap`}>{r.freq}</td>
                  <td className={td}>{r.usa}</td>
                  <td className={`${td} text-slate-500 break-all`}>{lido(sT, r.chave)}</td>
                </tr>
              ))}</tbody>
            </table>
          </section>
          <section>
            <p className="font-bold text-slate-700 flex items-center gap-1.5 mb-1"><Cloud className="h-3.5 w-3.5 text-sky-600" />
              Caiobá Motos — MicroWork (API; IDs, filtros e empresas editáveis em Comissões › Regras de Comissões › Fonte de Dados › MicroWork)
              <span className="font-normal text-slate-500">· lido em {quando(sM)}</span></p>
            <table className="w-full">
              <thead><tr><th className={th}>Relatório (API)</th><th className={th}>Usado em</th><th className={th}>Lido em {rotMes}</th></tr></thead>
              <tbody>{MOTOS.map(r => (
                <tr key={r.chave}>
                  <td className={`${td} font-semibold text-slate-700`}>{nomeDe(r)}{cad.get(r.id)?.idrelatorioconfiguracao ? <span className="font-normal text-slate-400"> · nº {cad.get(r.id).idrelatorioconfiguracao}</span> : null}</td>
                  <td className={td}>{r.usa}</td>
                  <td className={`${td} text-slate-500 whitespace-nowrap`}>{lido(sM, r.chave)}</td>
                </tr>
              ))}</tbody>
            </table>
          </section>
          <section>
            <p className="font-bold text-slate-700 flex items-center gap-1.5 mb-1"><Database className="h-3.5 w-3.5 text-indigo-600" /> Cadastros do portal</p>
            <table className="w-full">
              <thead><tr><th className={th}>Cadastro</th><th className={th}>Usado em</th></tr></thead>
              <tbody>{CADASTROS.map(([n, u]) => <tr key={n}><td className={`${td} font-semibold text-slate-700 whitespace-nowrap`}>{n}</td><td className={td}>{u}</td></tr>)}</tbody>
            </table>
          </section>
          <section>
            <p className="font-bold text-slate-700 mb-1">Onde fica gravado (Supabase)</p>
            <table className="w-full">
              <tbody>{TABELAS.map(([n, u]) => <tr key={n}><td className={`${td} font-mono text-slate-700 whitespace-nowrap`}>{n}</td><td className={td}>{u}</td></tr>)}</tbody>
            </table>
          </section>
          <p className="text-slate-500">
            Atualização: automática no 1º acesso do dia (mês atual; até o dia 5 também o mês anterior) e pelo botão de atualizar do cabeçalho.
            Ficam fora do BI: TMO de serviço de terceiro (código T + número), "Produtivo Não Associado" e "Sem Técnico".
          </p>
        </div>
      </div>
    </div>,
    document.body,
  )
}
