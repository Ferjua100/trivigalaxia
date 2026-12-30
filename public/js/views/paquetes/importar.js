// TriviGalaxia — importación masiva de preguntas a un paquete propio (POST /api/custom-packs/:id/import).
//
//   openImportDialog(ctx, { pack, limits, csvColumns, csvExtraColumns, initial: { text, fileName }, onImported(report) })
//
// Tres pasos en un mismo diálogo:
//   1. ORIGEN     pegar texto o elegir un archivo CSV/JSON · formato explicado con ejemplo y plantilla descargable ·
//                 añadir o sustituir
//   2. COMPROBAR  el servidor revisa el archivo SIN guardar nada (dryRun) → previsualización fila a fila con su
//                 informe de errores (los mensajes son los del servidor)
//   3. RESULTADO  cuántas se han importado y qué filas se han quedado fuera (descargables para corregirlas)
//
// El servidor es quien valida: aquí solo se parte el archivo para poder enseñar cada fila junto a su veredicto.

import { h, fmtNumber, fx } from '/js/core/dom.js';
import { Button, LinkButton, Segmented, Switch, openModal, StatTile, toast } from '/js/ui/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { createMascot, icon } from '/js/art/index.js';
import { DIFFICULTIES } from '/shared/constants.js';
import { FORMAT_LIMITS, answerText, isNewFormat, rightAnswer } from '/shared/formats.js';
import { isHands } from '/shared/hands.js';
import { tidyHands } from '/shared/teacher-formats.js';
import { KIND_NAMES, hasImage, downloadFile, readTextFile, fileSlug, fieldLabel, byteLength, MAX_FILE_BYTES, isAbort, errorText } from './comun.js';

/* ------------------------------------------------------------------ */
/* Lectura local (solo para enseñar las filas)                          */
/* ------------------------------------------------------------------ */

const keyOf = (text) => String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

/** Mismo criterio que el servidor: separador más frecuente en la cabecera, comillas dobles, filas vacías fuera. */
export function parseCsv(input) {
  const text = String(input).replace(/^\uFEFF/, '');
  const counts = { ';': 0, ',': 0, '\t': 0 };
  let q = false;
  for (const ch of text) { if (ch === '"') q = !q; else if (!q && (ch === '\n' || ch === '\r')) break; else if (!q && ch in counts) counts[ch]++; }
  const separator = [';', ',', '\t'].reduce((best, s) => (counts[s] > counts[best] ? s : best), ';');
  const rows = [];
  let cells = [], cell = '', quoted = false, wasQuoted = false, rowNumber = 1;
  const endCell = () => { cells.push(wasQuoted ? cell : cell.trim()); cell = ''; wasQuoted = false; };
  const endRow = () => { endCell(); if (cells.some((v) => v !== '')) rows.push({ row: rowNumber, cells }); cells = []; rowNumber++; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch !== '"') cell += ch; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (ch === '"' && !wasQuoted && cell.trim() === '') { quoted = true; wasQuoted = true; cell = ''; }
    else if (ch === separator) endCell();
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; endRow(); }
    else if (!(wasQuoted && (ch === ' ' || ch === '\t'))) cell += ch;
  }
  if (cell !== '' || cells.length) endRow();
  return { separator, rows };
}

const csvCell = (value) => { const t = String(value ?? ''); return /[";,\t\r\n]/.test(t) || t !== t.trim() ? `"${t.replaceAll('"', '""')}"` : t; };

export const detectFormat = (text, fileName = '') => (/\.json$/i.test(fileName) || /^\s*[[{]/.test(text) ? 'json' : 'csv');

const TRUE_WORDS = new Set(['verdadero', 'verdadera', 'v', 'true', 'si', 'cierto']);
const TYPE_WORDS = {
  vf: 'truefalse', vof: 'truefalse', verdaderofalso: 'truefalse', verdaderoofalso: 'truefalse', truefalse: 'truefalse',
  unir: 'match', unirparejas: 'match', parejas: 'match', match: 'match', ordenar: 'order', orden: 'order', order: 'order',
  escribir: 'write', escribirnumero: 'write', escribirpalabra: 'write', write: 'write',
  tocar: 'tap', mapa: 'tap', tocarelmapa: 'tap', tocarmapa: 'tap', tap: 'tap',
  reloj: 'clock', relojes: 'clock', agujas: 'clock', moverlasagujas: 'clock', ponerreloj: 'clock', ponerelreloj: 'clock', clock: 'clock',
  pagar: 'pay', pagarconmonedas: 'pay', monedas: 'pay', dinero: 'pay', cambio: 'pay', darelcambio: 'pay', pay: 'pay',
};
const DIFF_WORDS = { 1: 1, 2: 2, 3: 3, facil: 1, media: 2, medio: 2, dificil: 3 };

/** Lo que hay que tocar, tal como viene en el archivo: «valle-del-ebro» → «Valle del ebro». El nombre de verdad lo pone el servidor al guardar. */
const zonesText = (zones) => zones.map((zone) => String(zone).replaceAll('-', ' ').trim()).map((zone) => zone && zone[0].toUpperCase() + zone.slice(1)).join(' o ');
/** La hora o las monedas que se darían por buenas; si algo no cuadra, lo que haya escrito (el fallo lo explica el servidor). */
function handsText(raw) {
  const { value } = tidyHands(raw);
  return value ? String(answerText({ t: raw.t, ...value }, rightAnswer({ t: raw.t, ...value }))) : String([raw.a ?? raw.base ?? raw.cost ?? ''].flat()[0] ?? '');
}

/** Tocar, poner el reloj y pagar, en un CSV: lo suyo va en columnas con su nombre o, en las de opciones, con el nombre delante («hora: 16:35»). */
const TASK_NEEDS = { tap: 'mapa', clock: 'hora', pay: 'precio' };
const TASK_WORDS = { zonas: 'zona', sitio: 'zona', sitios: 'zona', horas: 'hora', esfera: 'reloj', saltos: 'salto', cantidad: 'precio', cuesta: 'precio', paga: 'entrega' };
const columnOf = (text) => { const key = keyOf(text); return TASK_WORDS[key] ?? key; };
const labelled = (options) => Object.fromEntries(options.flatMap((cell) => { const [, label, value] = /^([\p{L} ]{1,20}):\s*([^]*)$/u.exec(cell) ?? []; return label ? [[columnOf(label), value.trim()]] : []; }));
function taskText(t, own) {
  const several = (text) => String(text ?? '').split('|').map((part) => part.trim()).filter(Boolean);
  if (t === 'tap') return zonesText(several(own.zona || own.correcta));
  const main = own[TASK_NEEDS[t]] || own.correcta;
  if (t === 'clock') return handsText({ t, face: own.reloj, step: own.salto, from: own.empieza, ...(own.pasan ? { base: main, shift: own.pasan } : { a: several(main) }) });
  const form = keyOf(own.forma), [count] = /\d+/.exec(own.forma ?? '') ?? [];
  return handsText({ t, purse: own.monedero, ...(own.entrega ? { cost: main, paid: own.entrega } : { a: main }), fewest: form.includes('menos'), same: form.includes('iguales'), pieces: count });
}

/** La respuesta buena de una pregunta de un JSON; '' si está mal hecha. */
const rightText = (q) => { try {
  if (q.t === 'tap') return zonesText([q.a].flat().filter(Boolean));
  if (isHands(q)) return handsText(q);
  return q.a === undefined && !isNewFormat(q.t) ? '' : String(answerText(q, rightAnswer(q)));
} catch { return ''; } };
/** «gallina=huevos» → «gallina → huevos». Un «=» del texto va escrito «\=» (como en server/services/custom/csv.js). */
const pairText = (cell) => cell.replace(/^((?:\\[^]|[^\\=])*)=/, '$1 → ').replace(/\\([\\=])/g, '$1');
/** La de una fila de unir, ordenar o escribir: lo que ha puesto el profe, tal cual. */
const cellsText = (t, options, answer, unit) => (t === 'write' ? [answer, unit].filter(Boolean).join(' ') : options.filter(Boolean).map((o) => (t === 'match' ? pairText(o) : o)).join(t === 'match' ? ' · ' : ' → '));

/** Filas para la previsualización: [{ row, q, d, kind, answer, image, sound, cells }]. Nunca lanza: lo ilegible lo dirá el servidor. */
export function previewRows(text, format) {
  try {
    if (format === 'json') {
      const file = JSON.parse(text);
      const list = Array.isArray(file) ? file : file?.questions;
      if (!Array.isArray(list)) return { rows: [], header: null };
      return {
        header: null,
        rows: list.map((it, i) => {
          return { row: i + 1, q: String(it?.q ?? ''), d: it?.d, kind: KIND_NAMES[it?.t] ? it.t : 'multiple', answer: rightText(it), image: !!it && hasImage(it), sound: !!it?.snd, soundLost: !!it?.soundLost && !it.snd };
        }),
      };
    }
    const { rows, separator } = parseCsv(text);
    if (!rows.length) return { rows: [], header: null };
    const [header, ...data] = rows;
    const pos = {};
    header.cells.forEach((c, i) => { const k = columnOf(c); if (!(k in pos)) pos[k] = i; });
    const read = (cells, col) => (pos[col] == null ? '' : (cells[pos[col]] ?? '')).replace(/^'(?=[=+\-@])/, '');
    return {
      header: header.cells, separator,
      rows: data.map(({ row, cells }) => {
        const opts = [1, 2, 3, 4, 5].map((n) => read(cells, `opcion${n}`));
        const typeKey = keyOf(read(cells, 'tipo')), own = { ...labelled(opts), ...Object.fromEntries(TASK_COLUMNS.map((c) => [c, read(cells, c)]).filter(([, value]) => value !== '')), correcta: read(cells, 'correcta') };
        const kind = typeKey ? TYPE_WORDS[typeKey] ?? 'multiple' : Object.keys(TASK_NEEDS).find((t) => own[TASK_NEEDS[t]]) ?? (opts.every((x) => x === '') ? 'truefalse' : 'multiple');
        const tf = kind === 'truefalse';
        const corr = read(cells, 'correcta'), ck = keyOf(corr);
        let answer = corr;
        if (TASK_NEEDS[kind]) answer = taskText(kind, own);
        else if (isNewFormat(kind)) answer = cellsText(kind, opts, corr, read(cells, 'unidad'));
        else if (tf) answer = TRUE_WORDS.has(ck) ? 'Verdadero' : ck ? 'Falso' : '';
        else if (/^[1-4]$/.test(ck)) answer = opts[Number(ck) - 1];
        else if (/^[a-d]$/.test(ck)) answer = opts[ck.charCodeAt(0) - 97];
        return { row, q: read(cells, 'pregunta'), d: DIFF_WORDS[keyOf(read(cells, 'dificultad'))], kind, answer, cells };
      }),
    };
  } catch { return { rows: [], header: null }; }
}

const TASK_COLUMNS = ['mapa', 'zona', 'chincheta', 'mira', 'hora', 'reloj', 'salto', 'empieza', 'pasan', 'precio', 'entrega', 'monedero', 'forma'];

/** Columnas de un archivo con preguntas de todos los tipos (de las que admite el servidor, las que hacen falta casi siempre). */
const TEMPLATE_COLUMNS = ['dificultad', 'tipo', 'pregunta', 'opcion1', 'opcion2', 'opcion3', 'opcion4', 'opcion5', 'correcta', 'unidad', 'principio', 'final', 'explicacion'];
const SAMPLE = [
  { dificultad: 1, tipo: 'multiple', pregunta: '¿Cuántas patas tiene una araña?', opcion1: 'Seis', opcion2: 'Ocho', opcion3: 'Diez', opcion4: 'Cuatro', correcta: 2, explicacion: 'Las arañas tienen ocho patas.' },
  { dificultad: 1, tipo: 'vf', pregunta: 'El Sol es una estrella.', correcta: 'verdadero', explicacion: 'Es la estrella más cercana a la Tierra.' },
  { dificultad: 1, tipo: 'unir', pregunta: 'Une cada animal con lo que nos da.', opcion1: 'gallina=huevos', opcion2: 'vaca=leche', opcion3: 'abeja=miel', opcion4: 'oveja=lana', explicacion: 'La oveja nos da la lana de su pelo.' },
  { dificultad: 2, tipo: 'ordenar', pregunta: 'Ordena estos números de menor a mayor.', opcion1: '12', opcion2: '21', opcion3: '35', opcion4: '53', principio: 'el más pequeño', final: 'el más grande', explicacion: 'Primero se miran las decenas.' },
  { dificultad: 2, tipo: 'escribir', pregunta: 'El lado de un cuadrado mide 14 cm. ¿Cuánto mide todo su borde?', correcta: '56', unidad: 'cm', explicacion: 'Son cuatro lados iguales: 4 × 14 = 56.' },
  // Lo de estas va en las opciones con su nombre delante: con una columna para cada cosa, la hoja no se podría leer.
  { dificultad: 1, tipo: 'tocar el mapa', pregunta: 'Toca Aragón.', opcion1: 'mapa: Comunidades y ciudades autónomas', opcion2: 'zona: Aragón', explicacion: 'Aragón está al noreste.' },
  { dificultad: 1, tipo: 'poner el reloj', pregunta: 'Pon el reloj a las cuatro y media.', opcion1: 'hora: 4:30', explicacion: 'La aguja larga va en el 6 y la corta, entre el 4 y el 5.' },
  { dificultad: 2, tipo: 'poner el reloj', pregunta: 'Son las tres y media. Pon la hora que será dentro de 25 minutos.', opcion1: 'hora: 3:30', opcion2: 'pasan: 25', explicacion: '25 minutos después son las cuatro menos cinco.' },
  { dificultad: 1, tipo: 'pagar', pregunta: 'Un cuento cuesta 3,40 €. Paga justo.', opcion1: 'precio: 3,40', explicacion: 'Por ejemplo: 2 € + 1 € + 2 × 20 cént.' },
  { dificultad: 2, tipo: 'pagar', pregunta: 'Cuesta 2,60 € y te dan 5 €. Dale el cambio.', opcion1: 'precio: 2,60', opcion2: 'entrega: 5', explicacion: 'De 2,60 € a 5 € van 2,40 €.' },
];
const csvOf = (cols, rows) => [cols.join(';'), ...rows.map((r) => cols.map((c) => csvCell(r[c] ?? '')).join(';'))];
/** Plantilla CSV lista para rellenar en Excel / LibreOffice (BOM + «;», como exporta el servidor). */
export function csvTemplate(columns = TEMPLATE_COLUMNS) {
  return `\uFEFF${csvOf(TEMPLATE_COLUMNS.filter((c) => columns.includes(c)), SAMPLE).join('\r\n')}\r\n`;
}

export const JSON_EXAMPLE = {
  questions: [
    { d: 1, t: 'multiple', q: '¿Cuántas patas tiene una araña?', o: ['Seis', 'Ocho', 'Diez', 'Cuatro'], a: 1, x: 'Las arañas tienen ocho patas.' },
    { d: 1, t: 'truefalse', q: 'El Sol es una estrella.', a: true, x: 'Es la estrella más cercana a la Tierra.' },
    { d: 1, t: 'match', q: 'Une cada animal con lo que nos da.', l: ['Gallina', 'Vaca', 'Abeja', 'Oveja'], r: ['Huevos', 'Leche', 'Miel', 'Lana'], x: 'La oveja nos da la lana de su pelo.' },
    { d: 2, t: 'order', q: 'Ordena estos números de menor a mayor.', o: ['12', '21', '35', '53'], ends: ['el más pequeño', 'el más grande'], x: 'Primero se miran las decenas.' },
    { d: 2, t: 'write', q: 'El lado de un cuadrado mide 14 cm. ¿Cuánto mide todo su borde?', kind: 'number', unit: 'cm', a: '56', x: 'Son cuatro lados iguales: 4 × 14 = 56.' },
    { d: 1, t: 'tap', q: 'Toca Aragón.', map: 'espana-comunidades', a: ['aragon'], x: 'Aragón está al noreste.' },
    { d: 1, t: 'clock', q: 'Pon el reloj a las cuatro y media.', a: '4:30', x: 'La aguja larga va en el 6 y la corta, entre el 4 y el 5.' },
    { d: 1, t: 'pay', q: 'Un cuento cuesta 3,40 €. Paga justo.', a: '3,40', x: 'Por ejemplo: 2 € + 1 € + 2 × 20 cént.' },
  ],
};

/* ------------------------------------------------------------------ */
/* Piezas del informe                                                   */
/* ------------------------------------------------------------------ */

/** Agrupa los errores del servidor por fila: Map(row → [{ field, message }]). */
export function errorsByRow(errors = []) {
  const map = new Map();
  for (const e of errors) { if (!map.has(e.row)) map.set(e.row, []); map.get(e.row).push(e); }
  return map;
}

/** Las grabaciones no van en los archivos: cuántas preguntas llegan sin la suya. null = ninguna. */
export const soundsLostText = (rows) => (!rows?.length ? null : `${rows.length === 1 ? 'Una pregunta llega' : `${fmtNumber(rows.length)} preguntas llegan`} sin su grabación (n.º ${rows.slice(0, 12).join(', ')}${rows.length > 12 ? '…' : ''}): las grabaciones no van en el archivo. Vuelve a ponérsela${rows.length === 1 ? '' : 's'} o cambia el enunciado.`);

export function ReportList({ rows, errs, format, onlyErrors }) {
  const known = new Set(rows.map((r) => r.row));
  const extra = [...errs.keys()].filter((r) => !known.has(r)).map((row) => ({ row, q: '', kind: null }));   // por si el servidor numera algo que aquí no se ve
  const all = [...rows, ...extra].sort((a, b) => a.row - b.row).filter((r) => !onlyErrors || errs.has(r.row));
  const rowName = format === 'csv' ? 'Fila' : 'N.º';
  if (!all.length) return h('p.pq-imp__none', 'No hay filas que enseñar.');
  return h('ol.pq-imp__rows', { aria: { label: 'Filas del archivo' } }, all.map((r) => {
    const bad = errs.get(r.row);
    return h('li', { class: ['pq-imp__row', bad ? 'is-bad' : 'is-ok'] },
      h('span.pq-imp__num', { title: `${rowName} ${r.row}` }, h('small', rowName), h('b', String(r.row))),
      h('span.pq-imp__mark', { aria: { hidden: 'true' } }, glyph(bad ? 'cross' : 'check')),
      h('div.pq-imp__body',
        h('p.pq-imp__q', r.q || h('em', 'Sin enunciado')),
        bad
          ? h('ul.pq-imp__errs', bad.map((e) => h('li', e.field ? h('b', `${fieldLabel(e.field)}: `) : null, e.message)))
          : h('p.pq-imp__meta', r.d && DIFFICULTIES[r.d] ? `${DIFFICULTIES[r.d].name} · ` : '', KIND_NAMES[r.kind] ?? '', r.image ? ' · Con imagen' : '', r.sound ? ' · Con sonido' : r.soundLost ? h('b', ' · Le falta su grabación') : '', r.answer ? h('span', ' · Correcta: ', h('b', r.answer)) : null)),
      h('span.sr-only', bad ? 'Con errores' : 'Correcta'));
  }));
}

/* ------------------------------------------------------------------ */
/* Diálogo                                                              */
/* ------------------------------------------------------------------ */

export function openImportDialog(ctx, { pack, limits, csvColumns, csvExtraColumns = [], initial = null, onImported }) {
  const state = { text: initial?.text ?? '', fileName: initial?.fileName ?? '', mode: 'append', format: 'csv', report: null, rows: [], header: null, onlyErrors: false };
  const hasQuestions = (pack.questionCount ?? 0) > 0;
  const body = h('div.pq-imp');
  const lumi = createMascot({ size: 96, mood: 'point' });
  let busy = false;

  const modal = openModal({ title: 'Importar preguntas', size: 'xl', align: 'left', class: 'pq-imp-modal', content: body, onClose: () => lumi.destroy() });
  /** Cada paso empieza por arriba: si no, se conserva lo que se había bajado en el anterior y el título y la X quedan fuera. */
  const setBody = (...kids) => { body.replaceChildren(...kids.filter(Boolean)); modal.backdrop.scrollTop = 0; };
  const cancel = () => Button({ label: 'Cancelar', variant: 'ghost', onClick: () => modal.close() });
  /** Al cambiar de paso el foco se queda dentro del diálogo (si no, Escape y Tab dejarían de funcionar). */
  const focusIn = (node) => requestAnimationFrame(() => { try { (node?.isConnected ? node : modal.el).focus({ preventScroll: true }); } catch { /* */ } });

  /* ---------- paso 1: origen ---------- */
  function stepSource(problem = null) {
    modal.setTitle('Importar preguntas');
    const area = h('textarea.pq-imp__area', {
      rows: 7, spellcheck: 'false', attrs: { 'data-autofocus': '' }, aria: { label: 'Texto con las preguntas, en CSV o JSON' },
      placeholder: csvOf(csvColumns ?? [], SAMPLE.slice(0, 1)).join('\n'),
    });
    area.value = state.text;
    const fileInfo = h('span.pq-imp__file', { role: 'status' }, state.fileName ? `Archivo: ${state.fileName}` : '');
    const msg = h('p.pq-imp__problem', { role: 'alert' }); msg.hidden = true;
    const showProblem = (t) => { msg.replaceChildren(icon('info', { size: 20 }), h('span', t)); msg.hidden = false; fx.wiggle(msg); ctx.sfx.play('error'); };
    area.addEventListener('input', () => { state.text = area.value; state.fileName = ''; fileInfo.textContent = ''; msg.hidden = true; });

    const fileInput = h('input.sr-only', { type: 'file', accept: '.csv,.json,.txt,text/csv,application/json,text/plain', tabindex: '-1', aria: { hidden: 'true' } });
    async function loadFile(file) {
      if (!file) return;
      if (file.size > MAX_FILE_BYTES) { showProblem('Ese archivo pesa demasiado (máximo 512 kB). Pártelo en dos y prueba otra vez.'); return; }
      try {
        state.text = await readTextFile(file); state.fileName = file.name;
        area.value = state.text; fileInfo.textContent = `Archivo: ${file.name}`; msg.hidden = true;
        ctx.sfx.play('pop'); fx.bump(drop);
      } catch { showProblem('No hemos podido leer ese archivo. Prueba con otro.'); }
      fileInput.value = '';
    }
    fileInput.addEventListener('change', () => loadFile(fileInput.files?.[0]));
    const pick = Button({ label: 'Elegir archivo', icon: 'subir', variant: 'secondary', onClick: () => fileInput.click() });
    const drop = h('div.pq-imp__drop', pick, fileInput, h('span.pq-imp__drop-text', 'CSV o JSON. También puedes arrastrarlo aquí o pegar el texto abajo.'), fileInfo);
    for (const ev of ['dragenter', 'dragover']) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); });
    for (const ev of ['dragleave', 'drop']) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-over'); });
    drop.addEventListener('drop', (e) => loadFile(e.dataTransfer?.files?.[0]));

    const modeSel = hasQuestions ? Segmented({
      label: 'Qué hacer con las preguntas que ya hay', value: state.mode, fill: true, size: 'sm',
      options: [{ value: 'append', label: 'Añadir a las que hay' }, { value: 'replace', label: 'Sustituir todas' }],
      onChange: (v) => { state.mode = v; warn.hidden = v !== 'replace'; },
    }) : null;
    const warn = h('p.pq-imp__warn', icon('info', { size: 18 }), h('span', `Al importar se borrarán las ${fmtNumber(pack.questionCount)} preguntas que tiene ahora el paquete.`));
    warn.hidden = state.mode !== 'replace';

    const cols = csvColumns ?? [], example = csvOf(cols, SAMPLE.slice(0, 3)).join('\n');
    const wide = window.matchMedia('(min-width: 62rem)').matches;       // en ancho, la explicación va al lado y siempre a la vista
    const help = h('details.pq-imp__help', { open: wide },
      h('summary', icon('ayuda', { size: 20 }), h('span', '¿Cómo tiene que ser el archivo?')),
      h('div.pq-imp__help-body',
        h('p', 'Una hoja de cálculo guardada como ', h('b', 'CSV'), ': la primera fila son los títulos de las columnas y cada fila siguiente es una pregunta.'),
        h('pre.pq-imp__code', { tabindex: '0', aria: { label: 'Ejemplo de archivo CSV' } },
          example),
        h('ul.pq-imp__tips',
          h('li', h('b', 'dificultad'), ': 1, 2 o 3 (o fácil, media, difícil).'),
          h('li', h('b', 'tipo'), ': «multiple» (4 opciones), «vf» (verdadero o falso), «unir», «ordenar», «escribir», «tocar el mapa», «poner el reloj» o «pagar».'),
          h('li', h('b', 'correcta'), ': el número de la opción (1-4), su letra (A-D) o su texto. En «vf»: verdadero o falso.'),
          h('li', h('b', 'unir'), ': cada opción es una pareja, como gallina=huevos (3 o 4).'),
          h('li', h('b', 'ordenar'), ': las opciones, ya en su orden (de 3 a 5). En «principio» y «final» puedes poner dos rótulos.'),
          h('li', h('b', 'escribir'), ': la respuesta va en «correcta»; la «unidad», aparte. En las opciones, lo que también vale.'),
          h('li', h('b', 'tocar el mapa'), ': en las opciones, «mapa: El plano del cole» y «zona: patio», con los nombres que salen en el editor. Si valen varias, «zona: patio | huerto».'),
          h('li', h('b', 'poner el reloj'), ': en una opción, «hora: 16:35». Para contar, añade en otra «pasan: 25» (o «pasan: -25» si es hacia atrás).'),
          h('li', h('b', 'pagar'), ': en una opción, «precio: 3,40». Para dar el cambio, añade «entrega: 5»; para usar las menos posibles, «forma: menos monedas».'),
          h('li', h('b', 'explicacion'), ': opcional. Se enseña después de responder.'),
          h('li', h('b', 'Imágenes'), ': en un CSV no caben. Ponlas después, al abrir cada pregunta. En un JSON descargado del juego van sus dibujos, pero no las fotos.'),
          h('li', `Máximos: ${limits.questionMax} letras la pregunta (${FORMAT_LIMITS.q.match} al unir y ordenar), ${limits.optionMax} cada respuesta, ${FORMAT_LIMITS.card} cada tarjeta de unir, ${FORMAT_LIMITS.item} cada una de ordenar y ${limits.explanationMax} la explicación.`)),
        h('div.pq-imp__downloads',
          Button({ label: 'Descargar plantilla', sub: 'CSV para Excel o Calc', icon: 'descargar', variant: 'info', size: 'sm', onClick: () => { downloadFile('plantilla-trivigalaxia.csv', csvTemplate([...cols, ...csvExtraColumns]), 'text/csv'); toast.success('Plantilla descargada. Rellénala y súbela aquí.', { id: 'pq-plantilla' }); } }),
          LinkButton({ label: 'Ejemplo en JSON', onClick: () => downloadFile('ejemplo-trivigalaxia.json', JSON.stringify(JSON_EXAMPLE, null, 2), 'application/json') }))));

    area.id = 'pq-imp-area';
    setBody(
      h('div.pq-imp__intro', h('div.pq-imp__lumi', lumi.el), h('p', '¿Tienes las preguntas en una hoja de cálculo? Tráelas todas de golpe. Antes de guardar nada te enseño qué filas están bien y cuáles hay que corregir.')),
      h('div.pq-imp__source',
        h('div.pq-imp__col', drop, h('label.pq-imp__label', { for: area.id }, 'O pega aquí el texto'), area, msg, modeSel ? h('div.pq-imp__mode', modeSel, warn) : null),
        help));
    if (problem) showProblem(problem);
    lumi.setMood('point');
    focusIn(window.matchMedia('(hover: hover)').matches ? area : pick);     // en táctil no se abre el teclado sin pedirlo

    modal.setActions([cancel(), Button({
      label: 'Comprobar', icon: 'buscar', sound: 'clickBig',
      onClick: async () => {
        state.text = area.value;
        if (!state.text.trim()) { showProblem('Pega aquí las preguntas o elige un archivo.'); area.focus(); return; }
        if (byteLength(state.text) > MAX_FILE_BYTES) { showProblem('Ese texto pesa demasiado (máximo 512 kB). Pártelo en dos y prueba otra vez.'); return; }
        await check(showProblem);
      },
    })]);
  }

  const send = (opts) => ctx.api.post(`/custom-packs/${pack.id}/import`, state.text, {
    query: { format: state.format, mode: state.mode, onlyValid: opts.onlyValid ? 1 : 0, dryRun: opts.dryRun ? 1 : 0 },
    headers: { 'Content-Type': state.format === 'csv' ? 'text/csv' : 'text/plain' }, timeout: 30000,
  });

  async function check(showProblem) {
    if (busy) return; busy = true;
    state.format = detectFormat(state.text, state.fileName);
    try {
      const report = await send({ dryRun: true });
      const pv = previewRows(state.text, state.format);
      state.report = report; state.rows = pv.rows; state.header = pv.header; state.separator = pv.separator;
      state.onlyErrors = report.invalid > 0 && report.total > 8;
      stepReport();
    } catch (e) {
      if (isAbort(e)) return;
      showProblem(errorText(ctx, e));
    } finally { busy = false; }
  }

  /* ---------- paso 2: informe previo ---------- */
  function stepReport() {
    const r = state.report;
    const errs = errorsByRow(r.errors);
    modal.setTitle('Antes de importar');
    lumi.setMood(r.invalid === 0 ? 'cheer' : r.valid === 0 ? 'sad-soft' : 'think');
    const listHost = h('div.pq-imp__list');
    const paintList = () => listHost.replaceChildren(ReportList({ rows: state.rows, errs, format: state.format, onlyErrors: state.onlyErrors }));
    paintList();
    const summary = r.invalid === 0
      ? `¡Todo en orden! ${r.total === 1 ? 'La pregunta está' : `Las ${fmtNumber(r.total)} preguntas están`} lista${r.total === 1 ? '' : 's'} para importar.`
      : r.valid === 0
        ? 'Ninguna fila se puede importar todavía. Mira qué le pasa a cada una, corrígelas y vuelve a comprobar.'
        : `${r.invalid === 1 ? 'Hay 1 fila' : `Hay ${fmtNumber(r.invalid)} filas`} con errores. Puedes volver y corregirlas, o importar solo las que están bien.`;
    setBody(
      h('div.pq-imp__intro', h('div.pq-imp__lumi', lumi.el), h('p', { role: 'status' }, summary)),
      h('div.pq-imp__tiles',
        StatTile({ icon: 'misiones', value: fmtNumber(r.total), label: r.total === 1 ? 'fila leída' : 'filas leídas', tone: 'info' }),
        StatTile({ icon: 'check', value: fmtNumber(r.valid), label: r.valid === 1 ? 'válida' : 'válidas', tone: 'ok' }),
        StatTile({ icon: 'cruz', value: fmtNumber(r.invalid), label: 'con errores', tone: r.invalid ? 'bad' : 'accent' })),
      state.mode === 'replace' && r.valid > 0 ? h('p.pq-imp__warn', icon('info', { size: 18 }), h('span', `Has elegido «Sustituir todas»: se borrarán las ${fmtNumber(pack.questionCount)} preguntas actuales.`)) : null,
      soundsLostText(r.soundsLost) ? h('p.pq-imp__warn', icon('sonido-off', { size: 18 }), h('span', soundsLostText(r.soundsLost))) : null,
      r.invalid > 0 && r.valid > 0 ? h('div.pq-imp__filter', Switch({ checked: state.onlyErrors, label: 'Ver solo las filas con errores', onChange: (on) => { state.onlyErrors = on; paintList(); } })) : null,
      listHost);

    const back = Button({ label: r.invalid ? 'Volver y corregir' : 'Volver', icon: 'back', variant: 'ghost', onClick: () => stepSource() });
    const actions = [back];
    if (r.valid > 0) {
      actions.push(Button({
        label: r.invalid ? (r.valid === 1 ? 'Importar solo la válida' : `Importar solo las ${fmtNumber(r.valid)} válidas`) : `Importar ${r.valid === 1 ? 'la pregunta' : `las ${fmtNumber(r.valid)} preguntas`}`,
        icon: 'subir', variant: 'primary', sound: 'clickBig', attrs: { 'data-pq': 'importar-ya' },
        onClick: async () => {
          if (busy) return; busy = true;
          try {
            const done = await send({ dryRun: false, onlyValid: r.invalid > 0 });
            state.done = done;
            stepDone(errorsByRow(done.errors));
            onImported?.(done);
          } catch (e) {
            if (isAbort(e)) return;
            if (e.details?.reason === 'import_errors') { state.report = { ...e.details, pack: r.pack }; stepReport(); toast.error(e.message); }   // el archivo ha cambiado de estado entre medias
            else toast.error(errorText(ctx, e));
          } finally { busy = false; }
        },
      }));
    }
    modal.setActions(actions);
    modal.el.querySelector('.modal__body')?.scrollTo?.(0, 0);
    focusIn(actions[actions.length - 1]);
  }

  /* ---------- paso 3: resultado ---------- */
  function stepDone(errs) {
    const d = state.done;
    modal.setTitle(d.imported === 1 ? '¡1 pregunta importada!' : `¡${fmtNumber(d.imported)} preguntas importadas!`);
    lumi.setMood('celebrate');
    ctx.sfx.play('achievement');
    ctx.particles.confetti({ count: 60 });
    const failed = state.rows.filter((row) => errs.has(row.row));
    const kids = [
      h('div.pq-imp__intro', h('div.pq-imp__lumi', lumi.el),
        h('p', { role: 'status' }, `Tu paquete tiene ahora ${fmtNumber(d.pack.questionCount)} ${d.pack.questionCount === 1 ? 'pregunta' : 'preguntas'}. `,
          d.pack.playable ? '¡Ya se puede jugar!' : `Le faltan ${limits.minQuestionsToPlay - d.pack.questionCount} para poder jugarlo.`)),
      h('div.pq-imp__tiles',
        StatTile({ icon: 'check', value: fmtNumber(d.imported), label: d.imported === 1 ? 'importada' : 'importadas', tone: 'ok' }),
        StatTile({ icon: 'cruz', value: fmtNumber(d.invalid), label: 'sin importar', tone: d.invalid ? 'bad' : 'accent' }),
        StatTile({ icon: 'planeta', value: fmtNumber(d.pack.questionCount), label: 'en el paquete', tone: 'info' })),
    ];
    if (d.invalid > 0) {
      kids.push(h('h3.pq-imp__subtitle', d.invalid === 1 ? 'Esta fila se ha quedado fuera' : `Estas ${fmtNumber(d.invalid)} filas se han quedado fuera`),
        h('div.pq-imp__list', ReportList({ rows: state.rows, errs, format: state.format, onlyErrors: true })));
    }
    setBody(...kids);
    const actions = [];
    if (d.invalid > 0 && state.format === 'csv' && state.header && failed.length) {
      actions.push(Button({
        label: 'Descargar las filas con errores', icon: 'descargar', variant: 'ghost',
        onClick: () => {
          const lines = [state.header, ...failed.map((f) => f.cells)].map((cells) => cells.map(csvCell).join(';'));
          downloadFile(`${fileSlug(pack.name)}-por-corregir.csv`, `\uFEFF${lines.join('\r\n')}\r\n`, 'text/csv');
          toast.success('Descargadas. Corrígelas y vuelve a importarlas.', { id: 'pq-corregir' });
        },
      }));
    }
    actions.push(Button({ label: '¡Hecho!', variant: 'primary', attrs: { 'data-autofocus': '' }, onClick: () => modal.close('done') }));
    modal.setActions(actions);
    modal.el.querySelector('.modal__body')?.scrollTo?.(0, 0);
    focusIn(actions[actions.length - 1]);
  }

  stepSource();
  if (initial?.text && initial.autoCheck) {
    const showProblem = (t) => stepSource(t);
    check(showProblem);
  }
  return modal;
}
