// Generadores procedurales de la EXPANSIÓN 2.0. Cada archivo exporta por defecto un mapa
//   { 'clave_textura': (scene, key, U) => { U.canvasTex(scene, key, w, h, (ctx) => { ...dibujo... }) } }
// U = PlaceholderFactory.utils (canvasTex, glossyEllipse, drawEyes, drawCartoonBird/Enemy/Boss,
// drawScenery, drawBadgeIcon, shade, hex, rng, roundRect, starPath…).
// REGLA: el generador solo se ejecuta si la clave NO llegó en assets/manifest.json, así que en
// cuanto se genere el arte con Higgsfield (misma clave) lo sustituye sin tocar código.
// Las claves de textura son SIEMPRE minúsculas con guiones bajos (/^[a-z0-9_]+$/, como el manifest).
import birds2 from './birds2.js';
import enemies2 from './enemies2.js';
import bossesA from './bossesA.js';
import bossesB from './bossesB.js';
import world7 from './world7.js';
import world8 from './world8.js';
import cosmetics from './cosmetics.js';
// 3.0: un archivo por agente (así nadie pisa a nadie). v3.js = fundación.
import v3 from './v3.js';
import v3enemiesA from './v3enemiesA.js';
import v3enemiesB from './v3enemiesB.js';
import v3events from './v3events.js';
import v3mechanics from './v3mechanics.js';
import v3pickups from './v3pickups.js';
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

export default [birds2, enemies2, bossesA, bossesB, world7, world8, cosmetics, v3, v3enemiesA, v3enemiesB, v3events, v3mechanics, v3pickups, v3secrets, v3map, v3scenery, v4, v4w9, v4w10, v4w11, v4w12, v4elites, v4bosses, v4cosmetics, v4chests, v4profile, v4endgame, v4tower, v4album, v4menu];
