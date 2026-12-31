// OBJETOS OCULTOS (3.0): llaves, cofres, gemas, mapas, reliquias, estrellas doradas y fragmentos.
// Dueño: agente "pickups". Prioridad 36. Contrato: docs/V3_SPEC.md §8. Datos: data/pickups.js.
// CONVIVE con SecretsSystem (los 12 objetos secretos 2.0 de data/secrets.js siguen igual, en
// save.collection.secrets); los objetos 3.0 van en save.exploration.objects.
//
// Estados de un objeto en partida: 'hidden' (tras una estructura con tag) → 'locked' (candado
// matemático) → 'ready' (se puede coger tocándolo con un pájaro) → 'collected'.
// Activo en campaña, niveles secretos y laboratorio (QA). Los ya recogidos no vuelven a aparecer.
//
// Al recogerlo: save.exploration.objects[id] = timestamp, suma su contador (keys, fragments…), premio
// inmediato (reward), EventBus 'pickup:collected' {id, type, levelId, variant}, gancho del bus
// onPickup(pickup) y, al ganar, result.rewards.push({type:'pickup', id, pickupType}) +
// result.extra.pickups = [{id, type, name, texture}] (para la pantalla de Victoria).
//
// Qué hace cada tipo (todo real, nada decorativo):
//  - key       llave: abre cofres con cerradura (entry.key) y, de 3 en 3, forja cofres legendarios (Álbum).
//  - chest     cofre de madera / dorado / legendario con APERTURA ANIMADA (tiembla, se abre con
//              obj_chest_open, rayos de luz, fuente de monedas y gemas) y contenido real: monedas, gemas,
//              objetos de `contains` y, los legendarios, un cosmético al azar.
//  - gem       gema de colección roja / azul / verde (tríos → recompensas de exploración).
//  - map       mapa del tesoro: revela GRATIS una pista de un secreto aún no encontrado.
//  - relic / goldStar  cuentan para insignias, cosméticos y fondos alternativos.
//  - fragment  fragmento del Sello del Fénix: con los 8 se despierta el pájaro secreto.
// Candado matemático (entry.mathLock): ui/pickups/LockChallenge.js (tocar el candado al apuntar, o golpear
// el objeto con un pájaro). Ver data/pickups.js.
// Fénix compañero: si el jugador tiene el Fénix y lo lleva de compañero (Álbum), se une como pájaro extra
// en campaña y secretos (nunca en desafíos ni en niveles que ya lo traen o ponen level.noCompanion).
//
// API: sys.items → [{id, type, state, x, y, progress, need}], sys.collect(id), sys.reveal(id),
//      sys.openLock(id) → LockChallenge | null, sys.lockUi (panel abierto o null),
//      PickupsSystem.give(type, {id, variant, reward}) (estático: lo usa __MB.givePickup y los cofres)

import SaveManager from '../core/SaveManager.js';
import AudioManager from '../core/AudioManager.js';
import EventBus from '../core/EventBus.js';
import PlaceholderFactory from '../core/PlaceholderFactory.js';
import { DEPTHS, FONTS, GAME_W, GAME_H, WORLD_W } from '../config/constants.js';
import { PICKUP_TYPES, ARTIFACT_FRAGMENTS, pickupTexture, pickupId, pickupName, pickupReward } from '../data/pickups.js';
import { ARTIFACT } from '../data/exploration.js';
import { getCosmetic, own as ownCosmetic } from '../data/cosmetics.js';
import Exploration from '../progression/Exploration.js';
import LockChallenge from '../ui/pickups/LockChallenge.js';
import { segDist, BirdTouch } from './util.js';

const PICK_R = 44;
const DEPTH = DEPTHS.enemies + 1.4; // por delante de bloques y enemigos, detrás del pájaro

export default class PickupsSystem {
  static systemName = 'PickupsSystem';

  /**
   * Entrega un objeto al guardado (sin partida). Devuelve {id, type, isNew, reward}.
   * give('key') · give('gem', {variant:'blue'}) · give('fragment', {id:'3-2:frag'})
   * `reward` se SUMA al premio por defecto del tipo; con exact:true lo sustituye.
   */
  static give(type, { id = null, variant = null, reward = null, levelId = null, exact = false } = {}) {
    const def = PICKUP_TYPES[type];
    if (!def) return null;
    const pid = id || `gift:${type}:${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`;
    let isNew = false;
    const rw = exact ? { ...(reward || {}) } : { ...(def.reward || {}), ...(reward || {}) };
    SaveManager.update((s) => {
      const ex = s.exploration;
      if (ex.objects[pid]) return;
      isNew = true;
      ex.objects[pid] = Date.now();
      if (def.counter === 'gemstones') {
        const v = variant && ex.gemstones[variant] != null ? variant : 'red';
        ex.gemstones[v] = (ex.gemstones[v] || 0) + 1;
      } else if (def.counter) ex[def.counter] = (Number(ex[def.counter]) || 0) + 1;
      if (rw.coins) s.player.coins += rw.coins;
      if (rw.gems) s.player.gems = (s.player.gems || 0) + rw.gems;
    });
    if (isNew) {
      if (rw.coins) EventBus.emit('coins:changed', { coins: SaveManager.get().player.coins, delta: rw.coins });
      if (rw.gems) EventBus.emit('gems:changed', { gems: SaveManager.get().player.gems, delta: rw.gems });
      EventBus.emit('pickup:collected', { id: pid, type, variant, levelId, reward: rw });
    }
    return { id: pid, type, isNew, reward: rw };
  }

  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.collected = [];
    this.touch = new BirdTouch();
    this.lockUi = null;
    this.timers = [];
    this.companionAdded = false;
  }

  active() {
    const m = this.scene.mode;
    return !this.scene.isTraining && (!m || m === 'campaign' || m === 'secret' || m === 'lab');
  }

  create(scene, level) {
    if (!this.active()) return;
    const got = SaveManager.get().exploration.objects || {};
    (level.pickups || []).forEach((entry, i) => {
      const id = pickupId(entry, level.id, i);
      if (!PICKUP_TYPES[entry.type] || !entry.pos || got[id]) return;
      this.spawn({ ...entry, id });
    });
    if (this.items.some((it) => it.need && it.entry.mathLock.ui !== false)) {
      scene.api.hint('Candado matemático: toca el candado y acierta las multiplicaciones seguidas.', { icon: 'icon_locked', color: 0xc25e00, duration: 3200 });
    }
    this.addCompanion(scene, level);
  }

  /** El Fénix se une como pájaro extra (recompensa del artefacto) */
  addCompanion(scene, level) {
    const m = scene.mode;
    if (m && m !== 'campaign' && m !== 'secret') return;
    if (level.noCompanion || level.challenge || !Exploration.companion()) return;
    if ((scene.birdQueue || []).includes('phoenix')) return;
    try {
      scene.addBirds(['phoenix']);
      this.companionAdded = true;
      scene.api.hint('¡El Fénix te acompaña como pájaro extra!', { icon: 'bird_phoenix', color: 0xff7043 });
    } catch (e) {
      console.warn('[PickupsSystem] compañero', e);
    }
  }

  later(ms, fn) {
    const t = this.scene.api.after(ms, fn);
    this.timers.push(t);
    return t;
  }

  fit(img, size) {
    img.setScale(size / Math.max(img.width, img.height));
    return img;
  }

  spawn(entry) {
    const sc = this.scene;
    const def = PICKUP_TYPES[entry.type];
    const key = PlaceholderFactory.ensure(sc, pickupTexture(entry));
    const { x, y } = entry.pos;
    const chest = entry.type === 'chest';
    const c = sc.add.container(x, y).setDepth(DEPTH);
    const haloTint = entry.legendary ? 0xd1b3ff : 0xfff3a0;
    const halo = sc.add.graphics();
    for (let i = 5; i >= 1; i--) halo.fillStyle(haloTint, 0.06 * (6 - i)).fillCircle(0, 0, def.size * 0.32 + i * 8);
    c.add(halo);
    let rays = null;
    if (entry.legendary || entry.type === 'fragment') {
      rays = sc.add.graphics();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        rays.fillStyle(entry.legendary ? 0xd1b3ff : 0x80f7e0, 0.3).slice(0, 0, def.size * 0.95, a, a + 0.16, false).fillPath();
      }
      c.add(rays);
    }
    const img = this.fit(sc.add.image(0, 0, key), def.size);
    c.add(img);
    const it = {
      id: entry.id,
      type: entry.type,
      name: pickupName(entry),
      entry,
      def,
      x,
      y,
      view: c,
      img,
      halo,
      rays,
      baseScale: img.scale,
      state: 'ready',
      need: entry.mathLock ? Math.max(1, Number(entry.mathLock.sequence) || 1) : 0,
      progress: 0,
      needKey: !!entry.key,
      lockView: null,
      keyView: null,
      zone: null,
      knocked: false,
      knockAt: -1e9,
      tweens: [],
    };
    // los cofres descansan (respiran); el resto flota
    if (chest) it.tweens.push(sc.tweens.add({ targets: img, scaleX: it.baseScale * 1.04, scaleY: it.baseScale * 0.96, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    else it.tweens.push(sc.tweens.add({ targets: img, y: -8, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    it.tweens.push(sc.tweens.add({ targets: halo, alpha: 0.55, scale: 1.12, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    if (rays) it.tweens.push(sc.tweens.add({ targets: rays, angle: 360, duration: 7000, repeat: -1 }));
    if (it.need) this.addLock(it);
    if (it.needKey) this.addKeyBadge(it);
    if (entry.hiddenBehind) {
      it.state = 'hidden';
      c.setVisible(false);
      if (it.zone) it.zone.disableInteractive();
    } else if (it.need) it.state = 'locked';
    this.items.push(it);
    return it;
  }

  /** Candado matemático: placa con el candado y un punto por acierto. Tocarla abre el panel. */
  addLock(it) {
    const sc = this.scene;
    const g = sc.add.graphics();
    const lk = this.fit(sc.add.image(0, 0, PlaceholderFactory.ensure(sc, 'icon_locked')), 34);
    const box = sc.add.container(0, -it.def.size * 0.78, [g, lk]);
    it.view.add(box);
    it.lockView = { box, g, lk };
    it.img.setTint(0xb0b6c4);
    this.drawLock(it);
    it.tweens.push(sc.tweens.add({ targets: box, y: box.y - 6, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    if (it.entry.mathLock.ui === false) return;
    // zona táctil generosa (dedos pequeños): objeto + placa
    const s = it.def.size;
    const z = sc.add.zone(it.x, it.y - s * 0.3, s + 70, s * 1.7 + 30).setDepth(DEPTH + 0.1).setInteractive({ useHandCursor: true });
    z.isUi = true; // no arrastra la cámara ni el tirachinas
    z.on('pointerup', () => {
      if (sc.state === 'AIM' && !sc.paused && !(sc.slingshot && sc.slingshot.dragging)) this.openLock(it.id);
    });
    it.zone = z;
  }

  drawLock(it) {
    if (!it.lockView) return;
    const { g, lk } = it.lockView;
    const n = it.need;
    const r = n > 4 ? 7 : 9;
    const gap = r * 2 + 6;
    const w = 34 + 14 + n * gap + 14;
    g.clear();
    g.fillStyle(0x2b2d42, 0.92).fillRoundedRect(-w / 2, -22, w, 44, 22);
    g.lineStyle(3, 0xffc93c, 1).strokeRoundedRect(-w / 2, -22, w, 44, 22);
    lk.setPosition(-w / 2 + 26, -1);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 52 + r + i * gap;
      g.fillStyle(i < it.progress ? 0x2ecc71 : 0x6b7075, 1).fillCircle(x, 0, r);
      g.lineStyle(2, 0xffffff, i < it.progress ? 0.9 : 0.35).strokeCircle(x, 0, r);
    }
  }

  /** Cerradura: chapa con una llave (el cofre gasta una llave al abrirse) */
  addKeyBadge(it) {
    const sc = this.scene;
    const g = sc.add.graphics();
    g.fillStyle(0x2b2d42, 0.92).fillCircle(0, 0, 22);
    g.lineStyle(3, 0xffc93c, 1).strokeCircle(0, 0, 22);
    const k = this.fit(sc.add.image(0, 0, PlaceholderFactory.ensure(sc, 'obj_key')), 30);
    const box = sc.add.container(it.def.size * 0.5, -it.def.size * 0.3, [g, k]);
    it.view.add(box);
    it.keyView = box;
  }

  // ---- candado matemático ------------------------------------------------------
  /** Vía b): las preguntas normales de cada disparo también hacen avanzar el candado */
  onAnswer({ correct }) {
    for (const it of this.items) {
      if (it.state !== 'locked') continue;
      const lock = it.entry.mathLock;
      if (correct) it.progress++;
      else it.progress = lock.strict ? 0 : Math.max(0, it.progress - 1);
      this.drawLock(it);
      this.scene.tweens.add({ targets: it.lockView.box, scale: 1.25, duration: 120, yoyo: true });
      if (it.progress >= it.need) this.unlock(it);
    }
  }

  /** Vía a): panel "Candado matemático". Devuelve el panel o null si no se puede abrir ahora. */
  openLock(id) {
    const sc = this.scene;
    const it = this.items.find((e) => e.id === id && e.state === 'locked');
    if (!it || this.lockUi || it.entry.mathLock.ui === false) return null;
    if (sc.state !== 'AIM' || sc.paused) return null;
    it.knocked = false;
    this.lockUi = new LockChallenge(sc, {
      name: it.name,
      texture: pickupTexture(it.entry),
      need: it.need,
      progress: it.progress,
      onProgress: (n) => {
        it.progress = n;
        this.drawLock(it);
      },
      onSolved: () => {
        this.lockUi = null;
        it.viaPanel = true;
        this.unlock(it);
      },
      onClose: () => {
        this.lockUi = null;
      },
    });
    return this.lockUi;
  }

  unlock(it) {
    const sc = this.scene;
    if (it.state !== 'locked') return;
    it.state = 'ready';
    it.img.clearTint();
    const lv = it.lockView;
    it.lockView = null;
    if (it.zone) {
      it.zone.destroy();
      it.zone = null;
    }
    if (lv) {
      sc.tweens.killTweensOf(lv.box);
      sc.tweens.add({ targets: lv.box, y: lv.box.y - 40, alpha: 0, duration: 400, onComplete: () => lv.box.destroy() });
    }
    AudioManager.play('v3_unlock');
    sc.api.burst('star', it.x, it.y, 10);
    const mode = it.entry.mathLock.collect || (it.type === 'chest' || it.viaPanel || it.touched ? 'auto' : 'touch');
    if (mode === 'auto') this.later(450, () => this.tryCollect(it));
    else sc.api.hint(`¡Candado abierto! Toca ${it.def.article} con un pájaro.`, { color: 0x2ecc71, icon: 'icon_star' });
  }

  // ---- estructuras que esconden objetos ---------------------------------------
  onStructureDestroyed(tag) {
    for (const it of this.items) if (it.state === 'hidden' && it.entry.hiddenBehind === tag) this.reveal(it.id);
  }

  reveal(id) {
    const it = this.items.find((e) => e.id === id && e.state === 'hidden');
    if (!it) return false;
    const sc = this.scene;
    it.state = it.need ? 'locked' : 'ready';
    if (it.zone) it.zone.setInteractive({ useHandCursor: true });
    it.view.setVisible(true).setScale(0.1);
    sc.tweens.add({ targets: it.view, scale: 1, duration: 420, ease: 'Back.easeOut' });
    sc.api.burst('star', it.x, it.y, 10);
    sc.api.floatText(it.x, it.y - it.def.size * 0.9, '¡Algo escondido!', { color: '#FFF59D', size: 32 });
    AudioManager.play('pk_reveal');
    return true;
  }

  // ---- recogida ----------------------------------------------------------------
  onBirdUpdate(bird, time) {
    if (!this.items.length) return;
    this.touch.step(bird, (x0, y0, x1, y1) => {
      for (const it of this.items) {
        if (it.state !== 'ready' && it.state !== 'locked') continue;
        if (segDist(it.x, it.y, x0, y0, x1, y1) > PICK_R + (bird.radius || 26)) continue;
        if (it.state === 'ready') this.tryCollect(it, time);
        else this.knock(it, time);
      }
    });
  }

  onBirdFinished(bird) {
    this.touch.forget(bird);
  }

  /** Un pájaro golpea un objeto con candado: suena, tiembla y el panel se abrirá al volver a apuntar */
  knock(it, time = 0) {
    if (time - it.knockAt < 900) return;
    it.knockAt = time;
    it.touched = true;
    if (it.entry.mathLock.ui !== false) it.knocked = true;
    const sc = this.scene;
    AudioManager.play('pk_lock_rattle');
    sc.tweens.add({ targets: it.view, angle: { from: -8, to: 8 }, duration: 60, yoyo: true, repeat: 3, onComplete: () => it.view.active && it.view.setAngle(0) });
    sc.api.floatText(it.x, it.y - it.def.size, it.knocked ? '¡Tiene candado!' : `Faltan ${it.need - it.progress} aciertos`, { color: '#FFD54F', size: 32 });
  }

  /** Al cargar el siguiente pájaro: si un pájaro golpeó un candado, se ofrece abrirlo ahora */
  onAimStart() {
    if (this.lockUi) return;
    const it = this.items.find((e) => e.state === 'locked' && e.knocked);
    if (!it) return;
    it.knocked = false;
    this.later(350, () => this.openLock(it.id));
  }

  /** Recoger tocando: los cofres con cerradura gastan una llave (sin llave, avisan y esperan) */
  tryCollect(it, time = 0) {
    if (it.state !== 'ready') return false;
    if (it.needKey && !it.keyUsed) {
      if (!Exploration.useKey()) {
        if (time - it.knockAt < 1200 && it.knockAt > -1e8) return false;
        it.knockAt = time;
        const sc = this.scene;
        AudioManager.play('pk_lock_rattle');
        sc.tweens.add({ targets: it.view, angle: { from: -7, to: 7 }, duration: 60, yoyo: true, repeat: 3, onComplete: () => it.view.active && it.view.setAngle(0) });
        sc.api.floatText(it.x, it.y - it.def.size, '¡Necesitas una llave!', { color: '#FFD54F', size: 34 });
        if (!it.keyHint) {
          it.keyHint = true;
          sc.api.hint('Este cofre tiene cerradura: busca una llave escondida en los niveles.', { icon: 'obj_key', color: 0xc25e00 });
        }
        return false;
      }
      it.keyUsed = true;
      this.scene.api.floatText(it.x + 30, it.y - it.def.size * 0.6, 'Llave usada', { color: '#FFE082', size: 28 });
      AudioManager.play('pk_key');
    }
    return this.collect(it.id);
  }

  collect(id) {
    const it = this.items.find((e) => e.id === id && e.state !== 'collected');
    if (!it) return false;
    const sc = this.scene;
    const e = it.entry;
    if (it.state === 'hidden') it.view.setVisible(true);
    it.state = 'collected';
    if (this.lockUi) {
      this.lockUi.destroy();
      this.lockUi = null;
    }
    // --- contenido real ---
    let reward = pickupReward(e);
    let cosmetic = null;
    if (it.type === 'chest' && e.legendary) {
      const roll = Exploration.rollLegendary();
      reward = { coins: Math.max(reward.coins || 0, roll.coins), gems: Math.max(reward.gems || 0, roll.gems) };
      if (roll.cosmetic && ownCosmetic(roll.cosmetic)) cosmetic = getCosmetic(roll.cosmetic);
    }
    const res = PickupsSystem.give(it.type, { id: it.id, variant: e.variant, reward, levelId: sc.level.id, exact: true });
    const rw = (res && res.reward) || {};
    const contents = [];
    if (it.type === 'chest') {
      (e.contains || []).forEach((cn, i) => {
        if (!PICKUP_TYPES[cn.type]) return;
        const r = PickupsSystem.give(cn.type, { id: `${it.id}/c${i}`, variant: cn.variant, levelId: sc.level.id });
        if (r && r.isNew) contents.push({ type: cn.type, name: pickupName(cn), texture: pickupTexture(cn) });
      });
    }
    this.collected.push(it.id);
    it.tweens.forEach((t) => t.stop());
    it.tweens = [];
    if (it.lockView) it.lockView.box.destroy();
    it.lockView = null;
    if (it.keyView) it.keyView.destroy();
    it.keyView = null;
    if (it.zone) it.zone.destroy();
    it.zone = null;
    it.img.clearTint();

    const prize = [rw.coins ? `+${rw.coins} monedas` : '', rw.gems ? `+${rw.gems} ${rw.gems === 1 ? 'gema' : 'gemas'}` : ''].filter(Boolean).join('  ');
    if (it.type === 'chest') this.openChest(it, { rw, prize, contents, cosmetic });
    else {
      AudioManager.play(it.type === 'fragment' ? 'pk_fragment' : it.type === 'key' ? 'pk_key' : it.type === 'gem' ? 'pk_gem' : 'pk_pick');
      AudioManager.play('coin');
      sc.api.burst('star', it.x, it.y, 14);
      this.ring(it.x, it.y, it.type === 'fragment' ? 0x80f7e0 : 0xfff59d);
      sc.tweens.add({ targets: it.view, y: it.y - 110, scale: 1.5, duration: 600, ease: 'Back.easeOut' });
      sc.tweens.add({ targets: it.view, alpha: 0, delay: 1000, duration: 350, onComplete: () => it.view.destroy() });
      if (prize) sc.api.floatText(it.x, it.y - 70, prize, { color: '#FFC93C', size: 36 });
      this.announce(it);
    }
    sc.systems.call('onPickup', { id: it.id, type: it.type, variant: e.variant || null, x: it.x, y: it.y, reward: rw, contents });
    return true;
  }

  /** Rótulo y efecto propio de cada tipo al recogerlo */
  announce(it) {
    const sc = this.scene;
    const B = (text, color = '#FFF59D', stroke = '#00695C') => sc.api.banner(text, { color, stroke, size: 50, ms: 1700, y: 330 });
    if (it.type === 'fragment') {
      const n = Exploration.count('fragments');
      if (n >= ARTIFACT_FRAGMENTS) this.artifactComplete();
      else B(`¡Fragmento del artefacto!\n${n} de ${ARTIFACT_FRAGMENTS}`, '#B2FFF0', '#00695C');
    } else if (it.type === 'map') {
      const h = Exploration.revealRandomHint({ worldId: sc.worldId });
      B('¡Mapa del tesoro!\nPista nueva en el Álbum', '#FFE0B2', '#6D4C41');
      // más abajo que los avisos de la capa global (insignias, cosméticos), que salen arriba en el centro
      if (h) sc.api.hint(`Pista: ${h.text}`, { icon: 'icon_hint', color: 0x8d6e63, duration: 5200, size: 26, y: 268 });
    } else if (it.type === 'key') {
      B(`¡${it.name}!\nTienes ${Exploration.keys()} ${Exploration.keys() === 1 ? 'llave' : 'llaves'}`, '#FFE082', '#8A5A2B');
    } else if (it.type === 'gem') {
      const col = { red: '#FF8A80', blue: '#82B1FF', green: '#B9F6CA' }[it.entry.variant] || '#FF8A80';
      B(`¡${it.name}!`, col, '#2B2D42');
    } else B(`¡${it.name}!`);
  }

  ring(x, y, tint) {
    const sc = this.scene;
    const r = sc.add.image(x, y, PlaceholderFactory.ensure(sc, 'fx_ring')).setDepth(DEPTH + 1).setTint(tint).setScale(0.2).setBlendMode('ADD');
    sc.tweens.add({ targets: r, scale: 2.6, alpha: 0, duration: 550, onComplete: () => r.destroy() });
  }

  /** Enseña el objeto si está fuera de la pantalla (cofres que se abren mientras se apunta) */
  focus(x, ms = 2600) {
    const sc = this.scene;
    const cam = sc.cameras.main;
    if (sc.state !== 'AIM') return;
    if (x > cam.scrollX + 80 && x < cam.scrollX + GAME_W - 80) return;
    sc.panTo(Phaser.Math.Clamp(x - GAME_W * 0.6, 0, WORLD_W - GAME_W), 450);
    this.later(ms, () => {
      if (sc.state === 'AIM' && !sc.camDrag && !this.lockUi) sc.panTo(0, 600);
    });
  }

  // ---- apertura animada de cofres ---------------------------------------------
  openChest(it, { rw, prize, contents, cosmetic }) {
    const sc = this.scene;
    const img = it.img;
    const legendary = !!it.entry.legendary;
    this.focus(it.x);
    it.halo.setAlpha(0.8).setScale(1);
    AudioManager.play('pk_chest_rattle');
    // 1) tiembla cada vez más
    sc.tweens.add({
      targets: img,
      angle: { from: -9, to: 9 },
      duration: 60,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        if (!img.active) return;
        // 2) ¡se abre!: tapa levantada, destello y rayos de luz
        img.setAngle(0);
        const openKey = PlaceholderFactory.ensure(sc, it.def.openTexture);
        img.setTexture(openKey);
        const s = (it.def.size * 1.08) / Math.max(img.width, img.height);
        img.setScale(s * 0.7, s * 1.25);
        sc.tweens.add({ targets: img, scaleX: s, scaleY: s, duration: 320, ease: 'Back.easeOut' });
        const rays = sc.add.graphics();
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          rays.fillStyle(legendary ? 0xd1b3ff : 0xfff3b0, 0.4).slice(0, 0, it.def.size * 1.5, a, a + 0.18, false).fillPath();
        }
        rays.setScale(0.2);
        it.view.addAt(rays, 0);
        sc.tweens.add({ targets: rays, scale: 1, duration: 300, ease: 'Back.easeOut' });
        sc.tweens.add({ targets: rays, angle: 180, duration: 2600 });
        this.ring(it.x, it.y, legendary ? 0xd1b3ff : 0xffe082);
        AudioManager.play('pk_chest_open');
        sc.api.burst('star', it.x, it.y - 20, legendary ? 22 : 14);
        if (legendary) sc.api.shake(160, 0.004);
        // 3) fuente de monedas y gemas
        const coins = Phaser.Math.Clamp(Math.round((rw.coins || 0) / 10), rw.coins ? 5 : 0, 14);
        const gems = Math.min(rw.gems || 0, 6);
        for (let i = 0; i < coins + gems; i++) this.fountain(it.x, it.y - 18, i < coins ? 'icon_coin' : 'icon_gem', i * 55);
        if (coins) this.later(200, () => AudioManager.play('coin'));
        if (prize) this.later(260, () => sc.api.floatText(it.x, it.y - it.def.size * 1.25, prize, { color: '#FFC93C', size: 38 }));
        // 4) objetos que guardaba dentro
        const extra = contents.slice();
        if (cosmetic) extra.push({ name: cosmetic.name, texture: cosmetic.texture || `cos_${cosmetic.id}`, cosmetic: true });
        extra.forEach((cn, i) => this.later(520 + i * 520, () => this.popContent(it, cn, i, extra.length)));
        const hold = 1900 + extra.length * 520;
        sc.api.banner(legendary ? '¡Cofre legendario!' : it.entry.gold ? '¡Cofre dorado abierto!' : '¡Cofre abierto!', { color: legendary ? '#E1BEE7' : '#FFF59D', stroke: legendary ? '#4A148C' : '#8A5A2B', size: 52, ms: 1500, y: 330 });
        sc.tweens.add({ targets: it.view, alpha: 0, delay: hold, duration: 400, onComplete: () => it.view.destroy() });
      },
    });
  }

  fountain(x, y, tex, delay) {
    const sc = this.scene;
    const key = PlaceholderFactory.ensure(sc, tex);
    const im = sc.add.image(x, y, key).setDepth(DEPTH + 0.6).setVisible(false);
    const s = 34 / Math.max(im.width, im.height);
    im.setScale(s * 0.4);
    const dx = Phaser.Math.Between(-130, 130);
    const up = Phaser.Math.Between(110, 210);
    sc.tweens.add({
      targets: im,
      delay,
      x: x + dx * 0.55,
      y: y - up,
      scale: s,
      angle: Phaser.Math.Between(-180, 180),
      duration: 330,
      ease: 'Quad.easeOut',
      onStart: () => im.setVisible(true),
      onComplete: () => sc.tweens.add({ targets: im, x: x + dx, y: y + Phaser.Math.Between(10, 40), alpha: 0, duration: 480, ease: 'Quad.easeIn', onComplete: () => im.destroy() }),
    });
  }

  popContent(it, cn, i, n) {
    const sc = this.scene;
    const key = PlaceholderFactory.ensure(sc, cn.texture);
    const x = it.x + (i - (n - 1) / 2) * 96;
    const im = sc.add.image(it.x, it.y - 20, key).setDepth(DEPTH + 0.8);
    const s = 70 / Math.max(im.width, im.height);
    im.setScale(s * 0.2);
    AudioManager.play(cn.type === 'key' ? 'pk_key' : cn.type === 'fragment' ? 'pk_fragment' : 'pk_gem');
    sc.tweens.add({ targets: im, x, y: it.y - it.def.size * 1.9, scale: s, duration: 420, ease: 'Back.easeOut' });
    sc.tweens.add({ targets: im, y: it.y - it.def.size * 2.6, alpha: 0, delay: 1500, duration: 380, onComplete: () => im.destroy() });
    const t = sc.add.text(x, it.y - it.def.size * 1.9 + 50, cn.name, { fontFamily: FONTS.title, fontStyle: 'bold', fontSize: '24px', color: '#FFFFFF', stroke: '#3B2414', strokeThickness: 6, align: 'center', wordWrap: { width: 150 } }).setOrigin(0.5, 0).setDepth(DEPTH + 0.8).setAlpha(0);
    sc.tweens.add({ targets: t, alpha: 1, delay: 300, duration: 200 });
    sc.tweens.add({ targets: t, alpha: 0, delay: 1500, duration: 300, onComplete: () => t.destroy() });
    if (cn.type === 'fragment' && Exploration.count('fragments') >= ARTIFACT_FRAGMENTS) this.later(900, () => this.artifactComplete());
    // un mapa del tesoro revela una pista gratis también cuando sale de un cofre
    if (cn.type === 'map') {
      const h = Exploration.revealRandomHint({ worldId: sc.worldId });
      this.later(700, () => {
        if (!sc.sys.isActive()) return;
        sc.api.banner('¡Mapa del tesoro!\nPista nueva en el Álbum', { color: '#FFE0B2', stroke: '#6D4C41', size: 50, ms: 1700, y: 330 });
        if (h) sc.api.hint(`Pista: ${h.text}`, { icon: 'icon_hint', color: 0x8d6e63, duration: 5200, size: 26, y: 268 });
      });
    }
  }

  /** Los 8 fragmentos se unen: el artefacto aparece en el centro de la pantalla */
  artifactComplete() {
    if (this.artifactShown) return;
    this.artifactShown = true;
    const sc = this.scene;
    const cx = GAME_W / 2;
    const cy = GAME_H / 2 - 40;
    const root = sc.add.container(cx, cy).setDepth(DEPTHS.overlay + 5).setScrollFactor(0);
    const rays = sc.add.graphics();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      rays.fillStyle(0x80f7e0, 0.28).slice(0, 0, 420, a, a + 0.16, false).fillPath();
    }
    root.add(rays);
    sc.tweens.add({ targets: rays, angle: 360, duration: 9000, repeat: -1 });
    const fragKey = PlaceholderFactory.ensure(sc, ARTIFACT.fragmentTexture);
    const pieces = [];
    for (let i = 0; i < ARTIFACT_FRAGMENTS; i++) {
      const a = (i / ARTIFACT_FRAGMENTS) * Math.PI * 2;
      const p = this.fit(sc.add.image(Math.cos(a) * 360, Math.sin(a) * 260, fragKey), 70).setAngle(i * 45);
      root.add(p);
      pieces.push(p);
      sc.tweens.add({ targets: p, x: 0, y: 0, angle: p.angle + 360, scale: p.scale * 0.5, duration: 700, delay: i * 50, ease: 'Cubic.easeIn' });
    }
    const art = this.fit(sc.add.image(0, 0, PlaceholderFactory.ensure(sc, ARTIFACT.texture)), 260);
    const s = art.scale;
    art.setScale(0);
    root.add(art);
    AudioManager.play('pk_fragment');
    this.later(1100, () => {
      pieces.forEach((p) => p.destroy());
      sc.tweens.add({ targets: art, scale: s, duration: 480, ease: 'Back.easeOut' });
      AudioManager.play('pk_artifact');
      sc.api.shake(200, 0.004);
      sc.api.banner(`¡${ARTIFACT.name} está completo!\nEl Fénix despierta`, { color: '#FFE082', stroke: '#BF360C', size: 54, ms: 2600, y: 720 });
    });
    this.later(4000, () => {
      sc.tweens.killTweensOf(rays);
      sc.tweens.add({ targets: root, alpha: 0, scale: 1.3, duration: 450, onComplete: () => root.destroy() });
    });
  }

  onWin(result) {
    if (!result || !this.collected.length) return;
    if (!Array.isArray(result.rewards)) result.rewards = [];
    result.extra = result.extra || {};
    result.extra.pickups = result.extra.pickups || [];
    for (const id of this.collected) {
      const it = this.items.find((e) => e.id === id);
      result.rewards.push({ type: 'pickup', id, pickupType: it ? it.type : null });
      if (it) result.extra.pickups.push({ id, type: it.type, name: it.name, texture: pickupTexture(it.entry) });
    }
  }

  destroy() {
    if (this.lockUi) this.lockUi.destroy();
    this.lockUi = null;
    for (const t of this.timers) if (t && t.remove) t.remove(false);
    this.timers = [];
    for (const it of this.items) {
      it.tweens.forEach((t) => t.stop());
      if (it.zone) it.zone.destroy();
    }
    this.items = [];
    this.touch.clear();
  }
}
