// Reglas sueltas de «Mis clases» (docs/CLASES.md §1): resumen de intentos, orden de lista, límites y consultas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUPS } from '../../shared/constants.js';
import { byName, percent, summarizeAttempts } from '../../server/services/groups/common.js';
import { CHOSEN_MODE_IDS, SOLO_MODE_IDS } from '../../server/services/solo/rules.js';
import { SETTINGS_SCHEMA } from '../../server/services/users.js';
import { createTestContext } from '../helpers.js';

const attempt = (number, correct, extra = {}) => ({ number, correct, total: 10, late: 0, finishedAt: number * 1000, ...extra });

test('resumen de intentos: la nota es la mejor (la primera si empatan) y uno a medias no la cambia', () => {
  assert.deepEqual(summarizeAttempts([]), { status: 'pending', best: null, delivered: null, open: null, attempts: 0, firstPct: null, bestPct: null });
  const open = attempt(1, 3, { finishedAt: null });
  assert.deepEqual((({ status, firstPct, bestPct, attempts }) => [status, firstPct, bestPct, attempts])(summarizeAttempts([open])), ['started', null, null, 1]);
  const s = summarizeAttempts([attempt(1, 4), attempt(2, 9), attempt(3, 9), attempt(4, 10, { finishedAt: null })]);
  assert.deepEqual([s.status, s.best.number, s.firstPct, s.bestPct, s.attempts, s.open.number], ['done', 2, 40, 90, 4, 4]);
  assert.deepEqual([percent(0, 0), percent(1, 3), percent(5, 5)], [null, 33, 100]);
  // Los medios justos suben: 23 de 40 es 57,5 (con decimales a medias salía 57).
  assert.deepEqual([percent(23, 40), percent(57, 200), percent(1, 8)], [58, 29, 13]);
});

test('orden de lista: por el nombre en clase o, si no, por el apodo; sin mirar tildes ni mayúsculas y con números', () => {
  const list = [{ username: 'zeta' }, { alias: '10', username: 'a' }, { alias: 'Óscar', username: 'b' }, { alias: '2', username: 'c' }, { username: 'nora' }];
  assert.deepEqual([...list].sort(byName).map((m) => m.alias ?? m.username), ['2', '10', 'nora', 'Óscar', 'zeta']);
});

test('los deberes no son un modo que elija el jugador', () => {
  assert.ok(SOLO_MODE_IDS.includes('homework'));
  assert.deepEqual(SOLO_MODE_IDS.filter((mode) => !CHOSEN_MODE_IDS.includes(mode)), ['homework']);
  assert.throws(() => SETTINGS_SCHEMA.lastMode.parse('homework', 'modo'));
  assert.equal(SETTINGS_SCHEMA.lastMode.parse('daily', 'modo'), 'daily');
});

test('listados y seguimiento: el número de consultas no depende de cuántos alumnos ni deberes haya', async (t) => {
  const { services, db, createUser, close } = await createTestContext();
  t.after(close);
  const teacher = createUser();
  services.users.setTeacher(teacher.id, true);
  const group = services.groups.create(teacher.id, { name: 'Grande' });
  const fill = (students, homework) => {
    for (let i = 0; i < students; i++) {
      const user = createUser();
      services.groups.join(user, group.code, '127.0.0.1');
      services.activity.recordAnswer({ userId: user.id, questionId: 'alfa-1-001', packId: 'alfa', difficulty: 1, correct: true, ms: 1, mode: 'classic' });
    }
    const add = db.prepare(`INSERT INTO homework (group_id, title, difficulty, question_count, due_day, created_at, pack_ids, packs, question_ids, questions)
      VALUES (?, 'T', 1, 5, '2099-01-01', 0, '["alfa"]', '[]', '[]', '[]')`);
    for (let i = 0; i < homework; i++) add.run(group.id);
  };
  // Cuenta las ejecuciones de sentencias preparadas envolviendo all/get de su prototipo.
  const proto = Object.getPrototypeOf(db.prepare('SELECT 1'));
  const countQueries = (work) => {
    const originals = { all: proto.all, get: proto.get };
    let n = 0;
    for (const name of ['all', 'get']) proto[name] = function counted(...args) { n += 1; return originals[name].apply(this, args); };
    try { work(); } finally { Object.assign(proto, originals); }
    return n;
  };
  const work = () => {
    services.groups.members(group.id);
    services.homework.rowsOfGroup(group.id);
    services.groupProgress.progress(teacher.id, group.id, 30);
    services.groups.list(teacher.id);
  };
  fill(2, 2);
  const small = countQueries(work);
  fill(GROUPS.maxMembers - 2, 38);
  assert.equal(services.groups.members(group.id).length, GROUPS.maxMembers);
  assert.equal(countQueries(work), small);
  assert.ok(small > 0 && small <= 12, `consultas: ${small}`);
  assert.equal(services.homework.rowsOfGroup(group.id)[0].memberCount, GROUPS.maxMembers);
});
