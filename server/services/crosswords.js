// Crucigramas en solitario (docs/CRUCIGRAMAS.md §6.4 y §6.5): mapas, niveles, diario, jugadas y lo que paga terminar uno.
//
// Una «jugada» (`play`) es el tablero de un jugador: 'pirata-07', 'd-2027-01-15', 's-123' (uno que le envía un amigo), 'g-pirata' (el
// gigante de ese mapa) o 'x-pirata-07' (pirata-07 en experto). Estos dos son aparte y voluntarios (§13): nada del camino normal los mira. Se guarda
// en cada comprobación, en la misma transacción que cobra; por eso seguir en otro ordenador es abrir la misma jugada. Todas las
// peticiones valen para repetirlas: sobre algo ya hecho no pasa nada y se devuelve la vista al día.
// La solución está en crosswordContent y nunca sale de aquí: lo que ve el jugador es siempre boardView().
import {
  CROSSWORDS, CROSSWORD_MAPS, CROSSWORD_PRIZES, EXPERT_PRIZES, GIANT_PRIZES, HELP_SOURCES, allowsHelps, clueLevel, crosswordPrize, dailyPuzzleId, doneToOpenMap, earnsPrize,
  expertPuzzleId, giantFrame, giantPuzzleId, mapOpen, mapPuzzleId, missingForExtras, parsePuzzleId, secretPrize, zoneOf, zoneOpen,
} from '../../shared/crosswords.js';
import { parseJson } from '../db/index.js';
import { boardDone, boardFits, boardStars, boardView, giftsAt, hasOther, helpBlocked, newBoard, ownRows, trySecret, tryWord, useHelp } from '../lib/crosswordBoard.js';
import { addDays, gameDay, monthOf } from '../lib/dates.js';
import { errors } from '../lib/errors.js';
import { createRng } from '../lib/rng.js';
import { v } from '../lib/validate.js';
import { ASSIGNMENTS } from '../../shared/assignments.js';
import { playingView } from './assignments/play.js';
import { reasonError } from './groups/common.js';
import { mergeRewards } from './rewards.js';

const SENT_PLAY = /^s-([1-9]\d{0,14})$/;
const TASK_PLAY = /^h-([1-9]\d{0,14})$/;       // el de unos deberes nuevos (docs/DEBERES.md §8.3): el número es el de la parada
const ME = 'me';
const SENT_PAID_KEY = 'cw:sent_paid';      // user_kv: { day, n } envíos de amigos que han pagado hoy
const RESUME_LOOK = 12;                    // jugadas a medias que se miran para ofrecer «Seguir»
// «A medias» es que hay algo hecho (una fila, un intento o una ayuda): abrir uno y salir no cuenta.
const WRITTEN = `(state GLOB '*"by":"*' OR state GLOB '*"tries":[1-9]*' OR state GLOB '*"helps":[1-9]*')`;
const ZONES = Array.from({ length: CROSSWORDS.zones }, (_, i) => i + 1);
const LEVELS = Array.from({ length: CROSSWORDS.perMap }, (_, i) => i + 1);

const gone = () => errors.notFound('Ese crucigrama no existe o ya no está.');
const left = (n) => (n === 1 ? 'Te falta 1 crucigrama' : `Te faltan ${n} crucigramas`);

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, log: any, registry: any, services: any }} ctx */
export default function createCrosswordsService(ctx) {
  const { db } = ctx;
  const content = ctx.services.crosswordContent;
  const maps = CROSSWORD_MAPS.filter((map) => content.maps.includes(map.id));
  const COLUMNS = 'play, puzzle, state, stars, paid_stars AS paidStars, paid, on_time AS onTime, times_done AS timesDone, result, updated_at AS updatedAt';
  const STARTED = `state IS NOT NULL AND (stars > 0 OR ${WRITTEN}) AS started`;
  const sql = {
    get: db.prepare(`SELECT ${COLUMNS}, ${STARTED} FROM crossword_plays WHERE user_id = ? AND play = ?`),
    insert: db.prepare('INSERT INTO crossword_plays (user_id, play, puzzle, state, created_at, updated_at) VALUES (@userId, @play, @puzzle, @state, @now, @now)'),
    state: db.prepare('UPDATE crossword_plays SET state = ?, updated_at = ? WHERE user_id = ? AND play = ?'),
    finish: db.prepare(`UPDATE crossword_plays SET state = NULL, stars = @stars, paid = @paid, paid_stars = @paidStars, on_time = @onTime, times_done = times_done + 1,
      done_day = COALESCE(done_day, @day), updated_at = @now WHERE user_id = @userId AND play = @play`),
    finishTask: db.prepare('UPDATE crossword_plays SET state = NULL, times_done = times_done + 1, done_day = COALESCE(done_day, @day), result = @result, updated_at = @now WHERE user_id = @userId AND play = @play'),
    result: db.prepare('UPDATE crossword_plays SET result = ? WHERE user_id = ? AND play = ?'),
    levels: db.prepare(`SELECT play, stars, ${STARTED} FROM crossword_plays WHERE user_id = ? AND play GLOB '[a-z][a-z]*-[0-9][0-9]'`),
    extras: db.prepare(`SELECT play, stars, ${STARTED} FROM crossword_plays WHERE user_id = ? AND (play GLOB 'g-*' OR play GLOB 'x-*')`),
    dailies: db.prepare(`SELECT play, stars, on_time AS onTime, ${STARTED} FROM crossword_plays WHERE user_id = ? AND play BETWEEN ? AND ?`),
    onTime: db.prepare("SELECT substr(play, 3) FROM crossword_plays WHERE user_id = ? AND play BETWEEN 'd-0' AND 'd-9~' AND on_time = 1 ORDER BY play DESC").pluck(),
    dailyChests: db.prepare("SELECT COUNT(*) FROM crossword_help_log WHERE user_id = ? AND source = 'streak'").pluck(),
    doneElsewhere: db.prepare('SELECT 1 FROM crossword_plays WHERE user_id = ? AND puzzle = ? AND play <> ? AND stars > 0'),
    donePuzzle: db.prepare('SELECT 1 FROM crossword_plays WHERE user_id = ? AND puzzle = ? AND stars > 0'),
    started: db.prepare(`SELECT ${COLUMNS} FROM crossword_plays WHERE user_id = ? AND state IS NOT NULL AND ${WRITTEN} ORDER BY updated_at DESC LIMIT ${RESUME_LOOK}`),
  };

  const today = () => gameDay(ctx.now());
  const imageOf = (ref) => { const { image } = ctx.services.images.fields({ img: ref, alt: 'Dibujo de la pista' }); return image?.src ? image : null; };

  // ───────────────────────── lo que lleva hecho ─────────────────────────

  /** Sus mapas: { all, done, stars, maps: Map(id → { levels: Map(n → { stars, started }), zones: [n×4], done, stars }) }. `all`: lo tiene todo abierto (services/access.js). */
  function progressOf(userId) {
    const byMap = new Map(CROSSWORD_MAPS.map((map) => [map.id, { levels: new Map(), zones: ZONES.map(() => 0), done: 0, stars: 0 }]));
    const out = { all: ctx.services.access.opensAll(userId), done: 0, stars: 0, maps: byMap };
    for (const row of sql.levels.all(userId)) {
      const where = parsePuzzleId(row.play);
      if (!where) continue;
      const map = byMap.get(where.map);
      map.levels.set(where.n, { stars: row.stars, started: Boolean(row.started) });
      if (!row.stars) continue;
      map.zones[where.zone - 1] += 1;
      map.done += 1; map.stars += row.stars;
      out.done += 1; out.stars += row.stars;
    }
    return out;
  }

  /** Sus gigantes y sus coronas (§13), aparte de lo demás: { giants: Map(mapa → { stars, started }), experts: Map(mapa → Map(n → { crown, started })) }. */
  function extrasOf(userId) {
    const out = { giants: new Map(), experts: new Map(CROSSWORD_MAPS.map((map) => [map.id, new Map()])) };
    for (const { play, stars, started } of sql.extras.all(userId)) {
      const where = parsePuzzleId(play);
      if (where?.kind === 'giant') out.giants.set(where.map, { stars, started: Boolean(started) });
      if (where?.kind === 'expert') out.experts.get(where.map).set(where.n, { crown: stars > 0, started: Boolean(started) });
    }
    return out;
  }
  const crownsIn = (levels) => [...levels.values()].filter(({ crown }) => crown).length;

  function mapView({ id, order }, progress, extras) {
    const { all } = progress, { done, stars, zones } = progress.maps.get(id), { field } = ctx.services.access;
    const own = mapOpen(order, progress.done), lacking = missingForExtras(done), missing = all ? 0 : lacking;
    const { stars: giantStars = 0, started = false } = extras.giants.get(id) ?? {};
    return {
      id, order, ...field('open', own, all), missing: all ? 0 : Math.max(0, doneToOpenMap(order) - progress.done), done, stars,
      zones: own || all ? ZONES.map((zone) => ({ zone, ...field('open', own && zoneOpen(zone, zones), all), done: zones[zone - 1] })) : [],
      // null: ese mapa todavía no lo tiene escrito, y no se enseña ni cerrado
      giant: content.hasGiant(id) ? { play: giantPuzzleId(id), ...field('open', lacking === 0, all), started, stars: giantStars, missing } : null,
      expert: content.hasExpert(id) ? { ...field('open', lacking === 0, all), crowns: crownsIn(extras.experts.get(id)), missing } : null,
    };
  }

  /** Lanza 'locked' si ese crucigrama (de mapa, diario, gigante o de experto) aún no está abierto para el jugador. */
  function assertOpen(userId, where) {
    if (where.kind === 'daily') {
      if (where.day > today()) throw errors.locked('Ese crucigrama todavía no ha llegado. ¡Vuelve ese día!', { reason: 'not_yet' });
      return;
    }
    const closed = whyClosed(where, progressOf(userId));
    if (closed) throw closed;
  }

  /** El error 'locked' de un crucigrama que se abre jugando (los del día, no), o null si con ese progreso está abierto. */
  function whyClosed(where, progress) {
    if (progress.all || where.kind === 'daily') return null;
    if (where.kind === 'giant' || where.kind === 'expert') {
      const missing = missingForExtras(progress.maps.get(where.map).done);
      return missing ? errors.locked(`${left(missing)} para abrir ${where.kind === 'giant' ? 'el gigante' : 'el nivel experto'}.`, { reason: where.kind, missing }) : null;
    }
    const { order } = CROSSWORD_MAPS.find((map) => map.id === where.map);
    const missing = doneToOpenMap(order) - progress.done;
    if (missing > 0) return errors.locked(`${left(missing)} para abrir este mapa.`, { reason: 'map', missing });
    const { zones } = progress.maps.get(where.map);
    if (zoneOpen(where.zone, zones)) return null;
    const lacking = zones.slice(0, where.zone - 1).reduce((sum, n) => sum + Math.max(0, CROSSWORDS.donePerZone - n), 0);
    return errors.locked(`${left(lacking)} para abrir esta zona.`, { reason: 'zone', missing: lacking });
  }

  /** El siguiente abierto y sin terminar de ese mapa, después de `n` (y si no queda, desde el principio); null si no hay. */
  function nextLevel(map, n, { all, maps: byMap }) {
    const { levels, zones } = byMap.get(map);
    const next = after(n).find((level) => !levels.get(level)?.stars && (all || zoneOpen(zoneOf(level), zones)));
    return next ? mapPuzzleId(map, next) : null;
  }
  /** Los niveles de un mapa a partir del siguiente a `n`, dando la vuelta. */
  const after = (n) => LEVELS.map((_, i) => ((n + i) % CROSSWORDS.perMap) + 1);
  /** El siguiente de experto sin corona, igual; null si las tiene todas. */
  function nextCrown(map, n, levels) {
    const next = after(n).find((level) => !levels.get(level)?.crown);
    return next ? expertPuzzleId(map, next) : null;
  }

  /**
   * Lo que lleva con el crucigrama del día. Solo cuentan los hechos en su día.
   *   total: cuántos, sean o no días seguidos: de ahí salen el cofre y el logro «Cita diaria»
   *   sinceChest: los que lleva para el próximo cofre. A los hechos se les quitan los que pagaron cada cofre que ya ha tenido (lo apunta
   *     la ayuda que lo acompaña), así que quien los cobró por días seguidos no los cobra otra vez, y lo que llevaba le vale.
   *   streak: { current, best } los seguidos, hasta hoy (o hasta ayer, si el de hoy está por hacer). Solo los pide Tinta (services/guides.js).
   */
  function dailyRun(userId) {
    const days = sql.onTime.all(userId);
    let day = today();
    if (days[0] !== day) day = addDays(day, -1);
    let current = 0;
    while (days[current] === day) { current += 1; day = addDays(day, -1); }
    return {
      total: days.length, sinceChest: days.length - sql.dailyChests.get(userId) * CROSSWORDS.dailyStreakEvery,
      streak: { current, best: Math.max(current, ctx.services.activity.getCounter(userId, 'cw:daily_best')) },
    };
  }
  /** Lo mismo, para la pantalla. `nextChestIn`: los que faltan para el cofre, contando el de hoy si está por hacer. */
  function dailyProgress(userId) {
    const { total, sinceChest, streak } = dailyRun(userId);
    return { total, nextChestIn: Math.max(1, CROSSWORDS.dailyStreakEvery - sinceChest), streak };
  }

  const statusOf = (row) => (row?.stars ? 'done' : row?.started ? 'started' : 'todo');

  /** El de hoy: { play, day, map, status, stars, total, nextChestIn, streak }; null si ese día no hay ninguno. */
  function dailyView(userId) {
    const day = today();
    const puzzle = content.get(dailyPuzzleId(day));
    if (!puzzle) return null;
    const row = sql.get.get(userId, puzzle.id);
    return { play: puzzle.id, day, map: puzzle.map, status: statusOf(row), stars: row?.stars ?? 0, ...dailyProgress(userId) };
  }

  /** Lo último que dejó a medias y todavía puede seguir; null si nada. */
  function resumeView(userId, progress) {
    for (const row of sql.started.all(userId)) {
      const where = parsePuzzleId(row.puzzle), puzzle = content.get(row.puzzle);
      const board = parseJson(row.state);
      if (!puzzle || !boardFits(puzzle, board)) continue;
      const sent = SENT_PLAY.exec(row.play);
      if (sent ? !ctx.services.crosswordSends?.forPlay(userId, Number(sent[1])) : whyClosed(where, progress)) continue;
      return {
        play: row.play, kind: sent ? 'sent' : where.kind, message: where.kind === 'message', map: puzzle.map, n: puzzle.n, day: where.day ?? null,
        rowsDone: board.rows.filter((r) => r.by !== null).length, rows: puzzle.rows.length,
      };
    }
    return null;
  }

  /** Lo mismo, para el mapa de juegos (docs/MAPA-JUEGOS.md §2). Va en cada GET /api/me: sin nada empezado, solo mira eso. */
  const halfDone = (userId) => (content.available && sql.started.get(userId) ? resumeView(userId, progressOf(userId)) : null);

  // ───────────────────────── resúmenes ─────────────────────────

  function assertReady() {
    if (!content.available) throw errors.notFound('Los crucigramas no están disponibles.');
  }
  function assertOn() {
    assertReady();
    ctx.services.control.assertMode('crosswords');
  }

  /** GET /api/crosswords: el inicio de Crucigramas y sus mapas. */
  function summary(user) {
    assertOn();
    const { control, crosswordHelps, crosswordSends } = ctx.services;
    const progress = progressOf(user.id), extras = extrasOf(user.id);
    return {
      clues: clueLevel(user.grade, user.settings.crosswordClues), done: progress.done, stars: progress.stars,
      daily: dailyView(user.id), resume: resumeView(user.id, progress), maps: maps.map((map) => mapView(map, progress, extras)),
      bag: crosswordHelps.bag(user.id), bar: crosswordHelps.bar(user.id), sends: crosswordSends?.countNews(user.id) ?? 0,
      online: { on: control.isModeOn('crosswords-online'), canRooms: user.onlinePermission !== 'off', canQuick: user.onlinePermission === 'all' },
    };
  }

  /** GET /api/crosswords/maps/:map. */
  function mapLevels(user, id) {
    assertOn();
    const map = maps.find((m) => m.id === id);
    if (!map) throw errors.notFound('Ese mapa no existe.');
    const progress = progressOf(user.id), extras = extrasOf(user.id);
    const view = mapView(map, progress, extras);
    const { levels } = progress.maps.get(id), crowns = extras.experts.get(id);
    return {
      map: view,
      levels: LEVELS.map((n) => {
        const zone = zoneOf(n), level = levels.get(n), { crown = false, started = false } = crowns.get(n) ?? {};
        return {
          play: mapPuzzleId(id, n), n, zone, rows: content.get(mapPuzzleId(id, n)).rows.length, open: view.open && view.zones[zone - 1].open, stars: level?.stars ?? 0, started: level?.started ?? false,
          expert: view.expert?.open ? { play: expertPuzzleId(id, n), crown, started } : null,
        };
      }),
    };
  }

  /** GET /api/crosswords/daily: el calendario de un mes, solo hasta hoy. */
  function calendar(user, month) {
    assertOn();
    const day = today(), thisMonth = monthOf(day), { start } = content.daily, shown = month ?? thisMonth;
    if (shown > thisMonth) throw errors.locked('Ese mes todavía no ha llegado.', { reason: 'not_yet' });
    if (shown < monthOf(start) && shown !== thisMonth) throw errors.notFound('Ese mes no hay crucigramas.');
    const rows = new Map(sql.dailies.all(user.id, `d-${shown}-01`, `d-${shown}-31`).map((row) => [row.play, row]));
    const days = [];
    for (let d = `${shown}-01`; monthOf(d) === shown && d <= day; d = addDays(d, 1)) {
      const puzzle = content.get(dailyPuzzleId(d));
      if (!puzzle) continue;
      const row = rows.get(puzzle.id);
      days.push({ day: d, play: puzzle.id, map: puzzle.map, stars: row?.stars ?? 0, onTime: Boolean(row?.onTime), started: Boolean(row?.started) });
    }
    const prev = monthOf(addDays(`${shown}-01`, -1)), next = monthOf(addDays(`${shown}-28`, 7));
    return { today: day, month: shown, prev: prev >= monthOf(start) ? prev : null, next: next <= thisMonth ? next : null, ...dailyProgress(user.id), days };
  }

  // ───────────────────────── jugadas ─────────────────────────

  /**
   * De qué crucigrama es una jugada: { play, puzzle, kind: 'map'|'daily'|'sent'|'giant'|'expert', where, send, message: su envío, si es un mensaje secreto }. Un diario enviado se juega en su
   * 'd-…'. Lanza 'not_found' si no existe, o si es de un envío que ya no se puede jugar (salvo para ver uno terminado).
   */
  function locate(userId, play) {
    assertReady();
    if (TASK_PLAY.test(play)) return locateTask(userId, play);
    const sent = SENT_PLAY.exec(play);
    let send = null, id = play;
    if (sent) {
      send = ctx.services.crosswordSends?.forPlay(userId, Number(sent[1])) ?? null;
      const row = send ? null : sql.get.get(userId, play);
      if (!send && !(row && row.state === null)) throw gone();
      id = send?.puzzle ?? row.puzzle;
    }
    const where = parsePuzzleId(id);
    const message = where?.kind === 'message';              // un mensaje secreto solo se abre por su envío, nunca por su 'm-…'
    const puzzle = where && where.kind !== 'online' && (!message || sent) ? content.get(id) : null;
    if (!puzzle) throw gone();
    const kind = sent && (where.kind === 'map' || message) ? 'sent' : where.kind;
    return { play: kind === 'sent' ? play : id, puzzle, kind, where, send, message: message ? Number(sent[1]) : null };
  }

  /** Un tablero entero, para enseñar uno terminado cuyo crucigrama ha cambiado después. */
  const solved = (puzzle, finished) => ({
    ...newBoard(puzzle), rows: puzzle.rows.map((row) => ({ cells: row.key, by: ME, tries: 0, removed: null })), helps: finished?.helps ?? 0, told: finished?.told ?? 0,
    secret: { known: true, by: finished?.guessed ? ME : null, hidden: 0, tries: 0 },
  });

  /** Lo guardado de una jugada: { board, over, last, renewed }. over = terminada y sin empezar otra vez; renewed = lo que había ya no sirve. */
  function load(row, puzzle) {
    if (row.state === null) {
      const saved = parseJson(row.result);
      return { board: boardFits(puzzle, saved?.board) ? saved.board : solved(puzzle, saved?.finished), over: true, last: saved?.finished ?? null, renewed: false };
    }
    const board = parseJson(row.state);
    const fits = boardFits(puzzle, board);
    return { board: fits ? board : newBoard(puzzle), over: false, last: null, renewed: !fits };
  }

  function save(userId, play, board) {
    sql.state.run(JSON.stringify(board), ctx.now(), userId, play);
    const task = TASK_PLAY.exec(play);
    if (task) ctx.services.assignments.play.crosswordProgress(userId, Number(task[1]), board.rows.filter((r) => r.by !== null).length);
  }

  /** PlayView (§6.4). `clues`: 'easy' | 'hard' para cambiar la pista solo en esta respuesta; en experto no hay más que una, y da igual. */
  function view(userId, at, row, { board, last, renewed }, clues) {
    if (at.task) return taskView(userId, at, { board, last, renewed });
    const { users, crosswordHelps } = ctx.services;
    const user = users.getById(userId);
    const { puzzle, kind } = at;
    const level = kind === 'expert' ? 'expert' : clues ?? clueLevel(user.grade, user.settings.crosswordClues);
    const shown = boardView(puzzle, board, { clues: level, image: imageOf });
    return {
      play: at.play, puzzle: puzzle.id, kind, map: puzzle.map, zone: puzzle.zone, n: puzzle.n, day: at.where.day ?? null, clues: level, renewed,
      board: shown, bag: crosswordHelps.bag(userId), secretPrize: kind === 'sent' || row.paid ? 0 : secretPrize(shown.secret.hidden, kind), coins: user.coins,
      best: { stars: row.stars, timesDone: row.timesDone }, sent: at.send && { id: at.send.id, from: at.send.from },
      message: at.message ? ctx.services.crosswordMessages.playInfo(user, at.message, at.send?.from, shown) : null,
      last: last && { ...last, wallet: users.getWallet(userId) },
    };
  }

  /** POST /api/crosswords/plays: crea la jugada o devuelve la que hay; con `again`, una terminada empieza de nuevo y conserva la marca. */
  function open(user, play, { again = false, clues } = {}) {
    if (TASK_PLAY.test(play)) return openTask(user, play, again);
    assertOn();
    return ctx.tx(() => {
      // Un día que aún no ha llegado (o un nivel cerrado) dice por qué, antes de mirar si existe.
      const asked = parsePuzzleId(play);
      if (asked?.kind === 'daily' && !sql.get.get(user.id, play)) assertOpen(user.id, asked);
      const at = locate(user.id, play);
      let row = sql.get.get(user.id, at.play);
      let renewed = false;
      // También con la jugada ya creada: quien ha dejado de ser profe vuelve a tener solo lo que ha abierto jugando.
      if (at.kind !== 'sent' && !(row && at.kind === 'daily')) assertOpen(user.id, at.where);
      if (!row) {
        sql.insert.run({ userId: user.id, play: at.play, puzzle: at.puzzle.id, state: JSON.stringify(newBoard(at.puzzle)), now: ctx.now() });
      } else if (row.state === null) {
        if (again && (at.kind !== 'sent' || at.send)) save(user.id, at.play, newBoard(at.puzzle));
      } else {
        const saved = load(row, at.puzzle);
        renewed = saved.renewed;
        if (renewed) save(user.id, at.play, saved.board);
      }
      row = sql.get.get(user.id, at.play);
      return view(user.id, at, row, { ...load(row, at.puzzle), renewed }, clues);
    });
  }

  /** GET /api/crosswords/plays/:play: la misma vista, sin crear ni guardar nada. */
  function get(user, play, { clues } = {}) {
    const at = locate(user.id, play);
    const row = sql.get.get(user.id, at.play);
    if (!row) throw gone();
    assertStillOpen(at, row);
    return view(user.id, at, row, load(row, at.puzzle), clues);
  }

  /**
   * Una acción sobre el tablero, entera en una transacción: `run(puzzle, board)` lo cambia y dice { status, cell?, changed }.
   * Si con ella se termina, se cobra ahí mismo. Sobre una jugada ya terminada no hace nada y devuelve su final.
   */
  function act(user, play, { type, row: r = null, over, renewed: skipped }, clues, run) {
    return ctx.tx(() => {
      const at = locate(user.id, play);
      let row = sql.get.get(user.id, at.play);
      if (!row) throw gone();
      assertStillOpen(at, row);
      if (type !== 'word' && !allowsHelps(at.puzzle.kind)) throw errors.conflict('En experto se juega sin ayudas.', { reason: 'expert' });
      if (r !== null) v.int(r, 'fila', { min: 0, max: at.puzzle.rows.length - 1, field: 'row' });
      let saved = load(row, at.puzzle);
      let done = { status: over };
      let finished = null;
      if (saved.renewed) {
        save(user.id, at.play, saved.board);
        done = { status: skipped };        // lo que mandaba era para el tablero de antes
      } else if (!saved.over) {
        done = run(at.puzzle, saved.board);
        if (done.changed && boardDone(saved.board)) finished = (at.task ? finishTask : finish)(user.id, at, row, saved.board);
        else if (done.changed) save(user.id, at.play, saved.board);
        row = sql.get.get(user.id, at.play);
        if (finished) saved = load(row, at.puzzle);
      }
      return { ...view(user.id, at, row, saved, clues), outcome: { type, status: done.status, row: r, cell: done.cell ?? null }, finished: finished && { ...finished, wallet: ctx.services.users.getWallet(user.id) } };
    });
  }

  /** Una fila escrita entera. */
  const word = (user, play, { row, word: text }, clues) => act(user, play, { type: 'word', row, over: 'done', renewed: 'length' }, clues, (puzzle, board) => {
    const { status } = tryWord(puzzle, board, row, text, ME);
    return { status, changed: status === 'right' || status === 'wrong' };
  });

  /** Una ayuda de las guardadas. `seen` = ayudas gastadas que veía el cliente en este tablero: si ya no es eso, no se gasta otra. */
  const help = (user, play, { kind, row, cell, seen }, clues) => (TASK_PLAY.test(play) ? gift(user, play, { kind, row, seen }) : act(user, play, { type: 'help', row, over: 'done', renewed: 'stale' }, clues, (puzzle, board) => {
    if (cell !== undefined) v.int(cell, 'casilla', { min: 0, max: puzzle.rows[row].key.length - 1, field: 'cell' });
    if (seen !== board.helps + board.told) return { status: 'stale' };
    const blocked = helpBlocked(puzzle, board, kind, row);
    if (blocked) return { status: blocked };
    ctx.services.crosswordHelps.spend(user.id, kind);
    return { status: 'used', changed: true, ...useHelp(puzzle, board, kind, row, { cell, rng: createRng() }) };
  }));

  /** Un intento de adivinar la palabra secreta. */
  const secret = (user, play, { word: text }, clues) => act(user, play, { type: 'secret', over: 'known', renewed: 'length' }, clues, (puzzle, board) => {
    const { status } = trySecret(puzzle, board, text, ME);
    return { status, changed: status === 'right' || status === 'wrong' };
  });

  // ───────────────────────── el de unos deberes (docs/DEBERES.md §4.4 y §8.3) ─────────────────────────
  // Su propio camino, de principio a fin: no pasa por el interruptor de Crucigramas, no toca su mapa, su bolsa, sus marcas ni sus contadores.

  function locateTask(userId, play) {
    const taskId = Number(TASK_PLAY.exec(play)[1]), task = ctx.services.assignments?.play.crosswordOf(userId, taskId);
    if (!task?.puzzle) throw gone();
    return { play, puzzle: task.puzzle, kind: 'task', where: {}, send: null, message: null, task };
  }
  /** Si le han puesto «Que los haga otra vez», lo que había ya no se puede tocar ni mirar: al abrirlo empieza de cero. */
  function assertStillOpen({ task }, row) {
    if (task && (row.state === null ? !task.started : !task.work)) throw reasonError('assignment_again', 'Tu profe te los ha vuelto a poner.');
  }

  function taskView(userId, { play, puzzle, task }, { board, last, renewed }) {
    const { users } = ctx.services;
    return {
      play, puzzle: puzzle.id, kind: 'task', map: puzzle.map, renewed, board: boardView(puzzle, board, { clues: task.clues, image: imageOf, task: true }), coins: users.getById(userId).coins,
      last: last && { ...last, wallet: users.getWallet(userId) },
      assignment: playingView(task.assignment, { answered: board.rows.filter((r) => r.by !== null).length, total: puzzle.rows.length }),
    };
  }

  /** Abrirlo, seguirlo o, si se deja, hacerlo otra vez. La fila del trabajo nace aquí. */
  const openTask = (user, play, again) => ctx.tx(() => {
    const at = locate(user.id, play), { task } = at, row = sql.get.get(user.id, play), fresh = { userId: user.id, play, puzzle: at.puzzle.id, now: ctx.now() };
    let renewed = false;
    if (!task.work && (!task.started || again)) {
      if (task.closed) throw reasonError('assignment_closed', 'Tu profe ya ha cerrado estos deberes. Lo que hiciste está guardado.');
      if (task.started && !task.repeatable) throw reasonError('assignment_done', '¡Esta parada ya está hecha!');
      ctx.services.assignments.play.openCrossword(user.id, task.assignment.taskId, { assignmentId: task.assignment.assignmentId, total: at.puzzle.rows.length, board: task.clues });
      if (!row) sql.insert.run({ ...fresh, state: JSON.stringify(newBoard(at.puzzle)) }); else save(user.id, play, newBoard(at.puzzle));
    } else if (!row) {
      sql.insert.run({ ...fresh, state: JSON.stringify(newBoard(at.puzzle)) });       // el trabajo está y el tablero no: se sigue con uno limpio
    } else if (task.work) {
      const saved = row.state === null ? null : load(row, at.puzzle);
      renewed = !saved || saved.renewed;
      if (renewed) save(user.id, play, newBoard(at.puzzle));
    }
    const now = sql.get.get(user.id, play);
    return taskView(user.id, at, { ...load(now, at.puzzle), renewed });
  });

  /** Lo que regala Lumi en una fila. `seen`, como en help(): el mismo toque dos veces no da dos letras. Pedir la otra pista no cuenta como fallo. */
  const gift = (user, play, { kind, row, seen }) => act(user, play, { type: 'help', row, over: 'done', renewed: 'stale' }, undefined, (puzzle, board) => {
    const state = board.rows[row];
    if (state.by !== null) return { status: 'done' };
    if (kind === 'clue' && !hasOther(puzzle.rows[row])) return { status: 'useless' };       // las palabras del docente llevan una sola pista
    if (kind === 'clue') { const isNew = !state.other; state.other = true; return { status: 'used', changed: isNew }; }
    if (seen !== board.helps + board.told) return { status: 'stale' };
    if (!giftsAt(puzzle, board, row)[kind]) throw reasonError('not_yet', 'Prueba un poco más: enseguida te ayudo.');
    if (kind === 'letter') state.letters = (state.letters ?? 0) + 1;
    return { status: 'used', changed: true, ...useHelp(puzzle, board, kind, row, { rng: createRng() }) };
  });

  /** Lo que guarda el trabajo (§5, assignment_work.result): solo lo ve su docente. */
  const resultOf = (puzzle, board) => ({
    stars: boardStars(board), rows: puzzle.rows.map(({ w }, i) => { const { tries, by, letters = 0, other = false } = board.rows[i]; return { row: i, word: w, tries, letters, told: by === 'lumi', other }; }),
  });

  /** Su final: por cada palabra no enseñada entera, la primera vez; y cierra la parada, todo en la transacción de act(). */
  function finishTask(userId, { play, puzzle, task }, row, board) {
    const rows = puzzle.rows.length, own = board.rows.filter(({ by }) => by !== 'lumi').length, { taskId } = task.assignment;
    const { finish, rewards: chest, first } = ctx.services.assignments.parts.finish.settle(userId, taskId, { correct: own, total: rows, result: resultOf(puzzle, board), secret: task.secret ? puzzle.secret?.w : undefined });
    const prize = crosswordPrize({ kind: 'task', tier: task.tier, rows, own });
    const got = ctx.services.assignments.play.pay(userId, first ? { coins: prize.gameCoins, xp: prize.xp + ASSIGNMENTS.stopXp } : {}, 'crossword');
    const rewards = mergeRewards(got.rewards, chest, ctx.services.events.emit('crossword_task', userId, { rows, own, first })), finished = {
      rows, own, helps: board.helps, told: board.told, guessed: board.secret.by !== null, first, coinsCapped: Boolean(rewards.coinsCapped), rewards,
      assignment: { ...finish, coins: got.coins, xp: got.xp, secret: finish.secret ?? null },
    };
    sql.finishTask.run({ userId, play, day: today(), now: ctx.now(), result: JSON.stringify({ board, finished }) });
    return finished;
  }

  // ───────────────────────── terminar ─────────────────────────

  /** Algo de otro servicio que no puede impedir que el crucigrama termine: si falla, se deshace solo lo suyo. */
  function safely(what, fallback, fn) {
    try {
      return db.transaction(fn)();
    } catch (err) {
      ctx.log.error(`crucigramas: ${what} ha fallado:`, err);
      return fallback;
    }
  }

  /** ¿Queda pago hoy por los que envían los amigos? */
  const sentPaidToday = (userId) => { const paid = ctx.services.users.getData(userId, SENT_PAID_KEY); return paid?.day === today() ? paid.n : 0; };

  /** Cierra la jugada: marca, premios, contadores, ayudas, misiones, logros y avisos a los amigos. Va dentro de la transacción de act(). */
  function finish(userId, at, row, board) {
    const { rewards, activity, events, users, crosswordHelps, crosswordSends } = ctx.services;
    const { puzzle, kind, play } = at;
    const day = today(), rows = puzzle.rows.length, own = ownRows(board, ME), stars = boardStars(board, puzzle.kind), guessed = board.secret.by !== null;
    const known = Boolean(sql.doneElsewhere.get(userId, puzzle.id, play));   // ya lo había hecho por otra vía: en su mapa o de un amigo
    // Un mensaje es un crucigrama nuevo cada vez: para que dos cuentas no puedan fabricarse sin fin, a la barra, las misiones y los
    // logros solo les cuentan los que caben en el tope de envíos que pagan, y si tienen el tamaño de uno de verdad.
    const counts = puzzle.kind !== 'message' || (sentPaidToday(userId) < CROSSWORDS.sentPaidPerDay && rows >= CROSSWORDS.secretMin);
    // El experto es el mismo crucigrama otra vez: no vuelve a contar para la barra, las misiones ni los logros del normal (§13.7).
    const expert = kind === 'expert';
    const first = row.timesDone === 0 && !known && counts && !expert;
    const isToday = kind === 'daily' && at.where.day === day;
    const onTime = isToday && row.timesDone === 0;
    const newStars = kind === 'sent' || expert ? 0 : Math.max(0, stars - row.stars);
    const before = kind === 'map' ? progressOf(userId) : null;
    const earned = earnsPrize({ rows, own });

    const prize = crosswordPrize({
      kind, tier: puzzle.tier, rows, own, stars, paidStars: row.paidStars, paid: Boolean(row.paid), secretHidden: guessed ? board.secret.hidden : 0,
      onTime: isToday, sentPaid: !known && sentPaidToday(userId) < CROSSWORDS.sentPaidPerDay,
    });
    sql.finish.run({ userId, play, stars: Math.max(row.stars, stars), paid: row.paid || earned ? 1 : 0, paidStars: prize.paidStars, onTime: row.onTime || onTime ? 1 : 0, day, now: ctx.now() });
    if (prize.parts.sent) users.setData(userId, SENT_PAID_KEY, { day, n: sentPaidToday(userId) + 1 });

    // Todo lo que da ayudas va aquí dentro, para poder enseñarlas juntas al final (también las de logros y envíos).
    const { value: out, won } = crosswordHelps.collect(userId, () => {
      let got = mergeRewards(
        rewards.grant(userId, { coins: prize.gameCoins, xp: prize.xp }, { reason: 'crossword', gameCoins: true }),
        prize.bonusCoins ? rewards.grant(userId, { coins: prize.bonusCoins }, { reason: 'crossword_daily' }) : null,
      );
      const parts = { ...prize.parts, zone: 0, map: 0 };
      const extra = { zoneDone: false, mapDone: false, openedZone: null, openedMaps: [], openedGiant: null, openedExpert: null, daily: null, crown: null, frame: null, next: null };

      if (row.timesDone === 0 && kind === 'map') Object.assign(extra, afterMapLevel(puzzle, before, progressOf(userId)));
      if (kind === 'map') extra.next = nextLevel(puzzle.map, puzzle.n, progressOf(userId));
      if (extra.zoneDone) {
        parts.zone = CROSSWORD_PRIZES.zoneCoins;
        got = mergeRewards(got, rewards.grant(userId, { coins: parts.zone }, { reason: 'crossword_zone' }));
      }
      if (extra.mapDone) {
        parts.map = CROSSWORD_PRIZES.mapCoins;
        got = mergeRewards(got, rewards.grant(userId, { coins: parts.map, gems: CROSSWORD_PRIZES.mapGems, chests: [CROSSWORD_PRIZES.mapChest] }, { reason: 'crossword_map' }));
        crosswordHelps.grant(userId, 'map', puzzle.map);
      }
      if (kind === 'giant' && !row.paid && earned) {
        const won = rewards.grant(userId, { gems: GIANT_PRIZES.gems, chests: [GIANT_PRIZES.chest], items: [{ kind: 'frame', id: giantFrame(puzzle.map) }] }, { reason: 'crossword_giant' });
        got = mergeRewards(got, won);
        extra.frame = won.items[0]?.id ?? null;      // null si ya lo tenía
      }
      if (expert) {
        const levels = extrasOf(userId).experts.get(puzzle.map), count = crownsIn(levels), isNew = row.timesDone === 0;
        extra.crown = { new: isNew, count, total: CROSSWORDS.perMap, mapDone: isNew && count === CROSSWORDS.perMap };
        extra.next = nextCrown(puzzle.map, puzzle.n, levels);
        if (extra.crown.mapDone) {
          parts.map = EXPERT_PRIZES.mapCoins;
          got = mergeRewards(got, rewards.grant(userId, { coins: parts.map, gems: EXPERT_PRIZES.mapGems, chests: [EXPERT_PRIZES.mapChest] }, { reason: 'crossword_crowns' }));
        }
      }
      const daily = kind === 'daily' ? dailyRun(userId) : null, streak = daily?.streak.current ?? 0;
      if (daily) {
        const chest = onTime && daily.sinceChest >= CROSSWORDS.dailyStreakEvery ? CROSSWORD_PRIZES.dailyChest : null;
        if (chest) got = mergeRewards(got, rewards.grant(userId, { chests: [chest] }, { reason: 'crossword_streak' }));
        if (chest) crosswordHelps.grant(userId, 'streak', play);
        if (onTime) crosswordHelps.grant(userId, 'daily', play);
        extra.daily = { onTime, nextChestIn: dailyProgress(userId).nextChestIn, streak, chest };
      }

      // Contadores (logros) y ayudas de este final. Van antes del evento, que es quien los mira. El mismo crucigrama cuenta una vez,
      // venga por donde venga; `cw:done` va aparte porque son los de los mapas, y ahí uno enviado no suma.
      if (first) {
        crosswordHelps.grant(userId, 'welcome', 'welcome');     // el primero que termina, sea cual sea: una vez por cuenta
        crosswordHelps.advanceBar(userId);
        if (guessed) activity.incrCounter(userId, 'cw:secrets');
        if (board.helps + board.told === 0) activity.incrCounter(userId, 'cw:clean');
      }
      if (kind === 'map' && row.timesDone === 0) activity.incrCounter(userId, 'cw:done');
      if (kind === 'map' && newStars) activity.incrCounter(userId, 'cw:stars', newStars);
      if (extra.mapDone) activity.incrCounter(userId, 'cw:maps');
      if (kind === 'giant' && row.timesDone === 0) activity.incrCounter(userId, 'cw:giants');
      if (extra.crown?.new) activity.incrCounter(userId, 'cw:crowns');
      if (extra.crown?.mapDone) activity.incrCounter(userId, 'cw:crown_maps');
      if (onTime) activity.maxCounter(userId, 'cw:daily_best', streak);
      if (kind !== 'sent' && !row.paid && earned && guessed && board.secret.hidden >= HELP_SOURCES.secret.minHidden) crosswordHelps.grant(userId, 'secret', play);

      got = mergeRewards(got, events.emit('crossword_done', userId, {
        kind, map: puzzle.map, zone: puzzle.zone, n: puzzle.n, stars, newStars, helps: board.helps, told: board.told, guessed, rows, own, first, onTime, streak,
        zoneDone: extra.zoneDone, mapDone: extra.mapDone,
      }));
      const result = { stars, helps: board.helps, told: board.told, guessed };
      const sent = safely('avisar a los amigos', [], () => crosswordSends?.onDone(userId, { play, puzzle: puzzle.id, result, first }) ?? []);
      return { got, parts, extra, sent };
    });

    const { helps: shownInHelpsWon, ...given } = out.got;      // las ayudas van en helpsWon, con su fuente
    const finished = {
      stars, newStars, rows, own, helps: board.helps, told: board.told, guessed, first, parts: out.parts, coinsCapped: Boolean(given.coinsCapped),
      helpsWon: won, bar: crosswordHelps.bar(userId), zoneDone: out.extra.zoneDone, mapDone: out.extra.mapDone, openedZone: out.extra.openedZone, openedMaps: out.extra.openedMaps,
      openedGiant: out.extra.openedGiant, openedExpert: out.extra.openedExpert, crown: out.extra.crown, frame: out.extra.frame, daily: out.extra.daily, sent: out.sent.length ? out.sent : null, next: out.extra.next, rewards: given,
    };
    sql.result.run(JSON.stringify({ board, finished }), userId, play);
    return finished;
  }

  /** Lo que abre y completa un nivel terminado por primera vez, comparando el progreso de antes y el de ahora. */
  function afterMapLevel(puzzle, before, now) {
    const was = before.maps.get(puzzle.map).zones, zones = now.maps.get(puzzle.map).zones;
    const mapDone = now.maps.get(puzzle.map).done === CROSSWORDS.perMap;
    if (now.all) return { zoneDone: zones[puzzle.zone - 1] === CROSSWORDS.perZone, mapDone };      // no se le abre nada: ya lo tenía abierto
    return {
      zoneDone: zones[puzzle.zone - 1] === CROSSWORDS.perZone,
      mapDone,
      openedZone: ZONES.find((zone) => zoneOpen(zone, zones) && !zoneOpen(zone, was)) ?? null,
      openedMaps: maps.filter(({ order }) => mapOpen(order, now.done) && !mapOpen(order, before.done)).map((map) => map.id),
      openedGiant: mapDone && content.hasGiant(puzzle.map) ? giantPuzzleId(puzzle.map) : null,
      openedExpert: mapDone && content.hasExpert(puzzle.map) ? expertPuzzleId(puzzle.map, 1) : null,
    };
  }

  // ───────────────────────── para otros servicios ─────────────────────────

  /** Último final de una jugada: { puzzle, stars, helps, told, guessed }; null si nunca la ha terminado. Lo usan los envíos. */
  function lastResult(userId, play) {
    const row = sql.get.get(userId, play);
    const finished = row?.stars ? parseJson(row.result)?.finished : null;
    return finished ? { puzzle: row.puzzle, stars: finished.stars, helps: finished.helps, told: finished.told, guessed: finished.guessed } : null;
  }

  /** ¿Ha terminado ya ese crucigrama, en su mapa, en su día o porque se lo enviaron? */
  const isDone = (userId, puzzle) => Boolean(sql.donePuzzle.get(userId, puzzle));

  /** Lo más cerca que tiene de cada premio (para «Cómo conseguir más», services/crosswordHelps.js). */
  function nearest(userId) {
    const progress = progressOf(userId);
    let best = null;
    for (const map of maps) {
      if (!progress.all && !mapOpen(map.order, progress.done)) continue;
      const mapLeft = CROSSWORDS.perMap - progress.maps.get(map.id).done;
      if (mapLeft && (!best || mapLeft < best.left)) best = { map: map.id, left: mapLeft };
    }
    const daily = dailyView(userId);
    return { map: best, daily: daily !== null, streakLeft: daily?.nextChestIn ?? null };
  }

  /** Marcas para las estadísticas y el perfil; null si no hay crucigramas en este servidor. */
  function records(userId) {
    if (!content.available) return null;
    const counters = ctx.services.activity.getCounters(userId);
    const { done, stars } = progressOf(userId), { total, streak } = dailyRun(userId);
    return {
      done, stars, maps: counters['cw:maps'] ?? 0, secrets: counters['cw:secrets'] ?? 0, clean: counters['cw:clean'] ?? 0, dailyTotal: total, dailyStreak: streak.current,
      bestDailyStreak: counters['cw:daily_best'] ?? 0, online: counters['cw:online'] ?? 0, wins: counters['cw:wins'] ?? 0,
      giants: counters['cw:giants'] ?? 0, crowns: counters['cw:crowns'] ?? 0,
    };
  }

  /** Los mapas que tiene abiertos (un profe, todos), en su orden: los fondos que puede elegir para un mensaje secreto. */
  function openMaps(userId) {
    const { all, done } = progressOf(userId);
    return maps.filter(({ order }) => all || mapOpen(order, done)).map((map) => map.id);
  }

  const dailyStatus = (userId) => dailyView(userId)?.status ?? null;

  ctx.registry.addMeNotice('crosswords', (user) => {
    if (!content.available) return null;
    const { nextChestIn, streak } = dailyProgress(user.id);
    return { daily: dailyStatus(user.id), nextChestIn, streak: streak.current, sends: ctx.services.crosswordSends?.countNews(user.id) ?? 0 };
  });

  return { summary, halfDone, mapLevels, calendar, open, get, word, help, secret, lastResult, isDone, nearest, records, dailyStatus, openMaps, assertReady, assertOn };
}
