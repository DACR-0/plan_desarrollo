const router = require('express').Router();
const ctrl   = require('../controllers/planes.controller');
const { verifyToken } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/roles');
const multer = require('multer');

// Plantilla Excel en memoria (no se guarda en disco), máx. 10 MB
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) =>
    /\.xlsx$/i.test(file.originalname)
      ? cb(null, true)
      : cb(new Error('Use la plantilla en formato Excel (.xlsx)')),
});
const subirPlantilla = (req, res, next) =>
  upload.single('archivo')(req, res, err => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'El archivo debe pesar máximo 10 MB' : err.message;
    res.status(400).json({ success: false, message });
  });

router.use(verifyToken);

router.get ('/',                  ctrl.getAll);

// Plantilla Excel (antes de las rutas con :id)
router.get ('/plantilla',          requireAdmin, ctrl.descargarPlantilla);
router.post('/importar',           requireAdmin, subirPlantilla, ctrl.importarPlantilla);
router.get ('/:id/plantilla',      requireAdmin, ctrl.exportarPlantilla);

router.post('/',                  requireAdmin, ctrl.create);
router.get ('/:id',               ctrl.getById);
router.put ('/:id',               requireAdmin, ctrl.update);
router.delete('/:id',             requireAdmin, ctrl.remove);
router.put ('/:id/activar',        requireAdmin, ctrl.activar);
router.get ('/:id/estructura',    ctrl.getEstructura);
router.get ('/:id/dashboard',     ctrl.getDashboard);

module.exports = router;
