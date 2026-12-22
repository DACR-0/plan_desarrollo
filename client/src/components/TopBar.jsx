import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotificationBell from './NotificationBell';
import { usePlan } from '../context/PlanContext';
import { tipoDe } from '../utils/planes';

const ROL_LABELS = {
  admin:            'Administrador',
  consultor:        'Consultor',
  area_estrategica: 'Encargado de Área',
  lider_area:       'Líder de Área',
};

const titles = {
  '/planes':      'Planes',
  '/dashboard':   'Dashboard',
  '/estructura':  'Estructura del Plan',
  '/indicadores': 'Indicadores',
  '/metas':       'Metas',
  '/variables':   'Variables',
  '/reportes':    'Reportes',
  '/usuarios':    'Gestión de Usuarios',
  '/solicitudes': 'Solicitudes de Cambio',
  '/informe-final':  'Informe Final',
  '/notificaciones': 'Notificaciones y Avisos',
  '/periodos':       'Períodos de Seguimiento',
};

export default function TopBar() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { activePlan } = usePlan();
  const title = titles[pathname] || 'SIGEPU';
  const cfg = tipoDe(activePlan);

  return (
    <header className="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-6 flex-shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <h1 className="text-gray-800 font-semibold text-lg flex-shrink-0">{title}</h1>
        {activePlan && pathname !== '/planes' && (
          <span
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-medium truncate ${cfg.badge}`}
            title={activePlan.nombre}
          >
            <cfg.icon size={12} className="flex-shrink-0" />
            <span className="truncate">{cfg.label}: {activePlan.nombre}</span>
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 text-sm text-gray-600">
        <NotificationBell />
        <span className="hidden sm:block">{user?.email}</span>
        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${user?.rol === 'admin' ? 'bg-primary-100 text-primary-800' : 'bg-gray-100 text-gray-700'}`}>
          {ROL_LABELS[user?.rol] || user?.rol}
        </span>
      </div>
    </header>
  );
}
