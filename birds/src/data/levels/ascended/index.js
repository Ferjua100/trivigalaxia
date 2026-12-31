// Versiones ASCENDIDAS de los niveles de la segunda campaña (4.0, docs/V4_SPEC.md §4). Fundación.
// Un nivel tiene versión ascendida si define `ascended: {…cambios}` en su propia definición o si hay una entrada con
// su id en data/levels/ascended/worldN.js (esta manda). El resultado es el nivel base con los cambios aplicados.
// Progreso y estrellas APARTE: save.endgame.ascended[mundo].levels[id] (progression/Endgame.js).
import asc9 from './world9.js';
import asc10 from './world10.js';
import asc11 from './world11.js';
import asc12 from './world12.js';

export const ASCENDED_BY_WORLD = { 9: asc9, 10: asc10, 11: asc11, 12: asc12 };

const ADD = { addEnemies: 'enemies', addBlocks: 'blocks', addMechanics: 'mechanics', addEvents: 'events' };

/** Cambios ascendidos de un nivel base (objeto) o null si no tiene versión ascendida */
export function ascendedOverrides(worldId, base) {
  if (!base) return null;
  const file = (ASCENDED_BY_WORLD[Number(worldId)] || {})[base.id];
  const inline = base.ascended && typeof base.ascended === 'object' ? base.ascended : null;
  if (!file && !inline) return null;
  return { ...(inline || {}), ...(file || {}) };
}

/** Aplica los cambios a una COPIA del nivel base → nivel ascendido completo */
export function applyAscended(base, ov) {
  const lv = JSON.parse(JSON.stringify(base));
  const o = JSON.parse(JSON.stringify(ov || {}));
  delete lv.ascended;
  for (const [k, v] of Object.entries(o)) if (!(k in ADD) && k !== 'variantAll' && k !== 'id') lv[k] = v;
  for (const [k, field] of Object.entries(ADD)) if (Array.isArray(o[k])) lv[field] = [...(lv[field] || []), ...o[k]];
  if (o.variantAll) for (const e of lv.enemies || []) if (!e.variant) e.variant = o.variantAll;
  if (!o.name) lv.name = `${base.name} (ascendido)`;
  lv.ascendedOf = base.id;
  lv.isAscended = true;
  return lv;
}
