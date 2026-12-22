# SIGEPU — Sistema de Gestión del Plan de Desarrollo Universitario
## Documento 5. Manual de Usuario

| Campo | Valor |
|---|---|
| Institución | Universidad de Cartagena |
| Dirigido a | Funcionarios usuarios del aplicativo: Administradores, Consultores, Encargados de Área y Líderes de Área |
| Versión del documento | 1.0 |
| Fecha | Diciembre de 2026 |
| Reemplaza a | `docs/manual_usuario.md` (se conserva como antecedente; este manual corrige las diferencias con el sistema actual) |

---

## Índice

1. [Presentación y propósito](#1-presentación-y-propósito)
2. [Requisitos para acceder](#2-requisitos-para-acceder)
3. [Descripción de la interfaz](#3-descripción-de-la-interfaz)
4. [Qué puede hacer cada tipo de usuario](#4-qué-puede-hacer-cada-tipo-de-usuario)
5. [Instrucciones por módulo](#5-instrucciones-por-módulo)
6. [Formularios y campos](#6-formularios-y-campos)
7. [Estados, alertas y mensajes](#7-estados-alertas-y-mensajes)
8. [Reportes](#8-reportes)
9. [Errores frecuentes y cómo solucionarlos](#9-errores-frecuentes-y-cómo-solucionarlos)
10. [Recomendaciones de uso](#10-recomendaciones-de-uso)
11. [Preguntas frecuentes](#11-preguntas-frecuentes)

> **Sobre las capturas de pantalla.** Este manual se elaboró a partir del código del aplicativo, sin acceso a una instancia en ejecución. En cada sección se indica con 📷 la captura recomendada y el nombre de archivo sugerido (carpeta `docs/img/`), para incorporarlas cuando se disponga del sistema en funcionamiento.

---

## 1. Presentación y propósito

SIGEPU es el aplicativo de la Universidad para registrar el Plan de Desarrollo y hacer seguimiento a su cumplimiento. Permite:

- Consultar la estructura del plan: áreas estratégicas, objetivos generales, objetivos específicos, metas e indicadores.
- Ver el avance de cada indicador, calculado automáticamente a partir de datos llamados **variables**.
- Reportar cambios en las variables de cada área mediante **solicitudes de cambio** con documentos soporte, que revisa el líder del área y aprueba la administración.
- Consultar un tablero con gráficas y exportar reportes en PDF y Excel.

**Idea clave:** un indicador tiene una fórmula, por ejemplo `(Graduados_Oportunos / Total_Matriculados) * 100`. Los nombres de la fórmula son variables. Cuando cambia el valor de una variable y se recalcula, cambia el resultado del indicador y su porcentaje de cumplimiento.

---

## 2. Requisitos para acceder

| Requisito | Detalle |
|---|---|
| Cuenta de usuario | La crea el Administrador del sistema. Usted recibe su correo y una contraseña inicial. |
| Dirección del sistema | La informa la dependencia responsable (no se documenta en el código). |
| Navegador | Versión actual de Google Chrome, Microsoft Edge o Mozilla Firefox. |
| Conexión | Acceso a la red desde la cual se publica el sistema. |
| Para Encargados y Líderes | Tener asignada un área estratégica en el plan vigente (lo hace el Administrador). |

La sesión dura 24 horas (valor por defecto de la instalación). Al vencer, el sistema lo devuelve a la pantalla de ingreso.

---

## 3. Descripción de la interfaz

### 3.1 Pantalla de ingreso

A la izquierda (en pantallas grandes) aparece la presentación institucional; a la derecha, el formulario con **Correo electrónico**, **Contraseña** (con el ícono de ojo para mostrarla u ocultarla) y el botón **Ingresar**.

📷 *Captura sugerida: pantalla de ingreso — `img/01_login.png`*

### 3.2 Pantalla principal

```
┌───────────────────────┬───────────────────────────────────────────────┐
│ SIGEPU                │  Título de la página        correo · ROL      │  ← Barra superior
│ Plan de Desarrollo    ├───────────────────────────────────────────────┤
│ ┌───────────────────┐ │                                               │
│ │ * Plan Activo     │ │                                               │
│ │ Nombre del plan   │ │             Área de trabajo                   │
│ │ 2022–2026         │ │       (contenido de la opción elegida)        │
│ └───────────────────┘ │                                               │
│ Planes                │                                               │
│ Dashboard             │                                               │
│ Estructura PDU        │                                               │
│ Indicadores           │                                               │
│ Metas                 │                                               │
│ Variables             │                                               │
│ Reportes              │                                               │
│ SEGUIMIENTO           │                                               │
│ Solicitudes de Cambio │                                               │
│ Períodos       (admin)│                                               │
│ ADMINISTRACIÓN (admin)│                                               │
│ Usuarios              │                                               │
│ ───────────────────── │                                               │
│ (A) Nombre usuario    │                                               │
│     Rol               │                                               │
│ [Cerrar sesión]       │                                               │
└───────────────────────┴───────────────────────────────────────────────┘
```

| Elemento | Ubicación | Función |
|---|---|---|
| Tarjeta **Plan Activo** | Barra lateral, arriba | Muestra el plan con el que trabaja el sistema (nombre y años). |
| Menú | Barra lateral | Acceso a cada módulo. *Períodos* y *Administración → Usuarios* solo aparecen al Administrador. |
| Usuario y **Cerrar sesión** | Barra lateral, abajo | Inicial, nombre y rol del usuario; botón para salir. |
| Barra superior | Arriba | Título de la página, correo y rol. |
| Notificaciones | Esquina superior derecha | Mensajes breves verdes (éxito) o rojos (error) que desaparecen solos. |
| Ventanas de confirmación | Centro | El navegador pide confirmar antes de desactivar o de activar y cerrar períodos. |

📷 *Captura sugerida: pantalla principal con el Dashboard — `img/02_principal.png`*

### 3.3 El plan de trabajo

Casi todas las pantallas (*Dashboard*, *Indicadores*, *Metas*, *Variables*, *Solicitudes*, *Períodos*, *Usuarios*) muestran la información del **plan activo** (el plan vigente). **No hay un selector de plan en la barra superior.** Para trabajar con otro plan, el Administrador debe activarlo en *Planes*. Las pantallas *Estructura PDU* y *Reportes* sí tienen un selector propio para consultar cualquier plan sin activarlo.

### 3.4 Semáforo de cumplimiento

| Color | Estado | Cumplimiento |
|---|---|---|
| 🟢 Verde | En Meta | 90 % o más |
| 🟡 Amarillo | En Progreso | Desde 50 % hasta menos de 90 % |
| 🔴 Rojo | En Riesgo | Menos de 50 % |

---

## 4. Qué puede hacer cada tipo de usuario

| Tarea | Administrador | Consultor | Encargado de Área | Líder de Área |
|---|:-:|:-:|:-:|:-:|
| Consultar Dashboard, Estructura, Indicadores, Metas, Variables | ✓ | ✓ | ✓ | ✓ |
| Exportar reportes PDF y Excel | ✓ | ✓ | ✓ | ✓ |
| Crear, editar y desactivar planes, estructura, metas, indicadores y variables | ✓ | | | |
| Recalcular indicadores y actualizar variables directamente | ✓ | | | |
| Gestionar períodos de seguimiento | ✓ | | | |
| Gestionar usuarios y asignar responsables de área | ✓ | | | |
| Ver solicitudes de cambio | Todas | Todas | Las de su área y las propias | Las de las áreas que lidera |
| Registrar solicitudes de cambio | | | ✓ | |
| Aprobar o rechazar solicitudes (primera revisión) | | | | ✓ |
| Aprobar o rechazar solicitudes (aprobación final) | ✓ | | | |

Cada área estratégica tiene **un** encargado y **un** líder.

---

## 5. Instrucciones por módulo

### 5.1 Ingresar y salir

**Ingresar**

1. Abra la dirección del sistema en el navegador.
2. Escriba su **correo electrónico** y su **contraseña**.
3. Pulse **Ingresar**. El sistema muestra el *Dashboard*.

Si los datos son incorrectos o su cuenta está inactiva, aparece *Credenciales inválidas*.

**Salir**

- Pulse **Cerrar sesión** en la parte inferior de la barra lateral.

### 5.2 Planes

Todos los usuarios ven las tarjetas de los planes; solo el Administrador ve los botones de gestión. El plan activo aparece resaltado con la etiqueta **Plan Activo**.

📷 *Captura sugerida: tarjetas de planes — `img/03_planes.png`*

**Crear un plan (Administrador)**

1. Pulse **Nuevo Plan**.
2. Diligencie *Nombre del plan*, *Descripción* (opcional), *Año de inicio* y *Año de fin*.
3. Pulse **Crear Plan**. El plan queda inactivo.

**Activar un plan (Administrador)**

1. En la tarjeta del plan, pulse **Activar este plan**.
2. El plan pasa a ser el activo y todas las pantallas lo usan. El anterior queda inactivo, sin perder información.

**Eliminar un plan (Administrador)**

1. Pulse el ícono de papelera (no aparece en el plan activo).
2. Confirme. El plan se desactiva y deja de mostrarse; su información no se borra.

> ⚠️ **Editar un plan.** En la versión actual, al guardar cambios con el ícono de lápiz el plan deja de aparecer en la lista (comportamiento documentado como H-01 en el Documento 3). Evite editar planes hasta que se corrija; si ocurre, solicite al personal técnico su restauración.

### 5.3 Dashboard

Muestra el estado del plan activo.

| Sección | Contenido |
|---|---|
| Tarjetas superiores (6) | Avance Global, Áreas, Indicadores, En Meta, En Progreso, En Riesgo |
| Avance por Área Estratégica | Barras por código de área, coloreadas por semáforo |
| Estado de Indicadores | Gráfica de dona con la cantidad de indicadores en cada estado |
| Evolución del Avance Global | Línea con el promedio mensual de los cálculos realizados (aparece si hay historial) |
| Indicadores Destacados | Los 5 con mayor cumplimiento |
| Indicadores en Riesgo | Los 5 con menor cumplimiento |
| Avance Detallado por Área | Barra y porcentaje por área |

El *Avance Global* y el avance de cada área son el **promedio simple** del cumplimiento de sus indicadores.

📷 *Captura sugerida: Dashboard — `img/04_dashboard.png`*

### 5.4 Estructura PDU

Muestra el plan como un árbol: **Área → Objetivo General → Objetivo Específico → Meta → Indicadores**, con una barra y el porcentaje de avance en cada nivel. Cada nivel tiene un color (ver la leyenda al pie de la página).

**Consultar**

1. Elija el plan en el selector de la parte superior izquierda.
2. Pulse un elemento para expandirlo o contraerlo, o use **Expandir todo** / **Contraer todo**.
3. En cada indicador se ve su nombre, su porcentaje y, debajo, su fórmula.

**Crear elementos (Administrador)**

1. **Nueva Área**: botón superior derecho. Diligencie *Código*, *Orden*, *Nombre* y *Descripción* y pulse **Crear**.
2. **Objetivo General**: pulse **+** en la fila del área o el botón **Nuevo Objetivo General** al final de la lista del área.
3. **Objetivo Específico**: **+** en el objetivo general o **Nuevo Objetivo Específico**.
4. **Meta**: **+** en el objetivo específico o **Nueva Meta**. Además: *Año Meta*, *Línea Base*, *Valor Meta* y *Unidad*.

El formulario muestra a qué elemento quedará vinculado (*Vinculado a: …*).

> Desde esta pantalla solo se **crean** elementos. Las metas se editan y desactivan en *Metas*. Las áreas y los objetivos no se pueden editar ni desactivar desde la interfaz; solicítelo al personal técnico.

📷 *Captura sugerida: árbol expandido con formulario de creación — `img/05_estructura.png`*

### 5.5 Metas

Tabla con código, nombre (con área y año), objetivo específico, línea base, valor meta y barra de avance. Use **Buscar meta…** para filtrar por nombre o código.

**Crear (Administrador)**: **Nueva Meta** → elija el *Objetivo Específico* y diligencie los campos → **Guardar**.
**Editar (Administrador)**: ícono de lápiz → modifique → **Guardar**. El objetivo específico no se puede cambiar aunque aparezca en el formulario.
**Desactivar (Administrador)**: ícono de papelera → confirme. Los indicadores de esa meta no se desactivan automáticamente; desactívelos en *Indicadores* si corresponde.

### 5.6 Indicadores

Cada indicador se muestra en una tarjeta con su estado (semáforo), área, nombre, meta, barra de cumplimiento, valor actual, valor meta y unidad. Pulse la flecha para ver la **fórmula**, la descripción, la línea base y el período. Use **Buscar indicador…** para filtrar por nombre o área.

📷 *Captura sugerida: lista de indicadores con uno expandido — `img/06_indicadores.png`*

**Ver el historial (todos)**: ícono de reloj → tabla con fecha, período, valor y cumplimiento de cada cálculo (últimos 50).

**Crear un indicador (Administrador)**

1. Pulse **Nuevo Indicador**.
2. Elija la **Meta asociada** y escriba el **Nombre**.
3. Escriba la **Fórmula**. Debajo aparecen las variables del plan: pulse una para insertarla al final de la fórmula. Use `+`, `-`, `*`, `/` y paréntesis.
4. Diligencie **Línea Base**, **Valor Meta**, **Unidad de Medida**, **Período de Cálculo** y **Descripción**.
5. Pulse **Guardar**.
6. Pulse **Recalcular** (ícono de flechas circulares) para obtener el primer resultado.

> El sistema **no revisa la fórmula al guardar**. Compruébela siempre con **Recalcular**: si tiene un error, aparece *Error en fórmula "…": …* indicando la causa (por ejemplo *Undefined symbol Total_Docente* cuando el nombre no coincide exactamente con una variable).

**Recalcular (Administrador)**: ícono de flechas → el sistema evalúa la fórmula con los valores actuales y muestra *Recalculado: valor (porcentaje %)*.
**Editar / Desactivar (Administrador)**: íconos de lápiz y papelera. La meta asociada no se puede cambiar al editar.

**Cómo se calcula el cumplimiento**

`Cumplimiento = (Valor actual − Línea base) / (Valor meta − Línea base) × 100`

- Si el resultado es negativo se muestra 0 %. Puede superar 100 % si se excede la meta.
- Sirve también para indicadores que deben **bajar** (por ejemplo, deserción con línea base 22 % y meta 10 %: un valor de 18,8 % da 26,67 % de cumplimiento).
- Si el valor meta es 0, el cumplimiento siempre es 0 %.

### 5.7 Variables

Tabla con **Nombre (en fórmula)**, descripción, valor actual y unidad. Use **Buscar variable…**.

📷 *Captura sugerida: tabla de variables con valores en edición — `img/07_variables.png`*

**Ver el historial (todos)**: ícono de reloj → valores anteriores con fecha, usuario y observación.

**Crear (Administrador)**: **Nueva Variable** → *Nombre* (los espacios se convierten en `_`; debe ser único en el plan), *Valor Actual*, *Descripción*, *Unidad* → **Guardar**. El nombre no se puede cambiar después.

**Actualizar valores (Administrador)**

```mermaid
flowchart LR
    A[Clic sobre el valor] --> B[Escribir el nuevo valor]
    B --> C{¿Cómo guardar?}
    C -- "Ícono guardar de la fila" --> D[Se guarda solo esa variable<br/>NO recalcula indicadores]
    C -- "Botón verde Guardar N cambios" --> E[Se guardan todas las editadas<br/>y SE RECALCULAN todos los indicadores]
```

1. Haga clic sobre el valor de una variable; se convierte en casilla editable.
2. Escriba el nuevo valor. Puede repetir con varias variables.
3. Para guardar y recalcular, pulse el botón verde **Guardar N cambios** (arriba a la derecha). El sistema informa cuántos indicadores recalculó.
4. Para descartar una edición, pulse **✕** en la fila.

> Recomendación: use siempre **Guardar N cambios**, incluso para una sola variable, para que los indicadores queden actualizados.

> **Variables y áreas.** Para que un Encargado pueda reportar una variable mediante solicitud, la variable debe estar asignada a su área. Esa asignación **no se hace desde la pantalla**: la realiza el personal técnico.

### 5.8 Reportes

1. Abra **Reportes**.
2. Elija el plan en el selector (por defecto, el plan activo). Se muestra una vista previa: avance global, total de indicadores, en meta, en riesgo, avance por área e indicadores destacados y con bajo avance.
3. Pulse **Exportar PDF** o **Exportar Excel**. El archivo se descarga como `reporte-plan-<número>.pdf` o `.xlsx`.

El contenido de cada archivo se describe en la sección 8.

### 5.9 Solicitudes de cambio

Las variables a cargo de un área no se modifican directamente: el Encargado solicita el cambio, el Líder lo revisa y el Administrador da la aprobación final. **El valor solo cambia cuando el Administrador aprueba.**

```mermaid
flowchart LR
    E[Encargado registra] --> PL[Pendiente líder]
    PL -- Líder aprueba --> PA[Pendiente administrador]
    PL -- Líder rechaza --> RL[Rechazada por el líder]
    PA -- Administrador aprueba --> AP[Aprobada y aplicada<br/>variable actualizada<br/>indicadores recalculados]
    PA -- Administrador rechaza --> RA[Rechazada por el admin.]
```

**Elementos de la pantalla**

- **Aviso de período**: verde con nombre y fechas si hay un período activo; amarillo si no lo hay.
- **Botones de filtro**: *Todas* y un botón por estado con la cantidad. Para el Líder, *Pendiente líder* se llama **Por revisar**; para el Administrador, *Pendiente administrador* se llama **Por revisar**. Ambos abren la página en su bandeja.
- **Tabla**: número, variable (y área), solicitante, período, valor anterior, valor propuesto, estado, fecha de envío y acciones (👁 ver detalle; ✔ y ✖ si le corresponde decidir).

📷 *Captura sugerida: bandeja de solicitudes del Líder — `img/08_solicitudes.png`*

#### 5.9.1 Registrar una solicitud (Encargado de Área)

1. Abra **Solicitudes de Cambio** y verifique el aviso verde de período activo.
2. Pulse **Nueva Solicitud**.
3. Elija la **Variable a modificar**. Solo aparecen las variables de su área; el sistema muestra su valor actual.
4. Escriba el **Nuevo valor propuesto** (número; admite decimales).
5. Escriba la **Justificación del cambio**.
6. Adjunte los **documentos soporte**: pulse el recuadro o arrastre los archivos. Mínimo 1 y máximo 10, de hasta 10 MB cada uno. Formatos: PDF, Word (doc, docx, odt), Excel (xls, xlsx, ods, csv), PowerPoint (ppt, pptx), texto (txt) e imágenes (png, jpg, jpeg, gif, webp). Quite un archivo con ✕.
7. Pulse **Enviar a revisión del líder**. La solicitud queda en *Pendiente líder*.

📷 *Captura sugerida: formulario de nueva solicitud — `img/09_nueva_solicitud.png`*

#### 5.9.2 Revisar una solicitud (Líder de Área)

1. Abra **Solicitudes de Cambio**; la bandeja **Por revisar** muestra las solicitudes de su área.
2. Pulse 👁 para ver el detalle y descargue los soportes haciendo clic en cada documento.
3. Pulse **Aprobar** o **Rechazar**.
   - **Aprobar**: observación opcional. La solicitud pasa al Administrador; **el valor todavía no cambia**.
   - **Rechazar**: la **observación es obligatoria**. La solicitud termina y el valor no cambia.
4. Confirme en la ventana de resolución.

#### 5.9.3 Aprobación final (Administrador)

1. Abra **Solicitudes de Cambio**; la bandeja **Por revisar** muestra las solicitudes aprobadas por los líderes.
2. Revise el detalle, la observación del líder y los soportes.
3. Pulse **Aprobar**: la ventana indica el valor actual y el nuevo. Al confirmar, el sistema actualiza la variable, la registra en su historial y **recalcula todos los indicadores del plan**.
4. O pulse **Rechazar** con observación obligatoria; el valor no cambia.

#### 5.9.4 Consultar el detalle y el historial (todos)
En el detalle (👁) se ve:

- La **barra de etapas**: Registro → Revisión líder → Aprobación admin., con verde (cumplida), amarillo (en curso) o rojo (rechazada).
- Variable y su área, estado, valor anterior y propuesto, solicitante, período y justificación.
- Observaciones del líder y del administrador, con su nombre.
- Documentos soporte con tamaño, para descargar.
- **Historial**: cada acción con la persona y la fecha y hora.

### 5.10 Períodos de seguimiento (Administrador)

Los Encargados solo pueden registrar solicitudes mientras haya un período **activo** y la fecha actual esté entre su inicio y su cierre.

```mermaid
flowchart LR
    N[Nuevo Periodo<br/>14 a 21 días] --> P[Programado]
    P -- Editar --> P
    P -- Activar --> A[Activo<br/>los Encargados reportan]
    A -- Cerrar --> C[Cerrado<br/>Finalizado]
```

1. Abra **Períodos** → **Nuevo Periodo**.
2. Escriba el *Nombre* (ej. *Seguimiento II-2026*), la *Fecha de inicio* y la *Fecha de cierre*. La diferencia entre las fechas debe ser de **14 a 21 días**.
3. Pulse **Crear**. Queda *Programado*; puede editarlo con el lápiz.
4. Cuando deba abrirse el reporte, pulse **Activar** ▶ y confirme. Solo puede haber un período activo por plan; un período cerrado no puede reactivarse.
5. Al terminar, pulse **Cerrar** ⏹ y confirme.

> Active el período en su fecha de inicio: si lo activa antes, los Encargados verán el aviso verde pero el sistema rechazará sus solicitudes por estar fuera de fechas. El sistema no abre ni cierra períodos automáticamente.
> Cerrar un período no detiene las solicitudes ya enviadas: Líderes y Administrador pueden seguir resolviéndolas.

📷 *Captura sugerida: lista de períodos — `img/10_periodos.png`*

### 5.11 Usuarios (Administrador)

La página muestra el cuadro **Responsables por área estratégica** (encargado y líder de cada área del plan activo; ⚠ *Sin asignar* si falta alguno) y la tabla de usuarios con rol, áreas, estado y último acceso.

📷 *Captura sugerida: cuadro de responsables y tabla de usuarios — `img/11_usuarios.png`*

**Crear un usuario**

1. Pulse **Nuevo Usuario**.
2. Diligencie *Nombre completo*, *Correo electrónico* y *Contraseña* (mínimo 6 caracteres).
3. Elija el *Rol*: Consultor, Administrador, Encargado de Área Estratégica o Líder de Área Estratégica.
4. Si es Encargado o Líder, marque las **áreas** a su cargo. Las áreas ya ocupadas aparecen deshabilitadas con *— asignada a …*.
5. Pulse **Guardar**.

**Editar un usuario**: lápiz → modifique datos, rol, estado o áreas. Para cambiar la contraseña, escriba una nueva; si deja el campo vacío, se conserva la actual.

**Cambiar al responsable de un área**: quite el área al responsable actual (o desactívelo) y luego asígnela al nuevo.

**Desactivar**: papelera → confirme. El usuario no podrá ingresar y su cargo en el área queda libre. No puede desactivarse a sí mismo.

> Si cambia el **rol** de un usuario, este debe cerrar sesión y volver a ingresar. Los cambios de **áreas** aplican de inmediato.
> Al editar un usuario, sus áreas se reemplazan por las marcadas, que son solo las del plan activo.

---

## 6. Formularios y campos

Los campos marcados con * son obligatorios.

| Formulario | Campo | Descripción y reglas |
|---|---|---|
| Plan | Nombre del plan * | Título del plan |
| | Descripción | Texto libre |
| | Año de inicio *, Año de fin * | Entre 2000 y 2100 |
| Área / Objetivo | Código | Ej. `AE1`, `AE1-OG1` |
| | Orden | Posición en la lista (mínimo 1) |
| | Nombre * | |
| | Descripción | |
| Meta | Objetivo Específico * | Solo en la página *Metas* |
| | Código, Año Meta, Unidad, Descripción | Opcionales |
| | Nombre de la Meta * | |
| | Línea Base | Valor de partida; por defecto 0 |
| | Valor Meta * | Valor a alcanzar |
| Indicador | Meta asociada * | |
| | Nombre del indicador * | |
| | Fórmula * | Nombres de variables exactamente como están registrados, con operadores `+ - * /` y paréntesis |
| | Línea Base, Valor Meta * | Base del cálculo de cumplimiento |
| | Unidad de Medida | Ej. `%`, `estudiantes` |
| | Período de Cálculo | Anual, Semestral, Trimestral o Mensual (informativo) |
| Variable | Nombre * | Sin espacios; único en el plan; no editable después |
| | Valor Actual | Número; admite decimales |
| | Descripción, Unidad | |
| Período | Nombre del periodo * | |
| | Fecha de inicio *, Fecha de cierre * | Diferencia de 14 a 21 días |
| Usuario | Nombre completo *, Correo electrónico * | El correo es único |
| | Contraseña * (al crear) | Mínimo 6 caracteres |
| | Rol | Determina permisos y si se asignan áreas |
| | Estado (al editar) | Activo / Inactivo |
| | Áreas estratégicas asignadas | Solo para Encargado y Líder |
| Solicitud | Variable a modificar * | Solo variables de su área |
| | Nuevo valor propuesto * | Número |
| | Justificación del cambio * | |
| | Documentos soporte * | 1 a 10 archivos, 10 MB cada uno |
| Resolución | Observación | Obligatoria para rechazar; opcional para aprobar |

---

## 7. Estados, alertas y mensajes

### 7.1 Estados de una solicitud

| Estado | Color | Significado | Siguiente paso |
|---|---|---|---|
| Pendiente líder | Amarillo | Registrada, en espera del líder | El líder aprueba o rechaza |
| Rechazada por el líder | Rojo | No aprobada por el líder | Ninguno; registrar una nueva si procede |
| Pendiente administrador | Azul | Aprobada por el líder | El administrador aprueba o rechaza |
| Aprobada y aplicada | Verde | Valor aplicado y indicadores recalculados | Ninguno |
| Rechazada por el admin. | Rojo | No aprobada por el administrador | Ninguno; registrar una nueva si procede |

Una solicitud enviada no se puede modificar, retirar ni reabrir.

### 7.2 Estados de un período

| Estado | Significado | Acciones disponibles |
|---|---|---|
| Programado (amarillo) | Creado, aún no abierto | Editar, Activar |
| Activo (verde) | Abierto para solicitudes dentro de sus fechas | Cerrar |
| Cerrado (gris) | Finalizado | Ninguna (*Finalizado*) |

### 7.3 Otros estados

| Elemento | Estados |
|---|---|
| Plan | **Plan Activo** (etiqueta verde) / **Inactivo** (gris) |
| Usuario | **Activo** (verde) / **Inactivo** (rojo; fila atenuada) |
| Indicador | **En Meta** / **En Progreso** / **En Riesgo** |

### 7.4 Avisos de la interfaz

| Aviso | Dónde | Qué significa |
|---|---|---|
| *No hay un plan activo seleccionado. Ve a la sección Planes y activa un plan.* | Dashboard, Indicadores, Metas, Variables, Solicitudes | No hay planes disponibles |
| *No hay variables creadas para este plan…* | Formulario de indicador | Debe crear variables antes |
| Aviso amarillo *No hay un periodo de seguimiento activo…* | Solicitudes | No se pueden registrar solicitudes |
| ⚠ *Sin asignar* | Usuarios | El área no tiene encargado o líder; sus solicitudes no pueden tramitarse |
| Los períodos deben tener una duración de 14 a 21 días… | Períodos | Regla de duración |

---

## 8. Reportes

### 8.1 Reporte PDF

| Sección | Contenido |
|---|---|
| Encabezado | SIGEPU, nombre del plan y vigencia |
| Tarjetas | Avance global, número de indicadores, en meta (≥ 90 %), en riesgo (< 50 %) |
| Avance por Área Estratégica | Barra coloreada y porcentaje por área |
| Detalle de Indicadores por Área | Por cada indicador: nombre, meta, fórmula, línea base, meta, valor actual, unidad, objetivos, período y porcentaje con su estado |
| Variables del Plan | Nombre, descripción, valor y unidad |
| Pie | Fecha y hora de generación |

### 8.2 Reporte Excel

| Hoja | Contenido |
|---|---|
| Resumen | Avance global y totales (áreas, objetivos, metas, indicadores y su distribución por estado); tabla de áreas con avance y estado |
| Indicadores | Una fila por indicador con área, objetivos, meta, fórmula, unidad, línea base, valor meta, valor actual, cumplimiento, estado y período |
| Jerarquía | Áreas, objetivos generales, objetivos específicos y metas con número de indicadores y avance |
| Variables | Nombre, descripción, valor actual y unidad |

Las celdas de avance y estado se colorean con el semáforo.

### 8.3 Interpretación

- Los reportes reflejan el **último cálculo guardado**. Si se modificaron variables sin recalcular, el reporte no lo mostrará.
- El avance de áreas, objetivos y metas es el promedio simple de sus indicadores.
- Las cifras del *Dashboard* y del reporte pueden diferir si se desactivaron objetivos o metas sin desactivar sus indicadores: el reporte los excluye y el *Dashboard* no.

---

## 9. Errores frecuentes y cómo solucionarlos

| Mensaje o situación | Causa | Qué hacer |
|---|---|---|
| *Credenciales inválidas* | Correo o contraseña incorrectos, o usuario inactivo | Verifique los datos; si persiste, contacte al Administrador |
| La sesión se cierra y vuelve a la pantalla de ingreso | La sesión expiró (24 h) | Ingrese de nuevo |
| *Solo administradores* / *Sin permisos suficientes* | Su rol no permite la acción | Contacte al Administrador |
| *Nueva Solicitud* deshabilitado o *No hay un periodo de seguimiento activo en este momento* | No hay período activo | Espere a que el Administrador lo active |
| *El período de reporte está fuera de las fechas habilitadas* | El período está activo pero hoy está fuera de sus fechas. También puede ocurrir el último día después de las 7:00 p. m. | Registre dentro de las fechas y con anticipación al cierre |
| No aparece la variable que quiere reportar | La variable no está asignada a su área | Pida al Administrador que gestione la asignación con el personal técnico |
| *El área no tiene un líder asignado. Contacte al administrador.* | Falta el Líder del área | El Administrador debe asignarlo en *Usuarios* |
| *Ya existe una solicitud en trámite para esta variable en el período actual* | Hay otra solicitud pendiente de la misma variable | Espere a que se resuelva |
| *Debe adjuntar al menos un documento soporte* / *Adjunte al menos un documento soporte* | No adjuntó archivos | Adjunte al menos uno |
| *Cada archivo debe pesar máximo 10 MB* | Archivo muy grande | Comprima o divida el documento |
| *Máximo 10 archivos por solicitud* | Más de 10 archivos | Agrupe documentos |
| *Tipo de archivo no permitido…* | Extensión no admitida | Convierta a PDF u otro formato permitido |
| *La observación es requerida para rechazar* | Rechazo sin observación | Escriba el motivo |
| *Solicitud no encontrada* | La solicitud no pertenece a su área o no existe | Verifique el área asignada |
| *La variable ya no está activa* | La variable se desactivó tras registrar la solicitud | El Administrador solo puede rechazarla |
| *Error en fórmula "…": Undefined symbol X* | La fórmula usa un nombre que no es una variable del plan | Corrija el nombre (mayúsculas incluidas) |
| Un indicador queda en 0 % después de guardar variables | Su fórmula tiene un error | Pulse *Recalcular* en el indicador para ver el error y corríjalo |
| El indicador no cambia después de editar una variable | Se guardó solo esa fila | Use *Guardar N cambios* o *Recalcular* |
| *La duración del período debe ser entre 14 y 21 días…* | Fechas fuera de rango | Ajuste las fechas |
| *Ya existe un período activo para este plan* | Otro período está activo | Ciérrelo primero |
| *Ya hay un encargado/líder asignado en: …* | El cargo está ocupado | Libere el cargo antes de asignarlo |
| *Email ya registrado* | El correo ya existe | Use otro correo o edite el usuario existente |
| *No se puede eliminar el plan activo…* | Se intentó eliminar el plan activo | Active otro plan primero |
| Un plan desapareció tras editarlo | Comportamiento conocido (H-01) | Solicite su restauración al personal técnico |
| *Error descargando archivo* | Fallo al generar o descargar el reporte | Reintente; si persiste, informe al personal técnico |

---

## 10. Recomendaciones de uso

1. **Administrador**: antes de abrir un período, verifique en *Usuarios* que todas las áreas tengan encargado y líder, y confirme con el personal técnico que las variables de cada área estén asignadas.
2. Compruebe cada indicador nuevo o editado con **Recalcular**.
3. Al modificar variables directamente, use **Guardar N cambios** para que los indicadores se recalculen.
4. Active los períodos en su fecha de inicio y comunique a las áreas su apertura y cierre (el sistema no envía notificaciones).
5. **Encargados**: registre sus solicitudes con anticipación al último día del período y adjunte soportes legibles y completos.
6. **Líderes y Administrador**: escriba observaciones claras; quedan en el historial y son la única retroalimentación que recibe el Encargado.
7. Cierre la sesión al terminar, especialmente en equipos compartidos.
8. No comparta su contraseña. Para cambiarla, solicítelo al Administrador (el sistema no tiene opción de cambio por el propio usuario).
9. Antes de desactivar una meta u objetivo, desactive sus indicadores para que el *Dashboard* y los reportes coincidan.

---

## 11. Preguntas frecuentes

**¿Cómo consulto otro plan?**
En *Estructura PDU* y *Reportes* use el selector de plan. Para que todas las pantallas usen otro plan, el Administrador debe activarlo en *Planes*.

**¿Por qué aprobé una solicitud como líder y el valor no cambió?**
Es lo esperado: el valor cambia solo con la aprobación del Administrador.

**¿Puedo modificar o retirar una solicitud enviada?**
No. Si contiene un error, pida al Líder que la rechace con una observación y registre una nueva.

**¿Por qué el valor anterior de la solicitud no coincide con el valor actual de la variable?**
El valor anterior es el que tenía la variable al registrar la solicitud. Si cambió después, al aprobar se reemplaza el valor vigente en ese momento y el historial guarda cuál era.

**¿Cómo cambio mi contraseña?**
El sistema no tiene opción para que el usuario la cambie. Solicítelo al Administrador, quien la cambia editando su usuario.

**Olvidé mi contraseña.**
Contacte al Administrador. No hay recuperación por correo.

**¿Se pueden recuperar registros eliminados?**
Sí. El sistema desactiva los registros en lugar de borrarlos; el personal técnico puede reactivarlos.

**¿Qué significa el período de cálculo de un indicador?**
Es un dato informativo (anual, semestral, trimestral o mensual). El sistema no programa cálculos según ese valor.

**¿Puedo ser Encargado de un área y Líder de otra?**
No. Cada usuario tiene un solo rol, y el rol define si es Encargado o Líder en todas sus áreas.

*Fin del Documento 5.*
