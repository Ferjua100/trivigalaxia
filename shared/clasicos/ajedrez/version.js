// Qué sabe enseñar este cliente del TORNEO DE AJEDREZ: va en la dirección del WebSocket (`?ajedrez=1`, core/ws.js) y en /api/online, y el servidor lo
// mira en conn.chessTournament (docs/TORNEO-AJEDREZ.md §11). Se sube si cambia la forma de un mensaje `ct_…`. Parámetro propio: el del torneo del Trivial
// (shared/torneo/version.js) no se toca. Archivo aparte y sin nada más: lo carga la app al arrancar.
export const CHESS_TOURNAMENT_CLIENT = 1;
