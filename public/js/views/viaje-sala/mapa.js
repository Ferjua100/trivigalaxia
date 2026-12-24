// TriviGalaxia · «El Gran Viaje» · ELEGIR EL MAPA (room.phase 'map'): votación, sorteo y presentación, con las escenas de art/tablero/eleccion.js.
//   MapScreen(env) → { el, update(snap), destroy() }
// El servidor ya ha decidido: aquí solo se enseña lo que dice room.map, y lo que quede a medias se corta cuando él pasa a lo siguiente.
import { h, wait } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { ws } from '/js/core/ws.js';
import { loadMap } from '/js/art/tablero.js';
import { loadMaps, mapDraw, mapReveal, mapVote, tallyVotes } from '/js/art/tablero/eleccion.js';
import { enterError, styled } from './comun.js';

export function MapScreen(env) {
  const { ctx, br, exit } = env, host = h('div.via-mapa__escena');
  const el = h('div.via-mapa', host, h('button.via-volver.via-mapa__salir', { type: 'button', aria: { label: 'Salir de la partida' }, dataset: { act: 'salir' }, 'on:click': () => { ctx.sfx.play('back'); exit(); } }, icon('atras', { size: 26 })));
  const maps = loadMaps(), left = (m) => Math.max(0, m.endsAt - ws.serverNow());
  let stage = null, vote = null, order = [], dead = false, run = 0, shown = false;
  const hop = () => ctx.sfx.play('tick');

  async function enter(snap) {
    const { room, you } = snap, { map } = room, mine = ++run, all = await maps, ok = () => !dead && mine === run;
    if (!ok()) return;
    if (map.stage === 'vote') {
      order = room.players.map((p) => p.id);
      vote = mapVote(host, { maps: all.filter((m) => map.among.includes(m.id)), players: room.players.map(styled), me: order.indexOf(you.id), seconds: 15, onVote: (id) => { ctx.sfx.play('select'); br.vote(id).catch((e) => enterError(ctx, e, env.go)); } });
      vote.start(Math.max(1, left(map) / 1000));
      sync(br.snapshot ?? snap);
      return;
    }
    loadMap(map.winner).catch(() => {});
    const close = async () => {
      const t = tallyVotes(all.map((m) => m.id), map.votes), drawn = map.stage === 'draw', leaders = drawn ? map.among : [map.winner];
      await vote.close({ ...t, leaders, tie: map.how === 'empate', nobody: map.how === 'nadie', drawn, winner: map.winner }, { hops: map.hops ?? undefined, onHop: hop });
      if (ok()) ctx.sfx.play('star');
    };
    if (map.stage === 'draw') {
      if (vote) { await close(); return; }
      if (left(map) < 2500) return;
      await mapDraw(host, { maps: all, winner: map.winner, among: map.among, hops: map.hops ?? undefined, onHop: hop });
      return;
    }
    // presentación: si se acaba de votar y no ha habido sorteo, antes se cuenta
    if (vote?.open && !shown) { await close(); if (!ok()) return; }
    vote?.destroy(); vote = null; shown = true;
    ctx.sfx.play('unlock');
    const host_ = you.isHost, picked = all.find((m) => m.id === map.winner);
    await mapReveal(host, { map: picked, how: map.how, button: host_ ? '¡Empezar el viaje!' : false, auto: host_ ? 0 : Math.max(400, left(map)) });
    if (ok() && host_ && left(map) > 300) br.skip().catch(() => {});
  }
  function sync({ room }) {
    if (!vote?.open) return;
    order.forEach((id, i) => vote.setVote(i, room.map.votes[id] ?? null));
    vote.endIn(left(room.map));
  }
  function update(snap) {
    const map = snap?.room.map;
    if (!map) return;
    if (map.stage !== stage) { stage = map.stage; enter(snap).catch((e) => console.error('[El Gran Viaje]', e)); } else if (stage === 'vote') sync(snap);
  }
  update(br.snapshot);
  return { el, update, destroy() { dead = true; run++; vote?.destroy(); wait(0).then(() => host.replaceChildren()); } };
}
