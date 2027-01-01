// Clásicos (docs/CLASICOS.md §8 y §9): lo que se guarda y se paga. Las mesas están en realtime/tables-lib/, que es quien llama; aquí no hay ninguna regla.
//
// Para las mesas (con estos nombres; no cambiarlos):
//   settle({ gameId, game, variant, endedAt, durationMs, reason, winners, people, table })  → Map(userId → { paid: { play, win, why }, rewards })
//       people: [{ userId, seat, left?, ...summary() del juego }]. TODOS los que han jugado —hace falta para saber quién ha jugado de verdad—, o solo
//       quien se va a mitad; `table`: [{ userId, acts }] de toda la mesa, para saber con quién jugaba. Se puede llamar las veces que haga falta: a quien ya tenga apuntada esa partida ni se le paga ni sale en el Map.
//   noteCalc(userId, { skill, key, fact, level, op, ok, late, ms, quiet })     una operación contestada en su turno. ÚNICO sitio donde se cuenta el cálculo
//     quiet: la de unos deberes (docs/DEBERES.md §4.3). Se apunta igual, pero ni cuenta para los logros de Clásicos ni avisa a nadie
//   noteSide(userId, ok) → { xp }        un «¿Y tú?»: lo que se le va a pagar por él (se cobra en settle)
//   trackOf(userId, grade) → { base, level, step } | null · saveTrack(userId, track)     por dónde va; si ha cambiado de curso, null
//   againOf(userId) → claves de las que se le resisten, la más reciente al final · backOf(userId) → id del dorso que enseña
//   correct(userId, gameId, { won, reason })     el docente ha cambiado el resultado de una partida de su torneo de ajedrez: no mueve monedas
// Para las pantallas: mine(user) · review(userId, { key, value }) · chooseBack(userId, id) · records(userId) (perfil y estadísticas)
//
// Quién suma qué: los contadores cl:calc:*, en noteCalc y noteSide; los demás —y cl:calc:clean, que es de partidas—, en settle, y solo si la partida ha
// sido de verdad (PRIZES.real). El cálculo no toca answer_stats, game_history ni los planetas: es otra cosa y el profe lo ve aparte (groupCalc.js).
// Lo propio del ajedrez (guardar la partida, sus logros y lo que ve el profe) está en services/chess.js, que se llama desde payOne.
import { resisted } from '../../shared/clasicos/calculo.js';
import { VALUE_MAX } from '../../shared/clasicos/online.js';
import { levelsFor } from '../../shared/clasicos/opciones.js';
import { BACKS, DEFAULT_BACK, PRIZES, backById, backOwned, calcPrize } from '../../shared/clasicos/premios.js';
import { parseJson } from '../db/index.js';
import { gameDay, toIso } from '../lib/dates.js';
import { AppError, errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { emptyRewards, mergeRewards } from './rewards.js';

const KEEP_RESISTED = 60, KEEP_GAMES = 200, LAST_GAMES = 20, RECENT = 8, AGAIN = 12;
const TAMED = 2;                       // dos veces seguidas bien y deja de resistirse
const BIG = 6;                         // «Mesa llena»
const CLEAN = 6;                       // «Ni un borrón»: con menos operaciones no tiene mérito
const LEFT = 'left';                   // se fue a mitad: cobra sus operaciones, pero no es una partida suya
const REASON = 'classics';

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, log: any, services: any }} ctx */
export default function createClassicsService(ctx) {
  const { db } = ctx;
  const sql = {
    addGame: db.prepare(`INSERT INTO classic_games (user_id, game_id, game, variant, day, ended_at, duration_ms, players, left_cards, points, won, reason, paid_win, coins, xp, calc_right, calc_total)
      VALUES (@userId, @gameId, @game, @variant, @day, @endedAt, @durationMs, @players, @leftCards, @points, @won, @reason, @paidWin, 0, 0, @calcRight, @calcTotal) ON CONFLICT (user_id, game_id) DO NOTHING`),
    paidGame: db.prepare('UPDATE classic_games SET coins = ?, xp = ? WHERE user_id = ? AND game_id = ?'),
    correctGame: db.prepare(`UPDATE classic_games SET won = @won, reason = @reason WHERE user_id = @userId AND game_id = @gameId AND reason <> '${LEFT}'`),
    trimGames: db.prepare('DELETE FROM classic_games WHERE user_id = ? AND id <= (SELECT id FROM classic_games WHERE user_id = ? ORDER BY id DESC LIMIT 1 OFFSET ?)'),
    winsToday: db.prepare('SELECT COUNT(*) FROM classic_games WHERE user_id = ? AND day = ? AND paid_win = 1').pluck(),
    lastGames: db.prepare(`SELECT ended_at AS endedAt, variant, players, won, left_cards AS leftCards, points, calc_right AS calcRight, calc_total AS calcTotal
      FROM classic_games WHERE user_id = ? AND reason <> '${LEFT}' AND game = 'cards' ORDER BY id DESC LIMIT ?`),      // las de ajedrez salen aparte (chess.mine); de dibujar no hay lista
    together: db.prepare('SELECT games, ops FROM classic_pairs WHERE user_id = ? AND rival_id = ? AND day = ?'),
    addTogether: db.prepare('INSERT INTO classic_pairs (user_id, rival_id, day, games, ops) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id, rival_id, day) DO UPDATE SET games = games + excluded.games, ops = ops + excluded.ops'),
    otherDays: db.prepare('DELETE FROM classic_pairs WHERE day <> ?'),
    stat: db.prepare(`INSERT INTO calc_stats (user_id, day, skill, level, answers, correct, timeouts, total_ms) VALUES (@userId, @day, @skill, @level, 1, @ok, @late, @ms)
      ON CONFLICT (user_id, day, skill, level) DO UPDATE SET answers = answers + 1, correct = correct + excluded.correct, timeouts = timeouts + excluded.timeouts, total_ms = total_ms + excluded.total_ms`),
    fact: db.prepare(`INSERT INTO calc_facts (user_id, fact, answers, correct, recent, last_at) VALUES (@userId, @fact, 1, @ok, @mark, @now)
      ON CONFLICT (user_id, fact) DO UPDATE SET answers = answers + 1, correct = correct + excluded.correct, recent = substr(recent || excluded.recent, -${RECENT}), last_at = excluded.last_at`),
    resist: db.prepare(`INSERT INTO calc_resisted (user_id, key, op, misses, streak, last_at) VALUES (?, ?, ?, 1, 0, ?)
      ON CONFLICT (user_id, key) DO UPDATE SET misses = misses + 1, streak = 0, op = excluded.op, last_at = excluded.last_at`),
    trimResisted: db.prepare('DELETE FROM calc_resisted WHERE user_id = ? AND key NOT IN (SELECT key FROM calc_resisted WHERE user_id = ? ORDER BY last_at DESC, key LIMIT ?)'),
    resistedOne: db.prepare('SELECT op, streak FROM calc_resisted WHERE user_id = ? AND key = ?'),
    resistedAll: db.prepare('SELECT key, op FROM calc_resisted WHERE user_id = ? ORDER BY last_at DESC, key LIMIT ?'),
    streak: db.prepare('UPDATE calc_resisted SET streak = ? WHERE user_id = ? AND key = ?'),
    tame: db.prepare('DELETE FROM calc_resisted WHERE user_id = ? AND key = ?'),
    track: db.prepare('SELECT grade, base, level, step FROM calc_track WHERE user_id = ?'),
    saveTrack: db.prepare(`INSERT INTO calc_track (user_id, grade, base, level, step) VALUES (@userId, @grade, @base, @level, @step)
      ON CONFLICT (user_id) DO UPDATE SET grade = excluded.grade, base = excluded.base, level = excluded.level, step = excluded.step`),
  };
  const counters = () => ctx.services.activity;
  const exists = (userId) => Boolean(ctx.services.users.getById(userId));

  // ───────── una partida que acaba ─────────

  /** Lo que un logro ha dado a mitad de partida, para enseñarlo al final: userId → rewards. En memoria: si el servidor se reinicia, sale como «nuevo» en Logros. */
  const waiting = new Map();
  /** Los «¿Y tú?» que ya se le han prometido en esta partida: userId → cuántos. */
  const sides = new Map();
  let pairsDay = null;

  /** ¿Ha jugado de verdad? Dibujando bastan tres dibujos: en una partida corta no toca más. */
  /** `reason: 'duo'`: a dúo y hasta el final. Si no se acierta ninguna son solo dos dibujos, uno de cada cual: con haber hecho algo en los dos, vale. */
  const played = ({ acts = 0 }, { game, reason = null }) => acts >= (game === 'draw' && reason === 'duo' ? PRIZES.draw.duoActs : PRIZES[game]?.acts ?? PRIZES.real.acts);
  const NOBODY = Object.freeze({ games: 0, ops: 0 });
  const togetherToday = (userId, rival, day) => (rival === null ? NOBODY : sql.together.get(userId, rival, day) ?? NOBODY);
  /** Con quién juega, si es como si fueran dos: la otra única persona que ha jugado de verdad o, si no la hay, la que más. null: ha jugado más gente. */
  function onlyRival(userId, table, game) {
    const others = table.filter((p) => p.userId !== userId && Number.isInteger(p.userId)).sort((a, b) => (b.acts ?? 0) - (a.acts ?? 0));
    return others.length && !(others.length > 1 && played(others[1], { game })) ? others[0].userId : null;
  }
  /** Por sus operaciones, cada una según su curso. Si pasa de `max`, se pagan las mejores. */
  function calcPay(byLevel = [], max = PRIZES.calc.perGame) {
    const total = byLevel.reduce((sum, n) => sum + n, 0);
    let room = Math.max(0, Math.min(PRIZES.calc.perGame, max)), coins = 0, xp = 0;
    for (let level = byLevel.length; level >= 1; level--) {
      const n = Math.min(room, byLevel[level - 1] ?? 0), prize = calcPrize(level);
      room -= n; coins += n * prize.coins; xp += n * prize.xp;
    }
    const paid = Math.max(0, Math.min(PRIZES.calc.perGame, max)) - room;
    return { coins, xp, paid, cut: paid < Math.min(total, PRIZES.calc.perGame) };
  }
  /** Qué le toca de acabar y de ganar, y por qué no (clave de UNPAID). A quien se va no se le explica nada. */
  function deserves(person, match) {
    const { durationMs, winners, people, day } = match;
    const won = !person.left && winners.includes(person.seat), others = people.filter((p) => p !== person && played(p, match)), minutes = durationMs / 60_000, none = { won, real: false, rival: null };
    if (person.left) return { ...none, paid: { play: false, win: false, why: null } };
    if (minutes < PRIZES.short.minutes) return { ...none, paid: { play: false, win: false, why: 'tiny' } };
    if (!played(person, match)) return { ...none, paid: { play: false, win: false, why: match.game === 'draw' ? 'fewDraw' : 'few' } };
    // si solo dos han jugado de verdad, sean cuantas sean las sentadas, cuenta lo que ya hayan cobrado hoy juntos. En ajedrez siempre son dos, aunque la otra persona apenas mueva
    // y dibujando a dúo, también es siempre la otra persona
    const pair = match.game === 'draw' && match.table.length === 2 ? match.table.find((p) => p.userId !== person.userId)?.userId ?? null : null;
    const real = minutes >= PRIZES.real.minutes, rival = match.game === 'chess' ? ctx.services.chess.rivalOf(person, match) : pair ?? (others.length === 1 ? others[0].userId : null), together = togetherToday(person.userId, rival, day).games;
    if (together >= PRIZES.pair.playPerDay) return { won, real, paid: { play: false, win: false, why: 'pair' }, rival, beat: real && won };
    if (!real) return { won, real, paid: { play: true, win: false, why: 'short' }, rival };
    const why = !won ? null : !others.length ? 'rival' : rival !== null && together >= PRIZES.pair.winPerDay ? 'pair' : sql.winsToday.get(person.userId, day) >= PRIZES.win.perDay ? 'wins' : null;
    return { won, real: true, paid: { play: true, win: won && why === null, why }, rival, beat: won && others.length > 0 };
  }
  /** A una persona, dentro de una transacción. null: ya la tenía apuntada (o no ha hecho nada que apuntar). */
  function payOne(person, match) {
    const { userId, acts = 0, left = false, leftCards = null, points = null, calc, calcBy, counts = {}, side = 0 } = person, { gameId, game, variant, reason, day } = match;
    if (left && !acts && !calc?.total && !side) return null;      // se ha ido sin hacer nada
    const { won, real, paid, rival, beat = false } = deserves(person, match), players = Math.max(match.people.length, person.table?.counts?.length ?? 0);
    const { changes } = sql.addGame.run({
      userId, gameId, game, variant, day, endedAt: match.endedAt, durationMs: Math.max(0, Math.round(match.durationMs)), players, leftCards, points, won: Number(won), reason: left ? LEFT : reason,
      paidWin: Number(paid.win), calcRight: calc?.right ?? 0, calcTotal: calc?.total ?? 0,
    });
    if (!changes) return null;
    const chess = game === 'chess' ? ctx.services.chess : null, ended = !chess || chess.ended(reason);
    chess?.record(person, match);
    const mate = calcBy ? onlyRival(userId, match.table, game) : null, prize = real ? PRIZES.play : PRIZES.short, moves = chess && real && paid.play ? Math.min(acts, PRIZES.chess.maxActs) * PRIZES.chess.perAct : 0;
    const words = game === 'draw' && real && paid.play ? Math.min((counts.guessed ?? 0) + (counts.understood ?? 0), PRIZES.draw.maxWords) * PRIZES.draw.perWord : 0;
    const ops = calcPay(calcBy, mate === null ? undefined : PRIZES.pair.calcPerDay - togetherToday(userId, mate, day).ops), coins = Math.round(ops.coins + moves + words + (paid.play ? prize.coins : 0) + (paid.win ? PRIZES.win.coins : 0));
    if (ops.cut && !left) paid.why ??= 'pair';
    const xp = Math.round(ops.xp + moves + words + (paid.play ? prize.xp : 0) + Math.min(side, PRIZES.side.perGame) * PRIZES.side.xp);
    let rewards = coins || xp ? ctx.services.rewards.grant(userId, { coins, xp }, { reason: REASON, gameCoins: true }) : emptyRewards();
    sql.paidGame.run(rewards.coins, rewards.xp, userId, gameId);
    if (paid.play && rival !== null) sql.addTogether.run(userId, rival, day, 1, 0);
    if (mate !== null && ops.paid) sql.addTogether.run(userId, mate, day, 0, ops.paid);
    sql.trimGames.run(userId, userId, KEEP_GAMES);
    // todas las acabadas, también las cortitas: las de «Mis partidas». De ajedrez no se cuentan las ganadas
    if (!left && ended) counters().incrCounter(userId, `cl:${game}:ended`, 1);
    if (!left && won && !chess) counters().incrCounter(userId, `cl:${game}:endedwins`, 1);
    // en ajedrez, una victoria que no se paga por jugar siempre con la misma persona tampoco suma: pactarlas no sirve. La sexta del día, sí
    const counted = beat && (!chess || paid.win || paid.why === 'wins');
    if (real && ended) {
      const add = (key, n = 1) => { if (n > 0) counters().incrCounter(userId, key, n); };
      add('cl:games'); add(`cl:${game}:games`);
      if (counted) { add('cl:wins'); add(`cl:${game}:wins`); if (!chess) add(`cl:${game}:wildwins`, counts.wildwins); }
      if (chess) chess.counts(person, match, paid);      // los suyos
      else if (game === 'draw') ctx.services.draw?.counts(userId, counts, paid);
      else { add(`cl:${game}:calls`, counts.calls); add(`cl:${game}:caught`, counts.caught); add(`cl:${game}:doubts`, counts.doubts); }
      if (players >= BIG) add(`cl:${game}:big`);
      if (calc?.total >= CLEAN && calc.right === calc.total) add('cl:calc:clean');
      rewards = mergeRewards(rewards, ctx.services.events.emit('classic_end', userId, { game, variant, won: counted, players, reason }));
    } else if (!left && acts) rewards = mergeRewards(rewards, { guides: ctx.services.guides?.finished(userId) });       // de verdad lo da ya 'classic_end'
    return { paid, rewards };
  }

  function settle({ gameId, game, variant, endedAt = ctx.now(), durationMs, reason, winners = [], people, table = people }) {
    const out = new Map(), day = gameDay(endedAt), match = { gameId, game, variant, endedAt, durationMs, reason, winners, people, table, day };
    if (pairsDay !== day) { sql.otherDays.run(day); pairsDay = day; }
    for (const person of people) {
      const { userId } = person;
      if (!Number.isInteger(userId) || !exists(userId)) continue;
      try {
        const done = ctx.tx(() => payOne(person, match));
        if (!done) continue;
        out.set(userId, { paid: done.paid, rewards: mergeRewards(done.rewards, waiting.get(userId)) });
        waiting.delete(userId);
        sides.delete(userId);
      } catch (err) {
        ctx.log.error(`Clásicos: no se ha podido pagar la partida al jugador ${userId}:`, err);      // a los demás sí. Al volver a llamar se intenta otra vez
      }
    }
    return out;
  }

  /**
   * Una partida ya apuntada cambia de resultado (services/chess.js → correct, para el torneo de ajedrez): solo si la ganó y por qué acabó. Ni `paid_win`, ni
   * las monedas, ni los contadores: lo cobrado, cobrado está. A quien se fue a mitad no se le toca.
   */
  const correct = (userId, gameId, { won, reason }) => sql.correctGame.run({ userId, gameId, won: Number(Boolean(won)), reason }).changes > 0;

  // ───────── el cálculo, operación a operación ─────────

  const keepFor = (userId, rewards) => { if (rewards.achievements.length || rewards.levelUps.length || rewards.missions?.length || rewards.guides?.length || rewards.emotes?.length) waiting.set(userId, mergeRewards(waiting.get(userId), rewards)); };

  /** Bien dos veces seguidas y se va de la lista. @returns {{ gone: boolean }} */
  function rightAgain(userId, key, row) {
    const gone = row.streak + 1 >= TAMED;
    if (gone) sql.tame.run(userId, key); else sql.streak.run(row.streak + 1, userId, key);
    return gone;
  }
  /** Lo que han dado esas cuentas y aún no se ha enseñado: lo recoge quien cuenta la partida. settle() ya lo hace; Birds, al cerrar la suya. */
  function collect(userId) { const got = waiting.get(userId); waiting.delete(userId); return got ?? null; }
  function noteCalc(userId, { skill, key, fact = null, level, op, ok, late = false, ms = 0, quiet = false }) {
    ctx.tx(() => {
      const now = ctx.now(), good = Number(ok === true);
      sql.stat.run({ userId, day: gameDay(now), skill, level, ok: good, late: Number(late && !good), ms: Math.max(0, Math.round(ms) || 0) });
      if (fact) sql.fact.run({ userId, fact, ok: good, mark: String(good), now });      // como texto: un número se guardaría como '1.0'
      if (good) {
        const row = sql.resistedOne.get(userId, key), tamed = row && rightAgain(userId, key, row);
        if (quiet) return;
        const run = counters().incrCounter(userId, 'cl:calc:run');
        counters().incrCounter(userId, 'cl:calc:right');
        counters().maxCounter(userId, 'cl:calc:streak', run);
        if (tamed) counters().incrCounter(userId, 'cl:calc:tamed');
      } else {
        sql.resist.run(userId, key, JSON.stringify(op), now);
        sql.trimResisted.run(userId, userId, KEEP_RESISTED);
        if (quiet) return;
        counters().incrCounter(userId, 'cl:calc:run', -counters().getCounter(userId, 'cl:calc:run'));
      }
      keepFor(userId, ctx.services.events.emit('calc_answer', userId, { ok: good === 1, skill, level }));
    });
  }
  function noteSide(userId, ok) {
    if (!ok) return { xp: 0 };
    ctx.tx(() => {
      counters().incrCounter(userId, 'cl:calc:side');
      keepFor(userId, ctx.services.events.emit('calc_answer', userId, { ok: true, side: true }));
    });
    const n = (sides.get(userId) ?? 0) + 1;
    sides.set(userId, n);
    return { xp: n <= PRIZES.side.perGame ? PRIZES.side.xp : 0 };
  }
  /** Una palabra pillada en secreto mientras jugaba otro equipo: se dice ya y se cobra al final (`side`). No es cálculo. */
  function noteSecret(userId) {
    const n = (sides.get(userId) ?? 0) + 1;
    sides.set(userId, n);
    return { xp: n <= PRIZES.side.perGame ? PRIZES.side.xp : 0 };
  }
  function trackOf(userId, grade) {
    const row = sql.track.get(userId);
    return row && row.grade === grade && levelsFor(grade).includes(row.base) ? { base: row.base, level: row.level, step: row.step } : null;
  }
  function saveTrack(userId, { base, level, step }) {
    const user = ctx.services.users.getById(userId);
    if (user) sql.saveTrack.run({ userId, grade: user.grade, base, level, step });
  }
  const againOf = (userId) => sql.resistedAll.all(userId, AGAIN).map(({ key }) => key).reverse();

  // ───────── dorsos ─────────

  /** Sus logros, como los pide backOwned(). */
  const earned = (userId) => ctx.services.achievements?.tiersOf(userId) ?? [];
  const opens = (who, back, mine) => backOwned(back, mine) || ctx.services.access.opensAll(who);
  /** El que enseña: el elegido, si es suyo (o su cuenta lo tiene todo abierto). */
  function backOf(userId) {
    const user = ctx.services.users.getById(userId), chosen = user?.settings.classicsBack ?? DEFAULT_BACK;
    return chosen !== DEFAULT_BACK && opens(user, chosen, earned(userId)) ? chosen : DEFAULT_BACK;
  }
  function backsOf(user) {
    const mine = earned(user.id), all = ctx.services.access.opensAll(user), measured = ctx.services.achievements?.measure(user.id, BACKS.map(({ achievement }) => achievement)) ?? new Map();
    return BACKS.map((back) => {
      const own = backOwned(back, mine), goal = measured.get(back.achievement);
      return { id: back.id, ...ctx.services.access.field('owned', own, all), howTo: back.how, progress: own || !goal ? null : { value: Math.min(goal.value, goal.targets[back.tier - 1]), goal: goal.targets[back.tier - 1] } };
    });
  }
  function chooseBack(userId, id) {
    const user = ctx.services.users.requireById(userId), back = backById(id);
    if (!back) throw errors.notFound('Ese reverso no existe.');
    if (!opens(user, back, earned(userId))) throw new AppError('not_owned', `Ese reverso aún no lo tienes. ${back.how}.`, 409);
    ctx.services.users.updateSettings(userId, { classicsBack: id });
    return { back: id };
  }

  // ───────── lo que ve cada cual ─────────

  /** Lo de las cartas y, si hay algo, `chess`: { games, lessons, mates, takes }. De ajedrez no se dice cuántas se han ganado: ni aquí ni en ningún sitio que vea otra persona. */
  function records(userId) {
    const n = counters().getCounters(userId), chess = ctx.services.chess?.stats(userId), draw = { games: n['cl:draw:games'] ?? 0, guessed: n['cl:draw:guessed'] ?? 0, understood: n['cl:draw:understood'] ?? 0 };
    return {
      played: n['cl:cards:games'] ?? 0, won: n['cl:cards:wins'] ?? 0, calcRight: n['cl:calc:right'] ?? 0, bestCalcStreak: n['cl:calc:streak'] ?? 0,
      ...(chess && Object.values(chess).some((x) => x > 0) && { chess }),
      ...(Object.values(draw).some((x) => x > 0) && { draw }),
    };
  }
  /** Las que se le resisten, con su truco; la última fallada, primero. Una guardada por otra versión que ya no se entienda no sale. */
  function resistedOf(userId, max = KEEP_RESISTED) {
    return sql.resistedAll.all(userId, max).flatMap(({ op }) => {
      try { return resisted([parseJson(op, null)], 1); } catch { return []; }
    });
  }
  /** GET /api/classics/me */
  function mine(user) {
    const n = counters().getCounters(user.id), { total } = db.prepare('SELECT COALESCE(SUM(answers), 0) AS total FROM calc_stats WHERE user_id = ?').get(user.id);
    return {
      games: { cards: { played: n['cl:cards:ended'] ?? 0, won: n['cl:cards:endedwins'] ?? 0, bestCalcStreak: n['cl:calc:streak'] ?? 0 } },
      last: sql.lastGames.all(user.id, LAST_GAMES).map((row) => ({ ...row, endedAt: toIso(row.endedAt), won: row.won === 1 })),
      calc: { right: n['cl:calc:right'] ?? 0, total, resisted: resistedOf(user.id) },
      backs: backsOf(user), back: backOf(user.id),
    };
  }
  /** «Repasar»: solo mueve la lista de las que se resisten. Ni premios, ni logros, ni lo que ve el profe en aciertos. */
  function review(userId, { key, value }) {
    return ctx.tx(() => {
      const row = sql.resistedOne.get(userId, key), op = row && parseJson(row.op, null);
      if (!op) throw errors.notFound('Esa operación ya no está en tu lista.');
      const [{ result, trick }] = resisted([op], 1), right = value === result, gone = right && rightAgain(userId, key, row);
      if (!right) sql.streak.run(0, userId, key);
      return { right, result, trick, gone };
    });
  }
  /** Lo que se ha escrito, como en la mesa. */
  const parseReview = (body) => ({
    key: v.string(body.key, 'operación', { min: 1, max: 40, field: 'key' }), value: v.int(body.value, 'resultado', { min: 0, max: VALUE_MAX, field: 'value' }),
  });

  return { settle, correct, noteCalc, collect, noteSide, noteSecret, trackOf, saveTrack, againOf, backOf, chooseBack, mine, review, parseReview, records, resistedOf };
}
