// Controlador de jefes: fases, ataques especiales con aviso (círculos rojos), invocaciones, escudo matemático y frases.
// Ataques registrados: slam, fire_breath, meteor_rain, summon, ice_nova, laser_sweep, shadow_clone, heal_self, shockwave, charge.
import { createRegistry } from '../core/registry.js';
import { createUnit } from './entities.js';
import { FIELD_W, isRiverBlocked, clampToField } from './arenaLayout.js';

export const bossAttacks = createRegistry('bossAttack');
export const registerBossAttack = (id, impl) => bossAttacks.register(id, impl);

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const TELEGRAPH = 1.0;

function nearestEnemy(eng, boss, maxD = Infinity, { units = true, structures = false } = {}) {
  let best = null; let bd = maxD;
  for (const e of eng.entities()) {
    if (!e.alive || e.side === boss.side || e.untargetable) continue;
    const st = eng.isStructure(e);
    if ((st && !structures) || (!st && !units)) continue;
    const d = Math.hypot(e.x - boss.x, e.y - boss.y) - e.radius;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

// Cada ataque: { ready(eng, boss, p) → bool (¿tiene sentido usarlo ahora?), run(eng, boss, p, ctl) → duración ocupado }
registerBossAttack('slam', {
  ready: (eng, b, p) => !!nearestEnemy(eng, b, num(p.radius, 2) + b.radius + 0.5),
  run(eng, b, p) {
    const r = num(p.radius, 2) + b.radius * 0.6;
    eng.telegraph({ x: b.x, y: b.y, radius: r, duration: TELEGRAPH, kind: 'circle', side: b.side });
    eng.schedule(TELEGRAPH, () => {
      if (!b.alive) return;
      const hits = eng.areaDamage(b.side, b.x, b.y, r, num(p.damage, 200), { towerPct: 0.5, source: b, visual: 'slam' });
      if (p.stun) for (const e of hits) eng.applyStatus(e, 'stun', p.stun);
      eng.emit('shake', { power: 0.6 });
    });
    return TELEGRAPH + 0.3;
  },
});

registerBossAttack('ice_nova', {
  ready: (eng, b, p) => !!nearestEnemy(eng, b, num(p.radius, 3) + b.radius),
  run(eng, b, p) {
    const r = num(p.radius, 3) + b.radius * 0.5;
    eng.telegraph({ x: b.x, y: b.y, radius: r, duration: TELEGRAPH, kind: 'circle', color: 'ice', side: b.side });
    eng.schedule(TELEGRAPH, () => {
      if (!b.alive) return;
      const hits = eng.areaDamage(b.side, b.x, b.y, r, num(p.damage, 200), { towerPct: 0.5, source: b, visual: 'freeze' });
      for (const e of hits) eng.applyStatus(e, 'freeze', num(p.freezeDuration, 1.5));
    });
    return TELEGRAPH + 0.3;
  },
});

registerBossAttack('shockwave', {
  ready: (eng, b, p) => !!nearestEnemy(eng, b, num(p.radius, 3) + b.radius),
  run(eng, b, p) {
    const r = num(p.radius, 3) + b.radius * 0.5;
    eng.telegraph({ x: b.x, y: b.y, radius: r, duration: TELEGRAPH, kind: 'circle', side: b.side });
    eng.schedule(TELEGRAPH, () => {
      if (!b.alive) return;
      eng.areaDamage(b.side, b.x, b.y, r, num(p.damage, 200), { towerPct: 0.5, source: b, visual: 'shockwave', effect: p.knockback ? 'knockback' : null, distance: num(p.knockback, 1.5) });
      eng.emit('shake', { power: 0.5 });
    });
    return TELEGRAPH + 0.3;
  },
});

registerBossAttack('fire_breath', {
  ready: (eng, b, p) => !!nearestEnemy(eng, b, num(p.length, 5) + b.radius, { units: true, structures: true }),
  run(eng, b, p) {
    const t = nearestEnemy(eng, b, num(p.length, 5) + b.radius, { units: true, structures: true });
    if (!t) return 0;
    const ang = Math.atan2(t.y - b.y, t.x - b.x);
    const len = num(p.length, 5) + b.radius; const half = (num(p.angle, 50) * Math.PI) / 360;
    eng.telegraph({ x: b.x, y: b.y, radius: len, angle: ang, spread: half * 2, duration: TELEGRAPH, kind: 'cone', side: b.side });
    eng.schedule(TELEGRAPH, () => {
      if (!b.alive) return;
      for (const e of eng.enemiesInRadius(b.side, b.x, b.y, len)) {
        const a = Math.atan2(e.y - b.y, e.x - b.x);
        let da = Math.abs(a - ang); if (da > Math.PI) da = 2 * Math.PI - da;
        if (da > half + 0.1) continue;
        eng.dealDamage(e, eng.isStructure(e) ? num(p.damage, 250) * 0.5 : num(p.damage, 250), b, { kind: 'fire' });
        if (p.burnDps) eng.applyStatus(e, 'burn', num(p.burnDuration, 3), { dps: p.burnDps, source: b });
      }
      eng.emit('cone', { x: b.x, y: b.y, angle: ang, spread: half * 2, length: len, kind: 'fire' });
    });
    return TELEGRAPH + 0.5;
  },
});

registerBossAttack('meteor_rain', {
  ready: () => true,
  run(eng, b, p) {
    const count = num(p.count, 4); const r = num(p.radius, 1.5); const interval = num(p.interval, 0.4);
    const enemies = eng.entities().filter((e) => e.alive && e.side !== b.side && !eng.isStructure(e));
    for (let i = 0; i < count; i++) {
      let x; let y;
      if (enemies.length && eng.rng.chance(0.7)) { const e = enemies[eng.rng.int(0, enemies.length - 1)]; x = e.x + eng.rng.range(-0.8, 0.8); y = e.y + eng.rng.range(-0.8, 0.8); }
      else { x = eng.rng.range(2, FIELD_W - 2); y = b.side === 1 ? eng.rng.range(18, 28) : eng.rng.range(4, 14); }
      const delay = i * interval;
      eng.schedule(delay, () => {
        eng.telegraph({ x, y, radius: r, duration: TELEGRAPH, kind: 'meteor', side: b.side });
        eng.schedule(TELEGRAPH, () => eng.areaDamage(b.side, x, y, r, num(p.damage, 220), { towerPct: num(p.towerDamagePct, 0.15), source: b, visual: 'meteor' }));
      });
    }
    return 0.8;
  },
});

registerBossAttack('summon', {
  ready: () => true,
  run(eng, b, p, ctl) { ctl.summon(p.unit, num(p.count, 1)); return 0.6; },
});

registerBossAttack('heal_self', {
  ready: (eng, b) => b.hp < b.maxHp * 0.9,
  run(eng, b, p) {
    eng.telegraph({ x: b.x, y: b.y, radius: b.radius + 0.8, duration: 0.8, kind: 'heal', side: b.side });
    eng.schedule(0.8, () => { if (b.alive) { eng.heal(b, b.maxHp * num(p.pct, 0.08), b); eng.emit('spell', { x: b.x, y: b.y, radius: b.radius + 1, effect: 'heal', side: b.side }); } });
    return 1.0;
  },
});

registerBossAttack('laser_sweep', {
  ready: () => true,
  run(eng, b, p) {
    const t = nearestEnemy(eng, b, Infinity) || nearestEnemy(eng, b, Infinity, { units: false, structures: true });
    const y = t ? t.y : (b.side === 1 ? 22 : 10);
    const w = num(p.width, 1.2); const dur = num(p.duration, 1.5); const dmg = num(p.damage, 240);
    eng.telegraph({ x: FIELD_W / 2, y, width: FIELD_W, height: w, duration: TELEGRAPH, kind: 'band', side: b.side });
    eng.schedule(TELEGRAPH, () => {
      if (!b.alive) return;
      const hit = new Set();
      eng.addZone({ kind: 'laser', x: 0, y, width: w, duration: dur, side: b.side, progress: 0, fromX: b.x, fromY: b.y,
        update(z, e, dt) {
          z.progress = Math.min(1, z.t / dur);
          const lx = z.progress * FIELD_W;
          for (const en of e.entities()) {
            if (!en.alive || en.side === b.side || hit.has(en.id)) continue;
            if (Math.abs(en.y - y) <= w / 2 + en.radius && Math.abs(en.x - lx) <= 0.8 + en.radius) {
              hit.add(en.id); e.dealDamage(en, e.isStructure(en) ? dmg * 0.4 : dmg, b, { kind: 'laser' });
            }
          }
        } });
    });
    return TELEGRAPH + dur;
  },
});

registerBossAttack('shadow_clone', {
  ready: () => true,
  run(eng, b, p) {
    const n = num(p.count, 2);
    const def = b.def;
    const cloneDef = { id: def.id, name: `Sombra de ${def.name}`, type: 'troop', movement: 'ground', targets: ['ground'], cost: 0, emoji: def.emoji, color: '#4a2a6a', sprite: def.sprite,
      stats: { hp: Math.round(b.maxHp * num(p.hpPct, 0.1)), damage: Math.round(b.damage * num(p.damagePct, 0.4)), hitSpeed: b.hitSpeed, speed: 'medium', range: 1.2, sightRange: 6, radius: Math.min(0.9, b.radius * 0.55), mass: 8, deployTime: 0.6 } };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const pos = clampToField({ x: b.x + Math.cos(a) * (b.radius + 1), y: b.y + Math.sin(a) * (b.radius + 1) + (b.side === 1 ? 1 : -1) });
      if (isRiverBlocked(pos.x, pos.y)) pos.y = b.side === 1 ? 14.5 : 17.5;
      const u = eng.addEntity(createUnit(cloneDef, b.side, pos.x, pos.y, { level: 1, deploy: true, isClone: true }));
      u.lifeLeft = num(p.duration, 12); u.isClone = true; u.ghost = true;
      eng.emit('spawn', { unit: u, deployed: true });
    }
    eng.emit('spell', { x: b.x, y: b.y, radius: b.radius + 1, effect: 'shadow', side: b.side });
    return 0.8;
  },
});

registerBossAttack('charge', {
  ready: (eng, b, p) => !!nearestEnemy(eng, b, num(p.distance, 5) + 3, { units: true, structures: !b.mobile ? false : true }),
  run(eng, b, p, ctl) {
    const t = nearestEnemy(eng, b, num(p.distance, 5) + 3, { units: true, structures: !!b.mobile });
    if (!t) return 0;
    const ang = Math.atan2(t.y - b.y, t.x - b.x);
    const dist = num(p.distance, 5);
    eng.telegraph({ x: b.x, y: b.y, angle: ang, length: dist + b.radius, width: b.radius * 2, duration: TELEGRAPH * 0.8, kind: 'line', side: b.side });
    eng.schedule(TELEGRAPH * 0.8, () => {
      if (!b.alive) return;
      ctl.charge = { dx: Math.cos(ang), dy: Math.sin(ang), left: dist, speed: Math.max(4, b.speed * num(p.speedMult, 2.5) * 3), damage: num(p.damage, 300), hit: new Set() };
      eng.emit('charge', { unit: b });
    });
    return TELEGRAPH * 0.8 + dist / Math.max(4, b.speed * num(p.speedMult, 2.5) * 3) + 0.2;
  },
});

// ---------- Controlador ----------
export function createBossController(eng, boss, def, { mobile = false, shieldEnabled = true, speech = true } = {}) {
  const phases = (def.phases && def.phases.length ? def.phases : [{ hpPct: 1, attacks: [{ id: 'slam', cooldown: 7, params: {} }] }])
    .slice().sort((a, b) => (b.hpPct ?? 1) - (a.hpPct ?? 1));
  const personality = def.personality || {};
  const ctl = {
    boss, def, phaseIndex: 0, busyFor: 0, gap: 1.5, charge: null,
    attackTimers: [], summonTimers: [], tauntIn: 18 + eng.rng.range(0, 6),
    shield: { active: false, t: 0, pct: 0, readyIn: 0, questions: 1, attempts: 0 },
    get phase() { return phases[ctl.phaseIndex]; },
    phases,
    controls: (e) => e === boss,
    busy: (e) => e === boss && (ctl.busyFor > 0 || !!ctl.charge),
    update,
    summon,
    onShieldAnswer,
  };
  boss.mobile = mobile;
  if (mobile) boss.leash = Infinity;

  function initPhase(i) {
    const ph = phases[i];
    ctl.attackTimers = (ph.attacks || []).map((a) => num(a.cooldown, 8) * (i === 0 ? 0.6 : 0.4));
    ctl.summonTimers = (ph.summons || []).map((s) => num(s.every, 12) * (i === 0 ? 0.5 : 0.3));
    const ms = ph.mathShield;
    if (shieldEnabled && ms && !ctl.shield.active) ctl.shield.readyIn = Math.max(10, num(ms.every, 25)) * (i === 0 ? 0.6 : 0.5);
  }
  initPhase(0);

  function summon(unitId, count) {
    for (let i = 0; i < count; i++) {
      const x = boss.x + (i - (count - 1) / 2) * 1.1 + eng.rng.range(-0.3, 0.3);
      const y = boss.y + (boss.side === 1 ? 1 : -1) * (boss.radius + 0.8);
      eng.spawnUnit(unitId, boss.side, x, y, { level: boss.level || 1, deploy: true });
    }
    eng.emit('bossSummon', { boss, unitId, count });
  }

  function say(text, kind = 'taunt') { if (speech && text) eng.emit('boss:speech', { boss, text, kind }); }

  function raiseShield() {
    const ms = phases[ctl.phaseIndex].mathShield;
    if (!ms) return;
    ctl.shield.active = true; ctl.shield.t = num(ms.duration, 14); ctl.shield.pct = num(ms.shieldPct, 0.85);
    ctl.shield.questions = Math.max(1, num(ms.questions, 1)); ctl.shield.damageOnBreak = num(ms.damageOnBreak, 400); ctl.shield.attempts = 0;
    boss.shieldPct = ctl.shield.pct;
    eng.emit('boss:shield', { boss, active: true, pct: ctl.shield.pct, questions: ctl.shield.questions });
  }
  function dropShield(broken) {
    ctl.shield.active = false; boss.shieldPct = 0;
    const ms = phases[ctl.phaseIndex].mathShield;
    ctl.shield.readyIn = ms ? Math.max(10, num(ms.every, 25)) : Infinity;
    eng.emit('boss:shield', { boss, active: false, broken });
  }
  function onShieldAnswer(success) {
    if (!ctl.shield.active || !boss.alive) return;
    ctl.shield.attempts++;
    if (success) {
      const dmg = ctl.shield.damageOnBreak;
      dropShield(true);
      eng.dealDamage(boss, dmg, { side: 1 - boss.side, alive: false }, { kind: 'shieldBreak', ignoreShield: true, crit: true });
      eng.applyStatus(boss, 'stun', 4); // efectivo 2 s (los jefes reciben la mitad)
      eng.emit('boss:shieldBroken', { boss, damage: dmg });
      eng.emit('shake', { power: 0.8 });
    } else {
      ctl.shield.t = Math.max(ctl.shield.t, 8);
      eng.emit('boss:shieldHold', { boss });
    }
  }

  function update(e, dt) {
    if (!boss.alive) return;
    // Cambio de fase
    const pct = boss.hp / boss.maxHp;
    let target = ctl.phaseIndex;
    for (let i = ctl.phaseIndex + 1; i < phases.length; i++) if (pct <= (phases[i].hpPct ?? 0)) target = i;
    if (target !== ctl.phaseIndex) {
      ctl.phaseIndex = target;
      initPhase(target);
      say((personality.phaseLines || [])[target - 1], 'phase');
      eng.emit('boss:phase', { boss, phase: target, total: phases.length });
      eng.applyStatus(boss, 'stun', 0); // reinicia
    }
    // Escudo matemático
    if (shieldEnabled && phases[ctl.phaseIndex].mathShield) {
      if (ctl.shield.active) { ctl.shield.t -= dt; if (ctl.shield.t <= 0) dropShield(false); }
      else { ctl.shield.readyIn -= dt; if (ctl.shield.readyIn <= 0) raiseShield(); }
    }
    // Frases
    ctl.tauntIn -= dt;
    if (ctl.tauntIn <= 0) {
      ctl.tauntIn = 20 + eng.rng.range(0, 8);
      const list = personality.taunts || [];
      if (list.length) say(list[eng.rng.int(0, list.length - 1)]);
    }
    const ph = phases[ctl.phaseIndex];
    // Invocaciones periódicas
    (ph.summons || []).forEach((s, i) => {
      ctl.summonTimers[i] -= dt;
      if (ctl.summonTimers[i] <= 0) { ctl.summonTimers[i] = num(s.every, 12); summon(s.unit, num(s.count, 1)); }
    });
    // Embestida en curso
    if (ctl.charge) {
      const c = ctl.charge;
      const stepLen = Math.min(c.left, c.speed * dt);
      let nx = boss.x + c.dx * stepLen; let ny = boss.y + c.dy * stepLen;
      if (!mobile && Math.hypot(nx - boss.homeX, ny - boss.homeY) > 7) c.left = 0;
      else { const p = clampToField({ x: nx, y: ny }, boss.radius); boss.x = p.x; boss.y = p.y; c.left -= stepLen; }
      boss.moving = true; boss.dirX = c.dx >= 0 ? 1 : -1;
      for (const en of eng.entities()) {
        if (!en.alive || en.side === boss.side || c.hit.has(en.id)) continue;
        if (Math.hypot(en.x - boss.x, en.y - boss.y) <= boss.radius + en.radius + 0.3) {
          c.hit.add(en.id); eng.dealDamage(en, eng.isStructure(en) ? c.damage * 0.5 : c.damage, boss, { kind: 'charge' });
          eng.knockback(en, boss.x, boss.y, 1.2);
        }
      }
      if (c.left <= 0.01) ctl.charge = null;
      return;
    }
    if (ctl.busyFor > 0) { ctl.busyFor -= dt; boss.moving = false; return; }
    if (boss.statuses.freeze || boss.statuses.stun) return;
    // Ataques especiales
    ctl.gap -= dt;
    const attacks = ph.attacks || [];
    for (let i = 0; i < attacks.length; i++) ctl.attackTimers[i] -= dt;
    if (ctl.gap > 0) return;
    for (let i = 0; i < attacks.length; i++) {
      if (ctl.attackTimers[i] > 0) continue;
      const a = attacks[i];
      const impl = bossAttacks.get(a.id);
      if (!impl) { ctl.attackTimers[i] = 999; continue; }
      const p = a.params || {};
      if (!impl.ready(eng, boss, p)) { ctl.attackTimers[i] = 0.5; continue; }
      const busy = impl.run(eng, boss, p, ctl) || 0;
      eng.emit('boss:attack', { boss, id: a.id });
      ctl.attackTimers[i] = num(a.cooldown, 8);
      ctl.busyFor = busy; ctl.gap = busy + 1.2;
      boss.attackAnim = 1;
      break;
    }
  }

  ctl.sayDefeat = () => say(personality.defeat, 'defeat');
  ctl.intro = personality.intro || '';
  return ctl;
}

export const BOSS_ATTACK_IDS = ['slam', 'fire_breath', 'meteor_rain', 'summon', 'ice_nova', 'laser_sweep', 'shadow_clone', 'heal_self', 'shockwave', 'charge'];
