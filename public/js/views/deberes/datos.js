// TriviGalaxia — LOS DEBERES · datos y paso de una pantalla a otra (docs/DEBERES.md §7.3 y §15). Lo usan la agenda, el camino, el recuadro de
// Inicio, la partida, el crucigrama y los avisos.
//
//   cached(ctx) · load(ctx)               lo último de GET /assignments/mine (se recuerda para volver sin parpadeo) · forget() · onLoaded(fn)
//   loadCard(ctx, id)                     GET /assignments/mine/:id
//   playStop(ctx, stop, { id, … })        empezar, seguir o practicar una parada: pregunta, cuenta o crucigrama
//   playFix(ctx, id)                      repasar los fallos, o las tres del cofre
//   openCard(ctx, card)                   seguir justo donde se quedó
//   putFinish(final) · takeFinish(id)     el final de una parada, de la partida al camino (aguanta una recarga)
//   voice.on(card) · voice.set(ctx, on)   la voz de dentro de los deberes: no cambia el ajuste de su cuenta (§18)

import { ws } from '/js/core/ws.js';
import { router } from '/js/core/router.js';
import { startGame } from '/js/core/launch.js';
import { prefs } from '/js/core/store.js';
import { askReload } from '/js/ui/update.js';
import { ASSIGNMENTS } from '/shared/assignments.js';
import * as routes from '/js/core/routes.js';

/* ───────── datos ───────── */
let saved = null;            // { uid, data, at }
const uidOf = (ctx) => ctx.session.me?.id;
export const cached = (ctx) => (saved && saved.uid === uidOf(ctx) ? saved.data : null);
export const forget = () => { saved = null; };
const loaded = new Set();
/** fn(data) cada vez que llegan los deberes, los pida quien los pida. */
export const onLoaded = (fn) => { loaded.add(fn); return () => loaded.delete(fn); };
export async function load(ctx, { signal = ctx.signal } = {}) {
  const uid = uidOf(ctx), data = await ctx.api.get('/assignments/mine', { signal });
  saved = { uid, data };
  for (const card of data.cards) voice.know(card);
  for (const fn of loaded) fn(data);
  return data;
}
export async function loadCard(ctx, id) {
  const res = await ctx.api.get(`/assignments/mine/${encodeURIComponent(id)}`, { signal: ctx.signal });
  voice.know(res.card);
  const mine = cached(ctx);
  if (mine) saved.data = { ...mine, cards: mine.cards.map((card) => (card.id === res.card.id ? { ...card, ...res.card } : card)) };
  return res;
}
/** La hora del servidor: el reloj del aparato puede ir mal. */
export const now = () => (typeof ws.serverNow === 'function' ? ws.serverNow() : Date.now());

/* ───────── de una pantalla a otra ───────── */
/** Una pestaña abierta con la versión anterior no conoce estas pantallas: se le pide recargar en vez de enseñarle «no existe». */
const known = () => routes.ROUTES.some(([path]) => path === '/deberes/:id');
export function go(ctx, path, opts) {
  if (!known()) { askReload(); return false; }
  return (ctx?.navigate ?? router.navigate)(path, opts);
}
export const pathOf = (id) => `/deberes/${id}`;

/** @param {{ id: number, kind: string, status?: string }} stop @param {{ id: number, replace?: boolean }} o  id: el de los deberes */
export function playStop(ctx, stop, { id, replace = false } = {}) {
  if (stop.kind === 'crossword') return go(ctx, `/crucigramas/jugar/h-${stop.id}`, { replace, query: { deberes: id, ...(stop.status === 'done' ? { otra: 1 } : {}) } });
  return startGame(ctx, { mode: 'assignment', taskId: stop.id }, { from: pathOf(id), replace });
}
export const playFix = (ctx, id, { replace = false } = {}) => startGame(ctx, { mode: 'assignment', assignmentId: id, review: true }, { from: pathOf(id), replace });
/** Los de antes van a su partida de siempre; los nuevos, a la parada a medias. */
export function openCard(ctx, card, { from } = {}) {
  if (card.kind === 'classic') return startGame(ctx, { mode: 'homework', homeworkId: card.homework?.id ?? card.id }, { from: from ?? ctx.path });
  const stop = card.stops.find((s) => s.id === card.next && s.status !== 'done' && !s.gone) ?? card.stops.find((s) => s.status === 'half' && !s.gone);
  return stop ? playStop(ctx, stop, { id: card.id }) : go(ctx, pathOf(card.id));
}

/* ───────── el final de una parada ───────── */
const FINISH = 'tg:deberes:final:v1';
/** final: { uid, finish, kind, label, review, answers, words, rewards, wallet } · se enseña una vez y aguanta una recarga. */
export function putFinish(final) {
  forget();
  if (final.finish.chest === 'wood' && final.uid !== null) keepChest({ session: { me: { id: final.uid } } }, final.finish.id);      // si se va sin tocar «¡Vamos!», le espera en el camino
  try { sessionStorage.setItem(FINISH, JSON.stringify(final)); } catch { /* sin almacenamiento: se ve el camino, ya con la luz encendida */ }
}
export function readFinish(ctx, id) {
  try { const x = JSON.parse(sessionStorage.getItem(FINISH) ?? 'null'); return x?.finish?.id === id && x.uid === uidOf(ctx) ? x : null; } catch { return null; }
}
export function changeFinish(changes) { try { const x = JSON.parse(sessionStorage.getItem(FINISH) ?? 'null'); if (x) sessionStorage.setItem(FINISH, JSON.stringify({ ...x, ...changes })); } catch { /* */ } }
export function dropFinish() { try { sessionStorage.removeItem(FINISH); } catch { /* */ } }

/* ───────── cosas que se dicen una vez ───────── */
const ONCE = 'tg:deberes:visto:v1';
const seenList = () => { try { return JSON.parse(localStorage.getItem(ONCE) ?? '[]'); } catch { return []; } };
export const isSeen = (ctx, what) => seenList().includes(`${uidOf(ctx)}:${what}`);
export function markSeen(ctx, what) { try { localStorage.setItem(ONCE, JSON.stringify([...seenList().filter((x) => x !== `${uidOf(ctx)}:${what}`), `${uidOf(ctx)}:${what}`].slice(-120))); } catch { /* modo privado */ } }

/** El cofre que ya es suyo pero aún no ha abierto («Guardarlo para luego», o se fue la luz): en otra pantalla lo dice `card.chestSaved`. */
const box = (id) => `cofre-${id}`;
export const chestWaits = (ctx, id) => isSeen(ctx, box(id));
export const keepChest = (ctx, id) => markSeen(ctx, box(id));
export function chestOpened(ctx, id) { try { localStorage.setItem(ONCE, JSON.stringify(seenList().filter((x) => x !== `${uidOf(ctx)}:${box(id)}`))); } catch { /* */ } }
/** Abre su cofre de madera, el más reciente. Si ya lo abrió desde «Cofres», null. */
export async function openChest(ctx, id) {
  const { chests = [] } = await ctx.api.get('/inventory', { signal: ctx.signal }), mine = chests.filter((chest) => chest.type === ASSIGNMENTS.chest).sort((a, b) => b.id - a.id)[0];
  const res = mine ? await ctx.api.post(`/inventory/chests/${mine.id}/open`) : null;
  chestOpened(ctx, id);
  return res;
}

/* ───────── la voz de dentro de los deberes (§18) ───────── */
const aloud = new Map();     // deberes → como viene del servidor
let asked = null;            // { uid, on }: lo que ha pedido en esta visita con el botón
export const voice = {
  know(card) { if (card?.id != null) aloud.set(card.id, card.aloud === true); },
  knows: (id) => aloud.has(id),
  /** ¿Hay que leer en voz alta? Lo que ha pedido aquí manda; si no, 1.º y 2.º la traen puesta y en los demás vale la de Ajustes. */
  on(ctx, id) { return asked?.uid === uidOf(ctx) ? asked.on : aloud.get(id) === true || Boolean(prefs.get('voice')); },
  set(ctx, on) {
    asked = { uid: uidOf(ctx), on };
    if (!on) ctx.tts.cancel();
    ctx.api.post('/assignments/mine/voice', { on }).catch(() => { /* se vuelve a preguntar otro día */ });
  },
  /** Lee si toca; con `force`, siempre. */
  say(ctx, id, text, { force = false, ...o } = {}) { return (force || voice.on(ctx, id)) && Boolean(text) ? ctx.tts.speak(text, { force: true, ...o }) : false; },
};
