// Geometría del campo de batalla (en casillas). Lógica pura, sin DOM.
// Campo 18 × 32. Jugador (side 0) abajo, rival (side 1) arriba. Río entre y=15 y y=17 (centro 16).
import { M } from './detMath.js';
export const FIELD_W = 18;
export const FIELD_H = 32;
export const RIVER_Y = 16;
export const RIVER_TOP = 15;        // borde visual del río
export const RIVER_BOTTOM = 17;
export const RIVER_BLOCK_TOP = 15.2; // franja que bloquea a las tropas terrestres
export const RIVER_BLOCK_BOTTOM = 16.8;
export const BRIDGES = [3.5, 14.5];
export const BRIDGE_HALF = 1.0;     // medio ancho del puente
export const CENTER_X = 9;

// Posiciones de torres por bando.
export const TOWER_POS = {
  0: { king: { x: 9, y: 29 }, left: { x: 3.5, y: 25.5 }, right: { x: 14.5, y: 25.5 } },
  1: { king: { x: 9, y: 3 }, left: { x: 3.5, y: 6.5 }, right: { x: 14.5, y: 6.5 } },
};

export const dist = (a, b) => M.hypot(a.x - b.x, a.y - b.y);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Espeja una coordenada y entre bandos (perspectiva propia → absoluta).
export const mirrorY = (y) => FIELD_H - y;
// Convierte coordenadas "desde mi punto de vista" (mi rey abajo, en y≈29) a absolutas.
export function fromLocal(side, x, y) { return side === 0 ? { x, y } : { x: FIELD_W - x, y: FIELD_H - y }; }
export function toLocal(side, x, y) { return fromLocal(side, x, y); } // involutiva

export const sideOfY = (y) => (y >= RIVER_Y ? 0 : 1);
export const laneOfX = (x) => (x < CENTER_X ? 'left' : 'right');

export function inRiverBand(y) { return y > RIVER_BLOCK_TOP && y < RIVER_BLOCK_BOTTOM; }
export function onBridge(x) { return BRIDGES.some((b) => Math.abs(x - b) <= BRIDGE_HALF); }
export function isRiverBlocked(x, y) { return inRiverBand(y) && !onBridge(x); }
export function nearestBridge(x) { return Math.abs(x - BRIDGES[0]) <= Math.abs(x - BRIDGES[1]) ? BRIDGES[0] : BRIDGES[1]; }

// ¿Hay que cruzar el río para ir de a a b?
export function needsCrossing(a, b) {
  return (a.y >= RIVER_Y) !== (b.y >= RIVER_Y);
}

// Mejor puente para ir de a a b (minimiza la longitud total).
export function bestBridge(a, b) {
  let best = BRIDGES[0]; let bestD = Infinity;
  for (const bx of BRIDGES) {
    const d = M.hypot(a.x - bx, a.y - RIVER_Y) + M.hypot(b.x - bx, b.y - RIVER_Y);
    if (d < bestD) { bestD = d; best = bx; }
  }
  return best;
}

// Distancia "caminando" (teniendo en cuenta los puentes) para unidades terrestres.
export function pathDist(a, b, air = false) {
  if (air || !needsCrossing(a, b)) return dist(a, b);
  const bx = bestBridge(a, b);
  return M.hypot(a.x - bx, a.y - RIVER_Y) + M.hypot(b.x - bx, b.y - RIVER_Y);
}

// Siguiente punto al que debe dirigirse una unidad para llegar a `goal`.
export function nextWaypoint(pos, goal, air = false) {
  if (air || !needsCrossing(pos, goal)) return goal;
  const bx = bestBridge(pos, goal);
  const below = pos.y >= RIVER_Y;
  // Ya sobre el puente (o en su entrada): seguir cruzando aunque otra tropa nos haya empujado un poco de lado.
  const nearRiver = pos.y > RIVER_TOP - 0.9 && pos.y < RIVER_BOTTOM + 0.9;
  if (nearRiver && Math.abs(pos.x - bx) <= BRIDGE_HALF - 0.1) {
    return { x: bx + (pos.x - bx) * 0.5, y: below ? RIVER_TOP - 0.6 : RIVER_BOTTOM + 0.6 };
  }
  if (Math.abs(pos.x - bx) > 0.55) {
    // Ir a la entrada del puente en mi orilla.
    return { x: bx, y: below ? RIVER_BOTTOM + 0.4 : RIVER_TOP - 0.4 };
  }
  // Ya alineado: cruzar recto hasta la otra orilla.
  return { x: bx, y: below ? RIVER_TOP - 0.6 : RIVER_BOTTOM + 0.6 };
}

// Zona en la que un bando puede desplegar tropas/edificios.
// destroyed = { left: bool, right: bool } (torres princesa del RIVAL destruidas → bolsillo extra).
export const POCKET_DEPTH = 6; // casillas dentro del campo rival
export function deployZone(side, destroyed = {}) {
  // Rectángulos en coordenadas absolutas.
  const rects = [];
  if (side === 0) {
    rects.push({ x0: 0.5, y0: RIVER_BOTTOM, x1: FIELD_W - 0.5, y1: FIELD_H - 0.5 });
    if (destroyed.left) rects.push({ x0: 0.5, y0: RIVER_TOP - POCKET_DEPTH, x1: CENTER_X, y1: RIVER_BOTTOM });
    if (destroyed.right) rects.push({ x0: CENTER_X, y0: RIVER_TOP - POCKET_DEPTH, x1: FIELD_W - 0.5, y1: RIVER_BOTTOM });
  } else {
    rects.push({ x0: 0.5, y0: 0.5, x1: FIELD_W - 0.5, y1: RIVER_TOP });
    if (destroyed.left) rects.push({ x0: 0.5, y0: RIVER_TOP, x1: CENTER_X, y1: RIVER_BOTTOM + POCKET_DEPTH });
    if (destroyed.right) rects.push({ x0: CENTER_X, y0: RIVER_TOP, x1: FIELD_W - 0.5, y1: RIVER_BOTTOM + POCKET_DEPTH });
  }
  return rects;
}

export function inRects(rects, x, y) { return rects.some((r) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1); }

// ¿Se puede desplegar en (x,y)? towers = lista de torres vivas (para no solaparse) ; type = troop|building|spell
// 2.0 (M5) deployRule "anywhere" (Excavador Umbrío): cualquier casilla de tierra del campo salvo dentro de una estructura y
// a menos de `kingKeepout` casillas del centro de la torre del rey ENEMIGA.
export const DEFAULT_KING_KEEPOUT = 3;
// 2.0 «a cualquier sitio» (AW1): cartas con bloque `anywhere` (Bola de Erizos, Mapache, Coco, Portal). Zona prohibida alrededor
// de CADA torre enemiga viva (distancia desde su centro): towerKeepout para las princesas y max(kingKeepout, towerKeepout)
// para el rey o un jefe. También se aplica a los hechizos con bloque anywhere. Sin bloque, "anywhere" = túnel del Excavador.
export function isEnemyKeepoutStructure(t, side) {
  return !!t && t.alive !== false && t.side !== side && (t.kind === 'tower' || t.kind === 'boss');
}
export function keepoutRadius(t, aw) {
  const tk = Number(aw?.towerKeepout) || 3.5;
  const king = t.kind === 'boss' || t.towerType === 'king';
  return king ? Math.max(Number(aw?.kingKeepout) || tk, tk) : tk;
}
/** Zonas prohibidas de una carta «a cualquier sitio»: [{x, y, r, king}] (para la UI, la IA y canDeployAt). */
export function anywhereKeepouts(side, aw, towers = []) {
  const out = [];
  for (const t of towers) if (isEnemyKeepoutStructure(t, side)) out.push({ x: t.x, y: t.y, r: keepoutRadius(t, aw), king: t.kind === 'boss' || t.towerType === 'king' });
  return out;
}
/** Punto legal más cercano: empuja radialmente desde el centro de la torre hasta r + 0,05 (determinista). */
export function pushOutOfKeepout(side, aw, x, y, towers = [], field = null) {
  const riverBlocked = isFieldWithoutRiver(field) ? () => false : isRiverBlocked;
  const p = { x: clamp(x, 0.6, FIELD_W - 0.6), y: clamp(y, 0.6, FIELD_H - 0.6) };
  const zones = anywhereKeepouts(side, aw, towers);
  for (let i = 0; i < 6; i++) {
    let moved = false;
    for (const z of zones) {
      let dx = p.x - z.x; let dy = p.y - z.y; let d = M.hypot(dx, dy);
      if (d >= z.r) continue;
      if (d < 1e-6) { dx = 0; dy = side === 0 ? 1 : -1; d = 1; }   // justo en el centro: hacia mi lado
      p.x = z.x + (dx / d) * (z.r + 0.05); p.y = z.y + (dy / d) * (z.r + 0.05);
      moved = true;
    }
    p.x = clamp(p.x, 0.6, FIELD_W - 0.6); p.y = clamp(p.y, 0.6, FIELD_H - 0.6);
    if (riverBlocked(p.x, p.y)) { p.y = p.y < RIVER_Y ? RIVER_TOP - 0.1 : RIVER_BOTTOM + 0.1; moved = true; }
    if (!moved) break;
  }
  return p;
}
export function canDeployAt(side, x, y, { type = 'troop', destroyed = {}, towers = [], deployRule = null, kingKeepout = DEFAULT_KING_KEEPOUT, anywhere = null, field = null } = {}) {
  if (x < 0 || x > FIELD_W || y < 0 || y > FIELD_H) return false;
  // 3.0 (TD01): campo sin río (Touchdown). Sin `field` o con el campo clásico, todo sigue exactamente igual que antes.
  if (isFieldWithoutRiver(field)) return canDeployAtOpenField(side, x, y, { type, towers, deployRule, anywhere, field });
  if (deployRule === 'anywhere' && anywhere && typeof anywhere === 'object') {
    // AW1: también los hechizos (los invocados son de tierra: nada de río).
    if (x < 0.5 || x > FIELD_W - 0.5 || y < 0.5 || y > FIELD_H - 0.5) return false;
    if (isRiverBlocked(x, y)) return false;
    for (const t of towers) if (t.alive !== false && M.hypot(t.x - x, t.y - y) < (t.radius || 1) + 0.25) return false;
    for (const z of anywhereKeepouts(side, anywhere, towers)) if (M.hypot(z.x - x, z.y - y) < z.r) return false;
    return true;
  }
  if (type === 'spell') return true;
  if (isRiverBlocked(x, y)) return false;
  if (deployRule === 'anywhere') {
    if (x < 0.5 || x > FIELD_W - 0.5 || y < 0.5 || y > FIELD_H - 0.5) return false;
    const k = TOWER_POS[1 - side].king;
    if (M.hypot(k.x - x, k.y - y) < kingKeepout) return false;
    for (const t of towers) if (t.alive !== false && M.hypot(t.x - x, t.y - y) < (t.radius || 1) + 0.25) return false;
    return true;
  }
  if (!inRects(deployZone(side, destroyed), x, y)) return false;
  for (const t of towers) if (t.alive !== false && M.hypot(t.x - x, t.y - y) < (t.radius || 1) + 0.25) return false;
  // Detrás de mi torre del rey (como en Clash Royale): solo tropas, nunca edificios.
  if (type === 'building' && inRects([behindKingRect(side, towers)].filter(Boolean), x, y)) return false;
  return true;
}

// Hueco detrás de la torre del rey PROPIA viva (de `towers`): franja entre la base de la torre (radio + 0,25, igual que
// el margen de arriba) y el fondo de la zona de despliegue, BEHIND_KING_HALF_W casillas a cada lado de su centro.
// Las tropas soltadas ahí rodean la torre por su lado y bajan por su carril (una tropa múltiple en el centro se separa).
// null sin torre del rey propia (p. ej. sin la lista de torres). Coordenadas absolutas.
export const BEHIND_KING_HALF_W = 2.2;
export function behindKingRect(side, towers = []) {
  const k = towers.find((t) => t && t.alive !== false && t.kind === 'tower' && t.towerType === 'king' && t.side === side);
  if (!k) return null;
  const gap = (k.radius || 1.6) + 0.25;
  const x0 = k.x - BEHIND_KING_HALF_W; const x1 = k.x + BEHIND_KING_HALF_W;
  return side === 0 ? { x0, y0: k.y + gap, x1, y1: FIELD_H - 0.5 } : { x0, y0: 0.5, x1, y1: k.y - gap };
}

// 3.0 (TD01) Despliegue en un campo sin río (p. ej. Touchdown, R10/R11): tropas y edificios solo dentro de
// field.deployRects(side) (nunca hay bolsillos: `destroyed` no cuenta); cartas «a cualquier sitio» (con bloque o túnel)
// solo dentro de field.anywhereRects(side); hechizos normales en cualquier punto del campo. Sin comprobaciones de río.
// El solape con estructuras y las zonas prohibidas alrededor de torres enemigas (si las hubiera) se mantienen.
function canDeployAtOpenField(side, x, y, { type, towers, deployRule, anywhere, field }) {
  const overlaps = () => towers.some((t) => t.alive !== false && M.hypot(t.x - x, t.y - y) < (t.radius || 1) + 0.25);
  if (deployRule === 'anywhere' && ((anywhere && typeof anywhere === 'object') || type !== 'spell')) {
    if (x < 0.5 || x > FIELD_W - 0.5 || y < 0.5 || y > FIELD_H - 0.5) return false;
    if (!inRects(fieldAnywhereRects(field, side), x, y)) return false;
    if (overlaps()) return false;
    if (anywhere && typeof anywhere === 'object') {
      for (const z of anywhereKeepouts(side, anywhere, towers)) if (M.hypot(z.x - x, z.y - y) < z.r) return false;
    }
    return true;
  }
  if (type === 'spell') return true;
  if (!inRects(fieldDeployRects(field, side), x, y)) return false;
  return !overlaps();
}

// Ajusta un punto a la zona válida más cercana (útil para la IA y para el arrastre).
export function clampToDeployZone(side, x, y, destroyed = {}) {
  const rects = deployZone(side, destroyed);
  let best = null; let bestD = Infinity;
  for (const r of rects) {
    const cx = clamp(x, r.x0, r.x1); const cy = clamp(y, r.y0, r.y1);
    const d = M.hypot(cx - x, cy - y);
    if (d < bestD) { bestD = d; best = { x: cx, y: cy }; }
  }
  if (best && isRiverBlocked(best.x, best.y)) best.y = side === 0 ? RIVER_BOTTOM + 0.1 : RIVER_TOP - 0.1;
  return best || { x, y };
}

// Punto de salida bajo tierra para deployRule "anywhere": misma x, pero en la línea de despliegue propia si el destino
// está al otro lado del río (si el destino ya es de mi mitad, sale ahí mismo).
export function ownDeployLine(side, x, y) {
  if (side === 0) return { x, y: Math.max(y, RIVER_BOTTOM + 0.5) };
  return { x, y: Math.min(y, RIVER_TOP - 0.5) };
}

// Mantiene un punto dentro del campo.
export function clampToField(p, r = 0.3) {
  p.x = clamp(p.x, r, FIELD_W - r);
  p.y = clamp(p.y, r, FIELD_H - r);
  return p;
}

// =====================================================================================================================
// 3.0 (TD01) Perfil de campo + capa de geometría según el campo. Aditivo: el campo clásico devuelve EXACTAMENTE las
// funciones del módulo (mismas referencias), así que el modo clásico no cambia en nada.
// Un campo es cualquier objeto { id, river, deployRects(side), anywhereRects(side) } (Touchdown lo define en su módulo;
// aquí no se importa nada de Touchdown).
// =====================================================================================================================
export const CLASSIC_FIELD = Object.freeze({ id: 'classic', river: true });

/** ¿Campo sin río (Touchdown)? Sin campo, o campo con río, es el clásico. */
export function isFieldWithoutRiver(field) { return !!field && typeof field === 'object' && field.river === false; }

const fullRect = () => [{ x0: 0.5, y0: 0.5, x1: FIELD_W - 0.5, y1: FIELD_H - 0.5 }];
function fieldDeployRects(field, side) {
  const r = typeof field?.deployRects === 'function' ? field.deployRects(side) : null;
  return Array.isArray(r) ? r : deployZone(side);
}
function fieldAnywhereRects(field, side) {
  const r = typeof field?.anywhereRects === 'function' ? field.anywhereRects(side) : null;
  return Array.isArray(r) ? r : fullRect();
}

function nearestInRects(rects, x, y) {
  let best = null; let bestD = Infinity;
  for (const r of rects) {
    const cx = clamp(x, r.x0, r.x1); const cy = clamp(y, r.y0, r.y1);
    const d = M.hypot(cx - x, cy - y);
    if (d < bestD) { bestD = d; best = { x: cx, y: cy }; }
  }
  return best || { x, y };
}

/** Punto más cercano dentro de las zonas «a cualquier sitio» de un campo (en el clásico: el propio punto dentro del campo). */
export function clampToAnywhereRects(field, side, x, y) {
  if (!isFieldWithoutRiver(field)) return { x: clamp(x, 0.5, FIELD_W - 0.5), y: clamp(y, 0.5, FIELD_H - 0.5) };
  return nearestInRects(fieldAnywhereRects(field, side), x, y);
}

const CLASSIC_LAYOUT = Object.freeze({
  field: CLASSIC_FIELD,
  river: true,
  FIELD_W, FIELD_H, RIVER_Y, RIVER_TOP, RIVER_BOTTOM, RIVER_BLOCK_TOP, RIVER_BLOCK_BOTTOM, BRIDGES, BRIDGE_HALF, CENTER_X,
  isRiverBlocked, inRiverBand, onBridge, needsCrossing, pathDist, nextWaypoint, nearestBridge, bestBridge, clampToField,
  deployZone, clampToDeployZone, ownDeployLine,
  anywhereRects: (side) => fullRect(side),
});

/**
 * Geometría para un campo. Clásico (o sin campo): las funciones del módulo tal cual. Sin río (`river: false`):
 * nada bloquea, nunca hay que cruzar, distancia a pie = euclídea, el siguiente punto es el propio objetivo y la zona de
 * despliegue es field.deployRects(side) (sin bolsillos).
 */
export function createFieldLayout(field = CLASSIC_FIELD) {
  if (!isFieldWithoutRiver(field)) {
    if (!field || field === CLASSIC_FIELD) return CLASSIC_LAYOUT;
    return Object.freeze({ ...CLASSIC_LAYOUT, field });
  }
  const deployZoneF = (side) => fieldDeployRects(field, side);
  return Object.freeze({
    field,
    river: false,
    FIELD_W, FIELD_H, RIVER_Y, RIVER_TOP, RIVER_BOTTOM, RIVER_BLOCK_TOP, RIVER_BLOCK_BOTTOM, BRIDGES, BRIDGE_HALF, CENTER_X,
    isRiverBlocked: () => false,
    inRiverBand: () => false,
    onBridge: () => true,
    needsCrossing: () => false,
    pathDist: (a, b) => dist(a, b),
    nextWaypoint: (pos, goal) => goal,
    nearestBridge: (x) => x,
    bestBridge: (a) => a.x,
    clampToField,
    deployZone: deployZoneF,
    clampToDeployZone: (side, x, y) => nearestInRects(deployZoneF(side), x, y),
    // Salida del túnel: misma x, en el borde de mi zona de despliegue si el destino queda fuera de ella.
    ownDeployLine: (side, x, y) => {
      const rects = deployZoneF(side);
      if (!rects.length) return { x, y };
      if (side === 0) return { x, y: Math.max(y, Math.min(...rects.map((r) => r.y0))) };
      return { x, y: Math.min(y, Math.max(...rects.map((r) => r.y1))) };
    },
    anywhereRects: (side) => fieldAnywhereRects(field, side),
  });
}
