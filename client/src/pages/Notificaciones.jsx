import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, Megaphone, Send, History, CheckCheck, Mail, MailCheck, MailX, Users,
  RefreshCw, Trash2, Eye, ExternalLink, Server, CheckCircle2, XCircle, AlertTriangle,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { usePlan } from '../context/PlanContext';
import toast from 'react-hot-toast';
import Modal from '../components/Modal';
import {
  TIPO_CONFIG, ROL_LABELS, fmtFechaHora, fmtRelativo, EVENTO_ACTUALIZAR,
} from '../utils/notificaciones';

const ROLES = Object.keys(ROL_LABELS);
const FORM_VACIO = { titulo: '', mensaje: '', todos: true, roles: [], enviar_correo: true, enlace: '' };

const ENLACES = [
  { value: '',               label: 'Notificaciones (por defecto)' },
  { value: '/solicitudes',   label: 'Solicitudes de cambio' },
  { value: '/informe-final', label: 'Informe final' },
  { value: '/dashboard',     label: 'Dashboard' },
  { value: '/reportes',      label: 'Reportes' },
  { value: '/indicadores',   label: 'Indicadores' },
];

const ESTADO_CORREO = {
  enviado:   { label: 'Enviado',   cls: 'text-green-700' },
  fallido:   { label: 'Fallido',   cls: 'text-red-600' },
  pendiente: { label: 'Pendiente', cls: 'text-amber-600' },
  omitido:   { label: 'No enviado', cls: 'text-gray-400' },
};

const avisar = () => window.dispatchEvent(new Event(EVENTO_ACTUALIZAR));

export default function Notificaciones() {
  const { isAdmin } = useAuth();
  const admin = isAdmin();
  const [tab, setTab] = useState('mias');

  const tabs = [
    { id: 'mias', label: 'Mis notificaciones', icon: Bell },
    ...(admin ? [
      { id: 'enviar',    label: 'Enviar aviso',        icon: Megaphone },
      { id: 'historial', label: 'Historial de envíos', icon: History },
    ] : []),
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-gray-800 flex items-center gap-2">
          <Bell size={22} className="text-primary-600" />
          Notificaciones y Avisos
        </h1>
        <p className="text-sm text-gray-500 mt-0.5">
          Apertura de períodos de seguimiento, publicación del informe final y avisos de la administración.
          También se envían a tu correo electrónico.
        </p>
      </div>

      {tabs.length > 1 && (
        <div className="flex gap-1 border-b border-gray-200">
          {tabs.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors
                ${tab === t.id ? 'border-primary-600 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
            >
              <t.icon size={16} /> {t.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'mias'      && <MisNotificaciones />}
      {tab === 'enviar'    && admin && <EnviarAviso onEnviado={() => setTab('historial')} />}
      {tab === 'historial' && admin && <Historial />}
    </div>
  );
}

// ── Mis notificaciones (todos los usuarios) ─────────────────────
function MisNotificaciones() {
  const navigate = useNavigate();
  const [items,    setItems]    = useState([]);
  const [noLeidas, setNoLeidas] = useState(0);
  const [filtro,   setFiltro]   = useState('todas');
  const [loading,  setLoading]  = useState(true);
  const [abierta,  setAbierta]  = useState(null);

  const cargar = () => {
    setLoading(true);
    api.get('/notificaciones/mias?limit=200')
      .then(r => { setItems(r.data.data); setNoLeidas(r.data.no_leidas); })
      .catch(() => toast.error('Error cargando notificaciones'))
      .finally(() => setLoading(false));
  };

  useEffect(cargar, []);

  const marcarLeida = async n => {
    if (n.leida_en) return;
    await api.put(`/notificaciones/${n.id}/leer`).catch(() => {});
    setItems(it => it.map(x => x.id === n.id ? { ...x, leida_en: new Date().toISOString() } : x));
    setNoLeidas(c => Math.max(0, c - 1));
    avisar();
  };

  const abrir = n => { setAbierta(n); marcarLeida(n); };

  const leerTodas = async () => {
    await api.put('/notificaciones/leer-todas').catch(() => {});
    setItems(it => it.map(n => ({ ...n, leida_en: n.leida_en || new Date().toISOString() })));
    setNoLeidas(0);
    avisar();
  };

  const visibles = items.filter(n =>
    filtro === 'todas' ? true : filtro === 'no_leidas' ? !n.leida_en : n.tipo === filtro
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            ['todas', 'Todas'],
            ['no_leidas', `No leídas (${noLeidas})`],
            ['periodo_abierto', 'Períodos'],
            ['informe_publicado', 'Informe final'],
            ['aviso', 'Avisos'],
          ].map(([v, l]) => (
            <button
              key={v}
              onClick={() => setFiltro(v)}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors
                ${filtro === v ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}
            >
              {l}
            </button>
          ))}
        </div>
        {noLeidas > 0 && (
          <button onClick={leerTodas} className="btn-secondary text-sm">
            <CheckCheck size={16} /> Marcar todas como leídas
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-700" />
        </div>
      ) : !visibles.length ? (
        <div className="card p-12 text-center text-gray-400">
          <Bell size={36} className="mx-auto mb-3 text-gray-300" />
          {filtro === 'todas' ? 'No tienes notificaciones.' : 'No hay notificaciones con este filtro.'}
        </div>
      ) : (
        <div className="card divide-y divide-gray-100 overflow-hidden">
          {visibles.map(n => {
            const cfg  = TIPO_CONFIG[n.tipo] || TIPO_CONFIG.aviso;
            const Icon = cfg.icon;
            return (
              <button
                key={n.id}
                onClick={() => abrir(n)}
                className={`w-full text-left p-4 flex gap-4 hover:bg-gray-50 transition-colors ${!n.leida_en ? 'bg-primary-50/40' : ''}`}
              >
                <span className={`p-2 rounded-lg h-fit flex-shrink-0 ${cfg.iconCls}`}><Icon size={18} /></span>
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-2 flex-wrap">
                    <span className={`text-sm ${!n.leida_en ? 'font-semibold text-gray-900' : 'font-medium text-gray-700'}`}>
                      {n.titulo}
                    </span>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full border ${cfg.badge}`}>{cfg.label}</span>
                  </span>
                  <span className="block text-sm text-gray-500 mt-0.5 line-clamp-2 whitespace-pre-line">{n.mensaje}</span>
                  <span className="block text-xs text-gray-400 mt-1">
                    {fmtRelativo(n.created_at)}{n.creado_por_nombre && ` · ${n.creado_por_nombre}`}
                  </span>
                </span>
                {!n.leida_en && <span className="mt-2 w-2.5 h-2.5 rounded-full bg-primary-600 flex-shrink-0" />}
              </button>
            );
          })}
        </div>
      )}

      <Modal open={!!abierta} onClose={() => setAbierta(null)} title={abierta?.titulo || ''}>
        {abierta && (() => {
          const cfg = TIPO_CONFIG[abierta.tipo] || TIPO_CONFIG.aviso;
          return (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-gray-500 flex-wrap">
                <span className={`px-2 py-0.5 rounded-full border ${cfg.badge}`}>{cfg.label}</span>
                <span>{fmtFechaHora(abierta.created_at)}</span>
                {abierta.creado_por_nombre && <span>· {abierta.creado_por_nombre}</span>}
              </div>
              <p className="text-sm text-gray-700 whitespace-pre-line leading-relaxed">{abierta.mensaje}</p>
              {abierta.enlace && abierta.enlace !== '/notificaciones' && (
                <div className="flex justify-end">
                  <button onClick={() => navigate(abierta.enlace)} className="btn-primary">
                    <ExternalLink size={16} /> Ir a la sección
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>
    </>
  );
}

// ── Enviar aviso (admin) ────────────────────────────────────────
function EnviarAviso({ onEnviado }) {
  const { activePlan } = usePlan();
  const [form,     setForm]     = useState(FORM_VACIO);
  const [enviando, setEnviando] = useState(false);

  const toggleRol = rol =>
    setForm(p => ({ ...p, roles: p.roles.includes(rol) ? p.roles.filter(r => r !== rol) : [...p.roles, rol] }));

  const handleSubmit = async e => {
    e.preventDefault();
    if (!form.todos && !form.roles.length) return toast.error('Selecciona al menos un grupo de destinatarios');
    const dest = form.todos ? 'todos los usuarios' : form.roles.map(r => ROL_LABELS[r].toLowerCase()).join(', ');
    if (!confirm(`¿Enviar este aviso a ${dest}${form.enviar_correo ? ' (también por correo)' : ''}?`)) return;

    setEnviando(true);
    try {
      const { data } = await api.post('/notificaciones', {
        titulo:        form.titulo,
        mensaje:       form.mensaje,
        roles:         form.todos ? 'todos' : form.roles,
        enviar_correo: form.enviar_correo,
        enlace:        form.enlace || null,
        plan_id:       activePlan?.id || null,
      });
      toast.success(data.message, { duration: 5000 });
      setForm(FORM_VACIO);
      avisar();
      onEnviado();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error enviando el aviso');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-3 gap-4">
      <form onSubmit={handleSubmit} className="card p-5 space-y-4 lg:col-span-2">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Asunto *</label>
          <input
            required maxLength={255}
            className="input-field"
            placeholder="Ej: Recordatorio de cierre del período de seguimiento"
            value={form.titulo}
            onChange={e => setForm(p => ({ ...p, titulo: e.target.value }))}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Mensaje *</label>
          <textarea
            required rows={7}
            className="input-field"
            placeholder="Escribe el comunicado para los usuarios…"
            value={form.mensaje}
            onChange={e => setForm(p => ({ ...p, mensaje: e.target.value }))}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Destinatarios *</label>
          <label className="flex items-center gap-2 text-sm text-gray-700 mb-2">
            <input
              type="checkbox" className="rounded text-primary-600"
              checked={form.todos}
              onChange={e => setForm(p => ({ ...p, todos: e.target.checked }))}
            />
            Todos los usuarios activos
          </label>
          {!form.todos && (
            <div className="grid sm:grid-cols-2 gap-2 pl-6">
              {ROLES.map(r => (
                <label key={r} className="flex items-center gap-2 text-sm text-gray-600">
                  <input
                    type="checkbox" className="rounded text-primary-600"
                    checked={form.roles.includes(r)}
                    onChange={() => toggleRol(r)}
                  />
                  {ROL_LABELS[r]}
                </label>
              ))}
            </div>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Enlace del aviso</label>
            <select
              className="input-field"
              value={form.enlace}
              onChange={e => setForm(p => ({ ...p, enlace: e.target.value }))}
            >
              {ENLACES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700 sm:mt-7">
            <input
              type="checkbox" className="rounded text-primary-600"
              checked={form.enviar_correo}
              onChange={e => setForm(p => ({ ...p, enviar_correo: e.target.checked }))}
            />
            <Mail size={16} className="text-gray-400" /> Enviar también por correo
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <button type="submit" disabled={enviando} className="btn-primary">
            <Send size={16} /> {enviando ? 'Enviando…' : 'Enviar aviso'}
          </button>
        </div>
      </form>

      <EstadoSmtp />
    </div>
  );
}

// ── Estado del servidor de correo (admin) ───────────────────────
function EstadoSmtp() {
  const [estado,   setEstado]   = useState(null);
  const [probando, setProbando] = useState(false);

  const verificar = () => {
    setEstado(null);
    api.get('/notificaciones/smtp/estado')
      .then(r => setEstado(r.data))
      .catch(() => setEstado({ configurado: false, ok: false, mensaje: 'No se pudo consultar el estado' }));
  };

  useEffect(verificar, []);

  const probar = async () => {
    setProbando(true);
    try {
      const { data } = await api.post('/notificaciones/smtp/prueba');
      toast.success(data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error enviando el correo de prueba', { duration: 6000 });
    } finally {
      setProbando(false);
    }
  };

  const Icono = !estado ? Server : estado.ok ? CheckCircle2 : estado.configurado ? XCircle : AlertTriangle;
  const color = !estado ? 'text-gray-400' : estado.ok ? 'text-green-600' : estado.configurado ? 'text-red-600' : 'text-amber-600';

  return (
    <div className="card p-5 space-y-3 h-fit">
      <h3 className="font-semibold text-gray-800 flex items-center gap-2">
        <Server size={18} className="text-primary-600" /> Correo electrónico (SMTP)
      </h3>
      <div className={`flex items-start gap-2 text-sm ${color}`}>
        <Icono size={18} className="flex-shrink-0 mt-0.5" />
        <span>{estado ? estado.mensaje : 'Verificando conexión…'}</span>
      </div>
      {estado?.remitente && (
        <p className="text-xs text-gray-500">Remitente: <strong>{estado.remitente}</strong></p>
      )}
      {estado && !estado.configurado && (
        <p className="text-xs text-gray-500">
          Las notificaciones se muestran en el aplicativo, pero no se envían correos. Configura las
          variables <code>SMTP_*</code> en <code>server/.env</code> y reinicia el servidor.
        </p>
      )}
      <div className="flex gap-2">
        <button onClick={verificar} className="btn-secondary text-sm"><RefreshCw size={14} /> Verificar</button>
        <button onClick={probar} disabled={probando || !estado?.configurado} className="btn-secondary text-sm">
          <MailCheck size={14} /> {probando ? 'Enviando…' : 'Enviarme una prueba'}
        </button>
      </div>
    </div>
  );
}

// ── Historial de envíos (admin) ─────────────────────────────────
function Historial() {
  const [items,   setItems]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [detalle, setDetalle] = useState(null); // { notif, destinatarios }
  const [reenviando, setReenviando] = useState(null);

  const cargar = () => {
    setLoading(true);
    api.get('/notificaciones')
      .then(r => setItems(r.data.data))
      .catch(() => toast.error('Error cargando el historial'))
      .finally(() => setLoading(false));
  };

  useEffect(cargar, []);

  const verDestinatarios = async n => {
    setDetalle({ notif: n, destinatarios: null });
    try {
      const r = await api.get(`/notificaciones/${n.id}/destinatarios`);
      setDetalle({ notif: n, destinatarios: r.data.data });
    } catch {
      toast.error('Error cargando destinatarios');
    }
  };

  const reenviar = async n => {
    setReenviando(n.id);
    try {
      const { data } = await api.post(`/notificaciones/${n.id}/reenviar`);
      toast.success(data.message);
      cargar();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error reenviando');
    } finally {
      setReenviando(null);
    }
  };

  const eliminar = async n => {
    if (!confirm(`¿Eliminar "${n.titulo}"? Desaparecerá de las notificaciones de todos los usuarios.`)) return;
    try {
      await api.delete(`/notificaciones/${n.id}`);
      toast.success('Notificación eliminada');
      avisar();
      cargar();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error eliminando');
    }
  };

  const destinatariosTexto = d =>
    d === 'todos' ? 'Todos' : d === 'usuarios' ? 'Usuarios puntuales' : d.split(',').map(r => ROL_LABELS[r] || r).join(', ');

  if (loading) return (
    <div className="flex justify-center py-16">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-700" />
    </div>
  );

  return (
    <>
      <div className="flex justify-end">
        <button onClick={cargar} className="btn-secondary text-sm"><RefreshCw size={14} /> Actualizar</button>
      </div>

      {!items.length ? (
        <div className="card p-12 text-center text-gray-400">Aún no se han generado notificaciones.</div>
      ) : (
        <div className="space-y-3">
          {items.map(n => {
            const cfg  = TIPO_CONFIG[n.tipo] || TIPO_CONFIG.aviso;
            const Icon = cfg.icon;
            const pendientesReenvio = n.correos_fallidos + (n.enviar_correo ? n.correos_omitidos : 0);
            return (
              <div key={n.id} className="card p-4 flex flex-col md:flex-row md:items-center gap-4">
                <span className={`p-2 rounded-lg h-fit w-fit flex-shrink-0 ${cfg.iconCls}`}><Icon size={18} /></span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-gray-800 text-sm">{n.titulo}</span>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full border ${cfg.badge}`}>{cfg.label}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                    <span>{fmtFechaHora(n.created_at)}</span>
                    {n.creado_por_nombre && <span>Por: {n.creado_por_nombre}</span>}
                    <span className="flex items-center gap-1"><Users size={12} /> {destinatariosTexto(n.destinatarios)} ({n.total})</span>
                    <span className="flex items-center gap-1"><Eye size={12} /> Leída por {n.leidas} de {n.total}</span>
                    {n.enviar_correo ? (
                      <span className="flex items-center gap-1">
                        <MailCheck size={12} className="text-green-600" /> {n.correos_enviados} enviados
                        {n.correos_pendientes > 0 && <span className="text-amber-600">· {n.correos_pendientes} pendientes</span>}
                        {n.correos_fallidos > 0 && <span className="text-red-600 flex items-center gap-1">· <MailX size={12} /> {n.correos_fallidos} fallidos</span>}
                        {n.correos_omitidos > 0 && <span className="text-gray-400">· {n.correos_omitidos} sin enviar</span>}
                      </span>
                    ) : (
                      <span className="text-gray-400">Sin correo</span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <button onClick={() => verDestinatarios(n)} className="btn-secondary text-sm">
                    <Users size={14} /> Detalle
                  </button>
                  {pendientesReenvio > 0 && (
                    <button onClick={() => reenviar(n)} disabled={reenviando === n.id} className="btn-secondary text-sm" title="Reintentar correos no entregados">
                      <RefreshCw size={14} className={reenviando === n.id ? 'animate-spin' : ''} /> Reenviar
                    </button>
                  )}
                  <button
                    onClick={() => eliminar(n)}
                    className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Eliminar"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={!!detalle} onClose={() => setDetalle(null)} title={detalle?.notif.titulo || ''} size="lg">
        {detalle && (
          <div className="space-y-4">
            <p className="text-sm text-gray-700 whitespace-pre-line bg-gray-50 rounded-lg p-3 border border-gray-100">
              {detalle.notif.mensaje}
            </p>
            {!detalle.destinatarios ? (
              <div className="flex justify-center py-6">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-700" />
              </div>
            ) : !detalle.destinatarios.length ? (
              <p className="text-sm text-gray-400 text-center py-4">Sin destinatarios.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                    <th className="py-2 pr-2">Usuario</th>
                    <th className="py-2 pr-2">Leída</th>
                    <th className="py-2">Correo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {detalle.destinatarios.map(d => {
                    const ec = ESTADO_CORREO[d.correo_estado] || ESTADO_CORREO.omitido;
                    return (
                      <tr key={d.email}>
                        <td className="py-2 pr-2">
                          <p className="text-gray-800">{d.nombre}</p>
                          <p className="text-xs text-gray-400">{d.email}</p>
                        </td>
                        <td className="py-2 pr-2 text-xs text-gray-500">{d.leida_en ? fmtFechaHora(d.leida_en) : '—'}</td>
                        <td className={`py-2 text-xs ${ec.cls}`} title={d.correo_error || ''}>
                          {ec.label}
                          {d.correo_error && <p className="text-[11px] text-gray-400 truncate max-w-[200px]">{d.correo_error}</p>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
