// Constantes de tiempo de los clanes compartidas por el juego y por el generador de reglas (tools/rules/clans.mjs).
// Semana de donaciones: empieza el lunes 00:00 UTC (1970-01-05 fue lunes = día 4 desde el 1970-01-01).
export const DAY_MS = 24 * 3600 * 1000;
export const WEEK_MS = 7 * DAY_MS;
export const WEEK_OFFSET_MS = 4 * DAY_MS;
// Guerras de clanes (design/clan_wars/ARCHITECTURE.md §2): días de batalla = lunes a viernes UTC; una batalla empezada antes
// del viernes a las 24:00 todavía se puede puntuar durante el margen.
export const WAR_BATTLE_DAYS = 5;
export const WAR_BATTLE_MS = WAR_BATTLE_DAYS * DAY_MS;
export const WAR_GRACE_MS = 15 * 60 * 1000;
