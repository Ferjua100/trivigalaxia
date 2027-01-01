import { CURRENT_SCHEMA, migrate } from './migrations.js';
import { deepClone, deepMerge } from '../core/util.js';
import { hashString } from '../core/rng.js';
import { DEFAULT_TROOP_ID } from '../battle/towerTroops.js';
import { normalizeEmoteSlots } from '../progression/cosmetics.js';
import { MAX_CHESTS } from '../economy/chests.js';
import { now as clockNow } from '../core/time.js';
import { defaultTouchdownState } from '../progression/touchdown.js';
import { defaultOnlineState } from '../progression/onlineStats.js';
import { defaultClanState } from '../progression/clans.js';
import { defaultClanWarState } from '../progression/clanWar.js';
import { defaultEventsState } from '../progression/events.js';
import { defaultAccountState } from '../progression/accountState.js';

export const GUEST_SLOT = 'save_slot_1';

export function createDefaultSave(content) {
  const np = content?.progression?.newPlayer || {};
  const now = Date.now();
  const cards = {};
  for (const id of np.cards || []) cards[id] = { level: 1, shards: 0, obtainedAt: now, skin: null };
  const firstArena = content?.arenas?.[0]?.id || 'reino_aprendices';
  const defaultCosmetics = (content?.cosmetics || []).filter((c) => c.unlock?.type === 'default').map((c) => c.id);
  const firstOf = (type) => (content?.cosmetics || []).find((c) => c.type === type && c.unlock?.type === 'default')?.id || null;
  const deck = (np.deck || Object.keys(cards)).slice(0, 8);
  const defaultTroop = content?.towerTroopsConfig?.default || content?.towerTroops?.[0]?.id || DEFAULT_TROOP_ID;
  return {
    schemaVersion: CURRENT_SCHEMA,
    contentVersion: content?.version || '1.0.0',
    createdAt: now, updatedAt: now,
    profile: { name: np.name || 'Aprendiz', avatar: firstOf('avatar'), frame: firstOf('profileFrame'), background: firstOf('profileBackground'), title: firstOf('title'), level: 1, xp: 0 },
    wallet: { gold: np.gold ?? 200, gems: np.gems ?? 20 },
    cards,
    decks: { active: 0, list: [deck, [...deck], [...deck]] },
    trophies: 0,
    // Tropa de torre elegida y nivel de cada tropa conseguida (el nivel de la elegida = nivel de las 3 torres).
    towerTroops: { selected: defaultTroop, levels: { [defaultTroop]: 1 }, best: 1 },
    arenas: { unlocked: [firstArena], progress: {}, floor: 0 },   // floor = suelo de la Subida de trofeos
    // Cofres de bienvenida: su reloj ya cuenta desde el primer momento (3.0: todos a la vez; el tutorial enseña las gemas y
    // adelanta gratis el tiempo del cofre de la lección).
    chests: (np.chests || []).slice(0, MAX_CHESTS).map((chestId, i) => {
      const tc = clockNow().getTime();   // (el reloj de los cofres: el mismo que usa economy/chests.js)
      const secs = Math.max(0, Math.round(Number(content?.rewards?.chestsById?.[chestId]?.unlockSeconds) || 0));
      return { uid: `c${now}_${i}`, chestId, source: 'welcome', obtainedAt: now, state: secs > 0 ? 'unlocking' : 'ready', unlockSeconds: secs,
        unlockStartedAt: secs > 0 ? tc : null, unlockEndsAt: secs > 0 ? tc + secs * 1000 : null, cutSec: 0, expressDone: false };
    }),
    missions: { daily: { key: null, list: [] }, weekly: { key: null, list: [] }, permanent: {} },
    achievements: {},
    // 1.1.0: seen (punto «nuevo»), pity (cofres sin cosmético), 6 huecos de emotes (null = vacío), favoritos y «Aleatorio» por hueco.
    cosmetics: {
      owned: defaultCosmetics,
      equipped: { towerSkin: firstOf('towerSkin'), battlefield: firstOf('battlefield'), emotes: normalizeEmoteSlots((content?.cosmetics || []).filter((c) => c.type === 'emote' && c.unlock?.type === 'default').slice(0, 4).map((c) => c.id)),
        victoryEffect: firstOf('victoryEffect'), celebration: firstOf('celebration'), cardFrame: firstOf('cardFrame'), profileBackground: firstOf('profileBackground'), avatar: firstOf('avatar'), profileFrame: firstOf('profileFrame'), title: firstOf('title') },
      seen: [...defaultCosmetics], pity: 0, favorites: [], random: {},
    },
    pendingChests: [],   // buzón: cofres regalados que esperan hueco en el inventario (chests.deliverPending)
    meta: { festivalAt: now, update2At: now },   // update2At: inicio del ×1,5 de cartas 2.0 en cofres (rewards.newCardsBoost.startKey)
    math: { settings: { difficulty: 'normal', adaptive: true, answerMode: 'auto' }, facts: {}, totals: { correct: 0, wrong: 0, totalMs: 0 }, history: [], streak: 0, bestStreak: 0, level: 1, classMath: null, classSeen: null },
    stats: { battles: 0, wins: 0, losses: 0, draws: 0, crowns: 0, towersDestroyed: 0, unitsDeployed: 0, bossesDefeated: [], survivalBestWave: 0, ladderBattles: 0, ladderWins: 0, ladderLosses: 0, highestTrophies: 0, chestsOpened: 0, cardsUpgraded: 0, goldEarned: 0, gemsEarned: 0, challengesCompleted: 0, playTimeSec: 0,
      threeCrownWins: 0, perfectWins: 0, winStreak: 0, bestWinStreak: 0, spellsCast: 0 },
    battleHistory: [],
    shop: { rotationKey: null, purchased: {} },
    daily: { key: null, completed: [] },
    // Eventos 2.0: fichas, Camino y tienda de cada evento (byId), desafíos superados, avisos y ajustes del profe.
    events: defaultEventsState(),
    settings: { sfx: 0.8, music: 0.5, reducedMotion: false, teacherPin: '', mathDifficultyLocked: false, chestTimers: 'normal' },
    flags: { tutorialDone: false },
    // 3.0: Touchdown Royale — progresión separada (trofeos Touchdown, estadios, estadísticas, camino, misiones).
    touchdown: defaultTouchdownState(content),
    // Online: apodo, código de clase y estadísticas contra compañeros (solo en este dispositivo).
    online: defaultOnlineState(),
    // Clanes: clan actual (copia local), contadores de donaciones e ids ya aplicados (exactamente una vez).
    clan: defaultClanState(),
    // Guerras de clanes: 4 mazos de guerra, batalla pendiente de puntuar y cofres de guerra ya recogidos.
    clanWar: defaultClanWarState(),
    // Cuentas: apodo de la cuenta con la que se guardó por última vez (informativo; la cuenta activa es del dispositivo).
    account: defaultAccountState(),
  };
}

/**
 * @param {object} o  slotKey: hueco de guardado. 'save_slot_1' = invitado (el de siempre); las cuentas usan save_acct_<uid>
 *   (persistence/accountSlots.js). Se puede cambiar en caliente (manager.slotKey = ...) al crear una cuenta.
 */
export function createSaveManager(adapter, content, { slotKey = GUEST_SLOT } = {}) {
  return {
    adapter,
    slotKey,
    /** Lo llama save() después de escribir (el guardado en la nube marca «hay cambios»). */
    onSaved: null,
    /** true = no se escribe más en este hueco (se ha bajado un progreso más nuevo y falta recargar). */
    frozen: false,
    /** Objeto de partida de cualquier versión → partida de ahora (migrada y con los campos nuevos). No toca `obj`. */
    importObject(obj) {
      const data = migrate(deepClone(obj), content);
      const merged = deepMerge(createDefaultSave(content), data);
      // Arrays/objetos de colección deben venir de la partida tal cual.
      merged.cards = data.cards || merged.cards;
      return merged;
    },
    async load() {
      const key = this.slotKey;
      let data = null;
      try { data = await adapter.get(key); } catch (e) { console.error('Error cargando partida', e); }
      if (!data) return createDefaultSave(content);
      // 3.0: antes de migrar una partida de un esquema anterior se guarda una copia intacta (una sola, la última), por si
      // hiciera falta volver atrás. Si no cabe en el almacenamiento, se migra igual (la migración nunca borra nada).
      const from = Number(data.schemaVersion) || 0;
      if (from < CURRENT_SCHEMA) {
        try { await adapter.set(`${key}_backup`, { fromSchema: from, toSchema: CURRENT_SCHEMA, at: Date.now(), save: deepClone(data) }); }
        catch (e) { console.warn('[save] sin copia de seguridad antes de migrar', e); }
      }
      // Completa campos nuevos que no existían en partidas antiguas.
      const merged = deepMerge(createDefaultSave(content), migrate(data, content));
      // Arrays/objetos de colección deben venir de la partida tal cual.
      merged.cards = data.cards || merged.cards;
      return merged;
    },
    async save(data) {
      if (this.frozen) return;
      data.updatedAt = Date.now();
      await adapter.set(this.slotKey, data);
      if (typeof this.onSaved === 'function') { try { this.onSaved(data); } catch (e) { console.error('[save] onSaved', e); } }
    },
    async wipe() { await adapter.remove(this.slotKey); },
    exportString(data) {
      const json = JSON.stringify({ app: 'multiplication-royale', exportedAt: Date.now(), save: data });
      const b64 = btoa(unescape(encodeURIComponent(json)));
      return `MR1.${hashString(b64).toString(36)}.${b64}`;
    },
    importString(str) {
      // El código no lleva espacios: se quitan los saltos de línea/espacios que meten el correo o los documentos al partirlo.
      const [tag, sum, b64] = String(str).replace(/[\s\u00AD\u200B-\u200D\u2060\uFEFF]+/g, '').split('.');
      if (tag !== 'MR1' || !b64) throw new Error('Código de partida no válido');
      if (hashString(b64).toString(36) !== sum) throw new Error('El código está incompleto o dañado');
      const obj = JSON.parse(decodeURIComponent(escape(atob(b64))));
      if (obj.app !== 'multiplication-royale' || !obj.save) throw new Error('El código no es de Multiplication Royale');
      return deepMerge(createDefaultSave(content), migrate(deepClone(obj.save), content));
    },
  };
}
