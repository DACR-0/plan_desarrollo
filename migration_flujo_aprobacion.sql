-- ============================================================
-- SIGEPU – Migración: Flujo de aprobación jerárquico de solicitudes
-- Versión 3.0  |  Ejecutar DESPUÉS de migration_seguimiento.sql
--
--   Encargado del área  →  Líder del área  →  Administrador
--
-- Para ejecutar: mysql -u root -p sigepu < migration_flujo_aprobacion.sql
-- ============================================================

USE sigepu;

-- ── 1. Nuevo rol: líder de área estratégica ──────────────────
-- 'area_estrategica' se conserva y pasa a significar "Encargado del área".
ALTER TABLE usuarios
  MODIFY COLUMN rol ENUM('admin','consultor','area_estrategica','lider_area')
    NOT NULL DEFAULT 'consultor';

-- ── 2. Rol del usuario dentro de cada área ───────────────────
-- Cada área tiene exactamente un encargado y un líder (uk_area_rol).
ALTER TABLE usuario_area
  ADD COLUMN rol_area ENUM('encargado','lider') NOT NULL DEFAULT 'encargado' AFTER area_id;

-- Si existían varios encargados para una misma área, se conserva la
-- asignación más antigua; las demás deben reasignarse desde "Usuarios".
DELETE ua1 FROM usuario_area ua1
JOIN usuario_area ua2
  ON  ua1.area_id  = ua2.area_id
  AND ua1.rol_area = ua2.rol_area
  AND ua1.id       > ua2.id;

ALTER TABLE usuario_area
  ADD UNIQUE KEY uk_area_rol (area_id, rol_area);

-- ── 3. Estados del flujo ─────────────────────────────────────
-- Paso intermedio con valores antiguos y nuevos para poder migrar datos.
ALTER TABLE solicitudes_cambio
  MODIFY COLUMN estado ENUM(
    'pendiente','aprobado','rechazado',
    'pendiente_lider','rechazada_lider','pendiente_admin',
    'aprobada_aplicada','rechazada_admin'
  ) NOT NULL DEFAULT 'pendiente_lider';

-- Las pendientes antiguas no tienen revisión de líder: vuelven a esa etapa.
UPDATE solicitudes_cambio
SET estado = CASE estado
               WHEN 'pendiente' THEN 'pendiente_lider'
               WHEN 'aprobado'  THEN 'aprobada_aplicada'
               WHEN 'rechazado' THEN 'rechazada_admin'
               ELSE estado
             END
WHERE id > 0;

ALTER TABLE solicitudes_cambio
  MODIFY COLUMN estado ENUM(
    'pendiente_lider','rechazada_lider','pendiente_admin',
    'aprobada_aplicada','rechazada_admin'
  ) NOT NULL DEFAULT 'pendiente_lider';

-- ── 4. Datos de la etapa de líder y control de aplicación ────
-- area_id: área de la variable al momento de crear la solicitud (no cambia
--          aunque la variable se reasigne después).
-- aplicada_en: se fija una sola vez al aplicar el valor; impide re-aplicar.
ALTER TABLE solicitudes_cambio
  ADD COLUMN area_id              INT       NULL AFTER variable_id,
  ADD COLUMN lider_id             INT       NULL COMMENT 'Líder que revisó' AFTER estado,
  ADD COLUMN observacion_lider    TEXT      NULL AFTER lider_id,
  ADD COLUMN fecha_revision_lider TIMESTAMP NULL AFTER observacion_lider,
  ADD COLUMN aplicada_en          TIMESTAMP NULL COMMENT 'Fecha en que se aplicó el valor' AFTER fecha_resolucion,
  MODIFY COLUMN documento_url     VARCHAR(500) NULL COMMENT 'Obsoleto: ver solicitud_adjuntos',
  MODIFY COLUMN documento_nombre  VARCHAR(255) NULL COMMENT 'Obsoleto: ver solicitud_adjuntos',
  ADD CONSTRAINT fk_sol_area  FOREIGN KEY (area_id)  REFERENCES areas_estrategicas(id) ON DELETE SET NULL,
  ADD CONSTRAINT fk_sol_lider FOREIGN KEY (lider_id) REFERENCES usuarios(id)           ON DELETE SET NULL,
  ADD INDEX idx_sol_area (area_id);

UPDATE solicitudes_cambio sc
JOIN variables v ON v.id = sc.variable_id
SET sc.area_id = v.area_id
WHERE sc.id > 0;

UPDATE solicitudes_cambio
SET aplicada_en = fecha_resolucion
WHERE estado = 'aprobada_aplicada' AND id > 0;

-- ── 5. Documentos de soporte (uno o varios por solicitud) ────
CREATE TABLE IF NOT EXISTS solicitud_adjuntos (
  id              INT          PRIMARY KEY AUTO_INCREMENT,
  solicitud_id    INT          NOT NULL,
  archivo_url     VARCHAR(500) NOT NULL COMMENT 'Nombre del archivo en server/uploads',
  nombre_original VARCHAR(255) NOT NULL,
  mime_type       VARCHAR(150),
  tamano_bytes    INT,
  subido_por      INT          NULL,
  created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (solicitud_id) REFERENCES solicitudes_cambio(id) ON DELETE CASCADE,
  FOREIGN KEY (subido_por)   REFERENCES usuarios(id)           ON DELETE SET NULL,
  INDEX idx_adj_solicitud (solicitud_id)
);

INSERT INTO solicitud_adjuntos (solicitud_id, archivo_url, nombre_original, subido_por, created_at)
SELECT id, documento_url, documento_nombre, usuario_id, fecha_envio
FROM solicitudes_cambio
WHERE documento_url IS NOT NULL;

-- ── 6. Historial / auditoría de cada solicitud ───────────────
CREATE TABLE IF NOT EXISTS solicitud_historial (
  id              INT          PRIMARY KEY AUTO_INCREMENT,
  solicitud_id    INT          NOT NULL,
  accion          VARCHAR(40)  NOT NULL COMMENT 'creada, aprobada_lider, rechazada_lider, aprobada_admin, rechazada_admin',
  estado_anterior VARCHAR(30)  NULL,
  estado_nuevo    VARCHAR(30)  NOT NULL,
  usuario_id      INT          NULL,
  rol_usuario     VARCHAR(30)  NULL COMMENT 'Rol del usuario al momento de la acción',
  observacion     TEXT         NULL,
  detalle         JSON         NULL COMMENT 'Datos adicionales (valores, adjuntos, etc.)',
  created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (solicitud_id) REFERENCES solicitudes_cambio(id) ON DELETE CASCADE,
  FOREIGN KEY (usuario_id)   REFERENCES usuarios(id)           ON DELETE SET NULL,
  INDEX idx_hist_solicitud (solicitud_id, created_at)
);

-- Historial retroactivo de las solicitudes existentes
INSERT INTO solicitud_historial
  (solicitud_id, accion, estado_anterior, estado_nuevo, usuario_id, rol_usuario, observacion, detalle, created_at)
SELECT sc.id, 'creada', NULL, 'pendiente_lider', sc.usuario_id, u.rol, sc.justificacion,
       JSON_OBJECT('valor_anterior', sc.valor_anterior, 'valor_propuesto', sc.valor_propuesto,
                   'migrado', TRUE),
       sc.fecha_envio
FROM solicitudes_cambio sc
JOIN usuarios u ON u.id = sc.usuario_id;

INSERT INTO solicitud_historial
  (solicitud_id, accion, estado_anterior, estado_nuevo, usuario_id, rol_usuario, observacion, detalle, created_at)
SELECT sc.id,
       IF(sc.estado = 'aprobada_aplicada', 'aprobada_admin', 'rechazada_admin'),
       'pendiente_admin', sc.estado, sc.aprobado_por, 'admin', sc.observacion_admin,
       JSON_OBJECT('migrado', TRUE),
       sc.fecha_resolucion
FROM solicitudes_cambio sc
WHERE sc.estado IN ('aprobada_aplicada','rechazada_admin')
  AND sc.fecha_resolucion IS NOT NULL;

-- ── 7. Líderes de ejemplo (seed) ─────────────────────────────
-- Contraseña: Admin123!
INSERT IGNORE INTO usuarios (nombre, email, password_hash, rol) VALUES
  ('Pedro Líder Docencia',         'p.lider.docencia@universidad.edu',
   '$2a$10$dMVKXkZFPDbXjW5RSl7P1OJhwwg7Ohw5GEA9lWpDpQghJK3V4DXp6', 'lider_area'),
  ('Sofía Líder Investigación',    's.lider.investigacion@universidad.edu',
   '$2a$10$dMVKXkZFPDbXjW5RSl7P1OJhwwg7Ohw5GEA9lWpDpQghJK3V4DXp6', 'lider_area');

INSERT IGNORE INTO usuario_area (usuario_id, area_id, rol_area)
  SELECT u.id, 1, 'lider' FROM usuarios u WHERE u.email = 'p.lider.docencia@universidad.edu'
  UNION ALL
  SELECT u.id, 2, 'lider' FROM usuarios u WHERE u.email = 's.lider.investigacion@universidad.edu';

-- ============================================================
-- FIN DE MIGRACIÓN
-- ============================================================
