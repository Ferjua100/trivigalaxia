// Dibuja y adivina · UNA CLASE QUE JUEGA SOLA (docs/DIBUJA.md §17.1): el servidor de verdad, con una clase de 3.º y su profe. Cada persona es un robot que entra, hace garabatos,
// dice palabras y acierta a ratos. A las que se dejan libres se juega con un navegador. No es una prueba: es para mirar las pantallas mientras se hacen.
//
//   node tests/dibuja-robots.mjs [--puerto 5966] [--gente 19] [--libres 1] [--profe] [--minutos 20] [--prisa 1] [--voz] [--manera teams|all|duo]
//     --libres n     las n primeras personas no son robots: se entra con el nombre y la contraseña que se escriben al arrancar
//     --profe        tampoco lo es quien da la clase: reparte, empieza y manda desde el navegador. Sin esto, reparte y empieza solo
//     --prisa k      los tiempos, k veces más cortos
//   node tests/dibuja-robots.mjs --ejemplos tests/fixtures/dibuja-ejemplos.js
//     rehace los mensajes de ejemplo: uno de verdad de cada situación. Ninguno está escrito a mano. No van en public/: llevan palabras del banco
//
//   node tests/dibuja-robots.mjs --partidas 100 [--semilla 1] [--prisa 100] [--gente 41] [--segundos 100]
//     PARTIDAS AL AZAR (§18.2): de todas las maneras, a toda velocidad, con gente que se va, se cae, vuelve y avisa, y un profe que para dibujos, borra, quita lápices, saca, llama y pausa. Cada
//     mensaje se mira con tests/fixtures/dibuja-forma.js. Todas tienen que acabar, sin un error del servidor y sin que la palabra salga de donde debe. Sale con 1 si algo falla
//
// La base de datos es nueva y se borra al acabar. Se para con Ctrl+C, o sola al pasar los minutos.
import { readFileSync, writeFileSync } from 'node:fs';
import { AVATARS } from '../shared/catalog.js';
import { EMOTES } from '../shared/constants.js';
import { C2S, S2C } from '../shared/clasicos/online.js';
import { HELPS, tablesFor } from '../shared/clasicos/dibuja/opciones.js';
import { COLORS, WIRE, createWriter, sheetId } from '../shared/clasicos/dibuja/tinta.js';
import { createRng } from '../server/lib/rng.js';
import { classProblems, leakProblems, roomProblems, sizeProblem, textsOf } from './fixtures/dibuja-forma.js';
import { TEST_PASSWORD } from './helpers.js';
import { rid, sleep, startTableServer } from './mesas-kit.js';

const NAMES = 'Nora Leo Alma Vega Hugo Iker Bruno Teo Elsa Lola Sara Duna Omar Iris Unai Candela Nico Paula Gael Noa Adam Eva Izan Carla Mateo Julia Biel Lara Dario Olivia Marc Inés Pol Aitana Saúl Vera Yago Celia Ona Rubén Mara'.split(' ');
const FACES = AVATARS.filter((x) => x.obtain.type === 'free').map((x) => x.id);
const arg = (name, normal) => { const at = process.argv.indexOf(`--${name}`), next = process.argv[at + 1]; return at < 0 ? normal : next === undefined || next.startsWith('--') ? true : Number.isNaN(Number(next)) ? next : Number(next); };
const between = (a, b) => a + Math.random() * (b - a), one = (list) => list[Math.floor(Math.random() * list.length)];
const BANK = JSON.parse(readFileSync(new URL('../content/dibuja/palabras.json', import.meta.url), 'utf8')).words.map((x) => x.w);

/** Un garabato, a trocitos: rayas, cajas y redondeles de colores. */
function* sketch() {
  const pen = createWriter();
  for (let k = 0; k < 9; k++) {
    const color = Math.floor(between(0, COLORS.length)), x = between(120, 560), y = between(100, 400), w = between(60, 220), h = between(50, 180), kind = one(['caja', 'redondel', 'raya']);
    const at = { caja: (t) => (t < 0.25 ? [x + w * t * 4, y] : t < 0.5 ? [x + w, y + h * (t - 0.25) * 4] : t < 0.75 ? [x + w - w * (t - 0.5) * 4, y + h] : [x, y + h - h * (t - 0.75) * 4]), redondel: (t) => [x + w / 2 * (1 + Math.cos(t * 6.4)), y + h / 2 * (1 + Math.sin(t * 6.4))], raya: (t) => [x + w * t, y + h * (0.5 + 0.4 * Math.sin(t * 9))] }[kind];
    let d = pen.begin(color, k % 3 ? 0 : 1, ...at(0));
    for (let i = 1; i <= 24; i++) { d += pen.point(...at(i / 24)); if (i % 6 === 0) { yield d; d = ''; } }
    yield d + pen.lift();
  }
}

/** Lo que está viendo esa persona, dicho en pocas palabras: es el nombre del ejemplo. */
export function situation(m) {
  const { state: s, config } = m, you = s?.you, voice = config.answer === 'voice' && !['look', 'roll', 'show'].includes(s?.phase), mode = `${{ teams: 'por equipos', all: 'todos contra todos', duo: 'a dúo' }[config.mode]}${voice ? ', en voz alta' : ''}`;
  if (m.phase === 'lobby') return `espera · ${mode}${m.draw.batch ? ', repartida' : ''}`;
  if (m.phase === 'finished') return `final · ${mode} · ${m.final.reason}${you ? '' : ' · mirando'}`;
  if (m.phase === 'paused') return `pausa · ${m.draw.stopped ? 'el profe' : m.alone ? 'a solas' : 'reinicio'}`;
  const doing = !you ? 'mirando' : you.can.undo !== null ? 'he dicho que la tienen' : you.drawing ? 'dibujo yo' : you.got ? 'ya la tengo' : you.secret ? 'pillada en secreto' : you.can.roll ? 'tira mi equipo' : you.can.guess === 'play' ? (you.how === 'tiles' ? 'adivino con fichas' : 'adivino') : you.can.guess === 'secret' ? 'espero' : 'miro';
  return `${s.phase} · ${mode}${s.all && config.mode === 'teams' && s.phase !== 'roll' ? ', todos a la vez' : ''} · ${doing}`;
}

/** Quien juega solo. Cada cosa la hace una vez, pasado un rato. `srv.room()` le chiva la palabra. */
export function createRobot(srv, p, { speed, note }) {
  const plans = new Map();
  p.m = null; p.called = null; p.games = 0;
  const send = (t, data = {}) => p.ws.send({ t, rid: rid(), ...data }), act = (move) => send(C2S.act, { turnSeq: p.m.turnSeq, move });
  const once = (key, ms, fn) => { const now = Date.now(); if (!plans.has(key)) plans.set(key, now + ms / speed); else if (plans.get(key) !== null && plans.get(key) <= now) { plans.set(key, null); fn(); } };
  function read() {
    p.ws.drain();
    for (const m of p.ws.messages.splice(0)) {
      if (m.t === S2C.room) { if (m.phase === 'finished' && p.m?.phase !== 'finished') p.games += 1; p.m = m; } else if (m.t === S2C.called || (m.t === S2C.session && m.called)) p.called = m.called; else if (m.t === S2C.left) p.m = null;
      note(p, m);
    }
  }
  function draw(s, seat) {
    const id = sheetId(s.n, seat);
    if (p.sheet?.id !== id) p.sheet = { id, at: 0, next: 0, pen: sketch() };
    if (Date.now() < p.sheet.next) return;
    const { value } = p.sheet.pen.next(); p.sheet.next = Date.now() + between(300, 1100) / speed;
    if (value) { p.ws.send({ t: WIRE.put, sheet: id, at: p.sheet.at, d: value }); p.sheet.at += value.length; }
  }
  function guess(s, m, secret) {
    const word = srv.room(m.code)?.engine?.t.state.card?.w;
    if (Date.now() - (p.said ?? 0) < 1100) return;                              // un intento por segundo (GUESS_MS)
    const say = (text) => { p.said = Date.now(); act({ type: 'guess', n: s.n, text }); };
    if (word) once(`bien ${s.n}`, Math.random() < (secret ? 0.3 : 0.6) ? between(9000, 48_000) : 1e9, () => say(word));
    if (Date.now() - (p.said ?? 0) >= 1100) once(`mal ${s.n} ${Math.floor(Date.now() / (7000 / speed))}`, between(500, 6000), () => say(one(BANK)));
  }
  p.step = () => {
    read();
    const { m } = p, mine = p.called?.code;
    if (mine && (!m || (m.code !== mine && m.phase !== 'playing'))) return once(`entra ${mine}`, between(500, 3000), () => send(C2S.join, { code: mine }));
    if (!m) return undefined;
    if (m.phase === 'finished' && m.you.seat !== null && !m.draw.enough) return once(`otra ${m.code} ${p.games}`, between(4000, 9000), () => send(C2S.again, { yes: true }));
    const s = m.state, can = s?.you?.can;
    if (m.phase !== 'playing' || !can) return undefined;
    if (can.ready) once(`lista ${s.n}`, between(2000, 5000), () => act({ type: 'ready', n: s.n }));
    if (can.roll) once(`dado ${s.n}`, between(900, 3000), () => act({ type: 'roll', n: s.n }));
    if (s.phase === 'draw' && s.you.drawing && s.you.pencil !== false) draw(s, m.you.seat);
    if (can.claim) once(`tienen ${s.n} ${s.hits ?? ''}`, between(12_000, 50_000), () => act({ type: 'claim', n: s.n }));
    if (can.guess) guess(s, m, can.guess === 'secret');
    return undefined;
  };
  return p;
}

/** La clase: su gente y su profe, apuntados de verdad. */
export async function openClass({ port = 0, people: n = 19, grade = 3, speed = 1, timings = {} } = {}) {
  const srv = await startTableServer({ classics: 'real', timings: { gameScale: 1 / speed, animScale: 1 / speed, ...timings }, config: { PORT: port } });
  const ready = (who) => { srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true'), '$.onlineIntroSeen', json('true')) WHERE id = ?").run(who.id); return who; };
  const teacher = ready(await srv.registerUser({ username: 'Profe', grade: 6, teacher: true })), people = [];
  for (let i = 0; i < n; i++) people.push(ready(await srv.registerUser({ username: NAMES[i] ?? `Robot${i}`, grade, avatar: FACES[i % FACES.length] })));
  const now = Date.now(), group = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, grade, created_at, updated_at) VALUES (?, '3.º A', 'azul', 'TERCER', ?, ?, ?)").run(teacher.id, grade, now, now).lastInsertRowid);
  for (const { id } of people) srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, ?, '2026-12-26')").run(group, id, now);
  return { srv, teacher, people, group };
}

async function main() {
  const speed = Number(arg('prisa', 1)), free = Number(arg('libres', 0)), minutes = Number(arg('minutos', 20)), human = Boolean(arg('profe', false));
  const { srv, teacher, people, group } = await openClass({ port: Number(arg('puerto', 5966)), people: Number(arg('gente', 19)), speed });
  let over = false;
  process.on('SIGINT', () => { over = true; }); process.on('SIGTERM', () => { over = true; });
  const errors = new Map(), note = (p, m) => { if (m.t === 'error' && !['late'].includes(m.code)) errors.set(`${m.code}: ${m.message}`, (errors.get(`${m.code}: ${m.message}`) ?? 0) + 1); };
  const robots = []; for (const p of people.slice(free)) robots.push(createRobot(srv, await srv.connect(p), { speed, note }));
  const say = (...text) => console.log(...text), open = (code) => `${srv.url}/#/clasicos/mesa/${code}`;
  say(`\n${srv.url} · contraseña de todos: ${TEST_PASSWORD}`);
  if (free) say(`Libres: ${people.slice(0, free).map((p) => p.username).join(', ')}`);
  say(human ? `La clase la das tú: entra como Profe en ${srv.url}/#/mis-clases/${group}/dibuja` : 'Reparte y empieza solo.');
  if (!human) {
    await srv.connect(teacher);
    const order = (data) => teacher.ws.send({ t: C2S.classDo, rid: rid(), group, ...data }), mode = arg('manera', 'teams'), size = mode === 'duo' ? 2 : null;
    const counts = size ? Array.from({ length: Math.floor(people.length / size) }, (_, i) => size + (i === 0 ? people.length % size : 0)) : tablesFor(people.length); let from = 0;
    teacher.ws.send({ t: C2S.class, rid: rid(), group });
    order({ do: 'open', config: { mode, answer: arg('voz', false) ? 'voice' : 'write' }, tables: counts.map((n) => people.slice(from, from += n).map((p) => p.id)) });
    await sleep(500);
    for (const p of people.slice(0, free)) { const room = [...srv.hub.rooms.values()].find((r) => r.reserved.includes(p.id)); if (room) say(`${p.username}: ${open(room.code)}`); }
    const all = () => [...srv.hub.rooms.values()].every((r) => r.reserved.every((id) => [...r.members.values()].some((m) => m.userId === id)));
    const until = Date.now() + 120_000;
    const wait = setInterval(() => { if (over || all() || Date.now() > until) { clearInterval(wait); order({ do: 'start' }); say('¡Empezar!'); } }, 500); wait.unref();
  }
  const end = Date.now() + minutes * 60_000, tick = setInterval(() => { for (const p of robots) try { p.step(); } catch (err) { errors.set(String(err.stack), 1); } }, 200);
  const board = setInterval(() => say([...srv.hub.rooms.values()].map((r) => `${r.sign ?? r.code} ${r.phase}${r.engine ? ` ${r.engine.t.state.phase} ${r.engine.t.state.n}` : ''}`).join(' · '), `· ${Math.round(process.memoryUsage().rss / 1e6)} MB`), 30_000);
  while (!over && Date.now() < end) await sleep(300);
  clearInterval(tick); clearInterval(board);
  say('\nPartidas acabadas:', srv.db.prepare("SELECT COUNT(DISTINCT game_id) FROM classic_games WHERE game = 'draw'").pluck().get(), '· errores:', errors.size ? [...errors] : 'ninguno', '· avisos del servidor:', srv.warnings.length ? srv.warnings : 'ninguno');
  await srv.close();
}

// ═════════════════════════ Partidas al azar ═════════════════════════
/** Lo que se puede contestar a quien toca lo que no toca: nada de esto es un fallo. */
const FAIR = new Set(['late', 'emote_wait', 'not_now', 'not_your_turn', 'wrong_phase', 'not_in_room', 'room_not_found', 'room_full', 'watch_full', 'not_enough_players', 'not_host', 'other_table', 'cooldown', 'stale', 'not_found', 'not_playing', 'already_playing', 'not_connected', 'banned']);

/** Una persona que contesta en cuanto le llega algo, y a la que se le puede cortar la conexión. */
class Kid {
  constructor(srv, who, tally) { Object.assign(this, { srv, who, tally, m: null, called: null, waiting: new Map(), up: true, sheet: null, inks: 0 }); }
  async connect() {
    await this.srv.connect(this.who); const { ws } = this.who, seen = ws.messages.splice(0);
    for (const m of seen) this.read(m);
    ws.ws.on('message', (data) => { ws.messages.length = 0; ws.drain(); this.read(JSON.parse(data.toString())); });
    ws.ws.on('close', () => { for (const done of this.waiting.values()) done({ t: 'error', code: 'cut' }); this.waiting.clear(); });
    this.up = true; return this;
  }
  read(m) {
    const { tally, srv } = this; tally.got += 1;
    const room = m.code ? srv.room(m.code) : null, state = room?.engine?.t.state;
    if (m.t === S2C.room) {
      for (const x of [...roomProblems(m), ...leakProblems(m, state), sizeProblem(m)]) if (x) tally.wrong(`${m.code} ${m.config.mode} ${m.phase}: ${x}`);
      this.m = m;
    } else if (m.t === S2C.left) { if (this.m?.code === m.code) this.m = null; } else if (m.t === S2C.called) this.called = m.called;
    else if (m.t !== WIRE.put && this.m?.state) {      // la palabra, en cualquier otra cosa que le llegue
      const mine = srv.room(this.m.code)?.engine?.t.state, seen = this.m.state;
      if (mine?.card && mine.n === seen.n && mine.phase === 'draw' && !seen.word && this.said !== mine.card.w && mine.card.w !== 'draw' && textsOf(m).includes(mine.card.w)) tally.wrong(`la palabra sale en ${JSON.stringify(m).slice(0, 200)}`);
    }
    if (m.t === 'error' && !FAIR.has(m.code)) tally.wrong(`${m.re}: ${m.code} ${m.message} ${JSON.stringify(m.details ?? null)}`);
    if (m.t === 'error') tally.codes[m.code] = (tally.codes[m.code] ?? 0) + 1;
    this.waiting.get(m.rid)?.(m); this.waiting.delete(m.rid);
  }
  send(t, data = {}) {
    const id = rid(), { ws } = this.who;
    if (ws.ws.readyState !== 1) return Promise.resolve({ t: 'error', code: 'cut' });
    return new Promise((done) => { this.waiting.set(id, done); ws.send({ t, rid: id, ...data }); });
  }
  act(move) { this.tally.moves += 1; return this.send(C2S.act, { turnSeq: this.m.turnSeq, move }); }
  async cut(ms) { this.up = false; this.tally.cuts += 1; this.who.ws.ws.terminate(); await sleep(ms); await this.connect(); }
  /** Un paso, el que toque; de vez en cuando, uno que no toca. */
  step(rnd) {
    const { m, tally, srv } = this, s = m?.state, luck = (p) => rnd() < p, pick = (list) => list[Math.floor(rnd() * list.length)];
    if (!this.up || !s || m.phase === 'finished' || m.phase === 'lobby') return;
    if (luck(0.004)) { void this.cut(luck(0.5) ? 10 : rnd() * 600); return; }
    if (luck(0.0012)) { const { code } = m; tally.leaves += 1; void this.send(C2S.leave).then(async () => { if (rnd() < 0.6) { await sleep(rnd() * 200); if (this.up && !this.m) { await this.send(C2S.join, { code }); tally.backs += 1; } } }); return; }
    const sheets = [...s.drawers.map((d) => sheetId(s.n, d))];
    if (luck(0.006)) { void this.send(C2S.tell, { sheet: pick(sheets) }).then((r) => { if (r.t === S2C.did && r.ok) tally.tells += 1; }); }
    if (luck(0.004)) void this.send(C2S.emote, { kind: 'emote', id: pick(EMOTES).id ?? pick(EMOTES) });
    const { you } = s, can = you?.can; if (!can) return;
    if (luck(0.004)) void this.act(pick([{ type: 'letters', n: s.n }, { type: 'draws', on: luck(0.6) }, { type: 'how', how: luck(0.5) ? 'tiles' : 'write' }, { type: 'pass', n: s.n }, { type: 'roll', n: s.n }, { type: 'ready', n: s.n - 1 }, { type: 'claim', n: s.n }, { type: 'undo', n: s.n }]));
    if (can.ready && luck(0.5)) void this.act(can.change && luck(0.15) ? { type: 'change', n: s.n } : { type: 'ready', n: s.n });
    else if (can.roll && luck(0.6)) void this.act({ type: 'roll', n: s.n });
    else if (can.undo !== null && luck(0.15)) void this.act({ type: 'undo', n: can.undo });
    else if (can.claim && luck(0.12)) void this.act({ type: 'claim', n: s.n });
    else if (can.pass && luck(0.03)) void this.act({ type: 'pass', n: s.n });
    else if (can.guess) {
      const room = srv.room(m.code), word = room?.engine?.t.state.card?.w, right = luck(can.guess === 'play' ? 0.09 : 0.03);
      if (word && (right || luck(0.05))) { const me = room.members.get(m.you.id); if (me && luck(0.95)) me.guessAt = 0; this.said = right ? word : null; void this.act({ type: 'guess', n: s.n, text: right ? word : pick(BANK) }); }
    }
    if (s.phase === 'draw' && you.drawing && luck(0.6)) {
      const id = sheetId(s.n, m.you.seat); if (this.sheet?.id !== id) this.sheet = { id, at: 0, pen: sketch() };
      const { value } = this.sheet.pen.next(); if (value) { tally.inks += 1; this.who.ws.send({ t: WIRE.put, sheet: id, at: this.sheet.at, d: value }); this.sheet.at += value.length; }
    }
  }
}

async function many() {
  const games = Number(arg('partidas', 100)), seconds = Number(arg('segundos', 100)), speed = Number(arg('prisa', 100)), n = Number(arg('gente', 41)), rnd = createRng(`mil${arg('semilla', 1)}`), pick = (list) => list[Math.floor(rnd() * list.length)];
  const { srv, teacher, people, group } = await openClass({ port: Number(arg('puerto', 0)), people: n, speed, timings: { scale: 0.02, gameScale: 1 / speed, animScale: 0, lobbySeatMs: 3000, finishedMs: 20_000, stopMaxMs: 1500, againMs: 300, againStayMs: 400, againAllMs: 20 } });
  const { settle } = srv.services.classics; srv.services.classics.settle = (match) => settle({ ...match, durationMs: match.durationMs * speed });      // se paga como si hubieran durado lo que duran
  const problems = [], tally = { got: 0, moves: 0, inks: 0, cuts: 0, leaves: 0, backs: 0, tells: 0, orders: {}, codes: {}, ends: {}, games: 0, broken: 0, wrong: (x) => { if (problems.length < 30 && !problems.includes(x)) { problems.push(x); console.error('✖', x); } } };
  const kids = []; for (const p of people) kids.push(await new Kid(srv, p, tally).connect());
  const profe = new Kid(srv, teacher, tally), readAll = profe.read.bind(profe);
  profe.read = (m) => { if (m.t === S2C.classAll || m.t === S2C.classOne) for (const x of classProblems(m)) tally.wrong(`profe · ${x}`); readAll(m); };
  await profe.connect(); await profe.send(C2S.class, { group });
  const order = async (what, data = {}) => { const r = await profe.send(C2S.classDo, { group, do: what, ...data }); if (r.t === S2C.did) tally.orders[what] = (tally.orders[what] ?? 0) + 1; return r; };
  const list = srv.services.draw.lists.save(teacher.id, { name: 'De clase', text: BANK.slice(0, 30).join('\n') }).list.id, began = Date.now(), goesOn = () => tally.games < games && !problems.length && Date.now() - began < seconds * 1000;
  const configs = (k) => ({
    mode: k === 2 ? 'duo' : k === 3 ? 'all' : pick(['teams', 'teams', 'teams', 'all']), length: pick(['short', 'short', 'short', 'normal', 'long']), together: pick(['some', 'some', 'always']), help: pick(Object.keys(HELPS)), pace: pick(['normal', 'normal', 'calm']),
    words: pick(['fun', 'class']), english: pick(['off', 'off', 'both', 'only']), answer: rnd() < 0.15 && k !== 3 ? 'voice' : 'write',
  });
  async function table(pool) {
    while (goesOn()) {
      for (const kid of pool) { for (let i = 0; i < 200 && !kid.up; i++) await sleep(10); if (srv.hub.seats.has(`u${kid.who.id}`)) await kid.send(C2S.leave); }
      const config = configs(pool.length), dealt = rnd() < 0.5; let made;
      if (config.mode === 'all' && config.answer === 'voice') config.answer = 'write';
      if (dealt) { made = await order('open', { config: { ...config, ...(config.words === 'class' && config.english === 'off' && rnd() < 0.3 && { list }) }, tables: [pool.map((k) => k.who.id)] }); } else made = await pool[0].send(C2S.create, { game: 'draw', config, group });
      if (made.t === 'error' && ['cut', 'already_playing'].includes(made.code)) continue;      // justo se le ha cortado
      const code = made.codes?.[0] ?? made.code, room = srv.room(code); if (!room) { tally.wrong(`no se ha abierto la mesa: ${JSON.stringify([config, made])}`); return; }
      for (const kid of pool) if (dealt || kid !== pool[0]) await kid.send(C2S.join, { code });
      for (const kid of pool) if (rnd() < 0.3) await kid.send(C2S.me, pick([{ team: Math.floor(rnd() * 2) }, { draws: false }, { how: pick(['tiles', 'write', null]) }]));
      let started = dealt ? await order('start', { code }) : await pool[0].send(C2S.start);
      if (started.code === 'not_enough_players' && started.details?.patch) { await pool[0].send(C2S.config, { patch: started.details.patch }); started = await pool[0].send(C2S.start); }
      if (started.t === 'error') { tally.odd = (tally.odd ?? 0) + 1; if (!room.closed) srv.hub.closeRoom(room, 'closed'); continue; }
      for (;;) {
        const { gameId } = room, from = Date.now();
        while (room.phase === 'playing' && !room.closed && room.gameId === gameId) { if (Date.now() - from > 60_000) { const { state: s } = room.engine.t; tally.wrong(`no acaba: ${code} ${s.phase} n ${s.n} ${JSON.stringify(room.engine.t.trace)}`); break; } await sleep(10); }
        if (room.phase === 'playing' && !room.closed) return;
        const why = `${room.config.mode}${room.config.answer === 'voice' ? ' (voz)' : ''} · ${room.engine.over()?.reason ?? 'abandonada'}`; tally.ends[why] = (tally.ends[why] ?? 0) + 1; tally.games += 1;
        const here = pool.filter((kid) => kid.up && kid.m?.code === code);
        if (room.closed || rnd() < 0.5 || here.length < 2 || !goesOn()) break;
        for (const kid of here) if (rnd() < 0.9) void kid.send(C2S.again, { yes: true });
        for (let i = 0; i < 100 && room.gameId === gameId && !room.closed; i++) await sleep(10);
        if (room.gameId === gameId || room.closed) break;
        tally.agains = (tally.agains ?? 0) + 1;
      }
      if (!room.closed) await order('close', { code });
    }
  }
  /** El profe, sin parar. */
  async function boss() {
    while (goesOn()) {
      await sleep(25);
      const rooms = [...srv.hub.rooms.values()].filter((r) => r.phase === 'playing'); if (!rooms.length) continue;
      const room = pick(rooms), { code, engine: { t: { state: s } } } = room, one = pick([...room.members.values()].filter((m) => m.seat !== null)), x = rnd();
      if (x < 0.12) await order('halt', { code, n: rnd() < 0.9 ? s.n : s.n - 1 });
      else if (x < 0.24) await order('wipe', { code, sheet: sheetId(s.n, pick(s.drawers) ?? 0) });
      else if (x < 0.3) await order('pencil', { code, id: one.id, on: false }); else if (x < 0.36) await order('pencil', { code, id: one.id, on: true });
      else if (x < 0.4) { await order('pause', { code }); await sleep(rnd() * 150); if (rnd() < 0.8) await order('resume', { code }); }      // si se le olvida, sigue sola
      else if (x < 0.41) { await order('pause'); await sleep(rnd() * 300); await order('resume'); }
      else if (x < 0.42) await order('bell', { code }); else if (x < 0.43) await order('kick', { code, id: one.id });
      else if (x < 0.45) await order('call', { code, user: pick(people).id });
      else if (x < 0.46) await profe.cut(20).then(() => profe.send(C2S.class, { group }));
      else if (x < 0.5) { const { notes } = srv.services.draw.notes(group); if (notes.length) srv.services.draw.seeNote(group, pick(notes).id); }
    }
  }
  const sizes = []; for (let left = n, i = 0; left >= 2; i++) { const k = Math.min([2, 5, 3, 4, 6, 9, 12][i % 7], left - (left - 1 === [2, 5, 3, 4, 6, 9, 12][i % 7] ? 1 : 0)); sizes.push(k); left -= k; }
  let from = 0; const pools = sizes.map((k) => kids.slice(from, from += k)), tick = setInterval(() => { for (const kid of kids) kid.step(rnd); }, 15);
  await Promise.all([boss(), ...pools.map(table)]); clearInterval(tick); await sleep(700);
  for (const w of srv.warnings) tally.wrong(`registro: ${w.slice(0, 600)}`);
  const all = (sql) => srv.db.prepare(sql).all(), bad = (what, sql) => { for (const row of all(sql).slice(0, 3)) tally.wrong(`cuentas · ${what}: ${JSON.stringify(row)}`); };
  bad('dos veces la misma', 'SELECT user_id, game_id, COUNT(*) AS n FROM classic_games GROUP BY 1, 2 HAVING n > 1'); bad('más de cinco victorias pagadas al día', 'SELECT user_id, SUM(paid_win) AS wins FROM classic_games GROUP BY user_id HAVING wins > 5'); bad('una que paga de más', 'SELECT * FROM classic_games WHERE xp > 135');
  bad('avisos de más', 'SELECT by_id, COUNT(*) AS n FROM draw_reports GROUP BY by_id HAVING n > 10');
  const counters = Object.fromEntries(all("SELECT key, SUM(value) AS n FROM user_counters WHERE key LIKE 'cl:draw:%' GROUP BY key").map(({ key, n: value }) => [key.slice(8), value])), { wrong, ...told } = tally;
  console.log(JSON.stringify({ segundos: Math.round((Date.now() - began) / 1000), mesas: sizes, ...told, logros: counters, palabrasDeClase: all('SELECT COUNT(*) AS n FROM draw_words')[0].n, memoriaMB: Math.round(process.memoryUsage().rss / 1e6), abiertas: srv.hub.stats(), fallos: problems }, null, 1));
  await srv.close(); process.exit(problems.length ? 1 : 0);
}

/** Mesas de todas las maneras a la vez, muy deprisa, hasta que salen todas las situaciones. */
async function examples(file) {
  const speed = 20, found = {}, { srv, teacher, people, group } = await openClass({ people: 41, speed, timings: { finishedMs: 60_000 } });
  const note = (p, m) => { const name = m.t === S2C.room ? situation(m) : m.t === S2C.called ? 'tu mesa' : null; if (name && (!(name in found) || (m.phase === 'lobby' && m.people.length > found[name].people.length) || (m.phase === 'finished' && m.you.seat === 0 && found[name].you.seat))) found[name] = m; };     // los finales, a ser posible, los de quien se sienta en el primer sitio: con ese cuentan las pruebas de la pantalla
  const robots = []; for (const p of people) robots.push(createRobot(srv, await srv.connect(p), { speed, note }));
  await srv.connect(teacher);
  const order = (data) => teacher.ws.send({ t: C2S.classDo, rid: rid(), group, ...data }), look = () => teacher.ws.send({ t: C2S.class, rid: rid(), group }), ids = (a, b) => people.slice(a, b).map((p) => p.id);
  const profe = () => { for (const m of teacher.ws.messages.splice(0)) if (m.t === S2C.classAll && m.tables.some((x) => x.state)) found['el profe · todas'] = m; else if (m.t === S2C.classOne && m.table?.state?.phase === 'draw') found['el profe · una'] ??= m; teacher.ws.drain(); };
  const tick = setInterval(() => { for (const p of robots) if (p.ws.ws.readyState === 1) p.step(); profe(); }, 40);
  for (const id of ids(32, 36)) srv.services.users.setData(id, 'draw:how', 'tiles');
  look();
  for (const [config, tables] of [[{ length: 'short' }, [ids(0, 5), ids(5, 9)]], [{ teams: 4, words: 'class' }, [ids(9, 21)]], [{ mode: 'all', length: 'short' }, [ids(21, 26)]], [{ mode: 'duo' }, [ids(26, 28)]],
    [{ answer: 'voice', length: 'short' }, [ids(28, 32)]], [{ length: 'short' }, [ids(32, 36)]]]) order({ do: 'open', config, tables });
  // y una que abre alguien de la clase por su cuenta, con otra persona mirando
  const [host, ...rest] = robots.slice(36), send = (p, t, data) => p.ws.send({ t, rid: rid(), ...data });
  send(host, C2S.create, { game: 'draw', config: { length: 'short' } }); await sleep(400);
  const own = host.m.code; for (const p of rest) { send(p, p === rest.at(-1) ? C2S.watch : C2S.join, { code: own }); await sleep(60); }
  await sleep(1500); order({ do: 'start' }); send(host, C2S.start, {});
  await sleep(3000); order({ do: 'pause' }); await sleep(500); look(); await sleep(200); order({ do: 'resume' });
  const ends = () => Object.keys(found).filter((x) => x.startsWith('final')).length;
  const rare = ['draw · por equipos, en voz alta · dibujo yo', 'draw · por equipos, en voz alta · miro', 'draw · por equipos, en voz alta · he dicho que la tienen'];      // en voz alta hay una sola mesa: puede hacer falta otra partida
  for (let waited = 0; waited < 120_000 && !(ends() >= 5 && rare.every((x) => x in found)); waited += 200) await sleep(200);
  order({ do: 'bell' }); for (let waited = 0; waited < 15_000 && ends() < 7; waited += 200) await sleep(200);
  order({ do: 'more', code: own });                                             // «Ir acabando» deja la mesa en la galería: que jueguen otra
  for (let waited = 0; waited < 30_000 && !(host.m?.phase === 'playing' && host.m.state.phase === 'draw'); waited += 100) await sleep(100);
  for (const p of rest) p.ws.ws.terminate();                                    // se va todo el mundo menos quien la abrió: «a solas»
  for (let waited = 0; waited < 15_000 && !('pausa · a solas' in found); waited += 200) await sleep(200);
  clearInterval(tick);
  const names = Object.keys(found).sort((a, b) => a.localeCompare(b, 'es'));
  writeFileSync(file, `// Clásicos · DIBUJA Y ADIVINA: mensajes de ejemplo, de verdad (docs/DIBUJA.md §4.4 y §8.3). NO se escribe a mano: node tests/dibuja-robots.mjs --ejemplos tests/fixtures/dibuja-ejemplos.js\n// Uno por situación. Las horas son de cuando se sacaron: para pintar uno, súmale a \`clock.endsAt\` lo que haya pasado desde su \`now\`. Los tiempos van ${speed} veces más deprisa.\nexport const EXAMPLES = {\n${names.map((name) => `  ${JSON.stringify(name)}: ${JSON.stringify(found[name])},`).join('\n')}\n};\n`);
  console.log(`${names.length} ejemplos en ${file}:\n  ${names.join('\n  ')}`);
  if (srv.warnings.length) console.log('avisos del servidor:', srv.warnings);
  await srv.close();
}
if (process.argv[1]?.endsWith('dibuja-robots.mjs')) await (arg('ejemplos', null) ? examples(arg('ejemplos')) : arg('partidas', null) ? many() : main());
