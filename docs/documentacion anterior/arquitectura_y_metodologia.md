# SIGEPU — Sistema de Gestión del Plan de Desarrollo Universitario
## Documento de Arquitectura y Metodología

**Versión:** 2.0
**Fecha:** Noviembre 2026
**Clasificación:** Documentación Técnica Interna

---

## Tabla de Contenidos

1. [Descripción General del Sistema](#1-descripción-general-del-sistema)
2. [Arquitectura del Sistema](#2-arquitectura-del-sistema)
3. [Stack Tecnológico](#3-stack-tecnológico)
4. [Estructura de Carpetas](#4-estructura-de-carpetas)
5. [Modelo de Datos](#5-modelo-de-datos)
6. [Capa de Backend](#6-capa-de-backend)
7. [Capa de Frontend](#7-capa-de-frontend)
8. [Seguridad y Autenticación](#8-seguridad-y-autenticación)
9. [Motor de Fórmulas](#9-motor-de-fórmulas)
10. [Flujo de Aprobación de Solicitudes de Cambio](#10-flujo-de-aprobación-de-solicitudes-de-cambio)
11. [API REST — Referencia de Endpoints](#11-api-rest--referencia-de-endpoints)
12. [Base de Datos: Instalación y Migraciones](#12-base-de-datos-instalación-y-migraciones)
13. [Metodología de Desarrollo](#13-metodología-de-desarrollo)
14. [Decisiones de Diseño](#14-decisiones-de-diseño)
15. [Historial de Versiones](#15-historial-de-versiones)

---

## 1. Descripción General del Sistema

**SIGEPU** es una aplicación web orientada a la gestión y seguimiento del Plan de Desarrollo Institucional de una universidad. Permite a los equipos directivos y de planificación:

- Crear y gestionar Planes de Desarrollo con períodos definidos.
- Organizar la estructura jerárquica del plan: Áreas Estratégicas → Objetivos Generales → Objetivos Específicos → Metas → Indicadores.
- Definir indicadores con **fórmulas matemáticas** que se evalúan automáticamente a partir de variables configurables.
- Monitorear el cumplimiento mediante un **tablero de control** con gráficas y semáforos (verde / amarillo / rojo).
- Exportar reportes en **PDF** y **Excel**.
- Gestionar usuarios con cuatro roles: Administrador, Consultor, Encargado de área y Líder de área.
- Abrir **períodos de seguimiento** durante los cuales las áreas reportan cambios en sus variables.
- Tramitar **solicitudes de modificación de variables** con un flujo de aprobación jerárquico (Encargado → Líder → Administrador) y documentos de soporte adjuntos.
- Mantener un **historial de auditoría** de cambios en variables, cálculos de indicadores y de cada acción sobre las solicitudes.

---

## 2. Arquitectura del Sistema

El sistema sigue una arquitectura de **tres capas clásica** (presentación – lógica de negocio – datos), implementada como aplicación web con separación completa entre frontend y backend.

```
┌─────────────────────────────────────────────────────┐
│                 NAVEGADOR WEB                       │
│                                                     │
│   ┌─────────────────────────────────────────────┐  │
│   │  React 18 + Vite  (http://localhost:5173)   │  │
│   │  Tailwind CSS · Chart.js · React Router     │  │
│   └───────────────────┬─────────────────────────┘  │
│                       │  HTTP/JSON (Axios)          │
│                       │  Authorization: Bearer JWT  │
└───────────────────────┼─────────────────────────────┘
                        │
        ┌───────────────▼──────────────────┐
        │   Vite Dev Proxy  /api → :4000   │  (solo desarrollo)
        └───────────────┬──────────────────┘
                        │
┌───────────────────────▼─────────────────────────────┐
│                 SERVIDOR BACKEND                     │
│         Node.js + Express  (http://localhost:4000)   │
│                                                     │
│  ┌────────────┐  ┌────────────┐  ┌──────────────┐  │
│  │  Rutas     │  │Controllers │  │  Middleware  │  │
│  │  /api/*    │→ │  Lógica   │  │  JWT · Roles │  │
│  └────────────┘  └─────┬──────┘  └──────────────┘  │
│                        │                            │
│             ┌──────────▼───────────┐               │
│             │  formulaEngine.js    │               │
│             │  (mathjs evaluation) │               │
│             └──────────┬───────────┘               │
└────────────────────────┼────────────────────────────┘
                         │
┌────────────────────────▼────────────────────────────┐
│                  BASE DE DATOS                       │
│              MySQL 8.0  ·  sigepu                   │
│          Pool de 10 conexiones (mysql2)              │
└─────────────────────────────────────────────────────┘
```

### Flujo de una solicitud típica

```
1. El usuario interactúa con la interfaz React.
2. Axios envía la petición HTTP con el header Authorization: Bearer <JWT>.
3. Express recibe la petición en la ruta correspondiente.
4. El middleware verifyToken valida el JWT.
5. El middleware requireAdmin / requireRole verifica el rol (si aplica).
6. El controlador ejecuta la lógica de negocio y consulta MySQL.
7. La respuesta JSON regresa al frontend.
8. React actualiza el estado y renderiza la vista.
```

---

## 3. Stack Tecnológico

### Frontend

| Tecnología | Versión | Uso |
|---|---|---|
| React | 18.2 | Librería de UI con hooks y componentes funcionales |
| Vite | 5.2 | Build tool con HMR y proxy de API |
| React Router DOM | 6.22 | Enrutamiento del lado del cliente (SPA) |
| Tailwind CSS | 3.4 | Estilos utilitarios con tema personalizado |
| Axios | 1.6 | Cliente HTTP con interceptores JWT |
| Chart.js + react-chartjs-2 | 4.4 | Gráficas de barra, dona y línea |
| Lucide React | 0.359 | Iconografía SVG |
| React Hot Toast | 2.4 | Notificaciones toast |

### Backend

| Tecnología | Versión | Uso |
|---|---|---|
| Node.js | ≥ 18 | Entorno de ejecución |
| Express | 4.18 | Framework HTTP y router |
| mysql2 | 3.9 | Driver MySQL con pool y Promises |
| jsonwebtoken | 9.0 | Generación y verificación de JWT |
| bcryptjs | 2.4 | Hash de contraseñas (cost 10) |
| mathjs | 12.4 | Evaluación de fórmulas matemáticas |
| PDFKit | 0.14 | Generación de reportes en PDF |
| ExcelJS | 4.4 | Generación de reportes en Excel |
| multer | 2.0 | Manejo de carga de archivos |
| cors | 2.8 | Política de origen cruzado |
| dotenv | 16.4 | Variables de entorno |

### Base de Datos

| Tecnología | Versión | Detalle |
|---|---|---|
| MySQL | 8.0 | Motor relacional principal |
| Charset | utf8mb4_unicode_ci | Soporte completo Unicode |
| Pool | 10 conexiones | Gestionado por mysql2/promise |

---

## 4. Estructura de Carpetas

```
planes/
├── docs/                          ← Documentación del proyecto
│   ├── arquitectura_y_metodologia.md
│   ├── manual_usuario.md
│   └── guia_instalacion_servidor.md ← Despliegue en producción
├── base_de_datos/
│   └── sigepu_completo.sql        ← Script ÚNICO: estructura final + datos de ejemplo
├── database.sql                   ← Esquema v1.0 (histórico)
├── migration.sql                  ← Migración v1.1: plan vigente, variables por plan
├── migration_seguimiento.sql      ← Migración v2.0: seguimiento por áreas
├── migration_flujo_aprobacion.sql ← Migración v3.0: flujo Encargado → Líder → Admin
│
├── server/                        ← Backend Node.js
│   ├── index.js                  ← Punto de entrada; configura Express
│   ├── package.json
│   ├── .env                      ← Variables de entorno (no en Git)
│   │
│   ├── config/
│   │   └── db.js                 ← Pool de conexiones MySQL
│   │
│   ├── middleware/
│   │   ├── auth.js               ← Verifica JWT (401 si es inválido)
│   │   └── roles.js              ← requireAdmin, requireRole(...roles)
│   │
│   ├── routes/                   ← Definición de rutas Express
│   │   ├── auth.routes.js
│   │   ├── planes.routes.js
│   │   ├── areas.routes.js
│   │   ├── objetivos.routes.js
│   │   ├── metas.routes.js
│   │   ├── indicadores.routes.js
│   │   ├── variables.routes.js
│   │   ├── dashboard.routes.js
│   │   ├── reportes.routes.js
│   │   ├── usuarios.routes.js
│   │   ├── periodos.routes.js
│   │   └── solicitudes.routes.js
│   │
│   ├── controllers/              ← Lógica de negocio
│   │   ├── auth.controller.js
│   │   ├── planes.controller.js
│   │   ├── areas.controller.js
│   │   ├── objetivos.controller.js
│   │   ├── metas.controller.js
│   │   ├── indicadores.controller.js
│   │   ├── variables.controller.js
│   │   ├── dashboard.controller.js
│   │   ├── reportes.controller.js
│   │   ├── usuarios.controller.js    ← Usuarios y asignación de áreas
│   │   ├── periodos.controller.js    ← Períodos de seguimiento
│   │   └── solicitudes.controller.js ← Flujo de aprobación de solicitudes
│   │
│   ├── utils/
│   │   └── formulaEngine.js      ← Motor de evaluación de fórmulas
│   │
│   └── uploads/                  ← Documentos soporte de las solicitudes
│
└── client/                        ← Frontend React
    ├── package.json
    ├── vite.config.js             ← Proxy /api → :4000
    ├── tailwind.config.js
    │
    └── src/
        ├── main.jsx               ← Punto de entrada React
        ├── App.jsx                ← Definición de rutas y guards
        │
        ├── context/
        │   ├── AuthContext.jsx    ← Estado global de autenticación
        │   └── PlanContext.jsx    ← Plan activo seleccionado
        │
        ├── services/
        │   └── api.js             ← Instancia Axios + interceptores
        │
        ├── components/            ← Componentes reutilizables
        │   ├── Layout.jsx
        │   ├── Sidebar.jsx
        │   ├── TopBar.jsx
        │   ├── Modal.jsx
        │   ├── KpiCard.jsx
        │   └── ProgressBar.jsx
        │
        └── pages/                 ← Vistas principales
            ├── Login.jsx
            ├── Dashboard.jsx
            ├── Estructura.jsx
            ├── Planes.jsx
            ├── Indicadores.jsx
            ├── Metas.jsx
            ├── Variables.jsx
            ├── Reportes.jsx
            ├── Usuarios.jsx
            ├── Periodos.jsx
            └── Solicitudes.jsx
```

---

## 5. Modelo de Datos

### Jerarquía del Plan

El modelo central sigue una relación padre-hijo en cascada de cinco niveles:

```
planes
  └── areas_estrategicas      (plan_id → planes)
        └── objetivos_generales  (area_id → areas_estrategicas)
              └── objetivos_especificos  (objetivo_general_id)
                    └── metas            (objetivo_especifico_id)
                          └── indicadores  (meta_id → metas)
```

### Tablas Principales

#### `usuarios`
| Campo | Tipo | Descripción |
|---|---|---|
| id | INT PK | Identificador único |
| nombre | VARCHAR(255) | Nombre completo |
| email | VARCHAR(255) UNIQUE | Correo electrónico (usado como login) |
| password_hash | VARCHAR(255) | Hash bcrypt (cost 10) |
| rol | ENUM('admin','consultor','area_estrategica','lider_area') | Rol del usuario (ver §8) |
| activo | BOOLEAN | Estado de la cuenta |
| ultimo_acceso | TIMESTAMP | Fecha del último login |

#### `planes`
| Campo | Tipo | Descripción |
|---|---|---|
| id | INT PK | Identificador único |
| nombre | VARCHAR(500) | Nombre del plan |
| anio_inicio / anio_fin | INT | Período de vigencia |
| activo | BOOLEAN | Soft delete |
| vigente | BOOLEAN | Solo uno puede ser `true` a la vez |
| created_by | INT FK | Usuario que creó el plan |

#### `indicadores`
| Campo | Tipo | Descripción |
|---|---|---|
| id | INT PK | Identificador único |
| meta_id | INT FK | Meta a la que pertenece |
| nombre | VARCHAR(500) | Nombre descriptivo |
| formula | TEXT | Expresión matemática, ej.: `(V1 / V2) * 100` |
| valor_actual | DECIMAL(15,4) | Último valor calculado |
| porcentaje_cumplimiento | DECIMAL(7,2) | % respecto a la meta |
| linea_base | DECIMAL(15,4) | Valor de partida |
| valor_meta | DECIMAL(15,4) | Valor objetivo |
| periodo_calculo | VARCHAR(50) | anual / semestral / trimestral |

#### `variables`
| Campo | Tipo | Descripción |
|---|---|---|
| id | INT PK | Identificador único |
| plan_id | INT FK | Alcance del plan |
| nombre | VARCHAR(100) | Nombre usado en fórmulas (único por plan) |
| valor_actual | DECIMAL(15,4) | Valor numérico actual |
| unidad | VARCHAR(100) | Unidad de medida |
| area_id | INT FK NULL | Área estratégica responsable de reportarla |

> **Restricción clave:** `UNIQUE KEY (plan_id, nombre)` — no pueden existir dos variables con el mismo nombre dentro del mismo plan.

### Tablas de Seguimiento y Solicitudes

#### `periodos_seguimiento`
Ventanas de tiempo en las que las áreas pueden registrar solicitudes. Campos: `plan_id`, `nombre`, `fecha_inicio`, `fecha_cierre`, `estado` (`programado` / `activo` / `cerrado`).

#### `usuario_area`
Asigna encargados y líderes a las áreas estratégicas.

| Campo | Tipo | Descripción |
|---|---|---|
| usuario_id | INT FK | Usuario asignado |
| area_id | INT FK | Área estratégica |
| rol_area | ENUM('encargado','lider') | Cargo dentro del área |

> **Restricciones:** `UNIQUE (area_id, rol_area)` — cada área tiene un solo encargado y un solo líder. `UNIQUE (usuario_id, area_id)` — una persona no ocupa dos cargos en la misma área.

#### `solicitudes_cambio`
| Campo | Tipo | Descripción |
|---|---|---|
| periodo_id / variable_id | INT FK | Período y variable a modificar |
| area_id | INT FK | Área de la variable al momento de crear la solicitud |
| usuario_id | INT FK | Encargado que la registra |
| valor_anterior / valor_propuesto | DECIMAL(15,4) | Valor vigente al registrar y valor solicitado |
| justificacion | TEXT | Motivo del cambio |
| estado | ENUM | `pendiente_lider`, `rechazada_lider`, `pendiente_admin`, `aprobada_aplicada`, `rechazada_admin` |
| lider_id / observacion_lider / fecha_revision_lider | | Resultado de la revisión del líder |
| aprobado_por / observacion_admin / fecha_resolucion | | Resultado de la decisión del administrador |
| aplicada_en | TIMESTAMP | Momento en que se aplicó el valor (se fija una sola vez) |

#### `solicitud_adjuntos`
Uno o varios documentos soporte por solicitud: `archivo_url` (nombre en `server/uploads`), `nombre_original`, `mime_type`, `tamano_bytes`, `subido_por`.

#### `solicitud_historial`
Una fila por cada acción sobre la solicitud: `accion` (`creada`, `aprobada_lider`, `rechazada_lider`, `aprobada_admin`, `rechazada_admin`), `estado_anterior`, `estado_nuevo`, `usuario_id`, `rol_usuario`, `observacion`, `detalle` (JSON con valores y nombres de adjuntos), `created_at`.

#### Tablas de Auditoría

**`variable_historico`** — registra cada cambio de valor de una variable:
- `variable_id`, `valor`, `periodo`, `usuario_id`, `observacion`, `created_at`

**`indicador_historico`** — captura el estado de un indicador al momento del cálculo:
- `indicador_id`, `valor_calculado`, `porcentaje_cumplimiento`, `periodo`, `snapshot_variables` (JSON), `created_at`

---

## 6. Capa de Backend

### Organización Express

```
index.js
├── Middlewares globales: cors, json, urlencoded
├── Rutas estáticas: /uploads
└── Montaje de rutas: /api/auth, /api/planes, /api/indicadores, ...
```

### Patrón Routes → Controllers

Cada módulo de negocio sigue el mismo patrón:

```
routes/indicadores.routes.js
  → GET  /api/indicadores              → indicadores.controller.getAll
  → POST /api/indicadores              → indicadores.controller.create
  → GET  /api/indicadores/:id          → indicadores.controller.getById
  → PUT  /api/indicadores/:id          → indicadores.controller.update
  → DELETE /api/indicadores/:id        → indicadores.controller.remove
  → POST /api/indicadores/:id/recalcular → indicadores.controller.recalculate
  → GET  /api/indicadores/:id/historico  → indicadores.controller.getHistory
```

### Middleware de Seguridad

```javascript
// middleware/auth.js
verifyToken(req, res, next)
  → Lee header: "Authorization: Bearer <token>"
  → Verifica con jwt.verify(token, SECRET)
  → Si válido: req.user = { id, email, rol, nombre }
  → Si inválido/expirado: 401 Unauthorized

// middleware/roles.js
requireAdmin(req, res, next)
  → Verifica req.user.rol === 'admin'
  → Si no es admin: 403 Forbidden

requireRole(...roles)
  → Verifica que req.user.rol esté en la lista
  → Ej.: requireRole('lider_area') en la revisión del líder
```

> Las reglas por **área** (un encargado solo registra en su área, un líder solo revisa su área) no dependen del token: se consultan en `usuario_area` en cada petición, por lo que un cambio de asignación aplica de inmediato.

### Pool de Base de Datos

```javascript
// config/db.js
mysql.createPool({
  host, user, password,
  database: 'sigepu',
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4'
})
```

---

## 7. Capa de Frontend

### Gestión de Estado Global

El frontend usa el **Context API** de React con dos proveedores:

**`AuthContext`**
- Almacena: `{ user }` y expone `isAdmin()`, `isAreaUser()` (encargado), `isLider()`, `isConsultor()`
- Funciones: `login(email, password)`, `logout()`
- Persiste el token en `localStorage`

**`PlanContext`**
- Almacena: `{ planes, activePlan }`
- Permite cambiar el plan activo sin recargar la página
- El `plan_id` activo se pasa a todas las consultas de datos

### Interceptores Axios (`services/api.js`)

```javascript
// Interceptor de request: agrega el JWT
config.headers.Authorization = `Bearer ${token}`

// Interceptor de response: maneja expiración
// Solo 401 (token inválido/expirado) cierra la sesión.
// Un 403 es falta de permisos sobre un recurso y se muestra como mensaje.
if (status === 401) {
  localStorage.removeItem('sigepu_token')
  window.location.href = '/login'
}
```

### Guards de Rutas

```jsx
// App.jsx
<PrivateRoute>      → requiere estar autenticado
<AdminRoute>        → requiere rol === 'admin'
<SeguimientoRoute>  → cualquier rol autenticado (el consultor en modo lectura)
```

Si el usuario no cumple el requisito, es redirigido a `/login`.

### Páginas Principales

| Página | Ruta | Descripción |
|---|---|---|
| Login | `/login` | Formulario de acceso |
| Dashboard | `/dashboard` | KPIs, gráficas, semáforos |
| Estructura | `/estructura` | Árbol jerárquico del plan |
| Planes | `/planes` | CRUD de planes (admin) |
| Indicadores | `/indicadores` | CRUD + recálculo de indicadores |
| Variables | `/variables` | Edición inline + actualización por lote |
| Metas | `/metas` | Gestión de metas |
| Reportes | `/reportes` | Exportar PDF / Excel |
| Usuarios | `/usuarios` | Gestión de usuarios (admin) |
| Periodos | `/periodos` | Períodos de seguimiento (admin) |
| Solicitudes | `/solicitudes` | Registro, revisión y aprobación de solicitudes de cambio |

---

## 8. Seguridad y Autenticación

### Flujo de Autenticación

```
1. POST /api/auth/login  { email, password }
2. Server: bcrypt.compare(password, hash) en DB
3. Si correcto: jwt.sign({ id, email, rol, nombre }, SECRET, { expiresIn: '24h' })
4. Client: almacena token en localStorage
5. Todas las peticiones: Authorization: Bearer <token>
6. Server: jwt.verify(token, SECRET) en middleware
7. Expiración a las 24h → auto-logout
```

### Roles

| Rol (valor en BD) | Nombre en pantalla | Responsabilidad |
|---|---|---|
| `admin` | Administrador | Permisos generales; aprobación final de solicitudes de todas las áreas |
| `consultor` | Consultor | Solo consulta información y estado de solicitudes |
| `area_estrategica` | Encargado de Área | Registra solicitudes de cambio de las variables de su área |
| `lider_area` | Líder de Área | Aprueba o rechaza las solicitudes de su área |

### Niveles de Acceso

| Operación | Admin | Consultor | Encargado | Líder |
|---|:---:|:---:|:---:|:---:|
| Ver dashboard, estructura, reportes | ✓ | ✓ | ✓ | ✓ |
| Ver indicadores, variables, metas | ✓ | ✓ | ✓ | ✓ |
| Crear / editar / eliminar registros | ✓ | ✗ | ✗ | ✗ |
| Activar plan | ✓ | ✗ | ✗ | ✗ |
| Gestionar usuarios y asignar áreas | ✓ | ✗ | ✗ | ✗ |
| Gestionar períodos | ✓ | ✗ | ✗ | ✗ |
| Recalcular indicadores / actualizar variables por lote | ✓ | ✗ | ✗ | ✗ |
| Ver solicitudes | Todas | Todas | Las de su área | Las de su área |
| Registrar solicitud de cambio | ✗ | ✗ | ✓ (su área) | ✗ |
| Aprobar / rechazar en etapa de líder | ✗ | ✗ | ✗ | ✓ (su área) |
| Aprobación final / rechazo (aplica el valor) | ✓ | ✗ | ✗ | ✗ |

### Consideraciones de Seguridad

- Contraseñas almacenadas solo como hash bcrypt (nunca en texto plano).
- El JWT no contiene información sensible más allá de rol e identificador.
- CORS restringido al origen del frontend (`http://localhost:5173`).
- Las rutas de administración aplican doble validación: token + rol.
- Los documentos soporte se descargan por `GET /api/solicitudes/:id/adjuntos/:adjuntoId`, que verifica que el usuario pueda ver la solicitud. Los archivos se guardan con nombre aleatorio. *Pendiente:* `server/index.js` aún publica `/uploads` como estático; se recomienda retirarlo para que el único acceso sea la ruta autenticada.
- El rol viaja en el JWT: si el administrador cambia el rol de un usuario, este debe volver a iniciar sesión para que aplique.

---

## 9. Motor de Fórmulas

El archivo `server/utils/formulaEngine.js` encapsula la lógica de evaluación de indicadores usando la librería **mathjs**.

### Funciones Principales

```javascript
// Evalúa una fórmula con un mapa de variables
evaluateFormula(formula, variables)
// Ejemplo: evaluateFormula("(Graduados / Total) * 100", { Graduados: 50, Total: 60 })
// Resultado: 83.33

// Calcula el porcentaje de cumplimiento
calculateCompliance(valorActual, valorMeta, lineaBase)
// Fórmula: (actual - baseline) / (target - baseline) * 100

// Determina el estado semáforo del indicador
getStatus(porcentajeCumplimiento)
// ≥ 90% → 'en_meta'   (Verde)
// 50-89% → 'en_progreso' (Amarillo)
// < 50%  → 'en_riesgo'  (Rojo)

// Valida que una fórmula es parseble antes de guardar
validateFormula(formula, nombresDeVariables)
// Retorna: { valid: true/false, error: string }
```

### Ciclo de Vida de un Indicador

```
1. Admin crea indicador con fórmula: "(V1 / V2) * 100"
2. Sistema valida la fórmula con validateFormula()
3. Admin actualiza variables: V1=50, V2=60
4. Sistema guarda cambio en variable_historico
5. Admin (o sistema) solicita recálculo: POST /api/indicadores/:id/recalcular
6. formulaEngine.evaluateFormula("(V1/V2)*100", {V1:50,V2:60}) → 83.33
7. formulaEngine.calculateCompliance(83.33, 100, 0) → 83.33%
8. formulaEngine.getStatus(83.33) → 'en_progreso'
9. Sistema actualiza indicador y guarda snapshot en indicador_historico
```

---

## 10. Flujo de Aprobación de Solicitudes de Cambio

Ninguna variable reportada por un área cambia de valor hasta que la solicitud supera las dos etapas de aprobación.

```
 Encargado registra ──▶ pendiente_lider ──(líder aprueba)──▶ pendiente_admin ──(admin aprueba)──▶ aprobada_aplicada
                              │                                    │                              (variable actualizada
                              └─(líder rechaza)─▶ rechazada_lider  └─(admin rechaza)─▶ rechazada_admin  + indicadores recalculados)
```

### Etapas

| Etapa | Quién | Validaciones del servidor |
|---|---|---|
| **Registro** | Encargado del área | Período activo y dentro de fechas · la variable pertenece al plan y tiene área · el usuario es el encargado de esa área · el área tiene un líder activo · no hay otra solicitud en trámite para la misma variable y período · al menos un documento soporte (máx. 10, 10 MB c/u) |
| **Revisión del líder** | Líder del área | La solicitud está en `pendiente_lider` · el usuario es líder del área de la solicitud · observación obligatoria al rechazar |
| **Aprobación final** | Administrador | La solicitud está en `pendiente_admin` y no se ha aplicado · la variable sigue activa · observación obligatoria al rechazar |

Al aprobar, el administrador dispara en **una sola transacción**: cierre de la solicitud, actualización de `variables.valor_actual`, registro en `variable_historico`, recálculo de todos los indicadores del plan (con snapshot en `indicador_historico`) y registro en `solicitud_historial`.

### Garantías

- **Aplicación única:** la fila de la solicitud se bloquea (`SELECT … FOR UPDATE`) y el cierre es condicional (`WHERE estado = 'pendiente_admin' AND aplicada_en IS NULL`). Dos aprobaciones simultáneas producen una aplicación y un error 409.
- **Rechazo sin efectos:** los estados `rechazada_lider` y `rechazada_admin` son finales y nunca modifican la variable.
- **Visibilidad:** el líder solo ve las solicitudes de las áreas que lidera; para cualquier otra recibe 404, sin revelar que existe.
- **Adjuntos consistentes:** si el registro falla, los archivos ya subidos se eliminan del disco.
- **Trazabilidad:** `solicitud_historial` guarda usuario, rol, fecha, observación y detalle de cada acción. En la aprobación final se guarda además el valor real que tenía la variable justo antes de aplicarse (puede diferir del registrado al crear la solicitud si el administrador lo editó entretanto).

---

## 11. API REST — Referencia de Endpoints

Todos los endpoints requieren header `Authorization: Bearer <JWT>` salvo `POST /api/auth/login`.

### Autenticación
| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| POST | `/api/auth/login` | No | Iniciar sesión |
| POST | `/api/auth/register` | Admin | Registrar usuario |
| GET | `/api/auth/me` | Sí | Perfil del usuario actual |
| PUT | `/api/auth/change-password` | Sí | Cambiar contraseña |

### Planes
| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/api/planes` | Sí | Listar todos los planes activos |
| POST | `/api/planes` | Admin | Crear nuevo plan |
| PUT | `/api/planes/:id` | Admin | Actualizar plan |
| DELETE | `/api/planes/:id` | Admin | Desactivar plan (soft delete) |
| PUT | `/api/planes/:id/activar` | Admin | Marcar plan como vigente |
| GET | `/api/planes/:id/estructura` | Sí | Árbol completo del plan |

### Indicadores
| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/api/indicadores` | Sí | Listar indicadores (filtro: plan_id, meta_id) |
| POST | `/api/indicadores` | Admin | Crear indicador |
| GET | `/api/indicadores/:id` | Sí | Detalle + variables disponibles |
| PUT | `/api/indicadores/:id` | Admin | Actualizar indicador |
| DELETE | `/api/indicadores/:id` | Admin | Desactivar indicador |
| POST | `/api/indicadores/:id/recalcular` | Admin | Recalcular con fórmula |
| GET | `/api/indicadores/:id/historico` | Sí | Historial de cálculos |

### Variables
| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/api/variables` | Sí | Listar variables (requerido: plan_id) |
| POST | `/api/variables` | Admin | Crear variable |
| PUT | `/api/variables/:id` | Admin | Actualizar valor |
| DELETE | `/api/variables/:id` | Admin | Desactivar variable |
| POST | `/api/variables/actualizar-lote` | Admin | Actualización masiva + recálculo |
| GET | `/api/variables/historico/:id` | Sí | Historial de cambios |

### Dashboard y Reportes
| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/api/dashboard/:plan_id` | Sí | KPIs, gráficas, top/riesgo |
| GET | `/api/reportes/pdf/:plan_id` | Sí | Exportar reporte PDF |
| GET | `/api/reportes/excel/:plan_id` | Sí | Exportar reporte Excel |

### Otros módulos
| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET/POST | `/api/areas` | Admin/Sí | Áreas estratégicas |
| GET/POST | `/api/objetivos` | Admin/Sí | Objetivos generales y específicos |
| GET/POST | `/api/metas` | Admin/Sí | Metas |
| GET/POST | `/api/usuarios` | Admin | Gestión de usuarios |
| GET | `/api/usuarios/mis-areas` | Sí | Áreas asignadas al usuario actual (con `rol_area`) |
| GET | `/api/periodos` | Sí | Períodos de seguimiento (gestión: Admin) |

### Solicitudes de cambio
| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/api/solicitudes` | Todos | Listar según visibilidad del rol (filtros: `plan_id`, `periodo_id`, `estado`, `area_id`) |
| GET | `/api/solicitudes/:id` | Todos | Detalle con `adjuntos` e `historial` |
| GET | `/api/solicitudes/:id/adjuntos/:adjuntoId` | Todos | Descargar documento soporte |
| POST | `/api/solicitudes` | Encargado | Registrar (multipart: `periodo_id`, `variable_id`, `valor_propuesto`, `justificacion`, `documentos[]`) |
| PUT | `/api/solicitudes/:id/lider/aprobar` | Líder | Aprobar y enviar al administrador (`observacion` opcional) |
| PUT | `/api/solicitudes/:id/lider/rechazar` | Líder | Rechazar (`observacion` requerida) |
| PUT | `/api/solicitudes/:id/aprobar` | Admin | Aprobación final y aplicación del valor |
| PUT | `/api/solicitudes/:id/rechazar` | Admin | Rechazo final (`observacion` requerida) |

**Códigos de respuesta:** `400` datos inválidos o archivo no permitido · `401` token inválido · `403` rol sin permiso · `404` no existe o no es visible para el usuario · `409` la solicitud no está en el estado requerido, ya fue aplicada, ya hay otra en trámite o el área no tiene líder.

---

## 12. Base de Datos: Instalación y Migraciones

### Instalación nueva

El archivo `base_de_datos/sigepu_completo.sql` contiene la estructura final completa y los datos de ejemplo. Basta con:

```bash
mysql -u root -p --default-character-set=utf8mb4 < base_de_datos/sigepu_completo.sql
```

> Use siempre `--default-character-set=utf8mb4` (o un cliente configurado en UTF-8). Si el cliente usa otra codificación (p. ej. cp850 en la consola de Windows) los acentos se guardan dañados (`Investigaci├│n`).

El script **no borra nada**: si la base ya tiene tablas, se detiene en el primer `CREATE TABLE`.

### Actualizar una instalación existente

Ejecute, en orden, solo las migraciones que falten:

| Versión | Archivo | Cambios |
|---|---|---|
| 1.0 | `database.sql` | Esquema base |
| 1.1 | `migration.sql` | `planes.vigente`; variables con alcance de plan |
| 2.0 | `migration_seguimiento.sql` | Rol encargado, períodos, `usuario_area`, solicitudes |
| 3.0 | `migration_flujo_aprobacion.sql` | Rol líder, flujo de dos etapas, adjuntos múltiples, historial |

### Despliegue en producción

La preparación del servidor (MySQL, Node.js, PM2, Nginx, HTTPS, firewall y respaldos) se describe en [guia_instalacion_servidor.md](guia_instalacion_servidor.md).

### Respaldo con datos reales

```bash
mysqldump -u root -p --default-character-set=utf8mb4 --routines sigepu > respaldo_sigepu.sql
```

---

## 13. Metodología de Desarrollo

### Enfoque General

El proyecto fue desarrollado siguiendo principios de **desarrollo incremental**, comenzando por la base de datos y el backend, para luego construir el frontend sobre una API estable.

### Separación de Responsabilidades

- **Backend**: responsable de la integridad de datos, lógica de negocio, cálculos y seguridad.
- **Frontend**: responsable únicamente de la presentación y la interacción del usuario. No realiza cálculos de negocio.
- **Base de datos**: centraliza la persistencia con restricciones de integridad referencial.

### Principios Aplicados

**Convenciones de nombres**
- Base de datos: `snake_case` en español (ej.: `areas_estrategicas`, `porcentaje_cumplimiento`)
- JavaScript: `camelCase` en inglés para variables y funciones
- Componentes React: `PascalCase`

**Soft Delete**
Las entidades no se eliminan físicamente. Se usa el campo `activo = false` (o `vigente = false` para planes) para preservar el historial.

**Un plan vigente a la vez**
La activación de un plan desactiva automáticamente todos los demás, garantizando un único punto de referencia activo en el sistema.

**Auditoría obligatoria**
Todo cambio en variables e indicadores genera un registro histórico con timestamp, usuario y valores anteriores/nuevos. Cada acción sobre una solicitud de cambio queda en `solicitud_historial`.

**Máquina de estados en el servidor**
Las transiciones de las solicitudes se validan en el backend dentro de transacciones; el frontend solo muestra los botones que corresponden al rol y al estado.

**Validación en doble capa**
Los datos se validan tanto en el frontend (UX inmediata) como en el backend (integridad garantizada), nunca solo en uno.

---

## 14. Decisiones de Diseño

### ¿Por qué React + Vite sobre un framework completo (Next.js)?

El sistema es una **aplicación de intranet** con usuarios autenticados. No requiere SSR (Server-Side Rendering) ni SEO público. React + Vite ofrece una experiencia de desarrollo más rápida y un bundle más pequeño para este caso de uso.

### ¿Por qué JWT en localStorage?

Para una aplicación de intranet con sesiones de 24h, localStorage simplifica la implementación. En un contexto de mayor exposición pública se recomienda migrar a cookies HttpOnly.

### ¿Por qué mathjs para las fórmulas?

mathjs provee evaluación segura de expresiones matemáticas con soporte de scope de variables, lo que permite a los administradores definir fórmulas complejas sin necesidad de código personalizado.

### ¿Por qué variables con alcance de plan?

Las variables son recursos compartidos dentro del plan para evitar duplicación. Un cambio en una variable puede afectar múltiples indicadores, y el sistema recalcula todos automáticamente.

### ¿Por qué un flujo de dos etapas en lugar de aprobación directa?

Separa responsabilidades: el líder valida la pertinencia técnica dentro de su área y el administrador garantiza la consistencia global del plan. El rol `area_estrategica` se conservó como "Encargado" para no romper datos existentes.

### ¿Por qué `area_id` se guarda en la solicitud?

Si una variable se reasigna a otra área después de creada la solicitud, la solicitud sigue en la bandeja del líder que debía revisarla y el historial refleja el área original.

### ¿Por qué PDFKit y ExcelJS en el backend?

La generación de archivos en el servidor garantiza consistencia del formato independientemente del navegador del cliente, y permite incrustar datos sensibles sin exponerlos al frontend.

---

## 15. Historial de Versiones

| Versión | Fecha | Cambios |
|---|---|---|
| 1.0 | Febrero 2026 | Versión inicial: estructura del plan, indicadores, variables, reportes, roles admin/consultor |
| 2.0 | Noviembre 2026 | Roles Encargado y Líder de área; flujo jerárquico de solicitudes de cambio; adjuntos múltiples; historial de solicitudes; script único de base de datos |

---

*Fin del documento de arquitectura y metodología.*
