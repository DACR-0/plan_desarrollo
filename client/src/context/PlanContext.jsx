import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';
import { useAuth } from './AuthContext';

const PlanContext = createContext(null);

/**
 * Manejo de planes.
 *
 * Pueden estar vigentes al mismo tiempo un Plan de Desarrollo y un Plan de Acción
 * (uno por tipo). Cada usuario elige con cuál trabaja ("plan seleccionado" =
 * activePlan); todas las páginas leen y escriben únicamente los datos de ese plan,
 * así que indicadores, variables, períodos, etc. nunca se mezclan.
 *
 * - Todos los usuarios pueden cambiar entre los planes vigentes.
 * - El administrador además puede abrir cualquier plan registrado (p. ej. para
 *   preparar el plan del año siguiente antes de marcarlo como vigente).
 *
 * La selección se guarda en el navegador por usuario y no afecta a los demás.
 *
 * PlanProvider debe montarse DENTRO de la ruta privada,
 * para que siempre haya token disponible cuando realice la solicitud.
 */
export function PlanProvider({ children }) {
  const { user, isAdmin } = useAuth();
  const admin   = isAdmin();
  const llave   = `sigepu_plan_sel_${user?.id ?? 'anon'}`;

  const [planes,        setPlanes]        = useState([]);
  const [seleccionadoId, setSeleccionadoId] = useState(() => {
    const v = parseInt(localStorage.getItem(llave), 10);
    return Number.isFinite(v) ? v : null;
  });
  const [loading, setLoading] = useState(true);

  const fetchPlanes = useCallback(async () => {
    try {
      const { data } = await api.get('/planes');
      setPlanes(data.data ?? []);
    } catch {
      // La redirección al login ya la maneja el interceptor en api.js
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchPlanes(); }, [fetchPlanes]);

  const vigentes = planes.filter(p => p.vigente);
  // Planes entre los que puede moverse el usuario
  const disponibles = admin ? planes : vigentes;

  // Plan seleccionado; si ya no está disponible, se usa el Plan de Desarrollo vigente
  const activePlan =
    disponibles.find(p => p.id === seleccionadoId) ??
    vigentes.find(p => p.tipo === 'desarrollo') ??
    vigentes[0] ??
    (admin ? planes[0] : null) ??
    null;

  /** Cambia el plan de trabajo del usuario (solo en este navegador) */
  const seleccionarPlan = useCallback(id => {
    setSeleccionadoId(id);
    localStorage.setItem(llave, String(id));
  }, [llave]);

  /** Marca un plan como vigente de su tipo (admin) y recarga la lista */
  const activarPlan = async planId => {
    const { data } = await api.put(`/planes/${planId}/activar`);
    await fetchPlanes();
    return data;
  };

  return (
    <PlanContext.Provider value={{
      planes, vigentes, disponibles, activePlan, loading,
      fetchPlanes, activarPlan, seleccionarPlan,
    }}>
      {children}
    </PlanContext.Provider>
  );
}

export function usePlan() {
  return useContext(PlanContext);
}
