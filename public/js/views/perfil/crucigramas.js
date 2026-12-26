// TriviGalaxia — los números de los crucigramas, para el perfil y las estadísticas. `r` es `crosswords` de GET /api/stats y de
// GET /api/users/:username (docs/CRUCIGRAMAS.md §6.4); null si este servidor no tiene crucigramas o si no se pueden ver.
import { StatTile } from '/js/ui/index.js';

/** Casillas con sus marcas, o null si aún no ha hecho ninguno. Las que están a cero no salen, salvo las dos primeras. */
export function crosswordTiles(r) {
  if (!r || !(r.done > 0 || r.online > 0 || r.dailyTotal > 0)) return null;
  const one = (n, single, many) => (n === 1 ? single : many);
  return [
    { icon: 'crucigrama', value: r.done, label: 'En los mapas', tone: 'info', always: true },
    { icon: 'estrella', value: r.stars, label: one(r.stars, 'Estrella', 'Estrellas'), tone: 'accent', always: true },
    { icon: 'aventura', value: r.maps, label: one(r.maps, 'Mapa completo', 'Mapas completos'), tone: 'ok' },
    { icon: 'candado-abierto', value: r.secrets, label: one(r.secrets, 'Secreta adivinada', 'Secretas adivinadas'), tone: 'xp' },
    { icon: 'escudo', value: r.giants ?? 0, label: one(r.giants, 'Gigante terminado', 'Gigantes terminados'), tone: 'accent' },
    { icon: 'corona', value: r.crowns ?? 0, label: one(r.crowns, 'Corona de experto', 'Coronas de experto'), tone: 'accent' },
    { icon: 'cerebro', value: r.clean, label: 'Sin ayudas', tone: 'accent' },
    { icon: 'calendario', value: r.dailyTotal, label: one(r.dailyTotal, 'Crucigrama del día', 'Crucigramas del día'), tone: 'info' },
    { icon: 'online', value: r.online, label: one(r.online, 'Partida online', 'Partidas online'), tone: 'info' },
    { icon: 'trofeo', value: r.wins, label: one(r.wins, 'Carrera ganada', 'Carreras ganadas'), tone: 'ok' },
  ].filter((t) => t.always || t.value > 0).map(({ always: _, ...t }) => StatTile(t));
}
