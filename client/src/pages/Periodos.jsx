import { useState, useEffect } from 'react';
import { Plus, Play, StopCircle, Edit, CalendarClock, CheckCircle2, Clock, XCircle } from 'lucide-react';
import api from '../services/api';
import { usePlan } from '../context/PlanContext';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';

const ESTADO_CONFIG = {
  programado: { label: 'Programado', icon: Clock,        cls: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
  activo:     { label: 'Activo',     icon: CheckCircle2, cls: 'bg-green-100  text-green-700  border-green-200'  },
  cerrado:    { label: 'Cerrado',    icon: XCircle,      cls: 'bg-gray-100   text-gray-600   border-gray-200'   },
};

const fmt = d =>
  d ? new Date(d).toLocaleDateString('es-CO', { day:'2-digit', month:'short', year:'numeric' }) : '—';

/** Suma N dias a una fecha 'YYYY-MM-DD' y devuelve 'YYYY-MM-DD' (sin desfase de zona horaria) */
const sumarDias = (fecha, dias) => {
  const d = new Date(`${fecha}T00:00:00`);
  d.setDate(d.getDate() + dias);
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Diferencia en dias entre dos fechas 'YYYY-MM-DD' */
const difDias = (inicio, cierre) =>
  Math.round((new Date(`${cierre}T00:00:00`) - new Date(`${inicio}T00:00:00`)) / 86400000);

export default function Periodos() {
  const { activePlan } = usePlan();
  const planId = activePlan?.id;

  const [periodos, setPeriodos] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [modal,    setModal]    = useState(false);
  const [editing,  setEditing]  = useState(null);
  const [form, setForm] = useState({ nombre: '', fecha_inicio: '', fecha_cierre: '' });
  const [duracion, setDuracion] = useState({ cantidad: '', unidad: 'dias' });

  // Recalcula la fecha de cierre a partir de la fecha de inicio y la duracion indicada
  const aplicarDuracion = (fechaInicio, cantidad, unidad) => {
    const n = parseInt(cantidad, 10);
    if (!fechaInicio || !n || n < 1) return;
    const dias = unidad === 'semanas' ? n * 7 : n;
    setForm(p => ({ ...p, fecha_cierre: sumarDias(fechaInicio, dias) }));
  };

  const cambiarDuracion = cambios => {
    const nueva = { ...duracion, ...cambios };
    setDuracion(nueva);
    aplicarDuracion(form.fecha_inicio, nueva.cantidad, nueva.unidad);
  };

  const cambiarInicio = valor => {
    setForm(p => ({ ...p, fecha_inicio: valor }));
    aplicarDuracion(valor, duracion.cantidad, duracion.unidad);
  };

  const cambiarCierre = valor => {
    setForm(p => ({ ...p, fecha_cierre: valor }));
    // Al editar el cierre manualmente, se refleja la duracion resultante en dias
    if (form.fecha_inicio && valor) {
      const d = difDias(form.fecha_inicio, valor);
      setDuracion({ cantidad: d > 0 ? String(d) : '', unidad: 'dias' });
    }
  };

  useEffect(() => { if (planId) fetchData(); }, [planId]);

  const fetchData = () => {
    setLoading(true);
    api.get(`/periodos?plan_id=${planId}`)
      .then(r => setPeriodos(r.data.data))
      .catch(() => toast.error('Error cargando periodos'))
      .finally(() => setLoading(false));
  };

  const openCreate = () => {
    setEditing(null);
    setForm({ nombre: '', fecha_inicio: '', fecha_cierre: '' });
    setDuracion({ cantidad: '', unidad: 'dias' });
    setModal(true);
  };

  const openEdit = p => {
    setEditing(p);
    const fi = p.fecha_inicio?.slice(0,10) || '';
    const fc = p.fecha_cierre?.slice(0,10) || '';
    setForm({ nombre: p.nombre, fecha_inicio: fi, fecha_cierre: fc });
    const d = fi && fc ? difDias(fi, fc) : 0;
    setDuracion(
      d > 0 && d % 7 === 0
        ? { cantidad: String(d / 7), unidad: 'semanas' }
        : { cantidad: d > 0 ? String(d) : '', unidad: 'dias' }
    );
    setModal(true);
  };

  const handleSave = async e => {
    e.preventDefault();
    if (form.fecha_cierre < form.fecha_inicio) {
      toast.error('La fecha de cierre no puede ser anterior a la fecha de inicio');
      return;
    }
    try {
      if (editing) {
        await api.put(`/periodos/${editing.id}`, form);
        toast.success('Periodo actualizado');
      } else {
        await api.post('/periodos', { ...form, plan_id: planId });
        toast.success('Periodo creado');
      }
      setModal(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error guardando');
    }
  };

  const handleActivar = async id => {
    if (!confirm('¿Activar este periodo? Se abrirá el reporte para los usuarios de área y se notificará a todos los usuarios (en el aplicativo y por correo).')) return;
    try {
      const { data } = await api.put(`/periodos/${id}/activar`);
      toast.success(data.message || 'Periodo activado');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error');
    }
  };

  const handleCerrar = async id => {
    if (!confirm('Cerrar este periodo? Los usuarios de area no podran enviar mas solicitudes.')) return;
    try {
      await api.put(`/periodos/${id}/cerrar`);
      toast.success('Periodo cerrado');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error');
    }
  };

  const diasDuracion = (inicio, cierre) => {
    if (!inicio || !cierre) return '—';
    const d = Math.round((new Date(cierre) - new Date(inicio)) / (1000*60*60*24));
    return `${d} dias`;
  };

  if (!planId) return (
    <div className="card p-12 text-center">
      <p className="text-gray-500 font-medium">No hay un plan activo.</p>
      <p className="text-sm text-gray-400 mt-1">Ve a <strong>Planes</strong> y activa uno.</p>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2">
            <CalendarClock size={22} className="text-primary-600" />
            Periodos de Seguimiento
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Gestiona los periodos de reporte de cambios.
          </p>
        </div>
        <button onClick={openCreate} className="btn-primary">
          <Plus size={16} /> Nuevo Periodo
        </button>
      </div>

      <div className="px-4 py-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-700 flex gap-2">
        <Clock size={16} className="flex-shrink-0 mt-0.5" />
        <span>
          La duracion de cada periodo la define el administrador (en dias o semanas).
          Solo puede haber <strong>un periodo activo</strong> por plan.
        </span>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-700" />
        </div>
      ) : periodos.length === 0 ? (
        <div className="card p-12 text-center text-gray-400">No hay periodos creados aun.</div>
      ) : (
        <div className="space-y-3">
          {periodos.map(p => {
            const cfg  = ESTADO_CONFIG[p.estado] || ESTADO_CONFIG.programado;
            const Icon = cfg.icon;
            return (
              <div key={p.id} className="card p-5 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h3 className="font-semibold text-gray-800">{p.nombre}</h3>
                    <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border font-medium ${cfg.cls}`}>
                      <Icon size={11} />
                      {cfg.label}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-4 text-sm text-gray-500">
                    <span>Inicio: <strong className="text-gray-700">{fmt(p.fecha_inicio)}</strong></span>
                    <span>Cierre: <strong className="text-gray-700">{fmt(p.fecha_cierre)}</strong></span>
                    <span>Duracion: <strong className="text-gray-700">{diasDuracion(p.fecha_inicio, p.fecha_cierre)}</strong></span>
                    {p.creado_por_nombre && (
                      <span>Creado por: <strong className="text-gray-700">{p.creado_por_nombre}</strong></span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {p.estado === 'programado' && (
                    <>
                      <button
                        onClick={() => openEdit(p)}
                        className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                        title="Editar"
                      >
                        <Edit size={16} />
                      </button>
                      <button
                        onClick={() => handleActivar(p.id)}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 transition-colors"
                      >
                        <Play size={14} /> Activar
                      </button>
                    </>
                  )}
                  {p.estado === 'activo' && (
                    <button
                      onClick={() => handleCerrar(p.id)}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors"
                    >
                      <StopCircle size={14} /> Cerrar
                    </button>
                  )}
                  {p.estado === 'cerrado' && (
                    <span className="text-xs text-gray-400 italic">Finalizado</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Editar Periodo' : 'Nuevo Periodo de Seguimiento'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nombre del periodo *</label>
            <input
              required
              className="input-field"
              placeholder="Ej: Seguimiento I-2025"
              value={form.nombre}
              onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Fecha de inicio *</label>
              <input
                required type="date"
                className="input-field"
                value={form.fecha_inicio}
                onChange={e => cambiarInicio(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Duracion</label>
              <div className="flex gap-2">
                <input
                  type="number" min="1"
                  className="input-field w-24"
                  placeholder="Ej: 3"
                  value={duracion.cantidad}
                  onChange={e => cambiarDuracion({ cantidad: e.target.value })}
                />
                <select
                  className="input-field flex-1"
                  value={duracion.unidad}
                  onChange={e => cambiarDuracion({ unidad: e.target.value })}
                >
                  <option value="dias">Dias</option>
                  <option value="semanas">Semanas</option>
                </select>
              </div>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Fecha de cierre *</label>
            <input
              required type="date"
              className="input-field"
              min={form.fecha_inicio || undefined}
              value={form.fecha_cierre}
              onChange={e => cambiarCierre(e.target.value)}
            />
          </div>
          <p className="text-xs text-blue-700 bg-blue-50 px-3 py-2 rounded-lg border border-blue-200">
            Indica la duracion en dias o semanas y la fecha de cierre se calcula automaticamente,
            o elige la fecha de cierre directamente. No hay limite de duracion.
          </p>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModal(false)} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">{editing ? 'Guardar' : 'Crear'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
