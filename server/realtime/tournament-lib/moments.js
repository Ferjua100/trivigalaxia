// Modo torneo · LO QUE PASA EN DIRECTO (docs/TORNEO.md §8.2): el pulso, los carteles de la pizarra y la grada, y los ánimos. Un cartel nunca señala a
// quien va peor: `comeback`, `all-lights` y `round-light` son de quien lo ha hecho; `last`, `tie` y `bridge`, de todos los de ese duelo.
import { S2C } from '../../../shared/torneo/online.js';
import { lightsOf, maxLights } from '../../../shared/torneo/reglas.js';

/** Cuando hay varios esperando, sale antes el más raro. */
const RANK = Object.freeze({ comeback: 5, tie: 4, 'all-lights': 3, 'round-light': 2, bridge: 1, last: 0 });
const SHOWN_CHEERS = 3;

export function createMoments(hub) {
  const { ctx } = hub;
  /** Quien no está en un duelo: la pizarra y la grada. */
  const watching = (tour) => hub.membersOf(tour).filter((member) => member.conn?.open && (member.role === 'host' || hub.flow.isFree(tour, member)));

  // ───────── el pulso: como mucho cada 500 ms, y solo si algo ha cambiado ─────────
  function pulse(tour) {
    if (tour.pulse || tour.phase === 'lobby') return;
    const wait = Math.max(0, (tour.pulsedAt ?? 0) + hub.timings.pulseMs - ctx.now());
    tour.pulse = hub.later(wait, () => {
      tour.pulse = null;
      const body = hub.views.pulseOf(tour), text = JSON.stringify([tour.phase, body]);
      if (text === tour.lastPulse) return;
      Object.assign(tour, { lastPulse: text, pulsedAt: ctx.now() });
      const msg = { t: S2C.pulse, seq: hub.nextSeq(tour), ...body };
      for (const member of watching(tour)) hub.send(member.conn, msg);
    }, tour);
  }

  // ───────── carteles: uno cada 10 s; lo que lleva más tiempo esperando ya no es noticia ─────────
  function add(tour, { kind, who, n = null }) {
    if (tour.phase !== 'duels' && !(tour.phase === 'recap' && kind === 'round-light')) return;
    const known = who.filter((id) => tour.people.has(id) && !tour.people.get(id).left);
    if (!known.length) return;
    tour.momentQueue ??= [];
    tour.momentQueue.push({ kind, who: known, n, at: ctx.now() });
    show(tour);
  }
  function show(tour) {
    if (tour.moment) return;
    const now = ctx.now(), { momentMs } = hub.timings, wait = (tour.momentAt ?? -Infinity) + momentMs - now;
    if (wait > 0) { tour.moment = hub.later(wait, () => { tour.moment = null; show(tour); }, tour); return; }
    const fresh = (tour.momentQueue ?? []).filter(({ at, kind }) => now - at < (kind === 'last' ? 100 : momentMs * 1.5)).sort((a, b) => RANK[b.kind] - RANK[a.kind] || b.at - a.at), next = fresh.shift();
    tour.momentQueue = fresh;
    if (!next || !['duels', 'recap'].includes(tour.phase)) { tour.momentQueue = []; return; }
    tour.momentAt = now;
    const msg = { t: S2C.moment, kind: next.kind, who: next.who, n: next.n };
    for (const member of watching(tour)) hub.send(member.conn, msg);
  }
  /** Los de un duelo que acaba. */
  function ofDuel(tour, { who, won, tie, comeback, bridge, marks, questions, special }) {
    if (special === 'puente') { if (bridge && bridge.planks >= bridge.goal) add(tour, { kind: 'bridge', who }); return; }
    if (comeback?.length) add(tour, { kind: 'comeback', who: comeback });
    else if (tie && special === 'eclipse') add(tour, { kind: 'tie', who });
    const full = who.filter((id) => won.includes(id) && lightsOf(marks?.[id] ?? [], questions) === maxLights(questions));
    if (full.length) add(tour, { kind: 'all-lights', who: full });
  }

  // ───────── ánimos de la grada: llegan juntos y sin nombres al corregir ─────────
  function cheerFor(tour, person, duelId, i) {
    const duel = tour.duels.find(({ id }) => id === duelId);
    if (!duel || duel.over) return false;                          // ha acabado mientras lo tocaba
    duel.cheers.push(i);
    return true;
  }
  function cheer(tour, duel) {
    if (!duel.cheers.length) return;
    const items = duel.cheers.slice(-SHOWN_CHEERS), msg = { t: S2C.cheers, items, n: duel.cheers.length };
    duel.cheers = [];
    for (const id of duel.who) hub.send(tour.people.get(id)?.conn, msg);
  }

  return { pulse, add, ofDuel, cheerFor, cheer };
}
