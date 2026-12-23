// Trofeos y ligas de la Batalla rápida (SPEC §5). El cambio de trofeos por puesto sale de
// TROPHY_DELTAS; sumar/restar (sin bajar de 0), el máximo histórico y el evento 'trophies' los hace
// progression.addTrophies. Este servicio añade las reglas de la batalla y las vistas para el cliente.
import { LEAGUES, TROPHY_DELTAS, leagueFor } from '../../shared/constants.js';
import { errors } from '../lib/errors.js';

const leagueView = (league) => ({ id: league.id, name: league.name, icon: league.icon, color: league.color, min: league.min });

/** Cambio de trofeos de un puesto (1 = ganador) en una batalla de `players` jugadores (2-4). */
export function trophyDelta(players, place) {
  const table = TROPHY_DELTAS[players];
  if (!table || !Number.isInteger(place) || place < 1 || place > table.length) throw new TypeError(`trofeos: puesto ${place} de ${players} no válido`);
  return table[place - 1];
}

/** Liga, siguiente liga y progreso hacia ella para una cantidad de trofeos. */
export function leagueProgress(trophies) {
  const league = leagueFor(trophies);
  const next = LEAGUES[LEAGUES.findIndex((l) => l.id === league.id) + 1] ?? null;
  return {
    league: leagueView(league),
    nextLeague: next ? { ...leagueView(next), missing: next.min - trophies } : null,
    progress: next ? (trophies - league.min) / (next.min - league.min) : 1,
  };
}

/**
 * @param {{ tx: Function, services: any }} ctx
 */
export default function createTrophiesService(ctx) {
  /**
   * Aplica a un jugador el resultado de una Batalla rápida.
   * @param {number} userId
   * @param {{ players: number, place: number, gain?: boolean, loss?: boolean }} result  nº de jugadores de la sala y
   *   puesto final. `gain: false` = el cambio nunca es positivo (quien abandona no puede sumar trofeos
   *   aunque su puesto de abandono, p. ej. el 2.º de 3, los diera); `loss: false` = nunca es negativo.
   * @returns {{ delta: number, expected: number, trophies: number, league: object, previousLeague: object,
   *             leagueChanged: boolean, nextLeague: object|null, progress: number, rewards: object }}
   *   delta = cambio real (puede ser menor que `expected` si ya estaba en 0); rewards = lo desbloqueado por liga.
   */
  function applyBattleResult(userId, { players, place, gain = true, loss = true }) {
    const expected = Math.max(loss ? -Infinity : 0, Math.min(gain ? Infinity : 0, trophyDelta(players, place)));
    return ctx.tx(() => {
      const before = ctx.services.users.getById(userId);
      if (!before) throw errors.notFound('No encontramos a ese jugador.');
      const result = ctx.services.progression.addTrophies(userId, expected);
      return {
        delta: result.delta,
        expected,
        trophies: result.trophies,
        previousLeague: leagueView(leagueFor(before.trophies)),
        leagueChanged: result.leagueChanged,
        ...leagueProgress(result.trophies),
        rewards: result.rewards,
      };
    });
  }

  /** Trofeos actuales, récord y liga de un jugador (para la pantalla de online). */
  function summary(userId) {
    const user = ctx.services.users.getById(userId);
    if (!user) throw errors.notFound('No encontramos a ese jugador.');
    return { trophies: user.trophies, bestTrophies: user.bestTrophies, ...leagueProgress(user.trophies) };
  }

  return { applyBattleResult, summary, trophyDelta, leagueProgress, leagues: () => LEAGUES.map(leagueView) };
}
