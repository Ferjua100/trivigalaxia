// Clásicos · DE DÓNDE SALEN LOS MENSAJES DE EJEMPLO DEL AJEDREZ (public/dev/ajedrez-ejemplos.js; contrato: docs/AJEDREZ.md §17.1).
//
//   node tests/ajedrez-ejemplos-kit.js --escribir     rehace public/dev/ajedrez-ejemplos.js
//
// Nada está escrito a mano: se enciende el servidor de verdad, entran Nora y Leo por WebSocket, juegan hasta que se da la situación y se guarda el
// último `tb_room` que ha recibido Nora (o Sara, que mira), con los premios de services/classics.js. Lo único de mentira es la hora: el reloj solo
// anda cuando se le dice, y así seis minutos sin tocar nada no se esperan.
// Se rehace si cambia un campo; entre el paso 0 y el cierre, NO: es el acuerdo entre las cuatro partes.
//
//   mesa({ time, white, … }, { quick, watch })    una mesa empezada (o en espera) → { nora, leo, sara, … }: ver más abajo
//   buscar(semilla, vale, { estilo, max, from })  jugadas de una partida inventada hasta que `vale(partida)`; con las reglas de verdad y sin servidor
//   SCENES · makeExamples()
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRng } from '../server/lib/rng.js';
import { levelFromXp } from '../shared/constants.js';
import { C2S, S2C } from '../shared/clasicos/online.js';
import { ENDS } from '../shared/clasicos/ajedrez/opciones.js';
import { movesOf, newGame, play, replay, timesSeen } from '../shared/clasicos/ajedrez/partida.js';
import { applyMove, canMate, inCheck, legalMoves, material } from '../shared/clasicos/ajedrez/reglas.js';
import { roomProblems, sizeProblem } from './clasicos-forma.js';
import { ask, last, ok, startTableServer } from './mesas-kit.js';

// ═════════════════════════ Partidas ═════════════════════════
/** Una muy conocida (París, 1858), que es de todos: ganan las blancas con mate en la 17. */
export const OPERA = 'e2e4 e7e5 g1f3 d7d6 d2d4 c8g4 d4e5 g4f3 d1f3 d6e5 f1c4 g8f6 f3b3 d8e7 b1c3 c7c6 c1g5 b7b5 c3b5 c6b5 c4b5 b8d7 e1c1 a8d8 d1d7 d8d7 h1d1 e7e6 b5d7 f6d7 b3b8 d7b8 d1d8'.split(' ');
const STALEMATE = 'e2e3 a7a5 d1h5 a8a6 h5a5 h7h5 h2h4 a6h6 a5c7 f7f6 c7d7 e8f7 d7b7 d8d3 b7b8 d3h7 b8c8 f7g6 c8e6'.split(' ');       // el ahogado más corto que se conoce
const SHUFFLE = 'e2e4 e7e5 g1f3 b8c6 f3g1 c6b8 g1f3 b8c6 f3g1 c6b8'.split(' ');
const textOf = ({ from, to, promo }) => from + to + (promo ?? ''), moveOf = (text) => ({ from: text.slice(0, 2), to: text.slice(2, 4), promo: text[4] ?? null });

/** Cómo elige una persona inventada. `sensata`: no regala piezas y come las que puede · `tranquila`: ni come ni mueve peones si no hace falta · `tragona`: come siempre que puede. */
const ESTILOS = {
  sensata({ pos }, list, rnd) {
    const color = pos.turn, worth = (p) => { const { w, b } = material(p); return color === 'w' ? w - b : b - w; };
    const value = (move) => {
      const next = applyMove(pos, move), replies = legalMoves(next);
      if (!replies.length) return inCheck(next) ? 999 : -50;
      return Math.min(worth(next), ...replies.filter((r) => r.take || r.promo).map((r) => worth(applyMove(next, r)))) + (move.castle ? 0.8 : 0) + ('cdef'.includes(move.to[0]) && '3456'.includes(move.to[1]) ? 0.3 : 0) + rnd() * 0.7;
    };
    return list.map((move) => [value(move), move]).reduce((a, b) => (b[0] > a[0] ? b : a))[1];
  },
  tranquila({ pos }, list, rnd) {
    const calm = list.filter((m) => !m.take && m.piece.toLowerCase() !== 'p'), pawns = list.filter((m) => !m.take && m.piece.toLowerCase() === 'p');
    const pool = pos.half > 60 && pawns.length ? pawns : calm.length ? calm : list;
    return pool[Math.floor(rnd() * pool.length)];
  },
  quieta(game, list, rnd) { const calm = list.filter((m) => !m.take && m.piece.toLowerCase() !== 'p'); return ESTILOS.tranquila({ pos: { ...game.pos, half: 0 } }, calm.length ? calm : list, rnd); },
  tragona(game, list, rnd) { const takes = list.filter((m) => m.take); return (takes.length ? takes : list)[Math.floor(rnd() * (takes.length || list.length))]; },
};
/** @returns {string[]} las jugadas, justo hasta que `vale`. La partida nunca se acaba antes por el tablero: si toca, se prueba otra jugada u otra semilla. */
export function buscar(seed, vale, { estilo = 'sensata', max = 400, from = [] } = {}) {
  for (let k = 1; k <= 400; k++) {
    const rnd = createRng(`${seed}-${k}`);
    let game = from.reduce((g, text) => play(g, moveOf(text)).game, newGame());
    for (let n = 0; n <= max && !game.end; n++) {
      if (vale(game)) return movesOf(game.moves).map(textOf);
      let next = null;
      for (let list = legalMoves(game.pos); list.length && !next;) {
        const move = ESTILOS[estilo](game, list, rnd), after = play(game, move).game;
        list = list.filter((m) => m !== move);
        if (vale(after) || (!after.end && timesSeen(after) < 2)) next = after;
      }
      if (!next) break;
      game = next;
    }
    if (vale(game)) return movesOf(game.moves).map(textOf);
  }
  throw new Error(`${seed}: no ha salido`);
}

// ═════════════════════════ La mesa ═════════════════════════
const START = Date.UTC(2027, 0, 15, 8, 0, 0), CODE = 'KM7RT';
const xpOf = (level) => { let xp = 0; while (levelFromXp(xp).level < level) xp += 25; return xp; };
/** Quién es cada cual: solo lo que se ve en la mesa. */
const PEOPLE = { Nora: { avatar: 'michi', level: 12 }, Leo: { avatar: 'rayo', level: 7 }, Sara: { avatar: 'lumi', level: 4 } };

/**
 * Nora crea una sala de ajedrez en un servidor recién encendido; entra Leo y empiezan. Nora es siempre p1, asiento 0.
 * @param {object} config   opciones de la sala. Sin `white`, Nora lleva blancas
 * @param {{ solo?: boolean, empezar?: boolean, quick?: boolean, watch?: boolean, seed?: string }} [how]   watch: Sara, mirando · seed: la de los sorteos
 */
export async function mesa(config = {}, { solo = false, empezar = true, quick = false, watch = false, seed = 'ejemplo' } = {}) {
  let now = START, timers = [], srv = null;
  const sockets = [], conecta = async (who) => { await srv.connect(who); sockets.push(who.ws); return who; };
  const dir = mkdtempSync(join(tmpdir(), 'ajedrez-ej-')), rnd = createRng(seed);
  /** Los temporizadores de las mesas, con esa misma hora: solo saltan en `pasa`. */
  const later = (hub) => (ms, fn, room = null) => {
    const handle = { dueAt: now + ms, room, run: fn, hub, cancel() { timers = timers.filter((t) => t !== handle); hub.timers.delete(handle); room?.timers.delete(handle); } };
    if (hub.closed || room?.closed) return handle;
    timers.push(handle); hub.timers.add(handle); room?.timers.add(handle);
    return handle;
  };
  const on = () => startTableServer({ timings: {}, classics: 'real', config: { DATA_DIR: dir, now: () => now }, beforeListen: ({ services: { tableRooms: hub } }) => {
    const { createTable } = hub;
    // el código sale al azar: aquí, siempre el mismo
    Object.assign(hub, { later: later(hub), rnd, createTable(o) { const room = createTable(o); hub.rooms.delete(room.code); room.code = CODE; hub.rooms.set(CODE, room); return room; } });
  } });
  srv = await on();
  const m = {
    get srv() { return srv; }, get now() { return now; }, get room() { return srv.room(CODE); },
    /** Que a cada cual le haya llegado todo lo que se le ha mandado. */
    async llega() { for (const who of [m.nora, m.leo, m.sara]) if (who?.ws && !who.fuera) await ask(who, C2S.session); },
    /** Pasa el tiempo, y salta lo que venza. */
    async pasa(ms) {
      const until = now + ms;
      for (;;) {
        const next = timers.filter((t) => t.dueAt <= until).sort((a, b) => a.dueAt - b.dueAt)[0];
        if (!next) break;
        now = Math.max(now, next.dueAt); next.cancel();
        if (!next.hub.closed && !next.room?.closed) next.run();
      }
      now = until;
      await m.llega();
    },
    /** Quien tiene el turno. */
    turno() { return m.room.engine.t.clock.seat === 0 ? m.nora : m.leo; },
    /** Mueve quien toque, pensándoselo `piensa` ms (o lo que diga piensa(n)). */
    async juega(moves, piensa = (n) => 4000 + (n * 2731) % 7000) {
      for (const [n, text] of (typeof moves === 'string' ? moves.split(' ') : moves).entries()) {
        await m.pasa(typeof piensa === 'function' ? piensa(n) : piensa);
        const reply = await ask(m.turno(), C2S.act, { turnSeq: m.room.turnSeq, move: { type: 'move', ...moveOf(text) } });
        if (reply.t !== S2C.room) throw new Error(`${text}: ${JSON.stringify(reply)}`);
      }
      await m.llega();
    },
    /** Una jugada suelta. */
    async suelta(who, move) { const reply = await ask(who, C2S.act, { move }); if (reply.t !== S2C.did || !reply.ok) throw new Error(`${move.type}: ${JSON.stringify(reply)}`); await m.llega(); },
    async pide(who, t, data) { await ok(who, t, data); await m.llega(); },
    async cae(who) { who.fuera = true; await srv.drop(who); await until(() => !srv.hub.seats.get(`u${who.id}`)?.member.connected); await m.llega(); },
    async vuelve(who) { await conecta(who); who.fuera = false; await m.llega(); },
    /** Se apaga y se enciende el servidor. Nadie vuelve hasta que se le llama. */
    async reinicia(ms = 20_000) { await srv.stop(); for (const who of [m.nora, m.leo, m.sara]) if (who) who.fuera = true; timers = []; now += ms; srv = await on(); },
    /** Todos los `tb_room` que ha mandado el servidor en esta mesa, a quien sea. */
    todos: () => sockets.flatMap((ws) => ws.messages.filter((msg) => msg.t === S2C.room)),
    async cierra() { await srv.close(); rmSync(dir, { recursive: true, force: true }); },
  };
  const entra = async (username) => {
    const { avatar, level } = PEOPLE[username], who = await srv.registerUser({ username, avatar: 'lumi', grade: 3 });
    srv.services.rewards.grant(who.id, { xp: xpOf(level) }, { reason: 'ejemplos' });               // con lo de sus niveles ya cobrado: que en el final salga solo lo de esta partida
    srv.db.prepare('UPDATE users SET equipped_avatar = ? WHERE id = ?').run(avatar, who.id);
    return conecta(who);
  };
  try {
    m.nora = await entra('Nora');
    if (!solo) m.leo = await entra('Leo');
    if (quick) { for (const who of [m.nora, m.leo]) await ask(who, C2S.queue, { game: 'chess', variants: ['classic'] }); await m.llega(); return m; }
    await ok(m.nora, C2S.create, { game: 'chess', config: { white: 0, ...config } });
    if (solo) return m;
    await m.pide(m.leo, C2S.join, { code: CODE });
    if (watch) m.sara = await entra('Sara');
    if (!empezar) return m;
    await m.pide(m.nora, C2S.start);
    if (watch) await m.pide(m.sara, C2S.watch, { code: CODE });
    return m;
  } catch (err) { await m.cierra(); throw err; }
}
async function until(ready) { for (let i = 0; i < 1000; i++) { if (ready()) return; await new Promise((resolve) => setTimeout(resolve, 2)); } throw new Error('no llega'); }

// ═════════════════════════ Las situaciones ═════════════════════════
const turnoDe = (color) => (g) => g.pos.turn === color, jugadas = (g) => movesOf(g.moves).length;
const mio = (msg) => msg.phase === 'playing' && msg.clock.seat === msg.you.seat, partida = (msg) => replay(msg.state.moves), legales = (msg) => legalMoves(partida(msg).pos), hecho = (msg, t) => msg.events.find((e) => e.t === t);
/** Monta la mesa, hace lo suyo y devuelve lo último que ha recibido quien mira la pantalla. */
const escena = (config, how, run = null, who = 'nora') => async (keep) => { const m = await mesa(config, how); try { await run?.(m); return { msg: structuredClone(last(m[who])), all: keep ? m.todos() : [] }; } finally { await m.cierra(); } };
const fin = (reason, winner = null) => ({ phase, final }) => phase === 'finished' && final.reason === reason && final.winners.join() === (winner === null ? '' : String(winner));
/** Hasta aquí, y a quien le toca se le acaba el tiempo, se rinde o se va: su rival ya no puede dar mate. */
const pobre = (yo) => (g) => !g.end && g.pos.turn === yo && canMate(g.pos, yo) && !canMate(g.pos, yo === 'w' ? 'b' : 'w');
const SIN = { time: 'none' }, NEGRAS = { white: 1 };
const media = () => buscar('media', (g) => jugadas(g) === 24), larga = (n, seed = 'larga') => buscar(seed, (g) => jugadas(g) === n, { estilo: 'tranquila', max: n });
const seAcaba = async (m) => { await m.pasa(m.room.engine.t.bank[m.room.engine.t.clock.seat] + 1000); };
const seVa = async (m, quien, otra) => { await m.pasa(3000); await m.cae(quien); await m.pasa(52_000); await m.pide(otra, C2S.finish); };

/** id → [qué es, cómo se llega, qué tiene que cumplir]. Mira siempre Nora (p1, asiento 0), que manda en la sala; en «mirando», Sara. */
export const SCENES = {
  'espera-sola': ['En la espera, sin nadie más', escena({}, { solo: true }), (m) => m.phase === 'lobby' && m.people.length === 1],
  'espera-dos': ['En la espera, ya con Leo: «¡Empezar!»', escena({ white: null }, { empezar: false }), (m) => m.phase === 'lobby' && m.people.length === 2 && m.config.white === null && m.config.from === null],
  'espera-seguir': ['En la espera, para seguir una partida guardada, con las opciones de un torneo', async (keep) => escena({ from: media().join(''), time: '15+10', help: false, white: 1 }, { empezar: false })(keep), (m) => m.phase === 'lobby' && m.config.from.length === 96],
  'seguir-empezada': ['Seguimos la guardada: la primera jugada de hoy es mía, y no gasta mi reloj', async (keep) => escena({ from: media().join('') }, {})(keep), (m) => mio(m) && m.clock.kind === 'first' && m.state.moves.length === 96],
  'primera-jugada': ['Recién empezada: la primera es mía, con 2 minutos aparte', escena({}, {}, (m) => m.pasa(300)), (m) => mio(m) && m.clock.kind === 'first' && m.state.moves === '' && hecho(m, 'deal')],
  'primera-ajena': ['Buscando rival: llevo negras y Leo aún no ha movido', escena({}, { quick: true, seed: 'sorteo-3' }), (m) => m.quick && !mio(m) && m.clock.kind === 'first' && !m.config.watch && m.state.white === 1],
  'mi-turno': ['Me toca: Leo acaba de mover', escena({}, {}, (m) => m.juega(media())), (m) => mio(m) && m.clock.kind === 'move' && hecho(m, 'move').seat === 1 && !hecho(m, 'move').check && m.state.can.draw],
  'turno-ajeno': ['Le toca a Leo: acabo de mover yo', escena({}, {}, (m) => m.juega(buscar('media', (g) => jugadas(g) === 23))), (m) => !mio(m) && hecho(m, 'move').seat === 0],
  'mi-turno-negras': ['Me toca y llevo negras, sin reloj', escena({ ...SIN, ...NEGRAS }, {}, (m) => m.juega(buscar('negras', (g) => jugadas(g) === 17))), (m) => mio(m) && m.state.white === 1 && m.clock.bank === null && m.clock.endsAt === null],
  'me-comen': ['Leo acaba de comerme una pieza', escena({}, {}, (m) => m.juega(buscar('come', (g) => jugadas(g) >= 16 && !g.end && turnoDe('w')(g) && /[NBRQ]/.test(g.taken.b.at(-1)) && comioLaUltima(g)))), (m) => mio(m) && /[NBRQ]/.test(hecho(m, 'move').take)],
  jaque: ['Estoy en jaque', escena({}, {}, (m) => m.juega(buscar('jaque', (g) => jugadas(g) >= 14 && !g.end && turnoDe('w')(g) && inCheck(g.pos) && legalMoves(g.pos).length >= 3))), (m) => mio(m) && hecho(m, 'move').check],
  enrocar: ['Me toca y puedo enrocar', escena({}, {}, (m) => m.juega(OPERA.slice(0, 22))), (m) => mio(m) && legales(m).some((x) => x.castle)],
  coronar: ['Me toca y un peón mío puede coronar', escena({}, {}, (m) => m.juega(buscar('coronar', (g) => !g.end && turnoDe('w')(g) && !inCheck(g.pos) && legalMoves(g.pos).some((x) => x.promo)))), (m) => mio(m) && legales(m).some((x) => x.promo)],
  'ha-coronado': ['Leo acaba de coronar', escena({}, {}, (m) => m.juega(buscar('corona-leo', (g) => !g.end && turnoDe('w')(g) && /[QRBN]$/.test(g.moves)), 2000)), (m) => mio(m) && hecho(m, 'move').promo && hecho(m, 'move').piece === 'p'],
  'al-paso': ['Me toca y puedo comer al paso', escena({}, {}, (m) => m.juega('e2e4 g8f6 e4e5 d7d5')), (m) => mio(m) && legales(m).some((x) => x.ep)],
  'al-paso-comido': ['Leo acaba de comerme un peón al paso', escena({}, {}, (m) => m.juega('g1f3 e7e5 b1c3 e5e4 d2d4 e4d3')), (m) => mio(m) && hecho(m, 'move').ep && hecho(m, 'move').take === 'P'],
  'dos-veces': ['La misma posición, por segunda vez: a la próxima, tablas', escena({}, {}, (m) => m.juega(SHUFFLE.slice(0, 6))), (m) => mio(m) && timesSeen(partida(m)) === 2],
  'propuesta-mia': ['He ofrecido tablas: se lo hemos dicho a Leo', escena({}, {}, async (m) => { await m.juega(media()); await m.pasa(2500); await m.suelta(m.nora, { type: 'ask', kind: 'draw' }); }), (m) => m.state.ask?.seat === 0 && m.state.ask.kind === 'draw' && m.state.left.draw === 2],
  'propuesta-ajena': ['Leo ofrece tablas', escena({}, {}, async (m) => { await m.juega(media()); await m.pasa(2500); await m.suelta(m.leo, { type: 'ask', kind: 'draw' }); }), (m) => m.state.ask?.seat === 1 && m.state.ask.kind === 'draw' && !m.state.can.draw],
  'propuesta-otro-dia': ['Leo propone dejarla para otro día', escena({}, {}, async (m) => { await m.juega(media()); await m.pasa(2500); await m.suelta(m.leo, { type: 'ask', kind: 'later' }); }), (m) => m.state.ask?.seat === 1 && m.state.ask.kind === 'later'],
  'me-dicen-que-no': ['Leo prefiere seguir', escena({}, {}, async (m) => { await m.juega(media()); await m.suelta(m.nora, { type: 'ask', kind: 'draw' }); await m.pasa(3000); await m.suelta(m.leo, { type: 'no', n: 1 }); }), (m) => hecho(m, 'no')?.seat === 1 && m.state.ask === null && !m.state.can.draw && m.state.left.draw === 2],
  'sin-propuestas': ['Ya he propuesto todo lo que se puede', escena({}, {}, async (m) => {
    const list = larga(56);
    for (let n = 0; n < list.length; n += 2) { await m.juega(list.slice(n, n + 2)); const mine = n / 2 + 1; if ([5, 15, 25].includes(mine)) await m.suelta(m.nora, { type: 'ask', kind: 'draw' }); if ([8, 18].includes(mine)) await m.suelta(m.nora, { type: 'ask', kind: 'later' }); }
  }), (m) => mio(m) && m.state.left.draw === 0 && m.state.left.later === 0 && !m.state.can.draw && !m.state.can.later && m.state.ask === null],
  'poco-tiempo': ['Me quedan menos de 20 segundos', escena({ time: '5+0' }, {}, async (m) => { await m.juega(media()); const { clock } = last(m.nora); await m.pasa(clock.endsAt - m.now - 14_200); await m.pide(m.nora, C2S.resume, {}); }), (m) => mio(m) && m.clock.endsAt - m.now < 20_000 && m.clock.bank[0] < 20_000],
  'sigues-ahi': ['Sin reloj, y llevo 5 minutos sin tocar nada: «¿Sigues ahí?»', escena(SIN, {}, async (m) => { await m.juega(media()); await m.pasa(5 * 60_000 + 1000); }), (m) => mio(m) && m.clock.endsAt > m.now && m.state.late === null],
  'late-mio': ['Llevo 6 minutos: a Leo ya le han dicho que no contesto. «Sigo aquí»', escena(SIN, {}, async (m) => { await m.juega(media()); await m.pasa(6 * 60_000 + 1000); }), (m) => mio(m) && m.state.late === 0 && hecho(m, 'late')],
  'late-ajeno': ['Leo no contesta: esperar o terminar aquí', escena({ ...SIN, ...NEGRAS }, {}, async (m) => { await m.juega(media()); await m.pasa(6 * 60_000 + 1000); }), (m) => !mio(m) && m.state.late === 1],
  'sigo-aqui': ['He dicho «Sigo aquí», y vuelve a contar desde cero', escena(SIN, {}, async (m) => { await m.juega(media()); await m.pasa(6 * 60_000 + 1000); await m.suelta(m.nora, { type: 'still' }); }), (m) => mio(m) && m.state.late === null && hecho(m, 'still')],
  'a-solas': ['A Leo se le ha ido internet hace un rato: su reloj sigue', escena({}, {}, async (m) => { await m.juega(buscar('media', (g) => jugadas(g) === 23)); await m.pasa(3000); await m.cae(m.leo); await m.pasa(8000); }), (m) => m.phase === 'playing' && m.alone && !m.people[1].connected && !mio(m) && m.clock.endsAt > m.now],
  'a-solas-terminar': ['Ya han pasado los 45 segundos: esperar o terminar aquí', escena({}, {}, async (m) => { await m.juega(buscar('media', (g) => jugadas(g) === 23)); await m.pasa(3000); await m.cae(m.leo); await m.pasa(53_000); await m.pide(m.nora, C2S.resume, {}); }), (m) => m.alone?.canFinishAt <= m.now && m.phase === 'playing'],
  'en-pausa': ['El servidor acaba de volver y falta Leo', escena({}, {}, async (m) => { await m.juega(media()); await m.suelta(m.leo, { type: 'ask', kind: 'later' }); await m.reinicia(); await m.vuelve(m.nora); }), (m) => m.phase === 'paused' && m.clock.endsAt === null && m.clock.ms > 0 && m.state.ask?.seat === 1],
  mirando: ['Miro la partida de Nora y Leo', escena({}, { watch: true }, (m) => m.juega(media()), 'sara'), (m) => m.you.seat === null && m.state.can === null && m.state.left === null && m.watching.length === 1],
  'con-gente-mirando': ['Juego yo, y Sara mira', escena({}, { watch: true }, (m) => m.juega(media())), (m) => mio(m) && m.watching[0]?.name === 'Sara'],
  // los finales, uno por motivo; si gana alguien, ganando yo y ganando Leo
  'final-mate-gano': ['Jaque mate, y es mío', escena({}, {}, (m) => m.juega(OPERA)), fin('mate', 0)],
  'final-mate-pierdo': ['Jaque mate de Leo', escena(NEGRAS, {}, (m) => m.juega(OPERA)), fin('mate', 1)],
  'final-rendirse-gano': ['Leo se ha rendido', escena({}, {}, async (m) => { await m.juega(OPERA.slice(0, 31)); await m.pasa(4000); await m.suelta(m.leo, { type: 'resign' }); }), fin('resign', 0)],
  'final-rendirse-pierdo': ['Me he rendido', escena(NEGRAS, {}, async (m) => { await m.juega(OPERA.slice(0, 31)); await m.pasa(4000); await m.suelta(m.nora, { type: 'resign' }); }), fin('resign', 1)],
  'final-tiempo-gano': ['A Leo se le ha acabado el tiempo', escena({ time: '5+0', white: 1 }, {}, async (m) => { await m.juega(media()); await seAcaba(m); }), (m) => fin('time', 0)(m) && m.final.bank[1] === 0],
  'final-tiempo-pierdo': ['Se me ha acabado el tiempo', escena({ time: '5+0' }, {}, async (m) => { await m.juega(media()); await seAcaba(m); }), (m) => fin('time', 1)(m) && m.final.bank[0] === 0],
  'final-se-va-gano': ['Leo se ha ido y he terminado yo la partida', escena({}, {}, async (m) => { await m.juega(media()); await seVa(m, m.leo, m.nora); }), fin('gone', 0)],
  'final-se-va-pierdo': ['Me he quedado sin internet, y al volver Leo ya había terminado la partida', escena({}, {}, async (m) => { await m.juega(media()); await seVa(m, m.nora, m.leo); await m.vuelve(m.nora); }), fin('gone', 1)],
  'final-ahogado': ['Tablas: Leo no puede mover y no está en jaque', escena({}, {}, (m) => m.juega(STALEMATE, 9000)), fin('stalemate')],
  'final-repeticion': ['Tablas: la misma posición, tres veces', escena({}, {}, (m) => m.juega(SHUFFLE, 15_000)), fin('repetition')],
  'final-cincuenta': ['Tablas: 50 jugadas sin comer ni mover un peón', escena(SIN, {}, (m) => m.juega(buscar('cincuenta', (g) => g.end?.reason === 'fifty', { estilo: 'quieta', from: OPERA.slice(0, 12) }))), fin('fifty')],
  'final-material': ['Tablas: nadie puede dar mate', escena(SIN, {}, (m) => m.juega(buscar('material', (g) => g.end?.reason === 'material', { estilo: 'tragona' }))), fin('material')],
  'final-de-acuerdo': ['Tablas de acuerdo', escena({}, {}, async (m) => { await m.juega(media()); await m.suelta(m.leo, { type: 'ask', kind: 'draw' }); await m.pasa(3000); await m.suelta(m.nora, { type: 'yes', n: 1 }); }), fin('agreed')],
  'final-tope': ['Tablas: 300 jugadas por persona', escena(SIN, {}, (m) => m.juega(larga(600), 2000)), (m) => fin('long')(m) && m.state.moves.length >= 2400],
  'final-tiempo-tablas': ['Se me acaba el tiempo, pero a Leo no le quedan piezas para dar mate', escena({}, {}, async (m) => { await m.juega(buscar('pobre', pobre('w'), { estilo: 'tragona' }), 1500); await seAcaba(m); }), fin('timeMaterial')],
  'final-rendirse-tablas': ['Me rindo, pero a Leo no le quedan piezas para dar mate', escena(SIN, {}, async (m) => { await m.juega(buscar('pobre', pobre('w'), { estilo: 'tragona' })); await m.suelta(m.nora, { type: 'resign' }); }), fin('resignMaterial')],
  'final-se-va-tablas': ['Leo se ha ido, pero a mí no me quedan piezas para dar mate', escena(SIN, {}, async (m) => { await m.juega(buscar('pobre-negras', pobre('b'), { estilo: 'tragona' })); await seVa(m, m.leo, m.nora); }), fin('leftMaterial')],
  'final-guardada': ['Guardada: la seguimos otro día', escena({}, {}, async (m) => { await m.juega(media()); await m.suelta(m.nora, { type: 'ask', kind: 'later' }); await m.pasa(3000); await m.suelta(m.leo, { type: 'yes', n: 1 }); }), fin('adjourned')],
  'final-sin-empezar': ['Leo no ha hecho su primera jugada: no ha llegado a empezar', escena({}, {}, async (m) => { await m.juega('e2e4'); await m.pasa(121_000); }), fin('nostart')],
  'otra-pide-leo': ['Se acabó, y Leo quiere otra', escena({}, {}, async (m) => { await m.juega(OPERA); await m.pasa(5000); await m.pide(m.leo, C2S.again, { yes: true }); }), (m) => fin('mate', 0)(m) && m.people[1].again === true && m.clock === null],
  'otra-los-dos': ['Queremos otra: empieza en 3 segundos', escena({}, {}, async (m) => { await m.juega(OPERA); await m.pasa(5000); await m.pide(m.leo, C2S.again, { yes: true }); await m.pide(m.nora, C2S.again, { yes: true }); await m.llega(); }), (m) => m.clock?.kind === 'again' && m.clock.ms === 3000],
  'otra-empezada': ['La revancha: ahora llevo negras, y la cuenta va 1 a 0', escena({}, {}, async (m) => { await m.juega(OPERA); for (const who of [m.leo, m.nora]) await m.pide(who, C2S.again, { yes: true }); await m.pasa(3100); }), (m) => m.phase === 'playing' && m.state.white === 1 && m.people[0].wins === 1 && m.state.moves === ''],
};
/** Motivos que no llegan en un `tb_room`: con `alone` (se fueron las dos personas) la mesa ya no está al volver, y `tb_session` viene sin ella; con `broken` llega `tb_left`. */
export const NO_ROOM = Object.freeze(['alone', 'broken', 'host', 'hostDraw']);      // «host» y «hostDraw» solo salen en las mesas de un torneo (docs/TORNEO-AJEDREZ.md §7.1): sus ejemplos van con sus pruebas
function comioLaUltima(g) { const list = movesOf(g.moves), before = replay(g.moves, { plies: list.length - 1 }); return before.taken.b.length < g.taken.b.length; }

/** Uno: se juega y se comprueba. @returns {Promise<{ msg: object, all: object[] }>}  all: con `keep`, todo lo que ha mandado el servidor por el camino */
export async function makeExample(id, keep = false) {
  const [, make, vale] = SCENES[id], out = await make(keep), bad = [...roomProblems(out.msg), sizeProblem(out.msg), ...(vale(out.msg) ? [] : ['no es la situación que dice'])].filter(Boolean);
  if (bad.length) throw new Error(`${id}:\n  ${bad.join('\n  ')}\n${JSON.stringify(out.msg)}`);
  return out;
}
export async function makeExamples() {
  const out = {};
  for (const id of Object.keys(SCENES)) out[id] = (await makeExample(id)).msg;
  const missing = Object.keys(ENDS).filter((reason) => !NO_ROOM.includes(reason) && !Object.values(out).some((m) => m.final?.reason === reason));
  if (missing.length) throw new Error(`sin ejemplo del final: ${missing.join(', ')}`);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--escribir')) {
  const lines = Object.entries(await makeExamples()).map(([id, msg]) => `  // ${SCENES[id][0]}\n  '${id}': ${JSON.stringify(msg)},`);
  writeFileSync(new URL('../public/dev/ajedrez-ejemplos.js', import.meta.url), `// «Clásicos» · AJEDREZ · ${lines.length} MENSAJES DE EJEMPLO: un \`tb_room\` de cada situación (docs/AJEDREZ.md §4.2 y §17.1).
//
// HECHO A MÁQUINA: los ha mandado el servidor de verdad, por WebSocket, jugando Nora y Leo. No se tocan a mano. Son el acuerdo entre quienes
// hacen las mesas, los datos y las pantallas: tests/unit/ajedrez-contrato.test.js vigila que cuadren con lo que manda el servidor.
// Se rehacen con  node tests/ajedrez-ejemplos-kit.js --escribir
//
//   import { EXAMPLES } from '/dev/ajedrez-ejemplos.js';      EXAMPLES['mi-turno'] → el \`tb_room\` que recibe Nora (p1, asiento 0); en «mirando», Sara
// Las horas son de mentira: para que corra un reloj, súmale a todas (now, endsAt, since, canFinishAt) lo que haya entre \`now\` y Date.now().
// Dos motivos de ENDS no salen aquí porque no llegan en un \`tb_room\`: con «alone», al volver ya no hay mesa (\`tb_session\`, table: null); con «broken» llega \`tb_left\`.
// Lo que se cobra en los finales es lo de la base: aún sin la suma por jugada de \`PRIZES.chess\`.
export const EXAMPLES = {
${lines.join('\n')}
};
`);
  console.log(`${lines.length} ejemplos`);
}
