// «El Gran Viaje» en línea · LA FASE DE MINIJUEGO: relojes, jugadas y objetos (docs/TABLERO-ONLINE.md §8.1). La usa game.js, que le presta
// sus piezas (`kit`). Las reglas de cada juego están en minis/ y son puras; aquí no se sabe de ninguna.
//   begin(room, events)      sortea uno que se pueda jugar y lo explica; si no hay ninguno, a la ronda siguiente
//   expire(room)             se ha acabado el tiempo de su fase o del tramo
//   play(room, member, { n, play }) · card(room, member, id) · ready(room, member): «Seguir», al ver las soluciones
//   checkOver(room)          ¿ya no se espera a nadie?
//   go(room) · stop(room)    enciende y apaga lo que late mientras se juega (el segundero y el aviso junto)
//   forget(room, member)     se ha ido
// room.game.mini: { id, stage, together, first, playing:[ids], resting:[ids], old:[ids], part, parts, startedAt, partStartedAt, partEndsAt, state, n:{}, done:[],
//                   touched, shared, well:{}, solutions:{}, cards:{}, picks:{}, preload:{} }
import { dealItems } from '../../../shared/tablero/mecanicas.js';
import { MINIS } from '../../../shared/tablero/online.js';
import { errors } from '../../lib/errors.js';
import { rtError } from '../lib/config.js';
import { READING } from './minis/filtros.js';
import { activePlayers } from './views.js';

const JOIN_MS = 250;                                   // los avisos para todos se juntan: uno en este rato como mucho
const SOLUTION_S = 4;                                  // ver las soluciones: esto y lo que se tarde en leer las explicaciones
const lettersOf = ({ reveal }) => String(reveal?.explanation ?? '').length;

export function createMini({ hub, rnd, memberOf, pawnOf, isIn, waitedFor, enter, arm, newRound }) {
  const { ctx } = hub;
  const scaled = (ms) => ms * hub.timings.secondMs / 1000;
  const rulesOf = (mini) => hub.minis.gameOf(mini.id);
  const at = (room) => hub.views.miniAt(room);
  /** Quienes cuentan ahora mismo: juegan, siguen aquí y están conectados. */
  const present = (room) => room.game.mini.playing.filter((id) => { const member = memberOf(room, id); return !member.left && member.connected && isIn(pawnOf(room, member)); });

  function pickGame(room) {
    const { game } = room, here = activePlayers(room).filter((member) => member.connected && isIn(pawnOf(room, member)));
    if (here.length < 2) return null;
    let material = null;
    for (const id of hub.minis.miniOrder(game.miniPlayed, rnd)) {
      const able = here.filter((member) => (member.board ?? 0) >= MINIS[id].since);
      if (able.length < 2) continue;
      try {
        material ??= hub.minis.createMaterial(ctx, { packIds: [...game.packs], asked: game.asked, userIds: here.map((member) => member.userId) });
        const state = rulesOf({ id }).create(material, able.map((member) => ({ id: member.id, difficulty: hub.questions.levelOf(member), forgiven: game.forgiven.includes(member.id) })));
        if (state) return { id, state, playing: able.map((member) => member.id), old: here.filter((member) => !able.includes(member)).map((member) => member.id) };
      } catch (err) {
        ctx.log.error(`El Gran Viaje: el minijuego «${id}» no se ha podido preparar:`, err);
      }
    }
    return null;
  }

  function begin(room, events) {
    const { game } = room, found = pickGame(room);
    if (!found) return newRound(room, events);
    const { id, state, playing, old } = found, first = !game.miniSeen.includes(id);
    game.miniPlayed.push(id);
    if (first) game.miniSeen.push(id);
    game.turn = null;
    game.mini = {
      id, stage: 'explica', together: MINIS[id].together, first, playing, old, resting: activePlayers(room).map((member) => member.id).filter((pid) => !playing.includes(pid)),
      part: null, parts: state.parts.map(({ id: part, ms }) => ({ id: part, ms: Math.round(scaled(ms)) })), startedAt: null, partStartedAt: null, partEndsAt: null, shared: {},
      state, n: {}, done: [], touched: false, well: null, solutions: null, cards: null, picks: null,
      preload: Object.fromEntries(playing.map((pid) => [pid, hub.minis.preloadOf?.(state, pid) ?? []])),
    };
    return enter(room, 'mini-explica', { ms: first ? hub.timings.firstExplainMs : undefined, events: [...events, { t: 'mini', id }] });
  }

  function startPart(room, part) {
    const { mini } = room.game, now = ctx.now();
    rulesOf(mini).enterPart(mini.state, part);
    Object.assign(mini, { part, partStartedAt: now, partEndsAt: now + mini.parts[part].ms, done: finished(room) });
  }
  const finished = (room) => room.game.mini.playing.filter((id) => !memberOf(room, id).left && rulesOf(room.game.mini).finished(room.game.mini.state, id));
  const leftFrom = (mini, part) => mini.parts.slice(part).reduce((ms, one) => ms + one.ms, 0);

  function startPlay(room) {
    const { mini } = room.game;
    mini.stage = 'juega';
    startPart(room, 0);
    mini.startedAt = mini.partStartedAt;
    enter(room, 'mini-juega', { ms: leftFrom(mini, 0) });
    if (room.phase !== 'playing' || room.halted) return;
    arm(room, mini.parts[0].ms);
    go(room);
  }
  /** El tramo siguiente o, si no quedan, a juzgar. */
  function nextPart(room) {
    const { game } = room, { mini } = game, part = mini.part + 1;
    if (part >= mini.parts.length) return judge(room);
    startPart(room, part);
    game.endsAt = Math.round(ctx.now() + leftFrom(mini, part));
    arm(room, mini.parts[part].ms);
    return tellAll(room, { now: true });
  }

  // ───────── mientras se juega ─────────

  /** Lo que late solo mientras se juega: cada segundo, lo que cambie con el tiempo y si no hay nadie jugando. */
  function go(room) {
    stop(room);
    const beat = () => {
      const { mini } = room.game;
      if (room.phase !== 'playing' || room.game.phase !== 'mini-juega') return;
      const quiet = scaled(mini.state.quietMs ?? 0) || hub.timings.quietMs;
      if (!mini.touched && ctx.now() - mini.startedAt >= quiet) { judge(room); return; }
      const rules = rulesOf(mini), changed = rules.tick?.(mini.state, at(room));
      room.beat = hub.later(hub.timings.secondMs, beat, room);
      if (!changed?.changed) return;
      mini.done = finished(room);
      if (!checkOver(room)) tell(room, changed);
    };
    room.beat = hub.later(hub.timings.secondMs, beat, room);
  }
  function stop(room) {
    room.beat?.cancel();
    room.miniNews?.cancel();
    room.beat = room.miniNews = null;
  }

  /** A todos los de la sala, cada uno con lo suyo. Se juntan salvo con `now`. */
  function tellAll(room, { now = false } = {}) {
    const wait = now ? 0 : (room.miniToldAt ?? 0) + scaled(JOIN_MS) - ctx.now();
    if (wait > 0) { room.miniNews ??= hub.later(wait, () => tellAll(room, { now: true }), room); return; }
    room.miniNews?.cancel();
    room.miniNews = null;
    if (!room.game?.mini || room.phase !== 'playing') return;
    room.miniToldAt = ctx.now();
    const shared = hub.views.miniGameView(room);
    for (const member of activePlayers(room)) hub.send(member.conn, hub.views.miniFor(room, member, shared));
  }
  function tell(room, { changed, group = [] }, except = null) {
    if (changed === 'all') { tellAll(room); return; }
    if (changed !== 'group') return;
    for (const id of group) { const member = memberOf(room, id); if (member && member !== except && !member.left) hub.send(member.conn, hub.views.miniFor(room, member)); }
  }

  function play(room, member, { n, play: move }) {
    const { mini } = room.game, reply = () => hub.send(member.conn, hub.views.miniFor(room, member));
    if (!mini.playing.includes(member.id)) throw rtError('wrong_phase', 'Esta vez descansas: el próximo, juegas.');
    if (n <= (mini.n[member.id] ?? 0)) return reply();                          // repetida: se le dice cómo está
    const result = rulesOf(mini).play(mini.state, member.id, move, at(room));    // una jugada sin forma lanza y no gasta el número
    mini.n[member.id] = n;
    if (result.changed) mini.touched = true;
    const before = mini.done.length;
    mini.done = finished(room);
    reply();
    if (checkOver(room)) return undefined;
    tell(room, result, member);
    if (mini.done.length !== before && result.changed !== 'all') tellAll(room);
    return undefined;
  }

  /** Todos los que siguen aquí han terminado (o elegido): no hay que esperar al reloj. */
  function checkOver(room) {
    const { mini, phase } = room.game;
    if (phase === 'mini-juega') {
      const here = mini.playing.filter((id) => waitedFor(room, memberOf(room, id)) && !memberOf(room, id).left);
      if (here.length && !here.every((id) => rulesOf(mini).finished(mini.state, id))) return false;
      if (here.length) nextPart(room); else judge(room);
      return room.game.phase !== 'mini-juega';                                    // de tramo a tramo no se manda la instantánea entera
    }
    if (phase === 'mini-solucion') {
      const here = activePlayers(room).filter((member) => mini.playing.includes(member.id) && waitedFor(room, member));
      if (!here.length || here.some((member) => !mini.done.includes(member.id))) return false;
      deal(room);
      return true;
    }
    if (phase !== 'mini-objeto') return false;
    const choosing = Object.keys(mini.cards).filter((id) => mini.cards[id].length > 1);
    if (!choosing.length || choosing.some((id) => !mini.picks[id] && !memberOf(room, id).left && waitedFor(room, memberOf(room, id)))) return false;
    giveItems(room);
    return true;
  }

  // ───────── al acabar ─────────

  function judge(room) {
    const { game } = room, { mini } = game, rules = rulesOf(mini), here = present(room);
    stop(room);
    const { well, touched, forgiven = [] } = rules.judge(mini.state, here);
    mini.shared = rules.view(mini.state, mini.playing[0], at(room)).shared ?? {};             // el dibujo final, ya juzgado
    game.forgiven.push(...forgiven.filter((id) => !game.forgiven.includes(id)));
    mini.solutions = Object.fromEntries(mini.playing.filter((id) => !memberOf(room, id).left).map((id) => [id, rules.solution(mini.state, id)]));
    for (const [id, list] of Object.entries(mini.solutions)) {
      const { userId } = memberOf(room, id);
      if (userId !== null) ctx.services.questions.markSeen(userId, [...new Set(list.map(({ question }) => question.id))]);
    }
    const played = mini.playing.filter((id) => touched.includes(id));
    Object.assign(mini, { stage: 'solucion', part: null, partEndsAt: null, done: [], well: Object.fromEntries(played.map((id) => [id, Boolean(well[id])])), state: null, preload: null });
    const reading = Object.entries(mini.solutions).map(([id, list]) => SOLUTION_S + list.reduce((s, one) => s + lettersOf(one) / READING[hub.questions.levelOf(memberOf(room, id))], 0));
    enter(room, 'mini-solucion', { ms: Math.max(hub.timings['mini-solucionMs'], Math.min(hub.timings.solutionMaxMs, scaled(1000 * Math.max(0, ...reading)))) });
  }
  /** Ya ha leído las suyas: con todos, se sigue sin esperar al reloj. Mientras, `done` dice quién está. */
  function ready(room, member) {
    const { mini } = room.game;
    if (!mini.done.includes(member.id)) mini.done.push(member.id);
    if (!checkOver(room)) hub.broadcastRoom(room);
  }
  function deal(room) {
    const { mini, players } = room.game, here = (id) => { const member = memberOf(room, id); return !member.left && member.connected && isIn(pawnOf(room, member)); };
    const cards = {};
    // Quien ha jugado y quien no ha podido porque su pestaña es antigua. Quien no ha tocado nada o no está, no.
    for (const id of [...Object.keys(mini.well), ...mini.old].filter(here)) cards[id] = dealItems({ well: mini.well[id] ?? false, have: players.find((p) => p.id === id).item }, rnd);
    if (!Object.keys(cards).length) return newRound(room, []);
    Object.assign(mini, { stage: 'objeto', solutions: null, cards, picks: Object.fromEntries(Object.entries(cards).filter(([, list]) => list.length === 1).map(([id, [only]]) => [id, only])) });
    return enter(room, 'mini-objeto');
  }
  function card(room, member, id) {
    const { mini } = room.game, cards = mini.cards[member.id];
    if (!cards) throw rtError('wrong_phase', 'Esta vez no te toca ningún objeto.');
    if (!cards.includes(id)) throw errors.validation('Esa carta no es tuya.', { field: 'id' });
    mini.picks[member.id] ??= id;
    hub.send(member.conn, hub.views.miniFor(room, member));
    checkOver(room);
  }
  /** El que ha elegido cada uno; a quien no ha elegido, su primera carta (la que ya tenía, si tenía). */
  function giveItems(room) {
    const { mini, players } = room.game, items = {};
    for (const [id, cards] of Object.entries(mini.cards)) if (!memberOf(room, id).left) items[id] = mini.picks[id] ?? cards[0];
    room.game.players = players.map((p) => (items[p.id] ? { ...p, item: items[p.id] } : p));
    newRound(room, [{ t: 'premio', items }]);
  }

  function expire(room) {
    switch (room.game.phase) {
      case 'mini-explica': return startPlay(room);
      case 'mini-juega': return nextPart(room);
      case 'mini-solucion': return deal(room);
      case 'mini-objeto': return giveItems(room);
      default: return undefined;
    }
  }
  function forget(room, member) {
    const mini = room.game?.mini;
    if (mini?.state && mini.playing.includes(member.id)) rulesOf(mini).forget?.(mini.state, member.id);
    if (mini?.state && mini.stage === 'juega') tellAll(room);
  }

  return { begin, expire, play, card, ready, checkOver, go, stop, forget };
}
