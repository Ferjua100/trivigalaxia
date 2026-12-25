// Campaña (id interno: adventure): mapa de niveles por planeta, qué niveles están abiertos, estrellas
// y mejor marca de cada nivel. Las partidas las juega el motor (services/games.js); aquí se guarda y
// se consulta el progreso (tabla adventure_progress).
import { ADVENTURE, starsForLevel } from '../../shared/constants.js';
import { toIso } from '../lib/dates.js';
import { errors } from '../lib/errors.js';

const MAX_STARS_PER_LEVEL = 3;
const LEVELS = Array.from({ length: ADVENTURE.levelsPerPlanet }, (_, i) => i + 1);

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx
 */
export default function createAdventureService(ctx) {
  const { db } = ctx;
  const columns = 'pack_id AS packId, level, stars, best_score AS bestScore, best_correct AS bestCorrect, attempts, first_cleared_at AS firstClearedAt';
  const sql = {
    all: db.prepare(`SELECT ${columns} FROM adventure_progress WHERE user_id = ?`),
    ofPack: db.prepare(`SELECT ${columns} FROM adventure_progress WHERE user_id = ? AND pack_id = ?`),
    one: db.prepare(`SELECT ${columns} FROM adventure_progress WHERE user_id = ? AND pack_id = ? AND level = ?`),
    upsert: db.prepare(`INSERT INTO adventure_progress (user_id, pack_id, level, stars, best_score, best_correct, attempts, first_cleared_at, updated_at)
      VALUES (@userId, @packId, @level, @stars, @score, @correct, 1, @clearedAt, @now)
      ON CONFLICT (user_id, pack_id, level) DO UPDATE SET stars = MAX(stars, excluded.stars), best_score = MAX(best_score, excluded.best_score),
        best_correct = MAX(best_correct, excluded.best_correct), attempts = attempts + 1,
        first_cleared_at = COALESCE(first_cleared_at, excluded.first_cleared_at), updated_at = excluded.updated_at`),
  };

  /** Reglas de un nivel: el último es el jefe (más preguntas y con vidas). */
  function levelConfig(level) {
    const boss = level === ADVENTURE.levelsPerPlanet;
    return { level, boss, questions: boss ? ADVENTURE.bossQuestions : ADVENTURE.questionsPerLevel, lives: boss ? ADVENTURE.bossLives : null };
  }

  const isValidLevel = (level) => Number.isInteger(level) && level >= 1 && level <= ADVENTURE.levelsPerPlanet;

  /** ¿Está abierto el nivel? El 1 siempre; el N+1 al superar el N con al menos 1★; para un profe, todos. (No mira si el planeta es suyo.) */
  function isUnlocked(userId, packId, level) {
    if (!isValidLevel(level)) return false;
    if (level === 1 || ctx.services.access.opensAll(userId)) return true;
    return (sql.one.get(userId, packId, level - 1)?.stars ?? 0) >= 1;
  }

  /**
   * Estrellas de una partida de Campaña.
   * Nivel normal: por aciertos (starsForLevel). Jefe: hay que sobrevivir a todas las preguntas;
   * sin fallos 3★, con un fallo 2★ y con más 1★.
   * @param {{ boss: boolean, correct: number, wrong: number, total: number, lives: number|null, completed: boolean }} result
   */
  function starsFor({ boss, correct, wrong, total, lives, completed }) {
    if (!completed) return 0;
    if (!boss) return starsForLevel(correct, total);
    if (lives !== null && lives <= 0) return 0;
    return wrong === 0 ? 3 : wrong === 1 ? 2 : 1;
  }

  /**
   * Guarda el resultado de un nivel (mejor marca de estrellas, puntos y aciertos; cuenta el intento).
   * Debe llamarse ANTES de emitir 'adventure_level' (los oyentes leen la tabla).
   * @param {{ userId: number, packId: string, level: number, stars: number, score: number, correct: number }} result
   * @returns {{ stars: number, previousStars: number, bestStars: number, newStars: number, passed: boolean,
   *             firstClear: boolean, bestScore: number, newBestScore: boolean, attempts: number }}
   */
  function saveResult({ userId, packId, level, stars, score, correct }) {
    return ctx.tx(() => {
      const before = sql.one.get(userId, packId, level);
      const passed = stars >= 1;
      sql.upsert.run({ userId, packId, level, stars, score, correct, clearedAt: passed ? ctx.now() : null, now: ctx.now() });
      const previousStars = before?.stars ?? 0;
      const previousBest = before?.bestScore ?? 0;
      return {
        stars,
        previousStars,
        bestStars: Math.max(previousStars, stars),
        newStars: Math.max(0, stars - previousStars),
        passed,
        firstClear: passed && !before?.firstClearedAt,
        bestScore: Math.max(previousBest, score),
        newBestScore: score > previousBest,
        attempts: (before?.attempts ?? 0) + 1,
      };
    });
  }

  /** Camino de niveles de un planeta con el progreso del jugador. `all`: lo tiene todo abierto (services/access.js), sea suyo o no. */
  function planetView(pack, owned, rows, all) {
    const { field } = ctx.services.access;
    const off = !ctx.services.control.isPackOn(pack.id);
    const byLevel = new Map(rows.map((row) => [row.level, row]));
    const levels = LEVELS.map((level) => {
      const row = byLevel.get(level);
      const config = levelConfig(level);
      const previousCleared = level === 1 || (byLevel.get(level - 1)?.stars ?? 0) >= 1;
      return {
        level,
        boss: config.boss,
        questions: config.questions,
        lives: config.lives,
        ...field('unlocked', owned && previousCleared, all),
        stars: row?.stars ?? 0,
        cleared: (row?.stars ?? 0) >= 1,
        bestScore: row?.bestScore ?? 0,
        bestCorrect: row?.bestCorrect ?? 0,
        attempts: row?.attempts ?? 0,
        firstClearedAt: toIso(row?.firstClearedAt ?? null),
      };
    });
    const cleared = levels.filter((l) => l.cleared).length;
    const next = levels.find((l) => l.unlocked && !l.cleared);
    return {
      packId: pack.id,
      name: pack.name,
      subject: pack.subject,
      emoji: pack.emoji,
      colors: pack.colors,
      style: pack.style,
      ...field('owned', owned, all),
      off,                              // apagado por el profe: se ve, pero no se puede jugar
      stars: levels.reduce((sum, l) => sum + l.stars, 0),
      maxStars: levels.length * MAX_STARS_PER_LEVEL,
      levelsCleared: cleared,
      levelCount: levels.length,
      bossBeaten: levels.at(-1).cleared,
      completed: cleared === levels.length,
      nextLevel: off ? null : next?.level ?? null, // primer nivel abierto sin superar (null si está bloqueado, apagado o completo)
      levels,
    };
  }

  /**
   * Mapa completo de Campaña: todos los planetas cargados (los que no son suyos salen bloqueados). Los apagados por
   * el profe solo salen si ya eran suyos (o es un profe); los totales cuentan siempre todos.
   * @param {number} userId
   */
  function getMap(userId) {
    const { packs, users, control, access } = ctx.services;
    const user = users.getById(userId), all = access.opensAll(user);
    const owned = new Set(packs.ownedIds(userId));
    const rowsByPack = Map.groupBy(sql.all.all(userId), (row) => row.packId);
    const planets = packs.list().map((pack) => planetView(pack, owned.has(pack.id), rowsByPack.get(pack.id) ?? [], all));
    const sum = (pick) => planets.reduce((total, planet) => total + pick(planet), 0);
    return {
      planets: planets.filter((planet) => control.isPackVisible(user, planet.packId, planet.owned)),
      totals: {
        planets: planets.length,
        ownedPlanets: planets.filter(access.isOwn).length,
        stars: sum((p) => p.stars),
        maxStars: sum((p) => p.maxStars),
        levelsCleared: sum((p) => p.levelsCleared),
        levelCount: sum((p) => p.levelCount),
        bossesBeaten: planets.filter((p) => p.bossBeaten).length,
        planetsCompleted: planets.filter((p) => p.completed).length,
      },
    };
  }

  /** Un planeta del mapa. Lanza 'not_found' si no existe o si está apagado y no es suyo. */
  function getPlanet(userId, packId) {
    const { packs, users, control, access } = ctx.services;
    const pack = packs.getOrThrow(packId);
    const owned = packs.owns(userId, packId);
    if (!control.isPackVisible(users.getById(userId), packId, owned)) throw errors.notFound('Ese planeta no está en el juego por ahora.');
    return planetView(pack, owned, sql.ofPack.all(userId, packId), access.opensAll(userId));
  }

  /** Progreso guardado de un nivel o null si nunca se ha jugado. */
  const getLevel = (userId, packId, level) => sql.one.get(userId, packId, level) ?? null;

  return { levelConfig, isValidLevel, isUnlocked, starsFor, saveResult, getMap, getPlanet, getLevel };
}
