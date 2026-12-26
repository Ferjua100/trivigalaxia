// Un torneo de verdad para los tests (docs/TORNEO.md §17): el servidor con los tiempos encogidos, una clase o unos amigos ya sentados y, si se
// quiere, jugando solos. Los mensajes son los de §8; `tour()` es el torneo por dentro, para mirar lo que no viaja.
import assert from 'node:assert/strict';
import { correctAnswerFor, wrongAnswerFor } from './helpers.js';
import { DUEL_TIMINGS, cut, peopleOf, sleep, startTournamentServer } from './torneo-kit.js';
import { C2S, S2C } from '../shared/torneo/online.js';

export { sleep };
export const until = async (what, why = String(what), ms = 8000) => { const end = Date.now() + ms; for (;;) { const got = what(); if (got) return got; if (Date.now() > end) assert.fail(`no ha pasado: ${why}`); await sleep(4); } };
/** Último mensaje de ese tipo. */
export const last = (who, type = S2C.state) => who.ws.messages.filter((msg) => msg.t === type).at(-1);
let rid = 0;
/** Manda y espera la respuesta con su `rid`: el mensaje, o el error. */
export async function ask(who, type, data = {}, ms = 4000) {
  const id = `r${++rid}`;
  who.ws.send({ t: type, rid: id, ...data });
  return until(() => who.ws.messages.find((msg) => msg.rid === id), `respuesta a ${type}`, ms);
}
export const fails = async (who, type, data, code) => { const got = await ask(who, type, data); assert.equal(`${got.t} ${got.code}`, `error ${code}`, `${type}: ${JSON.stringify(got).slice(0, 300)}`); return got; };

/** Contesta lo que le toca. `play.right(bot, room)`: true acierta, false falla, null en blanco. */
export function autoplay(bot, play = {}) {
  bot.done = new Set();
  const seen = bot.ws;
  bot.ws.ws.on('message', (raw) => {
    if (bot.ws !== seen || bot.still) return;
    const msg = JSON.parse(raw.toString());
    if (msg.t === 'room' && msg.room.mode === 'duel' && msg.you && !msg.room.paused) {
      const { room, you } = msg, at = `${room.code}:${room.round?.index}`;
      if (room.phase === 'question' && !you.answered && !bot.done.has(at)) {
        bot.done.add(at);
        const right = (bot.right ?? play.right ?? (() => true))(bot, room);
        if (right === null) return;
        bot.ws.send({ t: C2S.here });
        bot.ws.send({ t: 'answer', index: room.round.index, answer: (right ? correctAnswerFor : wrongAnswerFor)(room.round.question) });
      }
      if (room.phase === 'reveal' && !you.ready) bot.ws.send({ t: C2S.ready, index: room.round.index });
    }
  });
}

/**
 * @param {{ after: Function }} t
 * @param {{ people?: number, guests?: number, kind?: string, config?: object, scale?: number, start?: boolean, play?: object|null, srv?: object, server?: object }} o
 *        game: el juego que se puede reiniciar (restartable), para usar `restart` · guests: cuántos sin cuenta · start: false, se queda en la espera · play: null, no contesta nadie
 */
export async function classroom(t, { people = 6, guests = 0, kind = 'class', config = {}, scale = 0.02, start = true, play = {}, srv = null, game = null, server = {}, grades = [] } = {}) {
  if (game) srv = game.srv;
  if (!srv) {
    srv = await startTournamentServer({ timings: DUEL_TIMINGS, ...server, beforeListen: (created) => created.services.tournaments.setTimings({ scale }) });
    t.after(() => srv.close());
  }
  const kids = [], hands = peopleOf(srv), friends = kind === 'friends', host = await hands.person({ teacher: !friends, ...(friends && grades[0] ? { grade: grades[0] } : {}) });
  const first = await ask(host, C2S.create, { kind, config: { packIds: friends ? ['alfa', 'beta'] : ['alfa', 'beta', 'gamma'], ...config } });
  assert.equal(first.t, S2C.state, JSON.stringify(first));
  const { code } = first.tour, room = { srv, host, kids, code, tour: () => room.srv.services.tournaments.rooms.get(code), hands };
  if (friends) kids.push(host);
  while (kids.length < people) {
    const kid = kids.length < guests ? await hands.guest(`Invi${kids.length}`) : await hands.person(grades[kids.length] ? { grade: grades[kids.length] } : {});
    const got = await ask(kid, C2S.join, { code, name: kid.username });
    assert.equal(got.t, S2C.state, JSON.stringify(got));
    kid.t = got.you.id;
    kids.push(kid);
  }
  if (friends) host.t = first.you.id;
  room.all = friends ? kids : [host, ...kids];
  room.kid = (id) => kids.find((one) => one.t === id);
  if (play) for (const kid of kids) autoplay(kid, play);
  /** Una orden de quien manda; falla si contesta un error. */
  room.host_ = async (what, data = {}) => { const got = await ask(host, C2S.host, { do: what, ...data }); assert.notEqual(got.t, 'error', `${what}: ${JSON.stringify(got)}`); return got; };
  /** Espera una fase; `n`: la ronda. */
  room.phase = (name, n = null, ms = 20_000) => until(() => { const tour = room.tour(); return tour && tour.phase === name && (n === null || tour.round === n) && tour; }, `fase «${name}»${n === null ? '' : ` de la ronda ${n}`} (está en «${room.tour()?.phase}», ronda ${room.tour()?.round})`, ms);
  room.start = async () => { const got = await ask(host, C2S.start); assert.equal(got.t, S2C.state, JSON.stringify(got)); if (!friends) await room.host_('next'); };
  /** Vuelve con otra conexión, como al recargar. */
  room.back = async (kid) => { const again = await room.hands.back(kid); Object.assign(kid, { ws: again.ws, hello: again.hello, session: again.session, guest: again.guest }); if (play && kid !== host) autoplay(kid, play); return kid; };
  /** El servidor se apaga y vuelve a arrancar. `between`, con él parado. No vuelve nadie: eso, con `back`. */
  room.restart = async ({ between, ...opts } = {}) => {
    await game.stop();
    for (const who of room.all) await cut(who);
    await between?.();
    await game.boot(opts);
    room.srv = game.srv;
    room.hands = peopleOf(game.srv);
  };
  if (start) await room.start();
  return room;
}
