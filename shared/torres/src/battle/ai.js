// IA del rival: AIController(easy|normal|hard o skill 0..1). Se ejecuta dentro del tick del motor (determinista, rng propio).
// Gestiona energía, reacciona con retraso según dificultad, defiende el carril atacado, contraataca al aire,
// empuja con tanque + apoyo y lanza hechizos sobre grupos.
import { createRng } from '../core/rng.js';
import { clampToDeployZone, CENTER_X, ownDeployLine } from './arenaLayout.js';
import { anywhereOf, checkDeploy, legalAnywherePoint, openPortals, portalEligible } from './anywhere.js';
import { bestCluster, isStructure } from './targeting.js';
import { activeCanUse } from './abilities/index.js';
import { isExclusiveCard } from '../core/util.js';

// Habilidad de la IA: un número 0..1 (0 = principiante, 1 = experta). En la Subida de trofeos sale de los trofeos del
// rival (src/battle/ladder.js); en los demás modos, fácil/normal/difícil son puntos fijos de esa escala (SKILL_OF).
// elixir = multiplicador de regeneración de energía de la IA (0.7 al principio → 1 arriba del todo).
// 3.0: la IA novata ya no se limita a defender: ataca antes (pushAt 8) y, si lleva un rato sin atacar y nadie la amenaza,
// toma la iniciativa con una tropa barata o media (initiative). Sigue siendo torpe (coloca mal, reacciona tarde, se despista).
export const SKILL_OF = { easy: 0.1, normal: 0.6, hard: 1 };
const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));

/** Perfil de la IA para una habilidad 0..1 (interpolación continua; lógica pura). */
export function profileForSkill(skill) {
  const s = clamp01(skill);
  const L = (a, b) => a + (b - a) * s;
  return {
    skill: s,
    elixir: Math.round(L(0.7, 1) * 1000) / 1000,   // desventaja de energía (3.0: 0.6 → 0.7 abajo del todo)
    think: L(1.4, 0.4),          // s entre decisiones
    reaction: L(2.4, 0.3),       // s que tarda en reaccionar a una amenaza
    pushAt: L(8, 7),             // energía con la que lanza un ataque (3.0: abajo 10 → 8: antes casi solo atacaba al llenarse)
    initiative: L(14, 8),        // s sin atacar (y sin amenazas) tras los que toma la iniciativa con una tropa barata/media
    skip: 0.38 * (1 - s) ** 2,   // probabilidad de «despistarse» y no defender
    offset: L(1.95, 0.25),       // imprecisión al colocar (casillas)
    spells: L(0.17, 1),          // probabilidad de usar un hechizo sobre un grupo
    minCluster: Math.round(L(4.2, 2)),
    support: s >= 0.3,           // apoyo detrás del tanque
    finish: s >= 0.55,           // remata torres con hechizos
    counter: s,                  // probabilidad de elegir la carta que mejor contrarresta (si no, una al azar)
    nearTower: s >= 0.45,        // defiende cerca de sus torres (que también disparan)
    ability: s >= 0.15 ? L(0.3, 1) : 0, // usa los poderes especiales (sin mates) cuando sirven
    combo: s >= 0.65,            // ahorra energía para tanque + apoyo
    counterPush: s >= 0.5,       // apoya a los defensores que sobreviven y cruzan el río
  };
}

export const AI_PROFILES = { easy: profileForSkill(SKILL_OF.easy), normal: profileForSkill(SKILL_OF.normal), hard: profileForSkill(SKILL_OF.hard) };

// 3.0 (TD07): clasificadores exportados (sin cambios) para la IA de Touchdown (src/battle/touchdown/touchdownAI.js).
export const isAntiAir = (d) => d && d.type !== 'spell' && (d.targets || []).includes('air');
export const isTank = (d) => d && d.type === 'troop' && ((d.targets || []).includes('buildings') || (d.stats?.hp || 0) * (d.count || 1) >= 1500);
const isMimic = (d) => !!d && (d.abilities || []).some((a) => a.id === 'mimic');
export const isRanged = (d) => d && d.type === 'troop' && (d.stats?.range || 0) > 2;
export const isSplash = (d) => d && d.type !== 'spell' && (d.stats?.splashRadius || 0) > 0;
export const isDefensiveOnly = (d) => d && (d.aiRole === 'trap' || d.aiRole === 'decoy' || isPulseDecoy(d));
// 2.0: edificios de apoyo que no atacan (estandarte, farolillo, generador de gravedad, faro…): sirven cerca de la pelea,
// no en el centro del campo propio. 'ally' = ayudan a las tropas propias; 'field' = actúan sobre los enemigos.
const SUPPORT_ALLY = ['rage_aura', 'shield_aura', 'resurrect', 'heal_aura'];
const SUPPORT_FIELD = ['gravity_aura'];   // (el Faro, con su haz, va en el centro como un cañón)
const supportBuildingKind = (d) => {
  if (!d || d.type !== 'building' || d.since !== '2.0.0' || (d.stats?.damage || 0) > 0) return null;
  const ids = (d.abilities || []).map((a) => a.id);
  return ids.some((id) => SUPPORT_FIELD.includes(id)) ? 'field' : ids.some((id) => SUPPORT_ALLY.includes(id)) ? 'ally' : null;
};
export const dps = (d) => ((d.stats?.damage || 0) / Math.max(0.3, d.stats?.hitSpeed || 1)) * Math.max(1, d.count || 1);
// 2.0 edificios (B6): papeles especiales.
const hasAb = (d, id) => !!d && (d.abilities || []).some((a) => a.id === id);
export const isPump = (d) => hasAb(d, 'energy_pump');                                          // Molino: nunca para defender
export const isLobber = (d) => hasAb(d, 'lob_shot');                                           // Pirámide: asedio junto al río
export const isPulseDecoy = (d) => (d?.abilities || []).some((a) => a.id === 'slow_aura' && a.params?.pulse);   // Reloj: señuelo
export const isStarTemple = (d) => (d?.abilities || []).some((a) => a.id === 'meteor' && a.params?.passive === true);   // Templo: centro
const isDecoyLike = (d) => d?.aiRole === 'decoy' || isPulseDecoy(d);
// 2.0 Tetera Sanadora (edificio que cura, sin daño): solo vale junto a mis tropas; nunca sola.
export const isHealBuilding = (d) => !!d && d.type === 'building' && !(d.stats?.damage > 0) && hasAb(d, 'heal_aura');
const defenseValue = (d) => {
  if (!d || d.type === 'spell') return 0;
  if (isPump(d)) return 0;
  if ((d.targets || []).includes('buildings')) return 0.2 * dps(d);
  // 2.0: faro con haz giratorio: su daño real es el del haz (fracción del círculo que barre) y golpea a varios.
  const beam = (d.abilities || []).find((a) => a.id === 'sweep_beam');
  if (beam) { const p = beam.params || {}; const eff = (p.dps || 100) * Math.min(1, (p.arcDeg || 45) / 360) * 2.5; return Math.sqrt(Math.max(1, (d.stats?.hp || 100) * eff)) * 1.4; }
  // Edificios sin daño (señuelos, generadores, nidos) o trampas: valen por lo que distraen/aguantan.
  if (d.type === 'building' && (!(d.stats?.damage > 0) || d.aiRole === 'trap' || d.aiRole === 'decoy')) return Math.sqrt(Math.max(1, (d.stats?.hp || 100) * 100)) * 0.8;
  return Math.sqrt(Math.max(1, (d.stats?.hp || 100) * Math.max(1, d.count || 1) * dps(d))) * (1 + (d.stats?.splashRadius ? 0.4 : 0));
};

// Construye un mazo de 8 a partir del pool de la arena (garantiza antiaéreo y un tanque si es posible).
// Cartas 1.1.0, 2.0.0 y 3.8.0 legendarias/míticas: la IA solo las usa en dificultad difícil (o con mucha habilidad en la Subida de trofeos).
export function isPremiumNewCard(def) {
  return !!def && (def.since === '1.1.0' || def.since === '2.0.0' || def.since === '3.8.0') && (def.rarity === 'legendary' || def.rarity === 'mythic');
}
// 2.0: hechizos que no hacen daño (escudo, clonación, solo descubrir) no cuentan para «lanzar daño sobre un grupo».
const spellOf = (d) => d?.stats?.spell || d?.spell || {};
export const isSupportSpell = (d) => { const sp = spellOf(d); return sp.effect === 'shield' || !!sp.clone || sp.effect === 'heal'; };
// Daño total aproximado de un hechizo (incluye los rayos sucesivos del Nubarrón y la zona).
export const spellPower = (d) => { const sp = spellOf(d); return (sp.damage || 0) + (sp.strikes ? (sp.strikes.count || 0) * (sp.strikes.damage || 0) : 0) + (sp.zone ? (sp.zone.dps || 0) * (sp.zone.duration || 0) * 0.5 : 0); };
// 2.0 «a cualquier sitio» (AW7): Bola de Erizos, Mapache, Coco y Portal (con bloque anywhere; el Excavador no cuenta).
export const isAnywhere = (d) => !!anywhereOf(d);
export const isPortalCard = (d) => anywhereOf(d)?.delivery === 'portal';
// 3.8 Néctar Dorado (hechizo de curar): centro del grupo de tropas mías heridas dentro de `r`. Vale la pena con ≥ 2 tropas
// por debajo del 70 % de vida o con un tanque por debajo del 60 %. Determinista (empates por id). null si no compensa.
// Compartido con la IA de Touchdown (touchdownAI.js).
export function woundedClusterFor(st, side, r) {
  const mine = st.entities.filter((e) => e.alive && e.side === side && e.kind === 'unit' && !e.isClone && e.deployTimer <= 0 && !e.statuses?.poison);
  let best = null;
  for (const u of mine) {
    const near = mine.filter((o) => Math.hypot(o.x - u.x, o.y - u.y) <= r);
    const hurt = near.filter((o) => o.hp < o.maxHp * 0.7);
    const tank = near.some((o) => (o.maxHp || 0) >= 1500 && o.hp < o.maxHp * 0.6);
    if (hurt.length < 2 && !tank) continue;
    const missing = near.reduce((sum, o) => sum + (o.maxHp - o.hp), 0);
    if (!best || missing > best.missing || (missing === best.missing && u.id < best.id)) best = { x: u.x, y: u.y, count: hurt.length, tank, missing, id: u.id };
  }
  return best;
}
export function aiPoolFor(pool, defOf, difficulty = 'normal') {
  // La IA fácil no usa el Portal Cuántico (necesita combinarse con otra carta).
  const base = difficulty === 'easy' ? (pool || []).filter((id) => !isPortalCard(defOf(id))) : (pool || []);
  if (difficulty === 'hard') return base;
  const out = base.filter((id) => !isPremiumNewCard(defOf(id)));
  return out.length >= 8 ? out : (base.length >= 8 ? base : pool);
}

export function buildAIDeck(pool, defOf, rng) {
  // 3.3: la IA nunca usa las cartas exclusivas del Camino Online (aunque lleguen en el pool, p. ej. el mazo del jugador).
  const ids = [...new Set((pool || []).filter((id) => defOf(id) && !isExclusiveCard(defOf(id))))];
  const shuffled = rng.shuffle(ids);
  const deck = [];
  const take = (pred) => { const id = shuffled.find((x) => !deck.includes(x) && pred(defOf(x))); if (id) deck.push(id); };
  take(isAntiAir); take(isTank); take((d) => d.type === 'spell');
  for (const id of shuffled) { if (deck.length >= 8) break; if (!deck.includes(id)) deck.push(id); }
  // Si el pool tiene menos de 8, se repite.
  let i = 0; while (deck.length < 8 && ids.length) deck.push(ids[i++ % ids.length]);
  return deck.slice(0, 8);
}

// difficulty: 'easy'|'normal'|'hard' (modos normales) · skill: 0..1 (Subida de trofeos; tiene prioridad).
export function createAIController({ side = 1, difficulty = 'normal', skill = null, seed = 1 } = {}) {
  const prof = skill != null ? profileForSkill(skill) : (AI_PROFILES[difficulty] || AI_PROFILES.normal);
  const rng = createRng((seed ^ 0x5bd1e995) >>> 0);
  const depth = (y) => (side === 1 ? y : 32 - y);          // 0 = mi fondo, 32 = fondo rival
  const fromDepth = (d) => (side === 1 ? d : 32 - d);
  let timer = rng.range(0, prof.think);
  let threatSince = null;
  let support = null;
  let saveFor = null;   // { id, save }: ahorrar energía para una carta muy cara de la mano
  let abilityTimer = 0;
  let lastPushAt = 0;   // último ataque propio (para la iniciativa)

  const ctl = { side, difficulty, skill: prof.skill, profile: prof, decisions: 0, abilitiesUsed: 0 };
  // Desventaja de energía (la IA genera energía más despacio cuanto menos habilidad tiene).
  ctl.attach = (eng) => { const p = eng.state.players[side]; if (p && prof.elixir && prof.elixir !== 1) p.elixirMult *= prof.elixir; ctl.attachEvents?.(eng); };

  // Mejor grupo de tropas propias (para escudos/clones): {x, y, count, tank} o null.
  function allyCluster(st, r, filter = null) {
    const mine = st.entities.filter((e) => e.alive && e.side === side && e.kind === 'unit' && !e.isClone && e.deployTimer <= 0 && (!filter || filter(e)));
    let best = null;
    for (const u of mine) {
      const near = mine.filter((o) => Math.hypot(o.x - u.x, o.y - u.y) <= r);
      const fighting = near.some((o) => o.attacking);
      if (!fighting) continue;
      const tank = near.some((o) => (o.maxHp || 0) >= 1500 && o.rarity !== 'legendary');
      if (!best || near.length > best.count || (near.length === best.count && u.id < best.id)) best = { x: u.x, y: u.y, count: near.length, tank, id: u.id };
    }
    return best;
  }

  const woundedCluster = (st, r) => woundedClusterFor(st, side, r);
  function tryHeal(eng, affordable) {
    const healSp = affordable.find((c) => c.def.type === 'spell' && spellOf(c.def).effect === 'heal');
    if (!healSp) return false;
    const g = woundedCluster(eng.state, spellOf(healSp.def).radius || 2.5);
    if (!g || !rng.chance(prof.spells * 0.8)) return false;
    return play(eng, healSp.id, g.x, g.y) !== false;
  }

  function play(eng, cardId, x, y, { portal = false } = {}) {
    const p = eng.state.players[side];
    const def = eng.defOf(cardId);
    const enemy = eng.state.players[1 - side];
    let pos = { x, y };
    // AW7: cartas «a cualquier sitio»: NO se recolocan en mi zona; se empujan fuera de las zonas prohibidas y, si el punto
    // sigue sin ser legal, no se juegan.
    if (isAnywhere(def)) {
      const q = legalAnywherePoint(eng.state, side, def, x, y);
      if (!q || p.elixir + 1e-6 < (def.cost ?? 3)) return false;
      eng.enqueue({ tick: eng.state.tick + 1, side, type: 'deploy', payload: { cardId, x: +q.x.toFixed(2), y: +q.y.toFixed(2) } });
      ctl.decisions++; ctl.anywherePlays = (ctl.anywherePlays || 0) + 1;
      return true;
    }
    // Tropa por un portal propio abierto: el punto ya viene dentro del portal.
    if (portal && portalEligible(def)) {
      if (!checkDeploy(eng.state, side, def, x, y).ok || p.elixir + 1e-6 < (def.cost ?? 3)) return false;
      eng.enqueue({ tick: eng.state.tick + 1, side, type: 'deploy', payload: { cardId, x: +x.toFixed(2), y: +y.toFixed(2) } });
      ctl.decisions++; ctl.portalPlays = (ctl.portalPlays || 0) + 1;
      return true;
    }
    const anywhere = def.deployRule === 'anywhere';
    // Excavador: soltarlo lejos de todo enemigo y de las torres rivales lo desperdicia (sale ahí y camina). Si no defiende de
    // nada cerca, sale delante de la torre princesa rival más débil (como en su jugada de ataque).
    if (anywhere && def.type !== 'spell') {
      const et = eng.state.entities.filter((e) => e.kind === 'tower' && e.side !== side && e.alive !== false && e.hp > 0);
      const foeNear = eng.state.entities.some((e) => e.alive && e.side !== side && !isStructure(e) && Math.hypot(e.x - x, e.y - y) <= 3.5);
      const towerNear = et.some((t) => Math.hypot(t.x - x, t.y - y) <= 6);
      if (!foeNear && !towerNear) {
        const pr = et.filter((t) => t.towerType !== 'king');
        const target = pr.length ? pr.reduce((a, b) => (a.hp / a.maxHp < b.hp / b.maxHp || (a.hp / a.maxHp === b.hp / b.maxHp && a.id < b.id) ? a : b)) : et[0];
        if (target) pos = { x: target.x, y: target.y + (side === 1 ? -2.6 : 2.6) };
      }
    }
    if (def.type !== 'spell') {
      // 2.0 deployRule "anywhere" (Excavador): vale cualquier punto fuera del río y lejos del rey rival (misma regla que el motor).
      const ok = (q) => checkDeploy(eng.state, side, def, q.x, q.y).ok;
      if (!anywhere) pos = clampToDeployZone(side, x, y, enemy.destroyed);
      let tries = 0;
      while (!ok(pos) && tries++ < 8) {
        pos = anywhere ? { x: Math.max(1, Math.min(17, pos.x + rng.range(-1.5, 1.5))), y: Math.max(1, Math.min(31, pos.y + rng.range(-1.5, 1.5))) }
          : clampToDeployZone(side, pos.x + rng.range(-2, 2), pos.y + rng.range(-1.5, 1.5), enemy.destroyed);
      }
      if (anywhere && !ok(pos)) pos = clampToDeployZone(side, pos.x, pos.y, enemy.destroyed);
    }
    if (p.elixir + 1e-6 < (def.cost ?? 3)) return false;
    eng.enqueue({ tick: eng.state.tick + 1, side, type: 'deploy', payload: { cardId, x: +pos.x.toFixed(2), y: +pos.y.toFixed(2) } });
    ctl.decisions++;
    return true;
  }

  // Poderes especiales de mis tropas (la IA no responde operaciones: calidad 1). Una IA hábil los lanza cuando hay
  // enemigos cerca; una novata, tarde o a destiempo.
  function useAbilities(eng, dt) {
    if (!prof.ability) return;
    abilityTimer -= dt;
    if (abilityTimer > 0) return;
    abilityTimer = 0.5 + (1 - prof.skill) * 1.5;
    const st = eng.state;
    for (const u of st.entities) {
      if (!u.alive || u.side !== side || !u.active || u.deployTimer > 0 || u.active.cd > 0.05) continue;
      // Poderes con objetivo concreto (tragar, saltar, copiar…): solo si ahora mismo hay algo válido sobre lo que actuar.
      const can = activeCanUse(u, eng, 1);
      if (can === false) continue;
      if (can !== true) {
        // Alcance del poder: la lluvia de estrellas/meteoro busca grupos a (vista o 6) + 4 casillas (un edificio como el
        // Templo de las Estrellas, plantado al fondo de mi mitad, nunca tenía 2 enemigos a 6). Invocar tropas
        // (¡Abracadabra!) desde un edificio: 2 enemigos a 8 casillas, o uno fuerte (≥ 600 de vida).
        const aid = u.active.def?.id;
        const reach = aid === 'meteor' ? (u.sightRange || 6) + 4 : 6;
        const near = st.entities.filter((e) => e.alive && e.side !== side && Math.hypot(e.x - u.x, e.y - u.y) <= reach);
        const close = aid === 'summon_wave' && u.kind === 'building'
          ? st.entities.filter((e) => e.alive && e.side !== side && e.kind === 'unit' && Math.hypot(e.x - u.x, e.y - u.y) <= 8) : [];
        const summonOk = close.length >= 2 || close.some((e) => e.hp >= 600);
        const foes = near.filter((e) => !isStructure(e));
        // Meteoro: también merece la pena contra UNA tropa gorda (≥ 400 de vida) o si mi edificio está a punto de caer.
        const meteorOk = aid === 'meteor' && foes.length >= 1 && (foes.some((e) => e.hp >= 400) || u.hp < u.maxHp * 0.35);
        const useful = summonOk || meteorOk || foes.length >= (prof.skill >= 0.6 ? 2 : 1) || near.some(isStructure);
        if (!useful && !rng.chance((1 - prof.skill) * 0.15)) continue;
      }
      if (!rng.chance(prof.ability)) continue;
      eng.enqueue({ tick: st.tick + 1, side, type: 'ability', payload: { unitId: u.id, quality: 1 } });
      ctl.abilitiesUsed++;
      return;
    }
  }

  // Desde cuándo está cada carta en la mano (para que ninguna se quede atascada para siempre).
  const handSince = new Map();
  let nowT = 0;
  const heldFor = (id) => (handSince.has(id) ? nowT - handSince.get(id) : 0);
  ctl.update = function update(eng, dt) {
    if (eng.state.ended) return;
    nowT = eng.state.time;
    const handNow = eng.state.players[side]?.hand || [];
    for (const id of handNow) if (!handSince.has(id)) handSince.set(id, nowT);
    for (const id of [...handSince.keys()]) if (!handNow.includes(id)) handSince.delete(id);
    useAbilities(eng, dt);
    trackEnemy(eng);
    if (reactAnywhere(eng)) return;
    timer -= dt;
    if (timer > 0) return;
    timer = prof.think * rng.range(0.8, 1.2);
    const st = eng.state;
    const me = st.players[side];
    const hand = me.hand.map((id) => ({ id, def: eng.defOf(id) })).filter((c) => c.def);
    const affordable = hand.filter((c) => (c.def.cost ?? 3) <= me.elixir + 1e-6);
    // Amenazas: tropas enemigas en mi mitad (o a punto de cruzar).
    const threats = st.entities.filter((e) => e.alive && e.side !== side && !isStructure(e) && depth(e.y) < 19.5);
    if (threats.length) {
      if (threatSince == null) threatSince = st.time;
      if (st.time - threatSince < prof.reaction) return;
      if (rng.chance(prof.skip)) return;
      // Carta muy cara que lleva mucho en la mano (Sabueso, Coloso…): si ya se puede pagar y la amenaza no está encima de
      // mis torres, se juega ahora (si no, la defensa constante se gastaba siempre la energía y nunca salía).
      const longBig = (saveFor?.save && heldFor(saveFor.id) > 25 ? affordable.find((c) => c.id === saveFor.id) : null)
        || (prof.skill >= 0.3 ? affordable.find((c) => c.def.type === 'troop' && (c.def.cost || 0) >= 6 && heldFor(c.id) > 30) : null);
      if (longBig && !threats.some((e) => depth(e.y) < 7)) {
        const lx = rng.chance(0.5) ? 3.5 : 14.5;
        play(eng, longBig.id, lx, fromDepth(4));
        support = { lane: lx, until: st.time + 10, cardId: longBig.id, unitId: null };
        return;
      }
      // Una carta (no hechizo) que lleva más de 30 s en la mano y aún no se puede pagar: si la amenaza no aprieta, se
      // ahorra un poco para ella (si no, la IA gastaba siempre en las baratas y la legendaria de 5–6 nunca salía).
      const stuck = prof.skill >= 0.3 ? hand.filter((c) => c.def.type !== 'spell' && heldFor(c.id) > 30).sort((a, b) => heldFor(b.id) - heldFor(a.id))[0] : null;
      if (stuck && (stuck.def.cost || 3) > me.elixir && !threats.some((e) => depth(e.y) < 9) && me.elixir < (st.rules.maxElixir ?? 10) - 0.4) return;
      defend(eng, threats, affordable, me);
      return;
    }
    threatSince = null;
    const d0 = ctl.decisions;
    if (!usePortalNow(eng, hand, affordable, me)) {
      // Portal recién puesto con una tropa planeada: se guarda la energía para ella (antes se gastaba en otra carta y el
      // portal se cerraba vacío).
      if (portalPlan && st.time - portalPlan.at < 8 && st.entities.some((e) => e.alive && e.side === side && e.portal && e.portal.charges > 0)) return;
      attack(eng, hand, affordable, me);
    }
    if (ctl.decisions > d0) lastPushAt = st.time;
  };

  // ---------------------------------------------------------------- 2.0 «a cualquier sitio» (AW7)
  const spent = [];            // [tiempo, energía gastada acumulada del rival]
  let lastBigSpellAt = -99;    // último hechizo de daño ≥ 300 del rival
  const handledMarks = new Set();
  let portalPlan = null;       // { cardId, at } tropa que espera a salir por mi portal
  ctl.attachEvents = (eng) => {
    eng.on('deploy', (e) => { if (e.side !== side && e.def?.type === 'spell' && !isAnywhere(e.def) && spellPower(e.def) >= 300) lastBigSpellAt = eng.state.time; });
  };
  function trackEnemy(eng) {
    const t = eng.state.time;
    spent.push([t, eng.state.players[1 - side].elixirSpent || 0]);
    while (spent.length && spent[0][0] < t - 2.2) spent.shift();
  }
  const enemySpentRecently = () => (spent.length ? spent[spent.length - 1][1] - spent[0][1] : 0);
  const enemyPrincess = (st) => st.entities.filter((e) => e.kind === 'tower' && e.side !== side && e.towerType !== 'king' && e.alive);
  const weakestTower = (st) => {
    const pr = enemyPrincess(st);
    const list = pr.length ? pr : st.entities.filter((e) => (e.kind === 'tower' || e.kind === 'boss') && e.side !== side && e.alive);
    return list.length ? list.reduce((a, b) => (a.hp / a.maxHp < b.hp / b.maxHp - 1e-9 || (Math.abs(a.hp / a.maxHp - b.hp / b.maxHp) <= 1e-9 && a.id < b.id) ? a : b)) : null;
  };
  // Punto de presión delante de la torre rival más débil, justo fuera de su zona prohibida. Antes era SIEMPRE el mismo
  // punto (recto hacia el río): muy previsible y, en las torres de abajo (las del jugador), la marca de aterrizaje tapaba la
  // barra de vida de la torre (se dibuja ~4,7 casillas por encima de su centro). Ahora elige al azar entre varios ángulos
  // (sobre todo hacia el centro del campo) y distancias, siempre legal y lejos de esa barra.
  // Barra de vida de una torre princesa: ~4,7 casillas por encima de su centro, con la insignia de nivel a la izquierda.
  // La marca de aterrizaje es una elipse de ~1,5 × 1,2 casillas.
  // `rx`/`ry`: semiejes de la marca (por defecto la de ~1,2–1,5 casillas; el Portal la tiene mayor, radio 1,6).
  const coversTowerBar = (st, q, rx = 1.5, ry = 1.2) => st.entities.some((t) => {
    if (t.kind !== 'tower' || !t.alive || t.towerType === 'king') return false;
    const dx = Math.max(0, Math.abs(q.x - (t.x - 0.55)) - 1.85) / rx;
    const dy = Math.max(0, Math.abs(q.y - (t.y - 4.7)) - 0.3) / ry;
    return dx * dx + dy * dy < 1;
  });
  function pressurePoint(st, def) {
    const t = weakestTower(st);
    if (!t) return null;
    const aw = anywhereOf(def);
    const king = t.kind === 'boss' || t.towerType === 'king';
    const r = (king ? Math.max(aw.kingKeepout ?? aw.towerKeepout, aw.towerKeepout) : aw.towerKeepout) + 0.4;
    const toRiver = side === 1 ? -1 : 1;   // la torre rival está en la otra mitad: hacia el río = hacia mí
    const toCenter = t.x < CENTER_X ? 1 : t.x > CENTER_X ? -1 : (rng.chance(0.5) ? 1 : -1);
    const classic = { x: t.x + toCenter * 0.5, y: t.y + toRiver * r, tower: t };
    // El Coco se planta en el punto de siempre (su brote tiene que aguantar); solo se aparta si taparía la barra de vida.
    if (aw.delivery === 'seed' && checkDeploy(st, side, def, classic.x, classic.y).ok && !coversTowerBar(st, classic)) return classic;
    // Ángulos desde «recto hacia el río», girando hacia el centro; se queda con los 2 primeros válidos (lo más parecido al
    // punto de siempre) y elige uno al azar, con algo de distancia extra al azar.
    const cands = [];
    for (const deg of [7, 20, 35, 50, 62]) {
      if (cands.length >= 2) break;
      const a = (deg * Math.PI) / 180; const d = r + 0.05 + rng.range(0, 0.35);
      const q = { x: t.x + toCenter * Math.sin(a) * d, y: t.y + toRiver * Math.cos(a) * d };
      if (q.x < 1 || q.x > 17 || !checkDeploy(st, side, def, q.x, q.y).ok || coversTowerBar(st, q)) continue;
      cands.push({ x: +q.x.toFixed(2), y: +q.y.toFixed(2), tower: t });
    }
    if (!cands.length) return classic;
    return rng.pick(cands);
  }
  // Sitio del Portal: delante de la torre rival más débil, lo más cerca que deje su zona prohibida. Antes era SIEMPRE el
  // mismo punto (x 3,5 o 14,5 a profundidad 19,3) y, en las torres del jugador, su marca (radio 1,6, más grande que las
  // demás) tapaba en parte la barra de vida. Ahora prueba varias x (hacia el centro) y profundidades, descarta las que
  // taparían una barra (con la elipse real del portal y algo de margen) y elige al azar entre las más profundas.
  function portalSpot(st, def) {
    const wt = weakestTower(st);
    const lane = wt && wt.x < CENTER_X ? 3.5 : 14.5;
    const toCenter = lane < CENTER_X ? 1 : -1;
    const rad = (def.abilities || []).find((a) => a.id === 'portal_gate')?.params?.radius || 1.6;
    const rx = rad * 1.08 * 1.12; const ry = rx * 0.8;
    const cands = [];
    for (const d of [19.3, 18.9, 18.5, 18.1]) {
      for (const off of [-1, 0, 1.2, 2.4, 3.6]) {
        const q = { x: +(lane + toCenter * off + rng.range(-0.25, 0.25)).toFixed(2), y: +fromDepth(d + rng.range(-0.1, 0.1)).toFixed(2), d };
        if (q.x < 1 || q.x > 17 || !checkDeploy(st, side, def, q.x, q.y).ok || coversTowerBar(st, q, rx, ry)) continue;
        cands.push(q);
      }
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.d - a.d);
    return rng.pick(cands.slice(0, 4));
  }
  const foesNear = (st, q, r) => st.entities.some((e) => e.alive && e.side !== side && e.kind === 'unit' && !e.carrier && Math.hypot(e.x - q.x, e.y - q.y) < r);
  const lvlMul = (eng, id) => Math.pow(1.1, (eng.levelFor(side, id) || 1) - 1);
  // ¿El vuelo del globo pasa a < 4 casillas de un antiaéreo rival vivo (tropa o edificio)?
  function laneRisky(st, x, y) {
    const a = ownDeployLine(side, x, y); const b = { x, y };
    const vx = b.x - a.x; const vy = b.y - a.y; const L2 = vx * vx + vy * vy || 1;
    return st.entities.some((e) => {
      if (!e.alive || e.side === side || (e.kind !== 'unit' && e.kind !== 'building') || !(e.targets || []).includes('air') || !(e.damage > 0)) return false;
      const k = Math.max(0, Math.min(1, ((e.x - a.x) * vx + (e.y - a.y) * vy) / L2));
      return Math.hypot(e.x - (a.x + vx * k), e.y - (a.y + vy * k)) < 4;
    });
  }
  // Snipe del Mapache: tropa rival a distancia o sanadora, débil y sola.
  function snipeTarget(eng, def) {
    const st = eng.state;
    const hit2 = 2 * (def.stats?.damage || 100) * lvlMul(eng, def.id);
    const cands = st.entities.filter((e) => e.alive && e.side !== side && e.kind === 'unit' && !e.carrier && !e.rooted && !e.untargetable && !e.air
      && ((e.range || 0) > 2 || (e.abilities || []).some((a) => a.id === 'heal_aura')) && e.hp <= hit2
      && !st.entities.some((o) => o !== e && o.alive && o.side !== side && o.kind === 'unit' && !o.carrier && Math.hypot(o.x - e.x, o.y - e.y) < 2.5));
    cands.sort((a, b) => a.hp - b.hp || a.id - b.id);
    for (const e of cands) {
      const fwd = e.side === 0 ? -0.6 : 0.6;
      const q = legalAnywherePoint(st, side, def, e.x, e.y + fwd);
      if (q && Math.hypot(q.x - e.x, q.y - e.y) < 1.6) return q;
    }
    return null;
  }
  // Energía para Portal + tropa que empuja (difícil: 1 menos, porque llega mientras se abre).
  const portalNeed = (portalDef, troopDef) => (portalDef.cost || 2) + (troopDef.cost || 5) - (prof.skill >= 0.9 ? 1 : 0);
  const isPusher = (d) => portalEligible(d) && (isTank(d) || (d.targets || []).includes('buildings'));
  // Intento de jugar una carta «a cualquier sitio». force = la energía se desborda (se relajan las condiciones).
  function anywhereAttack(eng, affordable, me, { force = false, defending = false } = {}) {
    if (prof.skill < 0.15 && !force) return false;
    const st = eng.state;
    for (const c of affordable.filter((x) => isAnywhere(x.def))) {
      const aw = anywhereOf(c.def);
      if (aw.delivery === 'balloon') {
        const sn = snipeTarget(eng, c.def);
        const risky = (q) => (prof.skill >= 0.9 || (prof.skill >= 0.5 && rng.chance(0.5))) && laneRisky(st, q.x, q.y);
        if (sn && prof.skill >= 0.5 && !risky(sn)) { if (play(eng, c.id, sn.x, sn.y)) return true; }
        if (defending) continue;
        const q = pressurePoint(st, c.def);
        if (q && (force || !foesNear(st, q, 3)) && !risky(q) && rng.chance(force ? 1 : 0.35 + prof.skill * 0.5)) { if (play(eng, c.id, q.x, q.y)) return true; }
      } else if (defending) continue;
      else if (aw.delivery === 'throw') {
        const q = pressurePoint(st, c.def);
        const punish = prof.skill >= 0.9 && enemySpentRecently() >= 5;
        if (q && (force || punish || !foesNear(st, q, 3)) && rng.chance(force || punish ? 1 : 0.35 + prof.skill * 0.5)) { if (play(eng, c.id, q.x, q.y)) return true; }
      } else if (aw.delivery === 'seed') {
        const q = pressurePoint(st, c.def);
        const safe = prof.skill < 0.3 || foesNear(st, q || { x: -99, y: -99 }, 4) || st.time - lastBigSpellAt < 5;
        // El Coco solo al otro lado si el rival acaba de gastar (no puede romper el brote) o mis tropas ya empujan allí.
        const pushing = st.entities.some((e) => e.alive && e.side === side && e.kind === 'unit' && depth(e.y) > 17 && e.hp >= 500);
        const window = prof.skill < 0.5 || pushing || enemySpentRecently() >= 4;
        if (q && !safe && window && rng.chance(0.35 + prof.skill * 0.5)) { if (play(eng, c.id, q.x, q.y)) return true; }
        else if (q && !safe && !window && !force) continue;
        else if (safe && (force || rng.chance(0.4))) {
          // Alternativa segura: en mi mitad junto a mi puente del carril de ataque (como un despliegue normal con retraso).
          const lane = q?.tower?.x ?? (rng.chance(0.5) ? 3.5 : 14.5);
          if (play(eng, c.id, lane < CENTER_X ? 3.5 : 14.5, fromDepth(13.5))) return true;
        }
      } else if (aw.delivery === 'portal') {
        if (prof.skill < 0.3) continue;
        const pushers = affordable.concat([]).filter((x) => portalEligible(x.def) && (isTank(x.def) || (x.def.targets || []).includes('buildings')));
        const handPushers = me.hand.map((id) => ({ id, def: eng.defOf(id) })).filter((x) => x.def && portalEligible(x.def) && (isTank(x.def) || (x.def.targets || []).includes('buildings')));
        const t = handPushers.sort((a, b) => (b.def.cost || 0) - (a.def.cost || 0))[0] || pushers[0];
        if (!t) continue;
        if (me.elixir + 1e-6 < Math.min(portalNeed(c.def, t.def), (st.rules.maxElixir ?? 10))) continue;
        const q = portalSpot(st, c.def);
        if (q && play(eng, c.id, q.x, q.y)) { portalPlan = { cardId: t.id, at: st.time }; return true; }
      }
    }
    return false;
  }
  // Mi portal está abierto: la tropa planeada (o cualquier tropa barata pasados 4 s) sale por él, desplazada hacia la torre.
  function usePortalNow(eng, hand, affordable, me) {
    const st = eng.state;
    const ports = openPortals(st, side);
    if (!ports.length) { if (portalPlan && st.time - portalPlan.at > 12) portalPlan = null; return false; }
    const pt = ports.sort((a, b) => a.unit.id - b.unit.id)[0];
    const wt = weakestTower(st);
    let dx = 0; let dy = side === 1 ? 1 : -1;
    if (wt) { const d = Math.hypot(wt.x - pt.x, wt.y - pt.y) || 1; dx = (wt.x - pt.x) / d; dy = (wt.y - pt.y) / d; }
    const k = Math.min(1.0, pt.radius - 0.2);
    const x = pt.x + dx * k; const y = pt.y + dy * k;
    const planned = portalPlan && affordable.find((c) => c.id === portalPlan.cardId);
    const waited = portalPlan ? st.time - portalPlan.at > 5 : true;
    const pick = planned || (waited ? affordable.filter((c) => portalEligible(c.def)).sort((a, b) => (b.def.cost || 0) - (a.def.cost || 0))[0] : null);
    if (!pick) return false;
    if (play(eng, pick.id, x, y, { portal: true })) { if (planned) portalPlan = null; return true; }
    return false;
  }
  // Reacciones rápidas (cada tick): hechizo de área sobre la marca de aterrizaje rival (0,2 s antes de que llegue) o sobre un
  // brote que crece; solo IA con habilidad. Una vez por marca/brote.
  function reactAnywhere(eng) {
    if (prof.skill < 0.5) return false;
    const st = eng.state; const me = st.players[side];
    const spells = me.hand.map((id) => ({ id, def: eng.defOf(id) }))
      .filter((c) => c.def && c.def.type === 'spell' && !isAnywhere(c.def) && !isSupportSpell(c.def) && !spellOf(c.def).shape && (spellOf(c.def).damage || 0) > 0 && (c.def.cost ?? 3) <= me.elixir + 1e-6);
    if (!spells.length) return false;
    const strong = (c, hp) => (spellOf(c.def).damage || 0) * lvlMul(eng, c.id) >= hp;
    for (const t of st.telegraphs) {
      if (t.kind !== 'landing' || t.side === side || t.delivery !== 'throw' || handledMarks.has(t.id)) continue;
      const left = t.duration - t.t;
      if (left > 0.35 || left < 0.05) continue;
      handledMarks.add(t.id);
      const kids = eng.defOf(eng.defOf(t.cardId)?.stats?.spell?.spawn?.unit);
      const sp = spells.filter((c) => (spellOf(c.def).radius || 0) >= 1.5 && strong(c, (kids?.stats?.hp || 140) * 1.1)).sort((a, b) => (a.def.cost || 0) - (b.def.cost || 0))[0];
      if (sp && rng.chance(prof.spells)) { play(eng, sp.id, t.x, t.y); return true; }
    }
    for (const e of st.entities) {
      if (!e.alive || e.side === side || !e.rooted || !e.payload || handledMarks.has(`s${e.id}`) || depth(e.y) > 21) continue;
      handledMarks.add(`s${e.id}`);
      const sp = spells.filter((c) => strong(c, e.hp)).sort((a, b) => (a.def.cost || 0) - (b.def.cost || 0))[0];
      if (sp && rng.chance(prof.spells * 0.8)) { play(eng, sp.id, e.x, e.y); return true; }
    }
    return false;
  }

  // Valor de una carta para frenar esta amenaza (contrarrestar: antiaéreo contra voladores, daño en área contra
  // grupos, tropas que paran a los «rompetorres»…).
  function counterScore(d, info) {
    let v = defenseValue(d) / (d.cost || 3);
    if (info.hasAir) v *= isAntiAir(d) || isMimic(d) ? 1.6 : 0.4;
    // AW7: un globo rival en vuelo → antiaéreo; un brote que crece o una marca de aterrizaje rival → daño en área.
    if (info.balloon && isAntiAir(d)) v *= 1.6;
    if (info.landing && isSplash(d)) v *= 1.5;
    if (info.swarm && isSplash(d)) v *= 1.8;
    if (info.swarm && (d.count || 1) === 1 && !isSplash(d) && (d.stats?.hp || 0) < 900) v *= 0.7;
    if (info.hunter && d.type === 'building') v *= 1.6;   // un edificio distrae a los que solo atacan torres
    if (info.hunter && (d.count || 1) >= 2 && !info.hasAir) v *= 1.3;
    if (info.big && dps(d) > 150) v *= 1.3;
    if (d.aiRole === 'trap') v *= info.groundLead ? 1.2 : 0;   // las trampas solo saltan con tropas terrestres
    // 2.0 (M8): «counters» de la carta atacante = cartas que la frenan bien; y descubrir a los invisibles/bajo tierra.
    if (info.counterIds?.has(d.id)) v *= 1 + prof.skill;
    if (info.hidden && (d.abilities || []).some((a) => a.id === 'sweep_beam' || a.id === 'pulse_aura')) v *= 1.5;
    if (info.hunter && isDecoyLike(d)) v *= 1.3;
    // 2.0 edificios: la Lupa derrite a los grandes; el Templo y su lluvia de estrellas, contra enjambres.
    if (info.big && hasAb(d, 'inferno_ramp')) v *= 1.8;
    if (info.swarm && isStarTemple(d)) v *= 1.5;
    // 2.0: el Mimético copia al enemigo que tiene cerca: brilla contra una tropa grande que no sea legendaria.
    if (isMimic(d) && (info.big || info.copyable)) v *= 2;
    // Carta que lleva mucho tiempo en la mano sin jugarse: un empujón para que el mazo rote (si no, se quedaba atascada).
    const held = info.heldFor?.(d.id) || 0;
    if (held > 18) v *= 1 + Math.min(1, (held - 18) / 20);
    return v;
  }

  function defend(eng, threats, affordable, me) {
    const st = eng.state;
    if (!affordable.length) return;
    // Carril más amenazado
    const laneScore = { left: 0, right: 0 };
    for (const t of threats) laneScore[t.x < CENTER_X ? 'left' : 'right'] += t.hp * (1 + (t.damage || 0) / 100);
    const lane = laneScore.left >= laneScore.right ? 'left' : 'right';
    const laneThreats = threats.filter((t) => (t.x < CENTER_X ? 'left' : 'right') === lane);
    const lead = laneThreats.reduce((a, b) => (depth(a.y) < depth(b.y) ? a : b), laneThreats[0]);
    const hasAir = laneThreats.some((t) => t.air);
    const threatHp = laneThreats.reduce((s, t) => s + t.hp, 0);
    const info = {
      hasAir,
      swarm: laneThreats.filter((t) => (t.maxHp || t.hp) < 450).length >= 3,
      hunter: laneThreats.some((t) => (t.targets || []).includes('buildings')),
      big: laneThreats.some((t) => (t.maxHp || t.hp) >= 1500),
      groundLead: !lead.air,
      counterIds: new Set(laneThreats.flatMap((t) => t.def?.counters || [])),
      hidden: laneThreats.some((t) => t.cloaked || t.burrowed),
      copyable: laneThreats.some((t) => !['legendary', 'mythic'].includes(t.def?.rarity) && (t.damage || 0) >= 120),
      heldFor,
      balloon: st.entities.some((e) => e.alive && e.side !== side && e.carrier),
      landing: st.entities.some((e) => e.alive && e.side !== side && e.rooted && e.payload) || st.telegraphs.some((t) => t.kind === 'landing' && t.side !== side),
    };
    // AW7: el Mapache caza a la tropa a distancia rival que se ha quedado sola (también defendiendo).
    if (anywhereAttack(eng, affordable, me, { defending: true })) return;
    // 2.0: un hechizo que descubre (Tormenta de Arena) contra invisibles o bajo tierra.
    const hiddenLead = laneThreats.find((t) => t.cloaked || t.burrowed);
    if (hiddenLead && prof.skill >= 0.3) {
      const rv = affordable.find((c) => c.def.type === 'spell' && spellOf(c.def).reveal);
      if (rv && rng.chance(prof.spells)) { play(eng, rv.id, hiddenLead.x, hiddenLead.y + (side === 1 ? -0.5 : 0.5)); return; }
    }
    // 2.0: Bendición de Escudos cuando mis tropas pelean en grupo (≥ 3) o mi tanque aguanta el golpe.
    const shieldSp = affordable.find((c) => c.def.type === 'spell' && spellOf(c.def).effect === 'shield');
    if (shieldSp && rng.chance(prof.spells * 0.8)) {
      const g = allyCluster(st, spellOf(shieldSp.def).radius || 3);
      if (g && (g.count >= 3 || g.tank)) { play(eng, shieldSp.id, g.x, g.y); return; }
    }
    // 3.8: Néctar Dorado sobre mis tropas heridas que están defendiendo.
    if (tryHeal(eng, affordable)) return;
    // Hechizo sobre grupo
    const spells = affordable.filter((c) => c.def.type === 'spell' && !isAnywhere(c.def) && !isSupportSpell(c.def) && !spellOf(c.def).shape && spellPower(c.def) > 0);
    if (spells.length && rng.chance(prof.spells)) {
      // La IA hábil elige el hechizo que más daño hace al grupo; la novata, el primero.
      const sp = prof.skill >= 0.5 ? spells.slice().sort((a, b) => spellPower(b.def) - spellPower(a.def))[0] : spells[0];
      const cl = bestCluster(st.entities, side, { radius: sp.def.stats?.spell?.radius || 2.5 });
      if (cl && cl.count >= prof.minCluster && depth(cl.y) < 22) {
        const lead2 = side === 1 ? -0.6 : 0.6; // anticipar avance
        play(eng, sp.id, cl.x, cl.y + lead2);
        return;
      }
    }
    // Hechizos 1.1.0 con papel especial: muro (invoca bloques) delante del atacante terrestre que va primero;
    // transformación (calabaza) sobre una amenaza grande que no sea legendaria/mítica.
    const leadD = depth(lead.y);
    const special = affordable.filter((c) => c.def.type === 'spell' && !isAnywhere(c.def) && (c.def.stats?.spell?.spawn || c.def.stats?.spell?.polymorph || c.def.stats?.spell?.shape));
    for (const sp of special) {
      const spl = sp.def.stats.spell;
      if (!rng.chance(prof.spells)) continue;
      // 2.0 Muro de Llamas: de lado a lado, delante del atacante terrestre que va primero (le corta el paso).
      // Encima del grupo que llega (el impacto les da ya y siguen ardiendo al cruzar), un poco por delante según su velocidad.
      // 3.8 Ola Revoltosa: una franja SIN zona (golpe único) no se gasta en una tropa suelta: hacen falta ≥ 2 terrestres dentro.
      if (spl.shape && !spl.zone && !lead.air && leadD > 3 && leadD < 18) {
        const hw = (spl.shape.length ?? 7) / 2; const hh = (spl.shape.width ?? 1.2) / 2 + 0.4;
        const sx = Math.max(3.5, Math.min(14.5, lead.x));
        const inStrip = st.entities.filter((e) => e.alive && e.side !== side && e.kind === 'unit' && !e.air && Math.abs(e.x - sx) <= hw && Math.abs(e.y - lead.y) <= hh).length;
        if (inStrip >= 2) { play(eng, sp.id, sx, lead.y); return; }
        continue;
      }
      if (spl.shape && !lead.air && leadD > 3 && leadD < 18) { play(eng, sp.id, Math.max(3.5, Math.min(14.5, lead.x)), fromDepth(Math.max(3, leadD - 0.6 * Math.min(2, lead.speed || 1)))); return; }
      if (spl.spawn && !lead.air && leadD > 4 && leadD < 17) { play(eng, sp.id, lead.x, fromDepth(Math.max(3, leadD - 1.8))); return; }
      if (spl.polymorph && !lead.isBoss && (lead.maxHp || lead.hp) >= 1000 && !['legendary', 'mythic'].includes(lead.def?.rarity)) {
        play(eng, sp.id, lead.x, lead.y + (side === 1 ? -0.4 : 0.4)); return;
      }
    }
    // Pirámide: defiende desde el centro (9, profundidad 9) solo si la amenaza aún está a ≥ 5 casillas (tiene zona muerta).
    const lobOk = Math.hypot(lead.x - CENTER_X, lead.y - fromDepth(9)) >= 5 && !lead.air;
    // AW7: de las «a cualquier sitio» solo defienden el Mapache (en mi mitad baja casi como una tropa normal) y el Coco en su
    // alternativa segura (en mi mitad) si la amenaza aún está lejos (tarda ≈ 4,5 s en brotar). La Bola y el Portal, nunca.
    const awDefends = (d) => anywhereOf(d)?.delivery === 'balloon';
    const healSpot = allyCluster(st, 4);
    const healOk = !!healSpot && healSpot.count >= 2 && Math.hypot(healSpot.x - lead.x, healSpot.y - lead.y) < 6;
    let cands = affordable.filter((c) => c.def.type !== 'spell' && (!isAnywhere(c.def) || awDefends(c.def)) && defenseValue(c.def) > 0 && !(c.def.aiRole === 'trap' && lead.air) && (!isLobber(c.def) || lobOk) && (!isHealBuilding(c.def) || healOk));
    // (El Mimético cuenta como antiaéreo: copia también a quién ataca el volador que tiene cerca.)
    if (hasAir && rng.chance(0.4 + prof.skill * 0.6)) { const aa = cands.filter((c) => isAntiAir(c.def) || isMimic(c.def)); if (aa.length) cands = aa; }
    if (!cands.length) return;
    let pick;
    const stale = prof.skill >= 0.3 ? cands.filter((c) => heldFor(c.id) > 30).sort((a, b) => heldFor(b.id) - heldFor(a.id))[0] : null;
    if (stale && threatHp >= 500 && rng.chance(0.4 + prof.skill * 0.4)) pick = stale;   // la que espera mucho en la mano sale ya
    else if (rng.chance(prof.counter)) {
      cands.sort((a, b) => counterScore(b.def, info) - counterScore(a.def, info));
      pick = cands[0];
      // No gastar de más si la amenaza es pequeña.
      if (threatHp < 500) { const cheap = cands.filter((c) => (c.def.cost || 3) <= 3); if (cheap.length) pick = cheap[0]; }
    } else pick = cands[rng.int(0, cands.length - 1)];
    const d = pick.def;
    const leadDepth = depth(lead.y);
    let x; let y;
    if (isHealBuilding(d) && healOk) {
      // Tetera: pegada a mis tropas que ya pelean (cura a todas las de alrededor).
      const own = healSpot; x = own.x; y = depth(own.y) <= 15 ? own.y : fromDepth(15);
    } else if (d.aiRole === 'trap' && !lead.air) {
      // Trampa: en el camino del atacante, lo bastante por delante para que esté armada cuando llegue
      // (despliegue + armado ≈ 2 s) y hacia su torre objetivo.
      const towerX = lane === 'left' ? 3.5 : 14.5;
      const ahead = 2.5 + 2 * Math.min(1.6, lead.speed || 1);
      x = lead.x + (towerX - lead.x) * 0.3; y = fromDepth(Math.max(4, Math.min(14, leadDepth - ahead)));
    } else if (isLobber(d)) {
      x = CENTER_X; y = fromDepth(9);
    } else if (isStarTemple(d)) {
      // Templo: en el centro para cubrir los dos puentes con su alcance 9.
      x = CENTER_X; y = fromDepth(10);
    } else if (isPulseDecoy(d)) {
      // Reloj de Arena: en el camino del atacante, un poco por delante (como el Generador de Gravedad), para que todo el
      // grupo pase por su aura lenta mientras mis torres disparan; los rompetorres se desvían hacia él.
      const towerX = lane === 'left' ? 3.5 : 14.5;
      x = lead.x * 0.6 + towerX * 0.4; y = fromDepth(Math.max(5, Math.min(11, leadDepth - 2.5)));
    } else if (isDecoyLike(d)) {
      // Señuelo: entre el atacante y mi torre de ese carril.
      const towerX = lane === 'left' ? 3.5 : 14.5;
      x = (lead.x + towerX) / 2 + (CENTER_X - towerX) * 0.15; y = fromDepth(Math.max(5, Math.min(11, leadDepth - 3)));
    } else if (d.type === 'building' && supportBuildingKind(d)) {
      // 2.0: edificio de apoyo en el camino del atacante, entre él y mi torre (donde va a ser la pelea).
      const towerX = lane === 'left' ? 3.5 : 14.5;
      const field = supportBuildingKind(d) === 'field';
      x = field ? lead.x * 0.6 + towerX * 0.4 : (lead.x + towerX) / 2; y = fromDepth(Math.max(5, Math.min(field ? 11 : 9.5, leadDepth - (field ? 2.5 : 3.5))));
    } else if (d.type === 'building') {
      x = CENTER_X + (lane === 'left' ? -1.5 : 1.5); y = fromDepth(prof.nearTower ? 8.5 : 9.5);
    } else if (prof.nearTower) {
      // Cerca de mi torre princesa: las torres ayudan a defender (y el rival no se acerca a la suya).
      const towerX = lane === 'left' ? 3.5 : 14.5;
      x = (lead.x + towerX) / 2;
      y = fromDepth(isRanged(d) ? Math.max(4, Math.min(9, leadDepth - 4)) : Math.max(6, Math.min(11, leadDepth - 2)));
    } else if (isRanged(d)) {
      x = lead.x; y = fromDepth(Math.max(4, Math.min(14, leadDepth - 4)));
    } else {
      x = lead.x; y = fromDepth(Math.max(5, Math.min(14.5, leadDepth - 2)));
    }
    x += rng.range(-prof.offset, prof.offset); y += rng.range(-prof.offset, prof.offset) * 0.5;
    play(eng, pick.id, x, y);
  }

  function initiativeAttack(eng, affordable, me, laneX) {
    const opts = affordable.filter((c) => c.def.type === 'troop' && !isAnywhere(c.def) && !isDefensiveOnly(c.def) && !isPump(c.def)
      && (c.def.cost ?? 3) <= 5 && (c.def.cost ?? 3) <= me.elixir + 1e-6);
    if (!opts.length) return false;
    // Hábil: la de más daño por energía; novata: una cualquiera (a veces la primera de la mano).
    const c = rng.chance(prof.skill) ? opts.slice().sort((a, b) => dps(b.def) / (b.def.cost || 3) - dps(a.def) / (a.def.cost || 3))[0] : opts[rng.int(0, opts.length - 1)];
    const y = fromDepth(isRanged(c.def) ? 12 : 14.2);
    if (!play(eng, c.id, laneX + rng.range(-prof.offset, prof.offset), y)) return false;
    ctl.initiatives = (ctl.initiatives || 0) + 1;
    return true;
  }

  function attack(eng, hand, affordable, me) {
    const st = eng.state;
    const enemyTowers = st.entities.filter((e) => e.kind === 'tower' && e.side !== side);
    const maxE = st.rules.maxElixir ?? 10;
    // Rematar torre con hechizo.
    if (prof.finish) {
      for (const c of affordable) {
        if (c.def.type !== 'spell' || isAnywhere(c.def)) continue;
        const sp = c.def.stats?.spell || {};
        const tdmg = (sp.damage || 0) * (sp.towerDamagePct ?? 0.3) * Math.pow(1.1, (eng.levelFor(side, c.id) || 1) - 1);
        const t = enemyTowers.find((tw) => tw.hp <= tdmg);
        if (t) { play(eng, c.id, t.x, t.y); return; }
      }
    }
    // Carril objetivo: torre princesa rival con menos vida.
    const princess = enemyTowers.filter((t) => t.towerType !== 'king');
    let laneX = rng.chance(0.5) ? 3.5 : 14.5;
    if (princess.length) { const weakest = princess.reduce((a, b) => (a.hp / a.maxHp < b.hp / b.maxHp ? a : b)); laneX = weakest.x; }
    if (princess.length === 1) laneX = princess[0].x === 3.5 ? 14.5 : 3.5; // empujar por el carril abierto a veces
    if (princess.length === 1 && rng.chance(0.5)) laneX = princess[0].x;
    // 2.0 Molino de la Tormenta: solo sin amenazas (estamos en attack), con energía ≥ 7 y sin otro molino vivo: detrás de mi rey.
    const pump = affordable.find((c) => isPump(c.def));
    if (pump && me.elixir >= 7 && !st.entities.some((e) => e.alive && e.side === side && isPump(e.def))) {
      ctl.pumps = (ctl.pumps || 0) + 1;
      if (play(eng, pump.id, ctl.pumps % 2 ? 5 : 13, fromDepth(1.5))) return;
    }
    // Apoyo detrás del tanque
    if (support && st.time < support.until && prof.support) {
      if (support.unitId == null) {
        // localizar el tanque desplegado (el más reciente de esa carta)
        for (const e of st.entities) if (e.side === side && e.defId === support.cardId && e.alive) support.unitId = e.id;
      }
      const tank = st.entities.find((e) => e.id === support.unitId && e.alive);
      // Tetera detrás del tanque (en mi campo, por donde va a pasar): lo cura mientras empuja con su apoyo.
      const heal = affordable.find((c) => isHealBuilding(c.def));
      if (tank && heal && depth(tank.y) < 14.5 && rng.chance(0.5 + prof.skill * 0.4)) {
        play(eng, heal.id, tank.x + rng.range(-0.6, 0.6), fromDepth(Math.max(2, Math.min(14.5, depth(tank.y) + 1))));
        return;
      }
      const sup = affordable.filter((c) => c.def.type === 'troop' && !isTank(c.def) && (c.def.cost || 3) <= me.elixir);
      if (tank && sup.length) {
        // La IA hábil pone detrás tropas a distancia o con daño en área; la novata, la que más pega.
        sup.sort((a, b) => (prof.skill >= 0.5 ? (isSplash(b.def) ? 1 : 0) - (isSplash(a.def) ? 1 : 0) : 0)
          || (isRanged(b.def) ? 1 : 0) - (isRanged(a.def) ? 1 : 0) || dps(b.def) - dps(a.def));
        const dy = depth(tank.y) - 1.5;
        play(eng, sup[0].id, tank.x + rng.range(-0.8, 0.8), fromDepth(Math.max(2, Math.min(14.5, dy))));
        support = null;
        return;
      }
    }
    // 2.0: Excavador (deployRule "anywhere"): sale justo delante de la torre princesa más débil (no junto al rey).
    const digger = affordable.find((c) => c.def.deployRule === 'anywhere' && !isAnywhere(c.def));
    if (digger && prof.skill >= 0.2 && me.elixir >= Math.min(maxE - 0.5, (digger.def.cost || 4) + (prof.combo ? 2 : 0)) && rng.chance(0.35 + prof.skill * 0.5)) {
      const target = princess.length ? princess.reduce((a, b) => (a.hp / a.maxHp < b.hp / b.maxHp ? a : b)) : enemyTowers[0];
      if (target) { play(eng, digger.id, target.x + rng.range(-prof.offset, prof.offset) * 0.5, target.y + (side === 1 ? -2.6 : 2.6)); return; }
    }
    // 2.0: Duplicador Cuántico / Bendición de Escudos sobre mi grupo que ataca al otro lado del río.
    const pushSp = affordable.filter((c) => c.def.type === 'spell' && (spellOf(c.def).clone || spellOf(c.def).effect === 'shield'));
    for (const c of pushSp) {
      const g = allyCluster(st, spellOf(c.def).radius || 2.5, (e) => depth(e.y) > 15);
      const need = spellOf(c.def).clone ? 2 : 3;
      if (g && (g.count >= need || (g.tank && !spellOf(c.def).clone)) && rng.chance(prof.spells)) { play(eng, c.id, g.x, g.y); return; }
    }
    // 3.8: Néctar Dorado sobre mi grupo herido que ataca.
    if (tryHeal(eng, affordable)) return;
    // Contraataque: mis tropas que han defendido y cruzan el río reciben apoyo.
    if (prof.counterPush && me.elixir >= 4) {
      const crossing = st.entities.filter((e) => e.alive && e.side === side && !isStructure(e) && depth(e.y) > 13 && depth(e.y) < 19 && e.hp > e.maxHp * 0.4);
      const value = crossing.reduce((s, e) => s + e.hp, 0);
      if (value >= 700) {
        const lead = crossing.reduce((a, b) => (depth(a.y) > depth(b.y) ? a : b));
        const sup = affordable.filter((c) => c.def.type === 'troop' && (isRanged(c.def) || isSplash(c.def)) && (c.def.cost || 3) <= me.elixir - 1);
        if (sup.length) { play(eng, sup[0].id, lead.x + rng.range(-0.6, 0.6), fromDepth(Math.max(2, Math.min(14.5, depth(lead.y) - 2)))); return; }
      }
    }
    // 2.0 «a cualquier sitio» (AW7): presión con la Bola, el Mapache o el Coco; Portal + tanque.
    if (anywhereAttack(eng, affordable, me)) return;
    // Cartas MUY caras (≥ 7: Coloso de Bronce, Gólem de Lava, Titán…): si está en la mano y aún no llega la energía, la IA
    // con algo de habilidad AHORRA para ella (sin esto gastaba siempre antes en cartas baratas y nunca la jugaba).
    // Decisión una vez por carta en la mano (rng propio: determinista); defender sigue igual.
    const big = hand.filter((c) => c.def.type === 'troop' && (c.def.cost || 0) >= 7 && (c.def.cost || 0) <= maxE).sort((a, b) => heldFor(b.id) - heldFor(a.id) || (b.def.cost || 0) - (a.def.cost || 0))[0];   // dos muy caras: la que lleva más tiempo en la mano (así se juegan las dos)
    if (!big) saveFor = null;
    else if (saveFor?.id !== big.id || (!saveFor.save && nowT - saveFor.at > 15)) {
      // Se vuelve a decidir cada 15 s si no ahorraba; y si lleva más de 30 s en la mano, ahorra seguro (nunca se queda atascada).
      saveFor = { id: big.id, at: nowT, save: prof.skill >= 0.3 && (heldFor(big.id) > 30 || rng.chance(0.55 + prof.skill * 0.35)) };
    }
    // Con el Portal en la mano, la carta cara que empuja espera a tener energía para los dos (sale por el portal).
    const portalCard = prof.skill >= 0.3 ? hand.find((c) => isPortalCard(c.def)) : null;
    const saveTo = big && portalCard && isPusher(big.def) ? portalNeed(portalCard.def, big.def) : (big?.def.cost || 7);
    if (big && saveFor?.save && me.elixir < saveTo && me.elixir < maxE - 0.4) return;
    // 3.0 Iniciativa: lleva un rato sin atacar y nadie la amenaza (attack solo se llama sin amenazas) → una tropa barata o
    // media al puente del carril objetivo, aunque aún no tenga energía para un empujón (la novata elige casi al azar).
    // (La IA experta, la que junta tanque + apoyo, no: ahorrar es su forma de atacar.)
    if (!prof.combo && me.elixir < prof.pushAt && st.time - lastPushAt >= prof.initiative && initiativeAttack(eng, affordable, me, laneX)) return;
    if (me.elixir >= prof.pushAt) {
      const tanks = affordable.filter((c) => isTank(c.def));
      if (tanks.length && prof.support) {
        // El tanque más caro que se pueda pagar (la IA hábil casi siempre; la novata, a veces el primero de la mano).
        const t = rng.chance(0.5 + prof.skill * 0.4) ? tanks.slice().sort((a, b) => (heldFor(b.id) > 20) - (heldFor(a.id) > 20) || (b.def.cost || 0) - (a.def.cost || 0))[0] : tanks[0];   // (un tanque que espera mucho en la mano va primero)
        // Portal en la mano: el tanque espera a poder ir con el portal (anywhereAttack lo juega antes).
        if (portalCard && isPusher(t.def) && me.elixir < Math.min(maxE - 0.3, portalNeed(portalCard.def, t.def))) return;
        // Combo: la IA hábil espera a tener energía para el tanque y su apoyo (sin desperdiciar al llegar al máximo).
        if (prof.combo) {
          const supCost = Math.min(...hand.filter((c) => c.def.type === 'troop' && !isTank(c.def)).map((c) => c.def.cost || 3), 9);
          if (me.elixir < Math.min(maxE - 0.3, (t.def.cost || 5) + supCost - 1)) return;
        }
        // Tanques lentos y caros, desde atrás (más tiempo para juntar apoyo); los demás, en el puente.
        const back = (t.def.cost || 5) >= 6 || rng.chance(0.5);
        play(eng, t.id, laneX, fromDepth(back ? (prof.combo ? 4 : 11) : 14));
        support = { lane: laneX, until: st.time + (back ? 10 : 7), cardId: t.id, unitId: null };
        return;
      }
      // Trampas y señuelos son defensivos: no se juegan al atacar (salvo una IA novata, que a veces se equivoca).
      const troops = affordable.filter((c) => c.def.type !== 'spell' && !isPump(c.def) && !isAnywhere(c.def) && !isHealBuilding(c.def) && (!isDefensiveOnly(c.def) || !prof.support));
      if (troops.length) {
        // Una carta que lleva mucho en la mano (p. ej. una legendaria de apoyo de 5–6 de energía) sale antes: así el
        // mazo rota y el niño se encuentra todas las cartas del rival (si no, la IA casi nunca jugaba algunas).
        const stale = prof.skill >= 0.3 ? troops.filter((x) => heldFor(x.id) > 22).sort((a, b) => heldFor(b.id) - heldFor(a.id))[0] : null;
        const c = stale && rng.chance(0.5 + prof.skill * 0.4) ? stale : troops[rng.int(0, troops.length - 1)];
        // Generador de escudos: junto al puente del carril del ataque, para proteger a las tropas que pasan.
        const shieldGen = c.def.type === 'building' && ((c.def.abilities || []).some((a) => a.id === 'shield_aura') || supportBuildingKind(c.def) === 'ally');
        // Pirámide Lanzadora: asedio en el carril de la torre rival, justo detrás del río (alcance 10).
        if (isLobber(c.def)) { play(eng, c.id, laneX, fromDepth(14.4)); return; }
        const y = shieldGen ? fromDepth(12.5) : c.def.type === 'building' ? fromDepth(10) : fromDepth(isRanged(c.def) ? 12 : 14.2);
        play(eng, c.id, shieldGen ? laneX : c.def.type === 'building' ? CENTER_X : laneX + rng.range(-prof.offset, prof.offset), y);
      }
      return;
    }
    // Con la energía casi llena: jugar algo barato para no desperdiciarla.
    if (me.elixir >= maxE - 0.4) {
      const troops = affordable.filter((c) => c.def.type !== 'spell' && !isPump(c.def) && !isAnywhere(c.def) && (!isDefensiveOnly(c.def) || !prof.support)).sort((a, b) => (a.def.cost || 3) - (b.def.cost || 3));
      // Solo quedan cartas «a cualquier sitio» que pagar: se juegan aunque las condiciones no sean perfectas.
      if (!troops.length && anywhereAttack(eng, affordable, me, { force: true })) return;
      // (la que lleva más de 22 s en la mano va primero; si no, la más barata)
      const stale = prof.skill >= 0.3 ? troops.filter((x) => heldFor(x.id) > 22).sort((a, b) => heldFor(b.id) - heldFor(a.id))[0] : null;
      const pickF = stale || troops[0];
      if (pickF) play(eng, pickF.id, laneX, fromDepth(prof.combo && !isTank(pickF.def) ? 6 : 13.5));
    }
  }

  return ctl;
}

// Controlador del jugador local: traduce la entrada (pantalla) en comandos. El "math gate" vive en la pantalla.
export function createLocalPlayerController({ side = 0, transport = null } = {}) {
  let engine = null;
  return {
    side,
    attach(eng) { engine = eng; },
    update() {},
    // Envía un comando al motor (y al transporte, si hay partida online).
    send(type, payload) {
      if (!engine) return null;
      const cmd = { tick: engine.state.tick + 1, side, type, payload };
      if (transport) transport.send(cmd);
      return engine.enqueue(cmd);
    },
    deploy(cardId, x, y, buff = null) { return this.send('deploy', { cardId, x, y, buff }); },
    ability(unitId, quality) { return this.send('ability', { unitId, quality }); },
    emote(emoteId) { return this.send('emote', { emoteId }); },
  };
}

// Controlador remoto: recibe comandos del transporte (net/transport.js) y los encola en el motor.
export function createRemoteController({ side = 1, transport } = {}) {
  let engine = null; let off = null;
  return {
    side,
    attach(eng) {
      engine = eng;
      off = transport?.onCommand?.((cmd) => { if (cmd.side === side) engine.enqueue(cmd); });
    },
    update() {},
    detach() { off?.(); },
  };
}
