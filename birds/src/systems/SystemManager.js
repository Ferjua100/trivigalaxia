// Bus de ganchos de la partida (EXPANSIÓN 2.0).
//
// GameScene crea un SystemManager por partida y llama a los ganchos opcionales de cada
// "sistema" registrado (cosméticos, mecánicas de nivel, desafíos, secretos, recompensas,
// jefes, comportamientos de enemigos…). Un sistema es CUALQUIER objeto: solo se llaman los
// métodos que tenga. Contrato completo y ejemplos en docs/EXPANSION_SPEC.md.
//
//   const sm = new SystemManager(scene);
//   sm.add(obj, { priority: 0, name: 'Mi sistema' });   // mayor prioridad = se llama DESPUÉS
//   sm.call('onLaunch', bird);                          // llama a todos (errores aislados)
//   sm.canWin();                                         // false si algún sistema dice que aún no
//   sm.constraints();                                    // fusión de getQuestionConstraints()
//
// Reglas:
//  - Un error dentro de un gancho NUNCA rompe la partida: se registra en consola una sola vez
//    por (sistema, gancho) y se sigue con el resto.
//  - Añadir/quitar sistemas durante una llamada es seguro (se itera sobre una copia).

/** Nombres de ganchos que GameScene (y las entidades) llaman. Documentados en EXPANSION_SPEC. */
export const HOOKS = [
  // ciclo de vida
  'prepareLevel', // (level, scene)         antes de crear bloques/enemigos: puede mutar la copia del nivel
  'create', //       (scene, level)         todo creado (bloques, enemigos, tirachinas, HUD…)
  'update', //       (time, dt)             cada frame (time = scene.gameTime, se para en pausa)
  'destroy', //      ()                     al cerrar la escena
  'onPause', //      ()
  'onResume', //     ()
  // preguntas
  'getQuestionConstraints', // () → {tables?, factors?, factorMin?, factorMax?} | null
  'onQuestion', //   (q)                    pregunta mostrada
  'onAnswer', //     ({correct, q, ms, streak, value, timeout, shielded})
  // pájaros
  'onBirdSpawn', //  (bird)                 pájaro creado (en cola o clon de Trío)
  'onLaunch', //     (bird)                 cuerpo físico creado y lanzado (también clones)
  'onBirdUpdate', // (bird, time, dt)       cada frame mientras vuela
  'onBirdImpact', // (bird, other, vRel, point)
  'onAbility', //    (bird, abilityId)      habilidad activada con éxito
  'onBirdFinished', // (bird)
  // mundo
  'onBlockDamaged', // (block, amount, source)
  'onBlockBroken', //  (block, source)
  'onEnemySpawn', //   (enemy)
  'onEnemyDamaged', // (enemy, amount, source)
  'onEnemyKilled', //  (enemy)
  'onBossPhase', //    (boss, phaseIndex, phase)
  'onBossDefeated', // (boss)
  'onScore', //        (points, x, y)
  // turno y final
  'onTurnResolved', // ()                   todos los pájaros del disparo han terminado
  'onOutOfBirds', //   () → string[] | null  ids de pájaros de refuerzo (p.ej. jefes)
  'canWin', //         () → boolean          false = esperar (secuencia de derrota del jefe…)
  'onWin', //          (result)              puede añadir result.coins, result.rewards[], result.extra{}
  'onLose', //         (info)
  // ---- 3.0 (docs/V3_SPEC.md §1) ----
  'onAimStart', //           (bird, turn)                           pájaro cargado en el tirachinas (turn = 1, 2, 3…)
  'onStructureDestroyed', // (tag, {levelId, x, y, declared, name})  no queda ningún bloque con ese tag
  'onEntranceFound', //      (entrance, {levelId, isNew})           un pájaro tocó una entrada secreta
  'onPickup', //             ({id, type, variant, x, y, reward})    objeto oculto recogido
  'onMechanism', //          (entry, ctx)                           mecanismo activado
  'onEvent', //              (type, phase:'warn'|'start'|'end', inst)
  'onEncounter', //          (id, phase:'warn'|'spawn'|'defeated'|'fled', enemy)
  'onSecretDiscovered', //   (secretId, level)                      nivel secreto descubierto durante la partida
];

/**
 * Adaptador para registrar en el bus un objeto que YA recibe algunos ganchos por otra vía
 * (p.ej. un jefe, cuyo update() llama GameScene en el bucle de enemigos): reenvía todos los HOOKS
 * que el objeto implemente salvo los excluidos.
 */
export function busAdapter(obj, exclude = ['update', 'create', 'prepareLevel']) {
  const ex = new Set(exclude);
  const a = { target: obj };
  for (const h of HOOKS) {
    if (ex.has(h) || typeof obj[h] !== 'function') continue;
    a[h] = (...args) => obj[h](...args);
  }
  return a;
}

export default class SystemManager {
  constructor(scene) {
    this.scene = scene;
    this.entries = []; // {sys, priority, name}
    this.failed = new Set();
    this.destroyed = false;
  }

  /** Registra un sistema (objeto con ganchos opcionales). Devuelve el propio sistema. */
  add(sys, { priority = 0, name = null } = {}) {
    if (!sys || this.entries.some((e) => e.sys === sys)) return sys;
    this.entries.push({ sys, priority, name: name || (sys.constructor && sys.constructor.name) || 'system' });
    // orden estable por prioridad (menor primero)
    this.entries.sort((a, b) => a.priority - b.priority);
    return sys;
  }

  remove(sys) {
    this.entries = this.entries.filter((e) => e.sys !== sys);
  }

  has(sys) {
    return this.entries.some((e) => e.sys === sys);
  }

  /** Busca un sistema por nombre (p.ej. 'MechanicsSystem') */
  get(name) {
    const e = this.entries.find((x) => x.name === name);
    return e ? e.sys : null;
  }

  list() {
    return this.entries.map((e) => e.sys);
  }

  /** Ejecuta fn(sys) protegida */
  safe(entry, hook, fn) {
    try {
      return fn();
    } catch (err) {
      const key = `${entry.name}.${hook}`;
      if (!this.failed.has(key)) {
        this.failed.add(key);
        console.error(`[SystemManager] error en ${key}`, err);
      }
      return undefined;
    }
  }

  /** Llama al gancho `hook` en todos los sistemas que lo tengan. Devuelve la lista de resultados. */
  call(hook, ...args) {
    if (this.destroyed && hook !== 'destroy') return [];
    const out = [];
    for (const e of this.entries.slice()) {
      const fn = e.sys[hook];
      if (typeof fn !== 'function') continue;
      const r = this.safe(e, hook, () => fn.apply(e.sys, args));
      if (r !== undefined) out.push(r);
    }
    return out;
  }

  /** ¿Se puede ganar ya? (todos los canWin() distintos de false) */
  canWin() {
    return this.call('canWin').every((r) => r !== false);
  }

  /**
   * Restricciones de la siguiente pregunta: se fusionan los getQuestionConstraints() de todos los
   * sistemas; las claves de un sistema de MAYOR prioridad (los jefes) sustituyen a las anteriores.
   * Devuelve null si nadie restringe nada.
   */
  constraints() {
    let merged = null;
    for (const r of this.call('getQuestionConstraints')) {
      if (!r || typeof r !== 'object') continue;
      merged = { ...(merged || {}), ...r };
    }
    return merged;
  }

  /** Une los arrays devueltos por un gancho (p.ej. onOutOfBirds → ids de pájaros) */
  collectArrays(hook, ...args) {
    const out = [];
    for (const r of this.call(hook, ...args)) if (Array.isArray(r)) out.push(...r);
    return out;
  }

  destroy() {
    if (this.destroyed) return;
    this.call('destroy');
    this.destroyed = true;
    this.entries = [];
  }
}

export { SystemManager };
