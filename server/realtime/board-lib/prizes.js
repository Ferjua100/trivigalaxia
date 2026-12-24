// «El Gran Viaje» en línea · PREMIOS, historial y contadores al acabar (docs/TABLERO-ONLINE.md §9). Una vez por jugador y en una transacción.
//
//   answered(room, member, { q, correct, ms })     activity.recordAnswer(): cada respuesta del tablero y de la ballena. Apunta lo que cobrará por ella
//   settle(room)                      a todos los que siguen: lo de sus respuestas y, si se ha jugado de verdad, terminar y ganar. Deja member.prize
//   leaving(room, member)             a quien se va: solo lo de sus respuestas
import { DIFFICULTIES, ECONOMY } from '../../../shared/constants.js';
import { BOARD_MODE, BOARD_PRIZES } from '../../../shared/tablero/online.js';
import { gameDay } from '../../lib/dates.js';
import { emptyRewards, mergeRewards } from '../../services/rewards.js';

const PERFECT_MIN_QUESTIONS = 8;                       // como en las demás partidas (ECONOMY.coinsPerfectGame)
const REASON = 'online_board';

export function createPrizes(hub) {
  const { ctx } = hub;
  const { activity, rewards: rewardsService, users } = ctx.services;
  const sql = { wonToday: ctx.db.prepare('SELECT COUNT(*) AS n FROM game_history WHERE user_id = ? AND day = ? AND mode = ? AND won = 1') };

  function answered(room, member, { q, correct, ms }) {
    const { stats } = member;
    stats.answered += 1;
    stats.streak = correct ? stats.streak + 1 : 0;
    stats.maxStreak = Math.max(stats.maxStreak, stats.streak);
    if (correct) {
      const { mult } = DIFFICULTIES[q.d];
      stats.right += 1;
      member.earned.coins += Math.round(ECONOMY.coinsPerCorrect * mult);
      member.earned.xp += Math.round(ECONOMY.xpPerCorrect * mult);
    }
    if (member.userId === null) return;
    try {
      const result = activity.recordAnswer({ userId: member.userId, questionId: q.id, packId: q.packId, difficulty: q.d, correct, ms, streak: stats.streak, mode: BOARD_MODE.id, online: true });
      member.earned.rewards = mergeRewards(member.earned.rewards, result.rewards);
    } catch (err) {
      ctx.log.error('El Gran Viaje: no se ha podido registrar una respuesta:', err);
    }
  }

  /** ¿Ha jugado de verdad? La mitad de SUS preguntas contestadas, en una partida que no haya durado un suspiro. */
  const longEnough = ({ game }) => game.trip.round >= BOARD_PRIZES.minRounds && game.playedMs >= BOARD_PRIZES.minMinutes * 60_000 * hub.timings.secondMs / 1000;
  const tookPart = (room, member) => !member.left && longEnough(room) && member.stats.asked > 0 && member.stats.answered >= member.stats.asked * BOARD_PRIZES.minAnswered;

  function countMap(userId, mapa) {
    const key = `board:map:${mapa}`;
    if (!activity.getCounter(userId, key)) activity.incrCounter(userId, 'board:maps');
    activity.incrCounter(userId, key);
  }

  function pay(room, member, { finished, won }) {
    const { userId, stats, earned } = member, { game } = room;
    const paid = { game: finished, win: won && sql.wonToday.get(userId, gameDay(ctx.now()), BOARD_MODE.id).n < BOARD_PRIZES.paidWinsPerDay };
    const coins = earned.coins + (paid.game ? ECONOMY.coinsOnlinePlay : 0) + (paid.win ? ECONOMY.coinsOnlineWin : 0), xp = earned.xp + (paid.game ? ECONOMY.xpGameCompleted : 0);
    let rewards = coins || xp ? rewardsService.grant(userId, { coins, xp }, { reason: REASON, gameCoins: true }) : emptyRewards();
    if (paid.game) {
      const { emblems } = game.players.find((p) => p.id === member.id);
      if (emblems.length) activity.incrCounter(userId, 'board:emblems', emblems.length);
      countMap(userId, game.mapa);
      const result = activity.recordGame({
        userId, mode: BOARD_MODE.id, online: true, packIds: room.config.packs, difficulty: hub.questions.levelOf(member), correct: stats.right, total: stats.asked, maxStreak: stats.maxStreak,
        score: game.players.find((p) => p.id === member.id).points, weeklyPoints: 0, perfect: stats.asked >= PERFECT_MIN_QUESTIONS && stats.right === stats.asked,
        place: null, players: game.players.length, won: paid.win, coins: rewards.coins, xp: rewards.xp, durationMs: game.playedMs, meta: { mapa: game.mapa, emblems: emblems.length, code: room.code },
      });
      rewards = mergeRewards(rewards, result.rewards);
    }
    return { rewards: mergeRewards(rewards, earned.rewards), wallet: users.getWallet(userId), paid };
  }

  function settleOne(room, member, how) {
    if (member.settled) return;
    member.settled = true;
    if (member.userId === null || !users.getById(member.userId)) return;
    try {
      member.prize = ctx.tx(() => pay(room, member, how));
    } catch (err) {
      ctx.log.error(`El Gran Viaje: no se han podido dar los premios al jugador ${member.userId}:`, err);
      member.prize = { rewards: emptyRewards(), wallet: users.getWallet(member.userId), paid: { game: false, win: false } };
    }
  }

  function settle(room) {
    const members = [...room.players.values()].filter((member) => !member.left), took = members.filter((member) => tookPart(room, member));
    for (const member of members) {
      const finished = took.includes(member);
      settleOne(room, member, { finished, won: finished && took.length > 1 && room.game.final.winners.includes(member.id) });
    }
  }
  const leaving = (room, member) => settleOne(room, member, { finished: false, won: false });

  return { answered, settle, leaving };
}
