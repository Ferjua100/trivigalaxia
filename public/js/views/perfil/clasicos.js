// TriviGalaxia — los números de los clásicos, para el perfil. `r` es `classics` de GET /api/profile/:username ({ played, won, calcRight, bestCalcStreak, chess?, draw? });
// `chess` ({ games, lessons, mates, takes }) solo viene si hay algo: terminadas, lecciones y retos, nunca cuántas se han ganado o perdido (docs/AJEDREZ.md §9.4).
// `draw` ({ games, guessed, understood }), igual: terminadas, palabras acertadas y dibujos que le han acertado (docs/DIBUJA.md).
// null si este servidor no tiene clásicos o si no se pueden ver (docs/CLASICOS.md §2.2).
import { StatTile } from '/js/ui/index.js';

/** Casillas con sus marcas, o null si aún no ha jugado ninguna. */
export function classicTiles(r) {
  if (!(r?.played > 0) && !r?.chess && !r?.draw) return null;
  const { played = 0, won = 0, calcRight = 0, bestCalcStreak = 0 } = r, { games = 0, lessons = 0, mates = 0, takes = 0 } = r.chess ?? {}, puzzles = mates + takes, drawn = r.draw ?? {};
  const cards = played > 0 ? [
    { icon: 'juegos', value: played, label: played === 1 ? 'Partida' : 'Partidas', tone: 'info' },
    { icon: 'trofeo', value: won, label: won === 1 ? 'Ganada' : 'Ganadas', tone: 'accent' },
    calcRight > 0 && { icon: 'cerebro', value: calcRight, label: calcRight === 1 ? 'Operación bien' : 'Operaciones bien', tone: 'ok' },
    bestCalcStreak > 1 && { icon: 'fuego', value: bestCalcStreak, label: 'Mejor racha', tone: 'xp' },
  ] : [], chess = [
    games > 0 && { icon: 'juegos', value: games, label: games === 1 ? 'Partida de ajedrez' : 'Partidas de ajedrez', tone: 'info' },
    lessons > 0 && { icon: 'estrella', value: lessons, label: lessons === 1 ? 'Lección de ajedrez' : 'Lecciones de ajedrez', tone: 'accent' },
    puzzles > 0 && { icon: 'cerebro', value: puzzles, label: puzzles === 1 ? 'Reto de ajedrez' : 'Retos de ajedrez', tone: 'ok' },
  ], draw = [
    drawn.games > 0 && { icon: 'editar', value: drawn.games, label: drawn.games === 1 ? 'Partida de dibujar' : 'Partidas de dibujar', tone: 'info' },
    drawn.guessed > 0 && { icon: 'ojo', value: drawn.guessed, label: drawn.guessed === 1 ? 'Palabra adivinada' : 'Palabras adivinadas', tone: 'ok' },
    drawn.understood > 0 && { icon: 'estrella', value: drawn.understood, label: drawn.understood === 1 ? 'Dibujo que te han adivinado' : 'Dibujos que te han adivinado', tone: 'accent' },
  ];
  const all = [...cards, ...chess, ...draw].filter(Boolean);
  return all.length ? all.map((t) => StatTile(t)) : null;
}
