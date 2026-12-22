# SIGEPU — Sistema de Gestión del Plan de Desarrollo Universitario
## Documento 3. Reglas de Negocio y Reglas de Validación del Sistema

| Campo | Valor |
|---|---|
| Institución | Universidad de Cartagena |
| Versión del documento | 1.0 |
| Fecha | Diciembre de 2026 |
| Documentos relacionados | 01_Especificacion_de_Requisitos.md · 04_Manual_Tecnico_del_Sistema.md |

---

## Índice

1. [Introducción y convenciones](#1-introducción-y-convenciones)
2. [Reglas de negocio (RN)](#2-reglas-de-negocio-rn)
3. [Validaciones de campos y formularios (RV)](#3-validaciones-de-campos-y-formularios-rv)
4. [Restricciones sobre los datos (RD)](#4-restricciones-sobre-los-datos-rd)
5. [Validaciones entre módulos (RM)](#5-validaciones-entre-módulos-rm)
6. [Condiciones para crear, editar, eliminar y consultar (RP)](#6-condiciones-para-crear-editar-eliminar-y-consultar-rp)
7. [Estados y transiciones (RE)](#7-estados-y-transiciones-re)
8. [Cálculos y operaciones automáticas (RC)](#8-cálculos-y-operaciones-automáticas-rc)
9. [Mensajes de error, advertencias y condiciones que impiden continuar](#9-mensajes-de-error-advertencias-y-condiciones-que-impiden-continuar)
10. [Hallazgos: comportamientos que difieren de lo esperado](#10-hallazgos-comportamientos-que-difieren-de-lo-esperado)

---

## 1. Introducción y convenciones

Este documento recoge las reglas que condicionan el funcionamiento de SIGEPU, extraídas del código fuente. Cada regla tiene:

- **ID** único con prefijo según su tipo: RN (negocio), RV (validación de campos), RD (restricción de datos), RM (entre módulos), RP (permisos y operaciones), RE (estados), RC (cálculos).
- **Descripción**.
- **Condición de ejecución**: cuándo se evalúa.
- **Resultado esperado**: qué hace el sistema.
- **Ubicación**: capa y archivo. *BE* = backend (`server/`), *FE* = frontend (`client/src/`), *BD* = base de datos (`base_de_datos/sigepu_completo.sql`).

Una regla aplicada solo en el frontend se puede evitar llamando a la API directamente; por eso se indica siempre la capa.

---

## 2. Reglas de negocio (RN)

| ID | Descripción | Condición de ejecución | Resultado esperado | Ubicación |
|---|---|---|---|---|
| RN-01 | Solo los usuarios activos pueden iniciar sesión. | `POST /api/auth/login` | Si el usuario no existe o `activo = FALSE`: 401 *Credenciales inválidas* (mismo mensaje que contraseña errónea). | BE `auth.controller.js:login` |
| RN-02 | Solo un plan puede estar vigente. | Activar un plan | En una transacción, se desmarcan todos los planes activos y se marca el elegido. Si el plan no existe o está inactivo: 404. | BE `planes.controller.js:activar` |
| RN-03 | El plan vigente no se puede eliminar. | Desactivar un plan | 400 *No se puede eliminar el plan activo. Activa otro plan primero.* La interfaz oculta el botón eliminar en el plan vigente. | BE `planes.controller.js:remove` · FE `Planes.jsx` |
| RN-04 | El nombre de la variable identifica la variable dentro de las fórmulas; es único por plan y no contiene espacios. | Crear variable | FE reemplaza cada espacio por `_` mientras se escribe. BD rechaza duplicados (`uk_var_plan_nombre`) → 409 *Ya existe una variable con ese nombre en este plan*. FE deshabilita el nombre al editar. | FE `Variables.jsx` · BE `variables.controller.js:create` · BD |
| RN-05 | Cada área estratégica tiene como máximo un encargado y un líder. | Crear o editar usuario con áreas | Si otra persona ocupa el cargo: 409 *Ya hay un {encargado/líder} asignado en: Área (Usuario)*. FE deshabilita las áreas ocupadas por usuarios activos y muestra *— asignada a …*. BD: `uk_area_rol`. | BE `usuarios.controller.js:asignarAreas` · FE `Usuarios.jsx` · BD |
| RN-06 | El cargo en el área se deriva del rol global: Encargado de Área → `encargado`; Líder de Área → `lider`. Administrador y Consultor no reciben áreas. | Crear o editar usuario | Para roles sin cargo de área se eliminan todas sus asignaciones. Un usuario no puede tener dos cargos en la misma área (`uk_usuario_area`). | BE `usuarios.controller.js:ROL_AREA` · BD |
| RN-07 | Al desactivar un usuario se liberan sus cargos. | Desactivar (papelera) o editar con estado Inactivo | Se borran sus filas en `usuario_area`; su nombre se conserva en historiales. | BE `usuarios.controller.js:remove`, `asignarAreas` |
| RN-08 | Un administrador no puede desactivarse a sí mismo. | Desactivar usuario | FE: *No puedes desactivar tu propio usuario*. BE: 400 *No puedes eliminar tu propio usuario*. | FE `Usuarios.jsx` · BE `usuarios.controller.js:remove` |
| RN-09 | Solo un período de seguimiento puede estar activo por plan. | Activar período | 400 *Ya existe un período activo para este plan*. | BE `periodos.controller.js:activar` |
| RN-10 | Las solicitudes solo se registran durante un período activo y con la fecha actual dentro de su rango (inclusive). | Registrar solicitud | Período inexistente o no activo: 400 *No existe un período de seguimiento activo con ese ID*. Fuera de fechas: 400 *El período de reporte está fuera de las fechas habilitadas*. FE deshabilita *Nueva Solicitud* si no hay período activo (no evalúa fechas). | BE `solicitudes.controller.js:create` · FE `Solicitudes.jsx` |
| RN-11 | El encargado solo registra solicitudes de variables cuya área tiene asignada como encargado. | Registrar solicitud | 403 *Solo puede registrar solicitudes de variables de su área estratégica*. FE solo lista variables de sus áreas. | BE `solicitudes.controller.js:create` (`tieneAsignacion`) · FE `Solicitudes.jsx:init` |
| RN-12 | No se registra una solicitud si el área de la variable no tiene un líder activo. | Registrar solicitud | 409 *El área no tiene un líder asignado. Contacte al administrador.* | BE `solicitudes.controller.js:create` |
| RN-13 | Solo puede haber una solicitud en trámite (*Pendiente líder* o *Pendiente administrador*) por variable y período. | Registrar solicitud | 409 *Ya existe una solicitud en trámite para esta variable en el período actual*. Una solicitud rechazada no bloquea registrar otra. | BE `solicitudes.controller.js:create` |
| RN-14 | El valor de una variable reportada por un área solo cambia cuando el Administrador aprueba la solicitud. La aprobación del líder no modifica la variable. | Aprobación del líder / del administrador | Líder: solo cambia el estado. Administrador: actualiza la variable. (El Administrador conserva además la edición directa, RP-07.) | BE `solicitudes.controller.js` |
| RN-15 | Una solicitud se aplica una sola vez. | Aprobación final | Bloqueo `SELECT … FOR UPDATE`; actualización condicional `WHERE estado = 'pendiente_admin' AND aplicada_en IS NULL`. Si no afecta exactamente una fila: 409 *La solicitud ya fue aplicada*. | BE `solicitudes.controller.js:aprobar` |
| RN-16 | El área de la solicitud se fija al registrarla. | Registrar solicitud | Se guarda `area_id` de la variable en ese momento; si luego la variable cambia de área, la solicitud sigue con el líder original. | BE `solicitudes.controller.js:create` |
| RN-17 | El valor anterior se captura automáticamente al registrar. | Registrar solicitud | `valor_anterior = variables.valor_actual` del momento. En la aprobación se guarda además el valor real previo a aplicar (`valor_anterior_real`). | BE `solicitudes.controller.js:create`, `aprobar` |
| RN-18 | Las solicitudes rechazadas no se reabren ni se editan. | — | No existe operación de edición, retiro ni reapertura. El encargado registra una nueva. | BE (ausencia de endpoint) |
| RN-19 | Cerrar un período no afecta las solicitudes en trámite. | Cerrar período | Líder y Administrador pueden seguir resolviéndolas: las validaciones de resolución no consultan el estado del período. | BE `solicitudes.controller.js:resolverLider`, `aprobar`, `rechazar` |
| RN-20 | Los registros del plan, las variables y los usuarios no se borran: se desactivan. | Operaciones *eliminar* | `UPDATE … SET activo = FALSE`. Los listados filtran `activo = TRUE`. | BE controladores `remove` |
| RN-21 | Un plan nuevo se crea no vigente; un período nuevo se crea *Programado*. | Crear plan / período | `vigente = FALSE`; `estado = 'programado'`. | BE `planes.controller.js:create`, `periodos.controller.js:create` |
| RN-22 | Al iniciar, la interfaz trabaja con el plan vigente; si no hay ninguno, con el primero de la lista. | Cargar la aplicación | `activePlan = vigente ?? planes[0]`. | FE `PlanContext.jsx` |

---

## 3. Validaciones de campos y formularios (RV)

Columnas de campo: **Obl.** = obligatorio; **FE** = validación en la interfaz; **BE** = validación en el servidor.

### RV-01 Inicio de sesión — `Login.jsx` · `auth.controller.js:login`
| Campo | Obl. | FE | BE |
|---|:-:|---|---|
| Correo electrónico | Sí | `type="email"`, `required` | Presencia; 400 *Email y contraseña requeridos* |
| Contraseña | Sí | `required` | Presencia; comparación bcrypt |

### RV-02 Cambio de contraseña — solo API `PUT /api/auth/change-password`
| Campo | Obl. | BE |
|---|:-:|---|
| `current_password` | Sí (implícito) | Debe coincidir; si no: 400 *Contraseña actual incorrecta*. Si falta: error interno 500 (ver H-08). |
| `new_password` | Sí (implícito) | Sin validación de longitud ni de presencia. |

### RV-03 Plan — `Planes.jsx` · `planes.controller.js`
| Campo | Obl. | FE | BE |
|---|:-:|---|---|
| Nombre | Sí | `required` | Crear: 400 *Campos requeridos: nombre, anio_inicio, anio_fin* |
| Descripción | No | — | — |
| Año de inicio | Sí | `number`, 2000–2100 | Presencia al crear |
| Año de fin | Sí | `number`, 2000–2100 | Presencia al crear |
| — | — | No valida que el año de fin sea mayor o igual al de inicio | Tampoco |

### RV-04 Área estratégica — `Estructura.jsx` · `areas.controller.js`
| Campo | Obl. | FE | BE |
|---|:-:|---|---|
| Código | No | — | — |
| Orden | No | `number`, mín. 1 (valor por defecto 1) | Por defecto 0 si no llega |
| Nombre | Sí | `required` | 400 *plan_id y nombre son requeridos* |
| Descripción | No | — | — |

### RV-05 Objetivo general y objetivo específico — `Estructura.jsx` · `objetivos.controller.js`
| Campo | Obl. | FE | BE |
|---|:-:|---|---|
| Código, Orden, Descripción | No | Orden `number` mín. 1 | — |
| Nombre | Sí | `required` | OG: 400 *area_id y nombre requeridos*. OE: 400 *objetivo_general_id y nombre requeridos* |

### RV-06 Meta — `Metas.jsx`, `Estructura.jsx` · `metas.controller.js`
| Campo | Obl. | FE | BE |
|---|:-:|---|---|
| Objetivo específico | Sí | `required` (select en *Metas*); implícito en *Estructura* | 400 *objetivo_especifico_id, nombre y valor_meta requeridos* |
| Nombre | Sí | `required` | ídem |
| Valor meta | Sí | `required`, `number`, decimales | ídem |
| Línea base | No | `number`; por defecto 0 | Por defecto 0 |
| Código, Unidad, Año meta, Descripción | No | Año `number` | — |

### RV-07 Indicador — `Indicadores.jsx` · `indicadores.controller.js`
| Campo | Obl. | FE | BE |
|---|:-:|---|---|
| Meta asociada | Sí | `required` | 400 *meta_id, nombre, formula y valor_meta requeridos* |
| Nombre | Sí | `required` | ídem |
| Fórmula | Sí | `required` | Presencia. **Sintaxis y variables no se validan** (H-02). |
| Valor meta | Sí | `required`, `number` | ídem |
| Línea base | No | `number`; por defecto 0 | Por defecto 0 |
| Período de cálculo | No | Lista: Anual, Semestral, Trimestral, Mensual | Texto libre |
| Unidad, Descripción | No | — | — |

### RV-08 Variable — `Variables.jsx` · `variables.controller.js`
| Campo | Obl. | FE | BE |
|---|:-:|---|---|
| Nombre | Sí | `required`; espacios → `_`; no editable al modificar | 400 *plan_id y nombre son requeridos*; único por plan (RN-04) |
| Valor actual | No | `number`, decimales; por defecto 0 | Sin validación numérica explícita (la BD exige DECIMAL) |
| Descripción, Unidad | No | — | — |
| Actualización por lote | — | Solo envía filas editadas; si no hay: *No hay cambios pendientes* | 400 *variables[] requerido* si el arreglo está vacío; ignora ids inexistentes |

### RV-09 Usuario — `Usuarios.jsx` · `usuarios.controller.js`
| Campo | Obl. | FE | BE |
|---|:-:|---|---|
| Nombre completo | Sí | `required` | Crear: 400 *nombre, email y password requeridos* |
| Correo electrónico | Sí | `type="email"`, `required` | Crear: único → 409 *Email ya registrado*. Editar: sin verificación previa (H-13) |
| Contraseña | Sí al crear | `required` y mín. 6 al crear; opcional al editar. Mensaje *La contraseña es requerida* | Presencia al crear; sin longitud mínima |
| Rol | Sí | Lista de 4 roles; por defecto Consultor; al cambiarlo se limpian las áreas marcadas | Sin validación de valores (la BD restringe con ENUM) |
| Estado | Al editar | Activo / Inactivo | — |
| Áreas | Si rol Encargado o Líder | Solo áreas del plan vigente; ocupadas deshabilitadas | RN-05, RN-06 |

### RV-10 Período de seguimiento — `Periodos.jsx` · `periodos.controller.js`
| Campo | Obl. | FE | BE |
|---|:-:|---|---|
| Nombre | Sí | `required` | 400 *plan_id, nombre, fecha_inicio y fecha_cierre son requeridos* |
| Fecha de inicio | Sí | `type="date"`, `required` | ídem |
| Fecha de cierre | Sí | `type="date"`, `required` | ídem |
| Duración | — | Aviso informativo *14 a 21 días* | `días = redondeo((cierre − inicio)/1 día)`; si `días < 14` o `días > 21`: 400 *La duración del período debe ser entre 14 y 21 días (N días indicados)* (al editar: *La duración debe ser entre 14 y 21 días (N días indicados)*) |

> Nota: la diferencia se calcula entre las dos fechas, por lo que la ventana abarca de 15 a 22 días calendario contando ambos extremos.

### RV-11 Solicitud de cambio — `Solicitudes.jsx` · `solicitudes.controller.js`
| Campo | Obl. | FE | BE |
|---|:-:|---|---|
| Período | Sí | Asignado automáticamente al período activo | Presencia; RN-10 |
| Variable | Sí | `required`; solo variables de las áreas del encargado | Presencia; pertenece al plan del período y activa → si no: 404 *Variable no encontrada en este plan* |
| Valor propuesto | Sí | `required`, `number`, decimales | Presencia y no vacío; numérico finito → 400 *El valor propuesto debe ser numérico* |
| Justificación | Sí | `required` | No vacía tras recortar espacios → 400 *periodo_id, variable_id, valor_propuesto y justificacion son requeridos* |
| Observación (rechazo, líder y administrador) | Sí al rechazar | `required` al rechazar | 400 *La observación es requerida para rechazar* |
| Observación (aprobación) | No | Opcional | — |

### RV-12 Documentos soporte — `Solicitudes.jsx` · `solicitudes.routes.js` (multer)
| Regla | FE | BE |
|---|---|---|
| Al menos un archivo | *Adjunte al menos un documento soporte* | 400 *Debe adjuntar al menos un documento soporte* |
| Máximo 10 archivos | Recorta a 10 y avisa *Máximo 10 archivos por solicitud* | 400 *Máximo 10 archivos por solicitud* |
| Máximo 10 MB por archivo | — | 400 *Cada archivo debe pesar máximo 10 MB* |
| Extensiones: pdf, doc, docx, odt, txt, xls, xlsx, ods, csv, ppt, pptx, png, jpg, jpeg, gif, webp | Filtro del selector de archivos | 400 *Tipo de archivo no permitido. Use PDF, Word, Excel, PowerPoint, CSV, texto o imágenes.* (validación por extensión del nombre) |
| Duplicados en la misma carga | Ignora archivos con igual nombre y tamaño | — |
| Nombre en disco | — | `solicitud_<marca de tiempo>_<12 hex aleatorios>.<ext>` |
| Limpieza ante error | — | Si el registro falla, los archivos subidos se borran del disco |

---

## 4. Restricciones sobre los datos (RD)

Definidas en la base de datos (`sigepu_completo.sql`).

| ID | Restricción | Tabla | Efecto |
|---|---|---|---|
| RD-01 | Correo único | `usuarios.email UNIQUE` | Rechaza correos repetidos |
| RD-02 | Rol limitado a 4 valores | `usuarios.rol ENUM('admin','consultor','area_estrategica','lider_area')` | Rechaza otros valores |
| RD-03 | Nombre de variable único por plan | `variables UNIQUE (plan_id, nombre)` | RN-04 |
| RD-04 | Un cargo por área | `usuario_area UNIQUE (area_id, rol_area)` | RN-05 |
| RD-05 | Un cargo por persona en cada área | `usuario_area UNIQUE (usuario_id, area_id)` | RN-06 |
| RD-06 | Estados de período | `periodos_seguimiento.estado ENUM('programado','activo','cerrado')` | RE-02 |
| RD-07 | Estados de solicitud | `solicitudes_cambio.estado ENUM(5 valores)` | RE-03 |
| RD-08 | Precisión numérica | Valores y metas `DECIMAL(15,4)`; cumplimiento `DECIMAL(7,2)` | Máx. 11 enteros y 4 decimales; cumplimiento hasta ±99 999,99 |
| RD-09 | Campos obligatorios en BD | `NOT NULL` en nombres, `valor_meta`, `formula`, fechas de período, valores y justificación de solicitud | Rechazo con error 500 si un `UPDATE` los deja nulos |
| RD-10 | Borrado en cascada | Borrar físicamente un plan elimina su jerarquía, variables, períodos y, por estos, sus solicitudes | Solo aplica a borrados directos en BD (la aplicación no borra) |
| RD-11 | Borrado que conserva historia | `ON DELETE SET NULL` en `created_by`, `usuario_id` de historiales, `area_id` de variables y solicitudes, `lider_id`, `aprobado_por` | Se conservan los registros sin la referencia |
| RD-12 | Variable referenciada | `solicitudes_cambio.variable_id` sin `ON DELETE` | Impide borrar físicamente una variable con solicitudes |

---

## 5. Validaciones entre módulos (RM)

| ID | Descripción | Condición de ejecución | Resultado esperado | Ubicación |
|---|---|---|---|---|
| RM-01 | Jerarquía obligatoria: cada nivel pertenece a su nivel superior. | Crear área, OG, OE, meta o indicador | Se exige el id del padre; la BD valida la llave foránea. | BE controladores · BD |
| RM-02 | La desactivación **no** se propaga a los niveles inferiores. | Desactivar área, OG, OE o meta | Los hijos siguen activos. Los indicadores de una meta desactivada siguen en *Indicadores*, en el recálculo y en el *Dashboard*, pero no en los reportes (ver H-06). | BE controladores `remove` |
| RM-03 | Una fórmula puede usar cualquier variable activa del **mismo plan**. | Calcular indicador | El conjunto de valores (`scope`) se forma con todas las variables activas del plan del indicador, obtenido a través de la jerarquía meta → OE → OG → área → plan. | BE `indicadores.controller.js:recalculate`, `variables.controller.js:updateBatch`, `solicitudes.controller.js:recalcularIndicadores` |
| RM-04 | Solo las variables con área asignada pueden ser objeto de solicitudes. | Registrar solicitud | Sin área: 403 *Esta variable no tiene un área asignada; no puede ser reportada*. FE no las muestra al encargado. | BE `solicitudes.controller.js:create` · FE `Solicitudes.jsx` |
| RM-05 | La aprobación final de una solicitud desencadena el recálculo de todos los indicadores del plan de la variable. | Aprobación final | Ver RC-06. El período del historial del indicador es el nombre del período de la solicitud. | BE `solicitudes.controller.js:aprobar` |
| RM-06 | La variable debe pertenecer al plan del período. | Registrar solicitud | `variables.plan_id = periodos.plan_id`; si no: 404 *Variable no encontrada en este plan*. | BE `solicitudes.controller.js:create` |
| RM-07 | La variable debe seguir activa para aplicar la solicitud. | Aprobación final | 409 *La variable ya no está activa*; la solicitud permanece en *Pendiente administrador* (ver H-15). | BE `solicitudes.controller.js:aprobar` |
| RM-08 | Las áreas que se pueden asignar a un usuario son las del plan vigente. | Formulario de usuario | FE carga `/areas?plan_id=<vigente>`. Al guardar, se reemplazan **todas** las asignaciones del usuario (ver H-12). | FE `Usuarios.jsx` · BE `asignarAreas` |

---

## 6. Condiciones para crear, editar, eliminar y consultar (RP)

| ID | Descripción | Condición de ejecución | Resultado esperado | Ubicación |
|---|---|---|---|---|
| RP-01 | Toda la API, salvo inicio de sesión y verificación de salud, requiere token. | Cualquier petición | Sin token: 401 *Token requerido*. Token inválido o expirado: 401 *Token inválido o expirado*. | BE `middleware/auth.js` |
| RP-02 | Un 401 cierra la sesión en la interfaz; un 403 no. | Respuesta de la API | 401 (excepto en el propio login): borra el token y redirige a `/login`. 403: se muestra el mensaje. | FE `services/api.js` |
| RP-03 | Crear, editar y desactivar planes, áreas, objetivos, metas, indicadores, variables, períodos y usuarios; recalcular; actualizar por lote: solo Administrador. | Peticiones de escritura | 403 *Solo administradores*. FE oculta botones a otros roles; *Períodos* y *Usuarios* redirigen a `/` si no es Administrador. | BE `requireAdmin` · FE `App.jsx` (`AdminRoute`) |
| RP-04 | Visibilidad de solicitudes: Administrador y Consultor ven todas; Encargado ve las de las áreas donde es encargado y las que él creó; Líder ve las de las áreas que lidera. | Listar, ver detalle, descargar adjunto | Las no visibles devuelven 404 *Solicitud no encontrada* (no se revela su existencia). | BE `solicitudes.controller.js:filtroVisibilidad`, `buscarVisible` |
| RP-05 | Solo el Líder de Área asignado al área de la solicitud puede resolverla en primera instancia. | Aprobar o rechazar como líder | Rol distinto: 403 *Sin permisos suficientes*. Líder de otra área: 404 *Solicitud no encontrada*. | BE `requireRole('lider_area')`, `tieneAsignacion` |
| RP-06 | Solo el Administrador resuelve la etapa final. | Aprobar o rechazar final | 403 *Solo administradores*. FE muestra los botones solo cuando corresponde al rol y al estado. | BE `requireAdmin` · FE `Solicitudes.jsx:puedeResolver` |
| RP-07 | El Administrador puede editar directamente cualquier variable, tenga o no área, sin solicitud ni período. | Editar en *Variables* | Se registra en `variable_historico`; no queda rastro en `solicitud_historial`. | BE `variables.controller.js:update`, `updateBatch` |
| RP-08 | Solo el Encargado de Área registra solicitudes. | `POST /api/solicitudes` | Otros roles: 403 *Sin permisos suficientes*. FE muestra *Nueva Solicitud* solo al Encargado. | BE `requireRole('area_estrategica')` · FE |
| RP-09 | Editar un período solo si está *Programado*. | Editar período | 400 *Solo se pueden editar períodos en estado Programado*. FE muestra el botón solo en ese estado. | BE `periodos.controller.js:update` · FE `Periodos.jsx` |
| RP-10 | Consultas de lectura (planes, estructura, metas, indicadores, variables, historiales, dashboard, reportes, períodos) disponibles para cualquier usuario autenticado. | Peticiones GET | 200 con datos. | BE rutas con `verifyToken` |

---

## 7. Estados y transiciones (RE)

### RE-01 Plan

| Estado | Campos | Transiciones permitidas |
|---|---|---|
| Activo no vigente | `activo = TRUE`, `vigente = FALSE` | → Vigente (activar) · → Desactivado (eliminar) |
| Vigente | `activo = TRUE`, `vigente = TRUE` | → Activo no vigente (al activar otro plan). No se puede eliminar (RN-03). |
| Desactivado | `activo = FALSE` | Sin transición desde la interfaz. |

### RE-02 Período de seguimiento

| Desde | Hacia | Acción | Condición | Mensaje si no se cumple |
|---|---|---|---|---|
| — | Programado | Crear | RV-10 | Ver RV-10 |
| Programado | Programado | Editar | RV-10 | *Solo se pueden editar períodos en estado Programado* |
| Programado | Activo | Activar | Ningún otro activo en el plan | *Ya existe un período activo para este plan* |
| Cerrado | Activo | Activar | No permitido | *No se puede reactivar un período cerrado* |
| Activo | Cerrado | Cerrar | Estado activo | *Solo se pueden cerrar períodos activos* |

La activación **no** verifica que la fecha actual esté dentro del rango (ver H-14) y no hay transiciones automáticas por fecha.

### RE-03 Solicitud de cambio

| Desde | Hacia | Actor | Condición | Efecto adicional | Acción en historial |
|---|---|---|---|---|---|
| — | `pendiente_lider` | Encargado | RN-10 a RN-13, RV-11, RV-12 | Guarda adjuntos | `creada` (con valores y nombres de adjuntos) |
| `pendiente_lider` | `pendiente_admin` | Líder del área | Estado vigente `pendiente_lider` | Guarda `lider_id`, observación, fecha | `aprobada_lider` |
| `pendiente_lider` | `rechazada_lider` | Líder del área | Observación obligatoria | ídem | `rechazada_lider` |
| `pendiente_admin` | `aprobada_aplicada` | Administrador | No aplicada; variable activa | Actualiza variable, historial de variable, recálculo; `aplicada_en` | `aprobada_admin` (con valor anterior real y valor aplicado) |
| `pendiente_admin` | `rechazada_admin` | Administrador | Observación obligatoria | Guarda `aprobado_por`, observación, fecha | `rechazada_admin` |

Estados finales: `rechazada_lider`, `aprobada_aplicada`, `rechazada_admin`. Cualquier otra transición devuelve 409.

| Valor técnico | Etiqueta en pantalla | Color |
|---|---|---|
| `pendiente_lider` | Pendiente líder | Amarillo |
| `rechazada_lider` | Rechazada por el líder | Rojo |
| `pendiente_admin` | Pendiente administrador | Azul |
| `aprobada_aplicada` | Aprobada y aplicada | Verde |
| `rechazada_admin` | Rechazada por el admin. | Rojo |

### RE-04 Usuario

| Estado | Efecto |
|---|---|
| Activo | Puede iniciar sesión; puede ocupar cargos de área. |
| Inactivo | No puede iniciar sesión; pierde sus cargos (RN-07); aparece atenuado en la lista. |

---

## 8. Cálculos y operaciones automáticas (RC)

| ID | Descripción | Condición de ejecución | Resultado esperado | Ubicación |
|---|---|---|---|---|
| RC-01 | Evaluación de la fórmula del indicador con la librería mathjs, usando como variables los nombres y valores de todas las variables activas del plan. Cada valor no numérico se toma como 0. | Cada cálculo | Resultado numérico redondeado a 4 decimales. Si el resultado no es número finito (p. ej. división por cero): **0**. | BE `utils/formulaEngine.js:evaluateFormula` |
| RC-02 | Manejo de fórmulas inválidas. | Fórmula con sintaxis errónea o nombre inexistente | Recálculo individual: 400 *Error en fórmula "<fórmula>": <detalle>* (p. ej. *Undefined symbol X*), sin guardar. Recálculo masivo (lote o aprobación): el indicador queda con valor 0 y cumplimiento calculado sobre 0, sin aviso (H-05). | BE `indicadores.controller.js:recalculate`; `updateBatch`; `recalcularIndicadores` |
| RC-03 | Porcentaje de cumplimiento: `((actual − línea base) / (meta − línea base)) × 100`, mínimo 0, redondeado a 2 decimales, **sin tope superior**. Casos: si meta = 0 → 0; si meta = línea base → 100 si actual ≥ meta, si no 0. Funciona para indicadores inversos (meta menor que la línea base). | Cada cálculo | Ejemplo verificado: línea base 22, meta 10, actual 18,8 → 26,67 %. Actual 120, meta 100, línea base 0 → 120 %. | BE `formulaEngine.js:calculateCompliance` |
| RC-04 | Semáforo: **En Meta** si cumplimiento ≥ 90; **En Progreso** si ≥ 50 y < 90; **En Riesgo** si < 50. Colores verde, amarillo y rojo. | Mostrar indicadores, áreas, reportes | Clasificación y color. Las barras de progreso se limitan visualmente a 0–100 %. | BE `dashboard.controller.js`, `reportes.controller.js` · FE `Indicadores.jsx`, `ProgressBar.jsx` |
| RC-05 | Recálculo individual. | Botón *Recalcular* (Administrador) | Actualiza `valor_actual` y `porcentaje_cumplimiento`; inserta en `indicador_historico` el valor, el cumplimiento, el período (año en curso, enviado por la interfaz) y la copia de **todas** las variables del plan. Mensaje *Recalculado: <valor> (<cumplimiento>%)*. | BE `indicadores.controller.js:recalculate` · FE `Indicadores.jsx` |
| RC-06 | Recálculo masivo de todos los indicadores activos del plan. | Guardar variables en lote; aprobación final de solicitud | Por cada indicador: evalúa, calcula cumplimiento, actualiza y registra historial (período: el enviado o vacío en lote; nombre del período en aprobación). Todo en la misma transacción. | BE `variables.controller.js:updateBatch`; `solicitudes.controller.js:recalcularIndicadores` |
| RC-07 | Avance agregado de área, objetivo, meta y plan: **promedio simple** del cumplimiento de sus indicadores activos (sin ponderar; valores sobre 100 incluidos). Sin indicadores: 0. | Consultas de listados, dashboard, estructura y reportes | Porcentaje con 2 decimales (1 decimal en *Estructura PDU*, calculado en la interfaz). | BE consultas SQL `AVG(...)` · FE `Estructura.jsx:calcAvance` |
| RC-08 | Evolución del dashboard: promedio mensual del cumplimiento en `indicador_historico` del plan, últimos 12 meses con registros. | Abrir *Dashboard* | Serie mes (`AAAA-MM`) → promedio. Incluye todos los recálculos del mes, también los repetidos. | BE `dashboard.controller.js` |
| RC-09 | Historial de variables. | Cambio de valor por edición individual, lote o aprobación | Inserta en `variable_historico` solo si el valor cambió (en edición y lote); siempre en aprobación. Observación en aprobación: *Aprobado desde solicitud #N. <observación>*. | BE `variables.controller.js`, `solicitudes.controller.js:aprobar` |
| RC-10 | Registro de último acceso. | Inicio de sesión exitoso | `ultimo_acceso = NOW()`. | BE `auth.controller.js:login` |
| RC-11 | Indicadores destacados y en riesgo. | Abrir *Dashboard* o *Reportes* | 5 indicadores activos con mayor cumplimiento y 5 con menor. | BE `dashboard.controller.js` |

---

## 9. Mensajes de error, advertencias y condiciones que impiden continuar

### 9.1 Mensajes del servidor

| Mensaje | Código HTTP | Origen | Qué impide |
|---|:-:|---|---|
| Token requerido | 401 | `middleware/auth.js` | Cualquier operación sin sesión |
| Token inválido o expirado | 401 | `middleware/auth.js` | Cualquier operación; la interfaz vuelve al login |
| Solo administradores | 403 | `middleware/roles.js` | Escrituras por roles no administradores |
| Sin permisos suficientes | 403 | `middleware/roles.js` | Operaciones de solicitudes por un rol no autorizado |
| Email y contraseña requeridos | 400 | `auth.controller.js` | Iniciar sesión |
| Credenciales inválidas | 401 | `auth.controller.js` | Iniciar sesión |
| Contraseña actual incorrecta | 400 | `auth.controller.js` | Cambiar contraseña |
| Email ya registrado | 409 | `auth.controller.js`, `usuarios.controller.js` | Crear usuario |
| Campos requeridos: nombre, anio_inicio, anio_fin | 400 | `planes.controller.js` | Crear plan |
| No se puede eliminar el plan activo. Activa otro plan primero. | 400 | `planes.controller.js` | Desactivar plan vigente |
| Plan no encontrado o inactivo / Plan no encontrado | 404 | `planes.controller.js`, `reportes.controller.js` | Activar plan, generar reporte |
| plan_id y nombre son requeridos | 400 | `areas.controller.js`, `variables.controller.js` | Crear área o variable |
| area_id y nombre requeridos / objetivo_general_id y nombre requeridos | 400 | `objetivos.controller.js` | Crear OG / OE |
| objetivo_especifico_id, nombre y valor_meta requeridos | 400 | `metas.controller.js` | Crear meta |
| meta_id, nombre, formula y valor_meta requeridos | 400 | `indicadores.controller.js` | Crear indicador |
| Error en fórmula "<fórmula>": <detalle> | 400 | `indicadores.controller.js` | Recalcular indicador |
| Ya existe una variable con ese nombre en este plan | 409 | `variables.controller.js` | Crear variable |
| variables[] requerido | 400 | `variables.controller.js` | Actualización por lote |
| plan_id requerido | 400 | `periodos.controller.js` | Listar períodos |
| plan_id, nombre, fecha_inicio y fecha_cierre son requeridos | 400 | `periodos.controller.js` | Crear período |
| La duración del período debe ser entre 14 y 21 días (N días indicados) | 400 | `periodos.controller.js` | Crear período |
| Solo se pueden editar períodos en estado Programado | 400 | `periodos.controller.js` | Editar período |
| No se puede reactivar un período cerrado | 400 | `periodos.controller.js` | Activar período |
| Ya existe un período activo para este plan | 400 | `periodos.controller.js` | Activar período |
| Solo se pueden cerrar períodos activos | 400 | `periodos.controller.js` | Cerrar período |
| nombre, email y password requeridos | 400 | `usuarios.controller.js` | Crear usuario |
| Ya hay un {encargado/líder} asignado en: Área (Usuario) | 409 | `usuarios.controller.js` | Crear o editar usuario |
| No puedes eliminar tu propio usuario | 400 | `usuarios.controller.js` | Desactivarse a sí mismo |
| Cada archivo debe pesar máximo 10 MB | 400 | `solicitudes.routes.js` | Registrar solicitud |
| Máximo 10 archivos por solicitud | 400 | `solicitudes.routes.js` | Registrar solicitud |
| Tipo de archivo no permitido. Use PDF, Word, Excel, PowerPoint, CSV, texto o imágenes. | 400 | `solicitudes.routes.js` | Registrar solicitud |
| periodo_id, variable_id, valor_propuesto y justificacion son requeridos | 400 | `solicitudes.controller.js` | Registrar solicitud |
| El valor propuesto debe ser numérico | 400 | `solicitudes.controller.js` | Registrar solicitud |
| Debe adjuntar al menos un documento soporte | 400 | `solicitudes.controller.js` | Registrar solicitud |
| No existe un período de seguimiento activo con ese ID | 400 | `solicitudes.controller.js` | Registrar solicitud |
| El período de reporte está fuera de las fechas habilitadas | 400 | `solicitudes.controller.js` | Registrar solicitud |
| Variable no encontrada en este plan | 404 | `solicitudes.controller.js` | Registrar solicitud |
| Esta variable no tiene un área asignada; no puede ser reportada | 403 | `solicitudes.controller.js` | Registrar solicitud |
| Solo puede registrar solicitudes de variables de su área estratégica | 403 | `solicitudes.controller.js` | Registrar solicitud |
| El área no tiene un líder asignado. Contacte al administrador. | 409 | `solicitudes.controller.js` | Registrar solicitud |
| Ya existe una solicitud en trámite para esta variable en el período actual | 409 | `solicitudes.controller.js` | Registrar solicitud |
| La observación es requerida para rechazar | 400 | `solicitudes.controller.js` | Rechazar (líder o administrador) |
| Solicitud no encontrada | 404 | `solicitudes.controller.js` | Ver, descargar o resolver una solicitud no visible o inexistente |
| La solicitud no está pendiente de revisión del líder | 409 | `solicitudes.controller.js` | Resolver como líder |
| Solo se pueden aprobar solicitudes aprobadas por el líder y pendientes del administrador | 409 | `solicitudes.controller.js` | Aprobación final |
| La variable ya no está activa | 409 | `solicitudes.controller.js` | Aprobación final |
| La solicitud ya fue aplicada | 409 | `solicitudes.controller.js` | Aprobación final concurrente |
| La solicitud no está pendiente del administrador | 409 | `solicitudes.controller.js` | Rechazo final |
| Documento no encontrado / El archivo no existe en el servidor | 404 | `solicitudes.controller.js` | Descargar adjunto |
| Error interno / Error generando PDF / Error generando Excel | 500 | Varios | Cualquier operación ante un fallo no controlado |

### 9.2 Mensajes y confirmaciones de la interfaz

| Mensaje | Tipo | Pantalla | Momento |
|---|---|---|---|
| ¿Eliminar el plan "<nombre>"? Esta acción no se puede deshacer. | Confirmación | *Planes* | Eliminar plan (en realidad es una desactivación lógica) |
| ¿Desactivar esta meta? / ¿Desactivar este indicador? / ¿Desactivar esta variable? / ¿Desactivar este usuario? | Confirmación | *Metas*, *Indicadores*, *Variables*, *Usuarios* | Desactivar |
| Activar este periodo? Se abrira el reporte para los usuarios de area. | Confirmación | *Períodos* | Activar |
| Cerrar este periodo? Los usuarios de area no podran enviar mas solicitudes. | Confirmación | *Períodos* | Cerrar |
| No hay un periodo de seguimiento activo en este momento. | Error | *Solicitudes* | Pulsar *Nueva Solicitud* sin período activo |
| No hay un periodo de seguimiento activo. Las solicitudes solo se pueden enviar durante los periodos habilitados por el administrador. | Advertencia (aviso amarillo) | *Solicitudes* | Al cargar sin período activo |
| Adjunte al menos un documento soporte / Máximo 10 archivos por solicitud | Error | *Solicitudes* | Enviar solicitud |
| La contraseña es requerida | Error | *Usuarios* | Crear usuario sin contraseña |
| No puedes desactivar tu propio usuario | Error | *Usuarios* | Desactivarse a sí mismo |
| No hay cambios pendientes | Error | *Variables* | Guardar lote sin cambios |
| No hay variables creadas para este plan. Crea variables primero en la sección Variables. | Advertencia | *Indicadores* (formulario) | Crear indicador sin variables |
| No hay un plan activo seleccionado. Ve a la sección Planes y activa un plan. | Advertencia | *Dashboard*, *Indicadores*, *Metas*, *Variables*, *Solicitudes* | Sin plan disponible |
| Sin asignar | Advertencia | *Usuarios* (cuadro de responsables) | Área sin encargado o sin líder |
| Error descargando archivo / No se pudo descargar el documento | Error | *Reportes* / *Solicitudes* | Fallo de descarga |

### 9.3 Condiciones que impiden continuar un proceso

```mermaid
flowchart TD
    S([Encargado pulsa Nueva Solicitud]) --> P{¿Período activo?}
    P -- No --> X1[Botón deshabilitado / mensaje]
    P -- Sí --> F{¿Hoy dentro de las fechas?}
    F -- No --> X2[400 fuera de las fechas habilitadas]
    F -- Sí --> V{¿Variable activa del plan<br/>y con área?}
    V -- No --> X3[404 / 403]
    V -- Sí --> E{¿Usuario es encargado<br/>de esa área?}
    E -- No --> X4[403 solo variables de su área]
    E -- Sí --> L{¿Área con líder activo?}
    L -- No --> X5[409 sin líder]
    L -- Sí --> D{¿Otra solicitud en trámite<br/>misma variable y período?}
    D -- Sí --> X6[409 ya existe en trámite]
    D -- No --> A{¿1 a 10 archivos válidos,<br/>valor numérico, justificación?}
    A -- No --> X7[400 validación]
    A -- Sí --> OK([Pendiente líder])
```

---

## 10. Hallazgos: comportamientos que difieren de lo esperado

Se documentan para que el personal técnico y los usuarios conozcan el comportamiento real. Se identificaron por análisis del código; H-01 se comprobó además ejecutando la función de formato de consultas de `mysql2` incluida en el proyecto. Se recomienda verificarlos en un entorno de pruebas antes de corregirlos.

| ID | Hallazgo | Efecto observable | Ubicación |
|---|---|---|---|
| H-01 | La edición de planes no envía el campo `activo` y el backend actualiza `activo = NULL`. | Tras editar un plan desde *Planes*, desaparece de la lista (que filtra `activo = TRUE`). Si era el vigente, la aplicación deja de encontrarlo. Recuperación: `UPDATE planes SET activo = TRUE WHERE id = …`. | FE `Planes.jsx:handleSave` · BE `planes.controller.js:update` |
| H-02 | La fórmula no se valida al crear o editar indicadores (`validateFormula` se importa pero no se usa). | Una fórmula errónea se guarda; el error aparece al recalcular. | BE `indicadores.controller.js` |
| H-03 | No hay forma de asignar `area_id` a una variable desde la aplicación. | Las variables creadas desde la interfaz no pueden reportarse por solicitud; requieren `UPDATE variables SET area_id = …` en la base de datos. | BE `variables.controller.js` · FE `Variables.jsx` |
| H-04 | Guardar una sola variable (ícono guardar de la fila o formulario *Editar*) no recalcula indicadores. | El dashboard muestra valores desactualizados hasta un recálculo. | BE `variables.controller.js:update` |
| H-05 | En recálculos masivos, una fórmula con error deja el indicador en 0 sin aviso y registra ese 0 en el historial. | Indicadores pueden aparecer *En Riesgo* por un error de configuración. | BE `updateBatch`, `recalcularIndicadores` |
| H-06 | El dashboard no filtra objetivos, objetivos específicos ni metas desactivados; los reportes sí. La desactivación de un nivel no se propaga a sus hijos. | Cifras del *Dashboard* y de *Reportes* pueden no coincidir. | BE `dashboard.controller.js` vs `reportes.controller.js` |
| H-07 | No hay pantallas para editar o desactivar áreas, objetivos generales ni objetivos específicos. | Correcciones de nombre o código requieren la API o la base de datos. | FE `Estructura.jsx` |
| H-08 | No hay pantalla de cambio de contraseña; el endpoint no valida presencia ni longitud de la nueva contraseña y devuelve 500 si falta la actual. | Los usuarios dependen del Administrador para cambiar su contraseña. | FE · BE `auth.controller.js:changePassword` |
| H-09 | `server/index.js` publica `/uploads` como carpeta estática sin autenticación (además de la descarga autenticada). | Quien conozca el nombre aleatorio de un archivo puede descargarlo. En producción, la configuración de Nginx de `guia_instalacion_servidor.md` (§11.2) responde 404 a `/uploads/`, lo que elimina el riesgo si se aplica; en desarrollo, el proxy de Vite sí reenvía `/uploads`. | BE `server/index.js:17` |
| H-10 | El token no se invalida al desactivar un usuario o cambiar su rol. | Un usuario desactivado conserva acceso hasta que expire su token (24 h por defecto); un cambio de rol aplica al volver a iniciar sesión. Las reglas por área sí aplican de inmediato. | BE `middleware/auth.js` |
| H-11 | Las fechas del período se comparan con la fecha UTC del servidor. | En Colombia (UTC−5), desde las 19:00 hora local la fecha UTC ya es el día siguiente: el último día del período puede rechazar registros en la noche y el primer día puede aceptarlos desde las 19:00 del día anterior. El resultado exacto depende de la zona horaria configurada en el servidor. La guía de instalación (§17) recomienda programar el cierre un día después de la fecha límite real. | BE `solicitudes.controller.js:create`, `periodos.controller.js:getPeriodoActivo` |
| H-12 | Al editar un usuario se reemplazan todas sus asignaciones de área por las marcadas en el formulario, que solo muestra áreas del plan vigente. | Se pierden asignaciones en áreas de otros planes. | BE `asignarAreas` · FE `Usuarios.jsx` |
| H-13 | Al editar un usuario no se verifica previamente la unicidad del correo. | Un correo repetido produce *Error interno* (500) en vez de *Email ya registrado*. | BE `usuarios.controller.js:update` |
| H-14 | Activar un período no verifica sus fechas. | Un período activado antes de su fecha de inicio muestra el aviso verde y habilita *Nueva Solicitud*, pero el registro se rechaza por fechas. | BE `periodos.controller.js:activar` |
| H-15 | Si una variable se desactiva con solicitudes en *Pendiente administrador*, la aprobación falla. | La solicitud solo puede rechazarse. | BE `solicitudes.controller.js:aprobar` |
| H-16 | Al editar una meta o un indicador, el formulario muestra el objetivo específico o la meta, pero el backend ignora el cambio. | No se puede mover una meta o un indicador de padre. | FE `Metas.jsx`, `Indicadores.jsx` · BE `update` |
| H-17 | Si el valor meta del indicador es 0, el cumplimiento siempre es 0. | Indicadores con meta cero (p. ej. "0 casos") no pueden mostrar avance. | BE `formulaEngine.js:calculateCompliance` |
| H-18 | El cumplimiento no tiene tope superior y entra así en los promedios. | Un indicador sobre 100 % eleva el avance del área; las barras de la interfaz se muestran como máximo al 100 %. | BE `calculateCompliance` · FE `ProgressBar.jsx` |
| H-19 | Las operaciones de edición del backend no validan campos obligatorios (usan los valores recibidos tal cual). | Una petición de API incompleta puede dejar campos en nulo o devolver error 500 por restricciones `NOT NULL`. | BE controladores `update` |
| H-20 | Crear un período no verifica solapamiento con otros períodos ni que el plan sea el vigente. | Pueden existir períodos superpuestos en estado *Programado*. | BE `periodos.controller.js:create` |

*Fin del Documento 3.*
