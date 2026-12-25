// Utilidades compartidas por los tests de partidas individuales (tests/**/solo-*.test.js).
import assert from 'node:assert/strict';
import { correctAnswerFor, wrongAnswerFor } from './helpers.js';

/**
 * Reloj falso para el servidor: el tiempo solo avanza cuando el test lo dice, así los tests de
 * tiempos no esperan de verdad ni dependen de lo rápido que vaya la máquina.
 * @param {{ setClock: Function }} ctx  contexto del servidor (srv.ctx)
 */
export function installFakeClock(ctx, start = Date.now()) {
  let now = start;
  ctx.setClock(() => now);
  return {
    now: () => now,
    advance(ms) { now += ms; return now; },
    set(value) { now = new Date(value).getTime(); return now; },
  };
}

/** Lo ÚNICO que puede llevar una pregunta que aún no se ha contestado. */
export const PUBLIC_QUESTION_KEYS = Object.freeze([
  'seq', 'number', 'id', 'packId', 'd', 't', 'q', 'options', 'image', 'optionImages', 'map', 'sound', 'canSkipSound', 'timeLimitMs', 'leadMs', 'remainingMs', 'eliminated', 'powerup', 'double', 'shield', 'secondChance',
].sort());

/** Lo que lleva además una pregunta de la Escalera estelar: lo que han enseñado sus comodines (docs/ESCALERA.md §4.7). */
export const LADDER_QUESTION_KEYS = Object.freeze(['lifelines']);

/** Lo que llevan además las de formato nuevo (docs/FORMATOS.md §3). */
export const FORMAT_QUESTION_KEYS = Object.freeze({ match: ['left', 'right'], order: ['items', 'ends'], write: ['kind', 'unit', 'maxLength'], clock: ['hands'], pay: ['hands'] });

// Nombres de campos internos que jamás deben aparecer en una respuesta (claves de corrección y estado del motor).
const INTERNAL_KEYS = new Set(['key', 'order', 'a', 'x', 'o', 'l', 'r', 'ok', 'img', 'alt', 'oi', 'li', 'ri', 'snd', 'base', 'shift', 'cost', 'paid', 'pieces', 'same', 'fewest', 'solution', 'plan', 'usedIds', 'current', 'difficultyPlan', 'servedAt', 'deadlineAt']);

function findInternalKeys(value, path = '$') {
  if (!value || typeof value !== 'object') return [];
  const found = [];
  for (const [key, child] of Object.entries(value)) {
    if (key === 'image' || key === 'map') continue; // { src, w, h, pin }, y { src, alt, w, h }: su `alt` sí se enseña
    if (key === 'plan' && path === '$.game.ladder') continue; // Escalera estelar: la dificultad de cada peldaño sí se enseña
    if (path === '$.result' && key === 'texts') continue; // con qué se explica la ya corregida (docs/MAPAS.md §6 y docs/HACER.md §3)
    if (INTERNAL_KEYS.has(key)) found.push(`${path}.${key}`);
    found.push(...findInternalKeys(child, `${path}.${key}`));
  }
  return found;
}

/**
 * Comprueba que un JSON de respuesta no filtra la solución de la pregunta EN CURSO: la pregunta solo
 * lleva los campos públicos, no hay campos internos en ningún sitio y, con los paquetes de prueba,
 * tampoco viaja el texto de su explicación.
 */
export function assertNoLeak(body) {
  const { game, question, result, effect } = body;
  assert.deepEqual(findInternalKeys({ game, question, result, effect }), [], 'la respuesta lleva campos internos del motor');
  if (!question) return;
  assert.deepEqual(Object.keys(question).sort(), [...PUBLIC_QUESTION_KEYS, ...(FORMAT_QUESTION_KEYS[question.t] ?? []), ...(game?.mode === 'ladder' ? LADDER_QUESTION_KEYS : [])].sort());
  // Explicación de los paquetes de prueba: «Explicación de la pregunta <d>-<n> del paquete <id>.»
  if (question.packId.startsWith('custom:')) return; // las de los paquetes de profe las mira tests/paquetes-kit.js
  const [, d, n] = question.id.match(/-(\d)-0*(\d+)$/);
  const explanation = `Explicación de la pregunta ${d}-${n} del paquete ${question.packId}.`;
  assert.ok(!JSON.stringify(body).includes(explanation), 'la explicación de la pregunta en curso ha viajado antes de contestar');
}

/** POST que debe salir bien: devuelve el cuerpo. */
export async function ok(promise) {
  const res = await promise;
  assert.equal(res.status, 200, `esperaba 200 y llegó ${res.status}: ${res.text}`);
  return res.body;
}

/** Comprueba un error de la API y devuelve el objeto `error`. */
export async function fails(promise, status, code) {
  const res = await promise;
  assert.equal(res.status, status, `esperaba ${status} y llegó ${res.status}: ${res.text}`);
  assert.equal(res.body.error.code, code);
  return res.body.error;
}

/** Crea una partida (debe salir bien), comprobando de paso que no filtra nada. */
export async function startGame(client, body) {
  const created = await ok(client.post('/api/games', body));
  assertNoLeak(created);
  return created;
}

/**
 * Contesta la pregunta dada. `how`: true (acertar), false (fallar), null (tiempo agotado) o
 * { answer } para enviar un valor concreto.
 */
export function sendAnswer(client, question, how = true, extra = {}) {
  const answer = how === null ? null : typeof how === 'object' ? how.answer : how ? correctAnswerFor(question) : wrongAnswerFor(question);
  return client.post('/api/games/current/answer', { seq: question.seq, answer, ...extra });
}

/**
 * Juega desde `first` hasta que la partida termina. `decide(number, question)` devuelve true/false/null
 * para cada pregunta (por defecto acierta todas). Usa `advance` para recibir la siguiente pregunta en
 * la misma respuesta. Devuelve la última respuesta (la que trae summary y rewards) y todas las preguntas vistas.
 */
export async function playToEnd(client, first, decide = () => true, { max = 200 } = {}) {
  let question = first;
  const seen = [];
  for (let i = 0; i < max; i++) {
    seen.push(question);
    const body = await ok(sendAnswer(client, question, decide(question.number, question), { advance: true }));
    assertNoLeak(body);
    if (body.finished) return { end: body, questions: seen };
    question = body.question;
  }
  throw new Error(`la partida no ha terminado tras ${max} preguntas`);
}

/** Apunta los eventos de juego que emite el servidor: [{ type, userId, data }]. */
export function captureEvents(srv, types) {
  const captured = [];
  for (const type of types) srv.services.events.on(type, (userId, data) => { captured.push({ type, userId, data }); }, { name: `test:${type}` });
  return captured;
}
