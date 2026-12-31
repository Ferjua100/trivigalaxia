// Selección de objetivos. Lógica pura.
import { pathDist as classicPathDist, laneOfX } from './arenaLayout.js';
import { M } from './detMath.js';

export const isStructure = (e) => e.kind === 'tower' || e.kind === 'building' || e.kind === 'boss';

export function canTarget(attacker, target) {
  // `cloaked` (Fantasmitas): nadie lo apunta, pero el daño en área y los hechizos sí le afectan (≠ untargetable).
  if (!target || !target.alive || target.side === attacker.side || target.untargetable || target.cloaked) return false;
  // 2.0 (M3) `untargetableByUnits` (Capitán Fantasma, phase_walk): las tropas y los jefes no lo eligen como objetivo;
  // las estructuras (torres/edificios) sí. Los hechizos y el daño en área no pasan por aquí.
  if (target.untargetableByUnits && (attacker.kind === 'unit' || attacker.kind === 'boss')) return false;
  const t = attacker.targets || ['ground'];
  if (t.includes('buildings')) return isStructure(target);
  if (target.air) return t.includes('air');
  return t.includes('ground');
}

// Distancia de borde a borde.
export const edgeDist = (a, b) => M.hypot(a.x - b.x, a.y - b.y) - (a.radius || 0) - (b.radius || 0);
// Alcance efectivo. 2.0: estado `blind` (Pulpo Tintero): los ataques a distancia (alcance > 1,5) se multiplican por
// rangeMult con un mínimo de 1 casilla (2 para las torres). Los cuerpo a cuerpo no cambian.
export function effRange(a) {
  const r = a.range || 1;
  const b = a.statuses?.blind;
  if (!b || r <= 1.5) return r;
  return Math.max(a.kind === 'tower' ? 2 : 1, r * (b.rangeMult ?? 0.35));
}
export const inRange = (a, b, extra = 0) => edgeDist(a, b) <= effRange(a) + extra;

// 2.0 edificios (B1, lob_shot): zona muerta. Un atacante con minRange no puede apuntar a nada a menos de minRange
// casillas (borde a borde). Sin minRange, siempre false.
export const inDeadZone = (a, b) => (a.minRange || 0) > 0 && edgeDist(a, b) < a.minRange;

// 3.0 (TD01, E2) opciones aditivas: `pathDist` (distancia a pie del campo; por defecto la clásica con puentes) y
// `structureSight` (solo se buscan estructuras a la vista: borde a borde <= sight). Sin ellas, idéntico al clásico.
export function findTarget(unit, entities, { fallbackStructures = true, pathDist = classicPathDist, structureSight = false } = {}) {
  const buildingsOnly = (unit.targets || []).includes('buildings');
  let best = null; let bestD = Infinity;
  const sight = unit.sightRange || unit.range || 5;
  const dead = (unit.minRange || 0) > 0;
  if (!buildingsOnly) {
    // air_hunter (Halcón Celeste): si hay voladores a la vista, elige el volador más cercano antes que uno de tierra.
    if (unit.preferAir) {
      for (const e of entities) {
        if (!e.air || !canTarget(unit, e)) continue;
        const d = edgeDist(unit, e);
        if (dead && d < unit.minRange) continue;
        if (d <= sight && d < bestD) { bestD = d; best = e; }
      }
      if (best) return best;
    }
    for (const e of entities) {
      if (!canTarget(unit, e)) continue;
      const d = edgeDist(unit, e);
      if (d > sight) continue;
      if (dead && d < unit.minRange) continue;
      if (d < bestD) { bestD = d; best = e; }
    }
    if (best || !fallbackStructures || unit.speed === 0) return best;
  }
  // Estructuras: la más cercana a pie (o en línea recta si vuela).
  // Cada tropa ataca lo de SU carril: la torre pequeña del otro carril no cuenta mientras quede otra estructura (si la
  // de mi carril ya cayó, voy a por el rey por mi lado en vez de cruzar al otro carril). Una tropa en el centro exacto
  // cuenta como carril derecho (laneOfX). Las estructuras del otro carril solo se eligen si no hay ninguna otra.
  const myLane = laneOfX(unit.x);
  const otherLaneTower = (e) => e.kind === 'tower' && e.towerType !== 'king' && laneOfX(e.x) !== myLane;
  const pickStructure = (skipOtherLane) => {
    let b = null; let bd = Infinity;
    for (const e of entities) {
      if (!isStructure(e) || !canTarget(unit, e)) continue;
      if (skipOtherLane && otherLaneTower(e)) continue;
      if ((unit.speed === 0 || structureSight) && edgeDist(unit, e) > sight) continue;
      if (dead && edgeDist(unit, e) < unit.minRange) continue;
      const d = pathDist(unit, e, unit.air) - (e.radius || 0);
      if (d < bd) { bd = d; b = e; }
    }
    return b;
  };
  if (unit.speed !== 0 && !structureSight) return pickStructure(true) || pickStructure(false);
  for (const e of entities) {
    if (!isStructure(e) || !canTarget(unit, e)) continue;
    if ((unit.speed === 0 || structureSight) && edgeDist(unit, e) > sight) continue;
    if (dead && edgeDist(unit, e) < unit.minRange) continue;
    const d = pathDist(unit, e, unit.air) - (e.radius || 0);
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

export function enemiesInRadius(entities, side, x, y, r, { air = true, ground = true, structures = true } = {}) {
  const out = [];
  for (const e of entities) {
    if (!e.alive || e.side === side || e.untargetable) continue;
    if (e.air && !air) continue;
    if (!e.air && !ground) continue;
    if (isStructure(e) && !structures) continue;
    if (M.hypot(e.x - x, e.y - y) <= r + (e.radius || 0) * 0.5) out.push(e);
  }
  return out;
}

export function alliesInRadius(entities, side, x, y, r, { includeStructures = false } = {}) {
  const out = [];
  for (const e of entities) {
    if (!e.alive || e.side !== side) continue;
    if (!includeStructures && isStructure(e)) continue;
    if (M.hypot(e.x - x, e.y - y) <= r + (e.radius || 0) * 0.5) out.push(e);
  }
  return out;
}

// Centro del grupo de enemigos más numeroso alrededor de un punto (para hechizos de la IA y meteoritos).
export function bestCluster(entities, side, { radius = 2.5, within = null, origin = null, includeStructures = false } = {}) {
  let best = null; let bestScore = 0;
  const cands = entities.filter((e) => e.alive && e.side !== side && (includeStructures || !isStructure(e)) && !e.untargetable
    && (!within || !origin || M.hypot(e.x - origin.x, e.y - origin.y) <= within));
  for (const c of cands) {
    let score = 0; let n = 0; let sx = 0; let sy = 0;
    for (const o of cands) {
      if (M.hypot(o.x - c.x, o.y - c.y) <= radius) { n++; score += (o.maxHp || 100) / 300 + 1; sx += o.x; sy += o.y; }
    }
    if (score > bestScore) { bestScore = score; best = { x: sx / n, y: sy / n, count: n, score }; }
  }
  return best;
}
