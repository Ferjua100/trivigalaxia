// =====================================================================================================================
// 2.0 «a cualquier sitio» — mecánicas de entrega de las cartas nuevas (design/update_2_0/anywhere/abilities_anywhere.md).
//   balloon_drop (Mapache Paracaidista): un globo REAL (token carrier, aéreo, atacable, no ataca) vuela hasta el punto;
//                allí el mapache cae en paracaídas (intocable) y aterriza con un pisotón. Si explotan el globo antes, cae
//                donde esté, sin pisotón y mareado.
//   seed_grow    (Coco Guerrero): el coco vuela, se planta como Brote (token rooted, de tierra, atacable, inmóvil) y, si
//                sobrevive growTime s, brota la tropa. Congelar/aturdir/burbuja PAUSAN el crecimiento.
//   portal_gate  (Portal Cuántico): edificio que abre una zona de despliegue extra para las 2 siguientes tropas propias.
// El motor (battleEngine.doDeploy) llama a startBalloon / startSeed y a dropTick; el resto va por los hooks del registro.
// Deterministas: trayectorias rectas, tiempos fijos, sin azar.
// =====================================================================================================================
import { TOWER_POS, createFieldLayout } from '../arenaLayout.js';
import { speedOf } from '../entities.js';
import { M } from '../detMath.js';
import { registerNamed } from '../namedActions.js';

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const paused = (u) => !!(u.statuses.freeze || u.statuses.stun || u.statuses.bubble || u.statuses.stasis);
const paramsOf = (def, id) => (def?.abilities || []).find((a) => a.id === id)?.params || {};
export const BALLOON_DEFAULTS = { dropTime: 0.8, landRadius: 1.5, landDamage: 100, landTowerPct: 0.3, poppedStun: 1 };
export const SEED_DEFAULTS = { flightTime: 1.2, growTime: 3 };
export const PORTAL_DEFAULTS = { radius: 1.6, charges: 2, extraDeployTime: 0.8, towerHitMult: 1 };
// 3.0: geometría del campo del motor (eng.layout, de createFieldLayout); un motor antiguo sin ella usa la clásica.
const layoutOf = (eng) => (eng?.layout?.ownDeployLine && eng.layout.isRiverBlocked ? eng.layout : createFieldLayout());
const TELE_DONE = (tg) => { if (tg) tg.duration = Math.min(tg.duration, tg.t); };

// Termina la marca de aterrizaje dentro de `after` s (o la alarga si hace falta).
function teleUntil(tg, after) { if (tg) tg.duration = tg.t + Math.max(0, after); }

// ------------------------------------------------------------------------------------------------ balloon_drop
/** Tiempo estimado de llegada (s) del Mapache: vuelo + caída + despliegue. */
// layout (3.0): geometría del campo (eng.layout); sin ella, la del campo clásico.
export function balloonArrival(def, side, x, y, carrierDef, layout = null) {
  const p = paramsOf(def, 'balloon_drop');
  const start = (layout || createFieldLayout()).ownDeployLine(side, x, y);
  const d = M.hypot(start.x - x, start.y - y);
  const sp = speedOf(carrierDef?.stats?.speed ?? 3.5) || 3.5;
  return (d < 0.05 ? 0.4 : d / sp) + num(p.dropTime, BALLOON_DEFAULTS.dropTime) + num(def.stats?.deployTime, 1);
}

/** Despliegue del Mapache: crea el globo en mi lado del río (misma x) con el mapache como carga. Devuelve el globo. */
export function startBalloon(eng, def, side, x, y, { level, buff = null, groupId = null, telegraph = null } = {}) {
  const p = paramsOf(def, 'balloon_drop');
  const start = layoutOf(eng).ownDeployLine(side, x, y);
  const near = M.hypot(start.x - x, start.y - y) < 0.05;
  const g = eng.spawnUnit(p.unit, side, start.x, start.y, { level, buff, deploy: false, abilities: [{ id: 'balloon_drop', params: p }] });
  if (!g) return null;
  g.flight = { dest: { x, y }, start: { x: start.x, y: start.y }, wait: near ? 0.4 : 0, payload: { def, level, buff, groupId }, done: false, tg: telegraph };
  g.dirX = x >= start.x ? 1 : -1;
  eng.emit('balloonLaunch', { unit: g, side, fromX: start.x, fromY: start.y, toX: x, toY: y, cardId: def.id });
  return g;
}

function releaseBalloon(g, eng, popped) {
  const f = g.flight;
  if (!f || f.done) return null;
  f.done = true;
  const { def, level, buff, groupId } = f.payload;
  const p = paramsOf(def, 'balloon_drop');
  const pos = popped ? { x: g.x, y: g.y } : { x: f.dest.x, y: f.dest.y };
  // Explotado sobre el río: cae en la orilla siguiente en la dirección del vuelo (en un campo sin río nunca pasa).
  const L = layoutOf(eng);
  if (L.isRiverBlocked(pos.x, pos.y)) pos.y = f.dest.y < g.y ? L.RIVER_TOP - 0.1 : L.RIVER_BOTTOM + 0.1;
  const u = eng.spawnUnit(def, g.side, pos.x, pos.y, { level, buff, deploy: true, deployGroupId: groupId });
  if (u) {
    u.towerDmgMult = num(def.anywhere?.towerDamageMult, 1);
    const dt = num(p.dropTime, BALLOON_DEFAULTS.dropTime);
    u.drop = { t: dt, total: dt, popped: !!popped, sprite: p.dropSprite || null };
    eng.setFlag(u, 'untargetable', 'drop', true); eng.setFlag(u, 'invulnerable', 'drop', true);
    u.targetId = null; u.attacking = false;
    if (f.tg) { f.tg.x = u.x; f.tg.y = u.y; teleUntil(f.tg, dt + (u.deployTimer || 0)); }
    eng.emit('parachute', { unit: u, x: u.x, y: u.y, popped: !!popped, duration: dt, side: g.side });
  } else TELE_DONE(f.tg);
  if (popped) eng.emit('balloonPop', { unit: g, x: g.x, y: g.y, side: g.side });
  else { eng.emit('balloonLeave', { unit: g, x: g.x, y: g.y, side: g.side }); eng.removeQuiet(g); }
  return u;
}

/** Caída en paracaídas (la llama el motor cada tick mientras u.drop existe). */
export function dropTick(u, eng, dt) {
  const d = u.drop;
  d.t -= dt;
  if (d.t > 0) return;
  delete u.drop;
  eng.setFlag(u, 'untargetable', 'drop', false); eng.setFlag(u, 'invulnerable', 'drop', false);
  const p = paramsOf(u.def, 'balloon_drop');
  if (!d.popped) {
    const r = num(p.landRadius, BALLOON_DEFAULTS.landRadius);
    const dmg = num(p.landDamage, BALLOON_DEFAULTS.landDamage) * (u.lvlMult || 1);
    eng.areaDamage(u.side, u.x, u.y, r, dmg, { towerPct: num(p.landTowerPct, BALLOON_DEFAULTS.landTowerPct), air: false, kind: 'land', source: u });
  } else u.afterDeployStun = num(p.poppedStun, BALLOON_DEFAULTS.poppedStun);
  eng.emit('parachuteLand', { unit: u, x: u.x, y: u.y, popped: !!d.popped, radius: num(p.landRadius, BALLOON_DEFAULTS.landRadius), side: u.side });
}

// ------------------------------------------------------------------------------------------------ seed_grow
export function seedArrival(def) {
  const p = paramsOf(def, 'seed_grow');
  return num(p.flightTime, SEED_DEFAULTS.flightTime) + num(p.growTime, SEED_DEFAULTS.growTime) + num(def.stats?.deployTime, 1);
}

/** Despliegue del Coco: el coco vuela desde mi rey y, al caer, se planta el brote. */
export function startSeed(eng, def, side, x, y, { level, buff = null, groupId = null, telegraph = null } = {}) {
  const p = paramsOf(def, 'seed_grow');
  const fl = num(p.flightTime, SEED_DEFAULTS.flightTime);
  const king = TOWER_POS[side].king;
  eng.emit('seedThrow', { side, cardId: def.id, fromX: king.x, fromY: king.y, x, y, travel: fl, sprite: p.seedSprite || null });
  eng.scheduleAction(fl, 'aw.seedPlant', { p, side, x, y, level, buff, telegraph, def, groupId });
}

// ------------------------------------------------------------------------------------------------ registro
export function installAnywhere(registerAbility) {
  registerAbility('balloon_drop', {
    // Solo actúa sobre el GLOBO (token carrier). En el mapache ya aterrizado no hace nada.
    onTick(unit, eng, dt) {
      const f = unit.flight;
      if (!unit.carrier || !f || f.done) return;
      unit.attacking = false; unit.targetId = null;
      if (paused(unit)) { unit.moving = false; return; }   // congelado/aturdido: quieto en el aire (sigue siendo objetivo)
      if (f.wait > 0) { f.wait -= dt; if (f.wait <= 0) releaseBalloon(unit, eng, false); return; }
      const slow = Math.max(unit.auraSlow || 0, unit.statuses.slow?.pct || 0);
      const sp = Math.max(0.1, (unit.speed || 3.5) * (unit.tickSpeedMult || 1) * (1 - Math.min(0.9, slow)));
      const dx = f.dest.x - unit.x; const dy = f.dest.y - unit.y; const d = M.hypot(dx, dy);
      const stp = sp * dt;
      if (d <= Math.max(0.1, stp)) { unit.x = f.dest.x; unit.y = f.dest.y; releaseBalloon(unit, eng, false); return; }
      unit.x += (dx / d) * stp; unit.y += (dy / d) * stp; unit.moving = true;
      if (Math.abs(dx) > 0.05) unit.dirX = dx > 0 ? 1 : -1;
      // La marca dura lo que de verdad falta (si lo frenan, se alarga).
      if (f.tg) {
        const left = (d - stp) / sp + num(paramsOf(f.payload.def, 'balloon_drop').dropTime, BALLOON_DEFAULTS.dropTime) + num(f.payload.def.stats?.deployTime, 1);
        if (f.tg.t + left > f.tg.duration) f.tg.duration = f.tg.t + left;
      }
    },
    onDeath(unit, eng) { if (unit.carrier && unit.flight && !unit.flight.done) releaseBalloon(unit, eng, true); },
  });

  registerAbility('seed_grow', {
    // Solo actúa sobre el BROTE (token rooted).
    onTick(unit, eng, dt) {
      if (!unit.rooted || !unit.payload || unit.sprouted) return;
      if (paused(unit)) return;   // «con frío no crece»
      unit.growLeft -= dt;
      if (unit.growLeft > 0) return;
      unit.sprouted = true;
      const { def, level, buff, groupId } = unit.payload;
      const c = eng.spawnUnit(def, unit.side, unit.x, unit.y, { level, buff, deploy: true, deployGroupId: groupId });
      if (c) c.towerDmgMult = num(def.anywhere?.towerDamageMult, 1);
      if (unit.tg) teleUntil(unit.tg, c?.deployTimer || 0);
      eng.emit('sprout', { unit: c, from: unit, x: unit.x, y: unit.y, side: unit.side });
      eng.removeQuiet(unit);
    },
    onDeath(unit, eng) {
      if (!unit.rooted || !unit.payload || unit.sprouted) return;
      TELE_DONE(unit.tg);
      eng.emit('seedCrack', { unit, x: unit.x, y: unit.y, side: unit.side });
    },
  });

  registerAbility('portal_gate', {
    onSpawn(unit, eng, p) {
      const ch = Math.max(1, Math.floor(num(p.charges, PORTAL_DEFAULTS.charges)));
      unit.portal = { radius: num(p.radius, PORTAL_DEFAULTS.radius), charges: ch, max: ch, extra: num(p.extraDeployTime, PORTAL_DEFAULTS.extraDeployTime) };
      // Las torres rivales le hacen solo ×towerHitMult (el portal casi siempre está a su alcance: sin esto duraba 2–4 s).
      const th = num(p.towerHitMult, PORTAL_DEFAULTS.towerHitMult);
      if (th !== 1) unit.towerHitMult = Math.max(0, Math.min(1, th));
      // Sus 8 s son un reloj (lifeLeft), no un desgaste de vida: así la vida solo baja con los golpes y la promesa
      // «durante 8 segundos» se cumple mientras no lo rompan.
      if (unit.lifetime > 0) { unit.lifeLeft = unit.lifetime; unit.lifetime = 0; }
    },
    onDeployed(unit, eng) { if (unit.portal) eng.emit('portalOpen', { unit, x: unit.x, y: unit.y, radius: unit.portal.radius, side: unit.side }); },
  });
}

/** El motor gasta una carga del portal al desplegar por él; con 0 cargas se cierra (no cuenta como derrotado). */
export function usePortal(eng, portal, units) {
  const pg = portal.portal;
  pg.charges = Math.max(0, pg.charges - 1);
  for (const u of units) {
    u.deployTimer += pg.extra; u.deployTotal = u.deployTimer; u.warped = { x: portal.x, y: portal.y, total: u.deployTimer };
  }
  eng.emit('portalWarp', { portalId: portal.id, unit: portal, units, x: portal.x, y: portal.y, side: portal.side, charges: pg.charges });
  if (pg.charges <= 0) { eng.emit('portalClose', { unit: portal, x: portal.x, y: portal.y, side: portal.side }); eng.removeQuiet(portal); }
}

export const ABILITY_IDS_ANYWHERE = ['balloon_drop', 'seed_grow', 'portal_gate'];

// Online (ARCHITECTURE §7.3): el coco cae y se planta el brote (antes una closure programada; mismo código).
registerNamed('aw.seedPlant', (eng, { p, side, x, y, level, buff, telegraph, def, groupId }) => {
  if (eng.state.ended) return;
  const s = eng.spawnUnit(p.unit, side, x, y, { level, buff, deploy: false, abilities: [{ id: 'seed_grow', params: p }] });
  if (!s) { TELE_DONE(telegraph); return; }
  s.growTotal = s.growLeft = num(p.growTime, SEED_DEFAULTS.growTime);
  s.payload = { def, level, buff, groupId };
  s.tg = telegraph;
  eng.emit('seedPlant', { unit: s, x: s.x, y: s.y, side, growTime: s.growTotal });
});
