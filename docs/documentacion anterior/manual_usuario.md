# SIGEPU — Sistema de Gestión del Plan de Desarrollo Universitario
## Manual de Usuario

**Versión:** 2.0
**Fecha:** Noviembre 2026

---

## Tabla de Contenidos

1. [¿Qué es SIGEPU?](#1-qué-es-sigepu)
2. [Acceso al Sistema](#2-acceso-al-sistema)
3. [Navegación General](#3-navegación-general)
4. [Tablero de Control (Dashboard)](#4-tablero-de-control-dashboard)
5. [Estructura del Plan](#5-estructura-del-plan)
6. [Planes de Desarrollo](#6-planes-de-desarrollo)
7. [Áreas, Objetivos y Metas](#7-áreas-objetivos-y-metas)
8. [Indicadores](#8-indicadores)
9. [Variables](#9-variables)
10. [Reportes](#10-reportes)
11. [Usuarios](#11-usuarios)
12. [Períodos de Seguimiento](#12-períodos-de-seguimiento)
13. [Solicitudes de Cambio de Variables](#13-solicitudes-de-cambio-de-variables)
14. [Cambiar Contraseña](#14-cambiar-contraseña)
15. [Preguntas Frecuentes](#15-preguntas-frecuentes)

---

## 1. ¿Qué es SIGEPU?

**SIGEPU** es el sistema de la universidad para hacer seguimiento al **Plan de Desarrollo Institucional**. Con él puede:

- Ver el avance de metas e indicadores en tiempo real.
- Consultar el cumplimiento por área estratégica.
- Actualizar los datos (variables) que alimentan los cálculos automáticos.
- Solicitar, revisar y aprobar cambios en las variables de cada área, con documentos de soporte.
- Exportar reportes en PDF o Excel.

El sistema tiene cuatro tipos de usuario:

| Tipo | ¿Qué puede hacer? |
|---|---|
| **Administrador** | Ver todo + crear, editar y eliminar registros. Da la **aprobación final** a las solicitudes de cambio de todas las áreas |
| **Consultor** | Solo consultar información y el estado de las solicitudes (sin modificar) |
| **Encargado de Área** | Registrar solicitudes de cambio de las variables de **su** área, con justificación y documentos de soporte |
| **Líder de Área** | Revisar las solicitudes de **su** área y aprobarlas o rechazarlas con observaciones |

> Cada área estratégica tiene **un** encargado y **un** líder. Los asigna el administrador en **Usuarios**.

---

## 2. Acceso al Sistema

### Iniciar sesión

1. Abra su navegador y vaya a la dirección del sistema.
2. Ingrese su **correo electrónico** y **contraseña**.
3. Haga clic en **Iniciar sesión**.

> Si su contraseña es incorrecta, el sistema mostrará un mensaje de error en rojo. Verifique que no haya espacios al escribir.

### Cerrar sesión

Haga clic en el ícono de su perfil en la esquina superior derecha y seleccione **Cerrar sesión**. Su sesión expira automáticamente después de 24 horas.

---

## 3. Navegación General

Al ingresar verá la pantalla principal con dos elementos de navegación:

**Barra lateral izquierda (Menú)**

```
📊  Dashboard
🏗️  Estructura
📋  Planes
📌  Indicadores
📐  Metas
🔢  Variables
📄  Reportes

SEGUIMIENTO
📬  Solicitudes de Cambio   (todos los usuarios)
📅  Períodos                (solo administradores)

ADMINISTRACIÓN
👤  Usuarios                (solo administradores)
```

**Barra superior**
- Nombre del plan activo (puede cambiarlo desde el selector).
- Correo del usuario conectado y su rol (Administrador, Consultor, Encargado de Área o Líder de Área).
- Botón de cerrar sesión.

### Cambiar el plan activo

En la barra superior hay un selector de plan. Haga clic sobre él, elija el plan que desea consultar y todos los datos de la pantalla se actualizarán automáticamente.

---

## 4. Tablero de Control (Dashboard)

El Dashboard es la pantalla principal. Muestra un resumen del estado del plan activo.

### Tarjetas de Resumen (KPIs)

En la parte superior encontrará cuatro tarjetas:

| Tarjeta | Qué muestra |
|---|---|
| **Total de Indicadores** | Cantidad total de indicadores del plan |
| **En Meta** | Indicadores con ≥ 90% de cumplimiento |
| **En Progreso** | Indicadores entre 50% y 89% |
| **En Riesgo** | Indicadores por debajo del 50% |

### Sistema de Semáforos

Cada indicador tiene un color de estado:

- 🟢 **Verde — En Meta**: el indicador ha alcanzado o superado el 90% de su objetivo.
- 🟡 **Amarillo — En Progreso**: avance entre el 50% y el 89%.
- 🔴 **Rojo — En Riesgo**: avance menor al 50%, requiere atención.

### Gráficas

- **Progreso por Área**: gráfica de barras con el porcentaje promedio de cada área estratégica.
- **Estado de Cumplimiento**: gráfica de dona mostrando la distribución de indicadores por color.
- **Evolución**: gráfica de línea con la evolución del cumplimiento a lo largo del tiempo.

### Listas rápidas

- **Mejores indicadores**: los que tienen mayor porcentaje de cumplimiento.
- **Indicadores en riesgo**: los que necesitan atención urgente.

---

## 5. Estructura del Plan

La página **Estructura** muestra la organización completa del plan en forma de árbol expandible.

```
Plan de Desarrollo 2022-2026
  └── Área Estratégica 1: Docencia
        └── Objetivo General 1.1: Mejorar la calidad académica
              └── Objetivo Específico 1.1.1: Capacitar docentes
                    └── Meta 1.1.1.1: 80% docentes capacitados
                          └── Indicador: % docentes con certificación
  └── Área Estratégica 2: Investigación
        └── ...
```

### Cómo usar la estructura

- Haga clic en cualquier elemento para **expandir o colapsar** sus subniveles.
- Use esta vista para **entender cómo se organiza el plan** antes de ingresar datos.
- Los iconos de colores indican el estado actual de cada indicador dentro del árbol.

---

## 6. Planes de Desarrollo

> Solo disponible para **administradores**.

### Ver la lista de planes

En el menú, haga clic en **Planes**. Verá una tabla con todos los planes registrados, su período y si están activos o no.

### Crear un nuevo plan

1. Haga clic en el botón **+ Nuevo Plan**.
2. Complete los campos:
   - **Nombre**: título del plan (ej.: "Plan de Desarrollo 2026-2030").
   - **Descripción**: resumen del plan (opcional).
   - **Año de inicio** y **Año de fin**.
3. Haga clic en **Guardar**.

### Activar un plan

Solo puede estar **un plan vigente** a la vez. Para activar un plan:

1. En la lista de planes, ubique el plan deseado.
2. Haga clic en el botón **Activar**.
3. Confirme la acción. El plan anterior quedará como inactivo automáticamente.

> ⚠️ Al activar un nuevo plan, los datos del plan anterior no se pierden. Puede seguir consultándolos seleccionando ese plan en el selector de la barra superior.

### Editar o eliminar un plan

- **Editar**: haga clic en el ícono de lápiz ✏️ junto al plan.
- **Eliminar**: haga clic en el ícono de papelera 🗑️. El plan se desactiva (no se borra permanentemente).

---

## 7. Áreas, Objetivos y Metas

Estas secciones se administran a través de la página **Metas** y de la vista de **Estructura**. Siguen el mismo patrón de formularios.

### Crear un Área Estratégica

1. Vaya a **Estructura** o **Metas**.
2. Haga clic en **+ Nueva Área**.
3. Ingrese el **código** (ej.: "A1"), el **nombre** y el **orden de aparición**.
4. Guarde.

### Crear un Objetivo General

1. Seleccione el área a la que pertenecerá.
2. Haga clic en **+ Objetivo General**.
3. Complete código, nombre y descripción.
4. Guarde.

### Crear un Objetivo Específico

Similar al objetivo general, pero seleccionando primero el objetivo general al que pertenece.

### Crear una Meta

1. Seleccione el objetivo específico al que pertenece la meta.
2. Haga clic en **+ Nueva Meta**.
3. Complete:
   - **Nombre** de la meta.
   - **Línea Base**: valor de partida (punto de inicio).
   - **Valor Meta**: valor objetivo a alcanzar.
   - **Unidad de medida** (ej.: %, número, personas).
4. Guarde.

---

## 8. Indicadores

Los indicadores miden el avance de cada meta mediante **fórmulas matemáticas** que se calculan automáticamente a partir de variables.

### Ver la lista de indicadores

Haga clic en **Indicadores** en el menú. Verá una tabla con todos los indicadores del plan activo, su estado (semáforo) y el porcentaje de cumplimiento.

### Crear un indicador (solo administradores)

1. Haga clic en **+ Nuevo Indicador**.
2. Complete:
   - **Nombre**: descripción clara del indicador.
   - **Meta asociada**: seleccione la meta que medirá este indicador.
   - **Fórmula**: expresión matemática usando los nombres de las variables.
     - Ejemplo: `(Graduados_Oportunos / Total_Matriculados) * 100`
     - Los nombres deben coincidir exactamente con los nombres de las variables registradas en el plan.
   - **Línea Base**: valor inicial del indicador.
   - **Valor Meta**: valor objetivo.
   - **Período de cálculo**: anual, semestral o trimestral.
3. Haga clic en **Guardar**.

> 💡 El sistema valida automáticamente que la fórmula sea correcta. Si hay un error, le indicará dónde está el problema.

### Recalcular un indicador

Si actualizó las variables y quiere ver el nuevo resultado:

1. En la lista de indicadores, haga clic en el botón **Recalcular** (ícono de refrescar 🔄) del indicador deseado.
2. El sistema evaluará la fórmula con los valores actuales de las variables y actualizará el porcentaje de cumplimiento.

### Ver el historial de un indicador

Haga clic en el ícono de historial 📜 del indicador. Verá una lista de todos los cálculos anteriores con:
- Fecha y hora del cálculo.
- Valor calculado.
- Porcentaje de cumplimiento.
- Valores de las variables usadas en ese cálculo.

---

## 9. Variables

Las variables son los **datos de entrada** que alimentan las fórmulas de los indicadores. Por ejemplo, si un indicador calcula `(Graduados / Total) * 100`, entonces `Graduados` y `Total` son variables.

### Ver las variables del plan

Haga clic en **Variables** en el menú. Verá una tabla con todas las variables del plan activo y sus valores actuales.

### Actualizar una variable (edición individual)

1. En la lista, haga clic en el ícono de edición ✏️ junto a la variable.
2. Ingrese el nuevo valor numérico.
3. Opcionalmente, escriba una observación (ej.: "Dato del semestre 2025-2").
4. Haga clic en **Guardar**.

> El sistema registra automáticamente el cambio en el historial.

### Actualizar varias variables a la vez (actualización por lote)

Cuando necesite actualizar muchos valores de una vez:

1. En la lista de variables, active el **modo de edición masiva** (botón "Editar todo").
2. Modifique los valores directamente en la tabla.
3. Haga clic en **Guardar todo**.
4. El sistema actualizará todas las variables y **recalculará automáticamente** todos los indicadores afectados.

### Ver el historial de una variable

Haga clic en el ícono de historial 📜 junto a la variable para ver todos los valores anteriores con fecha, usuario que hizo el cambio y observación.

---

## 10. Reportes

Desde la sección **Reportes** puede exportar la información del plan activo en dos formatos.

### Exportar en PDF

1. Haga clic en **Exportar PDF**.
2. El sistema generará un documento con la estructura del plan, los indicadores y sus valores actuales.
3. El archivo se descargará automáticamente en su computador.

### Exportar en Excel

1. Haga clic en **Exportar Excel**.
2. El archivo `.xlsx` se descargará con hojas organizadas por área estratégica.

> 💡 Los reportes siempre corresponden al **plan activo** seleccionado en la barra superior.

---

## 11. Usuarios

> Solo disponible para **administradores**.

### Ver la lista de usuarios

Haga clic en **Usuarios** en el menú. Verá todos los usuarios registrados con su nombre, correo, rol y estado.

### Crear un nuevo usuario

1. Haga clic en **+ Nuevo Usuario**.
2. Complete:
   - **Nombre completo**
   - **Correo electrónico** (será el nombre de usuario para ingresar)
   - **Contraseña inicial**
   - **Rol**: Consultor, Administrador, Encargado de Área Estratégica o Líder de Área Estratégica
   - **Áreas estratégicas asignadas** (solo para Encargado y Líder): marque las áreas a su cargo.
3. Haga clic en **Guardar**.

> El nuevo usuario podrá iniciar sesión de inmediato con las credenciales creadas. Se recomienda pedirle que cambie su contraseña al primer ingreso.

### Asignar encargados y líderes a las áreas

- Cada área admite **un solo encargado y un solo líder**. En la lista de áreas del formulario, las que ya tienen ese cargo ocupado aparecen deshabilitadas con el texto *"asignada a …"*.
- Para cambiar al responsable de un área, primero quite el área al usuario actual (o desactívelo) y luego asígnela al nuevo.
- El cuadro **Responsables por área estratégica**, en la parte superior de la página, muestra quién es el encargado y el líder de cada área. Las áreas marcadas con ⚠️ **Sin asignar** no pueden tramitar solicitudes hasta completar sus responsables.

> Si cambia el **rol** de un usuario, este debe cerrar sesión y volver a ingresar para que el cambio aplique. Los cambios de **áreas** aplican de inmediato.

### Activar o desactivar un usuario

- Edite el usuario y cambie el campo **Estado**, o use el ícono de papelera 🗑️ para desactivarlo.
- Los usuarios inactivos no pueden iniciar sesión.
- Al desactivar un encargado o líder, su cargo en el área queda libre para asignarlo a otra persona. Su nombre se conserva en el historial de las solicitudes en que participó.

---

## 12. Períodos de Seguimiento

> Solo disponible para **administradores**.

Los encargados solo pueden registrar solicitudes mientras haya un período **activo** y la fecha actual esté entre su inicio y su cierre.

1. En el menú, haga clic en **Períodos** y luego en **+ Nuevo Periodo**.
2. Ingrese el nombre (ej.: "Seguimiento II-2026"), la fecha de inicio y la fecha de cierre. Haga clic en **Crear**.
3. Cuando quiera abrir el reporte, haga clic en **Activar** ▶️.
4. Al terminar, haga clic en **Cerrar** ⏹️. Los encargados ya no podrán enviar solicitudes en ese período.

> Cerrar un período **no** detiene las solicitudes ya enviadas: líderes y administrador pueden seguir resolviéndolas.

---

## 13. Solicitudes de Cambio de Variables

Las variables que pertenecen a un área estratégica no se modifican directamente. El encargado del área solicita el cambio, el líder lo revisa y el administrador da la aprobación final. **El valor de la variable solo cambia cuando el administrador aprueba.**

```
  Encargado registra  →  Líder revisa  →  Administrador aprueba  →  Valor actualizado
                              ↓                    ↓
                          Rechazada            Rechazada
                         (fin, sin cambios)   (fin, sin cambios)
```

### Estados de una solicitud

| Estado | Significado | Siguiente paso |
|---|---|---|
| 🟡 **Pendiente líder** | Recién registrada | El líder del área la aprueba o la rechaza |
| 🔴 **Rechazada por el líder** | El líder no la aprobó | Ninguno. El valor no cambia |
| 🔵 **Pendiente administrador** | El líder la aprobó | El administrador la aprueba o la rechaza |
| 🟢 **Aprobada y aplicada** | El administrador la aprobó | Ninguno. La variable ya tiene el nuevo valor y los indicadores se recalcularon |
| 🔴 **Rechazada por el admin.** | El administrador no la aprobó | Ninguno. El valor no cambia |

Una solicitud rechazada no se puede reabrir. Si es necesario, el encargado registra una nueva con la información corregida.

### 13.1 Registrar una solicitud (Encargado de Área)

1. En el menú, haga clic en **Solicitudes de Cambio**. Verifique el aviso verde de **Periodo activo**; si aparece un aviso amarillo, no hay período abierto.
2. Haga clic en **+ Nueva Solicitud**.
3. Seleccione la **variable**. Solo aparecen las variables de su área. El sistema muestra su valor actual.
4. Escriba el **nuevo valor propuesto**.
5. Escriba la **justificación** del cambio.
6. Adjunte los **documentos soporte**: haga clic en el recuadro o arrastre los archivos.
   - Puede adjuntar hasta **10 archivos** de máximo **10 MB** cada uno.
   - Formatos: PDF, Word (.doc, .docx, .odt), Excel (.xls, .xlsx, .ods, .csv), PowerPoint (.ppt, .pptx), texto (.txt) e imágenes (.png, .jpg, .gif, .webp).
   - Para quitar un archivo antes de enviar, haga clic en la ✕ junto a su nombre.
7. Haga clic en **Enviar a revisión del líder**.

> Solo puede haber **una solicitud en trámite** por variable en cada período. Si el sistema indica que el área no tiene líder asignado, comuníquese con el administrador.

### 13.2 Revisar una solicitud (Líder de Área)

1. Ingrese a **Solicitudes de Cambio**. La pestaña **Por revisar** muestra las solicitudes de su área que esperan su decisión.
2. Haga clic en el ícono 👁️ para ver el detalle: valores, justificación y documentos soporte (haga clic en un documento para descargarlo).
3. Haga clic en **Aprobar** o **Rechazar**.
   - Al aprobar, la observación es opcional. La solicitud pasa a la bandeja del administrador; **el valor todavía no cambia**.
   - Al rechazar, la **observación es obligatoria**: explique el motivo para que el encargado lo conozca.

> Solo verá las solicitudes de las áreas que lidera.

### 13.3 Aprobación final (Administrador)

1. Ingrese a **Solicitudes de Cambio**. La pestaña **Por revisar** muestra las solicitudes que ya aprobaron los líderes.
2. Revise el detalle, la observación del líder y los documentos.
3. Haga clic en **Aprobar** o **Rechazar**.
   - Al **aprobar**, el sistema actualiza el valor de la variable, lo registra en su historial y **recalcula automáticamente todos los indicadores** del plan.
   - Al **rechazar**, la observación es obligatoria y la variable conserva su valor.

> El administrador puede ver las solicitudes de todas las áreas en cualquier estado, pero solo puede decidir sobre las que ya aprobó el líder.

### 13.4 Consultar el historial de una solicitud

Cualquier usuario que pueda ver una solicitud puede abrir su detalle (ícono 👁️). Allí encontrará:

- Una barra de etapas (Registro → Revisión líder → Aprobación admin.) con el punto en que va la solicitud.
- El valor anterior y el propuesto, la justificación y los documentos soporte.
- Las observaciones del líder y del administrador.
- El **Historial**: cada acción con el nombre de la persona y la fecha y hora.

Use los botones de la parte superior de la lista (**Todas**, **Pendiente líder**, **Pendiente administrador**, etc.) para filtrar por estado. Cada botón muestra cuántas solicitudes hay en ese estado.

---

## 14. Cambiar Contraseña

Cualquier usuario puede cambiar su propia contraseña:

1. Haga clic en su nombre en la esquina superior derecha.
2. Seleccione **Cambiar contraseña**.
3. Ingrese su contraseña actual.
4. Ingrese la nueva contraseña (al menos 6 caracteres).
5. Repita la nueva contraseña para confirmar.
6. Haga clic en **Guardar**.

---

## 15. Preguntas Frecuentes

**¿Por qué no veo datos en el Dashboard?**
Verifique que haya un plan seleccionado en la barra superior y que ese plan tenga indicadores y variables configurados.

**¿Qué pasa si cambio el valor de una variable?**
El cambio se guarda en el historial. Para que el indicador muestre el nuevo resultado, debe hacer clic en **Recalcular** en ese indicador, o usar la **actualización por lote** en Variables (que recalcula todo automáticamente).

**¿Por qué mi indicador no cambia después de actualizar variables?**
Debe recalcular el indicador explícitamente. El sistema no recalcula de forma automática al editar una variable de forma individual; solo lo hace con la actualización por lote.

**¿Puedo tener dos planes activos al mismo tiempo?**
No. El sistema permite solo un plan **vigente** a la vez. Sin embargo, puede consultar el historial de cualquier plan seleccionándolo en el selector de la barra superior.

**¿Se pueden recuperar datos eliminados?**
El sistema usa eliminación lógica (los registros se desactivan pero no se borran). Contacte al administrador del sistema si necesita recuperar un registro.

**¿Qué significa la fórmula de un indicador?**
Es una expresión matemática que el sistema evalúa automáticamente. Por ejemplo:
`(Pub_Scopus + Pub_WoS) / Docentes_TC * 100`
significa: *(publicaciones en Scopus + publicaciones en WoS) dividido entre docentes a tiempo completo, multiplicado por 100*.
Los nombres en la fórmula deben coincidir exactamente con los nombres de las variables del plan.

**Soy encargado y el botón "Nueva Solicitud" está deshabilitado.**
No hay un período de seguimiento activo. Solo el administrador puede abrirlo, desde **Períodos**.

**No aparece la variable que quiero modificar.**
La lista solo muestra las variables asignadas a su área. Si la variable debe pertenecer a su área, pida al administrador que la asigne.

**Aprobé una solicitud como líder, pero el valor de la variable no cambió.**
Es lo esperado. El valor solo cambia cuando el **administrador** da la aprobación final.

**¿Puedo modificar o retirar una solicitud ya enviada?**
No. Si contiene un error, pida al líder que la rechace con una observación y registre una nueva.

**¿Por qué el valor anterior de una solicitud no coincide con el valor actual de la variable?**
El valor anterior es el que tenía la variable cuando se registró la solicitud. Si después cambió por otro motivo (por ejemplo, una edición directa del administrador), la aprobación final reemplaza el valor que tenga la variable en ese momento; el sistema guarda en la auditoría cuál era ese valor.

**Olvidé mi contraseña, ¿qué hago?**
Contacte al administrador del sistema para que restablezca su contraseña. El sistema no tiene función de recuperación automática por correo.

**¿Con qué navegadores funciona el sistema?**
El sistema funciona correctamente en las versiones actuales de **Google Chrome**, **Microsoft Edge** y **Mozilla Firefox**. Se recomienda Chrome para una mejor experiencia.

---

*Fin del manual de usuario.*
