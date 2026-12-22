import { CalendarClock, FileCheck2, Megaphone } from 'lucide-react';

/** Evento global para refrescar el contador de la campana */
export const EVENTO_ACTUALIZAR = 'notificaciones:actualizar';

export const TIPO_CONFIG = {
  periodo_abierto:   { label: 'Período abierto',   icon: CalendarClock, iconCls: 'bg-green-100 text-green-700',   badge: 'bg-green-100 text-green-700 border-green-200' },
  informe_publicado: { label: 'Informe final',     icon: FileCheck2,    iconCls: 'bg-blue-100 text-blue-700',     badge: 'bg-blue-100 text-blue-700 border-blue-200' },
  aviso:             { label: 'Aviso',             icon: Megaphone,     iconCls: 'bg-amber-100 text-amber-700',   badge: 'bg-amber-100 text-amber-700 border-amber-200' },
};

export const ROL_LABELS = {
  admin:            'Administradores',
  consultor:        'Consultores',
  area_estrategica: 'Encargados de área',
  lider_area:       'Líderes de área',
};

export const fmtFechaHora = d =>
  d ? new Date(d).toLocaleString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export const fmtRelativo = d => {
  if (!d) return '';
  const seg = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (seg < 60)    return 'Hace un momento';
  if (seg < 3600)  return `Hace ${Math.floor(seg / 60)} min`;
  if (seg < 86400) return `Hace ${Math.floor(seg / 3600)} h`;
  if (seg < 7 * 86400) {
    const dias = Math.floor(seg / 86400);
    return dias === 1 ? 'Ayer' : `Hace ${dias} días`;
  }
  return fmtFechaHora(d);
};
