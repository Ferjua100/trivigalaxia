// Utilidades de los tests de contestar haciendo (tests/**/hacer-*.test.js): poner el reloj y pagar. Las preguntas son las de tests/fixtures/hands.js.
import assert from 'node:assert/strict';
import { isHands } from '../shared/hands.js';

export { isHands };
/** Alfa, con las 40 de prueba (20 de reloj y 20 de pagar); Beta, sin ninguna. */
export const HANDS_PACKS = Object.freeze([
  { id: 'alfa', formatQuestions: true, mapQuestions: true, handsQuestions: true },
  { id: 'beta', formatQuestions: true },
]);
/** Como Tictac y Hucha: planetas de contestar haciendo (docs/HACER.md §6), con 10 de hacer por dificultad cada uno. Beta es de los demás. */
export const DOING_PACKS = Object.freeze([
  { id: 'tic', hands: true, formatQuestions: true, soundQuestions: true, handsQuestions: true },
  { id: 'hucha', hands: true, formatQuestions: true, soundQuestions: true, handsQuestions: true },
  { id: 'beta', formatQuestions: true },
]);
/** La partida más larga de una lista de preguntas seguidas que cumplen `want`. */
export const longestRun = (list, want) => list.reduce(({ most, now }, q) => { const next = want(q) ? now + 1 : 0; return { most: Math.max(most, next), now: next }; }, { most: 0, now: 0 }).most;
export const NOW = Object.freeze({ formats: 3 });
export const BEFORE = Object.freeze({ formats: 2 });

/** Unas cuantas a mano, para mirar casos concretos (`handsQuestions: HAND_MADE`). */
export const HAND_MADE = Object.freeze([
  { id: 'alfa-1-501', d: 1, t: 'clock', q: 'Pon el reloj a las cinco y veinte.', a: ['5:20'], x: 'Explicación: la corta pasa del 5.' },
  { id: 'alfa-1-502', d: 1, t: 'pay', q: 'La merienda cuesta 3,40 €. Paga justo.', a: 340, purse: '2x2e+2x1e+50c+3x20c+2x10c', x: 'Explicación: son 3 euros y 40 céntimos.' },
  { id: 'alfa-1-503', d: 1, t: 'clock', q: 'El tren sale a las 17:35. Ponlo.', face: 'digital24', step: 5, a: ['17:35'], x: 'Explicación: 5 y 12 son 17.' },
  { id: 'alfa-1-504', d: 1, t: 'pay', q: 'Pagan con 5 € un helado de 2,60 €. Da el cambio.', a: 240, cost: 260, paid: 500, purse: '2e+2x1e+50c+3x20c+2x10c', x: 'Explicación: faltan 2,40 € hasta 5 €.' },
  { id: 'alfa-1-505', d: 1, t: 'pay', q: 'Paga 2,80 € con las menos monedas.', a: 280, fewest: true, purse: '2e+2x1e+50c+3x20c+2x10c', x: 'Explicación: empieza por la más grande.' },
  { id: 'alfa-1-506', d: 1, t: 'clock', q: 'Son las 3:40. Pon la hora de dentro de 50 minutos.', base: '3:40', shift: 50, a: ['4:30'], x: 'Explicación: 20 hasta las 4 y 30 más.' },
]);

/** Lo que ninguna de las dos admite, nunca. */
export const ODD = Object.freeze([
  '5:20', '', '320', true, false, 1.5, -5, 1440, 1e30, 99_999, {}, { n: 5 }, { length: 1, 0: 100 }, '__proto__', [[100]], ['100'], [null], [100, null], [3], [1.5], [-100], [0], [100.0001], [true],
  Array(25).fill(1), Array(24).fill(20_000), Array(5000).fill(1),
]);

const SECRETS = /"(a|x|base|shift|cost|paid|pieces|same|fewest|solution|way|amount|right|correctAnswer|texts)":/;
/** Una pregunta sin corregir no dice nada de cómo se contesta. */
export function assertSealed(value, label = '') {
  const text = typeof value === 'string' ? value : JSON.stringify(value, (key, own) => (key === 'pin' ? null : own)), found = SECRETS.exec(text);
  assert.equal(found, null, `${label}: lleva ${found?.[0]} en ${text.slice(Math.max(0, (found?.index ?? 0) - 100), (found?.index ?? 0) + 80)}`);
  assert.ok(!text.includes('Explicación'), `${label}: lleva la explicación`);
}

/** Hace que a ese jugador le toque primero una pregunta que cumpla `want`: las demás del planeta, ya vistas. */
export function onlyFresh(srv, userId, want, packId = 'alfa') {
  srv.services.questions.markSeen(userId, srv.services.packs.get(packId).questions.filter((q) => !want(q)).map((q) => q.id));
}
