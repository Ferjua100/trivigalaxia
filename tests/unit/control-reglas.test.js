// Panel del profe (docs/CONTROL.md §1.1 y §1.2): estado de los interruptores y reglas de dificultad, sin servidor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestContext } from '../helpers.js';
import createControlService, { CONTROL_KEY } from '../../server/services/control.js';
import { adaptiveStep, createAdaptive, highestAllowed } from '../../server/services/adaptive.js';
import { MISSIONS, MISSIONS_BY_ID, isEligible, isPossible, pickMissions, pickReplacement } from '../../server/data/missions.js';

async function setup(t) {
  const base = await createTestContext();
  t.after(() => base.close());
  const profe = await base.createUser();
  const { control } = base.services;
  const saved = () => JSON.parse(base.db.prepare('SELECT value FROM app_kv WHERE key = ?').get(CONTROL_KEY)?.value ?? 'null');
  return { ...base, profe, control, saved, set: (patch) => control.update(profe.id, patch), again: () => createControlService(base.ctx) };
}

test('sin tocar nada todo está encendido y no se guarda nada', async (t) => {
  const { control, saved, services } = await setup(t);
  assert.deepEqual(control.view(), { packsOff: [], modesOff: [], difficultiesOff: [], soundsOff: false, emotesOff: false, messagesOn: false, plansOn: false, globeOn: false, reportsOff: false, clansOff: false });
  assert.equal(control.anyOff(), false);
  assert.equal(control.difficultyLimit(), null);
  assert.equal(control.unlocksPending(), false);
  assert.deepEqual(control.activePacks(), services.packs.list());
  assert.deepEqual([1, 2, 3, 4, 'auto'].map(control.effectiveDifficulty), [1, 2, 3, 4, 'auto']);
  assert.equal(saved(), null);
});

test('apagar y encender: solo las claves enviadas, y sobrevive a un reinicio', async (t) => {
  const { control, set, saved, again, profe } = await setup(t);
  assert.equal(set({ packs: { gamma: false }, modes: { wheel: false }, difficulties: { 4: false } }), true);
  assert.equal(set({ packs: { alfa: false } }), true);
  assert.deepEqual(control.view(), { packsOff: ['alfa', 'gamma'], modesOff: ['wheel'], difficultiesOff: [4], soundsOff: false, emotesOff: false, messagesOn: false, plansOn: false, globeOn: false, reportsOff: false, clansOff: false });
  const restarted = again();
  assert.deepEqual(restarted.view(), control.view());
  assert.equal(saved().updatedBy, profe.id);
  assert.equal(set({ packs: { alfa: true }, modes: { wheel: true }, difficulties: { 4: true } }), true);
  assert.deepEqual(control.view(), { packsOff: ['gamma'], modesOff: [], difficultiesOff: [], soundsOff: false, emotesOff: false, messagesOn: false, plansOn: false, globeOn: false, reportsOff: false, clansOff: false });
  assert.equal(set({ packs: { gamma: false, alfa: true } }), false, 'sin cambios');
  assert.equal(set({}), false);
});

test('siempre queda un planeta gratis, y lo que no se puede apagar no se apaga; un cambio malo no aplica nada', async (t) => {
  const { control, set } = await setup(t);
  set({ packs: { alfa: false } });
  const before = control.view();
  assert.throws(() => set({ packs: { beta: false }, modes: { wheel: false } }), (err) => err.code === 'conflict' && err.status === 409 && err.details.reason === 'last_free_pack');
  for (const patch of [
    { packs: { inventado: false } }, { modes: { classic: false } }, { modes: { homework: false } }, { modes: { class: false } }, { modes: { wheel: 'no' } },
    { difficulties: { 1: false } }, { difficulties: { 5: false } }, { packs: { gamma: false }, difficulties: { 1: false } }, { packs: [] }, { packs: { constructor: false } },
  ]) assert.throws(() => set(patch), { code: 'validation' }, JSON.stringify(patch));
  assert.deepEqual(control.view(), before);
  assert.equal(set({ packs: { alfa: true, beta: false } }), true, 'cambiar uno por otro a la vez sí vale');
});

test('ids guardados que ya no existen: se ignoran sin perderlos; si no queda ningún gratis se encienden', async (t) => {
  const { db, again, set, saved } = await setup(t);
  const store = (value) => db.prepare('INSERT OR REPLACE INTO app_kv (key, value, updated_at) VALUES (?, ?, 0)').run(CONTROL_KEY, value);
  store(JSON.stringify({ packsOff: ['gamma', 'marte', 7], modesOff: ['classic', 'quick'], difficultiesOff: [1, 3] }));
  const control = again();
  assert.deepEqual(control.view(), { packsOff: ['gamma'], modesOff: ['quick'], difficultiesOff: [3], soundsOff: false, emotesOff: false, messagesOn: false, plansOn: false, globeOn: false, reportsOff: false, clansOff: false });
  control.update(1, { packs: { gamma: true } });
  assert.deepEqual(saved().packsOff, ['marte']);
  store(JSON.stringify({ packsOff: ['alfa', 'beta', 'gamma'] }));
  assert.deepEqual(again().view().packsOff, ['gamma']);
  store('esto no es JSON');
  assert.deepEqual(again().view(), { packsOff: [], modesOff: [], difficultiesOff: [], soundsOff: false, emotesOff: false, messagesOn: false, plansOn: false, globeOn: false, reportsOff: false, clansOff: false });
  assert.equal(set({ modes: { wheel: false } }), true);
});

test('dificultad efectiva: la encendida más alta que no supere a la pedida', async (t) => {
  const { control, set } = await setup(t);
  set({ difficulties: { 3: false } });
  assert.deepEqual([1, 2, 3, 4, 'auto'].map(control.effectiveDifficulty), [1, 2, 2, 4, 'auto']);
  assert.throws(() => control.assertDifficulty(3), (err) => err.code === 'locked' && err.status === 403 && err.details.reason === 'difficulty_off');
  assert.doesNotThrow(() => ['auto', 1, 2, 4, undefined].forEach((d) => control.assertDifficulty(d)));
  set({ difficulties: { 2: false, 4: false } });
  assert.deepEqual([1, 2, 3, 4].map(control.effectiveDifficulty), [1, 1, 1, 1]);
  assert.equal(highestAllowed(4, null), 4);
});

test('adaptativa con dificultades apagadas: no las pisa, y saltarse una cuesta los dos escalones', () => {
  const run = (level, answers, allowed, max) => {
    let adaptive = createAdaptive();
    return answers.map((correct) => {
      const step = adaptiveStep(level, adaptive, correct, max, allowed);
      ({ level, adaptive } = step);
      return step.level;
    });
  };
  assert.deepEqual(run(2, Array(7).fill(true), [1, 2, 4]), [2, 2, 2, 2, 2, 4, 4]);
  assert.deepEqual(run(4, [false, false], [1, 2, 4]), [4, 2], 'al bajar se salta la apagada');
  assert.deepEqual(run(2, [false, false, false, false], [1, 3, 4]).at(-1), 1);
  assert.ok(run(1, Array(30).fill(true), [1]).every((level) => level === 1));
  assert.ok(run(2, Array(30).fill(true), [1, 2, 3, 4], 3).every((level) => level <= 3), 'se respeta el tope de la partida');
  // Con todas encendidas, el resultado es el de siempre.
  const answers = [true, true, true, false, false, true, true, true, true, true, true, false, false, false, false];
  assert.deepEqual(run(2, answers, [1, 2, 3, 4]), run(2, answers, null));
});

test('completar preguntas no usa dificultades apagadas, salvo en paquetes propios que no tienen otra cosa', async (t) => {
  const { services, createUser } = await setup(t);
  const { questions, customPacks } = services;
  const pick = (opts) => questions.pickQuestions({ packIds: ['alfa'], difficulty: 1, count: 150, seed: 's', fill: true, ...opts });
  assert.deepEqual([...new Set(pick({}).map((q) => q.d))], [1, 2]);
  assert.equal(pick({ fillOnly: [1] }).length, 100);
  assert.deepEqual([...new Set(pick({ fillOnly: [1, 3] }).map((q) => q.d))], [1, 3]);

  const user = await createUser({ teacher: true });
  const pack = customPacks.create(user.id, { name: 'Solo difíciles' });
  const add = (d, n) => customPacks.addQuestion(user.id, pack.id, { d, t: 'truefalse', q: `Pregunta ${d}-${n} del paquete.`, a: true });
  for (let n = 0; n < 5; n++) add(3, n);
  const own = (fillOnly) => questions.pickQuestions({ userId: user.id, packIds: [`custom:${pack.id}`], difficulty: 1, count: 10, fill: true, fillOnly });
  assert.equal(own([1, 2]).length, 5, 'mejor las apagadas que una partida vacía');
  assert.equal(questions.pickQuestions({ userId: user.id, packIds: [`custom:${pack.id}`, 'alfa'], difficulty: 1, count: 150, fill: true, fillOnly: [1] }).some((q) => q.d === 3), false);
  add(2, 0);
  assert.deepEqual(own([1, 2]).map((q) => q.d), [2], 'si tiene de las encendidas, solo esas');
});

test('misiones: requisitos por modo, imposibles y recambios', () => {
  const profile = { online: true, packs: 8, wrong: 50, crosswords: 3, birds: 3, birdsCan: { tabla: 7, birds: 3, boss: true, hidden: 3 } };
  const allOff = ['timeattack', 'survival', 'adventure', 'daily', 'review', 'quick', 'private'];
  const byMode = { daily: ['d-reto-diario', 'w-reto-3'], adventure: ['d-campana-2', 'd-estrellas-5', 'w-campana-8', 'w-estrellas-15'], survival: ['d-supervivencia-10', 'w-supervivencia-15'], timeattack: ['d-contrarreloj-8'], review: ['d-repaso-1'], quick: ['d-online-1'], private: [], wheel: [],
    crosswords: MISSIONS.filter((m) => m.id.includes('-cruci-')).map((m) => m.id) };
  assert.equal(byMode.crosswords.length, 8);
  const otherTable = (m) => m.requires?.tabla && m.requires.tabla !== 7;
  byMode.birds = MISSIONS.filter((m) => m.id.includes('-birds-') && !otherTable(m)).map((m) => m.id);
  assert.equal(byMode.birds.length, 13);
  for (const [mode, ids] of Object.entries(byMode)) {
    assert.deepEqual(MISSIONS.filter((m) => !otherTable(m) && !isEligible(m, { ...profile, modesOff: [mode] })).map((m) => m.id), ids, mode);
  }
  assert.equal(isEligible(MISSIONS_BY_ID.get('w-online-3'), { ...profile, modesOff: ['quick', 'private'] }), false);
  // Sin nada apagado el reparto es el de siempre.
  for (let i = 0; i < 30; i++) assert.deepEqual(pickMissions('daily', `s${i}`, { ...profile, modesOff: [] }), pickMissions('daily', `s${i}`, profile));
  for (const period of ['daily', 'weekly']) assert.equal(pickMissions(period, 's', { online: false, packs: 1, wrong: 0, modesOff: allOff }).length, 3, 'siempre hay tres que dar');

  const now = { modesOff: [], packIds: ['alfa', 'beta'], wrong: 3 };
  assert.equal(isPossible(MISSIONS_BY_ID.get('d-planetas-3'), [], now), false);
  assert.equal(isPossible(MISSIONS_BY_ID.get('d-planetas-3'), ['gamma'], now), true, 'lo ya contado vale aunque el planeta esté apagado');
  assert.equal(isPossible(MISSIONS_BY_ID.get('d-planetas-3'), ['alfa'], now), false);
  assert.equal(isPossible(MISSIONS_BY_ID.get('d-repaso-1'), [], now), true);
  assert.equal(isPossible(MISSIONS_BY_ID.get('d-repaso-1'), [], { ...now, wrong: 0 }), false);

  const takenIds = ['d-reto-diario', 'd-aciertos-20', 'd-combo-5'];
  const swap = pickReplacement('daily', 's', { ...profile, modesOff: ['daily'] }, { takenIds, canUse: () => true });
  assert.deepEqual(pickReplacement('daily', 's', { ...profile, modesOff: ['daily'] }, { takenIds, canUse: () => true }), swap);
  assert.ok(!['reto', 'aciertos', 'combo'].includes(swap.group));
  assert.equal(pickReplacement('daily', 's', profile, { takenIds, canUse: () => false }), null);
});
