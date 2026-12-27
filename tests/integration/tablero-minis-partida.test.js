// «El Gran Viaje» en línea: los seis minijuegos dentro de una partida de verdad (servidor, sala y WebSocket), con el contenido de verdad.
// Se juega muy deprisa. Lo que se vigila: que cada uno empieza, se puede jugar y acaba; que nada de lo que viaja mientras se juega trae la solución; y que solo elige objeto
// quien lo ha superado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { MINIS } from '../../shared/tablero/online.js';
import { startTestServer } from '../helpers.js';

const IDS = Object.keys(MINIS);
const range = (n) => Array.from({ length: n }, (_, i) => i);

/** Las jugadas de alguien que toca lo primero que puede, sabiendo solo lo que ve. */
function guess(id, own, mini, me) {
  if (!own || own.done) return null;
  switch (id) {
    case 'cielo': return { card: own.card, answer: true };
    case 'motor': return { card: own.card, answer: own.question.kind === 'number' ? '7' : 'sol' };
    case 'fila': {
      const hand = own.mine.find((card) => !own.slots.includes(card)), slot = own.slots.indexOf(null);
      if (hand !== undefined && slot >= 0) return { do: 'put', card: hand, slot };
      return slot < 0 && !own.ready.includes(me) ? { do: 'ready' } : null;
    }
    case 'luces': return own.off.length ? { do: 'stop' } : { do: 'off', i: 0 };
    case 'estrellas': {
      if (mini.parts[mini.part].id === 'mirar') return null;
      const l = range(own.left.length).find((x) => !own.pairs.some((p) => p[0] === x));
      return { l, r: range(own.right.length).filter((x) => !own.pairs.some((p) => p[1] === x))[own.misses % Math.max(1, own.right.length - own.pairs.length)] };
    }
    default: return { i: own.missed.includes(0) ? 1 : 0 };
  }
}

/** Alguien que juega solo: contesta a lo que le toca. */
function robot(ws, seen) {
  let state = null, n = 0, key = null, busy = false, rid = 0;
  const send = (t, more = {}) => ws.send({ t, rid: `r${rid++}`, seq: state.game.seq, ...more });
  const act = () => {
    if (!state?.game || state.room.phase !== 'playing') return;
    const { game, you } = state, mine = game.players[game.turn]?.id === you.id, once = `${game.seq}`;
    if (game.mini) seen(game.mini, you.mini, you.id);
    if (game.phase === 'mini-juega') {
      if (key !== game.seq) { key = game.seq; n = 0; }
      const move = guess(game.mini.id, you.mini?.own, game.mini, you.id);
      if (move && !busy) { busy = true; setTimeout(() => { busy = false; n += 1; send('bd_play', { n, play: move }); }, 3); }
      return;
    }
    if (key === once) return;
    const go = (...args) => { key = once; send(...args); };
    if (game.phase === 'mini-objeto' && you.mini?.cards?.length > 1 && !you.mini.card) go('bd_card', { id: you.mini.cards[0] });
    else if (game.phase === 'turno' && mine) go('bd_roll');
    else if (game.phase === 'destino' && mine) go('bd_go', { to: game.now.options[0].id });
    else if (['pregunta', 'ballena-pregunta', 'ballena-segunda'].includes(game.phase) && you.question && !you.question.taken && you.question.answer === null) {
      const { q } = you.question;
      go('bd_answer', { answer: q.t === 'truefalse' ? true : q.t === 'write' ? '3' : q.t === 'order' ? range(q.items.length) : q.t === 'match' ? range(q.left.length) : 0 });
    } else if (game.phase === 'solucion' && mine) go('bd_next');
  };
  ws.ws.on('message', (data) => {
    const msg = JSON.parse(String(data));
    if (msg.t === 'bd_room') state = msg;
    else if (msg.t === 'bd_mini') { state.game.mini = msg.mini; state.you.mini = { ...state.you.mini, ...msg.you }; } else return;
    act();
  });
  return { again: act, get state() { return state; } };
}

test('los seis, en partidas de dos y de seis: empiezan, se juegan, acaban y no enseñan nada antes de tiempo', { timeout: 120_000 }, async (t) => {
  const srv = await startTestServer({ config: { CONTENT_DIR: fileURLToPath(new URL('../../content', import.meta.url)) } });
  t.after(() => srv.close());
  const hub = srv.services.boardRooms;
  hub.setTimings({ scale: 0.015 });
  const played = new Set(), stages = {}, errors = [];
  for (const [count, wanted] of [[2, IDS], [6, ['fila', 'motor', 'caza']]]) {
    const people = [];
    for (let i = 0; i < count; i++) {
      const account = await srv.registerUser({ grade: 1 + (i * 2) % 6 }), ws = await srv.connectWs({ client: account.client, query: { formats: '1', sounds: '0', board: '1' } });
      const robotic = robot(ws, (mini, mine) => {
        (stages[mini.id] ??= new Set()).add(mini.stage);
        if (mini.stage === 'explica' || mini.stage === 'juega') assert.doesNotMatch(JSON.stringify([mini, mine]), /"(reveal|explanation|asks)"|"solution":(?!null)|"well":(?!null)/, `${mini.id} ${mini.stage}`);
        if (mini.stage === 'objeto') assert.equal(Boolean(mine.cards), mine.well === true, `${mini.id}: elige quien lo ha superado, y nadie más`);
        if (mini.stage === 'solucion' && mine?.solution) for (const one of mine.solution) assert.ok(one.reveal && one.question.q && 'mine' in one, mini.id);
      });
      ws.ws.on('message', (data) => { const msg = JSON.parse(String(data)); if (msg.t === 'error') errors.push(`${msg.code}: ${msg.message}`); });
      people.push({ ...account, ws, robotic });
    }
    people[0].ws.send({ t: 'bd_room_create', rid: 'c', config: { emblems: 3, packs: srv.services.control.activeFreeIds().slice(0, 3), map: { modo: 'fijo', mapa: 'solar' }, clock: 0 } });
    const { room: { code } } = await people[0].ws.waitFor('bd_room');
    for (const p of people.slice(1)) { p.ws.send({ t: 'bd_room_join', rid: 'j', code }); await p.ws.waitFor('bd_room'); }
    people[0].ws.send({ t: 'bd_start', rid: 's' });
    const room = [...hub.rooms.values()].find((r) => r.code === code), left = [...wanted], until = Date.now() + 50_000;
    let last = null;
    hub.minis.miniOrder = () => [left[0] ?? wanted[0]];                          // sale el que se quiere ver
    while (left.length && Date.now() < until) {
      const mini = room.game?.mini;
      // aquí se juegan muchas más rondas que en una partida: sin esto, a veces se gastaban las preguntas de ordenar de sus tres planetas y «Todos en fila» ya no salía
      if (room.game?.phase === 'turno') room.game.asked.length = 0;
      if (mini && mini.stage === 'solucion' && mini !== last) { last = mini; played.add(mini.id); if (left.includes(mini.id)) left.splice(left.indexOf(mini.id), 1); }
      if (room.phase === 'finished') { people[0].ws.send({ t: 'bd_again', rid: 'a' }); await new Promise((r) => setTimeout(r, 60)); people[0].ws.send({ t: 'bd_start', rid: 's2' }); }
      await new Promise((r) => setTimeout(r, 5));
    }
    assert.deepEqual(left, [], `con ${count} no han salido (fase ${room.game?.phase}, ronda ${room.game?.trip?.round})`);
    for (const p of people) { p.ws.send({ t: 'bd_room_leave', rid: 'l' }); await p.ws.close(); }
  }
  assert.deepEqual([...played].sort(), [...IDS].sort());
  for (const id of IDS) for (const stage of ['explica', 'juega', 'solucion']) assert.ok(stages[id].has(stage), `${id}: ${stage}`);
  const odd = errors.filter((text) => !/^(stale|wrong_phase|not_your_turn|rate_limited)/.test(text));
  assert.deepEqual([...new Set(odd)], []);
});
