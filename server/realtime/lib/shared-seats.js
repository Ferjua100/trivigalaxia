// Lo que comparten todos los juegos con salas: que no haya dos con el mismo código y que nadie esté sentado en dos sitios a la vez
// (docs/TORNEO.md §5.3). Cada uno es un hub en ctx.services con:
//   rooms                    Map código → sala
//   seats                    Map identidad ('u7', 'g_ab…') → { room, member }
//   releaseOwn(key, { by })  suelta lo que tenga ahí esa identidad; si está jugando, lanza `already_in_room` con { code, game }
// Se miran al usarlos, no al cargar: los módulos se cargan uno detrás de otro y puede faltar alguno.
import { randomInt } from 'node:crypto';
import { ROOM } from '../../../shared/constants.js';
import { errors } from '../../lib/errors.js';
import { containsProfanity } from '../../lib/profanity.js';

/**
 * Los servicios que son un hub de salas. Un juego nuevo se apunta aquí y en ningún sitio más.
 * El torneo de ajedrez va DELANTE de las mesas: quien juega en él tiene sitio en el torneo y en su mesa, y a quien intente entrar en otra sala tiene
 * que contestarle el torneo («estás en un torneo»), no la mesa (docs/TORNEO-AJEDREZ.md §7.2).
 */
export const GAMES = Object.freeze(['online', 'crosswordRooms', 'boardRooms', 'tournaments', 'chessTournaments', 'tableRooms']);
const CODE_ATTEMPTS = 50;

/** ¿Hay ya una sala con ese código en algún juego? */
export const codeTaken = (ctx, code) => GAMES.some((game) => ctx.services[game]?.rooms.has(code));

/** Un código libre en todos los juegos, sin letras que se confundan ni palabrotas. */
export function newCode(ctx) {
  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
    const code = Array.from({ length: ROOM.codeLength }, () => ROOM.codeAlphabet[randomInt(ROOM.codeAlphabet.length)]).join('');
    if (!codeTaken(ctx, code) && !containsProfanity(code)) return code;
  }
  throw errors.internal('Ahora mismo no se pueden crear más salas. Inténtalo dentro de un momento.');
}

/**
 * Los `details` de `already_in_room` de un torneo. Una pestaña de una versión anterior no sabría adónde ir: solo se le dice dónde está si todas
 * las suyas conocen el torneo (`?torneo=1`), igual que hacen las mesas de Clásicos con lo suyo.
 */
export const tournamentPlace = (ctx, key, code) => (ctx.gateway.connectionsOfKey(key).every((conn) => conn.tournament) ? { code, game: 'tournament' } : undefined);

/** ¿Tiene sitio en otro juego que no sea `me`? */
export const sitsElsewhere = (ctx, key, me) => GAMES.some((game) => game !== me && ctx.services[game]?.seats.has(key));

/**
 * Antes de sentarse en `me`: suelta lo que esa identidad tenga en espera en los demás juegos. Si en alguno está jugando, lanza
 * `already_in_room` con { code, game }. La cola de la Batalla rápida no es una sala: también se sale de ella, siempre (de la suya
 * se ocupa el propio hub del Trivial, que al volver a buscar rival conserva el turno).
 */
export function releaseElsewhere(ctx, key, me) {
  if (me !== 'online') ctx.services.online?.matchmaking.leave(key, 'left');
  for (const game of GAMES) if (game !== me) ctx.services[game]?.releaseOwn(key, { by: me });
}
