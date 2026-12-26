// Ajedrez · CARGA (docs/AJEDREZ.md §18): robots por WebSocket contra un servidor de verdad en otro proceso. No es una prueba de `npm test`: se lanza a mano.
//
//   node tests/ajedrez-carga.mjs --mesas 120 --segundos 60 --ritmo 4000          a ritmo de persona: memoria, mensajes por segundo y retraso
//   node tests/ajedrez-carga.mjs --mesas 40 --partidas 1000 --reinicios 3        a toda velocidad, con caídas, propuestas y apagones: que nada discrepe
//   … --cobrar 1                                                              cada partida se paga como si hubiera durado 10 minutos, y al final se miran las cuentas
//   --miran n   gente mirando en cada mesa      --caidas p   de cada mil jugadas, cuántas se cortan (20)      --puerto n (5842)      --semilla x
//
// El juez está aquí, no en el servidor: cada mesa lleva su partida con shared/clasicos/ajedrez/, y lo que llega a cada persona tiene que ser eso. Sale con 1 si algo falla.
import { fork } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { createRng } from '../server/lib/rng.js';
import { ENDS } from '../shared/clasicos/ajedrez/opciones.js';
import { newGame, play } from '../shared/clasicos/ajedrez/partida.js';
import { legalMoves } from '../shared/clasicos/ajedrez/reglas.js';
import { C2S, S2C } from '../shared/clasicos/online.js';
import { roomProblems, sizeProblem } from './clasicos-forma.js';
import { SLOW, startTableServer } from './mesas-kit.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ═════════════════════════ El servidor, en su proceso ═════════════════════════
async function server({ dir, port, fast, paid }) {
  const timings = fast ? { ...SLOW, againMs: 50, againAllMs: 20, restartWaitMs: 5000, finishedMs: 60_000 } : { againMs: 1000, againAllMs: 500 };
  const srv = await startTableServer({ timings, classics: 'real', config: { DATA_DIR: dir, PORT: port } }), loop = monitorEventLoopDelay({ resolution: 10 });
  if (paid) { const { settle } = srv.services.classics; srv.services.classics.settle = (match) => settle({ ...match, durationMs: 10 * 60_000 }); }
  const on = {
    /** Lo que ha quedado escrito: cada partida, una vez a cada persona; con la misma, 5 finales y 3 victorias pagadas; 50 guardadas como mucho. */
    books() {
      const all = (sql) => srv.db.prepare(sql).all(), bad = (what, sql) => all(sql).slice(0, 3).map((row) => `cuentas · ${what}: ${JSON.stringify(row)}`);
      return {
        ...srv.db.prepare('SELECT COUNT(DISTINCT game_id) AS partidas, SUM(coins > 0) AS cobradas, SUM(paid_win) AS victoriasPagadas, SUM(coins) AS monedas, MAX(coins) AS laQueMas FROM classic_games').get(), guardadas: srv.db.prepare('SELECT COUNT(*) FROM chess_games').pluck().get(),
        wrong: [
          ...bad('una partida sin sus dos personas', 'SELECT game_id, COUNT(*) AS n FROM classic_games GROUP BY game_id HAVING n <> 2'),
          ...bad('más de 5 finales o 3 victorias con la misma persona', 'SELECT user_id, day, SUM(coins > 0) AS paid, SUM(paid_win) AS wins FROM classic_games GROUP BY user_id, day HAVING paid > 5 OR wins > 3'),
          ...bad('una que paga de más', 'SELECT * FROM classic_games WHERE xp > 45'),      // en monedas no se mira: `coins` lleva también las de los logros que caen con ella
          ...bad('más de 50 guardadas', 'SELECT user_id, COUNT(*) AS n FROM chess_games GROUP BY user_id HAVING n > 50'),
          ...bad('las dos han ganado', "SELECT game_id, COUNT(*) AS n FROM chess_games WHERE result = 'won' GROUP BY game_id HAVING n > 1"),
          ...bad('guardada en una y no en la otra', 'SELECT c.user_id, c.game_id FROM chess_games c LEFT JOIN classic_games g ON g.user_id = c.user_id AND g.game_id = c.game_id WHERE g.user_id IS NULL'),
        ],
      };
    },
    async people(n) { const list = []; for (let i = 0; i < n; i++) { const { client } = await srv.registerUser(); list.push(client.cookieHeader()); } return list; },
    from() { globalThis.gc?.(); loop.reset(); loop.enable(); on.cpu = process.cpuUsage(); on.at = performance.now(); return on.memory(); },
    memory: () => { const { rss, heapUsed } = process.memoryUsage(); return { rss: rss / 1e6, heap: heapUsed / 1e6 }; },
    figures() { const { user, system } = process.cpuUsage(on.cpu); return { ...on.memory(), cpu: (user + system) / 10 / (performance.now() - on.at), loop99: loop.percentile(99) / 1e6, loopMax: loop.max / 1e6, ...srv.hub.stats(), warnings: srv.warnings }; },
    stop: () => srv.stop(),
  };
  process.on('message', async ({ id, what, data }) => { const out = await on[what](data); process.send({ id, out }, () => { if (what === 'stop') process.exit(0); }); });
  process.send({ ready: true });
}
function launch(how) {
  const child = fork(fileURLToPath(import.meta.url), ['--servidor', JSON.stringify(how)], { env: { ...process.env, TMPDIR: how.dir }, execArgv: ['--expose-gc', '--max-old-space-size=400'] }), waiting = new Map();
  let ids = 0, up;
  const ready = new Promise((resolve) => { up = resolve; });
  child.on('message', ({ ready: yes, id, out }) => { if (yes) up(); else { waiting.get(id)(out); waiting.delete(id); } });
  child.on('exit', (code) => { if (code) { console.error(`el servidor ha salido con ${code}`); process.exit(1); } });
  return { ready, pid: child.pid, ask: (what, data) => new Promise((resolve) => { waiting.set(++ids, resolve); child.send({ id: ids, what, data }); }) };
}

// ═════════════════════════ Una persona ═════════════════════════
let over = false;
const count = { got: 0, bytes: 0, biggest: 0, moves: 0, games: 0, cuts: 0, asks: 0, resent: 0, ends: {} }, delays = [], seen = [], problems = [];
const wrong = (line) => { if (problems.length < 20) problems.push(line); if (problems.length === 1) console.error('✖', line); };
class Person {
  constructor(cookie, port) { Object.assign(this, { cookie, port, room: null, pending: new Map(), ws: null, rids: 0, name: Array.from({ length: 6 }, () => 'abcdefghij'[Math.floor(Math.random() * 10)]).join(''), wake: new Set() }); }
  /** Como la pantalla: si se corta, vuelve sola. `up`: cuando esté conectada. */
  async connect() {
    for (;;) {
      const ws = new WebSocket(`ws://127.0.0.1:${this.port}/ws?mesas=2&board=1&formats=1&sounds=1`, { headers: { cookie: this.cookie } });
      ws.on('error', () => {});
      ws.on('message', (data) => { if (this.ws === ws) this.read(data.toString()); });
      const open = await new Promise((resolve) => { ws.once('open', () => resolve(true)); ws.once('close', () => resolve(false)); });
      if (open) { this.ws = ws; ws.on('close', () => { for (const { fail } of this.pending.values()) fail(new Error('cut')); this.pending.clear(); if (!over) this.up = sleep(Math.random() * 100).then(() => this.connect()); }); if (this.room) this.send(C2S.resume, { code: this.room.code }).catch(() => {}); return this; }
      await sleep(50);
    }
  }
  read(text) {
    count.got++; count.bytes += text.length;
    const msg = JSON.parse(text);
    if (msg.t === S2C.room) {
      if (this.room && msg.code === this.room.code && msg.seq < this.room.seq) wrong(`seq hacia atrás: ${this.room.seq} → ${msg.seq}`);
      this.room = msg; count.biggest = Math.max(count.biggest, text.length);
      if (count.got % 50 === 0 || msg.phase !== 'playing') for      // rehace la partida: no en todos
        (const line of [...roomProblems({ ...msg, rid: undefined }).filter((x) => !x.includes('rid')), sizeProblem(msg)].filter(Boolean)) wrong(line);
      for (const fn of [...this.wake]) fn(msg);
    }
    if (msg.t === S2C.left && msg.reason !== 'left') wrong(`fuera de la mesa: ${msg.reason}`);
    this.pending.get(msg.rid)?.done(msg); this.pending.delete(msg.rid);
  }
  send(t, data = {}, rid = `t${this.name}-${++this.rids}`) {
    return new Promise((done, fail) => {
      if (this.ws.readyState !== WebSocket.OPEN) { fail(new Error('cut')); return; }
      this.pending.set(rid, { done, fail }); this.ws.send(JSON.stringify({ t, rid, ...data }));
    });
  }
  /** Lo mismo que la pantalla: si se corta, al volver manda lo mismo con el mismo número. */
  async sure(t, data) {
    const rid = `t${this.name}-${++this.rids}`;
    for (;;) {
      try { const msg = await this.send(t, data, rid); if (msg.code !== 'server_restarting') return msg; await sleep(100); } catch { count.resent++; await sleep(5); await this.up; }
    }
  }
  until(where, ms = 20_000) {
    return new Promise((resolve, reject) => {
      if (this.room && where(this.room)) { resolve(this.room); return; }
      const fn = (msg) => { if (!where(msg)) return; clearTimeout(timer); this.wake.delete(fn); resolve(msg); };
      const timer = setTimeout(() => { this.wake.delete(fn); reject(new Error(`no ha pasado: ${where}. ${JSON.stringify(this.room)?.slice(0, 500)}`)); }, ms);
      this.wake.add(fn);
    });
  }
}

// ═════════════════════════ Una mesa ═════════════════════════
async function table(pair, watchers, rnd, { rhythm, cuts, goesOn }) {
  const room = await pair[0].sure(C2S.create, { game: 'chess', config: { time: rhythm ? '10+0' : 'none' } }), { code } = room; await pair[1].sure(C2S.join, { code });
  for (const who of watchers) await who.sure(C2S.watch, { code });
  await pair[0].sure(C2S.start);
  while (goesOn()) {
    let model = newGame(), agreed = null;
    const { state: { white } } = await pair[0].until((m) => m.phase === 'playing' && m.state.moves === ''); await pair[1].until((m) => m.phase === 'playing' && m.state.moves === '');
    const seatNow = () => (model.pos.turn === 'w' ? white : 1 - white), of = (seat) => pair.find((p) => p.room.you.seat === seat);
    while (!model.end && !agreed) {
      if (rhythm) { await sleep(rhythm * (0.5 + rnd())); if (!goesOn()) return; }
      const who = of(seatNow()), other = pair.find((p) => p !== who), x = rnd() * 1000;
      if (x < cuts) { count.cuts++; (rnd() < 0.5 ? who : other).ws.terminate(); }
      else if (x < cuts + 20) {
        const kind = rnd() < 0.5 ? 'draw' : 'later', did = await other.sure(C2S.act, { move: { type: 'ask', kind } }); if (did.ok) { count.asks++; const n = other.room.state.ask?.n; if (n && rnd() < 0.05) { const yes = await who.sure(C2S.act, { move: { type: 'yes', n } }); if (yes.ok) agreed = kind === 'draw' ? 'agreed' : 'adjourned'; } }
        if (agreed) break;
      }
      const all = legalMoves(model.pos), { from, to, promo } = all[Math.floor(rnd() * all.length)], { game: after } = play(model, { from, to, promo });
      for (let tries = 0; ; tries++) {
        const at = performance.now(), { turnSeq } = who.room, shown = other.until((m) => m.state.moves === after.moves || m.phase === 'finished').then(() => { if (rhythm) seen.push(performance.now() - at); }).catch(() => {});
        const msg = await who.sure(C2S.act, { turnSeq, move: { type: 'move', from, to, promo } });
        if (msg.t === S2C.room && msg.state.moves === after.moves) { delays.push(performance.now() - at); if (rhythm) void shown; break; }
        // en pausa por un apagón, o con un turnSeq de antes: se espera y se vuelve a intentar
        if (tries > 20 || (msg.t === 'error' && !['not_now', 'stale', 'not_your_turn'].includes(msg.code)) || (msg.t === S2C.room && !model.moves.startsWith(msg.state.moves) && !after.moves.startsWith(msg.state.moves))) { wrong(`${code}: ${from}${to} → ${JSON.stringify(msg).slice(0, 300)}`); return; }
        await sleep(30); await who.until((m) => m.phase !== 'paused');
        if (who.room.state.moves === after.moves) break;
      }
      model = after; count.moves++;
      if (!rhythm || model.end) await other.until((m) => m.state.moves === model.moves || m.phase === 'finished');
      if (model.moves.length > 2300) break;
    }
    if (!model.end && !agreed) { agreed = 'resign'; await pair[0].sure(C2S.act, { move: { type: 'resign' } }); }
    for (const p of [...pair, ...watchers]) {
      const { final, state } = await p.until((m) => m.phase === 'finished'), reason = model.end?.reason ?? agreed, winners = model.end?.winner ? [model.end.winner === 'w' ? white : 1 - white] : null;
      if (state.moves !== model.moves || (final.reason !== reason && !(reason === 'resign' && final.reason === 'resignMaterial')) || (winners && final.winners.join() !== winners.join()) || (final.winners.length === 1) !== Boolean(ENDS[final.reason].won)) wrong(`${code}: final ${final.reason} ${final.winners}; aquí, ${reason} ${winners}`);
    }
    count.games++; count.ends[pair[0].room.final.reason] = (count.ends[pair[0].room.final.reason] ?? 0) + 1;
    if (!goesOn()) return;
    for (const p of pair) await p.sure(C2S.again, { yes: true });
  }
}

// ═════════════════════════ Todo junto ═════════════════════════
const at = (list, k) => [...list].sort((a, b) => a - b)[Math.floor(list.length * k)] ?? 0, one = (x) => Math.round(x * 10) / 10;
async function main(args) {
  const opt = (name, fallback) => (args.includes(`--${name}`) ? Number(args[args.indexOf(`--${name}`) + 1]) : fallback);
  const tables = opt('mesas', 120), seconds = opt('segundos', 60), games = opt('partidas', 0), rhythm = games ? 0 : opt('ritmo', 4000), watch = opt('miran', 0), restarts = opt('reinicios', 0), port = opt('puerto', 5842), cuts = opt('caidas', 20), rnd = createRng(`carga${opt('semilla', 1)}`);
  if (tables * (2 + watch) > 390) throw new Error('la pasarela admite 400 conexiones por dirección: menos mesas o menos gente mirando');
  const dir = mkdtempSync(join(tmpdir(), 'ajedrez-carga-')), paid = opt('cobrar', 0), how = { dir, port, fast: !rhythm, paid };
  let srv = launch(how);
  try {
    await srv.ready; const people = (await srv.ask('people', tables * (2 + watch))).map((cookie) => new Person(cookie, port));
    const empty = await srv.ask('from'); for (const who of people) await who.connect(); const connected = await srv.ask('from'), began = performance.now(), got = count.got;
    let ending = false; const goesOn = () => !ending && !problems.length && (games ? count.games < games : performance.now() - began < seconds * 1000);
    const all = Promise.all(Array.from({ length: tables }, (_, i) => table(people.slice(i * (2 + watch), i * (2 + watch) + 2), people.slice(i * (2 + watch) + 2, (i + 1) * (2 + watch)), createRng(`mesa${i}-${opt('semilla', 1)}`), { rhythm, cuts, goesOn }))).catch((err) => wrong(err.stack));
    for (let i = 0; i < restarts; i++) {
      while (games ? count.games < (games * (i + 1)) / (restarts + 1) && !problems.length : performance.now() - began < (seconds * 1000 * (i + 1)) / (restarts + 1)) await sleep(20);
      const { warnings } = await srv.ask('figures'), off = performance.now(); warnings.forEach(wrong); await srv.ask('stop'); srv = launch(how); await srv.ready; await srv.ask('from'); console.log(`apagado y encendido en ${Math.round(performance.now() - off)} ms, con ${count.games} partidas acabadas`);
    }
    while (goesOn()) await sleep(20);
    const took = (performance.now() - began) / 1000, end = await srv.ask('figures'); ending = true; await Promise.race([all, sleep(20_000)]); end.warnings.forEach(wrong);
    const { wrong: unpaid, ...books } = await srv.ask('books'); unpaid.forEach(wrong);
    console.log(JSON.stringify({
      mesas: tables, personas: people.length, segundos: one(took), partidas: count.games, jugadas: count.moves, jugadasPorSegundo: one(count.moves / took), recibidosPorSegundo: one((count.got - got) / took), KBporSegundo: one(count.bytes / 1000 / took), mayor: count.biggest,
      memoriaMB: { vacio: one(empty.rss), conectadas: one(connected.rss), alFinal: one(end.rss), monton: [one(empty.heap), one(connected.heap), one(end.heap)] }, cpu: `${one(end.cpu)} %`, bucleMs: { p99: one(end.loop99), max: one(end.loopMax) },
      respuestaMs: { p50: one(at(delays, 0.5)), p99: one(at(delays, 0.99)), max: one(at(delays, 0.9999)) }, ...(rhythm && { alRivalMs: { p50: one(at(seen, 0.5)), p99: one(at(seen, 0.99)) } }),
      caidas: count.cuts, propuestas: count.asks, repetidas: count.resent, finales: count.ends, ...(paid && { cuentas: books }), fallos: problems,
    }, null, 1));
  } finally { over = true; await srv.ask('stop'); rmSync(dir, { recursive: true, force: true }); }
  process.exit(problems.length ? 1 : 0);
}
const args = process.argv.slice(2);
if (args[0] === '--servidor') await server(JSON.parse(args[1])); else await main(args);
