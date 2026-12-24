// Progresión: XP → niveles con sus premios, trofeos → ligas, y desbloqueos automáticos de
// cosméticos (por nivel, liga o logro) y planetas (delegado en services/packs.js).
//
// Camino de niveles (docs/NIVELES.md §4.6): cada nivel se paga con la tabla de shared/levels.js, y `users.levels_paid`
// dice hasta qué nivel está pagada la cuenta. Se lee y se escribe en la MISMA transacción que el pago: por eso repetir
// (dos pestañas, un reinicio a medias, una copia restaurada) no paga dos veces ni se deja nada sin pagar.
import { LEAGUES, MAX_LEVEL, leagueFor, levelFromXp } from '../../shared/constants.js';
import { CATALOG } from '../../shared/catalog.js';
import { legacyLevelFromXp, levelCatchUp, levelReward } from '../../shared/levels.js';
import { parseJson } from '../db/index.js';
import { errors } from '../lib/errors.js';
import { toIso } from '../lib/dates.js';
import { emptyRewards, mergeRewards } from './rewards.js';

const leagueIndex = (leagueId) => LEAGUES.findIndex((l) => l.id === leagueId);

/** Lo que paga un nivel, tal como viaja en `levelUps[].rewards` y en la novedad del Camino. */
const paidView = ({ coins, gems, powerups, chests, items, packs }) => ({ coins, gems, powerups, chests, items, packs });
const sameItem = (a, b) => a.kind === b.kind && a.id === b.id;

/**
 * Separa lo que ha dado rewards.grant en lo PROPIO del lote del nivel (lo que dice la tabla y el jugador no tenía ya)
 * y lo demás (lo que hayan dado los oyentes: el logro por conseguir un planeta, con sus monedas...).
 * @returns {{ own: ReturnType<typeof paidView>, rest: import('./rewards.js').Rewards }}
 */
function splitGranted(bundle, granted) {
  const own = {
    coins: bundle.coins ?? 0,
    gems: bundle.gems ?? 0,
    powerups: Object.fromEntries(Object.entries(bundle.powerups ?? {}).filter(([, qty]) => qty > 0)),
    chests: [...(bundle.chests ?? [])],
    items: (bundle.items ?? []).filter((item) => granted.items.some((other) => sameItem(other, item))).map((item) => ({ kind: item.kind, id: item.id })),
    packs: (bundle.packs ?? []).filter((id) => granted.packs.includes(id)),
  };
  const chests = [...granted.chests];
  for (const type of own.chests) chests.splice(chests.indexOf(type), 1);
  const rest = mergeRewards({
    coins: granted.coins - own.coins,
    gems: granted.gems - own.gems,
    powerups: Object.fromEntries(Object.entries(granted.powerups).map(([id, qty]) => [id, qty - (own.powerups[id] ?? 0)]).filter(([, qty]) => qty > 0)),
    chests,
    items: granted.items.filter((item) => !own.items.some((other) => sameItem(other, item))),
    packs: granted.packs.filter((id) => !own.packs.includes(id)),
    achievements: granted.achievements,
    missions: granted.missions,
  });
  return { own, rest };
}

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx
 */
export default function createProgressionService(ctx) {
  const { db } = ctx;
  const sql = {
    getXp: db.prepare('SELECT xp, levels_paid AS levelsPaid FROM users WHERE id = ?'),
    // Solo cambia si nadie lo ha cambiado desde que se leyó: quien llegue segundo no paga otra vez.
    setLevelsPaid: db.prepare('UPDATE users SET levels_paid = @to WHERE id = @userId AND levels_paid = @from'),
    getLevelNews: db.prepare('SELECT level_news AS news FROM users WHERE id = ?'),
    setLevelNews: db.prepare('UPDATE users SET level_news = ? WHERE id = ?'),
    addXp: db.prepare('UPDATE users SET xp = xp + ?, updated_at = ? WHERE id = ?'),
    getTrophies: db.prepare('SELECT trophies, best_trophies AS best FROM users WHERE id = ?'),
    setTrophies: db.prepare('UPDATE users SET trophies = ?, best_trophies = MAX(best_trophies, ?), updated_at = ? WHERE id = ?'),
    totalStars: db.prepare('SELECT COALESCE(SUM(stars), 0) AS n FROM adventure_progress WHERE user_id = ?'),
    achievements: db.prepare('SELECT achievement_id AS id FROM achievements_state WHERE user_id = ? AND unlocked_at IS NOT NULL'),
    hasAchievement: db.prepare('SELECT 1 FROM achievements_state WHERE user_id = ? AND achievement_id = ? AND unlocked_at IS NOT NULL'),
  };

  /** Premio de un nivel concreto como lote (sin aplicar): el de la tabla, con el planeta de ese nivel si está encendido. */
  const levelBundle = (level) => levelReward(level, { packs: ctx.services.control.activePacks() });

  // Jugadores a los que se les está pagando ahora mismo, con el nivel por el que va el pago. Mientras dura:
  //   - no se empieza otro pago para el mismo jugador (los oyentes de 'level_up' y 'pack_owned' llaman a checkUnlocks);
  //   - los desbloqueos automáticos por nivel no se adelantan a los niveles que aún no se han pagado: así cada
  //     cosmético y cada planeta sale en SU nivel y no suelto.
  // Todo es síncrono y va dentro de una transacción: nunca queda nada aquí entre una petición y otra.
  const paying = new Map();

  /** Nivel que vale para los desbloqueos automáticos: el del jugador, o el que se le está pagando en este momento. */
  const unlockLevel = (userId, level) => Math.min(level, paying.get(userId) ?? level);

  /** Marca la cuenta como pagada hasta `to`. Si otro la ha movido entretanto, lanza (y se deshace todo el pago). */
  function markPaid(userId, from, to) {
    if (sql.setLevelsPaid.run({ userId, from, to }).changes !== 1) throw new Error(`niveles: la cuenta ${userId} ha cambiado mientras se pagaba`);
  }

  /**
   * Paga los niveles de `first` a `last`, de uno en uno. `bundleFor(n)` da el lote; `isNew(n)` dice si el nivel es
   * nuevo para el jugador (se emite 'level_up': logros y misiones) o si ya lo tenía y solo cobra la diferencia.
   * @returns {Array<{ level: number, rewards: object, extra: import('./rewards.js').Rewards }>} `extra`: lo de los oyentes
   */
  function payLevels(userId, first, last, bundleFor, isNew = () => true) {
    const { rewards, events } = ctx.services;
    const paid = [];
    paying.set(userId, first);
    try {
      for (let level = first; level <= last; level++) {
        paying.set(userId, level);
        const fresh = isNew(level);
        const bundle = bundleFor(level);
        const { own, rest } = splitGranted(bundle, rewards.grant(userId, bundle, { reason: fresh ? `level_${level}` : `level_${level}:camino` }));
        // `extra`: lo demás que haya dado el pago (logros por conseguir un planeta...) y lo de los oyentes de 'level_up'.
        paid.push({ level, rewards: own, extra: mergeRewards(rest, fresh ? events.emit('level_up', userId, { level }) : null) });
      }
    } finally {
      paying.delete(userId);
    }
    return paid;
  }

  /**
   * Paga, desde `paidTo`, todos los niveles que el jugador tiene sin pagar, y lo apunta en `levels_paid` ANTES de
   * pagar cada tanda: todo va en la misma transacción, y lo que se dispare por el camino (logros, desbloqueos) ya ve
   * la cuenta al día y no intenta pagarla otra vez. Se repite mientras el nivel siga por delante (si un oyente diera XP).
   */
  function payPending(userId, paidTo, bundleFor, isNew) {
    const paid = [];
    for (;;) {
      const target = levelFromXp(sql.getXp.get(userId).xp).level;
      if (target <= paidTo) return paid;
      markPaid(userId, paidTo, target);
      paid.push(...payLevels(userId, paidTo + 1, target, bundleFor, isNew));
      paidTo = target;
    }
  }

  /**
   * Pone al día una cuenta con el Camino de niveles (docs/NIVELES.md §2.4 y §4.6). Hace falta cuando
   * `levels_paid` es 0 (cuenta de antes del Camino) o se ha quedado por debajo del nivel (la XP subió sin pasar por
   * aquí: una temporada en la versión anterior del juego). Para cada nivel sin pagar:
   *   - si la curva de antes ya lo daba (n ≤ nivel antiguo), la versión anterior ya lo pagó: solo la diferencia
   *     (levelCatchUp), sin 'level_up';
   *   - si no, es un nivel que regala la curva nueva: el premio entero y 'level_up', como al subirlo jugando.
   * Lo que ya posea no se repite (rewards.grant lo salta). Deja la novedad guardada hasta que el jugador la vea.
   * Una sola transacción: o se paga todo y queda apuntado, o no cambia nada. Repetirla no hace nada.
   * Se llama al entrar (auth/middleware.js, antes de lo del día nuevo), al principio de addXp y de checkUnlocks.
   * @returns {{ fromLevel: number, toLevel: number, rewards: object, at: string }|null} la novedad guardada; null si ya estaba al día
   */
  function settleLevels(userId) {
    if (paying.has(userId)) return null;
    const row = sql.getXp.get(userId);
    if (!row) return null;
    const level = levelFromXp(row.xp).level;
    if (row.levelsPaid !== 0 && row.levelsPaid >= level) return null;   // lo normal: una lectura por clave y nada más
    return ctx.tx(() => {
      const { xp, levelsPaid } = sql.getXp.get(userId);                 // dentro de la transacción manda lo que hay ahora
      const now = levelFromXp(xp).level;
      if (levelsPaid !== 0 && levelsPaid >= now) return null;
      const before = legacyLevelFromXp(xp).level;
      const packs = ctx.services.control.activePacks();
      const first = levelsPaid === 0;
      if (first) markPaid(userId, 0, 1);
      const paid = payPending(userId, Math.max(levelsPaid, 1), (n) => (n <= before ? levelCatchUp(n) : levelReward(n, { packs })), (n) => n > before);
      const received = paidView(mergeRewards(...paid.map((entry) => entry.rewards)));
      // La primera vez se cuenta siempre, aunque no haya recibido nada; después (vuelta de la versión anterior), solo si hay algo.
      const empty = !received.coins && !received.gems && !Object.keys(received.powerups).length && !received.chests.length && !received.items.length && !received.packs.length;
      if (!first && empty) return null;
      // Si aún no había visto la anterior, se juntan: el nivel del que venía es el de la primera.
      const pending = readNews(sql.getLevelNews.get(userId)?.news);
      const news = {
        fromLevel: pending?.fromLevel ?? (first ? before : levelsPaid),
        toLevel: levelFromXp(sql.getXp.get(userId).xp).level,
        rewards: pending ? paidView(mergeRewards(pending.rewards, received)) : received,
        at: toIso(ctx.now()),
      };
      sql.setLevelNews.run(JSON.stringify(news), userId);
      return news;
    });
  }

  /** La novedad guardada, solo si tiene la forma que espera el cliente (si no, como si no hubiera). */
  function readNews(text) {
    const news = parseJson(text, null);
    if (!news || !Number.isInteger(news.fromLevel) || !Number.isInteger(news.toLevel) || !news.rewards || typeof news.rewards !== 'object') return null;
    return { fromLevel: news.fromLevel, toLevel: news.toLevel, rewards: paidView(mergeRewards(news.rewards)), at: typeof news.at === 'string' ? news.at : null };
  }

  /** Novedad del Camino pendiente de enseñar (GET /api/me → notices.levelNews), o null. */
  const levelNews = (userId) => readNews(sql.getLevelNews.get(userId)?.news);

  /** El jugador ya ha visto la novedad: se borra. Repetirlo no falla. */
  function markLevelNewsSeen(userId) {
    sql.setLevelNews.run(null, userId);
    return { ok: true };
  }

  /**
   * Suma XP y aplica las subidas de nivel que toquen: el premio de cada nivel es el de la tabla del Camino
   * (shared/levels.js → levelReward) más el planeta de ese nivel. Emite 'level_up' por cada nivel.
   * Antes de sumar pone al día la cuenta si hace falta (settleLevels): lo de antes no se mezcla con lo de ahora.
   * Normalmente no se llama directamente: usa rewards.grant(userId, { xp }).
   * @param {number} userId
   * @param {number} amount entero ≥ 0
   * @returns {import('./rewards.js').Rewards} rewards con xp, levelUps y lo que devuelvan los oyentes
   */
  function addXp(userId, amount) {
    if (!Number.isInteger(amount) || amount < 0) throw new TypeError(`XP no válida: ${amount}`);
    return ctx.tx(() => {
      if (!sql.getXp.get(userId)) throw errors.notFound('No encontramos a ese jugador.');
      let out = { ...emptyRewards(), xp: amount };
      if (amount === 0) return out;
      settleLevels(userId);
      const row = sql.getXp.get(userId);
      sql.addXp.run(amount, ctx.now(), userId);
      // Dentro de otro pago (un oyente que da XP) los niveles los termina de pagar quien ya está en ello (payPending).
      if (paying.has(userId)) return out;
      const packs = ctx.services.control.activePacks();
      for (const { level, rewards, extra } of payPending(userId, row.levelsPaid, (n) => levelReward(n, { packs }))) {
        out.levelUps.push({ level, rewards });
        out = mergeRewards(out, extra);
      }
      return out;
    });
  }

  /** Estrellas de Aventura totales del usuario. */
  const totalStars = (userId) => sql.totalStars.get(userId).n;

  /** ids de logros conseguidos (achievements_state.unlocked_at no nulo). @returns {Set<string>} */
  const achievementIds = (userId) => new Set(sql.achievements.all(userId).map((r) => r.id));

  /** ¿Ha conseguido el logro? */
  const hasAchievement = (userId, achievementId) => Boolean(sql.hasAchievement.get(userId, achievementId));

  /** Cosméticos con desbloqueo automático (nivel, liga, logro) que el usuario merece y aún no tiene. */
  function pendingItemUnlocks(user) {
    const { inventory } = ctx.services;
    const level = unlockLevel(user.id, levelFromXp(user.xp).level);
    const bestLeague = leagueIndex(leagueFor(user.bestTrophies).id);
    const achieved = achievementIds(user.id);
    const earned = (obtain) =>
      (obtain.type === 'level' && level >= obtain.value)
      || (obtain.type === 'league' && leagueIndex(obtain.value) >= 0 && bestLeague >= leagueIndex(obtain.value))
      || (obtain.type === 'achievement' && achieved.has(obtain.value));
    const pending = [];
    for (const [kind, entries] of Object.entries(CATALOG)) {
      for (const item of entries) {
        if (earned(item.obtain) && !inventory.ownsItem(user.id, kind, item.id)) pending.push({ kind, id: item.id });
      }
    }
    return pending;
  }

  /**
   * Revisa TODOS los desbloqueos automáticos y concede lo que falte: cosméticos por nivel/liga/logro
   * y planetas por nivel/estrellas/racha/logro. Es idempotente y barata.
   * Antes pone al día la cuenta con el Camino de niveles (settleLevels): si no, daría por su cuenta los cosméticos
   * de nivel nuevos y el resumen de la novedad saldría sin ellos.
   * Llamadla tras conseguir un logro; el resto de casos (nivel, estrellas, racha, trofeos) ya se
   * cubren solos mediante oyentes de eventos.
   * @returns {import('./rewards.js').Rewards} lo recién concedido (items, packs y recompensas de oyentes)
   */
  function checkUnlocks(userId) {
    const { users, rewards, packs } = ctx.services;
    return ctx.tx(() => {
      settleLevels(userId);
      const user = users.getById(userId);
      if (!user) return emptyRewards();
      const items = pendingItemUnlocks(user);
      const fromItems = items.length ? rewards.grant(userId, { items }, { reason: 'unlock' }) : emptyRewards();
      return mergeRewards(fromItems, packs.checkAutoUnlocks(userId));
    });
  }

  /**
   * Suma (o resta) trofeos sin bajar de 0, actualiza el máximo histórico y emite 'trophies'.
   * @param {number} userId
   * @param {number} delta entero (puede ser negativo)
   * @returns {{ trophies: number, delta: number, league: object, leagueChanged: boolean, rewards: import('./rewards.js').Rewards }}
   *          delta = cambio realmente aplicado
   */
  function addTrophies(userId, delta) {
    if (!Number.isInteger(delta)) throw new TypeError(`trofeos no válidos: ${delta}`);
    return ctx.tx(() => {
      const row = sql.getTrophies.get(userId);
      if (!row) throw errors.notFound('No encontramos a ese jugador.');
      const trophies = Math.max(0, row.trophies + delta);
      sql.setTrophies.run(trophies, trophies, ctx.now(), userId);
      const league = leagueFor(trophies);
      const rewards = ctx.services.events.emit('trophies', userId, { trophies, leagueId: league.id });
      return { trophies, delta: trophies - row.trophies, league, leagueChanged: league.id !== leagueFor(row.trophies).id, rewards };
    });
  }

  // Desbloqueos automáticos que dependen de eventos de otras áreas.
  const { events } = ctx.services;
  events.on('adventure_level', (userId, data) => (data.newStars > 0 || data.firstClear ? checkUnlocks(userId) : undefined), { name: 'base:unlocks-stars' });
  events.on('login_day', (userId) => checkUnlocks(userId), { name: 'base:unlocks-streak' });
  events.on('trophies', (userId) => checkUnlocks(userId), { name: 'base:unlocks-league' });
  // El profe ha vuelto a encender hoy un planeta que se consigue jugando: quien ya cumplía lo recibe al acabar una partida.
  events.on('game_end', (userId) => (ctx.services.control.unlocksPending() ? checkUnlocks(userId) : undefined), { name: 'base:unlocks-control' });

  // Aviso de GET /api/me: la novedad del Camino que le queda por ver (null = nada que contar).
  ctx.registry.addMeNotice('levelNews', (user) => levelNews(user.id));

  return {
    addXp,
    settleLevels,
    levelNews,
    markLevelNewsSeen,
    unlockLevel,
    checkUnlocks,
    addTrophies,
    totalStars,
    achievementIds,
    hasAchievement,
    /** { level, xpInLevel, xpToNext } a partir de la XP total (shared/constants levelFromXp). */
    levelInfo: (xp) => levelFromXp(xp),
    levelBundle,
    MAX_LEVEL,
  };
}
