import { useState } from 'react';
import {
  BookCopy, CheckCircle2, Circle, Edit, Trash2, Plus, CalendarRange, Zap, ArrowRightCircle, Info,
  FileSpreadsheet, FileDown,
} from 'lucide-react';
import { usePlan } from '../context/PlanContext';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';
import ImportarPlanModal, { descargarArchivo } from '../components/ImportarPlanModal';
import { TIPO_PLAN, TIPOS_PLAN, tipoDe } from '../utils/planes';

const anioActual = new Date().getFullYear();

/** Valores por defecto según el tipo: Desarrollo 4 años, Acción 1 año */
const formPorTipo = tipo => ({
  nombre: '', descripcion: '', tipo,
  anio_inicio: anioActual,
  anio_fin:    tipo === 'accion' ? anioActual : anioActual + 3,
});

const periodoTexto = p => p.anio_inicio === p.anio_fin ? `${p.anio_inicio}` : `${p.anio_inicio} – ${p.anio_fin}`;

export default function Planes() {
  const { planes, activePlan, loading, fetchPlanes, activarPlan, seleccionarPlan, vigentes } = usePlan();
  const { isAdmin } = useAuth();
  const admin = isAdmin();

  const [modal,      setModal]      = useState(false);
  const [editing,    setEditing]    = useState(null);
  const [form,       setForm]       = useState(formPorTipo('desarrollo'));
  const [saving,     setSaving]     = useState(false);
  const [activating, setActivating] = useState(null);
  const [importar,   setImportar]   = useState(false);

  const openCreate = tipo => {
    setEditing(null);
    setForm(formPorTipo(tipo));
    setModal(true);
  };

  const openEdit = plan => {
    setEditing(plan);
    setForm({
      nombre:      plan.nombre,
      descripcion: plan.descripcion || '',
      tipo:        plan.tipo || 'desarrollo',
      anio_inicio: plan.anio_inicio,
      anio_fin:    plan.anio_fin,
    });
    setModal(true);
  };

  const cambiarTipoForm = tipo => setForm(p => {
    const inicio = parseInt(p.anio_inicio, 10) || anioActual;
    return { ...p, tipo, anio_fin: tipo === 'accion' ? inicio : inicio + 3 };
  });

  const handleSave = async e => {
    e.preventDefault();
    if (parseInt(form.anio_fin, 10) < parseInt(form.anio_inicio, 10))
      return toast.error('El año de fin no puede ser anterior al año de inicio');
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/planes/${editing.id}`, form);
        toast.success('Plan actualizado');
      } else {
        await api.post('/planes', form);
        toast.success('Plan creado');
      }
      setModal(false);
      fetchPlanes();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error guardando plan');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async plan => {
    if (!confirm(`¿Eliminar el plan "${plan.nombre}"? Esta acción no se puede deshacer.`)) return;
    try {
      await api.delete(`/planes/${plan.id}`);
      toast.success('Plan eliminado');
      fetchPlanes();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error eliminando plan');
    }
  };

  const handleActivar = async plan => {
    const cfg = tipoDe(plan);
    const actual = vigentes.find(v => v.tipo === plan.tipo);
    const aviso = actual
      ? `\n\n"${actual.nombre}" dejará de ser el ${cfg.label} vigente.`
      : '';
    if (!confirm(`¿Marcar "${plan.nombre}" como ${cfg.label} vigente?${aviso}\n\nEl otro tipo de plan no se ve afectado.`)) return;
    setActivating(plan.id);
    try {
      const data = await activarPlan(plan.id);
      seleccionarPlan(plan.id);
      toast.success(data?.message || 'Plan vigente actualizado');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error activando plan');
    } finally {
      setActivating(null);
    }
  };

  const despuesDeImportar = async id => {
    setImportar(false);
    await fetchPlanes();
    seleccionarPlan(id);
  };

  const exportar = plan => {
    const nombre = plan.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').slice(0, 60);
    descargarArchivo(`/planes/${plan.id}/plantilla`, `plantilla_${nombre}.xlsx`);
  };

  const trabajarEn = plan => {
    seleccionarPlan(plan.id);
    toast.success(`Trabajando en: ${plan.nombre}`, { icon: '🔁' });
  };

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary-700" />
    </div>
  );

  // Los no administradores solo ven los planes vigentes
  const visibles = admin ? planes : vigentes;

  const tarjeta = plan => {
    const cfg = tipoDe(plan);
    const Icon = cfg.icon;
    const seleccionado = plan.id === activePlan?.id;
    return (
      <div
        key={plan.id}
        className={`card p-5 flex flex-col gap-4 transition-shadow hover:shadow-md
          ${seleccionado ? `ring-2 ${cfg.ring} ring-offset-1` : ''}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            {plan.vigente ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700">
                <CheckCircle2 size={12} /> Vigente
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-500">
                <Circle size={12} /> No vigente
              </span>
            )}
            {seleccionado && (
              <span className="text-xs font-medium text-primary-700">· Trabajando aquí</span>
            )}
          </div>

          {admin && (
            <div className="flex gap-1 flex-shrink-0">
              <button
                onClick={() => exportar(plan)}
                className="p-1.5 text-gray-400 hover:text-green-700 hover:bg-green-50 rounded-lg"
                title="Exportar a plantilla Excel (para copiarlo o reutilizarlo)"
              >
                <FileDown size={14} />
              </button>
              <button
                onClick={() => openEdit(plan)}
                className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg"
                title="Editar"
              >
                <Edit size={14} />
              </button>
              {!plan.vigente && (
                <button
                  onClick={() => handleDelete(plan)}
                  className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                  title="Eliminar"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex-1">
          <div className="flex items-start gap-3">
            <div className={`p-2 rounded-lg flex-shrink-0 border ${cfg.badge}`}>
              <Icon size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-gray-900 text-sm leading-tight">{plan.nombre}</h3>
              <div className="flex items-center gap-1 mt-1 text-xs text-gray-400">
                <CalendarRange size={11} />
                <span>{periodoTexto(plan)}</span>
                {plan.total_areas !== undefined && <span>· {plan.total_areas} área(s)</span>}
              </div>
            </div>
          </div>
          {plan.descripcion && (
            <p className="text-xs text-gray-500 mt-3 leading-relaxed line-clamp-3">{plan.descripcion}</p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {!seleccionado && (
            <button onClick={() => trabajarEn(plan)} className="w-full btn-primary justify-center text-xs py-1.5 gap-1.5">
              <ArrowRightCircle size={13} /> Trabajar en este plan
            </button>
          )}
          {admin && !plan.vigente && (
            <button
              onClick={() => handleActivar(plan)}
              disabled={activating === plan.id}
              className="w-full btn-secondary justify-center text-xs py-1.5 gap-1.5"
            >
              {activating === plan.id ? (
                <><div className="animate-spin rounded-full h-3 w-3 border-b-2 border-primary-600" /> Activando...</>
              ) : (
                <><Zap size={13} /> Marcar como {cfg.label} vigente</>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-gray-900">Planes</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Plan de Desarrollo y Plan de Acción se gestionan en paralelo. Cada uno tiene su propia
            estructura, indicadores, variables y períodos.
          </p>
        </div>
        {admin && (
          <button onClick={() => setImportar(true)} className="btn-primary flex-shrink-0">
            <FileSpreadsheet size={16} /> Cargar plan desde Excel
          </button>
        )}
      </div>

      <div className="px-4 py-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-700 flex gap-2">
        <Info size={16} className="flex-shrink-0 mt-0.5" />
        <span>
          Usa <strong>Trabajar en este plan</strong> (o el selector de la barra lateral) para cambiar de plan.
          Todo lo que veas y registres se aplica solo al plan seleccionado.
          {admin && <> Puede haber <strong>un plan vigente de cada tipo</strong>; los usuarios solo ven los vigentes.</>}
        </span>
      </div>

      {TIPOS_PLAN.map(tipo => {
        const cfg  = TIPO_PLAN[tipo];
        const Icon = cfg.icon;
        const lista = visibles.filter(p => (p.tipo || 'desarrollo') === tipo);
        if (!admin && !lista.length) return null;
        return (
          <section key={tipo} className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className={`p-1.5 rounded-lg border ${cfg.badge}`}><Icon size={16} /></span>
                <div>
                  <h2 className="font-semibold text-gray-800">{cfg.label}</h2>
                  <p className="text-xs text-gray-500">{cfg.duracion}</p>
                </div>
              </div>
              {admin && (
                <button onClick={() => openCreate(tipo)} className="btn-secondary text-sm">
                  <Plus size={15} /> Nuevo {cfg.label}
                </button>
              )}
            </div>

            {!lista.length ? (
              <div className="card p-8 text-center text-sm text-gray-400">
                <BookCopy size={28} className="mx-auto text-gray-300 mb-2" />
                No hay ningún {cfg.label.toLowerCase()} registrado.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {lista.map(tarjeta)}
              </div>
            )}
          </section>
        );
      })}

      {admin && (
        <ImportarPlanModal open={importar} onClose={() => setImportar(false)} onImportado={despuesDeImportar} />
      )}

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={editing ? 'Editar plan' : `Nuevo ${TIPO_PLAN[form.tipo]?.label || 'plan'}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tipo de plan *</label>
            <div className="grid grid-cols-2 gap-2">
              {TIPOS_PLAN.map(t => {
                const c = TIPO_PLAN[t];
                const on = form.tipo === t;
                const bloqueado = editing?.vigente && editing.tipo !== t;
                return (
                  <button
                    type="button"
                    key={t}
                    disabled={bloqueado}
                    onClick={() => cambiarTipoForm(t)}
                    className={`flex items-center gap-2 p-2.5 rounded-lg border text-left text-sm transition-colors
                      ${on ? c.badge + ' font-semibold' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}
                      ${bloqueado ? 'opacity-40 cursor-not-allowed' : ''}`}
                  >
                    <c.icon size={16} />
                    <span>
                      {c.label}
                      <span className="block text-[11px] font-normal opacity-80">{c.duracion}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {editing?.vigente && (
              <p className="text-xs text-gray-400 mt-1">El tipo de un plan vigente no se puede cambiar.</p>
            )}
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nombre del plan *</label>
            <input
              required
              className="input-field"
              placeholder={form.tipo === 'accion' ? `Ej: Plan de Acción ${anioActual}` : 'Ej: Plan de Desarrollo Institucional 2026-2030'}
              value={form.nombre}
              onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
            <textarea
              rows={3}
              className="input-field"
              placeholder="Breve descripción del plan..."
              value={form.descripcion}
              onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Año de inicio *</label>
              <input
                required type="number" min="2000" max="2100"
                className="input-field"
                value={form.anio_inicio}
                onChange={e => setForm(p => ({ ...p, anio_inicio: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Año de fin *</label>
              <input
                required type="number" min="2000" max="2100"
                className="input-field"
                value={form.anio_fin}
                onChange={e => setForm(p => ({ ...p, anio_fin: e.target.value }))}
              />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModal(false)} className="btn-secondary">Cancelar</button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Guardando...' : editing ? 'Guardar cambios' : 'Crear plan'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
