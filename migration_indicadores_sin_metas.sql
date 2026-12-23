-- ============================================================
-- SIGEPU – Migración: indicadores sin nivel de metas
-- Versión 3.4  |  Ejecutar sobre la BD existente (sigepu)
--
-- La meta ya se registra en el propio indicador (línea base y valor
-- meta), así que se elimina el nivel intermedio: el indicador cuelga
-- directamente del objetivo específico.
--
--   Antes:  Objetivo específico → Meta → Indicador
--   Ahora:  Objetivo específico → Indicador
--
-- Los indicadores existentes pasan al objetivo específico de su meta.
-- La tabla `metas` y la columna `indicadores.meta_id` se conservan
-- (obsoletas) para no perder información.
--
-- (El servidor aplica este cambio automáticamente al iniciar; este
--  archivo queda como registro.)
-- ============================================================

USE sigepu;

ALTER TABLE indicadores
  ADD COLUMN objetivo_especifico_id INT NULL
    COMMENT 'Objetivo específico al que pertenece el indicador' AFTER id,
  ADD INDEX idx_ind_oe (objetivo_especifico_id);

UPDATE indicadores i
JOIN metas m ON m.id = i.meta_id
SET i.objetivo_especifico_id = m.objetivo_especifico_id
WHERE i.objetivo_especifico_id IS NULL;

ALTER TABLE indicadores
  MODIFY meta_id INT NULL COMMENT 'Obsoleto (v3.4): ya no se usa el nivel de metas',
  MODIFY objetivo_especifico_id INT NOT NULL
    COMMENT 'Objetivo específico al que pertenece el indicador',
  ADD CONSTRAINT fk_ind_oe FOREIGN KEY (objetivo_especifico_id)
    REFERENCES objetivos_especificos(id) ON DELETE CASCADE;

CREATE OR REPLACE VIEW v_avance_areas AS
SELECT
  ae.id              AS area_id,
  ae.plan_id,
  ae.codigo          AS area_codigo,
  ae.nombre          AS area_nombre,
  ROUND(AVG(i.porcentaje_cumplimiento), 2) AS avance_promedio,
  COUNT(i.id)        AS total_indicadores
FROM areas_estrategicas ae
  JOIN objetivos_generales   og ON og.area_id = ae.id
  JOIN objetivos_especificos oe ON oe.objetivo_general_id = og.id
  JOIN indicadores            i ON i.objetivo_especifico_id = oe.id
WHERE ae.activo = TRUE AND i.activo = TRUE
GROUP BY ae.id, ae.plan_id, ae.codigo, ae.nombre;
