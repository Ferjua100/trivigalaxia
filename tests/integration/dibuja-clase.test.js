// Dibuja y adivina · DE QUIÉN ES CADA MESA y EL PROFE, por el cable y con el servidor de verdad (docs/DIBUJA.md §7 y §8): sin compartir clase no se crea, ni se entra, ni se mira, ni se
// invita, ni se sabe nada de esa mesa; y el profe ve las suyas, sin sentarse, y manda en ellas.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createWriter } from '../../shared/clasicos/dibuja/tinta.js';
import { C2S, S2C } from '../../shared/clasicos/online.js';
import { DRAWN_EMOTES, fraseVale, valeAhora } from '../../shared/emotes.js';
import { give } from '../emotes-kit.js';
import { textsOf } from '../fixtures/dibuja-forma.js';
import { SLOW, act, ask, fails, last, ok, sleep, startTableServer, until } from '../mesas-kit.js';

let srv, groups = 0;
before(async () => { srv = await startTableServer({ timings: { ...SLOW, againMs: 50 } }); });
after(async () => { await srv.close(); assert.deepEqual(srv.warnings, []); });

/** Una clase con esta gente. @returns {number} su id */
function clase(teacher, students, name = `Clase ${++groups}`) {
  const id = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, created_at, updated_at) VALUES (?, ?, 'azul', ?, ?, ?)").run(teacher.id, name, `CL${String(groups).padStart(4, 'A')}`, Date.now(), Date.now()).lastInsertRowid);
  for (const who of students) srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, ?, '2026-12-26')").run(id, who.id, Date.now());
  return id;
}
const state = (code) => srv.room(code).engine.t.state;
const abrir = async (host, others, extra = {}) => { const { code } = await ok(host, C2S.create, { game: 'draw', ...extra }); for (const who of others) await ok(who, C2S.join, { code }); return code; };

test('sin clase no se crea; de otra clase no se entra, ni se mira, ni se invita, ni se sabe nada', async () => {
  const [teacher, other] = [await srv.player({ teacher: true }), await srv.player({ teacher: true })], [ana, leo, eva, solo] = await srv.players(4);
  await fails(solo, C2S.create, { game: 'draw' }, 'no_class');
  const mine = clase(teacher, [ana, leo], '4.º B'), theirs = clase(other, [eva]);
  const code = await abrir(ana, [leo]);
  assert.equal(srv.room(code).group, mine);
  assert.deepEqual(last(ana).draw.group, { id: mine, name: '4.º B' });
  await fails(eva, C2S.join, { code }, 'other_class');
  await fails(eva, C2S.watch, { code }, 'other_class');
  await fails(solo, C2S.join, { code }, 'no_class');
  await fails(ana, C2S.create, { game: 'draw', group: theirs }, 'other_class');
  srv.befriend(ana, eva);
  const no = await fails(ana, C2S.invite, { userId: eva.id }, 'other_class');
  assert.match(no.message, /de tu clase/);
  // el código, desde fuera: ni nombres ni cuánta gente
  const info = async (who) => (await (who?.client ?? srv.client()).get(`/api/online/rooms/${code}?juegos=1&mesas=1`)).body.room;
  assert.deepEqual([(await info(leo)).name, (await info(leo)).seats], [ana.username, 2]);
  assert.deepEqual(await info(eva), { code, game: 'draw', hub: 'tables', phase: 'lobby', closed: 'other_class' });
  assert.deepEqual(await info(null), { code, game: 'draw', hub: 'tables', phase: 'lobby', closed: 'login' });
  // las cartas siguen igual: con código entra cualquiera
  const { code: cards } = await ok(eva, C2S.create, { game: 'cards' });
  await ok(solo, C2S.join, { code: cards });
  assert.equal('draw' in last(eva), false);
  assert.equal('group' in srv.room(cards), false);
});

test('quien está en dos clases elige; si le sacan de la clase, fuera de la mesa; si se borra la clase, fuera todo el mundo', async () => {
  const [teacher, other] = [await srv.player({ teacher: true }), await srv.player({ teacher: true })], [ana, leo, eva] = await srv.players(3);
  const a = clase(teacher, [ana, leo, eva]), b = clase(other, [ana]);
  await fails(ana, C2S.create, { game: 'draw' }, 'validation');
  const code = await abrir(ana, [leo, eva], { group: a });
  await srv.services.groups.removeMember(teacher.id, a, eva.id);
  const left = await until(eva, (m) => m.code === code, { t: S2C.left });
  assert.equal(left.reason, 'class');
  assert.equal(srv.room(code).members.size, 2);
  await fails(eva, C2S.join, { code }, 'no_class');
  srv.services.groups.remove(teacher.id, a);
  await until(leo, (m) => m.code === code, { t: S2C.left });
  assert.equal(srv.room(code), undefined);
  assert.ok(b);
});

test('«solo cuando yo abra mesas» y «nunca»', async () => {
  const teacher = await srv.player({ teacher: true }), [ana] = await srv.players(1), id = clase(teacher, [ana]);
  const play = (how) => srv.db.prepare('INSERT INTO draw_groups (group_id, play, updated_at) VALUES (?, ?, 0) ON CONFLICT (group_id) DO UPDATE SET play = excluded.play').run(id, how);
  play('tables');
  await fails(ana, C2S.create, { game: 'draw' }, 'class_wait');
  play('never');
  await fails(ana, C2S.create, { game: 'draw' }, 'class_off');
  play('always');
  await abrir(ana, []);
});

test('si se cambia con mesas abiertas: las que esperan se cierran, lo empezado termina —también para quien se cae y vuelve— y no hay otra', async () => {
  const teacher = await srv.player({ teacher: true }), [ana, leo, eva, nil] = await srv.players(4), id = clase(teacher, [ana, leo, eva, nil]);
  const play = (how) => { srv.db.prepare('INSERT INTO draw_groups (group_id, play, updated_at) VALUES (?, ?, 0) ON CONFLICT (group_id) DO UPDATE SET play = excluded.play').run(id, how); srv.hub.classPlay(id); };
  const waiting = await abrir(nil, []), code = await abrir(ana, [leo], { config: { mode: 'duo' } });
  await ok(ana, C2S.start);
  play('tables');
  assert.equal((await until(nil, (m) => m.code === waiting, { t: S2C.left })).reason, 'mode_off');
  assert.equal(srv.room(code).phase, 'playing');
  play('never');
  await srv.drop(leo); await srv.connect(leo);
  await until(leo, (m) => m.code === code);
  assert.equal(srv.room(code).members.size, 2, 'su partida sigue siendo suya');
  await fails(eva, C2S.watch, { code }, 'class_off');
  srv.hub.play(srv.room(code), () => srv.room(code).engine.command((s) => ({ state: { ...s, phase: 'end', end: { winners: [], reason: 'duo', team: null } }, events: [] })));
  await until(ana, (m) => m.phase === 'finished');
  await fails(ana, C2S.again, { yes: true }, 'class_off');
  play('always');
  await ok(ana, C2S.again, { yes: true });
});

test('«Mesas de tu clase»: las que esperan, con su dibujo y sin nombres; las que reparte el profe, no', async () => {
  const teacher = await srv.player({ teacher: true }), [ana, leo, eva, nil] = await srv.players(4), id = clase(teacher, [ana, leo, eva, nil]), [late] = await srv.players(1); srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, ?, '2026-12-26')").run(id, late.id, Date.now());
  const one = await abrir(ana, [leo]), two = await abrir(eva, [], { config: { mode: 'duo' } });
  assert.deepEqual(srv.hub.openIn(id).map(({ code, sign, people, max }) => ({ code, sign, people, max })), [{ code: one, sign: 'cohete', people: 2, max: 12 }, { code: two, sign: 'planeta', people: 1, max: 2 }]);
  assert.equal(JSON.stringify(srv.hub.openIn(id)).includes(ana.username), false);
  assert.equal(last(ana).draw.sign, 'cohete');
  await ok(nil, C2S.join, { code: two });
  await ok(teacher, C2S.classDo, { group: id, do: 'open', tables: [[late.id]] });
  assert.deepEqual(srv.hub.openIn(id).map((t) => t.code), [one], 'la llena y la del profe no salen');
  assert.deepEqual(srv.hub.openIn(id + 1000), []);
});

test('en la espera cada cual está ya en un equipo, se puede cambiar, y lo que se ve es lo que sale al empezar', async () => {
  const teacher = await srv.player({ teacher: true }), people = await srv.players(5); clase(teacher, people);
  const code = await abrir(people[0], people.slice(1)), teams = () => last(people[0]).people.map((p) => p.team), settle = () => sleep(20);
  await settle();
  assert.deepEqual(teams(), [0, 1, 0, 1, 0], 'se entra en el que menos gente tiene');
  await ok(people[4], C2S.me, { team: 1 }); await settle();
  assert.deepEqual(teams(), [0, 1, 0, 1, 1]);
  await ok(people[0], C2S.me, { team: 1 }); await settle();                                           // allí serían cuatro: deja sitio quien no había elegido
  assert.deepEqual(teams(), [1, 1, 0, 0, 1]);
  await fails(people[0], C2S.me, { team: 7 }, 'validation');
  await ok(people[0], C2S.config, { patch: { mode: 'all' } }); await settle();
  assert.deepEqual(teams(), [null, null, null, null, null], 'todos contra todos: sin equipos');
  await ok(people[0], C2S.config, { patch: { mode: 'teams' } }); await settle();
  const seen = teams();
  await ok(people[0], C2S.start);
  assert.deepEqual(people.map((_, i) => state(code).teams.findIndex((t) => t.queue.includes(i))), seen);
});

test('una lista de palabras solo la pone el profe de esa clase, y de las suyas', async () => {
  const teacher = await srv.player({ teacher: true }), [ana] = await srv.players(1), group = clase(teacher, [ana]), config = { words: 'class', list: 1 }, field = (error) => assert.equal(error.details.field, 'list');
  field(await fails(ana, C2S.create, { game: 'draw', config }, 'validation'));
  field(await fails(teacher, C2S.create, { game: 'draw', config }, 'validation'));      // es suya la clase, pero esa lista no la tiene
  field(await fails(teacher, C2S.classDo, { group, do: 'open', config, tables: [[ana.id]] }, 'validation'));
  const { code } = await ok(ana, C2S.create, { game: 'draw' });
  field(await fails(ana, C2S.config, { patch: config }, 'validation'));
  assert.equal(srv.room(code).config.list, null);
});

test('con su lista salen sus palabras y solo esas, también si la borra a mitad', async () => {
  const teacher = await srv.player({ teacher: true }), people = await srv.players(4), group = clase(teacher, people), own = 'volcán, meseta, valle, cordillera, río, isla, cabo, golfo, playa, llanura'.split(', ');
  const { list } = srv.services.draw.lists.save(teacher.user.id, { name: 'El relieve', text: own.join('\n') });
  await ok(teacher, C2S.classDo, { group, do: 'open', config: { words: 'class', list: list.id }, tables: [people.map((p) => p.id)] });
  const room = [...srv.hub.rooms.values()].find((r) => r.group === group);
  for (const p of people) await ok(p, C2S.join, { code: room.code });
  assert.equal(room.config.list, list.id);
  await ok(teacher, C2S.classDo, { group, do: 'start' });
  assert.deepEqual(room.engine.t.state.types, ['lista']);
  srv.services.draw.lists.remove(teacher.user.id, list.id);
  assert.ok(own.includes(room.engine.t.state.card.w), room.engine.t.state.card.w);
});

test('por equipos, con menos gente de la que hace falta se dice cómo se puede', async () => {
  const teacher = await srv.player({ teacher: true }), [ana, leo] = await srv.players(2);
  clase(teacher, [ana, leo]);
  await abrir(ana, [leo]);
  const no = await fails(ana, C2S.start, {}, 'not_enough_players');
  assert.deepEqual(no.details, { field: 'mode', patch: { mode: 'duo' }, button: 'Jugar a dúo' });
  await ok(ana, C2S.config, { patch: no.details.patch });
  assert.equal((await ok(ana, C2S.start)).state.mode, 'duo');
});

/** Cuatro de la clase jugando, hasta que alguien dibuja. */
async function jugando() {
  const teacher = await srv.player({ teacher: true }), people = await srv.players(4), id = clase(teacher, people);
  const code = await abrir(people[0], people.slice(1));
  await ok(people[0], C2S.start);
  const at = (seat) => people.find((who) => last(who).you.seat === seat);
  const dibujar = async () => { const s = state(code); for (const seat of s.drawers) await act(at(seat), { type: 'ready', n: s.n }); assert.equal(state(code).phase, 'draw'); return state(code); };
  return { teacher, people, id, code, at, dibujar };
}

test('adivinar: lo decide el servidor, de uno en uno por segundo; nadie puede decir él que ha acertado', async () => {
  const { people, code, at, dibujar } = await jugando(), s = await dibujar(), seat = s.people.findIndex((_, i) => !s.drawers.includes(i)), who = at(seat);
  await fails(who, C2S.act, { move: { type: 'guess', n: s.n, verdict: 'right', word: s.card.w } }, 'validation');
  await fails(who, C2S.act, { move: { type: 'ink', n: s.n } }, 'validation');
  assert.equal((await act(who, { type: 'guess', n: s.n, text: 'zzzz' })).verdict, 'no');
  const fast = await act(who, { type: 'guess', n: s.n, text: s.card.w });
  assert.deepEqual([fast.ok, fast.why], [false, 'fast']);
  assert.ok(fast.wait > 0 && fast.wait <= 1000);
  await fails(who, C2S.act, { move: { type: 'guess', n: s.n, text: 'a'.repeat(61) } }, 'validation');
  await sleep(fast.wait + 5);
  assert.equal((await act(who, { type: 'guess', n: s.n, text: s.card.w.toUpperCase() })).ok, true);
  assert.equal(state(code).phase, 'roll');
  for (const one of people) for (const msg of one.ws.messages) if (msg.t === S2C.room && msg.state?.phase === 'draw' && !msg.state.drawers.includes(msg.you.seat)) assert.ok(!textsOf([msg.state, msg.events]).includes(s.card.w), 'la palabra ha viajado antes de tiempo');
});

test('quien dibuja no hace gestos; los demás, mientras se dibuja, solo ánimos', async () => {
  const { at, people, dibujar } = await jugando(), s = await dibujar(), seat = s.people.findIndex((_, i) => !s.drawers.includes(i));
  assert.match((await fails(at(s.drawers[0]), C2S.emote, { kind: 'emote', id: '👍' }, 'emote_wait')).message, /dibuja/);
  await fails(at(seat), C2S.emote, { kind: 'emote', id: '😮' }, 'emote_wait');
  await ok(at(seat), C2S.emote, { kind: 'emote', id: '👍' });
  const secret = people.find((p) => last(p).state.you.can.guess === 'play');
  srv.room(last(secret).code).engine.t.state = { ...s, quiet: [last(secret).you.seat] };
  assert.match((await fails(secret, C2S.emote, { kind: 'emote', id: '👍' }, 'emote_wait')).message, /sabe la palabra/);
});

test('los emotes tampoco sirven de chuleta: quien dibuja o sabe la palabra, ninguno, ni chocar; los demás, solo los de ánimo; su rueda lo sabe', async () => {
  const { code, people, at, dibujar } = await jugando(), first = state(code), wheel = (who) => DRAWN_EMOTES.filter((emote) => valeAhora(emote, last(who).you.moment, srv.ctx.now())).map(({ id }) => id);
  const ANIMOS = ['choca', 'animo', 'encanta', 'calma', 'escalera'];
  for (const who of people) give(srv, who, 'risa', 'escalera');
  assert.deepEqual([first.phase, last(at(first.drawers[0])).you.moment], ['look', { solo: 'nada' }], 'ya mirando la tarjeta');
  const s = await dibujar(), artist = at(s.drawers[0]), seat = s.people.findIndex((_, i) => !s.drawers.includes(i)), other = at(seat);
  for (const who of people) await until(who, (m) => m.seq === srv.room(code).seq);
  assert.deepEqual([last(artist).you.moment, wheel(artist), fraseVale(last(artist).you.moment)], [{ solo: 'nada' }, [], false]);
  assert.deepEqual([last(other).you.moment, wheel(other).sort(), fraseVale(last(other).you.moment)], [{ solo: 'animos' }, [...ANIMOS].sort(), false]);
  for (const em of ['pienso', 'ostras', 'hola', 'risa']) assert.equal((await fails(other, C2S.emote, { kind: 'emote', em }, 'emote_wait')).message, 'Ahora, solo ánimos.');
  await fails(other, C2S.emote, { kind: 'phrase', id: '¡Bien jugado!' }, 'emote_wait');
  await ok(other, C2S.emote, { kind: 'emote', em: 'choca' });
  await fails(artist, C2S.emote, { kind: 'emote', em: 'encanta' }, 'emote_wait');
  await fails(artist, C2S.emote, { kind: 'emote', em: 'choca', to: last(other).you.id }, 'emote_wait');
  srv.room(code).engine.t.state = { ...s, knows: [seat] };
  assert.deepEqual(srv.hub.emoteMoment(srv.room(code), srv.room(code).members.get(last(other).you.id)), { solo: 'nada' });
  srv.room(code).engine.t.state = { ...s, phase: 'roll' };                                   // entre dibujo y dibujo, todo
  assert.deepEqual(people.map((who) => srv.hub.emoteMoment(srv.room(code), srv.room(code).members.get(last(who).you.id))), [{}, {}, {}, {}]);
  await ok(artist, C2S.emote, { kind: 'phrase', id: '¡Bien jugado!' });
});

test('el profe ve sus mesas con la palabra y el dibujo, sin que nadie lo note; y quien no es su profe, no', async () => {
  const { teacher, people, id, code, at, dibujar } = await jugando(), other = await srv.player({ teacher: true });
  await fails(people[0], C2S.class, { group: id }, 'not_found');
  await fails(other, C2S.class, { group: id }, 'not_found');
  await fails(other, C2S.classDo, { group: id, code, do: 'close' }, 'not_found');
  const seen = await ok(teacher, C2S.class, { group: id });
  assert.deepEqual([seen.tables.length, seen.people.length, seen.people.every((p) => p.table === code)], [1, 4, true]);
  srv.db.prepare("UPDATE class_group_members SET alias = 'Alba P.' WHERE user_id = ?").run(people[1].id);
  assert.equal((await ok(teacher, C2S.class, { group: id })).people.find((p) => p.id === people[1].id).name, 'Alba P.', 'con el nombre que le ha puesto él');
  assert.equal(JSON.stringify(last(people[0])).includes('Alba P.'), false, 'y eso no sale de su panel');
  const s = await dibujar();
  const table = await until(teacher, (m) => m.code === code && m.table?.state.phase === 'draw', { t: S2C.classOne });
  assert.equal(table.table.state.word.w, s.card.w);
  assert.equal(last(people[0]).watching.length, 0);
  // la tinta le llega con el código de la mesa, y a la otra profe, no
  const pen = createWriter(), who = at(s.drawers[0]), sheet = `${s.n}.${s.drawers[0]}`;
  who.ws.send({ t: 'tb_ink', sheet, at: 0, d: pen.begin(0, 0, 100, 100) });
  const ink = await until(teacher, (m) => m.sheet === sheet && m.d, { t: 'tb_ink' });
  assert.equal(ink.code, code);
  teacher.ws.send({ t: 'tb_ink_get', code, sheet, v: 0, have: 0 });
  await until(teacher, (m) => m.at === 0 && m.d === ink.d, { t: 'tb_ink' });
  // borra la lámina: en blanco para todo el mundo
  await ok(teacher, C2S.classDo, { group: id, code, do: 'wipe', sheet });
  await until(who, (m) => m.sheet === sheet && m.v > 0, { t: 'tb_ink' });
  // quita el lápiz: solo lo ve esa persona
  const drawer = last(who).you, name = drawer.id;
  await ok(teacher, C2S.classDo, { group: id, code, do: 'pencil', id: name, on: false });
  assert.equal(last(who).state.you.pencil, false);
  assert.ok(people.filter((p) => p !== who).every((p) => !JSON.stringify(last(p)).includes('"pencil":false')));
  // «¡Mirad al profe!», a todas; y sigue
  assert.deepEqual((await ok(teacher, C2S.classDo, { group: id, do: 'pause' })).tables, 1);
  assert.deepEqual([last(people[1]).phase, last(people[1]).draw.stopped], ['paused', true]);
  await ok(teacher, C2S.classDo, { group: id, do: 'resume' });
  assert.deepEqual([last(people[1]).phase, last(people[1]).draw.stopped], ['playing', false]);
  await ok(teacher, C2S.classDo, { group: id, code, do: 'bell' });
  assert.equal(last(people[1]).state.bell, true);
  await ok(teacher, C2S.classDo, { group: id, do: 'close' });
  assert.equal((await until(people[1], (m) => m.code === code, { t: S2C.left })).reason, 'teacher');
  const { settle } = srv.classics.calls;
  assert.equal(settle.at(-1).reason, 'teacher');
});

test('avisar: guarda ese dibujo, solo lo ve el profe y nadie de la mesa se entera; tres por partida', async () => {
  const { teacher, people, id, code, at, dibujar } = await jugando();
  await ok(teacher, C2S.class, { group: id });
  const s = await dibujar(), who = at(s.drawers[0]), mate = people.find((p) => last(p).state.you.team === last(who).state.you.team && p !== who), sheet = `${s.n}.${s.drawers[0]}`, pen = createWriter();
  await fails(mate, C2S.tell, { sheet }, 'not_now');                                              // todavía no hay nada dibujado
  who.ws.send({ t: 'tb_ink', sheet, at: 0, d: pen.begin(0, 0, 100, 100) });
  await until(mate, (m) => m.sheet === sheet, { t: 'tb_ink' });
  const before = people.map((p) => p.ws.messages.length);
  await ok(mate, C2S.tell, { sheet });
  await fails(who, C2S.tell, { sheet }, 'not_now');                                               // de lo tuyo no se avisa
  await sleep(30);
  assert.deepEqual(people.map((p, i) => p.ws.messages.length - before[i] - (p === mate || p === who ? 1 : 0)), [0, 0, 0, 0], 'a nadie más le ha llegado nada');
  const row = srv.db.prepare('SELECT * FROM draw_reports WHERE game_id = ?').get(srv.room(code).gameId);
  assert.deepEqual([row.group_id, row.user_id, row.by_id, row.word], [id, who.id, mate.id, s.card.w]);
  assert.equal((await until(teacher, (m) => m.table?.notes === 1, { t: S2C.classOne })).code, code);
});

test('el profe reparte: mesas esperando a su gente, «Tu mesa» a cada cual, y allí nadie echa ni cambia nada', async () => {
  const teacher = await srv.player({ teacher: true }), people = await srv.players(8), id = clase(teacher, people), [a, b] = [people.slice(0, 4), people.slice(4)];
  await ok(teacher, C2S.class, { group: id });
  const { codes } = await ok(teacher, C2S.classDo, { group: id, do: 'open', config: { length: 'short' }, tables: [a.map((p) => p.id), b.map((p) => p.id)] });
  assert.equal(codes.length, 2);
  const called = await until(a[0], () => true, { t: S2C.called });
  assert.deepEqual([called.called.code, typeof called.called.sign], [codes[0], 'string']);
  await srv.drop(a[1]); await srv.connect(a[1]);
  assert.equal((await until(a[1], (m) => m.called, { t: S2C.session })).called.code, codes[0]);
  // solo entra quien ha puesto él, aunque sepa el código; ni se puede invitar a nadie más
  await fails(b[0], C2S.join, { code: codes[0] }, 'other_table');
  await fails(b[0], C2S.watch, { code: codes[0] }, 'other_table');
  for (const p of a) await ok(p, C2S.join, { code: codes[0] });
  srv.befriend(a[0], b[0]);
  await fails(a[0], C2S.invite, { userId: b[0].id }, 'other_table');
  await fails(a[0], C2S.config, { patch: { length: 'long' } }, 'not_host');
  await fails(a[0], C2S.kick, { id: last(a[1]).you.id }, 'not_host');
  assert.equal((await fails(a[0], C2S.start, {}, 'not_host')).message, 'Empieza tu profe.', 'nadie se queda fuera por llegar el último');
  // con la clase en «nunca» no se reparte
  srv.db.prepare("UPDATE draw_groups SET play = 'never' WHERE group_id = ?").run(id);
  await fails(teacher, C2S.classDo, { group: id, do: 'open', tables: [a.map((p) => p.id)] }, 'class_off');
  srv.db.prepare("UPDATE draw_groups SET play = 'always' WHERE group_id = ?").run(id);
  // entra alguien y sale: la mesa sigue abierta para los demás
  await ok(b[0], C2S.join, { code: codes[1] });
  await ask(b[0], C2S.leave);
  assert.ok(srv.room(codes[1]));
  const { tables } = await ok(teacher, C2S.classDo, { group: id, do: 'start' });
  assert.equal(tables, 1, 'empieza la que tiene gente');
  assert.equal(last(a[0]).phase, 'playing');
  // quien llega tarde: el profe le dice su mesa, mira y entra en la siguiente; y si le cambian de mesa, vale la última
  const late = await srv.player();
  srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 0, '2026-12-26')").run(id, late.id);
  await ok(teacher, C2S.classDo, { group: id, code: codes[1], do: 'call', user: late.id });
  await ok(teacher, C2S.classDo, { group: id, code: codes[0], do: 'call', user: late.id });
  assert.deepEqual([srv.room(codes[1]).reserved.includes(late.id), srv.room(codes[0]).reserved.includes(late.id)], [false, true]);
  await srv.drop(late); await srv.connect(late);
  assert.equal((await until(late, (m) => m.called, { t: S2C.session })).called.code, codes[0]);
  await ok(late, C2S.join, { code: codes[0] });
  assert.deepEqual([last(late).you.seat, last(late).watching.length], [null, 1]);
  await fails(teacher, C2S.classDo, { group: id, code: codes[0], do: 'call', user: teacher.id }, 'not_found');
  // en la otra han venido tres de cuatro: para equipos no llega, y el profe la empieza igual
  for (const p of b.slice(0, 3)) await ok(p, C2S.join, { code: codes[1] });
  const photo = (await ok(teacher, C2S.class, { group: id })).tables.find((t) => t.code === codes[1]);
  assert.deepEqual([photo.people.length, photo.missing], [3, [b[3].id]]);
  await ok(teacher, C2S.classDo, { group: id, code: codes[1], do: 'start' });
  assert.deepEqual([last(b[0]).phase, last(b[0]).config.mode], ['playing', 'all']);
  // si el profe se sienta en una de las suyas, la lleva también desde dentro
  const { codes: [own] } = await ok(teacher, C2S.classDo, { group: id, do: 'open', tables: [[late.id]] });
  await ok(teacher, C2S.join, { code: own });
  await ok(teacher, C2S.config, { patch: { mode: 'duo' } });
  await ask(late, C2S.leave); await ok(late, C2S.join, { code: own });
  await ok(teacher, C2S.start);
  assert.equal(last(late).phase, 'playing');
});

test('el profe echa a alguien y cambia las opciones de una mesa sin sentarse; y si se arrepiente, vuelve a llamarle', async () => {
  const teacher = await srv.player({ teacher: true }), people = await srv.players(5), id = clase(teacher, people), { codes: [code] } = await ok(teacher, C2S.classDo, { group: id, do: 'open', tables: [people.map((p) => p.id)] }), teach = (data) => ({ group: id, code, ...data }), [host, one] = people;
  for (const p of people) await ok(p, C2S.join, { code });
  await ok(teacher, C2S.classDo, teach({ do: 'config', patch: { length: 'short' } }));
  assert.equal(last(host).config.length, 'short');
  assert.equal((await fails(teacher, C2S.classDo, teach({ do: 'config', patch: { length: 'eterna' } }), 'validation')).details.field, 'length');
  await ok(teacher, C2S.classDo, teach({ do: 'kick', id: last(host).you.id }));                 // también a quien llegó primero
  assert.equal((await until(host, () => true, { t: S2C.left })).reason, 'moved');
  await fails(host, C2S.join, { code }, 'other_table');
  await ok(teacher, C2S.classDo, teach({ do: 'call', user: host.id }));
  await ok(host, C2S.join, { code });
  await ok(teacher, C2S.classDo, teach({ do: 'start' }));
  await ok(teacher, C2S.classDo, teach({ do: 'kick', id: last(one).you.id }));                  // y a mitad de la partida
  assert.equal(last(host).state.gone.filter(Boolean).length, 1);
  await fails(teacher, C2S.classDo, teach({ do: 'config', patch: { length: 'long' } }), 'wrong_phase');
  await fails(teacher, C2S.classDo, teach({ do: 'kick', id: 'p99' }), 'not_found');
});

test('en una mesa de la clase abierta por ellos, a quien echa el profe no vuelve con el código', async () => {
  const teacher = await srv.player({ teacher: true }), [ana, leo] = await srv.players(2), group = clase(teacher, [ana, leo]), code = await abrir(ana, [leo]);
  await ok(teacher, C2S.classDo, { group, code, do: 'kick', id: last(leo).you.id });
  await fails(leo, C2S.join, { code }, 'banned');
  await ok(teacher, C2S.classDo, { group, code, do: 'call', user: leo.id });
  await ok(leo, C2S.join, { code });
});

test('«Este no vale», cuando ya lo han acertado: la ficha no se queda donde estaba; y si el profe llega tarde, se le dice y no paga el siguiente', async () => {
  const { teacher, people, id, code, at, dibujar } = await jugando();
  const s = await dibujar(), who = people.find((p) => last(p).state.you.can.guess === 'play' && s.teams.some((t) => t.queue.includes(last(p).you.seat) && t.queue.includes(s.drawers[0]))), sheet = `${s.n}.${s.drawers[0]}`, pen = createWriter(), halt = (n) => ok(teacher, C2S.classDo, { group: id, code, do: 'halt', n });
  at(s.drawers[0]).ws.send({ t: 'tb_ink', sheet, at: 0, d: pen.begin(0, 0, 100, 100) });
  await until(who, (m) => m.sheet === sheet, { t: 'tb_ink' });
  await act(who, { type: 'guess', n: s.n, text: s.card.w });
  await act(who, { type: 'roll', n: s.n });
  assert.ok(state(code).teams.some((t) => t.at > 0));
  await halt(s.n);
  assert.deepEqual([state(code).teams.map((t) => t.at), state(code).log, last(who).events.some((e) => e.t === 'halt') || state(code).n > s.n], [[0, 0], [], true]);
  const { n } = state(code), late = await halt(s.n);
  assert.deepEqual([late.ok, late.why, state(code).n], [false, 'late', n]);
  // ya no se ve en la mesa, pero quien lo ha visto puede avisar, y al profe le sale
  who.ws.send({ t: 'tb_ink_get', sheet, v: 0, have: 0 });
  await until(who, (m) => m.sheet === sheet && m.none, { t: 'tb_ink' });
  await ok(teacher, C2S.class, { group: id });
  teacher.ws.send({ t: 'tb_ink_get', code, sheet, v: 0, have: 0 });
  await until(teacher, (m) => m.sheet === sheet && m.d, { t: 'tb_ink' });
  assert.equal((await ok(who, C2S.tell, { sheet })).ok, true);
  assert.equal(srv.db.prepare('SELECT word FROM draw_reports WHERE sheet = ? AND game_id = ?').pluck().get(sheet, srv.room(code).gameId), s.card.w);
});

test('pedir tinta con un código que no es de una clase tuya no dice nada, ni si esa mesa existe; ni a quien ha dejado de ser su profe', async () => {
  const { teacher, id, code, dibujar } = await jugando(), [cards, nosy] = await srv.players(2), { code: other } = await ok(cards, C2S.create, { game: 'raya' }), s = await dibujar(), sheet = `${s.n}.${s.drawers[0]}`;
  const heard = async (who, from) => { await sleep(40); return who.ws.messages.slice(from).filter((m) => m.t === 'tb_ink').length; }, asks = (who) => { const from = who.ws.messages.length; for (const one of [other, code, 'ZZZZZ']) who.ws.send({ t: 'tb_ink_get', code: one, sheet, v: 0, have: 0 }); return heard(who, from); };
  assert.equal(await asks(nosy), 0);
  assert.equal(srv.room(other).ink, undefined, 'a una mesa sin tinta no se le crea nada');
  await ok(teacher, C2S.class, { group: id });
  assert.equal(await asks(teacher), 1, 'la suya, y solo la suya');
  for (const odd of ['toString', 'constructor', '__proto__']) teacher.ws.send({ t: 'tb_ink_get', code, sheet: odd, v: 0, have: 0 });
  await ok(teacher, C2S.classDo, { group: id, code, do: 'wipe', sheet: 'toString' });
  srv.db.prepare('UPDATE users SET is_teacher = 0 WHERE id = ?').run(teacher.id);
  assert.equal(await asks(teacher), 0);
});

test('«¡Otra!» no deja a nadie fuera: con dos que lo digan juegan los cinco, y a su manera; quien ha dicho que no, no', async () => {
  const { againStayMs } = srv.hub.timings, teacher = await srv.player({ teacher: true }), people = await srv.players(5), code = (clase(teacher, people), await abrir(people[0], people.slice(1)));
  const acabar = () => { srv.hub.play(srv.room(code), () => srv.room(code).engine.command((s) => ({ state: { ...s, phase: 'end', end: { winners: [], reason: 'lap', team: null } }, events: [] }))); assert.equal(srv.room(code).phase, 'finished'); };
  srv.hub.setTimings({ againStayMs: 300 });
  try {
    await ok(people[0], C2S.start); acabar();
    for (const p of people.slice(0, 2)) await ok(p, C2S.again, { yes: true });
    assert.deepEqual([last(people[4]).clock.kind, last(people[4]).clock.ms], ['again', 300], 'se ve cuánto queda para contestar');
    await until(people[4], (m) => m.phase === 'playing');
    assert.deepEqual([last(people[4]).config.mode, last(people[4]).people.filter((p) => p.seat !== null).length], ['teams', 5]);
    acabar();
    await ok(people[4], C2S.again, { yes: false });
    for (const p of people.slice(0, 4)) await ok(p, C2S.again, { yes: true });
    await until(people[0], (m) => m.phase === 'playing');                                     // ya han contestado los cinco: sin esperar más
    assert.deepEqual([last(people[4]).you.seat, last(people[0]).people.filter((p) => p.seat !== null).length], [null, 4]);
  } finally { srv.hub.setTimings({ againStayMs }); }
});

test('repartir a dúo con impares: nadie se queda fuera, ni al entrar, ni si llega tarde, ni en la revancha', async () => {
  const teacher = await srv.player({ teacher: true }), people = await srv.players(7), id = clase(teacher, people), [a, b, c, d, e, late, more] = people, teach = (data) => ok(teacher, C2S.classDo, { group: id, ...data });
  const { codes } = await teach({ do: 'open', config: { mode: 'duo', answer: 'voice' }, tables: [[a.id, b.id], [c.id, d.id, e.id]] });
  assert.deepEqual(codes.map((code) => [srv.room(code).config.mode, srv.room(code).config.answer]), [['duo', 'voice'], ['all', 'write']], 'la de tres, todos contra todos');
  for (const p of [a, b]) await ok(p, C2S.join, { code: codes[0] });
  for (const p of [c, d, e]) await ok(p, C2S.join, { code: codes[1] });
  // a una de dos que aún espera, llega una tercera persona: cabe
  await teach({ code: codes[0], do: 'call', user: late.id });
  assert.equal(srv.room(codes[0]).config.mode, 'all');
  await ok(late, C2S.join, { code: codes[0] });
  await ask(late, C2S.leave);
  // y si ya juegan las dos, mira, y en la siguiente juegan las tres
  const { codes: [duo] } = await teach({ do: 'open', config: { mode: 'duo' }, tables: [[a.id, b.id]] });
  for (const p of [a, b]) await ok(p, C2S.join, { code: duo });
  await teach({ code: duo, do: 'start' });
  assert.equal(last(a).config.mode, 'duo');
  await teach({ code: duo, do: 'call', user: more.id });
  assert.equal(srv.room(duo).config.mode, 'duo', 'la que se está jugando no cambia');
  await ok(more, C2S.join, { code: duo });
  assert.equal(last(more).you.seat, null);
  srv.hub.play(srv.room(duo), () => srv.room(duo).engine.command((s) => ({ state: { ...s, phase: 'end', end: { winners: [], reason: 'duo', team: null } }, events: [] })));
  assert.equal(srv.room(duo).phase, 'finished');
  for (const p of [a, b]) await ok(p, C2S.again, { yes: true });
  await until(more, (m) => m.phase === 'playing' && m.you.seat !== null);
  assert.deepEqual([last(more).config.mode, last(more).people.filter((p) => p.seat !== null).length], ['all', 3]);
});

test('una mesa llena: el profe se entera, y no se le guarda sitio a quien no cabe', async () => {
  const teacher = await srv.player({ teacher: true }), people = await srv.players(13), id = clase(teacher, people), ids = people.map((p) => p.id);
  const { codes: [code] } = await ok(teacher, C2S.classDo, { group: id, do: 'open', tables: [ids.slice(0, 12)] });
  await fails(teacher, C2S.classDo, { group: id, code, do: 'call', user: ids[12] }, 'room_full');
  assert.equal(srv.room(code).reserved.length, 12);
});

test('repartir otra vez: a nadie se le guarda sitio en dos mesas; y si se borra la cuenta del profe, se cierran las suyas', async () => {
  const teacher = await srv.player({ teacher: true }), other = await srv.player({ teacher: true }), people = await srv.players(4), id = clase(teacher, people), mine = clase(other, people), ids = people.map((p) => p.id);
  const { codes: [first] } = await ok(teacher, C2S.classDo, { group: id, do: 'open', tables: [ids] }), { codes: [again] } = await ok(teacher, C2S.classDo, { group: id, do: 'open', tables: [ids] });
  assert.deepEqual([srv.room(first).reserved, srv.room(again).reserved], [[], ids]);
  await ok(people[0], C2S.join, { code: again });
  await ok(people[1], C2S.create, { game: 'draw', group: mine });
  srv.services.accountData.deleteUser(teacher.id);
  assert.equal((await until(people[0], (m) => m.t === S2C.left, { t: S2C.left })).reason, 'class');
  await sleep(20);
  assert.equal(srv.room(again), undefined);
  assert.equal([...srv.hub.rooms.values()].filter((room) => room.group === mine).length, 1, 'la de otra clase sigue');
});

test('«¡Mirad al profe!» vale también para las mesas que empiezan después, y caduca sola', async () => {
  const teacher = await srv.player({ teacher: true }), people = await srv.players(2), id = clase(teacher, people), { stopMaxMs } = srv.hub.timings;
  await ok(teacher, C2S.class, { group: id });
  await ok(teacher, C2S.classDo, { group: id, do: 'pause' });
  assert.equal((await ok(teacher, C2S.class, { group: id })).stopped, true);
  const code = await abrir(people[0], [people[1]], { config: { mode: 'duo' } });
  await ok(people[0], C2S.start);
  assert.deepEqual([last(people[1]).phase, last(people[1]).draw.stopped], ['paused', true]);
  srv.hub.setTimings({ stopMaxMs: 1 });
  await sleep(5);
  assert.equal((await ok(teacher, C2S.class, { group: id })).stopped, false);
  srv.hub.setTimings({ stopMaxMs });
  await ok(teacher, C2S.classDo, { group: id, do: 'close' });
  assert.equal(srv.room(code), undefined);
});

test('nadie se cuela por la partida rápida; y quien no tiene permiso para jugar en línea se le dice al profe', async () => {
  const teacher = await srv.player({ teacher: true }), [ana, leo] = await srv.players(2), id = clase(teacher, [ana, leo]);
  await fails(ana, C2S.queue, { game: 'draw' }, 'validation');
  await fails(ana, C2S.queue, { game: 'draw', variants: ['classic'] }, 'validation');
  srv.db.prepare("UPDATE users SET online_permission = 'off' WHERE id = ?").run(leo.id);
  const { people } = await ok(teacher, C2S.class, { group: id });
  assert.deepEqual(people.map((p) => [p.id, p.allowed]).sort((a, b) => a[0] - b[0]), [[ana.id, true], [leo.id, false]]);
});
