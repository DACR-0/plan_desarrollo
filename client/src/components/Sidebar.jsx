import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, GitBranch, Target, BarChart3,
  Variable, FileText, Users, LogOut, GraduationCap,
  BookCopy, CalendarClock, ClipboardList, FileCheck2, Bell,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import PlanSwitcher from './PlanSwitcher';

const ROL_LABELS = {
  admin: 'Administrador',
  consultor: 'Consultor',
  area_estrategica: 'Encargado de Área',
  lider_area: 'Líder de Área',
};

export default function Sidebar() {
  const { user, logout, isAdmin } = useAuth();

  const navLink = (to, Icon, label) => (
    <NavLink
      key={to}
      to={to}
      className={({ isActive }) =>
        `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
         ${isActive
           ? 'bg-primary-600 text-white'
           : 'text-primary-100 hover:bg-primary-700 hover:text-white'}`
      }
    >
      <Icon size={18} />
      {label}
    </NavLink>
  );

  return (
    <aside className="w-64 flex-shrink-0 bg-primary-800 flex flex-col h-full sidebar-scroll overflow-y-auto">
      <div className="px-6 py-5 border-b border-primary-700">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-primary-700 rounded-lg">
            <GraduationCap size={22} className="text-white" />
          </div>
          <div>
            <p className="text-white font-bold text-base leading-tight">SIGEPU</p>
            <p className="text-primary-200 text-xs">Seguimiento de planes</p>
          </div>
        </div>
      </div>

      <PlanSwitcher />

      <nav className="flex-1 px-3 py-3 space-y-0.5">
        {navLink('/planes',      BookCopy,        'Planes')}
        {navLink('/dashboard',   LayoutDashboard, 'Dashboard')}
        {navLink('/estructura',  GitBranch,       'Estructura')}
        {navLink('/indicadores', BarChart3,        'Indicadores')}
        {navLink('/metas',       Target,           'Metas')}
        {navLink('/variables',   Variable,         'Variables')}
        {navLink('/reportes',    FileText,         'Reportes')}
        {navLink('/informe-final', FileCheck2,     'Informe Final')}
        {navLink('/notificaciones', Bell,         'Notificaciones')}

        <div className="pt-3 pb-1 px-3">
          <span className="text-primary-400 text-xs font-semibold uppercase tracking-wider">Seguimiento</span>
        </div>
        {navLink('/solicitudes', ClipboardList, 'Solicitudes de Cambio')}
        {isAdmin() && navLink('/periodos', CalendarClock, 'Períodos')}

        {isAdmin() && (
          <>
            <div className="pt-3 pb-1 px-3">
              <span className="text-primary-400 text-xs font-semibold uppercase tracking-wider">Administración</span>
            </div>
            {navLink('/usuarios', Users, 'Usuarios')}
          </>
        )}
      </nav>

      <div className="px-4 py-4 border-t border-primary-700">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-full bg-primary-600 flex items-center justify-center text-white text-sm font-bold">
            {user?.nombre?.[0]?.toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-white text-xs font-medium truncate">{user?.nombre}</p>
            <p className="text-primary-300 text-xs truncate">{ROL_LABELS[user?.rol] || user?.rol}</p>
          </div>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center gap-2 px-3 py-2 text-primary-200 hover:text-white hover:bg-primary-700 rounded-lg text-sm transition-colors"
        >
          <LogOut size={16} />
          Cerrar sesión
        </button>
      </div>
    </aside>
  );
}
