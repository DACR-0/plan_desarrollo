-- ============================================================
-- SIGEPU – Migración: Notificaciones y avisos
-- Versión 3.2  |  Ejecutar sobre la BD existente (sigepu)
--
-- Notificaciones dentro del aplicativo y por correo (SMTP):
-- apertura de períodos, publicación del informe final y avisos
-- del administrador.
-- ============================================================

USE sigepu;

CREATE TABLE IF NOT EXISTS notificaciones (
  id               INT          PRIMARY KEY AUTO_INCREMENT,
  tipo             ENUM('periodo_abierto','informe_publicado','aviso') NOT NULL DEFAULT 'aviso',
  titulo           VARCHAR(255) NOT NULL,
  mensaje          TEXT         NOT NULL,
  enlace           VARCHAR(255) NULL     COMMENT 'Ruta del aplicativo a la que lleva la notificación',
  plan_id          INT          NULL,
  destinatarios    VARCHAR(255) NOT NULL DEFAULT 'todos' COMMENT 'todos o lista de roles separada por comas',
  enviar_correo    BOOLEAN      NOT NULL DEFAULT TRUE,
  creado_por       INT          NULL,
  created_at       TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (plan_id)    REFERENCES planes(id)   ON DELETE SET NULL,
  FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL,
  INDEX idx_notif_fecha (created_at)
) ENGINE=InnoDB;

-- Entrega por usuario: lectura en el aplicativo y estado del correo
CREATE TABLE IF NOT EXISTS notificacion_usuario (
  id                INT          PRIMARY KEY AUTO_INCREMENT,
  notificacion_id   INT          NOT NULL,
  usuario_id        INT          NOT NULL,
  leida_en          TIMESTAMP    NULL,
  correo_estado     ENUM('pendiente','enviado','fallido','omitido') NOT NULL DEFAULT 'pendiente',
  correo_error      VARCHAR(500) NULL,
  correo_enviado_en TIMESTAMP    NULL,
  FOREIGN KEY (notificacion_id) REFERENCES notificaciones(id) ON DELETE CASCADE,
  FOREIGN KEY (usuario_id)      REFERENCES usuarios(id)       ON DELETE CASCADE,
  UNIQUE KEY uk_notif_usuario (notificacion_id, usuario_id),
  INDEX idx_nu_usuario (usuario_id, leida_en)
) ENGINE=InnoDB;
