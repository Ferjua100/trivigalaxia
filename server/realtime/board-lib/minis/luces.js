// «El Gran Viaje» en línea · MINIJUEGO «Luces falsas» (cada uno). Encargo B. Interfaz: ./index.js · Vistas y jugadas exactas: docs/TABLERO-ONLINE.md §8.2
//   Dos rondas de 18 s; en Fácil, una que dura las dos, o de 28 s si todos están en Fácil (la sala entera sigue al más pequeño solo en el reloj: cada uno, sus rondas).
//   Si se apaga la buena, esa ronda no cuenta; en Fácil, la primera vez se perdona. Bien: 3 de 6 (Fácil, 2 de 3).
//   Jugadas: { do:'off', i } · { do:'stop' }
import { MINIS } from '../../../../shared/tablero/online.js';
import { NOTHING, badPlay, dealQuestions, fieldsOf, isIndex, picturesOf, quietMs, range, serveOne, touchedOf } from './comun.js';
import { readSeconds } from './filtros.js';

export const id = 'luces';
const RULES = MINIS.luces;
const LIGHTS = 4;

export function create(material, players) {
  const who = {}, seconds = [];
  for (const easy of [true, false]) {
    const group = players.filter((p) => (p.difficulty === 1) === easy);
    const dealt = group.length ? dealQuestions(material, group, ['luces'], easy ? RULES.easyParts : RULES.parts) : new Map();
    if (!dealt) return null;
    for (const p of group) {
      seconds.push(readSeconds(dealt.get(p.id)[0], p.difficulty));
      const rounds = dealt.get(p.id).map((q) => ({ ...serveOne(material, q), off: [], good: null, stopped: false }));
      who[p.id] = { easy, rounds, mercy: easy && !p.forgiven, forgiven: null, touched: false, pictures: picturesOf(rounds.map((r) => r.question)) };
    }
  }
  // Si todos están en Fácil, un solo reloj de 28 s: con dos, vería ponerse a cero el suyo a mitad de la ronda.
  const allEasy = players.every((p) => p.difficulty === 1);
  return { id, parts: allEasy ? [{ id: 'jugar', ms: RULES.easyMs }] : range(RULES.parts).map(() => ({ id: 'jugar', ms: RULES.playMs })), part: 0, quietMs: quietMs(...seconds), who };
}
export function enterPart(state, i) { state.part = i; }

const roundAt = (state, me) => (me.easy ? 0 : Math.min(state.part, me.rounds.length - 1));
/** Las falsas que ha apagado en una ronda: ninguna si ha apagado la buena. */
const kept = (r) => (r.good === null ? r.off.length : 0);
const over = (r) => r.good !== null || r.stopped || r.off.length === LIGHTS - 1;

export function view(state, pid) {
  const me = state.who[pid];
  if (!me) return { own: null, shared: {} };
  const at = roundAt(state, me), r = me.rounds[at];
  return {
    own: { round: at, rounds: me.rounds.length, question: r.question, off: [...r.off], good: r.good, forgiven: me.forgiven, stopped: r.stopped, kept: me.rounds.slice(0, at).map(kept), done: over(r) },
    shared: {},
  };
}

export function play(state, pid, move) {
  const { do: what, i } = fieldsOf(move);
  if (what !== 'stop' && !(what === 'off' && isIndex(i, LIGHTS))) throw badPlay();
  const me = state.who[pid], r = me?.rounds[roundAt(state, me)];
  if (!r || over(r)) return NOTHING;
  if (what === 'stop') r.stopped = true;
  else if (r.off.includes(i) || i === me.forgiven) return NOTHING;
  else if (i !== r.right) r.off.push(i);
  else if (me.mercy) { me.mercy = false; me.forgiven = i; } // «¡Esa es la buena! Déjala encendida»: solo la primera de la partida
  else r.good = i;
  me.touched = true;
  return { changed: 'own' };
}
export const finished = (state, pid) => over(state.who[pid].rounds[roundAt(state, state.who[pid])]);

export function judge(state) {
  const pids = Object.keys(state.who), total = (me) => me.rounds.reduce((n, r) => n + kept(r), 0);
  return {
    well: Object.fromEntries(pids.map((pid) => [pid, total(state.who[pid]) >= (state.who[pid].easy ? RULES.easyGoal : RULES.goal)])),
    touched: touchedOf(state), forgiven: pids.filter((pid) => state.who[pid].forgiven !== null),
  };
}
/** `mine`: las que ha apagado, en orden; si la última es la buena, esa ronda no ha contado. */
export const solution = (state, pid) => state.who[pid].rounds.map(({ question, reveal, off, good }) => ({ question, reveal, mine: good === null ? [...off] : [...off, good] }));
