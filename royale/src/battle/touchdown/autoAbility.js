// 3.0 Touchdown Royale: poderes activos AUTOMÁTICOS y simétricos (TOUCHDOWN_SPEC.md §5, R19).
// En Touchdown las matemáticas nunca interrumpen el combate: no hay botones de poder ni preguntas. El mismo controlador juega
// los poderes de los DOS bandos con calidad 1 (la de la IA clásica), así que ninguna carta cambia: solo decide CUÁNDO.
//
// Regla (cada `interval` s, como mucho UN poder por bando):
//   · unidad propia viva, desplegada (deployTimer <= 0), con poder activo listo (cd <= 0.05) y sin polimorfia;
//   · activeCanUse(u, eng, 1): false → no; true → sí; null (la habilidad no lo sabe) → solo si es útil ahora:
//       ≥ 2 tropas enemigas a `reach` casillas, o una estructura enemiga a `reach` (reach 6; meteoro: vista + 4),
//       meteoro contra UNA tropa gorda (≥ 400 de vida) o con mi unidad a punto de caer (< 35 %),
//       invocar (summon_wave) desde un edificio: 2 tropas enemigas a 8 casillas o una con ≥ 600 de vida;
//   · y nunca un poder sin nada sobre lo que actuar (revivir sin caídos, túnel sin edificio rival): abilityHasTarget.
// Determinista: sin azar; recorre las entidades en el orden del motor (por id) y se queda con la primera válida.
import { activeCanUse } from '../abilities/index.js';
import { isStructure } from '../targeting.js';
import { M } from '../detMath.js';

const EPS = 1e-9;
export const AUTO_ABILITY_INTERVAL = 0.5;
export const AUTO_ABILITY_REACH = 6;

const dist = (a, b) => M.hypot(a.x - b.x, a.y - b.y);
const alive = (e) => !!e && e.alive && !e.removed;

/** ¿Merece la pena lanzar ahora el poder de `u` (habilidades sin canUse)? Puro. */
export function abilityUseful(u, eng) {
  const st = eng.state; const side = u.side;
  const aid = u.active?.def?.id;
  const reach = aid === 'meteor' ? (u.sightRange || AUTO_ABILITY_REACH) + 4 : AUTO_ABILITY_REACH;
  let foes = 0; let structure = false; let bigFoe = false; let close = 0; let closeBig = false;
  for (const e of st.entities) {
    if (!alive(e) || e.side === side || (e.kind === 'tower' && e.destroyed)) continue;
    const d = dist(e, u);
    if (d <= reach) {
      if (isStructure(e)) structure = true;
      else { foes++; if ((e.hp || 0) >= 400) bigFoe = true; }
    }
    if (aid === 'summon_wave' && u.kind === 'building' && e.kind === 'unit' && d <= 8) { close++; if ((e.hp || 0) >= 600) closeBig = true; }
  }
  if (foes >= 2 || structure) return true;
  if (aid === 'meteor' && foes >= 1 && (bigFoe || u.hp < (u.maxHp || 0) * 0.35)) return true;
  if (aid === 'summon_wave' && u.kind === 'building' && (close >= 2 || closeBig)) return true;
  return false;
}

const RARITY_RANK = { common: 0, special: 1, epic: 2, legendary: 3, mythic: 4 };
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/**
 * ¿Tiene el poder algo sobre lo que actuar? (mismas condiciones que comprueba la habilidad antes de hacer nada). Solo para
 * los poderes que, sin ellas, fallarían sin efecto (ok:false): revivir sin caídos válidos o el túnel sin edificio rival.
 * Puro; no cambia ninguna habilidad (el clásico no pasa por aquí).
 */
export function abilityHasTarget(u, eng) {
  const def = u.active?.def; const aid = def?.id; const p = def?.params || {};
  if (aid === 'resurrect') {
    const now = eng.state.time; const r = num(p.radius, 8); const maxR = RARITY_RANK[p.maxRarity || 'epic'] ?? 2;
    return (eng.state.fallen?.[u.side] || []).some((f) => f.time >= now - num(p.window, 12) && dist(f, u) <= r
      && (RARITY_RANK[f.rarity] ?? 0) <= maxR && !f.clone && !f.egg && !f.token);
  }
  if (aid === 'tunnel_deploy') {
    if (u.burrowed) return false;
    const maxD = num(p.distance, 7);
    if (u.abilityPoint && dist(u.abilityPoint, u) <= maxD) return true;
    return !!eng.nearestEnemyStructure?.(u);
  }
  return true;
}

/** ¿Está la unidad lista para usar su poder? (mismas condiciones que acepta el motor en doAbility). */
export function abilityReady(u, side) {
  return alive(u) && u.side === side && !!u.active && !(u.deployTimer > 0) && !(u.active.cd > 0.05) && !u.statuses?.polymorph;
}

/**
 * Controlador de poderes automáticos de un bando. Interfaz de controlador del motor: { side, update(eng, dt), attach(eng) }.
 * @param {{side?: 0|1, interval?: number, quality?: number}} o
 */
export function createAutoAbilityController({ side = 0, interval = AUTO_ABILITY_INTERVAL, quality = 1 } = {}) {
  const every = Math.max(0.05, Number(interval) || AUTO_ABILITY_INTERVAL);
  let nextAt = 0;
  const ctl = { side, kind: 'autoAbility', interval: every, abilitiesUsed: 0, lastUnitId: null };
  ctl.attach = () => { nextAt = 0; };
  // Online (instantáneas del motor): el temporizador del controlador viaja con el estado.
  ctl.snapshot = () => ({ nextAt, abilitiesUsed: ctl.abilitiesUsed, lastUnitId: ctl.lastUnitId });
  ctl.restore = (d) => { if (!d) return; nextAt = d.nextAt; ctl.abilitiesUsed = d.abilitiesUsed; ctl.lastUnitId = d.lastUnitId; };
  ctl.update = function update(eng) {
    const st = eng.state;
    if (st.ended) return;
    if (st.modeData?.td && st.modeData.phase && st.modeData.phase !== 'play') return;
    if (st.time + EPS < nextAt) return;
    nextAt = st.time + every;
    for (const u of st.entities) {
      if (!abilityReady(u, side)) continue;
      const can = activeCanUse(u, eng, quality);
      if (can === false) continue;
      if (can !== true && !abilityUseful(u, eng)) continue;
      if (!abilityHasTarget(u, eng)) continue;
      eng.enqueue({ tick: st.tick + 1, side, type: 'ability', payload: { unitId: u.id, quality } });
      ctl.abilitiesUsed++; ctl.lastUnitId = u.id;
      return;   // uno por bando y por intervalo
    }
  };
  return ctl;
}
