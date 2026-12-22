# SIGEPU — Sistema de Gestión del Plan de Desarrollo Universitario
## Documento 4. Manual Técnico del Sistema

| Campo | Valor |
|---|---|
| Institución | Universidad de Cartagena |
| Dirigido a | Personal técnico, administradores de infraestructura y desarrolladores |
| Versión del documento | 1.0 |
| Fecha | Diciembre de 2026 |
| Documentos relacionados | `docs/guia_instalacion_servidor.md` (despliegue en producción, se conserva) · `docs/arquitectura_y_metodologia.md` (documento previo, se conserva) · 03_Reglas_de_Negocio_y_Validaciones.md |

---

## Índice

1. [Introducción](#1-introducción)
2. [Arquitectura general](#2-arquitectura-general)
3. [Tecnologías, frameworks y librerías](#3-tecnologías-frameworks-y-librerías)
4. [Estructura de directorios y archivos](#4-estructura-de-directorios-y-archivos)
5. [Backend](#5-backend)
6. [Frontend](#6-frontend)
7. [Modelo de datos](#7-modelo-de-datos)
8. [Endpoints de la API REST](#8-endpoints-de-la-api-rest)
9. [Procesos internos y lógica de negocio](#9-procesos-internos-y-lógica-de-negocio)
10. [Configuración del entorno y variables](#10-configuración-del-entorno-y-variables)
11. [Instalación y puesta en funcionamiento](#11-instalación-y-puesta-en-funcionamiento)
12. [Integraciones con otros sistemas](#12-integraciones-con-otros-sistemas)
13. [Mantenimiento, despliegue y solución de problemas](#13-mantenimiento-despliegue-y-solución-de-problemas)

---

## 1. Introducción

Este manual describe la construcción interna de SIGEPU para que pueda mantenerse, administrarse y ampliarse. Todo lo descrito corresponde al código del directorio `planes/` (último commit analizado `308eeec`). Las reglas funcionales se detallan en el Documento 3; aquí se referencian por su identificador.

---

## 2. Arquitectura general

SIGEPU es una aplicación web de tres capas con frontend y backend separados.

```mermaid
flowchart TB
    subgraph Cliente[Navegador]
      SPA["SPA React 18 (Vite)<br/>React Router · Axios · Chart.js · Tailwind"]
      LS[(localStorage<br/>sigepu_token)]
      SPA <--> LS
    end

    subgraph Servidor[Servidor de aplicación]
      NG["Nginx (producción)<br/>sirve client/dist y reenvía /api"]
      VP["Proxy de Vite (desarrollo)<br/>/api y /uploads → :4000"]
      subgraph Node["Node.js + Express (puerto 4000)"]
        R[routes/*.routes.js]
        MW[middleware: verifyToken · requireAdmin · requireRole]
        C[controllers/*.controller.js]
        FE[utils/formulaEngine.js · mathjs]
        UP[multer → server/uploads/]
        RP[PDFKit · ExcelJS]
      end
    end

    DB[(MySQL 8 · base sigepu<br/>pool mysql2 de 10 conexiones)]
    FS[(Disco: server/uploads)]

    SPA -- "HTTP JSON + Bearer JWT" --> NG
    SPA -. desarrollo .-> VP
    NG --> R
    VP --> R
    R --> MW --> C
    C --> FE
    C --> RP
    R --> UP --> FS
    C --> DB
    C --> FS
```

### 2.1 Ciclo de una petición

```mermaid
sequenceDiagram
    participant P as Página React
    participant AX as services/api.js
    participant EX as Express
    participant MW as Middleware
    participant CT as Controlador
    participant DB as MySQL
    P->>AX: api.get('/indicadores?plan_id=1')
    AX->>EX: GET /api/indicadores + Authorization: Bearer JWT
    EX->>MW: verifyToken (y requireAdmin/requireRole si aplica)
    alt token ausente o inválido
        MW-->>AX: 401 → borra token y redirige a /login
    else rol no permitido
        MW-->>AX: 403 → mensaje en pantalla
    else válido
        MW->>CT: req.user = {id, email, rol, nombre}
        CT->>DB: consulta parametrizada
        DB-->>CT: filas
        CT-->>AX: { success: true, data: [...] }
        AX-->>P: actualiza estado y renderiza
    end
```

### 2.2 Formato de respuesta

Todas las respuestas JSON siguen la forma `{ success: boolean, data?, message?, id? }`. Los errores usan códigos 400, 401, 403, 404, 409 y 500 (Documento 3, §9.1). Las descargas (reportes y adjuntos) responden con el archivo binario.

---

## 3. Tecnologías, frameworks y librerías

Versiones según los rangos declarados en `package.json` (las versiones exactas instaladas están en los `package-lock.json`).

### 3.1 Backend (`server/package.json`)

| Paquete | Versión declarada | Uso en el proyecto |
|---|---|---|
| express | ^4.18.2 | Servidor HTTP y enrutamiento |
| mysql2 | ^3.9.4 | Pool de conexiones y consultas con promesas (`mysql2/promise`) |
| jsonwebtoken | ^9.0.2 | Firma y verificación de tokens |
| bcryptjs | ^2.4.3 | Hash de contraseñas (costo 10) |
| mathjs | ^12.4.3 | Evaluación de fórmulas de indicadores |
| pdfkit | ^0.14.0 | Reporte PDF |
| exceljs | ^4.4.0 | Reporte Excel |
| multer | ^2.0.2 | Carga de documentos soporte |
| cors | ^2.8.5 | Política de origen cruzado |
| dotenv | ^16.4.5 | Variables de entorno |
| nodemon (dev) | ^3.1.0 | Recarga automática en desarrollo |

### 3.2 Frontend (`client/package.json`)

| Paquete | Versión declarada | Uso |
|---|---|---|
| react, react-dom | ^18.2.0 | Interfaz |
| react-router-dom | ^6.22.3 | Rutas de la SPA |
| axios | ^1.6.8 | Cliente HTTP con interceptores |
| chart.js, react-chartjs-2 | ^4.4.2, ^5.2.0 | Gráficas de barras, dona y línea |
| lucide-react | ^0.359.0 | Íconos |
| react-hot-toast | ^2.4.1 | Notificaciones |
| vite, @vitejs/plugin-react (dev) | ^5.2.0, ^4.2.1 | Servidor de desarrollo y compilación |
| tailwindcss, @tailwindcss/forms, postcss, autoprefixer (dev) | ^3.4.1 … | Estilos |

### 3.3 Plataforma

| Componente | Versión mínima | Fuente |
|---|---|---|
| Node.js | 18 | `README.md` (el equipo de desarrollo actual usa v22.24.0) |
| MySQL | 8.0 | `sigepu_completo.sql` |
| Producción | Ubuntu, PM2, Nginx, Certbot | `docs/guia_instalacion_servidor.md` |

---

## 4. Estructura de directorios y archivos

```
planes/
├── README.md                         Instalación en desarrollo
├── .gitignore                        Excluye node_modules, .env, dist, uploads, .claude
├── base_de_datos/
│   └── sigepu_completo.sql           Script único (esquema 3.0 + datos de ejemplo) ← instalación nueva
├── database.sql                      Esquema v1.0 (histórico)
├── migration.sql                     v1.1: planes.vigente, variables por plan
├── migration_seguimiento.sql         v2.0: rol encargado, períodos, usuario_area, solicitudes
├── migration_flujo_aprobacion.sql    v3.0: rol líder, flujo en dos etapas, adjuntos, historial
├── docs/                             Documentación (previa y la presente)
├── server/
│   ├── index.js                      Punto de entrada Express
│   ├── .env / .env.example           Configuración (el .env no se versiona)
│   ├── config/db.js                  Pool MySQL
│   ├── middleware/auth.js            verifyToken
│   ├── middleware/roles.js           requireAdmin, requireRole, requireAreaUser (sin uso)
│   ├── routes/*.routes.js            12 archivos de rutas
│   ├── controllers/*.controller.js   12 controladores
│   ├── utils/formulaEngine.js        Motor de fórmulas
│   └── uploads/                      Documentos soporte (no versionado; contiene .gitkeep)
└── client/
    ├── index.html, vite.config.js, tailwind.config.js, postcss.config.js
    └── src/
        ├── main.jsx                  Monta BrowserRouter + AuthProvider + App
        ├── App.jsx                   Rutas y guardas
        ├── index.css                 Tailwind y clases utilitarias (btn-*, card, badge-*, input-field)
        ├── services/api.js           Instancia Axios
        ├── context/AuthContext.jsx   Sesión y rol
        ├── context/PlanContext.jsx   Planes y plan vigente
        ├── components/               Layout, Sidebar, TopBar, Modal, KpiCard, ProgressBar
        └── pages/                    11 páginas
```

---

## 5. Backend

### 5.1 Punto de entrada (`server/index.js`)

1. Carga `.env` con dotenv.
2. Middlewares globales: `cors({ origin: CLIENT_URL, credentials: true })`, `express.json()`, `express.urlencoded()`.
3. Publica `server/uploads` como estático en `/uploads` (ver H-09).
4. Monta los 12 routers bajo `/api/<módulo>`.
5. `GET /api/health` → `{ status: 'OK', timestamp }`.
6. Manejador global de errores: responde `{ success: false, message }` con el código del error o 500.
7. Escucha en `PORT` (4000 por defecto).

### 5.2 Conexión a datos (`config/db.js`)

Pool `mysql2/promise` con `connectionLimit: 10`, `queueLimit: 0`, `charset: utf8mb4`. Al arrancar intenta una conexión y escribe en consola `✅ Conectado a MySQL` o `❌ Error MySQL: <mensaje>` (el servidor sigue levantado aunque falle). Todas las consultas usan parámetros `?` (sin concatenar valores del usuario).

### 5.3 Middleware

| Función | Archivo | Comportamiento |
|---|---|---|
| `verifyToken` | `middleware/auth.js` | Lee `Authorization: Bearer <token>`, verifica con `JWT_SECRET` y deja el contenido en `req.user`. 401 si falta o es inválido. No consulta la base de datos. |
| `requireAdmin` | `middleware/roles.js` | 403 *Solo administradores* si `req.user.rol !== 'admin'`. |
| `requireRole(...roles)` | `middleware/roles.js` | 403 *Sin permisos suficientes* si el rol no está en la lista. |
| `requireAreaUser` | `middleware/roles.js` | Definido; **no se usa** en ninguna ruta. |

### 5.4 Módulos (rutas → controladores)

| Módulo | Ruta base | Controlador | Responsabilidad |
|---|---|---|---|
| Autenticación | `/api/auth` | `auth.controller.js` | login, registro alterno, perfil, cambio de contraseña |
| Planes | `/api/planes` | `planes.controller.js` | CRUD, activar, árbol completo, dashboard alterno (sin uso en FE) |
| Áreas | `/api/areas` | `areas.controller.js` | CRUD con avance promedio |
| Objetivos | `/api/objetivos` | `objetivos.controller.js` | CRUD de generales y específicos |
| Metas | `/api/metas` | `metas.controller.js` | CRUD con avance |
| Indicadores | `/api/indicadores` | `indicadores.controller.js` | CRUD, recálculo, historial |
| Variables | `/api/variables` | `variables.controller.js` | CRUD, actualización por lote con recálculo, historial |
| Usuarios | `/api/usuarios` | `usuarios.controller.js` | CRUD, asignación de áreas, mis áreas |
| Dashboard | `/api/dashboard` | `dashboard.controller.js` | KPIs, áreas, top/riesgo, evolución |
| Reportes | `/api/reportes` | `reportes.controller.js` | PDF y Excel |
| Períodos | `/api/periodos` | `periodos.controller.js` | CRUD de períodos y transiciones |
| Solicitudes | `/api/solicitudes` | `solicitudes.controller.js` | Registro, visibilidad, revisión, aprobación, adjuntos |

### 5.5 Motor de fórmulas (`utils/formulaEngine.js`)

| Función | Uso | Detalle |
|---|---|---|
| `evaluateFormula(formula, variables)` | Recálculos | Convierte cada valor a número (no numérico → 0); `math.evaluate`; si el resultado no es número finito devuelve 0; redondea a 4 decimales; ante error lanza `Error en fórmula "<f>": <detalle>`. |
| `calculateCompliance(actual, meta, lineaBase)` | Recálculos | Ver RC-03. |
| `getStatus(pct)` | **Sin uso** | Umbrales 90 / 50. Los mismos umbrales están repetidos en SQL y en el frontend (ver §13.4, T-07). |
| `validateFormula(formula, nombres)` | **Sin uso** | Evalúa con todas las variables en 1; devuelve `{valid, error}`. |

Las fórmulas admiten la sintaxis de expresiones de mathjs: operadores `+ - * / ^`, paréntesis, funciones como `min`, `max`, `round`, `abs`. Los nombres de variables distinguen mayúsculas y minúsculas.

### 5.6 Carga de archivos (`routes/solicitudes.routes.js`)

`multer.diskStorage` en `server/uploads` (se crea si no existe), nombre `solicitud_<ms>_<hex12>.<ext>`, límite 10 MB por archivo y 10 archivos, filtro por extensión. Los errores de multer se convierten en 400 con mensaje en español (RV-12). Si el controlador rechaza la solicitud, borra los archivos subidos.

---

## 6. Frontend

### 6.1 Arranque y rutas (`main.jsx`, `App.jsx`)

`BrowserRouter` → `AuthProvider` → `App`. Dentro de las rutas privadas se monta `PlanProvider`.

| Ruta | Página | Guarda | Notas |
|---|---|---|---|
| `/login` | `Login.jsx` | — | Tras ingresar navega a `/dashboard` |
| `/` | — | `PrivateRoute` | Redirige a `/planes` |
| `/planes` | `Planes.jsx` | `PrivateRoute` | |
| `/dashboard` | `Dashboard.jsx` | `PrivateRoute` | |
| `/estructura` | `Estructura.jsx` | `PrivateRoute` | Selector de plan propio |
| `/indicadores` | `Indicadores.jsx` | `PrivateRoute` | |
| `/metas` | `Metas.jsx` | `PrivateRoute` | |
| `/variables` | `Variables.jsx` | `PrivateRoute` | |
| `/reportes` | `Reportes.jsx` | `PrivateRoute` | Selector de plan propio |
| `/solicitudes` | `Solicitudes.jsx` | `SeguimientoRoute` | Cualquiera de los 4 roles |
| `/periodos` | `Periodos.jsx` | `AdminRoute` | Otros roles → `/` |
| `/usuarios` | `Usuarios.jsx` | `AdminRoute` | Otros roles → `/` |
| `*` | — | — | Redirige a `/` |

### 6.2 Estado global

| Contexto | Estado | Funciones | Detalle |
|---|---|---|---|
| `AuthContext` | `user`, `loading` | `login`, `logout`, `isAdmin`, `isAreaUser` (Encargado), `isLider`, `isConsultor` | Guarda el token en `localStorage` con la clave `sigepu_token`; al cargar consulta `/auth/me`. |
| `PlanContext` | `planes`, `activePlan`, `loading` | `fetchPlanes`, `activarPlan` | `activePlan` = plan vigente o el primero. **No** expone un selector para cambiarlo sin activar. |

### 6.3 Servicio HTTP (`services/api.js`)

Instancia Axios con `baseURL: '/api'`. Interceptor de petición: añade el token. Interceptor de respuesta: ante 401 (salvo en `/auth/login`) borra el token y hace `window.location.href = '/login'`. Las descargas de reportes usan `fetch` con el token (`Reportes.jsx`); las de adjuntos usan Axios con `responseType: 'blob'`.

### 6.4 Componentes

| Componente | Función |
|---|---|
| `Layout` | Estructura: barra lateral, barra superior y contenido (`<Outlet/>`). |
| `Sidebar` | Logotipo, tarjeta del plan vigente, menú (secciones *Seguimiento* y *Administración* según rol), usuario y botón *Cerrar sesión*. |
| `TopBar` | Título según la ruta, correo y rol del usuario. No tiene título para `/planes` ni `/periodos` (muestra *SIGEPU*). |
| `Modal` | Ventana modal; cierra con Escape o clic fuera. |
| `KpiCard` | Tarjeta de indicador clave con ícono y color. |
| `ProgressBar` | Barra de progreso limitada a 0–100 % con color de semáforo. |

### 6.5 Páginas y llamadas a la API

| Página | Endpoints que usa |
|---|---|
| `Login` | `POST /auth/login`, `GET /auth/me` (vía contexto) |
| `Planes` | `GET /planes`, `POST /planes`, `PUT /planes/:id`, `DELETE /planes/:id`, `PUT /planes/:id/activar` |
| `Dashboard` | `GET /dashboard/:planId` |
| `Estructura` | `GET /planes/:id/estructura`, `POST /areas`, `POST /objetivos/generales`, `POST /objetivos/especificos`, `POST /metas` |
| `Indicadores` | `GET /indicadores`, `GET /metas`, `GET /variables`, `POST/PUT/DELETE /indicadores`, `POST /indicadores/:id/recalcular`, `GET /indicadores/:id/historico` |
| `Metas` | `GET /metas`, `GET /objetivos/especificos`, `GET /areas`, `POST/PUT/DELETE /metas` |
| `Variables` | `GET /variables`, `POST/PUT/DELETE /variables`, `POST /variables/actualizar-lote`, `GET /variables/historico/:id` |
| `Reportes` | `GET /dashboard/:id`, `GET /reportes/pdf/:id`, `GET /reportes/excel/:id` |
| `Usuarios` | `GET /usuarios`, `GET /areas`, `POST/PUT/DELETE /usuarios` |
| `Periodos` | `GET /periodos`, `POST/PUT /periodos`, `PUT /periodos/:id/activar`, `PUT /periodos/:id/cerrar` |
| `Solicitudes` | `GET /solicitudes`, `GET /periodos`, `GET /variables`, `GET /usuarios/mis-areas`, `POST /solicitudes`, `GET /solicitudes/:id`, `GET /solicitudes/:id/adjuntos/:adjId`, `PUT /solicitudes/:id/[lider/]aprobar` y `…/rechazar` |

### 6.6 Estilos

Tailwind CSS con la paleta `primary` (azules, `tailwind.config.js`) y clases utilitarias propias en `index.css` (`btn-primary`, `btn-secondary`, `card`, `input-field`, `badge-*`, `progress-bar-*`).

---

## 7. Modelo de datos

### 7.1 Diagrama entidad-relación

```mermaid
erDiagram
    USUARIOS ||--o{ PLANES : "crea"
    PLANES ||--o{ AREAS_ESTRATEGICAS : "contiene"
    AREAS_ESTRATEGICAS ||--o{ OBJETIVOS_GENERALES : "contiene"
    OBJETIVOS_GENERALES ||--o{ OBJETIVOS_ESPECIFICOS : "contiene"
    OBJETIVOS_ESPECIFICOS ||--o{ METAS : "contiene"
    METAS ||--o{ INDICADORES : "se mide con"
    PLANES ||--o{ VARIABLES : "define"
    AREAS_ESTRATEGICAS |o--o{ VARIABLES : "es responsable de"
    VARIABLES ||--o{ VARIABLE_HISTORICO : "registra"
    INDICADORES ||--o{ INDICADOR_HISTORICO : "registra"
    PLANES ||--o{ PERIODOS_SEGUIMIENTO : "programa"
    USUARIOS ||--o{ USUARIO_AREA : "ocupa"
    AREAS_ESTRATEGICAS ||--o{ USUARIO_AREA : "tiene"
    PERIODOS_SEGUIMIENTO ||--o{ SOLICITUDES_CAMBIO : "agrupa"
    VARIABLES ||--o{ SOLICITUDES_CAMBIO : "es objeto de"
    USUARIOS ||--o{ SOLICITUDES_CAMBIO : "registra / revisa / aprueba"
    SOLICITUDES_CAMBIO ||--o{ SOLICITUD_ADJUNTOS : "tiene"
    SOLICITUDES_CAMBIO ||--o{ SOLICITUD_HISTORIAL : "registra"

    USUARIOS { int id PK
      varchar email UK
      enum rol
      bool activo }
    PLANES { int id PK
      int anio_inicio
      int anio_fin
      bool activo
      bool vigente }
    VARIABLES { int id PK
      int plan_id FK
      int area_id FK
      varchar nombre
      decimal valor_actual }
    INDICADORES { int id PK
      int meta_id FK
      text formula
      decimal valor_actual
      decimal porcentaje_cumplimiento }
    SOLICITUDES_CAMBIO { int id PK
      int periodo_id FK
      int variable_id FK
      int area_id FK
      enum estado
      timestamp aplicada_en }
```

### 7.2 Tablas

Todas usan InnoDB, `utf8mb4_unicode_ci`, clave `id INT AUTO_INCREMENT` y, salvo los historiales, `created_at` / `updated_at`.

| Tabla | Propósito | Campos principales | Relaciones y restricciones |
|---|---|---|---|
| `usuarios` | Cuentas | `nombre`, `email` (único), `password_hash`, `rol` (ENUM 4), `activo`, `ultimo_acceso` | — |
| `planes` | Planes de desarrollo | `nombre`, `descripcion`, `anio_inicio`, `anio_fin`, `activo`, `vigente`, `created_by` | `created_by` → usuarios (SET NULL) |
| `areas_estrategicas` | Nivel 1 | `plan_id`, `codigo`, `nombre`, `descripcion`, `orden`, `activo` | → planes (CASCADE) |
| `objetivos_generales` | Nivel 2 | `area_id`, `codigo`, `nombre`, `descripcion`, `orden`, `activo` | → áreas (CASCADE) |
| `objetivos_especificos` | Nivel 3 | `objetivo_general_id`, `codigo`, `nombre`, `descripcion`, `orden`, `activo` | → OG (CASCADE) |
| `metas` | Nivel 4 | `objetivo_especifico_id`, `codigo`, `nombre`, `linea_base`, `valor_meta`, `unidad_medida`, `anio_meta`, `orden`, `activo` | → OE (CASCADE) |
| `indicadores` | Medición | `meta_id`, `nombre`, `formula`, `unidad_medida`, `linea_base`, `valor_meta`, `valor_actual`, `porcentaje_cumplimiento`, `periodo_calculo`, `activo` | → metas (CASCADE) |
| `variables` | Datos de entrada | `plan_id`, `area_id`, `indicador_id` (obsoleto), `nombre`, `descripcion`, `valor_actual`, `unidad`, `activo` | → planes (CASCADE); → áreas (SET NULL); único (`plan_id`, `nombre`) |
| `variable_historico` | Auditoría de valores | `variable_id`, `valor`, `periodo`, `usuario_id`, `observacion`, `created_at` | → variables (CASCADE); → usuarios (SET NULL) |
| `indicador_historico` | Auditoría de cálculos | `indicador_id`, `valor_calculado`, `porcentaje_cumplimiento`, `periodo`, `snapshot_variables` (JSON) | → indicadores (CASCADE) |
| `periodos_seguimiento` | Ventanas de reporte | `plan_id`, `nombre`, `fecha_inicio`, `fecha_cierre`, `estado` (ENUM 3), `creado_por` | → planes (CASCADE); índice (`plan_id`, `estado`) |
| `usuario_area` | Encargados y líderes | `usuario_id`, `area_id`, `rol_area` (encargado/lider) | Únicos (`usuario_id`,`area_id`) y (`area_id`,`rol_area`); CASCADE |
| `solicitudes_cambio` | Solicitudes | `periodo_id`, `variable_id`, `area_id`, `usuario_id`, `valor_anterior`, `valor_propuesto`, `justificacion`, `estado` (ENUM 5), `lider_id`, `observacion_lider`, `fecha_revision_lider`, `aprobado_por`, `observacion_admin`, `fecha_envio`, `fecha_resolucion`, `aplicada_en`, `documento_url`/`documento_nombre` (obsoletos) | → períodos (CASCADE); → variables (sin acción); → usuarios; índices por período, variable, usuario, estado, área |
| `solicitud_adjuntos` | Documentos soporte | `solicitud_id`, `archivo_url`, `nombre_original`, `mime_type`, `tamano_bytes`, `subido_por` | → solicitudes (CASCADE) |
| `solicitud_historial` | Auditoría de solicitudes | `solicitud_id`, `accion`, `estado_anterior`, `estado_nuevo`, `usuario_id`, `rol_usuario`, `observacion`, `detalle` (JSON) | → solicitudes (CASCADE) |

### 7.3 Vista

`v_avance_areas`: promedio de cumplimiento y número de indicadores activos por área activa. **No la usa el código** de la aplicación; está disponible para consultas directas.

### 7.4 Versiones del esquema

| Versión | Archivo | Cambios |
|---|---|---|
| 1.0 | `database.sql` | Esquema base |
| 1.1 | `migration.sql` | `planes.vigente`; variables con `plan_id` y nombre único por plan |
| 2.0 | `migration_seguimiento.sql` | Rol `area_estrategica`, `variables.area_id`, `periodos_seguimiento`, `usuario_area`, `solicitudes_cambio` |
| 3.0 | `migration_flujo_aprobacion.sql` | Rol `lider_area`, `usuario_area.rol_area`, 5 estados, etapa de líder, `aplicada_en`, adjuntos múltiples, historial |

`base_de_datos/sigepu_completo.sql` equivale a aplicar las cuatro versiones más los datos de ejemplo.

---

## 8. Endpoints de la API REST

Prefijo `/api`. **Auth**: P = público; T = token; A = token + Administrador; E = token + Encargado; L = token + Líder; R4 = token + cualquiera de los 4 roles.

### 8.1 Autenticación — `/api/auth`
| Método | Ruta | Auth | Cuerpo / parámetros | Respuesta |
|---|---|:-:|---|---|
| POST | `/login` | P | `{ email, password }` | `{ token, user }` |
| POST | `/register` | A | `{ nombre, email, password, rol? }` | `{ id }` (sin uso en FE) |
| GET | `/me` | T | — | `{ user }` |
| PUT | `/change-password` | T | `{ current_password, new_password }` | mensaje (sin uso en FE) |

### 8.2 Planes — `/api/planes`
| Método | Ruta | Auth | Cuerpo / parámetros |
|---|---|:-:|---|
| GET | `/` | T | — (solo activos; vigente primero; incluye `total_areas`) |
| POST | `/` | A | `{ nombre, descripcion?, anio_inicio, anio_fin }` |
| GET | `/:id` | T | — |
| PUT | `/:id` | A | `{ nombre, descripcion, anio_inicio, anio_fin, activo }` — **enviar `activo`** (H-01) |
| DELETE | `/:id` | A | — (desactiva; no si es vigente) |
| PUT | `/:id/activar` | A | — |
| GET | `/:id/estructura` | T | — (árbol anidado) |
| GET | `/:id/dashboard` | T | — (versión reducida; sin uso en FE) |

### 8.3 Estructura — `/api/areas`, `/api/objetivos`, `/api/metas`
| Método | Ruta | Auth | Cuerpo / parámetros |
|---|---|:-:|---|
| GET | `/areas` | T | `?plan_id` |
| POST | `/areas` | A | `{ plan_id, codigo?, nombre, descripcion?, orden? }` |
| GET | `/areas/:id` | T | — |
| PUT | `/areas/:id` | A | `{ codigo, nombre, descripcion, orden, activo }` (todos; los ausentes quedan en NULL) |
| DELETE | `/areas/:id` | A | — |
| GET | `/objetivos/generales` | T | `?area_id&plan_id` |
| POST | `/objetivos/generales` | A | `{ area_id, codigo?, nombre, descripcion?, orden? }` |
| GET / PUT / DELETE | `/objetivos/generales/:id` | T / A / A | PUT: `{ codigo, nombre, descripcion, orden, activo }` |
| GET | `/objetivos/especificos` | T | `?og_id&area_id&plan_id` |
| POST | `/objetivos/especificos` | A | `{ objetivo_general_id, codigo?, nombre, descripcion?, orden? }` |
| GET / PUT / DELETE | `/objetivos/especificos/:id` | T / A / A | PUT: `{ codigo, nombre, descripcion, orden, activo }` |
| GET | `/metas` | T | `?oe_id&plan_id` |
| POST | `/metas` | A | `{ objetivo_especifico_id, codigo?, nombre, descripcion?, linea_base?, valor_meta, unidad_medida?, anio_meta?, orden? }` |
| GET / PUT / DELETE | `/metas/:id` | T / A / A | PUT: todos los campos editables + `activo` |

### 8.4 Indicadores — `/api/indicadores`
| Método | Ruta | Auth | Cuerpo / parámetros |
|---|---|:-:|---|
| GET | `/` | T | `?meta_id&plan_id` |
| POST | `/` | A | `{ meta_id, nombre, formula, valor_meta, linea_base?, unidad_medida?, periodo_calculo?, descripcion? }` |
| GET | `/:id` | T | — (incluye `variables_disponibles`) |
| PUT | `/:id` | A | `{ nombre, descripcion, formula, unidad_medida, linea_base, valor_meta, periodo_calculo, activo }` |
| DELETE | `/:id` | A | — |
| POST | `/:id/recalcular` | A | `{ periodo? }` → `{ valor_calculado, porcentaje_cumplimiento }` |
| GET | `/:id/historico` | T | — (últimos 50) |

### 8.5 Variables — `/api/variables`
| Método | Ruta | Auth | Cuerpo / parámetros |
|---|---|:-:|---|
| GET | `/` | T | `?plan_id` (opcional; sin él devuelve todas) |
| POST | `/` | A | `{ plan_id, nombre, descripcion?, valor_actual?, unidad? }` (no admite `area_id`) |
| GET | `/:id` | T | — |
| PUT | `/:id` | A | `{ nombre, descripcion, valor_actual, unidad, activo, periodo?, observacion? }` (no admite `area_id`) |
| DELETE | `/:id` | A | — |
| POST | `/actualizar-lote` | A | `{ variables: [{ id, valor_actual }], periodo?, observacion? }` → lista de indicadores recalculados |
| GET | `/historico/:id` | T | — (últimos 50) |

### 8.6 Usuarios — `/api/usuarios`
| Método | Ruta | Auth | Cuerpo / parámetros |
|---|---|:-:|---|
| GET | `/mis-areas` | T | — (`id, nombre, codigo, plan_id, rol_area`) |
| GET | `/` | A | — (incluye `areas[]`) |
| POST | `/` | A | `{ nombre, email, password, rol?, area_ids? }` |
| GET | `/:id` | A | — |
| PUT | `/:id` | A | `{ nombre, email, rol, activo, password?, area_ids? }` |
| DELETE | `/:id` | A | — |

### 8.7 Dashboard y reportes
| Método | Ruta | Auth | Respuesta |
|---|---|:-:|---|
| GET | `/dashboard/:plan_id` | T | `{ kpis, areas, top_indicadores, riesgo_indicadores, evolucion }` |
| GET | `/reportes/pdf/:plan_id` | T | `application/pdf`, `reporte-pdu-<id>.pdf` |
| GET | `/reportes/excel/:plan_id` | T | `.xlsx`, `reporte-pdu-<id>.xlsx` (la interfaz lo guarda como `reporte-plan-<id>`) |

### 8.8 Períodos — `/api/periodos`
| Método | Ruta | Auth | Cuerpo / parámetros |
|---|---|:-:|---|
| GET | `/` | T | `?plan_id` (obligatorio) |
| GET | `/activo` | T | `?plan_id` → `{ data, dentroDeRango }` (sin uso en FE) |
| POST | `/` | A | `{ plan_id, nombre, fecha_inicio, fecha_cierre }` |
| PUT | `/:id` | A | `{ nombre, fecha_inicio, fecha_cierre }` |
| PUT | `/:id/activar` | A | — |
| PUT | `/:id/cerrar` | A | — |

### 8.9 Solicitudes — `/api/solicitudes`
| Método | Ruta | Auth | Cuerpo / parámetros |
|---|---|:-:|---|
| GET | `/` | R4 | `?plan_id&periodo_id&estado&area_id` (filtrado por visibilidad) |
| GET | `/:id` | R4 | — (incluye `adjuntos[]` e `historial[]`) |
| GET | `/:id/adjuntos/:adjuntoId` | R4 | — (descarga) |
| POST | `/` | E | `multipart/form-data`: `periodo_id`, `variable_id`, `valor_propuesto`, `justificacion`, `documentos[]` |
| PUT | `/:id/lider/aprobar` | L | `{ observacion? }` |
| PUT | `/:id/lider/rechazar` | L | `{ observacion }` |
| PUT | `/:id/aprobar` | A | `{ observacion? }` |
| PUT | `/:id/rechazar` | A | `{ observacion }` |

### 8.10 Otros
| Método | Ruta | Auth | Descripción |
|---|---|:-:|---|
| GET | `/api/health` | P | Estado del servicio |
| GET | `/uploads/<archivo>` | P | Archivo estático (ver H-09) |

---

## 9. Procesos internos y lógica de negocio

### 9.1 Autenticación
`login` busca el usuario activo por correo, compara con bcrypt, actualiza `ultimo_acceso` y firma `{ id, email, rol, nombre }` con `JWT_SECRET` y `JWT_EXPIRES_IN`. El rol viaja en el token: un cambio de rol se refleja al volver a iniciar sesión (H-10).

### 9.2 Cálculo de indicadores

1. Obtener el `plan_id` del indicador por la jerarquía meta → OE → OG → área.
2. Construir `scope` con `nombre → valor_actual` de todas las variables activas del plan.
3. `evaluateFormula` → `valor_actual`; `calculateCompliance` → `porcentaje_cumplimiento`.
4. Actualizar el indicador e insertar en `indicador_historico` con `snapshot_variables = JSON(scope)`.

Se ejecuta en tres lugares con la misma lógica: `indicadores.controller.js:recalculate` (uno, con error 400 si la fórmula falla), `variables.controller.js:updateBatch` y `solicitudes.controller.js:recalcularIndicadores` (todos los del plan, error → 0). Un cambio de lógica debe aplicarse en los tres.

### 9.3 Actualización por lote (`updateBatch`)
Transacción: por cada `{id, valor_actual}` actualiza la variable y, si cambió, registra historial; acumula los planes afectados; recalcula todos los indicadores activos de cada plan; `COMMIT`. Ante error, `ROLLBACK` y 500.

### 9.4 Registro de solicitud (`solicitudes.controller.js:create`)
Validaciones previas sin transacción (campos, número, archivos, período activo y fechas, variable del plan con área, asignación de encargado, líder activo, unicidad en trámite). Luego transacción: inserta la solicitud (`valor_anterior` = valor actual), los adjuntos y el historial `creada`. Cualquier fallo borra los archivos del disco.

### 9.5 Revisión del líder (`resolverLider`)
Transacción con `SELECT … FOR UPDATE` de la solicitud; verifica asignación de líder (404 si no) y estado (409); actualiza estado, `lider_id`, observación y fecha con condición de estado; inserta historial.

### 9.6 Aprobación final (`aprobar`)
Transacción: bloquea la solicitud y la variable (`FOR UPDATE`), valida estado, `aplicada_en IS NULL` y variable activa; cierre condicional (exactamente una fila); actualiza la variable; inserta `variable_historico`; recalcula los indicadores del plan; inserta historial con `valor_anterior_real` y `valor_aplicado`; `COMMIT`. El diagrama de secuencia está en el Documento 2, §4.6.

### 9.7 Asignación de responsables (`asignarAreas`)
Dentro de la transacción de creación o edición de usuario: borra todas las asignaciones del usuario; si el rol es Encargado o Líder, está activo y trae áreas, verifica que ningún otro usuario ocupe ese cargo en esas áreas (409) e inserta las nuevas filas.

### 9.8 Generación de reportes
`getPlanData` carga el plan, KPIs, áreas, OG, OE, metas e indicadores (todos con filtro `activo` en cada nivel) y variables. `exportPDF` dibuja en A4 con PDFKit (KPIs, barras por área, tarjetas de indicador por área, tabla de variables, pie con fecha de generación en formato `es-CO`). `exportExcel` construye con ExcelJS las hojas *Resumen*, *Indicadores*, *Jerarquía* y *Variables*, con celdas coloreadas según el semáforo.

---

## 10. Configuración del entorno y variables

### 10.1 Variables de entorno (`server/.env`)

| Variable | Obligatoria | Valor por defecto en código | Descripción |
|---|:-:|---|---|
| `PORT` | No | 4000 | Puerto del backend |
| `DB_HOST` | No | localhost | Servidor MySQL |
| `DB_PORT` | No | 3306 | Puerto MySQL |
| `DB_USER` | No | root | Usuario MySQL |
| `DB_PASSWORD` | No | (vacío) | Contraseña MySQL |
| `DB_NAME` | No | sigepu | Base de datos |
| `JWT_SECRET` | **Sí** | — | Clave de firma de tokens. Sin ella, el login falla. Cambiarla invalida todas las sesiones. |
| `JWT_EXPIRES_IN` | No | 24h | Vigencia del token (formato de `jsonwebtoken`: `24h`, `8h`, `7d`) |
| `CLIENT_URL` | No | http://localhost:5173 | Origen permitido por CORS |

La plantilla es `server/.env.example`. El archivo `.env` está excluido de Git; en el equipo de desarrollo existe uno con credenciales locales que no debe distribuirse.

### 10.2 Frontend

No usa variables de entorno. Llama a rutas relativas `/api`, por lo que frontend y API deben servirse bajo el mismo dominio (Nginx en producción) o con el proxy de Vite en desarrollo (`vite.config.js`: puerto 5173 estricto; `/api` y `/uploads` → `http://localhost:4000`).

---

## 11. Instalación y puesta en funcionamiento

### 11.1 Entorno de desarrollo

```bash
# 1. Base de datos (instalación nueva; se detiene si 'sigepu' ya tiene tablas)
mysql -u root -p --default-character-set=utf8mb4 < base_de_datos/sigepu_completo.sql

# 2. Backend
cd server
npm install
cp .env.example .env        # editar credenciales y JWT_SECRET
npm run dev                 # nodemon; o: npm start

# 3. Frontend (otra terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

Verificación: `curl http://localhost:4000/api/health` y acceso con `admin@universidad.edu` / `Admin123!` (usuarios de ejemplo en `README.md`). **En producción se deben cambiar o desactivar los usuarios de ejemplo.**

Generar un `JWT_SECRET`: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"`.

### 11.2 Actualizar una base existente

Ejecutar en orden solo las migraciones faltantes: `migration.sql` → `migration_seguimiento.sql` → `migration_flujo_aprobacion.sql`, siempre con `--default-character-set=utf8mb4` y con respaldo previo.

### 11.3 Producción

El procedimiento completo (Ubuntu, MySQL con usuario propio, Node.js, PM2, Nginx, HTTPS, firewall, respaldos diarios, actualización y solución de problemas) está en **`docs/guia_instalacion_servidor.md`**, que se conserva vigente. Resumen:

```mermaid
flowchart LR
    U[Usuario] -- HTTPS 443 --> N[Nginx<br/>client/dist + /api]
    N -- 127.0.0.1:4000 --> P[PM2 → node server/index.js]
    P -- 127.0.0.1:3306 --> M[(MySQL 8)]
    P --> F[(server/uploads)]
    B[Respaldo diario<br/>mysqldump + uploads] --> M
    B --> F
```

Compilación del frontend: `cd client && npm run build` (genera `client/dist`).

---

## 12. Integraciones con otros sistemas

SIGEPU **no tiene integraciones** con sistemas externos: no consume ni expone servicios a otros aplicativos institucionales, no envía correos, no usa directorio institucional (LDAP, SSO) ni almacenamiento en la nube. Las únicas dependencias externas son el servidor MySQL y el sistema de archivos local. La API REST documentada en §8 podría servir de base para integraciones futuras.

---

## 13. Mantenimiento, despliegue y solución de problemas

### 13.1 Tareas administrativas sin pantalla

Las siguientes operaciones solo pueden hacerse por API o base de datos. Ejecutar con respaldo previo.

**Asignar una variable a un área** (requisito para que pueda reportarse por solicitud, H-03):
```sql
-- Consultar ids
SELECT id, codigo, nombre FROM areas_estrategicas WHERE plan_id = 1;
SELECT id, nombre, area_id FROM variables WHERE plan_id = 1;
-- Asignar
UPDATE variables SET area_id = 3 WHERE id = 12;
```

**Recuperar un plan que desapareció tras editarlo** (H-01):
```sql
SELECT id, nombre, activo, vigente FROM planes WHERE activo IS NULL;
UPDATE planes SET activo = TRUE WHERE id = <id>;
```

**Editar o desactivar un área u objetivo** (H-07). El `PUT` actualiza todas las columnas: enviar siempre todos los campos.
```bash
curl -X PUT https://<servidor>/api/areas/3 \
  -H "Authorization: Bearer <token de administrador>" \
  -H "Content-Type: application/json" \
  -d '{"codigo":"AE3","nombre":"Extensión Universitaria","descripcion":"…","orden":3,"activo":true}'
```

**Restablecer la contraseña de un usuario**: desde *Usuarios* → editar → escribir la nueva contraseña (opción disponible en la interfaz).

### 13.2 Respaldos

Respaldar juntos la base de datos y la carpeta `server/uploads` (los adjuntos solo existen en disco):
```bash
mysqldump -u root -p --default-character-set=utf8mb4 --routines sigepu > respaldo_sigepu.sql
tar czf uploads_$(date +%F).tar.gz server/uploads
```
La guía de producción incluye un script programado de respaldo diario con retención de 14 días.

### 13.3 Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| Consola: `❌ Error MySQL` | Credenciales o servicio MySQL | Revisar `.env` y que MySQL esté en ejecución |
| Login responde *Error interno* | Falta `JWT_SECRET` | Definirlo en `.env` y reiniciar |
| CORS bloqueado en el navegador | `CLIENT_URL` no coincide con el origen | Ajustar `CLIENT_URL` exactamente |
| Puerto 5173 ocupado | `strictPort: true` en Vite | Liberar el puerto o cambiarlo en `vite.config.js` |
| `Cannot find module` | Dependencias no instaladas | `npm install` en `server/` y `client/` |
| Acentos dañados | Script cargado sin UTF-8 | Usar `--default-character-set=utf8mb4` |
| Un plan desaparece tras editarlo | H-01 | §13.1 |
| El encargado no ve una variable | La variable no tiene `area_id` o el usuario no es encargado de esa área | §13.1; revisar *Usuarios* |
| *El área no tiene un líder asignado* | Falta líder activo | Asignar en *Usuarios* |
| Indicador en 0 % tras un recálculo masivo | Fórmula con error (H-05) | Pulsar *Recalcular* en el indicador para ver el mensaje de error; corregir la fórmula |
| El dashboard no refleja un valor editado | Se guardó una sola variable (H-04) | Recalcular el indicador o guardar en lote |
| Cifras del dashboard y del reporte difieren | Niveles intermedios desactivados (H-06) | Desactivar también los indicadores de la meta u objetivo |
| *Fuera de las fechas habilitadas* el último día en la noche | Comparación en UTC (H-11) | Programar el cierre un día después |
| Error 413 al adjuntar en producción | Límite de Nginx | `client_max_body_size 110M;` |
| Error 500 al subir documentos | `server/uploads` sin permisos de escritura | Ajustar propietario y permisos |

### 13.4 Deuda técnica y puntos de atención para desarrolladores

Complementa los hallazgos funcionales H-01 a H-20 del Documento 3.

| ID | Punto | Ubicación | Recomendación |
|---|---|---|---|
| T-01 | Lógica de recálculo triplicada | `indicadores`, `variables`, `solicitudes` controllers | Centralizar en un servicio |
| T-02 | Dos implementaciones de dashboard (`/api/dashboard/:id` y `/api/planes/:id/dashboard`), la segunda sin uso | `dashboard.controller.js`, `planes.controller.js` | Eliminar o unificar |
| T-03 | `getEstructura` hace consultas anidadas por cada nodo (N+1) y carga variables por `indicador_id`, columna obsoleta (siempre vacío) | `planes.controller.js` | Consultas por nivel con agrupación en memoria |
| T-04 | Código sin uso: `requireAreaUser`, `validateFormula`, `getStatus`, `POST /auth/register`, `GET /periodos/activo`, `GET /indicadores/:id` | Varios | Usar (p. ej. `validateFormula`, H-02) o retirar |
| T-05 | Columnas obsoletas: `variables.indicador_id`, `solicitudes_cambio.documento_url`, `documento_nombre` | BD | Retirar en una migración futura |
| T-06 | Los `PUT` actualizan todas las columnas con lo recibido, sin validar | Controladores `update` | Validar o actualizar solo campos presentes |
| T-07 | Umbrales del semáforo (90/50) repetidos en SQL de `dashboard` y `planes`, en `reportes.controller.js` y en `Indicadores.jsx`, `ProgressBar.jsx`, `Dashboard.jsx`, `Reportes.jsx`, `Estructura.jsx` | Varios | Centralizar en configuración |
| T-08 | Sin pruebas automatizadas ni configuración de linter | Proyecto | Incorporar pruebas de controladores y del motor de fórmulas |
| T-09 | Fechas comparadas con `toISOString()` (UTC) | `solicitudes`, `periodos` controllers | Comparar en la zona horaria institucional o en SQL (`CURDATE()`) |
| T-10 | Carpeta `/uploads` pública en `index.js` | `server/index.js` | Retirar la línea `express.static` |
| T-11 | El token no se revalida contra la base | `middleware/auth.js` | Verificar `activo` y rol en cada petición o reducir la vigencia |
| T-12 | Sin auditoría de cambios en la estructura del plan ni de accesos | BD | Tabla de auditoría general |

### 13.5 Guía para ampliar el sistema

- **Nuevo módulo**: crear `routes/<m>.routes.js` (con `verifyToken` y el middleware de rol), `controllers/<m>.controller.js`, montarlo en `server/index.js`, crear la página en `client/src/pages`, la ruta en `App.jsx` y la entrada en `Sidebar.jsx` y `TopBar.jsx`.
- **Nuevo rol**: ampliar el ENUM de `usuarios.rol` con una migración, `ROL_AREA` y la lógica de visibilidad en `solicitudes.controller.js` si aplica, `AuthContext.jsx` (función `is<Rol>`), las etiquetas en `Sidebar.jsx`, `TopBar.jsx` y `Usuarios.jsx`, y los guardas de `App.jsx`.
- **Cambios de esquema**: crear un archivo `migration_<tema>.sql` en la raíz e incorporarlo también en `base_de_datos/sigepu_completo.sql` para instalaciones nuevas, actualizando el encabezado de versiones.

*Fin del Documento 4.*
