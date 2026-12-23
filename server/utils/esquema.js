/**
 * Ajustes de esquema que se aplican automáticamente al iniciar el servidor,
 * para que una base instalada con una versión anterior siga funcionando aunque
 * no se haya ejecutado la migración correspondiente (son idempotentes).
 */
const db = require('../config/db');

const columnaExiste = async (tabla, columna) => {
  const [rows] = await db.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tabla, columna]
  );
  return rows.length > 0;
};

/** v3.3 – planes.tipo: Plan de Desarrollo / Plan de Acción (migration_tipos_plan.sql) */
const asegurarTipoPlan = async () => {
  if (await columnaExiste('planes', 'tipo')) return;
  await db.query(
    `ALTER TABLE planes
       ADD COLUMN tipo ENUM('desarrollo','accion') NOT NULL DEFAULT 'desarrollo'
       COMMENT 'desarrollo: Plan de Desarrollo (4 años, seguimiento semestral) · accion: Plan de Acción (1 año)'
       AFTER descripcion`
  );
  console.log('🛠️   Esquema actualizado: columna planes.tipo agregada');
};

const columnaNullable = async (tabla, columna) => {
  const [rows] = await db.query(
    `SELECT IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [tabla, columna]
  );
  return rows[0]?.IS_NULLABLE === 'YES';
};

const fkExiste = async (tabla, columna, tablaRef) => {
  const [rows] = await db.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
       AND REFERENCED_TABLE_NAME = ?`,
    [tabla, columna, tablaRef]
  );
  return rows.length > 0;
};

/**
 * v3.4 – Sin nivel de metas: el indicador cuelga directamente del objetivo
 * específico (migration_indicadores_sin_metas.sql). Los indicadores existentes
 * se ubican en el objetivo específico de la meta a la que pertenecían.
 * La tabla metas y la columna indicadores.meta_id se conservan (obsoletas).
 */
const asegurarIndicadoresSinMetas = async () => {
  let cambios = false;

  if (!(await columnaExiste('indicadores', 'objetivo_especifico_id'))) {
    await db.query(
      `ALTER TABLE indicadores
         ADD COLUMN objetivo_especifico_id INT NULL
         COMMENT 'Objetivo específico al que pertenece el indicador' AFTER id,
         ADD INDEX idx_ind_oe (objetivo_especifico_id)`
    );
    cambios = true;
  }

  // Traslada los indicadores al objetivo específico de su meta
  const [r] = await db.query(
    `UPDATE indicadores i
     JOIN metas m ON m.id = i.meta_id
     SET i.objetivo_especifico_id = m.objetivo_especifico_id
     WHERE i.objetivo_especifico_id IS NULL`
  );
  if (r.affectedRows) {
    console.log(`🛠️   ${r.affectedRows} indicador(es) trasladados de su meta al objetivo específico`);
    cambios = true;
  }

  if (await columnaExiste('indicadores', 'meta_id') && !(await columnaNullable('indicadores', 'meta_id'))) {
    await db.query("ALTER TABLE indicadores MODIFY meta_id INT NULL COMMENT 'Obsoleto (v3.4): ya no se usa el nivel de metas'");
    cambios = true;
  }

  if (!(await fkExiste('indicadores', 'objetivo_especifico_id', 'objetivos_especificos'))) {
    await db.query(
      `ALTER TABLE indicadores
         ADD CONSTRAINT fk_ind_oe FOREIGN KEY (objetivo_especifico_id)
         REFERENCES objetivos_especificos(id) ON DELETE CASCADE`
    );
    cambios = true;
  }

  if (await columnaNullable('indicadores', 'objetivo_especifico_id')) {
    const [[{ n }]] = await db.query('SELECT COUNT(*) AS n FROM indicadores WHERE objetivo_especifico_id IS NULL');
    if (n === 0) {
      await db.query(
        `ALTER TABLE indicadores MODIFY objetivo_especifico_id INT NOT NULL
         COMMENT 'Objetivo específico al que pertenece el indicador'`
      );
      cambios = true;
    } else {
      console.warn(`⚠️   ${n} indicador(es) sin objetivo específico (su meta no existe): asígnelos desde la pantalla Indicadores`);
    }
  }

  if (cambios) {
    await db.query(`
      CREATE OR REPLACE VIEW v_avance_areas AS
      SELECT ae.id AS area_id, ae.plan_id, ae.codigo AS area_codigo, ae.nombre AS area_nombre,
             ROUND(AVG(i.porcentaje_cumplimiento), 2) AS avance_promedio,
             COUNT(i.id) AS total_indicadores
      FROM areas_estrategicas ae
        JOIN objetivos_generales   og ON og.area_id = ae.id
        JOIN objetivos_especificos oe ON oe.objetivo_general_id = og.id
        JOIN indicadores            i ON i.objetivo_especifico_id = oe.id
      WHERE ae.activo = TRUE AND i.activo = TRUE
      GROUP BY ae.id, ae.plan_id, ae.codigo, ae.nombre`);
    console.log('🛠️   Esquema actualizado: indicadores ligados directamente al objetivo específico');
  }
};

/** v3.5 – subsanación de solicitudes rechazadas por el administrador (migration_subsanacion.sql) */
const asegurarSubsanacion = async () => {
  if (await columnaExiste('solicitudes_cambio', 'permite_subsanar')) return;
  await db.query(
    `ALTER TABLE solicitudes_cambio
       ADD COLUMN permite_subsanar BOOLEAN NOT NULL DEFAULT TRUE
         COMMENT 'Si el rechazo del administrador admite corrección y reenvío' AFTER aplicada_en,
       ADD COLUMN subsanaciones INT NOT NULL DEFAULT 0
         COMMENT 'Veces que la solicitud fue corregida y reenviada' AFTER permite_subsanar`
  );
  console.log('🛠️   Esquema actualizado: solicitudes_cambio.permite_subsanar / subsanaciones');
};

const migrar = async () => {
  try {
    await asegurarTipoPlan();
    await asegurarIndicadoresSinMetas();
    await asegurarSubsanacion();
  } catch (err) {
    console.error('❌  No se pudo actualizar el esquema:', err.message);
  }
};

module.exports = { migrar };
