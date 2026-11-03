const db   = require('../config/db');
const fs   = require('fs');
const path = require('path');
const { evaluateFormula, calculateCompliance } = require('../utils/formulaEngine');

const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');

/**
 * Flujo:  pendiente_lider ──(líder aprueba)──▶ pendiente_admin ──(admin aprueba)──▶ aprobada_aplicada
 *               └──(líder rechaza)──▶ rechazada_lider     └──(admin rechaza)──▶ rechazada_admin
 */
const ESTADOS = {
  PENDIENTE_LIDER:   'pendiente_lider',
  RECHAZADA_LIDER:   'rechazada_lider',
  PENDIENTE_ADMIN:   'pendiente_admin',
  APROBADA_APLICADA: 'aprobada_aplicada',
  RECHAZADA_ADMIN:   'rechazada_admin',
};

// ── Helpers ─────────────────────────────────────────────────────

/** Elimina del disco los archivos subidos por multer cuando la solicitud no se registra */
const limpiarArchivos = files =>
  (files || []).forEach(f => fs.unlink(f.path, () => {}));

const registrarHistorial = (conn, { solicitudId, accion, estadoAnterior, estadoNuevo, user, observacion, detalle }) =>
  conn.query(
    `INSERT INTO solicitud_historial
       (solicitud_id, accion, estado_anterior, estado_nuevo, usuario_id, rol_usuario, observacion, detalle)
     VALUES (?,?,?,?,?,?,?,?)`,
    [solicitudId, accion, estadoAnterior, estadoNuevo, user.id, user.rol,
     observacion || null, detalle ? JSON.stringify(detalle) : null]
  );

const tieneAsignacion = async (conn, usuarioId, areaId, rolArea) => {
  const [rows] = await conn.query(
    'SELECT id FROM usuario_area WHERE usuario_id = ? AND area_id = ? AND rol_area = ?',
    [usuarioId, areaId, rolArea]
  );
  return rows.length > 0;
};

/**
 * Visibilidad:
 *  - admin y consultor: todas (el consultor solo en modo lectura)
 *  - encargado: las de sus áreas y las que él mismo creó
 *  - líder: las de las áreas que lidera
 */
const filtroVisibilidad = user => {
  if (user.rol === 'admin' || user.rol === 'consultor') return { sql: '', params: [] };
  if (user.rol === 'area_estrategica')
    return {
      sql: ` AND (sc.usuario_id = ? OR sc.area_id IN
               (SELECT area_id FROM usuario_area WHERE usuario_id = ? AND rol_area = 'encargado'))`,
      params: [user.id, user.id],
    };
  if (user.rol === 'lider_area')
    return {
      sql: ` AND sc.area_id IN
               (SELECT area_id FROM usuario_area WHERE usuario_id = ? AND rol_area = 'lider')`,
      params: [user.id],
    };
  return { sql: ' AND 1=0', params: [] };
};

const SELECT_SOLICITUD = `
  SELECT sc.*,
         v.nombre          AS variable_nombre,
         v.unidad          AS variable_unidad,
         v.valor_actual    AS variable_valor_actual,
         ae.nombre         AS area_nombre,
         u.nombre          AS usuario_nombre,
         u.email           AS usuario_email,
         ul.nombre         AS lider_nombre,
         ua.nombre         AS aprobado_por_nombre,
         ps.nombre         AS periodo_nombre,
         ps.estado         AS periodo_estado,
         (SELECT COUNT(*) FROM solicitud_adjuntos sa WHERE sa.solicitud_id = sc.id) AS total_adjuntos
  FROM solicitudes_cambio sc
  JOIN variables              v   ON v.id  = sc.variable_id
  LEFT JOIN areas_estrategicas ae ON ae.id = sc.area_id
  JOIN periodos_seguimiento   ps  ON ps.id = sc.periodo_id
  JOIN usuarios               u   ON u.id  = sc.usuario_id
  LEFT JOIN usuarios          ul  ON ul.id = sc.lider_id
  LEFT JOIN usuarios          ua  ON ua.id = sc.aprobado_por
  WHERE 1=1
`;

/** Busca una solicitud aplicando las reglas de visibilidad del usuario */
const buscarVisible = async (id, user) => {
  const vis = filtroVisibilidad(user);
  const [rows] = await db.query(
    `${SELECT_SOLICITUD} AND sc.id = ? ${vis.sql}`,
    [id, ...vis.params]
  );
  return rows[0] || null;
};

/** Recalcula todos los indicadores del plan con los valores actuales de sus variables */
const recalcularIndicadores = async (conn, planId, periodoNombre) => {
  const [allVars] = await conn.query(
    'SELECT nombre, valor_actual FROM variables WHERE plan_id = ? AND activo = TRUE',
    [planId]
  );
  const scope = {};
  allVars.forEach(vr => { scope[vr.nombre] = parseFloat(vr.valor_actual) || 0; });

  const [inds] = await conn.query(
    `SELECT i.* FROM indicadores i
     JOIN metas                  m  ON m.id  = i.meta_id
     JOIN objetivos_especificos  oe ON oe.id = m.objetivo_especifico_id
     JOIN objetivos_generales    og ON og.id = oe.objetivo_general_id
     JOIN areas_estrategicas     ae ON ae.id = og.area_id
     WHERE ae.plan_id = ? AND i.activo = TRUE`,
    [planId]
  );

  for (const ind of inds) {
    let valorCalculado = 0;
    try { valorCalculado = evaluateFormula(ind.formula, scope); } catch { /* mantener 0 */ }
    const pct = calculateCompliance(valorCalculado, ind.valor_meta, ind.linea_base);
    await conn.query(
      'UPDATE indicadores SET valor_actual=?, porcentaje_cumplimiento=? WHERE id=?',
      [valorCalculado, pct, ind.id]
    );
    await conn.query(
      `INSERT INTO indicador_historico
         (indicador_id, valor_calculado, porcentaje_cumplimiento, periodo, snapshot_variables)
       VALUES (?,?,?,?,?)`,
      [ind.id, valorCalculado, pct, periodoNombre, JSON.stringify(scope)]
    );
  }
};

// ── Consultas ───────────────────────────────────────────────────

const getAll = async (req, res) => {
  try {
    const { periodo_id, estado, plan_id, area_id } = req.query;
    const vis = filtroVisibilidad(req.user);

    let sql = SELECT_SOLICITUD + vis.sql;
    const params = [...vis.params];

    if (periodo_id) { sql += ' AND sc.periodo_id = ?'; params.push(periodo_id); }
    if (estado)     { sql += ' AND sc.estado = ?';     params.push(estado); }
    if (plan_id)    { sql += ' AND ps.plan_id = ?';    params.push(plan_id); }
    if (area_id)    { sql += ' AND sc.area_id = ?';    params.push(area_id); }

    sql += ' ORDER BY sc.fecha_envio DESC';

    const [rows] = await db.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

/** Detalle con adjuntos e historial completo */
const getById = async (req, res) => {
  try {
    const sol = await buscarVisible(req.params.id, req.user);
    if (!sol)
      return res.status(404).json({ success: false, message: 'Solicitud no encontrada' });

    const [adjuntos] = await db.query(
      `SELECT sa.id, sa.nombre_original, sa.mime_type, sa.tamano_bytes, sa.created_at,
              u.nombre AS subido_por_nombre
       FROM solicitud_adjuntos sa
       LEFT JOIN usuarios u ON u.id = sa.subido_por
       WHERE sa.solicitud_id = ?
       ORDER BY sa.id`,
      [sol.id]
    );
    const [historial] = await db.query(
      `SELECT sh.*, u.nombre AS usuario_nombre
       FROM solicitud_historial sh
       LEFT JOIN usuarios u ON u.id = sh.usuario_id
       WHERE sh.solicitud_id = ?
       ORDER BY sh.created_at, sh.id`,
      [sol.id]
    );

    res.json({ success: true, data: { ...sol, adjuntos, historial } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

/** Descarga autenticada de un documento soporte */
const descargarAdjunto = async (req, res) => {
  try {
    const sol = await buscarVisible(req.params.id, req.user);
    if (!sol)
      return res.status(404).json({ success: false, message: 'Solicitud no encontrada' });

    const [rows] = await db.query(
      'SELECT * FROM solicitud_adjuntos WHERE id = ? AND solicitud_id = ?',
      [req.params.adjuntoId, sol.id]
    );
    if (!rows.length)
      return res.status(404).json({ success: false, message: 'Documento no encontrado' });

    const archivo = path.join(UPLOADS_DIR, path.basename(rows[0].archivo_url));
    if (!fs.existsSync(archivo))
      return res.status(404).json({ success: false, message: 'El archivo no existe en el servidor' });

    res.download(archivo, rows[0].nombre_original);
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

// ── Registro (encargado del área) ───────────────────────────────

const create = async (req, res) => {
  const files = req.files || [];
  const fallar = (status, message) => {
    limpiarArchivos(files);
    return res.status(status).json({ success: false, message });
  };

  const conn = await db.getConnection();
  try {
    const { periodo_id, variable_id, valor_propuesto, justificacion } = req.body;

    if (!periodo_id || !variable_id || valor_propuesto === undefined || valor_propuesto === '' || !justificacion?.trim())
      return fallar(400, 'periodo_id, variable_id, valor_propuesto y justificacion son requeridos');

    if (!Number.isFinite(Number(valor_propuesto)))
      return fallar(400, 'El valor propuesto debe ser numérico');

    if (!files.length)
      return fallar(400, 'Debe adjuntar al menos un documento soporte');

    // 1. Período activo y dentro de fechas
    const [periodos] = await conn.query(
      "SELECT * FROM periodos_seguimiento WHERE id = ? AND estado = 'activo'",
      [periodo_id]
    );
    if (!periodos.length)
      return fallar(400, 'No existe un período de seguimiento activo con ese ID');

    const periodo  = periodos[0];
    const hoy      = new Date().toISOString().slice(0, 10);
    const fiInicio = new Date(periodo.fecha_inicio).toISOString().slice(0, 10);
    const fiCierre = new Date(periodo.fecha_cierre).toISOString().slice(0, 10);
    if (hoy < fiInicio || hoy > fiCierre)
      return fallar(400, 'El período de reporte está fuera de las fechas habilitadas');

    // 2. Variable del plan del período
    const [vars] = await conn.query(
      'SELECT * FROM variables WHERE id = ? AND plan_id = ? AND activo = TRUE',
      [variable_id, periodo.plan_id]
    );
    if (!vars.length)
      return fallar(404, 'Variable no encontrada en este plan');

    const variable = vars[0];
    if (!variable.area_id)
      return fallar(403, 'Esta variable no tiene un área asignada; no puede ser reportada');

    // 3. El usuario debe ser el encargado del área de la variable
    if (!(await tieneAsignacion(conn, req.user.id, variable.area_id, 'encargado')))
      return fallar(403, 'Solo puede registrar solicitudes de variables de su área estratégica');

    // 4. El área debe tener un líder activo que revise la solicitud
    const [lideres] = await conn.query(
      `SELECT ua.id FROM usuario_area ua
       JOIN usuarios u ON u.id = ua.usuario_id AND u.activo = TRUE
       WHERE ua.area_id = ? AND ua.rol_area = 'lider'`,
      [variable.area_id]
    );
    if (!lideres.length)
      return fallar(409, 'El área no tiene un líder asignado. Contacte al administrador.');

    // 5. Una sola solicitud en curso por variable y período
    const [enCurso] = await conn.query(
      'SELECT id FROM solicitudes_cambio WHERE periodo_id = ? AND variable_id = ? AND estado IN (?,?)',
      [periodo_id, variable_id, ESTADOS.PENDIENTE_LIDER, ESTADOS.PENDIENTE_ADMIN]
    );
    if (enCurso.length)
      return fallar(409, 'Ya existe una solicitud en trámite para esta variable en el período actual');

    // 6. Registrar solicitud, adjuntos e historial
    await conn.beginTransaction();

    const [r] = await conn.query(
      `INSERT INTO solicitudes_cambio
         (periodo_id, variable_id, area_id, usuario_id, valor_anterior, valor_propuesto,
          justificacion, estado)
       VALUES (?,?,?,?,?,?,?,?)`,
      [periodo_id, variable_id, variable.area_id, req.user.id, variable.valor_actual,
       valor_propuesto, justificacion.trim(), ESTADOS.PENDIENTE_LIDER]
    );
    const solicitudId = r.insertId;

    for (const f of files) {
      await conn.query(
        `INSERT INTO solicitud_adjuntos
           (solicitud_id, archivo_url, nombre_original, mime_type, tamano_bytes, subido_por)
         VALUES (?,?,?,?,?,?)`,
        [solicitudId, f.filename, f.originalname, f.mimetype, f.size, req.user.id]
      );
    }

    await registrarHistorial(conn, {
      solicitudId,
      accion:         'creada',
      estadoAnterior: null,
      estadoNuevo:    ESTADOS.PENDIENTE_LIDER,
      user:           req.user,
      observacion:    justificacion.trim(),
      detalle: {
        valor_anterior:  Number(variable.valor_actual),
        valor_propuesto: Number(valor_propuesto),
        adjuntos:        files.map(f => f.originalname),
      },
    });

    await conn.commit();
    res.status(201).json({
      success: true,
      message: 'Solicitud registrada. Queda pendiente de revisión del líder del área.',
      id: solicitudId,
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    limpiarArchivos(files);
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  } finally {
    conn.release();
  }
};

// ── Revisión del líder ──────────────────────────────────────────

const resolverLider = aprueba => async (req, res) => {
  const { observacion } = req.body;
  if (!aprueba && !observacion?.trim())
    return res.status(400).json({ success: false, message: 'La observación es requerida para rechazar' });

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      'SELECT * FROM solicitudes_cambio WHERE id = ? FOR UPDATE',
      [req.params.id]
    );
    const sol = rows[0];
    if (!sol || !(await tieneAsignacion(conn, req.user.id, sol.area_id, 'lider'))) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Solicitud no encontrada' });
    }
    if (sol.estado !== ESTADOS.PENDIENTE_LIDER) {
      await conn.rollback();
      return res.status(409).json({ success: false, message: 'La solicitud no está pendiente de revisión del líder' });
    }

    const nuevoEstado = aprueba ? ESTADOS.PENDIENTE_ADMIN : ESTADOS.RECHAZADA_LIDER;
    await conn.query(
      `UPDATE solicitudes_cambio
       SET estado = ?, lider_id = ?, observacion_lider = ?, fecha_revision_lider = NOW()
       WHERE id = ? AND estado = ?`,
      [nuevoEstado, req.user.id, observacion?.trim() || null, sol.id, ESTADOS.PENDIENTE_LIDER]
    );

    await registrarHistorial(conn, {
      solicitudId:    sol.id,
      accion:         aprueba ? 'aprobada_lider' : 'rechazada_lider',
      estadoAnterior: sol.estado,
      estadoNuevo:    nuevoEstado,
      user:           req.user,
      observacion:    observacion?.trim(),
    });

    await conn.commit();
    res.json({
      success: true,
      message: aprueba
        ? 'Solicitud aprobada. Pasa a revisión del administrador.'
        : 'Solicitud rechazada por el líder',
    });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  } finally {
    conn.release();
  }
};

// ── Aprobación final (administrador) ────────────────────────────

/** Aprueba y aplica el nuevo valor. Solo una vez: estado + aplicada_en se validan bajo bloqueo. */
const aprobar = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { observacion } = req.body;
    await conn.beginTransaction();

    const [rows] = await conn.query(
      `SELECT sc.*, ps.nombre AS periodo_nombre
       FROM solicitudes_cambio sc
       JOIN periodos_seguimiento ps ON ps.id = sc.periodo_id
       WHERE sc.id = ? FOR UPDATE`,
      [req.params.id]
    );
    if (!rows.length) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Solicitud no encontrada' });
    }
    const sol = rows[0];
    if (sol.estado !== ESTADOS.PENDIENTE_ADMIN || sol.aplicada_en) {
      await conn.rollback();
      return res.status(409).json({
        success: false,
        message: 'Solo se pueden aprobar solicitudes aprobadas por el líder y pendientes del administrador',
      });
    }

    const [vars] = await conn.query(
      'SELECT * FROM variables WHERE id = ? FOR UPDATE',
      [sol.variable_id]
    );
    const variable = vars[0];
    if (!variable || !variable.activo) {
      await conn.rollback();
      return res.status(409).json({ success: false, message: 'La variable ya no está activa' });
    }

    // 1. Cerrar la solicitud (condicional: protege contra doble aplicación concurrente)
    const [upd] = await conn.query(
      `UPDATE solicitudes_cambio
       SET estado = ?, aprobado_por = ?, observacion_admin = ?,
           fecha_resolucion = NOW(), aplicada_en = NOW()
       WHERE id = ? AND estado = ? AND aplicada_en IS NULL`,
      [ESTADOS.APROBADA_APLICADA, req.user.id, observacion?.trim() || null,
       sol.id, ESTADOS.PENDIENTE_ADMIN]
    );
    if (upd.affectedRows !== 1) {
      await conn.rollback();
      return res.status(409).json({ success: false, message: 'La solicitud ya fue aplicada' });
    }

    // 2. Aplicar el valor a la variable
    await conn.query(
      'UPDATE variables SET valor_actual = ? WHERE id = ?',
      [sol.valor_propuesto, sol.variable_id]
    );

    // 3. Historial de la variable
    await conn.query(
      `INSERT INTO variable_historico
         (variable_id, valor, periodo, usuario_id, observacion)
       VALUES (?,?,?,?,?)`,
      [
        sol.variable_id,
        sol.valor_propuesto,
        sol.periodo_nombre,
        req.user.id,
        `Aprobado desde solicitud #${sol.id}. ${observacion || ''}`.trim(),
      ]
    );

    // 4. Recalcular indicadores del plan
    await recalcularIndicadores(conn, variable.plan_id, sol.periodo_nombre);

    // 5. Auditoría de la solicitud
    await registrarHistorial(conn, {
      solicitudId:    sol.id,
      accion:         'aprobada_admin',
      estadoAnterior: sol.estado,
      estadoNuevo:    ESTADOS.APROBADA_APLICADA,
      user:           req.user,
      observacion:    observacion?.trim(),
      detalle: {
        // valor real justo antes de aplicar (puede diferir del registrado al crear la solicitud)
        valor_anterior_real: Number(variable.valor_actual),
        valor_aplicado:      Number(sol.valor_propuesto),
      },
    });

    await conn.commit();
    res.json({ success: true, message: 'Solicitud aprobada y variable actualizada' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  } finally {
    conn.release();
  }
};

const rechazar = async (req, res) => {
  const { observacion } = req.body;
  if (!observacion?.trim())
    return res.status(400).json({ success: false, message: 'La observación es requerida para rechazar' });

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      'SELECT * FROM solicitudes_cambio WHERE id = ? FOR UPDATE',
      [req.params.id]
    );
    if (!rows.length) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Solicitud no encontrada' });
    }
    const sol = rows[0];
    if (sol.estado !== ESTADOS.PENDIENTE_ADMIN) {
      await conn.rollback();
      return res.status(409).json({ success: false, message: 'La solicitud no está pendiente del administrador' });
    }

    await conn.query(
      `UPDATE solicitudes_cambio
       SET estado = ?, aprobado_por = ?, observacion_admin = ?, fecha_resolucion = NOW()
       WHERE id = ? AND estado = ?`,
      [ESTADOS.RECHAZADA_ADMIN, req.user.id, observacion.trim(), sol.id, ESTADOS.PENDIENTE_ADMIN]
    );

    await registrarHistorial(conn, {
      solicitudId:    sol.id,
      accion:         'rechazada_admin',
      estadoAnterior: sol.estado,
      estadoNuevo:    ESTADOS.RECHAZADA_ADMIN,
      user:           req.user,
      observacion:    observacion.trim(),
    });

    await conn.commit();
    res.json({ success: true, message: 'Solicitud rechazada' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  } finally {
    conn.release();
  }
};

module.exports = {
  getAll, getById, descargarAdjunto, create,
  aprobarLider:  resolverLider(true),
  rechazarLider: resolverLider(false),
  aprobar, rechazar,
};
