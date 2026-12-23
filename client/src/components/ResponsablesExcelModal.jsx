import { useState } from 'react';
import { Download, Upload, CheckCircle2, XCircle, AlertTriangle, ShieldCheck } from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import Modal from './Modal';
import { descargarArchivo } from '../utils/descargas';

/**
 * Asignación masiva de variables a encargados de área mediante plantilla Excel.
 * 1) Descargar la plantilla prellenada  2) Validar  3) Aplicar (todo o nada).
 */
export default function ResponsablesExcelModal({ open, onClose, plan, onAplicado }) {
  const [archivo,    setArchivo]    = useState(null);
  const [resultado,  setResultado]  = useState(null);
  const [validado,   setValidado]   = useState(false);
  const [trabajando, setTrabajando] = useState(false);

  const reiniciar = () => { setArchivo(null); setResultado(null); setValidado(false); };
  const cerrar = () => { if (trabajando) return; reiniciar(); onClose(); };

  const enviar = async simular => {
    if (!archivo) return toast.error('Seleccione el archivo Excel');
    const fd = new FormData();
    fd.append('archivo', archivo);
    setTrabajando(true);
    try {
      const { data } = await api.post(
        `/variables/importar-responsables?plan_id=${plan.id}${simular ? '&simular=1' : ''}`, fd,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
      setResultado(data);
      if (simular) setValidado(data.resumen?.cambios > 0);
      else {
        toast.success(data.message, { duration: 5000 });
        reiniciar();
        onAplicado();
      }
    } catch (err) {
      const data = err.response?.data;
      setResultado(data || { success: false, message: 'Error procesando el archivo' });
      setValidado(false);
      if (!data?.errores) toast.error(data?.message || 'Error procesando el archivo');
    } finally {
      setTrabajando(false);
    }
  };

  const r = resultado;

  return (
    <Modal open={open} onClose={cerrar} title="Asignar variables a encargados (Excel)" size="lg">
      <div className="space-y-5">
        <section>
          <h3 className="text-sm font-semibold text-gray-800 mb-1">1. Descarga la plantilla</h3>
          <p className="text-xs text-gray-500 mb-2">
            Trae todas las variables de <strong>{plan?.nombre}</strong> con su responsable actual. Escribe o elige
            el <strong>correo del encargado</strong> que reportará cada variable. Si el encargado tiene varias áreas
            en este plan, indica también el código del área. Las hojas <em>Encargados</em> y <em>Areas</em> sirven de referencia.
          </p>
          <button
            type="button" className="btn-secondary text-sm"
            onClick={() => descargarArchivo(`/variables/plantilla-responsables?plan_id=${plan.id}`, 'responsables_variables.xlsx')}
          >
            <Download size={15} /> Plantilla con las variables del plan
          </button>
        </section>

        <section>
          <h3 className="text-sm font-semibold text-gray-800 mb-1">2. Sube el archivo diligenciado</h3>
          <input
            type="file" accept=".xlsx" disabled={trabajando}
            className="block w-full text-sm text-gray-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-primary-50 file:text-primary-700 file:font-medium hover:file:bg-primary-100"
            onChange={e => { setArchivo(e.target.files?.[0] || null); setResultado(null); setValidado(false); }}
          />
          <p className="text-xs text-gray-400 mt-1">
            Solo se procesan las variables que estén en el archivo. Si hay algún error no se guarda nada.
          </p>
        </section>

        {r && (
          <section className="space-y-3">
            <div className={`flex items-start gap-2 px-3 py-2 rounded-lg border text-sm
              ${r.success ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
              {r.success ? <CheckCircle2 size={16} className="mt-0.5 flex-shrink-0" /> : <XCircle size={16} className="mt-0.5 flex-shrink-0" />}
              <span>{r.message}</span>
            </div>

            {r.resumen && (
              <div className="rounded-lg border border-gray-200 p-3 space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {[['filas', 'Filas leídas'], ['cambios', 'Cambios'], ['sin_cambio', 'Sin cambio']].map(([k, l]) => (
                    <div key={k} className="text-center bg-gray-50 rounded-lg py-2">
                      <p className="text-lg font-bold text-gray-800">{r.resumen[k] ?? 0}</p>
                      <p className="text-[11px] text-gray-500">{l}</p>
                    </div>
                  ))}
                </div>
                {Object.keys(r.resumen.por_area || {}).length > 0 && (
                  <div className="text-xs text-gray-600">
                    <p className="font-medium text-gray-700 mb-1">Quedarán asignadas así:</p>
                    {Object.entries(r.resumen.por_area).map(([a, n]) => (
                      <p key={a}>• {a}: <strong>{n}</strong> variable{n !== 1 ? 's' : ''}</p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {r.errores?.length > 0 && (
              <div className="rounded-lg border border-red-200 overflow-hidden">
                <p className="px-3 py-2 bg-red-50 text-xs font-semibold text-red-800">Errores a corregir ({r.errores.length})</p>
                <div className="max-h-60 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-gray-50 text-gray-500 sticky top-0">
                      <tr><th className="text-left px-3 py-1.5">Fila</th><th className="text-left px-3 py-1.5">Error</th></tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {r.errores.map((e, i) => (
                        <tr key={i}>
                          <td className="px-3 py-1.5 text-gray-500">{e.fila ?? '—'}</td>
                          <td className="px-3 py-1.5 text-gray-700">{e.mensaje}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {r.avisos?.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 space-y-1">
                <p className="font-semibold flex items-center gap-1"><AlertTriangle size={13} /> Avisos</p>
                {r.avisos.map((a, i) => <p key={i}>• {a}</p>)}
              </div>
            )}
          </section>
        )}

        <div className="flex justify-end gap-2 pt-1 border-t border-gray-100">
          <button type="button" onClick={cerrar} disabled={trabajando} className="btn-secondary">Cerrar</button>
          <button type="button" onClick={() => enviar(true)} disabled={!archivo || trabajando} className="btn-secondary">
            <ShieldCheck size={15} /> {trabajando && !validado ? 'Validando…' : 'Validar'}
          </button>
          <button
            type="button" onClick={() => enviar(false)}
            disabled={!archivo || !validado || trabajando}
            title={!validado ? 'Primero valida el archivo (y que tenga cambios)' : ''}
            className="btn-primary"
          >
            <Upload size={15} /> {trabajando && validado ? 'Aplicando…' : '3. Aplicar cambios'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
