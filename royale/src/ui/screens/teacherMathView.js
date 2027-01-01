// Zona del profesor › 🧮 Operaciones (design/math_class/SPEC.md §6 y §7): textos, etiquetas, resúmenes de fila y filas de
// estadísticas por operación. PURO (sin DOM ni red): lo usan teacherMath.js, teacher.js, teacherStudents.js y las pruebas.
import {
  OP_KEYS, OP_NAMES, KEY_TYPE, CONTEXTS, CONTEXT_BITS, BATTLE_MASK, isLong, maskNums, maskList,
  MENTAL_LIST, CMB_FORMS, WP_TEMPLATES, DENOMINATORS, enabledKeys, joinNames,
} from '../../math/classMath.js';

export const OP_ICON = { mul: '✖️', add: '➕', sub: '➖', div: '➗', men: '🧠', cmb: '🔗', fra: '🍕', dec: '💶', wp: '📖' };
export const CONTEXT_CHIP = {
  deploy: '⚔️ Al sacar cartas', ability: '✨ Poderes', boss: '👹 Jefes', chest: '🎁 Cofres', challenge: '⏱️ Retos',
  training: '🏋️ Entrenamiento', mission: '📜 Misiones', daily: '📅 Reto diario',
};
const CONTEXT_SHORT = { deploy: 'cartas', ability: 'poderes', boss: 'jefes', chest: 'cofres', challenge: 'retos', training: 'entrenamiento', mission: 'misiones', daily: 'reto diario' };
export const LEVEL_LABEL = { free: 'Como la general', easy: 'Fácil', normal: 'Normal', hard: 'Difícil' };
export const WEIGHT_LABEL = { 1: 'Poco', 2: 'Normal', 3: 'Mucho' };
export const MENTAL_LABEL = { double: 'Dobles', half: 'Mitades', times10: '× 10', times100: '× 100', plus9: '+ 9', minus9: '− 9' };
export const CMB_LABEL = { mulAdd: 'a × b + c', mulSub: 'a × b − c', parenMul: '(a + b) × c' };
export const WP_LABEL = { boxes: 'Cofres', dragons: 'Dragones', rows: 'Filas', share: 'Repartir', groups: 'Grupos', potions: 'Pociones', goblins: 'Duendes' };
export const CARRY_LABEL = { 0: 'Da igual', 1: 'Sin llevar', 2: 'Llevando' };
export const TIME_CHOICES = [0, 10, 15, 20, 30, 45, 60];

export const MATH_TEXT = {
  title: '🧮 Operaciones',
  whichClass: '¿Qué clase?',
  device: 'Este ordenador (sin clase)',
  deviceStatus: '💻 Estos ajustes se guardan solo en este ordenador y valen para quien juegue aquí sin clase.',
  deviceInClass: (code) => `ℹ️ Este ordenador está en la clase ${code}: mandan los ajustes de la clase.`,
  noOnline: 'Para guardar ajustes por clase, activa Online en la pestaña 🌐 Online.',
  needKey: 'Con tu clave de profe verás aquí todas tus clases.',
  loadingClasses: 'Cargando tus clases…',
  loadingClass: 'Cargando los ajustes de la clase…',
  classStatus: (name) => `☁️ Ajustes de la clase ${name}. Se guardan en el servidor: los verás igual desde cualquier ordenador con tu clave de profe y se aplican a los alumnos de esta clase.`,
  classNoDoc: 'Esta clase aún usa los ajustes del juego. Cambia lo que quieras y pulsa Guardar.',
  offline: (name) => `📡 Sin conexión: no se pueden cargar los ajustes de ${name}.`,
  rulesOutdated: '⚠️ El servidor todavía no conoce los ajustes por clase. Copia las reglas en la pestaña 🌐 Online y pégalas en la consola de Firebase (Realtime Database › Reglas › Publicar). Mientras tanto, los alumnos usan los ajustes de su ordenador.',
  readOnly: '🔒 Solo el ordenador que creó esta clase o uno con tu clave de profe puede cambiar sus ajustes.',
  pinGate: 'Antes de cambiar los ajustes de tus clases, cambia el PIN de la Zona del profesor en este ordenador. Con el PIN inicial, cualquier alumno podría entrar aquí y cambiar las operaciones de toda la clase.',
  forAll: (cls) => (cls ? 'Para toda la clase' : 'Para todos en este ordenador'),
  battleEmpty: '⚠️ En la batalla no hay ninguna operación activa: saldrán multiplicaciones.',
  noneOn: 'Activa al menos una operación.',
  mulOff: 'Desactivada: no sale en batallas, cofres ni retos mezclados. Touchdown y la práctica de tablas siguen usando multiplicaciones.',
  longLock: '🔒 Solo fuera de la batalla: tardan más en resolverse.',
  longForced: '⚠️ También en la batalla',
  battleAskTitle: '⚔️ ¿También en la batalla?',
  battleAskText: 'Estas preguntas tardan más en resolverse. En la batalla el reloj sigue corriendo (en Online el rival no espera). Te recomendamos dejarlas para cofres, retos, entrenamiento y misiones.',
  shortTime: 'Poco tiempo para leer el enunciado.',
  unsaved: '● Cambios sin guardar',
  saved: '✔ Todo guardado',
  saveClass: '💾 Guardar para la clase',
  saveDevice: '💾 Guardar en este ordenador',
  saving: 'Guardando…',
  savedClass: (name) => `✅ Guardado. Los alumnos de ${name} lo recibirán al abrir el juego.`,
  savedDevice: '✅ Guardado en este ordenador.',
  updatedRemote: '🔄 Actualizado desde otro ordenador',
  remoteBand: 'Otro ordenador ha guardado cambios en esta clase.',
  conflict: 'Otro ordenador ha guardado cambios en esta clase mientras editabas. ¿Guardar los tuyos encima?',
  resetAsk: '¿Volver a los valores del juego? (Solo multiplicaciones, tablas según la dificultad.) No se guarda hasta que pulses Guardar.',
  removeAsk: (name) => `Los alumnos de ${name} volverán a usar los ajustes de su ordenador. ¿Seguro?`,
  removed: 'Ajustes de clase quitados',
  previewTitle: '👀 Así serán las preguntas',
  previewNone: 'Activa al menos una operación para ver ejemplos.',
  noOtherClasses: 'No tienes más clases.',
  unsavedSwitch: (name) => `Tienes cambios sin guardar en ${name}. ¿Guardarlos antes de cambiar?`,
  unsavedLeave: 'Tienes cambios sin guardar en 🧮 Operaciones. ¿Guardarlos?',
};

/** «1–10», «2, 3 y 5», «1–6 y 10». */
export function numbersText(list = []) {
  const ns = [...new Set(list)].sort((a, b) => a - b);
  const parts = [];
  for (let i = 0; i < ns.length;) {
    let j = i; while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++;
    if (j - i >= 2) parts.push(`${ns[i]}–${ns[j]}`); else for (let k = i; k <= j; k++) parts.push(String(ns[k]));
    i = j + 1;
  }
  return joinNames(parts);
}
const cifras = (n) => (n === 1 ? '1 cifra' : `${n} cifras`);
const carryText = (c) => (c === 1 ? ', sin llevar' : c === 2 ? ', llevando' : '');

/** Una línea con los números de una operación (§6.1): «Tablas 2, 3 y 5 hasta ×10», «2 cifras × 1 cifra, sin llevar»… */
export function numbersSummary(key, e) {
  const p = e?.p;
  if (!p) return 'Como el nivel de dificultad';
  switch (key) {
    case 'mul':
      if (p.b === 2) return `${p.a === 1 ? `Tablas ${numbersText(maskNums(p.t))}` : cifras(p.a)} × 2 cifras`;
      if (p.a >= 2) return `${cifras(p.a)} × 1 cifra${carryText(p.c)}`;
      return `Tablas ${numbersText(maskNums(p.t))} hasta ×${p.f}`;
    case 'add': return `${cifras(p.a)} + ${cifras(p.b)}${carryText(p.c)}${p.max ? `, resultado hasta ${p.max}` : ''}`;
    case 'sub': return `${cifras(p.a)} − ${cifras(Math.min(p.b, p.a))}${carryText(p.c)}`;
    case 'div': return p.k ? `Dividendo de ${p.k} cifras, exactas` : `Entre ${numbersText(maskNums(p.t, [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]))}, resultado hasta ${p.q}`;
    case 'men': return `${joinNames(maskList(p.k, MENTAL_LIST).map((k) => MENTAL_LABEL[k]))}, números hasta ${p.max}`;
    case 'cmb': return `${joinNames(maskList(p.f, CMB_FORMS).map((k) => CMB_LABEL[k]))}, tablas ${numbersText(maskNums(p.t))}`;
    case 'fra': return `Denominadores ${numbersText(maskNums(p.d, DENOMINATORS))}${p.u ? ', numerador 1' : ''}`;
    case 'dec': return `${p.n === 2 ? 'Centésimas' : 'Décimas'}, hasta ${p.max}, ${p.s ? 'sumas y restas' : 'solo sumas'}`;
    case 'wp': return `${joinNames(maskList(p.k, WP_TEMPLATES).map((k) => WP_LABEL[k]))}, tablas ${numbersText(maskNums(p.t))}`;
    default: return '';
  }
}

/** Contextos en los que de verdad sale (sin los de batalla si es larga y no tiene «también en la batalla»). */
export function effectiveMask(key, e) {
  let m = Number(e?.in) || 0;
  if (isLong(key, e?.p || null) && !e?.fb) m &= ~BATTLE_MASK;
  return m;
}
export function whereText(key, e) {
  const m = effectiveMask(key, e);
  if (m === 255) return 'todo';
  if (!m) return 'ningún sitio';
  if ((m & BATTLE_MASK) === 0 && m === (255 & ~BATTLE_MASK)) return 'fuera de la batalla';
  return CONTEXTS.filter((c) => m & CONTEXT_BITS[c]).map((c) => CONTEXT_SHORT[c]).join(', ');
}
/** Resumen de la fila: «Tablas 1–10 · Sale: normal · En: todo» (o «Desactivada»). */
export function rowSummary(key, e) {
  if (!e?.on) return key === 'mul' ? MATH_TEXT.mulOff : 'Desactivada';
  return `${numbersSummary(key, e)} · Sale: ${(WEIGHT_LABEL[e.w] || 'Normal').toLowerCase()} · En: ${whereText(key, e)}`;
}

/** ¿Hay alguna operación activa que salga en la batalla? (si no, saldrán multiplicaciones) */
export function battleHasOps(doc) {
  return enabledKeys(doc).some((k) => effectiveMask(k, doc.ops[k]) & BATTLE_MASK);
}

/** Validación antes de guardar. → { ok, reason } */
export function validateForSave(doc) {
  if (!doc?.ops || !enabledKeys(doc).length) return { ok: false, reason: MATH_TEXT.noneOn };
  return { ok: true, reason: null };
}

/** «3.º B — K7M2QP (cerrada)». */
export function classOptionLabel(c) {
  const name = String(c?.label || '').trim();
  return `${name ? `${name} — ` : ''}${c?.code || ''}${c?.closed ? ' (cerrada)' : ''}`;
}
/** Nombre corto de una clase para los textos: «3.º B» o el código. */
export const className = (c) => String(c?.label || '').trim() || String(c?.code || 'la clase');

const two = (n) => String(n).padStart(2, '0');
/** «Guardado por última vez: hoy a las 10:42 (desde otro ordenador).» ('' sin fecha). */
export function savedLine(at, by, myUid, now = Date.now()) {
  if (!(Number(at) > 0)) return '';
  const d = new Date(Number(at)); const n = new Date(now);
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const y = new Date(now - 86400000);
  const day = sameDay(d, n) ? 'hoy' : sameDay(d, y) ? 'ayer' : `el ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
  const from = by && myUid ? (by === myUid ? ' (desde este ordenador)' : ' (desde otro ordenador)') : '';
  return `Guardado por última vez: ${day} a las ${two(d.getHours())}:${two(d.getMinutes())}${from}.`;
}

/** Resultado de «Copiar ajustes a otra clase». results = [{ code, ok }], classes = [{ code, label }] */
export function copyResultText(results = [], classes = []) {
  const name = (code) => className(classes.find((c) => c.code === code) || { code });
  const ok = results.filter((r) => r.ok).map((r) => name(r.code));
  const ko = results.filter((r) => !r.ok).map((r) => name(r.code));
  const parts = [];
  if (ok.length) parts.push(`Copiado a ${joinNames(ok)}.`);
  if (ko.length) parts.push(`No se pudo copiar a ${joinNames(ko)} (revisa la conexión).`);
  return parts.join(' ') || 'No has elegido ninguna clase.';
}

// ---------------------------------------------------------------------------------------------------- estadísticas
const pct = (x) => `${Math.round((x || 0) * 100)} %`;
const secs = (ms) => `${((ms || 0) / 1000).toFixed(1).replace('.', ',')} s`;
/** Filas «Por operación» del 📊 Estadísticas de este dispositivo (computeStats().byType): solo tipos con datos. */
export function opStatsRows(byType = {}) {
  return OP_KEYS.map((k) => ({ key: k, e: byType[KEY_TYPE[k]] })).filter((r) => r.e?.seen > 0)
    .map(({ key, e }) => ({ key, label: `${OP_ICON[key]} ${OP_NAMES[key]}`, seen: String(e.seen), correct: String(e.correct || 0), accuracy: pct(e.accuracy), avgMs: secs(e.avgMs) }));
}
/** Filas «Operaciones» de la ficha de un alumno (students/$code/$uid/op): solo tipos con respuestas. */
export function studentOpRows(st) {
  const op = st?.op && typeof st.op === 'object' ? st.op : {};
  return OP_KEYS.filter((k) => Number(op[k]?.n) > 0).map((k) => ({
    key: k, label: `${OP_ICON[k]} ${OP_NAMES[k]}`, accuracy: `${Math.max(0, Math.min(100, Math.round(Number(op[k].a) || 0)))} %`, seen: String(Math.floor(Number(op[k].n))),
  }));
}
export const NO_STUDENT_OPS = 'Todavía no ha respondido operaciones.';
export const NO_OP_STATS = 'Todavía no hay respuestas registradas.';
