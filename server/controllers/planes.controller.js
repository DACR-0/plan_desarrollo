const db = require('../config/db');
const plantilla = require('../utils/plantillaPlan');

/**
 * Tipos de plan. Ambos pueden estar vigentes en paralelo (uno por tipo):
 *   desarrollo  Plan de Desarrollo: 4 años, seguimiento semestral.
 *   accion      Plan de Acción: 1 año.
 * Cada plan tiene su propia estructura, indicadores, variables y períodos.
 */
const TIPOS = ['desarrollo', 'accion'];
const NOMBRE_TIPO = { desarrollo: 'Plan de Desarrollo', accion: 'Plan de Acción' };

const validarDatos = ({ nombre, anio_inicio, anio_fin, tipo }) => {
  if (!nombre?.trim() || !anio_inicio || !anio_fin)
    return 'Campos requeridos: nombre, anio_inicio, anio_fin';
  if (tipo !== undefined && !TIPOS.includes(tipo))
    return 'Tipo de plan no válido';
  if (parseInt(anio_fin, 10) < parseInt(anio_inicio, 10))
    return 'El año de fin no puede ser anterior al año de inicio';
  return null;
};

const getAll = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT p.*,
              u.nombre AS created_by_nombre,
              (SELECT COUNT(*) FROM areas_estrategicas WHERE plan_id = p.id AND activo = TRUE) AS total_areas
       FROM planes p
       LEFT JOIN usuarios u ON u.id = p.created_by
       WHERE p.activo = TRUE
       ORDER BY p.vigente DESC, FIELD(p.tipo, 'desarrollo', 'accion'), p.created_at DESC`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

const getById = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT p.*, u.nombre AS created_by_nombre
       FROM planes p LEFT JOIN usuarios u ON u.id = p.created_by
       WHERE p.id = ?`, [req.params.id]
    );
    if (!rows.length)
      return res.status(404).json({ success: false, message: 'Plan no encontrado' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

const create = async (req, res) => {
  try {
    const { nombre, descripcion, anio_inicio, anio_fin, tipo = 'desarrollo' } = req.body;
    const error = validarDatos({ nombre, anio_inicio, anio_fin, tipo });
    if (error) return res.status(400).json({ success: false, message: error });

    const [r] = await db.query(
      'INSERT INTO planes (nombre,descripcion,tipo,anio_inicio,anio_fin,vigente,created_by) VALUES (?,?,?,?,?,FALSE,?)',
      [nombre.trim(), descripcion, tipo, anio_inicio, anio_fin, req.user.id]
    );
    res.status(201).json({ success: true, message: 'Plan creado', id: r.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

const update = async (req, res) => {
  try {
    const { nombre, descripcion, anio_inicio, anio_fin, tipo } = req.body;
    const error = validarDatos({ nombre, anio_inicio, anio_fin, tipo });
    if (error) return res.status(400).json({ success: false, message: error });

    const [rows] = await db.query('SELECT * FROM planes WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Plan no encontrado' });
    const plan = rows[0];

    // Cambiar el tipo de un plan vigente dejaría dos planes vigentes del mismo tipo
    if (tipo && tipo !== plan.tipo && plan.vigente)
      return res.status(400).json({
        success: false,
        message: 'No se puede cambiar el tipo de un plan vigente. Marca otro plan como vigente primero.',
      });

    await db.query(
      'UPDATE planes SET nombre=?,descripcion=?,tipo=?,anio_inicio=?,anio_fin=? WHERE id=?',
      [nombre.trim(), descripcion, tipo || plan.tipo, anio_inicio, anio_fin, req.params.id]
    );
    res.json({ success: true, message: 'Plan actualizado' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

const remove = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT vigente FROM planes WHERE id = ?', [req.params.id]);
    if (rows[0]?.vigente)
      return res.status(400).json({ success: false, message: 'No se puede eliminar un plan vigente. Marca otro plan del mismo tipo como vigente primero.' });
    await db.query('UPDATE planes SET activo = FALSE WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Plan desactivado' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

/**
 * Marca un plan como vigente. Solo deja de estar vigente el plan anterior
 * del MISMO tipo: el Plan de Desarrollo y el Plan de Acción conviven.
 */
const activar = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const [rows] = await conn.query(
      'SELECT id, tipo, nombre FROM planes WHERE id = ? AND activo = TRUE', [req.params.id]
    );
    if (!rows.length)
      return res.status(404).json({ success: false, message: 'Plan no encontrado o inactivo' });
    const plan = rows[0];

    await conn.beginTransaction();
    await conn.query('UPDATE planes SET vigente = FALSE WHERE tipo = ? AND id <> ?', [plan.tipo, plan.id]);
    await conn.query('UPDATE planes SET vigente = TRUE WHERE id = ?', [plan.id]);
    await conn.commit();
    res.json({ success: true, message: `"${plan.nombre}" es ahora el ${NOMBRE_TIPO[plan.tipo]} vigente` });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  } finally {
    conn.release();
  }
};

const getEstructura = async (req, res) => {
  try {
    const planId = req.params.id;

    const [areas] = await db.query(
      'SELECT * FROM areas_estrategicas WHERE plan_id = ? AND activo = TRUE ORDER BY orden', [planId]
    );

    for (const area of areas) {
      const [ogs] = await db.query(
        'SELECT * FROM objetivos_generales WHERE area_id = ? AND activo = TRUE ORDER BY orden', [area.id]
      );
      for (const og of ogs) {
        const [oes] = await db.query(
          'SELECT * FROM objetivos_especificos WHERE objetivo_general_id = ? AND activo = TRUE ORDER BY orden', [og.id]
        );
        for (const oe of oes) {
          // Los indicadores cuelgan directamente del objetivo específico
          const [indicadores] = await db.query(
            'SELECT * FROM indicadores WHERE objetivo_especifico_id = ? AND activo = TRUE ORDER BY id', [oe.id]
          );
          oe.indicadores = indicadores;
        }
        og.objetivos_especificos = oes;
      }
      area.objetivos_generales = ogs;
    }

    res.json({ success: true, data: areas });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

const getDashboard = async (req, res) => {
  try {
    const planId = req.params.id;

    const [areas] = await db.query(
      `SELECT ae.id, ae.codigo, ae.nombre,
              ROUND(COALESCE(AVG(i.porcentaje_cumplimiento),0),2) AS avance,
              COUNT(DISTINCT i.id) AS total_indicadores
       FROM areas_estrategicas ae
       JOIN objetivos_generales   og ON og.area_id = ae.id
       JOIN objetivos_especificos oe ON oe.objetivo_general_id = og.id
       JOIN indicadores             i ON i.objetivo_especifico_id = oe.id
       WHERE ae.plan_id = ? AND ae.activo = TRUE AND i.activo = TRUE
       GROUP BY ae.id, ae.codigo, ae.nombre
       ORDER BY ae.orden`, [planId]
    );

    const [kpis] = await db.query(
      `SELECT
         COUNT(DISTINCT ae.id) AS total_areas,
         COUNT(DISTINCT og.id) AS total_obj_generales,
         COUNT(DISTINCT oe.id) AS total_obj_especificos,
         COUNT(DISTINCT i.id)  AS total_indicadores,
         ROUND(AVG(i.porcentaje_cumplimiento),2) AS avance_global
       FROM areas_estrategicas ae
       JOIN objetivos_generales   og ON og.area_id = ae.id
       JOIN objetivos_especificos oe ON oe.objetivo_general_id = og.id
       JOIN indicadores             i ON i.objetivo_especifico_id = oe.id
       WHERE ae.plan_id = ? AND ae.activo = TRUE AND i.activo = TRUE`, [planId]
    );

    const [indicadoresPorEstado] = await db.query(
      `SELECT
         SUM(CASE WHEN i.porcentaje_cumplimiento >= 90 THEN 1 ELSE 0 END) AS en_meta,
         SUM(CASE WHEN i.porcentaje_cumplimiento >= 50 AND i.porcentaje_cumplimiento < 90 THEN 1 ELSE 0 END) AS en_progreso,
         SUM(CASE WHEN i.porcentaje_cumplimiento < 50 THEN 1 ELSE 0 END) AS en_riesgo
       FROM areas_estrategicas ae
       JOIN objetivos_generales   og ON og.area_id = ae.id
       JOIN objetivos_especificos oe ON oe.objetivo_general_id = og.id
       JOIN indicadores             i ON i.objetivo_especifico_id = oe.id
       WHERE ae.plan_id = ? AND ae.activo = TRUE AND i.activo = TRUE`, [planId]
    );

    res.json({
      success: true,
      data: {
        kpis: kpis[0],
        areas,
        indicadores_por_estado: indicadoresPorEstado[0],
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error interno' });
  }
};

// ── Plantilla Excel: descarga, exportación e importación ──────────

const enviarExcel = (res, buffer, nombre) => {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`);
  res.send(Buffer.from(buffer));
};

/** Plantilla vacía (?ejemplo=1 → con datos de ejemplo) */
const descargarPlantilla = async (req, res) => {
  try {
    const ejemplo = req.query.ejemplo === '1';
    const buffer = await plantilla.generarPlantilla(ejemplo ? plantilla.EJEMPLO : null);
    enviarExcel(res, buffer, ejemplo ? 'plantilla_plan_ejemplo.xlsx' : 'plantilla_plan.xlsx');
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error generando la plantilla' });
  }
};

/** Exporta un plan existente en formato de plantilla (para copiarlo o reutilizarlo) */
const exportarPlantilla = async (req, res) => {
  try {
    const datos = await plantilla.datosDePlan(req.params.id);
    if (!datos) return res.status(404).json({ success: false, message: 'Plan no encontrado' });
    const buffer = await plantilla.generarPlantilla(datos);
    const nombre = datos.plan.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w-]+/g, '_').slice(0, 60);
    enviarExcel(res, buffer, `plantilla_${nombre}.xlsx`);
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error exportando el plan' });
  }
};

/**
 * Importa un plan completo desde la plantilla.
 * Con simular=1 solo valida y devuelve el resumen y los errores, sin guardar.
 * Si hay cualquier error no se guarda nada.
 */
const importarPlantilla = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Adjunte el archivo Excel de la plantilla' });

    const r = await plantilla.leerPlantilla(req.file.buffer);
    const simular = req.query.simular === '1' || req.body.simular === 'true';

    if (r.errores.length)
      return res.status(422).json({
        success: false,
        message: `El archivo tiene ${r.errores.length}${r.errores.length >= 200 ? '+' : ''} error(es). Corríjalos y vuelva a intentarlo; no se guardó nada.`,
        errores: r.errores, avisos: r.avisos, resumen: r.resumen,
      });

    if (simular)
      return res.json({
        success: true, simulado: true,
        message: 'El archivo es válido y está listo para importarse',
        avisos: r.avisos, resumen: r.resumen,
      });

    const planId = await plantilla.importarPlan(r.datos, req.user.id);
    res.status(201).json({
      success: true, id: planId,
      message: `Plan "${r.resumen.plan}" importado. Revíselo y márquelo como vigente cuando esté listo.`,
      avisos: r.avisos, resumen: r.resumen,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error importando el plan; no se guardó nada' });
  }
};

module.exports = {
  getAll, getById, create, update, remove, activar, getEstructura, getDashboard,
  descargarPlantilla, exportarPlantilla, importarPlantilla,
};
