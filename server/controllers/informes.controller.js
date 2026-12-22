const db   = require('../config/db');
const fs   = require('fs');
const path = require('path');
const notificador = require('../utils/notificador');

/**
 * Informes finales.
 * Los archivos se guardan en server/storage/informes, carpeta que NO se publica
 * como estática: solo se entregan a usuarios autenticados por medio de la API.
 */
const INFORMES_DIR = path.join(__dirname, '..', 'storage', 'informes');
if (!fs.existsSync(INFORMES_DIR)) fs.mkdirSync(INFORMES_DIR, { recursive: true });

// Crea la tabla si la migración aún no se ha ejecutado (idempotente)
let tablaLista = null;
const asegurarTabla = () => {
  if (!tablaLista) {
    tablaLista = db.query(`
      CREATE TABLE IF NOT EXISTS informes_finales (
        id              INT          PRIMARY KEY AUTO_INCREMENT,
        plan_id         INT          NOT NULL,
        periodo_id      INT          NULL,
        titulo          VARCHAR(255) NOT NULL,
        descripcion     TEXT         NULL,
        archivo_url     VARCHAR(500) NOT NULL,
        nombre_original VARCHAR(255) NOT NULL,
        mime_type       VARCHAR(150),
        tamano_bytes    INT,
        subido_por      INT          NULL,
        created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
        updated_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (plan_id)    REFERENCES planes(id)               ON DELETE CASCADE,
        FOREIGN KEY (periodo_id) REFERENCES periodos_seguimiento(id) ON DELETE SET NULL,
        FOREIGN KEY (subido_por) REFERENCES usuarios(id)             ON DELETE SET NULL,
        INDEX idx_informe_plan (plan_id, created_at)
      ) ENGINE=InnoDB
    `).catch(err => { tablaLista = null; throw err; });
  }
  return tablaLista;
};

const borrarArchivo = nombre => {
  if (nombre) fs.unlink(path.join(INFORMES_DIR, path.basename(nombre)), () => {});
};

/** Verifica que el período (si se indica) pertenezca al plan. Devuelve el id o null. */
const validarPeriodo = async (periodo_id, plan_id) => {
  if (!periodo_id) return { ok: true, id: null };
  const [rows] = await db.query(
    'SELECT id FROM periodos_seguimiento WHERE id = ? AND plan_id = ?',
    [periodo_id, plan_id]
  );
  return rows.length ? { ok: true, id: rows[0].id } : { ok: false };
};

// ── Consulta (todos los usuarios) ───────────────────────────────

const getAll = async (req, res) => {
  try {
    await asegurarTabla();
    const { plan_id } = req.query;
    if (!plan_id)
      return res.status(400).json({ success: false, message: 'plan_id requerido' });

    const [rows] = await db.query(
      `SELECT inf.id, inf.plan_id, inf.periodo_id, inf.titulo, inf.descripcion,
              inf.nombre_original, inf.mime_type, inf.tamano_bytes,
              inf.created_at, inf.updated_at,
              u.nombre  AS subido_por_nombre,
              ps.nombre AS periodo_nombre
       FROM informes_finales inf
       LEFT JOIN usuarios u              ON u.id  = inf.subido_por
       LEFT JOIN periodos_seguimiento ps ON ps.id = inf.periodo_id
       WHERE inf.plan_id = ?
       ORDER BY inf.created_at DESC, inf.id DESC`,
      [plan_id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

/** Entrega el archivo. Con ?inline=1 se muestra en el navegador (visualización). */
const getArchivo = async (req, res) => {
  try {
    await asegurarTabla();
    const [rows] = await db.query('SELECT * FROM informes_finales WHERE id = ?', [req.params.id]);
    if (!rows.length)
      return res.status(404).json({ success: false, message: 'Informe no encontrado' });

    const inf     = rows[0];
    const archivo = path.join(INFORMES_DIR, path.basename(inf.archivo_url));
    if (!fs.existsSync(archivo))
      return res.status(404).json({ success: false, message: 'El archivo no existe en el servidor' });

    if (req.query.inline === '1') {
      res.setHeader('Content-Type', inf.mime_type || 'application/octet-stream');
      res.setHeader('Content-Disposition',
        `inline; filename*=UTF-8''${encodeURIComponent(inf.nombre_original)}`);
      return res.sendFile(archivo);
    }
    res.download(archivo, inf.nombre_original);
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

// ── Gestión (solo administrador) ────────────────────────────────

const create = async (req, res) => {
  const file = req.file;
  const fallar = (status, message) => {
    if (file) borrarArchivo(file.filename);
    return res.status(status).json({ success: false, message });
  };

  try {
    await asegurarTabla();
    const { plan_id, periodo_id, titulo, descripcion } = req.body;
    if (!file)            return fallar(400, 'Debe adjuntar el archivo del informe');
    if (!plan_id)         return fallar(400, 'plan_id requerido');
    if (!titulo?.trim())  return fallar(400, 'El título es requerido');

    const [planes] = await db.query('SELECT id, nombre FROM planes WHERE id = ?', [plan_id]);
    if (!planes.length)   return fallar(404, 'Plan no encontrado');

    const periodo = await validarPeriodo(periodo_id, plan_id);
    if (!periodo.ok)      return fallar(400, 'El período no pertenece a este plan');

    const [r] = await db.query(
      `INSERT INTO informes_finales
         (plan_id, periodo_id, titulo, descripcion, archivo_url, nombre_original, mime_type, tamano_bytes, subido_por)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [plan_id, periodo.id, titulo.trim(), descripcion?.trim() || null,
       file.filename, file.originalname, file.mimetype, file.size, req.user.id]
    );

    // Notifica a todos los usuarios, salvo que el admin lo desactive (campo notificar = 'false')
    let aviso = '';
    if (req.body.notificar !== 'false') {
      const n = await notificador.notificarSeguro({
        tipo:      notificador.TIPOS.INFORME_PUBLICADO,
        titulo:    `Informe final publicado: ${titulo.trim()}`,
        mensaje:   `La administración publicó el informe final del plan "${planes[0].nombre}"` +
                   (descripcion?.trim() ? `:\n\n${descripcion.trim()}` : '.') +
                   '\n\nPuede consultarlo en la sección "Informe Final" del aplicativo.',
        enlace:    '/informe-final',
        planId:    Number(plan_id),
        creadoPor: req.user.id,
      });
      if (n) aviso = ` y se notificó a ${n.destinatarios} usuario(s)`;
    }
    res.status(201).json({ success: true, message: `Informe publicado${aviso}`, id: r.insertId });
  } catch (err) {
    console.error(err);
    fallar(500, 'Error interno');
  }
};

/** Edita los datos del informe y, opcionalmente, reemplaza el archivo */
const update = async (req, res) => {
  const file = req.file;
  const fallar = (status, message) => {
    if (file) borrarArchivo(file.filename);
    return res.status(status).json({ success: false, message });
  };

  try {
    await asegurarTabla();
    const [rows] = await db.query('SELECT * FROM informes_finales WHERE id = ?', [req.params.id]);
    if (!rows.length) return fallar(404, 'Informe no encontrado');
    const actual = rows[0];

    const { periodo_id, titulo, descripcion } = req.body;
    if (!titulo?.trim()) return fallar(400, 'El título es requerido');

    const periodo = await validarPeriodo(periodo_id, actual.plan_id);
    if (!periodo.ok)     return fallar(400, 'El período no pertenece a este plan');

    const campos = [titulo.trim(), descripcion?.trim() || null, periodo.id];
    let sql = 'UPDATE informes_finales SET titulo=?, descripcion=?, periodo_id=?';
    if (file) {
      sql += ', archivo_url=?, nombre_original=?, mime_type=?, tamano_bytes=?, subido_por=?';
      campos.push(file.filename, file.originalname, file.mimetype, file.size, req.user.id);
    }
    await db.query(`${sql} WHERE id=?`, [...campos, actual.id]);

    if (file) borrarArchivo(actual.archivo_url);
    res.json({ success: true, message: 'Informe actualizado' });
  } catch (err) {
    console.error(err);
    fallar(500, 'Error interno');
  }
};

const remove = async (req, res) => {
  try {
    await asegurarTabla();
    const [rows] = await db.query('SELECT * FROM informes_finales WHERE id = ?', [req.params.id]);
    if (!rows.length)
      return res.status(404).json({ success: false, message: 'Informe no encontrado' });

    await db.query('DELETE FROM informes_finales WHERE id = ?', [req.params.id]);
    borrarArchivo(rows[0].archivo_url);
    res.json({ success: true, message: 'Informe eliminado' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

module.exports = { INFORMES_DIR, getAll, getArchivo, create, update, remove };
