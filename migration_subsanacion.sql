-- ============================================================
-- SIGEPU – Migración: subsanación de solicitudes rechazadas
-- Versión 3.5  |  Ejecutar sobre la BD existente (sigepu)
--
-- Cuando el administrador rechaza una solicitud puede permitir que
-- se subsane: el encargado o el líder del área corrigen lo enviado
-- (valor, justificación, documentos) y la vuelven a enviar.
--
-- (El servidor aplica este cambio automáticamente al iniciar si las
--  columnas no existen; este archivo queda como registro.)
-- ============================================================

USE sigepu;

ALTER TABLE solicitudes_cambio
  ADD COLUMN permite_subsanar BOOLEAN NOT NULL DEFAULT TRUE
    COMMENT 'Si el rechazo del administrador admite corrección y reenvío' AFTER aplicada_en,
  ADD COLUMN subsanaciones INT NOT NULL DEFAULT 0
    COMMENT 'Veces que la solicitud fue corregida y reenviada' AFTER permite_subsanar;

ALTER TABLE solicitud_historial
  MODIFY accion VARCHAR(40) NOT NULL
  COMMENT 'creada, aprobada_lider, rechazada_lider, aprobada_admin, rechazada_admin, subsanada, desistida';
