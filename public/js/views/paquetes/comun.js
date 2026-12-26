// TriviGalaxia — piezas comunes de «Mis paquetes» (#/paquetes) y del editor (#/paquetes/:id).
//
//   packArt(pack, { size })            planeta del paquete (colores + textura; el emoji no se pinta)
//   packStatus(pack, limits)           { ready, missing, muted (solo le faltan las de sonido, apagadas), text } → «Listo para jugar» / «Le faltan 3 preguntas»
//   DiffCounts(counts)                 fila de chips con las preguntas por dificultad
//   CountedField / CountedArea         campos con contador contra el límite REAL del servidor
//   cleanLength(texto)                 longitud tal como la cuenta el servidor (sin espacios sobrantes)
//   exportPack(ctx, pack, 'json'|'csv') descarga real del archivo exportado
//   downloadFile(nombre, texto, mime)  · readTextFile(file) · fileSlug(nombre)
//   ScaledGame(...nodos)               miniatura fiel de la pantalla de partida (tarjeta + respuestas reales)
//   countMyPacks(ctx)                  cuántos paquetes tiene esta cuenta (para el alumno que hizo alguno antes de ser cosa de profes)
//   secondsText(2.34)                  '2,3 segundos'
//   KIND_NAMES[t]                      nombre corto de cada tipo de pregunta
//   fieldLabel('o[2]') → 'respuesta 3' · errorText(ctx, e) · isAbort(e)

import { h, uid, animate, plural } from '/js/core/dom.js';
import { planetEl } from '/js/art/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { sfx } from '/js/audio/sfx.js';
import { control } from '/js/core/control.js';
import { DIFFICULTIES } from '/shared/constants.js';

/* ------------------------------------------------------------------ */
/* Aspecto del planeta                                                  */
/* ------------------------------------------------------------------ */

/** Nombres en castellano de las texturas que admite el servidor (`styles` de GET /api/custom-packs). */
export const STYLE_NAMES = {
  spots: 'Manchas', rings: 'Anillos', stripes: 'Rayas', continents: 'Continentes', gas: 'Nubes',
  craters: 'Cráteres', crystals: 'Cristales', lava: 'Lava', ice: 'Hielo',
};

/** Paletas listas para elegir: [color principal, sombra, detalle]. */
export const PALETTES = [
  { id: 'violeta', name: 'Violeta', colors: ['#6C4DF6', '#3A1C71', '#FFD166'] },
  { id: 'oceano', name: 'Océano', colors: ['#4CC9F0', '#4361EE', '#B5E48C'] },
  { id: 'fresa', name: 'Fresa', colors: ['#FF9ECD', '#F0569A', '#FFE66D'] },
  { id: 'bosque', name: 'Bosque', colors: ['#80ED99', '#38A169', '#56CFE1'] },
  { id: 'sol', name: 'Sol', colors: ['#FFD166', '#FF9F1C', '#EF476F'] },
  { id: 'coral', name: 'Coral', colors: ['#FF8FA3', '#E5383B', '#FFF3B0'] },
  { id: 'mandarina', name: 'Mandarina', colors: ['#FFB86B', '#E07A1F', '#7CF5C4'] },
  { id: 'menta', name: 'Menta', colors: ['#7BDFF2', '#3D5A80', '#F7D6E0'] },
  { id: 'uva', name: 'Uva', colors: ['#C77DFF', '#5A189A', '#FFD166'] },
  { id: 'arena', name: 'Arena', colors: ['#E9C46A', '#B5651D', '#2A9D8F'] },
  { id: 'abismo', name: 'Abismo', colors: ['#00B4D8', '#03045E', '#90E0EF'] },
  { id: 'acero', name: 'Acero', colors: ['#ADB5BD', '#495057', '#4CC9F0'] },
];

export const sameColors = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((c, i) => String(c).toUpperCase() === String(b[i]).toUpperCase());

/** Planeta de un paquete propio. La textura sale de su id, así cada paquete tiene siempre el mismo planeta. */
export function packArt(pack, opts = {}) {
  return planetEl({ id: pack.packId ?? `custom:${pack.id ?? pack.seed ?? 'nuevo'}`, colors: pack.colors, style: pack.style }, { animated: false, ...opts });
}

/* ------------------------------------------------------------------ */
/* Estado y contadores de un paquete                                    */
/* ------------------------------------------------------------------ */

export function packStatus(pack, limits) {
  const min = limits?.minQuestionsToPlay ?? 5;
  const n = pack.questionCount ?? 0;
  // Con las preguntas con sonido apagadas en el Panel del profe, esas no cuentan para jugar.
  const missing = Math.max(0, min - n + (control.soundsOn() ? 0 : pack.soundCount ?? 0));
  const ready = missing === 0 && (pack.playable !== false || !!pack.soundCount);
  const muted = !ready && n >= min && missing > 0;
  let text;
  if (ready) text = 'Listo para jugar';
  else if (muted) text = 'Sus preguntas con sonido están apagadas';
  else if (n === 0) text = `Vacío: necesita ${min} preguntas`;
  else text = missing === 1 ? 'Le falta 1 pregunta' : `Le faltan ${missing} preguntas`;
  return { ready, missing, muted, min, text };
}

/** Chip de estado: verde con ✓ si se puede jugar, ámbar con lo que falta si no. */
export function StatusChip(pack, limits) {
  const st = packStatus(pack, limits);
  return h('span', { class: ['pq-status', st.ready ? 'is-ready' : 'is-pending'] }, glyph(st.ready ? 'check' : 'info'), h('span', st.text));
}

/** Preguntas por dificultad: tres chips con puntitos (no dependen solo del color). */
export function DiffCounts(counts = {}, { compact = false } = {}) {
  return h('span.pq-diffs', { role: 'list', aria: { label: 'Preguntas por dificultad' } },
    [1, 2, 3].map((d) => {
      const n = counts[d] ?? 0;
      return h('span', { class: ['pq-diff', `pq-diff--${d}`, { 'is-zero': n === 0 }], role: 'listitem', aria: { label: `${DIFFICULTIES[d].name}: ${n}` } },
        h('span.pq-diff__pips', { aria: { hidden: 'true' } }, [1, 2, 3].map((k) => h('i', { class: k <= d ? 'is-on' : null }))),
        compact ? null : h('span.pq-diff__name', { aria: { hidden: 'true' } }, DIFFICULTIES[d].name),
        h('b', { aria: { hidden: 'true' } }, String(n)));
    }));
}

/* ------------------------------------------------------------------ */
/* Textos y errores                                                     */
/* ------------------------------------------------------------------ */

/** Igual que cleanText() del servidor: sin invisibles, espacios y saltos unidos, sin bordes. */
export const cleanText = (value) => String(value ?? '').normalize('NFC').replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u001F\u007F\s]+/g, ' ').trim();
export const cleanLength = (value) => cleanText(value).length;
export const secondsText = (s) => plural(Number(s.toFixed(1)), 'segundo', 'segundos');

/** Nombre corto de cada tipo de pregunta, para las listas. */
export const KIND_NAMES = { multiple: '4 opciones', truefalse: 'V / F', match: 'Unir', order: 'Ordenar', write: 'Escribir', tap: 'Tocar el mapa', clock: 'Poner el reloj', pay: 'Pagar' };

const FIELD_NAMES = { d: 'dificultad', t: 'tipo', q: 'pregunta', x: 'explicación', o: 'respuestas', a: 'respuesta correcta', name: 'nombre', description: 'descripción', colors: 'colores', style: 'textura', emoji: 'emoji', img: 'imagen', alt: 'texto de la imagen', oi: 'imágenes de las respuestas', snd: 'sonido', say: 'qué se oye',
  l: 'tarjetas de la izquierda', r: 'tarjetas de la derecha', li: 'imágenes de la izquierda', ri: 'imágenes de la derecha', ends: 'rótulos', kind: 'número o palabra', unit: 'unidad', ok: 'otras respuestas',
  map: 'mapa', pin: 'marca de «Estás aquí»', look: 'hacia dónde mira', face: 'tipo de reloj', step: 'minutos de salto', from: 'hora en la que empieza', base: 'hora de salida', shift: 'minutos que pasan',
  purse: 'monedero', pieces: 'número de piezas', same: 'piezas iguales', fewest: 'menos piezas', cost: 'precio', paid: 'lo que se entrega' };
const CARD_NAMES = { o: 'respuesta', l: 'tarjeta de la izquierda', r: 'tarjeta de la derecha', ends: 'rótulo', ok: 'otra respuesta' };
/** Nombre legible del campo de un error del servidor: 'o[2]' → 'respuesta 3'. */
export function fieldLabel(field) {
  if (!field) return '';
  const [, name, image, i] = /^(o|l|r|ends|ok)(i?)\[(\d)\]$/.exec(field) ?? [];
  if (name) return `${image ? 'imagen de la ' : ''}${CARD_NAMES[name]} ${Number(i) + 1}`;
  const [, one] = /^a\[(\d+)\]$/.exec(field) ?? [];
  if (one) return `respuesta correcta ${Number(one) + 1}`;
  return FIELD_NAMES[field] ?? field;
}

let known = null;         // { id, promise }: se pregunta una vez por cuenta y visita
/** Cuántos paquetes propios tiene la cuenta. Nunca falla (0 si no se sabe). */
export function countMyPacks(ctx) {
  const id = ctx.session.me?.id;
  if (known?.id !== id) {
    const promise = ctx.api.get('/custom-packs').then((r) => r.packs.length, () => { known = null; return 0; });
    known = { id, promise };
  }
  return known.promise;
}
export const forgetMyPacks = () => { known = null; };

export const isAbort = (e) => e?.name === 'AbortError';
/** Mensaje para enseñar: el del servidor (siempre apto) o uno amable si no hubo respuesta. */
export const errorText = (ctx, e) => ctx.api.messageOf(e);

/* ------------------------------------------------------------------ */
/* Campos con contador                                                  */
/* ------------------------------------------------------------------ */

function counted(kind, o) {
  const id = uid('pqf'), hintId = `${id}-h`;
  let max = o.max ?? 0;
  const input = kind === 'area'
    ? h('textarea.field__input.pq-field__area', { id, rows: o.rows ?? 2, placeholder: o.placeholder, spellcheck: 'true', autocapitalize: 'sentences', aria: { describedby: hintId, label: o.label ? undefined : o.ariaLabel } })
    : h('input.field__input', { id, type: 'text', placeholder: o.placeholder, autocomplete: 'off', spellcheck: 'true', autocapitalize: 'sentences', enterkeyhint: 'next', aria: { describedby: hintId, label: o.label ? undefined : o.ariaLabel } });
  if (o.autofocus) input.setAttribute('data-autofocus', '');
  if (o.focusKey) input.dataset.focusKey = o.focusKey;
  input.value = o.value ?? '';
  const count = h('span.pq-field__count', { aria: { hidden: 'true' } });
  const hint = h('div.field__hint', { id: hintId, aria: { live: 'polite' } }, o.hint ?? '');
  const box = h('div.field__box', { class: [kind === 'area' ? 'pq-field__box--area' : null] }, o.lead ?? null, input, count, o.affix ?? null);
  const el = h('div.field.pq-field', { class: [o.class, { 'pq-field--nohint': o.hint === false }] },
    o.label ? h('label.field__label', { for: id }, o.label, o.optional ? h('span.pq-field__opt', 'opcional') : null) : null, box, o.hint === false ? null : hint);
  let serverError = false;
  const grow = () => { if (kind !== 'area') return; input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 220)}px`; };
  function paint() {
    const n = cleanLength(input.value);
    count.textContent = max ? `${n} / ${max}` : String(n);
    const over = max > 0 && n > max;
    el.classList.toggle('is-over', over);
    el.classList.toggle('is-near', !over && max > 0 && n >= max * 0.9);
    if (!serverError && o.hint !== false) hint.textContent = over ? `Sobran ${n - max} ${n - max === 1 ? 'letra' : 'letras'}: el máximo son ${max}.` : (o.hint ?? '');
    else if (!serverError && over) hint.textContent = '';
    grow();
  }
  input.addEventListener('input', () => { if (serverError) el.clearState(); paint(); o.onInput?.(input.value); });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();                                   // el servidor une los saltos de línea: Intro pasa al campo siguiente
    if (o.onEnter) o.onEnter(input.value);
  });
  el.setError = (msg, { quiet = false } = {}) => {
    serverError = true;
    el.classList.add('is-error'); input.setAttribute('aria-invalid', 'true');
    if (o.hint !== false) hint.textContent = msg ?? ''; else el.title = msg ?? '';
    if (!quiet) { sfx.play('error'); animate(box, [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 320, fill: 'none' }); }
    return el;
  };
  el.clearState = () => { serverError = false; el.classList.remove('is-error'); input.removeAttribute('aria-invalid'); el.removeAttribute('title'); paint(); return el; };
  el.setHint = (msg) => { o.hint = msg; paint(); return el; };
  el.setMax = (n) => { max = n; paint(); return el; };
  el.focus = (opts) => input.focus(opts);
  el.refresh = paint;
  Object.defineProperty(el, 'value', { get: () => input.value, set: (v) => { input.value = v ?? ''; paint(); } });
  Object.defineProperty(el, 'length', { get: () => cleanLength(input.value) });
  Object.defineProperty(el, 'over', { get: () => max > 0 && cleanLength(input.value) > max });
  el.input = input; el.hintEl = hint;
  paint();
  if (kind === 'area') requestAnimationFrame(grow);
  return el;
}

/**
 * Campo de una línea con contador «12 / 42» (cuenta como el servidor). No corta lo que sobra: lo avisa en rojo.
 * o: { label, value, max, placeholder, hint (false = sin línea de ayuda), optional, lead (nodo a la izquierda), affix, onInput, onEnter, autofocus, ariaLabel, focusKey }
 * Métodos: value, length, over, setError(msg), clearState(), setHint(msg), setMax(n), focus(), refresh(), input
 */
export const CountedField = (o = {}) => counted('line', o);
/** Igual, en varias líneas (crece sola). `rows` = líneas iniciales. */
export const CountedArea = (o = {}) => counted('area', o);

/* ------------------------------------------------------------------ */
/* Archivos                                                             */
/* ------------------------------------------------------------------ */

/** Mismo nombre de archivo que genera el servidor: «Los ríos de mi pueblo» → «los-rios-de-mi-pueblo». */
export const fileSlug = (name) => String(name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'paquete';

/** Descarga un texto como archivo (sin salir de la página). */
export function downloadFile(filename, text, mime = 'text/plain') {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, hidden: true });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Exporta un paquete con GET /api/custom-packs/:id/export y lo descarga con el mismo contenido y nombre que envía el servidor.
 * (Se pide con ctx.api para que los errores, la sesión caducada y la falta de conexión se traten como en el resto de la app.)
 */
export async function exportPack(ctx, pack, format) {
  const data = await ctx.api.get(`/custom-packs/${pack.id}/export`, { query: { format }, signal: ctx.signal });
  if (format === 'csv') {
    const text = typeof data === 'string' ? data : '';
    downloadFile(`${fileSlug(pack.name)}.csv`, text.startsWith('\uFEFF') ? text : `\uFEFF${text}`, 'text/csv');   // con BOM, como lo manda el servidor (Excel)
  } else {
    downloadFile(`${fileSlug(pack.name)}.json`, typeof data === 'string' ? data : JSON.stringify(data, null, 2), 'application/json');
  }
  return data;
}

/** Lee un archivo de texto. Si no es UTF-8 válido (CSV guardado desde Excel antiguo) lo reintenta como Windows-1252. */
export async function readTextFile(file) {
  const buf = await file.arrayBuffer();
  let text = new TextDecoder('utf-8').decode(buf);
  if (text.includes('\uFFFD')) { try { text = new TextDecoder('windows-1252').decode(buf); } catch { /* se queda en UTF-8 */ } }
  return text.replace(/^\uFEFF/, '');
}

export const MAX_FILE_BYTES = 512 * 1024;     // límite del servidor para un archivo enviado tal cual
export const byteLength = (text) => new Blob([text]).size;

/* ------------------------------------------------------------------ */
/* Miniatura de la pantalla de partida                                  */
/* ------------------------------------------------------------------ */

/**
 * Contenedor que enseña piezas reales de partida (QuestionCard, AnswerGrid...) a su tamaño de verdad y las
 * reduce para que quepan: lo que se ve es exactamente lo que verá el jugador, en pequeño. No es interactivo.
 * o: { width = '58rem' (ancho «real» de la columna de juego), label }
 * Métodos: set(...nodos), refresh()
 */
export function ScaledGame(o = {}, ...nodes) {
  const screen = h('div.pq-mini__screen', { style: { '--pq-mini-w': o.width ?? '58rem' } }, nodes);
  screen.inert = true;
  const el = h('div.pq-mini', { class: o.class, role: 'img', aria: { label: o.label ?? 'Vista previa de la pregunta' } }, screen);
  function fit() {
    const w = el.clientWidth, sw = screen.offsetWidth;
    if (!w || !sw) return;
    const s = Math.min(1, w / sw);
    screen.style.transform = s < 1 ? `scale(${s})` : '';
    el.style.height = `${Math.ceil(screen.offsetHeight * s)}px`;
  }
  const ro = new ResizeObserver(fit);
  ro.observe(el); ro.observe(screen);
  el.set = (...kids) => { screen.replaceChildren(...kids.filter(Boolean)); fit(); return el; };
  el.refresh = fit;
  el.screen = screen;
  el.destroy = () => ro.disconnect();
  return el;
}

/** ¿Lleva fotos subidas por el profe? (`foto:` no viaja al exportar; los dibujos del juego, sí) */
export const hasPhoto = (q) => [q.img, ...(q.oi ?? []), ...(q.li ?? []), ...(q.ri ?? [])].some((ref) => String(ref ?? '').startsWith('foto:'));
/** ¿Lleva un sonido grabado o subido por el profe? (`audio:` tampoco viaja; los del juego, sí) */
export const hasRecording = (q) => String(q.snd ?? '').startsWith('audio:');
export const hasImage = (q) => !!(q.img || q.oi || q.li || q.ri);

/** Baraja una copia (Fisher-Yates). */
export function shuffled(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
