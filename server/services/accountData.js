// Datos de una cuenta (zona de adultos, SPEC §10): exportarlo todo en JSON y borrar la cuenta de verdad.
// No lleva una lista fija de tablas: lee el esquema (claves foráneas hacia users) para que las tablas
// que añadan otras áreas con migraciones entren solas tanto en la exportación como en la comprobación.
import { toIso } from '../lib/dates.js';

export const EXPORT_FORMAT = 'trivigalaxia-export';
const DELETED_PLAYER = 'Jugador eliminado';
// Columnas que nunca salen en la exportación: secretos y el estado de la partida en curso (lleva las soluciones).
// De la contraseña puesta por un adulto solo sale que la hay y desde cuándo.
const SECRET_COLUMN = /_hash$/;
const HIDDEN_COLUMNS = { solo_games: ['state'], adult_set_passwords: ['sealed', 'key_id'],
  // de un mensaje secreto, lo escrito; no el tablero ni si alguien se ha quejado o no le ha llegado: quien lo mandó no tiene que enterarse por aquí
  crossword_messages: ['board', 'reported_at', 'reviewed_at', 'held'], crossword_message_groups: ['reviewed_at'], crossword_sends: ['to_hidden', 'gesture_held'],
  classic_pairs: ['rival_id'], chess_games: ['rival_id'],      // con quién ha jugado a los clásicos no es solo cosa suya
  // de unos deberes, lo que solo sabe su docente: qué le ha tocado y por qué, que no hacía falta que los hiciera o que se anuló un intento (docs/DEBERES.md §17)
  assignment_people: ['picks', 'excused_at'], assignment_work: ['void'],
  question_reports: ['closed_at'],      // qué ha hecho el profe con su aviso (docs/AVISOS.md §1)
  // de un torneo de ajedrez (docs/TORNEO-AJEDREZ.md §9.2): el cuadro y lo que hay abierto llevan los números de cuenta de otras personas; `extra` es la partida a medio jugar
  chess_tournaments: ['live', 'cup'], chess_tournament_games: ['extra'],
  birds_saves: ['writer', 'seq'], royale_saves: ['writer', 'seq'],      // para no pisar una partida con otra (docs/BIRDS.md §4): no dice nada de nadie
  royale_cuentas: ['semilla'], royale_encargos: ['que'],      // de dónde salen los dados de sus cofres (docs/ROYALE.md §6); y de una batalla sin cobrar, con quién fue
  // del chat del clan, lo que escribió; no si su profe o un compañero han hecho algo con ello: quien lo escribió no tiene que enterarse por aquí (docs/CLAN.md §22)
  clan_messages: ['status', 'reason', 'level', 'look', 'reviewed_at', 'removed_at'], clan_reports: ['reviewed_at'], clan_limits: ['quits_seen'] };
// Columnas con el número de cuenta de alguien: en la descarga solo sale el propio; el de la otra persona, null (como promete docs/AJEDREZ.md §8.3 de sus partidas).
const OTHER_PEOPLE = { chess_tournament_games: ['white_id', 'black_id'] };
// Tablas que hablan de una persona y solo sabe su docente (§17): en qué grupos la ha puesto, si le ajusta los deberes y qué dificultad ha llevado de verdad.
// Y los dibujos avisados (docs/DIBUJA.md §9.4): ni quien lo hizo ni quien avisó tienen que enterarse por aquí.
// No salen en su descarga; al borrar la cuenta se van como las demás, y remainingRows() las sigue mirando.
// Y el árbol de Operation Royale en línea, que es de toda la clase: de él sale solo lo suyo (royaleLinea.exportUser).
// Y lo que solo lleva la cuenta de los topes del clan (docs/CLAN.md §22), que no sale por ninguna ruta.
const NOT_EXPORTED = new Set(['clan_mission_share', 'clan_step_share', 'royale_nodos', 'royale_vivo', 'draw_reports', 'class_subgroup_members', 'class_member_prefs', 'assignment_levels', 'assignment_answered']);
// Columnas que ni se leen: las fotos (o los sonidos) pueden ser 40 MB y en el JSON no se podrían ver. En su lugar va su dirección.
const EXPORT_AS = { custom_images: { data: "'/img/foto/' || id AS url" }, custom_sounds: { data: "'/snd/audio/' || id AS url" } };
// Tablas en las que solo se exportan las filas de las que el jugador es dueño (no las que otros tienen
// sobre él): en friend_blocks, a quién ha rechazado o bloqueado él, no quién le ha bloqueado a él.
// En crossword_messages, los mensajes que ha escrito, no los que le han escrito a él. En crossword_message_quiet, de quién se ha quejado él, no quién de él.
// En teacher_gifts y teacher_help_gifts, los premios que ha recibido, no los que ha dado a sus alumnos.
const OWNER_COLUMN = { friend_blocks: 'user_id', teacher_gifts: 'user_id', teacher_help_gifts: 'user_id', crossword_messages: 'from_user', crossword_message_quiet: 'user_id', classic_pairs: 'user_id', chess_games: 'user_id',
  chess_tournaments: 'host_user_id' };      // los torneos de ajedrez que ha montado; de los que ha jugado salen su fila de chess_tournament_players y sus partidas
// Tablas con documentos JSON de varios jugadores donde puede quedar el apodo de la cuenta borrada.
// `byMatch`: solo puede aparecer en las partidas que jugó o dirigió (las de orphanMatchIds), así que no
// hace falta recorrer la tabla entera (crece sin límite y el borrado bloquea el servidor mientras dura).
const SHARED_DOCUMENTS = [{ table: 'online_matches', columns: ['summary', 'config'], byMatch: true }, { table: 'class_reports', columns: ['report'] }];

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

  const columnsOf = (table) => (EXPORT_AS[table] ? db.pragma(`table_info(${quote(table)})`).map(({ name }) => EXPORT_AS[table][name] ?? quote(name)).join(', ') : '*');
  const rowsOf = ({ table, where, params }, userId) => db.prepare(`SELECT ${columnsOf(table)} FROM ${quote(table)} WHERE ${where}`).all(...Array(params).fill(userId));
  const countOf = ({ table, where, params }, userId) => db.prepare(`SELECT COUNT(*) AS n FROM ${quote(table)} WHERE ${where}`).get(...Array(params).fill(userId)).n;

  /** Quita secretos, pasa las fechas *_at a ISO y abre las columnas JSON para que el archivo se pueda leer. */
  function readable(table, row, userId = null) {
    const out = {};
    for (const [column, value] of Object.entries(row)) {
      if (SECRET_COLUMN.test(column) || HIDDEN_COLUMNS[table]?.includes(column)) continue;
      if (OTHER_PEOPLE[table]?.includes(column)) out[column] = value === userId ? value : null;
      else if (column.endsWith('_at') && Number.isInteger(value)) out[column] = toIso(value);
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
      if (rule.table === 'users' || NOT_EXPORTED.has(rule.table)) continue;
      const owner = OWNER_COLUMN[rule.table];
      const rows = rowsOf(rule, userId).filter((row) => !owner || row[owner] === userId).map((row) => readable(rule.table, row, userId));
      if (rows.length) tables[rule.table] = rows;
    }
    const linea = ctx.services.royaleLinea?.exportUser(userId);
    if (linea) tables.royale_linea = linea;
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

  /**
   * Partidas online donde jugó o que dirigió (el profesor del modo clase no juega): tras el borrado,
   * las que se queden sin ningún jugador con cuenta se eliminan.
   */
  function orphanMatchIds(userId) {
    return db.prepare(`SELECT match_id AS id FROM online_match_players WHERE user_id = ?
      UNION SELECT id FROM online_matches WHERE host_user_id = ?`).all(userId, userId).map((row) => row.id);
  }

  /**
   * El título que puso el profesor a sus clases (y a sus torneos) se va con su cuenta. Se hace ANTES de borrar la fila de
   * users: después host_user_id pasa a NULL (ON DELETE SET NULL) y ya no se sabría de quién eran.
   */
  function scrubHostedClassTitles(userId) {
    db.prepare(`UPDATE online_matches SET config = json_set(config, '$.title', '')
      WHERE host_user_id = ? AND mode = 'class' AND json_valid(config) AND json_extract(config, '$.title') <> ''`).run(userId);
    db.prepare("UPDATE tournaments SET title = '' WHERE host_user_id = ?").run(userId);
    // Sus torneos de ajedrez (docs/TORNEO-AJEDREZ.md §9.2): sin título, y el que no había acabado ya no sigue. El que estaba abierto lo ha cerrado antes su hub
    // (releaseLiveState). Quien jugó conserva su Copa y sus medallas: las filas de los demás no se tocan.
    db.prepare(`UPDATE chess_tournaments SET title = '', live = NULL, updated_at = ?, state = CASE WHEN state IN ('waiting', 'playing') THEN 'stopped' ELSE state END
      WHERE host_user_id = ?`).run(ctx.now(), userId);
  }

  function removeEmptyMatches(matchIds) {
    const remove = db.prepare('DELETE FROM online_matches WHERE id = ? AND NOT EXISTS (SELECT 1 FROM online_match_players WHERE match_id = ?)');
    for (const id of matchIds) remove.run(id, id);
  }

  /**
   * En los resúmenes de partidas e informes de clase de OTRAS personas, el apodo pasa a «Jugador eliminado».
   * @param {number} userId @param {number[]} matchIds partidas online que jugó o dirigió (orphanMatchIds)
   */
  function scrubSharedDocuments(userId, matchIds) {
    const pattern = `%"userId":${userId}%`;
    for (const { table, columns, byMatch } of SHARED_DOCUMENTS) {
      for (const column of columns) {
        const select = db.prepare(`SELECT id, ${quote(column)} AS doc FROM ${quote(table)} WHERE ${quote(column)} LIKE ?${byMatch ? ' AND id = ?' : ''}`);
        const rows = byMatch ? matchIds.flatMap((id) => select.all(pattern, id)) : select.all(pattern);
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
      ctx.services.tournaments?.forgetUser(userId); // antes que las salas: también le saca de su duelo
      ctx.services.online?.forgetUser?.(userId);
      ctx.services.crosswordRooms?.forgetUser(userId);
      ctx.services.boardRooms?.forgetUser(userId);
      ctx.services.chessTournaments?.forgetUser?.(userId);      // antes que las mesas: sale del torneo y de su partida; si lo llevaba, se cierra y se paga
      ctx.services.tableRooms?.releaseUser(userId);
      ctx.services.royaleLinea?.forgetUser(userId);      // y con él, lo que hizo en línea en sus clases
      if (ctx.services.games?.peek?.(userId)) ctx.services.games.abandon(userId);
    } catch (err) {
      ctx.log.error(`no se ha podido soltar lo que el jugador ${userId} tenía en marcha antes de borrarlo:`, err);
    }
  }

  /**
   * Borra la cuenta y TODO lo suyo: la fila de users arrastra en cascada el resto de tablas; antes se devuelven las
   * monedas a los alumnos que compraron sus paquetes, y además
   * se eliminan las partidas online (jugadas o dirigidas, como las de clase) que quedan sin jugadores
   * con cuenta, se borra el título de sus clases, se anonimiza su apodo en documentos
   * de otras personas, se olvidan sus sesiones de adulto y se cierran sus WebSockets.
   * @param {number} userId
   * @returns {{ deleted: boolean }}
   */
  function deleteUser(userId) {
    // Lo que el jugador tenga en marcha se suelta mientras la cuenta aún existe: si no, la sala
    // online en la que estaba se quedaba sin poder terminar y la partida individual daba error al caducar.
    if (ctx.services.users.getById(userId)) releaseLiveState(userId);
    const clans = ctx.services.clan?.beforeDelete(userId) ?? null;      // a quién se le quitan de la pantalla sus mensajes, o el clan entero si era su profe
    let soldPacks = false;
    const deleted = ctx.tx(() => {
      const matchIds = orphanMatchIds(userId);
      scrubHostedClassTitles(userId);
      soldPacks = ctx.services.customPacks?.removeAllOf(userId) ?? false; // antes de la cascada: luego no se sabría quién pagó qué
      ctx.services.assignments?.parts.manage.forget(userId);
      if (!ctx.services.users.remove(userId)) return false;
      removeEmptyMatches(matchIds);
      scrubSharedDocuments(userId, matchIds);
      return true;
    });
    if (deleted) {
      ctx.services.adults?.forgetUser(userId);
      ctx.services.emotes?.forget(userId);
      ctx.services.crosswordMessages?.takeBackApart();      // con una cuenta de profe se van sus clases
      ctx.services.tableRooms?.groupChanged();
      ctx.services.clan?.afterDelete(clans);
      for (const conn of [...ctx.gateway.connectionsOfUser(userId)]) conn.close(ctx.gateway.CLOSE_CODES.KICKED, 'account_deleted');
      if (soldPacks) ctx.services.control.announce();
    }
    return { deleted };
  }

  return { exportUser, deleteUser, remainingRows, userTables: () => userTables(db) };
}
