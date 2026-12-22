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

const migrar = async () => {
  try {
    await asegurarTipoPlan();
  } catch (err) {
    console.error('❌  No se pudo actualizar el esquema:', err.message);
  }
};

module.exports = { migrar };
