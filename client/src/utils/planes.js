import { Landmark, ListChecks } from 'lucide-react';

/**
 * Tipos de plan. Cada uno tiene colores propios para que siempre sea evidente
 * en qué plan se está trabajando y no se mezclen sus datos.
 */
export const TIPO_PLAN = {
  desarrollo: {
    label:    'Plan de Desarrollo',
    corto:    'Desarrollo',
    sigla:    'PD',
    duracion: '4 años · seguimiento semestral',
    icon:     Landmark,
    badge:    'bg-blue-100 text-blue-800 border-blue-200',
    dot:      'bg-blue-500',
    ring:     'ring-blue-500',
    side:     'bg-blue-500/20 border-blue-400/60',
    sideOn:   'bg-white text-blue-800',
  },
  accion: {
    label:    'Plan de Acción',
    corto:    'Acción',
    sigla:    'PA',
    duracion: '1 año',
    icon:     ListChecks,
    badge:    'bg-emerald-100 text-emerald-800 border-emerald-200',
    dot:      'bg-emerald-500',
    ring:     'ring-emerald-500',
    side:     'bg-emerald-500/20 border-emerald-400/60',
    sideOn:   'bg-white text-emerald-800',
  },
};

export const TIPOS_PLAN = Object.keys(TIPO_PLAN);

export const tipoDe = plan => TIPO_PLAN[plan?.tipo] || TIPO_PLAN.desarrollo;
