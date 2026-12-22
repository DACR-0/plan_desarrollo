const db = require('../config/db');
const notificador = require('../utils/notificador');

const fallo = (res, err) => {
  console.error(err);
  res.status(500).json({ success: false, message: 'Error interno' });
};

// ── Usuario: sus notificaciones ─────────────────────────────────

/** Lista las notificaciones del usuario. ?limit=N (por defecto 50, máx. 200) */
const getMias = async (req, res) => {
  try {
    await notificador.asegurarTablas();
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
    const [rows] = await db.query(
      `SELECT n.id, n.tipo, n.titulo, n.mensaje, n.enlace, n.created_at,
              nu.leida_en, u.nombre AS creado_por_nombre
       FROM notificacion_usuario nu
       JOIN notificaciones n ON n.id = nu.notificacion_id
       LEFT JOIN usuarios u  ON u.id = n.creado_por
       WHERE nu.usuario_id = ?
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT ?`,
      [req.user.id, limit]
    );
    const [[{ no_leidas }]] = await db.query(
      'SELECT COUNT(*) AS no_leidas FROM notificacion_usuario WHERE usuario_id = ? AND leida_en IS NULL',
      [req.user.id]
    );
    res.json({ success: true, data: rows, no_leidas });
  } catch (err) { fallo(res, err); }
};

const contarNoLeidas = async (req, res) => {
  try {
    await notificador.asegurarTablas();
    const [[{ no_leidas }]] = await db.query(
      'SELECT COUNT(*) AS no_leidas FROM notificacion_usuario WHERE usuario_id = ? AND leida_en IS NULL',
      [req.user.id]
    );
    res.json({ success: true, no_leidas });
  } catch (err) { fallo(res, err); }
};

const marcarLeida = async (req, res) => {
  try {
    await notificador.asegurarTablas();
    await db.query(
      `UPDATE notificacion_usuario SET leida_en = NOW()
       WHERE notificacion_id = ? AND usuario_id = ? AND leida_en IS NULL`,
      [req.params.id, req.user.id]
    );
    res.json({ success: true });
  } catch (err) { fallo(res, err); }
};

const marcarTodasLeidas = async (req, res) => {
  try {
    await notificador.asegurarTablas();
    await db.query(
      'UPDATE notificacion_usuario SET leida_en = NOW() WHERE usuario_id = ? AND leida_en IS NULL',
      [req.user.id]
    );
    res.json({ success: true });
  } catch (err) { fallo(res, err); }
};

// ── Administrador ───────────────────────────────────────────────

/** Historial de notificaciones enviadas, con estadísticas de lectura y correo */
const getAll = async (_req, res) => {
  try {
    await notificador.asegurarTablas();
    const [rows] = await db.query(
      `SELECT n.*, u.nombre AS creado_por_nombre,
              COUNT(nu.id)                                       AS total,
              SUM(nu.leida_en IS NOT NULL)                       AS leidas,
              SUM(nu.correo_estado = 'enviado')                  AS correos_enviados,
              SUM(nu.correo_estado = 'fallido')                  AS correos_fallidos,
              SUM(nu.correo_estado = 'pendiente')                AS correos_pendientes,
              SUM(nu.correo_estado = 'omitido')                  AS correos_omitidos
       FROM notificaciones n
       LEFT JOIN usuarios u              ON u.id = n.creado_por
       LEFT JOIN notificacion_usuario nu ON nu.notificacion_id = n.id
       GROUP BY n.id
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT 200`
    );
    const num = v => Number(v || 0);
    res.json({
      success: true,
      data: rows.map(r => ({
        ...r,
        total: num(r.total), leidas: num(r.leidas),
        correos_enviados: num(r.correos_enviados), correos_fallidos: num(r.correos_fallidos),
        correos_pendientes: num(r.correos_pendientes), correos_omitidos: num(r.correos_omitidos),
      })),
    });
  } catch (err) { fallo(res, err); }
};

/** Detalle de entrega por destinatario */
const getDestinatarios = async (req, res) => {
  try {
    await notificador.asegurarTablas();
    const [rows] = await db.query(
      `SELECT u.nombre, u.email, u.rol, nu.leida_en, nu.correo_estado, nu.correo_error, nu.correo_enviado_en
       FROM notificacion_usuario nu
       JOIN usuarios u ON u.id = nu.usuario_id
       WHERE nu.notificacion_id = ?
       ORDER BY u.nombre`,
      [req.params.id]
    );
    res.json({ success: true, data: rows });
  } catch (err) { fallo(res, err); }
};

/** Aviso manual del administrador */
const create = async (req, res) => {
  try {
    const { titulo, mensaje, roles, enviar_correo, plan_id, enlace } = req.body;
    if (!titulo?.trim() || !mensaje?.trim())
      return res.status(400).json({ success: false, message: 'Título y mensaje son requeridos' });
    if (titulo.trim().length > 255)
      return res.status(400).json({ success: false, message: 'El título admite máximo 255 caracteres' });
    if (roles !== 'todos' && (!Array.isArray(roles) || !roles.length))
      return res.status(400).json({ success: false, message: 'Seleccione al menos un grupo de destinatarios' });
    if (enlace && !/^\/[\w\-/]*$/.test(enlace))
      return res.status(400).json({ success: false, message: 'Enlace no válido' });

    const r = await notificador.notificar({
      tipo:         notificador.TIPOS.AVISO,
      titulo:       titulo.trim(),
      mensaje:      mensaje.trim(),
      enlace:       enlace || '/notificaciones',
      planId:       plan_id || null,
      roles,
      enviarCorreo: enviar_correo !== false,
      creadoPor:    req.user.id,
    });

    if (!r.destinatarios)
      return res.status(201).json({ success: true, id: r.id, destinatarios: 0,
        message: 'Aviso registrado, pero no hay usuarios activos en los grupos seleccionados' });

    const correo = enviar_correo === false ? ''
      : notificador.smtpConfigurado() ? ' Los correos se están enviando.'
      : ' No se enviaron correos: SMTP no está configurado.';
    res.status(201).json({
      success: true, id: r.id, destinatarios: r.destinatarios,
      message: `Aviso enviado a ${r.destinatarios} usuario(s).${correo}`,
    });
  } catch (err) {
    if (/rol destinatario/.test(err.message))
      return res.status(400).json({ success: false, message: err.message });
    fallo(res, err);
  }
};

/** Reintenta los correos fallidos (o no enviados) de una notificación */
const reenviar = async (req, res) => {
  try {
    await notificador.asegurarTablas();
    if (!notificador.smtpConfigurado())
      return res.status(400).json({ success: false, message: 'SMTP no está configurado' });

    const [[n]] = await db.query('SELECT id, enviar_correo FROM notificaciones WHERE id = ?', [req.params.id]);
    if (!n) return res.status(404).json({ success: false, message: 'Notificación no encontrada' });
    if (!n.enviar_correo)
      await db.query('UPDATE notificaciones SET enviar_correo = TRUE WHERE id = ?', [n.id]);

    const r = await notificador.enviarCorreos(n.id);
    res.json({
      success: true, ...r,
      message: `Correos enviados: ${r.enviados}. Fallidos: ${r.fallidos}.`,
    });
  } catch (err) { fallo(res, err); }
};

const remove = async (req, res) => {
  try {
    await notificador.asegurarTablas();
    const [r] = await db.query('DELETE FROM notificaciones WHERE id = ?', [req.params.id]);
    if (!r.affectedRows)
      return res.status(404).json({ success: false, message: 'Notificación no encontrada' });
    res.json({ success: true, message: 'Notificación eliminada' });
  } catch (err) { fallo(res, err); }
};

const estadoSmtp = async (_req, res) => {
  const r = await notificador.verificarSmtp();
  res.json({ success: true, ...r, remitente: process.env.SMTP_FROM || process.env.SMTP_USER || null });
};

const probarSmtp = async (req, res) => {
  try {
    const [[u]] = await db.query('SELECT nombre, email FROM usuarios WHERE id = ?', [req.user.id]);
    await notificador.enviarPrueba(u);
    res.json({ success: true, message: `Correo de prueba enviado a ${u.email}` });
  } catch (err) {
    res.status(400).json({ success: false, message: `No se pudo enviar: ${err.message}` });
  }
};

module.exports = {
  getMias, contarNoLeidas, marcarLeida, marcarTodasLeidas,
  getAll, getDestinatarios, create, reenviar, remove, estadoSmtp, probarSmtp,
};
