// Utilidades de los tests de los paquetes de profe con preguntas de tocar el mapa, poner el reloj y pagar (tests/**/editor-tipos*.test.js).
// El mapa es el de tests/fixtures/maps.js: hace falta un servidor con MAP_PACKS (tests/mapas-kit.js).
import assert from 'node:assert/strict';
import { rightAnswer } from '../shared/formats.js';
import { mapCatalog } from './fixtures/maps.js';
import { MAP_PACKS } from './mapas-kit.js';
import { ok, sendAnswer } from './solo-kit.js';

export { MAP_PACKS };
export const NOW = Object.freeze({ formats: 3 });
export const TYPES = Object.freeze(['tap', 'clock', 'pay']);
const { zones } = mapCatalog.cuadro, KEYS = Object.keys(zones);

/** Como las escribe un profe: con lo justo. Los valores de `n` distintos no se repiten (n de 1 a 11). */
export const tap = (n = 1, change = {}) => ({ d: 1, t: 'tap', q: `Toca el sitio ${n}`, map: 'cuadro', a: [KEYS[n - 1]], x: `Explicación del sitio ${n}.`, ...change });
export const clock = (n = 1, change = {}) => ({ d: 1, t: 'clock', q: `Pon el reloj número ${n}`, a: `${n}:35`, x: `Explicación del reloj ${n}.`, ...change });
export const pay = (n = 1, change = {}) => ({ d: 1, t: 'pay', q: `Paga la compra número ${n}`, a: `${n},40`, x: `Explicación de la compra ${n}.`, ...change });
export const MAKERS = Object.freeze({ tap, clock, pay });
/** `count` preguntas, alternando los tipos que se digan. */
export const sources = (count, types = TYPES) => Array.from({ length: count }, (_, i) => MAKERS[types[i % types.length]](Math.floor(i / types.length) + 1));

export async function packOf(teacher, questions, name = 'Mapas y relojes') {
  const { pack } = await ok(teacher.client.post('/api/custom-packs', { name }));
  if (questions.length) await ok(teacher.client.post(`/api/custom-packs/${pack.id}/import`, { format: 'json', data: questions }));
  return pack;
}
export const questionsOf = async (teacher, pack) => (await ok(teacher.client.get(`/api/custom-packs/${pack.id}`))).pack.questions;

/** La respuesta buena de una pregunta pública, sacada de lo que guarda el editor. */
export function rightFor(question, saved) {
  const own = saved.find((q) => question.id ? question.id.endsWith(`:${q.id}`) : q.q === question.q);
  assert.ok(own, `«${question.q}» no estaba`);
  if (own.t === 'tap') return own.correct[0];
  if (own.t === 'clock') return rightAnswer(own)[0]; // si valen varias, la primera
  return own.t === 'pay' ? rightAnswer(own) : own.a;
}
export const wrongFor = (question, saved) => {
  const right = rightFor(question, saved);
  if (question.t === 'tap') return right === 1 ? 2 : 1;
  return question.t === 'clock' ? (right + question.hands.step) % 720 : right.slice(1);
};

/** Nada de cómo se contesta antes de contestar: ni la zona, ni la hora, ni la explicación, ni los datos de las cuentas. */
export function assertClosed(question) {
  const text = JSON.stringify(question);
  assert.doesNotMatch(text, /"(a|x|base|shift|cost|paid|pieces|same|fewest|correct|names|solution|correctAnswer|explanation)":|Explicación/, text);
  if (question.t !== 'tap') return;
  assert.deepEqual(Object.keys(question.map).sort(), ['h', 'pin', 'src', 'w'], 'del mapa, solo el dibujo y la chincheta');
  assert.doesNotMatch(text.replace(JSON.stringify(question.q), ''), new RegExp(`cuadro|${KEYS.join('|')}`), 'ni la clave del mapa ni las de las zonas');
}

/** Contesta hasta el final. `decide(n)`: si acierta la n-ésima. */
export async function playAll(who, body, saved, decide = () => true) {
  const seen = [], results = [];
  while (body.question) {
    const { question } = body;
    assertClosed(question);
    seen.push(question);
    const right = decide(seen.length);
    body = await ok(who.client.post('/api/games/current/answer', { seq: question.seq, answer: right ? rightFor(question, saved) : wrongFor(question, saved), advance: true }));
    assert.equal(body.result.correct, right, `${question.t}: ${JSON.stringify(body.result)}`);
    results.push(body.result);
  }
  return { end: body, seen, results };
}
export { sendAnswer };
