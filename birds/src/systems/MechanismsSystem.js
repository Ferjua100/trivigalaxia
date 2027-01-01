// MECANISMOS POR ACIERTO (3.0): "cada acierto activa un mecanismo". Prioridad 38.
// Dueño: agente "mechanics". Contrato: docs/V3_SPEC.md §9. Acciones: systems/mechanisms/actions.js.
//
//   level.mechanisms: [{
//     id: 'puerta',                       // único en el nivel
//     trigger: 'correct'                  // cada acierto (con once:false) o el primero (once:true, por defecto)
//            | 'correct:3'                // al llegar a 3 aciertos en el nivel
//            | 'streak:3'                 // al encadenar 3 aciertos seguidos
//            | 'structure:tag'            // al destruir la estructura con ese tag
//            | 'pickup:id' | 'pickup'     // al recoger ese objeto (o cualquiera)
//            | 'turn:2'                   // cuando el jugador va a apuntar su 2.º disparo
//            | 'cores'                    // al destruir todos los núcleos (mecánica cores)
//            | 'phase:2'                  // al empezar la fase 2 (level.phases)
//            | 'shield' | 'rope:tag' | 'collapse'   // escudo apagado, cuerda cortada, tramo hundido
//            | 'mechanism:id'             // en cadena: cuando se activa otro mecanismo
//     action: 'openGate' | 'dropBridge' | 'lowerBridge' | 'disableShield' | 'movePlatform' | 'slidePlatform' |
//             'spinPlatform' | 'cutRope' | 'fireTrap' | 'collapseGround' | 'lever',
//     targetTag: 'puerta',                // bloques sobre los que actúa
//     once: true,                         // false = se repite cada vez que se cumple el trigger
//     lever: { x, y },                    // opcional: palanca visible (obj_lever_off → obj_lever_on) con contador
//     label: 'texto del aviso',           // opcional (por defecto el de la acción)
//     ...parámetros de la acción
//   }]
// Un fallo NUNCA deshace un mecanismo ni castiga: solo no avanza.
// Al activarse: palanca + rótulo + sonido + destello en el objetivo y gancho del bus onMechanism(entry, ctx).
//
// También de este sistema (para no tocar GameScene):
//   - level.phases → se convierte en la mecánica {type:'phases'} (systems/mechanics/v3.js).
//   - Game {customLevel: {...nivel}} → juega un nivel que no está en la campaña (laboratorio de mecánicas
//     data/levels/lab.js, QA). No guarda progreso de campaña (scene.mode = 'lab').
//
// API: sys.entries → [{id, done, count, progress, need}], sys.fire(id), sys.add(def), sys.signal(kind, arg)

import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { DEPTHS, FONTS } from '../config/constants.js';
import { MECHANISM_ACTIONS } from './mechanisms/index.js';

/** Triggers que llegan por signal(kind, arg) desde las mecánicas */
const SIGNALS = new Set(['cores', 'phase', 'shield', 'rope', 'collapse', 'mechanism']);

export default class MechanismsSystem {
  static systemName = 'MechanismsSystem';

  constructor(scene) {
    this.scene = scene;
    this.entries = [];
    this.correct = 0;
    this.applyCustomLevel();
  }

  /**
   * QA / laboratorio: scene.start('Game', { worldId, levelIndex: 0, customLevel: {...} }) sustituye el
   * contenido del nivel cargado por el que se pasa (antes de que ningún sistema lo lea). Se juega en modo
   * 'lab': no toca el progreso de la campaña ni los secretos.
   */
  applyCustomLevel() {
    const sc = this.scene;
    const data = (sc.sys && sc.sys.settings && sc.sys.settings.data) || {};
    const custom = data.customLevel;
    if (!custom || typeof custom !== 'object' || !sc.level) return;
    const copy = JSON.parse(JSON.stringify(custom));
    for (const k of Object.keys(sc.level)) delete sc.level[k];
    Object.assign(sc.level, { id: 'LAB', name: 'Laboratorio', birds: ['red', 'red', 'red'], starThresholds: [1000, 20000, 40000], blocks: [], enemies: [], ...copy });
    sc.mode = 'lab';
    if (sc.launchData) Object.assign(sc.launchData, { mode: 'lab', customLevel: copy });
    const lg = sc.level.gravity;
    if (lg && sc.gravity) {
      sc.gravity = { x: Number(lg.x) || 0, y: lg.y != null ? Number(lg.y) : sc.gravity.y };
      sc.matter.world.setGravity(sc.gravity.x, sc.gravity.y);
    }
  }

  prepareLevel(level) {
    // level.phases es azúcar de la mecánica 'phases' (así la valida y la crea MechanicsSystem)
    if (level && Array.isArray(level.phases) && level.phases.length) {
      if (!Array.isArray(level.mechanics)) level.mechanics = [];
      if (!level.mechanics.some((m) => m && m.type === 'phases')) level.mechanics.push({ type: 'phases', phases: level.phases });
    }
  }

  create(scene, level) {
    for (const def of level.mechanisms || []) this.add(def);
  }

  add(def) {
    const sc = this.scene;
    const [kind, ...rest] = String(def.trigger || 'correct').split(':');
    const arg = rest.length ? rest.join(':') : null;
    const e = { id: def.id || `m${this.entries.length}`, def, kind, arg, done: false, count: 0, lever: null, pips: null, progress: 0, need: 1 };
    e.need = kind === 'correct' || kind === 'streak' ? Math.max(1, Number(arg) || (kind === 'streak' ? 3 : 1)) : 1;
    if (def.lever) {
      PlaceholderFactory.ensure(sc, 'obj_lever_off');
      PlaceholderFactory.ensure(sc, 'obj_lever_on');
      const img = sc.add.image(def.lever.x, def.lever.y, 'obj_lever_off').setDepth(DEPTHS.blocks - 0.4);
      img.setScale((def.lever.size || 84) / Math.max(img.width, img.height));
      e.lever = img;
      // contador sobre la palanca: el jugador VE cuánto falta («1/3»)
      if (kind === 'correct' || kind === 'streak') {
        e.pips = sc.add
          .text(def.lever.x, def.lever.y - (def.lever.size || 84) / 2 - 16, '', { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '26px', color: '#FFFFFF', stroke: '#2B2D42', strokeThickness: 6 })
          .setOrigin(0.5)
          .setDepth(DEPTHS.blocks - 0.4);
        this.refreshPips(e);
      }
    }
    this.entries.push(e);
    return e;
  }

  refreshPips(e, bump = false) {
    if (!e.pips || !e.pips.scene) return;
    if (e.done && e.def.once !== false) e.pips.setText('¡Hecho!').setColor('#B9F6CA');
    else e.pips.setText(`${Math.min(e.progress, e.need)}/${e.need}`);
    if (bump) this.scene.tweens.add({ targets: e.pips, scale: 1.3, duration: 110, yoyo: true });
  }

  /** Dispara los mecanismos cuyo trigger coincide */
  trigger(kind, test) {
    for (const e of this.entries) {
      if (e.kind !== kind || (e.done && e.def.once !== false)) continue;
      if (test(e)) this.run(e);
    }
  }

  onAnswer({ correct, streak }) {
    if (!correct) return; // un fallo no deshace nada: solo no avanza
    this.correct++;
    for (const e of this.entries) {
      if (e.done && e.def.once !== false) continue;
      if (e.kind === 'correct') e.progress = e.def.once === false ? ((this.correct - 1) % e.need) + 1 : this.correct;
      else if (e.kind === 'streak') e.progress = e.def.once === false ? ((streak - 1) % e.need) + 1 : streak;
      else continue;
      this.refreshPips(e, true);
    }
    this.trigger('correct', (e) => (e.arg == null ? true : this.correct === e.need || (e.def.once === false && this.correct % e.need === 0)));
    this.trigger('streak', (e) => streak >= e.need && (e.def.once !== false || streak % e.need === 0));
  }

  onStructureDestroyed(tag) {
    this.trigger('structure', (e) => e.arg === tag);
  }

  onPickup(p) {
    this.trigger('pickup', (e) => e.arg == null || e.arg === p.id || e.arg === p.type);
  }

  onAimStart(bird, turn) {
    this.trigger('turn', (e) => turn === Number(e.arg || 1) || (e.def.once === false && turn % Number(e.arg || 1) === 0));
  }

  onMechanism(entry) {
    this.trigger('mechanism', (e) => e.arg === entry.id && e.def !== entry);
  }

  /** Avisos de las mecánicas 3.0: signal('cores'), signal('phase', 2), signal('shield', id), signal('rope', tag)… */
  signal(kind, arg = null) {
    if (!SIGNALS.has(kind)) return;
    this.trigger(kind, (e) => e.arg == null || String(e.arg) === String(arg));
  }

  fire(id) {
    const e = this.entries.find((x) => x.id === id);
    return e ? this.run(e) : false;
  }

  run(e) {
    const sc = this.scene;
    const action = MECHANISM_ACTIONS[e.def.action];
    if (!action || typeof action.run !== 'function') {
      console.warn('[Mechanisms] acción desconocida:', e.def.action);
      return false;
    }
    const targets = () => (e.def.targetTag ? sc.api.blocksByTag(e.def.targetTag) : []);
    const first = targets()[0];
    const focus = first ? { x: first.x, y: first.y } : e.lever ? { x: e.lever.x, y: e.lever.y } : null;
    const ctx = { scene: sc, api: sc.api, level: sc.level, system: this, targets, focus, entry: e };
    let ok = false;
    try {
      ok = action.run(ctx, e.def) !== false;
    } catch (err) {
      console.error('[Mechanisms] error en la acción', e.def.action, err);
    }
    if (!ok) return false;
    e.done = true;
    e.count++;
    if (e.lever) {
      e.lever.setTexture('obj_lever_on');
      sc.tweens.add({ targets: e.lever, angle: { from: -8, to: 0 }, duration: 250 });
      sc.api.burst('spark', e.lever.x, e.lever.y - 20, 6, 0xb9f6ca);
      if (e.def.once === false) {
        // mecanismo repetible: la palanca vuelve a su sitio para el siguiente acierto
        sc.time.delayedCall(900, () => e.lever && e.lever.scene && e.lever.setTexture('obj_lever_off'));
      }
    }
    this.refreshPips(e, true);
    AudioManager.play('v3_mechanism');
    const label = e.def.label || action.label || '¡Mecanismo activado!';
    if (e.def.silent !== true) sc.api.banner(label, { color: '#B9F6CA', stroke: '#1B5E20', size: 50, ms: 1400, y: 300 });
    if (focus) sc.api.burst('star', focus.x, focus.y, 10);
    sc.systems.call('onMechanism', e.def, ctx);
    return true;
  }

  /**
   * Red de seguridad: si un mecanismo, una trampa o un derrumbe acaban con el ÚLTIMO enemigo mientras el
   * jugador responde o apunta (fuera de un vuelo), GameScene no lo comprueba hasta el siguiente disparo.
   * Aquí se da la partida por ganada tras 0,6 s sin enemigos (solo campaña/secretos/lab y si nadie pide esperar).
   */
  update(time) {
    const sc = this.scene;
    if (sc.enemies.length || sc.winPending || sc.isTraining || sc.mode === 'challenge' || (sc.level && sc.level.challenge) || (sc.state !== 'QUESTION' && sc.state !== 'AIM')) {
      this.emptySince = 0;
      return;
    }
    if (!this.emptySince) this.emptySince = time;
    else if (time - this.emptySince > 600 && sc.systems.canWin()) sc.checkWinSoon();
  }

  destroy() {
    this.entries = [];
  }
}
