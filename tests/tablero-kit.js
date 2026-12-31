// Utilidades de los tests de «El Gran Viaje» en línea (tests/{unit,integration}/tablero-motor*.test.js): servidor con seis planetas de
// prueba y los tiempos acelerados, jugadores con su WebSocket, robots que juegan solos y un inspector de todo lo que sale del servidor.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { MAPS } from '../shared/tablero/mapas/datos.js';
import { ANIM, EVENT_TYPES, GAME_PHASES } from '../shared/tablero/online.js';
import { specFor } from '../server/realtime/board-lib/round.js';
import { bestOption } from '../server/realtime/board-lib/turn.js';
import { correctAnswerFor, openWs, startTestServer, wrongAnswerFor } from './helpers.js';

export const PACKS = Object.freeze(['uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis']);
const free = (id) => ({ id, unlock: { type: 'free' }, formatQuestions: true });
/** Con otros planetas detrás: uno que hay que comprar y uno con sonidos. */
export const TEST_PACKS = [...PACKS.map(free), { id: 'caro', unlock: { type: 'coins', price: 100 } }, { id: 'ruidos', unlock: { type: 'free' }, soundQuestions: true }];
/** Cien veces más deprisa y sin esperar a las animaciones; lo que depende de la red de verdad, con más aire. */
export const FAST = Object.freeze({ scale: 0.01, animScale: 0, reconnectGraceMs: 700, disconnectHoldMs: 100, graceMs: 30, inviteTtlMs: 400, restartWaitMs: 500, finishedLingerMs: 20_000, lobbyIdleMs: 60_000, resumeMinMs: 200 });
/** Para probar fases con calma: nada se acaba solo, salvo lo que diga el test. */
export const SLOW = Object.freeze({ animScale: 0, reconnectGraceMs: 700, disconnectHoldMs: 100, inviteTtlMs: 400, restartWaitMs: 500 });
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Servidor con el tablero. Lo que devuelve startTestServer y, además, `hub`, player(), connect(), befriend() y `warnings` (los fallos registrados).
 * `minis`: catálogo de minijuegos de mentira (fakeMinis()); null: ninguno se puede jugar; sin decir nada, los de verdad.
 */
export async function startBoardServer({ timings = FAST, minis = 'real', rng = null, ...opts } = {}) {
  const warnings = [];
  const srv = await startTestServer({
    packs: TEST_PACKS, crosswords: true, ...opts,
    async beforeListen(created) {
      const hub = created.services.boardRooms, { error } = created.ctx.log;
      created.ctx.log.error = (...args) => { if (process.env.TABLERO_DEBUG) console.error(...args); warnings.push(args.map((arg) => arg?.stack ?? String(arg)).join(' ')); error?.(...args); };
      hub.setTimings(timings);
      if (minis !== 'real') hub.minis = minis ?? { ...hub.minis, miniOrder: () => [] };
      if (rng) hub.rng = rng;
      await opts.beforeListen?.(created);
    },
  });
  assert.deepEqual(srv.ctx.loader.errors, [], 'todos los módulos deben cargar');
  const board = { ...srv, hub: srv.services.boardRooms, warnings };
  board.player = async (overrides = {}) => board.connect(await srv.registerUser(overrides));
  board.players = async (n, overrides = {}) => { const list = []; for (let i = 0; i < n; i++) list.push(await board.player(overrides)); return list; };
  /** Otra conexión de la misma cuenta (la deja en who.ws). Guarda todo lo que recibe en who.log. */
  board.connect = async (who, query = {}) => {
    who.ws = await openWs(srv.wsUrl, { client: who.client, query: { board: '1', formats: '1', sounds: '1', ...query } });
    who.log = [...(who.log ?? []), who.ws.messages];
    await who.ws.waitFor('hello');
    return who;
  };
  board.befriend = (a, b) => {
    const [low, high] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
    srv.db.prepare("INSERT INTO friends (user_a, user_b, requested_by, status, created_at, accepted_at) VALUES (?, ?, ?, 'accepted', ?, ?)").run(low, high, a.id, Date.now(), Date.now());
  };
  board.room = (code) => board.hub.rooms.get(code);
  return board;
}

let rid = 0;
/** Manda un mensaje y espera lo que lo contesta (por su `rid`), sea la respuesta o un error. */
export async function ask(who, t, data = {}) {
  const ws = who.ws ?? who, id = `r${++rid}`;
  ws.send({ t, rid: id, ...data });
  for (let waited = 0; waited < 4000; waited += 3) {
    const reply = ws.messages.findLast((msg) => msg.rid === id);
    if (reply) return reply;
    await sleep(3);
  }
  throw new Error(`sin respuesta a «${t}»: ${ws.messages.slice(-4).map((msg) => `${msg.t}/${msg.code ?? msg.game?.phase ?? ''}`).join(', ')}`);
}
export async function ok(who, t, data) { const reply = await ask(who, t, data); assert.notEqual(reply.t, 'error', `${t}: ${JSON.stringify(reply)}`); return reply; }
export async function fails(who, t, data, code) { const reply = await ask(who, t, data); assert.deepEqual([reply.t, reply.code], ['error', code], `${t}: ${JSON.stringify(reply).slice(0, 300)}`); return reply; }

/** La última instantánea que ha recibido. */
export const last = (who) => who.ws.messages.findLast((msg) => msg.t === 'bd_room');
/** Espera a que la última instantánea cumpla algo. */
export async function until(who, where, { timeout = 5000, label = where.toString().slice(0, 120) } = {}) {
  for (let waited = 0; waited < timeout; waited += 3) {
    const msg = last(who);
    if (msg && where(msg)) return msg;
    await sleep(3);
  }
  const msg = last(who);
  throw new Error(`no ha pasado: ${label}. Lo último: ${msg?.room.phase}/${msg?.game?.phase} seq ${msg?.game?.seq} ronda ${msg?.game?.trip.round}`);
}
export const phaseIs = (...phases) => (msg) => phases.includes(msg.game?.phase);

export const configOf = (emblems = 3, more = {}) => ({ emblems, packs: PACKS.slice(0, emblems), ...more });
/** Sala con esta gente dentro. Devuelve el código. */
export async function openRoom(host, others = [], config = configOf()) {
  const { room: { code } } = await ok(host, 'bd_room_create', { config });
  for (const other of others) await ok(other, 'bd_room_join', { code });
  return code;
}
/** Sala, despegar y a jugar en ese mapa. Devuelve el código, con todos ya en su primer turno. */
export async function startMatch(host, others, { mapa = 'juguete', emblems = 3, ...more } = {}) {
  const code = await openRoom(host, others, configOf(emblems, { map: { modo: 'fijo', mapa }, ...more }));
  await ok(host, 'bd_start');
  await ok(host, 'bd_skip');
  await Promise.all([host, ...others].map((who) => until(who, (msg) => msg.room.phase === 'playing')));
  return code;
}
/** El estado del servidor retocado a mano, para llegar a un caso raro sin jugar media partida, y un aviso a todos (que se espera). */
export async function rig(srv, code, change) {
  const room = srv.room(code);
  change(room.game, room);
  room.game.seq += 1;
  srv.hub.broadcastRoom(room);
  await sleep(25);
}
/** Quién juega ahora. */
export const onTurn = (people, msg = last(people[0])) => people.find((who) => last(who).you.id === msg.game.players[msg.game.turn]?.id);
/** Contenido de verdad: para los minijuegos, que piden preguntas de muchas clases. */
export const REAL_CONTENT = fileURLToPath(new URL('../content', import.meta.url));
export const act = (who, t, data = {}) => ok(who, t, { seq: last(who).game.seq, ...data });

// ───────── robots ─────────

const range = (n) => Array.from({ length: n }, (_, i) => i);
const anyAnswer = (q) => ({ truefalse: () => true, write: () => '3', order: () => range(q.items.length), match: () => range(q.left.length) }[q.t] ?? (() => 0))();

/**
 * Juega solo, contestando a cada instantánea. `right`: probabilidad de acertar · `item`: de usar el objeto si puede · `lazy`: no hace nada · `toLumi`: si puede, va a la casilla de Lumi · `wait`: ms que tarda en cada cosa · `blind`: contesta cualquier cosa (con el contenido de verdad no sabe las respuestas) · `mini`: de hacerlo bien en los minijuegos (sin decir nada, `right`).
 * `on(msg, who)`: antes de cada jugada; si devuelve true, el robot no la hace.
 */
export function robot(srv, who, { right = 0.8, item = 0.7, rnd = Math.random, on = null, lazy = false, toLumi = false, wait = 0, blind = false, mini = right } = {}) {
  const bot = { stopped: false, sent: new Map() };
  const { ws } = who;
  let n = 0;
  const send = (t, data) => (wait ? setTimeout(() => sendNow(t, data), wait) : sendNow(t, data));
  const sendNow = (t, data) => { if (ws.ws.readyState === 1) { bot.sent.set(t, (bot.sent.get(t) ?? 0) + 1); ws.send({ t, rid: `b${who.id}-${++n}`, ...data }); } };
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  let answered = '';
  function play(msg) {
    if (bot.stopped || msg.t !== 'bd_room' || on?.(msg, who) || lazy) return;
    const { room, game, you } = msg;
    if (room.phase === 'map') { if (room.map.stage === 'vote' && !room.map.votes[you.id]) send('bd_vote', { mapa: pick(MAPS).id }); if (room.map.stage === 'show' && you.isHost) send('bd_skip'); return; }
    if (room.phase !== 'playing' || game.endsAt === null) return;
    const { seq, now, phase } = game, mine = game.turn === you.index;
    const key = `${game.id}/${seq}/${you.whale?.step ?? ''}`;
    if (answered === key) return;                                                 // la misma instantánea otra vez
    answered = key;
    const have = game.players[you.index].item;
    if (phase === 'turno' && mine) {
      if (now.retry && rnd() < 0.8) send('bd_retry', { seq });
      else if ((have === 'dados' || have === 'carta') && rnd() < item) send('bd_item', { seq, id: have, ...(have === 'carta' && { n: 1 + Math.floor(rnd() * 6) }) });
      else send('bd_roll', { seq });
    } else if (phase === 'numero' && mine) send('bd_number', { seq, n: pick(now.numbers) });
    else if (phase === 'destino' && mine) {
      if (have === 'empujon' && !now.item && rnd() < item) return send('bd_item', { seq, id: 'empujon', n: now.roll === 6 ? 5 : now.roll + 1 });
      const live = srv.hub.rooms.get(room.code)?.game;
      const lumi = toLumi && live && now.options.find(({ id }) => specFor(live).cells[id].kind === 'lumi');
      if (lumi) return send('bd_go', { seq, to: lumi.id });
      const best = live?.seq === seq && rnd() < 0.9 ? bestOption({ game: live, spec: specFor(live) }, live.now) : pick(now.options).id;
      send('bd_go', { seq, to: best });
    } else if (phase === 'palanca' && mine) send('bd_lever', { seq, lever: pick(['izquierda', 'derecha']) });
    else if (phase === 'planeta' && mine) send('bd_planet', { seq, packId: pick(now.packs) });
    else if (['pregunta', 'ballena-pregunta', 'ballena-segunda'].includes(phase) && (mine || game.turn === null) && you.question && !you.question.taken) {      // en el turno de otra persona, solo mira
      const { q } = you.question;
      send('bd_answer', { seq, answer: blind ? anyAnswer(q) : rnd() < right ? correctAnswerFor(q) : wrongAnswerFor(q) });
    } else if (phase === 'solucion' && mine) send('bd_next', { seq });
    else if (phase === 'mini-juega' && you.mini.own) send('bd_play', { seq, n: you.mini.n + 1, play: { good: rnd() < mini } });
    else if (phase === 'mini-objeto' && you.mini.cards && !you.mini.card) send('bd_card', { seq, id: pick(you.mini.cards) });
    if (you.whale?.step === 'elige') send('bd_station', { seq, cell: rnd() < 0.9 ? pick(you.whale.stops) : null });
  }
  ws.ws.on('message', (data) => play(JSON.parse(data.toString())));
  /** Vuelve a mirar lo último que ha recibido (si `on` lo tenía parado y ya no). */
  bot.poke = () => { const now = last(who); if (now) play(now); };
  bot.poke();
  return bot;
}

/** Los tiempos de los tests rápidos, pero con esta fase bien larga: no se acaba por reloj mientras se mira (las que nadie puede acabar, unos segundos). */
const HOLD_MS = { solucion: 3000, 'mini-objeto': 6000, 'mini-explica': 3000, 'mini-solucion': 3000 };
function holdPhase(srv, phase) {
  const { hub } = srv, ms = hub.questions.ms;
  for (const key of [`${phase}Ms`, GAME_PHASES[phase].decide && 'decideMs']) if (key in hub.timings) hub.timings = { ...hub.timings, [key]: HOLD_MS[phase] ?? 60_000 };
  hub.questions.ms = (served) => (['pregunta', 'ballena-pregunta', 'ballena-segunda'].includes(phase) && hub.holding ? 60_000 : ms(served));
  hub.holding = true;
}
/** Una partida jugada por robots hasta llegar a esa fase, donde se paran. `go()` los suelta para que la acaben; con `mute`, no hacen nada más. */
export async function reach(srv, people, phase, { emblems = 3, mapa = phase.startsWith('ballena') ? 'estelar' : 'juguete', right = 0.45 } = {}) {
  const { hub } = srv, before = hub.timings;
  if (phase === 'mini-juega') hub.minis = fakeMinis({ parts: [{ id: 'jugar', ms: 300_000 }, { id: 'jugar', ms: 300_000 }] });
  else hub.minis = fakeMinis();
  holdPhase(srv, phase);
  const stage = { code: null, held: true, mute: false, bots: [] };
  const on = (msg) => stage.mute || (stage.held && (msg.game?.phase === phase || (phase === 'ballena-elige' && msg.you.whale?.step === 'elige')));
  const [host, ...others] = people;
  stage.code = await startMatch(host, others, { mapa, emblems });
  if (phase === 'numero') await rig(srv, stage.code, (game) => { game.players.forEach((p) => { p.item = 'dados'; }); });
  // hay algo que elegir si alguien lo ha superado: todos menos la segunda persona
  stage.bots = people.map((who, i) => robot(srv, who, { right, ...(phase === 'mini-objeto' && { mini: i === 1 ? 0 : 1 }), item: phase === 'numero' ? 1 : 0.5, on, toLumi: phase === 'planeta' }));
  await until(host, phaseIs(phase), { timeout: 20_000, label: `llegar a ${phase}` });
  await sleep(20);
  stage.go = (list = people) => {
    stage.held = false;
    hub.holding = false;
    hub.timings = before;
    hub.minis = fakeMinis();
    for (const who of list) robot(srv, who, { right: 0.9 });
  };
  return stage;
}

/** Un minijuego de mentira con la interfaz de los de verdad: dos tramos; cada uno dice una vez por tramo si lo hace bien. */
export function fakeMinis({ ids = ['cielo', 'luces'], parts = [{ id: 'jugar', ms: 20_000 }, { id: 'jugar', ms: 20_000 }], log = [] } = {}) {
  const game = {
    create: (material, players) => ({ parts, part: 0, material: material.name, who: Object.fromEntries(players.map((p) => [p.id, { ...p, plays: [], touched: false, gone: false }])) }),
    enterPart(state, i) { state.part = i; },
    view: (state, pid, at) => ({ own: state.who[pid] ? { part: state.part, plays: state.who[pid].plays.length, done: state.who[pid].plays.length > state.part } : null, shared: { on: at.active.length, total: Object.values(state.who).reduce((s, w) => s + w.plays.length, 0) } }),
    play(state, pid, play) {
      if (play === null || typeof play !== 'object' || typeof play.good !== 'boolean') throw Object.assign(new Error('Esa jugada no vale.'), { code: 'validation' });
      const me = state.who[pid];
      if (me.plays.length > state.part) return { changed: null };
      me.plays.push(play.good); me.touched = true;
      return { changed: 'all' };
    },
    finished: (state, pid) => state.who[pid].plays.length > state.part,
    judge(state, active) {
      log.push({ judged: Object.keys(state.who), active });
      return { well: Object.fromEntries(Object.entries(state.who).map(([pid, me]) => [pid, me.plays.every(Boolean) && me.plays.length > 0])), touched: Object.keys(state.who).filter((pid) => state.who[pid].touched) };
    },
    solution: (state, pid) => [{ question: { id: 'uno-1-001', q: 'SOLUCIÓN-MINI' }, reveal: { correctAnswer: 0, explanation: 'Explicación del minijuego.' }, mine: state.who[pid].plays }],
    forget(state, pid) { state.who[pid].gone = true; },
  };
  return { log, gameOf: () => game, miniOrder: (played) => ids.filter((id) => id !== played.at(-1)).concat(ids.filter((id) => id === played.at(-1))), preloadOf: () => ['/img/q/x.svg'], createMaterial: () => ({ name: 'mentira' }) };
}

// ───────── el inspector ─────────

const keys = (o) => Object.keys(o).sort().join();
const NOW_KEYS = { turno: 'brought,final,retry', numero: 'item,numbers', destino: 'comet,item,n,options,roll', palanca: 'lever,sides', planeta: 'packs' };
const EVENT_KEYS = {
  ronda: 'agenda,n,t', anuncio: 'first?,t,what', turno: 'player,t', salta: 'player,t', objeto: 'item,player,t', dado: 'guessed?,n,player,second?,t', mueve: 'path,player,t', remolino: 'first?,from,player,t,to',
  cometa: 'first?,player,t', estrella: 'player,t', palanca: 'lever,player,t', pregunta: 'packId,player,t,why', emblema: 'packId,player,t', tren: 'first?,moves,passed?,path,t,train?', giro: 'first?,moves,next,offset,spin,t',
  ballena: 'moves,t', mini: 'id,t', premio: 'items,t', justo: 'cells,n,player,t', estrellita: 'hits,player,t', regalo: 'item,player,t', baja: 'player,t', fin: 't',
};
const QUESTION = 'answered,kind,packId,tries,try,why';
/** Fases en las que alguna solución puede viajar: la de las preguntas ya cerradas. */
const SOLVED = new Set(['solucion', 'ballena-segunda', 'ballena-elige', 'mini-solucion']);

/** Mira UN mensaje del servidor: que tenga justo los campos del contrato y que no diga nada antes de tiempo. */
export function inspect(msg) {
  const at = `${msg.t} ${msg.room?.phase ?? ''}/${msg.game?.phase ?? msg.mini?.stage ?? ''}`, own = (msg.t === 'bd_mini' ? msg.you : msg.you?.mini)?.own;
  // En los minijuegos de tarjetas se dice cómo ha ido la que uno ACABA de contestar (y solo esa).
  if (own?.last?.card !== undefined) assert.ok(own.last.card < own.card, `${at}: solo la ya contestada`);
  const text = JSON.stringify(msg, (key, value) => (value && value === own?.last ? undefined : value));
  if (msg.t === 'bd_mini') {
    assert.doesNotMatch(text, /Explicación|correctAnswer|SOLUCIÓN/, `${at}: sin soluciones`);
    assert.ok(text.length < 3000, `${at}: ${text.length} bytes`);
    assert.ok(['mini,now,seq,t,you', 'mini,now,rid,seq,t,you'].includes(keys(msg)), at);
    return;
  }
  if (msg.t === 'bd_answered') { assert.equal(keys(msg), 'answered,endsAt,seq,t'); return; }
  if (msg.t === 'bd_guess') { assert.equal(keys(msg), 'n,rid,t'); return; }
  if (msg.t === 'bd_taken') { assert.equal(keys(msg), 'answer,rid,seq,t'); return; }
  if (msg.t !== 'bd_room') return;
  const { room, game, you } = msg;
  assert.equal(keys(room), 'clockAuto,closesAt,code,config,game,hostId,map,maxPlayers,packs,phase,players,restart', at);
  for (const player of room.players) assert.equal(keys(player), 'avatar,connected,frame,guide,id,level,name,userId', at);
  if (room.map) {
    assert.equal(keys(room.map), 'among,endsAt,hops,how,stage,votes,winner', at);
    if (room.map.stage === 'vote') assert.deepEqual([room.map.winner, room.map.how, room.map.hops], [null, null, null], 'el mapa no se chiva mientras se vota');
  }
  const base = 'difficulties,difficulty,id,invited,isHost,moment';
  if (!game) { assert.equal(keys(you), base, at); assert.doesNotMatch(text, /Explicación|correctAnswer/); return; }
  assert.equal(keys(game), 'agenda,clockEndsAt,endsAt,events,final,id,lastRound,mapa,mini,ms,now,packs,phase,players,question,quick,seq,trip,turn,whale', at);
  assert.equal(keys(you), room.phase === 'finished' ? 'difficulties,difficulty,guess,id,index,invited,isHost,mini,moment,paid,question,rewards,wallet,whale' : 'difficulties,difficulty,guess,id,index,invited,isHost,mini,moment,question,whale', at);
  if (you.paid) assert.equal(keys(you.paid), 'game,why,win', at);
  for (const player of game.players) assert.equal(keys(player), 'away,brought,cell,emblems,gone,hits,id,item', at);
  if (game.now) assert.equal(keys(game.now), NOW_KEYS[game.phase], at);
  for (const option of game.now?.options ?? []) assert.equal(keys(option), 'id,path');
  for (const event of game.events) {
    assert.ok(EVENT_TYPES.includes(event.t), event.t);
    const fields = EVENT_KEYS[event.t].split(',');
    assert.ok(fields.every((key) => key.endsWith('?') || key in event) && Object.keys(event).every((key) => fields.includes(key) || fields.includes(`${key}?`)), `${event.t}: ${keys(event)}`);
  }
  if (game.question) {
    assert.equal(keys(game.question), game.phase === 'solucion' ? 'answered,kind,next,packId,right,tries,try,why' : QUESTION, at);
    if (game.phase === 'pregunta') assert.ok(!('right' in game.question));
  }
  if (you.question) {
    assert.equal(keys(you.question), 'answer,before,correct,q,solution,taken', at);
    const open = game.phase === 'pregunta' || game.phase === 'ballena-pregunta';
    if (open) assert.deepEqual([you.question.solution, you.question.correct], [null, null], `${at}: ni solución ni acierto antes de tiempo`);
    if (you.whale?.step === 'pregunta') assert.equal(you.question.solution, null, at);
    if (game.question.kind === 'turn' && game.turn !== you.index) {
      assert.deepEqual([you.question.q.id, you.question.q.d], [`${game.trip.round}-${game.turn}-${game.question.try}`, null], `${at}: con qué dificultad juega no se dice`);
      if (open) assert.deepEqual([you.question.answer, you.question.taken], [null, false], `${at}: quien mira no ve lo que hace quien juega`);
    }
  }
  // En el turno, todos ven si quien juega ha fallado: solo entonces hay calma, para los demás. En los minijuegos quién falla no se dice (§4.5): que la haya para alguien no puede depender de los demás.
  if (room.phase === 'playing' && game.phase === 'solucion') assert.equal(Boolean(you.moment.calma), !game.question.right && game.turn !== you.index && !game.players[game.turn].gone, `${at}: calma si falla quien juega`);
  if (room.phase === 'playing' && game.phase === 'mini-solucion') assert.equal(Boolean(you.moment.calma), you.mini.well !== false, `${at}: la calma no se chiva`);
  if (!SOLVED.has(game.phase)) assert.doesNotMatch(text, /Explicación|correctAnswer|SOLUCIÓN|Suena el/, `${at}: sin soluciones`);
  if (game.whale) assert.equal(keys(game.whale), 'can,chosen', at);
  if (you.whale) assert.equal(keys(you.whale), 'choice,step,stops', at);
  if (game.mini) assert.ok(['done,id,part,partEndsAt,parts,resting,shared,stage,together', 'done,first,id,part,partEndsAt,parts,resting,shared,stage,together'].includes(keys(game.mini)), keys(game.mini));
  assert.ok(text.length < (room.phase === 'finished' ? 9000 : 6000), `${at}: ${text.length} bytes`);
  assert.ok(ANIM.max > 0);
}
/** Todo lo que ha recibido esta gente desde el principio, en todas sus conexiones. */
export function inspectAll(people) {
  let seen = 0;
  const movers = new Map();                                      // quien se ha movido en cada `seq` y si alguien lo vio allí todavía dentro
  for (const who of people) for (const messages of who.log) for (const msg of messages) {
    inspect(msg); seen += 1;
    // Si alguien se va, la misma `seq` se repite con los sucesos ya contados: su paseo en el tren fue ANTES de irse.
    if (msg.t === 'bd_room' && msg.game) for (const { player } of msg.game.events.flatMap((event) => event.moves ?? [])) {
      const key = `${msg.game.id}/${msg.game.seq}/${player}`;
      movers.set(key, movers.get(key) || !msg.game.players[player].gone);
    }
  }
  for (const [key, there] of movers) assert.ok(there, `nadie que se ha ido se mueve: ${key}`);
  return seen;
}
/** Los sucesos de una partida, sin repetir las instantáneas de la misma `seq`. */
export function eventsOf(who, gameId = null) {
  const out = new Map();
  for (const messages of who.log) for (const msg of messages) if (msg.t === 'bd_room' && msg.game && (!gameId || msg.game.id === gameId)) out.set(`${msg.game.id}/${msg.game.seq}`, msg.game.events);
  return [...out.values()].flat();
}
