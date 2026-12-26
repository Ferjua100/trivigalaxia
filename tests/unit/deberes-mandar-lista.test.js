// La pestaña «Deberes» de una clase y las hojas pequeñas de mandar (docs/DEBERES.md §14.4 y §14.5): qué va en «Ahora», qué dice cada línea y qué se comprueba antes de guardar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Los módulos de pantalla miran el documento al cargarse: basta con uno que no haga nada, porque aquí solo se prueban las cuentas y los textos.
const none = new Proxy(function none() {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => '' : key === Symbol.iterator ? [][Symbol.iterator].bind([]) : key === 'then' ? undefined : none), apply: () => none, construct: () => none, set: () => true });
for (const name of ['document', 'window', 'localStorage', 'matchMedia', 'addEventListener', 'HTMLElement', 'Element', 'Node']) globalThis[name] ??= none;
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
const at = (name) => import(`../../public/js/views/mis-clases/${name}.js`);
const [list, own, cross, calc, fiestas, course, groups] = await Promise.all(['nuevos-lista', 'mandar/propia', 'mandar/crucigrama', 'mandar/cuentas', 'vacaciones', 'mandar/curso', 'grupos'].map(at));
const TODAY = '2027-01-10', one = (id, dueDay, when, more = {}) => ({ id, kind: 'path', dueDay, when, closed: false, ...more });

test('«Ahora»: lo que está en plazo por fecha y, al final, lo pasado que aún se puede hacer; «Anteriores», del más nuevo al más viejo', () => {
  const { now, past } = list.homeworkList({ now: [one(1, '2027-01-15', 'soon'), one(2, '2027-01-11', 'tomorrow')], past: [one(3, '2027-01-08', 'late'), one(4, '2026-12-10', 'past'), one(5, '2026-12-20', 'past'), one(6, '2027-01-13', 'soon', { closed: true })] });
  assert.deepEqual([now.map((x) => x.id), past.map((x) => x.id)], [[2, 1, 3], [6, 5, 4]]);
  assert.deepEqual(list.homeworkList({}), { now: [], past: [] });
});
test('«Ahora»: lo que viene, por fecha; luego lo pasado, de lo último a lo más viejo; y lo que venció hace más, abajo', () => {
  const got = list.homeworkList({ now: [one(1, '2027-01-04', 'late'), one(2, '2027-01-08', 'late'), one(3, '2027-01-20', 'soon'), one(4, '2027-01-13', 'soon')], past: [one(5, '2026-12-01', 'past'), one(6, '2026-12-20', 'past')] });
  assert.deepEqual([got.now.map(({ id }) => id), got.past.map(({ id }) => id)], [[4, 3, 2, 1], [6, 5]]);
});
test('cada línea dice para cuándo sin reñir, y el globo va con palabras', () => {
  assert.equal(list.whenText(one(1, '2027-01-13', 'soon'), TODAY), 'Para el miércoles 13');
  assert.equal(list.whenText(one(1, '2027-01-08', 'late'), TODAY), 'Eran para el viernes 8. Aún pueden hacerlos');
  assert.equal(list.whenText(one(1, '2026-12-20', 'past'), TODAY), 'Para el 20 de diciembre');
  for (const stage of [0, 1, 2, 3, 4]) assert.doesNotMatch(list.globeText(stage), /\d|%/);
  assert.equal(list.nextText({ state: 'on', nextAt: '2027-01-11 14:00' }, TODAY), 'Próximos: mañana a las 14:00');
  assert.equal(list.nextText({ state: 'paused' }, TODAY), 'En pausa');
});
test('una pregunta propia no se guarda a medias y dice qué falta', () => {
  const full = { t: 'choice', q: '¿Cuánto es 3 × 4?', options: ['12', '7', '10', '14'], good: 0, hint: '', d: 2 };
  assert.ok(own.readOwn(full).question, JSON.stringify(own.readOwn(full)));
  for (const change of [{ q: '' }, { options: ['12', '7', '', ''] }, { options: ['12', '12', '7', '10'] }, { good: null }]) assert.ok(own.readOwn({ ...full, ...change }).missing, JSON.stringify(change));
});
test('la palabra secreta, de 2 a 24 letras', () => {
  assert.ok(!cross.secretProblem('VOLCÁN'));
  for (const bad of ['A', 'X'.repeat(25), '1234']) assert.ok(cross.secretProblem(bad), bad);
});
test('en 1.º no se ofrecen tablas ni divisiones', () => {
  assert.equal(calc.opsFor(1).some((op) => /tablas|division/.test(op)), false);
  assert.ok(calc.opsFor(2).includes('tablas'));
});
test('vacaciones, preguntas y grupos se nombran sin números internos ni niveles', () => {
  assert.equal(fiestas.rangeText({ from: '2027-03-19', to: '2027-03-29' }), '19 a 29 mar');
  assert.match(fiestas.rangeText({ from: '2026-12-22', to: '2027-01-07' }), /^22 dic a 7 ene$/);
  assert.match(course.idText('mates-2-055', new Map([['mates', 'Matemáticas']])), /^Matemáticas · Media/);
  assert.equal(groups.iconOf('Cometa'), 'cometa');
  assert.equal(groups.iconOf('Los de la ventana'), 'estrella');
});
