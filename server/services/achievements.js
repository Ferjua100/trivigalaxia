// Logros: miden el estado del jugador cuando ocurre algo relevante, y al alcanzar un nivel
// (bronce/plata/oro) entregan su premio en el momento y disparan los desbloqueos que dependen de
// ellos (services/progression.checkUnlocks). Definiciones en data/achievements.js.
//
// Tabla achievements_state: solo hay fila cuando se ha conseguido al menos un nivel.
//   tier         nivel conseguido (el premio de cada nivel se entrega al alcanzarlo)
//   claimed_tier último nivel que el jugador ya ha VISTO en la pantalla de logros (para el globo «nuevo»)
//   unlocked_at  cuándo se consiguió el primer nivel (lo lee progression para los desbloqueos)
import { ADVENTURE, levelFromXp } from '../../shared/constants.js';
import { CATALOG } from '../../shared/catalog.js';
import { TABLAS, avancePremio } from '../../shared/birds/premios.js';
import { toIso } from '../lib/dates.js';
import { ACHIEVEMENTS, ACHIEVEMENT_CATEGORIES, ACHIEVEMENTS_BY_ID, FAST_ANSWER_MS, tierName } from '../data/achievements.js';
import { GAME_EVENTS } from './events.js';
import { emptyRewards, mergeRewards } from './rewards.js';

const PLANET_STARS = ADVENTURE.levelsPerPlanet * 3;
const HARD_DIFFICULTY = 3; // «difícil» o más (Experto también cuenta)
const LADDER_CLEAN_STEPS = 10; // logro «Por mis propios medios»: peldaños de la Escalera estelar sin gastar comodines

const SKILL_RIGHT = 5; // logro «De todo un poco»: aciertos para que un tipo de operación cuente

const BIRDS_ITEMS = Object.entries(CATALOG).flatMap(([kind, entries]) => entries.filter((item) => item.obtain.type === 'birds').map(({ id, obtain }) => ({ kind, id, camino: obtain.camino })));
/** Quien no ha jugado a Multiplica Birds (la forma es la de services/birds.js → hechos). */
const SIN_BIRDS = Object.freeze({ niveles: 0, estrellas: 0, mundos: [], jefes: [], perfectos: 0, medallas: 0, retos: {}, legendarios: [], guaridas: [], adornos: 0, pajaros: [], dichos: {}, porNivel: {} });

/** Entrada de `rewards.achievements` al conseguir el nivel `tier` de un logro. */
function unlockedView(def, tier) {
  return { id: def.id, name: def.name, icon: def.icon, tier, tierName: tierName(def, tier), description: def.desc(def.tiers[tier - 1].target), reward: def.tiers[tier - 1].reward };
}

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any, registry: any }} ctx
 */
export default function createAchievementsService(ctx) {
  const { db } = ctx;
  const { events, activity } = ctx.services;
  const sql = {
    rows: db.prepare('SELECT achievement_id AS id, tier, claimed_tier AS seenTier, unlocked_at AS unlockedAt FROM achievements_state WHERE user_id = ?'),
    upsert: db.prepare(`INSERT INTO achievements_state (user_id, achievement_id, progress, tier, claimed_tier, unlocked_at, updated_at)
      VALUES (@userId, @id, @progress, @tier, 0, @now, @now)
      ON CONFLICT (user_id, achievement_id) DO UPDATE SET progress = excluded.progress, tier = excluded.tier,
        unlocked_at = COALESCE(unlocked_at, excluded.unlocked_at), updated_at = excluded.updated_at`),
    markSeen: db.prepare('UPDATE achievements_state SET claimed_tier = tier, updated_at = ? WHERE user_id = ? AND achievement_id = ? AND claimed_tier < tier'),
    adventure: db.prepare(`SELECT COALESCE(SUM(stars), 0) AS stars, COALESCE(SUM(stars >= 1), 0) AS levelsCleared,
      COALESCE(SUM(stars = 3), 0) AS perfectLevels, COALESCE(SUM(level = ? AND stars >= 1), 0) AS bosses
      FROM adventure_progress WHERE user_id = ?`),
    perfectPlanets: db.prepare('SELECT COUNT(*) AS n FROM (SELECT pack_id FROM adventure_progress WHERE user_id = ? GROUP BY pack_id HAVING SUM(stars) >= ?)'),
    itemCount: db.prepare('SELECT COUNT(*) AS n FROM owned_items WHERE user_id = ?'),
    calcFacts: db.prepare('SELECT COUNT(*) AS n FROM calc_facts WHERE user_id = ? AND correct > 0'),
    dailies: db.prepare("SELECT COUNT(*) AS n FROM crossword_plays WHERE user_id = ? AND play BETWEEN 'd-0' AND 'd-9~' AND on_time = 1"),
    calcSkills: db.prepare(`SELECT COUNT(*) AS n FROM (SELECT skill FROM calc_stats WHERE user_id = ? GROUP BY skill HAVING SUM(correct) >= ${SKILL_RIGHT})`),
    friendCount: db.prepare("SELECT COUNT(*) AS n FROM friends WHERE status = 'accepted' AND (user_a = ? OR user_b = ?)"),
  };

  /** ¿Están encendidos los juegos con los que se consigue? */
  const isOpen = ({ modes = [], orModes }) => { const on = (mode) => ctx.services.control.isModeOn(mode); return modes.every(on) || Boolean(orModes?.every(on)); };
  /** Los de Clásicos se guardan, pero no se enseñan mientras no se puedan conseguir: con todos apagados o, los de un solo juego, con el suyo (docs/CLASICOS.md §2.4). Con `keep`, los ya ganados (`row`) sí (docs/DIBUJA.md §12). */
  const isHidden = (def, row = null) => !(def.keep && row !== null && row.unlockedAt !== null) && !isOpen(def);
  /** Una sorpresa que aún no toca enseñar. */
  const isSecret = (def, row, metrics) => Boolean(def.secret) && !row && def.secret(metrics);
  /** Las filas de los que se pueden enseñar. */
  const shownRows = (userId) => sql.rows.all(userId).filter((row) => ACHIEVEMENTS_BY_ID.has(row.id) && !isHidden(ACHIEVEMENTS_BY_ID.get(row.id), row));

  /** evento o aviso interno → logros que pueden avanzar con él */
  const byTrigger = new Map();
  for (const def of ACHIEVEMENTS) {
    for (const trigger of def.events) {
      if (!byTrigger.has(trigger)) byTrigger.set(trigger, []);
      byTrigger.get(trigger).push(def);
    }
  }

  /** Lo que desbloquea cada logro (cosméticos del catálogo y planetas), para enseñarlo en la lista. */
  function unlocksOf(achievementId) {
    const unlocks = [];
    for (const [kind, entries] of Object.entries(CATALOG)) {
      for (const item of entries) {
        if (item.obtain.type === 'achievement' && item.obtain.value === achievementId) unlocks.push({ kind, id: item.id, name: item.name });
      }
    }
    for (const pack of ctx.services.control.activePacks()) {
      if (pack.unlock.type === 'achievement' && pack.unlock.value === achievementId) unlocks.push({ kind: 'pack', id: pack.id, name: pack.name });
    }
    return unlocks;
  }

  /** Lecturas perezosas del estado del jugador: cada consulta se hace como mucho una vez por evaluación. */
  function metricsFor(userId) {
    const cache = new Map();
    const lazy = (key, load) => {
      if (!cache.has(key)) cache.set(key, load());
      return cache.get(key);
    };
    const { users, packs } = ctx.services;
    return {
      counter: (key) => lazy('counters', () => activity.getCounters(userId))[key] ?? 0,
      get user() { return lazy('user', () => users.getById(userId)); },
      get level() { return levelFromXp(this.user.xp).level; },
      get adventure() { return lazy('adventure', () => sql.adventure.get(ADVENTURE.levelsPerPlanet, userId)); },
      get perfectPlanets() { return lazy('perfectPlanets', () => sql.perfectPlanets.get(userId, PLANET_STARS).n); },
      get ownedPacks() { return lazy('ownedPacks', () => packs.ownedIds(userId).length); },
      get extraPacks() { return Math.max(0, this.ownedPacks - packs.freeIds().length); },
      get items() { return lazy('items', () => sql.itemCount.get(userId).n); },
      get calcFacts() { return lazy('calcFacts', () => sql.calcFacts.get(userId).n); },
      get dailies() { return lazy('dailies', () => sql.dailies.get(userId).n); },
      get calcSkills() { return lazy('calcSkills', () => sql.calcSkills.get(userId).n); },
      get birds() { return lazy('birds', () => ctx.services.birds?.hechos(userId) ?? SIN_BIRDS); },
      get friends() { return lazy('friends', () => sql.friendCount.get(userId, userId).n); },
    };
  }

  const valueOf = (def, metrics) => Math.max(0, Math.floor(Number(def.metric(metrics)) || 0));
  const tiersReached = (def, value) => def.tiers.filter((t) => value >= t.target).length;

  /**
   * Comprueba los logros dados y entrega los niveles recién alcanzados (premio + desbloqueos).
   * @returns {import('./rewards.js').Rewards} lo otorgado: achievements, monedas, gemas, cosméticos y planetas
   */
  function evaluate(userId, defs) {
    if (!defs.length) return emptyRewards();
    const { rewards, progression } = ctx.services;
    return ctx.tx(() => {
      const state = new Map(sql.rows.all(userId).map((row) => [row.id, row]));
      const pending = defs.filter((def) => (state.get(def.id)?.tier ?? 0) < def.tiers.length);
      if (!pending.length) return emptyRewards();
      const metrics = metricsFor(userId);
      if (!metrics.user) return emptyRewards();
      const unlocked = [];
      const bundle = { coins: 0, gems: 0 };
      let helps = null;      // de los logros de crucigramas
      for (const def of pending) {
        const have = state.get(def.id)?.tier ?? 0;
        const value = valueOf(def, metrics);
        const reached = tiersReached(def, value);
        if (reached <= have) continue;
        sql.upsert.run({ userId, id: def.id, progress: value, tier: reached, now: ctx.now() });
        for (let tier = have + 1; tier <= reached; tier++) {
          bundle.coins += def.tiers[tier - 1].reward.coins ?? 0;
          bundle.gems += def.tiers[tier - 1].reward.gems ?? 0;
          const lot = def.tiers[tier - 1].reward.helps;
          const given = lot && ctx.services.crosswordHelps?.grant(userId, 'achievement', `${def.id}:${tier}`, lot);
          if (given) helps = mergeRewards(helps && { helps }, { helps: given }).helps;
          unlocked.push(unlockedView(def, tier));
        }
      }
      if (!unlocked.length) return emptyRewards();
      const granted = rewards.grant(userId, bundle, { reason: 'achievement' });
      // Planetas y cosméticos que dependen de un logro (y, en cadena, los logros que eso provoque).
      return mergeRewards({ achievements: unlocked }, helps && { helps }, granted, progression.checkUnlocks(userId));
    });
  }

  // Contadores propios que el resto del servidor no lleva; se actualizan ANTES de medir.
  const counterUpdates = {
    answer(userId, data) {
      if (!data.correct) return;
      if (data.ms <= FAST_ANSWER_MS) activity.incrCounter(userId, 'ach:fast');
      if (data.difficulty >= HARD_DIFFICULTY) activity.incrCounter(userId, 'ach:hard');
    },
    survival_end: (userId, data) => activity.maxCounter(userId, 'ach:survival_best', Math.max(0, Math.floor(Number(data.correct) || 0))),
    timeattack_end: (userId, data) => activity.maxCounter(userId, 'ach:timeattack_best', Math.max(0, Math.floor(Number(data.correct) || 0))),
    // Escalera estelar: el peldaño más alto, las cimas y haber subido 10 peldaños sin gastar ningún comodín.
    ladder_end(userId, data) {
      activity.maxCounter(userId, 'ach:ladder_best', Math.max(0, Math.floor(Number(data.step) || 0)));
      if (data.top) activity.incrCounter(userId, 'ach:ladder_tops');
      if (data.cleanStep >= LADDER_CLEAN_STEPS) activity.maxCounter(userId, 'ach:ladder_clean', 1);
    },
    daily_done(userId, data) {
      activity.incrCounter(userId, 'ach:daily_done');
      if (data.total > 0 && data.correct >= data.total) activity.incrCounter(userId, 'ach:daily_perfect');
    },
    review_done(userId, data) {
      activity.incrCounter(userId, 'ach:reviews');
      const cleared = data.cleared === true ? 1 : Math.max(0, Math.floor(Number(data.cleared) || 0));
      if (cleared > 0) activity.incrCounter(userId, 'ach:review_cleared', cleared);
    },
    chest_opened: (userId) => activity.incrCounter(userId, 'ach:chests'),
    purchase: (userId) => activity.incrCounter(userId, 'ach:purchases'),
    // Multiplica Birds: lo que piden algunos títulos y no guarda nadie más. Los entrenamientos también enseñan las tablas.
    birds_run(userId, { jefe, bien, tablas }) {
      if (jefe) activity.incrCounter(userId, 'birds:jefes');
      if (bien > 0) activity.incrCounter(userId, 'birds:bien', bien);
      for (const t of TABLAS) if (tablas?.[t] > 0) activity.incrCounter(userId, `birds:tabla:${t}`, tablas[t]);
    },
  };

  /** Cuánto lleva del camino de un avatar, marco o título de Multiplica Birds. @returns {(obtain: object) => { current: number, target: number }} */
  function birdsAwards(userId) {
    const metrics = metricsFor(userId), n = (key) => metrics.counter(`birds:${key}`);
    const cuentas = { jefes: n('jefes'), bien: n('bien'), tablas: Object.fromEntries(TABLAS.map((t) => [t, n(`tabla:${t}`)])) };
    return ({ camino }) => { const { llevo, de } = avancePremio(camino, metrics.birds, cuentas); return { current: llevo, target: de }; };
  }
  /** Da los avatares, marcos y títulos de Multiplica Birds cuyo camino ya está hecho. Repetirlo no da nada. */
  function giveBirdsAwards(userId) {
    const { inventory, rewards } = ctx.services;
    const pending = BIRDS_ITEMS.filter(({ kind, id }) => !inventory.ownsItem(userId, kind, id));
    if (!pending.length) return emptyRewards();
    const progress = birdsAwards(userId);
    const items = pending.filter((item) => { const { current, target } = progress(item); return current >= target; }).map(({ kind, id }) => ({ kind, id }));
    return items.length ? rewards.grant(userId, { items }, { reason: 'birds' }) : emptyRewards();
  }
  const BIRDS_EVENTS = ['birds_run', 'birds_progress'];

  for (const type of GAME_EVENTS) {
    if (!byTrigger.has(type)) continue;
    events.on(type, (userId, data) => {
      counterUpdates[type]?.(userId, data ?? {});
      const given = BIRDS_EVENTS.includes(type) ? giveBirdsAwards(userId) : null;      // antes de medir: cuentan para «Con mucho estilo»
      return mergeRewards(given, evaluate(userId, byTrigger.get(type)));
    }, { name: `achievements:${type}` });
  }

  /**
   * Aviso interno de la economía para lo que no pasa por el bus de eventos ('wheel',
   * 'daily_rewards', 'missions', 'mission_sets'): suma al contador `ach:<trigger>` y comprueba sus logros.
   * @returns {import('./rewards.js').Rewards}
   */
  function track(userId, trigger, by = 1) {
    return ctx.tx(() => {
      activity.incrCounter(userId, `ach:${trigger}`, by);
      return evaluate(userId, byTrigger.get(trigger) ?? []);
    });
  }

  function view(def, row, value) {
    const tier = row?.tier ?? 0;
    const maxTier = def.tiers.length;
    const next = def.tiers[Math.min(tier, maxTier - 1)];
    return {
      id: def.id,
      icon: def.icon,
      name: def.name,
      category: def.category,
      description: def.desc(next.target),
      tier,
      maxTier,
      tierName: tier > 0 ? tierName(def, tier) : null,
      completed: tier >= maxTier,
      progress: Math.min(value, next.target),
      target: next.target,
      unlockedAt: toIso(row?.unlockedAt ?? null),
      isNew: Boolean(row) && row.tier > row.seenTier,
      tiers: def.tiers.map((t, i) => ({ tier: i + 1, name: tierName(def, i + 1), target: t.target, reward: t.reward, achieved: i < tier })),
      unlocks: unlocksOf(def.id),
    };
  }

  /**
   * Todos los logros con el progreso del jugador. Antes repasa TODOS (por si alguno se consiguió
   * sin que pasara su evento, p. ej. un logro añadido después): lo que se entregue así aparece como nuevo.
   */
  function list(userId) {
    return ctx.tx(() => {
      if (ctx.services.birds?.hechos(userId).niveles > 0) giveBirdsAwards(userId);
      evaluate(userId, ACHIEVEMENTS);
      const state = new Map(sql.rows.all(userId).map((row) => [row.id, row]));
      const metrics = metricsFor(userId);
      const achievements = ACHIEVEMENTS.filter((def) => !isHidden(def, state.get(def.id)) && !isSecret(def, state.get(def.id), metrics)).map((def) => view(def, state.get(def.id), valueOf(def, metrics)));
      return {
        achievements,
        categories: ACHIEVEMENT_CATEGORIES.filter(({ id }) => achievements.some((a) => a.category === id)),
        summary: {
          total: achievements.length,
          unlocked: achievements.filter((a) => a.tier > 0).length,
          completed: achievements.filter((a) => a.completed).length,
          tiersTotal: achievements.reduce((sum, a) => sum + a.maxTier, 0),
          tiersUnlocked: achievements.reduce((sum, a) => sum + a.tier, 0),
          new: achievements.filter((a) => a.isNew).length,
        },
      };
    });
  }

  /** Marca como vistos todos los logros nuevos. Devuelve cuántos eran. */
  const markSeen = (userId) => ctx.tx(() => shownRows(userId).reduce((n, row) => n + sql.markSeen.run(ctx.now(), userId, row.id).changes, 0));

  /** Nº de logros con un nivel nuevo que el jugador aún no ha visto. */
  const countNew = (userId) => shownRows(userId).filter((row) => row.tier > row.seenTier).length;

  /**
   * Logros destacados para el perfil público: los de nivel más alto y, a igualdad, los más recientes.
   * @returns {Array<{ id: string, name: string, icon: string, tier: number, tierName: string, maxTier: number }>}
   */
  function featured(userId, limit = 6) {
    return shownRows(userId)
      .filter((row) => row.tier > 0)
      .sort((a, b) => b.tier - a.tier || b.unlockedAt - a.unlockedAt || a.id.localeCompare(b.id))
      .slice(0, limit)
      .map((row) => {
        const def = ACHIEVEMENTS_BY_ID.get(row.id);
        return { id: def.id, name: def.name, icon: def.icon, tier: row.tier, tierName: tierName(def, row.tier), maxTier: def.tiers.length };
      });
  }

  /** { unlocked, total } para perfiles y resúmenes. */
  function summary(userId) {
    const rows = new Map(shownRows(userId).map((row) => [row.id, row])), metrics = metricsFor(userId);
    return { unlocked: [...rows.values()].filter((row) => row.unlockedAt !== null).length, total: ACHIEVEMENTS.filter((def) => !isHidden(def, rows.get(def.id)) && !isSecret(def, rows.get(def.id), metrics)).length };
  }

  /** Los logros conseguidos, con su nivel (se enseñen o no): [{ id, tier }]. */
  const tiersOf = (userId) => sql.rows.all(userId).filter((row) => row.tier > 0).map(({ id, tier }) => ({ id, tier }));
  /** Por dónde va en esos logros: Map(id → { value, targets }). */
  function measure(userId, ids) {
    const metrics = metricsFor(userId);
    return new Map(ids.flatMap((id) => { const def = ACHIEVEMENTS_BY_ID.get(id); return def ? [[id, { value: valueOf(def, metrics), targets: def.tiers.map((t) => t.target) }]] : []; }));
  }

  ctx.registry.addMeNotice('achievements', (user) => countNew(user.id));

  return { list, birdsAwards, track, markSeen, countNew, featured, summary, tiersOf, measure, evaluateAll: (userId) => evaluate(userId, ACHIEVEMENTS) };
}
