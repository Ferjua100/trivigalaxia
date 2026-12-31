// Utilidades de las pruebas de «Esta pregunta está mal» (docs/AVISOS.md): un servidor con un profe y una alumna, y lo que hace cada cual por la API.
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';
import { markOf } from '../server/lib/questionFixes.js';
import { fails, ok } from './solo-kit.js';

export { fails, ok };

/** Un planeta con preguntas de los ocho tipos, y otro solo con las de siempre. */
export const ALL_TYPES = Object.freeze([
  { id: 'alfa', unlock: { type: 'free' }, formatQuestions: true, mapQuestions: true, handsQuestions: true },
  { id: 'beta', unlock: { type: 'free' } },
]);

/** Lo que puede hacer un profe con una pregunta. `version`: si no se da, se pide antes la de ahora. */
export function teacherApi({ client }) {
  const path = (id) => `/api/teacher/questions/${encodeURIComponent(id)}`;
  const item = async (id) => (await ok(client.get(path(id)))).item;
  const versionOf = async (id, version) => version ?? (await item(id)).version;
  return {
    item,
    list: (list = 'open', after = 0) => ok(client.get(`/api/teacher/questions?list=${list}&after=${after}`)),
    edit: async (id, change, version) => client.put(path(id), { version: await versionOf(id, version), change }),
    off: async (id, off = true, version) => client.put(`${path(id)}/off`, { version: await versionOf(id, version), off }),
    restore: async (id, version) => client.delete(`${path(id)}/fix`, { version: await versionOf(id, version) }),
    fine: (id) => client.post(`${path(id)}/ok`),
  };
}
/** `rev`: el `reportRev` que venía con la solución, si venía. */
export const report = (who, questionId, reason = 'respuesta-mal', rev = undefined) => who.client.post('/api/question-reports', { questionId, reason, rev });
/** La marca de la versión que sale ahora de una pregunta del juego. */
export const revNow = (srv, id) => markOf(srv.services.packs.original(id), srv.services.packs.current(id));

export async function setup(t, opts = {}) {
  const srv = await startTestServer({ packs: ALL_TYPES, ...opts });
  t.after(() => srv.close());
  srv.setNow('2031-03-10T11:00:00Z'); // lunes
  const teacher = await srv.registerUser({ teacher: true }), pupil = await srv.registerUser({ grade: 3 });
  return { srv, teacher, pupil, panel: teacherApi(teacher), ...questionsIn(srv) };
}

/** Sacar preguntas del servidor, sin pasar por la API. */
export function questionsIn(srv) {
  const { packs, questions } = srv.services;
  return {
    /** La i-ésima publicada de ese tipo y dificultad. */
    one: (t, d = 1, i = 0, packId = 'alfa') => packs.published().find(({ id }) => id === packId).questions.filter((q) => q.t === t && q.d === d)[i],
    /** ids de todas las que pueden salir de un planeta. */
    served: (packId = 'alfa') => new Set(questions.pickQuestions({ packIds: [packId], difficulty: 'any', count: 100_000, formats: 9, sounds: true, mix: false, running: true }).map(({ id }) => id)),
  };
}

/** Comprueba un 409 con su motivo y devuelve sus detalles. */
export async function conflict(promise, reason) {
  const { details } = await fails(promise, 409, 'conflict');
  assert.equal(details.reason, reason);
  return details;
}
