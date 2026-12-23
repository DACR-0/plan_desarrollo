/**
 * Plantilla Excel para cargar un plan completo.
 *
 * Refleja cómo se guarda el plan en la base de datos:
 *
 *   planes                 ← hoja "Plan"
 *   areas_estrategicas     ← hoja "Areas"                  (código propio)
 *   objetivos_generales    ← hoja "Objetivos_Generales"    (código propio + código del área)
 *   objetivos_especificos  ← hoja "Objetivos_Especificos"  (código propio + código del obj. general)
 *   variables              ← hoja "Variables"              (nombre único + código del área responsable)
 *   indicadores            ← hoja "Indicadores"            (código del obj. específico + fórmula)
 *
 * Los códigos enlazan las filas entre hojas (en la base de datos se convierten
 * en las llaves foráneas area_id, objetivo_general_id, objetivo_especifico_id).
 * Las fórmulas de los indicadores solo pueden usar variables de la hoja Variables.
 */
const ExcelJS = require('exceljs');
const { cargarLibro } = require('./leerExcel');
const db = require('../config/db');
const { evaluateFormula, calculateCompliance, validateFormula } = require('./formulaEngine');

const MAX_FILAS = 500;          // filas preparadas con listas desplegables
const MAX_ERRORES = 200;

const TIPOS = { desarrollo: 'Desarrollo', accion: 'Acción' };
const PERIODOS = ['anual', 'semestral', 'trimestral'];
const RE_VARIABLE = /^[A-Za-z_][A-Za-z0-9_]*$/;

// ── Definición de hojas (orden de columnas = orden en el archivo) ─────────────
const HOJAS = {
  areas: {
    nombre: 'Areas',
    color: 'FF1E40AF',
    columnas: [
      { key: 'codigo',      titulo: 'Código *',      ancho: 14, max: 30,  req: true,  nota: 'Código único del área. Ej: AE1. Se usa para enlazar los objetivos generales.' },
      { key: 'nombre',      titulo: 'Nombre *',      ancho: 50, max: 500, req: true },
      { key: 'descripcion', titulo: 'Descripción',   ancho: 60 },
      { key: 'orden',       titulo: 'Orden',         ancho: 10, num: true, entero: true, nota: 'Posición en la que se muestra. Si se deja vacío se usa el orden de las filas.' },
    ],
  },
  ogs: {
    nombre: 'Objetivos_Generales',
    color: 'FF6D28D9',
    columnas: [
      { key: 'area',        titulo: 'Código área *', ancho: 16, req: true, ref: 'Areas', nota: 'Código del área (hoja Areas) a la que pertenece el objetivo.' },
      { key: 'codigo',      titulo: 'Código *',      ancho: 16, max: 40,  req: true, nota: 'Código único del objetivo general. Ej: AE1-OG1' },
      { key: 'nombre',      titulo: 'Nombre *',      ancho: 55, max: 500, req: true },
      { key: 'descripcion', titulo: 'Descripción',   ancho: 55 },
      { key: 'orden',       titulo: 'Orden',         ancho: 10, num: true, entero: true },
    ],
  },
  oes: {
    nombre: 'Objetivos_Especificos',
    color: 'FFC2410C',
    columnas: [
      { key: 'og',          titulo: 'Código obj. general *', ancho: 20, req: true, ref: 'Objetivos_Generales', refCol: 'B', nota: 'Código del objetivo general (hoja Objetivos_Generales).' },
      { key: 'codigo',      titulo: 'Código *',      ancho: 20, max: 50,  req: true, nota: 'Código único del objetivo específico. Ej: AE1-OG1-OE1' },
      { key: 'nombre',      titulo: 'Nombre *',      ancho: 55, max: 500, req: true },
      { key: 'descripcion', titulo: 'Descripción',   ancho: 50 },
      { key: 'orden',       titulo: 'Orden',         ancho: 10, num: true, entero: true },
    ],
  },
  variables: {
    nombre: 'Variables',
    color: 'FF047857',
    columnas: [
      { key: 'nombre',      titulo: 'Nombre (en fórmula) *', ancho: 28, max: 100, req: true, nota: 'Sin espacios ni tildes: letras, números y guion bajo; no puede empezar con número. Ej: Total_Matriculados' },
      { key: 'descripcion', titulo: 'Descripción',   ancho: 50 },
      { key: 'valor',       titulo: 'Valor actual',  ancho: 14, num: true, nota: 'Valor inicial. Si se deja vacío se usa 0.' },
      { key: 'unidad',      titulo: 'Unidad',        ancho: 16, max: 100 },
      { key: 'area',        titulo: 'Código área responsable', ancho: 24, ref: 'Areas', nota: 'Área cuyo encargado reportará los cambios de la variable. Opcional.' },
    ],
  },
  indicadores: {
    nombre: 'Indicadores',
    color: 'FF374151',
    columnas: [
      { key: 'oe',          titulo: 'Código obj. específico *', ancho: 22, req: true, ref: 'Objetivos_Especificos', refCol: 'B', nota: 'Código del objetivo específico (hoja Objetivos_Especificos).' },
      { key: 'nombre',      titulo: 'Nombre *',      ancho: 45, max: 500, req: true },
      { key: 'formula',     titulo: 'Fórmula *',     ancho: 45, req: true, nota: 'Usa los nombres de la hoja Variables. Ej: (Graduados / Total_Matriculados) * 100' },
      { key: 'linea_base',  titulo: 'Línea base',    ancho: 12, num: true },
      { key: 'valor_meta',  titulo: 'Valor meta *',  ancho: 12, num: true, req: true },
      { key: 'unidad',      titulo: 'Unidad de medida', ancho: 16, max: 100 },
      { key: 'periodo',     titulo: 'Período de cálculo', ancho: 18, lista: PERIODOS, nota: 'anual, semestral o trimestral. Si se deja vacío: anual.' },
      { key: 'descripcion', titulo: 'Descripción',   ancho: 45 },
    ],
  },
};

const CAMPOS_PLAN = [
  { key: 'nombre',      titulo: 'Nombre del plan *',  nota: 'Ej: Plan de Acción 2027' },
  { key: 'tipo',        titulo: 'Tipo de plan *',     nota: 'Desarrollo (4 años, seguimiento semestral) o Acción (1 año)' },
  { key: 'anio_inicio', titulo: 'Año de inicio *' },
  { key: 'anio_fin',    titulo: 'Año de fin *',       nota: 'Para un Plan de Acción normalmente es el mismo año de inicio' },
  { key: 'descripcion', titulo: 'Descripción' },
];

// ── Ejemplo (se usa al descargar "plantilla con ejemplo") ─────────────────────
const EJEMPLO = {
  plan: { nombre: 'Plan de Acción 2027', tipo: 'accion', anio_inicio: 2027, anio_fin: 2027, descripcion: 'Ejemplo: borre estos datos y escriba los del plan real.' },
  areas: [
    { codigo: 'AE1', nombre: 'Docencia', descripcion: 'Calidad académica', orden: 1 },
    { codigo: 'AE2', nombre: 'Investigación', descripcion: '', orden: 2 },
  ],
  ogs: [
    { area: 'AE1', codigo: 'AE1-OG1', nombre: 'Fortalecer la calidad de los programas', orden: 1 },
    { area: 'AE2', codigo: 'AE2-OG1', nombre: 'Aumentar la producción científica', orden: 1 },
  ],
  oes: [
    { og: 'AE1-OG1', codigo: 'AE1-OG1-OE1', nombre: 'Mejorar la graduación oportuna', orden: 1 },
    { og: 'AE2-OG1', codigo: 'AE2-OG1-OE1', nombre: 'Incrementar publicaciones indexadas', orden: 1 },
  ],
  variables: [
    { nombre: 'Graduados_Oportunos', descripcion: 'Graduados en el tiempo previsto', valor: 520, unidad: 'estudiantes', area: 'AE1' },
    { nombre: 'Total_Matriculados',  descripcion: 'Total de estudiantes matriculados', valor: 800, unidad: 'estudiantes', area: 'AE1' },
    { nombre: 'Pub_Scopus', descripcion: 'Publicaciones en Scopus', valor: 25, unidad: 'publicaciones', area: 'AE2' },
    { nombre: 'Pub_WoS',    descripcion: 'Publicaciones en WoS',    valor: 14, unidad: 'publicaciones', area: 'AE2' },
  ],
  indicadores: [
    { oe: 'AE1-OG1-OE1', nombre: 'Tasa de graduación oportuna', formula: '(Graduados_Oportunos / Total_Matriculados) * 100', linea_base: 58, valor_meta: 85, unidad: '%', periodo: 'semestral' },
    { oe: 'AE2-OG1-OE1', nombre: 'Publicaciones indexadas', formula: 'Pub_Scopus + Pub_WoS', linea_base: 20, valor_meta: 50, unidad: 'publicaciones', periodo: 'anual' },
  ],
};

// ─────────────────────────────────────────────────────────────────────────────
// Generación
// ─────────────────────────────────────────────────────────────────────────────
const estiloEncabezado = (cell, color, requerido) => {
  cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: requerido ? color : 'FF6B7280' } };
  cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  cell.border = { bottom: { style: 'thin', color: { argb: 'FF000000' } } };
};

const letra = n => String.fromCharCode(64 + n); // 1 → A (hojas de menos de 26 columnas)

const hojaInstrucciones = wb => {
  const ws = wb.addWorksheet('Instrucciones', { properties: { tabColor: { argb: 'FF1E3A8A' } } });
  ws.getColumn(1).width = 110;
  const lineas = [
    ['PLANTILLA DE CARGA DE PLAN – SIGEPU', { bold: true, size: 14, color: { argb: 'FF1E3A8A' } }],
    [''],
    ['Cómo llenarla', { bold: true }],
    ['1. Hoja "Plan": nombre, tipo (Desarrollo o Acción), años y descripción del plan.'],
    ['2. Hoja "Areas": una fila por área estratégica, con un código único (Ej: AE1).'],
    ['3. Hoja "Objetivos_Generales": cada objetivo indica el código del área a la que pertenece.'],
    ['4. Hoja "Objetivos_Especificos": cada objetivo indica el código de su objetivo general.'],
    ['5. Hoja "Variables": datos que alimentan las fórmulas. El nombre no lleva espacios ni tildes (Ej: Total_Matriculados).'],
    ['   Opcional: código del área responsable, cuyo encargado reportará los cambios de la variable.'],
    ['6. Hoja "Indicadores": cada indicador indica el código de su objetivo específico, su fórmula y su valor meta.'],
    ['   La fórmula solo puede usar variables de la hoja Variables. Operadores: + - * / ^ ( ). Ej: (Graduados / Total) * 100'],
    [''],
    ['Reglas', { bold: true }],
    ['• Las columnas con * son obligatorias (encabezado de color). Las grises son opcionales.'],
    ['• Los códigos deben ser únicos dentro de su hoja. Las columnas de código de otras hojas tienen lista desplegable.'],
    ['• No cambie los nombres de las hojas ni el orden de las columnas. Las filas vacías se ignoran.'],
    ['• El valor actual de cada indicador se calcula automáticamente con su fórmula al importar.'],
    ['• Al importar se crea un plan NUEVO (no vigente). Revíselo y luego márquelo como vigente en la página Planes.'],
    ['• Antes de importar, use "Validar" para ver los errores fila por fila sin guardar nada.'],
  ];
  lineas.forEach(([t, font]) => {
    const row = ws.addRow([t]);
    if (font) row.getCell(1).font = font;
    row.getCell(1).alignment = { wrapText: true, vertical: 'top' };
  });
};

const hojaPlan = (wb, plan) => {
  const ws = wb.addWorksheet('Plan', { properties: { tabColor: { argb: 'FF1E3A8A' } } });
  ws.columns = [{ width: 24 }, { width: 70 }, { width: 60 }];
  const h = ws.addRow(['Campo', 'Valor', 'Ayuda']);
  [1, 2, 3].forEach(c => estiloEncabezado(h.getCell(c), 'FF1E3A8A', true));
  CAMPOS_PLAN.forEach(campo => {
    let v = plan?.[campo.key] ?? '';
    if (campo.key === 'tipo' && v) v = TIPOS[v] || v;
    const row = ws.addRow([campo.titulo, v, campo.nota || '']);
    row.getCell(1).font = { bold: true };
    row.getCell(3).font = { italic: true, color: { argb: 'FF6B7280' } };
    row.getCell(2).alignment = { wrapText: true };
  });
  ws.getCell('B3').dataValidation = {
    type: 'list', allowBlank: false, formulae: ['"Desarrollo,Acción"'],
    showErrorMessage: true, errorTitle: 'Tipo de plan', error: 'Elija Desarrollo o Acción',
  };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
};

const hojaDatos = (wb, def, filas = []) => {
  const ws = wb.addWorksheet(def.nombre, { properties: { tabColor: { argb: def.color } } });
  ws.columns = def.columnas.map(c => ({ width: c.ancho }));
  const h = ws.addRow(def.columnas.map(c => c.titulo));
  h.height = 30;
  def.columnas.forEach((c, i) => {
    const cell = h.getCell(i + 1);
    estiloEncabezado(cell, def.color, c.req);
    if (c.nota) cell.note = c.nota;
  });
  filas.forEach(f => ws.addRow(def.columnas.map(c => f[c.key] ?? null)));

  // Listas desplegables (referencias a códigos de otras hojas y valores fijos)
  def.columnas.forEach((c, i) => {
    let validacion = null;
    if (c.ref) {
      const col = c.refCol || 'A';
      validacion = {
        type: 'list', allowBlank: !c.req,
        formulae: [`'${c.ref}'!$${col}$2:$${col}$${MAX_FILAS + 1}`],
        showErrorMessage: false,
      };
    } else if (c.lista) {
      validacion = { type: 'list', allowBlank: true, formulae: [`"${c.lista.join(',')}"`], showErrorMessage: true };
    } else if (c.num) {
      validacion = {
        type: 'decimal', operator: 'between', allowBlank: true, formulae: [-1e12, 1e12],
        showErrorMessage: true, errorTitle: c.titulo, error: 'Debe ser un número',
      };
    }
    if (!validacion) return;
    // Un solo rango por columna (asignarla celda por celda genera rangos superpuestos que Excel rechaza)
    const col = letra(i + 1);
    ws.dataValidations.add(`${col}2:${col}${MAX_FILAS + 1}`, validacion);
  });

  ws.views = [{ state: 'frozen', ySplit: 1 }];
  ws.autoFilter = { from: 'A1', to: `${letra(def.columnas.length)}1` };
};

/**
 * Genera el libro de la plantilla. datos = null → vacía; datos = EJEMPLO u otro
 * plan con la misma forma → prellenada.
 */
const generarPlantilla = async (datos = null) => {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'SIGEPU';
  wb.created = new Date();
  hojaInstrucciones(wb);
  hojaPlan(wb, datos?.plan);
  hojaDatos(wb, HOJAS.areas,       datos?.areas);
  hojaDatos(wb, HOJAS.ogs,         datos?.ogs);
  hojaDatos(wb, HOJAS.oes,         datos?.oes);
  hojaDatos(wb, HOJAS.variables,   datos?.variables);
  hojaDatos(wb, HOJAS.indicadores, datos?.indicadores);
  return wb.xlsx.writeBuffer();
};

/** Lee un plan existente de la base de datos con la forma de la plantilla (para copiarlo) */
const datosDePlan = async planId => {
  const [[plan]] = await db.query('SELECT * FROM planes WHERE id = ?', [planId]);
  if (!plan) return null;

  const [areas] = await db.query(
    'SELECT id, codigo, nombre, descripcion, orden FROM areas_estrategicas WHERE plan_id = ? AND activo = TRUE ORDER BY orden, id',
    [planId]
  );
  const [ogs] = await db.query(
    `SELECT og.id, og.codigo, og.nombre, og.descripcion, og.orden, og.area_id
     FROM objetivos_generales og JOIN areas_estrategicas ae ON ae.id = og.area_id
     WHERE ae.plan_id = ? AND og.activo = TRUE AND ae.activo = TRUE ORDER BY ae.orden, og.orden, og.id`,
    [planId]
  );
  const [oes] = await db.query(
    `SELECT oe.id, oe.codigo, oe.nombre, oe.descripcion, oe.orden, oe.objetivo_general_id
     FROM objetivos_especificos oe
     JOIN objetivos_generales og ON og.id = oe.objetivo_general_id
     JOIN areas_estrategicas  ae ON ae.id = og.area_id
     WHERE ae.plan_id = ? AND oe.activo = TRUE AND og.activo = TRUE AND ae.activo = TRUE
     ORDER BY ae.orden, og.orden, oe.orden, oe.id`,
    [planId]
  );
  const [vars] = await db.query(
    'SELECT nombre, descripcion, valor_actual, unidad, area_id FROM variables WHERE plan_id = ? AND activo = TRUE ORDER BY nombre',
    [planId]
  );
  const [inds] = await db.query(
    `SELECT i.* FROM indicadores i
     JOIN objetivos_especificos oe ON oe.id = i.objetivo_especifico_id
     JOIN objetivos_generales   og ON og.id = oe.objetivo_general_id
     JOIN areas_estrategicas    ae ON ae.id = og.area_id
     WHERE ae.plan_id = ? AND i.activo = TRUE AND oe.activo = TRUE ORDER BY ae.orden, og.orden, oe.orden, i.id`,
    [planId]
  );

  // Los elementos sin código reciben uno generado para poder enlazarse
  const codArea = new Map(areas.map((a, i) => [a.id, a.codigo || `AREA${i + 1}`]));
  const codOg   = new Map(ogs.map((o, i) => [o.id, o.codigo || `OG${i + 1}`]));
  const codOe   = new Map(oes.map((o, i) => [o.id, o.codigo || `OE${i + 1}`]));
  const num = v => (v === null || v === undefined ? null : Number(v));

  return {
    plan: { nombre: plan.nombre, tipo: plan.tipo, anio_inicio: plan.anio_inicio, anio_fin: plan.anio_fin, descripcion: plan.descripcion },
    areas: areas.map(a => ({ codigo: codArea.get(a.id), nombre: a.nombre, descripcion: a.descripcion, orden: a.orden })),
    ogs: ogs.map(o => ({ area: codArea.get(o.area_id), codigo: codOg.get(o.id), nombre: o.nombre, descripcion: o.descripcion, orden: o.orden })),
    oes: oes.map(o => ({ og: codOg.get(o.objetivo_general_id), codigo: codOe.get(o.id), nombre: o.nombre, descripcion: o.descripcion, orden: o.orden })),
    variables: vars.map(v => ({ nombre: v.nombre, descripcion: v.descripcion, valor: num(v.valor_actual), unidad: v.unidad, area: v.area_id ? codArea.get(v.area_id) : null })),
    indicadores: inds.map(i => ({
      oe: codOe.get(i.objetivo_especifico_id), nombre: i.nombre, formula: i.formula,
      linea_base: num(i.linea_base), valor_meta: num(i.valor_meta), unidad: i.unidad_medida,
      periodo: i.periodo_calculo, descripcion: i.descripcion,
    })),
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// Lectura y validación
// ─────────────────────────────────────────────────────────────────────────────
/** Texto de una celda, sea cual sea su tipo (texto enriquecido, fórmula, hipervínculo…) */
const texto = v => {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map(t => t.text).join('').trim();
    if ('result' in v) return texto(v.result);
    if ('text' in v) return texto(v.text);
    if ('error' in v) return '';
    return '';
  }
  return String(v).trim();
};

/** Número de una celda; acepta coma decimal. Devuelve null si está vacía y NaN si no es número */
const numero = v => {
  if (v && typeof v === 'object' && 'result' in v) v = v.result;
  if (typeof v === 'number') return v;
  const t = texto(v);
  if (t === '') return null;
  const limpio = t.replace(/\s/g, '').replace(/%$/, '');
  const normal = /^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(limpio)        // 1.234,5
    ? limpio.replace(/\./g, '').replace(',', '.')
    : limpio.replace(',', '.');
  const n = Number(normal);
  return Number.isFinite(n) ? n : NaN;
};

const normalizarTipo = t => {
  const s = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^plan de\s+/, '').trim();
  if (s === 'desarrollo') return 'desarrollo';
  if (s === 'accion') return 'accion';
  return null;
};

/**
 * Lee el archivo y valida todo. No toca la base de datos (salvo para avisos).
 * @returns {{ datos, errores: {hoja, fila, mensaje}[], avisos: string[], resumen }}
 */
const leerPlantilla = async buffer => {
  let wb;
  try {
    wb = await cargarLibro(buffer);
  } catch (err) {
    return { errores: [{ hoja: '', fila: null, mensaje: err.message }], avisos: [], datos: null };
  }

  const errores = [];
  const avisos  = [];
  const error = (hoja, fila, mensaje) => { if (errores.length < MAX_ERRORES) errores.push({ hoja, fila, mensaje }); };

  // Hojas obligatorias
  const faltantes = ['Plan', ...Object.values(HOJAS).map(h => h.nombre)].filter(n => !wb.getWorksheet(n));
  if (faltantes.length)
    return {
      errores: [{ hoja: '', fila: null, mensaje: `Faltan hojas de la plantilla: ${faltantes.join(', ')}. Descargue la plantilla oficial y no cambie los nombres de las hojas.` }],
      avisos, datos: null,
    };

  // ── Plan ────────────────────────────────────────────────────
  const wsPlan = wb.getWorksheet('Plan');
  const valorPlan = i => wsPlan.getRow(i + 2).getCell(2).value; // fila 2.. en el orden de CAMPOS_PLAN
  const plan = {
    nombre:      texto(valorPlan(0)),
    tipo:        normalizarTipo(texto(valorPlan(1))),
    anio_inicio: numero(valorPlan(2)),
    anio_fin:    numero(valorPlan(3)),
    descripcion: texto(valorPlan(4)) || null,
  };
  if (!plan.nombre) error('Plan', 2, 'El nombre del plan es obligatorio');
  else if (plan.nombre.length > 500) error('Plan', 2, 'El nombre del plan admite máximo 500 caracteres');
  if (!plan.tipo) error('Plan', 3, 'El tipo de plan debe ser "Desarrollo" o "Acción"');
  const anioValido = a => Number.isInteger(a) && a >= 2000 && a <= 2100;
  if (!anioValido(plan.anio_inicio)) error('Plan', 4, 'Año de inicio no válido (entre 2000 y 2100)');
  if (!anioValido(plan.anio_fin))    error('Plan', 5, 'Año de fin no válido (entre 2000 y 2100)');
  if (anioValido(plan.anio_inicio) && anioValido(plan.anio_fin) && plan.anio_fin < plan.anio_inicio)
    error('Plan', 5, 'El año de fin no puede ser anterior al año de inicio');

  // ── Lectura genérica de hojas de datos ─────────────────────
  const leerHoja = def => {
    const ws = wb.getWorksheet(def.nombre);
    const filas = [];
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      if (n === 1) return; // encabezado
      const crudo = def.columnas.map((_, i) => row.getCell(i + 1).value);
      if (crudo.every(v => texto(v) === '')) return; // fila vacía
      const fila = { _fila: n };
      def.columnas.forEach((c, i) => {
        const v = crudo[i];
        if (c.num) {
          const x = numero(v);
          if (Number.isNaN(x)) { error(def.nombre, n, `"${c.titulo.replace(' *', '')}" debe ser un número (se encontró "${texto(v)}")`); fila[c.key] = null; }
          else if (x !== null && c.entero && !Number.isInteger(x)) { error(def.nombre, n, `"${c.titulo.replace(' *', '')}" debe ser un número entero`); fila[c.key] = null; }
          else fila[c.key] = x;
        } else {
          fila[c.key] = texto(v);
        }
        const vacio = fila[c.key] === null || fila[c.key] === '';
        if (c.req && vacio && !(c.num && Number.isNaN(numero(v))))
          error(def.nombre, n, `"${c.titulo.replace(' *', '')}" es obligatorio`);
        if (c.max && typeof fila[c.key] === 'string' && fila[c.key].length > c.max)
          error(def.nombre, n, `"${c.titulo.replace(' *', '')}" admite máximo ${c.max} caracteres`);
      });
      filas.push(fila);
    });
    return filas;
  };

  /** Indexa por código y detecta duplicados (sin distinguir mayúsculas) */
  const indexar = (filas, hoja, campo = 'codigo') => {
    const mapa = new Map();
    filas.forEach(f => {
      const k = (f[campo] || '').toUpperCase();
      if (!k) return;
      if (mapa.has(k)) error(hoja, f._fila, `El código "${f[campo]}" está repetido (también en la fila ${mapa.get(k)._fila})`);
      else mapa.set(k, f);
    });
    return mapa;
  };
  const buscar = (mapa, codigo) => mapa.get((codigo || '').toUpperCase());

  const areas = leerHoja(HOJAS.areas);
  const ogs   = leerHoja(HOJAS.ogs);
  const oes   = leerHoja(HOJAS.oes);
  const vars  = leerHoja(HOJAS.variables);
  const inds  = leerHoja(HOJAS.indicadores);

  if (!areas.length) error('Areas', null, 'Debe registrar al menos un área estratégica');

  const mapAreas = indexar(areas, 'Areas');
  const mapOgs   = indexar(ogs, 'Objetivos_Generales');
  const mapOes   = indexar(oes, 'Objetivos_Especificos');

  ogs.forEach(o => { if (o.area && !buscar(mapAreas, o.area)) error('Objetivos_Generales', o._fila, `El área "${o.area}" no existe en la hoja Areas`); });
  oes.forEach(o => { if (o.og && !buscar(mapOgs, o.og)) error('Objetivos_Especificos', o._fila, `El objetivo general "${o.og}" no existe en la hoja Objetivos_Generales`); });

  // Variables: nombre válido para fórmulas y único (la BD no distingue mayúsculas)
  const mapVars = new Map();
  vars.forEach(v => {
    if (v.nombre && !RE_VARIABLE.test(v.nombre))
      error('Variables', v._fila, `Nombre "${v.nombre}" no válido: use solo letras sin tildes, números y guion bajo, sin espacios, y que no empiece con número`);
    const k = (v.nombre || '').toUpperCase();
    if (k) {
      if (mapVars.has(k)) error('Variables', v._fila, `La variable "${v.nombre}" está repetida (también en la fila ${mapVars.get(k)._fila})`);
      else mapVars.set(k, v);
    }
    if (v.area && !buscar(mapAreas, v.area)) error('Variables', v._fila, `El área responsable "${v.area}" no existe en la hoja Areas`);
    if (!v.area) v._sinArea = true;
  });
  const nombresVars = vars.map(v => v.nombre).filter(Boolean);

  // Indicadores
  const usadas = new Set();
  inds.forEach(i => {
    if (i.oe && !buscar(mapOes, i.oe)) error('Indicadores', i._fila, `El objetivo específico "${i.oe}" no existe en la hoja Objetivos_Especificos`);
    if (i.formula) {
      const r = validateFormula(i.formula, nombresVars);
      if (!r.valid) {
        const sim = /Undefined symbol (\S+)/.exec(r.error || '');
        error('Indicadores', i._fila, sim
          ? `La fórmula usa "${sim[1]}", que no está en la hoja Variables`
          : `Fórmula no válida: ${r.error}`);
      }
      nombresVars.forEach(n => { if (new RegExp(`\\b${n}\\b`).test(i.formula)) usadas.add(n); });
    }
    const p = (i.periodo || '').toLowerCase();
    if (p && !PERIODOS.includes(p)) error('Indicadores', i._fila, 'El período de cálculo debe ser anual, semestral o trimestral');
    i.periodo = p || 'anual';
  });

  // ── Avisos (no impiden importar) ───────────────────────────
  const sinOg = areas.filter(a => !ogs.some(o => (o.area || '').toUpperCase() === (a.codigo || '').toUpperCase()));
  if (sinOg.length) avisos.push(`${sinOg.length} área(s) sin objetivos generales: ${sinOg.map(a => a.codigo).join(', ')}`);
  const sinInd = oes.filter(o => !inds.some(i => (i.oe || '').toUpperCase() === (o.codigo || '').toUpperCase()));
  if (sinInd.length) avisos.push(`${sinInd.length} objetivo(s) específico(s) sin indicadores: ${sinInd.slice(0, 15).map(o => o.codigo).join(', ')}${sinInd.length > 15 ? '…' : ''}`);
  const sinArea = vars.filter(v => v._sinArea);
  if (sinArea.length) avisos.push(`${sinArea.length} variable(s) sin área responsable: los encargados no podrán reportar sus cambios`);
  const noUsadas = vars.filter(v => v.nombre && !usadas.has(v.nombre));
  if (noUsadas.length) avisos.push(`${noUsadas.length} variable(s) no se usan en ninguna fórmula: ${noUsadas.slice(0, 15).map(v => v.nombre).join(', ')}${noUsadas.length > 15 ? '…' : ''}`);
  if (plan.nombre) {
    const [dup] = await db.query('SELECT id FROM planes WHERE nombre = ? AND activo = TRUE', [plan.nombre]);
    if (dup.length) avisos.push(`Ya existe un plan llamado "${plan.nombre}". Se creará otro plan con el mismo nombre.`);
  }

  return {
    datos: { plan, areas, ogs, oes, variables: vars, indicadores: inds },
    errores,
    avisos,
    resumen: {
      plan: plan.nombre, tipo: plan.tipo, anio_inicio: plan.anio_inicio, anio_fin: plan.anio_fin,
      areas: areas.length, objetivos_generales: ogs.length, objetivos_especificos: oes.length,
      variables: vars.length, indicadores: inds.length,
    },
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// Importación (todo o nada, en una transacción)
// ─────────────────────────────────────────────────────────────────────────────
const importarPlan = async (datos, usuarioId) => {
  const conn = await db.getConnection();
  const k = c => (c || '').toUpperCase();
  try {
    await conn.beginTransaction();
    const { plan } = datos;

    const [rp] = await conn.query(
      'INSERT INTO planes (nombre, descripcion, tipo, anio_inicio, anio_fin, vigente, created_by) VALUES (?,?,?,?,?,FALSE,?)',
      [plan.nombre, plan.descripcion, plan.tipo, plan.anio_inicio, plan.anio_fin, usuarioId]
    );
    const planId = rp.insertId;

    const idArea = new Map();
    for (const [i, a] of datos.areas.entries()) {
      const [r] = await conn.query(
        'INSERT INTO areas_estrategicas (plan_id, codigo, nombre, descripcion, orden) VALUES (?,?,?,?,?)',
        [planId, a.codigo, a.nombre, a.descripcion || null, a.orden ?? i + 1]
      );
      idArea.set(k(a.codigo), r.insertId);
    }

    const idOg = new Map();
    for (const [i, o] of datos.ogs.entries()) {
      const [r] = await conn.query(
        'INSERT INTO objetivos_generales (area_id, codigo, nombre, descripcion, orden) VALUES (?,?,?,?,?)',
        [idArea.get(k(o.area)), o.codigo, o.nombre, o.descripcion || null, o.orden ?? i + 1]
      );
      idOg.set(k(o.codigo), r.insertId);
    }

    const idOe = new Map();
    for (const [i, o] of datos.oes.entries()) {
      const [r] = await conn.query(
        'INSERT INTO objetivos_especificos (objetivo_general_id, codigo, nombre, descripcion, orden) VALUES (?,?,?,?,?)',
        [idOg.get(k(o.og)), o.codigo, o.nombre, o.descripcion || null, o.orden ?? i + 1]
      );
      idOe.set(k(o.codigo), r.insertId);
    }

    const scope = {};
    for (const v of datos.variables) {
      const valor = v.valor ?? 0;
      const [rv] = await conn.query(
        'INSERT INTO variables (plan_id, area_id, nombre, descripcion, valor_actual, unidad) VALUES (?,?,?,?,?,?)',
        [planId, v.area ? idArea.get(k(v.area)) : null, v.nombre, v.descripcion || null, valor, v.unidad || null]
      );
      await conn.query(
        'INSERT INTO variable_historico (variable_id, valor, periodo, usuario_id, observacion) VALUES (?,?,?,?,?)',
        [rv.insertId, valor, 'Carga inicial', usuarioId ?? null, 'Valor inicial (carga desde Excel)']
      );
      scope[v.nombre] = valor;
    }

    // Indicadores con su valor calculado a partir de las variables
    for (const ind of datos.indicadores) {
      let valor = 0;
      try { valor = evaluateFormula(ind.formula, scope); } catch { /* fórmula ya validada; división por cero → 0 */ }
      const pct = calculateCompliance(valor, ind.valor_meta, ind.linea_base ?? 0);
      const [r] = await conn.query(
        `INSERT INTO indicadores
           (objetivo_especifico_id, nombre, descripcion, formula, unidad_medida, linea_base, valor_meta,
            valor_actual, porcentaje_cumplimiento, periodo_calculo)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [idOe.get(k(ind.oe)), ind.nombre, ind.descripcion || null, ind.formula, ind.unidad || null,
         ind.linea_base ?? 0, ind.valor_meta, valor, pct, ind.periodo]
      );
      await conn.query(
        `INSERT INTO indicador_historico (indicador_id, valor_calculado, porcentaje_cumplimiento, periodo, snapshot_variables)
         VALUES (?,?,?,?,?)`,
        [r.insertId, valor, pct, 'Carga inicial', JSON.stringify(scope)]
      );
    }

    await conn.commit();
    return planId;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

module.exports = { generarPlantilla, datosDePlan, leerPlantilla, importarPlan, EJEMPLO, texto };
