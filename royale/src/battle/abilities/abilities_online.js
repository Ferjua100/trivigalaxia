// =====================================================================================================================
// 3.3 — Cartas exclusivas del Camino Online Clásico (design/online_road/CARDS_SPEC.md). Solo las mecánicas que no existían:
//   echo_hit   (Mago del Eco): cada `every` ataques, el golpe hace «eco» y alcanza también a OTRO enemigo cercano al objetivo
//              (el más cercano dentro de `range` casillas) con `pct` del daño de ese golpe.
//   crown_fury (Dragón Duelista): +`pctPerTower` de daño por cada torre enemiga que su bando ya ha derribado en la partida,
//              hasta +`maxBonus`.
// El resto de las cartas nuevas usa mecánicas que ya había: death_damage (Globo Bombástico), spell.zone con ralentización
// (Nube Multiplicadora), splashRadius + meteor activo (Princesa Estrella), knockback activo (Dragón Duelista).
// Deterministas: sin azar; empates por id; estado por unidad en unit.ab (sin funciones: válido online).
// =====================================================================================================================
import { canTarget } from '../targeting.js';
import { M } from '../detMath.js';

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const ab = (unit, id) => (unit.ab[id] ||= {});

/** Bonus de crown_fury para un bando (0..maxBonus). Puro: lo usan la habilidad, la ficha y las pruebas. */
export function crownFuryBonus(towersDestroyed, p = {}) {
  const n = Math.max(0, Math.floor(num(towersDestroyed, 0)));
  return Math.max(0, Math.min(num(p.maxBonus, 0.5), n * num(p.pctPerTower, 0.25)));
}

export function installOnline(registerAbility) {
  registerAbility('echo_hit', {
    onAfterAttack(unit, target, eng, p, hit) {
      if (!target || !hit || hit.secondary) return;
      const s = ab(unit, 'echo_hit');
      s.n = (s.n || 0) + 1;
      if (s.n % Math.max(1, Math.floor(num(p.every, 3))) !== 0) return;
      const range = num(p.range, 3.5);
      let best = null; let bd = Infinity;
      for (const e of eng.entities()) {
        if (e === target || e.id === target.id || !canTarget(unit, e)) continue;
        const d = M.hypot(e.x - target.x, e.y - target.y);
        if (d <= range && (d < bd || (d === bd && e.id < best.id))) { bd = d; best = e; }
      }
      if (!best) return;
      eng.emit('beam', { kind: unit.projectile || 'magic', fromX: target.x, fromY: target.y, toX: best.x, toY: best.y });
      eng.emit('echo', { unit, fromX: target.x, fromY: target.y, toX: best.x, toY: best.y, x: best.x, y: best.y });
      eng.dealDamage(best, hit.damage * Math.max(0, Math.min(1, num(p.pct, 0.6))), unit, { kind: 'echo' });
    },
  });

  registerAbility('crown_fury', {
    onAttack(unit, target, eng, p, hit) {
      const pl = eng.state?.players?.[unit.side];
      const bonus = crownFuryBonus(pl?.towersDestroyed, p);
      if (bonus <= 0) return;
      hit.damage *= 1 + bonus;
      hit.fury = bonus;
      const s = ab(unit, 'crown_fury');
      // Aviso visual solo cuando el bonus sube (no en cada golpe).
      if ((s.shown || 0) < bonus) { s.shown = bonus; eng.emit('crownFury', { unit, x: unit.x, y: unit.y, bonus }); }
    },
  });
}

export const ABILITY_IDS_ONLINE = ['echo_hit', 'crown_fury'];
