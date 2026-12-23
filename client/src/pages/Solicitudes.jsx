import { useState, useEffect, useRef } from 'react';
import {
  ClipboardList, Plus, CheckCircle2, XCircle, Clock, FileText, Eye,
  AlertTriangle, Upload, Download, X, UserCheck, ShieldCheck, Send, History,
  RotateCcw, Ban,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';

const ESTADO_SOL = {
  pendiente_lider:   { label: 'Pendiente líder',          icon: Clock,        cls: 'bg-yellow-100 text-yellow-700 border-yellow-200' },
  rechazada_lider:   { label: 'Rechazada por el líder',   icon: XCircle,      cls: 'bg-red-100    text-red-700    border-red-200'    },
  pendiente_admin:   { label: 'Pendiente administrador',  icon: Clock,        cls: 'bg-blue-100   text-blue-700   border-blue-200'   },
  aprobada_aplicada: { label: 'Aprobada y aplicada',      icon: CheckCircle2, cls: 'bg-green-100  text-green-700  border-green-200'  },
  rechazada_admin:   { label: 'Rechazada por el admin.',  icon: XCircle,      cls: 'bg-red-100    text-red-700    border-red-200'    },
};

const ACCION_HIST = {
  creada:          { label: 'Solicitud registrada',          icon: Send,         cls: 'text-primary-600 bg-primary-50' },
  aprobada_lider:  { label: 'Aprobada por el líder',         icon: UserCheck,    cls: 'text-green-600   bg-green-50'   },
  rechazada_lider: { label: 'Rechazada por el líder',        icon: XCircle,      cls: 'text-red-600     bg-red-50'     },
  aprobada_admin:  { label: 'Aprobada y aplicada (admin.)',  icon: ShieldCheck,  cls: 'text-green-600   bg-green-50'   },
  rechazada_admin: { label: 'Rechazada por el administrador', icon: XCircle,     cls: 'text-red-600     bg-red-50'     },
  subsanada:       { label: 'Corregida y reenviada',         icon: RotateCcw,    cls: 'text-amber-600   bg-amber-50'   },
  desistida:       { label: 'Se decidió no subsanar',        icon: Ban,          cls: 'text-gray-600    bg-gray-100'   },
};

/** Rechazada por el administrador y el área aún puede corregirla y reenviarla */
const esSubsanable = sol => sol?.estado === 'rechazada_admin' && !!Number(sol?.permite_subsanar ?? 0);
const FILTRO_SUBSANAR = 'por_subsanar';

const leerDetalle = d => {
  if (!d) return null;
  if (typeof d === 'object') return d;
  try { return JSON.parse(d); } catch { return null; }
};

const EXTENSIONES = '.pdf,.doc,.docx,.odt,.txt,.xls,.xlsx,.ods,.csv,.ppt,.pptx,.png,.jpg,.jpeg,.gif,.webp';
const MAX_ARCHIVOS = 10;

const fmt     = d => d ? new Date(d).toLocaleString('es-CO')  : '—';
const fmtDate = d => d ? new Date(d).toLocaleDateString('es-CO', { day:'2-digit', month:'short', year:'numeric' }) : '—';
const fmtSize = b => !b ? '' : b < 1024 * 1024 ? `${Math.round(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`;

function EstadoBadge({ estado, sol }) {
  if (sol && esSubsanable(sol)) {
    return (
      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border font-medium whitespace-nowrap bg-amber-100 text-amber-800 border-amber-200">
        <RotateCcw size={11} />Rechazada · puede subsanarse
      </span>
    );
  }
  const cfg  = ESTADO_SOL[estado];
  const Icon = cfg?.icon || Clock;
  return (
    <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border font-medium whitespace-nowrap ${cfg?.cls}`}>
      <Icon size={11} />{cfg?.label || estado}
    </span>
  );
}

/** Registro → Revisión líder → Aprobación administrador */
function Etapas({ estado }) {
  const pasos = [
    { label: 'Registro',       ok: true },
    { label: 'Revisión líder', ok: ['pendiente_admin', 'aprobada_aplicada', 'rechazada_admin'].includes(estado),
      fail: estado === 'rechazada_lider', actual: estado === 'pendiente_lider' },
    { label: 'Aprobación admin.', ok: estado === 'aprobada_aplicada',
      fail: estado === 'rechazada_admin', actual: estado === 'pendiente_admin' },
  ];
  return (
    <div className="flex items-center gap-2">
      {pasos.map((p, i) => (
        <div key={p.label} className="flex items-center gap-2 flex-1">
          <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
            p.fail ? 'bg-red-500 text-white' : p.ok ? 'bg-green-500 text-white'
                   : p.actual ? 'bg-yellow-400 text-white' : 'bg-gray-200 text-gray-500'
          }`}>
            {p.fail ? <X size={12} /> : p.ok ? <CheckCircle2 size={12} /> : i + 1}
          </div>
          <span className="text-xs text-gray-600">{p.label}</span>
          {i < pasos.length - 1 && <div className="flex-1 h-px bg-gray-200" />}
        </div>
      ))}
    </div>
  );
}

export default function Solicitudes() {
  const { isAdmin, isAreaUser, isLider } = useAuth();
  const { activePlan } = usePlan();
  const planId = activePlan?.id;

  // Estado que cada revisor tiene en su bandeja
  const estadoBandeja = isLider() ? 'pendiente_lider' : isAdmin() ? 'pendiente_admin' : '';

  const [solicitudes,    setSolicitudes]    = useState([]);
  const [periodoActivo,  setPeriodoActivo]  = useState(null);
  const [variables,      setVariables]      = useState([]);
  const [loading,        setLoading]        = useState(true);
  const [filtroEstado,   setFiltroEstado]   = useState(estadoBandeja);

  // Modal nueva solicitud
  const [modalNueva,  setModalNueva]  = useState(false);
  const [enviando,    setEnviando]    = useState(false);
  const [formNueva, setFormNueva] = useState({
    periodo_id: '', variable_id: '', valor_propuesto: '', justificacion: '',
  });
  const [archivos, setArchivos] = useState([]);
  const fileRef = useRef();

  // Modal detalle / resolución
  const [modalDetalle,    setModalDetalle]    = useState(false);
  const [detalle,         setDetalle]         = useState(null);
  const [observacion,     setObservacion]     = useState('');
  const [accion,          setAccion]          = useState(''); // 'aprobar' | 'rechazar'
  const [modalResol,      setModalResol]      = useState(false);
  const [resolviendo,     setResolviendo]     = useState(false);
  const [permiteSubsanar, setPermiteSubsanar] = useState(true);

  // Modal subsanación (encargado o líder)
  const [modalSub,   setModalSub]   = useState(false);
  const [formSub,    setFormSub]    = useState({ valor_propuesto: '', justificacion: '', observacion: '' });
  const [archivosSub, setArchivosSub] = useState([]);
  const [quitarAdj,  setQuitarAdj]  = useState([]);
  const [subsanando, setSubsanando] = useState(false);
  const fileRefSub = useRef();

  useEffect(() => { if (planId) init(); }, [planId]);

  const init = async () => {
    setLoading(true);
    try {
      const [solRes, perRes, varRes, areasRes] = await Promise.all([
        api.get(`/solicitudes?plan_id=${planId}`),
        api.get(`/periodos?plan_id=${planId}`),
        api.get(`/variables?plan_id=${planId}`),
        isAreaUser() ? api.get('/usuarios/mis-areas') : Promise.resolve({ data: { data: [] } }),
      ]);
      setSolicitudes(solRes.data.data);
      setPeriodoActivo(perRes.data.data.find(p => p.estado === 'activo') || null);

      // El encargado solo puede reportar variables de las áreas a su cargo
      const misAreas = areasRes.data.data.filter(a => a.rol_area === 'encargado').map(a => a.id);
      setVariables(varRes.data.data.filter(v => misAreas.includes(v.area_id)));
    } catch {
      toast.error('Error cargando datos');
    } finally {
      setLoading(false);
    }
  };

  // ── Nueva solicitud (encargado) ─────────────────────────────
  const openNueva = () => {
    if (!periodoActivo) return toast.error('No hay un periodo de seguimiento activo en este momento.');
    setFormNueva({ periodo_id: periodoActivo.id, variable_id: '', valor_propuesto: '', justificacion: '' });
    setArchivos([]);
    setModalNueva(true);
  };

  const agregarArchivos = (lista, setter = setArchivos, ref = fileRef) => {
    const nuevos = Array.from(lista || []);
    setter(prev => {
      const todos = [...prev, ...nuevos.filter(n => !prev.some(p => p.name === n.name && p.size === n.size))];
      if (todos.length > MAX_ARCHIVOS) toast.error(`Máximo ${MAX_ARCHIVOS} archivos por solicitud`);
      return todos.slice(0, MAX_ARCHIVOS);
    });
    if (ref.current) ref.current.value = '';
  };

  const handleNuevaSubmit = async e => {
    e.preventDefault();
    if (!archivos.length) return toast.error('Adjunte al menos un documento soporte');
    setEnviando(true);
    try {
      const fd = new FormData();
      fd.append('periodo_id',      formNueva.periodo_id);
      fd.append('variable_id',     formNueva.variable_id);
      fd.append('valor_propuesto', formNueva.valor_propuesto);
      fd.append('justificacion',   formNueva.justificacion);
      archivos.forEach(f => fd.append('documentos', f));

      const { data } = await api.post('/solicitudes', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success(data.message || 'Solicitud enviada correctamente');
      setModalNueva(false);
      init();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error enviando solicitud');
    } finally {
      setEnviando(false);
    }
  };

  // ── Detalle ──────────────────────────────────────────────────
  const openDetalle = async sol => {
    setDetalle({ ...sol, adjuntos: null, historial: null });
    setModalDetalle(true);
    try {
      const { data } = await api.get(`/solicitudes/${sol.id}`);
      setDetalle(data.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error cargando detalle');
    }
  };

  const descargar = async adj => {
    try {
      const r = await api.get(`/solicitudes/${detalle.id}/adjuntos/${adj.id}`, { responseType: 'blob' });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = adj.nombre_original;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('No se pudo descargar el documento');
    }
  };

  // ── Resolución (líder o administrador) ───────────────────────
  const puedeResolver = sol =>
    (isLider() && sol.estado === 'pendiente_lider') ||
    (isAdmin() && sol.estado === 'pendiente_admin');

  const openResolucion = (sol, acc) => {
    setDetalle(prev => (prev?.id === sol.id ? prev : sol));
    setAccion(acc);
    setObservacion('');
    setPermiteSubsanar(true);
    setModalResol(true);
  };

  const handleResolucion = async e => {
    e.preventDefault();
    const etapa = isLider() ? 'lider/' : '';
    setResolviendo(true);
    try {
      const body = { observacion };
      if (isAdmin() && accion === 'rechazar') body.permite_subsanar = permiteSubsanar;
      const { data } = await api.put(`/solicitudes/${detalle.id}/${etapa}${accion}`, body);
      toast.success(data.message);
      setModalResol(false);
      setModalDetalle(false);
      init();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error');
    } finally {
      setResolviendo(false);
    }
  };

  // ── Subsanación (encargado o líder del área) ─────────────────
  const puedeSubsanar = sol => (isAreaUser() || isLider()) && esSubsanable(sol);

  const openSubsanar = async sol => {
    setFormSub({ valor_propuesto: sol.valor_propuesto ?? '', justificacion: sol.justificacion || '', observacion: '' });
    setArchivosSub([]);
    setQuitarAdj([]);
    setModalSub(true);
    // Documentos actuales (para poder retirarlos)
    if (detalle?.id !== sol.id || !detalle?.adjuntos) {
      setDetalle({ ...sol, adjuntos: null, historial: null });
      try {
        const { data } = await api.get(`/solicitudes/${sol.id}`);
        setDetalle(data.data);
      } catch (err) {
        toast.error(err.response?.data?.message || 'Error cargando la solicitud');
      }
    }
  };

  const docsRestantes = (detalle?.adjuntos?.length || 0) - quitarAdj.length + archivosSub.length;

  const handleSubsanar = async e => {
    e.preventDefault();
    if (docsRestantes < 1) return toast.error('Debe quedar al menos un documento soporte');
    setSubsanando(true);
    try {
      const fd = new FormData();
      fd.append('valor_propuesto', formSub.valor_propuesto);
      fd.append('justificacion',   formSub.justificacion);
      fd.append('observacion',     formSub.observacion);
      fd.append('quitar_adjuntos', JSON.stringify(quitarAdj));
      archivosSub.forEach(f => fd.append('documentos', f));
      const { data } = await api.put(`/solicitudes/${detalle.id}/subsanar`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success(data.message);
      setModalSub(false);
      setModalDetalle(false);
      init();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error reenviando la solicitud');
    } finally {
      setSubsanando(false);
    }
  };

  const handleDesistir = async sol => {
    if (!window.confirm(`¿Confirmas que NO se subsanará la solicitud #${sol.id}? El rechazo quedará definitivo.`)) return;
    try {
      const { data } = await api.put(`/solicitudes/${sol.id}/desistir`, {});
      toast.success(data.message);
      setModalDetalle(false);
      init();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error');
    }
  };

  // ── Filtro ───────────────────────────────────────────────────
  const filtradas = solicitudes.filter(s =>
    !filtroEstado || (filtroEstado === FILTRO_SUBSANAR ? esSubsanable(s) : s.estado === filtroEstado));
  const porSubsanar = solicitudes.filter(esSubsanable).length;

  const varVariable = variables.find(v => v.id === parseInt(formNueva.variable_id));

  const descripcionRol = isAdmin()
    ? 'Aprobación final de las solicitudes ya revisadas por los líderes de área.'
    : isLider()
      ? 'Revisa las solicitudes registradas por el encargado de tu área.'
      : isAreaUser()
        ? 'Reporta cambios en las variables de tu área durante el periodo activo.'
        : 'Consulta el estado de las solicitudes de cambio.';

  if (!planId) return (
    <div className="card p-12 text-center">
      <p className="text-gray-500">No hay un plan activo. Ve a <strong>Planes</strong> y activa uno.</p>
    </div>
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2">
            <ClipboardList size={22} className="text-primary-600" />
            Solicitudes de Cambio
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">{descripcionRol}</p>
        </div>
        {isAreaUser() && (
          <button onClick={openNueva} className="btn-primary" disabled={!periodoActivo}>
            <Plus size={16} /> Nueva Solicitud
          </button>
        )}
      </div>

      {/* Banner periodo */}
      {periodoActivo ? (
        <div className="px-4 py-3 bg-green-50 border border-green-200 rounded-lg flex items-center gap-3 text-sm">
          <CheckCircle2 size={18} className="text-green-600 flex-shrink-0" />
          <div>
            <span className="font-semibold text-green-800">Periodo activo: {periodoActivo.nombre}</span>
            <span className="text-green-700 ml-2">
              Del {fmtDate(periodoActivo.fecha_inicio)} al {fmtDate(periodoActivo.fecha_cierre)}
            </span>
          </div>
        </div>
      ) : (
        <div className="px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-3 text-sm">
          <AlertTriangle size={18} className="text-amber-600 flex-shrink-0" />
          <span className="text-amber-800">
            No hay un periodo de seguimiento activo. Las solicitudes solo se pueden enviar durante
            los periodos habilitados por el administrador.
          </span>
        </div>
      )}

      {/* Aviso de solicitudes por subsanar */}
      {(isAreaUser() || isLider()) && porSubsanar > 0 && (
        <button
          onClick={() => setFiltroEstado(FILTRO_SUBSANAR)}
          className="w-full text-left px-4 py-3 bg-amber-50 border border-amber-200 rounded-lg flex items-center gap-3 text-sm hover:bg-amber-100"
        >
          <RotateCcw size={18} className="text-amber-600 flex-shrink-0" />
          <span className="text-amber-800">
            <strong>{porSubsanar}</strong> solicitud{porSubsanar !== 1 ? 'es' : ''} rechazada{porSubsanar !== 1 ? 's' : ''} por el
            administrador {porSubsanar !== 1 ? 'pueden' : 'puede'} subsanarse: revisa el motivo, corrige y vuelve a enviar.
          </span>
        </button>
      )}

      {/* Filtros */}
      <div className="flex gap-2 flex-wrap">
        {porSubsanar > 0 && (
          <button
            onClick={() => setFiltroEstado(FILTRO_SUBSANAR)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              filtroEstado === FILTRO_SUBSANAR
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-white text-amber-700 border-amber-300 hover:border-amber-400'
            }`}
          >
            Por subsanar <span className="ml-1.5 bg-black/10 px-1 rounded">{porSubsanar}</span>
          </button>
        )}
        {['', ...Object.keys(ESTADO_SOL)].map(e => (
          <button
            key={e}
            onClick={() => setFiltroEstado(e)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              filtroEstado === e
                ? 'bg-primary-600 text-white border-primary-600'
                : 'bg-white text-gray-600 border-gray-200 hover:border-primary-300'
            }`}
          >
            {e === '' ? 'Todas' : e === estadoBandeja ? `Por revisar` : ESTADO_SOL[e].label}
            {e !== '' && (
              <span className="ml-1.5 bg-black/10 px-1 rounded">
                {solicitudes.filter(s => s.estado === e).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Lista */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-700" />
        </div>
      ) : filtradas.length === 0 ? (
        <div className="card p-12 text-center text-gray-400">No hay solicitudes para mostrar.</div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600">#</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600">Variable</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600">Solicitante</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600">Periodo</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-gray-600">Valor Ant.</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-gray-600">Valor Prop.</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600">Estado</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600">Fecha envio</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filtradas.map(s => (
                  <tr key={s.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-xs text-gray-400">{s.id}</td>
                    <td className="px-4 py-3">
                      <span className="font-mono text-xs bg-gray-100 text-primary-700 px-1.5 py-0.5 rounded">
                        {s.variable_nombre}
                      </span>
                      {s.area_nombre && <p className="text-xs text-gray-400 mt-0.5">{s.area_nombre}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">{s.usuario_nombre}</td>
                    <td className="px-4 py-3 text-xs text-gray-600">{s.periodo_nombre}</td>
                    <td className="px-4 py-3 text-right font-mono text-gray-500">{s.valor_anterior}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-gray-800">{s.valor_propuesto}</td>
                    <td className="px-4 py-3">
                      <EstadoBadge estado={s.estado} sol={s} />
                      {Number(s.subsanaciones) > 0 && (
                        <p className="text-[11px] text-amber-700 mt-0.5">Subsanada {s.subsanaciones} {Number(s.subsanaciones) === 1 ? 'vez' : 'veces'}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-400">{fmt(s.fecha_envio)}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1 justify-end">
                        <button
                          onClick={() => openDetalle(s)}
                          className="p-1.5 text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded"
                          title="Ver detalle e historial"
                        >
                          <Eye size={14} />
                        </button>
                        {puedeSubsanar(s) && (
                          <button
                            onClick={() => openSubsanar(s)}
                            className="p-1.5 text-amber-600 hover:bg-amber-50 rounded"
                            title="Subsanar: corregir y volver a enviar"
                          >
                            <RotateCcw size={14} />
                          </button>
                        )}
                        {puedeResolver(s) && (
                          <>
                            <button
                              onClick={() => openResolucion(s, 'aprobar')}
                              className="p-1.5 text-green-600 hover:bg-green-50 rounded"
                              title="Aprobar"
                            >
                              <CheckCircle2 size={14} />
                            </button>
                            <button
                              onClick={() => openResolucion(s, 'rechazar')}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                              title="Rechazar"
                            >
                              <XCircle size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Modal nueva solicitud ────────────────────────────── */}
      <Modal open={modalNueva} onClose={() => setModalNueva(false)} title="Nueva Solicitud de Cambio" size="lg">
        <form onSubmit={handleNuevaSubmit} className="space-y-4">
          {periodoActivo && (
            <div className="px-3 py-2 bg-green-50 border border-green-200 rounded-lg text-xs text-green-700">
              Periodo: <strong>{periodoActivo.nombre}</strong> —
              Cierre: <strong>{fmtDate(periodoActivo.fecha_cierre)}</strong>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Variable a modificar *</label>
            <select
              required
              className="input-field"
              value={formNueva.variable_id}
              onChange={e => setFormNueva(p => ({ ...p, variable_id: e.target.value }))}
            >
              <option value="">Seleccionar variable...</option>
              {variables.map(v => (
                <option key={v.id} value={v.id}>{v.nombre} — {v.descripcion || v.unidad || ''}</option>
              ))}
            </select>
            {variables.length === 0 && (
              <p className="text-xs text-amber-700 mt-1">No tiene variables asignadas en sus áreas estratégicas.</p>
            )}
          </div>

          {varVariable && (
            <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs">
              Valor actual: <strong className="font-mono text-primary-700">{varVariable.valor_actual}</strong>
              {varVariable.unidad && <span className="text-gray-500 ml-1">{varVariable.unidad}</span>}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nuevo valor propuesto *</label>
            <input
              required type="number" step="any"
              className="input-field font-mono"
              placeholder="0"
              value={formNueva.valor_propuesto}
              onChange={e => setFormNueva(p => ({ ...p, valor_propuesto: e.target.value }))}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Justificacion del cambio *</label>
            <textarea
              required rows={3}
              className="input-field"
              placeholder="Explique la razon del cambio propuesto..."
              value={formNueva.justificacion}
              onChange={e => setFormNueva(p => ({ ...p, justificacion: e.target.value }))}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Documentos soporte <span className="text-red-500">*</span>
              <span className="text-gray-400 font-normal ml-1">
                (PDF, Word, Excel, PowerPoint, imágenes… — hasta {MAX_ARCHIVOS} archivos de 10 MB)
              </span>
            </label>
            <div
              onClick={() => fileRef.current?.click()}
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); agregarArchivos(e.dataTransfer.files); }}
              className="border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors border-gray-300 hover:border-primary-400 hover:bg-primary-50"
            >
              <div className="flex items-center justify-center gap-2 text-gray-400">
                <Upload size={18} />
                <span className="text-sm">Haga clic o arrastre archivos aquí</span>
              </div>
            </div>
            <input
              ref={fileRef}
              type="file"
              multiple
              className="hidden"
              accept={EXTENSIONES}
              onChange={e => agregarArchivos(e.target.files)}
            />
            {archivos.length > 0 && (
              <ul className="mt-2 space-y-1">
                {archivos.map((f, i) => (
                  <li key={f.name + f.size} className="flex items-center gap-2 px-3 py-1.5 bg-green-50 border border-green-200 rounded text-sm text-green-800">
                    <FileText size={14} className="flex-shrink-0" />
                    <span className="truncate flex-1">{f.name}</span>
                    <span className="text-xs text-green-600">{fmtSize(f.size)}</span>
                    <button type="button" onClick={() => setArchivos(a => a.filter((_, j) => j !== i))}
                      className="text-green-700 hover:text-red-600" title="Quitar">
                      <X size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalNueva(false)} className="btn-secondary">Cancelar</button>
            <button type="submit" className="btn-primary" disabled={enviando}>
              {enviando ? 'Enviando...' : 'Enviar a revisión del líder'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── Modal detalle ────────────────────────────────────── */}
      <Modal open={modalDetalle} onClose={() => setModalDetalle(false)} title={`Solicitud #${detalle?.id ?? ''}`} size="lg">
        {detalle && (
          <div className="space-y-4 text-sm">
            <Etapas estado={detalle.estado} />

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-gray-500 mb-0.5">Variable</p>
                <p className="font-mono font-bold text-primary-700">{detalle.variable_nombre}</p>
                {detalle.area_nombre && <p className="text-xs text-gray-500">{detalle.area_nombre}</p>}
              </div>
              <div>
                <p className="text-xs text-gray-500 mb-0.5">Estado</p>
                <EstadoBadge estado={detalle.estado} sol={detalle} />
                {Number(detalle.subsanaciones) > 0 && (
                  <p className="text-[11px] text-amber-700 mt-1">Subsanada {detalle.subsanaciones} {Number(detalle.subsanaciones) === 1 ? 'vez' : 'veces'}</p>
                )}
              </div>
              <div>
                <p className="text-xs text-gray-500 mb-0.5">Valor anterior</p>
                <p className="font-mono font-bold text-gray-600">{detalle.valor_anterior}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 mb-0.5">Valor propuesto</p>
                <p className="font-mono font-bold text-gray-800">{detalle.valor_propuesto}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 mb-0.5">Solicitado por</p>
                <p className="font-medium">{detalle.usuario_nombre}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 mb-0.5">Periodo</p>
                <p>{detalle.periodo_nombre}</p>
              </div>
            </div>

            <div>
              <p className="text-xs text-gray-500 mb-1">Justificacion</p>
              <p className="bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-sm whitespace-pre-line">
                {detalle.justificacion}
              </p>
            </div>

            {detalle.observacion_lider && (
              <div>
                <p className="text-xs text-gray-500 mb-1">Observacion del líder ({detalle.lider_nombre})</p>
                <p className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-sm text-amber-800 whitespace-pre-line">
                  {detalle.observacion_lider}
                </p>
              </div>
            )}

            {detalle.observacion_admin && (
              <div>
                <p className="text-xs text-gray-500 mb-1">Observacion del administrador ({detalle.aprobado_por_nombre})</p>
                <p className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-sm text-amber-800 whitespace-pre-line">
                  {detalle.observacion_admin}
                </p>
              </div>
            )}

            <div>
              <p className="text-xs text-gray-500 mb-1">Documentos soporte</p>
              {!detalle.adjuntos ? (
                <p className="text-xs text-gray-400">Cargando...</p>
              ) : detalle.adjuntos.length === 0 ? (
                <p className="text-xs text-gray-400">Sin documentos.</p>
              ) : (
                <ul className="space-y-1">
                  {detalle.adjuntos.map(a => (
                    <li key={a.id}>
                      <button onClick={() => descargar(a)}
                        className="inline-flex items-center gap-2 text-primary-600 hover:underline text-sm">
                        <Download size={14} />
                        {a.nombre_original}
                        {a.tamano_bytes && <span className="text-xs text-gray-400">({fmtSize(a.tamano_bytes)})</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Trazabilidad */}
            <div>
              <p className="text-xs text-gray-500 mb-2 flex items-center gap-1"><History size={12} /> Historial</p>
              {!detalle.historial ? (
                <p className="text-xs text-gray-400">Cargando...</p>
              ) : (
                <ol className="relative border-l border-gray-200 ml-3 space-y-3">
                  {detalle.historial.map(h => {
                    const cfg  = ACCION_HIST[h.accion] || { label: h.accion, icon: Clock, cls: 'text-gray-600 bg-gray-50' };
                    const Icon = cfg.icon;
                    return (
                      <li key={h.id} className="relative ml-5">
                        <span className={`absolute -left-8 top-0 flex items-center justify-center w-6 h-6 rounded-full ${cfg.cls}`}>
                          <Icon size={12} />
                        </span>
                        <p className="text-sm font-medium text-gray-800">{cfg.label}</p>
                        <p className="text-xs text-gray-500">
                          {h.usuario_nombre || 'Usuario eliminado'} · {fmt(h.created_at)}
                        </p>
                        {h.observacion && h.accion !== 'creada' && (
                          <p className="text-xs text-gray-600 mt-0.5 whitespace-pre-line">{h.observacion}</p>
                        )}
                        {h.accion === 'subsanada' && (() => {
                          const d = leerDetalle(h.detalle);
                          if (!d) return null;
                          return (
                            <div className="text-[11px] text-gray-500 mt-1 space-y-0.5">
                              {d.valor_propuesto_anterior !== d.valor_propuesto && (
                                <p>Valor propuesto: <span className="font-mono line-through">{d.valor_propuesto_anterior}</span> → <span className="font-mono font-semibold text-gray-700">{d.valor_propuesto}</span></p>
                              )}
                              {d.justificacion_modificada && <p>Se modificó la justificación.</p>}
                              {d.adjuntos_agregados?.length > 0 && <p>Documentos agregados: {d.adjuntos_agregados.join(', ')}</p>}
                              {d.adjuntos_retirados?.length > 0 && <p>Documentos retirados: {d.adjuntos_retirados.join(', ')}</p>}
                              <p>Reenviada a: {d.enviada_a === 'administrador' ? 'administrador' : 'líder del área'}</p>
                            </div>
                          );
                        })()}
                        {h.accion === 'rechazada_admin' && leerDetalle(h.detalle)?.permite_subsanar === false && (
                          <p className="text-[11px] text-gray-500 mt-0.5">Sin opción de subsanar.</p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>

            {puedeSubsanar(detalle) && (
              <div className="pt-2 border-t border-gray-100 space-y-3">
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  El administrador rechazó la solicitud pero permite subsanarla. Revisa su observación, corrige lo
                  necesario (valor, justificación o documentos) y vuelve a enviarla
                  {isLider() ? ' directamente al administrador.' : '; pasará de nuevo por la revisión del líder.'}
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={() => openSubsanar(detalle)}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg text-sm font-medium hover:bg-amber-700"
                  >
                    <RotateCcw size={15} /> Subsanar y reenviar
                  </button>
                  <button
                    onClick={() => handleDesistir(detalle)}
                    className="flex items-center justify-center gap-2 px-4 py-2 border border-gray-300 text-gray-600 rounded-lg text-sm font-medium hover:bg-gray-50"
                  >
                    <Ban size={15} /> No subsanar
                  </button>
                </div>
              </div>
            )}

            {puedeResolver(detalle) && (
              <div className="flex gap-3 pt-2 border-t border-gray-100">
                <button
                  onClick={() => openResolucion(detalle, 'aprobar')}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700"
                >
                  <CheckCircle2 size={15} /> Aprobar
                </button>
                <button
                  onClick={() => openResolucion(detalle, 'rechazar')}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700"
                >
                  <XCircle size={15} /> Rechazar
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* ── Modal resolucion ─────────────────────────────────── */}
      <Modal
        open={modalResol}
        onClose={() => setModalResol(false)}
        title={accion === 'aprobar' ? 'Aprobar Solicitud' : 'Rechazar Solicitud'}
      >
        {detalle && (
          <form onSubmit={handleResolucion} className="space-y-4">
            <div className={`px-3 py-2 rounded-lg border text-sm ${
              accion === 'aprobar'
                ? 'bg-green-50 border-green-200 text-green-800'
                : 'bg-red-50   border-red-200   text-red-800'
            }`}>
              {accion === 'rechazar' ? (
                <span>
                  Se mantendra el valor actual de <strong>{detalle.variable_nombre}</strong>.
                  {isAdmin() && permiteSubsanar
                    ? ' El encargado y el líder del área podrán corregirla y volver a enviarla.'
                    : ' La solicitud quedará cerrada como rechazada.'}
                </span>
              ) : isLider() ? (
                <span>
                  La solicitud pasará a la bandeja del <strong>administrador</strong> para su aprobación final.
                  El valor de la variable no cambia todavía.
                </span>
              ) : (
                <span>
                  Se actualizara <strong>{detalle.variable_nombre}</strong> de{' '}
                  <strong>{detalle.variable_valor_actual ?? detalle.valor_anterior}</strong> a{' '}
                  <strong>{detalle.valor_propuesto}</strong> y
                  se recalcularan los indicadores afectados.
                </span>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Observacion {accion === 'rechazar' ? '*' : '(opcional)'}
              </label>
              <textarea
                rows={3}
                required={accion === 'rechazar'}
                className="input-field"
                placeholder={
                  accion === 'aprobar'
                    ? 'Comentario adicional (opcional)...'
                    : 'Indique el motivo del rechazo...'
                }
                value={observacion}
                onChange={e => setObservacion(e.target.value)}
              />
            </div>

            {isAdmin() && accion === 'rechazar' && (
              <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox" className="mt-0.5"
                  checked={permiteSubsanar}
                  onChange={e => setPermiteSubsanar(e.target.checked)}
                />
                <span>
                  <strong>Permitir subsanar</strong>
                  <span className="block text-xs text-gray-500">
                    El encargado y el líder del área recibirán un aviso y podrán corregir lo enviado y reenviarlo.
                    Desmarca para que el rechazo sea definitivo.
                  </span>
                </span>
              </label>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setModalResol(false)} className="btn-secondary">Cancelar</button>
              <button
                type="submit"
                disabled={resolviendo}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors disabled:opacity-60 ${
                  accion === 'aprobar'
                    ? 'bg-green-600 hover:bg-green-700'
                    : 'bg-red-600   hover:bg-red-700'
                }`}
              >
                {accion === 'aprobar' ? <><CheckCircle2 size={15} /> Aprobar</> : <><XCircle size={15} /> Rechazar</>}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* ── Modal subsanación ────────────────────────────────── */}
      <Modal open={modalSub} onClose={() => setModalSub(false)} title={`Subsanar solicitud #${detalle?.id ?? ''}`} size="lg">
        {detalle && (
          <form onSubmit={handleSubsanar} className="space-y-4">
            <div className="px-3 py-2 bg-red-50 border border-red-200 rounded-lg text-sm">
              <p className="text-xs font-semibold text-red-800 mb-0.5">
                Motivo del rechazo{detalle.aprobado_por_nombre ? ` (${detalle.aprobado_por_nombre})` : ''}
              </p>
              <p className="text-red-800 whitespace-pre-line">{detalle.observacion_admin || '—'}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg">
                Variable: <strong className="font-mono text-primary-700">{detalle.variable_nombre}</strong>
              </div>
              <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg">
                Valor actual: <strong className="font-mono">{detalle.variable_valor_actual ?? detalle.valor_anterior}</strong>
                {detalle.variable_unidad && <span className="text-gray-500 ml-1">{detalle.variable_unidad}</span>}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Valor propuesto *</label>
              <input
                required type="number" step="any" className="input-field font-mono"
                value={formSub.valor_propuesto}
                onChange={e => setFormSub(p => ({ ...p, valor_propuesto: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Justificación *</label>
              <textarea
                required rows={3} className="input-field"
                value={formSub.justificacion}
                onChange={e => setFormSub(p => ({ ...p, justificacion: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">¿Qué se corrigió? *</label>
              <textarea
                required rows={2} className="input-field"
                placeholder="Explique al revisor qué cambió respecto a lo enviado antes…"
                value={formSub.observacion}
                onChange={e => setFormSub(p => ({ ...p, observacion: e.target.value }))}
              />
            </div>

            <div>
              <p className="block text-sm font-medium text-gray-700 mb-1">Documentos soporte *</p>
              {!detalle.adjuntos ? (
                <p className="text-xs text-gray-400">Cargando documentos…</p>
              ) : detalle.adjuntos.length > 0 && (
                <ul className="space-y-1 mb-2">
                  {detalle.adjuntos.map(a => {
                    const retirado = quitarAdj.includes(a.id);
                    return (
                      <li key={a.id} className={`flex items-center gap-2 px-3 py-1.5 rounded border text-sm ${retirado ? 'bg-gray-50 border-gray-200 text-gray-400' : 'bg-white border-gray-200 text-gray-700'}`}>
                        <FileText size={14} className="flex-shrink-0" />
                        <button type="button" onClick={() => descargar(a)} className={`truncate flex-1 text-left hover:underline ${retirado ? 'line-through' : ''}`}>{a.nombre_original}</button>
                        <button
                          type="button"
                          onClick={() => setQuitarAdj(q => (retirado ? q.filter(x => x !== a.id) : [...q, a.id]))}
                          className={`text-xs ${retirado ? 'text-primary-600' : 'text-red-600'}`}
                        >
                          {retirado ? 'Conservar' : 'Retirar'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div
                onClick={() => fileRefSub.current?.click()}
                onDragOver={e => e.preventDefault()}
                onDrop={e => { e.preventDefault(); agregarArchivos(e.dataTransfer.files, setArchivosSub, fileRefSub); }}
                className="border-2 border-dashed rounded-lg p-3 text-center cursor-pointer transition-colors border-gray-300 hover:border-primary-400 hover:bg-primary-50"
              >
                <div className="flex items-center justify-center gap-2 text-gray-400">
                  <Upload size={16} />
                  <span className="text-sm">Agregar documentos corregidos</span>
                </div>
              </div>
              <input
                ref={fileRefSub} type="file" multiple className="hidden" accept={EXTENSIONES}
                onChange={e => agregarArchivos(e.target.files, setArchivosSub, fileRefSub)}
              />
              {archivosSub.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {archivosSub.map((f, i) => (
                    <li key={f.name + f.size} className="flex items-center gap-2 px-3 py-1.5 bg-green-50 border border-green-200 rounded text-sm text-green-800">
                      <FileText size={14} className="flex-shrink-0" />
                      <span className="truncate flex-1">{f.name}</span>
                      <span className="text-xs text-green-600">{fmtSize(f.size)}</span>
                      <button type="button" onClick={() => setArchivosSub(a => a.filter((_, j) => j !== i))}
                        className="text-green-700 hover:text-red-600" title="Quitar">
                        <X size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {detalle.adjuntos && docsRestantes < 1 && (
                <p className="text-xs text-red-600 mt-1">Debe quedar al menos un documento soporte.</p>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setModalSub(false)} className="btn-secondary">Cancelar</button>
              <button type="submit" className="btn-primary bg-amber-600 hover:bg-amber-700" disabled={subsanando || !detalle.adjuntos}>
                <RotateCcw size={15} />
                {subsanando ? 'Enviando…' : isLider() ? 'Reenviar al administrador' : 'Reenviar al líder'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
