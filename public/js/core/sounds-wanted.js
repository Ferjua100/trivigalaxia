// TriviGalaxia — lo que esta pestaña declara al servidor sobre las preguntas con sonido (docs/SONIDO.md §3, API.md §0.6).
//
//   import { soundsWanted } from '/js/core/sounds-wanted.js';
//   api.get('/games/current', { query: { formats: FORMATS_VERSION, sounds: soundsWanted() } });
//
// Va en su archivo, y no en settings.js, por las pestañas que se quedaron abiertas con la versión anterior del juego:
// su settings.js (ya en memoria) no lo tiene, y una vista recién descargada que lo pidiera de allí no llegaría a abrirse
// (docs/CLIENT.md §2.6 y shared/version.js). settings.js lo reexporta para lo que arranca con la página.

import { prefs } from './store.js';
import { SOUNDS_VERSION } from '/shared/sounds.js';

/** Lo que se declara al servidor junto a `formats`: 1 = sabe poner las preguntas con sonido y las quiere; 0 = sabe, pero no las quiere (API.md §0.6). */
export const soundsWanted = () => (prefs.get('questionSounds') === false ? 0 : SOUNDS_VERSION);
