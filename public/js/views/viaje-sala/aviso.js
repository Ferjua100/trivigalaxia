// TriviGalaxia · «El Gran Viaje» · QUÉ NÚMERO HACE FALTA: lo que se dice y se enseña antes de tirar (REGLAS §1 ter). Sin pantalla: solo cuentas.
//
//   goalsFrom(spec, player, { quick }) → { near: [{ id, faces, all, plus, pack, star }], far: { steps, pack, star } | null }
//     near   lo que está a tiro: las estaciones que le faltan con el número justo (en la partida rápida, «ese o más») y, con todos los
//            emblemas, la Gran Estrella (a ella se llega aunque sobren pasos). `faces`: lo que pone en cada cara de dado · `all`: los números que valen
//     far    si no hay nada a tiro, a cuántos saltos queda lo más cercano
//   stepsTo(spec, from, player) → { steps, pack, star } | null       lo más cercano desde una casilla
//   sayNumbers(goal)            «un 4», «un 3 o un 6», «un 4 o más»
import { exits, hasAllEmblems, luckyNumbers, reachable } from '/shared/tablero/reglas.js';

/** De casilla en casilla hacia delante: lo primero que le hace falta (una estación o, con todo, la Gran Estrella). */
export function stepsTo(spec, from, { emblems }) {
  const all = hasAllEmblems(spec, emblems), want = (c) => (all ? c.star : c.kind === 'station' && !emblems.includes(c.pack.id)), seen = new Set();
  // cuenta de dónde viene (no se vuelve atrás): los mismos caminos que reachable()
  for (let row = [[from, -1]], steps = 1; row.length; steps++) {
    const next = [];
    for (const [id, prev] of row) for (const n of exits(spec.cells, id, prev)) {
      const c = spec.cells[n], key = `${id}>${n}`;
      if (seen.has(key) || (!all && (c.arm != null || c.star))) continue;
      if (want(c) && n !== from) return { steps, pack: c.pack ?? null, star: !!c.star };
      seen.add(key); next.push([n, id]);
    }
    row = next;
  }
  return null;
}

const SIDES = [1, 2, 3, 4, 5, 6];
export function goalsFrom(spec, player, { quick = false } = {}) {
  const { cell, emblems } = player, near = [], far = spec.cells[cell]?.star ? null : stepsTo(spec, cell, player);
  if (!far) return { near, far: null };
  if (far.star) {
    const all = SIDES.filter((n) => reachable(spec, cell, n, { emblems }).some((o) => spec.cells[o.id].star));
    if (all.length) near.push({ id: spec.star ?? spec.cells.findIndex((c) => c.star), faces: [all[0] < 6 ? `${all[0]}+` : '6'], all, plus: all[0] < 6, pack: null, star: true });
  } else if (quick) {
    const first = new Map();
    for (const n of SIDES) for (const o of reachable(spec, cell, n, { emblems, stops: true })) if (o.emblem && o.id !== cell) (first.get(o.id) ?? first.set(o.id, []).get(o.id)).push(n);
    for (const [id, all] of first) near.push({ id, faces: [all[0] < 6 ? `${all[0]}+` : '6'], all, plus: all[0] < 6, pack: spec.cells[id].pack, star: false });
  } else for (const { id, all, pack } of luckyNumbers(spec, cell, emblems)) near.push({ id, faces: all.map(String), all, plus: false, pack, star: false });
  return { near, far: near.length ? null : far };
}

export const sayNumbers = ({ all, plus }) => (plus ? (all[0] === 1 ? 'cualquier número' : `un ${all[0]} o más`) : all.map((n) => `un ${n}`).join(' o '));
