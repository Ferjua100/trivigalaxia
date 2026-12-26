// TriviGalaxia — ¿A QUÉ JUGAMOS HOY? · lo que hay pendiente en cada juego y adónde lleva su tarjeta (docs/CRUCIGRAMAS.md §6.8).
// Solo cuentas con los avisos de GET /api/me: sin DOM ni servidor (tests/unit/crucigramas-portal.test.js).
//
//   pendingOf('trivia', notices, { modeOn, isTeacher, strips })   [{ icon, text }], de lo más urgente a lo menos (4 como mucho).
//     `strips`: la partida a medias y los deberes ya se ven encima de las tarjetas; no se repiten en la suya
//   openPath('trivia', me)                                adónde se va al tocar la tarjeta
//   HALF_DONE[modo]                                       «una partida rápida», «unos deberes»… para «Tienes ___ a medias»

import { gameById } from '../../core/games.js';

export const HALF_DONE = {
  classic: 'una partida rápida', timeattack: 'un contrarreloj', survival: 'una partida de supervivencia', ladder: 'una Escalera estelar',
  adventure: 'un nivel de la Campaña', daily: 'el reto diario', review: 'un repaso', homework: 'unos deberes', assignment: 'unos deberes',
};
const count = (n) => Math.max(0, Math.floor(Number(n) || 0));
const upFirst = (s) => s[0].toUpperCase() + s.slice(1);
/** «Partida rápida a medias», «Deberes a medias»… */
export const halfDone = (mode) => `${upFirst((HALF_DONE[mode] ?? 'una partida').replace(/^(una?|unos|el) /, ''))} a medias`;

const PENDING = {
  trivia(n, { modeOn = () => true, isTeacher = false, strips = false }) {
    const homework = isTeacher ? 0 : count(n.homeworkPending), half = n.soloGame?.mode;
    return [
      half && !strips && { icon: 'jugar', text: halfDone(half) },
      homework > 0 && !strips && !['homework', 'assignment'].includes(half) && { icon: 'mochila', text: homework === 1 ? 'Deberes por hacer' : `${homework} deberes por hacer` },
      n.dailyReward && { icon: 'regalo', text: 'Tu premio de hoy' },
      n.dailyChallenge && modeOn('daily') && { icon: 'calendario', text: 'Reto diario' },
    ];
  },
  crosswords(n) {
    const c = n.crosswords ?? {}, sends = count(c.sends);
    return [
      sends > 0 && { icon: 'amigos', text: sends === 1 ? '1 de un amigo' : `${sends} de tus amigos` },
      c.daily && c.daily !== 'done' && { icon: 'calendario', text: c.daily === 'todo' ? 'El de hoy' : 'El de hoy, a medias' },
      c.daily && c.daily !== 'done' && c.nextChestIn === 1 && { icon: 'cofre-plata', text: '¡Hoy toca cofre!' },
    ];
  },
  classics: (n) => [n.classics?.table && { icon: 'jugar', text: 'Vuelve a tu mesa' }],
};

export const pendingOf = (id, notices, o = {}) => (PENDING[id]?.(notices ?? {}, o) ?? []).filter(Boolean).slice(0, 4);

/** La primera vez que alguien elige el Trivial, el tutorial. Quien ya jugaba y se lo saltó no lo vuelve a encontrar en medio. */
const newToTrivia = (me) => !me?.flags?.tutorialDone && !me?.stars && !me?.settings?.lastPacks?.length;
export const openPath = (id, me) => (id === 'trivia' && newToTrivia(me) ? '/tutorial' : gameById(id).home);
