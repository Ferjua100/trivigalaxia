// MultiGalaxia — los números de Multiplica Birds, para el perfil. `r` es `birds` de GET /api/profile/:username ({ mundo, estrellas, niveles, adornos });
// null si aún no ha superado ningún nivel o si no se pueden ver (docs/BIRDS.md §6).
import { StatTile } from '/js/ui/index.js';

/** Casillas con sus marcas, o null si no hay nada que contar. */
export function birdsTiles(r) {
  if (!r || !(r.niveles > 0 || r.estrellas > 0)) return null;
  const de = (n, uno, varios) => (n === 1 ? uno : varios);
  return [
    { icon: 'aventura', value: r.mundo ?? 1, label: 'Mundo al que ha llegado', tone: 'info' },
    { icon: 'estrella', value: r.estrellas ?? 0, label: de(r.estrellas, 'Estrella', 'Estrellas'), tone: 'accent' },
    { icon: 'check', value: r.niveles ?? 0, label: de(r.niveles, 'Nivel superado', 'Niveles superados'), tone: 'ok' },
    { icon: 'mochila', value: r.adornos ?? 0, label: de(r.adornos, 'Adorno', 'Adornos'), tone: 'xp' },
  ].map((t) => StatTile(t));
}
