-- ============================================================
-- SIGEPU – Migración: Plan de Desarrollo y Plan de Acción en paralelo
-- Versión 3.3  |  Ejecutar sobre la BD existente (sigepu)
--
-- Agrega el tipo de plan. Puede haber un plan vigente de cada tipo
-- al mismo tiempo; cada plan conserva su propia estructura,
-- indicadores, variables, períodos, solicitudes e informes.
--
-- (El servidor aplica este cambio automáticamente al iniciar si la
--  columna no existe; este archivo queda como registro.)
-- ============================================================

USE sigepu;

ALTER TABLE planes
  ADD COLUMN tipo ENUM('desarrollo','accion') NOT NULL DEFAULT 'desarrollo'
  COMMENT 'desarrollo: Plan de Desarrollo (4 años, seguimiento semestral) · accion: Plan de Acción (1 año)'
  AFTER descripcion;

-- Los planes existentes quedan como Plan de Desarrollo (valor por defecto).
