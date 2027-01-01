// =====================================================================================================================
// Capa de equilibrio (content/balance.json, design/update_2_0/balance.json). Se aplica UNA vez al cargar el contenido
// (contentLoader.buildContent) sobre las definiciones de carta/token, antes del multiplicador de nivel del motor.
// Orden: global → byRarity → byCategory → byRole → cards[id]. Los multiplicadores se MULTIPLICAN entre capas; después
// cards[id].cost / set / abilities / activeAbility sustituyen valores absolutos. Determinista (misma tabla para los dos
// bandos) e idempotente (las definiciones equilibradas llevan `balanced: true` y no se vuelven a tocar). Nunca muta el JSON
// de entrada: copia las cartas que cambia. Claves que empiezan por «_» = comentarios. Los multiplicadores por modo
// (modes.competitive|boss|survival → hpMult/damageMult) los aplica el motor según el modo de la partida.
// =====================================================================================================================

export const MULT_KEYS = ['hpMult', 'damageMult', 'hitSpeedMult', 'speedMult', 'rangeMult', 'spellDamageMult', 'towerDamageMult',
  'buildingLifetimeMult', 'abilityCooldownMult', 'activeCooldownMult', 'abilityDamageMult'];
const SPEED_TILES = { slow: 0.75, medium: 1.0, fast: 1.5, veryFast: 2.0 };
// Parámetros de habilidad «de daño/curación plana» que escala abilityDamageMult.
const ABILITY_DAMAGE_PARAMS = ['damage', 'emergeDamage', 'dps', 'healPerSec', 'shieldHp', 'minHeal', 'maxHeal', 'burnDps'];

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const clean = (o) => (isObj(o) ? Object.fromEntries(Object.entries(o).filter(([k]) => !k.startsWith('_'))) : {});
const fin = (v) => typeof v === 'number' && Number.isFinite(v);
const r2 = (v) => Math.round(v * 100) / 100;

// Multiplicadores combinados para una definición.
export function multsFor(def, balance) {
  const m = Object.fromEntries(MULT_KEYS.map((k) => [k, 1]));
  if (!balance || balance.enabled === false || !def) return m;
  const layers = [balance.global];
  if (!def.token) {
    layers.push(balance.byRarity?.[def.rarity], balance.byCategory?.[def.category], balance.byRole?.[def.aiRole]);
  }
  layers.push(balance.cards?.[def.id]?.mult);
  for (const L of layers) for (const [k, v] of Object.entries(clean(L))) if (k in m && fin(v) && v > 0) m[k] *= v;
  return m;
}

function setPath(obj, path, value) {
  const parts = String(path).split('.');
  let o = obj;
  for (let i = 0; i < parts.length - 1; i++) { if (!isObj(o[parts[i]])) o[parts[i]] = {}; o = o[parts[i]]; }
  o[parts[parts.length - 1]] = value;
}
function mergeParams(base, over) {
  const out = { ...(base || {}) };
  for (const [k, v] of Object.entries(clean(over))) out[k] = isObj(v) && isObj(out[k]) ? mergeParams(out[k], v) : v;
  return out;
}

// Devuelve una copia equilibrada de la definición (o la misma si no cambia nada).
export function applyBalanceToDef(def, balance) {
  if (!def || def.balanced || !balance || balance.enabled === false) return def;
  const m = multsFor(def, balance);
  const entry = clean(balance.cards?.[def.id]);
  const changed = MULT_KEYS.some((k) => m[k] !== 1) || Object.keys(entry).some((k) => k !== 'mult' && k !== 'note');
  if (!changed) return def;
  const d = structuredClone(def);
  const st = d.stats || (d.stats = {});
  if (d.type === 'spell') {
    const sp = st.spell || d.spell;
    if (sp) {
      const k = m.spellDamageMult * m.damageMult;
      if (fin(sp.damage)) sp.damage = Math.round(sp.damage * k);
      if (sp.zone && fin(sp.zone.dps)) sp.zone.dps = Math.round(sp.zone.dps * k);
      if (sp.strikes && fin(sp.strikes.damage)) sp.strikes.damage = Math.round(sp.strikes.damage * k);
      if (fin(sp.shieldHp)) sp.shieldHp = Math.round(sp.shieldHp * m.hpMult);
      if (fin(sp.towerDamagePct)) sp.towerDamagePct = r2(Math.min(1, sp.towerDamagePct * m.towerDamageMult));
      if (sp.strikes && fin(sp.strikes.towerDamagePct)) sp.strikes.towerDamagePct = r2(Math.min(1, sp.strikes.towerDamagePct * m.towerDamageMult));
    }
  } else {
    if (fin(st.hp)) st.hp = Math.round(st.hp * m.hpMult);
    if (fin(st.damage)) st.damage = Math.round(st.damage * m.damageMult);
    if (fin(st.hitSpeed) && st.hitSpeed > 0) st.hitSpeed = r2(st.hitSpeed * m.hitSpeedMult);
    if (m.speedMult !== 1 && st.speed) st.speed = r2((typeof st.speed === 'number' ? st.speed : SPEED_TILES[st.speed] ?? 1) * m.speedMult);
    if (fin(st.range) && m.rangeMult !== 1) st.range = r2(st.range * m.rangeMult);
    if (d.type === 'building' && fin(st.lifetime) && st.lifetime > 0) st.lifetime = r2(st.lifetime * m.buildingLifetimeMult);
  }
  if (m.abilityDamageMult !== 1) {
    for (const a of d.abilities || []) for (const k of ABILITY_DAMAGE_PARAMS) if (fin(a.params?.[k])) a.params[k] = Math.round(a.params[k] * m.abilityDamageMult);
    if (d.activeAbility?.params) for (const k of ABILITY_DAMAGE_PARAMS) if (fin(d.activeAbility.params[k])) d.activeAbility.params[k] = Math.round(d.activeAbility.params[k] * m.abilityDamageMult);
  }
  if (d.activeAbility && fin(d.activeAbility.cooldown)) d.activeAbility.cooldown = r2(d.activeAbility.cooldown * m.abilityCooldownMult * m.activeCooldownMult);
  // Sustituciones absolutas por carta.
  if (fin(entry.cost) && entry.cost >= 1 && entry.cost <= 10) d.cost = entry.cost;
  for (const [path, v] of Object.entries(clean(entry.set))) setPath(d, path.startsWith('stats.') || path.includes('.') ? path : `stats.${path}`, v);
  for (const [id, over] of Object.entries(clean(entry.abilities))) {
    const a = (d.abilities || []).find((x) => x.id === id);
    if (a) a.params = mergeParams(a.params, over);
  }
  if (isObj(entry.activeAbility) && d.activeAbility) {
    const aa = clean(entry.activeAbility);
    if (fin(aa.cooldown)) d.activeAbility.cooldown = aa.cooldown;
    if (isObj(aa.params)) d.activeAbility.params = mergeParams(d.activeAbility.params, aa.params);
  }
  d.balanced = true;
  return d;
}

// Aplica la capa a las listas crudas { cards: {cards: [...]}, tokens: {tokens: [...]} } y devuelve raw nuevo (no muta).
export function applyBalanceToRaw(raw, balance) {
  if (!balance || balance.enabled === false) return raw;
  const out = { ...raw };
  if (Array.isArray(raw.cards?.cards)) out.cards = { ...raw.cards, cards: raw.cards.cards.map((c) => applyBalanceToDef(c, balance)) };
  if (Array.isArray(raw.tokens?.tokens)) out.tokens = { ...raw.tokens, tokens: raw.tokens.tokens.map((t) => applyBalanceToDef({ ...t, token: true }, balance)) };
  return out;
}

// Comprobación de formato (tests y tools/balance_report.mjs). Devuelve lista de problemas (vacía = OK).
export function validateBalance(balance, knownIds = null) {
  const errs = [];
  if (!isObj(balance)) return ['balance no es un objeto'];
  const checkMults = (o, where) => {
    for (const [k, v] of Object.entries(clean(o))) {
      if (!MULT_KEYS.includes(k)) errs.push(`${where}: clave desconocida ${k}`);
      else if (!fin(v) || v <= 0 || v > 5) errs.push(`${where}.${k}: ${v} fuera de (0, 5]`);
    }
  };
  checkMults(balance.global, 'global');
  for (const layer of ['byRarity', 'byCategory', 'byRole']) for (const [k, v] of Object.entries(clean(balance[layer]))) checkMults(v, `${layer}.${k}`);
  for (const [id, e] of Object.entries(clean(balance.cards))) {
    if (knownIds && !knownIds.has(id)) errs.push(`cards.${id}: no existe`);
    if (e.mult) checkMults(e.mult, `cards.${id}.mult`);
    if (e.cost != null && !(Number.isInteger(e.cost) && e.cost >= 1 && e.cost <= 10)) errs.push(`cards.${id}.cost: ${e.cost}`);
    for (const k of Object.keys(e)) if (!['cost', 'mult', 'set', 'abilities', 'activeAbility', 'note'].includes(k) && !k.startsWith('_')) errs.push(`cards.${id}: clave desconocida ${k}`);
  }
  for (const [mode, v] of Object.entries(clean(balance.modes))) checkMults(v, `modes.${mode}`);
  return errs;
}
