# SIGEPU — Sistema de Gestión del Plan de Desarrollo Universitario
## Documento 1. Especificación de Requisitos del Sistema

| Campo | Valor |
|---|---|
| Institución | Universidad de Cartagena |
| Aplicativo | SIGEPU – Plan de Desarrollo (código fuente en `planes/`) |
| Versión del documento | 1.0 |
| Fecha | Diciembre de 2026 |
| Versión del sistema analizada | Esquema de base de datos 3.0 (`base_de_datos/sigepu_completo.sql`), último commit `308eeec` |
| Documentos relacionados | 02_Flujos_de_Trabajo_y_Analisis_Comparativo.md · 03_Reglas_de_Negocio_y_Validaciones.md · 04_Manual_Tecnico_del_Sistema.md · 05_Manual_de_Usuario.md |

---

## Índice

1. [Introducción](#1-introducción)
2. [Descripción general y propósito del sistema](#2-descripción-general-y-propósito-del-sistema)
3. [Alcance y limitaciones](#3-alcance-y-limitaciones)
4. [Actores y roles](#4-actores-y-roles)
5. [Requisitos funcionales](#5-requisitos-funcionales)
6. [Requisitos no funcionales](#6-requisitos-no-funcionales)
7. [Casos de uso](#7-casos-de-uso)
8. [Entradas, procesos y salidas principales](#8-entradas-procesos-y-salidas-principales)
9. [Dependencias y restricciones del sistema](#9-dependencias-y-restricciones-del-sistema)
10. [Matriz de trazabilidad](#10-matriz-de-trazabilidad)
11. [Aspectos no confirmados](#11-aspectos-no-confirmados)
12. [Anexo A. Evaluación de la documentación previa](#12-anexo-a-evaluación-de-la-documentación-previa)

---

## 1. Introducción

### 1.1 Propósito del documento

Este documento especifica los requisitos funcionales y no funcionales del aplicativo SIGEPU **tal como están implementados** en el código fuente actual. No describe funcionalidades deseadas ni futuras: cada requisito se respalda en un archivo concreto del proyecto (controlador, ruta, página o script de base de datos). Cuando un aspecto no se pudo confirmar, se señala de forma expresa.

### 1.2 Fuentes analizadas

| Fuente | Ubicación |
|---|---|
| Backend (rutas, controladores, middleware, motor de fórmulas) | `server/` |
| Frontend (páginas, componentes, contextos, servicios) | `client/src/` |
| Estructura de base de datos y datos de ejemplo | `base_de_datos/sigepu_completo.sql` |
| Migraciones históricas | `database.sql`, `migration.sql`, `migration_seguimiento.sql`, `migration_flujo_aprobacion.sql` |
| Documentación previa | `README.md`, `docs/arquitectura_y_metodologia.md`, `docs/manual_usuario.md`, `docs/guia_instalacion_servidor.md` |

### 1.3 Convenciones

- **RF-XXX-NN**: requisito funcional; `XXX` identifica el módulo.
- **RNF-NN**: requisito no funcional.
- **CU-NN**: caso de uso.
- **RN / RV / RC / RE / RP / RM**: reglas definidas en el Documento 3 (negocio, validación, cálculo, estados, permisos, entre módulos).
- Las referencias a código se escriben como `archivo` o `archivo:función`.

### 1.4 Terminología

Se usa la misma terminología en los cinco documentos.

| Término | Significado en SIGEPU | Valor técnico |
|---|---|---|
| Plan de Desarrollo (plan) | Instrumento de planeación con vigencia en años; raíz de la jerarquía | tabla `planes` |
| Plan vigente / plan activo | El único plan marcado como vigente; es el que usan casi todas las pantallas | `planes.vigente = TRUE` |
| Área Estratégica | Primer nivel del plan | `areas_estrategicas` |
| Objetivo General (OG) | Segundo nivel | `objetivos_generales` |
| Objetivo Específico (OE) | Tercer nivel | `objetivos_especificos` |
| Meta | Cuarto nivel; tiene línea base y valor meta | `metas` |
| Indicador | Medición de una meta mediante una fórmula | `indicadores` |
| Variable | Dato numérico del plan usado en las fórmulas | `variables` |
| Cumplimiento | Porcentaje de avance de un indicador respecto a su meta | `indicadores.porcentaje_cumplimiento` |
| Semáforo | Clasificación del cumplimiento: En Meta, En Progreso, En Riesgo | calculado (≥90 / 50–89,99 / <50) |
| Período de seguimiento | Ventana de fechas en la que los encargados pueden registrar solicitudes | `periodos_seguimiento` |
| Solicitud de cambio | Petición de modificar el valor de una variable, con soporte documental | `solicitudes_cambio` |
| Administrador | Rol con permisos generales y aprobación final | `rol = 'admin'` |
| Consultor | Rol de solo lectura | `rol = 'consultor'` |
| Encargado de Área | Rol que registra solicitudes de su área | `rol = 'area_estrategica'` |
| Líder de Área | Rol que revisa las solicitudes de su área | `rol = 'lider_area'` |
| Eliminación lógica | Desactivación del registro (`activo = FALSE`) sin borrarlo | — |

---

## 2. Descripción general y propósito del sistema

### 2.1 Propósito

SIGEPU es una aplicación web para **estructurar, medir y hacer seguimiento** al Plan de Desarrollo institucional. Sus funciones principales, verificadas en el código, son:

1. Registrar uno o varios planes y marcar uno como vigente.
2. Construir la jerarquía del plan: Área Estratégica → Objetivo General → Objetivo Específico → Meta → Indicador.
3. Definir variables numéricas por plan y fórmulas de indicadores que las combinan.
4. Calcular el valor y el porcentaje de cumplimiento de cada indicador y clasificarlo con un semáforo.
5. Tramitar cambios en las variables mediante solicitudes con soporte documental y un flujo de aprobación en dos etapas (Encargado → Líder → Administrador), restringido a períodos de seguimiento.
6. Mostrar un tablero de control y exportar reportes en PDF y Excel.
7. Mantener historiales de cambios de variables, de cálculos de indicadores y de cada acción sobre las solicitudes.

### 2.2 Modelo conceptual

```mermaid
flowchart TD
    P[Plan de Desarrollo] --> A[Área Estratégica]
    A --> OG[Objetivo General]
    OG --> OE[Objetivo Específico]
    OE --> M[Meta]
    M --> I[Indicador]
    P --> V[Variables del plan]
    V -- "se usan en la fórmula de" --> I
    P --> PS[Períodos de seguimiento]
    A -- "área responsable de" --> V
    PS --> S[Solicitudes de cambio]
    V --> S
    U1[Encargado de Área] -- registra --> S
    U2[Líder de Área] -- revisa --> S
    U3[Administrador] -- aprueba y aplica --> S
```

### 2.3 Contexto tecnológico

Aplicación de una sola página (SPA) en React que consume una API REST en Node.js/Express, con persistencia en MySQL 8. El detalle está en el Documento 4.

---

## 3. Alcance y limitaciones

### 3.1 Dentro del alcance (implementado)

| Ámbito | Descripción |
|---|---|
| Autenticación | Inicio de sesión con correo y contraseña; sesión por token JWT con expiración configurable (24 h por defecto) |
| Gestión de planes | Crear, editar, desactivar y marcar como vigente |
| Estructura del plan | Crear áreas, objetivos generales, objetivos específicos y metas desde la vista de árbol; editar y desactivar metas |
| Indicadores | Crear, editar, desactivar, recalcular y consultar historial |
| Variables | Crear, editar, desactivar, actualizar valor individualmente o por lote, consultar historial |
| Seguimiento | Períodos de seguimiento con estados; solicitudes de cambio con adjuntos y aprobación en dos etapas |
| Usuarios | Crear, editar, desactivar; asignar encargado y líder por área |
| Tablero y reportes | KPIs, gráficas, listas de mejores y peores indicadores; exportación PDF y Excel |
| Auditoría | Historial de variables, de indicadores y de solicitudes |

### 3.2 Limitaciones verificadas en el código

Las siguientes limitaciones son comportamientos actuales del sistema, no recomendaciones. Su detalle y ubicación están en el Documento 3 (sección de hallazgos) y en el Documento 4.

| # | Limitación | Evidencia |
|---|---|---|
| L-01 | No existe pantalla para **asignar una variable a un área estratégica**. La API tampoco recibe `area_id` al crear o editar variables. La asignación solo es posible directamente en la base de datos. Sin área, la variable no puede ser objeto de solicitudes. | `variables.controller.js:create/update`; `Variables.jsx` |
| L-02 | No existe pantalla para **cambiar la contraseña**. El endpoint `PUT /api/auth/change-password` existe pero ninguna página lo usa. | `auth.routes.js`; búsqueda en `client/src` |
| L-03 | No existe pantalla para **editar ni desactivar áreas, objetivos generales ni objetivos específicos**. La API lo permite; la interfaz solo los crea. | `Estructura.jsx`; `areas.routes.js`, `objetivos.routes.js` |
| L-04 | No existe **selector de plan en la barra superior**. Casi todas las pantallas trabajan con el plan vigente; solo *Estructura PDU* y *Reportes* tienen selector propio. | `TopBar.jsx`, `PlanContext.jsx` |
| L-05 | **No se valida la fórmula** al crear o editar un indicador. Los errores aparecen al recalcular. | `indicadores.controller.js:create/update` (importa `validateFormula` pero no la usa) |
| L-06 | Al editar un plan desde la interfaz, el campo `activo` se envía vacío y el backend lo guarda como `NULL`, por lo que el plan deja de aparecer en la lista. | `Planes.jsx:handleSave`; `planes.controller.js:update`; verificado con `mysql2.format` |
| L-07 | No hay recuperación de contraseña, notificaciones por correo ni integración con otros sistemas institucionales. | Ausencia en el código |
| L-08 | No existe registro de auditoría de inicios de sesión ni de cambios en la estructura del plan (solo `ultimo_acceso`). | Esquema de base de datos |
| L-09 | El cálculo es **por indicador**: el avance de metas, objetivos y áreas es un **promedio simple** del cumplimiento de sus indicadores, sin ponderación. | `dashboard.controller.js`, `reportes.controller.js` |

---

## 4. Actores y roles

### 4.1 Actores

| Actor | Rol técnico | Descripción |
|---|---|---|
| Administrador | `admin` | Configura planes, estructura, indicadores, variables, períodos y usuarios. Da la aprobación final a las solicitudes. |
| Consultor | `consultor` | Consulta toda la información y el estado de todas las solicitudes, sin modificar nada. |
| Encargado de Área | `area_estrategica` | Registra solicitudes de cambio sobre las variables del área que tiene asignada. |
| Líder de Área | `lider_area` | Aprueba o rechaza, en primera instancia, las solicitudes de su área. |
| Sistema | — | Ejecuta cálculos de indicadores, validaciones, registro de historiales y generación de reportes. |

Cada usuario tiene **un solo rol global**. El cargo dentro de un área (`encargado` o `lider`) se deriva del rol global al asignar áreas (`usuarios.controller.js:ROL_AREA`). Por tanto, un usuario no puede ser encargado en un área y líder en otra.

### 4.2 Matriz de permisos verificada

La matriz combina las restricciones del backend (middleware `requireAdmin` / `requireRole` y validaciones en controladores) con las de la interfaz.

| Operación | Admin | Consultor | Encargado | Líder | Control en backend |
|---|:-:|:-:|:-:|:-:|---|
| Iniciar sesión | ✓ | ✓ | ✓ | ✓ | `auth.controller.js:login` |
| Consultar planes, estructura, metas, indicadores, variables, dashboard | ✓ | ✓ | ✓ | ✓ | `verifyToken` |
| Exportar PDF y Excel | ✓ | ✓ | ✓ | ✓ | `verifyToken` |
| Crear, editar, desactivar planes; marcar vigente | ✓ | ✗ | ✗ | ✗ | `requireAdmin` |
| Crear, editar, desactivar áreas, OG, OE, metas, indicadores, variables | ✓ | ✗ | ✗ | ✗ | `requireAdmin` |
| Recalcular indicador; actualizar variables por lote | ✓ | ✗ | ✗ | ✗ | `requireAdmin` |
| Consultar períodos | ✓ | ✓¹ | ✓¹ | ✓¹ | `verifyToken` |
| Crear, editar, activar, cerrar períodos | ✓ | ✗ | ✗ | ✗ | `requireAdmin` |
| Gestionar usuarios y asignar áreas | ✓ | ✗ | ✗ | ✗ | `requireAdmin` |
| Consultar solicitudes | Todas | Todas | Las de su área y las que creó | Las de las áreas que lidera | `solicitudes.controller.js:filtroVisibilidad` |
| Registrar solicitud | ✗ | ✗ | ✓ (su área) | ✗ | `requireRole('area_estrategica')` + `tieneAsignacion` |
| Aprobar o rechazar en etapa de líder | ✗ | ✗ | ✗ | ✓ (su área) | `requireRole('lider_area')` + `tieneAsignacion` |
| Aprobar o rechazar en etapa final | ✓ | ✗ | ✗ | ✗ | `requireAdmin` |

¹ La API lo permite. En la interfaz, la página *Períodos* solo es visible para el Administrador; los demás roles ven el período activo como aviso en *Solicitudes de Cambio*.

---

## 5. Requisitos funcionales

Columnas: **ID**, **Requisito** (lo que el sistema hace), **Actor**, **Implementación** (endpoint y pantalla). Las reglas asociadas están en la matriz de la sección 10.

### 5.1 Autenticación y sesión (AUT)

| ID | Requisito | Actor | Implementación |
|---|---|---|---|
| RF-AUT-01 | El sistema permite iniciar sesión con correo y contraseña; solo usuarios activos. | Todos | `POST /api/auth/login` · `Login.jsx` |
| RF-AUT-02 | Al iniciar sesión, el sistema emite un token JWT con id, correo, rol y nombre, con vigencia `JWT_EXPIRES_IN` (24 h por defecto), y registra `ultimo_acceso`. | Sistema | `auth.controller.js:login` |
| RF-AUT-03 | El sistema restaura la sesión al recargar la página consultando el perfil con el token almacenado. | Sistema | `GET /api/auth/me` · `AuthContext.jsx` |
| RF-AUT-04 | El sistema cierra la sesión a petición del usuario o automáticamente ante una respuesta 401 (token inválido o expirado). | Todos | `Sidebar.jsx` (botón *Cerrar sesión*) · `services/api.js` |
| RF-AUT-05 | El sistema permite cambiar la contraseña propia. **Solo disponible por API; sin pantalla.** | Todos | `PUT /api/auth/change-password` |
| RF-AUT-06 | El sistema permite al administrador registrar usuarios por un endpoint alterno. **Sin uso en la interfaz** (la interfaz usa RF-USR-02). | Admin | `POST /api/auth/register` |

### 5.2 Planes de desarrollo (PLA)

| ID | Requisito | Actor | Implementación |
|---|---|---|---|
| RF-PLA-01 | Listar los planes activos, mostrando primero el vigente. | Todos | `GET /api/planes` · `Planes.jsx` |
| RF-PLA-02 | Crear un plan con nombre, descripción, año de inicio y año de fin. El plan se crea no vigente. | Admin | `POST /api/planes` |
| RF-PLA-03 | Editar un plan. *(Ver limitación L-06.)* | Admin | `PUT /api/planes/:id` |
| RF-PLA-04 | Desactivar un plan (eliminación lógica); no se permite si es el vigente. | Admin | `DELETE /api/planes/:id` |
| RF-PLA-05 | Marcar un plan como vigente; todos los demás dejan de serlo. | Admin | `PUT /api/planes/:id/activar` |
| RF-PLA-06 | Al ingresar, el sistema toma como plan de trabajo el vigente o, si no hay ninguno, el primero de la lista. | Sistema | `PlanContext.jsx:fetchPlanes` |

### 5.3 Estructura del plan (EST)

| ID | Requisito | Actor | Implementación |
|---|---|---|---|
| RF-EST-01 | Mostrar el árbol completo del plan (áreas → OG → OE → metas → indicadores) con el avance de cada nodo, permitiendo expandir y contraer. | Todos | `GET /api/planes/:id/estructura` · `Estructura.jsx` |
| RF-EST-02 | Permitir elegir el plan que se muestra en el árbol (selector propio). | Todos | `Estructura.jsx` |
| RF-EST-03 | Crear un área estratégica (código, nombre, descripción, orden). | Admin | `POST /api/areas` |
| RF-EST-04 | Crear un objetivo general dentro de un área. | Admin | `POST /api/objetivos/generales` |
| RF-EST-05 | Crear un objetivo específico dentro de un objetivo general. | Admin | `POST /api/objetivos/especificos` |
| RF-EST-06 | Editar y desactivar áreas, OG y OE. **Solo por API; sin pantalla.** | Admin | `PUT/DELETE /api/areas/:id`, `/api/objetivos/generales/:id`, `/api/objetivos/especificos/:id` |
| RF-EST-07 | Consultar listados de áreas, OG y OE con su avance promedio, filtrables por plan, área u objetivo. | Todos | `GET /api/areas`, `/api/objetivos/generales`, `/api/objetivos/especificos` |

### 5.4 Metas (MET)

| ID | Requisito | Actor | Implementación |
|---|---|---|---|
| RF-MET-01 | Listar las metas del plan vigente con su objetivo específico, área, línea base, valor meta y avance; buscar por nombre o código. | Todos | `GET /api/metas?plan_id=` · `Metas.jsx` |
| RF-MET-02 | Crear una meta (objetivo específico, código, nombre, descripción, línea base, valor meta, unidad, año). | Admin | `POST /api/metas` · `Metas.jsx`, `Estructura.jsx` |
| RF-MET-03 | Editar una meta. El objetivo específico no se puede cambiar (el backend lo ignora). | Admin | `PUT /api/metas/:id` |
| RF-MET-04 | Desactivar una meta. | Admin | `DELETE /api/metas/:id` |

### 5.5 Indicadores (IND)

| ID | Requisito | Actor | Implementación |
|---|---|---|---|
| RF-IND-01 | Listar los indicadores del plan vigente con semáforo, área, meta, valor actual, valor meta y porcentaje de cumplimiento; buscar por nombre o área; ver fórmula y línea base al expandir. | Todos | `GET /api/indicadores?plan_id=` · `Indicadores.jsx` |
| RF-IND-02 | Crear un indicador (meta, nombre, fórmula, línea base, valor meta, unidad, período de cálculo, descripción). La interfaz ofrece las variables del plan para insertarlas en la fórmula con un clic. | Admin | `POST /api/indicadores` |
| RF-IND-03 | Editar un indicador. La meta asociada no se puede cambiar (el backend la ignora). | Admin | `PUT /api/indicadores/:id` |
| RF-IND-04 | Desactivar un indicador. | Admin | `DELETE /api/indicadores/:id` |
| RF-IND-05 | Recalcular un indicador: evaluar su fórmula con los valores actuales de todas las variables activas del plan, calcular el cumplimiento, guardar el resultado y registrar una entrada en el historial con la copia de las variables usadas. | Admin | `POST /api/indicadores/:id/recalcular` |
| RF-IND-06 | Consultar los últimos 50 cálculos de un indicador (fecha, período, valor, cumplimiento). | Todos | `GET /api/indicadores/:id/historico` |
| RF-IND-07 | Consultar el detalle de un indicador con las variables disponibles del plan. **Sin uso en la interfaz.** | Todos | `GET /api/indicadores/:id` |

### 5.6 Variables (VAR)

| ID | Requisito | Actor | Implementación |
|---|---|---|---|
| RF-VAR-01 | Listar las variables del plan vigente (nombre, descripción, valor actual, unidad); buscar por nombre o descripción. | Todos | `GET /api/variables?plan_id=` · `Variables.jsx` |
| RF-VAR-02 | Crear una variable (nombre sin espacios, descripción, valor inicial, unidad). El nombre es único por plan. | Admin | `POST /api/variables` |
| RF-VAR-03 | Editar una variable (descripción, valor, unidad). El nombre no se puede modificar desde la interfaz. Si el valor cambia, se registra en el historial. | Admin | `PUT /api/variables/:id` |
| RF-VAR-04 | Editar el valor en línea y guardarlo individualmente. **No recalcula indicadores.** | Admin | `PUT /api/variables/:id` |
| RF-VAR-05 | Editar varios valores en línea y guardarlos en lote; el sistema registra el historial y **recalcula todos los indicadores activos del plan** en una sola transacción. | Admin | `POST /api/variables/actualizar-lote` |
| RF-VAR-06 | Desactivar una variable. | Admin | `DELETE /api/variables/:id` |
| RF-VAR-07 | Consultar los últimos 50 cambios de valor de una variable con fecha, usuario y observación. | Todos | `GET /api/variables/historico/:id` |

### 5.7 Tablero de control (DSH)

| ID | Requisito | Actor | Implementación |
|---|---|---|---|
| RF-DSH-01 | Mostrar KPIs del plan vigente: avance global, total de áreas, total de indicadores, indicadores en meta, en progreso y en riesgo. | Todos | `GET /api/dashboard/:plan_id` · `Dashboard.jsx` |
| RF-DSH-02 | Mostrar gráfica de barras del avance por área, gráfica de dona por estado y gráfica de línea de evolución mensual (promedio del historial de cálculos, hasta 12 meses). | Todos | ídem |
| RF-DSH-03 | Mostrar los 5 indicadores con mayor cumplimiento y los 5 con menor cumplimiento. | Todos | ídem |
| RF-DSH-04 | Mostrar el avance detallado por área con barra de progreso. | Todos | ídem |

### 5.8 Reportes (REP)

| ID | Requisito | Actor | Implementación |
|---|---|---|---|
| RF-REP-01 | Seleccionar un plan (selector propio) y ver una vista previa con KPIs, avance por área y listas de indicadores destacados y con bajo avance. | Todos | `Reportes.jsx` (usa `GET /api/dashboard/:plan_id`) |
| RF-REP-02 | Exportar un PDF con: KPIs, barras de avance por área, detalle de indicadores agrupados por área (meta, fórmula, línea base, meta, actual, unidad, OE, OG, período, semáforo) y tabla de variables. | Todos | `GET /api/reportes/pdf/:plan_id` |
| RF-REP-03 | Exportar un Excel con cuatro hojas: *Resumen*, *Indicadores*, *Jerarquía* y *Variables*, con colores de semáforo. | Todos | `GET /api/reportes/excel/:plan_id` |

### 5.9 Usuarios y responsables por área (USR)

| ID | Requisito | Actor | Implementación |
|---|---|---|---|
| RF-USR-01 | Listar todos los usuarios con rol, áreas asignadas, estado y último acceso. | Admin | `GET /api/usuarios` · `Usuarios.jsx` |
| RF-USR-02 | Crear un usuario (nombre, correo, contraseña, rol) y, si es Encargado o Líder, asignarle áreas del plan vigente. | Admin | `POST /api/usuarios` |
| RF-USR-03 | Editar un usuario (datos, rol, estado, contraseña opcional, áreas). | Admin | `PUT /api/usuarios/:id` |
| RF-USR-04 | Desactivar un usuario y liberar sus cargos en las áreas; no se permite desactivar al propio usuario. | Admin | `DELETE /api/usuarios/:id` |
| RF-USR-05 | Mostrar el cuadro *Responsables por área estratégica* con el encargado y el líder de cada área del plan vigente, señalando las áreas sin asignar. | Admin | `Usuarios.jsx` |
| RF-USR-06 | Garantizar un solo encargado y un solo líder por área, mostrando como no disponibles las áreas ya ocupadas. | Sistema | `usuarios.controller.js:asignarAreas`; índice `uk_area_rol` |
| RF-USR-07 | Consultar las áreas asignadas al usuario autenticado. | Todos | `GET /api/usuarios/mis-areas` |

### 5.10 Períodos de seguimiento (PER)

| ID | Requisito | Actor | Implementación |
|---|---|---|---|
| RF-PER-01 | Listar los períodos del plan vigente con estado, fechas, duración y creador. | Admin | `GET /api/periodos?plan_id=` · `Periodos.jsx` |
| RF-PER-02 | Crear un período (nombre, fecha de inicio, fecha de cierre) en estado *Programado*, con duración entre 14 y 21 días. | Admin | `POST /api/periodos` |
| RF-PER-03 | Editar un período solo mientras esté *Programado*. | Admin | `PUT /api/periodos/:id` |
| RF-PER-04 | Activar un período *Programado*; solo un período activo por plan. | Admin | `PUT /api/periodos/:id/activar` |
| RF-PER-05 | Cerrar un período *Activo*. Un período cerrado no se puede reactivar. | Admin | `PUT /api/periodos/:id/cerrar` |
| RF-PER-06 | Consultar el período activo de un plan e indicar si la fecha actual está dentro de su rango. **Sin uso en la interfaz.** | Todos | `GET /api/periodos/activo` |

### 5.11 Solicitudes de cambio (SOL)

| ID | Requisito | Actor | Implementación |
|---|---|---|---|
| RF-SOL-01 | Listar las solicitudes visibles para el usuario según su rol, con filtros por estado y contador por estado; abrir por defecto la bandeja *Por revisar* (Líder: *Pendiente líder*; Administrador: *Pendiente administrador*). | Todos | `GET /api/solicitudes` · `Solicitudes.jsx` |
| RF-SOL-02 | Mostrar si hay un período activo (aviso verde con fechas) o no (aviso amarillo). | Todos | `Solicitudes.jsx` |
| RF-SOL-03 | Registrar una solicitud: variable de su área, nuevo valor, justificación y de 1 a 10 documentos soporte (máx. 10 MB c/u, formatos permitidos). Queda en *Pendiente líder*. | Encargado | `POST /api/solicitudes` (multipart) |
| RF-SOL-04 | Consultar el detalle de una solicitud: etapas, valores, justificación, observaciones, adjuntos e historial de acciones. | Todos (según visibilidad) | `GET /api/solicitudes/:id` |
| RF-SOL-05 | Descargar un documento soporte a través de la API autenticada. | Todos (según visibilidad) | `GET /api/solicitudes/:id/adjuntos/:adjuntoId` |
| RF-SOL-06 | Aprobar en etapa de líder (observación opcional) → *Pendiente administrador*. | Líder | `PUT /api/solicitudes/:id/lider/aprobar` |
| RF-SOL-07 | Rechazar en etapa de líder (observación obligatoria) → *Rechazada por el líder*. | Líder | `PUT /api/solicitudes/:id/lider/rechazar` |
| RF-SOL-08 | Aprobar en etapa final (observación opcional) → *Aprobada y aplicada*: se actualiza la variable, se registra su historial, se recalculan todos los indicadores del plan y se registra la acción, en una sola transacción y una sola vez. | Admin | `PUT /api/solicitudes/:id/aprobar` |
| RF-SOL-09 | Rechazar en etapa final (observación obligatoria) → *Rechazada por el administrador*, sin cambiar la variable. | Admin | `PUT /api/solicitudes/:id/rechazar` |
| RF-SOL-10 | Registrar en el historial de la solicitud cada acción con usuario, rol, fecha, estado anterior, estado nuevo, observación y detalle. | Sistema | `solicitudes.controller.js:registrarHistorial` |

---

## 6. Requisitos no funcionales

La columna **Estado** indica si el requisito está verificado en el código (✔), parcialmente (◐) o no se pudo confirmar (?).

| ID | Categoría | Requisito | Evidencia | Estado |
|---|---|---|---|:-:|
| RNF-01 | Seguridad | Las contraseñas se almacenan con hash bcrypt de costo 10. | `auth.controller.js`, `usuarios.controller.js` | ✔ |
| RNF-02 | Seguridad | Todas las rutas de la API, salvo `POST /api/auth/login` y `GET /api/health`, exigen token JWT válido. | `verifyToken` en cada archivo de rutas | ✔ |
| RNF-03 | Seguridad | Las operaciones de escritura se restringen por rol en el backend, no solo en la interfaz. | `requireAdmin`, `requireRole` | ✔ |
| RNF-04 | Seguridad | Las restricciones por área se verifican en cada petición contra `usuario_area` (no dependen del token). | `tieneAsignacion`, `filtroVisibilidad` | ✔ |
| RNF-05 | Seguridad | CORS restringido al origen definido en `CLIENT_URL`. | `server/index.js` | ✔ |
| RNF-06 | Seguridad | Los documentos soporte se guardan con nombre aleatorio y se descargan por una ruta autenticada que verifica visibilidad. La carpeta `/uploads` también se publica como estática sin autenticación. | `solicitudes.routes.js`; `server/index.js:17` | ◐ |
| RNF-07 | Seguridad | Un usuario desactivado no puede iniciar sesión; un token ya emitido sigue siendo válido hasta expirar (no se consulta el estado en cada petición). | `auth.controller.js:login`; `middleware/auth.js` | ◐ |
| RNF-08 | Integridad | Las operaciones compuestas (activar plan, actualización por lote, registro y resolución de solicitudes, gestión de usuarios) se ejecutan en transacciones. | Controladores correspondientes | ✔ |
| RNF-09 | Integridad | La aprobación final se aplica una sola vez aun con peticiones concurrentes (bloqueo `FOR UPDATE` y actualización condicional). | `solicitudes.controller.js:aprobar` | ✔ |
| RNF-10 | Integridad | Integridad referencial mediante llaves foráneas y restricciones únicas en MySQL (InnoDB). | `sigepu_completo.sql` | ✔ |
| RNF-11 | Auditoría | Se conserva el historial de valores de variables, de cálculos de indicadores (con copia de variables) y de acciones sobre solicitudes. | Tablas `variable_historico`, `indicador_historico`, `solicitud_historial` | ✔ |
| RNF-12 | Conservación | Las entidades del plan y los usuarios se desactivan en lugar de borrarse. | Controladores `remove` | ✔ |
| RNF-13 | Usabilidad | Interfaz en español, mensajes de confirmación y error mediante notificaciones emergentes, confirmación previa a desactivar. | Páginas de `client/src/pages` | ✔ |
| RNF-14 | Usabilidad | Diseño adaptable a distintos anchos de pantalla (clases responsivas de Tailwind). | Páginas | ✔ |
| RNF-15 | Compatibilidad | Navegadores modernos compatibles con React 18 y ES Modules. No hay pruebas de compatibilidad documentadas. | `client/package.json` | ? |
| RNF-16 | Rendimiento | Pool de 10 conexiones a MySQL. No hay requisitos de tiempos de respuesta ni pruebas de carga documentadas. | `config/db.js` | ? |
| RNF-17 | Portabilidad | Ejecución sobre Node.js ≥ 18 y MySQL ≥ 8.0, en desarrollo (Vite + nodemon) o producción (PM2 + Nginx). | `README.md`, `guia_instalacion_servidor.md` | ✔ |
| RNF-18 | Mantenibilidad | Separación en capas (rutas → controladores → base de datos) y frontend por páginas y contextos. No existen pruebas automatizadas. | Estructura del proyecto | ◐ |
| RNF-19 | Codificación | Base de datos y conexión en `utf8mb4`. | `sigepu_completo.sql`, `config/db.js` | ✔ |
| RNF-20 | Carga de archivos | Máximo 10 archivos por solicitud, 10 MB por archivo, extensiones permitidas definidas. | `solicitudes.routes.js` | ✔ |

---

## 7. Casos de uso

### 7.1 Diagrama general

```mermaid
flowchart LR
    ADM([Administrador])
    CON([Consultor])
    ENC([Encargado de Área])
    LID([Líder de Área])

    subgraph SIGEPU
      CU01[CU-01 Iniciar y cerrar sesión]
      CU02[CU-02 Gestionar planes]
      CU03[CU-03 Construir la estructura del plan]
      CU04[CU-04 Gestionar indicadores]
      CU05[CU-05 Gestionar y actualizar variables]
      CU06[CU-06 Gestionar períodos de seguimiento]
      CU07[CU-07 Registrar solicitud de cambio]
      CU08[CU-08 Revisar solicitud - líder]
      CU09[CU-09 Aprobación final de solicitud]
      CU10[CU-10 Consultar tablero y estructura]
      CU11[CU-11 Exportar reportes]
      CU12[CU-12 Gestionar usuarios y responsables]
      CU13[CU-13 Consultar solicitudes e historial]
    end

    ADM --- CU01 & CU02 & CU03 & CU04 & CU05 & CU06 & CU09 & CU10 & CU11 & CU12 & CU13
    CON --- CU01 & CU10 & CU11 & CU13
    ENC --- CU01 & CU07 & CU10 & CU11 & CU13
    LID --- CU01 & CU08 & CU10 & CU11 & CU13
```

### 7.2 Especificación de casos de uso

#### CU-01 Iniciar y cerrar sesión
| Elemento | Descripción |
|---|---|
| Actores | Todos |
| Precondición | El usuario existe y está activo. |
| Flujo principal | 1. El usuario ingresa correo y contraseña en `/login`. 2. El sistema verifica las credenciales. 3. El sistema emite el token, lo guarda en el navegador y muestra el *Dashboard*. |
| Flujos alternos | 2a. Credenciales inválidas o usuario inactivo → mensaje *Credenciales inválidas*. · Cierre: el usuario pulsa *Cerrar sesión* en la barra lateral; o el token expira y, en la siguiente petición, el sistema redirige a `/login`. |
| Postcondición | Se actualiza `ultimo_acceso`. |
| Requisitos | RF-AUT-01 a RF-AUT-04 |

#### CU-02 Gestionar planes
| Elemento | Descripción |
|---|---|
| Actor | Administrador |
| Flujo principal | 1. Abre *Planes*. 2. Crea un plan (nombre, descripción, años). 3. Pulsa *Activar este plan* en la tarjeta deseada. 4. El sistema marca ese plan como vigente y desmarca los demás. |
| Flujos alternos | Editar (ícono lápiz) — ver L-06. · Eliminar (ícono papelera, solo en planes no vigentes) → desactivación lógica. |
| Requisitos | RF-PLA-01 a RF-PLA-06 |

#### CU-03 Construir la estructura del plan
| Elemento | Descripción |
|---|---|
| Actor | Administrador |
| Precondición | Existe un plan. |
| Flujo principal | 1. Abre *Estructura PDU* y elige el plan. 2. Pulsa *Nueva Área* y registra código, orden, nombre y descripción. 3. En el área, pulsa *+* o *Nuevo Objetivo General*. 4. En el OG, *Nuevo Objetivo Específico*. 5. En el OE, *Nueva Meta* (código, año, nombre, descripción, línea base, valor meta, unidad). |
| Flujos alternos | Las metas también se crean, editan y desactivan en *Metas*. |
| Requisitos | RF-EST-01 a RF-EST-05, RF-MET-01 a RF-MET-04 |

#### CU-04 Gestionar indicadores
| Elemento | Descripción |
|---|---|
| Actor | Administrador |
| Precondición | Existen metas y, para que la fórmula se pueda calcular, variables en el plan vigente. |
| Flujo principal | 1. Abre *Indicadores* → *Nuevo Indicador*. 2. Elige la meta, escribe el nombre y compone la fórmula (puede insertar variables con un clic). 3. Registra línea base, valor meta, unidad, período y descripción. 4. Guarda. 5. Pulsa *Recalcular* para obtener el valor y el cumplimiento. |
| Flujos alternos | 5a. La fórmula usa un nombre inexistente o es inválida → mensaje *Error en fórmula "…": …* y no se guarda el cálculo. |
| Requisitos | RF-IND-01 a RF-IND-06 |

#### CU-05 Gestionar y actualizar variables
| Elemento | Descripción |
|---|---|
| Actor | Administrador |
| Flujo principal (lote) | 1. Abre *Variables*. 2. Hace clic en el valor de una o varias variables y lo modifica. 3. Pulsa *Guardar N cambios*. 4. El sistema actualiza los valores, registra el historial y recalcula todos los indicadores del plan. |
| Flujo alterno (individual) | 3a. Pulsa el ícono de guardar de la fila → el valor se actualiza y se registra en el historial, **sin recalcular** indicadores. |
| Otros | Crear, editar (descripción, valor, unidad) y desactivar variables; consultar historial. |
| Requisitos | RF-VAR-01 a RF-VAR-07 |

#### CU-06 Gestionar períodos de seguimiento
| Elemento | Descripción |
|---|---|
| Actor | Administrador |
| Flujo principal | 1. Abre *Períodos* → *Nuevo Período*. 2. Registra nombre, fecha de inicio y de cierre (14 a 21 días). 3. Pulsa *Activar*. 4. Al terminar la ventana, pulsa *Cerrar*. |
| Flujos alternos | Duración fuera de rango → mensaje con los días indicados. · Ya existe un período activo → *Ya existe un período activo para este plan*. |
| Postcondición | Con período activo y fecha dentro del rango, los encargados pueden registrar solicitudes. |
| Requisitos | RF-PER-01 a RF-PER-05 |

#### CU-07 Registrar solicitud de cambio
| Elemento | Descripción |
|---|---|
| Actor | Encargado de Área |
| Precondiciones | Período activo y fecha actual dentro de su rango; el usuario es encargado del área de la variable; la variable tiene área asignada; el área tiene un líder activo; no hay otra solicitud en trámite de la misma variable en el período. |
| Flujo principal | 1. Abre *Solicitudes de Cambio* → *Nueva Solicitud*. 2. Elige la variable (solo las de su área; se muestra su valor actual). 3. Escribe el nuevo valor y la justificación. 4. Adjunta de 1 a 10 documentos. 5. Pulsa *Enviar a revisión del líder*. |
| Flujos alternos | Cada precondición incumplida produce el mensaje correspondiente (ver Documento 3, sección 9). |
| Postcondición | Solicitud en *Pendiente líder*, con adjuntos e historial *Solicitud registrada*. |
| Requisitos | RF-SOL-02, RF-SOL-03, RF-SOL-10 |

#### CU-08 Revisar solicitud (Líder de Área)
| Elemento | Descripción |
|---|---|
| Actor | Líder de Área |
| Precondición | Solicitud en *Pendiente líder* de un área que el usuario lidera. |
| Flujo principal | 1. Abre *Solicitudes de Cambio* (bandeja *Por revisar*). 2. Abre el detalle y descarga los soportes. 3. Pulsa *Aprobar* (observación opcional). 4. La solicitud pasa a *Pendiente administrador*. |
| Flujo alterno | 3a. Pulsa *Rechazar* y escribe la observación obligatoria → *Rechazada por el líder* (estado final). |
| Requisitos | RF-SOL-04 a RF-SOL-07 |

#### CU-09 Aprobación final de solicitud
| Elemento | Descripción |
|---|---|
| Actor | Administrador |
| Precondición | Solicitud en *Pendiente administrador* no aplicada; la variable sigue activa. |
| Flujo principal | 1. Abre la bandeja *Por revisar*. 2. Revisa detalle, observación del líder y soportes. 3. Pulsa *Aprobar*. 4. El sistema actualiza la variable, registra su historial, recalcula todos los indicadores del plan y cierra la solicitud como *Aprobada y aplicada*. |
| Flujo alterno | 3a. *Rechazar* con observación obligatoria → *Rechazada por el administrador*. |
| Requisitos | RF-SOL-08 a RF-SOL-10 |

#### CU-10 Consultar tablero y estructura
Todos los roles consultan *Dashboard*, *Estructura PDU*, *Indicadores*, *Metas* y *Variables* en modo lectura (solo el Administrador ve los botones de edición). Requisitos RF-DSH-01 a RF-DSH-04, RF-EST-01, RF-MET-01, RF-IND-01, RF-IND-06, RF-VAR-01, RF-VAR-07.

#### CU-11 Exportar reportes
Todos los roles abren *Reportes*, eligen el plan y pulsan *Exportar PDF* o *Exportar Excel*. Requisitos RF-REP-01 a RF-REP-03.

#### CU-12 Gestionar usuarios y responsables
| Elemento | Descripción |
|---|---|
| Actor | Administrador |
| Flujo principal | 1. Abre *Usuarios* → *Nuevo Usuario*. 2. Registra nombre, correo, contraseña (mín. 6 caracteres en la interfaz) y rol. 3. Si el rol es Encargado o Líder, marca las áreas del plan vigente (las ocupadas aparecen deshabilitadas). 4. Guarda. |
| Flujos alternos | Correo repetido → *Email ya registrado*. · Área ocupada → *Ya hay un encargado/líder asignado en: …*. · Desactivar (papelera) → libera los cargos. |
| Requisitos | RF-USR-01 a RF-USR-06 |

#### CU-13 Consultar solicitudes e historial
Todos los roles consultan las solicitudes que les son visibles, filtran por estado y abren el detalle con la barra de etapas y el historial. Requisitos RF-SOL-01, RF-SOL-04, RF-SOL-05.

---

## 8. Entradas, procesos y salidas principales

| Proceso | Entradas | Procesamiento | Salidas |
|---|---|---|---|
| Autenticación | Correo, contraseña | Verificación bcrypt; emisión de JWT | Token, datos del usuario, `ultimo_acceso` |
| Construcción del plan | Datos de plan, áreas, OG, OE, metas | Inserción con relación padre-hijo | Jerarquía del plan |
| Definición de indicadores | Meta, fórmula, línea base, valor meta | Almacenamiento (sin validar fórmula) | Indicador con valor 0 y cumplimiento 0 hasta el primer cálculo |
| Cálculo de indicadores | Fórmula, valores de variables activas del plan, línea base, valor meta | `evaluateFormula` (mathjs) y `calculateCompliance` | `valor_actual`, `porcentaje_cumplimiento`, fila en `indicador_historico` |
| Actualización directa de variables | Nuevos valores, (periodo y observación por API) | Actualización y registro de historial; recálculo solo en lote | `valor_actual`, `variable_historico`, indicadores recalculados (lote) |
| Solicitud de cambio | Período, variable, valor propuesto, justificación, archivos | Validaciones de período, área, líder, duplicidad; almacenamiento de archivos | Solicitud *Pendiente líder*, adjuntos, historial |
| Revisión del líder | Decisión, observación | Validación de asignación y estado | Estado *Pendiente administrador* o *Rechazada por el líder*; historial |
| Aprobación final | Decisión, observación | Bloqueo, aplicación única, recálculo | Variable actualizada, historiales, indicadores recalculados, estado final |
| Tablero | Plan | Agregaciones SQL | KPIs, series de gráficas, listas top/riesgo |
| Reportes | Plan | Consultas y generación PDFKit / ExcelJS | Archivos `reporte-plan-{id}.pdf` / `.xlsx` |

---

## 9. Dependencias y restricciones del sistema

### 9.1 Dependencias técnicas

| Dependencia | Uso | Fuente |
|---|---|---|
| Node.js ≥ 18 | Ejecución del backend y del build del frontend | `README.md` |
| MySQL ≥ 8.0 | Persistencia (requiere tipo `JSON`, `utf8mb4`) | `sigepu_completo.sql` |
| Express 4, mysql2 3, jsonwebtoken 9, bcryptjs 2, mathjs 12, PDFKit 0.14, ExcelJS 4, multer 2, cors, dotenv | Backend | `server/package.json` |
| React 18, React Router 6, Axios 1, Chart.js 4, Tailwind 3, Vite 5, lucide-react, react-hot-toast | Frontend | `client/package.json` |
| Sistema de archivos del servidor | Almacenamiento de documentos soporte en `server/uploads/` | `solicitudes.routes.js` |

### 9.2 Restricciones de funcionamiento

| # | Restricción |
|---|---|
| R-01 | Solo un plan puede estar vigente a la vez. Las pantallas de gestión trabajan sobre ese plan. |
| R-02 | Solo un período puede estar activo por plan. |
| R-03 | Cada área tiene como máximo un encargado y un líder. |
| R-04 | Los nombres de variables son únicos dentro del plan y deben coincidir exactamente (mayúsculas incluidas) con los usados en las fórmulas. |
| R-05 | Las solicitudes solo se registran con período activo y fecha actual dentro del rango del período. |
| R-06 | La comparación de fechas del período usa la fecha UTC del servidor (`toISOString`); en Colombia (UTC−5) puede adelantar un día a partir de las 19:00 hora local. Ver Documento 3, H-11. |
| R-07 | Los documentos soporte dependen del disco local del servidor; deben incluirse en los respaldos. |
| R-08 | No hay integración con sistemas externos; toda la información se registra manualmente en SIGEPU. |

---

## 10. Matriz de trazabilidad

Relaciona cada grupo de requisitos con su implementación y con las reglas del Documento 3.

| Requisito | Backend (ruta → controlador) | Frontend | Reglas (Doc. 3) |
|---|---|---|---|
| RF-AUT-01..04 | `auth.routes` → `auth.controller` · `middleware/auth.js` | `Login.jsx`, `AuthContext.jsx`, `api.js`, `Sidebar.jsx` | RN-01, RV-01, RP-01, RP-02 |
| RF-AUT-05 | `auth.controller:changePassword` | — | RV-02 |
| RF-PLA-01..06 | `planes.routes` → `planes.controller` | `Planes.jsx`, `PlanContext.jsx` | RN-02, RN-03, RV-03, RE-01, H-01 |
| RF-EST-01..07 | `planes.controller:getEstructura`, `areas.controller`, `objetivos.controller` | `Estructura.jsx` | RV-04, RV-05, RM-01, RM-02 |
| RF-MET-01..04 | `metas.controller` | `Metas.jsx`, `Estructura.jsx` | RV-06, RM-02 |
| RF-IND-01..07 | `indicadores.controller`, `utils/formulaEngine.js` | `Indicadores.jsx` | RV-07, RC-01 a RC-05, RM-03, H-02 |
| RF-VAR-01..07 | `variables.controller` | `Variables.jsx` | RN-04, RV-08, RC-06, RM-04, H-03 |
| RF-DSH-01..04 | `dashboard.controller` | `Dashboard.jsx`, `KpiCard.jsx`, `ProgressBar.jsx` | RC-03, RC-07, RC-08, H-06 |
| RF-REP-01..03 | `reportes.controller` | `Reportes.jsx` | RC-03, RC-07 |
| RF-USR-01..07 | `usuarios.controller` | `Usuarios.jsx` | RN-05 a RN-08, RV-09, RP-03 |
| RF-PER-01..06 | `periodos.controller` | `Periodos.jsx` | RN-09, RV-10, RE-02 |
| RF-SOL-01..10 | `solicitudes.routes` (multer) → `solicitudes.controller` | `Solicitudes.jsx` | RN-10 a RN-15, RV-11, RV-12, RE-03, RP-04 a RP-06, RM-05 |

---

## 11. Aspectos no confirmados

Los siguientes puntos no pueden determinarse a partir del código ni de la documentación disponible y requieren información de la institución:

1. **Normativa y procedimiento institucional** que regula la formulación y el seguimiento del Plan de Desarrollo (acuerdos, resoluciones, procedimientos del sistema de gestión de calidad).
2. **Periodicidad oficial** de los períodos de seguimiento. La interfaz indica que se habilitan *cada 6 meses*, pero el sistema no lo controla.
3. **Dependencias y cargos reales** que ejercen los roles de Encargado, Líder y Administrador.
4. **Volumen esperado** de usuarios, indicadores y solicitudes, necesario para fijar requisitos de rendimiento.
5. **Uso del campo "período de cálculo"** de los indicadores (anual, semestral, trimestral, mensual): es solo descriptivo; el sistema no programa cálculos según ese valor.
6. **Criterios de ponderación** entre indicadores, metas y áreas: el sistema usa promedios simples; no consta si la institución requiere ponderar.

---

## 12. Anexo A. Evaluación de la documentación previa

Se revisaron los documentos existentes en `docs/` y el `README.md`. Se conservan sin modificar; los cinco documentos nuevos los complementan y, donde hay diferencias con el código, prevalece lo aquí descrito.

| Documento | Contenido útil aprovechado | Diferencias con el código actual |
|---|---|---|
| `README.md` | Requisitos de instalación, scripts, usuarios de prueba, flujo de solicitudes | La tabla *Roles de usuario* solo menciona Administrador y Consultor. La tabla *Páginas* omite `/planes`, `/periodos` y `/solicitudes`. |
| `docs/arquitectura_y_metodologia.md` | Arquitectura, stack, modelo de datos, flujo de aprobación, endpoints | Afirma que el sistema valida la fórmula antes de guardar (no ocurre, ver L-05). Indica que los guards redirigen a `/login` (redirigen a `/`). No menciona la regla de duración 14–21 días de los períodos. |
| `docs/manual_usuario.md` | Estructura general del manual, estados de solicitud, preguntas frecuentes | Describe un selector de plan en la barra superior (no existe). Describe *Cambiar contraseña* desde el perfil (no hay pantalla). Indica cerrar sesión desde el ícono de perfil (el botón está en la barra lateral). Indica que el Excel tiene hojas por área (tiene 4 hojas fijas). Indica que el administrador puede asignar variables a un área (no hay pantalla). Indica 4 tarjetas KPI en el Dashboard (son 6). Indica que la página *Estructura* tiene iconos de estado por indicador y que *Metas* permite crear áreas (no). Omite la regla de 14–21 días. |
| `docs/guia_instalacion_servidor.md` | Despliegue completo en producción | Coherente con el código. Se referencia desde el Documento 4. |

*Fin del Documento 1.*
