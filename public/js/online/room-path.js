// TriviGalaxia — A QUÉ PANTALLA LLEVA UNA SALA, según de qué juego sea. Los tres hubs (Trivial, Crucigramas y «El Gran Viaje») avisan con
// `already_in_room` y details { code, game }: el del Trivial no dice `game`.
const ROUTES = { crosswords: '/crucigramas/sala/:code', board: '/online/viaje/:code' };
export const roomRoute = (game) => ROUTES[game] ?? '/sala/:code';
/** Los dos argumentos de navigate() para ir a esa sala. @param {{ code:string, game?:string }} details */
export const roomTarget = ({ code, game } = {}) => [roomRoute(game), { params: { code } }];
