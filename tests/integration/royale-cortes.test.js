// Lo que pasa cuando la red o el servidor fallan en plena batalla (docs/ROYALE-EN-LINEA.md §4): una conexión que se queda muda sin cerrarse y un servidor que se para de golpe.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { en } from '../../shared/royale/arbol.js';
import { newClass } from '../deberes-kit.js';
import { arbol, conecta, hasta, juegan, muere, servidorEnLinea } from '../royale-linea-kit.js';

const LARGA = { timeout: 90_000 };
/** Un cable hasta el servidor. `calla()`: lo que va por él deja de pasar, sin cerrarse, y lo nuevo sí pasa: como un router que se queda tonto. */
async function cable(t, srv) {
  const pares = new Set(), cuenta = { abiertas: 0 }, puerta = net.createServer((aqui) => {
    const alli = net.connect(new URL(srv.wsUrl).port, '127.0.0.1'), par = { mudo: false, aqui, alli }; pares.add(par); cuenta.abiertas++;
    for (const [de, a] of [[aqui, alli], [alli, aqui]]) { de.on('data', (d) => { if (!par.mudo) a.write(d); }); de.on('error', () => {}); de.on('close', () => { if (!par.mudo) a.destroy(); }); }
  });
  await new Promise((bien) => { puerta.listen(0, '127.0.0.1', bien); });
  t.after(() => { for (const { aqui, alli } of pares) { aqui.destroy(); alli.destroy(); } puerta.close(); });
  return { cuenta, calla() { for (const par of pares) par.mudo = true; }, srv: { ...srv, wsUrl: srv.wsUrl.replace(/:\d+/, `:${puerta.address().port}`) } };
}

test('una conexión que se queda muda sin avisar: se nota en segundos, se abre otra y la batalla sigue', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { students } = await newClass(srv, { people: 2 }), hilo = await cable(t, srv);
  const ana = await conecta(hilo.srv, students[0]), leo = await conecta(srv, students[1]), partido = await juegan(srv, ana, leo);
  await partido.hasta(60); const abiertas = hilo.cuenta.abiertas; hilo.calla();
  await hasta(() => hilo.cuenta.abiertas > abiertas, 'que abra otra conexión', 12_000);
  const van = Math.max(...partido.ticks()); await partido.hasta(van + 120);
  assert.deepEqual(partido.lados.map(({ cosas }) => cosas), [[], []], 'nadie ha perdido por esto');
});

test('también sin jugar: quien solo mira la sala pregunta de vez en cuando si hay alguien', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { students } = await newClass(srv, { people: 1 }), hilo = await cable(t, srv);
  await conecta(hilo.srv, students[0]); const { abiertas } = hilo.cuenta; hilo.calla();
  await hasta(() => hilo.cuenta.abiertas > abiertas, 'que abra otra conexión', 25_000);
});

test('el servidor muere de golpe en plena batalla: los dos se enteran, nadie gana y el mazo de guerra vuelve', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), { group, students } = await newClass(srv, { people: 2 }), linea = srv.services.royaleLinea;
  const gente = await Promise.all(students.map((x) => conecta(srv, x))), partido = await juegan(srv, ...gente), { codigo } = gente[0].saludo;
  await partido.hasta(60);
  // Como si fuera de guerra: su batalla de hoy, apuntada al empezar
  const { GUERRA } = await import('../../server/royale/motor.js'), now = srv.ctx.now(), semana = GUERRA.weekKey(GUERRA.weekOf(now)), { uid } = gente[0], sala = partido.sala.split('/')[2];
  const antes = { n: 'Nora', w: GUERRA.weekOf(now), p: 50, b: 1, d: GUERRA.dayOf(now), db: 1, dk: { 2: 'otra' }, ld: 2, lr: 'otra', at: now };
  const pon = srv.db.prepare('INSERT INTO royale_nodos (group_id, ruta, json, updated_at) VALUES (?, ?, ?, 1)'), yaEsta = linea.aulas.get(group.id); yaEsta.guarda.vacia();
  pon.run(group.id, `clanWar/${codigo}/${semana}`, JSON.stringify({ c1: { [uid]: GUERRA.startRecord(antes, { room: sala, deck: 1, day: antes.d, ts: now }) } }));
  muere(srv, group.id);
  await hasta(() => partido.lados.every(({ cosas }) => cosas.includes('perdida')), 'que los dos lo sepan', 20_000);
  assert.ok(partido.lados.every(({ motor }) => !motor.state.ended)); assert.equal(srv.db.prepare('SELECT COUNT(*) FROM royale_encargos').pluck().get(), 0, 'no cuenta para nadie');
  const queda = en(arbol(srv, group.id), ['clanWar', codigo, semana, 'c1', uid]);
  assert.deepEqual({ b: queda.b, db: queda.db, p: queda.p, pend: queda.pend, dk: { ...queda.dk } }, { b: 1, db: 1, p: 50, pend: undefined, dk: { 2: 'otra' } });
  assert.equal(await gente[0].sesion.pendingStatus(codigo, sala), 'gone', 'y al recargar se sabe que fue un fallo nuestro');
});
