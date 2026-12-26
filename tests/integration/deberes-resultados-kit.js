// Lo que comparten las pruebas de «seguir» (resultados, personas y pizarra): una clase con deberes hechos de verdad en las tablas, por la API.
import { startTestServer } from '../helpers.js';
import { newClass, putAssignment, putWork, setPerson, finishAll, itemsOf } from '../deberes-kit.js';

/** Una clase de `people` personas con cuenta docente y su cliente. */
export async function classroom(t, { people = 6, grade = 3, options = {} } = {}) {
  const srv = await startTestServer(options);
  t.after(() => srv.close());
  const klass = await newClass(srv, { people, grade }), { client } = klass.teacher;
  return { srv, klass, client, students: klass.students };
}
/** Una parada de cálculo con la lista de cuentas que se quiera: { text: 'a − b' } exacto. */
export const SUBS = { kind: 'calc', ops: ['resta'], tables: [], count: 10, step: 3 };

/** Hace la parada contestando a mano: `reply(op, i)` da lo que escribe en cada una. */
export function answerCalc(srv, assignment, task, student, reply, { ms = 6000, at = srv.ctx.now() } = {}) {
  const answers = itemsOf(srv, assignment, task, student).map((item, i) => { const answer = String(reply(item.op, i)); return { id: item.id, answer, correct: Number(answer) === item.op.result, ms }; });
  const id = putWork(srv, assignment, task, student, { at });
  srv.db.prepare('UPDATE assignment_work SET answers = ?, correct = ? WHERE id = ?').run(JSON.stringify(answers), answers.filter((one) => one.correct).length, id);
  return id;
}
/** Olvida quitar la decena que abrió: 42 − 17 = 35. */
export const forgetsTen = ({ a, b }) => { const n = String(a).length; let out = 0; for (let i = 0; i < n; i += 1) { const x = Math.floor(a / 10 ** i) % 10, y = Math.floor(b / 10 ** i) % 10; out += ((x < y ? x + 10 : x) - y) * 10 ** i; } return out; };

export { newClass, putAssignment, putWork, setPerson, finishAll };
