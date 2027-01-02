// Operation Royale, lo del profe (docs/ROYALE.md §4): en su cuenta está todo abierto y no se apunta nada, y solo él pone a cero la partida de alguien de su clase.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildContent } from '../../royale/src/core/contentLoader.js';
import { crearMotor } from '../../server/royale/motor.js';
import { addStudent, newClass } from '../deberes-kit.js';
import { startTestServer } from '../helpers.js';
import { W1, W2, jugador, manda, partida } from '../royale-kit.js';

const archivos = JSON.parse(readFileSync(new URL('../../public/royale/contenido.json', import.meta.url))), { files } = archivos['manifest.json'];
const contenido = () => buildContent(Object.fromEntries(Object.entries(files).map(([k, f]) => [k, structuredClone(archivos[f])])), archivos['manifest.json']);
const abre = async (t) => { const srv = await startTestServer(); t.after(() => srv.close()); return srv; };
const trae = async (who) => (await who.client.get('/api/royale/save')).body, saldo = (srv, who) => srv.services.wallet.balance(who.id).coins;
const cuantas = (srv, who) => ['royale_saves', 'royale_cuentas', 'wallet_log', 'calc_stats'].map((x) => srv.db.prepare(`SELECT COUNT(*) FROM ${x} WHERE user_id = ?`).pluck().get(who.id));
const ganada = [{ modeId: 'classic', result: 'win', crowns: 3, enemyCrowns: 0, durationSec: 100, mathCorrect: 1, mathWrong: 0, arenaId: 'reino_aprendices', difficulty: 'normal', cardsPlayed: [] }];
/** Una clase con su profe y Ana dentro. */
async function clase(srv) { const profe = await srv.registerUser({ teacher: true }), ana = await srv.registerUser(), suya = await newClass(srv, { people: 0, teacher: profe }); await addStudent(srv, suya, null, ana); return { profe, ana, suya, cero: (quien = profe, a = ana, g = suya) => quien.client.delete(`/api/groups/${g.group.id}/members/${a.id}/royale`) }; }

test('la cuenta de un profe: todas las cartas, mazos, campos, modos, tropas de torre y adornos, sin tutorial', async (t) => {
  const srv = await abre(t), profe = await srv.registerUser({ teacher: true }), { save, nueva: s, cuenta } = await trae(profe), c = contenido(), ids = (x) => x.map(({ id }) => id).sort();
  assert.equal(save, null); assert.equal(cuenta.estado.profe, true); assert.equal(cuenta.estado.saldo, 5000, 'monedas de muestra, para comprar y mejorar'); assert.ok(saldo(srv, profe) < 5000);
  for (const e of Object.values(s.events.byId)) assert.ok(e.balance > 0 && e.claimed.length, 'el evento de estos días, también');
  assert.deepEqual(Object.keys(s.cards).sort(), ids(c.cards)); assert.ok(Object.values(s.cards).every((x) => x.level >= 9 && x.level <= 12));
  assert.equal(s.decks.list.length, 3); for (const m of s.decks.list) { assert.equal(new Set(m).size, 8); assert.ok(m.every((id) => s.cards[id])); }
  assert.deepEqual([...s.arenas.unlocked].sort(), ids(c.arenas)); assert.deepEqual([...s.touchdown.stadiumsUnlocked].sort(), ids(c.touchdown.stadiums));
  assert.deepEqual(Object.keys(s.towerTroops.levels).sort(), ids(c.towerTroops)); assert.deepEqual([...s.cosmetics.owned].sort(), ids(c.cosmetics));
  assert.ok(s.trophies >= Math.max(...c.modes.map((m) => m.unlockTrophies ?? m.trophiesRequired ?? 0))); assert.equal(s.competitive.unlocked, true); assert.ok(s.onlineLeague.unlocked && s.onlineLeague.celebrated, 'y la Liga en línea'); assert.equal(s.flags.tutorialDone, true);
  // un alumno, no: empieza como siempre, diga lo que diga
  const ana = await srv.registerUser(), suya = await trae(ana); assert.equal(suya.cuenta.estado.profe, false); assert.ok(Object.keys(suya.nueva.cards).length < c.cards.length / 2); assert.equal(suya.nueva.trophies, 0);
  const r = await ana.client.put(`/api/royale/save?rev=0&writer=${W1}&seq=1&profe=1`, JSON.stringify({ save: { ...s, profe: true }, ordenes: [], mates: [], cuenta: { estado: { profe: true } } }), { headers: { 'content-type': 'application/octet-stream' } });
  if (r.status === 200) { assert.equal(r.body.cuenta.estado.profe, false); const ya = (await trae(ana)).save; assert.equal(ya.trophies, 0); assert.deepEqual(Object.keys(ya.cards).sort(), Object.keys(suya.nueva.cards).sort()); assert.deepEqual(ya.cosmetics.owned, suya.nueva.cosmetics.owned); } else assert.equal(r.status, 400);
});

test('un profe ni gana ni gasta ni deja nada apuntado, y si tenía partida también la ve abierta y no se le toca', async (t) => {
  const srv = await abre(t), profe = await srv.registerUser(), vieja = partida('Profe', 7); assert.equal((await manda(profe.client, vieja)).status, 200);      // jugó antes de que su cuenta fuera de profe
  srv.db.prepare('UPDATE users SET is_teacher = 1 WHERE id = ?').run(profe.id); const antes = cuantas(srv, profe), tenia = saldo(srv, profe), guardado = srv.db.prepare('SELECT * FROM royale_saves WHERE user_id = ?').get(profe.id), apuntado = srv.db.prepare('SELECT * FROM royale_cuentas WHERE user_id = ?').get(profe.id);
  const yo = await jugador(srv, profe); assert.ok(yo.save.trophies > 5000, 'abierta aunque tuviera una');
  yo.contesta('mul:7x8', 56); assert.ok(yo.hace('batalla', ganada) > 0, 'de muestra'); yo.hace('shop.buy', ['chest_magic_gems']); assert.equal((await manda(profe.client, yo.sobre(), { rev: 1, writer: W2 })).status, 200);
  assert.deepEqual([cuantas(srv, profe), saldo(srv, profe)], [antes, tenia]);
  assert.deepEqual(srv.db.prepare('SELECT * FROM royale_saves WHERE user_id = ?').get(profe.id), guardado); assert.deepEqual(srv.db.prepare('SELECT * FROM royale_cuentas WHERE user_id = ?').get(profe.id), apuntado);
});

test('un alumno no puede empezar de cero: ni con la orden, ni con una partida vacía por encima, ni con una recortada', async (t) => {
  const srv = await abre(t), ana = await srv.registerUser(), yo = await jugador(srv, ana); yo.hace('tutorial.finish', [{ gift: true }]); yo.hace('batalla', ganada); yo.save.stats.playTimeSec = 90; assert.equal((await yo.manda()).status, 200);
  const esta = () => srv.db.prepare('SELECT rev, save FROM royale_saves WHERE user_id = ?').get(ana.id), antes = esta(), { rev } = antes;
  const sobre = yo.sobre(); sobre.ordenes = [{ n: 3, nombre: 'deCero', args: [{}], t: srv.ctx.now(), antes: {}, sobran: [] }]; assert.equal((await yo.manda(sobre)).status, 400);
  const motor = crearMotor(archivos), { stats, ...sin } = structuredClone(yo.save);
  for (const mala of [partida('Ana'), motor.nueva(srv.ctx.now()), { ...motor.nueva(srv.ctx.now()), createdAt: yo.save.createdAt }, { ...sin, stats: {} }, { ...sin, stats: { ...stats, battles: 0 } }]) assert.equal((await manda(ana.client, mala, { rev, writer: W2 })).status, 400);
  assert.deepEqual(esta(), antes); yo.hace('arranque'); assert.equal((await yo.manda()).status, 200, 'y seguir jugando, sí');
  assert.equal((await ana.client.delete(`/api/groups/1/members/${ana.id}/royale`)).status, 403, 'ni por el camino del profe');
});

test('el profe pone a cero la de alguien de su clase: lo de Royale y nada más, y lo de una sola vez no se vuelve a cobrar', async (t) => {
  const srv = await abre(t), { profe, ana, suya, cero } = await clase(srv), leo = await srv.registerUser(); let yo = await jugador(srv, ana);
  assert.deepEqual((await cero()).body, { hecho: false }, 'aún no ha jugado'); assert.equal((await trae(ana)).cero, undefined);
  const cobrado = yo.hace('tutorial.finish', [{ gift: true }]); assert.ok(cobrado >= 30); yo.contesta('mul:7x8', 56); yo.hace('batalla', ganada); assert.equal((await yo.manda()).status, 200);
  const birds = JSON.stringify({ x: 1 }); srv.db.prepare("INSERT INTO birds_saves SELECT user_id, rev, writer, seq, version, ?, updated_at FROM royale_saves WHERE user_id = ?").run(birds, ana.id);
  const tenia = saldo(srv, ana), cuentas = cuantas(srv, ana), yaPagado = JSON.parse(srv.db.prepare('SELECT estado FROM royale_cuentas WHERE user_id = ?').pluck().get(ana.id)).pagos;
  // solo un profe que la tenga en SU clase
  const otro = await srv.registerUser({ teacher: true }), suyas = await newClass(srv, { people: 0, teacher: otro });
  assert.deepEqual([(await cero(ana)).status, (await cero(otro)).status, (await cero(otro, ana, suyas)).status, (await cero(profe, leo)).status, (await srv.client().delete(`/api/groups/${suya.group.id}/members/${ana.id}/royale`)).status], [403, 404, 404, 404, 401]);
  assert.equal((await trae(ana)).save.stats.battles, 1, 'nada de eso la ha tocado');

  const abierta = yo; assert.deepEqual((await cero()).body, { hecho: true });
  const ya = await trae(ana); assert.equal(ya.cero, true); assert.deepEqual([ya.save.stats.battles, ya.save.flags?.tutorialDone ?? false, ya.save.trophies], [0, false, 0]);
  assert.deepEqual([saldo(srv, ana), cuantas(srv, ana)], [tenia, cuentas]); assert.equal(srv.db.prepare('SELECT save FROM birds_saves WHERE user_id = ?').pluck().get(ana.id), birds);
  assert.deepEqual(JSON.parse(srv.db.prepare('SELECT estado FROM royale_cuentas WHERE user_id = ?').pluck().get(ana.id)).pagos, yaPagado);
  // la pestaña que estaba abierta ya no puede guardar la vieja, ni ella ni lo que le quedara por mandar
  abierta.hace('arranque'); for (let i = 0; i < 2; i++) { const r = await abierta.manda(); assert.equal(r.status, 409); assert.equal(r.body.error.details.reason, 'cero'); }
  assert.equal((await trae(ana)).save.stats.battles, 0);
  // empieza otra vez: el tutorial da su cofre, que hace falta para la lección, y no sus monedas
  yo = await jugador(srv, ana, { writer: W2 }); const cofres = yo.save.chests.length; yo.hace('tutorial.grantGift'); assert.ok(yo.save.chests.length > cofres || yo.save.pendingChests.length || Object.keys(yo.save.cards).length); assert.equal(yo.hace('tutorial.finish', [{ gift: true }]), 0);
  const r = await yo.manda(); assert.equal(r.status, 200); assert.equal(r.body.corrige, undefined); assert.equal(saldo(srv, ana), tenia); const sigue = await trae(ana); assert.equal(sigue.cero, undefined, 'se dice una vez'); assert.equal(sigue.save.flags.tutorialDone, true);
});
