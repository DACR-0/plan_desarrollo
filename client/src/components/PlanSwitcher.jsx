import { NavLink } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { usePlan } from '../context/PlanContext';
import { useAuth } from '../context/AuthContext';
import { TIPO_PLAN, TIPOS_PLAN, tipoDe } from '../utils/planes';

/**
 * Selector del plan de trabajo (barra lateral).
 * Muestra un botón por cada plan vigente (Desarrollo / Acción) para cambiar
 * de uno a otro con un clic.
 */
export default function PlanSwitcher() {
  const { vigentes, activePlan, seleccionarPlan } = usePlan();
  const { isAdmin } = useAuth();

  if (!activePlan) return (
    <div className="mx-3 mt-3 px-3 py-2 rounded-lg border border-primary-600 bg-primary-700/60 text-xs text-primary-200">
      No hay planes vigentes.
      {isAdmin() && <NavLink to="/planes" className="block text-white underline mt-0.5">Configurar planes</NavLink>}
    </div>
  );

  const cfg = tipoDe(activePlan);
  const Icon = cfg.icon;
  // Un botón por tipo con plan vigente, en orden fijo
  const opciones = TIPOS_PLAN.map(t => vigentes.find(p => p.tipo === t)).filter(Boolean);

  const cambiar = plan => {
    if (plan.id === activePlan.id) return;
    seleccionarPlan(plan.id);
    toast.success(`Trabajando en: ${plan.nombre}`, { icon: '🔁' });
  };

  return (
    <div className={`mx-3 mt-3 p-2.5 rounded-lg border ${cfg.side}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-primary-200 mb-1.5 px-0.5">
        Plan de trabajo
      </p>

      {opciones.length > 1 && (
        <div className="grid grid-cols-2 gap-1 p-0.5 bg-primary-900/40 rounded-md mb-2">
          {opciones.map(p => {
            const c = TIPO_PLAN[p.tipo];
            const on = p.id === activePlan.id;
            return (
              <button
                key={p.id}
                onClick={() => cambiar(p)}
                title={p.nombre}
                className={`flex items-center justify-center gap-1 py-1 rounded text-xs font-semibold transition-colors
                  ${on ? c.sideOn + ' shadow' : 'text-primary-100 hover:bg-primary-700'}`}
              >
                <c.icon size={12} /> {c.corto}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex items-start gap-2 px-0.5">
        <span className={`mt-0.5 w-2 h-2 rounded-full flex-shrink-0 ${cfg.dot}`} />
        <div className="min-w-0">
          <p className="text-white text-xs font-medium leading-tight line-clamp-2" title={activePlan.nombre}>
            {activePlan.nombre}
          </p>
          <p className="text-primary-200 text-[11px] flex items-center gap-1 mt-0.5">
            <Icon size={11} /> {cfg.label} · {activePlan.anio_inicio === activePlan.anio_fin
              ? activePlan.anio_inicio
              : `${activePlan.anio_inicio}–${activePlan.anio_fin}`}
          </p>
        </div>
      </div>

      {!activePlan.vigente && (
        <p className="mt-2 flex items-start gap-1 text-[11px] text-amber-200 px-0.5">
          <AlertTriangle size={12} className="flex-shrink-0 mt-px" />
          Este plan no está vigente (solo lo ve el administrador).
        </p>
      )}
    </div>
  );
}
