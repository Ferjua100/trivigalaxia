// Modo torneo · LOS PREMIOS (docs/TORNEO.md §11.1): se pagan una sola vez, al entrar en la ceremonia, cada persona en su transacción.
//
//   settle(result)    entrada, la de §18.3 (un ejemplo entero: EXAMPLES.result de public/dev/torneo-ejemplos.js) → Map id → `you.prizes`.
//                     `coins` y `xp`: lo del torneo. `events`: las recompensas de siempre (services/rewards.js), con eso y con lo que haya saltado además:
//                     niveles, logros, misiones y lo de cada respuesta. Se enseña con showRewards(). null en los invitados.
//                     El mapa lleva además `reportId`, el informe del profe (o null). Con `tournament.code`, el informe guarda el código de la sala.
//
// Pagar una sola vez: la fila de tournament_players y lo que se cobra van en la misma transacción, y sin fila nueva no se cobra. Pedirlo otra vez, ahora
// o tras un reinicio, devuelve lo que ya se dio. Quien no ha contestado nada no tiene fila: ni cobra ni se lleva estampa.
import { DIFFICULTIES, ECONOMY } from '../../../shared/constants.js';
import { TOURNAMENT_MODE, TOURNAMENT_PRIZES as PRIZES } from '../../../shared/torneo/online.js';
import { emptyRewards, mergeRewards } from '../../services/rewards.js';
import { toIso } from '../../lib/dates.js';
import { describePacks } from '../lib/config.js';
import { buildTournamentReport, reportTitle } from './report.js';

const REASON = 'online_tournament';
/** La Copa Galaxia (§24.8): con la mitad de sus preguntas de esa final contestada; `share` null, no le tocó ninguna. No depende de haber terminado el torneo. */
const answeredTeam = ({ galaxy }) => Boolean(galaxy) && galaxy.share >= PRIZES.minAnswered;
const FULL_COLOR = 2;                                  // el `stage` de un cielo a todo color (§4.8)
const PERFECT_MIN_QUESTIONS = 8;                       // como en las demás partidas
const REMEMBERED = 24;

const rightOf = (answers) => answers.filter(({ correct }) => correct).length;
function longestStreak(answers) {
  let best = 0, now = 0;
  for (const { correct } of answers) { now = correct ? now + 1 : 0; best = Math.max(best, now); }
  return best;
}

export function createPrizes(hub) {
  const { ctx } = hub;
  const { activity, rewards: rewardsService, tournamentRecords: records, users, classReports } = ctx.services;
  const sql = {
    game: ctx.db.prepare('SELECT coins, xp FROM game_history WHERE user_id = ? AND mode = ? AND json_extract(meta, \'$.tournament\') = ?'),
    report: ctx.db.prepare('SELECT id FROM class_reports WHERE host_user_id = ? AND json_extract(report, \'$.kind\') = ? AND json_extract(report, \'$.startedAt\') = ?').pluck(),
  };
  /** Torneo → lo que se dio: si se vuelve a pedir, se contesta lo mismo. */
  const given = new Map();

  /** ¿Cumple lo de terminar? null si sí; si no, por qué (`reason`). `rounds`: las que se han cerrado en el torneo. */
  const missing = ({ answered, asked }, rounds) => (rounds < PRIZES.minRounds ? 'cut-short' : answered >= PRIZES.minAnswers && answered >= asked * PRIZES.minAnswered ? null : 'few-answers');

  /** Lo de cada copa: ¿se guarda?, ¿puede pagar? Cuenta quien jugó su parte, aunque luego se fuera. */
  function cupRules({ kind }, people, rounds) {
    const played = people.filter((person) => missing(person, rounds) === null), accounts = played.filter(({ userId }) => userId !== null).length;
    const enough = kind === 'class' ? played.length >= PRIZES.minPeople && accounts >= PRIZES.minAccounts : accounts >= PRIZES.minPeople;
    return ({ cup, rivalAnswered }) => {
      const counts = Boolean(cup) && enough && (rivalAnswered ?? 0) >= PRIZES.rivalAnswered;
      return { counts, kept: Boolean(cup) && (counts || kind === 'class') };
    };
  }

  function answersPay({ kind }, answers) {
    let coins = 0, xp = 0;
    for (const { correct, difficulty } of answers) {
      if (!correct) continue;
      const mult = DIFFICULTIES[difficulty].mult;
      coins += kind === 'class' ? PRIZES.classCoins : Math.round(ECONOMY.coinsPerCorrect * mult);
      xp += kind === 'class' ? PRIZES.classXp : Math.round(ECONOMY.xpPerCorrect * mult);
    }
    return { coins, xp };
  }

  /** Lo que se enseña a cualquiera, cobre o no. `mention` y `home` ya vienen hechas. */
  const base = ({ shape, stage, colors, lights }, { mention, seal, star, home, isGuest, galaxy }) => ({
    coins: 0, xp: 0, finish: false, reason: isGuest ? 'guest' : null, cup: null, cupPaid: false, cupReason: null,
    stamp: { shape, stage, colors, lights, mention: { id: mention.id, arg: mention.arg ?? null }, seal: Boolean(seal), star: Number.isInteger(star) && star >= 0 ? star : null }, home, events: null, wallet: null,
    ...(galaxy && { galaxy: { lead: galaxy.lead, coins: 0, reason: isGuest ? 'guest' : answeredTeam({ galaxy }) || galaxy.share === null ? null : 'few-answers' } }),
  });

  function countUp(person, tournament, { firstToday, cupPaid }) {
    const { userId, duels, comebacks, notGivingUp } = person;
    const add = (key, n) => { if (n > 0) activity.incrCounter(userId, `torneo:${key}`, n); };
    add('terminados', 1);
    add('dias', firstToday ? 1 : 0);
    add('duelos', duels);
    add('cielos', tournament.stage >= FULL_COLOR ? 1 : 0);
    add('remontadas', comebacks);
    add('no-me-rindo', notGivingUp ? 1 : 0);
    add('copas', cupPaid ? 1 : 0);
  }

  function pay(id, tournament, person, { rounds, players, rulesOf }) {
    const { userId, answers, answered, asked } = person, { kind } = tournament, today = records.paidToday(userId, kind);
    const why = missing(person, rounds), finish = why === null, paysFinish = finish && today.finished < PRIZES.finishPerDay;
    const { counts, kept } = rulesOf(person), cupPaid = counts && paysFinish && today.cups < PRIZES.cupPerDay[kind];
    const cup = kept ? person.cup : null, paysTeam = answeredTeam(person) && today.galaxy < PRIZES.galaxyPerDay;
    if (!records.add(id, userId, { ...person, cup, paid: cupPaid ? 2 : paysFinish ? 1 : 0, galaxy: person.galaxy ? (person.galaxy.lead ? 2 : 1) : 0, galaxyPaid: paysTeam ? 1 : 0 })) return again(id, tournament, person);

    const earned = answersPay(tournament, answers), right = rightOf(answers), heard = rightOf(answers.filter(({ crowd }) => crowd));
    const coins = earned.coins + (paysFinish ? PRIZES.finishCoins : 0) + (cupPaid ? PRIZES.cupCoins : 0) + (paysTeam ? PRIZES.galaxyCoins : 0), xp = earned.xp + (paysFinish ? PRIZES.finishXp : 0);
    // Las monedas, por su lado: con la experiencia puede llegar un nivel o un logro, y lo suyo no es del torneo.
    const paid = coins ? rewardsService.grant(userId, { coins }, { reason: REASON, gameCoins: true }) : emptyRewards();
    const grown = xp ? rewardsService.grant(userId, { xp }, { reason: REASON }) : emptyRewards();
    // Los contadores, antes de apuntar la partida: los logros se miran con ella ('game_end').
    if (heard) activity.incrCounter(userId, 'torneo:grada', heard);
    if (paysFinish) countUp(person, tournament, { firstToday: today.finished === 0, cupPaid });
    let events = mergeRewards(person.eventRewards, paid, grown);
    if (finish) {
      events = mergeRewards(events, activity.recordGame({
        userId, mode: TOURNAMENT_MODE.id, online: true, packIds: tournament.packs, difficulty: tournament.difficulty, correct: right, total: answered, score: person.lights, weeklyPoints: 0,
        maxStreak: longestStreak(answers), perfect: asked >= PERFECT_MIN_QUESTIONS && right === asked, place: null, players, won: cupPaid, coins: paid.coins, xp,
        durationMs: tournament.finishedAt - tournament.startedAt, meta: { tournament: id, kind },
      }).rewards);
    } else if (person.here && why !== 'cut-short') events = mergeRewards(events, { guides: ctx.services.guides?.finished(userId) });      // con partida apuntada lo da ya 'game_end'
    const shown = base(tournament, person);
    if (paysTeam) shown.galaxy.coins = Math.min(PRIZES.galaxyCoins, paid.coins); else if (answeredTeam(person)) shown.galaxy.reason = 'day-cap';
    return {
      ...shown, coins: paid.coins, xp, finish, reason: why ?? (paysFinish ? null : 'day-cap'), cup, cupPaid,
      cupReason: !person.cup || cupPaid ? null : cup === null ? 'few-people' : counts && finish ? 'day-cap' : null, events, wallet: users.getWallet(userId),
    };
  }

  /** Ya había cobrado (antes de un reinicio): se le enseña lo que se llevó, sin dar nada. */
  function again(id, tournament, person) {
    const row = records.get(id, person.userId), game = sql.game.get(person.userId, TOURNAMENT_MODE.id, id);
    const coins = row.galaxy_paid ? PRIZES.galaxyCoins : 0, team = row.galaxy ? { galaxy: { lead: row.galaxy === 2, coins, reason: coins ? null : person.galaxy && !answeredTeam(person) ? 'few-answers' : 'day-cap' } } : {};
    return { ...base(tournament, person), ...team, coins: game?.coins ?? coins, xp: game?.xp ?? 0, finish: Boolean(game), cup: row.cup, cupPaid: row.paid === 2, events: emptyRewards(), wallet: users.getWallet(person.userId) };
  }

  function settleOne(id, tournament, person, how) {
    const shown = base(tournament, person);
    if (person.userId === null || person.isGuest || !users.getById(person.userId)) return shown;
    const quiet = () => ({ ...shown, reason: missing(person, how.rounds), events: emptyRewards(), wallet: users.getWallet(person.userId) });
    if (!person.answered) return quiet();
    try {
      return ctx.tx(() => pay(id, tournament, person, how));
    } catch (err) {
      ctx.log.error(`torneo: no se han podido dar los premios al jugador ${person.userId}:`, err);
      return quiet();
    }
  }

  function saveReport({ tournament, people, entries }) {
    const { hostId, code = '', packs, startedAt } = tournament;
    try {
      const report = buildTournamentReport({ tournament, people, entries }, (ids, host) => describePacks(ctx, ids, host));
      if (!report || !users.getById(hostId)) return null;
      return sql.report.get(hostId, TOURNAMENT_MODE.id, toIso(startedAt)) ?? classReports.save({ hostUserId: hostId, roomCode: code, title: reportTitle(tournament), packIds: packs, report });
    } catch (err) {
      ctx.log.error('torneo: no se ha podido guardar el informe:', err);
      return null;
    }
  }

  function settle({ tournament, people, entries = [] }) {
    const out = Object.assign(new Map(), { reportId: null }), rounds = Math.max(0, ...people.map((person) => person.rounds));
    let id;
    if (!people.some(({ answered }) => answered > 0)) {      // «Acabar ya» en la presentación: no queda nada que guardar
      for (const person of people) out.set(person.id, settleOne(null, tournament, person, { rounds }));
      return out;
    }
    try {
      ({ id } = records.open(tournament, people.length));
    } catch (err) {
      ctx.log.error('torneo: no se ha podido guardar el torneo, y no se paga a nadie:', err);
      for (const person of people) out.set(person.id, base(tournament, person));
      return out;
    }
    if (given.has(id)) return given.get(id);
    const how = { rounds, players: people.length, rulesOf: cupRules(tournament, people, rounds) };
    for (const person of people) out.set(person.id, settleOne(id, tournament, person, how));
    out.reportId = saveReport({ tournament, people, entries });
    given.set(id, out);
    if (given.size > REMEMBERED) given.delete(given.keys().next().value);
    return out;
  }

  return { settle };
}
