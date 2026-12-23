const listados = require('../utils/listados');

const nombreArchivo = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60);

const enviarExcel = (res, buffer, nombre) => {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`);
  res.send(Buffer.from(buffer));
};

const fecha = () => new Date().toISOString().slice(0, 10);

/** GET /api/variables/exportar?plan_id= – listado de variables del plan */
const exportarVariables = async (req, res) => {
  try {
    if (!req.query.plan_id) return res.status(400).json({ success: false, message: 'plan_id requerido' });
    const r = await listados.listadoVariables(req.query.plan_id);
    if (!r) return res.status(404).json({ success: false, message: 'Plan no encontrado' });
    enviarExcel(res, r.buffer, `variables_${nombreArchivo(r.plan.nombre)}_${fecha()}.xlsx`);
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error generando el listado' });
  }
};

/** GET /api/usuarios/exportar – listado de usuarios (admin) */
const exportarUsuarios = async (_req, res) => {
  try {
    const buffer = await listados.listadoUsuarios();
    enviarExcel(res, buffer, `usuarios_SIGEPU_${fecha()}.xlsx`);
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error generando el listado' });
  }
};

/** GET /api/variables/plantilla-responsables?plan_id= – plantilla prellenada (admin) */
const plantillaResponsables = async (req, res) => {
  try {
    if (!req.query.plan_id) return res.status(400).json({ success: false, message: 'plan_id requerido' });
    const r = await listados.plantillaResponsables(req.query.plan_id);
    if (!r) return res.status(404).json({ success: false, message: 'Plan no encontrado' });
    enviarExcel(res, r.buffer, `responsables_variables_${nombreArchivo(r.plan.nombre)}.xlsx`);
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error generando la plantilla' });
  }
};

/**
 * POST /api/variables/importar-responsables?plan_id=&simular=1 (admin)
 * Valida y aplica la asignación de variables a encargados. Todo o nada.
 */
const importarResponsables = async (req, res) => {
  try {
    const planId = req.query.plan_id;
    if (!planId) return res.status(400).json({ success: false, message: 'plan_id requerido' });
    if (!req.file) return res.status(400).json({ success: false, message: 'Adjunte el archivo Excel' });

    const r = await listados.leerResponsables(planId, req.file.buffer);
    if (r.errores.length)
      return res.status(422).json({
        success: false,
        message: `El archivo tiene ${r.errores.length} error(es). Corríjalos y vuelva a intentarlo; no se guardó nada.`,
        errores: r.errores, avisos: r.avisos, resumen: r.resumen,
      });

    if (req.query.simular === '1')
      return res.json({
        success: true, simulado: true,
        message: r.cambios.length
          ? `Archivo válido: se cambiará el responsable de ${r.cambios.length} variable(s)`
          : 'Archivo válido, pero no hay cambios respecto a lo registrado',
        avisos: r.avisos, resumen: r.resumen,
      });

    if (r.cambios.length) await listados.aplicarResponsables(r.cambios);
    res.json({
      success: true,
      message: r.cambios.length
        ? `Responsables actualizados en ${r.cambios.length} variable(s)`
        : 'No había cambios por aplicar',
      avisos: r.avisos, resumen: r.resumen,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: 'Error procesando el archivo; no se guardó nada' });
  }
};

module.exports = { exportarVariables, exportarUsuarios, plantillaResponsables, importarResponsables };
