// TriviGalaxia — A QUÉ PANTALLA LLEVA UNA SALA, según de qué juego sea. Los cuatro hubs (Trivial, Crucigramas, «El Gran Viaje» y Clásicos) avisan con
// `already_in_room` y details { code, game }: el del Trivial no dice `game`.
const ROUTES = { crosswords: '/crucigramas/sala/:code', board: '/online/viaje/:code', classics: '/clasicos/mesa/:code' };
export const roomRoute = (game) => ROUTES[game] ?? '/sala/:code';
/** Los dos argumentos de navigate() para ir a esa sala. @param {{ code:string, game?:string }} details */
export const roomTarget = ({ code, game } = {}) => [roomRoute(game), { params: { code } }];
