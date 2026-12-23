const router = require('express').Router();
const ctrl   = require('../controllers/reportes.controller');
const { verifyToken } = require('../middleware/auth');

router.use(verifyToken);

router.get('/pdf/:plan_id',   ctrl.exportPDF);
router.get('/excel/:plan_id', ctrl.exportExcel);

// Reportes por seguimiento (corte de cada período)
router.get('/:plan_id/seguimientos',                    ctrl.listaSeguimientos);
router.get('/:plan_id/seguimientos/:periodo_id',        ctrl.detalleSeguimiento);
router.get('/:plan_id/seguimientos/:periodo_id/excel',  ctrl.seguimientoExcel);
router.get('/:plan_id/seguimientos/:periodo_id/pdf',    ctrl.seguimientoPDF);
router.get('/:plan_id/evolucion/excel',                 ctrl.evolucionExcel);

module.exports = router;
