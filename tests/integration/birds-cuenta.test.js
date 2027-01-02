// Multiplica Birds con la economía de la web (docs/BIRDS.md §6), contra el servidor: pagar una sola vez, topes, lo que no puede ser, cofres, adornos, ayudas, interruptor y profe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ADORNOS } from '../../shared/birds/adornos.js';
import { PRECIOS, TOPES_DIA, TROZOS, tiempoMinimo } from '../../shared/birds/economia.js';
import { DESAFIOS, GUARIDAS, LEGENDARIOS, NIVELES } from '../../shared/birds/niveles.js';
import { startTestServer } from '../helpers.js';
import { newTeacher } from '../clases-kit.js';
import { campana, cuentas, juega, resultado, superados } from '../birds-kit.js';

const abre = async (t) => { const srv = await startTestServer(); t.after(() => srv.close()); return srv; };
const ver = async (client) => (await client.get('/api/birds/cuenta')).body.cuenta;
const entra = async (client) => { const r = await client.post('/api/birds/entrar'); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const log = (srv, id) => srv.db.prepare("SELECT COALESCE(SUM(delta), 0) FROM wallet_log WHERE user_id = ? AND reason = 'birds'").pluck().get(id);
const clave = (n) => n.toString(16).padStart(16, '0');
const LIBRES = ADORNOS.filter((x) => !x.camino);

test('un nivel nuevo: paga, abre candados, cuenta para el profe y queda en la cuenta', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser({ grade: 3 }), antes = (await client.get('/api/me')).body.user;
  const { reserva, cuenta } = await entra(client);
  assert.equal(new Set(reserva).size, 5); assert.deepEqual(cuenta.cofres.map((c) => [c.motivo, c.clase]), [['bienvenida', 'gran']]);
  assert.deepEqual((await entra(client)).cuenta.cofres.length, 1, 'el de bienvenida, una vez');
  const r = await juega(srv, client, '1-1', { respuestas: [...cuentas('1-1', 4, 1), { a: 2, b: 3, dicho: 3, falta: 'b', ms: 900 }, { a: 2, b: 7, dicho: 14, candado: true }], bote: 7 });
  assert.equal(r.status, 200); assert.equal(r.pago.vale, true);
  assert.deepEqual([r.pago.monedas, r.pago.xp, r.pago.bien, r.pago.mal, r.pago.nuevo], [15 + 10 + 7, 25 + 15, 5, 1, true]);
  assert.deepEqual(r.pago.partes, [{ que: 'estrellas', monedas: 15 }, { que: 'operaciones', monedas: 10 }, { que: 'bote', monedas: 7 }]);
  assert.deepEqual(r.pago.candados.abiertos, ['acabar', 'ganar', 'calcular']); assert.deepEqual(r.pago.cofres.map((c) => [c.clase, c.dibujo]), [['normal', 'madera']]);
  assert.deepEqual(r.cuenta.estrellas, { '1-1': 3 }); assert.deepEqual(r.cuenta.pajaros, ['red']); assert.equal(log(srv, id), 32);
  const ahora = (await client.get('/api/me')).body.user;
  assert.equal(r.cuenta.monedas, ahora.coins); assert.ok(ahora.coins - antes.coins >= 32); assert.equal(ahora.gems, antes.gems);
  const stats = srv.db.prepare('SELECT SUM(answers) AS n, SUM(correct) AS ok, MIN(level) AS level FROM calc_stats WHERE user_id = ?').get(id);
  assert.deepEqual(stats, { n: 7, ok: 6, level: 3 }, 'todas, también las del candado, con su curso');
  assert.equal(srv.db.prepare("SELECT COUNT(*) FROM calc_facts WHERE user_id = ? AND fact LIKE '1x%'").pluck().get(id), 0, 'las de por 1 no son casillas de «La tabla entera»');
  assert.equal(srv.db.prepare('SELECT COUNT(*) FROM solo_games WHERE user_id = ?').pluck().get(id), 0);
});

test('el mismo resultado: dos veces, desde dos pestañas a la vez y tras un corte; se paga una y se contesta siempre lo mismo', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser(), leo = await srv.registerUser();
  const r = await juega(srv, client, '1-1'), otra = await client.post(`/api/birds/partidas/${r.run}`, r.mandado), foto = srv.db.prepare('SELECT coins, xp FROM users WHERE id = ?').get(id);
  assert.deepEqual(otra.body.pago, r.pago);
  const distinta = await client.post(`/api/birds/partidas/${r.run}`, resultado('1-2')); assert.deepEqual(distinta.body.pago, r.pago, 'con otro contenido tampoco');
  const { run } = (await client.post('/api/birds/partidas', { tipo: 'nivel', nivel: '1-2' })).body; srv.advanceTime(60_000);
  const dos = await Promise.all([1, 2, 3].map(() => client.post(`/api/birds/partidas/${run}`, resultado('1-2'))));
  for (const x of dos) assert.deepEqual(x.body.pago, dos[0].body.pago);
  assert.equal(log(srv, id), 50); assert.equal(srv.db.prepare('SELECT xp FROM users WHERE id = ?').pluck().get(id), foto.xp + 40);
  assert.equal(srv.db.prepare('SELECT SUM(answers) FROM calc_stats WHERE user_id = ?').pluck().get(id), 10);
  // el número de una no le vale a otro, y el de un nivel no sirve para otro
  assert.equal((await leo.client.post(`/api/birds/partidas/${run}`, resultado('1-2'))).status, 404);
  const suyo = (await client.post('/api/birds/partidas', { tipo: 'nivel', nivel: '1-3' })).body.run; srv.advanceTime(60_000);
  assert.equal((await client.post(`/api/birds/partidas/${suyo}`, resultado('1-1'))).status, 400);
  // en otra pestaña ha entrado otra persona
  assert.equal((await leo.client.post(`/api/birds/partidas/${suyo}?user=${id}`, resultado('1-3'))).status, 401);
  assert.equal((await client.post(`/api/birds/partidas/${suyo}?user=${id}`, resultado('1-3'))).body.pago.vale, true, 'y sigue sin gastar');
});

test('sin red: con los números de reserva se cobra al volver, uno por nivel, y dos partidas no caben en el mismo rato', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser(), { reserva } = await entra(client);
  // tres niveles jugados sin red, y se mandan seguidos al volver
  srv.advanceTime(3 * 60_000);
  const manda = (run, n) => client.post(`/api/birds/partidas/${run}`, resultado(n));
  const [a, b, c] = [await manda(reserva[0], '1-1'), await manda(reserva[1], '1-2'), await manda(reserva[2], '1-3')];
  assert.deepEqual([a, b, c].map((x) => x.body.pago.vale), [true, true, true]); assert.equal(log(srv, id), 75);
  assert.match(a.body.reserva[0], /^[0-9a-f]{16}$/); assert.equal(a.body.reserva.length, 1);
  assert.deepEqual((await manda(reserva[0], '1-1')).body.pago, a.body.pago);
  // en diez segundos no se han jugado otras dos, ni con números guardados de antes
  const ya = await manda(reserva[3], '1-4'), no = [];
  assert.equal(ya.body.pago.vale, true);
  for (const run of [reserva[4], a.body.reserva[0], b.body.reserva[0]]) no.push((await manda(run, '1-5')).body.pago.motivo);
  assert.ok(no.includes('tiempo'), no.join());
  assert.equal((await manda('f'.repeat(16), '1-5')).status, 404);
});

test('sin red: lo pendiente se puede mandar a mitad de otro nivel o después, y valen los dos', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser(), { reserva } = await entra(client), justo = tiempoMinimo(5) + 1000;
  const manda = async (run, n) => (await client.post(`/api/birds/partidas/${run}`, resultado(n))).body.pago, empieza = async (n) => (await client.post('/api/birds/partidas', { tipo: 'nivel', nivel: n })).body.run;
  srv.advanceTime(justo);                                                     // 1-1, sin red
  const dos = await empieza('1-2'); srv.advanceTime(justo / 2); assert.equal((await manda(reserva[0], '1-1')).vale, true); srv.advanceTime(justo / 2); assert.equal((await manda(dos, '1-2')).vale, true);
  srv.advanceTime(justo);                                                     // 1-3, sin red
  const cuatro = await empieza('1-4'); srv.advanceTime(justo); const primero = await manda(cuatro, '1-4');
  assert.equal(primero.motivo, 'cerrado', 'aún no había llegado el 1-3, y se le dice cuál falta'); assert.equal(primero.falta, '1-3');
  assert.equal((await manda(reserva[1], '1-3')).vale, true); assert.equal(log(srv, id), 75);
});

test('dos pestañas con dos partidas a la vez: cuenta la que cabe', async (t) => {
  const srv = await abre(t), { client } = await srv.registerUser(), abreUna = async () => (await client.post('/api/birds/partidas', { tipo: 'nivel', nivel: '1-1' })).body.run;
  const [a, b] = [await abreUna(), await abreUna()]; srv.advanceTime(tiempoMinimo(5) + 1000);
  const uno = (await client.post(`/api/birds/partidas/${a}`, resultado('1-1'))).body.pago, dos = (await client.post(`/api/birds/partidas/${b}`, resultado('1-1'))).body.pago;
  assert.equal(uno.vale, true); assert.deepEqual([dos.vale, dos.motivo, dos.monedas], [false, 'tiempo', 0]);
});

test('lo que no puede ser no paga ni apunta nada, y no es un error: nivel cerrado, tiempo imposible y cuentas de otro nivel', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser();
  const cerrado = await juega(srv, client, '1-3');
  assert.equal(cerrado.status, 200); assert.deepEqual([cerrado.pago.vale, cerrado.pago.motivo, cerrado.pago.falta, cerrado.pago.monedas], [false, 'cerrado', '1-1', 0]); assert.match(cerrado.pago.frase, /supera antes el nivel 1-1/);
  const rapida = await juega(srv, client, '1-1', {}, { ms: tiempoMinimo(5) - 2000 }); assert.equal(rapida.pago.motivo, 'tiempo');
  for (const mas of [{ respuestas: [{ a: 9, b: 9, dicho: 81 }] }, { respuestas: cuentas('1-1', 40) }, { respuestas: [{ a: 2, b: -3, dicho: -6 }] }]) assert.equal((await juega(srv, client, '1-1', mas, { ms: 600_000 })).pago.motivo, 'cuentas');
  const c = await ver(client);
  assert.deepEqual([c.estrellas, c.candados, c.cofres, log(srv, id)], [{}, { candados: 0, calculo: 0, cuenta: 0 }, [], 0]);
  // mal corregida: dice que están bien y no lo están. El servidor las cuenta mal
  const r = await juega(srv, client, '1-1', { respuestas: [{ a: 2, b: 3, dicho: 7, ok: true }, { a: 2, b: 4, dicho: 8 }, { a: 2, b: 5, dicho: null }], estrellas: 1 });
  assert.deepEqual([r.pago.bien, r.pago.mal, r.pago.monedas], [1, 2, 7]);
  const sinCuentas = await juega(srv, client, '1-2', { respuestas: cuentas('1-2', 0, 4) }); assert.deepEqual([sinCuentas.pago.vale, sinCuentas.pago.motivo, sinCuentas.cuenta.estrellas['1-2']], [false, 'cuentas', undefined], 'sin acertar ninguna no sale un solo pájaro');
  for (const mala of [{ fin: 'quizá' }, { dificultad: 'imposible' }, { tabla: 99 }, { respuestas: 'x' }, { respuestas: [{ a: 1.5, b: 2, dicho: 3 }] }, { respuestas: Array(401).fill({ a: 2, b: 2, dicho: 4 }) }, { pajaros: ['dodo'] }]) assert.equal((await juega(srv, client, '1-2', mala)).status, 400);
  assert.equal((await client.post('/api/birds/partidas', { tipo: 'nivel', nivel: '99-1' })).status, 404); assert.equal((await client.post('/api/birds/partidas', { tipo: 'reto', nivel: '1-1' })).status, 404);
  // ganar de un solo tiro en veinte segundos sí vale, y la cuenta sigue para el candado del nivel siguiente
  const tiro = await juega(srv, client, '1-2', { respuestas: cuentas('1-2', 1) }, { ms: 20_000 });
  assert.equal(tiro.pago.vale, true); assert.equal(tiro.cuenta.candados.calculo, 2);
});

test('mejorar de 1 a 3 estrellas no paga más que sacar 3 a la primera; perder paga lo acertado y salirse no abre candados', async (t) => {
  const srv = await abre(t), ana = await srv.registerUser(), leo = await srv.registerUser();
  await juega(srv, ana.client, '1-1'); for (const estrellas of [1, 2, 3]) await juega(srv, leo.client, '1-1', { estrellas });
  assert.equal(log(srv, ana.id), 25); assert.equal(log(srv, leo.id), 25 + 5 + 5, 'lo mismo, y las diez cuentas de repetir');
  const pierde = await juega(srv, ana.client, '1-2', { fin: 'pierde' }); assert.deepEqual([pierde.pago.monedas, pierde.pago.candados.abiertos, pierde.cuenta.estrellas], [5, ['acabar', 'calcular'], { '1-1': 3 }]);
  const sale = await juega(srv, ana.client, '1-2', { fin: 'sale' }); assert.deepEqual([sale.pago.monedas, sale.pago.candados.abiertos], [5, []]);
});

test('topes del día: 60 repitiendo, 400 en Birds y 1500 en toda la web; a medianoche vuelven', async (t) => {
  const srv = await abre(t); srv.setNow(Date.parse('2027-02-01T08:00:00Z'));
  const ana = await srv.registerUser(), leo = await srv.registerUser();
  let r, cofres = 0;
  await juega(srv, ana.client, '1-1');
  for (let i = 0; i < 14; i++) { r = await juega(srv, ana.client, '1-1'); cofres += r.pago.cofres.length; }
  assert.equal(log(srv, ana.id), 25 + TOPES_DIA.repetir); assert.equal(r.pago.tope, 'repetir'); assert.match(r.pago.frase, /de repetir/); assert.ok(cofres <= TOPES_DIA.cofresRepitiendo); assert.equal(r.pago.candados.parado, 'hoy');
  for (const id of campana(3)) { r = await juega(srv, ana.client, id, { bote: 10, respuestas: cuentas(id, 9) }); if (r.pago.tope === 'dia') break; }
  assert.equal(log(srv, ana.id), TOPES_DIA.monedas); assert.match(r.pago.frase, /Hoy ya no puedes ganar más monedas en Birds/);
  srv.setNow(Date.parse('2027-02-01T23:30:00Z')); const sig = Object.keys(r.cuenta.estrellas).at(-1);
  assert.equal((await juega(srv, ana.client, sig, { respuestas: cuentas(sig, 3) })).pago.monedas, 3, 'otro día');
  // el de toda la web: a falta de 10, un nivel de 25 da 10, y se dice lo que ha dado de verdad
  const { dailyGameCoinCap } = (await import('../../shared/constants.js')).ECONOMY; assert.equal(dailyGameCoinCap, 1500);
  srv.services.wallet.addGameCoins(leo.id, dailyGameCoinCap - 10, 'game');
  const ultimo = await juega(srv, leo.client, '1-1'); assert.equal(ultimo.pago.monedas, 10); assert.equal(ultimo.pago.rewards.coinsCapped, true); assert.equal(log(srv, leo.id), 10);
  assert.deepEqual([ultimo.pago.partes, ultimo.pago.tope], [[{ que: 'estrellas', monedas: 10 }], 'web']); assert.match(ultimo.pago.frase, /todas las monedas por jugar/);
  const nada = await juega(srv, leo.client, '1-2'); assert.deepEqual([nada.pago.monedas, nada.pago.partes, nada.pago.tope], [0, [], 'web'], 'no se enseña lo que no se cobra');
});

test('el jefe final: 40 monedas, su Gran cofre con el adorno del mundo, y una sola vez', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser();
  superados(srv, id, campana(1).filter((x) => x !== '1-10'));
  const r = await juega(srv, client, '1-10'); assert.ok(r.pago.partes.some((p) => p.que === 'jefe' && p.monedas === 40));
  const suyo = r.pago.cofres.find((c) => c.motivo === 'mundo:1'); assert.deepEqual([suyo.clase, suyo.dibujo], ['gran', 'legendario']);
  const abierto = (await client.post(`/api/birds/cofres/${suyo.id}`)).body, espera = (await import('../../shared/birds/niveles.js')).MUNDOS[0].adorno;
  assert.equal(abierto.sale.adorno, espera); assert.ok(abierto.cuenta.adornos.includes(espera)); assert.equal(abierto.cuenta.trozos, 4);
  const otra = (await client.post(`/api/birds/cofres/${suyo.id}`)).body; assert.deepEqual(otra.sale, abierto.sale); assert.equal(otra.cuenta.trozos, 4);
  const repite = await juega(srv, client, '1-10'); assert.equal(repite.pago.cofres.some((c) => c.motivo.startsWith('mundo')), false);
  assert.equal((await (await srv.registerUser()).client.post(`/api/birds/cofres/${suyo.id}`)).status, 404, 'el de otra persona');
});

test('toda la campaña y el final: cada adorno de jugar llega, el Fénix oscuro con el mundo 12 y el cofre del Multiverso una vez', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser(), { user } = (await client.get('/api/me')).body; assert.ok(user);
  superados(srv, id, NIVELES.map((l) => l.id).filter((x) => x !== '12-15' && x !== 'A12-15'));
  const r = await juega(srv, client, '12-15'); assert.equal(r.pago.vale, true);
  assert.ok(r.pago.adornos.includes('skin4_darkphoenix')); assert.ok(r.pago.cofres.some((c) => c.motivo === 'multiverso') && r.pago.cofres.some((c) => c.motivo === 'mundo:12'));
  await juega(srv, client, 'A12-15');
  for (const g of GUARIDAS) assert.equal((await juega(srv, client, g.id, { tipo: 'reto', estrellas: 3 })).pago.cofres.filter((c) => c.motivo === `guarida:${g.id}`).length, 1);
  const l = await juega(srv, client, LEGENDARIOS[0].id, { tipo: 'reto', estrellas: 3 }); assert.equal(l.pago.partes.some((p) => p.que === 'estrellas'), false, 'sin medallas'); assert.equal(l.pago.cofres.filter((c) => c.motivo.startsWith('legendario')).length, 1);
  const d = await juega(srv, client, DESAFIOS[0].id, { tipo: 'reto', estrellas: 3, respuestas: DESAFIOS[0].tablas.slice(0, 1).map((a) => ({ a, b: 3, dicho: a * 3 })) }); assert.ok(d.pago.cofres.some((c) => c.motivo === `oro:${DESAFIOS[0].id}`));
  assert.equal(d.cuenta.retos[DESAFIOS[0].id], 3);
  const { PREMIOS_ALBUM } = await import('../../shared/birds/niveles.js');
  const todo = (await client.post('/api/birds/contar', { descubrimientos: 1e6, reliquias: 99, cofres: 99, sello: 99, enemigos: 999, llaves: 99, alas: 99, torre: 50, oleada: 30, album: [...PREMIOS_ALBUM, 'inventado'] })).body;
  for (const x of ADORNOS.filter((y) => y.camino)) assert.ok(todo.cuenta.adornos.includes(x.id), `${x.id} ${JSON.stringify(x.camino)}`);
  assert.deepEqual([todo.cuenta.dichos.alas, todo.cuenta.dichos.sello, todo.cuenta.dichos.llaves, todo.cuenta.dichos.album.includes('inventado')], [8, 8, 9, false]);
  assert.equal(todo.cofres.filter((c) => c.motivo.startsWith('llaves')).length, 3); assert.equal(todo.cuenta.pajaros.length, 12);
  const otra = (await client.post('/api/birds/contar', { torre: 50, llaves: 3, sello: 1 })).body; assert.deepEqual([otra.cofres, otra.adornos, otra.cuenta.dichos], [[], [], todo.cuenta.dichos]);
  // sin jugar, nada de eso sirve; y lo de ENDGAME espera a que esté abierto
  const leo = await srv.registerUser(); assert.deepEqual((await leo.client.post('/api/birds/contar', { torre: 50, llaves: 9 })).body.cofres, []);
  superados(srv, leo.id, ['1-1']); const poco = (await leo.client.post('/api/birds/contar', { torre: 50, alas: 8, llaves: 3 })).body; assert.deepEqual(poco.cofres.map((c) => c.motivo), ['llaves:1']); assert.equal(poco.cuenta.dichos.torre, undefined);
});

test('toda la campaña con la cartera a cero: se abre entera, del 1-1 al 12-15, sin gastar una moneda', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser();
  for (const nivel of campana(12)) {
    srv.db.prepare('UPDATE users SET coins = 0, gems = 0 WHERE id = ?').run(id); if (nivel.endsWith('-1')) srv.advanceTime(90_000);
    const r = await juega(srv, client, nivel, { estrellas: 1, respuestas: cuentas(nivel, 3) }); assert.deepEqual([nivel, r.status, r.pago?.vale, r.pago?.motivo ?? null], [nivel, 200, true, null]);
  }
  const { cuenta } = (await client.get('/api/birds/cuenta')).body; assert.equal(cuenta.pajaros.length, 11, 'todos los pájaros menos el que pide las piezas del Sello, que se encuentran jugando');
  assert.equal(srv.db.prepare("SELECT COUNT(*) FROM wallet_log WHERE user_id = ? AND delta < 0").pluck().get(id), 0);
});

test('comprar y buscar adornos: precio del servidor, una vez, y los de jugar no se venden', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser(), compra = (adorno) => client.post('/api/birds/adornos/comprar', { adorno, precio: 1 });
  const x = LIBRES.find((y) => !y.espera && y.rareza === 'rare'), caro = LIBRES.find((y) => !y.espera && y.rareza === 'legendary'), espera = LIBRES.find((y) => y.espera), jugando = ADORNOS.find((y) => y.camino);
  srv.db.prepare('UPDATE users SET coins = 250 WHERE id = ?').run(id);
  assert.equal((await compra(caro.id)).body.error.code, 'not_enough_coins');
  const r = await compra(x.id); assert.equal(r.status, 200); assert.ok(r.body.cuenta.adornos.includes(x.id));
  assert.equal(srv.db.prepare("SELECT SUM(delta) FROM wallet_log WHERE user_id = ? AND reason LIKE 'shop:birds%'").pluck().get(id), -PRECIOS.rare);
  assert.deepEqual([(await compra(x.id)).status, (await compra(espera.id)).status, (await compra(jugando.id)).status, (await compra('nada')).status], [409, 403, 403, 404]);
  const busca = (adorno) => client.post('/api/birds/adornos/buscar', { adorno });
  assert.equal((await busca(caro.id)).body.cuenta.busca, caro.id); assert.equal((await busca(x.id)).status, 409);
  srv.db.prepare('UPDATE birds_players SET trozos = ? WHERE user_id = ?').run(TROZOS.legendary + 3, id);
  const junto = (await busca(caro.id)).body; assert.deepEqual([junto.junto, junto.cuenta.trozos, junto.cuenta.busca], [caro.id, 3, null]); assert.ok(junto.cuenta.adornos.includes(caro.id));
});

test('ayudas: el mismo toque no cobra ni gasta dos veces, 5 al día y 20 guardadas', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser(); srv.db.prepare('UPDATE users SET coins = 5000 WHERE id = ?').run(id);
  const compra = (n, ayuda = 'pista') => client.post('/api/birds/ayudas/comprar', { ayuda, clave: clave(n) }), gasta = (n) => client.post('/api/birds/ayudas/gastar', { ayuda: 'pista', clave: clave(n) });
  await compra(1); const r = (await compra(1)).body; assert.deepEqual([r.cuenta.ayudas.pista, r.cuenta.compradas.pista], [1, 1]);
  assert.equal(srv.db.prepare("SELECT SUM(delta) FROM wallet_log WHERE user_id = ? AND reason = 'shop:birds:pista'").pluck().get(id), -40);
  for (const n of [2, 3, 4, 5]) assert.equal((await compra(n)).status, 200);
  assert.equal((await compra(6)).body.error.details.reason, 'tope-del-dia'); assert.equal((await compra(7, 'escudo')).status, 200); assert.equal((await compra(8, 'x2')).status, 400);
  assert.deepEqual([(await gasta(20)).body.cuenta.ayudas.pista, (await gasta(20)).body.cuenta.ayudas.pista, (await gasta(21)).body.cuenta.ayudas.pista], [4, 4, 3]);
  srv.advanceDays(1); assert.equal((await compra(9)).status, 200);
  srv.db.prepare('UPDATE birds_players SET pista = 20 WHERE user_id = ?').run(id); assert.equal((await compra(10)).body.error.details.reason, 'llena');
  srv.db.prepare('UPDATE birds_players SET pista = 1 WHERE user_id = ?').run(id);
  assert.deepEqual([(await gasta(30)).body.gastada, (await gasta(31)).body.gastada, (await gasta(30)).body.gastada], [true, false, true]);
});

test('apagar y encender: no se empieza ni se compra; lo empezado se cobra, lo ganado se abre y no se pierde nada', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser(); await entra(client); await juega(srv, client, '1-1');
  const { run } = (await client.post('/api/birds/partidas', { tipo: 'nivel', nivel: '1-2' })).body; srv.advanceTime(60_000);
  srv.services.control.update(null, { modes: { birds: false } });
  for (const [ruta, b] of [['entrar'], ['partidas', { tipo: 'nivel', nivel: '1-3' }], ['adornos/comprar', { adorno: LIBRES[0].id }], ['adornos/buscar', { adorno: LIBRES[0].id }], ['ayudas/comprar', { ayuda: 'pista', clave: clave(1) }]]) { const r = await client.post(`/api/birds/${ruta}`, b); assert.equal(r.status, 403, ruta); assert.equal(r.body.error.details.reason, 'mode_off'); }
  const r = await client.post(`/api/birds/partidas/${run}`, resultado('1-2')); assert.equal(r.body.pago.vale, true); assert.equal(log(srv, id), 50);
  const [cofre] = (await ver(client)).cofres; assert.equal((await client.post(`/api/birds/cofres/${cofre.id}`)).status, 200);
  const apagado = await ver(client); srv.services.control.update(null, { modes: { birds: true } });
  assert.deepEqual(await ver(client), apagado); assert.equal((await juega(srv, client, '1-3')).pago.vale, true);
});

test('una cuenta de profe: todo abierto, sin cobrar, sin ganar y sin apuntar nada', async (t) => {
  const srv = await abre(t), { client, id } = await newTeacher(srv), antes = srv.db.prepare('SELECT coins, xp FROM users WHERE id = ?').get(id);
  const { reserva, cuenta } = await entra(client); assert.deepEqual([reserva, cuenta.profe, cuenta.adornos.length, cuenta.pajaros.length, cuenta.cofres], [[], true, ADORNOS.length, 12, []]);
  assert.deepEqual((await client.post('/api/birds/partidas', { tipo: 'nivel', nivel: '9-1' })).body, { run: null });
  assert.equal((await client.post(`/api/birds/partidas/${clave(1)}`, resultado('9-1'))).body.pago.motivo, 'profe');
  for (const [ruta, b] of [['adornos/comprar', { adorno: LIBRES[0].id }], ['ayudas/comprar', { ayuda: 'pista', clave: clave(1) }]]) assert.equal((await client.post(`/api/birds/${ruta}`, b)).body.error.details.reason, 'by_teacher');
  await client.post('/api/birds/contar', { llaves: 9 });
  assert.deepEqual(srv.db.prepare('SELECT coins, xp FROM users WHERE id = ?').get(id), antes);
  for (const tabla of ['birds_players', 'birds_levels', 'birds_runs', 'birds_items', 'birds_chests', 'birds_uses', 'calc_stats']) assert.equal(srv.db.prepare(`SELECT COUNT(*) FROM ${tabla} WHERE user_id = ?`).pluck().get(id), 0, tabla);
});

test('Torre, Supervivencia y Entrenamiento: 1 moneda por acierto, o nada; ninguno da candados', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser();
  assert.equal((await juega(srv, client, 'torre', { tipo: 'sinfin' })).pago.falta, '1-1');
  superados(srv, id, campana(8));
  const torre = await juega(srv, client, 'torre', { tipo: 'sinfin', fin: 'pierde' }); assert.deepEqual([torre.pago.monedas, torre.pago.candados.abiertos], [5, []]);
  const entrena = await juega(srv, client, undefined, { tipo: 'entrenar', fin: 'sale' }); assert.deepEqual([entrena.pago.vale, entrena.pago.monedas, entrena.pago.xp, entrena.pago.bien], [true, 0, 0, 5]);
  assert.equal(srv.db.prepare('SELECT SUM(answers) FROM calc_stats WHERE user_id = ?').pluck().get(id), 15, 'las cuentas las ve el profe siempre, también las de la Torre sin abrir y las de entrenar');
});

test('los logros de cálculo salen en la respuesta de la partida que los consigue, y los avisos llevan lo que piden las misiones', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser(), vistos = []; srv.services.events.on('birds_run', (u, d) => { vistos.push(d); }, { name: 'prueba' });
  srv.services.events.on('birds_progress', () => ({ achievements: [{ id: 'de-prueba', name: 'x', icon: 'x', tier: 1 }] }), { name: 'prueba' });
  const r = await juega(srv, client, '1-1', { respuestas: cuentas('1-1', 5), enemigos: 3, pajaros: ['red', 'red'], objetos: 1 });
  assert.ok(r.pago.rewards.achievements.some((a) => a.id === 'de-prueba'));
  assert.deepEqual(vistos[0], { tipo: 'nivel', id: '1-1', mundo: 1, gana: true, estrellas: 3, nuevo: true, algoNuevo: true, perfecto: true, bien: 5, mal: 0, racha: 5, tablas: vistos[0].tablas, jefe: null, enemigos: 3, pajaros: ['red'], objetos: 1, acabada: true });
  assert.equal(vistos[0].tablas[2] ?? 0, 5);
  const h = srv.services.birds.hechos(id); assert.deepEqual([h.niveles, h.estrellas, h.perfectos, h.mundos, h.jefes], [1, 3, 1, [], []]);
  assert.equal(srv.services.classics.collect(id), null, 'no queda nada esperando');
});

test('va en la descarga de la cuenta y se borra con ella', async (t) => {
  const srv = await abre(t), { client, id } = await srv.registerUser(); await entra(client); await juega(srv, client, '1-1');
  const { tables } = srv.services.accountData.exportUser(id); for (const n of ['birds_players', 'birds_levels', 'birds_runs', 'birds_chests']) assert.ok(tables[n].length, n);
  srv.services.accountData.deleteUser(id);
  for (const n of ['birds_players', 'birds_levels', 'birds_runs', 'birds_items', 'birds_chests', 'birds_uses']) assert.equal(srv.db.prepare(`SELECT COUNT(*) FROM ${n}`).pluck().get(), 0, n);
});
