// Los crucigramas montados, en memoria (lib/crosswordContent.js). `available` es false si faltan los archivos: el juego funciona
// igual, sin crucigramas (no sale su tarjeta al elegir juego y su API responde 404).
import { loadCrosswords } from '../lib/crosswordContent.js';

/** @param {{ config: { CONTENT_DIR: string }, log: any }} ctx */
export default function createCrosswordContentService(ctx) {
  const all = loadCrosswords(ctx.config.CONTENT_DIR, ctx.log);
  return {
    available: Boolean(all),
    maps: all?.maps ?? [],
    /** @returns {import('../lib/crosswordContent.js').Puzzle|null} lleva la solución: nunca al cliente */
    get: (id) => all?.get(id) ?? null,
    daily: all?.daily ?? null,
    /** Cuántos hay en la reserva en línea de ese nivel (1-3): 'o-<nivel>-<001…n>'. */
    onlineCount: (level) => all?.onlineCount(level) ?? 0,
  };
}
