// Sistema de MECÁNICAS de nivel (EXPANSIÓN 2.0).
// Lee level.mechanics = [{type:'lowGravity', ...cfg}, ...] y crea una instancia por entrada a
// partir del registro systems/mechanics/index.js (type → definición).
//
// Definición de una mecánica (en systems/mechanics/world7.js / world8.js):
//   export default {
//     meteorShower: {
//       create(scene, cfg, level) { this.next = 0; },   // `this` = instancia propia (Object.create(def))
//       update(time, dt) { ... },                         // + cualquier gancho del bus (HOOKS)
//       onBirdImpact(bird, other, vRel, point) { ... },
//       destroy() { ... },
//     },
//   };
// Si create() devuelve un objeto, ESE objeto es la instancia (estilo fábrica).
// La instancia recibe siempre: this.scene, this.cfg, this.level, this.api (= scene.api).
// Cada instancia se registra en scene.systems → recibe TODOS los ganchos del bus que defina.

import { MECHANICS } from './mechanics/index.js';

export default class MechanicsSystem {
  static systemName = 'MechanicsSystem';

  constructor(scene) {
    this.scene = scene;
    this.instances = [];
  }

  create(scene, level) {
    const list = Array.isArray(level && level.mechanics) ? level.mechanics : [];
    list.forEach((entry, i) => this.spawn(entry, i));
  }

  /** Crea una mecánica en caliente (también la usan los ganchos de test) */
  spawn(entry, i = this.instances.length) {
    const cfg = typeof entry === 'string' ? { type: entry } : entry || {};
    const def = MECHANICS[cfg.type];
    if (!def) {
      console.warn('[Mechanics] mecánica desconocida:', cfg.type);
      return null;
    }
    const scene = this.scene;
    let inst = Object.create(def);
    Object.assign(inst, { scene, cfg, level: scene.level, api: scene.api, mechanicType: cfg.type, index: i });
    try {
      const ret = typeof def.create === 'function' ? def.create.call(inst, scene, cfg, scene.level) : null;
      if (ret && typeof ret === 'object' && ret !== inst) {
        inst = ret;
        if (!inst.scene) Object.assign(inst, { scene, cfg, level: scene.level, api: scene.api, mechanicType: cfg.type });
      }
    } catch (e) {
      console.error('[Mechanics] error al crear', cfg.type, e);
      return null;
    }
    // las instancias NO deben recibir otra vez create/prepareLevel desde el bus
    const proxy = Object.create(inst);
    proxy.create = undefined;
    proxy.prepareLevel = undefined;
    this.instances.push({ inst, proxy });
    scene.systems.add(proxy, { priority: 25, name: `mechanic:${cfg.type}` });
    return inst;
  }

  /** Instancias activas (opcionalmente de un tipo) */
  get(type) {
    return this.instances.map((x) => x.inst).filter((m) => !type || m.mechanicType === type);
  }

  destroy() {
    // el bus ya llama a destroy() en cada proxy (registrado como sistema)
    this.instances = [];
  }
}
