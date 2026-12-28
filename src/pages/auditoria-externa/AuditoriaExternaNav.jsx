import React, { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { LayoutDashboard, ShieldAlert, ListChecks, CalendarClock, Tag, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import MenuEngrenagem from '../../components/MenuEngrenagem'
import TiposDivergenciaAuditoria from './TiposDivergenciaAuditoria'
import TiposAcaoAuditoria from './TiposAcaoAuditoria'

const LINKS = [
  { to: '/auditoria-externa/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/auditoria-externa/ciclos',    label: 'Ciclos de Auditoria', icon: CalendarClock },
  { to: '/auditoria-externa/divergencias', label: 'Divergências', icon: ShieldAlert },
  { to: '/auditoria-externa/plano-acao', label: 'Plano de Ação', icon: ListChecks },
]

export default function AuditoriaExternaNav() {
  const { hasPermission } = useAuth()
  const linksPermitidos = LINKS.filter(l => hasPermission(l.to.slice(1)))

  return (
    <div className="flex items-center gap-0.5 bg-slate-100 border border-slate-200 rounded-lg p-0.5 w-fit">
      {linksPermitidos.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              isActive
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-500 hover:text-slate-700 hover:bg-white/60'
            }`
          }
        >
          <Icon className="h-3.5 w-3.5" />
          {label}
        </NavLink>
      ))}
    </div>
  )
}

// Cadastros da Auditoria Externa no botão engrenagem (10/12/2026) — Tipos de Divergência saiu do
// menu Configurações; a key (auditoria-externa/tipos-divergencia) e as permissões foram mantidas.
// Abre em pop-up por cima da tela (a própria tela de cadastro renderizada dentro da janela).
// Tipos de Ação entrou na engrenagem em 28/12/2026 (antes era o botão "Novo Tipo de Ação" do
// Plano de Ação); key auditoria-externa/tipos-acao e permissões mantidas.
const TiposAcaoEmbutido = () => <TiposAcaoAuditoria embutido />
const CADASTROS = [
  { path: 'auditoria-externa/tipos-acao', label: 'Tipos de Ação', icon: ListChecks, Tela: TiposAcaoEmbutido },
  { path: 'auditoria-externa/tipos-divergencia', label: 'Tipos de Divergência', icon: Tag, Tela: TiposDivergenciaAuditoria },
]

// Engrenagem do topo das telas da Auditoria Externa — sempre o último botão do cabeçalho.
// itensExtras: ações da própria tela (ex.: Importar Excel), no formato do MenuEngrenagem
// ({ icon, cor, titulo, descricao, onClick }); itens falsy são ignorados. Os cadastros vêm depois.
export function AuditoriaExternaEngrenagem({ itensExtras = [] }) {
  const { hasPermission } = useAuth()
  const cadastros = CADASTROS.filter(c => hasPermission(c.path))
  const [cadastroAberto, setCadastroAberto] = useState(null)
  const CadastroTela = cadastros.find(c => c.path === cadastroAberto)?.Tela

  const itens = [
    ...itensExtras.filter(Boolean),
    ...cadastros.map(c => ({
      icon: c.icon,
      cor: 'text-indigo-500',
      titulo: c.label,
      descricao: `Cadastro de ${c.label}`,
      onClick: () => setCadastroAberto(c.path),
    })),
  ]

  return (
    <>
      <MenuEngrenagem itens={itens} />

      {CadastroTela && (
        <>
          {/* fundo separado: backdrop-filter num ancestral prenderia os modais internos (position: fixed) da tela de cadastro */}
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40" onClick={() => setCadastroAberto(null)} />
          {/* centralizado por flex (sem transform, que também prenderia os modais internos) */}
          <div className="fixed inset-0 z-40 flex items-center justify-center pointer-events-none">
            <div className="relative pointer-events-auto w-[820px] max-w-[95vw] max-h-[88vh] overflow-y-auto bg-slate-50 rounded-lg border border-slate-200 shadow-2xl">
              <button
                onClick={() => setCadastroAberto(null)}
                className="absolute top-3 right-3 z-10 p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                title="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="pr-8">
                <CadastroTela />
              </div>
            </div>
          </div>
        </>
      )}
    </>
  )
}
