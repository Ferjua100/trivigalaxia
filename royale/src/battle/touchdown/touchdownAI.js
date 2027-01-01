// 3.0 Touchdown Royale: IA del rival (TOUCHDOWN_SPEC.md §6). Misma interfaz que los demás controladores
// ({side, attach(eng), update(eng, dt)}); se ejecuta dentro del tick del motor, determinista y con su propio rng.
//
// Las cartas NO cambian: la IA solo decide QUÉ carta jugar, DÓNDE y CUÁNDO, igual que un jugador. No usa poderes (los
// lanza autoAbility), no lee la energía, la mano, la cola ni el orden del mazo del rival, ni el rng del motor. Sí lee lo
// que un jugador ve: las entidades (posición, vida, carta), su propia ficha, las reglas, el reloj, el marcador público
// (modeData.score) y el contador público de energía gastada del rival (elixirSpent, como la IA clásica).
//
// Estrategia (cada prof.think · [0.8, 1.2] s, solo mientras modeData.phase === 'play'):
//   1. Amenazas: tropas enemigas; eta = distancia a MI línea / velocidad; peligro si alguna eta < defendEta o hay tropas
//      en mi mitad. Se agrupan por columnas de 3 casillas.
//   2. Defensa (tras prof.reaction, con prof.skip de despiste): columna más peligrosa; carta que mejor contrarresta (con
//      probabilidad prof.counter) colocada en el camino del que va primero; hechizos sobre grupos; último recurso si llega.
//   3. Ataque sin peligro: con energía ≥ pushAt, castigando un gasto grande del rival o para no desbordar; por la columna
//      más débil del rival; tanque detrás + apoyo; rápidas en el medio; «a cualquier sitio» en la franja legal más honda.
//   4. Marcador y reloj: ganando al final, juega seguro; perdiendo al final, ataca antes.
//   5. Ninguna carta se queda atascada en la mano (> 30 s → se juega en cuanto se pueda).
import { createRng } from '../../core/rng.js';
import {
  profileForSkill, SKILL_OF, isAntiAir, isTank, isRanged, isSplash, dps, isDefensiveOnly, isAnywhere, spellPower,
  isSupportSpell, woundedClusterFor, isPump, isHealBuilding, isPulseDecoy,
} from '../ai.js';
import { anywhereOf, checkDeploy, legalAnywherePoint, isTunnelCard, openPortals, portalEligible } from '../anywhere.js';
import { bestCluster, isStructure } from '../targeting.js';
import { TD_FIELD, TD_MIDLINE, ownLineFor, clampToRects, distToScore } from './field.js';
import { levelMult } from '../entities.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const BAND = 3;                         // ancho (casillas) de una columna de juego
const BANDS = [1.5, 4.5, 7.5, 10.5, 13.5, 16.5];
const spellOf = (d) => d?.stats?.spell || d?.spell || {};
const targetsOf = (d) => (Array.isArray(d?.targets) && d.targets.length ? d.targets : ['ground']);
const buildingsOnly = (d) => { const t = targetsOf(d); return t.includes('buildings') && !t.includes('ground') && !t.includes('air'); };
const SPEED_TILES = { slow: 0.75, medium: 1.0, fast: 1.5, veryFast: 2.0 };
const defSpeed = (d) => { const s = d?.stats?.speed; return typeof s === 'number' ? s : SPEED_TILES[s] ?? 1; };
const isGenerator = (d) => !!d && d.type === 'building' && !((d.stats?.damage || 0) > 0)
  && (d.abilities || []).some((a) => /spawn|summon|nest|factory/i.test(a.id || ''));

/** Etiqueta de dificultad (§6): < 0.35 «Fácil», < 0.75 «Normal», si no «Difícil». */
export function difficultyLabel(skill) {
  const s = Number(skill) || 0;
  return s < 0.35 ? 'Fácil' : s < 0.75 ? 'Normal' : 'Difícil';
}

/** Parámetros propios de Touchdown que dependen de la habilidad (lógica pura). */
export function touchdownTuning(skill) {
  const s = clamp(Number(skill) || 0, 0, 1);
  const L = (a, b) => a + (b - a) * s;
  return {
    defendEta: L(7, 11),            // s: una tropa enemiga que llegaría antes a mi línea es peligro
    heavyEta: L(6, 14),             // s de más para ver venir a un tanque o a un «solo edificios» (lentos pero seguros)
    lastDitchEta: 2.5,              // s: último recurso
    punish: s >= 0.5,               // atacar cuando el rival acaba de gastar mucho
    economy: s >= 0.5,              // no gastar si mis tropas ya frenan la amenaza
    stuckSec: 30,                   // anti-acaparar: carta que lleva tanto en la mano sale en cuanto se pueda
    // Ronda 2 de QA: una amenaza que llega pronto (jabalí suelto) no da tiempo a la reacción clásica. Las IA hábiles
    // reaccionan antes y piensan más a menudo mientras hay peligro; la novata sigue igual de lenta.
    urgentEta: 8,                   // s: amenaza «urgente»
    urgentReaction: s >= 0.5 ? 0.35 : 1,  // multiplica prof.reaction ante una amenaza urgente
    dangerThink: s >= 0.5 ? L(0.7, 0.3) : null,    // s entre decisiones mientras hay peligro (null = prof.think)
    lureChance: Math.min(1, s * 1.6),     // probabilidad de usar un edificio de cebo contra un «solo edificios»
    reserve: s >= 0.5 ? L(0, 3) : 0,  // energía que la iniciativa deja sin gastar (Normal 1,8; Difícil 3)
    race: s >= 0.5,                 // ante un tanque que no puede tumbar a tiempo, gana la carrera por otra columna
  };
}

/**
 * Ajuste por marcador y reloj (§6.4), lógica pura. diff = mis anotaciones − las del rival; left = s que quedan.
 * Ganando en los últimos 30 s: defiende antes (+3 s) y ataca más tarde (+1,5). Perdiendo en los últimos 45 s: ataca
 * antes (−1,5). Prórroga (muerte súbita: encajar = perder): defiende algo antes (+1,5 s).
 */
export function scoreAwareParams({ defendEta, pushAt, diff = 0, left = 180, overtime = false, maxElixir = 10 }) {
  let de = defendEta; let th = pushAt;
  if (overtime) de += 1.5;
  else if (diff > 0 && left <= 30) { de += 3; th += 1.5; }
  else if (diff < 0 && left <= 45) th -= 1.5;
  return { defendEta: de, threshold: clamp(th, 3, maxElixir - 0.3) };
}

/**
 * createTouchdownAI({ side, skill | difficulty, seed }). skill (0..1) tiene prioridad sobre difficulty ('easy'|'normal'|'hard').
 */
export function createTouchdownAI({ side = 1, difficulty = 'normal', skill = null, seed = 1 } = {}) {
  const sk = skill != null && Number.isFinite(Number(skill)) ? Number(skill) : (SKILL_OF[difficulty] ?? SKILL_OF.normal);
  const prof = profileForSkill(sk);
  const tun = touchdownTuning(prof.skill);
  const rng = createRng(((seed >>> 0) ^ 0x7d0c4a11) >>> 0);
  const fwd = side === 0 ? -1 : 1;                        // dirección hacia la línea rival (en y)
  const depth = (y) => (side === 1 ? y : 32 - y);         // 0 = mi fondo, 32 = fondo rival
  const fromDepth = (d) => (side === 1 ? d : 32 - d);
  const myLine = ownLineFor(side);
  const myRects = TD_FIELD.deployRects(side);
  const awRects = TD_FIELD.anywhereRects(side);
  const awDeep = side === 0 ? awRects[0].y0 : awRects[0].y1;   // punto más hondo legal (y = 9 / 23)

  const ctl = {
    side, kind: 'touchdownAI', difficulty: difficultyLabel(prof.skill), skill: prof.skill, profile: prof, tuning: tun,
    decisions: 0, defends: 0, attacks: 0, spellsCast: 0, anywherePlays: 0, lastDitch: 0, skipped: 0,
  };

  let timer = rng.range(0, prof.think);
  let threatSince = null;
  let support = null;           // { cardId, unitId, until }
  let lastPushAt = 0;
  let nowT = 0;
  let inDanger = false;
  const handSince = new Map();
  const heldFor = (id) => (handSince.has(id) ? nowT - handSince.get(id) : 0);
  const spent = [];             // [tiempo, energía gastada acumulada del rival] (contador público)

  // Solo lo que se permite leer.
  const meOf = (st) => st.players[side];
  const foeSpent = (st) => st.players[1 - side]?.elixirSpent || 0;

  ctl.attach = (eng) => {
    const p = eng.state.players[side];
    const m = Math.min(1, prof.elixir || 1);   // desventaja de energía: nunca una ventaja
    if (p && m !== 1) p.elixirMult *= m;
  };

  // --------------------------------------------------------------------------------------------- despliegue
  // Toda jugada pasa por checkDeploy (la misma regla que el motor). Devuelve true si se encola.
  function play(eng, cardId, x, y, why) {
    const st = eng.state; const me = meOf(st);
    const def = eng.defOf(cardId);
    if (!def || !me.hand.includes(cardId) || me.elixir + 1e-6 < (def.cost ?? 3)) return false;
    let pos = null;
    if (isAnywhere(def)) {
      pos = legalAnywherePoint(st, side, def, clamp(x, 0.5, 17.5), clamp(y, 0.5, 31.5));
    } else if (def.type === 'spell') {
      pos = { x: clamp(x, 0.5, 17.5), y: clamp(y, 0.5, 31.5) };
    } else {
      // Nunca pegado a la banda (x < 1,6 o > 16,4): una tropa detrás de mi propio edificio junto a la banda no tiene por
      // dónde rodearlo y se queda atascada.
      x = clamp(x, 1.6, 16.4);
      const rects = isTunnelCard(def) ? awRects : myRects;
      const p0 = clampToRects(rects, x, y);
      const tries = [p0];
      for (let i = 0; i < 6; i++) tries.push(clampToRects(rects, clamp(p0.x + rng.range(-1.5, 1.5), 1.6, 16.4), p0.y + rng.range(-1.2, 1.2)));
      pos = tries.find((q) => checkDeploy(st, side, def, q.x, q.y).ok) || null;
    }
    if (!pos) return false;
    const q = { x: +pos.x.toFixed(2), y: +pos.y.toFixed(2) };
    if (!checkDeploy(st, side, def, q.x, q.y).ok) return false;
    eng.enqueue({ tick: st.tick + 1, side, type: 'deploy', payload: { cardId, x: q.x, y: q.y } });
    ctl.decisions++;
    if (why) ctl[why] = (ctl[why] || 0) + 1;
    if (isAnywhere(def)) ctl.anywherePlays++;
    if (def.type === 'spell') ctl.spellsCast++;
    return true;
  }

  // Tropa por mi portal abierto (el punto queda dentro del portal y de la franja legal; checkDeploy lo confirma).
  function playThroughPortal(eng, affordable) {
    const st = eng.state;
    const ports = openPortals(st, side);
    if (!ports.length) return false;
    const pt = ports.slice().sort((a, b) => a.unit.id - b.unit.id)[0];
    const c = affordable.filter((x) => portalEligible(x.def)).sort((a, b) => (b.def.cost || 0) - (a.def.cost || 0))[0];
    if (!c) return false;
    const k = Math.min(1, (pt.radius || 1.6) - 0.3);
    for (const [dx, dy] of [[0, fwd * k], [0, 0], [k * 0.7, fwd * k * 0.7], [-k * 0.7, fwd * k * 0.7]]) {
      const x = +(pt.x + dx).toFixed(2); const y = +(pt.y + dy).toFixed(2);
      if (checkDeploy(st, side, c.def, x, y).ok) {
        eng.enqueue({ tick: st.tick + 1, side, type: 'deploy', payload: { cardId: c.id, x, y } });
        ctl.decisions++; ctl.portalPlays = (ctl.portalPlays || 0) + 1;
        return true;
      }
    }
    return false;
  }

  // --------------------------------------------------------------------------------------------- lectura del campo
  const unitDps = (e) => (e.damage || 0) / Math.max(0.3, e.hitSpeed || 1);
  const strength = (e) => Math.sqrt(Math.max(1, e.hp) * Math.max(10, unitDps(e)));
  const bandOf = (x) => clamp(Math.floor(x / BAND), 0, BANDS.length - 1);

  function readThreats(st) {
    const list = [];
    for (const u of st.entities) {
      if (!u.alive || u.side === side || isStructure(u) || u.kind !== 'unit') continue;
      const distToLine = Math.max(0, depth(u.y) - depth(myLine));   // |u.y - mi línea| (0 si ya la pisó)
      // Velocidad que se ve (con el aura de furia que lleve encima, como la del Titán Celeste).
      const eta = distToLine / Math.max(0.3, (u.speed || 0) * (1 + Math.max(0, u.auraSpeed || 0))) + Math.max(0, u.deployTimer || 0);
      const threat = (u.hp + 300 * unitDps(u)) / Math.max(1, eta);
      // Un «solo edificios» o un tanque no se para ante las tropas: llegará seguro, aunque vaya lento.
      const heavy = !u.air && (buildingsOnly(u.def || u) || (u.maxHp || u.hp) >= 1500);
      list.push({ u, eta, threat, heavy, band: bandOf(u.x), inHalf: depth(u.y) < TD_MIDLINE });
    }
    return list;
  }

  // Valor de una carta para frenar la amenaza de una columna (contrarrestar).
  function defenseScore(def, info) {
    if (!def || def.type === 'spell' || isPump(def) || isHealBuilding(def)) return 0;
    if (isAnywhere(def) && anywhereOf(def)?.delivery !== 'balloon') return 0;
    if (def.aiRole === 'trap' && info.air) return 0;
    const tg = targetsOf(def);
    const hp = (def.stats?.hp || 100) * Math.max(1, def.count || 1);
    const d = dps(def);
    let v;
    if (d <= 0 || buildingsOnly(def)) {
      // Señuelos, generadores, tanques «solo edificios»: valen por lo que distraen.
      v = Math.sqrt(hp * 60) * (def.aiRole === 'decoy' || isPulseDecoy(def) ? 0.9 : 0.35);
      if (info.buildingsOnly && def.type === 'building') v *= 2.2;
    } else {
      v = Math.sqrt(hp * d);
      const hits = info.air ? tg.includes('air') : tg.includes('ground');
      if (!hits) v *= 0.15;
    }
    if (info.air && isAntiAir(def)) v *= 1.4;
    if (info.swarm && isSplash(def)) v *= 1.8;
    if (info.swarm && (def.count || 1) === 1 && !isSplash(def) && (def.stats?.hp || 0) < 900) v *= 0.7;
    if (info.big && d > 150) v *= 1.3;
    if (info.buildingsOnly && def.type === 'building' && d > 0) v *= 1.6;
    if (info.counterIds.has(def.id)) v *= 1 + prof.skill;
    if (def.aiRole === 'trap') v *= 1.1;
    const held = heldFor(def.id);
    if (held > 18) v *= 1 + Math.min(1, (held - 18) / 20);
    return v / Math.max(1, def.cost || 3);
  }

  const canHitLead = (def, lead) => {
    if (!def || def.type === 'spell') return false;
    if ((dps(def) || 0) <= 0 || buildingsOnly(def)) return false;
    return lead.air ? targetsOf(def).includes('air') : targetsOf(def).includes('ground');
  };

  // --------------------------------------------------------------------------------------------- carrera
  // Ronda 2 de QA: contra un tanque enorme (Titán Celeste: unos 12.900 de vida a nivel 9) defender en su columna es tirar
  // la energía. Se estima, con lo que ve un jugador (la vida de la amenaza, mis tropas cerca, mi mano y mi energía),
  // si se le puede tumbar antes de que cruce; si no, se gana la carrera: una tropa por la otra columna que anote antes
  // (anotar reinicia el saque y borra al tanque).
  const lvlOf = (eng, id) => levelMult(eng.levelFor(side, id) || 1);
  const hitsLead = (e, lead) => (e.damage || 0) > 0 && (e.targets || []).includes(lead.air ? 'air' : 'ground');
  let race = null;              // { leadId, racerCard, until }

  // Devuelve la proporción daño estimado / vida (>= 1: se le puede tumbar).
  function stopRatio(eng, lead, group, leadEta, hand) {
    const st = eng.state; const me = meOf(st);
    const foeHp = group.reduce((s, u) => s + Math.max(0, u.hp), 0);
    const horizon = Math.min(22, leadEta);
    const leadDps = Math.max(30, group.reduce((s, u) => s + (buildingsOnly(u.def || u) ? unitDps(u) : 0), 0) || unitDps(lead));
    // Lo que ya hay: mis tropas y edificios que le pueden pegar cerca de su camino.
    let dmg = 0;
    for (const e of st.entities) {
      if (!e.alive || e.side !== side || (e.kind !== 'unit' && e.kind !== 'building') || !hitsLead(e, lead)) continue;
      if (Math.abs(e.x - lead.x) > 5 || depth(e.y) > depth(lead.y) + 1.5) continue;
      dmg += unitDps(e) * horizon * 0.6;
    }
    // Lo que puedo jugar: energía de ahora y la que entra mientras llega.
    let budget = me.elixir + horizon * 0.7 / (st.rules.elixirRegen || 2.8) * (me.elixirMult || 1);
    let delay = 0;
    const boLead = buildingsOnly(lead.def || lead) && !lead.air;
    if (boLead) {
      const lure = hand.filter((c) => c.def.type === 'building' && c.def.aiRole !== 'trap' && !isAnywhere(c.def) && (c.def.cost ?? 3) <= budget)
        .sort((a, b) => (b.def.stats?.hp || 0) - (a.def.stats?.hp || 0))[0];
      if (lure) { delay = (lure.def.stats?.hp || 0) * lvlOf(eng, lure.id) / leadDps; budget -= lure.def.cost ?? 3; }
    }
    const opts = hand.map((c) => {
      const d = c.def; const lm = lvlOf(eng, c.id);
      if (d.type === 'spell') {
        if (isAnywhere(d) || isSupportSpell(d) || spellOf(d).polymorph || spellOf(d).shape) return null;
        return { c, cost: d.cost ?? 3, dmg: spellPower(d) * lm };
      }
      if (!canHitLead(d, lead) || isAnywhere(d) || isPump(d)) return null;
      const t = Math.max(0, horizon + delay - (d.stats?.deployTime ?? 1) - 1.5);
      return { c, cost: d.cost ?? 3, dmg: dps(d) * lm * t * 0.6 };
    }).filter(Boolean).sort((a, b) => b.dmg / b.cost - a.dmg / a.cost);
    for (const o of opts) if (o.cost <= budget + 1e-6) { dmg += o.dmg; budget -= o.cost; }
    // Calibrado con td_round2_ai_defense.mjs: en partida mis tropas rinden más que esta cuenta prudente (persiguen,
    // rematan y la energía sigue entrando), así que se usa 1,5 × lo estimado. Un rayo en cadena castiga a mis defensores.
    const zaps = (lead.def?.abilities || []).some((a) => /chain_lightning|storm/.test(a.id || ''));
    // Si pelea con mis tropas, mis defensores caen antes de dar todo su daño (más aún si pega en área, como el Fénix).
    const fights = !buildingsOnly(lead.def || lead) && (unitDps(lead) > 0);
    const back = fights ? ((lead.def?.stats?.splashRadius || 0) > 0 ? 0.55 : 0.8) : 1;
    return (dmg * 1.5 * (zaps ? 0.7 : 1) * back) / Math.max(1, foeHp);
  }

  const fightsBack = (lead) => !buildingsOnly(lead.def || lead) && unitDps(lead) > 0;
  // Estorbo: lo que más tiempo le entretiene por energía (algo a lo que pueda atacar). { c, sec } o null.
  function stallCard(eng, lead, affordable, elixir) {
    const tg = targetsOf(lead.def || lead);
    let best = null;
    for (const c of affordable) {
      const d = c.def;
      if (d.type === 'spell' || isAnywhere(d) || isTunnelCard(d) || d.aiRole === 'trap' || (d.cost ?? 3) > elixir) continue;
      const air = d.type === 'troop' && (d.movement === 'air');
      if (d.type !== 'building' && !tg.includes(air ? 'air' : 'ground')) continue;
      const sec = Math.min(8, (d.stats?.hp || 100) * Math.max(1, d.count || 1) * lvlOf(eng, c.id) / Math.max(30, unitDps(lead)));
      if (!best || sec / (d.cost ?? 3) > best.sec / (best.c.def.cost ?? 3)) best = { c, sec };
    }
    return best;
  }

  // Tropa que anota antes de que llegue la amenaza: { c, x, y, time } o null.
  function racer(eng, lead, leadEta, affordable, slack = 0) {
    const st = eng.state;
    let best = null;
    for (const c of affordable) {
      const d = c.def;
      if (d.type !== 'troop' || isDefensiveOnly(d) || isTunnelCard(d) || (d.stats?.lifetime || 0) > 0) continue;
      const aw = isAnywhere(d);
      if (aw && anywhereOf(d)?.delivery === 'portal') continue;
      const fromD = aw ? depth(awDeep) : 15;
      const time = (d.stats?.deployTime ?? 1) + (aw ? 2 : 0) + (29 - fromD) / defSpeed(d);
      if (time > leadEta - 2 + slack) continue;
      const tough = (d.stats?.hp || 100) * Math.max(1, d.count || 1) * (buildingsOnly(d) ? 1.5 : 1);
      if (!best || tough > best.tough || (tough === best.tough && (d.cost ?? 3) < (best.c.def.cost ?? 3))) best = { c, tough, time, aw };
    }
    if (!best) return null;
    // Columna lejos de la amenaza y con menos defensa rival.
    const val = BANDS.map((bx) => {
      // Lejos de su vista: si no, mi corredor se para a pelear con él (8 casillas o más, y mejor cuanto más lejos).
      if (Math.abs(bx - lead.x) < 8) return Infinity;
      let v = (18 - Math.abs(bx - lead.x)) * 2;
      for (const e of st.entities) if (e.alive && e.side !== side && (e.kind === 'unit' || e.kind === 'building') && e !== lead
        && Math.abs(e.x - bx) <= 3.5 && depth(e.y) > TD_MIDLINE - 3) v += Math.sqrt(Math.max(1, e.hp) * Math.max(5, unitDps(e)));
      return v;
    });
    let bi = 0; for (let i = 1; i < BANDS.length; i++) if (val[i] < val[bi]) bi = i;
    if (!Number.isFinite(val[bi]) || val[bi] > 80) return null;
    return { ...best, x: clamp(BANDS[bi], 2, 16), y: best.aw ? awDeep : fromDepth(15) };
  }

  // Energía (visible: las cartas que hay en el campo) de las tropas rivales en un círculo.
  function clusterValue(st, x, y, r) {
    let v = 0;
    for (const e of st.entities) {
      if (!e.alive || e.side === side || e.kind !== 'unit' || Math.hypot(e.x - x, e.y - y) > r + 0.5) continue;
      const d = e.def || {};
      v += (d.cost ?? 0) / Math.max(1, d.count || 1);
    }
    return v;
  }

  // --------------------------------------------------------------------------------------------- defensa
  function defend(eng, threats, hand, affordable) {
    const st = eng.state; const me = meOf(st);
    // Columna más peligrosa (suma de amenaza); el que va primero (menor eta).
    const bandThreat = new Array(BANDS.length).fill(0);
    for (const t of threats) bandThreat[t.band] += t.threat;
    let bi = 0; for (let i = 1; i < BANDS.length; i++) if (bandThreat[i] > bandThreat[bi] + 1e-9) bi = i;
    const inBand = threats.filter((t) => Math.abs(t.band - bi) <= 1);
    const lead = inBand.reduce((a, b) => (b.eta < a.eta - 1e-9 || (Math.abs(b.eta - a.eta) <= 1e-9 && b.u.id < a.u.id) ? b : a), inBand[0]).u;
    const group = inBand.map((t) => t.u).filter((u) => Math.hypot(u.x - lead.x, u.y - lead.y) <= 5);
    const leadEta = threats.find((t) => t.u === lead).eta;
    const info = {
      air: !!lead.air,
      swarm: group.filter((u) => (u.maxHp || u.hp) < 450).length >= 3,
      big: group.some((u) => (u.maxHp || u.hp) >= 1500),
      buildingsOnly: buildingsOnly(lead.def || lead),
      counterIds: new Set(group.flatMap((u) => u.def?.counters || [])),
    };
    // «Solo edificios» por tierra: no pelea con mis tropas, así que solo cuenta si mi daño cerca de su camino lo tumba
    // antes de que cruce (más lo que le entretenga un edificio mío en su camino).
    const boLead = info.buildingsOnly && !lead.air;
    const lure = boLead ? st.entities.find((e) => e.alive && e.side === side && e.kind === 'building'
      && Math.abs(e.x - lead.x) <= 5 && depth(e.y) < depth(lead.y) && depth(e.y) >= depth(myLine)) : null;
    let lureDying = false;
    if (boLead) {
      const hitters = st.entities.filter((e) => e.alive && e.side === side && (e.kind === 'unit' || e.kind === 'building') && (e.damage || 0) > 0
        && (e.targets || []).includes('ground') && Math.abs(e.x - lead.x) <= 4.5 && depth(e.y) <= depth(lead.y) + 1.5);
      const myDps = hitters.reduce((s, e) => s + unitDps(e), 0);
      const lureSec = lure ? lure.hp / Math.max(30, unitDps(lead)) : 0;
      // Mi edificio cae pronto y el «solo edificios» seguirá vivo: hace falta otro edificio detrás que lo vuelva a parar.
      lureDying = !!lure && lureSec < 3.5 && lead.hp > myDps * (lureSec + 2.5);
      const time = Math.min(10, leadEta) + lureSec;
      if (tun.economy && leadEta > 3 && !lureDying && myDps * time * 0.45 >= lead.hp) return false;
    } else if (tun.economy && leadEta > 3) {
      // Economía (IA hábil): si mis tropas cerca ya bastan, no gasto (salvo que esté a punto de anotar).
      const mine = st.entities.filter((e) => e.alive && e.side === side && (e.kind === 'unit' || e.kind === 'building') && (e.damage || 0) > 0
        && Math.hypot(e.x - lead.x, e.y - lead.y) <= 5 && (lead.air ? (e.targets || []).includes('air') : (e.targets || []).includes('ground')));
      const mineS = mine.reduce((s, e) => s + strength(e), 0);
      const theirS = group.reduce((s, u) => s + strength(u), 0);
      if (mineS >= theirS * 1.25) return false;
    }
    if (!affordable.length) return false;

    // Carrera: tanque que no puedo tumbar a tiempo → una tropa por otra columna que anote antes. Mientras corre, solo un
    // edificio que lo entretenga (más margen); el resto de la energía se guarda.
    if (tun.race && info.big) {
      const running = race && race.leadId === lead.id && st.time < race.until
        && st.entities.some((e) => e.alive && e.side === side && e.kind === 'unit' && e.defId === race.racerCard && depth(e.y) > 12);
      const ratio = stopRatio(eng, lead, group, leadEta, hand);
      if (!running && ratio < 1.3) {
        // Dudoso o imposible: primero la carrera (si hay con qué); luego, si era dudoso, también se defiende.
        // Si pelea con mis tropas, un estorbo en su camino (que pagaré justo después) le hace perder tiempo.
        const stall = fightsBack(lead) ? stallCard(eng, lead, affordable, me.elixir) : null;
        let r = racer(eng, lead, leadEta, affordable);
        if (!r && stall) {
          r = racer(eng, lead, leadEta, affordable.filter((c) => c.id !== stall.c.id && (c.def.cost ?? 3) <= me.elixir - (stall.c.def.cost ?? 3)), stall.sec);
        }
        // La carrera es la respuesta a la amenaza: cuenta como defensa (y aparte en ctl.races).
        if (r && play(eng, r.c.id, r.x, r.y, 'defends')) { ctl.races = (ctl.races || 0) + 1; race = { leadId: lead.id, racerCard: r.c.id, until: st.time + r.time + 4 }; return true; }
      } else if (running && ratio < 0.8) {
        const near = st.entities.some((e) => e.alive && e.side === side && (e.kind === 'unit' || e.kind === 'building') && Math.hypot(e.x - lead.x, e.y - lead.y) <= 4.5);
        if (fightsBack(lead) && !near && leadEta > 2) {
          const sc = stallCard(eng, lead, affordable, me.elixir);
          if (sc && play(eng, sc.c.id, lead.x, lead.y - fwd * (2.5 + Math.min(2, (lead.speed || 1))), 'defends')) return true;
        }
        if (boLead && !lure) {
          const b = affordable.filter((c) => c.def.type === 'building' && c.def.aiRole !== 'trap' && !isAnywhere(c.def))
            .sort((a, b2) => (b2.def.stats?.hp || 0) / (b2.def.cost || 3) - (a.def.stats?.hp || 0) / (a.def.cost || 3))[0];
          if (b && leadEta > 3) {
            const ld = depth(lead.y);
            if (play(eng, b.id, lead.x + (lead.x < 9 ? 1 : -1), fromDepth(clamp(ld - Math.max(0.5, lead.speed || 1) * 3, 5.5, 12)), 'defends')) return true;
          }
        }
        // Guarda energía (true = no seguir buscando jugada), salvo que esté llena: entonces se usa en otra jugada.
        return leadEta > tun.lastDitchEta && me.elixir < (st.rules.maxElixir ?? 10) - 0.3;
      }
    }

    const lureInHand = affordable.some((c) => c.def.type === 'building' && c.def.aiRole !== 'trap' && !isAnywhere(c.def));
    // Hechizos de daño sobre un grupo (o para rematar al que va a anotar).
    const dmgSpells = affordable.filter((c) => c.def.type === 'spell' && !isAnywhere(c.def) && !isSupportSpell(c.def) && !spellOf(c.def).shape
      && !spellOf(c.def).spawn && !spellOf(c.def).polymorph && spellPower(c.def) > 0);
    if (dmgSpells.length) {
      const sp = prof.skill >= 0.5 ? dmgSpells.slice().sort((a, b) => spellPower(b.def) - spellPower(a.def))[0] : dmgSpells[0];
      const r = spellOf(sp.def).radius || 2.5;
      const cl = bestCluster(st.entities, side, { radius: r });
      // La IA hábil no cambia mucha energía por poca: el grupo tiene que valer al menos lo que cuesta el hechizo.
      const worth = !tun.economy || !cl || clusterValue(st, cl.x, cl.y, r) >= (sp.def.cost ?? 3) * 0.9;
      if (cl && worth && (cl.count >= prof.minCluster || (info.swarm && cl.count >= 3)) && depth(cl.y) < 24 && rng.chance(prof.spells)) {
        if (play(eng, sp.id, cl.x, cl.y - fwd * 0.6, 'defends')) return true;
      }
      if (leadEta < tun.lastDitchEta + 0.5 && (spellOf(sp.def).damage || 0) * Math.pow(1.1, (eng.levelFor(side, sp.id) || 1) - 1) >= lead.hp && rng.chance(0.3 + prof.skill * 0.7)) {
        if (play(eng, sp.id, lead.x, lead.y - fwd * 0.4, 'defends')) return true;
      }
    }
    // «Solo edificios» entretenido por mi edificio (quieto): un hechizo de daño le da entero; se lanza si le quita mucho.
    if (boLead && lure && Math.hypot(lure.x - lead.x, lure.y - lead.y) <= 3.5 && dmgSpells.length) {
      const sp = dmgSpells.slice().sort((a, b) => spellPower(b.def) - spellPower(a.def))[0];
      const hit = spellPower(sp.def) * lvlOf(eng, sp.id);
      if (hit >= lead.hp * 0.3 && rng.chance(prof.spells)) { if (play(eng, sp.id, lead.x, lead.y, 'defends')) return true; }
    }
    // Hechizos especiales: muro (bloques) / muro de llamas delante del terrestre; calabaza sobre una gorda no legendaria;
    // descubrir a invisibles.
    for (const c of affordable) {
      const spl = spellOf(c.def);
      if (c.def.type !== 'spell' || isAnywhere(c.def) || !rng.chance(prof.spells)) continue;
      if ((spl.shape || spl.spawn) && !lead.air) {
        const wy = lead.y - fwd * Math.min(2, 0.8 + (lead.speed || 1));
        // Nunca un muro delante de mis propias tropas de tierra (quedarían encerradas entre el muro y mi línea).
        const boxed = st.entities.some((e) => e.alive && e.side === side && e.kind === 'unit' && !e.air && Math.abs(e.x - lead.x) <= 3
          && depth(e.y) <= depth(wy) + 0.5 && depth(e.y) >= depth(wy) - 4);
        if (!boxed && play(eng, c.id, lead.x, wy, 'defends')) return true;
      }
      if (spl.polymorph && boLead && lureInHand) continue;   // contra un «solo edificios», mejor el edificio que lo desvía
      if (spl.polymorph && (lead.maxHp || lead.hp) >= 1000 && !['legendary', 'mythic'].includes(lead.def?.rarity)) { if (play(eng, c.id, lead.x, lead.y - fwd * 0.4, 'defends')) return true; }
      if (spl.reveal && group.some((u) => u.cloaked || u.burrowed)) { if (play(eng, c.id, lead.x, lead.y - fwd * 0.5, 'defends')) return true; }
    }

    // Carta de defensa.
    let cands = affordable.filter((c) => c.def.type !== 'spell' && defenseScore(c.def, info) > 0);
    if (!cands.length) return false;
    let pick;
    const stale = cands.filter((c) => heldFor(c.id) > tun.stuckSec && canHitLead(c.def, lead))[0];
    if (stale && prof.skill >= 0.3 && rng.chance(0.5)) pick = stale;
    else if (rng.chance(prof.counter)) {
      cands = cands.slice().sort((a, b) => defenseScore(b.def, info) - defenseScore(a.def, info) || (a.def.cost || 3) - (b.def.cost || 3));
      pick = cands[0];
      // Amenaza pequeña: no gastar de más (la barata que la pueda frenar).
      const small = group.reduce((s, u) => s + u.hp, 0) < 500;
      if (small) { const cheap = cands.filter((c) => (c.def.cost || 3) <= 3 && canHitLead(c.def, lead)); if (cheap.length) pick = cheap[0]; }
    } else pick = cands[rng.int(0, cands.length - 1)];
    // «Solo edificios» (IA que contrarresta): primero un edificio que lo desvíe y lo entretenga si aún no hay; luego daño.
    if (boLead && rng.chance(tun.lureChance)) {
      // Cualquier edificio lo desvía (también el Molino o la Tetera, que no defienden pero sí atraen).
      const b = (!lure || lureDying) && affordable.filter((c) => c.def.type === 'building' && c.def.aiRole !== 'trap' && !isAnywhere(c.def))
        .sort((a, b2) => defenseScore(b2.def, info) - defenseScore(a.def, info))[0];
      const hit = cands.filter((c) => canHitLead(c.def, lead) && !isAnywhere(c.def))
        .sort((a, b2) => dps(b2.def) / Math.max(1, b2.def.cost || 3) - dps(a.def) / Math.max(1, a.def.cost || 3))[0];
      if (b && leadEta > 3) pick = b;
      else if (hit) pick = hit;
    }

    // Último recurso: está a punto de anotar y la elegida no le puede pegar → la más barata que sí, encima de él.
    if (leadEta < tun.lastDitchEta && !canHitLead(pick.def, lead)) {
      const hit = affordable.filter((c) => canHitLead(c.def, lead) && !isAnywhere(c.def)).sort((a, b) => (a.def.cost || 3) - (b.def.cost || 3))[0];
      if (hit && play(eng, hit.id, lead.x, lead.y - fwd * 1.2, 'lastDitch')) return true;
    }
    const d = pick.def;
    const ahead = 2.5 + Math.min(2, (lead.speed || 1) * 0.8);   // margen por el tiempo de despliegue
    let x = lead.x; let y;
    if (boLead && !isAnywhere(d) && leadEta > 2.5) {
      // Defensa en profundidad: el edificio cerca de mi línea, en su camino (lo para allí); las tropas junto al edificio
      // (o en su camino) y las de distancia detrás, con todo el recorrido para pegarle.
      const ld = depth(lead.y); const sp = Math.max(0.5, lead.speed || 1);
      const reach = (dep) => clamp(ld - sp * dep, depth(myLine) + 1, ld - 0.5);
      if (d.aiRole === 'trap') { x = lead.x; y = fromDepth(clamp(reach(1.6), 4.5, 9)); }   // trampa escondida: justo en su camino
      else if (d.type === 'building' && lure) { x = lure.x + (lure.x < 9 ? 1.2 : -1.2); y = fromDepth(clamp(depth(lure.y) - 2.5, 4.5, 9)); }
      else if (d.type === 'building') { x = lead.x + (lead.x < 9 ? 1 : -1); y = fromDepth(clamp(reach(2.5), 5.5, sp >= 1.5 ? 6.5 : 9)); }
      else {
        const anchor = lure ? depth(lure.y) : clamp(reach(2.2), 5, 7.5);
        y = fromDepth(clamp(isRanged(d) ? anchor - 2.2 : anchor + (lure ? 0.8 : 0), depth(myLine) + 0.8, 15));
        if (lure) x = lure.x;
      }
      x += rng.range(-prof.offset, prof.offset) * 0.5;
      return play(eng, pick.id, x, y, 'defends');
    }
    if (isAnywhere(d)) y = lead.y - fwd * 1.5;
    else if (d.type === 'building') y = lead.y - fwd * (ahead + 1);
    else if (isRanged(d)) y = lead.y - fwd * (ahead + 2);
    else y = lead.y - fwd * ahead;
    // Si ya pasó (está más cerca de mi línea que el punto), justo detrás de él.
    if (depth(y) > depth(lead.y)) y = lead.y - fwd * 0.8;
    x += rng.range(-prof.offset, prof.offset); y += rng.range(-prof.offset, prof.offset) * 0.5;
    if (play(eng, pick.id, x, y, 'defends')) return true;
    return false;
  }

  // --------------------------------------------------------------------------------------------- ataque
  // Columna con menos defensa enemiga (tropas y edificios del rival en su mitad, a ≤ 3 casillas en x, por daño).
  function weakestLane(st) {
    const val = BANDS.map(() => 0);
    for (const e of st.entities) {
      if (!e.alive || e.side === side || (e.kind !== 'unit' && e.kind !== 'building')) continue;
      if (depth(e.y) < TD_MIDLINE - 1) continue;
      for (let i = 0; i < BANDS.length; i++) if (Math.abs(e.x - BANDS[i]) <= 3) val[i] += Math.sqrt(Math.max(1, e.hp) * Math.max(5, unitDps(e)));
    }
    // Pequeña preferencia por las columnas centrales (no pegarse a la banda) y algo de azar entre empates.
    let best = []; let bv = Infinity;
    for (let i = 0; i < BANDS.length; i++) {
      const v = val[i] + (i === 0 || i === BANDS.length - 1 ? 5 : 0);
      if (v < bv - 1e-6) { bv = v; best = [i]; } else if (Math.abs(v - bv) <= 1e-6) best.push(i);
    }
    const i = best.length ? best[rng.int(0, best.length - 1)] : 2;
    return clamp(BANDS[i], 2.5, 15.5);
  }

  function allyCluster(st, r, filter) {
    const mine = st.entities.filter((e) => e.alive && e.side === side && e.kind === 'unit' && !e.isClone && !(e.deployTimer > 0) && (!filter || filter(e)));
    let best = null;
    for (const u of mine) {
      const near = mine.filter((o) => Math.hypot(o.x - u.x, o.y - u.y) <= r);
      const tank = near.some((o) => (o.maxHp || 0) >= 1500);
      if (!best || near.length > best.count || (near.length === best.count && u.id < best.id)) best = { x: u.x, y: u.y, count: near.length, tank, id: u.id };
    }
    return best;
  }

  function attack(eng, hand, affordable, threshold, force) {
    const st = eng.state; const me = meOf(st);
    const maxE = st.rules.maxElixir ?? 10;
    const laneX = weakestLane(st);
    const off = () => rng.range(-prof.offset, prof.offset) * 0.6;

    // Tropa por mi portal abierto.
    if (playThroughPortal(eng, affordable)) return true;

    // Apoyo detrás de mi tanque.
    if (support && st.time < support.until && prof.support) {
      if (support.unitId == null) for (const e of st.entities) if (e.side === side && e.defId === support.cardId && e.alive && e.kind === 'unit') support.unitId = e.id;
      const tank = st.entities.find((e) => e.id === support.unitId && e.alive);
      const sup = affordable.filter((c) => c.def.type === 'troop' && !isTank(c.def) && !isAnywhere(c.def) && !isTunnelCard(c.def) && !isDefensiveOnly(c.def));
      if (tank && sup.length) {
        sup.sort((a, b) => (prof.skill >= 0.5 ? (isSplash(b.def) ? 1 : 0) - (isSplash(a.def) ? 1 : 0) : 0)
          || (isRanged(b.def) ? 1 : 0) - (isRanged(a.def) ? 1 : 0) || dps(b.def) - dps(a.def));
        if (play(eng, sup[0].id, tank.x + off(), tank.y - fwd * 1.5, 'attacks')) { support = null; return true; }
      }
      if (!tank) support = null;
    }

    // Hechizos de apoyo (escudo, clonación, curación) sobre mi grupo que empuja.
    for (const c of affordable) {
      if (c.def.type !== 'spell' || !isSupportSpell(c.def) || isAnywhere(c.def)) continue;
      // 3.8 Néctar Dorado (curar): solo sobre tropas heridas (≥ 2 por debajo del 70 % o un tanque por debajo del 60 %).
      if (spellOf(c.def).effect === 'heal') {
        const w = woundedClusterFor(st, side, spellOf(c.def).radius || 2.5);
        if (w && rng.chance(prof.spells) && play(eng, c.id, w.x, w.y + fwd * 0.5, 'attacks')) return true;
        continue;
      }
      const g = allyCluster(st, spellOf(c.def).radius || 2.5, (e) => depth(e.y) > 12);
      const need = spellOf(c.def).clone ? 2 : 3;
      if (g && (g.count >= need || (g.tank && !spellOf(c.def).clone)) && rng.chance(prof.spells)) { if (play(eng, c.id, g.x, g.y + fwd * 0.5, 'attacks')) return true; }
    }
    // Hechizo de daño sobre los defensores que frenan a mis tropas.
    const pushing = st.entities.filter((e) => e.alive && e.side === side && e.kind === 'unit' && depth(e.y) > 12);
    if (pushing.length) {
      for (const c of affordable) {
        if (c.def.type !== 'spell' || isAnywhere(c.def) || isSupportSpell(c.def) || spellOf(c.def).shape || spellOf(c.def).spawn || spellOf(c.def).polymorph || !(spellPower(c.def) > 0)) continue;
        const cl = bestCluster(st.entities, side, { radius: spellOf(c.def).radius || 2.5 });
        const worth = !tun.economy || !cl || clusterValue(st, cl.x, cl.y, spellOf(c.def).radius || 2.5) >= (c.def.cost ?? 3) * 0.9;
        if (cl && worth && cl.count >= Math.max(2, prof.minCluster - 1) && pushing.some((p) => Math.hypot(p.x - cl.x, p.y - cl.y) <= 5) && rng.chance(prof.spells)) {
          if (play(eng, c.id, cl.x, cl.y, 'attacks')) return true;
        }
      }
    }
    // Contraataque: mis defensores que sobreviven y avanzan reciben apoyo.
    if (prof.counterPush && me.elixir >= 4) {
      const adv = st.entities.filter((e) => e.alive && e.side === side && e.kind === 'unit' && depth(e.y) > 8 && depth(e.y) < 20 && e.hp > (e.maxHp || 1) * 0.4);
      if (adv.reduce((s, e) => s + e.hp, 0) >= 700) {
        const lead = adv.reduce((a, b) => (depth(b.y) > depth(a.y) ? b : a));
        const sup = affordable.filter((c) => c.def.type === 'troop' && (isRanged(c.def) || isSplash(c.def)) && !isAnywhere(c.def) && !isTunnelCard(c.def) && (c.def.cost || 3) <= me.elixir - 1);
        if (sup.length && play(eng, sup[0].id, lead.x + off(), lead.y - fwd * 2, 'attacks')) return true;
      }
    }

    // Tetera Sanadora: junto a mi grupo que avanza (cura a todos); nunca sola.
    const heal = affordable.find((c) => isHealBuilding(c.def));
    if (heal) {
      const g = allyCluster(st, 4);
      if (g && g.count >= 2 && depth(g.y) <= 16 && rng.chance(0.5 + prof.skill * 0.4)) { if (play(eng, heal.id, g.x, g.y - fwd * 1, 'attacks')) return true; }
      else if (heldFor(heal.id) > tun.stuckSec && g) { if (play(eng, heal.id, g.x, g.y - fwd * 1, 'unstuck')) return true; }
    }
    // Molino (energía): solo tranquilo, con energía de sobra, al fondo.
    const pump = affordable.find((c) => isPump(c.def));
    if (pump && me.elixir >= 7 && !st.entities.some((e) => e.alive && e.side === side && isPump(e.def))) {
      if (play(eng, pump.id, rng.chance(0.5) ? 4 : 14, fromDepth(1.5), 'attacks')) return true;
    }

    const elixirOk = force || me.elixir >= threshold;
    // Iniciativa: lleva rato sin atacar (sin amenazas): una tropa barata/media por la columna débil. También la IA que
    // ahorra para tanque + apoyo (ronda 2: si no, la Difícil pasaba ratos largos sin jugar), siempre con su reserva.
    const initiative = !elixirOk && st.time - lastPushAt >= prof.initiative;
    if (!elixirOk && !initiative) return false;

    const playable = affordable.filter((c) => c.def.type !== 'spell' && !isHealBuilding(c.def) && !isPump(c.def)
      && (!isDefensiveOnly(c.def) || !prof.support || force));
    if (!playable.length) {
      // Solo hechizos: al desbordar, el de daño sobre cualquier grupo enemigo (si hay); si no, se espera.
      if (force) {
        const sp = affordable.find((c) => c.def.type === 'spell');
        const anyFoe = st.entities.find((e) => e.alive && e.side !== side && !isStructure(e));
        if (sp && isAnywhere(sp.def)) return play(eng, sp.id, laneX, awDeep, 'attacks');
        if (sp && anyFoe) return play(eng, sp.id, anyFoe.x, anyFoe.y, 'attacks');
      }
      return false;
    }
    // Carta atascada: sale primero.
    const stale = playable.filter((c) => heldFor(c.id) > tun.stuckSec - 8).sort((a, b) => heldFor(b.id) - heldFor(a.id))[0];
    let pick = null;
    if (initiative) {
      // La IA hábil no se queda seca por tomar la iniciativa: guarda una reserva para defender lo que venga.
      const opts = playable.filter((c) => c.def.type === 'troop' && (c.def.cost ?? 3) <= 5 && !isDefensiveOnly(c.def)
        && me.elixir - (c.def.cost ?? 3) >= tun.reserve);
      if (!opts.length) return false;
      pick = rng.chance(prof.skill) ? opts.slice().sort((a, b) => dps(b.def) / (b.def.cost || 3) - dps(a.def) / (a.def.cost || 3))[0] : opts[rng.int(0, opts.length - 1)];
    } else if (stale && rng.chance(0.5 + prof.skill * 0.4)) pick = stale;
    else {
      const tanks = playable.filter((c) => isTank(c.def) && !isAnywhere(c.def) && !isTunnelCard(c.def));
      if (tanks.length && prof.support) {
        const t = rng.chance(0.5 + prof.skill * 0.4) ? tanks.slice().sort((a, b) => (b.def.cost || 0) - (a.def.cost || 0))[0] : tanks[0];
        if (prof.combo && !force) {
          const sups = hand.filter((c) => c.def.type === 'troop' && !isTank(c.def));
          const supCost = sups.length ? Math.min(...sups.map((c) => c.def.cost || 3)) : 0;
          if (me.elixir < Math.min(maxE - 0.3, (t.def.cost || 5) + supCost - 1)) return false;
        }
        pick = t;
      } else if (prof.skill >= 0.5) {
        // La hábil: lo que más presiona por energía (vida × daño, con un plus a las rápidas y a las «a cualquier sitio»).
        const val = (d) => (Math.sqrt(Math.max(1, (d.stats?.hp || 100) * Math.max(1, d.count || 1)) * Math.max(10, dps(d)))
          * (defSpeed(d) >= 1.5 ? 1.25 : 1) * (isAnywhere(d) || isTunnelCard(d) ? 1.2 : 1) * (d.type === 'building' && !isGenerator(d) ? 0.4 : 1)) / Math.max(1, d.cost || 3);
        pick = playable.slice().sort((a, b) => val(b.def) - val(a.def))[0];
      } else pick = playable[rng.int(0, playable.length - 1)];
    }
    if (!pick) return false;
    const d = pick.def;
    let x = laneX + off(); let y;
    if (isAnywhere(d) || isTunnelCard(d)) {
      if (prof.skill < 0.15 && !force && !stale) return false;   // la novata casi no las usa al atacar
      y = awDeep;
    } else if (d.type === 'building') {
      // Generadores al fondo (sus crías empujan); defensivos en el centro de mi mitad (atraen a los «solo edificios»).
      if (isGenerator(d)) y = fromDepth(3);
      else { x = 9 + off(); y = fromDepth(11); }
    } else if (isTank(d)) {
      // La que combina lo pone más atrás (le da tiempo a juntar el apoyo), pero no en el fondo: allí tarda tanto en
      // llegar que el rival ataca por otra columna (td_sim: Difícil contra Normal 55 % → 71 %).
      y = fromDepth(prof.combo ? 9 : 14.5);
      support = { cardId: pick.id, unitId: null, until: st.time + 12 };
    } else if (defSpeed(d) >= 1.5) y = fromDepth(14.5);
    else y = fromDepth(isRanged(d) ? 12 : 14);
    if (play(eng, pick.id, x, y, 'attacks')) { lastPushAt = st.time; return true; }
    return false;
  }

  // Anti-acaparar en defensa también: un hechizo que lleva > 30 s se lanza sobre el grupo enemigo mayor (o el mío si es de
  // apoyo) para que la mano rote.
  function unstickSpell(eng, affordable) {
    const st = eng.state;
    const c = affordable.filter((x) => x.def.type === 'spell' && heldFor(x.id) > tun.stuckSec).sort((a, b) => heldFor(b.id) - heldFor(a.id))[0];
    if (!c) return false;
    if (isAnywhere(c.def)) return play(eng, c.id, weakestLane(st), awDeep, 'unstuck');
    if (isSupportSpell(c.def)) {
      // 3.8: el Néctar no se tira «para rotar» si no hay a quién curar.
      if (spellOf(c.def).effect === 'heal') { const w = woundedClusterFor(st, side, spellOf(c.def).radius || 2.5); return w ? play(eng, c.id, w.x, w.y, 'unstuck') : false; }
      const g = allyCluster(st, spellOf(c.def).radius || 2.5);
      return g ? play(eng, c.id, g.x, g.y, 'unstuck') : false;
    }
    const cl = bestCluster(st.entities, side, { radius: spellOf(c.def).radius || 2.5 });
    return cl ? play(eng, c.id, cl.x, cl.y, 'unstuck') : false;
  }

  // --------------------------------------------------------------------------------------------- bucle
  function think(eng) {
    const st = eng.state; const me = meOf(st);
    const md = st.modeData || {};
    const hand = (me.hand || []).map((id) => ({ id, def: eng.defOf(id) })).filter((c) => c.def);
    const affordable = hand.filter((c) => (c.def.cost ?? 3) <= me.elixir + 1e-6);
    const maxE = st.rules.maxElixir ?? 10;

    // Marcador y reloj (públicos).
    const score = md.score || [0, 0];
    const diff = (score[side] || 0) - (score[1 - side] || 0);
    const left = st.overtime ? st.overtimeLeft : st.timeLeft;
    const { defendEta, threshold } = scoreAwareParams({ defendEta: tun.defendEta, pushAt: prof.pushAt, diff, left, overtime: !!st.overtime, maxElixir: maxE });

    // Anti-acaparar: una carta (no hechizo) que lleva > 30 s en la mano y aún no se puede pagar → se ahorra para ella
    // (si no, las muy caras —Titán, Gólem— nunca salían). Solo se rompe el ahorro si algo está a punto de anotar.
    const saving = hand.filter((c) => c.def.type !== 'spell' && !isHealBuilding(c.def) && heldFor(c.id) > tun.stuckSec && (c.def.cost ?? 3) > me.elixir + 1e-6
      && (c.def.cost ?? 3) <= maxE).sort((a, b) => heldFor(b.id) - heldFor(a.id))[0] || null;
    const threats = readThreats(st);
    const danger = threats.filter((t) => t.eta < defendEta + (t.heavy ? tun.heavyEta : 0) || t.inHalf);
    inDanger = danger.length > 0;
    if (danger.length) {
      if (threatSince == null) threatSince = st.time;
      const critical = danger.some((t) => t.eta < tun.lastDitchEta + 1.5);
      if (saving && !critical && me.elixir < maxE - 0.3) return;
      const urgent = danger.some((t) => t.eta < tun.urgentEta);
      if (st.time - threatSince < prof.reaction * (urgent ? tun.urgentReaction : 1)) return;   // aún no ha reaccionado
      if (rng.chance(prof.skip)) { ctl.skipped++; return; }
      if (defend(eng, danger, hand, affordable)) return;
      if (unstickSpell(eng, affordable)) return;
      // Mis tropas ya bastan (o no hay nada útil) y la energía está a tope: se usa igualmente (no se desperdicia).
      if (me.elixir >= maxE - 0.3) attack(eng, hand, affordable, threshold, true);
      return;
    }
    threatSince = null;
    if (unstickSpell(eng, affordable)) return;
    if (saving && me.elixir < maxE - 0.3) return;
    // Castigo: el rival acaba de gastar mucho (contador público).
    const spentRecently = spent.length ? spent[spent.length - 1][1] - spent[0][1] : 0;
    const punish = tun.punish && spentRecently >= 4;
    const force = me.elixir >= maxE - 0.3;
    attack(eng, hand, affordable, punish ? Math.min(threshold, 4) : threshold, force);
  }

  ctl.update = function update(eng, dt) {
    const st = eng.state;
    if (st.ended) return;
    const md = st.modeData || {};
    if (md.phase && md.phase !== 'play') { threatSince = null; support = null; return; }
    nowT = st.time;
    const handNow = meOf(st)?.hand || [];
    for (const id of handNow) if (!handSince.has(id)) handSince.set(id, nowT);
    for (const id of [...handSince.keys()]) if (!handNow.includes(id)) handSince.delete(id);
    spent.push([nowT, foeSpent(st)]);
    while (spent.length && spent[0][0] < nowT - 2.2) spent.shift();
    timer -= dt;
    if (timer > 0) return;
    // Una tropa (de cualquiera) está a punto de cruzar: el saque se reinicia ya, así que se espera al siguiente saque
    // (si no, la jugada llegaría con el combate en pausa y se rechazaría).
    if (st.entities.some((u) => u.alive && u.kind === 'unit' && !(u.deployTimer > 0) && distToScore(u) < Math.max(0.3, (u.speed || 1) * 0.15))) return;
    think(eng);
    timer = (inDanger && tun.dangerThink ? Math.min(prof.think, tun.dangerThink) : prof.think) * rng.range(0.8, 1.2);
  };

  return ctl;
}

export default createTouchdownAI;
