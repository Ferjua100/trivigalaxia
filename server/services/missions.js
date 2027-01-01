// Misiones diarias y semanales: reparto determinista (usuario + día/semana), progreso con los
// eventos del bus de juego, y recogida del premio. Definiciones en data/missions.js.
// Si el profe apaga algo (services/control.js), las que ya no se pueden terminar se cambian por otras.
import { parseJson } from '../db/index.js';
import { errors } from '../lib/errors.js';
import { addDays, gameDay, isoWeek, msUntilNextGameDay, toIso, weekdayOf } from '../lib/dates.js';
import { CON_TESORO, DAILY_BONUS_CHEST, MISSIONS_BY_ID, MISSION_EVENTS, TABLAS_MISION, applyProgress, gameOf, isPossible, pickMissions, pickReplacement } from '../data/missions.js';
import { NIVELES } from '../../shared/birds/niveles.js';
import { nivelAbierto } from '../../shared/birds/progreso.js';
import { createRng } from '../lib/rng.js';
import { mergeRewards } from './rewards.js';

const DAY_MS = 86_400_000;
const PERIODS = ['daily', 'weekly'];
const CAMPANA = NIVELES.filter((l) => l.clase === 'campana');
const POCAS_TABLAS = 3;            // en un nivel con más, diez de la misma tardan demasiado en salir
const PARTIDA_VIVA = 3_600_000;    // un nivel de Multiplica Birds empezado hace más ya no se está jugando

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any, registry: any }} ctx
 */
export default function createMissionsService(ctx) {
  const { db } = ctx;
  const sql = {
    rows: db.prepare(`SELECT period, period_key AS periodKey, mission_id AS id, slot, progress, target, completed_at AS completedAt, claimed_at AS claimedAt, data
      FROM missions_state WHERE user_id = ? AND ((period = 'daily' AND period_key = ?) OR (period = 'weekly' AND period_key = ?)) ORDER BY period, slot`),
    insert: db.prepare(`INSERT INTO missions_state (user_id, period, period_key, mission_id, slot, progress, target) VALUES (?, ?, ?, ?, ?, 0, ?)
      ON CONFLICT DO NOTHING`),
    progress: db.prepare('UPDATE missions_state SET progress = ?, completed_at = ?, data = ? WHERE user_id = ? AND period = ? AND period_key = ? AND mission_id = ?'),
    replace: db.prepare(`UPDATE missions_state SET mission_id = ?, target = ?, progress = 0, data = NULL
      WHERE user_id = ? AND period = ? AND period_key = ? AND mission_id = ? AND completed_at IS NULL`),
    crosswords: db.prepare('SELECT 1 FROM crossword_plays WHERE user_id = ? AND updated_at >= ? AND stars > 0 LIMIT 1'),
    trivia: db.prepare('SELECT 1 FROM game_history WHERE user_id = ? AND day >= ? LIMIT 1'),
    birds: db.prepare('SELECT 1 FROM birds_runs WHERE user_id = ? AND tipo IS NOT NULL AND started_at >= ? LIMIT 1'),
    birdsOpen: db.prepare('SELECT 1 FROM birds_runs WHERE user_id = ? AND tipo IS NOT NULL AND closed_at IS NULL AND started_at >= ? LIMIT 1'),
    soloMode: db.prepare('SELECT mode FROM solo_games WHERE user_id = ?'),
    claim: db.prepare(`UPDATE missions_state SET claimed_at = ? WHERE user_id = ? AND period = ? AND period_key = ? AND mission_id = ?
      AND completed_at IS NOT NULL AND claimed_at IS NULL`),
    countClaimable: db.prepare(`SELECT COUNT(*) AS n FROM missions_state WHERE user_id = ? AND completed_at IS NOT NULL AND claimed_at IS NULL
      AND ((period = 'daily' AND period_key = ?) OR (period = 'weekly' AND period_key = ?))`),
  };

  /** Claves del periodo actual: { day, daily: 'YYYY-MM-DD', weekly: 'YYYY-Www' }. */
  function currentKeys() {
    const day = gameDay(ctx.now());
    return { day, daily: day, weekly: isoWeek(day) };
  }

  /**
   * Cuántas de las tres misiones son de crucigramas: 0 si no ha terminado ninguno en la última semana (o están apagados),
   * 1 si juega a los dos juegos y 3 si en esa semana solo ha jugado a los crucigramas.
   */
  function crosswordShare(userId) {
    const { control, crosswordContent } = ctx.services;
    if (!crosswordContent?.available || !control.isModeOn('crosswords')) return 0;
    const now = ctx.now();
    if (!sql.crosswords.get(userId, now - 7 * DAY_MS)) return 0;
    return sql.trivia.get(userId, addDays(gameDay(now), -6)) ? 1 : 3;
  }

  /** ¿Ha jugado a Multiplica Birds en los últimos 14 días? Son más que en los crucigramas porque muchos vienen una vez por semana. */
  const playsBirds = (userId) => Boolean(ctx.services.birds) && ctx.services.control.isModeOn('birds') && Boolean(sql.birds.get(userId, ctx.now() - 14 * DAY_MS));

  /**
   * Cuántas de las tres son de cada juego. Quien no juega a Multiplica Birds tiene las de siempre. A quien juega le toca una; y si en esos 14 días no ha
   * jugado al Trivial, las tres, o una si también hace crucigramas.
   */
  function shares(userId) {
    const crosswords = crosswordShare(userId);
    if (!playsBirds(userId)) return { crosswords };
    if (sql.trivia.get(userId, addDays(gameDay(ctx.now()), -13))) return { crosswords: Math.min(crosswords, 1), birds: 1 };
    return crosswords ? { crosswords: 2, birds: 1 } : { crosswords, birds: 3 };
  }

  /** Lo que puede hacer hoy en Multiplica Birds (isEligible, en data/missions.js). */
  function birdsCan(userId) {
    const { porNivel, pajaros, dichos } = ctx.services.birds.hechos(userId), open = CAMPANA.filter((l) => nivelAbierto(l.id, porNivel));
    const tablas = TABLAS_MISION.filter((t) => open.some((l) => l.tablas.length <= POCAS_TABLAS && l.tablas.includes(t)));
    const found = ['llaves', 'reliquias', 'cofres', 'sello'].reduce((n, k) => n + (dichos[k] ?? 0), 0);
    return {
      tabla: createRng(`birds:tabla:${userId}:${gameDay(ctx.now())}`).pick(tablas), birds: pajaros.length, boss: open.some((l) => l.jefe),
      hidden: open.filter((l) => CON_TESORO.includes(l.id)).length - found,
    };
  }

  /** Datos del jugador que deciden qué misiones le pueden tocar. */
  function profileOf(user) {
    const { packs, control, review } = ctx.services;
    const packIds = packs.ownedIds(user.id).filter(control.isPackOn);
    const share = shares(user.id);
    return { online: user.onlinePermission === 'all', packs: packIds.length, packIds, wrong: review.count(user.id), modesOff: control.view().modesOff, ...share, ...(share.birds && { birdsCan: birdsCan(user.id) }) };
  }

  // ───────── misiones que se vuelven imposibles ─────────

  const seenOf = (row) => { const { seen } = parseJson(row.data, null) ?? {}; return Array.isArray(seen) ? seen : []; };

  /** ¿Está jugando ahora mismo algo que cuenta para esa misión? Lo empezado se termina, y le tiene que valer. */
  function isPlayingFor(userId, def) {
    if (gameOf(def) === 'birds') return Boolean(sql.birdsOpen.get(userId, ctx.now() - PARTIDA_VIVA));
    const modes = def.requires?.modes;
    if (!modes) return false;
    // Directo a la tabla: services/games podría dar por acabada una partida caducada y volver aquí con sus eventos.
    return modes.includes(sql.soloMode.get(userId)?.mode) || modes.includes(ctx.services.online?.seatOfKey?.(`u${userId}`)?.room.mode);
  }

  /** Jugador → versión del panel con la que se repasaron sus misiones por última vez. */
  const checked = new Map();

  /**
   * Cambia las misiones sin terminar que ya no se pueden hacer por algo que ha apagado el profe. Las completadas no se
   * tocan (ni su premio), y una misión se queda como está si no hay otra que dar. Volver a encender no las devuelve.
   */
  function replaceImpossible(userId, rows, keys) {
    const { control, dailyChallenge, crosswords, users } = ctx.services;
    const user = users.getById(userId);
    if (!user) return rows;
    const version = `${control.version()}:${keys.day}`;
    const profile = profileOf(user);
    const pendingRows = rows.filter((row) => row.completedAt === null && MISSIONS_BY_ID.has(row.id) && !isPossible(MISSIONS_BY_ID.get(row.id), seenOf(row), profile));
    const impossible = pendingRows.filter((row) => !isPlayingFor(userId, MISSIONS_BY_ID.get(row.id)));
    if (impossible.length === pendingRows.length) checked.set(userId, version); // si está jugando una, se vuelve a mirar luego
    if (!impossible.length) return rows;
    const daysLeft = 7 - weekdayOf(keys.day); // sin contar hoy: quizá hoy ya ha hecho el reto
    const canUse = (mission) => (mission.days ?? 0) <= daysLeft && (mission.id !== 'd-reto-diario' || dailyChallenge.status(userId).canPlay)
      && (mission.id !== 'd-cruci-diario' || !['done', null].includes(crosswords.dailyStatus(userId)));
    ctx.tx(() => {
      const taken = { daily: [], weekly: [] };
      for (const row of rows) taken[row.period].push(row.id);
      for (const row of impossible) {
        const next = pickReplacement(row.period, `missions:swap:${userId}:${row.periodKey}:${row.id}`, profile, { takenIds: taken[row.period], canUse });
        if (next && sql.replace.run(next.id, next.target, userId, row.period, row.periodKey, row.id).changes) taken[row.period].push(next.id);
      }
    });
    return sql.rows.all(userId, keys.daily, keys.weekly);
  }

  /**
   * Misiones activas (día y semana actuales). La primera vez de cada periodo las reparte y las
   * guarda: a partir de ahí no cambian aunque cambie el perfil del jugador (salvo replaceImpossible).
   */
  function activeRows(userId, keys = currentKeys()) {
    let rows = sql.rows.all(userId, keys.daily, keys.weekly);
    const missing = PERIODS.filter((period) => !rows.some((row) => row.period === period));
    if (!missing.length) return rows;
    const user = ctx.services.users.getById(userId);
    if (!user) return rows;
    ctx.tx(() => {
      const profile = profileOf(user);
      for (const period of missing) {
        const picked = pickMissions(period, `missions:${period}:${userId}:${keys[period]}`, profile);
        picked.forEach((mission, slot) => sql.insert.run(userId, period, keys[period], mission.id, slot, mission.target));
      }
    });
    rows = sql.rows.all(userId, keys.daily, keys.weekly);
    return rows;
  }

  function view(row) {
    const def = MISSIONS_BY_ID.get(row.id);
    return {
      id: row.id,
      period: row.period,
      slot: row.slot,
      icon: def.icon,
      name: def.name,
      progress: Math.min(row.progress, row.target),
      target: row.target,
      completed: row.completedAt !== null,
      claimed: row.claimedAt !== null,
      claimable: row.completedAt !== null && row.claimedAt === null,
      reward: { coins: def.reward.coins ?? 0, xp: def.reward.xp ?? 0, gems: def.reward.gems ?? 0, ...(def.helps && { helps: def.helps }) },
      completedAt: toIso(row.completedAt),
    };
  }

  const known = (row) => MISSIONS_BY_ID.has(row.id);

  /** Oyente del bus: avanza las misiones activas a las que les afecta el evento. */
  function onEvent(userId, data, type) {
    const keys = currentKeys();
    const now = ctx.now();
    const completed = [];
    if (type === 'calc_answer' && !playsBirds(userId)) return undefined;      // las cuentas de las cartas no mueven ninguna misión
    let active = activeRows(userId, keys);
    // Tras un cambio del panel se repasan una vez por jugador, con una respuesta: la partida sigue abierta y se sabe
    // a qué juega. En los eventos de final ya no, y se le podría quitar la misión que acaba de cumplir.
    if (type === 'answer' && ctx.services.control.anyOff() && checked.get(userId) !== `${ctx.services.control.version()}:${keys.day}`) {
      active = replaceImpossible(userId, active, keys);
    }
    for (const row of active) {
      if (row.completedAt !== null) continue;
      const def = MISSIONS_BY_ID.get(row.id);
      const handler = def?.events[type];
      if (!handler) continue;
      const stored = parseJson(row.data, {});
      const state = { progress: row.progress, seen: Array.isArray(stored.seen) ? stored.seen : [], run: stored.run };
      const next = applyProgress(def, state, handler(data ?? {}, { day: keys.day }));
      if (!next) continue;
      const done = next.progress >= row.target;
      const progress = Math.min(next.progress, row.target);
      const json = def.kind === 'distinct' ? JSON.stringify({ seen: next.seen }) : def.kind === 'streak' ? JSON.stringify({ run: next.run }) : row.data;
      sql.progress.run(progress, done ? now : null, json, userId, row.period, row.periodKey, row.id);
      if (done) completed.push(view({ ...row, progress, completedAt: now }));
    }
    return completed.length ? { missions: completed } : undefined;
  }

  for (const type of MISSION_EVENTS) ctx.services.events.on(type, onEvent, { name: `missions:${type}` });

  /** Ms que faltan para el lunes siguiente (cambio de semana), contando días de juego. */
  function msUntilNextWeek(day) {
    return msUntilNextGameDay(ctx.now()) + (7 - weekdayOf(day)) * DAY_MS;
  }

  function bonusView(dailyRows) {
    const total = dailyRows.length;
    const claimed = dailyRows.filter((row) => row.claimedAt !== null).length;
    return { chest: DAILY_BONUS_CHEST, claimed, total, granted: total > 0 && claimed === total };
  }

  /**
   * Estado de las misiones para la pantalla de misiones.
   * @returns {{ day: string, week: string, daily: object, weekly: object, claimable: number }}
   */
  function list(userId) {
    const keys = currentKeys();
    let active = activeRows(userId, keys);
    if (ctx.services.control.anyOff()) active = replaceImpossible(userId, active, keys);
    const rows = active.filter(known);
    const daily = rows.filter((row) => row.period === 'daily');
    const weekly = rows.filter((row) => row.period === 'weekly');
    return {
      day: keys.daily,
      week: keys.weekly,
      daily: { missions: daily.map(view), bonus: bonusView(daily), resetsInMs: msUntilNextGameDay(ctx.now()) },
      weekly: { missions: weekly.map(view), resetsInMs: msUntilNextWeek(keys.day) },
      claimable: rows.filter((row) => row.completedAt !== null && row.claimedAt === null).length,
    };
  }

  /** Recoge el premio de una fila ya comprobada. Devuelve { mission, bonus, rewards }. */
  function claimRow(userId, row, keys) {
    const { rewards, achievements, crosswordHelps } = ctx.services;
    const def = MISSIONS_BY_ID.get(row.id);
    const now = ctx.now();
    if (!sql.claim.run(now, userId, row.period, row.periodKey, row.id).changes) throw errors.conflict('Ya has recogido ese premio.');
    let out = rewards.grant(userId, def.reward, { reason: `mission:${row.id}` });
    const helps = def.helps && crosswordHelps?.grant(userId, 'mission', `${row.periodKey}:${row.id}`, def.helps);
    out = mergeRewards(out, helps && { helps }, achievements?.track(userId, 'missions'));
    let bonus = false;
    if (row.period === 'daily') {
      const daily = sql.rows.all(userId, keys.daily, keys.weekly).filter((r) => r.period === 'daily');
      if (daily.every((r) => r.claimedAt !== null)) {
        bonus = true;
        out = mergeRewards(out, rewards.grant(userId, { chests: [DAILY_BONUS_CHEST] }, { reason: 'missions_daily_bonus' }), achievements?.track(userId, 'mission_sets'));
      }
    }
    return { mission: view({ ...row, claimedAt: now }), bonus, rewards: out };
  }

  /**
   * Recoge el premio de una misión completada del día o de la semana actual. Al recoger la última
   * diaria se añade el cofre de madera (`bonus: true`).
   * Lanza 'not_found' (no es una misión activa) o 'conflict' (sin completar o ya recogida).
   */
  function claim(userId, missionId) {
    return ctx.tx(() => {
      const keys = currentKeys();
      const row = activeRows(userId, keys).filter(known).find((r) => r.id === missionId);
      if (!row) throw errors.notFound('Esa misión no está entre tus misiones de ahora.');
      if (row.completedAt === null) throw errors.conflict('Todavía no has completado esa misión. ¡Ya casi la tienes!');
      if (row.claimedAt !== null) throw errors.conflict('Ya has recogido ese premio.');
      const result = claimRow(userId, row, keys);
      return { ...result, wallet: ctx.services.users.getWallet(userId) };
    });
  }

  /** Recoge de una vez todas las misiones completadas. `claimed` puede venir vacío. */
  function claimAll(userId) {
    return ctx.tx(() => {
      const keys = currentKeys();
      const claimable = activeRows(userId, keys).filter(known).filter((row) => row.completedAt !== null && row.claimedAt === null);
      const claimed = [];
      let bonus = false;
      let rewards = mergeRewards();
      for (const row of claimable) {
        const result = claimRow(userId, row, keys);
        claimed.push(result.mission);
        bonus = bonus || result.bonus;
        rewards = mergeRewards(rewards, result.rewards);
      }
      return { claimed, bonus, rewards, wallet: ctx.services.users.getWallet(userId) };
    });
  }

  /** Nº de misiones completadas con el premio sin recoger (día y semana actuales). */
  function countClaimable(userId) {
    const keys = currentKeys();
    return sql.countClaimable.get(userId, keys.daily, keys.weekly).n;
  }

  /** Las misiones de ahora que dan ayudas de crucigramas, tal como las ve el jugador (services/crosswordHelps.js). */
  const withHelps = (userId) => activeRows(userId).filter((row) => MISSIONS_BY_ID.get(row.id)?.helps).map(view);

  ctx.registry.addMeNotice('missions', (user) => countClaimable(user.id));

  return { list, claim, claimAll, countClaimable, withHelps };
}
