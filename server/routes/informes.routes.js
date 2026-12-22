const router  = require('express').Router();
const ctrl    = require('../controllers/informes.controller');
const { verifyToken }  = require('../middleware/auth');
const { requireAdmin } = require('../middleware/roles');
const multer  = require('multer');
const path    = require('path');
const crypto  = require('crypto');

// ── Carga del archivo del informe (un archivo, máx. 50 MB) ───────
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, ctrl.INFORMES_DIR),
  filename: (_req, file, cb) => {
    const sufijo = crypto.randomBytes(6).toString('hex');
    const ext    = path.extname(file.originalname).toLowerCase();
    cb(null, `informe_${Date.now()}_${sufijo}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    // Multer decodifica el nombre como latin1: se recupera el UTF-8 original (tildes, ñ)
    const utf8 = Buffer.from(file.originalname, 'latin1').toString('utf8');
    if (!utf8.includes('\uFFFD')) file.originalname = utf8;

    const allowed = /\.(pdf|doc|docx|odt|xls|xlsx|ods|ppt|pptx|odp)$/i;
    if (allowed.test(file.originalname)) cb(null, true);
    else cb(new Error('Tipo de archivo no permitido. Use PDF, Word, Excel o PowerPoint.'));
  },
});

/** Devuelve 400 (en vez de 500) ante errores de carga */
const subirArchivo = (req, res, next) =>
  upload.single('archivo')(req, res, err => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE' ? 'El archivo debe pesar máximo 50 MB' : err.message;
    res.status(400).json({ success: false, message });
  });

router.use(verifyToken);

// Consulta – todos los usuarios autenticados
router.get('/',             ctrl.getAll);
router.get('/:id/archivo',  ctrl.getArchivo);

// Gestión – solo el administrador
router.post('/',      requireAdmin, subirArchivo, ctrl.create);
router.put('/:id',    requireAdmin, subirArchivo, ctrl.update);
router.delete('/:id', requireAdmin, ctrl.remove);

module.exports = router;
