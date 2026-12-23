import { useState, useEffect } from 'react';
import { Plus, Edit, Trash2, ShieldCheck, User, Building2, UserCheck, AlertTriangle, FileDown } from 'lucide-react';
import { descargarArchivo } from '../utils/descargas';
import api from '../services/api';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import { TIPO_PLAN, tipoDe } from '../utils/planes';

const ROL_LABELS = {
  admin:            { label: 'Admin',        color: 'badge-blue',  icon: ShieldCheck },
  consultor:        { label: 'Consultor',    color: 'badge-green', icon: User        },
  area_estrategica: { label: 'Encargado',    color: 'badge-purple', icon: Building2   },
  lider_area:       { label: 'Líder',        color: 'badge-yellow', icon: UserCheck   },
};

/** Rol dentro del área para cada rol general que se asigna a áreas */
const ROL_AREA = { area_estrategica: 'encargado', lider_area: 'lider' };

export default function Usuarios() {
  const { user: currentUser } = useAuth();
  const { activePlan, planes } = usePlan();
  const planPorId = id => planes.find(p => p.id === id);
  const cfgPlan = tipoDe(activePlan);
  const [usuarios, setUsuarios] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [filtroRol, setFiltroRol] = useState('');
  const [areas,    setAreas]    = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [modal,    setModal]    = useState(false);
  const [editing,  setEditing]  = useState(null);
  const [form, setForm] = useState({
    nombre: '', email: '', password: '', rol: 'consultor', activo: true, area_ids: [],
  });

  useEffect(() => { fetchData(); }, []);
  useEffect(() => {
    if (activePlan?.id)
      api.get('/areas?plan_id=' + activePlan.id)
        .then(r => setAreas(r.data.data || []))
        .catch(() => {});
  }, [activePlan]);

  const fetchData = () => {
    setLoading(true);
    api.get('/usuarios')
      .then(r => setUsuarios(r.data.data))
      .catch(() => toast.error('Error cargando usuarios'))
      .finally(() => setLoading(false));
  };

  const toggleArea = id =>
    setForm(p => ({
      ...p,
      area_ids: p.area_ids.includes(id)
        ? p.area_ids.filter(x => x !== id)
        : [...p.area_ids, id],
    }));

  const openCreate = () => {
    setEditing(null);
    setForm({ nombre: '', email: '', password: '', rol: 'consultor', activo: true, area_ids: [] });
    setModal(true);
  };

  const openEdit = u => {
    setEditing(u);
    setForm({
      nombre: u.nombre, email: u.email, password: '', rol: u.rol,
      activo: u.activo, area_ids: (u.areas || []).map(a => a.id),
    });
    setModal(true);
  };

  // Quién ocupa cada cargo en cada área (solo usuarios activos)
  const ocupante = (areaId, rolArea) =>
    usuarios.find(u => u.activo && (u.areas || []).some(a => a.id === areaId && a.rol_area === rolArea));

  const handleSave = async e => {
    e.preventDefault();
    try {
      const payload = { ...form };
      if (!payload.password) delete payload.password;
      if (editing) {
        await api.put(`/usuarios/${editing.id}`, payload);
        toast.success('Usuario actualizado');
      } else {
        if (!payload.password) return toast.error('La contraseña es requerida');
        await api.post('/usuarios', payload);
        toast.success('Usuario creado');
      }
      setModal(false);
      fetchData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error guardando');
    }
  };

  const handleDelete = async id => {
    if (id === currentUser.id) return toast.error('No puedes desactivar tu propio usuario');
    if (!confirm('¿Desactivar este usuario?')) return;
    try { await api.delete(`/usuarios/${id}`); toast.success('Usuario desactivado'); fetchData(); }
    catch { toast.error('Error'); }
  };

  const texto = busqueda.trim().toLowerCase();
  const usuariosFiltrados = usuarios.filter(u =>
    (!filtroRol || u.rol === filtroRol) &&
    (!texto ||
      u.nombre.toLowerCase().includes(texto) ||
      u.email.toLowerCase().includes(texto) ||
      (u.areas || []).some(a => (a.nombre || '').toLowerCase().includes(texto)))
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
        <div className="flex gap-2 flex-wrap">
          <input
            className="input-field max-w-xs"
            placeholder="Buscar por nombre, correo o área…"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
          />
          <select className="input-field max-w-[200px]" value={filtroRol} onChange={e => setFiltroRol(e.target.value)}>
            <option value="">Todos los roles</option>
            <option value="admin">Administradores</option>
            <option value="consultor">Consultores</option>
            <option value="area_estrategica">Encargados de área</option>
            <option value="lider_area">Líderes de área</option>
          </select>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => descargarArchivo('/usuarios/exportar', 'usuarios.xlsx')}
            className="btn-secondary"
            title="Descargar en Excel el listado de usuarios con sus áreas asignadas"
          >
            <FileDown size={16} /> Descargar listado
          </button>
          <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Nuevo Usuario</button>
        </div>
      </div>

      {/* Cobertura: cada área debe tener un encargado y un líder */}
      {!loading && areas.length > 0 && (
        <div className="card overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
            <h2 className="text-sm font-semibold text-gray-700 flex items-center gap-2 flex-wrap">
              Responsables por área estratégica
              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium ${cfgPlan.badge}`}>
                <cfgPlan.icon size={11} /> {activePlan?.nombre}
              </span>
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200">
                <tr>
                  <th className="text-left px-4 py-2 font-semibold text-gray-600 text-xs">Área</th>
                  <th className="text-left px-4 py-2 font-semibold text-gray-600 text-xs">Encargado</th>
                  <th className="text-left px-4 py-2 font-semibold text-gray-600 text-xs">Líder</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {areas.map(a => (
                  <tr key={a.id}>
                    <td className="px-4 py-2 text-gray-700">
                      {a.codigo && <span className="text-xs text-gray-400 mr-1">[{a.codigo}]</span>}
                      {a.nombre}
                    </td>
                    {['encargado', 'lider'].map(r => {
                      const u = ocupante(a.id, r);
                      return (
                        <td key={r} className="px-4 py-2 text-xs">
                          {u ? <span className="text-gray-700">{u.nombre}</span> : (
                            <span className="inline-flex items-center gap-1 text-amber-700">
                              <AlertTriangle size={12} /> Sin asignar
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-16"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-700" /></div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs">Usuario</th>
                  <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs">Email</th>
                  <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs">Rol</th>
                  <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs">Áreas</th>
                  <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs">Estado</th>
                  <th className="text-left px-4 py-3 font-semibold text-gray-600 text-xs">Último acceso</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {usuariosFiltrados.map(u => {
                  const rc = ROL_LABELS[u.rol] || { label: u.rol, color: 'badge-green', icon: User };
                  const RI = rc.icon;
                  return (
                    <tr key={u.id} className={`hover:bg-gray-50 ${!u.activo ? 'opacity-50' : ''}`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 text-xs font-bold">
                            {u.nombre[0]?.toUpperCase()}
                          </div>
                          <span className="font-medium text-gray-800">{u.nombre}</span>
                          {u.id === currentUser.id && <span className="text-xs text-gray-400">(yo)</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-gray-600">{u.email}</td>
                      <td className="px-4 py-3">
                        <span className={`${rc.color} inline-flex items-center gap-1`}>
                          <RI size={11} /> {rc.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {u.areas && u.areas.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {u.areas.map(a => {
                              const plan = planPorId(a.plan_id);
                              const c = TIPO_PLAN[plan?.tipo];
                              return (
                                <span
                                  key={a.id}
                                  title={plan ? plan.nombre : ''}
                                  className={`text-xs px-2 py-0.5 rounded-full border ${c ? c.badge : 'bg-gray-50 text-gray-600 border-gray-200'}`}
                                >
                                  {c && <strong className="mr-1">{c.sigla}</strong>}{a.nombre}
                                </span>
                              );
                            })}
                          </div>
                        ) : <span className="text-xs text-gray-400">—</span>}
                      </td>
                      <td className="px-4 py-3">
                        <span className={u.activo ? 'badge-green' : 'badge-red'}>{u.activo ? 'Activo' : 'Inactivo'}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-400">
                        {u.ultimo_acceso ? new Date(u.ultimo_acceso).toLocaleString('es-CO') : 'Nunca'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1 justify-end">
                          <button onClick={() => openEdit(u)} className="p-1.5 text-gray-400 hover:text-primary-600 rounded hover:bg-primary-50"><Edit size={14} /></button>
                          <button onClick={() => handleDelete(u.id)} className="p-1.5 text-gray-400 hover:text-red-600 rounded hover:bg-red-50"><Trash2 size={14} /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Editar Usuario' : 'Nuevo Usuario'} size="lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nombre completo *</label>
            <input required className="input-field" value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Correo electrónico *</label>
            <input required type="email" className="input-field" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Contraseña {editing ? '(dejar vacío para no cambiar)' : '*'}
            </label>
            <input
              type="password"
              className="input-field"
              placeholder={editing ? 'Nueva contraseña (opcional)' : 'Mínimo 6 caracteres'}
              value={form.password}
              onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
              required={!editing}
              minLength={editing ? 0 : 6}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Rol</label>
              <select className="input-field" value={form.rol}
                onChange={e => setForm(p => ({ ...p, rol: e.target.value, area_ids: [] }))}>
                <option value="consultor">Consultor</option>
                <option value="admin">Administrador</option>
                <option value="area_estrategica">Encargado de Área Estratégica</option>
                <option value="lider_area">Líder de Área Estratégica</option>
              </select>
            </div>
            {editing && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Estado</label>
                <select className="input-field" value={form.activo} onChange={e => setForm(p => ({ ...p, activo: e.target.value === 'true' }))}>
                  <option value="true">Activo</option>
                  <option value="false">Inactivo</option>
                </select>
              </div>
            )}
          </div>

          {/* Asignación de áreas - encargados y líderes */}
          {ROL_AREA[form.rol] && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Áreas asignadas en <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs ${cfgPlan.badge}`}>
                  <cfgPlan.icon size={11} /> {activePlan?.nombre}
                </span>
              </label>
              {areas.length === 0 ? (
                <p className="text-xs text-gray-400">No hay áreas disponibles para el plan activo.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto border border-gray-200 rounded-lg p-3">
                  {areas.map(a => {
                    const otro = ocupante(a.id, ROL_AREA[form.rol]);
                    const ocupada = otro && otro.id !== editing?.id;
                    return (
                      <label key={a.id} className={`flex items-center gap-2 rounded p-1 ${ocupada ? 'opacity-60' : 'cursor-pointer hover:bg-gray-50'}`}>
                        <input
                          type="checkbox"
                          disabled={ocupada}
                          checked={form.area_ids.includes(a.id)}
                          onChange={() => toggleArea(a.id)}
                          className="w-4 h-4 rounded border-gray-300 text-primary-600"
                        />
                        <span className="text-sm text-gray-700">
                          {a.codigo && <span className="text-xs text-gray-400 mr-1">[{a.codigo}]</span>}
                          {a.nombre}
                          {ocupada && <span className="text-xs text-gray-400 ml-1">— asignada a {otro.nombre}</span>}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              <p className="text-xs text-gray-400 mt-1">
                {form.rol === 'lider_area'
                  ? 'El líder revisará y aprobará o rechazará las solicitudes de estas áreas.'
                  : 'El encargado solo podrá solicitar cambios en variables de las áreas asignadas.'}
                {' '}Cada área admite un solo encargado y un solo líder.
                {' '}Las áreas de otros planes se asignan cambiando de plan en la barra lateral y se conservan al guardar.
              </p>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModal(false)} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary">Guardar</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
