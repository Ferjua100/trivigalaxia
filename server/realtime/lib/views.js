// Lo que ve el cliente de una sala: la INSTANTÁNEA completa { t: 'room', room, you }.
// Regla de oro (SPEC §1.4): antes de la revelación aquí no sale ni la respuesta correcta ni lo que
// ha marcado cada rival; solo quién ha contestado ya. Lo que alguien ESCRIBE no lo ven los demás ni después.
// Todo lo sensible vive en room.match.round.key
// y en player.round, y solo se copia a la vista dentro de `reveal` o en el `you` de su dueño.
import { POWERUP_LIMITS } from '../../../shared/constants.js';
import { ONLINE_RULES, modeOf } from './config.js';
import { momentOf, mutedView } from './emotes.js';

export const GAME_PHASES = Object.freeze(['countdown', 'question', 'reveal', 'scoreboard']);
export const isPlaying = (room) => GAME_PHASES.includes(room.phase);

/** Jugadores que siguen en la partida (no se han ido), en orden de llegada. */
export const activePlayers = (room) => [...room.players.values()].filter((player) => !player.left);

/** ¿Ha contestado el jugador la pregunta en curso de la sala? */
const hasAnswered = (room, player) => player.round?.answer !== undefined && player.round.index === room.match?.round?.index;

/**
 * Clasificación: primero los que siguen jugando (puntos, aciertos, rapidez, antigüedad) y al final
 * los que abandonaron, el que antes se fue en último lugar.
 */
export function rankPlayers(room) {
  const playing = activePlayers(room).sort((a, b) => b.score - a.score || b.correctCount - a.correctCount || a.totalMs - b.totalMs || a.joinedAt - b.joinedAt || a.number - b.number);
  const gone = [...room.players.values()].filter((player) => player.left).sort((a, b) => b.leftOrder - a.leftOrder);
  return [...playing, ...gone];
}

/** Equipos con su puntuación (media de sus miembros en juego) y su puesto, o null si no hay equipos. */
export function teamStandings(room) {
  if (!room.config.teams || !room.teamCount) return null;
  const teams = [];
  for (let id = 1; id <= room.teamCount; id++) {
    const members = activePlayers(room).filter((player) => player.team === id);
    const total = members.reduce((sum, player) => sum + player.score, 0);
    const correct = members.reduce((sum, player) => sum + player.correctCount, 0);
    teams.push({ id, name: ONLINE_RULES.teamNames[id - 1], color: ONLINE_RULES.teamColors[id - 1], members: members.length, score: members.length ? Math.round(total / members.length) : 0, correctCount: correct });
  }
  const order = [...teams].sort((a, b) => b.score - a.score || b.correctCount - a.correctCount || a.id - b.id);
  for (const team of teams) team.place = order.indexOf(team) + 1;
  return teams;
}

function playerView(room, player, place) {
  return {
    id: player.id,
    userId: player.userId,
    name: player.name,
    equipped: player.equipped,
    level: player.level,
    league: player.league,
    isGuest: player.isGuest,
    isHost: room.mode === 'private' && room.hostKey === player.key,
    connected: player.connected,
    ready: player.ready,
    team: player.team,
    score: player.score,
    correctCount: player.correctCount,
    streak: player.streak,
    lastPoints: player.lastPoints,
    answered: (room.phase === 'question' || room.phase === 'reveal') && hasAnswered(room, player),
    place,
    left: player.left,
  };
}

function roundView(room) {
  const round = room.match?.round;
  if (!round || !['question', 'reveal', 'scoreboard'].includes(room.phase)) return null;
  const view = {
    index: round.index,
    total: room.match.total,
    question: round.question,
    startedAt: round.startedAt,
    endsAt: round.endsAt,
    durationMs: round.durationMs,
    leadMs: round.leadMs ?? 0, // antes de startedAt: lo que se deja para oír el sonido (0 si no lleva)
    answeredCount: activePlayers(room).filter((player) => hasAnswered(room, player)).length,
    playerCount: activePlayers(room).length,
    isLast: round.index === room.match.total - 1,
  };
  // `reveal` solo existe cuando la pregunta ya se ha corregido.
  if (round.reveal) view.reveal = round.reveal;
  return view;
}

/** El juego se ha actualizado y se espera a los que estaban (restart.js): cuántos eran y cuántos han vuelto. null si no se espera a nadie. */
function restartView(room) {
  if (!room.restart) return null;
  const { at, until, resumesAt } = room.restart;
  const expected = [...room.players.values()].filter((player) => player.restart && !player.left);
  return { at, until, resumesAt, expected: expected.length, back: expected.filter((player) => player.restart === 'back').length };
}

/** Parte de la instantánea que es igual para todos los de la sala. */
export function roomView(room) {
  const ranking = rankPlayers(room);
  const mode = modeOf(room.mode);
  return {
    code: room.code,
    mode: room.mode,
    phase: room.phase,
    paused: Boolean(room.paused),
    pausedReason: room.paused?.reason ?? null,
    pausedAt: room.paused?.at ?? null,
    pauseRemainingMs: room.paused?.remainingMs ?? null,
    restart: restartView(room),
    locked: Boolean(room.locked),
    hostId: room.mode === 'class' ? (room.host ? 'host' : null) : room.mode === 'private' ? [...room.players.values()].find((p) => p.key === room.hostKey)?.id ?? null : null,
    host: room.host ? { name: room.host.name, connected: room.host.connected } : null,
    config: { ...room.config, packs: room.packsInfo },
    difficulty: room.match?.difficulty ?? null,
    minPlayers: mode.minPlayers,
    maxPlayers: mode.maxPlayers,
    players: [...room.players.values()].map((player) => playerView(room, player, ranking.indexOf(player) + 1)),
    teams: teamStandings(room),
    phaseStartedAt: room.phaseStartedAt,
    phaseEndsAt: room.phaseEndsAt,
    phaseDurationMs: room.phaseDurationMs,
    round: roundView(room),
    preload: room.preload, // imágenes de la pregunta que viene, sin decir cuál es cada una
    preloadSounds: room.preloadSounds ?? [], // y su sonido
    results: room.phase === 'finished' ? room.results : null,
  };
}

function powerupsView(ctx, room, player) {
  if (!room.config.powerups || player.userId === null) return null;
  const stock = ctx.services.inventory.getPowerups(player.userId);
  const mine = room.phase === 'question' ? player.round : null;
  const { round } = room.match ?? {};
  return {
    allowed: ONLINE_RULES.powerups,
    inventory: Object.fromEntries(ONLINE_RULES.powerups.map((id) => [id, stock[id] ?? 0])),
    usedInGame: player.powerupsUsed,
    leftInGame: Math.max(0, POWERUP_LIMITS.perGame - player.powerupsUsed),
    usedThisQuestion: mine?.powerup ?? null,
    removed: mine?.removed ?? null,
    double: Boolean(mine?.double),
    frozenUntil: mine?.frozenAt !== undefined ? Math.max(mine.frozenAt, round.startedAt) + mine.deadline - round.endsAt : null, // cuándo vuelve a correr su reloj
  };
}

/** Parte de la instantánea que solo ve su dueño. */
export function youView(ctx, room, member) {
  if (member.role === 'host') {
    return { role: 'host', id: 'host', isHost: true, reportId: room.phase === 'finished' ? room.reportId ?? null : null };
  }
  const inQuestion = room.phase === 'question' || room.phase === 'reveal';
  const answered = inQuestion && hasAnswered(room, member);
  return {
    role: 'player',
    id: member.id,
    isHost: room.mode === 'private' && room.hostKey === member.key,
    team: member.team,
    answered,
    answer: answered ? member.round.answer : null,
    near: room.phase === 'reveal' && answered && member.round.near, // «¡Casi!»: ha escrito la palabra con una letra mal
    deadline: room.phase === 'question' && member.round ? member.round.deadline : null,
    powerups: powerupsView(ctx, room, member),
    outcome: room.phase === 'finished' ? member.outcome ?? null : null,
    moment: emoteMoment(room, member),
    ...mutedView(member, activePlayers(room)),
  };
}

/** Instantánea completa para un miembro de la sala. */
export function snapshotFor(ctx, room, member, shared = roomView(room)) {
  return { t: 'room', now: ctx.now(), room: shared, you: youView(ctx, room, member) };
}

/**
 * El momento de esa persona, para los emotes (lib/emotes.js). Mientras se ven la solución y la clasificación, si ha fallado alguien que sigue en la sala (o que está
 * volviendo tras una actualización), quien no ha fallado solo manda ánimos. En un duelo del torneo a veces no se dice quién falla (a oscuras, o a quien mira la Gran
 * Final): allí, quien acierta, siempre, que si no la rueda se lo chivaría. Y en la última de un duelo, que lo decide, también.
 */
export function emoteMoment(room, member) {
  const people = activePlayers(room), solved = room.phase === 'reveal' || room.phase === 'scoreboard', { view } = room.duel ?? {};
  const failed = new Set((solved ? room.match?.round?.reveal?.results ?? [] : []).filter(({ correct }) => !correct).map(({ playerId }) => playerId));
  const always = view && (view.special === 'eclipse' || view.finals || view.n >= view.questions), sad = always ? solved : people.some(({ id, connected, restart }) => (connected || restart === 'away') && failed.has(id));
  return momentOf(room, member, people, { pregunta: room.phase === 'question', calma: sad && !failed.has(member.id) });
}

/** Resumen corto de una sala (mensaje `session` y comprobación por REST). */
export function roomSummary(room) {
  return { code: room.code, mode: room.mode, phase: room.phase };
}
