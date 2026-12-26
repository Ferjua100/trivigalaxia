// Qué sabe enseñar este cliente del modo torneo: va en la dirección del WebSocket (`?torneo=2`, core/ws.js) y el servidor lo mira en
// conn.tournament (docs/TORNEO.md §9.2). Se sube si cambia la forma de un mensaje. Archivo aparte y sin nada más: lo carga la app al arrancar.
//   1  el torneo      2  además, la Copa Galaxia: un torneo que la lleva solo admite pantallas que la sepan pintar (GALAXY.client, §24.9)
export const TOURNAMENT_CLIENT = 2;
