// ELECCIÓN (draft): módulo PURO (design/draft/ARCHITECTURE.md §2). Sin DOM, sin red, sin Date ni Math.random.
// Genera las parejas a partir de (contenido, modo, semilla) y resuelve los mazos con 8 bits (4 por jugador).
// Lo usan igual la pantalla local, la sala online y las pruebas: misma semilla ⇒ mismas parejas en los dos dispositivos.
//
// Equilibrio POR CONSTRUCCIÓN: cada jugador recibe 4 parejas, una por hueco (ataque, antiaéreo, hechizo, apoyo). Las dos
// cartas de la pareja comparten hueco, tipo y coste (±1), y de cada pareja va una carta a cada mazo ⇒ los dos mazos tienen
// siempre 2 de cada hueco, elijan lo que elijan. El coste medio se acota con el peor caso (suma de mínimos y de máximos).
import { createRng, hashString } from '../core/rng.js';
import { speedOf } from '../core/util.js';

export const DRAFT_VERSION = 2;   // 2: compañera de pareja al azar entre las de mismo papel (cambia las parejas de cada semilla)
export const DRAFT_LEVEL = 9;
export const DRAFT_PAIRS = 4;                    // parejas por jugador
export const DRAFT_MODES = ['classic', 'touchdown'];
export const DRAFT_SLOTS = ['attack', 'antiAir', 'spell', 'support'];
export const DRAFT_SLOT_LABEL = { attack: '⚔️ Ataque', antiAir: '🏹 Antiaéreo', spell: '✨ Hechizo', support: '🛡️ Apoyo' };
const SEED_DOMAIN = 0xD4AF7001;                  // dominio propio: no se cruza con el rng del combate
const MAX_TRIES = 200;
const TANK_HP = 1500;                            // igual que cardRoles (ladder.js): «tanque»
const TD_FAST = 1.5;                             // Touchdown: «rápida» = speed fast o más

const num = (v, def, min, max) => { const n = Number(v); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def; };
const ids = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x) : []);

/** Configuración normalizada (content.draft con valores por defecto). Nunca lanza. */
export function draftConfig(content) {
  const d = content?.draft && typeof content.draft === 'object' ? content.draft : {};
  const c = d.cost && typeof d.cost === 'object' ? d.cost : {};
  return {
    level: Math.round(num(d.level, DRAFT_LEVEL, 1, 99)),
    pairs: DRAFT_PAIRS,
    pickSec: num(d.pickSec, 15, 3, 120),
    revealSec: num(d.revealSec, 10, 1, 60),
    goneSec: num(d.goneSec, 10, 2, 120),
    maxWaitSec: num(d.maxWaitSec, 80, 10, 600),
    cost: {
      maxDiff: num(c.maxDiff, 1, 0, 5),
      avgMin: num(c.avgMin, 3.0, 1, 10),
      avgMax: num(c.avgMax, 4.5, 1, 10),
      cheapMax: num(c.cheapMax, 3, 1, 10),
      cheapPairs: Math.round(num(c.cheapPairs, 2, 0, 8)),
      supportMax: num(c.supportMax, 7, 1, 10),
    },
    exclude: ids(d.exclude),
    modes: {
      classic: { exclude: ids(d.modes?.classic?.exclude) },
      touchdown: { exclude: ids(d.modes?.touchdown?.exclude) },
    },
    vsAi: { exclude: ids(d.vsAi?.exclude) },
  };
}

const costOf = (def) => (Number.isFinite(def?.cost) ? def.cost : 3);
const hpTotal = (def) => (def?.stats?.hp || 0) * Math.max(1, def?.count || 1);
const targetsOf = (def) => (Array.isArray(def?.targets) ? def.targets : []);

/**
 * Huecos que puede ocupar una carta en un modo (orden fijo de DRAFT_SLOTS). [] = no entra en ese modo.
 * opts.supportMax: coste máximo del hueco «apoyo» (por defecto 7: entra todo el juego).
 */
export function cardSlots(def, mode = 'classic', { supportMax = 7 } = {}) {
  if (!def || def.token || !['troop', 'building', 'spell'].includes(def.type)) return [];
  if (def.type === 'spell') return ['spell'];
  const out = [];
  const troop = def.type === 'troop';
  const tank = hpTotal(def) >= TANK_HP;
  // Clásico: rompetorres o tanque. Touchdown: la tropa que anota (rápida o tanque).
  const attack = troop && (mode === 'touchdown' ? (speedOf(def.stats?.speed) >= TD_FAST || tank) : (targetsOf(def).includes('buildings') || tank));
  if (attack) out.push('attack');
  if (targetsOf(def).includes('air') && (def.stats?.damage || 0) > 0) out.push('antiAir');
  if (!attack && costOf(def) <= supportMax) out.push('support');
  return out;
}

// Bolsas por (contenido, modo, vsAi): se calculan una vez (las pruebas y el validador generan miles de elecciones).
const POOLS = new WeakMap();
function poolInfo(content, mode, vsAi, easyAi = false) {
  let byKey = POOLS.get(content);
  if (!byKey) { byKey = new Map(); if (content && typeof content === 'object') POOLS.set(content, byKey); }
  easyAi = !!easyAi && !!vsAi && mode === 'classic';
  const key = `${mode}|${vsAi ? 1 : 0}|${easyAi ? 1 : 0}`;
  let info = byKey.get(key);
  if (info) return info;
  const cfg = draftConfig(content);
  const out = new Set([...cfg.exclude, ...(cfg.modes[mode]?.exclude || []), ...(vsAi ? cfg.vsAi.exclude : [])]);
  const list = []; const slotsOf = {}; const bySlot = Object.fromEntries(DRAFT_SLOTS.map((s) => [s, []]));
  for (const def of [...(content?.cards || [])].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    if (!def?.id || def.token || def.enabled === false || out.has(def.id) || slotsOf[def.id]) continue;
    if (easyAi && aiEasyDeadCard(def)) continue;   // la IA Fácil de Clásico no sabría jugarla: ni la elige ni se la dejan
    const sl = cardSlots(def, mode, { supportMax: cfg.cost.supportMax });
    if (!sl.length) continue;
    list.push(def.id); slotsOf[def.id] = sl;
    for (const s of sl) bySlot[s].push(def.id);
  }
  info = { cfg, list, slotsOf, bySlot, set: new Set(list) };
  byKey.set(key, info);
  return info;
}

/** Cartas que pueden salir, ordenadas por id (estable). Sin tokens. */
export function draftPool(content, { mode = 'classic', vsAi = false } = {}) {
  return DRAFT_MODES.includes(mode) ? poolInfo(content, mode, !!vsAi).list.slice() : [];
}

// Sub-papel dentro del hueco («mismo papel cuando sea posible»).
function subRole(def, slot) {
  if (slot === 'attack') return targetsOf(def).includes('buildings') ? 'breaker' : 'tank';
  if (slot === 'antiAir') return `${def.type}|${def.movement || 'ground'}`;
  if (slot === 'spell') return (def.stats?.spell?.damage || 0) >= 100 ? 'damage' : 'utility';
  return `${def.aiRole || ''}|${(def.stats?.range || 0) > 2 ? 'ranged' : 'melee'}`;
}

function tryGenerate(content, info, rng, cost) {
  const defOf = (id) => content.cardsById?.[id];
  const used = new Set();
  const pairs = [];
  for (let side = 0; side < 2; side++) {
    const order = rng.shuffle(DRAFT_SLOTS);
    const mine = [];
    for (const slot of order) {
      const cand = rng.shuffle(info.bySlot[slot].filter((id) => !used.has(id)));
      const a = cand[0];
      if (!a) return null;
      const da = defOf(a); const ra = subRole(da, slot);
      let b = null; let best = null;
      for (let i = 1; i < cand.length; i++) {
        const db = defOf(cand[i]);
        const diff = Math.abs(costOf(db) - costOf(da));
        if (db.type !== da.type || diff > cost.maxDiff) continue;
        // mismo sub-papel > orden barajado. Entre las de mismo papel y coste parecido (±maxDiff) decide el AZAR de la
        // semilla, no «la más parecida»: si no, cada carta saldría casi siempre con la misma compañera (v1: los mismos dos
        // hechizos juntos en el 30 % de las elecciones).
        const score = subRole(db, slot) === ra ? 0 : 1;
        if (best == null || score < best) { best = score; b = cand[i]; }
      }
      if (!b) return null;
      used.add(a); used.add(b);
      mine.push({ slot, cards: rng.chance(0.5) ? [a, b] : [b, a] });
    }
    pairs.push(mine);
  }
  return pairs;
}

/**
 * Genera la elección. Determinista: mismos (content, mode, seed, vsAi) → mismo resultado.
 * → { v: DRAFT_VERSION, mode, seed, vsAi, pairs: [ [P,P,P,P], [P,P,P,P] ] }   P = { slot, cards: [idA, idB] }
 *   pairs[0] = parejas del bando 0 (anfitrión / jugador), pairs[1] = del bando 1 (invitado / IA).
 * Lanza Error('draft: …') solo si el contenido no da para generar (lo impide el validador).
 */
export function generateDraft(content, { mode = 'classic', seed = 0, vsAi = false, aiDifficulty = null } = {}) {
  if (!DRAFT_MODES.includes(mode)) throw new Error(`draft: modo desconocido «${mode}»`);
  const s = (Number(seed) || 0) >>> 0;
  // aiDifficulty 'easy' (solo contra la IA, en Clásico): fuera las cartas que la IA Fácil no llega a jugar (aiEasyDeadCard).
  const info = poolInfo(content, mode, !!vsAi, aiDifficulty === 'easy');
  const rng = createRng((s ^ SEED_DOMAIN) >>> 0);
  const make = (pairs) => ({ v: DRAFT_VERSION, mode, seed: s, vsAi: !!vsAi, pairs });
  for (let t = 0; t < MAX_TRIES; t++) {
    const pairs = tryGenerate(content, info, rng, info.cfg.cost);
    if (pairs && !problemsOf(content, make(pairs), info, info.cfg.cost).length) return make(pairs);
  }
  // Último recurso (no debería ocurrir con el contenido validado): mismo algoritmo con el coste medio algo más ancho.
  const wide = { ...info.cfg.cost, avgMin: info.cfg.cost.avgMin - 0.5, avgMax: info.cfg.cost.avgMax + 0.5 };
  for (let t = 0; t < MAX_TRIES; t++) {
    const pairs = tryGenerate(content, info, rng, wide);
    if (pairs && !problemsOf(content, make(pairs), info, wide).length) return make(pairs);
  }
  throw new Error('draft: contenido insuficiente');
}

function problemsOf(content, draft, info, cost) {
  const out = [];
  const defOf = (id) => content?.cardsById?.[id];
  const sides = draft?.pairs;
  if (!Array.isArray(sides) || sides.length !== 2 || sides.some((p) => !Array.isArray(p) || p.length !== DRAFT_PAIRS)) return ['hacen falta 4 parejas por bando'];
  const seen = new Set();
  let sumMin = 0; let sumMax = 0; let cheap = 0;
  sides.forEach((list, side) => {
    const slots = list.map((p) => p?.slot).sort().join(',');
    if (slots !== [...DRAFT_SLOTS].sort().join(',')) out.push(`bando ${side}: debe tener un hueco de cada tipo`);
    list.forEach((p, i) => {
      const w = `bando ${side}, pareja ${i + 1}`;
      const cards = Array.isArray(p?.cards) ? p.cards : [];
      if (cards.length !== 2) { out.push(`${w}: debe tener 2 cartas`); return; }
      for (const id of cards) {
        if (seen.has(id)) out.push(`${w}: carta repetida ${id}`);
        seen.add(id);
        if (!info.set.has(id)) out.push(`${w}: ${id} no está en la bolsa`);
        else if (!info.slotsOf[id].includes(p.slot)) out.push(`${w}: ${id} no sirve para el hueco ${p.slot}`);
      }
      const [a, b] = cards.map(defOf);
      if (!a || !b) return;
      if (a.type !== b.type) out.push(`${w}: tipos distintos`);
      const ca = costOf(a); const cb = costOf(b);
      if (Math.abs(ca - cb) > cost.maxDiff) out.push(`${w}: costes demasiado distintos (${ca} y ${cb})`);
      sumMin += Math.min(ca, cb); sumMax += Math.max(ca, cb);
      if (Math.max(ca, cb) <= cost.cheapMax) cheap++;
    });
  });
  if (out.length) return out;
  // Cada mazo lleva UNA carta de cada una de las 8 parejas: su suma de costes está siempre entre estas dos.
  if (sumMin / 8 < cost.avgMin - 1e-9) out.push(`coste medio mínimo ${(sumMin / 8).toFixed(2)} < ${cost.avgMin}`);
  if (sumMax / 8 > cost.avgMax + 1e-9) out.push(`coste medio máximo ${(sumMax / 8).toFixed(2)} > ${cost.avgMax}`);
  if (cheap < cost.cheapPairs) out.push(`solo ${cheap} parejas baratas (hacen falta ${cost.cheapPairs})`);
  return out;
}

/** Invariantes de §2.3 sobre una elección ya generada. → [] si todo va bien, o textos. */
export function draftProblems(content, draft) {
  if (!draft || !DRAFT_MODES.includes(draft.mode)) return ['elección sin modo válido'];
  const info = poolInfo(content, draft.mode, !!draft.vsAi);
  return problemsOf(content, draft, info, info.cfg.cost);
}

/** Elección automática (tiempo agotado / dato ausente). → 0 | 1. Solo depende de (draft.seed, side, i). */
export function autoPick(draft, side, i) {
  return hashString(`${(Number(draft?.seed) || 0) >>> 0}|auto|${side}|${i}`) & 1;
}

/** Sanea lo que llega (lista, objeto {'0':1,…}, texto, null). Lo que falte o no sea 0/1 → autoPick. → [b,b,b,b] */
export function normalizePicks(draft, side, raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = [];
  for (let i = 0; i < DRAFT_PAIRS; i++) {
    const v = src[i];
    out.push(v === 0 || v === 1 ? v : autoPick(draft, side, i));
  }
  return out;
}

/**
 * Mazos finales. picks0/picks1 pasan antes por normalizePicks.
 * → { decks: [[8 ids], [8 ids]], picks: [[b×4], [b×4]],
 *     origin: [[{ id, from: 'pick'|'gift', pair }×8], [ …×8 ]] }
 * decks[s] = [mis 4 elegidas (orden de pareja), las 4 que me dejó el rival (orden de pareja)].
 */
export function resolveDraft(draft, picks0, picks1) {
  const picks = [normalizePicks(draft, 0, picks0), normalizePicks(draft, 1, picks1)];
  const origin = [0, 1].map((s) => [
    ...draft.pairs[s].map((p, i) => ({ id: p.cards[picks[s][i]], from: 'pick', pair: i })),
    ...draft.pairs[1 - s].map((p, i) => ({ id: p.cards[1 - picks[1 - s][i]], from: 'gift', pair: i })),
  ]);
  return { decks: origin.map((o) => o.map((x) => x.id)), picks, origin };
}

const RARITY_VALUE = { common: 0, special: 0.1, epic: 0.2, legendary: 0.35, mythic: 0.45 };
const clamp01 = (v) => Math.max(0, Math.min(1, v));
function spellPower(sp = {}) {
  let p = (sp.damage || 0) * (sp.waves?.count || 1);
  if (sp.strikes) p += (sp.strikes.count || 0) * (sp.strikes.damage || 0);
  if (sp.zone) p += (sp.zone.dps || 0) * (sp.zone.duration || 0);
  if (sp.effect || sp.spawn || sp.clone || sp.shieldHp) p += 250;   // control, invocaciones y escudos también valen
  return p;
}
// Papeles de la carta (los mismos de cardRoles en ladder.js, sin importarlo: este módulo solo depende de core/).
function roleCount(d) {
  const t = targetsOf(d); let n = 0;
  if (d.type === 'spell') n++;
  if (d.type === 'troop' && t.includes('buildings')) n++;
  if (d.type === 'troop' && hpTotal(d) >= TANK_HP) n++;
  if ((d.type !== 'spell' && (d.stats?.splashRadius || 0) > 0) || (d.type === 'spell' && (d.stats?.spell?.damage || 0) > 0 && (d.stats?.spell?.radius || 0) >= 2)) n++;
  if (d.type !== 'spell' && t.includes('air')) n++;
  if (costOf(d) <= 2) n++;
  if (d.type === 'troop' && (d.stats?.range || 0) > 2 && !t.includes('buildings')) n++;
  return n;
}
/** Valor de una carta para la IA (0..~2). Exportado para las pruebas. */
export function aiCardValue(def) {
  if (!def) return 0;
  const cost = Math.max(1, costOf(def));
  const st = def.stats || {};
  const eff = def.type === 'spell' ? clamp01(spellPower(st.spell || {}) / 400 / cost)
    : clamp01((hpTotal(def) / 1000 + ((st.damage || 0) / Math.max(0.2, st.hitSpeed || 1)) * Math.max(1, def.count || 1) / 150) / cost);
  return (RARITY_VALUE[def.rarity] || 0) + 0.08 * roleCount(def) + eff;
}

/**
 * ¿Carta que la IA Fácil de Clásico no llega a jugar? («a cualquier sitio» lanzada o sembrada: bola, coco…; ai.js no las
 * juega con habilidad < 0,15). Sería una carta muerta en su mano: en «Clásico con Elección» contra la IA Fácil no salen. Pura.
 */
export function aiEasyDeadCard(def) {
  const aw = def?.anywhere;
  return !!def && def.deployRule === 'anywhere' && !!aw && aw.delivery !== 'balloon';
}

/** Elecciones de la IA (bando `side`). Determinista. → [b,b,b,b] */
export function aiPicks(content, draft, side = 1, { difficulty = 'normal' } = {}) {
  const defOf = (id) => content?.cardsById?.[id];
  const rng = createRng((((Number(draft?.seed) || 0) ^ 0x0A1D2AF7 ^ side) >>> 0));
  const pBest = difficulty === 'hard' ? 1 : difficulty === 'easy' ? 0.5 : 0.7;
  const out = []; let costSum = 0;
  (draft?.pairs?.[side] || []).forEach((p, i) => {
    const defs = p.cards.map(defOf);
    const v = defs.map(aiCardValue);
    // Ajuste de curva: si lo ya elegido sale caro, la más barata gana puntos.
    if (i > 0 && costSum / i > 4.0 && costOf(defs[0]) !== costOf(defs[1])) v[costOf(defs[0]) < costOf(defs[1]) ? 0 : 1] += 0.15;
    // Touchdown: en el hueco de ataque, la más rápida anota antes.
    if (draft.mode === 'touchdown' && p.slot === 'attack') {
      const s0 = speedOf(defs[0]?.stats?.speed); const s1 = speedOf(defs[1]?.stats?.speed);
      if (s0 !== s1) v[s0 > s1 ? 0 : 1] += 0.1;
    }
    const best = v[1] > v[0] ? 1 : 0;   // empate → carta 0
    const roll = rng.next();            // siempre se consume: la secuencia no depende de la dificultad
    const bit = roll < pBest ? best : 1 - best;
    out.push(bit);
    costSum += costOf(defs[bit]);
  });
  while (out.length < DRAFT_PAIRS) out.push(autoPick(draft, side, out.length));
  return out;
}

/** Datos para «¡Tu mazo!»: → { avgCost, slots: { attack, antiAir, spell, support }, cheap } */
export function deckSummary(content, deck = [], mode = 'classic') {
  const cfg = draftConfig(content);
  const defs = deck.map((id) => content?.cardsById?.[id]).filter(Boolean);
  const slots = Object.fromEntries(DRAFT_SLOTS.map((s) => [s, 0]));
  for (const d of defs) for (const s of cardSlots(d, mode, { supportMax: cfg.cost.supportMax })) slots[s]++;
  const sum = defs.reduce((a, d) => a + costOf(d), 0);
  return { avgCost: defs.length ? sum / defs.length : 0, slots, cheap: defs.filter((d) => costOf(d) <= cfg.cost.cheapMax).length };
}

/** Hash corto de la configuración (para gameVersion): dos clientes con listas distintas nunca comparten elección. */
export function draftConfigHash(content) {
  const { pickSec, revealSec, goneSec, maxWaitSec, ...rules } = draftConfig(content);
  return `d${DRAFT_VERSION}-${hashString(JSON.stringify(rules)).toString(16)}`;
}
