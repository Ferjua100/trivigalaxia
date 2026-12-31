// Dibuja y adivina · CARGA (docs/DIBUJA.md §5.3 y §18.2): tres clases de 25 dibujando a la vez, a ritmo de persona, con sus tres profes mirándolas todas, contra un servidor de verdad en otro proceso con 400 MB.
// No es una prueba de `npm test`: se lanza a mano y escribe memoria, procesador, mensajes y retraso.
//
//   node tests/dibuja-carga.mjs [--clases 3] [--gente 25] [--segundos 60] [--puerto 5867] [--semilla 1]
//
// Quien dibuja manda un lote cada 125 ms, como la pantalla. Quien adivina prueba cada pocos segundos, y la buena se la chiva el servidor de pruebas. El retraso de la tinta va de que sale de una mano a que llega a
// cada pantalla; el de un intento, hasta su respuesta. Los dos los mide este proceso, que hace de 78 portátiles a la vez: de verdad son menores. Sale con 1 si hay un error, una mesa rota o tinta perdida.
import { fork } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { loadavg, tmpdir } from 'node:os';
import { join } from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { createRng } from '../server/lib/rng.js';
import { tablesFor } from '../shared/clasicos/dibuja/opciones.js';
import { WIRE, createWriter, sheetId } from '../shared/clasicos/dibuja/tinta.js';
import { C2S, S2C } from '../shared/clasicos/online.js';
import { startTableServer } from './mesas-kit.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const BANK = JSON.parse(readFileSync(new URL('../content/dibuja/palabras.json', import.meta.url), 'utf8')).words.map((x) => x.w);

// ═════════════════════════ El servidor, en su proceso ═════════════════════════
async function server({ dir, port }) {
  const srv = await startTableServer({ timings: {}, classics: 'real', config: { DATA_DIR: dir, PORT: port } }), loop = monitorEventLoopDelay({ resolution: 10 });
  const memory = () => { const { rss, heapUsed } = process.memoryUsage(); return { rss: rss / 1e6, heap: heapUsed / 1e6 }; };
  const on = {
    async clase({ n }) {
      const teacher = await srv.registerUser({ teacher: true }), people = []; for (let i = 0; i < n; i++) people.push(await srv.registerUser({ grade: 3 }));
      const group = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, grade, created_at, updated_at) VALUES (?, 'Clase', 'azul', ?, 3, 0, 0)").run(teacher.user.id, `C${teacher.user.id}`.padEnd(6, 'A')).lastInsertRowid);
      for (const { user } of people) srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, 0, '2026-12-26')").run(group, user.id);
      const out = ({ user, client }) => ({ id: user.id, cookie: client.cookieHeader() }); return { group, teacher: out(teacher), people: people.map(out) };
    },
    words: () => Object.fromEntries([...srv.hub.rooms.values()].filter((r) => r.engine?.t.state.card).map((r) => [r.code, r.engine.t.state.card.w])),
    from() { globalThis.gc?.(); loop.reset(); loop.enable(); on.cpu = process.cpuUsage(); on.at = performance.now(); return memory(); },
    figures() {
      const { user, system } = process.cpuUsage(on.cpu), before = memory(), cpu = (user + system) / 10 / (performance.now() - on.at); globalThis.gc?.();
      return { ...before, clean: memory(), cpu, loop50: loop.percentile(50) / 1e6 - 10, loop99: loop.percentile(99) / 1e6 - 10, loopMax: loop.max / 1e6 - 10, ink: [...srv.hub.rooms.values()].reduce((sum, r) => sum + JSON.stringify(r.ink ?? null).length, 0) / 1000, drawings: [...srv.hub.rooms.values()].reduce((sum, r) => sum + (r.engine?.t.state.n ?? 0), 0), ...srv.hub.stats(), warnings: srv.warnings };
    },
    stop: () => srv.stop(),
  };
  process.on('message', async ({ id, what, data }) => { const out = await on[what](data); process.send({ id, out }, () => { if (what === 'stop') process.exit(0); }); });
  process.send({ ready: true });
}
function launch(how) {
  const child = fork(fileURLToPath(import.meta.url), ['--servidor', JSON.stringify(how)], { env: { ...process.env, TMPDIR: how.dir }, execArgv: ['--expose-gc', '--max-old-space-size=400'] }), waiting = new Map(); let ids = 0, up;
  const ready = new Promise((resolve) => { up = resolve; });
  child.on('message', ({ ready: yes, id, out }) => { if (yes) up(); else { waiting.get(id)(out); waiting.delete(id); } });
  child.on('exit', (code) => { if (code) { console.error(`el servidor ha salido con ${code}`); process.exit(1); } });
  return { ready, ask: (what, data) => new Promise((resolve) => { waiting.set(++ids, resolve); child.send({ id: ids, what, data }); }) };
}

// ═════════════════════════ La gente ═════════════════════════
const count = { got: 0, bytes: 0, ink: 0, inkBytes: 0, sent: 0, strokes: 0, guesses: 0, right: 0 }, inkDelay = [], guessDelay = [], problems = [], sentAt = new Map();
const wrong = (x) => { if (problems.length < 20 && !problems.includes(x)) { problems.push(x); console.error('✖', x); } };
let words = {};
/** Una mano: rayas con su curva, a unos 60 puntos por segundo, y medio segundo de una a otra. Da lo de cada lote. */
function* hand(rnd) {
  const pen = createWriter();
  for (;;) {
    let x = 100 + rnd() * 600, y = 80 + rnd() * 440, a = rnd() * 6.3; const turn = (rnd() - 0.5) * 0.3, lots = 4 + Math.floor(rnd() * 12);
    let d = pen.begin(Math.floor(rnd() * 11), Math.floor(rnd() * 3), Math.round(x), Math.round(y));
    for (let i = 0; i < lots; i++) { for (let k = 0; k < 7; k++) { a += turn; x = Math.min(790, Math.max(10, x + Math.cos(a) * 9)); y = Math.min(590, Math.max(10, y + Math.sin(a) * 9)); d += pen.point(Math.round(x), Math.round(y)); } if (i === lots - 1) d += pen.lift(); yield d; d = ''; }
    for (let i = 0; i < 4; i++) yield '';
  }
}
class Person {
  constructor({ id, cookie }, port, rnd) { Object.assign(this, { id, cookie, port, rnd, room: null, waiting: new Map(), rids: 0, have: new Map(), plan: {}, sheet: null, called: null }); }
  connect() {
    this.ws = new WebSocket(`ws://127.0.0.1:${this.port}/ws?mesas=3&board=1&formats=1&sounds=1`, { headers: { cookie: this.cookie } });
    this.ws.on('message', (data) => this.read(data.toString())); this.ws.on('error', (err) => wrong(String(err)));
    return new Promise((resolve) => { this.ws.once('open', () => resolve(this)); });
  }
  read(text) {
    count.got++; count.bytes += text.length; const m = JSON.parse(text), now = performance.now();
    if (m.t === WIRE.put) {
      count.ink++; count.inkBytes += text.length; const key = `${m.code ?? this.room?.code}/${m.sheet}`, have = this.have.get(key) ?? 0;
      if (m.none || m.v) return;
      if (m.at > have) wrong(`tinta perdida: ${key} tenía ${have} y llega ${m.at}`);
      this.have.set(key, Math.max(have, m.at + m.d.length)); const at = sentAt.get(`${key}/${m.at}`); if (at) inkDelay.push(now - at); return;
    }
    if (m.t === S2C.room) this.room = m; else if (m.t === S2C.called) this.called = m.called;
    if (m.t === 'error' && !['late', 'not_now'].includes(m.code)) wrong(`${m.re}: ${m.code} ${m.message}`);
    this.waiting.get(m.rid)?.(m); this.waiting.delete(m.rid);
  }
  send(t, data = {}) { const rid = `tcarga-${this.id}-${++this.rids}`; count.sent++; return new Promise((done) => { this.waiting.set(rid, done); this.ws.send(JSON.stringify({ t, rid, ...data })); }); }
  act(move) { return this.send(C2S.act, { turnSeq: this.room.turnSeq, move }); }
  /** Cada cosa, una vez, pasado un rato. */
  once(key, ms, fn) { const now = performance.now(), due = this.plan[key] ??= now + ms; if (due !== Infinity && now >= due) { this.plan[key] = Infinity; fn(); } }
  step() {
    const { room: m, rnd } = this, s = m?.state, can = s?.you?.can; if (m?.phase !== 'playing' || !can) { if (m?.phase === 'finished' && m.you.seat !== null) this.once(`otra ${m.turnSeq}`, 3000, () => void this.send(C2S.again, { yes: true })); return; }
    if (this.n !== s.n) { this.n = s.n; this.plan = {}; }
    if (can.ready) this.once('lista', 1500 + rnd() * 3000, () => void this.act({ type: 'ready', n: s.n }));
    if (can.roll) this.once('dado', 1000 + rnd() * 2000, () => void this.act({ type: 'roll', n: s.n }));
    if (s.phase === 'draw' && s.you.drawing) {
      const id = sheetId(s.n, m.you.seat); if (this.sheet?.id !== id) this.sheet = { id, at: 0, hand: hand(rnd) };
      const d = this.sheet.hand.next().value; if (d) { sentAt.set(`${m.code}/${id}/${this.sheet.at}`, performance.now()); count.sent++; count.strokes++; this.ws.send(JSON.stringify({ t: WIRE.put, sheet: id, at: this.sheet.at, d })); this.sheet.at += d.length; }
    } else if (can.guess) {
      const say = (text, ok) => { const at = performance.now(); count.guesses++; if (ok) count.right++; void this.act({ type: 'guess', n: s.n, text }).then(() => guessDelay.push(performance.now() - at)); };
      this.once(`mal ${Math.floor(performance.now() / 6000)}`, rnd() * 4500, () => say(BANK[Math.floor(rnd() * BANK.length)], false));
      this.once('bien', rnd() < 0.5 ? 15_000 + rnd() * 50_000 : 1e9, () => { if (words[m.code]) say(words[m.code], true); });
    }
  }
}

// ═════════════════════════ Todo junto ═════════════════════════
const at = (list, k) => [...list].sort((a, b) => a - b)[Math.floor(list.length * k)] ?? 0, one = (x) => Math.round(x * 10) / 10;
async function main(args) {
  const opt = (name, fallback) => (args.includes(`--${name}`) ? Number(args[args.indexOf(`--${name}`) + 1]) : fallback), classes = opt('clases', 3), size = opt('gente', 25), seconds = opt('segundos', 60), port = opt('puerto', 5867);
  const dir = mkdtempSync(join(tmpdir(), 'dibuja-carga-')), srv = launch({ dir, port }), rnd = createRng(`carga${opt('semilla', 1)}`);
  try {
    await srv.ready; const groups = []; for (let i = 0; i < classes; i++) groups.push(await srv.ask('clase', { n: size }));
    const empty = await srv.ask('from'), kids = [], bosses = []; let tables = 0;
    for (const { teacher, people, group } of groups) {
      const boss = await new Person(teacher, port, rnd).connect(), mine = []; for (const p of people) mine.push(await new Person(p, port, createRng(`p${p.id}`)).connect());
      await boss.send(C2S.class, { group }); let from = 0; const shares = tablesFor(size).map((n) => people.slice(from, from += n).map((p) => p.id)); tables += shares.length;
      await boss.send(C2S.classDo, { group, do: 'open', config: { length: 'normal' }, tables: shares });
      for (const p of mine) { for (let i = 0; i < 100 && !p.called; i++) await sleep(10); await p.send(C2S.join, { code: p.called.code }); }
      bosses.push(Object.assign(boss, { group })); kids.push(...mine);
    }
    for (const boss of bosses) await boss.send(C2S.classDo, { group: boss.group, do: 'start' });
    await sleep(500); const connected = await srv.ask('from'); for (const key of Object.keys(count)) count[key] = 0;
    const began = performance.now(), ticks = [setInterval(() => { for (const kid of kids) kid.step(); }, 125), setInterval(() => { void srv.ask('words').then((w) => { words = w; }); }, 1000)];
    while (performance.now() - began < seconds * 1000 && !problems.length) await sleep(200);
    const took = (performance.now() - began) / 1000, load = loadavg()[0], now = { ...count }; for (const t of ticks) clearInterval(t);
    const end = await srv.ask('figures'); end.warnings.forEach((w) => wrong(`registro: ${w.slice(0, 400)}`)); if (end.rooms !== tables) wrong(`mesas: ${end.rooms} de ${tables}`);
    console.log(JSON.stringify({
      clases: classes, personas: kids.length, profes: bosses.length, mesas: tables, segundos: one(took), dibujos: end.drawings, cargaDeLaMaquina: one(load),
      memoriaMB: { vacio: one(empty.rss), conectadas: one(connected.rss), alFinal: one(end.rss), limpia: one(end.clean.rss), monton: [one(empty.heap), one(connected.heap), one(end.clean.heap)] }, cpu: `${one(end.cpu)} % de un núcleo`, bucleMs: { p50: one(end.loop50), p99: one(end.loop99), max: one(end.loopMax) },
      tinta: { lotesPorSegundo: one(now.strokes / took), recibidosPorSegundo: one(now.ink / took), KBporSegundo: one(now.inkBytes / 1000 / took), enLasMesasKB: one(end.ink) }, KBporSegundoYPersona: one(now.bytes / 1000 / took / (kids.length + bosses.length)), recibidosPorSegundo: one(now.got / took), intentos: now.guesses, aciertos: now.right,
      retrasoTintaMs: { p50: one(at(inkDelay, 0.5)), p95: one(at(inkDelay, 0.95)), p99: one(at(inkDelay, 0.99)), max: one(at(inkDelay, 0.99999)) }, respuestaMs: { p50: one(at(guessDelay, 0.5)), p95: one(at(guessDelay, 0.95)), max: one(at(guessDelay, 0.9999)) }, fallos: problems,
    }, null, 1));
  } finally { await srv.ask('stop'); rmSync(dir, { recursive: true, force: true }); }
  process.exit(problems.length ? 1 : 0);
}
const args = process.argv.slice(2);
if (args[0] === '--servidor') await server(JSON.parse(args[1])); else await main(args);
