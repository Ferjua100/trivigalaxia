// Motor de combate determinista de paso fijo (1/30 s). Solo cambia mediante comandos:
//   { tick, side, type: 'deploy'|'ability'|'emote'|'bossShield'|'bonusElixir'|'surrender', payload }
// 2 VS 2 (design/two_v_two/ARCHITECTURE.md §3): con opts.seats (4 asientos, dos por bando) cada niño tiene SU mano, SU mazo y
// SU energía en state.seats[i]; state.players[bando] sigue llevando lo del EQUIPO (coronas, torres). Los comandos llevan
// además `seat` y las entidades `e.seat` (dueño). Sin opts.seats no se crea NINGUNA clave nueva: el 1 contra 1 es idéntico.
// Sin DOM: se puede ejecutar en Node (tests y simulaciones IA contra IA).
import { createRng } from '../core/rng.js';
import { createUnit, createTower, createBoss, createProjectile, scaledStats, levelMult, PROJECTILE_SPEED } from './entities.js';
import { findTarget, canTarget, inRange, edgeDist, enemiesInRadius, alliesInRadius, bestCluster, isStructure, inDeadZone } from './targeting.js';
import { FIELD_W, FIELD_H, TOWER_POS, pathDist, CLASSIC_FIELD, createFieldLayout } from './arenaLayout.js';
import { runHook as runHookRaw, runDamaged as runDamagedRaw, runActive as runActiveRaw, hasHook } from './abilities/index.js';
import { anywhereOf, checkDeploy } from './anywhere.js';
import { startBalloon, startSeed, dropTick, usePortal, balloonArrival, seedArrival } from './abilities/abilities_anywhere.js';
import { getModeHandler } from './modes/index.js';
import { runNamed, getNamed } from './namedActions.js';
import { encodeGraph, decodeGraph, buildStaticIndex, fnv32 } from './snapshot.js';
import { M } from './detMath.js';

export const STEP = 1 / 30;
// Efectos que NO son estados (se resuelven aparte: empuje, curación, visuales, polimorfia con su filtro de rareza).
const NON_STATUS_EFFECTS = new Set(['knockback', 'heal', 'explosion', 'meteor', 'polymorph', 'shield', 'reveal']);
// 2.0: estados que impiden moverse y atacar (como el aturdimiento).
export const DISABLING = ['freeze', 'stun', 'bubble', 'stasis'];
export const isDisabled = (u) => !!(u && u.statuses && (u.statuses.freeze || u.statuses.stun || u.statuses.bubble || u.statuses.stasis));
// Golpes «de tick» (zonas, quemadura, veneno): no cuentan como golpes para armor, riposte, storm_capacitor…
export const TICK_KINDS = new Set(['zone', 'burn', 'poison']);
// Estados negativos que se pueden limpiar (cleanse de la Sirena, chrono_rewind del Dragón del Tiempo).
export const NEGATIVE_STATUSES = ['freeze', 'stun', 'slow', 'poison', 'burn', 'bubble', 'vulnerable', 'blind'];
export const RARITY_ORDER = { common: 0, special: 1, epic: 2, legendary: 3, mythic: 4 };
export const rarityRank = (r) => RARITY_ORDER[r] ?? 0;
export const DEFAULT_RULES = { duration: 150, overtime: 60, elixirRegen: 2.8, doubleElixirAt: 60, startElixir: 5, maxElixir: 10, mathGateCooldown: 18 };

// Aplica los modificadores de carrera/diarios a las reglas.
export function applyModifiers(rules, mods = {}) {
  const r = { ...DEFAULT_RULES, ...rules };
  if (mods.durationMult) r.duration = Math.round(r.duration * mods.durationMult);
  if (mods.doubleElixir) r.doubleElixirAt = r.duration + 1;
  if (mods.mathGateCooldownMult) r.mathGateCooldown = r.mathGateCooldown * mods.mathGateCooldownMult;
  return r;
}

const FORMATIONS = {
  1: [[0, 0]], 2: [[-0.55, 0], [0.55, 0]], 3: [[0, -0.5], [-0.6, 0.4], [0.6, 0.4]],
  4: [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]],
};
export function formation(n) {
  if (FORMATIONS[n]) return FORMATIONS[n];
  const out = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; out.push([M.cos(a) * 0.9, M.sin(a) * 0.9]); }
  return out;
}

// opts: { content, mode, arena, rules, seed, decks: [ids0, ids1], levels: [n|{id:lvl}, ...], towerLevels: [n, n],
//         towerTroops: [troopDef|null, troopDef|null] (tropas de las torres laterales, content/tower_troops.json),
//         modifiers, boss (def), names, enemyPool, controllers: [], handlerId }
export function createBattleEngine(opts = {}) {
  const content = opts.content || { cardsById: {}, unitsById: {}, progression: {} };
  const mode = opts.mode || { id: 'classic', handler: 'classic', rules: {} };
  const baseRules = mode.rules?.battleRules || mode.rules || {};
  const rules = applyModifiers({ ...baseRules, ...(opts.rules || {}) }, opts.modifiers || {});
  const mods = opts.modifiers || {};
  const seed = opts.seed ?? 12345;
  const rng = createRng(seed);
  const handler = getModeHandler(opts.handlerId || mode.handler || 'classic');
  // 3.0 (E1): geometría según el campo del modo. Clásico (o sin campo) = las funciones de arenaLayout tal cual (mismas
  // referencias), así que el combate clásico no cambia. Touchdown trae un campo sin río (handler.field).
  const field = handler.field || CLASSIC_FIELD;
  const L = createFieldLayout(field);
  // 3.0 (E2): opciones de búsqueda de objetivo del modo (structureSight: las estructuras solo se ven dentro de la vista).
  const structureSight = !!handler.targetOptions?.structureSight;
  const prog = content.progression || {};
  const cardMult = prog.cardLevels?.statMultiplier || 1.1;
  // 2.0 (balance.json → modes.<modo>): multiplicadores extra de vida/daño SOLO para las cartas de este modo (p. ej. Competitivo).
  const balanceMode = opts.balanceMode || content.balance?.modes?.[opts.handlerId || mode.handler || mode.id] || null;
  const bmHp = Number(balanceMode?.hpMult) > 0 ? Number(balanceMode.hpMult) : 1;
  const bmDmg = Number(balanceMode?.damageMult) > 0 ? Number(balanceMode.damageMult) : 1;
  let nextGroup = 1;
  const towerMult = prog.towers?.scaling?.statMultiplier || 1.07;
  const listeners = new Map();
  const controllers = [];
  let nextId = 1;
  let cmdSeq = 0;
  let acc = 0;
  const pending = [];  // comandos pendientes
  const byId = new Map();
  // 2 vs 2: reglas de equipo (content.duo.battle.team) y asiento «en curso» (dueño de lo que se cree mientras se atiende un
  // comando, un hook de una tropa, un proyectil, una zona o una acción programada). Sin asientos siempre es null y no se usa.
  const teamNum = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.max(lo, Math.min(hi, n)) : 1; };
  const team = { towerHpMult: teamNum(opts.team?.towerHpMult, 0.25, 4), soloElixirMult: teamNum(opts.team?.soloElixirMult, 0.25, 4) };
  let seatCtx = null;

  const makePlayer = (side) => {
    const ids = (opts.decks?.[side] || []).filter((id) => content.cardsById?.[id] || content.unitsById?.[id]);
    const deck = rng.shuffle(ids);
    // 3.0 (Touchdown, Calentamiento del entrenador): energía inicial propia de un bando (opts.startElixirBySide[side]);
    // sin ella, la de las reglas (el clásico nunca la pasa, así que no cambia).
    const own = Number(opts.startElixirBySide?.[side]);
    const startElixir = Number.isFinite(own) && opts.startElixirBySide?.[side] != null ? Math.max(0, Math.min(rules.maxElixir ?? 10, own)) : (rules.startElixir ?? 5);
    return { side, elixir: startElixir, hand: deck.slice(0, 4), queue: deck.slice(4), deck: ids,
      crowns: 0, towersDestroyed: 0, unitsDeployed: 0, cardsPlayed: 0, elixirSpent: 0, elixirPumped: 0,
      elixirMult: side === 0 ? (mods.playerElixirMult || 1) : (mods.aiElixirMult || 1),
      destroyed: { left: false, right: false, king: false }, name: opts.names?.[side] || (side === 0 ? 'Tú' : 'Rival') };
  };

  const state = {
    tick: 0, time: 0, rules, seed, modeId: mode.id, handlerId: opts.handlerId || mode.handler || 'classic',
    timed: handler.timed !== false, timeLeft: rules.duration ?? 150, overtime: false, overtimeLeft: 0,
    doubleElixir: false, ended: false, result: null,
    entities: [], projectiles: [], zones: [], telegraphs: [], scheduled: [],
    fallen: [[], []],   // tropas de carta caídas por bando (para «resurrect»): { defId, x, y, time, level, rarity }
    fallenTokens: [[], []],   // 2.0: tokens de tropa caídos (solo para resurrect pasivo)
    taunters: [],       // unidades con «taunt» activas este tick
    players: [makePlayer(0), makePlayer(1)], log: [], boss: null, bossCtl: null, modeData: {},
    arenaId: opts.arena?.id || null,
    field,
  };
  // 2 vs 2: los asientos se crean DESPUÉS de los bandos (el rng no recibe ninguna llamada nueva sin asientos) y cada mazo se
  // mezcla en orden de asiento. Los bandos se quedan sin mano ni energía (nadie las usa) y con el nombre del equipo.
  if (opts.seats) {
    const ss = opts.seats;
    if (!Array.isArray(ss) || ss.length !== 4 || ss.some((s, i) => !s || s.side !== (i < 2 ? 0 : 1))) throw new Error('seats no válidos');
    state.seats = ss.map((s, i) => {
      const ids = (s.deck || []).filter((id) => content.cardsById?.[id] || content.unitsById?.[id]);
      const deck = rng.shuffle(ids);
      return { seat: i, side: s.side, name: s.name || `Jugador ${i + 1}`, elixir: rules.startElixir ?? 5, hand: deck.slice(0, 4), queue: deck.slice(4), deck: ids,
        elixirMult: 1, cardsPlayed: 0, unitsDeployed: 0, elixirSpent: 0, elixirPumped: 0, active: true, leftAt: null, leftWhy: null };
    });
    for (const p of state.players) {
      p.elixir = 0; p.hand = []; p.queue = []; p.deck = []; p.elixirMult = 1;
      if (!opts.names?.[p.side]) p.name = state.seats.filter((s) => s.side === p.side).map((s) => s.name).join(' y ');
    }
  }

  // Hooks de habilidades: con asientos, lo que una tropa cree (invocaciones, crías, clones…) hereda su dueño.
  function runHook(hook, unit, ...rest) {
    if (!state.seats) return runHookRaw(hook, unit, ...rest);
    const prev = seatCtx; if (unit && unit.seat != null) seatCtx = unit.seat;
    try { return runHookRaw(hook, unit, ...rest); } finally { seatCtx = prev; }
  }
  function runDamaged(unit, ...rest) {
    if (!state.seats) return runDamagedRaw(unit, ...rest);
    const prev = seatCtx; if (unit && unit.seat != null) seatCtx = unit.seat;
    try { return runDamagedRaw(unit, ...rest); } finally { seatCtx = prev; }
  }
  function runActive(unit, ...rest) {
    if (!state.seats) return runActiveRaw(unit, ...rest);
    const prev = seatCtx; if (unit && unit.seat != null) seatCtx = unit.seat;
    try { return runActiveRaw(unit, ...rest); } finally { seatCtx = prev; }
  }
  // Ejecuta fn con el asiento dueño de `o` (proyectil, zona, acción programada) como asiento en curso.
  function withSeatOf(o, fn) {
    if (!state.seats) return fn();
    const prev = seatCtx; if (o && o.seat != null) seatCtx = o.seat;
    try { return fn(); } finally { seatCtx = prev; }
  }
  // 2 vs 2: un jugador deja la partida ('leave' = salió él; 'out' = se cayó y el lockstep le dio de baja). Sus tropas siguen
  // en el campo; su compañero sigue SOLO (sin IA) con la energía más rápida; si ya no queda nadie en su equipo, gana el otro.
  function seatLeave(i, why) {
    const s = state.seats?.[i];
    if (!s || !s.active) return;
    s.active = false; s.leftAt = state.tick; s.leftWhy = why === 'out' ? 'out' : 'leave'; s.hand = []; s.queue = []; s.elixir = 0;
    emit('seatLeft', { seat: i, side: s.side, why: s.leftWhy, tick: state.tick });
    const mate = state.seats.find((x) => x.side === s.side && x.seat !== i);
    if (!mate || !mate.active) { state.players[1 - s.side].crowns = 3; eng.end(1 - s.side, 'rivalLeft'); return; }
    mate.elixirMult = team.soloElixirMult;
    emit('seatSolo', { seat: mate.seat, side: mate.side, mult: mate.elixirMult });
  }

  function emit(evt, payload) {
    const set = listeners.get(evt);
    if (set) for (const fn of set) { try { fn(payload); } catch (e) { console.error(`[battle] listener ${evt}`, e); } }
    const any = listeners.get('*');
    if (any) for (const fn of any) { try { fn(evt, payload); } catch (e) { console.error(e); } }
  }

  const levelFor = (side, id) => {
    const l = opts.levels?.[side];
    if (typeof l === 'number') return l;
    if (l && typeof l === 'object') return l[id] || 1;
    return 1;
  };
  const defOf = (id) => content.cardsById?.[id] || content.unitsById?.[id] || content.enemiesById?.[id] || null;

  function addEntity(e) {
    e.id = nextId++;
    state.entities.push(e); byId.set(e.id, e);
    return e;
  }

  // ---------- API usada por habilidades, jefes y modos ----------
  const eng = {
    state, rules, rng, content, opts, STEP,
    get tick() { return state.tick; },
    get time() { return state.time; },
    on(evt, fn) { if (!listeners.has(evt)) listeners.set(evt, new Set()); listeners.get(evt).add(fn); return () => listeners.get(evt)?.delete(fn); },
    emit,
    entities: () => state.entities,
    get: (id) => byId.get(id),
    canTarget, isStructure, defOf, levelFor,
    layout: L,
    enemiesInRadius: (side, x, y, r, o) => enemiesInRadius(state.entities, side, x, y, r, o),
    alliesInRadius: (side, x, y, r, o) => alliesInRadius(state.entities, side, x, y, r, o),
    bestClusterFor: (side, o) => bestCluster(state.entities, side, o),
    nearestEnemyStructure(u) {
      let best = null; let bd = Infinity;
      for (const e of state.entities) if (e.alive && e.side !== u.side && isStructure(e)) { const d = M.hypot(e.x - u.x, e.y - u.y); if (d < bd) { bd = d; best = e; } }
      return best;
    },

    addController(c) { controllers.push(c); c.attach?.(eng); return c; },

    enqueue(cmd) {
      const c = { tick: Math.max(cmd.tick ?? state.tick + 1, state.tick + 1), side: cmd.side ?? 0, type: cmd.type, payload: cmd.payload || {}, seq: cmdSeq++ };
      // 2 vs 2: el comando es de un asiento (si no trae bando, el de su asiento).
      if (state.seats) { c.seat = Number.isInteger(cmd.seat) ? cmd.seat : null; if (cmd.side == null && state.seats[c.seat]) c.side = state.seats[c.seat].side; }
      pending.push(c);
      return c;
    },
    // 2 vs 2: índices de asiento de un bando ([] sin asientos).
    seatOf(side) { return state.seats ? state.seats.filter((s) => s.side === side).map((s) => s.seat) : []; },
    team,

    spawnUnit(defId, side, x, y, o = {}) {
      const def = typeof defId === 'object' ? defId : defOf(defId);
      if (!def || def.type === 'spell') return null;
      const p = L.clampToField({ x, y });
      if (!def.movement || def.movement === 'ground') {
        if (L.isRiverBlocked(p.x, p.y)) p.y = side === 0 ? 17.1 : 14.9;
      }
      const isCard = !!content.cardsById?.[def.id] || !!def.token;
      const u = createUnit(def, side, p.x, p.y, { level: o.level ?? levelFor(side, def.id), statMultiplier: cardMult, buff: o.buff, hpMult: (o.hpMult || 1) * (isCard ? bmHp : 1), deploy: o.deploy !== false });
      if (isCard && bmDmg !== 1) { u.damage = Math.round(u.damage * bmDmg); u.baseDamage = u.damage; }
      if (o.damageMult) { u.damage = Math.round(u.damage * o.damageMult); u.baseDamage = u.damage; }
      // 2.0: multiplicador de nivel (los parámetros planos de daño/curación de las habilidades 2.0 escalan con él).
      u.lvlMult = levelMult(u.level, cardMult) * (u.buffMult || 1);
      if (o.deployGroupId != null) u.deployGroupId = o.deployGroupId;
      if (o.burrowDest) u.burrowDest = o.burrowDest;
      // 2.0 «a cualquier sitio» (AW5): globo (carrier: vuela, no ataca, no choca) y brote (rooted: inmóvil, no ataca).
      if (def.carrier) { u.carrier = true; u.damage = u.baseDamage = 0; }
      if (def.rooted) { u.rooted = true; u.speed = 0; u.damage = u.baseDamage = 0; }
      if (o.abilities) { u.abilities = o.abilities; u._hooks = null; }
      if (o.towerDmgMult != null) u.towerDmgMult = o.towerDmgMult;
      // 2 vs 2: dueño de la tropa (quien la desplegó, o el dueño de lo que la ha creado; null = «del equipo»).
      if (state.seats) u.seat = o.seat ?? seatCtx ?? null;
      // Clon (mirror_image): copia de la propia definición, sin mirror_image ni activa, sin onDeath, con vida limitada.
      if (o.clone) {
        u.isClone = true; u.noDeathHooks = true;
        if (o.clone.groupId != null) u.deployGroupId = o.clone.groupId;
        u.abilities = (u.abilities || []).filter((a) => a.id !== 'mirror_image');
        u.active = null;
        u.maxHp = u.hp = Math.max(1, Math.round(u.maxHp * (o.clone.hpPct ?? 0.3)));
        u.damage = u.baseDamage = Math.round(u.damage * (o.clone.damagePct ?? 0.5));
        u.lifeLeft = o.clone.lifetime ?? 10;
      }
      addEntity(u);
      runHook('onSpawn', u, eng);
      emit('spawn', { unit: u, deployed: o.deploy !== false, clone: !!o.clone });
      if (u.deployTimer <= 0 && u.abilities.length) runHook('onDeployed', u, eng);
      return u;
    },

    // 2.0: banderas con varias fuentes (stasis, flicker, burrowed, void_hop…): `untargetable` / `invulnerable` / `untargetableByUnits`
    // = alguna fuente activa. setFlag(u, 'untargetable', 'stasis', true). Con `duration` se apaga sola.
    setFlag(u, flag, key, on, duration = null) {
      if (!u) return;
      const F = (u._flags ||= {}); const base = (u._flagBase ||= {});
      if (!F[flag]) { F[flag] = {}; base[flag] = !!u[flag]; }
      if (on) F[flag][key] = duration != null ? state.time + duration : Infinity; else delete F[flag][key];
      u[flag] = base[flag] || Object.keys(F[flag]).length > 0;
    },
    hasFlag(u, flag, key) { return !!u?._flags?.[flag]?.[key]; },
    // Quita estados (cleanse). list = ids; devuelve cuántos quitó.
    cleanse(u, list = NEGATIVE_STATUSES, immunity = 0) {
      if (!u || !u.statuses) return 0;
      let n = 0;
      for (const k of list) if (u.statuses[k] != null) { if (k === 'stasis') continue; delete u.statuses[k]; n++; }
      if (immunity > 0) u.cleansed = { until: state.time + immunity, list: list.slice() };
      return n;
    },
    // Descubre a un enemigo invisible (cloak) o bajo tierra (burrowed). Los excavadores salen sin su daño de salida.
    reveal(u, dur = 2) {
      if (!u || !u.alive) return false;
      let any = false;
      if (u.cloaked) { u.cloaked = false; u.revealedUntil = state.time + dur; any = true; emit('cloak', { unit: u, cloaked: false }); }
      else if (u.abilities?.some((a) => a.id === 'cloak')) u.revealedUntil = state.time + dur;
      if (u.burrowed) { eng.surface(u, { revealed: true }); any = true; }
      // 2.0 edificios (B4): la Bobina Sorpresa escondida sale a la fuerza y se queda fuera un rato (popup_hide → onReveal).
      if (u.popHidden || u.popPhase === 'sinking') any = true;
      if (hasHook(u, 'onReveal')) runHook('onReveal', u, eng, dur);
      if (any) emit('revealed', { unit: u, x: u.x, y: u.y });
      return any;
    },
    // Sale de bajo tierra (burrowed). opts.revealed = forzado por reveal/sweep_beam.
    surface(u, o = {}) {
      if (!u || !u.burrowed) return;
      u.burrowed = false; u.burrowCtl = false; u.ignoreRiver = false;
      eng.setFlag(u, 'untargetable', 'burrowed', false);
      // Si sale en mitad del río (descubierto mientras lo cruzaba), aparece en la orilla más cercana.
      if (L.isRiverBlocked(u.x, u.y)) { u.y = u.y < 16 ? L.RIVER_TOP - 0.1 : L.RIVER_BOTTOM + 0.1; u.px = u.x; u.py = u.y; }
      runHook('onSurface', u, eng, o);
      emit('emerge', { unit: u, x: u.x, y: u.y, revealed: !!o.revealed, kind: u.def?.anim?.emerge || null });
    },
    burrow(u, o = {}) {
      if (!u || !u.alive || u.burrowed) return;
      u.burrowed = true; u.ignoreRiver = true; u.burrowCtl = !!o.controlled;
      u.targetId = null; u.attacking = false;
      eng.setFlag(u, 'untargetable', 'burrowed', true);
      for (const k of ['freeze', 'stun', 'slow', 'bubble', 'blind']) delete u.statuses[k];
      emit('burrow', { unit: u, x: u.x, y: u.y });
    },
    rarityOf(e) { return content.cardsById?.[e?.defId]?.rarity || e?.def?.rarity || 'common'; },
    costOf(e) { return content.cardsById?.[e?.defId]?.cost ?? e?.def?.cost ?? 0; },
    newGroupId() { return nextGroup++; },
    // Rectángulo {x, y, w, h} centrado (hechizos con shape y zonas rectangulares).
    enemiesInRect(side, x, y, w, h, { air = true, ground = true, structures = true } = {}) {
      const out = [];
      for (const e of state.entities) {
        if (!e.alive || e.side === side || e.untargetable) continue;
        if (e.air && !air) continue;
        if (!e.air && !ground) continue;
        if (isStructure(e) && !structures) continue;
        const r = (e.radius || 0) * 0.5;
        if (Math.abs(e.x - x) <= w / 2 + r && Math.abs(e.y - y) <= h / 2 + r) out.push(e);
      }
      return out;
    },

    // Retira una entidad SIN muerte: no hay onDeath, ni evento «death», ni cuenta como baja (transformaciones, trampas).
    removeQuiet(e) {
      if (!e || e.deathProcessed) return;
      e.alive = false; e.removed = true; e.deathProcessed = true; e.killedBy = null;
      state.needsPrune = true;
    },

    // transform: sustituye una unidad por otra definición (Brote → Roble, Mecha coche → robot).
    // hpPct: número (fracción de la vida máxima nueva) o "keepRatio" (misma fracción de vida que tenía).
    transformUnit(u, intoId, hpPct = 'keepRatio') {
      if (!u || !u.alive || u.removed) return null;
      const ratio = Math.max(0, u.hp / Math.max(1, u.maxHp));
      const n = eng.spawnUnit(intoId, u.side, u.x, u.y, state.seats ? { level: u.level, deploy: false, seat: u.seat } : { level: u.level, buff: u.buffMult > 1 ? { statMult: u.buffMult } : null, deploy: false });
      if (!n) return null;
      n.hp = Math.max(1, Math.min(n.maxHp, Math.round(n.maxHp * (hpPct === 'keepRatio' ? ratio : (Number(hpPct) || 0.5)))));
      n.targetId = u.targetId; n.shield = Math.max(n.shield || 0, u.shield || 0);
      n.statuses = JSON.parse(JSON.stringify(u.statuses || {}));
      n.dirX = u.dirX; n.px = u.px; n.py = u.py; n.attackCd = Math.max(0.2, n.attackCd);
      n.transformedFrom = u.defId;
      eng.removeQuiet(u);
      emit('transform', { from: u, to: n, fromId: u.defId, toId: n.defId, x: u.x, y: u.y });
      return n;
    },

    // Torres; las laterales llevan la tropa de torre del bando (opts.towerTroops[side], o o.troop).
    addTower(side, type, o = {}) {
      const troop = o.troop !== undefined ? o.troop : (opts.towerTroops?.[side] || null);
      const t = createTower(side, type, prog.towers || {}, { level: o.level || 1, statMultiplier: towerMult, hpMult: o.hpMult || 1, troop: type === 'king' ? null : troop });
      if (state.seats) t.seat = null;   // 2 vs 2: las torres son del equipo
      return addEntity(t);
    },
    addBoss(def, side, x, y, o = {}) { const b = addEntity(createBoss(def, side, x, y, { ...o, statMultiplier: cardMult })); emit('spawn', { unit: b, deployed: false }); return b; },
    addEntity,

    dealDamage(target, amount, source, info = {}) {
      if (!target || !target.alive || amount <= 0) return 0;
      if (target.invulnerable) return 0;
      // 2.0 edificios: la Bobina escondida bajo su trampilla no recibe daño (ni de un proyectil que ya volaba hacia ella).
      if (target.popHidden) return 0;
      if (target.shieldPct && !info.ignoreShield) amount *= (1 - target.shieldPct);
      // 2.0 «a cualquier sitio» (AW4): lo que llega volando/brotando pega flojito a las torres (u.towerDmgMult).
      if ((target.kind === 'tower' || target.kind === 'boss') && source && source.towerDmgMult != null && source.towerDmgMult !== 1) amount *= source.towerDmgMult;
      // 2.0 portal_gate.towerHitMult (Portal Cuántico): las torres le hacen menos daño.
      if (target.towerHitMult != null && source && source.kind === 'tower') amount *= target.towerHitMult;
      // 2.0 `vulnerable` (Oráculo de las Estrellas): +pct de daño de cualquier fuente del bando contrario (antes que armor).
      const vul = target.statuses?.vulnerable;
      if (vul && source && source.side != null && source.side !== target.side) amount *= 1 + (vul.pct || 0);
      amount = runDamaged(target, amount, eng, source, info);
      if (amount <= 0) return 0;
      // 3.8 guard_aura (Generala Égida): las tropas protegidas reciben menos daño (no el veneno, la quemadura ni lo reflejado).
      if (target.auraGuard > 0 && !info.reflected && info.kind !== 'poison' && info.kind !== 'burn') amount *= 1 - Math.min(0.6, target.auraGuard);
      if (target.shield > 0) {
        const absorbed = Math.min(target.shield, amount);
        target.shield -= absorbed; amount -= absorbed;
        // 2.0 shield_aura.shatter (Reina de Cristal): el escudo roto por daño estalla y ralentiza a los enemigos cercanos.
        if (target.shield <= 0 && target.shieldShatter) shatterShield(target);
        if (amount <= 0) { emit('hit', { target, amount: 0, absorbed, source, kind: info.kind }); return 0; }
      }
      amount = Math.round(amount);
      target.hp -= amount;
      target.hitFlash = 1;
      // 2.0 `bubble`: se rompe al acumular breakAt de daño.
      const bub = target.statuses?.bubble;
      if (bub) { bub.taken = (bub.taken || 0) + amount; if (bub.taken >= bub.breakAt) { delete target.statuses.bubble; emit('bubblePop', { unit: target, x: target.x, y: target.y }); } }
      if (target.kind === 'tower' && target.towerType === 'king' && !target.kingActive) activateKing(target.side);
      emit('hit', { target, amount, source, kind: info.kind || 'normal', crit: !!info.crit, x: target.x, y: target.y });
      if (target.hp <= 0) { target.hp = 0; target.alive = false; target.killedBy = source?.side ?? null; target.killedById = source?.id ?? null; }
      return amount;
    },

    heal(target, amount, source, o = {}) {
      if (!target || !target.alive || amount <= 0 || target.hp >= target.maxHp) return 0;
      // Veneno: las curaciones recibidas se multiplican por (1 − healCut).
      if (target.statuses?.poison) amount *= 1 - Math.max(0, Math.min(1, target.statuses.poison.healCut ?? 0.5));
      const a = Math.min(target.maxHp - target.hp, Math.round(amount));
      if (a <= 0) return 0;
      target.hp += a;
      if (!o.silent) emit('heal', { target, amount: a, source });
      return a;
    },

    // 2.0 edificios (B3): energía extra para un bando (Molino de la Tormenta). Con tope maxElixir; devuelve lo entregado.
    // No la multiplica la doble energía ni elixirMult: es una cantidad fija.
    addElixir(side, amount, o = {}) {
      if (state.seats) return addSeatElixir(side, amount, o);
      const p = state.players[side];
      if (!p || state.ended || !(amount > 0)) return 0;
      const give = Math.max(0, Math.min(amount, (rules.maxElixir ?? 10) - p.elixir));
      if (give <= 1e-9) return 0;
      p.elixir += give;
      p.elixirPumped = (p.elixirPumped || 0) + give;
      emit('pumpElixir', { side, amount: give, x: o.source?.x ?? null, y: o.source?.y ?? null, unit: o.source || null, kind: o.kind || null });
      return give;
    },

    applyStatus(target, type, duration, data = {}) {
      if (!target || !target.alive) return;
      let d = duration;
      if (target.kind === 'boss') d *= 0.5;
      if (target.kind === 'tower' && (type === 'stun')) d *= 0.5;
      const s = target.statuses;
      // 2.0: inmunidades. Bajo tierra: sin freeze/stun/slow/bubble/blind. En stasis: nada. Tras un cleanse: inmune un momento.
      if (target.burrowed && (type === 'freeze' || type === 'stun' || type === 'slow' || type === 'bubble' || type === 'blind' || type === 'polymorph')) return;
      if (s.stasis && type !== 'stasis') return;
      if (target.cleansed && target.cleansed.until > state.time && target.cleansed.list.includes(type)) return;
      if (type === 'bubble') {
        // Burbuja: solo tropas (no jefes, estructuras, ni legendarias según quien la lanza). No se mueve ni ataca.
        if (target.kind !== 'unit' || target.isBoss || target.carrier || target.rooted) return;
        const breakAt = data.breakAt ?? target.maxHp * (data.breakPct ?? 0.25);
        s.bubble = { t: Math.max(d, s.bubble?.t || 0), breakAt, taken: 0 };
        target.attacking = false; target.moving = false; if (target.charging) target.charging = false; target.pull = null;
        emit('status', { target, type, duration: d });
        return;
      }
      if (type === 'vulnerable') {
        const pct = (data.pct ?? 0.25) * (isStructure(target) ? (data.structurePct ?? 0.5) : 1);
        if (!s.vulnerable || s.vulnerable.pct <= pct) s.vulnerable = { t: Math.max(d, s.vulnerable?.t || 0), pct, sourceSide: data.source?.side ?? data.sourceSide ?? null };
        else s.vulnerable.t = Math.max(s.vulnerable.t, d);
        emit('status', { target, type, duration: d });
        return;
      }
      if (type === 'blind') {
        s.blind = { t: Math.max(d, s.blind?.t || 0), rangeMult: Math.min(data.rangeMult ?? 0.35, s.blind?.rangeMult ?? 1) };
        emit('status', { target, type, duration: d });
        return;
      }
      if (type === 'stasis') {
        if (s.stasis) return;
        s.stasis = { t: d, healPct: data.healPct ?? 0 };
        delete s.burn; delete s.poison; delete s.freeze; delete s.stun; delete s.bubble;
        target.attacking = false; target.moving = false; target.pull = null;
        eng.setFlag(target, 'untargetable', 'stasis', true); eng.setFlag(target, 'invulnerable', 'stasis', true);
        emit('status', { target, type, duration: d });
        return;
      }
      if (type === 'freeze' || type === 'stun') {
        s[type] = Math.max(s[type] || 0, d);
        target.attackCd = Math.max(target.attackCd, 0.3);
        if (target.charging) target.charging = false;
      } else if (type === 'slow') {
        const pct = data.pct ?? 0.35;
        if (!s.slow || s.slow.pct <= pct || s.slow.t < d) s.slow = { t: Math.max(d, s.slow?.t || 0), pct: Math.max(pct, s.slow?.pct || 0) };
      } else if (type === 'burn') {
        s.burn = { t: d, dps: data.dps ?? 20, sourceSide: data.source?.side ?? null, acc: s.burn?.acc || 0 };
      } else if (type === 'poison') {
        // Veneno: daño cada 0,5 s como la quemadura (pueden coexistir) y recorta las curaciones (healCut).
        const prev = s.poison;
        s.poison = { t: Math.max(d, prev?.t || 0), dps: Math.max(data.dps ?? 35, prev && prev.t > 0 ? prev.dps : 0), healCut: data.healCut ?? 0.5,
          sourceSide: data.source?.side ?? null, acc: prev?.acc || 0 };
      } else if (type === 'polymorph') {
        // Polimorfia: solo tropas (no estructuras ni jefes). No atacan y van a ×0,6 de velocidad.
        if (target.kind !== 'unit' || target.carrier || target.rooted) return;
        s.polymorph = Math.max(s.polymorph || 0, d);
        target.attacking = false; if (target.charging) target.charging = false;
      } else if (type === 'knockback') {
        if (data.fromX != null) eng.knockback(target, data.fromX, data.fromY, data.distance || 1.5);
        return;
      }
      emit('status', { target, type, duration: d });
    },

    knockback(target, fromX, fromY, distance) {
      if (!target.alive || isStructure(target) || target.mass >= 50 || target.carrier || target.rooted || target.drop) return;
      if (target.statuses?.bubble || target.statuses?.stasis || target.burrowed || target.leap) return;
      let dx = target.x - fromX; let dy = target.y - fromY;
      const len = M.hypot(dx, dy) || 1;
      if (len < 0.01) { dx = 0; dy = target.side === 0 ? 1 : -1; }
      const k = distance / Math.max(1, Math.sqrt(target.mass / 4));
      const nx = target.x + (dx / len) * k; const ny = target.y + (dy / len) * k;
      if (!target.air && L.isRiverBlocked(nx, ny)) return;
      target.x = nx; target.y = ny; L.clampToField(target, target.radius);
      emit('knockback', { target });
    },

    areaDamage(side, x, y, radius, damage, o = {}) {
      const hits = enemiesInRadius(state.entities, side, x, y, radius, { air: o.air !== false, ground: o.ground !== false });
      for (const e of hits) {
        const dmg = isStructure(e) ? damage * (o.towerPct ?? 1) : damage;
        if (dmg > 0) eng.dealDamage(e, dmg, o.source, { kind: o.kind || 'splash', crit: o.crit });
        if (o.effect && !NON_STATUS_EFFECTS.has(o.effect)) eng.applyStatus(e, o.effect, o.duration || 2, { pct: o.pct, dps: o.dps ?? damage * 0.1, healCut: o.healCut, source: o.source });
        if (o.effect === 'knockback') eng.knockback(e, x, y, o.distance || 1.5);
      }
      if (o.visual) emit('spell', { x, y, radius, effect: o.visual, side });
      return hits;
    },

    // onHit: función (legado) o acción con nombre { name, args } (online: sin funciones en el estado).
    launchProjectile(kind, from, target, damage, onHit, o = {}) {
      const named = onHit && typeof onHit === 'object' ? onHit : null;
      const p = createProjectile({ id: nextId++, kind, side: from.side, from, target, x: o.x ?? from.x, y: o.y ?? from.y,
        tx: o.tx ?? target.x, ty: o.ty ?? target.y, speed: o.speed || PROJECTILE_SPEED[kind] || 10, damage, onHit: named ? null : onHit, sourceDefId: from.defId, air: from.air,
        homing: o.homing !== false });
      if (named) p.hit = named;
      if (state.seats) p.seat = from.seat ?? seatCtx ?? null;
      if (o.lob) p.lob = o.lob;   // 2.0 lob_shot: { flightTime, marker, n } (el renderizador dibuja la parábola y la sombra)
      state.projectiles.push(p);
      emit('projectile', { proj: p });
      return p;
    },

    addZone(z) {
      const zone = { id: nextId++, t: 0, tickAcc: 0, ...z };
      if (state.seats) zone.seat = z.seat ?? z.source?.seat ?? seatCtx ?? null;
      state.zones.push(zone); emit('zone', { zone }); return zone;
    },
    // Zona de efecto {x, y, radius, side, duration, dps, slowPct, status?, air?, towerPct?, source?}: cada 0,5 s hace dps·0,5
    // de daño y ralentiza (0,5 s renovable) a los enemigos dentro. status "root" = lianas (visual), se comporta como slow 0,8.
    // 2.0 (M4): shape {type:'rect', w, h} → zona rectangular centrada (Muro de Llamas); reveal → descubre invisibles y
    // excavadores en cada tick (Tormenta de Arena); onEnemy(e, z) → efecto extra por enemigo (p. ej. ceguera de la tinta).
    addEffectZone(zd) {
      const slowPct = zd.status === 'root' ? Math.max(0.8, zd.slowPct || 0) : (zd.slowPct || 0);
      const src = zd.source || { side: zd.side, id: -1, alive: false };
      const rect = zd.shape && zd.shape.type === 'rect' ? { w: zd.shape.w, h: zd.shape.h } : null;
      return eng.addZone({ x: zd.x, y: zd.y, radius: zd.radius, side: zd.side, duration: zd.duration || 3, effect: zd.status || zd.effect || 'zone',
        status: zd.status || null, dps: zd.dps || 0, slowPct, interval: 0.5, ground: true, air: zd.air !== false, cardId: zd.cardId || null,
        rect, reveal: !!zd.reveal, owner: zd.owner ?? null,
        // Online (§7.3): el tick de la zona es una acción con nombre (sin funciones en el estado). Mismo cálculo que antes.
        zt: { name: 'eng.effectZone', args: { towerPct: zd.towerPct, onEnemy: zd.onEnemy || null, src, slowPct } } });
    },
    telegraph(t) { const tg = { id: nextId++, t: 0, ...t }; state.telegraphs.push(tg); emit('telegraph', { telegraph: tg }); return tg; },
    schedule(delay, fn) { const a = { at: state.time + delay, fn, seq: nextId++ }; if (state.seats) a.seat = seatCtx; state.scheduled.push(a); },
    // Online (§7.3): como schedule, pero con una acción con nombre (namedActions.js) y argumentos de datos.
    scheduleAction(delay, name, args = {}) { const a = { at: state.time + delay, name, args, seq: nextId++ }; if (state.seats) a.seat = seatCtx; state.scheduled.push(a); },

    castSpell(def, side, x, y, level, buff) {
      const st = scaledStats(def, level, cardMult);
      const sp = st.spell || { radius: 2.5, damage: 200 };
      const mult = buff?.statMult || 1;
      const king = TOWER_POS[side].king;
      // 2.0 spell.flight (Bola de Erizos): vuelo de tiempo FIJO en parábola.
      const travel = sp.flight?.time > 0 ? sp.flight.time : Math.min(1.1, 0.35 + M.hypot(x - king.x, y - king.y) / 30);
      const aw = anywhereOf(def);
      const groundOnly = Array.isArray(sp.affects) && sp.affects.length && !sp.affects.includes('air');
      const source = { side, id: -1, defId: def.id, alive: false };
      const lm = levelMult(level, cardMult) * mult;   // escala de los parámetros planos 2.0 (strikes, escudo)
      // 2.0 spell.shape: rectángulo centrado (orient "across" = horizontal, corta el paso), recortado al campo.
      const rect = sp.shape ? spellRect(sp.shape, x, y) : null;
      const castEvt = { side, cardId: def.id, x, y, fromX: king.x, fromY: king.y, travel, radius: sp.radius, effect: sp.effect, def,
        rect: rect ? { x: rect.x, y: rect.y, w: rect.w, h: rect.h } : null,
        flight: sp.flight ? { arc: sp.flight.arc ?? 4.5, spin: sp.flight.spin !== false } : null, sprite: sp.flight ? (def.sprite || null) : null };
      if (state.seats) castEvt.seat = seatCtx;
      emit('spellCast', castEvt);
      // Datos del lanzamiento (antes los capturaba una closure; ahora viajan como argumentos de las acciones con nombre).
      const cast = { def, side, x, y, level, buff, sp, mult, rect, groundOnly, source, lm, aw };
      eng.scheduleAction(travel, 'eng.spellLand', { cast });
      // Oleadas (Lluvia de Meteoritos): count-1 impactos más, cada `interval` s, en puntos aleatorios (rng del motor) dentro de scatterRadius.
      if (sp.waves && (sp.waves.count || 1) > 1) {
        const n = Math.floor(sp.waves.count); const iv = sp.waves.interval ?? 0.5; const sr = sp.waves.scatterRadius ?? 2;
        for (let i = 1; i < n; i++) {
          const a = rng.next() * Math.PI * 2; const r = sr * Math.sqrt(rng.next());
          const wx = Math.max(0, Math.min(FIELD_W, x + M.cos(a) * r)); const wy = Math.max(0, Math.min(FIELD_H, y + M.sin(a) * r));
          eng.telegraph({ x: wx, y: wy, radius: sp.radius || 2, duration: travel + i * iv, kind: 'meteor', side, quiet: true });
          eng.scheduleAction(travel + i * iv, 'eng.spellImpact', { cast, ix: wx, iy: wy, wave: i });
        }
      }
    },

    end(winner, reason) {
      if (state.ended) return;
      state.ended = true;
      const p = state.players;
      state.result = { winner, reason, crowns: [p[0].crowns, p[1].crowns], time: state.time, tick: state.tick,
        towerHp: [towerHpPct(0), towerHpPct(1)], wave: state.modeData.wave ?? null };
      // 2 vs 2: quién se había ido al terminar (null | 'leave' | 'out' por asiento). Igual en los cuatro clientes.
      if (state.seats) state.result.seats = state.seats.map((s) => (s.active ? null : s.leftWhy));
      emit('end', state.result);
    },

    // 3.0 (E5): limpia el campo entre rondas (Touchdown). Retira sin muerte (sin onDeath ni «death») todas las entidades
    // salvo las torres (y, con keepStructures, también los edificios), y vacía proyectiles, zonas, marcas, acciones
    // programadas, provocadores y bajas. Emite «fieldCleared». Devuelve cuántas entidades retiró.
    clearField({ keepStructures = false } = {}) {
      let removed = 0;
      for (const e of state.entities) {
        if (e.kind === 'tower' || e.deathProcessed) continue;
        if (keepStructures && isStructure(e)) continue;
        eng.removeQuiet(e); removed++;
      }
      state.projectiles = []; state.zones = []; state.telegraphs = []; state.scheduled = []; state.taunters = [];
      state.fallen = [[], []]; state.fallenTokens = [[], []];
      state.needsPrune = true;
      pruneRemoved();
      state.needsPrune = true;   // processDeaths del tick hará el resto (p. ej. muertos aún sin procesar)
      emit('fieldCleared', { removed, keepStructures: !!keepStructures, tick: state.tick });
      return removed;
    },

    towerHpPct,
    step,
    stepTick: tickOnce,
    get alpha() { return acc / STEP; },
    summary,

    // ---------- Online (ARCHITECTURE §7): instantánea, restauración y suma de control ----------
    // snapshot() → objeto apto para JSON con TODO el estado de la simulación (incluidos los datos del modo y de los
    // controladores con snapshot()). restore(snap) lo vuelve a poner en ESTE motor (los oyentes siguen enganchados) y emite
    // «restored». checksum() → 8 cifras hex de todo el estado salvo el registro de comandos. Los modos jefe no se pueden
    // guardar (su controlador usa closures): lanzan 'boss-not-supported'. opts.strict: error si queda alguna función.
    snapshot(o = {}) { return snapshotData(o); },
    restore(snap) { restoreData(snap); },
    checksum(o = {}) { return fnv32(JSON.stringify(snapshotData({ ...o, forHash: true }))); },
  };

  const staticRoots = () => ({ content, rules, field: state.field });
  let staticIndex = null;   // se crea la primera vez (content, rules y field no cambian durante el combate)
  function snapshotData({ forHash = false, strict = false } = {}) {
    if (state.bossCtl || state.boss) throw new Error('boss-not-supported');
    const st = {};
    for (const k of Object.keys(state)) { if (forHash && k === 'log') continue; st[k] = state[k]; }
    const root = { state: st, pending: pending.slice(), mode: handler.snapshot ? handler.snapshot(eng) : null,
      ctl: controllers.map((c) => (typeof c.snapshot === 'function' ? c.snapshot() : null)) };
    staticIndex ||= buildStaticIndex(staticRoots());
    const g = encodeGraph(root, { statics: staticIndex, strict, skip: (obj, k) => k === '_hooks' });
    return { v: 1, tick: state.tick, nextId, nextGroup, cmdSeq, acc: forHash ? 0 : acc, rng: rng.getState(), g };
  }
  function restoreData(snap) {
    if (!snap || snap.v !== 1 || !snap.g) throw new Error('instantánea no válida');
    const roots = staticRoots();
    const dec = decodeGraph(snap.g, roots);
    for (const k of Object.keys(state)) delete state[k];
    Object.assign(state, dec.state);
    byId.clear();
    for (const e of state.entities) byId.set(e.id, e);
    pending.length = 0;
    for (const c of dec.pending || []) pending.push(c);
    nextId = snap.nextId; nextGroup = snap.nextGroup; cmdSeq = snap.cmdSeq; acc = snap.acc || 0;
    rng.setState(snap.rng);
    handler.restore?.(eng, dec.mode);
    controllers.forEach((c, i) => { if (typeof c.restore === 'function') c.restore(dec.ctl?.[i] ?? null); });
    emit('restored', { tick: state.tick });
  }

  // ---------- Online (§7.3): acciones con nombre del motor (antes closures guardadas en el estado) ----------
  // Un impacto de hechizo (los hechizos por oleadas repiten esto en varios puntos). `c` = datos del lanzamiento (castSpell).
  function spellImpact(c, ix, iy, wave = 0) {
    const { def, side, sp, mult, rect, groundOnly, source } = c;
    const dmg = (sp.damage || 0) * mult;
    if (sp.reveal) for (const e of hiddenInArea(side, ix, iy, sp.radius || 2.5, rect)) eng.reveal(e, 2);
    if (sp.effect === 'heal') {
      // 3.8 spell.affectsTowers === false (Néctar Dorado): cura solo a las tropas (ni torres ni edificios).
      for (const a of alliesInRadius(state.entities, side, ix, iy, sp.radius || 3, { includeStructures: sp.affectsTowers !== false })) eng.heal(a, dmg || 200, null);
    } else if (sp.effect === 'shield') {
      // 2.0 Bendición de Escudos: escudo a los aliados del radio (no daña). Invulnerables un instante al recibirlo.
      const shieldHp = Math.round((sp.shieldHp ?? 300) * c.lm);
      const got = [];
      for (const a of alliesInRadius(state.entities, side, ix, iy, sp.radius || 3, { includeStructures: !!sp.affectsTowers })) {
        if (a.kind === 'tower' && !sp.affectsTowers) continue;
        if (shieldHp > (a.shield || 0)) { a.shield = shieldHp; a.shieldShatter = null; }
        if (sp.invulnerable > 0) eng.setFlag(a, 'invulnerable', 'blessing', true, sp.invulnerable);
        got.push(a);
      }
      emit('shieldBlessing', { x: ix, y: iy, radius: sp.radius || 3, side, units: got });
    } else if (rect) {
      const hits = eng.enemiesInRect(side, rect.x, rect.y, rect.w, rect.h, { air: !groundOnly });
      for (const e of hits) {
        if (dmg > 0) eng.dealDamage(e, isStructure(e) ? dmg * (sp.towerDamagePct ?? 0.3) : dmg, source, { kind: 'spell' });
        if (sp.effect && !NON_STATUS_EFFECTS.has(sp.effect) && e.alive) eng.applyStatus(e, sp.effect, sp.duration || 2, { pct: 0.35, dps: dmg * 0.1, source });
        // 3.8 (Ola Revoltosa): un hechizo con forma y efecto «knockback» empuja a cada tropa hacia su propio lado del campo.
        if (sp.effect === 'knockback' && e.alive) eng.knockback(e, e.x, e.y + (e.side === 0 ? -1 : 1), sp.knockbackDistance || 1.5);
      }
    } else if (sp.damage > 0 || (sp.effect && sp.effect !== 'reveal') || sp.polymorph) {
      const hits = eng.areaDamage(side, ix, iy, sp.radius || 2.5, dmg, { towerPct: sp.towerDamagePct ?? 0.3, effect: sp.effect, duration: sp.duration || 2,
        dps: dmg * 0.1, pct: 0.35, distance: 1.5, kind: 'spell', source, air: !groundOnly });
      // Polimorfia: tropas con rareza ≤ maxRarity (nunca estructuras, jefes, legendarias ni míticas).
      if (sp.polymorph || sp.effect === 'polymorph') {
        const maxR = rarityRank(sp.polymorph?.maxRarity || 'epic');
        for (const e of hits) {
          if (!e.alive || e.kind !== 'unit' || e.isBoss) continue;
          const rar = content.cardsById?.[e.defId]?.rarity || e.def?.rarity || 'common';
          if (rarityRank(rar) > maxR || rarityRank(rar) >= RARITY_ORDER.legendary) continue;
          eng.applyStatus(e, 'polymorph', sp.duration || 4);
          e.polymorphInto = sp.polymorph?.into || 'calabacita';
        }
        emit('polymorph', { x: ix, y: iy, radius: sp.radius || 2.5, side, into: sp.polymorph?.into || 'calabacita' });
      }
    }
    emit('spell', { x: ix, y: iy, radius: sp.radius || 2.5, effect: sp.effect || def.id, side, cardId: def.id, impact: true, wave, anim: def.anim?.impact || def.anim?.cast || null,
      rect: rect ? { x: rect.x, y: rect.y, w: rect.w, h: rect.h } : null, reveal: !!sp.reveal });
  }
  // Llegada del hechizo: primer impacto, zona persistente, clones, rayos e invocaciones.
  function spellLand(c) {
    const { def, side, x, y, level, buff, sp, rect, groundOnly, source, lm, aw } = c;
    spellImpact(c, rect ? rect.x : x, rect ? rect.y : y, 0);
    // Zona persistente (Enredadera): cada 0,5 s daño + ralentización a los enemigos dentro del radio.
    if (sp.zone) eng.addEffectZone({ x: rect ? rect.x : x, y: rect ? rect.y : y, radius: sp.radius || 2.5, side, duration: sp.zone.duration, dps: sp.zone.dps, slowPct: sp.zone.slowPct,
      status: sp.zone.status, air: !groundOnly, towerPct: sp.towerDamagePct ?? 0.3, source, cardId: def.id,
      shape: rect ? { type: 'rect', w: rect.w, h: rect.h } : null, reveal: !!sp.reveal });
    // 2.0 spell.clone (Duplicador Cuántico): copia tus tropas del radio (sin clones, legendarias ni rarezas > maxRarity).
    if (sp.clone) castClone(sp, side, x, y, def);
    // 2.0 spell.strikes (Nubarrón): rayos dirigidos al enemigo con más vida del radio, cada `interval` s.
    if (sp.strikes) {
      const k = sp.strikes; const n = Math.max(1, Math.floor(k.count || 6));
      for (let i = 0; i < n; i++) eng.scheduleAction((k.interval ?? 0.6) * (i + 1), 'eng.strike', { k, side, x, y, r: sp.radius || 3, lm, source, cardId: def.id, i });
      eng.telegraph({ x, y, radius: sp.radius || 3, duration: (k.interval ?? 0.6) * (n + 0.5), kind: 'stormCloud', side, quiet: true });
    }
    // Hechizo invocador (Muro de Hielo): crea unidades del lanzador en línea (perpendicular al eje del campo) o en anillo.
    if (sp.spawn?.unit) {
      const n = Math.max(1, sp.spawn.count || 1); const sp2 = sp.spawn.spacing ?? 1;
      // AW3: con bloque anywhere, el anillo se abre hacia la torre enemiga viva más cercana (determinista) y los invocados
      // heredan el buff, tardan anywhere.unfold s en desenrollarse y pegan ×towerDamageMult a las torres.
      let a0 = 0;
      if (aw) {
        let bt = null; let bd = Infinity;
        for (const e of state.entities) if (e.alive && e.side !== side && (e.kind === 'tower' || e.kind === 'boss')) { const d = M.hypot(e.x - x, e.y - y); if (d < bd - 1e-9 || (Math.abs(d - bd) <= 1e-9 && e.id < bt.id)) { bd = d; bt = e; } }
        if (bt) a0 = M.atan2(bt.y - y, bt.x - x);
      }
      for (let i = 0; i < n; i++) {
        let px = x; let py = y;
        if (sp.spawn.formation === 'ring') { const a = a0 + (i / n) * Math.PI * 2; px = x + M.cos(a) * sp2; py = y + M.sin(a) * sp2; }
        else px = x + (i - (n - 1) / 2) * sp2;
        const u = aw ? eng.spawnUnit(sp.spawn.unit, side, px, py, { level, buff, deploy: true, towerDmgMult: aw.towerDamageMult ?? 1 })
          : eng.spawnUnit(sp.spawn.unit, side, px, py, { level, deploy: false });
        if (u) {
          u.fromSpell = def.id;
          if (aw) { u.deployTimer = u.deployTotal = Math.max(0, aw.unfold ?? 0.5); u.unfolding = true; }
        }
      }
    }
  }
  // Tick de una zona de efecto (addEffectZone).
  function effectZoneTick(a, z) {
    if (z.reveal) for (const e of hiddenInArea(z.side, z.x, z.y, z.radius, z.rect)) eng.reveal(e, 2);
    const list = z.rect ? eng.enemiesInRect(z.side, z.x, z.y, z.rect.w, z.rect.h, { air: z.air }) : eng.enemiesInRadius(z.side, z.x, z.y, z.radius, { air: z.air });
    for (const e of list) {
      const st = isStructure(e);
      if (z.dps > 0) eng.dealDamage(e, z.dps * 0.5 * (st ? (a.towerPct ?? 1) : 1), a.src, { kind: 'zone' });
      if (a.slowPct > 0 && !st && e.alive) eng.applyStatus(e, 'slow', 0.55, { pct: a.slowPct });
      if (a.onEnemy && e.alive) runNamed(a.onEnemy, eng, e, z);
    }
  }
  const ENGINE_ACTIONS = {
    'eng.spellLand': (a) => spellLand(a.cast),
    'eng.spellImpact': (a) => spellImpact(a.cast, a.ix, a.iy, a.wave),
    'eng.strike': (a) => strike(a.k, a.side, a.x, a.y, a.r, a.lm, a.source, a.cardId, a.i),
    'eng.afterAttack': (a) => runHook('onAfterAttack', a.u, eng, a.t, a.hit),
    'eng.landHit': (a, proj) => landHit(a.u, a.t, proj.damage, false, proj),
    'eng.lobLand': (a, proj) => lobLand(a, proj),
    'eng.effectZone': (a, z) => effectZoneTick(a, z),
  };
  // Ejecuta una acción con nombre: las del motor (arriba) o las registradas por las habilidades (namedActions.js).
  function runAction(ref, ...extra) {
    if (!ref) return undefined;
    if (typeof ref === 'function') return ref(...extra);
    const local = ENGINE_ACTIONS[ref.name];
    if (local) return local(ref.args || {}, ...extra);
    if (!getNamed(ref.name)) throw new Error(`acción desconocida: ${ref.name}`);
    return runNamed(ref, eng, ...extra);
  }

  // ---------- 2.0: ayudantes de hechizos y estados ----------
  function shatterShield(t) {
    const sh = t.shieldShatter; t.shieldShatter = null;
    if (!sh) return;
    eng.areaDamage(t.side, t.x, t.y, sh.radius ?? 1.5, (sh.damage ?? 120) * (sh.lvl || 1), { towerPct: 0.3, source: sh.source || { side: t.side, id: -1, alive: false }, kind: 'ability',
      effect: (sh.slowPct ?? 0.35) > 0 ? 'slow' : null, pct: sh.slowPct ?? 0.35, duration: sh.duration ?? 2 });
    emit('shieldShatter', { unit: t, x: t.x, y: t.y, radius: sh.radius ?? 1.5 });
  }
  // Enemigos ocultos (invisibles o bajo tierra) dentro de un círculo o rectángulo: para reveal.
  function hiddenInArea(side, x, y, r, rect) {
    const out = [];
    for (const e of state.entities) {
      if (!e.alive || e.side === side || !(e.cloaked || e.burrowed || e.popHidden)) continue;
      const inside = rect ? (Math.abs(e.x - rect.x) <= rect.w / 2 + 0.3 && Math.abs(e.y - rect.y) <= rect.h / 2 + 0.3) : M.hypot(e.x - x, e.y - y) <= r + (e.radius || 0) * 0.5;
      if (inside) out.push(e);
    }
    return out;
  }
  function spellRect(shape, x, y) {
    const len = shape.length ?? 7; const wid = shape.width ?? 1.2;
    let w = shape.orient === 'along' ? wid : len; let h = shape.orient === 'along' ? len : wid;
    const x0 = Math.max(0, x - w / 2); const x1 = Math.min(FIELD_W, x + w / 2);
    const y0 = Math.max(0, y - h / 2); const y1 = Math.min(FIELD_H, y + h / 2);
    w = x1 - x0; h = y1 - y0;
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w, h };
  }
  function castClone(sp, side, x, y, def) {
    const c = sp.clone; const maxR = rarityRank(c.maxRarity || 'epic');
    const cands = [];
    for (const e of state.entities) {
      if (!e.alive || e.side !== side || e.kind !== 'unit' || e.isClone || e.deployTimer > 0 || e.carrier || e.rooted || e.drop) continue;
      const rar = eng.rarityOf(e);
      if (rarityRank(rar) > maxR || rarityRank(rar) >= RARITY_ORDER.legendary) continue;
      if ((e.abilities || []).some((a) => a.id === 'egg_rebirth' || a.id === 'ghost_respawn')) continue;
      const d = M.hypot(e.x - x, e.y - y);
      if (d <= (sp.radius || 2.5) + (e.radius || 0) * 0.5) cands.push([d, e]);
    }
    cands.sort((a, b) => a[0] - b[0] || a[1].id - b[1].id);
    const gid = eng.newGroupId();
    const made = [];
    for (const [, e] of cands.slice(0, Math.max(1, c.maxClones ?? 4))) {
      const cl = eng.spawnUnit(e.def, side, e.x + 0.5, e.y, { level: e.level, deploy: false,
        clone: { hpPct: c.hpPct ?? 0.5, damagePct: c.damagePct ?? 0.6, lifetime: c.lifetime ?? 10, groupId: gid } });
      if (cl && state.seats && e.seat != null) cl.seat = e.seat;   // 2 vs 2: el clon es del dueño del original
      if (cl) { cl.targetId = e.targetId; cl.cloneOf = e.id; if (e.towerDmgMult != null) cl.towerDmgMult = e.towerDmgMult; made.push(cl); }
    }
    emit('spellClone', { side, x, y, radius: sp.radius || 2.5, clones: made, pairs: made.map((m) => ({ fromX: byId.get(m.cloneOf)?.x ?? m.x, fromY: byId.get(m.cloneOf)?.y ?? m.y, toX: m.x, toY: m.y })) });
  }
  function strike(k, side, x, y, r, lm, source, cardId, i) {
    if (state.ended) return;
    let best = null;
    for (const e of state.entities) {
      if (!e.alive || e.side === side || e.untargetable || e.cloaked || isStructure(e)) continue;
      if (M.hypot(e.x - x, e.y - y) > r + (e.radius || 0) * 0.5) continue;
      if (!best || e.hp > best.hp || (e.hp === best.hp && e.id < best.id)) best = e;
    }
    if (!best) {
      let bd = Infinity;
      for (const e of state.entities) {
        if (!e.alive || e.side === side || !isStructure(e) || e.untargetable) continue;
        const d = M.hypot(e.x - x, e.y - y) - (e.radius || 0);
        if (d <= r && d < bd) { bd = d; best = e; }
      }
    }
    const dmg = (k.damage ?? 160) * lm;
    if (best) {
      eng.dealDamage(best, isStructure(best) ? dmg * (k.towerDamagePct ?? 0.3) : dmg, source, { kind: 'spell' });
      if (k.stun && best.alive && !isStructure(best)) eng.applyStatus(best, 'stun', k.stun);
    }
    emit('strike', { side, x: best ? best.x : x, y: best ? best.y : y, cardId, i, hit: !!best, target: best });
  }

  function towerHpPct(side) {
    let hp = 0; let max = 0;
    for (const e of state.entities) if (e.kind === 'tower' && e.side === side) { hp += Math.max(0, e.hp); max += e.maxHp; }
    for (const e of state.deadTowers || []) if (e.side === side) max += e.maxHp;
    return max ? hp / max : 0;
  }

  function activateKing(side) {
    for (const e of state.entities) if (e.kind === 'tower' && e.side === side && e.towerType === 'king' && !e.kingActive) {
      e.kingActive = true; emit('kingActivated', { tower: e });
    }
  }

  // ---------- Comandos ----------
  // paused (3.0, E3): el modo tiene el combate en pausa (p. ej. la celebración de un touchdown). Los despliegues y los poderes
  // se rechazan con motivo 'paused'; el resto (emotes, rendición…) se aplica igual.
  function applyCommand(c, paused = false) {
    if (state.seats) return applySeatCommand(c, paused);
    state.log.push({ tick: c.tick, side: c.side, type: c.type, payload: c.payload });
    const p = state.players[c.side];
    if (!p) return;
    if (paused && (c.type === 'deploy' || c.type === 'ability')) {
      emit('rejected', { side: c.side, cardId: c.payload.cardId ?? null, unitId: c.payload.unitId ?? null, type: c.type, reason: 'paused' });
      return;
    }
    switch (c.type) {
      case 'deploy': return doDeploy(c, p);
      case 'ability': return doAbility(c);
      case 'emote': emit('emote', { side: c.side, emoteId: c.payload.emoteId }); return;
      case 'bossShield': state.bossCtl?.onShieldAnswer?.(!!c.payload.success, c.payload); return;
      case 'bonusElixir': p.elixir = Math.min(rules.maxElixir ?? 10, p.elixir + (c.payload.amount || 1)); emit('bonusElixir', { side: c.side, amount: c.payload.amount }); return;
      case 'surrender': state.players[1 - c.side].crowns = 3; eng.end(1 - c.side, 'surrender'); return;
      default: handler.onCommand?.(eng, c);
    }
  }

  // 2 vs 2: el mismo reparto de comandos, pero sobre el ASIENTO que lo envía (su mano y su energía). Un comando sin asiento
  // válido, de un asiento de otro bando o de un asiento que ya se fue se rechaza (motivo 'seat') y no cambia nada.
  // «surrender» aquí es «salir de la partida»: no la acaba si el compañero sigue.
  function applySeatCommand(c, paused) {
    state.log.push({ tick: c.tick, side: c.side, seat: c.seat ?? null, type: c.type, payload: c.payload });
    const s = Number.isInteger(c.seat) ? state.seats[c.seat] : null;
    if (!s || s.side !== c.side || !s.active) {
      emit('rejected', { side: c.side, seat: c.seat ?? null, cardId: c.payload.cardId ?? null, unitId: c.payload.unitId ?? null, type: c.type, reason: 'seat' });
      return;
    }
    if (paused && (c.type === 'deploy' || c.type === 'ability')) {
      emit('rejected', { side: c.side, seat: c.seat, cardId: c.payload.cardId ?? null, unitId: c.payload.unitId ?? null, type: c.type, reason: 'paused' });
      return;
    }
    const prev = seatCtx; seatCtx = c.seat;
    try {
      switch (c.type) {
        case 'deploy': doDeploy(c, s); return;
        case 'ability': doAbility(c); return;
        case 'emote': emit('emote', { side: c.side, seat: c.seat, emoteId: c.payload.emoteId }); return;
        case 'bonusElixir': s.elixir = Math.min(rules.maxElixir ?? 10, s.elixir + (c.payload.amount || 1)); emit('bonusElixir', { side: c.side, seat: c.seat, amount: c.payload.amount }); return;
        case 'surrender': seatLeave(c.seat, 'leave'); return;
        case 'leave': seatLeave(c.seat, c.payload.why); return;
        default: handler.onCommand?.(eng, c);
      }
    } finally { seatCtx = prev; }
  }
  // 2 vs 2: energía extra (Molino): al dueño del edificio si sigue jugando; si no, a partes iguales entre los del equipo.
  function addSeatElixir(side, amount, o = {}) {
    if (state.ended || !(amount > 0)) return 0;
    const own = o.source && o.source.seat != null ? state.seats[o.source.seat] : null;
    const to = own && own.active && own.side === side ? [own] : state.seats.filter((s) => s.side === side && s.active);
    if (!to.length) return 0;
    let total = 0;
    for (const s of to) {
      const give = Math.max(0, Math.min(amount / to.length, (rules.maxElixir ?? 10) - s.elixir));
      if (give <= 1e-9) continue;
      s.elixir += give; s.elixirPumped = (s.elixirPumped || 0) + give; total += give;
      emit('pumpElixir', { side, seat: s.seat, amount: give, x: o.source?.x ?? null, y: o.source?.y ?? null, unit: o.source || null, kind: o.kind || null });
    }
    return total;
  }

  function doDeploy(c, p) {
    const { cardId, x, y } = c.payload;
    const reject = (why) => { emit('rejected', state.seats ? { side: c.side, seat: c.seat, cardId, reason: why } : { side: c.side, cardId, reason: why }); };
    const slot = p.hand.indexOf(cardId);
    if (slot < 0) return reject('notInHand');
    const def = defOf(cardId);
    if (!def) return reject('unknown');
    const cost = def.cost ?? 3;
    if (p.elixir + 1e-6 < cost) return reject('elixir');
    const type = def.type === 'spell' ? 'spell' : def.type === 'building' ? 'building' : 'troop';
    // 2.0: aw = bloque «a cualquier sitio» (Bola, Mapache, Coco, Portal); sin bloque, deployRule "anywhere" = túnel (Excavador).
    const aw = anywhereOf(def);
    const anywhere = def.deployRule === 'anywhere' && type !== 'spell' && !aw;
    // Misma regla que la vista previa de la pantalla y que la IA (src/battle/anywhere.js); acepta portales propios abiertos.
    const chk = checkDeploy(state, c.side, def, x, y);
    if (!chk.ok) return reject('position');
    p.elixir -= cost; p.elixirSpent += cost; p.cardsPlayed++;
    // Ciclo del mazo: la carta jugada va al final de la cola.
    const nextCard = p.queue.shift();
    p.hand[slot] = nextCard ?? cardId;
    if (nextCard !== undefined) p.queue.push(cardId);
    const level = levelFor(c.side, cardId);
    const buff = c.payload.buff && c.payload.buff.statMult > 1 ? { statMult: Math.min(1.5, c.payload.buff.statMult) } : null;
    const spawned = [];
    // AW2: marca de aterrizaje visible para LOS DOS jugadores durante toda la llegada + aviso «¡tilín!».
    let tg = null;
    if (aw) {
      const sp = def.stats?.spell || {};
      const carrierDef = defOf((def.abilities || []).find((a) => a.id === 'balloon_drop')?.params?.unit);
      const arrival = aw.delivery === 'throw' ? (sp.flight?.time ?? 1) + (aw.unfold ?? 0.5)
        : aw.delivery === 'balloon' ? balloonArrival(def, c.side, x, y, carrierDef, L)
          : aw.delivery === 'seed' ? seedArrival(def) : (def.stats?.deployTime ?? 1);
      const radius = aw.delivery === 'throw' ? (sp.radius || 1.5) : aw.delivery === 'balloon' ? ((def.abilities || []).find((a) => a.id === 'balloon_drop')?.params?.landRadius || 1.5)
        : aw.delivery === 'portal' ? ((def.abilities || []).find((a) => a.id === 'portal_gate')?.params?.radius || 1.6) : 1;
      tg = eng.telegraph({ kind: 'landing', x, y, radius, duration: arrival, side: c.side, cardId, emoji: def.emoji || '?', color: def.color || null, delivery: aw.delivery });
      emit('anywhereDeploy', { side: c.side, cardId, x, y, arrival, delivery: aw.delivery, def });
    }
    if (type === 'spell') eng.castSpell(def, c.side, x, y, level, buff);
    else if (aw && aw.delivery === 'balloon') startBalloon(eng, def, c.side, x, y, { level, buff, groupId: eng.newGroupId(), telegraph: tg });
    else if (aw && aw.delivery === 'seed') startSeed(eng, def, c.side, x, y, { level, buff, groupId: eng.newGroupId(), telegraph: tg });
    else {
      const n = Math.max(1, def.count || 1);
      const f = formation(n);
      const dir = c.side === 0 ? 1 : -1;
      const gid = eng.newGroupId();   // mismo despliegue (avenge, formation_guard)
      // deployRule "anywhere" (túnel): sale bajo tierra en mi línea de despliegue (misma x) y viaja hasta el destino.
      const start = anywhere ? L.ownDeployLine(c.side, x, y) : { x, y };
      for (const [ox, oy] of f) {
        const u = eng.spawnUnit(def, c.side, start.x + ox, start.y + oy * dir, { level, buff, deploy: true, deployGroupId: gid,
          burrowDest: anywhere ? { x: x + ox, y: y + oy * dir } : null });
        if (u) { spawned.push(u); p.unitsDeployed++; }
      }
      // AW2: la tropa sale por un portal propio abierto (gasta 1 carga; +extraDeployTime de salida).
      if (chk.portal && spawned.length) usePortal(eng, chk.portal, spawned);
    }
    if (aw && type !== 'spell' && aw.delivery !== 'portal') p.unitsDeployed++;
    const evt = { side: c.side, cardId, def, x, y, level, buffed: !!buff, units: spawned, slot, anywhere, delivery: aw?.delivery || null, portal: chk.portal?.id ?? null };
    if (state.seats) evt.seat = c.seat;
    emit('deploy', evt);
  }

  function doAbility(c) {
    const u = byId.get(c.payload.unitId);
    if (!u || !u.alive || u.side !== c.side || !u.active || u.deployTimer > 0 || u.statuses?.polymorph) return;
    // 2 vs 2: el poder lo lanza quien desplegó la tropa (o cualquiera del equipo si es «del equipo» o su dueño ya se fue).
    if (state.seats && !(u.seat == null || u.seat === c.seat || !state.seats[u.seat]?.active)) return;
    if (u.active.cd > 0.05) return;
    const q = Number(c.payload.quality) || 0;
    const cdBase = u.active.def.cooldown || 15;
    if (q <= 0) { u.active.cd = cdBase * 0.5; emit('abilityFail', { unit: u }); return; }
    if (c.payload.x != null && c.payload.y != null) u.abilityPoint = { x: +c.payload.x, y: +c.payload.y }; else u.abilityPoint = null;
    // 2.0: una activa que no es de túnel saca primero a la unidad de bajo tierra (el Leviatán emerge para su ola).
    if (u.burrowed && u.active.def.id !== 'tunnel_deploy') eng.surface(u, { kind: 'ability' });
    const ok = runActive(u, eng, u.active.def, q);
    u.active.cd = ok ? cdBase : 2;
    emit('ability', { unit: u, id: u.active.def.id, quality: q, ok, label: u.active.def.label });
  }

  // ---------- Simulación ----------
  function step(dt) {
    if (state.ended) return 0;
    acc += Math.min(dt, 0.25);
    let n = 0;
    while (acc >= STEP && n < 12 && !state.ended) { tickOnce(); acc -= STEP; n++; }
    if (n >= 12) acc = 0;
    return n;
  }

  function tickOnce() {
    if (state.ended) return;
    state.tick++; state.time += STEP;
    const dt = STEP;
    for (const e of state.entities) { e.px = e.x; e.py = e.y; }
    for (const p of state.projectiles) { p.px = p.x; p.py = p.y; }
    // 3.0 (E3): pausa del modo (opcional). Mientras devuelve true no hay controladores, energía, reloj, entidades, proyectiles,
    // zonas, acciones programadas ni marcas; solo se atienden los comandos (los despliegues se rechazan con 'paused').
    if (handler.pausedTick && handler.pausedTick(eng, dt)) {
      applyDueCommands(true);
      if (state.needsPrune) pruneRemoved();
      return;
    }
    for (const c of controllers) { try { c.update?.(eng, dt); } catch (e) { console.error('[battle] controller', e); } }
    if (applyDueCommands(false)) return;
    handler.onTick?.(eng, dt);
    // Energía
    const maxE = rules.maxElixir ?? 10;
    const regen = rules.elixirRegen || 2.8;
    const mult = (state.doubleElixir || state.overtime) ? 2 : 1;
    if (state.seats) { for (const s of state.seats) if (s.active) s.elixir = Math.min(maxE, s.elixir + (dt / regen) * mult * s.elixirMult); }
    else for (const p of state.players) p.elixir = Math.min(maxE, p.elixir + (dt / regen) * mult * p.elixirMult);
    // Reloj
    if (state.timed) updateClock(dt);
    if (state.ended) return;
    updateEntities(dt);
    separate();
    updateProjectiles(dt);
    updateZones(dt);
    // Acciones programadas
    if (state.scheduled.length) {
      const due = state.scheduled.filter((s) => s.at <= state.time + 1e-9);
      if (due.length) {
        state.scheduled = state.scheduled.filter((s) => s.at > state.time + 1e-9);
        due.sort((a, b) => a.at - b.at || a.seq - b.seq);
        if (state.seats) { for (const s of due) { try { withSeatOf(s, () => (s.fn ? s.fn() : runAction(s))); } catch (e) { console.error('[battle] scheduled', e); } } }
        else for (const s of due) { try { if (s.fn) s.fn(); else runAction(s); } catch (e) { console.error('[battle] scheduled', e); } }
      }
    }
    for (const t of state.telegraphs) t.t += dt;
    if (state.telegraphs.length) state.telegraphs = state.telegraphs.filter((t) => t.t < t.duration);
    processDeaths();
    if (!state.ended) handler.checkEnd?.(eng);
  }

  // Comandos de este tick (orden estable: tick, bando, secuencia). Devuelve true si la partida terminó.
  function applyDueCommands(paused) {
    if (!pending.length) return false;
    const due = pending.filter((c) => c.tick <= state.tick).sort(state.seats
      ? (a, b) => a.tick - b.tick || a.side - b.side || (a.seat ?? -1) - (b.seat ?? -1) || a.seq - b.seq
      : (a, b) => a.tick - b.tick || a.side - b.side || a.seq - b.seq);
    if (!due.length) return false;
    for (const c of due) pending.splice(pending.indexOf(c), 1);
    for (const c of due) { applyCommand(c, paused); if (state.ended) return true; }
    return false;
  }

  // Quita de la lista las entidades retiradas sin muerte (removeQuiet). Sin eventos.
  function pruneRemoved() {
    state.needsPrune = false;
    state.entities = state.entities.filter((e) => !(e.removed && e.deathProcessed));
    for (const [id, e] of byId) if (e.removed && e.deathProcessed) byId.delete(id);
  }

  function updateClock(dt) {
    if (state.overtime) {
      state.overtimeLeft -= dt;
      if (state.overtimeLeft <= 0) { state.overtimeLeft = 0; timeUp(true); }
      return;
    }
    state.timeLeft -= dt;
    if (!state.doubleElixir && state.timeLeft <= (rules.doubleElixirAt ?? 60)) { state.doubleElixir = true; emit('doubleElixir', {}); }
    if (state.timeLeft <= 0) { state.timeLeft = 0; timeUp(false); }
  }

  function timeUp(fromOvertime) {
    if (handler.onTimeUp?.(eng, fromOvertime)) return;
    const [a, b] = state.players;
    if (a.crowns !== b.crowns) return eng.end(a.crowns > b.crowns ? 0 : 1, 'time');
    if (!fromOvertime && (rules.overtime ?? 0) > 0) {
      state.overtime = true; state.overtimeLeft = rules.overtime; emit('overtime', {});
      return;
    }
    // Desempate por % de vida de las torres.
    const h0 = towerHpPct(0); const h1 = towerHpPct(1);
    if (Math.abs(h0 - h1) > 0.005) return eng.end(h0 > h1 ? 0 : 1, 'towerHp');
    eng.end(null, 'draw');
  }

  function updateEntities(dt) {
    const ents = state.entities;
    state.taunters = ents.filter((e) => e.alive && e.taunt && e.deployTimer <= 0);
    for (const e of ents) {
      e.tickSpeedMult = 1; e.auraSpeed = 0; e.auraDamage = 0; e.auraSlow = 0;
      if (e.auraGuard) e.auraGuard = 0;   // 3.8 guard_aura: solo existe en las tropas que una Generala ha protegido alguna vez
      // Mejora temporal (p. ej. la tarta mágica del Chef de las Tablas): más daño y velocidad hasta `until`.
      if (e.boost) { if (e.boost.until > state.time) { e.auraSpeed = e.boost.speedPct || 0; e.auraDamage = e.boost.damagePct || 0; } else e.boost = null; }
    }
    // 3.8 guard_aura (Generala Égida): la protección se reparte en una pasada propia ANTES de estados y habilidades, para que
    // no dependa del orden de despliegue (un rayo o pulso «onTick» de un enemigo anterior en la lista también se reduce).
    // Sin Generala en el campo no hace nada (ninguna entidad tiene guardAura).
    for (const g of ents) {
      if (!g.guardAura || !g.alive || g.deployTimer > 0 || g.drop || g.statuses.polymorph) continue;
      const pct = g.guardAuraPct || 0;
      if (pct <= 0) continue;
      for (const a of eng.alliesInRadius(g.side, g.x, g.y, g.guardAura)) {
        if (a.kind !== 'unit' || (a === g && !g.guardAuraSelf)) continue;
        if (!(a.auraGuard >= pct)) a.auraGuard = pct;
      }
    }
    // Estados (quemadura, congelación...) y habilidades pasivas.
    for (const e of ents) {
      if (!e.alive) continue;
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 6);
      if (e.attackAnim > 0) e.attackAnim = Math.max(0, e.attackAnim - dt * 4);
      const s = e.statuses;
      if (s.freeze) { s.freeze -= dt; if (s.freeze <= 0) delete s.freeze; }
      if (s.stun) { s.stun -= dt; if (s.stun <= 0) delete s.stun; }
      if (s.slow) { s.slow.t -= dt; if (s.slow.t <= 0) delete s.slow; }
      if (s.burn) {
        s.burn.t -= dt; s.burn.acc += dt;
        if (s.burn.acc >= 0.5) { s.burn.acc -= 0.5; eng.dealDamage(e, s.burn.dps * 0.5, { side: s.burn.sourceSide, alive: false }, { kind: 'burn' }); }
        if (s.burn && s.burn.t <= 0) delete s.burn;
      }
      if (s.poison) {
        s.poison.t -= dt; s.poison.acc += dt;
        if (s.poison.acc >= 0.5) { s.poison.acc -= 0.5; eng.dealDamage(e, s.poison.dps * 0.5, { side: s.poison.sourceSide, alive: false }, { kind: 'poison' }); }
        if (s.poison && s.poison.t <= 0) delete s.poison;
      }
      if (s.polymorph) { s.polymorph -= dt; if (s.polymorph <= 0) { delete s.polymorph; emit('polymorphEnd', { unit: e }); } }
      // 2.0: estados nuevos.
      if (s.bubble) { s.bubble.t -= dt; if (s.bubble.t <= 0) { delete s.bubble; emit('bubblePop', { unit: e, x: e.x, y: e.y, expired: true }); } }
      if (s.vulnerable) { s.vulnerable.t -= dt; if (s.vulnerable.t <= 0) delete s.vulnerable; }
      if (s.blind) { s.blind.t -= dt; if (s.blind.t <= 0) delete s.blind; }
      if (s.stasis) {
        s.stasis.t -= dt;
        if (s.stasis.t <= 0) {
          const hp = s.stasis.healPct || 0; delete s.stasis;
          eng.setFlag(e, 'untargetable', 'stasis', false); eng.setFlag(e, 'invulnerable', 'stasis', false);
          if (hp > 0) eng.heal(e, e.maxHp * hp, e);
          emit('stasisEnd', { unit: e });
        }
      }
      // Banderas con duración (setFlag(..., duration)).
      if (e._flags) for (const flag in e._flags) {
        const F = e._flags[flag]; let changed = false;
        for (const k in F) if (F[k] !== Infinity && F[k] <= state.time) { delete F[k]; changed = true; }
        if (changed) e[flag] = (e._flagBase?.[flag]) || Object.keys(F).length > 0;
      }
      if (e.revealedUntil && e.revealedUntil <= state.time) e.revealedUntil = 0;
      if (!e.alive) continue;
      if (e.deployTimer > 0) continue;
      // Polimorfado: sin habilidades pasivas mientras dura (es una calabacita).
      if (e.abilities.length && !s.polymorph) runHook('onTick', e, eng, dt);
      if (e.active && e.active.cd > 0) e.active.cd -= dt;
    }
    for (const e of ents) {
      if (!e.alive) continue;
      // 2.0 (AW5): cayendo en paracaídas (intocable); su despliegue empieza al aterrizar.
      if (e.drop) { dropTick(e, eng, dt); continue; }
      if (e.deployTimer > 0) {
        e.deployTimer -= dt;
        if (e.deployTimer <= 0) {
          e.deployTimer = 0; e.unfolding = false; e.warped = null;
          emit('deployed', { unit: e });
          if (e.abilities.length) runHook('onDeployed', e, eng);
          // Mapache con el globo explotado: aterriza mareado.
          if (e.afterDeployStun > 0) { const d = e.afterDeployStun; e.afterDeployStun = 0; eng.applyStatus(e, 'stun', d); emit('dizzy', { unit: e, x: e.x, y: e.y, duration: d }); }
        }
        continue;
      }
      e.age += dt;
      if (e.kind === 'building' && e.lifetime > 0) {
        e.hp -= (e.maxHp / e.lifetime) * dt;
        if (e.hp <= 0) { e.hp = 0; e.alive = false; continue; }
      }
      if (e.lifeLeft != null) { e.lifeLeft -= dt; if (e.lifeLeft <= 0) { e.alive = false; e.hp = 0; continue; } }
      if (e.kind === 'boss' && state.bossCtl?.controls?.(e)) { if (state.bossCtl.busy?.(e)) continue; }
      if (e.kind === 'tower' && !e.kingActive) continue;
      // 2.0: tirón de lengua (hook_pull), salto del río (river_leap), habilidades que controlan la unidad (void_hop,
      // viaje bajo tierra del Excavador): sin comportamiento normal mientras dura.
      if (e.pull) { updatePull(e, dt); continue; }
      if (e.leap) { updateLeap(e, dt); continue; }
      if (e.busy || e.burrowCtl) { e.attacking = false; continue; }
      // 2.0 (AW5): el globo vuela con su habilidad (balloon_drop) y el brote solo crece: ni buscan objetivo ni atacan.
      if (e.carrier || e.rooted) { e.attacking = false; e.targetId = null; continue; }
      if (isDisabled(e)) { e.moving = false; e.attacking = false; continue; }
      // 2.0 edificios (B2): escondida (popup_hide) no busca objetivo ni ataca.
      if (e.dormant) { e.moving = false; e.attacking = false; e.targetId = null; continue; }
      behave(e, dt);
    }
  }

  // Tirón (Sapo Lengualarga): línea recta hasta el punto final a pull.speed casillas/s (ignora el río); luego aturde.
  function updatePull(e, dt) {
    const p = e.pull;
    if (!p || isDisabled(e) && e.statuses.stasis) { e.pull = null; return; }
    e.moving = false; e.attacking = false;
    const dx = p.tx - e.x; const dy = p.ty - e.y; const d = M.hypot(dx, dy);
    const stp = p.speed * dt;
    if (d <= stp + 0.02) {
      e.x = p.tx; e.y = p.ty;
      e.pull = null;
      if (!e.air && L.isRiverBlocked(e.x, e.y)) e.y = e.y < 16 ? L.RIVER_TOP - 0.1 : L.RIVER_BOTTOM + 0.1;
      L.clampToField(e, e.radius);
      if (p.stun > 0) eng.applyStatus(e, 'stun', p.stun);
      emit('pulled', { unit: e, by: p.by });
    } else { e.x += (dx / d) * stp; e.y += (dy / d) * stp; }
  }
  // Salto en arco (Cabras Saltarrocas): cuenta como aérea durante leapTime (solo el antiaéreo la alcanza).
  function updateLeap(e, dt) {
    const L = e.leap;
    const slow = Math.max(e.auraSlow || 0, e.statuses.slow?.pct || 0);
    if (e.statuses.freeze || e.statuses.stun || e.statuses.bubble) return;   // espera congelada en el aire
    L.t += dt / (1 + slow);
    const k = Math.min(1, L.t / L.dur);
    e.x = L.fromX + (L.toX - L.fromX) * k; e.y = L.fromY + (L.toY - L.fromY) * k;
    e.leapK = k; e.moving = true;
    if (k >= 1) { e.leap = null; e.leapK = 0; e.air = !!e.def?.movement && e.def.movement === 'air'; emit('leapLand', { unit: e, x: e.x, y: e.y }); }
  }

  function behave(u, dt) {
    const slow = Math.max(u.auraSlow || 0, u.statuses.slow?.pct || 0);
    const poly = !!u.statuses.polymorph;
    const speedFactor = (u.tickSpeedMult || 1) * (1 + (u.auraSpeed || 0)) * (1 - Math.min(0.9, slow)) * (poly ? 0.6 : 1);
    const atkFactor = (1 + (u.auraSpeed || 0)) * (1 - Math.min(0.9, slow));
    u.lastSpeedFactor = speedFactor;
    let t = u.targetId != null ? byId.get(u.targetId) : null;
    if (t && !canTarget(u, t)) t = null;
    // 2.0 (B1): un objetivo que se ha metido en la zona muerta (minRange) ya no vale; se busca otro.
    if (t && inDeadZone(u, t)) t = null;
    // Jefe atado a su zona.
    if (t && u.kind === 'boss' && !u.mobile && M.hypot(t.x - u.homeX, t.y - u.homeY) > u.leash + t.radius + u.range) t = null;
    u.retargetIn -= dt;
    // taunt (Espantapájaros, Bloque de Hielo): si no está ya pegando a otra tropa en rango, debe ir a por el provocador.
    let taunted = false;
    if (state.taunters.length && u.kind !== 'tower' && u.kind !== 'boss' && u.damage > 0 && !u.phasing && !u.burrowed) {
      const busy = t && t.kind === 'unit' && inRange(u, t);
      if (!busy) {
        const tt = tauntTargetFor(u);
        if (tt) {
          taunted = true;
          if (tt !== t) { t = tt; u.targetId = tt.id; u.retargetIn = 0.3; u.attackCd = Math.max(u.attackCd, u.hitSpeed * 0.3); emit('taunted', { unit: u, by: tt }); }
        }
      }
    }
    const inR = t && inRange(u, t);
    if (!taunted && (!t || (!inR && u.retargetIn <= 0))) {
      u.retargetIn = 0.3;
      let nt = findTarget(u, state.entities, { fallbackStructures: u.kind !== 'boss' || !!u.mobile, pathDist: L.pathDist, structureSight });
      if (nt && u.kind === 'boss' && !u.mobile && M.hypot(nt.x - u.homeX, nt.y - u.homeY) > u.leash + nt.radius + u.range) nt = null;
      if (nt !== t) { t = nt; u.targetId = t?.id ?? null; if (t) u.attackCd = Math.max(u.attackCd, u.hitSpeed * 0.3); }
    }
    if (t && inRange(u, t) && !u.burrowed) {
      u.attacking = !poly; u.moving = false;
      u.dirX = t.x >= u.x ? 1 : -1;
      if (u.damage > 0 && u.hitSpeed > 0 && !poly) {
        u.attackCd -= dt * atkFactor;
        if (u.attackCd <= 0) { u.attackCd += u.hitSpeed; performAttack(u, t); }
      }
      return;
    }
    u.attacking = false;
    if (u.hitSpeed > 0) u.attackCd = Math.max(u.attackCd - dt, u.hitSpeed * 0.3);
    if (u.speed <= 0) { u.moving = false; return; }
    let goal = t;
    if (!goal) {
      if (u.kind === 'boss' && !u.mobile && M.hypot(u.x - u.homeX, u.y - u.homeY) > 0.3) goal = { x: u.homeX, y: u.homeY };
      else if (handler.idleGoal) goal = handler.idleGoal(eng, u);
      if (!goal) { u.moving = false; return; }
    }
    const freePath = u.air || u.ignoreRiver || !!u.riverLeap;   // 2.0 (M6): bajo tierra o saltando, el río no obliga a ir al puente
    const wp = L.nextWaypoint(u, goal, freePath);
    let dx = wp.x - u.x; let dy = wp.y - u.y;
    const len = M.hypot(dx, dy);
    if (len < 0.05) { u.moving = false; return; }
    const stepLen = Math.min(len, u.speed * speedFactor * dt);
    dx /= len; dy /= len;
    // Rodear torres/edificios que estén en medio del camino (si no, la tropa se queda empujando contra ellos).
    if (!u.air && !u.burrowed) {
      for (const o of state.entities) {
        if (o === t || !o.alive || o.untargetable || (o.kind !== 'tower' && o.kind !== 'building' && o.kind !== 'boss')) continue;
        const ox = o.x - u.x; const oy = o.y - u.y;
        const ahead = ox * dx + oy * dy;
        if (ahead <= 0 || ahead > len + o.radius) continue;
        const lateral = ox * dy - oy * dx;               // distancia perpendicular (con signo) al eje de avance
        const clear = o.radius + u.radius + 0.15;
        if (Math.abs(lateral) >= clear || M.hypot(ox, oy) > clear + 1.5) continue;
        const side = lateral >= 0 ? -1 : 1;              // girar hacia el lado contrario al obstáculo
        const k = 1 - Math.abs(lateral) / clear;
        let sx = dx + side * dy * 1.6 * k; let sy = dy - side * dx * 1.6 * k;
        const sl = M.hypot(sx, sy) || 1; sx /= sl; sy /= sl;
        dx = sx; dy = sy;
        break;
      }
    }
    let nx = u.x + dx * stepLen; let ny = u.y + dy * stepLen;
    // river_leap: al llegar al río fuera de un puente, salta en arco hasta la otra orilla (misma x).
    if (!u.air && u.riverLeap && !u.ignoreRiver && L.isRiverBlocked(nx, ny)) {
      const toY = u.y >= 16 ? L.RIVER_TOP - 0.25 : L.RIVER_BOTTOM + 0.25;
      u.leap = { fromX: u.x, fromY: u.y, toX: nx, toY, t: 0, dur: u.riverLeap };
      u.air = true; u.moving = true;
      emit('leap', { unit: u, fromX: u.x, fromY: u.y, toX: nx, toY, dur: u.riverLeap });
      return;
    }
    if (!u.air && !u.ignoreRiver && L.isRiverBlocked(nx, ny)) {
      if (!L.isRiverBlocked(nx, u.y)) ny = u.y; else if (!L.isRiverBlocked(u.x, ny)) nx = u.x; else { nx = u.x; ny = u.y; }
    }
    u.x = nx; u.y = ny; u.moving = true;
    if (Math.abs(dx) > 0.15) u.dirX = dx > 0 ? 1 : -1;
  }

  function tauntTargetFor(u) {
    const buildingsOnly = (u.targets || []).includes('buildings');
    let best = null; let bd = Infinity;
    for (const tt of state.taunters) {
      if (!tt.alive || tt.side === u.side) continue;
      if (buildingsOnly && !tt.taunt.affectsBuildingTargeters) continue;
      if (!canTarget(u, tt) || inDeadZone(u, tt)) continue;
      const d = M.hypot(tt.x - u.x, tt.y - u.y);
      if (d <= tt.taunt.radius && d < bd) { bd = d; best = tt; }
    }
    return best;
  }

  function performAttack(u, t) {
    u.attackAnim = 1;
    const dmg = u.damage * (1 + (u.auraDamage || 0)) * (u.dmgMult || 1);
    const ranged = u.projectile && u.range > 1.6;
    emit('attack', { unit: u, target: t, ranged });
    // 2.0 (B1, lob_shot): piedra en parábola a la POSICIÓN que tenía el objetivo; no persigue (se puede esquivar).
    if (u.lobShot) { lobAttack(u, t, dmg); return; }
    if (ranged) {
      eng.launchProjectile(u.projectile, u, t, dmg, { name: 'eng.landHit', args: { u, t } });
    } else landHit(u, t, dmg, true, null);
  }

  function lobAttack(u, t, dmg) {
    const L = u.lobShot;
    const tx = t.x; const ty = t.y;
    const d = M.hypot(tx - u.x, ty - u.y);
    const flight = Math.max(0.2, L.flightTime || 1.1);
    L.shots = (L.shots || 0) + 1;
    const radius = u.splashRadius > 0 ? u.splashRadius : 1.5;
    eng.launchProjectile(u.projectile || 'rock', u, t, dmg, { name: 'eng.lobLand', args: { src: u, radius, L } }, { homing: false, tx, ty, speed: Math.max(0.5, d / flight), lob: { flightTime: flight, marker: L.marker !== false, n: (L.shots % 9) + 1, radius } });
    emit('lob', { unit: u, fromX: u.x, fromY: u.y, toX: tx, toY: ty, flightTime: flight, radius });
  }

  // Al caer la piedra: daño en área solo a tierra; torres y edificios reciben towerPct. Si el objetivo se apartó, puede fallar.
  function lobLand({ src, radius, L }, proj) {
    const hits = eng.areaDamage(src.side, proj.tx, proj.ty, radius, proj.damage, { air: false, ground: true, towerPct: L.towerPct ?? 0.5, source: src, kind: 'splash' });
    emit('lobLand', { unit: src, x: proj.tx, y: proj.ty, radius, hits: hits.length, n: proj.lob?.n ?? 1, side: src.side });
  }

  function landHit(u, t, dmg, melee, proj) {
    const hit = { damage: dmg, crit: false, melee, proj };
    if (u.abilities.length && u.alive !== undefined) runHook('onAttack', u, eng, t, hit);
    if (hit.cancel) return;   // p. ej. kamikaze: la habilidad sustituye al golpe normal
    if (u.abilities.length && hasHook(u, 'onAfterAttack')) eng.scheduleAction(0, 'eng.afterAttack', { u, t, hit });
    // Torres con golpe flojo contra voladores (Artillero): un solo objetivo y daño reducido.
    if (t.air && u.airDamageMult != null) {
      if (t.alive) eng.dealDamage(t, hit.damage * u.airDamageMult, u, { melee, kind: 'ranged', crit: hit.crit });
      return;
    }
    if (u.splashRadius > 0) {
      const cx = t.alive ? t.x : (proj ? proj.tx : t.x); const cy = t.alive ? t.y : (proj ? proj.ty : t.y);
      const hitsAir = (u.targets || []).includes('air') || !!t.air;
      eng.areaDamage(u.side, cx, cy, u.splashRadius, hit.damage, { air: hitsAir, ground: true, source: u, kind: melee ? 'melee' : 'splash', crit: hit.crit });
      emit('splash', { x: cx, y: cy, radius: u.splashRadius, side: u.side, kind: u.projectile || 'melee' });
    } else if (t.alive) {
      eng.dealDamage(t, hit.damage, u, { melee, kind: melee ? 'melee' : 'ranged', crit: hit.crit });
    }
  }

  function updateProjectiles(dt) {
    for (const p of state.projectiles) {
      if (!p.alive) continue;
      p.t += dt;
      const tgt = p.targetId != null ? byId.get(p.targetId) : null;
      if (tgt && tgt.alive && p.homing) { p.tx = tgt.x; p.ty = tgt.y; }
      const dx = p.tx - p.x; const dy = p.ty - p.y;
      const d = M.hypot(dx, dy);
      const stepLen = p.speed * dt;
      if (d <= stepLen + 0.05) {
        p.x = p.tx; p.y = p.ty; p.alive = false;
        try { if (state.seats) withSeatOf(p, () => (p.hit ? runAction(p.hit, p) : p.onHit?.(p))); else if (p.hit) runAction(p.hit, p); else p.onHit?.(p); } catch (e) { console.error('[battle] projectile', e); }
        emit('projectileHit', { proj: p });
      } else { p.x += (dx / d) * stepLen; p.y += (dy / d) * stepLen; }
    }
    if (state.projectiles.some((p) => !p.alive)) state.projectiles = state.projectiles.filter((p) => p.alive);
  }

  function updateZones(dt) {
    for (const z of state.zones) {
      z.t += dt;
      if (state.seats) { withSeatOf(z, () => zoneStep(z, dt)); continue; }
      if (z.tick || z.zt) { z.tickAcc += dt; if (z.tickAcc >= (z.interval || 0.5)) { z.tickAcc -= (z.interval || 0.5); if (z.zt) runAction(z.zt, z); else z.tick(z, eng); } }
      if (z.update) z.update(z, eng, dt);
    }
    if (state.zones.length) state.zones = state.zones.filter((z) => z.t < z.duration);
  }

  // 2 vs 2: el mismo paso de zona de updateZones, con el dueño de la zona como asiento en curso.
  function zoneStep(z, dt) {
    if (z.tick || z.zt) { z.tickAcc += dt; if (z.tickAcc >= (z.interval || 0.5)) { z.tickAcc -= (z.interval || 0.5); if (z.zt) runAction(z.zt, z); else z.tick(z, eng); } }
    if (z.update) z.update(z, eng, dt);
  }

  // Separación de unidades (empuje por masa) y colisión con estructuras.
  function separate() {
    const ents = state.entities;
    const n = ents.length;
    for (let i = 0; i < n; i++) {
      const a = ents[i];
      if (!a.alive || a.untargetable || a.burrowed || a.carrier) continue;
      for (let j = i + 1; j < n; j++) {
        const b = ents[j];
        if (!b.alive || a.air !== b.air || b.untargetable || b.burrowed || b.carrier) continue;
        const aStatic = a.speed === 0 || a.kind === 'tower' || a.kind === 'building';
        const bStatic = b.speed === 0 || b.kind === 'tower' || b.kind === 'building';
        if (aStatic && bStatic) continue;
        // 2.0 phase_walk: el Capitán Fantasma atraviesa a las tropas (sí choca con estructuras).
        if ((a.phasing && !bStatic) || (b.phasing && !aStatic)) continue;
        if (a.pull || b.pull || a.leap || b.leap) continue;
        let dx = b.x - a.x; let dy = b.y - a.y;
        const minD = (a.radius + b.radius) * 0.92;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-4) { dx = ((a.id * 7 + b.id * 13) % 11) / 11 - 0.5; dy = 0.3; d = M.hypot(dx, dy); }
        const overlap = (minD - d) * 0.5;
        const nx = dx / d; const ny = dy / d;
        let wa; let wb;
        if (aStatic) { wa = 0; wb = 1; } else if (bStatic) { wa = 1; wb = 0; } else {
          const ma = a.deployTimer > 0 ? a.mass * 3 : a.mass; const mb = b.deployTimer > 0 ? b.mass * 3 : b.mass;
          wa = mb / (ma + mb); wb = ma / (ma + mb);
        }
        a.x -= nx * overlap * 2 * wa; a.y -= ny * overlap * 2 * wa;
        b.x += nx * overlap * 2 * wb; b.y += ny * overlap * 2 * wb;
        // Choque de frente entre rivales que caminan (p. ej. dos gigantes en un puente): se apartan de lado
        // para poder cruzarse en vez de quedarse bloqueados empujándose para siempre.
        if (!aStatic && !bStatic && a.side !== b.side && (a.moving || b.moving) && Math.abs(nx) < 0.6) {
          const dir = Math.abs(dx) > 0.02 ? Math.sign(dx) : (a.id < b.id ? 1 : -1);
          const slide = Math.min(0.08, overlap + 0.02);
          if (a.moving) a.x -= dir * slide; if (b.moving) b.x += dir * slide;
        }
      }
    }
    for (const e of ents) {
      if (!e.alive || e.speed === 0) continue;
      L.clampToField(e, e.radius * 0.8);
      if (!e.air && !e.ignoreRiver && !e.pull && !e.leap && L.isRiverBlocked(e.x, e.y)) {
        // Primero se intenta deshacer solo el movimiento lateral (o solo el vertical) para no frenar el avance.
        if (!L.isRiverBlocked(e.px, e.y)) e.x = e.px;
        else if (!L.isRiverBlocked(e.x, e.py)) e.y = e.py;
        else { e.x = e.px; e.y = e.py; if (L.isRiverBlocked(e.x, e.y)) e.y = e.side === 0 ? 17.05 : 14.95; }
      }
    }
  }

  function processDeaths() {
    let any = !!state.needsPrune;
    state.needsPrune = false;
    for (const e of state.entities) {
      if (e.alive || e.deathProcessed) continue;
      e.deathProcessed = true; any = true;
      if (e.abilities?.length && e.deployTimer <= 0 && !e.noDeathHooks) runHook('onDeath', e, eng);
      // Bajas para «resurrect»: solo tropas de carta (no tokens, clones ni edificios). 2.0: los tokens de tropa van a una lista
      // aparte (state.fallenTokens; la resurrección activa los ignora, la pasiva del Farolillo sí los usa). skipFallen = el Capitán
      // Fantasma que va a reaparecer no cuenta hasta su segunda caída.
      const cd = e.kind === 'unit' && !e.isClone && !e.token ? content.cardsById?.[e.defId] : null;
      if (cd && cd.type === 'troop' && state.fallen && !e.skipFallen) {
        const list = state.fallen[e.side];
        list.push({ defId: e.defId, x: e.x, y: e.y, time: state.time, level: e.level, rarity: cd.rarity || 'common', id: e.id });
        if (list.length > 40) list.shift();
      } else if (e.kind === 'unit' && e.token && !e.isClone && !e.spent && !e.carrier && !e.rooted && state.fallen && e.def?.type !== 'building') {
        const list = (state.fallenTokens ||= [[], []])[e.side];
        list.push({ defId: e.defId, x: e.x, y: e.y, time: state.time, level: e.level, rarity: e.def?.rarity || 'common', id: e.id, token: true });
        if (list.length > 40) list.shift();
      }
      // 2.0: aviso a las unidades vivas con hook onAnyDeath (devour_growth, avenge, convert_on_kill).
      if (!e.removed) for (const o of state.entities) if (o.alive && o.abilities?.length && o.deployTimer <= 0 && !o.statuses?.polymorph && hasHook(o, 'onAnyDeath')) runHook('onAnyDeath', o, eng, e);
      emit('death', { unit: e });
      if (e.kind === 'tower') onTowerDestroyed(e);
      handler.onDeath?.(eng, e);
      if (state.ended) break;
    }
    if (any) {
      state.deadTowers = (state.deadTowers || []).concat(state.entities.filter((e) => e.deathProcessed && e.kind === 'tower'));
      state.entities = state.entities.filter((e) => !e.deathProcessed);
      for (const [id, e] of byId) if (e.deathProcessed) byId.delete(id);
    }
  }

  function onTowerDestroyed(t) {
    const owner = state.players[t.side];
    const other = state.players[1 - t.side];
    owner.destroyed[t.towerType] = true;
    other.towersDestroyed++;
    if (t.towerType === 'king') other.crowns = 3;
    else { other.crowns = Math.min(3, other.crowns + 1); activateKing(t.side); }
    emit('towerDestroyed', { side: t.side, tower: t.towerType, entity: t, crowns: [state.players[0].crowns, state.players[1].crowns] });
    if (handler.onTowerDestroyed?.(eng, t)) return;
    if (t.towerType === 'king') eng.end(1 - t.side, 'king');
    else if (state.overtime) eng.end(1 - t.side, 'overtime');
  }

  function summary(side = 0, o = {}) {
    if (state.seats) return seatSummary(side, o);
    const me = state.players[side]; const op = state.players[1 - side];
    const r = state.result || {};
    const result = r.winner == null ? 'draw' : r.winner === side ? 'win' : 'lose';
    const base = { result, crowns: me.crowns, enemyCrowns: op.crowns, durationSec: Math.round(state.time), towersDestroyed: me.towersDestroyed,
      unitsDeployed: me.unitsDeployed, cardsPlayed: me.cardsPlayed, elixirSpent: Math.round(me.elixirSpent), reason: r.reason || null,
      wave: state.modeData.wave ?? null, wavesCleared: state.modeData.wavesCleared ?? null, towerHp: r.towerHp || null };
    // 3.0 (E4): el modo puede añadir datos propios (Touchdown: score, enemyScore, touchdowns, overtime, stadiumId).
    const extra = handler.summary ? handler.summary(eng, side) : null;
    return extra && typeof extra === 'object' ? { ...base, ...extra } : base;
  }

  // 2 vs 2: resumen del bando (los contadores son la suma de sus dos asientos) + lo mío (o.seat) y quién se fue.
  function seatSummary(side, o = {}) {
    const me = state.players[side]; const op = state.players[1 - side];
    const r = state.result || {};
    const mine = state.seats.filter((s) => s.side === side);
    const sum = (k) => mine.reduce((n, s) => n + (s[k] || 0), 0);
    const result = r.winner == null ? 'draw' : r.winner === side ? 'win' : 'lose';
    const base = { result, crowns: me.crowns, enemyCrowns: op.crowns, durationSec: Math.round(state.time), towersDestroyed: me.towersDestroyed,
      unitsDeployed: sum('unitsDeployed'), cardsPlayed: sum('cardsPlayed'), elixirSpent: Math.round(sum('elixirSpent')), reason: r.reason || null,
      wave: null, wavesCleared: null, towerHp: r.towerHp || null,
      seats: state.seats.map((s) => ({ name: s.name, side: s.side, left: s.active ? null : s.leftWhy })) };
    const s = Number.isInteger(o.seat) ? state.seats[o.seat] : null;
    if (s && s.side === side) {
      const mate = mine.find((x) => x.seat !== s.seat);
      base.seat = { seat: s.seat, cardsPlayed: s.cardsPlayed, unitsDeployed: s.unitsDeployed, elixirSpent: Math.round(s.elixirSpent), left: s.active ? null : s.leftWhy };
      base.mateLeft = !!mate && !mate.active;
    }
    const extra = handler.summary ? handler.summary(eng, side) : null;
    return extra && typeof extra === 'object' ? { ...base, ...extra } : base;
  }

  handler.setup?.(eng, opts);
  return eng;
}

// Simulación sin interfaz (tests / validación de equilibrio). Devuelve el motor terminado.
export function simulate(engine, { maxSeconds = 600 } = {}) {
  const maxTicks = Math.ceil(maxSeconds / STEP);
  while (!engine.state.ended && engine.state.tick < maxTicks) engine.stepTick();
  return engine;
}

export { pathDist, edgeDist, FIELD_W, FIELD_H };
