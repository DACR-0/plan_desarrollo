import { useState } from 'react';
import {
  FileSpreadsheet, Download, Upload, CheckCircle2, XCircle, AlertTriangle, ShieldCheck,
} from 'lucide-react';
import api from '../services/api';
import toast from 'react-hot-toast';
import Modal from './Modal';
import { TIPO_PLAN } from '../utils/planes';
import { descargarArchivo } from '../utils/descargas';

export { descargarArchivo };

const ETIQUETAS = [
  ['areas', 'Áreas'],
  ['objetivos_generales', 'Obj. generales'],
  ['objetivos_especificos', 'Obj. específicos'],
  ['variables', 'Variables'],
  ['indicadores', 'Indicadores'],
];

/**
 * Carga de un plan completo desde la plantilla Excel.
 * Paso 1: descargar la plantilla. Paso 2: subir el archivo y validar.
 * Paso 3: importar (solo si la validación no tiene errores).
 */
export default function ImportarPlanModal({ open, onClose, onImportado }) {
  const [archivo,   setArchivo]   = useState(null);
  const [resultado, setResultado] = useState(null); // respuesta de validar/importar
  const [validado,  setValidado]  = useState(false);
  const [trabajando, setTrabajando] = useState(false);

  const reiniciar = () => { setArchivo(null); setResultado(null); setValidado(false); };
  const cerrar = () => { if (trabajando) return; reiniciar(); onClose(); };

  const enviar = async simular => {
    if (!archivo) return toast.error('Seleccione el archivo Excel');
    const fd = new FormData();
    fd.append('archivo', archivo);
    setTrabajando(true);
    try {
      const { data } = await api.post(`/planes/importar${simular ? '?simular=1' : ''}`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setResultado(data);
      if (simular) {
        setValidado(true);
      } else {
        toast.success(data.message, { duration: 6000 });
        reiniciar();
        onImportado(data.id);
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
  const tipo = r?.resumen?.tipo ? TIPO_PLAN[r.resumen.tipo] : null;

  return (
    <Modal open={open} onClose={cerrar} title="Cargar plan desde Excel" size="lg">
      <div className="space-y-5">
        {/* Paso 1 */}
        <section>
          <h3 className="text-sm font-semibold text-gray-800 mb-1">1. Descarga la plantilla</h3>
          <p className="text-xs text-gray-500 mb-2">
            Tiene una hoja por cada nivel del plan (Plan, Áreas, Objetivos generales, Objetivos específicos,
            Variables e Indicadores), enlazados por códigos. La hoja <em>Instrucciones</em> explica cómo llenarla.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary text-sm"
              onClick={() => descargarArchivo('/planes/plantilla', 'plantilla_plan.xlsx')}>
              <Download size={15} /> Plantilla vacía
            </button>
            <button type="button" className="btn-secondary text-sm"
              onClick={() => descargarArchivo('/planes/plantilla?ejemplo=1', 'plantilla_plan_ejemplo.xlsx')}>
              <FileSpreadsheet size={15} /> Plantilla con ejemplo
            </button>
          </div>
        </section>

        {/* Paso 2 */}
        <section>
          <h3 className="text-sm font-semibold text-gray-800 mb-1">2. Sube el archivo diligenciado</h3>
          <input
            type="file"
            accept=".xlsx"
            disabled={trabajando}
            className="block w-full text-sm text-gray-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-primary-50 file:text-primary-700 file:font-medium hover:file:bg-primary-100"
            onChange={e => { setArchivo(e.target.files?.[0] || null); setResultado(null); setValidado(false); }}
          />
          <p className="text-xs text-gray-400 mt-1">
            Se crea un plan <strong>nuevo</strong> y no vigente. Si hay algún error no se guarda nada.
          </p>
        </section>

        {/* Resultado */}
        {r && (
          <section className="space-y-3">
            <div className={`flex items-start gap-2 px-3 py-2 rounded-lg border text-sm
              ${r.success ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
              {r.success ? <CheckCircle2 size={16} className="mt-0.5 flex-shrink-0" /> : <XCircle size={16} className="mt-0.5 flex-shrink-0" />}
              <span>{r.message}</span>
            </div>

            {r.resumen && (
              <div className="rounded-lg border border-gray-200 p-3">
                <p className="text-sm font-semibold text-gray-800 flex items-center gap-2 flex-wrap">
                  {r.resumen.plan || '(sin nombre)'}
                  {tipo && (
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium ${tipo.badge}`}>
                      <tipo.icon size={11} /> {tipo.label}
                    </span>
                  )}
                  {r.resumen.anio_inicio && (
                    <span className="text-xs text-gray-500 font-normal">
                      {r.resumen.anio_inicio}{r.resumen.anio_fin && r.resumen.anio_fin !== r.resumen.anio_inicio ? `–${r.resumen.anio_fin}` : ''}
                    </span>
                  )}
                </p>
                <div className="grid grid-cols-5 gap-2 mt-2">
                  {ETIQUETAS.map(([k, l]) => (
                    <div key={k} className="text-center bg-gray-50 rounded-lg py-2">
                      <p className="text-lg font-bold text-gray-800">{r.resumen[k] ?? 0}</p>
                      <p className="text-[11px] text-gray-500">{l}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {r.errores?.length > 0 && (
              <div className="rounded-lg border border-red-200 overflow-hidden">
                <p className="px-3 py-2 bg-red-50 text-xs font-semibold text-red-800">
                  Errores a corregir en el Excel ({r.errores.length})
                </p>
                <div className="max-h-60 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-gray-50 text-gray-500 sticky top-0">
                      <tr>
                        <th className="text-left px-3 py-1.5">Hoja</th>
                        <th className="text-left px-3 py-1.5">Fila</th>
                        <th className="text-left px-3 py-1.5">Error</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {r.errores.map((e, i) => (
                        <tr key={i}>
                          <td className="px-3 py-1.5 font-medium text-gray-700 whitespace-nowrap">{e.hoja || '—'}</td>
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
                <p className="font-semibold flex items-center gap-1"><AlertTriangle size={13} /> Avisos (no impiden importar)</p>
                {r.avisos.map((a, i) => <p key={i}>• {a}</p>)}
              </div>
            )}
          </section>
        )}

        {/* Paso 3 */}
        <div className="flex justify-end gap-2 pt-1 border-t border-gray-100">
          <button type="button" onClick={cerrar} disabled={trabajando} className="btn-secondary">Cerrar</button>
          <button type="button" onClick={() => enviar(true)} disabled={!archivo || trabajando} className="btn-secondary">
            <ShieldCheck size={15} /> {trabajando && !validado ? 'Validando…' : 'Validar'}
          </button>
          <button
            type="button"
            onClick={() => enviar(false)}
            disabled={!archivo || !validado || trabajando}
            title={!validado ? 'Primero valida el archivo' : ''}
            className="btn-primary"
          >
            <Upload size={15} /> {trabajando && validado ? 'Importando…' : '3. Importar plan'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
