// Modo torneo: caerse y volver (docs/TORNEO.md §9), en cada fase y por los tres caminos: la misma pestaña, otro ordenador con la cuenta, y otro
// ordenador sin cuenta, con el código y el mismo nombre. Se vuelve a la pregunta que toque, con lo contestado y sin pantalla en blanco.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { correctAnswerFor } from '../helpers.js';
import { ask, autoplay, classroom, fails, last, sleep, until } from '../torneo-aula.js';
import { assertNoTournamentLeaks, connOf, cut, mute, unmute } from '../torneo-kit.js';
import { C2S, S2C } from '../../shared/torneo/online.js';

const lastRoom = (who) => who.ws.messages.filter((msg) => msg.t === 'room').at(-1);
/** Lo que tiene que haberle llegado a quien vuelve, sin pedir nada. */
async function assertBack(room, kid, why) {
  const { you, tour } = await until(() => last(kid), `${why}: le llega el torneo`);
  assert.equal(you.id, kid.t, `${why}: vuelve a su sitio`);
  assert.ok(last(kid, S2C.people).people.some(({ id }) => id === kid.t), why);
  if (you.duel?.code && ['duels', 'final'].includes(tour.phase)) {
    const seen = await until(() => lastRoom(kid), `${why}: le llega su duelo`);
    assert.equal(seen.room.code, you.duel.code, why);
    assert.equal(you.duel.seats[seen.you.id], kid.t, `${why}: en su sitio del duelo`);
  }
}

test('en cada fase, por los tres caminos: vuelve sola a su sitio y a su duelo, y el torneo acaba con todos', async (t) => {
  const room = await classroom(t, { people: 8, guests: 2, scale: 0.05 }), { kids, hands, code, srv } = room, [vega, , ana] = kids;
  const done = new Set();
  while (room.tour().phase !== 'finished') {
    const { phase, step } = room.tour(), at = `${phase} ${step?.kind ?? ''}`;
    if (done.has(at)) { await sleep(3); continue; }
    done.add(at);
    // recargar, con cuenta y sin ella (el testigo de invitado va en el navegador)
    for (const kid of [ana, kids[1]]) { await cut(kid); await room.back(kid); await assertBack(room, kid, `recarga en «${at}»`); }
    // otro ordenador, sin cuenta: otro testigo, el código y el mismo nombre
    await cut(vega);
    const other = await hands.guest('Invi0'), got = await ask(other, C2S.join, { code, name: 'invi0' });
    assert.equal(got.you?.id, vega.t, `sin cuenta en «${at}»: ${JSON.stringify(got).slice(0, 200)}`);
    Object.assign(vega, { ws: other.ws, hello: other.hello, guest: other.guest, key: other.key });
    autoplay(vega);
    await assertBack(room, vega, `sin cuenta en «${at}»`);
  }
  for (const at of ['duels league', 'recap league', 'vs league', 'cups league', 'duels cup', 'final final', 'ceremony final']) assert.ok(done.has(at), `se ha probado en «${at}»: ${[...done]}`);
  await until(() => kids.every((kid) => last(kid).you.prizes), 'todos ven sus premios');
  assert.equal(room.tour().people.size, 8, 'nadie se ha duplicado');
  assert.equal(srv.tournaments.seats.size, 9);
  for (const who of room.all) assertNoTournamentLeaks(who.ws.messages);
});

test('a mitad de pregunta: la misma, con la respuesta que ya había dado y el mismo límite', async (t) => {
  const room = await classroom(t, { people: 4, play: null, scale: 0.05 }), { kids: [ana, bea] } = room;
  await room.phase('duels');
  for (const kid of [ana, bea]) await until(() => lastRoom(kid)?.room.phase === 'question', 'la pregunta');
  const before = lastRoom(ana), old = lastRoom(bea);
  ana.ws.send({ t: 'answer', index: 0, answer: correctAnswerFor(before.room.round.question) });
  await until(() => [...room.srv.online.rooms.get(before.room.code).players.values()].some(({ round }) => round?.ms !== undefined), 'contestada');
  for (const kid of [ana, bea]) { await cut(kid); await room.back(kid); }
  const [a, b] = await Promise.all([ana, bea].map((kid) => until(() => lastRoom(kid), 'su duelo')));
  assert.deepEqual([a.room.round.question, b.room.round.question], [before.room.round.question, old.room.round.question]);
  assert.equal(a.you.answered, true);
  assert.equal(b.you.answered, false);
  assert.equal(b.you.deadline >= old.you.deadline, true);
});

test('dos pestañas: la segunda no echa a la primera; con «Seguir aquí», sí, y solo entonces lo dice la otra', async (t) => {
  const room = await classroom(t, { people: 4, play: null, scale: 0.1 }), { kids, host, hands, tour, code } = room, ana = kids[0];
  await room.phase('duels');
  await until(() => lastRoom(ana), 'su duelo');
  const phone = await hands.back(ana);
  await sleep(150);
  assert.equal(last(phone), undefined, 'la segunda no recibe el torneo');
  assert.equal(last(phone, S2C.session)?.room?.code, code, 'pero sabe que está jugando');
  assert.equal(tour().people.get(ana.t).conn, connOf(room.srv, ana));
  assert.equal(last(ana, S2C.left), undefined);
  assert.equal((await ask(phone, C2S.resume)).you.id, ana.t);
  await until(() => lastRoom(phone), 'el duelo, en la segunda');
  assert.equal((await ana.ws.waitFor(S2C.left)).reason, 'replaced');
  assert.equal(tour().people.get(ana.t).here, true, 'cerrar la primera no la da por ausente');
  await cut(ana);
  await sleep(50);
  assert.equal(tour().people.get(ana.t).here, true);
  // y quien enseña, igual: mirar la tienda en el móvil no le quita la pizarra
  const mobile = await hands.back(host);
  await sleep(100);
  assert.equal(tour().host.conn, connOf(room.srv, host));
  assert.equal(last(mobile), undefined);
});

test('la tableta que se apaga sin avisar: ausente enseguida, su sitio guardado, y al encenderla sigue', async (t) => {
  const room = await classroom(t, { people: 4, scale: 0.05, server: { pulse: { pingMs: 60, muteMs: 150 } } }), { kids: [ana], tour } = room;
  await room.phase('duels', 1);
  mute(ana);
  await until(() => !tour().people.get(ana.t).here, 'se la da por ausente');
  await until(() => last(room.host, S2C.people).people.find(({ id }) => id === ana.t).here === false, 'se ve en la lista');
  unmute(ana);
  await until(() => tour().people.get(ana.t).here, 'ha vuelto');
  // y si ha vuelto por otro lado mientras la otra seguía muda, entra sin preguntar nada
  mute(ana);
  await until(() => !tour().people.get(ana.t).here, 'ausente otra vez');
  const other = await room.hands.back(ana);
  await until(() => last(other), 'entra sola');
  assert.equal(tour().people.get(ana.t).conn, connOf(room.srv, other));
  unmute(ana);
});

test('invitados: con el nombre de quien está, no; con el de quien se cayó, sí, y manda su navegador mientras puede volver', async (t) => {
  const room = await classroom(t, { people: 5, guests: 2, scale: 0.2 }), { kids: [vega], hands, code, tour } = room;
  await room.phase('duels', 1);
  const thief = await hands.guest('Invi0');
  await fails(thief, C2S.join, { code, name: 'INVI0' }, 'name_taken');
  await cut(vega);
  const taken = await ask(thief, C2S.join, { code, name: 'Invi0' });
  assert.equal(taken.you.id, vega.t, 'el nombre basta si nadie está');
  await room.back(vega);
  await until(() => last(vega)?.you.id === vega.t, 'pero quien era vuelve a su sitio');
  assert.equal(tour().people.get(vega.t).key, vega.key);
  assert.equal((await thief.ws.waitFor(S2C.left)).reason, 'replaced');
  assert.equal([...tour().people.values()].filter(({ name }) => name === 'Invi0').length, 1);
});

test('sin cuenta: ni el nombre del profe, ni uno que se lea igual que otro; y a quien le han cogido el sitio se le dice qué ha pasado', async (t) => {
  const room = await classroom(t, { people: 5, guests: 2, scale: 0.05 }), { kids: [vega], host, hands, code, tour } = room;
  await room.phase('duels', 1);
  const other = await hands.guest('Otra');
  for (const name of ['Profe', 'Tu profe', 'ProfeMarta', 'el Profe 2', 'pr0fe', host.username]) assert.match((await fails(other, C2S.join, { code, name }, 'bad_name')).message, /profe/, name);
  for (const name of ['InviO', 'Invi 0', 'I n v i 0']) await fails(other, C2S.join, { code, name }, 'name_taken');
  // a Vega se le va la conexión más de lo que dura el margen, y otra persona entra con su nombre
  await cut(vega);
  await until(() => !tour().people.get(vega.t).here, 'sin conexión');
  tour().people.get(vega.t).awayAt -= 60_000;
  await fails(other, C2S.join, { code, name: 'InviO' }, 'name_taken');
  assert.equal((await ask(other, C2S.join, { code, name: 'Invi0' })).you.id, vega.t);
  await room.back(vega);
  assert.match((await fails(vega, C2S.join, { code, name: 'Invi0' }, 'name_taken')).message, /tiene tu sitio. Avisa a tu profe/);
  const again = await ask(vega, C2S.join, { code, name: 'Vega' });
  assert.ok(again.you.id !== vega.t, 'y con otro nombre entra');
  // si el profe saca a quien se lo cogió, con ese nombre ya no entra nadie, ni escrito de otra forma
  await room.host_('kick', { who: vega.t });
  await fails(await hands.guest('Mas'), C2S.join, { code, name: 'Invi 0' }, 'banned');
});

test('quien se va en el «VS» y vuelve antes de que acabe, juega su duelo; si vuelve después, a la grada', async (t) => {
  const room = await classroom(t, { people: 6, scale: 0.15 }), { kids: [ana, bea], code, tour } = room;
  await room.phase('vs', 1);
  for (const kid of [ana, bea]) await ask(kid, C2S.leave);
  const back = await ask(ana, C2S.join, { code });
  assert.deepEqual([back.tour.phase, Boolean(back.you.duel)], ['vs', true]);
  await room.phase('duels', 1);
  const seen = await until(() => lastRoom(ana), 'le llega su duelo');
  assert.equal(seen.room.code, last(ana).you.duel.code);
  await ask(bea, C2S.join, { code });
  assert.equal(last(bea).you.duel, null);
  await room.phase('recap', 1);
  assert.deepEqual([last(ana).you.done.length, last(bea).you.done.length, tour().people.get(bea.t).played], [1, 0, [null]]);
});

test('quien falta al hacer parejas no se queda sin sitio: entra en la ronda siguiente a volver', async (t) => {
  const room = await classroom(t, { people: 5, scale: 0.03, play: {} }), { kids, tour, srv } = room, ana = kids[4];
  await room.phase('duels', 1);
  await cut(ana);
  tour().people.get(ana.t).awayAt -= srv.tournaments.timings.graceMs ?? 60_000;
  await room.phase('duels', 2);
  assert.equal(tour().duels.some(({ who }) => who.includes(ana.t)), false);
  await room.back(ana);
  await assertBack(room, ana, 'sin duelo');
  await until(() => last(ana).you.extra || tour().phase !== 'duels', 'mientras, Cazaluces');
  await room.phase('duels', 3);
  assert.ok(tour().duels.some(({ who }) => who.includes(ana.t)));
});

test('sin contestar ni tocar, «¿Sigues ahí?»; al tocar, vuelve a jugar', async (t) => {
  const room = await classroom(t, { people: 5, scale: 0.02, play: {} }), { kids, tour, host } = room, ana = kids[0];
  ana.still = true;
  await until(() => tour().people.get(ana.t).idle, 'se nota que no está', 30_000);
  await until(() => last(host).you.host.needsHelp.includes(ana.t), 'el profe lo ve');
  assert.equal(last(ana).you.status, 'idle');
  await until(() => tour().phase === 'duels' && !tour().duels.some(({ who }) => who.includes(ana.t)), 'no se la empareja', 30_000);
  ana.still = false;
  assert.notEqual((await ask(ana, C2S.here)).you.status, 'idle');
  assert.deepEqual([tour().people.get(ana.t).idle, last(host).you.host.needsHelp.includes(ana.t) && tour().people.get(ana.t).idle], [false, false]);
});

test('borrar una cuenta, o quitarle el juego en línea, en mitad de un duelo: sale, su nombre desaparece y el rival acaba', async (t) => {
  const room = await classroom(t, { people: 6, scale: 0.02 }), { kids: [ana, bea], srv, host } = room, tour = await room.phase('duels', 1), name = ana.username;
  srv.services.accountData.deleteUser(ana.id);
  srv.services.users.setOnlinePermission(bea.id, 'off');
  srv.online.permissionChanged(bea.id);
  assert.equal((await bea.ws.waitFor(S2C.left)).reason, 'not_allowed');
  assert.deepEqual([tour.people.get(ana.t).left, tour.people.get(bea.t).left], [true, true]);
  await until(() => !JSON.stringify(last(host, S2C.people)).includes(name), 'ya no sale su nombre');
  await room.phase('recap', 1);
  assert.ok(tour.duels.every(({ over }) => over));
  await room.phase('finished', null, 60_000);
  assert.equal(JSON.stringify([tour.ending, srv.db.prepare('SELECT * FROM class_reports').all()]).includes(name), false, 'ni en el informe');
  assert.equal(last(room.kids[3]).tour.ending.mentions.some(({ who }) => who === ana.t), false);
});

test('a quien se va no se la vuelve a emparejar, y puede volver a entrar; a quien sacan, no', async (t) => {
  const room = await classroom(t, { people: 6, scale: 0.03 }), { kids: [ana, bea], host, code, srv, tour } = room;
  await room.phase('duels', 1);
  await ask(ana, C2S.leave);
  await room.host_('kick', { who: bea.t });
  assert.equal(srv.tournaments.seats.has(ana.key), false);
  await room.phase('duels', 2);
  assert.equal(tour().duels.flatMap(({ who }) => who).some((id) => [ana.t, bea.t].includes(id)), false);
  await fails(bea, C2S.join, { code }, 'banned');
  assert.equal((await ask(ana, C2S.join, { code })).you.id, ana.t, 'con lo que ya había jugado');
  await room.phase('duels', 3);
  assert.ok(tour().duels.some(({ who }) => who.includes(ana.t)));
  assert.equal(last(host, S2C.people).people.length, 6);
});
