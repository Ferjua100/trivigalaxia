// Utilidades de los tests de los paquetes de profe (tests/**/control-paquetes*.test.js). Cada paquete lleva su propia
// marca en las explicaciones, para comprobar que la solución no viaja antes de contestar.
import assert from 'node:assert/strict';
import { ok, sendAnswer, startGame } from './solo-kit.js';

/** Preguntas de opciones cuya respuesta correcta empieza por «Correcta» (la que buscan los demás kits). */
export const customQuestions = (count, { d = 1, label = 'pueblo', from = 1 } = {}) => Array.from({ length: count }, (_, i) => {
  const n = i + from;
  return { d, t: 'multiple', q: `¿Pregunta del ${label} número ${n}?`, o: [`Mal a${n}`, `Correcta ${n}`, `Mal b${n}`, `Mal c${n}`], a: 1, x: `Explicación del ${label} ${n}.` };
});

/** El profe crea un paquete con esas preguntas (12 fáciles por defecto). */
export async function newPack(teacher, { name = 'Nuestro pueblo', questions = customQuestions(12), ...meta } = {}) {
  const { pack } = await ok(teacher.client.post('/api/custom-packs', { name, ...meta }));
  await ok(teacher.client.post(`/api/custom-packs/${pack.id}/import`, { format: 'json', data: questions }));
  return pack;
}

/** Cambia el precio o el interruptor de la tienda, como su autor. */
export const setStore = async (teacher, pack, body) => (await ok(teacher.client.put(`/api/custom-packs/${pack.id}/store`, body))).pack;

/** Paquete nuevo ya encendido en la tienda. */
export async function packOnSale(teacher, { price = 100, ...options } = {}) {
  const pack = await newPack(teacher, options);
  await setStore(teacher, pack, { on: true, price });
  return pack;
}

export const buyPack = (who, pack) => who.client.post('/api/shop/buy', { kind: 'pack', id: pack.packId });

/** Alumno (o profe) con monedas de sobra. */
export const withCoins = (srv, who, coins = 1000) => { srv.services.wallet.addCoins(who.id, coins, 'test'); return who; };

/** Empieza una partida y comprueba que la explicación de la pregunta en curso no viaja. */
export async function startWith(who, body) {
  const started = await startGame(who.client, body);
  assert.doesNotMatch(JSON.stringify(started), /Explicación del /, 'la explicación ha viajado antes de contestar');
  return started;
}

/** Contesta hasta el final. `decide(n)` dice si acierta la n-ésima. Devuelve { end, ids }. */
export async function finishGame(who, started, decide = () => true) {
  let body = started;
  const ids = [];
  while (body.question) {
    ids.push(body.question.id);
    assert.ok(ids.length <= 300, 'la partida no termina');
    body = await ok(sendAnswer(who.client, body.question, decide(ids.length), { advance: true }));
    if (body.question) {
      const n = body.question.q.match(/^¿Pregunta del (.+) número (\d+)\?$/);
      if (n) assert.equal(JSON.stringify(body).includes(`Explicación del ${n[1]} ${n[2]}.`), false, 'la explicación de la siguiente ha viajado antes de contestar');
    }
  }
  return { end: body, ids };
}
