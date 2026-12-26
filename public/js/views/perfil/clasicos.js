// TriviGalaxia — los números de los clásicos, para el perfil. `r` es `classics` de GET /api/profile/:username ({ played, won, calcRight, bestCalcStreak });
// null si este servidor no tiene clásicos o si no se pueden ver (docs/CLASICOS.md §2.2).
import { StatTile } from '/js/ui/index.js';

/** Casillas con sus marcas, o null si aún no ha jugado ninguna. */
export function classicTiles(r) {
  if (!(r?.played > 0)) return null;
  const { played, won = 0, calcRight = 0, bestCalcStreak = 0 } = r;
  return [
    { icon: 'juegos', value: played, label: played === 1 ? 'Partida' : 'Partidas', tone: 'info' },
    { icon: 'trofeo', value: won, label: won === 1 ? 'Ganada' : 'Ganadas', tone: 'accent' },
    calcRight > 0 && { icon: 'cerebro', value: calcRight, label: calcRight === 1 ? 'Operación bien' : 'Operaciones bien', tone: 'ok' },
    bestCalcStreak > 1 && { icon: 'fuego', value: bestCalcStreak, label: 'Mejor racha', tone: 'xp' },
  ].filter(Boolean).map((t) => StatTile(t));
}
