# Plantillas de SIGEPU

| Archivo | Para qué sirve | Dónde se carga |
|---|---|---|
| `1_plantilla_plan.xlsx` | Plantilla vacía para cargar un plan completo (plan, áreas, objetivos, variables e indicadores). | **Planes → Cargar plan desde Excel** |
| `1_plantilla_plan_EJEMPLO.xlsx` | La misma plantilla diligenciada con un plan de ejemplo. | **Planes → Cargar plan desde Excel** |
| `2_plantilla_responsables_variables_EJEMPLO.xlsx` | Ejemplo de asignación de variables a encargados de área (columnas: Variable, Correo del encargado, Código área). | **Variables → Asignar responsables (Excel)** |

## Notas

- La plantilla de responsables depende de las variables y de los encargados de cada plan. Para el plan real, descárguela desde **Variables → Asignar responsables (Excel)**: ya trae las variables del plan seleccionado.
- El ejemplo de responsables corresponde al plan de ejemplo. Sus correos son ficticios, así que solo se valida si esos usuarios existen.
- Estos archivos los genera el sistema (`server/utils/plantillaPlan.js` y `server/utils/listados.js`). Si cambia la estructura, vuelva a descargarlos desde la aplicación.
