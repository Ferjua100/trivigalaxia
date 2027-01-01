// TriviGalaxia — EL ÚLTIMO JUEGO al que se ha jugado (docs/MAPA-JUEGOS.md §5): se ve aquí al momento y se guarda en la cuenta, para cualquier ordenador.
//
//   noteVisit('classics', 'chess')         está en ese juego; lo segundo, cuál de los que lleva dentro (`parts`). Repetirlo no hace nada, salvo con
//                                          `entering`: acaba de entrar, y desde que esta pestaña preguntó puede haber jugado a otro en otro ordenador
//   keepVisit(notices, uid, askedAt)       los avisos de un GET /api/me, sin que uno pedido antes de guardarlo pise lo nuevo (core/session.js)
//   playedAt(path, { from, direction })    ¿abrir esa pantalla es jugar, o solo se pasa por ella?

import { menuPart } from '../../../shared/games-menu.js';
import { api } from './api.js';
import { store } from './store.js';

/** Son de un juego, pero no es jugar: lo del profe, sus planetas y las clasificaciones. */
const LOOKING = /^\/(mis-clases|pizarra|clase|paquetes|clasificaciones)\b|^\/ajedrez\/torneo\/[^/]+\/(mandos|pizarra)$/;
/** Al inicio de TriviGalaxia se llega también de rebote (volver, entrar, un juego apagado): solo cuenta si se elige en el mapa. */
export const playedAt = (path, { from = null, direction = 'forward' } = {}) => !LOOKING.test(path) && (path !== '/inicio' || (from === 'juegos' && direction === 'forward'));

let mine = null;                          // lo último de esta pestaña: { uid, game, inside, state: 'sending' | 'saved' | 'failed', savedAt }
let sending = Promise.resolve();          // de una en una: la última en salir es la última en llegar

const withMine = (notices) => {
  const menu = notices.gamesMenu;
  return { ...notices, gamesMenu: { ...menu, last: mine.game, inside: mine.inside ?? (menu.last === mine.game ? menu.inside : null) ?? null, fresh: (menu.fresh ?? []).filter((id) => id !== mine.game) } };
};

function send(visit) {
  visit.state = 'sending';
  sending = sending.then(async () => {
    try { await api.post('/games-menu/visit', { gameId: visit.game, inside: menuPart(visit.game, visit.inside)?.id }); } catch (e) {
      if (!e?.status || e.status >= 500 || e.status === 429) { visit.state = 'failed'; return; }      // se repite con el siguiente GET /api/me
    }
    visit.state = 'saved'; visit.savedAt = performance.now();
  });
}

export function noteVisit(game, inside = null, { entering = false } = {}) {
  const me = store.get('me'), notices = store.get('meta')?.notices, menu = notices?.gamesMenu, part = menuPart(game, inside)?.id ?? null;
  if (!me?.id || me.mock) return;
  const known = menu ?? (mine?.uid === me.id ? { last: mine.game, inside: mine.inside } : null), same = known?.last === game && !known.fresh?.includes(game) && (!part || known.inside === part);
  if (same && !entering) return;
  mine = { uid: me.id, game, inside: part ?? (known?.last === game ? known.inside : null) ?? null };
  if (menu && !same) store.patch('meta', { notices: withMine(notices) });
  send(mine);
}

export function keepVisit(notices, uid, askedAt) {
  if (!mine || mine.uid !== uid || (mine.state === 'saved' && askedAt >= mine.savedAt)) return notices;
  if (mine.state === 'failed') send(mine);
  return notices?.gamesMenu ? withMine(notices) : notices;
}
