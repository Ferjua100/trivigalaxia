// EXPLORACIÓN dentro de la partida (3.0). Dueño final: agente "secrets". Prioridad 45 en el bus.
// Contrato: docs/V3_SPEC.md §6.
//
// 1) ESTRUCTURAS CON TAG. Cualquier bloque de nivel puede llevar `tag`. Cuando no queda vivo NINGÚN
//    bloque de un tag (rotos o caídos fuera del mundo):
//      · gancho del bus  onStructureDestroyed(tag, {levelId, x, y, declared})      (siempre)
//      · si el tag está declarado en level.structures:[{tag, name?}] →
//        save.exploration.structures['<levelId>:<tag>'] = timestamp  y  EventBus 'structure:destroyed'
//        {levelId, tag, name}  (lo usan las condiciones {type:'structure', levelId, tag}).
// 2) ENTRADAS de camino alternativo. level.entrances:[{id, pos:{x,y}, hiddenBehind?:tag, texture?, name?}]
//    Una puerta/portal que brilla (oculta hasta romper la estructura `hiddenBehind`). Cuando un pájaro
//    la toca: save.exploration.routes['<levelId>:<id>'] = timestamp, EventBus 'entrance:found'
//    {levelId, id} y gancho onEntranceFound(entrance). (Condición {type:'path', levelId, entranceId}.)
// 3) ESTADÍSTICAS para condiciones (solo campaña): fallos del nivel → stats.cleanLevels / cleanRun /
//    bestCleanRun al ganar; stats.bestStreak en directo. Emite 'exploration:stats'.
// 4) Aviso en partida cuando se descubre un nivel secreto ('secretLevel:discovered').
//
// QA: scene.systems.get('ExplorationSystem').tags → {tag: {alive, done}}, .entrances, .findEntrance(id)

import SaveManager from '../core/SaveManager.js';
import EventBus from '../core/EventBus.js';
import AudioManager from '../core/AudioManager.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { DEPTHS } from '../config/constants.js';
import { segDist, BirdTouch } from './util.js';

const ENTRANCE_R = 58;

export default class ExplorationSystem {
  static systemName = 'ExplorationSystem';

  constructor(scene) {
    this.scene = scene;
    this.tags = {};
    this.entrances = [];
    this.touch = new BirdTouch();
    this.wrong = 0;
    this.nextPoll = 0;
    this.onDiscovered = (info) => this.announce(info);
    EventBus.on('secretLevel:discovered', this.onDiscovered);
  }

  /** Solo campaña y niveles secretos guardan exploración (no entrenamiento ni desafíos) */
  persistent() {
    const m = this.scene.mode;
    return !this.scene.isTraining && (!m || m === 'campaign' || m === 'secret');
  }

  create(scene, level) {
    const declared = new Map((level.structures || []).map((s) => [s.tag, s]));
    for (const b of scene.blocks) {
      if (!b.tag) continue;
      const t = this.tags[b.tag] || (this.tags[b.tag] = { alive: 0, done: false, x: b.x, y: b.y, declared: declared.get(b.tag) || null });
      t.alive++;
    }
    for (const def of level.entrances || []) this.addEntrance(def);
  }

  // ---- estructuras -----------------------------------------------------------
  update(time) {
    if (time < this.nextPoll) return;
    this.nextPoll = time + 250;
    const pending = Object.keys(this.tags).filter((t) => !this.tags[t].done);
    if (!pending.length) return;
    const alive = {};
    for (const b of this.scene.blocks) {
      if (b.dead || !b.tag) continue;
      alive[b.tag] = (alive[b.tag] || 0) + 1;
      const t = this.tags[b.tag];
      if (t) {
        t.x = b.x;
        t.y = b.y;
      }
    }
    for (const tag of pending) {
      this.tags[tag].alive = alive[tag] || 0;
      if (!alive[tag]) this.structureDestroyed(tag);
    }
  }

  structureDestroyed(tag) {
    const t = this.tags[tag];
    if (!t || t.done) return;
    t.done = true;
    const sc = this.scene;
    const levelId = sc.level.id;
    const info = { levelId, tag, x: t.x, y: t.y, declared: !!t.declared, name: t.declared ? t.declared.name || null : null };
    sc.systems.call('onStructureDestroyed', tag, info);
    if (!t.declared || !this.persistent()) return;
    const key = `${levelId}:${tag}`;
    const isNew = !SaveManager.get().exploration.structures[key];
    if (isNew) {
      SaveManager.update((s) => {
        s.exploration.structures[key] = Date.now();
      });
      sc.api.floatText(t.x, t.y - 60, t.declared.name ? `¡${t.declared.name}!` : '¡Estructura secreta!', { color: '#FFF59D', size: 34 });
      AudioManager.play('star', { intensity: 0.6 });
    }
    EventBus.emit('structure:destroyed', { ...info, isNew });
  }

  // ---- entradas --------------------------------------------------------------
  addEntrance(def) {
    const sc = this.scene;
    const key = PlaceholderFactory.ensure(sc, def.texture || 'fx_portal_blue');
    const x = def.pos.x;
    const y = def.pos.y;
    const img = sc.add.image(x, y, key).setDepth(DEPTHS.blocks - 0.6);
    img.setScale((def.size || 120) / Math.max(img.width, img.height));
    const base = img.scale;
    const tween = sc.tweens.add({ targets: img, scale: base * 1.1, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const found = this.persistent() && !!SaveManager.get().exploration.routes[`${sc.level.id}:${def.id}`];
    const e = { id: def.id, def, x, y, img, tween, hidden: !!def.hiddenBehind, found, used: false };
    if (e.hidden) img.setVisible(false);
    if (found) img.setAlpha(0.55); // ya conocida: se ve, pero no vuelve a premiar
    this.entrances.push(e);
    return e;
  }

  findEntrance(id) {
    return this.entrances.find((e) => e.id === id) || null;
  }

  onStructureDestroyed(tag) {
    for (const e of this.entrances) {
      if (!e.hidden || e.def.hiddenBehind !== tag) continue;
      e.hidden = false;
      // la entrada se toca con OTRO pájaro (el que rompió la estructura no cuenta), salvo que ya no quede ninguno
      e.revealShot = this.scene.shotsFired || 0;
      e.img.setVisible(true).setAlpha(0);
      this.scene.tweens.add({ targets: e.img, alpha: e.found ? 0.55 : 1, duration: 500 });
      this.scene.api.burst('star', e.x, e.y, 12);
      this.scene.api.hint('¡Ha aparecido una entrada secreta! Tócala con un pájaro.', { color: 0x7e57c2, icon: 'icon_secret' });
    }
  }

  onBirdUpdate(bird) {
    if (!this.entrances.length) return;
    this.touch.step(bird, (x0, y0, x1, y1) => {
      for (const e of this.entrances) {
        if (e.hidden || e.used) continue;
        if (e.revealShot != null && (this.scene.shotsFired || 0) <= e.revealShot && this.scene.waitingBirds && this.scene.waitingBirds.length > 0) continue;
        if (segDist(e.x, e.y, x0, y0, x1, y1) <= ENTRANCE_R + (bird.radius || 26)) this.enter(e);
      }
    });
  }

  onBirdFinished(bird) {
    this.touch.forget(bird);
  }

  /** Un pájaro ha tocado la entrada (también QA: enter(findEntrance(id))) */
  enter(e) {
    if (!e || e.used) return false;
    e.used = true;
    const sc = this.scene;
    const levelId = sc.level.id;
    const isNew = this.persistent() && !e.found;
    if (isNew) {
      SaveManager.update((s) => {
        s.exploration.routes[`${levelId}:${e.id}`] = Date.now();
      });
      e.found = true;
    }
    AudioManager.play('star', { intensity: 0.9 });
    sc.api.burst('star', e.x, e.y, 16);
    sc.tweens.add({ targets: e.img, angle: 360, alpha: 0.4, duration: 700 });
    if (isNew) {
      sc.api.banner(`¡Camino secreto!\n${e.def.name || 'Has encontrado una entrada escondida'}`, { color: '#D1B3FF', stroke: '#311B92', size: 52, ms: 2000, y: 320 });
      this.bannerUntil = sc.time.now + 2200; // el rótulo de «nivel secreto descubierto» espera a que termine este
    }
    sc.systems.call('onEntranceFound', e, { levelId, isNew });
    EventBus.emit('entrance:found', { levelId, id: e.id, isNew });
    return true;
  }

  // ---- estadísticas para condiciones -------------------------------------------
  onAnswer({ correct, streak }) {
    if (!correct) {
      this.wrong++;
      return;
    }
    if (!this.persistent()) return;
    const st = SaveManager.get().exploration.stats;
    // los secretos piden la racha conseguida jugando SU mundo (stats.byWorld); la global se conserva
    const bw = this.worldStats(st);
    let better = false;
    if (bw && streak > (bw.bestStreak || 0)) {
      bw.bestStreak = streak;
      better = true;
    }
    if (streak > (st.bestStreak || 0)) {
      st.bestStreak = streak; // se persiste con el siguiente guardado (recordAnswer guarda cada respuesta)
      better = true;
    }
    if (better) EventBus.emit('exploration:stats', { bestStreak: streak, worldId: this.worldId() });
  }

  /** Mundo al que pertenece la partida (campaña o secreto de ese mundo) */
  worldId() {
    const sc = this.scene;
    const w = Number((sc.level && sc.level.world) || sc.worldId);
    return Number.isFinite(w) && w > 0 ? w : null;
  }

  /** Estadísticas del mundo de esta partida dentro de `stats` (se crean si faltan) */
  worldStats(st) {
    const w = this.worldId();
    if (!w) return null;
    if (!st.byWorld || typeof st.byWorld !== 'object' || Array.isArray(st.byWorld)) st.byWorld = {};
    if (!st.byWorld[w] || typeof st.byWorld[w] !== 'object') st.byWorld[w] = { bestStreak: 0, cleanRun: 0, bestCleanRun: 0 };
    return st.byWorld[w];
  }

  onWin(result) {
    if (this.scene.mode !== 'campaign') return;
    const id = this.scene.level.id;
    const clean = this.wrong === 0;
    SaveManager.update((s) => {
      const st = s.exploration.stats;
      if (clean) {
        if (!st.cleanLevels[id]) st.cleanLevels[id] = Date.now();
        st.cleanRun = (st.cleanRun || 0) + 1;
        st.bestCleanRun = Math.max(st.bestCleanRun || 0, st.cleanRun);
      } else st.cleanRun = 0;
      // serie de niveles limpios DENTRO de este mundo (condición `noErrors: n` de sus secretos)
      const bw = this.worldStats(st);
      if (bw) {
        if (clean) {
          bw.cleanRun = (bw.cleanRun || 0) + 1;
          bw.bestCleanRun = Math.max(bw.bestCleanRun || 0, bw.cleanRun);
        } else bw.cleanRun = 0;
      }
    });
    if (result && result.extra) result.extra.noErrors = clean;
    // 'level:complete' (que GameScene emite a continuación) ya vuelve a evaluar los secretos
  }

  // ---- aviso de descubrimiento ------------------------------------------------
  announce({ level } = {}) {
    const sc = this.scene;
    if (!sc.sys.isActive() || !level || sc.state === 'WIN' || sc.state === 'LOSE') return;
    const show = () => {
      if (!sc.sys.isActive() || sc.state === 'WIN' || sc.state === 'LOSE') return;
      AudioManager.play('v3_discover');
      // más abajo que los rótulos normales (y ≈ 300) para no pisarse con el de un cofre, una estructura o un evento
      sc.api.banner(`¡Nivel secreto descubierto!\n${level.name}`, { color: '#FFF59D', stroke: '#4A148C', size: 54, ms: 2600, y: 440 });
      sc.systems.call('onSecretDiscovered', level.id, level);
    };
    const wait = Math.max(0, (this.bannerUntil || 0) - sc.time.now);
    if (wait > 0) sc.time.delayedCall(wait, show);
    else show();
  }

  destroy() {
    EventBus.off('secretLevel:discovered', this.onDiscovered);
    for (const e of this.entrances) if (e.tween) e.tween.stop();
    this.entrances = [];
    this.touch.clear();
  }
}
