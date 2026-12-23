import api from '../services/api';
import toast from 'react-hot-toast';

/** Descarga un archivo de la API (con el token). Usa el nombre que envía el servidor si existe. */
export const descargarArchivo = async (url, nombrePorDefecto) => {
  try {
    const r = await api.get(url, { responseType: 'blob' });
    const cd = r.headers?.['content-disposition'] || '';
    const m = /filename\*=UTF-8''([^;]+)/i.exec(cd);
    const nombre = m ? decodeURIComponent(m[1]) : nombrePorDefecto;
    const href = URL.createObjectURL(r.data);
    const a = document.createElement('a');
    a.href = href;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(href);
  } catch {
    toast.error('No se pudo descargar el archivo');
  }
};
