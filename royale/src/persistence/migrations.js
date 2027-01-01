// Migraciones de partida: migrations[n] convierte schemaVersion n → n+1. Reciben (save, content?) — content puede faltar.
import { legacyTowerLevel, DEFAULT_TROOP_ID } from '../battle/towerTroops.js';
import { EQUIP_SLOTS, PROFILE_MIRROR, normalizeEmoteSlots } from '../progression/cosmetics.js';
import { battleStatsFromHistory } from '../progression/achievements.js';
import { migrateCompetitive } from '../progression/competitive.js';
import { migrateTouchdown } from '../progression/touchdown.js';
import { MAX_CHESTS, startLockedEntry } from '../economy/chests.js';
import { now as clockNow } from '../core/time.js';
import { normalizeOnline } from '../progression/onlineStats.js';
import { normalizeClan } from '../progression/clans.js';
import { normalizeClanWar } from '../progression/clanWar.js';
import { normalizeEventsState } from '../progression/events.js';
import { normalizeAccountState } from '../progression/accountState.js';

export const CURRENT_SCHEMA = 19;
/** Regalo de bienvenida de la 1.1.0 (README §10.6): un Cofre mágico «Cofre del Festival», listo para abrir. */
export const FESTIVAL_GIFT = { chestId: 'magic', source: 'gift:festival_reinos', instant: true };
/** Regalo de bienvenida de la 2.0 (design/update_2_0/save_migration_plan.json, paso 8): Cofre legendario listo + 50 gemas, una vez. */
export const UPDATE_2_0_GIFT = { chestId: 'legendary', source: 'gift:update_2_0', instant: true, gems: 50 };
/**
 * Umbrales de las 20 arenas de la 2.0 (respaldo si la migración corre sin contenido; con contenido se usan los de arenas.json).
 * Las 8 originales solo BAJAN (0 · 300 · 650 · 1050 · 1500 · 2000 · 2500 · 3000), así que nadie pierde una arena.
 */
export const ARENA_THRESHOLDS_2_0 = [['reino_aprendices', 0], ['bosque_encantado', 300], ['volcan_dragones', 650], ['reino_hielo', 1050], ['ciudad_robots', 1500],
  ['templo_matematicas', 2000], ['reino_sombras', 2500], ['ciudad_celestial', 3000], ['pantano_maldito', 3500], ['desierto_titanes', 4000], ['reino_pirata', 4500],
  ['cumbres_trueno', 5000], ['imperio_cristal', 5500], ['necropolis', 6000], ['reino_fenix', 6500], ['dimension_cuantica', 7000], ['imperio_colosos', 7500],
  ['reino_dioses', 8000], ['abismo_eterno', 9000], ['trono_campeones', 10000]];
export const migrations = {
  // 1 → 2: cofres con tiempo de apertura. Los cofres que ya tenía el jugador quedan LISTOS (no se castiga a nadie).
  1: (save) => {
    save.chests = (Array.isArray(save.chests) ? save.chests : []).map((c) => ({ ...c, state: 'ready', unlockSeconds: Number(c?.unlockSeconds) || 0, unlockEndsAt: null, cutSec: 0, expressDone: false }));
    save.settings = save.settings || {};
    if (!save.settings.chestTimers) save.settings.chestTimers = 'normal';
    save.schemaVersion = 2;
    return save;
  },
  // 2 → 3: Subida de trofeos (único modo con trofeos). Estadísticas propias, récord de trofeos y suelo de arena.
  // El suelo (arenas.floor) se recalcula con el contenido al jugar; aquí se conserva el récord que ya hubiera.
  2: (save) => {
    save.stats = save.stats || {};
    for (const k of ['ladderBattles', 'ladderWins', 'ladderLosses']) save.stats[k] = Number(save.stats[k]) || 0;
    save.stats.highestTrophies = Math.max(Number(save.stats.highestTrophies) || 0, Number(save.arenas?.bestTrophies) || 0, Number(save.trophies) || 0);
    save.arenas = save.arenas || { unlocked: [], progress: {} };
    save.arenas.floor = Number(save.arenas.floor) || 0;
    save.schemaVersion = 3;
    return save;
  },
  // 3 → 4: tropas de torre. Antes el nivel de las torres era automático (1 + floor((nivel − 1) / 3)); ahora es el nivel de
  // la tropa elegida. La Arquera Vigía empieza en ese mismo nivel: NADIE pierde fuerza en sus torres.
  3: (save, content) => {
    const scaling = content?.progression?.towers?.scaling || {};
    const def = content?.towerTroopsConfig?.default || DEFAULT_TROOP_ID;
    const level = legacyTowerLevel(save.profile?.level || 1, scaling);
    const prev = save.towerTroops && typeof save.towerTroops === 'object' ? save.towerTroops : {};
    const levels = { ...(prev.levels || {}) };
    levels[def] = Math.max(Number(levels[def]) || 0, level);
    save.towerTroops = { selected: prev.selected && levels[prev.selected] ? prev.selected : def, levels, best: Math.max(Number(prev.best) || 0, ...Object.values(levels)) };
    save.schemaVersion = 4;
    return save;
  },
  // 4 → 5: Festival de los Reinos (1.1.0, README §10). Idempotente; no se borra NADA del guardado.
  //  - cosméticos conseguidos, equipados, perfil, cartas, mazos, oro, gemas, trofeos y camino reclamado: intactos;
  //  - seen = todo lo que ya tenía (nada antiguo sale como «nuevo»), pity = 0, favoritos y aleatorio vacíos;
  //  - emotes: se conserva el array y se amplía a 6 huecos con null; los huecos que falten → null (= «clásico»);
  //  - estadísticas nuevas (3 coronas, victorias perfectas, rachas, hechizos) desde el historial o 0;
  //  - meta.festivalAt (inicio del ×1,5 de cartas nuevas) y Cofre del Festival (si la cola está llena, al buzón pendingChests).
  4: (save, content) => {
    const c = save.cosmetics && typeof save.cosmetics === 'object' ? save.cosmetics : (save.cosmetics = { owned: [], equipped: {} });
    c.owned = [...new Set(Array.isArray(c.owned) ? c.owned.filter((x) => typeof x === 'string') : [])];
    c.equipped = c.equipped && typeof c.equipped === 'object' ? c.equipped : {};
    c.seen = [...new Set([...(Array.isArray(c.seen) ? c.seen : []), ...c.owned])];
    c.pity = Number(c.pity) || 0;
    c.favorites = Array.isArray(c.favorites) ? c.favorites : [];
    c.random = c.random && typeof c.random === 'object' ? c.random : {};
    const typeOfSlot = { profileFrame: 'profileFrame', profileBackground: 'profileBackground', avatar: 'avatar', title: 'title' };
    for (const slot of EQUIP_SLOTS) {
      if (slot === 'emotes') { c.equipped.emotes = normalizeEmoteSlots(c.equipped.emotes); continue; }
      if (c.equipped[slot] === undefined) {
        const mirror = typeOfSlot[slot] ? save.profile?.[PROFILE_MIRROR[typeOfSlot[slot]]] : null;
        c.equipped[slot] = mirror || null;
      }
    }
    save.stats = save.stats || {};
    const fromHist = battleStatsFromHistory(save.battleHistory);
    const ach3 = Number(save.achievements?.ach_three_crowns_25?.progress) || 0;
    save.stats.threeCrownWins = Math.max(Number(save.stats.threeCrownWins) || 0, fromHist.threeCrownWins, ach3);
    save.stats.perfectWins = Math.max(Number(save.stats.perfectWins) || 0, fromHist.perfectWins);
    save.stats.winStreak = Math.max(Number(save.stats.winStreak) || 0, fromHist.winStreak);
    save.stats.bestWinStreak = Math.max(Number(save.stats.bestWinStreak) || 0, fromHist.bestWinStreak, save.stats.winStreak);
    save.stats.spellsCast = Number(save.stats.spellsCast) || 0;
    save.meta = save.meta && typeof save.meta === 'object' ? save.meta : {};
    if (!save.meta.festivalAt) {
      save.meta.festivalAt = Date.now();
      const chestDef = content?.rewards?.chestsById?.[FESTIVAL_GIFT.chestId];
      if (!content?.rewards?.chests?.length || chestDef) {
        save.chests = Array.isArray(save.chests) ? save.chests : [];
        if (save.chests.length < MAX_CHESTS) {   // (3.0: 4 huecos; si no cabe, al buzón: entra al abrir uno)
          const t = Date.now();
          save.chests.push({ uid: `ch_fest_${t.toString(36)}`, chestId: FESTIVAL_GIFT.chestId, source: FESTIVAL_GIFT.source, obtainedAt: t, state: 'ready', unlockSeconds: 0, unlockEndsAt: null, cutSec: 0, expressDone: false, gift: 'festival_reinos' });
        } else {
          save.pendingChests = [...(Array.isArray(save.pendingChests) ? save.pendingChests : []), { ...FESTIVAL_GIFT }];
        }
        save.meta.festivalGift = true;
      }
    }
    save.schemaVersion = 5;
    return save;
  },
  // 5 → 6: Actualización 2.0 «El camino hacia las 10.000 copas» (design/update_2_0/save_migration_plan.json).
  // Idempotente; no quita NADA y NUNCA toca los trofeos.
  //  - Paso 9 (COMPETITIVE): save.competitive = migrateCompetitive(save) → estado del Competitivo; desbloqueado si el récord
  //    de trofeos ya es ≥ 10.000 (la celebración saldrá una vez al abrir el juego).
  //  (Los demás pasos de la 2.0 — arenas, Camino, regalo de bienvenida… — van también en esta función.)
  5: (save, content) => {
    const unlockTrophies = Number(content?.competitive?.mode?.unlock?.trophies) || undefined;
    save.competitive = migrateCompetitive(save, unlockTrophies ? { unlockTrophies } : {});
    save.schemaVersion = 6;
    return save;
  },
  // 6 → 7: resto de la Actualización 2.0 (save_migration_plan.json, pasos 1-8 y 10). Idempotente; NUNCA toca los trofeos ni quita nada.
  //  - récord = max(trofeos, arenas.bestTrophies, stats.highestTrophies) → se guarda en los tres sitios de récord;
  //  - arenas desbloqueadas = UNIÓN con las que el récord alcanza con los umbrales nuevos (nunca se quita ninguna);
  //    las recién llegadas van a justUnlocked (celebración) y a pendingCardSync (arenas.syncUnlocks entrega sus cartas en app:ready,
  //    con el nivel de «puesta al día» de siempre);
  //  - suelo = max(suelo, umbral de la arena más alta desbloqueada) — como los umbrales solo bajan, ningún suelo baja;
  //  - Camino de trofeos: roadClaimed intacto; los hitos nuevos por debajo del récord quedan «¡Recompensa disponible!» y los
  //    cosméticos añadidos a hitos ya reclamados salen como bonus (roadState → bonusOnly), sin hacer nada aquí;
  //  - meta.update2At (inicio del ×1,5 de cartas 2.0 en cofres, rewards.newCardsBoost) y regalo de bienvenida una sola vez;
  //  - save.competitive se normaliza otra vez (idempotente): con el récord ya unificado, ≥ 10.000 lo desbloquea.
  6: (save, content) => {
    save.arenas = save.arenas && typeof save.arenas === 'object' ? save.arenas : { unlocked: [], progress: {} };
    const A = save.arenas;
    A.unlocked = [...new Set(Array.isArray(A.unlocked) ? A.unlocked.filter((x) => typeof x === 'string') : [])];
    A.progress = A.progress && typeof A.progress === 'object' ? A.progress : {};
    save.stats = save.stats && typeof save.stats === 'object' ? save.stats : {};
    const best = Math.max(Number(save.trophies) || 0, Number(A.bestTrophies) || 0, Number(save.stats.highestTrophies) || 0);
    A.bestTrophies = best;
    save.stats.highestTrophies = best;
    const thresholds = Array.isArray(content?.arenas) && content.arenas.length
      ? [...content.arenas].sort((a, b) => (a.order ?? 0) - (b.order ?? 0)).map((a) => [a.id, Number(a.trophiesRequired) || 0])
      : ARENA_THRESHOLDS_2_0;
    const reach = thresholds.filter(([, t]) => t <= best).map(([id]) => id);
    const fresh = reach.filter((id) => !A.unlocked.includes(id));
    if (fresh.length) {
      A.unlocked = [...A.unlocked, ...fresh];
      A.justUnlocked = [...new Set([...(Array.isArray(A.justUnlocked) ? A.justUnlocked : []), ...fresh])];
      A.pendingCardSync = [...new Set([...(Array.isArray(A.pendingCardSync) ? A.pendingCardSync : []), ...fresh])];
    }
    const tOf = new Map(thresholds);
    const highest = Math.max(0, ...A.unlocked.map((id) => tOf.get(id) ?? 0));
    A.floor = Math.max(Number(A.floor) || 0, highest);
    save.meta = save.meta && typeof save.meta === 'object' ? save.meta : {};
    if (!save.meta.update2At) save.meta.update2At = Date.now();
    if (!save.meta.update2Gift) {
      const chestDef = content?.rewards?.chestsById?.[UPDATE_2_0_GIFT.chestId];
      if (!content?.rewards?.chests?.length || chestDef) {
        save.chests = Array.isArray(save.chests) ? save.chests : [];
        if (save.chests.length < MAX_CHESTS) {   // (3.0: 4 huecos; si no cabe, al buzón: entra al abrir uno)
          const t = Date.now();
          save.chests.push({ uid: `ch_u2_${t.toString(36)}`, chestId: UPDATE_2_0_GIFT.chestId, source: UPDATE_2_0_GIFT.source, obtainedAt: t, state: 'ready', unlockSeconds: 0, unlockEndsAt: null, cutSec: 0, expressDone: false, gift: 'update_2_0' });
        } else {
          save.pendingChests = [...(Array.isArray(save.pendingChests) ? save.pendingChests : []), { chestId: UPDATE_2_0_GIFT.chestId, source: UPDATE_2_0_GIFT.source, instant: true }];
        }
        save.wallet = save.wallet && typeof save.wallet === 'object' ? save.wallet : { gold: 0, gems: 0 };
        save.wallet.gems = (Number(save.wallet.gems) || 0) + UPDATE_2_0_GIFT.gems;
        save.meta.update2Gift = true;
      }
    }
    {
      const unlockTrophies = Number(content?.competitive?.mode?.unlock?.trophies) || undefined;
      save.competitive = migrateCompetitive(save, unlockTrophies ? { unlockTrophies } : {});   // idempotente: conserva el progreso
    }
    save.schemaVersion = 7;
    return save;
  },
  // 7 → 8: Actualización 3.0 — cofres con relojes simultáneos y 4 huecos. Idempotente; NUNCA se borra un cofre:
  //  - cada cofre 'locked' (esperaba a «Empezar a abrir») pasa a 'unlocking' con unlockEndsAt = ahora + lo que le quedaba
  //    (duración − recortes del Reto exprés); si no le quedaba nada, 'ready';
  //  - los que ya se abrían o estaban listos, igual que estaban;
  //  - una partida con más de 4 cofres (antes cabían 8) los conserva TODOS; simplemente no entra ninguno nuevo hasta que
  //    queden menos de 4 (chests.isFull / deliverPending).
  7: (save) => {
    const t = clockNow().getTime();
    save.chests = (Array.isArray(save.chests) ? save.chests : []).map((c) => (c && typeof c === 'object' ? startLockedEntry(c, t) : c));
    save.schemaVersion = 8;
    return save;
  },
  // 8 → 9: Actualización 3.0 «Touchdown Royale» (design/update_3_0/TOUCHDOWN_SPEC.md §7.1). Idempotente y solo AÑADE:
  //  - save.touchdown = migrateTouchdown(save) → progresión SEPARADA del modo Touchdown (trofeos Touchdown 0, Estadio Real,
  //    estadísticas, camino, misiones y Pizarra). Si ya existía (p. ej. partida importada), se normaliza sin perder nada;
  //  - los campos del clásico (trofeos, arenas, stats, misiones, Competitivo, cofres, cosméticos…) ni se leen ni se escriben.
  8: (save, content) => {
    save.touchdown = migrateTouchdown(save, content);
    save.schemaVersion = 9;
    return save;
  },
  // 9 → 10: multiplicaciones antes y después de cada partido de Touchdown (Calentamiento del entrenador y Ronda de premio).
  // Idempotente y solo AÑADE a save.touchdown: mathCorrect = 0 (contador «Multiplicaciones acertadas») y prizeRound = null.
  // Trofeos, estadísticas, camino, misiones y todo lo del clásico se conservan tal cual.
  9: (save, content) => {
    save.touchdown = migrateTouchdown(save, content);
    save.schemaVersion = 10;
    return save;
  },
  // 10 → 11: Online (design/online/ARCHITECTURE.md §11.3) — partidas en directo contra compañeros de clase. Idempotente y
  // solo AÑADE save.online = { nick, classCode, stats: { classic, touchdown } (victorias / derrotas / empates), history (20),
  // pending }. El apodo y el código de clase solo se guardan en este dispositivo. Nada del clásico ni de Touchdown cambia.
  10: (save) => {
    save.online = normalizeOnline(save.online);
    save.schemaVersion = 11;
    return save;
  },
  // 11 → 12: Clanes (design/clans/ARCHITECTURE.md §12). Idempotente y solo AÑADE save.clan = { clanId, rol en caché,
  // lastRequestAt, contadores de donaciones, ids ya recibidos (claimed) y ya donados (donated), donación pendiente... }.
  // Si ya existía (partida importada) se normaliza sin perder nada. Cartas, oro, trofeos y todo lo demás, intactos.
  11: (save) => {
    save.clan = normalizeClan(save.clan);
    save.schemaVersion = 12;
    return save;
  },
  // 12 → 13: partidas Amistosas online (sin trofeos). Idempotente y solo AÑADE save.online.friendly = { classic, touchdown }
  // (victorias / derrotas / empates de las amistosas). Las estadísticas con trofeos, el historial y todo lo demás, intactos.
  12: (save) => {
    save.online = normalizeOnline(save.online);
    save.schemaVersion = 13;
    return save;
  },
  // 13 → 14: Caminos Online (design/online_road/SPEC.md). Idempotente y solo AÑADE save.online.roads = { classic: { trophies,
  // best, claimed }, touchdown: {...}, season, updatedAt }: copas Online Clásico y Touchdown, que empiezan en 0 para todos.
  // Los trofeos clásicos y Touchdown que ya se tenían (también los ganados online antes) se quedan como estaban.
  13: (save) => {
    save.online = normalizeOnline(save.online);
    save.schemaVersion = 14;
    return save;
  },
  // 14 → 15: Guerras de clanes (design/clan_wars). Idempotente y solo AÑADE save.clanWar = { decks: 4 mazos de guerra vacíos,
  // pending, day, claimed, seenResult, stats }. Los mazos normales, el clan, las cartas y todo lo demás, intactos.
  14: (save) => {
    save.clanWar = normalizeClanWar(save.clanWar);
    save.schemaVersion = 15;
    return save;
  },
  // 15 → 16: Eventos 2.0 (design/events_2). Idempotente y solo AÑADE a save.events: byId (fichas, pasos reclamados y compras
  // de cada evento), editions, challengesDone, notices y teacher (interruptores del profe). `seen` se conserva. Las misiones
  // del evento en curso, sus compras, los cosméticos y todo lo demás, intactos (el regalo de bienvenida y las fichas de las
  // misiones ya reclamadas las da ctx.events al arrancar).
  15: (save) => {
    save.events = normalizeEventsState(save.events);
    save.schemaVersion = 16;
    return save;
  },
  // 16 → 17: Ligas de guerra (design/war_leagues). Idempotente y solo AÑADE save.clanWar.leagueSeen = {} (última liga de cada
  // clan ya vista en este dispositivo, para celebrar la subida una sola vez). Los puntos de liga están en el servidor (no en la
  // partida). Mazos de guerra, cofres recogidos y todo lo demás, intactos.
  16: (save) => {
    save.clanWar = normalizeClanWar(save.clanWar);
    save.schemaVersion = 17;
    return save;
  },
  // 17 → 18: Cuentas (design/accounts). Idempotente y solo AÑADE save.account = { nick: null, since: null } (apodo de la
  // cuenta con la que se guardó por última vez; informativo). El progreso, el apodo y la clase de Online, intactos. La cuenta
  // activa, las revisiones de la nube y las copias de seguridad viven FUERA de la partida (son del dispositivo).
  17: (save) => {
    save.account = normalizeAccountState(save.account);
    save.schemaVersion = 18;
    return save;
  },
  // 18 → 19: Ajustes de matemáticas por clase (design/math_class/SPEC.md §5.3). Idempotente y solo AÑADE
  // save.math.classMath = null (caché de los ajustes de la clase) y save.math.classSeen = null (operaciones ya avisadas).
  // Facts, estadísticas, operationOverrides y todo lo demás, intactos.
  18: (save) => {
    if (save.math && typeof save.math === 'object') {
      if (save.math.classMath === undefined) save.math.classMath = null;
      if (save.math.classSeen === undefined) save.math.classSeen = null;
    }
    save.schemaVersion = 19;
    return save;
  },
};
export function migrate(save, content = null) {
  let s = save;
  while ((s.schemaVersion ?? 1) < CURRENT_SCHEMA) {
    const fn = migrations[s.schemaVersion ?? 1];
    if (!fn) throw new Error(`Sin migración para schemaVersion ${s.schemaVersion}`);
    s = fn(s, content);
  }
  return s;
}
