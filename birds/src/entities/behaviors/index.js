// Registro de COMPORTAMIENTOS de enemigo (EXPANSIÓN 2.0): id → definición.
// Un enemigo los declara en su tipo (data/enemies*.js → behavior) o en la entrada del nivel
// ({type:'basic', x, y, behavior:{id:'patrol', range:120}}). Admite 'id', {id, ...params} o una lista.
//
// Definición (en behaviors/general.js, world7.js, world8.js):
//   patrol: {
//     spawn() {},                       // al crearse (puede lanzar una animación de aparición)
//     update(time, dt) {},              // cada frame (movimiento: volar, patrullar, teletransporte, invisibilidad…)
//     onDamage(amount, source) { return amount; },   // puede reducir/anular el daño (escudos, armaduras)
//     onHit(other, vRel, point) {},     // choque físico (antes del daño)
//     onDeath() {},                     // al morir (explotar, dividirse, soltar objetos…)
//     destroy() {},                     // limpieza (también al salir de la escena)
//     onAnswer({correct, q, ...}) {},   // + CUALQUIER gancho del bus (systems/SystemManager.HOOKS)
//   }
// `this` es la instancia (Object.create(def)) con: this.enemy, this.scene, this.api (= scene.api),
// this.cfg (parámetros), this.anims (entities/EnemyAnims.js).
// Los dueños solo editan su archivo; para añadir otro archivo, NOTAS DE INTEGRACIÓN (fundación).

import general from './general.js';
import world7 from './world7.js';
import world8 from './world8.js';
// 3.0
import v3a from './v3a.js';
import v3b from './v3b.js';
import encounters from './encounters.js';
// 4.0: un archivo por mundo + élites + variantes (fundación)
import v4w9 from './v4w9.js';
import v4w10 from './v4w10.js';
import v4w11 from './v4w11.js';
import v4w12 from './v4w12.js';
import v4elites from './v4elites.js';
import v4variants from './v4variants.js';

export const BEHAVIORS = { ...v4w9, ...v4w10, ...v4w11, ...v4w12, ...v4elites, ...v4variants, ...general, ...world7, ...world8, ...v3a, ...v3b, ...encounters };

export function registerBehavior(id, def) {
  BEHAVIORS[id] = def;
}

export function getBehavior(id) {
  return BEHAVIORS[id] || null;
}

/** Normaliza behavior ('id' | {id,...} | [...]) → [{id, cfg}] */
export function normalizeBehaviors(spec) {
  if (!spec) return [];
  const list = Array.isArray(spec) ? spec : [spec];
  return list
    .map((b) => (typeof b === 'string' ? { id: b, cfg: {} } : b && b.id ? { id: b.id, cfg: b } : null))
    .filter(Boolean);
}

export default BEHAVIORS;
