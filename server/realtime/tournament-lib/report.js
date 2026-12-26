// Modo torneo · EL INFORME DEL PROFE (docs/TORNEO.md §10.2): construye el objeto que guarda services/classReports.js, que es quien le da la forma
// del informe de siempre. Por orden alfabético; ni puestos ni puntos.
import { TOURNAMENT_MODE } from '../../../shared/torneo/online.js';

/** El título con que se guarda: se ve entre los de las clases, y así se distingue. */
export const reportTitle = ({ title }) => (title ? `Torneo · ${title}` : 'Torneo');

/**
 * @param {{ tournament: object, people: object[], entries: object[] }} result lo mismo que recibe settle()
 * @param {(packIds: string[], hostId: number) => { id: string, name: string }[]} describe el nombre de cada planeta
 * @returns {object|null} null si no lleva informe: con amigos, o si no se llegó a contestar nada
 */
export function buildTournamentReport({ tournament, people, entries }, describe) {
  const { kind, hostId, startedAt, finishedAt, packs, difficulty, pace, lights } = tournament;
  if (kind !== 'class' || !Number.isInteger(hostId) || !people.some(({ answered }) => answered > 0)) return null;
  return {
    kind: TOURNAMENT_MODE.id, title: reportTitle(tournament), startedAt, finishedAt, packs: describe(packs, hostId).map(({ id, name }) => ({ id, name })), difficulty, pace, lights,
    players: people.map(({ name, isGuest, userId, answers, answered, lights, blank, duels }) => ({ name, guest: isGuest, userId, place: null, correct: answers.filter(({ correct }) => correct).length, answered, lights, blank, duels }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' })),
    entries: entries.map(({ key, q, options, order, votes, blank, correct, answered }) => ({ key, q, options, order, votes, blank, correct, answered })),
  };
}
