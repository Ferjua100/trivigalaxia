// TriviGalaxia — MIS CLASES · piezas comunes del ALUMNO (las usan su pantalla, el inicio y los resultados).
//
//   cachedMine(ctx), loadMine(ctx)     lo último de GET /api/groups/mine (se recuerda para volver sin parpadeo)
//   forgetMine()                       tras entrar o salir de una clase
//   dueInfo(deberes)                   { text, tone: 'late'|'soon'|'calm' } con la fecha en lenguaje de niño
//   halfDone(deberes), leftOf(deberes) ¿a medias? y cuántas preguntas faltan
//   playHomework(ctx, id, desde)       empezar, seguir o repetir unos deberes
//   PlanetStack(packs)                 hasta tres planetas montados y «+N»

import { h, listText } from '/js/core/dom.js';
import { planetEl } from '/js/art/index.js';
import { startGame } from '/js/core/launch.js';

/* ---------- datos ---------- */
let saved = null;     // { uid, data }
export const cachedMine = (ctx) => (saved && saved.uid === ctx.session.me?.id ? saved.data : null);
export const forgetMine = () => { saved = null; };
export async function loadMine(ctx) {
  const uid = ctx.session.me?.id;
  const data = await ctx.api.get('/groups/mine', { signal: ctx.signal });
  saved = { uid, data };
  return data;
}

/* ---------- fechas (el día de juego es el de Madrid, como en el servidor) ---------- */
const MADRID = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' });
const WEEKDAY = new Intl.DateTimeFormat('es-ES', { weekday: 'long', timeZone: 'UTC' });
const LONG = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const utc = (day) => new Date(`${day}T00:00:00Z`);

/** Fecha de entrega como la diría un niño: «Para mañana», «Para el viernes», «Para el lunes 12 de enero». */
export function dueInfo(hw) {
  const days = Math.round((utc(hw.dueDay) - utc(MADRID.format(new Date()))) / 86_400_000);
  if (hw.overdue || days < 0) return { text: 'Se pasó la fecha, ¡aún puedes hacerlos!', short: '¡Aún puedes!', tone: 'late' };
  if (days === 0) return { text: 'Para hoy', short: 'Para hoy', tone: 'soon' };
  if (days === 1) return { text: 'Para mañana', short: 'Para mañana', tone: 'soon' };
  const text = `Para el ${days < 7 ? WEEKDAY.format(utc(hw.dueDay)) : LONG.format(utc(hw.dueDay)).replace(',', '')}`;
  return { text, short: text, tone: 'calm' };
}

/* ---------- estado de unos deberes ---------- */
/** ¿Hay un intento empezado y sin terminar? (también al repetir unos ya hechos) */
export const halfDone = (hw) => hw.status === 'started' || (hw.status === 'done' && hw.answered < hw.total);
export const leftOf = (hw) => Math.max(0, (hw.total ?? hw.questionCount) - (hw.answered ?? 0));
export const leftText = (hw) => { const n = leftOf(hw); return n === 1 ? 'Te falta 1' : `Te faltan ${n}`; };

export const playHomework = (ctx, homeworkId, from = '/mis-clases') => startGame(ctx, { mode: 'homework', homeworkId }, { from });

/* ---------- dibujo ---------- */
export function PlanetStack(packs = []) {
  const shown = packs.slice(0, 3);
  return h('span.mis-clases-planets', { aria: { hidden: 'true' }, dataset: { n: String(shown.length) } },
    shown.map((p) => h('span.mis-clases-planets__one', planetEl(p, { size: null, animated: false }))),
    packs.length > shown.length ? h('span.mis-clases-planets__more', `+${packs.length - shown.length}`) : null);
}
/** «Númerix y Letralia», «Númerix, Letralia y 3 más». */
export function planetNames(packs = []) {
  const names = packs.map((p) => String(p.name ?? '').replace(/^Planeta\s+/i, ''));
  if (names.length <= 3) return listText(names);
  return `${names.slice(0, 2).join(', ')} y ${names.length - 2} más`;
}
