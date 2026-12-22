import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import api from '../services/api';
import { TIPO_CONFIG, fmtRelativo, EVENTO_ACTUALIZAR } from '../utils/notificaciones';

const INTERVALO_MS = 60_000;

export default function NotificationBell() {
  const navigate = useNavigate();
  const [abierto,   setAbierto]   = useState(false);
  const [noLeidas,  setNoLeidas]  = useState(0);
  const [items,     setItems]     = useState([]);
  const [cargando,  setCargando]  = useState(false);
  const ref = useRef(null);

  const contar = useCallback(() => {
    api.get('/notificaciones/no-leidas')
      .then(r => setNoLeidas(r.data.no_leidas))
      .catch(() => {});
  }, []);

  const cargar = useCallback(() => {
    setCargando(true);
    api.get('/notificaciones/mias?limit=8')
      .then(r => { setItems(r.data.data); setNoLeidas(r.data.no_leidas); })
      .catch(() => {})
      .finally(() => setCargando(false));
  }, []);

  // Contador: al montar, cada minuto, al volver a la pestaña y cuando otra vista lo pide
  useEffect(() => {
    contar();
    const id = setInterval(contar, INTERVALO_MS);
    const alVolver = () => document.visibilityState === 'visible' && contar();
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener(EVENTO_ACTUALIZAR, contar);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener(EVENTO_ACTUALIZAR, contar);
    };
  }, [contar]);

  // Cierra al hacer clic fuera
  useEffect(() => {
    if (!abierto) return;
    const fuera = e => ref.current && !ref.current.contains(e.target) && setAbierto(false);
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierto]);

  const toggle = () => {
    if (!abierto) cargar();
    setAbierto(a => !a);
  };

  const abrir = async n => {
    setAbierto(false);
    if (!n.leida_en) {
      await api.put(`/notificaciones/${n.id}/leer`).catch(() => {});
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR));
    }
    navigate(n.enlace || '/notificaciones');
  };

  const leerTodas = async () => {
    await api.put('/notificaciones/leer-todas').catch(() => {});
    setItems(it => it.map(n => ({ ...n, leida_en: n.leida_en || new Date().toISOString() })));
    setNoLeidas(0);
    window.dispatchEvent(new Event(EVENTO_ACTUALIZAR));
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={toggle}
        className="relative p-2 text-gray-500 hover:text-primary-700 hover:bg-gray-100 rounded-lg transition-colors"
        title="Notificaciones"
      >
        <Bell size={20} />
        {noLeidas > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
            {noLeidas > 99 ? '99+' : noLeidas}
          </span>
        )}
      </button>

      {abierto && (
        <div className="absolute right-0 mt-2 w-96 max-w-[90vw] bg-white rounded-xl shadow-xl border border-gray-200 z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <span className="font-semibold text-gray-800 text-sm">Notificaciones</span>
            {noLeidas > 0 && (
              <button onClick={leerTodas} className="text-xs text-primary-700 hover:underline flex items-center gap-1">
                <CheckCheck size={14} /> Marcar todas como leídas
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto">
            {cargando && !items.length ? (
              <div className="py-8 flex justify-center">
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-primary-700" />
              </div>
            ) : !items.length ? (
              <p className="py-8 text-center text-sm text-gray-400">No tienes notificaciones.</p>
            ) : items.map(n => {
              const cfg  = TIPO_CONFIG[n.tipo] || TIPO_CONFIG.aviso;
              const Icon = cfg.icon;
              return (
                <button
                  key={n.id}
                  onClick={() => abrir(n)}
                  className={`w-full text-left px-4 py-3 flex gap-3 border-b border-gray-50 hover:bg-gray-50 transition-colors ${!n.leida_en ? 'bg-primary-50/40' : ''}`}
                >
                  <span className={`mt-0.5 p-1.5 rounded-lg flex-shrink-0 ${cfg.iconCls}`}><Icon size={14} /></span>
                  <span className="flex-1 min-w-0">
                    <span className={`block text-sm truncate ${!n.leida_en ? 'font-semibold text-gray-900' : 'text-gray-700'}`}>
                      {n.titulo}
                    </span>
                    <span className="block text-xs text-gray-500 line-clamp-2">{n.mensaje}</span>
                    <span className="block text-[11px] text-gray-400 mt-0.5">{fmtRelativo(n.created_at)}</span>
                  </span>
                  {!n.leida_en && <span className="mt-2 w-2 h-2 rounded-full bg-primary-600 flex-shrink-0" />}
                </button>
              );
            })}
          </div>

          <button
            onClick={() => { setAbierto(false); navigate('/notificaciones'); }}
            className="w-full py-2.5 text-sm font-medium text-primary-700 hover:bg-gray-50 border-t border-gray-100"
          >
            Ver todas
          </button>
        </div>
      )}
    </div>
  );
}
