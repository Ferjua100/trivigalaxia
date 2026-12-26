// Qué sabe enseñar este cliente del modo torneo: va en la dirección del WebSocket (`?torneo=1`, core/ws.js) y el servidor lo mira en
// conn.tournament (docs/TORNEO.md §9.2). Se sube si cambia la forma de un mensaje. Archivo aparte y sin nada más: lo carga la app al arrancar.
export const TOURNAMENT_CLIENT = 1;
