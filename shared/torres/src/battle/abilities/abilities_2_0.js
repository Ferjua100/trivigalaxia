// =====================================================================================================================
// 2.0 «El camino hacia las 10.000 copas» — mecánicas nuevas (design/update_2_0/abilities_new.md, semántica exacta).
// Deterministas: solo el tiempo del motor, eng.rng y desempates distancia → id. Los parámetros PLANOS de daño/curación de
// estas habilidades escalan con el nivel de la unidad (unit.lvlMult, que incluye la potenciación matemática); los
// porcentajes y tiempos no. Se registran desde abilities/index.js con install2_0(registerAbility, helpers).
// =====================================================================================================================
import { speedOf } from '../entities.js';
import { edgeDist, effRange, canTarget, isStructure } from '../targeting.js';
import { M } from '../detMath.js';
import { registerNamed } from '../namedActions.js';

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const ab = (unit, id) => (unit.ab[id] ||= {});
const RANK = { common: 0, special: 1, epic: 2, legendary: 3, mythic: 4 };
const rank = (r) => RANK[r] ?? 0;
const TICKS = new Set(['zone', 'burn', 'poison', 'beam']);
const isTick = (info) => TICKS.has(info?.kind);
// Aturdido, congelado, en burbuja, en stasis o polimorfado: las habilidades «pausadas» no avanzan.
const disabled = (u) => !!(u.statuses.freeze || u.statuses.stun || u.statuses.bubble || u.statuses.stasis || u.statuses.polymorph);
const lvl = (u) => u.lvlMult || 1;
const dist = (a, b) => M.hypot(a.x - b.x, a.y - b.y);
const byDistId = (a, b) => a[0] - b[0] || a[1].id - b[1].id;
const paramsOf = (unit, id) => (unit.abilities || []).find((a) => a.id === id)?.params || {};
// Enemigo «agarrable/tocable»: tropa viva del otro bando, visible y en superficie.
const touchable = (unit, e) => e.alive && e.side !== unit.side && !e.untargetable && !e.cloaked && e.deployTimer <= 0;
export const MIMIC_FORBIDDEN = ['mimic', 'egg_rebirth', 'ghost_respawn', 'tunnel_deploy', 'dive_emerge', 'resurrect', 'spawner', 'kamikaze',
  'transform', 'mirror_image', 'chrono_rewind', 'devour_growth', 'balloon_drop', 'seed_grow', 'portal_gate',
  // solo funcionan al aparecer (onSpawn) o no se pueden deshacer al terminar la copia
  'phase_walk', 'hidden_trap', 'taunt', 'river_leap', 'air_hunter', 'battle_cry', 'deploy_slam', 'cake_boost'];

// Búsqueda de la cadena del vacío (se define dentro de install2_0; la usa la acción con nombre ab2.voidHop).
let voidCandidatesFor = null;

export function install2_0(registerAbility) {
  // ---------------------------------------------------------------- Pantano Maldito
  // hook_pull: lengua que atrae al enemigo lejano (también voladores ligeros) y lo aturde al llegar.
  registerAbility('hook_pull', {
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'hook_pull');
      if (disabled(unit)) return;
      s.cd = (s.cd ?? 1) - dt;
      if (s.cd > 0 || unit.attacking) return;
      const minR = num(p.minRange, 2.5); const maxR = num(p.maxRange, 5.5); const maxMass = num(p.maxMass, 12);
      const cands = [];
      for (const e of eng.entities()) {
        if (!touchable(unit, e) || e.kind !== 'unit' || e.isBoss || e.untargetableByUnits || e.burrowed || e.pull || e.leap || e.carrier || e.rooted) continue;
        if (e.statuses.bubble || e.statuses.stasis || (e.mass ?? 4) > maxMass) continue;
        if (e.air && p.grabAir === false) continue;
        const d = edgeDist(unit, e);
        if (d > minR && d <= maxR) cands.push([d, e]);
      }
      if (!cands.length) return;
      cands.sort(byDistId);
      const t = cands[0][1];
      s.cd = num(p.cooldown, 6);
      unit.attackAnim = 1;
      eng.emit('hook', { unit, target: t, fromX: unit.x, fromY: unit.y, toX: t.x, toY: t.y, telegraph: 0.2 });
      eng.scheduleAction(0.2, 'ab2.hookPull', { t, unit, p });
    },
  });

  // trail_zone: mientras se mueve deja charcos que ralentizan a los enemigos de tierra.
  registerAbility('trail_zone', {
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'trail_zone');
      s.zones ||= [];
      if (!unit.moving) return;
      s.t = (s.t ?? 0) - dt;
      if (s.t > 0) return;
      s.t = num(p.every, 0.5);
      const z = eng.addEffectZone({ x: unit.x, y: unit.y, radius: num(p.radius, 0.8), side: unit.side, duration: num(p.duration, 3.5),
        dps: num(p.dps, 0) * lvl(unit), slowPct: Math.min(0.9, num(p.slowPct, 0.35)), air: false, effect: p.effect === 'burn' ? 'burn' : 'slime', owner: unit.id, source: unit });   // 3.8: effect "burn" = rastro de brasas (solo cambia el dibujo)
      s.zones.push(z);
      while (s.zones.length > num(p.maxZones, 8)) { const old = s.zones.shift(); old.t = old.duration; }
    },
  });

  // bubble_hit: cada N ataques encierra al objetivo en una burbuja (no se mueve ni ataca).
  registerAbility('bubble_hit', {
    onAfterAttack(unit, target, eng, p) {
      const s = ab(unit, 'bubble_hit');
      s.n = (s.n || 0) + 1;
      if (s.n % Math.max(1, num(p.every, 3)) !== 0) return;
      if (!target?.alive || target.kind !== 'unit' || target.isBoss) return;
      if (rank(eng.rarityOf(target)) > rank(p.maxRarity || 'epic')) return;
      if (target.air && p.affectsAir === false) return;
      eng.applyStatus(target, 'bubble', num(p.duration, 2), { breakPct: num(p.breakPct, 0.25) });
      eng.emit('bubbleTrap', { unit, target, x: target.x, y: target.y });
    },
  });

  // devour_growth: crece al derrotar enemigos (pilas). Activa «devour»: se traga a un enemigo débil.
  function addStacks(unit, eng, p, n) {
    const s = ab(unit, 'devour_growth');
    if (!s.base) s.base = { maxHp: unit.maxHp, damage: unit.damage };
    s.stacks ||= 0;
    const max = unit.isClone ? Math.min(3, num(p.maxStacks, 6)) : num(p.maxStacks, 6);
    const before = Math.floor(s.stacks + 1e-9);
    s.stacks = Math.min(max, s.stacks + n);
    const after = Math.floor(s.stacks + 1e-9);
    const gained = after - before;
    if (gained <= 0) return 0;
    const addHp = Math.round(s.base.maxHp * num(p.hpPctPerStack, 0.08) * gained);
    unit.maxHp += addHp; unit.hp += addHp;
    unit.damage = Math.round(s.base.damage * (1 + num(p.damagePctPerStack, 0.1) * after));
    eng.heal(unit, unit.maxHp * num(p.healPctOnKill, 0.1), unit, { silent: true });
    unit.growStacks = after; unit.visualScale = 1 + num(p.scalePerStack, 0.06) * after;
    eng.emit('grow', { unit, stacks: after, x: unit.x, y: unit.y });
    return gained;
  }
  registerAbility('devour_growth', {
    onSpawn(unit) { const s = ab(unit, 'devour_growth'); s.base = { maxHp: unit.maxHp, damage: unit.damage }; s.stacks = 0; unit.growStacks = 0; },
    onAnyDeath(unit, victim, eng, p) {
      if (victim.killedById !== unit.id || victim.side === unit.side || isStructure(victim) || victim.devourCounted) return;
      const n = victim.isBoss ? 3 : (victim.token || eng.costOf(victim) <= 2) ? 1 / Math.max(1, num(p.tokenStackEvery, 2)) : 1;
      addStacks(unit, eng, p, n);
    },
  });
  const devourCands = (unit, eng, p, q) => {
    const range = num(p.range, 2.5);
    const lim = unit.maxHp * (num(p.maxHpPct, 0.35) + (q >= 0.8 ? 0.1 : 0));
    const maxR = rank(p.maxRarity || 'epic');
    const cands = [];
    for (const e of eng.entities()) {
      if (!touchable(unit, e) || e.kind !== 'unit' || e.isBoss || e.burrowed || e.statuses.stasis) continue;
      if (rank(eng.rarityOf(e)) > maxR) continue;
      if (e.hp + (e.shield || 0) > lim) continue;
      const d = edgeDist(unit, e);
      if (d <= range) cands.push([d, e]);
    }
    return cands;
  };
  registerAbility('devour', {
    // canUse: ¿hay ahora algo que tragar? (la IA no gasta el poder en vano). Puro: no cambia nada.
    canUse(unit, eng, p, q = 1) { return devourCands(unit, eng, p, q).length > 0; },
    active(unit, eng, p, q) {
      const cands = devourCands(unit, eng, p, q);
      if (!cands.length) { eng.emit('devourMiss', { unit, x: unit.x, y: unit.y }); return false; }
      cands.sort(byDistId);
      const t = cands[0][1];
      t.devourCounted = true; t.devoured = true;
      eng.emit('devour', { unit, target: t, x: t.x, y: t.y, toX: unit.x, toY: unit.y });
      // Tragado: desaparece sin sus efectos al caer (no explota ni deja zonas junto al Gólem).
      t.hp = 0; t.alive = false; t.noDeathHooks = true; t.killedBy = unit.side; t.killedById = unit.id;
      eng.heal(unit, unit.maxHp * num(p.healPct, 0.15), unit);
      addStacks(unit, eng, paramsOf(unit, 'devour_growth'), num(p.stacks, 1));
      unit.attackAnim = 1;
      return true;
    },
  });

  // ---------------------------------------------------------------- Desierto de los Titanes
  // armor: resta daño plano a cada golpe (no a ticks), después del escudo; nunca baja de minPct del golpe.
  registerAbility('armor', {
    onDamaged(unit, amount, eng, p, source, info = {}) {
      if (isTick(info)) return amount;
      const sh = unit.shield || 0;
      if (sh >= amount) return amount;
      const rest = amount - sh;
      const reduced = Math.max(rest - num(p.flat, 35) * lvl(unit), rest * num(p.minPct, 0.25));
      if (reduced <= rest * 0.5) eng.emit('armor', { unit, x: unit.x, y: unit.y });
      return sh + reduced;
    },
  });

  // flank_strike: ×damageMult contra quien está peleando con OTRA unidad (las estructuras nunca cuentan).
  registerAbility('flank_strike', {
    onAttack(unit, target, eng, p, hit) {
      if (!target || isStructure(target) || target.targetId == null || target.targetId === unit.id) return;
      hit.damage *= num(p.damageMult, 1.8); hit.crit = true;
      eng.emit('flank', { unit, target, x: target.x, y: target.y });
    },
  });

  // tunnel_deploy: viaja bajo tierra hasta el destino (deployRule "anywhere") y sale golpeando y aturdiendo.
  function emergeHit(unit, eng, prm, damage, healPct = 0) {
    const r = num(prm.emergeRadius, 1.8);
    const hits = eng.areaDamage(unit.side, unit.x, unit.y, r, damage * lvl(unit), { towerPct: num(prm.towerPct, 0.35), source: unit, kind: 'ability', air: false });
    const stun = num(prm.emergeStun, 0.6);
    if (stun > 0) for (const e of hits) if (e.alive && !isStructure(e)) eng.applyStatus(e, 'stun', stun);
    if (healPct > 0) eng.heal(unit, unit.maxHp * healPct, unit);
    eng.emit('rockBurst', { unit, x: unit.x, y: unit.y, radius: r, hits: hits.length });
    eng.emit('shake', { power: 0.35 });
  }
  registerAbility('tunnel_deploy', {
    onSpawn(unit, eng) {
      if (unit.isClone || !unit.burrowDest) return;
      const s = ab(unit, 'tunnel_deploy');
      s.dest = { ...unit.burrowDest }; s.travel = false;
      eng.burrow(unit, { controlled: true });
    },
    onDeployed(unit) { const s = ab(unit, 'tunnel_deploy'); if (s.dest && unit.burrowed) s.travel = true; },
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'tunnel_deploy');
      if (!s.travel || !unit.burrowed) return;
      const speed = num(p.travelSpeed, 4) * (s.active ? 1.5 : 1);
      const dx = s.dest.x - unit.x; const dy = s.dest.y - unit.y; const d = M.hypot(dx, dy);
      unit.moving = true; unit.dirX = dx >= 0 ? 1 : -1;
      if (d > speed * dt + 0.02) { unit.x += (dx / d) * speed * dt; unit.y += (dy / d) * speed * dt; return; }
      unit.x = s.dest.x; unit.y = s.dest.y; unit.moving = false;
      s.travel = false;
      const act = s.active; s.active = null; s.dest = null;
      eng.surface(unit);
      if (act) emergeHit(unit, eng, act, num(act.emergeDamage, 180) * act.q, num(act.healPct, 0.2));
      else emergeHit(unit, eng, p, num(p.emergeDamage, 220));
      unit.attackCd = Math.min(unit.attackCd, 0.2);
    },
    onSurface(unit, eng, p, o = {}) { if (o.revealed) { const s = ab(unit, 'tunnel_deploy'); s.travel = false; s.active = null; s.dest = null; } },
    active(unit, eng, p, q) {
      if (unit.burrowed) return false;
      const base = paramsOf(unit, 'tunnel_deploy');
      const maxD = num(p.distance, 7);
      let pt = unit.abilityPoint && dist(unit.abilityPoint, unit) <= maxD ? { ...unit.abilityPoint } : null;
      if (!pt) {
        const st = eng.nearestEnemyStructure(unit);
        if (!st) return false;
        const dx = unit.x - st.x; const dy = unit.y - st.y; const d = M.hypot(dx, dy) || 1;
        const off = (st.radius || 1) + 1;
        let px = st.x + (dx / d) * off; let py = st.y + (dy / d) * off;
        const travel = M.hypot(px - unit.x, py - unit.y);
        if (travel > maxD) { const k = maxD / travel; px = unit.x + (px - unit.x) * k; py = unit.y + (py - unit.y) * k; }
        pt = { x: px, y: py };
      }
      eng.layout.clampToField(pt, 0.6);
      if (eng.layout.isRiverBlocked(pt.x, pt.y)) pt.y = pt.y < 16 ? 14.7 : 17.3;
      const s = ab(unit, 'tunnel_deploy');
      eng.burrow(unit, { controlled: true });
      s.dest = pt; s.travel = true;
      s.active = { ...base, ...p, q: 0.6 + 0.4 * Math.min(1, q) };
      return true;
    },
  });

  // ---------------------------------------------------------------- Reino Pirata
  // ricochet: tras impactar, la bala rebota a los enemigos más cercanos (cada rebote × falloff).
  registerAbility('ricochet', {
    onAfterAttack(unit, target, eng, p, hit) {
      if (!target) return;
      const hitSet = new Set([target.id]);
      let cur = { x: target.x, y: target.y };
      let dmg = hit.damage;
      const pts = [];
      for (let i = 0; i < Math.max(0, Math.floor(num(p.bounces, 2))); i++) {
        dmg *= num(p.falloff, 0.7);
        let best = null; let bd = Infinity;
        for (const e of eng.entities()) {
          if (hitSet.has(e.id) || !canTarget(unit, e)) continue;
          const d = M.hypot(e.x - cur.x, e.y - cur.y) - (e.radius || 0) * 0.5;
          if (d <= num(p.range, 3) && (d < bd || (d === bd && e.id < best.id))) { bd = d; best = e; }
        }
        if (!best) break;
        hitSet.add(best.id);
        pts.push({ fromX: cur.x, fromY: cur.y, toX: best.x, toY: best.y });
        eng.dealDamage(best, dmg, unit, { kind: 'ricochet' });
        cur = { x: best.x, y: best.y };
      }
      if (pts.length) eng.emit('ricochet', { unit, bounces: pts });
    },
  });

  // cleanse: cada `every` s limpia estados negativos de los aliados cercanos (y torres) y da 0,5 s de inmunidad.
  registerAbility('cleanse', {
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'cleanse');
      s.t = (s.t ?? num(p.firstAt, 2)) - dt;   // sigue contando aunque esté congelada
      if (s.t > 0) return;
      s.t = num(p.every, 6);
      const list = Array.isArray(p.statuses) && p.statuses.length ? p.statuses.filter((x) => x !== 'polymorph' && x !== 'stasis')
        : ['freeze', 'stun', 'slow', 'poison', 'burn', 'bubble', 'vulnerable', 'blind'];
      let n = 0;
      for (const a of eng.alliesInRadius(unit.side, unit.x, unit.y, num(p.radius, 4), { includeStructures: true })) n += eng.cleanse(a, list, 0.5);
      eng.emit('cleanse', { unit, x: unit.x, y: unit.y, radius: num(p.radius, 4), count: n });
    },
  });

  // phase_walk: las tropas y jefes no le pueden apuntar ni chocar con él; sólido mientras golpea una estructura.
  registerAbility('phase_walk', {
    onSpawn(unit, eng, p) {
      unit.phasing = true;
      eng.setFlag(unit, p.towersCanTarget === false ? 'untargetable' : 'untargetableByUnits', 'phase', true);
    },
    onTick(unit, eng, dt, p) {
      const t = unit.targetId != null ? eng.get(unit.targetId) : null;
      const solid = p.solidWhileAttacking !== false && unit.attacking && t && isStructure(t);
      if (!!unit.phaseSolid !== !!solid) {
        unit.phaseSolid = !!solid;
        eng.setFlag(unit, p.towersCanTarget === false ? 'untargetable' : 'untargetableByUnits', 'phase', !solid);
      }
    },
  });

  // ghost_respawn: al caer (una vez por carta), reaparece en el puente propio más cercano tras `delay` s.
  registerAbility('ghost_respawn', {
    onDeath(unit, eng, p) {
      if (unit.isClone || unit.respawned || unit.devoured || unit.removed || unit.spent || eng.state.ended) return;
      unit.skipFallen = true;
      const bx = eng.layout.nearestBridge(unit.x);
      const by = unit.side === 0 ? 17.7 : 14.3;
      const delay = num(p.delay, 3);
      eng.telegraph({ x: bx, y: by, radius: 1.2, duration: delay, kind: 'ghostReform', side: unit.side, quiet: true });
      eng.emit('ghostFade', { unit, x: unit.x, y: unit.y, toX: bx, toY: by, delay });
      const def = unit.def; const side = unit.side; const level = unit.level;
      eng.scheduleAction(delay, 'ab2.ghostRespawn', { def, side, bx, by, level, p });
    },
  });

  // ---------------------------------------------------------------- Cumbres del Trueno
  // river_leap: cruza el río saltando fuera de los puentes (el motor hace el salto con unit.riverLeap).
  registerAbility('river_leap', { onSpawn(unit, eng, p) { unit.riverLeap = Math.max(0.2, num(p.leapTime, 0.5)); } });

  // charged_strike: acumula cargas sin objetivo; al tener objetivo las dispara todas en ráfaga (la última aturde).
  registerAbility('charged_strike', {
    onSpawn(unit) { const s = ab(unit, 'charged_strike'); s.charges = 1; s.t = 0; unit.charges = 1; },
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'charged_strike');
      if (disabled(unit) || s.bursting) return;
      const max = Math.max(1, Math.floor(num(p.maxCharges, 3)));
      const t = unit.targetId != null ? eng.get(unit.targetId) : null;
      const inR = t && t.alive && canTarget(unit, t) && edgeDist(unit, t) <= effRange(unit);
      if (!inR) {
        s.t += dt;
        if (s.t >= num(p.chargeEvery, 3)) { s.t = 0; s.charges = Math.min(max, (s.charges || 0) + 1); }
        unit.charges = s.charges;
        return;
      }
      if (!(s.charges > 0)) return;
      const n = s.charges; s.charges = 0; unit.charges = 0; s.bursting = true;
      const dmg = num(p.damage, 260) * lvl(unit); const iv = num(p.burstInterval, 0.25);
      for (let i = 0; i < n; i++) {
        eng.scheduleAction(i * iv, 'ab2.chargedBolt', { unit, s, i, n, dmg, p });
      }
    },
    onAttack(unit, target, eng, p, hit) {
      const s = ab(unit, 'charged_strike');
      if (s.charges > 0) { s.charges--; unit.charges = s.charges; hit.damage = Math.max(hit.damage, num(p.damage, 260) * lvl(unit)); eng.emit('bolt', { unit, fromX: unit.x, fromY: unit.y - 1.2, toX: target.x, toY: target.y, last: false }); }
    },
  });

  // storm_capacitor: cada golpe recibido carga; al llegar a chargesNeeded descarga rayos en cadena.
  registerAbility('storm_capacitor', {
    onDamaged(unit, amount, eng, p, source, info = {}) {
      if (isTick(info)) return amount;
      const s = ab(unit, 'storm_capacitor');
      const need = Math.max(1, Math.floor(num(p.chargesNeeded, 8)));
      s.n = (s.n || 0) + 1;
      if (s.n >= need) { s.n = 0; s.pending = true; }
      unit.stormCharge = s.pending ? 1 : s.n / need;
      return amount;
    },
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'storm_capacitor');
      if (!s.pending || disabled(unit)) return;
      s.pending = false; unit.stormCharge = 0;
      const hitSet = new Set(); let cur = unit;
      const dmg = num(p.damage, 170) * lvl(unit); const range = num(p.range, 4); const stun = num(p.stun, 0.5);
      let n = 0;
      for (let i = 0; i < Math.floor(num(p.chains, 5)); i++) {
        let next = null; let bd = Infinity;
        for (const e of eng.entities()) {
          if (e.side === unit.side || !e.alive || e.untargetable || hitSet.has(e.id)) continue;
          const d = M.hypot(e.x - cur.x, e.y - cur.y);
          if (d <= range && (d < bd || (d === bd && e.id < next.id))) { bd = d; next = e; }
        }
        if (!next) break;
        hitSet.add(next.id); n++;
        eng.emit('beam', { kind: 'lightning', fromX: cur.x, fromY: cur.y, toX: next.x, toY: next.y });
        eng.dealDamage(next, isStructure(next) ? dmg * 0.5 : dmg, unit, { kind: 'chain' });
        if (stun && next.alive) eng.applyStatus(next, 'stun', stun);
        cur = next;
      }
      eng.emit('stormDischarge', { unit, x: unit.x, y: unit.y, hits: n });
    },
  });

  // ---------------------------------------------------------------- Imperio de Cristal
  // crystal_stasis: una vez, al bajar de threshold (o ante un golpe mortal: queda a 1 PV) se vuelve estatua invulnerable.
  registerAbility('crystal_stasis', {
    onDamaged(unit, amount, eng, p) {
      const s = ab(unit, 'crystal_stasis');
      if ((s.used && p.once !== false) || unit.isClone || unit.statuses.polymorph || unit.statuses.stasis) return amount;
      const eff = Math.max(0, amount - (unit.shield || 0));
      const after = unit.hp - Math.round(eff);
      if (after / unit.maxHp >= num(p.threshold, 0.35)) return amount;
      s.used = true;
      if (after <= 0) unit.hp = 1 + Math.round(eff);
      eng.applyStatus(unit, 'stasis', num(p.duration, 2.5), { healPct: num(p.healPct, 0.25) });
      eng.emit('stasis', { unit, x: unit.x, y: unit.y });
      return amount;
    },
  });

  // split_shot: el impacto se divide en fragmentos a los enemigos más cercanos (no a estructuras salvo structures).
  registerAbility('split_shot', {
    onAfterAttack(unit, target, eng, p, hit) {
      if (!target) return;
      const cx = target.x; const cy = target.y;
      const cands = [];
      for (const e of eng.entities()) {
        if (e === target || !canTarget(unit, e)) continue;
        if (isStructure(e) && !p.structures) continue;
        const d = M.hypot(e.x - cx, e.y - cy);
        if (d <= num(p.radius, 2)) cands.push([d, e]);
      }
      cands.sort(byDistId);
      const pick = cands.slice(0, Math.max(0, Math.floor(num(p.fragments, 3))));
      for (const [, e] of pick) eng.dealDamage(e, hit.damage * num(p.fragmentPct, 0.4), unit, { kind: 'split' });
      if (pick.length) eng.emit('splitShot', { unit, x: cx, y: cy, targets: pick.map(([, e]) => ({ x: e.x, y: e.y })) });
    },
  });

  // ---------------------------------------------------------------- Necrópolis
  // avenge: cuando cae un compañero del mismo despliegue, los demás se enfadan (+daño, +velocidad; pilas permanentes).
  registerAbility('avenge', {
    onAnyDeath(unit, victim, eng, p) {
      if (victim === unit || victim.side !== unit.side || victim.isClone) return;
      if (p.sameCardOnly !== false && (unit.deployGroupId == null || victim.deployGroupId !== unit.deployGroupId)) return;
      if (dist(victim, unit) > num(p.radius, 6)) return;
      const s = ab(unit, 'avenge');
      if ((s.stacks || 0) >= num(p.maxStacks, 2)) return;
      s.stacks = (s.stacks || 0) + 1; unit.avengeStacks = s.stacks;
      eng.emit('avenge', { unit, stacks: s.stacks, x: unit.x, y: unit.y });
    },
    onTick(unit, eng, dt, p) {
      const st = ab(unit, 'avenge').stacks || 0;
      if (!st) return;
      unit.auraDamage = Math.max(unit.auraDamage || 0, st * num(p.damagePct, 0.25));
      unit.auraSpeed = Math.max(unit.auraSpeed || 0, st * num(p.speedPct, 0.15));
    },
  });

  // convert_on_kill: los enemigos (≤ maxRarity, no tokens ni clones) que caen cerca se convierten en calaveritas aliadas.
  registerAbility('convert_on_kill', {
    onAnyDeath(unit, victim, eng, p) {
      if (disabled(unit) || victim.side === unit.side || victim.kind !== 'unit' || victim.isBoss || victim.token || victim.isClone || victim.spent) return;
      if (rank(eng.rarityOf(victim)) > rank(p.maxRarity || 'special')) return;
      if (dist(victim, unit) > num(p.radius, 5)) return;
      const s = ab(unit, 'convert_on_kill');
      if ((s.cdUntil || 0) > eng.state.time) return;
      s.ids = (s.ids || []).filter((id) => eng.get(id)?.alive);
      if (s.ids.length >= num(p.maxAlive, 6)) return;
      const u = eng.spawnUnit(p.unit || 'calaverita_bailona', unit.side, victim.x, victim.y, { level: unit.level, deploy: false });
      if (!u) return;
      s.ids.push(u.id); s.cdUntil = eng.state.time + num(p.cooldown, 1.5);
      eng.emit('convert', { unit, token: u, x: victim.x, y: victim.y });
    },
  });

  // mimic: copia las estadísticas (a SU nivel) y una habilidad pasiva de la tropa enemiga más cercana durante `duration` s.
  function restoreMimic(unit, eng) {
    const s = ab(unit, 'mimic');
    if (!s.base) return;
    Object.assign(unit, { damage: s.base.damage, hitSpeed: s.base.hitSpeed, range: s.base.range, speed: s.base.speed, splashRadius: s.base.splashRadius,
      projectile: s.base.projectile, targets: s.base.targets, sightRange: s.base.sightRange });
    unit.abilities = s.base.abilities; unit._hooks = {};
    if (s.copied) delete unit.ab[s.copied];
    s.copied = null; s.until = 0; unit.mimicOf = null;
    eng.emit('mimicEnd', { unit, x: unit.x, y: unit.y });
  }
  function mimicCands(unit, eng, p, allowLegend) {
    const excl = (Array.isArray(p.excludeRarity) ? p.excludeRarity : ['legendary', 'mythic']).filter((r) => !(allowLegend && r === 'legendary'));
    const cands = [];
    for (const e of eng.entities()) {
      if (!touchable(unit, e) || e.kind !== 'unit' || e.isBoss || e.burrowed || !e.def?.stats) continue;
      if (excl.includes(eng.rarityOf(e))) continue;
      const d = edgeDist(unit, e);
      if (d <= num(p.range, 6)) cands.push([d, e]);
    }
    return cands;
  }
  function doMimic(unit, eng, p, duration, allowLegend) {
    const cands = mimicCands(unit, eng, p, allowLegend);
    if (!cands.length) return false;
    // pick «strongest» (poder ¡Copia real!): copia al enemigo cercano que más daño por segundo hace (empate: el más cercano).
    if (p.pick === 'strongest') {
      const dpsOf = (e) => (e.damage ?? e.def?.stats?.damage ?? 0) * (1 + (e.splashRadius || 0) * 0.5) / Math.max(0.3, e.hitSpeed || e.def?.stats?.hitSpeed || 1);
      cands.sort((a, b) => dpsOf(b[1]) - dpsOf(a[1]) || byDistId(a, b));
    } else cands.sort(byDistId);
    const t = cands[0][1];
    const s = ab(unit, 'mimic');
    if (s.copied || s.until) restoreMimic(unit, eng);
    s.base = { damage: unit.damage, hitSpeed: unit.hitSpeed, range: unit.range, speed: unit.speed, splashRadius: unit.splashRadius,
      projectile: unit.projectile, targets: unit.targets, sightRange: unit.sightRange, abilities: unit.abilities };
    const st = t.def.stats; const copy = Array.isArray(p.copy) ? p.copy : ['damage', 'hitSpeed', 'range', 'speed', 'splashRadius', 'projectile', 'targets'];
    // damageMult (poder «¡Copia real!»): la copia sale MEJORADA (la del despliegue, tal cual).
    if (copy.includes('damage')) unit.damage = Math.round((st.damage || 0) * lvl(unit) * Math.max(0.1, num(p.damageMult, 1)));
    if (copy.includes('hitSpeed') && st.hitSpeed) unit.hitSpeed = st.hitSpeed;
    if (copy.includes('range') && st.range) unit.range = st.range;
    if (copy.includes('speed') && st.speed) unit.speed = speedOf(st.speed);
    if (copy.includes('splashRadius')) unit.splashRadius = st.splashRadius || 0;
    if (copy.includes('projectile')) unit.projectile = st.projectile || ((st.range || 1) > 1.6 ? 'magic' : null);
    if (copy.includes('targets') && Array.isArray(t.def.targets) && t.def.targets.length) unit.targets = t.def.targets.slice();
    unit.sightRange = Math.max(s.base.sightRange, unit.range);
    const copyN = Math.max(0, Math.floor(num(p.copyAbilities, 1)));
    const extra = (t.def.abilities || []).filter((a) => !MIMIC_FORBIDDEN.includes(a.id)).slice(0, copyN);
    s.copied = extra[0]?.id || null;
    if (extra.length) { unit.abilities = [...s.base.abilities, ...extra.map((a) => ({ id: a.id, params: { ...(a.params || {}) } }))]; delete unit.ab[extra[0].id]; }
    unit._hooks = {};
    s.until = eng.state.time + duration;
    unit.mimicOf = { defId: t.defId, emoji: t.emoji, name: t.name, sprite: t.def.sprite || null, until: s.until, ability: s.copied };
    unit.attackCd = Math.max(0.3, Math.min(unit.attackCd, unit.hitSpeed));
    eng.emit('mimic', { unit, from: t, x: unit.x, y: unit.y, fromX: t.x, fromY: t.y, ability: s.copied });
    return true;
  }
  registerAbility('mimic', {
    onDeployed(unit, eng, p) {
      if (p.onDeploy === false || unit.isClone) return;
      const s = ab(unit, 'mimic');
      if (s.didDeploy) return;
      s.didDeploy = true;
      doMimic(unit, eng, p, num(p.duration, 10), false);
    },
    onTick(unit, eng) {
      const s = ab(unit, 'mimic');
      if (s.until && eng.state.time >= s.until) restoreMimic(unit, eng);
    },
    canUse(unit, eng, p, q = 1) { return mimicCands(unit, eng, { ...paramsOf(unit, 'mimic'), ...p }, q >= 0.8).length > 0; },
    active(unit, eng, p, q) {
      const base = paramsOf(unit, 'mimic');
      // El poder activo no hereda damageMult del pasivo: solo lo que diga activeAbility.params.
      const ok = doMimic(unit, eng, { ...base, damageMult: 1, ...p }, num(p.duration, 12), q >= 0.8);
      // healPct: al copiarse de nuevo, se recompone (cura un % de su vida máxima).
      if (ok && num(p.healPct, 0) > 0) eng.heal(unit, unit.maxHp * num(p.healPct, 0) * Math.min(1.25, q || 1), unit);
      return ok;
    },
  });

  // ---------------------------------------------------------------- Reino de los Fénix
  // triage_heal: cura al aliado (tropa) con menor % de vida dentro del alcance.
  registerAbility('triage_heal', {
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'triage_heal');
      if (disabled(unit)) return;
      s.t = (s.t ?? 1) - dt;
      if (s.t > 0) return;
      let best = null; let bp = 1;
      for (const a of eng.alliesInRadius(unit.side, unit.x, unit.y, num(p.range, 5))) {
        if (a.hp >= a.maxHp || a.statuses?.stasis || a.deployTimer > 0) continue;
        const pc = a.hp / a.maxHp;
        if (pc < bp || (pc === bp && best && a.id < best.id)) { bp = pc; best = a; }
      }
      if (!best) return;   // espera lista
      s.t = num(p.every, 2);
      const missing = best.maxHp - best.hp;
      const amt = Math.max(num(p.minHeal, 60) * lvl(unit), Math.min(num(p.maxHeal, 300) * lvl(unit), missing * num(p.healPctOfMissing, 0.25)));
      unit.attackAnim = 1;
      eng.emit('triageHeal', { unit, target: best, fromX: unit.x, fromY: unit.y, toX: best.x, toY: best.y });
      eng.heal(best, amt, unit);
    },
  });

  // egg_rebirth: al caer deja un huevo (edificio); si sobrevive hatchTime s, el fénix renace con rebornHpPct de vida.
  registerAbility('egg_rebirth', {
    onDeath(unit, eng, p) {
      if (unit.isClone || unit.reborn || unit.removed || unit.devoured || unit.spent || eng.state.ended) return;
      const side = unit.side; const def = unit.def; const level = unit.level;
      const pos = eng.layout.clampToField({ x: unit.x, y: unit.y }, 0.7);
      if (eng.layout.isRiverBlocked(pos.x, pos.y)) pos.y = side === 0 ? 17.4 : 14.6;
      // Nunca dentro de una torre: si cae encima de una, el huevo se aparta hasta el borde (hacia su propio lado).
      for (const tw of eng.entities()) {
        if (tw.kind !== 'tower' || !tw.alive) continue;
        const minD = (tw.radius || 1.2) + 0.7;
        let dx = pos.x - tw.x; let dy = pos.y - tw.y; let d = M.hypot(dx, dy);
        if (d >= minD) continue;
        if (d < 1e-6) { dx = 0; dy = side === 0 ? 1 : -1; d = 1; }
        pos.x = tw.x + (dx / d) * minD; pos.y = tw.y + (dy / d) * minD;
        const c = eng.layout.clampToField(pos, 0.7); pos.x = c.x; pos.y = c.y;
        if (eng.layout.isRiverBlocked(pos.x, pos.y)) pos.y = side === 0 ? 17.4 : 14.6;
      }
      const egg = eng.spawnUnit(p.unit || 'huevo_fenix', side, pos.x, pos.y, { level, deploy: false });
      if (!egg) return;
      const hatch = num(p.hatchTime, 5);
      egg.lifetime = 0;   // no se gasta: o lo rompen o eclosiona
      egg.isEgg = true; egg.hatchAt = eng.state.time + hatch; egg.hatchTotal = hatch; egg.eggOf = def.id;
      eng.emit('egg', { unit: egg, from: unit, x: egg.x, y: egg.y, hatch });
      eng.scheduleAction(hatch, 'ab2.eggHatch', { egg, def, side, level, p });
    },
  });

  // phoenix_flare (activa): anillo de fuego que cura a los aliados y quema a los enemigos.
  registerAbility('phoenix_flare', {
    active(unit, eng, p, q) {
      const r = num(p.radius, 3.5); const k = 0.6 + 0.4 * Math.min(1, q);
      for (const a of eng.alliesInRadius(unit.side, unit.x, unit.y, r, { includeStructures: true })) {
        if (a.kind === 'building' && a.isEgg) continue;
        eng.heal(a, a.maxHp * num(p.healPct, 0.2) * k * (a.kind === 'tower' ? 0.5 : 1), unit);
      }
      const dmg = num(p.damage, 200) * lvl(unit) * k;
      for (const e of eng.enemiesInRadius(unit.side, unit.x, unit.y, r)) {
        eng.dealDamage(e, isStructure(e) ? dmg * 0.3 : dmg, unit, { kind: 'ability' });
        if (e.alive && num(p.burnDps, 30) > 0) eng.applyStatus(e, 'burn', num(p.burnDuration, 3), { dps: num(p.burnDps, 30) * lvl(unit) * k * (e.isBoss ? 0.5 : 1), source: unit });
      }
      eng.emit('phoenixFlare', { unit, x: unit.x, y: unit.y, radius: r });
      return true;
    },
  });

  // ---------------------------------------------------------------- Dimensión Cuántica
  // flicker: cada `every` s se vuelve intocable e invulnerable durante `duration` s (sigue moviéndose y atacando).
  registerAbility('flicker', {
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'flicker');
      s.t = (s.t ?? num(p.firstAt, 2)) - dt;   // el temporizador sigue aunque esté aturdido (es cuántico)
      if (s.t > 0) return;
      s.t = num(p.every, 4);
      const d = num(p.duration, 0.8);
      eng.setFlag(unit, 'untargetable', 'flicker', true, d);
      eng.setFlag(unit, 'invulnerable', 'flicker', true, d);
      unit.flickerUntil = eng.state.time + d;
      eng.emit('flicker', { unit, x: unit.x, y: unit.y, duration: d });
    },
  });

  // gravity_aura: atrae a las tropas enemigas cercanas hacia el generador y las ralentiza.
  registerAbility('gravity_aura', {
    onSpawn(unit, eng, p) { unit.gravityR = num(p.radius, 4.5); },
    onTick(unit, eng, dt, p) {
      if (disabled(unit)) return;
      const r = num(p.radius, 4.5); const pull = num(p.pullSpeed, 0.7) * dt; const slow = num(p.slowPct, 0.2);
      // dps (opcional, 2.0 ajuste): la gravedad aprieta un poco: daño cada 0,5 s a los enemigos atrapados.
      const s = ab(unit, 'gravity_aura');
      let crush = false;
      if (num(p.dps, 0) > 0) { s.t = (s.t ?? 0.5) - dt; if (s.t <= 0) { s.t += 0.5; crush = true; } }
      for (const e of eng.entities()) {
        if (!e.alive || e.side === unit.side || isStructure(e) && !e.isBoss || e.kind === 'building') continue;
        if (e.burrowed || e.leap || e.pull || e.untargetable || e.statuses.bubble || e.statuses.stasis || e.deployTimer > 0) continue;
        if (e.air && p.affectsAir === false) continue;
        const d = dist(e, unit);
        if (d > r + (e.radius || 0) * 0.5) continue;
        if (slow > 0) eng.applyStatus(e, 'slow', 0.3, { pct: slow });
        if (crush) eng.dealDamage(e, num(p.dps, 0) * 0.5 * lvl(unit), unit, { kind: 'ability' });
        if (!e.alive) continue;
        if (e.isBoss || e.carrier || e.rooted || (e.mass ?? 4) > num(p.maxMass, 30)) continue;   // AW5: globos y brotes no se desplazan
        const tg = e.targetId != null ? eng.get(e.targetId) : null;
        if (e.attacking && tg && isStructure(tg)) continue;
        const stop = (unit.radius || 0.6) + (e.radius || 0.4) + 0.1;
        if (d <= stop) continue;
        const k = Math.min(pull, d - stop) / d;
        const nx = e.x + (unit.x - e.x) * k; const ny = e.y + (unit.y - e.y) * k;
        if (!e.air && !e.ignoreRiver && eng.layout.isRiverBlocked(nx, ny)) { if (!eng.layout.isRiverBlocked(nx, e.y)) e.x = nx; continue; }
        e.x = nx; e.y = ny;
      }
    },
  });

  // void_hop: cadena de saltos entre enemigos (cuando su objetivo cae, o cada `cooldown` s en combate). Luego desaparece un momento.
  function voidCandidates(unit, eng, prm, hitSet) {
    const out = [];
    for (const e of eng.entities()) {
      if (hitSet.has(e.id) || !canTarget(unit, e)) continue;
      if (isStructure(e) && !prm.structures) continue;
      const d = edgeDist(unit, e);
      if (d <= num(prm.hopRange, 5)) out.push([d + (e.taunt ? -100 : 0), e]);
    }
    out.sort(byDistId);
    return out;
  }
  voidCandidatesFor = voidCandidates;
  function startVoidChain(unit, eng, prm) {
    const s = ab(unit, 'void_hop');
    s.chain = true; s.hops = 0; unit.busy = true;
    voidHop(eng, { unit, prm, s, hitSet: new Set() });
  }
  registerAbility('void_hop', {
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'void_hop');
      if (s.chain) return;
      if (!disabled(unit)) s.cd = (s.cd ?? 0) - dt;
      if (unit.targetId != null) s.lastTarget = unit.targetId;
      if (s.triggerUntil && s.triggerUntil < eng.state.time) s.triggerUntil = 0;
      if (s.cd > 0 || disabled(unit) || unit.burrowed) return;
      if (!(s.triggerUntil || unit.attacking)) return;
      s.triggerUntil = 0;
      if (!voidCandidates(unit, eng, p, new Set()).length) return;
      startVoidChain(unit, eng, p);
    },
    // Su objetivo acaba de caer: salta al siguiente en cuanto el enfriamiento lo permita (ventana de 0,5 s).
    onAnyDeath(unit, victim, eng) {
      const s = ab(unit, 'void_hop');
      if (victim.id === s.lastTarget && victim.side !== unit.side) s.triggerUntil = eng.state.time + 0.5;
    },
    canUse(unit, eng, p) {
      if (unit.ab?.void_hop?.chain) return false;
      return voidCandidates(unit, eng, { ...paramsOf(unit, 'void_hop'), ...p }, new Set()).length > 0;
    },
    active(unit, eng, p) {
      const s = ab(unit, 'void_hop');
      if (s.chain) return false;
      const prm = { ...paramsOf(unit, 'void_hop'), ...p };
      if (!voidCandidates(unit, eng, prm, new Set()).length) return false;
      startVoidChain(unit, eng, prm);
      return true;
    },
  });

  // ---------------------------------------------------------------- Imperio de los Colosos
  // formation_guard: −damageReduction de daño (golpes y hechizos) con compañeros del mismo despliegue cerca.
  const formationCount = (unit, eng, p) => {
    let n = 0;
    for (const e of eng.entities()) {
      if (e === unit || !e.alive || e.side !== unit.side || e.kind !== 'unit') continue;
      if (p.sameCardOnly !== false && (unit.deployGroupId == null || e.deployGroupId !== unit.deployGroupId)) continue;
      if (dist(e, unit) <= num(p.radius, 1.8)) n++;
    }
    return n;
  };
  registerAbility('formation_guard', {
    onTick(unit, eng, dt, p) { unit.inFormation = formationCount(unit, eng, p) >= num(p.minAllies, 1); },
    onDamaged(unit, amount, eng, p, source, info = {}) {
      if (isTick(info)) return amount;
      if (formationCount(unit, eng, p) < num(p.minAllies, 1)) return amount;
      return amount * (1 - Math.max(0, Math.min(0.9, num(p.damageReduction, 0.3))));
    },
  });

  // deploy_slam: al terminar de desplegarse cae con un pisotón (daño, empuje y aturdimiento a los de tierra).
  registerAbility('deploy_slam', {
    onSpawn(unit, eng, p) {
      if (unit.isClone || !(unit.deployTimer > 0)) return;
      eng.telegraph({ x: unit.x, y: unit.y, radius: num(p.radius, 3), duration: unit.deployTimer, kind: 'slam', side: unit.side });
    },
    onDeployed(unit, eng, p) {
      const s = ab(unit, 'deploy_slam');
      if (unit.isClone || s.done) return;
      s.done = true;
      const r = num(p.radius, 3);
      const hits = eng.areaDamage(unit.side, unit.x, unit.y, r, num(p.damage, 250) * lvl(unit), { towerPct: num(p.towerPct, 0.3), source: unit, kind: 'ability', air: false });
      for (const e of hits) {
        if (!e.alive || isStructure(e)) continue;
        if (num(p.knockback, 1.5) > 0) eng.knockback(e, unit.x, unit.y, num(p.knockback, 1.5));
        if (num(p.stun, 0.5) > 0) eng.applyStatus(e, 'stun', num(p.stun, 0.5));
      }
      eng.emit('slam', { unit, x: unit.x, y: unit.y, radius: r });
      eng.emit('shake', { power: 0.6 });
    },
  });

  // ---------------------------------------------------------------- Reino de los Dioses
  // volley (activa): abanico de flechas perforantes; cada enemigo recibe solo una flecha.
  registerAbility('volley', {
    active(unit, eng, p, q) {
      const L = num(p.length, 11); const w = num(p.width, 0.6); const n = Math.max(1, Math.floor(num(p.arrows, 5)));
      const spread = (num(p.spreadDeg, 50) * Math.PI) / 180;
      let aim = null; let bd = Infinity;
      for (const e of eng.entities()) {
        if (!e.alive || e.side === unit.side || e.untargetable) continue;
        const d = dist(e, unit);
        if (d <= L && (d < bd || (d === bd && e.id < aim.id))) { bd = d; aim = e; }
      }
      const a0 = aim ? M.atan2(aim.y - unit.y, aim.x - unit.x) : (unit.side === 0 ? -Math.PI / 2 : Math.PI / 2);
      const angles = [];
      for (let i = 0; i < n; i++) angles.push(n === 1 ? a0 : a0 - spread / 2 + (spread * i) / (n - 1));
      const tg = unit.targets || ['ground'];
      const dmg = num(p.damage, 220) * lvl(unit) * (0.6 + 0.4 * Math.min(1, q));
      let hits = 0;
      for (const e of eng.entities()) {
        if (!e.alive || e.side === unit.side || e.untargetable) continue;
        if (e.air ? !tg.includes('air') : !(tg.includes('ground') || tg.includes('buildings'))) continue;
        const rr = (e.radius || 0) * 0.5;
        const hit = angles.some((a) => {
          const dx = M.cos(a); const dy = M.sin(a);
          const along = (e.x - unit.x) * dx + (e.y - unit.y) * dy;
          if (along < 0 || along > L) return false;
          return Math.abs((e.x - unit.x) * dy - (e.y - unit.y) * dx) <= w + rr;
        });
        if (!hit) continue;
        if (e.cloaked) eng.reveal(e, 1.5);
        eng.dealDamage(e, isStructure(e) ? dmg * num(p.towerDamagePct, 0.4) : dmg, unit, { kind: 'ability' });
        hits++;
      }
      unit.attackAnim = 1;
      eng.emit('volley', { unit, hits, lines: angles.map((a) => ({ fromX: unit.x, fromY: unit.y, toX: unit.x + M.cos(a) * L, toY: unit.y + M.sin(a) * L })) });
      return true;
    },
  });

  // mark_target: cada `every` s marca al enemigo preferido (estado vulnerable: recibe +X % de daño).
  registerAbility('mark_target', {
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'mark_target');
      if (disabled(unit)) return;
      s.t = (s.t ?? 1) - dt;
      if (s.t > 0) return;
      const range = num(p.range, 7);
      let best = null;
      const troops = []; const structs = [];
      for (const e of eng.entities()) {
        if (!touchable(unit, e)) continue;
        const d = edgeDist(unit, e);
        if (d > range) continue;
        (isStructure(e) ? structs : troops).push([d, e]);
      }
      if (troops.length) {
        if ((p.prefer || 'highestHp') === 'nearest') { troops.sort(byDistId); best = troops[0][1]; }
        else { troops.sort((a, b) => b[1].hp - a[1].hp || a[1].id - b[1].id); best = troops[0][1]; }
      } else if (structs.length) { structs.sort(byDistId); best = structs[0][1]; }
      if (!best) return;
      s.t = num(p.every, 4);
      eng.applyStatus(best, 'vulnerable', num(p.duration, 5), { pct: num(p.damageTakenPct, 0.25), structurePct: num(p.structurePct, 0.5), source: unit });
      unit.attackAnim = 1;
      eng.emit('mark', { unit, target: best, fromX: unit.x, fromY: unit.y, toX: best.x, toY: best.y });
    },
  });

  // ---------------------------------------------------------------- Abismo Eterno
  // pulse_aura: calambre en área cada `every` s (tierra y aire); descubre un momento a los invisibles tocados.
  registerAbility('pulse_aura', {
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'pulse_aura');
      if (disabled(unit)) return;
      s.t = (s.t ?? num(p.every, 1.5)) - dt;
      if (s.t > 0) return;
      s.t = num(p.every, 1.5);
      const hits = eng.enemiesInRadius(unit.side, unit.x, unit.y, num(p.radius, 1.5), { structures: !!p.structures });
      for (const e of hits) {
        if (e.cloaked) eng.reveal(e, 0.5);
        eng.dealDamage(e, num(p.damage, 35) * lvl(unit), unit, { kind: 'ability' });
      }
      eng.emit('pulse', { unit, x: unit.x, y: unit.y, radius: num(p.radius, 1.5), hits: hits.length });
    },
  });

  // ink_cloud: nube de tinta: los enemigos dentro quedan cegados (alcance × rangeMult; las torres también).
  registerAbility('ink_cloud', {
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'ink_cloud');
      if (disabled(unit)) return;
      s.t = (s.t ?? num(p.firstAt, 1)) - dt;
      if (s.t > 0) return;
      s.t = num(p.every, 7);
      const rm = num(p.rangeMult, 0.35);
      eng.addEffectZone({ x: unit.x, y: unit.y, radius: num(p.radius, 2.5), side: unit.side, duration: num(p.duration, 3.5), dps: 0, slowPct: 0,
        air: true, effect: 'ink', owner: unit.id, source: unit, onEnemy: { name: 'ab2.inkBlind', args: { rm } } });
      eng.emit('inkCloud', { unit, x: unit.x, y: unit.y, radius: num(p.radius, 2.5) });
    },
  });

  // sweep_beam: haz giratorio que daña y descubre (cloak y bajo tierra) a los enemigos dentro del sector.
  registerAbility('sweep_beam', {
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'sweep_beam');
      const r = num(p.radius, 6); const arc = (num(p.arcDeg, 45) * Math.PI) / 180;
      if (s.angle == null) {
        let near = null; let bd = Infinity;
        for (const e of eng.entities()) if (e.alive && e.side !== unit.side && !isStructure(e)) { const d = dist(e, unit); if (d < bd) { bd = d; near = e; } }
        s.angle = near ? M.atan2(near.y - unit.y, near.x - unit.x) : (unit.side === 0 ? -Math.PI / 2 : Math.PI / 2);
        s.acc = 0;
      }
      unit.beamR = r; unit.beamArc = arc;
      if (disabled(unit)) { unit.beamAngle = s.angle; return; }
      s.angle += (num(p.rotDegPerSec, 120) * Math.PI / 180) * dt;
      if (s.angle > Math.PI * 2) s.angle -= Math.PI * 2;
      unit.beamAngle = s.angle;
      s.acc += dt;
      while (s.acc >= 0.1) {
        s.acc -= 0.1;
        for (const e of eng.entities()) {
          if (!e.alive || e.side === unit.side || e.invulnerable) continue;
          // Estructuras: el haz no las daña (salvo structures), pero sí saca a la Bobina Sorpresa escondida (edificios 2.0, B4).
          const skipSt = isStructure(e) && !p.structures;
          if (skipSt && !e.popHidden) continue;
          const dx = e.x - unit.x; const dy = e.y - unit.y; const d = M.hypot(dx, dy);
          if (d > r + (e.radius || 0) * 0.5) continue;
          let da = M.atan2(dy, dx) - s.angle;
          da = M.atan2(M.sin(da), M.cos(da));
          if (Math.abs(da) > arc / 2) continue;
          if (p.reveal !== false && (e.cloaked || e.burrowed || e.popHidden)) eng.reveal(e, 2);
          if (skipSt || e.untargetable) continue;
          eng.dealDamage(e, num(p.dps, 110) * 0.1 * lvl(unit), unit, { kind: 'beam' });
        }
      }
    },
  });

  // dive_emerge: nada bajo tierra (cruza el río por debajo) y sale con un géiser al acercarse un enemigo.
  registerAbility('dive_emerge', {
    onSpawn(unit, eng) { if (!unit.isClone) { eng.burrow(unit, { controlled: false }); ab(unit, 'dive_emerge').idle = 0; } },
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'dive_emerge');
      const er = num(p.emergeRadius, 2.5);
      if (unit.burrowed) {
        unit.tickSpeedMult *= num(p.diveSpeedMult, 1.3);
        let any = false;
        for (const e of eng.entities()) {
          if (!e.alive || e.side === unit.side || e.air || e.untargetable) continue;
          if (edgeDist(unit, e) <= er) { any = true; break; }
        }
        if (!any) return;
        eng.surface(unit);
        const hits = eng.areaDamage(unit.side, unit.x, unit.y, er, num(p.emergeDamage, 300) * lvl(unit), { towerPct: num(p.towerPct, 0.3), source: unit, kind: 'ability', air: false });
        for (const e of hits) if (e.alive && !isStructure(e) && num(p.knockback, 1.5) > 0) eng.knockback(e, unit.x, unit.y, num(p.knockback, 1.5));
        s.surfaceT = num(p.surfaceTime, 4); s.idle = 0;
        unit.attackCd = Math.min(unit.attackCd, 0.3);
        eng.emit('geyser', { unit, x: unit.x, y: unit.y, radius: er, hits: hits.length });
        eng.emit('shake', { power: 0.5 });
        return;
      }
      if (unit.isClone) return;
      s.surfaceT = (s.surfaceT ?? 0) - dt;
      const tg = unit.targetId != null ? eng.get(unit.targetId) : null;
      if (unit.attacking && tg && isStructure(tg)) { s.idle = 0; return; }   // frente a una estructura no se sumerge
      let near = false;
      for (const e of eng.entities()) if (e.alive && e.side !== unit.side && !e.air && dist(e, unit) <= 3 + (e.radius || 0)) { near = true; break; }
      s.idle = near ? 0 : (s.idle || 0) + dt;
      if (s.surfaceT <= 0 && s.idle >= num(p.diveCooldown, 2) && !disabled(unit)) {
        eng.burrow(unit, { controlled: false });
        eng.emit('dive', { unit, x: unit.x, y: unit.y });
      }
    },
    onSurface(unit, eng, p, o = {}) { if (o.revealed || o.kind === 'ability') { const s = ab(unit, 'dive_emerge'); s.surfaceT = num(p.surfaceTime, 4); s.idle = 0; } },
  });

  // ---------------------------------------------------------------- Trono de los Campeones
  // focus_fire: más daño por cada OTRO aliado (tropas y torres) que apunta al mismo enemigo.
  registerAbility('focus_fire', {
    onAttack(unit, target, eng, p, hit) {
      if (!target) return;
      let n = 0;
      for (const e of eng.entities()) if (e !== unit && e.alive && e.side === unit.side && e.targetId === target.id) n++;
      const bonus = Math.min(num(p.maxBonus, 0.4), n * num(p.bonusPctPerAlly, 0.2));
      if (bonus > 0) { hit.damage *= 1 + bonus; hit.focus = bonus; eng.emit('focusFire', { unit, target, bonus }); }
    },
  });

  // riposte: cada N golpes cuerpo a cuerpo recibidos, para el golpe y devuelve el doble al atacante.
  registerAbility('riposte', {
    onDamaged(unit, amount, eng, p, source, info = {}) {
      if (isTick(info) || info.kind === 'spell' || info.reflected) return amount;
      if (p.meleeOnly !== false && !info.melee) return amount;
      const s = ab(unit, 'riposte');
      s.n = (s.n || 0) + 1;
      if (s.n % Math.max(1, Math.floor(num(p.every, 3))) !== 0) return amount;
      if (source && source.alive && source.side !== unit.side && source.statuses) {
        eng.dealDamage(source, amount * num(p.damageMult, 2), unit, { kind: 'riposte', reflected: true, noReflect: true });
      }
      unit.attackAnim = 1;
      eng.emit('parry', { unit, x: unit.x, y: unit.y });
      return 0;
    },
  });

  // slow_stack: cada golpe ralentiza más (hasta maxPct; jefes la mitad) al objetivo y a los alcanzados por el splash.
  registerAbility('slow_stack', {
    onAfterAttack(unit, target, eng, p) {
      if (!target) return;
      const list = [target];
      if (unit.splashRadius > 0) for (const e of eng.enemiesInRadius(unit.side, target.x, target.y, unit.splashRadius, { air: true })) if (e !== target) list.push(e);
      for (const e of list) {
        if (!e.alive) continue;
        const maxPct = num(p.maxPct, 0.6) * (e.isBoss ? 0.5 : 1);
        const cur = e.statuses.slow?.pct || 0;
        const pct = Math.min(maxPct, cur + num(p.perHit, 0.15));
        eng.applyStatus(e, 'slow', num(p.duration, 3), { pct });
        e.timeSlow = { pct, until: eng.state.time + num(p.duration, 3) };
      }
      eng.emit('timeSlow', { unit, target, x: target.x, y: target.y });
    },
  });

  // chrono_rewind: una vez, al bajar de threshold (o ante un golpe mortal) vuelve a la vida de hace rewindSeconds s.
  registerAbility('chrono_rewind', {
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'chrono_rewind');
      s.buf ||= [[eng.state.time, unit.hp]];
      s.acc = (s.acc || 0) + dt;
      if (s.acc < 0.5) return;
      s.acc -= 0.5;
      s.buf.push([eng.state.time, unit.hp]);
      const keep = eng.state.time - num(p.rewindSeconds, 4) - 0.6;
      while (s.buf.length > 2 && s.buf[1][0] <= keep) s.buf.shift();
    },
    onDamaged(unit, amount, eng, p) {
      const s = ab(unit, 'chrono_rewind');
      if ((s.used && p.once !== false) || unit.isClone || unit.statuses.polymorph) return amount;
      const eff = Math.round(Math.max(0, amount - (unit.shield || 0)));
      const after = unit.hp - eff;
      if (after / unit.maxHp >= num(p.threshold, 0.3)) return amount;
      s.used = true;
      const target = eng.state.time - num(p.rewindSeconds, 4);
      let past = unit.hp;
      for (const [t, hp] of s.buf || []) { if (t <= target + 0.26) past = hp; else break; }
      if (s.buf?.length && s.buf[0][0] > target + 0.26) past = s.buf[0][1];
      const H = Math.max(1, Math.round(Math.min(Math.max(past, after), unit.maxHp * num(p.maxHpPct, 0.7))));
      eng.cleanse(unit);
      unit.hp = H + eff;
      eng.emit('rewind', { unit, x: unit.x, y: unit.y, hp: H });
      return amount;
    },
  });
}

export const ABILITY_IDS_2_0 = ['hook_pull', 'trail_zone', 'bubble_hit', 'devour_growth', 'devour', 'armor', 'flank_strike', 'tunnel_deploy', 'ricochet',
  'cleanse', 'phase_walk', 'ghost_respawn', 'river_leap', 'charged_strike', 'storm_capacitor', 'crystal_stasis', 'split_shot', 'avenge',
  'convert_on_kill', 'mimic', 'triage_heal', 'egg_rebirth', 'phoenix_flare', 'flicker', 'gravity_aura', 'void_hop', 'formation_guard',
  'deploy_slam', 'volley', 'mark_target', 'pulse_aura', 'ink_cloud', 'sweep_beam', 'dive_emerge', 'focus_fire', 'riposte', 'slow_stack', 'chrono_rewind'];

// ------------------------------------------------------------------------------------------------ acciones con nombre
// Online (ARCHITECTURE §7.3): lo que antes eran closures programadas. Mismo código y mismo orden que antes.
registerNamed('ab2.hookPull', (eng, { t, unit, p }) => {
  if (!t.alive || t.removed || !unit.alive || t.statuses.bubble || t.statuses.stasis || t.burrowed || t.untargetableByUnits) return;
  const dx = t.x - unit.x; const dy = t.y - unit.y; const d = M.hypot(dx, dy) || 1;
  const k = num(p.pullTo, 1.2) + (unit.radius || 0.4);
  const pt = eng.layout.clampToField({ x: unit.x + (dx / d) * k, y: unit.y + (dy / d) * k }, t.radius || 0.4);
  t.pull = { tx: pt.x, ty: pt.y, speed: 14, stun: num(p.stun, 0.4), by: unit.id };
  t.attacking = false; t.targetId = null;
});
registerNamed('ab2.ghostRespawn', (eng, { def, side, bx, by, level, p }) => {
  if (eng.state.ended) return;
  const u = eng.spawnUnit(def, side, bx, by, { level, deploy: false });
  if (!u) return;
  u.respawned = true;
  u.hp = Math.max(1, Math.round(u.maxHp * num(p.hpPct, 0.5)));
  eng.emit('respawn', { unit: u, x: u.x, y: u.y });
});
registerNamed('ab2.chargedBolt', (eng, { unit, s, i, n, dmg, p }) => {
  if (!unit.alive) { s.bursting = false; return; }
  let tg = unit.targetId != null ? eng.get(unit.targetId) : null;
  if (!tg || !tg.alive || !canTarget(unit, tg) || edgeDist(unit, tg) > effRange(unit)) {
    tg = null; let bd = Infinity;
    for (const e of eng.entities()) { if (!canTarget(unit, e)) continue; const d = edgeDist(unit, e); if (d <= effRange(unit) && d < bd) { bd = d; tg = e; } }
  }
  if (tg) {
    unit.attackAnim = 1;
    eng.emit('bolt', { unit, fromX: unit.x, fromY: unit.y - 1.2, toX: tg.x, toY: tg.y, last: i === n - 1 });
    eng.dealDamage(tg, dmg, unit, { kind: 'ability' });
    if (i === n - 1 && tg.alive && !isStructure(tg)) eng.applyStatus(tg, 'stun', num(p.stun, 0.5));
  }
  if (i === n - 1) { s.bursting = false; unit.attackCd = Math.max(unit.attackCd, unit.hitSpeed || 1); }
});
registerNamed('ab2.eggHatch', (eng, { egg, def, side, level, p }) => {
  if (!egg.alive || egg.removed || eng.state.ended) return;
  const x = egg.x; const y = egg.y;
  eng.removeQuiet(egg);
  const f = eng.spawnUnit(def, side, x, y, { level, deploy: false });
  if (!f) return;
  f.reborn = true;
  f.hp = Math.max(1, Math.round(f.maxHp * num(p.rebornHpPct, 0.6)));
  eng.emit('rebirth', { unit: f, x, y });
});
registerNamed('ab2.inkBlind', (eng, { rm }, e) => eng.applyStatus(e, 'blind', 0.55, { rangeMult: rm }));
// void_hop: cadena de saltos del Caminante del Vacío (la cadena entera vive en { unit, prm, s, hitSet }).
function voidEnd(eng, { unit, prm, s }) {
  s.chain = false; unit.busy = false;
  s.cd = num(prm.cooldown, 6);
  unit.targetId = null; unit.attackCd = Math.max(unit.attackCd, 0.3);
  if (s.hops > 0) {
    const va = num(prm.vanishAfter, 1.5);
    eng.setFlag(unit, 'untargetable', 'vanish', true, va);
    unit.vanishUntil = eng.state.time + va;
    eng.emit('voidVanish', { unit, x: unit.x, y: unit.y, duration: va });
  }
}
function voidHop(eng, a) {
  const { unit, prm, s, hitSet } = a;
  if (!unit.alive || unit.removed) { s.chain = false; unit.busy = false; return; }
  if (disabled(unit)) return voidEnd(eng, a);   // freeze/stun cancela la cadena
  const c = voidCandidatesFor(unit, eng, prm, hitSet);
  if (!c.length) return voidEnd(eng, a);
  const t = c[0][1];
  const ang = M.atan2(unit.y - t.y, unit.x - t.x);
  const fromX = unit.x; const fromY = unit.y;
  const L = eng.layout;
  const pos = L.clampToField({ x: t.x + M.cos(ang) * ((t.radius || 0.4) + (unit.radius || 0.4) + 0.1), y: t.y + M.sin(ang) * ((t.radius || 0.4) + (unit.radius || 0.4) + 0.1) }, unit.radius || 0.4);
  if (!unit.air && L.isRiverBlocked(pos.x, pos.y)) pos.y = pos.y < 16 ? 14.9 : 17.1;
  unit.x = unit.px = pos.x; unit.y = unit.py = pos.y;
  unit.dirX = t.x >= unit.x ? 1 : -1; unit.attackAnim = 1;
  hitSet.add(t.id); s.hops++;
  eng.emit('voidHop', { unit, fromX, fromY, toX: unit.x, toY: unit.y, target: t, n: s.hops });
  const dmg = unit.damage * (1 + (unit.auraDamage || 0)) * (unit.dmgMult || 1) * num(prm.hopDamageMult, 1.5);
  eng.dealDamage(t, dmg, unit, { kind: 'ability', crit: true });
  if (s.hops >= Math.floor(num(prm.maxHops, 3))) return voidEnd(eng, a);
  eng.scheduleAction(num(prm.hopDelay, 0.3), 'ab2.voidHop', a);
}
registerNamed('ab2.voidHop', voidHop);
