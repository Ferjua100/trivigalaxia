// Fábrica de bloques a partir de las definiciones de nivel.
import Block from '../entities/Block.js';

const BlockFactory = {
  /** Crea un bloque */
  create(scene, def) {
    return new Block(scene, def);
  },

  /** Crea todos los bloques de un nivel, ordenados de abajo a arriba (mejor asentamiento) */
  createAll(scene, defs = []) {
    return defs
      .slice()
      .sort((a, b) => b.y - a.y)
      .map((d) => new Block(scene, d));
  },

  /** Comprueba solapes entre definiciones (útil para validar diseños de niveles) */
  findOverlaps(defs = [], tolerance = 0.5) {
    const out = [];
    for (let i = 0; i < defs.length; i++) {
      for (let j = i + 1; j < defs.length; j++) {
        const a = defs[i],
          b = defs[j];
        if (a.angle || b.angle) continue;
        const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
        const oy = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
        if (ox > tolerance && oy > tolerance) out.push([i, j]);
      }
    }
    return out;
  },
};

export default BlockFactory;
export { BlockFactory };
