-- ============================================================
-- SIGEPU – Sistema de Gestión del Plan de Desarrollo Universitario
-- Script ÚNICO de base de datos  |  Esquema versión 3.4
--
-- Contiene la estructura final completa (todas las migraciones ya
-- incorporadas) y los datos de ejemplo. Con solo este archivo se monta
-- la base de datos desde cero:
--
--     mysql -u root -p --default-character-set=utf8mb4 < base_de_datos/sigepu_completo.sql
--
-- IMPORTANTE
--  · Es para una instalación NUEVA. Si la base `sigepu` ya existe con
--    tablas, el script se detiene en el primer CREATE TABLE (no borra nada).
--    Para reinstalar: DROP DATABASE sigepu;  y vuelva a ejecutarlo.
--  · Contraseña de todos los usuarios de ejemplo: Admin123!
--  · Requiere MySQL 8.0 o superior.
--
-- HISTORIAL DE MIGRACIONES INCORPORADAS
--  v1.0  database.sql
--        Esquema base: usuarios (admin/consultor), planes, jerarquía
--        áreas → objetivos → metas → indicadores, variables con fórmulas,
--        históricos de variables e indicadores, vista v_avance_areas.
--  v1.1  migration.sql
--        planes.vigente (un único plan vigente). Variables desacopladas de
--        indicadores: pasan a pertenecer al plan (plan_id) con nombre único
--        por plan; variables.indicador_id queda obsoleto y opcional.
--  v2.0  migration_seguimiento.sql
--        Rol 'area_estrategica', variables.area_id (área dueña de la
--        variable), periodos_seguimiento, usuario_area, solicitudes_cambio.
--  v3.0  migration_flujo_aprobacion.sql
--        Flujo jerárquico Encargado → Líder → Administrador: rol
--        'lider_area', usuario_area.rol_area (un encargado y un líder por
--        área), cinco estados de solicitud, etapa de revisión del líder,
--        control de aplicación única (aplicada_en), adjuntos múltiples
--        (solicitud_adjuntos) y auditoría completa (solicitud_historial).
--  v3.1  migration_informes_finales.sql
--        Informes finales (informes_finales): el administrador carga el
--        informe final y todos los usuarios lo consultan.
--  v3.2  migration_notificaciones.sql
--        Notificaciones y avisos (notificaciones, notificacion_usuario):
--        apertura de períodos, informe final publicado y avisos del
--        administrador, en el aplicativo y por correo SMTP.
--  v3.3  migration_tipos_plan.sql
--        planes.tipo (desarrollo / accion): Plan de Desarrollo y Plan de
--        Acción en paralelo, con un plan vigente por tipo.
--  v3.4  migration_indicadores_sin_metas.sql
--        Se elimina el nivel de metas: los indicadores cuelgan directamente
--        del objetivo específico (indicadores.objetivo_especifico_id). La
--        tabla metas y la columna indicadores.meta_id quedan obsoletas.
--
--  Las bases instaladas con versiones anteriores se actualizan ejecutando
--  en orden los archivos de migración de la raíz del proyecto; este
--  script es el equivalente para instalaciones nuevas.
-- ============================================================

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS sigepu
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE sigepu;

-- ============================================================
-- 1. USUARIOS
-- ============================================================

-- Roles:
--   admin             Administrador: permisos generales y aprobación final.
--   consultor         Usuario de consulta: solo lectura.
--   area_estrategica  Encargado del área: registra solicitudes de cambio.
--   lider_area        Líder del área: revisa las solicitudes de su área.
CREATE TABLE usuarios (
  id            INT           PRIMARY KEY AUTO_INCREMENT,
  nombre        VARCHAR(255)  NOT NULL,
  email         VARCHAR(255)  UNIQUE NOT NULL,
  password_hash VARCHAR(255)  NOT NULL,
  rol           ENUM('admin','consultor','area_estrategica','lider_area')
                NOT NULL DEFAULT 'consultor',
  activo        BOOLEAN       DEFAULT TRUE,
  ultimo_acceso TIMESTAMP     NULL,
  created_at    TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ============================================================
-- 2. ESTRUCTURA DEL PLAN
--    planes → areas_estrategicas → objetivos_generales
--           → objetivos_especificos → indicadores
-- ============================================================

CREATE TABLE planes (
  id          INT           PRIMARY KEY AUTO_INCREMENT,
  nombre      VARCHAR(500)  NOT NULL,
  descripcion TEXT,
  tipo        ENUM('desarrollo','accion') NOT NULL DEFAULT 'desarrollo'
              COMMENT 'desarrollo: Plan de Desarrollo (4 años, seguimiento semestral) · accion: Plan de Acción (1 año)',
  anio_inicio INT           NOT NULL,
  anio_fin    INT           NOT NULL,
  activo      BOOLEAN       DEFAULT TRUE,
  vigente     BOOLEAN       NOT NULL DEFAULT FALSE COMMENT 'Plan vigente de su tipo (uno por tipo)',
  created_by  INT,
  created_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES usuarios(id) ON DELETE SET NULL,
  INDEX idx_planes_activo (activo)
) ENGINE=InnoDB;

CREATE TABLE areas_estrategicas (
  id          INT           PRIMARY KEY AUTO_INCREMENT,
  plan_id     INT           NOT NULL,
  codigo      VARCHAR(30),
  nombre      VARCHAR(500)  NOT NULL,
  descripcion TEXT,
  orden       INT           DEFAULT 0,
  activo      BOOLEAN       DEFAULT TRUE,
  created_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (plan_id) REFERENCES planes(id) ON DELETE CASCADE,
  INDEX idx_areas_plan (plan_id)
) ENGINE=InnoDB;

CREATE TABLE objetivos_generales (
  id          INT           PRIMARY KEY AUTO_INCREMENT,
  area_id     INT           NOT NULL,
  codigo      VARCHAR(40),
  nombre      VARCHAR(500)  NOT NULL,
  descripcion TEXT,
  orden       INT           DEFAULT 0,
  activo      BOOLEAN       DEFAULT TRUE,
  created_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (area_id) REFERENCES areas_estrategicas(id) ON DELETE CASCADE,
  INDEX idx_og_area (area_id)
) ENGINE=InnoDB;

CREATE TABLE objetivos_especificos (
  id                   INT           PRIMARY KEY AUTO_INCREMENT,
  objetivo_general_id  INT           NOT NULL,
  codigo               VARCHAR(50),
  nombre               VARCHAR(500)  NOT NULL,
  descripcion          TEXT,
  orden                INT           DEFAULT 0,
  activo               BOOLEAN       DEFAULT TRUE,
  created_at           TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  updated_at           TIMESTAMP     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (objetivo_general_id) REFERENCES objetivos_generales(id) ON DELETE CASCADE,
  INDEX idx_oe_og (objetivo_general_id)
) ENGINE=InnoDB;

-- Obsoleta desde v3.4: se conserva solo por compatibilidad con datos anteriores.
-- Los indicadores cuelgan directamente del objetivo específico.
CREATE TABLE metas (
  id                      INT             PRIMARY KEY AUTO_INCREMENT,
  objetivo_especifico_id  INT             NOT NULL,
  codigo                  VARCHAR(60),
  nombre                  VARCHAR(500)    NOT NULL,
  descripcion             TEXT,
  linea_base              DECIMAL(15,4)   DEFAULT 0,
  valor_meta              DECIMAL(15,4)   NOT NULL,
  unidad_medida           VARCHAR(100),
  anio_meta               INT,
  orden                   INT             DEFAULT 0,
  activo                  BOOLEAN         DEFAULT TRUE,
  created_at              TIMESTAMP       DEFAULT CURRENT_TIMESTAMP,
  updated_at              TIMESTAMP       DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (objetivo_especifico_id) REFERENCES objetivos_especificos(id) ON DELETE CASCADE,
  INDEX idx_metas_oe (objetivo_especifico_id)
) ENGINE=InnoDB;

CREATE TABLE indicadores (
  id                      INT            PRIMARY KEY AUTO_INCREMENT,
  objetivo_especifico_id  INT            NOT NULL COMMENT 'Objetivo específico al que pertenece el indicador',
  meta_id                 INT            NULL     COMMENT 'Obsoleto (v3.4): ya no se usa el nivel de metas',
  nombre                  VARCHAR(500)   NOT NULL,
  descripcion             TEXT,
  formula                 TEXT           NOT NULL COMMENT 'Fórmula usando nombres de variables',
  unidad_medida           VARCHAR(100),
  linea_base              DECIMAL(15,4)  DEFAULT 0,
  valor_meta              DECIMAL(15,4)  NOT NULL,
  valor_actual            DECIMAL(15,4)  DEFAULT 0,
  porcentaje_cumplimiento DECIMAL(7,2)   DEFAULT 0,
  periodo_calculo         VARCHAR(50)    COMMENT 'anual, semestral, trimestral',
  activo                  BOOLEAN        DEFAULT TRUE,
  created_at              TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
  updated_at              TIMESTAMP      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (objetivo_especifico_id) REFERENCES objetivos_especificos(id) ON DELETE CASCADE,
  FOREIGN KEY (meta_id) REFERENCES metas(id) ON DELETE SET NULL,
  INDEX idx_ind_oe (objetivo_especifico_id),
  INDEX idx_ind_meta (meta_id)
) ENGINE=InnoDB;

-- ============================================================
-- 3. VARIABLES E HISTÓRICOS
-- ============================================================

-- Las variables pertenecen al plan y pueden usarse en cualquier indicador
-- del mismo plan. area_id indica qué área estratégica las reporta
-- (NULL = solo el administrador la modifica directamente).
CREATE TABLE variables (
  id           INT            PRIMARY KEY AUTO_INCREMENT,
  plan_id      INT            NOT NULL COMMENT 'Pertenece al plan; puede usarse en cualquier indicador del mismo plan',
  area_id      INT            NULL     COMMENT 'Área estratégica dueña de la variable',
  indicador_id INT            NULL     COMMENT 'Obsoleto, mantenido por compatibilidad',
  nombre       VARCHAR(100)   NOT NULL COMMENT 'Nombre sin espacios, referenciado en fórmulas',
  descripcion  TEXT,
  valor_actual DECIMAL(15,4)  DEFAULT 0,
  unidad       VARCHAR(100),
  activo       BOOLEAN        DEFAULT TRUE,
  created_at   TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP      DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (plan_id) REFERENCES planes(id) ON DELETE CASCADE,
  CONSTRAINT fk_var_area FOREIGN KEY (area_id) REFERENCES areas_estrategicas(id) ON DELETE SET NULL,
  UNIQUE KEY uk_var_plan_nombre (plan_id, nombre),
  INDEX idx_vars_ind (indicador_id)
) ENGINE=InnoDB;

CREATE TABLE variable_historico (
  id          INT            PRIMARY KEY AUTO_INCREMENT,
  variable_id INT            NOT NULL,
  valor       DECIMAL(15,4)  NOT NULL,
  periodo     VARCHAR(100),
  usuario_id  INT,
  observacion TEXT,
  created_at  TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (variable_id) REFERENCES variables(id) ON DELETE CASCADE,
  FOREIGN KEY (usuario_id)  REFERENCES usuarios(id)  ON DELETE SET NULL,
  INDEX idx_var_hist_var (variable_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE indicador_historico (
  id                      INT            PRIMARY KEY AUTO_INCREMENT,
  indicador_id            INT            NOT NULL,
  valor_calculado         DECIMAL(15,4),
  porcentaje_cumplimiento DECIMAL(7,2),
  periodo                 VARCHAR(100),
  snapshot_variables      JSON           COMMENT 'Copia de variables al momento del cálculo',
  created_at              TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (indicador_id) REFERENCES indicadores(id) ON DELETE CASCADE,
  INDEX idx_ind_hist_ind (indicador_id, created_at)
) ENGINE=InnoDB;

-- ============================================================
-- 4. SEGUIMIENTO: PERÍODOS Y RESPONSABLES POR ÁREA
-- ============================================================

CREATE TABLE periodos_seguimiento (
  id           INT          PRIMARY KEY AUTO_INCREMENT,
  plan_id      INT          NOT NULL,
  nombre       VARCHAR(200) NOT NULL   COMMENT 'Ej: Seguimiento I-2025',
  fecha_inicio DATE         NOT NULL,
  fecha_cierre DATE         NOT NULL,
  estado       ENUM('programado','activo','cerrado')
               NOT NULL DEFAULT 'programado',
  creado_por   INT          NULL,
  created_at   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (plan_id)    REFERENCES planes(id)   ON DELETE CASCADE,
  FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL,
  INDEX idx_periodo_plan_estado (plan_id, estado)
) ENGINE=InnoDB;

-- Asignación de encargados y líderes a las áreas estratégicas.
--   uk_usuario_area: una persona no puede tener dos cargos en la misma área.
--   uk_area_rol:     cada área tiene un solo encargado y un solo líder.
CREATE TABLE usuario_area (
  id         INT       PRIMARY KEY AUTO_INCREMENT,
  usuario_id INT       NOT NULL,
  area_id    INT       NOT NULL,
  rol_area   ENUM('encargado','lider') NOT NULL DEFAULT 'encargado',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (usuario_id) REFERENCES usuarios(id)           ON DELETE CASCADE,
  FOREIGN KEY (area_id)    REFERENCES areas_estrategicas(id) ON DELETE CASCADE,
  UNIQUE KEY uk_usuario_area (usuario_id, area_id),
  UNIQUE KEY uk_area_rol     (area_id, rol_area)
) ENGINE=InnoDB;

-- ============================================================
-- 5. SOLICITUDES DE CAMBIO DE VARIABLES
--
--  pendiente_lider ──(líder aprueba)──▶ pendiente_admin ──(admin aprueba)──▶ aprobada_aplicada
--        └─(líder rechaza)─▶ rechazada_lider     └─(admin rechaza)─▶ rechazada_admin
-- ============================================================

CREATE TABLE solicitudes_cambio (
  id                   INT            PRIMARY KEY AUTO_INCREMENT,
  periodo_id           INT            NOT NULL,
  variable_id          INT            NOT NULL,
  area_id              INT            NULL     COMMENT 'Área de la variable al crear la solicitud',
  usuario_id           INT            NOT NULL COMMENT 'Encargado que envía la solicitud',
  valor_anterior       DECIMAL(15,4)  NOT NULL,
  valor_propuesto      DECIMAL(15,4)  NOT NULL,
  justificacion        TEXT           NOT NULL,
  documento_url        VARCHAR(500)   NULL     COMMENT 'Obsoleto: ver solicitud_adjuntos',
  documento_nombre     VARCHAR(255)   NULL     COMMENT 'Obsoleto: ver solicitud_adjuntos',
  estado               ENUM('pendiente_lider','rechazada_lider','pendiente_admin',
                            'aprobada_aplicada','rechazada_admin')
                       NOT NULL DEFAULT 'pendiente_lider',
  -- Etapa 1: revisión del líder
  lider_id             INT            NULL     COMMENT 'Líder que revisó',
  observacion_lider    TEXT           NULL,
  fecha_revision_lider TIMESTAMP      NULL,
  -- Etapa 2: aprobación final del administrador
  aprobado_por         INT            NULL     COMMENT 'Admin que resolvió',
  observacion_admin    TEXT           NULL,
  fecha_envio          TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
  fecha_resolucion     TIMESTAMP      NULL,
  aplicada_en          TIMESTAMP      NULL     COMMENT 'Fecha en que se aplicó el valor (una sola vez)',
  permite_subsanar     BOOLEAN        NOT NULL DEFAULT TRUE COMMENT 'Si el rechazo del administrador admite corrección y reenvío',
  subsanaciones        INT            NOT NULL DEFAULT 0    COMMENT 'Veces que la solicitud fue corregida y reenviada',
  FOREIGN KEY (periodo_id)   REFERENCES periodos_seguimiento(id) ON DELETE CASCADE,
  FOREIGN KEY (variable_id)  REFERENCES variables(id),
  FOREIGN KEY (usuario_id)   REFERENCES usuarios(id),
  FOREIGN KEY (aprobado_por) REFERENCES usuarios(id) ON DELETE SET NULL,
  CONSTRAINT fk_sol_area  FOREIGN KEY (area_id)  REFERENCES areas_estrategicas(id) ON DELETE SET NULL,
  CONSTRAINT fk_sol_lider FOREIGN KEY (lider_id) REFERENCES usuarios(id)           ON DELETE SET NULL,
  INDEX idx_sol_periodo  (periodo_id),
  INDEX idx_sol_variable (variable_id),
  INDEX idx_sol_usuario  (usuario_id),
  INDEX idx_sol_estado   (estado),
  INDEX idx_sol_area     (area_id)
) ENGINE=InnoDB;

-- Documentos soporte (uno o varios por solicitud)
CREATE TABLE solicitud_adjuntos (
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
) ENGINE=InnoDB;

-- Auditoría: una fila por cada acción sobre la solicitud
CREATE TABLE solicitud_historial (
  id              INT          PRIMARY KEY AUTO_INCREMENT,
  solicitud_id    INT          NOT NULL,
  accion          VARCHAR(40)  NOT NULL COMMENT 'creada, aprobada_lider, rechazada_lider, aprobada_admin, rechazada_admin, subsanada, desistida',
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
) ENGINE=InnoDB;

-- Informes finales: los carga el administrador y los consultan todos los usuarios
CREATE TABLE informes_finales (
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

-- Notificaciones y avisos (aplicativo + correo SMTP)
CREATE TABLE notificaciones (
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
CREATE TABLE notificacion_usuario (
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

-- ============================================================
-- 6. VISTA: avance consolidado por área
-- ============================================================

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
  JOIN indicadores             i ON i.objetivo_especifico_id = oe.id
WHERE ae.activo = TRUE AND i.activo = TRUE
GROUP BY ae.id, ae.plan_id, ae.codigo, ae.nombre;

-- ============================================================
-- 7. DATOS DE EJEMPLO (SEED)
--    Hash bcrypt (cost=10) de "Admin123!"
-- ============================================================

INSERT INTO usuarios (id, nombre, email, password_hash, rol) VALUES
  (1, 'Administrador Sistema',     'admin@universidad.edu',
   '$2a$10$dMVKXkZFPDbXjW5RSl7P1OJhwwg7Ohw5GEA9lWpDpQghJK3V4DXp6', 'admin'),
  (2, 'María López',               'm.lopez@universidad.edu',
   '$2a$10$dMVKXkZFPDbXjW5RSl7P1OJhwwg7Ohw5GEA9lWpDpQghJK3V4DXp6', 'consultor'),
  (3, 'Carlos Ramírez',            'c.ramirez@universidad.edu',
   '$2a$10$dMVKXkZFPDbXjW5RSl7P1OJhwwg7Ohw5GEA9lWpDpQghJK3V4DXp6', 'admin'),
  (4, 'Ana Docencia',              'a.docencia@universidad.edu',
   '$2a$10$dMVKXkZFPDbXjW5RSl7P1OJhwwg7Ohw5GEA9lWpDpQghJK3V4DXp6', 'area_estrategica'),
  (5, 'Luis Investigación',        'l.investigacion@universidad.edu',
   '$2a$10$dMVKXkZFPDbXjW5RSl7P1OJhwwg7Ohw5GEA9lWpDpQghJK3V4DXp6', 'area_estrategica'),
  (6, 'Pedro Líder Docencia',      'p.lider.docencia@universidad.edu',
   '$2a$10$dMVKXkZFPDbXjW5RSl7P1OJhwwg7Ohw5GEA9lWpDpQghJK3V4DXp6', 'lider_area'),
  (7, 'Sofía Líder Investigación', 's.lider.investigacion@universidad.edu',
   '$2a$10$dMVKXkZFPDbXjW5RSl7P1OJhwwg7Ohw5GEA9lWpDpQghJK3V4DXp6', 'lider_area');

INSERT INTO planes (id, nombre, descripcion, anio_inicio, anio_fin, vigente, created_by) VALUES
  (1, 'Plan de Desarrollo Institucional 2022-2026',
   'Plan estratégico de la institución para el período 2022-2026, orientado al fortalecimiento de la docencia, investigación, extensión, gestión y bienestar universitario.',
   2022, 2026, TRUE, 1);

INSERT INTO areas_estrategicas (id, plan_id, codigo, nombre, descripcion, orden) VALUES
  (1, 1, 'AE1', 'Docencia de Calidad',             'Fortalecimiento de los procesos de enseñanza-aprendizaje', 1),
  (2, 1, 'AE2', 'Investigación e Innovación',      'Fomento de la investigación científica y tecnológica',     2),
  (3, 1, 'AE3', 'Extensión Universitaria',         'Proyección social e impacto en la comunidad',              3),
  (4, 1, 'AE4', 'Gestión y Gobierno Universitario','Modernización y fortalecimiento institucional',            4),
  (5, 1, 'AE5', 'Bienestar Universitario',         'Permanencia y bienestar de la comunidad universitaria',    5);

INSERT INTO objetivos_generales (id, area_id, codigo, nombre, orden) VALUES
  (1, 1, 'AE1-OG1', 'Formación integral y de calidad académica',     1),
  (2, 1, 'AE1-OG2', 'Internacionalización académica',                2),
  (3, 2, 'AE2-OG1', 'Producción y difusión científica',              1),
  (4, 3, 'AE3-OG1', 'Proyección social e impacto comunitario',       1),
  (5, 4, 'AE4-OG1', 'Fortalecimiento y modernización institucional', 1),
  (6, 5, 'AE5-OG1', 'Permanencia y bienestar estudiantil',           1);

INSERT INTO objetivos_especificos (id, objetivo_general_id, codigo, nombre, orden) VALUES
  (1, 1, 'AE1-OG1-OE1', 'Actualización y flexibilización curricular', 1),
  (2, 1, 'AE1-OG1-OE2', 'Cualificación del cuerpo docente',           2),
  (3, 2, 'AE1-OG2-OE1', 'Movilidad académica internacional',          1),
  (4, 3, 'AE2-OG1-OE1', 'Investigación formativa y científica',       1),
  (5, 4, 'AE3-OG1-OE1', 'Proyectos de impacto comunitario',           1),
  (6, 5, 'AE4-OG1-OE1', 'Acreditación de programas académicos',       1),
  (7, 6, 'AE5-OG1-OE1', 'Reducción de deserción estudiantil',         1),
  (8, 6, 'AE5-OG1-OE2', 'Programas de apoyo socioeconómico',          2);

-- (Las metas ya no se usan: los indicadores cuelgan directamente del objetivo específico)

INSERT INTO indicadores (id, objetivo_especifico_id, nombre, formula, unidad_medida, linea_base, valor_meta, valor_actual, porcentaje_cumplimiento, periodo_calculo) VALUES
  (1, 1, 'Porcentaje de programas con malla renovada',  '(Prog_Renovados / Total_Programas) * 100',         '%',             40,  100,  80,   80.00, 'anual'),
  (2, 2, 'Porcentaje de docentes con título doctoral',  '(Docentes_PhD / Total_Docentes) * 100',            '%',             30,   50,  40,   50.00, 'anual'),
  (3, 2, 'Tasa de graduación oportuna',                 '(Graduados_Oportunos / Total_Matriculados) * 100', '%',             58,   85,  65.8, 46.15, 'anual'),
  (4, 3, 'Movilidad estudiantil saliente (%)',          '(Est_Movilidad / Total_Matriculados) * 100',       '%',              4,   12,  8.1,  51.25, 'anual'),
  (5, 4, 'Publicaciones en revistas indexadas',         'Pub_Scopus + Pub_WoS',                             'Publicaciones', 20,   50,  39,   63.33, 'anual'),
  (6, 5, 'Proyectos de extensión activos',              'Proyectos_Activos',                                'Proyectos',      8,   20,  15,   58.33, 'semestral'),
  (7, 6, 'Porcentaje de programas acreditados',         '(Prog_Acreditados / Total_Programas_2) * 100',     '%',             45,   80,  70,   71.43, 'anual'),
  (8, 7, 'Tasa de deserción académica',                 '(Desertores / Total_Matriculados_2) * 100',        '%',             22,   10,  18.8, 26.67, 'semestral'),
  (9, 8, 'Estudiantes con apoyo socioeconómico',        'Est_Con_Apoyo',                                    'Estudiantes',  120,  300, 240,   66.67, 'semestral');

-- Variables del plan 1 con su área responsable
INSERT INTO variables (id, plan_id, area_id, nombre, descripcion, valor_actual, unidad) VALUES
  ( 1, 1, 1, 'Prog_Renovados',       'Programas con malla curricular renovada',  16, 'programas'),
  ( 2, 1, 1, 'Total_Programas',      'Total de programas académicos activos',    20, 'programas'),
  ( 3, 1, 1, 'Total_Programas_2',    'Total de programas académicos (acred.)',   20, 'programas'),
  ( 4, 1, 1, 'Docentes_PhD',         'Docentes con título de doctorado',         48, 'docentes'),
  ( 5, 1, 1, 'Total_Docentes',       'Total de docentes activos',               120, 'docentes'),
  ( 6, 1, 1, 'Graduados_Oportunos',  'Graduados en tiempo reglamentario',       342, 'estudiantes'),
  ( 7, 1, 1, 'Total_Matriculados',   'Total de matriculados en el período',     520, 'estudiantes'),
  ( 8, 1, 1, 'Total_Matriculados_2', 'Total de matriculados (deserción)',       520, 'estudiantes'),
  ( 9, 1, 1, 'Est_Movilidad',        'Estudiantes en movilidad saliente',        42, 'estudiantes'),
  (10, 1, 2, 'Pub_Scopus',           'Publicaciones en Scopus',                  28, 'artículos'),
  (11, 1, 2, 'Pub_WoS',              'Publicaciones en Web of Science',          11, 'artículos'),
  (12, 1, 3, 'Proyectos_Activos',    'Proyectos de extensión en ejecución',      15, 'proyectos'),
  (13, 1, 4, 'Prog_Acreditados',     'Programas con acreditación vigente',       14, 'programas'),
  (14, 1, 5, 'Desertores',           'Estudiantes que abandonaron el semestre',  98, 'estudiantes'),
  (15, 1, 5, 'Est_Con_Apoyo',        'Estudiantes activos con apoyo asignado',  240, 'estudiantes');

INSERT INTO variable_historico (variable_id, valor, periodo, usuario_id, observacion) VALUES
  (1, 10, '2022',   1, 'Línea base inicial'),
  (1, 12, '2023',   1, 'Avance primer año'),
  (1, 14, '2024',   1, 'Avance segundo año'),
  (1, 16, '2025-I', 1, 'Semestre actual'),
  (3, 35, '2022',   1, 'Línea base'),
  (3, 40, '2023',   1, 'Incorporación nuevos doctores'),
  (3, 44, '2024',   1, 'Becas de doctorado activas'),
  (3, 48, '2025-I', 1, 'Período actual');

-- Encargados y líderes de las áreas de ejemplo.
-- Las áreas AE3, AE4 y AE5 quedan sin responsables: asígnelos desde "Usuarios".
INSERT INTO usuario_area (usuario_id, area_id, rol_area) VALUES
  (4, 1, 'encargado'),   -- Ana Docencia          → AE1
  (5, 2, 'encargado'),   -- Luis Investigación    → AE2
  (6, 1, 'lider'),       -- Pedro Líder Docencia  → AE1
  (7, 2, 'lider');       -- Sofía Líder Invest.   → AE2

-- Períodos de seguimiento de ejemplo (fechas relativas al año en curso)
INSERT INTO periodos_seguimiento (plan_id, nombre, fecha_inicio, fecha_cierre, estado, creado_por) VALUES
  (1, 'Seguimiento I-2025',
   DATE_FORMAT(CURDATE(), '%Y-01-15'), DATE_FORMAT(CURDATE(), '%Y-02-05'), 'cerrado',    1),
  (1, 'Seguimiento II-2025',
   DATE_FORMAT(CURDATE(), '%Y-07-01'), DATE_FORMAT(CURDATE(), '%Y-07-21'), 'programado', 1);

-- ============================================================
-- FIN DEL SCRIPT
-- ============================================================
