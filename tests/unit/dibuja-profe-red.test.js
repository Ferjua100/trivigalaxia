// «Dibuja y adivina»: el profe mira varias mesas a la vez por la misma conexión (eyeOf, en public/js/views/dibuja/red.js). Las láminas de dos mesas se llaman igual: que no se mezclen,
// y que al volver de un corte se pida lo que falta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { WIRE } from '../../shared/clasicos/dibuja/tinta.js';
import { S2C } from '../../shared/clasicos/online.js';

registerHooks({ resolve: (name, context, next) => next(name.startsWith('/shared/') ? new URL(`../..${name}`, import.meta.url).href : name, context) });
const { createRed, eyeOf } = await import('../../public/js/views/dibuja/red.js');

const conexion = () => {
  const on = new Map(), status = new Set(), sent = [];
  return {
    sent, connected: true, send(type, data) { sent.push({ t: type, ...data }); return true; },
    on(type, fn) { if (!on.has(type)) on.set(type, new Set()); on.get(type).add(fn); return () => on.get(type).delete(fn); }, onStatus(fn) { status.add(fn); return () => status.delete(fn); },
    say(msg) { for (const fn of [...(on.get(msg.t) ?? [])]) fn(msg); }, turn(to) { for (const fn of status) fn(to); },
  };
};
const lamina = () => { const l = { log: '', get have() { return l.log.length; }, load(d) { l.log = d; }, feed(at, d) { if (at > l.log.length) return false; l.log = l.log.slice(0, at) + d; return true; } }; return l; };

test('cada mesa, lo suyo; y al volver de un corte se pide lo que falta con su código', () => {
  const ws = conexion(), a = createRed(eyeOf(ws, 'AAAAA')), b = createRed(eyeOf(ws, 'BBBBB')), one = lamina(), two = lamina();
  a.watch('1.0', one); b.watch('1.0', two);
  assert.deepEqual(ws.sent.map(({ t, code, sheet }) => [t, code, sheet]), [[WIRE.get, 'AAAAA', '1.0'], [WIRE.get, 'BBBBB', '1.0']]);
  ws.say({ t: WIRE.put, code: 'AAAAA', sheet: '1.0', at: 0, d: 'hola' });
  ws.say({ t: WIRE.put, code: 'BBBBB', sheet: '1.0', at: 0, d: 'adiós' });
  ws.say({ t: WIRE.put, code: 'AAAAA', sheet: '1.0', at: 4, d: '!' });
  assert.deepEqual([one.log, two.log], ['hola!', 'adiós']);
  ws.sent.length = 0;
  ws.turn('reconnecting'); ws.turn('open');
  assert.equal(ws.sent.length, 0, 'hasta que el servidor no sabe quién es, nada');
  ws.say({ t: S2C.classAll, group: 1, tables: [], people: [] });
  assert.deepEqual(ws.sent.map(({ code, have }) => [code, have]), [['AAAAA', 5], ['BBBBB', 5]]);
  a.destroy(); b.destroy();
});
