import { useState, useEffect } from 'react';
import {
  FileCheck2, Upload, Eye, Download, Edit, Trash2, FileText, CalendarClock, User, Star,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';

const ACCEPT = '.pdf,.doc,.docx,.odt,.xls,.xlsx,.ods,.ppt,.pptx,.odp';

const fmtFecha = d =>
  d ? new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'long', year: 'numeric' }) : '—';

const fmtTamano = b => {
  if (!b) return '';
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
};

const esPdf = inf =>
  inf?.mime_type === 'application/pdf' || /\.pdf$/i.test(inf?.nombre_original || '');

const FORM_VACIO = { titulo: '', descripcion: '', periodo_id: '', archivo: null, notificar: true };

export default function InformesFinales() {
  const { isAdmin } = useAuth();
  const { activePlan } = usePlan();
  const planId = activePlan?.id;
  const admin  = isAdmin();

  const [informes, setInformes] = useState([]);
  const [periodos, setPeriodos] = useState([]);
  const [loading,  setLoading]  = useState(true);

  // Formulario (solo admin)
  const [modalForm, setModalForm] = useState(false);
  const [editing,   setEditing]   = useState(null);
  const [form,      setForm]      = useState(FORM_VACIO);
  const [guardando, setGuardando] = useState(false);

  // Visor
  const [visor, setVisor] = useState(null); // { informe, url }

  useEffect(() => { if (planId) fetchData(); }, [planId]);

  // Libera el blob del visor al cerrarlo
  useEffect(() => () => { if (visor?.url) URL.revokeObjectURL(visor.url); }, [visor]);

  const fetchData = () => {
    setLoading(true);
    api.get(`/informes?plan_id=${planId}`)
      .then(r => setInformes(r.data.data))
      .catch(() => toast.error('Error cargando los informes'))
      .finally(() => setLoading(false));

    if (admin)
      api.get(`/periodos?plan_id=${planId}`)
        .then(r => setPeriodos(r.data.data))
        .catch(() => {});
  };

  // ── Visualización y descarga (todos los usuarios) ─────────────
  const obtenerArchivo = (inf, inline) =>
    api.get(`/informes/${inf.id}/archivo${inline ? '?inline=1' : ''}`, { responseType: 'blob' });

  const ver = async inf => {
    if (!esPdf(inf)) return descargar(inf);
    try {
      const r = await obtenerArchivo(inf, true);
      const blob = new Blob([r.data], { type: 'application/pdf' });
      setVisor({ informe: inf, url: URL.createObjectURL(blob) });
    } catch {
      toast.error('No se pudo abrir el informe');
    }
  };

  const descargar = async inf => {
    try {
      const r = await obtenerArchivo(inf, false);
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = inf.nombre_original;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('No se pudo descargar el informe');
    }
  };

  // ── Gestión (solo administrador) ──────────────────────────────
  const openCreate = () => {
    setEditing(null);
    setForm(FORM_VACIO);
    setModalForm(true);
  };

  const openEdit = inf => {
    setEditing(inf);
    setForm({
      titulo:      inf.titulo,
      descripcion: inf.descripcion || '',
      periodo_id:  inf.periodo_id ? String(inf.periodo_id) : '',
      archivo:     null,
      notificar:   false,
    });
    setModalForm(true);
  };

  const handleSave = async e => {
    e.preventDefault();
    if (!editing && !form.archivo) return toast.error('Seleccione el archivo del informe');
    if (form.archivo && form.archivo.size > 50 * 1024 * 1024)
      return toast.error('El archivo debe pesar máximo 50 MB');

    const fd = new FormData();
    fd.append('titulo',      form.titulo);
    fd.append('descripcion', form.descripcion);
    fd.append('periodo_id',  form.periodo_id);
    if (!editing) {
      fd.append('plan_id', planId);
      fd.append('notificar', form.notificar ? 'true' : 'false');
    }
    if (form.archivo) fd.append('archivo', form.archivo);

    setGuardando(true);
    try {
      const cfg = { headers: { 'Content-Type': 'multipart/form-data' } };
      const { data } = editing
        ? await api.put(`/informes/${editing.id}`, fd, cfg)
        : await api.post('/informes', fd, cfg);
      toast.success(data.message);
      setModalForm(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error guardando el informe');
    } finally {
      setGuardando(false);
    }
  };

  const handleDelete = async inf => {
    if (!confirm(`¿Eliminar el informe "${inf.titulo}"? Los usuarios ya no podrán consultarlo.`)) return;
    try {
      await api.delete(`/informes/${inf.id}`);
      toast.success('Informe eliminado');
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error eliminando');
    }
  };

  if (!planId) return (
    <div className="card p-12 text-center">
      <p className="text-gray-500 font-medium">No hay un plan activo.</p>
      <p className="text-sm text-gray-400 mt-1">Ve a <strong>Planes</strong> y activa uno.</p>
    </div>
  );

  const [ultimo, ...anteriores] = informes;

  const acciones = inf => (
    <div className="flex items-center gap-2 flex-shrink-0">
      <button onClick={() => ver(inf)} className="btn-primary">
        <Eye size={16} /> {esPdf(inf) ? 'Ver' : 'Abrir'}
      </button>
      <button onClick={() => descargar(inf)} className="btn-secondary" title="Descargar">
        <Download size={16} />
      </button>
      {admin && (
        <>
          <button
            onClick={() => openEdit(inf)}
            className="p-2 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
            title="Editar o reemplazar"
          >
            <Edit size={16} />
          </button>
          <button
            onClick={() => handleDelete(inf)}
            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
            title="Eliminar"
          >
            <Trash2 size={16} />
          </button>
        </>
      )}
    </div>
  );

  const meta = inf => (
    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-500">
      <span className="flex items-center gap-1"><CalendarClock size={14} /> Publicado el {fmtFecha(inf.created_at)}</span>
      {inf.periodo_nombre && <span>Período: <strong className="text-gray-700">{inf.periodo_nombre}</strong></span>}
      {inf.subido_por_nombre && <span className="flex items-center gap-1"><User size={14} /> {inf.subido_por_nombre}</span>}
      <span className="flex items-center gap-1"><FileText size={14} /> {inf.nombre_original} {fmtTamano(inf.tamano_bytes) && `· ${fmtTamano(inf.tamano_bytes)}`}</span>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2">
            <FileCheck2 size={22} className="text-primary-600" />
            Informe Final
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {admin
              ? 'Publica el informe final elaborado con la información del aplicativo. Todos los usuarios podrán consultarlo.'
              : 'Consulta el informe final publicado por la administración.'}
          </p>
        </div>
        {admin && (
          <button onClick={openCreate} className="btn-primary">
            <Upload size={16} /> Publicar informe
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-700" />
        </div>
      ) : !ultimo ? (
        <div className="card p-12 text-center text-gray-400">
          <FileCheck2 size={36} className="mx-auto mb-3 text-gray-300" />
          {admin
            ? 'Aún no has publicado ningún informe final para este plan.'
            : 'La administración aún no ha publicado el informe final.'}
        </div>
      ) : (
        <>
          {/* Informe más reciente */}
          <div className="card p-5 border-l-4 border-l-primary-600">
            <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-primary-50 text-primary-700 font-medium mb-2">
              <Star size={11} /> Más reciente
            </span>
            <div className="flex flex-col sm:flex-row sm:items-start gap-4">
              <div className="flex-1 min-w-0">
                <h2 className="text-lg font-semibold text-gray-800">{ultimo.titulo}</h2>
                {ultimo.descripcion && (
                  <p className="text-sm text-gray-600 mt-1 whitespace-pre-line">{ultimo.descripcion}</p>
                )}
                {meta(ultimo)}
              </div>
              {acciones(ultimo)}
            </div>
          </div>

          {/* Informes anteriores */}
          {anteriores.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider pt-2">
                Informes anteriores
              </h3>
              {anteriores.map(inf => (
                <div key={inf.id} className="card p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <h4 className="font-semibold text-gray-800">{inf.titulo}</h4>
                    {inf.descripcion && (
                      <p className="text-sm text-gray-600 mt-0.5 line-clamp-2">{inf.descripcion}</p>
                    )}
                    {meta(inf)}
                  </div>
                  {acciones(inf)}
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Visor de PDF */}
      <Modal
        open={!!visor}
        onClose={() => setVisor(null)}
        title={visor?.informe.titulo || ''}
        size="xl"
      >
        {visor && (
          <div className="space-y-3">
            <iframe
              src={visor.url}
              title={visor.informe.titulo}
              className="w-full h-[70vh] rounded-lg border border-gray-200"
            />
            <div className="flex justify-end">
              <button onClick={() => descargar(visor.informe)} className="btn-secondary">
                <Download size={16} /> Descargar
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Formulario de publicación (solo admin) */}
      {admin && (
        <Modal
          open={modalForm}
          onClose={() => !guardando && setModalForm(false)}
          title={editing ? 'Editar informe final' : 'Publicar informe final'}
        >
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Título *</label>
              <input
                required
                className="input-field"
                placeholder="Ej: Informe final de gestión 2026"
                value={form.titulo}
                onChange={e => setForm(p => ({ ...p, titulo: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Período de seguimiento</label>
              <select
                className="input-field"
                value={form.periodo_id}
                onChange={e => setForm(p => ({ ...p, periodo_id: e.target.value }))}
              >
                <option value="">— Sin período específico —</option>
                {periodos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
              <textarea
                rows={3}
                className="input-field"
                placeholder="Resumen o notas sobre el informe (opcional)"
                value={form.descripcion}
                onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                {editing ? 'Reemplazar archivo (opcional)' : 'Archivo del informe *'}
              </label>
              <input
                type="file"
                accept={ACCEPT}
                required={!editing}
                className="block w-full text-sm text-gray-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-primary-50 file:text-primary-700 file:font-medium hover:file:bg-primary-100"
                onChange={e => setForm(p => ({ ...p, archivo: e.target.files?.[0] || null }))}
              />
              <p className="text-xs text-gray-400 mt-1">
                PDF (recomendado, se visualiza en línea), Word, Excel o PowerPoint. Máximo 50 MB.
                {editing && <> Archivo actual: <strong>{editing.nombre_original}</strong></>}
              </p>
            </div>
            {!editing && (
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox" className="rounded text-primary-600"
                  checked={form.notificar}
                  onChange={e => setForm(p => ({ ...p, notificar: e.target.checked }))}
                />
                Notificar a todos los usuarios (en el aplicativo y por correo)
              </label>
            )}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" disabled={guardando} onClick={() => setModalForm(false)} className="btn-secondary">
                Cancelar
              </button>
              <button type="submit" disabled={guardando} className="btn-primary">
                {guardando ? 'Guardando…' : editing ? 'Guardar' : 'Publicar'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
