const bcrypt = require('bcryptjs');
const db     = require('../config/db');

/** Rol del usuario dentro del área según su rol general (null = no se asigna a áreas) */
const ROL_AREA = { area_estrategica: 'encargado', lider_area: 'lider' };

/**
 * Reemplaza las áreas asignadas al usuario. Cada área admite un solo
 * encargado y un solo líder; si otra persona ya ocupa el cargo se lanza un error 409.
 */
const asignarAreas = async (conn, usuarioId, rol, activo, areaIds) => {
  await conn.query('DELETE FROM usuario_area WHERE usuario_id = ?', [usuarioId]);

  const rolArea = ROL_AREA[rol];
  // Usuarios inactivos o sin rol de área no conservan asignaciones (el cargo queda libre)
  if (!rolArea || activo === false || !Array.isArray(areaIds) || !areaIds.length) return;

  const [ocupadas] = await conn.query(
    `SELECT ae.nombre AS area, u.nombre AS usuario
     FROM usuario_area ua
     JOIN areas_estrategicas ae ON ae.id = ua.area_id
     JOIN usuarios u            ON u.id  = ua.usuario_id
     WHERE ua.area_id IN (?) AND ua.rol_area = ? AND ua.usuario_id <> ?`,
    [areaIds, rolArea, usuarioId]
  );
  if (ocupadas.length) {
    const cargo = rolArea === 'lider' ? 'líder' : 'encargado';
    const err = new Error(
      `Ya hay un ${cargo} asignado en: ` +
      ocupadas.map(o => `${o.area} (${o.usuario})`).join(', ')
    );
    err.status = 409;
    throw err;
  }

  for (const areaId of areaIds) {
    await conn.query(
      'INSERT INTO usuario_area (usuario_id, area_id, rol_area) VALUES (?,?,?)',
      [usuarioId, areaId, rolArea]
    );
  }
};

const getAll = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT u.id, u.nombre, u.email, u.rol, u.activo, u.ultimo_acceso, u.created_at,
              GROUP_CONCAT(ua.area_id ORDER BY ua.area_id SEPARATOR ',')  AS areas_ids,
              GROUP_CONCAT(ua.rol_area ORDER BY ua.area_id SEPARATOR ',') AS areas_roles,
              GROUP_CONCAT(ae.nombre  ORDER BY ua.area_id SEPARATOR '||') AS areas_nombres,
              GROUP_CONCAT(ae.plan_id ORDER BY ua.area_id SEPARATOR ',')  AS areas_planes
       FROM usuarios u
       LEFT JOIN usuario_area ua       ON ua.usuario_id = u.id
       LEFT JOIN areas_estrategicas ae ON ae.id = ua.area_id
       GROUP BY u.id
       ORDER BY u.created_at DESC`
    );
    const data = rows.map(u => ({
      ...u,
      areas: u.areas_ids
        ? u.areas_ids.split(',').map((id, i) => ({
            id: parseInt(id),
            nombre: (u.areas_nombres || '').split('||')[i] || '',
            rol_area: (u.areas_roles || '').split(',')[i] || null,
            plan_id: parseInt((u.areas_planes || '').split(',')[i]) || null,
          }))
        : [],
      areas_planes:  undefined,
      areas_ids:     undefined,
      areas_nombres: undefined,
      areas_roles:   undefined,
    }));
    res.json({ success: true, data });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

const getById = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT u.id, u.nombre, u.email, u.rol, u.activo, u.ultimo_acceso, u.created_at,
              GROUP_CONCAT(ua.area_id ORDER BY ua.area_id SEPARATOR ',')  AS areas_ids,
              GROUP_CONCAT(ua.rol_area ORDER BY ua.area_id SEPARATOR ',') AS areas_roles,
              GROUP_CONCAT(ae.nombre  ORDER BY ua.area_id SEPARATOR '||') AS areas_nombres,
              GROUP_CONCAT(ae.plan_id ORDER BY ua.area_id SEPARATOR ',')  AS areas_planes
       FROM usuarios u
       LEFT JOIN usuario_area ua       ON ua.usuario_id = u.id
       LEFT JOIN areas_estrategicas ae ON ae.id = ua.area_id
       WHERE u.id = ?
       GROUP BY u.id`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
    const u = rows[0];
    const data = {
      ...u,
      areas: u.areas_ids
        ? u.areas_ids.split(',').map((id, i) => ({
            id: parseInt(id),
            nombre: (u.areas_nombres || '').split('||')[i] || '',
            rol_area: (u.areas_roles || '').split(',')[i] || null,
            plan_id: parseInt((u.areas_planes || '').split(',')[i]) || null,
          }))
        : [],
      areas_planes:  undefined,
      areas_ids:     undefined,
      areas_nombres: undefined,
      areas_roles:   undefined,
    };
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

const create = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { nombre, email, password, rol = 'consultor', area_ids = [] } = req.body;
    if (!nombre || !email || !password)
      return res.status(400).json({ success: false, message: 'nombre, email y password requeridos' });

    const [dup] = await conn.query('SELECT id FROM usuarios WHERE email = ?', [email]);
    if (dup.length) return res.status(409).json({ success: false, message: 'Email ya registrado' });

    const hash = await bcrypt.hash(password, 10);
    await conn.beginTransaction();
    const [r] = await conn.query(
      'INSERT INTO usuarios (nombre,email,password_hash,rol) VALUES (?,?,?,?)',
      [nombre, email, hash, rol]
    );
    const userId = r.insertId;

    await asignarAreas(conn, userId, rol, true, area_ids);

    await conn.commit();
    res.status(201).json({ success: true, message: 'Usuario creado', id: userId });
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  } finally {
    conn.release();
  }
};

const update = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { nombre, email, rol, activo, password, area_ids = [] } = req.body;

    await conn.beginTransaction();

    if (password) {
      const hash = await bcrypt.hash(password, 10);
      await conn.query(
        'UPDATE usuarios SET nombre=?,email=?,rol=?,activo=?,password_hash=? WHERE id=?',
        [nombre, email, rol, activo, hash, req.params.id]
      );
    } else {
      await conn.query(
        'UPDATE usuarios SET nombre=?,email=?,rol=?,activo=? WHERE id=?',
        [nombre, email, rol, activo, req.params.id]
      );
    }

    await asignarAreas(conn, req.params.id, rol, activo, area_ids);

    await conn.commit();
    res.json({ success: true, message: 'Usuario actualizado' });
  } catch (err) {
    await conn.rollback();
    if (err.status) return res.status(err.status).json({ success: false, message: err.message });
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  } finally {
    conn.release();
  }
};

const remove = async (req, res) => {
  try {
    if (parseInt(req.params.id) === req.user.id)
      return res.status(400).json({ success: false, message: 'No puedes eliminar tu propio usuario' });
    await db.query('UPDATE usuarios SET activo = FALSE WHERE id = ?', [req.params.id]);
    // Libera el cargo de encargado/líder para que pueda asignarse a otra persona
    await db.query('DELETE FROM usuario_area WHERE usuario_id = ?', [req.params.id]);
    res.json({ success: true, message: 'Usuario desactivado' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

/** Devuelve las áreas asignadas al usuario autenticado (encargado o líder) */
const getMisAreas = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT ae.id, ae.nombre, ae.codigo, ae.plan_id, ua.rol_area
       FROM usuario_area ua
       JOIN areas_estrategicas ae ON ae.id = ua.area_id
       WHERE ua.usuario_id = ?`,
      [req.user.id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

module.exports = { getAll, getById, create, update, remove, getMisAreas };
