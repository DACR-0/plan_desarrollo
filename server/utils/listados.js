/**
 * Listados en Excel (variables y usuarios) y carga masiva de responsables de variables.
 *
 * Responsable de una variable = su área (variables.area_id). Cada área tiene un único
 * encargado (usuario_area, rol_area = 'encargado'), que es quien reporta los cambios.
 * Asignar variables a un encargado equivale a ubicarlas en un área de la que es encargado.
 */
const ExcelJS = require('exceljs');
const { cargarLibro } = require('./leerExcel');
const db = require('../config/db');
const { texto } = require('./plantillaPlan');

const MAX_FILAS = 2000;
const MAX_ERRORES = 300;

const ROLES = {
  admin: 'Administrador', consultor: 'Consultor',
  area_estrategica: 'Encargado de área', lider_area: 'Líder de área',
};
const TIPOS_PLAN = { desarrollo: 'Desarrollo', accion: 'Acción' };

// ── Utilidades de formato ─────────────────────────────────────────────────────
const encabezado = (ws, columnas, color = 'FF1E3A8A', opcionales = []) => {
  ws.columns = columnas.map(c => ({ header: c.titulo, key: c.key, width: c.ancho || 18 }));
  const row = ws.getRow(1);
  row.height = 28;
  row.eachCell((cell, i) => {
    const opcional = opcionales.includes(columnas[i - 1].key);
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: opcional ? 'FF6B7280' : color } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    if (columnas[i - 1].nota) cell.note = columnas[i - 1].nota;
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columnas.length } };
};

const cebra = ws => ws.eachRow((row, n) => {
  if (n > 1 && n % 2 === 0)
    row.eachCell({ includeEmpty: true }, c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }; });
});

const portada = (wb, titulo, lineas) => {
  const ws = wb.addWorksheet('Información');
  ws.getColumn(1).width = 100;
  ws.addRow([titulo]).getCell(1).font = { bold: true, size: 14, color: { argb: 'FF1E3A8A' } };
  ws.addRow([`Generado: ${new Date().toLocaleString('es-CO')}`]).getCell(1).font = { italic: true, color: { argb: 'FF6B7280' } };
  ws.addRow([]);
  lineas.forEach(l => {
    const r = ws.addRow([typeof l === 'string' ? l : l.t]);
    r.getCell(1).alignment = { wrapText: true };
    if (l.b) r.getCell(1).font = { bold: true };
  });
};

// ── Datos comunes ─────────────────────────────────────────────────────────────
const obtenerPlan = async planId => {
  const [[plan]] = await db.query('SELECT id, nombre, tipo, anio_inicio, anio_fin FROM planes WHERE id = ?', [planId]);
  return plan || null;
};

/** Variables del plan con área, encargado y líder */
const variablesDelPlan = async planId => {
  const [rows] = await db.query(
    `SELECT v.id, v.nombre, v.descripcion, v.valor_actual, v.unidad, v.area_id, v.updated_at,
            ae.codigo AS area_codigo, ae.nombre AS area_nombre,
            ue.nombre AS encargado_nombre, ue.email AS encargado_email,
            ul.nombre AS lider_nombre,     ul.email AS lider_email
     FROM variables v
     LEFT JOIN areas_estrategicas ae ON ae.id = v.area_id
     LEFT JOIN usuario_area uae ON uae.area_id = v.area_id AND uae.rol_area = 'encargado'
     LEFT JOIN usuarios ue      ON ue.id = uae.usuario_id AND ue.activo = TRUE
     LEFT JOIN usuario_area ual ON ual.area_id = v.area_id AND ual.rol_area = 'lider'
     LEFT JOIN usuarios ul      ON ul.id = ual.usuario_id AND ul.activo = TRUE
     WHERE v.plan_id = ? AND v.activo = TRUE
     ORDER BY ae.orden IS NULL, ae.orden, v.nombre`,
    [planId]
  );
  return rows;
};

const areasDelPlan = async planId => {
  const [rows] = await db.query(
    `SELECT ae.id, ae.codigo, ae.nombre,
            ue.nombre AS encargado_nombre, ue.email AS encargado_email
     FROM areas_estrategicas ae
     LEFT JOIN usuario_area ua ON ua.area_id = ae.id AND ua.rol_area = 'encargado'
     LEFT JOIN usuarios ue     ON ue.id = ua.usuario_id AND ue.activo = TRUE
     WHERE ae.plan_id = ? AND ae.activo = TRUE
     ORDER BY ae.orden, ae.id`,
    [planId]
  );
  return rows;
};

const etiquetaArea = a => (a.codigo ? `${a.codigo} – ${a.nombre}` : a.nombre);

// ─────────────────────────────────────────────────────────────────────────────
// Listado de variables
// ─────────────────────────────────────────────────────────────────────────────
const listadoVariables = async planId => {
  const plan = await obtenerPlan(planId);
  if (!plan) return null;
  const vars = await variablesDelPlan(planId);

  // Indicadores que usan cada variable (por nombre en la fórmula)
  const [inds] = await db.query(
    `SELECT i.nombre, i.formula FROM indicadores i
     JOIN objetivos_especificos oe ON oe.id = i.objetivo_especifico_id
     JOIN objetivos_generales   og ON og.id = oe.objetivo_general_id
     JOIN areas_estrategicas    ae ON ae.id = og.area_id
     WHERE ae.plan_id = ? AND i.activo = TRUE`,
    [planId]
  );
  const usos = v => inds.filter(i => new RegExp(`\\b${v.nombre}\\b`).test(i.formula || '')).map(i => i.nombre);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIGEPU';
  portada(wb, `Listado de variables – ${plan.nombre}`, [
    `Tipo de plan: ${TIPOS_PLAN[plan.tipo] || plan.tipo} · ${plan.anio_inicio}${plan.anio_fin !== plan.anio_inicio ? `–${plan.anio_fin}` : ''}`,
    `Total de variables: ${vars.length} · Sin responsable: ${vars.filter(v => !v.area_id).length}`,
    '',
    'El encargado del área responsable reporta los cambios de la variable mediante solicitudes de cambio, y el líder del área los revisa.',
  ]);

  const ws = wb.addWorksheet('Variables');
  encabezado(ws, [
    { key: 'nombre',        titulo: 'Variable (en fórmula)', ancho: 28 },
    { key: 'descripcion',   titulo: 'Descripción',           ancho: 45 },
    { key: 'valor',         titulo: 'Valor actual',          ancho: 14 },
    { key: 'unidad',        titulo: 'Unidad',                ancho: 14 },
    { key: 'area_codigo',   titulo: 'Código área',           ancho: 14 },
    { key: 'area',          titulo: 'Área responsable',      ancho: 32 },
    { key: 'encargado',     titulo: 'Encargado (reporta)',   ancho: 26 },
    { key: 'enc_email',     titulo: 'Correo encargado',      ancho: 30 },
    { key: 'lider',         titulo: 'Líder (revisa)',        ancho: 26 },
    { key: 'lider_email',   titulo: 'Correo líder',          ancho: 30 },
    { key: 'usos_n',        titulo: 'N.º indicadores',       ancho: 12 },
    { key: 'usos',          titulo: 'Usada en indicadores',  ancho: 50 },
    { key: 'actualizada',   titulo: 'Última actualización',  ancho: 18 },
  ]);
  vars.forEach(v => {
    const u = usos(v);
    const row = ws.addRow({
      nombre: v.nombre, descripcion: v.descripcion || '', valor: Number(v.valor_actual), unidad: v.unidad || '',
      area_codigo: v.area_codigo || '', area: v.area_id ? v.area_nombre : 'SIN RESPONSABLE',
      encargado: v.encargado_nombre || (v.area_id ? 'Área sin encargado' : ''), enc_email: v.encargado_email || '',
      lider: v.lider_nombre || '', lider_email: v.lider_email || '',
      usos_n: u.length, usos: u.join('; '),
      actualizada: v.updated_at ? new Date(v.updated_at) : null,
    });
    row.getCell('nombre').font = { name: 'Consolas' };
    row.getCell('actualizada').numFmt = 'dd/mm/yyyy hh:mm';
    if (!v.area_id) row.getCell('area').font = { bold: true, color: { argb: 'FFB45309' } };
    else if (!v.encargado_nombre) row.getCell('encargado').font = { italic: true, color: { argb: 'FFB45309' } };
  });
  cebra(ws);

  // Resumen por área
  const wr = wb.addWorksheet('Resumen por área');
  encabezado(wr, [
    { key: 'area',      titulo: 'Área', ancho: 40 },
    { key: 'encargado', titulo: 'Encargado', ancho: 28 },
    { key: 'email',     titulo: 'Correo', ancho: 30 },
    { key: 'total',     titulo: 'Variables a reportar', ancho: 18 },
  ]);
  const areas = await areasDelPlan(planId);
  areas.forEach(a => wr.addRow({
    area: etiquetaArea(a), encargado: a.encargado_nombre || 'Sin encargado',
    email: a.encargado_email || '', total: vars.filter(v => v.area_id === a.id).length,
  }));
  const sin = vars.filter(v => !v.area_id).length;
  if (sin) wr.addRow({ area: 'SIN RESPONSABLE', encargado: '', email: '', total: sin }).font = { bold: true, color: { argb: 'FFB45309' } };
  cebra(wr);

  return { buffer: await wb.xlsx.writeBuffer(), plan };
};

// ─────────────────────────────────────────────────────────────────────────────
// Listado de usuarios
// ─────────────────────────────────────────────────────────────────────────────
const listadoUsuarios = async () => {
  const [usuarios] = await db.query(
    'SELECT id, nombre, email, rol, activo, ultimo_acceso, created_at FROM usuarios ORDER BY activo DESC, nombre'
  );
  const [asig] = await db.query(
    `SELECT ua.usuario_id, ua.rol_area, ae.id AS area_id, ae.codigo, ae.nombre AS area_nombre,
            p.nombre AS plan_nombre, p.tipo AS plan_tipo, p.vigente,
            (SELECT COUNT(*) FROM variables v WHERE v.area_id = ae.id AND v.activo = TRUE) AS variables
     FROM usuario_area ua
     JOIN areas_estrategicas ae ON ae.id = ua.area_id AND ae.activo = TRUE
     JOIN planes p ON p.id = ae.plan_id AND p.activo = TRUE
     ORDER BY p.vigente DESC, p.tipo, ae.orden`
  );
  const deUsuario = id => asig.filter(a => a.usuario_id === id);
  const etiqueta = a => `[${a.plan_tipo === 'accion' ? 'PA' : 'PD'}] ${etiquetaArea({ codigo: a.codigo, nombre: a.area_nombre })}`;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIGEPU';
  portada(wb, 'Listado de usuarios – SIGEPU', [
    `Total: ${usuarios.length} · Activos: ${usuarios.filter(u => u.activo).length}`,
    ...Object.entries(ROLES).map(([k, l]) => `${l}: ${usuarios.filter(u => u.rol === k && u.activo).length}`),
    '',
    '[PD] = Plan de Desarrollo · [PA] = Plan de Acción',
  ]);

  const ws = wb.addWorksheet('Usuarios');
  encabezado(ws, [
    { key: 'nombre',    titulo: 'Nombre', ancho: 30 },
    { key: 'email',     titulo: 'Correo', ancho: 32 },
    { key: 'rol',       titulo: 'Rol', ancho: 18 },
    { key: 'estado',    titulo: 'Estado', ancho: 10 },
    { key: 'areas',     titulo: 'Áreas asignadas', ancho: 55 },
    { key: 'variables', titulo: 'Variables a reportar', ancho: 14 },
    { key: 'acceso',    titulo: 'Último acceso', ancho: 18 },
    { key: 'creado',    titulo: 'Creado', ancho: 14 },
  ]);
  usuarios.forEach(u => {
    const a = deUsuario(u.id);
    const row = ws.addRow({
      nombre: u.nombre, email: u.email, rol: ROLES[u.rol] || u.rol, estado: u.activo ? 'Activo' : 'Inactivo',
      areas: a.map(etiqueta).join('; '),
      variables: u.rol === 'area_estrategica' ? a.filter(x => x.rol_area === 'encargado').reduce((s, x) => s + Number(x.variables), 0) : '',
      acceso: u.ultimo_acceso ? new Date(u.ultimo_acceso) : null,
      creado: u.created_at ? new Date(u.created_at) : null,
    });
    row.getCell('acceso').numFmt = 'dd/mm/yyyy hh:mm';
    row.getCell('creado').numFmt = 'dd/mm/yyyy';
    if (!u.activo) row.font = { color: { argb: 'FF9CA3AF' } };
  });
  cebra(ws);

  // Una fila por asignación usuario ↔ área (fácil de filtrar)
  const wa = wb.addWorksheet('Asignaciones por área');
  encabezado(wa, [
    { key: 'plan',      titulo: 'Plan', ancho: 34 },
    { key: 'tipo',      titulo: 'Tipo', ancho: 12 },
    { key: 'vigente',   titulo: 'Vigente', ancho: 9 },
    { key: 'codigo',    titulo: 'Código área', ancho: 13 },
    { key: 'area',      titulo: 'Área', ancho: 34 },
    { key: 'cargo',     titulo: 'Cargo en el área', ancho: 16 },
    { key: 'nombre',    titulo: 'Usuario', ancho: 28 },
    { key: 'email',     titulo: 'Correo', ancho: 30 },
    { key: 'variables', titulo: 'Variables del área', ancho: 14 },
  ]);
  asig.forEach(a => {
    const u = usuarios.find(x => x.id === a.usuario_id);
    if (!u) return;
    wa.addRow({
      plan: a.plan_nombre, tipo: TIPOS_PLAN[a.plan_tipo] || a.plan_tipo, vigente: a.vigente ? 'Sí' : 'No',
      codigo: a.codigo || '', area: a.area_nombre, cargo: a.rol_area === 'lider' ? 'Líder' : 'Encargado',
      nombre: u.nombre, email: u.email, variables: Number(a.variables),
    });
  });
  cebra(wa);

  return wb.xlsx.writeBuffer();
};

// ─────────────────────────────────────────────────────────────────────────────
// Plantilla de responsables de variables
// ─────────────────────────────────────────────────────────────────────────────
const COLS_ASIG = [
  { key: 'variable',  titulo: 'Variable *', ancho: 30, nota: 'Nombre de la variable (no lo modifique).' },
  { key: 'correo',    titulo: 'Correo del encargado', ancho: 34, nota: 'Correo del usuario Encargado de área que reportará la variable. Ver hoja Encargados.' },
  { key: 'area',      titulo: 'Código área', ancho: 16, nota: 'Solo si el encargado tiene varias áreas en este plan.' },
];

const plantillaResponsables = async planId => {
  const plan = await obtenerPlan(planId);
  if (!plan) return null;
  const vars  = await variablesDelPlan(planId);
  const areas = await areasDelPlan(planId);
  const [encargados] = await db.query(
    `SELECT u.nombre, u.email, ae.codigo, ae.nombre AS area_nombre
     FROM usuarios u
     LEFT JOIN usuario_area ua ON ua.usuario_id = u.id AND ua.rol_area = 'encargado'
       AND ua.area_id IN (SELECT id FROM areas_estrategicas WHERE plan_id = ? AND activo = TRUE)
     LEFT JOIN areas_estrategicas ae ON ae.id = ua.area_id
     WHERE u.rol = 'area_estrategica' AND u.activo = TRUE
     ORDER BY u.nombre, ae.orden`,
    [planId]
  );

  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIGEPU';
  portada(wb, `Asignación de variables a encargados – ${plan.nombre}`, [
    { t: 'Cómo llenarla', b: true },
    '1. En la hoja "Asignacion" escriba o elija el correo del encargado de cada variable.',
    '2. Código área: solo si ese encargado tiene más de un área en este plan.',
    '3. Correo y código vacíos = la variable queda sin responsable.',
    '4. Solo se procesan las filas del archivo; borre las que no quiera cambiar.',
    '',
    '• El encargado debe estar asignado a su área en Usuarios (ver hoja "Encargados").',
  ]);

  const ws = wb.addWorksheet('Asignacion', { properties: { tabColor: { argb: 'FF047857' } } });
  encabezado(ws, COLS_ASIG, 'FF047857', ['correo', 'area']);
  vars.forEach(v => {
    const row = ws.addRow({ variable: v.nombre, correo: v.encargado_email || '', area: v.area_codigo || '' });
    row.getCell('variable').font = { name: 'Consolas' };
  });
  const fin = Math.max(vars.length + 1, MAX_FILAS);
  ws.dataValidations.add(`B2:B${fin}`, { type: 'list', allowBlank: true, formulae: [`'Encargados'!$A$2:$A$${Math.max(encargados.length + 1, 2)}`], showErrorMessage: false });
  ws.dataValidations.add(`C2:C${fin}`, { type: 'list', allowBlank: true, formulae: [`'Areas'!$A$2:$A$${Math.max(areas.length + 1, 2)}`], showErrorMessage: false });

  const we = wb.addWorksheet('Encargados');
  encabezado(we, [
    { key: 'email', titulo: 'Correo', ancho: 34 },
    { key: 'nombre', titulo: 'Nombre', ancho: 30 },
    { key: 'codigo', titulo: 'Código área', ancho: 14 },
    { key: 'area', titulo: 'Área (este plan)', ancho: 40 },
  ]);
  encargados.forEach(e => we.addRow({ email: e.email, nombre: e.nombre, codigo: e.codigo || '', area: e.area_nombre || '(sin área en este plan)' }));

  const wa = wb.addWorksheet('Areas');
  encabezado(wa, [
    { key: 'codigo', titulo: 'Código', ancho: 14 },
    { key: 'nombre', titulo: 'Área', ancho: 40 },
    { key: 'encargado', titulo: 'Encargado actual', ancho: 30 },
    { key: 'email', titulo: 'Correo', ancho: 34 },
  ]);
  areas.forEach(a => wa.addRow({ codigo: a.codigo || '', nombre: a.nombre, encargado: a.encargado_nombre || 'Sin encargado', email: a.encargado_email || '' }));

  return { buffer: await wb.xlsx.writeBuffer(), plan };
};

/**
 * Lee la plantilla de responsables y calcula los cambios. No guarda nada.
 * @returns {{ cambios: {id, nombre, area_id}[], errores, avisos, resumen }}
 */
const leerResponsables = async (planId, buffer) => {
  let wb;
  try { wb = await cargarLibro(buffer); }
  catch (err) { return { errores: [{ hoja: '', fila: null, mensaje: err.message }], avisos: [], cambios: [] }; }

  const ws = wb.getWorksheet('Asignacion');
  if (!ws)
    return { errores: [{ hoja: '', fila: null, mensaje: 'No se encontró la hoja "Asignacion". Descargue la plantilla desde el aplicativo.' }], avisos: [], cambios: [] };

  const errores = [];
  const avisos  = [];
  const error = (fila, mensaje) => { if (errores.length < MAX_ERRORES) errores.push({ hoja: 'Asignacion', fila, mensaje }); };

  // Datos del plan
  const [vars] = await db.query('SELECT id, nombre, area_id FROM variables WHERE plan_id = ? AND activo = TRUE', [planId]);
  const porNombre = new Map(vars.map(v => [v.nombre.toUpperCase(), v]));
  const [areas] = await db.query('SELECT id, codigo, nombre FROM areas_estrategicas WHERE plan_id = ? AND activo = TRUE', [planId]);
  const areaPorCodigo = new Map(areas.filter(a => a.codigo).map(a => [a.codigo.toUpperCase(), a]));
  const areaPorId = new Map(areas.map(a => [a.id, a]));
  const [usuarios] = await db.query('SELECT id, nombre, email, rol, activo FROM usuarios');
  const usuarioPorCorreo = new Map(usuarios.map(u => [u.email.toLowerCase(), u]));
  const [encargos] = await db.query(
    `SELECT ua.usuario_id, ua.area_id FROM usuario_area ua
     JOIN areas_estrategicas ae ON ae.id = ua.area_id
     WHERE ae.plan_id = ? AND ae.activo = TRUE AND ua.rol_area = 'encargado'`,
    [planId]
  );
  const areasDe = uid => encargos.filter(e => e.usuario_id === uid).map(e => areaPorId.get(e.area_id)).filter(Boolean);
  const [pend] = await db.query(
    `SELECT variable_id, COUNT(*) AS n FROM solicitudes_cambio
     WHERE estado IN ('pendiente_lider','pendiente_admin') GROUP BY variable_id`
  );
  const pendientes = new Map(pend.map(p => [p.variable_id, Number(p.n)]));

  const vistos = new Map();
  const cambios = [];
  let filas = 0, sinCambio = 0;

  ws.eachRow({ includeEmpty: false }, (row, n) => {
    if (n === 1) return;
    const nombre = texto(row.getCell(1).value);
    const correo = texto(row.getCell(2).value).toLowerCase();
    const codigo = texto(row.getCell(3).value);
    if (!nombre && !correo && !codigo) return;
    filas++;

    if (!nombre) return error(n, 'Falta el nombre de la variable');
    const v = porNombre.get(nombre.toUpperCase());
    if (!v) return error(n, `La variable "${nombre}" no existe en este plan`);
    if (vistos.has(v.id)) return error(n, `La variable "${nombre}" está repetida (también en la fila ${vistos.get(v.id)})`);
    vistos.set(v.id, n);

    let areaCodigo = null;
    if (codigo) {
      areaCodigo = areaPorCodigo.get(codigo.toUpperCase());
      if (!areaCodigo) return error(n, `El código de área "${codigo}" no existe en este plan`);
    }

    let areaId = null;
    if (correo) {
      const u = usuarioPorCorreo.get(correo);
      if (!u) return error(n, `No existe un usuario con el correo "${correo}"`);
      if (!u.activo) return error(n, `El usuario ${u.nombre} está inactivo`);
      if (u.rol !== 'area_estrategica') return error(n, `${u.nombre} no tiene el rol "Encargado de área"`);
      const suyas = areasDe(u.id);
      if (!suyas.length)
        return error(n, `${u.nombre} no es encargado de ningún área de este plan. Asígnele el área en Usuarios primero.`);
      if (areaCodigo) {
        if (!suyas.some(a => a.id === areaCodigo.id))
          return error(n, `${u.nombre} no es encargado del área "${codigo}". Sus áreas: ${suyas.map(a => a.codigo || a.nombre).join(', ')}`);
        areaId = areaCodigo.id;
      } else if (suyas.length > 1) {
        return error(n, `${u.nombre} es encargado de varias áreas (${suyas.map(a => a.codigo || a.nombre).join(', ')}): indique el código de área`);
      } else {
        areaId = suyas[0].id;
      }
    } else if (areaCodigo) {
      areaId = areaCodigo.id;
    }

    if ((v.area_id || null) === areaId) { sinCambio++; return; }
    if (pendientes.get(v.id))
      return error(n, `"${v.nombre}" tiene ${pendientes.get(v.id)} solicitud(es) de cambio en trámite; resuélvalas antes de cambiar su responsable`);
    cambios.push({ id: v.id, nombre: v.nombre, area_id: areaId, fila: n });
  });

  if (!filas) error(null, 'La hoja "Asignacion" no tiene filas con datos');

  const quitar = cambios.filter(c => !c.area_id);
  if (quitar.length) avisos.push(`${quitar.length} variable(s) quedarán SIN responsable: ${quitar.slice(0, 15).map(c => c.nombre).join(', ')}${quitar.length > 15 ? '…' : ''}`);
  const sinEncargado = cambios.filter(c => c.area_id && !encargos.some(e => e.area_id === c.area_id));
  if (sinEncargado.length) avisos.push(`${sinEncargado.length} variable(s) se asignan a áreas sin encargado: nadie podrá reportarlas hasta que se asigne uno`);
  const omitidas = vars.length - vistos.size;
  if (omitidas > 0 && !errores.length) avisos.push(`${omitidas} variable(s) del plan no están en el archivo y conservarán su responsable actual`);

  // Resumen por área de destino
  const porArea = {};
  cambios.forEach(c => {
    const a = c.area_id ? areaPorId.get(c.area_id) : null;
    const k = a ? etiquetaArea(a) : 'Sin responsable';
    porArea[k] = (porArea[k] || 0) + 1;
  });

  return {
    cambios, errores, avisos,
    resumen: { filas, cambios: cambios.length, sin_cambio: sinCambio, por_area: porArea },
  };
};

const aplicarResponsables = async cambios => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    for (const c of cambios)
      await conn.query('UPDATE variables SET area_id = ? WHERE id = ?', [c.area_id, c.id]);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

module.exports = {
  listadoVariables, listadoUsuarios, plantillaResponsables, leerResponsables, aplicarResponsables,
};
