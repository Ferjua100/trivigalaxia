// Deberes nuevos (docs/DEBERES.md): junta las piezas de services/assignments/ y las enseña en ctx.services.assignments. Aquí no hay
// lógica: cada archivo es de su parte (§22.2) y las firmas de abajo son el acuerdo entre todas. Si un archivo de la carpeta falta o no
// carga, el cargador se salta este servicio entero: por eso están todos desde el primer día.
import { createAccess } from './assignments/common.js';
import { createRecipe } from './assignments/recipe.js';
import { createBuild } from './assignments/build.js';
import * as tailor from './assignments/tailor.js';
import { createTexts } from './assignments/texts.js';
import { createWords } from './assignments/words.js';
import { createManage } from './assignments/manage.js';
import { createPlans } from './assignments/plans.js';
import * as calendar from './assignments/calendar.js';
import { createSearch } from './assignments/search.js';
import { createStart } from './assignments/start.js';
import { createSubgroups } from './assignments/subgroups.js';
import { createPlay } from './assignments/play.js';
import { createFinish } from './assignments/finish.js';
import { createStudent } from './assignments/student.js';
import { createReview } from './assignments/review.js';
import { createGoal } from './assignments/goal.js';
import { createNotices } from './assignments/notices.js';
import { createCalc } from './assignments/calc.js';
import { createReport } from './assignments/report.js';
import * as insight from './assignments/insight.js';
import { createPeople } from './assignments/people.js';
import { createBoard } from './assignments/board.js';
import { createCsv } from './assignments/csv.js';

const FACTORIES = {
  access: createAccess, texts: createTexts, calc: createCalc,
  recipe: createRecipe, build: createBuild, words: createWords, manage: createManage, plans: createPlans, search: createSearch, start: createStart, subgroups: createSubgroups,
  play: createPlay, finish: createFinish, student: createStudent, review: createReview, goal: createGoal, notices: createNotices,
  report: createReport, people: createPeople, board: createBoard, csv: createCsv,
};

export default function createAssignments(ctx) {
  /** Todas las piezas. Cada una recibe este objeto y mira en él al LLAMAR, no al crearse. */
  const parts = { tailor, calendar, insight };
  for (const [name, create] of Object.entries(FACTORIES)) parts[name] = create(ctx, parts);

  return {
    /** Las piezas enteras, para las rutas y las pruebas. Quien venga de fuera de los deberes usa solo lo de abajo. */
    parts,

    // ───────── lo que usa el resto del juego (§22.2, «Interfaces»): estas firmas no se cambian ─────────
    recipe: parts.recipe,                                                                     // check(user, recipe, { draft })
    build: (user, recipe, options) => parts.build.build(user, recipe, options),               // { groupId, rnd } → { tasks, people, minutes, warnings }
    enroll: (groupId, userId) => parts.manage.enroll(groupId, userId),
    leave: (groupId, userId) => parts.manage.leave(groupId, userId),
    pendingCount: (userId) => parts.student.pendingCount(userId),
    forStudent: (userId) => parts.student.forStudent(userId),
    play: { ...parts.play, reviewSetup: (userId, assignmentId) => parts.review.reviewSetup(userId, assignmentId) },
    finishTask: (userId, taskId, result) => parts.finish.finishTask(userId, taskId, result),
    goal: parts.goal,                                                                         // tick(day)
    similar: (id, options) => parts.review.similar(id, options),                              // { exclude } → id | null
    calc: parts.calc,
  };
}
