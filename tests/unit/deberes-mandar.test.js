// Mandar deberes (docs/DEBERES.md §14.1 a §14.5): lo que la pantalla decide sin navegador. Lo que dice siempre el botón, el tope de 40, los contenidos
// de Mates y Lengua, el orden de las paradas, los avisos de uno en uno, cuándo se guarda un borrador y la lista de la clase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
const M = await import('../../public/js/views/mis-clases/mandar/estado.js');
const FIXTURE = JSON.parse(readFileSync(new URL('../fixtures/deberes-api.json', import.meta.url), 'utf8'));
const start = FIXTURE.routes['GET /assignments/start'].body, base = start.recipe;
const mates = (more) => M.questionsTask(['mates'], 10, more), withTasks = (...tasks) => ({ ...base, tasks });

test('el botón dice siempre a quién, para cuándo y a cuánta gente', () => {
  assert.deepEqual(M.sendButton({ recipe: base, start }), { label: 'Mandar a 3.º B', sub: 'Pon algo primero', disabled: true });
  assert.deepEqual(M.sendButton({ recipe: withTasks(mates()), start }), { label: 'Mandar a 3.º B', sub: 'Para el viernes 15 · 8 personas', disabled: false });
  const two = { ...withTasks(mates()), groupIds: [4, 7] };
  assert.deepEqual(M.sendButton({ recipe: two, start }), { label: 'Mandar a 3.º B y 4.º A', sub: 'Para el viernes 15 · 31 personas', disabled: false });
  const some = (userIds, subgroupIds = []) => ({ ...withTasks(mates()), audience: { kind: 'some', userIds, subgroupIds } }), [one, other] = start.people;
  assert.deepEqual(M.sendButton({ recipe: some([]), start, pick: 'group' }), { label: 'Mandar', sub: 'Elige un grupo', disabled: true });
  assert.deepEqual(M.sendButton({ recipe: some([]), start }), { label: 'Mandar', sub: 'Elige a quién', disabled: true });
  assert.deepEqual(M.sendButton({ recipe: some([one.userId]), start }), { label: `Mandar a ${one.alias}`, sub: 'Para el viernes 15 · 1 persona', disabled: false });
  assert.equal(M.sendButton({ recipe: some([one.userId, other.userId]), start }).label, 'Mandar a 2 personas');
  assert.equal(M.sendButton({ recipe: some([], [start.subgroups[0].id]), start }).label, 'Mandar al grupo');
  assert.equal(M.sendButton({ recipe: withTasks(mates()), start, editing: true }).label, 'Guardar los cambios');
  const rest = { ...withTasks(mates()), audience: { kind: 'rest' } };
  assert.deepEqual(M.sendButton({ recipe: rest, start, sentTo: [one.userId, other.userId] }), { label: 'Mandar a los demás', sub: 'Para el viernes 15 · 6 personas', disabled: false });
});

test('un crucigrama con tus palabras a medias se queda puesto, pero no se manda', () => {
  const row = (word, clue = 'algo') => ({ word, clue }), task = (words) => ({ kind: 'crossword', words, secret: '', auto: true, map: 'barrio', clues: 'auto', seed: 1 });
  const half = task([row('MESETA'), row('VALLE'), row('CABO', '')]), whole = task(['MESETA', 'VALLE', 'CABO', 'ISLA'].map((word) => row(word)));
  assert.deepEqual([half, whole, mates()].map(M.unfinished), [true, false, false]);
  assert.deepEqual(M.sendButton({ recipe: withTasks(mates(), half), start }), { label: 'Mandar a 3.º B', sub: 'Al crucigrama le falta algo', disabled: true });
  assert.equal(M.sendButton({ recipe: withTasks(mates(), whole), start }).disabled, false);
  assert.ok(M.minutesFor(withTasks(whole), start, { letters: 0 }) >= 1, 'cuentan las palabras, no las letras de la secreta');
});

test('programados: el botón dice cuándo y las preguntas se eligen al salir', () => {
  const recipe = withTasks(mates({ pool: ['mates-1-001'] })), week = { repeat: 'week', days: [1], at: '14:00', weekday: 5, untilDay: '2027-06-20' };
  assert.deepEqual(M.sendButton({ recipe, start, schedule: week }), { label: 'Programar todos los lunes', sub: 'Para el viernes · 8 personas', disabled: false });
  assert.equal(M.sendButton({ recipe, start, schedule: { ...week, days: [3, 1] } }).label, 'Programar los lunes y miércoles');
  assert.equal(M.sendButton({ recipe, start, schedule: { ...week, days: [] } }).disabled, true);
  assert.equal(M.sendButton({ recipe, start, schedule: { ...week, repeat: 'once' } }).label, 'Programar a 3.º B');
  const body = M.planBody(recipe, { ...week, days: [3, 1] });
  assert.deepEqual([body.kind, body.repeat, body.days, body.at, body.untilDay, body.recipe.due], ['schedule', 'week', [1, 3], '14:00', '2027-06-20', { weekday: 5 }]);
  assert.equal(body.recipe.tasks[0].pool, null);
  assert.equal(M.scheduleText(week, start.today), 'Los lunes a las 14:00, para el viernes. Preguntas nuevas cada vez.');
  assert.equal(M.scheduleText({ ...week, repeat: 'once' }, start.today), 'Salen mañana a las 14:00, para el viernes 15.');
  assert.equal(M.nextOut({ days: [7], at: '14:00' }, '2027-01-10', '15:00'), '2027-01-17', 'el de hoy, si ya ha pasado la hora, es el de la semana que viene');
  assert.deepEqual([M.untilJune('2027-01-10'), M.untilJune('2027-09-10')], ['2027-06-20', '2028-06-20']);
  assert.equal(M.dueAfter('2027-01-15', 5), '2027-01-22', 'los de un viernes no son para el mismo viernes');
});

test('entre todas las paradas caben 40 y cinco paradas; un crucigrama, uno', () => {
  let recipe = base;
  for (const pack of ['mates', 'lengua', 'ingles']) ({ recipe } = M.addTask(recipe, M.questionsTask([pack], 15)));
  assert.deepEqual(recipe.tasks.map((t) => t.count), [15, 15, 10], 'la última entra con lo que cabe');
  assert.match(M.addTask(recipe, mates()).refused, /40/);
  assert.deepEqual(M.countsFor(recipe, 2, start), [5, 10]);
  const cruci = { kind: 'crossword', secret: 'SOL' }, one = M.addTask(recipe, cruci).recipe;
  assert.equal(one.tasks.length, 4, 'el crucigrama no gasta preguntas');
  assert.match(M.addTask(one, cruci).refused, /crucigrama/);
  assert.match(M.addTask(withTasks(...Array.from({ length: 5 }, () => mates({ count: 5 }))), mates({ count: 5 })).refused, /5 paradas/);
  assert.equal(base.tasks.length, 0, 'una receta no se cambia nunca en el sitio');
});

test('contenidos: 10 si hay 10 o más del curso, solo 5 si hay de 5 a 9', () => {
  const at = (concept, difficulty = null) => M.countsFor(withTasks(mates({ concept, difficulty, count: 5 })), 0, start);
  assert.deepEqual(at('fracciones'), [5, 10]);
  assert.deepEqual(at('numeracion', [4]), [5]);
  assert.equal(start.packs.some((p) => p.concepts?.some((c) => c.id === 'otras')), false);
  assert.equal(M.taskName(mates({ concept: 'fracciones' }), start), 'Matemáticas · Fracciones');
});

test('ordenar: cada parada cambia de sitio y fuera de la lista no pasa nada', () => {
  const recipe = withTasks(mates(), M.calcTask(), M.mistakesTask()), kinds = (r) => r.tasks.map((t) => t.kind);
  assert.deepEqual(kinds(M.moveTask(recipe, 0, 2)), ['calc', 'mistakes', 'questions']);
  assert.deepEqual(kinds(M.moveTask(recipe, 2, 1)), ['questions', 'mistakes', 'calc']);
  assert.equal(M.moveTask(recipe, 0, -1), recipe);
  assert.equal(M.moveTask(recipe, 2, 3), recipe);
});

test('cambiar una pregunta: la nueva entra en su hueco y las demás no se mueven', () => {
  assert.deepEqual(M.refill(['a', 'b', 'c'], ['a', 'c', 'x']), ['a', 'x', 'c']);
  assert.deepEqual(M.refill(['a', 'b'], ['a', 'b', 'x']), ['a', 'b', 'x']);
  assert.deepEqual(M.setCount(mates({ pool: ['a', 'b', 'c', 'd', 'e', 'f'] }), 5).pool, ['a', 'b', 'c', 'd', 'e']);
});

test('los avisos, de uno en uno, y el que ya se ha leído no vuelve', () => {
  const warnings = [{ code: 'repeated', text: 'r' }, { code: 'sent_before', text: 's' }, { code: 'no_school', text: 'n' }];
  assert.equal(M.oneWarning(warnings).code, 'no_school');
  assert.equal(M.oneWarning(warnings, { hidden: new Set(['no_school']) }).code, 'sent_before');
  assert.equal(M.oneWarning([], { minutes: 5, grade: 3 }), null);
  assert.match(M.oneWarning([], { minutes: 40, grade: 3 }).text, /^Unos 40 minutos\. Para 3\.º es bastante\.$/);
});

test('un planeta tocado y nada más no deja borrador; lo demás, sí', () => {
  assert.equal(M.keepsDraft(base, false), false);
  assert.equal(M.keepsDraft(withTasks(mates()), false), false);
  assert.equal(M.keepsDraft(withTasks(mates()), true), true);
  assert.equal(M.keepsDraft(withTasks(mates(), M.calcTask()), false), true);
  assert.equal(M.keepsDraft(withTasks(M.pickedTask([{ id: 'mates-1-001', packId: 'mates' }])), false), true);
});

test('fechas y textos', () => {
  assert.deepEqual(['2027-01-10', '2027-01-11', '2027-01-15', '2027-03-01'].map((d) => M.dueText(d, start.today)), ['hoy', 'mañana', 'el viernes 15', 'el lunes 1 de marzo']);
  assert.deepEqual(M.dueOptions(start, start.today).at(-1), { value: 'otro', label: 'Otro día', sub: 'hoy' });
  const [january] = M.monthsOf(start.today, [{ day: '2027-01-20', name: 'Fiesta' }]), cells = january.weeks.flat().filter(Boolean);
  assert.deepEqual([january.title, january.weeks.every((w) => w.length === 7), cells.find((c) => c.day === '2027-01-09').off, cells.find((c) => c.day === '2027-01-20').name], ['enero de 2027', true, true, 'Fiesta']);
  assert.equal(M.difficultyText(mates(), { grade: 3, tailored: false }), 'Media · la de 3.º');
  assert.equal(M.difficultyText(mates({ difficulty: [2, 3] }), { grade: 3, tailored: false }), '5 medias y 5 difíciles');
  assert.equal(M.difficultyText(mates(), { grade: 3, tailored: true }), 'A medida');
  assert.equal(M.calcText({ ...M.calcTask(), ops: ['resta', 'tablas'], tables: [7], carry: true }, 3), 'Restas y tabla del 7, solo llevando');
  assert.equal(M.sidesText([{ side: 'easier' }, { side: 'same' }, { side: 'same' }, { side: 'harder' }]), '1 con más fáciles · 2 como su curso · 1 con más difíciles');
  assert.equal(M.neutralNames(['Cometa', 'Luna']).length, 2);
});
