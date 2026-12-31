// Las 72 partidas que dicen si el motor copiado hace lo mismo que el de origen: 4 mazos × 3 campos × 3 niveles × 2 semillas, con la máquina en los dos lados.
//
//   TORRES_ORIGEN=/ruta/al/juego node tools/torres/partidas-origen.mjs       las juega con el motor y los datos DE ORIGEN y guarda sus huellas en partidas.json
//
// tests/unit/torres-motor.test.js las juega con la copia y tienen que salir las mismas. `jugarTodas` no usa nada de Node: vale también en un navegador.
import { CAMPOS, MAZOS, NIVELES } from '../../shared/torres/contrato.js';

const DIFICULTAD = { facil: 'easy', normal: 'normal', dificil: 'hard' };
export const PARTIDAS = MAZOS.flatMap((m) => CAMPOS.flatMap((c) => NIVELES.flatMap((n) => [11, 4_294_967_291].map((semilla) => ({ mazo: m.id, campo: c.id, nivel: n.id, semilla })))));
export const nombre = (p) => `${p.mazo} ${p.campo} ${p.nivel} ${p.semilla}`;

/** Cómo está el campo, número a número y sin redondear. No sirve la suma del motor: lleva dentro el sitio de cada carta en la lista entera, que aquí es otra. */
function estado({ state: s }) {
  const t = JSON.stringify([s.tick, s.time, s.nextId, s.players.map((p) => [p.elixir, p.crowns, p.hand, p.queue, p.cardsPlayed]),
    s.entities.map((e) => [e.id, e.defId, e.side, e.x, e.y, e.hp, e.shield, e.attackCd, e.targetId, e.damage, Object.keys(e.statuses)]), s.projectiles.map((p) => [p.kind, p.x, p.y, p.damage]), s.log.length]);
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/** @param configurar (partida, dificultad) → la configuración del motor.  Huella: la del estado a mitad (cada 20 s) y al final. */
export function jugarTodas({ configurar, createBattle, partidas = PARTIDAS }) {
  const out = {};
  for (const p of partidas) {
    const motor = createBattle(configurar(p, DIFICULTAD[p.nivel]), { aiForPlayer: true, playerDifficulty: p.semilla === 11 ? 'normal' : 'hard' }), sumas = [];
    while (!motor.state.ended && motor.state.tick < 9000) { motor.stepTick(); if (motor.state.tick % 600 === 0) sumas.push(estado(motor)); }
    const s = motor.summary(0);
    out[nombre(p)] = [motor.state.tick, s.result, s.crowns, s.enemyCrowns, ...sumas, estado(motor)].join(' ');
  }
  return out;
}
