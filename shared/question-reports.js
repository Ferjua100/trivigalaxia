// «Esta pregunta está mal» (docs/AVISOS.md): motivos, topes, qué se puede cambiar en cada tipo y textos comunes. Módulo puro: servidor y cliente.
import { DIFFICULTIES } from './constants.js';
import { FORMAT_NAMES } from './formats.js';
import { isHands } from './hands.js';

/** Los tres motivos, en el orden en que salen. `label`, lo que toca el alumno. Quitar uno rompe los avisos guardados: solo se añaden. */
export const REPORT_REASONS = Object.freeze([
  Object.freeze({ id: 'no-entiendo', label: 'No la entiendo' }),
  Object.freeze({ id: 'respuesta-mal', label: 'La respuesta está mal' }),
  Object.freeze({ id: 'otra', label: 'Otra cosa' }),
]);
export const REPORT_REASON_IDS = Object.freeze(REPORT_REASONS.map(({ id }) => id));
export const reasonLabel = (id) => REPORT_REASONS.find((one) => one.id === id)?.label ?? 'Otra cosa';

export const REPORT_LIMITS = Object.freeze({
  perDay: 10,          // avisos nuevos por persona y día de juego. La cuenta de profe no tiene tope
  perMinute: 20,       // peticiones por persona y minuto
  listed: 50,          // preguntas por página en la lista del profe
  people: 40,          // nombres que se enseñan en una pregunta
});

/** Lo que tiene que quedar encendido en un planeta, POR DIFICULTAD y sin contar las de sonido. `tap`, solo en los planetas de mapas; `hands`, solo en Tictac y Hucha. */
export const FIX_FLOORS = Object.freeze({ total: 80, multiple: 30, tap: 25, hands: 12 });

/**
 * ¿Quedarían bastantes? @param {object[]} left las encendidas de ese planeta y esa dificultad, ya sin la que se quiere apagar
 * @param {{ maps?: boolean, hands?: boolean }} pack @returns {null|'total'|'multiple'|'tap'|'hands'} lo que faltaría
 */
export function floorProblem(left, pack) {
  const heard = left.filter((q) => !q.snd), count = (test) => heard.filter(test).length;
  if (heard.length < FIX_FLOORS.total) return 'total';
  if (count((q) => q.t === 'multiple') < FIX_FLOORS.multiple) return 'multiple';
  if (pack?.maps && count((q) => q.t === 'tap') < FIX_FLOORS.tap) return 'tap';
  return pack?.hands && count(isHands) < FIX_FLOORS.hands ? 'hands' : null;
}

// ───────────────────────── qué se puede cambiar ─────────────────────────

const OWN = Object.freeze({ multiple: ['o', 'a'], truefalse: ['a'], match: ['l', 'r'], order: ['o'], write: ['a', 'ok'], tap: ['a'], clock: ['a'], pay: ['a'] });
/** Las columnas de dibujos que se pueden cambiar de sitio con sus tarjetas, nunca por otros. */
const PICTURES = Object.freeze({ match: ['li', 'ri'], order: ['oi'] });

/** Los campos de una pregunta que puede cambiar el profe. El tipo, la dificultad, los dibujos y el sonido, nunca. @param {object} q pregunta interna @returns {string[]} */
export function editableKeys(q) {
  const own = (q.t === 'clock' && q.base !== undefined) || (q.t === 'pay' && q.cost !== undefined) ? [] : OWN[q.t] ?? [];   // ahí la respuesta sale de una cuenta
  return ['q', ...own, ...(PICTURES[q.t] ?? []).filter((key) => q[key]), ...(q.t === 'order' && q.ends ? ['ends'] : []), ...(q.t === 'write' && q.kind === 'number' ? ['unit'] : []), ...(q.img ? ['alt'] : []), 'x'];
}
export const isPictureKey = (key) => ['li', 'ri', 'oi'].includes(key);

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** ¿Son los mismos dibujos, aunque en otro orden? */
export const sameSet = (a, b) => Array.isArray(a) && Array.isArray(b) && same([...a].sort(), [...b].sort());

/** Solo lo que de verdad cambia, y solo de lo que se puede cambiar. null: nada. @param {object} original la publicada @param {object} input lo escrito */
export function changesOf(original, input) {
  const out = Object.fromEntries(editableKeys(original).filter((key) => input[key] !== undefined && !same(input[key] ?? null, original[key] ?? null)).map((key) => [key, input[key]]));
  return Object.keys(out).length ? out : null;
}
/** La publicada con los cambios encima. `null` en `ok` o `unit` los quita. */
export function applyChanges(original, changes) {
  if (!changes) return original;
  const allowed = editableKeys(original), out = { ...original };
  for (const [key, value] of Object.entries(changes)) {
    if (!allowed.includes(key)) continue;
    if (value === null) delete out[key]; else out[key] = value;
  }
  return out;
}

/** Lo que no se puede cambiar de una pregunta, en una frase por cosa. @returns {string[]} */
export function fixedNotes(q) {
  const out = [];
  if (q.img || q.oi || q.li || q.ri) out.push(PICTURES[q.t]?.some((key) => q[key]) ? 'Los dibujos se pueden cambiar de sitio, pero no por otros.' : 'El dibujo no se puede cambiar.');
  if (q.snd) out.push('El sonido no se puede cambiar.');
  if (q.t === 'tap') out.push('El mapa no se puede cambiar.');
  if (q.t === 'clock') out.push(q.base === undefined ? 'El tipo de reloj no se puede cambiar.' : 'La hora sale de una cuenta y no se puede cambiar.');
  if (q.t === 'pay') out.push(q.cost === undefined ? 'Las monedas que se dan no se pueden cambiar.' : 'Lo que cuesta y las monedas que se dan no se pueden cambiar.');
  if (out.length) out.push('Si lo que está mal es eso, apágala.');
  return out;
}

/** El contenido de una pregunta en un texto que no depende del orden de sus campos: de aquí sale la huella (SHA-256 en el servidor). Sin `id` ni `packId`. */
export const contentText = (q) => JSON.stringify(Object.keys(q).filter((key) => key !== 'id' && key !== 'packId' && q[key] !== undefined).sort().map((key) => [key, q[key]]));

// ───────────────────────── textos ─────────────────────────

export const REPORT_TEXTS = Object.freeze({
  button: 'Avisar',
  hint: 'Avisar de que esta pregunta está mal',
  title: '¿Qué le pasa a esta pregunta?',
  thanks: '¡Gracias! Se lo decimos a tu profe.',
  already: 'Ya habías avisado de esta. ¡Gracias!',
  limit: 'Hoy ya has avisado muchas veces. ¡Gracias! Mañana puedes avisar más.',
  off: 'Ahora no se puede avisar desde aquí. Si algo está mal, díselo a tu profe.',
  failed: 'No se ha podido enviar. Prueba otra vez.',
});

/**
 * «Copiar los avisos»: para mandárselo a quien arregla el juego. Sin nombres de nadie.
 * @param {Array<{ id: string, packName: string, t: string, d: number, text: string, options?: string[]|null, answer: string, explanation?: string, reports: { open: number, reasons: Record<string, number> } }>} items
 */
export function reportsText(items) {
  const times = (n) => (n === 1 ? '1 aviso' : `${n} avisos`);
  return items.map((one, i) => [
    `${i + 1}. ${one.id} (${one.packName}, ${FORMAT_NAMES[one.t] ?? one.t}, ${DIFFICULTIES[one.d]?.name ?? one.d})`,
    `   Pregunta: ${one.text}`,
    one.options?.length ? `   Opciones: ${one.options.join(' / ')}` : null,
    `   Respuesta buena: ${one.answer}`,
    one.explanation ? `   Explicación: ${one.explanation}` : null,
    `   ${times(one.reports.open)}: ${REPORT_REASONS.filter(({ id }) => one.reports.reasons[id]).map(({ id, label }) => `${label} (${one.reports.reasons[id]})`).join(', ')}`,
  ].filter(Boolean).join('\n')).join('\n\n');
}
