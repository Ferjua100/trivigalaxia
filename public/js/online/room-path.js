// TriviGalaxia — A QUÉ PANTALLA LLEVA UNA SALA, según de qué juego sea. Los hubs (Trivial, Crucigramas, «El Gran Viaje», Clásicos, el torneo y el torneo de ajedrez) avisan con
// `already_in_room` y details { code, game }: el del Trivial no dice `game`.
const ROUTES = { crosswords: '/crucigramas/sala/:code', board: '/online/viaje/:code', classics: '/clasicos/mesa/:code', tournament: '/torneo/:code', chessTournament: '/ajedrez/torneo/:code' };
export const roomRoute = (game) => ROUTES[game] ?? '/sala/:code';
/**
 * Los dos argumentos de navigate() para ir a esa sala. Vale lo que dice `already_in_room` y también una sala de `session` o de una instantánea: la de
 * un duelo lleva en `tournament` el código de su torneo, y es ahí adonde se va (docs/TORNEO.md §5.2).
 * @param {{ code:string, game?:string, tournament?:string }} details
 */
export const roomTarget = ({ code, game, tournament } = {}) => [roomRoute(tournament ? 'tournament' : game), { params: { code: tournament ?? code } }];
