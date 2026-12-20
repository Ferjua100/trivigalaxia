// Datos de una cuenta (zona de adultos, SPEC §10): exportarlo todo en JSON y borrar la cuenta de verdad.
// No lleva una lista fija de tablas: lee el esquema (claves foráneas hacia users) para que las tablas
// que añadan otras áreas con migraciones entren solas tanto en la exportación como en la comprobación.
import { toIso } from '../lib/dates.js';

export const EXPORT_FORMAT = 'trivigalaxia-export';
const DELETED_PLAYER = 'Jugador eliminado';
// Columnas que nunca salen en la exportación: secretos y el estado de la partida en curso (lleva las soluciones).
const SECRET_COLUMN = /_hash$/;
const HIDDEN_COLUMNS = { solo_games: ['state'] };
// Tablas con documentos JSON de varios jugadores donde puede quedar el apodo de la cuenta borrada.
const SHARED_DOCUMENTS = [{ table: 'online_matches', columns: ['summary', 'config'] }, { table: 'class_reports', columns: ['report'] }];

const quote = (name) => `"${String(name).replaceAll('"', '""')}"`;

/**
 * Lee el esquema y calcula, para cada tabla con datos de usuarios, la condición SQL que selecciona
 * las filas de UN usuario (cada «?» de `where` recibe su id).
 * - Directas: tablas con claves foráneas a users (user_id, user_a/user_b, host_user_id...).
 * - Indirectas: tablas que cuelgan de una directa (custom_questions → custom_packs).
 * @param {import('better-sqlite3').Database} db
 * @returns {Array<{ table: string, where: string, params: number }>}
 */
export function userTables(db) {
  const names = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map((row) => row.name);
  const foreignKeys = new Map(names.map((name) => [name, db.pragma(`foreign_key_list(${quote(name)})`)]));
  const direct = new Map();
  for (const name of names) {
    const columns = [...new Set(foreignKeys.get(name).filter((fk) => fk.table === 'users').map((fk) => fk.from))];
    if (name === 'users') direct.set(name, { where: 'id = ?', params: 1 });
    else if (columns.length) direct.set(name, { where: columns.map((column) => `${quote(column)} = ?`).join(' OR '), params: columns.length });
  }
  const tables = [...direct].map(([table, rule]) => ({ table, ...rule }));
  for (const name of names) {
    if (direct.has(name)) continue;
    const parent = foreignKeys.get(name).find((fk) => direct.has(fk.table));
    if (!parent) continue;
    const rule = direct.get(parent.table);
    tables.push({ table: name, where: `${quote(parent.from)} IN (SELECT ${quote(parent.to ?? 'id')} FROM ${quote(parent.table)} WHERE ${rule.where})`, params: rule.params });
  }
  return tables;
}

/** Cambia el apodo por un texto neutro en los objetos { userId: <id>, ... } de un documento JSON. */
function anonymize(node, userId) {
  if (Array.isArray(node)) return node.reduce((changed, item) => anonymize(item, userId) || changed, false);
  if (!node || typeof node !== 'object') return false;
  let changed = false;
  if (node.userId === userId) {
    node.userId = null;
    for (const key of ['username', 'name', 'nickname']) if (typeof node[key] === 'string') node[key] = DELETED_PLAYER;
    changed = true;
  }
  for (const value of Object.values(node)) changed = anonymize(value, userId) || changed;
  return changed;
}

/**
 * @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, gateway: any, services: any }} ctx
 */
export default function createAccountDataService(ctx) {
  const { db } = ctx;

  const rowsOf = ({ table, where, params }, userId) => db.prepare(`SELECT * FROM ${quote(table)} WHERE ${where}`).all(...Array(params).fill(userId));
  const countOf = ({ table, where, params }, userId) => db.prepare(`SELECT COUNT(*) AS n FROM ${quote(table)} WHERE ${where}`).get(...Array(params).fill(userId)).n;

  /** Quita secretos, pasa las fechas *_at a ISO y abre las columnas JSON para que el archivo se pueda leer. */
  function readable(table, row) {
    const out = {};
    for (const [column, value] of Object.entries(row)) {
      if (SECRET_COLUMN.test(column) || HIDDEN_COLUMNS[table]?.includes(column)) continue;
      if (column.endsWith('_at') && Number.isInteger(value)) out[column] = toIso(value);
      else if (typeof value === 'string' && /^[[{]/.test(value)) out[column] = parseOrKeep(value);
      else out[column] = value;
    }
    return out;
  }

  function parseOrKeep(text) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  /**
   * Todos los datos guardados de un usuario, tabla por tabla (sin contraseñas, códigos ni PIN).
   * @param {number} userId
   * @returns {{ format: string, version: number, exportedAt: string, user: object, tables: Record<string, object[]> }}
   */
  function exportUser(userId) {
    const user = ctx.services.users.requireById(userId);
    const tables = {};
    for (const rule of userTables(db)) {
      if (rule.table === 'users') continue;
      const rows = rowsOf(rule, userId).map((row) => readable(rule.table, row));
      if (rows.length) tables[rule.table] = rows;
    }
    return {
      format: EXPORT_FORMAT,
      version: 1,
      exportedAt: toIso(ctx.now()),
      user: readable('users', rowsOf({ table: 'users', where: 'id = ?', params: 1 }, userId)[0] ?? { id: user.id }),
      tables,
    };
  }

  /** Filas que quedan de un usuario en cada tabla (para comprobar un borrado): { tabla: n } solo con las que tengan alguna. */
  function remainingRows(userId) {
    const left = {};
    for (const rule of userTables(db)) {
      const n = countOf(rule, userId);
      if (n) left[rule.table] = n;
    }
    return left;
  }

  /** Partidas online donde jugó: tras el borrado, las que se queden sin ningún jugador con cuenta se eliminan. */
  function orphanMatchIds(userId) {
    return db.prepare('SELECT match_id AS id FROM online_match_players WHERE user_id = ?').all(userId).map((row) => row.id);
  }

  function removeEmptyMatches(matchIds) {
    const remove = db.prepare('DELETE FROM online_matches WHERE id = ? AND NOT EXISTS (SELECT 1 FROM online_match_players WHERE match_id = ?)');
    for (const id of matchIds) remove.run(id, id);
  }

  /** En los resúmenes de partidas e informes de clase de OTRAS personas, el apodo pasa a «Jugador eliminado». */
  function scrubSharedDocuments(userId) {
    for (const { table, columns } of SHARED_DOCUMENTS) {
      for (const column of columns) {
        const rows = db.prepare(`SELECT id, ${quote(column)} AS doc FROM ${quote(table)} WHERE ${quote(column)} LIKE ?`).all(`%"userId":${userId}%`);
        const update = db.prepare(`UPDATE ${quote(table)} SET ${quote(column)} = ? WHERE id = ?`);
        for (const row of rows) {
          const doc = parseOrKeep(row.doc);
          if (typeof doc === 'object' && anonymize(doc, userId)) update.run(JSON.stringify(doc), row.id);
        }
      }
    }
  }

  /** Saca al jugador de la cola, de su sala online y de su partida individual en curso. */
  function releaseLiveState(userId) {
    try {
      ctx.services.online?.forgetUser?.(userId);
      if (ctx.services.games?.peek?.(userId)) ctx.services.games.abandon(userId);
    } catch (err) {
      ctx.log.error(`no se ha podido soltar lo que el jugador ${userId} tenía en marcha antes de borrarlo:`, err);
    }
  }

  /**
   * Borra la cuenta y TODO lo suyo: la fila de users arrastra en cascada el resto de tablas; además
   * se eliminan las partidas online que quedan sin jugadores, se anonimiza su apodo en documentos
   * de otras personas, se olvidan sus sesiones de adulto y se cierran sus WebSockets.
   * @param {number} userId
   * @returns {{ deleted: boolean }}
   */
  function deleteUser(userId) {
    // Lo que el jugador tenga en marcha se suelta mientras la cuenta aún existe: si no, la sala
    // online en la que estaba se quedaba sin poder terminar y la partida individual daba error al caducar.
    if (ctx.services.users.getById(userId)) releaseLiveState(userId);
    const deleted = ctx.tx(() => {
      const matchIds = orphanMatchIds(userId);
      if (!ctx.services.users.remove(userId)) return false;
      removeEmptyMatches(matchIds);
      scrubSharedDocuments(userId);
      return true;
    });
    if (deleted) {
      ctx.services.adults?.forgetUser(userId);
      for (const conn of [...ctx.gateway.connectionsOfUser(userId)]) conn.close(ctx.gateway.CLOSE_CODES.KICKED, 'account_deleted');
    }
    return { deleted };
  }

  return { exportUser, deleteUser, remainingRows, userTables: () => userTables(db) };
}
