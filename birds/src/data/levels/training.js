// Campo de entrenamiento (modo 'training' y 'free'): nivel "sandbox" con dianas sencillas.
// GameScene lo usa en lugar de un nivel de campaña: pájaros ilimitados y, cuando caen todos
// los gremlins, aparece otra estructura (rotando entre TRAINING_LAYOUTS) para seguir tirando.
// Las estructuras son bajas y estables (helpers.js calcula la y exacta de cada pieza).

import { G, T, post, beam, box, foe, frame, stack, pyramid } from './helpers.js';

// ---------------------------------------------------------------------------
// Diseño A: dos casetas de madera y un gremlin en el suelo
// ---------------------------------------------------------------------------
function layoutA() {
  const f1 = frame('wood', 1350, G, 160, 100);
  const f2 = frame('wood', 1750, G, 160, 130);
  return {
    blocks: [...f1.blocks, ...f2.blocks, box('wood', 1550, G, 44), box('glass', 2000, G, 44)],
    enemies: [foe('basic', 1350, G), foe('basic', 1750, f2.top), foe('basic', 2000, G - 44)],
  };
}

// ---------------------------------------------------------------------------
// Diseño B: pirámide de cajas con gremlin arriba + torre de cristal
// ---------------------------------------------------------------------------
function layoutB() {
  const p = pyramid('wood', 1450, G, 3, 44);
  const s = stack('glass', 1850, G, 2, 44);
  return {
    blocks: [...p.blocks, ...s.blocks, post('wood', 2050, G, 90), post('wood', 2130, G, 90), beam('wood', 2090, G - 90, 120)],
    enemies: [foe('basic', 1450, p.top), foe('basic', 1850, s.top), foe('basic', 2090, G)],
  };
}

// ---------------------------------------------------------------------------
// Diseño C: "galería de tiro" con tres pedestales bajos
// ---------------------------------------------------------------------------
function layoutC() {
  const blocks = [];
  const enemies = [];
  [
    [1300, 'wood', 60],
    [1600, 'stone', 100],
    [1900, 'ice', 80],
  ].forEach(([x, m, h]) => {
    blocks.push(post(m, x - 30, G, h), post(m, x + 30, G, h), beam(m, x, G - h, 110));
    enemies.push(foe('basic', x, G - h - T));
  });
  blocks.push(box('glass', 2150, G, 44), box('glass', 2150, G - 44, 44));
  enemies.push(foe('basic', 2150, G - 88));
  return { blocks, enemies };
}

export const TRAINING_LAYOUTS = [layoutA, layoutB, layoutC];

/** Pájaros disponibles en la cola (se reponen sin fin) */
export const TRAINING_BIRDS = ['red', 'red', 'red'];

/**
 * Nivel de entrenamiento con el diseño `variant` (se repite cíclicamente).
 * @param {number} [variant=0]
 * @returns {object} LEVEL compatible con GameScene (docs/SPEC.md)
 */
export function getTrainingLevel(variant = 0) {
  const n = TRAINING_LAYOUTS.length;
  const idx = ((Math.floor(variant) % n) + n) % n;
  const { blocks, enemies } = TRAINING_LAYOUTS[idx]();
  return {
    id: 'E',
    name: 'Campo de entrenamiento',
    birds: TRAINING_BIRDS.slice(),
    tables: [],
    objective: { type: 'enemies', text: '¡Practica sin prisa!' },
    starThresholds: [10000, 20000, 30000],
    boss: false,
    training: true,
    variant: idx,
    blocks: JSON.parse(JSON.stringify(blocks)),
    enemies: JSON.parse(JSON.stringify(enemies)),
  };
}

export default getTrainingLevel;
