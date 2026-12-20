// Almacén de partidas individuales en curso: la autoridad es la memoria (un Map por servidor) y
// cada cambio se copia a la tabla solo_games para que un reinicio del servidor (un despliegue) no
// se lleve por delante las partidas a medias.
import { parseJson } from '../../db/index.js';

/** @param {{ db: import('better-sqlite3').Database, now: () => number, log: any }} ctx */
export function createGameStore(ctx) {
  const { db } = ctx;
  /** @type {Map<number, import('../soloEngine.js').SoloState>} userId → partida */
  const games = new Map();
  const sql = {
    upsert: db.prepare(`INSERT INTO solo_games (user_id, game_id, mode, state, created_at, updated_at, expires_at)
      VALUES (@userId, @id, @mode, @state, @createdAt, @updatedAt, @expiresAt)
      ON CONFLICT (user_id) DO UPDATE SET game_id = excluded.game_id, mode = excluded.mode, state = excluded.state,
        created_at = excluded.created_at, updated_at = excluded.updated_at, expires_at = excluded.expires_at`),
    remove: db.prepare('DELETE FROM solo_games WHERE user_id = ?'),
    all: db.prepare('SELECT user_id AS userId, state FROM solo_games'),
  };

  return {
    /** Partida del usuario en memoria (sin comprobar caducidad) o null. */
    get: (userId) => games.get(userId) ?? null,
    /** Todas las partidas en memoria. */
    values: () => [...games.values()],
    size: () => games.size,

    /** Escribe el estado en la BD. Llamar DENTRO de la transacción de la jugada. */
    persist(state) {
      sql.upsert.run({ userId: state.userId, id: state.id, mode: state.mode, state: JSON.stringify(state), createdAt: state.createdAt, updatedAt: state.updatedAt, expiresAt: state.expiresAt });
    },
    /** Borra la partida de la BD. Llamar DENTRO de la transacción. */
    erase(userId) {
      sql.remove.run(userId);
    },
    /** Confirma en memoria el estado ya persistido. Llamar DESPUÉS de que la transacción termine bien. */
    remember(state) {
      games.set(state.userId, state);
    },
    forget(userId) {
      games.delete(userId);
    },

    /** Recupera en memoria las partidas guardadas (al arrancar). Las ilegibles se descartan. */
    load() {
      for (const row of sql.all.all()) {
        const state = parseJson(row.state);
        if (state && state.userId === row.userId && typeof state.id === 'string') games.set(row.userId, state);
        else sql.remove.run(row.userId);
      }
      return games.size;
    },
  };
}
