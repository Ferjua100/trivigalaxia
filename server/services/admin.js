// Administración (solo ADMIN_USERS): estadísticas básicas del servidor para quien lo mantiene.
// Solo lee: cuentas, actividad, partidas, conexiones, planetas cargados y tamaño de la base de datos.
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { DB_FILENAME } from '../db/index.js';
import { addDays, gameDay, toIso } from '../lib/dates.js';

const WEEK_DAYS = 7;
const DAY_MS = 86_400_000;
// Servicios de otras áreas que, si existen y tienen stats(), aportan datos de salas y partidas en vivo.
const LIVE_SERVICE = /room|match|realtime|online|lobby|class/i;

const fileSize = (path) => {
  try {
    return statSync(path).size;
  } catch {
    return 0;
  }
};

/**
 * @param {{ db: import('better-sqlite3').Database, now: () => number, config: object, gateway: any, services: any }} ctx
 */
export default function createAdminService(ctx) {
  const { db } = ctx;
  const startedAt = Date.now();
  const sql = {
    users: db.prepare(`SELECT COUNT(*) AS total,
      COALESCE(SUM(created_at >= @dayStart), 0) AS newToday,
      COALESCE(SUM(created_at >= @weekStart), 0) AS newLast7Days,
      COALESCE(SUM(last_login_day = @today), 0) AS activeToday,
      COALESCE(SUM(last_login_day >= @weekDay), 0) AS activeLast7Days,
      COALESCE(SUM(adult_pin_hash IS NOT NULL), 0) AS withAdultPin
      FROM users`),
    games: db.prepare(`SELECT COUNT(*) AS total,
      COALESCE(SUM(day = @today), 0) AS today,
      COALESCE(SUM(day >= @weekDay), 0) AS last7Days,
      COALESCE(SUM(online), 0) AS online
      FROM game_history`),
    gamesByMode: db.prepare('SELECT mode, COUNT(*) AS games FROM game_history WHERE day >= ? GROUP BY mode ORDER BY games DESC'),
    onlineMatches: db.prepare('SELECT COUNT(*) AS total, COALESCE(SUM(finished_at >= ?), 0) AS last7Days FROM online_matches'),
    answers: db.prepare('SELECT COALESCE(SUM(answers), 0) AS total, COALESCE(SUM(CASE WHEN day = ? THEN answers ELSE 0 END), 0) AS today FROM answer_stats'),
    customPacks: db.prepare('SELECT (SELECT COUNT(*) FROM custom_packs) AS packs, (SELECT COUNT(*) FROM custom_questions) AS questions'),
    sessions: db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE expires_at > ?'),
  };

  /** Datos en vivo que expongan la pasarela y los módulos de tiempo real (salas activas, colas...). */
  function liveStats() {
    const live = { ...ctx.gateway.stats() };
    for (const [key, service] of Object.entries(ctx.services)) {
      if (!LIVE_SERVICE.test(key) || typeof service.stats !== 'function') continue;
      try {
        live[key] = service.stats();
      } catch (err) {
        ctx.log.warn(`admin: ${key}.stats() ha fallado:`, err);
      }
    }
    return live;
  }

  function databaseStats() {
    const pageSize = db.pragma('page_size', { simple: true });
    const pageCount = db.pragma('page_count', { simple: true });
    const inMemory = ctx.config.DATA_DIR === ':memory:';
    const file = inMemory ? null : join(ctx.config.DATA_DIR, DB_FILENAME);
    return {
      sizeBytes: pageSize * pageCount,
      fileBytes: file ? fileSize(file) : 0,
      walBytes: file ? fileSize(`${file}-wal`) : 0,
      inMemory,
    };
  }

  function packStats() {
    const { packs } = ctx.services;
    const loaded = packs.list();
    return {
      loaded: loaded.length,
      questions: loaded.reduce((sum, pack) => sum + pack.questions.length, 0),
      skipped: packs.skipped(),
    };
  }

  /** Estadísticas básicas del servidor (GET /api/admin/stats). */
  function stats() {
    const now = ctx.now();
    const today = gameDay(now);
    const range = { today, weekDay: addDays(today, -(WEEK_DAYS - 1)), dayStart: now - DAY_MS, weekStart: now - WEEK_DAYS * DAY_MS };
    const userRow = sql.users.get(range);
    return {
      generatedAt: toIso(now),
      day: today,
      server: {
        uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
        environment: ctx.config.NODE_ENV,
        node: process.version,
        memoryMb: Math.round(process.memoryUsage().rss / 1048576),
        moduleErrors: ctx.loader.errors.map((entry) => entry.file),
      },
      users: { ...userRow, sessions: sql.sessions.get(now).n },
      games: {
        ...sql.games.get({ today: range.today, weekDay: range.weekDay }),
        byModeLast7Days: Object.fromEntries(sql.gamesByMode.all(range.weekDay).map((row) => [row.mode, row.games])),
        onlineMatches: sql.onlineMatches.get(range.weekStart),
      },
      answers: sql.answers.get(today),
      live: liveStats(),
      packs: packStats(),
      customPacks: sql.customPacks.get(),
      database: databaseStats(),
    };
  }

  return { stats };
}
