// =====================================================================================================================
// 2.0 «Edificios por las arenas» — mecánicas nuevas de los 14 edificios (design/update_2_0/buildings/abilities_buildings.md).
// popup_hide (Bobina Sorpresa), lob_shot (Pirámide Lanzadora), energy_pump (Molino de la Tormenta). Las extensiones
// meteor.passive (Templo de las Estrellas) y slow_aura.pulse (Reloj de Arena) viven junto a meteor/slow_aura en index.js.
// Deterministas: solo temporizadores y distancias (sin rng). Se registran desde abilities/index.js.
// =====================================================================================================================
import { edgeDist, canTarget } from '../targeting.js';

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const ab = (unit, id) => (unit.ab[id] ||= {});
// Aturdido, congelado, en burbuja o en stasis: las habilidades «pausadas» no avanzan.
export const pausedBy = (u) => !!(u.statuses.freeze || u.statuses.stun || u.statuses.bubble || u.statuses.stasis);

// ---------------------------------------------------------------- popup_hide
// Fases: up → sinking (sinkTime, aún atacable) → hidden (untargetable + dormant: nadie la apunta, los hechizos no la tocan)
// → rising (popUpTime, ya atacable; no dispara hasta terminar de subir) → up. Sale cuando un enemigo atacable entra en su
// alcance; se esconde tras hideAfter s sin enemigos. La revelación (Tormenta de Arena, Faro) la saca revealFor s.
export const POPUP_DEFAULTS = { hideAfter: 1.5, popUpTime: 0.5, sinkTime: 0.3, revealFor: 2 };
function enemyInReach(unit, eng) {
  for (const e of eng.entities()) {
    if (e.side === unit.side || !canTarget(unit, e)) continue;
    if (edgeDist(unit, e) <= (unit.range || 0)) return true;
  }
  return false;
}
function setPopPhase(unit, eng, s, phase, p) {
  const prev = s.phase;
  s.phase = phase; unit.popPhase = phase; unit.popPhaseAt = eng.state.time;
  const hidden = phase === 'hidden';
  eng.setFlag(unit, 'untargetable', 'popup', hidden);
  unit.popHidden = hidden;
  unit.dormant = hidden;
  if (hidden) { unit.targetId = null; unit.attacking = false; }
  if (phase === 'rising') {
    s.t = num(p.popUpTime, POPUP_DEFAULTS.popUpTime);
    unit.popTotal = s.t;
    unit.attackCd = Math.max(unit.attackCd || 0, s.t);
    eng.emit('popUp', { unit, x: unit.x, y: unit.y, duration: s.t, forced: s.forced > eng.state.time });
  } else if (phase === 'sinking') {
    s.t = num(p.sinkTime, POPUP_DEFAULTS.sinkTime);
    unit.popTotal = s.t;
    eng.emit('popSink', { unit, x: unit.x, y: unit.y, duration: s.t });
  } else if (phase === 'up') s.idle = 0;
  else if (hidden && prev) eng.emit('popHidden', { unit, x: unit.x, y: unit.y });
}
function popupTick(unit, eng, dt, p) {
  const s = ab(unit, 'popup_hide');
  if (!s.phase) setPopPhase(unit, eng, s, 'up', p);
  // Congelada/aturdida: no cambia de fase (si estaba escondida, sigue inmune) y los temporizadores se paran.
  if (pausedBy(unit)) return;
  const forced = (s.forced || 0) > eng.state.time;
  const seen = forced || enemyInReach(unit, eng);
  switch (s.phase) {
    case 'hidden':
      if (seen) setPopPhase(unit, eng, s, 'rising', p);
      break;
    case 'rising':
      s.t -= dt;
      if (s.t <= 0) setPopPhase(unit, eng, s, 'up', p);
      break;
    case 'sinking':
      if (seen) { setPopPhase(unit, eng, s, 'rising', p); break; }
      s.t -= dt;
      if (s.t <= 0) setPopPhase(unit, eng, s, 'hidden', p);
      break;
    default:   // up
      if (seen) s.idle = 0;
      else {
        s.idle = (s.idle || 0) + dt;
        if (s.idle >= num(p.hideAfter, POPUP_DEFAULTS.hideAfter)) setPopPhase(unit, eng, s, 'sinking', p);
      }
  }
}
/** B4: saca a la bobina escondida (o que se estaba escondiendo) y la mantiene fuera `revealFor` s. */
export function popupForceUp(unit, eng, p = {}, dur = null) {
  const s = ab(unit, 'popup_hide');
  const keep = Math.max(num(p.revealFor, POPUP_DEFAULTS.revealFor), num(dur, 0));
  s.forced = Math.max(s.forced || 0, eng.state.time + keep);
  if (s.phase === 'hidden' || s.phase === 'sinking') setPopPhase(unit, eng, s, 'rising', p);
}

export function installBuildings(registerAbility) {
  registerAbility('popup_hide', {
    onDeployed(unit, eng, p) { const s = ab(unit, 'popup_hide'); if (!s.phase) setPopPhase(unit, eng, s, 'up', p); },
    onTick: popupTick,
    onReveal(unit, eng, p, dur) { popupForceUp(unit, eng, p, dur); },
  });

  // -------------------------------------------------------------- lob_shot
  // Zona muerta (unit.minRange, B1) y piedra en parábola a la posición del objetivo (battleEngine → lobAttack).
  registerAbility('lob_shot', {
    onSpawn(unit, eng, p) {
      unit.minRange = Math.max(0, num(p.minRange, 3));
      unit.lobShot = { flightTime: num(p.flightTime, 1.1), towerPct: num(p.towerPct, 0.5), marker: p.marker !== false, shots: 0 };
    },
  });

  // -------------------------------------------------------------- energy_pump
  // +amount de energía cada `every` s (la primera a `firstAt`). Con la energía llena guarda hasta bankMax y lo da en cuanto
  // hay hueco. Pausado congelado/aturdido. Al caer, el banco se pierde.
  registerAbility('energy_pump', {
    onTick(unit, eng, dt, p) {
      const s = ab(unit, 'energy_pump');
      if (s.t == null) { s.t = num(p.firstAt, 6); s.bank = 0; }
      const every = Math.max(0.5, num(p.every, 7));
      unit.pumpEvery = every;
      if (pausedBy(unit)) { unit.pumpPaused = true; return; }
      unit.pumpPaused = false;
      if (s.bank > 0) s.bank -= eng.addElixir(unit.side, s.bank, { source: unit, kind: 'bank' });
      if (s.bank < 1e-6) s.bank = 0;
      s.t -= dt;
      if (s.t <= 0) {
        s.t += every;
        const amt = num(p.amount, 1);
        const got = eng.addElixir(unit.side, amt, { source: unit, kind: 'pump' });
        const rest = amt - got;
        if (rest > 1e-6) {
          const before = s.bank;
          s.bank = Math.min(Math.max(0, num(p.bankMax, 1)), s.bank + rest);
          if (s.bank > before) eng.emit('pumpBank', { unit, side: unit.side, x: unit.x, y: unit.y, bank: s.bank });
        }
        unit.attackAnim = 1;
      }
      unit.pumpIn = s.t; unit.pumpBank = s.bank;
    },
  });
}

export const ABILITY_IDS_BUILDINGS = ['popup_hide', 'lob_shot', 'energy_pump'];
