# SIGEPU — Sistema de Gestión del Plan de Desarrollo Universitario
## Documento 2. Flujos de Trabajo y Análisis Comparativo

| Campo | Valor |
|---|---|
| Institución | Universidad de Cartagena |
| Versión del documento | 1.0 |
| Fecha | Diciembre de 2026 |
| Documentos relacionados | 01_Especificacion_de_Requisitos.md · 03_Reglas_de_Negocio_y_Validaciones.md |

---

## Índice

1. [Objetivo y alcance](#1-objetivo-y-alcance)
2. [Criterios de clasificación: digitalización frente a automatización](#2-criterios-de-clasificación-digitalización-frente-a-automatización)
3. [Escenario A. Flujo de trabajo sin el aplicativo](#3-escenario-a-flujo-de-trabajo-sin-el-aplicativo)
4. [Escenario B. Flujo de trabajo con el aplicativo](#4-escenario-b-flujo-de-trabajo-con-el-aplicativo)
5. [Escenario C. Comparación](#5-escenario-c-comparación)
6. [Vacíos de información e insumos solicitados](#6-vacíos-de-información-e-insumos-solicitados)

---

## 1. Objetivo y alcance

Este documento describe cómo se gestiona y se hace seguimiento al Plan de Desarrollo **con** el aplicativo SIGEPU, y establece la base para compararlo con el proceso **sin** el aplicativo. El escenario B se reconstruye exclusivamente a partir del código fuente. El escenario A **no está documentado** en el proyecto ni en la documentación existente; por ello, la sección 3 identifica los vacíos y deja preparada la estructura para completarlo, sin suponer actividades que no constan.

---

## 2. Criterios de clasificación: digitalización frente a automatización

Para no confundir una actividad digitalizada con una automatizada, cada actividad del escenario B se clasifica con uno de los siguientes niveles:

| Nivel | Código | Definición aplicada | Ejemplo en SIGEPU |
|---|:-:|---|---|
| Automatizada | **A** | El sistema ejecuta la actividad completa sin intervención humana una vez se cumple el evento que la desencadena. | Recalcular todos los indicadores del plan al aprobar una solicitud. |
| Asistida | **S** | Una persona decide o inicia la actividad, y el sistema ejecuta controles o pasos derivados de forma automática. | Registrar una solicitud: el encargado diligencia; el sistema valida período, área, líder y duplicidad. |
| Digitalizada | **D** | La actividad se realiza en el sistema, pero el contenido y la decisión dependen totalmente de una persona; el sistema solo almacena y muestra. | Escribir la justificación de una solicitud; decidir si se aprueba. |
| Manual | **M** | La actividad ocurre fuera del sistema. | Producir el dato y el documento soporte; asignar una variable a un área (solo en base de datos). |

---

## 3. Escenario A. Flujo de trabajo sin el aplicativo

### 3.1 Estado de la información

Tras revisar el código, los scripts de base de datos, el `README.md` y los documentos de `docs/`, **no se encontró ninguna descripción del proceso anterior** a SIGEPU: no constan etapas, responsables, formatos, herramientas, puntos de control ni tiempos. Tampoco existen plantillas, hojas de cálculo históricas ni actas en el repositorio.

En consecuencia, y siguiendo la indicación de no inventar procesos, **este escenario queda pendiente de levantamiento**. Lo único que el aplicativo permite inferir es *qué información maneja la institución* (plan, áreas, objetivos, metas, indicadores con fórmula, variables, soportes, revisión por un líder y aprobación por la administración), no *cómo* se gestionaba antes.

### 3.2 Estructura preparada para el levantamiento

La siguiente tabla debe diligenciarse con los responsables de la Oficina de Planeación (o la dependencia que corresponda). Las etapas listadas son las que el aplicativo soporta; sirven como guía de entrevista, **no como afirmación** de que existían de esa forma.

| Etapa de referencia | Actividades realizadas | Responsable | Información y documentos | Herramientas | Puntos de control | Dificultades y reprocesos |
|---|---|---|---|---|---|---|
| A1. Formulación y registro de la estructura del plan | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* |
| A2. Definición de indicadores y fórmulas | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* |
| A3. Convocatoria al reporte de avance | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* |
| A4. Reporte de datos por las áreas | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* |
| A5. Revisión del reporte por el responsable del área | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* |
| A6. Consolidación y validación central | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* |
| A7. Cálculo de indicadores y cumplimiento | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* |
| A8. Elaboración y difusión de informes | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* |
| A9. Archivo de soportes y trazabilidad | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* | *Por confirmar* |

El diagrama del escenario A se elaborará cuando se cuente con esta información. Los insumos concretos que se requieren están en la sección 6.

---

## 4. Escenario B. Flujo de trabajo con el aplicativo

### 4.1 Visión general por etapas

El proceso soportado por SIGEPU tiene tres fases: **configuración** (una vez por plan, con ajustes ocasionales), **ciclo de seguimiento** (se repite en cada período) y **consulta y reporte** (continua).

```mermaid
flowchart TD
    subgraph F1[Fase 1. Configuración - Administrador]
      B1[B1. Crear plan y marcarlo vigente]
      B2[B2. Construir estructura: áreas, OG, OE, metas]
      B3[B3. Crear variables del plan]
      B3b[B3b. Asignar cada variable a un área<br/>SOLO EN BASE DE DATOS]
      B4[B4. Crear indicadores con fórmula]
      B5[B5. Crear usuarios y asignar encargado y líder por área]
      B1 --> B2 --> B3 --> B3b --> B4 --> B5
    end

    subgraph F2[Fase 2. Ciclo de seguimiento - se repite por período]
      B6[B6. Crear y activar período de seguimiento]
      B7[B7. Encargado registra solicitudes con soportes]
      B8[B8. Líder revisa: aprueba o rechaza]
      B9[B9. Administrador aprueba o rechaza]
      B10[B10. Sistema aplica valor y recalcula indicadores]
      B11[B11. Administrador cierra el período]
      B6 --> B7 --> B8
      B8 -- aprueba --> B9
      B8 -- rechaza --> FIN1([Solicitud rechazada])
      B9 -- aprueba --> B10
      B9 -- rechaza --> FIN2([Solicitud rechazada])
      B10 --> B11
    end

    subgraph F3[Fase 3. Consulta y reporte - todos los roles]
      B12[B12. Consultar dashboard, estructura, indicadores]
      B13[B13. Exportar PDF o Excel]
    end

    F1 --> F2 --> F3
    ALT[Vía alterna: el Administrador edita variables directamente<br/>sin solicitud ni período] -.-> B10
```

> **Vía alterna.** El Administrador puede modificar los valores de las variables directamente en *Variables*, sin solicitud, sin período y sin revisión del líder. Si guarda en lote, el sistema recalcula los indicadores; si guarda una sola fila, no los recalcula (ver 4.3, B10-alt).

### 4.2 Flujo con responsables (carriles)

```mermaid
flowchart TB
    subgraph ADM[Administrador]
      a1[Crea y activa período]
      a2[Revisa bandeja<br/>Pendiente administrador]
      a3{¿Aprueba?}
      a4[Registra observación<br/>obligatoria]
      a5[Cierra período]
    end
    subgraph ENC[Encargado de Área]
      e1[Obtiene dato y soporte<br/>FUERA DEL SISTEMA]
      e2[Registra solicitud:<br/>variable, valor, justificación, archivos]
    end
    subgraph LID[Líder de Área]
      l1[Revisa bandeja Por revisar]
      l2[Descarga y analiza soportes]
      l3{¿Aprueba?}
      l4[Registra observación<br/>obligatoria]
    end
    subgraph SIS[Sistema]
      s1[Valida período, área,<br/>líder y duplicidad]
      s2[Guarda archivos, solicitud<br/>e historial: Pendiente líder]
      s3[Estado: Pendiente administrador]
      s4[Estado: Rechazada por el líder]
      s5[Aplica valor, historial de variable,<br/>recalcula indicadores:<br/>Aprobada y aplicada]
      s6[Estado: Rechazada por el administrador]
    end
    a1 --> e1 --> e2 --> s1 --> s2 --> l1 --> l2 --> l3
    l3 -- Sí --> s3 --> a2 --> a3
    l3 -- No --> l4 --> s4
    a3 -- Sí --> s5
    a3 -- No --> a4 --> s6
    s5 --> a5
```

### 4.3 Detalle de etapas

| Etapa | Actividad en el sistema | Responsable | Información registrada / consultada / modificada | Validaciones y controles automáticos | Pantalla |
|---|---|---|---|---|---|
| B1 | Crear plan; marcarlo vigente | Administrador | Nombre, descripción, años; marca `vigente` | Campos obligatorios; desmarca los demás planes en una transacción; impide eliminar el vigente | *Planes* |
| B2 | Crear áreas, OG, OE y metas | Administrador | Código, nombre, descripción, orden; en metas: línea base, valor meta, unidad, año | Campos obligatorios; vínculo con el nodo padre | *Estructura PDU*, *Metas* |
| B3 | Crear variables | Administrador | Nombre, descripción, valor inicial, unidad | Nombre único por plan; espacios convertidos en `_` | *Variables* |
| B3b | Asignar variable a un área | Personal técnico | `variables.area_id` | Ninguno en la aplicación (no hay pantalla ni API) | Base de datos |
| B4 | Crear indicadores | Administrador | Meta, fórmula, línea base, valor meta, unidad, período | Campos obligatorios. **La fórmula no se valida al guardar.** | *Indicadores* |
| B5 | Crear usuarios y asignar áreas | Administrador | Datos de usuario, rol, áreas | Correo único; un encargado y un líder por área; áreas ocupadas deshabilitadas | *Usuarios* |
| B6 | Crear y activar período | Administrador | Nombre, fechas; estado | Duración 14–21 días; un solo período activo por plan; editar solo en *Programado*; no reactivar cerrado | *Períodos* |
| B7 | Registrar solicitud | Encargado | Variable, valor anterior (automático), valor propuesto, justificación, archivos | Período activo y en fechas; variable del plan con área; usuario encargado de esa área; área con líder activo; sin otra solicitud en trámite; 1–10 archivos, 10 MB, extensiones permitidas; limpieza de archivos si falla | *Solicitudes de Cambio* |
| B8 | Revisar en primera instancia | Líder | Decisión, observación | Solo solicitudes de sus áreas (otras devuelven *no encontrada*); estado debe ser *Pendiente líder*; observación obligatoria al rechazar | *Solicitudes de Cambio* |
| B9 | Aprobación final | Administrador | Decisión, observación | Estado *Pendiente administrador* y no aplicada; variable activa; observación obligatoria al rechazar; bloqueo contra doble aplicación | *Solicitudes de Cambio* |
| B10 | Aplicar valor y recalcular | Sistema | `variables.valor_actual`, `variable_historico`, `indicadores`, `indicador_historico`, `solicitud_historial` | Transacción única; recalcula **todos** los indicadores activos del plan; registra el valor real previo | — |
| B10-alt | Edición directa de variables | Administrador | Valor de variables | Lote: recalcula todo el plan. Fila individual: solo registra historial, sin recalcular | *Variables* |
| B11 | Cerrar período | Administrador | Estado `cerrado` | Solo desde *Activo*; las solicitudes en trámite pueden seguir resolviéndose | *Períodos* |
| B12 | Consultar avance | Todos | KPIs, gráficas, árbol, listas | Semáforo calculado (≥90 / 50–89,99 / <50) | *Dashboard*, *Estructura PDU*, *Indicadores*, *Metas*, *Variables* |
| B13 | Exportar reportes | Todos | Archivo PDF o Excel del plan elegido | Generación en el servidor con los datos vigentes | *Reportes* |

### 4.4 Ciclo de vida de una solicitud

```mermaid
stateDiagram-v2
    [*] --> pendiente_lider : Encargado registra
    pendiente_lider --> pendiente_admin : Líder aprueba
    pendiente_lider --> rechazada_lider : Líder rechaza (observación obligatoria)
    pendiente_admin --> aprobada_aplicada : Administrador aprueba (aplica valor y recalcula)
    pendiente_admin --> rechazada_admin : Administrador rechaza (observación obligatoria)
    rechazada_lider --> [*]
    rechazada_admin --> [*]
    aprobada_aplicada --> [*]
```

### 4.5 Ciclo de vida de un período de seguimiento

```mermaid
stateDiagram-v2
    [*] --> programado : Crear (14 a 21 días)
    programado --> programado : Editar
    programado --> activo : Activar (si no hay otro activo en el plan)
    activo --> cerrado : Cerrar
    cerrado --> [*]
```

### 4.6 Secuencia de la aprobación final

```mermaid
sequenceDiagram
    actor A as Administrador
    participant UI as Solicitudes.jsx
    participant API as PUT /api/solicitudes/:id/aprobar
    participant DB as MySQL
    A->>UI: Aprobar (observación opcional)
    UI->>API: observación
    API->>DB: BEGIN y SELECT solicitud FOR UPDATE
    alt estado distinto de pendiente_admin o ya aplicada
        API-->>UI: 409
    else válida
        API->>DB: SELECT variable FOR UPDATE (debe estar activa)
        API->>DB: UPDATE solicitud → aprobada_aplicada (condicional)
        API->>DB: UPDATE variables.valor_actual
        API->>DB: INSERT variable_historico
        API->>DB: Recalcular todos los indicadores del plan + indicador_historico
        API->>DB: INSERT solicitud_historial (valor anterior real y aplicado)
        API->>DB: COMMIT
        API-->>UI: Solicitud aprobada y variable actualizada
    end
```

### 4.7 Generación de reportes y resultados

| Salida | Contenido | Momento |
|---|---|---|
| Dashboard | 6 KPIs, barras por área, dona por estado, línea de evolución mensual, 5 mejores y 5 peores indicadores | Al abrir la página; refleja el último cálculo guardado |
| Estructura PDU | Árbol con avance promedio por nodo | Al abrir la página |
| Reporte PDF | KPIs, avance por área, detalle de indicadores por área, variables | A demanda |
| Reporte Excel | Hojas *Resumen*, *Indicadores*, *Jerarquía*, *Variables* | A demanda |
| Historiales | Variables (50 últimos), indicadores (50 últimos), acciones de cada solicitud | A demanda |

---

## 5. Escenario C. Comparación

### 5.1 Tabla de nivel de automatización por actividad

La columna *Sin aplicativo* queda pendiente (sección 3). La columna *Con aplicativo* se basa en el código.

| # | Actividad | Sin aplicativo | Con aplicativo | Nivel | Justificación |
|---|---|---|---|:-:|---|
| 1 | Registrar la estructura del plan | *Por confirmar* | Formularios por nivel en *Estructura PDU* y *Metas* | D | La persona digita cada elemento; el sistema solo valida obligatorios y vincula al padre. |
| 2 | Definir variables | *Por confirmar* | Formulario en *Variables* | D | Captura manual; control de nombre único. |
| 3 | Asignar variable a un área | *Por confirmar* | No disponible en la interfaz | M | Requiere intervención directa en la base de datos. |
| 4 | Definir fórmulas de indicadores | *Por confirmar* | Formulario con inserción de variables por clic | D | La sintaxis no se valida al guardar. |
| 5 | Designar responsables por área | *Por confirmar* | *Usuarios* con control de unicidad | S | El administrador decide; el sistema impide duplicar cargos y muestra áreas sin asignar. |
| 6 | Abrir la ventana de reporte | *Por confirmar* | Crear y activar período | S | Decisión humana; el sistema valida duración y unicidad. La apertura y el cierre **no** son automáticos por fecha. |
| 7 | Comunicar a las áreas que hay período abierto | *Por confirmar* | Aviso en *Solicitudes de Cambio* | D | Solo se ve al ingresar; no hay notificaciones. |
| 8 | Producir el dato y el soporte | *Por confirmar* | Fuera del sistema | M | El sistema no se integra con fuentes de datos. |
| 9 | Registrar el reporte del área | *Por confirmar* | Solicitud con adjuntos | S | Captura humana con seis validaciones automáticas previas. |
| 10 | Capturar el valor anterior | *Por confirmar* | Tomado de la variable al registrar | A | No requiere digitación. |
| 11 | Enrutar la solicitud al revisor | *Por confirmar* | Bandeja *Por revisar* del líder del área | A | La visibilidad por área se calcula en cada consulta. |
| 12 | Revisar pertinencia (líder) | *Por confirmar* | Aprobar o rechazar con observación | D | El juicio es humano; el sistema exige observación al rechazar y controla el estado. |
| 13 | Validar y aprobar (administración) | *Por confirmar* | Aprobar o rechazar con observación | D | El juicio es humano; el sistema controla estado y aplicación única. |
| 14 | Actualizar el dato oficial | *Por confirmar* | Al aprobar, se actualiza la variable | A | Sin digitación adicional. |
| 15 | Calcular indicadores y cumplimiento | *Por confirmar* | Motor de fórmulas | A / S | Automático al aprobar una solicitud o guardar en lote; asistido al pulsar *Recalcular* en un indicador; **no ocurre** al guardar una sola variable. |
| 16 | Clasificar en semáforo | *Por confirmar* | Umbrales fijos 90 % y 50 % | A | Cálculo en cada consulta. |
| 17 | Consolidar avance por meta, objetivo y área | *Por confirmar* | Promedios en consultas SQL | A | Promedio simple, sin ponderación. |
| 18 | Mantener trazabilidad | *Por confirmar* | Historiales de solicitud, variable e indicador | A | Registro automático en cada acción. |
| 19 | Archivar soportes | *Por confirmar* | Almacenados y vinculados a la solicitud | A | El archivo queda asociado; su respaldo depende de la copia del servidor. |
| 20 | Elaborar informes | *Por confirmar* | PDF y Excel con un clic | A | Contenido y formato fijos. |
| 21 | Analizar resultados y tomar decisiones | *Por confirmar* | Consulta del tablero | M | El sistema informa; el análisis es humano. |
| 22 | Cerrar la ventana de reporte | *Por confirmar* | Botón *Cerrar* | D | No hay cierre automático al vencer la fecha (el registro sí se bloquea fuera de fechas). |

**Resumen** (22 actividades): Automatizadas 9 (A) · Asistidas 3 (S) · Digitalizadas 7 (D) · Manuales 3 (M). La actividad 15 se cuenta como automatizada porque el flujo principal (aprobación de solicitudes) la ejecuta sin intervención; su modo asistido (botón *Recalcular*) se describe en la justificación.

### 5.2 Procesos que el aplicativo automatiza

1. Cálculo del valor de cada indicador a partir de su fórmula y de las variables del plan.
2. Cálculo del porcentaje de cumplimiento, incluidos los indicadores inversos (meta menor que la línea base).
3. Clasificación en semáforo y consolidación del avance por meta, objetivo, área y plan.
4. Aplicación del valor aprobado a la variable y recálculo de todos los indicadores del plan en una sola transacción.
5. Captura del valor anterior, enrutamiento a la bandeja del líder correspondiente y registro del historial de cada acción.
6. Generación de reportes PDF y Excel.

### 5.3 Actividades facilitadas que siguen requiriendo intervención humana

1. Registrar solicitudes (el encargado digita el valor y la justificación y adjunta soportes).
2. Revisar y decidir en las dos instancias (líder y administrador).
3. Abrir y cerrar los períodos de seguimiento.
4. Recalcular un indicador puntual (botón *Recalcular*).
5. Designar responsables por área.

### 5.4 Actividades que continúan siendo manuales

1. Producción del dato y del documento soporte en cada área.
2. Asignación de variables a áreas (solo en base de datos).
3. Comunicación a las áreas sobre la apertura y el cierre de períodos, y sobre el resultado de sus solicitudes.
4. Análisis de resultados y toma de decisiones.
5. Edición y desactivación de áreas, objetivos generales y específicos (solo por API).
6. Cambio de contraseña (solo por API, o por el administrador al editar el usuario).

### 5.5 Controles incorporados en el sistema

La lista recoge los controles que hoy ejecuta SIGEPU. **Si estos controles se realizaban antes de forma manual no consta** y debe confirmarse con el levantamiento de la sección 3.

| Control | Regla (Doc. 3) |
|---|---|
| Reporte solo dentro de un período activo y en fechas | RN-10 |
| Cada encargado reporta solo variables de su área | RN-11 |
| No se registra si el área no tiene líder | RN-12 |
| Una sola solicitud en trámite por variable y período | RN-13 |
| Soporte documental obligatorio, con límites de cantidad, tamaño y tipo | RV-12 |
| El valor oficial cambia solo con aprobación de la administración | RN-14 |
| Aplicación única de una aprobación | RN-15 |
| Observación obligatoria para rechazar | RV-11 |
| Segregación de funciones: quien registra no revisa ni aprueba | RN-06, RP-05, RP-06 |
| Un solo encargado y un solo líder por área | RN-05 |
| Un solo plan vigente y un solo período activo por plan | RN-02, RN-09 |

### 5.6 Oportunidades de mejora identificadas

Se derivan de comportamientos verificados en el código (detalle en Documento 3, sección 10, y Documento 4, sección 13).

| # | Oportunidad | Hallazgo |
|---|---|---|
| 1 | Permitir asignar variables a áreas desde la pantalla *Variables*. Hoy es la principal actividad manual que condiciona todo el flujo de solicitudes. | H-03 |
| 2 | Validar la fórmula al crear o editar un indicador (la función `validateFormula` ya existe). | H-02 |
| 3 | Recalcular indicadores también al guardar una sola variable, o advertir que no se recalculan. | H-04 |
| 4 | Registrar como error, y no como 0, los indicadores cuya fórmula falla en un recálculo masivo. | H-05 |
| 5 | Notificar a las áreas la apertura de períodos y el resultado de las solicitudes. | — |
| 6 | Cerrar automáticamente los períodos al vencer la fecha de cierre. | — |
| 7 | Corregir la edición de planes para que no los oculte. | H-01 |
| 8 | Incorporar pantallas para editar y desactivar áreas y objetivos, y para cambiar la contraseña. | H-07, H-08 |
| 9 | Alinear los filtros del tablero con los de los reportes (niveles desactivados). | H-06 |
| 10 | Definir si se requiere ponderación entre indicadores y áreas. | Doc. 1, §11 |

---

## 6. Vacíos de información e insumos solicitados

Para completar el escenario A y la comparación, se solicita a la dependencia responsable del Plan de Desarrollo:

1. **Procedimiento vigente o anterior** de seguimiento al Plan de Desarrollo (documento del sistema de gestión de calidad, si existe), con su código y versión.
2. **Formatos utilizados** para el reporte de avance de las áreas (por ejemplo, hojas de cálculo, formularios o matrices), idealmente un ejemplo diligenciado.
3. **Responsables por etapa**: quién convoca, quién reporta, quién revisa en cada área, quién consolida y quién aprueba.
4. **Medio de comunicación** con las áreas (correo, oficio, reunión) y **periodicidad** del reporte.
5. **Forma de cálculo** de indicadores antes del sistema (manual, hoja de cálculo con fórmulas, otra herramienta) y quién lo realizaba.
6. **Puntos de control** existentes: revisiones, firmas, visto bueno, verificación de soportes.
7. **Archivo de soportes**: dónde y cómo se conservaban.
8. **Dificultades conocidas**: tiempos de consolidación, errores frecuentes, reprocesos, devoluciones a las áreas.
9. **Informes producidos** y sus destinatarios (rectoría, consejo superior, entes externos).

Con estos insumos se completará la tabla de la sección 3.2, se elaborará el diagrama del escenario A y se diligenciará la columna *Sin aplicativo* de la tabla 5.1.

*Fin del Documento 2.*
