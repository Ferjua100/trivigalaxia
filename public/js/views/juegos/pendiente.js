// TriviGalaxia — EL MAPA DE JUEGOS · qué se dice en «Seguir jugando» y en «Hoy», y adónde lleva cada mundo (docs/MAPA-JUEGOS.md).
// Solo cuentas con los avisos de GET /api/me: sin DOM ni servidor (tests/unit/crucigramas-portal.test.js).
//
//   todayOf(notices, { modeOn, available, isTeacher })    lo que hay para hoy, de lo que más importa a lo que menos: [{ id, icon | game, title, text, go, to | gameId, done }]
//   keepOf(notices, { available, last, told })            el botón grande: { gameId, title, text, to | solo, code }. `told`: los deberes ya dicen lo que hay a medias
//   openPath('trivia', me)                                adónde se va al entrar en un mundo
//   HALF_DONE[modo]                                       «una partida rápida», «unos deberes»… para «Tienes ___ a medias»

import { featuredNow, halfDoneOf, keepPlaying } from '../../../../shared/games-menu.js';
import { gameById } from '../../core/games.js';

const TRIVIA = gameById('trivia').name;
export const HALF_DONE = {
  classic: 'una partida rápida', timeattack: 'un contrarreloj', survival: 'una partida de supervivencia', ladder: 'una Escalera estelar',
  adventure: 'un nivel de la Campaña', daily: 'el reto diario', review: 'un repaso', homework: 'unos deberes', assignment: 'unos deberes',
};
const count = (n) => Math.max(0, Math.floor(Number(n) || 0));
const upFirst = (s) => s[0].toUpperCase() + s.slice(1);
/** «Partida rápida a medias», «Deberes a medias»… */
export const halfDone = (mode) => `${upFirst((HALF_DONE[mode] ?? 'una partida').replace(/^(una?|unos|el) /, ''))} a medias`;

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** «Hoy». Los deberes no salen aquí: tienen su recuadro (inicio/deberes.js). */
export function todayOf(notices, { modeOn = () => true, available = () => true, isTeacher = false } = {}) {
  const n = notices ?? {}, c = (available('crosswords') && n.crosswords) || {}, sends = count(c.sends), chests = count(n.chests), missions = count(n.missions);
  const featured = isTeacher ? null : featuredNow(n, available), daily = c.daily && c.daily !== 'done';
  return [
    featured && { id: 'featured', game: featured.gameId, gameId: featured.gameId, title: 'Hoy jugamos a', text: gameById(featured.gameId).name, go: '¡Vamos!' },
    n.dailyReward ? { id: 'prize', icon: 'regalo', title: 'Tu premio de hoy', text: 'Está esperándote', go: 'Abrir' } : { id: 'prize', icon: 'regalo', title: 'Premio de hoy', text: 'Mañana hay otro', done: true },
    sends > 0 && { id: 'sends', icon: 'amigos', title: 'De tus amigos', text: plural(sends, 'crucigrama', 'crucigramas'), go: 'Ver', to: '/crucigramas/envios' },
    chests > 0 && { id: 'chests', icon: 'cofre-madera', title: chests === 1 ? 'Tienes un cofre' : `Tienes ${chests} cofres`, text: '¡A ver qué hay!', go: 'Abrir', to: '/cofres' },
    missions > 0 && { id: 'missions', icon: 'misiones', title: 'Misiones', text: `${plural(missions, 'premio', 'premios')} por recoger`, go: 'Ver', to: '/misiones' },
    daily && { id: 'daily-crossword', icon: 'crucigrama', title: 'El crucigrama de hoy', text: c.nextChestIn === 1 ? '¡Hoy toca cofre!' : c.daily === 'todo' ? 'Uno nuevo cada día' : 'Lo tienes a medias', go: 'Ir', to: '/crucigramas/diario' },
    n.dailyChallenge && modeOn('daily') && { id: 'daily-challenge', icon: 'calendario', title: 'Reto diario', text: `De ${TRIVIA}`, go: 'Ir', to: '/reto-diario' },
  ].filter(Boolean);
}

const TABLES = { cards: 'La Última Carta', chess: 'Ajedrez', draw: 'Dibuja y adivina' };
const HALF = {
  tournament: ({ code }) => ({ code, text: 'Tu torneo de ajedrez', to: `/ajedrez/torneo/${code}` }),
  table: ({ code, game }) => ({ code, text: `Tu mesa: ${TABLES[game] ?? 'Clásicos'}`, to: `/clasicos/mesa/${code}` }),
  solo: ({ mode }) => ({ text: `${TRIVIA} · ${halfDone(mode).toLowerCase().replace('campaña', 'Campaña')}`, solo: true }),
  crossword: ({ play, rowsDone, rows }) => ({ text: rows ? `Crucigramas · ${rowsDone} de ${rows} palabras` : 'Crucigramas · uno a medias', to: `/crucigramas/jugar/${play}` }),
};
/** Lo que va en el botón grande. Siempre hay algo: quien aún no ha jugado a nada empieza por lo que diga su profe o, si no, por el Trivial. */
export function keepOf(notices, { available = () => true, last = null, told = false } = {}) {
  const half = halfDoneOf(notices, available).find(({ kind, mode }) => kind !== 'solo' || !told || !['homework', 'assignment'].includes(mode));
  if (half) return { gameId: half.gameId, title: 'Seguir jugando', ...HALF[half.kind](half) };
  // sin nada a medias, el último: se pregunta por él a solas, sin lo que ya se ha descartado arriba
  const again = keepPlaying({ gamesMenu: { last: notices?.gamesMenu?.last ?? null } }, available, last);
  if (again) return { gameId: again.gameId, title: 'Seguir jugando', text: gameById(again.gameId).name };
  const gameId = featuredNow(notices, available)?.gameId ?? 'trivia';
  return { gameId, title: 'Empieza por aquí', text: gameById(gameId).name };
}

/** La primera vez que alguien elige el Trivial, el tutorial. Quien ya jugaba y se lo saltó no lo vuelve a encontrar en medio. */
const newToTrivia = (me) => !me?.flags?.tutorialDone && !me?.stars && !me?.settings?.lastPacks?.length;
export const openPath = (id, me) => (id === 'trivia' && newToTrivia(me) ? '/tutorial' : gameById(id).home);
