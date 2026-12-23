/**
 * Notificaciones y avisos.
 *
 * Cada notificación se guarda una vez (tabla notificaciones) y se entrega a cada
 * destinatario (tabla notificacion_usuario), donde se registra si la leyó en el
 * aplicativo y el estado del correo enviado por SMTP.
 *
 * El correo se envía en segundo plano: la petición que origina la notificación
 * no espera al servidor SMTP. Si SMTP no está configurado, la notificación queda
 * igualmente disponible dentro del aplicativo.
 */
const nodemailer = require('nodemailer');
const db = require('../config/db');

const TIPOS = {
  PERIODO_ABIERTO:   'periodo_abierto',
  INFORME_PUBLICADO: 'informe_publicado',
  AVISO:             'aviso',
};

const ROLES = ['admin', 'consultor', 'area_estrategica', 'lider_area'];

// ── Tablas (idempotente; equivalente a migration_notificaciones.sql) ─────────
let tablasListas = null;
const asegurarTablas = () => {
  if (!tablasListas) {
    tablasListas = (async () => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS notificaciones (
          id               INT          PRIMARY KEY AUTO_INCREMENT,
          tipo             ENUM('periodo_abierto','informe_publicado','aviso') NOT NULL DEFAULT 'aviso',
          titulo           VARCHAR(255) NOT NULL,
          mensaje          TEXT         NOT NULL,
          enlace           VARCHAR(255) NULL,
          plan_id          INT          NULL,
          destinatarios    VARCHAR(255) NOT NULL DEFAULT 'todos',
          enviar_correo    BOOLEAN      NOT NULL DEFAULT TRUE,
          creado_por       INT          NULL,
          created_at       TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (plan_id)    REFERENCES planes(id)   ON DELETE SET NULL,
          FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL,
          INDEX idx_notif_fecha (created_at)
        ) ENGINE=InnoDB`);
      await db.query(`
        CREATE TABLE IF NOT EXISTS notificacion_usuario (
          id              INT          PRIMARY KEY AUTO_INCREMENT,
          notificacion_id INT          NOT NULL,
          usuario_id      INT          NOT NULL,
          leida_en        TIMESTAMP    NULL,
          correo_estado   ENUM('pendiente','enviado','fallido','omitido') NOT NULL DEFAULT 'pendiente',
          correo_error    VARCHAR(500) NULL,
          correo_enviado_en TIMESTAMP  NULL,
          FOREIGN KEY (notificacion_id) REFERENCES notificaciones(id) ON DELETE CASCADE,
          FOREIGN KEY (usuario_id)      REFERENCES usuarios(id)       ON DELETE CASCADE,
          UNIQUE KEY uk_notif_usuario (notificacion_id, usuario_id),
          INDEX idx_nu_usuario (usuario_id, leida_en)
        ) ENGINE=InnoDB`);
    })().catch(err => { tablasListas = null; throw err; });
  }
  return tablasListas;
};

// ── SMTP ─────────────────────────────────────────────────────────────────────
const smtpConfigurado = () => !!process.env.SMTP_HOST;

let transporter = null;
const getTransporter = () => {
  if (!smtpConfigurado()) return null;
  if (!transporter) {
    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    transporter = nodemailer.createTransport({
      host:   process.env.SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465,
      auth:   process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
        : undefined,
      pool: true,
      maxConnections: 3,
      tls: process.env.SMTP_TLS_REJECT_UNAUTHORIZED === 'false'
        ? { rejectUnauthorized: false }
        : undefined,
    });
  }
  return transporter;
};

const remitente = () =>
  process.env.SMTP_FROM || `"SIGEPU" <${process.env.SMTP_USER || 'no-reply@localhost'}>`;

const escapeHtml = s => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const ETIQUETAS = {
  periodo_abierto:   'Período de seguimiento abierto',
  informe_publicado: 'Informe final publicado',
  aviso:             'Aviso de la administración',
};

const urlApp = enlace => {
  const base = (process.env.APP_URL || process.env.CLIENT_URL || '').replace(/\/+$/, '');
  return base ? `${base}${enlace || '/notificaciones'}` : null;
};

const construirCorreo = (notif, usuario) => {
  const url      = urlApp(notif.enlace);
  const etiqueta = ETIQUETAS[notif.tipo] || 'Notificación';
  const mensajeHtml = escapeHtml(notif.mensaje).replace(/\n/g, '<br>');

  const html = `
  <div style="background:#f3f4f6;padding:24px;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #e5e7eb">
      <div style="background:#1e3a8a;color:#ffffff;padding:18px 24px">
        <div style="font-size:18px;font-weight:bold">SIGEPU</div>
        <div style="font-size:12px;opacity:.85">Sistema de Gestión del Plan de Desarrollo Universitario</div>
      </div>
      <div style="padding:24px">
        <div style="display:inline-block;font-size:12px;background:#dbeafe;color:#1e40af;padding:3px 10px;border-radius:999px;margin-bottom:12px">${escapeHtml(etiqueta)}</div>
        <p style="margin:0 0 12px">Hola ${escapeHtml(usuario.nombre)},</p>
        <h2 style="font-size:18px;margin:0 0 12px">${escapeHtml(notif.titulo)}</h2>
        <p style="line-height:1.55;margin:0 0 20px">${mensajeHtml}</p>
        ${url ? `<a href="${escapeHtml(url)}" style="display:inline-block;background:#1e40af;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:bold">Ir al aplicativo</a>` : ''}
      </div>
      <div style="padding:14px 24px;background:#f9fafb;font-size:11px;color:#6b7280;border-top:1px solid #e5e7eb">
        Este es un mensaje automático de SIGEPU. Por favor no responda a este correo.
      </div>
    </div>
  </div>`;

  const text =
    `Hola ${usuario.nombre},\n\n${etiqueta}\n\n${notif.titulo}\n\n${notif.mensaje}\n` +
    (url ? `\nIr al aplicativo: ${url}\n` : '') +
    '\n-- Mensaje automático de SIGEPU. No responda a este correo.';

  return { from: remitente(), to: usuario.email, subject: `[SIGEPU] ${notif.titulo}`, html, text };
};

/**
 * Envía (o reintenta) los correos pendientes de una notificación.
 * soloFallidos = true reintenta únicamente los que fallaron.
 */
const enviarCorreos = async (notificacionId, { soloFallidos = false } = {}) => {
  const [[notif]] = await db.query('SELECT * FROM notificaciones WHERE id = ?', [notificacionId]);
  if (!notif || !notif.enviar_correo) return { enviados: 0, fallidos: 0 };

  const estados = soloFallidos ? ['fallido'] : ['pendiente', 'fallido', 'omitido'];
  const [destinos] = await db.query(
    `SELECT nu.id, u.nombre, u.email
     FROM notificacion_usuario nu
     JOIN usuarios u ON u.id = nu.usuario_id
     WHERE nu.notificacion_id = ? AND nu.correo_estado IN (?)`,
    [notificacionId, estados]
  );
  if (!destinos.length) return { enviados: 0, fallidos: 0 };

  const t = getTransporter();
  if (!t) {
    await db.query(
      `UPDATE notificacion_usuario SET correo_estado = 'omitido', correo_error = 'SMTP no configurado'
       WHERE id IN (?)`,
      [destinos.map(d => d.id)]
    );
    return { enviados: 0, fallidos: 0, omitidos: destinos.length };
  }

  let enviados = 0, fallidos = 0;
  for (const d of destinos) {
    try {
      await t.sendMail(construirCorreo(notif, d));
      await db.query(
        `UPDATE notificacion_usuario
         SET correo_estado = 'enviado', correo_error = NULL, correo_enviado_en = NOW() WHERE id = ?`,
        [d.id]
      );
      enviados++;
    } catch (err) {
      await db.query(
        "UPDATE notificacion_usuario SET correo_estado = 'fallido', correo_error = ? WHERE id = ?",
        [String(err.message || err).slice(0, 500), d.id]
      );
      fallidos++;
    }
  }
  if (fallidos) console.warn(`✉️  Notificación ${notificacionId}: ${fallidos} correo(s) fallidos`);
  return { enviados, fallidos };
};

/**
 * Crea una notificación y la entrega a los usuarios activos de los roles indicados.
 * @param {object}  p
 * @param {string}  p.tipo           periodo_abierto | informe_publicado | aviso
 * @param {string}  p.titulo
 * @param {string}  p.mensaje
 * @param {string}  [p.enlace]       Ruta del aplicativo (ej. /informe-final)
 * @param {number}  [p.planId]
 * @param {string[]|'todos'} [p.roles]
 * @param {boolean} [p.enviarCorreo]
 * @param {number}  [p.creadoPor]    Id del usuario que la genera
 * @returns {Promise<{id:number, destinatarios:number}>}
 */
const notificar = async ({
  tipo = TIPOS.AVISO, titulo, mensaje, enlace = null, planId = null,
  roles = 'todos', enviarCorreo = true, creadoPor = null, usuarioIds = null,
}) => {
  await asegurarTablas();

  // Destinatarios puntuales (p. ej. encargado y líder de un área)
  if (Array.isArray(usuarioIds)) {
    const ids = [...new Set(usuarioIds.filter(Boolean))];
    if (!ids.length) return { id: null, destinatarios: 0 };
    const [usuarios] = await db.query('SELECT id FROM usuarios WHERE activo = TRUE AND id IN (?)', [ids]);
    if (!usuarios.length) return { id: null, destinatarios: 0 };
    const [r] = await db.query(
      `INSERT INTO notificaciones
         (tipo, titulo, mensaje, enlace, plan_id, destinatarios, enviar_correo, creado_por)
       VALUES (?,?,?,?,?,?,?,?)`,
      [tipo, titulo, mensaje, enlace, planId, 'usuarios', !!enviarCorreo, creadoPor]
    );
    await db.query(
      'INSERT INTO notificacion_usuario (notificacion_id, usuario_id, correo_estado) VALUES ?',
      [usuarios.map(u => [r.insertId, u.id, enviarCorreo ? 'pendiente' : 'omitido'])]
    );
    if (enviarCorreo)
      setImmediate(() =>
        enviarCorreos(r.insertId).catch(err => console.error('✉️  Error enviando correos:', err.message))
      );
    return { id: r.insertId, destinatarios: usuarios.length };
  }

  const listaRoles = roles === 'todos' || !roles?.length
    ? ROLES
    : roles.filter(r => ROLES.includes(r));
  if (!listaRoles.length) throw new Error('Debe indicar al menos un rol destinatario válido');

  const [usuarios] = await db.query(
    'SELECT id FROM usuarios WHERE activo = TRUE AND rol IN (?)',
    [listaRoles]
  );

  const [r] = await db.query(
    `INSERT INTO notificaciones
       (tipo, titulo, mensaje, enlace, plan_id, destinatarios, enviar_correo, creado_por)
     VALUES (?,?,?,?,?,?,?,?)`,
    [tipo, titulo, mensaje, enlace, planId,
     listaRoles.length === ROLES.length ? 'todos' : listaRoles.join(','),
     !!enviarCorreo, creadoPor]
  );
  const id = r.insertId;

  if (usuarios.length) {
    const estado = enviarCorreo ? 'pendiente' : 'omitido';
    await db.query(
      'INSERT INTO notificacion_usuario (notificacion_id, usuario_id, correo_estado) VALUES ?',
      [usuarios.map(u => [id, u.id, estado])]
    );
  }

  if (enviarCorreo && usuarios.length)
    setImmediate(() =>
      enviarCorreos(id).catch(err => console.error('✉️  Error enviando correos:', err.message))
    );

  return { id, destinatarios: usuarios.length };
};

/** Igual que notificar, pero nunca lanza: para disparadores automáticos */
const notificarSeguro = async params => {
  try {
    return await notificar(params);
  } catch (err) {
    console.error('🔔  No se pudo generar la notificación:', err.message);
    return null;
  }
};

const verificarSmtp = async () => {
  const t = getTransporter();
  if (!t) return { configurado: false, ok: false, mensaje: 'SMTP no configurado (faltan variables SMTP_* en server/.env)' };
  try {
    await t.verify();
    return { configurado: true, ok: true, mensaje: 'Conexión SMTP correcta' };
  } catch (err) {
    return { configurado: true, ok: false, mensaje: err.message };
  }
};

const enviarPrueba = async usuario => {
  const t = getTransporter();
  if (!t) throw new Error('SMTP no configurado (faltan variables SMTP_* en server/.env)');
  await t.sendMail(construirCorreo({
    tipo: TIPOS.AVISO,
    titulo: 'Correo de prueba',
    mensaje: 'Si recibe este mensaje, el envío de notificaciones por correo de SIGEPU está funcionando correctamente.',
    enlace: '/notificaciones',
  }, usuario));
};

module.exports = {
  TIPOS, ROLES, asegurarTablas, notificar, notificarSeguro, enviarCorreos,
  smtpConfigurado, verificarSmtp, enviarPrueba,
};
