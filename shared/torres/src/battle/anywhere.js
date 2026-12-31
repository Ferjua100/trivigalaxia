// =====================================================================================================================
// 2.0 «a cualquier sitio» (design/update_2_0/anywhere/abilities_anywhere.md, AW1/AW2): reglas de despliegue compartidas
// por el motor, la pantalla (vista previa de arrastre) y la IA, para que los tres validen EXACTAMENTE igual.
//   anywhereOf(def)            → bloque `anywhere` de la carta o null (el Excavador no lo tiene: sigue con su túnel).
//   deployStructures(state)    → estructuras que bloquean el punto (torres, jefes y, para «anywhere», también edificios).
//   openPortals(state, side)   → portales propios abiertos (Portal Cuántico) [{ unit, x, y, radius, charges }].
//   checkDeploy(state, side, def, x, y) → { ok, portal } (portal = unidad del portal que se usaría, o null).
// Lógica pura y determinista (sin DOM ni azar).
// =====================================================================================================================
import { canDeployAt, DEFAULT_KING_KEEPOUT, anywhereKeepouts, pushOutOfKeepout, TOWER_POS, createFieldLayout, isFieldWithoutRiver, inRects, clampToAnywhereRects, behindKingRect } from './arenaLayout.js';
import { M } from './detMath.js';

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
export const anywhereOf = (def) => (def && def.deployRule === 'anywhere' && isObj(def.anywhere) ? def.anywhere : null);
/** ¿Carta «a cualquier sitio» de las nuevas (con bloque anywhere)? */
export const isAnywhereCard = (def) => !!anywhereOf(def);
const disabled = (u) => !!(u.statuses && (u.statuses.freeze || u.statuses.stun || u.statuses.bubble || u.statuses.stasis));

export function deployStructures(state, { buildings = false } = {}) {
  return state.entities.filter((e) => e.alive !== false && (e.kind === 'tower' || e.kind === 'boss' || (buildings && e.kind === 'building')));
}

export function openPortals(state, side) {
  const out = [];
  for (const e of state.entities) {
    const pg = e.portal;
    if (!pg || !e.alive || e.side !== side || e.deployTimer > 0 || pg.charges <= 0 || disabled(e)) continue;
    out.push({ unit: e, x: e.x, y: e.y, radius: pg.radius, charges: pg.charges });
  }
  return out;
}

/** Portal abierto más cercano que contiene el punto (desempate por id). */
export function portalFor(state, side, x, y) {
  let best = null; let bd = Infinity;
  for (const p of openPortals(state, side)) {
    const d = M.hypot(p.x - x, p.y - y);
    if (d > p.radius + 1e-9) continue;
    if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && p.unit.id < best.unit.id)) { bd = d; best = p; }
  }
  return best;
}

/** ¿Puede esta carta salir por un portal? (solo tropas normales: ni edificios, ni hechizos, ni cartas «a cualquier sitio»). */
export const portalEligible = (def) => !!def && def.type === 'troop' && !def.deployRule;

export function deployTypeOf(def) { return def.type === 'spell' ? 'spell' : def.type === 'building' ? 'building' : 'troop'; }

/** Opciones de canDeployAt para una carta (sin portal). */
export function deployOptions(state, side, def) {
  const type = deployTypeOf(def);
  const aw = anywhereOf(def);
  const enemy = state.players[1 - side];
  const tunnel = def.deployRule === 'anywhere' && !aw && type !== 'spell';
  const kingKeepout = (def.abilities || []).find((a) => a.id === 'tunnel_deploy')?.params?.kingKeepout ?? DEFAULT_KING_KEEPOUT;
  return { type, destroyed: enemy?.destroyed || {}, towers: deployStructures(state, { buildings: !!aw }), deployRule: aw || tunnel ? 'anywhere' : null, kingKeepout, anywhere: aw, field: state.field || null };
}

export function checkDeploy(state, side, def, x, y) {
  if (!def) return { ok: false, portal: null };
  const o = deployOptions(state, side, def);
  if (canDeployAt(side, x, y, o)) return { ok: true, portal: null };
  // AW2: tropa normal fuera de la zona propia, pero dentro de un portal propio abierto.
  // 3.0 (TD01): en un campo sin río la salida del portal también debe quedar dentro de field.anywhereRects(side) (R11).
  const L = createFieldLayout(state.field || undefined);
  if (portalEligible(def) && x >= 0.5 && x <= 17.5 && y >= 0.5 && y <= 31.5 && !L.isRiverBlocked(x, y)
    && (!isFieldWithoutRiver(state.field) || inRects(L.anywhereRects(side), x, y))) {
    const p = portalFor(state, side, x, y);
    if (p && !o.towers.some((t) => M.hypot(t.x - x, t.y - y) < (t.radius || 1) + 0.25)) return { ok: true, portal: p.unit };
  }
  return { ok: false, portal: null };
}

/** ¿Carta de túnel (Excavador: deployRule "anywhere" sin bloque anywhere)? */
export const isTunnelCard = (def) => !!def && def.deployRule === 'anywhere' && !anywhereOf(def) && def.type !== 'spell';

/** Zonas prohibidas de una carta para un bando (UI/IA). El Excavador solo tiene la del rey enemigo (kingKeepout). */
export function keepoutsFor(state, side, def) {
  // 3.0 (TD01): en Touchdown no hay círculos alrededor de torres; el renderizador dibuja las zonas (rectángulos).
  if (isFieldWithoutRiver(state.field)) return [];
  const aw = anywhereOf(def);
  if (aw) return anywhereKeepouts(side, aw, deployStructures(state));
  if (isTunnelCard(def)) {
    const k = TOWER_POS[1 - side].king;
    const r = (def.abilities || []).find((a) => a.id === 'tunnel_deploy')?.params?.kingKeepout ?? DEFAULT_KING_KEEPOUT;
    return [{ x: k.x, y: k.y, r, king: true }];
  }
  return [];
}

/** Punto legal más cercano para una carta «a cualquier sitio» (IA). */
export function legalAnywherePoint(state, side, def, x, y) {
  const aw = anywhereOf(def);
  if (!aw) return null;
  let p = pushOutOfKeepout(side, aw, x, y, deployStructures(state), state.field || null);
  if (isFieldWithoutRiver(state.field)) p = clampToAnywhereRects(state.field, side, p.x, p.y);
  return checkDeploy(state, side, def, p.x, p.y).ok ? p : null;
}

// Detrás de mi torre del rey (solo la pantalla: el motor y la IA no lo usan). La franja legal es estrecha y queda pegada
// al dibujo de la torre, así que soltar una tropa normal sobre la mitad trasera de la torre o en el borde del campo la
// «imanta» a ese hueco. Devuelve { x, y } (punto legal) o null si no hay que mover nada.
export const BEHIND_KING_MAGNET = 0.8;   // desde esta profundidad tras el centro de la torre (en casillas)
/** Hueco detrás de mi torre del rey en este estado (null en Touchdown o sin rey). */
export function behindKingZone(state, side) {
  if (isFieldWithoutRiver(state.field)) return null;
  return behindKingRect(side, deployStructures(state));
}
export function snapBehindKing(state, side, def, x, y) {
  if (!def || deployTypeOf(def) !== 'troop' || def.deployRule) return null;
  const r = behindKingZone(state, side);
  if (!r || r.y1 <= r.y0 || x < r.x0 - 0.3 || x > r.x1 + 0.3) return null;
  if (checkDeploy(state, side, def, x, y).ok) return null;
  const king = deployStructures(state).find((t) => t.kind === 'tower' && t.towerType === 'king' && t.side === side);
  const dir = side === 0 ? 1 : -1;
  const back = (y - king.y) * dir;              // profundidad detrás del centro de la torre
  if (back < BEHIND_KING_MAGNET) return null;
  const near = side === 0 ? r.y0 : r.y1; const far = side === 0 ? r.y1 : r.y0;
  const bNear = (near - king.y) * dir + 0.05; const bFar = (far - king.y) * dir - 0.05;
  const b = Math.min(bFar, Math.max(back, (bNear + bFar) / 2));
  const p = { x: Math.min(r.x1, Math.max(r.x0, x)), y: king.y + b * dir };
  return checkDeploy(state, side, def, p.x, p.y).ok ? p : null;
}
