// Carga content/manifest.json + archivos + packs, fusiona por id e indexa.
import { applyBalanceToRaw } from '../battle/balance.js';
import { buildCompetitiveContent, mergeCompetitiveRewards } from '../progression/competitiveContent.js';
import { resolveActiveEvents } from '../progression/events.js';
import { buildTouchdownContent, mergeTouchdownRewards, mergeTouchdownAchievements } from '../progression/touchdownContent.js';
const LIST_KEYS = { cards: 'cards', arenas: 'arenas', enemies: 'enemies', bosses: 'bosses', game_modes: 'modes', missions: 'missions', achievements: 'achievements', cosmetics: 'cosmetics', tower_troops: 'troops' };

import { fetchJson } from '../../casa/contenido.js';   // [web] todo el contenido en un solo archivo

function mergeById(base = [], add = [], remove = []) {
  const map = new Map(base.map((x) => [x.id, x]));
  for (const item of add) map.set(item.id, map.has(item.id) ? { ...map.get(item.id), ...item } : item);
  for (const id of remove) map.delete(id);
  return [...map.values()];
}
const index = (arr) => Object.fromEntries((arr || []).map((x) => [x.id, x]));

/**
 * Archivos «partidos» del manifiesto: las claves `cosmetics_<categoría>` (p. ej. cosmetics_avatars → { cosmetics: [...] })
 * se fusionan en `cosmetics.cosmetics`, y las `events_<id>` (→ { events: [...] }) en `events.events`.
 * Extras: `emoteCategories` y `fxLibrary` de un archivo de cosméticos pasan a `raw.cosmetics`.
 * opts.keepDuplicates: concatena sin fusionar por id (el validador lo usa para detectar ids repetidos).
 * Pura e idempotente (las claves partidas se quitan tras fusionarlas). Devuelve un objeto nuevo.
 */
export const SPLIT_FILE_GROUPS = { cosmetics: 'cosmetics', events: 'events' };
export function combineSplitFiles(raw = {}, { keepDuplicates = false } = {}) {
  const out = { ...raw };
  for (const [prefix, listKey] of Object.entries(SPLIT_FILE_GROUPS)) {
    const keys = Object.keys(out).filter((k) => k.startsWith(`${prefix}_`) && out[k] && typeof out[k] === 'object');
    if (!keys.length) continue;
    const base = { ...(out[prefix] || {}) };
    let list = [...(base[listKey] || [])];
    for (const k of keys) {
      const part = out[k];
      const items = (part[listKey] || part.items || []).map((x) => ({ ...x, sourceFile: x.sourceFile || k }));
      list = keepDuplicates ? [...list, ...items] : mergeById(list, items);
      if (prefix === 'cosmetics') {
        if (Array.isArray(part.emoteCategories)) base.emoteCategories = mergeById(base.emoteCategories || [], part.emoteCategories);
        if (Array.isArray(part.fxLibrary)) base.fxLibrary = mergeById(base.fxLibrary || [], part.fxLibrary);
      }
      delete out[k];
    }
    base[listKey] = list;
    out[prefix] = base;
  }
  return out;
}

export function isEventActive(ev, date = new Date()) {
  const s = ev.start ? new Date(ev.start) : null; const e = ev.end ? new Date(ev.end) : null;
  return (!s || date >= s) && (!e || date <= e);
}

/**
 * Logros cuyo objetivo se calcula con el contenido (2.0 edificios): `targetFrom` = "cards" (todas las cartas coleccionables)
 * o "cards.since_<x_y_z>" (las de esa versión). Así, al añadir cartas (o un pack), «Colección completa» siempre pide todas.
 * En la descripción, `{target}` se sustituye por el número. Muta los logros (idempotente: guarda la plantilla).
 */
export const ACH_TARGET_FROM = /^cards(\.since_\d+_\d+_\d+)?$/;
export function achievementTargetFrom(targetFrom, cards = []) {
  if (!ACH_TARGET_FROM.test(String(targetFrom || ''))) return null;
  const list = cards.filter((x) => x && x.enabled !== false && !x.token);
  if (targetFrom === 'cards') return list.length;
  const since = targetFrom.slice('cards.since_'.length).replace(/_/g, '.');
  return list.filter((x) => x.since === since).length;
}
export function resolveAchievementTargets(achievements = [], cards = []) {
  for (const a of achievements) {
    if (!a?.targetFrom) continue;
    const n = achievementTargetFrom(a.targetFrom, cards);
    if (n == null) continue;
    a.target = Math.max(1, n);
    if (a.descriptionTemplate == null && typeof a.description === 'string' && a.description.includes('{target}')) a.descriptionTemplate = a.description;
    if (a.descriptionTemplate) a.description = a.descriptionTemplate.split('{target}').join(String(a.target));
  }
  return achievements;
}

export function buildContent(raw, manifest = {}) {
  raw = combineSplitFiles(raw);
  // 2.0: capa de equilibrio (content/balance.json) sobre cartas y tokens, antes de indexar (src/battle/balance.js).
  if (raw.balance && raw.balance.enabled !== false) raw = applyBalanceToRaw(raw, raw.balance);
  const c = { version: manifest.contentVersion || '1.0.0', manifest };
  c.balance = raw.balance || null;
  c.cards = (raw.cards?.cards || []).filter((x) => x.enabled !== false);
  c.arenas = [...(raw.arenas?.arenas || [])].sort((a, b) => a.order - b.order);
  c.enemies = raw.enemies?.enemies || [];
  c.bosses = raw.bosses?.bosses || [];
  c.modes = [...(raw.game_modes?.modes || [])].filter((m) => m.enabled !== false).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  c.math = raw.math_operations || { operations: [], contexts: {}, adaptive: {} };
  c.missions = raw.missions?.missions || []; c.missionsConfig = raw.missions || {};
  // 3.0: Touchdown Royale (touchdown.json). Sus logros (category 'touchdown') se suman al catálogo global.
  c.touchdown = buildTouchdownContent(raw.touchdown);
  c.achievements = mergeTouchdownAchievements(resolveAchievementTargets(raw.achievements?.achievements || [], c.cards), c.touchdown);
  c.cosmetics = raw.cosmetics?.cosmetics || [];
  c.emoteCategories = raw.cosmetics?.emoteCategories || [];   // categorías del selector de emotes (1.1.0)
  c.fxLibrary = raw.cosmetics?.fxLibrary || [];               // sprites de partículas compartidos (efectos/celebraciones/marcos)
  c.fxLibraryById = index(c.fxLibrary);
  // 2.0: Competitivo — Arena de Campeones (competitive.json + leagues.json). Sus cofres y tablas se suman a rewards.
  c.competitive = buildCompetitiveContent(raw.competitive, raw.leagues);
  c.rewards = mergeCompetitiveRewards({ ...(raw.rewards || {}), chests: [...(raw.rewards?.chests || [])], tables: { ...(raw.rewards?.tables || {}) } }, c.competitive);
  c.rewards = mergeTouchdownRewards(c.rewards, c.touchdown);   // 3.0: cofres y tablas de Touchdown (antes de indexar chestsById)
  c.rewards.chests = [...(c.rewards.chests || [])].sort((a, b) => a.order - b.order);
  c.rewards.chestsById = index(c.rewards.chests);
  c.shop = raw.shop || {};
  c.progression = raw.progression || {};
  c.aiDecks = raw.ai_decks || { archetypes: [] };   // mazos/arquetipos de la IA en la Subida de trofeos
  c.aiDecks.archetypesById = index(c.aiDecks.archetypes);
  // Tropas de torre (defienden las torres laterales; su nivel = nivel de las 3 torres). Ver src/battle/towerTroops.js.
  c.towerTroopsConfig = raw.tower_troops || { troops: [] };
  c.towerTroops = [...(c.towerTroopsConfig.troops || [])].filter((t) => t.enabled !== false).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  c.towerTroopsById = index(c.towerTroops);
  // Online (clase): configuración del juego en directo (content/online_config.json; la de Firebase va VACÍA).
  c.online = raw.online_config || null;
  // Clanes (content/clans.json; design/clans/ARCHITECTURE.md): límites, escudos, peticiones/donaciones y chat.
  c.clans = raw.clans || null;
  // Caminos Online (content/online_road.json; design/online_road/SPEC.md): copas Online Clásico y Touchdown y sus 50+50 premios.
  c.onlineRoad = raw.online_road || null;
  // Guerras de clanes (content/clan_wars.json; design/clan_wars): puntos, premios por puesto y límites diarios.
  c.clanWars = raw.clan_wars || null;
  // Elección (content/draft.json; design/draft): variante amistosa de Clásico y Touchdown con mazos elegidos por parejas.
  c.draft = raw.draft || null;
  // Competitivo Online / Liga Online (design/competitive_online): ligas, temporada y premios propios (solo contra compañeros).
  c.competitiveOnline = raw.competitive_online || null;
  // 2 vs 2 online (content/two_v_two.json; design/two_v_two): reglas de la batalla de equipos, copas 2 vs 2 y su camino.
  c.duo = raw.two_v_two || null;
  c.events = raw.events || { events: [] };
  // Eventos 2.0: los activos llevan las fechas concretas de su edición (eventos anuales). ctx.events los recalcula con los
  // ajustes del profe y con el paso del tiempo (src/progression/eventsSystem.js).
  c.activeEvents = resolveActiveEvents(c.events, new Date());
  for (const k of ['cards', 'arenas', 'enemies', 'bosses', 'modes', 'missions', 'achievements', 'cosmetics']) c[`${k}ById`] = index(c[k]);
  c.cosmeticsByType = {};
  for (const x of c.cosmetics) (c.cosmeticsByType[x.type] ||= []).push(x);
  c.unitsById = { ...index(c.enemies), ...index(c.cards.filter((x) => x.type !== 'spell')) };
  for (const b of c.bosses) c.unitsById[b.id] = { ...b, type: 'boss' };
  // Unidades «token» (content/tokens.json): solo se invocan desde habilidades/hechizos; nunca en colección, cofres ni mazos.
  c.tokens = (raw.tokens?.tokens || []).map((t) => ({ ...t, token: true }));
  c.tokensById = index(c.tokens);
  for (const t of c.tokens) if (!c.unitsById[t.id]) c.unitsById[t.id] = t;
  validate(c);
  return c;
}

function validate(c) {
  const warn = (m) => console.warn(`[content] ${m}`);
  const seen = new Set();
  for (const card of c.cards) { if (seen.has(card.id)) warn(`id duplicado ${card.id}`); seen.add(card.id); }
  for (const a of c.arenas) {
    if (a.boss && !c.bossesById[a.boss]) warn(`arena ${a.id}: jefe ${a.boss} no existe`);
    for (const id of a.aiDeckPool || []) if (!c.cardsById[id] && !c.enemiesById[id]) warn(`arena ${a.id}: aiDeckPool ${id} no existe`);
    for (const id of a.unlockCards || []) if (!c.cardsById[id]) warn(`arena ${a.id}: unlockCards ${id} no existe`);
  }
  for (const b of c.bosses) for (const ph of b.phases || []) for (const s of ph.summons || []) if (!c.unitsById[s.unit]) warn(`jefe ${b.id}: invoca ${s.unit} inexistente`);
  for (const t of c.towerTroops || []) if (t.unlockArena && !c.arenasById[t.unlockArena]) warn(`tropa de torre ${t.id}: unlockArena ${t.unlockArena} no existe`);
}

export async function loadContent(base = 'content/') {
  const manifest = await fetchJson(`${base}manifest.json`);
  const raw = {};
  await Promise.all(Object.entries(manifest.files).map(async ([key, file]) => {
    try { raw[key] = await fetchJson(base + file); } catch (e) {
      // Un archivo partido (cosmetics_*, events_*) que falte no impide jugar; los principales sí son obligatorios.
      if (/^(cosmetics|events)_/.test(key)) { console.warn(`[content] ${file} ignorado:`, e.message); return; }
      throw e;
    }
  }));
  // 2.0: balance.json es opcional; si el manifiesto aún no lo lista, se intenta cargar igualmente.
  if (!raw.balance) { try { raw.balance = await fetchJson(`${base}balance.json`); } catch { /* sin capa de equilibrio */ } }
  // Los cosméticos/eventos partidos se fusionan ANTES de los packs (así un pack puede sobrescribirlos por id).
  Object.assign(raw, combineSplitFiles(raw));
  for (const k of Object.keys(raw)) if (/^(cosmetics|events)_/.test(k)) delete raw[k];
  // Packs: { "add": { "cards": [...], ... }, "remove": { "cards": ["id"] }, "patch": { "math_operations": {...} } }
  for (const packFile of manifest.packs || []) {
    try {
      const pack = await fetchJson(base + packFile);
      if (pack.enabled === false || (pack.start || pack.end) && !isEventActive(pack)) continue;
      for (const [fileKey, listKey] of Object.entries(LIST_KEYS)) {
        const add = pack.add?.[fileKey] || []; const rem = pack.remove?.[fileKey] || [];
        if (add.length || rem.length) { raw[fileKey] ||= { [listKey]: [] }; raw[fileKey][listKey] = mergeById(raw[fileKey][listKey], add, rem); }
      }
      for (const [fileKey, patch] of Object.entries(pack.patch || {})) raw[fileKey] = { ...raw[fileKey], ...patch };
      console.info(`[content] pack cargado: ${pack.id || packFile}`);
    } catch (e) { console.warn(`[content] pack ${packFile} ignorado:`, e.message); }
  }
  return buildContent(raw, manifest);
}
