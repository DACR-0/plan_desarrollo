const db = require('../config/db');
const { evaluateFormula, calculateCompliance } = require('../utils/formulaEngine');

/**
 * Valida el área responsable de una variable: debe existir, estar activa y
 * pertenecer al MISMO plan que la variable. Devuelve un mensaje de error o null.
 */
const validarArea = async (areaId, planId) => {
  if (!areaId) return null;
  const [rows] = await db.query(
    'SELECT id FROM areas_estrategicas WHERE id = ? AND plan_id = ? AND activo = TRUE',
    [areaId, planId]
  );
  return rows.length ? null : 'El área responsable no pertenece a este plan';
};

/** Listar variables, opcionalmente filtradas por plan */
const getAll = async (req, res) => {
  try {
    const { plan_id } = req.query;
    // Incluye el área responsable con su encargado (quien reporta) y su líder (quien revisa)
    let sql = `
      SELECT v.*, ae.nombre AS area_nombre, ae.codigo AS area_codigo,
             (SELECT u.nombre FROM usuario_area ua JOIN usuarios u ON u.id = ua.usuario_id
               WHERE ua.area_id = v.area_id AND ua.rol_area = 'encargado' AND u.activo = TRUE LIMIT 1) AS encargado_nombre,
             (SELECT u.nombre FROM usuario_area ua JOIN usuarios u ON u.id = ua.usuario_id
               WHERE ua.area_id = v.area_id AND ua.rol_area = 'lider' AND u.activo = TRUE LIMIT 1)     AS lider_nombre
      FROM variables v
      LEFT JOIN areas_estrategicas ae ON ae.id = v.area_id
      WHERE v.activo = TRUE`;
    const params = [];
    if (plan_id) { sql += ' AND v.plan_id = ?'; params.push(plan_id); }
    sql += ' ORDER BY v.nombre';
    const [rows] = await db.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

const getById = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM variables WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Variable no encontrada' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

/** Crear variable vinculada a un plan (sin indicador_id obligatorio) */
const create = async (req, res) => {
  try {
    const { plan_id, nombre, descripcion, valor_actual = 0, unidad } = req.body;
    const area_id = req.body.area_id || null;
    if (!plan_id || !nombre)
      return res.status(400).json({ success: false, message: 'plan_id y nombre son requeridos' });

    const errorArea = await validarArea(area_id, plan_id);
    if (errorArea) return res.status(400).json({ success: false, message: errorArea });

    const [r] = await db.query(
      'INSERT INTO variables (plan_id, area_id, nombre, descripcion, valor_actual, unidad) VALUES (?,?,?,?,?,?)',
      [plan_id, area_id, nombre, descripcion, valor_actual, unidad]
    );
    // Valor inicial en el historial: permite reconstruir el valor en cada seguimiento
    await db.query(
      'INSERT INTO variable_historico (variable_id, valor, periodo, usuario_id, observacion) VALUES (?,?,?,?,?)',
      [r.insertId, valor_actual ?? 0, null, req.user.id, 'Valor inicial']
    );
    res.status(201).json({ success: true, message: 'Variable creada', id: r.insertId });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY')
      return res.status(409).json({ success: false, message: 'Ya existe una variable con ese nombre en este plan' });
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

const update = async (req, res) => {
  try {
    const { nombre, descripcion, valor_actual, unidad, activo } = req.body;
    const [old] = await db.query('SELECT * FROM variables WHERE id = ?', [req.params.id]);
    if (!old.length) return res.status(404).json({ success: false, message: 'Variable no encontrada' });

    // area_id: si no se envía se conserva el actual
    const area_id = req.body.area_id === undefined ? old[0].area_id : (req.body.area_id || null);
    if (area_id !== old[0].area_id) {
      const errorArea = await validarArea(area_id, old[0].plan_id);
      if (errorArea) return res.status(400).json({ success: false, message: errorArea });

      // Una solicitud en trámite quedó asignada al encargado y líder del área anterior
      const [pend] = await db.query(
        `SELECT COUNT(*) AS n FROM solicitudes_cambio
         WHERE variable_id = ? AND estado IN ('pendiente_lider','pendiente_admin')`,
        [req.params.id]
      );
      if (pend[0].n > 0)
        return res.status(400).json({
          success: false,
          message: `No se puede cambiar el responsable: la variable tiene ${pend[0].n} solicitud(es) de cambio en trámite. Resuélvelas primero.`,
        });
    }

    await db.query(
      'UPDATE variables SET nombre=?,descripcion=?,valor_actual=?,unidad=?,activo=?,area_id=? WHERE id=?',
      [nombre, descripcion, valor_actual, unidad, activo ?? true, area_id, req.params.id]
    );

    if (parseFloat(old[0].valor_actual) !== parseFloat(valor_actual)) {
      await db.query(
        'INSERT INTO variable_historico (variable_id,valor,periodo,usuario_id,observacion) VALUES (?,?,?,?,?)',
        [req.params.id, valor_actual, req.body.periodo || null, req.user.id, req.body.observacion || null]
      );
    }

    res.json({ success: true, message: 'Variable actualizada' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

const remove = async (req, res) => {
  try {
    await db.query('UPDATE variables SET activo = FALSE WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Variable desactivada' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

/**
 * Actualiza múltiples variables y recalcula TODOS los indicadores
 * del plan afectado (ya que cualquier indicador puede usar cualquier variable).
 */
const updateBatch = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { variables, periodo, observacion } = req.body;
    if (!Array.isArray(variables) || !variables.length)
      return res.status(400).json({ success: false, message: 'variables[] requerido' });

    await conn.beginTransaction();

    const planIds = new Set();

    // Actualizar valores y registrar historial
    for (const v of variables) {
      const [rows] = await conn.query('SELECT * FROM variables WHERE id = ?', [v.id]);
      if (!rows.length) continue;
      const old = rows[0];

      await conn.query('UPDATE variables SET valor_actual = ? WHERE id = ?', [v.valor_actual, v.id]);

      if (parseFloat(old.valor_actual) !== parseFloat(v.valor_actual)) {
        await conn.query(
          'INSERT INTO variable_historico (variable_id,valor,periodo,usuario_id,observacion) VALUES (?,?,?,?,?)',
          [v.id, v.valor_actual, periodo || null, req.user.id, observacion || null]
        );
      }
      if (old.plan_id) planIds.add(old.plan_id);
    }

    // Recalcular todos los indicadores de los planes afectados
    const resultados = [];
    for (const planId of planIds) {
      // Scope completo: todas las variables del plan con sus valores actualizados
      const [allVars] = await conn.query(
        'SELECT nombre, valor_actual FROM variables WHERE plan_id = ? AND activo = TRUE', [planId]
      );
      const scope = {};
      allVars.forEach(vr => { scope[vr.nombre] = parseFloat(vr.valor_actual) || 0; });

      // Todos los indicadores activos del plan
      const [inds] = await conn.query(
        `SELECT i.* FROM indicadores i
         JOIN objetivos_especificos oe ON oe.id = i.objetivo_especifico_id
         JOIN objetivos_generales   og ON og.id = oe.objetivo_general_id
         JOIN areas_estrategicas    ae ON ae.id = og.area_id
         WHERE ae.plan_id = ? AND i.activo = TRUE`, [planId]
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
          'INSERT INTO indicador_historico (indicador_id,valor_calculado,porcentaje_cumplimiento,periodo,snapshot_variables) VALUES (?,?,?,?,?)',
          [ind.id, valorCalculado, pct, periodo || null, JSON.stringify(scope)]
        );
        resultados.push({ indicador_id: ind.id, valor_calculado: valorCalculado, porcentaje_cumplimiento: pct });
      }
    }

    await conn.commit();
    res.json({ success: true, message: 'Variables actualizadas e indicadores recalculados', data: resultados });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  } finally {
    conn.release();
  }
};

const getHistorico = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT vh.*, u.nombre AS usuario_nombre
       FROM variable_historico vh
       LEFT JOIN usuarios u ON u.id = vh.usuario_id
       WHERE vh.variable_id = ?
       ORDER BY vh.created_at DESC LIMIT 50`,
      [req.params.id]
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

module.exports = { getAll, getById, create, update, remove, updateBatch, getHistorico };
