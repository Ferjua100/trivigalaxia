// El editor de paquetes con tocar el mapa, poner el reloj y pagar, sin pantalla: el borrador (public/js/views/paquetes/borrador.js), lo que se
// propone solo (propuestas.js) y lo que se queda puesto para la pregunta siguiente.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { TEACHER_FORMATS } from '../../shared/formats.js';
import { HAND_MADE } from '../hacer-kit.js';

// En el navegador, /shared y /js cuelgan de la raíz del sitio.
registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
// Los módulos comunes tocan la página al cargarse: aquí no hay, y nada de lo que se prueba la usa.
const nothing = new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => '' : nothing), apply: () => nothing, construct: () => nothing });
for (const name of ['document', 'window', 'location', 'localStorage', 'matchMedia']) globalThis[name] ??= nothing;
const from = (name) => import(`../../public/js/views/paquetes/${name}.js`);
const { blank, keepOf, restore, samePrint, toDraft, toPayload } = await from('borrador');
const { propose } = await from('propuestas');

const map = { map: 'espana', mapName: 'Comunidades', mapWhat: 'comunidad', mapFamily: 'espana', view: { src: '/maps/a.json', w: 100, h: 80, compass: true } };
const said = (t, change) => propose({ ...blank({ t }), ...change });

test('el enunciado y la explicación se proponen a partir de la respuesta', () => {
  const zone = { key: 'aragon', n: 2, name: 'Aragón', x: 50, y: 5 };
  assert.deepEqual(said('tap', { ...map, za: [zone] }), { q: 'Toca Aragón.', x: 'Aragón está al norte del mapa.' });
  assert.equal(said('tap', { ...map, za: [zone, { key: 'cataluna', n: 9, name: 'Cataluña', x: 70, y: 10 }] }).q, 'Toca Aragón o Cataluña.');
  assert.match(said('tap', { ...map, mapFamily: 'planos', za: [zone] }).x, /del plano\.$/);
  assert.equal(said('clock', { ha: ['16:35'] }).q, 'Pon el reloj a las cinco menos veinticinco.');
  assert.deepEqual(said('clock', { cuenta: true, base: '3:30', shift: '25' }), { q: 'Son las tres y media. Pon la hora que será dentro de 25 minutos.', x: '25 minutos después de las tres y media son las cuatro menos cinco.' });
  assert.match(said('clock', { cuenta: true, base: '3:30', shift: '25', antes: true }).q, /que era hace 25 minutos\.$/);
  assert.equal(said('pay', { precio: '3,40' }).q, 'Cuesta 3,40 €. Paga justo.');
  assert.match(said('pay', { precio: '2,60', modo: 'fewest' }).q, /menos monedas posibles/);
  assert.match(said('pay', { precio: '2,60', paga: '5', modo: 'change' }).x, /2,40 €/);
  for (const [t, change] of [['tap', {}], ['tap', map], ['clock', {}], ['clock', { ha: ['25:99'] }], ['pay', {}], ['pay', { precio: '0,87', propia: true, bolsa: [[200, 3]] }], ['write', {}]]) assert.equal(said(t, change).q, '', `${t}: sin respuesta no se propone nada`);
});

test('lo guardado se abre y se vuelve a mandar igual, y abrirlo no cuenta como cambio', () => {
  for (const q of HAND_MADE) {
    const saved = { ...q, id: 7, img: null, snd: null }, draft = toDraft(saved), body = toPayload(draft);
    assert.equal(samePrint(draft), samePrint(restore(JSON.parse(JSON.stringify(draft)))), `${q.id}: recuperado del navegador es el mismo`);
    assert.equal(body.t, q.t);
    if (q.t === 'pay') assert.ok(q.cost ? body.cost && body.paid && body.a === undefined : typeof body.a === 'string', 'el dinero viaja como se escribe: en euros');
    if (q.shift) assert.deepEqual([body.base, Number(body.shift)], [q.base, q.shift]);
  }
  const tap = toDraft({ id: 1, t: 'tap', d: 2, q: 'Toca', map: 'espana', a: ['aragon', 'madrid'], pin: null, look: null, mapView: { src: '/maps/a.json', w: 10, h: 10, pin: null }, correct: [2, 5], names: { 2: 'Aragón', 5: 'Madrid' } });
  assert.deepEqual(tap.za.map((z) => z.name), ['Aragón', 'Madrid']);
  assert.deepEqual((({ map: m, a, pin, look, img }) => ({ m, a, pin, look, img }))(toPayload(tap)), { m: 'espana', a: ['aragon', 'madrid'], pin: null, look: null, img: null });
});

test('la pregunta siguiente conserva el mapa, el tipo de reloj y la forma de pagar, no la respuesta', () => {
  const next = (t, change) => blank({ t, keep: keepOf({ ...blank({ t }), ...change }) });
  const tap = next('tap', { ...map, za: [{ key: 'aragon', n: 2, name: 'Aragón' }], q: 'Toca Aragón.' });
  assert.deepEqual([tap.map, tap.za, tap.q], ['espana', [], '']);
  const clock = next('clock', { face: 'digital', step: 15, ha: ['4:15'] });
  assert.deepEqual([clock.face, clock.step, clock.ha], ['digital', 15, ['']]);
  const pay = next('pay', { modo: 'change', precio: '3', paga: '5' });
  assert.deepEqual([pay.modo, pay.precio], ['change', '']);
  assert.equal(keepOf(blank({ t: 'multiple' })), null);
});

test('un borrador guardado por la versión anterior, sin los campos nuevos, se abre', () => {
  const { map: _, za, face, step, ha, modo, bolsa, ...old } = blank({ t: 'match' });
  const draft = restore(old);
  assert.deepEqual([draft.za, draft.ha, draft.modo], [[], [''], 'exact']);
  for (const t of TEACHER_FORMATS) assert.equal(toPayload({ ...draft, t }).t, t);
});
