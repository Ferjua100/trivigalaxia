// Utilidades compartidas por los sistemas 3.0 (fundación). Sin dependencias de Phaser: se pueden
// importar desde Node (tools/check-levels.mjs).

/** RNG determinista (mulberry32). rng() → [0, 1). Misma semilla = misma secuencia. */
export function makeRng(seed = 1) {
  let a = (Number(seed) >>> 0) || 1;
  const rng = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.between = (min, max) => min + rng() * (max - min);
  rng.int = (min, max) => Math.floor(rng.between(min, max + 1));
  rng.pick = (list) => (list && list.length ? list[Math.floor(rng() * list.length)] : undefined);
  /** Elección ponderada: [{weight, ...}] */
  rng.weighted = (list) => {
    const total = list.reduce((s, e) => s + (e.weight ?? 1), 0);
    let r = rng() * total;
    for (const e of list) {
      r -= e.weight ?? 1;
      if (r <= 0) return e;
    }
    return list[list.length - 1];
  };
  return rng;
}

/** Hash entero estable de un texto (para derivar semillas de ids de nivel) */
export function hashString(str = '') {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Distancia del punto P al segmento AB */
export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Detector de "un pájaro ha tocado un punto" sin cuerpos físicos: guarda la última posición de cada
 * pájaro y comprueba el segmento recorrido (un pájaro rápido no atraviesa el objeto sin tocarlo).
 *   const touch = new BirdTouch();
 *   onBirdUpdate(bird) { touch.step(bird, (x0, y0, x1, y1) => { … segDist(...) … }); }
 *   onBirdFinished(bird) { touch.forget(bird); }
 */
export class BirdTouch {
  constructor() {
    this.last = new Map();
  }
  step(bird, fn) {
    if (!bird) return;
    const prev = this.last.get(bird) || { x: bird.x, y: bird.y };
    fn(prev.x, prev.y, bird.x, bird.y);
    this.last.set(bird, { x: bird.x, y: bird.y });
  }
  forget(bird) {
    this.last.delete(bird);
  }
  clear() {
    this.last.clear();
  }
}
