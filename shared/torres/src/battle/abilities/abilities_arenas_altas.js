// =====================================================================================================================
// 3.8 — Cartas nuevas de las arenas 9–20 (design/cards_arenas_altas/SPEC.md §3). Solo las 4 mecánicas que no existían:
//   color_shift  (Alebrije Arcoíris): cambia de color cada `every` s en orden fijo (`order`): en rojo pega más, en azul
//                frena al que golpea y en verde cura a las tropas aliadas cercanas. Sin azar.
//   guard_aura   (Generala Égida): las TROPAS aliadas a ≤ `radius` reciben `damageReduction` menos de daño (no el veneno,
//                la quemadura ni el daño reflejado). El motor reparte target.auraGuard cada tick en una pasada propia (antes de las habilidades) y lo aplica en dealDamage.
//   combo_strike (Leona Coronada): golpes ×mults[0], ×mults[1], ×mults[2]…; el último del combo salpica; se reinicia
//                tras `resetAfter` s sin golpear. Sin azar.
//   dice_roll    (Dado Saltarín): cada golpe tira un dado de `faces` caras con el rng del motor; daño × la cara.
// Deterministas: tiempo del motor, eng.rng y orden de eng.entities(); estado por unidad en unit.ab (sin funciones: válido
// online). Si ninguna unidad las lleva, no se ejecuta nada de esto: una batalla sin estas cartas es idéntica.
// =====================================================================================================================
import { canTarget, isStructure } from '../targeting.js';

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const ab = (unit, id) => (unit.ab[id] ||= {});
const lvl = (u) => u.lvlMult || 1;

export const COLOR_PHASES = ['red', 'blue', 'green'];
/** Fase de color a los `t` segundos de vida (puro: lo usan la habilidad, la ficha y las pruebas). */
export function colorPhaseAt(t, p = {}) {
  const order = Array.isArray(p.order) && p.order.length ? p.order.filter((c) => COLOR_PHASES.includes(c)) : COLOR_PHASES;
  const list = order.length ? order : COLOR_PHASES;
  const every = Math.max(0.5, num(p.every, 4));
  return list[Math.floor(Math.max(0, num(t, 0)) / every + 1e-9) % list.length];
}
/** Multiplicador del golpe n.º `n` (0, 1, 2…) del combo. Puro. */
export function comboMult(n, p = {}) {
  const mults = Array.isArray(p.mults) && p.mults.length ? p.mults : [1, 2, 3];
  const i = ((Math.floor(num(n, 0)) % mults.length) + mults.length) % mults.length;
  return Math.max(0, num(mults[i], 1));
}
/** Cara del dado (1..faces) para un número aleatorio r en [0, 1). Puro. */
export function diceFace(r, p = {}) {
  const faces = Math.max(1, Math.min(12, Math.floor(num(p.faces, 6))));
  return Math.max(1, Math.min(faces, 1 + Math.floor(Math.max(0, num(r, 0)) * faces)));
}
/** Tope de la reducción de daño de guard_aura (dos generalas no se suman: vale la mayor, y nunca más del 60 %). */
export const GUARD_AURA_MAX = 0.6;

export function installArenasAltas(registerAbility) {
  registerAbility('color_shift', {
    onSpawn(unit, eng, p) { const s = ab(unit, 'color_shift'); s.t = 0; s.heal = 0; unit.colorPhase = colorPhaseAt(0, p); },
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'color_shift');
      s.t = (s.t || 0) + dt;
      const phase = colorPhaseAt(s.t, p);
      if (phase !== unit.colorPhase) {
        unit.colorPhase = phase; s.heal = 0;
        eng.emit('colorShift', { unit, phase, x: unit.x, y: unit.y });
      }
      if (phase !== 'green') return;
      s.heal = (s.heal || 0) + dt;
      if (s.heal < 1) return;
      s.heal -= 1;
      const g = p.green || {};
      const amt = num(g.healPerSec, 60) * lvl(unit);
      const r = num(g.radius, 3.5);
      let any = false;
      for (const a of eng.alliesInRadius(unit.side, unit.x, unit.y, r)) {
        if (a === unit || a.kind !== 'unit' || a.hp >= a.maxHp) continue;
        if (eng.heal(a, amt, unit) > 0) any = true;
      }
      if (any) eng.emit('aura', { unit, kind: 'heal', radius: r });
    },
    onAttack(unit, target, eng, p, hit) {
      const phase = unit.colorPhase || colorPhaseAt(ab(unit, 'color_shift').t || 0, p);
      if (phase === 'red') hit.damage *= 1 + Math.max(0, num(p.red?.damagePct, 0.4));
      else if (phase === 'blue' && target?.alive) eng.applyStatus(target, 'slow', num(p.blue?.duration, 2), { pct: Math.min(0.9, num(p.blue?.slowPct, 0.35)), source: unit });
    },
  });

  registerAbility('guard_aura', {
    // El reparto lo hace el motor (updateEntities) en una pasada propia antes de las habilidades, para que no dependa del
    // orden de despliegue; aquí solo se anotan el radio y el porcentaje.
    onSpawn(unit, eng, p) {
      unit.guardAura = num(p.radius, 4);
      unit.guardAuraPct = Math.max(0, Math.min(GUARD_AURA_MAX, num(p.damageReduction, 0.25)));
      unit.guardAuraSelf = !!p.includeSelf;
    },
  });

  registerAbility('combo_strike', {
    onAttack(unit, target, eng, p, hit) {
      const s = ab(unit, 'combo_strike');
      const mults = Array.isArray(p.mults) && p.mults.length ? p.mults : [1, 2, 3];
      const now = eng.state.time;
      if (s.last != null && now - s.last > num(p.resetAfter, 3)) s.n = 0;
      const n = (s.n || 0) % mults.length;
      const mult = comboMult(n, p);
      hit.damage *= mult;
      const last = n === mults.length - 1;
      const r = num(p.finisherSplash, 0);
      if (last && r > 0 && target) {
        const dmg = hit.damage * 0.5;
        for (const e of eng.enemiesInRadius(unit.side, target.x, target.y, r)) {
          if (e === target || e.id === target.id || isStructure(e) || !canTarget(unit, e)) continue;
          eng.dealDamage(e, dmg, unit, { melee: true, kind: 'melee' });
        }
        eng.emit('splash', { x: target.x, y: target.y, radius: r, side: unit.side, kind: 'melee' });
      }
      unit.comboStep = n + 1;
      eng.emit('combo', { unit, step: n + 1, mult, last, x: target?.x ?? unit.x, y: target?.y ?? unit.y });
      s.n = (n + 1) % mults.length;
      s.last = now;
    },
  });

  registerAbility('dice_roll', {
    onAttack(unit, target, eng, p, hit) {
      const face = diceFace(eng.rng.next(), p);
      hit.damage *= face;
      unit.diceFace = face;
      eng.emit('dice', { unit, face, x: target?.x ?? unit.x, y: target?.y ?? unit.y });
    },
  });
}

export const ABILITY_IDS_ARENAS_ALTAS = ['color_shift', 'guard_aura', 'combo_strike', 'dice_roll'];
