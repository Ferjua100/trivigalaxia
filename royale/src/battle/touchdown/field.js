// 3.0 Touchdown Royale: perfil del campo (TOUCHDOWN_SPEC.md §2, reglas R10-R12, R16-R17). Puro y sin dependencias.
// Mismo sistema de coordenadas que el clásico (18 x 32, bando 0 abajo). Sin río ni puentes: createFieldLayout(TD_FIELD)
// (src/battle/arenaLayout.js) da un camino recto, y canDeployAt usa deployRects / anywhereRects.
//
//   y 0..3    zona de anotación rival del bando 0 (el bando 0 marca cuando el CENTRO de su tropa llega a y <= 3)
//   y 16      línea del medio
//   y 29..32  zona de anotación rival del bando 1 (el bando 1 marca cuando y >= 29)
import { M } from '../detMath.js';

export const TD_FIELD_W = 18;
export const TD_FIELD_H = 32;
export const TD_SCORE_LINE = Object.freeze({ 0: 3, 1: 29 });
export const TD_END_ZONE_DEPTH = 3;
export const TD_MIDLINE = 16;
export const TD_ANYWHERE_KEEPOUT = 6;

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const sideOf = (s) => (s === 1 ? 1 : 0);

/**
 * Crea un perfil de campo Touchdown. `anywhereKeepout` = franja (en casillas) delante de la línea rival donde no se pueden
 * soltar cartas «a cualquier sitio» ni el túnel (R11). Por defecto 6. Devuelve un objeto congelado (sin estado).
 */
export function makeTouchdownField({ anywhereKeepout = TD_ANYWHERE_KEEPOUT } = {}) {
  const keep = Math.max(0, Math.min(12, num(anywhereKeepout, TD_ANYWHERE_KEEPOUT)));
  const line0 = TD_SCORE_LINE[0]; const line1 = TD_SCORE_LINE[1];
  const deploy = [
    Object.freeze([Object.freeze({ x0: 0.5, y0: 17, x1: 17.5, y1: 31.5 })]),
    Object.freeze([Object.freeze({ x0: 0.5, y0: 0.5, x1: 17.5, y1: 15 })]),
  ];
  const anywhere = [
    Object.freeze([Object.freeze({ x0: 0.5, y0: line0 + keep, x1: 17.5, y1: 31.5 })]),
    Object.freeze([Object.freeze({ x0: 0.5, y0: 0.5, x1: 17.5, y1: line1 - keep })]),
  ];
  return Object.freeze({
    id: 'touchdown',
    river: false,
    scoreLine: TD_SCORE_LINE,
    endZoneDepth: TD_END_ZONE_DEPTH,
    midline: TD_MIDLINE,
    yardEvery: 2,
    anywhereKeepout: keep,
    // R10: mi mitad entera (también mi propia zona de anotación), sin bolsillos. Copias: quien las use no toca el perfil.
    deployRects(side) { return deploy[sideOf(side)].map((r) => ({ ...r })); },
    // R11: zona legal de cartas «a cualquier sitio», túnel y salida de portal.
    anywhereRects(side) { return anywhere[sideOf(side)].map((r) => ({ ...r })); },
    // Meta de las tropas sin objetivo: más allá de la línea, para que el centro la cruce.
    goalY(side) { return sideOf(side) === 0 ? 1.0 : 31.0; },
  });
}

export const TD_FIELD = makeTouchdownField();

/** Línea que tiene que cruzar el bando `side` para anotar. */
export function scoreLineFor(side) { return TD_SCORE_LINE[sideOf(side)]; }

/** Línea que defiende el bando `side` (la que cruza el rival). */
export function ownLineFor(side) { return TD_SCORE_LINE[1 - sideOf(side)]; }

/** Casillas que el centro de la tropa ha pasado de la línea rival (negativo = aún no llega). */
export function overshoot(u) {
  if (!u) return -Infinity;
  return sideOf(u.side) === 0 ? TD_SCORE_LINE[0] - u.y : u.y - TD_SCORE_LINE[1];
}

/** ¿El centro de la tropa ha cruzado la línea rival? (R16, solo posición). */
export function crossedLine(u) { return overshoot(u) >= 0; }

/** Distancia (en y) que le falta a la tropa para cruzar la línea rival (0 si ya la cruzó). */
export function distToScore(u) { return Math.max(0, -overshoot(u)); }

/** ¿El punto está en la zona de anotación (y en el campo) que defiende `defenderSide`? */
export function inEndZone(defenderSide, x, y) {
  if (x < 0 || x > TD_FIELD_W) return false;
  return sideOf(defenderSide) === 1 ? y >= 0 && y <= TD_SCORE_LINE[0] : y >= TD_SCORE_LINE[1] && y <= TD_FIELD_H;
}

export const deployRects = (side) => TD_FIELD.deployRects(side);
export const anywhereRects = (side) => TD_FIELD.anywhereRects(side);
export const goalY = (side) => TD_FIELD.goalY(side);

/** ¿Punto dentro de alguna de las zonas? */
export function inRects(rects, x, y) {
  for (const r of rects || []) if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return true;
  return false;
}

/** Punto más cercano dentro de las zonas (para la IA y las vistas previas). */
export function clampToRects(rects, x, y) {
  let best = null; let bd = Infinity;
  for (const r of rects || []) {
    const cx = Math.max(r.x0, Math.min(r.x1, x)); const cy = Math.max(r.y0, Math.min(r.y1, y));
    const d = M.hypot(cx - x, cy - y);
    if (d < bd) { bd = d; best = { x: cx, y: cy }; }
  }
  return best || { x, y };
}
