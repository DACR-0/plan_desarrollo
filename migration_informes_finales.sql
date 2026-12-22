-- ============================================================
-- SIGEPU – Migración: Informes finales
-- Versión 3.1  |  Ejecutar sobre la BD existente (sigepu)
--
-- El administrador carga el informe final (construido con la
-- información del aplicativo) y todos los usuarios lo consultan.
-- ============================================================

USE sigepu;

CREATE TABLE IF NOT EXISTS informes_finales (
  id              INT          PRIMARY KEY AUTO_INCREMENT,
  plan_id         INT          NOT NULL,
  periodo_id      INT          NULL     COMMENT 'Período de seguimiento al que corresponde (opcional)',
  titulo          VARCHAR(255) NOT NULL,
  descripcion     TEXT         NULL,
  archivo_url     VARCHAR(500) NOT NULL COMMENT 'Nombre del archivo en server/storage/informes',
  nombre_original VARCHAR(255) NOT NULL,
  mime_type       VARCHAR(150),
  tamano_bytes    INT,
  subido_por      INT          NULL,
  created_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (plan_id)    REFERENCES planes(id)               ON DELETE CASCADE,
  FOREIGN KEY (periodo_id) REFERENCES periodos_seguimiento(id) ON DELETE SET NULL,
  FOREIGN KEY (subido_por) REFERENCES usuarios(id)             ON DELETE SET NULL,
  INDEX idx_informe_plan (plan_id, created_at)
) ENGINE=InnoDB;
