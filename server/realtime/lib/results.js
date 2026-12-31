// Final de partida: clasificación, recompensas (rewards.grant), trofeos de la Batalla rápida,
// registro en activity ('game_end'), historial de partidas online e informe del modo clase.
import { ECONOMY } from '../../../shared/constants.js';
import { isNewFormat, rightAnswer } from '../../../shared/formats.js';
import { isHands, solutionOf } from '../../../shared/hands.js';
import { distributionOf } from '../../lib/answerStats.js';
import { toIso } from '../../lib/dates.js';
import { emptyRewards, mergeRewards } from '../../services/rewards.js';
import { ONLINE_RULES } from './config.js';
import { rankEnded } from './emotes.js';
import { rankPlayers, teamStandings } from './views.js';

const PERFECT_MIN_QUESTIONS = 8; // igual que en las partidas individuales (ECONOMY.coinsPerfectGame)
/** Nombre con el que quedan los invitados del modo clase en el historial (online_matches.summary). */
export const CLASS_GUEST_PLACEHOLDER = 'Invitado';
const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);
const average = (total, count) => (count > 0 ? Math.round(total / count) : null);

export function createResults(hub) {
  const { ctx } = hub;
  const { db } = ctx;
  /** Cuándo ha terminado: ahora o, si la sala se recuperó tras apagarse el servidor y no ha vuelto nadie, cuando se apagó. */
  const endOf = (room) => room.savedAt ?? ctx.now();
  const sql = {
    insertMatch: db.prepare(`INSERT INTO online_matches (mode, room_code, host_user_id, pack_ids, difficulty, question_count, player_count, config, summary, started_at, finished_at)
      VALUES (@mode, @roomCode, @hostUserId, @packIds, @difficulty, @questionCount, @playerCount, @config, @summary, @startedAt, @finishedAt)`),
    insertPlayer: db.prepare(`INSERT OR REPLACE INTO online_match_players (match_id, user_id, place, score, correct, team, trophies_delta)
      VALUES (@matchId, @userId, @place, @score, @correct, @team, @trophiesDelta)`),
  };

  const playedQuestions = (room) => room.match.history.filter((entry) => !entry.skipped).length;
  const hostUserIdOf = (room) => room.host?.userId ?? [...room.players.values()].find((player) => player.key === room.hostKey)?.userId ?? null;

  /** ¿Ha jugado lo suficiente como para cobrar la participación? (evita cobrar por quedarse mirando) */
  const participated = (player, played) => played > 0 && player.answeredCount >= Math.ceil(played * ONLINE_RULES.minAnsweredShare);

  /** Partida perfecta: sin fallos y con un mínimo de preguntas (misma regla que en las individuales). */
  const isPerfect = (player, played) => played >= PERFECT_MIN_QUESTIONS && player.correctCount === played;

  function isWinner(room, player, place, teams, played) {
    if (room.mode === 'class' || !participated(player, played)) return false;
    if (teams) return teams.find((team) => team.id === player.team)?.place === 1;
    return place === 1;
  }

  /** Monedas y XP de un jugador con cuenta al acabar (SPEC §6: ECONOMY). */
  function rewardBundle(room, player, { played, won }) {
    const took = participated(player, played);
    if (room.mode === 'class') {
      return {
        coins: took ? ECONOMY.coinsOnlinePlay + player.correctCount * ONLINE_RULES.classParticipationCoinsPerCorrect : 0,
        xp: player.correctCount * ONLINE_RULES.classXpPerCorrect + (took ? ECONOMY.xpGameCompleted : 0),
      };
    }
    return {
      coins: player.coins + (took ? ECONOMY.coinsOnlinePlay : 0) + (won ? ECONOMY.coinsOnlineWin : 0) + (isPerfect(player, played) ? ECONOMY.coinsPerfectGame : 0),
      xp: player.xp + (took ? ECONOMY.xpGameCompleted : 0),
    };
  }

  const trophiesView = (result) => ({
    delta: result.delta, total: result.trophies, league: result.league, previousLeague: result.previousLeague,
    leagueChanged: result.leagueChanged, nextLeague: result.nextLeague, progress: result.progress,
  });

  /** Trofeos sin cambios (misma forma que trophiesView) para una batalla que no llegó a jugarse. */
  function unchangedTrophies(userId) {
    const now = ctx.services.trophies.summary(userId);
    return { delta: 0, total: now.trophies, league: now.league, previousLeague: now.league, leagueChanged: false, nextLeague: now.nextLeague, progress: now.progress };
  }

  /** Recompensas, trofeos e historial de UN jugador con cuenta, en una sola transacción. */
  function settlePlayer(room, player, place, { played, teams, playerCount, durationMs }) {
    const { rewards: rewardsService, activity, users, trophies: trophiesService } = ctx.services;
    const won = isWinner(room, player, place, teams, played);
    return ctx.tx(() => {
      // Sin ninguna pregunta jugada (el rival se fue en la cuenta atrás) no hay premio, ni trofeos, ni
      // partida que apuntar: si no, dos cuentas compinchadas subían trofeos sin jugar (una entra y se va).
      let rewards = played > 0
        ? rewardsService.grant(player.userId, rewardBundle(room, player, { played, won }), { reason: `online_${room.mode}`, gameCoins: true })
        : emptyRewards();
      let trophies = null;
      if (room.mode === 'quick' && played === 0) {
        trophies = unchangedTrophies(player.userId);
        player.trophiesDelta = 0;
      } else if (room.mode === 'quick') {
        // Quien no ha vuelto tras una actualización del juego gana los trofeos que le toquen, pero no pierde ninguno.
        const result = trophiesService.applyBattleResult(player.userId, { players: room.match.rosterSize, place, loss: player.restart !== 'away' });
        rewards = mergeRewards(rewards, result.rewards);
        trophies = trophiesView(result);
        player.trophiesDelta = result.delta;
      }
      if (played === 0) return { place, won, rewards, wallet: users.getWallet(player.userId), trophies };
      const game = activity.recordGame({
        userId: player.userId, mode: room.mode, online: true, packIds: room.config.packIds, difficulty: room.match.difficulty,
        correct: player.correctCount, total: played, score: player.score, maxStreak: player.maxStreak, perfect: isPerfect(player, played),
        place, players: playerCount, won, coins: rewards.coins, xp: rewards.xp, durationMs, meta: { code: room.code, team: player.team },
      });
      rewards = mergeRewards(rewards, player.eventRewards, game.rewards);
      return { place, won, rewards, wallet: users.getWallet(player.userId), trophies };
    });
  }

  function safeSettle(room, player, place, info) {
    try {
      return settlePlayer(room, player, place, info);
    } catch (err) {
      ctx.log.error(`online: no se han podido dar las recompensas al jugador ${player.userId}:`, err);
      // Si la cuenta ya no existe no hay monedero que enseñar: sin esto, el fallo dejaba la sala sin terminar.
      if (!ctx.services.users.getById(player.userId)) return null;
      return { place, won: false, rewards: emptyRewards(), wallet: ctx.services.users.getWallet(player.userId), trophies: null };
    }
  }

  /** `level`: el nivel al acabar (el de su insignia de rango); null en los invitados. */
  const resultLine = (player, place, played) => ({
    playerId: player.id, place, name: player.name, userId: player.userId, isGuest: player.isGuest, level: player.level ?? null,
    team: player.team, score: player.score, correctCount: player.correctCount, answeredCount: player.answeredCount,
    correctPct: percent(player.correctCount, played), avgMs: average(player.totalMs, player.answeredCount), maxStreak: player.maxStreak,
    left: player.left, trophiesDelta: player.trophiesDelta ?? null,
  });

  /**
   * Línea de la clasificación tal como se guarda en el historial. En el modo clase el nombre de los
   * invitados (alumnos sin cuenta, a menudo su nombre real) NO se guarda aquí: solo vive en el informe
   * del profesor (class_reports), que él puede borrar y que se borra con su cuenta. Aquí quedaría sin
   * dueño y sin plazo (nadie puede borrarlo). El nivel tampoco se guarda: es de ese momento y aquí no lo lee nadie.
   */
  const historyLine = (room, { level, ...line }) => (room.mode === 'class' && line.isGuest ? { ...line, name: CLASS_GUEST_PLACEHOLDER } : line);

  /** Guarda la partida en online_matches / online_match_players (historial). */
  function persistMatch(room, ended, lines) {
    const { match } = room;
    if (match.persisted) return;
    match.persisted = true;
    try {
      ctx.tx(() => {
        const ranking = lines.map((line) => historyLine(room, line));
        const matchId = Number(sql.insertMatch.run({
          mode: room.mode, roomCode: room.code, hostUserId: hostUserIdOf(room), packIds: JSON.stringify(room.config.packIds),
          difficulty: String(match.difficulty), questionCount: playedQuestions(room), playerCount: lines.length,
          config: JSON.stringify(room.config), summary: JSON.stringify({ ended, ranking, teams: teamStandings(room) }),
          startedAt: match.startedAt, finishedAt: endOf(room),
        }).lastInsertRowid);
        for (const line of lines) {
          if (line.userId === null) continue;
          sql.insertPlayer.run({ matchId, userId: line.userId, place: line.place, score: line.score, correct: line.correctCount, team: line.team, trophiesDelta: line.trophiesDelta ?? 0 });
        }
      });
    } catch (err) {
      ctx.log.error('online: no se ha podido guardar la partida en el historial:', err);
    }
  }

  /**
   * Lo que se guarda de una pregunta y su reparto. Las de elegir, tal como se vieron en la pantalla. Las de unir, ordenar y
   * escribir, con las tarjetas en su orden bueno y las respuestas en índices originales (docs/FORMATOS.md §4). Las de tocar el mapa, con
   * las claves de las zonas: classReports.js les pone el nombre al leerlas. Las de poner el reloj y pagar llevan
   * además su `solution` y el reparto ya con sus textos (docs/HACER.md §10). De los
   * dibujos van las referencias: la dirección se saca al leer el informe (services/classReports.js).
   */
  function questionContent({ q, options, key }, answers) {
    const { images, questions } = ctx.services;
    if (!isNewFormat(q.t)) return { options, correctAnswer: key.correct, distribution: distributionOf({ t: q.t, o: options }, answers), ...images.copyOf(q, key.order) };
    return {
      options: null, ...images.stored(images.cards(q), q), ...(q.t === 'write' && { ok: q.ok ?? [] }), ...(isHands(q) && { solution: solutionOf(q) }), correctAnswer: rightAnswer(q),
      distribution: distributionOf(q, answers.map((answer) => questions.originalAnswer(key.order, answer, q))),
    };
  }

  function questionLine(entry) {
    const { q, index, skipped } = entry;
    const all = [...entry.votes.values()];
    const given = all.filter(Boolean);
    const correct = given.filter((vote) => vote.correct).length;
    return {
      index, id: q.id, packId: q.packId, d: q.d, t: q.t, q: q.q, ...questionContent(entry, all.map((vote) => vote?.answer ?? null)), ...ctx.services.sounds.copyOf(q),
      answers: given.length, correct, noAnswer: entry.votes.size - given.length, correctPct: percent(correct, entry.votes.size),
      avgMs: average(given.reduce((sum, vote) => sum + vote.ms, 0), given.length), skipped,
    };
  }

  /** Informe del modo clase: por alumno y por pregunta (lo guarda services.classReports). */
  function buildReport(room, ended, lines, teams) {
    const { match } = room;
    const played = playedQuestions(room);
    const questions = match.history.map(questionLine);
    const players = lines.map((line) => ({
      place: line.place, name: line.name, isGuest: line.isGuest, userId: line.userId, level: line.level, team: line.team, score: line.score,
      correct: line.correctCount, answered: line.answeredCount, total: played, correctPct: line.correctPct, avgMs: line.avgMs, left: line.left,
    }));
    const totalCorrect = players.reduce((sum, player) => sum + player.correct, 0);
    return {
      title: room.config.title || `Clase ${room.code}`,
      roomCode: room.code,
      startedAt: toIso(match.startedAt),
      finishedAt: toIso(endOf(room)),
      durationMs: endOf(room) - match.startedAt,
      ended,
      difficulty: match.difficulty,
      seconds: room.config.seconds,
      pace: room.config.pace,
      packs: room.packsInfo.map((pack) => ({ id: pack.id, name: pack.name })),
      summary: {
        players: players.length, questions: played,
        avgCorrectPct: percent(totalCorrect, players.length * played),
        avgScore: average(players.reduce((sum, player) => sum + player.score, 0), players.length) ?? 0,
      },
      players,
      questions,
      teams: teams ? teams.map((team) => ({ id: team.id, name: team.name, score: team.score, place: team.place, members: team.members })) : null,
    };
  }

  function saveReport(room, ended, lines, teams) {
    try {
      return ctx.services.classReports.save({
        hostUserId: room.host.userId, roomCode: room.code, title: room.config.title || `Clase ${room.code}`,
        packIds: room.config.packIds, report: buildReport(room, ended, lines, teams),
      });
    } catch (err) {
      ctx.log.error('online: no se ha podido guardar el informe de la clase:', err);
      return null;
    }
  }

  /**
   * Termina la partida: reparte premios, guarda historial (e informe en clase) y deja la sala en
   * 'finished' con los resultados.
   * @param {'completed'|'opponents_left'|'ended_by_host'|'host_left'} ended
   */
  function finish(room, ended) {
    const { match } = room;
    if (!match || room.phase === 'finished' || room.closed) return;
    hub.engine.clearPhaseTimer(room);
    hub.engine.unpause(room);
    if (room.duel) { // ni paga, ni va al historial ni tiene informe: lo que cuenta es el torneo
      hub.engine.setPhase(room, 'finished');
      hub.duelFinished(room, ended);
      return;
    }
    const played = playedQuestions(room);
    const ranking = rankPlayers(room);
    const teams = teamStandings(room);
    const durationMs = endOf(room) - match.startedAt;
    ranking.forEach((player, i) => {
      if (player.left || player.userId === null) return;
      player.outcome = safeSettle(room, player, i + 1, { played, teams, playerCount: ranking.length, durationMs });
      // Si ha subido de nivel con esta partida, su insignia ya es la nueva (en la clasificación y si se queda en la sala).
      if (player.outcome?.wallet) player.level = player.outcome.wallet.level;
    });
    const lines = ranking.map((player, i) => resultLine(player, i + 1, played));
    room.results = {
      ended, questionsPlayed: played, questionsTotal: match.total, durationMs, ranking: lines, teams,
      podium: lines.filter((line) => !line.left).slice(0, 3).map((line) => line.playerId),
      winnerTeam: teams?.find((team) => team.place === 1)?.id ?? null,
    };
    placeAll(room, ranking, teams);
    persistMatch(room, ended, lines);
    if (room.mode === 'class' && room.host && room.host.userId !== null) room.reportId = saveReport(room, ended, lines, teams);
    for (const player of room.players.values()) ctx.services.presence?.donePlaying(player.userId, room.code);
    hub.engine.setPhase(room, 'finished');
    linger(room, room.mode === 'quick' ? hub.timings.quickLingerMs : hub.timings.finishedLingerMs);
    hub.broadcastRoom(room);
  }

  /** Cómo queda cada cual, para que nadie se burle de nadie (lib/emotes.js): se llama ya al corregir la última, que es cuando se sabe quién gana, y al terminar. */
  function placeAll(room, ranking = rankPlayers(room), teams = teamStandings(room)) {
    rankEnded(room, ranking.map((player, i) => [player, teams?.find(({ id }) => id === player.team)?.place ?? i + 1]));
  }

  /** La sala terminada se queda abierta este rato, para ver el final o pedir otra partida. */
  function linger(room, ms) {
    room.lingerTimer?.cancel();
    room.lingerTimer = hub.later(ms, () => hub.closeRoom(room, 'idle'), room);
  }

  /**
   * Batalla rápida: abandonar cuenta como último puesto (se aplica en el momento de irse). El 2.º en
   * irse queda penúltimo, etc., pero abandonar nunca SUMA trofeos (en una sala de 3, el penúltimo
   * puesto daría +5). Quien no ha vuelto tras una actualización del juego tampoco los pierde.
   */
  function penalizeLeaver(room, player) {
    const { match } = room;
    if (!match || player.userId === null) return;
    const place = match.rosterSize - match.leavers.length;
    match.leavers.push(player.id);
    if (player.restart === 'away') {
      player.trophiesDelta = 0;
      return;
    }
    try {
      player.trophiesDelta = ctx.services.trophies.applyBattleResult(player.userId, { players: match.rosterSize, place, gain: false }).delta;
    } catch (err) {
      ctx.log.error(`online: no se han podido quitar los trofeos por abandono al jugador ${player.userId}:`, err);
    }
  }

  /** Una batalla que se cierra sin terminar (se fueron todos): los abandonos quedan en el historial. */
  function persistAbandoned(room) {
    const { match } = room;
    if (!match || match.persisted || room.mode !== 'quick' || !match.leavers.length || room.phase === 'finished') return;
    const played = playedQuestions(room);
    persistMatch(room, 'abandoned', rankPlayers(room).map((player, i) => resultLine(player, i + 1, played)));
  }

  return { finish, placeAll, linger, penalizeLeaver, persistAbandoned };
}
