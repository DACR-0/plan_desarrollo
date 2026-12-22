const router = require('express').Router();
const ctrl   = require('../controllers/notificaciones.controller');
const { verifyToken }  = require('../middleware/auth');
const { requireAdmin } = require('../middleware/roles');

router.use(verifyToken);

// Cada usuario: sus propias notificaciones
router.get('/mias',             ctrl.getMias);
router.get('/no-leidas',        ctrl.contarNoLeidas);
router.put('/leer-todas',       ctrl.marcarTodasLeidas);
router.put('/:id/leer',         ctrl.marcarLeida);

// Administrador: avisos, historial y configuración de correo
router.get('/smtp/estado',      requireAdmin, ctrl.estadoSmtp);
router.post('/smtp/prueba',     requireAdmin, ctrl.probarSmtp);
router.get('/',                 requireAdmin, ctrl.getAll);
router.post('/',                requireAdmin, ctrl.create);
router.get('/:id/destinatarios', requireAdmin, ctrl.getDestinatarios);
router.post('/:id/reenviar',    requireAdmin, ctrl.reenviar);
router.delete('/:id',           requireAdmin, ctrl.remove);

module.exports = router;
