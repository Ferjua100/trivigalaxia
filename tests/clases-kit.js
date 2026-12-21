// Utilidades de los tests de «Mis clases» (tests/**/clases-*.test.js).
import { addDays, gameDay } from '../server/lib/dates.js';
import { fails, ok, sendAnswer } from './solo-kit.js';

/** Día de juego del servidor de pruebas, más `days`. */
export const dayIn = (srv, days = 0) => addDays(gameDay(srv.ctx.now()), days);

/** Registra una cuenta y la hace de profe. */
export async function newTeacher(srv) {
  const teacher = await srv.registerUser();
  srv.services.users.setTeacher(teacher.id, true);
  return teacher;
}

/** Crea una clase por la API. */
export const newGroup = async (teacher, body = {}) => (await ok(teacher.client.post('/api/groups', { name: '3.º B', ...body }))).group;

/** Un alumno nuevo que entra en la clase con su código. */
export async function newStudent(srv, group) {
  const student = await srv.registerUser();
  if (group) await ok(student.client.post('/api/groups/join', { code: group.code }));
  return student;
}

/** Prepara y manda unos deberes a una clase. */
export async function sendHomework(srv, teacher, group, { packIds = ['alfa'], difficulty = 1, count = 5, dueIn = 3, ...rest } = {}) {
  const { questions } = await ok(teacher.client.post('/api/groups/homework/preview', { packIds, difficulty, count }));
  const { homework } = await ok(teacher.client.post('/api/groups/homework', {
    groupIds: [group.id], title: 'Tarea', packIds, difficulty, questionIds: questions.map((q) => q.id), dueDay: dayIn(srv, dueIn), ...rest,
  }));
  return homework[0];
}

/** Empieza (o sigue) unos deberes. */
export const startHomework = (student, homework) => ok(student.client.post('/api/games', { mode: 'homework', homeworkId: homework.id }));

/**
 * Contesta `count` preguntas desde la que hay en juego (por defecto, hasta terminar). `decide(n)` dice si acierta la n-ésima.
 * Devuelve { body: última respuesta, ids: preguntas contestadas }.
 */
export async function answerSome(student, game, { count = Infinity, decide = () => true } = {}) {
  let body = game;
  const ids = [];
  while (body.question && ids.length < count) {
    ids.push(body.question.id);
    body = await ok(sendAnswer(student.client, body.question, decide(ids.length), { advance: true }));
  }
  return { body, ids };
}

/** Empieza y termina unos deberes de una vez. */
export async function doHomework(student, homework, decide) {
  return answerSome(student, await startHomework(student, homework), { decide });
}

export const abandon = (student) => ok(student.client.post('/api/games/current/abandon'));
export const mine = (student) => ok(student.client.get('/api/groups/mine'));
export const wallet = (srv, student) => srv.services.users.getWallet(student.id);
export { fails, ok };
