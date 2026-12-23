/**
 * Carga de libros Excel subidos por los usuarios.
 *
 * exceljs falla con algunos archivos válidos generados por otras herramientas
 * (p. ej. openpyxl, que guarda los comentarios con rutas absolutas como
 * "/xl/comments/comment1.xml"). Los comentarios no se necesitan para leer los
 * datos, así que si la carga falla se retiran comentarios y dibujos VML del
 * paquete y se reintenta.
 */
const ExcelJS = require('exceljs');
const JSZip   = require('jszip');

const TIPOS_QUITAR = /relationships\/(comments|vmlDrawing)"/;

async function sinComentarios(buffer) {
  const zip = await JSZip.loadAsync(buffer);
  const rels = Object.keys(zip.files).filter(n => /^xl\/worksheets\/_rels\/.+\.rels$/.test(n));

  for (const relPath of rels) {
    const xml = await zip.file(relPath).async('string');
    const quitados = [];
    const limpio = xml.replace(/<Relationship\b[^>]*\/>/g, rel => {
      if (!TIPOS_QUITAR.test(rel)) return rel;
      const id = /\bId="([^"]+)"/.exec(rel);
      if (id) quitados.push(id[1]);
      return '';
    });
    if (!quitados.length) continue;
    zip.file(relPath, limpio);

    // Quita la referencia <legacyDrawing r:id="..."/> de la hoja correspondiente
    const hojaPath = relPath.replace('/_rels/', '/').replace(/\.rels$/, '');
    const hoja = zip.file(hojaPath);
    if (hoja) {
      let s = await hoja.async('string');
      s = s.replace(/<legacyDrawing\b[^>]*\/>/g, '');
      zip.file(hojaPath, s);
    }
  }

  // Elimina las partes de comentarios y sus declaraciones de tipo
  Object.keys(zip.files)
    .filter(n => /^xl\/comments\/|^xl\/comments\d*\.xml$|^xl\/drawings\/.*\.vml$/.test(n))
    .forEach(n => zip.remove(n));
  const ct = zip.file('[Content_Types].xml');
  if (ct) {
    let s = await ct.async('string');
    s = s.replace(/<Override\b[^>]*PartName="\/xl\/comments[^"]*"[^>]*\/>/g, '');
    zip.file('[Content_Types].xml', s);
  }

  return zip.generateAsync({ type: 'nodebuffer' });
}

/**
 * Devuelve el Workbook cargado, o lanza un Error con un mensaje para el usuario.
 */
async function cargarLibro(buffer) {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
    return wb;
  } catch (err1) {
    let reparado;
    try {
      reparado = await sinComentarios(buffer);
    } catch {
      throw new Error('El archivo no es un Excel (.xlsx) válido. Si viene de otro programa, ábralo en Excel y guárdelo de nuevo como "Libro de Excel (.xlsx)".');
    }
    const wb2 = new ExcelJS.Workbook();
    try {
      await wb2.xlsx.load(reparado);
      return wb2;
    } catch (err2) {
      console.error('Excel no legible:', err1.message, '|', err2.message);
      throw new Error('No se pudo leer el archivo Excel. Ábralo en Excel y guárdelo de nuevo como "Libro de Excel (.xlsx)" antes de cargarlo.');
    }
  }
}

module.exports = { cargarLibro };
