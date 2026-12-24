// «El Gran Viaje» en línea · LO COMÚN A LOS SEIS MINIJUEGOS: repartir preguntas, mirar jugadas y guardar lo de cada uno. Encargo B.
// Puro. Todo lo que se guarda en `state` son datos simples (sobrevive a JSON) y NO viaja: lo que ve cada uno sale solo de `view()`.
import { MINI } from '../../../../shared/tablero/online.js';
import { rtError } from '../../lib/config.js';

/** Una jugada sin forma. Las que tienen forma pero llegan tarde o fuera de sitio no son un error: `NOTHING`. */
export const badPlay = () => rtError('validation', 'Esa jugada no vale.', 400);
export const NOTHING = Object.freeze({ changed: null });
export const isIndex = (value, size) => Number.isInteger(value) && value >= 0 && value < size;
/** Los campos de una jugada, o error si no es un objeto. */
export function fieldsOf(play) {
  if (play === null || typeof play !== 'object' || Array.isArray(play)) throw badPlay();
  return play;
}
export const range = (n) => Array.from({ length: n }, (_, i) => i);

/**
 * Reparte preguntas del nivel de cada uno: distintas mientras haya bastantes y, si no, repetidas entre los del mismo nivel, pero nunca
 * dos veces a la misma persona. Quien reparte aún no ha gastado ninguna: eso lo hace `material.serve()`.
 * @param {object} material   @param {{ id:string, difficulty:number }[]} players   @param {string[]} modes  clases de filtros.js, por orden: las segundas, solo si faltan
 * @param {number} most  cuántas se le dan a escoger a cada uno   @param {number} [least]  con menos no se puede jugar
 * @returns {Map<string, object[]>|null}   null: a alguien no le llega
 */
export function dealQuestions(material, players, modes, most, least = most) {
  const dealt = new Map();
  for (const difficulty of new Set(players.map((p) => p.difficulty))) {
    const mates = players.filter((p) => p.difficulty === difficulty), wanted = most * mates.length, found = [];
    for (const mode of modes) if (found.length < wanted) found.push(...material.pick({ mode, difficulty, count: wanted }).filter((q) => !found.some((f) => f.id === q.id)));
    if (found.length < least) return null;
    mates.forEach((player, i) => dealt.set(player.id, range(Math.min(most, found.length)).map((n) => found[(i * most + n) % found.length])));
  }
  return dealt;
}

/** Una pregunta servida, con lo que hace falta para juzgarla y para enseñar la solución. */
export function serveOne(material, q) {
  const { question, key } = material.serve(q);
  return { question, right: key.correct, reveal: material.reveal(q, key) };
}

/** Las direcciones de los dibujos de unas preguntas públicas, por orden alfabético: el orden no dice nada. */
export function picturesOf(questions) {
  const sources = questions.flatMap((q) => [q.image, ...(q.optionImages ?? []), ...[q.left, q.right, q.items].flatMap((cards) => (cards ?? []).map((card) => card.image))]);
  return [...new Set(sources.map((image) => image?.src).filter(Boolean))].sort();
}

/** Media de lo que lleva cada uno (`share`, de 0 a 1), sin contar a quien no está. */
export const average = (shares) => (shares.length ? shares.reduce((sum, share) => sum + share, 0) / shares.length : 0);
/** Redondeada: así un cambio de nada no manda un mensaje y no se ven colas de decimales. */
export const round3 = (value) => Math.round(value * 1000) / 1000;
/** Quienes cuentan ahora: los que dice el motor que siguen conectados o, si no lo dice, los que no se han ido. */
export const present = (state, active) => Object.keys(state.who).filter((pid) => (active ? active.includes(pid) : !state.who[pid].gone));
/** Se ha ido de la partida. */
export function forget(state, pid) { if (state.who[pid]) state.who[pid].gone = true; }
/** `state.quietMs`: si a estas alturas nadie ha tocado nada, no hay nadie jugando. Da tiempo a leer lo más largo y a decidirse. */
export const quietMs = (...seconds) => Math.max(MINI.quietMs, Math.ceil(Math.max(...seconds) + 4) * 1000);
export const touchedOf = (state) => Object.keys(state.who).filter((pid) => state.who[pid].touched);
