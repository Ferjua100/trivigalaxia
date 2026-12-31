// Sonidos y músicas de la EXPANSIÓN 2.0. main.js llama a registerAudio() al arrancar.
// Cada archivo exporta { sfx: {nombre: function (k, opts) {...}}, music: {tema: def} }:
//   sfx  → AudioManager.registerSfx(nombre, fn)  (dentro de fn: this.tone({...}), this.noise({...}))
//   music→ AudioManager.registerMusic(tema, def) ({root, scale, bpm, lead, bass, prog} o step())
// Los dueños solo editan su archivo. Para añadir otro, NOTAS DE INTEGRACIÓN (fundación).
import AudioManager from '../core/AudioManager.js';
import birds2 from './birds2.js';
import world7 from './world7.js';
import world8 from './world8.js';
// 3.0: un archivo por agente. v3.js = fundación (sonidos comunes de exploración).
import v3 from './v3.js';
import v3enemiesA from './v3enemiesA.js';
import v3enemiesB from './v3enemiesB.js';
import v3events from './v3events.js';
import v3mechanics from './v3mechanics.js';
import v3explore from './v3explore.js';
import v3secrets from './v3secrets.js';
import v3map from './v3map.js';
import v3scenery from './v3scenery.js';
// 4.0: un archivo por agente. v4.js = fundación.
import v4 from './v4.js';
import v4w9 from './v4w9.js';
import v4w10 from './v4w10.js';
import v4w11 from './v4w11.js';
import v4w12 from './v4w12.js';
import v4elites from './v4elites.js';
import v4bosses from './v4bosses.js';
import v4cosmetics from './v4cosmetics.js';
import v4chests from './v4chests.js';
import v4profile from './v4profile.js';
import v4endgame from './v4endgame.js';
import v4tower from './v4tower.js';
import v4album from './v4album.js';
import v4menu from './v4menu.js';

export const AUDIO_MODULES = [birds2, world7, world8, v3, v3enemiesA, v3enemiesB, v3events, v3mechanics, v3explore, v3secrets, v3map, v3scenery, v4, v4w9, v4w10, v4w11, v4w12, v4elites, v4bosses, v4cosmetics, v4chests, v4profile, v4endgame, v4tower, v4album, v4menu];

export function registerAudio(am = AudioManager) {
  for (const mod of AUDIO_MODULES) {
    for (const [name, fn] of Object.entries((mod && mod.sfx) || {})) am.registerSfx(name, fn);
    for (const [theme, def] of Object.entries((mod && mod.music) || {})) am.registerMusic(theme, def);
  }
}

export default registerAudio;
