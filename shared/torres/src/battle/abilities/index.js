// Registro de habilidades de unidades (ARCHITECTURE §6.2, CONTENT_GUIDE §3).
// Cada habilidad: { onSpawn?(unit, eng, p), onTick?(unit, eng, dt, p), onAttack?(unit, target, eng, p, hit),
//                   onDamaged?(unit, amount, eng, p, source, info) → amount, onDeath?(unit, eng, p), active?(unit, eng, p, quality) }
// `hit` = { damage } (mutable: se aplica después de los hooks). `eng` es la API del motor (battleEngine.js).
import { createRegistry } from '../../core/registry.js';
import { registerNamed } from '../namedActions.js';
import { install2_0, ABILITY_IDS_2_0 } from './abilities_2_0.js';
import { installBuildings, ABILITY_IDS_BUILDINGS, pausedBy } from './abilities_buildings.js';
import { installAnywhere, ABILITY_IDS_ANYWHERE } from './abilities_anywhere.js';
import { installOnline, ABILITY_IDS_ONLINE } from './abilities_online.js';
import { installArenasAltas, ABILITY_IDS_ARENAS_ALTAS } from './abilities_arenas_altas.js';
import { M } from '../detMath.js';

export const abilities = createRegistry('ability');
export const registerAbility = (id, impl) => abilities.register(id, impl);
export const getAbility = (id) => abilities.get(id);

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const ab = (unit, id) => (unit.ab[id] ||= {});

// ---------- Pasivas defensivas ----------
registerAbility('shield_block', {
  onDamaged(unit, amount, eng, p) {
    const s = ab(unit, 'shield_block');
    s.hits = (s.hits || 0) + 1;
    if (s.hits % Math.max(2, num(p.blockEvery, 3)) === 0) { eng.emit('block', { unit }); return 0; }
    return amount;
  },
});

registerAbility('reflect', {
  onDamaged(unit, amount, eng, p, source, info = {}) {
    const meleeOnly = p.meleeOnly !== false;
    if (source && source.alive && source.side !== unit.side && (!meleeOnly || info.melee) && !info.reflected) {
      eng.dealDamage(source, amount * num(p.pct, 0.25), unit, { reflected: true, kind: 'reflect' });
    }
    return amount;
  },
});

// ---------- Auras ----------
registerAbility('heal_aura', {
  onTick(unit, eng, dt, p) {
    const s = ab(unit, 'heal_aura');
    s.t = (s.t || 0) + dt;
    if (s.t < 1) return;
    s.t -= 1;
    const amt = num(p.healPerSec, 50);
    let any = false;
    for (const a of eng.alliesInRadius(unit.side, unit.x, unit.y, num(p.radius, 3))) {
      if (a === unit || a.hp >= a.maxHp) continue;
      eng.heal(a, amt, unit); any = true;
    }
    if (any) eng.emit('aura', { unit, kind: 'heal', radius: num(p.radius, 3) });
  },
  active(unit, eng, p, q) {
    const r = num(p.radius, 4);
    for (const a of eng.alliesInRadius(unit.side, unit.x, unit.y, r, { includeStructures: !!p.includeTowers })) {
      const amt = p.healPct != null ? a.maxHp * p.healPct : num(p.amount, 300);
      eng.heal(a, amt * q, unit);
    }
    eng.emit('spell', { x: unit.x, y: unit.y, radius: r, effect: 'heal', side: unit.side });
  },
});

registerAbility('rage_aura', {
  onTick(unit, eng, dt, p) {
    const s = ab(unit, 'rage_aura');
    const boosted = s.until && eng.state.time < s.until;
    if (p.passive === false && !boosted) return;
    const mult = boosted ? (s.q || 1) * (p.passive === false ? 1 : 1.5) : 1;
    const r = num(p.radius, 4) * (boosted ? 1.3 : 1);
    for (const a of eng.alliesInRadius(unit.side, unit.x, unit.y, r)) {
      a.auraSpeed = Math.max(a.auraSpeed, num(p.speedPct, 0.25) * mult);
      a.auraDamage = Math.max(a.auraDamage, num(p.damagePct, 0.25) * mult);
    }
  },
  active(unit, eng, p, q) {
    const s = ab(unit, 'rage_aura'); s.until = eng.state.time + num(p.duration, 6) * q; s.q = q;
    eng.emit('spell', { x: unit.x, y: unit.y, radius: num(p.radius, 4), effect: 'rage', side: unit.side });
  },
});

// slow_aura {radius, slowPct}. 2.0 edificios: `pulse` {every (8), firstAt (4), duration (2), slowPct (0.6)} opcional → cada
// `every` s (de inicio a inicio) el aura sube a pulse.slowPct durante `duration` s (Reloj de Arena «se da la vuelta»). Con
// pulse, los jefes también la notan, a la mitad (convención 2.0: jefes ×0,5). Sin pulse, igual que siempre.
registerAbility('slow_aura', {
  onTick(unit, eng, dt, p) {
    const r = num(p.radius, 2.5); const base = num(p.slowPct, 0.3);
    const q = p.pulse && typeof p.pulse === 'object' ? p.pulse : null;
    let pct = base;
    if (q) {
      const s = ab(unit, 'slow_aura');
      if (s.t == null) { s.t = num(q.firstAt, 4); s.on = 0; }
      // Congelado/aturdido: la vuelta se pausa (el aura base sigue).
      if (!pausedBy(unit)) {
        if (s.on > 0) s.on = Math.max(0, s.on - dt);
        s.t -= dt;
        if (s.t <= 0) {
          s.t += Math.max(0.5, num(q.every, 8));
          s.on = Math.max(0, num(q.duration, 2));
          eng.emit('hourglassFlip', { unit, x: unit.x, y: unit.y, radius: r, duration: s.on, slowPct: num(q.slowPct, 0.6) });
        }
      }
      unit.pulseOn = s.on > 0; unit.pulseLeft = s.on; unit.pulseDur = num(q.duration, 2);
      if (s.on > 0) pct = Math.max(base, num(q.slowPct, 0.6));
    }
    const flipped = q && unit.pulseOn;
    for (const e of eng.enemiesInRadius(unit.side, unit.x, unit.y, r, { structures: false })) {
      e.auraSlow = Math.max(e.auraSlow, pct);
      if (flipped) e.hourglassUntil = eng.state.time + 0.15;   // solo visual (icono de reloj)
    }
    if (q) for (const e of eng.enemiesInRadius(unit.side, unit.x, unit.y, r)) {
      if (e.kind === 'boss' || e.isBoss) e.auraSlow = Math.max(e.auraSlow, pct * 0.5);
    }
    unit.auraR = r;
  },
});

// shield_aura: escudo periódico a los aliados (no torres). 2.0: `shatter` {radius, damage, slowPct, duration} → el escudo estalla
// al romperse por daño (areaDamage + slow); `passive: false` / `every: 0` desactiva la parte pasiva (solo variante activa).
function giveShields(unit, eng, radius, shieldHp, shatter) {
  for (const a of eng.alliesInRadius(unit.side, unit.x, unit.y, radius)) {
    if (shieldHp > (a.shield || 0)) {
      a.shield = shieldHp;
      a.shieldShatter = shatter ? { ...shatter, lvl: unit.lvlMult || 1, source: unit } : null;
    }
  }
}
registerAbility('shield_aura', {
  onTick(unit, eng, dt, p) {
    if (p.passive === false || p.every === 0) return;
    const s = ab(unit, 'shield_aura');
    s.t = (s.t ?? num(p.every, 10) * 0.5) - dt;
    if (s.t > 0) return;
    s.t = num(p.every, 10);
    giveShields(unit, eng, num(p.radius, 3), num(p.shieldHp, 200), p.shatter || null);
    eng.emit('aura', { unit, kind: 'shield', radius: num(p.radius, 3), shatter: !!p.shatter });
  },
  active(unit, eng, p, q) {
    giveShields(unit, eng, num(p.radius, 4), num(p.shieldHp, 300) * q, p.shatter || null);
    eng.emit('spell', { x: unit.x, y: unit.y, radius: num(p.radius, 4), effect: 'shield', side: unit.side, shatter: !!p.shatter });
  },
});

// ---------- Invocación ----------
registerAbility('spawn_on_death', {
  onDeath(unit, eng, p) {
    const n = num(p.count, 1);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      eng.spawnUnit(p.unit, unit.side, unit.x + M.cos(a) * 0.5, unit.y + M.sin(a) * 0.5, { level: unit.level, deploy: false });
    }
  },
});

registerAbility('spawner', {
  onTick(unit, eng, dt, p) {
    const s = ab(unit, 'spawner');
    const every = num(p.every, 7);
    s.t = (s.t ?? every / 2) - dt;
    if (s.t > 0) return;
    s.t = every;
    const n = num(p.count, 1);
    const dir = unit.side === 0 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      eng.spawnUnit(p.unit, unit.side, unit.x + (i - (n - 1) / 2) * 0.7, unit.y + dir * (unit.radius + 0.4), { level: unit.level, deploy: false });
    }
    eng.emit('aura', { unit, kind: 'spawn', radius: 1 });
  },
});

registerAbility('summon_wave', {
  active(unit, eng, p, q) {
    const list = Array.isArray(p.units) && p.units.length ? p.units : [{ unit: p.unit || 'aprendiz_escudo', count: num(p.count, 2) }];
    // 2.0 hpCostPct: el lanzador paga vida (no es daño: no dispara onDamaged/reflect, ignora escudos; nunca baja de 1).
    if (num(p.hpCostPct, 0) > 0) { unit.hp = Math.max(1, Math.round(unit.hp - unit.maxHp * p.hpCostPct)); eng.emit('hpCost', { unit, x: unit.x, y: unit.y }); }
    const all = [];
    list.forEach((u) => { for (let i = 0; i < num(u.count, 1); i++) all.push(u.unit); });
    if (q >= 1.25 && list[0]) all.push(list[0].unit);
    const r = num(p.radius, 2);
    all.forEach((id, i) => {
      const a = (i / all.length) * Math.PI * 2;
      eng.spawnUnit(id, unit.side, unit.x + M.cos(a) * r, unit.y + M.sin(a) * r, { level: unit.level, deploy: true });
    });
    eng.emit('spell', { x: unit.x, y: unit.y, radius: r, effect: 'summon', side: unit.side });
  },
});

// ---------- Movimiento ----------
registerAbility('charge', {
  onTick(unit, eng, dt, p) {
    const s = ab(unit, 'charge');
    if (unit.statuses.stun || unit.statuses.freeze) { s.dist = 0; s.charged = false; return; }
    if (unit.moving) s.dist = (s.dist || 0) + unit.speed * unit.lastSpeedFactor * dt;
    if (!s.charged && s.dist >= num(p.distance, 3)) { s.charged = true; eng.emit('charge', { unit }); }
    if (s.charged) unit.tickSpeedMult *= num(p.speedMult, 1.5);
    unit.charging = !!s.charged;
  },
  onAttack(unit, target, eng, p, hit) {
    const s = ab(unit, 'charge');
    if (s.charged) { hit.damage *= num(p.damageMult, 2); hit.crit = true; }
    s.charged = false; s.dist = 0; unit.charging = false;
  },
});

registerAbility('dash', {
  onTick(unit, eng, dt, p) {
    const s = ab(unit, 'dash');
    s.cd = (s.cd || 0) - dt;
    if (s.cd > 0 || unit.statuses.stun || unit.statuses.freeze) return;
    const minR = num(p.minRange, 2); const maxR = num(p.maxRange, 5);
    let best = null; let bestD = Infinity;
    for (const e of eng.entities()) {
      if (!eng.canTarget(unit, e)) continue;
      const d = M.hypot(e.x - unit.x, e.y - unit.y) - e.radius;
      if (d >= minR && d <= maxR && d < bestD) { bestD = d; best = e; }
    }
    if (!best) return;
    const ang = M.atan2(unit.y - best.y, unit.x - best.x);
    const fromX = unit.x; const fromY = unit.y;
    unit.x = best.x + M.cos(ang) * (best.radius + unit.radius + 0.1);
    unit.y = best.y + M.sin(ang) * (best.radius + unit.radius + 0.1);
    unit.px = unit.x; unit.py = unit.y;
    unit.targetId = best.id; unit.attackCd = 0.05;
    s.bonus = true; s.cd = num(p.cooldown, 5);
    eng.emit('dash', { unit, fromX, fromY, toX: unit.x, toY: unit.y });
  },
  onAttack(unit, target, eng, p, hit) {
    const s = ab(unit, 'dash');
    if (s.bonus) { hit.damage *= num(p.damageMult, 1.5); hit.crit = true; s.bonus = false; }
  },
});

// ---------- Efectos al golpear ----------
registerAbility('chain_lightning', {
  onAttack(unit, target, eng, p, hit) {
    chain(unit, target, eng, num(p.chains, 2), num(p.range, 3), hit.damage * num(p.damagePct, 0.6), 0);
  },
  active(unit, eng, p, q) {
    let first = null; let bd = Infinity;
    for (const e of eng.entities()) {
      if (e.side === unit.side || !e.alive || e.untargetable) continue;
      const d = M.hypot(e.x - unit.x, e.y - unit.y);
      if (d < bd && d <= (unit.sightRange || 6) + 3) { bd = d; first = e; }
    }
    if (!first) return false;
    eng.emit('beam', { kind: 'lightning', fromX: unit.x, fromY: unit.y, toX: first.x, toY: first.y });
    const dmg = num(p.damage, 300) * q;
    eng.dealDamage(first, eng.isStructure(first) ? dmg * 0.5 : dmg, unit, { kind: 'ability' });
    if (p.stunDuration) eng.applyStatus(first, 'stun', p.stunDuration);
    chain(unit, first, eng, num(p.chains, 4), num(p.range, 4), dmg, num(p.stunDuration, 0));
    return true;
  },
});
function chain(unit, from, eng, chains, range, dmg, stun) {
  const hitSet = new Set([from.id]);
  let cur = from;
  for (let i = 0; i < chains; i++) {
    let next = null; let bd = Infinity;
    for (const e of eng.entities()) {
      if (e.side === unit.side || !e.alive || hitSet.has(e.id) || e.untargetable) continue;
      const d = M.hypot(e.x - cur.x, e.y - cur.y);
      if (d <= range && d < bd) { bd = d; next = e; }
    }
    if (!next) break;
    hitSet.add(next.id);
    eng.emit('beam', { kind: 'lightning', fromX: cur.x, fromY: cur.y, toX: next.x, toY: next.y });
    eng.dealDamage(next, eng.isStructure(next) ? dmg * 0.5 : dmg, unit, { kind: 'chain' });
    if (stun) eng.applyStatus(next, 'stun', stun);
    cur = next;
  }
}

registerAbility('freeze_hit', {
  onAttack(unit, target, eng, p) {
    const s = ab(unit, 'freeze_hit');
    s.n = (s.n || 0) + 1;
    if (s.n % Math.max(1, num(p.every, 3)) === 0) eng.applyStatus(target, 'freeze', num(p.duration, 1));
  },
  active(unit, eng, p, q) {
    const r = num(p.radius, 3.5);
    for (const e of eng.enemiesInRadius(unit.side, unit.x, unit.y, r)) {
      if (p.damage) eng.dealDamage(e, eng.isStructure(e) ? p.damage * q * 0.4 : p.damage * q, unit, { kind: 'ability' });
      eng.applyStatus(e, 'freeze', num(p.duration, 2.5) * q);
    }
    eng.emit('spell', { x: unit.x, y: unit.y, radius: r, effect: 'freeze', side: unit.side });
  },
});

// ---------- Tropas de torre (content/tower_troops.json) ----------
// slow_hit: cada golpe ralentiza al objetivo `pct` durante `duration` s (Centinela Helado).
registerAbility('slow_hit', {
  onAttack(unit, target, eng, p) {
    if (!target?.alive) return;
    eng.applyStatus(target, 'slow', num(p.duration, 1.5), { pct: num(p.pct, 0.35) });
    eng.emit('slowHit', { unit, target });
  },
});

// cake_boost: cada `every` s (la primera a `firstAt`) hornea una tarta para la tropa aliada con MÁS VIDA dentro de `radius`:
// la cura `healPct` de su vida máxima y le da +`damagePct` de daño y +`speedPct` de velocidad durante `duration` s
// (Chef de las Tablas). Si no hay nadie cerca, la tarta espera lista hasta que llegue alguien.
registerAbility('cake_boost', {
  onTick(unit, eng, dt, p) {
    const s = ab(unit, 'cake_boost');
    s.t = (s.t ?? num(p.firstAt, num(p.every, 20) * 0.5)) - dt;
    unit.cakeReady = s.t <= 0;
    if (s.t > 0) return;
    let best = null;
    for (const a of eng.alliesInRadius(unit.side, unit.x, unit.y, num(p.radius, 9))) {
      if (a === unit || a.deployTimer > 0 || a.kind === 'boss' || a.isClone) continue;
      if (!best || a.hp > best.hp || (a.hp === best.hp && a.id < best.id)) best = a;
    }
    if (!best) return;
    s.t = num(p.every, 20);
    unit.cakeReady = false;
    unit.attackAnim = 1;
    eng.heal(best, best.maxHp * num(p.healPct, 0.35), unit);
    best.boost = { until: eng.state.time + num(p.duration, 8), damagePct: num(p.damagePct, 0.3), speedPct: num(p.speedPct, 0.2), kind: 'cake' };
    eng.emit('towerCake', { tower: unit, target: best, fromX: unit.x, fromY: unit.y, x: best.x, y: best.y });
  },
});

registerAbility('stun_hit', {
  onAttack(unit, target, eng, p) {
    const s = ab(unit, 'stun_hit');
    s.n = (s.n || 0) + 1;
    if (s.n % Math.max(1, num(p.every, 3)) === 0) eng.applyStatus(target, 'stun', num(p.duration, 0.8));
  },
});

registerAbility('burn', {
  onAttack(unit, target, eng, p) { eng.applyStatus(target, 'burn', num(p.duration, 3), { dps: num(p.dps, 20), source: unit }); },
});

registerAbility('knockback', {
  onAttack(unit, target, eng, p) {
    const s = ab(unit, 'knockback');
    s.n = (s.n || 0) + 1;
    if (s.n % Math.max(1, num(p.every, 3)) === 0) eng.knockback(target, unit.x, unit.y, num(p.distance, 1.5));
  },
  active(unit, eng, p, q) {
    const r = num(p.radius, 3);
    for (const e of eng.enemiesInRadius(unit.side, unit.x, unit.y, r)) {
      if (p.damage) eng.dealDamage(e, p.damage * q, unit, { kind: 'ability' });
      eng.knockback(e, unit.x, unit.y, num(p.distance, 2) * q);
    }
    eng.emit('spell', { x: unit.x, y: unit.y, radius: r, effect: 'knockback', side: unit.side });
  },
});

registerAbility('lifesteal', {
  onAttack(unit, target, eng, p, hit) { eng.heal(unit, hit.damage * num(p.pct, 0.3), unit, { silent: true }); },
});

registerAbility('multi_target', {
  onAttack(unit, target, eng, p, hit) {
    if (hit.secondary) return;
    const extra = Math.max(0, num(p.targets, 3) - 1);
    let n = 0;
    for (const e of eng.entities()) {
      if (n >= extra) break;
      if (e === target || !eng.canTarget(unit, e)) continue;
      if (M.hypot(e.x - unit.x, e.y - unit.y) - e.radius - unit.radius > unit.range + 0.5) continue;
      n++;
      eng.emit('beam', { kind: unit.projectile || 'magic', fromX: unit.x, fromY: unit.y, toX: e.x, toY: e.y });
      // secondaryMult (opcional, 0..1): los objetivos extra reciben menos daño (p. ej. el Duende Doble).
      eng.dealDamage(e, hit.damage * Math.max(0, Math.min(1, num(p.secondaryMult, 1))), unit, { kind: 'multi' });
    }
  },
});

registerAbility('inferno_ramp', {
  onTick(unit, eng, dt, p) {
    const s = ab(unit, 'inferno_ramp');
    if (unit.statuses.stun || unit.statuses.freeze || unit.targetId !== s.target) { s.target = unit.targetId; s.t = 0; }
    else if (unit.attacking) s.t = (s.t || 0) + dt;
    unit.rampLevel = Math.min(1, (s.t || 0) * num(p.rampPerSec, 0.3) / Math.max(0.01, num(p.maxMult, 3) - 1));
  },
  onAttack(unit, target, eng, p, hit) {
    const s = ab(unit, 'inferno_ramp');
    hit.damage *= Math.min(num(p.maxMult, 3), 1 + (s.t || 0) * num(p.rampPerSec, 0.3));
  },
});

// ---------- Al morir ----------
registerAbility('death_damage', {
  onDeath(unit, eng, p) {
    eng.areaDamage(unit.side, unit.x, unit.y, num(p.radius, 2), num(p.damage, 150), { towerPct: 0.5, source: unit, visual: 'explosion' });
  },
});

registerAbility('splash_on_death', {
  onDeath(unit, eng, p) {
    const r = num(p.radius, 2);
    if (num(p.damage, 0) > 0) eng.areaDamage(unit.side, unit.x, unit.y, r, p.damage, { towerPct: 0.5, source: unit, visual: p.effect || 'explosion' });
    if (p.effect) {
      const dur = num(p.duration, 3);
      eng.addZone({ x: unit.x, y: unit.y, radius: r, side: unit.side, duration: dur, effect: p.effect,
        zt: { name: 'ab.statusZone', args: { p, unit } } });
    }
  },
});

// ---------- Activas puras ----------
// meteor (activa). 2.0 edificios: `passive: true` en abilities[] (Templo de las Estrellas) → cada `every` s (la primera a
// `firstAt`) una estrella cae con aviso de `delay` s sobre el grupo de TROPAS enemigas más numeroso a ≤ `range` casillas
// (sin invisibles, bajo tierra ni intocables). No daña torres ni edificios con towerDamagePct 0. Sin grupo: espera (reintenta
// cada 0,5 s sin perder el turno). Su daño plano escala con el nivel. La activa no cambia.
function starTarget(unit, eng, p) {
  const range = num(p.range, 9); const r = num(p.radius, 2);
  const cands = eng.entities().filter((e) => e.alive && e.side !== unit.side && !eng.isStructure(e) && !e.untargetable && !e.cloaked && !e.burrowed
    && e.deployTimer <= 0 && M.hypot(e.x - unit.x, e.y - unit.y) <= range);
  let best = null; let bestScore = 0;
  for (const c of cands) {
    let score = 0; let n = 0; let sx = 0; let sy = 0;
    for (const o of cands) if (M.hypot(o.x - c.x, o.y - c.y) <= r) { n++; score += (o.maxHp || 100) / 300 + 1; sx += o.x; sy += o.y; }
    if (score > bestScore) { bestScore = score; best = { x: sx / n, y: sy / n, count: n }; }
  }
  return best;
}
registerAbility('meteor', {
  onTick(unit, eng, dt, p) {
    if (p.passive !== true) return;
    const s = ab(unit, 'meteor_passive');
    if (s.t == null) { s.t = num(p.firstAt, 4); unit.starEvery = Math.max(0.5, s.t); }
    if (pausedBy(unit)) return;
    s.t -= dt;
    unit.starIn = Math.max(0, s.t);
    if (s.t > 0) return;
    const c = starTarget(unit, eng, p);
    if (!c || c.count < Math.max(1, num(p.minTargets, 1))) { s.t = 0.5; return; }
    s.t = Math.max(0.5, num(p.every, 8));
    unit.starEvery = s.t;
    const r = num(p.radius, 2); const delay = Math.max(0, num(p.delay, 1));
    const dmg = num(p.damage, 230) * (unit.lvlMult || 1);
    const tp = num(p.towerDamagePct, 0);
    unit.aimX = c.x; unit.aimY = c.y; unit.attackAnim = 1;
    eng.telegraph({ x: c.x, y: c.y, radius: r, duration: delay, kind: 'starFall', side: unit.side, quiet: true });
    eng.emit('starAim', { unit, x: c.x, y: c.y, radius: r, delay });
    eng.scheduleAction(delay, 'ab.starFall', { unit, c, r, dmg, tp });
  },
  active(unit, eng, p, q) {
    const r = num(p.radius, 3);
    const c = eng.bestClusterFor(unit.side, { radius: r, origin: unit, within: (unit.sightRange || 6) + 4 })
      || eng.nearestEnemyStructure(unit);
    if (!c) return false;
    const delay = num(p.delay, 1);
    // waves/interval/scatterRadius (1.1.0, Dragón de las Constelaciones): el 1.º cae en el grupo y los siguientes
    // waves-1, cada `interval` s, en puntos aleatorios (rng del motor) dentro de scatterRadius. Sin ellos: como siempre.
    const waves = Math.max(1, Math.floor(num(p.waves, 1)));
    const pts = [{ x: c.x, y: c.y, at: delay }];
    for (let i = 1; i < waves; i++) {
      const a = eng.rng.next() * Math.PI * 2; const rr = num(p.scatterRadius, 2) * Math.sqrt(eng.rng.next());
      pts.push({ x: Math.max(0, Math.min(18, c.x + M.cos(a) * rr)), y: Math.max(0, Math.min(32, c.y + M.sin(a) * rr)), at: delay + i * num(p.interval, 0.4) });
    }
    for (const pt of pts) {
      eng.telegraph({ x: pt.x, y: pt.y, radius: r, duration: pt.at, kind: 'meteor', side: unit.side });
      eng.scheduleAction(pt.at, 'ab.meteorImpact', { unit, pt, r, p, q });
    }
    return true;
  },
});

registerAbility('mass_heal', {
  active(unit, eng, p, q) {
    const r = num(p.radius, 5);
    for (const a of eng.alliesInRadius(unit.side, unit.x, unit.y, r, { includeStructures: !!p.includeTowers })) {
      eng.heal(a, a.maxHp * num(p.healPct, 0.3) * q, unit);
    }
    eng.emit('spell', { x: unit.x, y: unit.y, radius: r, effect: 'heal', side: unit.side });
  },
});

registerAbility('time_warp', {
  active(unit, eng, p, q) {
    const r = num(p.radius, 5);
    // freeze (2.0, opcional): «reloj detenido» — los enemigos se quedan quietos un momento y después siguen ralentizados.
    const fz = num(p.freeze, 0) * q;
    for (const e of eng.enemiesInRadius(unit.side, unit.x, unit.y, r)) {
      if (fz > 0) eng.applyStatus(e, 'freeze', fz);
      eng.applyStatus(e, 'slow', (num(p.duration, 4) + fz) * q, { pct: num(p.slowPct, 0.6) });
    }
    eng.emit('spell', { x: unit.x, y: unit.y, radius: r, effect: 'time', side: unit.side });
  },
});

// =====================================================================================================================
// 1.1.0 «El Festival de los Reinos» — mecánicas nuevas (design/expansion_1_0/README.md §9.2, semántica exacta).
// Deterministas: solo usan el tiempo del motor y eng.rng.
// =====================================================================================================================
const RARITY_RANK = { common: 0, special: 1, epic: 2, legendary: 3, mythic: 4 };
const rank = (r) => RARITY_RANK[r] ?? 0;

// taunt {radius (5), affectsBuildingTargeters (false)}: las tropas enemigas cercanas que puedan atacarlo van a por él
// (la elección se hace en battleEngine → behave/tauntTargetFor). Aquí solo se marca la unidad.
registerAbility('taunt', {
  onSpawn(unit, eng, p) { unit.taunt = { radius: num(p.radius, 5), affectsBuildingTargeters: !!p.affectsBuildingTargeters }; },
});

// battle_cry {radius (4), damagePct, speedPct, duration (6), shieldHp (0), includeSelf (true)}: al terminar el despliegue,
// los aliados (no estructuras) en el radio reciben boost {until, damagePct, speedPct, kind:'cry'} (no acumulable: se queda
// el mayor) y un escudo max(shield, shieldHp).
registerAbility('battle_cry', {
  onDeployed(unit, eng, p) {
    const s = ab(unit, 'battle_cry');
    if (s.done) return;
    s.done = true;
    const r = num(p.radius, 4); const now = eng.state.time; const until = now + num(p.duration, 6);
    const dmg = num(p.damagePct, 0); const spd = num(p.speedPct, 0); const sh = num(p.shieldHp, 0);
    const buffed = [];
    for (const a of eng.alliesInRadius(unit.side, unit.x, unit.y, r)) {
      if (a === unit && p.includeSelf === false) continue;
      if (dmg + spd > 0) {
        const cur = a.boost && a.boost.until > now ? a.boost : null;
        const curV = cur ? (cur.damagePct || 0) + (cur.speedPct || 0) : -1;
        if (!cur || curV < dmg + spd || (curV === dmg + spd && cur.until < until)) a.boost = { until, damagePct: dmg, speedPct: spd, kind: 'cry' };
      }
      if (sh > 0) a.shield = Math.max(a.shield || 0, sh);
      buffed.push(a);
    }
    eng.emit('aura', { unit, kind: 'cry', radius: r, count: buffed.length, shield: sh > 0 });
  },
});

// hidden_trap {triggerRadius (1.2), armTime (1), radius (2), towerPct (0), effect, effectDuration, effectDps (15), zone{duration,dps,slowPct}}
// Edificio que no ataca. Tras armTime se vuelve untargetable (40 % de opacidad para su dueño, invisible para el rival).
// Cuando una tropa TERRESTRE enemiga entra en triggerRadius: daño en área (radius, su daño) + estado + zona, y desaparece sin onDeath.
registerAbility('hidden_trap', {
  onSpawn(unit) { unit.trap = true; unit.hitSpeed = 0; },
  onTick(unit, eng, dt, p) {
    const s = ab(unit, 'hidden_trap');
    s.t = (s.t || 0) + dt;
    if (!unit.trapArmed) {
      if (s.t < num(p.armTime, 1)) return;
      unit.trapArmed = true; unit.untargetable = true; unit.targetId = null;
      eng.emit('trapArmed', { unit });
    }
    const tr = num(p.triggerRadius, 1.2);
    let victim = null;
    for (const e of eng.entities()) {
      if (!e.alive || e.side === unit.side || e.kind !== 'unit' || e.air || e.untargetable || e.deployTimer > 0) continue;
      if (M.hypot(e.x - unit.x, e.y - unit.y) <= tr + (e.radius || 0) * 0.5) { victim = e; break; }
    }
    if (!victim) return;
    const r = num(p.radius, 2);
    const air = (unit.targets || []).includes('air');
    eng.areaDamage(unit.side, unit.x, unit.y, r, unit.damage, { towerPct: num(p.towerPct, 0), source: unit, kind: 'trap', air,
      effect: p.effect, duration: num(p.effectDuration, 3), dps: num(p.effectDps, 15), healCut: p.healCut, visual: 'spores' });
    if (p.zone) eng.addEffectZone({ x: unit.x, y: unit.y, radius: r, side: unit.side, duration: num(p.zone.duration, 3), dps: num(p.zone.dps, 0),
      slowPct: num(p.zone.slowPct, 0), status: p.zone.status, effect: p.effect || 'poison', air, towerPct: num(p.towerPct, 0), source: unit });
    eng.emit('trap', { unit, x: unit.x, y: unit.y, radius: r, victim, anim: unit.def?.anim?.trigger || null });
    eng.removeQuiet(unit);
  },
});

// transform {trigger: "lowHp"|"firstAttack", threshold (0.5), into, hpPct (número | "keepRatio")}
function doTransform(unit, eng, p) {
  const s = ab(unit, 'transform');
  if (s.done || !unit.alive || unit.removed || !p.into) return;
  s.done = true;
  eng.transformUnit(unit, p.into, p.hpPct ?? 'keepRatio');
}
registerAbility('transform', {
  onTick(unit, eng, dt, p) {
    if ((p.trigger || 'lowHp') !== 'lowHp') return;
    if (unit.hp > 0 && unit.hp / unit.maxHp <= num(p.threshold, 0.5)) doTransform(unit, eng, p);
  },
  onAfterAttack(unit, target, eng, p) { if (p.trigger === 'firstAttack') doTransform(unit, eng, p); },
});

// kamikaze {radius (1.8), towerPct (0.5), effect?, effectDuration?}: en vez del golpe normal, explota (daño en área con su
// daño) y desaparece (sin death_damage extra; es «gasto»: no cuenta como baja del rival).
registerAbility('kamikaze', {
  onAttack(unit, target, eng, p, hit) {
    hit.cancel = true;
    if (!unit.alive) return;
    const r = num(p.radius, 1.8);
    eng.areaDamage(unit.side, unit.x, unit.y, r, hit.damage, { towerPct: num(p.towerPct, 0.5), source: unit, kind: 'explosion', crit: hit.crit,
      effect: p.effect, duration: num(p.effectDuration, 2), visual: 'explosion' });
    eng.emit('kamikaze', { unit, x: unit.x, y: unit.y, radius: r });
    unit.alive = false; unit.hp = 0; unit.noDeathHooks = true; unit.killedBy = null; unit.spent = true;
  },
});

// frost_armor {slowPct (0.35), duration (2), meleeOnly (true)}: quien le pega cuerpo a cuerpo queda ralentizado. No cambia el daño.
registerAbility('frost_armor', {
  onDamaged(unit, amount, eng, p, source, info = {}) {
    if (source && source.alive && source.side !== unit.side && source.statuses && (p.meleeOnly === false || info.melee)) {
      eng.applyStatus(source, 'slow', num(p.duration, 2), { pct: num(p.slowPct, 0.35) });
      eng.emit('frostArmor', { unit, target: source });
    }
    return amount;
  },
});

// blink {cooldown (6), distance (3.5), minTargetDist (4)}: cada `cooldown` s, si su objetivo (o la siguiente estructura del
// camino) está a más de minTargetDist, se teletransporta `distance` casillas siguiendo su ruta (puede cruzar el río por la
// ruta, nunca aterriza dentro: se ajusta al puente más cercano). No funciona aturdida/congelada.
function nextStructureOnPath(unit, eng) {
  let best = null; let bd = Infinity;
  for (const e of eng.entities()) {
    if (!eng.isStructure(e) || !eng.canTarget(unit, e)) continue;
    const d = eng.layout.pathDist(unit, e, unit.air) - (e.radius || 0);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}
registerAbility('blink', {
  onTick(unit, eng, dt, p) {
    const s = ab(unit, 'blink');
    s.cd = (s.cd ?? num(p.cooldown, 6)) - dt;
    if (s.cd > 0) return;
    const st = unit.statuses;
    if (st.stun || st.freeze || st.polymorph || unit.attacking) return;
    let goal = unit.targetId != null ? eng.get(unit.targetId) : null;
    if (!goal || !goal.alive) goal = nextStructureOnPath(unit, eng);
    if (!goal) return;
    const L = eng.layout;
    const far = L.pathDist(unit, goal, unit.air) - (goal.radius || 0) - (unit.radius || 0);
    if (far <= num(p.minTargetDist, 4)) return;
    let x = unit.x; let y = unit.y; let left = num(p.distance, 3.5);
    for (let i = 0; i < 80 && left > 1e-3; i++) {
      const wp = L.nextWaypoint({ x, y }, goal, unit.air);
      const dx = wp.x - x; const dy = wp.y - y; const len = M.hypot(dx, dy);
      if (len < 1e-3) break;
      const stp = Math.min(0.25, left, len);
      x += (dx / len) * stp; y += (dy / len) * stp; left -= stp;
      if (M.hypot(goal.x - x, goal.y - y) - (goal.radius || 0) - (unit.radius || 0) <= (unit.range || 1) * 0.9) break;
    }
    if (!unit.air && L.isRiverBlocked(x, y)) x = L.nearestBridge(x);
    const fromX = unit.x; const fromY = unit.y;
    const pos = L.clampToField({ x, y }, unit.radius || 0.3);
    unit.x = unit.px = pos.x; unit.y = unit.py = pos.y;
    s.cd = num(p.cooldown, 6);
    eng.emit('teleport', { unit, fromX, fromY, toX: unit.x, toY: unit.y });
  },
});

// poison_hit {dps (35), duration (4), healCut (0.5)}: cada golpe envenena (estado `poison`, ver battleEngine.applyStatus).
registerAbility('poison_hit', {
  onAttack(unit, target, eng, p) {
    if (!target?.alive) return;
    eng.applyStatus(target, 'poison', num(p.duration, 4), { dps: num(p.dps, 35), healCut: num(p.healCut, 0.5), source: unit });
  },
});

// pierce {width (0.6), extraLength (2), maxTargets (6)}: el disparo atraviesa: además del objetivo, daña (mismo daño) a los
// enemigos cuya distancia al segmento atacante→objetivo prolongado extraLength sea ≤ width (estructuras incluidas).
registerAbility('pierce', {
  onAttack(unit, target, eng, p, hit) {
    if (hit.secondary) return;
    const ox = unit.x; const oy = unit.y;
    const tx = target?.alive ? target.x : (hit.proj?.tx ?? target.x); const ty = target?.alive ? target.y : (hit.proj?.ty ?? target.y);
    let dx = tx - ox; let dy = ty - oy; const d0 = M.hypot(dx, dy) || 1;
    dx /= d0; dy /= d0;
    const L = d0 + num(p.extraLength, 2); const w = num(p.width, 0.6);
    const tg = unit.targets || ['ground'];
    const airOk = tg.includes('air'); const groundOk = tg.includes('ground') || tg.includes('buildings');
    const cands = [];
    for (const e of eng.entities()) {
      if (e === target || !e.alive || e.side === unit.side || e.untargetable) continue;
      if (e.air ? !airOk : !groundOk) continue;
      const along = (e.x - ox) * dx + (e.y - oy) * dy;
      if (along < 0 || along > L) continue;
      const perp = Math.abs((e.x - ox) * dy - (e.y - oy) * dx);
      if (perp <= w) cands.push([along, e]);
    }
    cands.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id);
    const extra = cands.slice(0, Math.max(0, num(p.maxTargets, 6) - 1));
    // 2.0 falloff: el i-ésimo atravesado (0 = primero tras el objetivo) recibe max(0,4, 1 − falloff·(i+1)) del daño.
    const fo = num(p.falloff, 0);
    extra.forEach(([, e], i) => eng.dealDamage(e, hit.damage * (fo > 0 ? Math.max(0.4, 1 - fo * (i + 1)) : 1), unit, { kind: 'pierce', crit: hit.crit }));
    eng.emit('pierce', { unit, fromX: ox, fromY: oy, toX: ox + dx * L, toY: oy + dy * L, hits: extra.length });
  },
});

// resurrect (activa) {count (2), hpPct (0.6), radius (8), window (12), maxRarity ("epic")}: revive las `count` tropas de carta
// propias caídas más recientes (time ≥ ahora − window, a ≤ radius de la unidad, rareza ≤ maxRarity) con hp = maxHp·hpPct·calidad.
function doResurrect(unit, eng, p, q, passive) {
  const cards = eng.state.fallen?.[unit.side] || [];
  const toks = passive ? (eng.state.fallenTokens?.[unit.side] || []) : [];
  const list = [...cards, ...toks];
  const now = eng.state.time; const r = num(p.radius, passive ? 5 : 8); const maxR = rank(p.maxRarity || (passive ? 'special' : 'epic'));
  const cands = list.filter((f) => f.time >= now - num(p.window, passive ? 10 : 12) && M.hypot(f.x - unit.x, f.y - unit.y) <= r && rank(f.rarity) <= maxR
    && !f.clone && !f.egg && (passive || !f.token))
    .sort((a, b) => b.time - a.time || (a.id ?? 0) - (b.id ?? 0)).slice(0, Math.max(1, num(p.count, passive ? 1 : 2)));
  if (!cands.length) return false;
  for (const f of cands) {
    const src = f.token ? toks : cards;
    src.splice(src.indexOf(f), 1);
    const u = eng.spawnUnit(f.defId, unit.side, f.x, f.y, { level: f.level, deploy: false });
    if (!u) continue;
    u.hp = Math.max(1, Math.min(u.maxHp, Math.round(u.maxHp * num(p.hpPct, passive ? 0.45 : 0.6) * q)));
    u.revived = true;
    eng.emit('revive', { unit: u, by: unit, x: u.x, y: u.y, fromX: unit.x, fromY: unit.y });
  }
  eng.emit('spell', { x: unit.x, y: unit.y, radius: Math.min(r, 3), effect: 'revive', side: unit.side });
  return true;
}
registerAbility('resurrect', {
  // 2.0 modo pasivo (farolillo_almas): temporizador `every`; si no hay caídos válidos espera (no se pierde). Pausado si aturdido.
  onTick(unit, eng, dt, p) {
    if (!p.passive) return;
    if (unit.statuses.freeze || unit.statuses.stun || unit.statuses.bubble || unit.statuses.stasis) return;
    const s = ab(unit, 'resurrect');
    s.t = Math.max(0, (s.t ?? num(p.every, 8)) - dt);
    if (s.t > 0) return;
    if (doResurrect(unit, eng, p, 1, true)) s.t = num(p.every, 8);
  },
  active(unit, eng, p, q) { return doResurrect(unit, eng, p, q, false); },
});

// cloak {hiddenAfter (1.5), revealFor (1.5)}: `unit.cloaked` = lleva ≥ hiddenAfter s sin atacar; atacar la revela revealFor s.
// Nadie la apunta mientras está escondida, pero el daño en área y los hechizos sí le afectan.
registerAbility('cloak', {
  onTick(unit, eng, dt, p) {
    const s = ab(unit, 'cloak');
    s.since = (s.since || 0) + dt; s.reveal = Math.max(0, (s.reveal || 0) - dt);
    const was = !!unit.cloaked;
    unit.cloaked = s.since >= num(p.hiddenAfter, 1.5) && s.reveal <= 0;
    if (was !== unit.cloaked) eng.emit('cloak', { unit, cloaked: unit.cloaked });
  },
  onAttack(unit, target, eng, p) {
    const s = ab(unit, 'cloak');
    s.since = 0; s.reveal = num(p.revealFor, 1.5);
    if (unit.cloaked) { unit.cloaked = false; eng.emit('cloak', { unit, cloaked: false }); }
  },
});

// mirror_image {count (2), hpPct (0.3), damagePct (0.5), lifetime (10), onSpawn}: crea clones de la propia definición
// (isClone, sin mirror_image ni activa, sin onDeath) a ±1 casilla en lateral. Pasiva al desplegar (onSpawn) y activa.
function mirrorImages(unit, eng, p, q = 1) {
  const n = Math.max(1, Math.floor(num(p.count, 2)));
  const clones = [];
  for (let i = 0; i < n; i++) {
    const off = (i % 2 === 0 ? -1 : 1) * (1 + Math.floor(i / 2));
    const c = eng.spawnUnit(unit.def, unit.side, unit.x + off, unit.y, { level: unit.level, deploy: false,
      clone: { hpPct: num(p.hpPct, 0.3), damagePct: num(p.damagePct, 0.5), lifetime: num(p.lifetime, 10) * q } });
    if (c) { c.targetId = unit.targetId; c.cloneOf = unit.id; clones.push(c); }
  }
  eng.emit('mirror', { unit, clones, x: unit.x, y: unit.y });
  return clones.length > 0;
}
registerAbility('mirror_image', {
  onDeployed(unit, eng, p) {
    if (!p.onSpawn || unit.isClone) return;
    const s = ab(unit, 'mirror_image');
    if (s.done) return;
    s.done = true;
    mirrorImages(unit, eng, p, 1);
  },
  active(unit, eng, p, q) { return mirrorImages(unit, eng, p, q); },
});

// air_hunter {airDamageMult (2.5), preferAir (true)}: prefiere voladores (targeting.findTarget) y les hace daño ×airDamageMult.
registerAbility('air_hunter', {
  onSpawn(unit, eng, p) { unit.preferAir = p.preferAir !== false; },
  onAttack(unit, target, eng, p, hit) { if (target?.air) { hit.damage *= num(p.airDamageMult, 2.5); hit.airHunt = true; } },
});

// 2.0: mecánicas nuevas (abilities_2_0.js).
install2_0(registerAbility);
// 2.0 edificios: popup_hide, lob_shot, energy_pump (abilities_buildings.js).
installBuildings(registerAbility);
// 2.0 «a cualquier sitio»: balloon_drop, seed_grow, portal_gate (abilities_anywhere.js).
installAnywhere(registerAbility);
// 3.3 cartas exclusivas del Camino Online: echo_hit, crown_fury (abilities_online.js).
installOnline(registerAbility);
// 3.8 cartas nuevas de las arenas 9–20: color_shift, guard_aura, combo_strike, dice_roll (abilities_arenas_altas.js).
installArenasAltas(registerAbility);

// Ejecuta un hook de todas las habilidades pasivas de una unidad.
export function runHook(hook, unit, eng, ...args) {
  for (const a of unit.abilities || []) {
    const impl = abilities.get(a.id);
    const fn = impl?.[hook];
    if (!fn) continue;
    try {
      if (hook === 'onTick') fn(unit, eng, args[0], a.params || {});
      else if (hook === 'onAttack') fn(unit, args[0], eng, a.params || {}, args[1]);
      else if (hook === 'onDeath' || hook === 'onSpawn' || hook === 'onDeployed') fn(unit, eng, a.params || {});
      else if (hook === 'onAfterAttack') fn(unit, args[0], eng, a.params || {}, args[1]);
      else if (hook === 'onAnyDeath') fn(unit, args[0], eng, a.params || {});
      else if (hook === 'onSurface') fn(unit, eng, a.params || {}, args[0]);
      else if (hook === 'onReveal') fn(unit, eng, a.params || {}, args[0]);
    } catch (e) { if (typeof console !== 'undefined') console.warn(`[ability ${a.id}]`, e); }
  }
}
// ¿Alguna habilidad de la unidad implementa este hook? (cacheado por unidad).
export function hasHook(unit, hook) {
  const c = (unit._hooks ||= {});
  if (c[hook] === undefined) c[hook] = (unit.abilities || []).some((a) => !!abilities.get(a.id)?.[hook]);
  return c[hook];
}
// onDamaged encadena el daño a través de todas las habilidades.
export function runDamaged(unit, amount, eng, source, info) {
  for (const a of unit.abilities || []) {
    const fn = abilities.get(a.id)?.onDamaged;
    if (fn) amount = fn(unit, amount, eng, a.params || {}, source, info);
    if (amount <= 0) return 0;
  }
  return amount;
}
// Lanza la variante activa. Devuelve false si no hizo nada.
/**
 * ¿Tiene ahora el poder activo de esta unidad algo sobre lo que actuar? → true/false, o null si la habilidad no lo sabe decir
 * (entonces la IA usa su regla general). Puro: no cambia el estado (la IA lo consulta sin gastar el poder).
 */
export function activeCanUse(unit, eng, quality = 1) {
  const d = unit?.active?.def; if (!d) return false;
  const impl = abilities.get(d.id);
  if (!impl?.canUse) return null;
  try { return !!impl.canUse(unit, eng, d.params || {}, quality); } catch { return null; }
}
export function runActive(unit, eng, abilityDef, quality) {
  const impl = abilities.get(abilityDef.id);
  if (!impl?.active) return false;
  const r = impl.active(unit, eng, abilityDef.params || {}, quality);
  return r !== false;
}
export const ABILITY_IDS = ['shield_block', 'heal_aura', 'spawn_on_death', 'spawner', 'charge', 'chain_lightning', 'freeze_hit', 'burn', 'splash_on_death', 'rage_aura', 'slow_aura', 'shield_aura', 'death_damage', 'multi_target', 'dash', 'lifesteal', 'summon_wave', 'reflect', 'meteor', 'mass_heal', 'time_warp', 'stun_hit', 'knockback', 'inferno_ramp', 'slow_hit', 'cake_boost',
  // 1.1.0 «El Festival de los Reinos» (design/expansion_1_0/README.md §9.2)
  'taunt', 'battle_cry', 'hidden_trap', 'transform', 'kamikaze', 'frost_armor', 'blink', 'poison_hit', 'pierce', 'resurrect', 'cloak', 'mirror_image', 'air_hunter',
  // 2.0 «El camino hacia las 10.000 copas» (design/update_2_0/abilities_new.md)
  ...ABILITY_IDS_2_0,
  // 2.0 edificios (design/update_2_0/buildings/abilities_buildings.md)
  ...ABILITY_IDS_BUILDINGS,
  // 2.0 «a cualquier sitio» (design/update_2_0/anywhere/abilities_anywhere.md)
  ...ABILITY_IDS_ANYWHERE,
  // 3.3 cartas exclusivas del Camino Online Clásico (design/online_road/CARDS_SPEC.md)
  ...ABILITY_IDS_ONLINE,
  // 3.8 cartas nuevas de las arenas 9–20 (design/cards_arenas_altas/SPEC.md)
  ...ABILITY_IDS_ARENAS_ALTAS];

// ------------------------------------------------------------------------------------------------ acciones con nombre
// Online (ARCHITECTURE §7.3): antes closures guardadas en el estado; mismo código.
registerNamed('ab.statusZone', (eng, { p, unit }, z) => {
  for (const e of eng.enemiesInRadius(z.side, z.x, z.y, z.radius)) eng.applyStatus(e, p.effect, 0.5, { dps: num(p.dps, 30), pct: 0.35, source: unit });
});
registerNamed('ab.starFall', (eng, { unit, c, r, dmg, tp }) => {
  if (eng.state.ended) return;
  const hits = eng.areaDamage(unit.side, c.x, c.y, r, dmg, { towerPct: tp, source: unit, kind: 'ability' });
  eng.emit('starFall', { unit, x: c.x, y: c.y, radius: r, hits: hits.length, side: unit.side });
});
registerNamed('ab.meteorImpact', (eng, { unit, pt, r, p, q }) => {
  eng.areaDamage(unit.side, pt.x, pt.y, r, num(p.damage, 500) * q, { towerPct: num(p.towerDamagePct, 0.3), source: unit, visual: 'meteor' });
  if (p.burnDps) for (const e of eng.enemiesInRadius(unit.side, pt.x, pt.y, r)) eng.applyStatus(e, 'burn', num(p.burnDuration, 3), { dps: p.burnDps * q, source: unit });
});
