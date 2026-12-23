const router = require('express').Router();
const ctrl   = require('../controllers/variables.controller');
const { verifyToken } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/roles');
const listados = require('../controllers/listados.controller');
const multer = require('multer');

// Plantilla de responsables en memoria, máx. 10 MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) =>
    /\.xlsx$/i.test(file.originalname) ? cb(null, true) : cb(new Error('Use la plantilla en formato Excel (.xlsx)')),
});
const subirExcel = (req, res, next) =>
  upload.single('archivo')(req, res, err => {
    if (!err) return next();
    res.status(400).json({ success: false, message: err.code === 'LIMIT_FILE_SIZE' ? 'El archivo debe pesar máximo 10 MB' : err.message });
  });

router.use(verifyToken);

router.get ('/historico/:id',   ctrl.getHistorico);
router.get ('/',                ctrl.getAll);

// Listado y asignación masiva de responsables (antes de las rutas con :id)
router.get ('/exportar',               listados.exportarVariables);
router.get ('/plantilla-responsables', requireAdmin, listados.plantillaResponsables);
router.post('/importar-responsables',  requireAdmin, subirExcel, listados.importarResponsables);

router.post('/',                requireAdmin, ctrl.create);
router.get ('/:id',             ctrl.getById);
router.put ('/:id',             requireAdmin, ctrl.update);
router.delete('/:id',           requireAdmin, ctrl.remove);
router.post('/actualizar-lote', requireAdmin, ctrl.updateBatch);

module.exports = router;
