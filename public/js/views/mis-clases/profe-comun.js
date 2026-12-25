// TriviGalaxia — MIS CLASES · piezas comunes de las pantallas del PROFE (docs/CLASES.md §5).
//
//   today(), addDays(día, n), dayText(día), dayLong(día)      días de juego 'AAAA-MM-DD' (Europe/Madrid)
//   ClassEmblem(group, { size })                              insignia con el color y el curso de la clase
//   PctPill(pct, { few })                                     nota con color Y número (nunca solo color)
//   classForm(ctx, group)                                     nombre, curso y color (crear y ajustes)
//   DateField({ value, onChange })                            fecha de entrega con atajos
//   loadPlanets(ctx)                                          id → planeta o paquete de un profe (para dibujarlo)
//   planetArt(planets, tema)                                  su dibujo; `tema`: un id, o un tema del seguimiento con su aspecto
//   failBox(ctx, error, retry)                                estado de error de una carga

import { h, uid, fmtOrdinal } from '/js/core/dom.js';
import { GROUPS, GRADES } from '/shared/constants.js';
import { Button, EmptyState, Segmented, TextField, glyph, toast } from '/js/ui/index.js';
import { avatarEl, icon, planetEl } from '/js/art/index.js';
import { RankBadge } from '/js/ui/rank.js';
import { asPacks } from '/js/views/modos/comun.js';
import { CopyButton } from '/js/views/sala/comun.js';

/* ==================================================================== */
/* Días                                                                  */
/* ==================================================================== */
const MADRID = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' });
const SHORT = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const LONG = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const utc = (day) => new Date(`${day}T00:00:00Z`);

export const today = () => MADRID.format(new Date());
export const addDays = (day, n) => new Date(utc(day).getTime() + n * 86_400_000).toISOString().slice(0, 10);
const dayDiff = (from, to) => Math.round((utc(to) - utc(from)) / 86_400_000);
/** 'AAAA-MM-DD' del instante ISO que manda el servidor. */
export const dayOf = (iso) => MADRID.format(new Date(iso));
/** «vie, 26 dic» → «vie 26 dic». */
const short = (day) => SHORT.format(utc(day)).replace(/[.,]/g, '');
export const dayLong = (day) => LONG.format(utc(day)).replace(',', '');
/** «hoy», «mañana», «ayer» o «vie 26 dic». */
export function dayText(day) {
  const n = dayDiff(today(), day);
  return n === 0 ? 'hoy' : n === 1 ? 'mañana' : n === -1 ? 'ayer' : short(day);
}
/** Última vez que jugó: «Hoy», «Ayer», «Hace 5 días», «12 nov». */
export function lastSeen(day) {
  if (!day) return 'Todavía no';
  const n = dayDiff(day, today());
  if (n <= 0) return 'Hoy';
  if (n === 1) return 'Ayer';
  return n < 30 ? `Hace ${n} días` : short(day).replace(/^\S+ /, '');
}

/* ==================================================================== */
/* Textos y notas                                                        */
/* ==================================================================== */
export const gradeText = (grade) => (grade ? `${fmtOrdinal(grade)} de primaria` : 'Varios cursos');
export const pct = (value) => (value == null ? '–' : `${value} %`);
/** Nombre con el que el profe reconoce al alumno. */
export const nameOf = (student) => student.alias || student.username;
/** Lo que distingue a un planeta para un profe es su asignatura; un paquete propio, su nombre. */
export const topicName = (pack) => pack?.subject || pack?.name || 'Tema';

/** Por debajo de WEAK se propone reforzar; de GOOD en adelante va bien. */
export const WEAK = 60;
export const GOOD = 80;
export const levelOf = (value) => (value == null ? 'none' : value < WEAK ? 'low' : value < GOOD ? 'mid' : 'high');
export const LEVELS = [
  { id: 'low', label: `Para reforzar (menos de ${WEAK} %)`, sample: 45 },
  { id: 'mid', label: `En camino (${WEAK}-${GOOD - 1} %)`, sample: 70 },
  { id: 'high', label: `Dominado (${GOOD} % o más)`, sample: 90 },
];
export const barColor = (value) => ({ low: 'warn', mid: 'info', high: 'ok', none: 'info' })[levelOf(value)];

/** Nota en una pastilla: el color ayuda, pero el número siempre está. `few`: pocas respuestas, orientativo. */
export const PctPill = (value, { few = false, title } = {}) => h('span', { class: ['mcp-pct', `mcp-pct--${few ? 'few' : levelOf(value)}`], title }, pct(value));

/* ==================================================================== */
/* Piezas                                                                */
/* ==================================================================== */
/** Insignia de la clase: su color y su curso (o la pizarra si es de varios cursos). */
export function ClassEmblem(group, { size } = {}) {
  return h('span', { class: ['mcp-emblem', size && `mcp-emblem--${size}`], style: { '--clase': group.color }, aria: { hidden: 'true' } },
    group.grade ? `${group.grade}.º` : icon('clase', { size: null, mono: true }));
}

/** Avatar de un alumno, con su insignia de rango prendida en la esquina si la respuesta trae su `level` (lista de alumnos y ficha). */
export const StudentAvatar = (student) => h('span.mcp-avatar', avatarEl(student.avatar, { size: null }), RankBadge(student.level, { pin: true }));

/** Nombre del alumno: el «nombre en clase» manda y el apodo queda debajo. */
export const StudentName = (student) => h('span.mcp-who',
  h('b.mcp-who__name', nameOf(student)), student.alias ? h('span.mcp-who__user', student.username) : null);

/** Dibujos de los planetas de unos deberes (los tres primeros y «+N»). */
export function PackStack(packs) {
  const shown = packs.slice(0, 3);
  return h('span.mcp-packs', { aria: { hidden: 'true' } },
    shown.map((p) => h('span.mcp-packs__one', planetEl(p, { size: null, animated: false }))),
    packs.length > shown.length ? h('span.mcp-packs__more', `+${packs.length - shown.length}`) : null);
}

export const Note = (iconName, ...content) => h('p.mcp-note', icon(iconName, { size: 20 }), h('span', content));
export const csvButton = (href, o = {}) => Button({ label: 'Descargar CSV', icon: 'descargar', variant: 'secondary', size: 'sm', href, attrs: { download: '' }, dataset: { act: 'csv' }, ...o });

/** Botón de copiar que, si el navegador no deja, enseña el texto para copiarlo a mano. */
export const CopyText = (o) => CopyButton({ ...o, onCopy: (ok, text) => { if (!ok) toast.info(`No se ha podido copiar solo. Es: ${text}`, { id: 'mcp-copiar', duration: 9000 }); } });

/* ==================================================================== */
/* Entrar en la clase                                                    */
/* ==================================================================== */
export const joinAddress = () => `${location.host}/mis-clases/unirse`;
/** La dirección partida por las barras: si no cabe, no se corta por un guion. */
export const joinAddressParts = () => joinAddress().split('/').flatMap((part, i) => [i ? [h('wbr'), '/'] : null, h('span.mcp-nowrap', part)]);
export const joinLink = (code) => `${location.origin}/mis-clases/unirse/${code}`;

/* ==================================================================== */
/* Formularios                                                           */
/* ==================================================================== */
const COLOR_NAMES = ['Azul', 'Verde', 'Naranja', 'Rosa', 'Morado', 'Turquesa', 'Rojo', 'Gris'];

/** Elegir un color de la lista (grupo de radio, con flechas). */
function ColorPicker({ value, onChange }) {
  const name = uid('color');
  return h('div.mcp-colors', { role: 'radiogroup', aria: { label: 'Color de la clase' } }, GROUPS.colors.map((color, i) => h('label.mcp-colors__one', { style: { '--clase': color }, title: COLOR_NAMES[i] },
    h('input', { type: 'radio', name, value: color, checked: color === value, aria: { label: COLOR_NAMES[i] ?? `Color ${i + 1}` }, 'on:change': () => onChange(color) }),
    h('span.mcp-colors__dot', glyph('check')))));
}

export const Field = (label, control, hint) => h('div.mcp-field', h('span.mcp-field__label', label), control, hint ? h('span.mcp-field__hint', hint) : null);

/**
 * Nombre, curso y color de una clase. `group`: datos de partida; `onEnter`: Intro en el nombre; `onChange`: algo ha cambiado.
 * Devuelve { nodes, values(), nameField, check() } — check() marca el nombre si falta.
 */
export function classForm({ group = {}, onEnter, onChange } = {}) {
  const data = { grade: group.grade ?? null, color: group.color ?? GROUPS.colors[0] };
  const changed = () => onChange?.();
  const nameField = TextField({ label: 'Nombre de la clase', placeholder: 'Por ejemplo: 4.º B', value: group.name ?? '', maxLength: GROUPS.nameMax, icon: 'clase', autofocus: !group.id, onInput: changed, onEnter });
  const grade = Segmented({ size: 'sm', fill: true, label: 'Curso', value: data.grade ?? 0, options: [...GRADES.map((g) => ({ value: g, label: fmtOrdinal(g) })), { value: 0, label: 'Varios' }], onChange: (v) => { data.grade = v || null; changed(); } });
  const values = () => ({ name: nameField.value.trim().replace(/\s+/g, ' '), ...data });
  return {
    nameField,
    values,
    nodes: [nameField, Field('Curso de primaria', grade, 'Sirve para proponerte la dificultad de los deberes.'), Field('Color', ColorPicker({ value: data.color, onChange: (c) => { data.color = c; changed(); } }))],
    check() {
      if (values().name.length >= GROUPS.nameMin) return true;
      nameField.setError(`Escribe un nombre de al menos ${GROUPS.nameMin} letras.`); nameField.focus();
      return false;
    },
  };
}

/** Fecha de entrega: calendario y atajos. Métodos: value, setError(). */
export function DateField({ value, onChange }) {
  const now = today();
  const weekday = utc(now).getUTCDay();                          // 0 = domingo ... 5 = viernes
  const shortcuts = [
    { label: 'Mañana', day: addDays(now, 1) },
    { label: 'Viernes', day: addDays(now, ((5 - weekday + 7) % 7) || 7) },
    { label: 'En una semana', day: addDays(now, 7) },
  ];
  const field = TextField({ label: 'Fecha de entrega', type: 'date', value, icon: 'calendario', onChange: (v) => { pick(v); onChange?.(v); } });
  field.classList.add('mcp-date__field');
  field.input.min = now;
  field.input.max = addDays(now, GROUPS.homeworkMaxDays);
  const buttons = shortcuts.map((s) => h('button.mcp-date__quick', { type: 'button', dataset: { day: s.day }, 'on:click': () => { field.value = s.day; pick(s.day); onChange?.(s.day); } }, s.label));
  function pick(day) {
    const hit = shortcuts.findIndex((s) => s.day === day);
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === hit)));
    field.clearState();
    field.setHint(day ? `Hasta el ${dayLong(day)}, incluido.` : 'Elige un día.');
  }
  pick(value);
  const el = h('div.mcp-date', field, h('div.mcp-date__row', { role: 'group', aria: { label: 'Atajos de fecha' } }, buttons));
  Object.defineProperty(el, 'value', { get: () => field.value });
  el.setError = (msg) => { field.setError(msg); field.focus(); };
  return el;
}

/* ==================================================================== */
/* Carga y errores                                                       */
/* ==================================================================== */
/** Todos los planetas del juego y los paquetes de los profes, por id (colores y estilo). Si falla, se pinta uno genérico. */
export async function loadPlanets(ctx) {
  const res = await ctx.api.get('/packs', { signal: ctx.signal }).catch(() => null);
  return new Map([...(res?.packs ?? []), ...asPacks(res?.teacherPacks)].map((p) => [p.id, p]));
}
export function planetArt(planets, topic) {
  const id = topic.packId ?? topic;
  const look = topic.custom ? { id, colors: topic.colors, style: topic.style } : planets.get(id) ?? { id };
  return h('span.mcp-planet', { aria: { hidden: 'true' } }, planetEl(look, { size: null, animated: false }));
}

/** Si la cuenta ha dejado de ser de profe, se recarga la pantalla (saldrá la de alumno). Devuelve true si era eso. */
export async function lostTeacher(ctx, error) {
  if (error?.code !== 'teacher_required') return false;
  await ctx.session.refresh();
  if (ctx.session.me?.isTeacher) return false;
  toast.info('Esta cuenta ya no es de profe. Se activa en la Zona de adultos.', { id: 'mcp-profe', icon: 'adultos' });
  ctx.navigate('/mis-clases', { replace: true, force: true });
  return true;
}

/**
 * Función para salir hacia la clase al terminar (deberes mandados o borrados). Hay que pedirla al crear la vista.
 * Si se venía de la clase se vuelve atrás de verdad: sustituir la pantalla la dejaría dos veces seguidas en el
 * historial y el primer «Atrás» parecería no hacer nada.
 */
export function classExit(ctx, classUrl) {
  const cameFromClass = ctx.direction === 'forward' && ctx.store.get('route')?.path === classUrl;
  return () => {
    ctx.setLeaveGuard(null);
    if (cameFromClass) ctx.back(classUrl); else ctx.navigate(classUrl, { replace: true });
  };
}

/** Estado de error de una carga: «ya no está» (404) o «no se ha podido» con Reintentar. */
export function failBox(ctx, error, retry, { gone = 'Esta clase ya no está', goneText = 'Puede que se haya borrado.' } = {}) {
  lostTeacher(ctx, error);
  if (error.status === 404 || error.code === 'validation') {
    return EmptyState({ guide: 'lumi', kind: 'resultados', title: gone, text: goneText, action: Button({ label: 'Ir a mis clases', icon: 'clase', onClick: () => ctx.navigate('/mis-clases', { replace: true }) }) });
  }
  return EmptyState({
    kind: 'conexion', title: 'No hemos podido cargar esto', text: error.isNetwork ? 'Comprueba la conexión a internet y vuelve a probar.' : ctx.api.messageOf(error),
    action: Button({ label: 'Reintentar', icon: 'recargar', dataset: { act: 'reintentar' }, onClick: retry }),
  });
}

/** Aviso de una acción que ha fallado. */
export async function actionFailed(ctx, error) {
  if (error?.name === 'AbortError' || await lostTeacher(ctx, error)) return;
  toast.error(ctx.api.messageOf(error), { id: 'mcp-error' });
}
