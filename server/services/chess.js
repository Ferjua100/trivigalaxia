// Clásicos · AJEDREZ (docs/AJEDREZ.md §8 a §10): las partidas guardadas, lo aprendido, sus contadores y lo que ve el profe. Las monedas de una partida
// las paga services/classics.js, que es quien llama a las cuatro primeras; las mesas están en realtime/tables-lib/ y las reglas, en shared/clasicos/ajedrez/.
//
// Para classics.settle, dentro de su transacción y con la fila de classic_games recién puesta (por eso nada de aquí se hace dos veces):
//   rivalOf(person, match) → id | null     con quién jugaba, aunque se haya ido o casi no haya jugado
//   ended(reason)                          ¿es una partida acabada? Guardarla para otro día se cobra, pero no cuenta para los logros
//   record(person, match)                  a «Partidas». A quien sale a secas le llega sola la suya, con `left` y antes de que acabe
//   counts(person, match, paid) → { chess: { … } }     lo que suma en los logros una partida de verdad y acabada
// Para las mesas: shared(userId, rivalId, moves)     ¿tienen las dos personas guardada esa partida, una con la otra?
// Para el torneo (docs/TORNEO-AJEDREZ.md §6.4): correct({ gameId, white, black, won, reason? })     el docente ha cambiado un resultado: «ganada» o «perdida» en Partidas. Sin monedas
// Para las pantallas (routes/chess.js):
//   content() → texto JSON { groups, lessons, batch, mate, cometela }, o null si este servidor no lo tiene
//   mine(user) · stats(userId) (también en el perfil) · game(userId, gameId) · review(userId, gameId) · learn(userId, item, answers)
//   group(teacherId, groupId, days)        «Ajedrez» en Seguimiento: ni resultados, ni con quién, ni las partidas
//
// Contadores: cl:chess:{games,ended,mates,castle,promos,minor,ep,reviewed,lessons,puzzles}. `games` y `ended` (con las cortitas) los suma classics.settle, como en los demás juegos; los dos
// últimos son copia de lo que hay en chess_learned, que es quien manda.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { solves } from '../../shared/clasicos/ajedrez/aprender.js';
import { ENDS, LIMITS } from '../../shared/clasicos/ajedrez/opciones.js';
import { PRIZES } from '../../shared/clasicos/premios.js';
import { addDays, gameDay, toIso } from '../lib/dates.js';
import { errors } from '../lib/errors.js';
import { emptyRewards, mergeRewards } from './rewards.js';

const SHOWN = 20;
const MIN_PLIES = 2;                   // con menos no hay partida que guardar ni que seguir
const ANSWERS_BYTES = 4096;
const REASON = 'classics';
const ALWAYS = '0000-00-00';
const HERE = fileURLToPath(new URL('../../content', import.meta.url));
const ENDED = Object.keys(ENDS).filter((reason) => ENDS[reason].counts);

/** Las lecciones y los retos. La carpeta de contenido puede ser otra (las pruebas): entonces valen los del juego. null: no se pueden leer. */
function readContent(dir, log) {
  try {
    const from = [dir, HERE].map((one) => join(one, 'ajedrez')).find((one) => existsSync(one)), read = (file) => JSON.parse(readFileSync(join(from, file), 'utf8'));
    const { groups, lessons } = read('lecciones.json'), { batch, mate, cometela } = read('retos.json');
    return { groups, lessons, batch, mate, cometela };
  } catch (err) {
    log.error('ajedrez: no se han podido leer las lecciones y los retos:', err);
    return null;
  }
}

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, config: any, log: any, services: any }} ctx */
export default function createChessService(ctx) {
  const { db } = ctx;
  const sql = {
    add: db.prepare(`INSERT INTO chess_games (user_id, game_id, ended_at, rival_id, color, result, reason, time, help, plies, moves)
      VALUES (@userId, @gameId, @endedAt, @rival, @color, @result, @reason, @time, @help, @plies, @moves) ON CONFLICT (user_id, game_id) DO NOTHING`),
    // la que se estaba siguiendo: con la misma persona y con las jugadas de las que ha salido esta
    followed: db.prepare("DELETE FROM chess_games WHERE user_id = @userId AND result = 'open' AND rival_id IS @rival AND moves = @from"),
    // las guardadas, que se pueden seguir, van aparte de las acabadas: jugar otras no las quita. Entre todas, las `kept` últimas
    trimOpen: db.prepare("DELETE FROM chess_games WHERE user_id = @userId AND result = 'open' AND game_id NOT IN (SELECT game_id FROM chess_games WHERE user_id = @userId AND result = 'open' ORDER BY ended_at DESC, game_id = @gameId DESC LIMIT @open)"),
    trim: db.prepare("DELETE FROM chess_games WHERE user_id = @userId AND result <> 'open' AND game_id NOT IN (SELECT game_id FROM chess_games WHERE user_id = @userId ORDER BY result = 'open' DESC, ended_at DESC, game_id = @gameId DESC LIMIT @kept)"),
    shared: db.prepare("SELECT COUNT(DISTINCT user_id) FROM chess_games WHERE result = 'open' AND moves = @moves AND ((user_id = @a AND rival_id = @b) OR (user_id = @b AND rival_id = @a))").pluck(),
    list: db.prepare(`SELECT g.game_id AS id, g.ended_at AS endedAt, g.rival_id AS rivalId, u.username AS rivalName, g.color, g.result, g.reason, g.time, g.help, g.plies, g.reviewed
      FROM chess_games g LEFT JOIN users u ON u.id = g.rival_id WHERE g.user_id = ? AND (g.result = 'open') = ? ORDER BY g.ended_at DESC, g.game_id LIMIT ?`),
    one: db.prepare(`SELECT g.game_id AS id, g.ended_at AS endedAt, g.rival_id AS rivalId, u.username AS rivalName, g.color, g.result, g.reason, g.time, g.help, g.plies, g.reviewed, g.moves
      FROM chess_games g LEFT JOIN users u ON u.id = g.rival_id WHERE g.user_id = ? AND g.game_id = ?`),
    review: db.prepare('UPDATE chess_games SET reviewed = 1 WHERE user_id = ? AND game_id = ? AND reviewed = 0'),
    // una guardada para seguir no tiene resultado que corregir
    correct: db.prepare("UPDATE chess_games SET result = @result, reason = @reason WHERE user_id = @userId AND game_id = @gameId AND result <> 'open' AND (result <> @result OR reason <> @reason)"),
    learned: db.prepare('SELECT item FROM chess_learned WHERE user_id = ? ORDER BY at, item').pluck(),
    learn: db.prepare('INSERT INTO chess_learned (user_id, item, at) VALUES (?, ?, ?) ON CONFLICT (user_id, item) DO NOTHING'),
    learnedInGroup: db.prepare('SELECT l.user_id AS userId, l.item FROM class_group_members m JOIN chess_learned l ON l.user_id = m.user_id AND l.at >= m.joined_at WHERE m.group_id = ?'),
    // de classic_games, que guarda más que chess_games. Irse a mitad no es acabarla
    gamesInGroup: db.prepare(`SELECT g.user_id AS userId, COUNT(*) AS games FROM class_group_members m JOIN classic_games g ON g.user_id = m.user_id AND g.day >= MAX(m.joined_day, @from)
      WHERE m.group_id = @groupId AND g.game = 'chess' AND g.reason IN (${ENDED.map((reason) => `'${reason}'`).join(', ')}) GROUP BY g.user_id`),
  };
  const book = readContent(ctx.config.CONTENT_DIR, ctx.log), text = book && JSON.stringify(book);
  /** id → { kind: 'lesson'|'mate'|'cometela', steps }. Un reto es un paso que no dice de qué clase es: lo dice su lista. */
  const items = new Map(book ? [
    ...book.lessons.map(({ id, steps }) => [id, { kind: 'lesson', steps }]),
    ...book.mate.map((step) => [step.id, { kind: 'mate', steps: [{ ...step, kind: 'mate' }] }]),
    ...book.cometela.map((step) => [step.id, { kind: 'cometela', steps: [{ ...step, kind: 'take' }] }]),
  ] : []);
  const howMany = (list) => { const n = { lesson: 0, mate: 0, cometela: 0 }; for (const item of list) if (items.has(item)) n[items.get(item).kind]++; return n; };

  // ───────── una partida que acaba ─────────

  const ended = (reason) => ENDED.includes(reason);
  function rivalOf({ userId }, { table = [] }) {
    const rival = table.find((p) => p.userId !== userId && Number.isInteger(p.userId))?.userId ?? null;
    return rival !== null && ctx.services.users.getById(rival) ? rival : null;
  }
  /** Cómo se guarda; null: no se guarda. Quien se va a secas ha perdido, si ya habían empezado (con la misma cuenta que el adaptador: lo de hoy). */
  function resultOf({ left, seat }, { reason, winners, table = [] }) {
    if (left) return table.reduce((n, p) => n + (p.acts ?? 0), 0) >= MIN_PLIES ? 'lost' : null;
    if (ENDS[reason]?.again) return 'open';
    if (!ended(reason)) return null;
    return !winners.length ? 'draw' : winners.includes(seat) ? 'won' : 'lost';
  }
  function record(person, match) {
    const { userId, left = false, record: game } = person, result = resultOf(person, match);
    if (!game || !result || game.plies < MIN_PLIES) return;
    const rival = rivalOf(person, match), { moves, color, time, help, plies, from = null } = game, { gameId, endedAt } = match;
    if (from) sql.followed.run({ userId, rival, from });
    sql.add.run({ userId, gameId, endedAt, rival, color, result, reason: left ? 'gone' : match.reason, time, help: Number(help), plies, moves });
    sql.trimOpen.run({ userId, gameId, open: LIMITS.open });
    sql.trim.run({ userId, gameId, kept: LIMITS.kept });
  }
  /** Un mate pactado no cuenta: solo si la victoria se ha pagado o si no se paga por ser ya la sexta del día. */
  function counts({ userId, counts: did = {} }, match, paid) {
    const chess = { mates: paid.win || paid.why === 'wins' ? did.mate ?? 0 : 0, castle: did.castle ?? 0, promos: did.promos ?? 0, minor: did.minor ?? 0, ep: did.ep ?? 0 };
    for (const [key, n] of Object.entries(chess)) if (n > 0) ctx.services.activity.incrCounter(userId, `cl:chess:${key}`, n);
    return { chess };
  }

  /**
   * El docente ha cambiado el resultado de una partida de su torneo ya acabada (docs/TORNEO-AJEDREZ.md §6.4): «ganada», «perdida» o tablas en Partidas de
   * las dos personas, y en classic_games. Las monedas, los contadores y los logros NO se tocan, ni para dar ni para quitar.
   * @param {{ gameId: string, white: number|null, black: number|null, won: 'w'|'b'|'draw', reason?: string }} o reason: de serie, la de ENDS para un resultado puesto por el docente
   * @returns {{ changed: number }} filas de Partidas cambiadas (0: no estaban guardadas, o ya decían eso)
   */
  function correct({ gameId, white, black, won, reason = won === 'draw' ? 'hostDraw' : 'host' }) {
    if (typeof gameId !== 'string' || !gameId || !['w', 'b', 'draw'].includes(won) || !ENDS[reason]?.counts) throw errors.validation('Ese resultado no vale.', { field: 'won' });
    return ctx.tx(() => {
      let changed = 0;
      for (const [userId, color] of [[white, 'w'], [black, 'b']]) {
        if (!Number.isInteger(userId)) continue;
        const result = won === 'draw' ? 'draw' : won === color ? 'won' : 'lost';
        changed += sql.correct.run({ userId, gameId, result, reason }).changes;
        ctx.services.classics.correct?.(userId, gameId, { won: result === 'won', reason });
      }
      return { changed };
    });
  }

  // ───────── lo que ve cada cual ─────────

  const view = ({ endedAt, rivalId, rivalName, help, reviewed, ...row }) => ({ ...row, endedAt: toIso(endedAt), rival: rivalId === null ? null : { id: rivalId, name: rivalName }, help: help === 1, reviewed: reviewed === 1 });
  /** Partidas terminadas, lecciones y retos. Nada de ganadas ni perdidas: también lo ven sus amistades. */
  function stats(userId) {
    const { lesson, mate, cometela } = howMany(sql.learned.all(userId));
    return { games: ctx.services.activity.getCounter(userId, 'cl:chess:games'), lessons: lesson, mates: mate, takes: cometela };
  }
  const shared = (userId, rivalId, moves) => sql.shared.get({ a: userId, b: rivalId, moves }) === 2;
  /** GET /api/classics/chess/me: TODAS las guardadas (si no, no habría manera de seguirlas) y las últimas acabadas, por fecha. `stats.games`, todas las acabadas, también las cortitas: están en la lista. */
  function mine({ id }) {
    const open = sql.list.all(id, 1, LIMITS.open), done = sql.list.all(id, 0, SHOWN);
    return { games: [...open, ...done].sort((a, b) => b.endedAt - a.endedAt).map(view), open: open.length, learned: sql.learned.all(id), stats: { ...stats(id), games: ctx.services.activity.getCounter(id, 'cl:chess:ended') } };
  }
  function game(userId, gameId) {
    const row = sql.one.get(userId, gameId);
    if (!row) throw errors.notFound('Esa partida ya no está guardada.');
    return view(row);
  }
  /** Ha llegado al final repasándola. */
  function review(userId, gameId) {
    return ctx.tx(() => {
      game(userId, gameId);
      const first = sql.review.run(userId, gameId).changes > 0;
      if (first) { ctx.services.activity.incrCounter(userId, 'cl:chess:reviewed'); ctx.services.achievements?.evaluateAll(userId); }
      return { first };
    });
  }

  // ───────── lecciones y retos ─────────

  /** `answers`: una lista por paso. Se rehace entera aquí: lo que diga el navegador no vale. */
  function solved(steps, answers) {
    if (!Array.isArray(answers) || answers.length !== steps.length || JSON.stringify(answers).length > ANSWERS_BYTES) return false;
    return steps.every((step, i) => solves(step, answers[i]));
  }
  function learn(userId, item, answers) {
    const what = items.get(item);
    if (!what) throw errors.notFound('Esa lección o ese reto no existe.');
    if (!solved(what.steps, answers)) throw errors.validation('Todavía no está resuelto. ¡Prueba otra vez!', { field: 'answers' });
    return ctx.tx(() => {
      if (!sql.learn.run(userId, item, ctx.now()).changes) return { first: false, rewards: emptyRewards() };
      const { lesson, mate, cometela } = howMany(sql.learned.all(userId)), { activity, achievements, rewards, emotes } = ctx.services;
      const paid = rewards.grant(userId, { ...(what.kind === 'lesson' ? PRIZES.chess.lesson : PRIZES.chess.puzzle) }, { reason: REASON, gameCoins: true });
      activity.maxCounter(userId, 'cl:chess:lessons', lesson);
      activity.maxCounter(userId, 'cl:chess:puzzles', mate + cometela);
      const learnt = ctx.services.events.emit('chess_learn', userId, { kind: what.kind, item, n: { lesson, mate, cometela }[what.kind] });
      return { first: true, rewards: mergeRewards(paid, learnt, achievements?.evaluateAll(userId), emotes?.earned(userId)) };
    });
  }

  // ───────── el profe ─────────

  /** Lo de cada cual, por orden alfabético, desde que entró en la clase; `lessons`: cuánta gente ha hecho cada una. Solo las partidas son del periodo. */
  function group(teacherId, groupId, days) {
    const { groups } = ctx.services;
    groups.requireOwned(teacherId, groupId);
    const from = days === 'all' ? null : addDays(gameDay(ctx.now()), 1 - days), done = new Map();
    for (const { userId, item } of sql.learnedInGroup.all(groupId)) { if (!done.has(userId)) done.set(userId, []); done.get(userId).push(item); }
    const games = new Map(sql.gamesInGroup.all({ groupId, from: from ?? ALWAYS }).map((row) => [row.userId, row.games])), all = [...done.values()].flat();
    return {
      days, from,
      lessons: (book?.lessons ?? []).map(({ id, title }) => ({ id, title, people: all.filter((item) => item === id).length })),
      members: groups.members(groupId).map(({ userId, alias, username }) => {
        const { lesson, mate, cometela } = howMany(done.get(userId) ?? []);
        return { id: userId, name: alias || username, lessons: lesson, mate, cometela, games: games.get(userId) ?? 0 };
      }),
    };
  }

  return { rivalOf, ended, record, counts, correct, shared, content: () => text, mine, stats, game, review, learn, group };
}
