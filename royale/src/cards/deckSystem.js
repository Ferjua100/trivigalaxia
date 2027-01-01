// Sistema de mazos: 3 mazos de 8 cartas, mazo activo, intercambios, validación, consejos y mazo automático.
// Las funciones puras se exportan para las pruebas unitarias.
import { RARITIES } from '../core/util.js';

export const DECK_SIZE = 8;
export const DECK_COUNT = 3;
const RANK = Object.fromEntries(RARITIES.map((r, i) => [r, i]));

export function averageCostOf(ids, cardsById) {
  const costs = (ids || []).map((id) => cardsById?.[id]?.cost).filter((c) => typeof c === 'number');
  if (!costs.length) return 0;
  return Math.round((costs.reduce((a, b) => a + b, 0) / costs.length) * 10) / 10;
}

/** Errores de validez: exactamente 8 cartas, sin repetir, existentes y desbloqueadas. */
export function deckErrors(ids, { cardsById = {}, isOwned = () => true } = {}) {
  const errors = [];
  const list = (ids || []).filter(Boolean);
  if (list.length !== DECK_SIZE) errors.push({ code: 'size', text: `El mazo necesita ${DECK_SIZE} cartas (tiene ${list.length}).` });
  if (new Set(list).size !== list.length) errors.push({ code: 'duplicate', text: 'No puedes repetir una carta en el mismo mazo.' });
  for (const id of list) {
    if (!cardsById[id]) { errors.push({ code: 'unknown', id, text: `La carta «${id}» ya no existe.` }); continue; }
    if (!isOwned(id)) errors.push({ code: 'locked', id, text: `Aún no tienes «${cardsById[id].name}».` });
  }
  return errors;
}

export const hitsAir = (d) => !!d && (d.targets || []).includes('air') && (d.type !== 'spell' || !!d.stats?.spell?.damage);
export const targetsBuildings = (d) => !!d && (d.targets || []).length === 1 && d.targets[0] === 'buildings';

/** Consejos amables para niños sobre el mazo. */
export function deckTips(ids, cardsById = {}) {
  const defs = (ids || []).map((id) => cardsById[id]).filter(Boolean);
  const tips = [];
  if (!defs.length) return tips;
  const antiAir = defs.filter((d) => d.type !== 'spell' && hitsAir(d));
  if (!antiAir.length) tips.push({ code: 'noAntiAir', icon: '🦅', text: '¡Cuidado con los voladores! Añade una carta que ataque al aire (arqueras, magos, dragones…).' });
  else if (antiAir.length === 1) tips.push({ code: 'fewAntiAir', icon: '🏹', text: 'Solo una carta ataca al aire. Con dos estarás más protegido.' });
  if (!defs.some(targetsBuildings)) tips.push({ code: 'noWinCondition', icon: '🏰', text: 'Ninguna carta va directa a las torres. Un gigante o un jabalí te ayudará a ganar coronas.' });
  if (!defs.some((d) => d.type === 'spell')) tips.push({ code: 'noSpell', icon: '✨', text: 'Un hechizo te ayuda a limpiar grupos de enemigos pequeños.' });
  const avg = averageCostOf(ids, cardsById);
  if (avg > 4.6) tips.push({ code: 'expensive', icon: '💧', text: `Tu mazo es caro (media ${avg.toString().replace('.', ',')}). Añade cartas baratas para no quedarte sin energía.` });
  else if (avg && avg < 2.6) tips.push({ code: 'cheap', icon: '⚡', text: 'Tu mazo es muy barato: añade alguna carta fuerte para rematar.' });
  return tips;
}

/**
 * Construye un mazo equilibrado con las cartas disponibles.
 * opts: { levelOf(id) } para preferir cartas de más nivel.
 */
export function buildAutoDeck(ownedDefs, { levelOf = () => 1 } = {}) {
  const pool = [...(ownedDefs || [])];
  if (pool.length <= DECK_SIZE) return pool.map((d) => d.id);
  const power = (d) => levelOf(d.id) * 10 + (RANK[d.rarity] || 0) * 4 + (d.mathGate ? 1 : 0) + (d.activeAbility ? 2 : 0);
  const byPower = (a, b) => power(b) - power(a) || a.cost - b.cost || a.id.localeCompare(b.id);
  const chosen = [];
  const take = (pred, n = 1, sorter = byPower) => {
    const cands = pool.filter((d) => !chosen.includes(d) && pred(d)).sort(sorter);
    for (const d of cands.slice(0, n)) chosen.push(d);
  };
  take(targetsBuildings, 1);                                         // ganar coronas
  take((d) => d.type === 'spell' && (d.stats?.spell?.damage || 0) > 0, 1); // hechizo de daño
  take((d) => d.type !== 'spell' && hitsAir(d), 2);                  // defensa aérea
  take((d) => d.type === 'building' || d.category === 'healer', 1);  // apoyo/defensa
  take((d) => d.cost <= 2, 1, (a, b) => a.cost - b.cost || byPower(a, b)); // carta barata para ciclar
  // Rellena buscando una media de coste cercana a 3,6
  while (chosen.length < DECK_SIZE) {
    const rest = pool.filter((d) => !chosen.includes(d));
    if (!rest.length) break;
    const sum = chosen.reduce((s, d) => s + d.cost, 0);
    const slotsLeft = DECK_SIZE - chosen.length;
    const ideal = (3.6 * DECK_SIZE - sum) / slotsLeft;
    rest.sort((a, b) => (power(b) - Math.abs(b.cost - ideal) * 6) - (power(a) - Math.abs(a.cost - ideal) * 6) || a.id.localeCompare(b.id));
    chosen.push(rest[0]);
  }
  return chosen.slice(0, DECK_SIZE).map((d) => d.id);
}

/** Inserta cardId en el hueco slot; si ya estaba en el mazo, intercambia posiciones. Devuelve un mazo nuevo. */
export function swapIntoDeck(deck, slot, cardId) {
  const out = [...(deck || [])];
  while (out.length < DECK_SIZE) out.push(null);
  if (slot < 0 || slot >= DECK_SIZE) return out;
  const existing = out.indexOf(cardId);
  if (existing === slot) return out;
  if (existing >= 0) { out[existing] = out[slot]; out[slot] = cardId; }
  else out[slot] = cardId;
  return out;
}

/** Limpia un mazo: quita desconocidas/no poseídas/repetidas y rellena hasta 8 con fill (en orden). */
export function repairDeck(deck, { cardsById = {}, isOwned = () => true, fill = [] } = {}) {
  const out = [];
  for (const id of deck || []) if (id && cardsById[id] && isOwned(id) && !out.includes(id)) out.push(id);
  for (const id of fill) { if (out.length >= DECK_SIZE) break; if (!out.includes(id) && cardsById[id] && isOwned(id)) out.push(id); }
  return out.slice(0, DECK_SIZE);
}

export function createDeckSystem(ctx) {
  const save = () => ctx.store.get();
  const cardsById = () => ctx.content?.cardsById || {};
  const isOwned = (id) => (ctx.cards ? ctx.cards.isOwned(id) : !!save().cards?.[id]);
  const ownedIds = () => (ctx.content?.cards || []).filter((c) => isOwned(c.id)).map((c) => c.id);
  const emit = (e, p) => ctx.bus?.emit?.(e, p);

  function ensure(s) {
    s.decks = s.decks || { active: 0, list: [] };
    if (!Array.isArray(s.decks.list)) s.decks.list = [];
    while (s.decks.list.length < DECK_COUNT) s.decks.list.push([...(s.decks.list[0] || [])]);
    if (!(s.decks.active >= 0 && s.decks.active < DECK_COUNT)) s.decks.active = 0;
  }

  function rawDeck(i) { return [...(save().decks?.list?.[i] || [])]; }

  /** Mazo i tal y como se usará en combate (reparado si hiciera falta, nunca muta). */
  function getDeck(i) {
    return repairDeck(rawDeck(i), { cardsById: cardsById(), isOwned, fill: [...rawDeck(i), ...ownedIds()] });
  }

  const api = {
    get activeIndex() { const a = save().decks?.active; return a >= 0 && a < DECK_COUNT ? a : 0; },
    count: DECK_COUNT,
    size: DECK_SIZE,
    getActive() { return getDeck(api.activeIndex); },
    getDeck,
    rawDeck,
    setActive(i) {
      if (!(i >= 0 && i < DECK_COUNT)) return false;
      ctx.store.update((s) => {
        ensure(s);
        s.decks.active = i;
        s.decks.list[i] = getDeckFrom(s.decks.list[i]);
      });
      emit('deck:changed', { deckIndex: i, active: true });
      return true;
    },
    /** Pone cardId en el hueco `slot` del mazo deckIndex (intercambia si ya estaba). */
    setCard(deckIndex, slot, cardId) {
      if (!(deckIndex >= 0 && deckIndex < DECK_COUNT) || !(slot >= 0 && slot < DECK_SIZE)) return false;
      if (!cardsById()[cardId] || !isOwned(cardId)) return false;
      ctx.store.update((s) => {
        ensure(s);
        const base = getDeckFrom(s.decks.list[deckIndex]);
        s.decks.list[deckIndex] = swapIntoDeck(base, slot, cardId).filter(Boolean);
      });
      emit('deck:changed', { deckIndex });
      return true;
    },
    setDeck(deckIndex, ids) {
      if (!(deckIndex >= 0 && deckIndex < DECK_COUNT) || !api.isValid(ids)) return false;
      ctx.store.update((s) => { ensure(s); s.decks.list[deckIndex] = [...ids]; });
      emit('deck:changed', { deckIndex });
      return true;
    },
    autoBuild() {
      return buildAutoDeck(ownedIds().map((id) => cardsById()[id]), { levelOf: (id) => ctx.cards?.level?.(id) || save().cards?.[id]?.level || 1 });
    },
    averageCost(ids) { return averageCostOf(ids, cardsById()); },
    errors(ids) { return deckErrors(ids, { cardsById: cardsById(), isOwned }); },
    isValid(ids) { return deckErrors(ids, { cardsById: cardsById(), isOwned }).length === 0; },
    tips(ids) { return deckTips(ids, cardsById()); },
    contains(deckIndex, cardId) { return getDeck(deckIndex).includes(cardId); },
  };

  function getDeckFrom(list) {
    return repairDeck(list || [], { cardsById: cardsById(), isOwned, fill: [...(list || []), ...ownedIds()] });
  }

  return api;
}
