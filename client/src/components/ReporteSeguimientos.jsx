import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, FileText, Table, TrendingUp, TrendingDown, Minus, LineChart } from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import { descargarArchivo } from '../utils/descargas';

const fmt = (x, d = 2) => (x === null || x === undefined ? '—' : Number(x).toLocaleString('es-CO', { maximumFractionDigits: d }));
const fecha = d => (d ? new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
const colorEstado = {
  'En meta': 'text-green-600', 'En progreso': 'text-yellow-600', 'En riesgo': 'text-red-600', 'Sin dato': 'text-gray-400',
};
const colorPct = p => (p === null || p === undefined ? 'text-gray-400' : p >= 90 ? 'text-green-600' : p >= 50 ? 'text-yellow-600' : 'text-red-600');

function Delta({ v, sufijo = ' pp', d = 2 }) {
  if (v === null || v === undefined) return <span className="text-gray-400">—</span>;
  if (v === 0) return <span className="inline-flex items-center gap-0.5 text-gray-500"><Minus size={12} />0{sufijo}</span>;
  const Icono = v > 0 ? TrendingUp : TrendingDown;
  return (
    <span className={`inline-flex items-center gap-0.5 font-medium ${v > 0 ? 'text-green-600' : 'text-red-600'}`}>
      <Icono size={12} />{v > 0 ? '+' : ''}{fmt(v, d)}{sufijo}
    </span>
  );
}

const ESTADO_PERIODO = {
  activo:  'bg-green-100 text-green-700',
  cerrado: 'bg-gray-100 text-gray-600',
};

/** Reporte de cada seguimiento: valores de las variables y avance de los indicadores en ese corte */
export default function ReporteSeguimientos({ planId }) {
  const [lista,    setLista]    = useState([]);
  const [selId,    setSelId]    = useState('');
  const [detalle,  setDetalle]  = useState(null);
  const [cargando, setCargando] = useState(false);
  const [tab,      setTab]      = useState('indicadores');
  const [area,     setArea]     = useState('');
  const [buscar,   setBuscar]   = useState('');

  useEffect(() => {
    if (!planId) return;
    setLista([]); setSelId(''); setDetalle(null);
    api.get(`/reportes/${planId}/seguimientos`)
      .then(r => {
        const s = r.data.data.seguimientos;
        setLista(s);
        if (s.length) setSelId(String(s[0].id)); // el más reciente
      })
      .catch(() => toast.error('Error cargando los seguimientos'));
  }, [planId]);

  useEffect(() => {
    if (!selId) return;
    setCargando(true);
    api.get(`/reportes/${planId}/seguimientos/${selId}`)
      .then(r => setDetalle(r.data.data))
      .catch(() => { setDetalle(null); toast.error('Error cargando el seguimiento'); })
      .finally(() => setCargando(false));
  }, [selId, planId]);

  const texto = buscar.trim().toLowerCase();
  const filtrar = arr => (arr || []).filter(x =>
    (!area || String(x.area_id) === area) &&
    (!texto || x.nombre.toLowerCase().includes(texto) || (x.encargado || '').toLowerCase().includes(texto)));
  const indicadores = useMemo(() => filtrar(detalle?.indicadores), [detalle, area, texto]); // eslint-disable-line react-hooks/exhaustive-deps
  const variables   = useMemo(() => filtrar(detalle?.variables),   [detalle, area, texto]); // eslint-disable-line react-hooks/exhaustive-deps

  const r = detalle?.resumen;
  const cronologico = [...lista].reverse();

  return (
    <div className="card p-5 space-y-5">
      <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-800 flex items-center gap-2">
            <CalendarCheck size={17} className="text-primary-700" /> Reporte por seguimiento
          </h2>
          <p className="text-sm text-gray-500">Valor de cada variable y avance de los indicadores en cada seguimiento</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-secondary text-sm" disabled={!lista.length}
            onClick={() => descargarArchivo(`/reportes/${planId}/evolucion/excel`, 'evolucion.xlsx')}
            title="Todos los seguimientos lado a lado: avance por área, indicadores y valores de las variables"
          >
            <LineChart size={15} /> Evolución (Excel)
          </button>
        </div>
      </div>

      {!lista.length ? (
        <p className="text-sm text-gray-500 bg-gray-50 rounded-lg px-4 py-6 text-center">
          Este plan todavía no tiene seguimientos abiertos o cerrados.
        </p>
      ) : (
        <>
          {/* Línea de tiempo: avance global de cada seguimiento */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {cronologico.map(s => (
              <button
                key={s.id} onClick={() => setSelId(String(s.id))}
                className={`flex-shrink-0 text-left rounded-lg border px-3 py-2 min-w-[150px] transition
                  ${String(s.id) === selId ? 'border-primary-500 bg-primary-50 ring-1 ring-primary-200' : 'border-gray-200 hover:bg-gray-50'}`}
              >
                <p className="text-xs font-medium text-gray-700 truncate">{s.nombre}</p>
                <p className={`text-lg font-bold ${colorPct(s.resumen.avance)}`}>
                  {s.resumen.avance === null ? '—' : `${fmt(s.resumen.avance)}%`}
                </p>
                <p className="text-[11px]"><Delta v={s.resumen.variacion} /></p>
              </button>
            ))}
          </div>

          {/* Seguimiento seleccionado */}
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between border-t border-gray-100 pt-4">
            <div className="flex items-center gap-2 flex-wrap">
              <select className="input-field max-w-xs" value={selId} onChange={e => setSelId(e.target.value)}>
                {lista.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </select>
              {detalle && (
                <span className="text-xs text-gray-500">
                  {fecha(detalle.periodo.fecha_inicio)} – {fecha(detalle.periodo.fecha_cierre)}
                  <span className={`ml-2 px-2 py-0.5 rounded-full text-[11px] font-medium ${ESTADO_PERIODO[detalle.periodo.estado] || ''}`}>
                    {detalle.periodo.estado}
                  </span>
                  {detalle.anterior && <span className="ml-2">· comparado con <strong>{detalle.anterior}</strong></span>}
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <button className="btn-primary bg-red-600 hover:bg-red-700 text-sm" disabled={!selId}
                onClick={() => descargarArchivo(`/reportes/${planId}/seguimientos/${selId}/pdf`, 'seguimiento.pdf')}>
                <FileText size={15} /> PDF
              </button>
              <button className="btn-primary bg-green-600 hover:bg-green-700 text-sm" disabled={!selId}
                onClick={() => descargarArchivo(`/reportes/${planId}/seguimientos/${selId}/excel`, 'seguimiento.xlsx')}>
                <Table size={15} /> Excel
              </button>
            </div>
          </div>

          {cargando || !detalle ? (
            <div className="flex justify-center py-10"><div className="animate-spin rounded-full h-7 w-7 border-b-2 border-primary-700" /></div>
          ) : (
            <>
              {/* KPIs */}
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                {[
                  { l: 'Avance global', v: r.avance === null ? '—' : `${fmt(r.avance)}%`, c: colorPct(r.avance) },
                  { l: 'Vs. seguimiento anterior', v: <Delta v={r.variacion} />, c: '' },
                  { l: 'Indicadores en meta', v: `${r.en_meta} / ${r.indicadores}`, c: 'text-green-600' },
                  { l: 'Indicadores en riesgo', v: r.en_riesgo, c: 'text-red-600' },
                  { l: 'Variables reportadas', v: `${r.reportadas} / ${r.variables}`, c: 'text-emerald-700' },
                  { l: 'Solicitudes aprobadas', v: `${r.aprobadas} / ${r.solicitudes}`, c: 'text-violet-600' },
                ].map(k => (
                  <div key={k.l} className="bg-gray-50 rounded-lg p-3 text-center">
                    <p className={`text-xl font-bold ${k.c}`}>{k.v}</p>
                    <p className="text-[11px] text-gray-500 mt-0.5">{k.l}</p>
                  </div>
                ))}
              </div>

              {/* Áreas */}
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-xs text-gray-500">
                    <tr>
                      <th className="text-left px-3 py-2">Área estratégica</th>
                      <th className="text-right px-3 py-2">Avance</th>
                      <th className="text-right px-3 py-2">Anterior</th>
                      <th className="text-right px-3 py-2">Variación</th>
                      <th className="text-right px-3 py-2">Variables reportadas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {detalle.areas.map(a => (
                      <tr key={a.id}>
                        <td className="px-3 py-2"><span className="font-mono text-xs text-gray-500 mr-2">{a.codigo}</span>{a.nombre}</td>
                        <td className={`px-3 py-2 text-right font-semibold ${colorPct(a.avance)}`}>{a.avance === null ? '—' : `${fmt(a.avance)}%`}</td>
                        <td className="px-3 py-2 text-right text-gray-500">{a.avance_anterior === null ? '—' : `${fmt(a.avance_anterior)}%`}</td>
                        <td className="px-3 py-2 text-right text-xs"><Delta v={a.variacion} /></td>
                        <td className="px-3 py-2 text-right text-gray-600">{a.reportadas} / {a.variables}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Detalle: indicadores / variables */}
              <div>
                <div className="flex flex-col md:flex-row gap-2 md:items-center justify-between mb-3">
                  <div className="flex gap-1 bg-gray-100 rounded-lg p-1 w-fit">
                    {[['indicadores', `Indicadores (${detalle.indicadores.length})`], ['variables', `Variables (${detalle.variables.length})`]].map(([k, l]) => (
                      <button key={k} onClick={() => setTab(k)}
                        className={`px-3 py-1.5 text-sm rounded-md ${tab === k ? 'bg-white shadow-sm font-medium text-gray-800' : 'text-gray-500'}`}>
                        {l}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <select className="input-field max-w-[220px] text-sm" value={area} onChange={e => setArea(e.target.value)}>
                      <option value="">Todas las áreas</option>
                      {detalle.areas.map(a => <option key={a.id} value={a.id}>{a.codigo} – {a.nombre}</option>)}
                    </select>
                    <input className="input-field max-w-[220px] text-sm" placeholder="Buscar…" value={buscar} onChange={e => setBuscar(e.target.value)} />
                  </div>
                </div>

                <div className="overflow-x-auto max-h-[480px] overflow-y-auto border border-gray-100 rounded-lg">
                  {tab === 'indicadores' ? (
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 text-xs text-gray-500 sticky top-0">
                        <tr>
                          <th className="text-left px-3 py-2">Área</th>
                          <th className="text-left px-3 py-2">Indicador</th>
                          <th className="text-right px-3 py-2">Meta</th>
                          <th className="text-right px-3 py-2">Valor anterior</th>
                          <th className="text-right px-3 py-2">Valor</th>
                          <th className="text-right px-3 py-2">Cumplimiento</th>
                          <th className="text-right px-3 py-2">Variación</th>
                          <th className="text-left px-3 py-2">Estado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {indicadores.map(i => (
                          <tr key={i.id} className="hover:bg-gray-50">
                            <td className="px-3 py-2 font-mono text-xs text-gray-500">{i.area_codigo}</td>
                            <td className="px-3 py-2 text-gray-800" title={i.formula}>{i.nombre}</td>
                            <td className="px-3 py-2 text-right text-gray-600">{fmt(i.meta)}</td>
                            <td className="px-3 py-2 text-right text-gray-500">{fmt(i.valor_anterior)}</td>
                            <td className="px-3 py-2 text-right font-medium">{fmt(i.valor)}</td>
                            <td className={`px-3 py-2 text-right font-semibold ${colorPct(i.porcentaje)}`}>{i.porcentaje === null ? '—' : `${fmt(i.porcentaje)}%`}</td>
                            <td className="px-3 py-2 text-right text-xs"><Delta v={i.variacion} /></td>
                            <td className={`px-3 py-2 text-xs font-medium ${colorEstado[i.estado]}`}>{i.estado}</td>
                          </tr>
                        ))}
                        {!indicadores.length && <tr><td colSpan={8} className="px-3 py-6 text-center text-gray-400">Sin resultados</td></tr>}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 text-xs text-gray-500 sticky top-0">
                        <tr>
                          <th className="text-left px-3 py-2">Área</th>
                          <th className="text-left px-3 py-2">Variable</th>
                          <th className="text-left px-3 py-2">Encargado</th>
                          <th className="text-right px-3 py-2">Valor anterior</th>
                          <th className="text-right px-3 py-2">Valor en el seguimiento</th>
                          <th className="text-right px-3 py-2">Cambio</th>
                          <th className="text-left px-3 py-2">Reporte</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {variables.map(v => (
                          <tr key={v.id} className="hover:bg-gray-50">
                            <td className="px-3 py-2 font-mono text-xs text-gray-500">{v.area_codigo || '—'}</td>
                            <td className="px-3 py-2 font-mono text-xs text-gray-800">{v.nombre}</td>
                            <td className="px-3 py-2 text-gray-600">{v.encargado || '—'}</td>
                            <td className="px-3 py-2 text-right text-gray-500">{fmt(v.valor_anterior, 4)}</td>
                            <td className="px-3 py-2 text-right font-medium">{fmt(v.valor, 4)} <span className="text-xs text-gray-400">{v.unidad}</span></td>
                            <td className="px-3 py-2 text-right text-xs"><Delta v={v.cambio} sufijo="" d={4} /></td>
                            <td className={`px-3 py-2 text-xs ${v.reportada ? 'text-gray-700' : 'text-amber-600'}`}>{v.estado_solicitud}</td>
                          </tr>
                        ))}
                        {!variables.length && <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-400">Sin resultados</td></tr>}
                      </tbody>
                    </table>
                  )}
                </div>
                <p className="text-[11px] text-gray-400 mt-2">
                  Los indicadores se recalculan con los valores de las variables en ese seguimiento (fórmula, línea base y meta vigentes).
                  «Sin dato»: alguna variable de la fórmula no tenía valor en ese momento.
                </p>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
