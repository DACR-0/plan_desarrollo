const router  = require('express').Router();
const ctrl    = require('../controllers/solicitudes.controller');
const { verifyToken }  = require('../middleware/auth');
const { requireAdmin, requireRole } = require('../middleware/roles');
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const crypto  = require('crypto');

// ── Configuración de multer ─────────────────────────────────────
const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    // Sufijo aleatorio: evita colisiones al subir varios archivos en el mismo milisegundo
    const sufijo = crypto.randomBytes(6).toString('hex');
    const ext    = path.extname(file.originalname).toLowerCase();
    cb(null, `solicitud_${Date.now()}_${sufijo}${ext}`);
  },
});

const MAX_ARCHIVOS = 10;

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: MAX_ARCHIVOS }, // 10 MB c/u
  fileFilter: (_req, file, cb) => {
    const allowed = /\.(pdf|doc|docx|odt|txt|xls|xlsx|ods|csv|ppt|pptx|png|jpg|jpeg|gif|webp)$/i;
    if (allowed.test(file.originalname)) cb(null, true);
    else cb(new Error('Tipo de archivo no permitido. Use PDF, Word, Excel, PowerPoint, CSV, texto o imágenes.'));
  },
});

/** Devuelve 400 (en vez de 500) ante errores de carga: tamaño, cantidad o tipo */
const subirDocumentos = (req, res, next) =>
  upload.array('documentos', MAX_ARCHIVOS)(req, res, err => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE'  ? 'Cada archivo debe pesar máximo 10 MB'
                  : err.code === 'LIMIT_FILE_COUNT' ? `Máximo ${MAX_ARCHIVOS} archivos por solicitud`
                  : err.message;
    res.status(400).json({ success: false, message });
  });

const TODOS = ['admin', 'consultor', 'area_estrategica', 'lider_area'];

router.use(verifyToken);

// Consulta – cada rol ve lo que le corresponde (ver filtroVisibilidad en el controlador)
router.get('/',                        requireRole(...TODOS), ctrl.getAll);
router.get('/:id',                     requireRole(...TODOS), ctrl.getById);
router.get('/:id/adjuntos/:adjuntoId', requireRole(...TODOS), ctrl.descargarAdjunto);

// Registro – solo el encargado del área
router.post('/', requireRole('area_estrategica'), subirDocumentos, ctrl.create);

// Etapa 1 – líder del área
router.put('/:id/lider/aprobar',  requireRole('lider_area'), ctrl.aprobarLider);
router.put('/:id/lider/rechazar', requireRole('lider_area'), ctrl.rechazarLider);

// Etapa 2 – administrador (aprobación final y aplicación del valor)
router.put('/:id/aprobar',  requireAdmin, ctrl.aprobar);
router.put('/:id/rechazar', requireAdmin, ctrl.rechazar);

// Subsanación de solicitudes rechazadas por el administrador – encargado o líder del área
router.put('/:id/subsanar', requireRole('area_estrategica', 'lider_area'), subirDocumentos, ctrl.subsanar);
router.put('/:id/desistir', requireRole('area_estrategica', 'lider_area'), ctrl.desistir);

module.exports = router;
