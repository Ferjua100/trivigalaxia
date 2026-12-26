// Clásicos · AJEDREZ · lo que comparten sus pantallas de fuera de la mesa: menú, crear, espera, cola, aprender y Partidas (docs/AJEDREZ.md §12 y §14).
//
//   chessCss() · chessOn() · resting(ctx, título)      sus estilos · ¿está encendido? · lo que se ve cuando no
//   ChessBack(ctx, a, { label, text })                 el botón redondo de volver
//   trozo(cols, rows, { 'x,y': pieza }) · bodegon()    un trocito de tablero con sus marcas · el montón de piezas de las portadas
//   savedChess() · saveChess(config)                   lo último que se eligió en este aparato
//   openChess(ctx, config, { invite, ask, rival, replace })   crea la sala y va a ella. invite: a quién se invita ya · ask: que se abra la ventana de invitar
//   rivalOf(code)                                      con quién era la guardada que se sigue en esa sala: { id, name } | null
//   askKnows(ctx)                                      «¿Sabes mover las piezas?», una sola vez → 'play' | 'learn' | null (la ha cerrado)
//   chessMe(ctx) · chessContent(ctx)                   lo mío · lecciones y retos, tal como los da el servidor
import { h, useCss } from '/js/core/dom.js';
import { Button, openModal } from '/js/ui/index.js';
import { control } from '/js/core/control.js';
import { RestingState } from '/js/ui/resting.js';
import { TEMAS, piezaEl } from '/js/art/clasicos/ajedrez.js';
import { tables } from '/js/online/tables-client.js';
import { CLASSICS_MODE, CLASSIC_GAMES } from '/shared/clasicos/online.js';
import { TIMES, defaultConfig } from '/shared/clasicos/ajedrez/opciones.js';
import { Back, claCss, sendInvite } from '../clasicos/comun.js';
import { invitaAlLlegar, volver } from '../clasicos/volver.js';

export const GAME = 'chess', SLUG = CLASSIC_GAMES.chess.slug;
export const chessCss = () => Promise.all([claCss(), useCss('/js/art/clasicos/ajedrez.css'), useCss('/css/views/ajedrez.css')]);
/** Un juego vale si están encendidos el suyo y el de todos. */
export const gameOn = (id) => control.modeOn(CLASSICS_MODE) && control.modeOn(CLASSIC_GAMES[id].mode);
export const chessOn = () => gameOn(GAME);
export const resting = (ctx, title = 'El ajedrez está descansando') => h('section.view.ap-descansa', RestingState(ctx, {
  title, text: 'Tu profe lo ha apagado por ahora. ¡Hay más juegos!',
  actions: [Button({ label: 'Ver a qué jugar', icon: 'jugar', href: control.modeOn(CLASSICS_MODE) ? '#/clasicos' : '#/juegos', attrs: { 'data-autofocus': '' } })],
}));
export const ChessBack = (ctx, to, { label = 'Volver', text = '' } = {}) => Back({ label, text, onClick: () => { ctx.sfx.play('back'); volver(ctx, to); } });

/* ---------- dibujos ---------- */
/** Encima de cada casilla: 'wN' la pieza · '!wN' elegida · 'xbP' se puede comer · '.' puede ir. */
export function trozo(cols, rows, cells, tema = 'madera') {
  const t = TEMAS[tema];
  return h('span.tz', { aria: { hidden: 'true' }, style: { '--n': String(cols), '--c': t.light, '--o': t.dark } }, Array.from({ length: cols * rows }, (_, i) => {
    const x = i % cols, y = Math.floor(i / cols), v = cells[`${x},${y}`] ?? '';
    return h('i', { class: { 'es-o': (x + y) % 2 === 1, 'es-punto': v === '.', 'es-come': v[0] === 'x', 'es-sel': v[0] === '!' } }, v && v !== '.' ? piezaEl(v.replace(/^[x!]/, ''), { title: false }) : null);
  }));
}
export const bodegon = () => h('span.me-bodegon', { aria: { hidden: 'true' } }, ['bR', 'wK', 'bN', 'wQ', 'wP'].map((p) => h('span', { class: `es-${p}` }, piezaEl(p, { title: false }))));

/* ---------- lo último elegido ---------- */
const KEY = 'tg:clasicos:ajedrez';
export function savedChess() {
  const base = defaultConfig();
  try {
    const { time, help, white, watch } = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...base, time: Object.hasOwn(TIMES, time ?? '') ? time : base.time, help: typeof help === 'boolean' ? help : base.help, white: [0, 1].includes(white) ? white : null, watch: typeof watch === 'boolean' ? watch : base.watch };
  } catch { return base; }
}
/** De una guardada solo se recuerda lo que se elige: ni las jugadas ni el color, que van con ella. */
export function saveChess({ time, help, white, watch, from }) {
  try { localStorage.setItem(KEY, JSON.stringify({ time, help, white: from ? savedChess().white : white, watch })); } catch { /* modo privado */ }
}

/* ---------- entrar ---------- */
const RIVAL = 'tg:ajedrez:seguir';
export function rivalOf(code) { try { const x = JSON.parse(sessionStorage.getItem(RIVAL)); return x?.code === code ? x.rival : null; } catch { return null; } }
export async function openChess(ctx, config, { invite = null, ask = false, rival = null, replace = false } = {}) {
  await tables.connect();
  const room = await tables.create(GAME, config);
  if (rival) { try { sessionStorage.setItem(RIVAL, JSON.stringify({ code: room.code, rival })); } catch { /* modo privado */ } }
  if (invite) await sendInvite(ctx, invite);
  if (ask) invitaAlLlegar(room.code);
  await ctx.navigate('/clasicos/mesa/:code', { params: { code: room.code }, replace });
}

/* ---------- la primera vez ---------- */
const KNOWS = 'tg:ajedrez:sabe';
const asked = () => { try { return JSON.parse(localStorage.getItem(KNOWS)) ?? {}; } catch { return {}; } };
export async function askKnows(ctx) {
  const id = ctx.session.me?.id;
  if (!id || asked()[id]) return 'play';
  const m = openModal({ title: '¿Sabes mover las piezas?', size: 'sm', class: 'ap-sabes', content: h('div.ap-sabes__d', trozo(3, 3, { '1,2': '!wN', '0,0': '.', '2,0': 'xbP' })),
    actions: [Button({ label: 'Sí, a jugar', icon: 'jugar', size: 'lg', block: true, dataset: { act: 'sabe' }, attrs: { 'data-autofocus': '' }, onClick: () => m.close('play') }), Button({ label: 'Enséñame', icon: 'cerebro', size: 'lg', variant: 'info', block: true, dataset: { act: 'ensename' }, onClick: () => m.close('learn') })] });
  const drop = () => m.close();
  ctx.signal.addEventListener('abort', drop, { once: true });
  const answer = (await m.closed) ?? null;
  ctx.signal.removeEventListener('abort', drop);
  if (answer) { try { localStorage.setItem(KNOWS, JSON.stringify({ ...asked(), [id]: 1 })); } catch { /* modo privado */ } }
  return answer;
}

/* ---------- lo del servidor ---------- */
export const chessMe = (ctx) => ctx.api.get('/classics/chess/me', { signal: ctx.signal });
let book = null;
export async function chessContent(ctx) {
  book ??= ctx.api.get('/classics/chess/content').catch((e) => { book = null; throw e; });
  const all = await book;
  ctx.signal.throwIfAborted?.();
  return all;
}
