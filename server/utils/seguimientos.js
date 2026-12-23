/**
 * Reportes por seguimiento (corte de cada período).
 *
 * Para cada período de seguimiento (activo o cerrado) del plan se reconstruye
 * el "corte": qué valor tenía cada variable en ese seguimiento y cómo quedaron
 * los indicadores calculados con esos valores.
 *
 *  Valor de una variable en el seguimiento X:
 *    1. Si en X se aprobó una solicitud de cambio → el valor aprobado (la última),
 *       aunque el administrador la haya aplicado después de la fecha de cierre.
 *    2. Si no → el último valor registrado en el historial hasta el cierre de X
 *       (o hasta hoy si el período sigue abierto).
 *  Los indicadores se recalculan con esos valores usando su fórmula, línea base
 *  y meta vigentes, y se comparan con el seguimiento anterior.
 */
const db          = require('../config/db');
const ExcelJS     = require('exceljs');
const PDFDocument = require('pdfkit');
const { evaluateFormula, calculateCompliance } = require('./formulaEngine');

// ── Utilidades ──────────────────────────────────────────────────────────────
const num        = v => (v === null || v === undefined || v === '' ? null : Number(v));
const redondear  = (x, d = 2) => (x === null || x === undefined || Number.isNaN(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
const promedio   = arr => { const v = arr.filter(x => x !== null && x !== undefined); return v.length ? redondear(v.reduce((a, b) => a + b, 0) / v.length) : null; };
const diferencia = (a, b) => (a === null || b === null || a === undefined || b === undefined ? null : redondear(a - b, 4));
const finDelDia    = d => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };
const inicioDelDia = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const fechaCorta   = d => (d ? new Date(d).toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '');
const fmt  = (x, d = 2) => (x === null || x === undefined ? '—' : Number(x).toLocaleString('es-CO', { maximumFractionDigits: d }));
const fmtD = (x, d = 2) => (x === null || x === undefined ? '—' : `${x > 0 ? '+' : ''}${fmt(x, d)}`);

const estadoDe = pct => (pct === null || pct === undefined ? 'Sin dato' : pct >= 90 ? 'En meta' : pct >= 50 ? 'En progreso' : 'En riesgo');
const COLOR_ESTADO = { 'En meta': '16A34A', 'En progreso': 'CA8A04', 'En riesgo': 'DC2626', 'Sin dato': '6B7280' };

const ESTADOS_SOL = {
  pendiente_lider:   'Pendiente del líder',
  rechazada_lider:   'Rechazada por el líder',
  pendiente_admin:   'Pendiente del administrador',
  aprobada_aplicada: 'Aprobada',
  rechazada_admin:   'Rechazada por el administrador',
};

// ── Carga de datos ──────────────────────────────────────────────────────────
async function cargar(planId) {
  const [[plan]] = await db.query('SELECT * FROM planes WHERE id = ?', [planId]);
  if (!plan) return null;

  const [periodos] = await db.query(
    `SELECT id, nombre, fecha_inicio, fecha_cierre, estado
     FROM periodos_seguimiento
     WHERE plan_id = ? AND estado <> 'programado'
     ORDER BY fecha_inicio, id`, [planId]);

  const [areas] = await db.query(
    `SELECT id, codigo, nombre FROM areas_estrategicas
     WHERE plan_id = ? AND activo = TRUE ORDER BY orden, id`, [planId]);

  const [variables] = await db.query(
    `SELECT v.id, v.nombre, v.unidad, v.valor_actual, v.area_id, v.created_at,
            ae.codigo AS area_codigo, ae.nombre AS area_nombre,
            (SELECT u.nombre FROM usuario_area ua JOIN usuarios u ON u.id = ua.usuario_id
              WHERE ua.area_id = v.area_id AND ua.rol_area = 'encargado' LIMIT 1) AS encargado
     FROM variables v
     LEFT JOIN areas_estrategicas ae ON ae.id = v.area_id
     WHERE v.plan_id = ? AND v.activo = TRUE
     ORDER BY ae.orden IS NULL, ae.orden, v.nombre`, [planId]);

  const [indicadores] = await db.query(
    `SELECT i.id, i.nombre, i.formula, i.unidad_medida, i.linea_base, i.valor_meta,
            oe.codigo AS oe_codigo, oe.nombre AS oe_nombre,
            og.codigo AS og_codigo, og.nombre AS og_nombre,
            ae.id AS area_id, ae.codigo AS area_codigo, ae.nombre AS area_nombre
     FROM indicadores i
     JOIN objetivos_especificos oe ON oe.id = i.objetivo_especifico_id AND oe.activo = TRUE
     JOIN objetivos_generales   og ON og.id = oe.objetivo_general_id   AND og.activo = TRUE
     JOIN areas_estrategicas    ae ON ae.id = og.area_id               AND ae.activo = TRUE
     WHERE ae.plan_id = ? AND i.activo = TRUE
     ORDER BY ae.orden, og.orden, oe.orden, i.id`, [planId]);

  const [historial] = await db.query(
    `SELECT h.variable_id, h.valor, h.created_at
     FROM variable_historico h JOIN variables v ON v.id = h.variable_id
     WHERE v.plan_id = ? ORDER BY h.created_at, h.id`, [planId]);

  const [solicitudes] = await db.query(
    `SELECT s.id, s.periodo_id, s.variable_id, s.estado, s.valor_anterior, s.valor_propuesto,
            s.fecha_envio, s.aplicada_en, s.justificacion, u.nombre AS usuario_nombre
     FROM solicitudes_cambio s
     JOIN variables v ON v.id = s.variable_id
     LEFT JOIN usuarios u ON u.id = s.usuario_id
     WHERE v.plan_id = ? ORDER BY s.fecha_envio, s.id`, [planId]);

  return { plan, periodos, areas, variables, indicadores, historial, solicitudes };
}

// ── Cálculo de cortes ───────────────────────────────────────────────────────
function crearResolutor(d) {
  const histPor = new Map();
  d.historial.forEach(h => {
    if (!histPor.has(h.variable_id)) histPor.set(h.variable_id, []);
    histPor.get(h.variable_id).push(h);
  });
  const aplicadas = d.solicitudes
    .filter(s => s.estado === 'aprobada_aplicada' && s.aplicada_en)
    .sort((a, b) => new Date(a.aplicada_en) - new Date(b.aplicada_en));

  /** Valor de la variable en una fecha según el historial (null = sin dato) */
  const valorEnFecha = (v, fecha) => {
    if (v.created_at && new Date(v.created_at) > fecha) return null; // aún no existía
    const hs = histPor.get(v.id) || [];
    let ultimo = null;
    for (const h of hs) { if (new Date(h.created_at) <= fecha) ultimo = h; else break; }
    if (ultimo) return num(ultimo.valor);
    if (!hs.length) return num(v.valor_actual); // nunca cambió
    // Cambió después de la fecha pero no hay registro anterior: si el primer cambio
    // vino de una solicitud, su "valor anterior" es el que tenía en la fecha.
    const primer = hs.find(h => new Date(h.created_at) > fecha);
    const sol = aplicadas.find(s => s.variable_id === v.id && new Date(s.aplicada_en) > fecha);
    if (sol && Math.abs(new Date(sol.aplicada_en) - new Date(primer.created_at)) < 60000) return num(sol.valor_anterior);
    return null;
  };
  return { valorEnFecha };
}

function calcularCorte(d, resolutor, periodo, anterior) {
  const corte  = new Date(Math.min(finDelDia(periodo.fecha_cierre).getTime(), Date.now()));
  const inicio = inicioDelDia(periodo.fecha_inicio);
  const solsP  = d.solicitudes.filter(s => s.periodo_id === periodo.id);

  // Variables
  const variables = d.variables.map(v => {
    const propias = solsP.filter(s => s.variable_id === v.id);
    const aprob = propias
      .filter(s => s.estado === 'aprobada_aplicada')
      .sort((a, b) => new Date(a.aplicada_en || a.fecha_envio) - new Date(b.aplicada_en || b.fecha_envio));
    const valor = aprob.length ? num(aprob[aprob.length - 1].valor_propuesto) : resolutor.valorEnFecha(v, corte);
    const valorAnterior = anterior
      ? (anterior.varPorId.get(v.id)?.valor ?? null)
      : resolutor.valorEnFecha(v, new Date(inicio.getTime() - 1));
    const ultima = propias[propias.length - 1];
    return {
      id: v.id, nombre: v.nombre, unidad: v.unidad || '',
      area_id: v.area_id, area_codigo: v.area_codigo || '', area_nombre: v.area_nombre || 'Sin área',
      encargado: v.encargado || '',
      valor, valor_anterior: valorAnterior, cambio: diferencia(valor, valorAnterior),
      reportada: propias.length > 0, aprobada: aprob.length > 0,
      estado_solicitud: ultima ? ESTADOS_SOL[ultima.estado] || ultima.estado : 'Sin reporte',
    };
  });
  const varPorId = new Map(variables.map(v => [v.id, v]));

  // Indicadores (sin dato si alguna variable de la fórmula no tiene valor)
  const scope = {};
  variables.forEach(v => { if (v.valor !== null) scope[v.nombre] = v.valor; });
  const indicadores = d.indicadores.map(i => {
    let valor = null;
    try { valor = evaluateFormula(i.formula, scope); } catch { valor = null; }
    const pct = valor === null ? null : calculateCompliance(valor, i.valor_meta, i.linea_base);
    const ant = anterior?.indPorId.get(i.id);
    return {
      id: i.id, nombre: i.nombre, formula: i.formula, unidad: i.unidad_medida || '',
      area_id: i.area_id, area_codigo: i.area_codigo || '', area_nombre: i.area_nombre,
      og: [i.og_codigo, i.og_nombre].filter(Boolean).join(' – '),
      oe: [i.oe_codigo, i.oe_nombre].filter(Boolean).join(' – '),
      linea_base: num(i.linea_base), meta: num(i.valor_meta),
      valor, valor_anterior: ant ? ant.valor : null,
      porcentaje: pct, porcentaje_anterior: ant ? ant.porcentaje : null,
      variacion: diferencia(pct, ant ? ant.porcentaje : null),
      estado: estadoDe(pct),
    };
  });
  const indPorId = new Map(indicadores.map(i => [i.id, i]));

  // Áreas
  const areas = d.areas.map(a => {
    const inds = indicadores.filter(i => i.area_id === a.id);
    const vars = variables.filter(v => v.area_id === a.id);
    const avance = promedio(inds.map(i => i.porcentaje));
    const avanceAnt = anterior ? anterior.areaPorId.get(a.id)?.avance ?? null : null;
    return {
      id: a.id, codigo: a.codigo || '', nombre: a.nombre,
      avance, avance_anterior: avanceAnt, variacion: diferencia(avance, avanceAnt),
      indicadores: inds.length, variables: vars.length,
      reportadas: vars.filter(v => v.reportada).length,
      estado: estadoDe(avance),
    };
  });
  const areaPorId = new Map(areas.map(a => [a.id, a]));

  const avance = promedio(indicadores.map(i => i.porcentaje));
  const cuenta = est => indicadores.filter(i => i.estado === est).length;
  const resumen = {
    avance, avance_anterior: anterior ? anterior.resumen.avance : null,
    variacion: diferencia(avance, anterior ? anterior.resumen.avance : null),
    indicadores: indicadores.length,
    en_meta: cuenta('En meta'), en_progreso: cuenta('En progreso'), en_riesgo: cuenta('En riesgo'), sin_dato: cuenta('Sin dato'),
    variables: variables.length,
    reportadas: variables.filter(v => v.reportada).length,
    con_cambio: variables.filter(v => v.cambio !== null && v.cambio !== 0).length,
    solicitudes: solsP.length,
    aprobadas:  solsP.filter(s => s.estado === 'aprobada_aplicada').length,
    rechazadas: solsP.filter(s => s.estado === 'rechazada_lider' || s.estado === 'rechazada_admin').length,
    en_tramite: solsP.filter(s => s.estado === 'pendiente_lider' || s.estado === 'pendiente_admin').length,
  };

  const solicitudes = solsP.map(s => {
    const v = d.variables.find(x => x.id === s.variable_id);
    return {
      id: s.id, variable: v?.nombre || `#${s.variable_id}`, area: v?.area_codigo || '',
      usuario: s.usuario_nombre || '', fecha_envio: s.fecha_envio, aplicada_en: s.aplicada_en,
      valor_anterior: num(s.valor_anterior), valor_propuesto: num(s.valor_propuesto),
      estado: ESTADOS_SOL[s.estado] || s.estado, justificacion: s.justificacion || '',
    };
  });

  return {
    periodo: { id: periodo.id, nombre: periodo.nombre, fecha_inicio: periodo.fecha_inicio, fecha_cierre: periodo.fecha_cierre, estado: periodo.estado },
    anterior: anterior ? anterior.periodo.nombre : null,
    corte, resumen, areas, indicadores, variables, solicitudes,
    varPorId, indPorId, areaPorId,
  };
}

/** Calcula los cortes de todos los seguimientos del plan, en orden cronológico */
async function cortesDelPlan(planId) {
  const d = await cargar(planId);
  if (!d) return null;
  const resolutor = crearResolutor(d);
  const cortes = [];
  d.periodos.forEach((p, i) => cortes.push(calcularCorte(d, resolutor, p, i ? cortes[i - 1] : null)));
  return { plan: d.plan, areas: d.areas, cortes };
}

const limpiar = c => {
  const { varPorId, indPorId, areaPorId, ...resto } = c; // eslint-disable-line no-unused-vars
  return resto;
};

// ── API de datos ────────────────────────────────────────────────────────────
/** Lista de seguimientos del plan con su resumen (sin detalle) */
async function listaSeguimientos(planId) {
  const r = await cortesDelPlan(planId);
  if (!r) return null;
  return {
    plan: { id: r.plan.id, nombre: r.plan.nombre, tipo: r.plan.tipo },
    seguimientos: r.cortes.map(c => ({ ...c.periodo, anterior: c.anterior, corte: c.corte, resumen: c.resumen })).reverse(),
  };
}

/** Detalle de un seguimiento */
async function detalleSeguimiento(planId, periodoId) {
  const r = await cortesDelPlan(planId);
  if (!r) return null;
  const c = r.cortes.find(x => String(x.periodo.id) === String(periodoId));
  return c ? { plan: r.plan, corte: c } : { plan: r.plan, corte: null };
}

// ── Excel ───────────────────────────────────────────────────────────────────
const AZUL = 'FF1E3A8A';
const hoja = (wb, nombre, columnas, color = AZUL) => {
  const ws = wb.addWorksheet(nombre, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = columnas.map(c => ({ header: c.t, key: c.k, width: c.w || 16, style: c.fmt ? { numFmt: c.fmt } : undefined }));
  const row = ws.getRow(1);
  row.height = 30;
  row.eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columnas.length } };
  return ws;
};
const colorear = (cell, estado) => {
  if (!estado || !COLOR_ESTADO[estado]) return;
  cell.font = { bold: true, color: { argb: 'FF' + COLOR_ESTADO[estado] } };
};
const colorVariacion = (cell, v) => {
  if (v === null || v === undefined || v === 0) return;
  cell.font = { color: { argb: v > 0 ? 'FF16A34A' : 'FFDC2626' } };
};
const NUM = '#,##0.####';
const PCT = '0.00"%"';
const PP  = '+0.00" pp";-0.00" pp";0" pp"';

function hojaResumen(wb, plan, c) {
  const ws = wb.addWorksheet('Resumen', { properties: { tabColor: { argb: AZUL } } });
  ws.getColumn(1).width = 34; ws.getColumn(2).width = 40;
  const t = ws.addRow([`Reporte de seguimiento – ${c.periodo.nombre}`]);
  t.getCell(1).font = { bold: true, size: 14, color: { argb: AZUL } };
  ws.addRow([plan.nombre]).getCell(1).font = { bold: true };
  ws.addRow([`Generado: ${new Date().toLocaleString('es-CO')}`]).getCell(1).font = { italic: true, color: { argb: 'FF6B7280' } };
  ws.addRow([]);
  const r = c.resumen;
  const filas = [
    ['Período', `${fechaCorta(c.periodo.fecha_inicio)} a ${fechaCorta(c.periodo.fecha_cierre)} (${c.periodo.estado})`],
    ['Valores con corte al', fechaCorta(c.corte)],
    ['Seguimiento anterior', c.anterior || '— (primer seguimiento)'],
    [],
    ['Avance global', r.avance === null ? 'Sin dato' : r.avance / 100],
    ['Avance en el seguimiento anterior', r.avance_anterior === null ? '—' : r.avance_anterior / 100],
    ['Variación (puntos porcentuales)', r.variacion === null ? '—' : r.variacion],
    [],
    ['Indicadores', r.indicadores],
    ['   En meta (≥ 90%)', r.en_meta],
    ['   En progreso (50% – 89%)', r.en_progreso],
    ['   En riesgo (< 50%)', r.en_riesgo],
    ['   Sin dato', r.sin_dato],
    [],
    ['Variables del plan', r.variables],
    ['   Reportadas en este seguimiento', r.reportadas],
    ['   Con cambio de valor', r.con_cambio],
    [],
    ['Solicitudes de cambio', r.solicitudes],
    ['   Aprobadas', r.aprobadas],
    ['   Rechazadas', r.rechazadas],
    ['   En trámite', r.en_tramite],
  ];
  filas.forEach(f => {
    const row = ws.addRow(f);
    if (f[0] && !f[0].startsWith('   ')) row.getCell(1).font = { bold: true };
    row.getCell(2).alignment = { horizontal: 'left' };
    if (/^Avance/.test(f[0] || '') && typeof f[1] === 'number') row.getCell(2).numFmt = '0.00%';
    if (/^Variación/.test(f[0] || '') && typeof f[1] === 'number') { row.getCell(2).numFmt = PP; colorVariacion(row.getCell(2), f[1]); }
  });
  ws.addRow([]);
  ws.addRow(['Nota: los indicadores se recalculan con los valores de las variables en este seguimiento, usando la fórmula, línea base y meta vigentes.'])
    .getCell(1).font = { italic: true, color: { argb: 'FF6B7280' } };
}

function hojasDetalle(wb, c) {
  const wa = hoja(wb, 'Áreas', [
    { t: 'Código', k: 'codigo', w: 10 }, { t: 'Área estratégica', k: 'nombre', w: 40 },
    { t: 'Avance %', k: 'avance', w: 12, fmt: PCT }, { t: 'Avance anterior %', k: 'avance_anterior', w: 14, fmt: PCT },
    { t: 'Variación', k: 'variacion', w: 12, fmt: PP }, { t: 'Estado', k: 'estado', w: 13 },
    { t: 'Indicadores', k: 'indicadores', w: 12 }, { t: 'Variables', k: 'variables', w: 11 },
    { t: 'Variables reportadas', k: 'reportadas', w: 13 },
  ]);
  c.areas.forEach(a => {
    const row = wa.addRow(a);
    colorear(row.getCell('estado'), a.estado); colorVariacion(row.getCell('variacion'), a.variacion);
  });

  const wi = hoja(wb, 'Indicadores', [
    { t: 'Área', k: 'area_codigo', w: 9 }, { t: 'Objetivo general', k: 'og', w: 30 }, { t: 'Objetivo específico', k: 'oe', w: 30 },
    { t: 'Indicador', k: 'nombre', w: 40 }, { t: 'Fórmula', k: 'formula', w: 30 }, { t: 'Unidad', k: 'unidad', w: 12 },
    { t: 'Línea base', k: 'linea_base', w: 11, fmt: NUM }, { t: 'Meta', k: 'meta', w: 11, fmt: NUM },
    { t: 'Valor anterior', k: 'valor_anterior', w: 12, fmt: NUM }, { t: 'Valor en el seguimiento', k: 'valor', w: 13, fmt: NUM },
    { t: 'Cumplimiento anterior %', k: 'porcentaje_anterior', w: 14, fmt: PCT }, { t: 'Cumplimiento %', k: 'porcentaje', w: 13, fmt: PCT },
    { t: 'Variación', k: 'variacion', w: 12, fmt: PP }, { t: 'Estado', k: 'estado', w: 13 },
  ]);
  c.indicadores.forEach(i => {
    const row = wi.addRow(i);
    colorear(row.getCell('estado'), i.estado); colorVariacion(row.getCell('variacion'), i.variacion);
    ['og', 'oe', 'nombre', 'formula'].forEach(k => { row.getCell(k).alignment = { wrapText: true, vertical: 'top' }; });
  });

  const wv = hoja(wb, 'Variables', [
    { t: 'Área', k: 'area_codigo', w: 9 }, { t: 'Variable', k: 'nombre', w: 30 }, { t: 'Unidad', k: 'unidad', w: 13 },
    { t: 'Encargado', k: 'encargado', w: 26 },
    { t: 'Valor anterior', k: 'valor_anterior', w: 13, fmt: NUM }, { t: 'Valor en el seguimiento', k: 'valor', w: 14, fmt: NUM },
    { t: 'Cambio', k: 'cambio', w: 12, fmt: NUM }, { t: 'Reportada en el seguimiento', k: 'rep', w: 14 },
    { t: 'Estado del reporte', k: 'estado_solicitud', w: 26 },
  ], 'FF047857');
  c.variables.forEach(v => {
    const row = wv.addRow({ ...v, rep: v.reportada ? 'Sí' : 'No' });
    row.getCell('nombre').font = { name: 'Consolas' };
    colorVariacion(row.getCell('cambio'), v.cambio);
    if (!v.reportada) row.getCell('rep').font = { color: { argb: 'FFB45309' } };
  });

  const ws = hoja(wb, 'Solicitudes', [
    { t: 'N.º', k: 'id', w: 7 }, { t: 'Variable', k: 'variable', w: 28 }, { t: 'Área', k: 'area', w: 9 },
    { t: 'Enviada por', k: 'usuario', w: 24 }, { t: 'Fecha de envío', k: 'fecha_envio', w: 16, fmt: 'dd/mm/yyyy hh:mm' },
    { t: 'Valor anterior', k: 'valor_anterior', w: 13, fmt: NUM }, { t: 'Valor propuesto', k: 'valor_propuesto', w: 13, fmt: NUM },
    { t: 'Estado', k: 'estado', w: 26 }, { t: 'Aplicada', k: 'aplicada_en', w: 16, fmt: 'dd/mm/yyyy hh:mm' },
    { t: 'Justificación', k: 'justificacion', w: 50 },
  ], 'FF7C3AED');
  c.solicitudes.forEach(s => { ws.addRow(s).getCell('justificacion').alignment = { wrapText: true, vertical: 'top' }; });
}

async function excelSeguimiento(planId, periodoId) {
  const r = await detalleSeguimiento(planId, periodoId);
  if (!r || !r.corte) return r;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIGEPU';
  hojaResumen(wb, r.plan, r.corte);
  hojasDetalle(wb, r.corte);
  return { plan: r.plan, periodo: r.corte.periodo, buffer: await wb.xlsx.writeBuffer() };
}

/** Evolución: todos los seguimientos del plan lado a lado */
async function excelEvolucion(planId) {
  const r = await cortesDelPlan(planId);
  if (!r) return null;
  const { plan, cortes } = r;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIGEPU';

  const wr = hoja(wb, 'Seguimientos', [
    { t: 'Seguimiento', k: 'nombre', w: 28 }, { t: 'Inicio', k: 'ini', w: 12, fmt: 'dd/mm/yyyy' }, { t: 'Cierre', k: 'fin', w: 12, fmt: 'dd/mm/yyyy' },
    { t: 'Estado', k: 'estado', w: 11 }, { t: 'Avance global %', k: 'avance', w: 13, fmt: PCT }, { t: 'Variación', k: 'variacion', w: 12, fmt: PP },
    { t: 'En meta', k: 'en_meta', w: 9 }, { t: 'En progreso', k: 'en_progreso', w: 11 }, { t: 'En riesgo', k: 'en_riesgo', w: 10 },
    { t: 'Variables reportadas', k: 'reportadas', w: 13 }, { t: 'Variables del plan', k: 'variables', w: 12 },
    { t: 'Solicitudes', k: 'solicitudes', w: 11 }, { t: 'Aprobadas', k: 'aprobadas', w: 10 },
  ]);
  cortes.forEach(c => {
    const row = wr.addRow({ nombre: c.periodo.nombre, ini: c.periodo.fecha_inicio, fin: c.periodo.fecha_cierre, estado: c.periodo.estado, ...c.resumen });
    colorVariacion(row.getCell('variacion'), c.resumen.variacion);
  });
  if (!cortes.length) wr.addRow({ nombre: 'Este plan todavía no tiene seguimientos abiertos o cerrados' });

  const cols = cortes.map((c, i) => ({ t: c.periodo.nombre, k: `s${i}`, w: 14 }));

  const wa = hoja(wb, 'Áreas', [{ t: 'Código', k: 'codigo', w: 10 }, { t: 'Área estratégica', k: 'nombre', w: 40 },
    ...cols.map(c => ({ ...c, fmt: PCT }))]);
  r.areas.forEach(a => {
    const fila = { codigo: a.codigo, nombre: a.nombre };
    cortes.forEach((c, i) => { fila[`s${i}`] = c.areaPorId.get(a.id)?.avance ?? null; });
    wa.addRow(fila);
  });

  const base = cortes[cortes.length - 1];
  const wi = hoja(wb, 'Indicadores (% cumplimiento)', [
    { t: 'Área', k: 'area', w: 9 }, { t: 'Indicador', k: 'nombre', w: 44 }, { t: 'Meta', k: 'meta', w: 11, fmt: NUM },
    ...cols.map(c => ({ ...c, fmt: PCT }))]);
  (base?.indicadores || []).forEach(ind => {
    const fila = { area: ind.area_codigo, nombre: ind.nombre, meta: ind.meta };
    cortes.forEach((c, i) => { fila[`s${i}`] = c.indPorId.get(ind.id)?.porcentaje ?? null; });
    wi.addRow(fila).getCell('nombre').alignment = { wrapText: true, vertical: 'top' };
  });

  const wiv = hoja(wb, 'Indicadores (valor)', [
    { t: 'Área', k: 'area', w: 9 }, { t: 'Indicador', k: 'nombre', w: 44 }, { t: 'Unidad', k: 'unidad', w: 12 },
    { t: 'Línea base', k: 'lb', w: 11, fmt: NUM }, { t: 'Meta', k: 'meta', w: 11, fmt: NUM },
    ...cols.map(c => ({ ...c, fmt: NUM }))]);
  (base?.indicadores || []).forEach(ind => {
    const fila = { area: ind.area_codigo, nombre: ind.nombre, unidad: ind.unidad, lb: ind.linea_base, meta: ind.meta };
    cortes.forEach((c, i) => { fila[`s${i}`] = c.indPorId.get(ind.id)?.valor ?? null; });
    wiv.addRow(fila).getCell('nombre').alignment = { wrapText: true, vertical: 'top' };
  });

  const wv = hoja(wb, 'Variables (valor)', [
    { t: 'Área', k: 'area', w: 9 }, { t: 'Variable', k: 'nombre', w: 30 }, { t: 'Unidad', k: 'unidad', w: 13 },
    ...cols.map(c => ({ ...c, fmt: NUM }))], 'FF047857');
  (base?.variables || []).forEach(v => {
    const fila = { area: v.area_codigo, nombre: v.nombre, unidad: v.unidad };
    cortes.forEach((c, i) => { fila[`s${i}`] = c.varPorId.get(v.id)?.valor ?? null; });
    const row = wv.addRow(fila);
    row.getCell('nombre').font = { name: 'Consolas' };
    // Resalta los seguimientos en que la variable fue reportada
    cortes.forEach((c, i) => {
      if (c.varPorId.get(v.id)?.reportada) row.getCell(`s${i}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
    });
  });
  wv.addRow([]);
  wv.addRow(['', 'Celdas en verde: la variable fue reportada en ese seguimiento.']).getCell(2).font = { italic: true, color: { argb: 'FF6B7280' } };

  return { plan, buffer: await wb.xlsx.writeBuffer() };
}

// ── PDF ─────────────────────────────────────────────────────────────────────
const colorPdf = estado => '#' + (COLOR_ESTADO[estado] || '111827');
const colorDelta = v => (v === null || v === undefined || v === 0 ? '#374151' : v > 0 ? '#16a34a' : '#dc2626');

function tablaPdf(doc, cols, filas, L, W) {
  const FS = 7.5;
  const encabezado = () => {
    const y = doc.y;
    doc.rect(L, y, W, 16).fillColor('#1e3a8a').fill();
    let x = L;
    cols.forEach(c => {
      doc.fontSize(FS).fillColor('#ffffff').text(c.t, x + 3, y + 4.5, { width: c.w * W - 6, align: c.a || 'left', lineBreak: false });
      x += c.w * W;
    });
    doc.y = y + 16;
  };
  encabezado();
  filas.forEach((f, i) => {
    doc.fontSize(FS);
    const txt = cell => String(cell && typeof cell === 'object' ? cell.t ?? '' : cell ?? '');
    const h = Math.max(...cols.map((c, j) => doc.heightOfString(txt(f[j]), { width: c.w * W - 6 }))) + 6;
    if (doc.y + h > doc.page.height - 50) { doc.addPage(); encabezado(); }
    const y = doc.y;
    if (i % 2) doc.rect(L, y, W, h).fillColor('#f8fafc').fill();
    let x = L;
    cols.forEach((c, j) => {
      const cell = f[j];
      const color = cell && typeof cell === 'object' && cell.c ? cell.c : '#111827';
      doc.fontSize(FS).fillColor(color).text(txt(cell), x + 3, y + 3, { width: c.w * W - 6, align: c.a || 'left' });
      x += c.w * W;
    });
    doc.y = y + h;
  });
  doc.x = L;
}

async function pdfSeguimiento(planId, periodoId) {
  const r = await detalleSeguimiento(planId, periodoId);
  if (!r || !r.corte) return r;
  const { plan, corte: c } = r;

  const doc = new PDFDocument({ margin: 40, size: 'A4', layout: 'landscape' });
  const partes = [];
  doc.on('data', b => partes.push(b));
  const fin = new Promise(ok => doc.on('end', ok));

  const L = 40, W = doc.page.width - 80;
  const titulo = t => {
    if (doc.y > doc.page.height - 120) doc.addPage();
    doc.moveDown(0.8);
    doc.fontSize(11).fillColor('#1e3a8a').text(t, L, doc.y);
    doc.moveDown(0.3);
  };

  doc.fontSize(18).fillColor('#1e3a8a').text('SIGEPU – Reporte de seguimiento', L, 40, { width: W, align: 'center' });
  doc.fontSize(13).fillColor('#111827').text(c.periodo.nombre, { width: W, align: 'center' });
  doc.fontSize(9).fillColor('#6b7280').text(
    `${plan.nombre}  ·  Período ${fechaCorta(c.periodo.fecha_inicio)} – ${fechaCorta(c.periodo.fecha_cierre)}  ·  Corte: ${fechaCorta(c.corte)}  ·  Anterior: ${c.anterior || 'ninguno'}`,
    { width: W, align: 'center' });
  doc.moveDown(0.4);
  doc.moveTo(L, doc.y).lineTo(L + W, doc.y).strokeColor('#1e3a8a').lineWidth(1.2).stroke();
  doc.moveDown(0.8);

  // KPIs
  const s = c.resumen;
  const kpis = [
    { l: 'Avance global', v: s.avance === null ? '—' : `${fmt(s.avance)}%`, col: colorPdf(estadoDe(s.avance)) },
    { l: 'Variación vs. anterior', v: s.variacion === null ? '—' : `${fmtD(s.variacion)} pp`, col: colorDelta(s.variacion) },
    { l: 'Indicadores en meta', v: `${s.en_meta} / ${s.indicadores}`, col: '#16a34a' },
    { l: 'Indicadores en riesgo', v: String(s.en_riesgo), col: '#dc2626' },
    { l: 'Variables reportadas', v: `${s.reportadas} / ${s.variables}`, col: '#047857' },
    { l: 'Solicitudes aprobadas', v: `${s.aprobadas} / ${s.solicitudes}`, col: '#7c3aed' },
  ];
  const kw = W / kpis.length, ky = doc.y;
  kpis.forEach((k, i) => {
    const x = L + i * kw;
    doc.rect(x + 3, ky, kw - 6, 48).fillColor('#f8fafc').fill();
    doc.rect(x + 3, ky, kw - 6, 3).fillColor(k.col).fill();
    doc.fontSize(16).fillColor(k.col).text(k.v, x + 3, ky + 9, { width: kw - 6, align: 'center', lineBreak: false });
    doc.fontSize(7.5).fillColor('#6b7280').text(k.l, x + 3, ky + 32, { width: kw - 6, align: 'center', lineBreak: false });
  });
  doc.y = ky + 54; doc.x = L;

  titulo('Avance por área estratégica');
  tablaPdf(doc, [
    { t: 'Área estratégica', w: 0.46 }, { t: 'Avance', w: 0.1, a: 'right' }, { t: 'Anterior', w: 0.1, a: 'right' },
    { t: 'Variación', w: 0.1, a: 'right' }, { t: 'Estado', w: 0.12 }, { t: 'Var. reportadas', w: 0.12, a: 'right' },
  ], c.areas.map(a => [
    `${a.codigo ? a.codigo + ' – ' : ''}${a.nombre}`,
    a.avance === null ? '—' : `${fmt(a.avance)}%`, a.avance_anterior === null ? '—' : `${fmt(a.avance_anterior)}%`,
    { t: a.variacion === null ? '—' : `${fmtD(a.variacion)} pp`, c: colorDelta(a.variacion) },
    { t: a.estado, c: colorPdf(a.estado) }, `${a.reportadas} / ${a.variables}`,
  ]), L, W);

  titulo('Indicadores');
  tablaPdf(doc, [
    { t: 'Área', w: 0.06 }, { t: 'Indicador', w: 0.36 }, { t: 'Meta', w: 0.08, a: 'right' },
    { t: 'Valor anterior', w: 0.09, a: 'right' }, { t: 'Valor', w: 0.09, a: 'right' },
    { t: 'Cumplimiento', w: 0.1, a: 'right' }, { t: 'Variación', w: 0.1, a: 'right' }, { t: 'Estado', w: 0.12 },
  ], c.indicadores.map(i => [
    i.area_codigo, i.nombre, fmt(i.meta), fmt(i.valor_anterior), fmt(i.valor),
    i.porcentaje === null ? '—' : `${fmt(i.porcentaje)}%`,
    { t: i.variacion === null ? '—' : `${fmtD(i.variacion)} pp`, c: colorDelta(i.variacion) },
    { t: i.estado, c: colorPdf(i.estado) },
  ]), L, W);

  titulo('Variables');
  tablaPdf(doc, [
    { t: 'Área', w: 0.06 }, { t: 'Variable', w: 0.24 }, { t: 'Encargado', w: 0.18 },
    { t: 'Valor anterior', w: 0.1, a: 'right' }, { t: 'Valor', w: 0.1, a: 'right' }, { t: 'Cambio', w: 0.1, a: 'right' },
    { t: 'Reporte en el seguimiento', w: 0.22 },
  ], c.variables.map(v => [
    v.area_codigo, v.nombre, v.encargado, fmt(v.valor_anterior, 4), fmt(v.valor, 4),
    { t: fmtD(v.cambio, 4), c: colorDelta(v.cambio) },
    { t: v.estado_solicitud, c: v.reportada ? '#111827' : '#b45309' },
  ]), L, W);

  doc.moveDown(1);
  doc.fontSize(7.5).fillColor('#6b7280').text(
    'Los indicadores se recalculan con los valores de las variables en este seguimiento, usando la fórmula, línea base y meta vigentes. "Sin dato": alguna variable de la fórmula no tenía valor en ese momento.',
    L, doc.y, { width: W });

  doc.end();
  await fin;
  return { plan, periodo: c.periodo, buffer: Buffer.concat(partes) };
}

module.exports = {
  cortesDelPlan, listaSeguimientos, detalleSeguimiento,
  excelSeguimiento, excelEvolucion, pdfSeguimiento, limpiar,
};
