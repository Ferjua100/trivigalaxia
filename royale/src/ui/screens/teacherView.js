// Zona del profesor › «Mis clases» y «Alumnos» (design/accounts/SPEC.md §3): textos y formatos. Puro (sin DOM ni red).
// Ningún campo vacío escribe «null»: se usa «—».
import { summaryAccuracy, summaryMasteredTables, formatLastSeen, formatPlayTime, SUMMARY_TABLES } from '../../progression/accountSummary.js';

export const CLASS_NAME_MAX = 20;
export const NO_NAME = 'Sin nombre';
export const PIN_VISIBLE_MS = 20000;

export const TEACHER_TEXT = {
  nameMissing: 'Pon un nombre a la clase (por ejemplo «3.º B»).',
  needKeyClasses: 'Para ver y gestionar tus clases en este ordenador, escribe tu clave de profe.',
  createNeedsKey: 'Para crear clases en este ordenador, escribe antes tu clave de profe (bloque «Reglas de seguridad y clave de profe», más arriba).',
  createKeyNotInRules: 'No se pudo crear la clase: la clave de este ordenador no está en las reglas publicadas en Firebase. Copia las reglas y pégalas otra vez, o escribe la clave de tu otro dispositivo de profe.',
  pinGateStudents: 'Antes de ver a tus alumnos, cambia el PIN de la Zona del profesor en este ordenador. Con el PIN inicial, cualquier alumno podría entrar aquí y ver los PIN de sus compañeros.',
  pinGateKey: 'Antes de tener tu clave de profe en este ordenador, cambia el PIN de la Zona del profesor. Con el PIN inicial, cualquier alumno podría entrar aquí, moderar y ver los PIN de sus compañeros.',
  sharedComputer: 'En un ordenador que usan los alumnos, la clave de profe se queda guardada: cuando termines, pulsa «Quitar la clave de este ordenador».',
  needKeyStudents: 'Para ver a tus alumnos en este ordenador, escribe tu clave de profe.',
  keyNotInRules: 'La clave de este dispositivo no está en las reglas publicadas en Firebase: copia las reglas y pégalas otra vez (o escribe la clave de tu otro dispositivo de profe).',
  oldRulesClasses: 'El servidor no deja ver la lista de clases: copia las reglas de arriba y pégalas otra vez.',
  oldRulesStudents: 'El servidor todavía no admite cuentas: copia las reglas (pestaña Online) y pégalas otra vez.',
  noClasses: 'Todavía no hay clases. Créalas en la pestaña Online.',
  noServer: 'Primero configura el servidor de la clase (Firebase) en la pestaña Online.',
  pinUnreadable: 'No se pudo leer el PIN.',
  network: 'No hay conexión.',
  privacy: 'En el servidor se guarda, por cada alumno con cuenta: apodo, avatar, código de clase, PIN del juego (4 cifras, solo lo ves tú) y su progreso del juego. Nada de nombres reales ni correos de verdad: la dirección interna de cada cuenta es apodo@mr-royale.example.com, no existe y nunca se le envía nada. Recuerda a los alumnos que el PIN del juego no debe ser uno que usen en otros sitios.',
};

/** PIN inicial de la Zona del profesor (está en la guía para docentes: no protege nada hasta que se cambia). */
export const DEFAULT_TEACHER_PIN = '';
/** ¿Sigue este dispositivo con el PIN inicial de la Zona del profesor? */
export const isDefaultTeacherPin = (pin) => String(pin || DEFAULT_TEACHER_PIN) === DEFAULT_TEACHER_PIN;
/** PIN nuevo de la Zona del profesor (4 a 6 cifras, escrito dos veces). strict: no vale el inicial. → { ok, reason? } */
export function validNewPin(a, b, { strict = false } = {}) {
  if (!/^\d{4,6}$/.test(a || '')) return { ok: false, reason: 'El PIN debe tener entre 4 y 6 números.' };
  if (a !== b) return { ok: false, reason: 'Los dos PIN no coinciden.' };
  if (strict && isDefaultTeacherPin(a)) return { ok: false, reason: 'Ese es el PIN inicial: elige otro que tus alumnos no conozcan.' };
  return { ok: true };
}

/** Nombre de clase limpio (espacios simples, máx. 20). */
export function cleanClassName(v) { return String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, CLASS_NAME_MAX); }
/** → texto del problema o null. El nombre es obligatorio. */
export function classNameProblem(v) { return cleanClassName(v) ? null : TEACHER_TEXT.nameMissing; }

export const classLabel = (c) => cleanClassName(c?.label) || NO_NAME;
/** «3.º B (ABC234)» */
export const classTitle = (c) => `${classLabel(c)} (${c?.code || '—'})`;
/** «23 alumnos» · «1 alumno» · '' si no se sabe. */
export function studentsCountText(n) {
  if (n == null || !Number.isFinite(Number(n))) return '';
  const k = Math.max(0, Math.floor(Number(n)));
  return k === 1 ? '1 alumno' : `${k} alumnos`;
}
/** Partes de la fila de una clase: [código, nombre, estado, alumnos] (sin vacíos). */
export function classRowParts(c, count = null) {
  return [c?.code || '—', classLabel(c), c?.closed ? 'Cerrada' : 'Abierta', studentsCountText(count)].filter(Boolean);
}
export const classCreatedText = (label) => `Clase «${cleanClassName(label) || NO_NAME}» creada. Escribe el código en la pizarra: los alumnos lo ponen UNA vez, al crear su cuenta.`;
export const deleteClassText = (c) => `Clase ${classTitle(c)}: nadie podrá volver a entrar con este código y su lista de alumnos se borra de tu panel. Los alumnos NO pierden su cuenta ni su progreso: les pedirá un código nuevo. No se puede deshacer.`;
export const newCourseText = (c) => `Clase ${classTitle(c)}: las copas Online de todos los alumnos de esta clase vuelven a 0 la próxima vez que entren. Los premios ya conseguidos, las cuentas y el progreso no se pierden.`;
export const removeStudentText = (nick, c) => `${nick || 'Este alumno'} sale de la lista de ${classLabel(c)}. No pierde su cuenta ni su progreso. Si vuelve a escribir el código, vuelve a entrar; para impedirlo, cierra la clase.`;
export const noStudentsText = (code) => `Todavía no hay alumnos con cuenta en esta clase. Diles que pulsen ☁️ Cuenta › Crear mi cuenta y escriban el código ${code}.`;

/**
 * Lista que se enseña en «Mis clases». Con la lista del servidor (dispositivo de profe) manda el servidor; si no, la local
 * de este dispositivo. → [{ code, label, closed, ... }]
 */
export function classesToShow(server, local) {
  if (Array.isArray(server)) return server;
  return (Array.isArray(local) ? local : []).filter((c) => c && typeof c.code === 'string');
}
/** Lista local actualizada con una clase (creada o cambiada); la más nueva primero, sin repetidos. */
export function upsertLocalClass(local, c) {
  const rest = (Array.isArray(local) ? local : []).filter((x) => x && x.code !== c.code);
  const old = (Array.isArray(local) ? local : []).find((x) => x && x.code === c.code);
  return [{ ...(old || {}), ...c }, ...rest];
}

// ---------------------------------------------------------------- alumnos
export const STUDENT_SORTS = [{ value: 'nick', label: 'Apodo' }, { value: 'tr', label: 'Trofeos' }, { value: 'at', label: 'Última conexión' }];
export function sortStudents(list, by = 'nick') {
  const byNick = (a, b) => String(a.nick || '').localeCompare(String(b.nick || ''), 'es') || (a.uid < b.uid ? -1 : 1);
  const out = [...(list || [])];
  if (by === 'tr') out.sort((a, b) => (Number(b.tr) || 0) - (Number(a.tr) || 0) || byNick(a, b));
  else if (by === 'at') out.sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0) || byNick(a, b));
  else out.sort(byNick);
  return out;
}
export const studentNick = (st) => String(st?.nick || '').trim() || 'Alumno';
export function arenaName(content, ar) {
  const a = content?.arenas?.[Number(ar)];
  return (a && typeof a.name === 'string' && a.name) || '—';
}
export const accuracyText = (st) => { const a = summaryAccuracy(st); return a == null ? '—' : `${a} %`; };
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
/** Fila de la lista: trozos de texto ya formateados (sin vacíos). */
export function studentRowParts(st, content = {}, now = Date.now()) {
  const b = Number(st?.b) || 0;
  return [
    `🏆 ${Number(st?.tr) || 0}`,
    arenaName(content, st?.ar) === '—' ? null : arenaName(content, st?.ar),
    `Nivel ${Number(st?.lv) || 1}`,
    `⚔️ ${b} ${b === 1 ? 'batalla' : 'batallas'}`,
    `✔ ${accuracyText(st)}`,
    `Tablas ⭐ ${summaryMasteredTables(st)}/10`,
    cap(formatLastSeen(st?.at, now)),
  ].filter(Boolean);
}
/** Casillas de la ficha: [[rótulo, valor], …]. */
export function studentTotals(st) {
  return [
    ['Batallas', String(Number(st?.b) || 0)],
    ['Victorias', String(Number(st?.w) || 0)],
    ['Aciertos', String(Number(st?.ok) || 0)],
    ['Fallos', String(Number(st?.ko) || 0)],
    ['Precisión', accuracyText(st)],
    ['Tiempo de juego', formatPlayTime(st?.pt)],
  ];
}
/** Tablas del 1 al 10: { table, practiced, stars, accuracy: '87 %'|'—', seen: '42'|'—' }. */
export function studentTableRows(st) {
  return SUMMARY_TABLES.map((t) => {
    const x = st?.tb?.[t] ?? st?.tb?.[String(t)];
    const seen = Number(x?.n) || 0;
    if (!x || seen <= 0) return { table: t, practiced: false, stars: 0, accuracy: '—', seen: '—' };
    return { table: t, practiced: true, stars: Math.max(0, Math.min(3, Math.floor(Number(x.s) || 0))), accuracy: `${Math.max(0, Math.min(100, Math.round(Number(x.a) || 0)))} %`, seen: String(seen) };
  });
}
export const lastSeenLine = (st, now = Date.now()) => `Última conexión: ${formatLastSeen(st?.at, now)}`;
/** «PIN de Lince 27: 4 8 1 5» o el aviso si no se pudo leer. */
export function pinLine(nick, pin) {
  return typeof pin === 'string' && /^\d{4}$/.test(pin) ? `PIN de ${nick || 'este alumno'}: ${pin.split('').join(' ')}` : TEACHER_TEXT.pinUnreadable;
}

// ---------------------------------------------------------------- puesta en marcha («Comprobar»)
export const SETUP_STEPS = [
  'En la consola de Firebase: Authentication › Método de acceso › «Correo electrónico/contraseña» › Habilitar › Guardar. (El juego no usa correos de verdad ni envía ninguno: es solo la forma de guardar apodo + PIN.)',
  'Copia las reglas de aquí arriba y pégalas otra vez en Realtime Database › Reglas › Publicar.',
  'Pulsa «Comprobar».',
];
/** rules: 'ok'|'rules-outdated'|'network' · provider: 'ok'|'provider-disabled'|'network'|'unknown'|null → { ok, text } */
export function setupCheckText(rules, provider = null) {
  if (rules === 'network' || provider === 'network') return { ok: false, text: TEACHER_TEXT.network };
  const bad = [];
  if (rules === 'rules-outdated') bad.push('✖ Faltan las reglas nuevas: pégalas otra vez.');
  if (provider === 'provider-disabled') bad.push('✖ Falta activar «Correo electrónico/contraseña» en Authentication.');
  if (bad.length) return { ok: false, text: bad.join(' ') };
  if (rules === 'ok' && provider === 'ok') return { ok: true, text: '✔ Las cuentas están listas.' };
  return { ok: false, text: 'No se pudo comprobar. Prueba otra vez dentro de un momento.' };
}
